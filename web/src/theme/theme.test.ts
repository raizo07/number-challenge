import { describe, expect, it } from 'vitest';
import {
  LEGACY_THEME_STORAGE_KEY,
  THEME_STORAGE_KEY,
  applyTheme,
  nextThemePreference,
  normalizeThemePreference,
  readThemePreference,
  resolveTheme,
  writeThemePreference,
  type ThemeRoot,
} from './theme';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (key: string) => (key in data ? data[key] : null),
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
    dump: () => data,
  };
}

describe('theme preferences', () => {
  it('defaults invalid and corrupt values to system', () => {
    expect(normalizeThemePreference('sepia')).toBe('system');
    expect(normalizeThemePreference(undefined)).toBe('system');
    expect(readThemePreference(memoryStorage({ [THEME_STORAGE_KEY]: 'neon' }))).toBe('system');
  });

  it('migrates the previous theme key to the Slotline key', () => {
    const storage = memoryStorage({ [LEGACY_THEME_STORAGE_KEY]: 'dark' });
    expect(readThemePreference(storage)).toBe('dark');
    expect(storage.dump()[THEME_STORAGE_KEY]).toBe('dark');
  });

  it('resolves system against the OS preference', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('cycles system → light → dark → system', () => {
    expect(nextThemePreference('system')).toBe('light');
    expect(nextThemePreference('light')).toBe('dark');
    expect(nextThemePreference('dark')).toBe('system');
  });

  it('persists the chosen preference and tolerates blocked storage', () => {
    const storage = memoryStorage();
    writeThemePreference(storage, 'dark');
    expect(storage.dump()[THEME_STORAGE_KEY]).toBe('dark');
    expect(readThemePreference(storage)).toBe('dark');
    expect(() => writeThemePreference({ setItem: () => { throw new Error('blocked'); } }, 'light')).not.toThrow();
    expect(readThemePreference({ getItem: () => { throw new Error('blocked'); } })).toBe('system');
  });

  it('writes the resolved theme and colour-scheme to the document root', () => {
    const root = { dataset: {}, style: { colorScheme: '' } } as unknown as ThemeRoot;
    applyTheme(root, 'system', 'light');
    expect(root.dataset.theme).toBe('light');
    expect(root.dataset.themePreference).toBe('system');
    expect(root.style.colorScheme).toBe('light');
  });
});
