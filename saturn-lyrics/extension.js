// Saturn Lyrics — часть, которая грузится вместе со Spotify (subfiles_extension).
// Достаёт текст заранее: при смене трека — для текущего, чуть позже — для следующего в очереди,
// так что страница текста открывается уже с готовыми строками.
// Источники: синхронный текст Spotify (Musixmatch), затем LRCLIB — точный поиск и по названию.
// Плюс кнопка в плеере, которая открывает/закрывает страницу.
(function saturnLyricsData() {
    if (!window.Spicetify?.Player?.addEventListener || !Spicetify.CosmosAsync || !Spicetify.Platform?.History) {
        setTimeout(saturnLyricsData, 300);
        return;
    }

    const ROUTE = "/saturn-lyrics";
    const LEAD_GAP = 4000; // проигрыш дольше этого — показываем точки
    const cache = new Map(); // uri → Promise<result>, не больше 60 штук

    function trackInfo(item) {
        if (!item?.uri) return null;
        const m = item.metadata || {};
        const artists = item.artists?.map((a) => a.name).filter(Boolean);
        return {
            uri: item.uri,
            title: item.name || m.title || "",
            artist: artists?.length ? artists.join(", ") : m.artist_name || "",
            firstArtist: artists?.[0] || (m.artist_name || "").split(",")[0].trim(),
            album: item.album?.name || m.album_title || "",
            duration: item.duration?.milliseconds || Number(m.duration) || 0,
            cover: item.album?.images?.[0]?.url || m.image_xlarge_url || m.image_large_url || m.image_url || "",
        };
    }

    // строки синхронного текста → [{t, text}] + точки на долгих проигрышах
    function withGaps(lines, duration) {
        const out = [];
        const first = lines[0]?.t ?? 0;
        if (first > LEAD_GAP) out.push({ t: 0, text: "", gap: true });
        for (let i = 0; i < lines.length; i++) {
            const l = lines[i];
            const next = lines[i + 1]?.t ?? duration;
            if (!l.text.trim()) {
                // пустая строка в LRC = проигрыш; короткий — просто пропускаем
                if (next - l.t > LEAD_GAP) out.push({ t: l.t, text: "", gap: true });
                continue;
            }
            out.push({ t: l.t, text: l.text.trim() });
        }
        for (let i = 0; i < out.length; i++) out[i].end = out[i + 1]?.t ?? duration;
        return out;
    }

    function parseLrc(lrc) {
        const res = [];
        for (const raw of lrc.split(/\r?\n/)) {
            const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
            if (!stamps.length) continue;
            const text = raw.replace(/\[[^\]]*\]/g, "");
            for (const s of stamps) res.push({ t: Math.round((+s[1] * 60 + parseFloat(s[2].replace(":", "."))) * 1000), text });
        }
        return res.sort((a, b) => a.t - b.t);
    }

    async function fromSpotify(info) {
        if (!info.uri.startsWith("spotify:track:")) return null;
        const id = info.uri.split(":")[2];
        let body;
        try {
            body = await Spicetify.CosmosAsync.get(`https://spclient.wg.spotify.com/color-lyrics/v2/track/${id}?format=json&vocalRemoval=false&market=from_token`);
        } catch {
            return null;
        }
        const ly = body?.lyrics;
        if (!ly?.lines?.length) return null;
        if (ly.syncType === "LINE_SYNCED") {
            return {
                source: "Spotify",
                synced: withGaps(
                    ly.lines.map((l) => ({ t: +l.startTimeMs, text: l.words === "♪" ? "" : l.words || "" })),
                    info.duration
                ),
            };
        }
        return { source: "Spotify", plain: ly.lines.map((l) => l.words).filter((w) => w && w !== "♪") };
    }

    function fromLrclibBody(b, info) {
        if (!b) return null;
        if (b.instrumental) return { source: "LRCLIB", instrumental: true };
        if (b.syncedLyrics) return { source: "LRCLIB", synced: withGaps(parseLrc(b.syncedLyrics), info.duration) };
        if (b.plainLyrics) return { source: "LRCLIB", plain: b.plainLyrics.split(/\r?\n/) };
        return null;
    }

    async function fromLrclib(info) {
        if (!info.title) return null;
        const q = new URLSearchParams({ track_name: info.title, artist_name: info.firstArtist });
        try {
            const exact = new URLSearchParams(q);
            if (info.album) exact.set("album_name", info.album);
            if (info.duration) exact.set("duration", String(Math.round(info.duration / 1000)));
            const r = await fetch(`https://lrclib.net/api/get?${exact}`);
            if (r.ok) {
                const res = fromLrclibBody(await r.json(), info);
                if (res) return res;
            }
        } catch {}
        try {
            const r = await fetch(`https://lrclib.net/api/search?${q}`);
            if (!r.ok) return null;
            const list = await r.json();
            if (!Array.isArray(list) || !list.length) return null;
            // ближайший по длительности, синхронный в приоритете
            const sec = info.duration / 1000;
            list.sort((a, b) => !!b.syncedLyrics - !!a.syncedLyrics || Math.abs(a.duration - sec) - Math.abs(b.duration - sec));
            if (sec && Math.abs(list[0].duration - sec) > 8) return null;
            return fromLrclibBody(list[0], info);
        } catch {
            return null;
        }
    }

    async function load(info) {
        const sp = await fromSpotify(info);
        if (sp?.synced) return sp;
        const lr = await fromLrclib(info);
        if (lr?.synced) return lr;
        return sp || lr || { source: null };
    }

    function get(info) {
        if (!info) return Promise.resolve({ source: null });
        let p = cache.get(info.uri);
        if (!p) {
            p = load(info).catch(() => ({ source: null }));
            // неудачу не кэшируем навсегда — вдруг сеть
            p.then((r) => r.source || setTimeout(() => cache.get(info.uri) === p && cache.delete(info.uri), 60000));
            cache.set(info.uri, p);
            if (cache.size > 60) cache.delete(cache.keys().next().value);
        }
        return p;
    }

    window.SaturnLyrics = {
        get,
        current: () => trackInfo(Spicetify.Player.data?.item),
        ROUTE,
    };

    let nextTimer = 0;
    function prefetch() {
        get(window.SaturnLyrics.current());
        clearTimeout(nextTimer);
        nextTimer = setTimeout(() => {
            const n = Spicetify.Queue?.nextTracks?.[0]?.contextTrack;
            if (n?.uri && !n.uri.startsWith("spotify:ad")) get(trackInfo({ uri: n.uri, metadata: n.metadata }));
        }, 3000);
    }
    Spicetify.Player.addEventListener("songchange", prefetch);
    prefetch();

    // ───────── кнопка в плеере ─────────
    const History = Spicetify.Platform.History;
    const icon = `<svg role="img" height="16" width="16" viewBox="0 0 16 16" fill="currentColor"><circle cx="8" cy="8" r="3.2"/><ellipse cx="8" cy="8" rx="7" ry="2.1" fill="none" stroke="currentColor" stroke-width="1.3" transform="rotate(-18 8 8)"/></svg>`;
    const button = new Spicetify.Playbar.Button(
        "Текст",
        icon,
        () => (History.location.pathname === ROUTE ? History.goBack() : History.push(ROUTE)),
        false,
        History.location.pathname === ROUTE
    );
    button.register();
    History.listen((loc) => {
        button.active = loc.pathname === ROUTE;
    });
})();
