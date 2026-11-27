# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
