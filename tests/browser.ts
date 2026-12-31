import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { build } from "vite";
import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import express from "express";
import { existsSync, readFileSync } from "node:fs";
import type { TestContext } from "node:test";
import { randomUUID } from "node:crypto";

export async function browserFlow(
  t: TestContext,
  apiPort: number,
  app: express.Express,
  storage: Map<string, Buffer>,
) {
  const outDir = resolve(".local", randomUUID());
  t.after(async () =>
    rm(outDir, { recursive: true, force: true, maxRetries: 5 }),
  );
  await build({
    root: "apps/web",
    envFile: false,
    build: { outDir, emptyOutDir: false },
    logLevel: "error",
    define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(
        "https://auth.invalid",
      ),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify("test"),
      "import.meta.env.VITE_ENABLE_PUTER": JSON.stringify("true"),
    },
  });
  app.use(express.static(outDir));
  const base = "http://127.0.0.1:" + apiPort + "/";
  const browser = await chromium.launch({
    channel: existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe")
      ? "chrome"
      : undefined,
  });

  t.after(() => browser.close());
  const errors: string[] = [];
  const user = randomUUID();
  async function visit(name: string, path: string) {
    const page = await browser.newPage({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
    });
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => {
      console.error(e.message);
      errors.push(e.message);
    });
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.status() + " " + r.url());
    });
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith(base + "test-print/")) {
        const png = storage.get(url.slice((base + "test-print/").length));
        assert(png);
        return route.fulfill({
          body: png,
          contentType: "image/png",
          headers: {
            "Content-Disposition": 'attachment; filename="print.png"',
          },
        });
      }
      if (url.startsWith(base)) return route.continue();
      if (url.startsWith("https://auth.invalid/auth/v1/")) {
        const identity = {
          id: name,
          email: name + "@example.org",
          app_metadata: {},
          user_metadata: {},
          aud: "authenticated",
          created_at: new Date().toISOString(),
        };
        return route.fulfill({
          json: url.includes("/user")
            ? identity
            : {
                user: identity,
                token_type: "bearer",
                access_token: name,
                refresh_token: "test",
                expires_in: 3600,
              },
        });
      }
      errors.push("External request " + url);
      return route.abort();
    });
    await page.goto(base + "#" + path);
    return page;
  }
  const fit = async (page: Page) =>
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Mobile overflow " + page.url(),
    );
  async function login(page: Page) {
    await page.locator("[name=email]").fill("test@example.org");
    await page.locator("[name=password]").fill("test-login");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
  }
  const customer = await visit(user, "account");
  await customer.locator(".portal").waitFor();
  assert(
    await customer.locator("[name=email]").count(),
    await customer.locator("body").innerText(),
  );
  await customer.locator("[name=email]").fill("test@example.org");
  for (const [button, endpoint] of [
    ["Forgot password?", "/recover"],
    ["Resend verification", "/resend"],
  ]) {
    const [response] = await Promise.all([
      customer.waitForResponse((r) => r.url().includes(endpoint)),
      customer.getByRole("button", { name: button, exact: true }).click(),
    ]);
    assert.equal(response.status(), 200);
  }
  await login(customer);
  await customer.locator(".portal h2").first().waitFor();
  await customer.locator('.portal a[href="#studio"]').first().click();
  await customer.locator("#mock").waitFor();
  t.after(async () => {
    if (errors.length)
      console.log(
        errors,
        await customer
          .locator("body")
          .innerText()
          .catch(() => ""),
      );
  });
  const action = (key: string) =>
    customer.locator('[data-act="' + key + '"]').click();
  await fit(customer);
  await action("kind:1");
  await action("text");
  await customer.locator("#words").fill("TUNIS");
  await action("undo");
  assert.equal(await customer.locator("#words").inputValue(), "LEBSA");
  await action("redo");
  assert.equal(await customer.locator("#words").inputValue(), "TUNIS");
  await action("side:2");
  await action("text");
  await customer.locator("#words").fill("LEFT");
  await action("side:3");
  assert.equal(await customer.locator("#words").count(), 0);
  await action("side:2");
  assert.equal(await customer.locator("#words").inputValue(), "LEFT");
  await action("delete");
  await action("side:1");
  await customer.evaluate(() => {
    window.puter = {
      auth: { isSignedIn: () => true },
      ai: {
        txt2img: async (
          _prompt: string,
          options: { quality: string; input_image?: string },
        ) => {
          if (
            options.quality === "high" &&
            !options.input_image?.startsWith("data:image/png;")
          )
            throw Error("Missing reference");
          return { src: "img/print0.webp" };
        },
      },
    } as any;
  });
  await action("art");
  await customer.locator("#artPrompt").fill("An original print");
  await customer.locator("#generate").click();
  await customer
    .locator("#artCaption")
    .filter({ hasText: "Generated" })
    .waitFor();
  await customer.locator('input[value="sunburst"]').check();
  await customer.locator("#refCheck").check();
  await customer.locator("#generate").click();
  await customer
    .locator("#artCaption")
    .filter({ hasText: "Sunburst" })
    .waitFor();
  await customer.locator("#artPlace").click();
  await customer
    .locator("#saveState")
    .filter({ hasText: "Draft saved online" })
    .waitFor();
  await customer.locator('a[href="#save"]').click();
  await customer.getByRole("button", { name: "Save online" }).click();
  await customer.getByRole("button", { name: "Edit", exact: true }).click();
  assert.equal(await customer.locator("#words").inputValue(), "TUNIS");
  await customer.locator("#tools a").click();
  await customer.getByRole("button", { name: "Add to bag" }).click();
  await action("review");
  await customer.getByRole("button", { name: "Edit bag" }).click();
  await action("inc:0");
  await action("close");
  await customer.locator(".portal h3").filter({ hasText: "188 TND" }).waitFor();
  await customer.locator("[name=name]").fill("Test Customer");
  await customer.locator("[name=phone]").fill("22123456");
  await customer.locator("[name=region]").selectOption("Tunis");
  await customer.locator("[name=city]").fill("Tunis");
  await customer.locator("[name=street]").fill("Rue de Tunis");
  await fit(customer);
  await customer.getByRole("button", { name: /Place order/ }).click();
  await customer.locator(".badge").filter({ hasText: "Pending" }).waitFor();
  const admin = await visit("admin", "account");
  await login(admin);
  await admin.getByRole("button", { name: "Confirm order" }).click();
  await admin
    .locator("[name=atelierId]")
    .selectOption({ label: "aa · 25 TND" });
  await admin
    .locator("[name=deadline]")
    .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  await admin.locator("[name=fabric]").fill("Cotton");
  await admin.locator("[name=method]").fill("DTF");
  await fit(admin);
  await admin.getByRole("button", { name: "Assign atelier" }).click();
  await admin.locator(".badge").filter({ hasText: "Assigned" }).waitFor();
  const atelier = await visit("a", "account");
  await login(atelier);
  const job = atelier.locator("article").filter({ hasText: "Accept job" });
  for (const name of ["Front PNG", "Back PNG", "Manufacturing sheet"]) {
    const [download] = await Promise.all([
      atelier.waitForEvent("download"),
      job.getByRole("button", { name: new RegExp(name) }).click(),
    ]);
    const data = readFileSync(await download.path());
    if (name.endsWith("PNG")) assert.equal(data.readUInt32BE(16), 3600);
    else assert.match(data.toString(), /Cotton · DTF/);
  }
  await job.getByRole("button", { name: "Accept job" }).click();
  await atelier.locator(".badge").filter({ hasText: "Accepted" }).waitFor();
  await fit(atelier);
  await customer.getByRole("button", { name: "Refresh" }).click();
  await customer.locator(".badge").filter({ hasText: "Accepted" }).waitFor();
  await fit(customer);
  await customer.locator("#tools select").selectOption("ar");
  await customer
    .locator("html[dir=rtl] .badge")
    .filter({ hasText: "تم القبول" })
    .waitFor();
  await fit(customer);
  await customer.locator("#tools select").selectOption("fr");
  await customer
    .locator("html[lang=fr] .badge")
    .filter({ hasText: "Acceptée" })
    .waitFor();
  await fit(customer);
  await customer.locator('.portal a[href="#studio"]').first().click();
  await customer
    .locator('[data-act="text"]')
    .filter({ hasText: "Ajouter du texte" })
    .waitFor();
  await fit(customer);
  await customer.locator("#tools select").selectOption("ar");
  await customer
    .locator('[data-act="text"]')
    .filter({ hasText: "إضافة نص" })
    .waitFor();
  await fit(customer);
  await customer.locator("#top .logo").click();
  await customer.locator("#hero").waitFor();
  await fit(customer);
  assert.deepEqual(errors, []);
}
