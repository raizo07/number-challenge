import { describe, expect, it } from 'vitest';
import { homeVersionUrl, parseHomeVersion, resolveHomeVersion } from './version';

describe('homepage versions', () => {
  it('defaults new visitors to the simple V2 page', () => {
    expect(resolveHomeVersion('', null)).toBe(2);
  });

  it('lets the URL force either version over the stored choice', () => {
    expect(resolveHomeVersion('?v=1', '2')).toBe(1);
    expect(resolveHomeVersion('?v=2', '1')).toBe(2);
  });

  it('remembers a visitor choice and ignores invalid values', () => {
    expect(resolveHomeVersion('', '1')).toBe(1);
    expect(resolveHomeVersion('?v=banana', '1')).toBe(1);
    expect(resolveHomeVersion('', 'banana')).toBe(2);
  });

  it('creates clean shareable version links', () => {
    expect(homeVersionUrl('https://slotline.example/?foo=bar#arena', 1)).toBe('/?foo=bar&v=1');
    expect(homeVersionUrl('https://slotline.example/?v=1', 2)).toBe('/?v=2');
  });

  it('only parses known versions', () => {
    expect(parseHomeVersion('1')).toBe(1);
    expect(parseHomeVersion('2')).toBe(2);
    expect(parseHomeVersion('3')).toBeNull();
    expect(parseHomeVersion(null)).toBeNull();
  });
});
