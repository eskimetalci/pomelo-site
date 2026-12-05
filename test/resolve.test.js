import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cleanPlatform, cleanVersion, merge, resolve } from "../src/resolve.js";

const source = {
  defaults: { minVersion: "0.0.1", githubAppSlug: "pomelo-app", sources: { trello: true, jira: true } },
  overrides: [
    { version: "0.1.2", values: { sources: { jira: false } } },
    { platform: "android", values: { githubAppSlug: "android-slug" } },
    { version: "0.1.2", platform: "ios", values: { minVersion: "0.1.0" } },
  ],
};

test("a version with no override gets the defaults", () => {
  assert.deepEqual(resolve(source, { version: "0.1.1", platform: "ios" }), source.defaults);
});

test("a matching version changes only what it lists", () => {
  assert.deepEqual(resolve(source, { version: "0.1.2", platform: null }), {
    minVersion: "0.0.1",
    githubAppSlug: "pomelo-app",
    sources: { trello: true, jira: false },
  });
});

test("version and platform overrides stack in order", () => {
  assert.deepEqual(resolve(source, { version: "0.1.2", platform: "ios" }), {
    minVersion: "0.1.0",
    githubAppSlug: "pomelo-app",
    sources: { trello: true, jira: false },
  });
  assert.equal(resolve(source, { version: "0.1.2", platform: "android" }).githubAppSlug, "android-slug");
});

test("a platform rule needs the platform; a version rule needs the version", () => {
  assert.equal(resolve(source, { version: null, platform: null }).githubAppSlug, "pomelo-app");
  assert.equal(resolve(source, { version: null, platform: "ios" }).sources.jira, true);
});

test("objects merge, everything else replaces", () => {
  assert.deepEqual(merge({ a: { b: 1, c: 2 }, d: [1] }, { a: { c: 3 }, d: [2] }), { a: { b: 1, c: 3 }, d: [2] });
});

test("broken rules are skipped", () => {
  const broken = { defaults: { x: 1 }, overrides: [null, { version: "1.0" }, { values: 3 }] };
  assert.deepEqual(resolve(broken, { version: "1.0", platform: "ios" }), { x: 1 });
  assert.deepEqual(resolve({}, { version: "1.0", platform: "ios" }), {});
});

test("the build number is dropped, and junk is no version", () => {
  assert.equal(cleanVersion("0.1.2+137"), "0.1.2");
  assert.equal(cleanVersion(" 0.1.2 "), "0.1.2");
  assert.equal(cleanVersion("latest"), null);
  assert.equal(cleanVersion(null), null);
  assert.equal(cleanPlatform("iOS"), "ios");
  assert.equal(cleanPlatform("web"), "web");
  assert.equal(cleanPlatform("windows"), null);
});

test("the live config file parses and has the first keys", () => {
  const live = JSON.parse(readFileSync(new URL("../config/remote-config.json", import.meta.url)));
  const result = resolve(live, { version: "0.1.2", platform: "ios" });
  assert.equal(typeof result.minVersion, "string");
  assert.equal(typeof result.githubAppSlug, "string");
  assert.equal(typeof result.sources, "object");
});
