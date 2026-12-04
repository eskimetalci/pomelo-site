// Only /config, /jira/token, their /v1 aliases and the web app at /app run
// here (wrangler.jsonc run_worker_first); every other path is a static file
// from public/. /v1 is
// the contract shipped builds rely on (test/contract.test.js); the unversioned
// paths stay as aliases forever.
import source from "../config/remote-config.json" with { type: "json" };
import { app, isAppPath } from "./app.js";
import { preflight, withCors } from "./cors.js";
import { JIRA_TOKEN_PATH, jiraToken } from "./jira-token.js";
import { cleanAppVersion, cleanPlatform, cleanVersion, resolve } from "./resolve.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (isAppPath(url.pathname)) return app(request, env);
    const path = url.pathname.startsWith("/v1/") ? url.pathname.slice(3) : url.pathname;
    // The app's own version, from X-Pomelo-Version. Cleaned, not acted on yet,
    // and never logged: nothing here writes logs.
    cleanAppVersion(request.headers.get("x-pomelo-version"));
    if (path !== JIRA_TOKEN_PATH && path !== "/config") return env.ASSETS.fetch(request);
    if (request.method === "OPTIONS") return preflight(request);
    return withCors(request, await answer(request, env, url, path));
  },
};

async function answer(request, env, url, path) {
  if (path === JIRA_TOKEN_PATH) return jiraToken(request, env);
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const version = cleanVersion(url.searchParams.get("version"));
  const platform = cleanPlatform(url.searchParams.get("platform"));
  const body = JSON.stringify(resolve(source, { version, platform }));
  return new Response(request.method === "HEAD" ? null : body, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=300",
    },
  });
}
