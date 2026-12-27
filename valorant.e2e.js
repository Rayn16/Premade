// Test of Valorant clips (What's new 266, app 1.59): Valorant's window in front (the app's frontApp says val) keeps the
// screen recording with Clip anywhere off, shows Valorant in the menu from then on, and the clip key saves
// "Valorant clip HH-MM" onto the Valorant page, not League's Clips page. Before 266 nothing recorded outside League.
//   NODE_PATH=/path/to/node_modules node valorant.e2e.js
require('./site/join');
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert');
const { chromium } = require('playwright');

const SITE = path.join(__dirname, 'site'), PORT = 8097;
http.createServer((req, res) => {
  const file = path.join(SITE, new URL(req.url, 'http://x').pathname);
  if (!file.startsWith(SITE + path.sep) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': { '.js': 'text/javascript', '.wasm': 'application/wasm', '.gz': 'application/gzip' }[path.extname(file)] || 'text/html' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1');

// the desktop app as far as clips and frontApp go; window.front is the window in front, window.saved the clips folder
function fakeApp() {
  const cv = document.createElement('canvas');
  cv.width = 640; cv.height = 360;
  const g = cv.getContext('2d');
  let t = 0;
  setInterval(() => { g.fillStyle = `hsl(${(t += 7) % 360} 60% 40%)`; g.fillRect(0, 0, 640, 360); }, 100);
  navigator.mediaDevices.getDisplayMedia = async () => cv.captureStream(10);
  window.front = { full: false, mine: false, hid: false };
  window.saved = [];
  const on = {};
  window.lpcClient = {
    version: '1.59.0', screens: async () => [{ id: '1', main: true, thumb: '' }], useScreen() {}, keys: async () => ({}), compact() {}, windowMode: async () => 'borderless',
    update() {}, discord() {}, ducking: async () => 3, soundSettings() {}, attenuate() {}, overlay() {}, notify() {},
    clip: async (data, pic, like, stem) => { const name = `${stem}.webm`; window.saved.push({ name, at: Date.now(), size: data.length, pic: '' }); return name; },
    clips: async () => [...window.saved], clipsClean: async () => [], clipReel: async () => '', clipCopy: async () => true, frontApp: async () => window.front,
    on(name, fn) { (on[name] = on[name] || []).push(fn); },
  };
  localStorage.setItem('lpc-setup', '1');
  localStorage.setItem('lpc-name', 'Rayan');
  localStorage.setItem('lpc-news', '9999');
  localStorage.setItem('lpc-opts', JSON.stringify({ clips: true, clipsAll: false, clipVoice: false, autoShare: false, denoise: false }));
}
const wait = (page, fn, what, timeout = 15000) => page.waitForFunction(fn, null, { timeout, polling: 200 }).catch((e) => { throw new Error(`waiting for ${what}: ${e.message}`); });

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const ctx = await browser.newContext();
    await ctx.route(/fonts\.(googleapis|gstatic)\.com|ddragon\.leagueoflegends\.com|workers\.dev|github\.io|jsdelivr/, (r) => r.abort());
    await ctx.addInitScript(fakeApp);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('page error:', e.message));
    await page.goto(`http://127.0.0.1:${PORT}/index.html?debug`);
    await wait(page, () => window.lpc, 'the page');
    // no Valorant yet: nothing records (Clip anywhere is off) and the menu has no Valorant
    await page.waitForTimeout(6000);
    assert(!(await page.evaluate(() => lpc.clips().on)), 'nothing records outside League with Clip anywhere off');
    assert(!(await page.isVisible('.rail .nav[data-view="val"]')), 'no Valorant in the menu on a PC where it never ran');
    // Valorant's window in front: the recording starts and Valorant shows in the menu
    await page.evaluate(() => { window.front = { full: true, mine: false, hid: true, val: true }; });
    await wait(page, () => lpc.clips().on && lpc.clips().parts > 2, 'the recording while Valorant is open');
    assert(await page.isVisible('.rail .nav[data-view="val"]'), 'Valorant in the menu once it has run');
    console.log('Valorant: its window in front records the screen and shows Valorant in the menu');
    // the clip key saves "Valorant clip HH-MM", listed on the Valorant page and not on League's Clips page
    await page.evaluate(() => lpc.saveClip('key'));
    await wait(page, () => window.saved.length === 1, 'the clip saved');
    assert.match(await page.evaluate(() => window.saved[0].name), /^Valorant clip \d\d-\d\d\.webm$/);
    await page.click('.rail .nav[data-view="val"]');
    await wait(page, () => document.querySelectorAll('#valGrid .cgame .clip').length === 1, 'the clip on the Valorant page');
    assert.match(await page.textContent('#valGrid .cgame .cgwho b'), /^Valorant$/);
    assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#clipGrid .clip').length), 0, 'not on League’s Clips page');
    assert.strictEqual(await page.textContent('#valNote'), '');
    if (process.env.SHOT) { await page.click('#valGrid .cghead'); await page.waitForTimeout(500); await page.screenshot({ path: process.env.SHOT }); }
    console.log('Valorant: the clip key saves a Valorant clip onto the Valorant page only');
    // Valorant gone for 10 minutes: the recording stops, Valorant stays in the menu
    await page.evaluate(() => { window.front = { full: false, mine: false, hid: false }; const now = performance.now.bind(performance); performance.now = () => now() + 601e3; });
    await wait(page, () => !lpc.clips().on, 'the recording stopped after Valorant');
    assert(await page.isVisible('.rail .nav[data-view="val"]'), 'Valorant stays in the menu');
    console.log('Valorant: the recording stops 10 minutes after Valorant was last in front');
    console.log('valorant.e2e: all passed');
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  } finally {
    await browser.close();
    process.exit();
  }
})();
