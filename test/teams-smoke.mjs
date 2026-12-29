import assert from "node:assert/strict";
import { TEAMS_ENTRY_ID, readTeamRoles, writeTeamRoutes } from "../lib/teams.js";

// The Agent Teams row belongs to another plugin (@nanmicoder/dsh-agent-teams).
// This suite pins that this plugin only reads it: every fake ctx exposes the
// read surfaces plus write spies, so a setter call that readTeamRoles swallowed
// would still leave a trace here.

const EMPTY = { source: null, profiles: [], roles: [], skipped: [] };

/** A fake ctx with the read-only services the reader may use and write spies. */
function fakeCtx({ settings, configEditor, loader } = {}) {
  const reads = [];
  const writes = [];
  const spy = (name) => () => { writes.push(name); return null; };
  const wrap = (name, service) => {
    if (!service || typeof service !== "object") return service;
    return Object.assign(service, {
      set: spy(name + ".set"),
      write: spy(name + ".write"),
      update: spy(name + ".update"),
    });
  };
  const services = {
    settings: wrap("settings", settings),
    configEditor: wrap("configEditor", configEditor),
    loader: wrap("loader", loader),
  };
  const ctx = {
    get(key) { reads.push(key); return services[key] ?? null; },
    set: spy("ctx.set"),
    write: spy("ctx.write"),
  };
  return { ctx, reads, writes };
}

function assertNoWrites(writes) {
  assert.deepEqual(writes, [], "readTeamRoles never writes a row or a service");
}

// 1. A readable settings row: source, profiles, normalized roles and skips.
{
  const value = {
    profiles: {
      captain: {
        members: [
          { name: "alice", role: "Review Bot" },
          { name: "bob", role: "Planner" },
          { name: "carol", role: "review" },
        ],
      },
      worker: {
        members: [
          { name: "dave", role: "Review Bot" },
          { name: "erin", role: "researcher" },
        ],
      },
    },
  };
  const { ctx, writes } = fakeCtx({ settings: { describe: () => [{ ns: TEAMS_ENTRY_ID, value }] } });
  const found = readTeamRoles(ctx);
  assert.equal(found.source, "settings", "the settings namespace is the source");
  assert.deepEqual(found.profiles.map((profile) => profile.name), ["captain", "worker"], "profiles keep their declared order");
  assert.deepEqual(found.profiles[0].members, [
    { name: "alice", role: "Review Bot" },
    { name: "bob", role: "Planner" },
    { name: "carol", role: "review" },
  ], "members keep their declared names and roles");
  assert.deepEqual(found.roles, [
    { name: "planner", sources: [{ profile: "captain", role: "Planner" }] },
    { name: "researcher", sources: [{ profile: "worker", role: "researcher" }] },
    {
      name: "review-bot",
      sources: [
        { profile: "captain", role: "Review Bot" },
        { profile: "worker", role: "Review Bot" },
      ],
    },
  ], "roles are normalized, deduped, sorted and keep every source");
  assert.deepEqual(found.skipped, [{ profile: "captain", role: "review", reason: "builtin-collision" }], "a built-in name is reported, never imported");
  assertNoWrites(writes);
}

// 2. No agent-teams row: nothing to import, and nothing throws.
{
  const { ctx, writes } = fakeCtx({
    settings: { describe: () => [{ ns: "subagent-model-selection-settings", value: { enabled: true } }] },
  });
  assert.deepEqual(readTeamRoles(ctx), EMPTY, "an absent row degrades to empty lists and a null source");
  assertNoWrites(writes);
}

// 3. A row that cannot be read or whose profiles are malformed never throws.
{
  const thrown = fakeCtx({ settings: { describe: () => { throw new Error("settings unavailable"); } } });
  assert.deepEqual(readTeamRoles(thrown.ctx), EMPTY, "a throwing settings service degrades to empty");
  assertNoWrites(thrown.writes);
}
{
  const foreign = fakeCtx({
    configEditor: { entries: () => [{ options: { id: TEAMS_ENTRY_ID, config: { note: "not the agent-teams value" } } }] },
  });
  assert.deepEqual(readTeamRoles(foreign.ctx), EMPTY, "a row that is not the agent-teams value is unreadable, not guessed");
  assertNoWrites(foreign.writes);
}
{
  const malformed = fakeCtx({
    settings: { describe: () => [{ ns: TEAMS_ENTRY_ID, value: { profiles: { captain: { members: "nope" } } } }] },
  });
  const found = readTeamRoles(malformed.ctx);
  assert.equal(found.source, "settings", "the row is still reported as the source");
  assert.deepEqual(found.profiles, [{ name: "captain", members: [] }], "a profile without a member array reads empty");
  assert.deepEqual(found.roles, [], "no role is invented");
  assert.deepEqual(found.skipped, [], "nothing is skipped when nothing is declared");
  assertNoWrites(malformed.writes);
}
{
  const badProfiles = fakeCtx({
    settings: { describe: () => [{ ns: TEAMS_ENTRY_ID, value: { profiles: 42 } }] },
  });
  assert.deepEqual(readTeamRoles(badProfiles.ctx), { source: "settings", profiles: [], roles: [], skipped: [] }, "a non-object profiles section reads empty");
  assertNoWrites(badProfiles.writes);
}

// 4. The same role declared by two profiles is one role with two sources.
{
  const value = {
    profiles: {
      alpha: { members: [{ role: "Review Bot" }, { role: "review   bot" }, { role: "  " }] },
      beta: { members: [{ role: "Review Bot" }] },
    },
  };
  const { ctx, writes } = fakeCtx({ settings: { describe: () => [{ ns: TEAMS_ENTRY_ID, value }] } });
  const found = readTeamRoles(ctx);
  assert.deepEqual(found.roles, [{
    name: "review-bot",
    sources: [
      { profile: "alpha", role: "Review Bot" },
      { profile: "alpha", role: "review   bot" },
      { profile: "beta", role: "Review Bot" },
    ],
  }], "duplicates collapse into one role that keeps every declaration");
  assert.deepEqual(found.skipped, [{ profile: "alpha", role: "  ", reason: "empty-role" }], "a whitespace role is skipped with its reason");
  assertNoWrites(writes);
}

// 5. The two fallback surfaces are labeled for what they are.
{
  const value = { profiles: { captain: { members: [{ role: "Planner" }] } } };
  const editor = fakeCtx({ configEditor: { entries: () => [{ options: { id: TEAMS_ENTRY_ID, config: value } }] } });
  const viaEditor = readTeamRoles(editor.ctx);
  assert.equal(viaEditor.source, "config", "a config-editor row is labeled config");
  assert.deepEqual(viaEditor.roles.map((role) => role.name), ["planner"]);
  assertNoWrites(editor.writes);

  const loader = fakeCtx({ loader: { entries: () => [{ options: { id: TEAMS_ENTRY_ID, config: value } }] } });
  const viaLoader = readTeamRoles(loader.ctx);
  assert.equal(viaLoader.source, "loader", "a loader-tree row is labeled loader");
  assert.deepEqual(viaLoader.roles.map((role) => role.name), ["planner"]);
  assertNoWrites(loader.writes);

  const generatorLoader = fakeCtx({
    loader: {
      *entries() {
        yield { options: { id: "other", config: {} } };
        yield { options: { id: TEAMS_ENTRY_ID, config: value } };
      },
    },
  });
  const viaGenerator = readTeamRoles(generatorLoader.ctx);
  assert.equal(viaGenerator.source, "loader", "a generator loader row is labeled loader");
  assert.deepEqual(viaGenerator.roles.map((role) => role.name), ["planner"]);
  assertNoWrites(generatorLoader.writes);
}
{
  const settingsValue = { profiles: { captain: { members: [{ role: "Planner" }] } } };
  const otherValue = { profiles: { captain: { members: [{ role: "Review Bot" }] } } };
  const { ctx } = fakeCtx({
    settings: { describe: () => [{ ns: TEAMS_ENTRY_ID, value: settingsValue }] },
    configEditor: { entries: () => [{ options: { id: TEAMS_ENTRY_ID, config: otherValue } }] },
    loader: { entries: () => [{ options: { id: TEAMS_ENTRY_ID, config: otherValue } }] },
  });
  const found = readTeamRoles(ctx);
  assert.equal(found.source, "settings", "settings wins over the editor and the loader");
  assert.deepEqual(found.roles.map((role) => role.name), ["planner"]);
}

// 6. No ctx at all is still an empty answer, not a crash.
assert.deepEqual(readTeamRoles(), EMPTY, "a missing ctx reads empty");
assert.deepEqual(readTeamRoles({}), EMPTY, "a ctx without services reads empty");
assert.deepEqual(readTeamRoles(null), EMPTY, "a null ctx reads empty");

// 7. Surfaces are isolated: a throwing one falls through to the next, and the
// empty answer only belongs to "no surface read a row" (lib/gate.js discipline).
{
  const value = { profiles: { captain: { members: [{ role: "Planner" }] } } };
  const brokenSettings = () => { throw new Error("settings registry unavailable"); };

  const viaEditor = fakeCtx({
    settings: { describe: brokenSettings },
    configEditor: { entries: () => [{ options: { id: TEAMS_ENTRY_ID, config: value } }] },
  });
  const fromEditor = readTeamRoles(viaEditor.ctx);
  assert.equal(fromEditor.source, "config", "a throwing settings surface falls through to the config editor");
  assert.deepEqual(fromEditor.roles.map((role) => role.name), ["planner"], "the editor row still yields the declared roles");
  assertNoWrites(viaEditor.writes);

  const viaLoader = fakeCtx({
    settings: { describe: brokenSettings },
    configEditor: { entries: () => { throw new Error("editor unavailable"); } },
    loader: { entries: () => [{ options: { id: TEAMS_ENTRY_ID, config: value } }] },
  });
  const fromLoader = readTeamRoles(viaLoader.ctx);
  assert.equal(fromLoader.source, "loader", "a throwing settings and editor still leave the loader");
  assert.deepEqual(fromLoader.roles.map((role) => role.name), ["planner"]);
  assertNoWrites(viaLoader.writes);

  const allBroken = fakeCtx({
    settings: { describe: brokenSettings },
    configEditor: { entries: () => { throw new Error("editor unavailable"); } },
    loader: { entries: () => { throw new Error("loader unavailable"); } },
  });
  assert.deepEqual(readTeamRoles(allBroken.ctx), EMPTY, "empty only when every surface fails");
  assertNoWrites(allBroken.writes);

  const noRow = fakeCtx({ settings: { describe: brokenSettings } });
  assert.deepEqual(readTeamRoles(noRow.ctx), EMPTY, "a throwing settings surface with no other row still reads empty");
  assertNoWrites(noRow.writes);
}

// 8. Writing member routes is opt-in, additive and never invents a member.
{
  let captured = null;
  const entry = { options: { id: TEAMS_ENTRY_ID, config: { profiles: { captain: { members: [
    { name: "alice", role: "Review Bot" },
    { name: "bob", role: "Planner", provider: "openai", model: "gpt" },
  ] } } } } };
  const editor = { entries: () => [entry], edit: async (target, update) => { captured = update(structuredClone(target.options.config)); } };
  const { ctx } = fakeCtx({ configEditor: editor });
  const write = await writeTeamRoutes(ctx, "captain", [
    { name: "alice", provider: "opencode-go", model: "kimi-k3", reasoning_effort: "high" },
    { name: "ghost", provider: "opencode-go", model: "x" },
  ]);
  assert.deepEqual(write, { ok: true, written: 1 }, "only declared members are written");
  assert.deepEqual(captured.profiles.captain.members, [
    { name: "alice", role: "Review Bot", provider: "opencode-go", model: "kimi-k3", reasoning_effort: "high" },
    { name: "bob", role: "Planner", provider: "openai", model: "gpt" },
  ], "the route lands on the declared member and the rest is untouched");
}
{
  const { ctx } = fakeCtx({ configEditor: { entries: () => [{ options: { id: TEAMS_ENTRY_ID, config: { profiles: { captain: { members: [] } } } } }], edit: async () => {} } });
  const missing = await writeTeamRoutes(ctx, "captain", []);
  assert.deepEqual([missing.ok, missing.code], [false, "empty"], "nothing to write is reported before the editor is touched");
}
{
  const { ctx } = fakeCtx({});
  const noEntry = await writeTeamRoutes(ctx, "captain", [{ name: "alice", provider: "p", model: "m" }]);
  assert.deepEqual([noEntry.ok, noEntry.code], [false, "no-entry"], "an absent row is reported, not created");
}
{
  const { ctx } = fakeCtx({ configEditor: { entries: () => [{ options: { id: TEAMS_ENTRY_ID, config: { profiles: {} } } }] } });
  const noEditor = await writeTeamRoutes(ctx, "captain", [{ name: "alice", provider: "p", model: "m" }]);
  assert.deepEqual([noEditor.ok, noEditor.code], [false, "no-editor"], "a row without an editor is reported");
}
{
  const { ctx } = fakeCtx({ configEditor: { entries: () => [{ options: { id: TEAMS_ENTRY_ID, config: { profiles: {} } } }], edit: async (target, update) => { update(target.options.config); } } });
  const unknown = await writeTeamRoutes(ctx, "worker", [{ name: "alice", provider: "p", model: "m" }]);
  assert.deepEqual([unknown.ok, unknown.code], [false, "rejected"], "an unknown profile is refused, never created");
}

console.log("teams-smoke: 8 groups ok");
