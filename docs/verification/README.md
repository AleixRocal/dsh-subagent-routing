# Verification report — t5 (independent)

- Date: 2026-12-01, Europe/Madrid
- Workspace: `C:/Users/Aleix/Documents/pluguins_dsh/dsh-subagent-routing`
- Snapshot: git `a67a216` + working tree; `lib/client.js` mtime 2026-11-27T15:54:13 (the build under test)
- Runtime under test: plugin mounted from this working tree; real browser = chrome-headless-shell 156 (Playwright 1248) driven over CDP.

## 1. Static checks

| Command | Exit | Result |
|---|---|---|
| `npm run check` | 0 | five `node --check` pass (index, client, config, store, gate) |
| `npm test` | 0 | config-smoke, gate-smoke, store-smoke, skill-smoke, client-smoke all ok |
| `npm pack --dry-run` | 0 | 30 files, 2.2 MB packed / 2.5 MB unpacked |

`npm pack --dry-run` content check (all present):

- `lib/`: index.js, client.js, config.js, gate.js, store.js, skill.js
- `skills/dsh-subagent-driven/`: SKILL.md, REFERENCE.md
- `locale/`: ca.json, en.json
- `assets/`: icon.svg, icon.png
- `README.md`, `README.en.md`, `README.zh-CN.md` (npm's README rule adds the two new ones even though `files` names only README.md)
- `docs/images/` root 4 PNGs + `docs/images/en/` 4 PNGs + `docs/images/zh/` 4 PNGs
- `cordis.patch.yml`, LICENSE, package.json

No pack problem found; nothing missing.

## 2. Composer badge in a real browser

### Access to the running GUI: blocked, exact evidence

The live desktop GUI (`http://127.0.0.1:55865`, Electron desktop host) refuses an external load without its per-process launch token:

```
GET /            -> 401 Unauthorized  "dsh web authentication required; reopen the URL printed by dsh web."
GET /api/subagent-routing/config -> 200
```

Evidence: `00-live-gui-401.txt`. The token is generated per process (`BrowserAuth` in `packages/client/connection/src/browser-auth.ts`: `authenticatedUrl()` adds `?token=<process random>`; the desktop shell consumes it over IPC and stores a signed HttpOnly cookie). It is not written to disk, so it cannot be recovered from outside; reading the app's credential/cookie store was not attempted (out of scope and rejected by the safety reviewer).

### What was used instead

A sibling DSH web host of the same user profile, with this plugin mounted read-only through a `--patch` overlay (no profile file edited):

```
dsh --patch docs/verification/dsh-web-patch.yml --profile web --no-open --port 0
-> http://127.0.0.1:<port>/?token=<token>
```

The index HTML of that host lists `dsh-subagent-routing/client.js` in its client-plugin injections, i.e. the real plugin client bundle ran in a real DSH GUI. Browser automation: `tools/cdp.mjs` (raw CDP) + headless shell; screenshots written by the same script.

### Observations

| Check | Result |
|---|---|
| Badge in composer | 1 `.sr-ind` element in the composer tools row, 22x22 button |
| Accessible label / tooltip | `Subagent routing: On. Configured routes: flash: opencode-go/deepseek-v4.1-flash · strong: opencode-go/deepseek-v4-pro · premium: opencode-go/kimi-k3` — identical to the live `GET /api/subagent-routing/config` (enabled true, same three routes) |
| Menu content | 8 rows (explore, implement, test, refactor, debug, plan, review, migrate), 8 distinct icon SVGs, `role=dialog`, aria-label = badge label |
| Click outside | closes (menu count 0) |
| Escape | closes when the keydown reaches the document (synthetic `KeyboardEvent` -> closed); the CDP native key did not reach the unfocused tab, so native-key Escape is **inconclusive**, not a proven defect |
| Console | zero `console.error`/`warning`, zero exceptions, zero log entries across all runs |

Screenshots: `01-initial-load.png`, `02-composer-menu-1440x900.png`, `03-composer-menu-1280x800.png`, `04-hero-state.png`, `05-session-composer-badge-1440x900.png`, `06-menu-session-1440x900.png`, `07-new-session-state-1440x900.png`, `08-real-session-badge-1440x900.png`, `09-plugins-page.png`.

### Findings

| id | severity | finding | evidence |
|---|---|---|---|
| F1 | high | First open (while the Preview Notice modal was up) placed the panel at x 1356..1676 — its right edge outside the 1440 viewport — y 310..670, i.e. detached to the far right and over the composer. The far-right detach the user saw is reproducible in this state. | `02-composer-menu-1440x900.png`; geometry dump in the run log |
| F2 | high | Even when anchored correctly (left 678 = badge left 677.9; bottom 515 = badge top 523 - 8), the 320x360 panel covers the composer input row/content (composer text starts at y~451 at 1440x900). "Hangs above the badge without covering the composer row" is not met. | `06-menu-session-1440x900.png`; geometry dump |
| F3 | medium | The badge is present in the empty/new-session state ("Into the Unknown" hero): DOM count 1, same label, visible next to "Workspace Write". The "does not appear in the hero/empty state" expectation is not met by this build. | `05-session-composer-badge-1440x900.png`, `07-new-session-state-1440x900.png` |
| F4 | low | At 1280x800 the panel opened at top -100 / left -98 (off-screen); the placement math is not viewport-clamped on that reopen. | `03-composer-menu-1280x800.png` + geometry dump |
| F5 | low | Menu route labels are ellipsized at the 320px panel width (`...de-go/deepseek-v4.1-flash`), so the model id is only readable via the tooltip. | `06-menu-session-1440x900.png` |

Also observed (environment, not a plugin defect): sessions written by the 0.2.0 desktop build cannot be reopened by the 0.2.1-rc.2 CLI host — `SessionFormatError: subagent/catalog requires a supported versioned catalog fact` — so the browser run showed the draft/new-session composer instead of an existing conversation transcript (screenshot 08).

## 3. Gate click (Settings -> Plugins -> Subagent routing)

**Not reproduced through the UI in this harness — exact blocker, no fake pass.**

- Route reached: the real GUI `http://127.0.0.1:58592/` -> sidebar "Plugins" -> Plugins page (`09-plugins-page.png`).
- Blocker: the page lists only "Built-in plugin settings" (Subagent, Web search, Agent loop, Shell) and "Experimental plugins" (Agent Teams, Voice input, Auto Authorization Review, Developer Tools). `Subagent routing` has no entry. In this harness the plugin is mounted through the `--patch` overlay, not as an installed profile dependency, so the plugin manager has no install row for it and its settings page is unreachable. In the user's desktop profile it is a `link:` dependency and the page does exist (that is the flow described in the task).

**What was verified instead (API path, same writer as the Apply button):**

```
POST /api/subagent-routing/config {"gate":{"enabled":true,"allowedModels":[3 routes]}} -> 200
  wrote.gate = {ok:true}
  config.manageGate = true   (the permission stayed on)
  gate = {enabled:true, allowedModels:[flash, pro, kimi-k3]}, gateSource = "settings"
```

The POST exercises `writeGate()` through the config editor exactly like "Aplica al gate", and it proves the permission flag and the gate write coexist. It is **not** evidence that the checkbox + button click works.

Manual steps for a human (desktop GUI):

1. Settings -> Plugins -> Subagent routing.
2. Tick **"Permet escriure el gate de models"** (Allow writing the model gate) and Save.
3. Click **"Aplica al gate"**.
4. Check `GET /api/subagent-routing/config`: `config.manageGate === true` and `gate.enabled === true` with the three level routes in `gate.allowedModels`.

## 4. Localized images

Dimensions read from the PNG IHDR; sources are 1240x512 / 780x1010 / 1240x548 / 1240x382, so every render is exactly 2x.

| File | Dimensions | 2x source | Visual check |
|---|---|---|---|
| docs/images/en/routing-flow.png | 2480x1024 | yes | English only, no Catalan, nothing clipped |
| docs/images/en/settings-panel.png | 1560x2020 | yes | English only, no clipping |
| docs/images/en/gate-read.png | 2480x1096 | yes | English only, no clipping |
| docs/images/en/agent-teams.png | 2480x764 | yes | English only, no clipping |
| docs/images/zh/routing-flow.png | 2480x1024 | yes | Chinese, no Catalan, no clipping |
| docs/images/zh/settings-panel.png | 1560x2020 | yes | Chinese, no clipping |
| docs/images/zh/gate-read.png | 2480x1096 | yes | Chinese, no clipping |
| docs/images/zh/agent-teams.png | 2480x764 | yes | Chinese, no clipping |

All eight images were opened and read at full resolution. Technical identifiers (`gate`, `provider/model`, kind ids, `subagent_route`) intentionally stay in English in both languages; no Catalan sentence, label or caption survives in either set.

## 5. Verdict

- Static checks: pass.
- Images: pass.
- Composer indicator: the badge, its label and the 8-kind menu work and produce no console errors, but the panel geometry (F1/F2/F4), the hero leak (F3) and the label truncation (F5) are real defects of this snapshot; they must be fixed before this build is presented as done.
- Gate click: not reproduced through the UI in this harness; blocker and manual steps documented above, API write path verified.
