// Drives the real app. Tests the source by default, or an installed copy: APP="C:\...\Image Markup.exe" npm test
import { _electron } from 'playwright-core';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.chdir(path.join(import.meta.dirname, '..'));
const APP = process.env.APP, shots = 'test/out';
fs.mkdirSync(shots, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'image-markup-')), dir = path.join(tmp, 'photos');
fs.mkdirSync(dir);
const version = JSON.parse(fs.readFileSync('src/package.json', 'utf8')).version;
let failed = 0;
const ok = (name, pass, info = '') => { if (!pass) failed++; console.log(pass ? 'ok   ' : 'FAIL ', name, info); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];
const start = async file => {
  const a = await _electron.launch({ executablePath: APP || createRequire(import.meta.url)('electron'), args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), '--user-data-dir=' + path.join(tmp, 'profile'), ...(APP ? [] : ['src']), ...(file ? [file] : [])] });
  const p = await a.firstWindow();
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await sleep(1500);
  return [a, p];
};
const stop = async a => { await a.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 1; }); await a.close(); };

// ---- opening screen, and sample photos to work on
let [a, p] = await start();
ok('version on the opening screen', await p.innerText('#ver') === 'Version ' + version, await p.innerText('#ver'));
await p.screenshot({ path: shots + '/0-open.png' });
for (let i = 1; i <= 12; i++) fs.writeFileSync(path.join(dir, `img ${i}.jpg`), Buffer.from(await a.evaluate(({ nativeImage }, i) => {
  const w = 2000, h = 1500, b = Buffer.alloc(w * h * 4, 255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4, stripe = y > 900 && (x >> 4) % 2; b[o] = stripe ? 20 : 200 - i * 10; b[o + 1] = stripe ? 20 : 180; b[o + 2] = stripe ? 20 : 110 + i * 10; }
  return nativeImage.createFromBitmap(b, { width: w, height: h }).toJPEG(90).toString('base64');
}, i), 'base64'));
await stop(a);

// ---- viewing
const photo = path.join(dir, 'img 5.jpg'), original = fs.readFileSync(photo);
[a, p] = await start(photo);
const K = k => p.keyboard.press(k), name = () => p.innerText('#name');
ok('opening one image loads its folder in order', /^img 5\.jpg .*5 of 12$/.test(await name()), await name());
await K('ArrowRight'); await sleep(500); ok('next image', /^img 6/.test(await name()));
await K('ArrowLeft'); await sleep(500);
const r = await p.locator('#c').boundingBox(), P = (x, y) => [r.x + x * r.width / 2000, r.y + y * r.height / 1500];
const click = (x, y, o) => p.mouse.click(...P(x, y), o);
const drag = async (...pts) => { await p.mouse.move(...P(...pts[0])); await p.mouse.down(); for (const q of pts.slice(1)) await p.mouse.move(...P(...q), { steps: 3 }); await p.mouse.up(); };
const thumb = p.locator('#strip button').nth(6); await thumb.hover(); await sleep(500);
const [t, k] = [await thumb.boundingBox(), await p.locator('#peek').boundingBox()];
ok('gallery preview is twice the size', k && Math.abs(k.width - 2 * t.width) < 1 && Math.abs(k.height - 2 * t.height) < 1);

// ---- tips
const tips = async () => (await p.locator('#t0 [aria-pressed=true],#t1 [aria-pressed=true]').evaluateAll(b => b.map(x => x.dataset.v))).join();
const red = (x, y) => p.evaluate(([x, y]) => { const d = document.getElementById('c').getContext('2d').getImageData(x, y, 1, 1).data; return d[0] > 190 && d[1] < 70 && d[2] < 80; }, [x, y]);
await K('a'); ok('new arrow: solid end only', await tips() === 'none,solid', await tips());
await drag([200, 150], [700, 150]);
await p.click('#t0 [data-v=dot]'); await sleep(150); ok('arrow with a dot and a solid head', await tips() === 'dot,solid' && await red(200, 135) && await red(675, 145));
await p.click('#bSwap'); await sleep(150); ok('swap ends', await tips() === 'solid,dot' && await red(700, 135) && !await red(200, 135));
await K('l'); ok('new line: no tips', await tips() === 'none,none');
await drag([900, 150], [1400, 150]); await p.click('#t0 [data-v=bar]'); await p.click('#t1 [data-v=open]'); await sleep(150);
ok('line with a bar and an open head', await red(900, 130) && await red(1380, 137) && !await red(1400, 130));
await K('p'); ok('new pen: no tips', await tips() === 'none,none');
await p.click('#t0 [data-v=dot]'); await p.click('#t1 [data-v=solid]');
await drag([200, 400], [350, 320], [500, 420], [650, 340], [800, 400], [802, 394]); // ends with a small hook
await sleep(150); ok('pen with tips', await red(200, 385) && await red(790, 392));
await drag([1000, 400], [1200, 300], [1500, 400]); // plain click keeps working too
await click(1700, 350); await sleep(100);
await K('a'); ok('each tool keeps its own tips', await tips() === 'solid,dot' || await tips() === 'dot,solid', await tips());
await K('v'); await click(350, 325); await sleep(100); ok('a clicked pen line shows its tips', await tips() === 'dot,solid');
await p.click('#t1 [data-v=none]'); await K('Control+z'); await click(350, 325); await sleep(100); ok('undo a tip', await tips() === 'dot,solid');
await p.screenshot({ path: shots + '/1-tips.png' }); await K('Escape');

// ---- selecting, copying, text
const picked = () => p.locator('#ov rect[stroke-dasharray]').count();
await K('r'); await drag([200, 560], [600, 800]); await p.check('#bgOn');
await K('t'); await click(900, 650); await p.keyboard.type('Camera 4'); await K('Escape');
await p.selectOption('#font', 'Georgia'); await p.check('#bgOn'); await sleep(100);
await click(400, 700); await sleep(100); ok('click selects in any tool', await picked() === 1 && !await p.locator('#ed').count());
await K('v'); await drag([120, 520], [1400, 860]); await sleep(100); ok('box around several', await picked() === 2, String(await picked()));
await K('Control+c'); await sleep(400); await K('PageDown'); await sleep(700); await K('Control+v'); await sleep(400);
ok('paste onto another image', /^img 6/.test(await name()) && await picked() === 2); await p.screenshot({ path: shots + '/2-paste.png' });
await K('Delete'); await K('Control+a'); await sleep(100); ok('delete', await picked() === 0);
await K('PageUp'); await sleep(700);

// ---- fade, blur, save
const copies = () => fs.readdirSync(dir).filter(f => /marked/.test(f)).sort();
const save = async n => { await K('Control+s'); await p.click('#sOk'); for (let i = 0; i < 60 && (copies().length < n || !/^Saved/.test(await p.innerText('#toast'))); i++) await sleep(250); await sleep(300); };
await K('b'); await drag([300, 950], [900, 1300]); await K('v'); await sleep(200);
const contrast = await p.evaluate(() => { const d = document.getElementById('c').getContext('2d').getImageData(500, 1100, 64, 1).data; let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); } return hi - lo; });
ok('blur hides detail', contrast < 40, 'contrast ' + contrast);
await p.evaluate(() => { const e = document.getElementById('fade'); e.value = 40; e.dispatchEvent(new Event('change')); });
await K('Control+s'); ok('a faded image saves as PNG', await p.isDisabled('#sFmt')); await K('Escape'); await save(1);
await K('Control+z');
await save(2); await save(3);
const saved = copies();
ok('copies saved beside the original', saved.join() === 'img 5-marked-2.jpg,img 5-marked.jpg,img 5-marked.png', saved.join());
ok('original unchanged', original.equals(fs.readFileSync(photo)));
await p.click('#bCopy'); await p.waitForFunction(() => /^(Copied\. |Could not copy)/.test(document.getElementById('toast').textContent), null, { timeout: 15000 }).catch(() => {}); ok('copy the whole image', /^Copied/.test(await p.innerText('#toast')), await p.innerText('#toast'));
await K('F1'); await sleep(200); ok('version in the help window', await p.innerText('#ver2') === 'Image Markup ' + version);
await p.evaluate(() => document.getElementById('about').scrollIntoView()); await p.screenshot({ path: shots + '/3-help.png' }); await K('Escape');

// ---- pictures as items
const toast = re => p.waitForFunction(r => new RegExp(r).test(document.getElementById('toast').textContent), re, { timeout: 15000 }).then(() => true, () => false);
const count = async () => parseInt((await name()).split(' of ')[1]);
const sel1 = async () => { const b = p.locator('#ov rect[stroke-dasharray]'); return await b.count() === 1 ? b.boundingBox() : null; };
const px = (x, y) => p.evaluate(([x, y]) => [...document.getElementById('c').getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3), [x, y]);
await K('PageUp'); await sleep(700); ok('an image without edits is on screen', /^img 4/.test(await name()), await name());
await K('s'); await drag([400, 1000], [900, 1300]); await sleep(100); await p.screenshot({ path: shots + '/4-snip.png' });
await K('Control+c'); ok('copy part of an image', await toast('^Copied 500 × 300'), await p.innerText('#toast'));
ok('snipping is not an edit', !await p.locator('#strip button.ed[aria-current]').count());
await K('PageUp'); await sleep(700); const before = await count();
await K('Control+v'); await sleep(900);
let b1 = await sel1(); const scale = r.width / 2000;
ok('paste it onto another image at its own size', b1 && await count() === before && Math.abs(b1.width - 6 - 500 * scale) < 2 && Math.abs(b1.height - 6 - 300 * scale) < 2, JSON.stringify(b1));
const mid = await px(1000, 700); ok('the pasted picture is drawn', Math.abs(mid[0] - mid[2]) < 200 && String(mid) !== String(await px(100, 700)));
await p.check('#bdOn'); await p.evaluate(() => { const e = document.getElementById('bdC'); e.value = '#e5141e'; e.dispatchEvent(new Event('change')); }); await sleep(150);
ok('border', await red(1000, 600));
await drag([1250, 900], [1500, 1000]); await sleep(150); b1 = await sel1();
ok('a corner resizes it and keeps the proportions', b1 && b1.width - 6 > 600 * scale && Math.abs((b1.width - 6) / (b1.height - 6) - 5 / 3) < .03, JSON.stringify(b1));
await K('a'); await drag([300, 200], [900, 640]); await K('Escape'); await p.screenshot({ path: shots + '/5-picture.png' });
await K('v'); await click(1000, 800); await K('Control+c'); await sleep(400); await K('Control+v'); await sleep(500); await K('Control+a'); await sleep(100);
ok('copy the picture as an item', await picked() === 3, String(await picked()));
await K('Control+z');
await p.locator('#strip button').nth(6).click({ button: 'right' }); await p.click('#menu button'); ok('copy an image from the gallery', await toast('^Copied\\. '));
await click(200, 1400, { button: 'right' }); await p.screenshot({ path: shots + '/6-menu.png' }); await p.locator('#menu button', { hasText: 'Paste' }).first().click(); await sleep(1200); b1 = await sel1();
ok('a big picture shrinks to fit, from the menu', b1 && Math.abs(b1.width - 6 - 1600 * scale) < 2, JSON.stringify(b1));
await K('Delete'); await K('Control+Shift+V'); await sleep(1500);
ok('Ctrl+Shift+V adds a new image', await count() === before + 1 && /^Pasted image/.test(await name()), await name());

// ---- zoom
const zoomTo = async v => { await p.click('#pct'); await p.keyboard.type(v); await K('Enter'); await sleep(150); return p.inputValue('#pct'); };
ok('type a zoom level', await zoomTo('75') === '75%' && Math.abs((await p.locator('#c').boundingBox()).width - 1500) < 2);
ok('zoom limits', await zoomTo('5000') === '800%' && await zoomTo('1') === '5%' && await zoomTo('33,4%') === '33%');
await p.click('#pct'); await p.keyboard.type('60'); await K('Escape'); await sleep(100); ok('Esc cancels typing a zoom level', !p.isClosed() && await p.inputValue('#pct') === '33%');
await K('Control+1'); ok('Ctrl+1 is 100%', await p.inputValue('#pct') === '100%');
await p.click('#bFit'); await sleep(100); ok('Fit', Math.abs((await p.locator('#c').boundingBox()).width - r.width) < 2);

// ---- closing, and what is remembered
await K('l'); await drag([1500, 600], [1800, 600]);
await a.evaluate(({ dialog, BrowserWindow }) => { dialog.showMessageBoxSync = () => 0; BrowserWindow.getAllWindows()[0].close(); }); await sleep(500);
ok('closing with unsaved edits asks first', !p.isClosed());
await stop(a);
// Esc closes, and only asks when something would be lost
const session = async () => { const s = await start(photo); await s[0].evaluate(({ dialog }) => { globalThis.asked = 0; dialog.showMessageBoxSync = () => { globalThis.asked++; return 0; }; }); let gone = false; s[0].on('close', () => { gone = true; }); return [...s, () => gone]; };
const asked = () => a.evaluate(() => globalThis.asked);
const orange = () => p.locator('#strip button.ed[aria-current]').count();
let gone;
[a, p, gone] = await session(); await p.keyboard.press('a'); await K('Escape'); await sleep(1500); ok('Esc closes with nothing selected', gone());
[a, p, gone] = await session(); await K('r'); await drag([300, 300], [700, 600]); await K('Escape'); await sleep(500);
ok('the first Esc only deselects', !gone() && await picked() === 0);
await K('Escape'); await sleep(500); ok('the second Esc asks about an unsaved item', !gone() && await asked() === 1);
await p.mouse.click(...P(300, 450)); await K('Delete'); await sleep(100); ok('deleting the item clears the unsaved dot', await orange() === 0);
await K('l'); await drag([300, 800], [700, 800]); await K('Control+s'); await p.click('#sOk'); await toast('^Saved'); ok('saved', await orange() === 0);
await K('Escape'); await K('Control+z'); await sleep(100); ok('undone to the original counts as clean', await orange() === 0);
await K('l'); await drag([300, 1000], [700, 1000]); await sleep(100); ok('a different change after saving counts as unsaved', await orange() === 1);
await K('Delete'); await K('t'); await click(500, 500); await p.keyboard.type('Hi'); await K('Escape'); await K('Escape'); ok('Esc while typing keeps the app open', !gone() && await orange() === 1);
await K('Control+z'); await K('Escape'); await sleep(1500); ok('and Esc closes without asking once it is undone', gone());
[a, p] = await start(photo); await p.keyboard.press('a'); await sleep(100); ok('arrow is back to its default after reopening', await tips() === 'none,solid', await tips());
await stop(a);
ok('no errors in the app', !errors.length, errors.join(' | '));
fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
