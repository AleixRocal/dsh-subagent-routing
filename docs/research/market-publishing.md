# Publicació de `dsh-subagent-routing` al mercat DSH

> Recerca feta el **2026-11-27** (Europe/Madrid) sobre aquesta instal·lació (perfil `desktop`, `dshmarket` 1.84.1) i el repositori `AleixRocal/dsh-subagent-routing`.
> Tot el que hi ha aquí té una font primària enllaçada (URL o fitxer local). Les poques inferències estan marcades com a tals.
> No s'ha executat cap publicació: només lectures, `curl` de consulta i `git status`.

## 1. Resum

El mercat DSH **no té cap formulari ni cap keyword d'npm**. El camí real són **dues coses independents**:

1. **Publicar el paquet a npm** perquè sigui instal·lable (`dsh plugin add dsh-subagent-routing`) i perquè el catàleg en pugui resoldre una versió.
2. **Obrir una PR d'un sol fitxer YAML** al repositori `awesome-dsh-plugin/awesome-dsh-plugin` (`data/plugins/<owner>__<repo>.yml`). Aquesta llista alimenta alhora la web `awesome-dsh-plugin.com`, el mercat visual `dshmarket` i l'índex format 1 `dsh-plugin-catalog` que aquest perfil ja té configurat a **Plugins → Discover**.

No hi ha cap keyword d'npm que doni d'alta res, ni cap API de submissió a `dshmarket.com` (la pàgina `https://awesome-dsh-plugin.com/submit/` retorna **404**; el README de dshmarket diu explícitament que les entrades es proposen a l'altre repositori).

El nom **`dsh-subagent-routing` és lliure** al registre npm (HTTP **404** el 2026-11-27).

## 2. Com arriba un plugin al mercat d'aquesta instal·lació

### 2.1 Dues peces: un catàleg i un lector

| Peça | Què és | Evidència |
|---|---|---|
| `dsh-plugin-catalog` | Paquet npm (versió `2026.1127.28384`) que publica `index.json` en **format 1**: títol, descripció, categories i la llista `plugins` (mesurat: **7.076 entrades**). | `https://registry.npmjs.org/dsh-plugin-catalog/latest` i `https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json` |
| `awesome-dsh-plugin` | Repositori font de la llista. `data/plugins/*.yml`, un fitxer per plugin. El `index.json` i els README es generen des d'aquí. | `https://github.com/awesome-dsh-plugin/awesome-dsh-plugin` (`contributing.md`) |
| `plugins.json` (origen) | La llista completa servida per la web: `count: 13445`, `updated: 2026-11-26`. | `https://awesome-dsh-plugin.com/plugins.json` |
| `dsh-plugin-market` (DSH) | El lector oficial: llegeix els índexs que l'usuari configura i els valida amb `dsh-plugin-market-index`. | `packages/util/plugin-market-index/README.md` i `packages/boot/plugin-market/README.md` del repo `deepseek-ai/deepseek-harness` |
| `dshmarket` (mercat visual) | App de mercat que llegeix el catàleg d'awesome-dsh-plugin; **no és el catàleg**. | README de `dshmarket`, secció *Submit your plugin* |

Aquesta instal·lació té la fila oficial del mercat apuntant a l'índex npm:

```yaml
# ~/.dsh/profiles/desktop/cordis.patch.yml:61-65
- id: plugin-market
  name: "@deepseek-ai/dsh-plugin-market"
  config:
    indexes:
      - https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json
```

Conseqüència pràctica: **si el plugin no és al catàleg, no apareix a Discover** encara que estigui publicat a npm; i si no és a npm, el catàleg no en pot resoldre cap versió.

### 2.2 Diferència entre la llista i l'índex

- La web d'awesome llista **13.445** entrades, però l'índex format 1 en té **7.076**. El README ho explica: *"The index covers plugins published on npm with a known version; GitHub-only entries still install with the command beside them."*
- Cada entrada de l'índex porta `name` (nom npm), `title`, `description.en/zh`, `homepage`, `repository`, `metadata.category`, `versions[].source.type = "npm"`, `versions[].engines`. Exemple real: `https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json` → entrada `dsh-subagent-models`.
- L'especificació formal és l'Agent Note *Plugin market index format*: `https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-10-02-plugin-market-index-format.md`. Allà es veu que `format: 1`, `title` i `plugins[].name/versions` són camps del document; el camp `icon` és opcional i, en índexs HTTP, es resol relatiu a la URL de l'índex.
- El validador només comprova **forma**, no veracitat: *"the validator cannot verify that name, version, publishTimestamp, engines.dsh, or display fields match the package they describe, or that the package declares a bundle"* (`packages/util/plugin-market-index/README.md`, *Known Limitations*).

### 2.3 Què veu l'usuari

- **Settings → Plugins → Discover** (mercat oficial): graella de targetes + pàgina de detall amb el *document de detall* del plugin (Markdown amb imatges). La pàgina de detall llegeix el Markdown del **paquet publicat** o del **repo** (vegeu §6.3).
- **`dshmarket`** (mercat visual): targetes amb icona, categories, comentaris; el README diu que la llista ve del catàleg d'awesome i que *"the site and this market pick it up automatically, usually within a day"*.

## 3. Camí de publicació, pas a pas

### Pas 0 — Precondicions al repositori (abans de res)

| Requisit | Estat actual | Font |
|---|---|---|
| `dsh.bundle` declarat a `package.json` | **Sí** (`package.json:23-27`, `bundle.patch: ./cordis.patch.yml`) | `contributing.md` (awesome) |
| `cordis.patch.yml` al costat del manifest amb un `insert` `id`/`name` | **Sí** (`cordis.patch.yml:3-5`) | `contributing.md` |
| Codi real, no placeholder | **Sí** (`lib/*.js`, `test/*.mjs`, `skills/`) | `contributing.md` |
| Repo creat fa **≥ 1 dia** | **NO**: `created_at = 2026-11-27T10:50:10Z` | GitHub API `/repos/AleixRocal/dsh-subagent-routing` + `contributing.md` |
| Topic `dsh-plugin` al repo | **NO**: `topics: []` | GitHub API + `contributing.md` |
| Descripció honesta i sense màrqueting | Pendent de redactar | `contributing.md` |

Conclusió del pas 0: **la PR al catàleg no es pot obrir fins que el repo tingui 1 dia** (a partir de `2026-11-28T10:50Z`, aproximadament). Publicar a npm sí que es pot fer abans.

### Pas 1 — Publicar a npm

1. Treure `"private": true` de `package.json:4`. Els docs d'npm són explícits: *"If you set `private: true` in your package.json, then npm will refuse to publish it"* (`https://raw.githubusercontent.com/npm/cli/latest/docs/lib/content/configuring-npm/package-json.md`, secció `private`).
2. Afegir les metadades que falten (§4.1): `repository`, `homepage`, `bugs`, `author`, `keywords`.
3. Verificar el contingut del tarball abans de publicar: `npm pack --dry-run` ha de llistar `README.md`, `lib/`, `assets/`, `locale/`, `skills/`, `cordis.patch.yml` i les imatges del README (vegeu §6.3 sobre `files`).
4. `npm publish` (paquet **unscoped**). Els docs d'npm només descriuen el comportament privat per defecte per als paquets amb scope, i `publishConfig` com la manera de forçar-ho; un paquet unscoped sense `publishConfig` es publica al registre públic. La versió actual és `0.1.0` i no ha estat mai publicada (registry 404), així que és una primera publicació neta.
5. Comprovar: `npm view dsh-subagent-routing version` i `curl -s -o /dev/null -w '%{http_code}' https://registry.npmjs.org/dsh-subagent-routing` → `200`.

> Nota: el README de l'awesome recomana publicar a npm perquè *"prebuilt installs skip the `allowBuilds` build-approval step"*. No publicar-ho també és possible (tarball a GitHub Releases + camp `tarball:`), però llavors no entra a l'índex de Discover.

### Pas 2 — PR al catàleg (una sola entrada YAML)

Segons `contributing.md`:

- Un únic fitxer nou: `data/plugins/<owner>__<repo>.yml`. En aquest cas: **`data/plugins/AleixRocal__dsh-subagent-routing.yml`**.
- Format exacte (exemple real: `data/plugins/Garybot126__dsh-subagent-models.yml`):

```yaml
url: https://github.com/AleixRocal/dsh-subagent-routing
name: AleixRocal/dsh-subagent-routing
category: model        # o workflow/tools; vegeu la llista de categories
description:
  en: One line, ends with a period, states what the plugin does.
  zh: opcional; si falta, l'afegeix un maintainer.
icon: https://raw.githubusercontent.com/AleixRocal/dsh-subagent-routing/main/assets/icon.png
```

- El fitxer **no pot portar comentaris** (*"whatever is in the YAML is data"*).
- Si `description` conté `": "`, s'ha de quoted (`contributing.md` ho marca com a error de parser).
- CI comprova automàticament: nom del fitxer = slug de `url`, `url` amb forma `https://github.com/owner/repo`, `category` vàlida, `description.en` no buida i d'una línia, `icon`/`tarball` allotjats a GitHub i del tipus correcte, **edat del repo ≥ 1 dia**, i que els README es regenerin.
- Revisió humana: que el codi faci el que diu la descripció, que la categoria encaixi, que no estigui ja cobert per una altra entrada, i que no hi hagi res sospitós al codi. *"A green CI run is the precondition, not the decision."*
- Pre-check local (opcional però recomanat): `npm ci && node scripts/generate-readme.mjs` al repo de l'awesome; *"runs the same entry validation CI runs and exits non-zero"*.

### Pas 3 — Propagació

- El build de l'awesome regenera README + `plugins.json` a `main`; la web i `dshmarket` ho recullen *"usually within a day"* (README de dshmarket).
- `dsh-plugin-catalog` es publica com a paquet npm amb build diari; l'índex de Discover es refresca quan es publica aquest paquet.
- DSH cacheja els índexs: `cacheTtlMs` per defecte **600000 ms (10 min)** a `plugin-market` (README del paquet, taula de config).

### Pas 4 — Instal·lació directa (no substitueix el catàleg)

Un cop publicat a npm, qualsevol pot instal·lar-lo sense esperar el catàleg:

```bash
dsh plugin --profile <profile> add dsh-subagent-routing
```

Aquesta és la mateixa forma que fan servir els READMEs publicats (p. ex. `dsh-subagent-models`). El mercat construeix la instal·lació com `name@version` contra el registre npm (`marketInstallTarget`, `plugin-market-index/README.md`).

### Què **no** és el camí

- **No** hi ha keyword d'npm que doni d'alta el plugin. Cap font consultada (contributing, README d'awesome, README de dshmarket, especificació de l'índex, codi local de dshmarket) fa servir keywords d'npm per descobrir plugins.
- **No** hi ha formulari a `dshmarket.com`: `https://awesome-dsh-plugin.com/submit/` → **404**; el README de dshmarket diu *"Please don't PR plugin entries against this repo"*.
- **No** cal editar cap fitxer d'aquesta instal·lació per publicar; l'índex ja està configurat.

## 4. Camps exactes i metadades

### 4.1 `package.json` del plugin

| Camp | Requerit per | Regla / estat actual |
|---|---|---|
| `name` | npm + catàleg | `dsh-subagent-routing` (`package.json:2`). És el nom que el catàleg resol com a paquet npm. |
| `version` | npm + catàleg | `0.1.0` (`package.json:3`). Primera publicació. |
| `private` | npm publish | **Ha de desaparèixer o ser `false`**. Ara és `true` (`package.json:4`) i npm refusa publicar. |
| `type` | runtime | `module` (`package.json:5`). |
| `description` | npm + fallback de descripció | Present (`package.json:6`). |
| `files` | npm tarball | `lib`, `assets`, `skills`, `locale`, `cordis.patch.yml`, `README.md` (`package.json:15-22`). **Hi falten les captures del README** si es desa una carpeta nova (p. ex. `docs/screenshots`). npm sempre inclou `package.json`, `README` i `LICENSE` encara que no siguin a `files` (docs npm, secció `files`). |
| `dsh.bundle.patch` | instal·lable | Present (`package.json:23-27`). És **el camp que fa el plugin instal·lable**; `dsh.client` sol no ho és (`contributing.md`). |
| `dsh.client` | UI web | Present (`platform: web`, `inject`) (`package.json:28-38`). |
| `dsh.manifestVersion` | manifest | `1` (`package.json:24`). |
| `icon` + `exports["./icon"]` | targeta a DSH | Present: `assets/icon.svg` (`package.json:7` i `exports`). DSH accepta SVG per a la icona del bundle; la imatge ha d'anar dins de `files` (`docs/cookbook/adding-a-package.md`, §5). |
| `exports` | resolució | `.`, `./client`, `./locale/*.json`, `./icon`, `./package.json` (`package.json:8-14`). |
| `engines.node` | runtime | `>=22` (`package.json:39-41`). |
| `engines.dsh` | compatibilitat al mercat | **Absent.** No és obligatori: el validador omple `engines` buit i la compatibilitat es calcula amb `engines.dsh`; un valor buit no imposa restricció (`plugin-market-index/README.md`). Si es vol declarar compatibilitat, és aquí. |
| `license` | npm + GitHub | `MIT` (`package.json:43`). **No hi ha fitxer `LICENSE`** al repo (arrel: `.gitignore`, `README.md`, `assets`, `cordis.patch.yml`, `lib`, `locale`, `package.json`, `skills`, `test`). npm l'inclou sempre *si existeix*; GitHub no detectarà la llicència sense el fitxer. |
| `repository` | npm + imatges del README | **Absent.** Imprescindible: npm reescriu les imatges relatives del README contra aquest camp (vegeu §6.4). |
| `homepage` | npm + catàleg | **Absent.** |
| `bugs` | npm | **Absent.** |
| `author` | npm | **Absent.** |
| `keywords` | npm search | **Absent.** No és requisit del mercat DSH, però ajuda a `npm search` (docs npm, secció `keywords`). Recomanat: `dsh`, `dsh-plugin`, `deepseek`, `harness`, `subagent`, `routing`, `model-routing`. |
| `publishConfig` | npm | No present; no cal per a un paquet unscoped. |

### 4.2 Camps de l'entrada YAML del catàleg

| Camp | Obligatori | Regla |
|---|---|---|
| `url` | sí | `https://github.com/owner/repo` exacte; monorepo → subdirectori. |
| `name` | sí | Text de l'enllaç: `owner/repo` (o `owner/repo#subname`). |
| `category` | sí | Un de: `agi ui usage theme model identity session memory tools wsl browser vision voice docs skill workflow git notify dev security remote market fun`. Per a aquest plugin, `model` o `workflow` encaixen (comparables: `dsh-subagent-models` → `model`, `dsh-subagent-route` → `model`, `dsh-subagent-library` → `workflow`). |
| `description.en` | sí | Una línia, acaba amb punt, sense superlativs; es verifica contra el codi. |
| `description.zh` | no | Si falta, l'afegeix un maintainer. |
| `icon` | no | **Imatge raster** (`png/jpg/jpeg/webp`) allotjada a GitHub, es dibuixa a ~96 px; **SVG i hosts de tercers es refusen**. Sense icona → avatar de l'owner. |
| `tarball` | no | `.tgz` a GitHub Releases, per a plugins que no es poden instal·lar des de codi font. |

### 4.3 Metadades de visualització DSH (`locale/*.json`)

Ja existeixen i són correctes:

- `locale/en.json`: `meta.title = "Subagent routing"`, `meta.description = "..."`.
- `locale/ca.json`: equivalents en català.

Regles (font: `docs/cookbook/adding-a-package.md` §5 *Plugin display metadata*):

- `en.json` és l'entrada de descoberta; els altres idiomes fan servir els mateixos camps.
- El títol cau a `package.json.name` i la descripció a `package.json.description` si falten.
- `meta.detail` (opcional) apunta a un Markdown relatiu al paquet, i és el **primer** candidat a document de detall (vegeu §6.3).

### 4.4 Què **no** cal

- No cal afegir cap fitxer a aquesta instal·lació: l'índex ja apunta a `dsh-plugin-catalog`.
- No cal `publishConfig.access` (unscoped).
- No cal cap camp propi de dshmarket al `package.json`: les dades de la targeta surten del YAML del catàleg.

## 5. Disponibilitat del nom `dsh-subagent-routing`

| Comprovació | Resultat | Evidència |
|---|---|---|
| Registre npm (API) | **404** `{"error":"Not found"}` | `https://registry.npmjs.org/dsh-subagent-routing` (consultat 2026-11-27) |
| Pàgina npmjs.com | **404** | `https://www.npmjs.com/package/dsh-subagent-routing` |
| Catàleg DSH | **No hi és** | `index.json`: cap entrada amb `name = dsh-subagent-routing` |

El nom és lliure en el moment de la consulta. Com que la disponibilitat és temporal, la manera de reservar-lo és publicar la versió `0.1.0`.

Noms propers que ja existeixen (risc de confusió i de "ja cobert", no de col·lisió):

| Paquet | Categoria | Repo |
|---|---|---|
| `dsh-subagent-route` | model | `https://github.com/SpaceRelay/dsh-subagent-control` (subdirectori `subagent-route`) |
| `@xmoon76/dsh-subagent-router` | workflow | `https://github.com/XMoon/dsh-subagent-router` |
| `dsh-subagent-models` | model | `https://github.com/Garybot126/dsh-subagent-models` |
| `dsh-plugin-subagent-director` | model | `https://github.com/SeverusZh/dsh-plugin-subagent-director` |
| `dsh-subagent-hub` | model | `https://github.com/ccsert/dsh-subagent-hub` |
| `dsh-subagent-control` | tools | `https://github.com/SpaceRelay/dsh-subagent-control` |

## 6. Convencions de README dels plugins publicats

### 6.1 Cinc exemples reals

1. **dshmarket** — `https://github.com/dsh-market/dsh-market#readme` (npm `dshmarket`). Logo centrat, fila d'insígnies npm/downloads/stars/license, captura `assets/demo-en.png` relativa, taula de sponsors, secció *Submit your plugin* que redirigeix al catàleg.
2. **dsh-better-sidebar** — `https://github.com/omdsh-dev/DSH-better-sidebar#readme`. Capçalera centrada amb 6 insígnies (npm version, downloads, CI, stars, license, versió de DSH suportada), vídeo de `github.com/user-attachments`, taula de funcionalitats amb captures relatives `./docs/screenshots/*.png`, versió xinesa a `README_ZH.md`.
3. **@nanmicoder/dsh-agent-teams** — `https://github.com/NanmiCoder/dsh-agent-teams#readme`. Hero SVG `./assets/readme/hero.svg` amb `width="100%"`, insígnies npm/license/DSH + insígnies de directoris tercers, captura `./assets/readme/workspace.png` a `width="100%"`, secció *Releases*, taula "Why AgentTeams?", enllaç a `README_ZH.md`.
4. **dsh-ops** — `https://github.com/T-Auto/dsh-ops#readme`. Capçalera SVG `docs/assets/readme/dsh-ops-header.svg` amb `width="640"`, insígnies npm/stars, dues captures `github.com/user-attachments` amb `height="300"`, secció d'instal·lació pròpia i enllaços a `docs/`.
5. **dsh-subagent-models** (el veí més proper) — `https://github.com/Garybot126/dsh-subagent-models#readme`. H1 + paràgraf bilingüe, taula de captures amb rutes relatives `docs/screenshots/*.png`, bloc `dsh plugin add` per npm i per GitHub, taula "Where to set it", i secció de precedència.

### 6.2 Patrons comuns

- **H1 = nom del paquet**, una o dues frases de què fa, i sovint la mateixa frase en xinès o enllaç a `README_ZH.md` / `README.en.md`.
- **Insígnies** amb `img.shields.io`: versió npm, descàrregues, estrelles de GitHub, estat de CI, llicència; opcionalment versió de DSH suportada. Sempre dins d'un `<div align="center">` o `<p align="center">`.
- **Imatge principal** (hero): SVG propi dins del repo (`assets/readme/hero.svg`) o captura ampla amb `width="100%"`.
- **Captures de funcionalitats**: taules de 2 columnes amb una captura per cel·la, rutes **relatives** dins del repo (`docs/screenshots/`, `assets/readme/`), amplades entre `320` i `100%`.
- **Bloc d'instal·lació** amb la comanda exacta `dsh plugin --profile <profile> add <nom>` i, sovint, l'alternativa `github:owner/repo`.
- **Taules de comportament** (què fa cada control, precedència, on es configura) i una secció de **limitacions** conegudes.
- **Llicència** enllaçada al fitxer `LICENSE`.

### 6.3 Regles específiques de DSH per al README i les imatges

Font: `packages/util/plugin-detail/README.md` i `packages/boot/plugin-manager/README.md`.

- El **document de detall** que es veu a *Settings → Plugins* i a Discover és el primer que existeixi, en aquest ordre:
  1. `meta.detail` del `locale/<idioma>.json` (Markdown relatiu al paquet, acabat en `.md`/`.markdown`, sense `..`).
  2. **`README.md`** del paquet (també `readme.md`, `Readme.md`, `README.markdown`, `README`).
  3. El README del repositori (només a les entrades del mercat; mai a la pàgina del bundle instal·lat).
- Mida màxima del document: `detailMaxBytes` = **1.048.576 bytes (1 MiB)** (`plugin-manager`). Si el README el supera, la lectura falla.
- Imatges: es resolen **relatives al document**; tipus permesos **PNG, JPEG, GIF, WebP, AVIF i SVG**; qualsevol altra cosa es descarta.
- Origen de les imatges: el paquet local, els CDN de fitxers npm (**jsDelivr, unpkg, npmmirror**, en aquest ordre) o el repositori (només entrades del mercat). Mida màxima per imatge: `detailImageMaxBytes` = **5.242.880 bytes (5 MiB)**.
- **Conseqüència directa**: si el README referencia `docs/screenshots/x.png` i aquesta carpeta no és dins del tarball npm (camp `files`), la imatge donarà 404 tant a npm com a Discover.
- La icona de la targeta a DSH surt de `package.json` `icon` (o `exports["./icon"]`); SVG és acceptable aquí, i la imatge ha d'anar dins de `files` (`adding-a-package.md` §5).
- La icona del **catàleg** és una altra cosa: raster, ~96 px, allotjada a GitHub (§4.2). Per tant, `assets/icon.svg` no serveix per al YAML del catàleg; el fitxer raster és `assets/icon.png` (384×384), que ja és dins de `files`.

### 6.4 Render a npmjs.com

- npm reescriu les imatges relatives del README contra el camp `repository`. Comprovat: a `https://www.npmjs.com/package/dsh-better-sidebar`, la imatge `./docs/screenshots/files-tree.png` surt com a `https://raw.githubusercontent.com/omdsh-dev/DSH-better-sidebar/HEAD/docs/screenshots/files-tree.png`.
- Per tant, **sense `repository` al `package.json`, les captures relatives del README no es veuran a npmjs.com**. Les URLs absolutes (`https://github.com/user-attachments/...`) es veuen sempre, però no viatgen dins del paquet.
- Si les captures han de sortir a npm **i** a Discover, han d'estar dins del tarball i el README ha de fer servir rutes relatives: les dues coses alhora.

## 7. Riscos i incògnites

| # | Risc / incògnita | Impacte | Mitigació | Font |
|---|---|---|---|---|
| R1 | `"private": true` a `package.json:4` | `npm publish` refusat | Treure'l abans de publicar | docs npm `private` |
| R2 | Sense `repository` | Imatges relatives del README trencades a npm; pitjor fitxa | Afegir `repository`, `homepage`, `bugs`, `author`, `keywords` | docs npm + observació a npmjs.com |
| R3 | Repo creat el 2026-11-27 | CI de l'awesome el refusa fins passades 24 h | Esperar a `2026-11-28T10:50Z` o més | `contributing.md` + API GitHub |
| R4 | `topics: []` | Requisit de la llista incomplert | `gh repo edit --add-topic dsh-plugin` | `contributing.md` |
| R5 | No hi ha fitxer `LICENSE` | GitHub no detecta la llicència; npm no l'inclou al tarball | Afegir `LICENSE` MIT | docs npm `files`/`license`; arrel del repo |
| R6 | Icona del catàleg en SVG | El YAML seria refusat (només raster) | Referenciar `assets/icon.png` (384×384) amb URL `raw.githubusercontent.com` | `contributing.md` (secció *Icon*) |
| R7 | Solapament amb `dsh-subagent-route`, `@xmoon76/dsh-subagent-router`, `dsh-subagent-models` | Un maintainer pot considerar que "ja està cobert" | Descripció que destaqui el que és diferent: taula de routing + skill servida + gate de la sessió | `contributing.md` (criteri 4) |
| R8 | Descripció que no coincideix amb el codi | Rebuig (és el motiu principal de rebuig) | Descriure només el que fan `lib/index.js`, `lib/skill.js` i `lib/client.js`; res de "46 eines" si no hi són | `contributing.md` |
| R9 | Imatges fora de `files` | 404 a npm i a Discover | Incloure la carpeta de captures a `files` | `plugin-detail/README.md` |
| R10 | README > 1 MiB | El detall no es llegeix | Mantenir el README per sota d'1 MiB; imatges ≤ 5 MiB cadascuna | `plugin-manager/README.md` |
| R11 | Canvis sense cometre al repo | Es publicaria un estat no reproducible; CI no cobreix el diff | Cometre els canvis (`git status`: `README.md`, `lib/client.js`, `lib/index.js`, `lib/skill.js`, `package.json`, `skills/.../REFERENCE.md`, `skills/.../SKILL.md` modificats; `lib/gate.js`, `test/gate-smoke.mjs`, `.agent-teams/`nous) abans de publicar | `git status --porcelain` |
| R12 | Disponibilitat del nom és temporal | Algú altre el podria agafar | Publicar `0.1.0` aviat; el nom és lliure avui (404) | registry npm |
| R13 | Propagació no immediata | La fitxa pot trigar ~1 dia | No prometre aparició immediata | README dshmarket; `cacheTtlMs` 10 min |
| R14 | README actual en català | És el document de detall per a tots els idiomes (fallback) | Si es vol audiència global, `README.md` en anglès i `README.ca.md` en català; o `meta.detail` per idioma | `plugin-detail/README.md` (cadena d'idiomes) |
| R15 | `engines.dsh` absent | Cap restricció de compatibilitat (bo ara, arriscat si DSH trenca) | Opcional: declarar `engines.dsh` | `plugin-market-index/README.md` |
| I1 | Com resol l'awesome el nom npm del repo | **Inferència**: el CI llegeix el `package.json` del repo. Suport: al catàleg hi ha noms scoped (`@leetoners/dsh-ui-subagent-monitor`) que no coincideixen amb el slug del repo | Verificar-ho al PR; el pre-check local ho hauria de dir | `index.json` + `plugins.json` |
| I2 | Criteri humà sobre duplicats | No automatitzable | Descripció honesta i específica | `contributing.md` |
| I3 | 2FA/OTP del compte npm | Pot bloquejar la publicació | Comprovar la configuració del compte npm abans | — (fora de l'abast de la recerca) |

## 8. Checklist de publicació

- [ ] `private` tret de `package.json`; versió `0.1.0` (o la que es decideixi) i `repository`/`homepage`/`bugs`/`author`/`keywords` afegits.
- [ ] `LICENSE` MIT afegit a l'arrel.
- [ ] Comprovar que `assets/icon.png` (raster, 384×384) és present i dins de `files`.
- [ ] Captures del README a `docs/screenshots/` (o similar) **dins de `files`**, amb rutes relatives i `width` explícit.
- [ ] README ≤ 1 MiB, imatges ≤ 5 MiB, seccions: què fa, instal·lació, configuració, gate, limitacions, llicència.
- [ ] `npm pack --dry-run` llista el que cal; `npm test` verd.
- [ ] `git commit` + push dels canvis pendents; CI verd.
- [ ] Topic `dsh-plugin` al repo de GitHub.
- [ ] `npm publish` i verificació `npm view dsh-subagent-routing version`.
- [ ] PR d'un fitxer `data/plugins/AleixRocal__dsh-subagent-routing.yml` (només després de 24 h de vida del repo).
- [ ] Seguir la PR fins al merge; després comprovar `plugins.json` i l'índex de Discover.

## 9. Fonts

**Mercat i catàleg**
- `https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md` (regles d'entrada, YAML, icona, CI, revisió)
- `https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/README.md` (criteris de la llista, font d'índex)
- `https://awesome-dsh-plugin.com/plugins.json` (origen, 13.445 entrades, `updated: 2026-11-26`)
- `https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json` (índex format 1, 7.076 entrades)
- `https://registry.npmjs.org/dsh-plugin-catalog/latest` (paquet `2026.1127.28384`)
- `https://raw.githubusercontent.com/awesome-dsh-plugin/awesome-dsh-plugin/main/data/plugins/Garybot126__dsh-subagent-models.yml` (exemple d'entrada)
- `https://github.com/dsh-market/dsh-market#readme` (secció *Submit your plugin*; *Use this catalog as a DSH index source*)
- `https://www.dshmarket.com` / `https://dshmarket.com`

**DSH (especificació de l'índex i del detall)**
- `https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-10-02-plugin-market-index-format.md`
- `https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/util/plugin-market-index/README.md`
- `https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/boot/plugin-market/README.md`
- `https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/util/plugin-detail/README.md`
- `https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/boot/plugin-manager/README.md`
- `https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/cookbook/adding-a-package.md` (§5 metadades de visualització i icona)
- `https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/cookbook/adding-a-plugin-preview.md` (imatge de preview 640×300, SVG)

**npm**
- `https://raw.githubusercontent.com/npm/cli/latest/docs/lib/content/configuring-npm/package-json.md` (`private`, `files`, `repository`, `keywords`, `license`)
- `https://registry.npmjs.org/dsh-subagent-routing` → 404
- `https://www.npmjs.com/package/dsh-subagent-routing` → 404

**Instal·lació local**
- `~/.dsh/profiles/desktop/cordis.patch.yml:61-65` (fila `plugin-market` i índex)
- `~/.dsh/profiles/desktop/package.json` (`dshmarket` 1.84.1, `dsh-subagent-routing` com a `link:`)
- `~/.dsh/profiles/desktop/node_modules/dshmarket/lib/regions.js:84-101` (`CATALOG_OFFICIAL`, `CATALOG_PACKAGE`)
- `~/.dsh/profiles/desktop/node_modules/dshmarket/package.json` (`homepage: https://dshmarket.com`)

**Repositori del plugin**
- `https://api.github.com/repos/AleixRocal/dsh-subagent-routing` (`created_at`, `topics: []`, `private: false`)
- `package.json:2-4, 15-27, 43`; `cordis.patch.yml:3-5`; `locale/en.json`; `locale/ca.json`
- `git status --porcelain=v1` (7 modificats, 3 nous)

## 10. Evidència de comandes (executades en aquesta recerca)

| Comanda | Resultat |
|---|---|
| `curl -sS -o index.json https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json` | exit 0; 5.781.492 bytes |
| `node -e "...require('index.json')..."` | `format: 1`, `plugins.length = 7076`, `hasRouting = false` |
| `curl -sS https://registry.npmjs.org/dsh-subagent-routing` | HTTP **404** `{"error":"Not found"}` |
| `curl -sS https://awesome-dsh-plugin.com/plugins.json` | HTTP 200; `count: 13445`, `updated: 2026-11-26` |
| `curl -sS https://awesome-dsh-plugin.com/submit/` | HTTP **404** |
| `curl -sS https://api.github.com/repos/AleixRocal/dsh-subagent-routing` | `topics: []`, `created_at: 2026-11-27T10:50:10Z` |
| `git status --porcelain=v1` | 7 fitxers modificats + 3 sense seguiment (`.agent-teams/`, `lib/gate.js`, `test/gate-smoke.mjs`) |
