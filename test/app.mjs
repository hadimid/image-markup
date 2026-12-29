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
await K('b'); await drag([300, 950], [900, 1300]); await K('v'); await K('Escape');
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

// ---- closing, and what is remembered
await K('l'); await drag([1500, 600], [1800, 600]);
await a.evaluate(({ dialog, BrowserWindow }) => { dialog.showMessageBoxSync = () => 0; BrowserWindow.getAllWindows()[0].close(); }); await sleep(500);
ok('closing with unsaved edits asks first', !p.isClosed());
await stop(a);
[a, p] = await start(photo); await p.keyboard.press('a'); await sleep(100); ok('arrow is back to its default after reopening', await tips() === 'none,solid', await tips());
await stop(a);
ok('no errors in the app', !errors.length, errors.join(' | '));
fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
