import { garmentCost, unit, rates } from "./pricing.ts";
import express from "express";
import type { Prisma, PrismaClient } from "@prisma/client";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  canDesign,
  design,
  garment,
  zones,
  type Design,
} from "../../packages/shared/domain.ts";
import { actor } from "./auth.ts";
import { check, limit } from "./http.ts";
import type { Services } from "./app.ts";
import { render, validateRaster, validateLayers } from "./print.ts";
import { previews } from "./previews.ts";

export const files = { select: { id: true, side: true, spec: true } };
export const sources = {
  where: { asset: { isNot: null } },
  select: {
    side: true,
    position: true,
    asset: { select: { id: true, width: true, height: true, mime: true } },
  },
};
export const views = { select: { id: true, view: true } };
const summary = {
  id: true,
  projectId: true,
  version: true,
  createdAt: true,
  gsm: true,
  method: true,
  shade: true,
  size: true,
  kind: true,
  price: true,
  printFiles: files,
  previews: views,
  designLayers: sources,
} as const;
const revision = z
  .object({
    projectId: z.uuid().optional(),
    baseVersion: z.int().positive().optional(),
  })
  .refine((o) => !!o.projectId === !!o.baseVersion);
const parseBody = express.json({ limit: "24mb" });
const authored = (res: express.Response) => {
  const who = actor(res);
  check(canDesign(who.role));
  return who.id;
};
function sourceBytes(src: string) {
  return src.startsWith("img/")
    ? readFile("apps/web/public/" + src)
    : Buffer.from(src.split(",")[1], "base64");
}

export function designRoutes(
  api: express.Router,
  db: PrismaClient,
  storage: Services,
) {
  const saves = limit(12);
  async function read(userId: string, id: string) {
    const d = await db.design.findFirst({
      where: { id, userId, project: { deletedAt: null } },
      include: { designLayers: { orderBy: { position: "asc" } } },
    });
    check(d, 404);
    const layers = zones.map((_, s) =>
      d.designLayers.filter((l) => l.side === s).map((l) => l.data),
    );
    // Old two-side clients can continue loading their original layer array.
    const data = design.parse({
      kind: d.kind,
      shade: d.shade,
      size: d.size,
      gsm: d.gsm,
      method: d.method,
      layers: layers.slice(2).some((list) => list.length)
        ? layers
        : layers.slice(0, 2),
    });
    return {
      ...data,
      projectId: d.projectId,
      baseVersion: d.version,
      side: layers.findIndex((a) => a.length),
    };
  }
  async function save(
    userId: string,
    d: Design,
    parent: z.infer<typeof revision>,
  ) {
    const { projectId, baseVersion } = parent;
    if (projectId) {
      const project = await db.designProject.findFirst({
        where: { id: projectId, userId, deletedAt: null },
      });
      check(project, 404);
      check(project.currentVersion === baseVersion, 409);
    }
    const r = await rates(db, storage.developmentPricing);
    await validateLayers(d);
    const id = randomUUID(),
      prefix = userId + "/" + id + "/";
    const prints: Prisma.PrintFileUncheckedCreateWithoutDesignInput[] = [];
    const uploads: { path: string; bytes: Buffer; mime?: string }[] = [];
    const images = new Map<number, Buffer>();
    const layers: Prisma.DesignLayerUncheckedCreateWithoutDesignInput[] = [];
    for (const [side, list] of d.layers.entries()) {
      if (!list.length) continue;
      const { png, spec } = await render(d, side).catch(() => {
        throw Object.assign(Error(), { status: 422 });
      });
      const path = prefix + side + ".png";
      images.set(side, png);
      uploads.push({ path, bytes: png });
      prints.push({ side, path, spec });
      for (const [position, data] of list.entries()) {
        const layer: Prisma.DesignLayerUncheckedCreateWithoutDesignInput = {
          side,
          position,
          data,
        };
        if ("src" in data) {
          const source = data.original ?? data.src;
          const bytes = await sourceBytes(source);
          const meta = validateRaster(bytes, source);
          const path =
            prefix +
            "originals/" +
            side +
            "-" +
            position +
            "." +
            meta.mime.slice(6);
          uploads.push({ path, bytes, mime: meta.mime });
          layer.asset = { create: { path, ...meta } };
        }
        layers.push(layer);
      }
    }
    const previewsData = (await previews(d, images)).map(({ view, png }) => {
      const path = prefix + "views/" + view + ".png";
      uploads.push({ path, bytes: png });
      return { path, view };
    });
    const written: string[] = [];
    try {
      for (const { path, bytes, mime } of uploads) {
        await storage.put(path, bytes, mime);
        written.push(path);
      }
      return await db.$transaction(async (tx) => {
        // Compare and increment the version under the project row lock. A competing save gets a conflict.
        const project = projectId
          ? await tx.designProject.update({
              where: {
                id: projectId,
                userId,
                currentVersion: baseVersion,
                deletedAt: null,
              },
              data: { currentVersion: { increment: 1 } },
            })
          : await tx.designProject.create({ data: { userId } });
        return tx.design.create({
          data: {
            id,
            userId,
            projectId: project.id,
            version: project.currentVersion,
            kind: d.kind,
            shade: d.shade,
            size: d.size,
            method: d.method,
            gsm: d.gsm,
            price: unit(r, garmentCost(r, d, layers, prints)),
            designLayers: { create: layers },
            printFiles: { create: prints },
            previews: { create: previewsData },
          },
          select: summary,
        });
      });
    } catch (error) {
      // Keep files if a failed connection leaves the commit outcome unknown.
      if (
        written.length &&
        (await db.design
          .findUnique({ where: { id }, select: { id: true } })
          .catch(() => undefined)) === null
      )
        await storage
          .remove(written)
          .catch(() =>
            console.error(
              JSON.stringify({ event: "print_cleanup_failed", id }),
            ),
          );
      throw error;
    }
  }
  api.get("/draft", async (_req, res) => {
    const draft = await db.designDraft.findUnique({
      where: { userId: authored(res) },
      select: { revision: true, data: true, updatedAt: true },
    });
    res.json(draft);
  });
  api.put("/draft", limit(30), parseBody, async (req, res) => {
    const userId = authored(res);
    const { expectedRevision } = z
      .object({ expectedRevision: z.int().nonnegative() })
      .parse(req.body);
    const parent = revision.parse(req.body);
    if (parent.projectId)
      check(
        await db.designProject.findFirst({
          where: { id: parent.projectId, userId, deletedAt: null },
        }),
        404,
      );
    const data = {
      ...garment.parse(req.body),
      ...parent,
      side: z
        .int()
        .min(0)
        .max(4)
        .parse(req.body.side ?? 0),
    };
    check(data.side < data.layers.length, 400);
    await validateLayers(data, true);
    const select = { revision: true, updatedAt: true };
    res.json(
      expectedRevision === 0
        ? await db.designDraft.create({ data: { userId, data }, select })
        : await db.designDraft.update({
            where: { userId, revision: expectedRevision },
            data: { revision: { increment: 1 }, data },
            select,
          }),
    );
  });
  api.post("/designs", saves, parseBody, async (req, res) =>
    res.json(
      await save(
        authored(res),
        design.parse(req.body),
        revision.parse(req.body),
      ),
    ),
  );
  api.get("/designs/:id", async (req, res) =>
    res.json(await read(authored(res), req.params.id)),
  );
  api.get("/projects/:id/versions", async (req, res) => {
    const project = await db.designProject.findFirst({
      where: { id: req.params.id, userId: authored(res), deletedAt: null },
      select: { versions: { orderBy: { version: "desc" }, select: summary } },
    });
    check(project, 404);
    res.json(project.versions);
  });
  api.post("/designs/:id/duplicate", saves, async (req, res) => {
    const userId = authored(res);
    res.json(await save(userId, await read(userId, String(req.params.id)), {}));
  });
  api.post(
    "/designs/:id/restore",
    saves,
    express.json({ limit: "1kb" }),
    async (req, res) => {
      const userId = authored(res),
        d = await read(userId, String(req.params.id));
      res.json(
        await save(userId, d, {
          projectId: d.projectId,
          baseVersion: z.int().positive().parse(req.body?.baseVersion),
        }),
      );
    },
  );
  api.delete("/projects/:id", async (req, res) => {
    const userId = authored(res);
    const result = await db.designProject.updateMany({
      where: { id: req.params.id, userId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    check(result.count, 404);
    await db.designDraft.deleteMany({
      where: { userId, data: { path: ["projectId"], equals: req.params.id } },
    });
    res.json({ ok: true });
  });
}
export async function library(db: PrismaClient, userId: string) {
  const projects = await db.designProject.findMany({
    where: { userId, deletedAt: null },
    orderBy: { updatedAt: "desc" },
    select: {
      updatedAt: true,
      versions: { take: 1, orderBy: { version: "desc" }, select: summary },
    },
  });
  return projects.map((p) => ({ ...p.versions[0], updatedAt: p.updatedAt }));
}
