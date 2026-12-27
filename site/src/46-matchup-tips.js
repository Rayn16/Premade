  // ---- League's numbers (What's new 274): counted from Riot's ranked games on GitHub (data/count.js), as plain files
  // beside this page, so no league question goes to our server. hi.json (Master and up) and ed.json (Emerald and
  // Diamond): riotSum and riotSum.ed. Asked for once an hour at most (a minute after a failure) by what shows them.
  const NUM = location.pathname.startsWith('/Premade/') ? '/Premade/numbers/' : 'numbers/'; // /Premade/test/ has no copy of its own
  let numNext = 0, numTried = false, numP = null;
  const numGet = (f) => { // null when there's no such file; GitHub down: the last copy the browser has
    const ask = (cache) => fetch(NUM + f, { cache }).then((r) => (r.ok ? r.json() : r.status === 404 ? null : Promise.reject(new Error(`HTTP ${r.status}`))));
    return ask('no-cache').catch(() => ask('force-cache'));
  };
  function numCheck() { // a promise, done once the numbers are in
    if (performance.now() < numNext) return numP;
    numNext = Infinity;
    return (numP = Promise.all(['hi.json', 'ed.json'].map((f) => numGet(f).catch((e) => void clog(`${f} failed: ${e.message}`)))).then(([hi, ed]) => {
      const was = riotSum;
      if (hi && hi.c && !(was && was.done === hi.done)) riotSum = { ...hi, ed: ed || (was && was.ed) || null };
      numNext = performance.now() + (hi ? 3600e3 : 60e3);
      $('eloBox').hidden = !edOn(); // Settings > Pregame: which games
      if (riotSum !== was || !numTried) { numTried = true; renderGame(); } // the pick helper says when it can't load them
    }));
  }
  const numKey = () => `${riotSum && riotSum.done}${eloNow()}`; // changes with new numbers and with your rank's
  // one of the smaller files, asked for once for each count (again a minute after a failure): what's known now, then redraw
  const numFiles = new Map(); // file -> { v (the count), at, used, d, p (a promise of d), bad }
  function numFile(f, redraw, read = (j) => j) {
    numCheck();
    const v = riotSum && riotSum.done, old = numFiles.get(f), now = performance.now();
    if (old) old.used = now;
    if (!riotSum || (old && old.v === v && !(old.bad && now - old.at > 60e3))) return old ? old.d : null;
    const t = { v, at: now, used: now, d: old ? old.d : null }; // the old answer until the new one comes
    t.p = numGet(f).then((j) => { t.d = read(j); }, () => { t.bad = true; }).then(() => { if (t.d) redraw(); return t.d; });
    for (const [x, o] of numFiles) if (/\/\w+-/.test(x) && now - o.used > 1800e3) numFiles.delete(x); // up to 500 games each
    numFiles.set(f, t);
    return t.d;
  }
  // The lanes in those files, S being riotSum or riotSum.ed. Tried on 35,487 real games (December 2026): the gold lead at
  // 10 minutes needs about 15 games to say something, a win rate against one champion about 1,000.
  const quadAt = (l, o) => { if (l) for (let i = 0; i < l.length; i += 4) if (l[i] === o) return i; return -1; };
  // c against o in a lane: [games, c's wins, c's gold lead at 10 minutes]; kept once, from the lower champion's side
  function laneVs(S, r, c, o) {
    const t = ((S && S.lane) || {})[r] || {}, lo = c < o, l = t[lo ? c : o], i = quadAt(l, lo ? o : c);
    return i < 0 ? null : lo ? [l[i + 1], l[i + 2], l[i + 3]] : [l[i + 1], l[i + 1] - l[i + 2], -l[i + 3]];
  }
  // the gold lead c should have over o at 10 minutes: the matchup's, else (under 10 games) what each one's own lead gives
  function leadOf(S, r, c, o) {
    const x = laneVs(S, r, c, o), own = ((S && S.gold) || {})[r] || {};
    return x ? x[2] : (own[c] | 0) - (own[o] | 0);
  }
  // the pick helper's number for c in a role: that lead, and in the bottom lane also what c adds to its partner's and o to
  // theirs, so an ADC's and a support's numbers add up to the lead of the whole bottom lane
  function edgeOf(S, r, c, o) {
    const by = ((S && S.help) || {})[r] || {};
    return leadOf(S, r, c, o) + (by[c] | 0) - (by[o] | 0);
  }
  // before their laner is known: over the lane's 10 most played champions still free, each as often as it's picked there.
  // most: [[champion, games], ...], most played first
  function goldBlind(S, r, c, most) {
    const l = most.filter(([o]) => o !== c).slice(0, 10), n = l.reduce((a, [, g]) => a + g, 0);
    return n ? l.reduce((a, [o, g]) => a + g * edgeOf(S, r, c, o), 0) / n : 0;
  }
  // how much more a champion wins long games (30 minutes or more) than short ones, few games pulled toward 0
  function lateOf(S, r, c) {
    const l = (((S && S.len) || {})[c] || {})[r] || [], a = l[0] + l[2] | 0, b = l[4] + l[6] | 0;
    return a < 20 || b < 20 ? 0 : ((l[5] + l[7]) / b - (l[1] + l[3]) / a) * 0.0005 / (0.0005 + 0.25 / a + 0.25 / b);
  }
  // one champion, for the line on its page: over 0 early, under 0 late
  const earlyOf = (S, r, c) => (((S.gold || {})[r] || {})[c] | 0) / 1000 - 9 * lateOf(S, r, c);
  // a draft: us and them are { role: champion }, all five in. 0.7 or more: we win early and they win after 30 minutes,
  // -0.7 or less the other way, else nothing worth saying (2 of 3 drafts)
  const early = (S, us, them) => Object.keys(us).reduce((s, r) => s + leadOf(S, r, us[r], them[r]) / 1000 - 9 * (lateOf(S, r, us[r]) - lateOf(S, r, them[r])), 0);
  const LEAD = 150; // gold at 10 that makes a lane good or hard
  const numS = (e = eloNow()) => (e ? riotSum && riotSum.ed : riotSum); // the numbers you go by
  const tens = (g) => (Math.sign(g) * Math.round(Math.abs(g) / 10)) / 10 || 0; // gold in hundreds, to the nearest 10: the scores' size, so they share their colours
  const goldTxt = (h) => { const v = Math.round(Math.abs(h) * 10) * 10; return `${!v ? '' : h > 0 ? '+' : '−'}${v}`; }; // hundreds as gold: +220
  // what players do on a champion in a role: its last 500 games (without the players): the most popular rune page,
  // spells, build and skill order. This patch's games once there are 30. Champ select puts the runes, spells and build on
  // for you; champion pages show it all.
  function topFile(c, role, e) { // [its file, how to read it], null while there's none to ask for
    const S = numS(e), rs = (S && (S.c[c] || (S.old && S.old.c && S.old.c[c]))) || {}, r = role || Object.keys(rs).sort((a, b) => rs[b][0] - rs[a][0])[0];
    return S && c > 0 && POS[r] ? [`${e || 'hi'}/${c}-${r}.json`, (j) => topFrom({ t: e, patch: S.p, role: r, roles: rs, games: (j && j.games) || [] }, S, c)] : null;
  }
  async function topGet(c, role = '', e = '') { // e: 'ed' for Emerald and Diamond's games
    await numCheck();
    const f = topFile(c, role, e);
    if (!f) return null;
    numFile(f[0], () => {}, f[1]);
    return numFiles.get(f[0]).p;
  }
  function topNow(c, role, redraw, e = '') { // what's known now, asking for it when it isn't (then redraw)
    numCheck();
    const f = topFile(c, role, e);
    return f && numFile(f[0], redraw, f[1]);
  }
  // Numbers at your rank: Emerald and Diamond's games (riotSum.ed) for players below Master (their Solo/Duo rank in League's client, or as Profile last had it), unless Settings > Pregame
  // picks the games (opts.elo). The pick helper goes by them, and builds and champion pages while they have enough games, else by high elo.
  const eloIn = (e, big) => (e ? 'Emerald and Diamond' : big ? 'High elo' : 'high elo');
  const eloOf = (e) => (e ? 'Emerald and Diamond' : 'Master and up');
  const edOn = () => !!(riotSum && riotSum.ed && riotSum.ed.total > 0);
  function eloNow() {
    if (!edOn() || opts.elo === 'hi') return '';
    const q = (rankNow || (proMine && proMine.rk) || {}).RANKED_SOLO_5x5, i = q ? TIERS.indexOf(q.tier) : -1;
    return opts.elo === 'ed' || (i >= 0 && i < 7) ? 'ed' : '';
  }
  async function topMine(c, role) { const e = eloNow(), t = e ? await topGet(c, role, e) : null; return topOk(t) ? t : topGet(c, role); }
  function topMineNow(c, role, redraw) { const e = eloNow(), t = e ? topNow(c, role, redraw, e) : null; return topOk(t) ? t : topNow(c, role, redraw); }
  function topFrom(j, S, c) { // j: a champion's kept games in a role; its record there and against each opponent from S, every game counted
    const ok = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isInteger), all = j.games.filter((g) => g && typeof g === 'object' && (g.w === 0 || g.w === 1));
    const now = all.filter((g) => g.p === j.patch), games = now.length >= 30 ? now : all;
    const most = (list) => { const m = new Map(); for (const [k, w] of list) { const v = m.get(k) || [0, 0]; v[0]++; v[1] += w; m.set(k, v); } return [...m].sort((a, b) => b[1][0] - a[1][0])[0]; }; // [key, [games, wins]]
    const rn = most(games.filter((g) => ok(g.rn, 11)).map((g) => [g.rn.join(','), g.w])), sp = most(games.filter((g) => ok(g.s, 2)).map((g) => [g.s.slice().sort((a, b) => a - b).join(','), g.w]));
    const rec = (x) => ((((x && x.c) || {})[c] || {})[j.role] || [0, 0]), one = rec(S), was = rec(S.old), [n, w] = one[0] >= 30 ? one : [one[0] + was[0], one[1] + was[1]];
    const lt = (S.lane || {})[j.role] || {}, foes = new Set(Object.keys(lt).map(Number).filter((o) => quadAt(lt[o], c) >= 0));
    for (let i = 0; i < (lt[c] || []).length; i += 4) foes.add(lt[c][i]);
    const bOf = (g) => (Array.isArray(g.b) ? g.b.filter((x) => ok(x, 2)) : []), skOk = (k) => Array.isArray(k) && k.length >= 9 && k.every((x) => x >= 1 && x <= 4);
    // one-tricks: the players (by their code, u) with the most of these games, 3 or more, with their own most common
    // runes and spells, their buys and skill orders
    const by = new Map();
    for (const g of all) if (typeof g.u === 'string') by.set(g.u, [...(by.get(g.u) || []), g]);
    const ones = [...by.values()].filter((l) => l.length >= 3).sort((a, b) => b.length - a.length).slice(0, 3).map((l) => {
      const r = most(l.filter((g) => ok(g.rn, 11)).map((g) => [g.rn.join(','), g.w])), s = most(l.filter((g) => ok(g.s, 2)).map((g) => [g.s.slice().sort((a, b) => a - b).join(','), g.w]));
      return { n: l.length, w: l.filter((g) => g.w).length, rn: r ? r[0].split(',').map(Number) : null, s: s ? s[0].split(',').map(Number) : null, buys: l.map(bOf).filter((b) => b.length), skills: l.map((g) => g.k).filter(skOk) };
    });
    // pro players' games (Leaguepedia's name and team, pro), newest first (t: when, in seconds)
    const pros = all.filter((g) => Array.isArray(g.pro) && typeof g.pro[0] === 'string').slice(0, 5)
      .map((g) => ({ name: g.pro[0], team: String(g.pro[1] || ''), at: (+g.t || 0) * 1000, w: g.w, o: Number.isInteger(g.o) ? g.o : 0, rn: ok(g.rn, 11) ? g.rn : null, s: ok(g.s, 2) ? g.s : null, b: bOf(g) }));
    return { elo: j.t === 'ed' ? 'ed' : '', role: POS[j.role] ? j.role : '', roles: j.roles && typeof j.roles === 'object' ? j.roles : {}, patch: one[0] >= 30 ? String(j.patch) : '', n, w, kept: games.length, all,
      runes: rn ? { perks: rn[0].split(',').map(Number), n: rn[1][0], w: rn[1][1] } : null, spells: sp ? sp[0].split(',').map(Number) : null,
      buys: games.map(bOf).filter((b) => b.length), bw: games.filter((g) => bOf(g).length).map((g) => g.w), skills: games.map((g) => g.k).filter(skOk), ones, pros,
      vs: [...foes].map((o) => { const [n, w, gold] = laneVs(S, j.role, c, o); return { c: o, n, w, gold }; }).sort((a, b) => b.n - a.n) };
  }
  const topOk = (t) => !!t && t.kept >= 10; // enough games to go by
  // each role's numbers: each champion's games and wins in each role this patch, with the last patch
  // added while this one has under 500 games (by), and each patch on its own (now, was). ban: the games each champion
  // was banned in, of bn games (b and bn). adj: a win rate pulled
  // toward 50% (or e) while games are few. e: 'ed' for Emerald and Diamond's games, '' for Master and up (your rank's, unless given).
  function tiers(e = eloNow()) {
    const s = numS(e);
    if (!s || !s.c || typeof s.c !== 'object') return null;
    if (tierMemo[e] && tierMemo[e].s === s) return tierMemo[e];
    const games = (c) => Object.values(c).reduce((n, r) => n + ((r && Array.isArray(r.TOP) ? r.TOP[0] : 0) | 0), 0) / 2; // two of each role a game
    const old = s.old && s.old.c && typeof s.old.c === 'object' ? s.old : null, both = games(s.c) < 500 && !!old, by = {}, now = {}, was = {}, ban = new Map();
    const add = (m, c, v) => { const x = m.get(c) || [0, 0]; m.set(c, [x[0] + (v[0] | 0), x[1] + (v[1] | 0)]); };
    for (const [src, one] of [[s.c, now], [old && old.c, was]]) for (const [c, rs] of Object.entries(src || {})) for (const [role, v] of Object.entries(rs || {})) {
      if (!POS[role] || !Array.isArray(v) || !(+c > 0)) continue;
      add((one[role] ||= new Map()), +c, v);
      if (one === now || both) add((by[role] ||= new Map()), +c, v);
    }
    let bn = 0;
    for (const x of both ? [s, old] : [s]) if (x.b && typeof x.b === 'object' && x.bn > 0) { bn += x.bn | 0; for (const [c, v] of Object.entries(x.b)) if (+c > 0) ban.set(+c, (ban.get(+c) || 0) + (v | 0)); }
    return (tierMemo[e] = { s, by, now, was, ban, bn, n: Math.round(games(s.c) + (both ? games(old.c) : 0)), patches: (both ? [s.p, old.p] : [s.p]).filter((v) => /^\d+\.\d+$/.test(v)) });
  }
  // a champion rising or falling in a role since last patch: its win rate 3 standard errors or more apart (30 games or
  // more in each), so not chance (at 2, luck alone marks 11 of about 200). null when it isn't.
  function trendOf(t, c, role) {
    const a = t.now[role] && t.now[role].get(c), b = t.was[role] && t.was[role].get(c);
    if (!a || !b || a[0] < 30 || b[0] < 30) return null;
    const p = (a[1] + b[1]) / (a[0] + b[0]), d = a[1] / a[0] - b[1] / b[0];
    return d && Math.abs(d) >= 3 * Math.sqrt(p * (1 - p) * (1 / a[0] + 1 / b[0])) ? { up: d > 0, text: `${d > 0 ? 'Rising' : 'Falling'}: ${pct(a[1] / a[0])} won in ${a[0]} games this patch, ${pct(b[1] / b[0])} in ${b[0]} last patch` } : null;
  }
  const adj = (w, n, k = K_WIN, e = 0.5) => (w + k * e) / (n + k); // k games toward e
  // a champion's high elo win rate in a role as far as it can be known (What's new 272): this patch's, pulled by K_WIN
  // games toward last patch's (itself pulled toward 50%). On 35,487 real games a champion changes by about 0.8 points from
  // patch to patch, while champions differ by 1.9, so last patch says more than a few hundred games of this one.
  const strong = (c, r, t = tiers()) => { const at = (m) => (m && m[r] && m[r].get(c)) || [0, 0], [n, w] = at(t && t.now), [n0, w0] = at(t && t.was); return adj(w, n, K_WIN, adj(w0, n0)); };
  const recIn = (c, role) => { const t = tiers(); return (t && t.by[role] && t.by[role].get(c)) || [0, 0]; }; // [games, wins]
  // a role a champion plays (What's new 216): one League lists for it (Riot's recommended positions), else a fifth or more
  // of its games in t, so a few off-role games (Katarina's 10 of 68 as an ADC) don't put it in that role's lists
  function playsIn(c, role, t = tiers()) {
    const rp = champPos && champPos[c] && champPos[c].recommendedPositions;
    if (Array.isArray(rp) && rp.length) return rp.includes(role);
    const all = Object.values(t.by).reduce((n, m) => n + ((m.get(c) || [0])[0] | 0), 0);
    return ((t.by[role] && t.by[role].get(c)) || [0])[0] >= all / 5; // ponytail: a fifth, from patch 16.22's high elo (Katarina 15% as an ADC, Yasuo 23%); tune with real drafts
  }
  const TIERS_AT = [['S', 0.515], ['A', 0.505], ['B', 0.495], ['C', 0.485], ['D', 0]];
  const tierOf = (c, r, t) => { const v = strong(c, r, t); return TIERS_AT.find(([, m]) => v >= m)[0]; };
  // the tier list (Pregame): champions with 10 high elo games or more in a role they play, best first, with a tier from
  // their win rate from last patch's on (strong), that win rate and how often they're picked. Your role in champ select, else the one picked
  // above it, else the one you play most. Emerald and Diamond's games instead when picked above it, or for your rank
  // (eloNow) once that role has a champion with 10 of them.
  function renderTier() {
    riotCheck();
    numCheck();
    renderTryDraft(); // beside it, outside champ select
    const ed = edOn() ? tiers('ed') : null, role = tierRole || myPos() || usualRole();
    const e = !ed ? '' : tierElo ?? (eloNow() && [...(ed.by[role] || [])].some(([, [n]]) => n >= 10) ? 'ed' : ''), t = e ? ed : tiers('');
    $('tierBox').hidden = !t || !t.n;
    if ($('tierBox').hidden) return;
    if (!ddVersion) ddSoon();
    for (const b of $('tierRoles').children) b.setAttribute('aria-selected', String(b.dataset.role === role));
    $('tierEloBox').hidden = !ed;
    $('tierElo').value = e;
    const rows = [...(t.by[role] || [])].filter(([c, [n]]) => n >= 10 && playsIn(c, role, t) && champOf(c)).sort((a, b) => strong(b[0], role, t) - strong(a[0], role, t));
    const key = `${role} ${e} ${t.n} ${t.bn} ${rows.join(';')} ${ddVersion} ${tierAll}`, bans = t.bn >= 100; // ban rates once 100 games' bans are counted
    if ($('tierBox').dataset.key === key) return;
    $('tierBox').dataset.key = key;
    $('tierTipNote').textContent = `${POS[role]} in ${t.n.toLocaleString('en-US')} ${eloOf(e)} games${t.patches.length ? `, patch ${t.patches.map(patchName).join(' and ')}` : ''}.${t.was[role] ? ' Win rates start from last patch’s.' : ''}`;
    $('tierNote').hidden = !!rows.length;
    $('tierNote').textContent = 'No champion has 10 games here yet.';
    $('tierBan').hidden = !bans;
    const s = rows.filter(([c]) => tierOf(c, role, t) === 'S'), shown = tierAll ? rows : s.length >= 3 ? s : rows.slice(0, 3); // What's new 202: S tier first (3 at least), See more for the rest
    $('tierMore').hidden = shown.length === rows.length && !tierAll;
    $('tierMore').textContent = tierAll ? 'See less' : 'See more';
    $('tierMore').setAttribute('aria-expanded', String(tierAll));
    $('tierRows').replaceChildren(...shown.map((r) => {
      const [c, [n]] = r, tr = document.createElement('tr'), k = tierOf(c, role, t), trd = trendOf(t, c, role), [now, was] = [t.now, t.was].map((m) => m[role] && m[role].get(c));
      tr.innerHTML = '<td><button type="button" class="who champlink"><img class="pic0" alt=""><b></b></button></td><td><span class="tl"></span></td><td></td><td></td><td hidden></td>';
      tr.querySelector('img').src = champImg(c);
      tr.querySelector('b').textContent = champName(c);
      tr.querySelector('button').title = `Open ${champName(c)}’s page`;
      tr.querySelector('.tl').textContent = tr.querySelector('.tl').dataset.t = k;
      tr.children[2].textContent = `${(100 * strong(c, role, t)).toFixed(1)}%`; // the list's order; the games themselves in its title
      tr.children[2].title = [now ? `This patch: won ${now[1].toLocaleString('en-US')} of ${now[0].toLocaleString('en-US')}.` : 'No games this patch yet.', was && was[0] ? `Last patch: ${(100 * was[1] / was[0]).toFixed(1)}% of ${was[0].toLocaleString('en-US')}.` : ''].filter(Boolean).join(' ');
      if (trd) tr.children[2].append(Object.assign(document.createElement('span'), { className: `trend ${trd.up ? 'up' : 'down'}`, textContent: trd.up ? '▲' : '▼', title: trd.text }));
      tr.children[3].textContent = `${n} · ${pct(n / Math.max(1, t.n))} picked`;
      tr.children[4].hidden = !bans;
      tr.children[4].textContent = pct((t.ban.get(c) || 0) / Math.max(1, t.bn));
      tr.addEventListener('click', () => openChamp(c, role, e));
      return tr;
    }));
  }
  let tierAll = false; // See more: every tier, folded again on a role or games change
  for (const b of $('tierRoles').children) b.addEventListener('click', () => { tierRole = b.dataset.role; tierAll = false; renderGame(); });
  $('tierElo').addEventListener('change', () => { tierElo = $('tierElo').value; tierAll = false; renderGame(); });
  $('tierMore').addEventListener('click', () => { tierAll = !tierAll; renderGame(); });
  const vsText = (v) => `${champName(v.c)}, ${pct(v.w / v.n)} won in ${v.n} games${v.gold == null ? '' : ` (${v.gold >= 0 ? '+' : '−'}${Math.abs(v.gold)} gold at 10)`}`;

  // ---- matchup tips: playing your champion against their champion in your lane, before the game (champ select and the
  // loading screen) and while you're dead (deadTips: Riot's rules keep advice out of the game itself, and Rayan's Riot
  // contact said yes to this); on the Game page all game (What's new 239, Rayan's call). From the high elo games (how
  // the matchup goes, gold and CS at 10 minutes, the runes, spells and early items players take in it, and what their
  // champion takes against yours; 5 games or more), your own games against it, the two champions' range and damage,
  // Riot's own tips for both (Data Dragon's allytips and enemytips) and your matchup note. Nothing from other sites.
  // sheet: its passive and Q, W, E and R for champ select's cheat sheet (csSheet), each with its icon, cooldown at each
  // rank and the first sentence of Riot's own text for it
  const riotTipsOf = new Map(); // a champion's Data Dragon id -> { ally, enemy, r (its ultimate's cooldown at each rank), sheet }: Riot's tips, null while they load
  const firstLine = (t) => String(t || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s/)[0];
  function riotTips(c) {
    if (!riotTipsOf.has(c.id) && ddVersion) {
      riotTipsOf.set(c.id, null);
      const v = ddVersion;
      fetch(`${DD}/cdn/${v}/data/en_US/champion/${c.id}.json`).then((r) => r.json())
        .then((j) => {
          const d = j.data[c.id], r = ((d.spells || [])[3] || {}).cooldown;
          const sheet = [['Passive', d.passive, 'passive'], ...(d.spells || []).slice(0, 4).map((x, i) => ['QWER'[i], x, 'spell'])].filter(([, x]) => x && typeof x === 'object')
            .map(([key, x, dir]) => ({ key, name: String(x.name || ''), icon: x.image && x.image.full ? `${DD}/cdn/${v}/img/${dir}/${x.image.full}` : '', cd: key === 'Passive' ? '' : x.cooldownBurn ? `${String(x.cooldownBurn).replace(/\//g, ', ')} s` : '', note: firstLine(x.description) }));
          return { ally: (d.allytips || []).map(String), enemy: (d.enemytips || []).map(String), r: Array.isArray(r) ? r.filter((v) => v > 0) : [], sheet };
        })
        .catch(() => ({ ally: [], enemy: [], r: [], sheet: [] })).then((t) => { riotTipsOf.set(c.id, t); renderGame(); });
    }
    return riotTipsOf.get(c.id) || null;
  }
  const sgn = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v))}`;
  const most = (list) => { const m = new Map(); for (const x of list) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1])[0] || null; }; // [the most common, how often]
  const spellsText = (k) => String(k).split(',').map((x) => SPELLS[x] || 'a spell').join(' + ');
  // the keystone and summoner spells most of these games took, and the usual ones when they differ: "Electrocute (6 of
  // 8 games; usually Arcane Comet) and Flash + Ignite (8 of 8 games)"
  function picksIn(games, usual) {
    const rn = games.filter((g) => Array.isArray(g.rn) && g.rn.length === 11), ks = most(rn.map((g) => g.rn[2]));
    const sp = games.filter((g) => Array.isArray(g.s) && g.s.length === 2), two = most(sp.map((g) => g.s.slice().sort((a, b) => a - b).join(',')));
    const out = [];
    if (rn.length >= 5 && ks && 2 * ks[1] >= rn.length && runeName(ks[0])) out.push(`${runeName(ks[0])} (${ks[1]} of ${rn.length} games${usual && usual.runes && usual.runes.perks[2] !== ks[0] && runeName(usual.runes.perks[2]) ? `; usually ${runeName(usual.runes.perks[2])}` : ''})`);
    if (sp.length >= 5 && two && 2 * two[1] >= sp.length) out.push(`${spellsText(two[0])} (${two[1]} of ${sp.length} games${usual && usual.spells && usual.spells.slice().sort((a, b) => a - b).join(',') !== two[0] ? `; usually ${spellsText(usual.spells.slice().sort((a, b) => a - b).join(','))}` : ''})`);
    return out.join(' and ');
  }
  const tipsMemo = new Map(); // the tips for each matchup asked for, while what they come from stays the same
  // duo: their other bot laner, for an ADC or a support (0 while unknown): tips against them go with the lane's, from
  // your notes, the two champions and Riot's own tips, and with only them known
  function tipsFor(mine, foe, role, duo = 0) {
    const a = champOf(mine), b = champOf(foe), d = DUO[role] && duo !== foe && duo !== mine ? champOf(duo) : null;
    if (!a || a === b || !(b || d)) return null;
    const top = topMineNow(mine, role, renderGame), them = b ? topMineNow(foe, role, renderGame) : null, ta = riotTips(a), tb = b && riotTips(b), td = d && riotTips(d);
    const key = [mine, foe, role, duo, notes[noteKey(mine, foe)] || '', notes[noteKey(mine, duo)] || '', deepVer, numKey(), !!ddItems, !!runeNames].join(), hit = tipsMemo.get(key);
    if (hit && hit.top === top && hit.them === them && hit.ta === ta && hit.tb === tb && hit.td === td) return hit.out;
    const A = a.name, B = b && b.name, D = d && d.name, lines = [], note = b && notes[noteKey(mine, foe)];
    let vsHi = null; // the high elo numbers, which the Game page draws (What's new 239)
    const kind = (x) => { const r = +((x.stats || {}).attackrange) || 0; return `${x.name} is ${r ? (r < 300 ? 'a melee ' : 'a ranged ') : 'a '}${String((x.tags || [])[0] || 'champion').toLowerCase()} with mostly ${isMagic(x) ? 'magic' : 'physical'} damage`; };
    if (note) lines.push(`Your note: ${note}`);
    const vs = b ? ((top && top.all) || []).filter((g) => g.o === foe) : [], ln = b && laneVs(numS(), role, mine, foe); // the kept games, and the matchup in every game counted
    if (ln) {
      const [n, w] = ln, gold = 100 * tens(ln[2]), l = vs.map((g) => (Array.isArray(g.l) ? g.l[0] : NaN)).filter(Number.isFinite), cs = l.length >= 5 ? l.reduce((x, y) => x + y, 0) / l.length : null;
      lines.push(`${eloIn(eloNow(), true)}: ${A} won ${w} of ${n} games against ${B}, ${goldTxt(gold / 100)} gold${cs == null ? '' : ` and ${sgn(cs)} CS`} at 10 minutes. ${gold <= -LEAD ? `A hard matchup for ${A}.` : gold >= LEAD ? `A good matchup for ${A}.` : 'An even matchup.'}`);
      vsHi = { w, n, gold, cs, line: lines[lines.length - 1] };
    }
    if (b) {
      const mg = myGames().filter((g) => g.mode === 'CLASSIC').map((g) => { const m = g.ps[g.me], o = m.l ? g.ps.find((p) => p.t !== m.t && p.l === m.l) : null; return o && o.c === foe ? m : null; }).filter(Boolean);
      const on = mg.filter((m) => m.c === mine);
      if (mg.length) lines.push(`You: ${mg.filter((m) => m.w).length} of ${mg.length} games won${on.length === mg.length ? ` on ${A}` : ''} against ${B} in your lane${on.length && on.length < mg.length ? `, ${on.filter((m) => m.w).length} of ${on.length} on ${A}` : ''}.`);
      const ra = +((a.stats || {}).attackrange) || 0, rb = +((b.stats || {}).attackrange) || 0, melee = (r) => r < 300;
      lines.push(`${kind(b)}, so ${isMagic(b) ? 'magic resist' : 'armor'} helps against them.${ra && rb && (melee(ra) !== melee(rb) || Math.abs(ra - rb) >= 75) ? (ra > rb ? ` You outrange ${B}: ${ra} against ${rb}.` : ` ${B} outranges you: ${rb} against ${ra}.`) : ''}`);
      for (const t of ((tb && tb.enemy) || []).slice(0, 2)) lines.push(`Riot’s tip against ${B}: ${t}`);
      if (ddItems && vs.length >= 15) { // items high elo players have by 15 minutes against them more often than usual (15 games and 30 points more: 3 in 4 of these hold in other games, from 5 games and 20 points 38%)
        const early = (g) => new Set((Array.isArray(g.b) ? g.b : []).filter(([t, id]) => t <= 900 && ddItems[id] && !ddItems[id].use && (ddItems[id].gold >= 900 || ddItems[id].boots)).map(([, id]) => id));
        const here = vs.filter((g) => Array.isArray(g.b) && g.b.length).map(early), all = top.all.filter((g) => Array.isArray(g.b) && g.b.length).map(early), share = (l, id) => l.filter((x) => x.has(id)).length / l.length;
        const more = here.length < 15 ? [] : [...new Set(here.flatMap((x) => [...x]))].map((id) => [id, share(here, id), share(all, id)]).filter(([, h, u]) => h >= 0.4 && h - u >= 0.3).sort((x, y) => y[1] - y[2] - (x[1] - x[2])).slice(0, 2);
        if (more.length) lines.push(`Against ${B}, high elo ${A} players more often have ${more.map(([id, h, u]) => `${itemName(id)} by 15 minutes (${Math.round(h * here.length)} of ${here.length} games, ${pct(u)} usually)`).join(' and ')}.`);
      }
      const theirs = picksIn(((them && them.all) || []).filter((g) => g.o === mine), them);
      if (theirs) lines.push(`Against ${A}, high elo ${B} players take ${theirs}.`);
    }
    if (d) {
      const dn = notes[noteKey(mine, duo)];
      if (dn) lines.push(`Your note against ${D}: ${dn}`);
      lines.push(`${kind(d)}${b && isMagic(b) === isMagic(d) ? `, like ${B}, so ${isMagic(d) ? 'magic resist' : 'armor'} helps against both` : `, so ${isMagic(d) ? 'magic resist' : 'armor'} helps against them`}.`);
      for (const t of ((td && td.enemy) || []).slice(0, 1)) lines.push(`Riot’s tip against ${D}: ${t}`);
    }
    for (const t of ((ta && ta.ally) || []).slice(0, 1)) lines.push(`Riot’s tip for ${A}: ${t}`);
    if (tipsMemo.size > 20) tipsMemo.clear();
    const out = { title: `${A} against ${[B, D].filter(Boolean).join(' and ')}`, lines, vs: vsHi };
    tipsMemo.set(key, { top, them, ta, tb, td, out });
    return out;
  }
  function renderTips(el, t) { // a tips box on Pregame or Game
    el.hidden = !t;
    if (!t) return;
    el.querySelector('h3').textContent = `Tips: ${t.title}`;
    const key = t.lines.join('\n');
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.querySelector('ul').replaceChildren(...t.lines.map((x) => Object.assign(document.createElement('li'), { textContent: x })));
  }
  // a Riot ID's profile: from League's client while it's open, for players on your server, else from Riot on whichever
  // server they play. plat: their server when it's known (everyone in a live game is on its server)
  async function lookUp(v, plat, again) { // again: Refresh on their profile, quietly, without the Riot ID lookup when Riot's puuid is known
    const note = $('proFindNote'), setup = !lcuOn() && !proMine, viaLeague = lcuOn() && !!lcu && (!plat || plat === myPlat); // League's client finds players on your own server only
    if (!riotId(v)) return void (note.textContent = 'Type a Riot ID with its tag, like Name#EUW.');
    if (!viaLeague && !riotOn) return void (note.textContent = 'Start League to look players up.');
    if (!again) note.textContent = 'Looking them up…';
    let p = null;
    try {
      const f = viaLeague ? await findPlayer(v) : null, s = f && (await scoutFetch(f.puuid));
      if (s && s.level) {
        p = { n: f.name, u: f.puuid, lvl: s.level, icon: s.icon, plat: myPlat, rk: s.ranked, games: s.games || [],
          m: s.mastery.slice().sort((x, y) => y.championPoints - x.championPoints).slice(0, 5), at: Date.now(), src: 'league' };
        if (riotOn && PLATS[myPlat]) p.live = await riotUp(p, true).then((u) => (u ? riotLive(u, myPlat) : undefined)).catch(() => undefined); // League's client doesn't say who's in a game
      } else if (riotOn) p = await riotProfile(v, plat, again && riotKnown(proOther || {}));
    } catch (err) { return void (note.textContent = err.message === 'busy' ? 'Too many lookups right now. Try again in a minute.' : 'Riot didn’t answer. Try again in a minute.'); }
    if (!p) return void (note.textContent = riotOn ? `No League player is called ${v}.` : `Nobody called ${v} on your server.`);
    note.textContent = '';
    if (!again) $('proId').value = '';
    const k = acctOf(p.n), lm = liveMine();
    if (setup || accounts[k] || (proMine && p.u === proMine.u) || (me0 && p.u === me0.puuid)) { proOther = null; proAcct = lm && acctOf(lm.n) === k ? '' : k; if (proAcct) saveMine(p); } else proOther = p; // one of yours: shown as yours
    renderProfile();
  }
  $('proFind').addEventListener('submit', (e) => { e.preventDefault(); lookUp($('proId').value.trim()); });
  $('proBack').addEventListener('click', () => { proOther = null; renderProfile(); });
  // Refresh (What's new 263), on every profile: yours from League's client while it's open (games and rank now, free),
  // else from Riot; anyone looked up asked again. Riot's answers are kept a minute by the browser, so pressing it twice
  // asks our server once. The live game's other ranks aren't asked again (they don't change mid-game)
  $('proRefresh').addEventListener('click', async () => {
    const b = $('proRefresh'), p = shownPro();
    if (!p) return;
    b.disabled = true;
    try {
      if (proOther) await lookUp(p.n, p.plat, true);
      else if (isLive(p)) { rankAt = -Infinity; await Promise.all([loadMine(true), myRank()]); }
      else await riotMine(true);
    } finally { b.disabled = false; if (!profView.hidden) renderProfile(); }
  });
  // Show more games: 20 more each time, and older ones once those run out: from League's client while it's open (for
  // players on your server), then from Riot through our server, as far back as Riot keeps them (about 1,000 games).
  // The queue tabs list that queue's games, loading them when fewer than 20 are known.
  function proAll(p) { const seen = new Set(); return [...(p.games || []), ...proMore.games].filter((x) => !seen.has(x.id) && seen.add(x.id)).sort((a, b) => b.at - a.at); }
  function moreFrom(p, m = proMore, q = proQ) { // where older games come from now: League's client, Riot or nowhere (-1: no more there)
    return m.lcu !== -1 && lcuOn() && lcu && p.u && (!p.plat || p.plat === myPlat) ? 'lcu' : m.riot[q] !== -1 && riotOn && p.u && PLATS[p.plat] ? 'riot' : '';
  }
  async function moreGames(p) {
    const m = proMore, q = proQ, have = proAll(p), known = new Set(have.map((x) => x.id)), got = [], ok = (x) => qOk(x, q), lol = have.filter((x) => !x.tft).length;
    const add = (list) => { const fresh = list.filter((x) => !known.has(x.id)); for (const x of fresh) known.add(x.id); got.push(...fresh); return fresh.length; };
    const short = () => have.filter(ok).length + got.filter(ok).length < proShow;
    Object.assign(m, { busy: true, note: have.some(ok) ? 'Loading older games…' : 'Loading games…' });
    renderProfile();
    try {
      if (!proOther) add(storedOf(acctOf(p.n))); // yours: the stored games first, with no call (What's new 261)
      for (let i = 0; i < 5 && short() && moreFrom(p, m, q) === 'lcu'; i++) { // up to 100 games for a queue's tab
        m.lcu ??= lol;
        const h = await lcuGet(`/lol-match-history/v1/products/lol/${me0 && p.u === me0.puuid ? 'current-summoner' : p.u}/matches?begIndex=${m.lcu}&endIndex=${m.lcu + 19}`);
        m.lcu = add(gamesOf(h)) ? m.lcu + h.games.games.length : -1; // nothing new: League's client has no more
      }
      for (let i = 0; i < 5 && !got.some(ok) && moreFrom(p, m, q) === 'riot'; i++) { // a page a time; pages of games already listed are skipped
        m.riot[q] ??= q === 'all' ? lol : 0;
        const u = await riotUp(p, true), reg = PLATS[p.plat][1], ids = u && (await riotGet(reg, `/lol/match/v5/matches/by-puuid/${u}/ids?start=${m.riot[q]}&count=20${PROQ[q][2] || ''}`)), list = Array.isArray(ids) ? ids : [];
        add(await riotGames(u, reg, list.filter((x) => !known.has(+String(x).split('_')[1]))));
        m.riot[q] = list.length ? m.riot[q] + list.length : -1;
      }
      m.note = got.some(ok) || moreFrom(p, m, q) || !have.some(ok) ? '' : 'No older games.';
    } catch (err) { m.note = err.message === 'busy' ? 'Too many lookups right now. Try again in a minute.' : 'Riot didn’t answer. Try again in a minute.'; }
    m.games.push(...got);
    m.busy = false;
    if (proMore === m && !profView.hidden) renderProfile();
  }
  $('proMore').addEventListener('click', () => {
    const p = shownPro();
    if (!p || !proMore || proMore.busy) return;
    const n = proAll(p).filter((x) => qOk(x, proQ)).length;
    proShow = Math.min(proShow, n) + 20;
    if (n < proShow && moreFrom(p)) moreGames(p);
    else renderProfile();
  });
  for (const b of $('proQueues').children) b.addEventListener('click', () => { proQ = b.dataset.q; proShow = 20; if (proMore && !proMore.busy) proMore.note = ''; renderProfile(); });
  // TFT games from League's client (its products/tft match history: Riot's TFT data needs a key of its own): the place,
  // level, traits (strongest first), units with their stars and items, and augments
  const jsonOr = (t) => { try { return JSON.parse(t); } catch { return null; } };
  function tftOf(list, u) {
    return list.map((g) => {
      const j = g && (typeof g.json === 'string' ? jsonOr(g.json) : g.json), i = j && (j.info || j), meta = (g && g.metadata) || {}; // the game, as an object or its text
      const p = i && Array.isArray(i.participants) ? i.participants.find((x) => x && x.puuid === u) : null, id = String(meta.match_id || (i && i.gameId) || '').split('_').pop();
      return !p || !(p.placement > 0) || !id ? null : { tft: true, id: 't' + id, at: +i.game_datetime || +meta.timestamp || 0, len: +i.game_length || 0, queue: +(i.queue_id ?? i.queueId) || 0, place: p.placement | 0, level: p.level | 0, sn: +i.tft_set_number || 0,
        traits: (Array.isArray(p.traits) ? p.traits : []).filter((t) => t && t.style > 0).sort((a, b) => b.style - a.style || b.num_units - a.num_units).map((t) => [String(t.name), t.num_units | 0]),
        units: (Array.isArray(p.units) ? p.units : []).filter(Boolean).map((x) => [String(x.character_id), x.tier | 0, Array.isArray(x.itemNames) ? x.itemNames.map(String) : []]), augs: (Array.isArray(p.augments) ? p.augments : []).map(String) };
    }).filter(Boolean).sort((a, b) => b.at - a.at);
  }
  function tftSoon() {
    tftPlanSoon(); // the Team Planner's champions too, for team codes
    if (ddTft || !ddVersion || performance.now() - ddTftAt < 60000) return;
    ddTftAt = performance.now();
    Promise.all(['champion', 'trait', 'item', 'augments'].map((k) => fetch(`${DD}/cdn/${ddVersion}/data/en_US/tft-${k}.json`).then((r) => r.json()))).then((all) => {
      const out = {};
      for (const j of all) for (const v of Object.values((j && j.data) || {})) if (v && v.id) out[v.id] = { name: String(v.name || ''), img: v.image && v.image.group && v.image.full ? `${DD}/cdn/${ddVersion}/img/${v.image.group}/${v.image.full}` : '' };
      ddTft = out;
      ddTftSet = Math.max(0, ...Object.keys((all[0] && all[0].data) || {}).map((k) => +(/TFTSet(\d+)/.exec(k) || [])[1] || 0)); // the newest set Riot lists
      if (!tftView.hidden) renderTft();
    }).catch(() => {});
  }
  function tftName(id) { return (ddTft && ddTft[id] && ddTft[id].name) || String(id).replace(/^(TFT\d*|Set\d+)_(Item_|Augment_)?/i, '').replace(/([a-z])([A-Z0-9])/g, '$1 $2'); } // TFT13_Jinx: Jinx
  function tftPic(id) { return (ddTft && ddTft[id] && ddTft[id].img) || ''; }

