# Runbook de publicació: dsh-subagent-routing

> Aquest document és l'única font de passos per publicar el plugin al registre npm
> i al mercat DSH. **Cap pas no s'executa automàticament**: la publicació real
> (npm publish, PR al catàleg) requereix **confirmació explícita de l'usuari** i queda
> fora de l'abast del treball de preparació. Cada comanda d'aquí és una proposta que
> l'usuari aprova i executa quan ho decideixi.

Fonts de veritat: `docs/research/market-publishing.md` (recerca de la via de publicació)
i els `contributing.md` d'awesome-dsh-plugin. Quan aquest runbook contradigui la
recerca, mana la recerca enllaçada allà.

## 1. Resum del camí

Publicar aquest plugin són **dues coses independents**:

1. **npm** — publicar el paquet unscoped `dsh-subagent-routing`, perquè sigui instal·lable
   (`dsh plugin add dsh-subagent-routing`) i perquè el catàleg en pugui resoldre una versió.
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
| P4 | **Edat del repo ≥ 24 h** | creat **2026-11-27T10:50Z** → la PR al catàleg no passa la CI fins **no abans de 2026-11-28T10:50Z** |
| P5 | Canvis del repo **comessos i empesos** (gate fix + routing Agent Teams) | `git status` net excepte `.agent-teams/` (que està a `.gitignore`) |
| P6 | CI verd al repo (check + test) | `.github/workflows/ci.yml` |
| P7 | `npm pack --dry-run` llista el contingut esperat | vegeu §3 |

> **Precondició amb data (P4):** la PR al catàleg es refusa automàticament fins que el
> repo tingui 24 h. Com que es va crear el **2026-11-27T10:50Z**, no obris la PR abans de
> **2026-11-28T10:50Z**. Publicar a npm **sí** es pot fer abans d'aquesta data.

## 3. Contingut del tarball (verificació prèvia)

```bash
npm run check   # node --check dels mòduls de lib/
npm test        # 4 smoke suites
npm pack --dry-run
```

El tarball ha de llistar (verificat el 2026-11-27):

- `README.md`, `LICENSE`, `package.json`, `cordis.patch.yml`
- `lib/` (index, client, config, gate, store, skill)
- `skills/dsh-subagent-driven/` (SKILL.md, REFERENCE.md)
- `locale/` (en.json, ca.json)
- `assets/` (icon.svg per al bundle, icon.png **384×384** per al catàleg)
- `docs/images/` (4 PNG: routing-flow, settings-panel, gate-read, agent-teams) — **han de viatjar dins del paquet** o donen 404 a npm i a Discover

I **no** ha de contenir: `docs/screenshots/` (fonts HTML dels renders, fora del paquet),
`docs/research/`, `test/`, `.github/`, `.agent-teams/`, `.gitignore`. El camp `files` de
`package.json` ja ho delimita; `docs/images` hi és i `docs/screenshots` no.

## 4. Publicació a npm (requereix confirmació explícita de l'usuari)

```bash
# 1. Comprova la identitat i la versió (ha de ser 0.2.0, mai publicada abans)
npm whoami
npm view dsh-subagent-routing version    # esperat: 404 fins a la primera publicació

# 2. Verifica el tarball una última vegada
npm pack --dry-run

# 3. Publica el paquet unscoped (public per defecte; no cal publishConfig)
npm publish --access public

# 4. Verifica
npm view dsh-subagent-routing version    # esperat: 0.2.0
curl -s -o /dev/null -w '%{http_code}' https://registry.npmjs.org/dsh-subagent-routing
# esperat: 200
```

Notes:

- El paquet és **unscoped**, així que `--access public` és redundant però explícit.
- `private` ja és `false` a `package.json`; sense això npm refusaria publicar.
- `repository` és a `package.json` (necessari perquè les imatges relatives del README es renderitzin a npmjs.com).
- Si el compte demana OTP (2FA), npm el sol·licitarà interactivament.

## 5. PR al catàleg (requereix confirmació explícita; no abans de 2026-11-28T10:50Z)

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
     session subagent gate. Package published on npm as dsh-subagent-routing.

     - package: https://www.npmjs.com/package/dsh-subagent-routing
     - repo: https://github.com/AleixRocal/dsh-subagent-routing
     - category: model
     ```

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
npm view dsh-subagent-routing version          # 0.2.0
npm view dsh-subagent-routing repository.url   # git+https://github.com/AleixRocal/dsh-subagent-routing.git
curl -s https://registry.npmjs.org/dsh-subagent-routing | head -c 200
```

Comprova a `https://www.npmjs.com/package/dsh-subagent-routing` que les imatges del README es veuen.

### 6.2 Instal·lació en un perfil de prova

```bash
# En un perfil de prova, no el de producció
dsh plugin --profile <perfil-prova> add dsh-subagent-routing
```

Després, en una **sessió nova** del perfil de prova, comprova que hi apareixen:

- La skill `dsh-subagent-driven`.
- La comanda `/dsh-subagent-routing` (prova `status`, `presets`, `gate`, `verify`).
- L'eina `subagent_route`.
- La pàgina a *Settings → Plugins*.

### 6.3 Aparició al mercat

- La web d'awesome i `dshmarket` recullen l'entrada *usually within a day* després del merge de la PR.
- L'índex `dsh-plugin-catalog` es publica amb build diari; Discover el refresca quan es publica aquest paquet.
- DSH cacheja l'índex (`cacheTtlMs` = 600000 ms = 10 min): no prometre aparició immediata.

## 7. Rollback

| Situació | Comanda | Nota |
|---|---|---|
| Versió acabada de publicar amb un bug greu, encara sense usuaris | `npm unpublish dsh-subagent-routing@0.2.0` | npm només ho permet en una finestra curta (72 h) i si cap altre paquet en depèn; preferiu la deprecació |
| Marcar una versió com a no recomanada | `npm deprecate dsh-subagent-routing@0.2.0 "Superseded by 0.2.1"` | La forma segura: no esborra res |
| Publicar la correcció | `npm version patch && npm publish --access public` | puja a 0.2.1 i publica la correcció |

- Si cal retirar l'entrada del catàleg, és una altra PR a `awesome-dsh-plugin` (editar o treure el YAML).
- **Mai** no esborreu una versió que un altre paquet pugui estar fent servir.

## 8. Publicació automàtica de versions (trusted publishing)

La versió **0.2.0 es publica manualment ara** (vegeu §4). Per a les **següents**,
hi ha un workflow `.github/workflows/release.yml` que publica sol en empènyer un tag,
sense cap token de llarga durada (OIDC / trusted publishing).

### 8.1 Ritual de release

```bash
# 1. Puja la versió al CHANGELOG i al package.json (patch, minor o major).
#    `npm version` actualitza package.json + package-lock (si n'hi ha) i crea el commit + tag.
npm version patch   # o minor / major

# 2. Empeny el commit i el tag plegats. El workflow release.yml s'activa amb el tag v*.
git push --follow-tags
```

Què passa sol, un cop el tag `vX.Y.Z` arriba a GitHub:

1. `release.yml` comprova que el tag (sense la `v`) coincideix amb `version` de `package.json`; si no, **falla** abans de publicar.
2. Executa `npm run check` i `npm test`.
3. Executa `npm publish --access public --provenance` **sense** `NODE_AUTH_TOKEN`: npm obté la identitat per OIDC i publica amb provenance de Sigstore.

### 8.2 Configuració única a npmjs.com (només un cop)

A la pàgina del paquet a npmjs.com:

1. **package → Settings → Trusted Publishing → GitHub Actions** (o *Add a new Trusted Publisher*).
2. Omple: **Owner** = `AleixRocal`, **Repository** = `dsh-subagent-routing`, **Workflow** = `release.yml`.
3. **Environment**: deixa-ho **buit** (el workflow no fa servir cap environment).
4. Desa. Des d'aquest moment, només aquest repo i aquest workflow poden publicar sense token.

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

   (Amb token no cal `--provenance`, i cal que `setup-node` tingui `registry-url` — ja hi és.)

### 8.4 Si el workflow falla

| Símptoma | Causa probable | Què fer |
|---|---|---|
| `Verify tag matches package version` falla | el tag no coincideix amb `version` de package.json | `npm version` ja sincronitza els dos; si has fet el tag a mà, esborra'l (`git tag -d vX.Y.Z`) i torna a fer `npm version` |
| `npm publish` falla amb `403 Forbidden` o `404` | la versió ja està publicada, o falta l'entrada de Trusted Publishing | comprova `npm view dsh-subagent-routing versions`; si ja hi és, fes `npm version patch` i torna a empènyer; si no, revisa §8.2 |
| `npm publish` falla per OTP/2FA | trusted publishing no configurat o environment incorrecte | confirma l'Owner/Repository/Workflow a §8.2 i que l'Environment sigui buit |
| El workflow no s'activa | el tag no comença per `v` | assegura't que el tag és `v*` (p. ex. `v0.2.1`) |

## 9. Límit explícit

Aquest runbook **no** publica res: totes les comandes de §4, §5 i §7 són propostes que
**l'usuari aprova i executa**. La preparació (paquet publicable, CI, tests, README, aquest
document) és l'únic que queda dins de l'abast del treball.

