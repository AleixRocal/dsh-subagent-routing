import assert from "node:assert/strict";
import { normalizeConfig } from "../lib/config.js";
import { QUALITY_KINDS, buildTeamPlan, routeMembers } from "../lib/team.js";

// The plan compiler decides routes and validates Agent Teams contracts without
// touching a Harness, a team directory or another plugin's row. Every assertion
// is a literal expected value, so a plan that silently loses a route or accepts
// a contract-less quality gate fails here.

const config = normalizeConfig({
  roles: { planner: "strong", reviewer: "premium", "reviewer-bot": "premium", explorer: "flash" },
  efforts: { premium: "max" },
});

const profile = {
  profiles: [
    {
      name: "review-team",
      members: [
        { name: "alice", role: "reviewer" },
        { name: "bob", role: "planner" },
        { name: "carol", role: "unknown-role" },
      ],
    },
  ],
};

// 1. Roles resolve to their level, route and effort; an unknown role falls back
//    to the keyword suggestion and says so.
{
  const routed = routeMembers(config, profile.profiles[0].members);
  assert.deepEqual(routed.members.map((member) => [member.name, member.level, member.route, member.source]), [
    ["alice", "premium", "opencode-go/kimi-k3", "role"],
    ["bob", "strong", "opencode-go/deepseek-v4-pro", "role"],
    ["carol", "strong", "opencode-go/deepseek-v4-pro", "suggested"],
  ], "role first, then the keyword suggestion");
  assert.equal(routed.members[0].reasoning_effort, "max", "the premium effort travels with the member");
  assert.deepEqual(routed.warnings, [], "a resolvable roster warns about nothing");
}

// 2. A declared route is a fallback, not an override: a configured role wins and
//    the disagreement is reported.
{
  const routed = routeMembers(config, [{ name: "dave", role: "explorer", provider: "opencode-go", model: "kimi-k3" }]);
  assert.equal(routed.members[0].source, "role", "the configured role decides");
  assert.equal(routed.members[0].route, "opencode-go/deepseek-v4.1-flash");
  assert.deepEqual(routed.warnings, [
    { code: "declared-overridden", member: "dave", detail: "opencode-go/kimi-k3 substituïda per opencode-go/deepseek-v4.1-flash" },
  ], "drift is surfaced instead of applied silently");
}
{
  const routed = routeMembers(config, [{ name: "erin", provider: "opencode-go", model: "deepseek-v4.1-flash", reasoning_effort: "low" }]);
  assert.deepEqual(
    [routed.members[0].source, routed.members[0].route, routed.members[0].reasoning_effort],
    ["declared", "opencode-go/deepseek-v4.1-flash", "low"],
    "with no configured role the declared route and effort stand",
  );
}

// 3. Members route by kind when they carry one.
{
  const routed = routeMembers(config, [{ name: "frank", kind: "debug" }]);
  assert.deepEqual([routed.members[0].level, routed.members[0].source], ["strong", "kind"]);
}

// 4. The compiled plan splits work from quality gates and keeps local ids.
const request = {
  team: "routing-ship",
  description: "Ship the plan compiler",
  profile: "review-team",
  tasks: [
    { subject: "Read the current plugin" },
    { id: "impl", subject: "Implement the compiler", assignee: "alice", kind: "implementation", objective: "compiler lands", acceptance: ["tests pass"], verify: ["npm test"], inScope: ["lib/team.js"], dependencies: ["read-the-current-plugin"] },
    { id: "review", subject: "Review the compiler", assignee: "alice", kind: "review", objective: "review the diff", acceptance: ["verdict recorded"], reviewed: "impl", dependencies: ["impl"] },
  ],
};
const built = buildTeamPlan(config, request, profile);
assert.equal(built.ok, true, built.errors.map((error) => error.code + ":" + error.detail).join(", "));
const plan = built.plan;
assert.equal(plan.approval, "required", "a compiled plan is always staged");
assert.equal(plan.create.approval, "required");
assert.deepEqual(plan.create.plan.members.map((member) => member.name), ["alice", "bob", "carol"], "the roster comes from the profile");
assert.deepEqual(plan.create.plan.members[0], { name: "alice", role: "reviewer", provider: "opencode-go", model: "kimi-k3", reasoning_effort: "max" }, "the member payload carries its route");
assert.deepEqual(plan.create.plan.tasks, [{ id: "read-the-current-plugin", subject: "Read the current plugin" }], "create carries only ordinary work");
assert.deepEqual(plan.qualityTasks.map((task) => task.kind), ["implementation", "review"], "quality gates wait for create_task");
assert.deepEqual(plan.qualityTasks[1].dependsOn, ["impl"], "quality dependencies stay as local ids");
assert.equal(plan.qualityTasks[1].reviewed, "impl", "the review names the implementation by local id");
assert.equal(plan.routing.profile, "review-team");
assert.equal(plan.routing.members[0].route, "opencode-go/kimi-k3");
assert.equal(plan.notes.length, 3, "the plan tells the captain how to wire ids");

// 5. Contracts are enforced per kind, before anything reaches Agent Teams.
const variants = [
  [{ subject: "x", id: "impl", kind: "implementation", objective: "o", acceptance: ["a"] }, "incomplete-contract"],
  [{ subject: "x", id: "req", kind: "requirements", objective: "o" }, "incomplete-contract"],
  [{ subject: "x", id: "rev", kind: "review", objective: "o", acceptance: ["a"] }, "incomplete-contract"],
  [{ subject: "x", id: "req2", kind: "requirements" }, "incomplete-contract"],
  [{ subject: "x", id: "rep", kind: "repair", objective: "o", acceptance: ["a"], inScope: ["lib"], verify: ["npm test"] }, "incomplete-contract"],
];
for (const [task, code] of variants) {
  const out = buildTeamPlan(config, { team: "t", members: [{ name: "m" }], tasks: [task] });
  assert.equal(out.ok, false, "a contract-less gate is refused");
  assert.ok(out.errors.some((error) => error.code === code), "the error names the contract gap: " + code);
}

// 6. Structural errors are refused with their own code.
const structural = [
  [{ team: "t", members: [{ name: "m" }], tasks: [{ subject: "x" }, { subject: "x" }] }, "duplicate-task-id"],
  [{ team: "t", members: [{ name: "m" }], tasks: [{ id: "a", subject: "x", assignee: "ghost" }] }, "unknown-assignee"],
  [{ team: "t", members: [{ name: "m" }], tasks: [{ id: "a", subject: "x", dependencies: ["ghost"] }] }, "unknown-dependency"],
  [{ team: "t", members: [{ name: "m" }], tasks: [{ id: "a", subject: "x", dependencies: ["b"] }, { id: "b", subject: "y", dependencies: ["a"] }] }, "dependency-cycle"],
  [{ team: "t", members: [{ name: "m" }], tasks: [{ id: "a", subject: "x", kind: "nope" }] }, "unknown-kind"],
  [{ team: "t", members: [{ name: "m" }], tasks: [{ id: "a", subject: "x", dependencies: ["q"] }, { id: "q", subject: "z", kind: "requirements", objective: "o", acceptance: ["a"] }] }, "work-depends-on-quality"],
  [{ team: "", members: [{ name: "m" }] }, "missing-team"],
  [{ team: "t" }, "missing-members"],
  [{ team: "t", profile: "absent" }, "unknown-profile"],
];
for (const [bad, code] of structural) {
  const out = buildTeamPlan(config, bad, profile);
  assert.equal(out.ok, false, "an invalid plan is refused: " + code);
  assert.ok(out.errors.some((error) => error.code === code), "the error code is " + code + ", got " + JSON.stringify(out.errors));
}

// 7. QUALITY_KINDS stays exactly what the tool schema advertises.
assert.deepEqual(QUALITY_KINDS, ["requirements", "implementation", "verification", "review", "repair", "integration"]);

// 8. The host half wires the compiler: one provider lists both skills, the plan
//    tool answers from the same config, and /teams exposes the routed rosters.
{
  const { mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  process.env.DSH_SUBAGENT_ROUTING_STATE = mkdtempSync(join(tmpdir(), "dsh-routing-"));
  const { apply, ROUTES } = await import("../lib/index.js");

  const teamValue = { profiles: { ship: { members: [{ name: "alice", role: "reviewer" }] } } };
  const registeredTools = [];
  const routes = new Map();
  let skillProvider = null;
  const ctx = {
    get: (key) => (key === "settings" ? { describe: () => [{ ns: "agent-teams", value: teamValue }] } : null),
    effect: (fn) => fn(),
    skills: { registerProvider: (factory) => { skillProvider = factory(); } },
    commands: { register: () => {} },
    webServer: { register: ({ path, handler }) => { routes.set(path, handler); } },
    inject: (_services, callback) => callback({ tools: { register: (tool) => registeredTools.push(tool) } }),
  };
  apply(ctx, { potetoMode: true, roles: { reviewer: "premium" }, efforts: { premium: "max" } });

  assert.deepEqual((await skillProvider.list()).map((entry) => entry.name), ["dsh-subagent-driven", "dsh-poteto-mode"], "potetoMode adds the second skill");
  const poteto = await skillProvider.get({ name: "dsh-poteto-mode" });
  assert.ok(poteto.content.includes("| Tipus de tasca |"), "the poteto skill carries the live table");
  assert.ok(!poteto.content.includes("<!-- ROUTING_TABLE -->"), "the placeholder is substituted");
  let offProvider = null;
  apply({ ...ctx, skills: { registerProvider: (factory) => { offProvider = factory(); } }, webServer: { register: () => {} } }, { potetoMode: false });
  assert.deepEqual((await offProvider.list()).map((entry) => entry.name), ["dsh-subagent-driven"], "potetoMode off lists one skill");

  const planTool = registeredTools.find((tool) => tool.name === "subagent_team_plan");
  assert.ok(planTool, "the plan tool is registered");
  const answer = await planTool.execute({ team: "ship", profile: "ship", tasks: [{ subject: "read the plugin", assignee: "alice" }] });
  assert.equal(answer.ok, true);
  assert.deepEqual(answer.plan.create.plan.members, [
    { name: "alice", role: "reviewer", provider: "opencode-go", model: "kimi-k3", reasoning_effort: "max" },
  ], "the tool returns the routed roster");
  assert.deepEqual(answer.plan.create.plan.tasks, [{ id: "read-the-plugin", subject: "read the plugin", assignee: "alice" }], "work keeps its local id");
  assert.deepEqual(answer.plan.qualityTasks, [], "no quality gate was requested");
  await assert.rejects(
    () => planTool.execute({ team: "ship", members: [{ name: "m" }], tasks: [{ subject: "x", kind: "review" }] }),
    /incomplete-contract/,
    "an invalid plan throws with its code",
  );

  const teams = routes.get(ROUTES.teams);
  assert.equal(typeof teams, "function", "the teams route is registered");
  let payload = null;
  teams({ method: "GET" }, { writeHead: () => {}, end: (text) => { payload = JSON.parse(text); } });
  assert.equal(payload.plans[0].profile, "ship");
  assert.deepEqual(payload.plans[0].members, [
    { name: "alice", role: "reviewer", level: "premium", route: "opencode-go/kimi-k3", reasoning_effort: "max", source: "role" },
  ], "the route exposes the routed plan");
}

console.log("team-smoke: 8 groups ok");
