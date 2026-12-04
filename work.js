/* ANIMEDEX — Work With Me page */
(function () {
  'use strict';
  const A = window.Animedex;
  const button = document.getElementById('discord-btn');
  const idNode = document.getElementById('discord-id');
  const help = document.getElementById('discord-help');
  const { DISCORD_URL, DISCORD_USER_ID, PORTFOLIO_URL } = A.CONFIG;
  const discordUrl = /^https:\/\/(www\.)?(discord\.gg|discord\.com)\//i.test(DISCORD_URL) ? DISCORD_URL : '';

  idNode.textContent = DISCORD_USER_ID;
  if (discordUrl) help.textContent = 'לחיצה על הכפתור פותחת את דיסקורד.';

  function selectId() {
    const range = document.createRange();
    range.selectNodeContents(idNode);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  button.addEventListener('click', async () => {
    if (discordUrl) { window.open(discordUrl, '_blank', 'noopener,noreferrer'); return; }
    try {
      await navigator.clipboard.writeText(DISCORD_USER_ID);
      help.textContent = 'המזהה הועתק. פתחו את דיסקורד ופנו אליי.';
      A.toast('Discord User ID הועתק');
    } catch (e) {
      selectId();
      help.textContent = 'לא ניתן להעתיק אוטומטית. המזהה מסומן, העתיקו אותו ידנית.';
    }
  });

  if (A.safeUrl(PORTFOLIO_URL)) {
    document.getElementById('portfolio').replaceChildren(
      A.el('p', { class: 'big' }, 'תיק העבודות שלי'),
      A.el('a', { class: 'btn btn-primary', href: PORTFOLIO_URL, target: '_blank', rel: 'noopener noreferrer' }, 'לצפייה בתיק העבודות ↗'));
  }
})();
