// League's numbers without our server (What's new 274), in Chromium with its cache on, a plain web server for the page
// and its number files, and our server refusing everything: the pick helper's board, tier list and a champion's page still
// show; a champ select and 12 hours on Pregame ask our server for no League numbers; both teams' gold mirrors; the
// early or late line shows and hides; a champion's lane opponents on a map; Emerald goes by ed.json; a failed first load is tried again after a minute.
//   NODE_PATH=/path/to/node_modules node numbers.e2e.js
require('./site/join');
const { file } = require('./fake-numbers');
const fs = require('fs'), path = require('path'), http = require('http'), assert = require('assert');
const { chromium } = require('playwright');
const SITE = path.join(__dirname, 'site');
const ROLES = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'], TAGS = ['Fighter', 'Tank', 'Mage', 'Marksman', 'Support'];
const CH = Array.from({ length: 60 }, (_, i) => ({ key: i + 1, role: ROLES[i % 5], tag: TAGS[i % 5] })); // 1, 6, 11... top; 2, 7... jungle; and so on
const DDATA = Object.fromEntries(CH.map(({ key, tag }) => [`Champ${key}`, { id: `Champ${key}`, key: String(key), name: `Champ ${key}`, tags: [tag], info: { attack: 5, magic: 5 }, stats: { attackrange: 125 } }]));
// every champion half won in 1,000 games; 4 and 5 (a bottom lane) early, 9 and 10 late; 4 is 220 gold ahead of 9, and 5 adds 80 to its partner's lead
const len = (short, long) => [0, 0, 500, short, 500, long, 0, 0];
const SUM = { p: '16.23', c: Object.fromEntries(CH.map(({ key, role }) => [key, { [role]: [1000, 500] }])), total: 999,
  lane: { BOTTOM: { 4: [9, 300, 150, 220] }, TOP: { 1: [6, 30, 15, -204] }, MIDDLE: { 3: [13, 300, 200, 150, 18, 100, 30, -180, 23, 20, 20, 900, 28, 60, 30, 0] } }, gold: { UTILITY: { 5: 60, 10: -90 } }, help: { BOTTOM: {}, UTILITY: { 5: 80, 10: -40 } },
  len: { 4: { BOTTOM: len(300, 200) }, 5: { UTILITY: len(300, 200) }, 9: { BOTTOM: len(200, 300) }, 10: { UTILITY: len(200, 300) } } };
const ED = { ...SUM, c: { ...SUM.c, 3: { MIDDLE: [1000, 600] } }, lane: {}, gold: {}, help: {} }; // Emerald's best middle is 3
const champ = (c, role) => Array.from({ length: 20 }, (_, i) => ({ p: '16.23', t: 1000 + i, w: i % 2, o: null, g: 0, s: [4, 14], rn: null, b: [], k: null }));

const asks = [], files = []; // what our server and the number files were asked for
let down = true; // the number files too, at first
http.createServer((q, r) => { asks.push(q.url); r.writeHead(503, { 'access-control-allow-origin': '*' }); r.end(); }).listen(9124, '127.0.0.1');
http.createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname, f = path.join(SITE, p);
  if (p.startsWith('/numbers/')) {
    files.push(p.slice(9));
    const j = down ? null : file({ hi: SUM, ed: ED, champ }, p.slice(9)), tag = j && `"${j.done || p}"`;
    if (!j) { r.writeHead(down ? 503 : 404); return r.end(); }
    if (q.headers['if-none-match'] === tag) { r.writeHead(304, { etag: tag }); return r.end(); }
    r.writeHead(200, { 'content-type': 'application/json', etag: tag, 'cache-control': 'max-age=600' });
    return r.end(JSON.stringify(j));
  }
  if (!f.startsWith(SITE + path.sep) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' });
  fs.createReadStream(f).pipe(r);
}).listen(8124, '127.0.0.1');

// League as the page sees it: you in the middle, and a champ select once there is one
const L = { tier: 'MASTER', cs: null };
function fakeLcu(method, p) {
  const ok = (data) => ({ status: 200, data });
  if (p === '/lol-summoner/v1/current-summoner') return ok({ puuid: 'me', gameName: 'Rayan', tagLine: 'EUW', summonerId: 1, summonerLevel: 100, profileIconId: 1 });
  if (p === '/lol-ranked/v1/current-ranked-stats') return ok({ queueMap: { RANKED_SOLO_5x5: { tier: L.tier, division: 'I', leaguePoints: 10, wins: 9, losses: 9 } } });
  if (p === '/lol-gameflow/v1/session') return ok({ map: { id: 11 }, gameData: { gameId: 5, queue: { id: 420, isRanked: true, mapId: 11 } } });
  if (p === '/lol-champ-select/v1/session') return L.cs ? ok(L.cs) : { status: 404, data: null };
  if (p.startsWith('/lol-match-history/v1/products/lol/current-summoner/matches?')) return ok({ games: { games: [] } });
  return { status: 404, data: null };
}
const select = (us, them) => ({ localPlayerCellId: 2, timer: { phase: 'BAN_PICK', adjustedTimeLeftInPhase: 20000, internalNowInEpochMs: Date.now() }, bans: { myTeamBans: [], theirTeamBans: [] }, actions: [us.map((c, i) => ({ id: i, actorCellId: i, type: 'pick', completed: !!c, isInProgress: !c, championId: c }))],
  myTeam: us.map((c, i) => ({ cellId: i, championId: c, championPickIntent: 0, assignedPosition: ROLES[i].toLowerCase(), puuid: i === 2 ? 'me' : `a${i}`, gameName: `A${i}`, spell1Id: 4, spell2Id: 14 })),
  theirTeam: them.map((c, i) => ({ cellId: 5 + i, championId: c, assignedPosition: ROLES[i].toLowerCase() })) });

(async () => {
  let browser;
  try {
    browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
    await ctx.clock.install({ time: new Date('2026-12-27T13:00:00Z') });
    await ctx.exposeFunction('fakeLcu', fakeLcu);
    await ctx.addInitScript((data) => {
      localStorage.setItem('lpc-setup', '1'); localStorage.setItem('lpc-name', 'Rayan'); localStorage.setItem('lpc-news', '9999');
      const on = {};
      window.lpcClient = { version: '1.60.0', screens: async () => [], useScreen() {}, keys: async () => ({}), windowMode: async () => 'borderless', compact() {}, update() {}, overlay() {}, front() {}, on(n, f) { (on[n] ||= []).push(f); }, emit(n, v) { for (const f of on[n] || []) f(v); }, lcu: (m, p) => window.fakeLcu(m, p) };
      const real = window.fetch;
      window.fetch = (u, o) => (!/ddragon/.test(String(u)) ? real(u, o) : Promise.resolve(Response.json(/versions\.json/.test(u) ? ['16.23.1'] : { data: /\/champion\.json/.test(u) ? data : {} })));
    }, DDATA);
    const p = await ctx.newPage(), run = async (s, until, what) => { // the page's clock on, a second at a time, until it's so
      for (let i = 0; i < s; i++) { if (await p.evaluate(until)) return; await p.clock.runFor(1000); await new Promise((r) => setTimeout(r, 30)); }
      throw new Error(`waited for ${what}`);
    }, phase = (x) => p.evaluate((x) => window.lpcClient.emit('league', { inGame: false, phase: x }), x);
    p.on('pageerror', (e) => { console.log('page error:', e.message); process.exitCode = 1; });
    await p.goto('http://127.0.0.1:8124/index.html?peer=127.0.0.1:9124&debug');
    await phase('None');
    if (!(await p.isVisible('.nav[data-view="pregame"]'))) await p.click('#leagueNav');
    await p.click('.nav[data-view="pregame"]');
    // the files down: champ select says so, and they're asked for again a minute later
    L.cs = select([1, 2, 0, 4, 5], [6, 7, 8, 9, 10]);
    await phase('ChampSelect');
    await run(20, () => /^Couldn’t load/.test(document.getElementById('advWait').textContent) && !document.getElementById('advWait').hidden, 'the note');
    down = false;
    await run(90, () => !document.getElementById('dPool').hidden, 'the pick helper');
    assert(await p.isHidden('#advWait'));
    // Matchups: gold at 10, the matchup's (4 on 9: +220) or each one's own (5 on 10: 150, and 120 for what they add); the
    // teams mirror each other to the coin, 204 rounded first
    await p.click('#dModes [data-mode="matchups"]');
    L.cs = select([1, 2, 3, 4, 5], [6, 7, 8, 9, 10]);
    await run(20, () => /^You win early/.test((document.querySelector('#csVerdict > b') || {}).textContent || ''), 'who wins early');
    const team = (id) => p.$$eval(`#${id} .dsc`, (l) => l.map((b) => b.textContent));
    assert.deepStrictEqual([await team('dUs'), await team('dThem')], [['−200', '0', '0', '+220', '+270'], ['+200', '0', '0', '−220', '−270']]);
    assert.deepStrictEqual([await p.textContent('#dUsScore'), await p.textContent('#dThemScore')], ['+290', '−290']);
    assert.strictEqual(await p.textContent('#csVerdict > b'), 'You win early, they win after 30 minutes');
    L.cs = select([6, 7, 8, 9, 10], [1, 2, 3, 4, 5]);
    await run(20, () => /^They win early, you win after 30 minutes$/.test((document.querySelector('#csVerdict > b') || {}).textContent || ''), 'the other way round');
    L.cs = select([1, 2, 3, 14, 15], [6, 7, 8, 19, 20]);
    await run(20, () => /Draft: /.test(document.getElementById('csVerdict').textContent) && !document.querySelector('#csVerdict > b'), 'no line for an even draft');
    // 12 hours on Pregame: the tier list and a champion's page from the files, nothing about League's numbers from our server
    L.cs = null;
    await phase('None');
    await run(20, () => !document.getElementById('tierBox').hidden && !document.getElementById('tdBox').hidden && document.querySelectorAll('#tierRows tr').length > 0, 'the tier list and the draft board');
    const before = files.length;
    for (let i = 0; i < 12; i++) { await p.clock.fastForward(3600e3); await p.clock.runFor(3000); await new Promise((r) => setTimeout(r, 100)); }
    const later = files.slice(before);
    assert(later.length >= 20 && later.every((f) => f === 'hi.json' || f === 'ed.json'), `only the two files, once an hour: ${later}`);
    await p.click('#tierRows tr:first-child td:nth-child(3)');
    await run(10, () => document.getElementById('champDlg').open && document.querySelectorAll('.cmap .cfoe').length === 3, 'a champion’s page');
    // What's new 276: its lane opponents on a map: 30 games or more, hard to easy, each win rate pulled by 1,000 games toward
    // what the two champions' own give; the most played one beside it, then the one picked with the keyboard
    assert.deepStrictEqual(await p.$$eval('.cmap .cfoe', (l) => l.map((b) => [b.textContent, b.dataset.k])), [['Champ 1848.2%', 'risky'], ['Champ 2850.0%', 'good'], ['Champ 1353.8%', 'great']]);
    const spots = () => p.$$eval('.cmap .cfoe', (l) => l.map((b) => { const a = b.getBoundingClientRect(); return [a.left, a.top].map(Math.round); }));
    const [hard, even, easy] = await spots();
    assert(hard[0] < even[0] && even[0] < easy[0] && easy[1] < even[1] && even[1] < hard[1], `wins to the right, gold up: ${[hard, even, easy]}`);
    const vs = async () => (await p.$$eval('.cvs .cpair > b, .cvs .cline b', (l) => l.map((b) => b.textContent)));
    assert.deepStrictEqual(await vs(), ['Champ 13', '53.8%', '+150']);
    await p.focus('.cmap .cfoe:nth-of-type(1)');
    await p.keyboard.press('Enter');
    assert.deepStrictEqual([await vs(), await p.$$eval('.cfoe[aria-pressed="true"]', (l) => l.map((b) => b.dataset.f)), await p.evaluate(() => document.activeElement.dataset.f)], [['Champ 18', '48.2%', '−180'], ['foe18'], 'foe18']);
    // a phone's width: a list, two a row, and nothing sideways
    await p.setViewportSize({ width: 420, height: 900 });
    const list = await spots();
    assert(list[0][1] === list[1][1] && list[2][1] > list[0][1] && list[2][0] === list[0][0], `hard to easy, two a row: ${list}`);
    assert(await p.$eval('#champDlg', (d) => d.scrollWidth <= d.clientWidth), 'nothing sideways');
    await p.setViewportSize({ width: 1500, height: 1000 });
    await p.click('#champDlgClose');
    assert.deepStrictEqual(asks.filter((u) => /\/riot\/(champ|summary|runes|alike|places)/.test(u)), [], 'our server asked for none of it');
    // Emerald: the same draft goes by ed.json
    L.tier = 'EMERALD';
    await p.reload();
    await phase('None');
    if (!(await p.isVisible('.nav[data-view="pregame"]'))) await p.click('#leagueNav');
    await p.click('.nav[data-view="pregame"]');
    L.cs = select([1, 2, 0, 4, 5], [6, 7, 0, 9, 10]);
    await phase('ChampSelect');
    await run(60, () => !document.getElementById('dPool').hidden, 'the pick helper');
    await p.click('#dModes [data-mode="balanced"]');
    await run(20, () => /^Champ 3\nEmerald and Diamond middle: 60% won in 1000 games/.test((document.querySelector('#dGrid .dchamp') || {}).title || ''), 'Emerald’s own numbers');
    console.log('numbers: all passed');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { if (browser) await browser.close(); process.exit(); }
})();
