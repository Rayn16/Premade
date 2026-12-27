// Checks the Riot object (/riot/...) under `wrangler dev` against a fake Riot API: it passes only the lookup calls on its
// list through, with our key and its limits, keeping the ranks they get for each season, asks Riot nothing by itself
// (GitHub counts the games), and still answers pages from before What's new 274 from the tables it counted back then.
// WRANGLER=<path to wrangler> node riot.test.js
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { spawn } = require('child_process');

const PORT = 8788, RIOT = 8899, BASE = `http://127.0.0.1:${PORT}`, KEY = 'test-key-123', SITE = 'http://127.0.0.1:8096';
const persist = fs.mkdtempSync(path.join(os.tmpdir(), 'lpc-riot-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const P = (n) => `${n}`.repeat(78).slice(0, 78); // a puuid

// the fake Riot API: the routing value is the first part of the path
const calls = [];
let slowDown = false, anaLost = false; // Ana's rank drops for her second lookup
const riot = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), [, host, ...rest] = u.pathname.split('/'), p = '/' + rest.join('/');
  calls.push({ host, p, q: u.search, key: req.headers['x-riot-token'] });
  const send = (code, body, headers = {}) => { res.writeHead(code, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(body)); };
  if (req.headers['x-riot-token'] !== KEY) return send(401, { status: { message: 'Unauthorized' } });
  if (host === 'europe' && p === '/riot/account/v1/accounts/by-riot-id/Ana%20B/EUW') return send(200, { puuid: P('a'), gameName: 'Ana B', tagLine: 'EUW' });
  if (host === 'europe' && p.startsWith('/riot/account/v1/accounts/by-riot-id/')) return send(404, { status: { message: 'Data not found' } });
  if (host === 'europe' && p === `/riot/account/v1/region/by-game/lol/by-puuid/${P('a')}`) return send(200, { puuid: P('a'), game: 'lol', region: 'euw1' });
  if (host === 'euw1' && p === `/lol/league/v4/entries/by-puuid/${P('a')}`) return send(200, [{ queueType: 'RANKED_SOLO_5x5', tier: 'GOLD', rank: anaLost ? 'III' : 'II', leaguePoints: anaLost ? 75 : 40, wins: 10, losses: 8 }, { queueType: 'CHERRY', tier: 'GOLD' }]);
  if (host === 'kr' && p.startsWith('/lol/summoner/v4/summoners/by-puuid/')) return send(200, { puuid: P('k'), summonerLevel: 300 });
  if (host === 'jp1') return slowDown ? send(429, { status: { message: 'Rate limit exceeded' } }, { 'retry-after': '2' }) : send(200, { summonerLevel: 1 });
  if (host === 'europe' && p === `/lol/match/v5/matches/by-puuid/${P('a')}/ids`) return send(200, ['EUW1_7123456789']);
  if (host === 'europe' && p === '/lol/match/v5/matches/EUW1_7123456789') return send(200, { info: { gameId: 7123456789 } });
  if (host === 'euw1' && p === '/lol/status/v4/platform-data') return send(200, { id: 'EUW1', maintenances: [{ id: 1, maintenance_status: 'in_progress', titles: [{ locale: 'en_US', content: 'Ranked is off' }] }], incidents: [] });
  send(404, { status: { message: 'Not found' } });
}).listen(RIOT, '127.0.0.1');

const env = { ...process.env, NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost' };
let wr;
const up = async () => { // wrangler dev with our key and the fake Riot API
  wr = spawn(process.env.WRANGLER || 'wrangler', ['dev', '--ip', '127.0.0.1', '--port', String(PORT), '--persist-to', persist,
    ...[`RIOT_KEY:${KEY}`, `RIOT_BASE:http://127.0.0.1:${RIOT}/{host}`].flatMap((v) => ['--var', v])], { cwd: __dirname, detached: true, stdio: 'ignore', env });
  for (let i = 0; ; i++) {
    try { if ((await fetch(BASE + '/')).ok) return; } catch {}
    assert(i < 120, 'wrangler dev did not start');
    await sleep(500);
  }
};
const down = async () => {
  try { process.kill(-wr.pid); } catch {}
  for (let i = 0; ; i++) {
    try { await fetch(BASE + '/'); } catch { if (wr.exitCode !== null || wr.signalCode !== null) break; }
    assert(i < 100, 'wrangler dev did not stop');
    await sleep(200);
  }
};
const get = (p, headers = {}) => fetch(BASE + p, { headers: { origin: SITE, ...headers } }), json = async (p) => (await get(p)).json();

(async () => {
  await up();
  assert.match(await (await fetch(BASE + '/')).text(), /, 20\d\d-\d\d-\d\d$/, 'which file is live');
  assert.deepEqual((await json('/riot/summary')).c, {}, 'a new server has nothing counted');

  // a server that counted until now, with its next turn's alarm set: its numbers stay as they were
  await down();
  const { DatabaseSync } = require('node:sqlite'), dir = path.join(persist, 'v3', 'do', 'league-proxchat-Riot');
  const db = new DatabaseSync(path.join(dir, fs.readdirSync(dir).find((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite'))), kv = (k, v) => db.prepare('INSERT OR REPLACE INTO kv VALUES (?, ?)').run(k, JSON.stringify(v));
  kv('sum', { p: '16.24', c: { 103: { MIDDLE: [2, 1] } }, b: { 157: 1 }, bn: 2, old: null, day: '2026-12-26', today: 2, total: 9, by: { kr: 9 }, at: 5 });
  kv('sum:ed', { p: '16.24', c: { 103: { MIDDLE: [1, 1] } }, old: null, day: '', today: 0, total: 1, by: { euw1: 1 }, at: 5 });
  kv('rc', { d: 1, k: 0, ps: ['16.24'], n: 7 });
  kv('places:kr', { at: 5, d: { 'GOLD II': 7 }, lp: [1] });
  kv('use', { day: '2000-01-01', req: 5, read: 6, write: 7, ms: 8 });
  const game = db.prepare('INSERT INTO games VALUES (103, ?, ?, ?, ?, ?, 238, -200, ?)');
  game.run('MIDDLE', 0, '16.24', 100, 1, '{"s":[4,14]}'); game.run('MIDDLE', 1, '16.24', 200, 0, '{"s":[4,12]}'); game.run('MIDDLE', 500, '16.24', 300, 1, '{"s":[4,3]}'); // from slot 500 on: Emerald and Diamond's
  db.prepare('INSERT INTO matchups VALUES (?, ?, ?)').run(103 % 16, '2026-11', JSON.stringify({ 103: { MIDDLE: { 238: [50, 20] } } }));
  db.prepare('INSERT INTO runes VALUES (?, ?, ?)').run('16.24', 103 % 16, JSON.stringify({ 103: { MIDDLE: { 238: { '8112-8200': [5, 3] } } } }));
  for (const [i, c] of ['103,238', '103,238', '103,238,99', '99'].entries()) db.prepare('INSERT INTO pools VALUES (?, ?, 1)').run(`p${i}`, c);
  db.close();
  await up();
  const sum = await json('/riot/summary?more=1');
  assert.deepEqual([sum.p, sum.c, sum.b, sum.bn, sum.total, sum.by, sum.today, sum.ed.c, sum.ed.total, sum.pools], ['16.24', { 103: { MIDDLE: [2, 1] } }, { 157: 1 }, 2, 9, { kr: 9 }, 0, { 103: { MIDDLE: [1, 1] } }, 1, 4]);
  const ahri = await json('/riot/champ?c=103');
  assert.deepEqual([ahri.role, ahri.y, ahri.games.map((g) => [g.t, g.w, g.o, g.g, g.s])], ['MIDDLE', { n: 50, w: 20, vs: { 238: [50, 20] } }, [[200, 0, 238, -200, [4, 12]], [100, 1, 238, -200, [4, 14]]]], 'newest first');
  assert.deepEqual((await json('/riot/champ?c=103&t=ed')).games.map((g) => g.t), [300]);
  assert.deepEqual(await json('/riot/champ?c=nope'), { games: [] });
  assert.deepEqual(await json('/riot/runes?c=103'), { p: ['16.24'], n: 7, r: { MIDDLE: { 238: { '8112-8200': [5, 3] } } } });
  assert.deepEqual(await json('/riot/alike?c=103'), { n: 3, of: 4, list: [[238, 3]] });
  assert.deepEqual([await json('/riot/places?p=kr'), await json('/riot/places?p=toString')], [{ at: 5, d: { 'GOLD II': 7 }, lp: [1] }, {}]);
  // what it used of the free plan today, saved each call, with the day before
  const { use } = await json('/riot/summary');
  assert.deepEqual([use.day, use.prev, use.lim], [new Date().toISOString().slice(0, 10), { day: '2000-01-01', req: 5, read: 6, write: 7, ms: 8 }, { req: 1e5, read: 5e6, write: 1e5, ms: 101562500 }]);
  assert(use.req === 8 && use.by.champ === 3 && use.read > 0 && use.write >= 8, JSON.stringify(use));
  await sleep(1500);
  assert.deepEqual(calls, [], 'and it asked Riot nothing by itself');
  for (const [o, ok] of [['https://rayn16.github.io', true], ['https://league-proxchat.netlify.app', true], ['https://someone.github.io', false], ['https://evil.example', false]])
    assert.equal((await get('/riot/champ?c=103', { origin: o })).headers.get('access-control-allow-origin'), ok ? o : null, o);

  // lookups: only the calls on the list, with their own query parameters, as Riot answers them
  let r = await get('/riot/api/europe/riot/account/v1/accounts/by-riot-id/Ana%20B/EUW');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), SITE);
  assert.deepEqual(await r.json(), { puuid: P('a'), gameName: 'Ana B', tagLine: 'EUW' });
  assert.equal((await get('/riot/api/europe/riot/account/v1/accounts/by-riot-id/Nobody/EUW')).status, 404, "Riot's not found passes through");
  assert.deepEqual(await (await get(`/riot/api/europe/riot/account/v1/region/by-game/lol/by-puuid/${P('a')}`)).json(), { puuid: P('a'), game: 'lol', region: 'euw1' }, 'the server Ana plays League on');
  assert.equal((await get(`/riot/api/euw1/lol/league/v4/entries/by-puuid/${P('a')}`)).status, 200);
  assert.equal((await get(`/riot/api/euw1/lol/spectator/v5/active-games/by-summoner/${P('a')}`)).status, 404, 'not in a game');
  r = await get(`/riot/api/europe/lol/match/v5/matches/by-puuid/${P('a')}/ids?count=500&type=ranked&evil=1`);
  assert.deepEqual(await r.json(), ['EUW1_7123456789']);
  assert.equal(calls.at(-1).q, '?count=20&type=ranked', 'count capped at 20, other parameters dropped');
  r = await get('/riot/api/europe/lol/match/v5/matches/EUW1_7123456789');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('cache-control'), /max-age=86400/);
  r = await get('/riot/api/euw1/lol/status/v4/platform-data');
  assert.equal((await r.json()).maintenances[0].maintenance_status, 'in_progress', "the problems Riot reports on a server");
  for (const bad of ['/riot/api/euw1/riot/account/v1/accounts/by-riot-id/Ana/EUW', '/riot/api/evil/lol/match/v5/matches/EUW1_7123456789',
    '/riot/api/europe/riot/account/v1/accounts/by-riot-id/%2e%2e/x', '/riot/api/euw1/lol/league/v4/challengerleagues/by-queue/RANKED_SOLO_5x5', `/riot/api/europe/lol/league/v4/entries/by-puuid/${P('a')}`,
    `/riot/api/europe/riot/account/v1/region/by-game/val/by-puuid/${P('a')}`, `/riot/api/euw1/riot/account/v1/region/by-game/lol/by-puuid/${P('a')}`, '/riot/api/europe/lol/status/v4/platform-data'])
    assert.equal((await get(bad)).status, 404, bad);
  assert.equal(calls.length, 8, 'nothing off the list reached Riot');

  // the ranks lookups get, kept for each season (a week ago's year): the highest and the last, for the page's past ranks
  const YEAR = String(new Date(Date.now() - 7 * 864e5).getUTCFullYear());
  let past = (await (await get(`/riot/past?u=${P('a')}`)).json()).s;
  assert.deepEqual(Object.keys(past), [YEAR]);
  assert.deepEqual(Object.keys(past[YEAR]), ['RANKED_SOLO_5x5'], 'not Arena');
  assert.deepEqual(past[YEAR].RANKED_SOLO_5x5.last, ['GOLD', 'II', 40]);
  anaLost = true;
  assert.equal((await get(`/riot/api/euw1/lol/league/v4/entries/by-puuid/${P('a')}`)).status, 200);
  r = await get(`/riot/past?u=${P('a')}`);
  assert.equal(r.headers.get('access-control-allow-origin'), SITE);
  past = (await r.json()).s[YEAR].RANKED_SOLO_5x5;
  assert.deepEqual([past.peak, past.last], [['GOLD', 'II', 40], ['GOLD', 'III', 75]], 'the highest stays');
  assert(Math.abs(past.at - Date.now() / 1000) < 60, 'with when it was seen');
  assert.deepEqual(await (await get(`/riot/past?u=${P('b')}`)).json(), { s: {} }, 'nobody looked up');
  assert.deepEqual(await (await get('/riot/past?u=..%2Fx')).json(), { s: {} });

  // one address gets 60 lookups every 2 minutes
  const ip = { 'cf-connecting-ip': '198.51.100.7' };
  let codes = [];
  for (let i = 0; i < 61; i++) { codes.push((await get(`/riot/api/kr/lol/summoner/v4/summoners/by-puuid/${P('k')}`, ip)).status); await sleep(80); }
  assert.deepEqual(codes, [...Array(60).fill(200), 429]);
  assert.equal((await get(`/riot/api/kr/lol/summoner/v4/summoners/by-puuid/${P('k')}`, { 'cf-connecting-ip': '198.51.100.8' })).status, 200, 'someone else still can');

  // the slow lane: a page's background loading (bg=1) stops at 40 calls on a host in 2 minutes, while other lookups
  // still get theirs; bg never reaches Riot
  const oc = `/riot/api/oc1/lol/summoner/v4/summoners/by-puuid/${P('o')}`, bgIp = { 'cf-connecting-ip': '198.51.100.9' };
  codes = [];
  for (let i = 0; i < 41; i++) { codes.push((await get(oc + '?bg=1', bgIp)).status === 429); await sleep(80); } // Riot's 404 for this player passes through
  assert.deepEqual(codes, [...Array(40).fill(false), true], 'bg refused at 40 calls in the window');
  assert.equal(calls.filter((c) => c.host === 'oc1' && c.q.includes('bg')).length, 0, 'bg is not passed to Riot');
  assert.equal((await get(oc, { 'cf-connecting-ip': '198.51.100.10' })).status, 404, 'a normal lookup still goes through');

  // when Riot says to wait, the server waits too
  slowDown = true;
  const jp = `/riot/api/jp1/lol/summoner/v4/summoners/by-puuid/${P('j')}`;
  assert.equal((await get(jp)).status, 429);
  slowDown = false;
  const jpCalls = () => calls.filter((c) => c.host === 'jp1').length, n = jpCalls();
  assert.equal((await get(jp)).status, 429, 'held off');
  assert.equal(jpCalls(), n, 'without asking Riot');
  await sleep(2200);
  assert.equal((await get(jp)).status, 200, 'and asks again once the wait is over');

  assert(calls.every((c) => c.key === KEY), 'our key on every call to Riot');

  // the key never comes back
  for (const p of ['/riot/summary?more=1', '/riot/champ?c=103', '/riot/api/europe/riot/account/v1/accounts/by-riot-id/Ana%20B/EUW']) {
    const x = await get(p), text = await x.text();
    assert(!text.includes(KEY) && ![...x.headers.values()].some((v) => v.includes(KEY)), p);
  }
  console.log('riot ok');
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => { try { process.kill(-wr.pid); } catch {} riot.close(); fs.rmSync(persist, { recursive: true, force: true }); });
