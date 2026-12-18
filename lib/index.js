/**
 * Host half of dsh-subagent-routing.
 *
 * Three surfaces, one source of truth (lib/config.js + lib/store.js):
 *   - the `dsh-subagent-driven` skill, with its routing table generated live;
 *   - `/dsh-subagent-routing` for status, presets, verification and set/reset;
 *   - a small JSON API the configuration page and the tools use;
 *   - the `subagent_route` and `subagent_team_plan` tools.
 *
 * The subagent gate (`subagent-model-selection`) is read through the settings
 * service and written only through the config editor, because that row belongs
 * to another plugin; when either is missing the plugin reports it instead of
 * hand-editing profile files.
 */
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  KINDS,
  LEVELS,
  allowedRoutes,
  effortOf,
  mergeOverrides,
  normalizeConfig,
  parseRoute,
  resolvePreset,
  resolveRole,
  roleImportPlan,
  routingTable,
  routesOf,
  validName,
  validatePatch,
  verifyRoutes,
} from "./config.js";
import { gateDiagnostics, readGate, readGateWithSource, service, writeGate } from "./gate.js";
import { createSkillProvider, SKILL_NAME } from "./skill.js";
import { clearOverrides, readOverrides, writeOverrides } from "./store.js";
import { readTeamRoles, writeTeamRoutes } from "./teams.js";
import { QUALITY_KINDS, buildTeamPlan, routeMembers } from "./team.js";

const require = createRequire(import.meta.url);

export const name = "subagent-routing";
export const inject = ["skills", "commands", "webServer"];

/** Where the configuration page and the tests read the plugin's state. */
export const ROUTES = {
  config: "/api/subagent-routing/config",
  catalog: "/api/subagent-routing/catalog",
  teams: "/api/subagent-routing/teams",
};

/** Where the gate was read from, for the command and the page. */
const GATE_SOURCE_LABEL = {
  settings: "registre de settings del perfil",
  service: "servei viu subagentModelSelection",
  row: "fila composta del perfil",
  loader: "arbre del loader",
};

/** Where the Agent Teams row was read from, for the command output. */
const TEAMS_SOURCE_LABEL = {
  settings: "registre de settings del perfil",
  config: "fila editable del perfil",
  loader: "arbre del loader",
};

/**
 * Schemastery module used by this DSH runtime. A `link:` install resolves the
 * plugin through its real path outside the profile, so the profile's hoisted
 * dependencies are not reachable from `import.meta.url`; fall back to the
 * profile and to the DSH installation, which always carry schemastery.
 */
function loadSchemastery() {
  const bases = [import.meta.url];
  for (const key of ["DSH_PROFILE_DIR", "DSH_INSTALL_DIR"]) {
    const dir = process.env[key];
    if (dir) bases.push(pathToFileURL(join(dir, "package.json")).href);
  }
  if (process.resourcesPath) {
    // Electron install: <resources>/app.asar/dsh/node_modules holds the
    // bundled packages even when no environment variable names them.
    bases.push(pathToFileURL(join(process.resourcesPath, "app.asar", "dsh", "package.json")).href);
  }
  for (const base of bases) {
    try {
      const mod = createRequire(base)("@deepseek-ai/schemastery");
      const Schema = mod?.default ?? mod;
      if (typeof Schema?.object === "function") return Schema;
    } catch {
      // Next base
    }
  }
  return null;
}

function loadSchema() {
  const Schema = loadSchemastery();
  if (!Schema) return undefined;
  const level = () => Schema.string().description("Provider route as provider/model");
  return Schema.object({
    enabled: Schema.boolean().default(true).description("Serve the routing table to the skill, the command and the tool"),
    injectTable: Schema.boolean().default(true).description("Generate the routing table inside the skill body from this configuration"),
    manageGate: Schema.boolean().default(false).description("Allow the configuration page to write the subagent model-selection gate; off keeps that row read-only"),
    potetoMode: Schema.boolean().default(false).description("Also serve the dsh-poteto-mode skill: plan on the strong tier, implement on flash, verify the real artifact, review on premium"),
    manageTeams: Schema.boolean().default(false).description("Allow the command and the page to write member routes into the agent-teams row"),
    language: Schema.string().description("Interface language of this page: auto (follow DSH), ca or en"),
    levels: Schema.object({ flash: level(), strong: level(), premium: level() }),
    presets: Schema.object({
      explore: level(),
      implement: level(),
      test: level(),
      refactor: level(),
      debug: level(),
      plan: level(),
      review: level(),
      migrate: level(),
    }),
    customLevels: Schema.object({}).description("Additional named levels: name -> provider/model"),
    roles: Schema.object({}).description("Named roles: role name -> level name"),
    efforts: Schema.object({}).description("Reasoning effort per level: level name -> effort id (empty = model default)"),
  });
}

/**
 * Resolve DSH's tool authoring helper from the running installation. The
 * plugin keeps no runtime dependency on `@deepseek-ai/dsh-tools`; like
 * Schemastery above, the host package is borrowed from the profile or the
 * installation. When it cannot be resolved (plain Node for the smoke suites,
 * or a runtime lookup miss), the local fallback compiles the same subset of
 * the 0.3.0-rc.4 value-schema DSL these tools use; it is not a second tool
 * contract.
 */
function loadDefineTool() {
  const bases = [import.meta.url];
  for (const key of ["DSH_PROFILE_DIR", "DSH_INSTALL_DIR"]) {
    const dir = process.env[key];
    if (dir) bases.push(pathToFileURL(join(dir, "package.json")).href);
  }
  if (process.resourcesPath) {
    bases.push(pathToFileURL(join(process.resourcesPath, "app.asar", "dsh", "package.json")).href);
  }
  for (const base of bases) {
    try {
      const mod = createRequire(base)("@deepseek-ai/dsh-tools");
      if (typeof mod?.defineTool === "function") return mod.defineTool;
    } catch {
      // Next base
    }
  }
  return localDefineTool;
}

const SCHEMA_ANNOTATIONS = ["description", "title", "default", "examples"];

function annotationsOf(spec) {
  const out = {};
  for (const key of SCHEMA_ANNOTATIONS) {
    if (Object.hasOwn(spec, key)) out[key] = spec[key];
  }
  return out;
}

/** Compile one ValueSchemaSpec node to the enforced JSON Schema subset. */
function compileValueSchema(spec) {
  const annotations = annotationsOf(spec);
  if (Array.isArray(spec.oneOf)) return { oneOf: spec.oneOf.map(compileValueSchema), ...annotations };
  if (spec.type === "json") return { ...annotations };
  if (spec.type === "object") {
    const node = { type: "object", additionalProperties: spec.additionalProperties === true, ...annotations };
    if (spec.properties) {
      node.properties = {};
      const required = [];
      for (const [key, property] of Object.entries(spec.properties)) {
        node.properties[key] = compileValueSchema(property);
        if (property.required === true) required.push(key);
      }
      if (required.length) node.required = required;
    }
    return node;
  }
  if (spec.type === "array") {
    return { type: "array", ...(spec.items ? { items: compileValueSchema(spec.items) } : {}), ...annotations };
  }
  return {
    type: spec.type,
    ...(Object.hasOwn(spec, "enum") ? { enum: [...spec.enum] } : {}),
    ...(Object.hasOwn(spec, "const") ? { const: spec.const } : {}),
    ...annotations,
  };
}

/** Compile an implicit parameter map (an open object root, required per property). */
function compileParameterSchema(spec) {
  const properties = {};
  const required = [];
  for (const [key, property] of Object.entries(spec)) {
    properties[key] = compileValueSchema(property);
    if (property.required === true) required.push(key);
  }
  return { type: "object", properties, ...(required.length ? { required } : {}) };
}

function schemaTypeOf(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  return typeof value;
}

/** Enough of the host validator for the fallback to reject malformed calls. */
function validateValue(schema, value, path, violations) {
  if (Array.isArray(schema.oneOf)) {
    const matches = schema.oneOf.filter((branch) => validateValue(branch, value, path, []).length === 0).length;
    if (matches !== 1) violations.push(`${path} must match exactly one schema`);
    return violations;
  }
  if (schema.type === undefined) return violations;
  const label = path || "value";
  if (schema.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      violations.push(`${label} must be an object`);
      return violations;
    }
    for (const key of schema.required || []) {
      if (!Object.hasOwn(value, key)) violations.push(`${label}.${key} is required`);
    }
    for (const [key, child] of Object.entries(schema.properties || {})) {
      if (Object.hasOwn(value, key)) validateValue(child, value[key], `${label}.${key}`, violations);
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!Object.hasOwn(schema.properties || {}, key)) violations.push(`${label}.${key} is not allowed`);
      }
    }
    return violations;
  }
  if (schema.type === "array") {
    if (!Array.isArray(value)) {
      violations.push(`${label} must be an array`);
      return violations;
    }
    if (schema.items) value.forEach((entry, index) => validateValue(schema.items, entry, `${label}[${index}]`, violations));
    return violations;
  }
  const actual = schemaTypeOf(value);
  const matches = schema.type === "number" ? (actual === "number" || actual === "integer") : actual === schema.type;
  if (!matches) {
    violations.push(`${label} must be ${schema.type === "integer" ? "an integer" : schema.type === "object" || schema.type === "array" ? "an " + schema.type : "a " + schema.type}`);
    return violations;
  }
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) violations.push(`${label} must be one of ${schema.enum.join(", ")}`);
  if (Object.hasOwn(schema, "const") && value !== schema.const) violations.push(`${label} must be ${String(schema.const)}`);
  return violations;
}

function localDefineTool(options) {
  const parameters = compileParameterSchema(options.parameters);
  const outputSchema = compileValueSchema(options.output.schema);
  return {
    name: options.name,
    description: options.description,
    parameters,
    output: {
      schema: outputSchema,
      render: options.output.render,
      ...(options.output.presentationMeta ? { presentationMeta: options.output.presentationMeta } : {}),
    },
    async execute(args, exec) {
      const violations = validateValue(parameters, args, "", []);
      if (violations.length) {
        const error = new Error(`invalid arguments: ${violations.join("; ")}`);
        error.code = "INVALID_ARGS";
        throw error;
      }
      const value = await options.execute(args, exec);
      const invalid = validateValue(outputSchema, value, "", []);
      if (invalid.length) {
        const error = new Error(`tool "${options.name}" returned invalid output: ${invalid.join("; ")}`);
        error.code = "INVALID_TOOL_OUTPUT";
        throw error;
      }
      return value;
    },
  };
}

/**
 * DSH's settings service probes `"toJSON" in Config`, so this export must be a
 * Schemastery schema or `undefined` — never `null`, which throws inside
 * settings/describe and aborts the Desktop welcome at startup.
 */
export const Config = loadSchema();

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8").trim();
  return text ? JSON.parse(text) : {};
}

/**
 * Enumerate registered adapters, plus dormant configurable provider metadata.
 * `wanted` are the routes the configuration actually uses: listModels() advertises
 * identity only (provider, id, name, description, inputModalities, badge), so a
 * model's reasoning metadata has to be resolved through the exact-model query —
 * and only a route in use is worth that adapter call.
 */
async function readCatalog(ctx, wanted = []) {
  const llm = service(ctx, "llm");
  if (!llm) return { providers: [], reason: "no-llm-service" };
  const wantedModels = new Map();
  for (const row of wanted) {
    if (!row || typeof row.provider !== "string" || typeof row.model !== "string") continue;
    if (!wantedModels.has(row.provider)) wantedModels.set(row.provider, new Set());
    wantedModels.get(row.provider).add(row.model);
  }
  const providers = new Map();
  const errors = [];
  try {
    for (const entry of llm.listConfigurableProviders?.() || []) {
      providers.set(entry.provider, { provider: entry.provider, displayName: entry.displayName || entry.provider, registered: null });
    }
  } catch {
    errors.push("provider-directory-unavailable");
  }
  try {
    const registered = llm.listProviders();
    if (!Array.isArray(registered)) throw new TypeError("Registered provider discovery is unavailable");
    for (const entry of registered) {
      providers.set(entry.id, { provider: entry.id, displayName: entry.name || entry.id, registered: true });
    }
    for (const entry of providers.values()) {
      if (entry.registered === null) entry.registered = false;
    }
  } catch {
    errors.push("registered-providers-unavailable");
  }
  for (const entry of providers.values()) {
    entry.models = [];
    entry.catalogStatus = entry.registered === false ? "not-registered" : "unavailable";
    if (entry.registered !== true) continue;
    try {
      // Advertised efforts travel with the model so the page can offer them and
      // the menu can show what a level resolves to. Three sources, most exact
      // first: reasoning metadata embedded on the listed model, the model's own
      // top-level fields (older adapters), and the exact-model registry query
      // (resolveModelInfo) for a route the configuration uses.
      const wantedHere = wantedModels.get(entry.provider) || new Set();
      entry.models = await Promise.all((await llm.listModels(entry.provider)).map(async (model) => {
        const embedded = model && typeof model.reasoning === "object" && model.reasoning !== null ? model.reasoning : model;
        let efforts = Array.isArray(embedded?.efforts) ? embedded.efforts : [];
        let defaultEffort = typeof embedded?.defaultEffort === "string" ? embedded.defaultEffort : null;
        if (efforts.length === 0 && wantedHere.has(model.id) && typeof llm.resolveModelInfo === "function") {
          try {
            const info = await llm.resolveModelInfo(entry.provider, model.id);
            const reasoning = info && typeof info.reasoning === "object" && info.reasoning !== null ? info.reasoning : {};
            if (Array.isArray(reasoning.efforts)) efforts = reasoning.efforts;
            if (typeof reasoning.defaultEffort === "string") defaultEffort = reasoning.defaultEffort;
          } catch {
            // An unresolvable exact model keeps the model-default option.
          }
        }
        return {
          id: model.id,
          name: model.name,
          efforts: efforts
            .filter((effort) => effort && typeof effort.id === "string")
            .map((effort) => ({ id: effort.id, name: typeof effort.name === "string" ? effort.name : effort.id })),
          defaultEffort,
        };
      }));
      entry.catalogStatus = "available";
    } catch {
      // A failed adapter must not hide other providers or masquerade as an empty catalog.
    }
  }
  return { providers: [...providers.values()], errors };
}

function gateSummary(gate) {
  if (gate === null) return "no llegible en aquest perfil";
  if (gate.enabled !== true) return "desactivat (només la ruta del pare)";
  const allowed = allowedRoutes(gate) || [];
  return `activat · ${allowed.length} ruta(es): ${allowed.join(", ") || "cap"}`;
}

/** One status block shared by the command and the page. */
function statusText(getConfig, gate) {
  const config = getConfig();
  const lines = [`Routing: ${config.enabled ? "actiu" : "desactivat"}`];
  for (const level of LEVELS) {
    const effort = effortOf(config, level);
    lines.push(`  ${level.padEnd(8)} ${config.levels[level]}${effort ? `  effort=${effort}` : ""}`);
  }
  for (const name of Object.keys(config.customLevels || {})) lines.push(`  ${name.padEnd(8)} ${config.customLevels[name]} (personalitzat)`);
  lines.push(`Gate de subagents: ${gateSummary(gate)}`);
  lines.push(`Presets: ${routingTable(config).map((row) => `${row.kind}=${row.level}`).join(" ")}`);
  const roleNames = Object.keys(config.roles || {});
  if (roleNames.length) lines.push(`Rols: ${roleNames.map((name) => `${name}=${config.roles[name]}`).join(" ")}`);
  return lines.join("\n");
}

function helpText() {
  return [
    "/dsh-subagent-routing — estat del routing de subagents",
    "  (sense arguments)  estat actual",
    "  presets            taula tasca → nivell → ruta",
    "  verify             comprova les rutes fixes i personalitzades contra el catàleg viu",
    "  set <nivell> <ruta>  fixa flash|strong|premium a provider/model",
    "  role <nom> <nivell>  fixa un rol a un nivell existent",
    "  roles              rols configurats i rols que declara Agent Teams (només lectura)",
    "  team [<perfil>]    rutes dels membres d'un equip d'Agent Teams (o els perfils llegibles)",
    "  team apply <perfil>  escriu les rutes a la fila agent-teams (cal manageTeams)",
    "  import             importa tots els rols descoberts amb el nivell suggerit",
    "  import <rol> <nivell>  importa un sol rol (descobert o un nom vàlid) amb aquest nivell",
    "  gate               estat del gate de subagents i com canviar-lo",
    "  reset              descarta les meves sobreescriptures",
  ].join("\n");
}

/** The error shape the `role` verb reports, shared so both verbs answer alike. */
function roleErrorText(verdict) {
  return "Rol no vàlid: " + verdict.errors.map((error) => error.code + (error.name ? ":" + error.name : "")).join(", ");
}

/** The skip reason that dominates a discovery: [reason, count], or null. */
function mainSkipReason(skipped) {
  const counts = new Map();
  for (const row of Array.isArray(skipped) ? skipped : []) {
    const reason = row && typeof row.reason === "string" && row.reason ? row.reason : "unknown";
    counts.set(reason, (counts.get(reason) || 0) + 1);
  }
  const ordered = [...counts.entries()].sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return ordered[0] || null;
}

/** Read-only listing: configured roles, then what Agent Teams declares. */
function rolesText(getConfig, ctx) {
  const config = getConfig();
  const configured = Object.keys(config.roles || {});
  const discovered = readTeamRoles(ctx);
  const plan = roleImportPlan(config, discovered.roles);
  const lines = [
    "Rols configurats: " + (configured.length ? configured.map((role) => `${role}=${config.roles[role]}`).join(" ") : "cap"),
  ];
  if (!discovered.source) {
    lines.push("Agent Teams: cap fila `agent-teams` llegible en aquest perfil; no s'hi ha descobert cap rol.");
    return lines.join("\n");
  }
  const profiles = discovered.profiles.map((profile) => `${profile.name} (${profile.members.length})`).join(", ");
  lines.push(`Agent Teams: ${plan.length} rol(s) descobert(s) · perfils: ${profiles || "cap"} · llegit de ${TEAMS_SOURCE_LABEL[discovered.source] ?? discovered.source}`);
  for (const row of plan) {
    const state = row.configured ? `configurat → ${row.configured}` : `nou → suggerit ${row.suggested}`;
    const sources = row.sources.map((source) => `${source.profile}:${source.role}`).join(", ");
    lines.push(`  ${row.name.padEnd(20)} ${state}${sources ? "  [" + sources + "]" : ""}`);
  }
  if (discovered.skipped.length) {
    lines.push("Descartats: " + discovered.skipped.map((row) => `${row.profile}/${row.role || "(sense rol)"} (${row.reason})`).join(", "));
  }
  return lines.join("\n");
}

async function runCommand(ctx, invocation, getConfig) {
  const raw = String(invocation?.rawInput ?? "").trim();
  const [verb = "", ...rest] = raw.split(/\s+/).filter(Boolean);
  const word = verb.toLowerCase();

  if (word === "" || word === "status") return { kind: "success", text: statusText(getConfig, readGate(ctx)) };
  if (word === "help" || word === "-h" || word === "--help") return { kind: "success", text: helpText() };
  if (word === "reset") {
    clearOverrides();
    return { kind: "success", text: "Sobreescriptures descartades.\n" + statusText(getConfig, readGate(ctx)) };
  }
  if (word === "presets") {
    const config = getConfig();
    const rows = routingTable(config).map((row) => `  ${row.kind.padEnd(10)} ${row.level.padEnd(8)} ${row.route}`);
    return { kind: "success", text: ["Tasca        Nivell   Ruta", ...rows].join("\n") };
  }
  if (word === "gate") {
    const view = readGateWithSource(ctx);
    const gate = view.gate;
    const config = getConfig();
    const wanted = routesOf(config).map((row) => `${row.provider}/${row.model}`);
    return {
      kind: "success",
      text: [
        `Gate de subagents: ${gateSummary(gate)}`,
        `Llegit de: ${view.source ? GATE_SOURCE_LABEL[view.source] ?? view.source : "cap superfície"}`,
        `Rutes que vol aquesta taula: ${wanted.join(", ")}`,
        "Canvia'l a Settings → Plugins → Plugin configuration → Subagent, o activa «manageGate» i fes-ho des de la pàgina d'aquest plugin.",
        "Els canvis de gate apliquen a sessions noves.",
      ].join("\n"),
    };
  }
  if (word === "verify") {
    const config = getConfig();
    const catalog = await readCatalog(ctx);
    const verdict = verifyRoutes(config, catalog);
    const lines = verdict.results.map((row) => {
      const detail = {
        ok: "anunciat al catàleg (no acredita autorització)",
        "unknown-provider": "proveïdor no trobat; no verificable",
        "not-registered": "proveïdor no registrat; no verificable",
        "catalog-unavailable": "catàleg no disponible; no verificable",
        "unknown-model": "model no anunciat al catàleg; pot admetre lookup exacte",
      }[row.reason] || "resultat desconegut; no verificable";
      const marker = row.ok ? "✓" : row.reason === "unknown-model" ? "✗" : "?";
      return `  ${marker} ${row.level.padEnd(8)} ${row.route} — ${detail}`;
    });
    return {
      kind: verdict.ok ? "success" : "error",
      text: [verdict.ok ? "Totes les rutes són anunciades al catàleg." : "No s’han pogut confirmar totes les rutes al catàleg:", ...lines].join("\n"),
    };
  }
  if (word === "set") {
    const level = String(rest[0] || "").toLowerCase();
    const route = rest.slice(1).join(" ").trim();
    if (!LEVELS.includes(level)) return { kind: "error", text: `Nivell desconegut: ${level || "(buit)"}. Vàlids: ${LEVELS.join(", ")}.` };
    const parsed = parseRoute(route);
    if (!parsed) return { kind: "error", text: "La ruta ha de ser provider/model, sense espais." };
    writeOverrides({ levels: { [level]: parsed.route } });
    return { kind: "success", text: `${level} → ${parsed.route}\n${statusText(getConfig, readGate(ctx))}` };
  }
  if (word === "role") {
    const role = String(rest[0] || "");
    const level = String(rest[1] || "");
    if (!role || !level || rest.length !== 2) return { kind: "error", text: "Ús: role <nom> <nivell>" };
    const config = getConfig();
    const roles = { ...(config.roles || {}), [role]: level };
    const verdict = validatePatch({ roles }, config);
    if (!verdict.ok) return { kind: "error", text: roleErrorText(verdict) };
    writeOverrides({ roles });
    return { kind: "success", text: role + " → " + level + "\n" + statusText(getConfig, readGate(ctx)) };
  }
  if (word === "roles") return { kind: "success", text: rolesText(getConfig, ctx) };
  if (word === "import") {
    const config = getConfig();
    const roles = { ...(config.roles || {}) };
    if (rest.length === 0) {
      const discovered = readTeamRoles(ctx);
      if (!discovered.source) {
        return { kind: "error", text: "Agent Teams: cap fila `agent-teams` llegible en aquest perfil; no hi ha cap rol per importar." };
      }
      const plan = roleImportPlan(config, discovered.roles);
      const added = plan.filter((row) => row.source === "new");
      if (added.length === 0) {
        // Three different empties: every role already has a level, the row
        // declares nothing, or it declares roles this plugin must discard.
        let text = `Cap rol per importar: els ${plan.length} rol(s) descobert(s) ja tenen nivell.`;
        if (plan.length === 0) {
          const discarded = discovered.skipped.length;
          const top = mainSkipReason(discovered.skipped);
          text = discarded > 0 && top
            ? `Cap rol per importar: els ${discarded} rol(s) que declara Agent Teams s'han descartat (motiu principal: ${top[0]}, ${top[1]}).`
            : "Cap rol per importar: Agent Teams no declara cap rol en aquest perfil.";
        }
        return { kind: "success", text };
      }
      for (const row of added) roles[row.name] = row.suggested;
      const verdict = validatePatch({ roles }, config);
      if (!verdict.ok) return { kind: "error", text: roleErrorText(verdict) };
      writeOverrides({ roles });
      const written = added.map((row) => `  ${row.name} → ${row.suggested}`);
      return {
        kind: "success",
        text: ["Importats:", ...written].join("\n") + "\n" + statusText(getConfig, readGate(ctx)),
      };
    }
    const role = String(rest[0] || "");
    const level = String(rest[1] || "");
    if (!role || !level || rest.length !== 2) {
      return { kind: "error", text: "Ús: import (tots els rols descoberts) o import <rol> <nivell>" };
    }
    const discovered = readTeamRoles(ctx);
    const known = roleImportPlan(config, discovered.roles).some((row) => row.name === role);
    if (!known && !validName(role)) {
      return { kind: "error", text: `Rol desconegut: ${role}. No el declara Agent Teams i no és un nom vàlid del plugin.` };
    }
    roles[role] = level;
    const verdict = validatePatch({ roles }, config);
    if (!verdict.ok) return { kind: "error", text: roleErrorText(verdict) };
    writeOverrides({ roles });
    return { kind: "success", text: role + " → " + level + "\n" + statusText(getConfig, readGate(ctx)) };
  }
  if (word === "team") {
    const config = getConfig();
    const discovered = readTeamRoles(ctx);
    if (!discovered.source) {
      return { kind: "error", text: "Agent Teams: cap fila agent-teams llegible en aquest perfil." };
    }
    if (rest[0] === "apply") {
      const target = String(rest[1] || "");
      if (!target) return { kind: "error", text: "Ús: team apply <perfil>" };
      if (!config.manageTeams) return { kind: "error", text: "Activa «Gestiona els equips» abans d'escriure la fila agent-teams." };
      const profile = discovered.profiles.find((entry) => entry.name === target);
      if (!profile) return { kind: "error", text: "Perfil desconegut: " + target };
      const routed = routeMembers(config, profile.members);
      const write = await writeTeamRoutes(ctx, target, routed.members);
      if (!write.ok) return { kind: "error", text: write.message };
      return { kind: "success", text: "Rutes escrites a " + target + " (" + write.written + " membre(s)). Agent Teams les aplica quan remunta." };
    }
    const wanted = String(rest[0] || "");
    if (!wanted) {
      const lines = ["Perfils d'Agent Teams llegibles:"];
      for (const profile of discovered.profiles) {
        const routed = routeMembers(config, profile.members);
        const inherited = routed.members.filter((member) => member.source === "inherited").length;
        lines.push("  " + profile.name.padEnd(20) + routed.members.length + " membre(s)" + (inherited ? " · " + inherited + " sense ruta" : ""));
      }
      if (discovered.profiles.length === 0) lines.push("  (cap perfil)");
      lines.push("", "Detall: /dsh-subagent-routing team <perfil>");
      return { kind: "success", text: lines.join("\n") };
    }
    const profile = discovered.profiles.find((entry) => entry.name === wanted);
    if (!profile) return { kind: "error", text: "Perfil desconegut: " + wanted };
    const routed = routeMembers(config, profile.members);
    const lines = ["Equip " + wanted + " · " + routed.members.length + " membre(s)"];
    for (const member of routed.members) {
      const route = member.route || "(hereta el pare)";
      const effort = member.reasoning_effort ? " effort=" + member.reasoning_effort : "";
      lines.push("  " + member.name.padEnd(20) + " " + (member.role || "—").padEnd(18) + " " + String(member.level || "—").padEnd(8) + " " + route + effort + "  [" + member.source + "]");
    }
    if (routed.warnings.length) lines.push("", "Avisos: " + routed.warnings.map((warning) => warning.member + ": " + warning.detail).join("; "));
    lines.push("", "Pla complet: eina subagent_team_plan { team, profile }");
    return { kind: "success", text: lines.join("\n") };
  }
  return { kind: "error", text: `Ordre desconeguda: ${verb}\n\n${helpText()}` };
}

/**
 * Model-facing tool: the routing decision, with a permission verdict attached.
 * Returns DSH 0.3.0-rc.4 `defineTool` options (ValueSchemaSpec maps), not a
 * finished ToolDefinition: the host compiles the schemas and validates calls.
 */
export function toolDefinition(getConfig) {
  return {
    name: "subagent_route",
    description:
      "Configured model route for one kind of task OR one named role. Provide exactly one of kind or role. Permission is unknown: profile settings do not prove the calling session authorization. Check list_subagent_models before explicit delegation; it lists authorized routes, not the full provider catalog. Pass provider/model AND the returned reasoning_effort (when not null) to subagent, subagent_fork or every AgentTeams member only when authorized; otherwise inherit the parent route.",
    parameters: {
      kind: { type: "string", enum: KINDS, description: "Kind of work being delegated." },
      role: { type: "string", description: "Named role to resolve to a level (role-only lookup)." },
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          kind: { type: "string" },
          role: { type: "string" },
          level: { type: "string", required: true },
          provider: { type: "string", required: true },
          model: { type: "string", required: true },
          route: { type: "string", required: true },
          reasoning_effort: { oneOf: [{ type: "string" }, { type: "null" }], required: true },
          permitted: { type: "string", enum: ["yes", "no", "unknown"], required: true },
        },
      },
      render: (_args, value) => [{ type: "text", text: JSON.stringify(value) }],
    },
    async execute(args = {}) {
      const config = getConfig();
      if (!config.enabled) throw new Error("subagent routing is disabled in this profile");
      const hasKind = args.kind !== undefined && args.kind !== null && String(args.kind) !== "";
      const hasRole = args.role !== undefined && args.role !== null && String(args.role) !== "";
      if (hasKind && hasRole) throw new Error("provide exactly one of kind or role");
      if (!hasKind && !hasRole) throw new Error("provide one of kind or role");
      // Profile settings cannot prove the calling session's authorization.
      const permitted = "unknown";
      if (hasRole) {
        const role = String(args.role);
        const row = resolveRole(config, role);
        if (!row) throw new Error("no route configured for role " + role);
        return {
          role, level: row.level, provider: row.provider, model: row.model, route: row.route,
          reasoning_effort: row.effort ?? null, permitted,
        };
      }
      const kind = String(args.kind);
      if (!KINDS.includes(kind)) throw new Error("kind must be one of: " + KINDS.join(", "));
      const row = resolvePreset(config, kind);
      if (!row) throw new Error("no route configured for kind " + kind);
      return {
        kind, level: row.level, provider: row.provider, model: row.model, route: row.route,
        reasoning_effort: row.effort ?? null, permitted,
      };
    },
  };
}

/**
 * Model-facing tool: compile one Agent Teams plan with routed members.
 * Returns DSH 0.3.0-rc.4 `defineTool` options (ValueSchemaSpec maps).
 */
export function teamPlanToolDefinition(getConfig, getTeams) {
  return {
    name: "subagent_team_plan",
    description:
      "Compile an Agent Teams plan from the routing table: every member routed by role or kind with provider/model/reasoning_effort, an ordinary-work DAG for agent_teams_create({ approval: \"required\", plan }), and the quality-gate tasks for agent_teams_create_task. Pass team plus members or a readable agent-teams profile; tasks are optional. Validates the quality contracts and the dependency graph, and never approves the plan.",
    parameters: {
      team: { type: "string", required: true, description: "Team name (stable id)." },
      description: { type: "string", description: "Team purpose." },
      profile: { type: "string", description: "A readable agent-teams profile whose members supply the roster." },
      members: {
        type: "array",
        description: "Roster; each member is routed by role, then kind, else by its declared or suggested route.",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            name: { type: "string", required: true },
            role: { type: "string" },
            kind: { type: "string", enum: KINDS },
            tool_policy: { type: "string" },
          },
        },
      },
      tasks: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            id: { type: "string" },
            subject: { type: "string", required: true },
            description: { type: "string" },
            kind: { type: "string", enum: ["work", ...QUALITY_KINDS] },
            assignee: { type: "string" },
            dependencies: { type: "array", items: { type: "string" } },
            objective: { type: "string" },
            acceptance: { type: "array", items: { type: "string" } },
            verify: { type: "array", items: { type: "string" } },
            inScope: { type: "array", items: { type: "string" } },
            outOfScope: { type: "array", items: { type: "string" } },
            reviewed: { type: "string" },
            source: { type: "string" },
          },
        },
      },
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          ok: { type: "boolean", required: true },
          plan: { type: "object", additionalProperties: true, required: true },
        },
      },
      render: (_args, value) => [{ type: "text", text: JSON.stringify(value.plan) }],
    },
    execute(args = {}) {
      const config = getConfig();
      if (!config.enabled) throw new Error("subagent routing is disabled in this profile");
      const built = buildTeamPlan(config, args, getTeams());
      if (!built.ok) {
        throw new Error("pla invalid: " + built.errors.map((error) => error.code + (error.detail ? ":" + error.detail : "")).join(", "));
      }
      return { ok: true, plan: built.plan };
    },
  };
}

/** The routed rosters the page and the team tool read, computed once per read. */
function teamPlansOf(config, discovered) {
  return discovered.profiles.map((profile) => {
    const routed = routeMembers(config, profile.members);
    return {
      profile: profile.name,
      members: routed.members.map((member) => ({
        name: member.name,
        role: member.role,
        level: member.level,
        route: member.route,
        reasoning_effort: member.reasoning_effort,
        source: member.source,
      })),
      warnings: routed.warnings,
    };
  });
}

export function apply(ctx, config = {}) {
  const declared = normalizeConfig(config);
  const getConfig = () => mergeOverrides(declared, readOverrides());

  // Skill: registered like a shipped provider, rendered from the live config.
  let rank = 600;
  try {
    const mod = require("@deepseek-ai/dsh-skill");
    if (typeof mod?.BUNDLED_SKILL_RANK === "number") rank = mod.BUNDLED_SKILL_RANK;
  } catch {
    // The numeric fallback is the same value; the import is only a courtesy.
  }
  ctx.skills.registerProvider(() => createSkillProvider({ getConfig, rank }));

  // `/dsh-subagent-routing` — status and the writes that do not need a page.
  ctx.effect(() =>
    ctx.commands.register({
      name: "dsh-subagent-routing",
      description: "Show or change which model each subagent task kind uses",
      handler: (invocation) => runCommand(ctx, invocation, getConfig).catch((error) => ({
        kind: "error", text: error instanceof Error ? error.message : String(error),
      })),
    }),
  );

  const route = (path, handler) =>
    ctx.effect(() =>
      ctx.webServer.register({
        kind: "exact",
        path,
        handler: (req, res) => handler(req, res),
      }),
    );

  route(ROUTES.config, async (req, res) => {
    try {
      if (req.method === "POST") {
        let body;
        try {
          body = await readJsonBody(req);
        } catch {
          sendJson(res, 400, { ok: false, error: "cos JSON invàlid" });
          return;
        }
        if (!body || typeof body !== "object" || Array.isArray(body) ||
            ("patch" in body && (!body.patch || typeof body.patch !== "object" || Array.isArray(body.patch)))) {
          sendJson(res, 400, { ok: false, error: "cos o patch JSON invàlid" });
          return;
        }
        // Strict, atomic validation for the two full-replacement sections before
        // any write: dangling refs, removing an in-use level, bad names/routes are
        // rejected with a structured 400 instead of being silently dropped.
        if (body.patch && typeof body.patch === "object") {
          const base = body.reset === true ? declared : getConfig();
          const verdict = validatePatch(body.patch, base);
          if (!verdict.ok) {
            sendJson(res, 400, { ok: false, error: "validació fallida", invalid: verdict.errors });
            return;
          }
        }
        if (body.patch && typeof body.patch === "object") writeOverrides(body.patch, { reset: body.reset === true });
        else if (body.reset === true) clearOverrides();
        let gate = { ok: true, skipped: true };
        if (body.gate && typeof body.gate === "object") {
          if (!getConfig().manageGate) {
            gate = { ok: false, code: "not-managed", message: "Activa «Gestiona el gate» abans d'escriure'l." };
          } else {
            gate = await writeGate(ctx, {
              enabled: body.gate.enabled === true,
              allowedModels: Array.isArray(body.gate.allowedModels) ? body.gate.allowedModels : [],
            });
          }
        }
        sendJson(res, 200, { ok: true, config: getConfig(), gate: readGate(ctx), gateSource: readGateWithSource(ctx).source, wrote: { overrides: true, gate } });
        return;
      }
      const gateView = readGateWithSource(ctx);
      sendJson(res, 200, {
        ok: true,
        config: getConfig(),
        declared,
        overrides: readOverrides(),
        gate: gateView.gate,
        gateReadable: gateView.gate !== null,
        gateSource: gateView.source,
        skill: SKILL_NAME,
        // Which optional services this profile actually composes; the page uses
        // it to explain why the gate is read-only instead of failing silently.
        diagnostics: gateDiagnostics(ctx),
      });
    } catch (error) {
      sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  });

  route(ROUTES.catalog, async (_req, res) => {
    try {
      const config = getConfig();
      const catalog = await readCatalog(ctx, routesOf(config));
      const gateView = readGateWithSource(ctx);
      sendJson(res, 200, {
        ok: true,
        config,
        catalog,
        verification: verifyRoutes(config, catalog),
        allowed: allowedRoutes(gateView.gate),
        gate: gateView.gate,
        gateSource: gateView.source,
        diagnostics: gateDiagnostics(ctx),
      });
    } catch (error) {
      sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Read-only discovery of the roles Agent Teams declares. `roles` is already
  // planned against the live config: configured level, suggestion, new/configured.
  route(ROUTES.teams, async (req, res) => {
    if (req.method === "POST") {
      try {
        const body = await readJsonBody(req);
        const profileName = typeof body?.profile === "string" ? body.profile.trim() : "";
        if (!profileName) {
          sendJson(res, 400, { ok: false, code: "missing-profile", error: "Cal un perfil." });
          return;
        }
        const config = getConfig();
        if (!config.manageTeams) {
          sendJson(res, 403, { ok: false, code: "not-managed", error: "Activa «Gestiona els equips» abans d'escriure la fila agent-teams." });
          return;
        }
        const discovered = readTeamRoles(ctx);
        const profile = discovered.profiles.find((entry) => entry.name === profileName);
        if (!profile) {
          sendJson(res, 404, { ok: false, code: "no-profile", error: "Perfil desconegut: " + profileName });
          return;
        }
        const routed = routeMembers(config, profile.members);
        const write = await writeTeamRoutes(ctx, profileName, routed.members);
        if (!write.ok) {
          sendJson(res, 409, { ok: false, ...write });
          return;
        }
        sendJson(res, 200, { ok: true, written: write.written, plans: teamPlansOf(config, readTeamRoles(ctx)) });
      } catch (error) {
        sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) });
      }
      return;
    }
    if (req.method !== "GET") {
      sendJson(res, 405, { ok: false, error: "Només GET o POST" });
      return;
    }
    try {
      const config = getConfig();
      const discovered = readTeamRoles(ctx);
      // Routed rosters are additive: the page keeps reading profiles/roles, and
      // the team plan tool reads the same answer through routeMembers.
      const plans = teamPlansOf(config, discovered);
      sendJson(res, 200, {
        ok: true,
        source: discovered.source,
        profiles: discovered.profiles,
        plans,
        roles: roleImportPlan(config, discovered.roles),
        skipped: discovered.skipped,
        levels: [...LEVELS, ...Object.keys(config.customLevels || {})],
      });
    } catch (error) {
      sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Optional: no tools service (headless composition) leaves the rest intact.
  ctx.inject(["tools"], (toolCtx) => {
    const registry = toolCtx?.tools;
    if (!registry || typeof registry.register !== "function") return;
    const defineTool = loadDefineTool();
    registry.register(defineTool(toolDefinition(getConfig)));
    registry.register(defineTool(teamPlanToolDefinition(getConfig, () => readTeamRoles(ctx))));
  });
}
