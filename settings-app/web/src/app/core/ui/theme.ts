// Light or dark, remembered on this browser. Without a choice the page follows the system's. Storage can
// be blocked, and then the choice lasts until the page is closed.
const KEY = 'theme';

export function applySavedTheme(): void {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) document.documentElement.dataset['theme'] = saved;
  } catch {
    // Nothing saved: the system's choice stands.
  }
}

export function readTheme(): string {
  return document.documentElement.dataset['theme'] || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}

export function setTheme(next: string): string {
  document.documentElement.dataset['theme'] = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Remembered for this page only.
  }
  return next;
}
