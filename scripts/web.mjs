import { cp, rm } from 'node:fs/promises';
import { build } from 'esbuild';

// Only www/ is generated. Keep the editable web app and offline sources separate.
await rm('www', { recursive: true, force: true });
await cp('web', 'www', { recursive: true });
await build({
  entryPoints: ['scripts/native.js'],
  bundle: true,
  format: 'esm',
  target: ['safari15.4', 'chrome100'],
  outfile: 'www/native.js'
});
