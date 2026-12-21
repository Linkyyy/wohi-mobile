import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { compileEnglish } from './english.mjs';
import { compileJapanese } from './japanese.mjs';

const output = new URL('../www/offline/', import.meta.url);
const data = new URL('data/', import.meta.url);
const write = (name, rows) => writeFileSync(new URL(name, output), JSON.stringify(rows));
const pageSize = 128;

// Split the index to avoid parsing a multi-megabyte payload in one frame.
// Definitions, examples and pitch diagrams are read only for matching rows.
function emit(lang, { rows, details, stems }) {
  mkdirSync(new URL(lang + '/', output), { recursive: true });
  let indexParts = 0;
  for (let i = 0; i < rows.length; i += 4096) {
    write(lang + '/index-' + indexParts++ + '.json', rows.slice(i, i + 4096));
  }
  if (stems) write(lang + '/stems.json', stems);
  for (let i = 0; i < details.length; i += pageSize) {
    write(lang + '/' + i / pageSize + '.json', details.slice(i, i + pageSize));
  }
  console.log(lang + ': ' + rows.length + ' offline entries');
  return { count: rows.length, indexParts, pageSize };
}

const en = emit('en', compileEnglish());
const ja = emit('ja', compileJapanese());
write('manifest.json', { en, ja });
const notices = readdirSync(data).filter(name => /^(SOURCES-|LICENSE-)/.test(name))
  .map(name => name + '\n' + readFileSync(new URL(name, data), 'utf8'));
notices.push('WanaKana\n' + readFileSync(new URL('../node_modules/wanakana/LICENSE', import.meta.url), 'utf8'));
writeFileSync(new URL('licenses.txt', output), notices.join('\n\n'));
await build({
  entryPoints: [fileURLToPath(new URL('engine.mjs', import.meta.url))],
  outfile: fileURLToPath(new URL('engine.js', output)),
  bundle: true, format: 'esm', target: 'es2020', minify: true
});
