import { Prisma } from "@prisma/client";
import { z } from "zod";
import { basket, colors } from "../../packages/shared/domain.ts";
import { check } from "./http.ts";
const money = z.int().min(0).max(10000000);
const methods = z.strictObject({ DTF: money, DTG: money });
const tiers = z
  .array(
    z.strictObject({ min: z.int().positive(), bps: z.int().min(0).max(9999) }),
  )
  .max(100);
export const pricing = z.strictObject({
  baseMillimes: z.array(money.positive()).length(2),
  deliveryMillimes: money,
  fabricMillimes: z.record(z.enum(["180", "240", "320", "400"]), money),
  methodMillimes: methods,
  areaMillimes: methods,
  zoneMillimes: z.array(money).length(5),
  imageRate: money,
  textRate: money,
  layerMinimum: money,
  layerRounding: money.positive(),
  marginBps: z.int().min(0).max(10000),
  quantityTiers: tiers,
  groupTiers: tiers,
  commissionBps: z.int().min(0).max(10000).optional(),
});
type Rates = z.infer<typeof pricing>;
type DB = Prisma.TransactionClient;
export async function rates(db: DB, dev = false) {
  const row = await db.pricingRule.findUnique({ where: { key: "garments" } });
  check(row && (!row.development || dev), 503);
  const result = pricing.safeParse(row.data);
  check(result.success, 503);
  return result.data;
}
const placements = z.object({
  placements: z.array(
    z.object({
      width: z.number().nonnegative(),
      height: z.number().nonnegative(),
    }),
  ),
});
type Garment = { kind: number; gsm: number; method: string };
function fabric(r: Rates, gsm: number) {
  const amount = r.fabricMillimes[String(gsm) as keyof Rates["fabricMillimes"]];
  check(amount !== undefined, 409);
  return amount;
}
export function garmentCost(
  r: Rates,
  d: Garment,
  layers: { data: unknown }[],
  prints: { side: number; spec: unknown }[],
) {
  const method = z.enum(["DTF", "DTG"]).parse(d.method);
  let sum =
    r.baseMillimes[d.kind] + fabric(r, d.gsm) + r.methodMillimes[method];
  for (const print of prints) {
    sum += r.zoneMillimes[print.side];
    for (const p of placements.parse(print.spec).placements) {
      // Stored placement sizes are in cm, rounded to hundredths.
      sum += Math.round(
        (Math.round(p.width * 100) *
          Math.round(p.height * 100) *
          r.areaMillimes[method]) /
          10000,
      );
    }
  }
  for (const { data } of layers) {
    const a = z
      .object({ scale: z.number().min(8).max(42), src: z.string().optional() })
      .parse(data);
    const rate = a.src ? r.imageRate : r.textRate;
    sum += Math.max(
      r.layerMinimum,
      Math.round((a.scale ** 2 * rate) / r.layerRounding) * r.layerRounding,
    );
  }
  return sum;
}
export function unit(r: Rates, base: number, qty = 1, groupQty = 0) {
  function discount(t: Rates["quantityTiers"], count: number) {
    return Math.max(0, ...t.filter((x) => x.min <= count).map((x) => x.bps));
  }
  let value = new Prisma.Decimal(base);
  for (const bps of [
    r.marginBps,
    -discount(r.quantityTiers, qty),
    -discount(r.groupTiers, groupQty),
  ])
    value = value
      .mul(10000 + bps)
      .div(10000)
      .round();
  check(value.gt(0) && value.lte(60000000000), 409);
  return value.div(1000);
}
export async function quote(
  db: DB,
  userId: string,
  items: z.infer<typeof basket>["items"],
  dev = false,
) {
  const r = await rates(db, dev);
  const qty = items.reduce((n, i) => n + i.qty, 0);
  const lines = await Promise.all(
    items.map(async (i) => {
      if (i.designId) {
        const d = await db.design.findFirst({
          where: { id: i.designId, userId, project: { deletedAt: null } },
          include: {
            designLayers: { select: { data: true } },
            printFiles: { select: { side: true, spec: true } },
          },
        });
        check(d, 404);
        check(i.size === d.size && (!i.gsm || i.gsm === d.gsm), 409);
        return {
          designId: d.id,
          description: [
            d.kind ? "Hoodie" : "T-shirt",
            colors[d.shade],
            d.gsm + " gsm",
            d.method,
            d.size,
          ].join(" · "),
          price: unit(r, garmentCost(r, d, d.designLayers, d.printFiles), qty),
          qty: i.qty,
        };
      }
      const v = await db.variant.findFirst({
        where: {
          productId: String(i.product),
          size: i.size,
          product: { active: true, approved: dev ? undefined : true },
          gsm: i.gsm,
        },
        orderBy: [{ id: "asc" }],
        include: { product: true },
      });
      check(v, 404);
      return {
        variantId: v.id,
        description: [v.product.name, v.color, v.gsm + " gsm", v.size].join(
          " · ",
        ),
        price: unit(
          r,
          v.product.price.mul(1000).toNumber() + fabric(r, v.gsm),
          qty,
        ),
        qty: i.qty,
      };
    }),
  );
  const deliveryFee = new Prisma.Decimal(r.deliveryMillimes).div(1000);
  const total = lines.reduce((n, l) => n.add(l.price.mul(l.qty)), deliveryFee);
  return { total, deliveryFee, lines };
}
