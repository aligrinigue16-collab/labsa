import type express from "express";
import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { actor } from "./auth.ts";
import { check, limit } from "./http.ts";
import { rates, unit, garmentCost } from "./pricing.ts";
import { cod, checkOrdering } from "./commerce.ts";
import { checkout, colors, canDesign } from "../../packages/shared/domain.ts";
import type { Services } from "./app.ts";

function creator(res: express.Response) {
  const u = actor(res);
  check(u.role === "creator" && !res.locals.guest);
  return u.id;
}
const published = {
  publishedAt: { not: null },
  creator: { user: { role: "creator", disabled: false } },
};
export function publicCollections(
  api: express.Router,
  db: PrismaClient,
  s: Services,
) {
  api.get("/collections", async (_req, res) => {
    const rows = await db.collection.findMany({
      where: published,
      take: 50,
      orderBy: { publishedAt: "desc" },
      select: {
        id: true,
        title: true,
        creator: { select: { slug: true, bio: true } },
        designs: {
          where: { design: { project: { deletedAt: null } } },
          select: {
            design: {
              select: {
                id: true,
                kind: true,
                size: true,
                method: true,
                gsm: true,
                shade: true,
                previews: { select: { id: true, view: true } },
              },
            },
          },
        },
        drops: {
          where: {
            status: "OPEN",
            deadline: { gt: new Date() },
            design: { project: { deletedAt: null } },
          },
          select: {
            id: true,
            designId: true,
            deadline: true,
            minQuantity: true,
            unitPrice: true,
            deliveryFee: true,
            participants: { select: { qty: true } },
          },
        },
      },
    });
    res.json(
      rows.map(({ drops, designs, ...rest }) => ({
        ...rest,
        designs: designs.map((d) => d.design),
        drops: drops.map(({ participants, ...drop }) => ({
          ...drop,
          quantity: participants.reduce((n, p) => n + p.qty, 0),
        })),
      })),
    );
  });
  api.get("/collection-previews/:id", limit(40), async (req, res) => {
    const p = await db.designPreview.findFirst({
      where: {
        id: String(req.params.id),
        design: {
          project: { deletedAt: null },
          collections: { some: { collection: published } },
        },
      },
    });
    check(p, 404);
    res.json({
      url: await s.sign(p.path, "LEBSA-" + p.id + "-" + p.view + ".png"),
    });
  });
}
export function campaigns(api: express.Router, db: PrismaClient, s: Services) {
  api.put("/creator", async (req, res) => {
    const userId = creator(res);
    const data = z
      .strictObject({
        slug: z.string().regex(/^[a-z0-9-]{3,40}$/),
        bio: z.string().trim().max(500),
      })
      .parse(req.body);
    res.json(
      await db.creator.upsert({
        where: { userId },
        update: data,
        create: { userId, ...data },
      }),
    );
  });
  api.get("/creator/commissions", async (_req, res) =>
    res.json(
      await db.commission.findMany({
        where: { creatorId: creator(res) },
        select: {
          id: true,
          amount: true,
          approvedAt: true,
          createdAt: true,
          item: { select: { qty: true, order: { select: { status: true } } } },
        },
      }),
    ),
  );
  api.post("/collections", async (req, res) => {
    const creatorId = creator(res);
    const { title, designs } = z
      .strictObject({
        title: z.string().trim().min(2).max(90),
        designs: z.array(z.uuid()).min(1).max(20),
      })
      .parse(req.body);
    check(await db.creator.findUnique({ where: { userId: creatorId } }), 409);
    check(
      (await db.design.count({
        where: {
          id: { in: designs },
          userId: creatorId,
          project: { deletedAt: null },
        },
      })) === designs.length,
      404,
    );
    res.json(
      await db.collection.create({
        data: {
          creatorId,
          title,
          publishedAt: new Date(),
          designs: { create: designs.map((designId) => ({ designId })) },
        },
      }),
    );
  });
  api.post("/drops", async (req, res) => {
    const userId = creator(res);
    const data = z
      .strictObject({
        collectionId: z.uuid(),
        designId: z.uuid(),
        minQuantity: z.int().min(2).max(250),
        deadline: z.iso.datetime(),
      })
      .parse(req.body);
    check(Date.parse(data.deadline) > Date.now(), 400);
    const d = await db.design.findFirst({
      where: {
        id: data.designId,
        userId,
        project: { deletedAt: null },
        collections: {
          some: {
            collectionId: data.collectionId,
            collection: { creatorId: userId, ...published },
          },
        },
      },
      include: {
        designLayers: { select: { data: true } },
        printFiles: { select: { spec: true, side: true } },
      },
    });
    check(d, 404);
    const r = await rates(db, s.developmentPricing);
    check(r.commissionBps !== undefined, 503);
    res.json(
      await db.groupDrop.create({
        data: {
          ...data,
          commissionBps: r.commissionBps,
          unitPrice: unit(
            r,
            garmentCost(r, d, d.designLayers, d.printFiles),
            1,
            data.minQuantity,
          ),
          deliveryFee: new Prisma.Decimal(r.deliveryMillimes).div(1000),
        },
      }),
    );
  });
  api.get("/participations", async (_req, res) =>
    res.json(
      await db.dropParticipant.findMany({
        where: { userId: actor(res).id },
        select: {
          qty: true,
          orderId: true,
          drop: {
            select: { id: true, deadline: true, status: true, unitPrice: true },
          },
        },
      }),
    ),
  );
  const change: express.RequestHandler = async (req, res) => {
    const userId = actor(res).id,
      id = String(req.params.id);
    check(canDesign(actor(res).role) && !res.locals.guest);
    const input =
      req.method === "DELETE"
        ? null
        : z
            .strictObject({
              qty: z.int().min(1).max(50),
              address: checkout.shape.address,
              expectedTotal: checkout.shape.expectedTotal,
            })
            .parse(req.body);
    const result = await db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "GroupDrop" WHERE id=${id} FOR UPDATE`;
        const drop = await tx.groupDrop.findUnique({
          where: { id },
          include: {
            collection: {
              include: {
                creator: {
                  select: { user: { select: { role: true, disabled: true } } },
                },
              },
            },
            design: { include: { project: true } },
          },
        });
        check(drop, 404);
        const {
          design: d,
          deliveryFee,
          unitPrice: price,
          commissionBps,
        } = drop;
        const where = { dropId: id, userId };
        if (!input) {
          check(
            !(await tx.dropParticipant.findFirst({
              where: { ...where, orderId: { not: null } },
            })),
            409,
          );
          await tx.dropParticipant.deleteMany({
            where: { ...where, orderId: null },
          });
          return { joined: false };
        }
        await checkOrdering(tx);
        check(
          !drop.collection.creator.user.disabled &&
            drop.status === "OPEN" &&
            drop.deadline.getTime() > Date.now() &&
            drop.collection.publishedAt &&
            drop.collection.creator.user.role === "creator" &&
            d &&
            !d.project.deletedAt &&
            price &&
            deliveryFee &&
            commissionBps != null,
          409,
        );
        check(userId !== d.userId);
        check(
          price.mul(input.qty).add(deliveryFee).equals(input.expectedTotal),
          409,
        );
        const data = { qty: input.qty, address: input.address };
        await tx.dropParticipant.upsert({
          where: { dropId_userId: where },
          update: data,
          create: { ...where, ...data },
        });
        const people = await tx.dropParticipant.findMany({
          where: { dropId: id },
        });
        const quantity = people.reduce((n, p) => n + p.qty, 0);
        if (quantity < drop.minQuantity) return { quantity, status: "OPEN" };
        await tx.groupDrop.update({
          where: { id, status: "OPEN" },
          data: { status: "ACTIVE" },
        });
        for (const p of people) {
          const total = price.mul(p.qty).add(deliveryFee);
          const order = await tx.order.create({
            data: {
              userId: p.userId,
              key: "drop-" + id,
              requestHash: "drop-" + id,
              address: checkout.shape.address.parse(p.address),
              total,
              deliveryFee,
              status: "CONFIRMED",
              payments: { create: cod(total) },
              productionEvents: {
                create: { status: "CONFIRMED", userId: p.userId },
              },
              orderItems: {
                create: {
                  qty: p.qty,
                  price,
                  designId: d.id,
                  description: [
                    drop.collection.title,
                    d.kind ? "Hoodie" : "T-shirt",
                    colors[d.shade],
                    d.gsm + " gsm",
                    d.method,
                    d.size,
                  ].join(" · "),
                  commission: {
                    create: {
                      creatorId: d.userId,
                      amount: price
                        .mul(p.qty)
                        .mul(commissionBps)
                        .div(10000)
                        .toDecimalPlaces(3),
                    },
                  },
                },
              },
            },
          });
          await tx.dropParticipant.update({
            where: { dropId_userId: { dropId: id, userId: p.userId } },
            data: { orderId: order.id, address: Prisma.DbNull },
          });
        }
        await tx.auditLog.create({
          data: { userId, action: "ACTIVATE_DROP", target: id },
        });
        return { quantity, status: "ACTIVE" };
      },
      { timeout: 20000 },
    );
    res.json(result);
  };
  api.put("/drops/:id/participation", change);
  api.delete("/drops/:id/participation", change);
}
