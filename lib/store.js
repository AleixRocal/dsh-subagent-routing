/**
 * User overrides for this plugin's routing table.
 *
 * The plugin row in `cordis.patch.yml` stays the deployment default; this file
 * only records what the configuration page or the command changed after load,
 * which is the one write path that works in every profile (a packaged Desktop
 * build has no convenient way to edit plugin rows). A missing file initializes
 * defaults; unreadable or corrupt state is reported instead of overwritten.
 */
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { KINDS, LANGUAGES, LEVELS, parseRoute, validEffort, validName } from "./config.js";

export const STATE_DIR = process.env.DSH_SUBAGENT_ROUTING_STATE || join(homedir(), ".local/state/dsh-subagent-routing");
export const SETTINGS_FILE = join(STATE_DIR, "settings.json");

const ROUTE_KEYS = LEVELS;
const PRESET_KEYS = KINDS;
const BOOLEAN_KEYS = ["enabled", "injectTable", "manageGate", "potetoMode", "manageTeams"];

/** Keep only values the schema would accept, so a bad write cannot poison the file. */
export function coerceOverrides(raw) {
  if (!raw || typeof raw !== "object") return {};
  const out = {};
  for (const key of BOOLEAN_KEYS) {
    if (typeof raw[key] === "boolean") out[key] = raw[key];
  }
  // The panel language is a scalar taken by presence; an unknown value is
  // dropped here, so a hand-edited file cannot carry one the page cannot use.
  if (LANGUAGES.includes(raw.language)) out.language = raw.language;
  if (raw.levels && typeof raw.levels === "object") {
    const levels = {};
    for (const key of ROUTE_KEYS) {
      const parsed = parseRoute(raw.levels[key]);
      if (parsed) levels[key] = parsed.route;
    }
    if (Object.keys(levels).length) out.levels = levels;
  }
  if (raw.presets && typeof raw.presets === "object") {
    const presets = {};
    for (const key of PRESET_KEYS) {
      if (LEVELS.includes(raw.presets[key])) presets[key] = raw.presets[key];
    }
    if (Object.keys(presets).length) out.presets = presets;
  }
  // customLevels and roles are FULL-REPLACEMENT sections: an empty object is a
  // valid value meaning "cleared", so it is preserved (unlike levels/presets,
  // which merge and therefore drop empties). Unknown keys are not tolerated.
  if (raw.customLevels && typeof raw.customLevels === "object" && !Array.isArray(raw.customLevels)) {
    const customLevels = {};
    for (const [name, value] of Object.entries(raw.customLevels)) {
      if (!validName(name)) continue;
      const parsed = parseRoute(value);
      if (parsed) customLevels[name] = parsed.route;
    }
    out.customLevels = customLevels;
  }
  if (raw.roles && typeof raw.roles === "object" && !Array.isArray(raw.roles)) {
    const roles = {};
    for (const [name, target] of Object.entries(raw.roles)) {
      if (!validName(name) || typeof target !== "string") continue;
      roles[name] = target;
    }
    out.roles = roles;
  }
  // efforts is a full-replacement section too. "" means "model default", so it is
  // dropped here: the map only ever stores real overrides, and the presence of an
  // (even empty) section means the map was replaced.
  if (raw.efforts && typeof raw.efforts === "object" && !Array.isArray(raw.efforts)) {
    const efforts = {};
    for (const [level, effort] of Object.entries(raw.efforts)) {
      if (typeof effort !== "string" || effort === "") continue;
      if (!LEVELS.includes(level) && !validName(level)) continue;
      if (!validEffort(effort)) continue;
      efforts[level] = effort;
    }
    out.efforts = efforts;
  }
  return out;
}

/** Only ENOENT means initialization; all other read and parse failures propagate. */
export function readOverrides() {
  let text;
  try {
    text = readFileSync(SETTINGS_FILE, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return {};
    throw error;
  }
  const raw = JSON.parse(text);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new SyntaxError("Routing settings must be a JSON object");
  return coerceOverrides(raw);
}

/** Merge a patch into the stored overrides and persist; returns the new value. */
export function writeOverrides(patch = {}, { reset = false } = {}) {
  const previous = readOverrides();
  const current = reset ? {} : previous;
  const clean = coerceOverrides(patch);
  const next = { ...current };
  for (const key of BOOLEAN_KEYS) {
    if (key in clean) next[key] = clean[key];
  }
  if ("language" in clean) next.language = clean.language;
  if (clean.levels) next.levels = { ...(current.levels || {}), ...clean.levels };
  if (clean.presets) next.presets = { ...(current.presets || {}), ...clean.presets };
  // Full replacement: presence of the key (even empty) means "replace", so a
  // removal persists instead of resurfacing the declared base on the next load.
  if ("customLevels" in clean) next.customLevels = clean.customLevels;
  if ("roles" in clean) next.roles = clean.roles;
  if ("efforts" in clean) next.efforts = clean.efforts;
  mkdirSync(dirname(SETTINGS_FILE), { recursive: true });
  const temporary = `${SETTINGS_FILE}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
    renameSync(temporary, SETTINGS_FILE);
  } finally {
    try { rmSync(temporary, { force: true }); } catch { /* Preserve the original persistence error. */ }
  }
  return next;
}

/** Drop every override, returning the plugin to its declared row config. */
export function clearOverrides() {
  rmSync(SETTINGS_FILE, { force: true });
  return {};
}
