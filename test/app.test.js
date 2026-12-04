// /app and /app/* go to the pomelo-web Worker through the WEB binding,
// unchanged, and come back with the app's security headers.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import worker from "../src/worker.js";
import { APP_CSP, isAppPath } from "../src/app.js";

const fake = (body, init) => ({
  asked: [],
  async fetch(request) {
    this.asked.push(`${request.method} ${new URL(request.url).pathname}`);
    return new Response(body, init);
  },
});

const get = (path, env, init) =>
  worker.fetch(new Request(`https://pomelo.meloflow.dev${path}`, init), env);

test("/app, /app/ and the app's files go to pomelo-web as they came", async () => {
  const web = fake("app", { headers: { "Content-Type": "application/wasm", ETag: '"1"' } });
  const assets = fake("static");
  for (const path of ["/app", "/app/", "/app/main.dart.wasm", "/app/assets/AssetManifest.bin.json"]) {
    const response = await get(path, { WEB: web, ASSETS: assets });
    assert.equal(await response.text(), "app", path);
  }
  assert.deepEqual(web.asked, [
    "GET /app",
    "GET /app/",
    "GET /app/main.dart.wasm",
    "GET /app/assets/AssetManifest.bin.json",
  ]);
  assert.deepEqual(assets.asked, []);
});

test("the app's answers keep their own headers and status, plus ours", async () => {
  const web = fake(null, { status: 307, headers: { Location: "/app/", ETag: '"2"' } });
  const response = await get("/app", { WEB: web });
  assert.equal(response.status, 307);
  assert.equal(response.headers.get("location"), "/app/");
  assert.equal(response.headers.get("etag"), '"2"');
  assert.equal(response.headers.get("content-security-policy"), APP_CSP);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
});

test("the policy keeps scripts on our origin and allows only what the app fetches", () => {
  const rules = Object.fromEntries(
    APP_CSP.split("; ").map((rule) => {
      const [name, ...values] = rule.split(" ");
      return [name, values];
    }),
  );
  assert.deepEqual(rules["script-src"], ["'self'", "'wasm-unsafe-eval'"]);
  assert.deepEqual(rules["connect-src"], [
    "'self'",
    "https://fonts.gstatic.com",
    "https://*.ingest.us.sentry.io",
  ]);
  assert.deepEqual(rules["frame-ancestors"], ["'none'"]);
  assert.deepEqual(rules["object-src"], ["'none'"]);
  assert.deepEqual(rules["default-src"], ["'self'"]);
});

test("paths that only start like /app stay static", async () => {
  const web = fake("app");
  const assets = fake("static");
  for (const path of ["/apps", "/app.json", "/application"]) {
    assert.equal(isAppPath(path), false, path);
    const response = await get(path, { WEB: web, ASSETS: assets });
    assert.equal(await response.text(), "static", path);
  }
  assert.deepEqual(web.asked, []);
});

test("without the binding /app is a plain 404", async () => {
  const response = await get("/app/", { ASSETS: fake("static") });
  assert.equal(response.status, 404);
});

test("wrangler.jsonc runs the Worker first for /app and binds pomelo-web", () => {
  const config = JSON.parse(
    readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, ""),
  );
  assert.ok(config.assets.run_worker_first.includes("/app"));
  assert.ok(config.assets.run_worker_first.includes("/app/*"));
  assert.deepEqual(config.services, [{ binding: "WEB", service: "pomelo-web" }]);
});
