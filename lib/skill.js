/**
 * The shipped skills, served as a provider instead of directories under
 * ~/.agents/skills so they travel and upgrade with the plugin. The routing table
 * inside each body is generated from the live configuration, so a change made in
 * the settings page or with the command reaches the model on the next skill load
 * without editing Markdown.
 *
 * One provider can list more than one skill: dsh-subagent-driven is always
 * offered, and dsh-poteto-mode joins it while potetoMode is on.
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { buildSkillTable } from "./config.js";

export const SKILL_NAME = "dsh-subagent-driven";
export const POTETO_SKILL_NAME = "dsh-poteto-mode";
export const PROVIDER_NAME = "subagent-routing";

const ROUTING_DIR = new URL("../skills/dsh-subagent-driven/", import.meta.url);
const POTETO_DIR = new URL("../skills/dsh-poteto-mode/", import.meta.url);
const ROUTING_BODY_URL = new URL("SKILL.md", ROUTING_DIR);
const POTETO_BODY_URL = new URL("SKILL.md", POTETO_DIR);

const PLACEHOLDER = "<!-- ROUTING_TABLE -->";

const ROUTING_DESCRIPTION =
  "Route work to the right model tier: DeepSeek V4.1 Flash for exploration, mechanical edits and tests; DeepSeek V4 Pro for planning, refactors and subtle bugs; Kimi K3 for review and high-impact decisions. Use when choosing a model, delegating to a subagent, creating AgentTeams members, or setting up a plan-strong / implement-cheap / review-strong pipeline.";

const POTETO_DESCRIPTION =
  "Poteto mode with subagent routing: pick the playbook, plan on the strong tier, implement on flash in verifiable units, verify on the real artifact, review on premium, and run Agent Teams as a staged DAG with a route per member. Use when the user says poteto mode, asks for an autonomous or multi-phase run, or when a task must be classified before delegation.";

function candidate({ url, dir, name, description, rank }) {
  return {
    name,
    description,
    invocation: { modelInvocable: true, userInvocable: true },
    provider: PROVIDER_NAME,
    source: "bundled",
    resourceBase: { kind: "directory", path: fileURLToPath(dir) },
    rank,
    locator: url,
  };
}

/** One provider that serves the routing skill, plus poteto mode when it is on. */
export function createSkillProvider({ getConfig, rank }) {
  const routing = candidate({ url: ROUTING_BODY_URL, dir: ROUTING_DIR, name: SKILL_NAME, description: ROUTING_DESCRIPTION, rank });
  const poteto = candidate({ url: POTETO_BODY_URL, dir: POTETO_DIR, name: POTETO_SKILL_NAME, description: POTETO_DESCRIPTION, rank });
  return {
    name: PROVIDER_NAME,
    list: () => Promise.resolve(getConfig().potetoMode ? [routing, poteto] : [routing]),
    async get(entry) {
      const chosen = entry?.name === POTETO_SKILL_NAME ? poteto : routing;
      const body = await readFile(chosen.locator, "utf8");
      const table = buildSkillTable(getConfig());
      const content = body.includes(PLACEHOLDER) ? body.replace(PLACEHOLDER, table) : body + "\n\n" + table + "\n";
      return {
        name: chosen.name,
        description: chosen.description,
        invocation: chosen.invocation,
        provider: PROVIDER_NAME,
        source: chosen.source,
        resourceBase: chosen.resourceBase,
        content,
      };
    },
  };
}
