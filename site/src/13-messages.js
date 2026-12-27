  // ---- messages between players: {t:'hi', name, key} on connecting (key: proof of the room's password, see below),
  // when the name changes and every 5 s; then {t:'me', champ, team, dead, respawn, fx, range, ready, rm} on being
  // let in, when it changes and every 5 s (fx: the effects on your voice; range: your hearing range; ready: your setup
  // for the ready check; rm: the room's game mode as you have it, which counts only from the host, see takeMode),
  // vq: your voice connection setting, Normal, Faster or Less data (see callPeer),
  // {t:'face', img} when it changes, {t:'pos', x, y} on every tracked frame, {t:'talk', s, g} every 5 s,
  // {t:'chat', id, text, re, att} and the rest of the room chat's (below), {t:'ready?'} for a ready check, {t:'guess'} to the host for Guess the voice, {t:'echo'} when your
  // speakers send their voice back (echo check), {t:'timer'} for an enemy timer, {t:'cg'} for custom games
  // (Customs), and {t:'bye'} when leaving. The host sends {t:'lock', key, remove} and {t:'removed'}, and its
  // 'me' adds the voice swap (sw), the room games' teams (tm) and roles (ro), the mics it muted for everyone (hm), the
  // last game's MVP (mv) and a Fearless series (fs); the mock draft and the MVP vote have messages of their own
  // (room games, below).
  const posMsg = () => ({ t: 'pos', x: +me.x.toFixed(4), y: +me.y.toFixed(4) });
  const meMsg = () => ({
    t: 'me', ...mine, fx: fxNow, range, ready: readyNow(), rm, st: myStatus(), min: league ? Math.floor(gameNow() / 60) : 0, vq: opts.voice, lol: lolShare(), lend: opts.lendScreen && !!share, see: opts.roomScreen && !!share,
    ...(sw.n && slot === hostSlot() && { sw: { n: sw.n, map: sw.map, pitch: sw.pitch, sc: sw.sc, left: Math.max(0, Math.round(sw.next - performance.now())) } }),
    ...(teams.n && slot === hostSlot() && { tm: teams }), ...(roles.n && slot === hostSlot() && { ro: roles }),
    ...(hm.n && slot === hostSlot() && { hm }), ...(roomKey && slot === hostSlot() && { hide: hideTo }), ...(mv.n && slot === hostSlot() && { mv }), ...(fs.n && slot === hostSlot() && { fs }),
  });
  let faceSent = '';
  let teams = { n: 0, a: [], b: [] }, roles = { n: 0, map: {} }; // room games: the host's balanced teams and roles
  function send(m) { for (const p of peers.values()) for (const c of p.conns) c.send(m); }
  function sendOnce(m) { for (const p of peers.values()) { const [c] = p.conns; if (c) c.send(m); } } // for what mustn't arrive twice
  function onData(id, m) {
    const p = peers.get(id);
    if (!p || !m || typeof m !== 'object') return;
    if (m.t === 'hi' && typeof m.name === 'string') { p.name = m.name.slice(0, 24); applyPlayerAudio(p); }
    if (m.t === 'bye') { drop(id, false, true); for (const c of p.conns) c.close(); return; }
    if (/^(chat|part|fpart|fileGet|fileGone|pin|react|chatEdit|chatDel|typing|chatHist|chatAsk)$/.test(m.t)) return chatMsg(p, m);
    if (m.t === 'ready?') { notify(`${nameOf(p)} started a ready check`, true); checkWindow().then(() => send(meMsg())); return; }
    if (m.t === 'echo') return echoMine(p);
    if (m.t === 'watch') { p.watch = m.on === true; return lendTick(); } // a teammate asking for your screen while they're dead, or done
    if (m.t === 'see') { p.wantSee = m.on === true; p.seeH = +m.h > 0 ? Math.min(2160, +m.h) : 0; p.seeIdle = m.idle === true; return lendTick(); } // someone in the room asking to watch your screen (Screens in the room), or done; h: how tall their tile is
    if (m.t === 'shq') { const v = seen.get(p); if (v && typeof m.why === 'string') v.why = m.why; return; } // what holds back their screen you watch
    if (m.t === 'pt') return void ptMsg(p, m);
    if (m.t === 'guess') return takeGuess(p.slot, m);
    if (/^(draft|draftA|draftEnd|mvp|mvpV|mvpR)$/.test(m.t)) return gameMsg(p.slot, m);
    if (m.t === 'chess') return chTake(p, m.g);
    if (m.t === 'lc') return lcTake(p, m.g);
    if (m.t === 'wt') return wtTake(p, m.w);
    if (m.t === 'lock' && p.slot === hostSlot() && /^[a-z]{6}$/.test(m.key)) {
      const out = peers.get(m.remove);
      if (!roomKey) notify(`${nameOf(p)} hid the room`);
      roomKey = m.key;
      if (typeof m.out === 'string' && mineIds().has(acctOf(m.out))) hideOut = true;
      if (out) { notify(`${nameOf(p)} removed ${nameOf(out)} from the room`); const cs = [...out.conns]; drop(m.remove, true); cs.forEach((c) => c.close()); }
      return keyChanged();
    }
    if (m.t === 'removed' && p.slot === hostSlot()) { leaveRoom(); return say('The host removed you from the room.'); }
    if ((m.t === 'timer' || m.t === 'call') && league && m.g === league.room && teamOf(p) !== 'enemy') return void fromTeam(m, nameOf(p));
    if (m.t === 'cg') return void takeCustoms(m.g);
    if (m.t === 'pos' && Number.isFinite(m.x) && Number.isFinite(m.y)) p.pos = { x: clamp(m.x), y: clamp(m.y), t: performance.now() };
    if (m.t === 'me') {
      p.champ = typeof m.champ === 'string' && /^[A-Za-z0-9]{1,30}$/.test(m.champ) ? m.champ : '';
      p.team = m.team === 'ORDER' || m.team === 'CHAOS' ? m.team : '';
      p.dead = m.dead === true;
      p.respawn = Number.isFinite(m.respawn) ? Math.max(0, Math.min(300, Math.round(m.respawn))) : 0;
      p.fx = Array.isArray(m.fx) ? m.fx.filter((n) => typeof n === 'string' && Object.hasOwn(FX, n)).slice(0, 8) : [];
      p.range = Number.isFinite(m.range) ? Math.max(600, Math.min(3000, m.range)) : 1200;
      const r = m.ready && typeof m.ready === 'object' ? m.ready : null;
      p.ready = r && { mic: String(r.mic), share: r.share === true, map: r.map === true, app: String(r.app).slice(0, 12), win: String(r.win), ptt: r.ptt === true, bt: r.bt === true, clip: r.clip === true, phone: r.phone === true };
      checkVersion(p);
      const vq = m.vq === 'fast' || m.vq === 'low' ? m.vq : 'normal';
      if (vq !== p.vq) { p.vq = vq; if (p.call && slot < p.slot) callPeer(id); useBitrate(p); } // a new call with their new setting
      p.st = Object.hasOwn(STATUS, m.st) ? m.st : '';
      p.min = Number.isFinite(m.min) ? Math.max(0, Math.min(300, Math.floor(m.min))) : 0;
      p.lol = lolOf(m.lol);
      p.lend = m.lend === true;
      p.see = m.see === true;
      takeMode(m.rm, p.slot);
      takeSwap(m.sw, p.slot);
      if (p.slot === hostSlot()) { takeTeams(m.tm); takeRoles(m.ro); takeHostMute(m.hm, p.slot); takeHide(m.hide); takeMvp(m.mv, p.slot); takeFs(m.fs); }
      if (p.champ) ddSoon();
    }
    if (m.t === 'face' && typeof m.img === 'string' && m.img.startsWith('data:image/jpeg;base64,') && m.img.length < 12000) p.face = m.img;
    if (m.t === 'talk' && Number.isFinite(m.s) && m.g && typeof m.g === 'object') {
      p.talk = Math.max(0, m.s);
      p.heat = new Float32Array(HEAT * HEAT);
      for (const [k, v] of Object.entries(m.g)) if (+k >= 0 && +k < HEAT * HEAT && Number.isFinite(v)) p.heat[+k] = Math.max(0, v);
      return;
    }
    volumes();
  }

  // ---- letting players in. Both ends say hi; whoever proves they know the room's password (or both have none) is
  // let in: a card, positions, and voice (the lower slot places the call). Until then they get nothing but your hi,
  // and what they send waits. A locked room turns the others away with {t:'locked'}.
  // ponytail: players who join within a few seconds of each other get two data connections (each dialled
  // the other). Both stay, and a player leaves the list once their last one closes. Fine for 10 players.
  let roomKey = ''; // the room's password once the host locks it
  const pending = new Map(); // peer id -> { conns, early: what they sent before their hi checked out, call }
  const hostSlot = () => Math.min(slot, ...[...peers.values()].map((p) => p.slot)); // the host: lowest slot, normally whoever made the room
  const hex = (b) => Array.from(new Uint8Array(b), (v) => v.toString(16).padStart(2, '0')).join('');
  // ponytail: the proof is a hash of the password and both ids, so it's no use to anyone else, but whoever gets one could
  // try every 6-letter password against it offline. Our server passes nothing to anyone without the password (serverKey,
  // below), so a stranger can't get one; fine among friends, a longer password if that ever matters
  const proof = async (from, to) => (roomKey ? hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${roomKey}|${from}|${to}`))) : '');
  // Our server checks it too (server/worker.js): each time your connection to it opens you send a hash of the password
  // you know ('' for none). In a locked room it passes nothing between you and the others until that matches, and
  // turns you away if it doesn't (error 'invalid-key'). The host sends it when locking, with out: whom it removed.
  const serverKey = async () => (roomKey ? hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`premade|${room}|${roomKey}`))) : '');
  const keyTo = (p, key, out) => { if (p && p.open && !p.backup) p.socket.send({ type: 'LOCK', payload: out ? { key, out } : { key } }); };
  async function toServer(out) { const p = peer, key = await serverKey(); if (p === peer) keyTo(p, key, out); }
  const welcome = (c) => {
    c.send(meMsg());
    if (faceSent) c.send({ t: 'face', img: faceSent });
    if (fresh(me)) c.send(posMsg());
    if (customs.length) c.send({ t: 'cg', g: customs }); // the inhouse ladder's games (Customs)
  };
  // The voice call's own settings, for your side of it. Either of you on Less data: 60 ms packets (fewer packets, so
  // much less overhead) at 16 kbps, and nothing sent while silent (DTX), both ways. You on Faster: your friends send you
  // 10 ms packets instead of 20, so their voice arrives sooner. The packet size a side asks for (ptime) is what the
  // other sends it, so each side asks in its own offer or answer.
  const lowCall = (p) => opts.voice === 'low' || (!!p && p.vq === 'low');
  const sdpFor = (p) => (sdp) => {
    const pt = (/a=rtpmap:(\d+) opus\/48000\/2/i.exec(sdp) || [])[1], ms = lowCall(p) ? 60 : opts.voice === 'fast' ? 10 : 0;
    if (!pt || !ms) return sdp;
    sdp = sdp.replace(/a=ptime:\d+\r\n/g, '').replace(new RegExp(`(a=rtpmap:${pt} opus/48000/2\r\n)`, 'i'), `$1a=ptime:${ms}\r\n`);
    return ms === 60 ? sdp.replace(new RegExp(`a=fmtp:${pt} [^\r\n]*`), (f) => (f.includes('usedtx') ? f : f + ';usedtx=1')) : sdp;
  };
  function callPeer(id) { const call = peer.call(id, mic, { sdpTransform: sdpFor(peers.get(id)) }); if (call) useCall(call); }
  const answer = (call) => { call.answer(mic, { sdpTransform: sdpFor(peers.get(call.peer)) }); useCall(call); };
  function adopt(conn) {
    if (!inRoom(conn.peer)) return conn.close();
    const owner = peer;
    watchIce(conn);
    conn.on('open', async () => {
      if (peer !== owner) return conn.close(); // opened after you left
      const p = peers.get(conn.peer);
      if (p) p.conns.add(conn);
      else {
        if (!pending.has(conn.peer)) pending.set(conn.peer, { conns: new Set(), early: [], call: null });
        pending.get(conn.peer).conns.add(conn);
      }
      const key = await proof(peer.id, conn.peer);
      if (peer !== owner) return;
      conn.send({ t: 'hi', name: myName, key });
      if (p && peers.get(conn.peer) === p) welcome(conn);
    });
    conn.on('data', (m) => (peers.has(conn.peer) ? onData(conn.peer, m) : onPending(conn, m)));
    conn.on('close', () => {
      const pd = pending.get(conn.peer), p = peers.get(conn.peer);
      if (pd && pd.conns.delete(conn) && !pd.conns.size) { pending.delete(conn.peer); if (pd.call) pd.call.close(); }
      if (p && p.conns.delete(conn) && !p.conns.size) drop(conn.peer);
    });
  }
  async function onPending(conn, m) {
    const pd = pending.get(conn.peer);
    if (!pd || !m || typeof m !== 'object') return;
    // only someone who just came in, and whom nobody let in, leaves on {t:'locked'}: a stranger with a wrong or old
    // password sends it too, and mustn't push out anyone who's in
    if (m.t === 'locked') { if (!peers.size && performance.now() - joinedAt < 20000) lockedOut(); return; }
    if (m.t !== 'hi' || typeof m.name !== 'string') { if (pd.early.length < 50) pd.early.push(m); return; }
    const ok = (typeof m.key === 'string' ? m.key : '') === (await proof(conn.peer, peer.id));
    if (pending.get(conn.peer) !== pd) return; // let in on another connection meanwhile, or you left
    if (ok) letIn(conn.peer, m.name);
    else if (roomKey) { conn.send({ t: 'locked' }); setTimeout(() => conn.close(), 1000); }
    // else their room has a password you don't know, and they turn you away
  }
  function letIn(id, name) {
    const pd = pending.get(id);
    pending.delete(id);
    const p = rec(id);
    p.name = name.slice(0, 24);
    applyPlayerAudio(p);
    dropped.delete(p.slot);
    for (const c of pd.conns) { p.conns.add(c); welcome(c); }
    hello(p);
    getResume(p);
    if (slot === hostSlot() && roomKeep.size) tell(p, chatHist()); // the room's recent chat, for whoever joins (older apps only ask the host)
    keepReady.then(() => { if (peers.get(id) === p) { p.asked = true; tellOnce(p, { t: 'chatAsk', ids: [...roomKeep.keys()].slice(-KEEP) }); } }); // what they have that you missed
    for (const m of pd.early) onData(id, m); // first, so the call is made with their settings
    if (pd.call) answer(pd.call);
    else if (slot < p.slot) callPeer(id);
    volumes();
  }
  function lockedOut() {
    if (!peer) return;
    const code = room, wrong = !!roomKey;
    leaveRoom();
    $('code').value = code.toUpperCase();
    $('key').hidden = false;
    $('key').value = '';
    $('key').focus();
    say(wrong ? 'That password is wrong or out of date. Ask the host for the new one.' : 'This room is locked. Type its password to join.');
  }
  const setHash = () => history.replaceState(null, '', '#' + room + (roomKey ? '.' + roomKey : '')); // app 1.41 rejoins it after the page crashes
  function keyChanged() {
    setHash(); render(); pushDiscord();
    if (peer && peer.backup && roomKey) peer.disconnect(); // it just got a password: off the backup, waiting for our server
  }
  // Hide room (What's new 147): the host's lock, plus the friends it's shared with (hideTo, their Riot IDs), who find it in
  // their Open voice rooms with its password (updateRoomListing; our server lists it only for them). The ticks are kept
  // for the next room you hide (lpc-hide-allow), and ride in the host's 'me' (hide), so the next host keeps them.
  let hideTo = [], hideOut = false; // hideOut: the host unticked you, so your page doesn't keep the password once you leave
  $('lockBtn').addEventListener('click', () => {
    if (!peer || roomKey || hostSlot() !== slot) return;
    roomKey = newCode(6);
    hideTo = load('lpc-hide-allow', []);
    if (!Array.isArray(hideTo)) hideTo = [];
    roomListed = true;
    send({ t: 'lock', key: roomKey });
    send(meMsg());
    updateRoomListing();
    toServer();
    notify('Room hidden: only the friends you tick under Who can see it find it. Anyone else needs your invite link or the password.', true);
    keyChanged();
  });
  // Unticking someone gives the room a new password (out: them), so whoever was in stays, but can't come back after leaving
  function hideTick(n, on) {
    if (!roomKey || !isHost()) return;
    hideTo = hideTo.filter((x) => acctOf(x) !== acctOf(n)).concat(on ? [n] : []).slice(-50);
    store.set('lpc-hide-allow', JSON.stringify(hideTo));
    if (!on) { roomKey = newCode(6); send({ t: 'lock', key: roomKey, out: n }); toServer(); }
    send(meMsg());
    updateRoomListing();
    keyChanged();
  }
  const takeHide = (h) => { if (!Array.isArray(h) || !roomKey) return; hideTo = h.filter((n) => typeof n === 'string' && RIOT_ID.test(n)).slice(0, 50); if (hideTo.length) roomListed = true; };
  function renderHide() { // the host's ticks: friends with Premade, and whoever's ticked
    const box = $('hideBox'), show = !!peer && !!roomKey && isHost();
    box.hidden = !show;
    if (!show) return;
    const on = new Set(hideTo.map(acctOf)), names = frRows().filter((x) => x.has || on.has(acctOf(x.riot))).map((x) => x.riot);
    for (const n of hideTo) if (!names.some((x) => acctOf(x) === acctOf(n))) names.push(n);
    const k = JSON.stringify([names, [...on]]);
    if (box.dataset.key === k) return;
    box.dataset.key = k;
    $('hideNote').textContent = names.length ? 'Ticked friends see this room in their Open voice rooms and can join it. Nobody else sees it.' : 'Your friends with Premade show here to tick.';
    $('hideList').replaceChildren(...names.map((n) => {
      const c = Object.assign(document.createElement('input'), { type: 'checkbox', checked: on.has(acctOf(n)) }), l = Object.assign(document.createElement('label'), { className: 'check' });
      c.addEventListener('change', () => hideTick(n, c.checked));
      l.append(c, ` ${n}`);
      return l;
    }));
  }
  // The host removes someone: the others get a new password (they drop that player too), and that player is told
  function removePlayer(id) {
    const p = peers.get(id);
    if (!p || hostSlot() !== slot || !confirm(`Remove ${nameOf(p)} from the room? The room gets a new password, so they can't come back.`)) return;
    roomKey = newCode(6);
    for (const [qid, q] of peers) for (const c of q.conns) c.send(qid === id ? { t: 'removed' } : { t: 'lock', key: roomKey, remove: id });
    toServer(id);
    const cs = [...p.conns];
    drop(id, true);
    setTimeout(() => cs.forEach((c) => c.close()), 1000); // once the message is out
    notify(`You removed ${nameOf(p)}. The room has a new password.`, true);
    keyChanged();
  }
  // The host mutes a noisy mic for everyone (a fan, a TV, loud keys): everyone's page silences that player, and the
  // player's own page switches their mic off and says why. hm rides in the host's 'me' message.
  function takeHostMute(h, from) {
    if (!h || typeof h !== 'object' || !Number.isInteger(h.n) || h.n < 1 || (h.n <= hm.n && from === hmBy) || !slotsOk(h.s)) return;
    const was = hostMuted(slot);
    hmBy = from;
    hm = { n: h.n, s: [...new Set(h.s)] };
    if (hostMuted(slot) !== was) notify(hostMuted(slot) ? 'The host muted your mic for everyone: something in the background, like a fan, a TV or loud keys, was coming through. You still hear everyone, and the host can unmute you.' : 'The host unmuted your mic.', true);
    applyMic();
    volumes();
    render();
  }
  function hostMute(p) {
    if (!isHost()) return;
    takeHostMute({ n: nextN(hm.n), s: hostMuted(p.slot) ? hm.s.filter((s) => s !== p.slot) : [...hm.s, p.slot] }, slot);
    send(meMsg());
    notify(hostMuted(p.slot) ? `You muted ${nameOf(p)}’s mic for everyone. They see why.` : `You unmuted ${nameOf(p)}’s mic.`, true);
  }
  // A new call replaces the old one, which is how a player who rejoined gets voice again. A call that breaks is placed
  // again a second later by whoever places calls (the lower slot), while you're still connected to that player.
  function useCall(call) {
    const p = rec(call.peer);
    const old = p.call;
    p.call = call;
    p.rate = null;
    if (old) old.close();
    watchIce(call);
    call.on('stream', (s) => {
      if (p.call !== call) return;
      for (const r of call.peerConnection.getReceivers()) if (r.track && r.track.kind === 'audio' && 'jitterBufferTarget' in r) {
        try { r.jitterBufferTarget = opts.voice === 'fast' ? 40 : 80; } catch {}
      } else if (r.track && r.track.kind === 'audio' && 'playoutDelayHint' in r) {
        try { r.playoutDelayHint = opts.voice === 'fast' ? 0.04 : 0.08; } catch {}
      }
      p.audio.srcObject = s;
      privacyCode(call.peerConnection).then((c) => { if (p.call === call) { p.privacy = c; if (helpId === call.peer) renderHelp(); } }).catch(() => {});
      if (p.linkStatus === 'reconnecting') { p.linkStatus = 'reconnected'; p.linkReason = 'voice audio resumed'; p.recoveryAt = Date.now(); }
      else p.linkStatus = 'connected';
      p.audio.play().catch(() => {});
      if (p.src) p.src.disconnect();
      p.src = ac.createMediaStreamSource(s);
      p.src.connect(p.clear);
      p.src.connect(p.scr.in);
      p.src.connect(p.an);
      p.src.connect(p.echo, 0, 1);
      useBitrate(p);
      volumes();
    });
    call.on('close', () => {
      if (p.call !== call) return;
      p.call = null;
      p.audio.srcObject = null;
      p.linkStatus = 'reconnecting';
      p.linkReason = 'the voice call closed; retrying';
      render();
      setTimeout(() => { if (peers.get(call.peer) === p && !p.call && slot < p.slot && p.conns.size && peer && !peer.disconnected) callPeer(call.peer); }, 1000);
    });
  }
  // Faster reconnect: a connection whose path has stopped working for 10 s (a Wi-Fi blip, a new address after a
  // router restart) is closed, so it's dialled or called again now. WebRTC itself waits about 30 s before giving up.
  // Not 3 s: WebRTC says disconnected after 2.5 s without a packet, which a busy upload (a screen share) or a PC
  // under load reaches without the path being broken, and closing then pushed friends out of the room.
  const watchIce = (c) => c.on('iceStateChanged', (s) => {
    const p = peers.get(c.peer);
    if (p) {
      p.lastIce = s;
      if (s === 'disconnected' || s === 'failed') {
        p.linkStatus = 'reconnecting';
        p.linkReason = s === 'failed' ? 'the WebRTC path failed' : 'the network path was interrupted';
        if (s === 'failed') bump('h', 'fail');
      } else if (s === 'connected' || s === 'completed') {
        if (p.linkStatus === 'reconnecting') { p.linkStatus = 'reconnected'; p.linkReason = 'connection recovered automatically'; p.recoveryAt = Date.now(); }
      }
      render();
    }
    if (s === 'failed') { c.close(); return; }
    if (s === 'disconnected') setTimeout(() => {
      if (c.peerConnection && ['disconnected', 'failed'].includes(c.peerConnection.iceConnectionState)) c.close();
    }, 10000);
  });

  async function openPeer(id, backup) {
    await turnReady();
    return new Promise((resolve, reject) => {
      const p = roomMsgs(new Peer(id, backup ? { ...peerOpts, ...backOpts } : peerOpts));
      p.backup = backup;
      const fail = (err) => { p.destroy(); reject(err); };
      p.once('error', fail);
      p.once('open', () => { p.off('error', fail); resolve(p); });
    });
  }
  async function claimSlot(backup = false) {
    for (let s = 0; s < SLOTS; s++) {
      try { return [await openPeer(idFor(s), backup), s]; } catch (err) {
        if (err.type === 'unavailable-id') continue;
        if (backup || !backOpts || roomKey) throw err;
        return claimSlot(true);
      }
    }
    throw { type: 'room-full' };
  }
  // Which server a room's Peer reconnects to; the calls it has stay. PeerJS has no option for it, so this sets the
  // address inside its socket (the page loads exactly peerjs@1.5.4)
  function useServer(p, backup) {
    const o = backup ? backOpts : peerOpts;
    p.backup = backup;
    p.ids = null; // the other server's list
    p.turnAt = 0;
    p.socket._baseUrl = `${o.secure ? 'wss' : 'ws'}://${o.host}:${o.port}${o.path}peerjs?key=peerjs`;
  }
  // On the backup, every 30 s: back to our server once it answers, where new players look first
  setInterval(async () => {
    const p = peer;
    if (!p || !p.backup || !(await fetch(`${serverUrl}/rooms`, { signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false)) || p !== peer || !p.backup) return;
    p.disconnect(); // and reconnectRoomServer tries ours first
  }, local ? 3000 : 30000);
  const roomNote = () => (peer && peer.backup ? 'Our server is down, so this room runs on a backup. Voice and chat work, but the room isn’t in Open voice rooms: send friends the code or invite link.' : '');
  const lostNote = () => (roomKey ? 'Our server isn’t answering, and hidden rooms need it to let anyone new in. ' : 'Lost the room server, reconnecting. ') + 'Voice with the players already here keeps working.';

