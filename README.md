<p align="center">
  <img src="assets/icon.svg" width="72" height="72" alt="Plugin icon: three levels connected to the same route">
</p>

# dsh-subagent-routing

<p align="center">
  <a href="README.md"><b>English</b></a> · <a href="README.ca.md">Català</a> · <a href="README.zh.md">中文</a>
</p>

<p align="center">
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/AleixRocal/dsh-subagent-routing/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/AleixRocal/dsh-subagent-routing?sort=semver&label=release&display_name=tag"></a>
  <a href="https://www.npmjs.com/package/dsh-subagent-routing"><img alt="npm package" src="https://img.shields.io/npm/v/dsh-subagent-routing"></a>
  <a href="https://www.npmjs.com/package/dsh-subagent-routing"><img alt="npm downloads per week" src="https://img.shields.io/npm/dw/dsh-subagent-routing"></a>
  <a href="https://www.npmjs.com/package/dsh-subagent-routing"><img alt="npm downloads per month" src="https://img.shields.io/npm/dm/dsh-subagent-routing"></a>
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/AleixRocal/dsh-subagent-routing"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/github/license/AleixRocal/dsh-subagent-routing"></a>
  <img alt="Node 22 or higher" src="https://img.shields.io/badge/node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white">
  <img alt="DeepSeek Harness plugin" src="https://img.shields.io/static/v1?label=DSH&message=plugin&color=8957e5">
</p>

<p align="center"><b>Choose which model each subagent runs with, and check that the session allows it.</b></p>

The plugin brings three surfaces over the same routing table, and one page to edit it:

- **The `dsh-subagent-driven` skill**, served by the plugin with the routing table generated from the live configuration.
- **`/dsh-subagent-routing`** to see the status, list presets, verify the routes against the provider catalog and pin a level.
- **The `subagent_route` tool**, which answers with the configured route for a task kind; session authorization is checked separately.
- **The configuration page** under *Settings → Plugins*, to change the three levels, the presets and the toggles, and to apply the table to the subagent gate.

That same route is what you have to pass to each Agent Teams member: without explicit `provider`/`model`, the member inherits the parent's model.

![Routing flow](docs/images/en/routing-flow.png)

<sub>**Flow diagram** (made for this README, not a screenshot of the app): a task kind enters `subagent_route`, which returns the level, the `provider/model` and `permitted`; the route is passed to `subagent`/`subagent_fork` or to each Agent Teams member. Editable source: `docs/screenshots/src/en/routing-flow.html`.</sub>

> **In short:** a routing table for DSH subagents. Every task kind resolves to a level and a `provider/model` route; the plugin serves that table as a skill, a slash command and a `subagent_route` tool, and tells you whether the session's subagent gate allows the route.

If you delegate work to subagents (or to an Agent Teams team) and want the cost to keep following the *plan strong, implement cheap, review strong* rule without repeating the model on every call, this plugin is the table and the control: the decision is made once, it is read from the live configuration and it reaches the agent.

## Installation

### From source (the only way available today)

```bash
git clone https://github.com/AleixRocal/dsh-subagent-routing.git
# Linux and macOS
dsh plugin --profile <profile> add link:/path/to/clone
# Windows
dsh plugin --profile <profile> add link:C:/Users/<user>/pluguins_dsh/dsh-subagent-routing
```

`dsh plugin` passes the arguments to pnpm inside the profile directory, so the `link:` specifier leaves a dependency that points at the checkout: code changes show up without reinstalling. Check that the bundle is listed in the profile's `dsh.profile.bundles` (if it is not there, add `dsh-subagent-routing`) and open a **new session** so that it is recomposed and the command, the skill and the page show up.

### From npm

The package is published as [`dsh-subagent-routing`](https://www.npmjs.com/package/dsh-subagent-routing):

```bash
dsh plugin --profile <profile> add dsh-subagent-routing
```

Check that the bundle is listed in the profile's `dsh.profile.bundles` (if it is not there, add `dsh-subagent-routing`) and open a **new session** so the command, the skill and the page show up.

### From the market

The plugin is listed in the DSH market catalog, so it appears under *Settings → Plugins → Discover*: search for `dsh-subagent-routing` and install it from there. The catalog entry resolves the version from npm, so Discover always offers the published release.

Requires DSH with the `skills`, `commands` and `webServer` services (the `subagent_route` tool is added when `tools` is present) and Node ≥ 22. The plugin has no runtime dependencies.

## Routing table

| Task kind (`kind`) | What it covers | Level | Route |
|---|---|---|---|
| `explore` | explore repo, search, reading | `flash` | `opencode-go/deepseek-v4.1-flash` |
| `implement` | scoped mechanical editing | `flash` | `opencode-go/deepseek-v4.1-flash` |
| `test` | writing or repairing tests | `flash` | `opencode-go/deepseek-v4.1-flash` |
| `refactor` | multi-file refactor | `strong` | `opencode-go/deepseek-v4-pro` |
| `debug` | subtle bug or unknown cause | `strong` | `opencode-go/deepseek-v4-pro` |
| `plan` | planning and design | `strong` | `opencode-go/deepseek-v4-pro` |
| `review` | diff review or critical decision | `premium` | `opencode-go/kimi-k3` |
| `migrate` | high-risk migration or second opinion | `premium` | `opencode-go/kimi-k3` |

And the three levels:

| Level | Model | Cost | For what |
|---|---|---|---|
| `flash` | DeepSeek V4.1 Flash | low / volume | exploration, simple edits, tests, boilerplate |
| `strong` | DeepSeek V4 Pro | medium | refactors, subtle bugs, planning |
| `premium` | Kimi K3 | high / selective | final review, second opinion, stuck problems |

This is the **default** configuration (the one in `cordis.patch.yml`). The one that rules is the live one: changing a level changes the route of every `kind` that uses it, and the skill's table is regenerated when the skill loads.

## Custom levels and roles

Besides the three fixed levels, you can declare **custom levels** (`customLevels`) and **named roles** (`roles`) that point at them. They are two ordered maps, separate from the presets per task kind:

- `customLevels` — *name → `provider/model`* map: new levels added to the usual three (`flash`/`strong`/`premium`), which cannot be removed or renamed (their route can be changed, though).
- `roles` — *role name → level name* map: a name that selects a routing preset. The referenced level can be one of the three fixed ones or a custom one.

The `subagent_route` tool accepts `kind` **or** `role` (never both at once): with `role`, it resolves the role to its level and returns the route. Both sections are saved by **full replacement**: an omitted key deletes the entry, and an empty `{}` map deletes the whole section — the deletion persists after a restart, even if `cordis.patch.yml` declared the same key. The API rejects with `400` and a list of errors (`invalid`) any edit that would leave a role pointing at a level that does not exist (`dangling-level-reference`), that would delete a level still referenced by a role (`level-in-use`), unsafe or reserved names (`invalid-name`), collisions with the fixed levels/`kind`s, or malformed routes (`malformed-route`). Level and role names start with a lowercase letter and allow up to 64 characters: lowercase letters, digits, hyphens and underscores; `__proto__` and the like are excluded.

## Configuration

![Plugin configuration page](docs/images/en/settings-panel.png)

<sub>**Component render, not a screenshot of the running app:** the drawing comes from the real CSS and text of `lib/client.js`, with the values declared in the profile. Source: `docs/screenshots/src/en/settings-panel.html`.</sub>

| Control | What it does |
|---|---|
| Routes per level | The model for each `flash` / `strong` / `premium` level, as `provider/model` |
| Custom levels | Add a name and a route, edit the route or remove the level if no role uses it |
| Roles | Add a name, select a fixed or custom level, change the level or remove the role |
| Presets per task kind | Which level applies to exploring, implementing, tests, refactor, debug, planning, review and migrate |
| Serve the table | Whether the skill, the command and the tool answer with the table or stay neutral |
| Generate the table inside the skill | Whether the skill embeds the generated table when it loads |
| Allow writing the model gate | Whether the *Apply to the gate* button may touch the profile's subagent policy |

The route selectors keep every model in the catalog and accept hand-written routes, including ids with slashes (`custom/org/model`). Reassign or remove the roles before removing a level in use. *Save* persists both complete maps; *Apply to the gate* includes the fixed and custom routes, without duplicates. The presets per task kind keep pointing at the three fixed levels.

Changes are stored as user overrides in `~/.local/state/dsh-subagent-routing/settings.json`, on top of the `config` declared in `cordis.patch.yml`. The *Discard my changes* button deletes that file. The directory can be changed with `DSH_SUBAGENT_ROUTING_STATE`.

Saving replaces the configuration file atomically. If the write or the replacement fails, the previous content is kept and the API/command returns an error; the page does not announce "Saved". A failed reset also returns an error. Only `ENOENT` initializes an empty configuration: read errors (`EACCES`, `EIO`), a directory where the file should be, invalid JSON or a JSON value that is not an object block the read and the merge without overwriting unknown data. An explicit reset without a patch may delete the corrupt file; a reset with a patch requires recovering the previous state first.

`verify` distinguishes advertised routes (`✓`), models absent from the advertised catalog (`✗`, without discarding an exact lookup) and providers/catalogs that cannot be verified (`?`). None of these results proves session permissions.

### The command

```text
/dsh-subagent-routing — subagent routing status
  (no arguments)      current status
  presets             task → level → route table
  verify              checks the fixed and custom routes against the live catalog
  set <level> <route>   pins flash|strong|premium to provider/model
  role <name> <level>   pins a role to an existing level
  gate                subagent gate status and how to change it
  reset               discards my overrides
```

Example output with the default configuration and a gate that allows the three routes:

```text
$ /dsh-subagent-routing
Routing: active
  flash    opencode-go/deepseek-v4.1-flash
  strong   opencode-go/deepseek-v4-pro
  premium  opencode-go/kimi-k3
Subagent gate: enabled · 3 route(s): opencode-go/deepseek-v4.1-flash, opencode-go/deepseek-v4-pro, opencode-go/kimi-k3
Presets: explore=flash implement=flash test=flash refactor=strong debug=strong plan=strong review=premium migrate=premium
```

```text
$ /dsh-subagent-routing presets
Task         Level    Route
  explore    flash    opencode-go/deepseek-v4.1-flash
  implement  flash    opencode-go/deepseek-v4.1-flash
  test       flash    opencode-go/deepseek-v4.1-flash
  refactor   strong   opencode-go/deepseek-v4-pro
  debug      strong   opencode-go/deepseek-v4-pro
  plan       strong   opencode-go/deepseek-v4-pro
  review     premium  opencode-go/kimi-k3
  migrate    premium  opencode-go/kimi-k3
```

## The subagent gate

![How the subagent gate is read](docs/images/en/gate-read.png)

<sub>**Gate diagram** (made for this README): the four read surfaces, what each value means and the write path. Source: `docs/screenshots/src/en/gate-read.html`.</sub>

Whether a route exists and whether the session allows it are two different things. The one that decides the second is the `subagent-model-selection` policy (`{ enabled, allowedModels }`), a row from another plugin:

- If it is disabled, a subagent can only run with the parent's model.
- If it is enabled, only with the routes it lists.
- If it cannot be read in this profile, the plugin says so and does not guess: `permitted: "unknown"`.
- **Gate changes only affect new sessions.** The page reminds you of it and the `/dsh-subagent-routing gate` command explains it.

The plugin reads the gate through four surfaces, from the most reliable to the least: the settings registry (where the namespace is the **row id**, not the plugin name), the live `subagentModelSelection` service, the flat list of rows in the configuration editor, and finally a tolerant walk of the loader tree. The *Read from:* line distinguishes these four surfaces with different labels (`settings registry`, `live service`, `composed row` and `loader tree`). When *Allow writing the model gate* is on, the *Apply to the gate* button saves it through the profile's configuration editor; if the profile has none, the page reports the reason and does not touch any profile file by hand.

```text
$ /dsh-subagent-routing gate
Subagent gate: enabled · 3 route(s): opencode-go/deepseek-v4.1-flash, opencode-go/deepseek-v4-pro, opencode-go/kimi-k3
Read from: profile settings registry
Routes this table wants: opencode-go/deepseek-v4.1-flash, opencode-go/deepseek-v4-pro, opencode-go/kimi-k3
Change it in Settings → Plugins → Plugin configuration → Subagent, or turn on `manageGate` and do it from this plugin's page.
Gate changes apply to new sessions.
```

The *Read from:* line says which of the four surfaces answered. If none answers, the gate shows as *not readable in this profile* and the page adds which services exist so that the next step is obvious.

## Agent Teams

![Agent Teams: each member's route](docs/images/en/agent-teams.png)

<sub>**Inheritance diagram** (made for this README): a member without explicit `provider`/`model` inherits the parent's route, even if the table says otherwise. Source: `docs/screenshots/src/en/agent-teams.html`.</sub>

An Agent Teams member **inherits the parent's route** if it receives no explicit model: creating the team does not consult this table. For routing to actually arrive, two steps are needed:

1. Ask `subagent_route` for the route with the member's kind of work.
2. Pass explicit `provider` and `model` to `agent_teams_add_member`, or to each `plan.members` if the team is created with the plan.

| Usual member role | Kind of work (`kind`) | Level |
|---|---|---|
| explorer, investigator | `explore` | `flash` |
| implementer, fixer | `implement` | `flash` |
| whoever writes or repairs tests | `test` | `flash` |
| plan designer | `plan` | `strong` |
| subtle-bug debugger | `debug` | `strong` |
| reviewer, second opinion | `review` | `premium` |

If `subagent_route` returns `permitted: "unknown"`, check `list_subagent_models` to confirm the session authorization. If you cannot confirm the exact route, do not force it: leave the member with the parent's model and say so in the report.

## Verification and development

```bash
npm run check   # node --check of lib/index.js, client.js, config.js, store.js and gate.js
npm test        # config-smoke, gate-smoke, store-smoke, skill-smoke and client-smoke
```

The tests need no running Harness:

- `config-smoke` — pure routing: default values, malformed routes, preset resolution, verification against a fake catalog and the skill table.
- `gate-smoke` — the four gate read surfaces, the diagnostics and the write through the editor (with fake services).
- `store-smoke` — overrides and partial merge, in a temporary directory, without touching the real state.
- `skill-smoke` — the skill serves the package Markdown with the table marker replaced and follows the configuration.
- `client-smoke` — the settings-page bundle loads through a stub module loader, and the composer badge, its kind menu and the registration contract are pinned with a fake React and a fake Cordis context.

Before publishing, look at what will travel in the package:

```bash
npm pack --dry-run
```

The tarball must list `lib/`, `skills/`, `locale/`, `assets/` (`icon.svg` for the bundle and the 384×384 `icon.png` for the catalog), `cordis.patch.yml`, `README.md`, `README.ca.md`, `README.zh.md`, `CHANGELOG.md`, `LICENSE` and the 12 images in `docs/images/` (four in `docs/images/`, four in `docs/images/en/` and four in `docs/images/zh/`): a README image that does not travel in the package shows up broken on the plugin detail page on npm and in Discover.

## Catalog and authorization

The plugin's selector enumerates the adapters registered with `llm.listProviders()` and all their advertised models with `llm.listModels(provider)`; it does not filter by the presets or by the gate. The `listConfigurableProviders()` directory only adds configurable providers that are not registered yet. Those have no adapter available to enumerate models. A catalog that fails is distinguished from an empty catalog, and the other providers stay available. If `listProviders()` fails or is unavailable, entries known only from the directory have `registered: null` (registration unknown), not `false`; only a successful enumeration can confirm that a provider is not registered.

Ids are kept exact: in `custom/org/model`, the provider is `custom` and the model is `org/model`. You can write custom routes supported by the adapter even if they are not advertised; verification only confirms presence in the catalog, not absence or runnability. Registering an adapter does not prove valid credentials either.

`list_subagent_models` shows only the routes authorized for the session, **not** the full catalog. The page shows the profile gate, not a proof of the current session's permissions. To avoid false positives, `subagent_route` returns `permitted: "unknown"` while the plugin has no reliable read of the session authorization; check the route with `list_subagent_models` before delegating explicitly. Selecting or saving a route does not modify the gate. Writing the gate still requires `manageGate` and the host editor.

Contracts checked against the DSH `0.2.2-rc.5` installation: `@deepseek-ai/dsh-llm/lib/index.js` (`listProviders`, `listConfigurableProviders`, `listModels`) and `@deepseek-ai/dsh-tool-subagent/lib/index.js` (policy in the session projection and filtered discovery). The upstream `master` consulted reads the live gate, whereas this installation keeps the policy in a session projection. Other versions may enforce the gate differently; the plugin does not replace the host's decision. This change only affects the plugin's route selector, not the native DSH selector.

## Known limitations

- The model catalog comes from the configured provider; if the profile exposes none, the page accepts hand-written routes.
- *Verify* checks that the route is **advertised in the catalog**; it does not make a real call to the model. The real test is launching a `subagent` with the route and seeing that it does not fail with `is not allowed for this Session`.
- A gate that cannot be read in this profile is a fact, not an error: `permitted` stays `unknown` and the plugin never guesses it.
- `kimi-k3` does not have zero retention verified in this installation: treat it as non-ZDR.

## Repository structure

```text
lib/
  index.js     host: skill, command, page API and the subagent_route tool
  client.js    configuration page (plugins.row.config and plugins.bundle.config slots)
  config.js    pure logic: levels, presets, routes, skill table, verification
  gate.js      subagent gate read and write
  store.js     user overrides
  skill.js     skill provider, with the generated table
skills/dsh-subagent-driven/  skill body and REFERENCE.md
locale/        display metadata (en, ca)
assets/        SVG icon (bundle) and raster PNG (catalog)
docs/images/   README images, with relative paths
docs/screenshots/src/  HTML sources of the renders
test/          smoke tests without a Harness
cordis.patch.yml  loader row and default configuration
```

## Contributing

- Run `npm run check && npm test` before opening a PR.
- The routing logic lives only in `lib/config.js`: if a change affects the table, the presets or the verdict, the smoke test must be able to prove it without services.
- The page texts come in pairs: the Catalan keys in `lib/client.js` and the translation in `locale/`; the metadata, in `locale/en.json` and `locale/ca.json`.
- The README images are generated from `docs/screenshots/src/`; the command is in `docs/screenshots/README.md`. Do not edit the PNGs by hand.

## License

MIT (the `license` field of `package.json`). Issues and proposals: [github.com/AleixRocal/dsh-subagent-routing/issues](https://github.com/AleixRocal/dsh-subagent-routing/issues).

<p align="center">
  <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white" alt="powered by dsh"></a>
</p>
