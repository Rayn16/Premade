// Test of the in-game helpers in site/index.html and site/overlay.html, in headless Chromium with a stand-in for the
// desktop app 1.13 (window.lpcClient) and League's client: the tips for your lane while you're dead (on the overlay and
// the Game page), what to buy next against the other team, your team's chance to win at the end of the timers line,
// the overlay drawing them in their places, the chance to win popping up beside League's surrender vote box when it
// shows on the shared screen, and a teammate's screen while you're dead, with three players in a room on
// a local PeerServer: Ana lends theirs once they turn it on, Ben on Ana's team watches it while dead, and Cat on the
// other team never gets it, even by asking.
// Needs the npm packages peer@1.0.2, peerjs@1.5.4 and playwright; run with NODE_PATH listing their node_modules:
//   NODE_PATH=/path/to/node_modules:$(npm root -g) node ingame.e2e.js        (SHOTS=folder saves screenshots)
require('./site/join');
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert');
const { PeerServer } = require('peer');
const { chromium } = require('playwright');
const openPage = async (p, v) => { if (!(await p.isVisible(`.nav[data-view="${v}"]`))) await p.click('#leagueNav'); await p.click(`.nav[data-view="${v}"]`); }; // the sidebar shows Premade's or League's list (What's new 178): swap it if the page isn't on it

const SITE = path.join(__dirname, 'site');
const PORT = 8086, PEER = 9006;
const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const PEERJS = fs.readFileSync(require.resolve('peerjs/dist/peerjs.min.js'));
const shot = (pg, name) => process.env.SHOTS && pg.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });

PeerServer({ host: '127.0.0.1', port: PEER, path: '/' });
http.createServer((req, res) => {
  const file = path.join(SITE, new URL(req.url, 'http://x').pathname);
  if (!file.startsWith(SITE + path.sep) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': { '.js': 'text/javascript', '.png': 'image/png' }[path.extname(file)] || 'text/html' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1');

// ---- Data Dragon: champions [id, key, attack, magic, tags, range]; items with the stats, tags and text the page reads
const CHAMPS = [['Ahri', 103, 3, 8, 'Mage Assassin', 550], ['Zed', 238, 9, 1, 'Assassin', 125], ['Talon', 91, 9, 1, 'Assassin', 125], ['Garen', 86, 7, 1, 'Fighter Tank', 175],
  ['Jinx', 222, 9, 2, 'Marksman', 525], ['Lux', 99, 2, 9, 'Mage Support', 550], ['Syndra', 134, 2, 9, 'Mage', 550], ['Aatrox', 266, 8, 3, 'Fighter', 175],
  ['Vladimir', 8, 2, 8, 'Mage', 450], ['Soraka', 16, 2, 7, 'Support', 550]];
const DDATA = Object.fromEntries(CHAMPS.map(([id, key, attack, magic, tags, range]) => [id, { id, key: String(key), name: id, info: { attack, magic }, tags: tags.split(' '), stats: { attackrange: range } }]));
const ITEM = (name, total, x = {}) => ({ name, gold: { total }, tags: [], maps: { 11: true }, ...x });
const ITEMS = { data: {
  1056: ITEM('Doran’s Ring', 400), 2003: ITEM('Health Potion', 50, { tags: ['Consumable'] }), 9001: ITEM('A thousand gold', 1000),
  6655: ITEM('Luden’s Companion', 2750, { stats: { FlatMagicDamageMod: 90 }, tags: ['SpellDamage', 'MagicPenetration'] }),
  3020: ITEM('Sorcerer’s Shoes', 1100, { tags: ['Boots', 'MagicPenetration'] }), 3175: ITEM('Spellslinger’s Shoes', 1100, { from: ['3020'], tags: ['MagicPenetration'] }), // tier 3, with no Boots tag (as Gunmetal Greaves)
  3089: ITEM('Rabadon’s Deathcap', 3600, { stats: { FlatMagicDamageMod: 130 }, tags: ['SpellDamage'] }),
  3157: ITEM('Zhonya’s Hourglass', 3250, { stats: { FlatMagicDamageMod: 105, FlatArmorMod: 50 }, tags: ['SpellDamage', 'Armor', 'Active'] }),
  3102: ITEM('Banshee’s Veil', 3000, { stats: { FlatMagicDamageMod: 105, FlatSpellBlockMod: 40 }, tags: ['SpellDamage', 'SpellBlock'] }),
  3165: ITEM('Morellonomicon', 2950, { stats: { FlatMagicDamageMod: 75 }, tags: ['SpellDamage'], description: '<mainText>Magic damage applies <keyword>Grievous Wounds</keyword>.</mainText>' }),
  3142: ITEM('Youmuu’s Ghostblade', 2800, { stats: { FlatPhysicalDamageMod: 55 }, tags: ['Damage', 'ArmorPenetration'] }),
  6691: ITEM('Duskblade', 3100, { stats: { FlatPhysicalDamageMod: 60 }, tags: ['Damage', 'ArmorPenetration'] }),
} };
// Riot's tips (allytips, enemytips) in a champion's own file
const TIPS = { Ahri: [['Use Charm to set up your combos.'], []], Zed: [[], ['Stay away from the shadows.', 'Zhonya’s Hourglass stops Death Mark.']] };
const champFull = (id) => ({ data: { [id]: { id, allytips: (TIPS[id] || [[]])[0], enemytips: (TIPS[id] || [[], []])[1] } } });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

// our server's high elo games of Ahri in the middle (server/worker.js /riot/champ): 40, 20 of them against Zed (8
// won, 150 gold behind and 5 CS ahead at 10 minutes). Each starts Doran's Ring, Luden's and Sorcerer's Shoes; in 30
// Rabadon's then Zhonya's and then Banshee's Veil or Morellonomicon (15 each), in 10 Zhonya's then Rabadon's.
const AHRI = { patch: '16.20', role: 'MIDDLE', roles: { MIDDLE: [40, 20] }, games: Array.from({ length: 40 }, (_, i) => ({
  p: '16.20', t: 7000 + i, w: +(i < 8 || (i >= 20 && i < 32)), o: i < 20 ? 238 : 99, g: i < 20 ? -150 : 100, s: [4, 14], rn: null, k: null, x: null, l: [i < 20 ? 5 : 0, 100],
  b: [[10, 1056], [10, 2003], [600, 6655], [700, 3020], ...(i < 30 ? [[1200, 3089], [1500, 3157], [1800, i % 2 ? 3102 : 3165]] : [[1200, 3157], [1500, 3089]])],
})) };

// The desktop app 1.13 as the page sees it (client/preload.js), with League's client knowing you as Rayan when lcu;
// the shared screen: a canvas of one colour, with a pixel that flips so frames keep coming
function fakeApp([lcu, colour]) {
  const on = {};
  window.lpcClient = {
    version: '1.13.0', screens: async () => [{ id: 'screen:1:0', main: true }], captureSource: async () => true, useScreen() {}, keys: async () => ({}), windowMode: async () => 'borderless', compact() {}, update() {},
    overlay(s) { this.lastOverlay = s; },
    on(name, fn) { (on[name] = on[name] || []).push(fn); },
    emit(name, v) { for (const fn of on[name] || []) fn(v); },
    // remote control: Windows' box says allow or not, or stays open ('wait') till answer(); controlStop closes it as
    // Don't allow, as the app does, unless Allow was pressed first (late)
    allow: true, stopped: 0, control(name) { this.asked = name; return this.allow === 'wait' ? new Promise((res) => { this.answer = (r) => { this.answer = null; res(r); }; }) : Promise.resolve(this.allow ? { ok: true, source: 'screen:1:0' } : { ok: false, why: 'They said no.' }); },
    controlStop() { this.stopped++; if (this.answer && !this.late) this.answer({ ok: false, why: 'They took it back.' }); }, controlInput(m) { (this.input = this.input || []).push(m); },
    captureSource(id) { this.source = id; return Promise.resolve(true); },
    point(m) { (this.points = this.points || []).push(m); return Promise.resolve(''); }, // a friend's pointer on the shared screen (1.27)
    ...(lcu && { lcu: async (method, p) => (p === '/lol-summoner/v1/current-summoner' ? { status: 200, data: { puuid: 'me-puuid', gameName: 'Rayan', tagLine: 'EUW', summonerId: 1 } } : { status: 404, data: null }) }),
  };
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.width = 1280; cv.height = 720;
  g.fillStyle = colour; g.fillRect(0, 0, 1280, 720);
  let n = 0;
  setInterval(() => { if (window.still) return; g.fillStyle = n++ % 2 ? colour : '#000'; g.fillRect(0, 0, 1, 1); }, 100); // window.still: a screen where nothing moves
  navigator.mediaDevices.getDisplayMedia = async (c) => { // with a tone for its sound, when asked; captures counts them
    window.captures = (window.captures || 0) + 1;
    const s = cv.captureStream(10);
    if (c && c.audio) { const a = new AudioContext(), d = a.createMediaStreamDestination(), o = a.createOscillator(); o.connect(d); o.start(); s.addTrack(d.stream.getAudioTracks()[0]); }
    return s;
  };
  window.voteBox = (on) => { // League's surrender vote box where League puts it on this 720p screen: a yes, 4 to come, half the time left
    const s = 720 / 1200;
    g.setTransform(s, 0, 0, s, 1280 - 243 * s, 602 * s);
    g.fillStyle = on ? '#161c1e' : colour;
    g.fillRect(0, 0, 223, 113);
    if (on) {
      g.fillStyle = '#000'; g.fillRect(13, 42, 197, 16); g.fillRect(13, 61, 197, 9);
      ['#008e25', '#323232', '#323232', '#323232', '#323232'].forEach((c, i) => { g.fillStyle = c; g.fillRect(15 + i * 38.8, 44, 36.8, 12); });
      g.fillStyle = '#00a09e'; g.fillRect(13, 62, 98, 5);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  };
}
async function context(browser, name, { opts = {}, lcu = false, colour = '#333', notes = null } = {}) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const cors = { 'access-control-allow-origin': '*' };
  await c.route(PEERJS_URL, (r) => r.fulfill({ body: PEERJS, headers: { 'content-type': 'text/javascript', ...cors } }));
  await c.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await c.route(/ddragon\.leagueoflegends\.com/, (r) => {
    const u = r.request().url(), one = /\/champion\/(\w+)\.json$/.exec(u);
    if (u.endsWith('versions.json')) return r.fulfill({ json: ['1.1', '1.0'], headers: cors });
    if (u.endsWith('champion.json')) return r.fulfill({ json: { data: DDATA }, headers: cors });
    if (one) return r.fulfill({ json: champFull(one[1]), headers: cors });
    if (u.endsWith('item.json')) return r.fulfill({ json: ITEMS, headers: cors });
    if (u.endsWith('.json')) return r.fulfill({ json: { data: {} }, headers: cors });
    r.fulfill({ body: PNG, contentType: 'image/png', headers: cors });
  });
  if (lcu) await c.route(/127\.0\.0\.1:9007\/riot\//, (r) => { // our server's Riot data, for the page without a room
    const u = r.request().url().replace(/^.*?\/riot/, '');
    if (u === '/summary') return r.fulfill({ json: { p: '16.20', c: {}, old: null, today: 5, total: 50, at: Date.now() }, headers: cors });
    if (u.startsWith('/champ?c=103&r=MIDDLE&k=')) return r.fulfill({ json: AHRI, headers: cors });
    if (u.startsWith('/champ?')) return r.fulfill({ json: { patch: '16.20', games: [] }, headers: cors });
    r.fulfill({ status: 404, headers: cors });
  });
  await c.addInitScript(([name, o, notes]) => {
    localStorage.setItem('lpc-setup', '1');
    localStorage.setItem('lpc-name', name);
    localStorage.setItem('lpc-news', '9999'); // no What's new
    localStorage.setItem('lpc-opts', JSON.stringify({ denoise: false, compact: false, autoRoom: false, ...o }));
    if (notes) localStorage.setItem('lpc-notes', JSON.stringify(notes));
  }, [name, opts, notes]);
  await c.addInitScript(fakeApp, [lcu, colour]);
  const page = await c.newPage();
  page.on('pageerror', (e) => console.log(`[${name}] page error:`, e.message));
  await page.goto(`http://127.0.0.1:${PORT}/index.html?peer=127.0.0.1:${lcu ? 9007 : PEER}&debug`);
  return [c, page];
}
const wait = (page, fn, arg, what, timeout = 20000) => page.waitForFunction(fn, arg, { timeout, polling: 100 }).catch(async (e) => {
  throw new Error(`timed out waiting for ${what}: ${e.message.split('\n')[0]}; overlay ${JSON.stringify(await page.evaluate(() => window.lpcClient && lpcClient.lastOverlay).catch(() => null)).slice(0, 600)}; cam ${JSON.stringify(await page.evaluate(() => window.lpc && [lpc.cam(), lpc.lends()]).catch(() => null))}`);
});
// League's live data for a game (client/main.js summary): players [name, team, champion, position, items, kills]
const game = (me, players, over = {}) => ({
  inGame: true, phase: 'InProgress', mode: 'CLASSIC', t: 600, room: 'g0123456789a', result: '', events: [], me: { champName: me.champ, hp: 1, speed: 330, dead: false, respawn: 0, ...me },
  players: players.map(([n, team, champ, pos, items = [[1056, 1]], k = 0]) => ({ name: n + '#EUW', team, champ, champName: champ, pos, lvl: 9, k, d: 0, a: 0, cs: 80, items })),
  ...over,
});
const US = (items = [[6655, 1], [3020, 1]]) => [['Rayan', 'ORDER', 'Ahri', 'MIDDLE', items], ['Friend', 'ORDER', 'Garen', 'TOP'], ['Jungler', 'ORDER', 'Lux', 'JUNGLE'], ['Shooter', 'ORDER', 'Jinx', 'BOTTOM'], ['Hooks', 'ORDER', 'Soraka', 'UTILITY']];
// What to buy's strip as the page sends it (What's new 228): Vs their team, 1,180 gold of 1,650
const DDI = (id) => `https://ddragon.leagueoflegends.com/cdn/1.1/img/item/${id}.png`, DDC = (c) => `https://ddragon.leagueoflegends.com/cdn/1.1/img/champion/${c}.png`;
const STRIP = () => ({ items: [{ name: 'Zhonya’s Hourglass', pic: DDI(3157), why: 'Moved up: armor against Zed and Talon', of: 'High elo Ahri players buy it in 46% of games', faces: [DDC('Zed'), DDC('Talon')] },
  { name: 'Shadowflame', pic: DDI(4645), why: 'Usual next on Ahri', of: '', faces: [] }, { name: 'Rabadon’s Deathcap', pic: DDI(3089), why: 'Usual next on Ahri', of: '', faces: [] }], gold: 1180, left: 1650, ver: 'team', vers: ['wr', 'team'] });
const ahri = (dead, them, items, over) => game({ champ: 'Ahri', team: 'ORDER', dead, respawn: dead ? 30 : 0 }, [...US(items), ...them], over);
// their teams: physical burst with Zed and Talon fed, even, mostly magic, and healers
const BURST = [['Shadow', 'CHAOS', 'Zed', 'MIDDLE', [[3142, 1], [6691, 1]], 5], ['Claws', 'CHAOS', 'Talon', 'JUNGLE', [[3142, 1]], 3], ['Axe', 'CHAOS', 'Garen', 'TOP'], ['Sniper', 'CHAOS', 'Jinx', 'BOTTOM'], ['Light', 'CHAOS', 'Lux', 'UTILITY']];
const EVEN = [['Shadow', 'CHAOS', 'Zed', 'MIDDLE'], ['Claws', 'CHAOS', 'Talon', 'JUNGLE'], ['Light', 'CHAOS', 'Lux', 'TOP'], ['Sniper', 'CHAOS', 'Syndra', 'BOTTOM'], ['Healer', 'CHAOS', 'Soraka', 'UTILITY']];
const MAGIC = [['Shadow', 'CHAOS', 'Syndra', 'MIDDLE', [[3089, 1]], 4], ['Claws', 'CHAOS', 'Vladimir', 'JUNGLE'], ['Light', 'CHAOS', 'Lux', 'TOP', [[3089, 1]], 3], ['Sniper', 'CHAOS', 'Jinx', 'BOTTOM'], ['Healer', 'CHAOS', 'Soraka', 'UTILITY']];
const HEAL = [['Shadow', 'CHAOS', 'Zed', 'MIDDLE'], ['Blood', 'CHAOS', 'Vladimir', 'JUNGLE'], ['Darkin', 'CHAOS', 'Aatrox', 'TOP'], ['Sniper', 'CHAOS', 'Jinx', 'BOTTOM'], ['Healer', 'CHAOS', 'Soraka', 'UTILITY']];

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  try {
 let ok = 0, bad = 0, all = []; const T0 = Date.now();
 while (Date.now() - T0 < +(process.env.SECS || 480) * 1000) { try {
    {
      const invites = []; // our server's /invite and /friends: { to, n, riot, room, key, lob, at }
      const ps = [];
      for (const [name, colour] of [['Ana', '#c22'], ['Ben', '#2c2'], ['Cat', '#22c']]) {
        const [c, page] = await context(browser, name, { colour });
        await c.route(`http://127.0.0.1:${PEER}/invite`, async (r) => {
          const b = JSON.parse(r.request().postData());
          invites.push({ to: b.to.toLowerCase(), n: name, riot: `${name}#EUW`, room: b.room, key: b.key, lob: b.lob, at: Math.round(Date.now() / 1000) });
          r.fulfill({ json: { ok: true }, headers: { 'access-control-allow-origin': '*' } });
        });
        await c.route(`http://127.0.0.1:${PEER}/friends`, (r) => r.fulfill({ json: { has: { 'ana#euw': Date.now() / 1000, 'ben#euw': Date.now() / 1000 }, inv: invites.filter((v) => v.to === `${name}#euw`.toLowerCase()) }, headers: { 'access-control-allow-origin': '*' } }));
        await page.evaluate((n) => {
          localStorage.setItem('lpc-friends', JSON.stringify([n === 'Ana' ? 'Ben#EUW' : 'Ana#EUW']));
          if (n === 'Ben') localStorage.setItem('lpc-deep', JSON.stringify({ 501: { at: Date.now() - 36e5, len: 1200, q: 450, mode: 'ARAM', me: 0, ps: [['me-puuid', 'Ben#EUW'], ['', 'Ana#EUW']].map(([u, rid], i) => ({ u, n: rid, c: i + 1, t: 100, l: '', w: true, id: i + 1 })) } })); // an ARAM with Ana this season, for Profile's friends column
          lpcClient.version = '1.28.0';
        }, name);
        await page.addInitScript(() => { window.DL = []; const L = (x) => DL.push(Math.round(performance.now()) + ' ' + x); const P = RTCPeerConnection.prototype, C = P.createDataChannel; P.createDataChannel = function (...a) { const d = C.apply(this, a); L('made'); for (const k of ['open', 'close', 'message']) d.addEventListener(k, (e) => L(k + (k === 'message' ? ' ' + new TextDecoder('latin1').decode(e.data).replace(/[^ -~]/g, '.').slice(0, 40) : ''))); return d; }; const O = P.setRemoteDescription; P.setRemoteDescription = function (...a) { if (!this.zz) { this.zz = 1; this.addEventListener('datachannel', (e) => { const d = e.channel; L('GOT ' + d.readyState); for (const k of ['open', 'close', 'message']) d.addEventListener(k, (e) => L('in ' + k + (k === 'message' ? ' ' + new TextDecoder('latin1').decode(e.data).replace(/[^ -~]/g, '.').slice(0, 40) : ''))); }); } return O.apply(this, a); }; });
        await page.reload();
        await page.evaluate(() => { lpcClient.version = '1.28.0'; });
        await openPage(page, 'help');
        ps.push([c, page]);
      }
      const [ana, ben, cat] = ps.map(([, p]) => p); all = ps;
      // Ana's code, once her page is on our server: a friend who dials before that waits 5 s for it to expire and 3 s
      // more to dial again, which a busy machine could stretch past a wait
      const offer = async () => { await ana.click('#helpOffer'); await wait(ana, () => !!lpc.help() && lpc.help().open && !document.getElementById('helpMine').hidden, null, 'Ana’s code'); return ana.evaluate(() => lpc.help().code); };
      const connect = async (p, code) => { await p.fill('#helpCode', code.replace(/(\d{3})/g, '$1 ')); await p.click('#helpGo'); };
      let code = await offer();
      assert.match(await ana.$eval('#helpMine', (e) => e.textContent), /^\d{3} \d{3} \d{3}$/, 'shown in threes');
      await ana.evaluate(() => { lpcClient.allow = false; });
      await connect(ben, code);
      await wait(ben, () => lpc.toasts().includes('Ana: They said no.') && document.getElementById('helpTile').hidden, null, 'Ana said no');
      assert.strictEqual(await ana.evaluate(() => lpcClient.asked), 'Ben', 'Ana’s app asked about Ben');
      await wait(ana, () => !lpc.help(), null, 'Ana’s code gone with it');
      assert.strictEqual(await ana.evaluate(() => lpcClient.source), undefined, 'and Ana’s screen never shared');
      await ana.evaluate(() => { lpcClient.allow = 'wait'; });
      code = await offer();
      await connect(ben, code);
      await wait(ana, () => !!lpcClient.answer && lpc.toasts().includes('Ben asks to control your PC. Answer in Premade’s window.'), null, 'Ana’s box open, and Ana told');
      assert.strictEqual(await ben.$eval('#helpSt', (e) => e.textContent), 'Asking Ana: their Premade asks them to allow it.');
      await ben.click('#helpStop'); // Cancel: takes it back
      await wait(ana, () => !lpcClient.answer && lpcClient.stopped === 1 && !lpc.help(), null, 'Ana’s box closed');
      code = await offer();
      await connect(ben, code);
      await wait(ana, () => !!lpcClient.answer, null, 'Ana’s box open again');
      await ana.evaluate(() => { lpcClient.late = true; }); // Ana pressed Allow as Ben took it back
      await ben.click('#helpStop');
      await wait(ana, () => lpcClient.stopped === 2, null, 'Ben’s cancel at Ana’s');
      await ana.evaluate(() => { lpcClient.late = false; lpcClient.answer({ ok: true, source: 'screen:1:0' }); });
      await wait(ana, () => lpcClient.stopped === 3, null, 'the late yes undone');
      assert(!(await ana.evaluate(() => lpc.toasts().some((t) => t.startsWith('Ben is controlling your PC')) || !!lpcClient.source)), 'never on for Ana, her screen never shared');
      await ana.evaluate(() => { lpcClient.allow = true; });
      code = await offer();
      await connect(ben, code);
      await wait(ben, () => document.getElementById('helpStop').textContent === 'Stop control' && !document.getElementById('helpFull').hidden && document.getElementById('helpVid').videoWidth > 0, null, 'Ben in control, seeing Ana’s screen, with Full screen', 30000);
      await wait(ana, () => lpc.toasts().at(-1).startsWith('Ben is controlling your PC') && lpcClient.source === 'screen:1:0', null, 'Ana told who controls; the screen her app said shared');
      await connect(cat, code);
      await wait(cat, () => lpc.toasts().includes('Someone else is already using that code.') && document.getElementById('helpTile').hidden, null, 'Cat can’t use Ana’s code too');
      const [vx, vy, vw, vh] = await ben.$eval('#helpVid', (v) => { const r = v.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }), mid = [vx + vw / 2, vy + vh / 2];
      await ben.mouse.click(mid[0], mid[1]);
      await ben.keyboard.press('KeyA');
      await ben.mouse.down();
      await ben.mouse.move(mid[0], vy - 20); // off her screen
      await ben.mouse.up();
      await ben.keyboard.down('KeyS');
      await ben.click('#helpName'); // her screen loses focus
      await ben.keyboard.up('KeyS');
      await wait(ana, () => (lpcClient.input || []).filter((m) => m.k !== 'm').map((m) => m.k + (m.c || '')).join() === 'd,u,kdKeyA,kuKeyA,d,u,kdKeyS,kuKeyS', null, 'Ben’s click, key, drag and held key in Ana’s app, each let go once');
      const down = await ana.evaluate(() => lpcClient.input.find((m) => m.k === 'd'));
      assert(down.b === 0 && Math.abs(down.x - 0.5) < 0.02 && Math.abs(down.y - 0.5) < 0.02, `a left click in the middle of Ana’s screen: ${JSON.stringify(down)}`);
      await ben.click('#helpFull');
      await wait(ben, () => document.fullscreenElement === document.getElementById('helpVid'), null, 'Ben’s full screen');
      await ben.mouse.click(320, 250); // a quarter in: 1280x720 in the middle of his 1280x860 window
      await wait(ana, () => lpcClient.input.filter((m) => m.k === 'd').length === 3, null, 'Ben’s click in full screen');
      const quarter = await ana.evaluate(() => lpcClient.input.filter((m) => m.k === 'd')[2]);
      assert(Math.abs(quarter.x - 0.25) < 0.02 && Math.abs(quarter.y - 0.25) < 0.02, `a quarter in on Ana’s screen: ${JSON.stringify(quarter)}`);
      await ben.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await ben.evaluate(() => navigator.clipboard.writeText('hello from Ben'));
      await ben.keyboard.press('Control+KeyV');
      await wait(ana, () => lpcClient.input.filter((m) => m.k !== 'm').slice(-5).map((m) => m.k + (m.c || '')).join() === 'kdControlLeft,clip,kdKeyV,kuKeyV,kuControlLeft', null, 'Ben’s Ctrl+V: his text first, then the V');
      assert.strictEqual(await ana.evaluate(() => lpcClient.input.find((m) => m.k === 'clip').text), 'hello from Ben');
      const note = () => ben.$eval('#helpSt', (e) => e.textContent);
      await ana.evaluate(() => lpcClient.emit('control-state', 'paused')); // Pause on Ana's red bar
      await wait(ben, () => lpc.toasts().at(-1) === 'Ana paused your control: your mouse and keys do nothing there until they press Resume.', null, 'Ben told it’s paused');
      assert.strictEqual(await note(), 'Ana paused your control: your mouse and keys do nothing there until they press Resume.');
      await ana.evaluate(() => lpcClient.emit('control-state', 'admin'));
      await wait(ben, () => document.getElementById('helpSt').textContent.startsWith('Ana’s window in front runs as administrator'), null, 'and that an admin window is in front');
      await ana.evaluate(() => lpcClient.emit('control-state', ''));
      await wait(ben, () => document.getElementById('helpSt').textContent === 'Click their screen to use your mouse and keys there.', null, 'and nothing in the way');
      await ben.waitForTimeout(500);
      assert(await ana.evaluate(() => lpcClient.input.every((m, i) => m.n === i + 1)), 'all of Ben’s, in his order');
      await ben.evaluate(() => {
        const n = lpc.ctlN(), go = (m) => lpc.helpSend({ t: 'in', ...m });
        go({ n: n + 2, k: 'ku', c: 'KeyQ' }); // before its down
        go({ n: n + 1, k: 'kd', c: 'KeyQ' });
        for (let i = n + 4; i <= n + 104; i++) go({ n: i, k: 'w', d: 120 }); // n + 3 never comes
      });
      await wait(ana, () => lpcClient.input.slice(-103).map((m) => m.k + (m.c || '')).join() === ['kdKeyQ', 'kuKeyQ', ...Array(101).fill('w')].join(), null, 'Ben’s order kept, and the lost one skipped');
      const stopped = await ana.evaluate(() => lpcClient.stopped);
      await ana.evaluate(() => lpcClient.emit('control-end', 'idle')); // 10 minutes without Ben's input (the red bar's Stop is the same, without 'idle')
      await wait(ben, () => document.getElementById('helpTile').hidden && lpc.toasts().includes('Ana: Control ended after 10 minutes without use.') && !document.fullscreenElement, null, 'ended on Ben’s side, out of full screen');
      await wait(ana, () => !lpc.help() && lpc.toasts().includes('Ben is no longer controlling your PC.'), null, 'and on Ana’s, her code gone');
      assert.strictEqual(await ana.evaluate(() => lpcClient.stopped), stopped + 1, 'Ana’s app stopped it');
      // Control their PC under … next to Ana in Profile's friends column: Ana's page takes Ben's code by itself (she has Ben in her Friends)
      await openPage(ben, 'profile');
      await wait(ben, () => [...document.querySelectorAll('#proFrList .cmenu button')].some((b) => b.textContent === 'Control their PC'), null, 'Control their PC next to Ana on Ben’s Profile', 40000);
      await ben.evaluate(() => [...document.querySelectorAll('#proFrList .cmenu button')].find((b) => b.textContent === 'Control their PC').click());
      await ana.evaluate(() => lpc.groupNow()); // our server's inbox tells her page at once; this stand-in server has none, and her next 60 s round could come after the asking ran out
      await wait(ben, () => !document.querySelector('.view[data-view="help"]').hidden && document.getElementById('helpName').textContent === 'Ana’s PC', null, 'Ben on Remote help, asking Ana');
      await wait(ben, () => document.getElementById('helpStop').textContent === 'Stop control' && document.getElementById('helpVid').videoWidth > 0, null, 'Ben in control of Ana’s PC from Profile', 60000);
      await ben.click('#helpStop');
      await wait(ana, (n) => !lpc.help() && lpcClient.stopped === n && lpc.toasts().filter((t) => t === 'Ben is no longer controlling your PC.').length === 2, stopped + 2, 'Ben’s Stop ends it at Ana’s');
      for (const [c] of ps) await c.close();
      console.log('remote help: by Ana’s code, refused, taken back with Ana’s box open, a late yes undone, then allowed: Ana’s screen only after her yes, Cat kept out, Ben’s input in order and in full screen, pasted into, paused, ended after 10 idle minutes; then from Friends without a code, and Ben’s Stop');
    }

 ok++; } catch (err) { bad++; console.log('BAD', ok + bad, String(err.message).slice(0, 300).replace(/\n/g, ' '), String(err.stack).split('\n').filter((l) => /zz-help/.test(l)).join(' ')); for (const [, p] of all) console.log('  STATE', JSON.stringify(await p.evaluate(() => [lpc.toasts(), document.getElementById('helpSt').textContent, lpc.help(), window.DL && DL.slice(-12)]).catch((e) => String(e)))); }
 for (const [c] of all) await c.close().catch(() => {}); all = []; }
 console.log('RESULT', { ok, bad });
  } finally {
    await browser.close();
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
