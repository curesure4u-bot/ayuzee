import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

const storageKey = 'ayuzee-color-theme';
const mediaQuery = '(prefers-color-scheme: dark)';
type Theme = 'light' | 'dark';
type ThemePreference = Theme | 'system';

function parsePreference(value: unknown): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system';
}

function resolveTheme(preference: ThemePreference): Theme {
  if (preference !== 'system') return preference;
  return window.matchMedia?.(mediaQuery).matches ? 'dark' : 'light';
}

function applyPreference(preference: ThemePreference): Theme {
  const theme = resolveTheme(preference);
  const root = document.documentElement;
  root.dataset.themePreference = preference;
  root.dataset.theme = theme;
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme);
  return theme;
}

export function ThemeControl() {
  const root = document.documentElement;
  const [theme, setTheme] = useState(() => resolveTheme(parsePreference(root.dataset.themePreference)));
  const dark = theme === 'dark';
  const Icon = dark ? Moon : Sun;

  useEffect(() => {
    const systemTheme = window.matchMedia?.(mediaQuery);
    setTheme(applyPreference(parsePreference(root.dataset.themePreference)));
    function followSystem() {
      if (root.dataset.themePreference === 'system') setTheme(applyPreference('system'));
    }
    function synchronize(event: StorageEvent) {
      if (event.key !== storageKey && event.key !== null) return;
      setTheme(applyPreference(parsePreference(event.newValue)));
    }
    systemTheme?.addEventListener?.('change', followSystem);
    window.addEventListener('storage', synchronize);
    return () => {
      systemTheme?.removeEventListener?.('change', followSystem);
      window.removeEventListener('storage', synchronize);
    };
  }, [root]);

  function toggleTheme() {
    const next = dark ? 'light' : 'dark';
    setTheme(applyPreference(next));
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Keep the preference for this visit when browser storage is blocked.
    }
  }

  return <button type="button" className="theme-control" aria-label="Dark mode" aria-pressed={dark}
    title={dark ? 'Switch to Light mode' : 'Switch to Dark mode'} onClick={toggleTheme}>
    <Icon size={19} aria-hidden="true" />
  </button>;
}
