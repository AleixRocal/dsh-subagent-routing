<p align="center">
  <img src="assets/icon.svg" width="72" height="72" alt="Icona del plugin: tres nivells connectats a una mateixa ruta">
</p>

# @aleixrocal/dsh-subagent-routing

<p align="center">
  <a href="README.md">English</a> · <a href="README-ca.md"><b>Català</b></a> · <a href="README-zh.md">中文</a>
</p>

<p align="center">
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/AleixRocal/dsh-subagent-routing/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/AleixRocal/dsh-subagent-routing?sort=semver&label=release&display_name=tag"></a>
  <a href="https://www.npmjs.com/package/@aleixrocal/dsh-subagent-routing"><img alt="npm version" src="https://img.shields.io/npm/v/@aleixrocal/dsh-subagent-routing"></a>
  <a href="https://www.npmjs.com/package/@aleixrocal/dsh-subagent-routing"><img alt="Descarregues npm per setmana" src="https://img.shields.io/npm/dw/@aleixrocal/dsh-subagent-routing?label=desc%C3%A0rregues%2Fsetmana"></a>
  <a href="https://www.npmjs.com/package/@aleixrocal/dsh-subagent-routing"><img alt="Descarregues npm al mes" src="https://img.shields.io/npm/dm/@aleixrocal/dsh-subagent-routing?label=desc%C3%A0rregues%2Fmes"></a>
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/stargazers"><img alt="Estrelles de GitHub" src="https://img.shields.io/github/stars/AleixRocal/dsh-subagent-routing"></a>
  <a href="LICENSE"><img alt="Llicència MIT" src="https://img.shields.io/github/license/AleixRocal/dsh-subagent-routing"></a>
  <img alt="Node 22 o superior" src="https://img.shields.io/badge/node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white">
  <img alt="Plugin de DeepSeek Harness" src="https://img.shields.io/static/v1?label=DSH&message=plugin&color=8957e5">
</p>

<p align="center"><b>Tria amb quin model corre cada subagent, i comprova que la sessió ho permet.</b></p>

`@aleixrocal/dsh-subagent-routing` manté l'elecció de model en una sola taula: vuit tipus de tasca, tres nivells (`flash`, `strong`, `premium`) i un esforç de raonament per nivell. El plugin serveix aquesta taula a l'agent com a skill, com a comanda i com a eines `subagent_route` i `subagent_team_plan`, i ofereix una pàgina de configuració a *Settings → Plugins*, i una entrada pròpia a la barra lateral de Settings, per editar-la.

- La skill `dsh-subagent-driven` porta la taula generada des de la configuració viva, reconstruïda cada vegada que la skill es carrega.
- `/dsh-subagent-routing` mostra l'estat, llista els presets, verifica les rutes contra el catàleg del proveïdor i fixa un nivell.
- `subagent_route` retorna el nivell, el `provider/model` i l'esforç d'un tipus de tasca. Respon `permitted: "unknown"` perquè l'autorització de sessió és una altra pregunta.
- `subagent_team_plan` compila un pla d'Agent Teams amb una ruta per membre, un DAG de feina i tasques de quality gate; valida els contractes i no l'aprova mai.
- La pàgina de configuració edita els nivells, els presets, els esforços i els interruptors, i pot escriure la taula completa al gate de subagents.

## Documentació i desenvolupament

| Guia | Què cobreix |
|---|---|
| [Ús](https://github.com/AleixRocal/dsh-subagent-routing/blob/main/docs/usage.md) | Arquitectura i superfícies, configuració del routing, rols i plans d'Agent Teams, poteto mode i límits |
| [Manteniment](https://github.com/AleixRocal/dsh-subagent-routing/blob/main/docs/maintenance.md) | Compatibilitat amb DSH, publicació i release, el gate de CI, sincronització de fitxers i fluxos de treball, actualitzacions |
| [Verificació](https://github.com/AleixRocal/dsh-subagent-routing/blob/main/docs/verification.md) | Comprovacions offline, de composició, de runtime real i de GUI; perfils temporals; què proven els tests i què no |
| [Desenvolupament](https://github.com/AleixRocal/dsh-subagent-routing/blob/main/docs/development.md) | Mapa de mòduls, flux de configuració, contracte d'eines de DSH 0.3, slots del client, afegir nivells/esforços/tipus i proves |

Aquestes quatre guies són documentació en anglès del repositori i no formen part del tarball de npm. [CONTRIBUTING.md](https://github.com/AleixRocal/dsh-subagent-routing/blob/main/CONTRIBUTING.md) és el flux humà; [AGENTS.md](https://github.com/AleixRocal/dsh-subagent-routing/blob/main/AGENTS.md) conté les invariants per a agents.

![Pàgina de configuració amb el routing activat](docs/images/en/settings-panel.png)

<sub>Captura en directe de dsh-subagent-routing 0.6.0 a DeepSeek Harness 0.3.0-rc.4 Web, amb la interfície en anglès. *Settings → Subagent routing* amb el routing activat: les tres files de nivell amb els selectors de model i d'esforç de raonament, desades com a `low`, `high` i `high`. Totes les captures d'aquest README surten, amb què mostra cadascuna, a [docs/images/MANIFEST.md](docs/images/MANIFEST.md).</sub>

## Nivell de pensament

Cada nivell porta un esforç de raonament opcional. El catàleg anuncia `off`, `low`, `high` i `max` per a `opencode-go/deepseek-v4.1-flash`, i el selector d'aquella pàgina llista el valor per defecte del model, `low`, `high` i `max`. El plugin desa l'id, no l'etiqueta. A la pàgina de dalt els tres nivells es van desar com a `low`, `high` i `high`, i `GET /api/subagent-routing/config` els torna a llegir:

```json
{ "enabled": true, "efforts": { "flash": "low", "strong": "high", "premium": "high" } }
```

Això és el que escriu el botó *Desa* a `~/.local/state/dsh-subagent-routing/settings.json`, per sobre de la fila declarada a `cordis.patch.yml`. L'esforç arriba a qui crida en tres llocs: `reasoning_effort` al resultat de `subagent_route`, una columna Effort a la taula generada de la skill, i l'ajut del menú del compositor (`opencode-go/deepseek-v4.1-flash · low`). Passar-lo al model és feina de qui crida, i el plugin no verifica que el model l'accepti: `verify` només comprova rutes.

![Selectors d'esforç per nivell](docs/images/en/settings-efforts.png)

<sub>Captura en directe, interfície en anglès: la mateixa pàgina baixada fins a *Routes per level*, on cada fila de model mostra l'esforç desat i els ids que el host anuncia.</sub>

## Instal·lació

### Des del codi

```bash
git clone https://github.com/AleixRocal/dsh-subagent-routing.git
# Linux i macOS
dsh plugin --profile <perfil> add link:/ruta/al/clone
# Windows
dsh plugin --profile <perfil> add link:C:/Users/<usuari>/pluguins_dsh/dsh-subagent-routing
```

`dsh plugin` passa els arguments a pnpm dins del directori del perfil, així que l'especificador `link:` deixa una dependència que apunta al checkout i els canvis al codi es veuen sense reinstal·lar. Comprova que el bundle surt a `dsh.profile.bundles` del perfil (afegeix-hi `@aleixrocal/dsh-subagent-routing` si no hi és) i obre una **sessió nova** perquè es componin la comanda, la skill i la pàgina.

![Pàgina de plugins instal·lats](docs/images/en/plugins-installed.png)

<sub>Captura en directe, interfície en anglès: *Plugins → Installed plugins* al mateix host, amb la fila Subagent routing al costat d'AgentTeams.</sub>

### Des d'npm

El paquet és a npm com a [`@aleixrocal/dsh-subagent-routing`](https://www.npmjs.com/package/@aleixrocal/dsh-subagent-routing), i les insígnies de dalt en llegeixen la versió i les descàrregues directament del registre:

```bash
dsh plugin --profile <perfil> add @aleixrocal/dsh-subagent-routing
```

Requisits: DeepSeek Harness `0.3.0-rc.4` o `0.4.0-rc.1` (verificat en tots dos; el manifest declara `engines.dsh: "^0.3.0-rc.4 || ^0.4.0-rc.1"`) amb els serveis `skills`, `commands` i `webServer` (les eines `subagent_route` i `subagent_team_plan` s'afegeixen si hi ha `tools`), i Node ≥ 22. Verificat amb Agent Teams `0.1.34`. El plugin no té dependències de runtime ni cap pas de build.

## Taula de routing

| Tipus de tasca (`kind`) | Què inclou | Nivell | Ruta |
|---|---|---|---|
| `explore` | explorar el repo, cerca, lectura | `flash` | `opencode-go/deepseek-v4.1-flash` |
| `implement` | edició mecànica acotada | `flash` | `opencode-go/deepseek-v4.1-flash` |
| `test` | escriure o reparar tests | `flash` | `opencode-go/deepseek-v4.1-flash` |
| `refactor` | refactor de diversos fitxers | `strong` | `opencode-go/deepseek-v4-pro` |
| `debug` | bug subtil o causa desconeguda | `strong` | `opencode-go/deepseek-v4-pro` |
| `plan` | planning i disseny | `strong` | `opencode-go/deepseek-v4-pro` |
| `review` | review de diff o decisió crítica | `premium` | `opencode-go/kimi-k3` |
| `migrate` | migració d'alt risc o segona opinió | `premium` | `opencode-go/kimi-k3` |

I els tres nivells:

| Nivell | Model per defecte | Cost | Quan surt a compte |
|---|---|---|---|
| `flash` | DeepSeek V4.1 Flash | baix, segons volum | exploració, edicions mecàniques, tests |
| `strong` | DeepSeek V4 Pro | mitjà | refactors, bugs subtils, planning |
| `premium` | Kimi K3 | alt, selectiu | revisió final, segona opinió, problemes encallats |

Aquesta és la configuració per defecte, la que declara `cordis.patch.yml`. La que mana és la viva: canviar un nivell canvia la ruta de tots els tipus que el fan servir, i la taula de la skill es regenera quan la skill es carrega.

![Presets per tipus de tasca](docs/images/en/settings-presets.png)

<sub>Captura en directe, interfície en anglès: la taula *Presets per task kind* de la pàgina de configuració, cada tipus apuntant a un dels tres nivells.</sub>

## Pàgina de configuració

| Control | Què fa |
|---|---|
| Rutes per nivell | El `provider/model` de `flash`, `strong` i `premium`, i l'esforç de raonament de cadascun |
| Nivells personalitzats | Afegeix un nom i una ruta, edita la ruta o elimina el nivell quan cap rol el fa servir |
| Rols | Afegeix un nom, apunta'l a un nivell fix o personalitzat, canvia el nivell o elimina el rol |
| Presets per tipus de tasca | Quin nivell toca a explore, implement, test, refactor, debug, plan, review i migrate |
| Serveix la taula a la skill, la comanda i l'eina | Si responen amb la taula o es queden neutres |
| Genera la taula dins de la skill | Si la skill incrusta la taula generada quan es carrega |
| Serveix la skill poteto mode | Si el proveïdor també llista `dsh-poteto-mode`, el resum de poteto amb routing |
| Permet escriure les rutes als equips | Si *Aplica les rutes* pot escriure `provider`, `model` i esforç a la fila `agent-teams` |
| Permet escriure el gate de models | Si *Apply to the gate* pot tocar la política de subagents del perfil |
| Idioma | `Automàtic` segueix l'idioma de la interfície de DSH; `Català` i `English` només forcen el text d'aquesta pàgina |

Els selectors de ruta mantenen tots els models del catàleg i accepten rutes escrites a mà, ids amb barres inclosos (`custom/org/model`). *Desa* persisteix els dos mapes complets; *Apply to the gate* inclou les rutes fixes i les personalitzades sense duplicats.

L'idioma es desa amb la resta de la configuració (`language`: `auto`, `ca` o `en`). `auto` segueix l'idioma de DSH al qual la pàgina està enllaçada; `ca` força el text font català i `en` serveix la còpia anglesa que porta el panell, amb retorn al català per a qualsevol cadena que no tradueixi. L'elecció només afecta aquesta pàgina: la comanda continua imprimint en català i la resta de la interfície de DSH no es toca. La pàgina es repinta tan bon punt canvia el selector; l'elecció s'escriu quan es desa la configuració. Un valor desat absent o desconegut es llegeix com a `auto`; un POST que n'anomeni qualsevol altre es rebutja amb `invalid-language`.

La mateixa pàgina es munta en tres llocs: `plugins.row.config` (la configuració enganxada a la fila del plugin a la llista de Plugins), `plugins.bundle.config` (la pàgina del bundle) i `settings.section` (una secció pròpia a la barra lateral de Settings, etiquetada *Subagent routing* i ordenada amb les altres seccions). Tots els muntatges de slots passen per `mountSlot`: quan el host ofereix `slots.inject`, el registre s'ajorna fins que aquell slot es declara, i un slot que el host no declara mai simplement no es renderitza. La pàgina publica l'informe de muntatge a `window.__dshSubagentRouting` (`mounted`, `skipped`, `failures`): una superfície es registra com a muntada tan bon punt `inject` (o un `register` directe) l'accepta, i com a omesa només quan `slots.inject` o el seu callback de registre llança; sense `slots.inject`, un error de `register` directe es registra a `failures`. La insígnia del compositor es munta a part, a `conversation.input.left`. DSH ja no té l'espai `settings.plugin.item`, així que la pàgina no l'usa.

Un desament substitueix el fitxer de sobreescriptures de manera atòmica. Si falla l'escriptura o la substitució, el contingut anterior es manté i l'API respon amb un error; la pàgina no anuncia «Desat». Només `ENOENT` inicialitza una configuració buida, i els errors de lectura (`EACCES`, `EIO`), un directori al lloc del fitxer, JSON invàlid o un valor JSON que no sigui objecte bloquegen la lectura i el merge sense sobreescriure dades desconegudes. *Descarta els meus canvis* esborra el fitxer; el directori es pot canviar amb `DSH_SUBAGENT_ROUTING_STATE`.

![Opcions i gate del perfil](docs/images/en/settings-options.png)

<sub>Captura en directe, interfície en anglès: els interruptors d'opcions i el bloc del gate del perfil a la mateixa pàgina.</sub>

![Verificació de rutes contra el catàleg viu](docs/images/en/settings-verification.png)

<sub>Captura en directe, interfície en anglès: el bloc *Verification*, on es comproven les tres rutes contra el catàleg que el host anuncia.</sub>

`verify` distingeix les rutes anunciades (`✓`), els models que falten del catàleg anunciat (`✗`, sense descartar una consulta exacta) i els proveïdors o catàlegs que no es poden verificar (`?`). Cap d'aquests resultats no acredita permisos de sessió.

## Nivells personalitzats i rols

A més dels tres nivells fixos, pots declarar nivells personalitzats (`customLevels`) i rols amb nom (`roles`) que hi apunten. Són dos mapes ordenats, separats dels presets per tipus de tasca:

- `customLevels` assigna un nom a un `provider/model` i afegeix nivells als tres de sèrie. Un nivell personalitzat s'elimina ometent-lo, quan cap rol ni cap esforç no el nomena.
- `roles` assigna un nom de rol a un nom de nivell, de manera que un sol nom selecciona un preset de routing.

`subagent_route` accepta `kind` o `role`, mai tots dos: amb `role` resol el rol al seu nivell i retorna la ruta. Les dues seccions es desen per reemplaçament complet, així que una clau omesa esborra l'entrada i `{}` esborra tota la secció, i l'esborrat sobreviu a un reinici encara que `cordis.patch.yml` declari la mateixa clau. L'API rebutja amb `400` i una llista `invalid` qualsevol edició que deixaria un rol apuntant a un nivell inexistent (`dangling-level-reference`), esborraria un nivell que un rol encara fa servir (`level-in-use`), faria servir un nom insegur o reservat (`invalid-name`), xocaria amb un nivell fix o un tipus de tasca, o portaria una ruta mal formada (`malformed-route`). Els noms de nivell i de rol comencen per lletra minúscula i admeten minúscules, xifres, guions i guions baixos, fins a 64 caràcters.

### Importar rols d'Agent Teams

Els rols que declara Agent Teams es poden importar en lloc de tornar-los a escriure. Es llegeixen, només de lectura, de la fila `agent-teams` d'aquest perfil — `profiles.<perfil>.members[].role` — la configuració d'un altre plugin, que aquest no escriu mai. La fila es busca per les superfícies del host, de la més fiable a la menys: `settings.describe()` (l'id de la fila és el namespace), després l'editor de configuració i, finalment, un recorregut tolerant de l'arbre del loader. El camp `source` diu quina ha respost: `settings`, `config` o `loader`.

Cada rol declarat es normalitza a un id de rol que aquest plugin pugui desar: s'esborren els espais del voltant, es passa a minúscules, cada tirada de caràcters fora de `[a-z0-9]` es converteix en un guió, els guions del principi i del final desapareixen, el resultat es talla a 64 caràcters i ha de començar per lletra minúscula. Un rol que no ho superi, o que taparia un altre identificador, es reporta a `skipped` i no s'importa mai:

| Raó | Què vol dir |
|---|---|
| `empty-role` | el membre no declara cap rol |
| `invalid-name` | no en sobreviu res d'usable després de normalitzar |
| `reserved-name` | l'id és una clau de prototip (`__proto__`, `constructor`, …) |
| `builtin-collision` | l'id és un nivell fix o un tipus de tasca |

Dos membres que declaren el mateix rol es fonen en una fila, que conserva totes les declaracions com a fonts (`perfil:rol`).

El nivell suggerit surt del nom normalitzat, el primer grup que coincideix, i `strong` quan no en coincideix cap:

| Paraula clau a l'id del rol | Nivell suggerit |
|---|---|
| `review`, `qa`, `test`, `verif`, `secur`, `audit` | `premium` |
| `plan`, `architect`, `design`, `debug`, `refactor`, `migrat` | `strong` |
| `research`, `explore`, `docs`, `data`, `analys`, `write` | `flash` |
| qualsevol altra | `strong` |

`GET /api/subagent-routing/teams` exposa el descobriment en només lectura (`200` amb JSON i `cache-control: no-store`; qualsevol altre mètode és `405`). Respon els rols ja planificats contra la configuració vigent: `configured` és el nivell que aquest perfil dóna a aquell rol (o `null`), el `source` de la fila és `configured` o `new`, i `suggested` és el suggeriment per paraules clau:

```json
{
  "ok": true,
  "source": "settings",
  "profiles": [{ "name": "coding", "members": [{ "name": "Aleix", "role": "Backend engineer" }] }],
  "roles": [
    { "name": "backend-engineer", "configured": null, "suggested": "strong", "source": "new",
      "sources": [{ "profile": "coding", "role": "Backend engineer" }] }
  ],
  "skipped": [{ "profile": "coding", "role": "review", "reason": "builtin-collision" }],
  "levels": ["flash", "strong", "premium"]
}
```

El `source` de dalt val `null` i totes les llistes són buides quan no es pot llegir cap fila `agent-teams`; una fila il·legible i una d'absent es veuen igual a propòsit.

La comanda exposa el mateix:

| Subcomanda | Què fa |
|---|---|
| `roles` | rols configurats i, després, els que declara Agent Teams, amb el seu estat, nivell suggerit i declaracions; només lectura |
| `import` | importa tots els rols descoberts sense nivell, amb el nivell suggerit |
| `import <rol> <nivell>` | importa un sol rol, descobert o un nom vàlid del plugin, amb un nivell existent |

`import` escriu passant per `validatePatch` i `writeOverrides`, com `role`. La importació massiva `import` només afegeix els rols que encara no tenen nivell, amb el nivell suggerit, i deixa intactes els existents; `import <rol> <nivell>` i `role <nom> <nivell>` assignen al rol indicat el nivell existent indicat i poden substituir-ne el nivell actual. Totes les formes rebutgen un nivell que aquesta configuració no coneix (`dangling-level-reference`). Sense cap fila llegible, la importació massiva falla en lloc d'endevinar.

La pàgina de configuració mostra el mateix roster en un bloc *Rols d'Agent Teams*, després de l'editor de rols, amb una línia d'origen que diu d'on s'ha llegit la fila i quins perfils té. Cada rol és o el nivell que ja hi ha a l'esborrany (una etiqueta *ja definit*, que no s'edita des d'aquí) o un selector de nivell amb el suggeriment per defecte i un botó *Importa*; *Importa els suggerits* afegeix de cop tots els que encara falten, i els rols descartats es llisten amb la seva raó. El bloc només afegeix a l'esborrany: el desat de la pàgina els valida i els escriu, i un rol que ja és a l'esborrany no es sobreescriu mai. La importació no crea cap nivell — el selector ofereix els nivells que aquest esborrany coneix, i hi cau quan un suggeriment en nomena un que no té. Un host sense la ruta amaga el bloc i deixa la resta de la pàgina funcionant.

## La comanda

La comanda imprimeix el seu text en català en aquesta versió i accepta una paraula:

| Subcomanda | Què fa |
|---|---|
| (sense arguments) | estat actual |
| `presets` | taula de tasca, nivell i ruta |
| `verify` | comprova les rutes fixes i personalitzades contra el catàleg viu |
| `set <nivell> <ruta>` | fixa flash, strong o premium a provider/model |
| `role <nom> <nivell>` | fixa un rol a un nivell existent |
| `roles` | rols configurats i rols que declara Agent Teams, només lectura |
| `import` | importa tots els rols descoberts amb el nivell suggerit |
| `import <rol> <nivell>` | importa un sol rol, descobert o un nom vàlid, amb un nivell existent |
| `team [<perfil>]` | roster enrutat d'un perfil d'Agent Teams, o els perfils llegibles |
| `gate` | estat del gate de subagents i com canviar-lo |
| `reset` | descarta les meves sobreescriptures |

Amb les rutes per defecte i un gate que les permet, el bloc d'estat diu:

```text
Routing: actiu
  flash    opencode-go/deepseek-v4.1-flash
  strong   opencode-go/deepseek-v4-pro
  premium  opencode-go/kimi-k3
Gate de subagents: activat · 3 ruta(es): opencode-go/deepseek-v4.1-flash, opencode-go/deepseek-v4-pro, opencode-go/kimi-k3
Presets: explore=flash implement=flash test=flash refactor=strong debug=strong plan=strong review=premium migrate=premium
```

## El gate de subagents

![El bloc del gate a la pàgina de configuració](docs/images/en/gate-read.png)

<sub>Captura en directe, interfície en anglès: el bloc del gate de la pàgina, amb el valor del gate, l'etiqueta que diu d'on s'ha llegit i el control *Apply to the gate*.</sub>

Que una ruta existeixi i que la sessió la permeti són dues preguntes diferents. La segona la respon la política `subagent-model-selection` (`{ enabled, allowedModels }`), una fila d'un altre plugin:

- desactivada: un subagent només pot córrer amb el model del pare;
- activada: només amb les rutes que enumera;
- no llegible en aquest perfil: el plugin ho diu i retorna `permitted: "unknown"` en comptes d'endevinar-ho;
- els canvis de gate afecten sessions noves, i tant la pàgina com `/dsh-subagent-routing gate` ho diuen.

El plugin llegeix el gate per quatre superfícies, de la més fiable a la menys: el registre de settings, on el namespace és l'id de la fila i no el nom del plugin; el servei viu `subagentModelSelection`; la llista plana de files de l'editor de configuració; i un recorregut tolerant de l'arbre del loader. L'etiqueta al costat de cada valor diu quina superfície ha respost: el valor desat a settings, el valor viu del servei, el valor declarat a la fila o l'arbre del loader. Amb *Permet escriure el gate de models* activat, *Apply to the gate* desa a través de l'editor de configuració del perfil; si el perfil no en té, la pàgina explica el motiu i no toca cap fitxer de perfil a mà.

## Delegar

![Insígnia de routing al compositor](docs/images/en/composer-badge.png)

<sub>Captura en directe, interfície en anglès: el compositor d'una sessió real, amb la insígnia de routing a la fila d'eines.</sub>

![Menú de routing del compositor](docs/images/en/composer-menu.png)

<sub>Captura en directe, interfície en anglès: la insígnia oberta, els vuit tipus de tasca amb el nivell, la ruta i l'ajut d'esforç (`opencode-go/deepseek-v4.1-flash · low`).</sub>

Un subagent només rep la ruta si qui crida la passa. Demana la ruta a `subagent_route` pel tipus de feina, i després passa `provider`, `model` i `reasoning_effort` a `subagent`, `subagent_fork` o `agent_teams_add_member`. Sense model explícit, el subagent i cada membre d'Agent Teams corren amb el model del pare: crear un equip no consulta aquesta taula.

| Rol habitual del membre | Tipus de feina | Nivell |
|---|---|---|
| explorador, investigador | `explore` | `flash` |
| implementador, reparador | `implement` | `flash` |
| qui escriu o arregla tests | `test` | `flash` |
| dissenyador del pla | `plan` | `strong` |
| depurador de bugs subtils | `debug` | `strong` |
| revisor, segona opinió | `review` | `premium` |

Si `subagent_route` respon `permitted: "unknown"`, consulta `list_subagent_models` abans de delegar explícitament. Si no pots confirmar la ruta, deixa el membre amb el model del pare i digues-ho a l'informe.

## Plans d'Agent Teams

`subagent_team_plan` compila un pla d'Agent Teams a partir d'aquesta taula: cada membre enrutat per rol (o per tipus) amb `provider`, `model` i `reasoning_effort`, el roster i el DAG de feina corrent per a `agent_teams_create({ approval: "required", plan })`, i les tasques de quality gate per a `agent_teams_create_task`. Passa-hi `team` i, o bé `members`, o bé un `profile` llegible.

- El payload de create només porta tasques `work`. Agent Teams accepta un tipus de qualitat només per `create_task`, amb `objective` i `acceptance` i, per a implementation i repair, `verify` i `inScope`; l'eina rebutja una porta sense contracte abans que arribi enlloc.
- Les tasques de qualitat guarden ids locals a `dependsOn`, `reviewed` i `source`. Després de `create`, un id local és el `seed_id` de la tasca creada, i el seu `task_id` és el que reben les crides de qualitat.
- Un rol configurat guanya una ruta que el membre del perfil ja declara, i el desacord surt com a `declared-overridden` en lloc d'aplicar-se en silenci. Un membre que res no cobreix rep el mateix suggeriment per paraules clau que la importació de rols, etiquetat `suggested`.
- El pla sempre és staged. L'eina no aprova mai i no escriu la fila de cap altre plugin; l'aprovació és de l'usuari.
- Amb `manageTeams` actiu, *Aplica les rutes* (i `team apply <perfil>`) porta els membres enrutats a `members[]` del perfil a través de l'editor de configuració, així un equip creat des d'aquell perfil hereta la ruta. Només es toquen membres que la fila ja declara; un perfil absent es reporta, no es crea, i Agent Teams recull el canvi quan remunta.
- `permitted` continua sent `unknown`: comprova `list_subagent_models` abans de delegar.

`GET /api/subagent-routing/teams` retorna la mateixa resposta a `plans`: cada perfil llegible amb els membres enrutats, així el roster és inspeccionable sense model. `/dsh-subagent-routing team <perfil>` ho imprimeix a la comanda.

### Mode poteto

`potetoMode` serveix una segona skill des del mateix proveïdor, `dsh-poteto-mode`: tria el playbook, planifica amb strong, implementa amb flash en unitats verificables, verifica sobre l'artefacte real i revisa amb premium, i després corre Agent Teams com un DAG staged amb una ruta per membre. El mètode adapta el mode poteto de pstack-dsh (MIT, versió de referència 0.2.5); la biblioteca completa de playbooks es queda a pstack, i aquesta skill porta el resum amb routing i la taula activa.

## Estat

Fets que pots tornar a comprovar en aquest checkout:

| Fet | D'on surt |
|---|---|
| Versió 0.6.2 | `package.json` |
| Publicat a npm | `npm view @aleixrocal/dsh-subagent-routing version` respon `0.6.2` |
| CI a cada push i pull request | `.github/workflows/ci.yml`: Node 22, `npm run check`, `npm test` i una comprovació del tarball sobre `npm pack --dry-run --json` |
| Vuit suites de smoke | `npm test`: `config-smoke`, `gate-smoke`, `store-smoke`, `skill-smoke`, `client-smoke`, `teams-smoke`, `team-smoke` i `compat-smoke`; cap no necessita un Harness en marxa |
| Tarball | `npm pack --dry-run`: 35 fitxers, 1,6 MB empaquetats, amb les nou captures i `docs/images/MANIFEST.md` a dins |
| Exports | `.` a `lib/index.js`, `./client` a `lib/client.js`, `./locale/*.json`, `./icon` a `assets/icon.png`, `./package.json` |
| Scripts | `check` i `test`, tots dos declarats a `package.json` |

Els comptadors npm de dalt són les xifres de npm: `npm/dw` compta l'última setmana i `npm/dm` l'últim mes. L'API de descàrregues de npm no comença a indexar un paquet fins un dia després del primer publish, així que fins llavors les dues insígnies diuen `package not found or too new`; després ja segueixen el registre.

## Desenvolupament

```bash
npm run check        # node --check de lib/index.js, client.js, config.js, store.js, gate.js, teams.js i team.js
npm test             # les vuit suites, encadenades
npm pack --dry-run   # l'artefacte publicat
```

Les suites no necessiten cap Harness en marxa ni xarxa:

- `config-smoke` cobreix la capa pura de routing: valors per defecte, rutes mal formades, resolució de presets, verificació contra un catàleg fals i la taula de la skill.
- `gate-smoke` cobreix les quatre superfícies de lectura del gate, els diagnòstics i l'escriptura a través de l'editor, amb serveis falsos.
- `store-smoke` cobreix les sobreescriptures i el merge parcial en un directori temporal, sense tocar l'estat real.
- `skill-smoke` demostra que la skill serveix el Markdown del paquet amb el marcador de la taula substituït, i que segueix la configuració.
- `client-smoke` carrega el bundle de la pàgina amb un carregador de mòduls fals i fixa la insígnia del compositor, el seu menú de tipus i el contracte de registre amb un React fals i un context Cordis fals.
- `teams-smoke` fixa el lector de només lectura dels rols d'Agent Teams: les tres superfícies de lectura i les seves etiquetes, la normalització, la deduplicació i les raons de descart, i que cap escriptura no arriba mai a la fila d'un altre plugin.
- `team-smoke` fixa el compilador de plans i el cablejat del host: procedència i deriva de les rutes, la separació entre feina i qualitat, la validació de contractes i del graf, les dues skills d'un sol proveïdor, l'eina de pla registrada i el camp `plans` de la ruta d'equips.
- `compat-smoke` fixa el contracte d'eines i client de DSH (verificat a 0.3.0-rc.4 i 0.4.0-rc.1): els mapes `ValueSchemaSpec` de les eines, els esquemes raw compilats que accepta el registre, les dues eines registrades amb els seus renderers, el manifest del client sense cap injecció retirada i `engines.dsh`.

El tarball porta `lib/`, `skills/`, `locale/`, `assets/` (`icon.svg` per al bundle i `icon.png` de 384×384 per al catàleg), `cordis.patch.yml`, `README.md`, `README-ca.md`, `README-zh.md`, `CHANGELOG.md`, `LICENSE` i les nou captures de `docs/images/en/` amb `docs/images/MANIFEST.md`. Una imatge que el README mostra i el tarball no porta és una imatge trencada a la pàgina del plugin.

## Estructura del repositori

```text
lib/
  index.js     host: skill, comanda, API de la pàgina i eines subagent_route i subagent_team_plan
  client.js    pàgina de configuració (slots plugins.row.config, plugins.bundle.config i settings.section), idioma del panell, insígnia i menú del compositor
  config.js    lògica pura: nivells, tipus, presets, rols, esforços, taula de la skill, verificació
  gate.js      lectura i escriptura del gate de subagents
  teams.js     lector de només lectura dels rols d'Agent Teams
  team.js      compilador de plans: rutes per membre, DAG de feina, contractes de qualitat
  store.js     sobreescriptures de l'usuari
  skill.js     proveïdor de les skills: routing, més poteto mode quan està actiu
skills/dsh-subagent-driven/  cos de la skill de routing i REFERENCE.md
skills/dsh-poteto-mode/      mètode poteto, servit mentre potetoMode està actiu
locale/        metadades de visualització (en, ca)
assets/        icona SVG per al bundle, PNG de 384×384 per al catàleg
docs/images/en/  les nou captures en directe, llistades a docs/images/MANIFEST.md
test/          smoke tests, sense Harness
cordis.patch.yml  fila del loader i configuració per defecte
```

## Contribució

Abans d'una pull request, executa `npm run check && npm test`. [CONTRIBUTING.md](CONTRIBUTING.md) té el flux humà, i [AGENTS.md](AGENTS.md) té les invariants que un agent trenca primer: la forma del manifest, la lectura tolerant i l'escriptura estricta, les seccions de reemplaçament complet, les regles dels esforços i la font única de la taula.

## Llicència

MIT, el camp `license` de `package.json`. Problemes i propostes: [github.com/AleixRocal/dsh-subagent-routing/issues](https://github.com/AleixRocal/dsh-subagent-routing/issues).

<p align="center">
  <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white" alt="powered by dsh"></a>
</p>
