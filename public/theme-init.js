// Runs before the app and its styles so the first paint uses the saved theme.
(() => {
  let preference;
  try {
    preference = localStorage.getItem('ayuzee-color-theme');
  } catch {
    // A blocked browser store still permits system appearance.
  }

  const root = document.documentElement;
  root.dataset.themePreference = preference === 'light' || preference === 'dark' ? preference : 'system';
  const system = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  root.dataset.theme = root.dataset.themePreference === 'system' ? system : root.dataset.themePreference;
  document.querySelector('meta[name="color-scheme"]').content = root.dataset.theme;
})();
