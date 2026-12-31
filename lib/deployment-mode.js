"use strict";
const fs = require("node:fs"),
  path = require("node:path");
// Only Vercel's production environment can access live town data.
// Preview, development, custom and missing env values fail closed.
function isLive(env) {
  return env.VERCEL_ENV === "production";
}
function sandboxScope(env) {
  if (isLive(env)) return "production-sandbox";
  if (env.VERCEL_ENV === "preview") {
    if (env.VERCEL_GIT_COMMIT_REF) return "preview:" + env.VERCEL_GIT_COMMIT_REF;
    // Without branch metadata, isolate by deployment instead of sharing a save between phases.
    return env.VERCEL_URL ? "preview-deployment:" + env.VERCEL_URL : null;
  }
  return "local:" + (env.VERCEL_ENV || "development");
}
// A publicly reachable preview must have no live town or Redis credentials.
const LIVE_CREDENTIAL_NAMES = [
  "TOWN_ACCESS_KEY",
  "TOWN_TEST_KEY",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "UPSTASH_REDIS_REST_READ_ONLY_TOKEN",
  "KV_REST_API_URL",
  "KV_REST_API_TOKEN",
  "KV_REST_API_READ_ONLY_TOKEN",
  "KV_URL",
  "REDIS_URL",
];
function assertPreviewIsolation(env) {
  if (env.VERCEL_ENV !== "preview") return;
  // Vercel cannot rename sensitive variables, and Preview has a separate
  // legacy key entry. Accept only the explicitly non-secret, too-short placeholder.
  const found = LIVE_CREDENTIAL_NAMES.filter(
    (name) =>
      Object.hasOwn(env, name) && !(name === "TOWN_ACCESS_KEY" && env[name] === "local-only"),
  );
  if (found.length)
    throw Error(
      "Preview isolation failed: remove live credentials from Preview (" + found.join(", ") + ").",
    );
}
function clientConfig(env) {
  return (
    "globalThis.EVERMERE_LIVE = " +
    JSON.stringify(isLive(env)) +
    ";\n" +
    "globalThis.EVERMERE_SANDBOX_SCOPE = " +
    JSON.stringify(sandboxScope(env)) +
    ";\n"
  );
}
if (require.main === module) {
  assertPreviewIsolation(process.env);
  fs.writeFileSync(path.join(__dirname, "../public/deployment-mode.js"), clientConfig(process.env));
  console.log("Evermere deployment mode: " + (isLive(process.env) ? "live" : "sandbox"));
  if (process.env.VERCEL_ENV === "preview")
    console.log("Evermere preview isolation: no configured live credentials");
  if (!isLive(process.env))
    console.log("Evermere sandbox scope: " + (sandboxScope(process.env) || "memory only"));
}
module.exports = { isLive, clientConfig, sandboxScope, assertPreviewIsolation };
