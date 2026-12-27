// Checks data/count.js against a fake Riot: every ranked game once, over two runs; the last patch kept as old; the
// matchups and kept games it writes; Riot's limits; and that our key never shows. node data/count.test.js
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), { execFile } = require('child_process');
const PORT = 8911, KEY = 'RGAPI-test-key', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'count-')), P = (n) => `${n}`.padEnd(78, 'x');
const ROLES = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'], BLUE = [266, 64, 103, 222, 412], RED = [86, 254, 238, 145, 117];
// Korea: 101 to 112 on this patch, 100 on the last, 120 ARAM, 121 a remake. Europe West: 201 a Master's, 301 an Emerald's
const GAMES = { KR_10100: ['16.24.1', 420, 1800], KR_10120: ['16.25.1', 450, 1500], KR_10121: ['16.25.1', 420, 250], EUW1_20201: ['16.25.1', 420, 2300], EUW1_30301: ['16.25.1', 420, 1600] };
for (let i = 101; i <= 112; i++) GAMES[`KR_10${i}`] = ['16.25.1', 420, 1000 + i * 10];
let ids = { [P('kr1')]: ['KR_10100', 'KR_10101', 'KR_10102', 'KR_10103', 'KR_10120', 'KR_10121'], [P('kr2')]: ['KR_10103', 'KR_10104', 'KR_10105', 'KR_10106', 'KR_10107', 'KR_10108'], [P('eu1')]: ['EUW1_20201'], [P('em1')]: ['EUW1_30301'] };
const seen = [], asked = {}, late = new Set(['KR_10104']); // KR_10104 answers 429 once
const match = (id) => { const [v, q, len] = GAMES[id]; return { metadata: { matchId: id }, info: { gameVersion: v, queueId: q, mapId: q === 450 ? 12 : 11, gameDuration: len, gameCreation: Date.now() - 36e5, teams: [{ bans: [{ championId: 157 }, { championId: -1 }] }, { bans: [{ championId: 157 }] }],
  participants: [...BLUE, ...RED].map((c, i) => ({ participantId: i + 1, championId: c, teamPosition: ROLES[i % 5], teamId: i < 5 ? 100 : 200, win: i < 5 === (id !== 'KR_10103'), summoner1Id: 4, summoner2Id: 14, kills: i, deaths: 2, assists: 3, totalMinionsKilled: 150, neutralMinionsKilled: 4, puuid: i === 2 ? P('kr1') : P('x' + i), riotIdGameName: 'Secret' + i, goldEarned: 1e4, visionScore: 20, totalDamageDealtToChampions: 2e4,
    perks: { statPerks: { offense: 5005, flex: 5008, defense: 5011 }, styles: [{ style: 8100, selections: [8112, 8139, 8138, 8135].map((perk) => ({ perk })) }, { style: 8300, selections: [8306, 8347].map((perk) => ({ perk })) }] } })) } }; };
const timeline = { info: { frames: Array.from({ length: 13 }, (_, m) => ({ timestamp: m * 6e4, participantFrames: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, { totalGold: 500 + m * (i < 5 ? 350 : 300), minionsKilled: m * 6, jungleMinionsKilled: 0, xp: m * 400 }])),
  events: m === 1 ? [{ type: 'ITEM_PURCHASED', participantId: 1, timestamp: 61000, itemId: 1055 }, { type: 'ITEM_PURCHASED', participantId: 1, timestamp: 62000, itemId: 2003 }, { type: 'ITEM_UNDO', participantId: 1, beforeId: 2003, afterId: 0, timestamp: 63000 }, { type: 'SKILL_LEVEL_UP', levelUpType: 'NORMAL', participantId: 1, skillSlot: 1, timestamp: 61000 }] : [] })) } };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), [, host, ...rest] = u.pathname.split('/'), p = '/' + rest.join('/'), send = (v, s = 200, h = {}) => { res.writeHead(s, h); res.end(JSON.stringify(v)); };
  if (host === 'leaguepedia') { assert.strictEqual(req.headers['x-riot-token'], undefined, 'Leaguepedia never gets the key'); return send([{ Player: 'Faker', Team: 'T1', SoloqueueIds: 'Hide on bush#KR1' }]); }
  if (req.headers['x-riot-token'] !== KEY) return send({}, 403);
  (asked[host] ||= []).push(Date.now());
  seen.push(p);
  let m;
  if ((m = /leagues\/by-queue/.exec(p))) return send({ entries: p.includes('master') && !p.includes('grand') && host === 'kr' ? [{ puuid: P('kr1') }, { puuid: P('kr2') }] : p.includes('challenger') && host === 'euw1' ? [{ puuid: P('eu1') }] : [] });
  if (p.startsWith('/lol/league/v4/entries/')) return send(host === 'euw1' && p.endsWith('EMERALD/II') ? [{ puuid: P('em1') }] : []);
  if ((m = /league-exp\/v4\/entries\/RANKED_SOLO_5x5\/(\w+)\/(\w+)/.exec(p))) return send(host === 'euw1' && +u.searchParams.get('page') <= ({ 'GOLD/II': 3, 'MASTER/I': 1 }[`${m[1]}/${m[2]}`] || 0) ? [{ leaguePoints: 120 }, { leaguePoints: 7 }] : []);
  if ((m = /by-puuid\/([^/]+)\/ids$/.exec(p))) { assert(+u.searchParams.get('startTime') > Date.now() / 1000 - 3 * 86400); return send(ids[m[1]] || []); }
  if (p.endsWith('/timeline')) return send(timeline);
  if ((m = /matches\/(\w+)$/.exec(p))) { if (late.delete(m[1])) return send({}, 429, { 'retry-after': '1' }); return send(match(m[1])); }
  if (p.endsWith('/top')) return send(p.includes('kr') ? [{ championId: 103 }, { championId: 238 }] : [{ championId: 103 }]);
  if (p.includes('by-riot-id')) return send({ puuid: P('kr1') });
  if (p.includes('/region/by-game/')) return send({ region: 'kr' });
  send({}, 404);
}).listen(PORT);
const run = (key = KEY) => new Promise((ok, no) => execFile(process.execPath, [path.join(__dirname, 'count.js'), dir], { env: { ...process.env, RIOT_KEY: key, RIOT_BASE: `http://127.0.0.1:${PORT}/{host}`, LEAGUEPEDIA: `http://127.0.0.1:${PORT}/leaguepedia`, MINUTES: '1', WINDOW: '1000' } }, (e, out, err) => { assert(!(out + err).includes(KEY) && !(out + err).includes('Secret'), 'no key and no names in the log'); e ? no(new Error(out + err)) : ok(out.trim()); }));
const file = (f) => JSON.parse(fs.readFileSync(path.join(dir, 'site', f)));
(async () => {
  console.log(await run());
  let hi = file('hi.json'), ed = file('ed.json');
  assert.deepStrictEqual([hi.p, hi.old.p, hi.total, hi.by, ed.total, ed.by], ['16.25', '16.24', 10, { kr: 9, euw1: 1 }, 1, { euw1: 1 }]); // not the ARAM nor the remake
  assert.deepStrictEqual([hi.c[266].TOP, hi.old.c[266].TOP, hi.b[157], hi.bn], [[9, 8], [1, 1], 9, 9]);
  assert.deepStrictEqual([hi.lane.TOP[86], hi.gold.TOP], [[266, 10, 1, -240], { 86: -94, 266: 94 }]); // Garen lost 9 of his 10 against Aatrox, 500 gold behind at 10 in the 3 with a timeline: pulled toward even
  assert.deepStrictEqual(hi.help, { BOTTOM: { 145: -36, 222: 36 }, UTILITY: { 117: -36, 412: 36 } }); // the same 3 games: each half of the bottom lane 500 ahead or behind
  assert.deepStrictEqual(hi.len[266].TOP.reduce((a, b, i) => a + (i % 2 ? 0 : b), 0), 10); // the last patch's too
  const top = file('hi/266-TOP.json').games;
  assert.deepStrictEqual([top.length, top[0].b, top[0].k, top[0].g, top[0].o], [3, [[61, 1055]], [1], 500, 86]); // 1 game in 4 in full: KR_10100, KR_10104 and KR_10108
  assert.deepStrictEqual([file('hi/103-MIDDLE.json').games[0].pro, file('pros.json')], [['Faker', 'T1'], { kr1xxxxxxxxxxxxx: ['Faker', 'T1'] }]);
  assert.deepStrictEqual(file('runes/266.json').r.TOP[86], { '8112-8300': [11, 10] });
  assert.deepStrictEqual(file('alike.json')[103].n, 3);
  assert.deepStrictEqual([file('places.json').euw1.d['GOLD II'], file('places.json').euw1.lp], [6, [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]]);
  const drafts = file('drafts.json');
  assert.deepStrictEqual([drafts.length, drafts.filter((d) => d[1] === 'ed').length, drafts.filter((d) => !d[4]).length, drafts[0].slice(5, 15), drafts.flatMap((d) => d.slice(15))], [11, 1, 1, [...BLUE, ...RED], Array(3).fill(Array(5).fill(500))]); // KR_10103 is the one the first team lost
  const first = seen.filter((p) => /matches\/\w+$/.test(p)).length;
  ids = { [P('kr1')]: ['KR_10101', 'KR_10109', 'KR_10112'], [P('kr2')]: ['KR_10110', 'KR_10111', 'KR_10109'] }; // the second run: only new games are asked for
  console.log(await run());
  hi = file('hi.json');
  assert.deepStrictEqual([hi.total, hi.c[266].TOP[0], seen.filter((p) => /matches\/\w+$/.test(p)).length - first], [14, 13, 4]);
  assert.deepStrictEqual([file('hi/266-TOP.json').games.length, file('drafts.json').length], [4, 15]); // KR_10112 joined
  const t0 = Date.now(), old = await run('RGAPI-old').then(() => null, (e) => e.message); // Riot refuses an old key: it stops at once and keeps what it had
  assert(/refused the key \(403\)/.test(old) && Date.now() - t0 < 10000 && file('hi.json').total === 14, String(old));
  for (const [h, t] of Object.entries(asked)) for (let i = 0; i < t.length; i++) assert(t.filter((x) => x >= t[i] && x < t[i] + 950).length <= 100, `${h}: under Riot's 100 in its window`);
  console.log('ok: counts each game once over two runs, keeps the last patch, and stays under the limits');
  server.close();
  fs.rmSync(dir, { recursive: true });
})().catch((e) => { console.error(e); process.exit(1); });
