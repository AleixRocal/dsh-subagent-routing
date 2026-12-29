# Maintaining @aleixrocal/dsh-subagent-routing

This guide is for changing, verifying, releasing and upgrading the plugin. The
human contribution workflow is [CONTRIBUTING.md](../CONTRIBUTING.md); the
maintainer release and catalog runbook is
[docs/release/publish.md](release/publish.md). The invariants an agent must keep
are in [AGENTS.md](../AGENTS.md). This page covers the maintenance view of
those sources without replacing them.

## Current state

- The package version in [package.json](../package.json) is `0.6.2`;
  `@aleixrocal/dsh-subagent-routing@0.6.2` is the version published on npm.
- The compatibility repair for DeepSeek Harness 0.3.0-rc.4 and Agent Teams
  0.1.34 shipped as `0.6.1` on 2026-12-18, with its notes under
  `## [0.6.1]` in [CHANGELOG.md](../CHANGELOG.md). New unreleased work goes
  under `## [Unreleased]`.
- The DeepSeek Harness 0.4.0-rc.1 compatibility pass (the wider `engines.dsh`
  line, the gate's `allowedRoutes()` live-service read and the loader generator
  fallback) shipped as `0.6.2` on 2026-12-29, with its notes under
  `## [0.6.2]` in [CHANGELOG.md](../CHANGELOG.md).
- There are no runtime npm dependencies and no build step. The published
  tarball currently contains 35 files; the four guides under `docs/*.md` are
  repository documentation and are intentionally outside it.

## Compatibility contract

`package.json` declares:

```json
"engines": {
  "node": ">=22",
  "dsh": "^0.3.0-rc.4 || ^0.4.0-rc.1"
}
```

`engines.dsh` is the compatibility boundary. `^0.3.0-rc.4` accepts the
`0.3.0-rc.4` prerelease and later `0.3.x` releases; `^0.4.0-rc.1` accepts
`0.4.0-rc.1` and later `0.4.x` releases, but neither line accepts the other.
Raising or widening this range is a compatibility claim that needs a new
verification pass, not a version-number convenience. The verified runtimes are
DeepSeek Harness `0.3.0-rc.4` (the 0.6.1 repair) and `0.4.0-rc.1` (the 0.6.2
release); the Agent Teams integration was verified against
`@nanmicoder/dsh-agent-teams@0.1.34`.

What that verification covers:

- Host services `skills`, `commands` and `webServer` are required; `tools` is
  optional. `settings`, `configEditor`, `loader`, `llm` and
  `subagentModelSelection` are read tolerantly and may be absent in a slim
  composition.
- `@deepseek-ai/dsh-tools` is not a package dependency. The host resolves its
  `defineTool` at runtime; when that package cannot be resolved, `loadDefineTool()`
  falls back to the local `localDefineTool`. The fallback compiles the same
  subset of the `ValueSchemaSpec` DSL to the enforced raw schema and validates
  arguments and output: it lets the offline smoke suites run without a Harness
  and lets a runtime with an unresolvable host package keep the same tool
  shape. It is a test/runtime-resilience fallback, not a second tool contract;
  keep it in step with the host contract. Both tools pass the real 0.3.0-rc.4
  and 0.4.0-rc.1 `defineTool` and `NativeToolRegistry` contracts.
- The live gate service is read across both host shapes: DSH 0.3's
  `subagentModelSelection.current()` and DSH 0.4's `allowedRoutes()` (an array
  while enabled, `undefined` while disabled). The loader fallback consumes
  `loader.entries()` whether it is an array or the generator DSH 0.4 exposes,
  so the gate and Agent Teams role readers still work without a settings
  registry or config editor.
- The client manifest has `platform: "web"` and `immediately: true` with no
  package `inject` list. The page uses `plugins.row.config`,
  `plugins.bundle.config` and `settings.section`; the badge uses
  `conversation.input.left`. `settings.plugin.item` is retired in DSH and is not
  targeted.
- The HTTP routes, the read-only gate lookup, the gate write through the config
  editor, Agent Teams role discovery, plan compilation and the client mount
  contract are exercised in an isolated host with a temporary `DSH_HOME`. The
  verification ladder and how to repeat it are in
  [docs/verification.md](verification.md).

## CI and the local gate

Run the same gate locally before proposing a change:

```bash
npm run check        # node --check on seven of the eight lib modules (lib/skill.js is not in the script)
npm test             # eight smoke suites, no Harness or network required
npm pack --dry-run --json
```

The eight suites are `config`, `gate`, `store`, `skill`, `client`, `teams`,
`team` and `compat` smoke tests; [CONTRIBUTING.md](../CONTRIBUTING.md) lists what
each pins and [docs/verification.md](verification.md) explains their limits.
`compat-smoke` checks the DSH tool/manifest shape against the 0.3.0-rc.4 and
0.4.0-rc.1 contracts and the local fallback, not a running host. The real
runtime run is a separate step.

`.github/workflows/ci.yml` runs on pushes and pull requests with Node 22:
`npm install --no-audit --no-fund`, `npm run check`, `npm test`, then a tarball
assertion over `npm pack --dry-run --json`. The assertion requires the shipped
manifest, skills, locales, assets, documentation images, root documents and
lib files, and rejects development trees (`test/`, `.github/`, `.agent-teams/`,
`docs/{screenshots,verification,notes,research}/`). `.github/workflows/release.yml`
repeats the gate before publishing a tag.

### `npm pack --dry-run --json` output format

The CI and release tarball steps parse the JSON with
`require("./pack.json")[0].files`, which expects an **array**. npm 10 (the Node
22 runner) and npm 11 emit that array. npm 12 on a developer machine emits an
object keyed by package name instead; that is a local tooling difference, not a
different tarball. Before relying on the workflow parser, check the output in
the runner's Node/npm version:

```bash
npm pack --dry-run --json > pack.json
node -e 'const p = require("./pack.json"); console.log(Array.isArray(p) ? "array" : Object.keys(p))'
```

When reproducing locally with npm 12, select the entry from either shape
(`Array.isArray(p) ? p[0] : Object.values(p)[0]`) instead of changing the
workflow parser. If a runner changes to an object-shaped output, update both
workflows' parser before tagging; do not publish with a failing tarball gate.

## Release and publication

The normal release path is tag-driven:

1. Move the released notes from `## [Unreleased]` in
   [CHANGELOG.md](../CHANGELOG.md) to a dated version section.
2. Bump `version` in [package.json](../package.json), commit, and create a
   `v<version>` tag that matches that number exactly (for example `v0.6.0`).
3. Push the tag. `.github/workflows/release.yml` runs the gate, publishes to
   npm with Trusted Publishing/provenance, mirrors to GitHub Packages and
   creates the GitHub Release with that version's changelog section as notes.

The full manual and catalog runbook, trusted-publishing setup, post-publish
checks, rollback notes and the catalog pull request are in
[docs/release/publish.md](release/publish.md); the human release convention is
also in [CONTRIBUTING.md](../CONTRIBUTING.md#releasing-maintainer). Publishing a
version, creating/pushing a tag or opening the catalog PR are explicit user
decisions. A normal pull request never publishes anything. `npm publish` is
only a recovery path when the tag workflow cannot run, and it still needs the
same gate and confirmation.

After a successful publication, verify the npm version and the installed
surfaces in a disposable profile as described in
[docs/release/publish.md](release/publish.md) and
[docs/verification.md](verification.md). Record the released version in the
three READMEs' status tables when those facts change.

## Synchronizing files and CI

- The package file list is `files` in [package.json](../package.json). Adding a
  shipped file means adding it there **and** to the required list in
  `.github/workflows/ci.yml` and `.github/workflows/release.yml`. The release
  gate fails rather than silently shipping less.
- The four guides in `docs/*.md`, `docs/verification/`, `docs/notes/`,
  `docs/research/`, `docs/release/` and `docs/screenshots/` are not in `files`.
  Do not add them without deciding that they should ship; the current answer is
  that they are repository documentation. See `files` for the authoritative
  list and update README counts only if the tarball really changes.
- `lib/config.js` is the single source of truth for levels, kinds, presets,
  roles and efforts. `lib/client.js` duplicates `LEVELS`, `KINDS`, `LANGUAGES`
  and the name/route regexes for the browser bundle; keep those copies in step.
- A change to the routing table, presets or verdicts belongs in `lib/config.js`
  with a case in `test/config-smoke.mjs`. A new kind or level also updates the
  READMEs (all three), `AGENTS.md` instructions, locale metadata when user-facing
  text changes, and `test/compat-smoke.mjs` where it pins the tool schema.
  [AGENTS.md](../AGENTS.md) is the checklist to follow instead of copying its
  invariants here.
- Images are live captures or the generated icon; do not replace them with
  hand-made mockups. [AGENTS.md](../AGENTS.md#8-images-are-real-captures-or-a-generated-icon--never-a-mockup)
  and [docs/images/MANIFEST.md](images/MANIFEST.md) are the rules and the map.

## Upgrading to a newer DSH

1. Read the running version (`Runtime.getVersion` via `cordis_inspect`, or the
   installed CLI manifest) and the upgrade guides shipped with that DSH.
2. Check the surfaces this plugin uses: tool authoring/registration
   (`ValueSchemaSpec`/`defineTool` and the raw schema subset), the client
   manifest and slot catalog, `skills`/`commands`/`webServer`, the read
   surfaces for settings/config editor/loader/llm/subagentModelSelection, and
   Agent Teams' row shape and tool names.
3. Adjust `engines.dsh` only after the change has been verified against the
   running version in an isolated temporary profile. Do not advertise versions
   that were not tested.
4. Run `npm run check`, `npm test` and `npm pack --dry-run --json`; repeat the
   real-runtime check in [docs/verification.md](verification.md), then update
   the affected docs and `CHANGELOG.md` under `[Unreleased]`.

The module-level map and the tool/client contracts are in
[docs/development.md](development.md).
