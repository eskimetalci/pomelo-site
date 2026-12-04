// GitHub's device flow passed through for Pomelo on the web: what reaches
// GitHub, and what never does.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  GITHUB_CODE_PATH,
  GITHUB_CODE_URL,
  GITHUB_TOKEN_PATH,
  GITHUB_TOKEN_URL,
  githubDevice,
} from "../src/github-device.js";
import worker from "../src/worker.js";

const env = { GITHUB_CLIENT_ID: "gh-client" };

/// A stand-in for GitHub that keeps what it was sent.
function github(status = 200, body = { device_code: "d", user_code: "ABCD-1234" }) {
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

const post = (path, body, type = "application/x-www-form-urlencoded") =>
  new Request(`https://pomelo.meloflow.dev${path}`, {
    method: "POST",
    headers: { "Content-Type": type },
    body: type === "application/json" ? JSON.stringify(body) : new URLSearchParams(body).toString(),
  });

test("asking for a code reaches GitHub with the client alone", async () => {
  const { sent, fetchImpl } = github();
  const response = await githubDevice(
    post(GITHUB_CODE_PATH, { client_id: "gh-client", scope: "repo" }),
    env,
    GITHUB_CODE_PATH,
    fetchImpl,
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { device_code: "d", user_code: "ABCD-1234" });
  assert.equal(sent[0].url, GITHUB_CODE_URL);
  assert.equal(sent[0].init.headers.Accept, "application/json");
  assert.deepEqual(sent[0].body, { client_id: "gh-client" });
});

test("polling for the token passes the device code on", async () => {
  const { sent, fetchImpl } = github(200, { error: "authorization_pending" });
  const response = await githubDevice(
    post(GITHUB_TOKEN_PATH, {
      client_id: "gh-client",
      device_code: "d",
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    }),
    env,
    GITHUB_TOKEN_PATH,
    fetchImpl,
  );
  assert.deepEqual(await response.json(), { error: "authorization_pending" });
  assert.equal(sent[0].url, GITHUB_TOKEN_URL);
  assert.deepEqual(sent[0].body, {
    grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    device_code: "d",
    client_id: "gh-client",
  });
});

test("a refresh passes through, as JSON too", async () => {
  const { sent, fetchImpl } = github(200, { access_token: "a" });
  const response = await githubDevice(
    post(
      GITHUB_TOKEN_PATH,
      { client_id: "gh-client", grant_type: "refresh_token", refresh_token: "r" },
      "application/json",
    ),
    env,
    GITHUB_TOKEN_PATH,
    fetchImpl,
  );
  assert.equal(response.status, 200);
  assert.deepEqual(sent[0].body, {
    grant_type: "refresh_token",
    refresh_token: "r",
    client_id: "gh-client",
  });
});

test("another app or another grant never reaches GitHub", async () => {
  const { sent, fetchImpl } = github();
  for (const body of [
    { client_id: "someone-else" },
    { client_id: "gh-client", grant_type: "authorization_code", code: "c" },
    { client_id: "gh-client", grant_type: "refresh_token" },
    { client_id: "gh-client", grant_type: "urn:ietf:params:oauth:grant-type:device_code" },
  ]) {
    const response = await githubDevice(post(GITHUB_TOKEN_PATH, body), env, GITHUB_TOKEN_PATH, fetchImpl);
    assert.equal(response.status, 400);
  }
  assert.equal(sent.length, 0);
});

test("only POST is taken, and an unset client says so", async () => {
  const get = new Request(`https://pomelo.meloflow.dev${GITHUB_CODE_PATH}`);
  assert.equal((await githubDevice(get, env, GITHUB_CODE_PATH)).status, 405);
  const response = await githubDevice(post(GITHUB_CODE_PATH, { client_id: "x" }), {}, GITHUB_CODE_PATH);
  assert.equal(response.status, 503);
});

test("GitHub out of reach is a 502", async () => {
  const response = await githubDevice(
    post(GITHUB_CODE_PATH, { client_id: "gh-client" }),
    env,
    GITHUB_CODE_PATH,
    async () => {
      throw new Error("offline");
    },
  );
  assert.equal(response.status, 502);
});

for (const path of [GITHUB_CODE_PATH, GITHUB_TOKEN_PATH, `/v1${GITHUB_CODE_PATH}`]) {
  test(`the Worker answers ${path} itself`, async () => {
    const response = await worker.fetch(
      new Request(`https://pomelo.meloflow.dev${path}`),
      { ASSETS: { fetch: async () => new Response("asset") } },
    );
    assert.equal(response.status, 405);
  });
}
