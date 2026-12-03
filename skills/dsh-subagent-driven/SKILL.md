# dsh-subagent-driven

Routing de models en tres nivells per a treball d'agents de DeepSeek Harness. El principi central:

> **Gasta el pressupost de raonament en decisions, no en lectures de fitxer ni plumbing repetitiu.**

## Models preferits (per ordre de preferència)

| Nivell | Model | Cost | Per a què |
|--------|-------|------|-----------|
| **Flash** | DeepSeek V4.1 Flash | Baix / volum | Exploració de repo, edicions simples, tests, boilerplate, subagents repetitius |
| **Strong** | DeepSeek V4 Pro | Mitjà | Refactors multi-fitxer, bugs subtils, trade-offs de disseny, planning |
| **Premium** | Kimi K3 (`kimi-k3`) | Alt / selectiu | Planning crític, review final, segona opinió, problemes encallats |

## Flux de treball per defecte

1. **Plan amb Strong** → DeepSeek V4 Pro: pla curt d'implementació, fitxers afectats, invariants, tests, punts de rollback.
2. **Implementa amb Flash** → DeepSeek V4.1 Flash: canvis acotats, exploració, reparació iterativa de tests. Cada subtasca estreta.
3. **Executa checks reals** → tests, type checks, lint. Un "sembla bé" del model NO valida res.
4. **Revisa amb Strong** → DeepSeek V4 Pro: revisa el diff, canvis de comportament i camins sensibles a seguretat.
5. **Escala només si cal** → Kimi K3 per a problemes no resolts, migracions d'alt risc o segona opinió final.

## Taula de routing activa

Aquesta taula la genera el plugin `@aleixrocal/dsh-subagent-routing` a partir de la configuració viva del perfil:

<!-- ROUTING_TABLE -->

## Regles de selecció per subagent

Quan deleguis a un subagent (`subagent` / `subagent_fork`), tria el seu model segons la feina:

- **Exploració / cerca / edicions mecàniques** → Flash.
- **Diagnosi de bug difícil / refactor / disseny** → Strong.
- **Review independent / decisió d'alt impacte / segona opinió** → Premium.

Pots demanar la ruta configurada a l'eina `subagent_route` amb el tipus de tasca (`explore`, `implement`, `test`, `refactor`, `debug`, `plan`, `review`, `migrate`) **o** amb un rol amb nom (`role`); no passis mai `kind` i `role` alhora. Un rol és un nom que apunta a un nivell (fix o personalitzat): `subagent_route` el resol a la mateixa ruta. No dedueix permisos de sessió a partir del gate del perfil: consulta `list_subagent_models` per confirmar-los.

`subagent_route` també retorna `reasoning_effort` (o `null` quan el nivell no en fixa cap). Passa'l sempre que no sigui `null`, juntament amb `provider` i `model`, al camp `reasoning_effort` de `subagent`, `subagent_fork` i `agent_teams_add_member`. `null` vol dir «el valor per defecte del model» i llavors no cal passar-lo.`

## Agent Teams: el model de cada membre

Un membre d'Agent Teams **hereta la ruta del pare** si no rep cap model explícit: crear l'equip no consulta aquesta taula. Perquè el routing arribi de veritat, calen dues passes:

1. Demanar la ruta a `subagent_route` amb el tipus de feina del membre.
2. Passar `provider`, `model` i el `reasoning_effort` retornat (si no és `null`) explícits a `agent_teams_add_member`, o a cada `plan.members` si l'equip es crea amb el pla.

| Rol habitual del membre | Tipus de feina | Nivell |
|---|---|---|
| explorador, investigador | `explore` | flash |
| implementador, reparador | `implement` | flash |
| qui escriu o arregla tests | `test` | flash |
| dissenyador del pla | `plan` | strong |
| depurador de bugs subtils | `debug` | strong |
| revisor, segona opinió | `review` | premium |

`subagent_route` retorna `permitted: "unknown"` quan no pot acreditar els permisos de la sessió. Consulta `list_subagent_models` amb el proveïdor per comprovar la ruta exacta abans de passar-la al membre. Aquesta eina filtra per autorització: no és el catàleg complet del selector del plugin. Si no pots confirmar la ruta, deixa el membre amb el model del pare i digues-ho a l'informe.

## Pla d'equip amb Agent Teams

L'eina **subagent_team_plan** compila el pla sencer a partir d'aquesta taula: un membre per rol amb provider, model i reasoning_effort, el DAG de feina per a agent_teams_create amb approval "required", i les tasques de quality gate per a agent_teams_create_task. Passa-hi team i, o bé members, o bé profile (un perfil llegible de la fila agent-teams).

Les tasques de quality gate porten ids locals. Després de create, cada id local és el seed_id de la tasca creada, i aquest task_id és el que va a dependencies, reviewedTaskId i sourceTaskId. Ordre: compila el pla, crea l'equip en estat staged, crea les tasques de quality gate, presenta el pla i espera l'aprovació. No aprovis mai el teu propi pla.

Amb **potetoMode** actiu, la skill **dsh-poteto-mode** afegeix el mètode complet: tria de playbook, pla strong, implementació flash en unitats verificables, verificació sobre l'artefacte real i review premium.

## Configuració

El plugin és la font de veritat d'aquesta taula; la skill només la llegeix.

- **Menú:** Settings → Plugins → Plugin configuration → **Subagent routing**. Canvia els tres nivells, els presets per tipus de tasca i els interruptors; el botó *Aplica al gate* escriu la política de subagents del perfil (si està permès).
- **Comanda:** `/dsh-subagent-routing` mostra l'estat; admet `presets`, `verify` (comprova les rutes contra el catàleg viu), `set <nivell> <provider/model>`, `role <nom> <nivell>`, `gate` i `reset`.
- Els canvis de configuració del plugin s'apliquen de seguida; els del **gate** de subagents, només a sessions noves.

## Regla d'or

- **No** usis Kimi K3 (premium) per a cada crida de terminal o canvi trivial.
- **Escala** només després d'una passada barata fallida o incerta.
- **Kimi K3 (`kimi-k3`): la retenció zero no està verificada per a aquest id** en aquesta instal·lació. Tracta'l com a no-ZDR: no l'usis per a secrets ni codi estrictament confidencial. DeepSeek V4.1 Flash i V4 Pro sí que estan declarats com a ZDR.
- **No** fiquis codi confidencial a cap model sense verificar-ne la política de retenció.

## Disponibilitat real a DSH

Un subagent **no pot triar qualsevol model del catàleg**: només les rutes permeses per la política de la sessió.

- La política és la fila `subagent-model-selection-settings` (`{ enabled, allowedModels }`), equivalent a **Settings → Subagents → Model selection**. El plugin la llegeix del registre de settings del perfil (el namespace és l'id de la fila) i, si cal, del servei viu o de la fila composta.
- Sense política activa, l'única ruta permesa és la del **agent pare**; un `subagent` amb una altra ruta falla amb `child LLM route "…" is not allowed for this Session`.
- **Aplica només a sessions noves.** Canviar-la no afecta la sessió en curs.
- Comprovació: `list_subagent_models` **sense arguments només llista els proveïdors autoritzats** (`provider — nom`); per veure les rutes permeses cal cridar-la amb `provider`, i llavors retorna els models permesos d'aquell proveïdor (`provider/model — nom`). Si el model que vols no hi surt, la política encara no l'inclou.

Detalls complets de preus, límits i política de retenció: [REFERENCE.md](REFERENCE.md).
