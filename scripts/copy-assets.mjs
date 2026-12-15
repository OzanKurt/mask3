// Copies the CSS into dist, types the CSS import, marks the React entry as a client module,
// and ships the script-tag build inside the Laravel package so it works from a Git checkout.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

copyFileSync('src/mask3.css', 'dist/mask3.css');
writeFileSync('dist/css.d.ts', 'export {};\n');
const react = 'dist/frameworks/react.js';
writeFileSync(react, '"use client";\n' + readFileSync(react, 'utf8'));
const laravel = 'packages/laravel/resources/dist';
mkdirSync(laravel, { recursive: true });
for (const f of ['mask3.global.js', 'mask3.css']) copyFileSync(`dist/${f}`, `${laravel}/${f}`);
console.log('assets: ok');
