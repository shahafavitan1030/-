/* ANIMEDEX — single character page */
(function () {
  'use strict';
  const A = window.Animedex;
  const { el } = A;
  const view = document.getElementById('character-view');
  const statusBox = document.getElementById('character-status');
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const rawId = new URLSearchParams(location.search).get('id') || '';
  const id = /^\d{1,9}$/.test(rawId) ? Number(rawId) : 0;
  let run = 0;

  document.getElementById('lightbox-close').addEventListener('click', () => lightbox.close());
  lightbox.addEventListener('click', (e) => { if (e.target === lightbox) lightbox.close(); });

  function openImage(src, alt) {
    if (typeof lightbox.showModal !== 'function') { window.open(src, '_blank', 'noopener'); return; }
    lightboxImg.src = src;
    lightboxImg.alt = alt;
    lightbox.showModal();
  }
  const external = (url, text, cls) => el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: cls }, text);
  const block = (kanji, title, content) => el('section', { class: 'block' },
    el('div', { class: 'section-title' }, el('span', { class: 'kanji', lang: 'ja', 'aria-hidden': 'true' }, kanji), el('div', {}, el('h2', {}, title))),
    content);

  function mediaList(entries, key, emptyText) {
    const seen = new Set();
    const items = (entries || []).filter((e) => e[key] && !seen.has(e[key].mal_id) && seen.add(e[key].mal_id));
    if (!items.length) return el('p', { class: 'muted' }, emptyText);
    const list = el('ul', { class: 'media-grid', dir: 'ltr' });
    const add = (from) => items.slice(from, from + 12).forEach((e) => {
      const m = e[key];
      const body = [A.img(A.imageOf(m), m.title), el('span', {}, m.title, el('small', {}, e.role || ''))];
      const url = A.safeUrl(m.url);
      list.append(el('li', {}, url ? external(url, body) : el('div', { class: 'panel' }, body)));
    });
    add(0);
    let count = 12;
    const more = items.length > count && el('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { add(count); count += 12; if (count >= items.length) more.remove(); } }, 'הצגת עוד');
    return el('div', {}, list, more && el('div', { class: 'center' }, more));
  }

  function render(c, raw) {
    document.title = c.name + ' | ANIMEDEX';
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.href = canonical.href.split('?')[0] + '?id=' + c.id;
    const nicknames = (raw && raw.nicknames) || [];
    const about = raw ? raw.about : c.about;
    const url = (raw && A.safeUrl(raw.url)) || 'https://myanimelist.net/character/' + c.id;
    const portrait = A.img(c.image, c.name, 'portrait');
    portrait.loading = 'eager';
    view.replaceChildren(
      el('div', { class: 'profile' },
        el('div', {}, portrait),
        el('div', { class: 'profile-info', dir: 'ltr' },
          el('h1', {}, c.name),
          c.kanji && el('p', { class: 'name-ja', lang: 'ja' }, c.kanji),
          nicknames.length > 0 && el('ul', { class: 'chips', 'aria-label': 'Nicknames' }, nicknames.map((n) => el('li', {}, n))),
          el('p', { class: 'card-fav' }, '★ ' + A.formatNumber(c.favorites) + ' favorites'),
          el('div', { class: 'actions' }, A.favButton(c), external(url, el('bdi', { dir: 'rtl' }, 'מידע נוסף ב-MyAnimeList ↗'), 'btn btn-primary')),
          el('h2', { class: 'block' }, 'About'),
          el('p', { class: 'about-text', dir: 'auto' }, about || 'No biography available.'))));
    A.syncFavoriteUi();
  }

  async function loadGallery(c, token) {
    const box = el('div', {});
    view.append(block('画像', 'גלריית תמונות', box));
    A.status(box, 'loading', 'טוען תמונות…');
    try {
      const { json } = await A.api('/characters/' + c.id + '/pictures');
      if (token !== run) return;
      const urls = [...new Set(json.data.map((p) => A.imageOf({ images: p.images || p })).filter(Boolean))];
      if (!urls.length) { box.replaceChildren(A.img('', 'אין תמונה', 'portrait')); box.firstChild.style.maxWidth = '200px'; return; }
      box.replaceChildren(el('div', { class: 'gallery' }, urls.map((src, i) => {
        const alt = c.name + ' ' + (i + 1);
        const picture = A.img(src, alt);
        return el('button', { type: 'button', 'aria-label': 'הגדלת תמונה: ' + alt, onclick: () => openImage(picture.src, alt) }, picture);
      })));
    } catch (e) {
      if (token === run) A.status(box, 'error', 'לא ניתן לטעון את הגלריה', e.message, () => { box.parentElement.remove(); loadGallery(c, run); });
    }
  }

  async function load() {
    const token = ++run;
    if (!id) {
      A.status(statusBox, 'info', 'לא נבחרה דמות', 'בחרו דמות מתוך מאגר הדמויות.');
      return;
    }
    view.replaceChildren();
    A.status(statusBox, 'loading', 'טוען את פרטי הדמות…');
    try {
      const { json, stale } = await A.api('/characters/' + id + '/full');
      if (token !== run) return;
      const raw = json.data;
      const c = A.normalize(raw);
      A.status(statusBox, stale ? 'info' : null, 'מוצג מידע שמור', 'שרת הנתונים אינו זמין כרגע.', load);
      render(c, raw);
      A.favorites.update(c.id, { name: c.name, kanji: c.kanji, image: c.image, favorites: c.favorites, anime: c.anime });
      view.append(
        block('映像', 'אנימות', mediaList(raw.anime, 'anime', 'לא נמצאו אנימות.')),
        block('漫画', 'מנגה קשורה', mediaList(raw.manga, 'manga', 'לא נמצאה מנגה קשורה.')));
      loadGallery(c, token);
    } catch (e) {
      if (token !== run) return;
      const saved = A.LOCAL.find((x) => x.id === id);
      const fav = A.favorites.all().find((x) => x.id === id);
      const fallback = saved || fav ? Object.assign({}, saved, fav) : null;
      if (fallback) {
        render(fallback, null);
        if (fallback.anime) view.append(block('映像', 'אנימה', el('p', { dir: 'ltr' }, fallback.anime)));
      }
      A.status(statusBox, 'error', fallback ? 'מוצג מידע מקומי חלקי' : e.status === 404 ? 'הדמות לא נמצאה' : 'לא ניתן לטעון את הדמות', e.message, load);
    }
  }
  load();
})();
