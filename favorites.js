/* ANIMEDEX — favorites page */
(function () {
  'use strict';
  const A = window.Animedex;
  const grid = document.getElementById('favorites-grid');
  const statusBox = document.getElementById('favorites-status');
  const info = document.getElementById('favorites-info');
  const clearButton = document.getElementById('clear-favorites');

  function render() {
    const list = A.favorites.all();
    A.renderCards(grid, list);
    clearButton.hidden = !list.length;
    info.textContent = list.length ? 'שמורות: ' + list.length : '';
    if (list.length) { statusBox.replaceChildren(); return; }
    A.status(statusBox, 'info', 'אין עדיין מועדפים', 'הוסיפו דמויות בלחיצה על כפתור המועדפים.');
    statusBox.firstElementChild.append(A.el('div', { class: 'actions' }, A.el('a', { class: 'btn btn-primary', href: './characters.html' }, 'לגלות דמויות')));
  }
  clearButton.addEventListener('click', () => { if (window.confirm('להסיר את כל המועדפים?')) A.favorites.clear(); });
  document.addEventListener('favorites:change', render);
  render();
})();
