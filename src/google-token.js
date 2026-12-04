// Google Tasks on the web (docs/adr/0028 in the app's repo) signs in with a
// "Web application" client, whose code and refresh-token swaps at Google
// want the client secret. A secret can't ship in the app, so the app posts
// here and this adds it, as /jira/token does for Jira. Only Pomelo's own web
// client and callback, nothing stored and nothing logged.
//
// Both values are Worker secrets: GOOGLE_WEB_CLIENT_ID and
// GOOGLE_WEB_CLIENT_SECRET.

import { fieldsOf, json, passOn, refuse, text } from "./http.js";

export const GOOGLE_TOKEN_PATH = "/google/token";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_CALLBACK = "https://pomelo.meloflow.dev/google/callback";

export async function googleToken(request, env, fetchImpl = fetch) {
  if (request.method !== "POST") {
    return refuse(405, "POST only", { Allow: "POST" });
  }
  if (!env.GOOGLE_WEB_CLIENT_ID || !env.GOOGLE_WEB_CLIENT_SECRET) {
    return json(503, { error: "temporarily_unavailable", error_description: "not set up" });
  }
  const fields = await fieldsOf(request);
  if (!fields) return refuse(400, "body must be JSON or a form");
  if (fields.client_id !== env.GOOGLE_WEB_CLIENT_ID) return refuse(400, "unknown client");

  let upstream;
  if (fields.grant_type === "authorization_code") {
    const code = text(fields.code);
    const verifier = text(fields.code_verifier);
    if (!code || !verifier) return refuse(400, "code and code_verifier are needed");
    if (fields.redirect_uri !== GOOGLE_CALLBACK) return refuse(400, "unknown redirect_uri");
    upstream = {
      grant_type: "authorization_code",
      code,
      redirect_uri: GOOGLE_CALLBACK,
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
    answer = await fetchImpl(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        ...upstream,
        client_id: env.GOOGLE_WEB_CLIENT_ID,
        client_secret: env.GOOGLE_WEB_CLIENT_SECRET,
      }).toString(),
    });
  } catch {
    return json(502, { error: "temporarily_unavailable", error_description: "Google unreachable" });
  }
  return passOn(answer);
}
