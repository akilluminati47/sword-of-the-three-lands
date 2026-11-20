// Stills for checking the game by eye: loads it in headless Chrome, runs the shared harness, then a setup script, and
// saves one PNG per `shots` entry the script leaves on window.__stills (each a function that sets the view).
//   node tools/still.mjs <setup.js> <out-prefix> [query]
// The setup script runs in the page; it can push functions onto window.__stills = [...] (each renders a view).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { HARNESS } from './shots.mjs';

const require = createRequire(import.meta.url);
const puppeteer = require('C:/Users/Mini PC/AppData/Local/npm-cache/_npx/702923228c2ce1e6/node_modules/puppeteer-core');
const BASE = process.env.GAME || 'http://localhost:8361';
const [setupFile, out, query = '?seed=4242&skip'] = process.argv.slice(2);
const W = +(process.env.W || 960), H = +(process.env.H || 540);

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--autoplay-policy=no-user-gesture-required', `--window-size=${W},${H}`],
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
  protocolTimeout: 600000,
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log(`page error: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('[still]')) console.log(`console: ${m.text()}`); });
await page.goto(`${BASE}/${query}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__game && document.getElementById('loading').classList.contains('hidden'), { timeout: 60000 });
await page.evaluate(HARNESS);
const res = await page.evaluate(fs.readFileSync(setupFile, 'utf8'));
if (res !== undefined) console.log('setup:', typeof res === 'string' ? res : JSON.stringify(res));
const n = await page.evaluate(() => (window.__stills || []).length);
for (let i = 0; i < n; i++) {
  const note = await page.evaluate(async (k) => { const r = await window.__stills[k](); return r === undefined ? '' : String(r); }, i);
  const file = `${out}-${i}.png`;
  await page.screenshot({ path: file, type: 'png' });
  console.log(file, note);
}
await browser.close();
