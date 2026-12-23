// Gzip sizes of the main entries; run before and after core changes.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const kb = (f) => (gzipSync(readFileSync(f)).length / 1024).toFixed(1) + ' KB';
for (const f of ['dist/mask3.global.js', 'dist/index.js', 'dist/form.js', 'dist/card.js']) console.log(f.padEnd(24), kb(f));
