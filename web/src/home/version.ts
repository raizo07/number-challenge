export type HomeVersion = 1 | 2;

export const HOME_VERSION_STORAGE_KEY = 'slotline:home-version:v1';
export const DEFAULT_HOME_VERSION: HomeVersion = 2;

export function parseHomeVersion(value: string | null | undefined): HomeVersion | null {
  if (value === '1') return 1;
  if (value === '2') return 2;
  return null;
}

/**
 * The URL wins so V1 is always one shared link away. Otherwise the last
 * explicit choice is remembered, then new visitors get the simple V2 page.
 */
export function resolveHomeVersion(
  search: string,
  stored: string | null | undefined,
  fallback: HomeVersion = DEFAULT_HOME_VERSION,
): HomeVersion {
  return parseHomeVersion(new URLSearchParams(search).get('v')) ?? parseHomeVersion(stored) ?? fallback;
}

export function homeVersionUrl(href: string, version: HomeVersion): string {
  const url = new URL(href);
  url.searchParams.set('v', String(version));
  url.hash = '';
  return `${url.pathname}${url.search}`;
}
