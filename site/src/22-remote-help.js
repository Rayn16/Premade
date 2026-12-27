  // ---- Remote help (What's new 83, app 1.28 on the controlled side): control a friend's PC, or let one control yours,
  // like AnyDesk, with no voice room or screen share. Get a code makes this page lolprox-h<code>-0 on our connection
  // server (9 digits, new each time, gone once that friend leaves or the session ends); whoever types it in connects as
  // lolprox-h<code>-1, each says who they are ({t:'hi', name}), and they ask ({t:'ctl', on}). Control on a friend in Friends does
  // the same with a code of its own, sent as an invite to room h<code>; their page takes it by itself within a minute if
  // you're in their Friends list (the Riot ID on an invite is only what its sender's hello said: their box is the real
  // yes). Either way their app asks them in a Windows box (client.control) and answers {t:'ctl', ok, why}; only after
  // their yes does their page share their screen with you (the one picked in Settings), on a call of its own. While it's
  // on, your mouse and keys over it go to them ({t:'in'}: k m, d, u, w, kd or ku; x and y as fractions of their screen,
  // b the button, d the wheel, c the key's code), and their app puts them in. n numbers yours from 1 for each request,
  // and their side puts them in that order. {t:'ctl', st} says they paused it from their red bar, or why your input
  // can't land there (CTL_ST); your Ctrl+V sends what you copied first ({t:'in', k:'clip', text}), then the V that
  // pastes it. Taking back a request or Stop on either side ends it all: their box closes, and a late yes is undone.
  const HELP_ROOM = /^h\d{9}$/, helpOk = () => !!client && !!client.version && !newer('1.28.0', client.version);
  const helpCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e9).padStart(9, '0');
  const hSend = (c, m) => { if (c && c.open) try { c.send(m); } catch {} };
  let ctlTo = null, hs = null, ctlNext = 1; // the friend's PC you control or ask for { code, peer, conn, call, name, on, at, n, moved, xy, keys, buttons, st, paste }; yours, offered or controlled { code, peer, conn, call, track, name, asking, on }; their n to put in next
  const CTL_ST = {
    paused: (n) => `${n} paused your control: your mouse and keys do nothing there until they press Resume.`,
    admin: (n) => `${n}’s window in front runs as administrator, so it ignores your mouse and keys. Ask ${n} to click it or close it.`,
    prompt: (n) => `Windows is showing ${n} a security prompt that only they can answer.`,
  };
  const ctlWait = new Map(); // theirs that came before their turn: n -> message
  const ctlIn = (m) => { if ('x' in m) ctlTo.xy = null; hSend(ctlTo.conn, { t: 'in', n: ++ctlTo.n, ...m }); }; // a click puts the mouse where it is: no older move after it
  function helpConnect(code, name) { // you, to the PC with that code; name: the friend from Friends
    helpQuit();
    const host = `lolprox-h${code}-0`, pr = roomMsgs(new Peer(`lolprox-h${code}-1`, peerOpts));
    const t = (ctlTo = { code, peer: pr, conn: null, call: null, name: name || 'Your friend', on: false, at: performance.now(), n: 0, moved: 0, xy: null, keys: new Set(), buttons: new Set(), st: '', paste: false });
    const dial = () => {
      if (ctlTo !== t || t.conn || pr.destroyed) return;
      const c = pr.connect(host, { reliable: true });
      c.on('open', () => {
        if (ctlTo !== t) return c.close();
        t.conn = c;
        c.send({ t: 'hi', name: myName || 'A friend' });
        c.send({ t: 'ctl', on: true });
        renderRemoteHelp();
      });
      c.on('data', (m) => {
        if (ctlTo !== t || t.conn !== c || !m) return;
        if (m.t === 'hi' && typeof m.name === 'string' && !name) { t.name = m.name.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 24) || t.name; renderRemoteHelp(); } // who has the code
        if (m.t === 'ctl') helpMsg(t, m);
      });
      c.on('close', () => { if (ctlTo === t && t.conn === c) { notify(t.on ? `Control of ${t.name}’s PC ended.` : `${t.name} left.`, true); helpQuit(); } });
    };
    pr.on('open', dial);
    pr.on('error', (err) => {
      if (ctlTo !== t) return;
      if (err.type === 'peer-unavailable') return void setTimeout(dial, 3000); // their page isn't there yet
      if (err.type === 'unavailable-id') { notify('Someone else is already using that code.', true); helpQuit(); }
    });
    pr.on('call', (call) => { // their screen, after their yes
      if (ctlTo !== t || call.peer !== host) return call.close();
      t.call = call;
      call.answer();
      call.on('stream', (s) => { if (ctlTo === t) $('helpVid').srcObject = s; });
    });
    renderRemoteHelp();
  }
  function helpMsg(t, m) {
    if ('st' in m) { // paused, or why your input can't land there, from their app
      const st = Object.hasOwn(CTL_ST, m.st) ? m.st : '';
      if (!t.on || t.st === st) return;
      t.st = st;
      if (st) notify(CTL_ST[st](t.name), true);
      return renderRemoteHelp();
    }
    if (m.ok === true) { if (!t.on) { t.on = true; notify(`You’re controlling ${t.name}’s PC. Click their screen to use your mouse and keys there.`, true); } return renderRemoteHelp(); }
    if ('ok' in m) { notify(`${t.name}: ${typeof m.why === 'string' ? m.why.slice(0, 120) : 'No control.'}`, true); helpQuit(); }
  }
  function helpQuit() { // stop controlling or asking
    const t = ctlTo;
    if (!t) return;
    if (t.on) ctlLetGo();
    ctlTo = null;
    hSend(t.conn, { t: 'ctl', on: false });
    setTimeout(() => t.peer.destroy(), 300); // lets that last word go out
    $('helpVid').srcObject = null;
    if (document.fullscreenElement === $('helpVid')) document.exitFullscreen().catch(() => {});
    renderRemoteHelp();
  }
  function helpTick() { // every second
    const t = ctlTo;
    if (t && !t.on && performance.now() - t.at > 60000) { notify(t.conn ? `${t.name} didn’t answer your control request.` : `Nobody has the code ${t.code} open in Remote help.`, true); helpQuit(); }
  }
  setInterval(helpTick, 1000);
  async function helpFriend(n) { // Control on a friend in Friends
    const code = helpCode();
    const r = await fetch(`${serverUrl}/invite`, { method: 'POST', body: JSON.stringify({ id: myDevice, to: n, room: 'h' + code, key: '', lob: '' }) }).then((x) => x.json()).catch(() => ({ error: 'our server didn’t answer' }));
    if (r.error) return notify(`Couldn’t ask ${n}: ${r.error}.`, true);
    helpConnect(code, n.split('#')[0]);
    view('help');
    notify(`Asked ${n}: their Premade asks them to allow it.`, true);
  }
  function helpInvite(v) { // a friend's Control: their code, when new and they're in your Friends list
    if (hs || Date.now() / 1000 - v.at > 60 || !frRows().some((x) => acctOf(x.riot) === acctOf(v.riot))) return;
    hostStart(v.room.slice(1));
  }
  function hostStart(code = helpCode()) { // yours, offered with that code
    if (hs || !window.Peer) return;
    const pr = roomMsgs(new Peer(`lolprox-h${code}-0`, peerOpts)), h = (hs = { code, peer: pr, conn: null, call: null, track: null, name: 'A friend', asking: false, on: false });
    pr.on('connection', (c) => {
      if (hs !== h || c.peer !== `lolprox-h${code}-1` || h.conn) return void c.close(); // one friend a code
      h.conn = c;
      c.on('data', (m) => { if (hs === h && m && typeof m === 'object') hostMsg(h, m); });
      c.on('close', () => { if (hs === h) hostStop(); });
      renderRemoteHelp();
    });
    pr.on('disconnected', () => setTimeout(() => { if (hs === h && !pr.destroyed) pr.reconnect(); }, 3000));
    pr.on('error', (err) => { if (hs === h && err.type === 'unavailable-id') { hostStop(); notify('That code is taken. Get a new one.', true); } });
    renderRemoteHelp();
  }
  function hostStop(why) { // ('idle': your app ended it after 10 minutes without their input)
    const h = hs;
    if (!h) return;
    hs = null;
    if (h.on || h.asking) client.controlStop(); // closes the box as Don't allow, or ends it
    if (h.on) { hSend(h.conn, { t: 'ctl', ok: false, why: why === 'idle' ? 'Control ended after 10 minutes without use.' : 'Control ended.' }); notify(`${h.name} is no longer controlling your PC.`, true); }
    if (h.call) h.call.close();
    if (h.track) h.track.stop();
    setTimeout(() => h.peer.destroy(), 300);
    renderRemoteHelp();
  }
  async function hostMsg(h, m) {
    const say = (x) => hSend(h.conn, x);
    if (m.t === 'hi' && typeof m.name === 'string') { h.name = m.name.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 24) || 'A friend'; say({ t: 'hi', name: myName || 'Your friend' }); return renderRemoteHelp(); } // your name in answer: sent as the connection opened, it got lost now and then
    if (m.t === 'in') { if (h.on) ctlInput(m); return; } // their mouse and keys, once you let them
    if (m.t !== 'ctl') return;
    if (m.on !== true) return hostStop(); // they took it back or stopped
    if (h.on) { ctlNext = 1; ctlWait.clear(); return say({ t: 'ctl', ok: true }); } // their n starts again with each request
    if (h.asking) return;
    if (!helpOk()) return say({ t: 'ctl', ok: false, why: client && client.control ? 'Their Premade app needs updating to be controlled.' : 'They need the Premade app for Windows to be controlled.' });
    h.asking = true;
    renderRemoteHelp();
    notify(`${h.name} asks to control your PC. Answer in Premade’s window.`, true);
    const r = await client.control(h.name) || {};
    if (hs !== h) { if (r.ok) client.controlStop(); return; } // they took it back or left meanwhile
    h.asking = false;
    let s = null;
    if (r.ok) try { await client.captureSource(r.source); s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false }); } catch {}
    if (hs !== h || !s) { if (r.ok) client.controlStop(); if (s) for (const x of s.getTracks()) x.stop(); if (hs === h) { say({ t: 'ctl', ok: false, why: r.ok ? 'Their screen couldn’t be shared.' : r.why || 'They said no.' }); renderRemoteHelp(); } return; }
    h.track = s.getVideoTracks()[0];
    h.track.contentHint = 'detail'; // sharp text over a smooth frame rate
    h.track.addEventListener('ended', () => { if (hs === h) hostStop(); });
    h.on = true;
    ctlNext = 1;
    ctlWait.clear();
    h.call = h.peer.call(`lolprox-h${h.code}-1`, s);
    say({ t: 'ctl', ok: true });
    notify(`${h.name} is controlling your PC. Stop it with the red bar at the top of your screen or Ctrl+Alt+X.`, true);
    renderRemoteHelp();
  }
  function renderRemoteHelp() {
    const t = ctlTo, st = t && t.on && CTL_ST[t.st];
    $('helpTile').hidden = !t;
    $('helpTile').classList.toggle('controlling', !!t && t.on);
    $('helpName').textContent = t ? `${t.name}’s PC` : '';
    $('helpStop').textContent = t && t.on ? 'Stop control' : 'Cancel';
    $('helpFull').hidden = !t || !t.on;
    $('helpSt').textContent = !t ? '' : st ? st(t.name) : t.on ? 'Click their screen to use your mouse and keys there.' : t.conn ? `Asking ${t.name}: their Premade asks them to allow it.` : 'Connecting…';
    $('helpGo').disabled = !!t;
    const h = hs;
    $('helpMine').hidden = !h || !!h.conn;
    $('helpMine').textContent = h ? h.code.replace(/(\d{3})(?=\d)/g, '$1 ') : '';
    $('helpOffer').textContent = !h ? 'Get a code' : h.on ? 'Stop control' : 'Cancel';
    $('helpOffer').disabled = !h && !helpOk();
    $('helpMeNote').textContent = !helpOk() ? 'Update the Premade app to 1.28 or newer to let a friend control your PC.'
      : !h ? 'Get a code and give it to your friend: they type it in on their Remote help page. Your Premade asks you before they see your screen or control anything.'
      : h.on ? `${h.name} is controlling your PC. Stop it here, with the red bar at the top of your screen or Ctrl+Alt+X.`
      : h.asking ? `${h.name} asks to control your PC. Answer in Premade’s box.`
      : h.conn ? `${h.name} is connected and about to ask.` : 'Your code, for this time only. Give it to your friend; waiting for them…';
  }
  {
    const vid = $('helpVid'), on = () => !!ctlTo && ctlTo.on;
    $('helpForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const code = $('helpCode').value.replace(/\D/g, '');
      if (code.length !== 9) return notify('Type the 9 digits of your friend’s code.', true);
      if (hs && hs.code === code) return notify('That’s your own code: give it to your friend.', true);
      $('helpCode').value = '';
      helpConnect(code);
    });
    $('helpStop').addEventListener('click', helpQuit);
    $('helpOffer').addEventListener('click', () => (hs ? hostStop() : hostStart()));
    // Full screen: their whole screen on yours, and Windows' own keys (the Windows key, Alt+Tab, Alt+F4) go to their PC
    // too where Chromium can take them (keyboard lock); Esc stays yours, to leave full screen
    $('helpFull').addEventListener('click', () => { vid.focus({ preventScroll: true }); vid.requestFullscreen().then(() => navigator.keyboard && navigator.keyboard.lock(['MetaLeft', 'MetaRight', 'Tab', 'F4'])).catch(() => {}); });
    vid.addEventListener('mousemove', (ev) => {
      const q = on() && vidAt(vid, ev);
      if (!q) return;
      if (!ctlTo.xy) setTimeout(ctlMove, Math.max(0, ctlTo.moved + 30 - performance.now())); // at most every 30 ms, the last one too
      ctlTo.xy = q;
    });
    vid.addEventListener('pointerdown', (ev) => { if (on()) vid.setPointerCapture(ev.pointerId); }); // a button let go off their screen comes here too
    vid.addEventListener('mousedown', (ev) => { if (!on()) return; ev.preventDefault(); const q = vidAt(vid, ev); vid.focus({ preventScroll: true }); if (q) { ctlTo.buttons.add(ev.button); ctlIn({ k: 'd', b: ev.button, ...q }); } });
    vid.addEventListener('mouseup', (ev) => { if (on() && ctlTo.buttons.delete(ev.button)) ctlIn({ k: 'u', b: ev.button, ...vidAt(vid, ev) }); });
    vid.addEventListener('contextmenu', (ev) => { if (on()) ev.preventDefault(); });
    vid.addEventListener('wheel', (ev) => { if (!on()) return; ev.preventDefault(); ctlIn({ k: 'w', d: Math.round(-ev.deltaY * (ev.deltaMode ? 40 : 1.2)) }); }, { passive: false });
    vid.addEventListener('keydown', (ev) => {
      if (!on()) return;
      if (ev.code === 'KeyV' && ev.ctrlKey && !ev.altKey && !ev.metaKey && !ev.repeat) { ctlTo.paste = true; setTimeout(ctlPaste); return; } // Chromium's paste comes first, with what you copied
      ev.preventDefault();
      ctlTo.keys.add(ev.code);
      ctlIn({ k: 'kd', c: ev.code });
    });
    vid.addEventListener('keyup', (ev) => { if (!on()) return; ev.preventDefault(); ctlTo.keys.delete(ev.code); ctlIn({ k: 'ku', c: ev.code }); });
    vid.addEventListener('blur', () => { if (on()) ctlLetGo(); }); // nothing stays held down
    vid.addEventListener('fullscreenchange', () => { if (document.fullscreenElement !== vid && navigator.keyboard) navigator.keyboard.unlock(); });
    renderRemoteHelp();
  }
  function ctlMove() { const t = ctlTo; if (t && t.on && t.xy) { ctlIn({ k: 'm', ...t.xy }); t.moved = performance.now(); } }
  function ctlPaste(text) { // your Ctrl+V: the text you copied goes on their clipboard, then the V pastes it there (just the V when there's none)
    const t = ctlTo;
    if (!t || !t.on || !t.paste) return;
    t.paste = false;
    if (text) ctlIn({ k: 'clip', text: text.slice(0, 20000) });
    t.keys.add('KeyV');
    ctlIn({ k: 'kd', c: 'KeyV' });
  }
  function ctlLetGo() { for (const c of ctlTo.keys) ctlIn({ k: 'ku', c }); for (const b of ctlTo.buttons) ctlIn({ k: 'u', b }); ctlTo.keys.clear(); ctlTo.buttons.clear(); }
  function ctlInput(m) { // theirs in their order; one lost is skipped once 100 wait for it
    if (!Number.isInteger(m.n) || m.n < ctlNext) return;
    ctlWait.set(m.n, m);
    if (ctlWait.size > 100) ctlNext = Math.min(...ctlWait.keys());
    for (let x; (x = ctlWait.get(ctlNext)); ctlNext++) { ctlWait.delete(ctlNext); client.controlInput(x); }
  }
  document.addEventListener('paste', (ev) => { if (ctlTo && ctlTo.paste) { ev.preventDefault(); ctlPaste(ev.clipboardData && ev.clipboardData.getData('text/plain')); } }, true); // your Ctrl+V on their screen, wherever Chromium sends its paste
  if (client && client.on) client.on('control-end', hostStop); // the red bar's Stop, Ctrl+Alt+X, 10 minutes without input, or the page reloading
  if (client && client.on) client.on('control-state', (st) => { if (hs && hs.on) hSend(hs.conn, { t: 'ctl', st }); }); // Pause on the red bar, or why their input can't land
  // a screen call that never delivered a stream, or whose connection has been broken for 10 s, gets replaced so the
  // sender can reopen it. Not one that only shows no new frames: a still screen, a minimized window being shared or
  // this window minimized (Windows stops drawing it) all look like that, and restarting cut the share off each time.
  function screenFrozen(v, now) {
    if (!v.call) return false;
    if (!v.streamAt) return now - v.callAt > 15000;
    const pc = v.call.peerConnection;
    if (!pc || !['disconnected', 'failed'].includes(pc.iceConnectionState)) { v.okAt = now; return false; }
    return now - v.okAt > 10000;
  }
  // Each watcher gets the size they watch (What's new 89): your tile's height, rounded up to 360, 540, 720, 1080 or 1440,
  // the screen's in full screen or the Pop out window's ({t:'see', h}), so a small tile costs the sharer's upload little.
  // Their app answers what holds it back every 3 s ({t:'shq', why}), shown on the tile with the size and frame rate you get.
  function seeWant(v) {
    const px = document.pictureInPictureElement === v.vid && v.pip ? v.pip.height : document.fullscreenElement === v.vid ? screen.height : v.vid.getBoundingClientRect().height;
    const h = [360, 540, 720, 1080, 1440].find((x) => x >= px * (v.z || 1) * devicePixelRatio * 0.9) || 2160; // zoomed in: sharper
    return cam && cam.call === v.call ? Math.max(720, h) : h; // the overlay reads the same call
  }
  // A screen nobody can see right now is paused (What's new 196): Premade minimized, in the tray or under a game that
  // fills its screen (app 1.53's frontApp hid), or the room not on screen (another page).
  // Their app stops making it for you ({t:'see', idle}: its encoding off), so neither PC spends anything on it, and
  // it's back the moment you look, on the same call. Never while it's popped out, full screen or the overlay's.
  const seeIdle = (v, p) => !(document.pictureInPictureElement === v.vid || document.fullscreenElement || (cam && cam.p === p)) && (!!(front && front.hid) || !v.vid.getBoundingClientRect().height);
  const SHQ_WHY = { bandwidth: 'held back by their upload', cpu: 'held back by their PC', other: 'held back', still: 'their screen is still' };
  function seeStats(v, p) {
    v.call.peerConnection.getStats().then((st) => st.forEach((r) => {
      if (r.type !== 'inbound-rtp' || r.kind !== 'video' || !r.frameHeight) return;
      v.tile.querySelector('.shq').textContent = [`${r.frameHeight}p`, `${Math.round(r.framesPerSecond || 0)} fps`, SHQ_WHY[v.why]].filter(Boolean).join(' · ');
      // What's new 250: once a minute in your connection log too, so what reached you is in your log, not only theirs
      if (performance.now() - (v.logAt || 0) > 60000) { v.logAt = performance.now(); clog(`screen from ${nameOf(p)}: ${r.frameWidth || 0}x${r.frameHeight} ${Math.round(r.framesPerSecond || 0)} fps, ${SHQ_WHY[v.why] || 'nothing held back'}, ${r.packetsLost | 0} packets lost, ${r.freezeCount | 0} freezes`); }
    })).catch(() => {});
  }
  function popTile(v) { // Pop out: the screen in its own window on top of your other apps (Chromium's picture in picture)
    const b = v.tile.querySelector('.pop');
    b.hidden = !document.pictureInPictureEnabled;
    b.addEventListener('click', () => {
      if (document.pictureInPictureElement === v.vid) return void document.exitPictureInPicture().catch(() => {});
      v.vid.requestPictureInPicture().then((w) => { v.pip = w; }).catch((e) => notify(`Couldn’t pop out the screen: ${e.message}`, true));
    });
    v.vid.addEventListener('enterpictureinpicture', () => { b.textContent = 'Pop in'; });
    v.vid.addEventListener('leavepictureinpicture', () => { b.textContent = 'Pop out'; v.pip = null; });
  }
  function hideScreen(p, hide) {
    if (hide) screensHidden.add(nameOf(p));
    else screensHidden.delete(nameOf(p));
    store.set('lpc-screens-hidden', JSON.stringify([...screensHidden].slice(-50)));
    seeTick();
    render();
  }
  function seeOff(p) {
    const v = seen.get(p);
    seen.delete(p);
    if (document.pictureInPictureElement === v.vid) document.exitPictureInPicture().catch(() => {});
    v.tile.remove();
    tell(p, { t: 'see', on: false });
    if (v.call && !(cam && cam.call === v.call)) v.call.close();
  }
  function seeCall(call, p) {
    const v = seen.get(p);
    if (v.call && v.call !== call && !(cam && cam.call === v.call)) v.call.close();
    v.call = call;
    v.callAt = performance.now();
    v.streamAt = 0;
    call.on('stream', (s) => {
      if (seen.get(p) !== v || v.call !== call) return;
      v.vid.srcObject = s;
      v.okAt = v.streamAt = performance.now();
      v.vid.play().catch((e) => { if (e.name === 'NotAllowedError') { v.vid.muted = true; v.vid.play().catch(() => {}); } }); // their sound; muted if the browser won't play it yet (unmute in its controls)
    });
    call.on('close', () => { if (seen.get(p) === v && v.call === call) { v.call = null; v.vid.srcObject = null; } });
  }
