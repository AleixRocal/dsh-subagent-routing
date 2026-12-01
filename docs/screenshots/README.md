# Fonts dels renders del README

Els PNG de `docs/images/` no es dibuixen a mà: surten d'aquests HTML, que reprodueixen el component real (`lib/client.js`: mateix CSS, mateix text) o dibuixen un diagrama del flux. **Cap és una captura de l'app en marxa**; les llegendes del README ho diuen imatge per imatge.

Aquesta carpeta no és dins de `files` de `package.json`, així que no viatja al tarball npm: només `docs/images/` hi entra.

## Regenerar les imatges

Cal un Chromium headless. Amb el que instal·la Playwright en aquest equip:

```bash
CHROME="$HOME/AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe"
ROOT="$(pwd)"

for spec in "routing-flow 1240 512" "settings-panel 780 1010" "gate-read 1240 548" "agent-teams 1240 382"; do
  set -- $spec
  "$CHROME" --headless --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --no-sandbox \
    --window-size="$2,$3" \
    --screenshot="$ROOT/docs/images/$1.png" \
    "file://$ROOT/docs/screenshots/src/$1.html"
done

# Icona raster del catàleg (fons transparent, 192 px de costat)
"$CHROME" --headless --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --no-sandbox \
  --window-size=192,192 --default-background-color=00000000 \
  --screenshot="$ROOT/assets/icon.png" "file://$ROOT/docs/screenshots/src/icon.html"
```

La mida de la finestra ha de coincidir amb la de cada HTML: si es queda curta, el retall talla el peu de la imatge. `--force-device-scale-factor=2` desa el PNG al doble de píxels, que és el que fa llegible el text en pantalles retina.

## Quan hi hagi una captura real

Si algun dia es captura la pàgina de debò (*Settings → Plugins → Subagent routing*), substitueix `docs/images/settings-panel.png` i canvia la llegenda del README perquè digui que és una captura de l'app. Mentre no sigui així, la llegenda ha de continuar dient que és un render.

## Versions en anglès i en xinès

`src/en/` i `src/zh/` contenen els mateixos quatre fitxers (`routing-flow.html`, `settings-panel.html`, `gate-read.html`, `agent-teams.html`) amb el text traduït i exactament les mateixes mides de finestra que els originals. Els PNG es desen a `docs/images/en/` i `docs/images/zh/`; el render és el mateix que el català, canviant només la carpeta de sortida i la d'origen.

```bash
CHROME="$HOME/AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe"
ROOT="$(pwd)"

for lang in en zh; do
  for spec in "routing-flow 1240 512" "settings-panel 780 1010" "gate-read 1240 548" "agent-teams 1240 382"; do
    set -- $spec
    "$CHROME" --headless --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --no-sandbox \
      --window-size="$2,$3" \
      --screenshot="$ROOT/docs/images/$lang/$1.png" \
      "file://$ROOT/docs/screenshots/src/$lang/$1.html"
  done
done
```

Cada imatge surt al doble de píxels de la font (per exemple `routing-flow` 2480×1024 des de 1240×512) gràcies a `--force-device-scale-factor=2`. Els tres README enllacen les imatges del seu idioma.
