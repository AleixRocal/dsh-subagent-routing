# npm readiness verification — dsh-subagent-routing 0.3.0

Run: 2026-12-01 (Europe/Madrid), branch `main` at `a67a216`, Node v24.15.0, npm 11.12.1.
Scope: the combined change set from the packager (t1) and docs (t2) tasks. Nothing was
published, tagged or pushed during this verification.

## Verdict

Every gate below passed. The package can be published as 0.3.0 once the working tree is
committed and a `v0.3.0` tag is pushed — both of those are separate, explicitly approved
actions (see `docs/release/publish.md`, sections 5, 8 and 9).

## Commands run (real output)

```
$ npm run check
> dsh-subagent-routing@0.3.0 check
> node --check lib/index.js && node --check lib/client.js && node --check lib/config.js && node --check lib/store.js && node --check lib/gate.js
exit code: 0
```

```
$ npm test
> dsh-subagent-routing@0.3.0 test
> node test/config-smoke.mjs && node test/gate-smoke.mjs && node test/store-smoke.mjs && node test/skill-smoke.mjs && node test/client-smoke.mjs
config-smoke: real Schemastery dynamic maps ok
config-smoke: 10 groups ok
gate-smoke: ok
store-smoke: ok
skill-smoke: ok
client-smoke: ok
exit code: 0
```

```
$ npm pack --dry-run --json
[{"id":"dsh-subagent-routing@0.3.0","name":"dsh-subagent-routing","version":"0.3.0",
  "size":2252938,"unpackedSize":2529776,
  "shasum":"4698a8418ca35a38374c3564880197eeff451ece",
  "filename":"dsh-subagent-routing-0.3.0.tgz","entryCount":31,"bundled":[]}]
exit code: 0
```

The 31 entries (grouped, exact paths from the JSON):

| group | files |
| --- | --- |
| root | `package.json`, `README.md`, `README.ca.md`, `README.zh.md`, `CHANGELOG.md`, `LICENSE`, `cordis.patch.yml` |
| `lib/` | `index.js`, `client.js`, `config.js`, `gate.js`, `store.js`, `skill.js` |
| `assets/` | `icon.png`, `icon.svg` |
| `locale/` | `en.json`, `ca.json` |
| `skills/dsh-subagent-driven/` | `SKILL.md`, `REFERENCE.md` |
| `docs/images/` | `routing-flow.png`, `settings-panel.png`, `gate-read.png`, `agent-teams.png` |
| `docs/images/en/` | the same four PNGs |
| `docs/images/zh/` | the same four PNGs |

```
$ npm pack --dry-run --json > pack-assert.json && node -e '<required/forbidden assertion>'
FILES: 31
MISSING: []
FORBIDDEN: []
exit code: 0
```

The assertion is the same rule the workflow uses: 31 required paths (locking every group
above) and a forbidden-prefix test for `docs/screenshots`, `docs/verification`,
`docs/notes`, `docs/research`, `test`, `.github` and `.agent-teams`. Nothing from those
trees is in the tarball, and no `README.en.md` / `README.zh-CN.md` survivor remains.

```
$ git status --porcelain
 M .github/workflows/ci.yml
 M .github/workflows/release.yml
 M CHANGELOG.md
RM README.md -> README.ca.md
 M cordis.patch.yml
 M docs/release/publish.md
 M docs/screenshots/README.md
 M lib/client.js
 M lib/config.js
 M lib/index.js
 M lib/store.js
 M package.json
 M skills/dsh-subagent-driven/REFERENCE.md
 M skills/dsh-subagent-driven/SKILL.md
 M test/config-smoke.mjs
 M test/skill-smoke.mjs
 M test/store-smoke.mjs
?? README.md
?? README.zh.md
?? docs/images/en/
?? docs/images/zh/
?? docs/notes/
?? docs/screenshots/src/en/
?? docs/screenshots/src/zh/
?? docs/verification/
?? test/client-smoke.mjs
exit code: 0
```

## Checks and verdicts

| # | Check | Method | Verdict |
| --- | --- | --- | --- |
| 1 | Syntax gate | `npm run check` | PASS (exit 0) |
| 2 | Tests | `npm test`, all five smoke scripts | PASS (exit 0) |
| 3 | Tarball completeness | `npm pack --dry-run` + required/forbidden assertion | PASS (31 files, 0 missing, 0 forbidden) |
| 4 | README local links and images | scripted pass, 69 targets | PASS (0 missing) |
| 5 | Version consistency | package.json vs CHANGELOG vs release workflow | PASS (0.3.0 everywhere) |
| 6 | Release workflow intact | full read of `.github/workflows/release.yml` (84 lines) | PASS |
| 7 | Working tree / staging | `git status --porcelain`, `git diff --cached --stat` | PASS, with the caution below |
| 8 | Secrets | `.env`/`*.pem`/`*.key` globs + token/key regexes over the change set | PASS (none found) |

## README link sweep (check 4)

Scripted: every markdown `[..](target)` / `![..](target)` and every HTML `<a href>` /
`<img src>` in the three READMEs; `http(s)` and `mailto` skipped, `#anchor` skipped,
everything else resolved against the repo root (query and fragment stripped).

```
LOCAL TARGETS CHECKED: 69
MISSING LOCAL FILES: 0
--- README.md targets=25 uniqueLocal=9
    docs/images/en/{routing-flow,settings-panel,gate-read,agent-teams}.png, assets/icon.svg, README.md, README.ca.md, README.zh.md, LICENSE
    codePaths=12 missingCodePaths=[]
--- README.ca.md targets=25 uniqueLocal=9
    docs/images/{routing-flow,settings-panel,gate-read,agent-teams}.png, assets/icon.svg, README.md, README.ca.md, README.zh.md, LICENSE
    codePaths=16 missingCodePaths=[]
--- README.zh.md targets=23 uniqueLocal=9
    docs/images/zh/{routing-flow,settings-panel,gate-read,agent-teams}.png, assets/icon.svg, README.md, README.ca.md, README.zh.md, LICENSE
    codePaths=12 missingCodePaths=[]
```

`codePaths` counts inline-code paths under `docs/`, `assets/`, `lib/`, `skills/`,
`locale/` and `test/` (e.g. the editable `docs/screenshots/src/en/*.html` sources named
next to each diagram); none is missing.

External targets — listed by name, deliberately not fetched (no network dependency in
the gate):

- `https://github.com/AleixRocal/dsh-subagent-routing/actions/workflows/ci.yml`
- `https://github.com/AleixRocal/dsh-subagent-routing/actions/workflows/ci.yml/badge.svg`
- `https://github.com/AleixRocal/dsh-subagent-routing/releases`
- `https://github.com/AleixRocal/dsh-subagent-routing/stargazers`
- `https://github.com/AleixRocal/dsh-subagent-routing/issues`
- `https://github.com/deepseek-ai/deepseek-harness`
- `https://www.npmjs.com/package/dsh-subagent-routing` (×2)
- `https://img.shields.io/npm/v/dsh-subagent-routing`
- `https://img.shields.io/npm/dw/dsh-subagent-routing`
- `https://img.shields.io/github/v/release/AleixRocal/dsh-subagent-routing?sort=semver&label=release&display_name=tag`
- `https://img.shields.io/github/stars/AleixRocal/dsh-subagent-routing`
- `https://img.shields.io/github/license/AleixRocal/dsh-subagent-routing`
- `https://img.shields.io/badge/node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white`
- `https://img.shields.io/static/v1?label=DSH&message=plugin&color=8957e5`
- `https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white`

The language switcher is a closed triangle in each file (current language bold) and the
badge row is present in all three; the `powered by dsh` badge closes `README.md`.

## Version consistency (check 5)

- `package.json`: `"version": "0.3.0"`, `private: false`, `publishConfig.access: public`.
- `CHANGELOG.md`: `## [Unreleased]` (empty) on top, newest version heading `## [0.3.0] - 2026-12-01` — equal to the manifest.
- `docs/release/publish.md`: version refs are 0.3.0 (0.3.1 only in the rollback/deprecation examples).
- `.github/workflows/release.yml`: triggers on `tags: ["v*"]` and fails the job unless `${GITHUB_REF_NAME#v}` equals `require('./package.json').version`, then runs `npm publish --access public --provenance` over OIDC (`id-token: write`, no `NODE_AUTH_TOKEN`). Tag rule, equality guard and publish step are intact; `npm run check`, `npm test` and the new "Verify tarball contents" step run before publishing. `ci.yml` (53 lines, push + pull_request) has the same order with the tarball step last.
- READMEs make no hard-coded package-version claim; they say the package is **not published yet** ("Not published yet" / "Encara no publicat" / "目前尚未发布"), which is consistent with an unpublished 0.3.0. The only version reference is DSH host `0.2.2-rc.5` in the contracts paragraph of `README.md` and `README.ca.md`, a host compatibility note, not this package's version.

## Working tree and staging (check 7)

- `git diff --cached --stat` = `README.md => README.ca.md | 0`, one file: the docs task's
  `git mv` left the rename staged and later edits to `README.ca.md` unstaged. Everything
  else in the change set is unstaged/untracked, so the PR commit must stage explicitly
  (`git add -A` or the listed paths) or the rename would commit alone.
- .agent-teams/ is ignored (.gitignore:4) and absent from the tarball.
- Untracked `docs/notes/` (1 file) and `docs/verification/` (this report plus earlier
  round artifacts and PNGs) are scratch trees from earlier work today, not part of the
  t1/t2 change set. They are excluded from the tarball; if the PR should not carry them,
  stage paths explicitly rather than `git add -A`.
- No `.env`, `*.pem` or `*.key` file exists anywhere in the repo; a token/key regex
  sweep (`npm_`, `gh[pousr]_`, `AKIA`, `sk-`, PEM private-key headers) over the changed
  files, workflows, `lib/`, `test/`, skills and docs returned no hits.

## Not verified here

Publishing to npm, pushing the `v0.3.0` tag and opening the awesome-dsh-plugin catalog PR
are three independent actions that each need explicit user approval; none was performed.
The npm registry was not queried, so "0.3.0 is not already taken" is asserted only by
`docs/release/publish.md` §4, to be confirmed at publish time.
