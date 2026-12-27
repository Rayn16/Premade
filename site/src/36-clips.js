  // ---- clips (desktop app 1.6+): during a game the screen League is on (30 fps, 720p or up to 1080p), the sound you
  // hear and your mic are recorded, keeping the clip length you picked and 15 s more. The clip key, a double kill or
  // better, or a big moment (your team's steals and Aces, your pentakills) cuts the clip out of it (cutClip), and the
  // app saves it in Videos\\Premade with a picture of the screen for the gallery. Whole games on video (startVid) record
  // the same screen and sound.
  let recorder = null, clipTimer = 0, momentT = -1, momentRoom = '';
  const clipNames = [];
  // Clip anywhere (Rayan, 2026-10-29: "make it work in everything not just league"): the same recording outside League
  // too, of the screen the app shares (main.js's chosen); its clips are named "Screen clip ..." and listed on the Recording page
  const clipsOn = () => !!(opts.clips || opts.clipsAll), isAny = (n) => /^Screen clip /.test(n);
  // Valorant clips (What's new 266, app 1.59): the app's frontApp says when Valorant's window is in front (asked every
  // 5 s while clips are on); from then until 10 minutes after it was last in front, the screen is kept as in a League
  // game, Clip anywhere or not, and its clips go on the Valorant page, one row each time Valorant opens (valGame).
  // ponytail: "open" = in front in the last 10 minutes, no process list; the screen reader (267) will split matches
  let valAt = -Infinity, valGame = 0, fullAt = -Infinity;
  const valOpen = () => performance.now() - valAt < 600e3, isVal = (n) => /^v/.test(String((clipMeta[n] || {}).g)) || /^Valorant /.test(n);
  setInterval(() => {
    if (!client || !client.frontApp || !(opts.clips || (opts.clipVoice && opts.clipsAll))) return;
    client.frontApp().then((f) => {
      if (f && f.full) fullAt = performance.now(); // What's new 236: for “Premade, clip that” outside League
      if (!f || !f.val) return;
      if (!valOpen()) valGame = Date.now();
      valAt = performance.now();
      if (!store.get('lpc-val-seen')) { store.set('lpc-val-seen', '1'); lpcRoot(); }
    }, () => {});
  }, 5000);
  function clipsCheck() {
    const vid = vidOn(), kind = `${clipsOn()} ${vid} ${!!screenRec}`, want = !!(client && client.clip && (vid || opts.clipsAll || (opts.clips && (league || valOpen()))));
    if (recorder && (!want || recorder.kind !== kind)) stopRec(); // over, or a setting changed: again with it
    if (want && !recorder) startRec(kind);
  }
  // The quality you pick (Clip settings > Recording for clips and whole matches, Voice settings for your screen share):
  // the size (no bigger than your screen), the frame rate, and a bit rate to match. Recorded in H.264 when the app's
  // Chromium has it, which your graphics card encodes; VP8 was the CPU's, so with League running Chromium cut the size
  // and frame rate. One recording now makes both the clips and the match's video.
  const VQ = { 720: 8e6, 1080: 14e6, 1440: 24e6 }, FPS = { 30: 0.6, 60: 1, 120: 1.5 }; // bits a second at 60 fps
  const vRate = (q, fps) => Math.round((VQ[q] || VQ[1080]) * (FPS[fps] || 1));
  const capOf = (q, fps) => ({ width: { max: Math.round(((+q || 1080) * 16) / 9) }, height: { max: +q || 1080 }, frameRate: { ideal: +fps || 60, max: +fps || 60 } });
  const MIME = ['video/webm;codecs=h264,opus', 'video/webm;codecs=vp8,opus'].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
  // Chromium captures a screen once for everything that asks for it, at whatever the first one asked (the screen share
  // used to ask 10 fps, so every recording made while it ran was 10 fps). So both ask for the higher of the two
  // settings, the recording takes it as it is, and each watcher's call is scaled down to the share's (lendTick).
  // ponytail: a recording is at the higher of the two when the share's is higher; one capture per process
  // Clip anywhere holds the screen all the time, at the clip quality only: asking the Recording page's (1440p 60 by
  // default) too cost Rayan's PC hundreds of MB (31 Oct). A recording frees the screen first and the clips restart with it.
  const capNow = () => capOf(Math.max(+opts.clipQ, +opts.shareQ, screenRec ? +opts.recQ : 0), Math.max(opts.clipFps, opts.shareFps, screenRec ? opts.recFps : 0));
  // app 1.53: the seconds clips are cut from go to a file the app keeps (ring), only where each went stays here, so
  // the page holds no video; the file is twice what's kept (a setting raised meanwhile makes clips shorter, not wrong)
  const ringEnd = (r) => r.ring && r.ring.then((id) => { const end = () => (r.saving ? setTimeout(end, 1000) : id && client.ring('end', id).catch(() => {})); end(); });
  async function startRec(kind) {
    const r = (recorder = { parts: [], pre: [], at: performance.now(), kind });
    if (client.ring && clipsOn()) { r.cap = Math.min(2e9, Math.max(64e6, ((opts.clipLen + 15) * vRate(opts.clipQ, opts.clipFps)) / 2)); r.ring = client.ring('start', r.cap).catch(() => 0); }
    let s;
    try { s = await navigator.mediaDevices.getDisplayMedia({ video: capNow(), audio: true }); } catch (err) {
      console.warn('clips:', err);
      if (recorder === r) r.failed = true; // not again until the next game
      return ringEnd(r);
    }
    if (recorder !== r) { ringEnd(r); return s.getTracks().forEach((t) => t.stop()); }
    const tracks = [s.getVideoTracks()[0]], heard = s.getAudioTracks()[0];
    if (ac && mic) { // what you hear and your mic, mixed
      ac.resume(); // asleep outside a room (micIdle)
      r.mix = ac.createMediaStreamDestination();
      r.srcs = [heard, mic.getAudioTracks()[0]].filter(Boolean).map((t) => { const n = ac.createMediaStreamSource(new MediaStream([t])); n.connect(r.mix); return n; });
      tracks.push(r.mix.stream.getAudioTracks()[0]);
    } else if (heard) tracks.push(heard);
    r.stream = s;
    r.mr = new MediaRecorder(new MediaStream(tracks), { mimeType: MIME, videoBitsPerSecond: vRate(opts.clipQ, opts.clipFps), audioBitsPerSecond: 128000, videoKeyFrameIntervalDuration: 2000 });
    if (vidOn()) startVid(r);
    r.mr.onstop = () => r.game && r.game.end();
    r.mr.ondataavailable = (e) => {
      if (e.data.size && r.game) r.game.add(e.data);
      if (e.data.size && clipsOn()) {
        // each second is kept as its bytes, not the recorder's Blob: a Blob's data sits in the app's main process, where
        // the page's clean-up doesn't see its size, so the seconds dropped below piled up there (Rayan, 30 Oct: 3.4 GB)
        if (r.head) {
          const p = { at: performance.now(), blob: e.data };
          r.parts.push(p);
          e.data.arrayBuffer().then(async (a) => {
            const id = r.ring && (await r.ring), off = id ? await client.ring('add', id, a).catch(() => null) : null;
            if (Number.isInteger(off)) Object.assign(p, { off, len: a.byteLength, blob: null }); // on disk: only where it went
            else p.blob = new Uint8Array(a);
          }, () => {});
        } else headChunk(r, e.data);
        // and no more than twice the bytes asked for: on a busy screen an encoder can make many times its bit rate (a
        // full screen of noise: 170 Mbps for the 14 asked, so the ring held 1 GB), and then a clip is shorter instead
        const most = Math.min(r.cap / 2 || Infinity, ((opts.clipLen + 15) * vRate(opts.clipQ, opts.clipFps)) / 4), size = (p) => (p.blob ? p.blob.size || p.blob.length : p.len);
        let bytes = r.parts.reduce((n, p) => n + size(p), 0);
        while (r.parts.length && (performance.now() - r.parts[0].at > (opts.clipLen + 15) * 1000 || bytes > most)) { bytes -= size(r.parts.shift()); r.trimmed = true; }
      }
      if (r.flushed) { r.flushed(); r.flushed = null; }
    };
    r.mr.start(1000);
  }
  // ---- whole games on video (app 1.15): with Record every match on, each game but Practice Tool is recorded at the
  // quality picked in Clip settings (the same recording as clips), sent to the app every second; the app writes it in
  // Videos\\Premade\\Games and, once the game is over, makes it a video you can skip around in. Then the ones older
  // than opts.gameDays go to the Recycle Bin.
  const vidOn = () => !!(!screenRec && opts.gameVideo && client && client.gameVideo && league && league.mode !== 'PRACTICETOOL');
  function startVid(r) {
    const g = (r.game = { name: '' });
    g.q = client.gameVideo('start', (league && league.me.champName) || '').then((n) => { g.name = n || ''; if (!n) notify('Couldn’t start this game’s video.', true); loadVids(); }, () => {}); // the parts, in order
    g.add = (b) => { g.q = g.q.then(async () => g.name && client.gameVideo('add', g.name, await b.arrayBuffer())).catch(() => {}); };
    // app 1.41, Keep only the highlights (on by default, as Aion 2's boss fights): a League game was 1.5-7.7 GB whole
    g.end = () => { g.q = g.q.then(() => g.name && client.gameVideo('end', g.name)).then(() => g.name && opts.gameHigh && keepOnly(g.name, reelOf(vidMarks[g.name] || []))).catch(() => {}).then(vidsDone); };
    g.wall = performance.now();
  }
  // ---- recording your screen (Rayan, 2026-10-29: "like OBS"): a screen or app window you pick, whenever you like,
  // with what you hear and your mic, at the clip quality, written like a match video (seekable when it stops), on its
  // own page (Rayan: "leave that clips section for league") and never binned. A game being recorded by Record every match is already its video; one started meanwhile isn't recorded.
  // ponytail: one capture per screen in Chromium, so a screen already captured (clips, a share) keeps the size and fps it
  // opened with until those stop
  let screenRec = null;
  const isRec = (n) => / Recording(?: \(\d\))?\.webm$/.test(n);
  async function toggleScreenRec(pick) { // pick: a window to record without asking (an Aion 2 dungeon run)
    if (screenRec) return stopScreenRec();
    if (!client || !client.gameVideo || !client.captureSources) return notify('Recording your screen needs the Premade app.');
    if (recorder && recorder.game) return notify('This game is already being recorded: its video is on the Clips page once it’s over.');
    const id = typeof pick === 'string' ? pick : await chooseCaptureSource();
    if (!id || screenRec || !(await client.captureSource(id))) return;
    let s;
    const cap = capOf(Math.max(+opts.recQ, +opts.clipQ, +opts.shareQ), Math.max(opts.recFps, opts.clipFps, opts.shareFps)); // one capture per screen in Chromium: the highest asked
    if (recorder) stopRec(); // the clips hold the screen at their own quality: let go so the recording opens it at its own (clipsCheck below starts them again)
    try { s = await navigator.mediaDevices.getDisplayMedia({ video: cap, audio: true }); } catch (err) { console.warn('recording:', err); return clipsCheck(); }
    const r = (screenRec = { stream: s, at: Date.now() }), tracks = [s.getVideoTracks()[0]], heard = s.getAudioTracks()[0];
    if (opts.recMic && ac && mic) {
      ac.resume(); // asleep outside a room (micIdle)
      r.mix = ac.createMediaStreamDestination();
      r.srcs = [heard, mic.getAudioTracks()[0]].filter(Boolean).map((t) => { const n = ac.createMediaStreamSource(new MediaStream([t])); n.connect(r.mix); return n; });
      tracks.push(r.mix.stream.getAudioTracks()[0]);
    } else if (heard) tracks.push(heard);
    clipsCheck(); // stops a game video waiting to start: they'd share the app's one open video
    const name = (r.name = await client.gameVideo('start', 'Recording').catch(() => ''));
    if (!name) { notify('Couldn’t start the recording.', true); return stopScreenRec(); }
    let q = Promise.resolve();
    r.mr = new MediaRecorder(new MediaStream(tracks), { mimeType: MIME, videoBitsPerSecond: vRate(opts.recQ, opts.recFps), audioBitsPerSecond: 192000, videoKeyFrameIntervalDuration: 2000 });
    r.mr.ondataavailable = (e) => { if (e.data.size) q = q.then(async () => client.gameVideo('add', name, await e.data.arrayBuffer())).catch(() => {}); };
    r.mr.onstop = () => { q = q.then(() => client.gameVideo('end', name)).catch(() => {}).then(() => r.after && r.after(name)).then(() => { notify('Recording saved: it’s on the Recording page.'); loadVids(); }); };
    r.mr.start(1000);
    tracks[0].addEventListener('ended', stopScreenRec); // the window was closed
    r.tick = setInterval(renderRec, 1000);
    notify(keysOk.rec || keys.rec ? `Recording. ${keys.rec} or Stop on the Recording page stops it.` : 'Recording. Stop is on the Recording page.');
    renderRec();
    loadVids();
  }
  function stopScreenRec() {
    const r = screenRec;
    if (!r) return;
    screenRec = null;
    clearInterval(r.tick);
    if (r.unwatch) r.unwatch();
    if (r.mr && r.mr.state !== 'inactive') r.mr.stop();
    r.stream.getTracks().forEach((t) => t.stop());
    (r.srcs || []).forEach((n) => n.disconnect());
    renderRec();
    clipsCheck();
  }
  function renderRec() {
    const t = screenRec && Math.floor((Date.now() - screenRec.at) / 1000);
    $('recBtn').textContent = screenRec ? `■ Stop recording ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : 'Record';
    $('recBtn').classList.toggle('primary', !!screenRec);
    $('recTime').textContent = screenRec ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : '0:00';
    $('recBox').toggleAttribute('data-on', !!screenRec);
    $('recNote').textContent = 'rec' in keysOk && keys.rec && !keysOk.rec ? `Another app already uses ${keys.rec}, so pick something else.`
      : !('rec' in keysOk) && client ? 'The Record key works only while this window is in front until the next app update.' : '';
  }
  $('recBtn').addEventListener('click', () => toggleScreenRec());
  // ---- Aion 2 dungeon runs on video (Rayan, 2026-11-05: "record every dungeon i play"): Aion 2 writes each map it loads
  // to its own plain log (client aion-log); entering a dungeon (map 600000s, or 900000 and up: party, daily and challenge
  // dungeons; the quick story ones aren't) records Aion 2's window like Record does, leaving it stops. Read every 5 s.
  // ponytail: dungeons told apart by their map number only, from three weeks of Rayan's log; a new kind needs adding
  // (610000s: a dungeon's Level 4, Transcendence, like Shattered Arkanis' 610062; Rayan's log 5-9 Nov)
  const isDungeon = (m) => Math.floor(m / 1000) === 600 || Math.floor(m / 1000) === 610 || m >= 900000;
  let crumb = null, crumbAt = 0; // { file, size, map (the one loaded last), rec (this run started the recording) }
  let aionRun = null; // { at, deaths, target, done }: the dungeon run the meter's deaths add up over, from entering it to leaving
  const CRUMB = /^\[(\S+)\] \[\d\] (.+?)\r?$/gm;
  const crumbTime = (t) => Date.parse(t.replace(/\.(\d+)/, (_, f) => '.' + (f + '00').slice(0, 3)).replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
  const crumbMap = (e) => { const m = /LoadComplete\.Map\((\d+)\)/.exec(e); return m ? +m[1] : /^Flow\.(?:QuitFromIngame|GotoLobby)/.test(e) ? 0 : null; };
  function runMark(r, at, text, before) { // a mark on the run's video: at (ms), and the part before it that ▶ Highlights plays
    const sec = (at - r.at) / 1000;
    if (!r.name || !(sec > 0)) return;
    (vidMarks[r.name] = vidMarks[r.name] || []).push({ s: Math.round(sec), from: Math.max(0, Math.round(sec - before)), text });
    vidMarks[r.name].sort((a, b) => a.s - b.s);
    store.set('lpc-vid-marks', JSON.stringify(vidMarks));
  }
  async function crumbTick() {
    if (!client || !client.aionLog || !(opts.aionRec || opts.aionLive) || league || performance.now() - crumbAt < 5000) return;
    crumbAt = performance.now();
    const r = await client.aionLog(crumb && crumb.file, crumb && crumb.size).catch(() => null);
    if (!r || typeof r.text !== 'string') return;
    const first = !crumb || crumb.file !== r.file, c = (crumb = { map: 0, rec: false, ...(first ? {} : crumb), file: r.file });
    const done = r.text.lastIndexOf('\n') + 1; // a line still being written waits for the next read
    c.size = r.size - new TextEncoder().encode(r.text.slice(done)).length;
    for (const [, t, e] of r.text.slice(0, done).matchAll(CRUMB)) {
      const map = crumbMap(e), at = crumbTime(t);
      if (map === null) continue;
      // the same dungeon loaded again: you came back in after dying or a wipe (a mark on its video, playing the minute
      // before), or the game moved you on after a boss died (Shattered Arkanis, 8-9 Nov: 7 s to 2 minutes after each kill,
      // and Again after the last one). With Live fight on it's coming back in only after your death; without it, only
      // with no kill read in the 2 minutes before
      const rr = map && map === c.map && screenRec && screenRec.run ? screenRec : null, s = rr ? Math.round((at - rr.at) / 1000) : 0;
      if (rr && (opts.aionLive ? rr.deaths.some((d) => d.me && s - d.t <= 120) : !rr.kills.some((k) => k.t <= s && s - k.t <= 120))) { runMark(rr, at, 'Back in after a death', 60); rr.re.push(s); }
      // a new run on entering; back in after a death goes on
      if (map !== c.map && isDungeon(map)) aionRun = { at, deaths: [], target: '', done: false };
      else if (map !== c.map && aionRun) aionRun.done = true;
      if (map !== c.map) guideEnter(map);
      c.map = map;
    }
    const inside = isDungeon(c.map), run = screenRec && screenRec.run ? screenRec : null;
    if (inside && !screenRec && !c.rec && opts.aionRec) {
      c.rec = true; // once per run, even if you stop it
      runStart(c.map, false);
    }
    // a dungeon's run ends as you leave it; one a boss bar started elsewhere (app 1.42) when the map changes or 2 minutes after its last boss
    if (run && (run.open ? c.map !== run.map || Date.now() - run.seen > 120000 : !inside && c.rec)) runEnd(run);
    if (!inside) c.rec = false;
  }
  async function runStart(map, open) {
    if (runStarting) return;
    runStarting = true;
    const w = (await client.captureSources(false).catch(() => [])).find((x) => x.type === 'window' && AION_WIN.test(x.name));
    if (w && !screenRec) { await toggleScreenRec(w.id); if (screenRec) bossWatch(screenRec, map, open); }
    runStarting = false;
  }
  let runStarting = false;
  function runEnd(r) { // the Combat Analysis fights read meanwhile: the boss fights, marked whole
    for (const f of load('lpc-aion-fights', [])) if (f.at > r.at) runMark(r, f.at, `${f.tg || 'Fight'} · ${mmss(f.t)}`, f.t + 5);
    stopScreenRec();
  }
