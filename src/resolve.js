// Works out the config one build gets (docs/adr/0026 in the app repo):
// the defaults, then every override whose version and platform match, in
// order. Objects merge key by key; anything else replaces.

const VERSION = /^\d+(\.\d+){0,3}$/;
// "web" is the browser version at /app/ (ADR 0028 in the app repo).
const PLATFORMS = new Set(["ios", "android", "web"]);

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

export function merge(base, extra) {
  if (!isObject(base) || !isObject(extra)) return extra;
  const out = { ...base };
  for (const [key, value] of Object.entries(extra)) {
    out[key] = isObject(out[key]) && isObject(value) ? merge(out[key], value) : value;
  }
  return out;
}

/** The version without a build number, or null when it isn't one. */
export function cleanVersion(raw) {
  const v = (raw ?? "").split("+")[0].trim();
  return VERSION.test(v) ? v : null;
}

/** The X-Pomelo-Version header (like 0.1.2+154), kept with its build number, or null when it isn't one. */
export function cleanAppVersion(raw) {
  const [v, build, ...rest] = (raw ?? "").trim().split("+");
  if (rest.length > 0 || !VERSION.test(v)) return null;
  if (build === undefined) return v;
  return /^\d{1,9}$/.test(build) ? `${v}+${build}` : null;
}

export function cleanPlatform(raw) {
  const p = (raw ?? "").trim().toLowerCase();
  return PLATFORMS.has(p) ? p : null;
}

export function resolve(source, { version, platform }) {
  let result = isObject(source.defaults) ? source.defaults : {};
  for (const rule of Array.isArray(source.overrides) ? source.overrides : []) {
    if (!isObject(rule) || !isObject(rule.values)) continue;
    if (rule.version != null && rule.version !== version) continue;
    if (rule.platform != null && rule.platform !== platform) continue;
    result = merge(result, rule.values);
  }
  return result;
}
