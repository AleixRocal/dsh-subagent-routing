import assert from "node:assert/strict";
import {
  DEFAULT_LEVELS,
  KINDS,
  LEVELS,
  allowedRoutes,
  buildSkillTable,
  formatRoute,
  mergeOverrides,
  normalizeConfig,
  parseRoute,
  resolvePreset,
  routesOf,
  routingTable,
  verifyRoutes,
} from "../lib/config.js";

// 1. Nothing declared resolves to the documented defaults.
const base = normalizeConfig({});
assert.deepEqual(base.levels, DEFAULT_LEVELS, "default levels");
assert.equal(base.enabled, true);
assert.equal(base.injectTable, true);
assert.equal(base.manageGate, false);
assert.equal(routingTable(base).length, KINDS.length, "every kind resolves");

// 2. Malformed input never throws and never leaks into the resolved config.
const sloppy = normalizeConfig({
  levels: { flash: "no-slash-here", strong: "", premium: "opencode-go/kimi-k3" },
  presets: { explore: "premium", bogus: "flash", review: "nope" },
});
assert.equal(sloppy.levels.flash, DEFAULT_LEVELS.flash, "bad route falls back");
assert.equal(sloppy.levels.premium, "opencode-go/kimi-k3", "valid route kept");
assert.equal(sloppy.presets.explore, "premium", "level override kept");
assert.ok(!("bogus" in sloppy.presets), "unknown kind dropped");
assert.equal(sloppy.presets.review, "premium", "bad preset falls back to default");

// 3. Route grammar.
assert.deepEqual(parseRoute(" opencode-go/kimi-k3 "), { provider: "opencode-go", model: "kimi-k3", route: "opencode-go/kimi-k3" });
assert.equal(parseRoute("kimi-k3"), null);
assert.equal(parseRoute("/kimi-k3"), null);
assert.equal(parseRoute("opencode-go/"), null);
assert.equal(parseRoute("a b/c"), null);
assert.equal(parseRoute(42), null);
assert.equal(formatRoute({ provider: "p", model: "m" }), "p/m");
assert.equal(formatRoute(null), "");

// 4. Presets resolve to a concrete route.
const explore = resolvePreset(base, "explore");
assert.equal(explore.level, "flash");
assert.equal(explore.route, base.levels.flash);
assert.equal(resolvePreset(base, "nope"), null);

// 5. Overrides sit above declared config, per field.
const merged = mergeOverrides(
  { levels: { flash: "opencode-go/a" }, presets: { debug: "flash" } },
  { levels: { strong: "opencode-go/b" }, enabled: false },
);
assert.equal(merged.levels.flash, "opencode-go/a", "declared level survives");
assert.equal(merged.levels.strong, "opencode-go/b", "override wins");
assert.equal(merged.presets.debug, "flash", "declared preset survives");
assert.equal(merged.enabled, false, "boolean override wins");
assert.equal(merged.injectTable, true, "untouched default survives");

// 6. The generated skill table mirrors the live config, including its off switch.
const table = buildSkillTable(base);
for (const level of LEVELS) assert.ok(table.includes(base.levels[level]), `table lists ${level}`);
assert.ok(table.includes("| Tipus de tasca |"), "table header");
assert.ok(buildSkillTable({ ...base, enabled: false }).includes("desactivat"), "disabled note");
assert.ok(buildSkillTable({ ...base, injectTable: false }).includes("desactivada"), "no-inject note");

// 7. Verification reports the three failure modes.
const good = verifyRoutes(base, {
  providers: [{ provider: "opencode-go", models: [{ id: "deepseek-v4.1-flash" }, { id: "deepseek-v4-pro" }, { id: "kimi-k3" }] }],
});
assert.equal(good.ok, true);
assert.deepEqual(good.results.map((row) => row.reason), ["ok", "ok", "ok"]);

const missingModel = verifyRoutes(base, {
  providers: [{ provider: "opencode-go", models: [{ id: "deepseek-v4.1-flash" }] }],
});
assert.equal(missingModel.ok, false);
assert.equal(missingModel.results.find((row) => row.level === "premium").reason, "unknown-model");

const missingProvider = verifyRoutes(base, { providers: [] });
assert.equal(missingProvider.ok, false);
assert.equal(missingProvider.results[0].reason, "unknown-provider");
assert.equal(routesOf(base).length, 3, "three routes");

// 8. Gate semantics: only an enabled gate with a list allows routes.
assert.equal(allowedRoutes(null), null);
assert.equal(allowedRoutes({ enabled: false, allowedModels: [] }), null);
assert.deepEqual(
  allowedRoutes({ enabled: true, allowedModels: [{ provider: "opencode-go", model: "kimi-k3" }, { provider: "", model: "x" }] }),
  ["opencode-go/kimi-k3"],
);

console.log("config-smoke: 8 groups ok");
