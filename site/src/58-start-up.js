  // ---- help tips open next to their "?"
  for (const b of document.querySelectorAll('.tip')) b.addEventListener('click', () => {
    for (const o of document.querySelectorAll('.tip')) o.style.anchorName = '';
    b.style.anchorName = '--tip';
  });

  // ---- the room's own buttons
  const inviteLink = () => ROOT + '#' + room + (roomKey ? '.' + roomKey : ''); // the normal page, also from the test version
  async function copyInvite() {
    if (PHONE && navigator.share) return navigator.share({ title: 'Premade', text: `Join my Premade room ${room.toUpperCase()}`, url: inviteLink() }).catch(() => {}); // the phone's own share sheet
    try { await navigator.clipboard.writeText(inviteLink()); notify('Invite link copied', true); } catch { say('Copy this link: ' + inviteLink()); }
  }
  $('copyBtn').addEventListener('click', copyInvite);
  if (PHONE && navigator.share) $('copyBtn').textContent = 'Share invite link';
  $('shareBtn').addEventListener('click', () => { if (share && share.mode === 'league') { shareOff = league ? league.room : room; stopShare(); } else if (!share) startShare('league'); });
  $('generalShareBtn').addEventListener('click', () => { if (share && share.mode === 'general') { shareOff = league ? league.room : room; stopShare(); } else if (!share) startShare('general'); });
  $('changeShareBtn').addEventListener('click', () => {
    if (!client) return startShare();
    openSet('league');
    $('screens').scrollIntoView({ block: 'center' });
    $('screens').querySelector('button')?.focus({ preventScroll: true });
  });
  const showRange = () => { $('rangeOut').textContent = `${range.toLocaleString('en-US')} units`; };
  $('range').value = range;
  $('range').addEventListener('input', (e) => { range = +e.target.value; store.set('lpc-range', range); showRange(); volumes(); });
  showRange();

  // ---- start
  $('name').value = myName;
  const [hashRoom, hashKey = ''] = location.hash.slice(1).split('.'); // an invite link: #room, or #room.password once it's locked
  $('code').value = cleanRoom(hashRoom).toUpperCase();
  $('key').value = cleanKey(hashKey);
  $('key').hidden = !hashKey;
  if (client) {
    client.on('league', onLeague);
    client.on('key', (k) => { if (k === 'mute') toggleMute(); else if (k === 'clip') saveClip('key'); else if (k === 'rec') toggleScreenRec(); else if (k === 'overlay') toggleOverlay(); else if (k === 'board') toggleBoard(); else if (k === 'ptt-down' || k === 'ptt-up') { if (k === 'ptt-down') pttSeen = performance.now(); pushTalk(k === 'ptt-down'); } else if (k === 'ally-down' || k === 'ally-up') allyCam = k === 'ally-down'; });
    client.useScreen(store.get('lpc-screen') || '');
    if (client.record) client.record(opts.record);
    // an app link (lolprox://join/<room>[.<password>], from "Open this room in the desktop app") brings you into that room
    client.on('join', async (code) => {
      const [r = '', k = ''] = String(code || '').split('.'), to = cleanRoom(r);
      if (!to) return;
      view('voice');
      if (room === to || joining) return;
      if (peer && !confirm(`Leave room ${room.toUpperCase()} and join ${to.toUpperCase()}?`)) return;
      leaveRoom();
      await joinRoom(to, false, k);
    });
  } else if (cleanRoom(hashRoom || '')) { // on the website, an invite link offers to open the room in the desktop app
    $('appLink').href = `lolprox://join/${cleanRoom(hashRoom)}${cleanKey(hashKey) ? '.' + cleanKey(hashKey) : ''}`;
    $('appLink').hidden = false;
  }
  applyKeys();
  renderPatch();
  checkWindow();
  renderAvoid();
  view((opts.justLeague || store.get('lpc-start') === 'profile') && !cleanRoom(hashRoom || '') ? 'profile' : 'voice'); // an invite link always opens Rooms; Just League opens on Profile
  document.documentElement.classList.add('booted');
  ddSoon(); // champion names early, as when Profile was the first page
  remoteCheck();
  // each second's jobs (positions go stale even when no message arrives); one that throws doesn't stop the ones after
  // it (the voices' fade is 4th), and says so once
  const TICK = [swapTick, applyFx, statusTick, volumes, trackCheck, gameCheck, gamesTick, autoPick, autoShare, pushDiscord, leagueTick, goldTick, clipsCheck, augTick, dpsTick, crumbTick, clipMoments, voiceCheck, micIdle, spawnTick, patchWatch, timerTick, flashTick, pingTick, spikeTick, objTick, fightTick, sqGoalTick, windowTick, coachTick, laneTick, jgClockTick, camTick, lendTick, seeTick, groupTick], tickErr = new Set();
  setInterval(() => { for (const f of TICK) try { f(); } catch (err) { if (!tickErr.has(f)) { tickErr.add(f); console.warn(`${f.name}:`, err); clog(`${f.name} failed: ${err.message}`); } } }, 1000);
  document.addEventListener('visibilitychange', render);
  addEventListener('resize', render);
  addEventListener('pagehide', () => { endGame(); if (peer) peer.destroy(); });
  if (!store.get('lpc-setup')) openSetup();

  // Test hooks for voice.e2e.js, only with ?debug in the address.
  if (params.has('debug')) window.lpc = {
    tags: (s, champ, p) => tagsOf({ ranked: {}, games: [], mastery: [], ...s }, champ, p), keyTags: (l, n) => keyTags(l, n),
    slot: () => slot,
    room: () => room,
    chessDraw: () => chDraw(),
    chessSounds: () => [...chPlayed],
    chessReplay: (g) => { const S = chReplay({ id: 'x', w: 'A', b: 'B', mode: 'normal', clock: 0, seed: 1, at: 0, ...g }, '', Infinity); return S && { over: S.over, board: S.board.join(), turn: S.turn, castle: S.castle, phase: S.phase, card: S.card, frozen: S.frozen, shields: S.shields, players: S.players, out: S.out, left: S.left, back: S.back, say: S.say, deck: S.deck.slice() }; },
    chess: () => chS && { ...chS, rnd: undefined, reps: undefined, deck: chS.deck.slice(-3), acts: chG.acts.length },
    lcDraw: () => lcDraw(),
    clipsDraw: () => renderClips(),
    vidLen: (n, len) => { vidPics[n] = ['', len]; renderVids(); }, // a match video's length, where the test app has no player to read it
    wt: () => wt && { ...wt, now: wtNow(), joined: wtJoined, player: !!wtP, loaded: wtLoaded, corner: $('wtBox').classList.contains('corner'), listening: !!wtAC },
    wtPick: (v, list) => wtPick(v, list || ''), // as the app's YouTube window sends a pick ('yt-pick')
    lcRules: LC,
    lcReplay: (g, from = '', n = Infinity) => { const S = lcReplay(g, from, n); return S && { ...S, r: undefined }; },
    lc: () => lcS && { ...lcS, r: undefined, deck: lcS.deck.length, acts: lcG.acts.length, id: lcG.id, names: lcG.names },
    phoneQuality,
    jungler: (r, tl) => junglerEl(r, tl),
    laneRep: (r, tl) => laneRepEl(r, tl), laneWeek: () => { renderLaneWeek(); return $('laneWeek'); }, curGame: (v) => { curGame = v; }, // What's new 241
    jgLog: (v) => { jgLog = v; }, // What's new 235: this game's jungler calls, as seeFoes keeps them
    dodgeSay, habits: (tl, pid) => habitsOf(tl, pid),
    coachFacts: (d, tl, id) => coachFacts(d, tl, id), coachWeek: (a, b) => coachWeek(a, b), coachStore: () => coachX, monOf: (t) => monOf(t), coachPick: () => coachPick(), coachClips: () => coachClips(), // What's new 246
    coachGoal: (rows) => coachGoal(rows), coachReport: (r, tl) => { const l = coachReportEls(r, tl); return l && l.map((e) => e.outerHTML).join(''); }, coachHeard: (x, u) => coachHeard(x, u), coachMsg: () => coachSent, // What's new 247
    plan: (gs, team) => planOf(gs, team), planStore: () => planX, planLine: (rows) => planLine(rows), planKeep: (id, ps) => planKeep(id, ps), planWords: (n, t, id, ev) => { const was = [curGame, league]; curGame = { id }; league = { events: ev || [] }; try { return planWords(n, t); } finally { [curGame, league] = was; } }, planReport: (r, tl) => { const e = planReportEl(r, tl); return e && e.outerHTML; },
    weakSide: (rows, data) => { for (const [k, v] of Object.entries(data)) scoutData.set(k, v); return weakSide(rows); },
    flash: () => ({ on: flashOn(), fl: fl && { lights: fl.lights.map(({ pic, ...x }) => x), ask: flashAsk(), slot: fl.f.flashSlot }, game: flashGame && flashGame.lights.map(({ pic, ...x }) => x) }),
    flashLight: (l, foes, boxes) => { if (fl) { if (foes && share) share.foes = { room: league.room, list: foes }; if (share) share.boxes = boxes || []; fl.caps.set(l.id, { x: 0, y: 0, cv: document.createElement('canvas') }); flashLight(l); } }, // a light as the finder says it, past the screen
    flashStop: () => flashStop(),
    chatMatch: (text, foes, team) => chatMatch(text, foes, team), chatRows: (d, W, H) => chatRows(d, W, H).map(({ y0, y1, x1, look }) => ({ y0, y1, x1, look })), chatInk: (src, l) => chatInk(src, l), // What's new 262
    chat: () => cp && { lines: cp.lines.map(({ pic, ...x }) => x), ocr: !!cp.ocr, s: cp.s === share }, chatStop: () => cp && chatStop(), chatPing: (m) => cp && chatPing(m),
    fight: () => ({ ...fight, said: [...fight.said] }), // What's new 243: the dots read, your R, the checks said
    readDots: (src, w, h, sq) => { readDots({ sq, dsq: sq }, src, w, h); return { dots: fight.dots, r: fight.r }; }, // a frame in place of the share // a voice phrase as heard (What's new 242: the shotcaller phrases)
    ultNow: () => { if (fl) fl.f.ultAt = performance.now(); }, // your R slot gone dark, as the finder sees it (What's new 242)
    flashFeed: async (urls) => { // recorded frames into the finder in place of the screen, 15 a second
      if (!fl) return false;
      fl.stop();
      fl.stop = () => {};
      const cv = Object.assign(document.createElement('canvas'), { width: FlashFinder.W, height: FlashFinder.H }), g = cv.getContext('2d');
      for (const u of urls) { const b = await createImageBitmap(await (await fetch(u)).blob()); const at = performance.now(); g.drawImage(b, 0, 0); flashFrame(cv, cv.width, cv.height); await new Promise((r) => setTimeout(r, Math.max(0, 66 - (performance.now() - at)))); }
      return true;
    },
    foes: () => (share && share.foes ? share.foes.list.map(({ name, id, seen, zone, where, lane, called, dead }) => ({ name, id, seen, zone, where, lane, called, dead })) : null),
    zone: (p) => zoneOf(p),
    me: () => ({ ...me, fresh: fresh(me), minimap: share && share.sq, icons: share && share.last ? share.last.icons : [], mine }),
    talk: () => ({ me: myTalk, heat: myHeat.reduce((a, b) => a + b, 0), peers: [...peers.values()].map((p) => p.talk || 0) }),
    peers: () => [...peers].map(([id, p]) => ({
      id, slot: p.slot, name: p.name, health: p.health, conns: p.conns.size, call: !!p.call, vol: p.vol, volume: p.out, muffle: p.muffle, pan: p.pan,
      far: p.far, bush: p.bush, talking: p.talking, user: p.user, champ: p.champ, team: p.team, dead: p.dead, face: !!p.face,
      fx: p.fx, range: p.range, ready: p.ready, scrambled: p.scrambled, spot: spotOf(p), shown: shownTalking(p), faded: !!p.faded,
      live: !!p.audio.srcObject && p.audio.srcObject.getAudioTracks().some((t) => t.readyState === 'live'),
    })),
    pending: () => pending.size,
    mode: () => rm,
    swap: () => ({ ...sw, on: swapOn(), left: sw.next - performance.now() }),
    swapSoon: (ms) => { sw.next = performance.now() + ms; sw.warned = false; },
    shuffleSpots,
    fx: () => ({ on: fxNow, mix: fxMix }),
    hearMe,
    ready: readyNow,
    features: () => FEATURES,
    // how strong each of the frequencies asked about comes out when an f Hz tone goes through the voice effects' pitch
    // shift (at ratio) or through Gibberish's scrambler
    tone: async (kind, f, ratio, freqs) => {
      const c = new OfflineAudioContext(1, 48000, 48000), o = c.createOscillator();
      await c.audioWorklet.addModule(WORKLETS);
      o.frequency.value = f;
      let out;
      if (kind === 'pitch') { out = new AudioWorkletNode(c, 'fx'); out.parameters.get('ratio').value = ratio; o.connect(out); }
      else { const s = scrambler(c); s.out.gain.value = 2.5; o.connect(s.in); out = s.out; }
      out.connect(c.destination);
      o.start();
      const d = (await c.startRendering()).getChannelData(0).subarray(12000);
      return freqs.map((g) => { let re = 0, im = 0; d.forEach((v, i) => { re += v * Math.cos((2 * Math.PI * g * i) / 48000); im += v * Math.sin((2 * Math.PI * g * i) / 48000); }); return (2 * Math.hypot(re, im)) / d.length; });
    },
    bitrate: async (id) => {
      const pc = peers.get(id).call.peerConnection, s = pc.getSenders().find((x) => x.track && x.track.kind === 'audio');
      let target = 0;
      (await pc.getStats()).forEach((r) => { if (r.type === 'outbound-rtp' && r.kind === 'audio') target = r.targetBitrate || 0; });
      const e = s.getParameters().encodings[0] || {};
      return { max: e.maxBitrate || 0, priority: e.networkPriority, target, mic: raw.getAudioTracks()[0].getSettings() };
    },
    key: () => roomKey,
    hide: () => hideTo, // the friends a hidden room is shared with, as this page knows them
    played: () => [...played],
    hurt: () => hurtLevel,
    denoise: async () => !!rn && !!(await rn.catch(() => null)),
    map: () => markers,
    micOn,
    league: onLeague,
    endGame: () => endGame(performance.now(), 0),
    games: () => games,
    inGame: () => (game ? [...game.players.keys()] : null), // who the game being played has seen in voice
    toasts: () => toasts.map((t) => t.text),
    winsMore, tierOf, numsAgain: () => { numNext = 0; numFiles.clear(); return numCheck(); },
    lcu: () => ({ phase: lcu, cs: !!cs, rc, curGame, runesNote, live: livePlayers.length, scouted: [...scoutData.keys()], me0, hist: myHist && myHist.length, remote: !!remote, phones: remoteConns.size, seen: [...remoteConns].filter((c) => c.seen).length }),
    profile: () => shownPro(), riotOn: () => riotOn,
    timers, teamGold, gameLine, remoteState, cutClip, makeReport, reports: () => reports, lpLog: () => lpLog,
    said: (t) => { voiceHeard(t, true); fired = false; }, askOf, answerOf, cooldown, jgSide, inhouse: () => [...inhouse().values()], customs: () => customs, fearless: () => ({ ...fs, used: usedUp() }), // a sentence Vosk heard; timers, coach and customs
    deadTips, buyNext, buyPlan, bestSet, boardItems: () => boardItems(boardRows()), nextBuy, winChance, cam: () => cam && { name: nameOf(cam.p), call: !!cam.call, img: !!cam.img }, lends: () => [...lends.keys()].map(nameOf), lendH: () => [...lends.values()].map((l) => l.h), lendSound: async () => { // the screen's sound to the first watcher
      const l = [...lends.values()][0], st = l && l.call.peerConnection && await l.call.peerConnection.getStats(), o = st && [...st.values()].find((r) => r.type === 'outbound-rtp' && r.kind === 'audio');
      return o ? { target: o.targetBitrate || 0, fmtp: (st.get(o.codecId) || {}).sdpFmtpLine || '' } : null;
    }, seen: () => [...seen].map(([p, v]) => ({ name: nameOf(p), call: !!v.call, video: v.vid.videoWidth, h: v.h, callAt: v.callAt, sound: v.vid.srcObject ? v.vid.srcObject.getAudioTracks().length : 0, restarts: v.restarts, idle: !!v.idle })),
    seeFrames: () => Promise.all([...seen.values()].map((v) => (v.call && v.call.peerConnection ? v.call.peerConnection.getStats().then((st) => { let n = 0; st.forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'video') n = r.framesDecoded || 0; }); return n; }) : 0))),
    lendActive: () => [...lends.values()].map((l) => (l.call.peerConnection ? l.call.peerConnection.getSenders().some((x) => x.track && x.track.kind === 'video' && x.getParameters().encodings[0].active !== false) : null)),
    screenStall: (name, broken) => { const v = [...seen].find(([p]) => nameOf(p) === name)?.[1]; if (!v || !v.call) return; v.vid.pause(); v.okAt = performance.now() - 11000; if (broken) Object.defineProperty(v.call.peerConnection, 'iceConnectionState', { get: () => 'disconnected', configurable: true }); }, // a still screen, or a broken screen call, for the e2e test
    lendStall: (name) => { const l = [...lends].find(([p]) => nameOf(p) === name)?.[1]; if (l) Object.defineProperty(l.call.peerConnection, 'iceConnectionState', { get: () => 'disconnected', configurable: true }); }, // your screen call to them stuck, as on Rayan's PC (28 Oct)
    ctlN: () => ctlTo && ctlTo.n, // remote control: the last of your input numbered, for the e2e test to send some out of order
    help: () => hs && { code: hs.code, on: hs.on, asking: hs.asking, open: hs.peer.open }, // Remote help: yours, offered or controlled (open: on our server)
    helpSend: (m) => ctlTo && hSend(ctlTo.conn, m), // as if from your page, to the PC you control or ask for
    augCards: () => augs && !augs.may && { names: augs.cards.map((c) => c && c.name), box: augs.box }, mayhem: () => mayhem(), mayRate, mayBox, mayBuild, mayState: () => augs && augs.may && { owed: augs.owed, reads: augs.reads, cards: augs.cards.length, click: augs.click }, mayPicks: () => myPicks(), augMatch, augTierOf, // TFT's augment cards and Mayhem ratings
    deep: () => deep, fame: () => fame, coll: () => coll, accounts: () => accounts, patchPop, notes: () => notes, nemeses, allies, buildOf, skillText, myRunesOf, metIn,
    premade: () => [...premade].map(([u, l]) => [u, l.map(([b, n]) => [b.puuid, n])]), clash: () => clash, patchDiff: () => patchDiff, statsTab: () => statsTab, hist: () => myHist,
    gst: () => Object.fromEntries(Object.entries(gst).map(([k, r]) => [k, { ids: r.ids.length, g: Object.keys(r.g).length, done: r.done, full: r.full }])), gstPace: (ms) => { gstMs = ms; gstWait = 0; }, // What's new 261: the stored games, and their pace (and no wait) for the test
    // reads your games in detail now, instead of one every 1.5 s
    crawlAll: async () => { for (let i = 0; i < 400; i++) { if (crawling) { await sleep(20); continue; } crawlAt = -Infinity; if (!(await crawl())) break; } return Object.keys(deep).length; },
    patchNow: () => { patchAt = -Infinity; return patchTick(); }, extras: () => extras, // League's version asked now, not in a minute
    teams: () => teams, roles: () => roles, split, rating, roomAwards, dv: () => dv,
    friendsLater: (ms) => { frAt -= ms; }, // as if your friends were asked for that much earlier
    groupNow: () => { frAt = -Infinity; }, // your friends asked for now, not in a minute
    draftNow: () => draftTimeout(), // the host's clock runs out on this turn now
    send, // a message to everyone, as a changed page could send it
    sendOnce, // the same on one link each (send uses every link, so twice to a player with two)
    headChunk,
    clips: () => ({ on: !!recorder, head: !!(recorder && recorder.head), parts: recorder ? recorder.parts.length : 0, failed: !!(recorder && recorder.failed), saved: [...clipNames],
      age: recorder ? Math.round((performance.now() - recorder.at) / 1000) : 0, trimmed: !!(recorder && recorder.trimmed) }),
    saveClip,
    voice: () => ({ on: !!ear, loaded: !!vosk, ears: ears.size, err: voiceErr, phrases: phrases() }), saidIn,
    gate: (v) => { gateNode.parameters.get('threshold').value = v; },
    heard: async (id) => { // loudest sample coming out of the speakers from this player over 1.5 s
      const p = peers.get(id), a = ac.createAnalyser(), d = new Float32Array(a.fftSize);
      p.gain.connect(a);
      let top = 0;
      for (let i = 0; i < 30; i++) { a.getFloatTimeDomainData(d); for (const v of d) top = Math.max(top, Math.abs(v)); await new Promise((r) => setTimeout(r, 50)); }
      p.gain.disconnect(a);
      return top;
    },
    kick: (id) => { for (const c of peers.get(id).conns) c.close(); }, // breaks the connection, as a network drop would
    fail: (id) => { const p = peers.get(id); for (const c of [p.call, ...p.conns]) { Object.defineProperty(c.peerConnection, 'iceConnectionState', { value: 'failed', configurable: true }); c.peerConnection.oniceconnectionstatechange(); } },
    // the connections with a player stop working, as in a Wi-Fi blip: their path is 'disconnected' from here on
    blip: (id) => {
      const p = peers.get(id);
      for (const c of [p.call, ...p.conns]) { Object.defineProperty(c.peerConnection, 'iceConnectionState', { value: 'disconnected', configurable: true }); c.peerConnection.oniceconnectionstatechange(); }
    },
    serverDrop: () => peer.socket._socket.close(), // the room server's connection drops
    server: () => !!peer && peer.open,
    backup: () => !!peer && !!peer.backup,
    raw: () => raw,
    health: () => Promise.all([...peers.values()].map((p) => checkHealth(p).then(() => useBitrate(p)))), // the 5 s check, now
    mix: async () => { // loudest sample going into the limiter and coming out of it, over 1.5 s
      const ins = ac.createAnalyser(), outs = ac.createAnalyser(), d = new Float32Array(ins.fftSize), top = [0, 0];
      bus.connect(ins);
      limiter.connect(outs);
      for (let i = 0; i < 30; i++) {
        [ins, outs].forEach((a, k) => { a.getFloatTimeDomainData(d); for (const v of d) top[k] = Math.max(top[k], Math.abs(v)); });
        await sleep(50);
      }
      bus.disconnect(ins);
      limiter.disconnect(outs);
      return top;
    },
    privacy: (id) => (peers.get(id) || {}).privacy || '',
    callId: (id) => { const p = peers.get(id); return p && p.call ? p.call.connectionId : ''; },
    env: (id) => peers.get(id).env, // the echo check's last 8 s: your loudness (a) and theirs (b)
    checks: () => ({ gate, coach: $('coachNote').hidden ? '' : $('coachNote').textContent, bt: btMic, btNote: !$('btNote').hidden,
      clip: performance.now() - clipAt < 60000, weak: [...peers.values()].map((p) => [p.name, p.weak, p.rate]), echoes: [...peers.values()].filter((p) => p.echoes).map(nameOf) }),
    panner: (id) => { const n = peers.get(id).panner; return { model: n.panningModel, x: n.positionX.value, z: n.positionZ.value }; },
    jitter: (id) => { const p = peers.get(id); return p && p.call ? p.call.peerConnection.getReceivers().filter((r) => r.track && r.track.kind === 'audio').map((r) => r.jitterBufferTarget ?? (r.playoutDelayHint == null ? null : r.playoutDelayHint * 1000)) : []; },
    audio: async (id) => {
      let out = { bytes: 0, energy: 0 };
      const p = peers.get(id);
      if (p && p.call) (await p.call.peerConnection.getStats()).forEach((r) => {
        if (r.type === 'inbound-rtp' && r.kind === 'audio') out = { bytes: r.bytesReceived, energy: r.totalAudioEnergy, packets: r.packetsReceived };
      });
      return out;
    },
  };
})();
</script>
</body>
</html>
