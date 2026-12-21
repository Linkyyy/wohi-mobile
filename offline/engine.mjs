// Match scores, priorities and tie-breaking follow Wohi's online dictionaries.
import { toHiragana, toRomaji } from 'wanakana';
import { conjugate } from '../web/conjugation.js';
import { normalizeQuery, japaneseKey } from './normalize.mjs';

function matchScore(row, key, inChinese, minPrefixLength) {
  if (row.word === key) return row.inflectionReference ? 2 : 0;
  if (row.aliases.includes(key) || row.forms.includes(key)) return 1;
  if (inChinese) {
    if (row.terms.includes(key)) return 3;
    if (row.glosses.some(gloss => gloss.startsWith(key))) return 4;
    if (key.length > 1 && row.glosses.some(gloss => gloss.includes(key))) return 5;
  } else if (key.length >= minPrefixLength && row.word.startsWith(key)) {
    return 3;
  }
  return Infinity;
}

// Only expand verbs whose stem is a prefix of the query. Confirm the whole
// form with the same rules as the UI so similar prefixes never imply a match.
function inflectedMatches(stems, key) {
  const query = /^[a-z']+$/.test(key) ? toHiragana(key) : key;
  const matches = new Map();
  for (let i = 0; i <= query.length; i++) {
    const stem = query.slice(0, i);
    const candidates = Object.hasOwn(stems, stem) && stems[stem];
    if (!candidates) continue;
    for (const [id, index, word, reading, pos] of candidates) {
      if (matches.has(id)) continue;
      const forms = conjugate({ word, pos }, reading);
      const form = forms.find(item => item.word === query || item.reading === query ||
        (/[ァ-ヶ]/.test(item.reading) && japaneseKey(item.reading) === query));
      if (form && (form.label !== '辞书形' || form.word !== word)) {
        matches.set(id, { index, form, score: form.word === query ? 1 : 2 });
      }
    }
  }
  return matches;
}

function match(row, exact, key, inflected) {
  if (row.exact === exact) return { score: 0 };
  const index = row.readings.indexOf(key);
  if (index >= 0) return { score: 2, index };
  for (const [romaji, details] of row.romanKeys) {
    if (romaji === key) return details;
  }
  if (inflected) return inflected;
  if (row.written === key) return { score: 2 };
  if (row.aliases.includes(key) || row.glosses.includes(key)) return { score: 3 };
  if (row.written.startsWith(key)) return { score: 4 };
  if (key.length < 2) return;
  const prefix = row.readings.findIndex(reading => reading.startsWith(key));
  if (prefix >= 0) return { score: 5, index: prefix };
  for (const [romaji, { index }] of row.romanKeys) {
    if (romaji.startsWith(key)) return { score: 6, index };
  }
  if (row.glosses.some(gloss => gloss.includes(key)) || row.written.includes(key)) return { score: 7 };
}

function matchedEntry({ jlpt, ...entry }, { index, form }) {
  if (index === undefined) return entry;
  const reading = entry.readings[index];
  if (!reading) return form ? { ...entry, inflection: form } : entry;
  const readings = [reading, ...entry.readings.filter(text => text !== reading)];
  const meanings = [...entry.meanings].sort((a, b) => Number(b.reading === reading) - Number(a.reading === reading));
  const sense = meanings[0]?.reading === reading ? meanings[0] : null;
  return {
    ...entry, readings, reading, meanings,
    pitchAccents: [...entry.pitchAccents].sort((a, b) => Number(b.reading === reading) - Number(a.reading === reading)),
    romaji: index ? toRomaji(reading) : entry.romaji,
    ...(sense ? { pos: sense.pos || entry.pos, levels: jlpt.some(items => items.length) ? jlpt[index] : entry.levels } : {}),
    ...(form ? { inflection: form } : {})
  };
}

function rank(rows, stems, text, suggest) {
  const exact = normalizeQuery(text);
  const key = stems ? japaneseKey(text) : exact;
  const chinese = /\p{Script=Han}/u.test(key);
  const forms = stems && inflectedMatches(stems, key);
  const found = [];
  if (!key) return found;
  for (let id = 0; id < rows.length; id++) {
    const row = rows[id];
    if (stems) {
      const matchInfo = match(row, exact, key, forms.get(id));
      if (matchInfo) found.push({ id, ...matchInfo, priority: row.priority[matchInfo.index] ?? 0 });
    } else {
      const score = matchScore(row, key, chinese, suggest ? 1 : 2);
      if (Number.isFinite(score)) found.push({ id, score, priority: 0 });
    }
  }
  return found.sort((a, b) => a.score - b.score || b.priority - a.priority);
}

function checkAbort(signal) {
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
}

// Cache one language and at most 32 detail pages. A cancelled typeahead must
// not cancel an asset read still needed by a subsequent lookup.
export function createDictionary(readJSON) {
  let active;
  async function load(lang, indexParts) {
    const rows = [];
    for (let i = 0; i < indexParts; i++) {
      rows.push(...await readJSON(lang + '/index-' + i + '.json'));
    }
    const stems = lang === 'ja' ? await readJSON(lang + '/stems.json') : null;
    const pages = new Map();
    function loadPage(page) {
      if (pages.has(page)) return pages.get(page);
      if (pages.size >= 32) pages.delete(pages.keys().next().value);
      const pending = readJSON(lang + '/' + page + '.json');
      pages.set(page, pending);
      pending.catch(() => {
        if (pages.get(page) === pending) pages.delete(page);
      });
      return pending;
    }
    return { rows, stems, loadPage };
  }

  return async function search(lang, config, text, suggest, signal) {
    checkAbort(signal);
    if (lang !== active?.lang) {
      const pending = load(lang, config.indexParts);
      active = { lang, pending };
      pending.catch(() => { if (active?.pending === pending) active = undefined; });
    }
    const { rows, stems, loadPage } = await active.pending;
    checkAbort(signal);
    const ranked = rank(rows, stems, text, suggest);
    const entries = await Promise.all(ranked.slice(0, suggest ? 7 : 24).map(async found => {
      const page = await loadPage(Math.floor(found.id / config.pageSize));
      const raw = page[found.id % config.pageSize];
      const entry = stems ? matchedEntry(raw, found) : raw;
      if (!suggest) return entry;
      const { id, word, phonetic, reading, pitchAccents } = entry;
      return { id, word, phonetic, reading, pitchAccents, gloss: entry.meanings[0].zh };
    }));
    checkAbort(signal);
    return { entries, total: ranked.length };
  };
}
