<p align="center">
  <img src="assets/icon.svg" width="72" height="72" alt="Icona del plugin: tres nivells connectats a una mateixa ruta">
</p>

# dsh-subagent-routing

<p align="center">
  <a href="README.md">English</a> · <a href="README.ca.md"><b>Català</b></a> · <a href="README.zh.md">中文</a>
</p>

<p align="center">
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/AleixRocal/dsh-subagent-routing/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/AleixRocal/dsh-subagent-routing?sort=semver&label=release&display_name=tag"></a>
  <a href="https://www.npmjs.com/package/dsh-subagent-routing"><img alt="npm package" src="https://img.shields.io/npm/v/dsh-subagent-routing"></a>
  <a href="https://www.npmjs.com/package/dsh-subagent-routing"><img alt="npm downloads per week" src="https://img.shields.io/npm/dw/dsh-subagent-routing"></a>
  <a href="https://www.npmjs.com/package/dsh-subagent-routing"><img alt="descàrregues per mes" src="https://img.shields.io/npm/dm/dsh-subagent-routing"></a>
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/AleixRocal/dsh-subagent-routing"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/github/license/AleixRocal/dsh-subagent-routing"></a>
  <img alt="Node 22 or higher" src="https://img.shields.io/badge/node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white">
  <img alt="DeepSeek Harness plugin" src="https://img.shields.io/static/v1?label=DSH&message=plugin&color=8957e5">
</p>

<p align="center"><b>Tria amb quin model corre cada subagent, i comprova que la sessió ho permet.</b></p>

El plugin aporta tres superfícies sobre la mateixa taula de routing, i una pàgina per editar-la:

- **La skill `dsh-subagent-driven`**, servida pel plugin amb la taula de routing generada a partir de la configuració viva.
- **`/dsh-subagent-routing`** per veure l'estat, llistar presets, verificar les rutes contra el catàleg del proveïdor i fixar un nivell.
- **L'eina `subagent_route`**, que respon amb la ruta configurada d'un tipus de tasca; l'autorització de sessió es comprova separadament.
- **La pàgina de configuració** a *Settings → Plugins*, per canviar els tres nivells, els presets i els interruptors, i per aplicar la taula al gate de subagents.

La mateixa ruta és la que cal passar a cada membre d'Agent Teams: sense `provider`/`model` explícits, el membre hereta el model del pare.

> **Aquest README és en català.** També hi ha la versió [anglesa](README.md) i la [xinesa simplificada](README.zh.md). Cada idioma té les seves imatges al seu dossier (`docs/images/en/` i `docs/images/zh/`), amb les fonts editables a `docs/screenshots/src/en/` i `docs/screenshots/src/zh/`.

![Flux de routing](docs/images/routing-flow.png)

<sub>**Diagrama del flux** (fet per a aquest README, no és una captura de l'app): un tipus de tasca entra a `subagent_route`, que retorna nivell, `provider/model` i `permitted`; la ruta es passa al `subagent`/`subagent_fork` o a cada membre d'Agent Teams. Font editable: `docs/screenshots/src/routing-flow.html`.</sub>

> **In English:** a routing table for DSH subagents. Every task kind resolves to a level and a `provider/model` route; the plugin serves that table as a skill, a slash command and a `subagent_route` tool, and tells you whether the session's subagent gate allows the route.

Si delegues feina a subagents (o a un equip d'Agent Teams) i vols que el cost segueixi la regla *plan strong, implement cheap, review strong* sense repetir el model a cada crida, aquest plugin és la taula i el control: la decisió es pren un cop, es llegeix de la configuració viva i arriba a l'agent.

## Instal·lació

### Des del codi (l'única via disponible avui)

```bash
git clone https://github.com/AleixRocal/dsh-subagent-routing.git
# Linux i macOS
dsh plugin --profile <perfil> add link:/ruta/al/clone
# Windows
dsh plugin --profile <perfil> add link:C:/Users/<usuari>/pluguins_dsh/dsh-subagent-routing
```

`dsh plugin` passa els arguments a pnpm dins del directori del perfil, així que l'especificador `link:` deixa una dependència que apunta al checkout: els canvis al codi es veuen sense reinstal·lar. Comprova que el bundle queda llistat a `dsh.profile.bundles` del perfil (si no hi és, afegeix-hi `dsh-subagent-routing`) i obre una **sessió nova** perquè es recompongui i apareguin la comanda, la skill i la pàgina.

### Des d'npm

El paquet és publicat com a [`dsh-subagent-routing`](https://www.npmjs.com/package/dsh-subagent-routing):

```bash
dsh plugin --profile <perfil> add dsh-subagent-routing
```

Comprova que el bundle queda llistat a `dsh.profile.bundles` del perfil (si no hi és, afegeix-hi `dsh-subagent-routing`) i obre una **sessió nova** perquè es recompongui i apareguin la comanda, la skill i la pàgina.

### Des del mercat

El plugin és al catàleg del mercat DSH, així que apareix a *Settings → Plugins → Discover*: cerca `dsh-subagent-routing` i instal·la'l des d'allà. L'entrada del catàleg resol la versió des d'npm, o sigui que Discover sempre ofereix la versió publicada.

Requereix DSH amb els serveis `skills`, `commands` i `webServer` (l'eina `subagent_route` s'afegeix si hi ha `tools`) i Node ≥ 22. El plugin no té dependències de runtime.

## Taula de routing

| Tipus de tasca (`kind`) | Què inclou | Nivell | Ruta |
|---|---|---|---|
| `explore` | explorar repo, cerca, lectura | `flash` | `opencode-go/deepseek-v4.1-flash` |
| `implement` | edició mecànica acotada | `flash` | `opencode-go/deepseek-v4.1-flash` |
| `test` | escriure o reparar tests | `flash` | `opencode-go/deepseek-v4.1-flash` |
| `refactor` | refactor multi-fitxer | `strong` | `opencode-go/deepseek-v4-pro` |
| `debug` | bug subtil o causa desconeguda | `strong` | `opencode-go/deepseek-v4-pro` |
| `plan` | planning i disseny | `strong` | `opencode-go/deepseek-v4-pro` |
| `review` | review de diff o decisió crítica | `premium` | `opencode-go/kimi-k3` |
| `migrate` | migració d'alt risc o segona opinió | `premium` | `opencode-go/kimi-k3` |

I els tres nivells:

| Nivell | Model | Cost | Per a què |
|---|---|---|---|
| `flash` | DeepSeek V4.1 Flash | baix / volum | exploració, edicions simples, tests, boilerplate |
| `strong` | DeepSeek V4 Pro | mitjà | refactors, bugs subtils, planning |
| `premium` | Kimi K3 | alt / selectiu | review final, segona opinió, problemes encallats |

Aquesta és la configuració **per defecte** (la de `cordis.patch.yml`). La que mana és la viva: canviar un nivell canvia la ruta de tots els `kind` que el fan servir, i la taula de la skill es regenera quan la skill es carrega.

## Nivells personalitzats i rols

A més dels tres nivells fixos, pots declarar **nivells personalitzats** (`customLevels`) i **rols amb nom** (`roles`) que hi apunten. Són dos mapes ordenats, separats dels presets per tipus de tasca:

- `customLevels` — mapa *nom → `provider/model`*: nous nivells additius als tres de sempre (`flash`/`strong`/`premium`), que no es poden eliminar ni reanomenar (però sí canviar de ruta).
- `roles` — mapa *nom de rol → nom de nivell*: un nom que selecciona un preset de routing. El nivell referenciat pot ser un dels tres fixos o un de personalitzat.

L'eina `subagent_route` accepta `kind` **o** `role` (mai tots dos alhora): amb `role`, resol el rol al seu nivell i retorna la ruta. Les dues seccions es desen per **reemplaçament complet**: una clau omesa esborra l'entrada, i un mapa buit `{}` esborra tota la secció — la supressió persisteix després de reiniciar, encara que `cordis.patch.yml` declarés la mateixa clau. L'API rebutja amb `400` i una llista d'errors (`invalid`) qualsevol edició que deixaria un rol apuntant a un nivell inexistent (`dangling-level-reference`), que esborraria un nivell encara referenciat per un rol (`level-in-use`), noms no segurs o reservats (`invalid-name`), col·lisions amb els nivells/`kind` fixos, o rutes mal formades (`malformed-route`). Els noms de nivell i rol comencen amb una lletra minúscula i admeten fins a 64 caràcters: minúscules, xifres, guions i guions baixos; `__proto__` i similars queden exclosos.

## Configuració

![Pàgina de configuració del plugin](docs/images/settings-panel.png)

<sub>**Render del component, no una captura de l'app en marxa:** el dibuix surt del CSS i del text reals de `lib/client.js`, amb els valors declarats al perfil. Font: `docs/screenshots/src/settings-panel.html`.</sub>

| Control | Què fa |
|---|---|
| Rutes per nivell | El model de cada nivell `flash` / `strong` / `premium`, com a `provider/model` |
| Nivells personalitzats | Afegeix un nom i una ruta, edita la ruta o elimina el nivell si cap rol el fa servir |
| Rols | Afegeix un nom, selecciona un nivell fix o personalitzat, canvia el nivell o elimina el rol |
| Presets per tipus de tasca | Quin nivell toca per explorar, implementar, tests, refactor, debug, planificar, revisar i migrar |
| Serveix la taula | Si la skill, la comanda i l'eina responen amb la taula o es queden neutres |
| Genera la taula dins de la skill | Si la skill incrusta la taula generada en carregar-se |
| Permet escriure el gate de models | Si el botó *Aplica al gate* pot tocar la política de subagents del perfil |

Els selectors de ruta mantenen tots els models del catàleg i accepten rutes escrites a mà, inclosos ids amb barres (`custom/org/model`). Reassigna o elimina els rols abans d’eliminar un nivell en ús. *Desa* persisteix els dos mapes complets; *Aplica al gate* inclou les rutes fixes i personalitzades, sense duplicats. Els presets per tipus de tasca continuen apuntant als tres nivells fixos.

Els canvis es desen com a sobreescriptures de l'usuari a `~/.local/state/dsh-subagent-routing/settings.json`, per sobre del `config` declarat a `cordis.patch.yml`. El botó *Descartar els meus canvis* esborra aquest fitxer. El directori es pot canviar amb `DSH_SUBAGENT_ROUTING_STATE`.

El desament substitueix el fitxer de configuració de manera atòmica. Si falla l’escriptura o la substitució, es conserva el contingut anterior i l’API/comanda retorna un error; la pàgina no anuncia «Desat». Un reset fallit també retorna error. Només `ENOENT` inicialitza una configuració buida: errors de lectura (`EACCES`, `EIO`), un directori al lloc del fitxer, JSON invàlid o un valor JSON que no sigui objecte bloquegen la lectura i el merge sense sobreescriure dades desconegudes. Un reset explícit sense patch pot eliminar el fitxer corrupte; reset amb patch requereix recuperar primer l’estat anterior.

`verify` distingeix rutes anunciades (`✓`), models absents del catàleg anunciat (`✗`, sense descartar lookup exacte) i proveïdors/catàlegs no verificables (`?`). Cap d’aquests resultats acredita permisos de sessió.

### La comanda

```text
/dsh-subagent-routing — estat del routing de subagents
  (sense arguments)  estat actual
  presets            taula tasca → nivell → ruta
  verify             comprova les rutes fixes i personalitzades contra el catàleg viu
  set <nivell> <ruta>  fixa flash|strong|premium a provider/model
  role <nom> <nivell>  fixa un rol a un nivell existent
  gate               estat del gate de subagents i com canviar-lo
  reset              descarta les meves sobreescriptures
```

Exemple de sortida amb la configuració per defecte i un gate que permet les tres rutes:

```text
$ /dsh-subagent-routing
Routing: actiu
  flash    opencode-go/deepseek-v4.1-flash
  strong   opencode-go/deepseek-v4-pro
  premium  opencode-go/kimi-k3
Gate de subagents: activat · 3 ruta(es): opencode-go/deepseek-v4.1-flash, opencode-go/deepseek-v4-pro, opencode-go/kimi-k3
Presets: explore=flash implement=flash test=flash refactor=strong debug=strong plan=strong review=premium migrate=premium
```

```text
$ /dsh-subagent-routing presets
Tasca        Nivell   Ruta
  explore    flash    opencode-go/deepseek-v4.1-flash
  implement  flash    opencode-go/deepseek-v4.1-flash
  test       flash    opencode-go/deepseek-v4.1-flash
  refactor   strong   opencode-go/deepseek-v4-pro
  debug      strong   opencode-go/deepseek-v4-pro
  plan       strong   opencode-go/deepseek-v4-pro
  review     premium  opencode-go/kimi-k3
  migrate    premium  opencode-go/kimi-k3
```

## El gate de subagents

![Com es llegeix el gate de subagents](docs/images/gate-read.png)

<sub>**Diagrama del gate** (fet per a aquest README): les quatre superfícies de lectura, què significa cada valor i el camí d'escriptura. Font: `docs/screenshots/src/gate-read.html`.</sub>

Que una ruta existeixi i que la sessió la permeti són dues coses diferents. Qui decideix la segona és la política `subagent-model-selection` (`{ enabled, allowedModels }`), una fila d'un altre plugin:

- Si està desactivada, un subagent només pot córrer amb el model del pare.
- Si està activada, només amb les rutes que enumera.
- Si no es pot llegir en aquest perfil, el plugin ho diu i no endevina: `permitted: "unknown"`.
- **Els canvis de gate només afecten sessions noves.** La pàgina ho recorda i la comanda `/dsh-subagent-routing gate` ho explica.

El plugin llegeix el gate per quatre vies, de la més fiable a la menys: el registre de settings (on el namespace és l'**id de la fila**, no el nom del plugin), el servei viu `subagentModelSelection`, la llista plana de files de l'editor de configuració, i finalment un recorregut tolerant de l'arbre del loader. La línia *Llegit de:* distingeix aquestes quatre superfícies amb etiquetes diferents (`registre de settings`, `servei viu`, `fila composta` i `arbre del loader`). Quan *Permet escriure el gate* està activat, el botó *Aplica al gate* el desa mitjançant l'editor de configuració del perfil; si el perfil no en té, la pàgina reporta el motiu i no toca cap fitxer de perfil a mà.

```text
$ /dsh-subagent-routing gate
Gate de subagents: activat · 3 ruta(es): opencode-go/deepseek-v4.1-flash, opencode-go/deepseek-v4-pro, opencode-go/kimi-k3
Llegit de: registre de settings del perfil
Rutes que vol aquesta taula: opencode-go/deepseek-v4.1-flash, opencode-go/deepseek-v4-pro, opencode-go/kimi-k3
Canvia'l a Settings → Plugins → Plugin configuration → Subagent, o activa «manageGate» i fes-ho des de la pàgina d'aquest plugin.
Els canvis de gate apliquen a sessions noves.
```

La línia *Llegit de:* diu quina de les quatre superfícies ha respost. Si no en respon cap, el gate surt com a *no llegible en aquest perfil* i la pàgina afegeix quins serveis existeixen perquè el següent pas sigui obvi.

## Agent Teams

![Agent Teams: la ruta de cada membre](docs/images/agent-teams.png)

<sub>**Diagrama d'herència** (fet per a aquest README): un membre sense `provider`/`model` explícits hereta la ruta del pare, encara que la taula digui una altra cosa. Font: `docs/screenshots/src/agent-teams.html`.</sub>

Un membre d'Agent Teams **hereta la ruta del pare** si no rep cap model explícit: crear l'equip no consulta aquesta taula. Perquè el routing arribi de veritat, calen dues passes:

1. Demanar la ruta a `subagent_route` amb el tipus de feina del membre.
2. Passar `provider` i `model` explícits a `agent_teams_add_member`, o a cada `plan.members` si l'equip es crea amb el pla.

| Rol habitual del membre | Tipus de feina (`kind`) | Nivell |
|---|---|---|
| explorador, investigador | `explore` | `flash` |
| implementador, reparador | `implement` | `flash` |
| qui escriu o arregla tests | `test` | `flash` |
| dissenyador del pla | `plan` | `strong` |
| depurador de bugs subtils | `debug` | `strong` |
| revisor, segona opinió | `review` | `premium` |

Si `subagent_route` torna `permitted: "unknown"`, consulta `list_subagent_models` per comprovar l'autorització de la sessió. Si no pots confirmar la ruta exacta, no la forcis: deixa el membre amb el model del pare i digues-ho a l'informe.

## Verificació i desenvolupament

```bash
npm run check   # node --check de lib/index.js, client.js, config.js, store.js i gate.js
npm test        # config-smoke, gate-smoke, store-smoke, skill-smoke i client-smoke
```

Els tests no necessiten cap Harness en marxa:

- `config-smoke` — routing pur: valors per defecte, rutes mal formades, resolució de presets, verificació contra un catàleg fals i taula de la skill.
- `gate-smoke` — les quatre superfícies de lectura del gate, els diagnòstics i l'escriptura a través de l'editor (amb serveis falsos).
- `store-smoke` — sobreescriptures i fusió parcial, en un directori temporal, sense tocar l'estat real.
- `skill-smoke` — la skill serveix el Markdown del paquet amb el marcador de la taula substituït i segueix la configuració.
- `client-smoke` — el bundle de la pàgina de configuració es carrega amb un carregador de mòduls fals, i el badge del compositor, el seu menú de tipus i el contracte de registre queden fixats amb un React i un context Cordis falsos.

Abans de publicar, mira què viatjarà al paquet:

```bash
npm pack --dry-run
```

El tarball ha de llistar `lib/`, `skills/`, `locale/`, `assets/` (`icon.svg` per al bundle i `icon.png` **384×384** per al catàleg), `cordis.patch.yml`, `README.md`, `README.ca.md`, `README.zh.md`, `CHANGELOG.md`, `LICENSE` i les 12 imatges de `docs/images/` (quatre a `docs/images/`, quatre a `docs/images/en/` i quatre a `docs/images/zh/`): una imatge del README que no viatgi al paquet surt trencada al detall del plugin a npm i a Discover.

## Catàleg i autorització

El selector del plugin enumera els adaptadors registrats amb `llm.listProviders()` i tots els seus models anunciats amb `llm.listModels(provider)`; no filtra pels presets ni pel gate. El directori `listConfigurableProviders()` només afegeix proveïdors configurables encara no registrats. Aquests no tenen un adaptador disponible per enumerar models. Un catàleg que falla es distingeix d'un catàleg buit, i els altres proveïdors continuen disponibles. Si `listProviders()` falla o no està disponible, les entrades conegudes només pel directori tenen `registered: null` (registre desconegut), no `false`; només una enumeració reeixida pot confirmar que un proveïdor no està registrat.

Els ids es conserven exactes: a `custom/org/model`, el proveïdor és `custom` i el model és `org/model`. Pots escriure rutes personalitzades suportades per l'adaptador encara que no siguin anunciades; la verificació només confirma presència al catàleg, no inexistència ni executabilitat. Registrar un adaptador tampoc acredita credencials vàlides.

`list_subagent_models` mostra només les rutes autoritzades per a la sessió, **no** el catàleg complet. La pàgina mostra el gate del perfil, no una prova de permisos de la sessió en curs. Per evitar falsos positius, `subagent_route` retorna `permitted: "unknown"` mentre el plugin no disposi d'una lectura fiable de l'autorització de la sessió; comprova la ruta amb `list_subagent_models` abans de delegar explícitament. Seleccionar o desar una ruta no modifica el gate. L'escriptura del gate continua requerint `manageGate` i l'editor del host.

Contractes contrastats amb la instal·lació DSH `0.2.2-rc.5`: `@deepseek-ai/dsh-llm/lib/index.js` (`listProviders`, `listConfigurableProviders`, `listModels`) i `@deepseek-ai/dsh-tool-subagent/lib/index.js` (política en projecció de sessió i descobriment filtrat). El `master` upstream consultat llegeix el gate viu, mentre aquesta instal·lació conserva la política en una projecció de sessió. Altres versions poden aplicar el gate de manera diferent; el plugin no substitueix la decisió del host. Aquest canvi només afecta el selector de rutes del plugin, no el selector natiu DSH.

## Limitacions conegudes

- El catàleg de models surt del proveïdor configurat; si el perfil no n'exposa cap, la pàgina accepta rutes escrites a mà.
- *Verificar* comprova que la ruta sigui **anunciada al catàleg**; no fa una crida real al model. La prova de foc real és llençar un `subagent` amb la ruta i veure que no falla amb `is not allowed for this Session`.
- Un gate que no es pot llegir en aquest perfil és un fet, no un error: `permitted` queda en `unknown` i el plugin no l'endevina mai.
- `kimi-k3` no té la retenció zero verificada en aquesta instal·lació: tracta'l com a no-ZDR.

## Estructura del repositori

```text
lib/
  index.js     host: skill, comanda, API de la pàgina i eina subagent_route
  client.js    pàgina de configuració (slots plugins.row.config i plugins.bundle.config)
  config.js    lògica pura: nivells, presets, rutes, taula de la skill, verificació
  gate.js      lectura i escriptura del gate de subagents
  store.js     sobreescriptures de l'usuari
  skill.js     provider de la skill, amb la taula generada
skills/dsh-subagent-driven/  cos de la skill i REFERENCE.md
locale/        metadades de visualització (en, ca)
assets/        icona SVG (bundle) i PNG raster (catàleg)
docs/images/   imatges del README, amb rutes relatives
docs/screenshots/src/  fonts HTML dels renders
test/          smoke tests sense Harness
cordis.patch.yml  fila del loader i configuració per defecte
```

## Contribució

- Fes `npm run check && npm test` abans d'obrir una PR.
- La lògica de routing viu només a `lib/config.js`: si un canvi afecta la taula, els presets o el veredicte, l'ha de poder provar el smoke test sense serveis.
- Els textos de la pàgina van en parelles: les claus catalanes a `lib/client.js` i la traducció a `locale/`; les metadades, a `locale/en.json` i `locale/ca.json`.
- Les imatges del README es generen des de `docs/screenshots/src/`; la comanda és a `docs/screenshots/README.md`. No editïs els PNG a mà.

## Llicència

MIT (camp `license` de `package.json`). Issues i propostes: [github.com/AleixRocal/dsh-subagent-routing/issues](https://github.com/AleixRocal/dsh-subagent-routing/issues).
