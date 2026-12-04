/**
 * Web client of @aleixrocal/dsh-subagent-routing.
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
  id: "@aleixrocal/dsh-subagent-routing",
  factory(require) {
    const React = require("react");
    const h = React.createElement;
    const { useCallback, useEffect, useRef, useState } = React;
    // The menu card is portalled into <body>: the composer card carries a
    // transform/backdrop-filter containing block, so a panel rendered inside it
    // resolves position:fixed against that box and drifts. A portal plus viewport
    // coordinates removes the measurement correction that used to go stale.
    const ReactDOM = (() => {
      try {
        return require("react-dom");
      } catch {
        return null;
      }
    })();
    const createPortal = ReactDOM && typeof ReactDOM.createPortal === "function"
      ? ReactDOM.createPortal.bind(ReactDOM)
      : null;

    const CONFIG_URL = "/api/subagent-routing/config";
    const CATALOG_URL = "/api/subagent-routing/catalog";
    const TEAMS_URL = "/api/subagent-routing/teams";
    const STYLE_ID = "subagent-routing-style";
    const ROW_KEY = "@aleixrocal/dsh-subagent-routing#dsh-subagent-routing";
    const BUNDLE_KEY = "@aleixrocal/dsh-subagent-routing";
    /** The page's own Plugins-list card and its Settings sidebar entry. */
    const PAGE_ID = "dsh-subagent-routing";
    const SECTION_ID = "subagent-routing";
    /** Composer indicator: its slot cell and the event that re-reads the routes. */
    const INDICATOR_SLOT = "conversation.input.left";
    const INDICATOR_ID = "subagent-routing";
    const INDICATOR_ORDER = 20;
    const ROUTING_EVENT = "dsh-subagent-routing:changed";
    /** Kind menu: anchor id, viewport margin and caps. */
    const MENU_ID = "subagent-routing-kind-menu";
    const MENU_MARGIN = 8;
    const MENU_MAX_WIDTH = 340;
    const MENU_MAX_HEIGHT = 360;
    const LEVELS = ["flash", "strong", "premium"];
    const KINDS = ["explore", "implement", "test", "refactor", "debug", "plan", "review", "migrate"];
    /** Panel language choices; "auto" follows the DSH locale. */
    const LANGUAGES = ["auto", "ca", "en"];
    const ROUTE_RE = /^[^\s/]+\/[^\s]+$/;
    const NAME_RE = /^[a-z][a-z0-9_-]{0,63}$/;
    const RESERVED_NAMES = new Set([
      "__proto__", "prototype", "constructor", "toString", "valueOf", "hasOwnProperty",
      "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "then",
    ]);

    /** Where the Host read the gate from, shown next to the value. */
    const GATE_SOURCE = {
      settings: "valor desat a settings",
      service: "valor viu del servei",
      row: "valor declarat a la fila",
      loader: "llegit de l'arbre del loader",
    };

    /**
     * Page copy. Catalan is the source language and EN is the shipped
     * translation; `language` is the panel's own choice, saved with the rest of
     * the configuration. "auto" keeps the DSH locale (the bound translator),
     * "ca" forces the source text and "en" the EN map.
     */
    let language = "auto";
    let boundTranslate = (source) => source;
    const t = (source) => {
      if (language === "en") return EN[source] || source;
      if (language === "ca") return source;
      const translated = boundTranslate(source);
      return translated || source;
    };

    /** Apply the panel language; anything unknown falls back to "auto". */
    function setPanelLanguage(value) {
      language = LANGUAGES.includes(value) ? value : "auto";
      return language;
    }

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
      "Serveix la skill poteto mode": "Serve the poteto mode skill",
      "Rutes dels equips": "Team routes",
      "Llegit de la configuració.": "Read from the configuration.",
      "Permet escriure les rutes als equips": "Allow writing member routes to the teams",
      "Aplica les rutes": "Apply routes",
      "Activa «Permet escriure les rutes als equips» per escriure-les.": "Turn on `Allow writing member routes to the teams` to write them.",
      "Rutes escrites a Agent Teams. S'apliquen quan el plugin remunta.": "Routes written to Agent Teams. They apply when the plugin remounts.",
      "No s'han pogut escriure les rutes.": "The routes could not be written.",
      "membres": "members",
      "hereta el pare": "inherits the parent",
      "ruta per rol": "route by role",
      "ruta per tipus": "route by kind",
      "ruta declarada": "declared route",
      "ruta suggerida": "suggested route",
      "heretada": "inherited",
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
      "Rutes que permet aquesta sessió": "Routes configured in the profile gate",
      "Catàleg de models": "Model catalog",
      "Tria un model anunciat": "Choose an advertised model",
      "registrat": "registered",
      "no registrat": "not registered",
      "registre desconegut": "registration unknown",
      "no verificable": "unverifiable",
      "proveïdor no trobat; no verificable": "provider not found; unverifiable",
      "catàleg no disponible": "catalog unavailable",
      "catàleg buit": "empty catalog",
      "El catàleg no acredita permisos de sessió ni credencials. Pots escriure una ruta personalitzada.": "The catalog does not prove session permissions or credentials. You can type a custom route.",
      "Gate del perfil (no acredita permisos de sessió)": "Profile gate (does not prove session permissions)",
      "el model no és anunciat; pot admetre lookup exacte": "model is not advertised; exact lookup may be supported",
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
      "Nivells personalitzats": "Custom levels",
      "Nivell personalitzat": "Custom level",
      "Rols": "Roles",
      "Nom": "Name",
      "Nom del nivell": "Level name",
      "Nom del rol": "Role name",
      "Ruta del nivell": "Level route",
      "Nivell del rol": "Role level",
      "Afegeix nivell": "Add level",
      "Afegeix rol": "Add role",
      "Elimina": "Remove",
      "Elimina el nivell": "Remove level",
      "Elimina el rol": "Remove role",
      "Nom no vàlid: minúscules, xifres, guions i guions baixos.": "Invalid name: lowercase letters, digits, hyphens and underscores.",
      "Nom reservat.": "Reserved name.",
      "Ja existeix.": "Already exists.",
      "en ús": "in use",
      "Nivell en ús per un rol; reassigna'l abans d'eliminar-lo.": "Level is used by a role; reassign it before removing.",
      "Els nivells personalitzats s'afegeixen al catàleg; els rols els referencien.": "Custom levels join the catalog; roles point at them.",
      "Cada rol apunta a un nivell; l'eina subagent_route els accepta.": "A role names a level; the subagent_route tool accepts roles.",
      "Rutes no vàlides: ": "Invalid routes: ",
      "Rols no vàlids: ": "Invalid roles: ",
      "Revisa els noms i les rutes abans de desar.": "Check names and routes before saving.",
      settings: "settings",
      fila: "row",
      servei: "service",
      "Activat": "On",
      "Desactivat": "Off",
      "Activa el routing": "Enable routing",
      "Desactiva el routing": "Disable routing",
      "Routing activat. El badge del compositor ja l'hauria de mostrar.": "Routing enabled. The composer badge should appear now.",
      "Routing desactivat.": "Routing disabled.",
      "No s'ha pogut canviar l'estat": "The state could not be changed",
      "El routing està desactivat: el badge del compositor i la taula de la skill queden apagats. Activa'l per tornar-lo a encendre.": "Routing is off: the composer badge and the skill table stay dark. Turn it on to serve them again.",
      "El catàleg no anuncia esforços per a": "The catalog advertises no reasoning efforts for",
      "Les opcions «no verificat» no estan confirmades pel proveïdor.": "Options marked unverified are not confirmed by the provider.",
      "No disponible": "Unavailable",
      "Rutes configurades": "Configured routes",
      "Cap ruta configurada": "No route configured",
      "No s'ha pogut llegir l'estat del routing": "The routing state could not be read",
      "Proveïdors no configurats ocults": "Unconfigured providers hidden",
      "Esforç de raonament": "Reasoning effort",
      "Per defecte del model": "Model default",
      "no verificat": "unverified",
      "Rols d'Agent Teams": "Agent Teams roles",
      "llegit dels settings del perfil": "read from the profile settings",
      "llegit de la configuració del perfil": "read from the profile configuration",
      "No s'ha pogut llegir la configuració d'Agent Teams.": "The Agent Teams configuration could not be read.",
      "Cap perfil d'Agent Teams configurat en aquest perfil.": "No Agent Teams profile is configured in this profile.",
      "Cap rol declarat als membres dels perfils d'Agent Teams.": "No role is declared by the Agent Teams profile members.",
      "Importa els suggerits": "Import the suggested",
      "Importa": "Import",
      "Importa el rol": "Import role",
      "Afegeix els rols descoberts a l'esborrany; el desat els valida.": "Add the discovered roles to the draft; saving validates them.",
      "ja definit": "already defined",
      "Ja és a l'esborrany; no es sobreescriu.": "It is already in the draft; it is never overwritten.",
      "Rols no importats": "Roles not imported",
      "Declarat a": "Declared in",
      perfil: "profile",
      "sense rol": "no role",
      "rol buit": "empty role",
      "nom no vàlid": "invalid name",
      "nom reservat": "reserved name",
      "col·lideix amb un nivell o una tasca reservats": "collides with a reserved level or task kind",
      "Idioma": "Language",
      "Automàtic": "Automatic",
      "Català": "Catalan",
      "English": "English",
    };

    function ensureStyle() {
      if (typeof document === "undefined") return;
      // Idempotent but self-refreshing: a hot reload keeps the old <style> element
      // alive, so trusting its presence alone would leave the page running CSS
      // from before the indicator existed. One element, rewritten when it differs.
      const existing = document.getElementById(STYLE_ID);
      const el = existing || document.createElement("style");
      const text = `
        .sr-page{display:flex;flex-direction:column;gap:16px;font-size:12px;color:inherit;padding:2px 0}
        .sr-head{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
        .sr-title{font-size:13px;font-weight:600;letter-spacing:.01em;margin:0}
        .sr-hint{font-size:12px;line-height:1.45;opacity:.72;margin:0}
        .sr-block{display:flex;flex-direction:column;gap:8px}
        .sr-blockhead{display:flex;align-items:center;justify-content:space-between;gap:8px}
        .sr-legend{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;opacity:.6}
        .sr-row{display:flex;align-items:center;gap:10px;justify-content:space-between}
        .sr-row>span{min-width:76px}
        .sr-row--wrap{flex-wrap:wrap}
        /* Shipped level rows: model select and effort select share the width. */
        .sr-row--level .sr-select{flex:1 1 0;min-width:0}
        .sr-row--wrap .sr-select,.sr-row--wrap .sr-input{flex:1 1 140px}
        .sr-row--wrap .sr-btn{flex:0 0 auto}
        /* Native option lists: explicit tokens for BOTH themes, so neither the popup
           nor a themed closed select can end up white-on-white. */
        .sr-select option,.sr-select optgroup{background-color:var(--dsw-alias-bg-layer-2,#fff);
          color:var(--dsw-alias-label-primary,#1f2328)}
        body[data-ds-dark-theme] .sr-select option,
        body[data-ds-dark-theme] .sr-select optgroup,
        [data-ds-dark-theme] .sr-select option,
        [data-ds-dark-theme] .sr-select optgroup{background-color:var(--dsw-alias-bg-layer-2,#2c2c2e);
          color:var(--dsw-alias-label-primary,#f9fafb)}
        .sr-input,.sr-select{font:inherit;font-size:12px;padding:5px 8px;border-radius:6px;
          border:1px solid rgba(128,128,128,.36);border-color:color-mix(in srgb,currentColor 50%,transparent);
          background:rgba(128,128,128,.08);color:inherit;color-scheme:light;flex:1;min-width:0}
        .sr-input:focus-visible,.sr-select:focus-visible{outline:2px solid currentColor;outline-offset:2px}
        /* The app palette, not the OS query, decides the native popup surface. */
        body[data-ds-dark-theme] .sr-select{color-scheme:dark;background-color:var(--dsw-alias-bg-layer-2,#2c2c2e)}
        body[data-ds-dark-theme] .sr-select option,
        body[data-ds-dark-theme] .sr-select optgroup{
          background-color:var(--dsw-alias-bg-layer-2,#2c2c2e);
          color:var(--dsw-alias-label-primary,#f9fafb)}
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
        /* Composer indicator: one compact cell, never grows the composer tool row. */
        .sr-ind{position:relative;display:inline-flex;align-items:center;justify-content:center;flex:none;color:inherit}
        .sr-ind-btn{display:grid;place-items:center;position:relative;width:22px;height:22px;padding:0;margin:0;
          border-radius:6px;border:1px solid transparent;background:transparent;color:inherit;cursor:pointer}
        .sr-ind-btn:focus-visible{outline:2px solid currentColor;outline-offset:2px}
        .sr-ind-btn:hover{background:color-mix(in srgb,currentColor 10%,transparent);border-color:color-mix(in srgb,currentColor 30%,transparent)}
        /* The frame and the coloured bars are the plugin's identity: the off state
           keeps them and only the dot plus the accessible label say "off". */
        .sr-ind--on .sr-ind-btn,.sr-ind--off .sr-ind-btn{border-color:color-mix(in srgb,#2f9e58 55%,transparent);
          background:color-mix(in srgb,#2f9e58 12%,transparent)}
        .sr-ind--unavailable .sr-ind-btn{border-color:color-mix(in srgb,currentColor 24%,transparent)}
        .sr-ind-glyph{display:block;width:16px;height:15px;flex:none}
        .sr-ind-bar--1{fill:#2f9e58}.sr-ind-bar--2{fill:#b7791f}.sr-ind-bar--3{fill:#8b6de0}
        .sr-ind-link{stroke:currentColor;fill:none}
        .sr-ind-node{fill:currentColor}
        .sr-ind-dot{position:absolute;top:0;right:0;width:6px;height:6px;border-radius:50%;
          background:#2f9e58;box-shadow:0 0 0 2px var(--dsw-alias-bg-layer-1,#fff)}
        body[data-ds-dark-theme] .sr-ind-dot{box-shadow:0 0 0 2px var(--dsw-alias-bg-layer-1,#101828)}
        .sr-ind--off .sr-ind-dot{background:#8a8f98}
        .sr-ind--unavailable .sr-ind-dot{display:none}
        /* Read-only kind menu: a compact floating card anchored above the badge,
           in the shape of the app's usage hover card. Fixed positioning keeps the
           composer card's overflow from clipping it; menuTarget() supplies the
           coordinates, and the fixed width keeps it from ever stretching. */
        .sr-menu{position:fixed;z-index:80;box-sizing:border-box;display:flex;flex-direction:column;gap:8px;
          width:340px;max-width:calc(100vw - 16px);padding:11px 12px;border-radius:12px;
          overflow:auto;overscroll-behavior:contain;text-align:left;font-size:11px;line-height:1.45;
          color:var(--dsw-alias-label-primary,#1f2328);background:var(--dsw-alias-bg-layer-2,#fff);
          border:1px solid color-mix(in srgb,currentColor 18%,transparent);
          box-shadow:0 12px 32px rgba(16,24,40,.24),0 2px 6px rgba(16,24,40,.12)}
        body[data-ds-dark-theme] .sr-menu{color:var(--dsw-alias-label-primary,#f9fafb);
          background:var(--dsw-alias-bg-layer-2,#2c2c2e);
          border-color:color-mix(in srgb,currentColor 18%,transparent);
          box-shadow:0 12px 32px rgba(0,0,0,.5),0 2px 6px rgba(0,0,0,.4)}
        .sr-menu:focus-visible{outline:2px solid currentColor;outline-offset:2px}
        .sr-menu-head{display:flex;align-items:center;gap:4px;font-weight:600;font-size:11.5px}
        .sr-menu-state{font-weight:400;opacity:.7}
        .sr-menu-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:1px}
        .sr-menu-list li{list-style:none;margin:0;padding:0}
        .sr-menu-row{display:grid;grid-template-columns:14px minmax(0,1fr);align-items:center;gap:3px 7px;
          padding:5px;border-radius:7px}
        /* The row itself is not clickable: the hand belongs to the controls only. */
        .sr-menu-row{cursor:default}
        .sr-menu-row:hover{background:color-mix(in srgb,currentColor 6%,transparent)}
        .sr-menu-icon{display:grid;place-items:center;width:14px;height:14px;opacity:.85}
        .sr-menu-icon svg{display:block}
        .sr-menu-kind{font-weight:600;opacity:.92}
        /* Route labels stay whole: the card wraps them over as many lines as the
           340px width needs instead of ellipsizing them into uselessness. */
        .sr-menu-route{grid-column:1 / span 2;font-size:10.5px;line-height:1.35;opacity:.72;
          white-space:normal;overflow-wrap:anywhere}
        .sr-menu-select{grid-column:1 / span 2;box-sizing:border-box;width:100%;min-width:0;font:inherit;font-size:11px;
          padding:3px 6px;border-radius:6px;color:inherit;color-scheme:light;
          background:color-mix(in srgb,currentColor 6%,transparent);
          border:1px solid color-mix(in srgb,currentColor 28%,transparent)}
        /* The native popup is drawn by the OS: without these rules it stays a white
           sheet with pale text in the dark theme and most options are unreadable. */
        [data-ds-dark-theme] .sr-menu-select,
        body[data-ds-dark-theme] .sr-menu-select{color-scheme:dark;background-color:var(--dsw-alias-bg-layer-2,#2c2c2e)}
        body[data-ds-dark-theme] .sr-menu-select option,
        body[data-ds-dark-theme] .sr-menu-select optgroup{
          background-color:var(--dsw-alias-bg-layer-2,#2c2c2e);
          color:var(--dsw-alias-label-primary,#f9fafb)}
        .sr-menu-select{cursor:pointer}
        .sr-menu-select:hover:not(:disabled){border-color:color-mix(in srgb,currentColor 50%,transparent);
          background:color-mix(in srgb,currentColor 10%,transparent)}
        .sr-menu-select:focus-visible{outline:2px solid currentColor;outline-offset:1px}
        .sr-menu-select:disabled{cursor:default}
        .sr-menu-select:disabled{opacity:.6}
        .sr-menu-foot{display:flex;align-items:center;justify-content:space-between;gap:8px}
        .sr-menu-error{flex:1 1 auto;font-size:10px;line-height:1.35;color:#d9544d;overflow-wrap:anywhere}
        body[data-ds-dark-theme] .sr-menu-error{color:#ff7b72}
        .sr-menu-save{flex:none;font:inherit;font-size:11px;padding:4px 12px;border-radius:7px;cursor:pointer;color:inherit;
          border:1px solid color-mix(in srgb,currentColor 30%,transparent);
          background:color-mix(in srgb,#388bfd 18%,transparent)}
        .sr-menu-save:hover:not(:disabled){background:color-mix(in srgb,#388bfd 28%,transparent);
          border-color:color-mix(in srgb,currentColor 45%,transparent)}
        .sr-menu-save:disabled{opacity:.45;cursor:default}
        .sr-menu-save:focus-visible{outline:2px solid currentColor;outline-offset:2px}
        .sr-menu-empty{opacity:.72}
      `;
      if (el.textContent !== text) el.textContent = text;
      if (existing) return;
      el.id = STYLE_ID;
      document.head.appendChild(el);
    }

    /** Readable suffix for a Host 400 that names the rejected entries. */
    function invalidDetail(body) {
      const rows = Array.isArray(body?.invalid) ? body.invalid : [];
      const parts = rows.map((row) => {
        if (typeof row === "string") return row;
        if (!row || typeof row !== "object") return "";
        return [row.code || "invalid", row.name, row.target].filter(Boolean).join(" ");
      }).filter(Boolean);
      return parts.length ? ` (${parts.join("; ")})` : "";
    }

    async function requestJson(url, init) {
      const res = await fetch(url, Object.assign({ cache: "no-store" }, init || {}));
      const body = await res.json().catch(() => null);
      if (!res.ok || !body || body.ok === false) {
        throw new Error(((body && (body.error || body.message)) || `HTTP ${res.status}`) + invalidDetail(body));
      }
      return body;
    }

    /**
     * Providers this profile actually configures. A row with registered === false
     * is a provider the user does not have, and dozens of them bury the ones that
     * do exist; the page and every picker drop them and say how many were hidden.
     */
    function configuredProviders(catalog) {
      const providers = Array.isArray(catalog?.providers) ? catalog.providers : [];
      // Only a provider that actually advertises a model can be routed to: a
      // registered row with an empty catalog (an OAuth stub) or an unregistered
      // one is hidden, and the hint below reports how many were dropped.
      const visible = providers.filter((provider) =>
        provider && provider.registered !== false && (provider.models || []).length > 0);
      return { providers: visible, hidden: providers.length - visible.length };
    }

    /** Every route the catalog offers, for the shared datalist. */
    function catalogRoutes(catalog) {
      const out = [];
      for (const provider of configuredProviders(catalog).providers) {
        for (const model of provider.models || []) out.push(`${provider.provider}/${model.id}`);
      }
      return out;
    }

    /** Catalog option groups shared by every route picker. */
    function modelGroups(catalog, optionStyle) {
      return configuredProviders(catalog).providers.filter((provider) => provider.models?.length).map((provider) =>
        h("optgroup", { key: provider.provider, label: provider.displayName + " (" + provider.provider + ")", style: optionStyle },
          // The whole route rides in the closed label: the shipped rows no longer
          // carry a second text box, so the provider must be readable here.
          ...provider.models.map((model) => h("option", {
            key: model.id, value: provider.provider + "/" + model.id, style: optionStyle,
          }, model.name + " — " + provider.provider + "/" + model.id)),
        ),
      );
    }

    /** "" when a custom level / role name is safe and unused, else the reason. */
    function nameProblem(name, taken) {
      if (!NAME_RE.test(name)) return t("Nom no vàlid: minúscules, xifres, guions i guions baixos.");
      if (RESERVED_NAMES.has(name) || LEVELS.includes(name) || KINDS.includes(name)) return t("Nom reservat.");
      if (name in taken) return t("Ja existeix.");
      return "";
    }

    /**
     * Where the Agent Teams row was read from, for the import block's origin
     * line. A null source means no readable row, and the block says that instead
     * of presenting an empty roster as a fact.
     */
    const TEAMS_SOURCE = {
      settings: "llegit dels settings del perfil",
      config: "llegit de la configuració del perfil",
      loader: "llegit de l'arbre del loader",
    };

    /** Why an Agent Teams role is reported but not offered for import. */
    const TEAMS_SKIP = {
      "empty-role": "rol buit",
      "invalid-name": "nom no vàlid",
      "reserved-name": "nom reservat",
      "builtin-collision": "col·lideix amb un nivell o una tasca reservats",
    };

    /** Readable reason for a skipped role; an unknown code travels verbatim. */
    function teamSkipReason(reason) {
      const label = TEAMS_SKIP[reason];
      return label ? t(label) : String(reason || "");
    }

    /**
     * Levels the import block may offer: the ones the Host reports as known,
     * narrowed to the levels this draft can reference. No reported level falls
     * back to the draft's own, never to a guessed route.
     */
    function teamImportLevels(discoveredLevels, availableLevels) {
      const known = Array.isArray(discoveredLevels)
        ? discoveredLevels.filter((name) => typeof name === "string" && name)
        : [];
      const offered = known.filter((name) => availableLevels.includes(name));
      return offered.length ? offered : availableLevels.slice();
    }

    /**
     * One row per role Agent Teams declares: the level already in the draft
     * (never overwritten) or the suggestion to import. A role this plugin could
     * not store is left to the Host's `skipped` list, not rendered as an import.
     */
    function teamImportRows(discovered, draftRoles, availableLevels) {
      const draft = draftRoles && typeof draftRoles === "object" ? draftRoles : {};
      const levels = teamImportLevels(discovered?.levels, availableLevels);
      const fallback = levels[0] || LEVELS[0];
      const rows = [];
      for (const entry of Array.isArray(discovered?.roles) ? discovered.roles : []) {
        if (!entry || typeof entry !== "object") continue;
        const name = typeof entry.name === "string" ? entry.name : "";
        if (!name || !NAME_RE.test(name) || RESERVED_NAMES.has(name)) continue;
        if (LEVELS.includes(name) || KINDS.includes(name)) continue;
        const current = Object.prototype.hasOwnProperty.call(draft, name) && typeof draft[name] === "string"
          ? draft[name]
          : null;
        const suggested = levels.includes(entry.suggested) ? entry.suggested : fallback;
        rows.push({
          name,
          defined: current,
          suggested,
          level: current || suggested,
          sources: Array.isArray(entry.sources)
            ? entry.sources.filter((source) => source && typeof source === "object")
            : [],
        });
      }
      return rows;
    }

    /** The draft plus one imported role; a key already present is never replaced. */
    function rolesWithTeamRole(draft, name, level) {
      const next = {};
      for (const [key, value] of Object.entries(draft || {})) next[key] = value;
      if (!name || Object.prototype.hasOwnProperty.call(next, name)) return next;
      next[name] = level;
      return next;
    }

    /** The draft plus every still-missing discovered role, at its suggested level. */
    function rolesWithTeamSuggestions(draft, rows) {
      const next = {};
      for (const [key, value] of Object.entries(draft || {})) next[key] = value;
      for (const row of Array.isArray(rows) ? rows : []) {
        if (!row || row.defined !== null || !row.name || !row.suggested) continue;
        if (Object.prototype.hasOwnProperty.call(next, row.name)) continue;
        next[row.name] = row.suggested;
      }
      return next;
    }

    function reasonText(reason) {
      if (reason === "unknown-provider") return t("proveïdor no trobat; no verificable");
      if (reason === "unknown-model") return t("el model no és anunciat; pot admetre lookup exacte");
      if (reason === "not-registered") return t("no registrat");
      if (reason === "catalog-unavailable") return t("catàleg no disponible");
      return reason === "ok" ? t("existeix") : t("no verificable");
    }

    function verificationState(row) {
      if (row.ok === true && row.reason === "ok") return { marker: "✓", className: "sr-ok" };
      if (row.ok === false && row.reason === "unknown-model") return { marker: "✗", className: "sr-bad" };
      return { marker: "?", className: "" };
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

    /**
     * Composer indicator state: whether subagent routing is on and which routes
     * it hands out. One read per page feeds every session, and a settings write
     * announces itself instead of the badge polling.
     */
    const indicatorStore = { snapshot: null, pending: null, again: false, listeners: new Set() };

    /** Map the Host config payload onto the three states the badge can show. */
    function deriveIndicator(body) {
      const config = body && body.ok !== false && body.config && typeof body.config === "object"
        ? body.config
        : null;
      if (!config) return { status: "unavailable", levels: [], custom: [] };
      const efforts = config.efforts && typeof config.efforts === "object" ? config.efforts : {};
      const effortFor = (level) => (typeof efforts[level] === "string" ? efforts[level] : "");
      const levels = LEVELS.map((level) => ({
        level,
        route: typeof config.levels?.[level] === "string" ? config.levels[level] : "",
        effort: effortFor(level),
      }));
      const customLevels = config.customLevels && typeof config.customLevels === "object" ? config.customLevels : {};
      const custom = Object.keys(customLevels)
        .sort()
        .map((level) => ({ level, route: String(customLevels[level] || ""), effort: effortFor(level) }))
        .filter((row) => row.route !== "");
      // One row per subagent kind: the level its preset names and the route that
      // level resolves to. Empty routes stay empty so the menu can say so.
      const presets = config.presets && typeof config.presets === "object" ? config.presets : {};
      const routeOf = (level) => (typeof config.levels?.[level] === "string" ? config.levels[level] : "")
        || (typeof customLevels[level] === "string" ? customLevels[level] : "");
      const kinds = KINDS.map((kind) => {
        const level = typeof presets[kind] === "string" && presets[kind] !== "" ? presets[kind] : LEVELS[0];
        return { kind, level, route: routeOf(level), effort: effortFor(level) };
      });
      return { status: config.enabled === false ? "off" : "on", levels, custom, kinds };
    }

    /** Every configured route, shipped levels first, empty rows dropped. */
    function indicatorRoutes(model) {
      return [...(model?.levels || []), ...(model?.custom || [])].filter((row) => row.route !== "");
    }

    /** The kind -> level table the config currently holds, one entry per kind. */
    function presetsOf(model) {
      const out = {};
      for (const kind of KINDS) out[kind] = LEVELS[0];
      for (const row of model?.kinds || []) {
        if (!row || !KINDS.includes(row.kind)) continue;
        if (typeof row.level === "string" && row.level !== "") out[row.kind] = row.level;
      }
      return out;
    }

    /**
     * The POST body for a draft: a COMPLETE presets map, so a row the user did not
     * touch keeps its current level instead of being guessed by the Host.
     */
    function presetBody(draft, model) {
      const base = presetsOf(model);
      const presets = {};
      for (const kind of KINDS) presets[kind] = (draft && draft[kind]) || base[kind];
      return { patch: { presets } };
    }

    /** Route a level resolves to, for the row hint next to its selector. */
    function routeOfLevel(model, level) {
      const row = [...(model?.levels || []), ...(model?.custom || [])].find((entry) => entry.level === level);
      return row ? row.route : "";
    }

    /** Reasoning effort a level carries, for the row hint next to its selector. */
    function effortOfLevel(model, level) {
      const row = [...(model?.levels || []), ...(model?.custom || [])].find((entry) => entry.level === level);
      return row && typeof row.effort === "string" ? row.effort : "";
    }

    /**
     * Advertised reasoning efforts for the model behind a provider/model route.
     * The catalog carries them per model, so a missing catalog simply yields none
     * and the page falls back to "model default" instead of breaking the form.
     */
    function modelEfforts(catalog, route) {
      const [provider, model] = String(route || "").split("/");
      if (!provider || !model) return { efforts: [], defaultEffort: null };
      const entry = (catalog?.providers || []).find((row) => row && row.provider === provider);
      const found = (entry?.models || []).find((row) => row && row.id === model);
      const efforts = Array.isArray(found?.efforts)
        ? found.efforts.filter((row) => row && typeof row.id === "string")
          .map((row) => ({ id: row.id, name: typeof row.name === "string" ? row.name : row.id }))
        : [];
      return { efforts, defaultEffort: typeof found?.defaultEffort === "string" ? found.defaultEffort : null };
    }

    /** Common reasoning levels offered when the catalog advertises none. */
    const MANUAL_EFFORTS = ["low", "medium", "high"];

    /**
     * Options for one effort select. The advertised list wins; when the catalog
     * says nothing the common levels keep the control usable, and a saved value
     * that is neither advertised nor common is kept and flagged unverified.
     */
    function effortOptions(advice, saved, translate) {
      const advertised = advice && Array.isArray(advice.efforts) ? advice.efforts : [];
      const defaultEffort = advice && typeof advice.defaultEffort === "string" ? advice.defaultEffort : "";
      const options = [{
        value: "",
        label: translate("Per defecte del model") + (defaultEffort ? ` (${defaultEffort})` : ""),
        unverified: false,
      }];
      const seen = new Set([""]);
      for (const effort of advertised) {
        if (!effort || typeof effort.id !== "string" || effort.id === "" || seen.has(effort.id)) continue;
        seen.add(effort.id);
        options.push({ value: effort.id, label: (effort.name || effort.id) + " — " + effort.id, unverified: false });
      }
      if (advertised.length === 0) {
        for (const id of MANUAL_EFFORTS) {
          if (seen.has(id)) continue;
          seen.add(id);
          options.push({ value: id, label: id + " (" + translate("no verificat") + ")", unverified: true });
        }
      }
      if (saved && !seen.has(saved)) {
        options.push({ value: saved, label: saved + " (" + translate("no verificat") + ")", unverified: true });
      }
      return options;
    }

    /**
     * Whether the app is in its dark theme. The theme presenter puts
     * `data-ds-dark-theme` on <body> and sets `color-scheme` on <html>, so both
     * are checked; the UA preference is only the last resort.
     */
    function themeIsDark(doc) {
      if (!doc) return false;
      const marked = (node) => !!node && typeof node.hasAttribute === "function" && node.hasAttribute("data-ds-dark-theme");
      if (marked(doc.body) || marked(doc.documentElement)) return true;
      const view = doc.defaultView;
      if (view && typeof view.getComputedStyle === "function" && doc.documentElement) {
        try {
          if (String(view.getComputedStyle(doc.documentElement).colorScheme || "").includes("dark")) return true;
        } catch {
          // Fall through to the media query.
        }
      }
      if (view && typeof view.matchMedia === "function") {
        try {
          return view.matchMedia("(prefers-color-scheme: dark)").matches === true;
        } catch {
          // No usable media query: treat as light.
        }
      }
      return false;
    }

    /**
     * Inline colors for a native select popup. The OS draws the list, so the
     * select gets an explicit color-scheme and its options carry explicit
     * tokens: a stale or missing stylesheet can never leave white-on-white.
     */
    function selectTheme(doc) {
      return themeIsDark(doc)
        ? { colorScheme: "dark", optionStyle: { backgroundColor: "#2c2c2e", color: "#f9fafb" } }
        : { colorScheme: "light", optionStyle: { backgroundColor: "#ffffff", color: "#1f2328" } };
    }

    /** State word used by the label and the menu head. */
    function indicatorState(status, translate) {
      if (status === "off") return translate("Desactivat");
      if (status === "unavailable") return translate("No disponible");
      return translate("Activat");
    }

    /** Accessible label: state plus the three configured level routes. */
    function indicatorText(model, translate) {
      const head = translate("Routing de subagents");
      if (!model || model.status === "unavailable") return `${head}: ${translate("No disponible")}`;
      const rows = indicatorRoutes(model).map((row) => `${row.level}: ${row.route}`);
      return [
        `${head}: ${indicatorState(model.status, translate)}.`,
        rows.length ? `${translate("Rutes configurades")}: ${rows.join(" · ")}` : translate("Cap ruta configurada"),
      ].join(" ");
    }

    /** Catalan source key for each task kind, translated through the dictionary. */
    const KIND_LABEL = {
      explore: "explorar",
      implement: "implementar",
      test: "tests",
      refactor: "refactor",
      debug: "debug",
      plan: "planificar",
      review: "revisar",
      migrate: "migrar",
    };

    /**
     * One monochrome micro icon per kind on a 16x16 grid, stroked with
     * currentColor: magnifier, pen, flask, swap arrows, bug, compass, eye, arrow.
     */
    const KIND_ICONS = {
      explore: ["M10.8 10.8 14 14", "M6.6 2.4a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4z"],
      implement: ["M2.6 13.4l.8-2.9 7.4-7.4 2.1 2.1-7.4 7.4-2.9.8z", "M10.2 3.6l2.2 2.2"],
      test: ["M6.2 2.4h3.6", "M7 2.4v3.1L3.6 12a1 1 0 0 0 .9 1.4h7a1 1 0 0 0 .9-1.4L9 5.5V2.4"],
      refactor: ["M2.4 5.6h8.2L8.4 3.4", "M13.6 10.4H5.4l2.2 2.2"],
      debug: ["M8 4.8a3.2 3.2 0 0 1 3.2 3.2v1.4a3.2 3.2 0 0 1-6.4 0V8A3.2 3.2 0 0 1 8 4.8z", "M8 2.6v2.2", "M4.8 6.4 2.6 5.2", "M11.2 6.4l2.2-1.2", "M4.8 10.4 2.6 11.6", "M11.2 10.4l2.2 1.2"],
      plan: ["M8 1.8a6.2 6.2 0 1 0 0 12.4A6.2 6.2 0 0 0 8 1.8z", "M10.1 5.9 8.9 8.9 5.9 10.1 7.1 7.1z"],
      review: ["M1.8 8s2.3-4.1 6.2-4.1S14.2 8 14.2 8s-2.3 4.1-6.2 4.1S1.8 8 1.8 8z", "M8 6.3a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4z"],
      migrate: ["M2.2 8h11", "M9.2 4.1 13.2 8l-4 3.9"],
    };

    /** One inline micro icon for a kind; distinct path sets, all monochrome. */
    function kindGlyph(kind) {
      const paths = KIND_ICONS[kind] || KIND_ICONS.explore;
      return h("svg", {
        viewBox: "0 0 16 16", width: 13, height: 13, fill: "none", stroke: "currentColor",
        strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", focusable: "false",
      }, paths.map((d, index) => h("path", { key: index, d })));
    }

    /** Shipped level names are translated; a custom level keeps its own name. */
    function levelLabel(level, translate) {
      if (level === "flash") return translate("Flash");
      if (level === "strong") return translate("Strong");
      if (level === "premium") return translate("Premium");
      return level;
    }

    /**
     * Where the card wants to sit in viewport coordinates: the composer lives at
     * the bottom of the window, so the card opens upward unless below genuinely
     * has more room. The left edge is clamped into the viewport (so only a clamp
     * aligns it to the right) and the height is capped by the chosen side.
     */
    function menuTarget(badge, floor, height, viewport) {
      const margin = MENU_MARGIN;
      const width = Math.min(MENU_MAX_WIDTH, Math.max(180, viewport.width - margin * 2));
      // The floor is the composer card's top edge; a stale or absurd floor can
      // never push the card below the badge itself.
      const composerEdge = typeof floor === "number" && floor > 0 ? Math.min(floor, badge.top) : badge.top;
      const spaceAbove = composerEdge - margin;
      const spaceBelow = viewport.height - badge.bottom - margin;
      const upward = spaceAbove >= spaceBelow;
      const maxHeight = Math.max(140, Math.min(MENU_MAX_HEIGHT, upward ? spaceAbove : spaceBelow));
      const cardHeight = Math.min(height > 0 ? height : maxHeight, maxHeight);
      const left = Math.min(Math.max(badge.left, margin), Math.max(margin, viewport.width - width - margin));
      // Both branches clamp, so no pass can land the card off-screen.
      const top = upward
        ? Math.max(margin, composerEdge - cardHeight - margin)
        : Math.min(Math.max(margin, viewport.height - margin - cardHeight), badge.bottom + margin);
      return { placement: upward ? "up" : "down", left, top, width, maxHeight };
    }

    /** The composer's text surface; its presence identifies the composer card. */
    const EDITOR_SELECTOR = "textarea, [contenteditable=\"true\"], [role=\"textbox\"]";

    /**
     * Top of the composer card the badge lives in. Class names are hashed by the
     * shell, so the card is found structurally: the nearest ancestor that contains
     * the composer editor. Its top is the floor, which keeps the panel above the
     * whole input row; a badge top is the fallback when no editor is reachable.
     */
    function composerTop(element) {
      if (!element) return 0;
      let node = element;
      for (let depth = 0; node && depth < 12; depth += 1) {
        if (typeof node.querySelector === "function" && node.querySelector(EDITOR_SELECTOR)) {
          return node.getBoundingClientRect().top;
        }
        node = node.parentElement;
      }
      return typeof element.getBoundingClientRect === "function" ? element.getBoundingClientRect().top : 0;
    }

    /** Whether a pointer event landed outside both the badge and its portalled card. */
    function isOutside(event, root, panel) {
      const target = event && event.target;
      if (!target) return false;
      const inRoot = !!root && typeof root.contains === "function" && root.contains(target);
      const inPanel = !!panel && typeof panel.contains === "function" && panel.contains(target);
      return !inRoot && !inPanel;
    }

    /**
     * The editable kind list: icon, kind, the route its draft level resolves to and
     * a selector over every configured level. The selector is what turns the card
     * from an overview into the routing table's editor.
     */
    function renderMenuRows(model, translate, ui) {
      const state = ui || {};
      const draft = state.draft || {};
      const kinds = model?.kinds || [];
      if (!kinds.length) {
        return h("span", { className: "sr-menu-empty" },
          translate(model && model.status === "unavailable" ? "No s'ha pogut llegir l'estat del routing" : "Cap ruta configurada"));
      }
      const levels = indicatorRoutes(model);
      return h("ul", { className: "sr-menu-list" }, ...kinds.map((row) => {
        const level = draft[row.kind] || row.level;
        const route = routeOfLevel(model, level) || row.route;
        const effort = effortOfLevel(model, level) || row.effort || "";
        return h("li", {
          className: "sr-menu-row", key: row.kind, "data-kind": row.kind,
        },
          h("span", { className: "sr-menu-icon", "aria-hidden": "true" }, kindGlyph(row.kind)),
          h("span", { className: "sr-menu-kind" }, translate(KIND_LABEL[row.kind] || row.kind)),
          h("span", {
            className: "sr-menu-route",
            title: effort ? `${route} · ${effort}` : route,
          }, (route || translate("Cap ruta configurada")) + (effort ? ` · ${effort}` : "")),
          h("select", {
            className: "sr-menu-select",
            value: level,
            disabled: state.disabled === true,
            "aria-label": translate(KIND_LABEL[row.kind] || row.kind) + " — " + translate("Nivell"),
            onChange: (event) => { if (state.onPick) state.onPick(row.kind, event.target.value); },
          }, ...levels.map((option) => h("option", { key: option.level, value: option.level },
            `${levelLabel(option.level, translate)} — ${option.route}`))),
        );
      }));
    }

    /** The badge tree: pure, so the smoke test can pin it without a browser. */
    function renderIndicator(model, translate, ui) {
      if (!model) return null;
      const state = ui || {};
      const status = model.status;
      const label = indicatorText(model, translate);
      return h("span", {
        className: `sr-ind sr-ind--${status}`,
        "data-subagent-routing": status,
        "data-open": state.open === true ? "true" : "false",
        ref: state.rootRef,
      },
        h("button", {
          type: "button",
          ref: state.triggerRef,
          className: "sr-ind-btn",
          "aria-haspopup": "true",
          "aria-expanded": state.open === true,
          "aria-controls": MENU_ID,
          "aria-label": label,
          title: label,
          onClick: state.onToggle,
        },
          // assets/icon.svg without the rounded plate: three level bars branching
          // into one route node, cropped to the glyph bounds so it reads at 16px.
          h("svg", { className: "sr-ind-glyph", viewBox: "8 10 48 44", width: 16, height: 15, "aria-hidden": "true", focusable: "false" },
            h("rect", { className: "sr-ind-bar sr-ind-bar--1", x: 11, y: 13, width: 20, height: 8, rx: 4 }),
            h("rect", { className: "sr-ind-bar sr-ind-bar--2", x: 11, y: 28, width: 20, height: 8, rx: 4 }),
            h("rect", { className: "sr-ind-bar sr-ind-bar--3", x: 11, y: 43, width: 20, height: 8, rx: 4 }),
            h("path", { className: "sr-ind-link", d: "M31 17h6a6 6 0 0 1 6 6v5M31 32h12M31 47h6a6 6 0 0 0 6-6v-5", fill: "none", strokeWidth: 2.5, strokeLinecap: "round" }),
            h("circle", { className: "sr-ind-node", cx: 47, cy: 32, r: 6 }),
          ),
          h("span", { className: "sr-ind-dot", "aria-hidden": "true" }),
        ),
        state.open === true
          ? (state.portal || ((node) => node))(h("div", {
            id: MENU_ID,
            ref: state.panelRef,
            className: "sr-menu",
            role: "dialog",
            "aria-modal": "false",
            "aria-label": label,
            tabIndex: -1,
            "data-subagent-routing-menu": status,
            // The card floats in viewport space and is measured back onto the badge;
            // the critical geometry rides inline so a stale stylesheet cannot turn it
            // into an in-flow block.
            style: state.layout
              ? { position: "fixed", zIndex: 80, boxSizing: "border-box", overflowY: "auto",
                left: state.layout.left, top: state.layout.top, width: state.layout.width, maxHeight: state.layout.maxHeight }
              : { position: "fixed", zIndex: 80, boxSizing: "border-box", left: 0, top: 0,
                width: MENU_MAX_WIDTH, maxHeight: MENU_MAX_HEIGHT, visibility: "hidden" },
          },
            h("span", { className: "sr-menu-head" },
              translate("Routing de subagents"),
              h("span", { className: "sr-menu-state" }, " · ", indicatorState(status, translate)),
            ),
            renderMenuRows(model, translate, state),
            state.onSave
              ? h("div", { className: "sr-menu-foot" },
                state.menuError ? h("span", { className: "sr-menu-error", role: "alert" }, state.menuError) : null,
                h("button", {
                  type: "button",
                  className: "sr-menu-save",
                  disabled: state.dirty !== true || state.saving === true,
                  onClick: state.onSave,
                }, state.saving === true ? translate("Desant…") : translate("Desa")),
              )
              : null,
          ))
          : null,
      );
    }

    function subscribeIndicator(listener) {
      indicatorStore.listeners.add(listener);
      return () => { indicatorStore.listeners.delete(listener); };
    }

    function announceIndicator() {
      for (const listener of [...indicatorStore.listeners]) {
        try {
          listener();
        } catch {
          // One broken subscriber must not starve the others.
        }
      }
    }

    /** One read in flight at a time; a request during a read schedules one more. */
    function loadIndicator() {
      if (indicatorStore.pending) {
        indicatorStore.again = true;
        return indicatorStore.pending;
      }
      indicatorStore.pending = (async () => {
        try {
          const res = await fetch(CONFIG_URL, { cache: "no-store" });
          const body = await res.json().catch(() => null);
          indicatorStore.snapshot = res.ok && body && body.ok !== false
            ? deriveIndicator(body)
            : { status: "unavailable", levels: [], custom: [] };
        } catch {
          // An unreachable Host is a state, not a render-time throw.
          indicatorStore.snapshot = { status: "unavailable", levels: [], custom: [] };
        } finally {
          indicatorStore.pending = null;
          announceIndicator();
          if (indicatorStore.again) {
            indicatorStore.again = false;
            void loadIndicator();
          }
        }
      })();
      return indicatorStore.pending;
    }

    /** Called after a settings write so the composer badge re-reads the routes. */
    function notifyRoutingChanged() {
      if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
      try {
        window.dispatchEvent(new Event(ROUTING_EVENT));
      } catch {
        // A Host without Event still gets the next focus refresh.
      }
    }

    /**
     * What this Host's slot service offers, and whether each surface mounted.
     * `inject` waits for a late slot declaration and ships from dsh 0.2.2;
     * older Hosts (0.2.1-rc.2) expose only `register`, so requiring `inject`
     * silently cost the whole client UI. Kept addressable for the diagnostics
     * panel and for test/client-smoke.mjs.
     */
    const slotReport = { register: false, inject: false, mounted: [], skipped: [], failures: [] };

    /** Record a capability failure once, and say it out loud instead of no-oping. */
    function slotFailure(message) {
      if (!slotReport.failures.includes(message)) slotReport.failures.push(message);
      if (typeof console !== "undefined" && typeof console.warn === "function") {
        console.warn("[dsh-subagent-routing] " + message);
      }
    }

    /**
     * Mount one component into a slot on both Host generations:
     *  - with `slots.inject`, wait for the declaration (the only correct way for
     *    a slot a page declares lazily, like plugins.row.config);
     *  - without it, register directly: 0.2.1-rc.2 has no `inject`, and its
     *    ledger is already composed when the client plugin applies;
     *  - with neither, warn instead of failing silently.
     */
    function mountSlot(ctx, name, options, Component) {
      const slots = ctx && ctx.slots;
      if (!slots || typeof slots.register !== "function") {
        slotFailure('this Host exposes no slots service: "' + name + '" cannot mount (client.js needs ctx.slots.register)');
        return () => {};
      }
      slotReport.register = true;
      const mount = () => slots.register(Object.assign({ name }, options), Component);
      if (typeof slots.inject === "function") {
        slotReport.inject = true;
        try {
          const dispose = slots.inject(name, mount);
          slotReport.mounted.push(name);
          return dispose;
        } catch (error) {
          // The slot is simply not declared by this Host (the conversation, the
          // Plugins page): that is the documented tolerant path, not a failure.
          slotReport.skipped.push(name);
          return () => {};
        }
      }
      try {
        const dispose = mount();
        slotReport.mounted.push(name);
        return dispose;
      } catch (error) {
        slotFailure('this Host has no ctx.slots.inject and ctx.slots.register("' + name + '") failed: ' + (error instanceof Error ? error.message : String(error)));
        return () => {};
      }
    }

    /**
     * The composer indicator. The slot is declared by the conversation package,
     * so it can be absent; the empty/hero state has no session id and renders
     * nothing, which keeps routing chrome out of the landing composer.
     */
    function RoutingIndicator(props) {
      ensureStyle();
      const [snapshot, setSnapshot] = useState(indicatorStore.snapshot);
      const [open, setOpen] = useState(false);
      const [layout, setLayout] = useState(null);
      // The menu edits a draft, not the snapshot: opening seeds it from the live
      // table and closing throws it away, so a half-edited row never lingers.
      const [draft, setDraft] = useState({});
      const [saving, setSaving] = useState(false);
      const [menuError, setMenuError] = useState("");
      const rootRef = useRef(null);
      const triggerRef = useRef(null);
      const panelRef = useRef(null);
      // A blank-but-real session renders the hero chrome too; the conversation
      // package owns that predicate, so reuse it instead of guessing from ids.
      const useBlank = props && typeof props.useSessions === "function" ? props.useSessions : null;
      const blank = useBlank
        ? useBlank((state) => {
          const id = props && props.sessionId;
          return id === undefined ? undefined : state.byId[id]?.blank;
        })
        : undefined;
      // Portalled panel: <body> is outside the composer card's containing block.
      const portal = createPortal && typeof document !== "undefined" && document.body
        ? (node) => createPortal(node, document.body)
        : null;

      useEffect(() => {
        let live = true;
        const unsubscribe = subscribeIndicator(() => {
          if (live) setSnapshot(indicatorStore.snapshot);
        });
        void loadIndicator();
        return () => {
          live = false;
          unsubscribe();
        };
      }, []);

      // Placement is measured in true viewport coordinates (the panel lives in
      // <body>): it opens upward from the composer card's top edge unless below
      // genuinely has more room, and a second pass absorbs the height it settles
      // on. No origin correction is needed, so nothing can go stale between opens.
      useEffect(() => {
        if (!open || typeof window === "undefined") return undefined;
        const place = () => {
          const root = rootRef.current;
          const panel = panelRef.current;
          if (!root || !panel) return;
          const badge = root.getBoundingClientRect();
          setLayout(menuTarget(badge, composerTop(root), panel.offsetHeight, {
            width: window.innerWidth,
            height: window.innerHeight,
          }));
        };
        place();
        const frame = typeof window.requestAnimationFrame === "function" ? window.requestAnimationFrame(place) : 0;
        window.addEventListener("resize", place);
        window.addEventListener("scroll", place, true);
        return () => {
          if (frame && typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(frame);
          window.removeEventListener("resize", place);
          window.removeEventListener("scroll", place, true);
        };
      }, [open]);

      // Escape closes and hands focus back to the badge; a click outside closes.
      useEffect(() => {
        if (!open || typeof document === "undefined") return undefined;
        const onKeyDown = (event) => {
          if (event.key !== "Escape") return;
          setOpen(false);
          const trigger = triggerRef.current;
          if (trigger && typeof trigger.focus === "function") trigger.focus();
        };
        const onPointerDown = (event) => {
          // The panel is portalled, so it is not inside the badge's subtree: both
          // nodes are checked. The gesture that opened the card happened before
          // this listener existed, so it can never close it immediately.
          if (isOutside(event, rootRef.current, panelRef.current)) setOpen(false);
        };
        const panel = panelRef.current;
        if (panel && typeof panel.focus === "function") panel.focus();
        document.addEventListener("keydown", onKeyDown);
        document.addEventListener("pointerdown", onPointerDown, true);
        // Some pointer hardware reports only the mouse sequence.
        document.addEventListener("mousedown", onPointerDown, true);
        return () => {
          document.removeEventListener("keydown", onKeyDown);
          document.removeEventListener("pointerdown", onPointerDown, true);
          document.removeEventListener("mousedown", onPointerDown, true);
        };
      }, [open]);

      // A closed card carries no draft and no error from the previous visit.
      useEffect(() => {
        if (!open) {
          setDraft({});
          setMenuError("");
          setSaving(false);
          // Drop the geometry with the panel: a reopen after a resize or a scroll
          // must measure again, never flash at the previous open's coordinates.
          setLayout(null);
          return;
        }
        setDraft(presetsOf(indicatorStore.snapshot));
      }, [open]);

      const base = presetsOf(snapshot);
      const dirty = KINDS.some((kind) => (draft[kind] || base[kind]) !== base[kind]);

      const save = async () => {
        if (saving) return;
        setSaving(true);
        setMenuError("");
        try {
          const body = await requestJson(CONFIG_URL, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(presetBody(draft, indicatorStore.snapshot)),
          });
          // The Host answers with the merged config: adopt it, refresh the card and
          // tell the page (and any other window) that the routing table changed.
          indicatorStore.snapshot = deriveIndicator(body);
          announceIndicator();
          setDraft(presetsOf(indicatorStore.snapshot));
          notifyRoutingChanged();
        } catch (error) {
          // The draft survives a failure: the user fixes the row and retries.
          setMenuError(error instanceof Error ? error.message : t("No s'ha pogut desar"));
        } finally {
          setSaving(false);
        }
      };

      // No session, or a blank-but-real one: the hero composer gets no routing
      // chrome at all.
      if (!props || props.sessionId === undefined || blank === true) return null;
      return renderIndicator(snapshot, t, {
        portal,
        open,
        layout,
        rootRef,
        triggerRef,
        panelRef,
        draft,
        dirty,
        saving,
        disabled: saving,
        menuError,
        onPick: (kind, level) => setDraft((current) => ({ ...current, [kind]: level })),
        onSave: save,
        onToggle: () => setOpen((value) => !value),
      });
    }

    // The bundle has no module exports: the registered component carries the
    // pure mapping so test/client-smoke.mjs can pin it without a browser.
    RoutingIndicator.test = {
      deriveIndicator,
      indicatorText,
      indicatorRoutes,
      renderIndicator,
      renderMenuRows,
      presetsOf,
      presetBody,
      effortOfLevel,
      modelEfforts,
      effortOptions,
      themeIsDark,
      selectTheme,
      MANUAL_EFFORTS,
      routeOfLevel,
      configuredProviders,
      catalogRoutes,
      modelGroups,
      menuTarget,
      composerTop,
      isOutside,
      EDITOR_SELECTOR,
      ensureStyle,
      kindGlyph,
      KIND_ICONS,
      KIND_LABEL,
      indicatorStore,
      loadIndicator,
      SLOT: INDICATOR_SLOT,
      ID: INDICATOR_ID,
      ORDER: INDICATOR_ORDER,
      STYLE_ID,
      MENU_ID,
      MENU_MARGIN,
      MENU_MAX_WIDTH,
      MENU_MAX_HEIGHT,
      slotReport,
      mountSlot,
      CONFIG_URL,
      ROUTING_EVENT,
      ROW_KEY,
      BUNDLE_KEY,
    };

    // One component, four placements. Shell props (a Plugins-list card passes
    // its own) are ignored on purpose: the page reads everything from the Host
    // API, never from what the slot hands it.
    // Where a routed member's route came from, shown beside the route itself.
    const TEAM_ROUTE_SOURCE = {
      role: "ruta per rol",
      kind: "ruta per tipus",
      declared: "ruta declarada",
      suggested: "ruta suggerida",
      inherited: "heretada",
    };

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
      const [opts, setOpts] = useState({ enabled: true, injectTable: true, potetoMode: false, manageGate: false, manageTeams: false });
      const [busy, setBusy] = useState("");
      const [error, setError] = useState("");
      const [note, setNote] = useState("");
      const [customLevels, setCustomLevels] = useState({});
      const [roles, setRoles] = useState({});
      const [efforts, setEfforts] = useState({});
      // Panel language: part of the saved patch, and the page copy follows it.
      const [language, setLanguage] = useState("auto");
      const [levelName, setLevelName] = useState("");
      const [levelRoute, setLevelRoute] = useState("");
      const [roleName, setRoleName] = useState("");
      const [roleLevel, setRoleLevel] = useState(LEVELS[0]);
      // Agent Teams discovery lives beside the draft, with its own error: the
      // import block is a second, optional read and must never block the form.
      const [teams, setTeams] = useState(null);
      const [teamsError, setTeamsError] = useState("");
      const [teamPicks, setTeamPicks] = useState({});

      const adopt = useCallback((body) => {
        const next = body.config || {};
        setConfig(next);
        setLevels({ flash: next.levels?.flash || "", strong: next.levels?.strong || "", premium: next.levels?.premium || "" });
        setPresets({ ...(next.presets || {}) });
        setCustomLevels({ ...(next.customLevels || {}) });
        setRoles({ ...(next.roles || {}) });
        setEfforts({ ...(next.efforts || {}) });
        setOpts({ enabled: next.enabled !== false, injectTable: next.injectTable !== false, potetoMode: next.potetoMode === true, manageGate: next.manageGate === true, manageTeams: next.manageTeams === true });
        setLanguage(setPanelLanguage(next.language));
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

      // Read-only discovery of the roles Agent Teams declares. An older Host has
      // no such route: the failure is kept in its own state and the block simply
      // disappears, so the rest of the page keeps working.
      useEffect(() => {
        let cancelled = false;
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        (async () => {
          try {
            const body = await requestJson(TEAMS_URL, controller ? { signal: controller.signal } : undefined);
            if (cancelled) return;
            setTeams({
              source: typeof body.source === "string" ? body.source : null,
              profiles: Array.isArray(body.profiles) ? body.profiles : [],
              roles: Array.isArray(body.roles) ? body.roles : [],
              skipped: Array.isArray(body.skipped) ? body.skipped : [],
              plans: Array.isArray(body.plans) ? body.plans : [],
              levels: Array.isArray(body.levels) ? body.levels.filter((name) => typeof name === "string" && name) : [],
            });
            setTeamsError("");
          } catch (e) {
            if (cancelled) return;
            setTeams(null);
            setTeamsError(e instanceof Error ? e.message : t("No s'ha pogut llegir la configuració d'Agent Teams."));
          }
        })();
        return () => {
          cancelled = true;
          if (controller) controller.abort();
        };
      }, []);

      // Unregistered providers are noise in this profile: hidden from the list and
      // from every picker, with a count so the absence is explained.
      const catalogView = configuredProviders(catalog);
      const routes = catalogRoutes(catalog);
      // The native popup is drawn by the OS: derive its scheme from the live theme
      // instead of trusting one attribute selector.
      const theme = selectTheme(typeof document === "undefined" ? null : document);
      const invalid = LEVELS.filter((level) => !ROUTE_RE.test(String(levels[level] || "").trim()));
      const availableLevels = [...LEVELS, ...Object.keys(customLevels)];
      const customInvalid = Object.entries(customLevels)
        .filter(([, route]) => !ROUTE_RE.test(String(route).trim()))
        .map(([name]) => name);
      const rolesInvalid = Object.entries(roles)
        .filter(([, target]) => !availableLevels.includes(target))
        .map(([name]) => name);
      const blocked = invalid.length > 0 || customInvalid.length > 0 || rolesInvalid.length > 0;
      const levelDraftProblem = levelName.trim() ? nameProblem(levelName.trim(), customLevels) : "";
      const roleDraftProblem = roleName.trim() ? nameProblem(roleName.trim(), roles) : "";
      const safeRoleLevel = availableLevels.includes(roleLevel) ? roleLevel : LEVELS[0];
      const rolesFor = (name) => Object.entries(roles).filter(([, target]) => target === name).map(([role]) => role);
      // Agent Teams discovery, planned against the draft: a role already in
      // `roles` is shown as defined and is never offered for import again, so an
      // edit here behaves exactly like a hand-added role.
      const teamLevels = teamImportLevels(teams?.levels, availableLevels);
      const teamRows = teamImportRows(teams, roles, availableLevels);
      const teamProfiles = Array.isArray(teams?.profiles) ? teams.profiles : [];
      const teamPlans = Array.isArray(teams?.plans) ? teams.plans.filter((plan) => plan && typeof plan === "object") : [];
      const applyTeamRoutes = async (profileName) => {
        setBusy("teams");
        setError("");
        setNote("");
        try {
          const body = await requestJson(TEAMS_URL, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ profile: profileName }),
          });
          if (Array.isArray(body.plans)) {
            setTeams((current) => (current ? { ...current, plans: body.plans } : current));
          }
          setNote(t("Rutes escrites a Agent Teams. S'apliquen quan el plugin remunta."));
        } catch (e) {
          setError(e instanceof Error ? e.message : t("No s'han pogut escriure les rutes."));
        } finally {
          setBusy("");
        }
      };
      const teamSkipped = Array.isArray(teams?.skipped) ? teams.skipped : [];
      const teamNew = teamRows.filter((row) => row.defined === null);
      const teamsOrigin = teams?.source
        ? t(TEAMS_SOURCE[teams.source] || teams.source)
        : t("No s'ha pogut llegir la configuració d'Agent Teams.");
      const teamsOriginLine = teamProfiles.length
        ? `${teamsOrigin} · ${teamProfiles.map((profile) => (profile && profile.name) || t("perfil")).join(", ")}`
        : teamsOrigin;
      const teamLevelOf = (row) => (teamLevels.includes(teamPicks[row.name]) ? teamPicks[row.name] : row.suggested);
      const teamDeclaredIn = (row) => {
        const list = (Array.isArray(row.sources) ? row.sources : [])
          .map((source) => `${(source && source.profile) || t("perfil")} → ${(source && source.role) || t("sense rol")}`);
        return list.length ? `${t("Declarat a")}: ${list.join(", ")}` : "";
      };
      // Importing only edits this draft; the existing Save owns validation and the
      // write. Nothing here posts, and a key already in `roles` is left alone.
      const importTeamRole = (row) => {
        const level = teamLevelOf(row);
        if (!teamLevels.includes(level) || Object.prototype.hasOwnProperty.call(roles, row.name)) return;
        setRoles(rolesWithTeamRole(roles, row.name, level));
      };
      const importTeamSuggestions = () => {
        if (!teamNew.length) return;
        setRoles(rolesWithTeamSuggestions(roles, teamNew));
      };
      // A route whose model the catalog cannot describe still gets a usable select,
      // but the page must say the hardcoded values are a guess instead of showing
      // a silent control that looks advertised.
      const unadvertisedEfforts = availableLevels.filter((name) => {
        const route = String((LEVELS.includes(name) ? levels[name] : customLevels[name]) || "").trim();
        return ROUTE_RE.test(route) && modelEfforts(catalog, route).efforts.length === 0;
      });

      const addLevel = () => {
        const name = levelName.trim();
        if (nameProblem(name, customLevels) || !ROUTE_RE.test(levelRoute.trim())) return;
        setCustomLevels({ ...customLevels, [name]: levelRoute.trim() });
        setLevelName("");
        setLevelRoute("");
      };
      const removeLevel = (name) => {
        if (Object.values(roles).includes(name)) return;
        const next = {};
        for (const [key, value] of Object.entries(customLevels)) if (key !== name) next[key] = value;
        setCustomLevels(next);
      };
      const addRole = () => {
        const name = roleName.trim();
        if (nameProblem(name, roles) || !availableLevels.includes(safeRoleLevel)) return;
        setRoles({ ...roles, [name]: safeRoleLevel });
        setRoleName("");
      };
      const removeRole = (name) => {
        const next = {};
        for (const [key, value] of Object.entries(roles)) if (key !== name) next[key] = value;
        setRoles(next);
      };
      // Reasoning effort per level, driven by the selected model's advertised
      // efforts with an explicit "model default" (empty) option. A saved effort the
      // current model does not advertise is kept and flagged as unverified.
      const effortSelect = (key, route) => {
        const advice = modelEfforts(catalog, route);
        const saved = efforts[key] || "";
        // Advertised efforts when the catalog has them; otherwise the manual
        // fallback keeps the level choosable instead of a dead "Default" select.
        const options = effortOptions(advice, saved, t);
        return h("select", {
          className: "sr-select",
          style: { colorScheme: theme.colorScheme },
          "aria-label": t("Esforç de raonament") + ": " + key,
          value: saved,
          onChange: (event) => setEfforts({ ...efforts, [key]: event.target.value }),
        }, options.map((option) => h("option", {
          key: option.value,
          value: option.value,
          style: option.unverified ? { ...theme.optionStyle, fontStyle: "italic" } : theme.optionStyle,
        }, option.label)));
      };

      const verdictFor = (name) => {
        const row = verification?.results?.find((entry) => entry.level === name);
        if (!row) return null;
        const status = verificationState(row);
        return h("span", { className: status.className, title: reasonText(row.reason) }, status.marker);
      };

      const save = useCallback(async () => {
        if (blocked) {
          setError(invalid.length
            ? t("La ruta ha de ser provider/model, sense espais.")
            : t("Revisa els noms i les rutes abans de desar."));
          return;
        }
        setBusy("save");
        setError("");
        setNote("");
        try {
          const cleanCustom = {};
          for (const [name, route] of Object.entries(customLevels)) cleanCustom[name] = String(route).trim();
          const body = await requestJson(CONFIG_URL, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              patch: {
                enabled: opts.enabled,
                injectTable: opts.injectTable,
                potetoMode: opts.potetoMode,
                manageGate: opts.manageGate,
                manageTeams: opts.manageTeams,
                levels,
                presets,
                customLevels: cleanCustom,
                roles,
                efforts,
                language,
              },
            }),
          });
          adopt({ ...body, gate: body.gate });
          notifyRoutingChanged();
          setNote(t("Desat."));
          // Routes may have changed: re-read the catalog so the verification
          // strip describes what was saved, not what was there before.
          load();
        } catch (e) {
          setError(e instanceof Error ? e.message : t("No s'ha pogut desar"));
        } finally {
          setBusy("");
        }
      }, [adopt, blocked, customLevels, efforts, invalid, language, levels, load, opts, presets, roles]);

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
          notifyRoutingChanged();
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
          const allowedModels = [...new Set([...Object.values(levels), ...Object.values(customLevels)].map((route) => String(route).trim()))]
            .filter((route) => ROUTE_RE.test(route))
            .map((route) => {
              const slash = route.indexOf("/");
              return { provider: route.slice(0, slash), model: route.slice(slash + 1) };
            });
          const body = await requestJson(CONFIG_URL, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ patch: { manageGate: opts.manageGate }, gate: { enabled: true, allowedModels } }),
          });
          adopt({ ...body, gate: body.gate });
          notifyRoutingChanged();
          const wrote = body.wrote?.gate;
          if (wrote && wrote.ok === false) setError(`${t("El gate no s'ha pogut escriure")}: ${wrote.message}`);
          else setNote(t("Gate actualitzat."));
        } catch (e) {
          setError(e instanceof Error ? e.message : t("El gate no s'ha pogut escriure"));
        } finally {
          setBusy("");
        }
      }, [adopt, customLevels, levels, opts.manageGate]);

      // Enabling must never depend on route validity: a fresh install has empty
      // levels, and Save is blocked then, which left the feature impossible to
      // switch on from its own page. This writes `enabled` alone.
      const setEnabled = useCallback(async (next) => {
        setBusy("toggle");
        setError("");
        setNote("");
        try {
          const body = await requestJson(CONFIG_URL, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ patch: { enabled: next === true } }),
          });
          adopt({ ...body, gate: body.gate });
          notifyRoutingChanged();
          setNote(next ? t("Routing activat. El badge del compositor ja l'hauria de mostrar.") : t("Routing desactivat."));
        } catch (e) {
          setError(e instanceof Error ? e.message : t("No s'ha pogut canviar l'estat"));
        } finally {
          setBusy("");
        }
      }, [adopt]);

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
          // An explicit control for the one write that must work on a fresh
          // install, independent of the route validation Save enforces.
          h(
            "button",
            {
              type: "button",
              className: opts.enabled ? "sr-btn" : "sr-btn sr-btn--primary",
              disabled: !!busy,
              "data-subagent-routing-toggle": opts.enabled ? "disable" : "enable",
              onClick: () => setEnabled(!opts.enabled),
            },
            opts.enabled ? t("Desactiva el routing") : t("Activa el routing"),
          ),
        ),
        // Panel language, saved with the rest of the configuration: the whole page
        // copy follows it, and "auto" keeps the DSH locale binding.
        h(
          "div",
          { className: "sr-row sr-row--wrap" },
          h("span", null, t("Idioma")),
          h("select", {
            className: "sr-select",
            style: { colorScheme: theme.colorScheme },
            "aria-label": t("Idioma"),
            value: language,
            onChange: (event) => setLanguage(setPanelLanguage(event.target.value)),
          },
            h("option", { value: "auto" }, t("Automàtic")),
            h("option", { value: "ca" }, t("Català")),
            h("option", { value: "en" }, t("English")),
          ),
        ),
        h("p", { className: "sr-hint" }, t("El gate només canvia per a sessions noves: obre'n una perquè la política nova s'apliqui.")),

        opts.enabled
          ? null
          : h("p", { className: "sr-hint", role: "status" }, t("El routing està desactivat: el badge del compositor i la taula de la skill queden apagats. Activa'l per tornar-lo a encendre.")),

        busy === "load" && !config
          ? h("p", { className: "sr-hint" }, t("Llegeixo…"))
          : null,

        h(
          "div",
          { className: "sr-block" },
          h("span", { className: "sr-legend" }, t("Rutes per nivell")),
          h("p", { className: "sr-hint" }, t("El catàleg no acredita permisos de sessió ni credencials. Pots escriure una ruta personalitzada.")),
          h("datalist", { id: "sr-route-options" }, catalogView.providers.flatMap((provider) =>
            (provider.models || []).map((model) => h("option", { key: provider.provider + "/" + model.id, value: provider.provider + "/" + model.id }, provider.displayName + " — " + model.name)),
          )),
          LEVELS.map((level) => {
            const saved = levels[level] || "";
            return h(
              "div",
              { className: "sr-row sr-row--level", key: level },
              h("span", null, level),
              // Shipped levels pick from the catalog only: the route (with its
              // provider) is in the option label, so no second text box is needed.
              h("select", {
                className: "sr-select",
                style: { colorScheme: theme.colorScheme },
                "aria-label": t("Catàleg de models") + ": " + level,
                value: saved,
                onChange: (event) => { if (event.target.value) setLevels({ ...levels, [level]: event.target.value }); },
              },
                h("option", { value: "" }, t("Tria un model anunciat")),
                modelGroups(catalog, theme.optionStyle),
                // A saved route the catalog no longer lists stays selectable (and
                // flagged) instead of being silently dropped on the next save.
                saved && !routes.includes(saved)
                  ? h("option", { key: saved, value: saved }, saved + " (" + t("no verificat") + ")")
                  : null,
              ),
              effortSelect(level, saved),
              verdictFor(level),
            );
          }),
          routes.length ? null : h("p", { className: "sr-hint" }, t("Aquest perfil no exposa cap catàleg de models; escriu les rutes a mà.")),
          unadvertisedEfforts.length
            ? h("p", { className: "sr-hint sr-effort-note", role: "status" },
              t("El catàleg no anuncia esforços per a") + ": " + unadvertisedEfforts.join(", ") + ". " + t("Les opcions «no verificat» no estan confirmades pel proveïdor."))
            : null,
          h("ul", { className: "sr-list" }, catalogView.providers.map((provider) =>
            h("li", { key: provider.provider }, provider.displayName + " (" + provider.provider + "): " +
              t(provider.registered === true ? "registrat" : provider.registered === false ? "no registrat" : "registre desconegut") + " · " +
              (provider.catalogStatus === "available" ? (provider.models.length ? String(provider.models.length) : t("catàleg buit")) : t("catàleg no disponible"))),
          )),
          catalogView.hidden
            ? h("p", { className: "sr-hint", role: "status" }, t("Proveïdors no configurats ocults") + ": " + catalogView.hidden)
            : null,
          catalog.errors?.length ? h("p", { className: "sr-note", role: "status" }, t("catàleg no disponible") + ": " + catalog.errors.join(", ")) : null,
        ),

        h(
          "div",
          { className: "sr-block" },
          h("span", { className: "sr-legend" }, t("Nivells personalitzats")),
          h("p", { className: "sr-hint" }, t("Els nivells personalitzats s'afegeixen al catàleg; els rols els referencien.")),
          Object.keys(customLevels).map((name) => {
            const used = rolesFor(name);
            return h(
              "div",
              { className: "sr-row sr-row--wrap", key: name },
              h("span", null, used.length ? `${name} (${t("en ús")})` : name),
              h("select", {
                className: "sr-select",
                style: { colorScheme: theme.colorScheme },
                "aria-label": t("Catàleg de models") + ": " + name,
                value: routes.includes(customLevels[name]) ? customLevels[name] : "",
                onChange: (event) => { if (event.target.value) setCustomLevels({ ...customLevels, [name]: event.target.value }); },
              },
                h("option", { value: "" }, t("Tria un model anunciat")),
                modelGroups(catalog, theme.optionStyle),
              ),
              h("input", {
                "aria-label": t("Ruta del nivell") + ": " + name,
                className: "sr-input",
                list: "sr-route-options",
                spellCheck: false,
                value: customLevels[name] || "",
                placeholder: "provider/model",
                onChange: (event) => setCustomLevels({ ...customLevels, [name]: event.target.value }),
              }),
              effortSelect(name, customLevels[name]),
              verdictFor(name),
              h("button", {
                type: "button",
                className: "sr-btn",
                disabled: used.length > 0,
                title: used.length ? t("Nivell en ús per un rol; reassigna'l abans d'eliminar-lo.") + " " + used.join(", ") : "",
                "aria-label": t("Elimina el nivell") + " " + name,
                onClick: () => removeLevel(name),
              }, t("Elimina")),
            );
          }),
          h(
            "div",
            { className: "sr-row sr-row--wrap" },
            h("span", null, t("Nom")),
            h("input", {
              className: "sr-input",
              "aria-label": t("Nom del nivell"),
              maxLength: 64,
              value: levelName,
              placeholder: "nom",
              onChange: (event) => setLevelName(event.target.value),
            }),
            h("select", {
              className: "sr-select",
              style: { colorScheme: theme.colorScheme },
              "aria-label": t("Catàleg de models") + ": " + t("Nivell personalitzat"),
              value: routes.includes(levelRoute) ? levelRoute : "",
              onChange: (event) => { if (event.target.value) setLevelRoute(event.target.value); },
            },
              h("option", { value: "" }, t("Tria un model anunciat")),
              modelGroups(catalog, theme.optionStyle),
            ),
            h("input", {
              className: "sr-input",
              "aria-label": t("Ruta del nivell"),
              list: "sr-route-options",
              spellCheck: false,
              value: levelRoute,
              placeholder: "provider/model",
              onChange: (event) => setLevelRoute(event.target.value),
            }),
            h("button", {
              type: "button",
              className: "sr-btn",
              disabled: !!busy || !levelName.trim() || !!levelDraftProblem || !ROUTE_RE.test(levelRoute.trim()),
              onClick: addLevel,
            }, t("Afegeix nivell")),
          ),
          levelDraftProblem ? h("p", { className: "sr-hint sr-bad" }, levelDraftProblem) : null,
          customInvalid.length ? h("p", { className: "sr-hint sr-bad" }, t("Rutes no vàlides: ") + customInvalid.join(", ")) : null,
        ),

        h(
          "div",
          { className: "sr-block" },
          h("span", { className: "sr-legend" }, t("Rols")),
          h("p", { className: "sr-hint" }, t("Cada rol apunta a un nivell; l'eina subagent_route els accepta.")),
          Object.keys(roles).map((name) => h(
            "div",
            { className: "sr-row sr-row--wrap", key: name },
            h("span", null, name),
            h("select", {
              className: "sr-select",
              style: { colorScheme: theme.colorScheme },
              "aria-label": t("Nivell del rol") + ": " + name,
              value: availableLevels.includes(roles[name]) ? roles[name] : LEVELS[0],
              onChange: (event) => setRoles({ ...roles, [name]: event.target.value }),
            },
              availableLevels.map((level) => h("option", { key: level, value: level }, level)),
            ),
            h("button", {
              type: "button",
              className: "sr-btn",
              "aria-label": t("Elimina el rol") + " " + name,
              onClick: () => removeRole(name),
            }, t("Elimina")),
          )),
          h(
            "div",
            { className: "sr-row sr-row--wrap" },
            h("span", null, t("Nom")),
            h("input", {
              className: "sr-input",
              "aria-label": t("Nom del rol"),
              maxLength: 64,
              value: roleName,
              placeholder: "nom",
              onChange: (event) => setRoleName(event.target.value),
            }),
            h("select", {
              className: "sr-select",
              style: { colorScheme: theme.colorScheme },
              "aria-label": t("Nivell del rol"),
              value: safeRoleLevel,
              onChange: (event) => setRoleLevel(event.target.value),
            },
              availableLevels.map((level) => h("option", { key: level, value: level }, level)),
            ),
            h("button", {
              type: "button",
              className: "sr-btn",
              disabled: !!busy || !roleName.trim() || !!roleDraftProblem,
              onClick: addRole,
            }, t("Afegeix rol")),
          ),
          roleDraftProblem ? h("p", { className: "sr-hint sr-bad" }, roleDraftProblem) : null,
          rolesInvalid.length ? h("p", { className: "sr-hint sr-bad" }, t("Rols no vàlids: ") + rolesInvalid.join(", ")) : null,
        ),

        // Roles Agent Teams declares, read-only from its profile row. Importing
        // only grows this form's draft: Save validates it and writes it, a role
        // already in the draft keeps its level, and a Host without the route
        // renders no block at all.
        teams && !teamsError
          ? h(
              "div",
              { className: "sr-block", "data-subagent-routing-teams": "roles" },
              h(
                "div",
                { className: "sr-blockhead" },
                h("span", { className: "sr-legend" }, t("Rols d'Agent Teams")),
                teamNew.length
                  ? h(
                      "button",
                      {
                        type: "button",
                        className: "sr-btn",
                        disabled: !!busy,
                        title: t("Afegeix els rols descoberts a l'esborrany; el desat els valida."),
                        onClick: importTeamSuggestions,
                      },
                      t("Importa els suggerits"),
                    )
                  : null,
              ),
              h("p", { className: "sr-hint" }, teamsOriginLine),
              teamProfiles.length
                ? null
                : h("p", { className: "sr-hint sr-dim" }, t("Cap perfil d'Agent Teams configurat en aquest perfil.")),
              teamProfiles.length && !teamRows.length
                ? h("p", { className: "sr-hint sr-dim" }, t("Cap rol declarat als membres dels perfils d'Agent Teams."))
                : null,
              teamRows.map((row) => row.defined !== null
                ? h(
                    "div",
                    { className: "sr-row sr-row--wrap", key: row.name },
                    h("span", null, row.name),
                    h(
                      "span",
                      { className: "sr-pill", title: t("Ja és a l'esborrany; no es sobreescriu.") },
                      h("span", { className: "sr-dot sr-ok" }),
                      `${t("ja definit")} · ${row.defined}`,
                    ),
                  )
                : h(
                    "div",
                    { className: "sr-row sr-row--wrap", key: row.name },
                    h("span", { title: teamDeclaredIn(row) }, row.name),
                    h(
                      "select",
                      {
                        className: "sr-select",
                        style: { colorScheme: theme.colorScheme },
                        "aria-label": t("Nivell del rol") + ": " + row.name,
                        value: teamLevelOf(row),
                        onChange: (event) => setTeamPicks({ ...teamPicks, [row.name]: event.target.value }),
                      },
                      teamLevels.map((level) => h("option", { key: level, value: level }, level)),
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        className: "sr-btn",
                        disabled: !!busy || !teamLevels.includes(teamLevelOf(row)),
                        "aria-label": t("Importa el rol") + " " + row.name,
                        onClick: () => importTeamRole(row),
                      },
                      t("Importa"),
                    ),
                  )),
              teamSkipped.length
                ? h(
                    "div",
                    null,
                    h("span", { className: "sr-hint" }, t("Rols no importats")),
                    h(
                      "ul",
                      { className: "sr-list sr-dim" },
                      teamSkipped.map((row, index) => h(
                        "li",
                        { key: `${(row && row.profile) || ""}:${index}` },
                        `${(row && row.profile) || t("perfil")} · ${(row && row.role) || t("sense rol")} — ${teamSkipReason(row && row.reason)}`,
                      )),
                    ),
                  )
                : null,
            )
          : null,

        // Routed rosters: the same plans subagent_team_plan compiles, read-only.
        // The server decides the route; this block only shows it.
        teamPlans.length
          ? h(
              "div",
              { className: "sr-block", "data-subagent-routing-teams": "plans" },
              h("div", { className: "sr-blockhead" },
                h("span", { className: "sr-legend" }, t("Rutes dels equips"))),
              h("p", { className: "sr-hint" }, t("Llegit de la configuració.")),
              teamPlans.map((plan) => h(
                "div",
                { key: plan.profile, className: "sr-block" },
                h("div", { className: "sr-blockhead" },
                  h("span", { className: "sr-hint" }, plan.profile + " · " + (Array.isArray(plan.members) ? plan.members.length : 0) + " " + t("membres")),
                  h("button", {
                    type: "button",
                    className: "sr-btn",
                    disabled: !!busy || !opts.manageTeams,
                    title: opts.manageTeams ? "" : t("Activa «Permet escriure les rutes als equips» per escriure-les."),
                    "aria-label": t("Aplica les rutes") + ": " + plan.profile,
                    onClick: () => applyTeamRoutes(plan.profile),
                  }, t("Aplica les rutes"))),
                (Array.isArray(plan.members) ? plan.members : []).map((member) => h(
                  "div",
                  { className: "sr-row sr-row--wrap", key: member.name },
                  h("span", null, member.name),
                  h("span", { className: "sr-dim" }, member.role || "—"),
                  h("span", { className: "sr-pill" }, member.level || "—"),
                  h("span", { className: "sr-dim" }, member.route || t("hereta el pare")),
                  h("span", { className: "sr-hint sr-dim" }, t(TEAM_ROUTE_SOURCE[member.source] || "ruta suggerida")),
                )),
                (Array.isArray(plan.warnings) ? plan.warnings : []).length
                  ? h("p", { className: "sr-hint sr-warn" }, plan.warnings.map((warning) => warning.member + ": " + warning.detail).join(" · "))
                  : null,
              )),
            )
          : null,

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
                      style: { colorScheme: theme.colorScheme },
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
            h("input", { type: "checkbox", checked: opts.potetoMode, onChange: (e) => setOpts({ ...opts, potetoMode: e.target.checked }) }),
            t("Serveix la skill poteto mode"),
          ),
          h(
            "label",
            { className: "sr-check" },
            h("input", { type: "checkbox", checked: opts.manageGate, onChange: (e) => setOpts({ ...opts, manageGate: e.target.checked }) }),
            t("Permet escriure el gate de models"),
          ),
          h(
            "label",
            { className: "sr-check" },
            h("input", { type: "checkbox", checked: opts.manageTeams, onChange: (e) => setOpts({ ...opts, manageTeams: e.target.checked }) }),
            t("Permet escriure les rutes als equips"),
          ),
        ),

        h(
          "div",
          { className: "sr-block" },
          h("span", { className: "sr-legend" }, t("Gate del perfil (no acredita permisos de sessió)")),
          h("p", { className: "sr-hint" }, `${gateLine}${gateNote}${gateHint}`),
          h(
            "div",
            { className: "sr-actions" },
            h(
              "button",
              { type: "button", className: "sr-btn", disabled: !!busy || blocked || !opts.manageGate, onClick: applyGate, title: opts.manageGate ? "" : t("Activa «Permet escriure el gate de models» per aplicar-lo des d'aquí.") },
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
                (verification.results || []).map((row) => {
                  const status = verificationState(row);
                  return h(
                    "li",
                    { key: row.level, className: status.className },
                    `${status.marker} ${row.level} ${row.route} — ${reasonText(row.reason)}`,
                  );
                }),
              ),
            )
          : null,

        h(
          "div",
          { className: "sr-actions" },
          h("button", { type: "button", className: "sr-btn sr-btn--primary", disabled: !!busy || blocked, onClick: save }, busy === "save" ? t("Desant…") : t("Desa")),
          h("button", { type: "button", className: "sr-btn", disabled: !!busy, onClick: reset }, t("Descartar els meus canvis")),
          h("button", { type: "button", className: "sr-btn", disabled: !!busy, onClick: load }, t("Actualitza el catàleg")),
        ),

        error ? h("p", { className: "sr-note sr-bad", role: "alert" }, error) : null,
        note && !error ? h("p", { className: "sr-note sr-ok", role: "status" }, note) : null,
      );
    }

    ConfigPage.test = {
      teamImportRows,
      teamImportLevels,
      rolesWithTeamRole,
      rolesWithTeamSuggestions,
      teamSkipReason,
      TEAMS_SOURCE,
      TEAMS_URL,
    };

    function apply(ctx) {
      ensureStyle();
      ctx.effect(() => ctx.locale.register("subagentRouting", { en: EN, ca: {} }), "subagent-routing:copy");
      boundTranslate = ctx.locale.bind("subagentRouting");

      // The capability report is reachable from the console and from a capture
      // script: a Host that cannot mount any surface leaves a trace, not a blank
      // page. (A window that refuses the write is not worth failing over.)
      if (typeof window !== "undefined") {
        try { window.__dshSubagentRouting = slotReport; } catch { /* frozen window */ }
      }

      // Composer indicator: the conversation package declares the slot, so a
      // Host without it (or with a composer takeover) costs this registration
      // only. mountSlot waits for the declaration where the Host can, and falls
      // back to a plain registration where ctx.slots.inject does not exist.
      ctx.effect(() => mountSlot(ctx, INDICATOR_SLOT, { id: INDICATOR_ID, order: INDICATOR_ORDER }, RoutingIndicator), "subagent-routing:indicator");

      // A settings write in this page, or a window regaining focus after one
      // elsewhere, re-reads the routes without polling.
      ctx.effect(() => {
        if (typeof window === "undefined" || typeof window.addEventListener !== "function") return () => {};
        const refresh = () => { void loadIndicator(); };
        window.addEventListener(ROUTING_EVENT, refresh);
        window.addEventListener("focus", refresh);
        return () => {
          window.removeEventListener(ROUTING_EVENT, refresh);
          window.removeEventListener("focus", refresh);
        };
      }, "subagent-routing:indicator-refresh");

      // The same page in four placements: the plugin row and the bundle page (the
      // legacy pair, which also mounts on the register-only Host generation), plus
      // the Plugins-list card and a Settings section of its own. Those two are
      // declared lazily by the settings shell, so only a Host with slots.inject
      // can receive them: the 0.2.1-rc.2 generation that has no inject predates
      // both cards. A Host that declares none of them loses that mount only, and
      // mountSlot records which ones mounted, were skipped or failed.
      const pageMounts = [
        ["plugins.row.config", { key: ROW_KEY }],
        ["plugins.bundle.config", { key: BUNDLE_KEY }],
      ];
      if (ctx.slots && typeof ctx.slots.inject === "function") {
        pageMounts.push(
          ["settings.plugin.item", { id: PAGE_ID, key: PAGE_ID, order: 40 }],
          ["settings.section", { id: SECTION_ID, order: 60, label: () => t("Routing de subagents"), locale: "subagentRouting" }],
        );
      }
      for (const [slot, options] of pageMounts) {
        ctx.effect(() => mountSlot(ctx, slot, options, ConfigPage), `subagent-routing:config-page:${slot}`);
      }
    }

    return { inject: ["slots", "locale"], apply };
  },
});
