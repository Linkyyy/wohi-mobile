// Adapted from Wohi's server/japanese-dictionary.mjs. Only keys and verb
// stems are needed for ranking. Readings, accents and senses live in detail pages.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { toHiragana, toRomaji } from 'wanakana';
import pitchTable from '../web/assets/japanese-pitch.json' with { type: 'json' };
import extraReadings from './data/japanese-readings.json' with { type: 'json' };
import { pitchFor } from '../web/pitch.js';
import translations from '../web/assets/tatoeba-zh.json' with { type: 'json' };
import { hasChinese, withChinese } from '../web/examples.js';
import { verbPattern } from '../web/conjugation.js';
import { normalizeQuery, japaneseKey } from './normalize.mjs';

const japaneseExample = example => withChinese(example, 'ja', translations);

function wordsIndexed(item, corpus, metadata) {
  const word = item.word.normalize('NFKC');
  const meanings = item.meanings ?? [{ zh: item.glosses.join('；') }];
  const readings = [...new Set([...(item.readings ?? []), ...meanings.map(item => item.reading).filter(Boolean)])];
  if (!readings.length && Object.hasOwn(extraReadings, word)) readings.push(extraReadings[word]);
  const keys = readings.map(japaneseKey);
  const romaji = item.romaji || (readings[0] ? toRomaji(readings[0]) : '');
  const romanKeys = new Map();
  if (romaji) romanKeys.set(japaneseKey(romaji), { index: 0, score: 2 });
  for (const [i, kana] of readings.entries()) {
    const text = toRomaji(kana);
    if (!text) continue;
    const key = japaneseKey(text);
    const short = key.replace(/ou/g, 'o').replace(/([aeiou])\1/g, '$1');
    // A shortened long vowel (jiin → jin) must not displace a full match.
    if (romanKeys.get(key)?.score !== 2) romanKeys.set(key, { index: i, score: 2 });
    if (!romanKeys.has(short)) romanKeys.set(short, { index: i, score: 3 });
  }
  // The source metadata retains the long-vowel mark even in katakana words.
  const sourceKeys = readings.map((reading, i) => keys[i].includes('ー') || !reading.includes('ー')
    ? keys[i] : toHiragana(reading.normalize('NFKC'), { passRomaji: true, convertLongVowelMark: false }));
  const jlpt = sourceKeys.map(key => metadata && Object.hasOwn(metadata.jlpt, key) ? metadata.jlpt[key] : []);
  const levels = item.levels?.length ? item.levels : [...new Set(jlpt.flat())].sort().reverse();
  const priority = sourceKeys.map((key, i) => {
    const level = Math.max(0, ...jlpt[i].map(level => Number(level[1])));
    // A common reading outranks a rare one even if the latter's spelling is familiar.
    const common = metadata?.common.includes(key);
    const headwordLevel = Number(levels[0]?.[1] || 0);
    return (common ? 100 : 0) + level * 10 + headwordLevel + (i === 0 ? 1 : 0);
  });
  return {
    exact: normalizeQuery(word),
    written: japaneseKey(word),
    readings: keys,
    aliases: (item.aliases ?? []).map(japaneseKey),
    romanKeys,
    priority, jlpt,
    glosses: (item.glosses ?? meanings.map(meaning => meaning.zh)).map(japaneseKey),
    entry: {
      id: 'local:ja:' + normalizeQuery(word),
      word,
      language: 'ja',
      reading: readings.join(' · '),
      readings,
      ...(item.pitchAccents?.length ? { pitchAccents: item.pitchAccents } : {}),
      romaji,
      pos: item.pos ?? '',
      levels,
      meanings,
      examples: item.examples ?? [],
      related: (item.related ?? []).map(value => typeof value === 'string' ? { word: value } : value),
      origin: 'local',
      corpus
    }
  };
}

function indexVerb(stems, row, id) {
  const keys = row.readings.length ? row.readings : [row.written];
  for (const [index, key] of keys.entries()) {
    if (keys.indexOf(key) !== index) continue;
    const pattern = verbPattern(row.entry, row.entry.readings[index]);
    if (!pattern) continue;
    const prefixes = [row.written, key].map(text => text.slice(0, text.length - pattern.cut));
    for (const stem of new Set(prefixes)) {
      if (!stems.has(stem)) stems.set(stem, []);
      const { word, meanings, pos, readings } = row.entry;
      const reading = readings[index];
      const part = meanings.find(item => item.reading === reading)?.pos || pos;
      stems.get(stem).push([id, index, word, reading, part]);
    }
  }
}

export function compileJapanese() {
  const featured = JSON.parse(readFileSync(new URL('./data/japanese-featured.json', import.meta.url), 'utf8'));
  const study = JSON.parse(readFileSync(new URL('./data/japanese-study.json', import.meta.url), 'utf8'));
  const compressed = readFileSync(new URL('./data/japanese.json.gz', import.meta.url));
  const data = JSON.parse(gunzipSync(compressed).toString('utf8'));
  const senses = JSON.parse(readFileSync(new URL('./data/japanese-senses.json', import.meta.url), 'utf8'));
  const stems = new Map();
  const rows = [];
  const byWord = new Map();
  function add(item, corpus) {
    const key = normalizeQuery(item.word);
    if (byWord.has(key)) return;
    if (Object.hasOwn(senses, item.word)) {
      const meanings = senses[item.word].map(([reading, pos, zh]) => ({ reading, pos, zh }));
      const readings = [...new Set([...meanings.map(item => item.reading), ...(item.readings ?? [])])];
      const pos = [...new Set(meanings.map(item => item.pos))].join(' / ');
      const glosses = [...new Set([...(item.glosses ?? []), ...meanings.map(item => item.zh)])];
      item = { ...item, readings, meanings, pos, glosses };
    }
    const row = wordsIndexed(item, corpus, metadata.get(key));
    indexVerb(stems, row, rows.length);
    rows.push(row);
    byWord.set(row.exact, row.entry);
  }
  const metadata = new Map(data.map(([word, readings, glosses, parts, relations = [], examples = [], jlpt, common]) => [
    normalizeQuery(word),
    { word, readings, glosses, pos: parts.join(' / '), jlpt, common,
      related: relations.map(([word, type]) => ({ word, type })),
      examples: examples.map(([ja, , id]) => japaneseExample({ ja, source: 'tatoeba', sourceId: id })) }
  ]));
  function addSupplement(item, corpus) {
    const base = metadata.get(normalizeQuery(item.word));
    const note = study[item.word];
    const supplied = (item.examples ?? []).map(japaneseExample);
    const examples = [...(note?.examples ?? []), ...supplied, ...(base?.examples ?? [])];
    const relations = [...(note?.related ?? []), ...(item.related ?? []), ...(base?.related ?? [])].map(value =>
      typeof value === 'string' ? { word: value } : value);
    const typed = new Set(relations.filter(value => value.type).map(value => value.word));
    add({
      ...item,
      pos: base?.pos || item.pos,
      examples: [...new Map(examples.reverse().map(value => [value.ja, value])).values()].reverse().slice(0, 3),
      related: [...new Map(relations.filter(value => value.type || !typed.has(value.word))
        .map(value => [value.word + ':' + (value.type ?? ''), value])).values()].slice(0, 12)
    }, corpus);
  }
  for (const item of featured) addSupplement(item, 'ja-featured');
  for (const item of metadata.values()) {
    if (study[item.word]) addSupplement({ ...item, examples: [], related: [] }, 'zh-ja-dict');
    else add(item, 'zh-ja-dict');
  }

  const details = rows.map(({ entry, jlpt }) => ({
    ...entry,
    jlpt,
    pitchAccents: pitchFor(entry, pitchTable),
    examples: entry.examples.filter(hasChinese),
    related: entry.related.map(item => {
      const other = byWord.get(normalizeQuery(item.word));
      return other ? { ...item, word: other.word, zh: other.meanings[0].zh } : item;
    })
  }));
  return {
    rows: rows.map(({ entry, jlpt, romanKeys, ...keys }) => ({ ...keys, romanKeys: [...romanKeys] })),
    stems: Object.fromEntries(stems),
    details
  };
}
