# Shipped README images

All nine files below are **live captures** of the repaired plugin's running UI in
DeepSeek Harness Web, English interface, taken on **2026-12-18 (Europe/Madrid)** from a
real **DSH 0.3.0-rc.4** host with **Agent Teams 0.1.34**.

- **Plugin:** `@aleixrocal/dsh-subagent-routing` **0.6.0**, installed from the tarball of this
  repaired checkout (`npm pack`), not from npm.
- **Runtime:** DeepSeek Harness **0.3.0-rc.4**; `@nanmicoder/dsh-agent-teams` **0.1.34**.
- **Isolation:** scratch `DSH_HOME`, scratch `DSH_SUBAGENT_ROUTING_STATE` and a scratch
  profile named `capture` under `%TEMP%\dsh-subagent-routing-capture-030`; the desktop
  profile and the real plugin state were not read for values or written.
- **Driver:** `chrome-headless-shell 156` over raw CDP with `--lang=en-US` and a CDP
  `en-US` locale; every step script prints `problems: []`.
- **Configuration shown:** the scratch profile overlay
  [`docs/verification/tools/dsh-web-capture-030.yml`](../verification/tools/dsh-web-capture-030.yml):
  `opencode-go` models with declared `low/high/max` reasoning efforts; levels
  `flash → opencode-go/deepseek-v4.1-flash`, `strong → opencode-go/deepseek-v4-pro`,
  `premium → opencode-go/kimi-k3`; saved efforts `flash: low`, `strong: high`,
  `premium: high`; roles `reviewer: premium`, `builder: strong`; gate `enabled` with the
  three routes allowed; Agent Teams profile `ship` with `alice` (reviewer) and `bob`
  (builder).

Host, profile recipe, exact commands, rendered values and cleanup are in
[`docs/notes/capture-live-gui.md`](../notes/capture-live-gui.md). Each step script is run
from the repository root with the host URL printed at boot:

```bash
node docs/verification/tools/cdp.mjs "http://127.0.0.1:<port>/?token=<token>" docs/verification/tools/<step script>
```

| Path | What it shows | Where in the UI | Locale | Runtime / plugin | Captured | Step script (capture command) | Kind / size |
|---|---|---|---|---|---|---|---|
| `docs/images/en/settings-panel.png` | The repaired settings page at the top: enabled pill and **Disable routing**, its own language selector (`Automatic`), the three level rows with model and saved reasoning-effort selects (flash DeepSeek V4.1 Flash `Low — low`, strong DeepSeek V4 Pro `High — high`, premium Kimi K3 `High — high`), `opencode-go (opencode-go): registered · 3`, and the Custom levels / Roles / Agent Teams roles blocks as they begin | Settings → **Subagent routing** (`settings.section`) | en | DSH 0.3.0-rc.4 / plugin 0.6.0 / Agent Teams 0.1.34 | 2026-12-18 | `steps-cap-030-settings-top.json` | live viewport capture DPR 2, 2880x1800, 258597 bytes |
| `docs/images/en/settings-efforts.png` | The same Settings page scrolled to **Routes per level**, with the three effort selects in focus: flash `Low — low`, strong `High — high`, premium `High — high`, each with its green check; catalog count and the rows below are visible | Settings → **Subagent routing** (`settings.section`) | en | DSH 0.3.0-rc.4 / plugin 0.6.0 / Agent Teams 0.1.34 | 2026-12-18 | `steps-cap-030-settings-sections.json` | live viewport capture DPR 2, 2880x1800, 277533 bytes |
| `docs/images/en/settings-options.png` | The **Options** block with its five switches (serve the table to skill/command/tool, generate it inside the skill, poteto mode skill, allow writing the model gate, allow writing member routes) together with the **Profile gate** block (`enabled`, the three allowed models, `value stored in settings`, `Apply to the gate`) | Settings → **Subagent routing** (`settings.section`) | en | DSH 0.3.0-rc.4 / plugin 0.6.0 / Agent Teams 0.1.34 | 2026-12-18 | `steps-cap-030-settings-sections.json` | live element crop at scale 2 (`shotExprUnion`), 2364x1107, 134772 bytes |
| `docs/images/en/settings-verification.png` | The **Verification** block: the three configured routes checked against the live catalog and each marked `exists` | Settings → **Subagent routing** (`settings.section`) | en | DSH 0.3.0-rc.4 / plugin 0.6.0 / Agent Teams 0.1.34 | 2026-12-18 | `steps-cap-030-settings-sections.json` | live element crop at scale 2 (`shotExprUnion`), 2364x444, 55867 bytes |
| `docs/images/en/settings-presets.png` | The **Presets per task kind** table: explore/implement/tests → flash, refactor/debug/plan → strong, review/migrate → premium | Settings → **Subagent routing** (`settings.section`) | en | DSH 0.3.0-rc.4 / plugin 0.6.0 / Agent Teams 0.1.34 | 2026-12-18 | `steps-cap-030-settings-sections.json` | live element crop at scale 2 (`shotExprUnion`), 2364x1404, 87834 bytes |
| `docs/images/en/plugins-installed.png` | The **Plugins** page scrolled to **Installed plugins**, showing the installed `AgentTeams` and `Subagent routing` rows both switched on | Plugins → Installed plugins (`plugins.row.config` entry point) | en | DSH 0.3.0-rc.4 / plugin 0.6.0 / Agent Teams 0.1.34 | 2026-12-18 | `steps-cap-030-plugins.json` | live viewport capture DPR 2, 2880x1800, 316780 bytes |
| `docs/images/en/gate-read.png` | The **Profile gate** block of the current page: `enabled`, the three allowed routes read from the host (`value stored in settings`), and the `Apply to the gate` button | Settings → **Subagent routing** (`settings.section`) | en | DSH 0.3.0-rc.4 / plugin 0.6.0 / Agent Teams 0.1.34 | 2026-12-18 | `steps-cap-030-settings-sections.json` | live element crop at scale 2 (`shotExprUnion`), 2364x503, 62881 bytes |
| `docs/images/en/composer-badge.png` | The composer of a real scratch session (`hola`) with the routing badge in the composer tool row; the session title, the injected workspace context and the expected failed turn appear above it | Session conversation → `conversation.input.left` | en | DSH 0.3.0-rc.4 / plugin 0.6.0 / Agent Teams 0.1.34 | 2026-12-18 | `steps-cap-030-composer.json` | live viewport capture DPR 2, 2880x1800, 158242 bytes |
| `docs/images/en/composer-menu.png` | The badge open: the eight task kinds with the live route and effort hint — explore/implement/tests `opencode-go/deepseek-v4.1-flash · low`, refactor/debug/plan `opencode-go/deepseek-v4-pro · high`, review/migrate `opencode-go/kimi-k3 · high` | Session conversation → badge menu | en | DSH 0.3.0-rc.4 / plugin 0.6.0 / Agent Teams 0.1.34 | 2026-12-18 | `steps-cap-030-composer.json` | live viewport capture DPR 2, 2880x1800, 246486 bytes |

Notes:

- The page captured here is the current `settings.section` mount of the repaired client.
  The retired `settings.plugin.item` card is neither mounted nor shown; the plugin detail
  under Plugins (`plugins.row.config`) renders the same page and was used as the entry
  point only to reach the installed list in `plugins-installed.png`.
- Viewport captures use the 1440x900 viewport at DPR 2 (2880x1800 pixels). The four
  block crops use CDP `Page.captureScreenshot` with a CSS-pixel clip at scale 2, so their
  widths are 2364 px and the text stays readable.
- The composer session fails its model call because the scratch host has no real
  DeepSeek credential (`llm-deepseek: no API key for provider route "deepseek-official"`).
  The placeholder `OPENCODE_GO_API_KEY=capture-dummy` only registers the `opencode-go`
  provider so the catalog advertises its models; the plugin badge and menu are read from
  the live routing API and are unaffected.
- The plugin's own copy ships `en` and `ca`; the shell and plugin copy in these captures
  are English. No Chinese or Catalan capture is shipped, so `docs/images/zh/` and the
  root `docs/images/*.png` set do not exist.
- `routing-flow.png` and `agent-teams.png` were rendered diagrams, not screenshots, and
  are not part of this set.
