/**
 * Web client of dsh-subagent-routing.
 *
 * One page, registered into the two slots the Plugins section dispatches
 * (`plugins.row.config` for the plugin card, `plugins.bundle.config` for the
 * bundle page), so the same form appears wherever the user looks for it.
 *
 * The page never writes to plugin rows or YAML: it posts a patch to the Host,
 * which owns `~/.local/state/dsh-subagent-routing/settings.json`, and re-reads
 * what actually landed. The subagent gate is shown read-only unless the row
 * config enables `manageGate`, and even then the Host writes it through the
 * config editor — the page only asks.
 */
window.__ModuleLoader__.load({
  id: "dsh-subagent-routing",
  factory(require) {
    const React = require("react");
    const h = React.createElement;
    const { useCallback, useEffect, useState } = React;

    const CONFIG_URL = "/api/subagent-routing/config";
    const CATALOG_URL = "/api/subagent-routing/catalog";
    const STYLE_ID = "subagent-routing-style";
    const ROW_KEY = "dsh-subagent-routing#dsh-subagent-routing";
    const BUNDLE_KEY = "dsh-subagent-routing";
    const LEVELS = ["flash", "strong", "premium"];
    const KINDS = ["explore", "implement", "test", "refactor", "debug", "plan", "review", "migrate"];
    const ROUTE_RE = /^[^\s/]+\/[^\s/]+$/;

    /** Where the Host read the gate from, shown next to the value. */
    const GATE_SOURCE = {
      settings: "valor desat a settings",
      service: "valor viu del servei",
      row: "valor declarat a la fila",
      loader: "llegit de l'arbre del loader",
    };

    let t = (s) => s;

    const EN = {
      "Routing de subagents": "Subagent routing",
      "Rutes per nivell": "Routes per level",
      "Nivell": "Level",
      "Ruta": "Route",
      "Presets per tipus de tasca": "Presets per task kind",
      "Tasca": "Task",
      "Flash": "Flash",
      "Strong": "Strong",
      "Premium": "Premium",
      "explorar": "explore",
      "implementar": "implement",
      "tests": "tests",
      "refactor": "refactor",
      "debug": "debug",
      "planificar": "plan",
      "revisar": "review",
      "migrar": "migrate",
      "Opcions": "Options",
      "Serveix la taula a la skill, la comanda i l'eina": "Serve the table to the skill, the command and the tool",
      "Genera la taula dins de la skill": "Generate the table inside the skill",
      "Permet escriure el gate de models": "Allow writing the model gate",
      "Desa": "Save",
      "Desant…": "Saving…",
      "Descartar els meus canvis": "Discard my changes",
      "Aplica al gate": "Apply to the gate",
      "Actualitza el catàleg": "Refresh catalog",
      "Llegeixo…": "Loading…",
      "No s'ha pogut llegir la configuració": "Could not read the configuration",
      "No s'ha pogut desar": "Could not save",
      "Desat.": "Saved.",
      "Descartat.": "Discarded.",
      "Gate de subagents": "Subagent gate",
      "no llegible en aquest perfil": "not readable in this profile",
      "desactivat (només la ruta del pare)": "disabled (parent route only)",
      "activat": "enabled",
      "Rutes que permet aquesta sessió": "Routes this session allows",
      "cap ruta permesa": "no allowed route",
      "valor declarat a la fila": "declared row value",
      "El gate només canvia per a sessions noves: obre'n una perquè la política nova s'apliqui.": "The gate only changes for new sessions: open one for the new policy to apply.",
      "El catàleg diu": "The catalog says",
      "existeix": "exists",
      "el proveïdor no declara cap model": "the provider declares no model",
      "el model no existeix al proveïdor": "the model does not exist in the provider",
      "Verificació": "Verification",
      "La ruta ha de ser provider/model, sense espais.": "A route must be provider/model, without spaces.",
      "Activa «Permet escriure el gate de models» per aplicar-lo des d'aquí.": "Turn on `Allow writing the model gate` to apply it from here.",
      "Gate actualitzat.": "Gate updated.",
      "El gate no s'ha pogut escriure": "The gate could not be written",
      "Llest.": "Ready.",
      "Aquest perfil no exposa cap catàleg de models; escriu les rutes a mà.": "This profile exposes no model catalog; type the routes by hand.",
      "valor desat a settings": "value stored in settings",
      "valor viu del servei": "live service value",
      "llegit de l'arbre del loader": "read from the loader tree",
      settings: "settings",
      fila: "row",
      servei: "service",
    };

    function ensureStyle() {
      if (typeof document === "undefined") return;
      if (document.getElementById(STYLE_ID)) return;
      const el = document.createElement("style");
      el.id = STYLE_ID;
      el.textContent = `
        .sr-page{display:flex;flex-direction:column;gap:16px;font-size:12px;color:inherit;padding:2px 0}
        .sr-head{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
        .sr-title{font-size:13px;font-weight:600;letter-spacing:.01em;margin:0}
        .sr-hint{font-size:12px;line-height:1.45;opacity:.72;margin:0}
        .sr-block{display:flex;flex-direction:column;gap:8px}
        .sr-blockhead{display:flex;align-items:center;justify-content:space-between;gap:8px}
        .sr-legend{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;opacity:.6}
        .sr-row{display:flex;align-items:center;gap:10px;justify-content:space-between}
        .sr-row>span{min-width:76px}
        .sr-input,.sr-select{font:inherit;font-size:12px;padding:5px 8px;border-radius:6px;
          border:1px solid rgba(128,128,128,.36);border-color:color-mix(in srgb,currentColor 50%,transparent);
          background:rgba(128,128,128,.08);color:inherit;flex:1;min-width:0}
        .sr-input:focus-visible,.sr-select:focus-visible{outline:2px solid currentColor;outline-offset:2px}
        .sr-table{width:100%;border-collapse:collapse;font-size:12px}
        .sr-table th{text-align:left;font-weight:600;opacity:.62;padding:3px 6px;border-bottom:1px solid rgba(128,128,128,.24);
          border-bottom-color:color-mix(in srgb,currentColor 30%,transparent)}
        .sr-table td{padding:3px 6px;border-bottom:1px solid rgba(128,128,128,.13);
          border-bottom-color:color-mix(in srgb,currentColor 18%,transparent)}
        .sr-table td:first-child{white-space:nowrap;opacity:.85}
        .sr-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
        .sr-btn{font:inherit;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;
          border:1px solid rgba(128,128,128,.4);border-color:color-mix(in srgb,currentColor 50%,transparent);
          background:rgba(128,128,128,.1);color:inherit}
        .sr-btn:focus-visible{outline:2px solid currentColor;outline-offset:2px}
        .sr-btn:hover:not(:disabled){background:rgba(128,128,128,.18)}
        .sr-btn:disabled{opacity:.5;cursor:default}
        .sr-btn--primary{border-color:#388bfd;background:rgba(56,139,253,.16)}
        .sr-btn--primary:hover:not(:disabled){background:rgba(56,139,253,.26)}
        .sr-pill{display:inline-flex;align-items:center;gap:6px;padding:2px 8px;border-radius:999px;
          border:1px solid rgba(128,128,128,.34);font-size:11px;opacity:.9}
        .sr-dot{width:7px;height:7px;border-radius:50%;background:currentColor}
        .sr-ok{color:#3fb950}.sr-bad{color:#f85149}.sr-warn{color:#d29922}.sr-dim{opacity:.6}
        .sr-note{font-size:12px;line-height:1.45;padding:8px 10px;border-radius:6px;
          border:1px solid rgba(128,128,128,.28);background:rgba(128,128,128,.06)}
        .sr-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
        .sr-check{display:flex;align-items:center;gap:8px;font-size:12px}
        .sr-check input{margin:0;accent-color:#388bfd}
        .sr-check input:focus-visible{outline:2px solid currentColor;outline-offset:2px}
      `;
      document.head.appendChild(el);
    }

    async function requestJson(url, init) {
      const res = await fetch(url, Object.assign({ cache: "no-store" }, init || {}));
      const body = await res.json().catch(() => null);
      if (!res.ok || !body || body.ok === false) {
        throw new Error((body && (body.error || body.message)) || `HTTP ${res.status}`);
      }
      return body;
    }

    /** Every route the catalog offers, for the shared datalist. */
    function catalogRoutes(catalog) {
      const out = [];
      for (const provider of catalog?.providers || []) {
        for (const model of provider.models || []) out.push(`${provider.provider}/${model.id}`);
      }
      return out;
    }

    function reasonText(reason) {
      if (reason === "unknown-provider") return t("el proveïdor no declara cap model");
      if (reason === "unknown-model") return t("el model no existeix al proveïdor");
      return t("existeix");
    }

    /** Route strings a gate value allows, or null when it does not allow any. */
    function allowedFromGate(gate) {
      if (!gate || gate.enabled !== true || !Array.isArray(gate.allowedModels)) return null;
      const out = [];
      for (const entry of gate.allowedModels) {
        if (!entry || typeof entry.provider !== "string" || typeof entry.model !== "string") continue;
        const route = `${entry.provider}/${entry.model}`;
        if (!out.includes(route)) out.push(route);
      }
      return out;
    }

    function ConfigPage() {
      ensureStyle();
      const [config, setConfig] = useState(null);
      const [catalog, setCatalog] = useState({ providers: [] });
      const [verification, setVerification] = useState(null);
      const [allowed, setAllowed] = useState(null);
      const [gate, setGate] = useState(null);
      const [gateSource, setGateSource] = useState(null);
      const [diagnostics, setDiagnostics] = useState(null);
      const [levels, setLevels] = useState({ flash: "", strong: "", premium: "" });
      const [presets, setPresets] = useState({});
      const [opts, setOpts] = useState({ enabled: true, injectTable: true, manageGate: false });
      const [busy, setBusy] = useState("");
      const [error, setError] = useState("");
      const [note, setNote] = useState("");

      const adopt = useCallback((body) => {
        const next = body.config || {};
        setConfig(next);
        setLevels({ flash: next.levels?.flash || "", strong: next.levels?.strong || "", premium: next.levels?.premium || "" });
        setPresets({ ...(next.presets || {}) });
        setOpts({ enabled: next.enabled !== false, injectTable: next.injectTable !== false, manageGate: next.manageGate === true });
        setGate(body.gate ?? null);
        setGateSource(body.gateSource ?? null);
        setDiagnostics(body.diagnostics ?? null);
        if (body.allowed !== undefined) setAllowed(body.allowed);
        else if (body.gate !== undefined) setAllowed(allowedFromGate(body.gate));
        if (body.verification) setVerification(body.verification);
      }, []);

      const load = useCallback(async () => {
        setBusy("load");
        setError("");
        try {
          const body = await requestJson(CATALOG_URL);
          adopt({ ...body, gate: body.gate, allowed: body.allowed });
          if (body.catalog) setCatalog(body.catalog);
        } catch (e) {
          setError(e instanceof Error ? e.message : t("No s'ha pogut llegir la configuració"));
        } finally {
          setBusy("");
        }
      }, [adopt]);

      useEffect(() => {
        load();
      }, [load]);

      const routes = catalogRoutes(catalog);
      const invalid = LEVELS.filter((level) => !ROUTE_RE.test(String(levels[level] || "").trim()));

      const save = useCallback(async () => {
        if (invalid.length) {
          setError(t("La ruta ha de ser provider/model, sense espais."));
          return;
        }
        setBusy("save");
        setError("");
        setNote("");
        try {
          const body = await requestJson(CONFIG_URL, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              patch: {
                enabled: opts.enabled,
                injectTable: opts.injectTable,
                manageGate: opts.manageGate,
                levels,
                presets,
              },
            }),
          });
          adopt({ ...body, gate: body.gate });
          setNote(t("Desat."));
          // Routes may have changed: re-read the catalog so the verification
          // strip describes what was saved, not what was there before.
          load();
        } catch (e) {
          setError(e instanceof Error ? e.message : t("No s'ha pogut desar"));
        } finally {
          setBusy("");
        }
      }, [adopt, invalid, levels, load, opts, presets]);

      const reset = useCallback(async () => {
        setBusy("reset");
        setError("");
        try {
          const body = await requestJson(CONFIG_URL, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ reset: true }),
          });
          adopt({ ...body, gate: body.gate });
          setNote(t("Descartat."));
        } catch (e) {
          setError(e instanceof Error ? e.message : t("No s'ha pogut desar"));
        } finally {
          setBusy("");
        }
      }, [adopt]);

      const applyGate = useCallback(async () => {
        setBusy("gate");
        setError("");
        try {
          const allowedModels = LEVELS.map((level) => String(levels[level] || "").trim())
            .filter((route) => ROUTE_RE.test(route))
            .map((route) => {
              const slash = route.indexOf("/");
              return { provider: route.slice(0, slash), model: route.slice(slash + 1) };
            });
          const body = await requestJson(CONFIG_URL, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ gate: { enabled: true, allowedModels } }),
          });
          adopt({ ...body, gate: body.gate });
          const wrote = body.wrote?.gate;
          if (wrote && wrote.ok === false) setError(`${t("El gate no s'ha pogut escriure")}: ${wrote.message}`);
          else setNote(t("Gate actualitzat."));
        } catch (e) {
          setError(e instanceof Error ? e.message : t("El gate no s'ha pogut escriure"));
        } finally {
          setBusy("");
        }
      }, [adopt, levels]);

      const gateLine = gate === null || gate === undefined
        ? t("no llegible en aquest perfil")
        : gate.enabled === true
          ? `${t("activat")} · ${(allowed || []).join(", ") || t("cap ruta permesa")}`
          : t("desactivat (només la ruta del pare)");
      const gateNote = gateSource ? ` · ${t(GATE_SOURCE[gateSource] || gateSource)}` : "";
      // A null gate is a profile fact, not a crash: show which surfaces exist so
      // the next step is obvious without reading the Host log.
      const gateHint = (gate === null || gate === undefined) && diagnostics
        ? ` · ${t("settings")}: ${diagnostics.settings ? "✓" : "✗"} · ${t("fila")}: ${diagnostics.gateEntry ? "✓" : "✗"} · ${t("servei")}: ${diagnostics.gateService ? "✓" : "✗"}`
        : "";

      const kindLabel = {
        explore: t("explorar"),
        implement: t("implementar"),
        test: t("tests"),
        refactor: t("refactor"),
        debug: t("debug"),
        plan: t("planificar"),
        review: t("revisar"),
        migrate: t("migrar"),
      };

      return h(
        "section",
        { className: "sr-page" },
        h(
          "div",
          { className: "sr-head" },
          h("h3", { className: "sr-title" }, t("Routing de subagents")),
          h(
            "span",
            { className: "sr-pill" },
            h("span", { className: `sr-dot ${opts.enabled ? "sr-ok" : "sr-dim"}` }),
            opts.enabled ? t("activat") : t("desactivat (només la ruta del pare)"),
          ),
        ),
        h("p", { className: "sr-hint" }, t("El gate només canvia per a sessions noves: obre'n una perquè la política nova s'apliqui.")),

        busy === "load" && !config
          ? h("p", { className: "sr-hint" }, t("Llegeixo…"))
          : null,

        h(
          "div",
          { className: "sr-block" },
          h("span", { className: "sr-legend" }, t("Rutes per nivell")),
          h("datalist", { id: "sr-route-options" }, routes.map((route) => h("option", { key: route, value: route }))),
          LEVELS.map((level) =>
            h(
              "label",
              { className: "sr-row", key: level },
              h("span", null, level),
              h("input", {
                className: "sr-input",
                list: "sr-route-options",
                spellCheck: false,
                value: levels[level] || "",
                placeholder: "provider/model",
                onChange: (event) => setLevels({ ...levels, [level]: event.target.value }),
              }),
              (() => {
                const row = verification?.results?.find((entry) => entry.level === level);
                if (!row) return null;
                return h("span", { className: row.ok ? "sr-ok" : "sr-bad", title: reasonText(row.reason) }, row.ok ? "✓" : "✗");
              })(),
            ),
          ),
          routes.length ? null : h("p", { className: "sr-hint" }, t("Aquest perfil no exposa cap catàleg de models; escriu les rutes a mà.")),
        ),

        h(
          "div",
          { className: "sr-block" },
          h("span", { className: "sr-legend" }, t("Presets per tipus de tasca")),
          h(
            "table",
            { className: "sr-table" },
            h("tbody", null, KINDS.map((kind) =>
              h(
                "tr",
                { key: kind },
                h("td", null, kindLabel[kind] || kind),
                h(
                  "td",
                  null,
                  h(
                    "select",
                    {
                      className: "sr-select",
                      value: presets[kind] || "flash",
                      onChange: (event) => setPresets({ ...presets, [kind]: event.target.value }),
                    },
                    LEVELS.map((level) => h("option", { key: level, value: level }, level)),
                  ),
                ),
              ),
            )),
          ),
        ),

        h(
          "div",
          { className: "sr-block" },
          h("span", { className: "sr-legend" }, t("Opcions")),
          h(
            "label",
            { className: "sr-check" },
            h("input", { type: "checkbox", checked: opts.enabled, onChange: (e) => setOpts({ ...opts, enabled: e.target.checked }) }),
            t("Serveix la taula a la skill, la comanda i l'eina"),
          ),
          h(
            "label",
            { className: "sr-check" },
            h("input", { type: "checkbox", checked: opts.injectTable, onChange: (e) => setOpts({ ...opts, injectTable: e.target.checked }) }),
            t("Genera la taula dins de la skill"),
          ),
          h(
            "label",
            { className: "sr-check" },
            h("input", { type: "checkbox", checked: opts.manageGate, onChange: (e) => setOpts({ ...opts, manageGate: e.target.checked }) }),
            t("Permet escriure el gate de models"),
          ),
        ),

        h(
          "div",
          { className: "sr-block" },
          h("span", { className: "sr-legend" }, t("Gate de subagents")),
          h("p", { className: "sr-hint" }, `${gateLine}${gateNote}${gateHint}`),
          h(
            "div",
            { className: "sr-actions" },
            h(
              "button",
              { type: "button", className: "sr-btn", disabled: !!busy || !opts.manageGate, onClick: applyGate, title: opts.manageGate ? "" : t("Activa «Permet escriure el gate de models» per aplicar-lo des d'aquí.") },
              busy === "gate" ? t("Desant…") : t("Aplica al gate"),
            ),
          ),
        ),

        verification
          ? h(
              "div",
              { className: "sr-block" },
              h("span", { className: "sr-legend" }, t("Verificació")),
              h(
                "ul",
                { className: "sr-list" },
                (verification.results || []).map((row) =>
                  h(
                    "li",
                    { key: row.level, className: row.ok ? "sr-ok" : "sr-bad" },
                    `${row.ok ? "✓" : "✗"} ${row.level} ${row.route} — ${reasonText(row.reason)}`,
                  ),
                ),
              ),
            )
          : null,

        h(
          "div",
          { className: "sr-actions" },
          h("button", { type: "button", className: "sr-btn sr-btn--primary", disabled: !!busy || invalid.length > 0, onClick: save }, busy === "save" ? t("Desant…") : t("Desa")),
          h("button", { type: "button", className: "sr-btn", disabled: !!busy, onClick: reset }, t("Descartar els meus canvis")),
          h("button", { type: "button", className: "sr-btn", disabled: !!busy, onClick: load }, t("Actualitza el catàleg")),
        ),

        error ? h("p", { className: "sr-note sr-bad" }, error) : null,
        note && !error ? h("p", { className: "sr-note sr-ok" }, note) : null,
      );
    }

    function apply(ctx) {
      ensureStyle();
      ctx.effect(() => ctx.locale.register("subagentRouting", { en: EN, ca: {} }), "subagent-routing:copy");
      const bound = ctx.locale.bind("subagentRouting");
      t = (source) => bound(source) || source;

      for (const [slot, key] of [
        ["plugins.row.config", ROW_KEY],
        ["plugins.bundle.config", BUNDLE_KEY],
      ]) {
        // A Host that does not declare the slot must cost the page only.
        ctx.effect(() => {
          try {
            return ctx.slots.inject(slot, () => ctx.slots.register({ name: slot, key }, ConfigPage));
          } catch {
            return () => {};
          }
        }, `subagent-routing:config-page:${slot}`);
      }
    }

    return { inject: ["slots", "locale"], apply };
  },
});
