/**
 * The roles Agent Teams declares.
 *
 * Those roles belong to another plugin (@nanmicoder/dsh-agent-teams, loader row
 * `agent-teams`), so this module only reads them: it never writes a profile row
 * and never invents a role. The surfaces are the ones lib/gate.js already reads
 * the subagent gate through, most trustworthy first:
 *
 *   1. settings.describe() — namespaces are PROFILE ENTRY IDS, so the row id is
 *      the namespace.
 *   2. configEditor.entries() — the flat list of editable profile rows.
 *   3. a tolerant walk of the loader tree, for compositions that expose only it.
 *
 * The declared shape is `{ profiles: { <name>: { members: [{ name, role }] } } }`;
 * extraction stays tolerant of everything else. No readable row means empty
 * lists with a null source, which the caller reports as "nothing to import".
 */
import { teamRolesFromProfiles } from "./config.js";
import { lookupEntry, service } from "./gate.js";

export const TEAMS_ENTRY_ID = "agent-teams";

/** Fields the agent-teams row declares; they tell its value apart from other rows. */
const TEAM_KEYS = ["profiles", "stateDir", "memberProvider", "maxMembers", "toolPolicies"];

/** Whether a row value looks like the agent-teams configuration. */
function isTeamValue(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return TEAM_KEYS.some((key) => key in value);
}

/** The declared value of one editable row, effective config first. */
function entryConfig(entry) {
  for (const candidate of [entry?.fiber?.effectiveConfig, entry?.options?.config, entry?.config]) {
    if (isTeamValue(candidate)) return candidate;
  }
  return null;
}

/** Declared profiles with their members, whatever shape the members arrive in. */
function profilesOf(value) {
  const raw = value?.profiles;
  const out = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [name, entry] of Object.entries(raw)) {
    const members = [];
    if (entry && typeof entry === "object" && !Array.isArray(entry) && Array.isArray(entry.members)) {
      for (const member of entry.members) {
        if (!member || typeof member !== "object" || Array.isArray(member)) continue;
        members.push({
          name: typeof member.name === "string" ? member.name : "",
          role: typeof member.role === "string" ? member.role : "",
          ...(typeof member.provider === "string" && member.provider ? { provider: member.provider } : {}),
          ...(typeof member.model === "string" && member.model ? { model: member.model } : {}),
          ...(typeof member.reasoning_effort === "string" && member.reasoning_effort ? { reasoning_effort: member.reasoning_effort } : {}),
          ...(typeof member.tool_policy === "string" && member.tool_policy ? { tool_policy: member.tool_policy } : {}),
        });
      }
    }
    out.push({ name, members });
  }
  return out;
}

function result(source, value) {
  const profiles = profilesOf(value);
  const { roles, skipped } = teamRolesFromProfiles(value?.profiles);
  return { source, profiles, roles, skipped };
}

/**
 * The roles this profile's agent-teams row declares, and where the row came from.
 * No readable row degrades to `{ source: null, profiles: [], roles: [], skipped: [] }`;
 * an absent row can only mean "nothing to import", never a guessed roster.
 *
 * @returns {{ source: "loader" | "config" | "settings" | null,
 *   profiles: { name: string, members: { name: string, role: string }[] }[],
 *   roles: { name: string, sources: { profile: string, role: string }[] }[],
 *   skipped: { profile: string, role: string, reason: string }[] }}
 */
export function readTeamRoles(ctx) {
  const empty = { source: null, profiles: [], roles: [], skipped: [] };
  // Each surface is isolated, like lib/gate.js: a registry that throws costs
  // that surface only, so a broken settings service cannot hide an editable row
  // that is still readable. The empty answer belongs to "no surface read a row".
  try {
    const settings = service(ctx, "settings");
    if (settings && typeof settings.describe === "function") {
      const row = settings.describe().find((entry) => entry?.ns === TEAMS_ENTRY_ID);
      if (isTeamValue(row?.value)) return result("settings", row.value);
    }
  } catch {
    // Next surface: the config editor, then the loader tree.
  }
  try {
    const found = lookupEntry(ctx, TEAMS_ENTRY_ID);
    const value = entryConfig(found.entry);
    if (value) return result(found.via === "editor" ? "config" : "loader", value);
  } catch {
    // lookupEntry already isolates the editor and the loader; this is the last
    // guard so a broken surface can only end in "unreadable", never in a throw.
  }
  return empty;
}

/**
 * Persist the routed members of one profile into the `agent-teams` row.
 *
 * The row belongs to another plugin, so the caller gates the write (manageTeams)
 * and the host config editor performs it. Only members the row already declares
 * are touched; an unknown profile is reported and a missing member is skipped,
 * never created.
 *
 * @returns {{ ok: true, written: number } | { ok: false, code: string, message: string }}
 */
export async function writeTeamRoutes(ctx, profileName, routedMembers) {
  const name = typeof profileName === "string" ? profileName.trim() : "";
  if (!name) return { ok: false, code: "missing-profile", message: "Cal un nom de perfil." };
  const entry = lookupEntry(ctx, TEAMS_ENTRY_ID).entry;
  if (!entry) return { ok: false, code: "no-entry", message: "La fila " + TEAMS_ENTRY_ID + " no és al perfil compost." };
  const editor = service(ctx, "configEditor");
  if (!editor || typeof editor.edit !== "function") {
    return { ok: false, code: "no-editor", message: "Aquest perfil no té editor de configuració; canvia-ho a la fila d'Agent Teams." };
  }
  const wanted = new Map();
  for (const member of Array.isArray(routedMembers) ? routedMembers : []) {
    if (!member || typeof member.name !== "string" || !member.provider || !member.model) continue;
    wanted.set(member.name, member);
  }
  if (wanted.size === 0) return { ok: false, code: "empty", message: "Cap membre amb ruta per escriure." };
  const touched = new Set();
  try {
    await editor.edit(entry, (current) => {
      const value = current && typeof current === "object" && !Array.isArray(current) ? current : {};
      const profiles = value.profiles && typeof value.profiles === "object" && !Array.isArray(value.profiles) ? { ...value.profiles } : {};
      const profile = profiles[name];
      if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
        throw new Error("El perfil " + name + " no és a la fila agent-teams.");
      }
      const members = (Array.isArray(profile.members) ? profile.members : []).map((member) => {
        const want = member && wanted.get(member.name);
        if (!want) return member;
        touched.add(member.name);
        const next = { ...member, provider: want.provider, model: want.model };
        if (want.reasoning_effort) next.reasoning_effort = want.reasoning_effort;
        else delete next.reasoning_effort;
        return next;
      });
      return { ...value, profiles: { ...profiles, [name]: { ...profile, members } } };
    });
  } catch (error) {
    return { ok: false, code: "rejected", message: error instanceof Error ? error.message : String(error) };
  }
  return { ok: true, written: touched.size };
}
