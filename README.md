<p align="center">
  <img src="assets/icon.svg" width="72" height="72" alt="Icona del plugin: tres nivells connectats a una mateixa ruta">
</p>

# dsh-subagent-routing

<p align="center"><b>Tria amb quin model corre cada subagent, i comprova que la sessió ho permet.</b></p>

<p align="center">
  <img src="https://img.shields.io/static/v1?label=DSH&message=plugin&color=8957e5" alt="Plugin de DeepSeek Harness">
  <img src="https://img.shields.io/badge/license-MIT-3fb950" alt="Llicència MIT">
  <img src="https://img.shields.io/badge/node-%E2%89%A5%2022-388bfd" alt="Node 22 o superior">
</p>

El plugin aporta tres superfícies sobre la mateixa taula de routing, i una pàgina per editar-la:

- **La skill `dsh-subagent-driven`**, servida pel plugin amb la taula de routing generada a partir de la configuració viva.
- **`/dsh-subagent-routing`** per veure l'estat, llistar presets, verificar les rutes contra el catàleg del proveïdor i fixar un nivell.
- **L'eina `subagent_route`**, que respon amb la ruta d'un tipus de tasca i si la sessió la permet.
- **La pàgina de configuració** a *Settings → Plugins*, per canviar els tres nivells, els presets i els interruptors, i per aplicar la taula al gate de subagents.

La mateixa ruta és la que cal passar a cada membre d'Agent Teams: sense `provider`/`model` explícits, el membre hereta el model del pare.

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

### Des d'npm i del mercat (prevista)

> Encara **no publicat**: el paquet no és a npm ni al catàleg del mercat DSH. Quan ho sigui, la instal·lació serà la mateixa que la de qualsevol plugin publicat:

```bash
dsh plugin --profile <perfil> add dsh-subagent-routing
```

i l'entrada apareixerà a *Settings → Plugins → Discover* quan el catàleg la inclogui. Fins llavors, la via del codi és l'única que funciona.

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

## Configuració

![Pàgina de configuració del plugin](docs/images/settings-panel.png)

<sub>**Render del component, no una captura de l'app en marxa:** el dibuix surt del CSS i del text reals de `lib/client.js`, amb els valors declarats al perfil. Font: `docs/screenshots/src/settings-panel.html`.</sub>

| Control | Què fa |
|---|---|
| Rutes per nivell | El model de cada nivell `flash` / `strong` / `premium`, com a `provider/model` |
| Presets per tipus de tasca | Quin nivell toca per explorar, implementar, tests, refactor, debug, planificar, revisar i migrar |
| Serveix la taula | Si la skill, la comanda i l'eina responen amb la taula o es queden neutres |
| Genera la taula dins de la skill | Si la skill incrusta la taula generada en carregar-se |
| Permet escriure el gate de models | Si el botó *Aplica al gate* pot tocar la política de subagents del perfil |

Els canvis es desen com a sobreescriptures de l'usuari a `~/.local/state/dsh-subagent-routing/settings.json`, per sobre del `config` declarat a `cordis.patch.yml`. El botó *Descartar els meus canvis* esborra aquest fitxer. El directori es pot canviar amb `DSH_SUBAGENT_ROUTING_STATE`.

### La comanda

```text
/dsh-subagent-routing — estat del routing de subagents
  (sense arguments)  estat actual
  presets            taula tasca → nivell → ruta
  verify             comprova les 3 rutes contra el catàleg viu
  set <nivell> <ruta>  fixa flash|strong|premium a provider/model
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

Si `subagent_route` torna `permitted: "no"` o `"unknown"`, no forcis la ruta: deixa el membre amb el model del pare i digues-ho a l'informe.

## Verificació i desenvolupament

```bash
npm run check   # node --check de lib/index.js, client.js, config.js, store.js i gate.js
npm test        # config-smoke, gate-smoke, store-smoke i skill-smoke
```

Els tests no necessiten cap Harness en marxa:

- `config-smoke` — routing pur: valors per defecte, rutes mal formades, resolució de presets, verificació contra un catàleg fals i taula de la skill.
- `gate-smoke` — les quatre superfícies de lectura del gate, els diagnòstics i l'escriptura a través de l'editor (amb serveis falsos).
- `store-smoke` — sobreescriptures i fusió parcial, en un directori temporal, sense tocar l'estat real.
- `skill-smoke` — la skill serveix el Markdown del paquet amb el marcador de la taula substituït i segueix la configuració.

Abans de publicar, mira què viatjarà al paquet:

```bash
npm pack --dry-run
```

El tarball ha de llistar `lib/`, `skills/`, `locale/`, `assets/`, `cordis.patch.yml`, `README.md` i les quatre imatges de `docs/images/`: una imatge del README que no viatgi al paquet surt trencada al detall del plugin a npm i a Discover.

## Limitacions conegudes

- El catàleg de models surt del proveïdor configurat; si el perfil no n'exposa cap, la pàgina accepta rutes escrites a mà.
- *Verificar* comprova que la ruta **existeixi**; no fa una crida real al model. La prova de foc real és llençar un `subagent` amb la ruta i veure que no falla amb `is not allowed for this Session`.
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
