import { seedDevelopment } from "../prisma/seed.ts";
import { browserFlow } from "./browser.ts";
import { rm } from "node:fs/promises";
import { createServer } from "node:net";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import Postgres from "embedded-postgres";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { workOnce } from "../apps/api/generation.ts";
import { application, type Services } from "../apps/api/app.ts";
import { margin, steps } from "../packages/shared/domain.ts";
import { loadImage, createCanvas } from "@napi-rs/canvas";
test("COD lifecycle on disposable Postgres with isolated auth and storage doubles", async (t) => {
  const probe = createServer();
  await new Promise<void>((resolve, reject) =>
    probe.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  const address = probe.address();
  assert(address && typeof address !== "string");
  const port = address.port;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  const password = randomUUID();
  const databaseDir = ".local/" + randomUUID();
  const pg = new Postgres({
    databaseDir,
    port,
    user: "postgres",
    password,
    persistent: true,
    onLog: (line) => {
      if (/fatal|error/i.test(String(line))) console.error(line);
    },
  });
  const control =
    "node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe";
  const windows = process.platform === "win32" && existsSync(control);
  const db = new PrismaClient({
    datasourceUrl:
      "postgresql://postgres:" + password + "@127.0.0.1:" + port + "/postgres",
  });
  t.after(async () => {
    await db.$disconnect();
    if (windows) {
      if (existsSync(databaseDir + "/postmaster.pid"))
        execFileSync(control, ["stop", "-D", databaseDir, "-m", "fast", "-w"], {
          windowsHide: true,
        });
    } else await pg.stop();
    await rm(databaseDir, {
      recursive: true,
      force: true,
      maxRetries: 8,
      retryDelay: 200,
    });
  });
  await pg.initialise();
  // Use graceful pg_ctl shutdown on Windows. The embedded default force-kills a process tree.
  if (windows)
    execFileSync(
      control,
      [
        "start",
        "-D",
        databaseDir,
        "-o",
        "-h 127.0.0.1 -p " + port,
        "-l",
        databaseDir + "/server.log",
        "-w",
      ],
      { windowsHide: true, stdio: "ignore" },
    );
  else await pg.start();
  const aId = randomUUID(),
    bId = randomUUID();
  const storage = new Map<string, Buffer>();
  let failBack = false;
  const services: Services = {
    developmentPricing: true,
    async get(p) {
      const bytes = storage.get(p);
      assert(bytes);
      return bytes;
    },
    async authenticate(id) {
      return id === "invalid"
        ? null
        : {
            id: id === "a" ? aId : id === "b" ? bId : id,
            is_anonymous: id === "guest",
            email: id + "@example.org",
            email_confirmed_at: ["guest", "unverified"].includes(id)
              ? null
              : new Date().toISOString(),
          };
    },
    async put(p, b) {
      if (failBack && p.endsWith("/1.png"))
        throw Object.assign(new Error("upload failed"), { status: 409 });
      storage.set(p, b);
    },
    async remove(paths) {
      for (const path of paths) storage.delete(path);
    },
    async sign(p, filename) {
      assert.match(
        filename,
        /^LEBSA-[a-f0-9-]+-(front|back|left|right|left-sleeve|right-sleeve|neck-label|qc|original)\.(png|jpeg|webp)$/,
      );
      assert(storage.has(p));
      return "/test-print/" + p;
    },
  };
  const app = application(db, services, { requestsPerMinute: 1000 });
  const server = app.listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
  });
  await new Promise((r) => server.once("listening", r));
  const addr = server.address();
  assert(addr && typeof addr !== "string");
  const url = "http://127.0.0.1:" + addr.port + "/healthz";
  const unavailable = await fetch(url);
  const client = pg.getPgClient("postgres", "127.0.0.1");
  await client.connect();
  try {
    await t.test(
      "Prisma CLI deploys from scratch and agrees with the declared schema",
      async () => {
        await client.query("CREATE DATABASE lebsa_clean");
        const options = {
          env: {
            ...process.env,
            DATABASE_URL:
              "postgresql://postgres:" +
              password +
              "@127.0.0.1:" +
              port +
              "/lebsa_clean",
          },
          windowsHide: true,
          encoding: "utf8" as const,
          timeout: 60000,
        };
        function cli(...args: string[]) {
          return execFileSync(
            process.execPath,
            ["node_modules/prisma/build/index.js", ...args],
            options,
          );
        }
        cli("migrate", "deploy");
        const diff = cli(
          "migrate",
          "diff",
          "--from-schema-datasource",
          "prisma/schema.prisma",
          "--to-schema-datamodel",
          "prisma/schema.prisma",
          "--script",
        );
        assert.doesNotMatch(diff, /CREATE |DROP |ALTER /);
      },
    );
    for (const name of readdirSync("prisma/migrations")
      .filter((n) => /^\d/.test(n))
      .sort()) {
      await client.query(
        readFileSync("prisma/migrations/" + name + "/migration.sql", "utf8"),
      );
      if (name === "202612300001_v4") {
        await client.query(`INSERT INTO "User"(id) VALUES ('upgrade');
 INSERT INTO "Design"(id,"userId",kind,size,shade,price) VALUES ('old-design','upgrade',1,'L',2,76);`);
      }
    }
    const legacy = await db.design.findUniqueOrThrow({
      where: { id: "old-design" },
      include: { project: true },
    });
    assert.equal(legacy.project.currentVersion, 1);
    assert.equal(legacy.gsm, 320);
    assert.equal(legacy.price.toNumber(), 76);
  } finally {
    await client.end();
  }
  await t.test(
    "Render readiness follows the migrated database without exposing details",
    async () => {
      assert.equal(unavailable.status, 503);
      assert.deepEqual(await unavailable.json(), { ready: false });
      const ready = await fetch(url);
      assert.equal(ready.status, 200);
      assert.deepEqual(await ready.json(), { ready: true });
    },
  );
  async function call(
    who: string,
    path: string,
    body?: unknown,
    status = 200,
    method = body ? "POST" : "GET",
  ) {
    const response = await fetch(
      "http://127.0.0.1:" + (addr as { port: number }).port + "/api/" + path,
      {
        method,
        headers: {
          Authorization: "Bearer " + who,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    const data = await response.json();
    assert.equal(
      response.status,
      status,
      who + " " + path + " " + JSON.stringify(data).slice(0, 120),
    );
    return data;
  }
  await call("c", "quote", { items: [{ product: 0, size: "S", qty: 1 }] }, 503);
  await seedDevelopment(db);
  await seedDevelopment(db);
  services.developmentPricing = false;
  await call("c", "quote", { items: [{ product: 0, size: "S", qty: 1 }] }, 503);
  services.developmentPricing = true;
  assert.equal(await db.variant.count(), 96);
  assert.equal(await db.printArea.count(), 5);
  await call("invalid", "me", undefined, 401);
  await call("unverified", "me", undefined, 401);
  await t.test(
    "profiles are owner-scoped, role writes fail closed and creator access is bounded",
    async () => {
      const url = "http://127.0.0.1:" + addr.port + "/api/me";
      const update = (body: unknown) =>
        fetch(url, {
          method: "PATCH",
          headers: {
            Authorization: "Bearer profile-test",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        });
      assert.equal(
        (await update({ name: "Amina", role: "super_admin" })).status,
        400,
      );
      assert.equal((await update({ name: "Amina" })).status, 200);
      assert.deepEqual((await call("profile-test", "me")).profile, {
        name: "Amina",
      });
      assert.equal((await call("other", "me")).profile, null);
      const setRole = (role: string) =>
        db.user.update({ where: { id: "profile-test" }, data: { role } });
      await setRole("creator");
      await call("profile-test", "audit", undefined, 403);
      await setRole("super_admin");
      await call("profile-test", "audit");
      await setRole("customer");
    },
  );
  for (const user of ["c", "admin", "a", "b"]) await call(user, "me");
  await db.user.update({ where: { id: "admin" }, data: { role: "admin" } });
  for (const name of ["aa", "bb"])
    await call("admin", "ateliers", {
      name,
      capacity: 1,
      fee: 25,
      memberId: name === "aa" ? aId : bId,
    });
  const layer = { x: 500, y: 425, scale: 30, angle: 0 };
  const layers = [
    [{ ...layer, text: "LEBSA", ink: "#222222", face: "Bold" }],
    [{ ...layer, src: "img/print0.webp" }],
  ];
  const d = await call("c", "designs", {
    size: "M",
    kind: 1,
    shade: 2,
    layers,
    price: 1,
  });
  assert.equal(d.price, 86);
  assert.equal(storage.size, 7);
  assert.equal(d.previews.length, 4);
  assert.equal(d.designLayers.length, 1);
  for (const [path, png] of storage) {
    if (path.includes("/views/")) {
      assert.equal((await loadImage(png)).width, 500);
      continue;
    }
    if (path.includes("/originals/")) {
      assert.deepEqual(png, readFileSync("apps/web/public/img/print0.webp"));
      continue;
    }
    const img = await loadImage(png);
    assert.equal(img.width, 3600);
    const ctx = createCanvas(360, 460).getContext("2d");
    ctx.drawImage(img, 0, 0, 360, img.height / 10);
    assert.equal(ctx.getImageData(0, 0, 1, 1).data[3], 0);
    assert(ctx.getImageData(0, 0, 360, 460).data.some((x) => x));
  }
  assert.deepEqual((await call("c", "designs/" + d.id)).layers, layers);
  await call("b", "designs/" + d.id, undefined, 403);
  await call("other", "designs/" + d.id, undefined, 404);
  await call(
    "c",
    "designs",
    {
      ...d,
      projectId: undefined,
      layers: [[{ ...layer, src: "img/../private.png" }], []],
    },
    400,
  );
  await t.test(
    "failed back upload rolls back only the new front and creates no revision",
    async () => {
      const original = [...storage.keys()];
      failBack = true;
      try {
        await call("c", "designs", { ...d, projectId: undefined, layers }, 409);
      } finally {
        failBack = false;
      }
      assert.deepEqual([...storage.keys()], original);
      assert.equal(await db.design.count({ where: { userId: "c" } }), 1);
      await call(
        "c",
        "designs",
        {
          ...d,
          projectId: undefined,
          layers: [[{ ...layer, src: "data:image/png;base64,dGVzdA==" }], []],
        },
        422,
      );
      assert.equal(
        d.printFiles.find((f: any) => f.side === 0).spec.lowResolution,
        false,
      );
      assert.equal(
        d.printFiles.find((f: any) => f.side === 1).spec.lowResolution,
        true,
      );
    },
  );
  const drop = { qty: 1, product: 1, size: "L", price: 1 };
  assert.equal((await call("c", "quote", { items: [drop] })).total, 97);
  const payload = {
    expectedTotal: 180,
    key: randomUUID(),
    address: {
      name: "Test",
      street: "Rue Tunis",
      city: "Tunis",
      region: "Tunis",
      phone: "22123456",
    },
    items: [{ qty: 2, size: "M", designId: d.id, price: 1 }],
  };
  await call("c", "orders", { ...payload, expectedTotal: 1 }, 409);
  await call("a", "orders", payload, 403);
  await call("c", "orders", { ...payload, items: [{ ...drop, qty: 0 }] }, 400);
  await t.test(
    "millime quotes and COD payment snapshots use database prices",
    async () => {
      await db.product.update({
        where: { id: "0" },
        data: { price: "59.135" },
      });
      const items = [{ product: 0, qty: 3, size: "XL", price: 0 }];
      const quote = await call("other", "quote", { items });
      assert.equal(quote.total, 185.405);
      const order = await call("other", "orders", {
        ...payload,
        key: randomUUID(),
        items,
        expectedTotal: 185.405,
      });
      assert.equal(
        (
          await db.payment.findFirstOrThrow({ where: { orderId: order.id } })
        ).amount.toFixed(3),
        "185.405",
      );
      await call("admin", "orders/" + order.id, { status: "CANCELLED" });
    },
  );
  const order = await call("c", "orders", payload);
  assert.equal(order.total, 180);
  assert.deepEqual(await call("c", "orders", payload), order);
  await call(
    "c",
    "orders",
    { ...payload, address: { ...payload.address, name: "Other" } },
    409,
  );
  assert.equal((await call("c", "orders")).length, 1);
  await t.test(
    "direct table grants still deny untrusted reads and writes with RLS",
    async () => {
      const session = pg.getPgClient("postgres", "127.0.0.1");
      await session.connect();
      try {
        await session.query(
          "CREATE ROLE visitor; GRANT USAGE ON SCHEMA public TO visitor; GRANT SELECT,UPDATE ON ALL TABLES IN SCHEMA public TO visitor; SET ROLE visitor",
        );
        for (const table of ["Order", "User", "DesignLayer", "PrintFile"]) {
          assert.equal(
            (await session.query('SELECT * FROM "' + table + '"')).rowCount,
            0,
          );
        }
        assert.equal(
          (await session.query(`UPDATE "User" SET role='admin'`)).rowCount,
          0,
        );
      } finally {
        await session.end();
      }
    },
  );
  const path = "orders/" + order.id;
  await call("c", path, { status: "CONFIRMED" }, 403);
  await call("admin", path, { status: "CONFIRMED" });
  const atelierId = (await call("admin", "me")).ateliers.find(
    (a: any) => a.name === "aa",
  ).id;
  await call("admin", path, {
    status: "ASSIGNED",
    atelierId,
    fabric: "Cotton",
    method: "DTF",
    deadline: new Date(Date.now() + 86400000).toISOString(),
  });
  const [job] = await call("a", "orders");
  assert.equal(job.total, undefined);
  assert.equal(job.address, undefined);
  assert.equal(margin(order.total, job.job.fee, 8), 122);
  assert.deepEqual(await call("b", "orders"), []);
  for (const f of [
    ...job.items[0].files,
    ...job.items[0].previews,
    job.items[0].designLayers[0].asset,
  ]) {
    await call("b", "files/" + f.id, undefined, 404);
    await call("a", "files/" + f.id);
  }
  await call("b", path, { status: "ACCEPTED" }, 403);
  await call("a", path, { status: "SEWING" }, 409);
  await t.test(
    "assigned QC media, handover, stage aliases and workshop earnings",
    async () => {
      const image = createCanvas(20, 20).toDataURL("image/png");
      const route = "jobs/" + job.job.id + "/photos";
      await call("a", route, { image }, 404);
      for (const status of steps.slice(3)) {
        await call(status === "DELIVERED" ? "admin" : "a", path, { status });
        if (status === "QUALITY_CONTROL") {
          await call("b", route, { image }, 404);
          await call("a", route, { image: "data:image/png;base64,AAAA" }, 422);
          const photo = await call("a", route, { image });
          const url = "photos/" + photo.id;
          await call("a", url);
          await call("b", url, undefined, 404);
          await call("c", url, undefined, 403);
          await call("admin", url);
        }
      }
      assert.equal((await call("a", "orders"))[0].job.stage, "COMPLETED");
      assert.equal((await call("a", "jobs/earnings")).earned, 50);
      assert.equal((await call("b", "jobs/earnings")).earned, 0);
    },
  );
  assert.deepEqual(
    (await call("c", "orders"))[0].events.map((e: any) => e.status),
    steps,
  );
  await t.test(
    "capacity, rejection, reassignment and cancellation revoke workshop access",
    async () => {
      const other = await call("c", "designs", {
        ...d,
        projectId: undefined,
        layers: [layers[0], []],
      });
      const file = "files/" + other.printFiles[0].id;
      const newOrder = await call("c", "orders", {
        ...payload,
        key: randomUUID(),
        expectedTotal: other.price + 8,
        items: [{ qty: 1, size: other.size, designId: other.id }],
      });
      const route = "orders/" + newOrder.id;
      const assignment = {
        status: "ASSIGNED",
        atelierId,
        deadline: new Date(Date.now() + 86400000).toISOString(),
        fabric: "Cotton",
        method: "DTF",
      };
      await call("admin", route, { status: "CONFIRMED" });
      const active = await call("c", "orders", {
        ...payload,
        key: randomUUID(),
        items: [drop],
        expectedTotal: 97,
      });
      await call("admin", "orders/" + active.id, { status: "CONFIRMED" });
      await call("admin", "orders/" + active.id, assignment);
      await call("admin", route, assignment, 409);
      await call("admin", "orders/" + active.id, { status: "CANCELLED" });
      await call("admin", route, assignment);
      await call("a", file);
      await call("a", route, { status: "REJECTED" });
      await call("a", file, undefined, 404);
      assert.deepEqual(
        (await call("a", "orders")).find((o: any) => o.id === newOrder.id)
          .items[0].files,
        [],
      );
      await call("admin", route, { status: "CONFIRMED" });
      const second = (await call("admin", "me")).ateliers.find(
        (a: any) => a.name === "bb",
      );
      await call("admin", route, { ...assignment, atelierId: second.id });
      await call("a", file, undefined, 404);
      await call("a", route, { status: "ACCEPTED" }, 403);
      await call("b", file);
      await call("admin", route, { status: "CANCELLED" });
      await call("b", file, undefined, 404);
      await call("c", file);
    },
  );
  await t.test(
    "mobile Studio through atelier downloads and localized tracking",
    async (child) => browserFlow(child, addr.port, app, storage),
  );
  await t.test(
    "wearer-relative zones, draft conflicts, immutable order history, duplication and restore",
    async () => {
      const text = (value: string) => ({
        ...layer,
        text: value,
        ink: "#171717",
        face: "Bold",
      });
      const zones = [[], [], [text("LEFT")], [text("RIGHT")], [text("LABEL")]];
      const draft = {
        kind: 1,
        side: 2,
        gsm: 400,
        method: "DTG",
        size: "M",
        shade: 3,
        layers: zones,
        expectedRevision: 0,
      };
      await call(
        "c",
        "draft",
        {
          ...draft,
          side: 0,
          layers: [[{ ...layer, src: "data:image/png;base64,AAAA" }], []],
        },
        422,
        "PUT",
      );
      assert.equal((await call("c", "draft", draft, 200, "PUT")).revision, 1);
      await call("c", "draft", draft, 409, "PUT");
      assert.deepEqual((await call("c", "draft")).data.layers, zones);
      assert.equal(await call("other", "draft"), null);
      await call("c", "designs", { ...draft, gsm: 180 }, 400);
      const updated = await call("c", "designs", {
        ...draft,
        projectId: d.projectId,
        baseVersion: 1,
      });
      assert.equal(updated.version, 2);
      assert.equal(updated.gsm, 400);
      assert.deepEqual(
        updated.printFiles.map((p: any) => p.side).sort(),
        [2, 3, 4],
      );
      assert.deepEqual(
        (await call("c", "designs/" + updated.id)).layers,
        zones,
      );
      const file = (side: number) =>
        storage.get("c/" + updated.id + "/" + side + ".png")!;
      assert(!file(2).equals(file(3)));
      assert.deepEqual(updated.previews.map((p: any) => p.view).sort(), [
        "back",
        "front",
        "left",
        "right",
      ]);
      assert.equal(
        await db.designPreview.count({ where: { designId: updated.id } }),
        4,
      );
      await call("other", "files/" + updated.previews[0].id, undefined, 404);
      await call(
        "other",
        "projects/" + d.projectId + "/versions",
        undefined,
        404,
      );
      await call("other", "projects/" + d.projectId, undefined, 404, "DELETE");
      await call("c", "designs/" + d.id + "/restore", { baseVersion: 1 }, 409);
      const restored = await call("c", "designs/" + d.id + "/restore", {
        baseVersion: 2,
      });
      assert.equal(restored.version, 3);
      assert.deepEqual(
        (await call("c", "designs/" + restored.id)).layers,
        layers,
      );
      const copy = await call("c", "designs/" + updated.id + "/duplicate", {});
      assert.notEqual(copy.projectId, d.projectId);
      assert.equal(copy.version, 1);
      assert.equal(
        (await call("c", "projects/" + d.projectId + "/versions")).length,
        3,
      );
      await call("c", "projects/" + d.projectId, undefined, 200, "DELETE");
      await call("c", "designs/" + d.id, undefined, 404);
      await call("c", "quote", { items: payload.items }, 404);
      const existing = await db.order.findUniqueOrThrow({
        where: { id: order.id },
        include: { orderItems: true },
      });
      assert.equal(existing.orderItems[0].designId, d.id);
      assert.equal(existing.total.toNumber(), 180);
      await call("a", "files/" + d.printFiles[0].id);
    },
  );
  await t.test(
    "image jobs enforce owner, quota, replay, edits, retry and terminal timeout without network",
    async () => {
      const request = { key: randomUUID(), prompt: "Falcon graphic" };
      await call("c", "generations", request, 503);
      const png = createCanvas(12, 12).toBuffer("image/png");
      let calls = 0;
      services.images = {
        model: "mock",
        dailyLimit: 3,
        async generate({ reference, prompt }) {
          ++calls;
          if (calls === 1) throw { status: 429 };
          if (prompt === "timeout") return new Promise(() => {});
          if (prompt === "edit") assert.deepEqual(reference, png);
          return { png, usage: { total: 42 } };
        },
      };
      await call("a", "generations", request, 403);
      await call(
        "c",
        "generations",
        { ...request, reference: "https://example.org" },
        400,
      );
      const first = await call("c", "generations", request, 202);
      assert.equal((await call("c", "generations", request)).id, first.id);
      await call("c", "generations", { ...request, prompt: "changed" }, 409);
      await Promise.all([workOnce(db, services), workOnce(db, services)]);
      assert.equal(calls, 1);
      const where = { id: first.id };
      assert.equal(
        (await call("c", "generations/" + first.id)).status,
        "QUEUED",
      );
      await db.aIGeneration.update({
        where,
        data: { nextAttempt: new Date(0) },
      });
      await workOnce(db, services);
      const result = await db.aIGeneration.findUniqueOrThrow({ where });
      assert.deepEqual(result.usage, { total: 42 });
      assert.equal(result.costMillimes, null);
      await call("other", "generations/" + first.id + "/image", undefined, 404);
      const image = await call("c", "generations/" + first.id + "/image");
      assert.equal(
        image.src,
        "data:image/png;base64," + png.toString("base64"),
      );
      await call(
        "other",
        "generations",
        { ...request, previous: first.id },
        404,
      );
      await call(
        "c",
        "generations",
        { key: randomUUID(), prompt: "edit", reference: image.src },
        202,
      );
      await workOnce(db, services);
      await call(
        "c",
        "generations",
        { key: randomUUID(), prompt: "timeout", previous: first.id },
        202,
      );
      await workOnce(db, services, 30);
      await workOnce(db, services);
      const history = await call("c", "generations");
      assert.equal(history[0].errorCode, "TIMEOUT");
      assert.equal(history[1].status, "COMPLETED");
      assert.equal(history[1].resultPath, undefined);
      assert.equal(calls, 4);
      await call("c", "generations", { ...request, key: randomUUID() }, 429);
      services.images = undefined;
    },
  );
  await t.test(
    "guest carts, owner isolation, atomic COD, stale revision and cancellation",
    async () => {
      assert.equal((await call("guest", "me")).guest, true);
      await call("guest", "generations", undefined, 403);
      const cart = { items: [{ ...drop, gsm: 400 }], revision: 0 };
      await call(
        "guest",
        "cart",
        { ...cart, items: payload.items },
        404,
        "PUT",
      );
      assert.equal((await call("guest", "cart", cart, 200, "PUT")).revision, 1);
      assert.equal((await call("guest", "cart")).items[0].gsm, 400);
      assert.equal((await call("other", "cart")).items.length, 0);
      await call("guest", "cart", cart, 409, "PUT");
      const items = [{ ...drop, gsm: 400, qty: 2 }];
      await call("guest", "cart", { items, revision: 1 }, 200, "PUT");
      const input = {
        ...payload,
        items,
        key: randomUUID(),
        cartRevision: 2,
        expectedTotal: 186,
      };
      await call("guest", "orders", { ...input, cartRevision: 1 }, 409);
      await call(
        "guest",
        "orders",
        { ...input, address: { ...input.address, phone: "11111111" } },
        400,
      );
      const [one, two] = await Promise.all([
        call("guest", "orders", input),
        call("guest", "orders", input),
      ]);
      assert.equal(one.id, two.id);
      assert.equal((await call("guest", "cart")).items.length, 0);
      assert.equal((await call("guest", "orders")).length, 1);
      const path = "orders/" + one.id + "/cancellation";
      await call("other", path, {}, 404);
      await call("guest", path, {});
      assert((await call("guest", "orders"))[0].cancellationRequestedAt);
      await call("admin", "orders/" + one.id, { status: "CANCELLED" });
      assert.equal(
        (await db.payment.findFirstOrThrow({ where: { orderId: one.id } }))
          .state,
        "CANCELLED",
      );
    },
  );
  await t.test(
    "creator publishing, private prints, deadline, withdrawal, atomic activation and commissions",
    async () => {
      await call("artist", "me");
      const profile = { slug: "tunisia-art", bio: "Test" };
      await call("artist", "creator", profile, 403, "PUT");
      await db.user.update({
        where: { id: "artist" },
        data: { role: "creator" },
      });
      await call("artist", "creator", profile, 200, "PUT");
      const art = await call("artist", "designs", {
        kind: 1,
        shade: 1,
        size: "M",
        layers,
      });
      await call(
        "artist",
        "collections",
        { title: "Test", designs: [d.id] },
        404,
      );
      const collection = await call("artist", "collections", {
        title: "Test",
        designs: [art.id],
      });
      const terms = {
        collectionId: collection.id,
        designId: art.id,
        minQuantity: 5,
        deadline: new Date(Date.now() + 3600000).toISOString(),
      };
      await call(
        "artist",
        "drops",
        { ...terms, deadline: new Date(0).toISOString() },
        400,
      );
      const drop = await call("artist", "drops", terms);
      assert.equal(drop.unitPrice, 77.4);
      const page = await call("other", "collections");
      assert.equal(page[0].designs[0].printFiles, undefined);
      await call("other", "collection-previews/" + art.previews[0].id);
      await call(
        "other",
        "collection-previews/" + d.previews[0].id,
        undefined,
        404,
      );
      const route = "drops/" + drop.id + "/participation";
      const pledge = { qty: 2, address: payload.address, expectedTotal: 162.8 };
      await call("artist", route, pledge, 403, "PUT");
      await call("guest", route, pledge, 403, "PUT");
      await call("other", route, { ...pledge, expectedTotal: 1 }, 409, "PUT");
      await call("other", route, pledge, 200, "PUT");
      await call("other", route, undefined, 200, "DELETE");
      assert.equal((await call("other", "participations")).length, 0);
      await call("other", route, pledge, 200, "PUT");
      assert.equal(
        (
          await call(
            "c",
            route,
            { ...pledge, qty: 3, expectedTotal: 240.2 },
            200,
            "PUT",
          )
        ).status,
        "ACTIVE",
      );
      await call("other", route, pledge, 409, "PUT");
      const commissions = await call("artist", "creator/commissions");
      assert.deepEqual(
        commissions
          .map((c: any) => c.amount)
          .sort((a: number, b: number) => a - b),
        [7.74, 11.61],
      );
      const participant = (await call("other", "participations"))[0];
      assert(participant.orderId);
      assert.equal(participant.address, undefined);
      await call("other", "files/" + art.printFiles[0].id, undefined, 404);
    },
  );
  await t.test(
    "admin gates, commerce pause, disabled users, reconciliation and redacted analytics",
    async () => {
      const put = (who: string, path: string, data: unknown, status = 200) =>
        call(who, "admin/" + path, data, status, "PUT");
      const patch = (who: string, path: string, data: unknown, status = 200) =>
        call(who, "admin/" + path, data, status, "PATCH");
      await call("other", "admin/customers", undefined, 403);
      await call("admin", "admin/products");
      await call("admin", "admin/customers");
      await patch("admin", "customers/other", { role: "creator" }, 403);
      await patch("admin", "customers/other", { disabled: true });
      await call("other", "me", undefined, 403);
      await patch("admin", "customers/other", { disabled: false });
      await call("other", "me");
      await call("boss", "me");
      await db.user.update({
        where: { id: "boss" },
        data: { role: "super_admin" },
      });
      await patch("boss", "customers/other", { role: "super_admin" }, 400);
      await patch("boss", "customers/guest", { role: "creator" }, 409);
      await patch("boss", "customers/other", { role: "creator" });
      await put("admin", "settings", { acceptOrders: false }, 403);
      await put("boss", "settings", { acceptOrders: false });
      await call(
        "c",
        "orders",
        { ...payload, key: randomUUID(), items: [drop], expectedTotal: 97 },
        503,
      );
      await put("boss", "settings", { acceptOrders: true });
      const r = await call("admin", "admin/pricing");
      await put("boss", "pricing", { ...r.data, deliveryMillimes: -1 }, 400);
      await put("boss", "pricing", r.data);
      await patch("admin", "products/1", { price: 89.001, active: true });
      assert.equal((await call("c", "quote", { items: [drop] })).total, 97.001);
      const jobs = await call("admin", "admin/generations");
      assert(jobs.length && jobs[0].prompt === undefined);
      const cost = "generations/" + jobs[0].id + "/cost";
      await patch("admin", cost, { costMillimes: 111 });
      await patch("admin", cost, { costMillimes: 222 }, 409);
      const dashboard = await call("admin", "admin/analytics");
      assert.equal(dashboard.ai._sum.costMillimes, 111);
      assert.equal(dashboard.delivered._sum.total, 180);
      const [commission] = await call("admin", "admin/commissions");
      await call(
        "admin",
        "admin/commissions/" + commission.id + "/approve",
        {},
        409,
      );
      assert(
        (await call("admin", "audit")).logs.some(
          (l: any) => l.action === "RECONCILE_AI_COST",
        ),
      );
    },
  );
  const usage = await call("admin", "audit");
  assert(
    usage.ai.some(
      (u: any) => u.state === "completed" && u.model === "gpt-image-2.6-flare",
    ),
  );
  assert(
    usage.ai.some(
      (u: any) =>
        u.state === "completed" && u.model === "gpt-image-2.6-sunburst",
    ),
  );
  await call("c", "audit", undefined, 403);
});
