import express from "express";
import type { PrismaClient, AIGeneration } from "@prisma/client";
import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import { actor } from "./auth.ts";
import { check, limit } from "./http.ts";
import { canDesign, raster } from "../../packages/shared/domain.ts";
import { inspectUpload } from "./print.ts";
import type { Services } from "./app.ts";

export type ImageProvider = {
  model: string;
  dailyLimit: number;
  generate(input: {
    model: string;
    prompt: string;
    reference?: Buffer;
    signal: AbortSignal;
  }): Promise<{ png: Buffer; usage?: Record<string, number> }>;
};
const fields = {
  id: true,
  model: true,
  prompt: true,
  status: true,
  createdAt: true,
  errorCode: true,
  costMillimes: true,
  attempts: true,
};
const input = z
  .strictObject({
    key: z.uuid(),
    prompt: z.string().trim().min(2).max(1000),
    reference: raster.optional(),
    previous: z.uuid().optional(),
  })
  .refine((x) => !(x.reference && x.previous));
function owner(res: express.Response) {
  const u = actor(res);
  check(canDesign(u.role) && !res.locals.guest);
  return u.id;
}
export function generations(
  api: express.Router,
  db: PrismaClient,
  s: Services,
) {
  api.get("/generations", async (_req, res) =>
    res.json(
      await db.aIGeneration.findMany({
        where: { userId: owner(res) },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: fields,
      }),
    ),
  );
  api.get("/generations/:id", async (req, res) => {
    const job = await db.aIGeneration.findFirst({
      where: { id: req.params.id, userId: owner(res) },
      select: fields,
    });
    check(job, 404);
    res.json(job);
  });
  api.get("/generations/:id/image", async (req, res) => {
    const job = await db.aIGeneration.findFirst({
      where: { id: req.params.id, userId: owner(res), status: "COMPLETED" },
    });
    check(job?.resultPath, 404);
    res.json({
      src:
        "data:image/png;base64," +
        (await s.get(job.resultPath)).toString("base64"),
    });
  });
  api.post(
    "/generations",
    limit(12),
    express.json({ limit: "17mb" }),
    async (req, res) => {
      const userId = owner(res),
        provider = s.images;
      check(provider, 503);
      const body = input.parse(req.body),
        { key, prompt, reference, previous } = body;
      const requestHash = createHash("sha256")
        .update(JSON.stringify(body))
        .digest("hex");
      const where = { userId_key: { userId, key } };
      const existing = await db.aIGeneration.findUnique({
        where,
        select: { ...fields, requestHash: true },
      });
      if (existing) {
        const { requestHash: hash, ...result } = existing;
        check(hash === requestHash, 409);
        return res.json(result);
      }
      const id = randomUUID();
      let referencePath: string | undefined;
      if (previous) {
        const source = await db.aIGeneration.findFirst({
          where: { id: previous, userId, status: "COMPLETED" },
        });
        check(source?.resultPath, 404);
        referencePath = source.resultPath;
      }
      if (reference) {
        const { bytes, meta } = await inspectUpload(reference);
        referencePath =
          userId + "/ai/" + id + "/reference." + meta.mime.slice(6);
        await s.put(referencePath, bytes, meta.mime);
      }
      try {
        const job = await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId} FOR UPDATE`;
          const again = await tx.aIGeneration.findUnique({
            where,
            select: { ...fields, requestHash: true },
          });
          if (again) {
            const { requestHash: hash, ...result } = again;
            check(hash === requestHash, 409);
            return result;
          }
          const used = await tx.aIGeneration.count({
            where: {
              userId,
              createdAt: { gte: new Date(Date.now() - 86400000) },
            },
          });
          check(used < provider.dailyLimit, 429);
          return tx.aIGeneration.create({
            data: {
              id,
              userId,
              key,
              requestHash,
              model: provider.model,
              prompt,
              referencePath,
            },
            select: fields,
          });
        });
        res.status(job.id === id ? 202 : 200).json(job);
      } finally {
        if (
          reference &&
          referencePath &&
          (await db.aIGeneration
            .findUnique({ where: { id }, select: { id: true } })
            .catch(() => undefined)) === null
        )
          await s
            .remove([referencePath])
            .catch(() => console.error('{"event":"reference_cleanup_failed"}'));
      }
    },
  );
}

export async function workOnce(
  db: PrismaClient,
  s: Services,
  timeoutMs = 180000,
) {
  const provider = s.images;
  if (!provider) return;
  const jobs = db.aIGeneration;
  // A lost response may still have cost money. Never reclaim an uncertain paid request.
  await jobs.updateMany({
    where: {
      status: "RUNNING",
      claimedAt: { lt: new Date(Date.now() - 300000) },
    },
    data: { status: "FAILED", errorCode: "INTERRUPTED" },
  });
  const job = await jobs.findFirst({
    where: { status: "QUEUED", nextAttempt: { lte: new Date() } },
    orderBy: { createdAt: "asc" },
  });
  if (!job) return;
  const where = { id: job.id, status: "QUEUED" };
  const claimed = await jobs.updateMany({
    where,
    data: {
      status: "RUNNING",
      attempts: { increment: 1 },
      claimedAt: new Date(),
    },
  });
  if (!claimed.count) return;
  await perform(job);
  async function perform(j: AIGeneration) {
    const where = { id: j.id, status: "RUNNING" };
    const signal = AbortSignal.timeout(timeoutMs);
    let step = "REFERENCE";
    try {
      const reference = j.referencePath
        ? await s.get(j.referencePath)
        : undefined;
      signal.throwIfAborted();
      step = "PROVIDER";
      const result = await Promise.race([
        provider!.generate({
          model: j.model,
          prompt: j.prompt,
          reference,
          signal,
        }),
        new Promise<never>((_, reject) =>
          signal.addEventListener("abort", () => reject(signal.reason), {
            once: true,
          }),
        ),
      ]);
      step = "OUTPUT";
      if (result.usage)
        await jobs.update({ where, data: { usage: result.usage } });
      await inspectUpload(
        "data:image/png;base64," + result.png.toString("base64"),
      );
      const resultPath = j.userId + "/ai/" + j.id + "/original.png";
      step = "STORAGE";
      await s.put(resultPath, result.png);
      await jobs.update({
        where,
        data: { status: "COMPLETED", resultPath, errorCode: null },
      });
    } catch (error) {
      const retry =
        step === "PROVIDER" &&
        !signal.aborted &&
        (error as { status?: number })?.status === 429 &&
        j.attempts < 2;
      await jobs.updateMany({
        where,
        data: {
          status: retry ? "QUEUED" : "FAILED",
          errorCode: retry ? "RATE_LIMIT" : signal.aborted ? "TIMEOUT" : step,
          nextAttempt: new Date(Date.now() + 15000 * 2 ** j.attempts),
        },
      });
    }
  }
}
