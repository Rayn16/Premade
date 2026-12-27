  // ---- phone remote: your phone opens remote.html#<code> (the QR code) and joins this page's own room on the
  // connection server as lolprox-r<code>-<1 to 9>; this page is lolprox-r<code>-0. The phone gets League's state and
  // your colours, and sends accept, decline, the queue, the auto-accept setting, the game, your roles, invites and
  // leaving the lobby (What's new 215), in champ select all you'd do there in League (hover, lock in, trades, spells,
  // skin, the Runes tab's rows and editor, the bench), in a game enemy timers and callouts, and answers League chat
  // (lolopen, lolsay and lolinv). Anyone with the code can use it, so New code makes another.
  let remote = null, remoteWas = '', qrLib = null, remoteFresh = false; // remoteFresh: a new code no phone has used yet
  const remoteConns = new Set();
  const id12 = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join(''); // a code or id our server takes
  const newRemote = () => { const c = id12(); store.set('lpc-remote', c); return c; };
  const remoteCode = () => (/^[a-z0-9]{12}$/.test(store.get('lpc-remote') || '') ? store.get('lpc-remote') : newRemote());
  const remoteUrl = () => new URL(`remote.html${location.search}#${remoteCode()}`, location.href).href;
  function remoteCheck() {
    const want = !!(opts.remote && lcuOn() && window.Peer);
    if (want && !remote) {
      const code = remoteCode(), pr = (remote = roomMsgs(new Peer(`lolprox-r${code}-0`, peerOpts)));
      pr.on('connection', (c) => {
        if (!new RegExp(`^lolprox-r${code}-[1-9]$`).test(c.peer)) return c.close();
        c.on('open', () => { remoteConns.add(c); remoteWas = ''; remoteFresh = false; pushRemote(); renderRemote(); });
        c.on('data', (m) => { if (m && m.t === 'hi') c.seen = m.seen === true; onRemote(m); }); // seen: the remote is on the phone's screen
        c.on('close', () => { remoteConns.delete(c); renderRemote(); });
      });
      pr.on('disconnected', () => setTimeout(() => { if (remote === pr && !pr.destroyed) pr.reconnect(); }, 3000));
      pr.on('error', (err) => { if (err.type === 'unavailable-id') { pr.destroy(); if (remote === pr) remote = null; setTimeout(remoteCheck, 10000); } else console.warn('remote:', err.type); });
      drawQr();
    } else if (!want && remote) { remote.destroy(); remote = null; remoteConns.clear(); }
    renderRemote();
  }
  // a match found while no phone has the remote on its screen: our server pushes a notification to the phones that
  // turned them on (server/push.js, remote-sw.js), which shows with the screen off or the remote closed.
  // ponytail: goes by what each phone said last, so one frozen before it could say it went off screen misses the push
  // until its connection drops; a heartbeat from the phone if that bites
  const ringPhone = () => { if (remote && ![...remoteConns].some((c) => c.seen)) fetch(`${serverUrl}/push/${remoteCode()}/ring`, { method: 'POST' }).catch(() => {}); };
  function renderRemote() { // the QR card under the switch
    $('remoteCard').hidden = !remote;
    $('remoteLink').href = $('remoteLink').textContent = remote ? remoteUrl() : '';
    $('remoteState').textContent = !remote ? '' : remoteConns.size ? 'Your phone is connected.' : remoteFresh ? 'New code made. Scan it again on your phone.' : remote.open ? 'Waiting for your phone.' : 'Connecting…';
  }
  async function drawQr() {
    qrLib = qrLib || new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/qrcode/qrcode.js'; s.onload = () => res(window.qrcode); s.onerror = rej; document.head.append(s); });
    let q;
    try { q = (await qrLib)(0, 'M'); } catch { qrLib = null; return; }
    q.addData(remoteUrl());
    q.make();
    const cv = $('qr'), g = cv.getContext('2d'), n = q.getModuleCount(), k = Math.floor(cv.width / (n + 8)), o = Math.floor((cv.width - n * k) / 2);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#010a13';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect(o + c * k, o + r * k, k, k);
  }
  function remoteState() {
    const a = cs && lcu === 'ChampSelect' ? myAction() : null;
    return {
      t: 'state', phase: lcu || '', auto: opts.autoAccept, alarm: opts.turnAlarm, look: lookRemote(),
      queue: /^(None|Lobby|Matchmaking)$/.test(lcu) ? queueRemote() : null,
      rc: lcu === 'ReadyCheck' && rc && rc.state === 'InProgress' ? { response: rc.playerResponse, left: Math.max(0, 12 - Math.round(rc.timer || 0)) } : null,
      cs: cs && lcu === 'ChampSelect' ? csRemote(a) : null,
      game: league ? gameRemote() : null,
      chat: peer ? remoteLines() : null, // in a voice room
      lol: chatOk() && lcu ? { inv: lolChat.inv, convs: lolChat.convs.slice(0, 12).map(({ id, name, unread, last }) => ({ id, name, unread, last: last.slice(0, 80) })),
        open: lolChat.open ? { id: lolChat.open, name: chatName(), msgs: lolChat.msgs.slice(-15) } : null } : null, // League chat (app 1.14)
      me: statsRemote(),
    };
  }
  // the phone's Play and Finding a match (What's new 215): League's games to pick (the lobby's filled; only its leader
  // changes it, and outside a lobby a pick makes one), your two roles, your League friends online to invite (those in
  // the lobby joined), and in queue the time, the usual wait, the game, your roles and your party
  function queueRemote() {
    const here = !!lobby && lcu !== 'None', cfg = (here && lobby.gameConfig) || {}, me = (here && lobby.localMember) || {}, mates = (here && lobby.members) || [];
    const inLobby = new Set(mates.map((m) => m && m.puuid)), asked = new Set(((here && lobby.invitations) || []).filter((i) => i && ['Pending', 'Requested', 'OnHold'].includes(i.state)).map((i) => i.toPuuid));
    return {
      games: lobbyOk() ? queueList.slice().sort((a, b) => (b.gameSelectPriority | 0) - (a.gameSelectPriority | 0) || a.id - b.id).map((q) => [q.id, q.description || q.name || QUEUES[q.id] || `Queue ${q.id}`]) : [],
      now: here && !custom() ? cfg.queueId | 0 : 0, lead: lead(), custom: custom(), name: !here ? '' : custom() ? 'Custom game' : QUEUES[cfg.queueId] || '',
      roles: here && cfg.showPositionSelector ? [me.firstPositionPreference || 'UNSELECTED', me.secondPositionPreference || 'UNSELECTED'] : null,
      friends: lcu === 'Lobby' && here && mayInvite() ? friends.map((f) => ({ id: f.puuid, name: f.gameName || 'A friend', icon: f.icon | 0, st: inLobby.has(f.puuid) ? 'in' : asked.has(f.puuid) ? 'asked' : '' }))
        .sort((a, b) => !!b.st - !!a.st || a.name.localeCompare(b.name)) : null,
      party: lcu === 'Matchmaking' && here ? mates.filter(Boolean).map((m) => ({ icon: m.summonerIconId | 0, name: String(m.gameName || m.summonerName || '') })) : null,
      time: lcu === 'Matchmaking' && search ? Math.round(search.timeInQueue || 0) : 0, est: lcu === 'Matchmaking' && search ? Math.round(search.estimatedQueueTime || 0) : 0,
    };
  }
  // the phone in your colours (Settings > Look) and with your animations setting (Auto: the phone's own)
  const LOOK_KEYS = ['bg', 'panel', 'raised', 'fg', 'muted', 'line', 'accent', 'accent-fg', 'good', 'bad', 'g-great', 'g-good', 'g-risky'];
  function lookRemote() {
    const css = getComputedStyle(document.documentElement);
    return { v: Object.fromEntries(LOOK_KEYS.map((k) => [k, css.getPropertyValue(`--${k}`).trim()])), scheme: css.colorScheme === 'light' ? 'light' : 'dark', motion: ['on', 'reduced'].includes(opts.motion) ? opts.motion : '' };
  }
  // the phone's Your League: each rank's crest, tier and LP, today's ranked games as wins and losses with the LP, your
  // last 10 games with the LP each won or lost, and your profile link (Stats, Share my profile), made again whenever
  // your games or rank change
  let remoteProfile = { key: '', link: '' };
  function statsRemote() {
    if (!me0 || !me0.gameName || !myHist) return null;
    const key = JSON.stringify([me0.gameName, myHist.length && myHist[0].id, rankNow]), day = new Date().toDateString();
    if (remoteProfile.key !== key) { remoteProfile.key = key; profileUrl().then((link) => { if (remoteProfile.key === key) { remoteProfile.link = link || ''; pushRemote(); } }); }
    const today = lpOf(myAcct()).filter((e) => new Date(e.at).toDateString() === day);
    const rk = (q, r) => { const i = r ? TIERS.indexOf(r.tier) : -1; return i < 0 ? { q, tier: 'Unranked' } : { q, tier: rkName(r), lp: r.leaguePoints | 0, top: i >= 7, c: TIER_C[i], emb: emblems[r.tier] || '' }; };
    return {
      ranks: rankNow ? [rk('Solo/Duo', rankNow.RANKED_SOLO_5x5), rk('Flex', rankNow.RANKED_FLEX_SR)] : [], // none until League says
      today: today.map((e) => !!e.win), lp: today.reduce((n, e) => n + e.delta, 0), link: remoteProfile.link,
      games: myHist.slice(0, 10).map((g) => { const e = lpLog.find((x) => x.id === g.id); return { champ: g.champ, win: !!g.win, kda: `${g.k}/${g.d}/${g.a}`, ...(e ? { lp: e.delta } : {}) }; }),
    };
  }
  // the phone as a second screen in a game: the clock, the objective timers (with their buffs' and their Flash and
  // ultimates' with enemy timers on), kills, towers, gold and your team's win chance, your CS and gold against your
  // laner, what to buy next (the first item of the version picked on the overlay, What's new 228), their five to time and call missing
  // (as the overlay's enemy strip), and all ten players with their Solo/Duo rank (looked up as on the Game page)
  function gameRemote() {
    const w = winChance(), bp = buyPlan(), b = bp && bp.v.path[0], m = meIn(), o = laneFoeIn(m), min = gameNow() / 60, strip = stripRows() || [];
    return {
      clock: Math.round(gameNow()), timers: timers().map(([n, s, k]) => [n, Math.round(s), ...(k ? [k] : [])]), ...teamGold(), ft: !!opts.foeTimers && SR.test(league.mode),
      win: w == null ? null : Math.round(100 * Math.min(0.99, Math.max(0.01, w))), buy: b ? { name: ddItems[b.id].name, why: b.why, pic: itemPic(b.id) } : null,
      lane: o ? { me: m.cs, foe: o.cs, champ: +(champOf(o.champ) || {}).key || 0, rate: min >= 1 ? +(m.cs / min).toFixed(1) : 0, usual: +csUsual(m).toFixed(1), gold: itemGold ? goldOf(m) - goldOf(o) : null } : null,
      foes: opts.foeTimers || opts.teamCall ? liveList().filter((p) => !p.ally && champOf(p.champ)).slice(0, 5).map((p) => {
        const r = strip.find((x) => x.name === champName(p.champ));
        return { champ: p.champ, lane: CALL_LANES.find((l) => CALL_POS[l].includes(p.pos)) || '', t: r ? r.spells.map(({ k, icon, name, left }) => ({ k, icon, name, left })) : [] };
      }) : null,
      calls: !!opts.teamCall,
      players: liveList().map((p) => { scoutOf(p.puuid); const s = p.puuid && scoutData.get(p.puuid), r = s && s.ranked && s.ranked.RANKED_SOLO_5x5; return { champ: p.champ, name: String(p.name || '').split('#')[0], ally: p.ally, me: p.me, score: p.score || '', rank: !s || !s.ranked ? '' : r && TIERS.includes(r.tier) ? rkName(r) : 'Unranked' }; }),
    };
  }
  // champ select as the phone shows it (remote.html drawCs), like League's own: both teams with whose turn it is
  // (names only where League shows them) and their skins, the bans, when this part ends (by this PC's clock: pushRemote
  // adds its time, so the phone counts down by its own), the picks or bans for you, what you may pick or ban with each
  // one's roles, your spells and skin, your rune pages with the Runes tab's rows (ru), and whether you can dodge.
  const ROLE_KEY = { TOP: 't', JUNGLE: 'j', MIDDLE: 'm', BOTTOM: 'b', UTILITY: 's' };
  function advIds() { // the phone's picks with the pick helper's word: the top 4 of its list (What's new 189), or Best picks for you off Summoner's Rift
    const t = tiers();
    if (mapNow() !== 11 || cs.benchEnabled || !t || !t.n) return suggestions().slice(0, 4).map((x) => [x.id, '']);
    return advPool(advRole || myPos() || usualRole(), advNow()).filter((x) => !x.off).slice(0, 4).map((x) => [x.id, GRADES.find(([m]) => x.s >= m)[1]]);
  }
  function csRemote(a) {
    csExtras();
    const acts = csActions(), me = myCell() || {}, t = cs.timer || {};
    // locked: a champion and no pick still to make (ARAM has no picks at all; their hovers never show)
    const seat = (p) => ({ champ: p.championId || p.championPickIntent || 0, skin: p.selectedSkinId | 0, locked: p.championId > 0 && !acts.some((x) => x.type === 'pick' && !x.completed && x.actorCellId === p.cellId), pos: String(p.assignedPosition || '').toUpperCase(),
      name: hidden(p) && p.cellId !== cs.localPlayerCellId ? '' : String(p.gameName || ''), now: (acts.find((x) => x.isInProgress && x.actorCellId === p.cellId) || {}).type || '' });
    const ban = !!a && a.type === 'ban', can = (ban ? bannable : pickable) || [];
    const ru = ruRows(me.championId | 0), rows = (l) => l.map(({ use, ...r }) => r); // the rows as data: a tap comes back as runerow
    return {
      action: a ? { id: a.id, type: a.type, now: !!a.isInProgress, champ: a.championId || 0 } : null,
      stage: csStage(), ends: csEnds(),
      team: cs.myTeam.map((p) => ({ ...seat(p), spells: [p.spell1Id | 0, p.spell2Id | 0], me: p.cellId === cs.localPlayerCellId, trades: p.cellId === cs.localPlayerCellId ? [] : tradesWith(p.cellId) })),
      them: (cs.theirTeam || []).filter(Boolean).map(seat),
      bans: csBans(),
      picks: ban ? banIdeas().slice(0, 4).map((x) => [x.c, '']) : advIds(), can, roles: can.map((id) => ((champPos && champPos[id] && champPos[id].recommendedPositions) || []).map((r) => ROLE_KEY[r] || '').join('')),
      mode: (gfs && gfs.gameData && gfs.gameData.queue && gfs.gameData.queue.gameMode) || '', spells: [me.spell1Id | 0, me.spell2Id | 0], skin: me.selectedSkinId | 0,
      skins: me.championId ? csx.skins : [], pages: csx.pages,
      ru: { champ: me.championId | 0, vs: ru.vs && { foe: ru.vs.foe, theirs: ru.vs.theirs, note: ru.vs.note, rows: rows(ru.vs.rows), empty: ru.vs.empty }, for: rows(ru.for), mine: rows(ru.mine) },
      bench: cs.benchEnabled ? (cs.benchChampions || []).map((b) => (b && b.championId) || 0).filter((c) => c > 0) : null, rerolls: cs.allowRerolling ? cs.rerollsRemaining | 0 : 0,
      note: remoteNote && Date.now() - remoteNote.at < 8000 ? remoteNote.text : '', dodge: !cs.isCustomGame, // a custom game has no dodge
    };
  }
  // what the phone's Runes and Skins tabs need besides the session, asked for every 3 s while a phone is connected: your
  // rune pages, the skins you own for your champion (desktop app 1.14) and Riot's recommended pages for it
  const csx = { at: -Infinity, pages: [], skins: [], recs: [], recFor: '' };
  async function csExtras() {
    if (performance.now() - csx.at < 3000) return;
    csx.at = performance.now();
    const me = myCell() || {}, champ = me.championId || me.championPickIntent || 0, key = `${champ}/${myPos()}/${mapNow()}`, own = (s) => !!s && !s.disabled && (s.unlocked || s.isBase || !!(s.ownership && s.ownership.owned));
    const [pages, skins] = await Promise.all([lcuGet('/lol-perks/v1/pages'), me.championId ? lcuGet('/lol-champ-select/v1/skin-carousel-skins') : null]);
    csx.pages = (Array.isArray(pages) ? pages : []).filter((p) => p && Number.isInteger(p.id))
      .map((p) => ({ id: p.id, name: String(p.name || ''), edit: !!p.isEditable, cur: !!p.current, at: +p.lastModified || 0, p: [p.primaryStyleId | 0, p.subStyleId | 0, ...(Array.isArray(p.selectedPerkIds) ? p.selectedPerkIds : [])] }));
    csx.skins = (Array.isArray(skins) ? skins : []).filter(own).map((s) => ({ id: s.id, name: String(s.name || ''), ch: (s.childSkins || s.chromas || []).filter(own).map((c) => [c.id, String(c.shortName || c.name || ''), String((c.colors || [])[0] || '')]) }));
    const fav = favSkins[me.championId]; // your favorite skin for this champion, once you lock it in, unless you picked one by hand
    if (me.championId && csx.favFor !== me.championId && csx.skins.length) {
      csx.favFor = me.championId;
      if (fav && !hand.skin && (me.selectedSkinId | 0) !== fav && csx.skins.some((x) => x.id === fav || x.ch.some(([id]) => id === fav))) { await mySelection({ selectedSkinId: fav }, 'skin'); hand.skin = false; }
    }
    if (csx.recFor !== key) {
      csx.recFor = key;
      csx.recs = [];
      for (const pos of champ ? [...new Set([myPos(), 'NONE'])].filter(Boolean) : []) {
        const r = await lcuGet(`/lol-perks/v1/recommended-pages/champion/${champ}/position/${pos}/map/${mapNow()}`);
        csx.recs = (Array.isArray(r) ? r : []).filter((x) => x && Array.isArray(x.perks) && x.perks.length === 9)
          .map((x) => ({ name: `Riot’s ${(x.keystone && x.keystone.name) || 'page'}`, p: [x.primaryPerkStyleId, x.secondaryPerkStyleId, ...x.perks.map((k) => k.id)] }));
        if (csx.recs.length) break;
      }
    }
    pushRemote();
  }
  // what the phone changes in champ select: your spells or skin, the rune page you use, or a page it edited (over that
  // page when it's yours to edit, else as a new one), with how it went for the phone
  let remoteNote = null;
  const remoteSay = (text, what = 'runes') => { remoteNote = { text, at: Date.now(), what }; }; // what: the PC's tab it's for
  async function mySelection(body, what) {
    if (body.spell1Id) hand.spells = true; // a hand pick, which the automatic spells and favorite skin leave alone
    if (body.selectedSkinId) hand.skin = true;
    if (!okStatus(await lcuAsk('PATCH', '/lol-champ-select/v1/session/my-selection', body))) remoteSay(`League didn’t take that ${what}.`, what);
    await champTick();
    renderGame();
  }
  async function usePage(id) {
    hand.runes = true;
    if (!okStatus(await lcuAsk('PUT', '/lol-perks/v1/currentpage', id))) remoteSay('League didn’t switch to that rune page.');
    csx.at = -Infinity;
    await csExtras();
  }
  async function savePage(id, name, p) {
    hand.runes = true;
    const pages = await lcuGet('/lol-perks/v1/pages'), old = Array.isArray(pages) && pages.find((x) => x && x.id === id && x.isEditable);
    const page = { name: name.trim().slice(0, 25) || 'Premade', primaryStyleId: p[0], subStyleId: p[1], selectedPerkIds: p.slice(2), current: true };
    const r = old ? await lcuAsk('PUT', `/lol-perks/v1/pages/${old.id}`, { ...old, ...page }) : await lcuAsk('POST', '/lol-perks/v1/pages', page);
    if (okStatus(r) && old) await lcuAsk('PUT', '/lol-perks/v1/currentpage', old.id);
    remoteSay(okStatus(r) ? `Saved “${page.name}”, and it’s your rune page now.` : old ? 'League didn’t take that page. Check every rune is picked.' : 'League has no room for another rune page: change one of yours instead.');
    remoteNote.ok = okStatus(r);
    csx.at = -Infinity;
    await csExtras();
    return remoteNote.ok;
  }
