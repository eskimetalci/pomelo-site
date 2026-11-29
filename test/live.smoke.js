// After a deploy: the live site answers /config as the app expects. Run with
// `npm run smoke`; it needs the network, so `npm test` leaves it out.
import assert from "node:assert/strict";
import { test } from "node:test";

const base = process.env.SITE ?? "https://pomelo.meloflow.dev";

test("the live /config answers JSON with the app's keys", async () => {
  const response = await fetch(`${base}/config?version=0.1.2&platform=ios`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /application\/json/);
  const body = await response.json();
  assert.match(body.minVersion, /^\d+(\.\d+)*$/);
  assert.equal(typeof body.githubAppSlug, "string");
  for (const [id, on] of Object.entries(body.sources)) assert.equal(typeof on, "boolean", id);
});

test("the static site still serves around it", async () => {
  for (const path of ["/", "/privacy", "/app.json", "/.well-known/apple-app-site-association"]) {
    const response = await fetch(`${base}${path}`);
    assert.equal(response.status, 200, path);
  }
});
