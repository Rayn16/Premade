  // ---- your rank from League's client, and its place on one ladder (Stats' Ranked climb, goals)
  const LADDER_DIV = ['IV', 'III', 'II', 'I'];
  const ladder = (e) => { const i = TIERS.indexOf(e.tier); return i < 0 ? null : i >= 7 ? 2800 + (e.lp | 0) : i * 400 + Math.max(0, LADDER_DIV.indexOf(e.div)) * 100 + (e.lp | 0); };
  let rankNow = null, rankAt = -Infinity;
  let rankAsk = null; // the ask in flight, so Stats' top and Ranked both wait for the same answer
  async function myRank() { // your rank from League's client, asked once a minute at most
    if (!lcuOn()) return;
    if (performance.now() - rankAt >= 60000) {
      rankAt = performance.now();
      rankAsk = lcuGet('/lol-ranked/v1/current-ranked-stats').then((r) => { if (r && r.queueMap) rankNow = r.queueMap; });
    }
    return rankAsk;
  }
  // one game in a list: the champion, when, K/D/A, CS, its biggest multikill and first blood, items and the result;
  // opened, the game's report. who: whose game it is (you if not said); plat: their server, for Riot's copy of a game
  // League's client can't give
  const MULTI = ['', '', 'Double kill', 'Triple kill', 'Quadra kill', 'Pentakill'];
  function gameLi(x, who, plat) {
    const li = document.createElement('li');
    // a row like Porofessor's (What's new 176): the result edge, the champion, Victory or Defeat over the queue and when,
    // the K/D/A with deaths in red, CS and length, tags and items. .gwhat keeps the whole line for screen readers.
    li.innerHTML = '<details><summary class="gsum"><img class="pic0" alt="" loading="lazy"><span class="gr1"><span class="gres"></span><small><span class="gq"></span> · <span class="gwhen"></span></small></span><span class="gk" aria-hidden="true"><b><span></span> / <span class="d"></span> / <span></span></b><small></small></span><span class="gcs" aria-hidden="true"><b></b><small></small></span><span class="gwhat sr"></span><span class="tags"></span><span class="gitems"></span></summary><div class="gbody"></div></details>';
    li.querySelector('img').src = champImg(x.champ);
    li.querySelector('.gwhen').textContent = whenText(x.at);
    li.querySelector('.gq').textContent = QUEUES[x.queue] || cap(x.mode);
    li.querySelectorAll('.gk b span').forEach((s, i) => { s.textContent = [x.k, x.d, x.a][i]; });
    li.querySelector('.gk small').textContent = `${kda(x.k, x.d, x.a)} KDA`;
    li.querySelector('.gcs b').textContent = `${x.cs} CS`;
    li.querySelector('.gcs small').textContent = `${Math.round(x.len / 60)} min`;
    li.querySelector('.gwhat').textContent = [champName(x.champ), `${x.k}/${x.d}/${x.a}`, `${x.cs} CS`, `${Math.round(x.len / 60)} min`, QUEUES[x.queue] || cap(x.mode)].join(' · ');
    li.querySelector('.tags').append(...[MULTI[Math.min(5, Math.max(x.multi | 0, x.penta ? 5 : x.quadra ? 4 : 0))], x.fb && 'First blood'].filter(Boolean).map((t) => tag('good', t)));
    li.querySelector('.gitems').append(...(x.items || []).map((id) => { const img = Object.assign(new Image(), { src: itemPic(id), alt: '', title: itemName(id), loading: 'lazy' }); img.dataset.id = id; return img; }));
    if ((x.queue === 2400 || x.mode === 'KIWI') && x.augs && x.augs.length) { // ARAM: Mayhem: the augments you took, in order, from League's match history
      mayNamesSoon();
      const g = document.createElement('span');
      g.className = 'gaugs';
      g.append(...x.augs.map((id, i) => {
        const a = mayAug(id) || { name: `Augment ${id}`, rarity: '', icon: '' }, e = document.createElement('span');
        e.className = `maug ${a.rarity}`;
        e.title = `${a.name}, ${['at the start', 'at 7', 'at 11', 'at 15', 'at 21'][i] || 'extra'}`;
        if (a.icon) e.append(Object.assign(new Image(), { src: a.icon, alt: '', loading: 'lazy' })); else e.textContent = a.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2);
        return e;
      }));
      li.querySelector('.gsum').classList.add('may');
      li.querySelector('.gcs').after(g);
    }
    li.querySelector('.gres').dataset.r = x.win ? 'Win' : 'Lose';
    li.querySelector('.gres').textContent = x.win ? 'Victory' : 'Defeat';
    li.querySelector('details').addEventListener('toggle', async (e) => {
      const body = li.querySelector('.gbody'), old = body.querySelector('.report');
      if (e.target.open && old) { delete old.dataset.picked; rtabShow(old, 'overview'); } // each opened game starts on Overview
      if (!e.target.open || body.childElementCount) return;
      body.textContent = 'Loading the report…';
      itemsSoon();
      const r = await reportFor(x, who, plat).catch(() => null);
      body.replaceChildren(r ? reportEl(r) : 'Couldn’t load this game from Riot.');
      if (r) (lcu ? reportOpen : riotMore)(body.firstChild, r);
    });
    return li;
  }
  const whenText = (t) => new Date(t).toLocaleString([], { ...(new Date(t).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }), month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const ord = (n) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
  // a TFT game on the TFT page (tftOf): the place, the queue, level, length and when, each unit with its stars and items,
  // and Copy team code for its board
  function tftLi(x) {
    const li = document.createElement('li'), gp = Object.assign(document.createElement('span'), { className: 'gp', textContent: ord(x.place) }), gm = Object.assign(document.createElement('span'), { className: 'gm' }), gu = Object.assign(document.createElement('span'), { className: 'gu' });
    gp.dataset.r = x.place === 1 ? 'first' : x.place <= 4 ? 'top' : '';
    gm.append(Object.assign(document.createElement('b'), { textContent: QUEUES[x.queue] || 'TFT' }), Object.assign(document.createElement('small'), { textContent: `Level ${x.level} · ${Math.round(x.len / 60)} min · ${whenText(x.at)}` }));
    gu.append(...x.units.map(([c, t, items]) => {
      const u = document.createElement('span'), st = Object.assign(document.createElement('span'), { className: 'st', textContent: '★'.repeat(Math.max(1, t)) }), pic = tftImg(tftPic(c)), gi = Object.assign(document.createElement('span'), { className: 'gi' });
      const r = tftRows().find((y) => y.id === c || tftKey(y.name) === tftKey(tftName(c)));
      st.dataset.s = t;
      pic.className = 'cp';
      if (r) pic.dataset.cost = r.cost;
      u.title = [`${tftName(c)} ${st.textContent}`, ...items.map(tftName)].join(' · ');
      gi.append(...items.map((i) => tftImg(tftPic(i))));
      u.append(st, pic, gi);
      return u;
    }));
    li.append(gp, gm, gu);
    const code = tftBoardCode(x); // this board for the Team Planner
    if (code) li.append(tftBtn('Copy team code', () => tftCopy(code)));
    return li;
  }
  // a game's report: kept from when it ended, else from League's client, else Riot's copy through our server
  async function reportFor(x, who = me0 && me0.puuid, plat = '') {
    if ((!who || (me0 && who === me0.puuid)) && reports[x.id]) return reports[x.id];
    const m = lcuOn() && lcu ? await lcuGet(`/lol-match-history/v1/games/${x.id}`) : null;
    if (m) return makeReport(m, null, who);
    return riotOn && PLATS[plat] ? makeReport(v4of(await riotCopy(x.id, plat)), null, who) : null;
  }

  // ---- League stats (desktop app 1.6+, all of it with 1.7): your games in detail, your own runes, build and skill
  // order, auto hover, ban ideas, matchup notes, scouting tags, Clash, the game report's replay, laning and item
  // timeline, Stats' tabs, and friends' ranks in the room. All from League's own client on this PC and Riot's Data
  // Dragon; nothing from other sites.
  const has17 = () => !!(client && client.clips); // 1.7 lets timelines, replays, spectating, Clash and item sets through

  // Your games in detail, kept on this computer (lpc-deep): all ten players of each game, for duo records, players
  // seen before, nemeses, best allies and who you played with most; and for Summoner's Rift games what the timeline
  // says about you: your buys, skill order and laning. Filled one game every 1.5 s, newest first, while League is
  // open and you're not in champ select or a game.
  let deep = load('lpc-deep', {}), deepVer = 0, crawlAt = 0, crawling = false;
  if (!deep || typeof deep !== 'object' || Array.isArray(deep)) deep = {};
  const crawlSkip = new Set(); // games League didn't give, not asked again until the page reloads
  function saveDeep() {
    deep = Object.fromEntries(Object.entries(deep).sort((a, b) => b[1].at - a[1].at).slice(0, 150));
    deepVer++;
    store.set('lpc-deep', JSON.stringify(deep));
    if (!statsView.hidden && statsTab === 'you') renderSwings();
  }
  function deepOf(m) {
    if (!m || !Array.isArray(m.participants) || m.participants.length < 2) return null;
    const ids = new Map((m.participantIdentities || []).map((x) => [x.participantId, x.player || {}]));
    const ps = m.participants.map((p) => {
      const w = ids.get(p.participantId) || {}, s = p.stats || {};
      return { u: String(w.puuid || ''), n: w.gameName ? `${w.gameName}#${w.tagLine || ''}` : String(w.summonerName || ''), c: p.championId | 0, t: p.teamId | 0, l: laneOf(m, p), w: !!s.win, id: p.participantId | 0 };
    });
    return { at: +m.gameCreation || 0, len: +m.gameDuration || 0, q: m.queueId | 0, mode: String(m.gameMode || ''), me: ps.findIndex((p) => !!me0 && p.u === me0.puuid), ps };
  }
  // Who played where, from the timeline's first ten minutes, for games League's client gave no lanes for: the most
  // jungle camps on a team is its jungler, then top (the left and top edges), bottom (the bottom and right edges; the
  // one with fewer minions is the support) or middle. Map coordinates start at the blue base, bottom left.
  // ponytail: a rough guess from average spots; Riot's own lanes win whenever the client gives them
  function lanesOf(tl, ps) {
    const fr = (tl && Array.isArray(tl.frames) ? tl.frames : []).filter((f) => f.timestamp >= 120000 && f.timestamp <= 600000);
    if (!fr.length) return null;
    const last = fr[fr.length - 1].participantFrames || {}, out = new Map();
    for (const team of new Set(ps.map((p) => p.t))) {
      const info = ps.filter((p) => p.t === team).map((p) => {
        let x = 0, y = 0, n = 0;
        for (const f of fr) { const q = (f.participantFrames || {})[p.id]; if (q && q.position) { x += q.position.x; y += q.position.y; n++; } }
        const q = last[p.id] || {};
        return { p, x: n ? x / n / MAP : 0.5, y: n ? y / n / MAP : 0.5, jg: q.jungleMinionsKilled | 0, cs: q.minionsKilled | 0 };
      });
      const jg = info.slice().sort((a, b) => b.jg - a.jg)[0], bot = [];
      if (jg && jg.jg >= 8) out.set(jg.p.id, 'JUNGLE');
      for (const i of info) {
        if (out.has(i.p.id)) continue;
        const lane = (i.x < 0.3 && i.y > 0.4) || (i.y > 0.7 && i.x < 0.6) ? 'TOP' : (i.y < 0.3 && i.x > 0.4) || (i.x > 0.7 && i.y < 0.6) ? 'BOTTOM' : 'MIDDLE';
        if (lane === 'BOTTOM') bot.push(i); else out.set(i.p.id, lane);
      }
      bot.sort((a, b) => b.cs - a.cs).forEach((i, k) => out.set(i.p.id, k ? 'UTILITY' : 'BOTTOM'));
    }
    return out;
  }
  // From a timeline: someone's buys ([seconds, item], with undone ones taken out), the order they levelled their
  // abilities (1 Q to 4 R), and two players' CS, gold and XP at 10 and 15 minutes
  function buysOf(tl, pid) {
    const out = [];
    for (const f of (tl && tl.frames) || []) for (const e of f.events || []) {
      if (e.participantId !== pid) continue;
      if (e.type === 'ITEM_PURCHASED' && e.itemId) out.push([Math.round(e.timestamp / 1000), e.itemId | 0]);
      else if (e.type === 'ITEM_UNDO' && out.length) { const i = out.map((b) => b[1]).lastIndexOf((e.beforeId || e.itemId) | 0); out.splice(i >= 0 ? i : out.length - 1, 1); } // Riot's copy names the undone item beforeId
    }
    return out;
  }
  // everyone's buys in a game, in r.players' order: from League's timeline when it has them (League's own copy often
  // has no item events), else kept on the report, else Riot's copy of the timeline through our server, kept on the
  // report so a game asks Riot once. Null when nobody has them (before our server passes Riot's timeline, or Riot
  // has none yet).
  async function buysFor(r, tl) {
    const own = tl ? r.players.map((p, i) => buysOf(tl, p.pid || i + 1)) : [];
    if (own.some((b) => b.length)) return own;
    if (Array.isArray(r.buys) && r.buys.length === r.players.length) return r.buys;
    const plat = r.plat || myPlat;
    if (!PLATS[plat]) return null;
    const t = await riotCheck().then(() => (riotOn ? riotGet(PLATS[plat][1], `/lol/match/v5/matches/${plat.toUpperCase()}_${r.id}/timeline`) : null)).catch(() => null);
    const info = t && t.info, fr = info && Array.isArray(info.frames) ? info.frames : null;
    if (!fr) return null;
    const ids = Array.isArray(info.participants) ? info.participants : [], m = r.players.some((p) => !ids.some((x) => p.puuid && x.puuid === p.puuid)) ? await riotCopy(r.id, plat) : null;
    const qs = r.players.map((p) => ids.find((x) => p.puuid && x.puuid === p.puuid) || (m ? m.info.participants.find((x) => x.championId === p.champ && x.teamId === p.team) : null)); // by puuid, else by champion and team as extrasFor does
    r.buys = qs.map((q) => (q ? buysOf({ frames: fr }, q.participantId) : []));
    r.plates = platesOf({ frames: fr }, qs.map((q) => (q ? q.participantId : 0))) || r.plates; // each player's own (What's new 219)
    if (reports[r.id] === r) store.set('lpc-reports', JSON.stringify(reports));
    return r.buys;
  }
  function skillsOf(tl, pid) {
    const out = [];
    for (const f of (tl && tl.frames) || []) for (const e of f.events || []) if (e.type === 'SKILL_LEVEL_UP' && e.participantId === pid && e.skillSlot >= 1 && e.skillSlot <= 4) out.push(e.skillSlot);
    return out;
  }
  function laneAt(tl, a, b) { // [[minute, [cs, gold, xp] of a, of b]] at 10 and 15 minutes, from the frame (one a minute) nearest
    const fr = (tl && tl.frames) || [];
    return [10, 15].map((min) => {
      const f = fr.slice().sort((x, y) => Math.abs(x.timestamp - min * 60000) - Math.abs(y.timestamp - min * 60000))[0];
      if (!f || Math.abs(f.timestamp - min * 60000) > 45000) return null;
      const s = (pid) => { const q = (f.participantFrames || {})[pid] || {}; return [(q.minionsKilled | 0) + (q.jungleMinionsKilled | 0), q.totalGold | 0, q.xp | 0]; };
      return [min, s(a), s(b)];
    }).filter(Boolean);
  }
  function fillLanes(ps, tl) { // lanes the client didn't give, guessed from the timeline
    if (ps.every((p) => p.l)) return;
    const ls = lanesOf(tl, ps);
    if (ls) for (const p of ps) p.l = p.l || ls.get(p.id) || '';
  }
  function deepTl(g, tl) {
    const m = g.ps[g.me];
    if (!m) return null;
    fillLanes(g.ps, tl);
    const o = m.l ? g.ps.find((p) => p.t !== m.t && p.l === m.l) : null, f15 = (tl.frames || []).find((f) => Math.abs(f.timestamp - 900000) <= 45000);
    return { buys: buysOf(tl, m.id).slice(0, 60), skills: skillsOf(tl, m.id).slice(0, 18), opp: o ? g.ps.indexOf(o) : -1, lane: o ? laneAt(tl, m.id, o.id) : [],
      g15: f15 ? g.ps.reduce((n, p) => n + (p.t === m.t ? 1 : -1) * (((f15.participantFrames || {})[p.id] || {}).totalGold | 0), 0) : null }; // your team's gold lead at 15 minutes
  }
  const goodTl = (tl) => !!tl && Array.isArray(tl.frames) && tl.frames.length > 0;
  async function crawl() { // true when it asked League for something
    if (crawling || !lcuOn() || !lcu || !me0 || !myHist || /^(ReadyCheck|ChampSelect|GameStart|InProgress|Reconnect)$/.test(lcu) || performance.now() - crawlAt < 1500) return false;
    crawling = true;
    crawlAt = performance.now();
    try {
      const todo = myHist.find((g) => !deep[g.id] && !crawlSkip.has(g.id));
      if (todo) {
        const d = deepOf(await lcuGet(`/lol-match-history/v1/games/${todo.id}`));
        if (d) { deep[todo.id] = d; saveDeep(); } else crawlSkip.add(todo.id);
        return true;
      }
      const t = has17() && myHist.filter((g) => g.mode === 'CLASSIC').find((g) => deep[g.id] && !(deep[g.id].tl && 'g15' in deep[g.id].tl) && !crawlSkip.has('t' + g.id)); // read before g15 too
      if (!t) return (await lobbyStep()) || (await planStep()) || duoStep();
      const tl = await lcuGet(`/lol-match-history/v1/game-timelines/${t.id}`), d = deep[t.id];
      if (goodTl(tl) && d.me >= 0) { d.tl = deepTl(d, tl); saveDeep(); } else crawlSkip.add('t' + t.id);
      return true;
    } finally { crawling = false; }
  }
  // Your hidden MMR, roughly: the average Solo/Duo rank of the other nine players in each of your last 20 Solo/Duo games
  // (lb, kept with the game), from their ranks now, asked of League's client one player a turn
  const rkNow = new Map(); // puuid -> their Solo/Duo rank as a number (rating), null unranked
  async function lobbyStep() {
    const g = myHist.filter((x) => x.queue === 420).slice(0, 20).find((x) => deep[x.id] && deep[x.id].me >= 0 && !('lb' in deep[x.id]) && !crawlSkip.has('r' + x.id));
    if (!g) return false;
    const d = deep[g.id], them = d.ps.filter((p, i) => i !== d.me && p.u), u = them.map((p) => p.u).find((x) => !rkNow.has(x));
    if (u) {
      const s = scoutData.get(u), r = s ? { queueMap: s.ranked } : await lcuGet(`/lol-ranked/v1/ranked-stats/${u}`);
      if (r) rkNow.set(u, rkRating((r.queueMap || {}).RANKED_SOLO_5x5));
      else crawlSkip.add('r' + g.id); // League didn't say: that game waits for the next start
      return true;
    }
    const v = them.map((p) => rkNow.get(p.u)).filter((x) => x != null);
    d.lb = v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
    saveDeep();
    return true;
  }
  // Your duo (What's new 189): your own Summoner's Rift games past the newest 100, up to 1,000 back, read the same way
  // (one League call every 1.5 s while you're idle), each kept small in lpc-duo: when, the queue, your champion, role
  // and result, and your four teammates (their id, champion, role). Only your own match history, nobody else's.
  let duoX = load('lpc-duo', {}), duoVer = 0, duoQ = [], duoBeg = 100, duoEnd = false;
  if (!duoX || typeof duoX !== 'object' || !duoX.g || typeof duoX.g !== 'object') duoX = { u: '', g: {} };
  const duoRec = (d) => { const m = d.ps[d.me]; return { at: d.at, q: d.q, w: m.w ? 1 : 0, c: m.c, l: m.l, m: d.ps.filter((p) => p !== m && p.t === m.t && p.u).map((p) => [p.u, p.c, p.l]) }; };
  async function duoStep() {
    if (!me0 || !me0.puuid) return false;
    if (duoX.u !== me0.puuid) { duoX = { u: me0.puuid, g: {} }; duoQ = []; duoBeg = 100; duoEnd = false; } // another account
    const id = duoQ.find((x) => !deep[x] && !duoX.g[x] && !crawlSkip.has('d' + x));
    if (id) {
      const d = deepOf(await lcuGet(`/lol-match-history/v1/games/${id}`));
      if (d && d.me >= 0) { duoX.g[id] = duoRec(d); duoVer++; store.set('lpc-duo', JSON.stringify(duoX)); } else crawlSkip.add('d' + id);
      return true;
    }
    if (duoEnd || duoBeg >= 1000) return false;
    const h = await lcuGet(`/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=${duoBeg}&endIndex=${duoBeg + 19}`), raw = (h && h.games && h.games.games) || [];
    if (!raw.length) duoEnd = true; // League's client goes no further back (or didn't answer): not asked again until the page reloads
    duoBeg += 20;
    duoQ.push(...gamesOf(h).filter((g) => g.mode === 'CLASSIC').map((g) => g.id));
    return true;
  }
  // your Summoner's Rift games with your four teammates, newest first: the 150 in detail and the duo store
  const duoMemo = { k: '', all: [] };
  function duoAll() {
    const k = [deepVer, duoVer, me0 && me0.puuid, Object.keys(deep).length].join('/');
    if (duoMemo.k !== k) {
      const all = new Map(me0 && duoX.u === me0.puuid ? Object.entries(duoX.g) : []);
      for (const [id, d] of Object.entries(deep)) if (d.mode === 'CLASSIC' && d.ps && d.ps[d.me] && (!me0 || d.ps[d.me].u === me0.puuid)) all.set(id, duoRec(d));
      duoMemo.k = k;
      duoMemo.all = [...all].map(([id, g]) => ({ ...g, id })).sort((a, b) => b.at - a.at); // id: the Game plan reads its timeline
    }
    return duoMemo.all;
  }
  // your duo in this champ select: the teammate you played the most of those games with, 3 or more, with your games
  // together (your champion, theirs, the result), newest first
  const duoNowMemo = { k: '', v: null };
  function duoNow() {
    if (!cs || !me0) return null;
    const mates = cs.myTeam.filter((p) => p.cellId !== cs.localPlayerCellId && !hidden(p)), all = duoAll(), k = JSON.stringify([duoMemo.k, mates.map((p) => [p.puuid, p.championId, p.championPickIntent, p.assignedPosition])]);
    if (duoNowMemo.k === k) return duoNowMemo.v;
    const best = mates.map((p) => ({ p, l: all.filter((g) => g.m.some((x) => x[0] === p.puuid)) })).sort((a, b) => b.l.length - a.l.length)[0];
    duoNowMemo.k = k;
    duoNowMemo.v = !best || best.l.length < 3 ? null : { u: best.p.puuid, cell: best.p.cellId, name: best.p.gameName || 'your duo', role: String(best.p.assignedPosition || '').toUpperCase(), c: (best.p.championId || best.p.championPickIntent) | 0,
      games: best.l.map((g) => ({ c: g.c, dc: g.m.find((x) => x[0] === best.p.puuid)[1], l: g.l, w: g.w, at: g.at })) };
    return duoNowMemo.v;
  }
  // your games with your duo on a champion (with their champion dc, when they have one; you in role, when given), and
  // their part of its score on mineScore's scale (What's new 264: it was twice that, on top of mineScore's, in any role)
  function duoPart(c, duo, dc, role) {
    if (!duo) return null;
    const l = duo.games.filter((g) => g.c === c && (!dc || g.dc === dc) && (!role || g.l === role)), n = l.length, w = l.filter((g) => g.w).length;
    return { n, w, l, s: n ? sqComfort(l) : 0 };
  }
