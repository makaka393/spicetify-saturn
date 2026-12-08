# Saturn

Тема Material You для [Spicetify](https://spicetify.app) и приложение с синхронным текстом песен к ней.

[English](README.md)

![Saturn](preview.png)

- **Тема** — тональные поверхности Material 3, скруглённые панели, анимированный Сатурн (кольца, частицы, луна) в углу главной панели. Рисуется в `OffscreenCanvas`-воркере, 30 кадров в секунду: главный поток Spotify на него не тратится. Кнопка play меняет форму: квадрат, пока играет, круг на паузе.
- **Живые цвета** (по желанию) — с [matugen](https://github.com/InioX/matugen) Spotify перекрашивается при смене обоев без перезапуска и без `spicetify apply`.
- **Saturn Lyrics** — синхронный текст: сначала свой у Spotify, потом [LRCLIB](https://lrclib.net). Текст текущего и следующего трека грузится заранее, страница открывается уже со строками. Кнопка в плеере открывает и закрывает страницу.

Цветовые схемы: `Mars` (по умолчанию), `Neptune`, `Europa`, `Titan`, `Venus`, `Moon` (монохром).

## Установка

### Marketplace

**Marketplace → Themes**, найти **Saturn**, нажать **Install**. Схема выбирается в настройках темы.

Приложения Marketplace не ставит. **Saturn Lyrics** ставится вручную (ниже).

### Вручную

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

В Windows (PowerShell) папка Spicetify — `$env:APPDATA\spicetify`.

## Живые цвета через matugen

Скопировать два шаблона из `matugen/` в `~/.config/matugen/templates/` и добавить в `~/.config/matugen/config.toml`:

```toml
[templates.spicetify]
input_path = "~/.config/matugen/templates/spicetify.ini"
output_path = "~/.config/spicetify/Themes/Saturn/color.ini"

[templates.spicetify_live]
input_path = "~/.config/matugen/templates/spicetify-live.json"
# рядом с папкой xpui Spotify; путь для пакета Arch
output_path = "/opt/spotify/Apps/xpui/saturn-colors.json"
```

Потом один раз выбрать схему и применить:

```bash
spicetify config color_scheme matugen
spicetify apply
```

Тема перечитывает `saturn-colors.json` раз в несколько секунд, пока Spotify на экране, и при фокусе окна. `color.ini` — запасные цвета, их вшивает `spicetify apply`. Без matugen тема берёт выбранную схему.

## Лицензия

MIT
