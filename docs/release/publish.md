# Runbook de publicació: @aleixrocal/dsh-subagent-routing

> Aquest document és l'única font de passos per publicar el plugin al registre npm
> i al mercat DSH. **Cap pas no s'executa automàticament**: `npm publish`, l'empenta
> del tag de release i la PR al catàleg requereixen **confirmació explícita de l'usuari**
> i queden fora de l'abast del treball de preparació. Cada comanda d'aquí és una proposta
> que l'usuari aprova i executa quan ho decideixi.
>
> **Estat a 2026-12-18:** l'última versió publicada a npm és `0.6.0`; la reparació
> de compatibilitat amb DeepSeek Harness 0.3.0-rc.4 i Agent Teams 0.1.34 és a
> `## [Unreleased]` del `CHANGELOG.md`, pendent de bump, commit, tag i publicació.
> El tarball actual té 35 fitxers. Per a la via normal de release, §8 i
> `CONTRIBUTING.md`; la guia de manteniment és `docs/maintenance.md`.

Fonts de veritat: `docs/research/market-publishing.md` (recerca de la via de publicació)
i els `contributing.md` d'awesome-dsh-plugin. Quan aquest runbook contradigui la
recerca, mana la recerca enllaçada allà.

## 1. Resum del camí

Publicar aquest plugin són **dues coses independents**:

1. **npm** — publicar el paquet scoped `@aleixrocal/dsh-subagent-routing`, perquè sigui instal·lable
   (`dsh plugin add @aleixrocal/dsh-subagent-routing`) i perquè el catàleg en pugui resoldre una versió.
2. **Catàleg** — obrir una PR d'**un sol fitxer YAML** a
   `awesome-dsh-plugin/awesome-dsh-plugin` (`data/plugins/AleixRocal__dsh-subagent-routing.yml`).
   Aquesta llista alimenta la web d'awesome, el mercat visual `dshmarket` i l'índex
   format 1 `dsh-plugin-catalog` que aquest perfil ja té configurat a Discover.

No hi ha cap formulari ni cap keyword d'npm: aquestes dues passes són el camí complet.

## 2. Precondicions (abans de res)

| # | Precondició | Estat / com comprovar-ho |
|---|---|---|
| P1 | **Compte npm** amb 2FA i token de publicació (type `automation` o `publish`) | `npm whoami`; el token es passa per `NPM_TOKEN` o `npm login` |
| P2 | **Repo públic** `AleixRocal/dsh-subagent-routing` | és públic (`private: false` a GitHub) |
| P3 | **Topic `dsh-plugin`** al repo | el coordina el captain amb l'usuari; **no executar-ho aquí** |
| P4 | **Edat del repo ≥ 24 h** | creat **2026-11-27T10:50Z**; la finestra de 24 h es va complir el **2026-11-28T10:50Z**, així que ja no bloqueja la PR |
| P5 | Canvis del repo **comessos i empesos** (gate fix + routing Agent Teams) | `git status` net excepte `.agent-teams/` (que està a `.gitignore`) |
| P6 | CI verd al repo (check + test) | `.github/workflows/ci.yml` |
| P7 | `npm pack --dry-run --json` llista el contingut esperat | 35 fitxers; vegeu §3 |

> **Precondició amb data (P4):** la PR al catàleg es refusa automàticament fins que el
> repo tingui 24 h. Es va crear el **2026-11-27T10:50Z**, així que la finestra es va
> complir el **2026-11-28T10:50Z** i a data d'avui (2026-12-01) ja no bloqueja res.

## 3. Contingut del tarball (verificació prèvia)

```bash
npm run check   # node --check dels set dels vuit mòduls de lib/ que llista el script check (lib/skill.js queda fora)
npm test        # 8 smoke suites
npm pack --dry-run --json
```

El tarball ha de llistar **35 fitxers** (verificat amb `npm pack --dry-run --json`
el 2026-12-18, versió 0.6.0):

- `README.md` (anglès, l'idioma per defecte), `README-ca.md` (català), `README-zh.md` (xinès simplificat), `CHANGELOG.md`, `LICENSE`, `CONTRIBUTING.md`, `AGENTS.md`, `SECURITY.md`, `package.json`, `cordis.patch.yml`
- `lib/` (index, client, config, gate, teams, store, skill, team)
- `skills/dsh-subagent-driven/` (SKILL.md, REFERENCE.md)
- `locale/` (en.json, ca.json)
- `assets/` (icon.svg per al bundle, icon.png **384×384** per al catàleg)
- `docs/images/en/` (les 9 captures reals de la interfície en anglès: composer-badge, composer-menu, gate-read, plugins-installed, settings-efforts, settings-options, settings-panel, settings-presets, settings-verification) — **han de viatjar dins del paquet** o donen 404 a npm i a Discover
- `docs/images/MANIFEST.md` (què mostra cada captura i amb quin script es va prendre)

No hi ha captures en català ni en xinès: les imatges de l'arrel (`docs/images/*.png`) i
`docs/images/zh/` es van retirar amb els mockups, així que el tarball no les ha de llistar.

El camp `files` de `package.json` és exactament, en aquest ordre: `lib`, `assets`, `skills`,
`locale`, `docs/images`, `cordis.patch.yml`, `README.md`, `README-ca.md`, `README-zh.md`,
`CONTRIBUTING.md`, `AGENTS.md`, `SECURITY.md`, `CHANGELOG.md`, `LICENSE`.

I **no** ha de contenir: `docs/screenshots/` (fonts HTML dels mockups retirats, fora del paquet),
`docs/verification/`, `docs/notes/`, `docs/research/`, `test/`, `.github/`,
`.agent-teams/`, `.gitignore`. El camp `files` de `package.json` ja ho delimita;
`docs/images` hi és i `docs/screenshots` no.

Tampoc no hi viatgen les guies de repositori `docs/usage.md`, `docs/maintenance.md`,
`docs/verification.md`, `docs/development.md` ni aquest mateix runbook: no són a
`files`, i el tarball ha de continuar tenint 35 fitxers. Si alguna cosa ha de
viatjar, s'afegeix a `files` i a les llistes requerides de `ci.yml` i `release.yml`.

### 3.1 Format de sortida de `npm pack --dry-run --json`

Els passos de tarball de `.github/workflows/ci.yml` i `release.yml` llegeixen
`require("./pack.json")[0].files`, és a dir, esperen una **matriu**. Amb npm 10
(Node 22 del runner de CI) i npm 11 la sortida és una matriu. Amb npm 12 en una
màquina de desenvolupament la sortida és un **objecte indexat pel nom del
paquet**; el tarball és el mateix, però el parser local `[0]` donaria
`undefined`. Abans d'etiquetar una release, comprova el format al runner o amb
la seva versió de npm:

```bash
npm pack --dry-run --json > pack.json
node -e 'const p = require("./pack.json"); console.log(Array.isArray(p) ? "array" : Object.keys(p))'
```

Per reproduir-ho localment amb npm 12, selecciona l'entrada sigui quina sigui la
forma (`Array.isArray(p) ? p[0] : Object.values(p)[0]`). Si el runner canvia a
la forma d'objecte, caldrà actualitzar el parser dels dos workflows abans de
publicar; no s'ha de publicar amb el gate del tarball fallant.

## 4. Publicació manual a npm (recuperació; requereix confirmació explícita de l'usuari)

```bash
# 1. Comprova la identitat i la versió. L'última publicada és 0.6.0; el número
#    següent encara no existeix i ha de coincidir amb package.json i el tag.
npm whoami
npm view @aleixrocal/dsh-subagent-routing version    # esperat: 0.6.0 abans de publicar la propera versió

# 2. Verifica el tarball una última vegada
npm pack --dry-run --json

# 3. Publica el paquet scoped (publishConfig.access ja és "public"; --access public
#    és redundant i explícit)
npm publish --access public

# 4. Verifica (substitueix <X.Y.Z> per la versió acabada de publicar)
npm view @aleixrocal/dsh-subagent-routing version    # esperat: <X.Y.Z>
curl -s -o /dev/null -w '%{http_code}' https://registry.npmjs.org/@aleixrocal%2Fdsh-subagent-routing
# esperat: 200
```

Notes:

- Aquesta via manual és només una recuperació si el workflow de tag (§8) no es
  pot executar; la via normal des de `0.6.0` és etiquetar i deixar publicar
  `release.yml`. Tampoc no cal publicar la reparació actual fins que l'usuari
  decideixi fer el bump de versió.
- El paquet és **scoped** i `publishConfig.access` és `public` a `package.json`; `--access public` és redundant però explícit.
- `private` és `false` a `package.json`; sense això npm refusaria publicar.
- `repository` és a `package.json` (necessari perquè les imatges relatives del README es renderitzin a npmjs.com).
- Si el compte demana OTP (2FA), npm el sol·licitarà interactivament.

### 4.1 Mirall a GitHub Packages (perquè la secció «Packages» del repo s'ompli)

Cada release es publica als **dos** registres: npmjs (principal, el que instal·la la gent) i
GitHub Packages (mirall que fa aparèixer el paquet a la barra dreta del repositori).

```bash
# npmjs, com sempre (OIDC + provenance)
npm publish --access public --provenance

# mirall: GitHub Packages, amb el GITHUB_TOKEN del workflow
npm config set @aleixrocal:registry https://npm.pkg.github.com
npm config set //npm.pkg.github.com/:_authToken "$GITHUB_TOKEN"
npm publish --access public      # --provenance NO: GitHub Packages no accepta Sigstore
```

Requisits: el nom ha de tenir **scope del propietari** (`@aleixrocal/...`) i el workflow necessita
`permissions: packages: write`. GitHub Packages exigeix autenticació per instal·lar-hi res, encara
que el paquet sigui públic; per això **no** és el registre d'instal·lació: la comanda
`dsh plugin add` sempre apunta a npmjs.

El paquet vell `dsh-subagent-routing` (unscoped) queda **deprecated** amb el missatge
«Renamed to @aleixrocal/dsh-subagent-routing»; no s'hi publiquen més versions.
## 5. PR al catàleg (requereix confirmació explícita de l'usuari)

### 5.1 Contingut EXACT del fitxer (llest per enganxar)

Crea **un sol fitxer nou** a l'awesome:

Ruta: `data/plugins/AleixRocal__dsh-subagent-routing.yml`

```yaml
url: https://github.com/AleixRocal/dsh-subagent-routing
name: AleixRocal/dsh-subagent-routing
category: model
description:
  en: Routing table for DSH subagents that resolves each task kind to a model tier and checks the session subagent gate.
  zh: DSH 子代理路由表：将每种任务类型解析为模型层级，并检查会话的子代理门控。
icon: https://raw.githubusercontent.com/AleixRocal/dsh-subagent-routing/main/assets/icon.png
```

Regles que s'han de complir (font: `contributing.md` + recerca):

- **Sense comentaris** al YAML: *whatever is in the YAML is data*.
- `category` ha de ser una de les vàlides; `model` encaixa (comparables: `dsh-subagent-models` → model, `dsh-subagent-route` → model).
- `description.en`: una línia, acaba amb punt, sense superlativs; es verifica contra el codi.
- `description.zh`: opcional; si falta, la hi afegeix un maintainer.
- `icon`: **raster** (PNG), allotjat a GitHub via `raw.githubusercontent.com`; és `assets/icon.png` de **384×384** (el catàleg el dibuixa a ~96 px; 384 és correcte). **SVG es refusa** i hosts de tercers també.
- `name` del fitxer = `<owner>__<repo>` exacte; la CI el comprova contra el slug de `url`.

### 5.2 Passos de la PR (noms reals)

1. **Fork** `awesome-dsh-plugin/awesome-dsh-plugin` al compte `AleixRocal`.
2. **Clone** del fork:

   ```bash
   git clone https://github.com/AleixRocal/awesome-dsh-plugin.git
   cd awesome-dsh-plugin
   ```

3. **Branca** nova (nom descriptiu):

   ```bash
   git checkout -b add-dsh-subagent-routing
   ```

4. **Afegir el fitxer** a `data/plugins/AleixRocal__dsh-subagent-routing.yml` amb el contingut exacte de §5.1.
5. **Commit** (missatge convencional):

   ```bash
   git add data/plugins/AleixRocal__dsh-subagent-routing.yml
   git commit -m "Add dsh-subagent-routing plugin entry"
   git push -u origin add-dsh-subagent-routing
   ```

6. **Obrir la PR** des del fork cap a `awesome-dsh-plugin:main`.
   - **Títol:** `Add dsh-subagent-routing`
   - **Cos:**

     ```text
     Adds the dsh-subagent-routing plugin: a routing table that resolves each
     subagent task kind to a model tier (Flash / Pro / Kimi) and checks the
     session subagent gate. Package published on npm as @aleixrocal/dsh-subagent-routing.

     - package: https://www.npmjs.com/package/@aleixrocal/dsh-subagent-routing
     - repo: https://github.com/AleixRocal/dsh-subagent-routing
     - category: model
     ```

> **Obrir aquesta PR és una acció de l'usuari**: aquest runbook no crea el fork, no
> empeny la branca i no obre la PR. Cal confirmació explícita abans de fer res d'això.

### 5.3 Què comprova la CI de l'awesome

- Nom del fitxer = slug de `url` (`AleixRocal__dsh-subagent-routing`).
- `url` amb forma `https://github.com/owner/repo` exacte.
- `category` vàlida; `description.en` no buida i d'una línia; `icon` allotjada a GitHub i raster.
- **Edat del repo ≥ 1 dia** (per això la precondició P4).
- Que els README es regenerin sense errors.

> Una CI verda és la **precondició, no la decisió**: un maintainer revisa que el codi faci
> el que diu la descripció, que la categoria encaixi i que no estigui ja cobert (solapament
> amb `dsh-subagent-route`, `@xmoon76/dsh-subagent-router`, `dsh-subagent-models`).

## 6. Verificació després de publicar

### 6.1 npm

```bash
npm view @aleixrocal/dsh-subagent-routing version          # 0.6.0 (o la versió publicada)
npm view @aleixrocal/dsh-subagent-routing repository.url   # git+https://github.com/AleixRocal/dsh-subagent-routing.git
curl -s https://registry.npmjs.org/@aleixrocal%2Fdsh-subagent-routing | head -c 200
```

Comprova a `https://www.npmjs.com/package/@aleixrocal/dsh-subagent-routing` que:

- La fila de badges de `README.md` (CI, latest release, npm version, npm downloads per week, npm downloads per month, GitHub stars, llicència MIT → `LICENSE`, Node ≥ 22 i el badge estàtic «DSH plugin», `label=DSH&message=plugin`) es veu i enllaça on toca. Les dues insígnies de descàrregues llegeixen `api.npmjs.org`, que triga un dia a indexar un paquet nou: fins llavors mostren `package not found or too new`, i això **no** és un error de publicació.
- Els enllaços d'idioma (`README.md` / `README-ca.md` / `README-zh.md`) obren cada versió i no donen 404.
- Les 9 imatges del README es veuen, totes a `docs/images/en/`: les rutes `docs/images/...` viatgen dins del tarball.
- El camp `icon` és `assets/icon.png`, el raster **384×384** que dibuixa la fitxa del catàleg (el catàleg refusa SVG).

### 6.2 Instal·lació en un perfil de prova

```bash
# En un perfil de prova, no el de producció
dsh plugin --profile <perfil-prova> add @aleixrocal/dsh-subagent-routing
```

Després, en una **sessió nova** del perfil de prova, comprova que hi apareixen:

- La skill `dsh-subagent-driven`.
- La comanda `/dsh-subagent-routing` (prova `status`, `presets`, `gate`, `verify`).
- Les eines `subagent_route` i `subagent_team_plan`.
- La pàgina a *Settings → Plugins* i a la barra lateral de Settings, i la insígnia del compositor quan la sessió la mostra.
- Els rols d'Agent Teams només si la fila `agent-teams` és llegible; si no, `roles` i `GET /api/subagent-routing/teams` ho diuen amb `source: null` i llistes buides.

### 6.3 Aparició al mercat

- La web d'awesome i `dshmarket` recullen l'entrada *usually within a day* després del merge de la PR.
- L'índex `dsh-plugin-catalog` es publica amb build diari; Discover el refresca quan es publica aquest paquet.
- DSH cacheja l'índex (`cacheTtlMs` = 600000 ms = 10 min): no prometre aparició immediata.

## 7. Rollback

| Situació | Comanda | Nota |
|---|---|---|
| Versió acabada de publicar amb un bug greu, encara sense usuaris | `npm unpublish @aleixrocal/dsh-subagent-routing@<X.Y.Z>` | npm només ho permet en una finestra curta (72 h) i si cap altre paquet en depèn; preferiu la deprecació |
| Marcar una versió com a no recomanada | `npm deprecate @aleixrocal/dsh-subagent-routing@<X.Y.Z> "<motiu>"` | La forma segura: no esborra res |
| Publicar la correcció | `npm version patch && npm publish --access public` | puja la versió i publica la correcció |

- Si cal retirar l'entrada del catàleg, és una altra PR a `awesome-dsh-plugin` (editar o treure el YAML).
- **Mai** no esborreu una versió que un altre paquet pugui estar fent servir.

## 8. Publicació automàtica de versions (trusted publishing)

La via normal és el workflow `.github/workflows/release.yml`, que publica sol en
empènyer un tag, sense cap token de llarga durada (OIDC / trusted publishing).
La `0.6.0` ja és publicada; per a una versió nova, mou les notes de
`## [Unreleased]` a una secció datada, puja `version` a `package.json`, fes el
commit i crea el tag `v<version>` que coincideixi exactament. La publicació
manual de §4 queda com a recuperació.

> **Empènyer el tag és una acció de l'usuari.** `npm version` crea el commit i el tag, i
> `git push --follow-tags` dispara la publicació automàtica a npm: les dues requereixen
> **confirmació explícita**. Aquest runbook no les executa.

### 8.1 Ritual de release

```bash
# 1. Puja la versió al CHANGELOG i al package.json (patch, minor o major).
#    Mou abans les notes de [Unreleased] a la secció datada.
#    `npm version` actualitza package.json + package-lock (si n'hi ha) i crea el commit + tag.
npm version patch   # o minor / major

# 2. Empeny el commit i el tag plegats. El workflow release.yml s'activa amb el tag v*.
git push --follow-tags
```

Què passa sol, un cop el tag `vX.Y.Z` arriba a GitHub:

1. `release.yml` comprova que el tag (sense la `v`) coincideix amb `version` de `package.json`; si no, **falla** abans de publicar.
2. Executa `npm run check` i `npm test`.
3. Executa `npm pack --dry-run --json` i verifica que el tarball conté `README.md`, `README-ca.md`, `README-zh.md`, `CHANGELOG.md`, `LICENSE`, `cordis.patch.yml`, `lib/`, `assets/icon.svg`, `assets/icon.png`, `locale/`, la skill i les imatges de `docs/images/`, i que no hi ha `docs/screenshots`, `docs/verification`, `docs/notes`, `docs/research`, `test` ni `.github`; si falta o sobra res, **falla** abans de publicar.
4. Executa `npm publish --access public --provenance` **sense** `NODE_AUTH_TOKEN`: npm obté la identitat per OIDC i publica amb provenance de Sigstore.
5. Crea la *release* de GitHub per al tag amb la secció corresponent del `CHANGELOG.md` com a notes. Si la release ja existeix no la toca, així que la pàgina de *releases* no queda per darrere de npm.

### 8.2 Configuració única a npmjs.com (només un cop)

A la pàgina del paquet a npmjs.com:

1. **package → Settings → Trusted Publishing → GitHub Actions** (o *Add a new Trusted Publisher*).
2. Omple: **Owner** = `AleixRocal`, **Repository** = `dsh-subagent-routing`, **Workflow** = `release.yml`.
3. **Environment**: deixa-ho **buit** (el workflow no fa servir cap environment).
4. Desa. Des d'aquest moment, només aquest repo i aquest workflow poden publicar sense token.

   També es pot fer des del terminal, amb autenticació web/2FA:

   ```bash
   npm trust github @aleixrocal/dsh-subagent-routing --file release.yml --repo AleixRocal/dsh-subagent-routing -y
   npm trust list @aleixrocal/dsh-subagent-routing
   ```

   `--file` vol el **nom** del fitxer dins de `.github/workflows/` (`release.yml`), no la ruta.

### 8.3 Alternativa si OIDC no està disponible

Si el compte npm o l'organització no permet trusted publishing:

1. Crea un **token d'automatització granular** (type `automation`) i guarda'l com a secret del repo:
   `gh secret set NPM_TOKEN` (o a *Settings → Secrets and variables → Actions*).
2. Al pas de publicació de `release.yml`, substitueix el pas OIDC per:

   ```yaml
   - name: Publish to npm
     env:
       NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
     run: npm publish --access public
   ```

   (Amb token no cal `--provenance`. Cal **tornar a posar** `registry-url: https://registry.npmjs.org` a `setup-node`: el vam treure perquè escriu un `_authToken` i bloqueja l'OIDC, però aquesta variant sense OIDC el necessita per passar el token.)

### 8.4 Si el workflow falla

| Símptoma | Causa probable | Què fer |
|---|---|---|
| `Verify tag matches package version` falla | el tag no coincideix amb `version` de package.json | `npm version` ja sincronitza els dos; si has fet el tag a mà, esborra'l (`git tag -d vX.Y.Z`) i torna a fer `npm version` |
| `npm publish` falla amb `403 Forbidden` o `404` | la versió ja està publicada, o falta l'entrada de Trusted Publishing | comprova `npm view @aleixrocal/dsh-subagent-routing versions`; si ja hi és, fes `npm version patch` i torna a empènyer; si no, revisa §8.2 |
| `npm publish` falla per OTP/2FA | trusted publishing no configurat o environment incorrecte | confirma l'Owner/Repository/Workflow a §8.2 i que l'Environment sigui buit |
| El workflow no s'activa | el tag no comença per `v` | assegura't que el tag és `v*` (p. ex. `v0.6.0`) |
| `Publish to npm` falla amb **`404`** al `PUT` | l'intercanvi OIDC no troba cap entrada que encaixi | executa la sonda de §8.5: si `exchange` dona **404**, hi ha un camp de §8.2 que no coincideix (owner, repo, workflow o environment) |
| `Publish to npm` falla amb **`ENEEDAUTH`** | hi ha un `_authToken` al config d'usuari, i amb un token npm **no** fa mai l'intercanvi OIDC | treu `registry-url` de `setup-node`: escriu `//registry.npmjs.org/:_authToken=${NODE_AUTH_TOKEN}` i deixa el publish anònim |

### 8.5 Sonda: arriba l'OIDC al registre?

Abans de culpar el workflow, comprova si GitHub munta el token i si el registre el bescanvia. Aquest pas, dins del job (que ja té `id-token: write`), no fa fallar res i diu exactament on és el problema:

```yaml
- name: Diagnose npm OIDC
  continue-on-error: true
  run: |
    echo "oidc endpoint: ${ACTIONS_ID_TOKEN_REQUEST_URL:+present}"
    OIDC=$(curl -sS -H "Authorization: bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" \
      "${ACTIONS_ID_TOKEN_REQUEST_URL}&audience=npm:registry.npmjs.org" | jq -r '.value // empty')
    echo "oidc token: ${OIDC:+yes}"
    echo -n "exchange: "
    curl -sS -o /dev/null -w '%{http_code}\n' -X POST \
      "https://registry.npmjs.org/-/npm/v1/oidc/token/exchange/package/@aleixrocal%2Fdsh-subagent-routing" \
      -H "Authorization: Bearer $OIDC"
```

| `exchange` | Què vol dir |
|---|---|
| `200` | l'entrada de §8.2 encaixa; si el publish encara falla, mira el log del `npm publish` |
| `404` | el registre no reconeix aquest repo + workflow + environment: revisa §8.2 camp per camp |
| sense token (`oidc token:` buit) | falta `permissions: id-token: write` al workflow |

## 9. Límit explícit

Aquest runbook **no** publica res. `npm publish` (§4), l'empenta del tag de release (§8)
i la PR al catàleg awesome-dsh-plugin (§5) són **tres accions independents i cadascuna
requereix confirmació explícita de l'usuari**; les comandes de rollback de §7 també. La
preparació (paquet publicable, CI, tests, README i aquest document) és l'únic que queda
dins de l'abast del treball.
