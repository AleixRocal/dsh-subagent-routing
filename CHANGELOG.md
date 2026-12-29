# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.6.2] - 2026-12-29

### Fixed

- **DeepSeek Harness 0.4.0-rc.1 compatibility**: `engines.dsh` now declares `^0.3.0-rc.4 || ^0.4.0-rc.1`, so DSH no longer refuses the bundle with `incompatible-version` on 0.4.0-rc.1 while the verified 0.3 line stays supported. Re-verified on a real 0.4.0-rc.1 host: both tools through the real `defineTool`, the catalog and route verification, settings and config-editor reads, the gate write, the Agent Teams route write, and the client's four slot mounts plus the composer badge and menu. `compat-smoke` pins the manifest range and the 0.4 contract; the READMEs and guides describe both verified lines.
- **Gate and loader reads on DSH 0.4**: the live `subagentModelSelection` service is now read through `allowedRoutes()` (an array while enabled, `undefined` while disabled) as well as the DSH 0.3 `current()`, so the service surface still answers when settings cannot describe the namespace. The loader fallback consumes the generator `loader.entries()` exposes on DSH 0.4 (arrays still work), keeping the loader surface usable for the gate and Agent Teams roles. Covered in `gate-smoke` and `teams-smoke`.

## [0.6.1] - 2026-12-18

### Added

- **Documentation guides**: English guides for usage, maintenance, verification and development under `docs/`, linked from the three READMEs.
- `compat-smoke` regression suite for the tool authoring/registration contract, manifest, client composition and `engines.dsh`.

### Changed

- **Live README captures**: refreshed all nine reader images from the repaired plugin on DeepSeek Harness 0.3.0-rc.4, with the `MANIFEST.md`, capture recipe and step scripts updated.
- **Documentation accuracy**: aligned the release, verification and development guides with the current plugin, including the real slot mount-report behaviour and role-import semantics.

### Fixed

- **DSH 0.3.0-rc.4 tool contract**: `subagent_route` and `subagent_team_plan` are now authored through DSH's `defineTool` with `ValueSchemaSpec` parameter maps and object output schemas, then registered as compiled definitions. The old raw JSON Schema parameters and the `type: ["string", "null"]` output rejected registration on 0.3.0-rc.4, leaving both tools absent; both now register and execute with the same routing, `permitted: "unknown"`, reasoning effort and plan validation behavior.
- **Client manifest and slots**: removed the absent `@deepseek-ai/dsh-client-ui-settings-plugins` injection and the retired `settings.plugin.item` mount. The page mounts in `plugins.row.config`, `plugins.bundle.config` and `settings.section`; the composer badge stays in `conversation.input.left`.
- **Verified runtime declaration**: `engines.dsh: "^0.3.0-rc.4"` declares the DSH line the plugin supports, and the READMEs, `AGENTS.md` and tests describe only the current surfaces.

## [0.6.0] - 2026-12-04

### Added

- **Agent Teams plans**: `subagent_team_plan` compiles one plan from the routing table: a roster with a route per member, the staged roster plus ordinary-work DAG for `agent_teams_create({ approval: "required", plan })`, and the quality-gate tasks for `agent_teams_create_task`, with the contracts validated before any call. `GET /api/subagent-routing/teams` gains `plans`, and `/dsh-subagent-routing team [<profile>]` prints the routed roster. Routes carry their provenance, a configured role beats a route declared in the profile and reports the drift, and the tool never approves the plan.
- **Opt-in team route write**: `manageTeams` lets `team apply <profile>` and `POST /api/subagent-routing/teams { profile }` carry the routed members into the `agent-teams` row through the profile config editor. Only members the row already declares are touched; an unknown profile is reported, never created, and Agent Teams applies the routes when it remounts.
- **Page surface**: `potetoMode` is a switch in the page's options, and a *Team routes* block shows each readable profile's members with their level, route and provenance; with `manageTeams` on, *Apply routes* writes them.
- **Poteto mode**: `potetoMode` serves a second skill from the same provider, `dsh-poteto-mode`: playbook selection, strong plan, flash implementation, verification on the real artifact, premium review, and the Agent Teams protocol. Adapted from poteto mode (pstack-dsh, MIT).

## [0.5.2] - 2026-12-03

### Fixed

- **Client bundle registration**: the web client registers under the package name `@aleixrocal/dsh-subagent-routing` instead of the bare row id `dsh-subagent-routing`. The host's client-modules table keys every boot entry by package name, so the old id left the bundle unregistered: the boot log reported `loaded without registering "@aleixrocal/dsh-subagent-routing" via __ModuleLoader__.load` and the plugin's settings page and composer badge never mounted.

## [0.5.1] - 2026-12-02

### Fixed

- **Release pipeline**: the scoped package publishes from CI again through npm OIDC trusted publishing (the trust relationship for `@aleixrocal/dsh-subagent-routing` now exists), and every release is mirrored to GitHub Packages in the same run.

## [0.5.0] - 2026-12-02

### Changed

- **Scoped package**: the plugin is now published as `@aleixrocal/dsh-subagent-routing`. Install it with `dsh plugin add @aleixrocal/dsh-subagent-routing`; the unscoped `dsh-subagent-routing` package is deprecated and receives no further versions. The loader row id, the `/dsh-subagent-routing` command, the settings state directory and the API routes keep their old names, so existing configurations and overrides keep working.
- **GitHub Packages mirror**: every release is also published to `https://npm.pkg.github.com`, which fills the repository's Packages sidebar. npmjs remains the install source: GitHub Packages requires authentication even for public packages.

## [0.4.1] - 2026-12-02

### Fixed

- The two npm download badges carry explicit `downloads/week` and `downloads/month` labels, so the badge row no longer reads as a duplicated downloads badge.

## [0.4.0] - 2026-12-02

### Added

- **Agent Teams role import**: the roles declared by the profile's `agent-teams` row (`profiles.<name>.members[].role`) are discovered read-only, normalized to plugin role ids (lowercase, hyphens, 64 characters, with reserved names and collisions against levels or task kinds reported and skipped) and given a keyword-based level suggestion. `GET /api/subagent-routing/teams` exposes the plan, the `roles` and `import [<role> <level>]` verbs list and persist it, and the configuration page gains an *Agent Teams roles* block that adds the roles to the draft for the existing save to validate. Nothing is importable when the row is absent or unreadable: the list is empty and says so, and no role is ever invented.
- **Panel language**: the configuration page gains a `language` selector (`auto`, `ca`, `en`), saved with the rest of the configuration. `auto` follows the DSH locale, while `ca` and `en` force only this page's copy (English falls back to Catalan for a string the panel does not translate); the command keeps printing Catalan and the rest of the interface is untouched. A missing or unknown stored value reads as `auto`, and a POST naming anything else is refused as `invalid-language`.
- **Four places for the page**: the same form now also registers at `settings.plugin.item` (a card of its own in the Plugins list) and `settings.section` (a section of its own in the Settings sidebar), beside the existing `plugins.row.config` and `plugins.bundle.config` mounts. The two new slots are declared lazily and need `slots.inject`; a host without them loses only those mounts, never the legacy pair.

## [0.3.1] - 2026-12-02

> **Aquesta versió no es va publicar mai a npm.** Queda superada per la 0.4.0; l'última versió publicada a npm continua sent la 0.3.0.

### Fixed

- **npm root readme**: `README.md` is the file npm publishes again. npm takes the first match of the unordered `{README,README.*}` glob and breaks there, so `README.zh.md` could win — it did for 0.3.0, which is why the npm page rendered Chinese. The localized readmes are now `README-ca.md` and `README-zh.md`: the pattern does not match them, so the choice no longer depends on filesystem order.

### Added

- `CONTRIBUTING.md`, `AGENTS.md` and `SECURITY.md`: the contributor workflow and checks, an agent-facing map of the modules with the invariants a change must not break, and the reporting channels and scope for a vulnerability.
- Packaging: the three community documents are listed in `package.json`'s `files` and required by the tarball gate in `.github/workflows/ci.yml` and `release.yml`, so the published package and the repository carry the same set.

### Changed

- Published on npm: `@aleixrocal/dsh-subagent-routing@0.3.0` (shasum `37ae432bcc9024a5b5dcf386b1a33b5b15de3ab8`), superseded by 0.3.1 for the readme fix. The three READMEs carry an npm version badge plus weekly and monthly download badges read from the registry, and the *From npm* install section no longer says the package is unpublished.

## [0.3.0] - 2026-12-01

### Added

- Configurable **custom levels** (`customLevels`) and **named roles** (`roles`), two ordered maps additive to the fixed `flash`/`strong`/`premium` levels.
- Configuration controls to add, edit and remove custom levels and roles, guard in-use levels, retain the complete catalog, and include custom routes when applying the gate. Built-in routes remain editable; their names cannot be removed.
- `subagent_route` accepts `role` as an alternative to `kind` (exactly one of the two), resolving a role name to its level and route.
- Strict, atomic POST validation for the two new sections: dangling role references (`dangling-level-reference`), removing an in-use level (`level-in-use`), unsafe/colliding names (`invalid-name`), and malformed routes (`malformed-route`) are rejected with a structured `400` before any write.
- Full-replacement persistence: omitting a key removes it, and an empty map clears the whole section, so deletions survive restart even when the base `cordis.patch.yml` row declared the same key.
- **Composer routing indicator**: a compact badge in the composer tool row that opens a floating card listing the eight task kinds with their level, `provider/model` and reasoning effort, plus an inline editor for the per-kind level with Save, Discard and an inline error. It never writes from the composer, hides in the empty/new-session hero, and is keyboard and screen-reader labelled (`aria-haspopup`/`aria-expanded`/`aria-controls`, `role="dialog"`, Escape returns focus).
- **Reasoning effort per level** end to end: `efforts` in the configuration and the persisted overrides, an effort select on the configuration page, the effort in the menu hint, `reasoning_effort` in the `subagent_route` result, and an Effort column in the generated skill table.
- **Documentation in three languages with English as the default**: `README.md` (English), `README.ca.md` (Catalan) and `README.zh.md` (Simplified Chinese), a badge row and a three-way language switcher in every README, and four rendered images per language under `docs/images/`, `docs/images/en/` and `docs/images/zh/` (editable sources in `docs/screenshots/src/{,en,zh}/`).

### Documentation

- Independent browser verification recorded under `docs/verification/`: the composer badge and menu (hero/session behaviour, geometry at 1280×800 and 1440×900, keyboard and outside-pointer handling, edit/save/persist/discard, induced errors), the configuration page (provider filter, effort selects, light/dark popups) and the gate Apply click on an installed profile.

### Fixed

- The routing card is portalled to `document.body` and anchored above the whole composer card, so no transformed ancestor can drag it away and the input row is never covered.
- The catalog and every model picker drop providers that advertise no model (unregistered rows and empty catalogs) and report how many were hidden.
- Keep native dropdowns on an opaque app-theme gray surface in dark mode, including options and groups.
- Reject null/array map sections and malformed POST envelopes before reset or writes; announce save errors without discarding local edits.

### Changed

- npm packaging: `files` now ships the whole plugin — `lib`, `assets`, `skills`, `locale`, `docs/images` (the three language sets), `cordis.patch.yml`, `README.md`, `README.ca.md`, `README.zh.md`, `CHANGELOG.md` and `LICENSE` — and `publishConfig.access` is declared `public` for the unscoped publish.
- `icon` points at the raster `assets/icon.png` (384×384), the format the plugin catalog accepts; the SVG stays in `assets/` for the bundle.

## [0.2.0] - 2026-11-27

### Added

- Tolerant reading of the subagent model-selection gate (`lib/gate.js`):
  - `settings.describe()` read by **profile entry id** (`subagent-model-selection-settings`), since the settings registry keys namespaces by row id and exposes no `get()`.
  - Fall back to the **live service** (`subagentModelSelection.current()`).
  - Fall back to the **config editor** row list, then a tolerant walk of the **loader tree** (children as arrays, objects, or functions).
  - A `gateDiagnostics()` helper that reports which surfaces are actually composed.
- Explicit model routing for **Agent Teams** members: a member without an explicit model inherits the parent route.

### Changed

- The subagent gate is written only through the config editor, never by hand-editing profile files.
- Package metadata made publishable: `private` removed, `repository`/`homepage`/`bugs`/`author`/`keywords` added, `LICENSE` and `docs/images` shipped in `files`.
