// Saturn Lyrics — страница текста. React здесь только монтирует корень,
// дальше всё вручную: строки создаются один раз на трек, а за песней следит таймер
// до начала следующей строки (никакого опроса каждый кадр). Подсветка — смена класса
// у двух строк, переходы — transform/opacity, прокрутка — плавная прокрутка браузера
// (идёт в потоке композитора). Пока страница закрыта, здесь не работает ничего.

const SL_React = Spicetify.React;

// isPlaying падает, пока плеер не готов
function slPlaying() {
    try {
        return !!Spicetify.Player.isPlaying();
    } catch {
        return false;
    }
}

function render() {
    return SL_React.createElement(SaturnLyricsPage, null);
}

function SaturnLyricsPage() {
    const ref = SL_React.useRef(null);
    SL_React.useEffect(() => {
        const view = new SaturnLyricsView(ref.current);
        return () => view.destroy();
    }, []);
    return SL_React.createElement("div", { ref, className: "sl-root" });
}

class SaturnLyricsView {
    constructor(root) {
        this.root = root;
        this.lines = []; // [{t, end, text, gap, el}]
        this.offsets = [];
        this.active = -1;
        this.timer = 0;
        this.userScrollUntil = 0;
        this.uri = null;
        this.lastP = 0;
        this.lastAt = 0;
        this.LEAD = 120; // строка загорается чуть раньше голоса — так ощущается синхронно

        root.innerHTML = `
            <header class="sl-head">
                <img class="sl-cover" alt="" draggable="false">
                <div class="sl-meta">
                    <div class="sl-title"></div>
                    <div class="sl-artist"></div>
                </div>
                <span class="sl-chip"></span>
            </header>
            <div class="sl-scroll"><div class="sl-lines"></div></div>`;
        this.$ = (s) => root.querySelector(s);
        this.scroller = this.$(".sl-scroll");
        this.list = this.$(".sl-lines");

        this.onSong = () => this.load();
        this.onPlayPause = () => {
            root.classList.toggle("sl-paused", !slPlaying());
            this.sync();
        };
        // перемотка ползунком: позиция прыгнула не так, как шло время — пересчитать сразу
        this.onProgress = (e) => {
            const p = e?.data ?? Spicetify.Player.getProgress();
            const now = performance.now();
            const expected = this.lastP + (!slPlaying() ? 0 : now - this.lastAt);
            this.lastP = p;
            this.lastAt = now;
            if (Math.abs(p - expected) > 700) this.sync();
        };
        this.onUserScroll = () => {
            this.userScrollUntil = performance.now() + 3500;
            clearTimeout(this.backTimer);
            this.backTimer = setTimeout(() => this.follow(true), 3600);
        };
        this.onClick = (e) => {
            const el = e.target.closest(".sl-line[data-i]");
            if (!el) return;
            const l = this.lines[+el.dataset.i];
            if (!l || l.t == null) return;
            Spicetify.Player.seek(l.t);
            this.userScrollUntil = 0;
            setTimeout(() => this.sync(), 60);
        };

        Spicetify.Player.addEventListener("songchange", this.onSong);
        Spicetify.Player.addEventListener("onplaypause", this.onPlayPause);
        Spicetify.Player.addEventListener("onprogress", this.onProgress);
        this.scroller.addEventListener("wheel", this.onUserScroll, { passive: true });
        this.scroller.addEventListener("touchstart", this.onUserScroll, { passive: true });
        this.list.addEventListener("click", this.onClick);

        // высота страницы = видимая часть главной панели (своя прокрутка, без прыжков всей страницы)
        const host = root.closest(".main-view-container__scroll-node") || root.parentElement;
        this.ro = new ResizeObserver(() => {
            root.style.height = `${host.clientHeight}px`;
            this.measure();
            this.follow(true, true);
        });
        this.ro.observe(host);
        this.ro.observe(this.list);

        root.classList.toggle("sl-paused", !slPlaying());
        this.load();
    }

    destroy() {
        clearTimeout(this.timer);
        clearTimeout(this.backTimer);
        clearTimeout(this.retry);
        this.ro.disconnect();
        Spicetify.Player.removeEventListener("songchange", this.onSong);
        Spicetify.Player.removeEventListener("onplaypause", this.onPlayPause);
        Spicetify.Player.removeEventListener("onprogress", this.onProgress);
        this.dead = true;
    }

    async load() {
        const api = window.SaturnLyrics;
        const info = api?.current();
        if (!info) {
            // Spotify открылся сразу на этой странице — плеер и данные ещё не готовы
            clearTimeout(this.retry);
            if (!this.dead) this.retry = setTimeout(() => this.load(), 400);
            return;
        }
        if (info.uri === this.uri) return;
        this.uri = info.uri;
        clearTimeout(this.timer);

        const cover = this.$(".sl-cover");
        if (info.cover) {
            cover.src = info.cover.replace(/^spotify:image:/, "https://i.scdn.co/image/");
            cover.hidden = false;
        } else cover.hidden = true;
        this.$(".sl-title").textContent = info.title;
        this.$(".sl-artist").textContent = info.artist;
        this.$(".sl-chip").textContent = "";

        this.root.classList.add("sl-swap");
        const res = await api.get(info);
        if (this.dead || this.uri !== info.uri) return;
        this.build(res);
        // кадр на применение новых строк, затем плавное появление
        requestAnimationFrame(() => this.root.classList.remove("sl-swap"));
    }

    build(res) {
        this.$(".sl-chip").textContent = res.source || "";
        this.root.classList.toggle("sl-synced", !!res.synced);
        this.active = -1;
        this.list.textContent = "";
        this.scroller.scrollTop = 0;
        const frag = document.createDocumentFragment();
        const mk = (cls, text, i) => {
            const el = document.createElement("p");
            el.className = cls;
            if (i != null) el.dataset.i = i;
            if (text) el.textContent = text;
            frag.appendChild(el);
            return el;
        };

        if (res.synced) {
            this.lines = res.synced.map((l, i) => {
                const el = mk(l.gap ? "sl-line sl-gap" : "sl-line", l.text, i);
                if (l.gap) el.innerHTML = "<i></i><i></i><i></i>";
                return { ...l, el };
            });
        } else if (res.plain) {
            this.lines = res.plain.map((text) => ({ text, el: mk(text.trim() ? "sl-line sl-plain" : "sl-line sl-plain sl-empty", text) }));
        } else {
            this.lines = [];
            mk("sl-note", res.instrumental ? "Инструментал" : "Текста нет");
        }
        this.list.appendChild(frag);
        this.measure();
        this.sync();
    }

    measure() {
        this.offsets = this.lines.map((l) => l.el.offsetTop + l.el.offsetHeight / 2);
    }

    // какая строка сейчас и когда следующая; таймер ставится ровно на её начало
    sync() {
        clearTimeout(this.timer);
        if (this.dead || !this.root.classList.contains("sl-synced") || !this.lines.length) return;
        const p = Spicetify.Player.getProgress() + this.LEAD;
        this.lastP = p - this.LEAD;
        this.lastAt = performance.now();

        let lo = 0;
        let hi = this.lines.length - 1;
        let idx = -1;
        while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (this.lines[mid].t <= p) {
                idx = mid;
                lo = mid + 1;
            } else hi = mid - 1;
        }
        this.setActive(idx);

        // на паузе onprogress молчит — перемотку ползунком ловим редкой проверкой
        if (!slPlaying()) {
            this.timer = setTimeout(() => this.sync(), 400);
            return;
        }
        const next = this.lines[idx + 1];
        if (!next) return;
        const rate = Spicetify.Platform?.PlaybackAPI?._playbackSpeed || 1;
        // не дольше секунды за раз — заодно ловим перемотки, о которых не сообщили
        this.timer = setTimeout(() => this.sync(), Math.min(1000, Math.max(16, (next.t - p) / rate)));
    }

    setActive(idx) {
        if (idx === this.active) return;
        const prev = this.active;
        this.active = idx;
        // переключаем классы только у тех строк, у которых они реально меняются
        const lo = Math.min(prev, idx);
        const hi = Math.max(prev, idx);
        for (let i = Math.max(0, lo); i <= hi && i < this.lines.length; i++) {
            const c = this.lines[i].el.classList;
            c.toggle("is-past", i < idx);
            c.toggle("is-active", i === idx);
        }
        if (idx >= 0) {
            const l = this.lines[idx];
            // точки проигрыша заполняются за его длину — одна CSS-анимация на transform
            if (l.gap) l.el.style.setProperty("--gap-ms", `${Math.max(500, l.end - l.t)}ms`);
        }
        this.follow();
    }

    follow(force = false, instant = false) {
        if (this.active < 0 && !force) return;
        if (!force && performance.now() < this.userScrollUntil) return;
        const y = this.offsets[Math.max(0, this.active)] ?? 0;
        const top = Math.max(0, y - this.scroller.clientHeight * 0.4);
        if (Math.abs(this.scroller.scrollTop - top) < 2) return;
        this.scroller.scrollTo({ top, behavior: instant ? "instant" : "smooth" });
    }
}
