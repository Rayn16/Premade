// Counts ranked games for Premade's pick helper, tier list, champion pages and lane tips, and writes them as files the
// site serves (numbers/), so none of it is asked of our server any more. .github/workflows/numbers.yml runs it:
//   RIOT_KEY=... MINUTES=40 node data/count.js <folder>
// <folder>/state.json.gz is what the next run carries on from; <folder>/site goes on the site as numbers/:
//   hi.json, ed.json        every champion's games, wins and bans by role (the shape of our server's /riot/summary), each
//                           lane matchup, gold leads at 10 minutes (help: what an ADC and a support add to each other's),
//                           wins by game length
//   hi/266-TOP.json         the newest games of a champion in a role, in full (the shape of /riot/champ's games)
//   runes/266.json          its rune pages against each lane opponent (/riot/runes), places.json (/riot/places) and
//   alike.json              the champions the same players play (/riot/alike)
//   pros.json               pro players' accounts: the first 16 characters of Riot's id for one -> [name, team]
//   drafts.json             the newest 100,000 drafts, to score the pick helper with: [patch, hi or ed, time, minutes, 1
//                           when the first team won, that team's five champions from top to support, the other team's,
//                           and in 1 game in 4 the first team's gold lead at 10 minutes in each lane]
// hi: Master and up on Korea's, Europe West's and North America's ladders; ed: Emerald and Diamond on the last two.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');

const KEY = process.env.RIOT_KEY, BASE = process.env.RIOT_BASE || 'https://{host}.api.riotgames.com';
const SERVERS = { kr: 'asia', euw1: 'europe', na1: 'americas' };
const WINDOW = +process.env.WINDOW || 120000; // Riot counts calls over 2 minutes (shorter in the test)
const MOST = { asia: 90, americas: 90, europe: 40, kr: 60, euw1: 40, na1: 60 }; // calls in 2 minutes; Riot's limit is 100 on each, and Premade's lookups (up to 60) are mostly on Europe's
const SHARE = +process.env.SHARE || 1; // how much of MOST to use: 0.5 while our server counts with the same key too
const ROLES = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
const KEEP = 400, DRAFTS = 100000, PATCHES = 4, MIN = 10; // games kept in full for a champion in a role; patches the matchups go back; the fewest games of one worth writing
const LONG = [1500, 1800, 2100]; // game lengths: under 25 minutes, to 30, to 35, longer
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Math.round(Date.now() / 1000), today = () => new Date().toISOString().slice(0, 10);
const newer = (a, b) => { const [x, y] = a.split('.').map(Number), [u, v] = b.split('.').map(Number); return x - u || y - v; };
const inc = (t, ks, ...add) => { let o = t; for (const k of ks.slice(0, -1)) o = o[k] ||= {}; const v = (o[ks[ks.length - 1]] ||= add.map(() => 0)); add.forEach((n, i) => { v[i] += n; }); };
const shuffle = (a) => { for (let i = a.length; i > 1;) { const j = crypto.randomInt(i--); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---- Riot: one call at a time on each host, under MOST in 2 minutes
const made = {}, stats = { calls: 0, busy: 0 };
async function api(host, url, again = true) {
  const t = (made[host] ||= []);
  while (t.length && Date.now() - t[0] > WINDOW) t.shift();
  if (t.length >= MOST[host] * SHARE) { await sleep(WINDOW + 50 - (Date.now() - t[0])); return api(host, url, again); }
  t.push(Date.now());
  stats.calls++;
  const r = await fetch(BASE.replace('{host}', host) + url, { headers: { 'X-Riot-Token': KEY }, signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (r && r.ok) return r.json().catch(() => null);
  if (r && (r.status === 401 || r.status === 403)) throw new Error(`Riot refused the key (${r.status})`);
  if (r && r.status === 404) return null;
  if (r && r.status === 429) { stats.busy++; await sleep(1000 * Math.min(120, +r.headers.get('retry-after') || 10)); }
  return again ? sleep(1000).then(() => api(host, url, false)) : null;
}

// ---- a game (from server/worker.js, which counted them before): full ranked solo on Summoner's Rift, 15 minutes or more
const runesOf = (pk) => {
  const [a, b] = (pk && pk.styles) || [], s = (pk && pk.statPerks) || {};
  if (!a || !b || (a.selections || []).length !== 4 || (b.selections || []).length !== 2) return null;
  return [a.style, b.style, ...a.selections.map((x) => x.perk), ...b.selections.map((x) => x.perk), s.offense, s.flex, s.defense];
};
function gameOf(m) {
  const i = m && m.info, ps = (i && i.participants) || [], patch = i ? String(i.gameVersion || '').split('.').slice(0, 2).join('.') : '';
  if (!i || i.queueId !== 420 || i.mapId !== 11 || !(i.gameDuration >= 900) || ps.length !== 10 || !/^\d+\.\d+$/.test(patch)
    || !ps.every((x) => ROLES.includes(x.teamPosition) && Number.isInteger(x.championId)) || new Set(ps.map((x) => x.teamId + x.teamPosition)).size !== 10) return null;
  return { id: m.metadata.matchId, patch, at: Math.round(i.gameCreation / 1000), len: i.gameDuration, ps,
    bans: [...new Set((i.teams || []).flatMap((t) => ((t && t.bans) || []).map((b) => b && b.championId)))].filter((c) => Number.isInteger(c) && c > 0) };
}
// a player's code: 8 hex digits that can't be turned back into their account, to find one-tricks
const code = (u) => crypto.createHmac('sha256', String(KEY)).update(String(u)).digest('hex').slice(0, 8);
// gold, CS and XP at 10 minutes, buys (undone ones out) and skill order of each player, from the timeline
function readTimeline(tl) {
  const frames = (tl && tl.info && Array.isArray(tl.info.frames) && tl.info.frames) || [];
  if (!frames.length) return null;
  const buys = {}, skills = {};
  for (const f of frames) for (const e of f.events || []) {
    const p = e.participantId, b = buys[p];
    if (e.type === 'ITEM_PURCHASED') (buys[p] ||= []).push([Math.round(e.timestamp / 1000), e.itemId]);
    else if (e.type === 'ITEM_UNDO' && e.beforeId > 0 && b) { const i = b.map((x) => x[1]).lastIndexOf(e.beforeId); if (i >= 0) b.splice(i, 1); }
    else if (e.type === 'SKILL_LEVEL_UP' && e.levelUpType === 'NORMAL' && e.skillSlot >= 1 && e.skillSlot <= 4) (skills[p] ||= []).push(e.skillSlot);
  }
  const f10 = frames.find((f) => Math.abs(f.timestamp - 600000) <= 45000);
  const at10 = (id) => { const q = (f10 && f10.participantFrames && f10.participantFrames[id]) || {}; return [q.totalGold | 0, (q.minionsKilled | 0) + (q.jungleMinionsKilled | 0), q.xp | 0]; };
  return { buys, skills, at10: f10 ? at10 : null };
}

// ---- the counts. S.hi and S.ed: total, today and by server, and ps: patch -> { c, b, bn, lane, len, bot }
const fresh = () => ({ seen: {}, runes: {}, rn: 0, pros: {}, proq: [], proAt: 0, pools: {}, places: {}, drafts: [], ...Object.fromEntries(['hi', 'ed'].map((e) => [e, { total: 0, day: '', today: 0, by: {}, at: 0, ps: {} }])) });
const newestPatches = (o, n) => { for (const p of Object.keys(o).sort(newer).reverse().slice(n)) delete o[p]; };
function add(S, elo, server, g, tl) { // counts a game; the rows to keep in full (with a timeline)
  const T = S[elo], P = (T.ps[g.patch] ||= { c: {}, b: {}, bn: 0, lane: {}, len: {}, bot: {} }), R = (S.runes[g.patch] ||= {});
  const at = (t, r) => g.ps.find((x) => x.teamId === t && x.teamPosition === r), sides = [...new Set(g.ps.map((x) => x.teamId))];
  const long = LONG.filter((x) => g.len >= x).length, rows = [];
  for (const x of g.ps) {
    const c = x.championId, r = x.teamPosition, w = x.win ? 1 : 0, o = at(sides.find((t) => t !== x.teamId), r), rn = runesOf(x.perks);
    inc(P.c, [c, r], 1, w);
    inc(P.len, [c, r], ...LONG.concat(0).flatMap((_, i) => (i === long ? [1, w] : [0, 0])));
    if (rn) inc(R, [c, r, o.championId, `${rn[2]}-${rn[1]}`], 1, w);
    const [gx, go] = tl && tl.at10 ? [tl.at10(x.participantId), tl.at10(o.participantId)] : [null, null];
    if (c < o.championId) inc(P.lane, [r, c, o.championId], 1, w, gx ? gx[0] - go[0] : 0, gx ? 1 : 0); // each matchup once, from the lower champion's side
    if (!tl) continue;
    const mates = g.ps.filter((y) => y.teamId === x.teamId), team = (f) => mates.reduce((n, y) => n + (y[f] | 0), 0), pro = S.pros[x.puuid];
    rows.push([c, r, { p: g.patch, t: g.at, w, o: o.championId, g: gx ? gx[0] - go[0] : null, s: [x.summoner1Id, x.summoner2Id], rn, b: (tl.buys[x.participantId] || []).slice(0, 60), k: (tl.skills[x.participantId] || []).slice(0, 18),
      x: [x.kills, x.deaths, x.assists, x.totalMinionsKilled + x.neutralMinionsKilled], l: gx ? [gx[1] - go[1], gx[2] - go[2]] : null, a: mates.filter((y) => y !== x).map((y) => y.championId), e: g.ps.filter((y) => y.teamId !== x.teamId).map((y) => y.championId),
      m: [g.len, x.goldEarned | 0, x.visionScore | 0, x.totalDamageDealtToChampions | 0, team('kills'), team('totalDamageDealtToChampions')], u: code(x.puuid), pro: pro && pro.slice(0, 2) }]);
  }
  for (const c of g.bans) P.b[c] = (P.b[c] | 0) + 1;
  const gold = (t, r) => tl.at10(at(t, r).participantId)[0], lead = (r) => gold(sides[0], r) - gold(sides[1], r);
  S.drafts.push([g.patch, elo, g.at, Math.round(g.len / 60), at(sides[0], 'TOP').win ? 1 : 0, ...sides.flatMap((t) => ROLES.map((r) => at(t, r).championId)), ...(tl && tl.at10 ? [ROLES.map(lead)] : [])]);
  if (tl && tl.at10) sides.forEach((t, i) => inc(P.bot, [at(t, 'BOTTOM').championId, at(t, 'UTILITY').championId], 1, ...['BOTTOM', 'UTILITY'].map((r) => (i ? -1 : 1) * lead(r)))); // each bottom lane: games, the ADC's lead, the support's
  P.bn++;
  if (T.day !== today()) Object.assign(T, { day: today(), today: 0 });
  T.total++; T.today++; T.by[server] = (T.by[server] | 0) + 1; T.at = Math.max(T.at, g.at);
  S.rn++;
  newestPatches(T.ps, PATCHES);
  newestPatches(S.runes, 2);
  return rows;
}

// ---- the files
// each champion's own gold lead at 10 minutes in a role, with its opponents' own leads taken out: 12 rounds of averaging,
// 10 games count half. os: that role's lane table. A matchup's lead then needs only about 15 games to count half (LEAD),
// where its wins need about 1,000: on 35,487 games in December 2026 this named who's ahead in 57% of the lanes, and in
// 67% of the clearest fifth.
const LEAD = 15;
function ownLeads(os) {
  let own = {};
  for (let i = 0; i < 12; i++) {
    const t = {};
    for (const [c, l] of Object.entries(os)) for (const [o, [, , g, n]] of Object.entries(l)) if (n) { inc(t, [c], g + n * (own[o] || 0), n); inc(t, [o], n * (own[c] || 0) - g, n); }
    own = Object.fromEntries(Object.entries(t).map(([c, [g, n]]) => [c, g / (n + 10)]));
  }
  return own;
}
// what a champion adds to the lead of the one beside it in the bottom lane, whoever that is (30 games count half): about
// 80 gold more or less for a support, 40 for an ADC. rows: [champion, the one beside it, games, its lead in all of them]
function helps(rows) {
  let help = {};
  for (let i = 0; i < 12; i++) {
    const own = {}, t = {};
    for (const [c, by, n, g] of rows) inc(own, [c], g - n * (help[by] || 0), n);
    for (const [c, by, n, g] of rows) inc(t, [by], g - (n * own[c][0]) / (own[c][1] + 10), n);
    help = Object.fromEntries(Object.entries(t).map(([c, [g, n]]) => [c, g / (n + 30)]));
  }
  return Object.fromEntries(Object.entries(help).map(([c, g]) => [c, Math.round(g)]));
}
function summary(T) { // hi.json and ed.json
  const [p, was] = Object.keys(T.ps).sort(newer).reverse(), one = (q) => q && { p: q, c: T.ps[q].c, b: T.ps[q].b, bn: T.ps[q].bn };
  const all = {}, len = {}, lane = {}, gold = {}, sup = [], adc = []; // over every patch kept. len: champion -> role -> [games, wins] for each length in LONG
  for (const P of Object.values(T.ps)) {
    for (const [r, cs] of Object.entries(P.lane)) for (const [c, os] of Object.entries(cs)) for (const [o, v] of Object.entries(os)) inc(all, [r, c, o], ...v);
    for (const [c, rs] of Object.entries(P.len)) for (const [r, v] of Object.entries(rs)) inc(len, [c, r], ...v);
    for (const [a, ss] of Object.entries(P.bot)) for (const [s, [n, ga, gs]] of Object.entries(ss)) { sup.push([a, s, n, ga]); adc.push([s, a, n, gs]); }
  }
  for (const [r, cs] of Object.entries(all)) { // lane: role -> champion -> [opponent, games, wins, gold lead at 10, ...]; gold: role -> champion -> its own gold lead
    const own = ownLeads(cs);
    gold[r] = Object.fromEntries(Object.entries(own).map(([c, g]) => [c, Math.round(g)]));
    for (const [c, os] of Object.entries(cs)) for (const [o, [n, w, g, gn]] of Object.entries(os)) if (n >= MIN) {
      const d = (own[c] || 0) - (own[o] || 0); // what the two own leads give
      ((lane[r] ||= {})[c] ||= []).push(+o, n, w, Math.round(d + (g - gn * d) / (gn + LEAD)));
    }
  }
  return { ...one(p), old: one(was) || null, total: T.total, today: T.day === today() ? T.today : 0, by: T.by, at: T.at, done: now(), from: Object.keys(T.ps).sort(newer)[0], len, lane, gold, help: { BOTTOM: helps(adc), UTILITY: helps(sup) } };
}
function alike(pools) { // champion -> { n: players with it, list: the 10 champions they also have, closest first (cosine) }
  const n = new Map(), both = new Map(), out = {};
  for (const { c } of Object.values(pools)) for (const x of c) { n.set(x, (n.get(x) | 0) + 1); for (const y of c) if (y !== x) { const m = both.get(x) || both.set(x, new Map()).get(x); m.set(y, (m.get(y) | 0) + 1); } }
  for (const [c, m] of both) out[c] = { n: n.get(c), of: Object.keys(pools).length, list: [...m].filter(([, k]) => k >= 3).sort((a, b) => b[1] / Math.sqrt(n.get(b[0])) - a[1] / Math.sqrt(n.get(a[0]))).slice(0, 10) };
  return out;
}
function save(dir, S, rows) {
  const put = (f, v) => { const to = path.join(dir, 'site', f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, JSON.stringify(v)); };
  for (const e of ['hi', 'ed']) {
    put(`${e}.json`, summary(S[e]));
    for (const [k, list] of Object.entries(rows[e])) { // a champion's kept games: the new ones join, the oldest leave
      const f = path.join(dir, 'site', e, `${k}.json`), had = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)).games : [];
      put(`${e}/${k}.json`, { t: e === 'ed' ? 'ed' : '', role: k.split('-')[1], games: [...list, ...had].sort((a, b) => b.t - a.t).slice(0, KEEP) });
    }
  }
  const runes = {}; // champion -> role -> opponent -> page -> [games, wins], this patch and the last together
  for (const R of Object.values(S.runes)) for (const [c, rs] of Object.entries(R)) for (const [r, os] of Object.entries(rs)) for (const [o, ks] of Object.entries(os)) for (const [k, v] of Object.entries(ks)) inc(runes, [c, r, o, k], ...v);
  for (const [c, r] of Object.entries(runes)) put(`runes/${c}.json`, { p: Object.keys(S.runes).sort(newer).reverse(), n: S.rn, r });
  put('alike.json', alike(S.pools));
  put('places.json', S.places);
  put('pros.json', Object.fromEntries(Object.entries(S.pros).map(([u, p]) => [u.slice(0, 16), p.slice(0, 2)])));
  put('drafts.json', S.drafts = S.drafts.sort((a, b) => a[2] - b[2]).slice(-DRAFTS));
  fs.writeFileSync(path.join(dir, 'state.json.gz'), zlib.gzipSync(JSON.stringify(S)));
}

// ---- a run: every server at once, until time is up
async function run(dir, minutes) {
  const f = path.join(dir, 'state.json.gz'), S = fs.existsSync(f) ? { ...fresh(), ...JSON.parse(zlib.gunzipSync(fs.readFileSync(f))) } : fresh();
  let end = Date.now() + minutes * 60000;
  const left = () => Date.now() < end, rows = { hi: {}, ed: {} }, n = {};
  for (const [id, t] of Object.entries(S.seen)) if (t < now() - 4 * 86400) delete S.seen[id];
  const apex = {}; // server -> its Master and up
  const count = async (server) => {
    const region = SERVERS[server], entries = (l) => (Array.isArray(l) ? l : (l && l.entries) || []).map((e) => e && e.puuid).filter((x) => typeof x === 'string');
    const hi = [];
    for (const t of ['challenger', 'grandmaster', 'master']) hi.push(...entries(await api(server, `/lol/league/v4/${t}leagues/by-queue/RANKED_SOLO_5x5`)));
    const top = (apex[server] = new Set([...hi, ...Object.keys(S.pros).filter((u) => S.pros[u][2] === server)])), q = { hi: shuffle([...top]), ed: [] }, asked = new Set(), did = { hi: 0, ed: 0 };
    if (server !== 'kr') for (const t of ['EMERALD', 'DIAMOND']) for (const d of ['I', 'II', 'III', 'IV']) q.ed.push(...entries(await api(server, `/lol/league/v4/entries/RANKED_SOLO_5x5/${t}/${d}?page=${1 + crypto.randomInt(20)}`)));
    shuffle(q.ed);
    while (left() && q.hi.length + q.ed.length) {
      const elo = q.ed.length && (did.ed < did.hi || !q.hi.length) ? 'ed' : 'hi', who = q[elo].pop(); // as many of each
      if (asked.has(who)) continue;
      asked.add(who);
      const ids = await api(region, `/lol/match/v5/matches/by-puuid/${who}/ids?queue=420&type=ranked&count=100&startTime=${now() - 2 * 86400}`);
      for (const id of Array.isArray(ids) ? ids : []) {
        if (!left()) break;
        if (S.seen[id] || !/^[A-Z0-9]{2,6}_\d{5,15}$/.test(id)) continue;
        S.seen[id] = now();
        const g = gameOf(await api(region, `/lol/match/v5/matches/${id}`));
        if (!g) continue;
        const tl = +id.split('_')[1] % 4 ? null : readTimeline(await api(region, `/lol/match/v5/matches/${id}/timeline`)); // 1 game in 4 in full
        for (const [c, r, row] of add(S, elo, server, g, tl)) (rows[elo][`${c}-${r}`] ||= []).push(row);
        did[elo]++;
        n[server] = (n[server] | 0) + 1;
        if (elo === 'hi') for (const x of g.ps) if (top.has(x.puuid) && !asked.has(x.puuid)) q.hi.push(x.puuid); // they play today, so they're asked next
      }
    }
  };
  const errors = (await Promise.allSettled([...Object.keys(SERVERS).map((x) => count(x).catch((e) => { end = 0; throw e; })), pools(S, apex, left), places(S, left), pros(S, left)])).filter((x) => x.status === 'rejected').map((x) => x.reason.message);
  save(dir, S, rows);
  const all = Object.values(n).reduce((a, b) => a + b, 0);
  console.log(`${all} games counted (${Object.entries(n).map(([s, k]) => `${s} ${k}`).join(', ')}), ${S.hi.total + S.ed.total} in all; ${stats.calls} calls, ${stats.busy} times too busy${errors.length ? `; ${errors.join('; ')}` : ''}`);
  if (!all) process.exitCode = 1;
}

// the 8 champions with the most mastery points of some of each ladder's players a run (everyone in about a week)
async function pools(S, apex, left) {
  for (const [u, x] of Object.entries(S.pools)) if (x.at < now() - 30 * 86400) delete S.pools[u];
  await Promise.all(Object.keys(SERVERS).map(async (server) => {
    while (left() && !apex[server]) await sleep(200);
    for (const u of [...(apex[server] || [])].filter((x) => !(((S.pools[code(x)] || {}).at || 0) > now() - 7 * 86400)).slice(0, 60)) {
      if (!left()) return;
      const m = await api(server, `/lol/champion-mastery/v4/champion-masteries/by-puuid/${u}/top?count=8`), c = Array.isArray(m) ? m.map((x) => x && x.championId).filter((x) => Number.isInteger(x) && x > 0) : [];
      if (c.length) S.pools[code(u)] = { c, at: now() };
    }
  }));
}

// how many players each division has, and each 10 LP from Master up, once a day on each server (Profile's "Top 14% of EUW")
const APEX = ['CHALLENGER/I', 'GRANDMASTER/I', 'MASTER/I'], DIVS = ['DIAMOND', 'EMERALD', 'PLATINUM', 'GOLD', 'SILVER', 'BRONZE', 'IRON'].flatMap((t) => ['I', 'II', 'III', 'IV'].map((d) => `${t}/${d}`));
async function places(S, left) {
  await Promise.all(Object.keys(SERVERS).map(async (server) => {
    if ((S.places[server] || {}).at > Date.now() - 20 * 3600e3) return;
    const page = async (d, p) => { const l = left() ? await api(server, `/lol/league-exp/v4/entries/RANKED_SOLO_5x5/${d}?page=${p}`) : null; if (!Array.isArray(l)) throw new Error(`no ladder page on ${server}`); return l; };
    const lp = [], d = {};
    try {
      for (const a of APEX) for (let p = 1, l; (l = await page(a, p)).length; p++) for (const e of l) { const b = Math.min(500, Math.floor((e && e.leaguePoints) / 10) | 0); lp[b] = (lp[b] | 0) + 1; }
      for (const v of DIVS) { // its last page, by doubling and then halving
        let lo = 0, hi = 0, n = 0, size = 0;
        while (!hi || hi - lo > 1) { const p = hi ? (lo + hi) >> 1 : lo ? lo * 2 : 1, l = await page(v, p); if (l.length) { lo = p; n = l.length; if (p === 1) size = n; } else hi = p; }
        d[v.replace('/', ' ')] = lo ? (lo - 1) * size + n : 0;
      }
      S.places[server] = { at: Date.now(), d, lp: Array.from(lp, (x) => x | 0) };
    } catch (e) { if (left()) throw e; } // out of time: the next run asks again
  }));
}

// pro players: the Riot IDs on Leaguepedia (lol.fandom.com, CC BY-SA), read once a week, then their accounts
const riotIds = (s) => [...new Set(String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]*>|''':?|\[\[[^\]|]*\||\[\[|\]\]|\([^)]*\)/g, ',').split(/[,;\n•|]|\b[A-Z]{2,4}\d?:/)
  .map((x) => x.trim().replace(/\s*#\s*/, '#')).filter((x) => /^[^#]{3,16}#[\p{L}\p{N}]{2,5}$/u.test(x)))].slice(0, 5);
async function pros(S, left) {
  if (!S.proq.length && S.proAt < now() - 7 * 86400) {
    for (let off = 0, rows; off < 5000 && left(); off += 100) {
      const qs = new URLSearchParams({ tables: 'Players', fields: 'Player,Team,SoloqueueIds', where: 'Team != "" AND SoloqueueIds != ""', order_by: 'Players._pageName', limit: '100', offset: String(off), format: 'json' });
      rows = await fetch(`${process.env.LEAGUEPEDIA || 'https://lol.fandom.com/wiki/Special:CargoExport'}?${qs}`, { headers: { 'user-agent': 'Premade/1.0 (https://github.com/Rayn16/Premade)' }, signal: AbortSignal.timeout(20000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!Array.isArray(rows)) return; // the next run tries again
      for (const x of rows) if (x && x.Player != null) for (const id of riotIds(x.SoloqueueIds)) S.proq.push([id, String(x.Player).slice(0, 40), String(x.Team || '').slice(0, 40)]);
      if (rows.length < 100) break;
      await sleep(500);
    }
    S.proAt = now();
  }
  for (let i = 0; i < 300 && S.proq.length && left(); i++) {
    const [id, name, team] = S.proq.shift(), [g, t] = id.split('#'), h = i % 2 ? 'asia' : 'americas'; // accounts are on every region
    const a = await api(h, `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(g)}/${encodeURIComponent(t)}`), r = a && a.puuid && (await api(h, `/riot/account/v1/region/by-game/lol/by-puuid/${a.puuid}`));
    if (r && r.region) S.pros[a.puuid] = [name, team, String(r.region).toLowerCase(), now()];
  }
  for (const [u, p] of Object.entries(S.pros)) if (p[3] < now() - 21 * 86400) delete S.pros[u]; // no longer listed
}

module.exports = { add, fresh, gameOf, readTimeline, save, summary };
if (require.main === module) {
  if (!KEY) { console.error('RIOT_KEY is missing: add it under Settings > Secrets and variables > Actions'); process.exit(1); }
  fs.mkdirSync(process.argv[2], { recursive: true });
  run(process.argv[2], +process.env.MINUTES || 40);
}
