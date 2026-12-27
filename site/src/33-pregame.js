  // ---- the Pregame section (the queue, the ready check, champ select, the tier list, Clash and the phone remote) and
  // the Game section (the game itself)
  const gameViewEl = main.querySelector('.view[data-view="game"]'), preViewEl = main.querySelector('.view[data-view="pregame"]');
  function renderGame() {
    pushRemote();
    if ((gameViewEl.hidden && preViewEl.hidden) || document.hidden) return;
    const ph = lcu || '', inGame = playing(PHASES[ph]) || !!league;
    renderQueue(ph);
    renderChat();
    const old = !client ? '' : !lcuOn() ? 'Restart the app to finish its update: version 1.6 adds all of this.' : lcu === null ? 'Looking for League…' : '';
    $('winFix').hidden = !winFixable();
    $('uxFix').hidden = !uxOk() && !uxStep;
    $('uxFixBtn').textContent = ['League’s window stuck? Fix it', 'Restarting League’s window…', 'Done'][uxStep];
    $('uxFixBtn').disabled = uxStep === 1;
    $('uxFixNote').textContent = ['Only League’s window restarts. Your party and your place in the queue stay.', 'League’s window closes and opens again by itself, in about 10 seconds. You stay in the queue.', 'League’s window is back. Your party and your place in the queue stayed.'][uxStep];
    $('preNote').textContent = old || (inGame ? 'In game: your build, your lane and both teams are on the Game page.' : ''); // What's new 202: the draft board and tier list are the idle page
    $('rcBox').hidden = !(ph === 'ReadyCheck' && rc && rc.state === 'InProgress');
    if (!$('rcBox').hidden) $('rcState').textContent = rc.playerResponse === 'Accepted' ? 'You accepted. Waiting for the others…' : rc.playerResponse === 'Declined' ? 'You declined.' : `${Math.max(0, 12 - Math.round(rc.timer || 0))} s left`;
    $('csBox').hidden = !(ph === 'ChampSelect' && cs);
    $('preNote').hidden = !$('csBox').hidden || !$('preNote').textContent; // champ select's own box says it all
    if (!$('csBox').hidden) renderChamps();
    const live = ph !== 'ChampSelect' && (!!league || playing(PHASES[ph])) && (livePlayers.length || (league && league.players && league.players.length));
    $('liveBox').hidden = !live;
    renderPost(live);
    renderCombo();
    renderJg();
    if (live) { // What's new 227 and 239: Mayhem's part, your build, your lane with your notes, the win chance and both teams
      if (mayhem() && meIn()) renderMay();
      const rows = liveList();
      renderNotes($('liveNotes'), myChampNow(), rows.filter((p) => !p.ally).map((p) => p.champ).filter(Boolean));
      const mi = meIn(), br = boardRows(), bi = boardItems(br);
      renderItems(myChampNow(), mi ? posIn(mi) : (livePlayers.find((p) => me0 && p.puuid === me0.puuid) || {}).pos || '', bi.build);
      renderLane(rows);
      renderWin();
      renderBoth(br, bi);
      if (!$('mayBox').hidden && mayBuild()) $('liveItems').hidden = $('liveBuild').hidden = true; // Mayhem's builds are in its own part
    }
    renderClash(ph);
    renderTier();
  }
  // Who is picking (What's new 189): one end time from League's own stamp (internalNowInEpochMs, when it worked out the
  // time left), not from when the session reached Premade; 0 when there's none. The phone counts down to it too.
  function csEnds() {
    const t = (cs && cs.timer) || {};
    return t.isInfinite || !(t.adjustedTimeLeftInPhase > 0) ? 0 : Math.round((t.internalNowInEpochMs > 0 ? t.internalNowInEpochMs : Date.now() - (performance.now() - csAt)) + t.adjustedTimeLeftInPhase);
  }
  // ponytail: rounded up like a countdown, a guess at League's own; if Premade shows one second more than League, round instead
  const csLeft = () => { const e = csEnds(); return e ? Math.max(0, Math.ceil((e - Date.now()) / 1000)) : -1; };
  const mss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  // the status line: the time only when no card shows it (planning, the final seconds)
  function csTurnText() {
    const a = myAction(), me = myCell(), st = csStage(), now = csActions().filter((x) => x.isInProgress), s = csLeft();
    if (a && a.isInProgress) {
      const with_ = a.type !== 'pick' ? [] : now.filter((x) => x.type === 'pick' && x.actorCellId !== cs.localPlayerCellId).map((x) => cs.myTeam.find((p) => p.cellId === x.actorCellId)).filter(Boolean)
        .map((p) => (!hidden(p) && p.gameName) || `your ${(POS[String(p.assignedPosition || '').toUpperCase()] || 'teammate').toLowerCase()}`);
      return `Your turn to ${a.type}${a.championId ? ` (hovering ${champName(a.championId)})` : ''}${with_.length ? `, with ${with_.join(' and ')}` : ''}.`;
    }
    const rest = !a ? (me && me.championId ? `You’re playing ${champName(me.championId)}.` : 'Waiting for the others.') : `Your pick comes later${a.championId ? `; hovering ${champName(a.championId)}` : ''}.`;
    return `${st ? `${st}${!now.length && s >= 0 ? `: ${mss(s)} left` : ''}. ` : ''}${rest}`;
  }
  // 4 times a second while champ select shows: the time on the picking cards, their bars and the status line, nothing else
  function csClock() {
    if (!cs || $('csBox').hidden) return;
    const s = csLeft(), tot = cs.timer && cs.timer.totalTimeInPhase, f = s >= 0 && tot > 0 ? clamp((csEnds() - Date.now()) / tot) : -1, txt = s >= 0 ? mss(s) : '';
    for (const b of $('csBox').querySelectorAll('.cst')) if (b.textContent !== txt) b.textContent = txt;
    for (const i of $('csBox').querySelectorAll('.tbar')) { i.hidden = f < 0; if (f >= 0) i.style.transform = `scaleX(${f.toFixed(3)})`; }
    const t = csTurnText();
    if ($('csTurn').textContent !== t) $('csTurn').textContent = t;
  }
  setInterval(() => { if (!document.hidden) csClock(); }, 250);
  const turnSeen = new Set(); // the turns whose pill faded in already (team cards are made again every second)
  function turnPill(x, mine) { // a card's pill and bar while its player picks or bans: x is League's action
    const fresh = !turnSeen.has(x.id), p = elm('span', `turnpill${fresh ? ' new' : ''}`, mine ? 'Your turn' : x.type === 'ban' ? 'Banning' : 'Picking', ' ', elm('b', 'cst'));
    turnSeen.add(x.id);
    return [p, elm('span', 'tbar')];
  }
  function renderChamps() {
    const a = myAction(), me = myCell(), turns = new Map(csActions().filter((x) => x.isInProgress).map((x) => [x.actorCellId, x])), banning = csStage() === 'Ban phase';
    const banOf = new Map(banning ? csActions().filter((x) => x.type === 'ban' && x.completed && x.championId > 0).map((x) => [x.actorCellId, x.championId]) : []); // a finished ban, in grey on its card
    const used = usedUp(), fsC = champOf((a && a.championId) || (me && (me.championId || me.championPickIntent))); // a Fearless series: what nobody picks
    $('fsLine').hidden = !fs.on;
    $('fsLine').textContent = !fs.on ? '' : `Fearless series, game ${fsGames().length + 1}: ${used.length ? `nobody picks ${used.map(champName).join(', ')}.` : 'no champions used up yet.'}${fsC && used.includes(fsC.id) ? ` ${fsC.name} was played earlier in the series: pick another.` : ''}`;
    renderAdv();
    renderVerdict();
    const sqPlan = sqCsPlan();
    renderSqCs(sqPlan);
    renderCsPlan();
    const bench = cs.benchEnabled ? benchIdeas() : [];
    $('benchHead').hidden = $('bench').hidden = !bench.length;
    $('bench').replaceChildren(...bench.map((x) => {
      const b = champBtn(x.id, [x.mine ? 'Yours now' : '', ...x.why].filter(Boolean).join(' · '), null, () => x.mine || benchTake(x.id));
      b.setAttribute('aria-pressed', String(x.mine));
      b.title = x.mine ? 'Your champion' : 'Click to take it from the bench';
      return b;
    }));
    $('rerollBtn').hidden = !(cs.benchEnabled && cs.allowRerolling && cs.rerollsRemaining > 0);
    $('dodgeBtn').hidden = !!cs.isCustomGame; // a custom game has no dodge
    $('dodgeBtn').textContent = dodgeArmed() ? 'Click again to dodge' : 'Dodge';
    $('dodgeBtn').classList.toggle('bad', dodgeArmed());
    $('rerollBtn').textContent = `Reroll (${cs.rerollsRemaining} left)`;
    const team = cs.myTeam.map((p) => ({ puuid: hidden(p) ? '' : p.puuid, hidden: hidden(p) && p.cellId !== cs.localPlayerCellId, name: p.gameName ? `${p.gameName}#${p.tagLine}` : '', champ: p.championId, hover: p.championPickIntent,
      pos: String(p.assignedPosition || '').toUpperCase(), ally: true, me: p.cellId === cs.localPlayerCellId, team: 'ORDER', cell: p.cellId, skin: p.selectedSkinId | 0 }));
    premade = findPremades(team);
    const duoCell = mapNow() === 11 ? (duoNow() || { cell: -1 }).cell : -1; // your duo's card gets the Your duo tag
    // each teammate a card as in the mockup (What's new 172): champion and role, one line (rank and last 20, or your
    // skin), spells and your keystone, one tag; a click opens everything else under it (their Game page row, swaps)
    const kp = ((csx.pages.find((x) => x.cur) || {}).p || [])[2], ks = runeTrees.flatMap((t) => (t.slots[0] && t.slots[0].runes) || []).find((r) => r.id === kp);
    $('csRows').replaceChildren(...team.map((p) => {
      const k = p.champ || p.hover, c = champOf(k), s = !p.hidden && p.puuid ? scoutData.get(p.puuid) : null, g = s && s.games, seat = cs.myTeam.find((x) => x.cellId === p.cell) || {};
      const rk = s && [s.ranked.RANKED_SOLO_5x5, s.ranked.RANKED_FLEX_SR].find((q) => q && TIERS.includes(q.tier)), w = g ? g.filter((x) => x.win).length : 0;
      const sk = p.me && csx.skins.find((x) => x.id === p.skin || x.ch.some(([id]) => id === p.skin)), chroma = sk && (sk.ch.find(([id]) => id === p.skin) || [])[1];
      const line = sk ? sk.name + (chroma ? ` · ${chroma}` : '') : p.hidden ? 'Name hidden by Riot' : !s ? (p.puuid && opts.scout ? 'Looking up…' : '')
        : [rk ? rkName(rk) : 'Unranked', g && g.length ? `${w}W ${g.length - w}L` : ''].filter(Boolean).join(' · ');
      const chip = p.me ? ['me', 'You'] : duoCell === p.cell ? ['duo', 'Your duo'] : keyTags([...(avoidOf(p) ? [['bad', 'On your avoid list']] : []), ...(g ? tagsOf(s, k, p) : [])], 1)[0];
      const pic = (src, name, cls) => Object.assign(new Image(), { src, alt: name || '', title: name || '', className: cls });
      const bar = document.createElement('span'), who = document.createElement('span'), open = allyAt === p.cell, li = document.createElement('li');
      bar.className = 'csbar2';
      who.className = 'cswho';
      who.append(Object.assign(document.createElement('b'), { textContent: c ? c.name : 'Still choosing' }), Object.assign(document.createElement('small'), { textContent: [POS[p.pos] || '', !p.champ && p.hover ? 'hovering' : ''].filter(Boolean).join(' · ') }),
        Object.assign(document.createElement('span'), { className: 'csline', textContent: line }));
      bar.append(who, ...(p.me && ks ? [pic(`${DD}/cdn/img/${ks.icon}`, ks.name, 'cskey')] : []), ...[seat.spell1Id, seat.spell2Id].filter((x) => spellPic(x)).map((x) => pic(spellPic(x), SPELLS[x], 'csspell')));
      const tn = turns.get(p.cell), bn = !tn && banOf.get(p.cell), turn = tn ? turnPill(tn, p.me) : bn ? [Object.assign(champFace(bn, 'csbanned'), { title: `Banned ${champName(bn)}` })] : [];
      const art = artFor(p.cell, splashOf(k, p.champ ? p.skin : 0)), face_ = mkBtn('csface', [...(art ? [art] : []), ...(chip ? [Object.assign(tag(chip[0], chip[1]), { className: 'tag cschip' })] : []), ...turn, ...sqPlanPill(sqPlan, p.cell), bar], () => { allyAt = open ? -1 : p.cell; renderGame(); });
      face_.setAttribute('aria-expanded', String(open));
      face_.title = p.name; // their Riot ID on a hover, when Riot shows it
      li.className = 'cscard';
      li.toggleAttribute('data-me', !!p.me);
      li.toggleAttribute('data-turn', !!tn);
      li.dataset.pal = `c${p.cell}`; // the box with your best picks with their champion
      li.append(face_);
      if (open) { // everything else: their Riot ID, both ranks, last 20, every tag, Avoid, and the swaps League offers
        const t = document.createElement('table'), tr = scoutRow(p), td = document.createElement('td');
        t.className = 'ready scout csmore';
        if (!p.me) td.append(tradeButtons(p.cell));
        tr.append(td);
        t.createTBody().append(tr);
        li.append(t);
      }
      return li;
    }));
    const theirs = (cs.theirTeam || []).map((p) => p.championId).filter(Boolean), bans = csBans().flat(), foe = laneFoe(myPos());
    const them = (cs.theirTeam || []).map((p) => [p.championId | 0, p.championId && p.championId === foe, p.cellId]), at = foeAt === null ? them.findIndex(([, lane]) => lane) : foeAt;
    const roleOf = new Map(); // their roles as League gives them, else as the high elo games guess (laneFoe)
    for (const r of Object.keys(POS)) { const c = laneFoe(r); if (c && !roleOf.has(c)) roleOf.set(c, r); }
    const themKey = JSON.stringify([ddVersion, them, at, [...roleOf], them.map(([, , cell]) => [(turns.get(cell) || {}).id, banOf.get(cell)])]); // and who is picking or banning now
    if ($('csThem').dataset.key !== themKey) {
      $('csThem').dataset.key = themKey;
      $('csThem').replaceChildren(...them.map(([c, lane, cell], i) => { // each a card that opens their abilities (csSheet)
        const li = document.createElement('li'), bar = document.createElement('span'), b = mkBtn('csfoe', [], () => { foeAt = at === i ? -1 : i; renderGame(); }, at === i && !!c), art = artFor(`foe${i}`, splashOf(c, 0));
        b.disabled = !c;
        bar.className = 'csbar2';
        bar.append(Object.assign(document.createElement('b'), { textContent: c ? champName(c) : 'Still choosing' }), Object.assign(document.createElement('small'), { textContent: POS[roleOf.get(c)] || '' }),
          Object.assign(document.createElement('span'), { className: 'cshint', textContent: at === i && c ? 'Shown below' : lane ? 'Your lane' : '' }));
        const tn = turns.get(cell), bn = !tn && banOf.get(cell);
        b.toggleAttribute('data-turn', !!tn);
        b.append(...(art ? [art] : []), ...(tn ? turnPill(tn, false) : bn ? [Object.assign(champFace(bn, 'csbanned'), { title: `Banned ${champName(bn)}` })] : []), bar);
        li.append(b);
        return li;
      }));
    }
    $('csBansHead').hidden = $('csBans').hidden = !bans.length;
    const bk = JSON.stringify([ddVersion, bans]);
    if ($('csBans').dataset.key !== bk) {
      $('csBans').dataset.key = bk;
      $('csBans').replaceChildren(...bans.map((c) => { const d = document.createElement('span'); d.append(Object.assign(new Image(), { src: champImg(c), alt: '' }), champName(c)); return d; }));
    }
    csSheet(them, at);
    csClock(); // the time on the new cards
    renderPals();
    const ban = a && a.type === 'ban', ideas = ban ? banIdeas() : [];
    $('picksHead').hidden = $('picks').hidden = !a || ban || !$('dPool').hidden; // off Summoner's Rift (Arena): the draft helper's top 3 does this on the Rift
    $('bansHead').hidden = $('bans').hidden = !ideas.length;
    $('bans').replaceChildren(...ideas.map((x) => champBtn(x.c, x.why, a)));
    $('champForm').hidden = !a; // nothing left to pick or ban
    $('pickLock').textContent = ban ? 'Ban' : 'Lock in';
    $('hoverBtn').textContent = ban ? 'Hover ban' : 'Hover';
    if (!ban && !$('picks').hidden) $('picks').replaceChildren(...suggestions().map(({ id, why }) => champBtn(id, why.join(' · '), a)));
    if (!$('picks').hidden && !$('picks').children.length) $('picks').textContent = myHist ? 'Nothing to go by for this role yet: search for a champion below.' : 'Loading your recent games…';
    const mix = teamMix();
    $('mixAd').style.flexGrow = mix.ad;
    $('mixAp').style.flexGrow = mix.ap;
    $('mixBox').hidden = !mix.text;
    $('mixNote').textContent = mix.text;
    const locked = me && me.championId && !csActions().some((x) => x.actorCellId === cs.localPlayerCellId && x.type === 'pick' && !x.completed);
    $('buildNote').textContent = opts.itemSet ? buildNote : '';
    const mineC = (me && (me.championId || me.championPickIntent)) || (a && a.type === 'pick' && a.championId) || 0;
    const top = mineC ? topMineNow(mineC, myPos(), renderGame) : null, tk = topOk(top) ? skillsFrom(top.skills) : null, vs = topOk(top) ? theirs.map((c) => top.vs.find((v) => v.c === c && v.n >= 5)).filter(Boolean) : [];
    $('skillNote').textContent = [skillText(mineC), tk ? `In ${eloIn(top.elo)}: start ${tk.first}, then max ${tk.max}.` : ''].filter(Boolean).join(' ');
    $('topNote').textContent = topOk(top) ? `In ${eloIn(top.elo)}, ${champName(mineC)}${POS[top.role] ? ' ' + POS[top.role].toLowerCase() : ''} won ${pct(top.w / top.n)} of ${top.n} games${vs.length ? `. Against their picks: ${vs.map(vsText).join('; ')}` : ''}.` : '';
    const duo = DUO[myPos()] ? laneFoe(DUO[myPos()]) : 0; // and their other bot laner, for an ADC or a support
    renderTips($('csTips'), mineC && (foe || duo) && POS[myPos()] ? tipsFor(mineC, foe, myPos(), duo) : null);
    renderNotes($('csNotes'), mineC, theirs);
    renderBuild($('csBuild'), mineC, myPos());
    csExtras(); // your pages and skins, every 3 s while this page shows champ select
    csTabsShow(!!locked && !cs.benchEnabled); // ARAM's bench is your pick: Picks stays first
    csRunes(me && me.championId);
    if (me) { csSpells(me); csSkins(me); }
  }
  // a champion button: click to hover it, and on your turn click it again to lock it in (or ban it); or click does what's given
  function champBtn(id, sub, a, click) {
    const b = document.createElement('button'), c = champOf(id);
    b.type = 'button';
    b.className = 'champ';
    b.setAttribute('aria-pressed', String(!!a && a.championId === id));
    b.innerHTML = '<img alt=""><b></b><span class="sub"></span>';
    b.querySelector('img').src = champImg(id);
    b.querySelector('b').textContent = c.name;
    b.querySelector('.sub').textContent = sub;
    b.addEventListener('click', click || (() => (a && a.isInProgress && a.championId === id ? lockIn(id) : hover(id))));
    b.title = 'Click to hover, click again on your turn to lock in';
    return b;
  }

  // ---- the queue: Find match and Stop here and on the phone remote, in a lobby you lead (a custom game's Start
  // the game), from League's lobby and its search, looked at every second then
  let lobby = null, search = null, party = []; // party: the puuids in your last lobby
  const lead = () => !!(lobby && lobby.localMember && lobby.localMember.isLeader);
  const custom = () => !!(lobby && lobby.gameConfig && lobby.gameConfig.isCustom);
  async function startQueue() {
    const r = custom() ? await lcuAsk('POST', '/lol-lobby/v1/lobby/custom/start-champ-select') : await lcuAsk('POST', '/lol-lobby/v2/lobby/matchmaking/search');
    if (!okStatus(r)) notify('League didn’t start: someone in your lobby may not be ready, or you may have a queue lockout.', true);
  }
  async function stopQueue() { if (!okStatus(await lcuAsk('DELETE', '/lol-lobby/v2/lobby/matchmaking/search'))) notify('Couldn’t stop the queue.', true); }
  // Practice Tool in one click: makes a Practice Tool game on Summoner's Rift and starts it (you pick a champion there)
  async function practice() {
    $('practiceBtn').disabled = true;
    const r = await lcuAsk('POST', '/lol-lobby/v2/lobby', { isCustom: true, customGameLobby: { lobbyName: 'Premade practice', lobbyPassword: '',
      configuration: { gameMode: 'PRACTICETOOL', gameMutator: '', gameServerRegion: '', mapId: 11, mutators: { id: 1 }, spectatorPolicy: 'AllAllowed', teamSize: 5 } } });
    let ok = okStatus(r);
    for (let i = 0; ok && i < 3; i++) { // the new lobby can take a moment before it starts
      if (okStatus(await lcuAsk('POST', '/lol-lobby/v1/lobby/custom/start-champ-select'))) break;
      if (i === 2) ok = false; else await new Promise((res) => setTimeout(res, 1000));
    }
    $('practiceBtn').disabled = false;
    if (!ok) notify(okStatus(r) ? 'The Practice Tool lobby is ready: press Start the game.' : 'League didn’t make a Practice Tool game. You may have a queue lockout, or League may be busy.', true);
  }
  $('practiceBtn').addEventListener('click', async () => { await practice(); leagueTick(); });
  function renderQueue(ph) {
    const alone = !lobby || !Array.isArray(lobby.members) || lobby.members.length <= 1;
    $('queueBox').hidden = !(ph === 'None' || (ph === 'Lobby' && lobby) || (ph === 'Matchmaking' && search));
    if ($('queueBox').hidden) return;
    $('practiceBtn').hidden = !(ph === 'None' || (ph === 'Lobby' && alone && !custom())); // never breaks up a party
    const q = lobby && lobby.gameConfig && QUEUES[lobby.gameConfig.queueId];
    $('queueState').textContent = ph === 'None' ? (lobbyOk() ? 'Not in a lobby. Pick a game to make one, or try a Practice Tool game.' : 'Not in a lobby. Make one in League, or try a Practice Tool game.') : ph === 'Matchmaking' ? `Finding a match: ${mmss(search.timeInQueue || 0)}${search.estimatedQueueTime ? `, usually about ${mmss(search.estimatedQueueTime)}` : ''}.`
      : !lead() ? 'In a lobby. Its leader starts the game.' : `In a lobby${custom() ? ' for a custom game' : q ? ` for ${q}` : ''}.`;
    $('queueBtn').hidden = ph === 'None' || (ph === 'Lobby' && !lead());
    $('queueBtn').textContent = ph === 'Matchmaking' ? 'Stop' : custom() ? 'Start the game' : 'Find match';
    $('queueBtn').classList.toggle('primary', ph !== 'Matchmaking');
    renderLobby(ph);
  }
  $('queueBtn').addEventListener('click', async () => { await (lcu === 'Matchmaking' ? stopQueue() : startQueue()); leagueTick(); });
  // ---- your lobby (app 1.11): the game to play, your two roles, inviting your League friends, and leaving it. League's
  // list of the queues open now (every 10 minutes) and your friends (every 5 seconds) while Pregame is open.
  let queueList = [], queuesAt = -Infinity, friends = [], friendsAt = -Infinity;
  const lobbyOk = () => !!client && !!client.version && !newer('1.11.0', client.version);
  const mayInvite = () => !!(lobby && lobby.localMember && (lobby.localMember.isLeader || lobby.localMember.allowedInviteOthers));
  const MODE_GROUP = { CLASSIC: 'Summoner’s Rift', ARAM: 'ARAM', KIWI: 'ARAM: Mayhem', CHERRY: 'Arena', TFT: 'Teamfight Tactics' };
  const GAME_STATUS = { inQueue: 'In queue', championSelect: 'In champ select', inGame: 'In a game', spectating: 'Watching a game' };
  for (const id of ['pos1', 'pos2']) $(id).replaceChildren(...[['UNSELECTED', 'Pick one'], ...Object.entries(POS), ['FILL', 'Fill']].map(([v, t]) => new Option(t, v)));
  async function lobbyTick(ph) {
    if (!lobbyOk() || (preViewEl.hidden && !remoteConns.size) || !(ph === 'None' || ph === 'Lobby')) return; // Pregame or the phone's Play
    if (performance.now() - queuesAt > 600000) {
      queuesAt = performance.now();
      const q = await lcuGet('/lol-game-queues/v1/queues');
      if (Array.isArray(q)) queueList = q.filter((x) => x && Number.isInteger(x.id) && x.queueAvailability === 'Available' && x.isVisible !== false && !x.isCustom && (x.category === 'PvP' || x.category === 'VersusAi'));
    }
    if (ph === 'Lobby' && mayInvite()) await friendsTick(5000);
  }
  async function friendsTick(every) { // your League friends online in League, asked again after `every` ms
    if (performance.now() - friendsAt < every) return;
    friendsAt = performance.now();
    const f = await lcuGet('/lol-chat/v1/friends');
    if (Array.isArray(f)) friends = f.filter((x) => x && x.product === 'league_of_legends' && typeof x.puuid === 'string' && x.puuid && !['offline', 'mobile'].includes(x.availability));
  }
  function renderLobby(ph) {
    const ok = lobbyOk() && lcuOn(), here = ph === 'Lobby' && !!lobby, cfg = (here && lobby.gameConfig) || {}, me = (here && lobby.localMember) || {};
    $('lobbyNote').hidden = !client || ok || !(ph === 'None' || here);
    $('lobbyBar').hidden = !ok || !(ph === 'None' || here);
    $('lobbyLeave').hidden = !ok || !here;
    $('inviteBox').hidden = !ok || !here || !mayInvite();
    if ($('lobbyBar').hidden) return;
    // the game: League's open queues by kind; only the lobby's leader changes it
    const now = here && !custom() ? cfg.queueId : 0, key = JSON.stringify([now, here && custom(), queueList.map((q) => q.id)]);
    if ($('queuePick').dataset.key !== key) {
      $('queuePick').dataset.key = key;
      const groups = new Map();
      for (const q of queueList) { const g = q.category === 'VersusAi' ? 'Co-op vs. AI' : MODE_GROUP[q.gameMode] || 'Other'; groups.set(g, [...(groups.get(g) || []), q]); }
      $('queuePick').replaceChildren(new Option(!here ? 'Pick a game' : custom() ? 'Custom game' : QUEUES[now] || 'This game', ''), ...[...groups].map(([g, qs]) => {
        const o = document.createElement('optgroup');
        o.label = g;
        o.append(...qs.sort((a, b) => (b.gameSelectPriority | 0) - (a.gameSelectPriority | 0) || a.id - b.id).map((q) => new Option(q.description || q.name || QUEUES[q.id] || `Queue ${q.id}`, q.id)));
        return o;
      }));
      $('queuePick').value = queueList.some((q) => q.id === now) ? String(now) : '';
    }
    $('queuePick').disabled = here && !lead();
    // your roles, where the queue has them: Fill needs no second
    const roles = here && !!cfg.showPositionSelector;
    $('pos1Label').hidden = !roles;
    $('pos2Label').hidden = !roles || me.firstPositionPreference === 'FILL';
    for (const [id, v] of [['pos1', me.firstPositionPreference], ['pos2', me.secondPositionPreference]]) if (roles && document.activeElement !== $(id)) $(id).value = v || 'UNSELECTED';
    if ($('inviteBox').hidden) return;
    // friends to invite: your League friends who are online and not in your lobby, the ones free to play first
    const inLobby = new Set((lobby.members || []).map((m) => m && m.puuid)), asked = new Set((lobby.invitations || []).filter((i) => i && ['Pending', 'Requested', 'OnHold'].includes(i.state)).map((i) => i.toPuuid));
    const sqOut = friends.filter((f) => squadM.some((x) => x.u === f.puuid) && !inLobby.has(f.puuid) && !asked.has(f.puuid)); // Invite your squad (What's new 223, C9)
    $('sqInvite').hidden = !sqOut.length;
    $('sqInvite').textContent = `Invite your squad (${sqOut.length} online)`;
    $('sqInvite').onclick = async () => {
      if (!okStatus(await lcuAsk('POST', '/lol-lobby/v2/lobby/invitations', sqOut.map((f) => ({ toSummonerId: f.summonerId, toPuuid: f.puuid }))))) notify('League didn’t invite your squad.', true);
      await lobbyAgain();
    };
    const list = friends.filter((f) => !inLobby.has(f.puuid)).map((f) => ({ f, st: (f.lol && GAME_STATUS[f.lol.gameStatus]) || (f.availability === 'away' ? 'Away' : 'Online'), asked: asked.has(f.puuid) }))
      .sort((a, b) => (b.st === 'Online') - (a.st === 'Online') || String(a.f.gameName).localeCompare(String(b.f.gameName)));
    $('friendNote').textContent = list.length ? '' : 'None of your League friends are online.';
    const fk = JSON.stringify([list.map((x) => [x.f.puuid, x.f.gameName, x.f.icon, x.st, x.asked, frTog({ u: x.f.puuid })]), ddVersion]);
    if ($('friendRows').dataset.key === fk) return;
    $('friendRows').dataset.key = fk;
    $('friendRows').replaceChildren(...list.map(({ f, st, asked }) => { // the Profile column's rows (What's new 214): face and dot, name, status, your win rate together
      const tr = document.createElement('tr'), b = document.createElement('button'), x = { ...frLolOf(f), riot: f.gameName ? riotOf(f) : 'A friend' }, t = frTog(x);
      tr.innerHTML = '<td><span class="frwho"><span class="frtext"><span class="frname"><b></b><small></small></span><small></small></span></span></td><td></td><td></td>';
      tr.querySelector('.frwho').prepend(frFace(x));
      tr.querySelector('b').textContent = x.riot.split('#')[0];
      tr.querySelector('.frname small').textContent = f.gameTag ? '#' + f.gameTag : '';
      tr.querySelector('.frtext > small').textContent = st;
      if (t) tr.children[1].append(frRing(t));
      b.type = 'button';
      b.className = 'btn small';
      b.textContent = asked ? 'Invited' : 'Invite';
      b.disabled = asked;
      b.addEventListener('click', () => invite(f));
      tr.lastChild.append(b);
      return tr;
    }));
  }
  const lobbyAgain = async () => { lobby = (await lcuGet('/lol-lobby/v2/lobby')) || lobby; renderGame(); };
  async function invite(f) {
    if (!okStatus(await lcuAsk('POST', '/lol-lobby/v2/lobby/invitations', [{ toSummonerId: f.summonerId, toPuuid: f.puuid }]))) notify(`League didn’t invite ${f.gameName || 'them'}.`, true);
    await lobbyAgain();
  }
  async function setRoles(first, second) {
    if (!okStatus(await lcuAsk('PUT', '/lol-lobby/v2/lobby/members/localMember/position-preferences', { firstPreference: first, secondPreference: first === 'FILL' ? 'UNSELECTED' : second }))) notify('League didn’t take those roles.', true);
    await lobbyAgain();
  }
  // picking the role that's in the other box swaps the two
  $('pos1').addEventListener('change', () => { const me = lobby && lobby.localMember, a = $('pos1').value; if (me) setRoles(a, a === me.secondPositionPreference ? me.firstPositionPreference || 'UNSELECTED' : me.secondPositionPreference || 'UNSELECTED'); });
  $('pos2').addEventListener('change', () => { const me = lobby && lobby.localMember, b = $('pos2').value; if (me) setRoles(b === me.firstPositionPreference ? me.secondPositionPreference || 'UNSELECTED' : me.firstPositionPreference || 'UNSELECTED', b); });
  async function pickGame(id) { // here and on the phone: outside a lobby it makes one
    if (!okStatus(await lcuAsk('POST', '/lol-lobby/v2/lobby', { queueId: id }))) notify('League didn’t switch to that game. It may need more champions or a higher level.', true);
    $('queuePick').dataset.key = '';
    leagueTick();
  }
  $('queuePick').addEventListener('change', () => { if (+$('queuePick').value) pickGame(+$('queuePick').value); });
  const leaveLobby = async () => { if (!okStatus(await lcuAsk('DELETE', '/lol-lobby/v2/lobby'))) notify('Couldn’t leave the lobby.', true); leagueTick(); };
  $('lobbyLeave').addEventListener('click', leaveLobby);

  // ---- League chat (app 1.14): your League friends' messages and party invites, read and answered here and on the
  // phone remote, through League's own client: your conversations with friends and your invites every 5 seconds (every
  // 2 while Pregame or the phone remote shows them), with the open conversation's messages; a new message or invite pops
  // up. With Show my Premade room on, your League status says your room's code while you're in a room (not a game's own
  // room), and the status you had comes back after (lpc-lol-status keeps it until then).
  const chatOk = () => !!client && !!client.version && !newer('1.14.0', client.version);
  const CONV = /^\w[\w.@-]{0,150}$/; // League's id for a conversation (nothing that could walk out of the path it goes in)
  const convName = (c) => (c.gameName ? `${c.gameName}${c.gameTag ? '#' + c.gameTag : ''}` : String(c.name || '') || 'A friend');
  let lolChat = { convs: [], inv: [], open: '', msgs: [], ok: false }, chatAt = -Infinity, chatMe = null; // ok: loaded once, so what's new pops up
  const chatMine = (m) => !!chatMe && ((!!chatMe.pid && m.fromPid === chatMe.pid) || (!!chatMe.id && m.fromId === chatMe.id));
  const chatName = () => { const c = lolChat.convs.find((x) => x.id === lolChat.open), f = friends.find((x) => (x.pid || x.id) === lolChat.open); return c ? c.name : f ? convName(f) : 'A friend'; };
  async function chatTick(ph) {
    const quick = !preViewEl.hidden || [...remoteConns].some((c) => c.seen);
    if (!chatOk() || !ph || performance.now() - chatAt < (quick ? 2000 : 5000)) return;
    chatAt = performance.now();
    if (!chatMe) chatMe = await lcuGet('/lol-chat/v1/me');
    await friendsTick(15000);
    const open = lolChat.open, [cv, inv, ms] = await Promise.all([lcuGet('/lol-chat/v1/conversations'), lcuGet('/lol-lobby/v2/received-invitations'), open ? lcuGet(`/lol-chat/v1/conversations/${open}/messages`) : null]);
    const was = lolChat, from = (i) => i.fromSummonerName || convName(friends.find((f) => f.summonerId === i.fromSummonerId) || {});
    lolChat = {
      convs: !Array.isArray(cv) ? was.convs : cv.filter((c) => c && c.type === 'chat' && typeof c.id === 'string' && CONV.test(c.id))
        .map((c) => ({ id: c.id, name: convName(c), unread: c.unreadMessageCount | 0, last: String((c.lastMessage && c.lastMessage.body) || '').slice(0, 200), at: Date.parse((c.lastMessage || {}).timestamp) || 0 }))
        .sort((a, b) => b.at - a.at),
      inv: !Array.isArray(inv) ? was.inv : inv.filter((i) => i && i.state === 'Pending' && typeof i.invitationId === 'string' && /^[\w-]{1,100}$/.test(i.invitationId))
        .map((i) => ({ id: i.invitationId, from: from(i), q: QUEUES[(i.gameConfig || {}).queueId] || 'a game' })),
      open: lolChat.open,
      msgs: lolChat.open !== open ? [] : Array.isArray(ms) ? ms.filter((m) => m && m.type === 'chat').slice(-30).map((m) => ({ me: chatMine(m), text: String(m.body || '').slice(0, 500), at: Date.parse(m.timestamp) || 0 })) : open === was.open && was.ok ? was.msgs : [],
      ok: true,
    };
    if (was.ok) {
      for (const c of lolChat.convs) if (c.unread > ((was.convs.find((x) => x.id === c.id) || {}).unread | 0)) notify(`${c.name}: ${c.last.slice(0, 100)}`);
      for (const i of lolChat.inv) if (!was.inv.some((x) => x.id === i.id)) notify(`${i.from} invited you to ${i.q}. Accept or decline on Pregame or your phone.`, true);
    }
    await statusRoom();
    renderChat();
    pushRemote();
  }
  function chatOpen(id) {
    if (typeof id !== 'string' || !CONV.test(id) || id === lolChat.open) return;
    lolChat = { ...lolChat, open: id, msgs: [] };
    chatAt = -Infinity; // its messages on the next tick
    renderChat();
    pushRemote();
  }
  async function chatSay(text) {
    text = String(text || '').trim().slice(0, 500);
    if (!text || !lolChat.open) return false;
    const ok = okStatus(await lcuAsk('POST', `/lol-chat/v1/conversations/${lolChat.open}/messages`, { body: text, type: 'chat' }));
    if (!ok) notify('League didn’t send that message.', true);
    chatAt = -Infinity;
    return ok;
  }
  async function chatInvite(id, yes) {
    if (!lolChat.inv.some((i) => i.id === id)) return;
    if (!okStatus(await lcuAsk('POST', `/lol-lobby/v2/received-invitations/${id}/${yes ? 'accept' : 'decline'}`))) notify(`League couldn’t ${yes ? 'accept' : 'decline'} that invite.`, true);
    chatAt = -Infinity;
    leagueTick();
  }
  async function statusRoom() { // your room's code in your League status, or the status you had back
    const want = opts.lolStatus && peer && room && !GAME_ROOM.test(room) ? `Premade room ${room.toUpperCase()}` : null, had = load('lpc-lol-status', null);
    if (want && (!chatMe || chatMe.statusMessage !== want)) {
      if (had === null) { const m = await lcuGet('/lol-chat/v1/me'); if (!m) return; store.set('lpc-lol-status', JSON.stringify(String(m.statusMessage || ''))); }
      if (okStatus(await lcuAsk('PUT', '/lol-chat/v1/me', { statusMessage: want }))) chatMe = { ...chatMe, statusMessage: want };
    } else if (!want && typeof had === 'string' && okStatus(await lcuAsk('PUT', '/lol-chat/v1/me', { statusMessage: had }))) {
      store.set('lpc-lol-status', 'null');
      chatMe = { ...chatMe, statusMessage: had };
    }
  }
  function renderChat() {
    $('lolChatBox').hidden = !lcuOn() || !lcu;
    if ($('lolChatBox').hidden) return;
    $('lolChatNote').hidden = chatOk();
    $('lolChatMain').hidden = !chatOk();
    const btn = (text, cls, fn) => Object.assign(document.createElement('button'), { type: 'button', className: cls, textContent: text, onclick: fn });
    const ik = JSON.stringify(lolChat.inv);
    if ($('lolInv').dataset.key !== ik) {
      $('lolInv').dataset.key = ik;
      $('lolInv').replaceChildren(...lolChat.inv.map((i) => {
        const li = document.createElement('li');
        li.append(`${i.from} invited you to ${i.q}. `, btn('Accept', 'btn small primary', () => chatInvite(i.id, true)), ' ', btn('Decline', 'btn small', () => chatInvite(i.id, false)));
        return li;
      }));
    }
    const ck = JSON.stringify([lolChat.convs.map((c) => [c.id, c.name, c.unread]), lolChat.open]);
    if ($('lolConvs').dataset.key !== ck) {
      $('lolConvs').dataset.key = ck;
      $('lolConvs').replaceChildren(...lolChat.convs.slice(0, 12).map((c) => btn(`${c.name}${c.unread ? ` (${c.unread})` : ''}`, `btn small${c.id === lolChat.open ? ' primary' : ''}`, () => chatOpen(c.id))));
    }
    const fk = JSON.stringify(friends.map((f) => [f.pid || f.id, convName(f)]));
    if ($('lolFriend').dataset.key !== fk) {
      $('lolFriend').dataset.key = fk;
      $('lolFriend').replaceChildren(new Option(friends.length ? 'Pick a friend' : 'No friends online', ''), ...friends.filter((f) => CONV.test(f.pid || f.id || '')).map((f) => new Option(convName(f), f.pid || f.id)));
    }
    $('lolOpen').hidden = !lolChat.open;
    if (!lolChat.open) return;
    $('lolWho').textContent = chatName();
    const mk = JSON.stringify(lolChat.msgs);
    if ($('lolLog').dataset.key === mk) return;
    $('lolLog').dataset.key = mk;
    $('lolLog').replaceChildren(...lolChat.msgs.map((m) => {
      const li = document.createElement('li'), t = document.createElement('time'), b = document.createElement('b');
      t.textContent = new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      b.textContent = m.me ? 'You' : chatName();
      li.append(t, b, m.text);
      return li;
    }));
    $('lolLog').scrollTop = $('lolLog').scrollHeight;
  }
  $('lolFriend').addEventListener('change', (e) => { chatOpen(e.target.value); e.target.value = ''; });
  $('lolForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (await chatSay($('lolText').value)) $('lolText').value = '';
  });

  // ---- patch check: after League updates (its version from League's client), the first games show whether this app
  // still reads League right: its game data, champ select, match history, and the minimap and your champion on it.
  // What stopped working gets a popup; Settings, App lists them all. Once one worked on a patch, it counts as working.
  const CHECKS = {
    data: ['League’s game data', 'League’s game data doesn’t look right since this patch, so the app may need an update.'],
    select: ['champ select', 'champ select doesn’t look right since this patch, so the app may need an update.'],
    history: ['match history', 'match history doesn’t look right since this patch, so the app may need an update.'],
    minimap: ['the minimap', 'your minimap wasn’t found this game. If League was on the screen the app shares, the app may need an update.'],
    follow: ['your champion on it', 'your champion wasn’t found on your minimap this game, so the app may need an update.'],
    replay: ['replays', 'Riot didn’t let the app download a replay. From patch 26.21 Riot keeps replay downloads for League’s own match history, so download it there: Profile, Match History, then the game’s download button.'],
  };
  let patch = load('lpc-patch', null), patchAt = -Infinity, watch = null; // watch: this game's tracking, for the checks
  if (!patch || typeof patch !== 'object' || !patch.ok) patch = null;
  async function patchTick() {
    if (performance.now() - patchAt < 60000) return;
    patchAt = performance.now();
    const v = await lcuGet('/lol-patch/v1/game-version'), short = typeof v === 'string' ? (/^(\d+\.\d+)/.exec(v) || [])[1] : '';
    if (short && (!patch || patch.v !== short)) { patch = { v: short, ok: {} }; store.set('lpc-patch', JSON.stringify(patch)); renderPatch(); }
  }
  function checked(k, ok, quiet) { // quiet: no popup, as the caller says what went wrong
    if (!patch || patch.ok[k] === true || patch.ok[k] === ok) return;
    patch.ok[k] = ok;
    store.set('lpc-patch', JSON.stringify(patch));
    if (!ok && !quiet) notify(`League ${patch.v}: ${CHECKS[k][1]}`, true);
    renderPatch();
  }
  function patchWatch() { // once a second: what tracking did this game, judged when it ends
    if (league) {
      watch = watch || { shared: 0, map: false, icon: false };
      if (gameNow() > 10) checked('data', !!(league.me && league.me.champ && league.me.team && Array.isArray(league.players) && league.players.length));
      if (share) { watch.shared++; watch.map = watch.map || !!share.sq; watch.icon = watch.icon || (fresh(me) && me.by === 'icon'); }
    } else if (watch) {
      const w = watch;
      watch = null;
      if (w.shared < 90) return; // not shared long enough to tell
      if (!w.map) checked('minimap', false);
      else { checked('minimap', true); checked('follow', w.icon); }
    }
  }
  function renderPatch() {
    $('patchNote').textContent = !patch ? '' : `Patch check for League ${patch.v}: ${Object.entries(CHECKS).map(([k, [n]]) => `${n} ${patch.ok[k] === true ? '✓' : patch.ok[k] === false ? '✗' : '(not seen yet)'}`).join(', ')}.`;
  }

  // what happens as you move through League's client: once a second, from the 1 s tick
  async function leagueTick() {
    if (!lcuOn() || lcuBusy) return;
    lcuBusy = true;
    try {
      const ph = lcu || '';
      if (ph !== phaseWas) {
        const was = phaseWas;
        phaseWas = ph;
        if (!playing(PHASES[ph])) checkWindow(); // League's window mode, changed in its settings since
        if ((ph === 'ReadyCheck' || ph === 'ChampSelect') && was !== 'ReadyCheck' && was !== 'ChampSelect' && opts.gameView) view('pregame');
        if (ph === 'ReadyCheck' && opts.front && client.front) client.front(); // desktop app 1.9
        if (ph === 'ReadyCheck') ringPhone();
        if (/^(GameStart|InProgress|Reconnect)$/.test(ph) && !preViewEl.hidden && opts.gameView) view('game'); // from champ select to the game
        if (ph === 'ChampSelect') {
          cs = null; pickable = null; runesFor = ''; runesNote = runesWhy = ''; csReset(); scouting.clear(); scoutData.clear(); tradeSeen.clear();
          autoDone.clear(); avoidSaid.clear(); buildNote = itemsFor = ''; tierRole = advRole = advQ = $('dFind').value = ''; runesSoon(); itemsSoon();
        }
        if (['GameStart', 'InProgress', 'Reconnect'].includes(ph) && !curGame) await gameStart();
        if (!['GameStart', 'InProgress', 'Reconnect'].includes(ph) && curGame) { afterGame(curGame); curGame = null; livePlayers = []; boardKey = boardOff = boardAway = overlayHide = false; } // hidden for that game, not the next one's loading screen
      }
      if (ph === 'ReadyCheck') await readyTick();
      if (ph === 'ChampSelect') await champTick();
      [lobby, search] = await Promise.all([ph === 'Lobby' || ph === 'Matchmaking' ? lcuGet('/lol-lobby/v2/lobby') : null, ph === 'Matchmaking' ? lcuGet('/lol-matchmaking/v1/search') : null]); // the lobby in queue too: the phone's party
      if (lobby && Array.isArray(lobby.members)) party = lobby.members.map((x) => x && x.puuid).filter(Boolean); // the Game plan's friends, kept through champ select and the game
      await lobbyTick(ph);
      await chatTick(ph);
      if (ph) await patchTick();
      if (ph) { rankTick(); crawl(); } // one League call at most each, in the background
      if (/^(None|Lobby|CheckedIntoTournament)$/.test(ph) && has17() && !preViewEl.hidden) clashTick();
      if (league) { if (curGame && league.result) curGame.result = league.result; if (curGame && league.me) curGame.champ = league.me.champ; await aliasTick(); } else if (PHASES[ph] === 'loading') await aliasTick();
      if (league || PHASES[ph] === 'loading') for (const p of liveList()) avoidSay(p, p.ally ? 'on your team' : 'on their team');
      if (ph && !me0) loadMine();
      if ((ph === 'ChampSelect' || league || (clash && clash.players.length)) && !ddVersion) ddSoon();
    } finally { lcuBusy = false; }
    renderGame();
  }

