import express from "express";
import type { PrismaClient, Prisma } from "@prisma/client";
import { z } from "zod";
import { actor, admin } from "./auth.ts";
import { check } from "./http.ts";
import { pricing } from "./pricing.ts";

const price = z.number().multipleOf(0.001).positive().max(100000);
const retail = z.strictObject({ price, active: z.boolean() });
const settings = z.strictObject({ acceptOrders: z.boolean() });
const customerFields = {
  id: true,
  role: true,
  disabled: true,
  createdAt: true,
  profile: { select: { name: true } },
};

export function administration(api: express.Router, db: PrismaClient) {
  const router = express.Router();
  api.use("/admin", router);
  router.use((_req, res, next) => {
    admin(res);
    next();
  });
  function audit(
    res: express.Response,
    action: string,
    target: string,
    fn: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ) {
    const userId = admin(res);
    return db.$transaction(
      async (tx) => {
        const result = await fn(tx);
        await tx.auditLog.create({ data: { userId, action, target } });
        return result;
      },
      { isolationLevel: "Serializable" },
    );
  }
  router.get("/customers", async (req, res) => {
    const after = z.string().min(1).max(100).optional().parse(req.query.after);
    res.json(
      await db.user.findMany({
        where: { role: { in: ["customer", "creator"] }, id: { gt: after } },
        orderBy: { id: "asc" },
        take: 100,
        select: customerFields,
      }),
    );
  });
  router.patch("/customers/:id", async (req, res) => {
    const id = req.params.id;
    const data = z
      .strictObject({
        disabled: z.boolean().optional(),
        role: z.enum(["customer", "creator"]).optional(),
      })
      .refine((x) => Object.keys(x).length > 0)
      .parse(req.body);
    check(id !== admin(res));
    if (data.role) check(actor(res).role === "super_admin");
    res.json(
      await audit(res, "UPDATE_CUSTOMER", id, async (tx) => {
        const u = await tx.user.findFirst({
          where: { id, role: { in: ["creator", "customer"] } },
        });
        check(u, 404);
        if (data.role === "creator") check(u.email, 409);
        return tx.user.update({ where: { id }, data, select: customerFields });
      }),
    );
  });
  router.get("/products", async (_req, res) =>
    res.json(await db.product.findMany({ include: { variants: true } })),
  );
  router.patch("/products/:id", async (req, res) => {
    const id = req.params.id,
      data = retail.parse(req.body);
    res.json(
      await audit(res, "APPROVE_PRODUCT", id, (tx) =>
        tx.product.update({ where: { id }, data: { ...data, approved: true } }),
      ),
    );
  });
  router.patch("/ateliers/:id", async (req, res) => {
    const id = req.params.id,
      data = z
        .strictObject({
          name: z.string().trim().min(2).max(80),
          capacity: z.int().positive().max(10000),
          fee: price,
        })
        .parse(req.body);
    res.json(
      await audit(res, "UPDATE_ATELIER", id, (tx) =>
        tx.atelier.update({ where: { id }, data }),
      ),
    );
  });
  router.get("/pricing", async (_req, res) =>
    res.json(await db.pricingRule.findUnique({ where: { key: "garments" } })),
  );
  router.put("/pricing", async (req, res) => {
    check(actor(res).role === "super_admin");
    const data = pricing.parse(req.body);
    res.json(
      await audit(res, "SET_PRICING", "garments", (tx) =>
        tx.pricingRule.upsert({
          where: { key: "garments" },
          create: { key: "garments", data, development: false },
          update: { data, development: false },
        }),
      ),
    );
  });
  router.get("/settings", async (_req, res) =>
    res.json(
      (await db.setting.findUnique({ where: { key: "commerce" } }))?.value ?? {
        acceptOrders: true,
      },
    ),
  );
  router.put("/settings", async (req, res) => {
    check(actor(res).role === "super_admin");
    const value = settings.parse(req.body);
    await audit(res, "SET_ORDERING", "commerce", (tx) =>
      tx.setting.upsert({
        where: { key: "commerce" },
        create: { key: "commerce", value },
        update: { value },
      }),
    );
    res.json(value);
  });
  router.get("/commissions", async (_req, res) =>
    res.json(
      await db.commission.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { item: { select: { order: { select: { status: true } } } } },
      }),
    ),
  );
  router.post("/commissions/:id/approve", async (req, res) => {
    const id = req.params.id;
    res.json(
      await audit(res, "APPROVE_COMMISSION", id, async (tx) => {
        const record = await tx.commission.findFirst({
          where: {
            id,
            approvedAt: null,
            item: { order: { status: "DELIVERED" } },
          },
        });
        check(record, 409);
        return tx.commission.update({
          where: { id },
          data: { approvedAt: new Date() },
        });
      }),
    );
  });
  router.get("/generations", async (_req, res) =>
    res.json(
      await db.aIGeneration.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          status: true,
          model: true,
          attempts: true,
          usage: true,
          costMillimes: true,
          createdAt: true,
          errorCode: true,
        },
      }),
    ),
  );
  router.patch("/generations/:id/cost", async (req, res) => {
    const id = req.params.id;
    const data = z
      .strictObject({ costMillimes: z.int().nonnegative().max(2147483647) })
      .parse(req.body);
    res.json(
      await audit(res, "RECONCILE_AI_COST", id, (tx) =>
        tx.aIGeneration.update({
          where: {
            id,
            status: { in: ["COMPLETED", "FAILED"] },
            costMillimes: null,
          },
          data,
          select: { id: true, costMillimes: true },
        }),
      ),
    );
  });
  router.get("/analytics", async (_req, res) => {
    const [delivered, orders, workshops, late, ai, unreconciled] =
      await db.$transaction(
        [
          db.order.aggregate({
            where: { status: "DELIVERED" },
            _sum: { total: true, deliveryFee: true },
            _count: true,
          }),
          db.order.groupBy({
            by: ["status"],
            orderBy: { status: "asc" },
            _count: true,
          }),
          db.productionJob.groupBy({
            by: ["atelierId"],
            orderBy: { atelierId: "asc" },
            where: { order: { status: "DELIVERED" } },
            _sum: { fee: true },
            _count: true,
          }),
          db.productionJob.count({
            where: {
              deadline: { lt: new Date() },
              order: {
                status: {
                  notIn: [
                    "SHIPPED",
                    "DELIVERED",
                    "CANCELLED",
                    "RETURNED",
                    "REJECTED",
                    "READY_FOR_PICKUP",
                  ],
                },
              },
            },
          }),
          db.aIGeneration.aggregate({
            _sum: { costMillimes: true },
            _count: true,
          }),
          db.aIGeneration.count({
            where: {
              costMillimes: null,
              status: { in: ["COMPLETED", "FAILED"] },
            },
          }),
        ],
        { isolationLevel: "RepeatableRead" },
      );
    res.json({ delivered, orders, workshops, late, ai, unreconciled });
  });
}
