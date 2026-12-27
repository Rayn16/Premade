  // ---- game modes: the host picks one for the room. Legends and Immersive change your own voice for everyone (from
  // League's data and your minimap), Gibberish scrambles the other team for you, Voice swap moves every voice to
  // someone else's spot, Showdown fades everyone else when you and one enemy are alone together, and Chaos is
  // Legends, Immersive and Gibberish at once. Only the host's rm counts: it's numbered (n) so the newest wins, and a
  // new host's counts whatever its number. A host who just came in (the old one back, say) takes the room's mode from
  // whoever's there, so it doesn't reset to Classic.
  const MODES_ON = { legends: ['legends'], immersive: ['immersive'], gibberish: ['gibberish'], swap: ['swap'], showdown: ['showdown'], chaos: ['legends', 'immersive', 'gibberish'] };
  const MODE_TEXT = {
    classic: 'Proximity chat, nothing else.',
    legends: 'Voices change with the game: Baron, Elder, dragon soul, Herald, Voidgrubs, towers, inhibitors, killing sprees, steals, Aces and the result. Needs the desktop app.',
    immersive: 'Hollow and spooky while dead, watery in the river, a whoosh when really fast. Dead and fast need the desktop app.',
    gibberish: 'The other team comes out as scrambled nonsense. Needs the desktop app, to know the teams.',
    swap: 'Every voice comes from someone else’s spot on the map.',
    showdown: 'When you and one enemy are alone near each other, everyone else fades, so you hear only each other. Needs the desktop app, to know the teams.',
    chaos: 'Legends, Immersive and Gibberish at once. Needs the desktop app.',
  };
  // league: League mode, the host's switch on the room page. On, a League game brings proximity voice, the game layout
  // and Game mode; off (new rooms), everyone hears everyone in games too. The room made for a game starts with it on.
  const MODE0 = { n: 0, mode: 'classic', with: 'any', every: 3, deaths: true, pitch: true, league: false };
  let rm = { ...MODE0 }, rmBy = -1; // the room's mode, and whose it is (a slot)
  const has = (part) => rm.league && (MODES_ON[rm.mode] || []).includes(part);
  // from: the slot it came from
  function takeMode(r, from) {
    if (!r || typeof r !== 'object' || !Number.isInteger(r.n) || r.n < 1 || !Object.hasOwn(MODE_TEXT, r.mode)) return;
    const back = !rm.n && hostSlot() === slot && performance.now() - joinedAt < 10000; // a host who just came in
    if (!back && (from !== hostSlot() || (r.n <= rm.n && from === rmBy))) return;
    const was = rm.mode, lol = rm.league;
    rmBy = from;
    rm = { n: r.n, mode: r.mode, with: ['any', 'team', 'other'].includes(r.with) ? r.with : 'any', every: Math.max(1, Math.min(5, Math.round(r.every) || 3)), deaths: r.deaths !== false, pitch: r.pitch !== false,
      league: typeof r.league === 'boolean' ? r.league : GAME_ROOM.test(room) }; // a host on an older page: the room's start
    if (rm.league !== lol) { notify(rm.league ? 'League mode on: in games you hear each other by where your champions are.' : 'League mode off: everyone hears everyone, in games too.', true); applyFx(); }
    if (rm.mode === was) return volumes();
    if (rm.mode === 'swap') { sw = { ...sw, map: {}, pitch: {}, next: 0 }; guessed = new Map(); guessTot = {}; } // the host shuffles afresh, and the guessing starts over
    notify(`Game mode: ${$('modeSel').querySelector(`[value="${rm.mode}"]`).textContent}`, true);
    applyFx();
    volumes();
  }
  function setMode(patch) {
    if (!peer || hostSlot() !== slot) return render();
    takeMode({ ...rm, ...patch, n: nextN(rm.n) }, slot);
    send(meMsg());
  }
  $('modeSel').addEventListener('change', (e) => setMode({ mode: e.target.value }));
  $('lolBtn').addEventListener('click', () => setMode({ league: !rm.league }));
  $('swapWith').addEventListener('change', (e) => setMode({ with: e.target.value }));
  $('swapEvery').addEventListener('change', (e) => setMode({ every: +e.target.value }));
  $('swapDeaths').addEventListener('change', (e) => setMode({ deaths: e.target.checked }));
  $('swapPitch').addEventListener('change', (e) => setMode({ pitch: e.target.checked }));
  function renderMode() {
    const host = !!peer && hostSlot() === slot, left = swapOn() ? Math.max(0, Math.ceil((sw.next - performance.now()) / 1000)) : 0;
    $('modeSel').value = rm.mode;
    $('swapWith').value = rm.with;
    $('swapEvery').value = rm.every;
    $('swapDeaths').checked = rm.deaths;
    $('swapPitch').checked = rm.pitch;
    for (const el of $('modeRow').querySelectorAll('select, input')) el.disabled = !host;
    for (const el of $('modeRow').querySelectorAll('select.pillsel')) el.dispatchEvent(new Event('pillsync'));
    $('swapOpts').hidden = rm.mode !== 'swap';
    $('lolBtn').textContent = `League mode: ${rm.league ? 'On' : 'Off'}`;
    $('lolBtn').setAttribute('aria-pressed', String(rm.league));
    $('lolBtn').disabled = !host;
    $('lolNote').hidden = host;
    $('modeNote').textContent = (rm.league ? '' : 'League mode is off, so no Game mode for now: the host turns it on at the top of the room. ') + MODE_TEXT[rm.mode] + (left ? ` Next reshuffle in ${mmss(left)}.` : '') + (host ? '' : ' The host picks the mode.');
    renderGuess();
  }

  // ---- voice swap: every voice comes from someone else's spot (heardAt). The host reshuffles every few minutes, when
  // someone dies (at most every 10 s) and when players come or go; a chime and a countdown come 10 s before a timed
  // reshuffle, and each reshuffle reveals who was behind each spot. Disguise: everyone pitches their own voice up or
  // down a little, as the shuffle says (applyFx). sw.map: slot -> the slot whose spot their voice comes from;
  // sw.next: when it reshuffles, on this page's clock.
  const SW0 = { n: 0, map: {}, pitch: {}, sc: {}, at: 0, next: 0, warned: true };
  let sw = { ...SW0 }, swBy = -1; // the shuffle, and whose it is (only the host's counts, as with rm)
  const swapOn = () => has('swap') && sw.n > 0;
  const slotted = (s) => [...peers.values()].find((q) => q.slot === s);
  const spotOf = (p) => (swapOn() && Number.isInteger(sw.map[p.slot]) ? sw.map[p.slot] : p.slot);
  const heardAt = (p) => { const s = spotOf(p); return s === slot ? me : (slotted(s) || p).pos; }; // a spot whose player left: their own
  // the talking glow goes on the spot a voice comes from, not on who's talking, until the reveal
  const shownTalking = (q) => (swapOn() ? [...peers.values()].some((p) => p.talking && spotOf(p) === q.slot) : q.talking);
  function takeSwap(m, from) {
    if (!m || typeof m !== 'object' || !Number.isInteger(m.n) || m.n < 1 || from !== hostSlot() || (m.n <= sw.n && from === swBy) || !m.map || typeof m.map !== 'object') return;
    if (m.n === sw.n) { swBy = from; return; } // the same shuffle, from a new host: nothing to reveal yet
    const map = {}, pitch = {}, sc = {}, old = sw, now = performance.now();
    for (const [k, v] of Object.entries(m.map)) if (/^\d$/.test(k) && Number.isInteger(v) && v >= 0 && v < SLOTS) map[k] = v;
    for (const [k, v] of Object.entries(m.pitch || {})) if (/^\d$/.test(k) && Number.isFinite(v)) pitch[k] = Math.min(1.3, Math.max(0.75, v));
    for (const [k, v] of Object.entries(m.sc || {})) if (/^\d$/.test(k) && Array.isArray(v) && v.length === 2 && v.every((x) => Number.isInteger(x) && x >= 0)) sc[k] = v;
    swBy = from;
    sw = { n: m.n, map, pitch, sc, at: now, next: now + Math.min(600000, Math.max(0, +m.left || 0)), warned: false };
    if (has('swap') && now - old.at > 8000) reveal(old.map, sc);
    applyFx();
    volumes();
  }
  // sc: Guess the voice's scores for that round, slot -> [right guesses, right in all]
  function reveal(map, sc) {
    const spot = (s) => (s === slot ? 'Your spot' : slotted(s) ? `${nameOf(slotted(s))}’s spot` : '');
    const lines = [...peers.values()].filter((p) => Number.isInteger(map[p.slot]) && map[p.slot] !== p.slot && spot(map[p.slot])).map((p) => `${spot(map[p.slot])} was ${nameOf(p)}`);
    const pts = Object.entries(sc).map(([s, v]) => [+s, ...v]).filter(([s]) => s === slot || slotted(s)).sort((a, b) => b[1] - a[1] || b[2] - a[2]);
    const who = (s) => (s === slot ? 'you' : nameOf(slotted(s))), [lead] = [...pts].sort((a, b) => b[2] - a[2]);
    if (pts.length) lines.push(`Guess the voice, right this round: ${pts.map(([s, r]) => `${who(s)} ${r}`).join(', ')}.${lead[2] ? ` ${lead[0] === slot ? 'You lead' : `${who(lead[0])} leads`} with ${lead[2]} in all.` : ''}`);
    if (lines.length) notify(`Voice swap reveal:\n${lines.join('\n')}`, true);
  }
  // Guess the voice: while voices are swapped, everyone can guess who's really behind each spot's voice. Guesses go to
  // the host, which counts them at each reshuffle (a point for each right one; the spot with your own voice doesn't
  // count) and sends the scores with the next shuffle (sc), so everyone's reveal shows them.
  let guessed = new Map(), guessTot = {}, myGuess = { n: 0, g: {} }; // the host's: slot -> { n, g: spot -> slot } and points in all; your guesses
  function takeGuess(from, m) {
    if (!isHost() || !swapOn() || m.n !== sw.n || !m.g || typeof m.g !== 'object') return;
    const g = {};
    for (const [k, v] of Object.entries(m.g)) if (/^\d$/.test(k) && Number.isInteger(v) && v >= 0 && v < SLOTS) g[k] = v;
    guessed.set(from, { n: m.n, g });
  }
  function scoreGuesses() {
    const behind = Object.fromEntries(Object.entries(sw.map).map(([s, spot]) => [spot, +s])), sc = {};
    for (const [from, { n, g }] of guessed) {
      if (n !== sw.n) continue;
      const right = Object.entries(g).filter(([spot, s]) => behind[spot] !== from && behind[spot] === s).length;
      guessTot[from] = (guessTot[from] || 0) + right;
      sc[from] = [right, guessTot[from]];
    }
    guessed = new Map();
    return sc;
  }
  function guess(spot, s) {
    if (myGuess.n !== sw.n) myGuess = { n: sw.n, g: {} };
    if (Number.isInteger(s)) myGuess.g[spot] = s; else delete myGuess.g[spot];
    const m = { t: 'guess', n: sw.n, g: myGuess.g }, h = slotted(hostSlot()), [c] = h ? h.conns : [];
    if (isHost()) takeGuess(slot, m); else if (c) c.send(m);
  }
  function renderGuess() {
    const box = $('guessRows'), here = roomSlots(), key = `${sw.n}|${here.join()}`;
    $('guessBox').hidden = !swapOn() || here.length < 3;
    if ($('guessBox').hidden || box.dataset.key === key) return;
    box.dataset.key = key;
    const name = (s) => (s === slot ? 'You' : nameOf(slotted(s)));
    box.replaceChildren(...here.map((spot) => {
      const label = document.createElement('label'), sel = document.createElement('select');
      label.className = 'field';
      label.append(spot === slot ? 'Your spot' : `${name(spot)}’s spot`, sel);
      sel.append(new Option('Who is it?', ''), ...here.filter((s) => s !== spot && s !== slot).map((s) => new Option(name(s), s)));
      sel.value = myGuess.n === sw.n && Number.isInteger(myGuess.g[spot]) ? String(myGuess.g[spot]) : '';
      sel.addEventListener('change', () => guess(spot, sel.value === '' ? null : +sel.value));
      return label;
    }));
  }
  let swapSet = '', swapSetAt = 0, deadWas = new Set();
  function swapTick() {
    const now = performance.now();
    if (swapOn() && !sw.warned && sw.next - now <= 10000) { sw.warned = true; chime('swap'); }
    if (!has('swap') || !peer || hostSlot() !== slot) return;
    const all = [slot, ...[...peers.values()].filter((p) => p.hello).map((p) => p.slot)].sort((a, b) => a - b), set = all.join();
    const dead = new Set(all.filter((s) => (s === slot ? mine.dead : slotted(s).dead))), died = rm.deaths && [...dead].some((s) => !deadWas.has(s));
    if (set !== swapSet) { swapSet = set; swapSetAt = now; }
    const mapped = Object.keys(sw.map).sort((a, b) => a - b).join();
    const due = !sw.n || now >= sw.next || (died && now - sw.at > 10000) || (mapped !== set && now - swapSetAt > 3000);
    if (!died || due) deadWas = dead; // a death within 10 s of the last reshuffle waits for its turn
    if (due) shuffle(all);
  }
  function shuffle(all) {
    const team = (s) => (s === slot ? mine.team : slotted(s).team), pitch = {};
    for (const s of all) { const f = 1.07 + Math.random() * 0.09; pitch[s] = +(Math.random() < 0.5 ? f : 1 / f).toFixed(3); }
    takeSwap({ n: nextN(sw.n), map: shuffleSpots(all, team, rm.with), pitch, left: rm.every * 60000, sc: scoreGuesses() }, slot);
    send(meMsg());
  }
  // A reshuffle where nobody keeps their own spot (with 2 or more players); own team / other team: as many spots as
  // possible on that side. ponytail: the best of 20000 random tries, not an exact matching; for 10 players that finds
  // a perfect one almost every time
  function shuffleSpots(all, team, want) {
    let best = null, top = -1;
    for (let i = 0; i < 20000 && top < all.length; i++) {
      const p = [...all];
      for (let j = p.length - 1; j > 0; j--) { const k = Math.floor(Math.random() * (j + 1)); [p[j], p[k]] = [p[k], p[j]]; }
      if (p.length > 1 && p.some((s, j) => s === all[j])) continue;
      const score = want === 'any' ? all.length : all.filter((s, j) => (team(s) === team(p[j])) === (want === 'team')).length;
      if (score > top) { best = p; top = score; }
    }
    return Object.fromEntries(all.map((s, j) => [s, best ? best[j] : s]));
  }

  // ---- who can hear you now: everyone not on the other team who's close enough, by their own hearing range, to where
  // your voice comes from (your spot, or the one voice swap gave it). The other team is left out: it would give away
  // who's near you. With League mode off, everyone in the room.
  function hearMe() {
    const s = swapOn() && Number.isInteger(sw.map[slot]) ? sw.map[slot] : slot, at = s === slot ? me : (slotted(s) || {}).pos;
    return [...peers.values()].filter((p) => p.call && (!rm.league || (teamOf(p) !== 'enemy' && (s === p.slot
      || (fresh(at) && fresh(p.pos) ? Math.hypot(at.x - p.pos.x, at.y - p.pos.y) * MAP < p.range : !inGameNow() && !playsNow(p)))))).map(nameOf);
  }

  // ---- ready check: everyone's setup in one table, from the ready part of their 'me' messages. Pressing it asks
  // everyone for theirs now ({t:'ready?'}), which also shows them a popup.
  let micAt = -Infinity, windowMode = ''; // when your mic last picked up sound; League's window mode (desktop app 1.4+)
  const readyNow = () => ({
    mic: !mic ? 'off' : muted ? 'muted' : performance.now() - micAt < 30000 ? 'ok' : 'quiet',
    share: !!share, map: !!(share && share.sq), app: client ? client.version || 'old' : 'web', win: windowMode, ptt: !!keys.ptt,
    bt: btMic, clip: performance.now() - clipAt < 60000, phone: PHONE,
  });
  // League's window mode: from League's own settings while its client is open (app 1.13+; its files change once a game
  // starts), else from its files. Fullscreen hides the overlay, so the ready check and Pregame switch it to Borderless
  // in one click through League's own settings, outside a game (a game keeps its own settings until it ends).
  const GS = '/lol-game-settings/v1/game-settings', WIN = ['fullscreen', 'windowed', 'borderless'];
  const winOk = () => lcuOn() && !!client.version && !newer('1.13.0', client.version);
  const winFixable = () => windowMode === 'fullscreen' && winOk() && !inGameNow();
  async function checkWindow() {
    const g = winOk() ? await lcuGet(GS) : null, m = g && g.General ? Number(g.General.WindowMode) : NaN;
    if (WIN[m]) windowMode = WIN[m];
    else if (client && client.windowMode) try { windowMode = (await client.windowMode()) || ''; } catch {}
  }
  async function fixWindow() {
    const g = await lcuGet(GS), gen = g && g.General && typeof g.General === 'object' ? g.General : null; // the whole section back, as League gave it, with Borderless
    const ok = !!gen && 'WindowMode' in gen && okStatus(await lcuAsk('PATCH', GS, { General: { ...gen, WindowMode: typeof gen.WindowMode === 'string' ? '2' : 2 } }))
      && okStatus(await lcuAsk('POST', '/lol-game-settings/v1/save'));
    await checkWindow();
    if (!ok || windowMode !== 'borderless') notify('League didn’t switch to Borderless: in League, Settings, Video, Window Mode.', true);
    send(meMsg());
    render();
    renderGame();
  }
  const winBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'btn small', textContent: 'Switch to Borderless' }); // kept, so a redraw can't eat a click
  winBtn.addEventListener('click', fixWindow);
  $('winFixBtn').addEventListener('click', fixWindow);
  // League's window stuck (What's new 235, app 1.57): League's own call restarts only its window, and League keeps your
  // party and your place in the queue. uxStep: 0 the button, 1 restarting until League answers again, 2 done (5 s)
  let uxStep = 0;
  const uxOk = () => winOk() && !newer('1.57.0', client.version) && !!lcu;
  async function fixUx() {
    if (uxStep === 1) return;
    uxStep = 1;
    renderGame();
    const ok = okStatus(await lcuAsk('POST', '/riotclient/kill-and-restart-ux'));
    if (ok) { await sleep(8000); for (let i = 0; i < 30 && !(await lcuGet('/lol-gameflow/v1/gameflow-phase')); i++) await sleep(1000); }
    else notify('League didn’t restart its window. Close League and open it again.', true);
    uxStep = ok ? 2 : 0;
    renderGame();
    if (ok) setTimeout(() => { uxStep = 0; renderGame(); }, 5000);
  }
  $('uxFixBtn').addEventListener('click', fixUx);
  const CELLS = {
    mic: { ok: ['good', 'Working'], quiet: ['ok', 'No sound yet'], muted: ['bad', 'Muted'], off: ['bad', 'Off'] },
    win: { borderless: ['good', 'Borderless'], windowed: ['ok', 'Windowed'], fullscreen: ['bad', 'Fullscreen: no overlay'] },
  };
  const appCell = (a) => (a === 'web' ? ['', 'Browser'] : a === 'old' ? ['bad', 'Old app: get the installer'] : oldApp(a) ? ['ok', `App ${a}: restart it to update`] : ['good', `App ${a}`]);
  function cell([h, text]) { const td = document.createElement('td'), dot = document.createElement('span'); dot.className = 'dot'; dot.dataset.h = h; td.append(dot, text); return td; }
  function renderReady() {
    $('readyRows').replaceChildren(...[[`${myName || 'You'} (you)`, readyNow(), true], ...[...peers.values()].map((p) => [nameOf(p), p.ready])].map(([name, r, mine]) => {
      const tr = document.createElement('tr'), who = document.createElement('td');
      who.textContent = name;
      tr.append(who);
      if (!r) { const td = cell(['', 'Not known yet']); td.colSpan = 5; tr.append(td); return tr; }
      tr.append(cell(CELLS.mic[r.mic] || ['', '—']), cell(r.share ? ['good', 'Shared'] : ['bad', 'Not shared']), cell(r.map ? ['good', 'Found'] : ['bad', 'Not found']),
        cell(r.phone ? ['', 'Phone'] : appCell(r.app)), cell(CELLS.win[r.win] || ['', '—']));
      if (mine && winFixable()) tr.lastChild.append(' ', winBtn);
      return tr;
    }));
  }
  // ---- version check: the newest app is the one on the site (latest.yml, which the app's own updater reads too).
  // Someone in the room with an older one gets a popup once, and the ready check shows it.
  const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
  const oldApp = (v) => v === 'old' || (!!latest && /^\d+\.\d+\.\d+$/.test(v) && newer(latest, v));
  fetch(ROOT + 'latest.yml', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).then((t) => { latest = (/^version:\s*([\d.]+)\s*$/m.exec(t) || [])[1] || ''; render(); }).catch(() => {});
  const warnedOld = new Set();
  function checkVersion(p) {
    const v = p.ready && p.ready.app;
    if (!v || !oldApp(v) || warnedOld.has(nameOf(p))) return;
    warnedOld.add(nameOf(p));
    notify(v === 'old' ? `${nameOf(p)} has a very old version of the app: they need the installer from the site.` : `${nameOf(p)} has app ${v}, and ${latest} is out: restarting the app installs it.`, true);
  }
  const myVersion = () => (!client ? 'Website' : `App ${client.version || '1.2 or older'}${client.version && latest && newer(latest, client.version) ? ` (${latest} is out)` : ''}`);

  // ---- League status: where everyone is in League, like its own friends list, from the 'st' (and 'min') of their
  // 'me' messages, sent again whenever it changes (statusTick)
  function renderLeagueStatus() {
    const row = (name, st, min) => {
      const tr = document.createElement('tr'), who = document.createElement('td'), [h, text] = STATUS[st] || ['', 'Not known: needs the desktop app'];
      who.textContent = name;
      tr.append(who, cell([h, text + (st === 'game' && min ? ` · ${min} min` : '')]));
      return tr;
    };
    $('statusRows').replaceChildren(row(`${myName || 'You'} (you)`, myStatus(), league ? Math.floor(gameNow() / 60) : 0), ...[...peers.values()].map((p) => row(nameOf(p), p.st, p.min)));
  }
  function statusTick() { const st = myStatus(); if (st !== stWas) { stWas = st; send(meMsg()); updateRoomListing(); } }

  $('readyBtn').addEventListener('click', async () => {
    $('readyBox').hidden = false;
    sendOnce({ t: 'ready?' });
    await checkWindow();
    render();
  });
  $('readyClose').addEventListener('click', () => { $('readyBox').hidden = true; });

  // ---- help a friend: what's wrong with someone's setup, from what their app tells everyone (the ready check's mic,
  // screen and minimap, push to talk, their app and League's window mode) and how your voice connection with them is
  let helpId = '';
  // ---- privacy code, like Discord's for its encrypted calls: a voice call goes straight between your two PCs,
  // encrypted with keys only those two hold (WebRTC's DTLS). Both sides turn the two keys' fingerprints into the same
  // 30 digits, so if you both see the same code in Help, nothing (not even the server that introduced you) sits between.
  async function privacyCode(pc) {
    const fp = (d) => (((d && /a=fingerprint:\S+ ([0-9a-f:]+)/i.exec(d.sdp)) || [])[1] || '').toUpperCase();
    // the side answering a call gets its stream before its own answer is set: wait for the connection then
    if (!fp(pc.currentLocalDescription) || !fp(pc.currentRemoteDescription)) await new Promise((ok) => { const f = () => { if (pc.connectionState === 'connected') { pc.removeEventListener('connectionstatechange', f); ok(); } }; pc.addEventListener('connectionstatechange', f); f(); });
    const a = fp(pc.currentLocalDescription), b = fp(pc.currentRemoteDescription);
    if (!a || !b) return '';
    const h = new DataView(await crypto.subtle.digest('SHA-256', new TextEncoder().encode([a, b].sort().join(','))));
    return [0, 1, 2, 3, 4, 5].map((i) => String(h.getUint32(i * 4) % 100000).padStart(5, '0')).join(' ');
  }
  function helpFor(p) {
    const r = p.ready, out = [], add = (h, text) => out.push([h, text]);
    const live = !!p.audio.srcObject && p.audio.srcObject.getAudioTracks().some((t) => t.readyState === 'live');
    const ms = p.rtt != null ? `${Math.round(p.rtt * 1000)} ms round trip${p.delayMs != null ? `, about ${p.delayMs} ms one-way plus buffer` : ''}` : 'some delay';
    if (p.linkStatus === 'reconnecting') add('ok', `Voice is reconnecting: ${p.linkReason || 'the connection was interrupted'}. Premade is retrying automatically.`);
    else if (p.linkStatus === 'reconnected') add('good', `${p.linkReason || 'Voice recovered'}${p.recoveryAt ? ` at ${new Date(p.recoveryAt).toLocaleTimeString()}` : ''}.`);
    if (!p.call || !live) add('bad', 'No voice connection with you yet. It can take 15 seconds; if it stays like this, one of you should leave the room and join again.');
    else if (p.health === 'bad' || p.health === 'ok') add(p.health, `${p.health === 'bad' ? 'Bad' : 'Shaky'} connection between you: ${ms}${p.jitterMs != null ? `, about ${Math.round(p.jitterMs)} ms in the audio buffer` : ''}${p.loss ? `, ${Math.round(p.loss * 100)}% of the sound lost` : ''}. Wi-Fi or a busy connection on either side does this; Less data (Voice settings, Microphone) helps.`);
    else add('good', `Voice connection is good${p.rtt != null ? ` (${ms}${p.jitterMs != null ? `, ${Math.round(p.jitterMs)} ms audio buffer` : ''})` : ''}.`);
    if (p.call && live && p.privacy) add('good', `Your voice is end-to-end encrypted. Privacy code: ${p.privacy}. If ${nameOf(p)} sees the same code in Help for you, nobody is listening in between.`);
    if (p.weak) add('', 'They lose some of your voice on the way, so it goes to them in lower quality until that stops.');
    if (p.echoes) add('bad', 'Their mic sends your voice back to you, from their speakers most likely. Headphones fix it.');
    if (!r) { add('', 'Their app hasn’t said how it’s set up yet. Press Check again.'); return out; }
    const mic = { off: ['bad', 'Their mic is off: they need to allow the microphone, or press Test mic in Settings, Voice.'], muted: ['bad', 'They’re muted.'],
      quiet: ['ok', 'Their mic hasn’t picked up any sound for 30 seconds: they should check the right mic is picked (Settings, Voice, Microphone) and that the noise gate isn’t too high.'], ok: ['good', 'Their mic picks up sound.'] }[r.mic];
    if (mic) add(...mic);
    if (r.bt) add('ok', 'Their mic is in phone quality (a Bluetooth headset’s mic, most likely), which makes what they hear sound like a phone call too. A separate mic, or the headset’s own USB dongle, fixes it.');
    if (r.clip) add('ok', `Their mic is too loud, so their voice crackles: they should ${r.phone ? 'hold their phone a little further from their mouth' : 'turn it down in Windows’ sound settings'}.`);
    if (r.ptt) add('', 'They use push to talk, so they’re heard only while they hold their key.');
    if (rm.league) { // only League mode needs the minimap to be heard in a game
      if (r.phone) add('', 'They’re on their phone, which can’t be on the map: once a game starts, nobody in it hears them.');
      else if (!r.share) add('bad', 'They aren’t sharing their screen, so once a game starts nobody hears them. The desktop app shares it by itself; on the website it’s Share League screen under the room, in Your tracking.');
      else if (!r.map) add('ok', 'Their minimap isn’t found: they should share the screen League is on, set League to Borderless, and be in a game, not the client.');
      else add('good', 'Their minimap is found.');
      if (playsNow(p) && !fresh(p.pos)) add('bad', 'This game their champion isn’t tracked, so you can’t hear them.');
    }
    if (r.app === 'web') { if (!r.phone) add('', 'They use the website. The desktop app adds League’s own data, the overlay and shortcuts that work in a game.'); }
    else if (oldApp(r.app)) add('ok', r.app === 'old' ? 'Their app is very old: they need the installer from the site.' : `Their app is ${r.app} and ${latest} is out: restarting the app installs it.`);
    else add('good', `App ${r.app}.`);
    if (r.win === 'fullscreen') add('bad', 'League is in Fullscreen, so their overlay can’t show: League’s Settings, Video, Window Mode, Borderless, or Switch to Borderless in their ready check (app 1.13).');
    return out;
  }
  function renderHelp() {
    const p = peers.get(helpId);
    if (!p) return $('helpDlg').close();
    $('helpTitle').textContent = `Help ${nameOf(p)}`;
    $('helpList').replaceChildren(...helpFor(p).map(([h, text]) => {
      const li = document.createElement('li'), dot = document.createElement('span');
      dot.className = 'dot';
      dot.dataset.h = h;
      li.append(dot, Object.assign(document.createElement('span'), { textContent: text }));
      return li;
    }));
  }
  function openHelp(id) { helpId = id; renderHelp(); $('helpDlg').showModal(); }
  $('helpClose').addEventListener('click', () => $('helpDlg').close());
  $('helpAsk').addEventListener('click', () => { const p = peers.get(helpId), [c] = p ? p.conns : []; if (c) c.send({ t: 'ready?' }); });
  $('helpCopy').addEventListener('click', async () => {
    const p = peers.get(helpId);
    if (!p) return;
    const pc = p.call && p.call.peerConnection;
    const details = {
      app: client && client.version || 'web', browser: navigator.userAgent,
      playerSlot: p.slot, voiceCall: !!p.call,
      connectionState: pc && pc.connectionState || 'unavailable', iceState: pc && pc.iceConnectionState || p.lastIce || 'unavailable',
      health: p.health || 'not measured', roundTripMs: p.rtt == null ? null : Math.round(p.rtt * 1000),
      estimatedOneWayIncludingBufferMs: p.delayMs ?? null, jitterBufferMs: p.jitterMs == null ? null : Math.round(p.jitterMs),
      packetLossPercent: Math.round((p.loss || 0) * 100), recovery: p.linkReason || 'none', recoveredAt: p.recoveryAt ? new Date(p.recoveryAt).toISOString() : null,
      audioOutput: outId ? 'selected device' : 'system default', capturedAt: new Date().toISOString(),
    };
    try { await navigator.clipboard.writeText(JSON.stringify(details, null, 2)); notify('Connection details copied.', true); }
    catch { notify('Could not copy connection details. Allow clipboard access and try again.', true); }
  });
  $('helpDlg').addEventListener('close', () => { helpId = ''; });

  let trackedAt = 0, lostWarned = false;
  function trackCheck() {
    if (fresh(me)) {
      if (lostWarned) notify('Tracking is back: found your champion again.');
      trackedAt = performance.now();
      lostWarned = false;
    } else if (share && trackedAt && !lostWarned && performance.now() - trackedAt > 10000 && (!client || league)) {
      lostWarned = true;
      notify('Tracking stopped: can’t see your minimap. If you’re still in a game, check your screen share.');
    }
  }

