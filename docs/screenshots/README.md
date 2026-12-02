# README images

The PNGs in `docs/images/` are now **live captures** of the running app (see
`docs/images/MANIFEST.md` and `docs/notes/capture-live-gui.md`). The HTML files in
`src/` are the *old* mockups: they no longer match the shipped images and must not be
used to regenerate them.

The mockup renders that used to live in `docs/images/`, `docs/images/en/` and
`docs/images/zh/` were deleted in the t16 capture pass. `src/` is kept only as history;
`assets/icon.png` is still generated from `src/icon.html` with the command below.

## Icon (still generated)

```bash
CHROME="$HOME/AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe"
"$CHROME" --headless --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --no-sandbox \
  --window-size=192,192 --default-background-color=00000000 \
  --screenshot="$(pwd)/assets/icon.png" "file://$(pwd)/docs/screenshots/src/icon.html"
```

## Capturing the real UI

Do not screenshot these HTML files again for the README. Boot a host from this tree and
drive it over CDP; the exact commands, the profile recipe and the values that must appear
are in `docs/notes/capture-live-gui.md`.
