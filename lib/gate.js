/**
 * The subagent model-selection gate.
 *
 * The gate belongs to another plugin (@deepseek-ai/dsh-tool-subagent, row
 * subagent-model-selection-settings), so this module borrows it through the
 * services that own it instead of editing profile files. Four read surfaces,
 * most trustworthy first:
 *
 *   1. settings.describe() — the settings registry keys namespaces by PROFILE
 *      ENTRY ID, so the row id is the namespace, and the service has no get():
 *      it exposes describe/update/replace/mutate.
 *   2. the live subagentModelSelection service — DSH 0.3 exposed current();
 *      DSH 0.4 exposes allowedRoutes() (undefined while disabled). Both shapes
 *      are read here so one plugin build covers both host lines.
 *   3. configEditor.entries() — the flat list of editable profile rows, which
 *      is also the entry a write needs.
 *   4. a tolerant walk of the loader tree, for compositions that expose only
 *      that: groups nest rows, and their children collect as arrays as often as
 *      as functions.
 *
 * A row inside a group keeps its own id, so suffix matching is a safety net,
 * never the primary rule.
 */

export const GATE_ENTRY_ID = "subagent-model-selection-settings";

/** Whether a value carries the two fields the gate plugin declares. */
export function isGateValue(value) {
  return !!value && typeof value === "object" && ("allowedModels" in value || "enabled" in value);
}

/** Detach a gate value and pin it to the declared shape. */
export function normalizeGate(value) {
  return {
    enabled: value?.enabled === true,
    allowedModels: Array.isArray(value?.allowedModels) ? value.allowedModels.map((route) => ({ ...route })) : [],
  };
}

/** Optional services: absent in a slim composition, never fatal. */
export function service(ctx, key) {
  try {
    if (typeof ctx?.get === "function") return ctx.get(key) ?? null;
  } catch {
    return null;
  }
  return ctx?.[key] ?? null;
}

/**
 * Read the gate from the live service across DSH API shapes. DSH 0.3 exposed
 * current() returning the value; DSH 0.4 exposes allowedRoutes(), which answers
 * undefined while disabled and an array while enabled. A service with neither
 * readable shape yields null, so the row and loader surfaces still get a turn.
 */
function readLiveGate(live) {
  if (!live) return null;
  if (typeof live.current === "function") {
    try {
      const value = live.current();
      if (isGateValue(value)) return value;
    } catch {
      // Fall through to the DSH 0.4 methods; current() can be absent or fail.
    }
  }
  if (typeof live.allowedRoutes === "function") {
    try {
      const routes = live.allowedRoutes();
      if (routes === undefined || routes === null) return { enabled: false, allowedModels: [] };
      if (Array.isArray(routes)) return { enabled: true, allowedModels: routes };
    } catch {
      // Enabled with no route throws; that is still "not readable here".
    }
  }
  return null;
}

function entryId(entry) {
  const own = entry?.options?.id ?? entry?.id;
  return typeof own === "string" ? own : null;
}

function matchesId(entry, id) {
  const own = entryId(entry);
  return own === id || (own !== null && own.endsWith(`/${id}`));
}

/** The declared value of one editable row, effective config first. */
function entryConfig(entry) {
  if (!entry) return null;
  for (const candidate of [entry.fiber?.effectiveConfig, entry.options?.config, entry.config]) {
    if (isGateValue(candidate)) return candidate;
  }
  return null;
}

/** Collect a loader entry's children whatever shape the tree comes in. */
function childrenOf(entry) {
  const out = [];
  for (const key of ["subTree", "children", "group", "tree"]) {
    const node = entry?.[key];
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) out.push(...node);
    else if (Array.isArray(node.entries)) out.push(...node.entries);
    else if (Array.isArray(node.children)) out.push(...node.children);
    else if (typeof node.entries === "function") {
      try {
        out.push(...node.entries());
      } catch {
        // A tree that throws mid-walk only loses that branch.
      }
    }
  }
  return out;
}

/**
 * Collect the top-level entries of the loader. DSH 0.4 exposes entries() as a
 * generator over every entry; older hosts may expose an array or a direct list.
 */
function rootEntries(loader) {
  let source;
  try {
    source = typeof loader.entries === "function" ? loader.entries() : loader.entries;
    if (Array.isArray(source)) return source;
    if (source && typeof source[Symbol.iterator] === "function") return [...source];
  } catch {
    // A broken loader surface yields no entries.
  }
  return [];
}

/**
 * Find a loader entry by row id, and say which surface produced it.
 *
 * The config editor list is tried first because it is flat and already filtered
 * to the rows this profile owns; the tree walk stays for compositions without a
 * config editor. The caller needs the surface because "read from the editor row"
 * and "read from the loader tree" are two different things the page labels
 * separately.
 *
 * @returns {{ entry: object | null, via: "editor" | "loader" | null }}
 */
export function lookupEntry(ctx, id) {
  const editor = service(ctx, "configEditor");
  if (editor && typeof editor.entries === "function") {
    try {
      const hit = editor.entries().find((entry) => matchesId(entry, id));
      if (hit) return { entry: hit, via: "editor" };
    } catch {
      // Fall through to the loader.
    }
  }
  const loader = service(ctx, "loader");
  if (!loader) return { entry: null, via: null };
  const seen = new Set();
  const walk = (list, depth) => {
    if (depth > 64 || !Array.isArray(list)) return null;
    for (const entry of list) {
      if (!entry || typeof entry !== "object" || seen.has(entry)) continue;
      seen.add(entry);
      if (matchesId(entry, id)) return entry;
      const hit = walk(childrenOf(entry), depth + 1);
      if (hit) return hit;
    }
    return null;
  };
  try {
    return { entry: walk(rootEntries(loader), 0), via: "loader" };
  } catch {
    return { entry: null, via: "loader" };
  }
}

/** Find a loader entry by row id, ignoring which surface produced it. */
export function findEntry(ctx, id) {
  return lookupEntry(ctx, id).entry;
}

/** The gate and where it was read from, or nulls when this profile serves none. */
export function readGateWithSource(ctx) {
  const settings = service(ctx, "settings");
  if (settings && typeof settings.describe === "function") {
    try {
      const row = settings.describe().find((entry) => entry?.ns === GATE_ENTRY_ID);
      if (row && isGateValue(row.value)) return { gate: normalizeGate(row.value), source: "settings" };
    } catch {
      // A namespace whose schema fails must not hide the other surfaces.
    }
  }
  const live = readLiveGate(service(ctx, "subagentModelSelection"));
  if (live) return { gate: normalizeGate(live), source: "service" };
  const found = lookupEntry(ctx, GATE_ENTRY_ID);
  const config = entryConfig(found.entry);
  if (config) return { gate: normalizeGate(config), source: found.via === "editor" ? "row" : "loader" };
  return { gate: null, source: null };
}

/** The gate value alone, or null. */
export function readGate(ctx) {
  return readGateWithSource(ctx).gate;
}

/**
 * Which surfaces this profile actually composes, so the page can explain a
 * read-only gate instead of reporting "not readable" and stopping there.
 */
export function gateDiagnostics(ctx) {
  const settings = service(ctx, "settings");
  let gateNamespaces = [];
  if (settings && typeof settings.describe === "function") {
    try {
      gateNamespaces = settings
        .describe()
        .map((row) => row?.ns)
        .filter((ns) => typeof ns === "string" && ns.includes("subagent"));
    } catch {
      gateNamespaces = [];
    }
  }
  return {
    settings: !!settings,
    configEditor: !!service(ctx, "configEditor"),
    loader: !!service(ctx, "loader"),
    llm: !!service(ctx, "llm"),
    gateService: !!service(ctx, "subagentModelSelection"),
    gateEntry: !!findEntry(ctx, GATE_ENTRY_ID),
    gateNamespaces: gateNamespaces.slice(0, 8),
  };
}

/**
 * Write the gate through the config editor, never through the YAML file.
 * Returns a small result object instead of throwing: the page shows the reason.
 */
export async function writeGate(ctx, next) {
  const allowedModels = Array.isArray(next?.allowedModels) ? next.allowedModels : [];
  const enabled = next?.enabled === true;
  if (enabled && allowedModels.length === 0) {
    return { ok: false, code: "empty", message: "Un gate activat necessita almenys una ruta permesa." };
  }
  const entry = findEntry(ctx, GATE_ENTRY_ID);
  if (!entry) {
    return { ok: false, code: "no-entry", message: `Row ${GATE_ENTRY_ID} is not in the composed profile.` };
  }
  const editor = service(ctx, "configEditor");
  if (!editor || typeof editor.edit !== "function") {
    return { ok: false, code: "no-editor", message: "This profile has no config editor; change Settings > Subagents > Model selection instead." };
  }
  try {
    await editor.edit(entry, (current) => ({
      ...(current && typeof current === "object" ? current : {}),
      enabled,
      allowedModels: allowedModels.map((route) => ({ provider: route.provider, model: route.model })),
    }));
    return { ok: true };
  } catch (error) {
    return { ok: false, code: "rejected", message: error instanceof Error ? error.message : String(error) };
  }
}
