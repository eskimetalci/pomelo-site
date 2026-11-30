// The Jira token swap: what it sends Atlassian, and what it refuses.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ATLASSIAN_TOKEN_URL, JIRA_CALLBACK, jiraToken } from "../src/jira-token.js";
import worker from "../src/worker.js";

const env = { JIRA_CLIENT_ID: "jira-client", JIRA_CLIENT_SECRET: "jira-secret" };

/// A stand-in for Atlassian that keeps what it was sent.
function atlassian(status = 200, body = { access_token: "a", refresh_token: "r", expires_in: 3600 }) {
  const sent = [];
  const fetchImpl = async (url, init) => {
    sent.push({ url, init, body: JSON.parse(init.body) });
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  };
  return { sent, fetchImpl };
}

const post = (body, type = "application/json") =>
  new Request("https://pomelo.meloflow.dev/jira/token", {
    method: "POST",
    headers: { "Content-Type": type },
    body: type === "application/json" ? JSON.stringify(body) : new URLSearchParams(body).toString(),
  });

const codeSwap = {
  grant_type: "authorization_code",
  client_id: "jira-client",
  code: "the-code",
  redirect_uri: JIRA_CALLBACK,
  code_verifier: "v".repeat(64),
};

test("a code swap reaches Atlassian with the secret added", async () => {
  const { sent, fetchImpl } = atlassian();
  const response = await jiraToken(post(codeSwap), env, fetchImpl);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { access_token: "a", refresh_token: "r", expires_in: 3600 });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, ATLASSIAN_TOKEN_URL);
  assert.deepEqual(sent[0].body, {
    grant_type: "authorization_code",
    code: "the-code",
    redirect_uri: JIRA_CALLBACK,
    code_verifier: "v".repeat(64),
    client_id: "jira-client",
    client_secret: "jira-secret",
  });
});

test("a refresh reaches Atlassian with the secret added", async () => {
  const { sent, fetchImpl } = atlassian();
  const response = await jiraToken(
    post({ grant_type: "refresh_token", client_id: "jira-client", refresh_token: "r1" }),
    env,
    fetchImpl,
  );
  assert.equal(response.status, 200);
  assert.deepEqual(sent[0].body, {
    grant_type: "refresh_token",
    refresh_token: "r1",
    client_id: "jira-client",
    client_secret: "jira-secret",
  });
});

test("a form body works as well as JSON", async () => {
  const { sent, fetchImpl } = atlassian();
  const response = await jiraToken(post(codeSwap, "application/x-www-form-urlencoded"), env, fetchImpl);
  assert.equal(response.status, 200);
  assert.equal(sent[0].body.code, "the-code");
});

test("Atlassian's refusal passes through unchanged", async () => {
  const refusal = { error: "invalid_grant", error_description: "Unknown or invalid refresh token." };
  const { fetchImpl } = atlassian(403, refusal);
  const response = await jiraToken(
    post({ grant_type: "refresh_token", client_id: "jira-client", refresh_token: "old" }),
    env,
    fetchImpl,
  );
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), refusal);
});

test("another app, another callback or another grant never reaches Atlassian", async () => {
  const { sent, fetchImpl } = atlassian();
  const cases = [
    { ...codeSwap, client_id: "someone-else" },
    { ...codeSwap, redirect_uri: "https://example.com/callback" },
    { ...codeSwap, code: "" },
    { ...codeSwap, code_verifier: undefined },
    { grant_type: "refresh_token", client_id: "jira-client" },
    { grant_type: "client_credentials", client_id: "jira-client" },
  ];
  for (const body of cases) {
    const response = await jiraToken(post(body), env, fetchImpl);
    assert.equal(response.status, 400, JSON.stringify(body));
  }
  const notJson = await jiraToken(post("nope", "text/plain"), env, fetchImpl);
  assert.equal(notJson.status, 400);
  assert.equal(sent.length, 0);
});

test("only POST is taken", async () => {
  const { sent, fetchImpl } = atlassian();
  const response = await jiraToken(new Request("https://pomelo.meloflow.dev/jira/token"), env, fetchImpl);
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("allow"), "POST");
  assert.equal(sent.length, 0);
});

test("without its secrets it says so instead of asking Atlassian", async () => {
  const { sent, fetchImpl } = atlassian();
  const response = await jiraToken(post(codeSwap), { JIRA_CLIENT_ID: "jira-client" }, fetchImpl);
  assert.equal(response.status, 503);
  assert.equal(sent.length, 0);
});

test("Atlassian out of reach is a 502", async () => {
  const response = await jiraToken(post(codeSwap), env, async () => {
    throw new TypeError("network");
  });
  assert.equal(response.status, 502);
});

test("the Worker sends /jira/token here, not to the static files", async () => {
  const assets = { fetch: async () => new Response("static") };
  const response = await worker.fetch(new Request("https://pomelo.meloflow.dev/jira/token"), {
    ASSETS: assets,
  });
  assert.equal(response.status, 405);
});
