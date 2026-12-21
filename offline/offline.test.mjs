import assert from 'node:assert/strict';
import test from 'node:test';
import { compileEnglish } from './english.mjs';
import { compileJapanese } from './japanese.mjs';
import { createDictionary } from './engine.mjs';
import { offlineRequest } from '../web/offline.js';

// The same engine runs on both WebViews. Keep tests independent of the generated
// www directory so a clean "npm ci && npm test" exercises both corpora.
function dictionary(lang, { rows, details, stems }) {
  const pageSize = 128;
  const indexParts = Math.ceil(rows.length / 4096);
  const search = createDictionary(async path => {
    assert.ok(path.startsWith(lang + '/'));
    const part = path.match(/\/index-(\d+)\.json$/);
    if (part) return rows.slice(Number(part[1]) * 4096, (Number(part[1]) + 1) * 4096);
    if (path.endsWith('/stems.json')) return stems;
    const first = Number(path.match(/\/(\d+)\.json$/)[1]) * pageSize;
    return details.slice(first, first + pageSize);
  });
  return (query, suggest = false, signal) => search(lang, { indexParts, pageSize }, query, suggest, signal);
}

test('offline English covers irregular verbs, prefix suggestions, reverse lookup and translated examples', async () => {
  const data = compileEnglish();
  assert.equal(data.rows.length, 30009);
  const search = dictionary('en', data);
  for (const [query, head] of [['are', 'be'], ['WERE', 'be'], ['saw', 'saw'], ['苹果', 'apple']]) {
    assert.equal((await search(query)).entries[0].word, head);
  }
  const results = await search('a', true);
  assert.equal(results.entries.length, 7);
  assert.ok(results.total > results.entries.length);
  const [word] = (await search('inscrutable')).entries;
  assert.ok(word.levels.includes('C2'));
  assert.ok(word.examples.some(item => item.source === 'wordnet' && item.zh));
  assert.deepEqual(await search('unlisted phrase zwq'), { total: 0, entries: [] });
});

test('offline Japanese preserves conjugations, pitch, per-reading senses and Chinese example translations', async () => {
  const data = compileJapanese();
  assert.equal(data.rows.length, 38567);
  const search = dictionary('ja', data);
  for (const [query, head] of [['食べました', '食べる'], ['hashitta', '走る'], ['書いて', '書く']]) {
    const [word] = (await search(query)).entries;
    assert.equal(word.word, head);
    assert.ok(word.inflection?.reading);
  }
  const candidates = await search('はな', true);
  assert.deepEqual(candidates.entries.slice(0, 2).map(item => item.word), ['花', '鼻']);
  const [jin] = (await search('jin')).entries;
  assert.equal(jin.word, '人');
  assert.equal(jin.readings[0], 'じん');
  assert.equal(jin.pitchAccents[0].reading, 'じん');
  assert.equal(jin.meanings[0].reading, 'じん');
  const [connected] = (await search('接续')).entries;
  assert.equal(connected.word, '接続');
  assert.ok(connected.examples.some(example => example.ja && /\p{Script=Han}/u.test(example.zh)));
});

test('offline adapter validates inputs and cancelled requests without touching packaged assets', async () => {
  assert.equal((await offlineRequest('/api/info?lang=fr')).status, 400);
  assert.equal((await offlineRequest('/api/suggestions?q=')).status, 400);
  assert.equal((await offlineRequest('/api/lookup', { method: 'POST', body: '{' })).status, 400);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(offlineRequest('/api/suggestions?q=abc', { signal: controller.signal }), { name: 'AbortError' });
});
