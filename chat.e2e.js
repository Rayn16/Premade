// Test of timers from chat pings (What's new 262): League-style chat lines drawn on the League share (time grey, sender
// blue, the enemy's name red, “used …” gold, as in Rayan's 2 Dec Yone game) start that enemy's timer on the strip with
// a blue chat letter; spam, a timer Auto enemy Flash started, “Garen R” and an old line start nothing; an ultimate
// starts with its cooldown; the timer goes to the game channel with who pinged it, a friend's comes back with its
// letter, the overlay's hover says who and when, and every line read is saved in Flash marks after the game.
// Needs playwright; run with NODE_PATH listing its node_modules:   NODE_PATH=/path/to/node_modules node chat.e2e.js
require('./site/join');
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert');
const { chromium } = require('playwright');

const SITE = path.join(__dirname, 'site');
const PORT = 8093, URL_ = `http://127.0.0.1:${PORT}/index.html?debug`;
http.createServer((req, res) => {
  const file = path.join(SITE, new URL(req.url, 'http://x').pathname);
  if (!file.startsWith(SITE + path.sep) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': { '.js': 'text/javascript', '.json': 'application/json', '.gz': 'application/gzip', '.wasm': 'application/wasm' }[path.extname(file)] || 'text/html' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1');

const DDATA = Object.fromEntries([['Ahri', 103], ['Garen', 86], ['LeeSin', 64], ['Zed', 238], ['Renekton', 58]].map(([id, key]) => [id, { id, key: String(key), name: id === 'LeeSin' ? 'Lee Sin' : id, info: { attack: 5, magic: 5 }, tags: ['Fighter'], stats: { attackrange: 175 } }]));
const PNG1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const ULT = (id, name, cd) => ({ data: { [id]: { id, passive: { name: 'P', image: { full: 'p.png' } }, spells: ['Q', 'W', 'E'].map((k) => ({ name: k, image: { full: k + '.png' }, cooldown: [5] })).concat({ name, image: { full: 'r.png' }, cooldown: cd }) } } });
const game = (over = {}) => ({
  inGame: true, phase: 'InProgress', mode: 'CLASSIC', t: 300, room: 'g0123456789a', result: '', events: [],
  me: { champ: 'Ahri', champName: 'Ahri', team: 'ORDER', dead: false, respawn: 0, hp: 1, speed: 330 },
  players: [['Rayan', 'ORDER', 'Ahri'], ['Inadequate', 'ORDER', 'Renekton'], ['Mid', 'CHAOS', 'Zed'], ['Jungle', 'CHAOS', 'LeeSin'], ['Top', 'CHAOS', 'Garen']]
    .map(([n, team, champ]) => ({ name: n + '#EUW', team, champ, champName: '', pos: '', lvl: 6, k: 0, d: 0, a: 0, cs: 10, items: [], spells: ['SummonerDot', 'SummonerFlash'] })),
  ...over,
});
// the desktop app as the page sees it; League's screen (1920x1080) draws window.chat, newest line at the bottom, as League's chat
function fakeApp() {
  const on = {};
  window.marks = {};
  window.chat = [];
  window.lpcClient = {
    version: '1.58.0', screens: async () => [], useScreen() {}, keys: async () => ({}), windowMode: async () => 'borderless', compact() {}, update() {}, notify() {},
    overlay(s) { this.lastOverlay = s; },
    on(name, fn) { (on[name] = on[name] || []).push(fn); },
    emit(name, v) { for (const fn of on[name] || []) fn(v); },
    flashMarks: async (what, name, data) => { if (what === 'save') { window.marks[name] = typeof data === 'string' ? data : data.byteLength; return true; } return what === 'list' ? [] : null; },
    lcu: async (m, p) => (p === '/lol-summoner/v1/current-summoner' ? { status: 200, data: { puuid: 'me-p', gameName: 'Rayan', tagLine: 'EUW' } }
      : /^\/lol-match-history\/v1\/products\/lol\/current-summoner\//.test(p) ? { status: 200, data: { games: { games: [{ gameId: 1, platformId: 'EUW1', gameDuration: 100 }] } } } : { status: 404, data: null }),
  };
  localStorage.setItem('lpc-setup', '1');
  localStorage.setItem('lpc-name', 'Rayan');
  localStorage.setItem('lpc-news', '9999');
  const cv = document.createElement('canvas');
  cv.width = 1920; cv.height = 1080;
  const g = cv.getContext('2d');
  setInterval(() => {
    g.fillStyle = '#2b3a48'; g.fillRect(0, 0, 1920, 1080);
    g.font = '13px Arial'; g.textBaseline = 'alphabetic';
    window.chat.slice(-8).reverse().forEach((parts, i) => {
      let x = 46;
      for (const [text, color] of parts) { g.fillStyle = color; g.fillText(text, x, 640 - i * 16); x += g.measureText(text).width; }
    });
  }, 50);
  navigator.mediaDevices.getDisplayMedia = async () => cv.captureStream(30);
}
// “04:58 Inadequate (Renekton): Zed used Flash” in League chat's colours
const ping = (time, who, champ, foe, what) => [[time + ' ', '#dcdcdc'], [`${who} (${champ}): `, '#5aa8ee'], [foe, '#ee4a4a'], [what ? ' used ' + what : ' R', '#e6b44c']];
const wait = (page, fn, arg, what, timeout = 15000) => page.waitForFunction(fn, arg, { timeout, polling: 100 }).catch(async (e) => { throw new Error(`waiting for ${what}: ${e.message}`); });

(async () => {
  const browser = await chromium.launch();
  try {
    const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const cors = { 'access-control-allow-origin': '*' };
    await c.route(/cdn\.jsdelivr\.net\/npm\/peerjs/, (r) => r.fulfill({ body: 'window.Peer = class { on() {} destroy() {} };', headers: { 'content-type': 'text/javascript', ...cors } }));
    await c.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await c.route(/ddragon\.leagueoflegends\.com/, (r) => {
      const u = r.request().url();
      if (u.endsWith('versions.json')) return r.fulfill({ json: ['1.1', '1.0'], headers: cors });
      if (u.endsWith('champion.json')) return r.fulfill({ json: { data: DDATA }, headers: cors });
      if (u.endsWith('summoner.json')) return r.fulfill({ json: { data: { SummonerFlash: { key: '4', cooldown: [300] }, SummonerDot: { key: '14', cooldown: [180] } } }, headers: cors });
      if (u.endsWith('champion/Garen.json')) return r.fulfill({ json: ULT('Garen', 'Demacian Justice', [120, 100, 80]), headers: cors });
      if (u.endsWith('champion/LeeSin.json')) return r.fulfill({ json: ULT('LeeSin', 'Dragon’s Rage', [110, 85, 60]), headers: cors });
      if (u.endsWith('champion/Zed.json')) return r.fulfill({ json: ULT('Zed', 'Death Mark', [120, 100, 80]), headers: cors });
      if (u.endsWith('.json')) return r.fulfill({ json: { data: {} }, headers: cors });
      r.fulfill({ body: PNG1, contentType: 'image/png', headers: cors });
    });
    await c.route(/\/riot\/api\/euw1\/lol\/spectator\/v5\/active-games\/by-summoner\/me-p$/, (r) => r.fulfill({ json: { gameId: 777, participants: [['me-p', 100, 103], ['ina-p', 100, 58], ['zed-p', 200, 238], ['lee-p', 200, 64], ['garen-p', 200, 86]].map(([puuid, teamId, championId]) => ({ puuid, teamId, championId, spell1Id: 4, spell2Id: 14, perks: { perkIds: [] } })) }, headers: cors }));
    const sent = [];
    let sock = null;
    await c.routeWebSocket(/\/game\?/, (ws) => { sock = ws; ws.onMessage((m) => sent.push(JSON.parse(m))); });
    await c.addInitScript(() => localStorage.setItem('lpc-opts', JSON.stringify({ denoise: false, compact: false, autoRoom: false, foeTimers: true, flashAuto: true, chatPings: true })));
    await c.addInitScript(fakeApp);
    const page = await c.newPage();
    page.on('pageerror', (e) => console.log('page error:', e.message));
    page.on('console', (m) => m.type() === 'warning' && console.log('warn:', m.text()));
    await page.goto(URL_);
    assert.strictEqual(await page.evaluate(() => !document.getElementById('optChatPings').closest('label').hidden && document.getElementById('optChatPings').checked), true, 'the tick under Enemy spell strip, on');
    const emit = (g) => page.evaluate((d) => lpcClient.emit('league', d), g);
    await emit(game());
    await wait(page, () => lpc.chat() && lpc.chat().s, null, 'the chat reader on League’s screen', 30000).catch(async (e) => { console.log(await page.evaluate(() => JSON.stringify({ c: lpc.chat(), f: lpc.flash().on, fl: !!lpc.flash().fl }))); throw e; });
    assert.strictEqual(await page.evaluate(() => lpc.chat().ocr), false, 'Tesseract not loaded before a ping-shaped line');
    for (let i = 0; i < 100 && !sock; i++) await page.waitForTimeout(200);
    assert(sock, 'the game channel open');
    await wait(page, () => (lpcClient.lastOverlay.strip || []).length === 3 && lpcClient.lastOverlay.strip.every((r) => r.spells.length === 3), null, 'the enemy strip with ultimates');
    const spell = (k) => page.evaluate((k) => lpcClient.lastOverlay.strip.flatMap((r) => r.spells).find((x) => x.k === k), k);
    const lines = () => page.evaluate(() => lpc.chat().lines);
    const add = async (...p) => { await emit(game()); await page.evaluate((p) => window.chat.push(p), p); }; // League's clock back at 5:00, as its live data says it every second

    // 1: a teammate's ping starts Zed's Flash from the line's time, with a blue I
    await add(...ping('04:58', 'Inadequate', 'Renekton', 'Zed', 'Flash'));
    await wait(page, () => { const x = lpcClient.lastOverlay.strip.flatMap((r) => r.spells).find((y) => y.k === 'flash:Zed'); return x && x.left > 0; }, null, 'Zed’s Flash from chat', 30000).catch(async (e) => { console.log(JSON.stringify(await page.evaluate(() => ({ c: lpc.chat(), f: lpcClient.lastOverlay.strip.flatMap((r) => r.spells).find((y) => y.k === 'flash:Zed') })))); throw e; });
    let z = await spell('flash:Zed');
    assert(z.chat === 298 && z.by === 'I' && z.who === 'Inadequate' && !z.auto && z.left >= 290 && z.left <= 298, `from 04:58, Inadequate's letter: ${JSON.stringify(z)}`);
    assert.strictEqual(await page.evaluate(() => lpc.chat().ocr), true, 'Tesseract loaded at the first line');
    for (let i = 0; i < 20 && !sent.some((m) => m.k === 'flash:Zed'); i++) await page.waitForTimeout(100);
    const zs = sent.find((m) => m.k === 'flash:Zed');
    assert(zs && zs.chat === 298 && zs.by === 'Inadequate' && !zs.auto && zs.end === 598, `to Premade friends in the game, with who pinged it: ${JSON.stringify(zs)}`);
    // 2: spam: the same ping again, nothing changes
    const end0 = await page.evaluate(() => lpc.chat().lines.length);
    await add(...ping('04:59', 'Inadequate', 'Renekton', 'Zed', 'Flash'));
    await page.evaluate(() => lpc.chatPing({ clock: 299, k: 'flash:Zed', who: 'Inadequate' })).then((d) => assert.strictEqual(d, 'already running', 'a later ping of a running timer'));
    await page.waitForTimeout(1500);
    z = await spell('flash:Zed');
    assert(z.chat === 298 && sent.filter((m) => m.k === 'flash:Zed').length === 1, `spam: nothing reset or sent again: ${JSON.stringify(z)}`);
    // 3: Auto enemy Flash started Lee Sin's: his chat ping changes nothing
    await page.evaluate(() => { const t = performance.now() - 1000; lpc.flashLight({ id: 1, t, xb: 133, yb: 69, xt: 110, yt: 14, len: 60, wide: 3.59, glowHi: 0.46, n: 2, busy: 0, ingame: true, self: false, p: 4, peak: 139.5, late: 0.09, later: 0.09, arr: { red: 36, blue: 0, green: 0 } }, [{ id: 'LeeSin', name: 'LeeSin', trail: [{ x: 0.5, y: 0.5, t: t - 200 }, { x: 0.53, y: 0.5, t }] }], []); });
    await wait(page, () => { const x = lpcClient.lastOverlay.strip.flatMap((r) => r.spells).find((y) => y.k === 'flash:LeeSin'); return x && x.auto; }, null, 'Lee Sin’s auto Flash');
    const n3 = (await lines()).length;
    await add(...ping('05:00', 'Rayan', 'Ahri', 'Lee Sin', 'Flash'));
    await wait(page, (n) => lpc.chat().lines.some((l, i) => i >= n && l.k === 'flash:LeeSin'), n3, 'Lee Sin’s ping read', 20000);
    const lee = await spell('flash:LeeSin');
    assert(lee.auto && lee.by === 'A' && !(lee.chat >= 0), `the auto timer kept: ${JSON.stringify(lee)}`);
    assert.strictEqual((await lines()).find((l) => l.k === 'flash:LeeSin').did, 'already running', 'and the chat line said why');
    // 4: an ultimate, from its cooldown at their level; “Garen R” without “used” starts nothing
    await add(...ping('05:00', 'Rayan', 'Ahri', 'Garen', 'R - Demacian Justice'));
    await wait(page, () => { const x = lpcClient.lastOverlay.strip.flatMap((r) => r.spells).find((y) => y.k === 'r:Garen'); return x && x.left > 0; }, null, 'Garen’s ultimate from chat', 20000);
    const gr = await spell('r:Garen');
    assert(gr.chat === 300 && gr.by === 'R' && gr.left > 110 && gr.left <= 120, `Garen's ultimate, 120 s at level 6, from 05:00: ${JSON.stringify(gr)}`);
    await add(...ping('05:01', 'Inadequate', 'Renekton', 'Zed'));
    // 5: an old line (shown again when chat opens) starts nothing
    await add(...ping('03:00', 'Inadequate', 'Renekton', 'Zed', 'Ignite'));
    await wait(page, () => lpc.chat().lines.some((l) => l.clock === 180), null, 'the old line read', 20000);
    await page.waitForTimeout(1500);
    const ls = await lines();
    assert.strictEqual(ls.find((l) => l.clock === 180).did, ls.find((l) => l.clock === 180).k ? 'old line' : 'no match', 'the old line said why');
    assert(!(await spell('sp14:Zed')).left && !(await spell('r:Zed')).left, `nothing for the old line or “Zed R”: ${JSON.stringify(ls)}`);
    assert(!ls.some((l) => l.k === 'r:Zed'), `“Zed R” isn't an ultimate used: ${JSON.stringify(ls.filter((l) => l.clock === 301))}`);
    // 6: a friend's chat timer through the game channel: their letter, blue
    sock.send(JSON.stringify({ t: 'timer', g: 'g0123456789a', k: 'sp14:Garen', end: 480, by: 'Kai', chat: 300 }));
    await wait(page, () => { const x = lpcClient.lastOverlay.strip.flatMap((r) => r.spells).find((y) => y.k === 'sp14:Garen'); return x && x.left > 0; }, null, 'the friend’s timer');
    const kai = await spell('sp14:Garen');
    assert(kai.chat === 300 && kai.by === 'K' && kai.who === 'Kai', `a friend's chat ping: ${JSON.stringify(kai)}`);
    // 7: the overlay: the blue letter and its hover
    const o = await page.evaluate(() => lpcClient.lastOverlay), p = await browser.newPage({ viewport: { width: 420, height: 260 } });
    await p.route(/ddragon\.leagueoflegends\.com/, (r) => r.fulfill({ body: PNG1, contentType: 'image/png' }));
    await p.addInitScript(() => { window.lpcClient = { on: (n, fn) => { window.fire = fn; }, overlayDone() {} }; });
    await p.goto(`http://127.0.0.1:${PORT}/overlay.html`);
    await p.evaluate((s) => { document.body.style.background = '#1d2b25'; window.fire({ ...s, board: null, parts: null }); }, o);
    await p.waitForTimeout(500);
    const hov = await p.evaluate(() => [...document.querySelectorAll('.strip button')].filter((b) => b.querySelector('.by.chat')).map((b) => [b.querySelector('.by').textContent, b.title, getComputedStyle(b.querySelector('.by')).color]));
    assert.deepStrictEqual(hov[0], ['I', 'Inadequate pinged it in chat at 04:58. Click to turn it off', 'rgb(96, 172, 240)'], JSON.stringify(hov));
    assert.strictEqual(hov.length, 3, `Zed's Flash, Garen's ultimate and Kai's: ${JSON.stringify(hov)}`);
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'chat-strip.png') });
    await p.close();
    // a click turns it off, for everyone
    await page.evaluate(() => lpcClient.emit('overlay-moved', { prog: { id: 'strip', go: 'flash:Zed' } }));
    await wait(page, () => !lpcClient.lastOverlay.strip.flatMap((r) => r.spells).find((y) => y.k === 'flash:Zed').left, null, 'Zed’s Flash off');
    for (let i = 0; i < 20 && !sent.some((m) => m.k === 'flash:Zed' && !m.end); i++) await page.waitForTimeout(100);
    assert(sent.some((m) => m.k === 'flash:Zed' && m.end === 0), 'off for friends too');
    // the game ends: every line read saved in Flash marks, the reader gone
    await emit({ inGame: false, phase: 'EndOfGame' });
    await wait(page, () => Object.keys(marks).some((n) => / chat\.json$/.test(n)), null, 'the chat lines saved', 10000);
    const name = await page.evaluate(() => Object.keys(marks).find((n) => / chat\.json$/.test(n)));
    assert(/^Game \d{4}-\d\d-\d\d \d\d-\d\d-\d\d Ahri chat\.json$/.test(name) && /^Game [\w .()'&-]+\.(json|jpg)$/.test(name), name);
    const saved = JSON.parse(await page.evaluate((n) => marks[n], name));
    assert(saved.lines.some((l) => l.k === 'flash:Zed' && l.did === 'started') && saved.lines.every((l) => typeof l.read === 'string' && /chat \d+\.jpg$/.test(l.pic)), JSON.stringify(saved));
    assert(!Array.isArray(saved.lights), 'not a Flash check file');
    await wait(page, (n) => Object.keys(marks).some((k) => k === n.replace('.json', ' 1.jpg')), name, 'the first line’s picture');
    assert.strictEqual(await page.evaluate(() => lpc.chat()), null, 'the reader ended with the game');
    if (process.env.VERBOSE) console.log(saved.lines.map((l) => `${l.clock} ${l.k || '-'} ${l.did} | ${l.read}`).join('\n'));
    console.log(`chat pings: ${saved.lines.length} lines read; Zed's Flash from 04:58 with a blue I, spam and Auto Flash's kept, Garen's ultimate, “Zed R” and an old line ignored, a friend's K, hover, off for everyone, saved in Flash marks`);
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  }
  await browser.close();
  process.exit(process.exitCode || 0);
})();
