# Verifying @aleixrocal/dsh-subagent-routing

Verification is layered. A fast offline gate answers most questions without a
Harness; composition checks use fake services; a real-runtime check proves the
installed plugin against the running DSH; a GUI check proves what a browser
actually renders. Each layer has a different limit. The contract being checked
is in [AGENTS.md](../AGENTS.md), and the hands-on development map is in
[docs/development.md](development.md).

## The verification ladder

| Layer | Command or setup | Proves | Does not prove |
|---|---|---|---|
| Offline module checks | `npm run check` | Seven of the eight `lib` modules parse as JavaScript: the seven named by the `check` script, with `lib/skill.js` not in the script. | Runtime behavior or compatibility. |
| Offline smoke suites | `npm test` | Pure routing logic, store behavior, skill provider, plan compiler, fake-service wiring, client registration with a fake React/Cordis and the DSH tool/manifest shape. | A real host loads or exposes anything. |
| Tool contract probe | Real `@deepseek-ai/dsh-tools` `defineTool`/`NativeToolRegistry` (inside the 0.4.0-rc.1 installation) | Both tool definitions pass the real registry contract and execute. | Other plugin surfaces or a composed profile. |
| Isolated real runtime | DSH `0.4.0-rc.1` with a temporary `DSH_HOME` and a packed tarball | The plugin installs, composes, registers its routes/tools/gate/Agent Teams readers and answers in a real process. | Visual rendering quality or the user's own profile. |
| Real GUI | A browser against the isolated host | The page and badge mount in the real client and a user can interact. | Every edge case; manual acceptance still matters. |

## Offline gate and what the suites cover

Run from the repository root:

```bash
npm run check
npm test
npm pack --dry-run --json
```

`npm run check` runs `node --check` on `lib/index.js`, `client.js`, `config.js`,
`store.js`, `gate.js`, `teams.js` and `team.js` — seven of the eight `lib`
modules. `lib/skill.js` exists but is not in the current `check` script, so the
syntax check does not cover it; the skill suite exercises its behavior.

The eight suites in `npm test` need no running Harness and no network:

| Suite | What it pins |
|---|---|
| `test/config-smoke.mjs` | Pure routing defaults, malformed routes, preset/role/effort resolution, strict patch validation, a fake provider catalog and the generated skill table; also drives the plugin's HTTP handlers with a fake Cordis context and temporary state. |
| `test/gate-smoke.mjs` | The four gate read surfaces, diagnostics and the write through the config editor, with fake services. |
| `test/store-smoke.mjs` | Overrides, tolerant reads, atomic writes, partial merge and full-replacement sections in a temporary state directory. |
| `test/skill-smoke.mjs` | The skill provider serves the package Markdown with the `<!-- ROUTING_TABLE -->` marker replaced from live config, including the second poteto skill when enabled. |
| `test/client-smoke.mjs` | The bundle registers under the package name; `ConfigPage` mounts in the three page slots and the separate badge in `conversation.input.left`; the retired `settings.plugin.item` is absent; badge/menu helpers and fake React/Cordis rendering work. |
| `test/teams-smoke.mjs` | Read-only Agent Teams role discovery through settings, config editor and loader; normalization, deduplication, skip reasons; no write reaches another plugin's row unless explicitly tested. |
| `test/team-smoke.mjs` | Route provenance and drift, work/quality split, quality contracts and dependency-graph validation, both skills from one provider, the registered plan tool and the `plans` field of the teams route. |
| `test/compat-smoke.mjs` | The DSH 0.4.0-rc.1 contract (also pinned for 0.3.0-rc.4): `defineTool`/`ValueSchemaSpec` authoring maps, the raw schemas compiled from them, both registered tools executing with renderers, executable invalid-argument paths, the client manifest and `engines.dsh`. |

Run one suite directly with `node test/config-smoke.mjs` (or any other name).

### The limit of `compat-smoke`

`compat-smoke` is a regression net, not a running-Host test. In plain Node the
checkout cannot resolve `@deepseek-ai/dsh-tools`, so `lib/index.js` uses its
small local fallback compiler (the same fallback also covers a host where the
package lookup fails). The suite checks that the authored options are the
`ValueSchemaSpec` property maps (not the old raw JSON Schema root), that the
compiled parameters and output are in the enforced JSON Schema subset, and that
the registered tools execute and render. The fallback was compared against the
real host compiler for the same inputs; equality of the two compilations is a
separate probe, not part of `npm test`.

The proof against the **real registry** is done with the runtime's own
`@deepseek-ai/dsh-tools` (`defineTool`) and
`@deepseek-ai/dsh-tool-registry-native` (`NativeToolRegistry`) from the
0.4.0-rc.1 installation (inside Desktop's `app.asar` in the packaged app). Both
definitions pass registration, both names are listed, `subagent_route` resolves
`kind` and `role` with `reasoning_effort` and `permitted: "unknown"`, and
`subagent_team_plan` returns an unapproved plan. The separate real-runtime pass
below confirms the same through the composed host's `Tool.listTools`.

## Isolated real-runtime check

Never install a test build into the user's profile or its real state. Give the
process a fresh temporary home and a separate routing state directory, then
install the packed tarball there. On Windows PowerShell, for example:

```powershell
$tmp = Join-Path $env:TEMP ("dsh-routing-verify-" + [guid]::NewGuid().ToString("N"))
$env:DSH_HOME = Join-Path $tmp "home"
$env:DSH_SUBAGENT_ROUTING_STATE = Join-Path $tmp "routing-state"
New-Item -ItemType Directory -Force -Path $env:DSH_HOME, $env:DSH_SUBAGENT_ROUTING_STATE | Out-Null

# Build the candidate tarball in the repository and install it into a disposable profile.
npm pack --pack-destination $tmp
dsh plugin --profile verify add (Join-Path $tmp "aleixrocal-dsh-subagent-routing-0.6.2.tgz")
dsh --profile verify --no-open --port 0
```

On Linux/macOS use a temporary directory with `DSH_HOME` and
`DSH_SUBAGENT_ROUTING_STATE` exported for the same commands. The `dsh` binary
must be the installed `0.4.0-rc.1` runtime (the 0.6.1 repair was verified on
`0.3.0-rc.4`); confirm the running version rather than an unrelated copy on
`PATH`. The port is printed with a per-process token in the URL. Leaving the
user's own `DSH_HOME` untouched is the point of the exercise: the real profile's
settings file must keep the same hash before and after.

Check in that isolated host:

1. **Tools are present.** In a tool-enabled session, `Tool.listTools` (or the
   `cordis_inspect` `Tool.listTools` provider) includes both `subagent_route`
   and `subagent_team_plan`. Call `subagent_route` with `{ "kind": "explore" }`
   and `{ "role": "<configured role>" }`; check the route, effort and
   `permitted: "unknown"`. Call `subagent_team_plan` with a small `team` and
   `members` roster and check `ok: true` and `approval: "required"`.
2. **HTTP routes answer.** `GET /api/subagent-routing/config`, `/catalog` and
   `/teams` return JSON in a session carrying the host's credentials; the
   catalog reflects the configured providers. An invalid `POST` to `/config`
   returns `400` with an `invalid` list and does not write state. A `teams` POST
   without `manageTeams` returns `403 not-managed`.
3. **Gate and Agent Teams are read, not fabricated.** `/dsh-subagent-routing
   gate` and `GET /config` report the gate value or unreadable honestly; with
   `manageGate` on, a gate write goes through the config editor. `roles` and
   `GET /teams` show roles only when the `agent-teams` row is readable; `source`
   is `null` and the lists are empty otherwise.
4. **Client is mounted.** The served client is the package's `./client`
   bundle. In the browser the settings page is reachable from the Plugins page
   and the Settings sidebar; the composer badge appears where the host's
   session state allows it, and opening it shows the kinds. Check
   `window.__dshSubagentRouting` for the mount report (`mounted`, `skipped`,
   `failures`). With `slots.inject`, `mountSlot` defers registration until the
   slot is declared and records the surface as `mounted` as soon as `inject`
   accepts it, before the slot exists; `skipped` is recorded only when
   `slots.inject` or its registration callback throws. A slot the host never
   declares simply does not render and is not detected as skipped by the
   report. Without `slots.inject`, a direct `register` failure is recorded
   under `failures`.
5. **Tarball shape.** The tarball lists the 35 expected files and does not
   contain `test/`, `.github/`, `.agent-teams/`, `docs/verification/`,
   `docs/notes/`, `docs/research/`, `docs/screenshots/` or the four root
   `docs/*.md` guides. The repository's gate prints the exact required and
   forbidden lists; keep the runner's `npm pack` JSON shape in mind (see
   [maintenance.md](maintenance.md#npm-pack---dry-run---json-output-format)).

The independent verification of the 0.4 compatibility pass used exactly this
pattern: an isolated temporary `DSH_HOME` and `DSH_SUBAGENT_ROUTING_STATE`, a
disposable profile seeded from the packed tarball, and the installed 0.4.0-rc.1
runtime with Agent Teams 0.1.34. It did not edit repository files or the user's
profile. The 0.6.1 repair used the same pattern on 0.3.0-rc.4.

## Historical evidence in this repository

- [docs/verification/README.md](verification/README.md),
  `README-round2.md` and `README-round3.md` are historical browser/verification
  reports. They name older plugin versions, counts and findings; read them as
  history and provenance, not as current gate results.
- [docs/notes/capture-live-gui.md](notes/capture-live-gui.md) records the host
  and capture recipe used for the shipped screenshots;
  [docs/images/MANIFEST.md](images/MANIFEST.md) maps each image to what it
  shows. The nine captures are real captures of the UI at the time they were
  taken, not mockups and not a substitute for a fresh runtime check.
- [AGENTS.md](../AGENTS.md) is the invariant and evidence-boundary reference:
  especially the manifest, gate, Agent Teams and image rules. The release
  workflow and publication evidence live in
  [docs/release/publish.md](release/publish.md) and
  [CONTRIBUTING.md](../CONTRIBUTING.md).

## What the tests do not prove

- They do not prove the user's profile is authorized for a route:
  `permitted: "unknown"` is intentional. `list_subagent_models` is the
  authorization check.
- They do not prove a model accepts a reasoning effort; `verify` checks routes,
  and even an advertised route is not proof of session permission.
- A passing `compat-smoke` does not prove `Tool.listTools` in a live host; that
  is the real-runtime layer. A passing fake-service suite does not prove a real
  settings/config-editor/loader tree.
- The fake-React `client-smoke` suite does not prove layout, styling, keyboard
  behavior or visual contrast in a browser. Use a real GUI check for UI changes.
- Agent Teams plans are compiled and schema-validated here; the Agent Teams
  runtime remains the authority on creating and running a team. The plugin never
  approves a plan and never calls a team tool.
