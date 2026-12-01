# Live GUI capture log (t7)

Date: 2026-12-01, Europe/Madrid. Workspace: `C:/Users/Aleix/Documents/pluguins_dsh/dsh-subagent-routing`
(plugin version **0.3.0**, git `9bc5cfb` + working tree).

## What was launched

Two real DSH Web hosts were booted from this working tree and driven over raw CDP
with `chrome-headless-shell 156` (`docs/verification/tools/cdp.mjs`, extended here
with `hook`, `type`, `press`, `locale`, `scroll` and element-clip steps).

### A. Patch overlay host (the documented method)

```
dsh --patch docs/verification/dsh-web-capture.yml --profile web --no-open --port 0
-> http://127.0.0.1:<port>/?token=<token>
```

The CLI that runs first on this machine is `dsh 0.2.1-rc.2` (global npm). The plugin's
0.3.0 client registers its slots through `ctx.slots.inject`, which that host does not
provide, so the composer badge never mounted there (styles injected, slot cell empty,
no console error). A second run with `@deepseek-ai/dsh@0.2.2-rc.5`
(`C:/Users/Aleix/node_modules/@deepseek-ai/dsh/lib/bin.js`, installed with npm) is what
produced the captures below.

Rendered configuration (read back from `GET /api/subagent-routing/config` on that host):

```json
{"enabled":true,"injectTable":true,"manageGate":true,
 "levels":{"flash":"opencode-go/deepseek-v4.1-flash","strong":"opencode-go/deepseek-v4-pro","premium":"opencode-go/kimi-k3"},
 "presets":{"explore":"flash","implement":"flash","test":"flash","refactor":"strong","debug":"strong","plan":"strong","review":"premium","migrate":"premium"},
 "customLevels":{},"roles":{},"efforts":{}}
```

Badge (live DOM, session route): `22x22` `.sr-ind-btn`, aria-label
`Subagent routing: On. Configured routes: flash: opencode-go/deepseek-v4.1-flash · strong: opencode-go/deepseek-v4-pro · premium: opencode-go/kimi-k3`.
Menu: `role=dialog`, 8 rows (explore, implement, tests, refactor, debug, plan, …), each
row listing `Flash — <route>`, `Strong — <route>`, `Premium — <route>`.

Captures (real UI pixels, 2880x1800 PNG from a 1440x900 viewport at deviceScaleFactor 2):

| File | Shows |
|---|---|
| `docs/images/en/composer-badge.png` | composer of a real session with the routing badge on the left of the tool row, next to the access-mode control |
| `docs/images/en/composer-menu.png` | the same badge open: the 8-kind routing menu over the conversation |

The session was created in the **dsh-subagent-routing** workspace and shows a real turn
(`hola`) that failed with `API key is invalid` — no model call is faked; the transcript
is what the host rendered.

## B. Installed-profile host (needed for the settings page)

```
DSH_HOME='C:/Users/Aleix/Documents/pluguins_dsh/dsh-subagent-routing/.capture/home' \
  node C:/Users/Aleix/node_modules/@deepseek-ai/dsh/lib/bin.js --profile capture \
  --patch docs/verification/dsh-web-capture-settings.yml --no-open --port 0
-> http://127.0.0.1:<port>/?token=<token>
```

The profile is inside the workspace (`.capture/home/profiles/capture`), a copy of the
shipped web template whose `package.json` lists `dsh-subagent-routing` as a `link:`
dependency and whose `node_modules/dsh-subagent-routing` is a copy of this working tree
(`lib`, `locale`, `assets`, `skills`, `cordis.patch.yml`, `package.json`).
`docs/verification/dsh-web-capture-settings.yml` only switches the Agent Teams panel on.

Plugins → **Installed plugins → Subagent routing v0.3.0** opens (source
`link:C:\Users\Aleix\Documents\pluguins_dsh\dsh-subagent-routing`, components
"1 total · 1 off").

## Blocker: the settings page never rendered

The plugin detail page reports its one component as **Off**, and the
`plugins.row.config` page the plugin registers therefore never mounts (`sr-*` nodes 0,
`select` elements 0 on that page). Overriding the row in the profile patch
(`- id: dsh-subagent-routing` with `enabled: true`, levels, presets and
`efforts: {flash: low, strong: high, premium: high}`) did not switch the component on;
the "Off" label is not a plain `button`/`[role=switch]`, so a DOM click could not toggle
it. The patch-overlay host (A) cannot reach the page at all: the Plugins page lists only
built-in and experimental rows — a plugin mounted by `--patch` has no install row
(round-1 finding, reproduced here on 0.2.2-rc.5).

Consequence: the settings-page capture with the reasoning-effort selects, the gate-read
block and the Agent Teams member roster are **not** captured yet. They need the plugin
component enabled in an installed profile first (the enable control on
*Plugins → Subagent routing*, or `dsh plugin --profile <p> …`), which this session could
not do under its file policy (writes outside the workspace are auto-rejected and the
component toggle is not reachable through the DOM).

## How to finish (shortest path)

1. Enable the component for a profile that links this working tree (Plugins page toggle,
   or the profile patch once the enable flag is known).
2. Open *Plugins → Subagent routing*: the page shows the three levels with model +
   effort selects; set `flash=low`, `strong=high`, `premium=high`, press **Save**, then
   screenshot; `GET /api/subagent-routing/config` must return those efforts.
3. Capture the gate block (`Read from: …`) and the Agent Teams member roster in the same
   host, then rebuild `docs/images/MANIFEST.md` from those files.
