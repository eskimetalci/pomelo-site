// Jira's sign-in swaps its code, and later its refresh token, at Atlassian's
// /oauth/token, which wants the app's client secret (docs/adr/0023 in the
// app's repo). A secret can't ship in the app, so the app posts here and
// this adds it. It only does those two swaps for Pomelo's own Jira app and
// callback, stores nothing and logs nothing.
//
// Both values are Worker secrets: JIRA_CLIENT_ID and JIRA_CLIENT_SECRET.

import { fieldsOf, json, passOn, refuse, text } from "./http.js";

export const JIRA_TOKEN_PATH = "/jira/token";
export const ATLASSIAN_TOKEN_URL = "https://auth.atlassian.com/oauth/token";
export const JIRA_CALLBACK = "https://pomelo.meloflow.dev/jira/callback";

export async function jiraToken(request, env, fetchImpl = fetch) {
  if (request.method !== "POST") {
    return refuse(405, "POST only", { Allow: "POST" });
  }
  if (!env.JIRA_CLIENT_ID || !env.JIRA_CLIENT_SECRET) {
    return json(503, { error: "temporarily_unavailable", error_description: "not set up" });
  }
  const fields = await fieldsOf(request);
  if (!fields) return refuse(400, "body must be JSON or a form");
  if (fields.client_id !== env.JIRA_CLIENT_ID) return refuse(400, "unknown client");

  let upstream;
  if (fields.grant_type === "authorization_code") {
    const code = text(fields.code);
    const verifier = text(fields.code_verifier);
    if (!code || !verifier) return refuse(400, "code and code_verifier are needed");
    if (fields.redirect_uri !== JIRA_CALLBACK) return refuse(400, "unknown redirect_uri");
    upstream = {
      grant_type: "authorization_code",
      code,
      redirect_uri: JIRA_CALLBACK,
      code_verifier: verifier,
    };
  } else if (fields.grant_type === "refresh_token") {
    const refresh = text(fields.refresh_token);
    if (!refresh) return refuse(400, "refresh_token is needed");
    upstream = { grant_type: "refresh_token", refresh_token: refresh };
  } else {
    return json(400, { error: "unsupported_grant_type" });
  }

  let answer;
  try {
    answer = await fetchImpl(ATLASSIAN_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        ...upstream,
        client_id: env.JIRA_CLIENT_ID,
        client_secret: env.JIRA_CLIENT_SECRET,
      }),
    });
  } catch {
    return json(502, { error: "temporarily_unavailable", error_description: "Atlassian unreachable" });
  }
  return passOn(answer);
}
