/**
 * Pure routing logic: no services, no filesystem, no clock. Everything the host,
 * the command, the tool, the skill text and the configuration page agree on is
 * decided here, so the smoke test can pin it without a running Harness.
 */

/** Routing levels, in escalation order. */
export const LEVELS = ["flash", "strong", "premium"];

/** Task kinds the routing table answers for. */
export const KINDS = ["explore", "implement", "test", "refactor", "debug", "plan", "review", "migrate"];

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
  return {
    enabled: source.enabled !== false,
    injectTable: source.injectTable !== false,
    manageGate: source.manageGate === true,
    levels,
    presets,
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
  });
}

/** The three level routes, de-duplicated, in escalation order. */
export function routesOf(config) {
  const out = [];
  const seen = new Set();
  for (const level of LEVELS) {
    const parsed = parseRoute(config.levels[level]);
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
  return { kind, level, ...parsed };
}

/** Every preset with its resolved route; null entries are dropped. */
export function routingTable(config) {
  return KINDS.map((kind) => resolvePreset(config, kind)).filter(Boolean);
}

/** Markdown table appended to the skill body, generated from the live config. */
export function buildSkillTable(config) {
  if (!config.enabled) {
    return "El routing per nivell està **desactivat** en aquest perfil. Delega sense aquesta taula i tria el model a mà.";
  }
  if (!config.injectTable) {
    return "La taula generada està desactivada. Consulta `/dsh-subagent-routing` per veure la taula vigent.";
  }
  const lines = ["| Tipus de tasca | Nivell | Ruta a passar al subagent |", "|---|---|---|"];
  for (const row of routingTable(config)) {
    lines.push(`| ${KIND_LABEL[row.kind] || row.kind} | ${row.level} | \`${row.route}\` |`);
  }
  lines.push("");
  lines.push("Nivells configurats: " + LEVELS.map((level) => `${level} = \`${config.levels[level]}\``).join(" · "));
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
    byProvider.set(entry.provider, new Set((entry.models || []).map((model) => model && model.id)));
  }
  const results = routesOf(config).map(({ level, provider, model, route }) => {
    const models = byProvider.get(provider);
    if (!models) return { level, route, ok: false, reason: "unknown-provider" };
    if (!models.has(model)) return { level, route, ok: false, reason: "unknown-model" };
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
