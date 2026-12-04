/* ANIMEDEX — home page */
(function () {
  'use strict';
  const A = window.Animedex;
  const popularGrid = document.getElementById('popular-grid');
  const popularStatus = document.getElementById('popular-status');
  const featuredGrid = document.getElementById('featured-grid');
  const featuredStatus = document.getElementById('featured-status');
  const FEATURED_IDS = [40, 45627, 417];
  const localById = (id) => A.LOCAL.find((c) => c.id === id);

  // Fills in the anime title (and missing details) one card at a time.
  async function enrich(grid, list) {
    for (const c of list) {
      if (c.anime) continue;
      try {
        const { json } = await A.api('/characters/' + c.id + '/full');
        c.anime = A.animeTitle(json.data);
        const label = grid.querySelector('[data-card-id="' + c.id + '"] .card-anime');
        if (label && c.anime) label.textContent = c.anime;
        if (c.anime) A.favorites.update(c.id, { anime: c.anime });
      } catch (e) {
        if (e.status !== 404) return; // stop instead of hammering an unavailable API
      }
    }
  }

  async function loadPopular() {
    A.status(popularStatus, 'loading', 'טוען דמויות…');
    A.skeletons(popularGrid, 8);
    try {
      const { json, stale } = await A.api('/top/characters', { page: 1, limit: 8 });
      const list = json.data.slice(0, 8).map(A.normalize);
      if (!list.length) throw new Error('לא התקבלו דמויות.');
      A.renderCards(popularGrid, list);
      A.status(popularStatus, stale ? 'info' : null, 'מוצג מידע שמור', 'שרת הנתונים אינו זמין כרגע.', loadPopular);
      return list;
    } catch (e) {
      A.renderCards(popularGrid, A.LOCAL.slice(0, 8));
      A.status(popularStatus, 'error', 'מוצג מאגר מקומי', e.message, loadPopular);
      return [];
    }
  }

  async function loadFeatured() {
    featuredStatus.replaceChildren();
    // Local entries appear immediately and are replaced by live data when it arrives.
    A.renderCards(featuredGrid, FEATURED_IDS.map(localById));
    const results = await Promise.allSettled(FEATURED_IDS.map((id) => A.api('/characters/' + id + '/full')));
    const list = results.map((r, i) => (r.status === 'fulfilled' ? A.normalize(r.value.json.data) : localById(FEATURED_IDS[i])));
    A.renderCards(featuredGrid, list);
    if (results.some((r) => r.status === 'rejected')) {
      A.status(featuredStatus, 'error', 'חלק מהמידע אינו זמין', 'מוצגים פרטים מקומיים.', loadFeatured);
    }
  }

  (async function init() {
    const featured = loadFeatured();
    const list = await loadPopular();
    await featured;
    enrich(popularGrid, list);
  })();
})();
