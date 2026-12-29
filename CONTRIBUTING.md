# Contributing to @aleixrocal/dsh-subagent-routing

The loop is short on purpose: no runtime dependencies, no build step, and no test
that needs a running Harness. This file is the human workflow; if you are an AI
agent, read [AGENTS.md](AGENTS.md) instead (or first) — it lists the invariants
this file assumes. The four guides under `docs/` cover
[usage](docs/usage.md), [maintenance](docs/maintenance.md),
[verification](docs/verification.md) and [development](docs/development.md).

## Requirements

- Node.js >= 22, the version range in `package.json`'s `engines` field.
- DeepSeek Harness `0.4.0-rc.1` (or `0.3.0-rc.4`) for the real-host checks
  (`engines.dsh` is `^0.3.0-rc.4 || ^0.4.0-rc.1`; see
  [docs/maintenance.md](docs/maintenance.md)). A DSH installation is optional for
  the offline loop.
- Git. No network is needed for the tests.
- No lockfile is committed. CI installs with `npm install` and there is nothing to
  install at runtime, so do not add a lockfile unless a real dependency appears.

## Get the code running

```bash
git clone https://github.com/AleixRocal/dsh-subagent-routing.git
cd dsh-subagent-routing
npm install --no-audit --no-fund
```

To load the checkout in a DSH profile, install it as a `link:` so code changes
show up without reinstalling, then open a **new session** so the profile is
recomposed and the command, the skills, the page and the tools appear:

```bash
# Linux and macOS
dsh plugin --profile <profile> add link:/path/to/this/checkout
# Windows
dsh plugin --profile <profile> add link:C:/path/to/this/checkout
```

Check that `@aleixrocal/dsh-subagent-routing` is listed in the profile's `dsh.profile.bundles`
and add it there if it is missing.

## The checks

```bash
npm run check        # node --check on lib/index.js, client.js, config.js, store.js, gate.js, teams.js, team.js
npm test             # the eight smoke suites
npm pack --dry-run   # the tarball, i.e. the published artifact
```

`npm test` runs eight suites by name, in this order:

| Suite | What it pins |
|---|---|
| `test/config-smoke.mjs` | Pure routing: defaults, malformed routes, preset and role resolution, verification against a fake catalog, the generated skill table. |
| `test/gate-smoke.mjs` | The four gate read surfaces, the diagnostics, and the write through the config editor, with fake services. |
| `test/store-smoke.mjs` | Overrides, partial merge and full-replacement sections, in a temporary state directory. |
| `test/skill-smoke.mjs` | The skill serves the package Markdown with the table marker replaced, and follows the configuration. |
| `test/client-smoke.mjs` | The settings-page bundle loads through a stub module loader; the page's three slots, the separate composer badge and its kind menu, and the registration contract are pinned with a fake React and a fake Cordis context. |
| `test/teams-smoke.mjs` | Read-only Agent Teams role discovery through its three read surfaces, normalization, deduplication, skip reasons and no unintended writes. |
| `test/team-smoke.mjs` | The plan compiler and host wiring: route provenance/drift, work/quality split, contract and graph validation, both skills, the registered plan tool and the `plans` field of the teams route. |
| `test/compat-smoke.mjs` | The DSH tool authoring/registration shape on 0.3.0-rc.4 and 0.4.0-rc.1, the manifest and the client-slot contract; see [docs/verification.md](docs/verification.md) for what it does and does not prove. |

Run one suite on its own with `node test/config-smoke.mjs` (any of the eight).

What CI adds: `.github/workflows/ci.yml` runs `npm install --no-audit --no-fund`,
`npm run check`, `npm test`, and then `npm pack --dry-run --json` with an assertion
that every file the manifest, the skill and the READMEs need is inside the tarball
and that `test/`, `.github/`, `.agent-teams/` and `docs/{screenshots,verification,notes,research}/`
are not. Documentation guides under `docs/*.md` and the release/verification
notes are repository-only, not in `files`. If you add a file that must ship, add
it to `files` in `package.json` **and** to the required list in that workflow
(and in `release.yml`, which repeats the same gate before publishing). The
workflow's tarball parser expects `npm pack --dry-run --json` to be an array;
check the runner's npm output shape as described in
[docs/maintenance.md](docs/maintenance.md#npm-pack---dry-run---json-output-format).

## Testing the plugin against a real DSH host

There is no build step: `package.json` exports `./client` as `lib/client.js`, so the
file the host serves is the file in your checkout. The full verification ladder,
including the real-runtime tool check and the isolated temporary-profile recipe,
is in [docs/verification.md](docs/verification.md). In short:

1. **Linked install in your own profile.** After the `link:` install above, the
   host injects `@aleixrocal/dsh-subagent-routing/client.js` and the page appears under
   *Settings → Plugins → Subagent routing* and in the Settings sidebar, with the
   routing badge in the composer tool row. A host-side code change needs a new
   session before it shows, because the profile is composed when a session opens.
2. **An isolated temporary profile, without touching the user's profile or
   state.** [docs/verification.md](docs/verification.md) gives the `DSH_HOME` /
   `DSH_SUBAGENT_ROUTING_STATE` recipe: pack the tarball, install it into a
   disposable profile, start that host on port 0 and check `Tool.listTools`, the
   HTTP routes, the gate, Agent Teams and the client mount report. The older
   browser verification used a sibling host with a `--patch` overlay; its
   historical reports are in [docs/verification/README.md](docs/verification/README.md).

Without any host, `test/client-smoke.mjs` pins the registration contract with a fake
loader, a fake React and a fake Cordis context. It is a fast net, not a substitute
for one browser run when you touch layout or the menu.

## Branch and pull request convention

`main` is the default branch and the only long-lived one. Work on a topic branch
named after the commit type you will use — the history has
`docs/readme-accuracy` and `release/0.3.0-npm-ready` as examples — then open a pull
request against `main`. PRs are merged with a merge commit (`Merge pull request #N
from …`), so the topic branch's commits stay visible.

Before opening the PR:

- `npm run check && npm test` green, and `npm pack --dry-run --json` listing what
  you expect (with the npm output-shape caveat in
  [docs/maintenance.md](docs/maintenance.md#npm-pack---dry-run---json-output-format)).
- Behaviour changes get a line under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md).
- A change to the routing table, the presets or a verdict belongs in `lib/config.js`
  with a case in `test/config-smoke.mjs`: that module is pure on purpose, so the
  proof needs no services.

## Commit messages

Conventional Commits, with the types the history already uses:
`feat:`, `fix(scope):`, `docs:`, `chore(release):`, `ci:`. Summary in the imperative,
lower case, no trailing period; put the reasoning in the body when it is not obvious.

## Documentation and languages

The READMEs live at the repository root, one per language, with English as the
default:

- [README.md](README.md) — English (default)
- [README-ca.md](README-ca.md) — Catalan
- [README-zh.md](README-zh.md) — Simplified Chinese

All three carry the same badge row and the same language switcher, and a section
added to one belongs in the other two. The images that ship are the nine **live
captures** in `docs/images/en/` — screenshots of this plugin running in a DSH Web host,
English UI, driven over CDP — plus the generated `assets/icon.png`. There is no Catalan
or Chinese capture, so there is no root `docs/images/*.png` set and no `docs/images/zh/`.

To add or refresh an image, capture the real UI: the host command, the profile recipe,
the browser, the step scripts (`docs/verification/tools/steps-cap-*.json`) and the
values that must appear are in
[docs/notes/capture-live-gui.md](docs/notes/capture-live-gui.md), and
[docs/images/MANIFEST.md](docs/images/MANIFEST.md) records what each shipped file shows
and which script produced it. The HTML in `docs/screenshots/src/` is the retired mockup
set — the icon is still drawn from `src/icon.html`, everything else there is history. A
hand-rendered mockup must never be shipped as a screenshot. Do not hand-edit a PNG
either: re-capture it, or re-run the icon command.

The plugin's own page texts come in pairs: the Catalan source strings in
`lib/client.js` and the translation table next to them, plus the display metadata in
`locale/en.json` and `locale/ca.json`.

The four long-form guides are English and live under `docs/`:
[usage](docs/usage.md), [maintenance](docs/maintenance.md),
[verification](docs/verification.md) and [development](docs/development.md). Each
README carries a localized *Documentation and development* table linking them by
absolute GitHub URL so the links also work on npmjs.com. Keep those tables and
the guides in step when a surface, command, compatibility range or release step
changes.

## Releasing (maintainer)

Version `0.6.2` is the version currently published on npm; new unreleased work is
listed under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md). Releases are
tagged, not published from a branch: move the notes to a dated version section,
bump `package.json`, commit, and push a `v<version>` tag whose number equals
`package.json`'s `version`. That makes `.github/workflows/release.yml` re-check,
re-test, re-verify the tarball and publish with `--provenance` through npm
Trusted Publishing. After npm accepts the version, the same run creates the
GitHub Release for the tag, with that version's `CHANGELOG.md` section as notes,
so the Releases page never trails npm. The full maintainer runbook, including
manual recovery, trusted publishing, GitHub Packages, rollback and the catalog
PR, is [docs/release/publish.md](docs/release/publish.md); the compatibility and
CI-sync view is [docs/maintenance.md](docs/maintenance.md). Nothing in a normal
pull request publishes anything, and publishing, tagging or opening the catalog
PR needs explicit user confirmation.
