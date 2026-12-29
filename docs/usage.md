# Using @aleixrocal/dsh-subagent-routing

This is the task-oriented guide to the plugin. For installation, the default
routing table and the live screenshots, start with the [README](../README.md).
For the guarantees a developer must not break, read [AGENTS.md](../AGENTS.md).

## Architecture

The plugin has a host half and a web half, both driven by one configuration:

- [lib/index.js](../lib/index.js) registers the skill provider, the
  `/dsh-subagent-routing` command, the three HTTP routes and (when the optional
  `tools` service exists) the `subagent_route` and `subagent_team_plan` tools.
- [lib/client.js](../lib/client.js) serves the configuration page and the
  composer badge through `window.__ModuleLoader__.load`.
- [lib/config.js](../lib/config.js) is the pure decision layer: levels, task
  kinds, presets, roles, efforts, validation, route verification and the
  generated skill table all come from it.

Every surface resolves the same live configuration: the row declared in
[cordis.patch.yml](../cordis.patch.yml), overlaid by the user's overrides in
`~/.local/state/dsh-subagent-routing/settings.json` (the directory can be moved
with `DSH_SUBAGENT_ROUTING_STATE`). There is no build step and no runtime
dependency. The module map and the configuration flow are in
[development.md](development.md).

## Surfaces

| Surface | What it provides |
|---|---|
| `dsh-subagent-driven` skill | The routing table generated from the live configuration; the text is rebuilt on every skill load. |
| `dsh-poteto-mode` skill | A second skill served by the same provider only while `potetoMode` is on. |
| `/dsh-subagent-routing` command | Status, presets, verification, level/role writes, Agent Teams role import and team routes. |
| HTTP routes | `/api/subagent-routing/config`, `/api/subagent-routing/catalog` and `/api/subagent-routing/teams` for the page and other local consumers. |
| `subagent_route` tool | Resolves one task kind or one role to level, `provider/model`, `reasoning_effort` and `permitted: "unknown"`. |
| `subagent_team_plan` tool | Compiles a routed Agent Teams roster, work DAG and quality-gate tasks; validates them and never approves. |
| Configuration page | `ConfigPage` in three slots: `plugins.row.config`, `plugins.bundle.config` and `settings.section`. |
| Composer badge | A separate `RoutingIndicator` component in `conversation.input.left`, with its kind menu. |

The two tools are registered only when DSH provides the `tools` service. The
skills, command and page keep working in a composition without it. The client
is a web client (`dsh.client.platform: "web"`, `immediately: true`) and does
not inject any other client package. DSH has no
`settings.plugin.item` slot, so the plugin does not target it. Every slot
mount goes through `mountSlot`: when the host offers `slots.inject`, the actual
registration is deferred until that slot is declared, and a slot the host never
declares simply does not render. The report on `window.__dshSubagentRouting`
marks a surface `mounted` as soon as `slots.inject` (or a direct `register`)
accepts it; it records `skipped` only when `slots.inject` or its registration
callback throws. Without `slots.inject`, a direct `register` failure is recorded
under `failures`. The report does not detect a never-declared slot as skipped.

## Configuring routing

Use the configuration page under *Settings → Plugins → Subagent routing* or the
Settings sidebar entry. It edits:

- the three levels (`flash`, `strong`, `premium`) and their `provider/model`;
- custom levels and named roles;
- the preset for each of the eight task kinds;
- the reasoning effort per level;
- `enabled`, `injectTable`, `potetoMode`, `manageGate` and `manageTeams`;
- the page's own language (`auto`, `ca` or `en`); the command stays in Catalan.

*Save* writes the overrides atomically. *Apply to the gate* and *Apply routes*
write another plugin's row only when `manageGate` or `manageTeams` is on, and
always through the host config editor. Without that permission the page reports
why it cannot write. *Discard my changes* removes the overrides file.

The command offers the same routing operations without the page:

| Command | Effect |
|---|---|
| `/dsh-subagent-routing` (or `status`) | Current routing, gate and preset summary. |
| `presets` | Task, level and route table. |
| `verify` | Checks the fixed and custom level routes against the live catalog. |
| `set <level> <provider/model>` | Pins a built-in level in the overrides. |
| `role <name> <level>` | Sets the role to an existing level, replacing its current level if it already has one. |
| `roles` | Lists configured roles and the roles Agent Teams declares (read-only). |
| `import` | Imports every newly discovered role that has no level yet, at its suggested level; existing roles stay untouched. |
| `import <role> <level>` | Sets that role to the given existing level, replacing any current level; the role may be one Agent Teams declares or any valid plugin role name. |
| `team [<profile>]` / `team apply <profile>` | Shows routed members, or writes their routes when `manageTeams` is on. |
| `gate` | Shows the gate value, where it was read from and which routes the table wants. |
| `help`, `reset` | Usage, or discard the overrides. |

Writes are strict. A POST or command that would leave a role pointing at a
missing level, remove a level still in use, use a reserved or unsafe name, or
carry a malformed route is refused before anything is written. Reading is
tolerant: a corrupt overrides file is reported and never replaced with guessed
data. The full rules and error codes are in
[AGENTS.md](../AGENTS.md#2-config-normalization-tolerant-read-strict-write).

`enabled: false` makes the tools refuse calls with `subagent routing is disabled
in this profile`; the status command reports the disabled state. `injectTable`
controls whether the generated table is inserted into the skill body.

## Effort and verification

Each level may carry a reasoning effort such as `low`, `high` or `max`; the
empty value means the model default. `subagent_route` returns it as
`reasoning_effort` (`null` for the model default), the skill table has an Effort
column and the composer menu shows it as a hint.

`reasoning_effort` reaches a model only when the caller passes it. The plugin
does not verify that a model accepts an effort, and `verify` checks routes
against the provider catalog, not session permissions or effort support.

## The tools

### `subagent_route`

Pass exactly one of `kind` or `role`:

```json
{ "kind": "review" }
```

or

```json
{ "role": "scout" }
```

The result carries the resolved `level`, `provider`, `model`, `route`,
`reasoning_effort` and `permitted: "unknown"`. `permitted` is always `"unknown"`:
profile settings cannot prove what the calling session is authorized to use.
Check `list_subagent_models` before delegating explicitly. A missing or disabled
route, an unknown role or kind, or both/neither of `kind` and `role` is rejected
with a clear error.

### `subagent_team_plan`

Pass `team` and either explicit `members` or the name of a readable Agent Teams
`profile`. `tasks` is optional. Each member is routed by role, then by kind,
then by its declared route, then by a suggestion, or inherits the parent route.
Configured roles beat routes declared in the Agent Teams profile, and the
disagreement is reported as `declared-overridden`.

The result is `{ "ok": true, "plan": ... }`. `plan.create` is the payload for
`agent_teams_create` (roster plus ordinary-work DAG); `plan.qualityTasks` are
the tasks for `agent_teams_create_task`. Quality kinds are `requirements`,
`implementation`, `verification`, `review`, `repair` and `integration`; their
contracts (`objective`, `acceptance`, and where applicable `verify`,
`inScope`) and the dependency graph are validated before the result is
returned. An invalid plan throws an error naming the code, for example
`incomplete-contract` or `dependency-cycle`, and `plan.approval` is always
`"required"`. The compiler never calls a tool, never writes another plugin's
row and never approves the plan.

## Agent Teams roles and routes

The `agent-teams` row declares roles at
`profiles.<profile>.members[].role`. The plugin reads that row through
`settings.describe()`, the config editor, then a tolerant walk of the loader
tree. It never invents a role: with no readable row the role lists are empty and
the reply says `source: null`.

`/dsh-subagent-routing roles` and `GET /api/subagent-routing/teams` show the
declared roles, their normalized ids, whether they are configured, a suggested
level and any skipped declarations (`empty-role`, `invalid-name`,
`reserved-name`, `builtin-collision`).

The page's *Agent Teams roles* block and the bulk `import` command only add
roles that are not configured yet. The page shows a role already in the draft
as its current level and labels it *already defined*; its per-role *Import* and
*Import the suggested* controls never replace that level. In the command,
`import` with no arguments adds only newly discovered roles without a level, at
their suggested level, and leaves every existing role alone.

The explicit assignment forms are different: `import <role> <level>` and
`role <name> <level>` set the named role to the indicated level and validate the
complete `roles` map through `validatePatch`/`writeOverrides`. The level must
exist and the name must be valid, but a role that already has a level is
replaced with the indicated one. `import <role> <level>` accepts a role Agent
Teams declares or any valid plugin role name.

Writing routes into the Agent Teams row is opt-in: `manageTeams` is off by
default. With it on, `team apply <profile>` or
`POST /api/subagent-routing/teams { "profile": "..." }` writes `provider`,
`model` and `reasoning_effort` for members the row already declares, through
the host config editor. It never creates a profile or a member. Agent Teams
applies the new routes when it remounts.

## Poteto mode

`potetoMode` makes the same skill provider also list `dsh-poteto-mode`. The
skill carries the live table and the routing-aware poteto summary: plan on the
strong tier, implement on flash in verifiable units, verify the real artifact,
review on premium, and run Agent Teams as a staged DAG with a route per member.
It is a summary, not the full pstack playbook library; pstack is not installed
or changed by this plugin.

## Limits

- **Authorization is not decided here.** `subagent_route` always answers
  `permitted: "unknown"`. The subagent gate is read through four surfaces and is
  never guessed; gate changes apply to new sessions.
- **Catalog verification is not permission or model support.** `verify` can say
  a route is advertised, unknown or unavailable; it cannot prove an accepted
  effort or the calling session's authorization.
- **Agent Teams data is read-only unless opted in.** Roles come only from a
  readable `agent-teams` row. `manageTeams` writes existing member routes only.
- **A plan is not an approval.** `subagent_team_plan` validates and returns
  payloads; creating, approving and running a team stay with Agent Teams and
  the user.
- **Compatibility is bounded by the manifest.** `engines.dsh` is
  `^0.3.0-rc.4 || ^0.4.0-rc.1` (verified on 0.3.0-rc.4 and 0.4.0-rc.1); see
  [maintenance.md](maintenance.md). The plugin has no build step and no runtime
  npm dependencies.
