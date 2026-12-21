export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'slotline:theme:v1';
export const LEGACY_THEME_STORAGE_KEY = 'number-challenge:theme:v1';
export const THEME_PREFERENCES: ThemePreference[] = ['system', 'light', 'dark'];

export function normalizeThemePreference(value: unknown): ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (preference === 'dark' || preference === 'light') return preference;
  return systemPrefersDark ? 'dark' : 'light';
}

export function nextThemePreference(preference: ThemePreference): ThemePreference {
  const index = THEME_PREFERENCES.indexOf(preference);
  return THEME_PREFERENCES[(index + 1) % THEME_PREFERENCES.length];
}

type ReadableStorage = Pick<Storage, 'getItem'> & Partial<Pick<Storage, 'setItem'>>;
type WritableStorage = Pick<Storage, 'setItem'>;

export function readThemePreference(storage?: ReadableStorage): ThemePreference {
  try {
    const current = storage?.getItem(THEME_STORAGE_KEY);
    if (current !== null && current !== undefined) return normalizeThemePreference(current);
    const legacy = storage?.getItem(LEGACY_THEME_STORAGE_KEY);
    if (legacy !== null && legacy !== undefined) {
      const migrated = normalizeThemePreference(legacy);
      storage?.setItem?.(THEME_STORAGE_KEY, migrated);
      return migrated;
    }
    return 'system';
  } catch {
    return 'system';
  }
}

export function writeThemePreference(storage: WritableStorage | undefined, preference: ThemePreference): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, normalizeThemePreference(preference));
  } catch {
    // Storage can be blocked in private mode; the in-memory state still works.
  }
}

export interface ThemeRoot {
  dataset: DOMStringMap;
  style: { colorScheme: string };
}

export function applyTheme(root: ThemeRoot, preference: ThemePreference, resolved: ResolvedTheme): void {
  root.dataset.theme = resolved;
  root.dataset.themePreference = preference;
  root.style.colorScheme = resolved;
}

export function themeLabel(preference: ThemePreference): string {
  if (preference === 'light') return 'Light';
  if (preference === 'dark') return 'Dark';
  return 'System';
}
