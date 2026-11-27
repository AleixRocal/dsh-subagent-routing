/**
 * The `dsh-subagent-driven` skill, served as a provider instead of a directory
 * under ~/.agents/skills so it ships and upgrades with the plugin. The routing
 * table inside the body is generated from the live configuration, so a change
 * made in the settings page or with `/dsh-subagent-routing set` reaches the
 * model on the next skill load without editing Markdown.
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { buildSkillTable } from "./config.js";

export const SKILL_NAME = "dsh-subagent-driven";
export const PROVIDER_NAME = "subagent-routing";
export const SKILL_DIR = new URL("../skills/dsh-subagent-driven/", import.meta.url);
export const SKILL_BODY_URL = new URL("SKILL.md", SKILL_DIR);

const PLACEHOLDER = "<!-- ROUTING_TABLE -->";

const DESCRIPTION =
  "Route work to the right model tier: DeepSeek V4.1 Flash for exploration, mechanical edits and tests; DeepSeek V4 Pro for planning, refactors and subtle bugs; Kimi K3 for review and high-impact decisions. Use when choosing a model, delegating to a subagent, creating AgentTeams members, or setting up a plan-strong / implement-cheap / review-strong pipeline.";

/** One provider that always serves exactly this skill, rendered from `getConfig`. */
export function createSkillProvider({ getConfig, rank }) {
  const resourceBase = { kind: "directory", path: fileURLToPath(SKILL_DIR) };
  const candidate = {
    name: SKILL_NAME,
    description: DESCRIPTION,
    invocation: { modelInvocable: true, userInvocable: true },
    provider: PROVIDER_NAME,
    source: "bundled",
    resourceBase,
    rank,
    locator: SKILL_BODY_URL,
  };
  return {
    name: PROVIDER_NAME,
    list: () => Promise.resolve([candidate]),
    async get() {
      const body = await readFile(SKILL_BODY_URL, "utf8");
      const table = buildSkillTable(getConfig());
      const content = body.includes(PLACEHOLDER) ? body.replace(PLACEHOLDER, table) : `${body}\n\n${table}\n`;
      return {
        name: SKILL_NAME,
        description: DESCRIPTION,
        invocation: candidate.invocation,
        provider: PROVIDER_NAME,
        source: candidate.source,
        resourceBase,
        content,
      };
    },
  };
}
