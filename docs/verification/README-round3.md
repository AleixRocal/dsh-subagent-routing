# Verification report — t16 (round 3, current build, installed profile)

- Date: 2026-12-01, Europe/Madrid
- Build: working tree at git `a67a216` with t15 present (`composerTop` climbs from the badge to the ancestor containing the composer editor; `isOutside` treats the portalled card as inside; cursor/hover rules; settings rows are model select + effort select).
- Harness: **installed profile**, not a patch overlay. Created `~/.dsh/profiles/verify3` from the shipped web template, added `dsh-subagent-routing` as a `link:` dependency plus a node_modules junction, and booted `dsh --profile verify3 --no-open --port 0`. The Plugins page shows **Installed plugins → Subagent routing v0.2.0** and its settings page opens (this is what the `--patch` harness could not reach in rounds 1-2). Driven by `chrome-headless-shell` over raw CDP (`tools/cdp.mjs`).
- The temp profile and its junction were removed after the run; the live routing config was restored (`enabled:true`, `efforts:{}`, original presets).

## Static

| Command | Exit |
|---|---|
| `npm run check` | 0 |
| `npm test` | 0 (config 10 groups, gate, store, skill, client smoke) |
| `npm pack --dry-run` | 0 (30 files, 2.3 MB) |

## Browser results

| Check | Result | Evidence |
|---|---|---|
| Installed profile + settings reachable | Plugins → Installed plugins → Subagent routing → settings page rendered | `r3-00-plugins-page.png`, `r3-01-plugin-detail.png`, `r3-03-settings-light.png` |
| G1 at 1440x900 | menu bottom 764, composer card top 772, input top 780 → **gap 8.0 px**, input not covered, left edge = badge left (604.5), inside viewport | `r3-10-menu-1440.png` |
| G1 at 1280x800 | menu bottom 664, card top 672, input top 680 → **gap 8.0 px**, input not covered, left edge 555.7, inside viewport | `r3-11-menu-1280.png` |
| G2 opening | a click on the badge opens the panel and it stays open (menu count 1, aria-expanded true) | run log |
| G2 outside | pointerdown + mousedown outside both badge and panel close it (menu count 0) | run log |
| G2 Escape | closes and focus returns to the badge | run log |
| Settings level rows | each shipped level shows the model select and the effort select only — no middle route text box (route now rides in the option label, saved-but-unlisted route kept as `(unverified)`) | `r3-03-settings-light.png` |
| Provider filter | "DeepSeek (deepseek-official): registered · 2" and "Unconfigured providers hidden: 42" | `r3-03-settings-light.png` |
| Effort select | `Model default` + `low/medium/high (unverified)` fallback because this profile advertises no efforts; saved value support is unit-tested | run log + `r3-03` |
| Popup theming light | select `color-scheme: light`, option background #fff, color #1f2328 | run log |
| Popup theming dark | with `body[data-ds-dark-theme]` select `color-scheme: dark`, option background rgb(44,44,46), color rgb(249,250,251) | `r3-04-settings-dark.png` |
| Edit preset + save | explore → strong, Save, `GET config` returns `presets.explore = "strong"` (restored to flash afterwards) | `r3-05-settings-saved.png` |
| Cursors | badge `pointer`, model/effort selects `pointer`, Save `pointer` when enabled (accent background), menu head `auto`, rows `default` | run log |
| Hover rules | `.sr-ind-btn:hover`, `.sr-menu-row:hover`, `.sr-menu-select:hover`, `.sr-menu-save:hover` present; the computed background did not change under a CDP mouse move, so the live hover state was not captured (headless limitation) | `lib/client.js` CSS |
| Off-state badge | `data-subagent-routing="off"`; frame and background keep the green tokens (border alpha 0.55, background alpha 0.12), glyph filter `none`, bars still coloured (rgb(47,158,88) / rgb(183,121,31) / rgb(139,109,224)), dot grey rgb(138,143,152), label "Subagent routing: Off. …" | `r3-13-off-state.png` |
| Effort hint in menu | `opencode-go/deepseek-v4.1-flash · low` with `efforts:{flash:'low'}` | `r3-14-effort-hint.png` |
| Skill table | built from the current config: header `| Tipus de tasca | Nivell | Effort | Ruta a passar al subagent |`, flash rows show `low` | run log |
| Gate Apply click | checkbox "Allow writing the model gate" ticked, "Apply to the gate" clicked: `manageGate=true`, `gate.enabled=true`, the three level routes in the gate, `gateSource="settings"` | run log |
| Console | zero errors/exceptions in every run | run log |

## Findings

| id | severity | finding |
|---|---|---|
| H1 | medium | **Runtime `subagent_route` could not be verified on the current build.** The only live host is the desktop app, which loaded the plugin before t11; calling the tool there returns `{kind,level,provider,model,route,permitted}` **without `reasoning_effort`** (stale module). A fresh headless profile cannot mount the plugin (`pending: waiting for service: webServer`) and has no LLM credential. Current-build evidence is static/pure only: the tool schema requires `reasoning_effort`, `execute` returns `row.effort ?? null`, and `resolvePreset` on the current code returns `effort:"low"`. The desktop app must be restarted (or a web/headless composition that activates the plugin must be used) to close this item. |
| H2 | low | Live hover styling was not observed: the rules exist and cursors are correct, but a CDP mouse move over the badge did not change its computed background/border; treat the hover state as CSS-verified, not visually captured. |
| H3 | info | Sessions written by the 0.2.0 desktop build still cannot be opened by the CLI host (`SessionFormatError: subagent/catalog …`), so the composer was verified in the session route with the history error banner rather than a transcript. This does not affect the composer date/composer-menu checks. |
| H4 | info | The temp profile has no registered `opencode-go` provider, so the three saved routes are flagged "(unverified)" and the effort select used the manual fallback. The advertised-efforts path is covered by the client smoke test only. |

## Verdict

The repaired build closes the round-2 blockers: the panel sits exactly 8 px above the whole composer card at both viewports, the input row is never covered, the pointer/Escape behaviour is correct, the settings page is reachable from an installed profile and its rows are model + effort selects with the provider filter and hidden count, the preset edit saves through the API, the off-state keeps the green frame and glyph, and the effort hint and skill Effort column are present. The only acceptance item not proven is the **runtime** `subagent_route.reasoning_effort` on the current build (H1), blocked by the running desktop host holding the pre-t11 module.
