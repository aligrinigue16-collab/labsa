import { z } from "zod";
export const regions =
  "Ariana|Béja|Ben Arous|Bizerte|Gabès|Gafsa|Jendouba|Kairouan|Kasserine|Kébili|Le Kef|Mahdia|La Manouba|Médenine|Monastir|Nabeul|Sfax|Sidi Bouzid|Siliana|Sousse|Tataouine|Tozeur|Tunis|Zaghouan".split(
    "|",
  );
export const colors = ["White", "Charcoal", "Forest", "Cobalt", "Sand"];
export const size = z.enum(["XS", "S", "M", "L", "XL", "XXL"]);
const binary = z.int().min(0).max(1);
const point = z.number().min(0).max(1000);
export const raster = z
  .string()
  .max(16800064)
  .regex(/^data:image\/(png|webp|jpeg);base64,[a-zA-Z0-9+/]+=*$/);
const layer = z
  .object({
    x: point,
    y: point,
    angle: z.number().min(-180).max(180),
    scale: z.number().min(8).max(42),
  })
  .and(
    z.union([
      z.object({
        src: z.union([raster, z.string().regex(/^img\/print[0-3]\.webp$/)]),
        label: z.string().max(100).optional(),
        original: raster.optional(),
      }),
      z.object({
        text: z
          .string()
          .max(50)
          .refine((t) => !!t.trim()),
        ink: z.string().regex(/^#[0-9a-f]{6}$/i),
        face: z.enum(["Bold", "Condensed", "Serif", "Mono"]),
      }),
    ]),
  );
const side = z.array(layer).max(10);
export const zones = [
  "front",
  "back",
  "left_sleeve",
  "right_sleeve",
  "neck_label",
] as const;
export const garment = z
  .object({
    kind: binary,
    shade: z.int().min(0).max(4),
    size,
    gsm: z.int().optional(),
    method: z.enum(["DTF", "DTG"]).default("DTF"),
    layers: z.union([
      z.tuple([side, side]),
      z.tuple([side, side, side, side, side]),
    ]),
  })
  .transform((d) => ({ ...d, gsm: d.gsm ?? (d.kind ? 320 : 240) }))
  .refine((d) => (d.kind ? [320, 400] : [180, 240]).includes(d.gsm));
export const design = garment.refine((d) => d.layers.flat().length > 0);
export type Design = z.infer<typeof design>;
export function price(d: Design) {
  return (
    (d.kind ? 75 : 49) +
    d.layers
      .flat()
      .reduce(
        (n, a) =>
          n +
          Math.max(1, Math.round(a.scale ** 2 * ("src" in a ? 0.008 : 0.004))),
        0,
      )
  );
}
export const basket = z.object({
  items: z
    .array(
      z
        .object({
          qty: z.int().min(1).max(50),
          designId: z.uuid().optional(),
          gsm: z.int().positive().optional(),
          product: z.int().min(0).max(7).optional(),
          size,
        })
        .refine((i) => !!i.designId !== (i.product !== undefined)),
    )
    .min(1)
    .max(30),
});
export const checkout = basket.extend({
  key: z.uuid(),
  expectedTotal: z.number().multipleOf(0.001).positive(),
  address: z.object({
    name: z.string().trim().min(2).max(100),
    phone: z.string().regex(/^[2-579]\d{7}$/),
    region: z.enum(regions),
    street: z.string().trim().min(5).max(250),
  }),
});
export const roles: readonly string[] = [
  "customer",
  "creator",
  "atelier",
  "admin",
  "super_admin",
];
export const isAdmin = (role: string) =>
  role === "admin" || role === "super_admin";
export const canDesign = (role: string) =>
  role === "customer" || role === "creator";
export const steps = [
  "PENDING",
  "CONFIRMED",
  "ASSIGNED",
  "ACCEPTED",
  "CUTTING",
  "SEWING",
  "PRINTING",
  "QUALITY_CONTROL",
  "READY_FOR_PICKUP",
  "SHIPPED",
  "DELIVERED",
];
export function actions(role: string, status: string): string[] {
  const i = steps.indexOf(status);
  if (isAdmin(role)) {
    if (status === "DELIVERED") return ["RETURNED"];
    if (status === "REJECTED") return ["CONFIRMED", "CANCELLED"];
    if (i < 0 || i === 9) return i === 9 ? ["DELIVERED"] : [];
    return [...(i < 2 || i === 8 ? [steps[i + 1]] : []), "CANCELLED"];
  }
  if (role !== "atelier") return [];
  if (status === "ISSUE") return ["REWORK"];
  if (status === "REWORK") return ["QUALITY_CONTROL", "ISSUE"];
  if (i < 2 || i > 7) return [];
  return [
    steps[i + 1],
    ...(i === 2 ? ["REJECTED"] : i === 7 ? ["REWORK", "ISSUE"] : ["ISSUE"]),
  ];
}
export const margin = (total: number, fee: number) =>
  (Math.round(total * 1000) - 8000 - Math.round(fee * 1000)) / 1000;
export const models = [
  "gpt-image-2.6-flare",
  "gpt-image-2.6-sunburst",
] as const;
