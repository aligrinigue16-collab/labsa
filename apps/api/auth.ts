import express from "express";
import type { Prisma, PrismaClient } from "@prisma/client";
import { z } from "zod";
import { check, limit } from "./http.ts";
import { isAdmin, roles } from "../../packages/shared/domain.ts";

export interface AuthService {
  authenticate(
    token: string,
  ): Promise<{
    id: string;
    email?: string;
    email_confirmed_at?: string | null;
  } | null>;
}
type Actor = Prisma.UserGetPayload<{
  include: { atelierMember: true; profile: true };
}>;
export const actor = (res: express.Response): Actor => res.locals.actor;
export function admin(res: express.Response) {
  check(isAdmin(actor(res).role));
  return actor(res).id;
}
export function accounts(
  api: express.Router,
  db: PrismaClient,
  services: AuthService,
) {
  api.use(async (req, res, next) => {
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    check(token, 401);
    const identity = await services.authenticate(token);
    check(identity?.id && identity.email_confirmed_at, 401);
    // Only the verified subject identifies a user. Never copy role claims from metadata.
    const user = await db.user.upsert({
      where: { id: identity.id },
      update: {},
      create: { id: identity.id, email: identity.email },
      include: { atelierMember: true, profile: true },
    });
    check(roles.includes(user.role));
    res.locals.actor = user;
    next();
  });
  api.patch(
    "/me",
    limit(20),
    express.json({ limit: "4kb" }),
    async (req, res) => {
      const { name } = z
        .strictObject({ name: z.string().trim().min(2).max(100) })
        .parse(req.body);
      const userId = actor(res).id;
      res.json(
        await db.profile.upsert({
          where: { userId },
          update: { name },
          create: { userId, name },
          select: { name: true },
        }),
      );
    },
  );
}
