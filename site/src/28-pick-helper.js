  // ---- the draft (champ select on Summoner's Rift): both teams by role, each champion with its score in this draft and
  // each team's total, and every champion ranked for a role you pick. Matchups: how it does in high elo against their champion in that lane (/riot/champ, the last year
  // too), and with your team's champions and against the rest of theirs (who was on each team in those games).
  // Balanced: that and its high elo win rate there (our server's /riot/summary). Meta is gone (What's new 260). Scores are win rate points above or below 50%; a matchup counts how much better or worse the games
  // went than the two champions' own win rates give, pulled toward that while games are few.
  let advRole = '', advQ = ''; // the role picked to rank for ('': yours), and the search
  const advOpts = { mode: 'balanced', ...load('lpc-draft', {}) }, advFavs = new Set(load('lpc-favs', []).filter(Number.isInteger));
  if (advOpts.mode === 'meta') advOpts.mode = 'matchups'; // Meta is gone (What's new 260; Rayan, 1 Dec): only high elo games with your team and against theirs
  const usualRole = () => { const n = {}; for (const g of myHist || []) if (g.lane) n[g.lane] = (n[g.lane] || 0) + 1; return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || 'MIDDLE'; }; // the one you play most
  // a team's champions by role: League's position when it says, else the likeliest way to share out the roles left, from
  // how often each champion plays each role in high elo (or the positions Riot recommends for it)
  function rolesOf(team) {
    const out = new Map(), left = Object.keys(POS).filter((r) => !team.some((p) => p.pos === r)), rest = [];
    for (const p of team) if (p.c > 0) POS[p.pos] ? out.set(p.c, p.pos) : rest.push(p.c);
    const fit = (c, r) => {
      const all = Object.keys(POS).reduce((n, x) => n + recIn(c, x)[0], 0), rp = (champPos && champPos[c] && champPos[c].recommendedPositions) || [];
      return Math.log(all >= 5 ? (recIn(c, r)[0] + 0.1) / (all + 0.5) : rp.includes(r) ? 1 / rp.length : 0.02);
    };
    let best = [-Infinity, null];
    const go = (i, used, v) => {
      if (i === rest.length) { if (v > best[0]) best = [v, [...used]]; return; }
      for (const r of left) if (!used.includes(r)) { used.push(r); go(i + 1, used, v + fit(rest[i], r)); used.pop(); }
    };
    go(0, [], 0);
    if (best[1]) rest.forEach((c, i) => out.set(c, best[1][i]));
    return out;
  }
  // with (a) and against (e) each other champion in a champion's high elo games in a role (/riot/champ keeps who was on
  // each team): champion -> [games, wins], the wins this one's; null while unknown. Worked out once for each answer.
  const pairMemo = new WeakMap();
  function pairsIn(c, role) {
    const t = topNow(c, role, renderGame);
    if (!t) return null;
    if (!pairMemo.has(t)) {
      const p = { a: new Map(), e: new Map() };
      for (const g of t.all) for (const k of ['a', 'e']) for (const x of Array.isArray(g[k]) ? g[k] : []) if (Number.isInteger(x) && x > 0) { const v = p[k].get(x) || [0, 0]; v[0]++; v[1] += g.w; p[k].set(x, v); }
      pairMemo.set(t, p);
    }
    return pairMemo.get(t);
  }
  // What's new 253 (Rayan, 28 Nov: "are these numbers actually correct"): how many games a part needs to count half,
  // the other half being what the champions' own win rates give. Measured on our server's games that day: once luck is
  // taken out, champions' win rates in a role differ by 1 to 1.5 points (K_WIN), lane matchups by about 3 (K_LANE), and
  // a teammate or an enemy in another lane by 0 to 2 (K_PAIR, in the 40 most played champion-roles), so a handful of
  // lucky games no longer moves a score. ponytail: measure again (sd of win rate minus luck, k = 0.25 / sd²) if they drift
  const K_WIN = 1000, K_LANE = 250, K_PAIR = 2000;
  const advBase = (x, r) => strong(x, r); // a champion's high elo win rate in a role, from last patch's on
  // the champions nobody can pick any more: picked (a teammate's hover isn't) or banned
  const advGone = (d) => new Set([...[...d.us, ...d.them].filter((p) => p.c > 0 && !p.hover).map((p) => p.c), ...(d.try ? d.bans || [] : csBans().flat())]);
  // a blind pick, before their laner is known: how the 10 champions picked most in that lane in high elo (those still
  // free) do against it there, from their own games, so 10 answers from our server cover every champion. Each one that
  // goes 2 points or more better than the two champions' own win rates give (10 games or more, K_LANE) counts as often as it's
  // picked there, and twice over, as their laner picks after seeing yours.
  const vsMemo = new WeakMap(); // a champion's high elo games in a role -> its lane opponents by champion
  function blindIn(c, role, gone) {
    const by = (tiers() || { by: {} }).by[role];
    if (!by) return null;
    const all = [...by.values()].reduce((n, [g]) => n + g, 0), mine = advBase(c, role), left = [];
    for (const [x, [g]] of [...by].filter(([x]) => x !== c && !gone.has(x)).sort((a, b) => b[1][0] - a[1][0]).slice(0, 10)) {
      const t = topNow(x, role, renderGame);
      if (!t) continue; // still on its way
      if (!vsMemo.has(t)) vsMemo.set(t, new Map(t.vs.map((y) => [y.c, y])));
      const v = vsMemo.get(t).get(c);
      if (v && v.n >= 10) left.push({ x, n: v.n, w: v.n - v.w, sh: g / all }); // its games against x, and its wins
    }
    const bad = left.map((b) => { const e = clamp(mine - advBase(b.x, role) + 0.5); return { ...b, d: 100 * ((b.w + K_LANE * e) / (b.n + K_LANE) - e) }; })
      .filter((b) => b.d <= -2).sort((a, b) => a.d * a.sh - b.d * b.sh), v = bad.reduce((s, b) => s + 2 * b.sh * b.d, 0);
    return { v, bad: bad.map((b) => b.x), n: left.length, why: v <= -0.05 ? `Blind pick, their counters: ${bad.slice(0, 2).map((b, i) => `won ${b.w} of ${b.n}${i ? '' : ' games'} against ${champName(b.x)}`).join(', ')} (−${(-v).toFixed(1)})`
      : left.length >= 5 ? 'Safe blind pick: none of the champions picked most in its lane beats it in high elo' : '' };
  }
  // a champion's score in a role in this draft: m (meta) and v (matchups, and while their laner isn't known the risk of
  // a blind pick, when given the champions gone), with why
  function advScore(c, role, mates, foes, gone) {
    const base = advBase, [n, w] = recIn(c, role), mine = base(c, role), r = POS[role].toLowerCase();
    const why = [n ? `High elo ${r}: ${pct(w / n)} won in ${n} games` : `No high elo games as ${r} yet`];
    let v = 0;
    const parts = []; // each term on its own (What's new 189): the top 3's pictures, and Bot lane first weighs them
    const add = (games, wins, e, k, text, part) => {
      if (!(games > 0)) return;
      const d = 100 * ((wins + k * e) / (games + k) - e);
      v += d;
      parts.push({ ...part, d, n: games, w: wins });
      why.push(`${text}: won ${wins} of ${games} (${d > -0.05 ? '+' : '−'}${Math.abs(d).toFixed(1)})`); // no −0.0
    };
    for (const f of foes) {
      const lane = f.role === role, x = lane ? ((topNow(f.c, role, renderGame) || {}).vs || []).find((y) => y.c === c) : null, p = lane ? null : (pairsIn(f.c, f.role) || { e: new Map() }).e.get(c);
      if (x) add(x.n, x.n - x.w, clamp(mine - base(f.c, role) + 0.5), K_LANE, `Against ${champName(f.c)} in lane`, { k: 'lane', c: f.c, role, gold: x.gold == null ? null : -x.gold });
      else if (p) add(p[0], p[0] - p[1], clamp(mine - base(f.c, f.role) + 0.5), K_PAIR, `Against ${champName(f.c)}`, { k: 'foe', c: f.c, role: f.role });
    }
    for (const a of mates) { const p = (pairsIn(a.c, a.role) || { a: new Map() }).a.get(c); if (p) add(p[0], p[1], clamp(mine + base(a.c, a.role) - 0.5), K_PAIR, `With ${champName(a.c)}`, { k: 'mate', c: a.c, role: a.role }); }
    const bl = gone && !foes.some((f) => f.role === role) ? blindIn(c, role, gone) : null;
    if (bl) { v += bl.v; parts.push({ k: 'blind', d: bl.v, bad: bl.bad, n: bl.n }); if (bl.why) why.push(bl.why); }
    return { m: 100 * (mine - 0.5), v, why, parts };
  }
  // both teams now: each player's champion (a teammate's hover too) and role, each champion with its score
  function advNow() {
    const done = new Set(csActions().filter((a) => a.type === 'pick' && a.completed).map((a) => a.actorCellId));
    const side = (list, ally) => {
      const ps = (Array.isArray(list) ? list : []).filter(Boolean).map((p) => ({ c: (p.championId || (ally && p.championPickIntent)) | 0, pos: String(p.assignedPosition || '').toUpperCase(), me: ally && p.cellId === cs.localPlayerCellId, hover: ally && !done.has(p.cellId), cell: p.cellId, pal: ally ? `c${p.cellId}` : '' }));
      const roles = rolesOf(ps);
      for (const p of ps) p.role = POS[p.pos] ? p.pos : roles.get(p.c) || '';
      return ps;
    };
    return advFill({ us: side(cs.myTeam, true), them: side(cs.theirTeam, false) });
  }
  function advFill(d) { // each champion in a draft with its score. d.try: a draft not from League (Try a draft, Mock draft), d.bans its bans
    const known = (l) => l.filter((p) => p.c > 0 && p.role), gone = advGone(d);
    for (const [mine, other] of [[d.us, d.them], [d.them, d.us]]) for (const p of known(mine)) Object.assign(p, advScore(p.c, p.role, known(mine).filter((q) => q !== p), known(other), gone));
    return d;
  }
  // the champions to rank for a role: those with 10 high elo games there that play it (playsIn), yours with 2 games
  // there, your favorites Riot recommends there; or, while searching, every champion with that in its name. Banned and
  // picked ones are greyed out; ones League won't let you pick (or ban, on your ban turn), like champions you don't own,
  // are left out, as in League's own grid and on the phone (What's new 231).
  // What's new 189: Matchups the draft's matchups (Bot lane first weighing them for an ADC or a support) and what your
  // team lacks; Balanced also the high elo win rate, and your own games, mastery and games with your duo (advYours)
  function advPool(role, d, q = advQ.trim().toLowerCase()) {
    const t = tiers(), a = d.try ? null : myAction(), can = new Set((d.try ? [] : (a && a.type === 'ban' ? bannable : pickable)) || []);
    const mine = new Map(), taken = advGone(d);
    for (const g of (!d.foe && myHist) || []) if (g.lane === role) mine.set(g.champ, (mine.get(g.champ) || 0) + 1); // d.foe: the draft board's other team (What's new 202), none of yours
    const ids = q ? [...new Set(Object.values(ddChamp).map((c) => +c.key))].filter((id) => champName(id).toLowerCase().includes(q))
      : [...new Set([...[...((t && t.by[role]) || [])].filter(([c, [n]]) => n >= 10 && playsIn(c, role, t)).map(([c]) => c), ...[...mine].filter(([, n]) => n >= 2).map(([c]) => c),
        ...[...(d.foe ? [] : advFavs)].filter((c) => champPos && champPos[c] && (champPos[c].recommendedPositions || []).includes(role))])];
    return ids.filter((id) => champOf(id) && (taken.has(id) || !can.size || can.has(id))).map(advRank(role, d, taken)).sort((x, y) => y.fav - x.fav || y.s - x.s || y.m - x.m);
  }
  // a champion's number for a role in draft d, by the mode: the list's, and your champion's in the draft rows (What's
  // new 251; Rayan, 28 Nov: the rows showed the draft's score alone, so your Gwen was −4.8 there and −1.8 in the list)
  function advRank(role, d, taken = advGone(d)) {
    const mates = d.us.filter((p) => p.c > 0 && p.role && p.role !== role), foes = d.them.filter((p) => p.c > 0 && p.role);
    const need = needIn(d, role), yours = advYours(role, d), duo = yours && !d.try ? duoNow() : null, bot = botFirst(role);
    return (id) => {
      const x = advScore(id, role, mates, foes, taken), w = bot ? x.parts.reduce((n, p) => n + p.d * (botTerm(p, role) ? 1 : 0.25), 0) : x.v, why = [...x.why];
      const me = yours ? (d.sqk ? sqMine(d.sqk, role, id, why) : mineScore(id, why, role)) : 0, nd = needFor(champOf(id), need, why), du = duoPart(id, duo, duo && duo.c, role);
      if (du && du.n) why.push(`With ${duo.name}: won ${du.w} of ${du.n}`);
      return { id, ...x, why, w, du, s: w + nd + (du ? du.s : 0) + (advOpts.mode === 'balanced' ? x.m + me : 0), off: taken.has(id), fav: !d.foe && advFavs.has(id) };
    };
  }
  // Bot lane first (What's new 189): for an ADC or a support, your lane (with your partner, against their ADC and
  // support) counts 4 times the rest of the draft, 80/20
  const botFirst = (role) => !!DUO[role] && advOpts.bot !== false;
  const botTerm = (p, role) => p.k === 'lane' || p.k === 'blind' || (p.k === 'foe' && !!DUO[p.role]) || (p.k === 'mate' && p.role === DUO[role]);
  // your own part of a list (What's new 264; Rayan, 4 Dec, of Matchups: "all the top champions are ones that i played
  // mostly"): your games, mastery and games with your duo count only in Balanced, and only in your own role (any role when
  // League gives none, and on the draft board). Matchups added your duo games in every role, so your duo champions
  // topped every list, and Balanced added your games to the champions your teammates might play.
  const advYours = (role, d) => advOpts.mode === 'balanced' && !d.foe && (!!d.try || !myPos() || role === myPos());
  // what a team lacks once three others have champions (teamNeeds, for any draft): the other roles' champions (What's
  // new 264: it left out yours, not the one in the role being ranked)
  function needIn(d, role) {
    const mates = d.us.filter((p) => p.role !== role && p.c > 0).map((p) => champOf(p.c)).filter(Boolean), ap = mates.filter(isMagic).length;
    return { ap: mates.length >= 3 && !ap, ad: mates.length >= 3 && ap === mates.length, tank: mates.length >= 3 && !mates.some(isTank) };
  }
  // your games on a champion, newest first (your last 100), and their part of its Balanced score, as Best picks for you had it
  const histMemo = new WeakMap();
  function myOn(c) {
    if (!myHist) return null;
    if (!histMemo.has(myHist)) { const m = new Map(); for (const g of myHist) m.set(g.champ, [...(m.get(g.champ) || []), g]); histMemo.set(myHist, m); }
    return histMemo.get(myHist).get(c) || [];
  }
  // What's new 254 (Rayan, 30 Nov: "it gives me gwen every single game that it is good even when it is not"): only your
  // games in the role you're picking for count, and your games and mastery count half what they did (3 points at most,
  // was 6); new to you stays −5. His Gwen games in the jungle and the middle made her his best there too, and since
  // What's new 253 a real lane matchup is worth about 3 points, so 6 for having played a champion 10 times decided every
  // draft. ponytail: half is a guess at how much knowing a champion is worth; tune with real drafts
  function mineScore(c, why, role) {
    const all = myOn(c), m = myMastery.find((x) => x.championId === c);
    if (!all) return 0; // no games to go by (Try a draft without League)
    const l = all.filter((g) => g.lane === role), n = l.length, w = l.filter((g) => g.win).length;
    if (n) { why.push(`You: won ${w} of ${n}`); return Math.min(3, 0.5 + n / 4) + (n >= 5 ? 5 * (w / n - 0.5) : 0); }
    if (m && m.championLevel >= 4) { why.push(`Mastery ${m.championLevel}`); return m.championPoints >= 20000 ? 1 : 0.5; }
    return -5; // new to you
  }
  const advBand = (s) => { const i = [3, 1.5, 0, -1.5, -3.5].findIndex((m) => s >= m); return String(i < 0 ? 0 : 5 - i); }; // a score's colour, 5 best
  const advBadge = (s) => { const b = document.createElement('b'); b.className = 'dsc'; b.dataset.s = advBand(s); b.textContent = `${s > -0.05 ? '+' : '−'}${Math.abs(s).toFixed(1)}`; return b; };
  let advLast = null; // the draft the helper drew last (d, the role, the ranked champions, your duo), for the box beside a teammate
  function renderAdv(td, tdRole) { // td: the draft board's draft for its picked slot (role tdRole), else champ select's
    // What's new 268 (Rayan, 22 Dec: every champion +0.0): with our server down, the numbers kept from before had no
    // matchups, so champ select waits for it to answer again, as for a fresh start
    const t = tiers(), show = !!t && !!t.n && (!!td || (mapNow() === 11 && !cs.benchEnabled && riotOn));
    $('draft').hidden = !show || !!td;
    $('dPool').hidden = !show;
    if (!td) advWord = '';
    // What's new 265 (Rayan, 11 Dec: only Banned showed): without our server's high elo numbers the helper hid with no word
    const wait = !show && !td && mapNow() === 11 && !cs.benchEnabled;
    $('advWait').hidden = !wait;
    if (wait) $('advWait').textContent = riotOn ? 'Our server has no high elo games counted yet, so there’s nothing to rank champions by.' : riotAsked ? 'Our server didn’t answer, so the pick helper can’t rank champions. Premade asks again every minute.' : 'Loading the high elo numbers for the pick helper…';
    if (!show) { $('dTop').hidden = true; advLast = null; return; }
    if (!ddVersion) ddSoon();
    const d = td || advNow(), mean = (l) => { const k = l.filter((p) => p.c > 0 && p.role); return k.length ? k.reduce((n, p) => n + p.m + p.v, 0) / k.length : 0; }, full = (l) => l.filter((p) => p.c > 0).length >= 5, gap = mean(d.us) - mean(d.them);
    if (!td && full(d.us) && full(d.them)) advWord = gap >= 1.5 ? 'ahead' : gap <= -1.5 ? 'behind' : 'even'; // ponytail: 1.5 win rate points a champion, the draft colours' middle step; tune with real drafts
    const role = td ? tdRole : advRole || myPos() || usualRole(), pool = advPool(role, d), a = td ? null : myAction(), duo = td ? null : duoNow(), now = td ? [] : csActions().filter((x) => x.isInProgress).map((x) => x.actorCellId);
    advLast = { d, role, pool, duo };
    // a slot's number as in its role's list (yours: What's new 251), the others' without your games (264: they had the
    // high elo win rate in Matchups too)
    const sv = new Map(), shown = (p) => sv.get(p) || sv.set(p, advRank(p.role, p.me ? d : d.us.includes(p) ? { ...d, foe: true } : { ...d, us: d.them, them: d.us, foe: true })(p.c)).get(p);
    const you = d.us.find((p) => p.me && p.c > 0 && p.role), yx = you && shown(you);
    const own = td ? tryD[tryAt()[0]][role] | 0 : 0; // the picked slot's own champion
    if (td) renderMu(own, tryD[tryAt()[0] === 'us' ? 'them' : 'us'][role] | 0, role, pool.find((x) => x.id === own));
    else $('dMu').hidden = true;
    const key = JSON.stringify([!!td, td && td.foe, own, role, advOpts, advQ, ddVersion, a && [a.championId, a.type, a.isInProgress], now, duo && [duo.cell, duo.c, duo.games.length], (myHist || []).length,
      [d.us, d.them].map((l) => l.map((p) => [p.c, p.role, p.hover, p.me, p.why])), pool.map((x) => [x.id, x.s.toFixed(1), x.off, x.fav, x.why]), yx && [yx.s.toFixed(1), yx.why]]);
    if ($('draft').dataset.key === key) return;
    $('draft').dataset.key = key;
    for (const b of $('dRoles').children) b.setAttribute('aria-selected', String(b.dataset.role === role));
    for (const b of $('dModes').children) b.setAttribute('aria-selected', String(b.dataset.mode === advOpts.mode));
    for (const [el, side, team, sc] of [[$('dUs'), d.us, 'ally', $('dUsScore')], [$('dThem'), d.them, 'enemy', $('dThemScore')]]) {
      el.replaceChildren(...Object.keys(POS).map((r) => {
        const p = side.find((x) => x.role === r), s = document.createElement('div');
        s.className = 'dslot';
        s.dataset.team = team;
        s.toggleAttribute('data-hover', !!(p && p.c > 0 && p.hover));
        s.toggleAttribute('data-me', !!(p && p.me));
        s.toggleAttribute('data-turn', !!p && now.includes(p.cell)); // picking or banning now (What's new 189)
        if (p && p.c > 0) {
          s.append(Object.assign(new Image(), { src: champImg(p.c), alt: champName(p.c) }), advBadge(shown(p).s));
          s.title = [`${champName(p.c)}${p.hover ? ' (hovering)' : ''}, ${POS[r].toLowerCase()}`, ...shown(p).why].join('\n');
        } else s.textContent = '?';
        return s;
      }));
      const k = side.filter((p) => p.c > 0 && p.role), sum = k.reduce((n, p) => n + shown(p).s, 0);
      sc.hidden = !k.length;
      if (k.length) { sc.dataset.s = advBand(sum / k.length); sc.textContent = `${sum > -0.05 ? '+' : '−'}${Math.abs(sum).toFixed(1)}`; }
    }
    const by = { matchups: 'how each does with your team and against theirs', balanced: 'their high elo win rate and how each does with your team and against theirs' }[advOpts.mode];
    const blind = !d.them.some((p) => p.c > 0 && p.role === role); // their laner isn't known: safe blind picks first
    $('dNote').textContent = td ? (pool.length ? `Ranked by ${by}. No score: few high elo games as ${POS[role].toLowerCase()}.` : advQ ? 'No champion by that name.' : `Nobody has 10 high elo games as ${POS[role].toLowerCase()} yet.`) : `${POS[role]}: ${pool.length ? `champions by ${by}.${blind ? ' Their laner isn’t picked yet, so champions they can counter rank lower.' : ''} Hold the mouse on one to see why, and right-click one to make it a favorite.` : advQ ? `no champion by that name you can ${a && a.type === 'ban' ? 'ban' : 'pick'}.` : 'no champion has 10 high elo games here yet.'}`;
    $('dGrid').replaceChildren(...pool.map((x) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dchamp';
      b.dataset.c = x.id;
      b.dataset.s = advBand(x.s);
      b.setAttribute('aria-disabled', String(x.off));
      b.setAttribute('aria-pressed', String(td ? own === x.id : !!a && a.championId === x.id));
      b.toggleAttribute('data-fav', x.fav);
      b.title = [`${champName(x.id)}${x.off ? (td ? ': on the board' : ': banned or picked') : ''}`, ...x.why].join('\n');
      b.append(Object.assign(new Image(), { src: champImg(x.id), alt: champName(x.id) }), advBadge(x.s));
      return b;
    }));
    if (td && !advQ) { // the board: every other champion after them, A to Z, with no score
      const has = new Set(pool.map((x) => x.id)), gone = advGone(d);
      $('dGrid').append(...[...new Set(Object.values(ddChamp).map((c) => +c.key))].filter((id) => !has.has(id) && champOf(id)).sort((x, y) => champName(x).localeCompare(champName(y))).map((id) => {
        const b = mkBtn('dchamp', [Object.assign(new Image(), { src: champImg(id), alt: champName(id) })], () => {}, own === id);
        b.dataset.c = id;
        b.setAttribute('aria-disabled', String(gone.has(id)));
        b.title = `${champName(id)}${gone.has(id) ? ': on the board' : `: few high elo games as ${POS[role].toLowerCase()}`}`;
        return b;
      }));
    }
    renderTop(d, role, pool, a, duo);
  }
  // ---- the top 3 (What's new 189): the first three of the same ranking in big rows, a word each (no percentages) and
  // why as pictures: your lane (or a blind pick's risk), your team, your own games and your games with your duo
  const GRADES = [[3, 'great', 'Great'], [1.5, 'good', 'Good'], [-1.5, 'ok', 'OK'], [-Infinity, 'risky', 'Risky']]; // the draft colours' steps
  const elm = (t, cls, ...kids) => { const e = document.createElement(t); if (cls) e.className = cls; e.append(...kids); return e; };
  const grade = (s) => { const [, g, t] = GRADES.find(([m]) => s >= m), e = elm('span', 'grade', t); e.dataset.g = g; return e; };
  const champFace = (c, cls = '') => Object.assign(new Image(), { src: champImg(c), alt: champName(c), title: champName(c), className: cls });
  const blocks = (l) => elm('span', 'blk sm', ...l.slice(0, 10).map((g) => elm('i', g.w || g.win ? 'w' : ''))); // newest first
  const wrec = (l) => { const w = l.filter((g) => g.w || g.win).length; return `${w}W ${l.length - w}L`; };
  function laneBar(v) { const i = elm('i', v > 0 ? 'up' : 'down'); i.style.width = `${Math.min(50, Math.abs(v) * 5)}%`; return elm('span', 'lbar', i); } // ponytail: 10 points fills a side
  // o: pair (their half, before you and your duo pick), s (its score), duo and du (your games together), compact (Mock
  // draft: lane and team only), board (the draft board: With, Against, and You or, for their team, Tier), click, pressed, hov
  function topRow(x, d, role, o = {}) {
    const b = mkBtn('bigrow', [], o.click || (() => {}), o.pressed), bot = !!DUO[role], why = elm('span', 'why');
    const g = (label, title, ...kids) => { const w = elm('span', 'wg', elm('small', '', label), ...kids); w.title = title; why.append(w); };
    b.title = x.why.join('\n');
    b.append(elm('span', 'bigpic', champFace(x.id), ...(o.pair ? [champFace(o.pair.id)] : [])), elm('span', 'bighead', elm('b', '', o.pair ? `${champName(x.id)} + ${champName(o.pair.id)}` : champName(x.id)), grade(o.s == null ? x.s : o.s), ...(o.hov ? [elm('span', 'hov', o.hov)] : [])), why);
    const foes = d.them.filter((p) => p.c > 0 && (bot ? !!DUO[p.role] : p.role === role)), partner = o.pair ? o.pair.id : bot ? (d.us.find((p) => p.role === DUO[role] && p.c > 0) || {}).c : 0;
    if (foes.length) { // the lane bar from the middle: green right, you win the lane; orange left, you lose it
      const lane = x.parts.filter((p) => (bot ? botTerm(p, role) && p.k !== 'blind' : p.k === 'lane')), gold = (x.parts.find((p) => p.k === 'lane') || {}).gold;
      g(bot ? 'Bot lane' : 'Lane', lane.map((p) => `${p.k === 'mate' ? 'With' : 'Against'} ${champName(p.c)}: won ${p.w} of ${p.n}`).join('\n') || 'Few high elo games in this lane yet',
        elm('span', 'wp', ...(partner ? [champFace(partner), elm('span', 'gap')] : []), ...foes.map((p) => champFace(p.c)), laneBar(lane.reduce((n, p) => n + p.d, 0))), ...(gold == null ? [] : [elm('small', 'wcap', gold ? `${gold > 0 ? '+' : '−'}${Math.abs(gold)} gold at 10` : 'Even gold at 10')]));
    } else if (!o.compact) { // their laner isn't picked yet
      const bl = x.parts.find((p) => p.k === 'blind'), bad = bl ? bl.bad : [];
      if (bl) g('Blind pick', 'The champions picked most in this lane in high elo that beat it', elm('span', 'wp', ...bad.slice(0, 3).map((c) => champFace(c, 'fade'))),
        elm('small', bad.length ? 'wcap' : 'wcap none', bad.length ? `${bad.length} of the most picked beat${bad.length === 1 ? 's' : ''} it` : bl.n >= 5 ? 'Safe: none of the 10 most picked beats it' : 'Their laner isn’t picked yet'));
    }
    const mates = d.us.filter((p) => p.c > 0 && p.role && p.role !== role && !p.me && !(bot && p.role === DUO[role])), with_ = (p) => x.parts.find((q) => q.k === 'mate' && q.c === p.c);
    if (mates.length) g(o.board ? 'With' : 'Team', mates.map((p) => { const q = with_(p); return `With ${champName(p.c)}: ${q ? `won ${q.w} of ${q.n}` : 'few high elo games together'}`; }).join('\n'),
      elm('span', 'wp', ...mates.map((p) => { const q = with_(p); return elm('span', 'fm', champFace(p.c), elm('i', !q ? '' : q.d >= 1 ? 'up' : q.d <= -1 ? 'down' : '')); })));
    const others = o.board ? d.them.filter((p) => p.c > 0 && !foes.includes(p)) : [], vs_ = (p) => x.parts.find((q) => q.k === 'foe' && q.c === p.c);
    if (others.length) g('Against', others.map((p) => { const q = vs_(p); return `Against ${champName(p.c)}: ${q ? `won ${q.w} of ${q.n}` : 'few high elo games against each other'}`; }).join('\n'),
      elm('span', 'wp', ...others.map((p) => { const q = vs_(p); return elm('span', 'fm', champFace(p.c), elm('i', !q ? '' : q.d >= 1 ? 'up' : q.d <= -1 ? 'down' : '')); })));
    if (o.board && d.foe) { const t = elm('span', 'tl', tierOf(x.id, role)); t.dataset.t = t.textContent; g('Tier', 'Its tier in high elo for this role', elm('span', 'wp', t)); }
    const all = o.compact || !advYours(role, d) ? null : myOn(x.id), mine = all && all.filter((g) => g.lane === role); // in this role, as its score (What's new 254), and only where they count (264)
    if (mine) g('You', 'Your own games on it in this role, newest first', ...(mine.length ? [blocks(mine), elm('small', 'wcap', wrec(mine))] : [elm('small', 'wcap none', 'Not played')]));
    if (o.duo) {
      const l = (o.du || x.du || { l: [] }).l;
      g(o.pair ? 'You two' : `With ${o.duo.name}`, `Your games with ${o.duo.name} ${o.pair ? 'on this pair' : 'on this champion'}, from your own match history`, ...(l.length ? [blocks(l), elm('small', 'wcap', wrec(l))] : [elm('small', 'wcap none', 'No games')]));
    }
    return b;
  }
  function renderTop(d, role, pool, a, duo) {
    const show = !!d.try || (!!a && a.type !== 'ban'); // not on your ban turn (Bans for you shows), nor once you've picked
    $('dTop').hidden = !show;
    if (!show) return;
    const bot = !!DUO[role], partner = d.us.find((p) => p.role === DUO[role] && p.c > 0), foes = d.them.filter((p) => p.c > 0 && DUO[p.role]);
    $('dBotBox').hidden = $('dBotNote').hidden = !bot;
    $('dBot').checked = botFirst(role);
    $('dBotNote').textContent = botFirst(role) ? `${d.foe ? 'Their' : 'Your'} lane${partner ? ` with ${champName(partner.c)}` : ''}${foes.length ? `, against ${foes.map((p) => champName(p.c)).join(' and ')},` : ''} counts 4 times the rest of the draft.` : 'Every part of the draft counts the same.';
    const me = d.us.find((p) => p.me), dp = duo && d.us.find((p) => p.cell === duo.cell), own = d.try ? tryD[tryAt()[0]][role] | 0 : 0, on = (c) => !!a && a.championId === c;
    const plan = d.try ? null : ((sqCsPlan() || { picks: [] }).picks.find((p) => p.k === 'me' && p.plan && p.r === role) || null), free = pool.filter((x) => !x.off && x.id !== own).sort((x, y) => !!plan && (y.id === plan.c) - (x.id === plan.c)); // your squad's plan for you first (What's new 223)
    $('dSub').hidden = !d.try;
    $('dSub').textContent = d.foe ? (own ? 'Other picks for them' : 'What beats your team here') : own ? 'Other picks' : 'Best picks';
    const click = (c) => () => (d.try ? tryPut(c) : a && a.isInProgress && a.championId === c ? lockIn(c) : hover(c)); // as a square in the grid
    const yours = advYours(role, d); // your games with your duo count (What's new 264)
    if (bot && dp && dp.pos === DUO[role] && me && me.pos === role && me.hover && dp.hover && !dp.c) { // you and your duo both still choosing: the best pairs
      const r2 = DUO[role], theirs = advPool(r2, d, '').filter((x) => !x.off), pairs = [];
      for (const x of free.slice(0, 6)) for (const y of theirs.slice(0, 6)) if (y.id !== x.id) {
        const p = (pairsIn(x.id, role) || { a: new Map() }).a.get(y.id), e = clamp(advBase(x.id, role) + advBase(y.id, r2) - 0.5), du = yours ? duoPart(x.id, duo, y.id, role) : null;
        pairs.push({ x, y, du, s: x.s - (x.du ? x.du.s : 0) + y.s + (p ? 100 * ((p[1] + K_PAIR * e) / (p[0] + K_PAIR) - e) : 0) + (du ? du.s : 0) });
      }
      $('dTopHead').textContent = `Top 3 pairs for you and ${duo.name}`;
      // ponytail: a pair's word goes by half its score, as two champions' scores add up; tune with real drafts
      $('dTopRows').replaceChildren(...pairs.sort((p, q) => q.s - p.s).slice(0, 3).map((q) => topRow(q.x, d, role, { pair: q.y, s: q.s / 2, duo: yours ? duo : null, du: q.du, click: click(q.x.id), pressed: on(q.x.id), hov: on(q.x.id) ? 'Hovering' : '' })));
      return;
    }
    $('dTopHead').textContent = d.try ? `${POS[role]} for ${d.foe ? 'their' : 'your'} team` : `Top 3 for ${POS[role]}`;
    $('dTopRows').replaceChildren(...free.slice(0, 3).map((x) => topRow(x, d, role, { board: !!d.try, duo: dp && yours ? duo : null, click: click(x.id), pressed: d.try ? undefined : on(x.id), hov: on(x.id) ? 'Hovering' : '' })));
    if (!free.length) $('dTopRows').append(elm('p', 'hint', myHist || d.try ? 'Nothing to go by for this role yet: search for a champion below.' : 'Loading your recent games…'));
  }
  $('dBot').addEventListener('change', () => { advOpts.bot = $('dBot').checked; store.set('lpc-draft', JSON.stringify(advOpts)); renderGame(); });
  // What's new 189: hold the mouse on a teammate's card (or Tab to it) for your 3 best picks with their champion: half how
  // each goes with it (its high elo games with both on one team, and your games together when it's your duo), half the
  // rest of the draft. Once you lock in, how your champion goes with theirs.
  let palAt = ''; // the card or slot the mouse is on (its data-pal)
  const pals = {};
  const palBox = (host, parent) => pals[host.id] || (pals[host.id] = parent.appendChild(Object.assign(elm('div', 'hbox'), { ariaHidden: 'true' })));
  function palFill(box, p) {
    if (sqCsSwaps(box, p)) return; // a squad friend still choosing: their swaps (What's new 223)
    const L = advLast, on = !!L && !!p && p.c > 0 && !p.me;
    box.toggleAttribute('data-on', on);
    if (!on) return;
    const { d, role, pool, duo } = L, me = d.us.find((q) => q.me), isDuo = !!duo && p.cell === duo.cell && advYours(me && me.c > 0 && !me.hover ? me.role : role, d); // your games together count (What's new 264)
    const pairD = (parts, c) => (parts.find((q) => q.k === 'mate' && q.c === c) || { d: 0 }).d;
    const bar = (v) => { const i = elm('i', v >= 1 ? 'up' : v <= -1 ? 'down' : 'even'); i.style.width = `${Math.round(100 * clamp((v + 6) / 12))}%`; return elm('span', 'hbar', i); };
    let kids;
    if (me && me.c > 0 && !me.hover && !d.try) { // you locked in: your champion with theirs
      const q = (me.parts || []).find((x) => x.k === 'mate' && x.c === p.c), du = isDuo ? duoPart(me.c, duo, p.c, me.role) : null, P = (q ? q.d : 0) + (du ? du.s : 0);
      kids = [elm('p', 'hhead', elm('b', '', `Your ${champName(me.c)} with ${champName(p.c)}`), elm('span', '', 'You locked in, so this is how the two go together')),
        elm('div', 'hrow', champFace(me.c), elm('span', 'hname', `${champName(me.c)} + ${champName(p.c)}`, grade(P)), elm('span', 'hpic', bar(P), ...(du && du.n ? [blocks(du.l)] : []))),
        elm('p', 'hfoot', `${q ? `High elo: won ${q.w} of ${q.n} with both on one team.` : 'Few high elo games with both on one team yet.'}${du ? ` You two: ${du.n ? wrec(du.l) : 'no games'}.` : ''}`)];
    } else {
      const wP = botFirst(role) && p.role !== DUO[role] ? 0.25 : 1, rows = pool.filter((x) => !x.off).map((x) => {
        const du = isDuo ? duoPart(x.id, duo, p.c, role) : null, P = pairD(x.parts, p.c) + (du ? du.s : 0), R = x.s - wP * pairD(x.parts, p.c) - (isDuo && x.du ? x.du.s : 0);
        return { x, P, du, b: 0.5 * 4 * P + 0.5 * R }; // ponytail: the x4 brings one pair to the size of the rest of the draft; tune with real drafts
      }).sort((a, b) => b.b - a.b).slice(0, 3);
      kids = [elm('p', 'hhead', elm('b', '', `Best for you with ${champName(p.c)}`), elm('span', '', `${POS[role]} · the whole draft counts`)),
        ...rows.map((r) => elm('div', 'hrow', champFace(r.x.id), elm('span', 'hname', champName(r.x.id), grade(r.b)), elm('span', 'hpic', bar(r.P), ...(r.du && r.du.n ? [blocks(r.du.l)] : [])))),
        elm('p', 'hfoot', `Half how each goes with ${champName(p.c)}, half the rest of the draft.${isDuo ? ' Blocks: your games together on that pair.' : ''}`)];
    }
    const html = kids.map((e) => e.outerHTML).join('');
    if (box.dataset.html !== html) { box.dataset.html = html; box.replaceChildren(...kids); } // made again every second: only when it changed
  }
  function renderPals() {
    const find = (el) => (el && advLast ? advLast.d.us.find((q) => q.pal === palAt) : null), place = (box, el, below) => { if (el) { box.style.top = `${el.offsetTop + (below ? el.offsetHeight + 8 : 0)}px`; if (below) box.style.left = `${el.offsetLeft}px`; } };
    const li = palAt && !$('csBox').hidden ? $('csRows').querySelector(`[data-pal="${palAt}"]`) : null, b1 = palBox($('csRows'), $('csRows').parentElement);
    place(b1, li);
    palFill(b1, find(li));
  }
  for (const host of [$('csRows')]) {
    const to = (e) => { const el = e.target.closest('[data-pal]'), k = el ? el.dataset.pal : ''; if (k !== palAt) { palAt = k; renderPals(); } };
    host.addEventListener('mouseover', to);
    host.addEventListener('focusin', to);
    host.addEventListener('mouseleave', () => { if (palAt) { palAt = ''; renderPals(); } });
    host.addEventListener('focusout', (e) => { if (palAt && !host.contains(e.relatedTarget) && !host.matches(':hover')) { palAt = ''; renderPals(); } });
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && palAt) { palAt = ''; renderPals(); } });
  // ---- the draft board (What's new 202, Try a draft before it): outside champ select, both teams and every champion on
  // Pregame. Each slot ranks its role with the rest of the board, from its own team's side (theirs: what beats your
  // team, none of your own games), and shows its first 3 as faces; the picked slot gets the whole helper in the middle.
  // Kept while Premade runs, not saved. Nothing goes to League.
  const tryD = { us: {}, them: {}, bans: [], at: null, who: {}, why: {}, sq: false }; // role -> champion for each team, your bans (What's new 210), who: your squad's player in a role and why: why the engine changed it (What's new 223), and at: [team, role] picked (['us', 'BANS']: your bans; null: your usual role on your team)
  const tryOn = () => $('csBox').hidden && !$('tdBox').hidden;
  const tryAt = () => tryD.at || ['us', usualRole()];
  function tryNow(t, r) { // the board for team t's role r, from t's side, with that slot left empty
    const [a, b] = t === 'us' ? [tryD.us, tryD.them] : [tryD.them, tryD.us], side = (m, ally) => Object.keys(POS).map((x) => ({ c: (ally && x === r ? 0 : m[x]) | 0, pos: x, role: x, me: ally && x === r, hover: false, pal: '' }));
    return advFill({ try: true, foe: t === 'them', sqk: t === 'us' && tryD.who[r] !== 'me' ? tryD.who[r] || '' : '', us: side(a, true), them: side(b, false), bans: tryD.bans }); // sqk: a squad friend's slot, ranked by their games, not yours
  }
  let tryMemo = {}, topsVer = 0; // topsVer: one more for each answer from /riot/champ
  function tryRanks() { // the ten rankings, worked out again only when something they go by changed
    const t = tiers(), key = JSON.stringify([tryD.us, tryD.them, tryD.bans, tryD.who, sqData().k, advOpts, ddVersion, topsVer, (myHist || []).length, [...advFavs], !!champPos]);
    if (tryMemo.key !== key || tryMemo.t !== t) {
      tryMemo = { key, t, r: {} };
      for (const s of ['us', 'them']) for (const r of Object.keys(POS)) { const d = tryNow(s, r); tryMemo.r[s + r] = { d, pool: advPool(r, d, '') }; }
    }
    return tryMemo.r;
  }
  function tryPut(c) { // into the picked slot, which stays picked
    const [t, r] = tryAt();
    if (r === 'BANS') return tryBan(c);
    tryD[t][r] = c;
    tryD.at = [t, r];
    renderGame();
  }
  // What's new 210: your bans on the board (5, kept with the draft). A banned champion can't go in a slot, and one on the
  // board can't be banned.
  function tryBan(c) {
    if (tryD.bans.length < 5 && !tryD.bans.includes(c) && ![...Object.entries(tryD.us).filter(([r]) => !tryD.who[r]).map(([, x]) => x), ...Object.values(tryD.them)].includes(c)) tryD.bans.push(c); // a squad slot's champion can be banned: it gets the next best (What's new 223)
    renderGame();
  }
  // ban ideas for the team you build: for each of their roles still empty, its their-side ranking (what beats your team
  // there) weighed by how often high elo picks it there, each champion in its best role. Balanced
  // adds the champions you lose to in your own games. Your team empty: the strongest and most picked.
  function tryBanIdeas(R) {
    const t = tiers(), mine = Object.keys(tryD.us).length > 0, best = new Map(), nem = advOpts.mode === 'balanced' ? new Map(nemeses().map((n) => [n.c, n])) : new Map();
    for (const r of Object.keys(POS)) if (!tryD.them[r]) for (const x of R['them' + r].pool) {
      if (x.off) continue;
      const sh = (((t && t.by[r] && t.by[r].get(x.id)) || [0])[0] | 0) / ((t && t.n) || 1);
      const n = nem.get(x.id), v = (mine ? x.s : x.m) * Math.sqrt(sh / 0.1) + (n ? Math.min(6, n.l) : 0); // ponytail: picked 1 game in 10 counts as is, a lost game of yours against it 1 point (6 at most); tune with real drafts
      if (!best.has(x.id) || best.get(x.id).v < v) best.set(x.id, { id: x.id, r, x, sh, v, nem: n });
    }
    return [...best.values()].sort((a, b) => b.v - a.v);
  }
  const ROLE_D = { TOP: 'M5 15V5h10', JUNGLE: 'M5 15l3-7 3 5 4-8', MIDDLE: 'M5 15 15 5', BOTTOM: 'M5 15h10V5', UTILITY: 'M10 15.5c-4-2.6-5.5-5.2-4.4-7.4 1-2 3.4-1.8 4.4.1 1-1.9 3.4-2.1 4.4-.1 1.1 2.2-.4 4.8-4.4 7.4z' }; // as the overlay's
  function roleIcon(r) {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('class', 'ri');
    svg.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', ROLE_D[r] || '');
    svg.append(p);
    return svg;
  }
  const tryArt = (c, cls = 'tart') => { const i = Object.assign(new Image(), { className: cls, alt: '', decoding: 'async', src: splashOf(c, 0) }); i.addEventListener('error', () => { i.hidden = true; }); return i; };
  const oneIn = (f) => (f < 0.02 ? 'Rarely' : Math.round(1 / f) <= 1 ? 'Most games' : `1 in ${Math.round(1 / f)} games`);
  // a ban idea in a big row: your lane (orange: it beats yours), your team (a mark on each), how often high elo picks and
  // bans it, and in Balanced your own games against it. b.x is its score from their side, where your team is theirs.
  function banRow(b) {
    const t = tiers(), x = b.x, bot = !!DUO[b.r], why = elm('span', 'why'), btn = mkBtn('bigrow', [], () => tryBan(b.id));
    const g = (label, title, ...kids) => { const w = elm('span', 'wg', elm('small', '', label), ...kids); w.title = title; why.append(w); };
    btn.title = [`Ban ${champName(b.id)}`, ...x.why].join('\n');
    btn.append(elm('span', 'bigpic', champFace(b.id)), elm('span', 'bighead', elm('b', '', champName(b.id)), grade(b.v), elm('small', 'as', `as ${POS[b.r].toLowerCase()}`)), why);
    const inLane = (r) => r === b.r || (bot && !!DUO[r]), mine = Object.keys(POS).filter((r) => tryD.us[r]), part = (c) => x.parts.find((p) => (p.k === 'lane' || p.k === 'foe') && p.c === c);
    const lane = mine.filter(inLane), rest = mine.filter((r) => !inLane(r)), said = (r) => { const p = part(tryD.us[r]); return `${champName(b.id)} against ${champName(tryD.us[r])}: ${p ? `won ${p.w} of ${p.n}` : 'few high elo games'}`; };
    if (lane.length) g('Your lane', lane.map(said).join('\n'), elm('span', 'wp', ...lane.map((r) => champFace(tryD.us[r])), laneBar(-lane.reduce((n, r) => n + ((part(tryD.us[r]) || {}).d || 0), 0))));
    if (rest.length) g('Your team', rest.map(said).join('\n'), elm('span', 'wp', ...rest.map((r) => { const p = part(tryD.us[r]); return elm('span', 'fm', champFace(tryD.us[r]), elm('i', !p ? '' : p.d >= 1 ? 'down' : p.d <= -1 ? 'up' : '')); })));
    const n = ((t && t.by[b.r] && t.by[b.r].get(b.id)) || [0])[0] | 0;
    g('Picked', `Picked as ${POS[b.r].toLowerCase()} in ${n} of ${(t && t.n) || 0} high elo games`, elm('small', 'wcap big2', oneIn(b.sh)));
    if (t && t.bn >= 100) { const k = t.ban.get(b.id) || 0; g('Banned', `Banned in ${k} of ${t.bn} high elo games`, elm('small', 'wcap big2', oneIn(k / t.bn))); }
    if (b.nem) g('You against it', 'Your own games against it', elm('span', 'blk sm', ...[...Array(Math.min(10, b.nem.n))].map((_, i) => elm('i', i < b.nem.n - b.nem.l ? 'w' : ''))), elm('small', 'wcap', `Lost ${b.nem.l} of ${b.nem.n}`));
    return btn;
  }
  // the middle for Your bans: the 3 best ideas in big rows, then every idea in the grid and every other champion A to Z
  function renderBanHelp(ideas) {
    const full = tryD.bans.length >= 5, q = advQ.trim().toLowerCase(), on = new Set([...Object.values(tryD.us), ...Object.values(tryD.them), ...tryD.bans]);
    $('draft').hidden = $('dMu').hidden = $('dBotBox').hidden = $('dBotNote').hidden = true;
    $('dPool').hidden = $('dTop').hidden = $('dSub').hidden = false;
    $('draft').dataset.key = $('dMu').dataset.key = ''; // the slot's helper draws again when a slot is picked
    const key = JSON.stringify([tryD.bans, tryD.us, tryD.them, advOpts.mode, advQ, ddVersion, ideas.map((b) => [b.id, b.v.toFixed(1)])]);
    if ($('dPool').dataset.bkey === key) return;
    $('dPool').dataset.bkey = key;
    $('dTopHead').textContent = 'Bans for your team';
    $('dSub').textContent = tryD.bans.length ? 'Next ban ideas' : 'Ban ideas';
    $('dTopRows').replaceChildren(...(full ? [elm('p', 'bempty', 'All 5 bans are in. Take one back with its x to try another.')]
      : ideas.length ? ideas.slice(0, 3).map(banRow) : [elm('p', 'hint', 'Nothing to go by yet: search for a champion below.')]));
    for (const b of $('dModes').children) b.setAttribute('aria-selected', String(b.dataset.mode === advOpts.mode));
    const has = new Set(ideas.map((b) => b.id)), list = [...ideas.map((b) => [b.id, b]), ...[...new Set(Object.values(ddChamp).map((c) => +c.key))].filter((id) => !has.has(id) && champOf(id))
      .sort((x, y) => champName(x).localeCompare(champName(y))).map((id) => [id, null])].filter(([id]) => !q || champName(id).toLowerCase().includes(q));
    const by = { matchups: 'how much each beats your team and how often it’s picked', balanced: 'win rate, how much each beats your team, how often it’s picked and your own games against it' }[advOpts.mode];
    $('dNote').textContent = list.length ? `Ranked by ${by}. No score: few high elo games.` : 'No champion by that name.';
    $('dGrid').replaceChildren(...list.map(([id, b]) => {
      const e = mkBtn('dchamp', [Object.assign(new Image(), { src: champImg(id), alt: champName(id) }), ...(b ? [advBadge(b.v)] : [])], () => {});
      e.dataset.c = id;
      if (b) e.dataset.s = advBand(b.v);
      e.setAttribute('aria-disabled', String(full || on.has(id)));
      e.title = [`${champName(id)}${tryD.bans.includes(id) ? ': banned' : on.has(id) ? ': on the board' : full ? ': all 5 bans are in' : ''}`, ...(b ? b.x.why : [])].join('\n');
      return e;
    }));
  }
  function renderTryDraft() {
    const t = tiers();
    $('tdBox').hidden = !$('csBox').hidden || !t || !t.n || (inGameNow() && !loadingNow()); // no advice during a game (Riot's rules)
    if ($('tdBox').hidden) { if ($('advBox').parentElement !== $('bansHead').parentElement) $('bansHead').before($('advBox')); return; } // back in champ select's Picks tab
    if ($('advBox').parentElement !== $('tdHelp')) $('tdHelp').append($('advBox'));
    sqBoardTick();
    const R = tryRanks(), [at, ar] = tryAt(), pick = (s, r, c) => { if (c) tryD[s][r] = c; tryD.at = [s, r]; renderGame(); };
    $('tdClear').disabled = !Object.keys(tryD.us).length && !Object.keys(tryD.them).length && !tryD.bans.length;
    const ideas = tryBanIdeas(R), full = tryD.bans.length >= 5, bansOn = ar === 'BANS';
    const sqS = new Map(), sqP = sqBoardPicks().filter((p) => p.c > 0); // a squad card's word: its pick in the comp (What's new 223)
    sqScore(sqP).s.forEach((v, i) => sqS.set(sqP[i].r, v));
    const rows = (s) => Object.keys(POS).map((r) => {
      const c = tryD[s][r] | 0, pool = R[s + r].pool, x = pool.find((y) => y.id === c);
      const k = s === 'us' && tryD.who[r]; // a squad slot: its faces are that player's swaps (What's new 223)
      return { s, r, c, k, g: k && sqS.has(r) ? sqS.get(r) : x ? x.s : null, faces: k ? sqSwaps(sqBoardPicks(), k, sqBoardGone(), advOpts.mode, sqBoardFoes()).slice(0, 3).map((o) => [o.c, o.t, [sqOn({ ...o, k })]])
        : pool.filter((y) => !y.off && y.id !== c).slice(0, 3).map((y) => [y.id, y.s, y.why]) };
    }), us = rows('us'), them = rows('them'), key = JSON.stringify([at, ar, ddVersion, us, them, tryD.bans, tryD.why, ideas.slice(0, 3).map((b) => [b.id, b.v.toFixed(1)])]);
    if ($('tdBox').dataset.key !== key) {
      $('tdBox').dataset.key = key;
      const word = (l) => { const k = l.filter((x) => x.g != null); return k.length ? [grade(k.reduce((n, x) => n + x.g, 0) / k.length)] : []; }; // the team's picks so far
      const slot = (x) => { // What's new 210: a card with the champion's splash (empty: dashed, with its role)
        const on = x.s === at && x.r === ar, el = elm('li', 'slot'), team = x.s === 'us' ? 'your' : 'their';
        el.toggleAttribute('data-on', on);
        const card = mkBtn(`tcard${x.s === 'us' ? '' : ' them'}${x.c ? '' : ' none'}`, [...(x.c ? [tryArt(x.c)] : []),
          ...(x.k ? [sqWho(x.k)] : []), elm('span', 'tctext', elm('small', '', roleIcon(x.r), POS[x.r]), elm('span', 'sname', elm('b', x.c ? '' : 'dim', x.c ? champName(x.c) : 'Empty'), ...(x.g == null ? [] : [grade(x.g)])))], () => pick(x.s, x.r), on);
        card.dataset.c = x.c || '';
        if (x.k) card.title = `${sqName(x.k)}${x.c ? ` on ${champName(x.c)}` : ''}${tryD.why[x.r] ? `: ${tryD.why[x.r]}` : ''}`;
        el.append(card);
        if (x.c) { const b = mkBtn('tcx', ['×'], () => { delete tryD[x.s][x.r]; tryD.at = [x.s, x.r]; renderGame(); }); b.ariaLabel = b.title = `Take ${champName(x.c)} out`; el.append(b); }
        const f = elm('div', 'faces', ...x.faces.map(([c, sc, why]) => { const b = mkBtn('face', [champFace(c), grade(sc)], () => pick(x.s, x.r, c)); b.title = why.join('\n'); return b; }));
        f.setAttribute('role', 'group');
        f.ariaLabel = `Best for ${team} ${POS[x.r].toLowerCase()}`;
        el.append(f);
        return el;
      };
      $('tdUs').replaceChildren(...us.map(slot));
      $('tdThem').replaceChildren(...them.map(slot));
      $('tdUsG').replaceChildren(...word(us));
      $('tdThemG').replaceChildren(...word(them));
      // your bans: 5 squares (a ban in grey; its x takes it back), then the first 3 ideas (a click bans it)
      const pickBans = () => { tryD.at = ['us', 'BANS']; renderGame(); }, head = mkBtn('bansbtn', [elm('b', '', 'Your bans'), elm('small', '', full ? 'All 5 in' : 'What beats your team')], pickBans, bansOn);
      const sq = elm('div', 'bsq', ...[0, 1, 2, 3, 4].map((i) => {
        const c = tryD.bans[i], b = c ? mkBtn('bq', [Object.assign(new Image(), { src: champImg(c), alt: '' }), Object.assign(elm('span', 'bx', '×'), { ariaHidden: 'true' })], () => { tryD.bans = tryD.bans.filter((y) => y !== c); renderGame(); }) : mkBtn('bq none', [], pickBans);
        b.ariaLabel = b.title = c ? `Take back the ${champName(c)} ban` : 'Empty ban';
        if (c) b.dataset.c = c;
        return b;
      })), f = elm('div', 'bideas', ...(full ? [] : [elm('small', '', 'Ideas'), ...ideas.slice(0, 3).map((b) => { const e = mkBtn('face', [champFace(b.id), grade(b.v)], () => tryBan(b.id)); e.title = [`Ban ${champName(b.id)}`, ...b.x.why].join('\n'); return e; })]));
      sq.setAttribute('role', 'group');
      sq.ariaLabel = 'Your 5 bans';
      f.setAttribute('role', 'group');
      f.ariaLabel = 'Ban ideas';
      $('tdBans').toggleAttribute('data-on', bansOn);
      $('tdBans').replaceChildren(head, sq, f);
    }
    renderSqComps();
    const planned = new Set(Object.keys(tryD.who).map((r) => tryD.us[r]).filter(Boolean)), free = () => { if (at !== 'us' || bansOn) for (const b of $('dGrid').querySelectorAll('.dchamp')) if (planned.has(+b.dataset.c)) b.setAttribute('aria-disabled', 'false'); }; // their pick or your ban can take a squad slot's champion
    if (bansOn) { renderBanHelp(ideas); return free(); }
    $('dPool').dataset.bkey = '';
    renderAdv(R[at + ar].d, ar);
    free();
    if (at === 'us' && tryD.who[ar]) renderSqSwaps(ar);
  }
  $('tdClear').addEventListener('click', () => { tryD.us = {}; tryD.them = {}; tryD.bans = []; tryD.who = {}; tryD.why = {}; tryD.sq = true; renderGame(); });
  // the matchup on the board (What's new 202, the Matchup explorer before it): the picked slot's champion (A) against
  // the other team's in that role (B), from the high elo games our server counts: the record, gold at 10 and how hard,
  // the lane bar (x: A in the picked slot's ranking), the runes and first items most of those games had, and the tips
  function renderMu(A, B, role, x) {
    const el = $('dMu');
    el.hidden = !A || !B;
    if (el.hidden) return void (el.dataset.key = '');
    itemsSoon();
    runesSoon();
    const top = topNow(A, role, renderGame), vs = ((top && top.all) || []).filter((g) => g.o === B), n = vs.length + (((top && top.yvs && top.yvs[B]) || [])[0] | 0), tips = top && n >= 5 ? tipsFor(A, B, role) : null;
    const lane = x && x.parts.find((p) => p.k === 'lane'), vp = top && vsPages(top, runeCountNow(A, renderGame), role, B), pg = vp && vp.pages[0] ? { perks: vp.pages[0].p, k: vp.pages[0].k, n: vp.n } : null, buys = vs.map((g) => (Array.isArray(g.b) ? g.b.filter((y) => Array.isArray(y) && y.length === 2 && y.every(Number.isInteger)) : [])).filter((y) => y.length);
    const bu = ddItems && buys.length >= 5 ? buildFrom(buys) : null, key = JSON.stringify([A, B, role, !!top, n, tips && tips.lines, lane && lane.d, pg, bu && bu.core, runeTrees.length, ddVersion]);
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    const rec = tips && tips.lines.find((l) => l.startsWith('High elo: ')), a = champName(A), b = champName(B), bar = lane ? laneBar(lane.d) : null;
    if (bar) { bar.classList.add('wide'); bar.title = `Lane: won ${lane.w} of ${lane.n}`; }
    const why = elm('span', 'why');
    if (pg) why.append(elm('span', 'wg', elm('small', '', 'Runes'), elm('span', 'wp', ...[[pg.perks[2], 'rk'], [pg.perks[1], '']].filter(([id]) => runeIcon(id)).map(([id, c]) => Object.assign(new Image(), { src: runeIcon(id), alt: runeName(id), title: runeName(id), className: c }))), elm('small', 'wcap', `in ${pg.k} of ${pg.n}`)));
    if (bu && bu.core.length) why.append(elm('span', 'wg', elm('small', '', 'First items, in order'), elm('span', 'wp', ...bu.core.slice(0, 3).map((id) => Object.assign(new Image(), { src: itemPic(id), alt: itemName(id), title: itemName(id), className: 'it' })))));
    el.replaceChildren(elm('div', 'vscard', tryArt(A, ''), tryArt(B, ''), Object.assign(elm('span', 'vsdot', 'vs'), { ariaHidden: 'true' }), elm('span', 'vsname l', a), elm('span', 'vsname r', b)), // What's new 210: both laners on their splash
      elm('div', 'muhead', elm('span', 'mutext', elm('b', '', `${a} against ${b}`),
      elm('small', '', !top ? 'Loading…' : n < 5 ? `Not enough Challenger and Grandmaster games of ${a} against ${b} yet: our server adds some every few minutes.` : rec || '')), ...(bar ? [bar] : [])),
    ...(why.children.length ? [why] : []), ...(tips ? [elm('div', 'tipsbox', elm('ul', '', ...tips.lines.filter((l) => l !== rec).map((l) => elm('li', '', l))))] : []));
  }
  $('dRoles').addEventListener('click', (e) => { const b = e.target.closest('[data-role]'); if (b) { advRole = b.dataset.role; renderGame(); } });
  $('dModes').addEventListener('click', (e) => { const b = e.target.closest('[data-mode]'); if (b) { advOpts.mode = b.dataset.mode; store.set('lpc-draft', JSON.stringify(advOpts)); renderGame(); } });
  $('dFind').addEventListener('input', () => { advQ = $('dFind').value; renderGame(); });
  $('dFind').addEventListener('keydown', (e) => { // Enter hovers the first one, Escape clears it
    const b = e.key === 'Enter' && $('dGrid').querySelector('.dchamp:not([aria-disabled="true"])');
    if (b) b.click();
    else if (e.key === 'Escape') { $('dFind').value = advQ = ''; renderGame(); }
  });
  $('dGrid').addEventListener('click', (e) => { // hover it, or lock it in (ban it) when it's hovered on your turn
    const b = e.target.closest('.dchamp'), c = b ? +b.dataset.c : 0, a = tryOn() ? null : myAction();
    if (c && b.getAttribute('aria-disabled') !== 'true') tryOn() ? tryPut(c) : a && a.isInProgress && a.championId === c ? lockIn(c) : hover(c);
  });
  $('dGrid').addEventListener('contextmenu', (e) => {
    const b = e.target.closest('.dchamp');
    if (!b) return;
    e.preventDefault();
    if (!advFavs.delete(+b.dataset.c)) advFavs.add(+b.dataset.c);
    store.set('lpc-favs', JSON.stringify([...advFavs]));
    renderGame();
  });
  addEventListener('keydown', (e) => { // a letter typed anywhere on Pregame goes to the search
    if (preViewEl.hidden || $('dPool').hidden || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || !/\p{L}/u.test(e.key) || e.code === keys.ptt || (e.target instanceof Element && e.target.closest('input, select, textarea'))) return;
    $('dFind').focus();
  });
  // where champ select is, before the time left: planning, bans, whose picks, the last seconds
  function csStage() {
    const ph = cs.timer && cs.timer.phase, now = csActions().filter((a) => a.isInProgress);
    return ph === 'PLANNING' ? 'Planning' : ph === 'FINALIZATION' ? 'Final seconds' : now.some((a) => a.type === 'ban') ? 'Ban phase'
      : !now.length ? '' : now.some((a) => cs.myTeam.some((p) => p.cellId === a.actorCellId)) ? 'Your team is picking' : 'Their team is picking';
  }
  // A rune page and summoner spells for your champion and position in a page of this app's own ("LPC ..."), with
  // Flash on the key you want: the most popular page in high elo (our server's count, on Summoner's Rift), else Riot's
  // recommended page as the League client offers it; or your own usual page from your games (Pregame settings). Your
  // own page keeps the other page's stat shards, which match history leaves out. Spells: high elo's, else Riot's.
  // runesWhy: what it couldn't do (no room for a page, your own picks kept), under the Runes tab's Save.
  let runesWhy = '';
  const mapNow = () => (gfs && gfs.map && gfs.map.id) || (gfs && gfs.gameData && gfs.gameData.queue && gfs.gameData.queue.mapId) || 11;
  // a page over Premade's own ("LPC ...") page, else as a new one, made the one League uses
  async function lpcPage(page) {
    const pages = await lcuGet('/lol-perks/v1/pages'), old = Array.isArray(pages) && pages.find((x) => x && String(x.name).startsWith('LPC ') && x.isEditable);
    let r = old ? await lcuAsk('PUT', `/lol-perks/v1/pages/${old.id}`, { ...old, ...page }) : await lcuAsk('POST', '/lol-perks/v1/pages', page);
    // What's new 256: an account with no free page (Rayan's second one, 30 Nov: League answered 400 to every new page,
    // while its own champ select makes a new page there each game) gets one for this game only, as League's own.
    // ponytail: isTemporary is League's own page field, not tried on a real client yet; the log line says if it fails
    if (!old && r.status === 400) r = await lcuAsk('POST', '/lol-perks/v1/pages', { ...page, isTemporary: true });
    if (okStatus(r) && old) await lcuAsk('PUT', '/lol-perks/v1/currentpage', old.id);
    if (!okStatus(r)) clog(`League didn’t take a rune page: ${r.status} ${(r.data && r.data.message) || ''}`.slice(0, 300));
    return r;
  }
  // two summoner spells with Flash on the key you want; what went on, for the note ('' when League didn't take them)
  async function putSpells(sp, me) {
    const onF = opts.flash === 'F' || (opts.flash === 'keep' && !(me && me.spell1Id === 4)), other = sp.find((x) => x !== 4);
    const [d, f] = sp.includes(4) && other ? (onF ? [other, 4] : [4, other]) : sp;
    return okStatus(await lcuAsk('PATCH', '/lol-champ-select/v1/session/my-selection', { spell1Id: d, spell2Id: f })) ? ` Spells: ${SPELLS[d] || 'a spell'} on D, ${SPELLS[f] || 'a spell'} on F.` : '';
  }
  async function setRunes(champ, pos) {
    const key = `${champ}/${pos}`, src = opts.runeSrc;
    if (!opts.runes || runesFor === key) return;
    runesFor = key;
    runesSoon();
    if (hand.runes && hand.spells) { runesNote = runesWhy = 'Runes and spells: your own picks, so Premade left them as they are.'; return renderGame(); }
    const name = champName(champ), map = mapNow(), top = map === 11 ? await topMine(champ, pos) : null, pop = topOk(top) && top.runes && top.runes.n >= 5 ? top.runes : null;
    let best = null;
    for (const p of [...new Set([pos || (map === 11 ? await lcuGet(`/lol-perks/v1/recommended-pages-position/champion/${champ}`) : ''), 'NONE'])].filter((p) => /^[A-Z]+$/.test(p || ''))) {
      const recs = await lcuGet(`/lol-perks/v1/recommended-pages/champion/${champ}/position/${p}/map/${map}`);
      best = Array.isArray(recs) ? recs.find((r) => r && Array.isArray(r.perks) && r.perks.length >= 6) : null;
      if (best) break;
    }
    const own = map === 11 ? myRunesOf(champ, pos) : null, useOwn = !!own && (src === 'mine' || (!pop && !best));
    if (!pop && !best && !own) { runesNote = runesWhy = `Riot has no recommended runes for ${name} here.`; return renderGame(); }
    const shards = pop ? pop.perks.slice(8) : best ? best.perks.slice(6, 9).map((x) => x.id) : [];
    const page = useOwn ? { name: `LPC ${name}`.slice(0, 25), primaryStyleId: own.perks[0], subStyleId: own.perks[1], selectedPerkIds: [...own.perks.slice(2), ...(shards.length === 3 ? shards : [5008, 5008, 5011])], current: true }
      : pop ? { name: `LPC ${name}`.slice(0, 25), primaryStyleId: pop.perks[0], subStyleId: pop.perks[1], selectedPerkIds: pop.perks.slice(2), current: true }
      : { name: `LPC ${name}`.slice(0, 25), primaryStyleId: best.primaryPerkStyleId, subStyleId: best.secondaryPerkStyleId, selectedPerkIds: best.perks.map((x) => x.id), current: true };
    const r = hand.runes ? { status: 200 } : await lpcPage(page); // a page you set by hand stays
    const sp = ((topOk(top) && top.spells) || (best && Array.isArray(best.summonerSpellIds) ? best.summonerSpellIds : [])).filter(Number.isInteger), me = myCell();
    const spells = sp.length === 2 && !hand.spells ? await putSpells(sp, me) : ''; // spells you picked by hand stay
    runesWhy = hand.runes ? `Runes: your own page, so Premade left it as it is.${spells || (hand.spells ? ' Spells: your own pick.' : '')}`
      : !okStatus(r) ? `Couldn’t add a rune page: League may be out of room for pages. Delete one in League and this app makes its own next time.${spells}` : '';
    runesNote = runesWhy
      || (useOwn ? `Runes: your own page for ${name} from ${own.n} of your games${runeName(own.perks[2]) ? ` (${runeName(own.perks[2])})` : ''}.${spells}`
      : pop ? `Runes: the most popular page for ${name}${POS[top.role] ? ', ' + POS[top.role].toLowerCase() : ''}, in ${eloIn(top.elo)} (${runeName(pop.perks[2]) ? runeName(pop.perks[2]) + ': ' : ''}${pct(pop.w / pop.n)} won in ${pop.n} games).${spells}`
      : `Runes: Riot’s page for ${name}${POS[pos] ? ', ' + POS[pos].toLowerCase() : ''}${best.keystone && best.keystone.name ? ` (${best.keystone.name})` : ''}.${spells}`);
    renderGame();
  }
  $('champForm').addEventListener('submit', (e) => { e.preventDefault(); const c = champByName($('anyChamp').value); if (c) hover(+c.key); else csSay('Pick a champion from the list.'); });
  $('pickLock').addEventListener('click', () => { const v = $('anyChamp').value.trim(), c = v && champByName(v); lockIn(c ? +c.key : 0); });
  async function reroll() {
    if (!okStatus(await lcuAsk('POST', '/lol-champ-select/v1/session/my-selection/reroll'))) notify('League didn’t reroll.', true);
    await champTick();
    renderGame();
  }
  $('rerollBtn').addEventListener('click', reroll);
  const champByName = (v) => Object.values(ddChamp).find((c) => c.name.toLowerCase() === String(v).trim().toLowerCase()) || null;

