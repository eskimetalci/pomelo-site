// Pomelo on the web is served from this origin (pomelo.meloflow.dev/app,
// docs/adr/0028 in the app's repo), so it calls /config and the token
// routes without CORS. While it's being built it runs from `flutter run -d
// web-server --web-port 8123`, and only that origin is let in from outside.

export const DEV_ORIGINS = new Set(["http://localhost:8123"]);

/// The CORS headers for [request]'s origin: none unless it's a dev origin.
export function corsHeaders(request) {
  const origin = request.headers.get("origin");
  if (!origin || !DEV_ORIGINS.has(origin)) return {};
  return { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
}

/// The answer to a preflight: allowed for a dev origin, refused otherwise.
export function preflight(request) {
  const headers = corsHeaders(request);
  if (!headers["Access-Control-Allow-Origin"]) {
    return new Response(null, { status: 403 });
  }
  return new Response(null, {
    status: 204,
    headers: {
      ...headers,
      "Access-Control-Allow-Methods": "GET, HEAD, POST",
      "Access-Control-Allow-Headers": "Content-Type, Accept, X-Pomelo-Version",
      "Access-Control-Max-Age": "600",
    },
  });
}

/// [response] with [request]'s CORS headers added.
export function withCors(request, response) {
  const headers = corsHeaders(request);
  if (!headers["Access-Control-Allow-Origin"]) return response;
  const copy = new Response(response.body, response);
  for (const [name, value] of Object.entries(headers)) copy.headers.set(name, value);
  return copy;
}
