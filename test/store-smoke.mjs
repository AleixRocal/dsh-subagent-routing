import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Point the store at a scratch directory before importing it: the real state
// file must never be touched by a test run.
const scratch = mkdtempSync(join(tmpdir(), "subagent-routing-test-"));
process.env.DSH_SUBAGENT_ROUTING_STATE = scratch;

const { SETTINGS_FILE, clearOverrides, coerceOverrides, readOverrides, writeOverrides } = await import("../lib/store.js");

try {
  assert.equal(SETTINGS_FILE, join(scratch, "settings.json"), "state file honours the override");
  assert.deepEqual(readOverrides(), {}, "missing file reads empty");

  // A write persists and reads back.
  writeOverrides({ levels: { flash: "opencode-go/cheap" }, enabled: false });
  assert.deepEqual(readOverrides(), { enabled: false, levels: { flash: "opencode-go/cheap" } });

  // A later partial write merges instead of replacing.
  writeOverrides({ presets: { review: "strong" } });
  const merged = readOverrides();
  assert.equal(merged.levels.flash, "opencode-go/cheap", "levels survive");
  assert.equal(merged.enabled, false, "boolean survives");
  assert.equal(merged.presets.review, "strong", "presets added");

  // Garbage from the writer is dropped before it reaches the file.
  assert.deepEqual(coerceOverrides({ levels: { flash: "nope" }, presets: { x: "flash" }, enabled: "yes" }), {});

  const fs = (await import("node:fs")).default;
  const { syncBuiltinESMExports } = await import("node:module");
  const originalRead = fs.readFileSync;
  const knownBytes = originalRead(SETTINGS_FILE, "utf8");
  for (const code of ["EACCES", "EIO"]) {
    fs.readFileSync = () => { throw Object.assign(new Error("simulated " + code), { code }); };
    syncBuiltinESMExports();
    try {
      assert.throws(readOverrides, { code }, "read errors cannot masquerade as missing settings");
      assert.throws(() => writeOverrides({ enabled: true }), { code });
      assert.throws(() => writeOverrides({ enabled: true }, { reset: true }), { code });
      assert.equal(originalRead(SETTINGS_FILE, "utf8"), knownBytes, "unknown prior settings are never overwritten");
      assert.deepEqual(fs.readdirSync(scratch), ["settings.json"]);
    } finally {
      fs.readFileSync = originalRead;
      syncBuiltinESMExports();
    }
  }
  writeFileSync(SETTINGS_FILE, "{ not json", "utf8");
  assert.throws(readOverrides, SyntaxError, "corrupt JSON is not empty settings");
  assert.throws(() => writeOverrides({ enabled: false }), SyntaxError);
  assert.equal(originalRead(SETTINGS_FILE, "utf8"), "{ not json");
  clearOverrides();

  for (const invalid of ["null", "[]", "42", "{ bad json"]) {
    writeFileSync(SETTINGS_FILE, invalid, "utf8");
    assert.throws(readOverrides, SyntaxError);
    assert.throws(() => writeOverrides({ enabled: true }), SyntaxError);
    assert.equal(originalRead(SETTINGS_FILE, "utf8"), invalid);
    clearOverrides();
  }
  fs.mkdirSync(SETTINGS_FILE);
  assert.throws(readOverrides, "a directory is not missing settings");
  assert.throws(() => writeOverrides({ enabled: false }));
  assert.equal(fs.statSync(SETTINGS_FILE).isDirectory(), true);
  fs.rmdirSync(SETTINGS_FILE);
  assert.deepEqual(readOverrides(), {}, "ENOENT after explicit removal initializes normally");

  // Reset returns to the declared row config.
  writeOverrides({ levels: { strong: "opencode-go/deepseek-v4-pro" } });
  clearOverrides();
  assert.deepEqual(readOverrides(), {}, "cleared");

  writeOverrides({ levels: { flash: "p/previous" } });
  const previous = fs.readFileSync(SETTINGS_FILE, "utf8");
  const originalWrite = fs.writeFileSync;
  fs.writeFileSync = () => { throw new Error("simulated disk full"); };
  syncBuiltinESMExports();
  try {
    assert.throws(() => writeOverrides({ levels: { flash: "p/unsaved" } }), /simulated disk full/, "write failures must propagate");
    assert.equal(fs.readFileSync(SETTINGS_FILE, "utf8"), previous, "failed write preserves previous bytes");
  } finally {
    fs.writeFileSync = originalWrite;
    syncBuiltinESMExports();
  }
  const originalRename = fs.renameSync;
  fs.renameSync = () => { throw new Error("simulated rename denial"); };
  syncBuiltinESMExports();
  try {
    assert.throws(() => writeOverrides({ levels: { flash: "p/unsaved" } }, { reset: true }), /simulated rename denial/);
    assert.equal(fs.readFileSync(SETTINGS_FILE, "utf8"), previous, "failed atomic replacement including reset preserves old bytes");
    assert.deepEqual(fs.readdirSync(scratch), ["settings.json"], "temporary files are removed after rename failure");
  } finally {
    fs.renameSync = originalRename;
    syncBuiltinESMExports();
  }
  fs.writeFileSync = (path) => { originalWrite(path, "partial data"); throw new Error("partial write failure"); };
  syncBuiltinESMExports();
  try {
    assert.throws(() => writeOverrides({ enabled: false }), /partial write failure/);
    assert.equal(fs.readFileSync(SETTINGS_FILE, "utf8"), previous, "partial temporary write cannot truncate effective settings");
    assert.deepEqual(fs.readdirSync(scratch), ["settings.json"]);
  } finally {
    fs.writeFileSync = originalWrite;
    syncBuiltinESMExports();
  }
  const originalRemove = fs.rmSync;
  fs.rmSync = () => { throw new Error("simulated reset denial"); };
  syncBuiltinESMExports();
  try {
    assert.throws(clearOverrides, /simulated reset denial/, "failed reset cannot report success");
    assert.equal(fs.readFileSync(SETTINGS_FILE, "utf8"), previous);
  } finally {
    fs.rmSync = originalRemove;
    syncBuiltinESMExports();
  }
  fs.rmSync = originalRemove;
  syncBuiltinESMExports();

  // --- customLevels / roles: full-replacement semantics ---
  clearOverrides();
  const { validatePatch, normalizeConfig, validName, resolveRole } = await import("../lib/config.js");
  const { coerceOverrides: coerceCk } = await import("../lib/store.js");

  // A custom level and role persist, and a later full replacement removes them.
  writeOverrides({ customLevels: { cheap: "opencode-go/glm-5.3-flash" }, roles: { scout: "cheap" } });
  assert.deepEqual(readOverrides(), {
    customLevels: { cheap: "opencode-go/glm-5.3-flash" },
    roles: { scout: "cheap" },
  }, "custom level and role persist");

  // Full replacement with an EMPTY map must persist (not be dropped, not merge).
  writeOverrides({ customLevels: {} });
  const afterClear = readOverrides();
  assert.deepEqual(afterClear.customLevels, {}, "empty customLevels is an explicit clear, preserved");
  assert.deepEqual(afterClear.roles, { scout: "cheap" }, "roles survive an unrelated customLevels clear");

  // --- efforts: same full-replacement semantics, safe tokens only ---
  writeOverrides({ efforts: { flash: "low", strong: "high" } });
  assert.deepEqual(readOverrides().efforts, { flash: "low", strong: "high" }, "efforts persist");
  writeOverrides({ efforts: { premium: "max" } });
  assert.deepEqual(readOverrides().efforts, { premium: "max" }, "a later write replaces the map instead of merging");
  writeOverrides({ efforts: {} });
  assert.deepEqual(readOverrides().efforts, {}, "an empty map is an explicit clear, preserved");
  writeOverrides({ efforts: { flash: "" }, unknownSection: { a: 1 } });
  assert.deepEqual(readOverrides().efforts, {}, "an empty value is the model default and is not stored");
  assert.equal("unknownSection" in readOverrides(), false, "an unknown section is never persisted");
  writeOverrides({ efforts: { flash: "Not Safe!" } });
  assert.deepEqual(readOverrides().efforts, {}, "an unsafe effort id is not stored");

  // Removal of the whole section is also explicit via {} (roles now empty).
  writeOverrides({ roles: {} });
  assert.deepEqual(readOverrides(), { customLevels: {}, roles: {}, efforts: {} }, "every full-replacement section is explicitly cleared");

  // Read tolerance: invalid names/routes are dropped, not thrown.
  const tolerated = coerceOverrides({
    customLevels: { good: "p/m", "__proto__": "p/x", "Bad Name": "p/y", broken: "no-slash" },
    roles: { ok: "good", "proto-ish": "good", dangling: "nope", constructor: "flash" },
  });
  assert.deepEqual(tolerated.customLevels, { good: "p/m" }, "unsafe names and malformed routes dropped on read");
  assert.deepEqual(tolerated.roles, { ok: "good", "proto-ish": "good", dangling: "nope" }, "roles keep valid names and defer target resolution; only reserved names drop");

  // Name safety: prototype keys and built-in collisions are rejected.
  assert.equal(validName("cheap"), true);
  assert.equal(validName("__proto__"), false);
  assert.equal(validName("constructor"), false);
  assert.equal(validName("flash"), false, "built-in level name cannot be a custom level");
  assert.equal(validName("explore"), false, "task kind cannot be a custom level/role");
  assert.equal(validName("Bad Name"), false);

  // validatePatch rejects dangling refs and in-use removals.
  const base = normalizeConfig({ customLevels: { cheap: "p/m" }, roles: { scout: "cheap" } });
  assert.equal(resolveRole(base, "scout").route, "p/m", "role resolves to a custom level route");
  const dangling = validatePatch({ roles: { scout: "missing" } }, base);
  assert.equal(dangling.ok, false);
  assert.equal(dangling.errors[0].code, "dangling-level-reference");
  const inUse = validatePatch({ customLevels: {} }, base);
  assert.equal(inUse.ok, false);
  assert.equal(inUse.errors[0].code, "level-in-use");
  assert.equal(inUse.errors[0].referencedBy, "scout");
  const clean = validatePatch({ customLevels: {}, roles: {} }, base);
  assert.equal(clean.ok, true, "removing a level together with its only referencing role is valid");

  // --- language: a scalar kept by presence, unknown values dropped ---
  clearOverrides();
  writeOverrides({ language: "ca" });
  assert.deepEqual(readOverrides(), { language: "ca" }, "a valid panel language persists");
  writeOverrides({ enabled: true, levels: { flash: "p/m" } });
  assert.deepEqual(readOverrides(), { language: "ca", enabled: true, levels: { flash: "p/m" } }, "a later write without language keeps it");
  writeOverrides({ language: "xx" });
  assert.deepEqual(readOverrides(), { language: "ca", enabled: true, levels: { flash: "p/m" } }, "an unknown language is dropped without changing the rest");
  assert.deepEqual(coerceOverrides({ language: "xx", enabled: false }), { enabled: false }, "coerceOverrides drops the unknown language");
  assert.deepEqual(coerceOverrides({ language: "en" }), { language: "en" }, "coerceOverrides keeps a valid language");
  assert.deepEqual(coerceOverrides({ language: "auto" }), { language: "auto" });
  writeOverrides({ language: "en", roles: { scout: "strong" } });
  writeOverrides({ language: "auto", roles: {} });
  const withLanguage = readOverrides();
  assert.equal(withLanguage.language, "auto", "the latest valid language wins");
  assert.deepEqual(withLanguage.roles, {}, "full-replacement sections still replace when the language changes");
  assert.equal(withLanguage.enabled, true, "unrelated scalars survive");
  assert.deepEqual(withLanguage.levels, { flash: "p/m" });
  assert.deepEqual(coerceOverrides({ language: undefined }), {}, "language is kept by presence only when it is valid");
  writeOverrides({ language: "en" });
  assert.equal(readOverrides().language, "en", "writeOverrides persists a valid language by presence");
  writeOverrides({}, { reset: true });
  assert.deepEqual(readOverrides(), {}, "reset drops the stored language with every other override");

  clearOverrides();
  console.log("store-smoke: ok");
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
