import { PrismaClient } from "@prisma/client";
import { pathToFileURL } from "node:url";

// V3 examples only. Never treat these as approved retail prices.
export async function seedDevelopment(db: PrismaClient) {
  await db.pricingRule.upsert({
    where: { key: "garments" },
    update: {},
    create: {
      key: "garments",
      development: true,
      data: {
        baseMillimes: [49000, 75000],
        deliveryMillimes: 8000,
        fabricMillimes: { "180": 0, "240": 0, "320": 0, "400": 0 },
        methodMillimes: { DTF: 0, DTG: 0 },
        zoneMillimes: [0, 0, 0, 0, 0],
        areaMillimes: { DTF: 0, DTG: 0 },
        imageRate: 8,
        textRate: 4,
        layerMinimum: 1000,
        layerRounding: 1000,
        marginBps: 0,
        quantityTiers: [],
        commissionBps:500,
        groupTiers: [{min:5,bps:1000}],
      },
    },
  });
  const variants = await db.variant.findMany({ include: { product: true } });
  await db.variant.createMany({
    data: variants.map((v) => ({
      id: v.productId + "-" + v.size + "-alt",
      productId: v.productId,
      color: v.color,
      size: v.size,
      gsm: v.product.kind ? 400 : 180,
    })),
    skipDuplicates: true,
  });
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    process.env.NODE_ENV === "production"
  )
    throw Error("Development seed requires a local database");
  const db = new PrismaClient();
  try {
    await seedDevelopment(db);
  } finally {
    await db.$disconnect();
  }
}
