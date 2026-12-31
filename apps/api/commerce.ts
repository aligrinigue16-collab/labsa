import type express from "express";
import type { PrismaClient, Prisma } from "@prisma/client";
import { z } from "zod";
import { basket, canDesign, checkout } from "../../packages/shared/domain.ts";
import { actor } from "./auth.ts";
import { check, limit } from "./http.ts";
import { quote } from "./pricing.ts";
import { createHash } from "node:crypto";
const cartSchema = z.object({
  items: z.array(basket.shape.items.element).max(30),
  revision: z.int().nonnegative(),
});
function owner(res: express.Response) {
  const u = actor(res);
  check(canDesign(u.role));
  return u.id;
}
type PaymentAdapter = (
  amount: Prisma.Decimal,
) => Prisma.PaymentCreateWithoutOrderInput;
export const cod: PaymentAdapter = (amount) => ({
  amount,
  method: "COD",
  state: "PENDING",
});
export async function checkOrdering(tx: Prisma.TransactionClient) {
  const config = await tx.setting.findUnique({ where: { key: "commerce" } });
  check(
    !config ||
      z.object({ acceptOrders: z.literal(true) }).safeParse(config.value)
        .success,
    503,
  );
}
export function commerce(
  api: express.Router,
  db: PrismaClient,
  options: { developmentPricing?: boolean },
) {
  api.get("/cart", async (_req, res) => {
    const cart = await db.cart.findUnique({
      where: { userId: owner(res) },
      include: {
        cartItems: {
          include: {
            variant: { include: { product: true } },
            design: {
              select: {
                id: true,
                size: true,
                kind: true,
                gsm: true,
                shade: true,
              },
            },
          },
        },
      },
    });
    res.json({
      revision: cart?.revision ?? 0,
      items:
        cart?.cartItems.map(({ qty, design: d, variant: v }) =>
          d
            ? {
                qty,
                designId: d.id,
                size: d.size,
                kind: d.kind,
                shade: d.shade,
                gsm: d.gsm,
              }
            : {
                qty,
                product: Number(v!.productId),
                size: v!.size,
                gsm: v!.gsm,
              },
        ) ?? [],
    });
  });
  api.put("/cart", async (req, res) => {
    const userId = owner(res);
    const { revision, items } = cartSchema.parse(req.body);
    const result = await db.$transaction(async (tx) => {
      const lines = items.length
        ? (await quote(tx, userId, items, options.developmentPricing)).lines
        : [];
      const data = lines.map(({ qty, ...line }) => ({
        qty,
        ...("designId" in line
          ? { designId: line.designId }
          : { variantId: line.variantId }),
      }));
      const select = { revision: true };
      return revision === 0
        ? tx.cart.create({
            data: { userId, cartItems: { create: data } },
            select,
          })
        : tx.cart.update({
            where: { userId, revision },
            data: {
              revision: { increment: 1 },
              cartItems: { deleteMany: {}, create: data },
            },
            select,
          });
    });
    res.json(result);
  });
  api.post("/quote", async (req, res) =>
    res.json(
      await quote(
        db,
        owner(res),
        basket.parse(req.body).items,
        options.developmentPricing,
      ),
    ),
  );
  api.post("/orders", limit(20), async (req, res) => {
    const userId = owner(res);
    const input = checkout.parse(req.body),
      { key, address, items, expectedTotal, cartRevision } = input;
    const requestHash = createHash("sha256")
      .update(JSON.stringify(input))
      .digest("hex");
    const where = { userId_key: { userId, key } };
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId} FOR UPDATE`;
      const existing = await tx.order.findUnique({ where });
      if (existing) {
        check(existing.requestHash === requestHash, 409);
        return existing;
      }
      await checkOrdering(tx);
      const { total, deliveryFee, lines } = await quote(
        tx,
        userId,
        items,
        options.developmentPricing,
      );
      check(total.equals(expectedTotal), 409);
      if (cartRevision) {
        const cart = await tx.cart.findUnique({
          where: { userId, revision: cartRevision },
          include: { cartItems: true },
        });
        check(
          cart &&
            cart.cartItems.length === lines.length &&
            cart.cartItems.every((i) =>
              lines.some(
                (l) =>
                  i.qty === l.qty &&
                  ("designId" in l
                    ? l.designId === i.designId
                    : l.variantId === i.variantId),
              ),
            ),
          409,
        );
        await tx.cart.update({
          where: { userId, revision: cartRevision },
          data: { revision: { increment: 1 }, cartItems: { deleteMany: {} } },
        });
      }
      return tx.order.create({
        data: {
          key,
          requestHash,
          address,
          userId,
          total,
          deliveryFee,
          payments: { create: cod(total) },
          orderItems: { create: lines },
          productionEvents: { create: { userId, status: "PENDING" } },
        },
      });
    });
    res.json({ id: result.id, total: result.total });
  });
  api.post("/orders/:id/cancellation", async (req, res) => {
    const userId = owner(res),
      id = req.params.id;
    await db.$transaction(async (tx) => {
      const o = await tx.order.findFirst({ where: { id, userId } });
      check(o, 404);
      if (o.cancellationRequestedAt) return;
      check(["PENDING", "CONFIRMED", "ASSIGNED"].includes(o.status), 409);
      await tx.order.update({
        where: { id, userId, status: o.status, cancellationRequestedAt: null },
        data: { cancellationRequestedAt: new Date() },
      });
      await tx.auditLog.create({
        data: { userId, target: id, action: "REQUEST_CANCELLATION" },
      });
    });
    res.json({ ok: true });
  });
}
