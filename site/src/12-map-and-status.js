  // ---- status bar
  function renderStatus() {
    const mb = $('muteBtn');
    mb.dataset.state = muted || hostMuted(slot) ? 'muted' : !keys.ptt ? 'on' : pttDown ? 'talk' : 'ptt';
    mb.setAttribute('aria-pressed', String(muted));
    mb.lastChild.textContent = hostMuted(slot) ? 'Muted by the host' : muted ? 'Muted' : !keys.ptt ? 'Mic on' : pttDown ? 'Talking' : `Push to talk: ${keyName(keys.ptt)}`;
    const [h, text] = !peer ? ['', 'Not in a room'] : peer.disconnected ? ['bad', 'Reconnecting to the server…'] : peer.open ? ['good', 'Connected'] : ['ok', 'Connecting…'];
    $('roomLink').textContent = text;
    $('roomLink').dataset.t = h === 'good' ? 'close' : 'near';
    $('sbVersion').textContent = myVersion();
    const upd = appUpdate === 'ready' || (client && client.update && client.version && latest && newer(latest, client.version));
    for (const b of [$('restartBtn'), $('updateBtn')]) { b.hidden = !upd; b.textContent = appUpdate === 'ready' ? 'Update ready: restart' : appUpdate === 'getting' ? 'Downloading the update…' : `Update to ${latest}`; b.disabled = appUpdate === 'getting'; }
    if (appUpdate === 'ready' && !updShown && !document.querySelector('dialog[open]')) { updShown = true; $('updDlg').showModal(); } // the update pop-up, in the middle of the app, once it's downloaded
    $('railMic').dataset.state = mb.dataset.state; // the rail's foot: your name and the same mic button
    $('railMicText').textContent = mb.lastChild.textContent;
    $('railName').textContent = myName || 'Player';
    $('railPic').textContent = (myName || 'P')[0].toUpperCase();
  }

  // ---- the big live map: your minimap (or a drawing of the Rift), everyone's champion, your hearing range, who's talking
  const mapEl = $('map'), mapG = mapEl.getContext('2d'), roomMapEl = $('roomMap');
  const mapBg = document.createElement('canvas'); // your minimap from the screen share, without the gold circle
  let mapBgAt = -Infinity;
  const rift = document.createElement('canvas'); // Summoner's Rift from terrain.js: ground, walls, river, brush
  {
    const grid = document.createElement('canvas'), g = grid.getContext('2d'), img = g.createImageData(128, 128), C = [[24, 40, 42], [6, 12, 17], [22, 70, 96], [32, 78, 46]];
    grid.width = grid.height = 128;
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) img.data.set([...C[Terrain.at((x + 0.5) / 128, (y + 0.5) / 128)], 255], (y * 128 + x) * 4);
    g.putImageData(img, 0, 0);
    rift.width = rift.height = 512;
    const rg = rift.getContext('2d');
    rg.filter = 'blur(3px)'; // softens the 128-cell grid's steps
    rg.drawImage(grid, 0, 0, 512, 512);
  }
  const riftMini = document.createElement('canvas'); // the same inside the minimap's frame, under spots read off the minimap
  {
    riftMini.width = riftMini.height = 512;
    const g = riftMini.getContext('2d'), o = Terrain.onMinimap;
    g.fillStyle = 'rgb(6, 12, 17)'; // wall
    g.fillRect(0, 0, 512, 512);
    g.drawImage(rift, o.x * 512, o.y * 512, o.w * 512, o.h * 512);
  }
  let markers = []; // what the map shows, for the test hooks
  let myPic = null; // your champion's picture for your own marker
  function drawMap() {
    const shown = [mapEl, roomMapEl].find((c) => c.offsetParent); // its section isn't showing: neither the Proximity voice page's nor the room's
    if (!shown) return;
    const S = Math.round(shown.clientWidth * devicePixelRatio * (shown.currentCSSZoom || 1)); // sharp at any App size
    if (!S) return;
    if (mapEl.width !== S) mapEl.width = mapEl.height = S;
    const g = mapG, k = S / 420;
    g.imageSmoothingQuality = 'high';
    g.drawImage(performance.now() - mapBgAt < STALE ? mapBg : riftMini, 0, 0, S, S);
    markers = [];
    if (fresh(me)) {
      const x = me.x * S, y = me.y * S, R = (range / MAP) * S;
      g.fillStyle = 'rgba(200, 170, 110, 0.12)';
      g.strokeStyle = 'rgba(200, 170, 110, 0.95)';
      g.lineWidth = 2 * k;
      g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.stroke();
      g.setLineDash([5 * k, 5 * k]);
      g.strokeStyle = 'rgba(200, 170, 110, 0.55)';
      g.beginPath(); g.arc(x, y, R * (FADES[opts.fade] || FADES.normal), 0, 7); g.stroke(); // where the fade starts
      g.setLineDash([]);
    }
    for (const p of peers.values()) {
      if (!fresh(p.pos) || teamOf(p) === 'enemy') continue; // the other team never shows on the map
      const t = teamOf(p), img = p.row.querySelector('.pic img');
      marker(g, p.pos.x * S, p.pos.y * S, 11 * k, k, t === 'enemy' ? '#ff5c5c' : t === 'ally' ? '#4aa8ff' : mapTalk(), img, nameOf(p), shownTalking(p), fresh(me) && p.vol <= 0, p.dead);
      markers.push({ name: nameOf(p), x: p.pos.x, y: p.pos.y, talking: shownTalking(p) });
    }
    if (fresh(me)) {
      const src = champPic(mine.champ);
      if (src && (!myPic || myPic.dataset.src !== src)) { myPic = new Image(); myPic.dataset.src = myPic.src = src; }
      marker(g, me.x * S, me.y * S, 12 * k, k, '#c8aa6e', src ? myPic : me.by === 'icon' ? $('face') : null, 'You', myTalking(), false, mine.dead);
      markers.push({ name: 'You', x: me.x, y: me.y, talking: myTalking() });
    }
    if (shown === roomMapEl) { if (roomMapEl.width !== S) roomMapEl.width = roomMapEl.height = S; roomMapEl.getContext('2d').drawImage(mapEl, 0, 0); }
    const off = [...peers.values()].filter((p) => !fresh(p.pos)).map(nameOf);
    const hid = [...peers.values()].some((p) => fresh(p.pos) && teamOf(p) === 'enemy');
    $('offmap').textContent = [fresh(me) ? '' : share ? 'Looking for your champion on your minimap.' : PHONE ? `A phone isn’t on the map${rm.league ? ', so you and friends in a game can’t hear each other until it ends' : ''}.` : 'Share your League screen to put yourself on the map.',
      off.length ? `Not on the map yet, ${rm.league && inGameNow() ? 'so silent' : 'heard at full volume'}: ${off.join(', ')}.` : '', hid ? 'The other team is hidden on the map.' : ''].filter(Boolean).join(' ');
  }
  const mapTalk = () => (look.dark ? look.talk : '#0ac8b9'); // the theme's talking glow; in Light League's teal, as Light's own is too dark for a minimap
  function marker(g, x, y, r, k, color, img, label, talking, dim, dead) {
    g.save();
    g.globalAlpha = dim ? 0.45 : 1;
    if (talking) {
      g.shadowColor = g.strokeStyle = mapTalk(); g.shadowBlur = 18 * k; g.lineWidth = 3 * k;
      g.beginPath(); g.arc(x, y, r + 5 * k, 0, 7); g.stroke();
      g.shadowBlur = 0;
    }
    g.fillStyle = dead ? '#5b5a56' : color;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    const ok = img && !dead && (img instanceof HTMLImageElement ? img.complete && img.naturalWidth > 0 : true);
    if (ok) { g.save(); g.beginPath(); g.arc(x, y, r - 2.5 * k, 0, 7); g.clip(); g.drawImage(img, x - r, y - r, 2 * r, 2 * r); g.restore(); }
    g.font = `600 ${Math.round(12 * k)}px "IBM Plex Sans", system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'top'; g.lineJoin = 'round';
    g.lineWidth = 4 * k; g.strokeStyle = 'rgba(1, 10, 19, 0.9)';
    g.strokeText(label, x, y + r + 4 * k);
    g.fillStyle = '#f0e6d2';
    g.fillText(label, x, y + r + 4 * k);
    g.restore();
  }

  // ---- talking now: a glow on cards, the map and the overlay. Their gate silences them between words,
  // so any sound means talking; it holds for 0.4 s after the last.
  const wave = new Float32Array(2048);
  setInterval(() => {
    let changed = false;
    const now = performance.now();
    for (const p of peers.values()) {
      if (!p.src) continue;
      p.an.getFloatTimeDomainData(wave);
      let top = 0;
      for (const v of wave) top = Math.max(top, Math.abs(v));
      if (top > 0.02) p.spokeAt = now;
      const t = now - p.spokeAt < 400;
      if (t !== p.talking) { p.talking = t; changed = true; }
    }
    if (changed) render();
    micCheck();
    attenuateCheck();
    pushOverlay();
  }, 100);
  // ---- lowering other apps while friends talk (Voice settings), as Discord's attenuation: while anyone you can
  // actually hear talks, the app turns every other app's sound down by opts.attenuate, and back a second after
  let friendTalkAt = -Infinity, attenuated = 0;
  function attenuateCheck() {
    if (!client || !client.attenuate) return;
    const now = performance.now();
    if (opts.attenuate && [...peers.values()].some((p) => p.talking && p.out > 0.02)) friendTalkAt = now;
    const want = now - friendTalkAt < 1000 ? opts.attenuate : 0;
    if (want !== attenuated) { attenuated = want; client.attenuate(want); }
  }

