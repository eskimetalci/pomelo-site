// The Google Tasks token swap for Pomelo on the web: what it sends Google,
// and what it refuses.
import assert from "node:assert/strict";
import { test } from "node:test";
import { GOOGLE_CALLBACK, GOOGLE_TOKEN_URL, googleToken } from "../src/google-token.js";
import worker from "../src/worker.js";

const env = { GOOGLE_WEB_CLIENT_ID: "g-client", GOOGLE_WEB_CLIENT_SECRET: "g-secret" };

function google(status = 200, body = { access_token: "a", refresh_token: "r", expires_in: 3599 }) {
  const sent = [];
  const fetchImpl = async (url, init) => {
    sent.push({ url, init, body: Object.fromEntries(new URLSearchParams(init.body)) });
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  };
  return { sent, fetchImpl };
}

const post = (body) =>
  new Request("https://pomelo.meloflow.dev/google/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body).toString(),
  });

const codeSwap = {
  grant_type: "authorization_code",
  client_id: "g-client",
  code: "the-code",
  redirect_uri: GOOGLE_CALLBACK,
  code_verifier: "v".repeat(64),
};

test("a code swap reaches Google with the secret added", async () => {
  const { sent, fetchImpl } = google();
  const response = await googleToken(post(codeSwap), env, fetchImpl);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(sent[0].url, GOOGLE_TOKEN_URL);
  assert.deepEqual(sent[0].body, {
    grant_type: "authorization_code",
    code: "the-code",
    redirect_uri: GOOGLE_CALLBACK,
    code_verifier: "v".repeat(64),
    client_id: "g-client",
    client_secret: "g-secret",
  });
});

test("a refresh reaches Google with the secret added", async () => {
  const { sent, fetchImpl } = google();
  await googleToken(
    post({ grant_type: "refresh_token", client_id: "g-client", refresh_token: "r1" }),
    env,
    fetchImpl,
  );
  assert.deepEqual(sent[0].body, {
    grant_type: "refresh_token",
    refresh_token: "r1",
    client_id: "g-client",
    client_secret: "g-secret",
  });
});

test("Google's refusal passes through unchanged", async () => {
  const { fetchImpl } = google(400, { error: "invalid_grant" });
  const response = await googleToken(post(codeSwap), env, fetchImpl);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "invalid_grant" });
});

test("another client, another callback or another grant never reaches Google", async () => {
  const { sent, fetchImpl } = google();
  for (const body of [
    { ...codeSwap, client_id: "someone-else" },
    { ...codeSwap, redirect_uri: "https://example.com/cb" },
    { ...codeSwap, code_verifier: "" },
    { grant_type: "client_credentials", client_id: "g-client" },
  ]) {
    assert.equal((await googleToken(post(body), env, fetchImpl)).status, 400);
  }
  assert.equal(sent.length, 0);
});

test("without its secrets it says so", async () => {
  assert.equal((await googleToken(post(codeSwap), {})).status, 503);
});

test("the Worker sends /google/token here, not to the static files", async () => {
  const response = await worker.fetch(new Request("https://pomelo.meloflow.dev/v1/google/token"), {
    ASSETS: { fetch: async () => new Response("asset") },
  });
  assert.equal(response.status, 405);
});
