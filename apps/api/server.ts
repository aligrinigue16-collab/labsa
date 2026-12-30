import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "@prisma/client";
import { application } from "./app.ts";
const cloud = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const bucket = cloud.storage.from("lebsa-print");
application(new PrismaClient(), {
  async authenticate(token) {
    return (await cloud.auth.getUser(token)).data.user;
  },
  async put(path, bytes) {
    const { error } = await bucket.upload(path, bytes, {
      contentType: "image/png",
    });
    if (error) throw error;
  },
  async sign(path) {
    const { data, error } = await bucket.createSignedUrl(path, 60, {
      download: true,
    });
    if (error) throw error;
    return data.signedUrl;
  },
}).listen(Number(process.env.PORT || 4000));
