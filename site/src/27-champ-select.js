  // ---- champ select: everyone's champion, your team's ranks and recent games (names Riot shows only), your
  // champions for your role, the damage mix of your team, and Riot's runes and spells once you lock in
  const myCell = () => (cs && Array.isArray(cs.myTeam) ? cs.myTeam.find((p) => p.cellId === cs.localPlayerCellId) : null);
  const csActions = () => (cs && Array.isArray(cs.actions) ? cs.actions.flat() : []).filter((a) => a && typeof a === 'object');
  // each team's bans so far, yours then theirs: League's own ban lists and the bans finished in the draft, as League can
  // list a ban in only one of them (What's new 222)
  function csBans() {
    const b = (cs && cs.bans) || {}, ours = new Set(((cs && cs.myTeam) || []).map((p) => p.cellId)), done = csActions().filter((x) => x.type === 'ban' && x.completed && x.championId > 0);
    return [[b.myTeamBans, true], [b.theirTeamBans, false]].map(([l, us]) => [...new Set([...(Array.isArray(l) ? l : []), ...done.filter((x) => ours.has(x.actorCellId) === us).map((x) => x.championId)])].filter((c) => c > 0));
  }
  // yours now (pick or ban), else your pick to come, which you can already hover
  const myAction = () => { const mine = csActions().filter((a) => a.actorCellId === cs.localPlayerCellId && !a.completed && (a.type === 'pick' || a.type === 'ban')); return mine.find((a) => a.isInProgress) || mine.find((a) => a.type === 'pick') || null; };
  const myPos = () => { const c = myCell(); return c && c.assignedPosition ? String(c.assignedPosition).toUpperCase() : ''; };
  async function champTick() {
    const next = await lcuGet('/lol-champ-select/v1/session');
    if (!next || !Array.isArray(next.myTeam)) return;
    const done = (s) => (Array.isArray(s.actions) ? s.actions.flat() : []).filter((x) => x && x.completed).length; // the bans and picks made so far
    if (!cs || cs.gameId !== next.gameId || !pickable) {
      if (!cs || cs.gameId !== next.gameId) csReset(); // a new champ select: no hand picks yet
      [pickable, bannable, gfs] = await Promise.all([lcuGet('/lol-champ-select/v1/pickable-champion-ids'), lcuGet('/lol-champ-select/v1/bannable-champion-ids'), lcuGet('/lol-gameflow/v1/session')]);
      loadMine();
    } else if (done(next) !== done(cs)) [pickable, bannable] = await Promise.all([lcuGet('/lol-champ-select/v1/pickable-champion-ids'), lcuGet('/lol-champ-select/v1/bannable-champion-ids')]); // a ban or pick went in: what League lets you pick and ban now, not what it did at the start (What's new 222)
    cs = next;
    csAt = performance.now();
    const locked = csActions().filter((a) => a.type === 'pick' && a.completed && a.championId > 0).map((a) => a.championId);
    if (locked.length) lockOrder = locked; // for the Counter pick tag on the loading screen
    if (myCell() && myCell().selectedSkinId > 0) lastSkin = myCell().selectedSkinId;
    if (Number.isInteger(cs.localPlayerCellId)) checked('select', !!myCell());
    for (const p of cs.myTeam) if (p.puuid && p.nameVisibilityType !== 'HIDDEN') scoutOf(p.puuid);
    await autoHover();
    await autoLock();
    for (const p of cs.myTeam) if (!hidden(p)) avoidSay({ name: p.gameName ? `${p.gameName}#${p.tagLine}` : '', puuid: p.puuid, me: p.cellId === cs.localPlayerCellId }, 'on your team');
    const a = myAction();
    if (a && a.isInProgress && a.id !== turnRung) { turnRung = a.id; if (opts.turnAlarm) { chime('turn'); notify(`Your turn to ${a.type}!`, true); } }
    for (const p of cs.myTeam) for (const t of tradesWith(p.cellId)) {
      if (t.state !== 'RECEIVED' || tradeSeen.has(t.path + t.id)) continue;
      tradeSeen.add(t.path + t.id);
      allyAt = p.cellId; // their card opens on Pregame with Swap and No thanks
      notify(`${hidden(p) ? (p.championId ? 'Your ' + champName(p.championId) : 'A teammate') : p.gameName || 'A teammate'} wants to swap ${t.what} with you. Answer on the Pregame page${remoteConns.size ? ' or your phone' : ''}.`, true);
    }
    const me = myCell();
    if (me && me.championId && !csActions().some((a) => a.actorCellId === cs.localPlayerCellId && a.type === 'pick' && !a.completed)) { setRunes(me.championId, myPos()); setItems(me.championId, myPos()); }
  }
  const hidden = (p) => !p.puuid || p.nameVisibilityType === 'HIDDEN';
  // The avoid list (Pregame settings, lpc-avoid): players you never want to play with again, each { n: Riot ID, u: League's
  // id for them, at: when added }, kept on this computer. Flagged in champ select (names Riot shows), on the loading
  // screen and in a game, with a popup the first time each one shows up in a game.
  let avoid = load('lpc-avoid', []);
  if (!Array.isArray(avoid)) avoid = [];
  const sameId = (a, b) => { const [x, y] = [a, b].map((t) => t.toLowerCase()); return x.includes('#') && y.includes('#') ? x === y : x.split('#')[0] === y.split('#')[0]; }; // the tag too, when both have one
  const avoidOf = (p) => (p.me || p.hidden ? null : avoid.find((e) => (!!p.puuid && e.u === p.puuid) || (!!p.name && sameId(e.n, p.name))) || null);
  function setAvoid(p, on) {
    avoid = avoid.filter((e) => e !== avoidOf(p));
    if (on) { const e = { n: p.name, u: p.puuid || '', at: Date.now() }; avoid.push(e); avoidSaid.add(e); } // no popup for someone you just added
    store.set('lpc-avoid', JSON.stringify(avoid));
    renderAvoid();
    renderGame();
    pushOverlay();
  }
  function avoidBtn(p) { // Avoid, or Avoided: puts a player on the avoid list or takes them off it
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn small avoid' }), who = p.name.split('#')[0];
    const show = () => { const on = !!avoidOf(p); b.textContent = on ? 'Avoided' : 'Avoid'; b.setAttribute('aria-pressed', String(on)); b.title = on ? `Take ${who} off your avoid list` : `Put ${who} on your avoid list`; };
    b.addEventListener('click', () => { setAvoid(p, !avoidOf(p)); show(); });
    show();
    return b;
  }
  const avoidSaid = new Set(); // the entries a popup named this game
  function avoidSay(p, where) {
    const e = avoidOf(p), picking = lcu === 'ChampSelect';
    if (!e || avoidSaid.has(e)) return;
    avoidSaid.add(e);
    if (picking) chime('turn');
    notify(`${e.n.split('#')[0]} is on your avoid list, ${where}.${picking && cs && !cs.isCustomGame ? ' Dodge is on Pregame.' : ''}`, true);
  }
  function renderAvoid() {
    $('avoidList').replaceChildren(...avoid.map((e) => {
      const li = document.createElement('li');
      li.innerHTML = '<span><b></b><span class="sub"></span></span><button class="btn small" type="button">Take off</button>';
      li.querySelector('b').textContent = e.n;
      li.querySelector('.sub').textContent = `Added ${whenText(e.at)}`;
      li.querySelector('button').setAttribute('aria-label', `Take ${e.n} off your avoid list`);
      li.querySelector('button').addEventListener('click', () => { avoid = avoid.filter((x) => x !== e); store.set('lpc-avoid', JSON.stringify(avoid)); renderAvoid(); renderGame(); pushOverlay(); });
      return li;
    }));
    if (!avoid.length) $('avoidNote').textContent ||= 'Nobody yet.';
  }
  $('avoidForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = $('avoidId').value.trim();
    if (!riotId(v)) return void ($('avoidNote').textContent = 'Type a Riot ID with its tag, like Name#EUW.');
    const f = lcuOn() && lcu ? await findPlayer(v) : null; // with League open, League's id for them too
    if (lcuOn() && lcu && !f) return void ($('avoidNote').textContent = `League found nobody called ${v} in your region.`);
    $('avoidId').value = '';
    $('avoidNote').textContent = '';
    setAvoid({ name: f ? f.name : v, puuid: f ? f.puuid : '' }, true);
  });
  let turnRung = -1; // the pick or ban the turn alarm last rang for
  // Trades: the champion, position and pick order swaps League offers with each teammate, and what's asked of you
  const TRADES = [['trades', 'champion-swaps', 'champions'], ['positionSwaps', 'position-swaps', 'positions'], ['pickOrderSwaps', 'pick-order-swaps', 'pick order']];
  const tradeSeen = new Set();
  const tradesWith = (cellId) => (!cs ? [] : TRADES.flatMap(([k, path, what]) => (Array.isArray(cs[k]) ? cs[k] : [])
    .filter((t) => t && t.cellId === cellId && Number.isInteger(t.id) && ['AVAILABLE', 'RECEIVED', 'SENT'].includes(t.state)).map((t) => ({ id: t.id, path, what, state: t.state }))));
  async function trade(path, id, act) {
    if (!TRADES.some(([, p]) => p === path) || !['request', 'accept', 'decline', 'cancel'].includes(act) || !Number.isInteger(id)) return;
    if (!okStatus(await lcuAsk('POST', `/lol-champ-select/v1/session/${path}/${id}/${act}`))) notify('League didn’t take that trade. It may have run out.', true);
    await champTick();
    renderGame();
  }
  function tradeButtons(cellId) {
    const box = document.createElement('div');
    box.className = 'trades';
    for (const t of tradesWith(cellId)) {
      const acts = t.state === 'AVAILABLE' ? [['request', `Ask to swap ${t.what}`]] : t.state === 'RECEIVED' ? [['accept', `Swap ${t.what}`], ['decline', 'No thanks']] : [['cancel', `Cancel the ${t.what} swap`]];
      for (const [act, label] of acts) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn small' + (act === 'accept' ? ' primary' : '');
        b.textContent = label;
        b.addEventListener('click', () => trade(t.path, t.id, act));
        box.append(b);
      }
    }
    return box;
  }
  // What's new 192: champ select's notes as a toast (and on the phone), not at the top of the page, out of sight from
  // Lock in at the foot; League's own reason when it turns a hover or a lock in down
  const csSay = (text) => { notify(text, true); remoteSay(text, 'lock'); };
  const whyNot = (r) => (r.data && typeof r.data.message === 'string' && r.data.message ? `: ${r.data.message}` : r.status ? '' : ': League didn’t answer');
  async function hover(champ) {
    const a = cs && myAction();
    if (!a || !champOf(champ)) return cs && csSay('Nothing to pick or ban for you right now.');
    const r = await lcuAsk('PATCH', `/lol-champ-select/v1/session/actions/${a.id}`, { championId: champ });
    if (!okStatus(r)) csSay(`League didn’t take ${champName(champ)}${whyNot(r)}.`);
    await champTick();
    renderGame();
  }
  // locks a in with champion c in one call (its champion and done together); if League turns that down, the older
  // way: hover c, then lock in what's hovered
  async function lockCall(a, c) {
    const at = `/lol-champ-select/v1/session/actions/${a.id}`, r = await lcuAsk('PATCH', at, { championId: c, completed: true });
    if (okStatus(r)) return r;
    if (a.championId !== c) await lcuAsk('PATCH', at, { championId: c });
    return lcuAsk('POST', `${at}/complete`);
  }
  async function lockIn(champ) {
    const a = cs && myAction(), c = champ || (a && a.championId);
    if (!a || !a.isInProgress) return csSay('It isn’t your turn yet.');
    if (!champOf(c)) return csSay(`Hover a champion to ${a.type} first.`);
    const r = await lockCall(a, c);
    if (okStatus(r)) $('anyChamp').value = '';
    else csSay(`League didn’t ${a.type === 'ban' ? 'ban' : 'lock in'} ${champName(c)}${whyNot(r)}.`);
    await champTick();
    renderGame();
  }
  // Dodge (app 1.14): leaves champ select without closing League, the way League's own client does. League counts it
  // as a dodge, with its LP loss and wait before the next queue, so it takes a second click within 4 s (the phone
  // remote asks twice too).
  let dodgeAt = -Infinity;
  const dodgeArmed = () => performance.now() - dodgeAt < 4000;
  $('dodgeBtn').addEventListener('click', () => {
    if (!dodgeArmed()) { dodgeAt = performance.now(); renderGame(); setTimeout(renderGame, 4100); return; }
    dodgeAt = -Infinity;
    dodge();
  });
  async function dodge() {
    const r = await lcuAsk('POST', '/lol-lobby-team-builder/champ-select/v1/session/quit');
    const why = r.status ? 'League didn’t let you leave champ select.' : 'Dodge comes with the app update: restart Premade to get it.';
    if (!okStatus(r)) { notify(why, true); remoteSay(why); }
    leagueTick();
  }
  // your champions for your role: from your last 100 games and your mastery, the ones you may pick now that Riot
  // recommends for that position
  let myHist = null, myHistAt = -Infinity, myMastery = [], champPos = null, myBg = 0; // myBg: the background skin you set in League (app 1.50)
  // up to n games of someone's match history, newest first; League's client gives 20 at a time
  async function historyOf(who, n) {
    const all = new Map();
    for (let b = 0; b < n;) {
      const h = await lcuGet(`/lol-match-history/v1/products/lol/${who}/matches?begIndex=${b}&endIndex=${b + 19}`), list = (h && h.games && Array.isArray(h.games.games) && h.games.games) || [];
      if (!h) return b ? { games: { games: [...all.values()] } } : null;
      const was = all.size;
      for (const g of list) all.set(g.gameId, g);
      if (all.size === was || list.length < 19) break;
      b += list.length;
    }
    return { games: { games: [...all.values()] } };
  }
  async function loadMine(force) {
    if (!force && performance.now() - myHistAt < 120000) return;
    myHistAt = performance.now();
    const [h, m, cp, who, sp] = await Promise.all([historyOf('current-summoner', 100),
      lcuGet('/lol-champion-mastery/v1/local-player/champion-mastery'), champPos ? null : lcuGet('/lol-perks/v1/recommended-champion-positions'), lcuGet('/lol-summoner/v1/current-summoner'),
      lcuGet('/lol-summoner/v1/current-summoner/summoner-profile')]); // an app before 1.50 refuses that one, and Profile keeps the background it knew
    if (who && who.puuid && me0 && who.puuid !== me0.puuid) { myHist = null; myMastery = []; rankNow = null; rankAt = -Infinity; proAcct = ''; myBg = 0; } // League has another account now
    if (sp && Number.isInteger(sp.backgroundSkinId) && sp.backgroundSkinId > 0) myBg = sp.backgroundSkinId;
    if (h) myHist = gamesOf(h);
    const plat = h && String((h.games.games.find((g) => g.platformId) || {}).platformId || '').toLowerCase();
    if (PLATS[plat]) myPlat = plat;
    if (h && h.games.games.some((g) => (g.gameDuration | 0) >= 300)) checked('history', myHist.length > 0);
    if (Array.isArray(m)) myMastery = m;
    if (cp && typeof cp === 'object') champPos = cp;
    if (who && who.puuid) { me0 = who; lpAdopt(myAcct()); }
    if (h) myHist = histTop(myHist); // your last 100 again: League gives only 20, the stored games fill the rest (What's new 261)
    if (h) historyChanged();
    patchPop();
    renderGame();
    if (!statsView.hidden) renderStats();
    if (!profView.hidden) renderProfile();
  }
  // Best picks for you, like a draft helper: the champions you may pick for your role, each scored on its high elo
  // record there (our server's count, from last patch's win rate on: strong), its high elo record against their
  // champion in your lane, your own games and mastery on it (one new to you counts against it), and what your team
  // lacks so far: magic or physical damage, a tank. Only champions with one of those going for them; the best 8, with why.
  function suggestions() {
    if (!cs) return [];
    const pos = myPos(), can = new Set(Array.isArray(pickable) ? pickable : []), taken = new Set([...cs.myTeam, ...(cs.theirTeam || [])].map((p) => p.championId).filter(Boolean));
    for (const c of csBans().flat()) taken.add(c);
    const st = new Map();
    for (const g of myHist || []) { const s = st.get(g.champ) || { n: 0, w: 0, here: 0 }; s.n++; s.w += g.win; s.here += !!pos && g.lane === pos; st.set(g.champ, s); }
    const foe = laneFoe(pos), fv = foe ? topNow(foe, pos, renderGame) : null; // their pick's high elo games in your lane, with who it met
    const vs = new Map(((fv && fv.vs) || []).map((v) => [v.c, v])), roles = (pos && (tiers() || { by: {} }).by[pos]) || new Map(), need = teamNeeds();
    const out = [];
    for (const id of new Set([...st.keys(), ...myMastery.map((m) => m.championId), ...roles.keys(), ...vs.keys()])) {
      const c = champOf(id), s = st.get(id), m = myMastery.find((x) => x.championId === id), [n, w] = roles.get(id) || [0, 0], v = vs.get(id);
      if (!c || taken.has(id) || (can.size && !can.has(id))) continue;
      if (pos && !(s && s.here >= 2) && n < 5 && champPos && champPos[id] && !(champPos[id].recommendedPositions || []).includes(pos)) continue; // not one for this role
      const why = [];
      let score = 0;
      if (n >= 10) { score += 100 * (advBase(id, pos) - 0.5); why.push(`High elo: ${pct(w / n)} of ${n} games`); }
      if (v && v.n >= 3) { score += 100 * (adj(v.n - v.w, v.n, K_LANE) - 0.5); why.push(`Beat ${champName(foe)} in ${v.n - v.w} of ${v.n}`); }
      if (s) { score += Math.min(6, 1 + s.n / 2) + (s.n >= 5 ? 10 * (s.w / s.n - 0.5) : 0); why.push(`You: ${s.n} game${s.n === 1 ? '' : 's'}, ${pct(s.w / s.n)} won`); }
      else if (m && m.championLevel >= 4) { score += m.championPoints >= 20000 ? 2 : 1; why.push(`Mastery ${m.championLevel}`); }
      else score -= 5; // new to you
      if (!why.length) continue;
      out.push({ id, score: score + needFor(c, need, why), why });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 8);
  }
  // what your team lacks once three others have champions: magic or physical damage, a tank; and what a champion adds
  const isMagic = (c) => !!c.info && c.info.magic > c.info.attack, isTank = (c) => (c.tags || []).includes('Tank');
  function teamNeeds() {
    const mates = cs.myTeam.filter((p) => p.cellId !== cs.localPlayerCellId).map((p) => champOf(p.championId || p.championPickIntent)).filter(Boolean), ap = mates.filter(isMagic).length;
    return { ap: mates.length >= 3 && !ap, ad: mates.length >= 3 && ap === mates.length, tank: mates.length >= 3 && !mates.some(isTank) };
  }
  function needFor(c, need, why) {
    let score = 0;
    if (need.ap && isMagic(c)) { score += 2; why.push('Adds magic damage'); }
    if (need.ad && !isMagic(c)) { score += 2; why.push('Adds physical damage'); }
    if (need.tank && isTank(c)) { score += 1.5; why.push('Adds a tank'); }
    return score;
  }
  // ARAM (any mode with a bench): your champion and the bench, best for you first: your record on each in ARAM (your
  // recent games), else in any mode, your mastery, and what your team lacks. A click takes one from the bench.
  const ARAMS = [450, 2400];
  function benchIdeas() {
    const me = myCell(), mine = (me && me.championId) || 0, need = teamNeeds(), st = new Map();
    for (const g of myHist || []) { const s = st.get(g.champ) || { n: 0, w: 0, an: 0, aw: 0 }; s.n++; s.w += g.win; if (ARAMS.includes(g.queue)) { s.an++; s.aw += g.win; } st.set(g.champ, s); }
    return [...new Set([mine, ...(cs.benchChampions || []).map((b) => b && b.championId)])].filter((id) => id > 0 && champOf(id)).map((id) => {
      const s = st.get(id), m = myMastery.find((x) => x.championId === id), why = [];
      let score = 0;
      if (s && s.an) { score += Math.min(6, 1 + s.an / 2) + (s.an >= 3 ? 10 * (s.aw / s.an - 0.5) : 0); why.push(`ARAM: ${s.an} game${s.an === 1 ? '' : 's'}, ${pct(s.aw / s.an)} won`); }
      else if (s) { score += Math.min(4, s.n / 2) + (s.n >= 5 ? 5 * (s.w / s.n - 0.5) : 0); why.push(`You: ${s.n} game${s.n === 1 ? '' : 's'}, ${pct(s.w / s.n)} won`); }
      if (m && m.championLevel >= 4) { score += m.championPoints >= 20000 ? 2 : 1; why.push(`Mastery ${m.championLevel}`); }
      score += needFor(champOf(id), need, why);
      return { id, score, why, mine: id === mine };
    }).sort((a, b) => b.score - a.score || b.mine - a.mine);
  }
  async function benchTake(id) {
    if (!okStatus(await lcuAsk('POST', `/lol-champ-select/v1/session/bench/swap/${id}`))) notify(`League didn’t let you take ${champName(id)} yet: try again in a moment.`, true);
    await champTick();
    renderGame();
  }
  // their champion in your lane: the one League says plays your position, else their pick played there most in high elo
  // (or, without those counts, the one League recommends there), when that's at least half its games. them: their
  // champions with their positions, from champ select unless given
  function laneFoe(pos, them = (cs && Array.isArray(cs.theirTeam) ? cs.theirTeam : []).filter((p) => p).map((p) => ({ c: p.championId, pos: p.assignedPosition }))) {
    them = them.filter((p) => p.c > 0);
    if (!pos || !them.length) return 0;
    const said = them.find((p) => String(p.pos || '').toUpperCase() === pos);
    if (said) return said.c;
    const share = (c) => {
      const all = Object.keys(POS).reduce((n, r) => n + recIn(c, r)[0], 0), rp = champPos && champPos[c] ? champPos[c].recommendedPositions || [] : [];
      return all >= 5 ? recIn(c, pos)[0] / all : rp.includes(pos) ? 1 / rp.length : 0;
    };
    const [c, sh] = them.map((p) => [p.c, share(p.c)]).sort((a, b) => b[1] - a[1])[0];
    return sh >= 0.5 ? c : 0;
  }
  // physical against magic damage on your team so far (and on theirs), from Data Dragon's ratings of each champion
  function teamMix() {
    const champs = (cs ? cs.myTeam : []).map((p) => champOf(p.championId || p.championPickIntent)).filter(Boolean), magic = (c) => !!c.info && c.info.magic > c.info.attack;
    const ap = champs.filter(magic).length, ad = champs.length - ap, tank = champs.some((c) => (c.tags || []).includes('Tank'));
    const theirs = (cs ? cs.theirTeam || [] : []).map((p) => champOf(p.championId)).filter(Boolean), tap = theirs.filter(magic).length;
    const note = champs.length < 3 ? '' : !ap ? ' All physical so far: a magic damage pick makes you harder to build armor against.' : !ad ? ' All magic so far: a physical damage pick makes you harder to build magic resist against.' : '';
    return { ad, ap, text: `${champs.length ? `Your team so far: ${ad} physical, ${ap} magic damage.${note}${champs.length >= 4 && !tank ? ' No tank yet.' : ''}` : ''}${theirs.length ? ` Theirs: ${theirs.length - tap} physical, ${tap} magic.` : ''}`.trim() };
  }
