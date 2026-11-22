// Gameplay footage for the reel: drives Sword of the Three Lands frame by frame in headless Chrome (the game's own
// __game.step, its real-time loop switched off), screenshots every frame (the WebGL view and the HTML HUD together),
// then ffmpeg makes each shot an MP4 in assets/clips/.
//   node tools/capture.mjs [shot ...]     (the dev server must be up: serve.py)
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
const W = 1920, H = 1080, FPS = 30;
const only = process.argv.slice(2);

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--autoplay-policy=no-user-gesture-required', `--window-size=${W},${H}`],
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
  protocolTimeout: 600000,
});
for (const shot of SHOTS) {
  if (only.length && !only.includes(shot.name)) continue;
  const t0 = Date.now();
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log(`  [${shot.name}] page error: ${e.message}`));
  let ok = false;
  for (let tries = 0; tries < 5 && !ok; tries++) {   // (a load can stall now and then: try again, then move on)
    try {
      await page.goto(`${BASE}/${shot.query || '?seed=4242&skip'}`, { waitUntil: 'load', timeout: 120000 });
      await page.waitForFunction(() => window.__game && document.getElementById('loading').classList.contains('hidden'), { timeout: 120000 });
      ok = true;
    } catch (e) { console.log(`  [${shot.name}] load stalled (${tries + 1})`); }
  }
  if (!ok) { console.log(`  [${shot.name}] SKIPPED: never loaded`); await page.close(); continue; }
  await page.evaluate(HARNESS);
  if (!shot.hud) await page.evaluate(() => window.noHud());
  if (shot.setup) await page.evaluate(shot.setup);
  const dir = path.join(ROOT, 'footage', shot.name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < shot.frames; i++) {
    await page.evaluate(`${shot.tick ? `(${shot.tick.toString()})(${i}, ${shot.frames});` : ''} if (window.__pipNear) window.__pipNear(); window.__game.step(window.__steps ?? 2);`);
    await page.screenshot({ path: path.join(dir, `${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 90 });
  }
  await page.close();
  const out = path.join(ROOT, 'assets', 'clips', `${shot.name}.mp4`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, '%04d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-preset', 'medium', '-movflags', '+faststart', out]);
  console.log(`${shot.name}: ${shot.frames} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s -> ${path.relative(ROOT, out)}`);
}
await browser.close();
