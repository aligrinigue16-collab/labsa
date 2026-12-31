import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "@prisma/client";
import { workOnce } from "./generation.ts";
import { openAI } from "./openai.ts";
import { application, type Services } from "./app.ts";
import { readConfig } from "./config.ts";
const config = readConfig(process.env);
const cloud = createClient(config.SUPABASE_URL, config.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const bucket = cloud.storage.from("lebsa-print");
const db = new PrismaClient();
const services: Services = {
  developmentPricing:
    process.env.NODE_ENV !== "production" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(
      new URL(config.DATABASE_URL).hostname,
    ),
  images:
    config.ENABLE_OPENAI === "true"
      ? openAI(
          config.OPENAI_API_KEY!,
          config.OPENAI_IMAGE_MODEL,
          config.AI_DAILY_LIMIT,
        )
      : undefined,
  async get(path) {
    const { data, error } = await bucket.download(path);
    if (error) throw error;
    return Buffer.from(await data.arrayBuffer());
  },
  async authenticate(token) {
    return (await cloud.auth.getUser(token)).data.user;
  },
  async put(path, bytes, contentType = "image/png") {
    const { error } = await bucket.upload(path, bytes, {
      contentType,
    });
    if (error) throw error;
  },
  async remove(paths) {
    const { error } = await bucket.remove(paths);
    if (error) throw error;
  },
  async sign(path, filename) {
    const { data, error } = await bucket.createSignedUrl(path, 60, {
      download: filename,
    });
    if (error) throw error;
    return data.signedUrl;
  },
};
if (services.images) {
  const poll = async () => {
    try {
      await workOnce(db, services);
    } catch {
      console.error(JSON.stringify({ event: "worker_error" }));
    }
    setTimeout(poll, 3000).unref();
  };
  void poll();
}
application(db, services, {
  origins: config.CORS_ORIGINS,
  log: (record) => console.log(JSON.stringify(record)),
}).listen(config.PORT, "0.0.0.0");
