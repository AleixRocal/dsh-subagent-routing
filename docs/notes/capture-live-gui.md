# Live GUI capture log (t16)

Date: 2026-12-01, Europe/Madrid. Workspace `C:/Users/Aleix/Documents/pluguins_dsh/dsh-subagent-routing`,
plugin **0.3.0** (t15 present), host **dsh 0.2.2-rc.5**
(`C:/Users/Aleix/node_modules/@deepseek-ai/dsh/lib/bin.js`), browser `chrome-headless-shell 156`
driven over raw CDP by `docs/verification/tools/cdp.mjs` (this pass added `type`, `press`,
`locale`, `scroll` and `shotExpr` steps).

## Host

```
# profile = copy of the shipped web template, inside the workspace, with the plugin linked
.capture/home/profiles/capture/package.json
  dependencies: { "dsh-subagent-routing": "link:C:/Users/Aleix/Documents/pluguins_dsh/dsh-subagent-routing" }
  node_modules/dsh-subagent-routing = copy of this working tree (lib, locale, assets, skills, cordis.patch.yml, package.json)

.capture/home/profiles/capture/cordis.patch.yml
  - llm-pi-ai row: provider opencode-go with models whose reasoningEfforts declare low/high/max
  - insert dsh-subagent-routing: enabled true, levels flash/strong/premium, presets, efforts {flash: low, strong: high, premium: high}

DSH_HOME='C:/Users/Aleix/Documents/pluguins_dsh/dsh-subagent-routing/.capture/home' \
OPENCODE_GO_API_KEY=capture-dummy \
node C:/Users/Aleix/node_modules/@deepseek-ai/dsh/lib/bin.js --profile capture --no-open --port 0
-> http://127.0.0.1:51443/?token=<token>
```

The API key is a placeholder: no model call is made, it only lets the pi-ai provider register so
the catalog can advertise the declared efforts.

## Settings page, as rendered

Saved through the page (effort selects set to low/high/high, then **Save**). Read back from
`GET /api/subagent-routing/config` immediately after the click:

```json
{"enabled":true,"efforts":{"flash":"low","strong":"high","premium":"high"}}
```

The effort select's option list, read from the live DOM (`select` #2 on the page):

```
""   -> Model default
low  -> Low — low
high -> High — high
max  -> Max — max
```

Those ids come from the provider declared in the capture profile
(`reasoningEfforts: {low: low, high: high, max: max}`), i.e. exactly what the host advertises for
`opencode-go/deepseek-v4.1-flash`; the fallback `(unverified)` list is gone. Model select options:

```
opencode-go/deepseek-v4.1-flash -> DeepSeek V4.1 Flash 1017 — opencode-go/deepseek-v4.1-flash
opencode-go/deepseek-v4-pro     -> DeepSeek V4 Pro — opencode-go/deepseek-v4-pro
opencode-go/kimi-k3             -> Kimi K3 — opencode-go/kimi-k3
```

Page text also confirms: `opencode-go (opencode-go): registered · 3`,
`Unconfigured providers hidden: 43`, and the *Verification* block
(`✓ flash opencode-go/deepseek-v4.1-flash — exists`, same for strong and premium).

## Composer

`Default workspace` → **New Session** → one message (`hola`), which fails with the dummy key
but produces a real session route. Badge: `1` `.sr-ind`, aria-label
`Subagent routing: On. Configured routes: flash: opencode-go/deepseek-v4.1-flash · strong: opencode-go/deepseek-v4-pro · premium: opencode-go/kimi-k3`.
Menu: 8 rows; first row reads `explore / opencode-go/deepseek-v4.1-flash · low` — the saved effort
reaches the menu hint.

## Shipped images

Nine live captures in `docs/images/en/` (see `docs/images/MANIFEST.md`): settings-panel,
settings-efforts, settings-options, settings-verification, settings-presets, gate-read,
plugins-installed, composer-badge, composer-menu.

The mockup renders were deleted in this pass:

```
docs/images/{agent-teams,gate-read,routing-flow,settings-panel}.png
docs/images/en/{agent-teams,routing-flow}.png
docs/images/zh/{agent-teams,gate-read,routing-flow,settings-panel}.png
```

`docs/images/zh/` is now empty and the mockup HTML in `docs/screenshots/src/` is marked obsolete
in `docs/screenshots/README.md` (it is no longer the source of any shipped image). The READMEs
still reference `routing-flow.png` and `agent-teams.png` in each language; those two slots need
new images or new captions, and README*.md is out of scope here.

## Cleanup

Host and Chrome were stopped after the run, and `.capture/` (the scratch DSH_HOME inside the
workspace) was removed.
