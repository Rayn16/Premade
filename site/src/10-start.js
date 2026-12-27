<script>
(() => {
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const client = window.lpcClient || null; // what the Windows client adds (client/preload.js); null in a browser
  const PHONE = document.documentElement.classList.contains('phone'); // can't share a screen: a phone or tablet
  let wake = null; // the screen kept on in a room on a phone: its lock, or true while asking (wakeTick)
  if (client) window.addEventListener('pagehide', () => { if (client.stopFilteredAudio) client.stopFilteredAudio(); if (client.shareAudioCancel) client.shareAudioCancel(); });
  // the site's top, also from the test version (test/): on GitHub Pages it's under /Premade/, so paths are relative to it
  const TEST = /\/test\/[^/]*$/.test(location.pathname), ROOT = location.href.replace(/[?#].*$/, '').replace(/(\/test)?\/[^/]*$/, '/');
  if (TEST) for (const a of document.querySelectorAll('a[href="Premade-Setup.exe"]')) a.href = ROOT + 'Premade-Setup.exe'; // the installer is only at the top
  const MAP = 14870;   // width of Summoner's Rift in game units; positions are 0..1 of the minimap
  const SLOTS = 10;    // players in one game
  const STALE = 3000;  // ms until a position counts as unknown; outside a game, anyone without a position is heard at full volume
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    // a save that fails (the page's storage full) goes in the connection log, once per setting (app 1.41)
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (err) { if (!store.failed.has(k)) try { clog(`couldn’t save ${k} (${String(v).length} characters): ${err.name}`); store.failed.add(k); } catch {} } },
    failed: new Set(),
  };
  const load = (k, d) => { try { return JSON.parse(store.get(k)) ?? d; } catch { return d; } };
  // What this copy did each day (UTC), for Who has Premade (lpc-usage): h, its health (start: the page loaded, err: a
  // page error, crash: a part of the app that ended badly, fail: a connection to a friend that failed, relay: friends
  // reached through the relay, mem: the app's memory peak in MB) and u, how often each feature was used (a click in a
  // feature's spots, FEATURES; '#page' for a page opened). The hello carries the last day before today (prev),
  // so it goes once a day; no content, and nothing with Settings > App's switch off.
  let usage = load('lpc-usage', null), usageSave = 0;
  function useDay() {
    const d = new Date().toISOString().slice(0, 10);
    if (!usage || typeof usage !== 'object' || !usage.h || !usage.u) usage = { d, h: {}, u: {}, prev: null };
    if (usage.d !== d) usage = { d, h: {}, u: {}, prev: { d: usage.d, h: usage.h, u: usage.u } };
    if (!usageSave) usageSave = setTimeout(() => { usageSave = 0; store.set('lpc-usage', JSON.stringify(usage)); }, 10000);
    return usage;
  }
  const bump = (kind, k) => { const u = useDay()[kind]; u[k] = (u[k] || 0) + 1; };
  const memPeak = (mb) => { const h = useDay().h; h.mem = Math.max(h.mem || 0, Math.round(mb)); };
  bump('h', 'start');
  addEventListener('error', () => bump('h', 'err'));
  addEventListener('unhandledrejection', () => bump('h', 'err'));
  addEventListener('pagehide', () => { if (usageSave) { clearTimeout(usageSave); usageSave = 0; store.set('lpc-usage', JSON.stringify(usage)); } });
  if (client && client.on) client.on('diag', (line) => { if (/process ended: (?!clean-exit)/.test(line)) bump('h', 'crash'); });
  let featSel = null; // [name, selector] for each feature, read from FEATURES on the first click
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;
    featSel ||= FEATURES.flatMap(([, , list]) => list.filter((f) => f[3]).map((f) => [f[0], f[3]]));
    for (const [n, sel] of featSel) if (e.target.closest(sel)) bump('u', n);
  }, { capture: true, passive: true });
  const cleanRoom = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
  const cleanKey = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 12);
  const newCode = (n = 4) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghjkmnpqrstuvwxyz'[b % 23]).join(''); // no i, l, o: easy to say and type
  const GAME_ROOM = /^g[0-9a-f]{11}$/; // the room client/main.js makes for a game
  const pct = (v) => Math.round(v * 100) + '%';
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const cctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });

  // Settings kept in this browser. keys: shortcuts as "Ctrl+Shift+M", push to talk as a KeyboardEvent code ("KeyV") or "Mouse4".
  const opts = {
    overlay: true, overlayPos: 'tl', overlayScale: 1, overlayBox: null, overlayChat: true, autoRoom: true, notify: true, zoom: 1,
    chimes: true, beeps: true, echo: true, denoise: true, studio: false, hurt: true, discord: true,
    scout: true, runes: true, flash: 'keep', autoAccept: false, gameView: true, front: true, overlayGame: true, clips: true, clipMulti: true, remote: false,
    overlayMe: true, overlayCs: true, overlayToasts: true, overlayBoard: true, overlayOpacity: 1, clipBig: true, clipQ: '1080', clipFps: 60, recQ: '1440', recFps: 60, shareQ: '1080', shareFps: 30, clipLen: 30, clipCap: 20, clipSolo: true, clipFirst: true, clipTake: true, clipWin: true,
    overlayLane: true, laneBox: true, overlayAfter: true, overlayAny: 'full', overlayTft: false, tftAugs: false, mayhemAugs: false, mayhemRating: 'rate', overlayParts: {}, gankCall: false, missCall: false, invadeCall: false, missList: false, gankClock: false, speakCalls: false, callVoice: '',
    foeTimers: false, flashAuto: false, chatPings: false, flashP: null, spikeCall: false, coach: false, coachNew: false, jgClock: false, laneCall: false, objCall: false, grubCall: false, callSounds: false, callVol: 60, teamCall: false, fightCheck: true, askVoice: false,
    deadTips: true, overlayBuy: true, overlayWin: true, watchMates: true, lendScreen: false, autoShare: true, roomScreen: true, roomSound: true, shareFilter: true, letPoint: true, history: true,
    surround: true, voice: 'normal', fade: 'normal', echoCheck: true, mutedWarn: true, turnAlarm: true, autoLock: false, gamePlan: true, squadCoach: true, spawnSounds: true, record: false, hello: true, shareLol: true, runeSrc: 'riot', elo: 'auto', itemSet: true, hoverPicks: '', hoverBans: '', main: '', themeAuto: false, clipVoice: false, clipPhrase: '', customBg: '', customFg: '',
    motion: 'auto', motionGame: false, slimRail: false, frSlim: true, boardBg: '', boardPic: 0,
    hook: '', hookGames: true, hookClips: true, lolStatus: false,
    attenuate: 0, aionLive: false, aionParty: true, aionRec: true, aionBoss: true, combo: false, comboGap: 1, jgCamps: 6, gameVideo: false, gameHigh: true, recMic: true, clipsAll: false, gameDays: 7, champLook: false, champMain: null,
    ...load('lpc-opts', {}),
  };
  opts.history = false; // Past sessions and room chat have been hidden since What's new 152: nothing kept while they are
  if (!opts.overlayParts || typeof opts.overlayParts !== 'object') opts.overlayParts = {};
  // the clips folder's limit is on for everyone once (20 GB, Rayan 2026-11-16): after that, Any size stays what you picked
  if (!store.get('lpc-cap20')) { if (!opts.clipCap) opts.clipCap = 20; store.set('lpc-cap20', '1'); }
  const keys = { mute: 'Ctrl+Shift+M', show: 'Ctrl+Shift+L', clip: 'Ctrl+Shift+K', rec: 'Ctrl+Shift+R', overlay: 'Alt+V', board: 'Alt+X', ptt: '', ...load('lpc-keys', {}) };
  if (keys.overlay === 'Ctrl+Shift+O') keys.overlay = 'Alt+V'; // the old default, kept by anyone who changed another key
  const saveOpts = () => store.set('lpc-opts', JSON.stringify(opts));
  // Screen audio used to default off. Apply the new default once to existing installs; afterward a user's choice sticks.
  if (!store.get('lpc-room-sound-default-v1')) {
    opts.roomSound = true;
    saveOpts();
    store.set('lpc-room-sound-default-v1', '1');
  }
  // The theme's colours (Settings > Look) for what's drawn in code: the live map, the season recap and the overlay
  const lookNow = () => {
    const css = getComputedStyle(document.documentElement), c = { dark: css.colorScheme !== 'light' };
    for (const k of ['bg', 'panel', 'raised', 'fg', 'muted', 'line', 'gold', 'gold-line', 'accent', 'accent-fg', 'link', 'talk', 'good', 'bad']) c[k] = css.getPropertyValue('--' + k).trim();
    return c;
  };
  let look = lookNow();

  // Our own connection server (server/worker.js on Cloudflare) introduces players, and PeerJS's default STUN/TURN
  // servers get voice through home routers. ?peer=127.0.0.1:9000 points at a local server for tests.
  const local = params.get('peer');
  const peerOpts = local ? { host: local.split(':')[0], port: +local.split(':')[1], path: '/', config: { iceServers: [] } }
    : { host: 'league-proxchat.league-proxchat-server.workers.dev', port: 443, secure: true, path: '/' };
  // The room's backup (What's new 269): PeerJS's own free server, for when ours is down (past a free Cloudflare limit it
  // answers nothing until the day's over). Rooms only, and never one with a password: only our server keeps strangers
  // from the password's proof. ?backup=127.0.0.1:9100 is a local one for tests.
  const backAt = local ? params.get('backup') : '0.peerjs.com:443';
  const backOpts = backAt ? { host: backAt.split(':')[0], port: +backAt.split(':')[1], secure: !local, path: '/' } : null;
  const serverUrl = `${peerOpts.secure ? 'https' : 'http'}://${peerOpts.host}:${peerOpts.port}`; // its /stats and /riot/...
  // Relays for players whose routers can't connect directly (Cloudflare's TURN): PeerJS's own are gone. Our server hands
  // them only to players connected to a room, as {type: 'TURN'} before OPEN (roomMsgs), lasting 5 hours or more, and
  // the page asks again every 2 hours (turnAt). A server from before that gave them to anyone at /turn, for a day: still read
  // before a room's first connection (at most 5 s) and twice a day, but only relays from it are kept.
  // (ports 80 and 5349 left out: 3478 and TLS on 443 reach the same relays, and each port was another TCP connection per call)
  // One config object, changed in place, so every Peer made with it (room, phone remote, Remote help) gets new relays.
  // A list without relays (STUN only) is taken only while there's nothing better.
  const useIce = (list) => {
    if (!Array.isArray(list) || !list.length) return;
    const relay = list.some((s) => [].concat(s.urls).some((u) => /^turns?:/.test(u)));
    if (!relay && peerOpts.config) return;
    const iceServers = list.map((s) => ({ ...s, urls: [].concat(s.urls).filter((u) => !/:(80|5349)\b/.test(u)) }));
    if (peerOpts.config) peerOpts.config.iceServers = iceServers; else peerOpts.config = { iceServers };
  };
  const getTurn = () => (local ? Promise.resolve() : fetch(serverUrl + '/turn', { signal: AbortSignal.timeout(5000) }).then((r) => r.json()).then((j) => useIce(j.iceServers)).catch(() => {}));
  let turnAsk = null; // Just League asks only when a room or the relay check needs it (What’s new 259)
  const turnReady = () => (turnAsk ||= getTurn());
  if (!opts.justLeague) turnReady();
  setInterval(() => { if (turnAsk) turnAsk = getTurn(); }, 12 * 3600000);
  // every 2 hours, fresh relays from whichever of our Peers is connected (they last 5 hours or more)
  let turnAt = 0;
  setInterval(() => {
    if (!turnAt || performance.now() - turnAt < 2 * 3600000) return;
    const p = [peer, remote, hs && hs.peer, ctlTo && ctlTo.peer].find((x) => x && x.open && x.turnAt);
    if (p) { turnAt = performance.now(); p.socket.send({ type: 'TURN' }); }
  }, 60000);
  // What our server's room sockets say besides PeerJS's own: TURN (the relays, for this Peer's next calls and every new
  // Peer) and ROOM {ids} (who's in, so dial() skips empty slots; ids stays null with a server from before that)
  function roomMsgs(p) {
    p.ids = null;
    p.socket.on('message', (m) => {
      if (!m || !m.payload || p.backup) return;
      if (m.type === 'TURN') { useIce(m.payload.iceServers); if (peerOpts.config) p.options.config = peerOpts.config; turnAt = p.turnAt = performance.now(); }
      if (m.type === 'ROOM' && Array.isArray(m.payload.ids)) p.ids = new Set(m.payload.ids);
    });
    return p;
  }

  // Each player takes the first free slot: peer id lolprox-<room>-<slot>. A newcomer dials every other slot.
  let room = '', prefix = '', slot = -1, peer = null, mic = null, myName = store.get('lpc-name') || '';
  let joining = false, autoJoined = false, roomCreator = false, joinedAt = 0;
  let roomReconnectTimer = null, roomReconnectAttempt = 0;
  let me = { x: 0, y: 0, t: -Infinity }; // my champion's spot (0..1 of the minimap), when it was last seen, and how (by)
  let share = null, filteredAudioSink = null, filteredAudioListener = false; // share: screen and its optional room audio
  let range = +store.get('lpc-range') || 1200;
  const peers = new Map();               // peer id -> { slot, name, conns, call, audio, pos, muted, user, vol, row, chip, ... }
  let muted = false, pttDown = false, mySpokeAt = -Infinity;
  let allyCam = false; // F2 to F5 held: League's camera is on a teammate (Windows app 1.13+)
  let hm = { n: 0, s: [] }, hmBy = -1; // the mics the host muted for everyone (slots), numbered like rm, and whose list it is
  let mv = { n: 0, s: -1, name: '' }, mvBy = -1; // the last game's MVP (slot and name), who wears the crown, from the host
  let league = null;  // League's own data on the game going on, from the Windows client (client/main.js summary): { mode, me, room, result }
  let mine = { champ: '', team: '', dead: false, respawn: 0 }; // what the others are told about us
  let pickedChamp = ''; // the champion you named with Find me
  let leagueAt = 0;     // when League's data last came, for the game clock in between (gameNow)
  let lcu = null;       // where League's client is (its gameflow phase, desktop app 1.5+): null not known, '' League isn't running
  let stWas = '';       // your status as last sent (statusTick)
  let updShown = false; // the update pop-up opened already, so Later keeps it shut
  let appUpdate = '';   // the app's own update: '', 'getting' (downloading after Update was clicked) or 'ready'
  let latest = '';      // the newest app version, from the site's latest.yml (the version check)

  const say = (text) => { $('msg').textContent = text || ''; };
  const idFor = (s) => prefix + s;
  const inRoom = (id) => id.startsWith(prefix) && /^\d$/.test(id.slice(prefix.length));
  const fresh = (pos) => !!pos && performance.now() - pos.t < STALE;
  const dist = (pos) => Math.hypot(me.x - pos.x, me.y - pos.y) * MAP; // game units from you
  const nameOf = (p) => p.name || `Player ${p.slot + 1}`;
  const savedPlayerAudio = Object.assign(Object.create(null), load('lpc-voice-controls', {}));
  const playerAudioKey = (p) => p.name.trim().toLocaleLowerCase();
  function applyPlayerAudio(p) {
    const key = playerAudioKey(p);
    if (!key || p.audioPrefKey === key) return;
    p.audioPrefKey = key;
    const saved = savedPlayerAudio[key];
    if (saved && Number.isFinite(saved.volume)) p.user = Math.min(4, Math.max(0, saved.volume));
    if (saved && typeof saved.muted === 'boolean') p.muted = saved.muted;
  }
  function savePlayerAudio(p) {
    const key = playerAudioKey(p);
    if (!key) return;
    savedPlayerAudio[key] = { volume: Math.min(4, Math.max(0, p.user)), muted: !!p.muted };
    const keys = Object.keys(savedPlayerAudio);
    for (const old of keys.slice(0, Math.max(0, keys.length - 100))) delete savedPlayerAudio[old];
    store.set('lpc-voice-controls', JSON.stringify(savedPlayerAudio));
  }
  const teamOf = (p) => (!mine.team || !p.team ? '' : p.team === mine.team ? 'ally' : 'enemy');
  const hostMuted = (s) => hm.s.includes(s);
  const nextN = (n) => Math.max(n + 1, Date.now()); // numbers the host's updates, so the newest wins even after its page reloads
  const micOn = () => !!mic && !muted && !hostMuted(slot) && (!keys.ptt || pttDown);
  const myTalking = () => micOn() && performance.now() - mySpokeAt < 400;
  // Where you are in League, for everyone's status window and for hearing: in a game when League's game data says so or
  // your minimap is tracked; loading when League's client says the game started but there's no game data yet.
  const PHASES = { None: 'client', Lobby: 'lobby', Matchmaking: 'queue', CheckedIntoTournament: 'lobby', ReadyCheck: 'found', ChampSelect: 'select',
    GameStart: 'loading', InProgress: 'loading', Reconnect: 'game', WaitingForStats: 'end', PreEndOfGame: 'end', EndOfGame: 'end' };
  const STATUS = { closed: ['', 'League isn’t running'], client: ['', 'In the client'], lobby: ['', 'In a lobby'], queue: ['ok', 'Finding a match'], found: ['ok', 'Match found'],
    select: ['ok', 'In champ select'], loading: ['ok', 'Loading into the game'], game: ['good', 'In game'], end: ['', 'Game over'] };
  const myStatus = () => (league || fresh(me) ? 'game' : lcu === null ? '' : lcu === '' ? 'closed' : PHASES[lcu] || 'client');
  const playing = (st) => st === 'loading' || st === 'game';
  const inGameNow = () => playing(myStatus());
  const playsNow = (p) => playing(p.st) || fresh(p.pos);

  // ---- volume: fading to silent at the range, the way Fade says (fadeAt). On top of that, terrain.js
  // muffles voices through walls, across the river and out of a bush (quieter, and treble cut), players to your
  // left or right on the minimap sound from that side (with 3D sound, from their real direction, in front or behind:
  // up the minimap is in front of you), and far voices lose their bass.
  // Each card's slider scales what's left. Voice swap moves where a voice comes from (heardAt), and Gibberish
  // scrambles the other team.
  // In the lobby nobody has a minimap, so everyone hears everyone at full volume. Once a game has started (yours or
  // theirs, loading screen included) only distance counts, and a voice whose spot isn't known is silent.
  function volumeFor(p, at) {
    if (!rm.league) return 1; // League mode off: everyone at full volume, in games too
    if (fresh(me) && fresh(at)) return fadeAt(dist(at) / range);
    return inGameNow() || playsNow(p) ? 0 : 1;
  }
  // Fade (under Hearing range): how a voice fades on its way to the edge of your range, t being how far out (0..1).
  // Normal: full to two thirds, then down to silent at the edge. Gentle: slowly from close by. Realistic: like real
  // sound, half as loud each time the distance doubles. Sharp: full until just before the edge.
  const FADES = { normal: 2 / 3, gentle: 0.15, real: 0.15, sharp: 0.9 }; // full volume inside this share of the range
  function fadeAt(t) {
    const f = FADES[opts.fade] || FADES.normal, e = clamp((1 - t) / (1 - f)); // 1 where the fade starts, 0 at the edge
    return opts.fade === 'gentle' ? Math.sin((Math.PI / 2) * e) ** 2 : opts.fade === 'real' ? Math.min(1, f / t) * clamp((1 - t) / 0.15) : e;
  }
  // Showdown: you and one enemy alone together, nobody else alive within 800 units of either of you, so everyone else
  // fades and you hear only each other. It needs the teams, so League's data on both sides.
  const DUEL = 800;
  let duelWith = null, duelAt = -Infinity;
  function showdownFoe() {
    if (!peers.size || !has('showdown') || !fresh(me) || mine.dead || !mine.team) return null;
    const live = [...peers.values()].filter((p) => fresh(p.pos) && !p.dead && p.team), near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) * MAP < DUEL;
    const close = live.filter((p) => near(me, p.pos)), [foe] = close;
    return close.length === 1 && teamOf(foe) === 'enemy' && !live.some((p) => p !== foe && near(foe.pos, p.pos)) ? foe : null;
  }
  function volumes() {
    const foe = showdownFoe();
    if (foe && foe !== duelWith && performance.now() - duelAt > 20000) { duelAt = performance.now(); notify(`Showdown: just you and ${nameOf(foe)}.`, true); }
    duelWith = foe;
    for (const p of peers.values()) {
      const at = heardAt(p), known = rm.league && fresh(me) && fresh(at);
      p.vol = volumeFor(p, at);
      p.faded = !!foe && p !== foe;
      p.muffle = known ? Terrain.muffle(me, at) : 0;
      p.bush = known && Terrain.bushed(me, at);
      p.pan = known ? Math.max(-0.8, Math.min(0.8, ((at.x - me.x) * MAP) / range)) : 0;
      p.far = known && opts.echo ? clamp(dist(at) / range) : 0; // 0 next to you, 1 at the edge of your range
      p.out = p.muted || hostMuted(p.slot) || p.faded ? 0 : p.vol * (1 - 0.5 * p.muffle) * p.user;
      p.scrambled = has('gibberish') && teamOf(p) === 'enemy';
      const now = ac.currentTime;
      p.clear.gain.setTargetAtTime(p.scrambled ? 0 : 1, now, 0.05);
      p.scr.out.gain.setTargetAtTime(p.scrambled ? 2.5 : 0, now, 0.05);
      // a showdown fades the others out slowly; in a room (no positions) 3 dB louder: friends found voices quiet there
      p.gain.gain.setTargetAtTime(p.out * (known ? 1 : Math.SQRT2), now, p.faded ? 0.4 : 0.05);
      p.lp.frequency.setTargetAtTime(20000 * Math.pow(600 / 20000, p.muffle), now, 0.05); // 20 kHz clear, 600 Hz fully muffled
      p.hp.frequency.setTargetAtTime(20 * Math.pow(15, p.far), now, 0.1); // the bass goes: 20 Hz close by, 300 Hz at the edge
      // where the voice comes from: with 3D sound its direction on the minimap; else left or right as far as pan says.
      // In a room, straight: 3D sound put everyone in front, where Chrome's head filter takes 10 to 15 dB off the high
      // tones (6 to 12 kHz) and adds bass, so every voice sounded muffled
      const model = opts.surround && known ? 'HRTF' : 'equalpower', dx = known ? at.x - me.x : 0, dz = known ? at.y - me.y : 0, len = Math.hypot(dx, dz);
      if (p.panner.panningModel !== model) p.panner.panningModel = model;
      const [x, z] = opts.surround ? (len > 1e-4 ? [dx / len, dz / len] : [0, -1]) : [Math.sin((p.pan * Math.PI) / 2), -Math.cos((p.pan * Math.PI) / 2)];
      p.panner.positionX.setTargetAtTime(x, now, 0.05);
      p.panner.positionZ.setTargetAtTime(z, now, 0.05);
    }
    render();
  }

  // ---- players: a card in the Players list
  const bySlot = (parent, el, s) => parent.insertBefore(el, [...parent.children].find((c) => +c.dataset.slot > s) || null);
  function rec(id) {
    let p = peers.get(id);
    if (p) return p;
    p = { id, slot: +id.slice(prefix.length), name: '', conns: new Set(), call: null, audio: new Audio(), pos: null, muted: false, user: 1.5, vol: 1, out: 1, muffle: 0, pan: 0, health: '', talking: false, spokeAt: -Infinity, champ: '', team: '', dead: false, respawn: 0, face: '', fx: [], range: 1200, ready: null, scrambled: false, st: '', min: 0, vq: 'normal', rtt: null, loss: 0, weak: false, calm: 0, linkStatus: 'connecting', linkReason: 'setting up the voice connection', recoveryAt: 0 };
    p.audio.autoplay = true;
    p.audio.muted = true; // Chrome only feeds a call's sound to Web Audio while it plays in an element; we hear it through Web Audio
    p.lp = ac.createBiquadFilter();
    p.hp = ac.createBiquadFilter();
    p.hp.type = 'highpass';
    p.hp.frequency.value = 20;
    p.panner = ac.createPanner(); // equalpower at pan * 90 degrees is a StereoPannerNode; HRTF for 3D sound
    p.panner.rolloffFactor = 0; // the volume is ours (volumes)
    p.panner.positionZ.value = -1; // in front
    p.gain = ac.createGain();
    p.lp.connect(p.hp).connect(p.panner).connect(p.gain).connect(bus);
    p.clear = ac.createGain(); // their voice as it is, or for Gibberish scrambled (scrambler)
    p.scr = scrambler(ac);
    p.clear.connect(p.lp);
    p.scr.out.connect(p.lp);
    p.an = ac.createAnalyser(); // for the "talking now" glow
    p.an.fftSize = 2048; // the last 43 ms
    p.echo = new AudioWorkletNode(ac, 'env', { numberOfInputs: 2, numberOfOutputs: 0 }); // echo check: your voice, and theirs
    fx.out.connect(p.echo, 0, 0);
    p.echo.port.onmessage = ({ data }) => echoCheck(p, data);
    const li = document.createElement('li');
    li.className = 'player';
    li.dataset.slot = p.slot;
    li.innerHTML = '<span class="pic"></span><div class="pmain"><span class="pname"><span class="dot" role="img"></span><span class="crown" role="img" aria-label="MVP of the last game" title="MVP of the last game" hidden><svg viewBox="0 0 16 12"><path d="M1 3l3.5 3L8 1l3.5 5L15 3l-1.5 8h-11z"/></svg></span><span class="nm"></span></span><span class="pstate"></span><span class="plol"></span><span class="pmeta"><b class="pdist"></b><span class="tag ptag" hidden></span></span></div><div class="acts"><button class="btn small screen" type="button" hidden>Show screen</button><button class="btn small watch" type="button" hidden>Watch</button><button class="btn small help" type="button">Help</button><button class="btn small mute" type="button" aria-pressed="false">Mute</button><button class="btn small hmute" type="button" aria-pressed="false" hidden>Mute for all</button><button class="btn small kick" type="button" hidden>Remove</button></div><label class="pvol"><span>Volume</span> <input type="range" min="0" max="400" step="5" value="150"><output>150%</output></label>';
    li.querySelector('.mute').addEventListener('click', (e) => {
      p.muted = !p.muted;
      e.currentTarget.textContent = p.muted ? 'Unmute' : 'Mute';
      e.currentTarget.setAttribute('aria-pressed', String(p.muted));
      e.currentTarget.setAttribute('aria-label', `${p.muted ? 'Unmute' : 'Mute'} ${nameOf(p)}`);
      savePlayerAudio(p);
      volumes();
    });
    li.querySelector('.kick').addEventListener('click', () => removePlayer(id));
    li.querySelector('.hmute').addEventListener('click', () => hostMute(p));
    li.querySelector('.help').addEventListener('click', () => openHelp(id));
    li.querySelector('.watch').addEventListener('click', () => watchFriend(p));
    li.querySelector('.screen').addEventListener('click', () => hideScreen(p, false));
    // a file dropped on their card goes to them alone (What's new 120)
    li.title = 'Drop a file here to send it to them alone';
    li.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); li.classList.add('dropping'); } });
    li.addEventListener('dragleave', (e) => { if (!li.contains(e.relatedTarget)) li.classList.remove('dropping'); });
    li.addEventListener('drop', (e) => { li.classList.remove('dropping'); if (!e.dataTransfer.files.length) return; e.preventDefault(); e.stopPropagation(); for (const f of [...e.dataTransfer.files]) sendFile(f, p); });
    li.querySelector('.pvol input').addEventListener('input', (e) => {
      p.user = +e.target.value / 100;
      e.target.nextElementSibling.textContent = e.target.value + '%';
      savePlayerAudio(p);
      volumes();
    });
    bySlot($('players'), li, p.slot);
    p.row = li;
    peers.set(id, p);
    return p;
  }
  function drop(id, quiet, left) {
    const p = peers.get(id);
    if (!p) return;
    peers.delete(id);
    getPause(p, left);
    const call = p.call;
    p.call = null;
    if (call) call.close();
    p.audio.srcObject = null;
    if (p.src) p.src.disconnect();
    p.scr.osc.stop();
    p.gain.disconnect();
    fx.out.disconnect(p.echo);
    p.echo.port.onmessage = null;
    p.row.remove();
    chDraw(); // Play with: who's left
    lcDraw();
    // the host's mute goes with them once they're gone for good, so whoever takes their slot next isn't muted
    if (isHost() && hostMuted(p.slot)) setTimeout(() => { if (isHost() && hostMuted(p.slot) && !slotted(p.slot)) { takeHostMute({ n: nextN(hm.n), s: hm.s.filter((s) => s !== p.slot) }, slot); send(meMsg()); } }, left ? 0 : 30000);
    if (left && p.hello) gone(nameOf(p));
    else if (!quiet && p.hello) leftLater(nameOf(p));
    if (!quiet && !left) { dropped.set(p.slot, { at: performance.now(), name: nameOf(p) }); dial(p.slot); } // the room connection broke: dial them again now
    updateRoomListing();
    render();
  }

