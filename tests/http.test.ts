import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { configureHttp, errors, limit } from "../apps/api/http.ts";
import { readConfig } from "../apps/api/config.ts";
test("configuration enforces exact origins and redacts validation errors", () => {
  const env = {
    DATABASE_URL: "postgresql://localhost/lebsa",
    SUPABASE_URL: "https://example.invalid",
    SUPABASE_SECRET_KEY: "test",
  };
  assert.equal(readConfig(env).PORT, 4000);
  assert.throws(
    () => readConfig({ ...env, CORS_ORIGINS: "*", DATABASE_URL: "private" }),
    (e) => String(e).includes("DATABASE_URL") && !String(e).includes("private"),
  );
});
test("API health, CORS, rate limits and structured logs exclude request data", async (t) => {
  const logs: unknown[] = [];
  const app = express();
  configureHttp(
    app,
    { origins: ["https://lebsa.example"], log: (r) => logs.push(r) },
    (_req, res) => {
      res.json({ ready: true });
    },
  );
  app.post("/api/action/:key", limit(1), express.json(), (_req, res) => {
    res.sendStatus(204);
  });
  app.use(errors);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
  });
  await new Promise((r) => server.once("listening", r));
  const address = server.address();
  assert(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port + "/api/";
  const response = await fetch(url + "health");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(await response.json(), { ready: true });
  assert.equal(
    (
      await fetch(url + "health", {
        headers: { Origin: "https://lebsa.example.invalid" },
      })
    ).status,
    403,
  );
  const pre = await fetch(url + "action/private", {
    method: "OPTIONS",
    headers: {
      Origin: "https://lebsa.example",
      "Access-Control-Request-Method": "POST",
    },
  });
  assert.equal(
    pre.headers.get("access-control-allow-origin"),
    "https://lebsa.example",
  );
  for (const code of [204, 429])
    assert.equal(
      (
        await fetch(url + "action/private?token=private", {
          method: "POST",
          body: "private",
          headers: { Authorization: "Bearer private" },
        })
      ).status,
      code,
    );
  assert(logs.length >= 5);
  assert(!JSON.stringify(logs).includes("private"));
});
