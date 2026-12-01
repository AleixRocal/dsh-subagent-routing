# Shipped README images

Every file below is listed with its source. Only the two first rows are real captures of
the running app; the rest are still renders of the HTML mockups (the t7 capture pass did
not replace them — see `docs/notes/capture-live-gui.md`).

| Path | Shows | UI locale | App version | Capture command | Live capture or diagram |
|---|---|---|---|---|---|
| `docs/images/en/composer-badge.png` | Composer tool row of a real session with the subagent-routing badge | en (UI), plugin copy en | 0.3.0 plugin / dsh 0.2.2-rc.5 host | `dsh --patch docs/verification/dsh-web-capture.yml --profile web --no-open --port 0` + `node docs/verification/tools/cdp.mjs <url> docs/verification/tools/steps-cap-23.json` | **live capture** (2880x1800) |
| `docs/images/en/composer-menu.png` | Same badge open: the 8-kind routing menu over the conversation | en | 0.3.0 / dsh 0.2.2-rc.5 | same run, second screenshot | **live capture** (2880x1800) |
| `docs/images/routing-flow.png` | Route resolution flow: kind → level → provider/model → subagent | ca | 0.3.0 | `docs/screenshots/README.md` (headless Chromium over `src/routing-flow.html`) | render of an HTML diagram |
| `docs/images/settings-panel.png` | Configuration page drawing | ca | 0.3.0 | same, `src/settings-panel.html` | render of an HTML mockup (**obsolete: not a screenshot**) |
| `docs/images/gate-read.png` | Gate read/write diagram | ca | 0.3.0 | same, `src/gate-read.html` | render of an HTML diagram |
| `docs/images/agent-teams.png` | Member inheritance diagram | ca | 0.3.0 | same, `src/agent-teams.html` | render of an HTML diagram |
| `docs/images/en/…`, `docs/images/zh/…` | The same four drawings per language | en / zh | 0.3.0 | per-language loop in `docs/screenshots/README.md` | renders (only the two composer captures are live) |

Replacing a render with a live capture means deleting the row's HTML source under
`docs/screenshots/src/` in the same change, so the mockup cannot be reused by mistake.
