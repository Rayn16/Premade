// Test of Stats' whole history in site/index.html (What's new 261), in headless Chromium, with a stand-in for the
// desktop app and a fake League client that gives only your last 20 games, and a fake Riot behind our server's
// /riot/api: every game Riot keeps loads into IndexedDB in the background (one account at a time, never in champ
// select, waiting after a refusal), Stats' This season / All switch, its games line and first-load line, With your
// friends over the stored games, the helpers' last 100, Profile's Show more from the store, and a restart that asks
// only for new games.
//   NODE_PATH=/path/to/node_modules:$(npm root -g) node history.e2e.js
require('./site/join');
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert');
const { PeerServer } = require('peer');
const { chromium } = require('playwright');
const openPage = async (p, v) => { if (!(await p.isVisible(`.nav[data-view="${v}"]`))) await p.click('#leagueNav'); await p.click(`.nav[data-view="${v}"]`); };

const SITE = path.join(__dirname, 'site');
const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const PEERJS = fs.readFileSync(require.resolve('peerjs/dist/peerjs.min.js'));
const URL_ = 'http://127.0.0.1:8099/index.html?peer=127.0.0.1:9019&debug';
const LCU_OK = eval(fs.readFileSync(path.join(__dirname, 'client/main.js'), 'utf8').match(/const LCU_OK = (\[[\s\S]*?\n\]);/)[1]);
const allowed = (m, p) => LCU_OK.some(([mm, re]) => mm === m && re.test(p));

PeerServer({ host: '127.0.0.1', port: 9019, path: '/' });
http.createServer((req, res) => {
  const file = path.join(SITE, new URL(req.url, 'http://x').pathname);
  if (!file.startsWith(SITE + path.sep) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': { '.js': 'text/javascript', '.png': 'image/png', '.wasm': 'application/wasm' }[path.extname(file)] || 'text/html' });
  fs.createReadStream(file).pipe(res);
}).listen(8099, '127.0.0.1');

const CHAMPS = { Ahri: 103, Zed: 238, Thresh: 412, Garen: 86 };
const DDATA = Object.fromEntries(Object.entries(CHAMPS).map(([id, key]) => [id, { id, key: String(key), name: id, info: { attack: 5, magic: 5 }, tags: ['Fighter'], stats: { attackrange: 125 } }]));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

// Rayan's 60 games on Riot, newest first: 40 this season (since 8 Jan 2026), 20 in late 2025. Zed only in game 50,
// Duo on his team in the even ones (30). Smurf has 15, all in 2025.
const day = 864e5, now = Date.now(), SEASON = Date.UTC(2026, 0, 8, 11);
const RA = 'a'.repeat(78), RB = 'b'.repeat(78), RD = 'd'.repeat(78);
const mk = (n, base, older) => Array.from({ length: n }, (_, i) => ({ id: base + i, at: i < older ? now - (i + 1) * Math.floor((now - SEASON) / (older + 1)) : Date.UTC(2025, 11, 1) - (i - older) * day,
  champ: i === 50 ? 238 : 103, win: i % 3 !== 0, duo: i % 2 === 0 }));
let RAYAN = mk(60, 7500009000, 40); // Riot's game ids have 5 digits or more
const SMURF = mk(15, 7500007000, 0).map((g) => ({ ...g, duo: false }));
const riotMatch = (g, u, name) => ({ metadata: { matchId: `EUW1_${g.id}` }, info: { gameId: g.id, platformId: 'EUW1', gameCreation: g.at, gameDuration: 1800, gameEndTimestamp: g.at + 1800e3, queueId: 420, gameMode: 'CLASSIC',
  participants: Array.from({ length: 10 }, (_, k) => {
    const t = k < 5 ? 100 : 200, pos = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'][k % 5];
    const who = k === 2 ? [u, name, g.champ] : k === 4 && g.duo ? [RD, 'Duo', 412] : [`p${g.id}x${k}`.padEnd(78, 'x'), `P${g.id}${k}`, 86];
    return { puuid: who[0], riotIdGameName: who[1], riotIdTagline: 'EUW', teamId: t, championId: who[2], teamPosition: pos, win: t === 100 ? g.win : !g.win,
      kills: 5, deaths: 3, assists: 7, totalMinionsKilled: 150, neutralMinionsKilled: 10, visionScore: 20, totalDamageDealtToChampions: 20000, challenges: { killParticipation: 0.5 } };
  }) } });

// the fake League client: Rayan, giving his newest 20 only (its later pages are empty, as League's cache gives)
const ME = { puuid: 'f121a137-0000-0000-0000-000000000001', gameName: 'Rayan', tagLine: 'EUW', summonerId: 1, summonerLevel: 300, profileIconId: 1 };
const leagueGame = (g) => ({ gameId: g.id, platformId: 'EUW1', gameCreation: g.at, gameDuration: 1800, queueId: 420, gameMode: 'CLASSIC',
  participants: [{ participantId: 3, championId: g.champ, teamId: 100, timeline: { lane: 'MIDDLE', role: 'SOLO' }, stats: { win: g.win, kills: 5, deaths: 3, assists: 7, totalMinionsKilled: 150, neutralMinionsKilled: 10, visionScore: 20 } }] });
function fakeLcu(method, p) {
  if (!allowed(method, p)) return { status: 0, data: null };
  const ok = (data) => ({ status: 200, data });
  let m;
  if (p === '/lol-summoner/v1/current-summoner') return ok(ME);
  if (p === '/lol-ranked/v1/current-ranked-stats') return ok({ queueMap: { RANKED_SOLO_5x5: { tier: 'GOLD', division: 'I', leaguePoints: 50, wins: 10, losses: 10 } } });
  if (p === '/lol-champion-mastery/v1/local-player/champion-mastery') return ok([]);
  if (p === '/lol-perks/v1/recommended-champion-positions') return ok({});
  if ((m = /^\/lol-match-history\/v1\/products\/lol\/current-summoner\/matches\?begIndex=(\d+)&endIndex=(\d+)$/.exec(p))) return ok({ games: { games: RAYAN.slice(0, 20).map(leagueGame).slice(+m[1], +m[2] + 1) } });
  return { status: 404, data: null };
}
function fakeApp(version) {
  const on = {};
  window.lpcClient = { version, screens: async () => [], useScreen() {}, keys: async (k) => ({ mute: !!k.mute, show: !!k.show, clip: !!k.clip, overlay: !!k.overlay, ptt: !!k.ptt }),
    windowMode: async () => 'borderless', compact() {}, update() {}, overlay() {}, on(name, fn) { (on[name] = on[name] || []).push(fn); }, emit(name, v) { for (const fn of on[name] || []) fn(v); },
    lcu: (m, p, b) => window.fakeLcu(m, p, b === undefined ? null : b) };
}

const wait = (page, fn, arg, what, timeout = 30000) => page.waitForFunction(fn, arg, { timeout, polling: 100 }).catch(async (err) => {
  console.error(JSON.stringify(errors.slice(0, 5))); throw new Error(`timed out waiting for ${what}: ${err.message.split('\n')[0]}; page ${JSON.stringify(await page.evaluate(() => [document.getElementById('statsWho').textContent, JSON.stringify(lpc.gst()), document.getElementById('statsLoad').hidden, document.getElementById('statsLoad').textContent, document.querySelector('.view[data-view="stats"]').hidden, lpc.hist().length]).catch(() => ''))}`);
});
const calls = [], errors = [];
const text = (page, sel) => page.locator(sel).textContent();
const month = (t) => new Date(t).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

(async () => {
  const browser = await chromium.launch();
  const R = { phase: 'None', busyOnce: 0 };
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const cors = { 'access-control-allow-origin': '*' };
    await ctx.route(PEERJS_URL, (r) => r.fulfill({ body: PEERJS, headers: { 'content-type': 'text/javascript', ...cors } }));
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route('**/latest.yml', (r) => r.fulfill({ status: 404, body: '' }));
    await ctx.route(/ddragon\.leagueoflegends\.com/, (r) => {
      const u = r.request().url();
      if (u.endsWith('versions.json')) return r.fulfill({ json: ['1.1'], headers: cors });
      if (u.endsWith('champion.json')) return r.fulfill({ json: { data: DDATA }, headers: cors });
      if (u.endsWith('.json')) return r.fulfill({ status: 404, body: '', headers: cors });
      r.fulfill({ body: PNG, contentType: 'image/png', headers: cors });
    });
    await ctx.route(/127\.0\.0\.1:9019\/(riot|stats)/, (r) => { // our server, with Riot behind /riot/api
      const u = new URL(r.request().url()), p = u.pathname;
      let m;
      if (p === '/riot/summary') return r.fulfill({ json: { p: '15.20', c: {}, old: null, today: 1, total: 100, at: 0 }, headers: cors });
      if (p === '/riot/past') return r.fulfill({ json: { s: {} }, headers: cors });
      if (!p.startsWith('/riot/api/')) return r.fulfill({ status: 404, json: {}, headers: cors });
      calls.push({ p: p.slice(9) + u.search, phase: R.phase, bg: u.searchParams.get('bg') });
      if (R.busyOnce && calls.filter((c) => c.bg).length === R.busyOnce) { R.busyOnce = 0; return r.fulfill({ status: 429, body: 'Too many lookups for now', headers: cors }); }
      if ((m = /^\/riot\/api\/europe\/riot\/account\/v1\/accounts\/by-riot-id\/(\w+)\/EUW$/.exec(p)) && ['Rayan', 'Smurf'].includes(m[1])) return r.fulfill({ json: { puuid: m[1] === 'Rayan' ? RA : RB, gameName: m[1], tagLine: 'EUW' }, headers: cors });
      if ((m = /^\/riot\/api\/europe\/lol\/match\/v5\/matches\/by-puuid\/(\w+)\/ids$/.exec(p))) {
        const list = m[1] === RA ? RAYAN : m[1] === RB ? SMURF : [], s = +u.searchParams.get('start') || 0;
        return r.fulfill({ json: list.slice(s, s + 20).map((g) => `EUW1_${g.id}`), headers: cors });
      }
      if ((m = /^\/riot\/api\/europe\/lol\/match\/v5\/matches\/EUW1_(\d+)$/.exec(p))) {
        const a = RAYAN.find((g) => g.id === +m[1]), b = SMURF.find((g) => g.id === +m[1]);
        if (a || b) return r.fulfill({ json: a ? riotMatch(a, RA, 'Rayan') : riotMatch(b, RB, 'Smurf'), headers: cors });
      }
      r.fulfill({ status: 404, json: { status: { status_code: 404 } }, headers: cors });
    });
    await ctx.addInitScript(([rb]) => {
      if (localStorage.getItem('lpc-setup')) return;
      localStorage.setItem('lpc-setup', '1');
      localStorage.setItem('lpc-name', 'Rayan');
      localStorage.setItem('lpc-news', '9999');
      localStorage.setItem('lpc-patch-seen', '1.1');
      localStorage.setItem('lpc-opts', JSON.stringify({ denoise: false, compact: false, autoRoom: false }));
      localStorage.setItem('lpc-accounts', JSON.stringify({ 'smurf#euw': { n: 'Smurf#EUW', u: rb, plat: 'euw1', src: 'riot', lvl: 40, icon: 2, rk: {}, games: [], m: [], at: 1 } })); // his second account, from Profile
    }, [RB]);
    await ctx.addInitScript(fakeApp, '1.59.0');
    await ctx.exposeFunction('fakeLcu', fakeLcu);
    let pc = await ctx.newPage();
    pc.on('pageerror', (e) => errors.push(e.message));
    const league = async (phase) => {
      if (phase === 'None') R.phase = phase;
      await pc.evaluate((phase) => lpcClient.emit('league', { inGame: false, phase }), phase);
      if (phase !== 'None') { await pc.waitForTimeout(200); R.phase = phase; } // a call already on its way as the phase began lands first
    };
    await pc.goto(URL_);
    await wait(pc, () => window.lpc, null, 'the page');
    await pc.evaluate(() => lpc.gstPace(150));
    await league('None');
    R.busyOnce = 12; // our server refuses the 12th background call
    await openPage(pc, 'stats');

    // ---- story 1: All, the games line growing and the first-load line saying how far it got; gone when done
    await wait(pc, () => /^Loading your older games from Riot: \d+ of 60/.test(document.querySelector('#statsLoad .hint').textContent), null, 'the loading line');
    assert.strictEqual(await pc.getAttribute('#statsRange [data-range="all"]', 'aria-selected'), 'true', 'Stats opens on All');
    console.log('loading line:', await text(pc, '#statsLoad .hint'));

    // ---- story 5: the refusal waited for (the test skips the 2 minutes), nothing lost or doubled
    for (let i = 0; R.busyOnce; i++) { assert(i < 300, 'no refusal'); await pc.waitForTimeout(100); }
    const stuck = calls.length;
    await pc.waitForTimeout(1000);
    assert.strictEqual(calls.length, stuck, 'no calls during the wait after a refusal');
    await pc.evaluate(() => lpc.gstPace(150));

    // ---- story 4: nothing from Riot in champ select or a game
    await league('ChampSelect');
    await pc.waitForTimeout(800);
    await league('InProgress');
    await pc.waitForTimeout(800);
    await league('None');
    await openPage(pc, 'stats'); // a game opens the Game page
    assert.deepStrictEqual(calls.filter((c) => c.phase !== 'None' && c.bg).map((c) => c.p), [], 'no background calls in champ select or a game');

    await wait(pc, () => lpc.gst()['rayan#euw'].done && document.getElementById('statsLoad').hidden, null, 'the first load');
    assert.strictEqual(await text(pc, '#statsWho'), `Rayan#EUW · 60 games since ${month(RAYAN[59].at)}`);
    const ids = calls.filter((c) => /matches\/EUW1_/.test(c.p)).map((c) => c.p);
    assert.strictEqual(new Set(ids).size, 60, 'each game asked for once');
    assert(calls.filter((c) => c.bg).every((c) => c.bg === '1'), 'every background call in the slow lane');
    console.log('first load: 60 games, the line gone, one refusal waited out, nothing in champ select or a game');

    // ---- story 9: his second account only after the first, with its own count
    await wait(pc, () => lpc.gst()['smurf#euw'] && lpc.gst()['smurf#euw'].done, null, 'the second account');
    const firstB = calls.findIndex((c) => c.p.includes(RB)), lastA = calls.map((c) => c.p.includes(RA) || /EUW1_75000090\d\d/.test(c.p)).lastIndexOf(true);
    assert(firstB > lastA, 'no second-account calls until the first is done');

    // ---- story 6: the helpers' last 100: League's 20 and the stored games, Zed's game 50 too
    const hist = await pc.evaluate(() => lpc.hist().map((x) => x.id));
    assert.strictEqual(hist.length, 60);
    assert(hist.includes(7500009050), 'a game League never gave');
    assert.strictEqual(await pc.evaluate(() => lpc.hist()[0].kp), 0.5, 'Riot’s copy, with kill participation');

    // ---- story 2: This season
    await pc.click('#statsRange [data-range="season"]');
    assert.strictEqual(await text(pc, '#statsWho'), 'Rayan#EUW · 40 games');
    assert.strictEqual(await pc.evaluate(() => localStorage.getItem('lpc-stats-range')), 'season');
    await pc.click('#statsRange [data-range="all"]');

    // ---- story 7: With your friends over every stored game
    await pc.click('.view[data-view="stats"] .tab[data-tab="champs"]');
    await wait(pc, () => document.querySelectorAll('#duos .nrow').length > 0, null, 'With your friends');
    assert.match(await pc.$eval('#duos .nrow', (d) => d.innerText.replace(/\s+/g, ' ')), /Duo 30 games together/);
    await pc.click('#statsRange [data-range="season"]');
    assert.match(await pc.$eval('#duos .nrow', (d) => d.innerText.replace(/\s+/g, ' ')), /Duo 20 games together/, 'follows the switch');
    await pc.click('#statsRange [data-range="all"]');
    console.log('This season 40, Duo 30 games together (20 this season), helpers count 60, second account after the first');

    // ---- story 8: Show more games on Profile, from the store without a call
    await openPage(pc, 'profile');
    await wait(pc, () => document.querySelectorAll('#proGames > li').length === 20, null, 'Profile’s 20 games');
    const before = calls.length;
    await pc.click('#proMore');
    await wait(pc, () => document.querySelectorAll('#proGames > li').length === 40, null, 'Show more games');
    assert.strictEqual(calls.length, before, 'no Riot call for stored games');
    console.log('Show more games: 20 more from the store, no call');

    // ---- story 9: Smurf picked shows its own count
    await pc.selectOption('#proAcct', 'smurf#euw');
    await openPage(pc, 'stats');
    assert.strictEqual(await text(pc, '#statsWho'), `Smurf#EUW · 15 games since ${month(SMURF[14].at)}`);
    await openPage(pc, 'profile');
    await pc.selectOption('#proAcct', 'rayan#euw');

    // ---- story 3: a restart shows every game at once and asks only for the new ones
    RAYAN = [...mk(2, 7500009100, 2).map((g) => ({ ...g, at: now - 3600e3 * (g.id - 7500009099) })), ...RAYAN];
    await pc.close();
    pc = await ctx.newPage();
    pc.on('pageerror', (e) => errors.push(e.message));
    const mark = calls.length;
    await pc.goto(URL_);
    await wait(pc, () => window.lpc, null, 'the page again');
    await pc.evaluate(() => lpc.gstPace(150));
    await pc.evaluate(() => lpcClient.emit('league', { inGame: false, phase: 'None' }));
    await openPage(pc, 'stats');
    await wait(pc, () => /^Rayan#EUW · (60|61|62) games/.test(document.getElementById('statsWho').textContent), null, 'the stored games at once');
    await wait(pc, () => lpc.gst()['rayan#euw'].g === 62 && lpc.gst()['smurf#euw'].done, null, 'the new games');
    await pc.waitForTimeout(1000);
    const again = calls.slice(mark).filter((c) => c.bg).map( // the store's calls (Profile refreshes the picked account on its own)
      (c) => c.p.replace(/[ab]{78}/, (x) => x[0]));
    assert.deepStrictEqual(again.filter((c) => c.includes('/a/') || /EUW1_75000091/.test(c)), ['/europe/lol/match/v5/matches/by-puuid/a/ids?count=20&start=0&bg=1', '/europe/lol/match/v5/matches/EUW1_7500009100?bg=1', '/europe/lol/match/v5/matches/EUW1_7500009101?bg=1'], 'one ids page and the new games');
    assert.deepStrictEqual(again.filter((c) => c.includes('/b/') || /EUW1_75000070/.test(c)), ['/europe/lol/match/v5/matches/by-puuid/b/ids?count=20&start=0&bg=1'], 'the second account: one page');
    assert.strictEqual(await text(pc, '#statsWho'), `Rayan#EUW · 62 games since ${month(RAYAN[61].at)}`);
    console.log('restart: all games at once, one ids page and the 2 new games');

    assert.deepStrictEqual(errors, [], 'no page errors');
    console.log('history.e2e: all passed');
  } catch (e) { console.error(e); process.exitCode = 1; } finally {
    await browser.close();
    process.exit(process.exitCode || 0);
  }
})().catch((e) => { console.error(e); process.exit(1); });
