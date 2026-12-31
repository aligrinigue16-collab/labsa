import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "@prisma/client";
import { application } from "./app.ts";
import { readConfig } from "./config.ts";
const config = readConfig(process.env);
const cloud = createClient(config.SUPABASE_URL, config.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const bucket = cloud.storage.from("lebsa-print");
application(
  new PrismaClient(),
  {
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
  },
  {
    origins: config.CORS_ORIGINS,
    log: (record) => console.log(JSON.stringify(record)),
  },
).listen(config.PORT, "0.0.0.0");
