# REFERENCE — Regles completes de routing de models

> Dades verificades contra el catàleg viu `https://opencode.ai/inference/go/v1/models` (consultat el 2026-11-25). Revisa'l abans de decisions que depenguin de preus o límits.

## Els 3 models preferits (IDs i fets verificats)

| Nivell | Model | ID exacte | Preu $/M tok (in/out) | Allowance mensual Go | ZDR (0 retenció) | Entrenament |
|--------|-------|-----------|------------------------|----------------------|------------------|-------------|
| 🟢 Flash | DeepSeek V4.1 Flash | `deepseek-v4.1-flash` | 0.15 / 0.60 | $100 | ✅ sí | No |
| 🟡 Strong | DeepSeek V4 Pro | `deepseek-v4-pro` | 0.66 / 1.98 | $15 | ✅ sí | No |
| 🔴 Premium | Kimi K3 | `kimi-k3` | 2.00 / 10.00 * | $60 | ❓ verificar | No |

### Regles de límit (política oficial Go)

- **Finestra 5 hores** = 20% de l'allowance mensual del model.
- **Finestra setmanal** = 50%.
- **Límit mensual** = 100%.

| Model | 5h (20%) | Setmanal (50%) | Mensual |
|-------|----------|----------------|---------|
| DeepSeek V4.1 Flash | $20 | $50 | $100 |
| DeepSeek V4 Pro | $3 | $7.50 | $15 |
| Kimi K3 | $12 | $30 | $60 |

## Taula de routing per tasca

| Escenari | Començar amb | Escalar a | Checkpoint pràctic |
|----------|--------------|-----------|--------------------|
| Explorar un repo desconegut | DeepSeek V4.1 Flash | DeepSeek V4 Pro | Identifica punts d'entrada i dependències? |
| Bug petit o canvi de config | DeepSeek V4.1 Flash | DeepSeek V4 Pro | Els tests reprodueixen i resolen el problema? |
| Afegir tests unitaris | DeepSeek V4.1 Flash | DeepSeek V4 Pro | Els casos límit i assercions són significatius? |
| Refactor gran | V4 Pro (pla) + Flash (edits) | Kimi K3 (review) | Es preserven interfícies públiques i tests? |
| Decisió d'arquitectura | DeepSeek V4 Pro | Un segon model strong/premium | Restriccions, alternatives i modes de fallada explícits? |
| Pipeline multi-agent | Flash (subagents) | Strong (checkpoints) | Eines, tokens i retries acotats? |
| Canvi sensible a seguretat | Strong (disseny + review) | Review independent + eines reals | Autorització i flux de dades verificats independentment? |

## Nivells personalitzats i rols

A més dels tres nivells fixos, el plugin admet **nivells personalitzats** (`customLevels`) i **rols amb nom** (`roles`), dos mapes ordenats que no toquen els presets per tipus de tasca:

- `customLevels` — nom → `provider/model`, additiu als tres de sempre; aquests no es poden renunciar ni reanomenar.
- `roles` — nom de rol → nom de nivell (fix o personalitzat). Un rol és un àlies que selecciona un preset de routing.
- `efforts` — nom de nivell → id d'esforç de raonament (`[a-z0-9][a-z0-9_-]{0,31}`); un valor buit vol dir el valor per defecte del model. El selector de la pàgina ofereix els esforços que anuncia el model triat i marca com a `no verificat` un esforç desat que el model ja no anunciï.

L'eina `subagent_route` accepta `kind` **o** `role` (mai tots dos). Amb `role` resol el nom al nivell i retorna la ruta. Les tres seccions (`customLevels`, `roles`, `efforts`) es desen per **reemplaçament complet**: una clau omesa s'esborra, i `{}` buida tota la secció, de manera que la supressió persisteix després de reiniciar encara que `cordis.patch.yml` declarés la clau. L'API rebutja amb `400` qualsevol edició que deixi un rol o un esforç penjat (`dangling-level-reference`), esborri un nivell en ús (`level-in-use`), usi noms reservats/col·lidint (`invalid-name`), rutes mal formades (`malformed-route`) o un id d'esforç insegur (`invalid-effort`). Els noms només admeten minúscules, guions i guions baixos; `__proto__` i semblants queden exclosos.

Els rols també es poden importar de la configuració d'Agent Teams en lloc d'escriure'ls a mà. El plugin llegeix, només de lectura, la fila `agent-teams` del perfil (`profiles.<nom>.members[].role`), en normalitza els noms a ids vàlids del plugin i en suggereix un nivell per paraules clau; `roles` ho llista i `import [<rol> <nivell>]` ho desa, i el bloc *Rols d'Agent Teams* de la pàgina afegeix els rols a l'esborrany perquè el desat existent els validi. `subagent_route({ role })` resol igualment qualsevol rol ja desat. Si no hi ha cap fila llegible, la llista queda buida i es reporta: els rols no s'inventen mai.

## Política de retenció i confidencialitat

- **DeepSeek V4.1 Flash i V4 Pro** → `zdr: true` (retenció 0 dies), `training: false`. Apte per a codi confidencial, subjecte a la teva pròpia revisió.
- **Kimi K3** (`kimi-k3`) → `training: false`; la retenció zero **no està verificada per a aquest id** en aquesta instal·lació. Tracta'l com a no-ZDR: no l'usis per a secrets ni codi estrictament confidencial.
- **Muse Spark / Iceman Contributor** → `training: true`. Prohibit per a codi propietari.
- **Regla general:** restringeix secrets i codi propietari sempre, independentment del model. "0 dies" és una declaració del proveïdor, no una garantia legal.

## Què fer si s'esgota un límit

1. Comprova l'ús a la consola OpenCode.
2. Espera que es recuperi la finestra (5h / setmanal).
3. Canvia a un altre model o proveïdor disponible.
4. Activa **Extra Usage** (pay-as-you-go) només amb crèdit finançat i vigilància de facturació.

## Com comprovar el catàleg viu

- Dins OpenCode: `/models` i `/connect`.
- Endpoint programàtic: `https://opencode.ai/inference/go/v1/models`
- Dins DSH: `/dsh-subagent-routing verify`, o el botó *Actualitza el catàleg* de la pàgina del plugin.

## Nota sobre DeepSeek Harness

El routing és una decisió, però la selecció real té tres panys que cal obrir:

1. **El model ha d'existir** al proveïdor configurat (`llm-pi-ai` → `opencode-go`). En aquesta instal·lació: `deepseek-v4-pro`, `deepseek-v4.1-flash`, `glm-5.3-flash`, `kimi-k3`.
2. **La sessió ha de permetre la ruta.** La política `subagent-model-selection-settings` (`{ enabled, allowedModels }`) limita què pot triar un subagent; sense política, només es permet la ruta del pare. S'activa a **Settings → Subagents → Model selection** i **aplica només a sessions noves**.
3. **La ruta s'ha de passar.** Ni `subagent` ni `agent_teams_add_member` consulten aquesta taula: un fill sense `provider`/`model` explícits hereta la ruta del pare. `subagent_route` retorna la ruta configurada amb `permitted: "unknown"`: el gate del perfil no acredita l’autorització de la sessió. Retorna també `reasoning_effort` (o `null`), que s'ha de passar a la crida quan no sigui `null`. Comprova-la amb `list_subagent_models` abans de demanar una ruta explícita.

Comprovació: `list_subagent_models` **no retorna les rutes permeses directament**. Sense arguments només llista els proveïdors autoritzats (`provider — nom`); amb `provider` retorna els models permesos d'aquell proveïdor (`provider/model — nom`), que és la llista que has de comparar amb la taula; amb `provider` i `model` retorna aquell model i els seus esforços de raonament. Si el model que vols no surt a la llista del proveïdor, la política encara no l'inclou.

`glm-5.3-flash` està declarat pel proveïdor però normalment **no** és a la política: si el tries per a un subagent, la crida falla.

* Els preus de la fila Premium corresponen a la variant `kimi-k3.1-pro` del catàleg OpenCode consultat el 2026-11-25; el id declarat en aquesta instal·lació és `kimi-k3`, així que revisa el preu abans de decisions de cost.
