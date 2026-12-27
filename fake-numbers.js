// League's number files (data/count.js writes the real ones) from a test's own fixtures, without the minimums:
// numbers(context, () => ({ hi, ed, champ, runes, alike, places, pros })), asked for again on every request. hi and ed:
// { p, c, old, b, bn, total, by } ; champ(c, role, 'ed' or ''): that champion's games, null for no file. A matchup counts
// from the games of the champion that comes first in the fixtures. Give lane, gold, help or len in hi or ed to set them.
function lanes(sum, champ, e) {
  const lane = {}, gold = {}, seen = new Set();
  for (const [c, rs] of Object.entries(sum.c)) for (const r of Object.keys(rs)) {
    const by = {}, all = (champ(+c, r, e) || []).filter((g) => Number.isInteger(g.o)), mean = (l) => (l.length ? Math.round(l.reduce((n, g) => n + (g.g || 0), 0) / l.length) : 0);
    (gold[r] ||= {})[c] = mean(all);
    for (const g of all) (by[g.o] ||= []).push(g);
    for (const [o, l] of Object.entries(by)) {
      const k = [r, ...[+c, +o].sort((a, b) => a - b)].join(), low = +c < +o, w = l.filter((g) => g.w).length;
      if (seen.has(k)) continue;
      seen.add(k);
      ((lane[r] ||= {})[Math.min(c, o)] ||= []).push(Math.max(c, o), l.length, low ? w : l.length - w, (low ? 1 : -1) * mean(l));
    }
  }
  return { lane, gold, help: { BOTTOM: {}, UTILITY: {} }, len: {} };
}
const hash = (s) => [...s].reduce((h, x) => (h * 31 + x.charCodeAt(0)) | 0, 7) >>> 0; // another count: another done
const file = (d, f) => {
  const champ = d.champ || (() => null), m = /^(hi|ed)\/(\d+)-(\w+)\.json$/.exec(f), one = (s, e) => { const j = { old: null, today: 0, total: 0, by: {}, at: 0, ...lanes(s, champ, e), ...s }; return { ...j, done: s.done ?? hash(JSON.stringify([j, d.runes])) }; };
  if (f === 'hi.json') return d.hi && one(d.hi, '');
  if (f === 'ed.json') return d.ed && one(d.ed, 'ed');
  if (m) { const e = m[1] === 'ed' ? 'ed' : '', games = champ(+m[2], m[3], e); return games && games.length ? { t: e, role: m[3], games } : null; }
  if (f.startsWith('runes/')) { const r = (d.runes || {})[f.slice(6, -5)]; return r && { p: [], n: 0, r }; }
  return d[f.slice(0, -5)]; // alike, places, pros
};
const numbers = (ctx, get, asked = []) => ctx.route('**/numbers/**', (r) => {
  const f = new URL(r.request().url()).pathname.split('/numbers/')[1], j = file(get(), f);
  asked.push(f);
  return j ? r.fulfill({ json: j }) : r.fulfill({ status: 404, body: '' });
});
module.exports = { numbers, file };
