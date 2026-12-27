  // ---- Your squad (What's new 223; Rayan, 24 Nov: "i just add friends to a squad and then ... calcalute the best possible
  // team comp we can play togather"): you and up to 4 Friends you play with, kept on this PC (lpc-squad: [{ riot, u, ic }]).
  // A friend's champions and roles are what they played on your team in your Summoner's Rift games (duoAll), yours your
  // own games there: no mastery, nobody else's match history. A comp: every way to share out the roles among you (each
  // in a role they play, a tenth of their games or more, 3 at most; nobody fits: any role, its strongest high elo picks,
  // new to them), each player's top 5 there, scored on the pick helper's scale: high elo strength in the role and
  // the player's games on it (Balanced), how each two go together in high elo and in your games together, and what the
  // team lacks (Matchups). The 3 best that differ in 2 picks or more. Banned and taken champions are out.
  let squadM = load('lpc-squad', []);
  if (!Array.isArray(squadM)) squadM = []; // the server squad before 223 (one object, voice names only): the new one starts empty
  squadM = squadM.filter((x) => x && typeof x.u === 'string' && x.u && typeof x.riot === 'string').slice(0, 4);
  const saveSquad = () => store.set('lpc-squad', JSON.stringify(squadM));
  const sqName = (k) => (k === 'me' ? 'You' : ((squadM.find((x) => x.u === k) || {}).riot || 'A friend').split('#')[0]);
  const sqComfort = (l) => { const n = l.length, w = l.filter((g) => g.w).length; return n ? Math.min(3, 0.5 + n / 4) + (n >= 5 ? 5 * (w / n - 0.5) : 0) : -5; }; // mineScore's numbers
  const sqMemo = { k: '', pools: null, tog: null };
  function sqData() { // each player's champions by role (best first, with their games: c, r, w) and your games where two of you played together
    const all = duoAll(), k = [duoMemo.k, squadM.map((x) => x.u)].join('/');
    if (sqMemo.k === k) return sqMemo;
    const keys = ['me', ...squadM.map((x) => x.u)], pools = {}, tog = new Map();
    for (const key of keys) {
      const by = {}, n = {};
      let all_ = 0;
      for (const g of all) {
        const x = key === 'me' ? [key, g.c, g.l] : g.m.find((y) => y[0] === key);
        if (!x) continue;
        all_++;
        if (!POS[x[2]] || !(x[1] > 0)) continue;
        n[x[2]] = (n[x[2]] || 0) + 1;
        const m = (by[x[2]] ||= new Map());
        m.set(x[1], [...(m.get(x[1]) || []), g]);
      }
      pools[key] = { n: all_, roles: Object.keys(n).filter((r) => n[r] >= all_ / 10).sort((a, b) => n[b] - n[a]).slice(0, 3),
        by: Object.fromEntries(Object.entries(by).map(([r, m]) => [r, [...m].map(([c, l]) => ({ c, l })).sort((a, b) => sqComfort(b.l) - sqComfort(a.l) || b.l.length - a.l.length)])) };
    }
    for (const g of all) {
      const on = [['me', g.c], ...g.m.filter((x) => keys.includes(x[0])).map((x) => [x[0], x[1]])];
      for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) { const id = sqTogKey(on[i], on[j]); tog.set(id, [...(tog.get(id) || []), g]); }
    }
    Object.assign(sqMemo, { k, pools, tog });
    return sqMemo;
  }
  const sqTogKey = (x, y) => [x.join(':'), y.join(':')].sort().join('|');
  const sqTog = (a, b) => (a.k && b.k && sqData().tog.get(sqTogKey([a.k, a.c], [b.k, b.c]))) || []; // your games with these two on these two champions, newest first
  const sqPool = (k) => sqData().pools[k] || { n: 0, roles: [], by: {} };
  function sqPlayers() { // you and the squad friends in your League lobby when you're in one, else the whole squad
    const inL = lobby && Array.isArray(lobby.members) && lobby.members.length ? new Set(lobby.members.map((m) => m && m.puuid)) : null;
    return ['me', ...squadM.filter((x) => !inL || inL.has(x.u)).map((x) => x.u)];
  }
  function sqOpts(k, r, gone, n = 5) { // a player's picks in a role: their own, else the role's strongest in high elo, new to them (C8)
    const P = sqPool(k), own = P.roles.includes(r) ? (P.by[r] || []).filter((x) => !gone.has(x.c)).slice(0, n) : [];
    if (own.length) return own;
    const t = tiers(), by = (t && t.by[r]) || new Map();
    return [...by].filter(([c, [g]]) => g >= 10 && !gone.has(c) && playsIn(c, r, t)).sort((a, b) => strong(b[0], r, t) - strong(a[0], r, t)).slice(0, 3).map(([c]) => ({ c, l: [], fresh: true }));
  }
  function sqMine(k, r, c, why) { // a squad friend's own part on the draft board, as mineScore is yours
    const l = sqL(k, r, c), w = l.filter((g) => g.w).length;
    why.push(l.length ? `${sqName(k)}: won ${w} of ${l.length} with you` : `New to ${sqName(k)}`);
    return sqComfort(l);
  }
  const sqFront = (c) => !!c && (c.tags || []).some((t) => t === 'Tank' || t === 'Fighter');
  // one pick's own part: its high elo strength, the player's games on it (-5 new to them) and -5 off their roles
  function sqOwn(p, mode) {
    const P = p.k ? sqPool(p.k) : null, off = P && !P.roles.includes(p.r) ? -5 : 0;
    return off + (mode === 'matchups' ? 0 : 100 * (advBase(p.c, p.r) - 0.5)) + (mode === 'balanced' && P ? sqComfort(p.l || []) : 0);
  }
  function sqPair(a, b, mode) { // two picks together: high elo games with both on one team (as advScore's With), and your games together (twice mineScore's scale, as duoPart's was before What's new 264)
    const p = (pairsIn(b.c, b.r) || { a: new Map() }).a.get(a.c), e = clamp(advBase(a.c, a.r) + advBase(b.c, b.r) - 0.5), l = sqTog(a, b), n = l.length, w = l.filter((g) => g.w).length;
    return (p ? 100 * ((p[1] + K_PAIR * e) / (p[0] + K_PAIR) - e) : 0) + (n ? Math.min(3, 1 + n / 2) + (n >= 5 ? 10 * (w / n - 0.5) : 0) : 0);
  }
  const sqFoe = (p, foes, mode) => (!foes.length ? 0 : advScore(p.c, p.r, [], foes).v); // against their team on the board
  function sqNeed(cs) { // what the team lacks once 4 have champions: magic or physical damage, a front line
    const ch = cs.map(champOf).filter(Boolean), ap = ch.filter(isMagic).length;
    return ch.length < 4 ? 0 : (!ap || ap === ch.length ? -2 : 0) + (ch.some(sqFront) ? 0 : -1.5);
  }
  // a comp's score: each pick's (its own part, each pair it's in, its lane) and their mean, on the pick helper's scale
  function sqScore(picks, mode = advOpts.mode, foes = []) {
    const s = picks.map((p) => sqOwn(p, mode) + sqFoe(p, foes, mode));
    for (let i = 0; i < picks.length; i++) for (let j = i + 1; j < picks.length; j++) { const v = sqPair(picks[i], picks[j], mode); s[i] += v; s[j] += v; }
    const nd = sqNeed(picks.map((p) => p.c));
    return { s, t: (picks.length ? s.reduce((n, x) => n + x, 0) / picks.length : 0) + nd };
  }
  const sqPerms = (n, rs) => (!n ? [[]] : rs.flatMap((r) => sqPerms(n - 1, rs.filter((x) => x !== r)).map((l) => [r, ...l])));
  let sqBestMemo = { k: '' };
  function sqBest(keys = sqPlayers(), gone = new Set(), mode = advOpts.mode, foes = []) { // the 3 best comps: [{ picks: [{ k, r, c, l, fresh }], t }]
    const t0 = tiers(), k = JSON.stringify([keys, [...gone], mode, foes.map((f) => [f.c, f.role]), sqData().k, topsVer, t0 && t0.n, !!champPos]);
    if (sqBestMemo.k === k) return sqBestMemo.v;
    const rs = Object.keys(POS), fits = (sp) => keys.every((x, i) => sqPool(x).roles.includes(sp[i]));
    let splits = sqPerms(keys.length, rs).filter(fits);
    const loose = !splits.length; // nobody's roles fit together: any role (C8), fewer picks each
    if (loose) splits = sqPerms(keys.length, rs);
    const all = [];
    for (const sp of splits) {
      const opts = keys.map((x, i) => sqOpts(x, sp[i], gone, loose ? 3 : 5).map((o) => ({ ...o, k: x, r: sp[i] })));
      if (opts.some((o) => !o.length)) continue;
      const own = opts.map((os) => os.map((p) => sqOwn(p, mode) + sqFoe(p, foes, mode))), pv = {};
      for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) pv[i + '/' + j] = opts[i].map((a) => opts[j].map((b) => sqPair(a, b, mode)));
      const at = [], go = (i, sum) => { // sum: each pick's own part and each pair twice (both picks have it), as sqScore adds them
        if (i === keys.length) { const picks = at.map((a, x) => opts[x][a]); all.push({ picks, t: sum / keys.length + sqNeed(picks.map((p) => p.c)) }); return; }
        for (let a = 0; a < opts[i].length; a++) {
          if (at.some((b, x) => opts[x][b].c === opts[i][a].c)) continue;
          let v = own[i][a];
          for (let x = 0; x < i; x++) v += 2 * pv[x + '/' + i][at[x]][a];
          at.push(a);
          go(i + 1, sum + v);
          at.pop();
        }
      };
      go(0, 0);
    }
    all.sort((a, b) => b.t - a.t);
    const same = (a, b) => a.picks.filter((p) => b.picks.some((q) => q.k === p.k && q.r === p.r && q.c === p.c)).length, keep = [];
    for (const c of all) { if (keep.every((x) => keys.length - same(x, c) >= Math.min(2, keys.length))) keep.push(c); if (keep.length === 3) break; }
    sqBestMemo = { k, v: keep };
    return keep;
  }
  // a player's other champions in their slot, the rest of the comp kept: each with the comp's mean after it, best first
  function sqSwaps(picks, key, gone, mode = advOpts.mode, foes = []) {
    const i = picks.findIndex((p) => p.k === key);
    if (i < 0) return [];
    const p = picks[i], used = new Set([...gone, ...picks.filter((q) => q !== p).map((q) => q.c)]);
    return sqOpts(key, p.r, used, 6).filter((o) => o.c !== p.c).map((o) => ({ ...o, t: sqScore(picks.map((q, j) => (j === i ? { ...q, c: o.c, l: o.l, fresh: o.fresh } : q)), mode, foes).t })).sort((a, b) => b.t - a.t);
  }
  // the best role swap for a player with another of the squad that keeps the comp's word (Swap with Noor)
  function sqRoleSwap(picks, key, gone, mode = advOpts.mode, foes = []) {
    const i = picks.findIndex((p) => p.k === key), now = sqScore(picks, mode, foes).t, word = GRADES.findIndex(([m]) => now >= m);
    if (i < 0) return null;
    let best = null;
    for (let j = 0; j < picks.length; j++) {
      const a = picks[i], b = picks[j];
      if (j === i || !b.k || !sqPool(a.k).roles.includes(b.r) || !sqPool(b.k).roles.includes(a.r)) continue;
      const used = new Set([...gone, ...picks.filter((q) => q !== a && q !== b).map((q) => q.c)]);
      for (const x of sqOpts(a.k, b.r, used, 3)) for (const y of sqOpts(b.k, a.r, used, 3)) {
        if (x.c === y.c) continue;
        const np = picks.map((q, z) => (z === i ? { ...a, r: b.r, c: x.c, l: x.l } : z === j ? { ...b, r: a.r, c: y.c, l: y.l } : q)), t = sqScore(np, mode, foes).t;
        if (GRADES.findIndex(([m]) => t >= m) <= word && (!best || t > best.t)) best = { with: b.k, picks: np, t, a: np[i], b: np[j] };
      }
    }
    return best;
  }
  // ---- the Squad page (What's new 223, card 4): your best comp on top, 2 other comps (a click puts one on top), who's in
  // with their champions by role from your games together, Add a friend, and Plan it on the draft board
  let sqTop = 0; // which comp is on top
  const sqFace = (k) => { // a player's face: League's icon (yours: your own), else their first letter
    const x = k === 'me' ? { riot: (me0 && me0.gameName) || 'You', ic: (me0 && me0.profileIconId) | 0 } : squadM.find((y) => y.u === k) || { riot: '?' };
    return frFace({ riot: x.riot, ic: x.ic | 0 });
  };
  const sqWho = (k) => elm('span', 'sqwho', sqFace(k), elm('b', '', sqName(k))); // the dark pill on a card's art
  const sqRec = (l) => { const w = l.filter((g) => g.w).length; return `${w}W ${l.length - w}L`; };
  const sqDamage = (cs) => { const ch = cs.map(champOf).filter(Boolean), ap = ch.filter(isMagic).length; return [elm('span', 'blk sm dmg', ...ch.map((c) => elm('i', isMagic(c) ? 'ap' : 'ad'))), elm('small', 'wcap', `${ch.length - ap} physical, ${ap} magic`)]; };
  function sqWhyRow(picks) { // Damage, Front line and Together (the pair of you with the most games together) as pictures
    const why = elm('span', 'why'), g = (label, title, ...kids) => { const w = elm('span', 'wg', elm('small', '', label), ...kids); w.title = title; why.append(w); };
    g('Damage', 'Physical (gold) and magic (blue) damage', ...sqDamage(picks.map((p) => p.c)));
    const fr = picks.filter((p) => sqFront(champOf(p.c)));
    g('Front line', 'Tanks and fighters', ...(fr.length ? [elm('span', 'wp', ...fr.map((p) => champFace(p.c)))] : [elm('small', 'wcap none', 'None')]));
    let best = null;
    for (let i = 0; i < picks.length; i++) for (let j = i + 1; j < picks.length; j++) { const l = sqTog(picks[i], picks[j]); if (l.length && (!best || l.length > best.l.length)) best = { a: picks[i], b: picks[j], l }; }
    if (best) g('Together', `${champName(best.a.c)} and ${champName(best.b.c)} in your games together`, blocks(best.l), elm('small', 'wcap', `${best.a.k === 'me' ? 'You' : sqName(best.a.k)} and ${sqName(best.b.k)}: won ${best.l.filter((x) => x.w).length} of ${best.l.length}`));
    return why;
  }
  const sqOrder = (picks) => Object.keys(POS).map((r) => picks.find((p) => p.r === r)).filter(Boolean);
  function sqCard(p, s) { // a pick as the board's card: its art, who plays it, its role, champion and word
    const card = elm('div', 'tcard sqcard', tryArt(p.c), sqWho(p.k), elm('span', 'tctext', elm('small', '', roleIcon(p.r), POS[p.r]), elm('span', 'sname', elm('b', '', champName(p.c)), grade(s))));
    card.title = `${sqName(p.k)} on ${champName(p.c)}`;
    return card;
  }
  const sqOn = (p) => { const l = p.l || []; return p.fresh || !l.length ? `New to ${p.k === 'me' ? 'you' : sqName(p.k)}` : `Won ${l.filter((g) => g.w).length} of ${l.length}${p.k === 'me' ? '' : ' with you'}`; };
  function sqCompName(c, best) { // "With Garen and Vi": what it has that the best comp doesn't
    const n = c.picks.filter((p) => !best.picks.some((q) => q.c === p.c));
    return `With ${n.map((p) => champName(p.c)).join(' and ')}`;
  }
  function renderSquadPage() {
    const ce = coachEl(); // What's new 246
    $('sqCoachBox').hidden = !ce;
    $('sqCoach').replaceChildren(...(ce ? [ce] : []));
    const gpe = planSquadEl(); // What's new 245
    $('sqGpBox').hidden = !gpe;
    $('sqGp').replaceChildren(...(gpe ? [gpe] : []));
    const v = main.querySelector('.view[data-view="squad"]');
    if (!v || v.hidden) return;
    const fr = client ? frRows().map((x) => ({ ...x, t: frTog(x) })).filter((x) => x.t && x.u).sort((a, b) => b.t.n - a.t.n || a.riot.localeCompare(b.riot)) : [];
    const P = sqData().pools, none = squadM.length && squadM.every((x) => !(P[x.u] && P[x.u].n)), keys = sqPlayers(), comps = squadM.length && me0 && !none ? sqBest(keys) : [], top = comps[sqTop] || comps[0];
    const note = !client ? 'The desktop app reads your games from League, so your squad’s comps show there.' : !me0 ? 'League is closed: open it and your squad’s comps show here. Your squad stays.'
      : !squadM.length ? (fr.length ? 'Add up to 4 friends you play with below. Premade works out the best comp you can play together.' : 'No games with friends yet: play one with a League friend and they show up here to add.')
      : none ? 'No games with your squad yet: play one together and Premade works out your comps. Your squad stays.' : !comps.length ? 'Working out your comps…' : keys.length < squadM.length + 1 ? `Only the ones in your League lobby count: ${keys.slice(1).map(sqName).join(', ') || 'just you'}.` : '';
    const key = JSON.stringify([note, squadM, sqTop, comps.map((c) => [c.t.toFixed(2), c.picks.map((p) => [p.k, p.r, p.c])]), fr.map((x) => [x.u, x.riot, x.ic, x.dot, x.t]), sqData().k, ddVersion, advOpts.mode]);
    if (v.dataset.key === key) return;
    v.dataset.key = key;
    $('sqNote').textContent = note;
    $('sqNote').hidden = !note;
    $('sqCount').textContent = squadM.length ? `You + ${squadM.length}` : '';
    $('sqWord').replaceChildren(...(top ? [grade(top.t)] : []));
    $('sqPlan').hidden = !top;
    $('sqBestBox').hidden = !top;
    if (top) {
      const sc = sqScore(top.picks), order = sqOrder(top.picks);
      $('sqBestHead').textContent = sqTop && comps[sqTop] ? sqCompName(top, comps[0]) : 'Your best comp';
      $('sqBest').replaceChildren(...order.map((p) => elm('div', 'sqpick', sqCard(p, sc.s[top.picks.indexOf(p)]), ...((p.l || []).length ? [blocks(p.l)] : []), elm('small', 'wcap', sqOn(p)))));
      $('sqWhy').replaceChildren(sqWhyRow(top.picks));
      const others = comps.map((c, i) => [c, i]).filter(([, i]) => i !== (comps[sqTop] ? sqTop : 0));
      $('sqOtherHead').hidden = !others.length;
      $('sqOthers').replaceChildren(...others.map(([c, i]) => {
        const b = mkBtn('bigrow sqcomp', [elm('span', 'sqfaces', ...sqOrder(c.picks).map((p) => elm('span', 'sqf', champFace(p.c), elm('i', '', sqName(p.k)[0])))),
          elm('span', 'bighead', elm('b', '', i ? sqCompName(c, comps[0]) : 'Best comp'), grade(c.t)), sqWhyRow(c.picks)], () => { sqTop = i; renderSquadPage(); });
        b.title = sqOrder(c.picks).map((p) => `${sqName(p.k)}: ${champName(p.c)}`).join('\n');
        return b;
      }));
    }
    // who's in: you, then each friend: their face, name, games together and win rate, their champions by role, an x
    const row = (k, x) => {
      const li = elm('li', 'sqrow'), pool = P[k] || { roles: [], by: {} }, t = x && frTog(x), [name, tag] = k === 'me' ? ['You', ''] : x.riot.split('#');
      li.append(k === 'me' ? sqFace(k) : frFace(x), elm('span', 'frtext', elm('span', 'frname', elm('b', '', name), ...(tag ? [elm('small', '', '#' + tag)] : [])), elm('small', '', k === 'me' ? 'Your own games' : t ? `${plural(t.n, 'game')} together` : 'No games together yet')));
      li.append(t ? frRing(t) : elm('span', 'frring'));
      li.append(elm('span', 'sqroles', ...pool.roles.map((r) => elm('span', 'sqrole', elm('small', '', roleIcon(r), POS[r]), elm('span', 'sqchamps', ...(pool.by[r] || []).slice(0, 4).map((e) => {
        const f = elm('span', 'sqc', champFace(e.c), elm('small', '', sqRec(e.l)));
        f.title = `${champName(e.c)}: won ${e.l.filter((g) => g.w).length} of ${e.l.length}`;
        return f;
      }))))));
      if (!pool.roles.length) li.lastChild.append(elm('small', 'wcap none', k === 'me' ? 'No Summoner’s Rift games read yet' : 'No Summoner’s Rift games together yet'));
      if (k !== 'me') { const b = mkBtn('sx', ['×'], () => { squadM = squadM.filter((y) => y.u !== k); sqTop = 0; saveSquad(); renderSquadPage(); }); b.ariaLabel = b.title = `Take ${name} out`; li.append(b); }
      return li;
    };
    $('sqList').replaceChildren(row('me'), ...squadM.map((x) => row(x.u, fr.find((y) => y.u === x.u) || x)));
    const add = fr.filter((x) => !squadM.some((y) => y.u === x.u)).slice(0, 12);
    $('sqAdd').hidden = squadM.length >= 4 || !add.length;
    $('sqAddFaces').replaceChildren(...add.map((x) => {
      const b = mkBtn('sqadd', [frFace(x), elm('span', '', x.riot.split('#')[0])], () => { if (squadM.length < 4) { squadM.push({ riot: x.riot, u: x.u, ic: x.ic | 0 }); sqTop = 0; saveSquad(); renderSquadPage(); } });
      b.title = `Add ${x.riot}: ${plural(x.t.n, 'game')} together`;
      return b;
    }));
  }
  $('sqPlan').addEventListener('click', () => { const c = (sqBest(sqPlayers()) || [])[sqTop]; if (c) sqFill(c); view('pregame', true); });
  // ---- your squad on the draft board (What's new 223, C3-C7): Your team starts with the squad's best comp, each card
  // showing who plays it (tryD.who: role -> 'me' or a friend's puuid); a squad slot's faces are that player's swaps, and
  // picked, the middle shows them as big rows with a role swap. A ban or their pick that takes a planned champion
  // gives that slot the player's next best at once (tryD.why says why). Edits stay; Squad comp fills it all again.
  const sqL = (k, r, c) => ((sqPool(k).by[r] || []).find((e) => e.c === c) || { l: [] }).l;
  const sqBoardPicks = () => Object.entries(tryD.who).map(([r, k]) => ({ k, r, c: tryD.us[r] | 0, l: sqL(k, r, tryD.us[r] | 0), fresh: !sqL(k, r, tryD.us[r] | 0).length }));
  const sqBoardGone = () => new Set([...tryD.bans, ...Object.values(tryD.them)]);
  const sqBoardFoes = () => Object.entries(tryD.them).map(([role, c]) => ({ c, role }));
  function sqFill(c) { // a comp onto Your team, the rest of it empty
    tryD.us = {};
    tryD.who = {};
    tryD.why = {};
    for (const p of c.picks) { tryD.us[p.r] = p.c; tryD.who[p.r] = p.k; }
    tryD.at = ['us', (c.picks.find((p) => p.k === 'me') || c.picks[0]).r];
    tryD.sq = true;
  }
  function sqBoardTick() { // before the board draws: the squad's comp the first time, and a planned champion banned or taken
    if (!squadM.length || !me0) return;
    if (!tryD.sq && !Object.keys(tryD.us).length) { const c = sqBest(sqPlayers(), sqBoardGone())[0]; if (c) sqFill(c); }
    const gone = sqBoardGone();
    for (const [r, k] of Object.entries(tryD.who)) {
      const c = tryD.us[r] | 0;
      if (!c || !gone.has(c)) continue;
      const next = sqSwaps(sqBoardPicks(), k, gone, advOpts.mode, sqBoardFoes())[0];
      tryD.why[r] = `${champName(c)} ${tryD.bans.includes(c) ? 'banned' : 'taken'}`;
      if (next) tryD.us[r] = next.c; else delete tryD.us[r];
    }
  }
  // the middle's top while a squad slot is picked: Swaps for Ali, 3 big rows, then the role swap that keeps the comp's word
  function sqSwapRow(p, o, now) {
    const picks = sqBoardPicks().filter((q) => q.c > 0 || q.r === p.r).map((q) => (q.r === p.r ? { ...q, c: o.c, l: o.l } : q)), was = GRADES.find(([m]) => now >= m)[2], is = GRADES.find(([m]) => o.t >= m)[2];
    const why = elm('span', 'why'), g = (label, title, ...kids) => { const w = elm('span', 'wg', elm('small', '', label), ...kids); w.title = title; why.append(w); };
    const who = p.k === 'me' ? 'You' : sqName(p.k);
    g(`${who} on it`, `${who === 'You' ? 'Your' : `${who}’s`} games on it${who === 'You' ? '' : ' with you'}, newest first`, ...((o.l || []).length ? [blocks(o.l), elm('small', 'wcap', sqOn({ ...o, k: p.k }))] : [elm('small', 'wcap none', sqOn({ ...o, k: p.k, fresh: true }))]));
    g('Team damage', 'Physical (gold) and magic (blue) damage', ...sqDamage(picks.map((q) => q.c)));
    const fr = picks.filter((q) => sqFront(champOf(q.c)));
    g('Front line', 'Tanks and fighters', ...(fr.length ? [elm('span', 'wp', ...fr.map((q) => champFace(q.c)))] : [elm('small', 'wcap none', 'None')]));
    const b = mkBtn('bigrow', [elm('span', 'bigpic', champFace(o.c)), elm('span', 'bighead', elm('b', '', champName(o.c)), grade(o.t), elm('small', 'as', was === is ? `comp stays ${is}` : `comp ${is}, was ${was}`)), why], () => { tryD.us[p.r] = o.c; delete tryD.why[p.r]; renderGame(); });
    b.classList.add('sqswap');
    b.title = `${champName(o.c)} for ${who}: the rest of your comp stays`;
    return b;
  }
  function renderSqSwaps(r) {
    const k = tryD.who[r], all = sqBoardPicks().filter((q) => q.c > 0 || q.r === r), gone = sqBoardGone(), foes = sqBoardFoes(), cur = all.filter((q) => q.c > 0);
    const now = sqScore(cur, advOpts.mode, foes).t, sw = sqSwaps(all, k, gone, advOpts.mode, foes).slice(0, 3), rs = sqRoleSwap(cur, k, gone, advOpts.mode, foes);
    const key = JSON.stringify([r, k, tryD.us, tryD.why[r], sw.map((o) => [o.c, o.t.toFixed(2)]), rs && [rs.with, rs.a.c, rs.b.c], ddVersion]);
    if ($('dTopRows').dataset.sq === key && $('dTopRows').querySelector('.sqswap, .sqnone')) return;
    $('dTopRows').dataset.sq = key;
    const who = k === 'me' ? 'you' : sqName(k);
    $('dTopHead').textContent = `Swaps for ${who}`;
    $('dSub').hidden = false;
    $('dSub').textContent = 'Other picks';
    $('dBotBox').hidden = $('dBotNote').hidden = true;
    const p = all.find((q) => q.r === r);
    $('dTopRows').replaceChildren(...(tryD.why[r] ? [elm('p', 'sqwhy', `${champName(tryD.us[r])} now: ${tryD.why[r]}.`)] : []),
      ...(sw.length ? sw.map((o) => sqSwapRow(p, o, now)) : [elm('p', 'bempty sqnone', `No other champions for ${who} in this role yet: search below.`)]));
    if (rs) {
      const line = elm('p', 'sqroleswap', `${who === 'you' ? 'You' : who} also play${who === 'you' ? '' : 's'} ${POS[rs.a.r].toLowerCase()}: ${who === 'you' ? 'you' : who} on ${champName(rs.a.c)}, ${sqName(rs.with)} on ${champName(rs.b.c)}. Your comp `, grade(rs.t), ' ');
      line.append(mkBtn('btn small', [`Swap with ${sqName(rs.with)}`], () => { for (const q of [rs.a, rs.b]) { tryD.us[q.r] = q.c; tryD.who[q.r] = q.k; } tryD.at = ['us', rs.a.r]; renderGame(); }));
      $('dTopRows').append(line);
    }
  }
  // Best comps for your squad, in the middle above the helper: 3 rows, a click puts one on Your team
  function renderSqComps() {
    const comps = squadM.length && me0 ? sqBest(sqPlayers(), sqBoardGone(), advOpts.mode, sqBoardFoes()) : [];
    $('tdSqBtn').hidden = $('tdSq').hidden = !comps.length;
    const on = (c) => c.picks.every((p) => tryD.us[p.r] === p.c && tryD.who[p.r] === p.k);
    const key = JSON.stringify([comps.map((c) => [c.t.toFixed(2), c.picks.map((p) => [p.k, p.r, p.c]), on(c)]), ddVersion]);
    if ($('tdSq').dataset.key === key) return;
    $('tdSq').dataset.key = key;
    $('tdSq').replaceChildren(elm('h3', 'ph', 'Best comps for your squad'), ...comps.map((c, i) => {
      const b = mkBtn('sqline', [elm('span', 'sqfaces', ...sqOrder(c.picks).map((p) => elm('span', 'sqf', champFace(p.c), elm('i', '', sqName(p.k)[0])))), elm('b', '', i ? sqCompName(c, comps[0]) : 'Best comp'), grade(c.t),
        ...(on(c) ? [elm('small', '', 'On your team')] : [])], () => { sqFill(c); renderGame(); }, on(c));
      b.title = sqOrder(c.picks).map((p) => `${sqName(p.k)}: ${champName(p.c)}`).join('\n');
      return b;
    }));
  }
  $('tdSqBtn').addEventListener('click', () => { const c = sqBest(sqPlayers(), sqBoardGone(), advOpts.mode, sqBoardFoes())[0]; if (c) { sqFill(c); renderGame(); } });
  // ---- your squad in champ select (What's new 223, C13-C14): with squad friends on your team, the comp is worked out in
  // the roles League gave you. Each of you still choosing gets a plan: your board champion when League gave you your
  // board role (the board's comp, else the best comp), else your best there that fits the rest. A planned champion
  // banned or taken moves to the next best at once, and says why. Teammates outside the squad count with their picks.
  const sqCsGone = () => new Set([...csBans().flat(), ...(cs.theirTeam || []).map((p) => p.championId | 0).filter(Boolean)]); // the pick helper's banned list (What's new 222), and their picks
  let sqCsMemo = { k: '' };
  function sqCsPlan() { // null, or { picks: [{ k, r, c, cell, l, plan, why }], t }
    if (!cs || !squadM.length || !me0 || mapNow() !== 11 || cs.benchEnabled) return null;
    const team = cs.myTeam.filter(Boolean), keyOf = (p) => (p.cellId === cs.localPlayerCellId ? 'me' : squadM.some((x) => x.u === p.puuid) ? p.puuid : '');
    if (team.filter(keyOf).length < 2) return null; // just you
    const done = new Set(csActions().filter((a) => a.type === 'pick' && a.completed).map((a) => a.actorCellId)), gone = sqCsGone(), theirs = new Set((cs.theirTeam || []).map((p) => p.championId | 0));
    const k = JSON.stringify([team.map((p) => [p.cellId, p.puuid, p.championId, p.championPickIntent, p.assignedPosition, done.has(p.cellId)]), [...gone], tryD.us, tryD.who, sqData().k, topsVer, advOpts.mode, ddVersion]);
    if (sqCsMemo.k === k) return sqCsMemo.v;
    const board = Object.keys(tryD.who).length ? sqBoardPicks().filter((p) => p.c > 0) : ((sqBest(['me', ...squadM.map((x) => x.u)])[0] || { picks: [] }).picks);
    const picks = [], open = [];
    for (const p of team) {
      const r = String(p.assignedPosition || '').toUpperCase(), k2 = keyOf(p), c = (p.championId || (k2 ? 0 : p.championPickIntent)) | 0;
      if (!POS[r]) continue;
      if (done.has(p.cellId) || (!k2 && c)) { if (c) picks.push({ k: k2, r, c, cell: p.cellId, l: k2 ? sqL(k2, r, c) : [] }); continue; } // locked, or outside the squad with a champion: counts, no plan
      if (!k2) continue;
      const want = (board.find((b) => b.k === k2 && b.r === r) || {}).c | 0, q = { k: k2, r, c: 0, cell: p.cellId, l: [], plan: true, why: '' };
      if (want && !gone.has(want)) Object.assign(q, { c: want, l: sqL(k2, r, want) });
      else if (want) q.why = `${champName(want)} ${theirs.has(want) ? 'taken' : 'banned'}`;
      picks.push(q);
      if (!q.c) open.push(q);
    }
    for (const q of open) { // the best fit with the rest so far
      const used = new Set([...gone, ...picks.filter((x) => x.c).map((x) => x.c)]), rest = picks.filter((x) => x.c), best = sqOpts(q.k, q.r, used, 6).map((o) => ({ o, t: sqScore([...rest, { ...q, c: o.c, l: o.l }]).t })).sort((a, b) => b.t - a.t)[0];
      if (best) Object.assign(q, { c: best.o.c, l: best.o.l, fresh: best.o.fresh });
    }
    const ok = picks.filter((x) => x.c);
    sqCsMemo = { k, v: { picks: ok, t: sqScore(ok).t } };
    return sqCsMemo.v;
  }
  function renderSqCs(plan) { // the strip over champ select: your squad's comp, its word
    $('csSq').hidden = !plan;
    if (!plan) return;
    const n = plan.picks.filter((p) => p.k).length, key = JSON.stringify([plan.picks.map((p) => [p.k, p.r, p.c, p.why]), plan.t.toFixed(2), ddVersion]);
    if ($('csSq').dataset.key === key) return;
    $('csSq').dataset.key = key;
    $('csSq').replaceChildren(elm('b', '', 'Your squad’s comp'), elm('span', 'sqfaces', ...sqOrder(plan.picks).map((p) => { const e = elm('span', 'sqf', champFace(p.c), ...(p.k ? [elm('i', '', sqName(p.k)[0])] : [])); e.title = `${p.k ? sqName(p.k) : 'Teammate'}: ${champName(p.c)}${p.plan ? ' (plan)' : ''}`; return e; })),
      grade(plan.t), elm('small', '', `${n} of your squad ${n === 1 ? 'is' : 'are'} in this game. The comp plans around the roles League gave you.`));
  }
  function sqPlanPill(plan, cell) { // on a squad friend's card while they choose: "Plan: Thresh, Lulu banned"
    const p = plan && plan.picks.find((x) => x.cell === cell && x.plan && x.k !== 'me'); // yours: the pick helper's first row
    return p ? [elm('span', 'csplan', champFace(p.c), elm('b', '', `Plan: ${champName(p.c)}${p.why ? `, ${p.why}` : ''}`))] : [];
  }
  function sqCsSwaps(box, p) { // the box beside a squad friend's card: their swaps that keep the comp, best first
    const plan = sqCsPlan(), q = plan && p && plan.picks.find((x) => x.cell === p.cell && x.plan && x.k !== 'me');
    if (!q) return false;
    const now = plan.t, sw = sqSwaps(plan.picks, q.k, sqCsGone()).slice(0, 3), was = GRADES.find(([m]) => now >= m)[2], who = sqName(q.k);
    const kids = [elm('p', 'hhead', elm('b', '', `Swaps for ${who}`), elm('span', '', 'The rest of your comp stays as planned')),
      ...sw.map((o) => { const is = GRADES.find(([m]) => o.t >= m)[2]; return elm('div', 'hrow', champFace(o.c), elm('span', 'hname', champName(o.c), grade(o.t)), elm('span', 'hpic', ...((o.l || []).length ? [blocks(o.l)] : []), elm('small', 'wcap', was === is ? `comp stays ${is}` : `comp ${is}, was ${was}`))); }),
      elm('p', 'hfoot', sw.length ? `Blocks: ${who}’s games on it with you.` : `No other champions for ${who} in this role yet.`)];
    box.toggleAttribute('data-on', true);
    const html = kids.map((e) => e.outerHTML).join('');
    if (box.dataset.html !== html) { box.dataset.html = html; box.replaceChildren(...kids); }
    return true;
  }
  // ---- Game plan (What's new 244, idea 52; Rayan's cards 27 Nov): from your Summoner's Rift games with friends on your
  // team, when you win (late or early), what to fight for (the objective with the biggest win gap) and who to play
  // around (whose having your team's most gold at 15:00 wins most). One League timeline a game, read while you're idle
  // (the crawl: never in champ select or a game), kept small in lpc-plan { u, g: { id: { w, s, d, dt, v, h, t, b, bt, top } } }:
  // won, length in s, first Dragon / Voidgrub / Herald / tower / Baron (1 yours, 0 theirs, -1 nobody), when (s), and the
  // puuid with your team's most gold at 15:00. Each friend's Premade makes its own plan from its own copy; nothing is sent.
  // ponytail: "friends" = teammates in 3 or more of your games, the newest 200 such games; widen if plans come out thin
  let planX = load('lpc-plan', {}), planVer = 0;
  if (!planX || typeof planX !== 'object' || !planX.g || typeof planX.g !== 'object') planX = { u: '', g: {} };
  if (!planX.p || typeof planX.p !== 'object') planX.p = {}; // each game's plan as it started (What's new 245): { id: { w: 'late' | 'early' | '', o, u, c } }
  const planDetail = new Map(); // a game past the 150 in detail: League's copy, until its timeline is read
  function planFacts(d, tl) {
    const m = d.ps[d.me], ours = (e) => (e.killerTeamId || (d.ps.find((p) => p.id === e.killerId) || {}).t) === m.t;
    const first = (type, f) => { const e = tlEvents(tl, type).filter(f).sort((a, b) => a.timestamp - b.timestamp)[0]; return e ? [type === 'BUILDING_KILL' ? +(e.teamId !== m.t) : +ours(e), Math.round(e.timestamp / 1000)] : [-1, 0]; }; // a tower's teamId: whose it was
    const mon = (k) => first('ELITE_MONSTER_KILL', (e) => e.monsterType === k), [d0, dt] = mon('DRAGON'), [b, bt] = mon('BARON_NASHOR'), fr = tl.frames;
    const f15 = fr.find((f) => Math.abs(f.timestamp - 900000) <= 45000), gold = (p) => (((f15 && f15.participantFrames) || {})[p.id] || {}).totalGold | 0;
    const top = f15 ? d.ps.filter((p) => p.t === m.t).sort((x, y) => gold(y) - gold(x))[0] : null;
    return { w: m.w ? 1 : 0, s: d.len || Math.round(fr[fr.length - 1].timestamp / 1000), d: d0, dt, v: mon('HORDE')[0], h: mon('RIFT_HERALD')[0],
      t: first('BUILDING_KILL', (e) => e.buildingType === 'TOWER_BUILDING' && e.teamId)[0], b, bt, top: top ? top.u : '' };
  }
  function planTodo() { // the games together still to read, newest first
    const all = duoAll(), n = new Map();
    for (const g of all) for (const x of g.m) n.set(x[0], (n.get(x[0]) || 0) + 1);
    return all.filter((g) => g.m.some((x) => n.get(x[0]) >= 3)).slice(0, 200);
  }
  async function planStep() {
    if (!(opts.gamePlan || coachOn()) || !me0 || !me0.puuid) return false;
    if (planX.u !== me0.puuid) planX = { u: me0.puuid, g: {}, p: {} }; // another account
    if (coachX.u !== me0.puuid) coachX = { u: me0.puuid, g: {}, ult: {}, cur: null, prev: null };
    const list = planTodo(), g = list.find((x) => (!planX.g[x.id] || (coachOn() && !coachX.g[x.id])) && !crawlSkip.has('p' + x.id)); // the Squad coach's deaths too (What's new 246)
    if (!g) { coachPick(); return false; }
    const d = (deep[g.id] && deep[g.id].ps && deep[g.id]) || planDetail.get(g.id);
    if (!d) {
      const x = deepOf(await lcuGet(`/lol-match-history/v1/games/${g.id}`));
      if (x && x.me >= 0) planDetail.set(g.id, x); else crawlSkip.add('p' + g.id);
      return true;
    }
    const tl = await lcuGet(`/lol-match-history/v1/game-timelines/${g.id}`);
    planDetail.delete(g.id);
    if (!goodTl(tl) || d.me < 0) { crawlSkip.add('p' + g.id); return true; }
    planX.g[g.id] = planFacts(d, tl);
    coachKeep(g.id, d, tl);
    const keep = new Set(list.map((x) => x.id));
    planX.g = Object.fromEntries(Object.entries(planX.g).filter(([k]) => keep.has(k)));
    planVer++;
    store.set('lpc-plan', JSON.stringify(planX));
    return true;
  }
  // the plan from those games (each { w, s, d, …, m: puuids on your team }) for your team now (team: [{ u, c }]): null
  // under 20 games, and a part only with 8 games each way and 15 points between them, else left out (no filler)
  const PLAN_OBJ = [['d', 'first Dragon', 'Group bot before 5:00'], ['v', 'the Voidgrubs', 'Group top for the first ones'], ['h', 'Rift Herald', 'Take it, then a tower with it'],
    ['t', 'first tower', 'Push your lane early for the first tower'], ['b', 'first Baron', 'Ward around Baron before it spawns']];
  function planOf(gs, team) {
    if (gs.length < 20) return null;
    const won = (l) => l.filter((g) => g.w).length, gap = (a, b) => (a.length >= 8 && b.length >= 8 ? won(a) / a.length - won(b) / b.length : 0), parts = [];
    const late = gs.filter((g) => g.s >= 1800), early = gs.filter((g) => g.s < 1500), when = gap(late, early);
    if (Math.abs(when) >= 0.15) parts.push(when > 0 ? { k: 'when', w: 'late', i: 'clock', b: 'You win late games', sub: 'Play safe early, Baron after 25', line: 'You win late, Baron after 25', rows: [['Past 30 min', late], ['Under 25 min', early]] }
      : { k: 'when', w: 'early', i: 'clock', b: 'You win early games', sub: 'Fight early, end before 25', line: 'You win early, end before 25', rows: [['Under 25 min', early], ['Past 30 min', late]] });
    const what = PLAN_OBJ.map(([k, name, sub]) => { const a = gs.filter((g) => g[k] === 1), b = gs.filter((g) => g[k] !== 1); return { k, name, sub, a, b, v: gap(a, b) }; }).sort((x, y) => y.v - x.v)[0];
    if (what.v >= 0.15) parts.push({ k: 'what', o: what.k, i: what.k === 'd' ? 'dragon' : what.k === 't' ? 'tower' : 'baron', b: `Fight for ${what.name}`, sub: what.sub, line: `Fight for ${what.name}`, rows: [['With it', what.a], ['Without it', what.b]] });
    const who = team.filter((p) => p.u && p.c).map((p) => { const on = gs.filter((g) => g.m.includes(p.u)), a = on.filter((g) => g.top === p.u), b = on.filter((g) => g.top !== p.u); return { ...p, a, b, v: gap(a, b) }; }).sort((x, y) => y.v - x.v)[0];
    if (who && who.v >= 0.15) { const n = champName(who.c); parts.push({ k: 'who', u: who.u, c: who.c, b: `Play around ${n}`, sub: `When ${n} has your most gold at 15`, line: `Play around ${n}`, rows: [[`${n} ahead`, who.a], ['Not ahead', who.b]] }); }
    return parts.length ? { n: gs.length, parts } : null;
  }
  // your team now ([{ u, c }], you included): the plan from your games with the friends in your League lobby on it
  const planMemo = { k: '', v: null };
  function planNow(team) {
    if (!opts.gamePlan || !me0 || mapNow() !== 11) return null;
    const inL = new Set(party), fr = new Set(team.map((p) => p.u).filter((u) => u && u !== me0.puuid && inL.has(u)));
    const k = JSON.stringify([planVer, duoMemo.k, team, [...fr]]);
    if (planMemo.k === k) return planMemo.v;
    const gs = fr.size ? duoAll().filter((g) => planX.g[g.id] && g.m.some((x) => fr.has(x[0]))).map((g) => ({ ...planX.g[g.id], m: [me0.puuid, ...g.m.map((x) => x[0])] })) : [];
    Object.assign(planMemo, { k, v: planOf(gs, team.map((p) => ({ ...p, u: p.u || '' }))) });
    return planMemo.v;
  }
  // ---- Game plan, step 2 (What's new 245): the plan kept as the game starts, its words on the fight check line a
  // minute before the objective it names (only before the first one), Done or Missed after the game in the report, and
  // on the Squad page how often you win when you follow it (2 of 3 parts Done: followed)
  function planKeep(id, ps) {
    const me = ps.find((p) => p.puuid === me0.puuid), gp = me && planNow(ps.filter((p) => p.team === me.team).map((p) => ({ u: p.puuid || '', c: p.champ | 0 })));
    if (!gp) return;
    const by = (k) => gp.parts.find((p) => p.k === k) || {};
    planX.p = Object.fromEntries([...Object.entries(planX.p), [String(id), { w: by('when').w || '', o: by('what').o || '', u: by('who').u || '', c: by('who').c || 0 }]].slice(-100));
    store.set('lpc-plan', JSON.stringify(planX));
  }
  const PLAN_EV = { d: ['Dragon', 'dragon'], h: ['Herald', 'herald'], b: ['Baron', 'baron'] };
  function planWords(name, text) { // “Dragon in 1:00. Plan: fight for first Dragon. Their Flash 1 of 5 down”
    const pp = opts.gamePlan && curGame && planX.p[String(curGame.id)], ev = pp && PLAN_EV[pp.o];
    if (!ev || ev[0] !== name || (league.events || []).some((e) => e.e === ev[1])) return text;
    const head = `${name} in 1:00.`, rest = text.slice(head.length).trim();
    return `${head} Plan: fight for ${PLAN_OBJ.find(([k]) => k === pp.o)[1]}.${rest ? ` ${rest.charAt(0).toUpperCase()}${rest.slice(1)}` : ''}`;
  }
  // each part of a game's plan against how it went (f: planFacts): [{ i, c, b, sub, done }]
  function planCheck(pp, f, champOfU) {
    const out = [], n = (o) => PLAN_OBJ.find(([k]) => k === o)[1];
    if (pp.w) out.push({ i: 'clock', b: pp.w === 'late' ? 'Win late' : 'Win early', sub: `The game lasted ${mmss(f.s)}`, done: pp.w === 'late' ? f.s >= 1500 : f.s < 1500 });
    if (pp.o) { const t = { d: f.dt, b: f.bt }[pp.o], at = t ? ` at ${mmss(t)}` : ''; out.push({ i: pp.o === 'd' ? 'dragon' : pp.o === 't' ? 'tower' : 'baron', b: n(pp.o).replace(/^the /, '').replace(/^./, (x) => x.toUpperCase()), sub: f[pp.o] === 1 ? `You took it${at}` : f[pp.o] === 0 ? `They took it${at}` : 'Nobody took it', done: f[pp.o] === 1 }); }
    if (pp.u) { const top = champOfU(f.top); out.push({ c: pp.c, b: `Play around ${champName(pp.c)}`, sub: top ? `${champName(top)} had your most gold at 15` : 'No gold at 15 in the timeline', done: f.top === pp.u }); }
    return out;
  }
  const planFollowed = (l) => l.filter((x) => x.done).length >= Math.ceil((2 * l.length) / 3);
  function planReportEl(r, tl) { // the report's Game plan card, from its timeline
    const pp = planX.p[String(r.id)];
    if (!pp || !opts.gamePlan || r.me < 0) return null;
    const d = { ps: r.players.map((p, i) => ({ id: p.pid || i + 1, u: p.puuid || '', t: p.team, w: !!p.win, c: p.champ })), me: r.me, len: r.len }, f = planFacts(d, tl);
    if (!planX.g[String(r.id)]) { planX.g[String(r.id)] = f; planVer++; store.set('lpc-plan', JSON.stringify(planX)); } // the reader needn't ask League again
    const l = planCheck(pp, f, (u) => (d.ps.find((p) => p.u === u) || {}).c);
    return elm('section', 'gpcheck', elm('h3', 'ph', 'Game plan'), ...l.map((x) => elm('div', 'gprow', planIcon(x), elm('span', 'gptext', elm('b', '', x.b), elm('small', '', x.sub)), elm('span', `gppill${x.done ? ' done' : ''}`, x.done ? 'Done' : 'Missed'))));
  }
  function planSquadEl() { // the Squad page: your wins when you followed the plan, and when you didn't
    const all = Object.entries(planX.p).filter(([id]) => planX.g[id]).map(([id, pp]) => { const f = planX.g[id]; return { w: f.w, ok: planFollowed(planCheck(pp, f, () => 0)) }; });
    const yes = all.filter((g) => g.ok), no = all.filter((g) => !g.ok);
    if (!opts.gamePlan || !all.length) return null;
    return elm('div', 'gpsq', ...[['Plan followed: you won', yes], ['Plan missed: you won', no]].filter(([, l]) => l.length).flatMap(([t, l]) => [elm('small', '', t), planBlocks(l), elm('small', 'gpn', `${won0(l)} of ${l.length}`)]));
  }
  // ---- Squad coach (What's new 246, idea 49; Rayan's cards 27 Nov): each Monday, from last week's games together
  // (Summoner's Rift with a Your squad friend on your team, 10 or more), the habit about deaths and fights that showed
  // most more often in losses than in wins (3 losses with it and 15 points or more) is the squad's goal for the week:
  // on the Squad page with a block per game together since, and your 3 worst moments with it as clips from your match
  // videos. Each game's moments come from the game plan's timeline read (still one read a game), kept in lpc-coach
  // { u, g: { id: { g, a, o, u } }, ult: { id: [[objective, ults up, s]] }, cur, prev }: a moment is [s, deaths,
  // victims' champions (0: you), their champion or the objective, you were in 0|1, s from first to last death].
  // u (ults down) only in games the fight check (243) counted ults in.
  let coachX = load('lpc-coach', {});
  if (!coachX || typeof coachX !== 'object' || !coachX.g || typeof coachX.g !== 'object') coachX = { u: '', g: {}, ult: {}, cur: null, prev: null };
  const saveCoach = () => store.set('lpc-coach', JSON.stringify(coachX));
  const coachOn = () => !!opts.squadCoach;
  const COACH = { g: ['No two of us die to one gank before 14:00', 'No two of you died to one gank before 14:00'], a: ['Nobody dies alone after 20:00', 'Nobody died alone after 20:00'],
    o: ['Nobody dies in the minute before their objective', 'Nobody died in the minute before their objectives'], u: ['Fight for objectives with 3 or more ults up', 'No objective lost with 2 or fewer ults up'] };
  const COACH_I = { q: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17h.01', u: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z' };
  const OBJ_TL = { DRAGON: 'Dragon', RIFT_HERALD: 'Herald', HORDE: 'Voidgrubs', BARON_NASHOR: 'Baron' }, ULT_TL = { Dragon: 'DRAGON', Herald: 'RIFT_HERALD', Baron: 'BARON_NASHOR' };
  function coachFacts(d, tl, id) {
    const ps = d.ps.map((p) => ({ ...p, l: p.l || '' })), m = ps[d.me];
    fillLanes(ps, tl);
    const by = new Map(ps.map((p) => [p.id, p])), jg = ps.find((p) => p.t !== m.t && p.l === 'JUNGLE'), s = (e) => Math.round(e.timestamp / 1000), has = (e, id) => e.killerId === id || (e.assistingParticipantIds || []).includes(id);
    const kills = tlEvents(tl, 'CHAMPION_KILL').filter((e) => by.has(e.victimId)).sort((a, b) => a.timestamp - b.timestamp), ours = kills.filter((e) => by.get(e.victimId).t === m.t);
    const theirs = (e) => (e.killerTeamId || (by.get(e.killerId) || {}).t) !== m.t;
    const mo = (l, foe) => [s(l[0]), l.length, l.map((e) => (e.victimId === m.id ? 0 : by.get(e.victimId).c)), foe,
      +kills.some((e) => e.timestamp >= l[0].timestamp - 5000 && e.timestamp <= l[l.length - 1].timestamp + 5000 && (e.victimId === m.id || has(e, m.id))), s(l[l.length - 1]) - s(l[0])];
    const g = [], o = [], used = new Set();
    for (let i = 0; i < ours.length && ours[i].timestamp < 840000; i++) { // gank: 2 or more of you within 10 s before 14:00, their jungler in on one
      const l = ours.slice(i).filter((e) => e.timestamp - ours[i].timestamp <= 10000 && e.timestamp < 840000);
      if (l.length < 2 || !jg || !l.some((e) => has(e, jg.id))) continue;
      g.push(mo(l, jg.c));
      i += l.length - 1;
    }
    const near = (a, b) => !a.position || !b.position || Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y) <= 2000;
    const a = ours.filter((e) => e.timestamp >= 1200000 && !kills.some((k) => k !== e && Math.abs(k.timestamp - e.timestamp) <= 15000 && near(k, e))).map((e) => mo([e], (by.get(e.killerId) || {}).c || 0));
    const obj = tlEvents(tl, 'ELITE_MONSTER_KILL').filter((e) => OBJ_TL[e.monsterType]).sort((x, y) => x.timestamp - y.timestamp);
    for (const e of obj.filter(theirs)) { // deaths in the minute before their objective
      const l = ours.filter((k) => !used.has(k) && k.timestamp < e.timestamp && e.timestamp - k.timestamp <= 60000);
      l.forEach((k) => used.add(k));
      if (l.length) o.push(mo(l, e.monsterSubType === 'ELDER_DRAGON' ? 'Elder Dragon' : OBJ_TL[e.monsterType]));
    }
    const ul = coachX.ult[String(id)]; // the fight check's count, then the next one of that objective theirs
    const u = Array.isArray(ul) ? ul.filter(([n, up, t]) => { const nx = obj.find((e) => e.monsterType === ULT_TL[n] && e.timestamp / 1000 > t); return up <= 2 && nx && theirs(nx); }).map(([n, up, t]) => [t + 60, up, [], n, 0, 0]) : null;
    return { g, a, o, ...(u && { u }) };
  }
  function coachKeep(id, d, tl) {
    if (!coachOn()) return;
    coachX.g[String(id)] = coachFacts(d, tl, id);
    coachX.g = Object.fromEntries(Object.entries(coachX.g).slice(-300)); // game ids sort as numbers: the newest 300
    saveCoach();
  }
  function coachUlt(n, text) { // the ults the fight check said, for the ults habit
    const m = /Ults (\d+) of/.exec(text);
    if (!m || !curGame) return;
    const id = String(curGame.id);
    coachX.ult[id] = [...(coachX.ult[id] || []), [n, +m[1], Math.round(gameNow())]];
    coachX.ult = Object.fromEntries(Object.entries(coachX.ult).slice(-60));
    saveCoach();
  }
  const monOf = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); }; // its Monday 00:00, your time
  function coachGames(a, b) { // your games together from a to b, read, oldest first
    const sq = new Set(squadM.map((x) => x.u));
    return duoAll().filter((g) => g.at >= a && g.at < b && coachX.g[g.id] && g.m.some((x) => sq.has(x[0]))).reverse();
  }
  const coachHas = (g, h) => !!((coachX.g[g.id] || {})[h] || []).length;
  // a week's games together: each habit's [losses with it, losses, wins with it, wins] and the goal ('' for none)
  function coachWeek(a, b) {
    const gs = coachGames(a, b), s = {};
    for (const h of 'gaou') {
      const l = gs.filter((g) => h !== 'u' || coachX.g[g.id].u), L = l.filter((g) => !g.w), W = l.filter((g) => g.w);
      s[h] = [L.filter((g) => coachHas(g, h)).length, L.length, W.filter((g) => coachHas(g, h)).length, W.length];
    }
    const gap = ([lh, L, wh, W]) => (lh >= 3 ? lh / L - (W ? wh / W : 0) : 0), best = [...'gaou'].filter((h) => gap(s[h]) >= 0.15).sort((x, y) => gap(s[y]) - gap(s[x]))[0];
    return { n: gs.length, wr: [gs.filter((g) => g.w).length, gs.length], s, h: gs.length >= 10 && best ? best : '' };
  }
  function coachPick() { // the first time Premade has read last week's games on or after a Monday
    if (!coachOn() || !me0 || !me0.puuid || !squadM.length) return;
    const wk = monOf(Date.now());
    if (coachX.cur && coachX.cur.k === wk) return;
    const w = coachWeek(monOf(wk - 1), wk), old = coachX.cur;
    coachX.prev = old && old.h && old.k === monOf(wk - 1) ? { k: wk, h: old.h, b: old.s[old.h], a: w.s[old.h], wr: old.wr, wr2: w.wr } : null; // What's new 247
    coachX.cur = { k: wk, n: w.n, h: w.h, s: w.s, wr: w.wr, cf: '', clips: [] };
    saveCoach();
    coachClips();
    renderSquadPage();
  }
  // your 3 worst moments: last week's moments of the goal you were in, most deaths first, cut from your match videos
  // ("Game 2026-11-27 18-08-58 Gwen.webm": its start, your time) from 10 s before to 5 s after, kept as clips
  // ponytail: a video's game clock comes from vidT0 (kept from What's new 246 on), else 0; a video cut to its highlights is skipped
  let coachCutting = false;
  const vidStart = (n) => { const m = /^Game (\d{4})-(\d\d)-(\d\d) (\d\d)-(\d\d)-(\d\d) /.exec(n); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : NaN; };
  function coachVid(vids, g) {
    const len = (planX.g[g.id] || {}).s || 0;
    return vids.map((v) => [v, vidStart(v.name) - g.at]).filter(([v, dt]) => dt >= -60000 && dt <= 600000 && !(len && vidPics[v.name] && vidPics[v.name][1] < len - 120)).sort((x, y) => Math.abs(x[1]) - Math.abs(y[1])).map(([v]) => v)[0];
  }
  async function coachPic(name, t) { // a picture of the moment: [data url, jpg bytes]
    const el = Object.assign(document.createElement('video'), { muted: true, crossOrigin: 'anonymous', preload: 'auto' }), ev = (n) => new Promise((res, rej) => { el.addEventListener(n, res, { once: true }); el.addEventListener('error', rej, { once: true }); setTimeout(rej, 15000); });
    try {
      el.src = client.media('game', name);
      await ev('loadedmetadata');
      el.currentTime = t;
      await ev('seeked');
      const c = Object.assign(document.createElement('canvas'), { width: 320, height: 180 });
      c.getContext('2d').drawImage(el, 0, 0, 320, 180);
      return [c.toDataURL('image/jpeg', 0.7), await shot(c)];
    } catch { return ['', null]; } finally { el.removeAttribute('src'); el.load(); }
  }
  async function coachClips() {
    const c = coachX.cur;
    if (coachCutting || !c || !c.h || c.h === 'u' || c.cf === c.h || !client || !client.clipEdit || !client.gameVideo || !client.media) return;
    coachCutting = true;
    try {
      const vids = ((await client.gameVideo('list').catch(() => [])) || []).filter((v) => !v.rec && !isRec(v.name)), out = [];
      const ms = coachGames(monOf(c.k - 1), c.k).flatMap((g) => coachX.g[g.id][c.h].filter((m) => m[4]).map((m) => ({ g, m }))).sort((x, y) => y.m[1] - x.m[1] || x.g.at - y.g.at);
      for (const { g, m } of ms) {
        const v = out.length < 3 && coachVid(vids, g);
        if (!v) continue;
        const t0 = vidT0[v.name] || 0, from = Math.max(0, m[0] - t0 - 10), to = m[0] + m[5] - t0 + 5, [pic, jpg] = await coachPic(v.name, Math.max(0, m[0] - t0));
        const name = await client.clipEdit('game', v.name, from, to, { speed: 1, crop: null, text: '', vol: 1, mute: false }, jpg, () => {}).catch(() => '');
        if (name) out.push({ name, pic, m, at: g.at });
      }
      Object.assign(c, { cf: c.h, clips: out });
      saveCoach();
      renderSquadPage();
    } finally { coachCutting = false; }
  }
  const coachWho = (m) => { const v = m[2].map((c) => (c ? champName(c) : 'You')).sort((x, y) => (y === 'You') - (x === 'You')); return v.length > 1 ? `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]}` : v[0] || 'You'; };
  const coachLine = (h, m) => h === 'g' ? `${coachWho(m)}, to their ${champName(m[3])}` : h === 'a' ? `${coachWho(m)}, alone${m[3] ? `, to their ${champName(m[3])}` : ''}` : `${coachWho(m)}, before their ${m[3]}`;
  const coachIcon = (h) => { const s = elm('span', 'gpic'); s.innerHTML = svgPath(COACH_I[h === 'u' ? 'u' : 'q'], 24); return s; };
  const coachBlocks = (l) => elm('span', 'blk sm cblk', ...l.map((k) => elm('i', k ? 'w' : '')));
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  // this week's games together against the goal: [kept, won] each, oldest first (the ults one only where it counted)
  const coachTicks = (c) => coachGames(c.k, Infinity).filter((g) => c.h !== 'u' || coachX.g[g.id].u).map((g) => [!coachHas(g, c.h), g.w]);
  function coachEl() { // the Squad page's Squad goal this week
    const c = coachX.cur;
    if (!coachOn() || !c || !squadM.length || c.k !== monOf(Date.now())) return null;
    if (!c.h) return elm('p', 'hint', c.n < 10 ? `${c.n ? `Only ${c.n} games` : 'No games'} together last week: a goal needs 10, so none this week.` : 'No habit cost you games last week: no goal this week.');
    const [lh, L, wh, W] = c.s[c.h], t = coachTicks(c), kept = t.filter(([k]) => k);
    const p = coachX.prev && coachX.prev.k === c.k && (new Date().getDay() === 1 || !t.length) ? coachX.prev : null; // Monday, or till your first game together
    const out = [...(p ? coachResultEl(p) : []), elm('p', 'hint cpick', `Picked Monday from ${c.from || c.n} games together${c.sh ? ' · your squad’s Premade has the same one' : ''}`),
      elm('div', 'cgoal', coachIcon(c.h), elm('span', 'gptext', elm('b', '', COACH[c.h][0]), elm('small', '', `Last week: in ${lh} of ${L} losses, and ${wh} of ${W} wins`))),
      elm('div', 'cweek', elm('small', '', 'This week'), ...(t.length ? [coachBlocks(t.map(([k]) => k)), elm('small', 'gpn', `Kept in ${kept.length} of ${t.length} games, and you won ${kept.filter(([, w]) => w).length} of those ${kept.length}`)] : [elm('small', 'gpn', 'No games together yet')]))];
    if (c.clips.length) out.push(elm('p', 'gphead', elm('b', '', `Your ${c.clips.length > 1 ? `${c.clips.length} worst moments` : 'worst moment'}`), elm('small', '', 'from your match videos, only moments you were in')),
      elm('div', 'cclips', ...c.clips.map((x) => {
        const b = mkBtn('cclip', [elm('span', 'cthumb', ...(x.pic ? [Object.assign(new Image(), { src: x.pic, alt: '' })] : []), elm('span', 'ctime', mmss(x.m[0])), elm('span', 'cplay', ''))
          , elm('b', '', coachLine(c.h, x.m)), elm('small', '', `${WEEKDAYS[new Date(x.at).getDay()]} · ${x.m[1] > 1 ? `${x.m[1]} deaths in ${x.m[5]} s` : '1 death'}`)], () => playClip(x.name));
        b.querySelector('.cplay').innerHTML = ico('play');
        b.setAttribute('aria-label', `Watch ${coachLine(c.h, x.m)} at ${mmss(x.m[0])}`);
        return b;
      })));
    return elm('div', 'cbox', ...out);
  }
  // ---- Squad coach, step 2 (What's new 247): the goal on League's loading screen and in the report in a game
  // together, last week's goal against the week before on Monday, and one goal for the squad: in a game together each
  // Premade sends its goal over the game channel ({t:'call', coach: { h, k, n }, u}) and every one keeps the goal picked
  // from the most games (ties: the lower player id) for the rest of the week. Ticks, clips and results stay your own.
  const coachLive = () => { const c = coachX.cur; return coachOn() && c && c.h && c.k === monOf(Date.now()) ? c : null; };
  const coachMates = (l) => { const sq = new Set(squadM.map((x) => x.u)); return l.some((u) => sq.has(u)); }; // a squad friend on your team
  function coachGoal(rows) { // the loading screen's words, in a game together
    const c = coachLive();
    return c && coachMates(rows.filter((p) => p.ally && !p.me).map((p) => p.puuid)) ? COACH[c.h][0].replace(/^./, (x) => x.toLowerCase()) : null;
  }
  function coachWhat(h, m) { // a game's first miss: “You and Twitch died to their Lee Sin at 8:12”
    const who = coachWho(m), at = ` at ${mmss(m[0])}`;
    return h === 'g' ? `${who} died to their ${champName(m[3])}${at}` : h === 'a' ? `${who} died alone${m[3] ? ` to their ${champName(m[3])}` : ''}${at}`
      : h === 'o' ? `${who} died before their ${m[3]}${at}` : `They took ${m[3]} with ${m[1]} of your ults up${at}`;
  }
  function coachReportEls(r, tl) { // the goal's row and this week's blocks, for the report's Game plan card
    const c = coachLive(), m = r.players[r.me];
    if (!c || !m || !me0 || m.puuid !== me0.puuid || r.mode !== 'CLASSIC' || r.at < c.k || !coachMates(r.players.filter((p) => p.team === m.team).map((p) => p.puuid))) return null;
    const id = String(r.id);
    if (!coachX.g[id]) coachKeep(id, { ps: r.players.map((p, i) => ({ id: p.pid || i + 1, u: p.puuid || '', t: p.team, w: !!p.win, c: p.champ, l: p.l || '' })), me: r.me }, tl);
    const f = coachX.g[id], ms = (f && f[c.h]) || [];
    if (!f || (c.h === 'u' && !f.u)) return null;
    const t = coachTicks(c), kept = t.filter(([k]) => k).length;
    return [elm('div', 'gprow', coachIcon(c.h), elm('span', 'gptext', elm('b', '', `Squad goal: ${COACH[c.h][0].replace(/^./, (x) => x.toLowerCase())}`), elm('small', '', ms.length ? coachWhat(c.h, ms[0]) : COACH[c.h][1])), elm('span', `gppill${ms.length ? '' : ' done'}`, ms.length ? 'Missed' : 'Done')),
      ...(t.length ? [elm('div', 'cweek crep', elm('small', 'gpn', `This week: kept in ${kept} of ${t.length} games together`), coachBlocks(t.map(([k]) => k)))] : [])];
  }
  const winPct = ([w, n]) => (n ? Math.round((100 * w) / n) : 0);
  const lossBlocks = ([lh, L]) => elm('span', 'blk sm rblk', ...Array.from({ length: L }, (_, i) => elm('i', i < lh ? 'h' : '')));
  function coachResultEl(p) { // Monday: last week's goal, the week before against last week
    const rate = ([lh, L]) => (L ? lh / L : 0), d = rate(p.a) - rate(p.b), word = d <= -0.1 ? 'Better' : d >= 0.1 ? 'Worse' : 'Same', up = winPct(p.wr2) - winPct(p.wr);
    return [elm('div', 'cres', elm('p', 'gphead', elm('b', '', 'Last week’s goal'), elm('span', `gppill${word === 'Better' ? ' done' : ''}`, word)),
      elm('div', 'cgoal', coachIcon(p.h), elm('span', 'gptext', elm('b', '', COACH[p.h][0]))),
      elm('div', 'gpsq', elm('small', '', `The week before: in ${p.b[0]} of ${p.b[1]} losses`), lossBlocks(p.b), elm('span', ''), elm('small', '', `Last week: in ${p.a[0]} of ${p.a[1]} losses`), lossBlocks(p.a), elm('span', '')),
      elm('p', `cwr${up > 0 ? ' up' : ''}`, `You won ${winPct(p.wr2)}% of your games together (was ${winPct(p.wr)}%): ${up > 0 ? '+' : ''}${up} points`)), elm('p', 'gphead cnow', elm('b', '', 'This week’s goal'))];
  }
  let coachSent = '';
  const coachTeam = () => { const me = livePlayers.find((p) => me0 && p.puuid === me0.puuid); return me ? livePlayers.filter((p) => p.team === me.team && p !== me).map((p) => p.puuid) : []; };
  const coachWants = () => { const c = coachLive(); return !!c && !c.sh && coachMates(coachTeam()); }; // the game channel, until your squad agrees
  function sqGoalTick() { // in a game together: your goal to your squad's Premades, once a game
    const c = coachLive();
    if (!c || !league || !gameWs || gameWs.readyState !== 1 || coachSent === league.room || !coachMates(coachTeam())) return;
    coachSent = league.room;
    const m = { t: 'call', g: league.room, coach: { h: c.h, k: c.k, n: c.from || c.n }, u: me0.puuid, id: id12(), by: myName };
    gameSeen.add(m.id);
    send(m);
    gameSend(m);
  }
  function coachHeard(x, u) { // a friend's goal: the one picked from more games wins
    const c = coachX.cur;
    if (!coachOn() || !c || !me0 || !x || x.k !== c.k || !COACH[x.h] || !(x.n > 0) || typeof u !== 'string' || u === me0.puuid) return;
    const n = c.from || c.n;
    if (x.n > n || (x.n === n && u < me0.puuid)) { if (c.h !== x.h) Object.assign(c, { h: x.h, cf: '', clips: [] }); c.from = x.n; }
    else if (!c.sh) coachSent = ''; // ours wins: sent again so theirs takes it
    c.sh = 1;
    saveCoach();
    coachClips();
    renderSquadPage();
  }
  const PLAN_I = { clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7v5l3 2' };
  const planIcon = (p) => { if (p.c) return champFace(p.c, 'gpface'); const s = elm('span', 'gpic'); s.innerHTML = PLAN_I[p.i] ? svgPath(PLAN_I[p.i], 22) : svgPath(WHEN[p.i], 22).replace('0 0 24 24', '0 0 16 16'); return s; };
  const won0 = (l) => l.filter((g) => g.w).length;
  const planBlocks = (l) => { const n = Math.min(15, l.length), w = Math.round((won0(l) * n) / l.length); return elm('span', 'blk sm', ...Array.from({ length: n }, (_, i) => elm('i', i < w ? 'w' : ''))); }; // wins first, 15 at most
  function renderCsPlan() { // once all 5 have locked in: under Squad comp's card, else a card of its own
    const team = (cs && cs.myTeam) || [], done = new Set(csActions().filter((a) => a.type === 'pick' && a.completed).map((a) => a.actorCellId));
    const gp = team.length === 5 && team.every((p) => done.has(p.cellId) && p.championId > 0) ? planNow(team.map((p) => ({ u: p.cellId === cs.localPlayerCellId ? me0.puuid : p.puuid || '', c: p.championId | 0 }))) : null;
    const box = $('csPlan'), key = JSON.stringify(gp && gp.parts.map((p) => [p.b, p.rows.map(([t, l]) => [t, l.length, won0(l)])]));
    box.hidden = !gp;
    if (!gp || box.dataset.key === key) return;
    box.dataset.key = key;
    box.replaceChildren(elm('p', 'gphead', elm('b', '', 'Game plan'), elm('small', '', `From ${gp.n} games together`)), ...gp.parts.map((p) => elm('div', 'gprow', planIcon(p), elm('span', 'gptext', elm('b', '', p.b), elm('small', '', p.sub)),
      elm('span', 'gpwl', ...p.rows.flatMap(([t, l]) => [elm('small', '', t), planBlocks(l), elm('small', 'gpn', `${won0(l)} of ${l.length}`)])))));
  }
  // under your Solo/Duo rank on Profile: the average rank in those games against yours, and the LP you win against the
  // LP you lose (League gives more for a win than it takes for a loss when your hidden MMR is above your rank)
  function mmrLine(q) {
    if (!q || !TIERS.includes(q.tier)) return '';
    const lbs = (myHist || []).filter((x) => x.queue === 420).slice(0, 20).map((x) => deep[x.id] && deep[x.id].lb).filter((x) => x != null);
    const lp = lpOf(myAcct()).filter((e) => e.q === 'RANKED_SOLO_5x5').slice(-20), w = lp.filter((e) => e.delta > 0), l = lp.filter((e) => e.delta < 0), mean = (a) => a.reduce((t, x) => t + x, 0) / a.length;
    const out = [];
    if (lbs.length >= 3) {
      const m = mean(lbs), d = m - rkRating(q);
      out.push(d >= 100 ? `Your games are around ${ratingText(m)} while you’re ${rkName(q)}, so you should climb fast.` : d <= -100 ? `Your games are around ${ratingText(m)} while you’re ${rkName(q)}, so climbing takes more wins for now.`
        : `Your games are around ${ratingText(m)}, about your rank.`);
    }
    if (w.length >= 3 && l.length >= 3) {
      const gain = Math.round(mean(w.map((e) => e.delta))), loss = Math.round(-mean(l.map((e) => e.delta)));
      out.push(`You win about ${gain} LP and lose about ${loss}${gain - loss >= 4 ? ', so your hidden MMR is above your rank' : loss - gain >= 4 ? ', so your hidden MMR is below your rank' : ''}.`);
    }
    return out.join(' ');
  }
  // Your place on the ladder (Profile): from our server's daily count of each Solo/Duo division on a server
  // (/riot/places), the players above a rank: everyone in the divisions above and a share of yours by LP; from Master up,
  // those with more LP. Asked once an hour at most for each server.
  // ponytail: takes LP as spread evenly through a division; LP counts for each division if "about" isn't close enough
  const places = {}; // server -> { asked, at, d: { 'GOLD II': players }, lp: [Master and up: players with 0-9 LP, 10-19...] }
  const PLACE_DIVS = TIERS.slice(0, 7).reverse().flatMap((t) => ['I', 'II', 'III', 'IV'].map((d) => `${t} ${d}`)); // Diamond I down to Iron IV
  function placeLine(plat, q) {
    if (!PLATS[plat] || !q || !TIERS.includes(q.tier)) return '';
    const L = (places[plat] ||= {}), sum = (a) => a.reduce((t, x) => t + (x | 0), 0);
    if (!(performance.now() - L.asked < 3600e3)) {
      L.asked = performance.now();
      fetch(`${serverUrl}/riot/places?p=${plat}`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.d && Array.isArray(j.lp)) { Object.assign(L, j); if (!profView.hidden) renderProfile(); } }).catch(() => {});
    }
    if (!L.d) return '';
    const apex = sum(L.lp), all = apex + sum(PLACE_DIVS.map((k) => L.d[k])), i = TIERS.indexOf(q.tier), lp = q.leaguePoints | 0, b = Math.floor(lp / 10), at = PLACE_DIVS.indexOf(`${q.tier} ${q.division}`);
    if (!all || (i < 7 && at < 0)) return '';
    const above = i >= 7 ? sum(L.lp.slice(b + 1)) + (L.lp[b] | 0) * (1 - ((lp % 10) + 0.5) / 10) : apex + sum(PLACE_DIVS.slice(0, at).map((k) => L.d[k])) + (L.d[PLACE_DIVS[at]] | 0) * (1 - Math.min(99, lp) / 100);
    const place = Math.min(all, Math.round(above) + 1), top = (100 * place) / all;
    return `Top ${top < 10 ? Math.max(0.1, top).toFixed(1) : Math.round(top)}% of ${PLATS[plat][0]} · about #${place.toLocaleString('en-US')}`;
  }
  async function keepDeep(id, m) { // a game just played: its players now, its timeline once Riot has it
    const d = deepOf(m);
    if (!d) return;
    deep[id] = d;
    saveDeep();
    if (d.mode !== 'CLASSIC' || !has17() || d.me < 0) return;
    const tl = await lcuGet(`/lol-match-history/v1/game-timelines/${id}`);
    if (goodTl(tl)) { d.tl = deepTl(d, tl); saveDeep(); }
  }
  // people in your games in detail: puuid -> [{ with: on your team, win: your result, at }]
  let metVer = -1, metMap = new Map();
  function metIn(puuid) {
    if (metVer !== deepVer) {
      metVer = deepVer;
      metMap = new Map();
      for (const g of Object.values(deep)) {
        const m = g.ps && g.ps[g.me];
        if (m) for (const p of g.ps) if (p !== m && p.u) metMap.set(p.u, [...(metMap.get(p.u) || []), { with: p.t === m.t, win: m.w, at: g.at }]);
      }
    }
    return (puuid && metMap.get(puuid)) || [];
  }
  const myGames = () => Object.values(deep).filter((g) => g.ps && g.ps[g.me] && (!me0 || g.ps[g.me].u === me0.puuid)); // the account League has now

