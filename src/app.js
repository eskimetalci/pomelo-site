// Pomelo on the web, at /app/ (the app repo's docs/adr/0028, step 6). The
// build lives in its own assets-only Worker, pomelo-web, deployed by the app
// repo's CI; this Worker hands /app and /app/* to it through the WEB service
// binding, unchanged, and adds the app's security headers on the way out.

export const isAppPath = (pathname) => pathname === "/app" || pathname.startsWith("/app/");

// Scripts and the engine (CanvasKit or skwasm, built in with
// --no-web-resources-cdn) come from this origin only. Wasm needs
// 'wasm-unsafe-eval'; Flutter sets inline styles and starts workers from blob:
// URLs. The app fetches this origin (/config), Google's fallback fonts for
// characters DM Sans lacks, and Sentry for crash reports and feedback. The web
// offers no sources yet (ADR 0028, 2026-12-04); a source turned on there adds
// its API and token hosts to connect-src.
export const APP_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://fonts.gstatic.com https://*.ingest.us.sentry.io",
  "media-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

const APP_HEADERS = {
  "Content-Security-Policy": APP_CSP,
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};

export async function app(request, env) {
  if (!env.WEB) return new Response("Not found", { status: 404 });
  const response = await env.WEB.fetch(request);
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(APP_HEADERS)) headers.set(name, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
