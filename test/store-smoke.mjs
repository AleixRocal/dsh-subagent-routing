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

  // A corrupt file degrades to "no overrides" instead of throwing.
  writeFileSync(SETTINGS_FILE, "{ not json", "utf8");
  assert.deepEqual(readOverrides(), {}, "corrupt file reads empty");

  // Reset returns to the declared row config.
  writeOverrides({ levels: { strong: "opencode-go/deepseek-v4-pro" } });
  clearOverrides();
  assert.deepEqual(readOverrides(), {}, "cleared");

  console.log("store-smoke: ok");
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
