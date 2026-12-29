# Developing @aleixrocal/dsh-subagent-routing

The repository is deliberately small: plain ESM JavaScript, no build step and
no runtime npm dependencies. This guide is the map for changing it. The
invariants are owned by [AGENTS.md](../AGENTS.md), the human contribution
workflow by [CONTRIBUTING.md](../CONTRIBUTING.md), and the checks and their
limits by [docs/verification.md](verification.md). Do not re-derive or weaken
those documents here; follow them when the code and this map disagree.

## Module map

| Path | Responsibility |
|---|---|
| [lib/index.js](../lib/index.js) | Host entry. Exports `name = "subagent-routing"`, `inject = ["skills", "commands", "webServer"]` with optional `tools`, the typed `Config` schema (or `undefined`), `ROUTES`, the two tool option builders and `apply(ctx, config)`. Registers the skill provider, the `/dsh-subagent-routing` command, the three exact HTTP routes and the optional tools. Implements the status/preset/verify/roles/import/team verbs. |
| [lib/client.js](../lib/client.js) | Web bundle loaded by `window.__ModuleLoader__.load` under `@aleixrocal/dsh-subagent-routing`. Contains `ConfigPage`, the separate `RoutingIndicator` badge/menu, its own copy, styles and the mount report. |
| [lib/config.js](../lib/config.js) | Pure decision layer: `LEVELS`, `KINDS`, `LANGUAGES`, route parsing, defaults, normalization, overlay, validation, resolution, role normalization/suggestion, catalog verification and the generated skill table. No services, filesystem or clock. |
| [lib/store.js](../lib/store.js) | The overrides file: tolerant read, strict input, atomic writes and full-replacement sections. |
| [lib/gate.js](../lib/gate.js) | Reads the subagent model-selection gate through four surfaces; writes only through the config editor. |
| [lib/teams.js](../lib/teams.js) | Reads Agent Teams roles from the `agent-teams` row and, when permitted, writes routed members back through the config editor. |
| [lib/team.js](../lib/team.js) | Pure plan compiler: member routing/provenance, work/quality split and contract/graph validation. Never approves or calls a tool. |
| [lib/skill.js](../lib/skill.js) | Skill provider: serves the shipped Markdown, replaces the routing-table marker from live config and adds `dsh-poteto-mode` when `potetoMode` is on. |
| [cordis.patch.yml](../cordis.patch.yml) | Loader row id `dsh-subagent-routing` and deployment defaults. |
| [package.json](../package.json) | Name, version, exports, `files`, `dsh` manifest, `engines`, check/test scripts. The manifest contract is in AGENTS.md §1. |
| [skills/dsh-subagent-driven/SKILL.md](../skills/dsh-subagent-driven/SKILL.md), [skills/dsh-poteto-mode/SKILL.md](../skills/dsh-poteto-mode/SKILL.md) | The two shipped skill bodies. The routing guide is generated at load time. |
| [locale/en.json](../locale/en.json), [locale/ca.json](../locale/ca.json) | Display metadata exported as `./locale/*.json`. |
| `test/*-smoke.mjs` | Eight suites; see [verification.md](verification.md#offline-gate-and-what-the-suites-cover). |
| [docs/release/publish.md](release/publish.md), [CONTRIBUTING.md](../CONTRIBUTING.md) | Release, trusted-publishing and catalog procedures. |

## Configuration flow

```
cordis.patch.yml declared row
        │ normalizeConfig
        ▼
   declared config ──┐
                     ├─ mergeOverrides(declared, readOverrides()) ──► getConfig() (read on every access)
settings.json overrides ─┘
```

`apply(ctx, config)` normalizes the row once. Every surface asks `getConfig()`
for the live value, so a save or a command write is visible without restarting
the plugin. Overrides live at
`~/.local/state/dsh-subagent-routing/settings.json` unless
`DSH_SUBAGENT_ROUTING_STATE` moves the directory. The declared row and the
overrides are shown separately by `GET /api/subagent-routing/config`.

The write path is deliberately narrower than the read path:

- `normalizeConfig`, `normalizeCustomLevels`, `normalizeRoles`,
  `normalizeEfforts` and `coerceOverrides` read tolerantly and fill defaults.
- `validatePatch(patch, base)` validates before a write; a POST that fails it
  returns `400 { ok: false, error, invalid }` without touching the file.
- `customLevels`, `roles` and `efforts` are saved by **full replacement**;
  `levels` and `presets` merge per key. Booleans are taken by presence.
- `language` is only the page's own language (`auto`/`ca`/`en`); it is not a
  routing field. Unknown stored values read as `auto`, and an invalid POST
  fails with `invalid-language`.

The complete rules, error codes and section semantics are in
[AGENTS.md](../AGENTS.md) §2–§4. The gate belongs to another plugin: it is read
through settings, the live `subagentModelSelection` service (`current()` on DSH
0.3, `allowedRoutes()` on DSH 0.4), the config editor and a loader-tree walk
(`loader.entries()` may be a generator), and written only through the config
editor when `manageGate` is on (§6). Agent Teams roles are read from its row and
never fabricated (§7).

## Tool contract on DSH 0.3.0-rc.4 and 0.4.0-rc.1

The two model-facing tools are `subagent_route` and `subagent_team_plan`.
`toolDefinition(getConfig)` and
`teamPlanToolDefinition(getConfig, getTeams)` return `defineTool` options, not
raw registry definitions:

- `parameters` is the implicit `ParameterSchemaSpec` **property map**. Each
  property is a `ValueSchemaSpec`; a mandatory property carries
  `required: true` on the property, never a root `required` array. An explicit
  nested object needs `type: "object"` plus `additionalProperties: true|false`.
- `output.schema` is a `ValueSchemaSpec` object. Mandatory output fields carry
  `required: true`; a nullable field (the route's `reasoning_effort`) uses
  `oneOf: [{ type: "string" }, { type: "null" }]`, not a type array.
- `output.render(args, value)` is pure and returns model content blocks.
  `execute(args, exec)` returns the canonical value; the host validates it
  against `output.schema` and validates arguments before `execute` runs.

`apply()` resolves `defineTool` from the host's `@deepseek-ai/dsh-tools` (the
same profile/installation lookup pattern as `loadSchemastery`) and registers
`defineTool(toolDefinition(...))` and
`defineTool(teamPlanToolDefinition(...))` when the optional `tools` service is
present. That is why the package needs no runtime dependency on
`@deepseek-ai/dsh-tools`. When the host package cannot be resolved (plain Node
for the smoke suites, or a runtime lookup miss), `loadDefineTool()` falls back
to the small local `localDefineTool`. It compiles the same subset of the DSL to
the enforced raw JSON Schema and validates arguments and output. It is a
test/runtime-resilience fallback, not a second tool contract; keep it in step
with the host contract.

The raw schemas the host expects are the enforced JSON Schema subset: one scalar
`type` per node (or `oneOf`), object `properties`/`required` arrays/boolean
`additionalProperties`, array `items`, scalar `enum`/`const`, and annotations.
The old raw root parameters (`{ type: "object", properties: ...,
additionalProperties: false }`) and type arrays are rejected by the DSH tool
contract. `subagent_route` keeps the semantic rules in `execute` too
(exactly one of `kind`/`role`, known kind/role, `permitted: "unknown"`);
`subagent_team_plan` keeps the compiler errors and never approves.

When changing a tool schema, update the exported definition, the
`test/compat-smoke.mjs` assertions (they pin the DSL shape and compiled raw
shape), and any user-facing text in `docs/usage.md` and the READMEs. Then run
the real-runtime check from [verification.md](verification.md): plain
`npm test` proves the shape and fallback, not live `Tool.listTools`.

## Client slots and the manifest

The client manifest in `package.json` is:

```json
"dsh": {
  "manifestVersion": 1,
  "bundle": { "patch": "./cordis.patch.yml" },
  "client": { "platform": "web", "immediately": true }
}
```

There is intentionally no `dsh.client.inject` list: the bundle uses the
baseline React and ctx services (`slots`, `locale`), not another client package.
`lib/client.js` registers through `window.__ModuleLoader__.load` with `id`
`@aleixrocal/dsh-subagent-routing`.

`ConfigPage` is mounted in **three** slots through `mountSlot` (which waits on
`ctx.slots.inject` when available, falls back to a direct register call, and
records failures instead of throwing):

| Surface | Slot | Registration |
|---|---|---|
| Settings page | `plugins.row.config` | `key: "@aleixrocal/dsh-subagent-routing#dsh-subagent-routing"` |
| Settings page | `plugins.bundle.config` | `key: "@aleixrocal/dsh-subagent-routing"` |
| Settings page | `settings.section` | `id: "subagent-routing"`, `order: 60`, localized `label`, `locale: "subagentRouting"` |
| Composer badge/menu | `conversation.input.left` | `id: "subagent-routing"`, `order: 20`; component `RoutingIndicator` |

The badge is a separate component, not a fourth placement of `ConfigPage`.
DSH does not declare `settings.plugin.item`; do not register it.
`mountSlot` uses `ctx.slots.inject` when available, which defers the actual
`slots.register` call until the host declares that slot; `slotReport.mounted`
records the surface as soon as `inject` accepts the request. `slotReport.skipped`
is recorded only when `inject` (or its registration callback) throws; a slot the
host never declares is not detected as skipped by this report. Without
`slots.inject`, `mountSlot` calls `register` directly and a throw is recorded
under `slotReport.failures`. `slotReport` is exposed on
`window.__dshSubagentRouting`, and a missing slots service produces one warning
per surface rather than a silent no-op. The page's copy is Catalan source with
an English table; the `language` field switches only the page's own text
(`auto` follows the host locale). `test/client-smoke.mjs` pins the mount list,
options and the absence of the retired slot.

## Making common changes

### Add or change a level or a role

Levels are `flash`, `strong`, `premium` plus the `customLevels` map. Routes are
`provider/model` with no spaces; the model side may contain slashes. Names are
lowercase, start with a letter, allow letters/digits/hyphens/underscores, are
at most 64 characters, and cannot be reserved keys, built-in levels or task
kinds (`validName`/`validatePatch`). A role must point at a level that exists
in the current config; removing a level still used by a role or effort is
`level-in-use`. Send the **complete** `customLevels`/`roles` map because both
sections are full replacements. Follow the step-by-step in
[AGENTS.md](../AGENTS.md#adding-a-level-safely) and add or update cases in
`test/config-smoke.mjs`.

### Add or change an effort

Effort ids match `^[a-z0-9][a-z0-9_-]{0,31}$`; an empty string means the model
default and is never stored; only levels known in that configuration may carry
one. `efforts` is saved by full replacement. The effort travels only as
`reasoning_effort` from `subagent_route`/the skill table/menu hint; the plugin
does not verify model support. Update `normalizeEfforts`/`validatePatch` tests
in `test/config-smoke.mjs`; the author-facing rule is
[AGENTS.md](../AGENTS.md#adding-an-effort-safely).

### Add a task kind

A kind is an entry in `KINDS` and `DEFAULT_PRESETS`, with labels in
`KIND_LABEL` in `lib/config.js`. Keep every surface aligned:

- `lib/config.js`: `KINDS`, `DEFAULT_PRESETS`, `KIND_LABEL`, any suggestion
  keywords if the kind should influence role suggestions.
- `lib/index.js`: the `presets` schema in `loadSchema()`.
- `lib/client.js`: the duplicated `KINDS` and kind labels, menu ordering/icons
  if needed.
- `locale/en.json` and `locale/ca.json` only if metadata text changes.
- The three READMEs' routing tables and any guides that name the kinds; add a
  case to `test/config-smoke.mjs`. `test/compat-smoke.mjs` pins the current
  eight-kind enum, so update its expected enum/count too.

The order of `KINDS` is the menu and skill-table order. The full checklist is
[AGENTS.md](../AGENTS.md#adding-a-task-kind-only-when-it-is-really-needed).

### Change a route, command, route handler or slot

- Host HTTP routes are registered with `ctx.webServer.register({ kind:
  "exact", path, handler })`; paths are in `ROUTES`. Keep the JSON
  `cache-control: no-store`, the strict POST validation and the documented
  status codes; extend `test/config-smoke.mjs` or `test/team-smoke.mjs` with
  fake contexts.
- Command verbs live in `runCommand` in `lib/index.js`; update `helpText`, the
  README command table and the relevant tests.
- Client slot changes require updating `pageMounts`/`INDICATOR_SLOT` in
  `lib/client.js`, the slot assertions in `test/client-smoke.mjs`, the README
  mount paragraph and [usage.md](usage.md). Check the current slot catalog
  (`cordis_inspect` `Slots.listSubTree`) before targeting a new slot.
- Tool changes: see the contract section above and run the real-runtime check.

### Add a test or a shipped file

Add a suite by adding `test/<name>-smoke.mjs` and extending the `test` script in
`package.json`; a regression should fail on the old behavior before it passes.
If a file must ship, add it to `files` in `package.json` **and** to the
required lists in `.github/workflows/ci.yml` and
`.github/workflows/release.yml`; the release gate fails if the tarball and the
list disagree. Documentation guides under `docs/*.md` are intentionally not
shipped. Never commit a lockfile unless a real dependency appears.

## Tests and the local loop

```bash
npm run check
npm test
npm pack --dry-run --json
```

The suite table and evidence boundaries are in
[docs/verification.md](verification.md). For a real host check use the isolated
temporary-profile recipe there, never the user's profile for a developmental
build. [CONTRIBUTING.md](../CONTRIBUTING.md) lists the workflow and commit
conventions; [AGENTS.md](../AGENTS.md) is the source of truth for the manifest,
config, effort, gate, Agent Teams, image and plan invariants.
