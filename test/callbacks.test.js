// The callback pages hand the sign-in address to Pomelo on the web
// (public/oauth-return.js).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

for (const source of ["trello", "todoist", "jira", "microsoft", "google"]) {
  test(`${source}'s callback page loads the hand-off script`, () => {
    const html = readFileSync(new URL(`../public/${source}/callback.html`, import.meta.url), "utf8");
    assert.match(html, /<script src="\/oauth-return.js"><\/script>\s*<\/body>/);
  });
}

test("the hand-off writes the key flutter_web_auth_2 watches", () => {
  const script = readFileSync(new URL("../public/oauth-return.js", import.meta.url), "utf8");
  assert.match(script, /localStorage\.setItem\("flutter-web-auth-2", location\.href\)/);
});
