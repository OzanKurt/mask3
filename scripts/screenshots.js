/**
 * The README's images, captured from examples/showcase.html.
 *
 * Run `npm run build`, then `npm run screenshots`. The page is read from a server that
 * already serves the repo root (SCREENSHOT_BASE, default http://mask3.localhost). Each
 * shot types into its fields with Playwright and writes a PNG into docs/images/, clipped
 * to those fields. Fixed viewport, deviceScaleFactor 2, reduced motion and animations
 * disabled, and every wait is a condition.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const outDir = resolve(import.meta.dirname, '../docs/images');
const base = (process.env.SCREENSHOT_BASE ?? 'http://mask3.localhost').replace(/\/$/, '');
const VIEWPORT = { width: 1000, height: 800 };
const PAD = 16;

// `type` maps a field to what is typed into it; `blur` leaves the last field so its error shows.
// `clip` names the field boxes to capture when they are not field-<input id>; `unfocus` drops the focus ring.
const SHOTS = [
    { file: 'phone.png', type: { phone: '5321' }, scheme: 'light' },
    { file: 'currency.png', type: { amount: '1250000,50' }, scheme: 'light' },
    { file: 'iban.png', type: { iban: 'tr330006100519786457841326' }, scheme: 'light' },
    { file: 'card.png', type: { card: '378282246310005' }, scheme: 'light' },
    { file: 'tckn-invalid.png', type: { tckn: '10000000145' }, blur: true, scheme: 'light' },
    { file: 'card-group.png', type: { 'cc-number': '4242424242424242', 'cc-csc': '123' }, clip: ['cardgroup'], unfocus: true, scheme: 'light' },
    { file: 'card-group-amex.png', type: { 'cc-number': '378282246310005', 'cc-exp': '1230', 'cc-csc': '1234' }, clip: ['cardgroup'], unfocus: true, scheme: 'light' },
    { file: 'dark.png', type: { tckn: '10000000146', date: '15082026' }, blur: true, scheme: 'dark' },
];

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2 });
const page = await context.newPage();

mkdirSync(outDir, { recursive: true });

try {
    for (const shot of SHOTS) {
        await page.emulateMedia({ colorScheme: shot.scheme, reducedMotion: 'reduce' });
        await page.goto(`${base}/examples/showcase.html?scheme=${shot.scheme}`, { waitUntil: 'load' });
        await page.locator('body[data-ready="true"]').waitFor();

        const fields = Object.keys(shot.type);
        for (const field of fields) await page.locator(`#${field}`).pressSequentially(shot.type[field]);
        if (shot.blur) {
            await page.locator(`#${fields.at(-1)}`).blur();
            await page.locator('.mask3-feedback').waitFor();
        }
        if (shot.unfocus) await page.evaluate(() => document.activeElement?.blur());

        const boxes = await Promise.all((shot.clip ?? fields).map((field) => page.locator(`#field-${field}`).boundingBox()));
        const x = Math.min(...boxes.map((b) => b.x)) - PAD;
        const y = Math.min(...boxes.map((b) => b.y)) - PAD;
        const right = Math.max(...boxes.map((b) => b.x + b.width)) + PAD;
        const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + PAD;

        const png = await page.screenshot({ clip: { x, y, width: right - x, height: bottom - y }, animations: 'disabled', caret: 'hide' });
        writeFileSync(resolve(outDir, shot.file), png);
        console.log(`${shot.file.padEnd(20)} ${(png.length / 1024).toFixed(1)} KB`);
    }
} finally {
    await browser.close();
}
