// Adapted from Wohi's server/dictionary.mjs. Resolve WordNet, levels, translated
// examples and linked definitions once during the app build instead of on device.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import translations from '../web/assets/wordnet-zh.json' with { type: 'json' };
import { withChinese } from '../web/examples.js';
import { normalizeQuery } from './normalize.mjs';

const englishExample = example => withChinese(example, 'en', translations);
const irregular = new Map(Object.entries(JSON.parse(
  readFileSync(new URL('./data/english-irregular.json', import.meta.url), 'utf8')
)));

function index(item, corpus) {
  const word = normalizeQuery(item.word);
  const forms = [...new Set([...(item.forms ?? []), ...(irregular.get(word) ?? [])].map(normalizeQuery))];
  const aliases = (item.aliases ?? []).map(normalizeQuery);
  const glosses = item.meanings.map(meaning => normalizeQuery(meaning.zh));
  const terms = glosses.flatMap(gloss => gloss.split(/[，、；。;(),]/).map(term => term.trim()));
  const pos = [...new Set(item.meanings.map(meaning => meaning.pos).filter(Boolean))].join(' / ');
  return {
    word, forms, aliases, glosses, terms,
    // Some ECDICT headwords start with an inflection pointer (e.g. “is”).
    inflectionReference: /^[a-z]+的(?:单数第一人称|现在式第三人称|过去式|过去分词|现在分词|复数)(?:和过去分词)?$/.test(glosses[0]),
    entry: {
      id: 'local:' + word,
      language: 'en',
      word: item.word,
      phonetic: item.phonetic,
      pos,
      levels: item.levels ?? [],
      meanings: item.meanings,
      english: item.english ?? [],
      examples: (item.examples ?? []).map(englishExample),
      related: (item.related ?? []).map(value => typeof value === 'string' ? { word: value } : value),
      origin: 'local',
      corpus
    }
  };
}

export function compileEnglish() {
  const featured = JSON.parse(readFileSync(new URL('./data/featured.json', import.meta.url), 'utf8'));
  const compressed = readFileSync(new URL('./data/ecdict.json.gz', import.meta.url));
  const ecdict = JSON.parse(gunzipSync(compressed).toString('utf8'));
  const study = JSON.parse(readFileSync(new URL('./data/english-study.json', import.meta.url), 'utf8'));
  const supplemental = readFileSync(new URL('./data/english-study.json.gz', import.meta.url));
  const metadata = new Map(JSON.parse(gunzipSync(supplemental).toString('utf8')).map(([word, pos, examples, related, levels]) => [
    word, { pos, examples: examples.map(en => englishExample({ en, source: 'wordnet' })),
      related: related.map(([word, type]) => ({ word, type })), levels }
  ]));
  const rows = [];
  const byWord = new Map();
  function add(item, corpus) {
    const row = index(item, corpus);
    if (byWord.has(row.word)) return;
    rows.push(row);
    byWord.set(row.word, row.entry);
  }
  for (const item of featured) add(item, 'featured');
  for (const [word, phonetic, meanings, english, forms] of ecdict) {
    const key = normalizeQuery(word);
    if (byWord.has(key)) continue;
    add({
      word,
      phonetic,
      meanings: meanings.map(([pos, zh]) => ({ pos, zh })),
      english,
      forms
    }, 'ecdict');
  }

  function enrich(entry) {
    const base = metadata.get(entry.word.normalize('NFKC').trim().replace(/\s+/g, ' '));
    const authored = Object.hasOwn(study, entry.word) ? study[entry.word] : null;
    const parts = entry.pos.split(' / ').filter(Boolean);
    for (const part of base?.pos ?? []) {
      if (part === 'v.' && parts.some(value => ['vt.', 'vi.', 'v.i.', 'v.t.', 'phr. v.'].includes(value))) continue;
      if (part === 'adj.' && parts.includes('a.')) continue;
      if (!parts.includes(part)) parts.push(part);
    }
    const unique = (items, key) => {
      const used = new Set();
      return items.filter(item => {
        const value = key(item);
        if (used.has(value)) return false;
        used.add(value);
        return true;
      });
    };
    const examples = unique([...entry.examples, ...(authored?.examples ?? []), ...(base?.examples ?? [])],
      item => item.en.trim().toLowerCase().replace(/[.!?]+$/, ''));
    const links = [...entry.related, ...(authored?.related ?? []), ...(base?.related ?? [])];
    const typed = new Set(links.filter(item => item.type).map(item => normalizeQuery(item.word)));
    const related = unique(links.filter(item => item.type || !typed.has(normalizeQuery(item.word))),
      item => normalizeQuery(item.word) + ':' + (item.type ?? ''));
    return {
      ...entry,
      pos: parts.join(' / '),
      levels: entry.levels.length ? entry.levels : base?.levels ?? [],
      examples: examples.slice(0, 4),
      related: related.slice(0, 14).map(item => {
        const other = byWord.get(normalizeQuery(item.word));
        return other ? { ...item, word: other.word, zh: item.zh ?? other.meanings[0].zh } : item;
      })
    };
  }

  return {
    rows: rows.map(({ entry, ...keys }) => keys),
    details: rows.map(({ entry }) => enrich(entry))
  };
}
