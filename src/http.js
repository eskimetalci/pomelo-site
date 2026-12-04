// Helpers the token routes share.

export const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });

export const refuse = (status, description, headers) =>
  json(status, { error: "invalid_request", error_description: description }, headers);

/// The request's fields, sent as JSON or as a form.
export async function fieldsOf(request) {
  const type = request.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/x-www-form-urlencoded")) {
      return Object.fromEntries(new URLSearchParams(await request.text()));
    }
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

export const text = (value) => (typeof value === "string" && value.length > 0 ? value : null);

/// [answer] passed on as it came, never cached.
export const passOn = (answer) =>
  new Response(answer.body, {
    status: answer.status,
    headers: {
      "Content-Type": answer.headers.get("content-type") ?? "application/json",
      "Cache-Control": "no-store",
    },
  });
