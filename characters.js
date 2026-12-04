/* ANIMEDEX — character database: search, sort, pagination */
(function () {
  'use strict';
  const A = window.Animedex;
  const $ = (id) => document.getElementById(id);
  const form = $('search-form'), input = $('search-input'), sortSelect = $('sort-select');
  const grid = $('results-grid'), statusBox = $('results-status'), info = $('results-info');
  const moreButton = $('load-more'), pagination = $('pagination');
  const LIMIT = 24;
  const SORTS = {
    popular: { order_by: 'favorites', sort: 'desc' },
    least: { order_by: 'favorites', sort: 'asc' },
    name: { order_by: 'name', sort: 'asc' }
  };
  const state = { q: '', sort: 'popular', page: 1, lastPage: 1, token: 0, shown: new Set() };

  function readUrl() {
    const p = new URLSearchParams(location.search);
    state.q = (p.get('q') || '').trim().slice(0, 60);
    state.sort = Object.prototype.hasOwnProperty.call(SORTS, p.get('sort')) ? p.get('sort') : 'popular';
    state.page = Math.max(1, parseInt(p.get('page'), 10) || 1);
    input.value = state.q;
    sortSelect.value = state.sort;
  }
  function writeUrl(push) {
    const p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.sort !== 'popular') p.set('sort', state.sort);
    if (state.page > 1) p.set('page', state.page);
    const url = location.pathname + (p.toString() ? '?' + p : '');
    try { history[push ? 'pushState' : 'replaceState'](null, '', url); } catch (e) { /* file:// */ }
  }

  function localResults() {
    const words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = A.LOCAL.filter((c) => words.every((w) => (c.name + ' ' + c.anime + ' ' + c.kanji).toLowerCase().includes(w)));
    if (state.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    if (state.sort === 'least') list.reverse();
    return list;
  }

  function renderPagination() {
    pagination.replaceChildren();
    if (state.lastPage <= 1) return;
    const button = (label, page, opts) => A.el('button', Object.assign({ type: 'button', onclick: () => goTo(page) }, opts), label);
    const pages = [...new Set([1, state.page - 1, state.page, state.page + 1, state.lastPage])]
      .filter((n) => n >= 1 && n <= state.lastPage).sort((a, b) => a - b);
    pagination.append(button('‹ Prev', state.page - 1, { disabled: state.page <= 1 }));
    pages.forEach((n, i) => {
      if (i && n - pages[i - 1] > 1) pagination.append(A.el('span', { class: 'muted' }, '…'));
      pagination.append(button(String(n), n, { 'aria-current': n === state.page ? 'page' : false }));
    });
    pagination.append(button('Next ›', state.page + 1, { disabled: state.page >= state.lastPage }));
  }

  async function load(append) {
    const token = ++state.token;
    const page = append ? state.page + 1 : state.page;
    moreButton.disabled = true;
    if (!append) {
      state.shown.clear();
      info.textContent = '';
      pagination.replaceChildren();
      moreButton.hidden = true;
      A.skeletons(grid, 8);
    }
    A.status(statusBox, 'loading', 'טוען דמויות…');
    try {
      const { json, stale } = await A.api('/characters', Object.assign({ q: state.q, page, limit: LIMIT }, SORTS[state.sort]));
      if (token !== state.token) return; // a newer search replaced this one
      const list = json.data.map(A.normalize).filter((c) => !state.shown.has(c.id) && state.shown.add(c.id));
      const pag = json.pagination || {};
      state.page = page;
      state.lastPage = pag.last_visible_page || (pag.has_next_page ? page + 1 : page);
      A.renderCards(grid, list, append);
      writeUrl(false);
      if (!state.shown.size) {
        A.status(statusBox, 'info', 'לא נמצאו תוצאות', state.q ? 'לא נמצאה דמות בשם "' + state.q + '". נסו שם אחר באנגלית.' : 'אין דמויות להצגה בעמוד זה.');
      } else {
        A.status(statusBox, stale ? 'info' : null, 'מוצג מידע שמור', 'שרת הנתונים אינו זמין כרגע.', () => load(false));
      }
      const total = pag.items && pag.items.total;
      info.textContent = state.shown.size ? 'מוצגות ' + state.shown.size + ' דמויות' + (total ? ' מתוך ' + A.formatNumber(total) : '') + ' · עמוד ' + state.page : '';
      moreButton.hidden = !pag.has_next_page;
      renderPagination();
    } catch (e) {
      if (token !== state.token) return;
      if (append) {
        A.status(statusBox, 'error', 'טעינת הדמויות הנוספות נכשלה', e.message, () => load(true));
      } else {
        const list = localResults();
        state.lastPage = 1;
        A.renderCards(grid, list);
        info.textContent = list.length ? 'תוצאות מהמאגר המקומי: ' + list.length : '';
        A.status(statusBox, 'error', list.length ? 'ה-API אינו זמין, מוצג מאגר מקומי' : 'ה-API אינו זמין ואין התאמה במאגר המקומי', e.message, () => load(false));
      }
    } finally {
      if (token === state.token) moreButton.disabled = false;
    }
  }

  function goTo(page) {
    state.page = page;
    writeUrl(true);
    load(false);
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  let debounce;
  let lastQuery = '';
  function search() {
    clearTimeout(debounce);
    const q = input.value.trim();
    if (q === state.q && sortSelect.value === state.sort && q === lastQuery && state.shown.size) return;
    state.q = lastQuery = q;
    state.sort = sortSelect.value;
    state.page = 1;
    writeUrl(false);
    load(false);
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); search(); });
  sortSelect.addEventListener('change', search);
  input.addEventListener('input', () => {
    clearTimeout(debounce);
    const q = input.value.trim();
    if (q.length === 1 || q === state.q) return;
    debounce = setTimeout(search, 700);
  });
  moreButton.addEventListener('click', () => load(true));
  window.addEventListener('popstate', () => { readUrl(); lastQuery = state.q; load(false); });

  readUrl();
  lastQuery = state.q;
  load(false);
})();
