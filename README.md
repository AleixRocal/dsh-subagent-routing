# dsh-subagent-routing

Tria amb quin model corre cada subagent, i fes que la decisió arribi a l'agent en comptes de quedar-se en un document.

El plugin aporta tres coses sobre la mateixa taula de routing:

- **La skill `dsh-subagent-driven`**, servida pel plugin amb la taula de routing generada a partir de la configuració viva.
- **`/dsh-subagent-routing`** per veure l'estat, llistar presets, verificar les rutes contra el catàleg del proveïdor i fixar un nivell.
- **L'eina `subagent_route`**, que respon amb la ruta d'un tipus de tasca i si la sessió la permet.

## On es configura

Obre **Settings → Plugins**, tria el bundle o la fila *Subagent routing* i desplega la seva configuració:

| Control | Què fa |
|---|---|
| Rutes per nivell | El model de cada nivell `flash` / `strong` / `premium`, com a `provider/model` |
| Presets per tipus de tasca | Quin nivell toca per explorar, implementar, tests, refactor, debug, planificar, revisar i migrar |
| Serveix la taula | Si la skill, la comanda i l'eina responen amb la taula o es queden neutres |
| Genera la taula dins de la skill | Si la skill incrusta la taula generada en carregar-se |
| Permet escriure el gate de models | Si el botó *Aplica al gate* pot tocar la política de subagents del perfil |

Els canvis es desen com a sobreescriptures de l'usuari a `~/.local/state/dsh-subagent-routing/settings.json`, per sobre del `config` declarat a `cordis.patch.yml`. El botó *Descartar els meus canvis* esborra aquest fitxer.

## El gate de subagents

Que una ruta existeixi i que la sessió la permeti són dues coses diferents. Qui decideix la segona és la política `subagent-model-selection` (`{ enabled, allowedModels }`):

- Si està desactivada, un subagent només pot córrer amb el model del pare.
- Si està activada, només amb les rutes que enumera.
- **Els canvis de gate només afecten sessions noves.** La pàgina ho recorda i la comanda `/dsh-subagent-routing gate` ho explica.

El plugin llegeix el gate pel servei de settings. Quan *Permet escriure el gate* està activat, el botó *Aplica al gate* el desa mitjançant l'editor de configuració del perfil; si el perfil no en té, la pàgina reporta el motiu i no toca cap fitxer de perfil a mà.

## Limitacions conegudes

- El catàleg de models surt del proveïdor configurat; si el perfil no n'exposa cap, la pàgina accepta rutes escrites a mà.
- Verificar comprova que la ruta **existeixi**; no fa una crida real al model. La prova de foc real és llençar un `subagent` amb la ruta i veure que no falla amb `is not allowed for this Session`.
- `kimi-k3` no té la retenció zero verificada en aquesta instal·lació: tracta'l com a no-ZDR.

## Desenvolupament

```bash
node --check lib/index.js && node --check lib/client.js && node --check lib/config.js && node --check lib/store.js
node test/config-smoke.mjs && node test/store-smoke.mjs
```

El plugin no té dependències de runtime: `@deepseek-ai/schemastery` i `@deepseek-ai/dsh-skill` es carreguen opcionalment, amb valors de reserva quan no hi són.
