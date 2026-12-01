# Composer routing indicator — recon notes

Recon for task `t1` (team `dsh-subagent-routing-0-3`). Scope of this note: where
the badge mounts, how a client plugin injects it, what it reads, and what can go
wrong. The implementation task that follows owns `lib/client.js`.

Evidence root: the DSH source checkout at
`C:/Users/Aleix/deepseek-harness/packages/client/ui-conversation`. The installed
copy lives inside `C:/Users/Aleix/AppData/Local/Programs/DeepSeek Harness/resources/app.asar`,
which the OPS path policy refuses to traverse (it is a container file, not a
directory); the local `dsh web` server answers 401 without its launch token. See
*Risks* item 1 for the parity consequence.

## 1. Slot

```
conversation.input.left   kind: list   scope: session
```

- Declared in `packages/client/ui-conversation/src/client/contract/slots.ts:201`
  ("Compact controls at the left of the composer tool row"), enabled for the
  web client in `apply.ts:427`.
- Owner props: none. The parent calls `renderSlot('conversation.input.left', {})`
  (`skeleton/InputBar.tsx:446`), so the component only receives the standard
  kit (`sessionId`, `useSession`, `useInput`, `useConversation`, `useChat`,
  `inputActions`, `useProjection`, `useTrajectory`, `useWorkspaces`,
  `usePanelInfo`, `useSessions`, `useSessionStatus`, `useSessionRetainInfo`).
- Register options for a list slot (`packages/client/ui-slots/src/index.ts:774`):
  `id` **required**, `order` optional (ascending, default 0), `label` optional
  (only where the owner projects text — not here), `priority` optional but
  it is the cell-shadowing rank, not the order: leave it alone.
  `key` belongs to keyed slots only.
- Shipped occupants: none (`cordis-client-runner/src/client/slot-catalog.ts:849`
  lists `occupants: []`, `replaceRisk: 'none'`), so a fresh `id` adds a control
  beside the shipped ones and shadows nothing.

## 2. Render parent, and when it actually renders

Markup (`skeleton/InputBar.tsx`, the composer tool row):

```html
<div class="row">
  <div class="tools" hidden={activity}>
    <button …/>                         <!-- + / command menu -->
    <div class="modes">                  <!-- permission, then plan -->
    …renderSlot('conversation.input.left', {})}
  </div>
  <div class="trailing">
    <div class="standardControls" hidden={activity}>
      …renderSlot('conversation.input.right', {})}
      …renderSlot('conversation.input.model', { locked })
    </div>
    …renderSlot('conversation.input.activity', …)}
    <button …/>                          <!-- stop / send -->
  </div>
</div>
```

- The gap in the screenshot between the workspace/permission control and the
  model selector is the tail of `.tools`: the slot sits **after** the permission
  and plan chips and **before** `.trailing` starts.
- Layout: `.tools { display: flex; align-items: center; gap: 12px; }` and
  `@container (max-width: 560px) { gap: 8px }` (`InputBar.module.css:275-307`).
  The row does not grow: an oversized badge pushes the model seat into the
  wrapped trailing line, so keep it the height of the model seat and do not
  render text at narrow widths.
- Mount gate (`InputBar.tsx:446`):
  `input === undefined || sessionId === undefined ? null : renderSlot(…)`.
- `hero` is `sessionId === undefined || (shellPhase === 'blank' && (openState === 'open' || summaryBlank))`
  (`skeleton/ConversationMainPanel.tsx:39`). The landing screen (no session) never
  mounts `InputBar` with an input, so the badge cannot appear there. A **blank but
  real** session (hero chrome, workspace picked) does mount it — same as the
  permission/plan chips. If the product wants the badge hidden while the hero
  chrome is up, read `useSessions(s => s.byId[sessionId]?.blank)` (the panel's
  own predicate) and render nothing; otherwise no extra guard is needed.
- Two disappearances are by design: `.tools` carries `hidden={activity}`, so the
  badge hides while a `conversation.input.activity` occupant expands; and a
  `conversation.composer` chain takeover replaces the whole bar
  (`ConversationContent.tsx:172`) with its own tree.
- Replay: while a session is settling the composer renders hidden; the badge
  therefore appears once the session opens, not before.

## 3. Registration pattern

Same shape the repo already uses for `plugins.row.config` /
`plugins.bundle.config` (`lib/client.js:779-800`): a module-loader bundle whose
factory returns a Cordis entry.

```js
window.__ModuleLoader__.load({
  id: "dsh-subagent-routing",
  factory(require) {
    const React = require("react");
    const h = React.createElement;

    function ComposerBadge() {
      /* glyph + tooltip; reads only the snapshot in `store` */
      return h("span", { "data-subagent-routing-badge": "", /* … */ });
    }

    function apply(ctx) {
      // A Host that does not declare the slot must cost the page only.
      ctx.effect(() => {
        try {
          return ctx.slots.inject("conversation.input.left", () =>
            ctx.slots.register(
              { name: "conversation.input.left", id: "subagent-routing", order: 100 },
              ComposerBadge,
            ));
        } catch {
          return () => {};
        }
      }, "subagent-routing:composer-badge");
    }

    return { inject: ["slots", "locale"], apply };
  },
});
```

- `ctx.slots.inject(name, factory)` waits for the declaration, re-runs after a
  redeclaration, and rolls back with the plugin fiber; a bare
  `ctx.slots.register` into an undeclared slot throws, hence the `try/catch`
  the existing code already carries (`packages/client/AGENTS.md:144-145`).
- `dsh.client.inject` in `package.json` is **informational** (same AGENTS.md
  section); no manifest change is needed to occupy the composer. Adding
  `"@deepseek-ai/dsh-client-ui-conversation"` there is cosmetic preflight
  display only.
- `React` comes from `require("react")` through the module loader; no bundled
  React and no CSS-module import (the config page injects a `sr-` style tag
  instead — reuse that mechanism).
- `order: 100` is a free choice: the list has no shipped entries, so any value
  renders the badge after the plan chip.

## 4. Data source

`GET /api/subagent-routing/config` (`lib/index.js:363-422`) already returns

```
{ ok, config: { enabled, injectTable, manageGate,
                levels: { flash, strong, premium },   // provider/model strings
                presets: { explore … migrate } → level,
                customLevels: { name: route },
                roles: { name: level } },
  declared, overrides,
  gate: { enabled, allowedModels[] } | null,
  gateReadable, gateSource, skill, diagnostics }
```

**Recommendation: reuse it. Do not add `/api/subagent-routing/status` now.**

- Everything the glyph needs is in `config` (`enabled`, `levels`, `presets`,
  `customLevels`, `roles`), and `gate` supplies the "route not allowed" warning
  without a second request. `config` is the merged effective view
  (`normalizeConfig` + `mergeOverrides`, `lib/config.js:113-137`), i.e. the same
  values the config page, the command and the skill see.
- Routing is profile-wide, not per session: fetch **once** per page load, keep the
  snapshot in a module-level variable, and re-use it for every session switch.
  Payload is a few KB.
- Refresh triggers: the config page dispatches a
  `dsh-subagent-routing:changed` `CustomEvent` after a successful save/reset (same
  bundle, so no cross-plugin bus), plus `window` `focus`/`visibilitychange` for
  edits made in another window. Never poll.
- A dedicated `/status` (say `{ ok, enabled, levels, presets, customLevels, roles }`)
  would only pay off if the badge ever polls or needs a sub-KB read; it duplicates
  the normalizer, adds a route plus tests, and loses the gate warning. Revisit only
  if profiling shows the gate read hurting.
- Cost note: the handler also performs a gate read (settings → live service →
  configEditor → loader walk, `lib/gate.js`) and serializes `declared`/`overrides`.
  That is why the badge must cache and refresh on events instead of re-fetching
  per render or per session.
- Per-session facts (the running model, the session's own routing) are **not** in
  this endpoint: that is `useSession`/`useProjection` data from the composer kit,
  if a future iteration wants the badge to compare the active model with the route.

## 5. Degradation

- **Slot missing** (older host, or a composer takeover): the `ctx.effect` + guard
  above — the registration never installs, the page keeps working.
- **Fetch fails** (network error, 404 when the Host half is not composed,
  non-2xx, `ok: false`, non-JSON): render nothing, keep the last good snapshot if
  one exists, and retry on the next mount/focus. Never render an error glyph in
  the composer; a decoration must not become an error surface.
- **`config.enabled === false`**: render nothing. Routing that is off should not
  advertise itself in a shared row.
- **`gate === null` or `gateReadable === false`**: neutral state, no warning —
  a slim profile simply has no gate.
- Tooltip and `aria-label` go through the existing `t()` bound to the
  `subagentRouting` locale namespace (`lib/client.js:781-783`); keep the badge a
  single non-interactive `span` with `data-subagent-routing-badge` so the
  real-browser verification can assert its position and presence.

## Risks

1. **Version parity is unverified.** The slot evidence comes from the source
   checkout, not from the installed `app.asar`. The packaged `InputBar` could
   differ. Mitigation: the browser-verification task must confirm the badge sits
   between the permission/plan chips and the model seat in the shipped build; if
   it lands elsewhere, the slot layout changed and this note must be corrected
   before more code is written.
2. **Row width.** `.tools` is a flex row with 12px gaps (8px under 560px) shared
   with the + control and the mode chips; the model seat wraps to a second line
   when the row runs out. Keep the badge ~28px tall, no label text, and no
   `flex: 1`.
3. **Activity expansion and composer takeovers** hide the badge (see §2). Expected,
   but the screenshots/verification must not treat the absence as a bug.
4. **HMR / redeclaration.** `slots.inject` re-runs its factory after a redeclare;
   keep fetch state outside the registration closure (module cache) or the badge
   refetches on every HMR cycle.
5. **Locale.** The badge renders inside a session-scoped slot that can mount
   before the config page is ever opened; the locale binding must run in
   `apply`, not lazily on first panel render.
6. **No CSS-module import** is possible from a plugin bundle; reuse the existing
   `subagent-routing-style` tag and `sr-` prefixed classes to avoid clashing with
   the composer's own `InputBar.module.css`.
