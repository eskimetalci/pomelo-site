// CORS: only the local dev server may call /config and the token routes from
// another origin; the web app itself is served from this origin.
import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../src/worker.js";

const env = {
  ASSETS: { fetch: async () => new Response("asset") },
  JIRA_CLIENT_ID: "",
  JIRA_CLIENT_SECRET: "",
};

const request = (path, { method = "GET", origin } = {}) =>
  new Request(`https://pomelo.meloflow.dev${path}`, {
    method,
    headers: origin
      ? { Origin: origin, "Access-Control-Request-Method": "POST" }
      : {},
  });

for (const path of [
  "/config", "/v1/config", "/jira/token", "/v1/jira/token",
  "/github/device/code", "/github/device/token", "/google/token",
  "/v1/github/device/code", "/v1/github/device/token", "/v1/google/token",
]) {
  test(`${path} answers the dev server's preflight`, async () => {
    const response = await worker.fetch(
      request(path, { method: "OPTIONS", origin: "http://localhost:8123" }),
      env,
    );
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:8123");
    assert.match(response.headers.get("access-control-allow-methods"), /POST/);
  });

  test(`${path} refuses a preflight from anywhere else`, async () => {
    const response = await worker.fetch(
      request(path, { method: "OPTIONS", origin: "https://example.com" }),
      env,
    );
    assert.equal(response.status, 403);
    assert.equal(response.headers.get("access-control-allow-origin"), null);
  });
}

test("the dev server's /config call gets its origin back", async () => {
  const response = await worker.fetch(
    request("/config?version=0.1.2&platform=web", { origin: "http://localhost:8123" }),
    env,
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:8123");
  assert.equal(response.headers.get("vary"), "Origin");
});

test("another origin's /config call gets no CORS headers", async () => {
  const response = await worker.fetch(
    request("/config?version=0.1.2", { origin: "https://example.com" }),
    env,
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), null);
});

test("other paths are static files, even for a preflight", async () => {
  const response = await worker.fetch(
    request("/trello/callback", { method: "OPTIONS", origin: "http://localhost:8123" }),
    env,
  );
  assert.equal(await response.text(), "asset");
});
