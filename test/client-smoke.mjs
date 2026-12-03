import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The client bundle has no module exports, so this test loads it the way the
// web shell does — a __ModuleLoader__ that hands the factory its `require` —
// and drives it through a fake React and a fake Cordis context. No DOM, no
// browser, no network: the composer badge, its kind menu and its registration
// contract are pinned by the pure functions the bundle exposes for testing.

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, "..", "lib", "client.js"), "utf8");
const manifest = JSON.parse(readFileSync(join(here, "..", "package.json"), "utf8"));

let loaded = null;
globalThis.window = { __ModuleLoader__: { load: (definition) => { loaded = definition; } } };
new Function(source)();
assert.ok(loaded && typeof loaded.factory === "function", "bundle registers a factory");
assert.equal(loaded.id, manifest.name, "bundle registers under the manifest package name");

// --- fake React -------------------------------------------------------------

function createElement(type, props, ...children) {
  return { type, props: props || {}, children };
}

/** The hook slate of one component instance; `index` resets per render. */
const hooks = { index: 0, states: [], effects: [] };

const React = {
  createElement,
  useState(initial) {
    const at = hooks.index++;
    if (!(at in hooks.states)) hooks.states[at] = typeof initial === "function" ? initial() : initial;
    return [hooks.states[at], (next) => {
      hooks.states[at] = typeof next === "function" ? next(hooks.states[at]) : next;
    }];
  },
  useEffect(effect) { hooks.effects.push(effect); },
  useRef(initial) {
    const at = hooks.index++;
    if (!(at in hooks.states)) hooks.states[at] = { current: initial ?? null };
    return hooks.states[at];
  },
  useCallback(fn) { return fn; },
  useMemo(fn) { return fn(); },
};

/** Render a component once with a fresh hook index; effects are not flushed. */
function renderOnce(Component, props) {
  hooks.index = 0;
  return Component(props);
}

const plugin = loaded.factory((name) => {
  if (name === "react") return React;
  throw new Error("unexpected require: " + name);
});

assert.equal(typeof plugin.apply, "function", "client entry exposes apply");
assert.ok(plugin.inject.includes("slots"), "entry injects the slots service");
assert.ok(plugin.inject.includes("locale"), "entry injects the locale service");

// --- registration contract --------------------------------------------------

function fakeContext(overrides = {}) {
  const injected = [];
  const registered = [];
  const ctx = {
    locale: { register: () => () => {}, bind: () => (text) => text },
    effect: (fn) => {
      const dispose = fn();
      return () => { if (typeof dispose === "function") dispose(); };
    },
    slots: {
      inject(name, factory) { injected.push(name); return factory(); },
      register(options, Component) { registered.push({ options, Component }); return () => {}; },
    },
  };
  return { ctx: { ...ctx, ...overrides }, injected, registered };
}

/** Apply the bundle to a fake context and return the composer occupant. */
function composerOccupant(overrides) {
  const { ctx, injected, registered } = fakeContext(overrides);
  plugin.apply(ctx);
  return {
    injected,
    registered,
    Component: registered.find((row) => row.options.name === "conversation.input.left")?.Component,
  };
}

{
  const { injected, registered, Component } = composerOccupant();
  assert.ok(injected.includes("conversation.input.left"), "indicator targets the composer tool row");
  const composer = registered.find((row) => row.options.name === "conversation.input.left");
  assert.ok(composer, "composer slot was registered");
  assert.equal(composer.options.id, "subagent-routing", "own cell id, so no shipped control is shadowed");
  assert.equal(composer.options.order, 20, "order stays stable");
  assert.equal(typeof Component, "function", "a component is registered");
  assert.equal(Component.test.SLOT, "conversation.input.left");
}

{
  // A Host without the composer slot (older build, or a composer takeover) must
  // cost this registration only: no throw, and the settings pages still work.
  const { registered } = composerOccupant({ slots: { inject: () => { throw new Error("slot not declared"); }, register: () => {} } });
  assert.equal(registered.length, 0, "nothing registers when the slot is absent");
}

// --- state and kind mapping -------------------------------------------------

const {
  deriveIndicator, indicatorText, renderIndicator, renderMenuRows, menuTarget,
  presetsOf, presetBody, configuredProviders, catalogRoutes, modelGroups, modelEfforts, composerTop,
  effortOptions, themeIsDark, selectTheme, MANUAL_EFFORTS, isOutside, EDITOR_SELECTOR,
  ensureStyle, STYLE_ID, KIND_ICONS, KIND_LABEL, indicatorStore,
  MENU_ID, MENU_MAX_HEIGHT, MENU_MAX_WIDTH, MENU_MARGIN,
} = composerOccupant().Component.test;

const tr = (text) => text;
const KINDS = ["explore", "implement", "test", "refactor", "debug", "plan", "review", "migrate"];

const enabledBody = {
  ok: true,
  config: {
    enabled: true,
    levels: { flash: "opencode-go/deepseek-v4.1-flash", strong: "opencode-go/deepseek-v4-pro", premium: "opencode-go/kimi-k3" },
    presets: { explore: "flash", implement: "flash", test: "flash", refactor: "strong", debug: "strong", plan: "strong", review: "premium", migrate: "premium" },
    customLevels: {},
    roles: {},
  },
};

const on = deriveIndicator(enabledBody);
assert.equal(on.status, "on", "enabled config is the on state");
assert.deepEqual(on.levels.map((row) => row.level), ["flash", "strong", "premium"], "the three shipped levels, in order");
assert.deepEqual(on.kinds.map((row) => row.kind), KINDS, "every kind is listed, in the table's order");
assert.deepEqual(on.kinds[0], { kind: "explore", level: "flash", route: "opencode-go/deepseek-v4.1-flash", effort: "" }, "kind resolves through its preset level to a route");
assert.deepEqual(on.kinds[6], { kind: "review", level: "premium", route: "opencode-go/kimi-k3", effort: "" }, "review maps to premium");
assert.equal(on.kinds.length, 8, "eight rows, one per kind");

const custom = deriveIndicator({
  ok: true,
  config: {
    ...enabledBody.config,
    customLevels: { cheap: "opencode-go/glm-5.3-flash", free: "" },
    presets: { ...enabledBody.config.presets, test: "cheap" },
  },
});
assert.deepEqual(custom.custom, [{ level: "cheap", route: "opencode-go/glm-5.3-flash", effort: "" }], "valid custom levels join the label");
assert.deepEqual(custom.kinds[2], { kind: "test", level: "cheap", route: "opencode-go/glm-5.3-flash", effort: "" }, "a preset may point at a custom level");

const missingRoute = deriveIndicator({ ok: true, config: { ...enabledBody.config, levels: {}, customLevels: {} } });
assert.equal(missingRoute.kinds[0].route, "", "a level without a route yields an empty route, never a crash");

const off = deriveIndicator({ ok: true, config: { ...enabledBody.config, enabled: false } });
assert.equal(off.status, "off", "disabled is the off state, not an empty render");
assert.equal(off.kinds.length, 8, "the off state still lists the table");

const unavailable = deriveIndicator(null);
assert.equal(unavailable.status, "unavailable", "no payload is unavailable");
assert.deepEqual(unavailable, { status: "unavailable", levels: [], custom: [] }, "unavailable carries no routes");

// --- icon mapping -----------------------------------------------------------

assert.deepEqual(Object.keys(KIND_ICONS).sort(), [...KINDS].sort(), "every kind has its own micro icon");
const signatures = new Set();
for (const kind of KINDS) {
  assert.ok(KIND_LABEL[kind], "kind " + kind + " has a dictionary key");
  const paths = KIND_ICONS[kind];
  assert.ok(Array.isArray(paths) && paths.length > 0, "kind " + kind + " has drawing paths");
  assert.ok(paths.every((d) => typeof d === "string" && d.length > 4), "kind " + kind + " paths are real path data");
  signatures.add(paths.join("|"));
}
assert.equal(signatures.size, KINDS.length, "the eight icons are distinct");

// --- placement --------------------------------------------------------------

const badgeRect = { top: 700, bottom: 726, left: 320, right: 342 };
const composerCardTop = 640;   // the composer card starts well above the badge
const viewport = { width: 1280, height: 800 };
const cardHeight = 300;
const up = menuTarget(badgeRect, composerCardTop, cardHeight, viewport);
assert.equal(up.placement, "up", "a bottom composer opens the card upward");
assert.equal(up.top, composerCardTop - cardHeight - MENU_MARGIN, "the card bottom clears the whole composer card, not just the badge");
assert.equal(up.left, 320, "the card's left edge lines up with the badge");
assert.equal(up.width, MENU_MAX_WIDTH);
assert.ok(MENU_MAX_WIDTH >= 300 && MENU_MAX_WIDTH <= 340, "a compact 300-340px card");
assert.ok(up.maxHeight <= MENU_MAX_HEIGHT, "height is capped");

// The shipped shell hashes its class names, so the composer card is found
// structurally: the nearest ancestor that contains the composer editor.
const editorCard = {
  querySelector: (selector) => (selector === EDITOR_SELECTOR ? { tag: "textarea" } : null),
  getBoundingClientRect: () => ({ top: composerCardTop }),
  parentElement: { querySelector: () => null, getBoundingClientRect: () => ({ top: 600 }), parentElement: null },
};
const rowNode = { querySelector: () => null, getBoundingClientRect: () => ({ top: 780 }), parentElement: editorCard };
const toolsNode = { querySelector: () => null, getBoundingClientRect: () => ({ top: 800 }), parentElement: rowNode };
const badgeNode = { querySelector: () => null, getBoundingClientRect: () => ({ top: badgeRect.top }), parentElement: toolsNode };
assert.equal(composerTop(badgeNode), composerCardTop, "the floor is the composer card found through its editor, not a data attribute");
const noEditor = { querySelector: () => null, getBoundingClientRect: () => ({ top: badgeRect.top }), parentElement: null };
assert.equal(composerTop(noEditor), badgeRect.top, "no editor anywhere falls back to the badge top");
assert.equal(composerTop(null), 0, "a detached badge has no floor");

// Outside-click routing: the badge and the portalled card both count as inside.
const inner = { id: "inner" };
const insideRoot = { contains: (target) => target === inner };
assert.equal(isOutside({ target: inner }, insideRoot, null), false, "a click on the badge is inside");
assert.equal(isOutside({ target: inner }, null, insideRoot), false, "a click on the portalled card is inside");
assert.equal(isOutside({ target: { id: "elsewhere" } }, insideRoot, insideRoot), true, "a click elsewhere is outside");
assert.equal(isOutside({}, insideRoot, insideRoot), false, "an event without a target never closes the card");

const clamped = menuTarget({ top: 700, bottom: 726, left: 1240, right: 1262 }, composerCardTop, cardHeight, viewport);
assert.equal(clamped.left, viewport.width - MENU_MAX_WIDTH - MENU_MARGIN, "the far edge is clamped inside the viewport");
assert.ok(clamped.left + clamped.width <= viewport.width - MENU_MARGIN);

const flipped = menuTarget({ top: 20, bottom: 46, left: 100, right: 122 }, 10, cardHeight, viewport);
assert.equal(flipped.placement, "down", "no room above flips the card below");
assert.equal(flipped.top, 46 + MENU_MARGIN);
assert.ok(flipped.maxHeight <= MENU_MAX_HEIGHT);

// Every open is on-screen: first open with a notice shifting the card, rapid
// close/reopen cycles, scrolled containers and both window sizes.
for (const size of [{ width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
  for (let cycle = 0; cycle < 6; cycle += 1) {
    const floor = 600 - cycle * 7;                       // notice present/dismissed moves the card
    const badge = { top: 690 + cycle, bottom: 716 + cycle, left: 120 + cycle * 90, right: 142 + cycle * 90 };
    const height = 260 + cycle * 15;
    const target = menuTarget(badge, floor, height, size);
    const renderedHeight = Math.min(height, target.maxHeight);
    assert.ok(target.left >= MENU_MARGIN, "left stays on-screen at " + size.width + " cycle " + cycle);
    assert.ok(target.top >= MENU_MARGIN, "top stays on-screen at " + size.width + " cycle " + cycle);
    assert.ok(target.left + target.width <= size.width - MENU_MARGIN, "right edge stays on-screen");
    assert.ok(target.top + renderedHeight <= size.height - MENU_MARGIN, "bottom edge stays on-screen");
    assert.ok(target.top + renderedHeight <= Math.min(floor, badge.top) - MENU_MARGIN + 0.5, "the card clears the composer card on every open");
  }
}

// A zero/negative floor can never push the card below the badge itself.
const staleFloor = menuTarget(badgeRect, 0, cardHeight, viewport);
assert.equal(staleFloor.top, menuTarget(badgeRect, badgeRect.top, cardHeight, viewport).top, "a missing floor falls back to the badge top");

// --- menu rows --------------------------------------------------------------

const rows = renderMenuRows(on, tr);
assert.equal(rows.type, "ul", "the menu carries a list");
assert.equal(rows.children.length, 8, "one row per kind");
const firstRow = rows.children[0];
assert.equal(firstRow.props["data-kind"], "explore", "rows are addressable by kind");
assert.equal(firstRow.children[0].props.className, "sr-menu-icon");
assert.equal(firstRow.children[0].children[0].type, "svg", "each row leads with its micro icon");
assert.equal(firstRow.children[0].children[0].props.width, 13, "the icon is a 13px micro glyph");
assert.equal(firstRow.children[1].children[0], "explorar", "the kind label goes through the dictionary");
assert.equal(firstRow.children[2].children[0], "opencode-go/deepseek-v4.1-flash", "the row shows the route of its current level");

const firstSelect = firstRow.children[3];
assert.equal(firstSelect.type, "select", "every row carries a level selector");
assert.equal(firstSelect.props.value, "flash", "the selector starts on config.presets[kind]");
assert.equal(firstSelect.props.className, "sr-menu-select");
assert.ok(firstSelect.props["aria-label"].includes("explorar"), "the selector is labelled with its kind");
assert.deepEqual(firstSelect.children.map((option) => option.props.value), ["flash", "strong", "premium"], "the shipped levels are offered");
assert.equal(firstSelect.children[0].children[0], "Flash — opencode-go/deepseek-v4.1-flash", "options carry level and resolved route");
assert.equal(firstSelect.children[2].children[0], "Premium — opencode-go/kimi-k3");

const drafted = renderMenuRows(on, tr, { draft: { test: "premium" } });
const testRow = drafted.children[2];
assert.equal(testRow.props["data-kind"], "test");
assert.equal(testRow.children[3].props.value, "premium", "the draft drives the selector");
assert.equal(testRow.children[2].children[0], "opencode-go/kimi-k3", "the route hint follows the draft");

const lockedRows = renderMenuRows(on, tr, { disabled: true });
assert.equal(lockedRows.children[0].children[3].props.disabled, true, "the selectors lock while saving");

assert.ok(renderMenuRows(off, tr).children.every((row) => row.children[2].children[0].length > 0), "the off menu still shows routes");

// --- preset draft -> patch body --------------------------------------------

const basePresets = presetsOf(on);
assert.deepEqual(basePresets, {
  explore: "flash", implement: "flash", test: "flash",
  refactor: "strong", debug: "strong", plan: "strong",
  review: "premium", migrate: "premium",
}, "the base table is read from the snapshot");

const savedBody = presetBody({ test: "strong", review: "flash" }, on);
assert.deepEqual(Object.keys(savedBody), ["patch"], "the body is a patch");
assert.deepEqual(savedBody.patch.presets, { ...basePresets, test: "strong", review: "flash" }, "touched rows change, the rest keep their level");
assert.equal(savedBody.patch.presets.explore, "flash", "an untouched row is never guessed");

assert.deepEqual(presetBody({}, on).patch.presets, basePresets, "an empty draft posts the current table");
assert.deepEqual(presetBody({}, off).patch.presets, basePresets, "the off state posts the same table");
assert.deepEqual(Object.keys(presetBody({ nope: "flash" }, on).patch.presets).sort(), [...KINDS].sort(), "only the eight kinds are posted");
assert.equal(presetBody({ test: "cheap" }, custom).patch.presets.test, "cheap", "a custom level passes through");

// --- provider filter --------------------------------------------------------

const catalog = {
  providers: [
    { provider: "opencode-go", displayName: "OpenCode", registered: true, catalogStatus: "available", models: [{ id: "a", name: "Model A" }, { id: "b" }] },
    { provider: "kimi", displayName: "Kimi", registered: false, catalogStatus: "unavailable", models: [] },
    { provider: "empty", displayName: "Empty", registered: true, catalogStatus: "available", models: [] },
    { provider: "unknown", displayName: "Unknown", catalogStatus: "unavailable", models: [] },
    { provider: "vision", displayName: "Vision", registered: true, catalogStatus: "available", models: [{ id: "v", name: "Vision V" }] },
  ],
};
const filtered = configuredProviders(catalog);
assert.deepEqual(filtered.providers.map((provider) => provider.provider), ["opencode-go", "vision"], "only a provider that advertises a model is shown; registered-but-empty, unregistered and unknown rows are hidden");
assert.equal(filtered.hidden, 3, "the hidden count covers empty catalogs too, so the absence is explained");

// The effort selector is driven by what the selected model advertises.
const effortCatalog = { providers: [{ provider: "p", registered: true, models: [
  { id: "m", efforts: [{ id: "low", name: "Low" }, { id: "high" }], defaultEffort: "low" },
] }] };
const advice = modelEfforts(effortCatalog, "p/m");
assert.deepEqual(advice.efforts, [{ id: "low", name: "Low" }, { id: "high", name: "high" }], "an unnamed effort falls back to its id");
assert.equal(advice.defaultEffort, "low");
assert.deepEqual(modelEfforts({ providers: [] }, "p/m"), { efforts: [], defaultEffort: null }, "a missing catalog degrades to the model default");
assert.deepEqual(modelEfforts(null, ""), { efforts: [], defaultEffort: null });

// The menu shows the effort a kind resolves to.
const withEfforts = deriveIndicator({ ok: true, config: { ...enabledBody.config, efforts: { flash: "low", strong: "high", premium: "max" } } });
assert.equal(withEfforts.kinds[0].effort, "low");
assert.equal(renderMenuRows(withEfforts, tr).children[0].children[2].children[0], "opencode-go/deepseek-v4.1-flash · low", "the row hint carries the effort");
assert.equal(renderMenuRows(on, tr).children[0].children[2].children[0], "opencode-go/deepseek-v4.1-flash", "no configured effort adds no suffix");
assert.deepEqual(catalogRoutes(catalog), ["opencode-go/a", "opencode-go/b", "vision/v"], "the datalist drops hidden providers but keeps every advertised model");
const groups = modelGroups(catalog);
assert.equal(groups.length, 2, "the pickers only group providers with models");
assert.equal(groups[0].props.label, "OpenCode (opencode-go)");
assert.equal(groups[1].props.label, "Vision (vision)");
const closedLabel = groups[1].children[0].children[0];
assert.equal(closedLabel, "Vision V — vision/v", "the closed select label carries the provider/model route");
assert.deepEqual(configuredProviders({ providers: [] }), { providers: [], hidden: 0 }, "an empty catalog is not an error");
assert.deepEqual(configuredProviders(null), { providers: [], hidden: 0 });

// --- effort options and popup theme ----------------------------------------

const advertised = { efforts: [{ id: "low", name: "Low" }, { id: "high", name: "High" }], defaultEffort: "low" };
const advertisedOptions = effortOptions(advertised, "high", tr);
assert.equal(advertisedOptions[0].value, "", "Default is always the first option");
assert.equal(advertisedOptions[0].label, "Per defecte del model (low)", "Default names the model default when the catalog knows it");
assert.deepEqual(advertisedOptions.slice(1).map((option) => option.value), ["low", "high"], "every advertised effort is offered");
assert.equal(advertisedOptions[2].label, "High — high", "an option reads name — id");
assert.equal(advertisedOptions.some((option) => option.unverified), false, "advertised efforts are verified");

const fallbackOptions = effortOptions({ efforts: [], defaultEffort: null }, "", tr);
assert.deepEqual(fallbackOptions.map((option) => option.value), ["", ...MANUAL_EFFORTS], "a catalog without efforts still offers a choosable level");
assert.equal(fallbackOptions[1].label, "low (no verificat)", "fallback levels are flagged unverified");
assert.ok(fallbackOptions.slice(1).every((option) => option.unverified), "the whole fallback is unverified");

const savedOnly = effortOptions({ efforts: [], defaultEffort: null }, "x-high", tr);
assert.equal(savedOnly.at(-1).value, "x-high", "a saved value stays selectable");
assert.equal(savedOnly.at(-1).unverified, true, "and is flagged unverified");
const savedUnadvertised = effortOptions(advertised, "max", tr);
assert.equal(savedUnadvertised.at(-1).value, "max", "a saved value the model no longer advertises is kept");
assert.equal(savedUnadvertised.filter((option) => option.value === "high").length, 1, "no duplicate option for an advertised id");
const duplicates = effortOptions({ efforts: [{ id: "low" }, { id: "low", name: "Low again" }], defaultEffort: null }, "", tr);
assert.equal(duplicates.filter((option) => option.value === "low").length, 1, "advertised duplicates collapse");

const fakeDoc = (opts) => ({
  body: { hasAttribute: (name) => opts.body === true && name === "data-ds-dark-theme" },
  documentElement: { hasAttribute: () => false },
  defaultView: {
    getComputedStyle: () => ({ colorScheme: opts.scheme || "" }),
    matchMedia: () => ({ matches: opts.media === true }),
  },
});
assert.equal(themeIsDark(fakeDoc({ body: true })), true, "the body attribute marks dark");
assert.equal(themeIsDark(fakeDoc({ body: false, scheme: "dark" })), true, "the computed color-scheme on <html> marks dark");
assert.equal(themeIsDark(fakeDoc({ body: false, scheme: "light", media: true })), true, "the UA preference is the last resort");
assert.equal(themeIsDark(fakeDoc({ body: false, scheme: "light", media: false })), false);
assert.equal(themeIsDark(null), false, "no document reads as light");
assert.deepEqual(selectTheme(fakeDoc({ body: true })), {
  colorScheme: "dark", optionStyle: { backgroundColor: "#2c2c2e", color: "#f9fafb" },
}, "a dark document gets dark popup tokens");
assert.equal(selectTheme(fakeDoc({ body: false })).colorScheme, "light", "a light document gets light popup tokens");
assert.equal(selectTheme(null).colorScheme, "light");

// --- outside pointerdown closes the panel -----------------------------------

{
  const listeners = new Map();
  const bodyNode = { id: "body", contains: () => false };
  globalThis.document = {
    body: bodyNode,
    documentElement: { hasAttribute: () => false },
    head: { appendChild: () => {} },
    getElementById: () => null,
    createElement: () => ({ id: "", textContent: "" }),
    addEventListener: (type, fn) => { listeners.set(type, fn); },
    removeEventListener: (type) => { listeners.delete(type); },
  };
  globalThis.window.addEventListener = () => {};
  globalThis.window.removeEventListener = () => {};
  globalThis.window.requestAnimationFrame = (fn) => { fn(); return 1; };
  globalThis.window.cancelAnimationFrame = () => {};

  // Run the component's effects too, so its document listeners really register.
  const renderWithEffects = (Component, props) => {
    hooks.effects = [];
    hooks.index = 0;
    const tree = Component(props);
    for (const effect of hooks.effects) {
      const cleanup = effect();
      if (typeof cleanup === "function") hooks.effects.cleanups = (hooks.effects.cleanups || []).concat(cleanup);
    }
    return tree;
  };

  indicatorStore.snapshot = on;
  const component = composerOccupant().Component;
  const closedTree = renderWithEffects(component, { sessionId: "session-1" });
  closedTree.children[0].props.onClick();
  const openTree = renderWithEffects(component, { sessionId: "session-1" });
  assert.notEqual(openTree.children[1], null, "the panel is open after the trigger click");
  assert.equal(typeof listeners.get("pointerdown"), "function", "the outside listener is registered on the document");

  // A pointerdown on the page body must dismiss the card.
  listeners.get("pointerdown")({ target: bodyNode });
  const dismissed = renderWithEffects(component, { sessionId: "session-1" });
  assert.equal(dismissed.children[1], null, "a pointerdown outside closes the panel");

  globalThis.document = undefined;
}

// --- badge view -------------------------------------------------------------

assert.equal(renderIndicator(null, tr), null, "no snapshot renders nothing");

const closed = renderIndicator(on, tr, { open: false });
assert.equal(closed.props["data-subagent-routing"], "on", "the DOM state is addressable");
assert.equal(closed.props["data-open"], "false");
assert.equal(closed.children[1], null, "the menu is not mounted while closed");
const trigger = closed.children[0];
assert.equal(trigger.type, "button", "the badge is a real button");
assert.equal(trigger.props["aria-expanded"], false, "collapsed by default");
assert.equal(trigger.props["aria-controls"], MENU_ID, "the button names its menu");
assert.equal(trigger.props["aria-haspopup"], "true");
assert.ok(trigger.props["aria-label"].includes("opencode-go/kimi-k3"), "aria-label carries the routes");
assert.equal(trigger.children[0].type, "svg", "the plugin glyph leads the badge");
const bars = trigger.children[0].children.filter((child) => child.props.className?.includes("sr-ind-bar"));
assert.equal(bars.length, 3, "three level bars, as in the icon");
assert.ok(trigger.children[0].children.some((child) => child.props.className === "sr-ind-node"), "one route node");
assert.equal(trigger.children[1].props.className, "sr-ind-dot", "an at-a-glance state dot");

const opened = renderIndicator(on, tr, {
  open: true,
  layout: { placement: "up", left: 120, top: 160, width: MENU_MAX_WIDTH, maxHeight: 240 },
});
assert.equal(opened.children[0].props["aria-expanded"], true, "open state is announced");
const panel = opened.children[1];
assert.equal(panel.type, "div");
assert.equal(panel.props.id, MENU_ID);
assert.equal(panel.props.role, "dialog");
assert.equal(panel.props.tabIndex, -1, "the panel takes focus so Escape can return it");
assert.equal(panel.props.style.position, "fixed", "the card floats in viewport space");
assert.equal(panel.props.style.left, 120);
assert.equal(panel.props.style.top, 160, "the card is anchored by its computed top edge");
assert.equal(panel.props.style.width, MENU_MAX_WIDTH, "the fixed card width is applied inline");
assert.equal(panel.props.style.boxSizing, "border-box", "padding stays inside the 320px card");
assert.equal(panel.props.style.maxHeight, 240, "the measured cap is applied");
assert.equal(panel.children[1].children.length, 8, "the open menu lists all eight kinds");

const fallback = renderIndicator(on, tr, { open: true }).children[1];
assert.equal(fallback.props.style.visibility, "hidden", "before measurement the card is invisible, never in flow");
assert.equal(fallback.props.style.position, "fixed");

// The card is portalled into <body> so no transformed ancestor can drag it away.
const portals = [];
const portalled = renderIndicator(on, tr, {
  open: true,
  layout: { placement: "up", left: 120, top: 300, width: MENU_MAX_WIDTH, maxHeight: 240 },
  portal: (node) => { portals.push(node); return node; },
});
assert.equal(portals.length, 1, "the open card goes through the portal wrapper exactly once");
assert.equal(portals[0].props.id, MENU_ID, "the portalled node is the card");
assert.equal(portalled.children[1].props.id, MENU_ID);

const unavailableView = renderIndicator(unavailable, tr, { open: false });
assert.notEqual(unavailableView, null, "unavailable still renders a badge instead of vanishing");
assert.ok(unavailableView.children[0].props["aria-label"].includes("No disponible"));

// --- stylesheet injection stays current after a hot reload ------------------

{
  function fakeDocument(...nodes) {
    return {
      nodes,
      head: { appendChild(el) { nodes.push(el); } },
      getElementById(id) { return nodes.find((node) => node.id === id) ?? null; },
      createElement() { return { id: "", textContent: "" }; },
    };
  }

  const fresh = fakeDocument();
  globalThis.document = fresh;
  ensureStyle();
  assert.equal(fresh.nodes.length, 1, "one style element is injected");
  assert.equal(fresh.nodes[0].id, STYLE_ID);
  const css = fresh.nodes[0].textContent;
  assert.ok(css.includes(".sr-ind"), "badge rules ship in the stylesheet");
  assert.ok(css.includes(".sr-menu{"), "menu rules ship in the stylesheet");
  assert.ok(css.includes("position:fixed"), "the card floats");
  assert.ok(css.includes("list-style:none"), "the menu list has no bullets");
  assert.ok(css.includes("border-radius:12px"), "the card carries the usage-card radius");
  assert.ok(css.includes("box-shadow"), "the card carries a shadow");
  assert.ok(css.includes("body[data-ds-dark-theme] .sr-menu-select option"), "the native menu popup inherits the dark theme");
  assert.ok(css.includes("color-scheme:dark"), "the popup is told to use the dark scheme");
  assert.ok(css.includes("body[data-ds-dark-theme] .sr-select option"), "page selects inherit the dark popup theme");
  assert.ok(css.includes("[data-ds-dark-theme] .sr-select option"), "an html-level dark attribute themes the popup too");
  assert.ok(css.includes(".sr-select option,.sr-select optgroup{"), "page options carry explicit light-theme tokens");
  // The clickable hand belongs to the controls, never to rows or plain text.
  assert.ok(/\.sr-ind-btn\{[^}]*cursor:pointer/.test(css), "the badge shows the hand");
  assert.ok(/\.sr-menu-select\{[^}]*cursor:pointer/.test(css), "the level select shows the hand");
  assert.ok(/\.sr-menu-save\{[^}]*cursor:pointer/.test(css), "the save action shows the hand");
  assert.ok(/\.sr-menu-row\{[^}]*cursor:default/.test(css), "menu rows are not clickable");
  assert.ok(css.includes(".sr-row--level"), "shipped level rows keep their own layout hook");
  assert.ok(css.includes(".sr-menu-select:hover:not(:disabled)"), "the select has a hover state");
  assert.ok(css.includes(".sr-menu-save:hover:not(:disabled)"), "the save action has a hover state");
  assert.ok(css.includes("color-scheme:light"), "both themes declare an explicit scheme for native popups");
  // Route labels must stay readable at 1280/1440: wrap, never ellipsize.
  assert.ok(!css.includes("text-overflow:ellipsis"), "no route label is ellipsized");
  assert.ok(/\.sr-menu-route\{[^}]*white-space:normal/.test(css), "route labels wrap instead of truncating");
  assert.ok(css.includes("width:340px"), "the card uses the whole 300-340px allowance for readable routes");
  assert.ok(/body\[data-ds-dark-theme\] \.sr-menu-select option,\s*\n\s*body\[data-ds-dark-theme\] \.sr-menu-select optgroup/.test(css), "the menu popup styles options and optgroups");
  assert.ok(!css.includes("grayscale(1)"), "the off state no longer washes the glyph out");
  assert.ok(css.includes(".sr-ind--on .sr-ind-btn,.sr-ind--off .sr-ind-btn"), "the off badge keeps the plugin accent frame");
  assert.ok(!css.includes(".sr-ind--off .sr-ind-btn,.sr-ind--unavailable .sr-ind-btn{opacity"), "the off badge is not dimmed as a whole");

  ensureStyle();
  assert.equal(fresh.nodes.length, 1, "a second call adds no duplicate");
  assert.equal(fresh.nodes[0].textContent, css, "a current stylesheet is left untouched");

  // A hot reload keeps the old <style> node: its text must be replaced in place.
  const stale = { id: STYLE_ID, textContent: ".sr-page{display:flex}" };
  const hot = fakeDocument(stale);
  globalThis.document = hot;
  ensureStyle();
  assert.equal(hot.nodes.length, 1, "the stale element is reused, never duplicated");
  assert.notEqual(stale.textContent, ".sr-page{display:flex}", "the stale stylesheet is replaced");
  assert.ok(stale.textContent.includes(".sr-ind"), "badge rules arrive without a full page reload");
  assert.ok(stale.textContent.includes(".sr-menu{"), "menu rules arrive without a full page reload");

  globalThis.document = undefined;
}

// --- the component keeps routing chrome out of the hero ---------------------

const sessionComponent = composerOccupant().Component;
indicatorStore.snapshot = on;
assert.equal(renderOnce(sessionComponent, { sessionId: "session-1" }).props["data-subagent-routing"], "on", "a real session shows the badge");
assert.equal(renderOnce(sessionComponent, { sessionId: undefined }), null, "the hero/empty state renders nothing");
assert.equal(renderOnce(sessionComponent, {}), null, "no session id, no badge");

// A blank-but-real session renders the hero chrome too: the conversation's own
// blank predicate decides, not only a missing session id.
const sessionsState = { byId: { blanky: { blank: true }, real: { blank: false } } };
const propsWithSessions = (id) => ({ sessionId: id, useSessions: (selector) => selector(sessionsState) });
assert.equal(renderOnce(sessionComponent, propsWithSessions("blanky")), null, "a blank session shows no badge");
assert.notEqual(renderOnce(sessionComponent, propsWithSessions("real")), null, "a real session shows the badge");

// --- the fetch path degrades, never throws ---------------------------------

{
  const component = composerOccupant().Component;

  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args);

  try {
    globalThis.fetch = async () => { throw new Error("offline"); };
    await component.test.loadIndicator();
    assert.equal(indicatorStore.snapshot.status, "unavailable", "a network failure is a state");

    globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => null });
    await component.test.loadIndicator();
    assert.equal(indicatorStore.snapshot.status, "unavailable", "an HTTP failure is a state");

    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => enabledBody });
    await component.test.loadIndicator();
    assert.equal(indicatorStore.snapshot.status, "on", "a good read lands in the snapshot");
    assert.equal(indicatorStore.snapshot.kinds[7].route, "opencode-go/kimi-k3", "the live menu is built from the read");

    let announced = 0;
    const listener = () => { announced += 1; };
    indicatorStore.listeners.add(listener);
    await component.test.loadIndicator();
    indicatorStore.listeners.delete(listener);
    assert.equal(announced, 1, "a read announces once to subscribers");
    assert.deepEqual(errors, [], "degrading never writes to console.error");
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
}

// --- Host generations: inject is optional, silence is not -------------------

/** Read the capability report the bundle exposes for diagnostics. */
const slotReport = composerOccupant().Component.test.slotReport;

function resetSlotReport() {
  slotReport.register = false;
  slotReport.inject = false;
  slotReport.mounted.length = 0;
  slotReport.skipped.length = 0;
  slotReport.failures.length = 0;
}

function bareContext(slots) {
  return {
    locale: { register: () => () => {}, bind: () => (text) => text },
    effect: (fn) => { fn(); return () => {}; },
    ...(slots === undefined ? {} : { slots }),
  };
}

{
  // The inject-capable Host gets five mounts: the composer plus the four page
  // placements; only that path may add the Plugins-list card and the Settings
  // section, and slotReport has to agree with what actually registered.
  resetSlotReport();
  const { injected, registered } = composerOccupant();
  const row = registered.find((entry) => entry.options.name === "plugins.row.config");
  const bundle = registered.find((entry) => entry.options.name === "plugins.bundle.config");
  assert.ok(row && bundle, "the legacy row and bundle pages keep mounting");
  assert.equal(row.options.key, "@aleixrocal/dsh-subagent-routing#dsh-subagent-routing");
  assert.equal(bundle.options.key, "@aleixrocal/dsh-subagent-routing");
  assert.ok(injected.includes("settings.plugin.item"), "the Plugins-list card is injected");
  const card = registered.find((entry) => entry.options.name === "settings.plugin.item");
  assert.ok(card, "the Plugins-list card is registered when slots.inject exists");
  assert.equal(card.options.id, "dsh-subagent-routing", "card id");
  assert.equal(card.options.key, "dsh-subagent-routing", "card key");
  assert.equal(card.options.order, 40, "card order");
  assert.equal(typeof card.Component, "function", "the card mounts the configuration page");
  assert.ok(injected.includes("settings.section"), "the Settings section is injected");
  const section = registered.find((entry) => entry.options.name === "settings.section");
  assert.ok(section, "the Settings section is registered when slots.inject exists");
  assert.equal(section.options.id, "subagent-routing", "section id");
  assert.equal(section.options.order, 60, "section order");
  assert.equal(section.options.locale, "subagentRouting", "section locale");
  assert.equal(section.options.label(), "Routing de subagents", "section label goes through the dictionary");
  assert.equal(typeof section.Component, "function", "the section mounts the configuration page");
  assert.equal(registered.length, 5, "the composer plus the four page placements");
  assert.deepEqual(slotReport.mounted, [
    "conversation.input.left",
    "plugins.row.config",
    "plugins.bundle.config",
    "settings.plugin.item",
    "settings.section",
  ], "slotReport lists the five live mounts");
  assert.deepEqual(slotReport.skipped, [], "nothing is skipped when the Host can inject");
  assert.deepEqual(slotReport.failures, []);
  assert.equal(slotReport.register, true);
  assert.equal(slotReport.inject, true);
}


{
  // The Host this machine runs first (dsh 0.2.1-rc.2) exposes slots.register
  // and no slots.inject. The client must still mount, not no-op.
  resetSlotReport();
  const mounted = [];
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(" "));
  try {
    plugin.apply(bareContext({
      register(options, Component) { mounted.push({ options, Component }); return () => {}; },
    }));
  } finally {
    console.warn = originalWarn;
  }
  const names = mounted.map((row) => row.options.name);
  assert.deepEqual(names, ["conversation.input.left", "plugins.row.config", "plugins.bundle.config"], "all three surfaces register without ctx.slots.inject");
  assert.ok(!names.some((name) => name.startsWith("settings.")), "the two new placements need slots.inject, so the inject-less Host skips them");
  assert.equal(mounted.find((row) => row.options.name === "plugins.row.config").options.key, "@aleixrocal/dsh-subagent-routing#dsh-subagent-routing", "the row page keeps the <package>#<row id> key");
  assert.deepEqual(warnings, [], "a working fallback warns about nothing");
  assert.equal(slotReport.register, true, "the report sees the register API");
  assert.equal(slotReport.inject, false, "the report sees inject as absent");
  assert.equal(slotReport.failures.length, 0);
}

{
  // No slots service at all: three surfaces, three warnings, no throw.
  resetSlotReport();
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(" "));
  try {
    plugin.apply(bareContext(undefined));
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(warnings.length, 3, "every surface that cannot mount says so once");
  assert.ok(warnings.every((line) => line.startsWith("[dsh-subagent-routing] ")), "the warning names the plugin");
  assert.ok(warnings[0].includes("ctx.slots.register"), "the warning names the API it needs");
  assert.equal(slotReport.register, false);
  assert.equal(slotReport.failures.length, 3, "the failures stay addressable");
}

{
  // An inject-less Host whose ledger rejects the registration: the failure is
  // reported with the missing API, never swallowed.
  resetSlotReport();
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(" "));
  try {
    plugin.apply(bareContext({
      register() { throw new Error("unknown slot"); },
    }));
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(warnings.length, 3, "each rejected registration is reported");
  assert.ok(warnings[0].includes("no ctx.slots.inject"), "the warning says which generation of API was missing");
  assert.ok(warnings[0].includes("unknown slot"), "the Host's own reason travels with it");
}

// --- the configuration page renders when the feature is off ------------------

/** One fresh instance of a component: empty hook slate, one render. */
function mount(Component, props) {
  hooks.states = [];
  hooks.effects = [];
  hooks.index = 0;
  const tree = Component(props);
  const effects = hooks.effects.slice();
  hooks.effects.length = 0;
  return { tree, effects };
}

/** Re-render the same instance against the state its effects wrote. */
function rerender(Component, props) {
  hooks.index = 0;
  return Component(props);
}

async function settle() {
  for (let tick = 0; tick < 5; tick += 1) await new Promise((resolve) => { setTimeout(resolve, 0); });
}

function walk(node, visit) {
  if (node === null || node === undefined) return;
  if (Array.isArray(node)) { for (const child of node) walk(child, visit); return; }
  if (typeof node !== "object") return;
  visit(node);
  if (Array.isArray(node.children)) for (const child of node.children) walk(child, visit);
}

function countBy(node, predicate) {
  let total = 0;
  walk(node, (entry) => { if (predicate(entry)) total += 1; });
  return total;
}

const hasSrClass = (entry) => typeof entry.props?.className === "string" && entry.props.className.split(/\s+/).some((name) => name.startsWith("sr-"));
const isSelect = (entry) => entry.type === "select";
const textOf = (entry) => (entry.children || []).filter((child) => typeof child === "string").join(" ");

function findNode(node, predicate) {
  let found = null;
  walk(node, (entry) => { if (found === null && predicate(entry)) found = entry; });
  return found;
}

{
  const pageComponent = composerOccupant().registered.find((row) => row.options.name === "plugins.row.config").Component;
  assert.equal(typeof pageComponent, "function", "the row page is a component the Host can mount");

  // The catalog the host advertises: flash/pro carry reasoning efforts under the
  // model, kimi advertises none (so the page must say so instead of going quiet).
  const effortCatalog = {
    providers: [{
      provider: "opencode-go",
      displayName: "OpenCode Go",
      registered: true,
      catalogStatus: "available",
      models: [
        { id: "deepseek-v4.1-flash", name: "Flash", efforts: [{ id: "low", name: "Low" }, { id: "high", name: "High" }, { id: "max", name: "Max" }], defaultEffort: "high" },
        { id: "deepseek-v4-pro", name: "Pro", efforts: [{ id: "low", name: "Low" }, { id: "high", name: "High" }], defaultEffort: "high" },
        { id: "kimi-k3", name: "Kimi", efforts: [], defaultEffort: null },
      ],
    }],
  };
  // flash keeps a saved effort the model advertises, strong one it no longer does.
  const savedEfforts = { flash: "max", strong: "x-high" };
  const offBody = {
    ok: true,
    config: { ...enabledBody.config, enabled: false, efforts: savedEfforts },
    gate: null,
    catalog: effortCatalog,
  };
  const onBody = { ok: true, config: { ...enabledBody.config, enabled: true, efforts: savedEfforts }, gate: null, catalog: effortCatalog };

  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const events = [];
  const posts = [];
  const reads = [];
  try {
    globalThis.window = {
      dispatchEvent(event) { events.push(event.type); },
      addEventListener() {},
      removeEventListener() {},
    };
    let served = offBody;
    globalThis.fetch = async (url, init) => {
      if (init && init.method === "POST") {
        posts.push({ url, body: JSON.parse(init.body) });
        served = onBody;
        return { ok: true, status: 200, json: async () => onBody };
      }
      reads.push(url);
      return { ok: true, status: 200, json: async () => served };
    };

    const { tree, effects } = mount(pageComponent, { view: "page" });
    assert.ok(countBy(tree, hasSrClass) > 30, "the controls render before the read lands");
    for (const effect of effects) effect();
    await settle();

    const off = rerender(pageComponent, { view: "page" });
    const offNodes = countBy(off, hasSrClass);
    const offSelects = countBy(off, isSelect);
    assert.ok(offNodes > 30, "the off page renders its controls: " + offNodes + " sr-* nodes");
    assert.ok(offSelects >= 11, "the off page keeps the level, effort and preset selects: " + offSelects);
    assert.ok(countBy(off, (entry) => entry.type === "table") >= 1, "the off page still renders the preset table");
    const enable = findNode(off, (entry) => entry.props?.["data-subagent-routing-toggle"] === "enable");
    assert.ok(enable, "an explicit enable control exists");
    assert.equal(enable.type, "button");
    assert.equal(textOf(enable), "Activa el routing", "the control says what it does");
    assert.ok(findNode(off, (entry) => textOf(entry).includes("desactivat (només la ruta del pare)")), "the off state is spelled out");

    // The effort selector offers exactly what the host advertises for that model.
    const effortSelect = (tree, level) => findNode(tree, (entry) => entry.type === "select" && entry.props?.["aria-label"] === "Esforç de raonament: " + level);
    const flashEffort = effortSelect(off, "flash");
    assert.ok(flashEffort, "each level has an effort selector");
    const optionNodes = (select) => (select.children || []).flat(Infinity).filter((entry) => entry && entry.props && entry.type === "option");
    const optionText = (option) => (option.children || []).flat(Infinity).join(" ");
    const flashValues = optionNodes(flashEffort).map((option) => option.props.value);
    assert.deepEqual(flashValues, ["", "low", "high", "max"], "the selector offers the advertised low/high/max ids: " + JSON.stringify(flashValues));
    assert.equal(flashEffort.props.value, "max", "a saved effort is the selected one after the reload");
    assert.equal(optionText(optionNodes(flashEffort)[0]), "Per defecte del model (high)", "the default option names the model default");
    assert.equal(effortSelect(off, "strong").props.value, "x-high", "a saved effort the model no longer advertises stays selected");
    const strongOptions = optionNodes(effortSelect(off, "strong"));
    assert.deepEqual(strongOptions.map((option) => option.props.value), ["", "low", "high", "x-high"], "the stale value is appended, not invented");
    assert.ok(optionText(strongOptions.at(-1)).includes("(no verificat)"), "the stale effort is marked unverified");
    assert.ok(findNode(off, (entry) => entry.props?.role === "status" && textOf(entry).includes("El catàleg no anuncia esforços per a: premium")), "the page says which level has no advertised efforts");
    assert.ok(findNode(off, (entry) => textOf(entry).includes("Les opcions «no verificat» no estan confirmades pel proveïdor.")), "and that the fallback values are a guess");

    await enable.props.onClick();
    await settle();
    assert.equal(posts.length, 1, "one write");
    assert.equal(posts[0].url, "/api/subagent-routing/config");
    assert.deepEqual(posts[0].body, { patch: { enabled: true } }, "enabling writes enabled alone, so empty levels cannot block it");
    assert.ok(events.includes("dsh-subagent-routing:changed"), "the composer badge is told to refresh");

    const on = rerender(pageComponent, { view: "page" });
    assert.ok(countBy(on, hasSrClass) >= offNodes, "the on page renders at least the same controls");
    assert.equal(findNode(on, (entry) => entry.props?.["data-subagent-routing-toggle"] === "disable")?.props.className, "sr-btn", "the control flips to disable");
    assert.ok(findNode(on, (entry) => textOf(entry) === "activat"), "the pill reports the enabled state");

    // The composer badge the enable call announced now reports the live state.
    const composer = composerOccupant().Component;
    await composer.test.loadIndicator();
    assert.equal(indicatorStore.snapshot.status, "on", "the badge is on after enabling from the page");
    assert.ok(reads.includes("/api/subagent-routing/config"), "the page and the badge read the state back from GET /api/subagent-routing/config");

    // A Host that cannot read the config still renders the controls.
    globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => null });
    const failing = mount(pageComponent, { view: "page" });
    for (const effect of failing.effects) effect();
    await settle();
    const broken = rerender(pageComponent, { view: "page" });
    assert.ok(countBy(broken, hasSrClass) > 30, "an unreadable config keeps the controls on screen");
    assert.ok(findNode(broken, (entry) => entry.props?.role === "alert"), "and the read failure is announced");
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
    indicatorStore.snapshot = on;
  }
}

// --- panel language resolution ----------------------------------------------
{
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const translateCalls = [];
  let boundThrows = false;
  const bound = (source) => {
    translateCalls.push(source);
    if (boundThrows) throw new Error("the bound translator must not run for ca or en");
    return "bound:" + source;
  };
  let languagePage = null;
  const ctx = {
    locale: { register: () => () => {}, bind: () => bound },
    effect: (fn) => { const dispose = fn(); return () => { if (typeof dispose === "function") dispose(); }; },
    slots: {
      inject: (_name, factory) => factory(),
      register: (options, Component) => {
        if (options.name === "plugins.row.config") languagePage = Component;
        return () => {};
      },
    },
  };
  try {
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, config: { ...enabledBody.config, language: "auto" }, gate: null, catalog: { providers: [] } }),
    });
    plugin.apply(ctx);
    assert.ok(languagePage, "the row page is registered for the language test");
    const mountedLanguage = mount(languagePage, { view: "page" });
    for (const effect of mountedLanguage.effects) effect();
    await settle();
    let rendered = rerender(languagePage, { view: "page" });
    const autoSelect = findNode(rendered, (entry) => entry.type === "select" && entry.props?.["aria-label"] === "bound:Idioma");
    assert.ok(autoSelect, "auto hands the copy to the Host-bound translator");

    const beforeCa = translateCalls.length;
    boundThrows = true;
    autoSelect.props.onChange({ target: { value: "ca" } });
    rendered = rerender(languagePage, { view: "page" });
    assert.equal(translateCalls.length, beforeCa, "ca never consults the bound translator");
    assert.ok(findNode(rendered, (entry) => entry.type === "select" && entry.props?.["aria-label"] === "Idioma"), "ca keeps the Catalan label");
    assert.ok(findNode(rendered, (entry) => entry.type === "option" && textOf(entry) === "Automàtic"), "ca offers Automàtic");
    assert.ok(findNode(rendered, (entry) => entry.type === "option" && textOf(entry) === "Català"), "ca offers Català");

    const caSelect = findNode(rendered, (entry) => entry.type === "select" && entry.props?.["aria-label"] === "Idioma");
    const beforeEn = translateCalls.length;
    caSelect.props.onChange({ target: { value: "en" } });
    rendered = rerender(languagePage, { view: "page" });
    assert.equal(translateCalls.length, beforeEn, "en resolves from the EN map, not the bound translator");
    assert.ok(findNode(rendered, (entry) => entry.type === "select" && entry.props?.["aria-label"] === "Language"), "en shows the English label");
    assert.ok(findNode(rendered, (entry) => entry.type === "option" && textOf(entry) === "Automatic"), "en shows Automatic");
    assert.ok(findNode(rendered, (entry) => entry.type === "option" && textOf(entry) === "Catalan"), "en shows Catalan");

    const enSelect = findNode(rendered, (entry) => entry.type === "select" && entry.props?.["aria-label"] === "Language");
    boundThrows = false;
    const beforeAuto = translateCalls.length;
    enSelect.props.onChange({ target: { value: "auto" } });
    rendered = rerender(languagePage, { view: "page" });
    assert.ok(translateCalls.length > beforeAuto, "auto asks the bound translator again");
    assert.ok(findNode(rendered, (entry) => entry.type === "select" && entry.props?.["aria-label"] === "bound:Idioma"), "auto formats through the bound translator");
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
  }
}

// --- Agent Teams role import block ------------------------------------------
// The block discovers the roster behind its own route and only grows the draft;
// its copy must exist as a Catalan -> English pair, and the route/anchor strings
// are pinned so a rename cannot silently hide the block.
assert.ok(source.includes("const TEAMS_URL = \"/api/subagent-routing/teams\";"), "the page reads the Agent Teams roster from its own route");
assert.ok(source.includes("\"data-subagent-routing-teams\": \"roles\""), "the block carries its own anchor");
assert.ok(source.includes("t(\"Rols d'Agent Teams\")"), "the block has its legend");
assert.ok(source.includes("t(\"Importa els suggerits\")"), "the bulk import keeps its label");
assert.ok(source.includes("t(\"Importa\")"), "each row keeps its import label");
assert.ok(source.includes("t(\"ja definit\")"), "an already drafted role is marked, not overwritten");

const enStart = source.indexOf("const EN = {");
const enEnd = source.indexOf("\n    };", enStart);
assert.ok(enStart >= 0 && enEnd > enStart, "the client exposes one Catalan -> English dictionary");
const dictionary = new Map();
for (const match of source.slice(enStart, enEnd).matchAll(/^\s*(?:"((?:[^"\\]|\\.)*)"|([A-Za-z_$][\w$]*)):\s*"((?:[^"\\]|\\.)*)",?$/gm)) {
  dictionary.set(match[1] ?? match[2], match[3]);
}
const AGENT_TEAMS_COPY = [
  "Rols d'Agent Teams",
  "llegit dels settings del perfil",
  "llegit de la configuració del perfil",
  "No s'ha pogut llegir la configuració d'Agent Teams.",
  "Cap perfil d'Agent Teams configurat en aquest perfil.",
  "Cap rol declarat als membres dels perfils d'Agent Teams.",
  "Importa els suggerits",
  "Importa",
  "Importa el rol",
  "Afegeix els rols descoberts a l'esborrany; el desat els valida.",
  "ja definit",
  "Ja és a l'esborrany; no es sobreescriu.",
  "Rols no importats",
  "Declarat a",
  "perfil",
  "sense rol",
  "rol buit",
  "nom no vàlid",
  "nom reservat",
  "col·lideix amb un nivell o una tasca reservats",
];
for (const text of AGENT_TEAMS_COPY) {
  assert.ok(dictionary.has(text), "Agent Teams copy is a dictionary key: " + text);
  assert.ok(dictionary.get(text).trim().length > 0, "Agent Teams copy has an English pair: " + text);
}

const LANGUAGE_COPY = ["Idioma", "Automàtic", "Català", "English"];
for (const text of LANGUAGE_COPY) {
  assert.ok(dictionary.has(text), "language copy is a dictionary key: " + text);
  assert.ok(dictionary.get(text).trim().length > 0, "language copy has an English pair: " + text);
}
assert.deepEqual(LANGUAGE_COPY.map((text) => dictionary.get(text)), ["Language", "Automatic", "Catalan", "English"], "the panel language labels carry their English copy");

console.log("client-smoke: ok");
