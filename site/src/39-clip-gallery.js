  // ---- the clip gallery (desktop app 1.7+): every clip in the folder with its picture, name, date and size. Star the
  // ones to keep (the clean-up never bins them), play and cut them, rename or bin them, or drag one into Discord.
  // Favorites are kept on this computer.
  let gallery = [], favs = new Set(load('lpc-clip-favs', [])), viewing = '', clipUrl = '', clipBytes = null;
  const saveFavs = () => store.set('lpc-clip-favs', JSON.stringify([...favs]));
  const hasGallery = () => !!(client && client.clips);
  async function loadClips() {
    if (hasGallery()) try {
      gallery = (await client.clips()) || [];
      // what's kept about clips and games that are gone goes with them
      const names = new Set(gallery.map((c) => c.name)), gone = Object.keys(clipMeta).filter((n) => !names.has(n));
      for (const n of gone) delete clipMeta[n];
      const used = new Set(Object.values(clipMeta).map((m) => String(m.g)));
      for (const g of Object.keys(clipGames)) if (!used.has(g) && !(curGame && String(curGame.id) === g)) { delete clipGames[g]; gone.push(g); }
      if (gone.length) saveMeta();
    } catch { gallery = []; }
    renderClips();
  }
  // the clean-up: clips that aren't saved go to the Recycle Bin until the folder is under your limit, first the ones
  // made by themselves that you never played, then the oldest
  async function cleanClips() {
    if (!opts.clipCap || !client || !client.clipsClean) return;
    const gone = (await client.clipsClean(opts.clipCap * 1e9, [...favs], Object.keys(clipMeta).filter((n) => autoClip(n) && !clipMeta[n].s)).catch(() => [])) || [];
    if (gone.length) notify(`Moved ${gone.length} old clip${gone.length > 1 ? 's' : ''} to the Recycle Bin, to keep the clips folder under ${opts.clipCap} GB.`, true);
  }
  function renderClips() {
    const g = hasGallery(), lol = gallery.filter((c) => !isAny(c.name) && !isVal(c.name)), n = g ? lol.length : clipNames.length, vals = g ? gallery.filter((c) => isVal(c.name)) : [];
    $('clipGrid').hidden = !g;
    $('clipList').hidden = g;
    if (g) $('clipGrid').replaceChildren(...clipRows(gallery.filter((c) => (!isAny(c.name) || clipMeta[c.name]) && !isVal(c.name))));
    else $('clipList').replaceChildren(...clipNames.slice(0, 10).map((c) => Object.assign(document.createElement('li'), { textContent: c })));
    $('valGrid').replaceChildren(...clipRows(vals, true)); // What's new 266: the Valorant page
    $('valNote').textContent = !clipsOn() ? 'Clips are off (Settings, Clips).' : vals.length ? '' : `No clips yet. In a Valorant match, press ${keys.clip || 'the clip key'}${opts.clipVoice ? ` or say “${SAY}”` : ''}.`;
    $('anyGrid').replaceChildren(...(g ? gallery.filter((c) => isAny(c.name)).map(clipCard) : [])); // Clip anywhere's, on the Recording page
    $('anyNote').textContent = !client ? 'Clip anywhere needs the Premade app.' : !opts.clipsAll ? '' : `Press ${keys.clip || 'the clip key'} in any app or game${opts.clipVoice ? `, or say “${SAY}” in a game or an app that fills your screen` : ''}.${opts.clipVoice ? '' : ' Turn on Clips by voice in Settings, Clips, to say it.'} Clips from outside League are listed here.`;
    // a search and date filter over the cards, and how full the folder is (the big picked clip of the Open Design layout
    // went with the rows by game: the player opens over the page instead)
    $('clipFind').hidden = !g || !$('clipGrid').childElementCount;
    $('clipCount').textContent = g && lol.length ? `${lol.length} clip${lol.length > 1 ? 's' : ''}` : '';
    filterClips();
    const used = gallery.reduce((t, c) => t + (c.size || 0), 0) / 1e9;
    $('clipStore').hidden = !g || !gallery.length;
    $('clipStoreText').textContent = opts.clipCap ? `${used.toFixed(1)} / ${opts.clipCap} GB` : `${used.toFixed(1)} GB`;
    $('clipStoreBar').style.width = `${opts.clipCap ? Math.min(100, (100 * used) / opts.clipCap) : 0}%`;
    $('clipNote').textContent = [n ? '' : opts.clips ? `No clips yet. During a game, press ${keys.clip || 'the clip key'}${opts.clipVoice ? ` or say “${SAY}”` : ''}${opts.clipMulti ? ', or get a double kill' : ''}.` : 'Clips are off (Settings, Clips).',
      g || !client ? '' : 'Restart the app to finish its update: version 1.7 adds the gallery.', g && n ? 'Drag a picture into Discord to send that clip.' : ''].filter(Boolean).join(' ');
  }
  let clipFilter = 'all';
  function filterClips() {
    const q = $('clipSearch').value.trim().toLowerCase(), since = clipFilter === 'today' ? new Date().setHours(0, 0, 0, 0) : clipFilter === 'week' ? Date.now() - 7 * 864e5 : 0, saved = clipFilter === 'saved';
    let day = null, shown = 0;
    const endDay = () => { if (day) { day.hidden = !shown; day.querySelector('b').textContent = shown; } };
    for (const row of $('clipGrid').children) {
      if (row.classList.contains('cgday')) { endDay(); day = row; shown = 0; continue; }
      const head = row.querySelector('.cghead').textContent.toLowerCase();
      for (const el of row.querySelectorAll('.clip')) {
        const c = gallery.find((x) => x.name === el.dataset.name) || vidsList.find((v) => v.name === el.dataset.vid);
        el.hidden = !!c && ((q && !(head + ' ' + el.textContent.toLowerCase()).includes(q)) || c.at < since || (saved && !el.hasAttribute('data-fav')));
      }
      row.hidden = !row.querySelector('.clip:not([hidden])');
      if ((q || saved) && !row.hidden) row.open = true;
      if (!row.hidden) shown++;
    }
    endDay();
  }
  // The Clips page by game (Rayan, 2026-11-16): each game is a row with your champion, the result, your K/D/A, newest
  // game first; click it and it opens on its match video's card, when Record every match made one, and its clips
  // (Rayan, 2026-11-17: "when i click on a match i get its clips and the full game"). A match video with no clips, or
  // from before rows by game, is a row of its own. Make a reel joins a game's clips into one video. Clips from before
  // this (and Clip anywhere's, from outside League) sit in a row a day.
  const openRows = new Set(); // the rows you opened, still open when the page draws them again
  function clipRows(list, val) { // val: the Valorant page's rows, no match videos
    const rows = new Map(), row = (key, r) => rows.get(key) || rows.set(key, { key, ...r, clips: [] }).get(key);
    for (const c of list) {
      const m = clipMeta[c.name], g = m && m.g && clipGames[m.g];
      row(g ? `g${m.g}` : `${isAny(c.name) ? 'any' : 'old'}${new Date(c.at).toDateString()}`, { g, any: isAny(c.name), at: g ? g.at : c.at }).clips.push(c);
    }
    if (!val) for (const v of vidsList) if (!isRec(v.name)) {
      const id = Object.keys(clipGames).find((k) => clipGames[k].v === v.name);
      row(id ? `g${id}` : v.name, { g: id && clipGames[id], at: id ? clipGames[id].at : v.at }).vid = v;
    }
    for (const k of openRows) if (k.startsWith('gv') === !!val && !rows.has(k)) openRows.delete(k); // the other page's stay
    const out = [], today = new Date().setHours(0, 0, 0, 0);
    let lastDay = '';
    for (const r of [...rows.values()].sort((a, b) => b.at - a.at)) {
      // a label a day (What's new 160): Today, Yesterday, the weekday, then the date
      const d = new Date(r.at), ago = Math.round((today - new Date(r.at).setHours(0, 0, 0, 0)) / 864e5);
      if (d.toDateString() !== lastDay) {
        lastDay = d.toDateString();
        const h = Object.assign(document.createElement('h3'), { className: 'cgday', textContent: ago <= 0 ? 'Today ' : ago === 1 ? 'Yesterday ' : ago < 7 ? `${d.toLocaleDateString([], { weekday: 'long' })} ` : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ` });
        h.append(document.createElement('b'));
        out.push(h);
      }
      out.push(clipRow(r));
    }
    return out;
  }
  // a game's row (What's new 160, Rayan's pick of 18 Nov: Open Design's rich rows with the champion's splash art, in the
  // skin you played, behind each): champion, Win or Loss, K/D/A, queue, time, length and clips, up to 4 clip pictures,
  // the full match's length (its highlights show only in the player, What's new 209). Open: the full match big beside its clips.
  function clipRow(r) {
    const el = document.createElement('details'), head = Object.assign(document.createElement('summary'), { className: 'cghead' }), who = Object.assign(document.createElement('span'), { className: 'cgwho' });
    const body = Object.assign(document.createElement('div'), { className: 'cgbody' });
    el.className = r.g || r.vid ? 'cgame' : 'cgame cgplain';
    if (r.g) el.dataset.g = r.key.slice(1);
    if (r.g && r.g.r) el.dataset.r = r.g.r === 'Win' ? 'win' : 'loss';
    el.open = openRows.has(r.key);
    el.addEventListener('toggle', () => (el.open ? openRows.add(r.key) : openRows.delete(r.key)));
    const vk = !r.g && r.vid && vidKda[r.vid.name], c = r.g ? champOf(r.g.c) : r.vid && vidChamp(r.vid.name), when = new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const pic = r.vid && vidPics[r.vid.name], len = pic && pic[1];
    const n = r.clips.length ? `${r.clips.length} clip${r.clips.length > 1 ? 's' : ''}` : '';
    if (c && (r.g || r.vid)) { // the splash, faded toward the right; a chroma or a skin League's art doesn't have falls back to the base one
      const art = Object.assign(document.createElement('img'), { className: 'cgart', alt: '', loading: 'lazy', decoding: 'async', src: `${DD}/cdn/img/champion/splash/${c.id}_${(r.g && r.g.s) | 0}.jpg` });
      art.addEventListener('error', () => { if (!art.src.endsWith('_0.jpg')) art.src = `${DD}/cdn/img/champion/splash/${c.id}_0.jpg`; else art.remove(); });
      head.append(art);
    }
    if (c) head.append(Object.assign(document.createElement('img'), { src: champPic(c.id), alt: '', className: 'cgchamp' }));
    const title = document.createElement('b');
    title.textContent = r.g && r.g.val ? 'Valorant' : r.g || r.vid ? (c && c.name) || 'League game' : r.any ? 'Screen clips' : 'Clips';
    if (r.g && r.g.r) title.append(' ', Object.assign(document.createElement('span'), { className: r.g.r === 'Win' ? 'cgwin' : 'cgloss', textContent: r.g.r === 'Win' ? 'Win' : 'Loss' }));
    who.append(title, Object.assign(document.createElement('span'), { className: 'sub', textContent: (r.g && r.g.val ? [when, n] : r.g ? [`${r.g.k} / ${r.g.d} / ${r.g.a}`, r.g.q, when, len && mmss(len), n] : r.vid ? [vk && `${vk.k} / ${vk.d} / ${vk.a}`, when, len && mmss(len), n] : [r.any ? 'Clip anywhere, outside League' : '', when, n]).filter(Boolean).join(' · ') }));
    head.append(who);
    if (r.clips.length) {
      const pics = Object.assign(document.createElement('span'), { className: 'cgpics' });
      for (const x of r.clips.slice(0, 4)) pics.append(Object.assign(document.createElement('img'), { src: x.pic || 'icon-192.png', alt: '' }));
      head.append(pics);
    }
    if (r.vid) head.append(Object.assign(document.createElement('span'), { className: 'cgfull', textContent: r.vid.rec ? '● Recording' : len ? `Full match ${mmss(len)}` : 'Full match' }));
    const side = r.vid && r.clips.length ? Object.assign(document.createElement('div'), { className: 'cgside' }) : body;
    const box = (to, tag, className, ...kids) => { const e = Object.assign(document.createElement(tag), { className }); e.append(...kids); to.append(e); };
    if (r.vid) box(body, 'ul', 'clips vidlist', vidRow(r.vid));
    if (side !== body) body.append(side);
    if (r.clips.length) box(side, 'div', 'clips', ...r.clips.map(clipCard));
    if (r.g && /^g\d+$/.test(r.key)) { // the game's scoreboard (What's new 169), from League's match history
      const b = Object.assign(document.createElement('button'), { className: 'btn small', type: 'button', textContent: 'Scoreboard' }), tb = Object.assign(document.createElement('div'), { className: 'toolbar' });
      tb.append(b);
      body.append(tb);
      b.addEventListener('click', async () => {
        b.disabled = true;
        const rep = await reportFor({ id: +r.key.slice(1) }).catch(() => null);
        if (rep) { const el2 = reportEl(rep); tb.replaceWith(el2); reportOpen(el2, rep); } else { b.disabled = false; b.textContent = 'No scoreboard: League doesn’t have this game now'; }
      });
    }
    if (r.g && r.clips.length > 1 && client.clipReel) {
      const b = Object.assign(document.createElement('button'), { className: 'btn small', type: 'button', textContent: r.g.val ? 'Make a reel of this match' : 'Make a reel of this game' });
      box(side, 'div', 'toolbar', b);
      b.addEventListener('click', async () => {
        b.disabled = true;
        b.textContent = 'Making the reel…';
        const d = new Date(r.g.at), first = r.clips[r.clips.length - 1].name;
        const name = await client.clipReel(r.clips.filter((x) => (clipMeta[x.name] || {}).w !== 'reel').map((x) => x.name).reverse(), `${(c && c.name.replace(/[\\/:*?"<>|.]/g, '')) || (r.g.val ? 'Valorant' : 'League')} reel ${two(d.getHours())}-${two(d.getMinutes())}`).catch(() => '');
        if (name) { clipMeta[name] = { g: clipMeta[first].g, w: 'reel' }; saveMeta(); keepKda(name, first); }
        notify(name ? `Reel saved: ${name}` : 'Couldn’t make the reel. It needs FFmpeg, which Premade fetches with your first clip: try again in a minute.', true);
        loadClips();
      });
    }
    el.append(head, body);
    return el;
  }
  $('clipSearch').addEventListener('input', filterClips);
  for (const b of document.querySelectorAll('[data-cf]')) b.addEventListener('click', () => { clipFilter = b.dataset.cf; for (const x of document.querySelectorAll('[data-cf]')) x.setAttribute('aria-pressed', String(x === b)); filterClips(); });
  function clipCard(c) {
    const el = document.createElement('div'), fav = favs.has(c.name);
    el.className = 'clip';
    el.dataset.name = c.name;
    el.toggleAttribute('data-fav', fav);
    el.innerHTML = `<img class="shot" alt="" draggable="true"><span class="cname"></span><span class="sub"></span><div class="cacts"><button class="btn small copy" type="button" hidden>${ico('copy')}Copy</button><button class="btn small star" type="button"></button><button class="btn small send" type="button" hidden>Send to room</button><details class="cmore"><summary class="btn small" aria-label="More">${ico('dots')}</summary><div class="cmenu"><button class="btn small ren" type="button">${ico('pen')}Rename</button><button class="btn small bin" type="button">${ico('bin')}Bin</button></div></details></div>`;
    const img = el.querySelector('.shot'), star = el.querySelector('.star'), label = c.name.replace(EXT, ''), meta = clipMeta[c.name], copy = el.querySelector('.copy');
    img.src = c.pic || 'icon-192.png';
    if (!c.pic) img.style.objectFit = 'contain';
    img.title = 'Click to play or cut, or drag into Discord or a folder';
    img.addEventListener('dragstart', (e) => { e.preventDefault(); client.clipDrag(c.name); });
    img.addEventListener('click', () => playClip(c.name));
    el.querySelector('.cname').textContent = label;
    const kda = kdaLine(c.name);
    if (kda) el.querySelector('.cname').after(kda);
    el.querySelector('.sub').textContent = `${new Date(c.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · ${(c.size / 1e6).toFixed(1)} MB`;
    if (meta) { // what saved it: by itself (a moment), or you (the key, your voice)
      const what = (meta.w === 'multi' && MULTI_TAG[Math.min(5, meta.n | 0)]) || CLIP_TAG[meta.w] || 'clip', tag = Object.assign(document.createElement('span'), { className: 'ctag', textContent: meta.w === 'key' ? 'Key' : meta.w === 'voice' ? 'Voice' : what[0].toUpperCase() + what.slice(1) });
      tag.toggleAttribute('data-auto', autoClip(c.name));
      el.querySelector('.sub').prepend(tag, ' ');
    }
    // Copy (app 1.48): the file on the clipboard, for Ctrl+V in Discord, WhatsApp or a folder
    copy.hidden = !client.clipCopy;
    copy.setAttribute('aria-label', `Copy ${label}`);
    copy.addEventListener('click', async () => notify((await client.clipCopy(c.name).catch(() => false)) ? `Copied “${label}”. Paste it with Ctrl+V in Discord, WhatsApp or a folder.` : 'Couldn’t copy that clip. Drag its picture into Discord instead.', true));
    starBtn(star, fav);
    star.setAttribute('aria-label', `${fav ? 'Stop saving' : 'Save'} ${label}`);
    star.addEventListener('click', () => { if (!favs.delete(c.name)) favs.add(c.name); saveFavs(); renderClips(); });
    el.querySelector('.send').addEventListener('click', async () => {
      const b = await client.clipRead(c.name).catch(() => null);
      if (!b) return notify('Couldn’t open that clip. It may have been moved or deleted.', true);
      if (await sendFile(new File([b], c.name, { type: /\.mp4$/i.test(c.name) ? 'video/mp4' : 'video/webm' }))) notify(`Sent “${label}” to your room`, true);
    });
    el.querySelector('.ren').addEventListener('click', () => { el.querySelector('.cmore').open = false; renameClip(c.name, el); });
    el.querySelector('.bin').addEventListener('click', async () => {
      if (!confirm(`Move “${label}” to the Recycle Bin?`)) return;
      if (await client.clipTrash(c.name)) { favs.delete(c.name); saveFavs(); } else notify('Couldn’t move that clip to the Recycle Bin.', true);
      loadClips();
    });
    return el;
  }
  function renameClip(name, el) {
    const form = document.createElement('form'), input = document.createElement('input'), ok = document.createElement('button');
    form.className = 'chatform';
    input.value = name.replace(EXT, '');
    input.maxLength = 100;
    input.setAttribute('aria-label', 'New name');
    ok.className = 'btn small';
    ok.textContent = 'Save';
    form.append(input, ok);
    el.querySelector('.cname').replaceWith(form);
    input.focus();
    input.select();
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') renderClips(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const to = await client.clipRename(name, input.value.trim());
      if (!to) return say('Couldn’t rename it: that name may be taken, or have a character Windows doesn’t allow (\\ / : * ? " < > |).');
      say('');
      if (favs.delete(name)) { favs.add(to); saveFavs(); }
      keepKda(to, name);
      if (clipMeta[name] && to !== name) { clipMeta[to] = clipMeta[name]; delete clipMeta[name]; saveMeta(); }
      loadClips();
    });
  }
  // the player and editor (What's new 211, Rayan's approved mockup, 2026-11-23): the name and X, the video with its own
  // bar (play, the time, how loud you hear it, full screen), the timeline (the highlights over the timestamps, a strip of
  // pictures whose white handles are the cut, their times under them, the red playhead), then one row of tools (Cut,
  // Speed, Shape, Text, Sound) with Reset and Save clip, and the picked tool's options on one line. Save clip makes a new
  // clip ("... cut") next to it: app 1.54 through ffmpeg (client.clipEdit), older apps in the page. App 1.19 streams the
  // video (client.media, premade://); older apps hand the page the whole file (clipBytes).
  const clipDlg = $('clipDlg'), vid = $('clipVideo');
  const secsText = (v) => `${Math.floor(v / 60)}:${(v % 60).toFixed(1).padStart(4, '0')}`;
  const two = (v) => String(Math.floor(v)).padStart(2, '0');
  let shownMarks = [], viewKind = 'clip';
  async function openPlayer(kind, name, marks) {
    reel = [];
    viewing = name;
    viewKind = kind;
    shownMarks = marks || [];
    if (!saving) URL.revokeObjectURL(clipUrl); // a save in the page may still read it
    clipUrl = '';
    clipBytes = null;
    const url = client.media && client.version !== '1.19.0' && client.media(kind, name); // 1.19's premade:// couldn't skip around
    if (url) vid.src = url;
    else {
      const b = await (kind === 'game' ? client.gameVideo('read', name) : client.clipRead(name)).catch(() => null);
      if (!b) return false;
      clipBytes = new Uint8Array(b);
      clipUrl = URL.createObjectURL(new Blob([clipBytes], { type: /\.mp4$/i.test(name) ? 'video/mp4' : 'video/webm' }));
      vid.src = clipUrl;
    }
    edReset();
    pickTool('cut');
    if (!clipDlg.open) clipDlg.showModal(); // the death reel's next video opens in it
    return true;
  }
  async function playClip(name) {
    if (clipMeta[name] && !clipMeta[name].s) { clipMeta[name].s = 1; saveMeta(); } // played: the clean-up no longer takes it first
    if (!(await openPlayer('clip', name, []))) return notify('Couldn’t open that clip. It may have been moved or deleted.', true);
    $('clipTitle').textContent = name.replace(EXT, '');
  }
  vid.addEventListener('error', () => { if (clipDlg.open && vid.getAttribute('src')) notify('Couldn’t open that video. It may have been moved or deleted.', true); });
  // the timeline shows the whole video, or on a match video (over 5 min) about 2 min around the cut, with a thin
  // whole-match line over it (call 9): allPct places on the whole video, atPct on the part in view
  const LONG = 300, SPAN = 120;
  let tlView = [0, 0];
  const dur = () => (Number.isFinite(vid.duration) ? vid.duration : 0), allPct = (t) => `${(100 * Math.min(t, dur())) / (dur() || 1)}%`;
  const atPct = (t) => `${(100 * (Math.min(Math.max(t, tlView[0]), tlView[1]) - tlView[0])) / (tlView[1] - tlView[0] || 1)}%`;
  const showTrim = () => {
    const a = +$('trimFrom').value, z = +$('trimTo').value;
    Object.assign($('tlSel').style, { left: atPct(a), right: `calc(100% - ${atPct(z)})` });
    for (const [id, t, box] of [['trimFromOut', a, 'cutA'], ['trimToOut', z, 'cutB']]) {
      Object.assign($(id), { textContent: secsText(t) }).style.left = `clamp(26px, ${atPct(t)}, calc(100% - 26px))`; // inside the timeline at its ends
      if (document.activeElement !== $(box)) $(box).value = secsText(t);
    }
    $('cutLen').textContent = `${(z - a).toFixed(1)} s`;
    Object.assign($('tlAllCut').style, { left: allPct(a), width: `${(100 * (z - a)) / (dur() || 1)}%` });
  };
  function setView(t) { // t: the time to keep in view
    const d = dur(), long = d > LONG, a = long ? Math.min(Math.max(0, t - SPAN / 2), d - SPAN) : 0, z = long ? a + SPAN : d;
    $('tl').toggleAttribute('data-long', long);
    $('tlAll').hidden = !long;
    if (a === tlView[0] && z === tlView[1]) return;
    tlView = [a, z];
    Object.assign($('tlAllWin').style, { left: allPct(a), width: `${(100 * (z - a)) / (d || 1)}%` });
    drawRuler();
    drawStrip();
    showTrim();
  }
  function playerReady() {
    const d = dur();
    for (const [id, v] of [['trimFrom', 0], ['trimTo', d]]) { $(id).max = d; $(id).value = v; }
    tlView = [0, 0];
    $('tl').hidden = !d;
    drawMarks();
    setView(0);
    vid.dispatchEvent(new Event('playerready'));
  }
  vid.addEventListener('loadedmetadata', () => {
    if (vid.duration !== Infinity) return playerReady();
    // a recording with no length in it (a game the app closed during): Chromium finds it at the end
    vid.addEventListener('durationchange', () => { vid.currentTime = 0; playerReady(); }, { once: true });
    vid.currentTime = 1e101;
  });
  // the timestamps (about ten, each a round number of seconds) and the highlights over them, each with its icon
  // (Rayan, 2026-10-22): a sword for your kill, crossed swords and a number for a multikill, a skull for a death, a
  // shield for an assist, a crown for an Ace, then the objective's own; red when it went against you
  const MARK_ICON = {
    kill: '<path d="M19 5 8.5 15.5M5.5 12.5l6 6M7 17l-3 3M19 5v4M19 5h-4"/>',
    multi: '<path d="M19 5 8.5 15.5M5.5 12.5l6 6M7 17l-3 3M5 5l10.5 10.5M18.5 12.5l-6 6M17 17l3 3"/>',
    death: '<path d="M12 3a7 7 0 0 0-7 7c0 2.6 1.4 4.3 3 5.2V19h8v-3.8c1.6-.9 3-2.6 3-5.2a7 7 0 0 0-7-7z"/><circle cx="9.5" cy="10.5" r="1.5" fill="currentColor"/><circle cx="14.5" cy="10.5" r="1.5" fill="currentColor"/><path d="M10.5 19v2M13.5 19v2"/>',
    assist: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M12 8v6M9 11h6"/>',
    ace: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z"/>',
    dragon: '<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z"/>',
    baron: '<path d="M4 19c0-6 3-11 8-11s8 5 8 11"/><path d="M8 19v-3M12 19v-4M16 19v-3"/><circle cx="12" cy="11.5" r="1.5" fill="currentColor"/>',
    herald: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>',
    grubs: '<ellipse cx="12" cy="13" rx="4" ry="6"/><path d="M8 10H4M8 14H4M16 10h4M16 14h4M10 7 8 3M14 7l2-4"/>',
    tower: '<path d="M7 21V9H5V4h3v2h2V4h4v2h2V4h3v5h-2v12z"/>',
    inhib: '<path d="M12 2l6 8-6 12-6-12z"/><path d="M6 10h12"/>',
  };
  const markKind = (t) => {
    const multi = MULTI.indexOf(t);
    return multi > 1 ? ['multi', multi] : /^You died/.test(t) ? ['death'] : /assist/.test(t) ? ['assist'] : /Ace|aced/.test(t) ? ['ace'] : /Baron/.test(t) ? ['baron']
      : /Herald/.test(t) ? ['herald'] : /Voidgrubs/.test(t) ? ['grubs'] : /Dragon/.test(t) ? ['dragon'] : /tower/.test(t) ? ['tower'] : /inhibitor/.test(t) ? ['inhib'] : ['kill'];
  };
  function drawRuler() {
    const [a, z] = tlView, d = z - a;
    if (!d) return;
    const step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800].find((x) => d / x <= 11) || 3600, ticks = [];
    for (let k = Math.ceil((2 * a) / step); (k * step) / 2 <= z; k++) {
      const tk = Object.assign(document.createElement('span'), { className: k % 2 ? 'tk' : 'tk big' });
      tk.style.left = atPct((k * step) / 2);
      if (!(k % 2)) tk.dataset.t = mmss((k * step) / 2);
      ticks.push(tk);
    }
    $('tlRuler').replaceChildren(...ticks);
    drawHead();
  }
  function drawMarks() { // over the whole video
    $('tlMarks').replaceChildren(...shownMarks.filter((m) => m.s <= dur()).map((m) => {
      const [k, n] = markKind(m.text), b = Object.assign(document.createElement('button'), { type: 'button', className: `mk ${k}${/died|aced|Lost|enemy/.test(m.text) ? ' bad' : ''}`, title: `${mmss(m.s)} ${m.text}` });
      b.setAttribute('aria-label', b.title);
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${MARK_ICON[k]}</svg>${n ? `<b>${n}</b>` : ''}`;
      b.style.left = allPct(m.s);
      b.addEventListener('click', () => { vid.currentTime = Math.max(0, m.s - 5); vid.play().catch(() => {}); });
      return b;
    }));
  }
  // ten pictures along the strip, of the part in view, from a second copy of the video
  const strip = Object.assign(document.createElement('video'), { muted: true, crossOrigin: 'anonymous', preload: 'auto' });
  let stripRun = 0;
  async function drawStrip() {
    const run = ++stripRun, cv = $('tlShots'), g = cv.getContext('2d'), [a, z] = tlView, n = 10, src = vid.currentSrc;
    g.clearRect(0, 0, cv.width, cv.height);
    if (!(z > a)) return;
    if (strip.src !== src) strip.src = src;
    if (strip.readyState < 2) await new Promise((res) => { strip.addEventListener('loadeddata', res, { once: true }); strip.addEventListener('error', res, { once: true }); setTimeout(res, 5000); });
    for (let i = 0; i < n && run === stripRun && strip.readyState >= 1; i++) {
      strip.currentTime = a + ((i + 0.5) * (z - a)) / n;
      await new Promise((res) => { strip.addEventListener('seeked', res, { once: true }); setTimeout(res, 3000); });
      if (run !== stripRun) return;
      try { g.drawImage(strip, (i * cv.width) / n, 0, cv.width / n, cv.height); } catch { break; }
    }
  }
  let dragging = false;
  function drawHead() {
    const t = vid.currentTime || 0, d = dur();
    if (d > LONG && !dragging && (t < tlView[0] || t > tlView[1])) return setView(t); // played out of view: the view follows
    $('tlHead').style.left = atPct(t);
    $('pFill').style.width = allPct(t);
    $('pTime').textContent = `${mmss(t)} / ${mmss(d)}`;
    const k = vid.paused ? 'play' : 'pause';
    if ($('pPlay').dataset.k !== k) { $('pPlay').dataset.k = k; $('pPlay').innerHTML = ico(k); $('pPlay').setAttribute('aria-label', vid.paused ? 'Play' : 'Pause'); }
    $('player').toggleAttribute('data-paused', vid.paused);
  }
  let headLoop = 0;
  const headTick = () => { drawHead(); headLoop = !vid.paused && clipDlg.open ? requestAnimationFrame(headTick) : 0; };
  vid.addEventListener('play', () => { if (!headLoop) headTick(); });
  for (const ev of ['pause', 'seeked', 'timeupdate']) vid.addEventListener(ev, drawHead);
  const playPause = () => (vid.paused ? vid.play().catch(() => {}) : vid.pause());
  $('pPlay').addEventListener('click', playPause);
  vid.addEventListener('click', playPause);
  // Left and Right skip 5 s back or forward (Rayan, 2026-11-28), full screen too; in a box or on a slider they stay its own
  document.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -5, ArrowRight: 5 }[e.key];
    if (!step || !clipDlg.open || !dur() || e.ctrlKey || e.altKey || e.metaKey || typing(e)) return;
    e.preventDefault();
    vid.currentTime = Math.min(dur(), Math.max(0, vid.currentTime + step));
    drawHead();
  });
  // the speaker on the bar: only how loud you hear it (Sound changes the saved clip)
  const showVol = () => { const off = vid.muted || !vid.volume; $('pMute').innerHTML = ico(off ? 'mute' : 'vol'); $('pMute').setAttribute('aria-label', vid.muted ? 'Unmute' : 'Mute'); };
  showVol();
  $('pMute').addEventListener('click', () => { vid.muted = !vid.muted; showVol(); });
  $('pVol').addEventListener('input', (e) => { vid.volume = +e.target.value; vid.muted = false; showVol(); });
  // full screen: app 1.21 lets the page have it; older apps refuse it, so the player fills the window instead (Esc leaves)
  const fillWin = (on) => $('player').toggleAttribute('data-full', on);
  $('pFull').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if ($('player').hasAttribute('data-full')) fillWin(false);
    else $('player').requestFullscreen().catch(() => fillWin(true));
  });
  clipDlg.addEventListener('cancel', (e) => { if ($('player').hasAttribute('data-full')) { e.preventDefault(); fillWin(false); } });
  // the tools (Rayan, 2026-11-23: today's, made easier): one speed for the whole clip, a shape (square, phone, 4:5) with
  // zoom and the picture dragged inside its frame, one caption dragged on the video, the clip's volume or none. Every
  // change shows over the video (edDraw) as it's saved.
  const E0 = { speed: 1, shape: 0, zoom: 1, x: 0.5, y: 0.5, text: '', size: 0.08, tx: 0.5, ty: 0.88, vol: 1, mute: false };
  let E = { ...E0 }, tool = 'cut';
  const edited = (e = E) => e.speed !== 1 || !!e.shape || e.zoom > 1 || !!e.text.trim() || e.vol !== 1 || e.mute;
  const looks = (e = E) => !!e.shape || e.zoom > 1 || !!e.text.trim(); // what shows over the video
  const edFrame = (W, H, e = E) => { // the part of the picture kept (w x h from sx, sy) and its size saved (cw x ch)
    const a = e.shape || W / H, cw = Math.round(Math.min(W, H * a) / 2) * 2, ch = Math.round(cw / a / 2) * 2, w = cw / e.zoom, h = ch / e.zoom; // zoomed in, it keeps the size
    return { cw, ch, w, h, sx: (W - w) * e.x, sy: (H - h) * e.y };
  };
  // whole: the preview, the frame on the whole picture with the rest dimmed; else just the frame, as it's saved
  function edDraw(g, src, whole, e = E) {
    const W = src.videoWidth, H = src.videoHeight;
    if (!W || !H) return;
    const f = edFrame(W, H, e), [CW, CH] = whole ? [W, H] : [f.cw, f.ch], fx = (CW - f.cw) / 2, fy = (CH - f.ch) / 2, k = f.cw / f.w;
    if (g.canvas.width !== CW || g.canvas.height !== CH) Object.assign(g.canvas, { width: CW, height: CH });
    if (whole && (f.cw < W || f.ch < H)) {
      g.fillStyle = '#000';
      g.fillRect(0, 0, CW, CH);
      g.globalAlpha = 0.35;
      g.drawImage(src, fx - f.sx * k, fy - f.sy * k, W * k, H * k);
      g.globalAlpha = 1;
    }
    g.drawImage(src, f.sx, f.sy, f.w, f.h, fx, fy, f.cw, f.ch);
    if (whole && (f.cw < W || f.ch < H)) Object.assign(g, { strokeStyle: '#fff', lineWidth: Math.max(2, W / 400) }).strokeRect(fx, fy, f.cw, f.ch);
    const text = e.text.trim();
    if (!text) return;
    const px = Math.round(Math.min(f.cw, f.ch) * e.size);
    Object.assign(g, { font: `800 ${px}px "Segoe UI", system-ui, sans-serif`, textAlign: 'center', textBaseline: 'middle', lineWidth: px / 6, lineJoin: 'round', strokeStyle: '#000', fillStyle: '#fff' });
    g.strokeText(text, fx + f.cw * e.tx, fy + f.ch * e.ty, f.cw * 0.92);
    g.fillText(text, fx + f.cw * e.tx, fy + f.ch * e.ty, f.cw * 0.92);
  }
  // what ffmpeg needs for the same picture (app 1.54's clip-edit): in the video's own pixels
  function ffEdit(e, W, H) {
    const f = edFrame(W, H, e), r = Math.round, even = (v) => r(v / 2) * 2;
    return { speed: e.speed, crop: e.shape || e.zoom > 1 ? [even(f.w), even(f.h), r(f.sx), r(f.sy)] : null, size: [f.cw, f.ch], text: e.text.trim(), px: r(Math.min(f.cw, f.ch) * e.size), tx: r(f.cw * e.tx), ty: r(f.ch * e.ty), vol: e.vol, mute: e.mute };
  }
  let edLoop = 0;
  const edTick = () => { edDraw($('edView').getContext('2d'), vid, true); edLoop = !$('edView').hidden && clipDlg.open ? requestAnimationFrame(edTick) : 0; };
  function edShow() {
    $('edView').hidden = !looks();
    if (looks() && !edLoop) edTick();
    vid.playbackRate = E.speed;
    $('player').toggleAttribute('data-drag', (tool === 'shape' && (!!E.shape || E.zoom > 1)) || (tool === 'text' && !!E.text.trim()));
    for (const [sel, k] of [['[data-speed]', 'speed'], ['[data-shape]', 'shape'], ['[data-size]', 'size']]) for (const b of clipDlg.querySelectorAll(sel)) b.setAttribute('aria-pressed', String(+b.getAttribute(sel.slice(1, -1)) === E[k]));
    $('edZoom').value = E.zoom;
    $('edZoomOut').textContent = `${E.zoom.toFixed(1)}×`;
    if (document.activeElement !== $('edText')) $('edText').value = E.text;
    $('edVol').value = E.vol;
    $('edVolOut').textContent = `${Math.round(E.vol * 100)}%`;
    $('edMute').setAttribute('aria-pressed', String(E.mute));
  }
  function pickTool(t) {
    tool = t;
    for (const b of clipDlg.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === t));
    for (const o of clipDlg.querySelectorAll('[data-opt]')) o.hidden = o.dataset.opt !== t;
    edShow();
  }
  function edReset() { E = { ...E0 }; edShow(); }
  for (const b of clipDlg.querySelectorAll('[data-tool]')) b.addEventListener('click', () => pickTool(b.dataset.tool));
  for (const b of clipDlg.querySelectorAll('[data-speed]')) b.addEventListener('click', () => { E.speed = +b.dataset.speed; edShow(); });
  for (const b of clipDlg.querySelectorAll('[data-shape]')) b.addEventListener('click', () => { Object.assign(E, { shape: +b.dataset.shape, x: 0.5, y: 0.5 }); edShow(); });
  for (const b of clipDlg.querySelectorAll('[data-size]')) b.addEventListener('click', () => { E.size = +b.dataset.size; edShow(); });
  $('edZoom').addEventListener('input', (e) => { E.zoom = +e.target.value; edShow(); });
  $('edText').addEventListener('input', (e) => { E.text = e.target.value; edShow(); });
  $('edVol').addEventListener('input', (e) => { E.vol = +e.target.value; edShow(); });
  $('edMute').addEventListener('click', () => { E.mute = !E.mute; edShow(); });
  $('edReset').addEventListener('click', edReset);
  // dragging on the video: Shape moves the picture inside its frame, Text moves the caption
  $('edView').addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault();
    const cv = $('edView'), W = vid.videoWidth, H = vid.videoHeight, r = cv.getBoundingClientRect(), s = Math.min(r.width / W, r.height / H), f = edFrame(W, H), k = f.cw / f.w, was = { ...E };
    const in01 = (v, m = 0) => Math.min(1 - m, Math.max(m, v));
    cv.setPointerCapture(e.pointerId);
    const move = (m) => {
      const dx = (m.clientX - e.clientX) / s, dy = (m.clientY - e.clientY) / s; // in the video's pixels
      if (tool === 'text') Object.assign(E, { tx: in01(was.tx + dx / f.cw, 0.05), ty: in01(was.ty + dy / f.ch, 0.05) });
      else Object.assign(E, { x: W > f.w ? in01(was.x - dx / k / (W - f.w)) : 0.5, y: H > f.h ? in01(was.y - dy / k / (H - f.h)) : 0.5 });
    };
    const up = () => { cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); };
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
  });
  // apps before 1.54: plays the cut once, hidden and silent, drawing each frame through edDraw into a recorder
  // ponytail: takes as long as the cut plays (30 s at 2× is 15 s); app 1.54 saves through ffmpeg instead
  async function reEncode(src, from, to, e, pct) {
    const ex = Object.assign(document.createElement('video'), { crossOrigin: 'anonymous', preload: 'auto', src });
    const on = (n) => new Promise((res, rej) => { ex.addEventListener(n, res, { once: true }); ex.addEventListener('error', rej, { once: true }); });
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), ac = new AudioContext(), dst = ac.createMediaStreamDestination(), gain = ac.createGain(), parts = [];
    try {
      await on('loadedmetadata');
      ex.currentTime = from;
      await on('seeked');
      edDraw(g, ex, false, e);
      gain.gain.value = e.mute ? 0 : e.vol;
      ac.createMediaElementSource(ex).connect(gain).connect(dst);
      const mr = new MediaRecorder(new MediaStream([...cv.captureStream(60).getVideoTracks(), ...dst.stream.getAudioTracks()]), { mimeType: MIME, videoBitsPerSecond: vRate(opts.clipQ, opts.clipFps) });
      const stopped = new Promise((res) => { mr.onstop = res; });
      mr.ondataavailable = (ev) => { if (ev.data.size) parts.push(ev.data); };
      ex.playbackRate = e.speed;
      mr.start(1000);
      await ex.play();
      await new Promise((res) => {
        ex.addEventListener('ended', res, { once: true });
        const tick = () => {
          if (ex.currentTime >= to) return res();
          edDraw(g, ex, false, e);
          pct(Math.round((100 * (ex.currentTime - from)) / (to - from)));
          ex.requestVideoFrameCallback(tick);
        };
        ex.requestVideoFrameCallback(tick);
      });
      ex.pause();
      mr.stop();
      await stopped;
    } finally {
      ac.close();
      ex.removeAttribute('src');
      ex.load();
    }
    const b = new Uint8Array(await new Blob(parts).arrayBuffer());
    return cutClip(b, b, 0, [0, 1e6]); // writes its length in
  }
  // dragging on the timeline moves the playhead; dragging a white handle moves that end of the cut; the whole-match line jumps
  const timeAt = (e) => { const r = $('tlStrip').getBoundingClientRect(); return tlView[0] + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (tlView[1] - tlView[0]); };
  const setEnd = (id, t) => { $(id).value = t; $(id).dispatchEvent(new Event('input')); };
  function drag(el, fn) {
    el.addEventListener('pointerdown', (e) => {
      if (e.button || !dur() || e.target.closest('.mk')) return;
      e.preventDefault();
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      dragging = el !== $('tlAll');
      fn(e);
      const move = (m) => fn(m), up = () => { dragging = false; el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    });
  }
  drag($('tlView'), (e) => { vid.currentTime = timeAt(e); drawHead(); });
  drag($('tlAll'), (e) => { const r = $('tlAll').getBoundingClientRect(); vid.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * dur(); drawHead(); });
  drag($('pLine'), (e) => { const r = $('pLine').getBoundingClientRect(); vid.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * dur(); drawHead(); });
  drag($('tlSel').querySelector('.a'), (e) => setEnd('trimFrom', timeAt(e)));
  drag($('tlSel').querySelector('.b'), (e) => setEnd('trimTo', timeAt(e)));
  $('trimFrom').addEventListener('input', () => { $('trimFrom').value = Math.min(+$('trimFrom').value, +$('trimTo').value - 1); vid.currentTime = +$('trimFrom').value; showTrim(); });
  $('trimTo').addEventListener('input', () => { $('trimTo').value = Math.max(+$('trimTo').value, +$('trimFrom').value + 1); vid.currentTime = +$('trimTo').value; showTrim(); });
  // Cut's options: the times typed (1:02.5 or 62.5), Start here and End here at the playhead, Play the cut
  const typedTime = (s) => { const m = /^\s*(?:(\d+):)?(\d+(?:\.\d*)?)\s*$/.exec(s); return m ? (+m[1] || 0) * 60 + +m[2] : NaN; };
  for (const [box, id] of [['cutA', 'trimFrom'], ['cutB', 'trimTo']]) $(box).addEventListener('change', () => { const t = typedTime($(box).value); if (Number.isFinite(t)) setEnd(id, Math.min(t, dur())); $(box).blur(); showTrim(); });
  $('cutHereA').addEventListener('click', () => { const t = vid.currentTime; setEnd('trimFrom', t); vid.currentTime = t; });
  $('cutHereB').addEventListener('click', () => { const t = vid.currentTime; setEnd('trimTo', t); vid.currentTime = t; });
  $('cutPlay').addEventListener('click', () => { vid.currentTime = +$('trimFrom').value; vid.play().catch(() => {}); });
  vid.addEventListener('timeupdate', () => { if (!vid.paused && +$('trimTo').value < vid.duration - 0.5 && vid.currentTime >= +$('trimTo').value) { vid.pause(); nextMark(); } });
  vid.addEventListener('ended', () => { if (reel.length) nextMark(); }); // a highlight running to the video's end
  // the cut, from the bytes in memory, or (streamed) from the video's first MB and the part around the cut
  // ponytail: guesses where the cut is in a streamed file from its share of the length (the bit rate barely moves),
  // with 20 s to spare on each side
  async function cutNow(bytes, src, d, from, to) {
    if (bytes) return cutClip(bytes, bytes, 0, [from, to]);
    const part = async (a, z) => { const r = await fetch(src, { headers: { Range: `bytes=${a}-${z}` } }); return [new Uint8Array(await r.arrayBuffer()), +((r.headers.get('content-range') || '').split('/')[1] || 0)]; };
    const [head, size] = await part(0, 2 ** 20 - 1);
    if (size <= head.length) return cutClip(head, head, 0, [from, to]);
    if (!d) return null;
    const a = Math.max(0, Math.floor((size * (from - 20)) / d)), [body] = await part(a, Math.min(size - 1, Math.ceil((size * (to + 20)) / d)));
    return cutClip(head, body, 0, [from, to], true);
  }
  // Save clip: the cut with the edits as a new clip beside this one, its % on the button; it keeps going when the window
  // closes. App 1.54 saves it through ffmpeg (full quality, on the times set); older apps (or no ffmpeg yet) in the page:
  // an .mp4's plain cut through the app's clipCut, a .webm's cut here, an edit recorded again here
  let saving = false;
  const showSave = (p) => { $('trimSave').disabled = p != null; $('trimSave').textContent = p == null ? 'Save clip' : `Saving ${Math.max(0, Math.min(100, p | 0))}%`; };
  $('trimSave').addEventListener('click', async () => {
    if (saving) return;
    const from = +$('trimFrom').value, to = +$('trimTo').value, e = { ...E }, re = edited(e), like = viewing, kind = viewKind, src = vid.currentSrc, bytes = clipBytes, d = dur(), W = vid.videoWidth, H = vid.videoHeight;
    saving = true;
    showSave(0);
    vid.pause();
    vid.currentTime = from;
    await new Promise((res) => { vid.addEventListener('seeked', res, { once: true }); setTimeout(res, 1500); });
    const pic = looks(e) && document.createElement('canvas').getContext('2d');
    if (pic) edDraw(pic, vid, false, e);
    const jpg = await shot(pic ? pic.canvas : vid);
    let name = client.clipEdit && W ? await client.clipEdit(kind, like, from, to, ffEdit(e, W, H), jpg, showSave).catch(() => '') : '';
    if (!name) {
      const mp4 = !re && /\.mp4$/i.test(like) && client.clipCut;
      if (mp4) name = await client.clipCut(like, from, to).catch(() => '');
      else {
        const out = await (re ? reEncode(src, from, to, e, showSave) : cutNow(bytes, src, d, from, to)).catch(() => null);
        name = out ? await client.clip(out, jpg, like) : '';
      }
    }
    saving = false;
    showSave(null);
    if (!name) return notify(re ? 'Couldn’t save your edit.' : 'Couldn’t cut this clip.', true);
    keepKda(name, like);
    if (clipMeta[like]) { clipMeta[name] = { ...clipMeta[like], s: 1 }; saveMeta(); } // in its game's row, and yours to keep
    notify(`Saved the ${re ? 'edit' : 'cut'} as “${name.replace(EXT, '')}”.`, true);
    await cleanClips();
    loadClips();
  });
  $('clipClose').addEventListener('click', () => clipDlg.close());
  clipDlg.addEventListener('close', () => {
    reel = [];
    stripRun++;
    strip.removeAttribute('src');
    strip.load();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    fillWin(false);
    vid.pause(); vid.removeAttribute('src'); vid.load();
    if (!saving) URL.revokeObjectURL(clipUrl); // a save in the page may still read it
    clipUrl = ''; clipBytes = null;
  });
  $('clipsFolder').addEventListener('click', () => client && client.clipsFolder && client.clipsFolder());

