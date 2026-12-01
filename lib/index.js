/**
 * Host half of dsh-subagent-routing.
 *
 * Three surfaces, one source of truth (lib/config.js + lib/store.js):
 *   - the `dsh-subagent-driven` skill, with its routing table generated live;
 *   - `/dsh-subagent-routing` for status, presets, verification and set/reset;
 *   - a small JSON API the configuration page and the `subagent_route` tool use.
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
  routingTable,
  routesOf,
  validatePatch,
  verifyRoutes,
} from "./config.js";
import { gateDiagnostics, readGate, readGateWithSource, service, writeGate } from "./gate.js";
import { createSkillProvider, SKILL_NAME } from "./skill.js";
import { clearOverrides, readOverrides, writeOverrides } from "./store.js";

const require = createRequire(import.meta.url);

export const name = "subagent-routing";
export const inject = ["skills", "commands", "webServer"];

/** Where the configuration page and the tests read the plugin's state. */
export const ROUTES = {
  config: "/api/subagent-routing/config",
  catalog: "/api/subagent-routing/catalog",
};

/** Where the gate was read from, for the command and the page. */
const GATE_SOURCE_LABEL = {
  settings: "registre de settings del perfil",
  service: "servei viu subagentModelSelection",
  row: "fila composta del perfil",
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
    "  gate               estat del gate de subagents i com canviar-lo",
    "  reset              descarta les meves sobreescriptures",
  ].join("\n");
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
    if (!verdict.ok) {
      const msg = verdict.errors.map((e) => e.code + (e.name ? ":" + e.name : "")).join(", ");
      return { kind: "error", text: "Rol no vàlid: " + msg };
    }
    writeOverrides({ roles });
    return { kind: "success", text: role + " → " + level + "\n" + statusText(getConfig, readGate(ctx)) };
  }
  return { kind: "error", text: `Ordre desconeguda: ${verb}\n\n${helpText()}` };
}

/** Model-facing tool: the routing decision, with a permission verdict attached. */
function toolDefinition(getConfig) {
  const resultSchema = {
    type: "object",
    properties: {
      kind: { type: "string" },
      role: { type: "string" },
      level: { type: "string" },
      provider: { type: "string" },
      model: { type: "string" },
      route: { type: "string" },
      reasoning_effort: { type: ["string", "null"] },
      permitted: { type: "string", enum: ["yes", "no", "unknown"] },
    },
    required: ["level", "provider", "model", "route", "reasoning_effort", "permitted"],
    additionalProperties: false,
  };
  return {
    name: "subagent_route",
    description:
      "Configured model route for one kind of task OR one named role. Provide exactly one of kind or role. Permission is unknown: profile settings do not prove the calling session authorization. Check list_subagent_models before explicit delegation; it lists authorized routes, not the full provider catalog. Pass provider/model AND the returned reasoning_effort (when not null) to subagent, subagent_fork or every AgentTeams member only when authorized; otherwise inherit the parent route.",
    parameters: {
      type: "object",
      properties: {
        kind: { type: "string", enum: KINDS, description: "Kind of work being delegated." },
        role: { type: "string", description: "Named role to resolve to a level (role-only lookup)." },
      },
      additionalProperties: false,
    },
    output: { schema: resultSchema, render: (_args, value) => [{ type: "text", text: JSON.stringify(value) }] },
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

  // Optional: no tools service (headless composition) leaves the rest intact.
  ctx.inject(["tools"], (toolCtx) => {
    const registry = toolCtx?.tools;
    if (!registry || typeof registry.register !== "function") return;
    registry.register(toolDefinition(getConfig));
  });
}
