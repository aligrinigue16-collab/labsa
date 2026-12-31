import express from "express";
import { rateLimit } from "express-rate-limit";
import { PrismaClient, Prisma } from "@prisma/client";
import { z } from "zod";
import { randomUUID, createHash } from "node:crypto";
import {
  actions,
  colors,
  price,
  design,
  basket,
  checkout,
  models,
} from "../../packages/shared/domain.ts";
import { render } from "./print.ts";
export interface Services {
  authenticate(token: string): Promise<{ id: string; email?: string } | null>;
  put(path: string, data: Buffer): Promise<void>;
  remove(paths: string[]): Promise<void>;
  sign(path: string, filename: string): Promise<string>;
}
function check(condition: unknown, status = 403): asserts condition {
  if (!condition) throw Object.assign(new Error(), { status });
}
export function application(db: PrismaClient, services: Services) {
  const app = express(),
    api = express.Router();
  app.disable("x-powered-by");
  // Check the migrated database without disclosing records or connection errors.
  app.get("/healthz", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      await db.product.findFirst({ select: { id: true } });
      res.status(200).json({ ready: true });
    } catch {
      res.status(503).json({ ready: false });
    }
  });
  app.use("/api", rateLimit({ limit: 180, windowMs: 60000 }), api);
  api.use(async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    check(token, 401);
    const identity = await services.authenticate(token);
    check(identity, 401);
    res.locals.actor = await db.user.upsert({
      where: { id: identity.id },
      update: {},
      create: { id: identity.id, email: identity.email },
      include: { atelierMember: true },
    });
    next();
  });
  type Actor = Prisma.UserGetPayload<{ include: { atelierMember: true } }>;
  const actor = (res: express.Response): Actor => res.locals.actor;
  const admin = (res: express.Response) => {
    check(actor(res).role === "admin");
    return actor(res).id;
  };
  const files = { select: { id: true, side: true, spec: true } };
  api.get("/me", async (req, res) => {
    const { id, role } = actor(res);
    res.json({
      id,
      role,
      designs:
        role === "customer"
          ? await db.design.findMany({
              where: { userId: id },
              orderBy: { createdAt: "desc" },
              select: {
                id: true,
                createdAt: true,
                shade: true,
                size: true,
                kind: true,
                price: true,
                printFiles: files,
              },
            })
          : [],
      ateliers: role === "admin" ? await db.atelier.findMany() : [],
    });
  });
  api.post(
    "/designs",
    rateLimit({ limit: 12, windowMs: 60000 }),
    express.json({ limit: "16mb" }),
    async (req, res) => {
      check(actor(res).role === "customer");
      const userId = actor(res).id,
        d = design.parse(req.body),
        id = randomUUID();
      const prints = [];
      const uploads: { path: string; png: Buffer }[] = [];
      for (const side of [0, 1])
        if (d.layers[side].length) {
          const { png, spec } = await render(d, side).catch(() => {
            throw Object.assign(Error(), { status: 422 });
          });
          const path = userId + "/" + id + "/" + side + ".png";
          uploads.push({ path, png });
          prints.push({ side, path, spec });
        }
      const { layers, ...attrs } = d;
      // Render both sides before writing any objects. Roll back our own uploads on failure.
      const written: string[] = [];
      try {
        for (const { path, png } of uploads) {
          await services.put(path, png);
          written.push(path);
        }
        const saved = await db.design.create({
          data: {
            ...attrs,
            userId,
            id,
            price: price(d),
            designLayers: {
              create: layers.flatMap((list, side) =>
                list.map((data, position) => ({ side, position, data })),
              ),
            },
            printFiles: { create: prints },
          },
          include: { printFiles: files },
        });
        res.json(saved);
      } catch (error) {
        if (written.length) {
          // A dropped database connection can leave the commit outcome unknown.
          // Preserve files when we cannot rule out an existing design.
          const persisted = await db.design
            .findUnique({ where: { id }, select: { id: true } })
            .catch(() => undefined);
          if (persisted === null)
            await services
              .remove(written)
              .catch(() => console.error("Print cleanup failed", id));
        }
        throw error;
      }
    },
  );
  api.get("/designs/:id", async (req, res) => {
    const d = await db.design.findFirst({
      where: { id: req.params.id, userId: actor(res).id },
      include: { designLayers: { orderBy: { position: "asc" } } },
    });
    check(d, 404);
    res.json({
      kind: d.kind,
      size: d.size,
      shade: d.shade,
      side: d.designLayers.some((l) => l.side === 0) ? 0 : 1,
      layers: [0, 1].map((s) =>
        d.designLayers.filter((l) => l.side === s).map((l) => l.data),
      ),
    });
  });
  api.use(express.json({ limit: "64kb" }));
  async function quote(userId: string, items: z.infer<typeof basket>["items"]) {
    const lines = await Promise.all(
      items.map(async (i) => {
        if (i.designId) {
          const d = await db.design.findFirst({
            where: { id: i.designId, userId },
          });
          check(d, 404);
          check(i.size === d.size, 409);
          return {
            designId: d.id,
            description: [
              d.kind ? "Hoodie" : "T-shirt",
              colors[d.shade],
              d.size,
            ].join(" · "),
            price: d.price,
            qty: i.qty,
          };
        }
        const v = await db.variant.findFirst({
          where: {
            productId: String(i.product),
            size: i.size,
            product: { active: true },
          },
          include: { product: true },
        });
        check(v, 404);
        return {
          variantId: v.id,
          description: [v.product.name, v.color, v.size].join(" · "),
          price: v.product.price,
          qty: i.qty,
        };
      }),
    );
    const total = 8 + lines.reduce((n, l) => n + l.price * l.qty, 0);
    return { total, lines };
  }
  api.post("/quote", async (req, res) => {
    const { id, role } = actor(res);
    check(role === "customer");
    res.json(await quote(id, basket.parse(req.body).items));
  });
  api.post("/orders", async (req, res) => {
    const { id: userId, role } = actor(res);
    check(role === "customer");
    const input = checkout.parse(req.body);
    const { address, key, items, expectedTotal } = input;
    const requestHash = createHash("sha256")
      .update(JSON.stringify(input))
      .digest("hex");
    const where = { userId_key: { userId, key } };
    const existing = await db.order.findUnique({ where });
    if (existing) {
      check(existing.requestHash === requestHash, 409);
      return res.json({ id: existing.id, total: existing.total });
    }
    const { total, lines } = await quote(userId, items);
    check(total === expectedTotal, 409);
    const result = await db.order
      .upsert({
        where,
        update: {},
        create: {
          key,
          requestHash,
          address,
          userId,
          total,
          orderItems: { create: lines },
          productionEvents: { create: { userId, status: "PENDING" } },
        },
      })
      .catch(async (e) => {
        if (e.code === "P2002") return db.order.findUniqueOrThrow({ where });
        throw e;
      });
    check(result.requestHash === requestHash, 409);
    res.json({ id: result.id, total: result.total });
  });
  api.get("/orders", async (req, res) => {
    const { role, id, atelierMember: m } = actor(res);
    const staff = role === "atelier",
      boss = role === "admin";
    if (staff) check(m);
    const orders = await db.order.findMany({
      where: boss
        ? {}
        : staff
          ? { productionJob: { atelierId: m!.atelierId } }
          : { userId: id },
      orderBy: { createdAt: "desc" },
      include: {
        productionJob: true,
        productionEvents: { orderBy: { createdAt: "asc" } },
        orderItems: { include: { design: { select: { printFiles: files } } } },
      },
    });
    res.json(
      orders.map((o) => ({
        id: o.id,
        status: o.status,
        createdAt: o.createdAt,
        actions: actions(role, o.status),
        events: o.productionEvents.map((e) => ({
          status: e.status,
          at: e.createdAt,
          note: boss ? e.note : undefined,
        })),
        ...(!staff && { total: o.total, address: o.address }),
        ...((staff || boss) && { job: o.productionJob }),
        items: o.orderItems.map((i) => ({
          description: i.description,
          qty: i.qty,
          files:
            staff && ["REJECTED", "CANCELLED"].includes(o.status)
              ? []
              : (i.design?.printFiles ?? []),
        })),
      })),
    );
  });
  api.get("/files/:id", async (req, res) => {
    const { role, id, atelierMember: m } = actor(res);
    if (role === "atelier") check(m);
    const file = await db.printFile.findFirst({
      where: {
        id: req.params.id,
        ...(role === "admin"
          ? {}
          : {
              design:
                role === "atelier" && m
                  ? {
                      orderItems: {
                        some: {
                          order: {
                            productionJob: { atelierId: m.atelierId },
                            status: { notIn: ["REJECTED", "CANCELLED"] },
                          },
                        },
                      },
                    }
                  : { userId: id },
            }),
      },
    });
    check(file, 404);
    res.json({
      url: await services.sign(
        file.path,
        "LEBSA-" + file.id + "-" + (file.side ? "back" : "front") + ".png",
      ),
    });
  });
  api.post("/ateliers", async (req, res) => {
    const userId = admin(res);
    const { memberId, ...data } = z
      .object({
        name: z.string().trim().min(2).max(80),
        capacity: z.int().positive().max(10000),
        fee: z.int().positive().max(100000),
        memberId: z.uuid(),
      })
      .parse(req.body);
    await db.$transaction(async (tx) => {
      const member = await tx.user.findFirst({
        where: { id: memberId, role: "customer" },
      });
      check(member, 404);
      await tx.user.update({
        where: { id: member.id, role: "customer" },
        data: { role: "atelier" },
      });
      const a = await tx.atelier.create({
        data: { ...data, atelierMembers: { create: { userId: member.id } } },
      });
      await tx.auditLog.create({
        data: { userId, action: "CREATE_ATELIER", target: a.id },
      });
    });
    res.json({ ok: true });
  });
  api.post("/orders/:id", async (req, res) => {
    const { role, id: userId, atelierMember: m } = actor(res),
      id = req.params.id;
    const detail = z.string().trim().min(1).max(100).optional();
    const { status, deadline, atelierId, note, fabric, method } = z
      .object({
        status: z.string(),
        fabric: detail,
        method: detail,
        deadline: z.iso.datetime().optional(),
        atelierId: z.uuid().optional(),
        note: z.string().max(500).optional(),
      })
      .parse(req.body);
    await db.$transaction(
      async (tx) => {
        const o = await tx.order.findUnique({
          where: { id },
          include: { productionJob: true, orderItems: true },
        });
        check(o, 404);
        check(
          role === "admin" ||
            (role === "atelier" &&
              m &&
              o.productionJob?.atelierId === m.atelierId),
        );
        check(actions(role, o.status).includes(status), 409);
        if (status === "ASSIGNED") {
          check(
            atelierId &&
              fabric &&
              method &&
              deadline &&
              Date.parse(deadline) > Date.now(),
            400,
          );
          const a = await tx.atelier.findUnique({ where: { id: atelierId } });
          check(a, 404);
          const count = await tx.productionJob.count({
            where: {
              atelierId,
              order: {
                status: {
                  notIn: [
                    "DELIVERED",
                    "RETURNED",
                    "CANCELLED",
                    "REJECTED",
                    "SHIPPED",
                  ],
                },
              },
            },
          });
          check(count < a.capacity, 409);
          const fee = a.fee * o.orderItems.reduce((n, i) => n + i.qty, 0);
          await tx.productionJob.create({
            data: { atelierId, orderId: id, deadline, fee, fabric, method },
          });
        }
        if (status === "CONFIRMED" && o.status === "REJECTED")
          await tx.productionJob.delete({ where: { orderId: id } });
        await tx.order.update({
          where: { id, status: o.status },
          data: {
            status,
            productionEvents: { create: { status, userId, note } },
          },
        });
        await tx.auditLog.create({
          data: { userId, action: status, target: id },
        });
        await tx.notification.create({
          data: { userId: o.userId, message: id + " " + status },
        });
        if (
          o.status === "QUALITY_CONTROL" &&
          o.productionJob &&
          ["READY_FOR_PICKUP", "REWORK", "ISSUE"].includes(status)
        )
          await tx.qualityCheck.create({
            data: {
              jobId: o.productionJob.id,
              passed: status === "READY_FOR_PICKUP",
              note: note ?? "",
            },
          });
      },
      { isolationLevel: "Serializable" },
    );
    res.json({ ok: true });
  });
  api.post(
    "/usage",
    rateLimit({ limit: 6, windowMs: 60000 }),
    async (req, res) => {
      const model = z.enum(models).parse(req.body.model);
      res.json(
        await db.aIUsage.create({
          data: { userId: actor(res).id, model, state: "requested" },
        }),
      );
    },
  );
  api.patch("/usage/:id", async (req, res) => {
    const state = z.enum(["completed", "failed"]).parse(req.body.state);
    res.json(
      await db.aIUsage.updateMany({
        where: { id: req.params.id, userId: actor(res).id, state: "requested" },
        data: { state },
      }),
    );
  });
  api.get("/audit", async (req, res) => {
    admin(res);
    res.json({
      logs: await db.auditLog.findMany({
        take: 100,
        orderBy: { createdAt: "desc" },
      }),
      ai: await db.aIUsage.groupBy({
        by: ["state", "model"],
        _count: true,
        _sum: { costMillimes: true },
      }),
    });
  });
  app.use(((err, req, res, next) => {
    const code =
      err instanceof z.ZodError
        ? 400
        : ["P2034", "P2025", "P2002"].includes(err.code)
          ? 409
          : (err.status ?? 500);
    if (code >= 500) console.error(err.name, err.code);
    res.status(code).json({
      error:
        (
          {
            400: "Check input",
            401: "Sign in",
            403: "Forbidden",
            404: "Not found",
            409: "Conflict or capacity reached",
            413: "Too large",
            422: "Invalid artwork",
          } as Record<number, string>
        )[code] ?? "Service unavailable",
    });
  }) as express.ErrorRequestHandler);
  return app;
}
