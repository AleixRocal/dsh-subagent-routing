import assert from "node:assert/strict";
import { createSkillProvider, SKILL_NAME } from "../lib/skill.js";
import { normalizeConfig } from "../lib/config.js";

const config = normalizeConfig({ levels: { premium: "opencode-go/kimi-k3" } });
const provider = createSkillProvider({ getConfig: () => config, rank: 600 });

const [candidate] = await provider.list();
assert.equal(candidate.name, SKILL_NAME, "skill name");
assert.equal(candidate.invocation.userInvocable, true, "user invocable");
assert.equal(candidate.invocation.modelInvocable, true, "model invocable");
assert.equal(candidate.resourceBase.kind, "directory", "resources resolve next to the body");

const skill = await provider.get(candidate);
assert.equal(skill.name, SKILL_NAME);
assert.ok(skill.content.includes("# dsh-subagent-driven"), "body is the shipped Markdown");
assert.ok(!skill.content.includes("<!-- ROUTING_TABLE -->"), "placeholder is substituted");
assert.ok(skill.content.includes("| Tipus de tasca |"), "table rendered");
assert.ok(skill.content.includes("opencode-go/deepseek-v4.1-flash"), "level routes rendered");
assert.ok(skill.content.includes("opencode-go/kimi-k3"), "premium route rendered");

// The rendering follows the config, which is the whole point of generating it.
const off = createSkillProvider({ getConfig: () => ({ ...config, enabled: false }), rank: 600 });
const offSkill = await off.get(candidate);
assert.ok(offSkill.content.includes("desactivat"), "disabled config changes the skill text");

console.log("skill-smoke: ok");
