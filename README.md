# Saturn

Material You theme for [Spicetify](https://spicetify.app) and a synced lyrics app to go with it.

[Русский](README.ru.md)

![Saturn](preview.png)

- **Theme** — tonal Material 3 surfaces, rounded panels, an animated Saturn (rings, particles, a moon) in the corner of the main view. It is drawn in an `OffscreenCanvas` worker at 30 fps, so Spotify's main thread does no work for it. The play button changes shape: square while playing, circle while paused.
- **Live colors** (optional) — with [matugen](https://github.com/InioX/matugen), Spotify repaints itself when your wallpaper changes, no restart and no `spicetify apply`.
- **Saturn Lyrics** — synced lyrics: Spotify's own first, then [LRCLIB](https://lrclib.net). Lyrics for the current and the next track are fetched ahead, so the page opens with lines ready. A button in the player bar opens and closes the page.

Color schemes: `Mars` (default), `Neptune`, `Europa`, `Titan`, `Venus`, `Moon` (monochrome).

## Install

### Marketplace

Open **Marketplace → Themes**, find **Saturn**, press **Install**. Pick a color scheme in the theme's settings.

Marketplace can't install custom apps. Install **Saturn Lyrics** by hand (below).

### By hand

```bash
git clone https://github.com/makaka393/spicetify-saturn
cd spicetify-saturn
SPICE="$(dirname "$(spicetify -c)")"
cp -r Saturn "$SPICE/Themes/"
cp -r saturn-lyrics "$SPICE/CustomApps/"
spicetify config current_theme Saturn color_scheme Mars inject_theme_js 1
spicetify config custom_apps saturn-lyrics
spicetify apply
```

On Windows (PowerShell), the Spicetify folder is `$env:APPDATA\spicetify`.

## Live colors with matugen

Copy the two templates from `matugen/` to `~/.config/matugen/templates/` and add to `~/.config/matugen/config.toml`:

```toml
[templates.spicetify]
input_path = "~/.config/matugen/templates/spicetify.ini"
output_path = "~/.config/spicetify/Themes/Saturn/color.ini"

[templates.spicetify_live]
input_path = "~/.config/matugen/templates/spicetify-live.json"
# next to Spotify's xpui folder; this path is for the Arch package
output_path = "/opt/spotify/Apps/xpui/saturn-colors.json"
```

Then set the scheme once and apply:

```bash
spicetify config color_scheme matugen
spicetify apply
```

The theme rereads `saturn-colors.json` every few seconds while Spotify is visible and when the window gets focus. `color.ini` is the fallback baked in by `spicetify apply`. Without matugen the theme uses the scheme you picked.

## License

MIT
