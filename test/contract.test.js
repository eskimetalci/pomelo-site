// CONTRACT v1: what app builds already in people's hands rely on.
//
// Shipped builds can never be updated, so the request and response shapes of
// /config and /jira/token are frozen. Each is also served at /v1/config and
// /v1/jira/token, and every test here runs against both paths. Don't edit an
// expectation to make a change pass. A breaking change needs a new /v2 path;
// v1 stays exactly as it is.
import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../src/worker.js";
import { cleanAppVersion } from "../src/resolve.js";
import { ATLASSIAN_TOKEN_URL, JIRA_CALLBACK } from "../src/jira-token.js";

const ORIGIN = "https://pomelo.meloflow.dev";
const env = { ASSETS: { fetch: async () => new Response("static") }, JIRA_CLIENT_ID: "fake-client", JIRA_CLIENT_SECRET: "fake-secret" };
const PREFIXES = ["", "/v1"];

for (const prefix of PREFIXES) {
  const label = prefix || "unversioned";

  test(`${label} /config: GET answers JSON, cached five minutes`, async () => {
    const r = await worker.fetch(new Request(`${ORIGIN}${prefix}/config?version=0.1.2%2B154&platform=ios`, { headers: { "X-Pomelo-Version": "0.1.2+154" } }), env);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("content-type"), "application/json");
    assert.equal(r.headers.get("cache-control"), "public, max-age=300");
    const body = await r.json();
    assert.equal(typeof body.minVersion, "string");
  });

  test(`${label} /config: junk or missing query still answers 200 with the same shape`, async () => {
    const base = await (await worker.fetch(new Request(`${ORIGIN}${prefix}/config?version=0.1.2&platform=ios`), env)).json();
    for (const q of ["", "?version=x&platform=web", "?version=&platform="]) {
      const r = await worker.fetch(new Request(`${ORIGIN}${prefix}/config${q}`, { headers: { "X-Pomelo-Version": "garbage++" } }), env);
      assert.equal(r.status, 200, q);
      const body = await r.json();
      for (const key of Object.keys(base)) assert.ok(key in body, `${q}: ${key}`);
    }
  });

  test(`${label} /config: HEAD has no body, other methods are 405 with Allow`, async () => {
    const head = await worker.fetch(new Request(`${ORIGIN}${prefix}/config`, { method: "HEAD" }), env);
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
    for (const method of ["POST", "PUT", "DELETE"]) {
      const r = await worker.fetch(new Request(`${ORIGIN}${prefix}/config`, { method, body: "{}" }), env);
      assert.equal(r.status, 405, method);
      assert.equal(r.headers.get("allow"), "GET, HEAD");
    }
  });

  // Jira token swap. Request fields: grant_type, client_id, and either
  // code + code_verifier + redirect_uri or refresh_token. JSON or form body.
  const call = async (body, { type = "application/json", method = "POST", e = env } = {}) => {
    const sent = [];
    const real = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      sent.push({ url, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ access_token: "a", refresh_token: "r", expires_in: 3600 }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    try {
      const init = { method, headers: { "Content-Type": type, "X-Pomelo-Version": "0.1.2+154" } };
      if (method === "POST") init.body = type === "application/json" ? JSON.stringify(body) : new URLSearchParams(body).toString();
      const response = await worker.fetch(new Request(`${ORIGIN}${prefix}/jira/token`, init), e);
      return { response, sent };
    } finally {
      globalThis.fetch = real;
    }
  };
  const code = { grant_type: "authorization_code", client_id: "fake-client", code: "c", code_verifier: "v", redirect_uri: JIRA_CALLBACK };
  const refresh = { grant_type: "refresh_token", client_id: "fake-client", refresh_token: "rt" };

  test(`${label} /jira/token: code swap sends exactly these fields to Atlassian, answer passes through`, async () => {
    const { response, sent } = await call(code);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { access_token: "a", refresh_token: "r", expires_in: 3600 });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].url, ATLASSIAN_TOKEN_URL);
    assert.deepEqual(sent[0].body, { grant_type: "authorization_code", code: "c", redirect_uri: JIRA_CALLBACK, code_verifier: "v", client_id: "fake-client", client_secret: "fake-secret" });
  });

  test(`${label} /jira/token: refresh swap, and form bodies work`, async () => {
    for (const type of ["application/json", "application/x-www-form-urlencoded"]) {
      const { response, sent } = await call(refresh, { type });
      assert.equal(response.status, 200, type);
      assert.deepEqual(sent[0].body, { grant_type: "refresh_token", refresh_token: "rt", client_id: "fake-client", client_secret: "fake-secret" });
    }
  });

  test(`${label} /jira/token: error cases and their exact bodies`, async () => {
    const invalid = (d) => ({ error: "invalid_request", error_description: d });
    const cases = [
      [{ ...code, client_id: "other" }, 400, invalid("unknown client")],
      [{ ...code, code: "" }, 400, invalid("code and code_verifier are needed")],
      [{ ...code, code_verifier: undefined }, 400, invalid("code and code_verifier are needed")],
      [{ ...code, redirect_uri: "https://evil.example/cb" }, 400, invalid("unknown redirect_uri")],
      [{ ...refresh, refresh_token: "" }, 400, invalid("refresh_token is needed")],
      [{ ...code, grant_type: "password" }, 400, { error: "unsupported_grant_type" }],
      [[1], 400, invalid("body must be JSON or a form")],
    ];
    for (const [body, status, expected] of cases) {
      const { response, sent } = await call(body);
      assert.equal(response.status, status, JSON.stringify(body));
      assert.deepEqual(await response.json(), expected);
      assert.equal(sent.length, 0, "never reaches Atlassian");
    }
  });

  test(`${label} /jira/token: non-POST is 405 with Allow, no secrets is 503`, async () => {
    const { response } = await call(null, { method: "GET" });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get("allow"), "POST");
    assert.deepEqual(await response.json(), invalidBody("POST only"));
    const off = await call(code, { e: { ASSETS: env.ASSETS } });
    assert.equal(off.response.status, 503);
    assert.deepEqual(await off.response.json(), { error: "temporarily_unavailable", error_description: "not set up" });
  });

  test(`${label} /jira/token: Atlassian refusal passes through, unreachable is 502`, async () => {
    const real = globalThis.fetch;
    try {
      globalThis.fetch = async () => new Response('{"error":"invalid_grant"}', { status: 403, headers: { "Content-Type": "application/json" } });
      const r = await worker.fetch(new Request(`${ORIGIN}${prefix}/jira/token`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(code) }), env);
      assert.equal(r.status, 403);
      assert.deepEqual(await r.json(), { error: "invalid_grant" });
      globalThis.fetch = async () => { throw new Error("down"); };
      const down = await worker.fetch(new Request(`${ORIGIN}${prefix}/jira/token`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(code) }), env);
      assert.equal(down.status, 502);
      assert.deepEqual(await down.json(), { error: "temporarily_unavailable", error_description: "Atlassian unreachable" });
    } finally {
      globalThis.fetch = real;
    }
  });
}

const invalidBody = (d) => ({ error: "invalid_request", error_description: d });

test("X-Pomelo-Version is cleaned like a version, build number kept", () => {
  assert.equal(cleanAppVersion("0.1.2+154"), "0.1.2+154");
  assert.equal(cleanAppVersion(" 0.1.2 "), "0.1.2");
  for (const bad of [null, "", "x", "0.1.2+", "0.1.2+a", "0.1.2+1+2", "1.2.3.4.5"]) {
    assert.equal(cleanAppVersion(bad), null, String(bad));
  }
});

test("a bad X-Pomelo-Version changes nothing", async () => {
  const get = (h) => worker.fetch(new Request(`${ORIGIN}/config?version=0.1.2&platform=ios`, { headers: h }), env).then((r) => r.json());
  assert.deepEqual(await get({ "X-Pomelo-Version": "nonsense" }), await get({}));
});
