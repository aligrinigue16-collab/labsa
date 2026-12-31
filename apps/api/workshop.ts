import express from "express";
import type { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { raster, isAdmin } from "../../packages/shared/domain.ts";
import { check, limit } from "./http.ts";
import { actor } from "./auth.ts";
import { inspectUpload } from "./print.ts";
import type { Services } from "./app.ts";
export function jobStage(status: string) {
  const names: Record<string, string> = {
    ASSIGNED: "PENDING",
    ACCEPTED: "ACCEPTED",
    PRINTING: "PRINTING",
    QUALITY_CONTROL: "QUALITY_CONTROL",
    READY_FOR_PICKUP: "READY",
    SHIPPED: "HANDED_TO_DELIVERY",
    DELIVERED: "COMPLETED",
    REJECTED: "CANCELLED",
    CANCELLED: "CANCELLED",
    RETURNED: "CANCELLED",
  };
  return names[status] ?? "IN_PRODUCTION";
}
export function workshop(api: express.Router, db: PrismaClient, s: Services) {
  api.get("/jobs/earnings", async (_req, res) => {
    const u = actor(res);
    check(u.role === "atelier" && u.atelierMember);
    const jobs = await db.productionJob.aggregate({
      where: {
        atelierId: u.atelierMember.atelierId,
        order: { status: "DELIVERED" },
      },
      _sum: { fee: true },
      _count: true,
    });
    res.json({ completed: jobs._count, earned: jobs._sum.fee ?? 0 });
  });
  api.post(
    "/jobs/:id/photos",
    limit(10),
    express.json({ limit: "17mb" }),
    async (req, res) => {
      const u = actor(res);
      check(u.role === "atelier" && u.atelierMember);
      const where = {
        id: String(req.params.id),
        atelierId: u.atelierMember.atelierId,
        order: { status: { in: ["QUALITY_CONTROL", "ISSUE", "REWORK"] } },
      };
      const job = await db.productionJob.findFirst({ where });
      check(job, 404);
      const { bytes, meta } = await inspectUpload(
        raster.parse(req.body?.image),
      );
      const id = randomUUID(),
        path = "qc/" + job.id + "/" + id + "." + meta.mime.slice(6);
      await s.put(path, bytes, meta.mime);
      try {
        await db.$transaction(
          async (tx) => {
            check(await tx.productionJob.findFirst({ where }), 409);
            check(
              (await tx.qualityPhoto.count({ where: { jobId: job.id } })) < 12,
              409,
            );
            await tx.qualityPhoto.create({ data: { id, path, jobId: job.id } });
            await tx.auditLog.create({
              data: { userId: u.id, action: "QC_PHOTO", target: id },
            });
          },
          { isolationLevel: "Serializable" },
        );
        res.json({ id });
      } catch (e) {
        if (
          (await db.qualityPhoto
            .findUnique({ where: { id } })
            .catch(() => undefined)) === null
        )
          await s
            .remove([path])
            .catch(() => console.error('{"event":"qc_cleanup_failed"}'));
        throw e;
      }
    },
  );
  api.get("/photos/:id", async (req, res) => {
    const u = actor(res);
    check(isAdmin(u.role) || (u.role === "atelier" && u.atelierMember));
    const photo = await db.qualityPhoto.findFirst({
      where: {
        id: req.params.id,
        job: isAdmin(u.role)
          ? {}
          : {
              atelierId: u.atelierMember!.atelierId,
              order: { status: { notIn: ["CANCELLED", "REJECTED"] } },
            },
      },
    });
    check(photo, 404);
    res.json({
      url: await s.sign(
        photo.path,
        "LEBSA-" + photo.id + "-qc." + photo.path.split(".").pop(),
      ),
    });
  });
}
