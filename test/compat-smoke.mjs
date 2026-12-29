import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Regression coverage for DSH 0.3.0-rc.4 and 0.4.0-rc.1: defineTool
// ValueSchemaSpec maps, a raw schema in the enforced subset, the client
// manifest without the removed settings-plugins package, and engines.dsh.
// The gate service's 0.4 allowedRoutes() shape is covered in gate-smoke.

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

// --- manifest ---------------------------------------------------------------

assert.equal(manifest.dsh.manifestVersion, 1);
assert.equal(manifest.dsh.bundle.patch, "./cordis.patch.yml");
assert.equal(manifest.dsh.client.platform, "web", "the client stays a web client");
assert.equal(manifest.dsh.client.immediately, true, "the client still loads immediately");
assert.equal(Object.hasOwn(manifest.dsh.client, "inject"), false, "no retired client package is injected");
assert.equal(manifest.engines.dsh, "^0.3.0-rc.4 || ^0.4.0-rc.1", "the manifest accepts the verified DSH 0.3 and 0.4 lines");
assert.equal(manifest.dependencies, undefined, "the repair adds no runtime dependency");
const removedClientPackage = "@deepseek-ai/dsh-client-ui-" + "settings-plugins";
assert.ok(!JSON.stringify(manifest).includes(removedClientPackage), "the absent settings-plugins package is not named by the manifest");
const clientSource = readFileSync(join(root, "lib", "client.js"), "utf8");
assert.ok(!clientSource.includes("settings.plugin.item"), "the retired settings.plugin.item slot is not targeted");

// --- tool authoring specs (defineTool options) -------------------------------

process.env.DSH_SUBAGENT_ROUTING_STATE = mkdtempSync(join(tmpdir(), "dsh-routing-compat-"));
const {
  apply,
  toolDefinition,
  teamPlanToolDefinition,
} = await import("../lib/index.js");

const declared = {
  customLevels: { fast: "custom/org/model" },
  roles: { scout: "fast", reviewer: "premium" },
  efforts: { flash: "low", fast: "high", premium: "max" },
};
const config = { ...declared };
const routeSpec = toolDefinition(() => config);
const teamSpec = teamPlanToolDefinition(() => config, () => ({ source: null, profiles: [], roles: [], skipped: [] }));

for (const [label, spec] of [["route", routeSpec], ["team plan", teamSpec]]) {
  const parameters = spec.parameters;
  assert.equal(typeof parameters, "object", `${label}: parameters are a property map`);
  assert.equal(Object.hasOwn(parameters, "type"), false, `${label}: parameters are not the old JSON Schema root`);
  assert.equal(Object.hasOwn(parameters, "properties"), false, `${label}: parameters have no nested properties wrapper`);
  assert.equal(Object.hasOwn(parameters, "additionalProperties"), false, `${label}: openness is the implicit root's job`);
  assert.equal(typeof parameters.team, label === "team plan" ? "object" : "undefined");
}
assert.deepEqual(routeSpec.parameters.kind.enum, [
  "explore", "implement", "test", "refactor", "debug", "plan", "review", "migrate",
], "kind keeps the eight task kinds");
assert.equal(routeSpec.parameters.kind.required, undefined, "kind stays optional so role can be used alone");
assert.equal(routeSpec.parameters.role.required, undefined, "role stays optional so kind can be used alone");
assert.equal(routeSpec.output.schema.type, "object");
assert.equal(routeSpec.output.schema.additionalProperties, false);
assert.equal(routeSpec.output.schema.properties.level.required, true, "required output fields use ValueSchemaSpec required:true");
assert.equal(Object.hasOwn(routeSpec.output.schema, "required"), false, "output schema is not the old required array");
assert.deepEqual(routeSpec.output.schema.properties.reasoning_effort.oneOf, [{ type: "string" }, { type: "null" }], "nullable effort uses oneOf, not a type array");
assert.equal(routeSpec.output.schema.properties.permitted.enum.includes("unknown"), true);

assert.equal(teamSpec.parameters.team.required, true);
assert.equal(teamSpec.parameters.team.type, "string");
assert.deepEqual(teamSpec.parameters.members.items.properties.name, { type: "string", required: true });
assert.equal(teamSpec.parameters.members.items.additionalProperties, false);
assert.deepEqual(teamSpec.parameters.tasks.items.properties.subject, { type: "string", required: true });
assert.deepEqual(teamSpec.parameters.tasks.items.properties.acceptance.items, { type: "string" });
assert.equal(teamSpec.parameters.tasks.items.properties.kind.enum[0], "work");
assert.equal(teamSpec.output.schema.properties.ok.required, true);
assert.equal(teamSpec.output.schema.properties.plan.required, true);
assert.equal(teamSpec.output.schema.properties.plan.additionalProperties, true);

// --- raw ToolDefinition shape accepted by the 0.3 and 0.4 registries --------

function assertRawSchema(node, path) {
  assert.ok(node && typeof node === "object" && !Array.isArray(node), `${path}: schema node is an object`);
  const allowed = new Set([
    "type", "oneOf", "properties", "required", "additionalProperties", "items", "enum", "const",
    "description", "title", "default", "examples",
  ]);
  for (const key of Object.keys(node)) assert.ok(allowed.has(key), `${path}.${key}: supported raw keyword`);
  if (Object.hasOwn(node, "required")) {
    assert.ok(Array.isArray(node.required), `${path}.required: raw schema uses a string array, never required:true`);
    for (const key of node.required) {
      assert.ok(Object.hasOwn(node.properties || {}, key), `${path}.required: "${key}" is declared`);
    }
  }
  if (Object.hasOwn(node, "type")) {
    assert.equal(typeof node.type, "string", `${path}.type: one scalar type string, never a type array`);
    assert.ok(["object", "array", "string", "number", "integer", "boolean", "null"].includes(node.type), `${path}.type: supported subset`);
  } else {
    assert.ok(Array.isArray(node.oneOf) && node.oneOf.length >= 2, `${path}: type or oneOf`);
  }
  if (Array.isArray(node.oneOf)) {
    for (const forbidden of ["properties", "required", "additionalProperties", "items", "enum", "const"]) {
      assert.equal(Object.hasOwn(node, forbidden), false, `${path}.${forbidden}: not beside oneOf`);
    }
    node.oneOf.forEach((branch, index) => assertRawSchema(branch, `${path}.oneOf[${index}]`));
  }
  if (node.properties) {
    for (const [key, child] of Object.entries(node.properties)) assertRawSchema(child, `${path}.properties.${key}`);
  }
  if (node.items) assertRawSchema(node.items, `${path}.items`);
}

const teamValue = { profiles: { ship: { members: [{ name: "alice", role: "reviewer" }] } } };
const registeredTools = [];
const ctx = {
  get: (key) => (key === "settings" ? { describe: () => [{ ns: "agent-teams", value: teamValue }] } : null),
  effect: (fn) => fn(),
  skills: { registerProvider: () => {} },
  commands: { register: () => {} },
  webServer: { register: () => {} },
  inject: (_keys, callback) => callback({ tools: { register: (tool) => registeredTools.push(tool) } }),
};
apply(ctx, declared);
assert.deepEqual(registeredTools.map((tool) => tool.name), ["subagent_route", "subagent_team_plan"]);
const route = registeredTools[0];
const planTool = registeredTools[1];
assertRawSchema(route.parameters, "subagent_route.parameters");
assertRawSchema(route.output.schema, "subagent_route.output.schema");
assertRawSchema(planTool.parameters, "subagent_team_plan.parameters");
assertRawSchema(planTool.output.schema, "subagent_team_plan.output.schema");
assert.equal(Object.hasOwn(route.parameters, "additionalProperties"), false, "route parameters compile to the implicit open root");
assert.deepEqual(route.parameters.required, undefined, "neither kind nor role is required at the schema level");
assert.equal(route.parameters.properties.kind.enum.length, 8);
assert.deepEqual(planTool.parameters.required, ["team"]);
assert.deepEqual(planTool.parameters.properties.members.items.required, ["name"]);
assert.deepEqual(planTool.parameters.properties.tasks.items.required, ["subject"]);
const effort = route.output.schema.properties.reasoning_effort;
assert.equal(effort.type, undefined);
assert.deepEqual(effort.oneOf.map((branch) => branch.type), ["string", "null"]);

// --- registered tools still resolve and validate the same way ----------------

const kindRoute = await route.execute({ kind: "explore" });
assert.equal(kindRoute.kind, "explore");
assert.equal(kindRoute.level, "flash");
assert.equal(kindRoute.route, "opencode-go/deepseek-v4.1-flash");
assert.equal(kindRoute.reasoning_effort, "low");
assert.equal(kindRoute.permitted, "unknown");
const roleRoute = await route.execute({ role: "scout" });
assert.deepEqual(roleRoute, {
  role: "scout", level: "fast", provider: "custom", model: "org/model", route: "custom/org/model",
  reasoning_effort: "high", permitted: "unknown",
});
assert.equal((await route.execute({ role: "reviewer" })).reasoning_effort, "max");
assert.deepEqual(route.output.render({}, kindRoute), [{ type: "text", text: JSON.stringify(kindRoute) }]);
for (const args of [{}, { role: "missing" }, { role: "scout", kind: "test" }, { kind: "invalid" }]) {
  await assert.rejects(() => route.execute(args), Error);
}

const answer = await planTool.execute({
  team: "ship", profile: "ship", tasks: [{ subject: "read the plugin", assignee: "alice" }],
});
assert.equal(answer.ok, true);
assert.deepEqual(answer.plan.create.plan.members, [{
  name: "alice", role: "reviewer", provider: "opencode-go", model: "kimi-k3", reasoning_effort: "max",
}]);
assert.equal(answer.plan.approval, "required", "the plan is never approved by the compiler");
assert.deepEqual(planTool.output.render({}, answer), [{ type: "text", text: JSON.stringify(answer.plan) }]);
await assert.rejects(
  () => planTool.execute({ team: "ship", members: [{ name: "m" }], tasks: [{ subject: "x", kind: "review" }] }),
  /incomplete-contract/,
);
await assert.rejects(() => planTool.execute({}), Error, "missing team is rejected before the body runs");

console.log("compat-smoke: DSH 0.3.0-rc.4/0.4.0-rc.1 tool, manifest and slot contracts ok");
