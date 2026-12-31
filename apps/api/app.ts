import { rates, unit } from "./pricing.ts";
import { generations, type ImageProvider } from "./generation.ts";
import express from "express";
import {
  check,
  configureHttp,
  limit,
  errors,
  type HttpOptions,
} from "./http.ts";
import { actor, admin, accounts, type AuthService } from "./auth.ts";
import { PrismaClient, Prisma } from "@prisma/client";
import { z } from "zod";
import { workshop, jobStage } from "./workshop.ts";
import { publicCollections, campaigns } from "./campaigns.ts";
import { administration } from "./administration.ts";
import { commerce } from "./commerce.ts";
import {
  isAdmin,
  canDesign,
  actions,
  zones,
  models,
} from "../../packages/shared/domain.ts";
import { files, views, sources, designRoutes, library } from "./designs.ts";
export interface Services extends AuthService {
  developmentPricing?: boolean;
  images?: ImageProvider;
  get(path: string): Promise<Buffer>;
  put(path: string, data: Buffer, mime?: string): Promise<void>;
  remove(paths: string[]): Promise<void>;
  sign(path: string, filename: string): Promise<string>;
}
export function application(
  db: PrismaClient,
  services: Services,
  options: HttpOptions = {},
) {
  const app = express(),
    api = express.Router();
  // Keep the existing numeric TND contract while calculating and storing exact decimals.
  app.set(
    "json replacer",
    function (this: Record<string, unknown>, key: string, value: unknown) {
      const raw = this[key];
      return Prisma.Decimal.isDecimal(raw) ? raw.toNumber() : value;
    },
  );
  configureHttp(app, options, async (_req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      await db.product.findFirst({ select: { id: true } });
      res.status(200).json({ ready: true });
    } catch {
      res.status(503).json({ ready: false });
    }
  });
  app.use("/api", api);
  api.get("/catalogue", async (_req, res) => {
    const r = await rates(db, services.developmentPricing);
    const products = await db.product.findMany({
      where: {
        active: true,
        approved: services.developmentPricing ? undefined : true,
      },
      include: { variants: { orderBy: [{ id: "asc" }] } },
    });
    res.json(
      products
        .filter((p) => p.variants.length)
        .map((p) => ({
          id: p.id,
          name: p.name,
          kind: p.kind,
          price: unit(
            r,
            p.price.mul(1000).toNumber() +
              r.fabricMillimes[
                String(p.variants[0].gsm) as keyof typeof r.fabricMillimes
              ],
          ),
          variants: p.variants.map((v) => ({
            gsm: v.gsm,
            color: v.color,
            size: v.size,
          })),
        })),
    );
  });
  publicCollections(api, db, services);
  accounts(api, db, services);
  designRoutes(api, db, services);
  generations(api, db, services);
  workshop(api, db, services);
  api.get("/me", async (req, res) => {
    const { id, role } = actor(res);
    res.json({
      id,
      role,
      guest: res.locals.guest,
      generation: !res.locals.guest && !!services.images && canDesign(role),
      profile: actor(res).profile ? { name: actor(res).profile!.name } : null,
      designs: canDesign(role) ? await library(db, id) : [],
      ateliers: isAdmin(role) ? await db.atelier.findMany() : [],
    });
  });
  api.use(express.json({ limit: "64kb" }));
  commerce(api, db, services);
  campaigns(api, db, services);
  administration(api, db);
  api.get("/orders", async (req, res) => {
    const { role, id, atelierMember: m } = actor(res);
    const staff = role === "atelier",
      boss = isAdmin(role);
    if (staff) check(m);
    const orders = await db.order.findMany({
      where: boss
        ? {}
        : staff
          ? { productionJob: { atelierId: m!.atelierId } }
          : { userId: id },
      orderBy: { createdAt: "desc" },
      include: {
        productionJob: {
          include: { photos: { select: { id: true, createdAt: true } } },
        },
        productionEvents: { orderBy: { createdAt: "asc" } },
        orderItems: {
          include: {
            design: {
              select: {
                userId: true,
                printFiles: files,
                previews: views,
                designLayers: sources,
                method: true,
                gsm: true,
              },
            },
          },
        },
      },
    });
    res.json(
      orders.map((o) => ({
        id: o.id,
        status: o.status,
        createdAt: o.createdAt,
        cancellationRequestedAt: !staff ? o.cancellationRequestedAt : undefined,
        actions: actions(role, o.status),
        events: o.productionEvents.map((e) => ({
          status: e.status,
          at: e.createdAt,
          note: boss ? e.note : undefined,
        })),
        ...(!staff && {
          total: o.total,
          deliveryFee: o.deliveryFee,
          address: o.address,
        }),
        ...((staff || boss) &&
          o.productionJob && {
            job: {
              ...o.productionJob,
              stage: jobStage(o.status),
              photos:
                staff && ["CANCELLED", "REJECTED"].includes(o.status)
                  ? []
                  : o.productionJob.photos,
            },
          }),
        items: o.orderItems.map((i) => ({
          description: i.description,
          qty: i.qty,
          designLayers:
            (!boss && !staff && i.design?.userId !== id) ||
            (staff && ["REJECTED", "CANCELLED"].includes(o.status))
              ? []
              : (i.design?.designLayers ?? []),
          previews:
            (!boss && !staff && i.design?.userId !== id) ||
            (staff && ["REJECTED", "CANCELLED"].includes(o.status))
              ? []
              : (i.design?.previews ?? []),
          method: i.design?.method,
          gsm: i.design?.gsm,
          files:
            (!boss && !staff && i.design?.userId !== id) ||
            (staff && ["REJECTED", "CANCELLED"].includes(o.status))
              ? []
              : (i.design?.printFiles ?? []),
        })),
      })),
    );
  });
  api.get("/files/:id", async (req, res) => {
    const { role, id, atelierMember: m } = actor(res);
    if (role === "atelier") check(m);
    const scope: Prisma.DesignWhereInput = isAdmin(role)
      ? {}
      : role === "atelier"
        ? {
            orderItems: {
              some: {
                order: {
                  productionJob: { atelierId: m!.atelierId },
                  status: { notIn: ["REJECTED", "CANCELLED"] },
                },
              },
            },
          }
        : { userId: id };
    const where = { id: req.params.id, design: scope };
    const file = await db.printFile.findFirst({ where });
    if (file)
      return res.json({
        url: await services.sign(
          file.path,
          "LEBSA-" +
            file.id +
            "-" +
            zones[file.side].replaceAll("_", "-") +
            ".png",
        ),
      });
    const preview = await db.designPreview.findFirst({ where });
    if (preview)
      return res.json({
        url: await services.sign(
          preview.path,
          "LEBSA-" + preview.id + "-" + preview.view + ".png",
        ),
      });
    const original = await db.artworkAsset.findFirst({
      where: { id: req.params.id, layer: { design: scope } },
    });
    check(original, 404);
    res.json({
      url: await services.sign(
        original.path,
        "LEBSA-" + original.id + "-original." + original.mime.slice(6),
      ),
    });
  });
  api.post("/ateliers", async (req, res) => {
    const userId = admin(res);
    const { memberId, ...data } = z
      .object({
        name: z.string().trim().min(2).max(80),
        capacity: z.int().positive().max(10000),
        fee: z.number().multipleOf(0.001).positive().max(100000),
        memberId: z.uuid(),
      })
      .parse(req.body);
    await db.$transaction(async (tx) => {
      const member = await tx.user.findFirst({
        where: {
          id: memberId,
          role: "customer",
          disabled: false,
          email: { not: null },
        },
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
          include: {
            productionJob: true,
            orderItems: { include: { design: { select: { method: true } } } },
          },
        });
        check(o, 404);
        check(
          isAdmin(role) ||
            (role === "atelier" &&
              m &&
              o.productionJob?.atelierId === m.atelierId),
        );
        check(actions(role, o.status).includes(status), 409);
        if (status === "ISSUE") check(note?.trim(), 400);
        if (status === "CANCELLED")
          await tx.payment.updateMany({
            where: { orderId: id, state: "PENDING" },
            data: { state: "CANCELLED" },
          });
        if (status === "DELIVERED")
          await tx.payment.updateMany({
            where: { orderId: id, method: "COD", state: "PENDING" },
            data: { state: "COLLECTED" },
          });
        if (status === "ASSIGNED") {
          check(
            atelierId &&
              fabric &&
              method &&
              deadline &&
              Date.parse(deadline) > Date.now(),
            400,
          );
          const methods = [
            ...new Set(
              o.orderItems.flatMap((i) => (i.design ? [i.design.method] : [])),
            ),
          ].sort();
          check(
            !methods.length || method.toUpperCase() === methods.join("+"),
            409,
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
          const fee = a.fee.mul(o.orderItems.reduce((n, i) => n + i.qty, 0));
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
  api.post("/usage", limit(6), async (req, res) => {
    const model = z.enum(models).parse(req.body?.model);
    res.json(
      await db.aIUsage.create({
        data: { userId: actor(res).id, model, state: "requested" },
      }),
    );
  });
  api.patch("/usage/:id", async (req, res) => {
    const state = z.enum(["completed", "failed"]).parse(req.body?.state);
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
      generations: await db.aIGeneration.groupBy({
        by: ["status", "model"],
        _count: true,
        _sum: { costMillimes: true },
      }),
      ai: await db.aIUsage.groupBy({
        by: ["state", "model"],
        _count: true,
        _sum: { costMillimes: true },
      }),
    });
  });
  api.use((_req, _res, next) => next({ status: 404 }));
  app.use(errors);
  return app;
}
