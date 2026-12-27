  // ---- screen share: find the minimap, then your champion on it (camera-box.js Follower), five times a second
  async function chooseCaptureSource() {
    if (!client || !client.captureSources) return '';
    const list = await client.captureSources();
    const dlg = $('captureDlg'), grid = $('captureGrid');
    grid.replaceChildren();
    return new Promise((resolve) => {
      const finish = (id) => { dlg.close(); resolve(id); };
      $('captureCancel').onclick = () => finish('');
      list.forEach((source) => {
        const b = document.createElement('button'), img = new Image(), label = document.createElement('span');
        b.type = 'button'; b.className = 'screen'; img.alt = ''; img.src = source.thumb;
        label.textContent = source.type === 'screen' ? ('Entire screen' + (source.main ? ' (main)' : '')) : source.name;
        b.append(img, label); b.onclick = () => finish(source.id); grid.append(b);
      });
      if (!list.length) { finish(''); notify('No screens or open app windows were found.'); return; }
      dlg.showModal();
    });
  }
  async function startShare(mode = 'league', src = '') { // src: a screen or window to share in general mode without the picker (an auto League share keeps its screen's there)
    let stream;
    const previousShare = share;
    const asked = client && client.shareAudioMode ? client.shareAudioMode() : null, audioMode = asked && opts.shareFilter ? asked : { filter: false }; // Discord filter off: the plain sound, voices and Discord in it
    if (mode === 'general' && client) {
      let sourceId = src;
      if (!sourceId) try { sourceId = await chooseCaptureSource(); } catch (err) {
        if (client.shareAudioCancel) client.shareAudioCancel();
        console.warn('screen source picker:', err);
        notify('Could not open the screen and app picker.');
        return;
      }
      if (!sourceId) { if (client.shareAudioCancel) client.shareAudioCancel(); return; }
      if (!await client.captureSource(sourceId)) { if (client.shareAudioCancel) client.shareAudioCancel(); return; }
    }
    try {
      // Capture source audio as a fallback; on Windows, replace it with the system mix without Premade's own sound (so friends don't hear themselves) and Discord.
      stream = await navigator.mediaDevices.getDisplayMedia({ video: { ...capNow(), ...(mode === 'league' ? { displaySurface: 'monitor' } : {}) }, audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
    } catch { if (!share && client && client.shareAudioCancel) client.shareAudioCancel(); return; } // picker cancelled; an existing share stays live
    const activeShare = share === previousShare ? previousShare : null;
    let reuseSound = null, reuseFilter = null;
    if (activeShare && activeShare.filteredAudio && audioMode.filter) {
      activeShare.stop();
      activeShare.track.stop();
      reuseSound = activeShare.sound;
      reuseFilter = activeShare.filteredAudio;
      share = null;
    } else if (activeShare) stopShare();
    if (reuseSound) for (const t of stream.getAudioTracks()) t.stop(); // the new capture's own sound, unused: left running, each game start's swap kept one more
    const s = share = { mode, src, track: stream.getVideoTracks()[0], sound: reuseSound || stream.getAudioTracks()[0], follower: new CameraBox.Follower(), frames: 0, sq: null, miss: 0, hint: '', vote: 0, ...(reuseFilter && { filteredAudio: reuseFilter }) };
    for (const l of lends.values()) { l.call.close(); l.track.stop(); if (l.sound) l.sound.stop(); }
    lends.clear();
    $('roomSoundState').textContent = opts.roomSound
      ? (s.sound ? 'Screen audio is being shared with the room.' : audioMode.filter ? 'Starting screen audio without Premade\'s voices.' : 'Screen audio was not selected in the screen picker.')
      : 'Screen audio sharing is off. Turn it on here to share sound.';
    if (audioMode.filter && !s.filteredAudio) {
      let ctx = null;
      try {
        if (!client || !client.startFilteredAudio) throw new Error('Desktop audio filter unavailable');
        ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
        const source = `registerProcessor('discord-filtered-audio', class extends AudioWorkletProcessor {
          constructor() { super(); this.q = []; this.cur = null; this.at = 0; this.port.onmessage = (e) => { if (this.q.length < 12) this.q.push(e.data); }; }
          process(_, outputs) {
            const [out] = outputs, l = out[0], r = out[1];
            for (let i = 0; i < l.length; i++) {
              if (!this.cur || this.at >= this.cur.length) { this.cur = this.q.shift() || null; this.at = 0; }
              if (this.cur) { l[i] = this.cur[this.at++] || 0; r[i] = this.cur[this.at++] || 0; }
              else { l[i] = 0; r[i] = 0; }
            }
            return true;
          }
        });`;
        const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
        try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
        const node = new AudioWorkletNode(ctx, 'discord-filtered-audio', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
        const dst = ctx.createMediaStreamDestination();
        node.connect(dst);
        if (!filteredAudioListener) {
          client.on('filtered-audio-data', (bytes) => {
            if (filteredAudioSink) filteredAudioSink(bytes);
          });
          filteredAudioListener = true;
        }
        filteredAudioSink = (bytes) => {
          const u = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : ArrayBuffer.isView(bytes) ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : new Uint8Array(bytes.data || bytes);
          const n = u.byteLength & ~1, view = new DataView(u.buffer, u.byteOffset, n), f = new Float32Array(n / 2);
          for (let i = 0; i < f.length; i++) f[i] = view.getInt16(i * 2, true) / 32768;
          node.port.postMessage(f, [f.buffer]);
        };
        await ctx.resume();
        if (!await client.startFilteredAudio()) throw new Error('Windows could not start the screen audio filter');
        const capturedTrack = s.sound;
        s.sound = dst.stream.getAudioTracks()[0];
        if (capturedTrack) capturedTrack.stop();
        s.filteredAudio = { ctx, node };
        $('roomSoundState').textContent = opts.roomSound ? `Screen audio is being shared with the room, without Premade's voices${audioMode.discord ? ' or Discord' : ''}.` : 'Screen audio is captured, but sharing is off. Turn it on here to share sound.';
      } catch (err) {
        filteredAudioSink = null;
        if (ctx) ctx.close().catch(() => {});
        if (client && client.stopFilteredAudio) client.stopFilteredAudio();
        notify('The screen audio filter could not start. Screen audio is still shared, but friends may hear themselves.');
        $('roomSoundState').textContent = s.sound ? 'Screen audio is still shared; the filter could not start, so friends may hear their own voices.' : 'Screen audio was not selected in the screen picker.';
        console.warn('screen-share audio filter:', err);
      }
    }
    if (audioMode.warning) notify('Could not check whether Discord is running. Screen audio stays on, but Discord audio may be included.');
    if (audioMode.filter && s.filteredAudio) $('roomSoundState').textContent = opts.roomSound ? `Screen audio is being shared with the room, without Premade's voices${audioMode.discord ? ' or Discord' : ''}.` : 'Screen audio is captured, but sharing is off. Turn it on here to share sound.';
    s.track.addEventListener('ended', () => { if (share === s) { stopShare(); notify('Screen sharing stopped.'); } });
    s.stop = () => {};
    if (mode === 'league') watchShare(s);
    trackedAt = 0;
    if (mode === 'general') { me.t = -Infinity; send(posMsg()); }
    lendTick();
    render();
  }
  // reads the minimap (and League's surrender vote box) five times a second while the share is a League one: started
  // once a share first reads and left on till it stops, as an auto share switches in place (readShare)
  function watchShare(s) {
    if (s.watched) return;
    s.watched = true;
    s.stop = CameraBox.watch(new MediaStream([s.track]), 200, (src, w, h) => {
      if (share !== s || s.mode !== 'league') return;
      s.fw = w; s.fh = h; // the frame, for where the faded faces go on the screen
      // What's new 234: your champion is followed only while something uses where you are (a friend in your room, a
      // callout, a map on screen or the setup's screen check); every game was followed five times a second for nobody
      const mapShown = [mapEl, roomMapEl].some((c) => c.offsetParent); // as drawMap
      if (!(peers.size || foesOn() || mapShown || $('setup').open)) { s.sq = s.px = s.foes = null; trackedAt = 0; } // as seeFoes does with the callouts off
      else {
        if (!s.sq || s.frames++ % 25 === 0) s.sq = CameraBox.locateMinimap(cctx, src, w, h); // again every 5 s, in case Minimap Scale changed
        if (!s.sq && ++s.miss % 10 === 0) { s.hint = shareHint(s); render(); }
        if (s.sq) s.miss = 0;
      }
      if (s.sq) {
        s.px = CameraBox.minimapPixels(cctx, src, s.sq);
        const res = s.last = s.follower.update(s.px, s.sq.s, performance.now(), allyCam);
        if (fl && res.cam && res.cam.found && res.cam.box) { const b = res.cam.box, n = s.sq.s, t = performance.now(); s.boxes = [...(s.boxes || []).filter((x) => t - x.t < 3000), { x: b.x / n, y: b.y / n, w: b.w / n, h: b.h / n, t }]; } // the camera box, for where a Flash was (What's new 257)
        if (res.found) { me = { x: res.x, y: res.y, t: performance.now(), by: res.by, learned: res.learned }; send(posMsg()); }
        if (mapShown && !document.hidden) preview(src, s.sq, res); // not while the map is on another page
        seeFoes(s);
      }
      // League's surrender vote box (votePop): on after 2 frames with it, off after 2 without; looked for once a second
      // until it shows (What's new 234: each look reads the whole screen, five times a second all game)
      if (league && SR.test(league.mode) && opts.overlayWin && (s.vote || performance.now() - (s.voteAt || 0) >= 1000)) { s.voteAt = performance.now(); s.vote = CameraBox.seeVote(cctx, src, w, h) ? Math.min(3, s.vote + 1) : Math.max(0, s.vote - 1); s.wide = w / h; }
      if (s.sq) volumes();
      if (fightOn() && performance.now() - (s.dotAt || 0) >= 1000) { s.dotAt = performance.now(); readDots(s, src, w, h); }
      if (cp && cp.s === s && performance.now() - cp.at >= 500) { cp.at = performance.now(); chatLook(src, w, h); } // League's chat, twice a second (What's new 262)
    });
  }
  // an auto share starts or stops reading the minimap on the same track, so friends watching it never reconnect
  function readShare(s, on) {
    const mode = on ? 'league' : 'general';
    if (s.mode === mode) return;
    s.mode = mode;
    s.sq = null;
    s.vote = 0;
    trackedAt = 0;
    if (on) watchShare(s);
    else { me.t = -Infinity; send(posMsg()); }
    render();
  }
  // Why no minimap shows after a couple of seconds. cctx still holds the screen corner locateMinimap looked at.
  function shareHint(s) {
    if (s.track.getSettings().displaySurface === 'browser') return 'You shared a browser tab. Press Stop sharing, then share your entire screen (or the League window).';
    const d = cctx.getImageData(0, 0, cctx.canvas.width, cctx.canvas.height).data;
    let top = 0;
    for (let i = 0; i < d.length; i += 64) top = Math.max(top, d[i], d[i + 1], d[i + 2]);
    if (top < 20) return 'The shared picture is black. In League, set Settings > Video > Window Mode to Borderless, then stop and share again.';
    return client ? 'No minimap in a bottom corner of this screen. Pick the screen League is on in Settings, and be in a game, not the client or loading screen.'
      : 'No minimap in a bottom corner of what you shared. Share the screen League is on (not a second monitor), and be in a game, not the client or loading screen.';
  }
  // The minimap in the tracking card with a gold circle on the spot used as you, so you can see it picked your
  // champion; a clean copy for the big map; and a close-up of the icon it follows.
  const mini = $('mini'), mg = mini.getContext('2d'), face = $('face'), fg = face.getContext('2d');
  function preview(src, sq, res) {
    if (mapBg.width !== sq.s) mapBg.width = mapBg.height = sq.s;
    mapBg.getContext('2d').drawImage(src, sq.x, sq.y, sq.s, sq.s, 0, 0, sq.s, sq.s);
    mapBgAt = performance.now();
    const S = mini.width;
    mg.drawImage(mapBg, 0, 0, S, S);
    if (!res.found) return;
    mg.strokeStyle = '#f2b630'; // gold, as on the tracker page; the minimap behind it is always dark
    mg.lineWidth = 4;
    mg.beginPath(); mg.arc(res.x * S, res.y * S, CameraBox.RING * S + 5, 0, Math.PI * 2); mg.stroke();
    if (res.by !== 'icon' || res.held) return; // while your icon is hidden, keep the last close-up
    const X = sq.x + res.x * sq.s, Y = sq.y + res.y * sq.s, h = CameraBox.RING * sq.s * 1.05;
    fg.imageSmoothingQuality = 'high';
    fg.drawImage(src, X - h, Y - h, 2 * h, 2 * h, 0, 0, face.width, face.height);
    share.faceAt = performance.now();
  }
  function stopShare() {
    if (!share) return;
    share.stop();
    share.track.stop();
    if (share.sound) share.sound.stop();
    if (share.filteredAudio) { filteredAudioSink = null; share.filteredAudio.node.disconnect(); share.filteredAudio.ctx.close().catch(() => {}); if (client && client.stopFilteredAudio) client.stopFilteredAudio(); }
    share = null;
    $('roomSoundState').textContent = opts.roomSound ? 'Screen sharing stopped. Screen audio is on for your next share.' : 'Screen sharing stopped. Screen audio sharing is off.';
    me.t = -Infinity;
    pickedChamp = '';
    refreshMine();
    volumes();
    render();
  }

  // ---- your champion by name: Riot's Data Dragon has every champion's picture, and camera-box.js finds the
  // minimap icon that looks most like it. You type it (Find me), or the Windows client knows it from League.
  async function picPixels(id, version = ddVersion) { // a champion's Data Dragon picture as 128x128 RGBA
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = `${DD}/cdn/${version}/img/champion/${id}.png`;
    await img.decode();
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    c.canvas.width = c.canvas.height = 128;
    c.drawImage(img, 0, 0, 128, 128);
    return c.getImageData(0, 0, 128, 128).data;
  }
  async function pickChampion(name, quiet) {
    const { version, byName } = await ddragon();
    const id = byName[name.toLowerCase()];
    if (!id) { if (!quiet) say(`No champion called “${name}”. Pick one from the list.`); return null; }
    const pic = await picPixels(id, version), s = share;
    if (!s || !s.px) return null;
    const got = s.follower.pick(s.px, s.sq.s, pic, 128, performance.now());
    if (got && !quiet) { pickedChamp = id; refreshMine(); }
    if (!quiet) say(got ? '' : `Couldn’t see ${name} on your minimap. Make sure your champion is alive and on the map, then try again.`);
    return got;
  }
  $('pickForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await pickChampion($('champ').value.trim()); } catch (err) {
      console.error('Data Dragon:', err);
      say('Couldn’t load champion pictures from Riot right now. Holding Space for a couple of seconds works too.');
    }
  });
  let autoPickOff = false, autoPickAt = 0;
  function autoPick() {
    if (!league || !mine.champ || autoPickOff || !share || !share.px || (share.last && share.last.learned) || performance.now() - autoPickAt < 3000) return;
    autoPickAt = performance.now();
    pickChampion(mine.champ, true).catch(() => {});
  }
  $('relearnBtn').addEventListener('click', () => { // forgets your icon; it learns again from your camera
    if (!share) return;
    share.follower = new CameraBox.Follower();
    autoPickOff = !!league; // League's champion led it to the wrong icon, so leave it to the camera this game
    pickedChamp = '';
    refreshMine();
  });

  // ---- League's own data (Windows client only): your champion, team and deaths for everyone's cards, your icon
  // found by champion and a room made for your game.
  function refreshMine() {
    const m = league && league.me;
    const next = {
      champ: (m && /^[A-Za-z0-9]{1,30}$/.test(m.champ) ? m.champ : '') || pickedChamp,
      team: m && (m.team === 'ORDER' || m.team === 'CHAOS') ? m.team : '',
      dead: !!(m && m.dead),
      respawn: m && Number.isFinite(m.respawn) ? Math.max(0, Math.min(300, Math.round(m.respawn))) : 0,
    };
    if (JSON.stringify(next) === JSON.stringify(mine)) return;
    mine = next;
    send(meMsg());
    if (mine.champ) { ddSoon(); champLook(); }
  }
  function onLeague(d) {
    const was = league, phase = lcu;
    league = d && d.inGame ? d : null;
    leagueAt = performance.now();
    lcu = d && typeof d.phase === 'string' ? d.phase.slice(0, 40) : null;
    if (!phase && lcu && me0) loadMine(true); // League started again, maybe with another account
    if (lcu !== phase && !profView.hidden) renderProfile(); // League opened or closed: what Profile can show changes
    statusTick();
    if (league && !was) { autoPickOff = false; checkWindow(); }
    if (league && league.result && !(ended && ended.room === league.room)) { ended = { result: league.result, room: league.room, at: performance.now() }; customDone(); }
    refreshMine();
    jgTick();
    comboCheck();
    applyHurt();
    applyFx();
    if (league && opts.autoRoom && !opts.justLeague && GAME_ROOM.test(league.room)) autoRoom(league.room); // Just League has no voice (What's new 207)
    autoPick();
    winTick();
    render();
  }
  async function autoRoom(code) {
    if (room === code || joining || (peer && (!autoJoined || peers.size))) return; // never moves you out of a room you joined yourself, or one with anyone else in it (a friend who stayed in your last game's room)
    leaveRoom();
    await joinRoom(code, true);
    if (peer && room === code) notify(`Joined the voice room for your game, ${code.toUpperCase()}`);
  }

