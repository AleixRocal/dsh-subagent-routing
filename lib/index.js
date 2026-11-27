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
  mergeOverrides,
  normalizeConfig,
  parseRoute,
  resolvePreset,
  routingTable,
  routesOf,
  verifyRoutes,
} from "./config.js";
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

/** The namespace and row that decide which routes a subagent may pick. */
const GATE_NS = "subagent-model-selection";
const GATE_ENTRY_ID = "subagent-model-selection-settings";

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

/** Optional services: absent in a slim composition, never fatal. */
function service(ctx, key) {
  try {
    if (typeof ctx.get === "function") return ctx.get(key) ?? null;
  } catch {
    return null;
  }
  return ctx[key] ?? null;
}

/** The live gate value, or null when this profile does not serve the namespace. */
function readGateWithSource(ctx) {
  const settings = service(ctx, "settings");
  if (settings && typeof settings.get === "function") {
    try {
      const value = settings.get(GATE_NS);
      if (value && typeof value === "object") return { gate: value, source: "settings" };
    } catch {
      // Fall through to the row: a namespace that is not served throws or misses.
    }
  }
  // The row is the declared value the gate plugin was composed with. Reading it
  // keeps the page honest in profiles where the settings service is absent.
  const entry = findEntry(ctx, GATE_ENTRY_ID);
  const config = entry?.options?.config ?? entry?.config;
  if (config && typeof config === "object" && ("allowedModels" in config || "enabled" in config)) {
    return { gate: config, source: "row" };
  }
  return { gate: null, source: null };
}

function readGate(ctx) {
  return readGateWithSource(ctx).gate;
}

/** Provider catalog: what each route actually declares right now. */
async function readCatalog(ctx) {
  const llm = service(ctx, "llm");
  if (!llm) return { providers: [], reason: "no-llm-service" };
  let declared = [];
  try {
    declared = typeof llm.listConfigurableProviders === "function" ? llm.listConfigurableProviders() : [];
  } catch {
    declared = [];
  }
  const providers = [];
  for (const entry of declared) {
    if (!entry || typeof entry.provider !== "string") continue;
    let models = [];
    try {
      models = await llm.listModels(entry.provider);
    } catch {
      models = [];
    }
    providers.push({
      provider: entry.provider,
      displayName: entry.displayName || entry.provider,
      models: models.map((model) => ({ id: model.id, name: model.name })),
    });
  }
  return { providers };
}

/** Find a loader entry by row id, walking whatever tree shape the loader exposes. */
function findEntry(ctx, id) {
  const loader = service(ctx, "loader");
  const children = (entry) => {
    for (const key of ["subTree", "children", "group"]) {
      const node = entry?.[key];
      if (node && typeof node.entries === "function") return node.entries();
    }
    return [];
  };
  const walk = (list) => {
    for (const entry of list || []) {
      if (!entry) continue;
      if (entry.id === id) return entry;
      const hit = walk(children(entry));
      if (hit) return hit;
    }
    return null;
  };
  try {
    return walk(typeof loader?.entries === "function" ? loader.entries() : []);
  } catch {
    return null;
  }
}

/** Write the subagent gate through the config editor, never through the YAML file. */
async function writeGate(ctx, next) {
  const editor = service(ctx, "configEditor");
  const entry = findEntry(ctx, GATE_ENTRY_ID);
  if (!entry) return { ok: false, code: "no-entry", message: `Row ${GATE_ENTRY_ID} is not in the composed profile.` };
  if (!editor || typeof editor.edit !== "function") {
    return { ok: false, code: "no-editor", message: "This profile has no config editor; change Settings > Subagents > Model selection instead." };
  }
  try {
    await editor.edit(entry, (current) => ({ ...current, enabled: next.enabled === true, allowedModels: next.allowedModels }));
    return { ok: true };
  } catch (error) {
    return { ok: false, code: "rejected", message: error instanceof Error ? error.message : String(error) };
  }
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
  for (const level of LEVELS) lines.push(`  ${level.padEnd(8)} ${config.levels[level]}`);
  lines.push(`Gate de subagents: ${gateSummary(gate)}`);
  lines.push(`Presets: ${routingTable(config).map((row) => `${row.kind}=${row.level}`).join(" ")}`);
  return lines.join("\n");
}

function helpText() {
  return [
    "/dsh-subagent-routing — estat del routing de subagents",
    "  (sense arguments)  estat actual",
    "  presets            taula tasca → nivell → ruta",
    "  verify             comprova les 3 rutes contra el catàleg viu",
    "  set <nivell> <ruta>  fixa flash|strong|premium a provider/model",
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
    const gate = readGate(ctx);
    const config = getConfig();
    const wanted = routesOf(config).map((row) => `${row.provider}/${row.model}`);
    return {
      kind: "success",
      text: [
        `Gate de subagents: ${gateSummary(gate)}`,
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
      const detail =
        row.reason === "unknown-provider"
          ? `el proveïdor no declara cap model (${catalog.reason || "no registrat"})`
          : row.reason === "unknown-model"
            ? "el model no existeix al proveïdor"
            : "ok";
      return `  ${row.ok ? "✓" : "✗"} ${row.level.padEnd(8)} ${row.route} — ${detail}`;
    });
    return {
      kind: verdict.ok ? "success" : "error",
      text: [verdict.ok ? "Les 3 rutes existeixen." : "Hi ha rutes que no existeixen:", ...lines].join("\n"),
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
  return { kind: "error", text: `Ordre desconeguda: ${verb}\n\n${helpText()}` };
}

/** Model-facing tool: the routing decision, with a permission verdict attached. */
function toolDefinition(getConfig, ctx) {
  const resultSchema = {
    type: "object",
    properties: {
      kind: { type: "string" },
      level: { type: "string", enum: LEVELS },
      provider: { type: "string" },
      model: { type: "string" },
      route: { type: "string" },
      permitted: { type: "string", enum: ["yes", "no", "unknown"] },
    },
    required: ["kind", "level", "provider", "model", "route", "permitted"],
    additionalProperties: false,
  };
  return {
    name: "subagent_route",
    description:
      "Model route to give a subagent for one kind of task, plus whether this session permits it. Answer the routing question with it instead of guessing a model id.",
    parameters: {
      type: "object",
      properties: {
        kind: { type: "string", enum: KINDS, description: "Kind of work being delegated." },
      },
      required: ["kind"],
      additionalProperties: false,
    },
    output: { schema: resultSchema, render: (_args, value) => [{ type: "text", text: JSON.stringify(value) }] },
    async execute(args = {}) {
      const kind = String(args.kind ?? "");
      if (!KINDS.includes(kind)) throw new Error(`kind must be one of: ${KINDS.join(", ")}`);
      const config = getConfig();
      if (!config.enabled) throw new Error("subagent routing is disabled in this profile");
      const row = resolvePreset(config, kind);
      if (!row) throw new Error(`no route configured for kind ${kind}`);
      const allowed = allowedRoutes(readGate(ctx));
      const permitted = allowed === null ? "unknown" : allowed.includes(row.route) ? "yes" : "no";
      return { kind, level: row.level, provider: row.provider, model: row.model, route: row.route, permitted };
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
      handler: (invocation) => runCommand(ctx, invocation, getConfig),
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
        if (body.reset === true) clearOverrides();
        if (body.patch && typeof body.patch === "object") writeOverrides(body.patch);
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
        diagnostics: {
          settings: !!service(ctx, "settings"),
          configEditor: !!service(ctx, "configEditor"),
          loader: !!service(ctx, "loader"),
          llm: !!service(ctx, "llm"),
          gateRow: !!findEntry(ctx, GATE_ENTRY_ID),
        },
      });
    } catch (error) {
      sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  });

  route(ROUTES.catalog, async (_req, res) => {
    try {
      const catalog = await readCatalog(ctx);
      const config = getConfig();
      const gateView = readGateWithSource(ctx);
      sendJson(res, 200, {
        ok: true,
        config,
        catalog,
        verification: verifyRoutes(config, catalog),
        allowed: allowedRoutes(gateView.gate),
        gate: gateView.gate,
        gateSource: gateView.source,
      });
    } catch (error) {
      sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Optional: no tools service (headless composition) leaves the rest intact.
  ctx.inject(["tools"], (toolCtx) => {
    const registry = toolCtx?.tools;
    if (!registry || typeof registry.register !== "function") return;
    registry.register(toolDefinition(getConfig, ctx));
  });
}
