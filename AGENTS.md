# AGENTS.md

Agent-facing notes. The human workflow is in [CONTRIBUTING.md](CONTRIBUTING.md);
this file is the part an agent gets wrong when it works from the README alone.

## What this is

A DSH plugin with two halves and one source of truth:

- `lib/index.js` — the host half: registers the `dsh-subagent-driven` skill provider,
  the `/dsh-subagent-routing` command, the three JSON routes
  (`/api/subagent-routing/config`, `/api/subagent-routing/catalog`,
  `/api/subagent-routing/teams`), the `subagent_route` tool and the
  `subagent_team_plan` tool.
- `lib/client.js` — the web half: the settings page mounted in three slots
  (`plugins.row.config`, `plugins.bundle.config`, `settings.section`), with a
  language selector for its own copy (`auto`/`ca`/`en`), plus the composer badge
  mounted in `conversation.input.left` and its kind menu.
- `lib/config.js` — the pure decision layer both halves and the skill text agree on.

Every surface answers from the same configuration: the row declared in
`cordis.patch.yml`, overlaid by the user overrides in
`~/.local/state/dsh-subagent-routing/settings.json` (directory overridable with
`DSH_SUBAGENT_ROUTING_STATE`). There is no build step and no runtime dependency.

## Files that matter

| File | Role |
|---|---|
| `lib/index.js` | Manifest exports (`name`, `inject`, `Config`), command, HTTP routes, both tools (`defineTool` options over ValueSchemaSpec maps), catalog read, `apply()`. |
| `lib/client.js` | The whole UI, loaded through `window.__ModuleLoader__.load`. Registers the page in three slots (`plugins.row.config`, `plugins.bundle.config`, `settings.section`) and the badge in `conversation.input.left`. With `slots.inject`, `mountSlot` defers `register` until the host declares the slot and records `mounted` as soon as `inject` accepts it; `skipped` is recorded only when `inject` or its registration callback throws. Without `slots.inject`, a direct `register` failure is recorded under `failures`; a slot the host never declares is not detected as skipped. `settings.plugin.item` is retired by DSH and is not targeted. Duplicates `LEVELS`, `KINDS`, `LANGUAGES` and the name/route regexes — keep the copies in step with `lib/config.js`. |
| `lib/config.js` | Levels, kinds, presets, roles, efforts, `language`, `normalizeConfig`, `normalizeLanguage`, `mergeOverrides`, `validatePatch`, `buildSkillTable`, `verifyRoutes`, `allowedRoutes`. Pure: no services, no filesystem, no clock. |
| `lib/gate.js` | Reads the subagent model-selection gate through four surfaces; writes it only through the config editor. |
| `lib/teams.js` | Reads the roles the `agent-teams` row declares (`profiles.<name>.members[].role`) through settings, the config editor and the loader tree, and with `manageTeams` writes routed members back through that editor. Findings feed the `roles`/`import` verbs, `GET /api/subagent-routing/teams` and the page block. |
| `lib/team.js` | The plan compiler: routes every member (role, kind, declared or suggested), splits the request into the `agent_teams_create` payload (roster plus ordinary-work DAG) and the `agent_teams_create_task` quality gates, and validates the contracts and the dependency graph. Pure; never calls a tool and never approves. |
| `lib/store.js` | The overrides file: coercion, atomic write, full-replacement sections. |
| `lib/skill.js` | Skill provider; injects the generated table at the `<!-- ROUTING_TABLE -->` marker in `skills/dsh-subagent-driven/SKILL.md`, and lists `skills/dsh-poteto-mode/SKILL.md` as a second skill while `potetoMode` is on. |
| `cordis.patch.yml` | Loader row and the deployment defaults. Editing it is never required to change routing. |
| `package.json` | Manifest (`dsh` block), `exports`, `files`, `check`/`test` scripts. |
| `test/*.mjs` | Eight smoke suites; they need no Harness. |
| `docs/usage.md`, `docs/maintenance.md`, `docs/verification.md`, `docs/development.md` | English guides for using, maintaining, verifying and changing the plugin. Repository documentation only: they are outside `files` and the npm tarball. This file remains the source of truth for invariants. |
| `docs/release/publish.md`, `CONTRIBUTING.md` | Release/publication runbook and human contribution workflow. |

## Invariants

### 1. Manifest shape

`package.json` is the contract with the host loader. Do not reshape these:

- `dsh.manifestVersion: 1`, `dsh.bundle.patch: "./cordis.patch.yml"`.
- `dsh.client: { platform: "web", immediately: true }`; no client package is
  injected because the bundle only uses the baseline React and the slots/locale
  services. The removed `dsh-client-ui-settings-plugins` package must not return.
- `engines.dsh: "^0.3.0-rc.4 || ^0.4.0-rc.1"` declares the DSH lines this plugin
  is verified on (0.3.0-rc.4 and later 0.3.x, plus 0.4.0-rc.1 and later 0.4.x);
  do not widen it to versions that are not tested.
- Tools are authored with DSH's `defineTool` contract: `parameters` is the
  implicit `ValueSchemaSpec` property map with `required: true` on mandatory
  properties, and `output.schema` is a `ValueSchemaSpec` object (not the old
  JSON Schema root with `required` arrays or `type` unions). The host compiles
  both and validates arguments and output.
- `lib/client.js` registers through `window.__ModuleLoader__.load` with `id` set
  to the resolved package name `@aleixrocal/dsh-subagent-routing`, because the host
  keys the boot graph by that name. A short id leaves the bundle unregistered and
  the page falls back to the host's schema form.
- `exports`: `"."` → `./lib/index.js`, `"./client"` → `./lib/client.js`,
  `"./locale/*.json"`, `"./icon"` → `./assets/icon.png`, `"./package.json"`.
- `icon` points at the raster `assets/icon.png` (384×384); the catalog accepts that
  format, the SVG travels for the bundle.
- `lib/index.js` exports `name = "subagent-routing"` and
  `inject = ["skills", "commands", "webServer"]` (`tools` is injected optionally).
- `Config` must be a Schemastery schema or `undefined` — **never `null`**. The
  settings service probes `"toJSON" in Config`, and a `null` throws inside
  `settings/describe` and aborts the Desktop welcome at startup. When schemastery
  cannot be resolved the export stays `undefined`; the plugin still works, it only
  loses the typed row config.

Adding a shipped file means adding it to `files` in `package.json` **and** to the
required list in `.github/workflows/ci.yml` and `release.yml`; otherwise the release
gate fails (or worse, silently ships less than the README shows).

### 2. Config normalization: tolerant read, strict write

- Read path is tolerant. `normalizeConfig`, `normalizeCustomLevels`,
  `normalizeRoles`, `normalizeEfforts` and `coerceOverrides` drop what they cannot
  parse and fill defaults. A corrupt or unreadable overrides file must never brick
  the plugin: only `ENOENT` initializes an empty file; everything else is reported.
- Write path is strict. `validatePatch(patch, base)` answers `{ ok, errors }` with
  codes `invalid-section`, `invalid-name`, `malformed-route`, `invalid-target`,
  `dangling-level-reference`, `level-in-use`, `invalid-effort`, `invalid-language`;
  the POST handler answers `400 { ok: false, error, invalid }` before any write.

Do not "improve" one into the other. A tolerant writer silently loses user data; a
strict reader turns a bad file into an unusable plugin.

`language` is the page's interface choice (`auto`, `ca`, `en`), not a routing field:
a missing or unknown stored value reads as `auto` (`normalizeLanguage`), it overlays
like `enabled` in `mergeOverrides`, and a POST that names anything else fails
`validatePatch` with `invalid-language` before any write. It changes the page's own
copy only — the command keeps printing Catalan and the rest of the interface is
untouched.

### 3. Full-replacement sections

`customLevels`, `roles` and `efforts` are saved by **full replacement**: an omitted
key deletes the entry, and `{}` clears the whole section. The deletion survives a
restart even when `cordis.patch.yml` declared the same key (the merge in
`mergeOverrides` honours `"section" in patch`). `levels` and `presets` merge per key
instead, and drop empty values. `enabled`/`injectTable`/`manageGate`/`potetoMode`/
`manageTeams` are booleans taken by presence.

Swapping one section's semantics for the other — in `store.js`, `config.js` or the
page's POST body — breaks the documented deletion behaviour. Keep the comments in
`store.js` and the `validatePatch` block accurate when you touch this.

### 4. Effort ids

- `EFFORT_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/` (`validEffort`). Empty string means
  "model default", is never stored, and `effortOf()` returns `null` for it.
- Only a level known in that configuration (the three built-ins plus the current
  `customLevels`) may carry an effort. `normalizeEfforts` drops the rest.
- Efforts travel as `reasoning_effort` in the `subagent_route` result, in the
  generated skill table and in the menu hint. The catalog advertises per-model
  efforts (`entry.models[].efforts`, `defaultEffort`) and the UI offers those, but
  `verifyRoutes` checks routes only — an accepted effort is not proof the model
  accepts it.

### 5. One source of truth for the table

The routing table, the skill text, the command, the tool and the page all derive
from `normalizeConfig`/`routingTable` in `lib/config.js`. Never paste a generated
table into `skills/dsh-subagent-driven/SKILL.md`: the placeholder is the contract,
and `buildSkillTable(getConfig())` fills it on every skill load.

`subagent_route` always answers `permitted: "unknown"`: profile settings cannot
prove the calling session's authorization. Do not invent a verdict there; the
caller checks `list_subagent_models`.

### 6. The gate is read, never fabricated

`lib/gate.js` reads `subagent-model-selection-settings` through four surfaces, most
trustworthy first: `settings.describe()` (the row id is the namespace), the live
`subagentModelSelection` service (`current()` on DSH 0.3, `allowedRoutes()` on DSH
0.4), `configEditor.entries()`, and a tolerant walk of the loader tree
(`loader.entries()` may be a generator). A gate that cannot be read is `null` and is
reported as such; it is never guessed into `enabled: false`. Writes go through the
host config editor and only when `manageGate` is on — the page asks, the host writes.
Gate changes apply to new sessions.

### 7. Roles are read from Agent Teams, never fabricated

Agent Teams (`@nanmicoder/dsh-agent-teams`, loader row `agent-teams`) declares its
members' roles in `profiles.<name>.members[].role`. `lib/teams.js` only reads that
row, most trustworthy surface first: `settings.describe()`, the config editor, then a
tolerant walk of the loader tree (`loader.entries()` may be a generator). No readable
row degrades to `source: null` with empty lists, and the command and the page say so;
an absent roster is never filled with plausible names. The four skip reasons
(`empty-role`, `invalid-name`, `reserved-name`, `builtin-collision`) are reported,
never imported.

Importing from the page block or with the bulk `import` command adds only roles that
have no level yet and leaves existing roles untouched; saving the page validates and
writes this plugin's own `roles` through `validatePatch`/`writeOverrides`. The
explicit `import <role> <level>` and `role <name> <level>` forms set that role's
level directly and may replace its current level; `import <role> <level>` accepts a
name Agent Teams does not declare only because it is an explicit plugin name that
the same validation still checks.

The one write this plugin may make into that row is the opt-in member route.
`manageTeams` (default off) allows `team apply <profile>` and `POST
/api/subagent-routing/teams { profile }` to carry the routed members into
`profiles.<name>.members[].provider/model/reasoning_effort` through the host config
editor. `writeTeamRoutes` only touches members the row already declares, never creates a
profile or a member, and reports `no-entry`/`no-editor`/`empty`/`rejected` instead of
forcing anything. Agent Teams applies the new routes when it remounts. `team [<profile>]`
and the GET side stay read-only.

### 8. Images are real captures or a generated icon — never a mockup

The nine PNGs in `docs/images/en/` are **live captures** of this plugin's running UI
(DeepSeek Harness Web, English), taken from a host booted from this working tree: a
scratch `DSH_HOME` (the recipe's `.capture/home`, removed afterwards) whose profile
copied the shipped web template and linked this checkout, started with
`--profile capture --no-open --port 0`, then driven over raw CDP by
`chrome-headless-shell` with `docs/verification/tools/cdp.mjs` and the
`docs/verification/tools/steps-cap-*.json` step scripts. The capture-only overlays are
`docs/verification/dsh-web-capture.yml` (the plugin row for a `--patch` host) and
`dsh-web-capture-settings.yml` (the Agent Teams row for the installed-profile host).
Each step script names the page and the screenshot it takes; `docs/images/MANIFEST.md`
maps every shipped file to what it shows and to the script that produced it, and
`docs/notes/capture-live-gui.md` holds the host command, the profile recipe and the
values that must appear. To refresh a capture, re-run that pass — do not touch the PNG.

`assets/icon.png` is the one generated asset, drawn from `docs/screenshots/src/icon.html`
with the command in `docs/screenshots/README.md`; re-run it instead of editing the file.

Everything else under `docs/screenshots/src/` (the `routing-flow`, `agent-teams`,
`gate-read` and `settings-panel` HTML and their `en/`/`zh/` copies) is the **retired
mockup set**: kept as history, not as a source of shipped images. No diagram ships today,
and no Catalan or Chinese capture does either — so there is no root `docs/images/*.png`
set and no `docs/images/zh/`.

Never ship a hand-rendered mockup as a screenshot, and never caption a diagram as if it
were the app: a mockup presented as a capture is the one thing this repository does not
publish. If you add a diagram later, its caption says it is a diagram; if you add a
screenshot, it comes from a real host and `MANIFEST.md` records how.

### 9. The plan compiler routes members, never approves a team

`lib/team.js` is pure: it takes the normalized config, one request and the readable Agent Teams profiles, and returns `{ ok, errors, plan }`. It compiles the payloads the `agent-teams` plugin takes: `create` (a staged roster plus ordinary-work DAG, because `agent_teams_create`'s plan accepts only `work`), and `qualityTasks` (the `requirements`, `implementation`, `verification`, `review`, `repair` and `integration` gates that need `agent_teams_create_task` and its explicit contract). It never calls a tool, never writes another plugin's row and never approves: the plan is always `approval: "required"`.

Route provenance is part of the answer (`role`, `kind`, `declared`, `suggested`, `inherited`). A configured role wins over a route declared in the Agent Teams profile, and the disagreement is reported as `declared-overridden` instead of applied silently. Quality contracts are validated before anything reaches Agent Teams (`incomplete-contract`, `unknown-dependency`, `dependency-cycle`, `work-depends-on-quality`); a plan with any error is `ok: false` with a null plan.

`potetoMode` adds the second shipped skill (`dsh-poteto-mode`) to the same provider. It changes what the model reads, never what the plugin writes.

## The gate: commands to run before you report

```bash
npm run check        # node --check on lib/index.js, client.js, config.js, store.js, gate.js, teams.js, team.js (seven of the eight lib modules; lib/skill.js is not in the script)
npm test             # config-smoke, gate-smoke, store-smoke, skill-smoke, client-smoke, teams-smoke, team-smoke, compat-smoke
npm pack --dry-run   # the published artifact: file list, nothing missing, nothing dev-only
```

`npm test` is the eight `node test/*-smoke.mjs` suites chained; one alone runs with
`node test/gate-smoke.mjs`. CI runs the same three plus a tarball assertion that
`lib/`, `assets/`, `skills/`, `locale/`, `docs/images/`, `cordis.patch.yml` and the
root documents are all inside and that `test/`, `.github/` and
`docs/{screenshots,verification,notes,research}/` are not. `release.yml` repeats it
before `npm publish`. If a suite is red, the gate is red — do not report a task done
on the strength of the ones that pass.

## Adding a level safely

1. Send the **complete** `customLevels` map as a patch (or save from the page):
   `{ "customLevels": { …existing, "tier": "provider/model" } }`. An omitted entry is
   a deletion.
2. Use a name that matches `^[a-z][a-z0-9_-]{0,63}$`, is not a reserved key
   (`__proto__`, `prototype`, `constructor`, `then`, …) and is not one of the built-in
   levels (`flash`, `strong`, `premium`) or task kinds — those are rejected as
   `invalid-name`.
3. The route is `provider/model` with no spaces; the model side may contain slashes
   (`custom/org/model` is provider `custom`, model `org/model`).
4. To use it, point a role at it with the complete `roles` map. A role that names a
   level that does not exist is `dangling-level-reference`.
5. To remove a level, first remove or repoint every role and effort that mentions it
   (`level-in-use`). The three built-in levels cannot be removed; only their routes
   change, through `levels`.
6. Confirm with `/dsh-subagent-routing verify` (advertised in the catalog, not
   authorized for the session) and `npm test`.

## Adding an effort safely

1. Send the **complete** `efforts` map: `{ "flash": "low", "premium": "" }`. `""`
   clears that level's effort (model default); a dropped key clears it too.
2. The key must be a known level (built-in or current custom); the value must match
   `EFFORT_RE`. Anything else is `invalid-effort`/`dangling-level-reference` and the
   whole patch is refused before it is written.
3. It reaches the model only as `reasoning_effort` from `subagent_route` — passing it
   to `subagent`, `subagent_fork` or an Agent Teams member is the caller's job, and
   the plugin does not verify that the model accepts it.
4. `npm test` covers the pure resolution in `test/config-smoke.mjs`; add a case there
   whenever the effort rules change.

## Adding a task kind (only when it is really needed)

`KINDS` and `DEFAULT_PRESETS` plus `KIND_LABEL` in `lib/config.js`, the `presets`
schema in `lib/index.js`, the duplicated `KINDS` and labels in `lib/client.js`, the
`meta.description` in `locale/en.json` and `locale/ca.json` if the text changes, the
routing table in the three READMEs, and a case in `test/config-smoke.mjs`. The order
of `KINDS` is the order of the menu and the skill table.
