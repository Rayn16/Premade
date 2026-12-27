  // ---- champion pictures and names from Riot's Data Dragon
  const DD = 'https://ddragon.leagueoflegends.com';
  let dd = null, ddVersion = '', ddAt = -Infinity; // dd: Promise of { version, byName: lower-case name or id -> id }
  let ddVersions = []; // this patch's version and the last one's, for Stats' patch changes
  const ddChamp = {}; // a champion's Data Dragon entry by its number (League's client) and its id
  const ddChampByName = {}; // and by the display name League sometimes supplies instead of its Data Dragon id
  const emblems = {}; // Riot's rank emblems by tier, from Data Dragon's TFT ranked regalia (the same crests as League's ranks)
  const emblem = (tier) => { const src = emblems[String(tier || '').toUpperCase()]; return src ? Object.assign(new Image(), { src, alt: '', className: 'emb' }) : ''; };
  const withEmblem = (tier, ...text) => { const s = document.createElement('span'); s.className = 'who'; s.append(emblem(tier), ...text); return s; };
  function ddragon() {
    ddAt = performance.now();
    dd = dd || (async () => {
      const versions = await (await fetch(`${DD}/api/versions.json`)).json(), version = versions[0];
      const [data, regalia] = await Promise.all([fetch(`${DD}/cdn/${version}/data/en_US/champion.json`).then((r) => r.json()).then((j) => j.data),
        fetch(`${DD}/cdn/${version}/data/en_US/tft-regalia.json`).then((r) => r.json()).catch(() => null)]); // without emblems, ranks are only text
      for (const [k, v] of Object.entries((regalia && regalia.data && regalia.data.RANKED_TFT) || {})) if (v && v.image && v.image.full) emblems[k.toUpperCase()] = `${DD}/cdn/${version}/img/tft-regalia/${v.image.full}`;
      const byName = {};
      for (const c of Object.values(data)) { byName[c.name.toLowerCase()] = c.id; byName[c.id.toLowerCase()] = c.id; ddChamp[c.key] = ddChamp[c.id] = c; ddChampByName[c.name.toLowerCase()] = ddChampByName[c.id.toLowerCase()] = c; }
      $('champs').replaceChildren(...Object.values(data).map((c) => new Option(c.name)));
      ddVersion = version;
      ddVersions = versions.slice(0, 2);
      render();
      return { version, byName };
    })();
    dd.catch(() => { dd = null; });
    return dd;
  }
  const ddSoon = () => { if (!dd && performance.now() - ddAt > 60000) ddragon().catch(() => {}); }; // at most once a minute after a failure
  const champPic = (id) => (id && ddVersion ? `${DD}/cdn/${ddVersion}/img/champion/${id}.png` : '');
  const picOf = (p) => champPic(p.champ) || p.face;
  function setPic(el, src, name) {
    const key = src || 'n:' + name;
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    if (!src) return void (el.textContent = name.trim().charAt(0).toUpperCase());
    const img = new Image();
    img.alt = '';
    img.src = src;
    el.replaceChildren(img);
  }

  const HEALTH = { good: 'Good connection', ok: 'Shaky connection: some lag or lost sound', bad: 'Bad connection: voice may cut out' };
  function stateText(p) {
    if (p.linkStatus === 'reconnecting') return 'Reconnecting voice…';
    if (p.linkStatus === 'reconnected' && Date.now() - p.recoveryAt < 8000) return 'Voice reconnected';
    if (!p.call || !p.audio.srcObject) return 'Connecting voice…';
    if (p.health === 'bad') return 'Bad connection: their voice may cut out';
    if (hostMuted(p.slot)) return 'Muted for everyone by the host';
    if (p.faded) return 'Faded out: you’re in a showdown';
    if (p.muted) return 'Muted by you';
    const dead = p.dead ? `Dead${p.respawn ? `, back in ${p.respawn} s` : ''}. ` : '';
    // the other team: no distance or direction (the map hides them too), only what you'd hear anyway
    if (!rm.league && (inGameNow() || playsNow(p))) return dead + 'Full volume: League mode is off';
    const at = heardAt(p), moved = spotOf(p) !== p.slot ? 'Voice swap, from someone else’s spot: ' : '';
    if (teamOf(p) === 'enemy') return dead + (p.scrambled ? 'Other team, scrambled: ' : 'Other team: ') + (fresh(at) && fresh(me) ? 'heard only when near you' : 'silent until both of your minimaps are tracked');
    if (!fresh(at)) return dead + (moved || (p.vol ? 'In the lobby (no minimap yet): ' : 'Minimap not tracked: ')) + (p.vol ? 'full volume' : 'silent during a game');
    if (!fresh(me)) return dead + (p.vol ? 'Full volume: your minimap isn’t tracked' : PHONE ? 'In a game, so silent: a phone isn’t on the map' : 'Silent until your minimap is tracked');
    const far = `${dead}${moved}${Math.round(dist(at)).toLocaleString('en-US')} units away: `;
    if (p.vol <= 0) return far + 'out of range';
    const side = p.pan < -0.2 ? ', to your left' : p.pan > 0.2 ? ', to your right' : '';
    const wall = p.bush ? ', in a bush (muffled)' : p.muffle >= 0.6 ? ', muffled' : p.muffle > 0.1 ? ', a bit muffled' : '';
    return far + (p.vol >= 1 ? 'close by, full volume' : `in range, ${pct(p.vol)} volume`) + side + wall;
  }
  function renderPlayer(p) {
    const name = nameOf(p), r = p.row, dot = r.querySelector('.dot'), kick = r.querySelector('.kick');
    r.querySelector('.nm').textContent = name + (p.slot === hostSlot() ? ' (host)' : '');
    r.querySelector('.crown').hidden = !crowned(p);
    dot.dataset.h = p.health;
    dot.title = HEALTH[p.health] || 'Connecting';
    dot.setAttribute('aria-label', dot.title);
    const mute = r.querySelector('.mute');
    mute.textContent = p.muted ? 'Unmute' : 'Mute';
    mute.setAttribute('aria-pressed', String(p.muted));
    mute.setAttribute('aria-label', `${p.muted ? 'Unmute' : 'Mute'} ${name}`);
    r.querySelector('.help').setAttribute('aria-label', `What's wrong with ${name}'s setup`);
    kick.hidden = hostSlot() !== slot;
    kick.setAttribute('aria-label', 'Remove ' + name + ' from the room');
    const hmb = r.querySelector('.hmute');
    hmb.hidden = hostSlot() !== slot;
    hmb.textContent = hostMuted(p.slot) ? 'Unmute for all' : 'Mute for all';
    hmb.setAttribute('aria-pressed', String(hostMuted(p.slot)));
    hmb.setAttribute('aria-label', `${hostMuted(p.slot) ? 'Unmute' : 'Mute'} ${name}’s mic for everyone`);
    const vol = r.querySelector('.pvol input');
    vol.setAttribute('aria-label', 'Volume for ' + name);
    if (document.activeElement !== vol) { vol.value = String(Math.round(p.user * 100)); vol.nextElementSibling.textContent = `${Math.round(p.user * 100)}%`; }
    const pl = r.querySelector('.plol'), lt = lolText(p), tier = p.lol && p.lol.rk ? p.lol.rk[0] : '', pk = (emblems[tier] || '') + lt;
    if (pl.dataset.key !== pk) { pl.dataset.key = pk; pl.textContent = lt; if (lt) pl.prepend(emblem(tier)); }
    r.querySelector('.watch').hidden = !canWatch(p);
    r.querySelector('.screen').hidden = !(canSee(p) && screensHidden.has(name));
    r.querySelector('.screen').setAttribute('aria-label', `Show ${name}’s screen`);
    r.querySelector('.watch').setAttribute('aria-label', `Watch ${name}’s game`);
    r.querySelector('.pstate').textContent = stateText(p) + (teamOf(p) !== 'enemy' && p.fx.length ? ` · ${[...new Set(p.fx.map((n) => FX[n].name))].join(' + ')} voice` : '');
    r.dataset.vol = p.vol.toFixed(2);
    const at = heardAt(p), near = fresh(me) && fresh(at) && teamOf(p) !== 'enemy', tag = r.querySelector('.ptag');
    r.querySelector('.pdist').textContent = near ? Math.round(dist(at)).toLocaleString('en-US') : '';
    tag.hidden = !near;
    tag.dataset.t = p.vol >= 0.66 ? 'close' : p.vol > 0 ? 'near' : 'far';
    tag.textContent = { close: 'Close', near: 'Near', far: 'Far' }[tag.dataset.t];
    r.dataset.team = teamOf(p);
    r.toggleAttribute('data-talking', shownTalking(p));
    r.toggleAttribute('data-dead', p.dead);
    setPic(r.querySelector('.pic'), picOf(p), name);
    updateRoomListing();
  }
  function render() {
    wakeTick();
    if (document.hidden) return;
    $('joinView').hidden = !!peer;
    $('roomView').hidden = !peer;
    $('proxRoom').hidden = !peer || !rm.league; // Proximity voice's parts, under the room while its League mode is on (What's new 207)
    document.documentElement.classList.toggle('in-room', !!peer); // Just League: the mic and Settings, Voice come back while in a room
    $('roomName').textContent = room;
    $('lockBtn').hidden = !peer || !!roomKey || hostSlot() !== slot;
    $('lockNote').hidden = !roomKey;
    $('lockNote').textContent = `Hidden${roomKey && !isHost() ? ': only friends the host ticked see it' : ''}. Password: ${roomKey.toUpperCase()}. The invite link includes it.`;
    renderHide();
    $('autoNote').hidden = !opts.autoRoom;
    for (const p of peers.values()) renderPlayer(p);
    renderMode();
    if (!$('readyBox').hidden) renderReady();
    renderLeagueStatus();
    renderGoalBoard();
    const hear = peer && fresh(me) ? hearMe() : null;
    $('hearMe').textContent = !hear ? '' : hear.length ? `Can hear you now: ${hear.join(', ')}.` : league ? 'No teammate can hear you right now.' : 'Nobody can hear you right now.';
    const retrying = [...dropped.values()];
    $('connectionStatus').hidden = !peer || !retrying.length;
    $('connectionStatus').textContent = retrying.length ? `Reconnecting to ${retrying.map((x) => x.name).filter(Boolean).join(', ') || 'a room member'} after their room connection dropped. Premade keeps retrying automatically.` : '';
    $('empty').hidden = peers.size > 0;
    $('empty').textContent = peer ? 'No one else is here yet. Send them the room code or the invite link.' : 'You’re not in a room yet.';
    const inGame = [...peers.values()].filter((p) => fresh(p.pos)).length + (fresh(me) ? 1 : 0);
    const lolNow = rm.league && inGameNow(); // the game layout only in League mode
    $('phase').dataset.game = lolNow ? 1 : 0;
    $('roomView').toggleAttribute('data-game', lolNow);
    $('roomDps').hidden = !client || !store.get('lpc-aion') || inGameNow(); // Aion 2's DPS meter for those who play it (meter.html, as in the pop-up; its pop-out button opens that)
    if (!$('roomDps').hidden && !$('roomDpsFrame').getAttribute('src')) { $('roomDpsFrame').onload = () => aionMeterTheme(); $('roomDpsFrame').src = 'meter.html?embed'; } // in the theme's colours
    renderRoomCard();
    $('phase').textContent = !rm.league ? 'League mode is off: everyone hears everyone at full volume, in games too.' : inGameNow()
      ? `In game: proximity is on. ${inGame} of ${peers.size + 1} players have their minimap tracked; you hear only those close to you.`
      : 'Lobby: everyone hears everyone at full volume. Once the game starts, you only hear players close to you on the map.';
    $('shareBtn').textContent = share && share.mode === 'league' ? 'Stop sharing' : 'Share League screen';
    $('shareBtn').disabled = !!share && share.mode === 'general';
    $('generalShareBtn').textContent = share && share.mode === 'general' ? 'Stop sharing' : 'Share screen or app';
    $('generalShareBtn').disabled = !!share && share.mode === 'league';
    $('changeShareBtn').hidden = !share;
    $('changeShareBtn').textContent = client ? 'Choose a different screen' : 'Change shared screen or audio';
    $('mini').hidden = !(share && share.mode === 'league' && share.sq);
    $('relearnBtn').hidden = !(share && fresh(me) && me.learned);
    $('face').hidden = !(share && fresh(me) && me.by === 'icon');
    $('pickForm').hidden = !(share && share.mode === 'league' && share.sq && !(fresh(me) && me.learned));
    if (!$('pickForm').hidden) ddSoon(); // the list of names; after a failure, Find me tries again
    $('me').textContent = share && share.mode === 'general' ? 'You’re sharing a screen or app with the room. League minimap tracking is off for this share.' : !share ? `Share the screen League is on so the page can see your minimap.${rm.league ? ' Until then you’re heard in the lobby, but not once a game starts.' : ''}`
      : !share.sq ? share.hint || 'Looking for your minimap. Make sure you shared the whole screen League is on.'
      : fresh(me) && me.by === 'icon' ? `Following this champion: ${pct(me.x)} across, ${pct(me.y)} down the minimap.`
      : fresh(me) && me.learned ? 'Your champion isn’t on the minimap, so following your camera box for now.'
      : fresh(me) ? 'Following your camera box until the page knows your champion’s icon: hold Space for a couple of seconds while you walk.'
      : 'Found your minimap. Looking for your champion and the white camera box…';
    renderStatus();
    drawMap();
    if (!profView.hidden) { proStatus(); renderLive(shownPro()); } // the live game's art once Data Dragon and the rune trees are in
    if ($('setup').open) renderWizard();
    if ($('helpDlg').open) renderHelp();
  }

  // the room's own card, side panels and bar (Open Design): the code and time in the room, who you can hear, your mic
  let roomSince = 0;
  function renderRoomCard() {
    if (!peer) return void (roomSince = 0);
    roomSince = roomSince || Date.now();
    const t = Math.floor((Date.now() - roomSince) / 1000), mm = (n) => String(n).padStart(2, '0');
    $('roomClock').textContent = t >= 3600 ? `${Math.floor(t / 3600)}:${mm(Math.floor(t / 60) % 60)}:${mm(t % 60)}` : `${Math.floor(t / 60)}:${mm(t % 60)}`;
    $('curCode').textContent = room;
    const near = [...peers.values()].filter((p) => teamOf(p) !== 'enemy' && fresh(me) && fresh(heardAt(p)) && p.vol > 0).sort((a, b) => dist(heardAt(a)) - dist(heardAt(b)));
    const rows = near.map((p) => { const li = document.createElement('li'); li.append(Object.assign(document.createElement('span'), { textContent: nameOf(p) }), Object.assign(document.createElement('b'), { textContent: Math.round(dist(heardAt(p))).toLocaleString('en-US') })); return li; });
    const key = near.map((p) => nameOf(p) + Math.round(dist(heardAt(p)) / 50)).join();
    if ($('inRange').dataset.key !== key) { $('inRange').dataset.key = key; $('inRange').replaceChildren(...rows); }
    $('rangeCount').textContent = `${near.length} in range`;
    $('barNear').textContent = inGameNow() ? `${near.length} nearby` : `${peers.size} in voice`;
    const mic = $('micSel').selectedOptions[0];
    $('roomMicName').textContent = `Input: ${(mic && mic.textContent) || 'your default mic'}`;
    $('barPtt').textContent = keys.ptt ? keyName(keys.ptt) : keys.mute || 'Open mic';
    $('barPttText').textContent = keys.ptt ? 'Push to talk: hold it to talk' : 'Mic is open';
    $('clipNowBtn').textContent = `Clip last ${opts.clipLen < 60 ? opts.clipLen + 's' : opts.clipLen / 60 + ' min'}`;
  }
  $('clipNowBtn').addEventListener('click', () => saveClip('key'));

