import assert from "node:assert/strict";
import {
  GATE_ENTRY_ID,
  findEntry,
  gateDiagnostics,
  readGate,
  readGateWithSource,
  writeGate,
} from "../lib/gate.js";

const GATE = { enabled: true, allowedModels: [{ provider: "opencode-go", model: "kimi-k3" }] };

/** A ctx whose settings service only has the real API: describe, no get. */
function settingsCtx(value, ns = GATE_ENTRY_ID) {
  return {
    get(key) {
      if (key === "settings") return { describe: () => [{ ns, value }] };
      return null;
    },
  };
}

// 1. Settings namespaces are profile entry ids; the service has no get().
const viaSettings = readGateWithSource(settingsCtx(GATE));
assert.equal(viaSettings.source, "settings", "settings surface wins");
assert.equal(viaSettings.gate.enabled, true);
assert.equal(viaSettings.gate.allowedModels.length, 1);

// 2. A namespace under another id is not the gate; the row is read instead.
const entry = { options: { id: GATE_ENTRY_ID, config: GATE } };
const viaRow = readGateWithSource({
  get(key) {
    if (key === "settings") return { describe: () => [{ ns: "subagent", value: { enabled: true, allowedModels: [] } }] };
    if (key === "configEditor") return { entries: () => [entry] };
    return null;
  },
});
assert.equal(viaRow.source, "row");
assert.equal(viaRow.gate.allowedModels[0].model, "kimi-k3");

// 3. The live service is used when settings cannot describe the namespace.
const viaService = readGateWithSource({
  get(key) {
    if (key === "settings") return { describe: () => [] };
    if (key === "subagentModelSelection") return { current: () => GATE };
    return null;
  },
});
assert.equal(viaService.source, "service");

// 4. An enabled gate with no route throws inside the service; that is not fatal.
const throwing = readGateWithSource({
  get(key) {
    if (key === "subagentModelSelection") return { current: () => { throw new Error("no route"); } };
    if (key === "configEditor") return { entries: () => [{ options: { id: GATE_ENTRY_ID }, fiber: { effectiveConfig: { enabled: false, allowedModels: [] } } }] };
    return null;
  },
});
assert.equal(throwing.source, "row");
assert.equal(throwing.gate.enabled, false);

// 3b. DSH 0.4's live service exposes allowedRoutes(), not current().
const viaService04 = readGateWithSource({
  get(key) {
    if (key === "settings") return { describe: () => [] };
    if (key === "subagentModelSelection") {
      return {
        allowedRoutes: () => GATE.allowedModels,
        defaultRoute: () => ({ provider: "opencode-go", model: "kimi-k3" }),
      };
    }
    return null;
  },
});
assert.equal(viaService04.source, "service", "0.4 allowedRoutes() is a live service surface");
assert.equal(viaService04.gate.enabled, true);
assert.deepEqual(viaService04.gate.allowedModels, GATE.allowedModels);

// 3c. allowedRoutes() answers undefined while the gate is disabled.
const disabled04 = readGateWithSource({
  get(key) {
    if (key === "subagentModelSelection") {
      return { allowedRoutes: () => undefined, defaultRoute: () => GATE.allowedModels[0] };
    }
    return null;
  },
});
assert.equal(disabled04.source, "service");
assert.deepEqual(disabled04.gate, { enabled: false, allowedModels: [] });

// 4b. Enabled with no routes throws on 0.4 too; the editable row still wins.
const throwing04 = readGateWithSource({
  get(key) {
    if (key === "subagentModelSelection") {
      return { allowedRoutes: () => { throw new Error("enabled setting has no route"); } };
    }
    if (key === "configEditor") return { entries: () => [entry] };
    return null;
  },
});
assert.equal(throwing04.source, "row");
assert.equal(throwing04.gate.enabled, true);

// 5. Loader fallback: grouped rows, children as arrays and as functions. The
// gate found only through the tree is labeled "loader", not "row".
const nested = { options: { id: "subagent-model-selection-settings", config: GATE } };
const group = { options: { id: "web-app" }, subTree: { entries: [{ options: { id: "other" } }, { group: { entries: () => [nested] } }] } };
const ctx = { get: (key) => (key === "loader" ? { entries: () => [group] } : null) };
assert.equal(findEntry(ctx, GATE_ENTRY_ID), nested, "nested row found");
assert.equal(readGateWithSource(ctx).source, "loader");

// 5a. DSH 0.4's loader.entries() is a generator over every entry.
const generatorCtx = {
  get: (key) => (key === "loader" ? { *entries() { yield { options: { id: "other" } }; yield nested; } } : null),
};
assert.equal(findEntry(generatorCtx, GATE_ENTRY_ID), nested, "generator row found");
const viaGenerator = readGateWithSource(generatorCtx);
assert.equal(viaGenerator.source, "loader", "the generator loader is a reading surface");
assert.equal(viaGenerator.gate.allowedModels[0].model, "kimi-k3");

// 5b. The same row reached through the config editor is labeled "row".
const viaEditorLoader = readGateWithSource({
  get(key) {
    if (key === "configEditor") return { entries: () => [nested] };
    return null;
  },
});
assert.equal(viaEditorLoader.source, "row");
assert.equal(viaEditorLoader.gate.allowedModels[0].model, "kimi-k3");

// 6. Nothing composed: unreadable, but the diagnostics say why.
const empty = { get: () => null };
assert.equal(readGate(empty), null);
const diag = gateDiagnostics(empty);
assert.equal(diag.settings, false);
assert.equal(diag.gateEntry, false);
const liveDiag = gateDiagnostics(settingsCtx(GATE));
assert.equal(liveDiag.settings, true);
assert.deepEqual(liveDiag.gateNamespaces, [GATE_ENTRY_ID]);

// 7. Writes need a row, an editor, and at least one route.
let edited = null;
const writable = {
  get(key) {
    if (key === "configEditor") return { entries: () => [entry], edit: (target, change) => { edited = change(target.options.config); } };
    return null;
  },
};
assert.equal((await writeGate(writable, { enabled: true, allowedModels: [] })).code, "empty");
assert.equal((await writeGate(empty, GATE)).code, "no-entry");
assert.equal((await writeGate({ get: (key) => (key === "configEditor" ? { entries: () => [entry] } : null) }, GATE)).code, "no-editor");
assert.deepEqual(await writeGate(writable, GATE), { ok: true });
assert.deepEqual(edited, GATE, "the row keeps its other keys and takes the new gate");

// 8. The settings registry keys namespaces by PROFILE ENTRY ID, so the gate
// must be matched on `ns === GATE_ENTRY_ID`, not on a suffix or a service
// name. This pins the real fix: a namespace like
// "subagent-model-selection-settings/extra" must not shadow the gate row.
const shadowCtx = settingsCtx({ enabled: false, allowedModels: [] }, "subagent-model-selection-settings/extra");
const shadow = readGateWithSource(shadowCtx);
assert.notEqual(shadow.source, "settings", "a suffixed namespace is not the gate namespace");

// The live service is the trustworthy surface when settings cannot describe the
// gate namespace: its current() value wins over a stale row.
const live = readGateWithSource({
  get(key) {
    if (key === "settings") return { describe: () => [] };
    if (key === "subagentModelSelection") return { current: () => GATE };
    return null;
  },
});
assert.equal(live.source, "service");
assert.equal(live.gate.allowedModels[0].model, "kimi-k3");

// 9. The dsh manifest and the loader patch agree on the plugin id, so the
// package stays installable and the row resolves to the same id everywhere.
const fs = await import("node:fs");
const path = await import("node:path");
const { fileURLToPath } = await import("node:url");
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const patch = fs.readFileSync(path.join(root, "cordis.patch.yml"), "utf8");
assert.equal(manifest.name, "@aleixrocal/dsh-subagent-routing", "package name");
assert.equal(manifest.dsh?.bundle?.patch, "./cordis.patch.yml", "bundle patch declared");
assert.ok(patch.includes("id: dsh-subagent-routing"), "patch inserts the plugin row id");
assert.equal(manifest.private, false, "publishable: private must be false");

console.log("gate-smoke: ok");
