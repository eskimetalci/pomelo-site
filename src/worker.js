// Only /config and /jira/token run here (wrangler.jsonc run_worker_first);
// every other path is a static file from public/.
import source from "../config/remote-config.json" with { type: "json" };
import { JIRA_TOKEN_PATH, jiraToken } from "./jira-token.js";
import { cleanPlatform, cleanVersion, resolve } from "./resolve.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === JIRA_TOKEN_PATH) return jiraToken(request, env);
    if (url.pathname !== "/config") return env.ASSETS.fetch(request);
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
  },
};
