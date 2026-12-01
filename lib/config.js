/**
 * Pure routing logic: no services, no filesystem, no clock. Everything the host,
 * the command, the tool, the skill text and the configuration page agree on is
 * decided here, so the smoke test can pin it without a running Harness.
 */

/** Routing levels, in escalation order. */
export const LEVELS = ["flash", "strong", "premium"];

/** Task kinds the routing table answers for. */
export const KINDS = ["explore", "implement", "test", "refactor", "debug", "plan", "review", "migrate"];

/** Custom names start with a lowercase letter; up to 64 lowercase letters, digits, hyphens or underscores. */
export const NAME_RE = /^[a-z][a-z0-9_-]{0,63}$/;

/** Effort ids are provider-safe tokens; empty means "model default" and is never stored. */
export const EFFORT_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;

/** Whether a reasoning-effort id is a safe token. */
export function validEffort(value) {
  return typeof value === "string" && EFFORT_RE.test(value);
}

/** Prototype / unsafe keys a name must never be, even when the regex would accept them. */
export const RESERVED_NAMES = new Set([
  "__proto__", "prototype", "constructor", "toString", "valueOf", "hasOwnProperty",
  "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "then",
]);

/** Catalan labels for the generated skill table (the skill body is Catalan). */
export const KIND_LABEL = {
  explore: "Explorar repo, cerca, lectura",
  implement: "Edició mecànica acotada",
  test: "Escriure o reparar tests",
  refactor: "Refactor multi-fitxer",
  debug: "Bug subtil o causa desconeguda",
  plan: "Planning / disseny",
  review: "Review de diff o decisió crítica",
  migrate: "Migració d'alt risc o segona opinió",
};

/** Starting point when a row says nothing. Ids must exist in llm-pi-ai. */
export const DEFAULT_LEVELS = {
  flash: "opencode-go/deepseek-v4.1-flash",
  strong: "opencode-go/deepseek-v4-pro",
  premium: "opencode-go/kimi-k3",
};

/** Plan strong, implement cheap, review strong. */
export const DEFAULT_PRESETS = {
  explore: "flash",
  implement: "flash",
  test: "flash",
  refactor: "strong",
  debug: "strong",
  plan: "strong",
  review: "premium",
  migrate: "premium",
};

/** Parse `provider/model` exactly once; anything malformed yields null. */
export function parseRoute(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  const slash = text.indexOf("/");
  if (slash <= 0 || slash === text.length - 1) return null;
  const provider = text.slice(0, slash).trim();
  const model = text.slice(slash + 1).trim();
  if (!provider || !model) return null;
  if (/\s/.test(provider) || /\s/.test(model)) return null;
  return { provider, model, route: `${provider}/${model}` };
}

/** `{ provider, model }` -> `provider/model`, or "" when it is not a route. */
export function formatRoute(value) {
  const parsed = parseRoute(`${value?.provider ?? ""}/${value?.model ?? ""}`);
  return parsed ? parsed.route : "";
}

/**
 * Whether a custom level / role name is safe to use as a key: matches the shape,
 * is not a reserved prototype key, and does not collide with a built-in level or
 * a task kind (which would shadow an existing identifier).
 */
export function validName(name, { allowBuiltins = false } = {}) {
  if (typeof name !== "string") return false;
  if (!NAME_RE.test(name)) return false;
  if (RESERVED_NAMES.has(name)) return false;
  if (!allowBuiltins && (LEVELS.includes(name) || KINDS.includes(name))) return false;
  return true;
}

/** Read-tolerant normalization of the custom-level map: keep only valid, parseable entries. */
export function normalizeCustomLevels(source) {
  const out = {};
  const raw = source?.customLevels;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [name, value] of Object.entries(raw)) {
    if (!validName(name)) continue;
    const parsed = parseRoute(value);
    if (!parsed) continue;
    out[name] = parsed.route;
  }
  return out;
}

/** Read-tolerant normalization of the role map: keep only names that point at a known level. */
export function normalizeRoles(source, knownLevels) {
  const out = {};
  const raw = source?.roles;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [name, target] of Object.entries(raw)) {
    if (!validName(name)) continue;
    if (!knownLevels.has(target)) continue;
    out[name] = target;
  }
  return out;
}

/**
 * Read-tolerant normalization of the effort map: keep entries that name a known
 * level and a safe effort id. An empty value means "model default" and is
 * dropped, so the map only ever carries real overrides.
 */
export function normalizeEfforts(source, knownLevels) {
  const out = {};
  const raw = source?.efforts;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [level, effort] of Object.entries(raw)) {
    if (!knownLevels.has(level)) continue;
    if (!validEffort(effort)) continue;
    out[level] = effort;
  }
  return out;
}

/** Reasoning effort configured for a level, or null for the model default. */
export function effortOf(config, level) {
  const effort = config?.efforts?.[level];
  return typeof effort === "string" && effort ? effort : null;
}

/** Coerce any declared config into the shape the rest of the plugin trusts. */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === "object" ? raw : {};
  const levels = {};
  for (const level of LEVELS) {
    const declared = parseRoute(source.levels?.[level]);
    levels[level] = declared ? declared.route : DEFAULT_LEVELS[level];
  }
  const presets = {};
  for (const kind of KINDS) {
    const picked = source.presets?.[kind];
    presets[kind] = LEVELS.includes(picked) ? picked : DEFAULT_PRESETS[kind];
  }
  const customLevels = normalizeCustomLevels(source);
  const knownLevels = new Set([...LEVELS, ...Object.keys(customLevels)]);
  const roles = normalizeRoles(source, knownLevels);
  const efforts = normalizeEfforts(source, knownLevels);
  return {
    enabled: source.enabled !== false,
    injectTable: source.injectTable !== false,
    manageGate: source.manageGate === true,
    levels,
    presets,
    customLevels,
    roles,
    efforts,
  };
}

/** Overlay user overrides on the declared config, then re-normalize once. */
export function mergeOverrides(declared, overrides) {
  const base = normalizeConfig(declared);
  const patch = overrides && typeof overrides === "object" ? overrides : {};
  return normalizeConfig({
    enabled: "enabled" in patch ? patch.enabled : base.enabled,
    injectTable: "injectTable" in patch ? patch.injectTable : base.injectTable,
    manageGate: "manageGate" in patch ? patch.manageGate : base.manageGate,
    levels: { ...base.levels, ...(patch.levels || {}) },
    presets: { ...base.presets, ...(patch.presets || {}) },
    customLevels: "customLevels" in patch ? patch.customLevels : base.customLevels,
    roles: "roles" in patch ? patch.roles : base.roles,
    efforts: "efforts" in patch ? patch.efforts : base.efforts,
  });
}

/** All level routes (built-in then custom), de-duplicated, in order. */
export function routesOf(config) {
  const out = [];
  const seen = new Set();
  const ordered = [...LEVELS, ...Object.keys(config.customLevels || {})];
  for (const level of ordered) {
    const parsed = parseRoute(level in (config.levels || {}) ? config.levels[level] : config.customLevels?.[level]);
    if (!parsed || seen.has(parsed.route)) continue;
    seen.add(parsed.route);
    out.push({ level, ...parsed });
  }
  return out;
}

/** Resolve one task kind to its level and route. */
export function resolvePreset(config, kind) {
  if (!KINDS.includes(kind)) return null;
  const level = config.presets[kind];
  const parsed = parseRoute(config.levels[level]);
  if (!parsed) return null;
  return { kind, level, ...parsed, effort: effortOf(config, level) };
}

/** Every preset with its resolved route; null entries are dropped. */
export function routingTable(config) {
  return KINDS.map((kind) => resolvePreset(config, kind)).filter(Boolean);
}

/** Resolve a named role to its level and route, or null when the role/level is unknown. */
export function resolveRole(config, role) {
  if (typeof role !== "string" || !role) return null;
  const target = config.roles?.[role];
  if (typeof target !== "string") return null;
  const parsed = parseRoute(
    LEVELS.includes(target) ? config.levels[target] : config.customLevels?.[target],
  );
  if (!parsed) return null;
  return { role, level: target, ...parsed, effort: effortOf(config, target) };
}

/**
 * Strict validation for a POST patch's full-replacement sections. The read path
 * (normalizeConfig) is tolerant, but an edit must fail loudly instead of
 * silently dropping data or leaving a role pointing at a removed level.
 * Returns { ok, errors } where each error is { code, name?, target?, section? }.
 * Full-replacement sections: customLevels, roles, efforts.
 */
export function validatePatch(patch, base) {
  const errors = [];
  const patchCustom = patch?.customLevels;
  const patchRoles = patch?.roles;
  const replacesCustom = patchCustom !== undefined;
  const replacesRoles = patchRoles !== undefined;

  const baseCustom = base?.customLevels || {};
  const baseRoles = base?.roles || {};
  const baseEfforts = base?.efforts || {};
  const patchEfforts = patch?.efforts;
  const replacesEfforts = patchEfforts !== undefined;

  const nextCustomNames = new Set();
  if (replacesCustom) {
    if (!patchCustom || typeof patchCustom !== "object" || Array.isArray(patchCustom)) {
      errors.push({ code: "invalid-section", name: "customLevels" });
    } else {
      for (const [name, value] of Object.entries(patchCustom)) {
        if (!validName(name)) {
          errors.push({ code: "invalid-name", name, section: "customLevels" });
          continue;
        }
        if (!parseRoute(value)) {
          errors.push({ code: "malformed-route", name });
          continue;
        }
        nextCustomNames.add(name);
      }
    }
  } else {
    for (const name of Object.keys(baseCustom)) nextCustomNames.add(name);
  }

  const knownLevels = new Set([...LEVELS, ...nextCustomNames]);

  if (replacesRoles) {
    if (!patchRoles || typeof patchRoles !== "object" || Array.isArray(patchRoles)) {
      errors.push({ code: "invalid-section", name: "roles" });
    } else {
      for (const [name, target] of Object.entries(patchRoles)) {
        if (!validName(name)) {
          errors.push({ code: "invalid-name", name, section: "roles" });
          continue;
        }
        if (typeof target !== "string" || !target) {
          errors.push({ code: "invalid-target", name });
          continue;
        }
        if (!knownLevels.has(target)) errors.push({ code: "dangling-level-reference", name, target });
      }
    }
  }

  // efforts is a full-replacement section like roles: the saved map replaces the
  // previous one, so removing an entry (or the whole map) is meaningful.
  if (replacesEfforts) {
    if (!patchEfforts || typeof patchEfforts !== "object" || Array.isArray(patchEfforts)) {
      errors.push({ code: "invalid-section", name: "efforts" });
    } else {
      for (const [level, effort] of Object.entries(patchEfforts)) {
        if (!knownLevels.has(level)) {
          errors.push({ code: "dangling-level-reference", name: level });
          continue;
        }
        // "" clears the entry (model default); anything else must be a safe token.
        if (effort === "" || effort === null || effort === undefined) continue;
        if (!validEffort(effort)) errors.push({ code: "invalid-effort", name: level, target: String(effort) });
      }
    }
  }

  if (replacesCustom) {
    const survivingRoles = replacesRoles
      ? (patchRoles && typeof patchRoles === "object" && !Array.isArray(patchRoles) ? patchRoles : {})
      : baseRoles;
    for (const [roleName, target] of Object.entries(survivingRoles)) {
      if (typeof target !== "string") continue;
      if (baseCustom[target] !== undefined && !nextCustomNames.has(target)) {
        errors.push({ code: "level-in-use", name: target, referencedBy: roleName });
      }
    }
    const survivingEfforts = replacesEfforts
      ? (patchEfforts && typeof patchEfforts === "object" && !Array.isArray(patchEfforts) ? patchEfforts : {})
      : baseEfforts;
    for (const level of Object.keys(survivingEfforts)) {
      if (baseCustom[level] !== undefined && !nextCustomNames.has(level)) {
        errors.push({ code: "level-in-use", name: level, referencedBy: "efforts" });
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

/** Markdown table appended to the skill body, generated from the live config. */
export function buildSkillTable(config) {
  if (!config.enabled) {
    return "El routing per nivell està **desactivat** en aquest perfil. Delega sense aquesta taula i tria el model a mà.";
  }
  if (!config.injectTable) {
    return "La taula generada està desactivada. Consulta `/dsh-subagent-routing` per veure la taula vigent.";
  }
  const lines = ["| Tipus de tasca | Nivell | Effort | Ruta a passar al subagent |", "|---|---|---|---|"];
  for (const row of routingTable(config)) {
    lines.push(`| ${KIND_LABEL[row.kind] || row.kind} | ${row.level} | ${row.effort || "—"} | \`${row.route}\` |`);
  }
  lines.push("");
  lines.push("Nivells configurats: " + LEVELS.map((level) => `${level} = \`${config.levels[level]}\``).join(" · "));
  const customNames = Object.keys(config.customLevels || {});
  if (customNames.length) {
    lines.push("Nivells personalitzats: " + customNames.map((name) => `${name} = \`${config.customLevels[name]}\``).join(" · "));
  }
  const roleNames = Object.keys(config.roles || {});
  if (roleNames.length) {
    lines.push("Rols: " + roleNames.map((name) => `${name} → ${config.roles[name]}`).join(" · "));
  }
  return lines.join("\n");
}

/**
 * Check the three level routes against the provider catalog the runtime holds.
 * `catalog.providers` is `[{ provider, models: [{ id, name }] }]`.
 */
export function verifyRoutes(config, catalog = {}) {
  const byProvider = new Map();
  for (const entry of catalog.providers || []) {
    if (!entry || typeof entry.provider !== "string") continue;
    byProvider.set(entry.provider, entry);
  }
  const results = routesOf(config).map(({ level, provider, model, route }) => {
    const entry = byProvider.get(provider);
    if (!entry) return { level, route, ok: false, reason: "unknown-provider" };
    if (entry.registered === false) return { level, route, ok: false, reason: "not-registered" };
    if (entry.catalogStatus === "unavailable") return { level, route, ok: false, reason: "catalog-unavailable" };
    if (!(entry.models || []).some((candidate) => candidate?.id === model)) return { level, route, ok: false, reason: "unknown-model" };
    return { level, route, ok: true, reason: "ok" };
  });
  return { ok: results.every((row) => row.ok), results };
}

/** Allowed subagent routes from a `subagent-model-selection` value, or null. */
export function allowedRoutes(gate) {
  if (!gate || gate.enabled !== true || !Array.isArray(gate.allowedModels)) return null;
  const out = [];
  for (const entry of gate.allowedModels) {
    const route = formatRoute(entry);
    if (route && !out.includes(route)) out.push(route);
  }
  return out;
}
