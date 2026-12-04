import assert from "node:assert/strict";
import {
  DEFAULT_LEVELS,
  KINDS,
  LEVELS,
  allowedRoutes,
  buildSkillTable,
  effortOf,
  formatRoute,
  mergeOverrides,
  normalizeConfig,
  normalizeEfforts,
  normalizeLanguage,
  parseRoute,
  resolvePreset,
  resolveRole,
  roleImportPlan,
  routesOf,
  routingTable,
  slugRoleName,
  suggestRoleLevel,
  teamRolesFromProfiles,
  validEffort,
  validatePatch,
  verifyRoutes,
} from "../lib/config.js";

// 1. Nothing declared resolves to the documented defaults.
const base = normalizeConfig({});
assert.deepEqual(base.levels, DEFAULT_LEVELS, "default levels");
assert.equal(base.enabled, true);
assert.equal(base.injectTable, true);
assert.equal(base.manageGate, false);
assert.equal(routingTable(base).length, KINDS.length, "every kind resolves");

// 2. Malformed input never throws and never leaks into the resolved config.
const sloppy = normalizeConfig({
  levels: { flash: "no-slash-here", strong: "", premium: "opencode-go/kimi-k3" },
  presets: { explore: "premium", bogus: "flash", review: "nope" },
});
assert.equal(sloppy.levels.flash, DEFAULT_LEVELS.flash, "bad route falls back");
assert.equal(sloppy.levels.premium, "opencode-go/kimi-k3", "valid route kept");
assert.equal(sloppy.presets.explore, "premium", "level override kept");
assert.ok(!("bogus" in sloppy.presets), "unknown kind dropped");
assert.equal(sloppy.presets.review, "premium", "bad preset falls back to default");

// 3. Route grammar.
assert.deepEqual(parseRoute(" opencode-go/kimi-k3 "), { provider: "opencode-go", model: "kimi-k3", route: "opencode-go/kimi-k3" });
assert.equal(parseRoute("kimi-k3"), null);
assert.equal(parseRoute("/kimi-k3"), null);
assert.equal(parseRoute("opencode-go/"), null);
assert.equal(parseRoute("a b/c"), null);
assert.equal(parseRoute(42), null);
assert.equal(formatRoute({ provider: "p", model: "m" }), "p/m");
assert.equal(formatRoute(null), "");

// 4. Presets resolve to a concrete route.
const explore = resolvePreset(base, "explore");
assert.equal(explore.level, "flash");
assert.equal(explore.route, base.levels.flash);
assert.equal(resolvePreset(base, "nope"), null);

// 5. Overrides sit above declared config, per field.
const merged = mergeOverrides(
  { levels: { flash: "opencode-go/a" }, presets: { debug: "flash" } },
  { levels: { strong: "opencode-go/b" }, enabled: false },
);
assert.equal(merged.levels.flash, "opencode-go/a", "declared level survives");
assert.equal(merged.levels.strong, "opencode-go/b", "override wins");
assert.equal(merged.presets.debug, "flash", "declared preset survives");
assert.equal(merged.enabled, false, "boolean override wins");
assert.equal(merged.injectTable, true, "untouched default survives");

// 6. The generated skill table mirrors the live config, including its off switch.
const table = buildSkillTable(base);
for (const level of LEVELS) assert.ok(table.includes(base.levels[level]), `table lists ${level}`);
assert.ok(table.includes("| Tipus de tasca |"), "table header");
assert.ok(buildSkillTable({ ...base, enabled: false }).includes("desactivat"), "disabled note");
assert.ok(buildSkillTable({ ...base, injectTable: false }).includes("desactivada"), "no-inject note");

// 7. Verification reports the three failure modes.
const good = verifyRoutes(base, {
  providers: [{ provider: "opencode-go", models: [{ id: "deepseek-v4.1-flash" }, { id: "deepseek-v4-pro" }, { id: "kimi-k3" }] }],
});
assert.equal(good.ok, true);
assert.deepEqual(good.results.map((row) => row.reason), ["ok", "ok", "ok"]);

const missingModel = verifyRoutes(base, {
  providers: [{ provider: "opencode-go", models: [{ id: "deepseek-v4.1-flash" }] }],
});
assert.equal(missingModel.ok, false);
assert.equal(missingModel.results.find((row) => row.level === "premium").reason, "unknown-model");

const missingProvider = verifyRoutes(base, { providers: [] });
assert.equal(missingProvider.ok, false);
assert.equal(missingProvider.results[0].reason, "unknown-provider");
assert.equal(routesOf(base).length, 3, "three routes");
const sharedLevels = normalizeConfig({ levels: {
  flash: "codex-oauth/gpt-6-sol", strong: "codex-oauth/gpt-6-sol", premium: "codex-oauth/gpt-6.1-sol",
} });
assert.equal(resolvePreset(sharedLevels, "debug").level, "strong", "a shared model does not remove the strong level");
assert.equal(resolvePreset(sharedLevels, "debug").route, resolvePreset(sharedLevels, "explore").route, "strong and flash may resolve to the same model");
assert.deepEqual(verifyRoutes(sharedLevels, { providers: [{ provider: "codex-oauth", models: [
  { id: "gpt-6-sol" }, { id: "gpt-6.1-sol" },
] }] }).results.map((row) => [row.level, row.ok]), [["flash", true], ["premium", true]], "verification lists each unique model route once");

// 8. Gate semantics: only an enabled gate with a list allows routes.
assert.equal(allowedRoutes(null), null);
assert.equal(allowedRoutes({ enabled: false, allowedModels: [] }), null);
assert.deepEqual(
  allowedRoutes({ enabled: true, allowedModels: [{ provider: "opencode-go", model: "kimi-k3" }, { provider: "", model: "x" }] }),
  ["opencode-go/kimi-k3"],
);

// Host registration is the seam used by the configuration page and model tool.
const { mkdtempSync, rmSync } = await import("node:fs");
const { tmpdir } = await import("node:os");
const { join } = await import("node:path");
const scratch = mkdtempSync(join(tmpdir(), "routing-catalog-test-"));
process.env.DSH_SUBAGENT_ROUTING_STATE = scratch;
try {
  const { apply, Config, ROUTES } = await import("../lib/index.js");
  const handlers = new Map();
  const tools = new Map();
  let tool;
  let command;
  const listed = [];
  const llm = {
    listProviders: () => [
      { id: "codex-oauth", name: "Codex OAuth" },
      { id: "opencode-go", name: "OpenCode Go" },
      { id: "custom", name: "Custom endpoint" },
      { id: "broken", name: "Unavailable catalog" },
    ],
    listConfigurableProviders: () => [
      { provider: "opencode-go", displayName: "OpenCode Go" },
      { provider: "dormant", displayName: "Not configured" },
    ],
    listModels: async (provider) => {
      listed.push(provider);
      if (provider === "broken") throw new Error("catalog unavailable");
      // dsh reports reasoning metadata under model.reasoning (LlmModelReasoningInfo);
      // an adapter may instead put efforts on the model itself.
      return [
        { id: "org/model", name: provider + " model", reasoning: { efforts: [{ id: "low", name: "Low" }, { id: "high", name: "High" }, { id: "max", name: "Max" }], defaultEffort: "high" } },
        { id: "extra", name: "Extra" },
      ];
    },
    // listModels() is identity-only in dsh; the exact-model query is where the
    // reasoning metadata lives.
    resolveModelInfo: async (provider, model) => ({
      provider,
      id: model,
      name: model,
      reasoning: { efforts: [{ id: "low", name: "Low" }, { id: "high", name: "High" }, { id: "max", name: "Max" }], defaultEffort: "high" },
    }),
  };
  const ctx = {
    get: (key) => key === "llm" ? llm : key === "settings" ? {
      describe: () => [{ ns: "subagent-model-selection-settings", value: {
        enabled: true, allowedModels: [{ provider: "opencode-go", model: "kimi-k3" }],
      } }],
    } : null,
    skills: { registerProvider: () => {} },
    commands: { register: (definition) => { command = definition.handler; } },
    webServer: { register: ({ path, handler }) => handlers.set(path, handler) },
    effect: (callback) => callback(),
    inject: (_keys, callback) => callback({ tools: { register: (value) => { tools.set(value.name, value); if (value.name === "subagent_route") tool = value; } } }),
  };
  apply(ctx);
  const request = async (path, body, expectedStatus = 200) => {
    let result;
    let status;
    const req = body === undefined ? { method: "GET" } : Object.assign(
      (async function* () { yield Buffer.from(JSON.stringify(body)); })(), { method: "POST" },
    );
    await handlers.get(path)(req, { writeHead: (code) => { status = code; }, end: (text) => { result = JSON.parse(text); } });
    assert.equal(status, expectedStatus);
    return result;
  };
  const { readFileSync: readSettings } = await import("node:fs");
  const declaredRoles = { customLevels: { fast: "custom/org/model" }, roles: { scout: "fast", editor: "strong" } };
  if (Config) {
    const checked = Config(structuredClone(declaredRoles));
    assert.deepEqual(checked.customLevels, declaredRoles.customLevels, "real Schemastery keeps arbitrary level keys");
    assert.deepEqual(checked.roles, declaredRoles.roles, "real Schemastery keeps arbitrary role keys");
    console.log("config-smoke: real Schemastery dynamic maps ok");
  } else console.log("config-smoke: Schemastery unavailable; runtime schema check skipped");
  apply(ctx, declaredRoles);
  const roleRoute = await tool.execute({ role: "scout" });
  assert.deepEqual(roleRoute, { role: "scout", level: "fast", provider: "custom", model: "org/model", route: "custom/org/model", reasoning_effort: null, permitted: "unknown" });

  // The catalog carries each model's advertised efforts, so the page can offer them.
  const catalogBody = await request(ROUTES.catalog);
  const catalogModels = catalogBody.catalog.providers.find((provider) => provider.provider === "opencode-go").models;
  assert.deepEqual(catalogModels[0].efforts, [{ id: "low", name: "Low" }, { id: "high", name: "High" }, { id: "max", name: "Max" }], "efforts advertised under model.reasoning reach the catalog");
  assert.equal(catalogModels[0].defaultEffort, "high", "the model default effort reaches the catalog");
  assert.deepEqual(catalogModels[1].efforts, [], "a model without reasoning metadata yields an empty list");
  assert.equal(catalogModels[1].defaultEffort, null);

  // A route the configuration uses resolves its efforts through the registry even
  // though listModels() carries none: the page must not render an empty selector.
  const previousFlash = (await request(ROUTES.config)).config.levels.flash;
  await request(ROUTES.config, { patch: { levels: { flash: "opencode-go/extra" } } });
  const resolvedCatalog = (await request(ROUTES.catalog)).catalog;
  const resolvedExtra = resolvedCatalog.providers.find((provider) => provider.provider === "opencode-go").models.find((model) => model.id === "extra");
  assert.deepEqual(resolvedExtra.efforts, [{ id: "low", name: "Low" }, { id: "high", name: "High" }, { id: "max", name: "Max" }], "a configured route resolves low/high/max through the exact-model registry");
  assert.equal(resolvedExtra.defaultEffort, "high", "the resolved model default effort reaches the catalog");
  await request(ROUTES.config, { patch: { levels: { flash: previousFlash } } });

  // subagent_route carries the effort for a kind or a role; null means "model default".
  apply(ctx, { ...declaredRoles, efforts: { fast: "high", flash: "low" } });
  assert.equal((await tool.execute({ role: "scout" })).reasoning_effort, "high", "a role returns its level effort");
  assert.equal((await tool.execute({ kind: "explore" })).reasoning_effort, "low", "a kind returns its preset level effort");
  assert.equal((await tool.execute({ kind: "review" })).reasoning_effort, null, "a level without an effort returns null");
  apply(ctx, declaredRoles);
  assert.equal(tool.output.schema.properties.level.enum, undefined, "custom output levels are not restricted to built-ins");
  assert.equal((await tool.execute({ role: "editor" })).level, "strong");
  for (const args of [{}, { role: "missing" }, { role: "scout", kind: "test" }, { kind: "invalid" }]) {
    await assert.rejects(() => tool.execute(args));
  }
  await request(ROUTES.config, { patch: declaredRoles });
  const beforeInvalid = readSettings(join(scratch, "settings.json"), "utf8");
  const rejectedPatches = [
    { customLevels: {} }, { roles: { scout: "missing" } },
    { customLevels: { bad: "not-a-route" } },
    { customLevels: null }, { customLevels: [] }, { roles: null }, { roles: [] },
    { customLevels: {}, roles: null }, { roles: { scout: 42 } },
    ...["flash", "explore", "constructor", "prototype", "__proto__", "then", "Bad Name"].flatMap((name) => [
      { customLevels: { [name]: "custom/m" } }, { roles: { [name]: "strong" } },
    ]),
  ];
  for (const patch of rejectedPatches) {
    const rejected = await request(ROUTES.config, { reset: true, patch, gate: { enabled: true, allowedModels: [] } }, 400);
    assert.equal(rejected.ok, false);
    assert.ok(rejected.invalid.length, "structured rejection: " + JSON.stringify(patch));
    assert.equal(readSettings(join(scratch, "settings.json"), "utf8"), beforeInvalid, "invalid patch cannot reset, partially write or apply a gate");
  }
  for (const body of [null, [], { reset: true, patch: null }, { reset: true, patch: [] }, { patch: "invalid" }]) {
    assert.equal((await request(ROUTES.config, body, 400)).ok, false);
    assert.equal(readSettings(join(scratch, "settings.json"), "utf8"), beforeInvalid);
  }
  for (const input of ["role constructor strong", "role __proto__ strong", "role flash strong", "role scout missing"]) {
    assert.equal((await command({ rawInput: input })).kind, "error");
    assert.equal(readSettings(join(scratch, "settings.json"), "utf8"), beforeInvalid, "invalid role command cannot write");
  }
  assert.equal((await command({ rawInput: "role builder fast" })).kind, "success");
  assert.equal((await tool.execute({ role: "builder" })).route, "custom/org/model");
  const customCatalog = await request(ROUTES.catalog);
  assert.ok(customCatalog.verification.results.some((row) => row.level === "fast" && row.ok));
  assert.ok(routesOf(customCatalog.config).some((row) => row.level === "fast"), "custom level is included in gate routes");
  await request(ROUTES.config, { patch: { enabled: false } });
  await assert.rejects(() => tool.execute({ role: "builder" }), /disabled/);
  await assert.rejects(() => tool.execute({ kind: "test" }), /disabled/);
  await request(ROUTES.config, { patch: { enabled: true, customLevels: {}, roles: {} } });
  apply(ctx, declaredRoles);
  const restarted = await request(ROUTES.config);
  assert.deepEqual(restarted.config.customLevels, {}, "cleared map overrides declared levels after reinitialization");
  assert.deepEqual(restarted.config.roles, {}, "cleared map overrides declared roles after reinitialization");
  await assert.rejects(() => tool.execute({ role: "scout" }), /no route/);
  await request(ROUTES.config, { reset: true });
  assert.equal((await tool.execute({ role: "scout" })).level, "fast", "explicit reset restores declared maps");
  apply(ctx);
  const { catalog } = await request(ROUTES.catalog);
  assert.deepEqual(catalog.providers.map((p) => p.provider).sort(), ["broken", "codex-oauth", "custom", "dormant", "opencode-go"]);
  assert.equal(catalog.providers.find((p) => p.provider === "codex-oauth").displayName, "Codex OAuth");
  assert.equal(catalog.providers.find((p) => p.provider === "dormant").registered, false);
  assert.equal(catalog.providers.find((p) => p.provider === "broken").catalogStatus, "unavailable");
  assert.equal(catalog.providers.find((p) => p.provider === "custom").models[0].id, "org/model");
  assert.equal(catalog.providers.find((p) => p.provider === "opencode-go").models.length, 2, "gate must not filter catalog");
  assert.ok(!listed.includes("dormant"), "do not call adapter discovery for an unregistered provider");
  assert.equal((await tool.execute({ kind: "review" })).permitted, "unknown", "profile settings are not frozen session authorization");
  const unavailable = normalizeConfig({ levels: { flash: "broken/m", strong: "dormant/m", premium: "custom/unlisted" } });
  assert.deepEqual(verifyRoutes(unavailable, catalog).results.map((row) => row.reason), ["catalog-unavailable", "not-registered", "unknown-model"]);
  const fs = (await import("node:fs")).default;
  const { syncBuiltinESMExports } = await import("node:module");
  await request(ROUTES.config, { patch: { levels: { flash: "custom/previous" } } });
  const originalRead = fs.readFileSync;
  const settingsPath = join(scratch, "settings.json");
  const previousSettings = originalRead(settingsPath, "utf8");
  for (const code of ["EACCES", "EIO"]) {
    fs.readFileSync = () => { throw Object.assign(new Error("simulated " + code), { code }); };
    syncBuiltinESMExports();
    try {
      assert.equal((await request(ROUTES.config, undefined, 500)).ok, false);
      const failedReadMerge = await request(ROUTES.config, { patch: { enabled: false } }, 500);
      assert.equal(failedReadMerge.ok, false);
      assert.match(failedReadMerge.error, new RegExp(code));
      assert.equal((await command({ rawInput: "set flash custom/unsaved" })).kind, "error");
      assert.equal(originalRead(settingsPath, "utf8"), previousSettings);
    } finally {
      fs.readFileSync = originalRead;
      syncBuiltinESMExports();
    }
  }
  const originalWrite = fs.writeFileSync;
  fs.writeFileSync = () => { throw new Error("simulated disk full"); };
  syncBuiltinESMExports();
  try {
    const failed = await request(ROUTES.config, { reset: true, patch: { levels: { flash: "custom/unsaved" } } }, 500);
    assert.equal(failed.ok, false);
    assert.match(failed.error, /simulated disk full/);
    assert.equal((await request(ROUTES.config)).config.levels.flash, "custom/previous", "failed reset plus patch preserves effective config");
    const failedCommand = await command({ rawInput: "set flash custom/unsaved" });
    assert.equal(failedCommand.kind, "error");
    assert.match(failedCommand.text, /simulated disk full/);
  } finally {
    fs.writeFileSync = originalWrite;
    syncBuiltinESMExports();
  }
  await request(ROUTES.config, { reset: true });
  apply(ctx, unavailable);
  const verification = await command({ rawInput: "verify" });
  assert.equal(verification.kind, "error");
  assert.match(verification.text, /catàleg no disponible/);
  assert.match(verification.text, /proveïdor no registrat/);
  assert.match(verification.text, /no anunciat/);
  assert.ok(!verification.text.includes("— ok"), "unverifiable routes must never print ok");
  assert.ok(!verification.text.includes("no existeix"), "absence from advertising does not prove nonexistence");
  apply(ctx, { levels: { flash: "custom/org/model", strong: "custom/extra", premium: "opencode-go/extra" } });
  const verified = await command({ rawInput: "verify" });
  assert.equal(verified.kind, "success");
  assert.match(verified.text, /Totes les rutes són anunciades/);
  apply(ctx);
  const saved = await request(ROUTES.config, { patch: { levels: { flash: "custom/org/model" } } });
  assert.equal(saved.config.levels.flash, "custom/org/model");
  assert.equal((await request(ROUTES.config)).config.levels.flash, "custom/org/model", "exact custom route persists");
  const { readFileSync } = await import("node:fs");
  const { runInNewContext } = await import("node:vm");
  let page;
  let cursor = 0;
  const state = [];
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity) }),
    useCallback: (callback) => callback,
    useEffect: () => {},
    useState: (initial) => {
      const index = cursor++;
      if (!(index in state)) state[index] = initial?.providers ? catalog : initial;
      return [state[index], (next) => { state[index] = next; }];
    },
  };
  let posted;
  let serverConfig = normalizeConfig();
  let failSave = false;
  let rejectSave = false;
  let useRealHost = false;
  const injectedStyles = [];
  const styleDocument = {
    getElementById: (id) => injectedStyles.find((style) => style.id === id) || null,
    createElement: () => ({ id: "", textContent: "" }),
    head: { appendChild: (style) => { injectedStyles.push(style); } },
  };
  runInNewContext(readFileSync(new URL("../lib/client.js", import.meta.url), "utf8"), {
    window: { __ModuleLoader__: { load: ({ factory }) => factory(() => react).apply({
      locale: { register: () => {}, bind: () => (source) => source }, effect: (f) => f(),
      slots: { inject: (_slot, f) => f(), register: (_slot, component) => { page = component; } },
    }) } },
    document: styleDocument,
    fetch: async (_url, init) => {
      if (init?.method === "POST") {
        posted = JSON.parse(init.body);
        if (rejectSave) return { ok: false, status: 400, json: async () => ({ ok: false, error: "patch rebutjat", invalid: [{ code: "level-in-use", name: "fast" }] }) };
        if (failSave) return { ok: false, status: 500, json: async () => ({ ok: false, error: "simulated disk full" }) };
      }
      if (useRealHost) {
        const body = await request(_url, init?.method === "POST" ? posted : undefined);
        serverConfig = body.config;
        return { ok: true, json: async () => body };
      }
      if (init?.method === "POST" && posted.patch) serverConfig = normalizeConfig(posted.patch);
      return { ok: true, json: async () => ({ ok: true, config: serverConfig, catalog }) };
    },
  });
  const styleText = injectedStyles[0]?.textContent || "";
  assert.equal(injectedStyles.length, 1, "client injects one shared stylesheet");
  assert.ok(styleText.includes("body[data-ds-dark-theme] .sr-select{color-scheme:dark;background-color:var(--dsw-alias-bg-layer-2,#2c2c2e)}"), "native select follows the app dark palette");
  assert.ok(!styleText.includes("prefers-color-scheme"), "popup styling follows the app theme, not the OS query");
  assert.match(styleText, /body\[data-ds-dark-theme\] \.sr-select option,\s*body\[data-ds-dark-theme\] \.sr-select optgroup\{[^}]*background-color:var\(--dsw-alias-bg-layer-2,#2c2c2e\)[^}]*color:var\(--dsw-alias-label-primary,#f9fafb\)/);
  assert.doesNotMatch(styleText, /(^|\n)\s*(select|option|optgroup)\s*\{/, "no untargeted popup styling");
  const luminance = (hex) => {
    const rgb = hex.match(/[a-f0-9]{2}/gi).map((channel) => Number.parseInt(channel, 16) / 255)
      .map((c) => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  };
  const fallbackContrast = (luminance("#f9fafb") + 0.05) / (luminance("#2c2c2e") + 0.05);
  assert.ok(fallbackContrast >= 4.5, "dark popup fallback text contrast meets AA: " + fallbackContrast);
  const render = () => { cursor = 0; return page(); };
  const nodes = (node) => node && typeof node === "object" ? [node, ...(Array.isArray(node.children) ? node.children.flatMap(nodes) : [])] : [];
  let rendered = nodes(render());
  // The page's switches are found by their label, not by DOM order: adding an
  // option must not silently re-point a test at the wrong checkbox.
  const checkboxFor = (label) => {
    const row = nodes(render()).find((node) => node.type === "label"
      && node.children.some((child) => typeof child === "string" && child.includes(label)));
    assert.ok(row, "the page renders the " + label + " switch");
    return nodes(row).find((node) => node.type === "input" && node.props.type === "checkbox");
  };
  const picker = rendered.find((node) => node.type === "select" && node.props["aria-label"] === "Catàleg de models: flash");
  assert.ok(picker, "the rendered page has an advertised model picker for each level");
  assert.ok(picker.children.some((node) => node.type === "optgroup" && node.props.label.includes("Codex OAuth")));
  const options = nodes(picker).filter((node) => node.type === "option");
  assert.ok(options.some((node) => node.props.value === "custom/org/model"));
  assert.ok(options.some((node) => node.props.value === "opencode-go/extra"), "UI catalog is not gate filtered");
  for (const level of LEVELS) {
    rendered.find((node) => node.type === "select" && node.props["aria-label"] === "Catàleg de models: " + level)
      .props.onChange({ target: { value: "custom/org/model" } });
    rendered = nodes(render());
  }
  const saveButton = rendered.find((node) => node.type === "button" && node.children.includes("Desa"));
  assert.equal(saveButton.props.disabled, false, "nested model ids remain valid in the UI");
  await saveButton.props.onClick();
  assert.equal(posted.patch.levels.flash, "custom/org/model", "picker selection is persisted without losing model slashes");
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const levelNameField = () => nodes(render()).find((node) => node.type === "input" && node.props["aria-label"] === "Nom del nivell");
  const levelRouteField = (name) => nodes(render()).find((node) => node.type === "input" && node.props["aria-label"] === (name ? "Ruta del nivell: " + name : "Ruta del nivell"));
  const addLevelButton = () => nodes(render()).find((node) => node.type === "button" && node.children.includes("Afegeix nivell"));
  const addRoleButton = () => nodes(render()).find((node) => node.type === "button" && node.children.includes("Afegeix rol"));
  await settle();
  assert.equal(addLevelButton().props.disabled, true, "empty level name cannot be added");
  assert.equal(addRoleButton().props.disabled, true, "empty role name cannot be added");
  levelNameField().props.onChange({ target: { value: "flash" } });
  rendered = nodes(render());
  assert.equal(addLevelButton().props.disabled, true, "built-in level names are unavailable");
  assert.ok(rendered.some((node) => node.type === "p" && node.children.includes("Nom reservat.")), "reserved name is explained");
  levelNameField().props.onChange({ target: { value: "fast" } });
  levelRouteField().props.onChange({ target: { value: "custom/org/model" } });
  addLevelButton().props.onClick();
  rendered = nodes(render());
  assert.equal(levelRouteField("fast").props.value, "custom/org/model", "custom level is listed with its route");
  levelNameField().props.onChange({ target: { value: "fast" } });
  levelRouteField().props.onChange({ target: { value: "custom/dup" } });
  rendered = nodes(render());
  assert.equal(addLevelButton().props.disabled, true, "duplicate custom level names are rejected");
  assert.ok(rendered.some((node) => node.type === "p" && node.children.includes("Ja existeix.")), "duplicate name is explained");
  levelNameField().props.onChange({ target: { value: "deep" } });
  levelRouteField().props.onChange({ target: { value: "opencode-go/extra" } });
  addLevelButton().props.onClick();
  rendered = nodes(render());
  const roleNameField = () => nodes(render()).find((node) => node.type === "input" && node.props["aria-label"] === "Nom del rol");
  const roleLevelField = () => nodes(render()).find((node) => node.type === "select" && node.props["aria-label"] === "Nivell del rol");
  roleNameField().props.onChange({ target: { value: "impl" } });
  roleLevelField().props.onChange({ target: { value: "fast" } });
  addRoleButton().props.onClick();
  rendered = nodes(render());
  const guardedDelete = rendered.find((node) => node.props?.["aria-label"] === "Elimina el nivell fast");
  assert.equal(guardedDelete.props.disabled, true, "a level referenced by a role cannot be removed");
  assert.match(guardedDelete.props.title, /impl/, "the guard names the role that holds the level");
  assert.ok(rendered.some((node) => node.children?.some((text) => typeof text === "string" && text.includes("fast (en ús)"))), "the level row marks the role reference");
  levelRouteField("fast").props.onChange({ target: { value: "custom/other/model" } });
  rendered = nodes(render());
  assert.equal(levelRouteField("fast").props.value, "custom/other/model", "custom route edits in place");
  await nodes(render()).find((node) => node.type === "button" && node.children.includes("Desa")).props.onClick();
  assert.deepEqual(posted.patch.customLevels, { fast: "custom/other/model", deep: "opencode-go/extra" }, "custom levels are saved as a full map");
  assert.deepEqual(posted.patch.roles, { impl: "fast" }, "roles are saved as a full map");
  await settle();
  rendered = nodes(render());
  assert.ok(!rendered.some((node) => node.props?.["aria-label"] === "Elimina el nivell flash"), "built-in levels have no delete control");
  const customPicker = rendered.find((node) => node.type === "select" && node.props["aria-label"] === "Catàleg de models: fast");
  assert.ok(nodes(customPicker).some((node) => node.type === "option" && node.props.value === "opencode-go/extra"), "custom level picker retains every catalog route");
  // Exercise the real client payload and Host permission check, not a success-only fetch mock.
  let editedGate;
  const gateEntry = { options: { id: "subagent-model-selection-settings", config: { enabled: false, allowedModels: [] } } };
  const editor = {
    entries: () => [gateEntry],
    edit: async (entry, update) => { editedGate = update(entry.options.config); entry.options.config = editedGate; },
  };
  apply({ ...ctx, get: (key) => key === "configEditor" ? editor : ctx.get(key) }, serverConfig);
  await request(ROUTES.config, { patch: { manageGate: false } });
  assert.equal(checkboxFor("Permet escriure el gate de models").props.checked, false);
  const unmanaged = await request(ROUTES.config, { gate: { enabled: true, allowedModels: [{ provider: "custom", model: "org/model" }] } });
  assert.equal(unmanaged.wrote.gate.code, "not-managed", "gate-only requests cannot grant permission implicitly");
  assert.equal(editedGate, undefined, "the editor is untouched without explicit permission");
  useRealHost = true;
  checkboxFor("Permet escriure el gate de models").props.onChange({ target: { checked: true } });
  await nodes(render()).find((node) => node.type === "button" && node.children.includes("Aplica al gate")).props.onClick();
  rendered = nodes(render());
  const gateError = rendered.find((node) => node.type === "p" && node.children.join("").includes("Activa «Gestiona el gate»"));
  assert.equal(gateError, undefined, "checking manageGate then Apply must not hit not-managed: " + gateError?.children.join(""));
  assert.equal((await request(ROUTES.config)).config.manageGate, true, "Apply persists the checked permission");
  assert.equal(checkboxFor("Permet escriure el gate de models").props.checked, true, "Apply must not revert the checkbox");
  assert.deepEqual(editedGate, posted.gate, "the real config editor receives the requested gate");
  useRealHost = false;
  assert.deepEqual(posted.gate.allowedModels, [
    { provider: "custom", model: "org/model" }, { provider: "custom", model: "other/model" }, { provider: "opencode-go", model: "extra" },
  ], "UI gate includes custom slash routes and deduplicates built-in routes");
  rejectSave = true;
  await nodes(render()).find((node) => node.type === "button" && node.children.includes("Desa")).props.onClick();
  rendered = nodes(render());
  assert.ok(rendered.some((node) => node.type === "p" && node.children.join("").includes("patch rebutjat (level-in-use fast)")), "Host invalid entries reach the page");
  assert.ok(!rendered.some((node) => node.children.includes("Desat.")), "a rejected save cannot report success");
  assert.equal(levelRouteField("fast").props.value, "custom/other/model", "local edits survive a rejected save");
  assert.ok(rendered.some((node) => node.props?.["aria-label"] === "Elimina el nivell fast" && node.props.disabled === true), "role guard survives a rejected save");
  rejectSave = false;
  rendered = nodes(render());
  rendered.find((node) => node.type === "select" && node.props["aria-label"] === "Nivell del rol: impl")
    .props.onChange({ target: { value: "flash" } });
  rendered = nodes(render());
  const releasedDelete = rendered.find((node) => node.props?.["aria-label"] === "Elimina el nivell fast");
  assert.equal(releasedDelete.props.disabled, false, "reassigning the role releases the level");
  releasedDelete.props.onClick();
  rendered = nodes(render());
  assert.ok(!rendered.some((node) => node.props?.["aria-label"] === "Ruta del nivell: fast"), "the released level is removed");
  await nodes(render()).find((node) => node.type === "button" && node.children.includes("Desa")).props.onClick();
  assert.deepEqual(posted.patch.customLevels, { deep: "opencode-go/extra" }, "removal persists as a full replacement");
  assert.deepEqual(posted.patch.roles, { impl: "flash" }, "the reassigned role persists");
  await settle();
  rendered = nodes(render());
  rendered.find((node) => node.props?.["aria-label"] === "Elimina el rol impl").props.onClick();
  rendered = nodes(render());
  assert.ok(!rendered.some((node) => node.props?.["aria-label"] === "Nivell del rol: impl"), "roles can be removed");
  await nodes(render()).find((node) => node.type === "button" && node.children.includes("Desa")).props.onClick();
  assert.deepEqual(posted.patch.roles, {}, "an empty role map clears the section");
  await settle();
  failSave = true;
  rendered = nodes(render());
  await rendered.find((node) => node.type === "button" && node.children.includes("Desa")).props.onClick();
  rendered = nodes(render());
  assert.ok(rendered.some((node) => node.children.includes("simulated disk full")), "client displays persistence failure");
  assert.ok(!rendered.some((node) => node.children.includes("Desat.")), "client must not display saved after failure");
  failSave = false;
  rendered = nodes(render());
  assert.ok(!rendered.some((node) => node.type === "li" && node.children.join("").includes("Unavailable catalog (broken)")), "a provider that advertises no model is hidden from the catalog list");
  assert.ok(rendered.some((node) => node.type === "p" && node.children.join("").includes("Proveïdors no configurats ocults")), "the page reports how many providers were hidden");
  // Shipped levels are select-only now: the route lives in the option label, and a
  // saved route the catalog no longer lists must stay selectable (flagged), not be
  // dropped on the next save.
  assert.ok(!rendered.some((node) => node.type === "input" && node.props?.["aria-label"] === "flash — provider/model"), "shipped levels no longer carry a route text box");
  rendered.find((node) => node.type === "select" && node.props["aria-label"] === "Catàleg de models: flash")
    .props.onChange({ target: { value: "custom/private/unlisted" } });
  rendered = nodes(render());
  const flashSelect = rendered.find((node) => node.type === "select" && node.props["aria-label"] === "Catàleg de models: flash");
  assert.equal(flashSelect.props.value, "custom/private/unlisted", "the unlisted saved route stays selected");
  assert.ok(flashSelect.children.some((option) => option.props.value === "custom/private/unlisted" && option.children.join("").includes("no verificat")), "and is offered flagged instead of vanishing");
  assert.equal(rendered.find((node) => node.type === "button" && node.children.includes("Desa")).props.disabled, false, "unlisted custom routes remain selectable");
  flashSelect.props.onChange({ target: { value: "invalid route" } });
  rendered = nodes(render());
  assert.equal(rendered.find((node) => node.type === "button" && node.children.includes("Desa")).props.disabled, true, "malformed routes cannot be saved");
  await request(ROUTES.config, { patch: { levels: { flash: "dormant/m" } } });
  const verificationIndex = state.findIndex((value) => value?.providers) + 1;
  for (const [reason, ok, marker, className] of [
    ["catalog-unavailable", false, "?", ""],
    ["unknown-provider", false, "?", ""],
    ["not-registered", false, "?", ""],
    ["unknown-model", false, "✗", "sr-bad"],
    ["ok", true, "✓", "sr-ok"],
    ["unexpected-reason", false, "?", ""],
  ]) {
    state[verificationIndex] = { results: [{ level: "flash", route: "custom/org/model", reason, ok }] };
    rendered = nodes(render());
    const listRow = rendered.find((node) => node.type === "li" && node.children.some((text) => typeof text === "string" && text.includes("flash custom/org/model —")));
    assert.ok(listRow, "actual verification list renders " + reason);
    assert.equal(listRow.children[0].slice(0, 1), marker, "verification list marker for " + reason);
    assert.equal(listRow.props.className, className, "verification list color for " + reason);
    if (marker === "?") assert.ok(!listRow.children[0].includes("existeix"), "uncertain reason cannot claim existence");
    const compact = rendered.find((node) => node.type === "span" && node.props.title && node.children.includes(marker));
    assert.ok(compact, "compact and list share marker for " + reason);
    assert.equal(compact.props.className, className, "compact and list share color for " + reason);
  }
  const originalProviders = llm.listProviders;
  for (const discovery of [() => { throw new Error("provider discovery failed"); }, undefined, () => undefined, () => null]) {
    llm.listProviders = discovery;
    apply(ctx, { levels: { flash: "dormant/m" } });
    const uncertain = await request(ROUTES.catalog);
    const dormant = uncertain.catalog.providers.find((provider) => provider.provider === "dormant");
    assert.equal(dormant.registered, null, "failed or missing discovery must not assert non-registration");
    assert.equal(dormant.catalogStatus, "unavailable");
    assert.equal(uncertain.verification.results.find((row) => row.route === "dormant/m").reason, "catalog-unavailable");
    const result = await command({ rawInput: "verify" });
    assert.match(result.text, /catàleg no disponible/);
    assert.ok(!result.text.includes("proveïdor no registrat"));
    const catalogIndex = state.findIndex((value) => value?.providers);
    state[catalogIndex] = uncertain.catalog;
    state[catalogIndex + 1] = uncertain.verification;
    rendered = nodes(render());
    assert.ok(rendered.some((node) => node.props.title === "catàleg no disponible" && node.children.includes("?")), "UI verification must not mark uncertainty as confirmed absence");
    assert.ok(!rendered.some((node) => node.type === "li" && node.children.join("").includes("no registrat")), "UI must never claim non-registration from failed discovery");
    assert.ok(rendered.some((node) => node.type === "p" && node.children.join("").includes("Proveïdors no configurats ocults")), "hidden providers are reported by count instead of asserted non-registered");
  }
  llm.listProviders = originalProviders;
  const fallback = { ...ctx, get: (key) => key === "llm" ? { listProviders: llm.listProviders, listModels: llm.listModels } : null };
  apply(fallback);
  assert.equal((await request(ROUTES.catalog)).catalog.providers.length, 4, "active providers do not need configurable directory");
  // Writing member routes into the agent-teams row is opt-in and additive.
  let wroteTeams = null;
  const teamsRow = { options: { id: "agent-teams", config: { profiles: { ship: { members: [{ name: "alice", role: "reviewer" }] } } } } };
  const teamsEditor = {
    entries: () => [teamsRow],
    edit: async (entry, update) => { wroteTeams = update(entry.options.config); entry.options.config = wroteTeams; },
  };
  const teamsCtx = {
    ...ctx,
    get: (key) => key === "configEditor" ? teamsEditor : key === "settings" ? { describe: () => [
      { ns: "subagent-model-selection-settings", value: { enabled: false, allowedModels: [] } },
      { ns: "agent-teams", value: teamsRow.options.config },
    ] } : null,
  };
  apply(teamsCtx, { roles: { reviewer: "premium" }, manageTeams: true });
  const wrote = await request(ROUTES.teams, { profile: "ship" });
  assert.equal(wrote.ok, true, "the write route answers ok");
  assert.equal(wrote.written, 1, "one declared member carries a route");
  assert.deepEqual(wroteTeams.profiles.ship.members, [{ name: "alice", role: "reviewer", provider: "opencode-go", model: "kimi-k3" }], "the declared member keeps its role and gains the route");
  apply(teamsCtx, { roles: { reviewer: "premium" }, manageTeams: false });
  const declined = await request(ROUTES.teams, { profile: "ship" }, 403);
  assert.equal(declined.code, "not-managed", "without manageTeams the row is never touched");
  // The routed roster block reads teams.plans. The fake React runs no effects, so
  // seed the teams slot directly, locating it by behaviour instead of hook order.
  const routedPlan = {
    source: "settings",
    profiles: [{ name: "ship", members: [{ name: "alice", role: "reviewer" }] }],
    roles: [],
    skipped: [],
    levels: LEVELS.slice(),
    plans: [{ profile: "ship", members: [{ name: "alice", role: "reviewer", level: "premium", route: "opencode-go/kimi-k3", reasoning_effort: null, source: "role" }], warnings: [] }],
  };
  let plansBlock = null;
  for (let index = 0; index < state.length; index += 1) {
    const previous = state[index];
    state[index] = routedPlan;
    cursor = 0;
    let block = null;
    try { block = nodes(page()).find((node) => node.props?.["data-subagent-routing-teams"] === "plans"); } catch { block = null; }
    state[index] = previous;
    if (block) { plansBlock = block; break; }
  }
  assert.ok(plansBlock, "the page renders the routed roster block from teams.plans");
  assert.ok(nodes(plansBlock).some((node) => node.children?.includes("opencode-go/kimi-k3")), "the block shows the member route");
  assert.ok(nodes(plansBlock).some((node) => node.children?.includes("alice")), "the block shows the member name");
  assert.ok(nodes(plansBlock).some((node) => node.children?.includes("ruta per rol")), "the block names where the route came from");
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

// Reasoning effort: a per-level map that rides on the resolved route.
assert.equal(validEffort("low"), true);
assert.equal(validEffort("low_1"), true);
assert.equal(validEffort("Low"), false, "ids are lowercase tokens");
assert.equal(validEffort("has space"), false);
assert.equal(validEffort(""), false);

const withEfforts = normalizeConfig({ efforts: { flash: "low", strong: "high", premium: "max", cheap: "orphan" } });
assert.deepEqual(withEfforts.efforts, { flash: "low", strong: "high", premium: "max" }, "only known levels keep an effort");
assert.deepEqual(normalizeConfig({ efforts: { flash: "BAD EFFORT" } }).efforts, {}, "unsafe ids are dropped on read");
assert.deepEqual(normalizeConfig({ efforts: { flash: "" } }).efforts, {}, "an empty value means the model default");
assert.deepEqual(normalizeEfforts({ efforts: null }, new Set(LEVELS)), {}, "a malformed section reads empty");

assert.equal(effortOf(withEfforts, "strong"), "high");
assert.equal(effortOf(base, "strong"), null, "no configured effort is null");
assert.equal(resolvePreset(withEfforts, "explore").effort, "low");
assert.equal(resolvePreset(withEfforts, "review").effort, "max");
assert.equal(resolvePreset(base, "explore").effort, null);

const customEfforts = normalizeConfig({ customLevels: { cheap: "opencode-go/glm-5.3-flash" }, efforts: { cheap: "low" } });
assert.equal(customEfforts.efforts.cheap, "low", "custom levels carry efforts");
assert.equal(resolveRole({ ...customEfforts, roles: { scout: "cheap" } }, "scout").effort, "low");

// The map is a full-replacement section: a patch replaces it, it does not merge.
assert.deepEqual(mergeOverrides({ efforts: { flash: "low", strong: "high" } }, { efforts: { premium: "max" } }).efforts, { premium: "max" });
assert.deepEqual(mergeOverrides({ efforts: { flash: "low" } }, {}).efforts, { flash: "low" }, "an unrelated patch keeps the map");
assert.deepEqual(mergeOverrides({ efforts: { flash: "low" } }, { efforts: {} }).efforts, {}, "an empty patch clears the map");

assert.equal(validatePatch({ efforts: { flash: "low", strong: "" } }, base).ok, true, "a valid map passes and empty clears a level");
assert.deepEqual(validatePatch({ efforts: { nope: "low" } }, base).errors, [{ code: "dangling-level-reference", name: "nope" }], "an effort on an unknown level is rejected");
assert.deepEqual(validatePatch({ efforts: { flash: "Not Safe!" } }, base).errors, [{ code: "invalid-effort", name: "flash", target: "Not Safe!" }], "an unsafe id is rejected");
assert.equal(validatePatch({ efforts: [] }, base).ok, false, "a non-object section is rejected");
assert.equal(validatePatch({ efforts: null }, base).ok, false);
const dropsUsedLevel = validatePatch({ customLevels: {} }, { ...customEfforts, roles: {} });
assert.ok(dropsUsedLevel.errors.some((error) => error.code === "level-in-use" && error.name === "cheap" && error.referencedBy === "efforts"), "an effort keeps a custom level in use");

const effortTable = buildSkillTable(withEfforts);
assert.ok(effortTable.includes("| Tipus de tasca | Nivell | Effort | Ruta a passar al subagent |"), "the generated table has an Effort column");
assert.ok(effortTable.includes("| Explorar repo, cerca, lectura | flash | low | `opencode-go/deepseek-v4.1-flash` |"), "the row carries the effort");
assert.ok(buildSkillTable(base).includes("| Explorar repo, cerca, lectura | flash | — |"), "an unset effort renders as a dash");

// Agent Teams role import: discovery is pure and read-tolerant, and the plan
// never invents a role.
assert.equal(slugRoleName("  Review Lead  "), "review-lead", "spaces and case fold to a slug");
assert.equal(slugRoleName("Revisió de codi"), "revisi-de-codi", "non-ASCII characters become one hyphen run");
assert.equal(slugRoleName("café ☕ x"), "caf-x", "an accent and a symbol share one hyphen run");
assert.equal(slugRoleName("--Plan---Lead--"), "plan-lead", "repeated and edge hyphens collapse");
assert.equal(slugRoleName("a".repeat(70)), "a".repeat(64), "a slug is cut at 64 characters");
const truncatedEdge = slugRoleName("a".repeat(63) + " b");
assert.equal(truncatedEdge.length, 63, "truncation never leaves a trailing hyphen");
assert.ok(!truncatedEdge.endsWith("-"));
assert.equal(slugRoleName(""), null, "an empty role has no id");
assert.equal(slugRoleName("   "), null);
assert.equal(slugRoleName("--"), null, "hyphens alone have no id");
assert.equal(slugRoleName("42abc"), null, "an id must start with a lowercase letter");
assert.equal(slugRoleName(null), null);
assert.equal(slugRoleName(42), null);

const discovered = teamRolesFromProfiles({
  alpha: { members: [
    { name: "a", role: "Review Bot" },
    { name: "b", role: "review   bot" },
    { name: "c", role: "" },
    { name: "d" },
    { name: "e", role: "42" },
    { name: "f", role: "constructor" },
    { name: "g", role: "review" },
  ] },
  beta: { members: [{ role: "Review Bot" }, { role: "Planner" }] },
  broken: { members: "nope" },
  missing: null,
});
assert.deepEqual(discovered.roles, [
  { name: "planner", sources: [{ profile: "beta", role: "Planner" }] },
  { name: "review-bot", sources: [
    { profile: "alpha", role: "Review Bot" },
    { profile: "alpha", role: "review   bot" },
    { profile: "beta", role: "Review Bot" },
  ] },
], "one role per normalized name, with every source kept");
assert.deepEqual(discovered.skipped.map((row) => row.reason), [
  "empty-role", "empty-role", "invalid-name", "reserved-name", "builtin-collision",
], "every rejected declaration carries its reason");
assert.deepEqual(discovered.skipped.at(-1), { profile: "alpha", role: "review", reason: "builtin-collision" }, "a built-in task kind cannot be imported as a role");
assert.deepEqual(teamRolesFromProfiles(null), { roles: [], skipped: [] }, "no profiles reads empty");
assert.deepEqual(teamRolesFromProfiles([]), { roles: [], skipped: [] });
assert.deepEqual(teamRolesFromProfiles({ alpha: { members: "nope" } }), { roles: [], skipped: [] }, "a profile without members reads empty");

assert.equal(suggestRoleLevel("reviewer"), "premium");
assert.equal(suggestRoleLevel("QA engineer"), "premium");
assert.equal(suggestRoleLevel("tester"), "premium");
assert.equal(suggestRoleLevel("security audit"), "premium");
assert.equal(suggestRoleLevel("planner"), "strong");
assert.equal(suggestRoleLevel("architect"), "strong");
assert.equal(suggestRoleLevel("designer"), "strong");
assert.equal(suggestRoleLevel("debugger"), "strong");
assert.equal(suggestRoleLevel("refactorer"), "strong");
assert.equal(suggestRoleLevel("migration"), "strong");
assert.equal(suggestRoleLevel("researcher"), "flash");
assert.equal(suggestRoleLevel("explorer"), "flash");
assert.equal(suggestRoleLevel("docs"), "flash");
assert.equal(suggestRoleLevel("data"), "flash");
assert.equal(suggestRoleLevel("analyst"), "flash");
assert.equal(suggestRoleLevel("writer"), "flash");
assert.equal(suggestRoleLevel("captain"), "strong", "an unknown role defaults to strong");
assert.equal(suggestRoleLevel(""), "strong");
assert.equal(suggestRoleLevel(null), "strong");

const plan = roleImportPlan({ roles: { review: "premium" } }, [
  { name: "review", sources: [{ profile: "captain", role: "Review" }] },
  { name: "review-bot", sources: [{ profile: "worker", role: "Review Bot" }] },
  "docs",
]);
assert.deepEqual(plan, [
  { name: "review", configured: "premium", suggested: "premium", source: "configured", sources: [{ profile: "captain", role: "Review" }] },
  { name: "review-bot", configured: null, suggested: "premium", source: "new", sources: [{ profile: "worker", role: "Review Bot" }] },
  { name: "docs", configured: null, suggested: "flash", source: "new", sources: [] },
], "configured roles keep their level; new roles carry the suggestion");
assert.deepEqual(roleImportPlan({ roles: null }, ["quality"]), [
  { name: "quality", configured: null, suggested: "strong", source: "new", sources: [] },
], "a malformed roles section makes every role new");
assert.deepEqual(roleImportPlan(null, null), [], "no config and no roles plans nothing");
assert.deepEqual(roleImportPlan({}, [{ name: "" }]), [], "a nameless discovery is ignored");

// Panel language: read-tolerant default "auto", strict on write.
assert.equal(normalizeLanguage("auto"), "auto");
assert.equal(normalizeLanguage("ca"), "ca");
assert.equal(normalizeLanguage("en"), "en");
for (const value of ["AUTO", "Ca", "", " zh ", "zh", "fr", null, undefined, 42, ["ca"], { language: "ca" }]) {
  assert.equal(normalizeLanguage(value), "auto", "unknown language degrades to auto: " + JSON.stringify(value));
}
assert.equal(normalizeConfig({}).language, "auto", "the language default is auto");
assert.equal(normalizeConfig({ language: "ca" }).language, "ca");
assert.equal(normalizeConfig({ language: "xx" }).language, "auto", "a malformed language reads as auto");

assert.equal(mergeOverrides({}, { language: "en" }).language, "en", "an override carries its language");
assert.equal(mergeOverrides({ language: "ca" }, { enabled: false }).language, "ca", "an unrelated override keeps the declared language");
assert.equal(mergeOverrides({ language: "ca" }, { language: "en" }).language, "en", "the override wins");
assert.equal(mergeOverrides({ language: "ca" }, { language: "xx" }).language, "auto", "an unknown override language degrades to auto");
assert.equal(mergeOverrides({ language: "en" }, {}).language, "en", "no override keeps the declared language");
assert.equal(mergeOverrides({ language: "ca" }, { language: undefined }).language, "auto", "a present language key wins even when undefined (presence semantics)");

assert.equal(validatePatch({ language: "auto" }, base).ok, true);
assert.equal(validatePatch({ language: "ca" }, base).ok, true);
assert.equal(validatePatch({ language: "en" }, base).ok, true);
assert.equal(validatePatch({ enabled: true }, base).ok, true, "a patch without language stays valid");
assert.deepEqual(validatePatch({ language: "xx" }, base).errors, [{ code: "invalid-language", name: "xx" }], "an unknown language is refused on write");

console.log("config-smoke: 12 groups ok");
