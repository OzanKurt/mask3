// Copies the CSS into dist, types the CSS import, marks the React entry as a client module,
// and ships the script-tag build into a sibling laravel-mask3 checkout (when present) so it works from Git.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

copyFileSync('src/mask3.css', 'dist/mask3.css');
writeFileSync('dist/css.d.ts', 'export {};\n');
const react = 'dist/frameworks/react.js';
writeFileSync(react, '"use client";\n' + readFileSync(react, 'utf8'));
const laravel = process.env.MASK3_LARAVEL ?? '../laravel-mask3';
if (existsSync(`${laravel}/composer.json`)) {
    mkdirSync(`${laravel}/resources/dist`, { recursive: true });
    for (const f of ['mask3.global.js', 'mask3.css']) copyFileSync(`dist/${f}`, `${laravel}/resources/dist/${f}`);
    console.log(`assets: ok, copied to ${laravel}/resources/dist`);
} else console.log(`assets: ok (no ${laravel} checkout, Laravel dist not refreshed)`);
