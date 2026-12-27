  // ---- the Overlay page's Where it sits: overlay.html in a frame the size of your screen, shrunk to fit, showing what each
  // part that's on looks like in a game (ovSample). A box over each part: drag it, or pick it and use the arrow keys
  // (Shift: further), to give that part a place of its own (opts.overlayParts, ovPlace); the rest's box moves the rest
  // (overlayBox). Size sizes the one picked when it has a place of its own, else the rest. The line at the top and the
  // card after a game have places of their own from the start (OV_SPOTS). Parts with places
  // of their own need the whole screen, so app 1.10.
  const OV_SPOTS = { call: { x: 0.5, y: 0.025, ax: 'c', ay: 't' }, strip: { x: 0.995, y: 0.72, ax: 'r', ay: 'b' }, after: { x: 0.5, y: 0.06, ax: 'c', ay: 't' },
    buy: { x: 0.99, y: 0.06, ax: 'r', ay: 't' }, tips: { x: 0.01, y: 0.5, ax: 'l', ay: 't' }, screen: { x: 0.99, y: 0.3, ax: 'r', ay: 't' }, // under League's score, under the rest
    gank: { x: 0.85, y: 0.733, ax: 'r', ay: 't' } }; // left of the minimap's top left corner (in a game, where the reader finds it)
  const OV_NAMES = { '': 'The rest', call: 'Callouts', game: 'Timers and gold', cs: 'CS and my lane', tft: 'TFT items', practice: 'Practice Tool', me: 'My mic', talk: 'Who’s talking', chat: 'Room chat', toasts: 'Popups', strip: 'Enemy spell strip', after: 'After the game',
    buy: 'What to buy', tips: 'Tips while dead', screen: 'Teammate’s screen', gank: 'Gank clock' };
  const ovSpots = () => ({ ...OV_SPOTS, ...opts.overlayParts });
  const ovFrame = $('ovFrame'), ovStage = $('ovStage'), ovView = document.querySelector('.view[data-view="settings"]'); // Settings, Overlay and Callouts (What's new 207)
  let ovFire = null, ovPick = '';
  window.ovPreview = { on: (name, fn) => { if (name === 'overlay') { ovFire = fn; ovDraw(); } }, overlayDone() {} }; // overlay.html, in the frame
  function ovSample() { // what each part that's on looks like in a game
    return {
      call: opts.mapNudge || opts.jgCall || opts.gankCall || opts.missCall || opts.invadeCall ? 'Zed missing from mid' : opts.spikeCall || opts.coach || opts.jgClock ? 'Zed is level 6' : '',
      game: [opts.overlayGame ? `Dragon 1:23 · Baron 12:00${opts.foeTimers ? ' · Zed Flash 4:12' : ''} · Kills 5–3 · Gold +1.2k` : '', opts.overlayWin ? 'Win chance 62%' : ''].filter(Boolean).join(' · '), cs: opts.overlayCs ? 'CS 64 · 7.1 a minute (usual 6.4)' : '', lane: opts.overlayLane ? 'vs Zed: CS +6 · gold +0.3k' : '',
      practice: [opts.combo && 'E · Q +0.21 · click +0.12 · R +0.30 = 0.63 s, best 0.58', jgRuns.length && 'Camp 3 at 2:16 · 2 s faster than your best'].filter(Boolean), // Practice Tool's, for those who use them
      talking: !!opts.overlayMe, hear: opts.overlayMe ? ['Sam', 'Kai'] : null, talkers: opts.overlay ? [{ name: 'Sam', pic: '', team: 'ally' }] : [],
      chat: opts.overlayChat ? [{ name: 'Kai', text: 'dragon in a minute?' }] : [],
      strip: opts.foeTimers ? ['Zed', 'Caitlyn'].map((c) => ({ name: c, pic: champImg(c), spells: [{ k: 'flash:' + c, icon: spellPic(4), name: 'Flash', left: c === 'Caitlyn' ? 254 : 0, by: '' }] })) : null, toasts: opts.overlayToasts ? ['Popups show here'] : [],
      after: opts.overlayAfter ? { title: 'Victory · Ahri', win: true, lines: ['+21 LP: Gold II · 45 LP', 'Score 82 · MVP', '2 clips saved'] } : null,
      tft: opts.overlayTft ? tftSheet() : null,
      buy: opts.overlayBuy ? { items: [[3157, ['Zed', 'Talon']], [4645, []], [3089, []]].map(([id, f]) => ({ name: itemName(id), pic: itemPic(id), why: '', of: '', faces: f.map(champImg) })), gold: 1180, left: 1650, ver: 'team', vers: ['wr', 'team'] } : null,
      tips: opts.deadTips ? { title: 'Ahri against Zed', lines: ['Your note: stay out of his shadow’s range at level 6', 'High elo: Ahri won 8 of 20 games against Zed. A hard matchup for Ahri.', 'Zed is a melee assassin with mostly physical damage, so armor helps against them.'] } : null,
      screen: opts.watchMates ? { name: 'Sam', img: '' } : null,
      gank: opts.gankClock ? { t: 'Safe 12 s' } : null,
    };
  }
  function ovDraw() {
    if (!ovFire || !ovStage.clientWidth) return; // only while Settings, Overlay shows
    const W = screen.width || 1920, H = screen.height || 1080, f = ovStage.clientWidth / W, s = ovSample();
    ovStage.style.aspectRatio = `${W} / ${H}`;
    Object.assign(ovFrame.style, { width: `${W}px`, height: `${H}px`, transform: `scale(${f})` });
    ovFire({ visible: true, board: boardOk() || null, pos: opts.overlayPos, scale: opts.overlayScale, box: opts.overlayBox, opacity: opts.overlayOpacity, theme: look.dark ? look : null, parts: ovSpots(), ...s });
    const doc = ovFrame.contentDocument, boxes = [['', doc.getElementById('main')], ...[...doc.querySelectorAll('[data-part]')].map((e) => [e.dataset.part, e])];
    const had = $('ovHandles').contains(document.activeElement) ? document.activeElement.dataset.part : null; // kept on the same part
    $('ovHandles').replaceChildren(...boxes.filter(([k]) => k !== 'call' || s.call).map(([k, e]) => {
      const r = e.getBoundingClientRect(), b = Object.assign(document.createElement('button'), { type: 'button', className: 'ovhandle' });
      b.dataset.part = k;
      b.setAttribute('aria-pressed', String(k === ovPick));
      b.setAttribute('aria-label', OV_NAMES[k] || k);
      Object.assign(b.style, { left: `${r.left * f}px`, top: `${r.top * f}px`, width: `${r.width * f}px`, height: `${r.height * f}px` });
      b.append(Object.assign(document.createElement('span'), { textContent: OV_NAMES[k] || k }));
      return b;
    }));
    const again = [...$('ovHandles').children].find((b) => b.dataset.part === had);
    if (again) again.focus();
    ovPicked(ovPick);
    ovHud();
  }
  // The HUD check (What's new 165): the sketch's score, abilities and minimap sized and placed as League's HUD settings
  // have them (HUD scale, minimap size, minimap side; read from League's client while this page shows, every 30 s at
  // most), and each overlay part over one of them in red, with a line saying what it covers
  let hud = null, hudAt = -Infinity;
  function ovHud() {
    presetShow();
    if (lcuOn() && performance.now() - hudAt > 30000) {
      hudAt = performance.now();
      lcuGet(GS).then((r) => { const h = r && r.HUD; hud = h && typeof h === 'object' && ['GlobalScale', 'MinimapScale', 'FlipMiniMap'].some((k) => k in h) ? h : null; ovDraw(); });
    }
    // ponytail: League's HUD scale (GlobalScale 0 to 1) and minimap size (MinimapScale, 1 as League starts) taken as
    // straight size factors around League's usual HUD; check a real screenshot at each end if the boxes look off
    const k = hud && Number.isFinite(+hud.GlobalScale) ? 0.6 + 0.8 * Math.min(1, Math.max(0, +hud.GlobalScale)) : 1, m = hud && Number.isFinite(+hud.MinimapScale) ? Math.min(2, Math.max(0.3, +hud.MinimapScale)) : 1;
    const [score, abil, map] = ['.ovscore', '.ovhud', '.ovmap'].map((q) => ovStage.querySelector(q));
    Object.assign(score.style, { width: `${24 * k}%`, height: `${4 * k}%` });
    Object.assign(abil.style, { left: `${50 - 17 * k}%`, right: `${50 - 17 * k}%`, height: `${13 * k}%` });
    Object.assign(map.style, { height: `${26 * m}%`, left: hud && hud.FlipMiniMap ? '0.4%' : '', right: hud && hud.FlipMiniMap ? 'auto' : '' });
    const sk = [[score, 'the score'], [abil, 'your abilities'], [map, 'the minimap']].map(([e, n]) => [e.getBoundingClientRect(), n]), lines = [];
    for (const b of $('ovHandles').children) {
      const r = b.getBoundingClientRect(), hit = sk.filter(([s]) => Math.min(r.right, s.right) - Math.max(r.left, s.left) > 2 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 2).map(([, n]) => n);
      b.toggleAttribute('data-covers', hit.length > 0);
      if (hit.length) lines.push(`${OV_NAMES[b.dataset.part] || b.dataset.part} covers ${andList(hit)}.`);
    }
    $('ovHudNote').textContent = [lines.join(' '), lcuOn() && hud ? '' : 'Couldn’t read League’s HUD settings, so the score, abilities and minimap are where League puts them at first.'].filter(Boolean).join(' ');
  }
  // Light, Full and Learning: each ticks its set of boxes in the Overlay page's cards (through each
  // box's own change, so everything follows), and stays pressed while the boxes match it. TFT, Mayhem, a teammate's
  // screen and Read them out loud stay as they are.
  const PRESET_BOXES = ['optOverlay', 'optOverlayMe', 'optOverlayChat', 'optOverlayGame', 'optOverlayCs', 'optOverlayLane', 'optOverlayBoard', 'optOverlayAfter', 'optDeadTips', 'optOverlayBuy', 'optOverlayWin', 'optOverlayToasts',
    'optMapNudge', 'optJgCall', 'optGankCall', 'optMissCall', 'optInvadeCall', 'optMissList', 'optFoeTimers', 'optSpikeCall', 'optCoach', 'optCoachNew', 'optJgClock', 'optLaneCall', 'optObjCall', 'optGrubCall'];
  const LIGHT = ['optOverlay', 'optOverlayMe', 'optOverlayToasts', 'optOverlayGame'];
  const PRESETS = { light: LIGHT, full: [...LIGHT, 'optOverlayChat', 'optOverlayCs', 'optOverlayLane', 'optOverlayBoard', 'optOverlayAfter', 'optOverlayBuy', 'optOverlayWin', 'optJgCall', 'optGankCall', 'optMissCall', 'optInvadeCall', 'optMissList', 'optFoeTimers', 'optSpikeCall', 'optJgClock', 'optLaneCall', 'optObjCall', 'optGrubCall'],
    learning: [...LIGHT, 'optOverlayBoard', 'optDeadTips', 'optOverlayBuy', 'optOverlayAfter', 'optMapNudge', 'optGankCall', 'optSpikeCall', 'optCoach', 'optCoachNew'] };
  const presetOn = (k) => PRESET_BOXES.every((id) => $(id).disabled || $(id).checked === PRESETS[k].includes(id));
  function presetShow() {
    for (const b of $('ovPresets').querySelectorAll('[data-preset]')) b.setAttribute('aria-pressed', String(presetOn(b.dataset.preset)));
    $('ovMix').hidden = Object.keys(PRESETS).some(presetOn);
  }
  for (const b of $('ovPresets').querySelectorAll('[data-preset]')) b.querySelector('small').textContent = `${PRESETS[b.dataset.preset].length} on`;
  $('ovPresets').addEventListener('click', (e) => {
    const b = e.target.closest('[data-preset]');
    if (!b) return;
    for (const id of PRESET_BOXES) {
      const x = $(id), want = PRESETS[b.dataset.preset].includes(id);
      if (!x.disabled && x.checked !== want) { x.checked = want; x.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    presetShow();
  });
  // What's new 171: each extra choice (data-when) shows only while one of its switches is on, the Minimap callouts
  // switch is on while any of its five is (it saves nothing of its own, and ticks or unticks all five through their own
  // change)
  const OV_MAP = ['optJgCall', 'optGankCall', 'optLaneCall', 'optMissCall', 'optInvadeCall'];
  function ovSync() {
    const map = OV_MAP.map($);
    Object.assign($('ovMapCalls'), { checked: map.some((x) => x.checked), disabled: map.every((x) => x.disabled) });
    for (const e of ovView.querySelectorAll('[data-when]')) e.hidden = !e.dataset.when.split(' ').some((id) => $(id).checked);
  }
  $('ovMapCalls').addEventListener('change', (e) => {
    const on = e.target.checked;
    for (const x of OV_MAP.map($)) if (!x.disabled && x.checked !== on) { x.checked = on; x.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  ovView.addEventListener('change', () => { presetShow(); ovSync(); });
  function ovPicked(k) {
    ovPick = k;
    for (const b of $('ovHandles').children) b.setAttribute('aria-pressed', String(b.dataset.part === k));
    $('ovBack').disabled = !opts.overlayParts[k];
    showScale();
  }
  // where a part's box (x, y, w, h: shares of the screen) puts it: hung from the corner or the middle of the edge
  // nearest it, so it grows away from the screen's edges; the rest's box is where its window goes
  function ovPlace(k, b) {
    const r = (v) => Math.round(clamp(v) * 1000) / 1000;
    if (!k) { opts.overlayBox = { x: r(b.x), y: r(b.y) }; opts.overlayPos = $('optPos').value = 'custom'; }
    else {
      const cx = b.x + b.w / 2, ax = cx < 0.4 ? 'l' : cx > 0.6 ? 'r' : 'c', ay = b.y + b.h / 2 < 0.5 ? 't' : 'b', was = ovSpots()[k];
      opts.overlayParts[k] = { x: r(ax === 'l' ? b.x : ax === 'r' ? b.x + b.w : cx), y: r(ay === 't' ? b.y : b.y + b.h), ax, ay, ...(was && was.k && { k: was.k }) };
    }
    saveOpts();
    pushOverlay();
    ovDraw();
  }
  $('ovHandles').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.ovhandle');
    if (!b || e.button !== 0) return;
    e.preventDefault();
    b.focus();
    ovPicked(b.dataset.part);
    b.setPointerCapture(e.pointerId);
    const W = ovStage.clientWidth, H = ovStage.clientHeight, x0 = b.offsetLeft - e.clientX, y0 = b.offsetTop - e.clientY;
    let moved = false;
    b.onpointermove = (m) => {
      moved = true;
      b.style.left = `${Math.min(Math.max(x0 + m.clientX, 0), W - b.offsetWidth)}px`;
      b.style.top = `${Math.min(Math.max(y0 + m.clientY, 0), H - b.offsetHeight)}px`;
    };
    b.onpointerup = b.onpointercancel = () => {
      b.onpointermove = b.onpointerup = b.onpointercancel = null;
      if (moved) ovPlace(b.dataset.part, { x: b.offsetLeft / W, y: b.offsetTop / H, w: b.offsetWidth / W, h: b.offsetHeight / H });
    };
  });
  $('ovHandles').addEventListener('keydown', (e) => {
    const b = e.target.closest('.ovhandle'), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!b || !d) return;
    e.preventDefault();
    const W = ovStage.clientWidth, H = ovStage.clientHeight, k = b.dataset.part, step = e.shiftKey ? 0.05 : 0.01, w = b.offsetWidth / W, h = b.offsetHeight / H;
    ovPicked(k);
    ovPlace(k, { x: Math.min(Math.max(b.offsetLeft / W + d[0] * step, 0), 1 - w), y: Math.min(Math.max(b.offsetTop / H + d[1] * step, 0), 1 - h), w, h });
  });
  $('ovBack').addEventListener('click', () => { delete opts.overlayParts[ovPick]; saveOpts(); pushOverlay(); ovDraw(); });
  $('ovReset').addEventListener('click', () => {
    Object.assign(opts, { overlayParts: {}, overlayPos: 'tl', overlayBox: null, overlayScale: 1 });
    $('optPos').value = 'tl';
    saveOpts();
    pushOverlay();
    ovDraw();
  });
  new ResizeObserver(() => ovDraw()).observe(ovStage);
  function ovOpen() { // Settings, Overlay
    $('ovNote').hidden = boardOk();
    $('ovNote').textContent = 'Your app shows the overlay in one box. Update it to place each part and use the callouts.';
    if (!ovFrame.getAttribute('src')) ovFrame.src = 'overlay.html';
    const c = champOf(topChamps(1)[0]); // your most played champion's splash behind the presets
    if (c) $('ovArt').src = `${DD}/cdn/img/champion/splash/${c.id}_0.jpg`;
    $('ovArt').hidden = !c;
    renderBoardBg();
    ovSync();
    ovDraw();
  }
  const showScale = () => { // the picked part's size when it has a place of its own, else the rest's
    const p = opts.overlayParts[ovPick] || OV_SPOTS[ovPick], k = (p && p.k) || opts.overlayScale;
    $('optScale').value = k;
    $('scaleOut').textContent = pct(k);
    $('ovWhat').textContent = p ? OV_NAMES[ovPick] : 'The rest';
  };
  showScale();
  $('optScale').addEventListener('input', (e) => {
    const p = opts.overlayParts[ovPick] || OV_SPOTS[ovPick];
    if (p) opts.overlayParts[ovPick] = { ...p, k: +e.target.value }; else opts.overlayScale = +e.target.value;
    saveOpts();
    showScale();
    pushOverlay();
    ovDraw();
  });
  const showOpacity = () => { $('opacityOut').textContent = opts.overlayOpacity >= 1 ? 'Solid' : pct(opts.overlayOpacity); };
  $('optOpacity').value = opts.overlayOpacity;
  showOpacity();
  $('optOpacity').addEventListener('input', (e) => { opts.overlayOpacity = +e.target.value; saveOpts(); showOpacity(); pushOverlay(); ovDraw(); });
  // App size (Settings > Look): the page zooms when you let go of the slider, as it would move under you while you drag
  const showZoom = () => { $('zoomOut').textContent = pct($('optZoom').value); };
  $('optZoom').value = opts.zoom;
  showZoom();
  $('optZoom').addEventListener('input', showZoom);
  $('optZoom').addEventListener('change', (e) => { opts.zoom = +e.target.value; saveOpts(); document.documentElement.style.setProperty('--zoom', opts.zoom); });
  if (client) client.on('overlay-moved', (m) => {
    if (m && m.done) return moveOverlay(false);
    if (m && m.prog) { // the Scoreboard button on the card over League's end screen: Premade in front, on the Game page
      if (m.prog.go === 'scoreboard') { if (client.front) client.front(); view('game', true); }
      if (m.prog.id === 'strip' && TIMER_K.test(m.prog.go)) startTimer(m.prog.go, true); // a click on the enemy strip (What's new 183)
      if (m.prog.id === 'flashAsk' && typeof m.prog.go === 'string') flashAsked(m.prog.go); // whose Flash it was (What's new 230)
      if (m.prog.id === 'buy' && league && /^(wr|team|mine)$/.test(m.prog.go)) { buyVer = { room: league.room, v: m.prog.go }; pushOverlay(); renderGame(); } // a version pill, on the strip or the panel (What's new 228); the Game page follows (239)
      if (m.prog.id === 'player' && riotIdOk(m.prog.go)) { boardAway = true; pushOverlay(); if (client.front) client.front(); view('profile', true); lookUp(m.prog.go); } // a name on everyone's rank (What's new 195)
      if (m.prog.id === 'size' && overlayEdit && Number.isFinite(m.prog.x)) { opts.overlayScale = Math.min(2, Math.max(0.7, m.prog.x)); saveOpts(); showScale(); pushOverlay(); ovDraw(); } // Move it's corner on the League screen (What's new 225)
      return;
    }
    if (!m || !Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
    opts.overlayBox = { x: clamp(m.x), y: clamp(m.y) };
    opts.overlayPos = $('optPos').value = 'custom';
    saveOpts();
    pushOverlay();
    ovDraw();
  });

  // ---- Discord status (Windows client): your profile shows you're in proximity chat, in a game or the lobby, with a
  // Join button for an open room. DISCORD_APP is the app's id from discord.com/developers.
  const DISCORD_APP = params.get('discord') || '';
  let discordWas = '';
  function pushDiscord() {
    if (!client || !client.discord || !DISCORD_APP) return;
    const n = peers.size + 1, champ = league && league.me && league.me.champName;
    const s = !opts.discord || !peer ? null : {
      clientId: DISCORD_APP,
      activity: {
        details: league ? 'In a game' + (champ ? ` as ${champ}` : '') : 'In the lobby',
        state: n > 1 ? 'In proximity voice chat' : 'Waiting for friends in voice chat',
        party: { id: 'lpc-' + room, size: [n, SLOTS] },
        timestamps: { start: Math.round(performance.timeOrigin + joinedAt) },
        assets: { large_image: new URL('icon-512.png', location.href).href, large_text: 'Premade' },
        ...(!roomKey && !GAME_ROOM.test(room) && { buttons: [{ label: 'Join voice chat', url: inviteLink() }] }),
      },
    };
    const j = JSON.stringify(s);
    if (j !== discordWas) { discordWas = j; client.discord(s); }
  }

  // ---- Compact went in What's new 212: a window an older page left as its strip (reloaded mid-game) gets its size back
  if (client && client.compact) client.compact(0);

  // ---- the game being played with friends in voice: their talk time for Room awards, and the MVP vote after it
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  // A game runs while League reports one or your minimap is tracked, and ends a minute after neither is true
  // (or when you leave the room). Games under a minute are tests, not games.
  let games = []; // the last game, for Last game's awards on Proximity voice (What's new 203: no voice game history)
  let game = null, idleAt = 0;
  function gameCheck() {
    if (league || fresh(me)) {
      idleAt = 0;
      if (!game) game = { start: Date.now(), t0: performance.now(), talk0: myTalk, players: new Map(), champ: '' };
      if (league && Array.isArray(league.players) && league.players.length) game.board = league.players;
      game.champ = mine.champ || game.champ;
      game.team = mine.team || game.team;
      for (const p of peers.values()) {
        if (!p.hello) continue;
        let e = game.players.get(nameOf(p));
        if (!e) game.players.set(nameOf(p), (e = { name: nameOf(p), champ: '', talk0: p.talk || 0, talk: 0 }));
        e.champ = p.champ || e.champ;
        e.team = p.team || e.team;
        e.talk = Math.max(0, (p.talk || 0) - e.talk0);
      }
    } else if (game) {
      idleAt = idleAt || performance.now();
      if (performance.now() - idleAt > 60000) { const g = game; endGame(idleAt); voteAfter(g, idleAt); }
    }
  }
  function endGame(endAt = performance.now(), shortest = 60000) {
    const g = game;
    game = null;
    idleAt = 0;
    if (!g || endAt - g.t0 < shortest) return;
    games = [{ at: g.start, ms: Math.round(endAt - g.t0), room, me: { name: myName || 'You', talk: +(myTalk - g.talk0).toFixed(1) }, players: [...g.players.values()].map((e) => ({ name: e.name, talk: +e.talk.toFixed(1) })),
      awards: roomAwards({ ms: endAt - g.t0, board: g.board, me: { name: myName || 'You', champ: g.champ, team: g.team, talk: myTalk - g.talk0 }, players: [...g.players.values()] }) }];
    if (games[0].awards.length) notify(`Room awards: ${games[0].awards.map(([t, n]) => `${t} ${n}`).join(', ')}.`);
    renderRoomGames();
  }
  // the host's page starts an MVP vote after a game of 5 minutes or more with friends in voice, among those who played
  function voteAfter(g, endAt) {
    if (g && endAt - g.t0 >= 300000) startVote([slot, ...[...peers.values()].filter((p) => p.hello && g.players.has(nameOf(p))).map((p) => p.slot)].sort((a, b) => a - b));
  }
  const MODES = { CLASSIC: "Summoner's Rift", ARAM: 'ARAM', KIWI: 'ARAM: Mayhem', PRACTICETOOL: 'Practice Tool', URF: 'URF', CHERRY: 'Arena' };

  // ---- sections: Room (the live map and player cards are on it), Players and Map (the same, full size), Stats, Settings
  let leaguePage = 'profile', premadePage = 'voice', railLol = null; // the pages the bottom button opens: the last of each list shown; which list shows
  // Aion 2's page loads in the background for those who play it (the tracker sets lpc-aion), so its boss warnings
  // (aionNotify) work without opening it; shown again, it asks for the latest
  const AION_URL = 'https://rayn16.github.io/aion2-tracker/?embed';
  window.aionNotify = (text) => { notify(String(text), true); if (client && client.notify) client.notify('Aion 2', String(text)); };
  if (store.get('lpc-aion')) setTimeout(() => { if (!$('aionFrame').getAttribute('src')) $('aionFrame').src = AION_URL; }, 5000);
