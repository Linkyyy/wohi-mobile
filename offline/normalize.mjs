import { toHiragana } from 'wanakana';

export function normalizeQuery(text, language = 'en') {
  const value = text.normalize('NFKC').trim().toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[‐‑–—]/g, '-')
    .replace(/\s+/g, ' ');
  return language === 'ja'
    ? toHiragana(value, { passRomaji: true }).replace(/([a-z])\p{Mark}+/g, '$1')
      .replace(/[āâēêīîōôūû]/g, vowel => vowel.normalize('NFD')[0])
    : value;
}

export const japaneseKey = value => normalizeQuery(value, 'ja');
