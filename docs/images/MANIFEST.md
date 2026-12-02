# Shipped README images

All nine files below are **live captures** of this plugin's running UI (DeepSeek Harness
Web, English), taken from a real host booted from this working tree at plugin version
**0.3.0**. Nothing here is a render of an HTML mockup; the old mockup PNGs are gone.

Host: `DSH_HOME=.capture/home`, profile `capture` (a copy of the shipped web template
whose `package.json` links `@aleixrocal/dsh-subagent-routing` to this working tree), booted with
`node C:/Users/Aleix/node_modules/@deepseek-ai/dsh/lib/bin.js --profile capture --no-open --port 0`
(dsh 0.2.2-rc.5), driven by `chrome-headless-shell 156` over raw CDP
(`docs/verification/tools/cdp.mjs`). Full commands and the rendered values are in
`docs/notes/capture-live-gui.md`.

| Path | What it shows | UI locale | App version | Capture command | Kind |
|---|---|---|---|---|---|
| `docs/images/en/settings-panel.png` | Settings → Plugins → Subagent routing: enabled pill, the three level rows with model **and reasoning-effort** selects (flash `Low — low`, strong `High — high`, premium `High — high`), provider count, presets | en | 0.3.0 | `steps-cap-36.json` | live capture 2880x1800 |
| `docs/images/en/settings-efforts.png` | Same page scrolled to *Routes per level* (the effort selects in focus) | en | 0.3.0 | `steps-cap-42.json` | live capture 2880x1800 |
| `docs/images/en/settings-options.png` | Same page scrolled to *Profile gate* / options | en | 0.3.0 | `steps-cap-42.json` | live capture 2880x1800 |
| `docs/images/en/settings-verification.png` | *Verification* block: the three routes checked against the live catalog | en | 0.3.0 | `steps-cap-43.json` | live capture 2880x1800 |
| `docs/images/en/settings-presets.png` | *Presets per task kind* table (kind → level) | en | 0.3.0 | `steps-cap-43.json` | live capture 2880x1800 |
| `docs/images/en/gate-read.png` | The gate block of the same page (`Apply to the gate`, read source) | en | 0.3.0 | `steps-cap-38.json` | live capture 2880x1800 |
| `docs/images/en/plugins-installed.png` | Plugins page with the *Installed plugins → Subagent routing* card | en | 0.3.0 | `steps-cap-42.json` | live capture 2880x1800 |
| `docs/images/en/composer-badge.png` | Composer of a real session with the routing badge | en | 0.3.0 | `steps-cap-37.json` | live capture 2880x1800 |
| `docs/images/en/composer-menu.png` | The badge open: 8-kind menu with route and effort hint (`opencode-go/deepseek-v4.1-flash · low`) | en | 0.3.0 | `steps-cap-37.json` | live capture 2880x1800 |

Notes:

- The plugin's own copy ships `en` and `ca`; the shell was driven in English. No Chinese
  or Catalan capture is shipped, so `docs/images/zh/` and the root `docs/images/*.png`
  set were removed rather than kept as mockups.
- `routing-flow.png` and `agent-teams.png` were rendered diagrams, not screenshots, and
  were removed with the rest of the mockups; the READMEs that referenced them need new
  images or captions (out of scope here: README*.md).
