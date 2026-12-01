# Verification report — t13 (round 2, current build)

- Date: 2026-12-01, Europe/Madrid
- Build: working tree at git `a67a216` with the t12/t14 changes present (`lib/client.js` 78 877 B; markers `createPortal`, `menuTarget`, `composerTop`, `configuredProviders`, `effortOptions`, `selectTheme`; `test/client-smoke.mjs` dated 2026-12-01)
- Harness: a sibling DSH web host of the same user profile with the plugin mounted read-only through `docs/verification/dsh-web-patch.yml` (`dsh --patch … --profile web --no-open --port 0`), driven by `chrome-headless-shell` over raw CDP (`tools/cdp.mjs`). The desktop GUI at `127.0.0.1:55865` still answers 401 without its per-process launch token (see `00-live-gui-401.txt`), so the installed desktop profile could not be driven directly.

## Static

| Command | Exit | Result |
|---|---|---|
| `npm run check` | 0 | five `node --check` pass |
| `npm test` | 0 | config-smoke (10 groups), gate-smoke, store-smoke, skill-smoke, client-smoke ok |

The client smoke test now covers `configuredProviders` (hidden count, empty catalogs), `catalogRoutes`, `modelEfforts`, `effortOptions` (advertised, manual fallback, saved-but-unadvertised, duplicates) and the pre-measurement hidden panel.

## What was verified in the browser

| Check | Result | Evidence |
|---|---|---|
| Hero (blank new session) | badge count **0**, composer present | `r2-00-hero-no-badge.png` |
| Real session route | badge present, aria-label/title equal to the live config | `r2-06-session-state.png` |
| Placement 1440x900 first open | left edge = badge left (604.5), width 340, inside viewport | `r2-01-first-1440.png` |
| Placement 1440x900 reopen | identical box, no drift | `r2-02-reopen-1440.png` |
| 5 rapid open/reopen cycles | identical box every time (left 604.5, top 468, 340x360) | run log |
| After scrolling | identical box | `r2-03-after-scroll-1440.png` |
| 1280x800 first open + reopen | left 555.7 = badge left, inside viewport, stable | `r2-04-first-1280.png`, `r2-05-reopen-1280.png` |
| Far-right / negative offsets | not reproduced on any pass | all geometry dumps |
| Route labels | full provider/model on its own wrapping line, no ellipsis | `r2-07-menu-overlap-1440.png` |
| ARIA | `aria-haspopup=true`, `aria-expanded=true/false`, `aria-controls=subagent-routing-kind-menu` = panel id, `role=dialog`, panel aria-label = badge label | run log |
| Icons | 8 rows, 8 distinct icon SVGs | run log |
| Escape | closes the panel and returns focus to the badge | run log |
| Click outside | **not confirmed** — a real pointerdown on the sidebar left the panel open (count 1) | run log |
| Edit + save | pick `explore → strong`; hint became `opencode-go/deepseek-v4-pro`, Save enabled; after Save the API returned `presets.explore = "strong"` | run log |
| Persistence | after a full reload the row still shows Strong / v4-pro | `r2-10-menu-after-reload.png` |
| Discard | changing to premium, closing with Escape and reopening shows the saved strong | run log |
| Console | zero errors/warnings/exceptions across all runs | run log |

The live presets were restored to the original values afterwards (`POST … {patch:{presets:{…explore:'flash'…}}}` → `restored:true, explore:'flash'`).

## Findings

| id | severity | finding |
|---|---|---|
| G1 | high | The panel is not anchored above the composer: at 1440x900 its bottom is 828 while the composer card starts at 772 and its input row at 780 (same relationship at 1280x800: 728 vs 672/680). `composerTop()` looks for `[data-composer-seat]` or `[data-conversation-region="composer"]`, and neither exists in this DSH build (ancestor chain is `.sr-ind` → `.uV2eYG_tools` → `.uV2eYG_row` → `.uV2eYG_card`), so it falls back to the badge and the 8px gap lands on the composer's input text. Criterion "above the composer / input never covered" fails; t5 F2 is NOT fixed. Evidence: `r2-07-menu-overlap-1440.png`, `r2-01-first-1440.png`, `r2-04-first-1280.png`. |
| G2 | medium | Click-outside did not close the panel in the one run that exercised it with a real `pointerdown` outside both badge and panel. Needs a re-test and, if reproducible, a fix in the outside-pointer handler after the portal change. |
| G3 | medium | The settings page is unreachable in this harness (the plugin is mounted through `--patch`, so the plugin manager lists no entry): the provider filter/hidden count, the per-level effort select and the page-level popup theming could NOT be verified in a browser; only the client smoke test exercises those functions. Same class of blocker as the gate UI click in t5. |
| G4 | medium | The off-state badge, the menu/page select popup contrast in light and dark, `subagent_route.reasoning_effort` at runtime and the skill Effort column were NOT verified in this round (out of remaining time / unreachable page). Static evidence only: SKILL.md documents `reasoning_effort`; the smoke test covers `effortOptions`/`selectTheme`. |
| G5 | info | Sessions written by the 0.2.0 desktop build cannot be reopened by the CLI host (`SessionFormatError: subagent/catalog requires a supported versioned catalog fact`), so the "real session" showed the session route and the live composer with the history error banner instead of a transcript. |

## Verdict

Placement is now stable and correct horizontally at both sizes across reopens, cycles, scroll and resize (the far-right/negative drift is gone) and editing/saving/persisting/discarding works. The panel still covers the composer input row because its composer anchor is missing in this build, click-outside was not confirmed, and four acceptance areas (provider filtering, effort page select, off-state, popup contrast, runtime `subagent_route`) remain unverified. The build must not be presented as done on this report alone.
