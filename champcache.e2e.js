// Pregame's asks of our server (What's new 270), in Chromium with its cache on disk and a real local server for
// /riot/champ (Playwright turns the browser's cache off once a page has a route, so there are none here). Pregame open
// for 33 minutes asks for each champion once, not every 10 minutes; a restart asks for none; an answer of 500 isn't
// kept (Cloudflare sends it as no-store, seen while our server was down; without that the browser would keep it); the next half day asks for each once more.
//   NODE_PATH=/path/to/node_modules node champcache.e2e.js
require('./site/join');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), assert = require('assert');
const { chromium } = require('playwright');
const SITE = path.join(__dirname, 'site');
const ROLES = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'], TAGS = ['Fighter', 'Tank', 'Mage', 'Marksman', 'Support'];
const CH = Array.from({ length: 60 }, (_, i) => ({ key: i + 1, role: ROLES[i % 5], tag: TAGS[i % 5] }));
const DDATA = Object.fromEntries(CH.map(({ key, tag }) => [`Champ${key}`, { id: `Champ${key}`, key: String(key), name: `Champ ${key}`, tags: [tag], info: { attack: 5, magic: 5 }, stats: { attackrange: 125 } }]));
const SUM = { p: '16.23', c: Object.fromEntries(CH.map(({ key, role }) => [key, { [role]: [100, 50] }])), old: null, today: 5, total: 999, at: 0 };
const champ = (role) => ({ patch: '16.23', role, roles: {}, games: Array.from({ length: 20 }, (_, i) => ({ p: '16.23', t: 1000 + i, w: i % 2, o: null, g: 0, s: [4, 14], rn: null, b: [], k: null })) });

let asks = [], bad = null; // asks: the champion and role of each /riot/champ; bad: the first one, which answers 500 once
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), out = (code, j) => { r.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': code === 500 ? 'private, max-age=0, no-store' : 'max-age=0' }); r.end(JSON.stringify(j)); };
  if (u.pathname === '/riot/summary') return out(200, SUM);
  if (u.pathname !== '/riot/champ') return out(404, {});
  const k = `${u.searchParams.get('c')}/${u.searchParams.get('r')}`;
  asks.push(k);
  if (!bad) { bad = k; return out(500, {}); }
  out(200, champ(u.searchParams.get('r')));
}).listen(9124, '127.0.0.1');
http.createServer((q, r) => {
  const f = path.join(SITE, new URL(q.url, 'http://x').pathname);
  if (!f.startsWith(SITE + path.sep) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' });
  fs.createReadStream(f).pipe(r);
}).listen(8124, '127.0.0.1');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'champcache-'));
let ctx;
async function open(at) { // Premade started at a time, on Pregame
  ctx = await chromium.launchPersistentContext(dir, { args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  await ctx.clock.install({ time: new Date(at) });
  await ctx.addInitScript((data) => {
    localStorage.setItem('lpc-setup', '1'); localStorage.setItem('lpc-name', 'Rayan'); localStorage.setItem('lpc-news', '9999');
    window.lpcClient = { version: '1.59.0', screens: async () => [], useScreen() {}, keys: async () => ({}), windowMode: async () => 'borderless', compact() {}, update() {}, overlay() {}, front() {}, on() {}, lcu: async () => ({ status: 0, data: null }) };
    const real = window.fetch;
    window.fetch = (u, o) => (!/ddragon/.test(String(u)) ? real(u, o) : Promise.resolve(Response.json(/versions\.json/.test(u) ? ['16.23.1'] : { data: /\/champion\.json/.test(u) ? data : {} })));
  }, DDATA);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => { console.log('page error:', e.message); process.exitCode = 1; });
  await p.goto('http://127.0.0.1:8124/index.html?peer=127.0.0.1:9124&debug');
  if (!(await p.isVisible('.nav[data-view="pregame"]'))) await p.click('#leagueNav');
  await p.click('.nav[data-view="pregame"]');
  await p.waitForSelector('#tdBox', { timeout: 10000 });
  await settle(p);
  return p;
}
async function settle(p) { // until no new ask for a second
  for (let n = -1; n !== asks.length;) { n = asks.length; for (let i = 0; i < 5; i++) { await p.clock.runFor(1000); await new Promise((r) => setTimeout(r, 200)); } }
}
(async () => {
  try {
    let p = await open('2026-12-26T13:00:00Z');
    const all = new Set(asks), n = asks.length;
    assert(n >= 20, `Pregame asked for ${n}`);
    assert.strictEqual(all.size, n, 'each once');
    asks = [];
    for (let i = 0; i < 3; i++) { await p.clock.fastForward(11 * 60000); await settle(p); }
    assert.deepStrictEqual(asks, [bad], '33 minutes on, only the one that failed is asked again');
    await ctx.close();
    asks = [];
    p = await open('2026-12-26T13:40:00Z');
    assert.deepStrictEqual(asks, [], 'none after a restart');
    await p.clock.fastForward(11 * 3600000);
    await settle(p);
    assert.deepStrictEqual([...asks].sort(), [...all].sort(), 'each once in the next half day');
    console.log(`champcache: all passed (${n} champions)`);
  } catch (e) { console.error(e); process.exitCode = 1; } finally { if (ctx) await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(); }
})();
