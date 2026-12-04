// GitHub's device flow (docs/adr/0020 and 0028 in the app's repo) for Pomelo
// on the web. github.com/login/device/code and /login/oauth/access_token send
// no CORS headers, so a browser can't call them; the app calls these instead
// and they pass the request on. No secret is involved: the device flow and
// a GitHub App's refresh need none. Only Pomelo's own GitHub App, only these
// grants, nothing stored and nothing logged.
//
// GITHUB_CLIENT_ID is a Worker secret, like Jira's.

import { fieldsOf, json, passOn, refuse, text } from "./http.js";

export const GITHUB_CODE_PATH = "/github/device/code";
export const GITHUB_TOKEN_PATH = "/github/device/token";
export const GITHUB_CODE_URL = "https://github.com/login/device/code";
export const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";

const DEVICE_GRANT = "urn:ietf:params:oauth:grant-type:device_code";

export async function githubDevice(request, env, path, fetchImpl = fetch) {
  if (request.method !== "POST") {
    return refuse(405, "POST only", { Allow: "POST" });
  }
  if (!env.GITHUB_CLIENT_ID) {
    return json(503, { error: "temporarily_unavailable", error_description: "not set up" });
  }
  const fields = await fieldsOf(request);
  if (!fields) return refuse(400, "body must be JSON or a form");
  if (fields.client_id !== env.GITHUB_CLIENT_ID) return refuse(400, "unknown client");

  let url;
  let upstream;
  if (path === GITHUB_CODE_PATH) {
    url = GITHUB_CODE_URL;
    upstream = {};
  } else if (fields.grant_type === DEVICE_GRANT) {
    const deviceCode = text(fields.device_code);
    if (!deviceCode) return refuse(400, "device_code is needed");
    url = GITHUB_TOKEN_URL;
    upstream = { grant_type: DEVICE_GRANT, device_code: deviceCode };
  } else if (fields.grant_type === "refresh_token") {
    const refresh = text(fields.refresh_token);
    if (!refresh) return refuse(400, "refresh_token is needed");
    url = GITHUB_TOKEN_URL;
    upstream = { grant_type: "refresh_token", refresh_token: refresh };
  } else {
    return json(400, { error: "unsupported_grant_type" });
  }

  let answer;
  try {
    answer = await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({ ...upstream, client_id: env.GITHUB_CLIENT_ID }).toString(),
    });
  } catch {
    return json(502, { error: "temporarily_unavailable", error_description: "GitHub unreachable" });
  }
  return passOn(answer);
}
