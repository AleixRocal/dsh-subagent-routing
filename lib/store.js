/**
 * User overrides for this plugin's routing table.
 *
 * The plugin row in `cordis.patch.yml` stays the deployment default; this file
 * only records what the configuration page or the command changed after load,
 * which is the one write path that works in every profile (a packaged Desktop
 * build has no convenient way to edit plugin rows). Anything malformed is
 * dropped instead of throwing: a hand-edited JSON must never stop the plugin
 * from starting.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { KINDS, LEVELS, parseRoute } from "./config.js";

export const STATE_DIR = process.env.DSH_SUBAGENT_ROUTING_STATE || join(homedir(), ".local/state/dsh-subagent-routing");
export const SETTINGS_FILE = join(STATE_DIR, "settings.json");

const ROUTE_KEYS = LEVELS;
const PRESET_KEYS = KINDS;
const BOOLEAN_KEYS = ["enabled", "injectTable", "manageGate"];

/** Keep only values the schema would accept, so a bad write cannot poison the file. */
export function coerceOverrides(raw) {
  if (!raw || typeof raw !== "object") return {};
  const out = {};
  for (const key of BOOLEAN_KEYS) {
    if (typeof raw[key] === "boolean") out[key] = raw[key];
  }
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
  return out;
}

/** Read overrides; a missing or broken file reads as "nothing overridden". */
export function readOverrides() {
  let raw;
  try {
    if (!existsSync(SETTINGS_FILE)) return {};
    raw = JSON.parse(readFileSync(SETTINGS_FILE, "utf8"));
  } catch {
    return {};
  }
  return coerceOverrides(raw);
}

/** Merge a patch into the stored overrides and persist; returns the new value. */
export function writeOverrides(patch = {}) {
  const current = readOverrides();
  const clean = coerceOverrides(patch);
  const next = { ...current };
  for (const key of BOOLEAN_KEYS) {
    if (key in clean) next[key] = clean[key];
  }
  if (clean.levels) next.levels = { ...(current.levels || {}), ...clean.levels };
  if (clean.presets) next.presets = { ...(current.presets || {}), ...clean.presets };
  try {
    mkdirSync(dirname(SETTINGS_FILE), { recursive: true });
    writeFileSync(SETTINGS_FILE, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  } catch {
    // A read-only home directory must not take the plugin down; the caller
    // compares what it wrote with what reads back.
  }
  return next;
}

/** Drop every override, returning the plugin to its declared row config. */
export function clearOverrides() {
  try {
    rmSync(SETTINGS_FILE, { force: true });
  } catch {
    // Nothing to remove is the same end state as a successful removal.
  }
  return {};
}
