import { z } from "zod";
const origin = z.url().refine((v) => {
  if (!URL.canParse(v)) return false;
  const u = new URL(v);
  return (
    u.origin === v &&
    (u.protocol === "https:" ||
      (u.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname)))
  );
});
const config = z.object({
  ENABLE_OPENAI: z.enum(["true", "false"]).default("false"),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_IMAGE_MODEL: z
    .enum([
      "gpt-image-2.6-flare",
      "gpt-image-2.6-sunburst",
      "gpt-image-2.5-flare",
      "gpt-image-2.5-sunburst",
    ])
    .default("gpt-image-2.6-flare"),
  AI_DAILY_LIMIT: z.coerce.number().int().min(1).max(100).default(3),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  SUPABASE_URL: origin,
  SUPABASE_SECRET_KEY: z.string().trim().min(1),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:5173,http://127.0.0.1:5173")
    .transform((v) => v.split(",").map((s) => s.trim()))
    .pipe(z.array(origin)),
});
export function readConfig(env: NodeJS.ProcessEnv) {
  const result = config.safeParse(env);
  if (!result.success)
    throw Error(
      "Missing or invalid configuration: " +
        result.error.issues.map((i) => i.path[0]).join(", "),
    );
  if (
    result.data.ENABLE_OPENAI === "true" &&
    !result.data.OPENAI_API_KEY?.trim()
  )
    throw Error("Missing OPENAI_API_KEY");
  return result.data;
}
