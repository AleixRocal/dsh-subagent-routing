# Live GUI capture log — repaired plugin on DSH 0.3.0-rc.4

Date: **2026-12-18**, Europe/Madrid. Workspace
`C:/Users/Aleix/Documents/pluguins_dsh/dsh-subagent-routing`, branch
`fix/dsh-0.3.0-rc4-compat`, plugin **0.6.0** (the repaired working tree, packed with
`npm pack` and installed from that temporary tarball), host **DeepSeek Harness
0.3.0-rc.4** (the installed app's real CLI), Agent Teams **0.1.34**. Browser:
`chrome-headless-shell 156`, driven over raw CDP by
`docs/verification/tools/cdp.mjs`.

The nine shipped images are `docs/images/en/*.png`; per-image descriptions, exact
dimensions and byte sizes are in [`docs/images/MANIFEST.md`](../images/MANIFEST.md).

## Isolation and profile

Everything for this pass lives in a temporary directory; nothing was written to the
desktop profile or to the user's plugin state, and no `.capture/` was created inside the
workspace.

```powershell
$root     = Join-Path $env:TEMP 'dsh-subagent-routing-capture-030'
$dshHome  = Join-Path $root 'home'
$state    = Join-Path $root 'state'
$pkg      = Join-Path $root 'pkg'
New-Item -ItemType Directory -Force -Path $dshHome, $state, $pkg | Out-Null

$env:DSH_NODE_EXECUTABLE = 'C:\Users\Aleix\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe'
$env:DSH_INSTALL_DIR     = 'C:\Users\Aleix\AppData\Local\Programs\DeepSeek Harness\resources\app.asar\dsh\node_modules\@deepseek-ai\dsh'
$env:ELECTRON_RUN_AS_NODE = '1'
Remove-Item Env:DSH_PROFILE_DIR -ErrorAction SilentlyContinue
$env:DSH_HOME = $dshHome

# 1. Scratch profile `capture`, created from the shipped web template.
& $env:DSH_NODE_EXECUTABLE "$env:DSH_INSTALL_DIR\lib\bin.js" `
  --profile capture --from-default-profile web --dump-config *> "$root\dump-config.log"

# 2. Pack this repaired checkout and install it, with Agent Teams 0.1.34, into the
#    scratch profile. Corepack's pnpm shim (12.30.1) is enough.
npm pack --pack-destination $pkg
$env:COREPACK_ENABLE_DOWNLOAD_PROMPT = '0'
$env:PATH = "C:\Program Files\nodejs\node_modules\corepack\shims;$env:PATH"
& $env:DSH_NODE_EXECUTABLE "$env:DSH_INSTALL_DIR\lib\bin.js" plugin --profile capture add `
  "@nanmicoder/dsh-agent-teams@0.1.34" "$pkg\aleixrocal-dsh-subagent-routing-0.6.0.tgz"

# 3. The capture-only user layer of the scratch profile (the plugin and Agent Teams
#    rows come from the installed bundles; this file declares the provider/models,
#    the gate, the `ship` Agent Teams profile and the plugin capture values).
Copy-Item docs\verification\tools\dsh-web-capture-030.yml `
  "$dshHome\profiles\capture\cordis.patch.yml" -Force
```

The scratch profile's `package.json` ended with `dependencies`
`@aleixrocal/dsh-subagent-routing: file:...\aleixrocal-dsh-subagent-routing-0.6.0.tgz`
and `@nanmicoder/dsh-agent-teams: 0.1.34`, and bundles `@deepseek-ai/dsh-base`,
`@deepseek-ai/dsh-web-app`, `@aleixrocal/dsh-subagent-routing`,
`@nanmicoder/dsh-agent-teams`.

[`docs/verification/tools/dsh-web-capture-030.yml`](../verification/tools/dsh-web-capture-030.yml)
declares:

- `llm-pi-ai` provider `opencode-go` (`apiKeyEnv: OPENCODE_GO_API_KEY`) with
  `deepseek-v4-pro`, `deepseek-v4.1-flash` and `kimi-k3`, each with
  `reasoningEfforts: { off: null, low: low, high: high, max: max }`. Declaring the
  efforts removes the old "(unverified)" fallback hint from the page.
- `subagent-model-selection-settings`: `enabled: true`, allowed models
  `opencode-go/deepseek-v4.1-flash`, `opencode-go/deepseek-v4-pro`,
  `opencode-go/kimi-k3`.
- `agent-teams`: profile `ship` with `alice` (role `reviewer`) and `bob` (role
  `builder`).
- `dsh-subagent-routing` (overlaying the installed bundle's row): enabled, table
  injection on, `potetoMode: true`, `manageGate: true`, `manageTeams: true`,
  the three levels, the eight presets, `roles: { reviewer: premium, builder: strong }`,
  `efforts: { flash: low, strong: high, premium: high }`.

## Host

```powershell
$env:DSH_HOME = $dshHome
$env:DSH_SUBAGENT_ROUTING_STATE = $state
$env:OPENCODE_GO_API_KEY = 'capture-dummy'
& $env:DSH_NODE_EXECUTABLE "$env:DSH_INSTALL_DIR\lib\bin.js" `
  --profile capture --no-open --port 0
# -> dsh web: http://127.0.0.1:50773/?token=<ephemeral token>
```

The port and token are assigned by the host at boot (this run picked `50773`; the token
is ephemeral and is not stored here). Pass the printed URL to each step script; the
scripts contain `http://127.0.0.1:<port>/?token=<token>` and `cdp.mjs` substitutes both
from that URL. The placeholder `OPENCODE_GO_API_KEY` is only there so the `opencode-go`
provider registers and the catalog can advertise its models; no model call is made by
the page or by the badge.

## Browser and step scripts

```powershell
$chrome = "$env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1248\chrome-headless-shell-win64\chrome-headless-shell.exe"
$chromeProc = Start-Process -FilePath $chrome -PassThru -WindowStyle Hidden -ArgumentList `
  "--remote-debugging-port=9333", "--user-data-dir=$root\chrome", "--no-first-run",
  "--disable-gpu", "--lang=en-US", "--accept-lang=en-US,en", "--window-size=1440,900",
  "about:blank"
```

Run from the repository root, with `$url` set to the URL printed by the host:

```powershell
node docs/verification/tools/cdp.mjs $url docs/verification/tools/steps-cap-030-settings-top.json
node docs/verification/tools/cdp.mjs $url docs/verification/tools/steps-cap-030-settings-sections.json
node docs/verification/tools/cdp.mjs $url docs/verification/tools/steps-cap-030-plugins.json
node docs/verification/tools/cdp.mjs $url docs/verification/tools/steps-cap-030-composer.json
```

All four runs printed `problems: []` (no console error/warning, no exception and no
log entry) and produced these files:

| Step script | Files written | What the script waits for / reads back |
|---|---|---|
| `steps-cap-030-settings-top.json` | `settings-panel.png` | English shell (`html lang="en"`, `navigator.language="en-US"`), Settings → **Subagent routing** with `.sr-page`, scroll at top, live `/api/subagent-routing/config` values, `window.__dshSubagentRouting` |
| `steps-cap-030-settings-sections.json` | `settings-efforts.png`, `settings-presets.png`, `settings-options.png`, `settings-verification.png`, `gate-read.png` | Routes-per-level scrolled into view; then block crops of Presets, Options + Profile gate, Verification and Profile gate using `shotExprUnion` |
| `steps-cap-030-plugins.json` | `plugins-installed.png` | Plugins → **Installed plugins** scrolled into view; confirms the `Subagent routing` title button and one `AgentTeams` button are present and `html lang="en"` |
| `steps-cap-030-composer.json` | `composer-badge.png`, `composer-menu.png` | New Session → type `hola` → Enter; badge present with `data-subagent-routing="on"`; click `.sr-ind-btn`, menu with 8 rows |

`cdp.mjs` accepts `<port>`/`<token>` placeholders in any step `goto`. It also supports
`shotExprUnion` (the bounding box of one or more element expressions, scrolls the first
into view and captures the union with `Page.captureScreenshot` at `scale`). The nine
images were captured with viewport `1440x900` at `dpr: 2`; full-window shots are
2880x1800 and block crops are 2364 px wide (CSS clip × 2).

## Values that must appear

Read back from the scratch host during the run:

- `GET /api/subagent-routing/config`:
  `enabled: true`, `manageGate: true`, `manageTeams: true`, levels
  `flash → opencode-go/deepseek-v4.1-flash`, `strong → opencode-go/deepseek-v4-pro`,
  `premium → opencode-go/kimi-k3`, presets explore/implement/test → flash,
  refactor/debug/plan → strong, review/migrate → premium, roles
  `reviewer → premium`, `builder → strong`, efforts `flash: low`, `strong: high`,
  `premium: high`.
- `GET /api/subagent-routing/teams`: `source: "config"`, profile `ship` with `alice`
  (reviewer, premium, `opencode-go/kimi-k3`, `reasoning_effort: "high"`) and `bob`
  (builder, strong, `opencode-go/deepseek-v4-pro`, `reasoning_effort: "high"`); roles
  `builder` already defined strong, `reviewer` already defined premium.
- Catalog: `opencode-go (opencode-go): registered · 3`; models DeepSeek V4 Pro (New),
  DeepSeek V4.1 Flash, Kimi K3 each advertising Off/Low/High/Max. Verification:
  `✓ flash opencode-go/deepseek-v4.1-flash — exists`,
  `✓ strong opencode-go/deepseek-v4-pro — exists`,
  `✓ premium opencode-go/kimi-k3 — exists`.
- Gate read from the page: `PROFILE GATE (DOES NOT PROVE SESSION PERMISSIONS)` /
  `enabled · opencode-go/deepseek-v4.1-flash, opencode-go/deepseek-v4-pro, opencode-go/kimi-k3 · value stored in settings` /
  `Apply to the gate`.
- Settings page options shown checked: serve the table to the skill/command/tool,
  generate the table inside the skill, serve the poteto mode skill, allow writing the
  model gate, allow writing member routes to the teams.
- Slots reported by the page: `mounted: ["conversation.input.left",
  "plugins.row.config", "plugins.bundle.config", "settings.section"]`, `skipped: []`,
  `failures: []`; `register: true`, `inject: true`.
- Badge in the scratch session: `data-subagent-routing="on"`, aria-label
  `Subagent routing: On. Configured routes: flash: opencode-go/deepseek-v4.1-flash · strong: opencode-go/deepseek-v4-pro · premium: opencode-go/kimi-k3`.
  Menu: 1 `.sr-menu`, 8 `.sr-menu-row` — explore/implement/tests
  `opencode-go/deepseek-v4.1-flash · low`, refactor/debug/plan
  `opencode-go/deepseek-v4-pro · high`, review/migrate
  `opencode-go/kimi-k3 · high`.
- The session's model call intentionally fails on the credential-less scratch host
  (`llm-deepseek: no API key for provider route "deepseek-official"`); the session still
  exists, so the real composer renders the plugin badge. This failure is not from the
  plugin and is not written to the page or badge values.
- The retired `settings.plugin.item` card does not exist in the current host and is not
  targeted by the repaired client; the page is captured from the current
  `settings.section` mount.

## Cleanup

After the four scripts finished:

```powershell
Stop-Process -Id $chromeProc.Id -Force          # the isolated headless Chrome
# stop the scratch host process (the background job running bin.js --profile capture)
Remove-Item -Recurse -Force $root
Test-Path 'docs\images\en\*.png'                 # nine PNGs remain in the repo
Test-Path '.capture'                             # False: no workspace scratch home was created
```

The scratch profile, tarball, logs, state, Chrome profile and host process were removed;
no `.capture/` directory or other capture auxiliary remains in the workspace. The nine
assets under `docs/images/en/` were replaced from the real captures above; other
`docs/verification/*.png` evidence files were not touched.
