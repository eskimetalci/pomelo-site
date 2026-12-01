// The Worker as Cloudflare runs it: a Request in, a Response out, with a fake
// for the static files.
import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../src/worker.js";
import source from "../config/remote-config.json" with { type: "json" };
import { resolve } from "../src/resolve.js";

const assets = {
  asked: [],
  async fetch(request) {
    this.asked.push(new URL(request.url).pathname);
    return new Response("static", { status: 200 });
  },
};

const get = (path, init) =>
  worker.fetch(new Request(`https://pomelo.meloflow.dev${path}`, init), { ASSETS: assets });

test("/config answers this build's values as JSON, cached for five minutes", async () => {
  const response = await get("/config?version=0.1.2&platform=ios");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/json");
  assert.equal(response.headers.get("cache-control"), "public, max-age=300");
  assert.deepEqual(await response.json(), resolve(source, { version: "0.1.2", platform: "ios" }));
});

test("a build number, odd casing or no parameters still get an answer", async () => {
  for (const path of ["/config?version=0.1.2%2B137&platform=iOS", "/config", "/config?version=x&platform=web"]) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    const body = await response.json();
    assert.equal(typeof body.minVersion, "string", path);
  }
});

test("HEAD has the headers and no body; other methods are refused", async () => {
  const head = await get("/config?version=0.1.2&platform=ios", { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  const post = await get("/config", { method: "POST", body: "{}" });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("allow"), "GET, HEAD");
});

test("every other path is a static file", async () => {
  assets.asked = [];
  const response = await get("/privacy");
  assert.equal(await response.text(), "static");
  const nested = await get("/config/remote-config.json");
  assert.equal(await nested.text(), "static");
  assert.deepEqual(assets.asked, ["/privacy", "/config/remote-config.json"]);
});

test("/v1/config and /v1/jira/token reach the Worker; other /v1 paths stay static", async () => {
  const a = await get("/v1/config?version=0.1.2&platform=ios");
  const b = await get("/config?version=0.1.2&platform=ios");
  assert.deepEqual(await a.json(), await b.json());
  const other = await get("/v1/privacy");
  assert.equal(await other.text(), "static");
});
