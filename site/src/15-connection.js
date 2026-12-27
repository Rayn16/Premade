  // ---- connection health from the voice call's stats: round trip time and lost packets since the last look.
  // Auto voice quality: when a friend says they lose 8% or more of your voice (their receiver reports), it goes to them
  // at 16 kbps, as Less data does, until three looks in a row (15 s) lose under 2% (weak, useBitrate). The call stays.
  async function checkHealth(p) {
    if (!p.call || !p.call.peerConnection) { p.health = ''; return; }
    let rtt = null, lost = 0, got = 0, theirs = null, jitterDelay = 0, jitterCount = 0, lc = '';
    const st = await p.call.peerConnection.getStats();
    st.forEach((r) => {
      if (r.type === 'candidate-pair' && r.nominated && r.currentRoundTripTime != null) { rtt = r.currentRoundTripTime; lc = r.localCandidateId; }
      if (r.type === 'inbound-rtp' && r.kind === 'audio') {
        lost = r.packetsLost || 0; got = r.packetsReceived || 0;
        jitterDelay = r.jitterBufferDelay || 0; jitterCount = r.jitterBufferEmittedCount || 0;
      }
      if (r.type === 'remote-inbound-rtp' && r.kind === 'audio' && r.fractionLost != null) theirs = r.fractionLost;
    });
    if (!p.relayed && lc && (st.get(lc) || {}).candidateType === 'relay') { p.relayed = true; bump('h', 'relay'); } // once a friend, for Who has Premade
    if (theirs != null) {
      p.calm = theirs < 0.02 ? p.calm + 1 : 0;
      p.weak = theirs >= 0.08 || (p.weak && p.calm < 3);
    }
    const was = p.stats || { lost, got };
    p.stats = { lost, got };
    const dl = lost - was.lost, loss = dl / Math.max(1, dl + got - was.got);
    p.health = rtt == null ? '' : rtt < 0.15 && loss < 0.02 ? 'good' : rtt < 0.3 && loss < 0.08 ? 'ok' : 'bad';
    p.rtt = rtt;
    p.loss = loss;
    p.jitterMs = jitterCount ? jitterDelay * 1000 / jitterCount : null;
    p.delayMs = rtt == null ? null : Math.round(rtt * 500 + (p.jitterMs || 0)); // estimated one-way path plus the receiver's average audio buffer
  }

  // ---- staying connected: a player whose connection broke is dialled again at once, then every 5 s for 2 minutes
  // (dropped), and voice calls that closed are placed again; the room server is reconnected a second after it drops.
  // Every 15 s, each slot the room server says is taken (peer.ids) that nobody is connected on is dialled too; with a
  // server from before ROOM, every slot for 2 minutes after joining or getting the server back, then every 2 minutes.
  const dialing = new Set();
  const dropped = new Map(); // slot -> when their connection broke
  function dial(s) {
    const id = idFor(s);
    if (!peer || peer.disconnected || s === slot || dialing.has(id) || peers.has(id) || pending.has(id)) return;
    dialing.add(id);
    const c = peer.connect(id);
    adopt(c);
    c.on('open', () => dialing.delete(id)); // so a connection that breaks later is dialled again at once
    setTimeout(() => { dialing.delete(id); if (!c.open) c.close(); }, 10000); // nobody there
  }
  function redial() {
    for (const [s, state] of dropped) if (performance.now() - state.at > 120000) dropped.delete(s); else dial(s);
    for (const [id, p] of peers) if (!p.call && slot < p.slot && p.conns.size) callPeer(id);
  }
  let ticks = 0;
  setInterval(() => {
    if (!peer || peer.destroyed) return;
    if (peer.disconnected) { say(lostNote()); render(); return reconnectRoomServer(peer); }
    Promise.all([...peers.values()].map((p) => checkHealth(p).then(() => useBitrate(p)).catch(() => {}))).then(render);
    const g = {};
    myHeat.forEach((v, i) => { if (v) g[i] = +v.toFixed(1); });
    send({ t: 'talk', s: +myTalk.toFixed(1), g });
    // ponytail: the hello again, since one went missing once under heavy load (cause not found); it heals within 5 s
    send({ t: 'hi', name: myName });
    send(meMsg());
    shareFace();
    redial();
    if (++ticks % 3) return;
    const all = !peer.ids && (performance.now() - peer.openAt < 120000 || ticks % 24 === 0);
    for (let s = 0; s < SLOTS; s++) if (all || (peer.ids && peer.ids.has(idFor(s)))) dial(s);
  }, 5000);
  // Your followed icon, small, for the others' cards and map, while League hasn't told us your champion.
  function shareFace() {
    if (mine.champ || !share || !share.faceAt || performance.now() - share.faceAt > STALE) return;
    const c = document.createElement('canvas');
    c.width = c.height = 48;
    c.getContext('2d').drawImage($('face'), 0, 0, 48, 48);
    const img = c.toDataURL('image/jpeg', 0.8);
    if (img !== faceSent) { faceSent = img; send({ t: 'face', img }); }
  }

  // ---- the connection log (Settings, App: Copy connection log): every second, what the room server, each player's
  // connections and voice, and the screen shares are doing, written down when it changes, with the window's focus,
  // the page stalling and the app's own events (app 1.27.1: its window minimized, a part of it that crashed), so a
  // drop can be worked out afterwards. The last 500 lines in memory; app 1.41 also writes each line in its log file
  // (the last 3 days), with the page's own errors and failed saves, and Copy connection log copies its last 24 hours.
  const connLog = [];
  let connWas = '', connAt = performance.now();
  const clog = (line, logged) => { // logged: the app wrote it already
    connLog.push(`${new Date().toISOString().slice(11, 19)} ${line}`);
    if (connLog.length > 500) connLog.shift();
    if (!logged && client && client.log) client.log(line);
  };
  const errAt = new Map(); // an error at most once a minute, so one in a loop doesn't fill the log
  const pageErr = (what) => {
    what = String(what).replace(/\s+/g, ' ').slice(0, 400);
    const now = performance.now();
    if (now - (errAt.get(what) ?? -6e4) < 6e4) return;
    if (errAt.size > 100) errAt.clear();
    errAt.set(what, now);
    clog(`page error: ${what}`);
  };
  const where = (err) => (err && err.stack ? err.stack.split('\n').slice(0, 3).join(' ') : String(err && err.message || err));
  addEventListener('error', (e) => pageErr(e.error ? where(e.error) : `${e.message} ${e.filename}:${e.lineno}`));
  addEventListener('unhandledrejection', (e) => pageErr(`unhandled: ${where(e.reason)}`));
  const iceOf = (c) => (c && c.peerConnection ? c.peerConnection.iceConnectionState : 'none');
  setInterval(() => {
    const now = performance.now();
    if (now - connAt > 2500) clog(`page stalled ${((now - connAt) / 1000).toFixed(1)} s`);
    connAt = now;
    const game = inGameNow(), out = [peer ? `room ${room} slot ${slot + 1}, server ${peer.disconnected ? 'lost' : 'on'}${game ? `, in game, you ${fresh(me) ? 'tracked' : 'not tracked'}` : ''}` : 'no room'];
    for (const p of peers.values()) out.push(`${nameOf(p)}: data ${[...p.conns].map(iceOf).join('+') || 'none'}, voice ${iceOf(p.call)}${game ? (p.out > 0.01 ? ', heard' : ', silent') : ''}`);
    if (share) out.push(`your share ${share.track.readyState}`);
    for (const [p, l] of lends) out.push(`your screen to ${nameOf(p)} ${iceOf(l.call)}`);
    for (const [p, v] of seen) out.push(`${nameOf(p)}’s screen ${v.call ? iceOf(v.call) : 'asked for'}`);
    if ($('msg').textContent) out.push(`“${$('msg').textContent}”`);
    const line = out.join(' | ');
    if (line !== connWas) clog((connWas = line));
  }, 1000);
  addEventListener('focus', () => clog('window in front'));
  addEventListener('blur', () => clog('window in the background'));
  addEventListener('offline', () => clog('offline'));
  addEventListener('online', () => clog('online'));
  setInterval(async () => { const m = client && client.metrics ? await client.metrics().catch(() => null) : null; if (m) { clog(`app memory ${m.mb} MB`); memPeak(m.mb); } }, 600000); // whether it grows over a long session
  if (client && client.on) client.on('diag', (line) => clog(`app: ${line}`, !!client.log));
  $('connLogBtn').addEventListener('click', async () => {
    const day = client && client.logRead ? await client.logRead().catch(() => '') : ''; // app 1.41: its log file's last 24 hours
    const text = [`Premade connection log${day ? ', the last 24 hours' : ''}, ${client ? `app ${client.version}` : 'website'}, ${navigator.userAgent}, copied ${new Date().toISOString()}`, ...(day ? [day] : connLog)].join('\n');
    try { await navigator.clipboard.writeText(text); notify('Connection log copied. Paste it to whoever builds the app.', true); }
    catch { notify('Could not copy the connection log. Allow clipboard access and try again.', true); }
  });

  // ---- PC check-up (Settings, App: Check this PC, app 1.43): runs the parts that only a real PC can show, here and in
  // the app (client.checkup: the screen share sound filter, overlay window, Npcap, FFmpeg, the drives,
  // Windows' Communications setting, the app's memory now), and copies a report to paste to whoever builds Premade.
  // Nothing keeps running after it: each test connection, canvas, timer and mic it opens is closed in its finally.
  let pttSeen = 0;
  const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
  async function pcPair(config, video) { // two connections on this PC talking to each other; says { a, b, dc, h264, close }
    const a = new RTCPeerConnection(config), b = new RTCPeerConnection(config), stop = [];
    let h264 = false; // the video goes as H.264, as screen shares do where Chromium has it
    const close = () => { for (const f of stop) f(); a.close(); b.close(); };
    try {
      a.onicecandidate = (e) => e.candidate && b.addIceCandidate(e.candidate).catch(() => {});
      b.onicecandidate = (e) => e.candidate && a.addIceCandidate(e.candidate).catch(() => {});
      const dc = a.createDataChannel('check');
      if (video) {
        const c = document.createElement('canvas'), g = c.getContext('2d');
        c.width = 640; c.height = 360;
        const t = setInterval(() => { g.fillStyle = `hsl(${Math.random() * 360} 60% 50%)`; g.fillRect(Math.random() * 600, Math.random() * 320, 40, 40); }, 33);
        const track = c.captureStream(30).getVideoTracks()[0];
        stop.push(() => { clearInterval(t); track.stop(); });
        const tr = a.addTransceiver(track, { direction: 'sendonly' }), want = (RTCRtpSender.getCapabilities('video')?.codecs || []).filter((x) => /h264/i.test(x.mimeType));
        if ((h264 = want.length > 0 && !!tr.setCodecPreferences)) tr.setCodecPreferences(want);
      }
      await a.setLocalDescription();
      await b.setRemoteDescription(a.localDescription);
      await b.setLocalDescription();
      await a.setRemoteDescription(b.localDescription);
      return { a, b, dc, h264, close };
    } catch (err) { close(); throw err; }
  }
  async function relayCheck() { // a call that may only go through our relay (TURN): it works on this network or not
    await turnReady();
    const ice = ((peerOpts.config && peerOpts.config.iceServers) || []).filter((s) => [].concat(s.urls).some((u) => /^turns?:/.test(u)));
    if (!ice.length) return { ok: null, name: 'Relay (TURN)', say: 'no relay passwords yet: join a room once, then check again' };
    const p = await pcPair({ iceServers: ice, iceTransportPolicy: 'relay' });
    try {
      const at = performance.now();
      while (p.dc.readyState !== 'open' && performance.now() - at < 10000) await sleepMs(100);
      if (p.dc.readyState !== 'open') return { ok: false, name: 'Relay (TURN)', say: 'no call through the relay in 10 s: friends whose routers can’t connect directly won’t hear you on this network' };
      const st = [...(await p.a.getStats()).values()], pair = st.find((r) => r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded'), loc = pair && st.find((r) => r.id === pair.localCandidateId);
      return { ok: true, name: 'Relay (TURN)', say: `works in ${Math.round(performance.now() - at)} ms${loc ? ` over ${loc.relayProtocol || loc.protocol}` : ''}${pair && pair.currentRoundTripTime != null ? `, round trip ${Math.round(pair.currentRoundTripTime * 1000)} ms` : ''}` };
    } finally { p.close(); }
  }
  async function encoderCheck() { // which H.264 encoder screen shares get: the graphics card's, or the processor's (OpenH264)
    const p = await pcPair({ iceServers: [] }, true);
    try {
      for (let i = 0; i < 40; i++) {
        await sleepMs(200);
        const out = [...(await p.a.getStats()).values()].find((r) => r.type === 'outbound-rtp' && r.kind === 'video' && r.framesEncoded > 0 && r.encoderImplementation);
        if (out) {
          const hw = out.powerEfficientEncoder ?? !/openh264|libvpx|unknown/i.test(out.encoderImplementation);
          return { ok: hw || null, name: p.h264 ? 'H.264 encoder' : 'Video encoder (no H.264 here)', say: `${out.encoderImplementation}${hw ? ' (graphics card)' : ' (processor: screen shares cost more CPU)'}` };
        }
      }
      return { ok: false, name: p.h264 ? 'H.264 encoder' : 'Video encoder (no H.264 here)', say: 'no video encoded in 8 s' };
    } finally { p.close(); }
  }
  async function checkMic() { // the mic voice chat uses: the open one, or the picked one opened for the check-up
    const t = raw && raw.getAudioTracks()[0];
    if (t && t.readyState === 'live') return { track: t, opened: null };
    const ins = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput'), want = store.get('lpc-mic') || notBtMic(ins); // as openMic picks
    const opened = await navigator.mediaDevices.getUserMedia({ audio: want && ins.some((d) => d.deviceId === want) ? { deviceId: { exact: want } } : true });
    return { track: opened.getAudioTracks()[0], opened };
  }
  function micLine(s) {
    const set = s.getSettings(), rate = set.sampleRate || 0;
    return { ok: !rate || rate >= 44100, name: 'Mic', say: `${s.label || 'default'}: ${rate ? `${rate / 1000} kHz` : 'rate not said'}${set.channelCount ? `, ${set.channelCount} channel${set.channelCount > 1 ? 's' : ''}` : ''}${rate && rate < 44100 ? ' (phone quality: a Bluetooth headset in headset mode?)' : ''}` };
  }
  async function pttCheck(note) { // the app reads the push to talk key itself (GetAsyncKeyState), so it works behind League
    if (!client || !keys.ptt) return { ok: null, name: 'Push to talk', say: client ? 'no key set' : 'the app reads it behind games; here only while this tab is in front' };
    if (!keysOk.ptt) return { ok: false, name: 'Push to talk', say: `${keyName(keys.ptt)}: the app can’t read keys on this PC` };
    const at = performance.now();
    note(`Hold ${keyName(keys.ptt)} now…`);
    while (pttSeen < at && performance.now() - at < 6000) await sleepMs(100);
    return { ok: pttSeen >= at || null, name: 'Push to talk', say: pttSeen >= at ? `${keyName(keys.ptt)} read by the app` : `${keyName(keys.ptt)} not pressed in 6 s, so not tested` };
  }
  $('checkBtn').addEventListener('click', async () => {
    const btn = $('checkBtn'), out = $('checkOut'), lines = [], note = (t) => { out.textContent = t; };
    btn.disabled = true;
    out.hidden = false;
    let mic = null;
    const step = async (what, f) => { note(`Checking ${what}…`); try { const r = await f(); lines.push(...[].concat(r)); } catch (err) { lines.push({ ok: false, name: what, say: String(err && err.message || err) }); } };
    try {
      await step('the relay', relayCheck);
      await step('the mic', async () => { try { mic = await checkMic(); } catch (err) { return { ok: false, name: 'Mic', say: `couldn’t open it: ${err.name || err.message}` }; } return micLine(mic.track); });
      await step('the video encoder', encoderCheck); // Chromium names the encoder only while the page has a mic or camera open
      await step('push to talk', () => pttCheck(note));
      if (client && client.checkup) await step('the app', () => client.checkup());
      else lines.push({ ok: null, name: 'App parts', say: client ? 'need the next app update' : 'only in the Windows app' });
      const text = [`Premade PC check-up, ${client ? `app ${client.version}` : 'website'}, ${navigator.userAgent}, ${new Date().toISOString()}`,
        ...lines.map((l) => `${l.ok === true ? 'OK  ' : l.ok === false ? 'FIX ' : '--  '}${l.name}: ${l.say}`)].join('\n');
      note(text);
      clog(`check-up: ${lines.filter((l) => l.ok === false).map((l) => l.name).join(', ') || 'all fine'}`);
      try { await navigator.clipboard.writeText(text); notify('Check-up copied. Paste it to whoever builds the app.', true); }
      catch { notify('Check-up done. Select the report under the buttons to copy it.', true); }
    } finally { if (mic && mic.opened) mic.opened.getTracks().forEach((t) => t.stop()); btn.disabled = false; }
  });

  // ---- a phone keeps its screen on while you're in a room: one that locks itself can stop the page, and your voice with it.
  // The phone lets go of it whenever the page is out of sight, so it's asked for again when the page is back.
  async function wakeTick() {
    if (!PHONE || !navigator.wakeLock) return;
    if (peer && !wake && document.visibilityState === 'visible') {
      wake = true;
      try { const w = (wake = await navigator.wakeLock.request('screen')); w.addEventListener('release', () => { if (wake === w) wake = null; }); }
      catch { setTimeout(() => { wake = null; }, 10000); } // not now (a battery saver, say): asked again in 10 s, not on every render
    }
    if (!peer && wake && wake.release) { const w = wake; wake = null; w.release().catch(() => {}); }
  }

