/* ANIMEDEX — shared logic: settings, API, cache, favorites, UI helpers */
(function () {
  'use strict';

  /* ===================== SETTINGS — safe to edit ===================== */
  const CONFIG = {
    // Jikan v4 compatible API. The public https://api.jikan.moe/v4 was
    // discontinued on 2026-10-01. Tenrai serves the same data structure.
    // If you self-host Jikan, put its https address here (no trailing slash).
    API_BASE: 'https://api.tenrai.org/v1',

    // Paste a Discord link you verified yourself, e.g. an invite https://discord.gg/xxxx
    // While empty, the contact button copies the User ID.
    DISCORD_URL: '',
    DISCORD_USER_ID: '1573739254134218925',

    // Paste your portfolio link here (https://...). While empty, a placeholder is shown.
    PORTFOLIO_URL: ''
  };
  /* =================================================================== */

  const TIMEOUT_MS = 12000;
  const MAX_RETRIES = 2;
  const MIN_GAP_MS = 400;        // keeps us under 3 requests per second
  const PER_MINUTE = 55;         // keeps us under 60 requests per minute
  const CACHE_PREFIX = 'animedex:cache:';
  const CACHE_TTL = 24 * 60 * 60 * 1000;
  const CACHE_MAX = 120;
  const FAV_KEY = 'animedex:favorites';
  const LOG_KEY = 'animedex:requests';

  /* ---------- safe storage ---------- */
  const memory = {};
  const store = {
    get(key) {
      try { const raw = localStorage.getItem(key); if (raw !== null) return JSON.parse(raw); } catch (e) { /* unavailable or corrupt */ }
      return key in memory ? memory[key] : null;
    },
    set(key, value) {
      memory[key] = value;
      try { localStorage.setItem(key, JSON.stringify(value)); return true; }
      catch (e) {
        pruneCache(0);
        try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (err) { return false; }
      }
    }
  };

  function cacheKeys() {
    try { return Object.keys(localStorage).filter((k) => k.startsWith(CACHE_PREFIX)); } catch (e) { return []; }
  }
  function pruneCache(keep) {
    const entries = cacheKeys().map((k) => {
      let time = 0;
      try { time = JSON.parse(localStorage.getItem(k)).time || 0; } catch (e) { /* drop first */ }
      return { k, time };
    }).sort((a, b) => b.time - a.time);
    entries.slice(keep).forEach((e) => { try { localStorage.removeItem(e.k); } catch (err) { /* ignore */ } });
  }

  /* ---------- API ---------- */
  class ApiError extends Error {
    constructor(message, status, retryable) { super(message); this.status = status; this.retryable = retryable; }
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const inflight = new Map();
  let gate = Promise.resolve();
  let lastStart = 0;

  // Serialises request start times and respects both rate limits (also across page loads).
  function waitTurn() {
    gate = gate.then(async () => {
      let log = (store.get(LOG_KEY) || []).filter((t) => Date.now() - t < 60000);
      if (log.length >= PER_MINUTE) {
        await sleep(60000 - (Date.now() - log[0]) + 50);
        log = log.filter((t) => Date.now() - t < 60000);
      }
      const gap = MIN_GAP_MS - (Date.now() - lastStart);
      if (gap > 0) await sleep(gap);
      lastStart = Date.now();
      log.push(lastStart);
      store.set(LOG_KEY, log);
    });
    return gate;
  }

  async function fetchOnce(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
      if (res.status === 429) {
        const err = new ApiError('יותר מדי בקשות לשרת הנתונים. נסו שוב בעוד רגע.', 429, true);
        err.retryAfter = Number(res.headers.get('Retry-After')) || 0;
        throw err;
      }
      if (res.status === 404) throw new ApiError('הפריט המבוקש לא נמצא.', 404, false);
      if (!res.ok) throw new ApiError('שרת הנתונים החזיר שגיאה (' + res.status + ').', res.status, res.status >= 500);
      const json = await res.json();
      if (!json || typeof json !== 'object' || !('data' in json)) throw new ApiError('התקבלה תשובה לא תקינה מהשרת.', 0, false);
      return json;
    } catch (e) {
      if (e instanceof ApiError) throw e;
      if (e.name === 'AbortError') throw new ApiError('השרת לא הגיב בזמן.', 0, true);
      if (e instanceof SyntaxError) throw new ApiError('התקבלה תשובה לא תקינה מהשרת.', 0, false);
      throw new ApiError('לא ניתן להתחבר לשרת הנתונים. בדקו את החיבור לאינטרנט.', 0, true);
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchWithRetry(url) {
    for (let attempt = 0; ; attempt++) {
      await waitTurn();
      try { return await fetchOnce(url); }
      catch (e) {
        if (!e.retryable || attempt >= MAX_RETRIES) throw e;
        const backoff = e.status === 429 ? Math.max((e.retryAfter || 0) * 1000, 2000 * (attempt + 1)) : 800 * (attempt + 1);
        await sleep(Math.min(backoff, 15000));
      }
    }
  }

  /**
   * GET from the API. Returns { json, stale }.
   * Fresh cache is used without a request; expired cache is used if the API fails.
   */
  function api(path, params) {
    const query = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => { if (v !== '' && v !== undefined && v !== null) query.set(k, v); });
    const url = CONFIG.API_BASE.replace(/\/+$/, '') + path + (query.toString() ? '?' + query : '');
    const key = CACHE_PREFIX + url;
    const cached = store.get(key);
    if (cached && Date.now() - cached.time < CACHE_TTL) return Promise.resolve({ json: cached.json, stale: false });
    if (inflight.has(url)) return inflight.get(url);

    const request = fetchWithRetry(url)
      .then((json) => {
        const slim = { data: json.data, pagination: json.pagination };
        store.set(key, { time: Date.now(), json: slim });
        if (cacheKeys().length > CACHE_MAX) pruneCache(CACHE_MAX - 20);
        return { json: slim, stale: false };
      })
      .catch((e) => {
        if (cached && e.status !== 404) return { json: cached.json, stale: true };
        throw e;
      })
      .finally(() => inflight.delete(url));
    inflight.set(url, request);
    return request;
  }

  /* ---------- local fallback data (shown when the API is unavailable) ---------- */
  const LOCAL = [
    [40, 'Monkey D. Luffy', 'モンキー・D・ルフィ', 'One Piece', 'קפטן כובעי הקש, שחולם להיות מלך הפיראטים.'],
    [17, 'Naruto Uzumaki', 'うずまきナルト', 'Naruto', 'נינג׳ה מכפר העלה ששואף להיות הוקאגה.'],
    [45627, 'Levi', 'リヴァイ', 'Attack on Titan', 'קפטן בחיל הסיור, מהלוחמים החזקים באנושות.'],
    [71, 'L Lawliet', 'エル', 'Death Note', 'בלש גאון שרודף אחרי קירה.'],
    [417, 'Lelouch Lamperouge', 'ルルーシュ・ランペルージ', 'Code Geass', 'נסיך גולה שמקבל את כוח הגיאס ומוביל מרד.'],
    [62, 'Zoro Roronoa', 'ロロノア・ゾロ', 'One Piece', 'סייף בסגנון שלוש החרבות מצוות כובעי הקש.'],
    [27, 'Killua Zoldyck', 'キルア=ゾルディック', 'Hunter x Hunter', 'נער ממשפחת מתנקשים שבוחר בדרך משלו.'],
    [11, 'Edward Elric', 'エドワード・エルリック', 'Fullmetal Alchemist', 'אלכימאי צעיר המחפש את אבן החכמים.'],
    [85, 'Kakashi Hatake', 'はたけカカシ', 'Naruto', 'הג׳ונין שמדריך את צוות 7.'],
    [13, 'Sasuke Uchiha', 'うちはサスケ', 'Naruto', 'שריד לשבט אוצ׳יהא ויריבו של נארוטו.'],
    [1, 'Spike Spiegel', 'スパイク・スピーゲル', 'Cowboy Bebop', 'צייד ראשים בחללית ביבופ.'],
    [672, 'Gintoki Sakata', '坂田銀時', 'Gintama', 'סמוראי שמנהל עסק של עבודות מזדמנות.']
  ].map(([id, name, kanji, anime, about]) => ({ id, name, kanji, anime, about, image: '', favorites: null, local: true }));

  /* ---------- data helpers ---------- */
  const PLACEHOLDER = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400"><rect width="300" height="400" fill="#20202a"/>' +
    '<circle cx="150" cy="165" r="78" fill="#c93a47" opacity=".8"/>' +
    '<text x="150" y="190" font-size="72" text-anchor="middle" fill="#fff" font-family="serif">像</text>' +
    '<text x="150" y="305" font-size="18" letter-spacing="3" text-anchor="middle" fill="#a5a3ad" font-family="sans-serif">NO IMAGE</text></svg>');

  function safeUrl(url) {
    return typeof url === 'string' && /^https:\/\//i.test(url) ? url : '';
  }
  function imageOf(item) {
    const images = (item && item.images) || {};
    const url = safeUrl((images.webp && (images.webp.large_image_url || images.webp.image_url))) ||
      safeUrl(images.jpg && (images.jpg.large_image_url || images.jpg.image_url));
    return /questionmark|apple-touch-icon/.test(url) ? '' : url;
  }
  function animeTitle(raw) {
    const list = raw.anime || [];
    const main = list.find((a) => a.role === 'Main') || list[0];
    return main && main.anime ? main.anime.title : '';
  }
  function normalize(raw) {
    const known = LOCAL.find((c) => c.id === raw.mal_id);
    return {
      id: raw.mal_id,
      name: raw.name || 'Unknown',
      kanji: raw.name_kanji || '',
      image: imageOf(raw),
      favorites: typeof raw.favorites === 'number' ? raw.favorites : null,
      anime: animeTitle(raw) || (known ? known.anime : '') || cachedAnime(raw.mal_id)
    };
  }
  function fullUrlKey(id) { return CACHE_PREFIX + CONFIG.API_BASE.replace(/\/+$/, '') + '/characters/' + id + '/full'; }
  function cachedAnime(id) {
    const hit = store.get(fullUrlKey(id));
    return hit && hit.json && hit.json.data ? animeTitle(hit.json.data) : '';
  }

  /* ---------- favorites ---------- */
  const favorites = {
    all() {
      const list = store.get(FAV_KEY);
      return Array.isArray(list) ? list.filter((c) => c && Number.isInteger(c.id) && typeof c.name === 'string') : [];
    },
    has(id) { return this.all().some((c) => c.id === id); },
    toggle(character) {
      const list = this.all();
      const index = list.findIndex((c) => c.id === character.id);
      if (index >= 0) list.splice(index, 1);
      else {
        const { id, name, kanji, image, favorites: count, anime } = character;
        list.unshift({ id, name, kanji, image, favorites: count, anime });
      }
      const saved = store.set(FAV_KEY, list);
      const added = index < 0;
      toast(!saved ? 'הדפדפן חוסם שמירה. המועדפים יישמרו רק עד סגירת הדף.' : added ? 'נוסף למועדפים' : 'הוסר מהמועדפים');
      syncFavoriteUi();
      document.dispatchEvent(new CustomEvent('favorites:change'));
      return added;
    },
    update(id, patch) {
      const list = this.all();
      const item = list.find((c) => c.id === id);
      if (item) { Object.assign(item, patch); store.set(FAV_KEY, list); }
    },
    clear() { store.set(FAV_KEY, []); syncFavoriteUi(); document.dispatchEvent(new CustomEvent('favorites:change')); }
  };

  function syncFavoriteUi() {
    const list = favorites.all();
    document.querySelectorAll('[data-fav-count]').forEach((n) => { n.textContent = list.length; n.hidden = !list.length; });
    document.querySelectorAll('[data-fav-id]').forEach((btn) => {
      const active = list.some((c) => c.id === Number(btn.dataset.favId));
      btn.setAttribute('aria-pressed', String(active));
      btn.textContent = active ? '♥ שמור' : '♡ מועדפים';
      btn.setAttribute('aria-label', (active ? 'הסרה מהמועדפים: ' : 'הוספה למועדפים: ') + btn.dataset.favName);
    });
  }

  /* ---------- DOM helpers ---------- */
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === false || v === null || v === undefined) return;
      if (k === 'class') node.className = v;
      else if (k === 'onclick') node.addEventListener('click', v);
      else node.setAttribute(k, v === true ? '' : v);
    });
    children.flat().forEach((c) => { if (c !== null && c !== undefined && c !== false) node.append(c); });
    return node;
  }
  function img(src, alt, className) {
    const node = el('img', { alt, class: className, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
    node.addEventListener('error', () => { node.src = PLACEHOLDER; }, { once: true });
    node.src = src || PLACEHOLDER;
    return node;
  }
  const formatNumber = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : '—');
  const characterHref = (id) => './character.html?' + new URLSearchParams({ id });

  function favButton(c, extra) {
    return el('button', { type: 'button', class: 'btn btn-ghost fav-btn ' + (extra || ''), 'data-fav-id': c.id, 'data-fav-name': c.name, onclick: () => favorites.toggle(c) });
  }
  function card(c) {
    return el('article', { class: 'card', 'data-card-id': c.id },
      el('a', { class: 'card-media', href: characterHref(c.id), tabindex: '-1', 'aria-hidden': 'true' }, img(c.image, c.name)),
      el('div', { class: 'card-body', dir: 'ltr' },
        el('h3', {}, el('a', { href: characterHref(c.id) }, c.name)),
        el('p', { class: 'card-anime' }, c.anime || c.kanji || ''),
        el('p', { class: 'card-fav' }, '★ ' + formatNumber(c.favorites) + ' favorites'),
        el('div', { class: 'card-actions', dir: 'rtl' },
          favButton(c, 'btn-sm'),
          el('a', { class: 'btn btn-primary btn-sm', href: characterHref(c.id) }, 'לעמוד הדמות'))));
  }
  function renderCards(container, list, append) {
    if (!append) container.replaceChildren();
    container.append(...list.map(card));
    syncFavoriteUi();
  }
  function skeletons(container, count) {
    container.replaceChildren(...Array.from({ length: count }, () => el('div', { class: 'skeleton', 'aria-hidden': 'true' })));
  }

  // type: 'loading' | 'error' | 'info'
  function status(container, type, title, text, retry) {
    if (!type) { container.replaceChildren(); return; }
    container.replaceChildren(el('div', { class: 'status' + (type === 'error' ? ' is-error' : ''), role: type === 'error' ? 'alert' : 'status' },
      type === 'loading' && el('div', { class: 'spinner', 'aria-hidden': 'true' }),
      el('h3', {}, title),
      text && el('p', { class: 'muted' }, text),
      retry && el('div', { class: 'actions' }, el('button', { type: 'button', class: 'btn btn-primary', onclick: retry }, 'ניסיון חוזר'))));
  }

  let toastTimer;
  function toast(message) {
    const node = document.getElementById('toast');
    if (!node) return;
    node.textContent = message;
    node.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('show'), 2800);
  }

  /* ---------- header: theme + mobile menu ---------- */
  function initTheme() {
    const button = document.getElementById('theme-toggle');
    const apply = (theme) => {
      document.documentElement.dataset.theme = theme;
      button.firstElementChild.textContent = theme === 'dark' ? '☀' : '☾';
      button.setAttribute('aria-label', theme === 'dark' ? 'מעבר למצב בהיר' : 'מעבר למצב כהה');
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.content = theme === 'dark' ? '#0b0b0f' : '#f7f4ee';
    };
    apply(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
    button.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      apply(next);
      try { localStorage.setItem('animedex:theme', next); } catch (e) { /* preference not saved */ }
    });
  }
  function initMenu() {
    const button = document.getElementById('menu-toggle');
    const menu = document.getElementById('nav-links');
    const set = (open) => {
      menu.classList.toggle('open', open);
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', open ? 'סגירת תפריט' : 'פתיחת תפריט');
    };
    button.addEventListener('click', () => set(button.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.classList.contains('open')) { set(false); button.focus(); } });
    document.addEventListener('click', (e) => { if (!e.target.closest('.site-header')) set(false); });
  }

  initTheme();
  initMenu();
  syncFavoriteUi();
  window.addEventListener('storage', (e) => { if (e.key === FAV_KEY) { syncFavoriteUi(); document.dispatchEvent(new CustomEvent('favorites:change')); } });

  window.Animedex = { CONFIG, LOCAL, PLACEHOLDER, api, normalize, imageOf, animeTitle, safeUrl, favorites, syncFavoriteUi, el, img, card, favButton, renderCards, skeletons, status, toast, formatNumber, characterHref };
})();
