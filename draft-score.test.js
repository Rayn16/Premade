// node draft-score.test.js: the pick helper's numbers on 35,487 real ranked games (December 2026), each scored by numbers
// counted from the other games of its ladder. Fails when a change to the page, or to how data/count.js counts, calls
// fewer of them right than before. Prints each score.
require('./site/join');
const fs = require('fs'), zlib = require('zlib'), assert = require('assert');
const { summary } = require('./data/count.js');
const page = fs.readFileSync(`${__dirname}/site/index.html`, 'utf8');
// the page's own functions, as they stand: one line each, or to the closing brace
const cut = (name) => { const m = page.match(new RegExp(`\\n  (?:const ${name} = .*|function ${name}\\((?:.*\\}\\n|[\\s\\S]*?\\n  \\}\\n))`)); assert(m, `the page has no ${name} any more: point this test at what took its place`); return m[0]; };
const { use, winIn, leadOf, edgeOf, goldBlind, early, tiers } = new Function(`let S, tierMemo = {}; const numS = () => S, eloNow = () => '';
  ${['clamp', 'POS', 'K_WIN', 'adj', 'strong', 'advBase', 'tiers', 'winIn', 'quadAt', 'laneVs', 'leadOf', 'edgeOf', 'goldBlind', 'lateOf', 'early'].map(cut).join('')}
  return { use: (s) => { S = s; }, winIn, leadOf, edgeOf, goldBlind, early, tiers };`)();

// games: { p: patch, len: seconds, a and b: the two teams' champions by role, w: a won, gd: a's gold lead at 10 minutes in each lane }
const ROLES = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'], LONG = [1500, 1800, 2100];
const inc = (t, ks, ...add) => { let o = t; for (const k of ks.slice(0, -1)) o = o[k] ||= {}; const v = (o[ks[ks.length - 1]] ||= add.map(() => 0)); add.forEach((n, i) => { v[i] += n; }); };
function count(games) { // hi.json or ed.json from these games, as count.js's add() keeps them
  const ps = {};
  for (const g of games) {
    const P = (ps[g.p] ||= { c: {}, b: {}, bn: 0, lane: {}, len: {}, bot: {} }), long = LONG.filter((x) => g.len >= x).length;
    ROLES.forEach((r, i) => {
      for (const [c, w] of [[g.a[i], g.w], [g.b[i], 1 - g.w]]) { inc(P.c, [c, r], 1, w); inc(P.len, [c, r], ...[0, 1, 2, 3].flatMap((k) => (k === long ? [1, w] : [0, 0]))); }
      const lo = g.a[i] < g.b[i], d = g.gd[i];
      if (g.a[i] !== g.b[i]) inc(P.lane, [r, lo ? g.a[i] : g.b[i], lo ? g.b[i] : g.a[i]], 1, lo ? g.w : 1 - g.w, d == null ? 0 : lo ? d : -d, d == null ? 0 : 1);
    });
    if (g.gd[3] != null && g.gd[4] != null) for (const [t, s] of [[g.a, 1], [g.b, -1]]) inc(P.bot, [t[3], t[4]], 1, s * g.gd[3], s * g.gd[4]);
  }
  return summary({ total: games.length, today: 0, by: {}, at: 0, day: '', ps });
}

const read = (f) => JSON.parse(zlib.gunzipSync(fs.readFileSync(`${__dirname}/fixtures/real-games-${f}.json.gz`)));
const last = read('last-patch'); // the patch before, as our server had counted it: 23,494 and 6,861 games
const win = [], vs = [], lane = [], bot = [], blind = [], short = [], late = []; // [what the page says, what happened], both for the first team
for (const f of ['hi', 'ed']) {
  const games = read(f), old = { p: last.p, c: (f === 'ed' ? last.ed : last).old.c };
  for (let k = 0; k < 5; k++) { // each fifth, by what the other four say
    const S = { ...count(games.filter((_, i) => i % 5 !== k)), old };
    use(S);
    const most = ROLES.map((r) => [...tiers().by[r]].map(([c, [n]]) => [c, n]).sort((a, b) => b[1] - a[1]));
    for (const g of games.filter((_, i) => i % 5 === k)) {
      const won = g.w ? 1 : -1, [us, them] = [g.a, g.b].map((t) => Object.fromEntries(ROLES.map((r, i) => [r, t[i]])));
      const part = (x) => ROLES.reduce((n, r) => n + winIn(us[r], r, them[r])[x] - winIn(them[r], r, us[r])[x], 0), m = part('m'), l = part('l');
      if (g.p === S.p) { win.push([m + l, won]); vs.push([l, won]); }
      ROLES.forEach((r, i) => {
        if (g.gd[i] == null || g.a[i] === g.b[i]) return;
        lane.push([leadOf(S, r, g.a[i], g.b[i]), g.gd[i]]);
        blind.push([goldBlind(S, r, g.a[i], most[i]), g.gd[i]], [goldBlind(S, r, g.b[i], most[i]), -g.gd[i]]);
      });
      if (g.gd[3] != null && g.gd[4] != null) bot.push([edgeOf(S, 'BOTTOM', g.a[3], g.b[3]) + edgeOf(S, 'UTILITY', g.a[4], g.b[4]), g.gd[3] + g.gd[4]]);
      const e = early(S, us, them);
      if (Math.abs(e) >= 0.7 && g.len < 1500) short.push([e, won]);
      if (Math.abs(e) >= 0.7 && g.len >= 1800) late.push([-e, won]);
    }
  }
}
// how many of the calls were right, in the share of them it was surest of
const score = (calls, share = 1) => { const l = calls.map(([s, v]) => (s < 0 ? [-s, -v] : [s, v])).sort((a, b) => b[0] - a[0]).slice(0, Math.round(calls.length * share)); return [l.filter(([, v]) => v > 0).length / l.length, l.length]; };
// was: the score when this test was written (27 December 2026). Two standard errors lower is luck, more than that is
// worse. A change that scores better: put its number here.
const worse = [];
for (const [what, was, [p, n]] of [
  ['Balanced, who wins', 53.38, score(win)],
  ['Balanced, who wins, clearest fifth', 57.28, score(win, 0.2)],
  ['Balanced, what the lanes add', 50.49, score(vs)], // barely better than a coin, so this one only catches a wrong sign
  ['Matchups, who leads a lane at 10 minutes', 57.23, score(lane)],
  ['Matchups, who leads a lane, clearest fifth', 66.29, score(lane, 0.2)],
  ['Matchups, who leads the bottom lane', 57.37, score(bot)],
  ['Matchups, who leads the bottom lane, clearest fifth', 67.12, score(bot, 0.2)],
  ['Matchups before their laner is known', 54.79, score(blind)],
  ['Matchups before their laner is known, clearest fifth', 61.31, score(blind, 0.2)],
  ['"You win early", games under 25 minutes', 56.87, score(short)],
  ['"They win after 30 minutes", games over 30', 54.21, score(late)],
]) {
  const least = was - 200 * Math.sqrt((was / 100) * (1 - was / 100) / n), ok = 100 * p >= least; // no calls at all: not ok
  console.log(`${ok ? 'ok   ' : 'WORSE'} ${what}: ${(100 * p).toFixed(2)}% of ${n} right (was ${was.toFixed(2)}%, at least ${least.toFixed(2)}%)`);
  if (!ok) worse.push(what);
}
assert(!worse.length, `the pick helper calls fewer real games right than before: ${worse.join('; ')}`);
