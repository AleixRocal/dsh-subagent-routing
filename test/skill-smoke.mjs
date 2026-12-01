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
assert.ok(skill.content.includes("| Tipus de tasca | Nivell | Effort | Ruta a passar al subagent |"), "the table has an Effort column");
assert.ok(skill.content.includes("reasoning_effort"), "the body tells the captain to pass the effort");

// The rendering follows the config, which is the whole point of generating it.
const off = createSkillProvider({ getConfig: () => ({ ...config, enabled: false }), rank: 600 });
const offSkill = await off.get(candidate);
assert.ok(offSkill.content.includes("desactivat"), "disabled config changes the skill text");

// Custom levels and roles appear in the generated table only when configured.
const withCustom = createSkillProvider({
  getConfig: () => normalizeConfig({ customLevels: { cheap: "opencode-go/glm-5.3-flash" }, roles: { scout: "cheap" } }),
  rank: 600,
});
const customSkill = await withCustom.get(candidate);
assert.ok(customSkill.content.includes("Nivells personalitzats: cheap = `opencode-go/glm-5.3-flash`"), "custom level rendered");
assert.ok(customSkill.content.includes("Rols: scout → cheap"), "role rendered");

const noCustom = await provider.get(candidate);
assert.ok(!noCustom.content.includes("Nivells personalitzats:"), "no custom-level line when none configured");
assert.ok(!noCustom.content.includes("Rols:"), "no role line when none configured");

// A configured effort lands in its row; an unset level keeps the dash.
const withEffort = createSkillProvider({ getConfig: () => normalizeConfig({ efforts: { premium: "max" } }), rank: 600 });
const effortSkill = await withEffort.get(candidate);
assert.ok(effortSkill.content.includes("| Review de diff o decisió crítica | premium | max |"), "the review row carries its effort");
assert.ok(effortSkill.content.includes("| Explorar repo, cerca, lectura | flash | — |"), "an unset level shows the dash");

console.log("skill-smoke: ok");
