# Security policy

## Reporting a vulnerability

Please do not open a public issue with the details of a security problem. Use a
private channel:

1. **GitHub private advisory** — repository → *Security* → *Advisories* →
   *Report a vulnerability*. If GitHub does not offer that button for this
   repository, the private reporting form is not enabled and you should use the
   next channel.
2. **Email** — `aleix@rocal.es`, the address in `package.json`'s `author` field.

Include what you can of: the plugin version (`package.json` `version`, or the row in
the profile), your DSH version and OS, the exact steps, what you expected and what
happened. For the subagent gate, say whether `manageGate` was on and what the
routing gate held at the time. A minimal reproduction is worth more than a long
report.

Everything that is not a vulnerability — a wrong route, a broken page, a stale
README — belongs in the public issue tracker:
<https://github.com/AleixRocal/dsh-subagent-routing/issues>.

There is no promised response time, no SLA and no fixed disclosure deadline. The
project is maintained by one person; when a report needs a coordinated disclosure,
the timeline is agreed in the advisory thread, not in this file.

## Supported versions

This policy covers the code on `main` and the version currently published to npm.
Fixes go out in a new tagged release; older tags are not backported.

## In scope

- **The plugin code** in `lib/`: `index.js` (host, command, HTTP routes, the
  `subagent_route` tool), `client.js` (settings page, composer badge, kind menu),
  `config.js`, `gate.js`, `store.js`, `skill.js`. Anything that lets a page, a
  request body or a configuration value escape its validation, write outside the
  plugin's own state file, or read something the plugin should not reach.
- **Configuration validation**: `normalizeConfig` and the tolerant normalizers, the
  strict `validatePatch` on `POST /api/subagent-routing/config` (name and effort
  regexes, reserved keys such as `__proto__`, dangling or in-use level references,
  full-replacement sections), and the overrides file in
  `~/.local/state/dsh-subagent-routing/settings.json` or under
  `DSH_SUBAGENT_ROUTING_STATE` — its parse, its atomic replacement, and what happens
  with a corrupt or unreadable file.
- **Gate reading and writing** in `lib/gate.js`: the four read surfaces
  (`settings.describe()`, the live `subagentModelSelection` service through
  `current()` on DSH 0.3 or `allowedRoutes()` on DSH 0.4, `configEditor.entries()`,
  the loader tree walk), the diagnostics it reports, and the write that is supposed
  to happen only through the host config editor and only with `manageGate` enabled.
  A path that writes the gate without those two conditions is a finding.
- **The generated skill text**: content built from configuration and handed to a
  model.
- **The shipped package**: what ends up inside the npm tarball (the workflow asserts
  the file list, not each file's content).

The plugin has no runtime dependencies and contacts no network host of its own; its
client bundle fetches only its own routes, `/api/subagent-routing/config` and
`/api/subagent-routing/catalog`.

## Out of scope

- **DSH itself** — the harness, the settings service, the config editor, session
  authorization and the enforcement of the subagent gate belong to the DSH project.
  Report those upstream to <https://github.com/deepseek-ai/deepseek-harness>. This
  plugin reads the gate and asks the host to write it; it does not replace the
  host's decision.
- **Model providers and their behaviour**, including data retention. For example,
  `kimi-k3` has no zero-retention guarantee verified in this installation (see the
  README's known limitations), and that is a provider property, not a plugin bug.
- **The npm registry, GitHub, or any hosting that serves the package.**
- **Anything that needs a compromised account, physical access or a hostile user
  profile.** The plugin writes to the user's own state directory and to the user's
  own profile by design, behind that user's session.
