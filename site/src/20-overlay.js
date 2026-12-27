  // ---- the in-game overlay (Windows client), with what Settings picks: who's talking and voice swap's countdown; your
  // mic, who can hear you and the effects on your voice; room chat; the objective timers and gold; your CS a minute;
  // recent popups; in the theme's colours (theme) unless that's Light, as it sits over the game. Move it (edit) shows it
  // with a frame to drag anywhere; the client says where it was left (overlay-moved). The overlay shortcut hides all of
  // it until it's pressed again (overlayHide); everyone's rank has a key of its own (boardKey on, boardOff off, app 1.49).
  // A name on it opens that player's profile (What's new 195): it steps aside (boardAway) until you leave Premade, as
  // it's over every window and covered Premade (What's new 198).
  let overlayWas = '', overlayEdit = false, overlayOn = false, overlayHide = false, boardKey = false, boardOff = false, boardAway = false;
  const chats = []; // the last few chat messages, for the overlay
  // Who's talking in other games (What's new 122): in a room outside League, while the window in front fills its screen
  // (app 1.38: frontApp, checked each second only while it's needed) or, as set, whenever Premade isn't in front. It
  // shows only while someone talks or a chat line is new, then fades (fade) for a second before it hides.
  let front = null, anyLast = null, anyAt = -Infinity, anyT = 0;
  const anyWanted = () => !!client && !!peer && !league && !fresh(me) && opts.overlayAny !== 'off' && (opts.overlay || opts.overlayChat);
  setInterval(() => {
    if (!client || !client.frontApp || !(anyWanted() || seen.size)) { front = null; return; } // and while you watch screens: hid pauses them (seeIdle)
    client.frontApp().then((f) => { const j = JSON.stringify(f); if (j !== JSON.stringify(front)) { front = f; pushOverlay(); } }).catch(() => {});
  }, 1000);
  addEventListener('focus', () => pushOverlay());
  addEventListener('blur', () => { boardAway = false; pushOverlay(); });
  function pushOverlay() {
    if (!client) return;
    const now = performance.now(), on = (o) => overlayEdit || (!overlayHide && !!o), voice = !!peer && !!(league || fresh(me));
    const any = !voice && anyWanted() && (client.frontApp ? !!front && !front.mine && (opts.overlayAny === 'always' || front.full) : !document.hasFocus()); // an older app: Premade not in front
    const talk = on(opts.overlay && (voice || any)), meOn = on(opts.overlayMe && (voice || any));
    overlayOn = on(opts.overlayChat && (voice || any)); // room chat shows there, so it needs no popup
    const game = [on(opts.overlayGame && league) ? gameLine() : '', on(league) ? winText() : ''].filter(Boolean).join(' · '), cs = on(opts.overlayCs && league) ? csText() : '', aug = on(opts.overlayGame && league) ? augNow() : '';
    const laneBox = on(league) && !overlayEdit ? laneBoxNow() : null, lane = !laneBox && on(opts.overlayLane && league) ? laneLine() : '', tft = on(opts.overlayTft && tftPlaying()) ? tftSheet() : null, buy = on(league) ? buyNext() : null, board = boardNow();
    const practice = on(league && league.mode === 'PRACTICETOOL') ? [comboLine(), jgLine()].filter(Boolean) : [];
    // in voice swap, a talker shows as the player whose spot their voice comes from
    const shown = (p) => { const s = spotOf(p), q = s === p.slot ? p : s === slot ? null : slotted(s) || p; return q ? { name: nameOf(q), pic: picOf(q), team: teamOf(q) } : { name: 'Someone at your spot', pic: '', team: '' }; };
    const talkers = talk ? [...peers.values()].filter((p) => p.talking && p.out > 0.02).map(shown) : [], lines = overlayOn ? chats.filter((c) => now - c.at < 8000).map(({ name, text }) => ({ name, text })) : [];
    const anyHas = any && !overlayEdit && (talkers.length > 0 || lines.length > 0); // friends talking or writing, not your own voice
    const visible = (any && !overlayEdit ? anyHas : talk || meOn || overlayOn) || !!game || !!cs || !!aug || !!lane || !!laneBox || !!tft || !!buy || !!board || practice.length > 0;
    const said = callNow(), call = overlayEdit || overlayHide ? null : said; // the line at the top: the whole screen all game (board: true), so the window stays put
    const ghosts = overlayEdit || overlayHide ? null : ghostRows(), after = overlayEdit || overlayHide ? null : afterNow(), tips = overlayEdit || overlayHide ? null : deadTips(), vote = overlayEdit || overlayHide ? null : votePop();
    const cards = overlayEdit || overlayHide ? null : tftAugCards();
    const strip = overlayHide ? null : stripRows();
    const gank = overlayHide ? null : overlayEdit ? (opts.gankClock && { t: 'Safe 12 s' }) || null : gankNow(), sq = share && share.sq;
    const mayCards = overlayEdit || overlayHide ? null : mayhemAugCards();
    const screen = overlayEdit || overlayHide || !cam || !cam.img || now - cam.at > 2000 ? null : { name: nameOf(cam.p), img: cam.img }; // a teammate's, while it keeps coming
    // the whole screen also for the other team off your minimap, the card after a game, what to buy, the tips and a
    // teammate's screen while you're dead, the chance to win in a surrender vote (left of League's box, the same top),
    // TFT ratings and Mayhem's independent full-screen card layer, and parts with places of their own
    const full = !overlayEdit && boardOk() && (call !== null || !!ghosts || !!gank || !!strip || !!after || !!tips || !!buy || !!screen || !!vote || !!cards || !!mayCards || (visible && Object.keys(opts.overlayParts).length > 0));
    const V = CameraBox.VOTE, voteAt = vote && { vote: { x: 0.995 - (1600 - V.x) / 1200 / share.wide, y: V.y / 1200, ax: 'r', ay: 't' } };
    let s = !visible && !full ? { visible: false } : {
      visible: true, pos: opts.overlayPos, scale: opts.overlayScale, box: opts.overlayBox, edit: overlayEdit, opacity: opts.overlayOpacity, game, cs, aug, lane, laneBox, tft, practice, board: board || (full ? true : null), call: call || '', callPics: call && callCur && callCur.text === call ? callCur.pics : null, calls: call && callCur && callCur.text === call ? callUp.map((c) => ({ text: c.text, pics: c.pics })) : null, theme: look.dark ? look : null,
      prog: !!(board && typeof board === 'object') || !!(after && after.board) || !!strip || !!buy, // the mouse reaches the overlay for the stats' boxes, the Scoreboard button (app 1.46) and the enemy spell strip (What's new 188)
      parts: boardOk() ? { ...ovSpots(), ...voteAt, ...(!opts.overlayParts.gank && sq && share.fh && { gank: { x: sq.x / share.fw, y: sq.y / share.fh, ax: 'r', ay: 't' } }) } : null, ghosts, // the gank clock left of League's minimap's top left corner (above it are League's teammate portraits), till it's moved
      gank: gank && gank.t ? { t: gank.t, red: !!gank.red } : null, reach: gank && gank.reach, strip, mates: strip ? mateRows() : null, flashAsk: strip ? flashAsk() : null, after, tips, buy, screen, vote, cards, mayhemCards: mayCards,
      toasts: on(opts.overlayToasts) ? toasts.filter((t) => now - t.at < 5000).map((t) => t.text) : [],
      ...(meOn && { muted, ptt: !!keys.ptt, talking: myTalking(), hear: fresh(me) ? hearMe() : null, fx: [...new Set(fxNow.map((n) => FX[n].name))] }),
      ...(any && { any: true }),
      ...(talk && {
        talkers,
        swapIn: swapOn() && sw.next - now <= 10000 ? Math.max(1, Math.ceil((sw.next - now) / 1000)) : 0,
      }),
      ...(overlayOn && { chat: lines }),
    };
    clearTimeout(anyT);
    if (anyHas) { anyLast = s; anyAt = now; }
    else if (any && !s.visible && anyLast && now - anyAt < 1000) { s = { ...anyLast, fade: true }; anyT = setTimeout(pushOverlay, 1020 - (now - anyAt)); }
    else anyLast = null;
    if (anyHas && lines.length) anyT = setTimeout(pushOverlay, 8050 - (now - Math.min(...chats.filter((c) => now - c.at < 8000).map((c) => c.at)))); // a line's 8 s are up
    const j = JSON.stringify(s);
    if (j !== overlayWas) { overlayWas = j; client.overlay(s); }
  }
  // a held key repeats (Windows sends the shortcut again ~0.5 s in, then fast), which flipped the overlay twice and
  // looked like nothing happened: presses within 0.6 s of the last one count as the same press
  const keyAt = {}, repeated = (k) => { const t = performance.now(), again = t - (keyAt[k] ?? -Infinity) < 600; keyAt[k] = t; return again; };
  function toggleOverlay() {
    if (repeated('overlay')) return;
    // without a working key for everyone's rank (an app before 1.49, or that key off) this one still shows it first
    if (!keysOk.board && !overlayHide && !boardNow() && boardCan()) { boardKey = true; boardOff = false; notify(`Everyone’s rank is on the overlay.${keys.overlay ? ` ${keys.overlay} again hides the overlay.` : ''}`, true); }
    else {
      overlayHide = !overlayHide;
      boardKey = false;
      notify(overlayHide ? `Overlay hidden.${keys.overlay ? ` ${keys.overlay} brings it back.` : ''}` : 'Overlay back on.', true);
    }
    pushOverlay();
  }
  // everyone's rank on its own key (Alt+X, Rayan 2026-11-20): on or off in a game and over the loading screen; showing
  // it brings back an overlay hidden by the overlay key. Nothing outside a game, as the key is read in every app.
  function toggleBoard() {
    if (repeated('board') || !boardCan()) return;
    const on = !!boardNow();
    boardKey = !on && !(loadingNow() && opts.overlayBoard); // the loading screen shows it by itself: brought back there, it doesn't stay on in the game
    boardOff = on;
    overlayHide = boardAway = false;
    notify(on ? `Everyone’s rank hidden.${keys.board ? ` ${keys.board} brings it back.` : ''}` : `Everyone’s rank is on the overlay.${keys.board ? ` ${keys.board} again hides it.` : ''}`, true);
    pushOverlay();
  }
  // Everyone's rank on the overlay (app 1.10), like Porofessor: over League's loading screen (the Overlay page) and
  // in a game when the overlay shortcut asks for it. Your team on the left in the top half and theirs in the bottom
  // half, each with their rank, their record on their champion and tags; and on the loading screen, the tips for your
  // lane. From scouting (League's client), so not while scouting is off.
  const boardOk = () => !!client && !!client.version && !newer('1.10.0', client.version);
  const loadingNow = () => lcuOn() && PHASES[lcu] === 'loading' && !(league && league.t >= 1); // League's clock starts once everyone has loaded
  const boardRows = () => { const r = liveList(); return r.length >= 2 && r.length <= 10 && r.every((p) => p.champ) ? r : []; }; // not Practice Tool, Arena or TFT
  const boardCan = () => boardOk() && opts.scout && boardRows().length > 0;
  const DUO = { BOTTOM: 'UTILITY', UTILITY: 'BOTTOM' }; // an ADC's lane partner is a support, and a support's an ADC
  function myLane(rows) { // you in this game, their champion in your lane and, in the bottom lane, their other one (duo), by League's positions
    const me = rows.find((p) => p.me), them = rows.filter((p) => !p.ally).map((p) => ({ c: p.champ, pos: p.pos }));
    return me && POS[me.pos] ? { me, foe: laneFoe(me.pos, them), duo: DUO[me.pos] ? laneFoe(DUO[me.pos], them) : 0 } : null;
  }
  function boardNow() {
    if (overlayEdit || overlayHide || boardOff || boardAway || !(boardKey || PHASES[lcu] === 'loading')) return null; // first: nothing below is set up yet while the page starts
    const loading = loadingNow() && opts.overlayBoard;
    if (!(loading || boardKey) || !boardCan()) return null;
    const rows = boardRows(), lane = myLane(rows), order = Object.keys(POS), byPos = (a, b) => order.indexOf(a.pos) - order.indexOf(b.pos); // top to support, League's order
    premade = findPremades(rows);
    // everyone's skin and spells from League's gameflow session, by puuid, else name, else champion (What's new 166);
    // a player it doesn't list gets the base art and no spells
    const sel = (gfs && gfs.gameData && Array.isArray(gfs.gameData.playerChampionSelections) ? gfs.gameData.playerChampionSelections : []).filter((x) => x && typeof x === 'object');
    const selOf = (p) => sel.find((x) => p.puuid && x.puuid === p.puuid) || sel.find((x) => x.summonerInternalName && sameName(String(x.summonerInternalName), p.name)) || sel.find((x) => +x.championId === p.champ) || {};
    const weak = loading ? weakSide(rows) : null;
    const card = (p) => {
      const c = champOf(p.champ), s = p.puuid ? scoutData.get(p.puuid) : null, rk = s && [s.ranked.RANKED_SOLO_5x5, s.ranked.RANKED_FLEX_SR].find((q) => q && TIERS.includes(q.tier));
      const on = s && s.games ? s.games.filter((x) => x.champ === p.champ) : [], m = s && s.mastery.find((x) => x.championId === p.champ), x = selOf(p);
      const ru = runes && p.puuid && runes.get(p.puuid);
      return {
        name: p.name.split('#')[0] || 'A player', id: riotIdOk(p.name) ? p.name : '', ch: c ? c.name : '', pic: champImg(p.champ), me: !!p.me, ally: !!p.ally, lane: !p.ally && !!lane && (lane.foe === p.champ || lane.duo === p.champ),
        art: c ? `${DD}/cdn/img/champion/loading/${c.id}_${+x.selectedSkinIndex > 0 ? x.selectedSkinIndex | 0 : 0}.jpg` : '', spells: [x.spell1Id, x.spell2Id].map(spellPic).filter(Boolean), runes: ru ? ru.map(runeIcon) : [],
        rank: !s ? (p.puuid ? 'Looking up…' : '') : rk ? (rk === s.ranked.RANKED_SOLO_5x5 ? '' : 'Flex: ') + rankText(rk) : 'Unranked', tc: rk ? TIER_C[TIERS.indexOf(rk.tier)] : '', emb: rk ? emblems[rk.tier] || '' : '',
        on: s && s.games ? [on.length, on.filter((x) => x.win).length, m ? m.championLevel | 0 : 0] : null, // this champion in the last 20 and its mastery level
        stats: s ? cardStats(s, p) : null, tags: keyTags([...(avoidOf(p) ? [['bad', 'On your avoid list']] : []), ...(s && s.games ? tagsOf(s, p.champ, p) : [])], 2), mp: s && riotIdOk(p.name) ? miniOf(s, p.name, rk) : null,
        ...(weak && weak.ps.includes(p) && { weak: true }), // their weak side's cards (What's new 235)
      };
    };
    const lb = lobbyNow(rows), mineT = (rows.find((p) => p.ally) || {}).team, runes = boardRunes(); // each row's line: its average rank in its color, and which is favored
    skinsSoon(rows.map((p) => p.name).filter(riotIdOk));
    const avg = (t, fav) => [t, TIER_C[TIERS.findIndex((x) => t.toUpperCase().startsWith(x))] || '', fav];
    const tips = loading && lane && (lane.foe || lane.duo) ? tipsFor(lane.me.champ, lane.foe, lane.me.pos, lane.duo) : null; // the overlay draws the title and lines (vs is the Game page's)
    return { load: !!loading, dd: ddVersion ? `${DD}/cdn/${ddVersion}` : '', side: mineT === 'CHAOS' ? 'red' : 'blue',
      us: rows.filter((p) => p.ally).sort(byPos).map(card), them: rows.filter((p) => !p.ally).sort(byPos).map(card),
      heads: lb ? [avg(lb.us, lb.fav > 0), avg(lb.them, lb.fav < 0)] : null, bg: boardBgNow(), items: loading ? null : boardItems(rows),
      tips: tips && { title: tips.title, lines: tips.lines }, ...(weak && { weak: { lane: weak.lane, why: weak.why } }), ...(loading && { plan: planLine(rows), goal: coachGoal(rows) }) };
  }
  // the Game plan's line on the loading screen (What's new 244), between your team and the matchup line: [[icon, words, picture]]
  function planLine(rows) {
    const gp = planNow(rows.filter((p) => p.ally).map((p) => ({ u: p.me ? me0.puuid : p.puuid || '', c: p.champ | 0 })));
    return gp ? gp.parts.map((p) => [p.c ? '' : p.i, p.line, p.c ? champImg(p.c) : '']) : null;
  }
  // Their weak side (What's new 235): each of their lanes (bot: the ADC and support together) scored from its players'
  // last 10 games, less 15 points for each First time on, Autofill or Rusty tag; named only once everyone's games are
  // in and one lane is 15 points or more below the next. ponytail: 15 points a tag is a guess, tune it from real games
  function weakSide(rows) {
    const LN = { TOP: 'top', JUNGLE: 'jungle', MIDDLE: 'mid', BOTTOM: 'bot', UTILITY: 'bot' }, by = {};
    for (const p of rows.filter((x) => !x.ally)) {
      const s = p.puuid ? scoutData.get(p.puuid) : null, g = s && s.games ? s.games.slice(0, 10) : null, l = LN[p.pos];
      if (!l || !g || g.length < 5) return null;
      const w = g.filter((x) => x.win).length, t = tagsOf(s, p.champ, p).map(([, x]) => x), ch = champName(p.champ);
      const why = [t.some((x) => /^First time on/.test(x)) && `is new to ${ch}`, t.some((x) => /^Autofill/.test(x)) && 'is on Autofill', t.some((x) => /^Rusty on/.test(x)) && `is rusty on ${ch}`].filter(Boolean);
      (by[l] ||= []).push({ p, w, n: g.length, why, score: w / g.length - 0.15 * why.length });
    }
    const lanes = Object.entries(by).map(([lane, ps]) => ({ lane, ps: ps.sort((a, b) => a.score - b.score), score: avgOf(ps.map((x) => x.score)) })).sort((a, b) => a.score - b.score);
    if (lanes.length < 2 || lanes[1].score - lanes[0].score < 0.15) return null;
    const why = lanes[0].ps.map((x, i) => `${x.p.name.split('#')[0] || champName(x.p.champ)} won ${x.w} of ${i ? '' : 'the last '}${x.n}${x.why.length ? ` and ${x.why.join(' and ')}` : ''}.`).join(' ');
    return { lane: lanes[0].lane, why, ps: lanes[0].ps.map((x) => x.p) };
  }
  // the mini profile on a name (What's new 205, planned as 201): who they are, without what the card shows. other: the
  // Flex rank when the card shows Solo/Duo; last: the card's queue's last season [end, peak when higher]; the banner:
  // their Premade skin pick (/skins), else their top mastery champion's splash
  function miniOf(s, name, rk) {
    const solo = s.ranked.RANKED_SOLO_5x5, flex = s.ranked.RANKED_FLEX_SR, r3 = (r) => (r ? [rkName(r), emblems[r.tier] || '', TIER_C[TIERS.indexOf(r.tier)]] : null);
    const end = rk && rankFrom(rk.previousSeasonEndTier, rk.previousSeasonEndDivision), top = rk && rankFrom(rk.previousSeasonHighestTier, rk.previousSeasonHighestDivision);
    const ms = s.mastery.slice().sort((a, b) => b.championPoints - a.championPoints).slice(0, 3), pick = (friendSkin.get(name.toLowerCase()) || {}).id, art = pick && skinArt(pick), first = champOf(ms.length ? ms[0].championId : 0);
    return { tag: name.split('#')[1] || '', lvl: s.level | 0, icon: s.icon && ddVersion ? `${DD}/cdn/${ddVersion}/img/profileicon/${s.icon}.png` : '',
      ban: art ? art.src : first ? `${DD}/cdn/img/champion/splash/${first.id}_0.jpg` : '',
      other: rk && rk === solo && flex && TIERS.includes(flex.tier) ? [...r3(flex), flex.leaguePoints | 0, flex.wins | 0, flex.losses | 0] : null,
      last: end ? [r3(end), top && rkRating(top) > rkRating(end) ? r3(top) : null] : null,
      mastery: ms.map((x) => [(champOf(x.championId) || {}).id || '', x.championLevel | 0, x.championPoints | 0]).filter((x) => x[0]) };
  }
  // Premade skin picks for the board's minis: one /skins call for the Riot IDs not asked in 10 minutes (20 at most), into
  // the same map Profile uses, and the board again when a pick comes
  function skinsSoon(names) {
    const ask = names.filter((n) => { const f = friendSkin.get(n.toLowerCase()); return !f || Date.now() - f.at > 600000; }).slice(0, 20);
    if (!ask.length) return;
    for (const n of ask) friendSkin.set(n.toLowerCase(), { at: Date.now(), id: (friendSkin.get(n.toLowerCase()) || {}).id || 0 });
    fetch(`${serverUrl}/skins?riot=${ask.map(encodeURIComponent).join(',')}`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => {
      let got = false;
      for (const n of ask) { const k = n.toLowerCase(), id = j && Number.isInteger(j[k]) ? j[k] : 0; got ||= id !== friendSkin.get(k).id; friendSkin.set(k, { at: Date.now(), id }); }
      if (got) pushOverlay();
    });
  }
  // everyone's runes on the board (What's new 205): Riot's live game (spectator-v5 through our server) lists a game from
  // its loading screen, so it's asked from then on, once, then every minute until Riot has it, whatever else is on.
  // puuid -> [keystone, second tree]; null until then.
  let boardSpec = { id: 0, at: -Infinity, runes: null };
  function boardRunes() {
    const id = curGame && curGame.id;
    if (!id || !me0 || !myPlat) return null;
    if (boardSpec.id !== id) boardSpec = { id, at: -Infinity, runes: null };
    const s = boardSpec;
    runesSoon();
    if (!s.runes && performance.now() - s.at >= 60000) {
      s.at = performance.now();
      riotGet(myPlat, `/lol/spectator/v5/active-games/by-summoner/${me0.puuid}`).then((g) => {
        const ps = g && Array.isArray(g.participants) ? g.participants.filter(Boolean) : [];
        if (boardSpec !== s || !ps.some((x) => x.puuid === me0.puuid)) return;
        s.runes = new Map(ps.map((x) => [x.puuid, [((x.perks || {}).perkIds || [])[0] | 0, (x.perks || {}).perkSubStyle | 0]]));
        pushOverlay();
      }).catch(() => {});
    }
    return s.runes;
  }
  // The three stats on each card (What's new 167, as pictures in 174), as data the overlay draws its rings and boxes
  // from: the last 20 games (l20: each game's champion by Data Dragon id, result, queue, K/D/A, 6 item slots with 0 for
  // empty, how long ago), the roles in them (role: [position, games, wins], most played first; off when this game's
  // isn't the main one) and this season (sea: rank now and peak as [name, emblem, color], champions in the last 20 as
  // [id, games, wins]; last season and mastery are in the mini profile, What's new 205). null: no games (l20, role; why
  // says why: '' while League is still asked, What's new 224), or no ranked games and no history (sea). League gives no
  // per-champion record for a whole season, and Premade reads only other players' last 20 games, so the season's
  // champions come from those.
  const agoOf = (at) => { const h = Math.max(0, (Date.now() - at) / 36e5); return h < 24 ? `${Math.max(1, Math.round(h))}h` : h < 168 ? `${Math.round(h / 24)}d` : `${Math.round(h / 168)}w`; };
  function cardStats(s, p) {
    const g = s.games, out = { l20: null, role: null, sea: null, why: g === null ? 'Match history didn’t load' : g && !g.length ? 'No recent games' : '' }, id = (c) => (champOf(c) || {}).id || '';
    if (g && g.length) {
      const w = g.filter((x) => x.win).length, by = {};
      out.l20 = { w, l: g.length - w, games: g.map((x) => ({ c: id(x.champ), win: x.win, q: QUEUES[x.queue] || '', k: x.k, d: x.d, a: x.a, it: [...x.items, 0, 0, 0, 0, 0, 0].slice(0, 6), ago: agoOf(x.at) })) };
      for (const x of g) if (POS[x.lane]) { const r = (by[x.lane] ||= [0, 0]); r[0]++; r[1] += x.win; }
      const ro = Object.entries(by).sort((a, b) => b[1][0] - a[1][0]), main = ro.length ? ro[0][0] : '', off = !!main && !!POS[p.pos] && main !== p.pos;
      if (main) out.role = { pos: main, name: POS[main], off, now: POS[p.pos] ? p.pos : '', list: ro.map(([r, [k, w]]) => [r, k, w]) };
    }
    const q = [s.ranked.RANKED_SOLO_5x5, s.ranked.RANKED_FLEX_SR].find((x) => x && TIERS.includes(x.tier)), by = new Map(); // the card's rank; its record 0 until Riot's comes (riotRecord)
    for (const x of g || []) { const b = by.get(x.champ) || [0, 0]; b[0]++; b[1] += x.win; by.set(x.champ, b); }
    const rk = (r) => (r ? [rkName(r), emblems[r.tier] || '', TIER_C[TIERS.indexOf(r.tier)]] : null);
    if (q || (g && g.length)) out.sea = { w: q ? q.wins | 0 : 0, l: q ? q.losses | 0 : 0, now: rk(q), lp: q ? q.leaguePoints | 0 : 0,
      peak: q ? rk(rankFrom(q.highestTier, q.highestDivision)) : null,
      champs: [...by].sort((a, b) => b[1][0] - a[1][0]).slice(0, 5).map(([c, [k, w]]) => [id(c), k, w]).filter((x) => x[0]) };
    return out;
  }
  function moveOverlay(on) {
    overlayEdit = on;
    $('moveBtn').textContent = on ? 'Done' : 'Move it on my screen';
    $('moveBtn').classList.toggle('primary', on);
    pushOverlay();
  }
  $('moveBtn').addEventListener('click', () => moveOverlay(!overlayEdit));
  // The minimap reminder (the Overlay page), for new players: "Check your minimap" at the top of the screen for 2 s,
  // every 10 s in your first game with it and a second longer apart each game after, from 1:00 on Summoner's Rift; off
  // by itself after 20 games. It goes by League's clock alone, never by what happens in the game, so it's no help
  // Riot's rules bar. Needs app 1.10 for the whole screen. opts.mapNudge: false, or { n: games, room: the last one }.
  const NUDGE_GAMES = 20;
  function nudgeNow() { // null without the reminder this game, else whether it shows now
    const m = opts.mapNudge;
    if (!m || !league || !/^(CLASSIC|SWIFTPLAY)$/.test(league.mode) || !boardOk()) return null;
    if (m.room !== league.room) { // a new game: count it, or the last one is done
      if (m.n >= NUDGE_GAMES) {
        opts.mapNudge = $('optMapNudge').checked = false;
        setTimeout(() => notify(`That was ${NUDGE_GAMES} games with the minimap reminder, so it’s off now. Settings, Callouts turns it back on.`, true)); // not inside pushOverlay
      } else opts.mapNudge = { n: m.n + 1, room: league.room };
      saveOpts();
      return nudgeNow();
    }
    const t = gameNow();
    return t >= 60 && t % (9 + m.n) < 2;
  }
  $('optMapNudge').checked = !!opts.mapNudge;
  $('optMapNudge').addEventListener('change', (e) => { opts.mapNudge = e.target.checked && { n: 0, room: '' }; saveOpts(); pushOverlay(); ovDraw(); });
  // The other team on your minimap (the Overlay page's callouts and the list of who's off it), for new players learning
  // to watch it. Each frame their red-ringed icons are matched to their champions' Data Dragon pictures, closest first,
  // and where each one was last seen is kept: only from your minimap as your screen shows it, so never more than you
  // see. Their jungler showing up after 10 s out of sight: where (jgCall); coming toward you: a warning (gankCall);
  // anyone in your jungle (invadeCall); a laner you saw for 3 s gone for 10 s: "Zed missing from mid" (missCall).
  // share.foes: { room, list, inv (when someone was last in your jungle), gank (the last warning), jg1 (the side their
  // jungler was first seen on before 2:30, for the jungle clock) }; a foe: { name, id (Data Dragon), look, run (frames in
  // a row seen), from (in sight since), seen, at, trail (the last 2 s), zone, where, lane (the lane they were last in),
  // called (missing, said), d (deaths), dead (when they're back) }.
  const SR = /^(CLASSIC|SWIFTPLAY)$/;
  const foesOn = () => (opts.jgCall || opts.gankCall || opts.laneCall || opts.missCall || opts.invadeCall || opts.missList || opts.gankClock || opts.jgClock || (opts.flashAuto && opts.foeTimers)) && !!league && !!mine.team && SR.test(league.mode) && boardOk();
  function theirJungler() { // by League's positions, else by the jungle pet they carry
    // ponytail: jungle pets are items 1101 to 1103 (since 2024); if Riot renumbers them, only games with positions find them
    const pet = (league.players || []).find((p) => p.team !== mine.team && (p.items || []).some(([i]) => i >= 1101 && i <= 1103));
    const c = champOf((liveList().find((p) => !p.ally && p.pos === 'JUNGLE') || {}).champ) || champOf(pet && pet.champ);
    return c ? c.id : '';
  }
  const ZONES = { 'the top lane': 'top', 'the middle lane': 'mid', 'the bottom lane': 'bot' };
  function zoneOf(p) { // a spot on your minimap on the Rift, for your team: top, mid, bot, the river, your jungle, their base...
    const o = Terrain.onMinimap, z = placeOf({ x: ((p.x - o.x) / o.w) * MAP, y: (1 - (p.y - o.y) / o.h) * MAP }, mine.team === 'CHAOS' ? 200 : 100);
    return ZONES[z] || z;
  }
  // Named spots (What's new 181): camps, pits and scuttles in Riot's game units (the blue base bottom left); a callout
  // names the lane it's in, else the nearest spot within 900 units, else the area: top or bot river, a jungle's top or
  // bot half, or a base (What's new 232).
  // Camps on your half are "your", on theirs "their", never blue side or red side.
  const SPOTS = [['blue', 3821, 8101, 100], ['gromp', 2110, 8450, 100], ['wolves', 3780, 6443, 100], ['raptors', 6990, 5394, 100], ['red', 7765, 4020, 100], ['krugs', 8380, 2750, 100],
    ['blue', 11032, 6990, 200], ['gromp', 12703, 6443, 200], ['wolves', 11008, 8387, 200], ['raptors', 7852, 9471, 200], ['red', 7101, 10900, 200], ['krugs', 6317, 12146, 200],
    ['Dragon', 9866, 4414], ['Baron', 5007, 10471], ['bot scuttle', 10500, 5170], ['top scuttle', 4400, 9600]];
  const AREAS = { 'the top lane': 'top lane', 'the middle lane': 'mid lane', 'the bottom lane': 'bot lane' };
  function mapSpot(p) { // a spot on your minimap: { name: 'your red' or 'top river', at: true for a named spot, x, y in game units }
    const o = Terrain.onMinimap, x = ((p.x - o.x) / o.w) * MAP, y = (1 - (p.y - o.y) / o.h) * MAP;
    return { ...riftSpot(x, y, mine.team === 'CHAOS' ? 200 : 100), x, y };
  }
  function riftSpot(x, y, team) { // the same from game units (Riot's timeline), for team 100 or 200
    const z = placeOf({ x, y }, team), half = y > x ? 'top' : 'bot';
    if (AREAS[z]) return { name: AREAS[z], at: false }; // a lane, even by a camp's wall
    let best = null, bd = 900;
    for (const [n, sx, sy, side] of SPOTS) { const d = Math.hypot(x - sx, y - sy); if (d < bd) { bd = d; best = side ? `${side === team ? 'your' : 'their'} ${n}` : n; } }
    if (best) return { name: best, at: true };
    return { name: z === 'the river' ? `${half} river` : /jungle/.test(z) ? z.replace('jungle', `${half} jungle`) : z, at: false };
  }
  const spotSay = (sp) => `${sp.at ? 'at' : 'in'} ${sp.name}`; // "at your red", "in top river"
  // Callouts that check themselves (What's new 235): this game's jungler calls { t (game clock, s), id, name (the
  // spot), x, y }, in memory for the game report only; lpc-jgmiss: the spots that didn't match in the last 10 checked
  // games [{ g, m: [spot names] }]. A spot that missed 3 times or more there waits 2 s longer before its call.
  let jgLog = { g: '', list: [] };
  const jgSlow = () => { const n = {}; for (const x of load('lpc-jgmiss', [])) for (const m of x.m || []) n[m] = (n[m] || 0) + 1; return new Set(Object.keys(n).filter((k) => n[k] >= 3)); };
  const fountain = (team) => { const o = Terrain.onMinimap, [x, y] = team === 'CHAOS' ? [14340, 14390] : [530, 480]; return { x: (x / MAP) * o.w + o.x, y: (1 - y / MAP) * o.h + o.y }; }; // on your minimap
  const LANE_POS = { top: ['TOP'], mid: ['MIDDLE'], bot: ['BOTTOM', 'UTILITY'] };
  // a callout's pictures (What's new 181), drawn by overlay.html: f: their face (a red ring), a: your team's (a light
  // ring), d: a dead one (grey), s: a sign (pin, arrow, missing, eye, clock, flame, bug, drop; s!: in a red ring, theirs),
  // w: 1 to 3 words
  const foeFace = (id) => 'f:' + champImg(id), myFace = () => (league && league.me && champOf(league.me.champ) ? 'a:' + champImg(league.me.champ) : '');
  // how long a champion stays dead, in seconds: League's time for their level, longer each minute from 15:00 to half
  // again at 55:00 (wiki.leagueoflegends.com/en-us/Death)
  // ponytail: an estimate; the exact time needs the app to pass on each player's respawnTimer
  const DEATH = [10, 10, 12, 12, 14, 16, 20, 25, 28, 32.5, 35, 37.5, 40, 42.5, 45, 47.5, 50, 52.5];
  function deadFor(lvl, t) {
    const m = t / 60, more = m < 15 ? 0 : m < 30 ? (m - 15) * 0.0085 : m < 45 ? 0.1275 + (m - 30) * 0.006 : Math.min(0.5, 0.2175 + (m - 45) * 0.029);
    return DEATH[Math.min(18, Math.max(1, lvl | 0)) - 1] * (1 + more);
  }
  // the line's callouts waiting their turn (calls) and the ones showing (callUp, newest first, up to 3: What's new 181),
  // this game (callRoom); callCur is the newest of them
  let calls = [], callCur = null, callUp = [], callRoom = '';
  // pics: pictures the overlay shows instead of the words (a power spike's champion and item, or champion and level);
  // the words are still what's said out loud
  // sharp: its sound (What's new 182) is the sharp one, for ganks, 2 coming and invades
  function sayCall(text, pri, who, pics, sharp, ms, quiet) { // one waiting a champion, the most urgent: a gank 4, an invade 3, their jungler 2, a missing laner or a power spike 1, the coach 0
    if (league && callRoom !== league.room) { callRoom = league.room; calls = []; callCur = null; callUp = []; } // this game's first, so callNow keeps it (What's new 242)
    if (who && calls.some((c) => c.who === who && c.pri >= pri)) return;
    calls = calls.filter((c) => !who || c.who !== who).concat({ text, pri, who, pics: pics && pics.every(Boolean) ? pics : null, sharp: !!sharp, ms, quiet, at: performance.now() });
  }
  // Your jungler coming (What's new 240): while the lane box shows and the minimap reader runs for a callout, your team's
  // icons are matched to your jungler's face the way the enemies' are; when they walk toward you from more than 1,200
  // units away round the walls, the box says "Jarvan IV coming bot, about 6 s" (that walk at their speed). Quiet while
  // they're near you or walking off. Nothing out loud.
  // ponytail: a second icon search and a walking pass each time they move half a cell, only while the box shows
  let myJg = { room: '' };
  function seeMyJungler(s, now) {
    const L = laneRows(), j = L && league.players.find((p) => p.team === L.m.team && p !== L.m && posIn(p) === 'JUNGLE'), c = j && champOf(j.champ);
    if (!c || j.dead || !fresh(me)) return void (myJg.s = 0);
    if (myJg.room !== league.room || myJg.name !== j.name) {
      const x = (myJg = { room: league.room, name: j.name, id: c.id, look: null, trail: [], key: '', D: null, s: 0, at: 0 });
      picPixels(c.id).then((px) => { x.look = CameraBox.picLook(px, 128); }).catch(() => {});
    }
    if (!myJg.look) return;
    const n = s.sq.s, best = CameraBox.findIcons(s.px, n, false).map((i) => [CameraBox.lookDiff(CameraBox.iconLook(s.px, n, i.x, i.y), myJg.look), i]).filter(([d]) => d < CameraBox.PICK_LOOK).sort((a, b) => a[0] - b[0])[0];
    if (!best) return;
    const at = { x: best[1].x / n, y: best[1].y / n, t: now }, key = `${Math.round(at.x * 256)},${Math.round(at.y * 256)}`;
    myJg.trail = [...myJg.trail.filter((p) => now - p.t < 2000), at];
    if (myJg.key !== key) Object.assign(myJg, { key, D: Terrain.walk(at) });
    const o = myJg.trail[0], d = Terrain.walkTo(myJg.D, me), toward = Math.hypot(o.x - me.x, o.y - me.y) - Math.hypot(at.x - me.x, at.y - me.y);
    if (now - o.t < 600) return; // their own steps over half a second or more
    Object.assign(myJg, toward > 0.01 && d > 1200 && Number.isFinite(d) ? { s: d / speedOf(j, c), at: now } : { s: 0 });
  }
  function seeFoes(s) { // each minimap frame
    if (!foesOn()) return void (s.foes = null);
    const now = performance.now(), F = s.foes && s.foes.room === league.room ? s.foes : (s.foes = { room: league.room, list: [], inv: -Infinity, head: -Infinity, jg1: '' });
    seeMyJungler(s, now);
    for (const p of league.players || []) { // the other team, and who died since the last frame
      const c = p.team !== mine.team && champOf(p.champ);
      if (!c) continue;
      let f = F.list.find((x) => x.name === p.name);
      if (!f) {
        F.list.push((f = { name: p.name, id: c.id, look: null, run: 0, from: 0, seen: -Infinity, at: null, trail: [], zone: '', where: '', lane: '', called: false, missed: '', gankAt: -Infinity, shop: 0, items: null, d: p.d, dead: 0 }));
        picPixels(c.id).then((px) => { f.look = CameraBox.picLook(px, 128); }).catch(() => {});
      }
      if (p.d > f.d) Object.assign(f, { d: p.d, dead: now + (p.dead && p.respawn > 0 ? p.respawn : deadFor(p.lvl, gameNow())) * 1000, lane: '', called: false }); // League's own timer when the app passes it
      if (f.dead && (now >= f.dead || p.dead === false)) Object.assign(f, { dead: 0, seen: now, at: fountain(p.team), zone: 'their base', where: 'in their base' }); // back in their fountain, not where they died
      // a new item on League's scoreboard while out of sight: they went back to buy (What's new 182), so no missing call,
      // and their faded face moves to their fountain
      const its = (p.items || []).map(([i]) => i);
      if (f.items && !f.dead && f.seen > 0 && now - f.seen > 2000 && its.some((i) => !f.items.includes(i))) Object.assign(f, { called: true, shop: now, at: fountain(p.team) });
      f.items = its;
    }
    const n = s.sq.s, pairs = [], got = new Map(), used = new Set(), icons = CameraBox.findIcons(s.px, n, true);
    for (const i of icons) {
      const look = CameraBox.iconLook(s.px, n, i.x, i.y);
      for (const f of F.list) if (f.look) { const d = CameraBox.lookDiff(look, f.look); if (d < 40) pairs.push([d, f, i]); }
    }
    for (const [d, f, i] of pairs.sort((a, b) => a[0] - b[0])) if (d < CameraBox.PICK_LOOK && !got.has(f) && !used.has(i)) { got.set(f, i); used.add(i); }
    // likely them but not sure, so their faded face goes till they're seen for sure (What's new 258): a match not yet
    // twice in a row, or a red ring left over that looks most like them of those not matched (under 40: half under a
    // teammate's icon, under a ping) where they could have walked since. 932 right of the 936 that could be checked on
    // Rayan's 26-minute game. Only off, never moved: a ping can look like anyone.
    const near = new Set(got.keys()), took = new Set(used);
    for (const [, f, i] of pairs) if (!near.has(f) && !took.has(i) && !f.dead && (!f.at || Math.hypot(i.x / n - f.at.x, i.y / n - f.at.y) <= (CameraBox.PACE * (now - f.seen)) / 1000 + 2 * CameraBox.RING)) { near.add(f); took.add(i); }
    for (const f of near) f.ghostOff = true; // back on below once seen twice in a row
    for (const i of icons) if (!used.has(i)) for (const f of F.list) if (f.at && Math.hypot(i.x / n - f.at.x, i.y / n - f.at.y) < 1.5 * CameraBox.RING) f.ghostOff = true; // an icon under their faded face: gone, so the next frame reads it clean
    const jg = (F.jg = theirJungler() || F.jg || ''), you = fresh(me) && !mine.dead ? me : null; // kept for the game: a sold jungle pet doesn't make them a laner
    // ganks from anyone but your lane opponents (What's new 182): their jungler, and by League's positions anyone not in
    // your lane (bot and support count as one lane); without positions only their jungler
    const meP = meIn(), myPos = meP ? posIn(meP) : '', DUO = /^(BOTTOM|UTILITY)$/, coming = [];
    const ganker = (f) => { if (f.id === jg) return true; const q = (league.players || []).find((x) => x.name === f.name), pos = q ? posIn(q) : ''; return !!myPos && !!pos && pos !== myPos && !(DUO.test(myPos) && DUO.test(pos)); };
    for (const f of F.list) {
      const i = got.get(f);
      if (!i) { f.run = 0; continue; }
      if (++f.run < 2) continue; // twice in a row, so a passing likeness doesn't count
      const at = { x: i.x / n, y: i.y / n }, gap = now - f.seen;
      const back = gap > 1000 && f.missed; // called missing, now back on your minimap
      if (gap > 1000) Object.assign(f, { from: now, trail: [], called: false, shop: 0, jgPend: 0 });
      f.trail = [...f.trail.filter((p) => now - p.t < 2000), { ...at, t: now }];
      const o = f.trail[0], dx = at.x - o.x, dy = at.y - o.y, far = Math.hypot(dx, dy);
      f.zone = zoneOf(at);
      f.where = far > 0.02 ? `toward ${zoneOf({ x: at.x + (dx / far) * 0.1, y: at.y + (dy / far) * 0.1 })}` : `in ${f.zone}`; // heading 1,500 units on
      if (['top', 'mid', 'bot'].includes(f.zone)) f.lane = f.zone; else if (/base/.test(f.zone)) f.lane = '';
      Object.assign(f, { at, seen: now, dead: 0, ghostOff: false });
      if (back) { if (opts.missCall && f.zone === back) sayCall(`${champName(f.id)} back ${back}`, 1, f.name, [foeFace(f.id), 's:eye', 'w:back ' + back]); f.missed = ''; }
      if (opts.gankCall && you && ganker(f) && now - f.gankAt > 20000 && now - o.t >= 600 && zoneOf(you) !== 'your base') {
        // only their own steps count (you walking toward them isn't a gank), and mostly straight at you, not past you
        const is = Math.hypot(at.x - you.x, at.y - you.y), closer = is && (dx * (you.x - at.x) + dy * (you.y - at.y)) / is;
        if (is < 0.25 && closer > 0.015 && closer > 0.7 * far) coming.push(f); // 220+ units toward you, within 3,700
      }
      if (f.id !== jg) continue;
      const d = at.x + at.y - 1; // the mid lane runs corner to corner, the blue base bottom left
      if (!F.jg1 && gameNow() < 150) F.jg1 = d < 0 ? 'top' : 'bot';
      if (opts.jgCall && gap > 10000 && !/base/.test(f.zone)) f.jgPend = now + (jgSlow().has(mapSpot(at).name) ? 2000 : 0); // still in sight then: the call
      if (f.jgPend && now >= f.jgPend && !/base/.test(f.zone)) {
        const sp = mapSpot(at), g = curGame ? String(curGame.id) : '';
        f.jgPend = 0;
        sayCall(`${champName(f.id)} ${spotSay(sp)}`, 2, f.name, [foeFace(f.id), 's:pin', 'w:' + sp.name]);
        if (jgLog.g !== g) jgLog = { g, list: [] };
        if (g) jgLog.list.push({ t: gameNow(), id: f.id, name: sp.name, at: sp.at, x: sp.x, y: sp.y });
      }
      // their jungler walking toward a lane where a teammate's blue icon is, not yours (that's a gank), once every 20 s
      if (opts.laneCall && far > 0.02 && now - F.head > 20000) {
        const lane = zoneOf({ x: at.x + (dx / far) * 0.1, y: at.y + (dy / far) * 0.1 });
        if (['top', 'mid', 'bot'].includes(lane) && lane !== f.zone && !(you && zoneOf(you) === lane)
          && CameraBox.findIcons(s.px, n, false).some((i) => zoneOf({ x: i.x / n, y: i.y / n }) === lane)) {
          F.head = now;
          const mate = liveList().find((q) => q.ally && LANE_POS[lane].includes(q.pos));
          sayCall(`${champName(f.id)} heading ${lane}`, 2, f.name, [foeFace(f.id), 's:arrow', mate && champOf(mate.champ) ? 'a:' + champImg(mate.champ) : '', 'w:heading ' + lane].filter(Boolean));
        }
      }
    }
    for (const f of coming) { // two within 2 s: "2 coming"
      const two = F.list.find((x) => x !== f && now - x.gankAt < 2000);
      f.gankAt = now;
      if (two) sayCall(`${champName(two.id)} and ${champName(f.id)} heading your way`, 4, '', [foeFace(two.id), foeFace(f.id), 's:arrow', myFace(), 'w:2 coming'].filter(Boolean), true);
      else sayCall(`${champName(f.id)} heading your way`, 4, f.name, [foeFace(f.id), 's:arrow', myFace(), 'w:your way'].filter(Boolean), true);
    }
    const inv = F.list.filter((f) => !f.dead && now - f.seen < 1000 && f.zone === 'your jungle');
    if (opts.invadeCall && inv.length) {
      const sp = mapSpot(inv[0].at), names = inv.length > 2 ? `${inv.length} enemies` : inv.map((f) => champName(f.id)).join(' and ');
      if (now - F.inv > 20000) sayCall(`${names} ${spotSay(sp)}`, 3, inv.length > 1 ? '' : inv[0].name, [...inv.slice(0, 3).map((f) => foeFace(f.id)), 's:pin', 'w:' + sp.name], true);
      F.inv = now;
    }
    if (opts.missCall) for (const f of F.list) {
      if (f.id === jg || !f.lane || f.called || f.dead || now - f.seen < 10000 || f.seen - f.from < 3000) continue;
      f.called = true;
      f.missed = f.lane;
      sayCall(`${champName(f.id)} missing from ${f.lane}`, 1, f.name, [foeFace(f.id), 's:missing', 'w:missing ' + f.lane]);
    }
  }
  // a callout read out loud in one of the computer's own voices (Settings: opts.callVoice, '' for its usual one, 'girl'
  // for the first woman's voice it has, like Windows' Zira, or a voice's voiceURI); free and on the PC, nothing sent
  // ponytail: a woman's voice is known by its name; one not in GIRL is still in the list by name
  const GIRL = /female|woman|zira|hazel|susan|catherine|linda|heera|aria|jenny|sonia|libby|michelle|emma|ava\b|samantha|karen|moira|tessa|fiona|victoria|allison|serena|kate\b|eva\b|heather|natasha|clara|salli|joanna|kendra|kimberly|ivy/i;
  const enVoices = () => (window.speechSynthesis ? speechSynthesis.getVoices() : []).filter((v) => /^en/i.test(v.lang));
  function callVoice() {
    const all = enVoices(), k = opts.callVoice;
    if (k === 'girl') return all.find((v) => GIRL.test(v.name) && /en.US/i.test(v.lang)) || all.find((v) => GIRL.test(v.name)) || null;
    return (k && all.find((v) => v.voiceURI === k)) || null;
  }
  function speak(text, queue) { // queue: after what's being said (callouts up together), else it cuts it off
    if (!window.speechSynthesis) return;
    const voice = callVoice(), u = Object.assign(new SpeechSynthesisUtterance(text), { lang: voice ? voice.lang : 'en-US', rate: 1.1 });
    if (voice) u.voice = voice;
    else if (opts.callVoice === 'girl') u.pitch = 1.6; // no woman's voice on this PC: the usual one, higher
    if (!queue && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel(); // a try cuts the last one off
    speechSynthesis.speak(u);
  }
  function voiceList() { // the voices to pick from, once the computer has listed them
    const sel = $('optCallVoice'), had = [...sel.options].slice(2).map((o) => o.value).join();
    const all = enVoices();
    if (all.map((v) => v.voiceURI).join() !== had) sel.replaceChildren(...[...sel.options].slice(0, 2), ...all.map((v) => new Option(`${v.name.replace(/^Microsoft /, '').replace(/ - English.*| Online.*/, '')}${GIRL.test(v.name) ? ' (woman)' : ''}`, v.voiceURI)));
    sel.value = opts.callVoice;
    if (sel.value !== opts.callVoice) sel.value = ''; // a voice that's gone: the usual one until it's back
  }
  if (window.speechSynthesis) { voiceList(); speechSynthesis.addEventListener('voiceschanged', voiceList); }
  $('optCallVoice').addEventListener('change', (e) => { opts.callVoice = e.target.value; saveOpts(); speak('Jungler on topside'); });
  $('callVoiceTry').addEventListener('click', () => speak('Zed missing from mid'));
  $('optCallVol').value = opts.callVol;
  $('optCallVol').addEventListener('change', (e) => { opts.callVol = +e.target.value; saveOpts(); chime('soft', opts.callVol / 100); });
  $('callSoundTry').addEventListener('click', () => { chime('sharp', opts.callVol / 100); setTimeout(() => chime('soft', opts.callVol / 100), 500); });
  // the callouts that aren't from your minimap: power spikes, the coach and the jungle clock, on Summoner's Rift only (not
  // in ARAM: Mayhem, ARAM, URF or Arena, Rayan 2026-11-21)
  const callsOn = () => !!league && SR.test(league.mode) && boardOk() && (opts.spikeCall || opts.coach || opts.jgClock);
  // objective windows and Voidgrubs and Herald (What's new 182), on Summoner's Rift only too
  const objOn = () => !!league && boardOk() && SR.test(league.mode) && !!(opts.objCall || opts.grubCall);
  function callNow() { // the line at the top of the screen: null with no reminder or callouts this game, else what it says now, or ''
    const n = nudgeNow(), now = performance.now();
    if (!league || (n === null && !(share && share.foes) && !callsOn() && !objOn() && !laneRows() && !calls.length && !callUp.length)) return null; // What's new 242: or a friend's phrase, the fight check waiting
    if (callRoom !== league.room) { callRoom = league.room; calls = []; callCur = null; callUp = []; }
    // each for 3 s, up to 3 at once, newest on top, the most urgent first; one that waited 8 s is dropped, 4 s for where
    // someone is now (only while 3 are up)
    callUp = callUp.filter((c) => now - c.from <= (c.ms || 3000));
    calls = calls.filter((c) => now - c.at < (c.pri >= 2 ? 4000 : 8000)).sort((a, b) => b.pri - a.pri || a.at - b.at);
    while (callUp.length < 3 && calls.length) {
      const next = calls.shift();
      callUp.unshift({ text: next.text, pics: next.pics, ms: next.ms, from: now });
      if (overlayHide || overlayEdit) continue;
      const sound = opts.callSounds && !!next.pics; // a short sound, then the words (callouts with pictures: not the reminder or the coach's tips)
      if (sound) chime(next.sharp ? 'sharp' : 'soft', opts.callVol / 100);
      if (opts.speakCalls && !next.quiet) { if (sound) setTimeout(() => speak(next.text, true), 250); else speak(next.text, true); }
    }
    callCur = callUp[0] || null;
    return callCur ? callCur.text : n ? 'Check your minimap' : '';
  }
  // Faded faces (What's new 181): each enemy you lost sight of stays on League's minimap where you last saw them, with
  // the seconds since, till seen again, dead, or 45 s on. The overlay is in your shared screen, so the reader sees them
  // too: they're grey, a third see-through with a grey ring, never red (an enemy back on that spot still shows a red
  // ring through one), and one goes as soon as an icon the reader can't match shows under it, or a red ring that's
  // likely them shows anywhere (ghostOff, seeFoes).
  // For the overlay: [{ pic, x, y (its centre, 0-1 of the screen), d (across, 0-1 of the screen's height), s (seconds) }]
  function ghostRows() {
    const F = share && share.foes, sq = share && share.sq, now = performance.now();
    if (!opts.missList || !F || !sq || !share.fh) return null;
    const out = F.list.filter((f) => f.at && !f.dead && !f.ghostOff && now - f.seen > 2000 && now - (f.shop || f.seen) <= 45000).map((f) => ({ pic: champImg(f.id),
      x: (sq.x + f.at.x * sq.s) / share.fw, y: (sq.y + f.at.y * sq.s) / share.fh, d: (2 * CameraBox.RING * sq.s) / share.fh, s: f.shop ? 'shop' : Math.floor((now - f.seen) / 1000) })); // shop: gone back to buy
    return out.length ? out : null;
  }
  // The gank clock (What's new 237): when their jungler (theirJungler) drops off your minimap, the soonest they could walk
  // to you round the walls (Terrain.walk from their last spot, once per spot, read at yours each time), at their move
  // speed (Data Dragon's base plus boots' and items' flat speed), 400 units sooner while their Flash is up (no Flash timer
  // running on the strip, unless League shows them without Flash). It counts down, red under 5 s, "Could be here" for
  // 5 s at 0, then nothing till they're seen and lost again. Before they're first seen it counts from their fountain at
  // 0:00, after an item bought out of sight from their fountain then (their faded face moves there too). Nothing while
  // they're on your minimap or dead, or you're dead. With faded faces on, theirs gets an outline of everywhere they
  // could have walked since, up to 20 s.
  // ponytail: walls only (a 2022 Rift); not Ghost, Homeguard, dashes or percent speed, and not your team's vision (later,
  // from the minimap's dark parts)
  let gkPass = { key: '', D: null, cut: '', d: '' };
  const speedOf = (p, c) => ((c.stats && c.stats.movespeed) || 340) + (p.items || []).reduce((n, [i]) => n + ((ddItems && ddItems[i] && ddItems[i].ms) || 0), 0); // their move speed with boots and items
  function flashOf(p, c) { // an enemy's Flash: { has (unless League or Riot's live game shows them without it), end (game s, while its timer runs on the strip, else 0) }
    const live = Array.isArray(p.spells) && p.spells.map(spellId).filter(Boolean), sp = live && live.length === 2 ? live : ((gameSpec.room === league.room && gameSpec.foes.get(+c.key)) || {}).spells; // as the strip reads them
    const t = foeT.room === league.room && foeT.list.find((x) => x.k === 'flash:' + c.id && x.end > gameNow());
    return { has: !sp || sp.includes(4), end: t ? t.end : 0 };
  }
  function gankNow() { // { t: 'Safe 12 s' or 'Could be here', red, reach: { x, y, w, h (the map on the screen, 0-1), d (an SVG path, 0 to 128) } } or null
    const F = share && share.foes, sq = share && share.sq, now = performance.now();
    if (!opts.gankClock || !F || !F.jg || !sq || !share.fh || mine.dead) return null;
    const f = F.list.find((x) => x.id === F.jg), p = f && (league.players || []).find((q) => q.name === f.name), c = p && champOf(p.champ);
    if (!c || f.dead || now - f.seen < 1000) return null;
    const at = f.at || fountain(p.team), from = f.at ? f.shop || f.seen : now - gameNow() * 1000, gone = (now - from) / 1000, key = `${at.x},${at.y}`;
    if (gkPass.key !== key) gkPass = { key, D: Terrain.walk(at), cut: '', d: '' };
    const speed = speedOf(p, c);
    let reach = null;
    if (opts.missList && f.at && !f.ghostOff && now - f.seen > 2000 && gone <= 45) { // with their faded face, redrawn each second
      const cut = Math.round(speed * Math.min(20, Math.floor(gone)));
      if (gkPass.cut !== cut) Object.assign(gkPass, { cut, d: Terrain.outline(gkPass.D, cut) });
      const o = Terrain.onMinimap;
      if (gkPass.d) reach = { x: (sq.x + o.x * sq.s) / share.fw, y: (sq.y + o.y * sq.s) / share.fh, w: (o.w * sq.s) / share.fw, h: (o.h * sq.s) / share.fh, d: gkPass.d };
    }
    if (!fresh(me)) return reach && { t: '', reach };
    const fo = flashOf(p, c), flash = fo.has && !fo.end;
    const left = (Terrain.walkTo(gkPass.D, me) - (flash ? 400 : 0)) / speed - gone;
    if (!Number.isFinite(left) || left <= -5) return reach && { t: '', reach };
    return left > 0 ? { t: `Safe ${Math.ceil(left)} s`, red: Math.ceil(left) < 5, reach } : { t: 'Could be here', red: true, reach };
  }
  // the minimap read for the callouts: the app shares the screen Settings picks by itself in a Summoner's Rift game (in
  // any game in a room when you let teammates watch your screen), and stops once the game ends if it started it; it
  // tries again 30 s after a share that didn't start. Out of a game the auto share is your main screen (no minimap to
  // read). In a game it reads the minimap when it's on League's screen, in place (readShare: friends don't reconnect).
  // It moves to League's screen when a game starts, and back to the main screen when it ends, only with League mode
  // on or outside a room; with League mode off it stays on its screen.
  let autoShareAt = -Infinity;
  let shareOff = ''; // the game or room you stopped sharing in yourself: not shared again until the next one
  function autoShare() {
    const at = league ? league.room : peer ? room : ''; // a game, else the room you're in
    if (share && share.auto && !at) stopShare();
    // with Share my screen by itself (opts.autoShare, on) every game and every room you join is shared, from launch if
    // Premade opens mid-game; sharing reads the minimap and shows your screen to the room, it never joins one
    const old = !client || !client.captureSource, mode = league || old ? 'league' : 'general', free = !peer || rm.league, want = mode + free;
    const swap = !old && !!share && share.auto && share.want !== want; // what the auto share was last set for (want) changed
    if (!client || (share && !swap) || !(foesOn() || chatOn() || (opts.lendScreen && !!league && !!peer) || (opts.autoShare && !!at && at !== shareOff)) || performance.now() - autoShareAt < (swap ? 3000 : 30000)) return;
    autoShareAt = Infinity; // none again till this one is done
    const s = swap ? share : null;
    (old ? Promise.resolve([]) : client.screens()).then((l) => {
      const pick = (id) => (l.find((x) => x.id === id) || l.find((x) => x.main) || l[0] || {}).id || '', lol = pick(store.get('lpc-screen')); // League's, as client/main.js chosen() picks
      const to = s && !free ? s.src : mode === 'league' ? lol : pick(''), read = mode === 'league' && to === lol;
      if (s && share !== s) return null; // stopped meanwhile
      if (s && to === s.src) { readShare(s, read); return s; }
      return (read || to) && startShare(read ? 'league' : 'general', to).then(() => share !== s && share); // the old one still on: try again
    }).then((x) => { if (x && x === share) Object.assign(x, { auto: true, want }); })
      .finally(() => { autoShareAt = performance.now(); });
  }
  $('optJgCall').checked = !!opts.jgCall;
  $('optJgCall').addEventListener('change', (e) => { opts.jgCall = e.target.checked; saveOpts(); ovDraw(); });
