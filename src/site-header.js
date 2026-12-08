(() => {
  const key = 'ofek-interface-theme';
  const preference = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  let choice;
  let toggle;
  try { choice = localStorage.getItem(key); } catch { /* Storage can be unavailable. */ }

  function applyTheme() {
    const dark = choice === 'dark' || (choice !== 'light' && preference.matches);
    root.dataset.colorMode = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#101a26' : '#eef2f7');
    toggle?.setAttribute('aria-pressed', String(dark));
  }

  applyTheme();
  preference.addEventListener('change', applyTheme);
  addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      choice = event.newValue;
      applyTheme();
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    const setup = document.getElementById('offline-setup-link');
    if (setup && location.hostname === '127.0.0.1') setup.hidden = false;
    toggle = document.querySelector('.theme-toggle');
    applyTheme();
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      choice = root.dataset.colorMode === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(key, choice); } catch { /* Keep the choice for this page. */ }
      applyTheme();
    });
  });
})();
