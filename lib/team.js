/**
 * Agent Teams plan compiler.
 *
 * Agent Teams owns orchestration; this module only decides the model route of
 * every member and turns one compact request into the payloads its tools take:
 * a staged create plan (roster plus ordinary-work DAG) and the quality-gate
 * tasks that must be created with their explicit contract. Pure: no services,
 * no filesystem, no clock, so test/team-smoke.mjs pins it without a Harness.
 */
import { KINDS, LEVELS, effortOf, resolvePreset, resolveRole, suggestRoleLevel } from "./config.js";

/** Task kinds Agent Teams accepts only through create_task with a contract. */
export const QUALITY_KINDS = ["requirements", "implementation", "verification", "review", "repair", "integration"];

/** Quality kinds that must also declare the code contract, not only the outcome. */
const CODE_KINDS = new Set(["implementation", "repair"]);

const TASK_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/** Lowercase, hyphen-separated, length-capped: safe as a task or member key. */
function slug(text, fallback) {
  if (typeof text !== "string") return fallback;
  const out = text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/, "");
  return out || fallback;
}

/** One unique member name per plan; a repeated base gets a numeric suffix. */
function uniqueName(base, used) {
  let name = base;
  let n = 2;
  while (used.has(name)) {
    name = base.slice(0, 60) + "-" + n;
    n += 1;
  }
  used.add(name);
  return name;
}

/** The route an Agent Teams profile member already pins, or null. */
function declaredRouteOf(member) {
  const provider = typeof member?.provider === "string" ? member.provider.trim() : "";
  const model = typeof member?.model === "string" ? member.model.trim() : "";
  if (!provider || !model) return null;
  const effort = typeof member?.reasoning_effort === "string" && member.reasoning_effort
    ? member.reasoning_effort
    : null;
  return { provider, model, route: provider + "/" + model, reasoning_effort: effort };
}

/** Resolve a named level (built-in or custom) to its route and effort. */
function routeOfLevel(config, level) {
  const raw = LEVELS.includes(level) ? config?.levels?.[level] : config?.customLevels?.[level];
  if (typeof raw !== "string") return null;
  const slash = raw.indexOf("/");
  if (slash <= 0 || slash === raw.length - 1) return null;
  return {
    level,
    provider: raw.slice(0, slash),
    model: raw.slice(slash + 1),
    route: raw,
    reasoning_effort: effortOf(config, level),
  };
}

/**
 * One member's route with its provenance:
 *   role      a configured role (the roles map)
 *   kind      the task kind the member works as
 *   declared  the route the Agent Teams profile already pins
 *   suggested a keyword suggestion for a role this plugin does not configure
 *   inherited no route; the member runs with the captain's model
 */
export function routeMember(config, spec, declared) {
  const role = typeof spec?.role === "string" ? spec.role.trim() : "";
  const kind = typeof spec?.kind === "string" ? spec.kind : "";
  const base = {
    name: spec?.name,
    role: role || null,
    kind: kind || null,
    tool_policy: typeof spec?.tool_policy === "string" && spec.tool_policy ? spec.tool_policy : null,
    declared: declared ? declared.route : null,
  };
  if (role) {
    const row = resolveRole(config, role);
    if (row) {
      return {
        ...base,
        level: row.level,
        provider: row.provider,
        model: row.model,
        route: row.route,
        reasoning_effort: row.effort ?? null,
        source: "role",
      };
    }
  }
  if (KINDS.includes(kind)) {
    const row = resolvePreset(config, kind);
    if (row) {
      return {
        ...base,
        level: row.level,
        provider: row.provider,
        model: row.model,
        route: row.route,
        reasoning_effort: row.effort ?? null,
        source: "kind",
      };
    }
  }
  if (declared) {
    return {
      ...base,
      level: null,
      provider: declared.provider,
      model: declared.model,
      route: declared.route,
      reasoning_effort: declared.reasoning_effort,
      source: "declared",
    };
  }
  const suggested = routeOfLevel(config, suggestRoleLevel(role || spec?.name || ""));
  if (suggested) {
    return { ...base, ...suggested, source: "suggested" };
  }
  return {
    ...base,
    level: null,
    provider: null,
    model: null,
    route: null,
    reasoning_effort: null,
    source: "inherited",
  };
}

/**
 * Route a list of member specs (from a request or from an Agent Teams profile).
 * Returns the routed members and the warnings that need the captain's attention.
 */
export function routeMembers(config, specs) {
  const used = new Set();
  const warnings = [];
  const members = [];
  for (const spec of Array.isArray(specs) ? specs : []) {
    if (!spec || typeof spec !== "object" || Array.isArray(spec)) continue;
    const declared = declaredRouteOf(spec);
    const declaredName = typeof spec.name === "string" ? spec.name.trim() : "";
    const suggestedName = slug(declaredName || (typeof spec.role === "string" ? spec.role : "") || "member", "member");
    const name = uniqueName(declaredName || suggestedName, used);
    const row = routeMember(config, { ...spec, name }, declared);
    members.push(row);
    if (row.source === "inherited") {
      warnings.push({ code: "no-route", member: name, detail: "cap rol, kind ni ruta declarada; el membre hereta el model del pare" });
    }
    if (declared && row.route && declared.route !== row.route) {
      warnings.push({ code: "declared-overridden", member: name, detail: declared.route + " substituïda per " + row.route });
    }
  }
  return { members, warnings };
}

/** Normalize one requested task into the row both payloads share. */
function taskRow(task, index) {
  const kind = typeof task?.kind === "string" && task.kind ? task.kind : "work";
  const subject = typeof task?.subject === "string" ? task.subject.trim() : "";
  const rawId = typeof task?.id === "string" && task.id.trim() ? task.id.trim() : slug(subject, "task-" + (index + 1));
  const id = TASK_ID_RE.test(rawId) ? rawId : slug(rawId, "task-" + (index + 1));
  const list = (value) => (Array.isArray(value) ? value.filter((item) => typeof item === "string" && item.trim()).map((item) => item.trim()) : []);
  return {
    id,
    kind,
    subject,
    description: typeof task?.description === "string" ? task.description.trim() : "",
    assignee: typeof task?.assignee === "string" && task.assignee.trim() ? task.assignee.trim() : null,
    dependencies: list(task?.dependencies),
    objective: typeof task?.objective === "string" ? task.objective.trim() : "",
    acceptance: list(task?.acceptance),
    verify: list(task?.verify),
    inScope: list(task?.inScope),
    outOfScope: list(task?.outOfScope),
    reviewed: typeof task?.reviewed === "string" && task.reviewed.trim() ? task.reviewed.trim() : null,
    source: typeof task?.source === "string" && task.source.trim() ? task.source.trim() : null,
  };
}

/** Contract fields a quality kind must declare, per Agent Teams rules. */
function missingContract(row) {
  const missing = [];
  if (!row.objective) missing.push("objective");
  if (row.acceptance.length === 0) missing.push("acceptance");
  if (CODE_KINDS.has(row.kind)) {
    if (row.inScope.length === 0) missing.push("inScope");
    if (row.verify.length === 0) missing.push("verify");
  }
  if (row.kind === "review" && !row.reviewed) missing.push("reviewedTaskId");
  if (row.kind === "repair" && !row.source) missing.push("sourceTaskId");
  return missing;
}

/** Whether the dependency graph has a cycle (DFS with colors). */
function hasCycle(rows) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const state = new Map();
  const visit = (id) => {
    const mark = state.get(id);
    if (mark === "done") return false;
    if (mark === "open") return true;
    state.set(id, "open");
    for (const dependency of byId.get(id)?.dependencies || []) {
      if (visit(dependency)) return true;
    }
    state.set(id, "done");
    return false;
  };
  for (const row of rows) if (visit(row.id)) return true;
  return false;
}

function memberPayload(row) {
  const payload = { name: row.name };
  if (row.role) payload.role = row.role;
  if (row.provider && row.model) {
    payload.provider = row.provider;
    payload.model = row.model;
    if (row.reasoning_effort) payload.reasoning_effort = row.reasoning_effort;
  }
  if (row.tool_policy) payload.tool_policy = row.tool_policy;
  return payload;
}

/**
 * Compile one request into the payloads Agent Teams takes.
 *
 * config normalized plugin config
 * request { team, description?, profile?, members?, tasks? }
 * teams   readable Agent Teams profiles (readTeamRoles(ctx))
 * returns { ok, errors, plan }; plan is null when a validation fails.
 */
export function buildTeamPlan(config, request = {}, teams = { profiles: [] }) {
  const errors = [];
  const team = typeof request?.team === "string" ? request.team.trim() : "";
  if (!team) errors.push({ code: "missing-team", detail: "team is required" });

  const requestedMembers = Array.isArray(request?.members) ? request.members.filter((member) => member && typeof member === "object") : [];
  const profileName = typeof request?.profile === "string" ? request.profile.trim() : "";
  let specs = requestedMembers;
  if (specs.length === 0 && profileName) {
    const profile = (Array.isArray(teams?.profiles) ? teams.profiles : []).find((entry) => entry && entry.name === profileName);
    if (!profile) errors.push({ code: "unknown-profile", detail: profileName });
    else specs = Array.isArray(profile.members) ? profile.members : [];
  }
  if (specs.length === 0 && errors.length === 0) {
    errors.push({ code: "missing-members", detail: "provide members or a readable profile with members" });
  }

  const routed = routeMembers(config, specs);
  const memberNames = new Set(routed.members.map((member) => member.name));

  const rows = [];
  const ids = new Set();
  (Array.isArray(request?.tasks) ? request.tasks : []).forEach((task, index) => {
    const row = taskRow(task, index);
    if (row.kind !== "work" && !QUALITY_KINDS.includes(row.kind)) {
      errors.push({ code: "unknown-kind", detail: row.kind });
      return;
    }
    if (!row.subject) {
      errors.push({ code: "missing-subject", detail: row.id });
      return;
    }
    if (ids.has(row.id)) {
      errors.push({ code: "duplicate-task-id", detail: row.id });
      return;
    }
    ids.add(row.id);
    rows.push(row);
  });

  for (const row of rows) {
    if (row.assignee && !memberNames.has(row.assignee)) {
      errors.push({ code: "unknown-assignee", detail: row.assignee + " (task " + row.id + ")" });
    }
    for (const dependency of row.dependencies) {
      if (!ids.has(dependency)) {
        errors.push({ code: "unknown-dependency", detail: dependency + " (task " + row.id + ")" });
      }
    }
    if (row.kind !== "work") {
      const missing = missingContract(row);
      if (missing.length) {
        errors.push({ code: "incomplete-contract", detail: row.kind + " " + row.id + ": " + missing.join(", ") });
      }
    }
  }
  if (errors.length === 0 && hasCycle(rows)) {
    errors.push({ code: "dependency-cycle", detail: "the task graph has a cycle" });
  }

  const workRows = rows.filter((row) => row.kind === "work");
  const workIds = new Set(workRows.map((row) => row.id));
  for (const row of workRows) {
    for (const dependency of row.dependencies) {
      if (!workIds.has(dependency)) {
        errors.push({ code: "work-depends-on-quality", detail: row.id + " -> " + dependency });
      }
    }
  }

  if (errors.length) return { ok: false, errors, plan: null };

  const workPayload = workRows.map((row) => {
    const payload = { id: row.id, subject: row.subject };
    if (row.description) payload.description = row.description;
    if (row.assignee) payload.assignee = row.assignee;
    if (row.dependencies.length) payload.dependencies = row.dependencies;
    return payload;
  });

  const qualityPayload = rows
    .filter((row) => row.kind !== "work")
    .map((row) => {
      const payload = { kind: row.kind, subject: row.subject, objective: row.objective, acceptance: row.acceptance };
      if (row.description) payload.description = row.description;
      if (row.assignee) payload.assignee = row.assignee;
      if (row.dependencies.length) payload.dependsOn = row.dependencies;
      if (row.verify.length) payload.verify = row.verify;
      if (row.inScope.length) payload.inScope = row.inScope;
      if (row.outOfScope.length) payload.outOfScope = row.outOfScope;
      if (row.reviewed) payload.reviewed = row.reviewed;
      if (row.source) payload.source = row.source;
      return payload;
    });

  const description = typeof request?.description === "string" ? request.description.trim() : "";
  const plan = {
    team,
    approval: "required",
    create: {
      name: team,
      ...(description ? { description } : {}),
      approval: "required",
      plan: {
        members: routed.members.map(memberPayload),
        tasks: workPayload,
      },
    },
    qualityTasks: qualityPayload,
    routing: {
      profile: profileName || null,
      members: routed.members.map((member) => ({
        name: member.name,
        role: member.role,
        kind: member.kind,
        level: member.level,
        route: member.route,
        reasoning_effort: member.reasoning_effort,
        source: member.source,
        tool_policy: member.tool_policy,
      })),
      warnings: routed.warnings,
    },
    notes: [
      "Crea l'equip amb agent_teams_create({ approval: \"required\", plan }) i no l'aproves tu: el pla s'atura fins que l'usuari l'aprova.",
      "Després de create, cada id local del pla és el seed_id de la tasca creada: fes-lo servir com a task_id per a dependencies, reviewedTaskId i sourceTaskId dels qualityTasks.",
      "Les rutes surten de la configuració d'aquest perfil; no proven que la sessió les autoritzi. Comprova-les amb list_subagent_models abans de delegar.",
    ],
  };
  return { ok: true, errors: [], plan };
}
