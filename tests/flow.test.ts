import { browserFlow } from "./browser.ts";
import { rm } from "node:fs/promises";
import { createServer } from "node:net";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import Postgres from "embedded-postgres";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { application } from "../apps/api/app.ts";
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
  const client = pg.getPgClient("postgres", "127.0.0.1");
  await client.connect();
  try {
    await client.query(
      readFileSync("prisma/migrations/202612300001_v4/migration.sql", "utf8"),
    );
  } finally {
    await client.end();
  }
  const aId = randomUUID(),
    bId = randomUUID();
  const storage = new Map<string, Buffer>();
  const app = application(db, {
    async authenticate(id) {
      return id === "invalid"
        ? null
        : {
            id: id === "a" ? aId : id === "b" ? bId : id,
            email: id + "@example.org",
          };
    },
    async put(p, b) {
      storage.set(p, b);
    },
    async sign(p) {
      assert(storage.has(p));
      return "/test-print/" + p;
    },
  });
  const server = app.listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
  });
  await new Promise((r) => server.once("listening", r));
  const addr = server.address();
  assert(addr && typeof addr !== "string");
  async function call(who: string, path: string, body?: unknown, status = 200) {
    const response = await fetch(
      "http://127.0.0.1:" + (addr as { port: number }).port + "/api/" + path,
      {
        method: body ? "POST" : "GET",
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
  await call("invalid", "me", undefined, 401);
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
  assert.equal(storage.size, 2);
  for (const png of storage.values()) {
    const img = await loadImage(png);
    assert.equal(img.width, 3600);
    const ctx = createCanvas(360, 460).getContext("2d");
    ctx.drawImage(img, 0, 0, 360, img.height / 10);
    assert.equal(ctx.getImageData(0, 0, 1, 1).data[3], 0);
    assert(ctx.getImageData(0, 0, 360, 460).data.some((x) => x));
  }
  assert.deepEqual((await call("c", "designs/" + d.id)).layers, layers);
  await call("b", "designs/" + d.id, undefined, 404);
  await call(
    "c",
    "designs",
    { ...d, layers: [[{ ...layer, src: "img/../private.png" }], []] },
    400,
  );
  const drop = { qty: 1, product: 1, size: "L", price: 1 };
  assert.equal((await call("c", "quote", { items: [drop] })).total, 97);
  const payload = {
    expectedTotal: 180,
    key: randomUUID(),
    address: {
      name: "Test",
      street: "Rue Tunis",
      region: "Tunis",
      phone: "22123456",
    },
    items: [{ qty: 2, size: "M", designId: d.id, price: 1 }],
  };
  await call("c", "orders", { ...payload, expectedTotal: 1 }, 409);
  await call("a", "orders", payload, 403);
  await call("c", "orders", { ...payload, items: [{ ...drop, qty: 0 }] }, 400);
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
  assert.equal(margin(order.total, job.job.fee), 122);
  assert.deepEqual(await call("b", "orders"), []);
  for (const f of job.items[0].files) {
    await call("b", "files/" + f.id, undefined, 404);
    await call("a", "files/" + f.id);
  }
  await call("b", path, { status: "ACCEPTED" }, 403);
  await call("a", path, { status: "SEWING" }, 409);
  for (const status of steps.slice(3))
    await call(
      ["SHIPPED", "DELIVERED"].includes(status) ? "admin" : "a",
      path,
      { status },
    );
  assert.deepEqual(
    (await call("c", "orders"))[0].events.map((e: any) => e.status),
    steps,
  );
  await t.test(
    "mobile Studio through atelier downloads and localized tracking",
    async (child) =>
      browserFlow(child, addr.port, app, storage).catch((e) => {
        console.error(e);
        throw e;
      }),
  );
});
