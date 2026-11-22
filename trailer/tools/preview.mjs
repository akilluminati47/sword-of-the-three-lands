// A quick look at shots before filming them: runs each shot's setup and ticks like capture.mjs, but screenshots only
// every Nth frame (small), for a contact sheet in sheets/<shot>_pv.jpg.
//   node tools/preview.mjs [every=20] shot ...
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHOTS, HARNESS } from './shots.mjs';

const require = createRequire(import.meta.url);
const puppeteer = require('C:/Users/Mini PC/AppData/Local/npm-cache/_npx/702923228c2ce1e6/node_modules/puppeteer-core');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.GAME || 'http://localhost:8361';
let args = process.argv.slice(2), every = 20;
if (/^\d+$/.test(args[0] || '')) every = +args.shift();
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', `--window-size=${process.env.PW || 640},${process.env.PH || 360}`],
  defaultViewport: { width: +(process.env.PW || 640), height: +(process.env.PH || 360), deviceScaleFactor: 1 },
  protocolTimeout: 600000,
});
for (const shot of SHOTS) {
  if (!args.includes(shot.name)) continue;
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log(`  [${shot.name}] page error: ${e.message}`));
  for (let tries = 0; ; tries++) {
    try {
      await page.goto(`${BASE}/${shot.query || '?seed=4242&skip'}`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__game && document.getElementById('loading').classList.contains('hidden'), { timeout: 60000 });
      break;
    } catch (e) { if (tries >= 2) throw e; }
  }
  await page.evaluate(HARNESS);
  if (!shot.hud) await page.evaluate(() => window.noHud());
  if (shot.setup) await page.evaluate(shot.setup);
  const dir = path.join(ROOT, 'footage', `_pv_${shot.name}`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  let k = 0;
  for (let i = 0; i < shot.frames; i++) {
    await page.evaluate(`${shot.tick ? `(${shot.tick.toString()})(${i}, ${shot.frames});` : ''} if (window.__pipNear) window.__pipNear(); window.__game.step(window.__steps ?? 2);`);
    if (i % every === 0) await page.screenshot({ path: path.join(dir, `${String(k++).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 80 });
  }
  const cols = Math.min(6, k);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, '%03d.jpg'), '-vf', `scale=320:-1,tile=${cols}x${Math.ceil(k / cols)}`, '-frames:v', '1', path.join(ROOT, 'sheets', `${shot.name}_pv.jpg`)]);
  console.log(`${shot.name}: ${k} frames -> sheets/${shot.name}_pv.jpg`);
  await page.close();
}
await browser.close();
