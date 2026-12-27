  // ---- joining and leaving
  function reconnectRoomServer(owner = peer, immediate = false) {
    if (!owner || owner !== peer || owner.destroyed || !owner.disconnected || roomReconnectTimer) return;
    if (!navigator.onLine) { say('Internet disconnected. Voice with people already here keeps working; Premade will reconnect when you’re back online.'); render(); return; }
    const n = roomReconnectAttempt++, delay = immediate && !n ? 0 : Math.min(30000, 1000 * 2 ** Math.min(n, 5)); // at once only the first time: a server that's down was asked again without a pause
    roomReconnectTimer = setTimeout(() => {
      roomReconnectTimer = null;
      if (owner !== peer || owner.destroyed || !owner.disconnected) return;
      useServer(owner, !!backOpts && !roomKey && n % 2 === 1); // ours first, then the backup, in turn
      try { owner.reconnect(); } catch { reconnectRoomServer(owner); }
    }, delay);
  }
  window.addEventListener('online', () => { roomReconnectAttempt = 0; reconnectRoomServer(peer, true); });
  window.addEventListener('offline', () => { if (peer) { say('Internet disconnected. Voice with people already here keeps working; Premade will reconnect when you’re back online.'); render(); } });
  async function joinRoom(code, auto = false, key = '', created = false) {
    code = cleanRoom(code || '');
    if (peer || joining) return;
    if (!code) return say('Type the room code your friend sent you.');
    if (!window.Peer) return say('The voice library did not load. Reload the page and try again.');
    joining = true;
    $('createBtn').disabled = $('joinBtn').disabled = true;
    if (!myName) setName('');
    room = code;
    keepLoad(code);
    roomKey = cleanKey(key);
    prefix = `lolprox-${room}-`;
    let key0 = '';
    try {
      say('Waiting for your microphone…');
      if (!raw) await getMic().catch((err) => { throw { type: /^(NotAllowed|NotFound|NotReadable|Overconstrained|Security)Error$/.test(err.name) ? 'no-mic' : 'mic-setup', err }; });
      say('Joining the room…');
      key0 = await serverKey();
      [peer, slot] = await claimSlot();
    } catch (err) {
      peer = null;
      room = prefix = roomKey = '';
      if (!err.type || err.err) console.warn('joining:', err.err || err);
      return say(err.type === 'no-mic' ? 'Voice chat needs a microphone. Plug one in or allow it for this site, then try again.'
        : !err.type || err.type === 'mic-setup' ? 'Something went wrong while joining. Try again, or restart Premade if it keeps happening.'
        : err.type === 'room-full' ? 'This room already has 10 players.'
        : key ? 'Could not reach our server, and rooms with a password need it. Try again later.'
        : 'Could not reach the voice server. Check your connection and try again.');
    } finally {
      joining = false;
      $('createBtn').disabled = $('joinBtn').disabled = false;
    }
    autoJoined = auto;
    roomCreator = roomListed = created;
    updateRoomListing();
    if (!created && !roomKey) fetch(`${serverUrl}/rooms`).then((r) => r.json()).then((l) => { if (room === code && Array.isArray(l) && l.some((x) => x && x.room === code)) { roomListed = true; updateRoomListing(); } }).catch(() => {});
    joinedAt = performance.now();
    rm.league = GAME_ROOM.test(room); // both teams can be in a game's room: proximity from the start, so the other team never hears yours
    sessStart();
    $('key').hidden = true;
    setHash();
    peer.openAt = performance.now();
    keyTo(peer, key0); // before dialling anyone, so a locked room lets you in right away
    peer.on('connection', adopt);
    peer.on('call', (call) => {
      if (!inRoom(call.peer)) return call.close();
      if (call.metadata && call.metadata.screen) return screenIn(call); // a screen, not their voice
      if (peers.has(call.peer)) return answer(call);
      const pd = pending.get(call.peer);
      if (!pd) return call.close(); // someone who hasn't said hi
      if (pd.call) pd.call.close();
      pd.call = call; // answered once they're let in
    });
    peer.on('error', (err) => {
      if (err.type === 'invalid-key') return lockedOut(); // our server turned your password away
      if (err.type === 'unavailable-id') { // back from the backup, and someone new took your slot meanwhile: in again on a free one
        const again = [room, autoJoined, roomKey, roomCreator];
        leaveRoom();
        return joinRoom(...again);
      }
      if (err.type !== 'peer-unavailable') console.warn('PeerJS:', err.type, err.message);
    });
    const owner = peer, dialAll = () => { for (let s = 0; s < SLOTS; s++) if (!owner.ids || owner.ids.has(idFor(s))) dial(s); }; // who's in, when the server said (roomMsgs)
    peer.on('open', () => {
      if (peer !== owner) return;
      clearTimeout(roomReconnectTimer);
      roomReconnectTimer = null;
      roomReconnectAttempt = 0;
      owner.openAt = performance.now();
      say(roomNote()); toServer(); render();
      dialing.clear(); // a try still going when the server went is lost
      redial(); dialAll();
    }); // back after a dropped connection
    peer.on('disconnected', () => { // retry the room server promptly, then with backoff while the five-second heartbeat keeps checking
      say(lostNote());
      render();
      reconnectRoomServer(owner, true);
    });
    dialAll();
    say(roomNote());
    if (!auto) view('voice');
    render();
  }
  function leaveRoom() {
    if (!peer) return;
    keepSave(true); // while room is still this room's
    if (roomListingState) updateRoomListing(true);
    roomCreator = roomListed = false;
    endGame();
    const old = peer;
    peer = null;
    clearTimeout(roomReconnectTimer);
    roomReconnectTimer = null;
    roomReconnectAttempt = 0;
    if (roomKey && !hideOut) { $('key').value = roomKey; $('key').hidden = false; } // for coming back
    room = prefix = roomKey = '';
    hideTo = [];
    hideOut = false;
    rm = { ...MODE0 };
    sw = { ...SW0 };
    rmBy = swBy = hmBy = -1;
    guessed = new Map();
    guessTot = {};
    myGuess = { n: 0, g: {} };
    hm = { n: 0, s: [] };
    resetGames();
    chReset();
    lcReset();
    wtReset();
    $('readyBox').hidden = true;
    slot = -1;
    autoJoined = false;
    for (const t of leaving.values()) clearTimeout(t);
    leaving.clear();
    send({ t: 'bye' });
    for (const id of [...peers.keys()]) drop(id, true);
    for (const pd of pending.values()) if (pd.call) pd.call.close();
    pending.clear();
    dialing.clear();
    dropped.clear();
    sessSave(true);
    sess = null;
    for (const id of [...msgs.keys()]) dropMsg(id);
    incoming.clear();
    shared = [];
    if (!$('chatFiles').hidden) $('chatFilesBtn').click(); // back to the chat for the next room
    chatCancel();
    old.removeAllListeners();
    old.disconnect(); // frees your slot on the room server now
    setTimeout(() => old.destroy(), 300); // lets the goodbye go out
    history.replaceState(null, '', location.pathname + location.search);
    applyMic(); // a mic the host muted is yours again
    render();
  }
  $('createBtn').addEventListener('click', () => joinRoom(newCode(), false, '', true));
  $('joinForm').addEventListener('submit', (e) => { e.preventDefault(); joinRoom($('code').value, false, $('key').hidden ? '' : $('key').value); });
  $('leaveBtn').addEventListener('click', () => leaveRoom());

  // An open room you made, or one that was listed when you came in, is kept listed by its maker and, once they leave,
  // by the host. The Worker's lease lasts 2 minutes, so it's renewed every 45 s, and lapses if the app closes unexpectedly.
  // A hidden room is listed the same way, but only for the friends it's shared with (hidden, allow), and with nobody
  // ticked it's off the list. An older server takes locked: true as "off the list".
  let roomListingState = '', roomListedAt = 0, roomListed = false, roomsAt = -Infinity; // roomsAt: when the open rooms were last asked for
  let openRoomRows = [];
  async function updateRoomListing(remove = false) {
    remove ||= !!roomKey && !hideTo.length;
    if (!room || (remove ? !roomListingState : !peer || !roomListed || !roomCreator && !isHost())) return;
    const count = Math.min(10, peers.size + 1), playingNow = !!inGameNow();
    const state = `${room}|${count}|${playingNow}|${roomKey}|${hideTo.join()}|${remove}`;
    if (!remove && state === roomListingState && Date.now() - roomListedAt < (frLive() ? 120000 : 40000)) return; // the listing lasts 5 minutes on a server that sends { on }, else 2
    roomListingState = remove ? '' : state;
    roomListedAt = Date.now();
    await fetch(`${serverUrl}/rooms`, { method: 'POST', body: JSON.stringify({ room, owner: myDevice, count, playing: playingNow, remove, locked: !!roomKey, ...(!remove && roomKey && { hidden: true, allow: hideTo, key: roomKey, n: myName }) }) }).catch(() => {});
  }
  async function refreshOpenRooms() {
    const voiceView = document.querySelector('main > .view[data-view="voice"]');
    if (peer || joining || !voiceView || voiceView.hidden || $('joinView').hidden) return;
    roomsAt = performance.now();
    const button = $('refreshOpenRooms');
    button.disabled = true;
    button.textContent = 'Refreshing…';
    const me = opts.hello ? [...mineIds()].filter(Boolean) : []; // your Riot IDs and Premade code: hidden rooms shared with you come too
    const list = await fetch(`${serverUrl}/rooms${me.length ? '?me=' + encodeURIComponent(JSON.stringify(me)) : ''}`).then((r) => r.ok ? r.json() : null).catch(() => null);
    button.disabled = false;
    button.textContent = 'Refresh';
    if (!Array.isArray(list)) { $('openRoomsNote').textContent = 'Could not load open rooms. Try again.'; return; }
    openRoomRows = list.filter((x) => x && /^[a-z0-9]{4,20}$/.test(x.room));
    renderOpenRooms();
  }
  function renderOpenRooms() {
    const query = $('openRoomsSearch').value.trim().toLocaleLowerCase();
    const rows = openRoomRows.filter((x) => !query || x.room.toLowerCase().includes(query) || String(x.n || '').toLocaleLowerCase().includes(query)
      || `${Number.isInteger(x.count) ? x.count : ''}/10 players ${x.playing ? 'in game playing' : 'waiting in lobby'}`.includes(query));
    rows.sort((a, b) => Number(!!b.hidden) - Number(!!a.hidden) || Number(!!b.playing) - Number(!!a.playing) || (b.count || 0) - (a.count || 0) || a.room.localeCompare(b.room));
    $('openRoomsNote').textContent = !openRoomRows.length ? 'No open rooms right now.' : rows.length ? 'Join an open room without a code. In-game rooms with more players are shown first.' : 'No open rooms match that search.';
    $('openRooms').replaceChildren(...rows.map(({ room: code, count, playing, hidden, key, n }) => {
      const row = document.createElement('div'); row.className = 'toolbar';
      const people = Number.isInteger(count) ? `${Math.max(1, Math.min(10, count))}/10 players` : 'Open room';
      const phase = playing ? 'In game' : 'Waiting in lobby';
      const meter = Object.assign(document.createElement('span'), { className: 'seats', title: people }); // a slot a player, filled for each one in it
      if (Number.isInteger(count)) for (let i = 0; i < 10; i++) meter.append(Object.assign(document.createElement('i'), { className: i < count ? 'on' : '' }));
      row.className = 'toolbar oroom';
      row.append(Object.assign(document.createElement('span'), { className: 'code', textContent: code.toUpperCase() }), meter,
        Object.assign(document.createElement('span'), { className: 'dot' + (playing ? ' on' : '') }),
        Object.assign(document.createElement('span'), { className: 'hint', textContent: `${hidden ? `Shared with you by ${String(n || 'a friend')} · ` : ''}${people} · ${phase}` }),
        Object.assign(document.createElement('button'), { className: 'btn small', type: 'button', textContent: 'Join', onclick: () => joinRoom(code, false, hidden ? String(key || '') : '') }));
      return row;
    }));
  }
  $('openRoomsSearch').addEventListener('input', renderOpenRooms);
  $('refreshOpenRooms').addEventListener('click', refreshOpenRooms);
  setInterval(() => { updateRoomListing(); if (!frLive() || performance.now() - roomsAt > 600000) refreshOpenRooms(); }, 45000);
  setTimeout(refreshOpenRooms); // once the rest of the page has set up (your Riot IDs)

  client && client.on('notification-action', (action) => {
    if (!action || action.type !== 'room-invite' || !cleanRoom(action.room)) return;
    if (peer) leaveRoom();
    joinRoom(action.room, false, action.key || '');
  });

  // ---- popups: in the window, on the in-game overlay, and as a system notification while a browser tab is hidden.
  // Join and leave popups skip players who were here when you came in and quick reconnects.
  const toasts = [];
  function notify(text, always) {
    if (!opts.notify && !always) return;
    toasts.push({ text, at: performance.now() });
    if (toasts.length > 4) toasts.shift();
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    $('toasts').append(el);
    setTimeout(() => { el.classList.add('bye'); setTimeout(() => el.remove(), 210); }, 6000);
    if (!client && document.hidden && window.Notification && Notification.permission === 'granted') new Notification('Premade', { body: text, icon: 'icon-192.png', silent: true });
    pushOverlay();
  }
  const leaving = new Map(); // name -> timer: someone whose connection drops and is back within 30 s only reconnected
  const gone = (name) => { notify(`${name} left the room`); if (opts.chimes) chime('leave'); };
  function leftLater(name) {
    clearTimeout(leaving.get(name));
    leaving.set(name, setTimeout(() => { leaving.delete(name); gone(name); }, 30000));
  }
  function hello(p) {
    p.hello = true;
    chHello(p);
    chDraw();
    lcHello(p);
    lcDraw();
    wtHello(p);
    const name = nameOf(p);
    if (sess) { sess.people.add(name); sessSave(); }
    if (leaving.has(name)) { clearTimeout(leaving.get(name)); leaving.delete(name); return; }
    if (performance.now() - joinedAt > 8000) { notify(`${name} joined the room`); if (opts.chimes) chime('join'); }
  }
  // Little sounds only you hear: two quick notes, rising for unmute and joins, falling for mute and leaves; four
  // rising ones before voice swap reshuffles; a ring when it's your turn in champ select; three for an objective
  // coming up. The alarms ring even outside a room (a context of their own, on the same speakers as the voices).
  const SOUNDS = { mute: [660, 440], unmute: [440, 660], join: [523, 784], leave: [784, 523], swap: [523, 659, 784, 1047], turn: [880, 660, 880, 660, 880, 660], spawn: [392, 523, 659], call: [659, 784, 988, 784, 988], ping: [988, 1319], sharp: [1175, 1568], soft: [523] }; // sharp and soft: callouts (What's new 182)
  const played = []; // for the test hooks
  let bell = null, soundAt = -Infinity;
  const soundOn = (c) => { soundAt = performance.now(); if (c.state === 'suspended') c.resume().catch(() => {}); }; // asleep outside a room (micIdle)
  function bellCtx() {
    if (!bell) { bell = new AudioContext(); if (outId && bell.setSinkId) bell.setSinkId(outId).catch(() => {}); }
    bell.resume().catch(() => {});
  }
  function chime(name, vol = 1) { // vol: 0-1, the callout sounds' own volume
    if (played.push(name) > 20) played.shift();
    if (!ac && ['turn', 'spawn', 'call', 'sharp', 'soft'].includes(name) && window.AudioContext) bellCtx();
    const c = ac || bell;
    if (!c) return;
    soundOn(c);
    SOUNDS[name].forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain(), at = c.currentTime + i * 0.09;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.15 * vol), at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
      o.connect(g).connect(c.destination);
      o.start(at);
      o.stop(at + 0.17);
    });
  }

