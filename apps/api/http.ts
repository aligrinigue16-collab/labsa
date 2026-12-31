import type { Express, RequestHandler, ErrorRequestHandler } from "express";
import { randomUUID } from "node:crypto";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
export interface HttpOptions {
  origins?: string[];
  requestsPerMinute?: number;
  log?: (record: {
    requestId: string;
    method: string;
    route: string;
    status: number;
    elapsedMs: number;
  }) => void;
}
export function check(condition: unknown, status = 403): asserts condition {
  if (!condition) throw Object.assign(new Error(), { status });
}
export function limit(max: number) {
  return rateLimit({
    limit: max,
    windowMs: 60000,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (_req, _res, next) => next({ status: 429 }),
  });
}
export function configureHttp(
  app: Express,
  options: HttpOptions,
  ready: RequestHandler,
) {
  app.disable("x-powered-by");
  const origins = new Set(options.origins);
  app.use(
    ["/api", "/healthz"],
    helmet(),
    (req, res, next) => {
      const requestId = randomUUID(),
        start = performance.now();
      res.set({ "Cache-Control": "no-store", "X-Request-ID": requestId });
      res.once("finish", () =>
        options.log?.({
          requestId,
          method: req.method,
          route: req.route?.path ?? "unmatched",
          status: res.statusCode,
          elapsedMs: Math.round(performance.now() - start),
        }),
      );
      const origin = req.get("Origin");
      check(
        !origin ||
          origins.has(origin) ||
          origin === req.protocol + "://" + req.get("Host"),
      );
      next();
    },
    cors({
      origin: true,
      allowedHeaders: ["Authorization", "Content-Type"],
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
      maxAge: 600,
    }),
  );
  app.get("/healthz", ready);
  app.use("/api", limit(options.requestsPerMinute ?? 180));
  app.get("/api/health", ready);
}
const messages: Record<number, string> = {
  400: "Check input",
  401: "Sign in",
  403: "Forbidden",
  404: "Not found",
  409: "Conflict or capacity reached",
  413: "Too large",
  415: "Unsupported media",
  422: "Invalid artwork",
  429: "Too many requests",
  503: "Service unavailable",
};
export const errors: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const status =
    error instanceof z.ZodError
      ? 400
      : ["P2034", "P2025", "P2002"].includes(error.code)
        ? 409
        : messages[error.status]
          ? Number(error.status)
          : 500;
  res.status(status).json({
    error: messages[status] ?? "Service unavailable",
    requestId: res.get("X-Request-ID"),
  });
};
