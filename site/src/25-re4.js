  // ---- RE4 co-op (desktop app 1.28.8+): client.re4 runs re4-helper.exe (client/re4) and gets every check back as
  // JSON. Play backs up the saves and starts RE4 through Steam; the co-op mod's own menu does the connecting, over
  // Tailscale. The host shares their PC in Tailscale and puts the share link in an invite for each friend; the app link
  // (client/re4link.js) says who is online.
  let re4Busy = false, re4Next = null; // a button pressed while a status check runs waits for it
  function re4Rows(box, rows) {
    $(box).replaceChildren(...rows.map((r) => {
      const row = document.createElement('div'), dot = document.createElement('span'), t = document.createElement('span'), d = document.createElement('small');
      row.className = 're4row'; dot.className = 'dot'; dot.dataset.h = { good: 'good', warn: 'ok', bad: 'bad' }[r.level] || 'idle';
      t.textContent = r.title; d.textContent = r.detail || '';
      row.append(dot, t, d);
      return row;
    }));
  }
  async function re4(what = 'status', arg = '') {
    if (!client || !client.re4) { $('re4Play').disabled = true; $('re4Note').textContent = 'Update the app to use this page.'; return; }
    if (re4Busy) { if (what !== 'status') { re4Next = [what, arg]; $('re4Note').textContent = 'One moment…'; } return; }
    re4Busy = true;
    $('re4Play').disabled = true;
    const admin = 'click Yes in Windows’ prompt…';
    if (what !== 'status') $('re4Note').textContent = { play: 'Backing up saves, checking the co-op mod, then starting RE4…', setup: 'Setting up: ' + admin, theirs: 'Checking the co-op mod’s files, backing up saves, then switching…', ours: 'Switching back to our mod…',
      char: 'Switching character…', invite: 'Making the invite…', unfriend: 'Taking your friend off…', signin: 'Opening Tailscale’s sign-in…', share: 'Opening Tailscale…', join: 'Joining: ' + admin, remove: 'Removing: ' + admin }[what] || 'Working…';
    const s = await client.re4(what, arg).catch(() => null);
    re4Busy = false;
    if (re4Next) { const n = re4Next; re4Next = null; setTimeout(() => re4(...n)); if (what === 'status') return; }
    if (!s || s.error) { $('re4Note').textContent = s ? `Something went wrong: ${s.error}` : 'Update the app to use this page.'; return; }
    // a friend sees the host's address up top, the one to type in the game, not their own
    $('re4Role').textContent = s.role === 'friend' ? `Friend · your host is ${s.hostIp}` : { host: 'Host', none: 'Not set up yet' }[s.role] + (s.tunnelIp ? ` · Tailscale ${s.tunnelIp}` : '');
    $('re4SignIn').hidden = !['NeedsLogin', 'NoState'].includes(s.tailscale);
    re4Rows('re4Conn', s.connection); re4Rows('re4Priv', s.privacy); re4Rows('re4Game', s.game); re4Rows('re4Saves', [s.saves]);
    $('re4Play').disabled = !!s.why;
    $('re4SetupBox').hidden = !s.setup && s.role !== 'none';
    $('re4JoinPart').hidden = s.role !== 'none';
    $('re4FwNote').hidden = s.firewallOn;
    $('re4Remove').hidden = s.role === 'none';
    $('re4Friends').hidden = s.role !== 'host';
    $('re4HostBox').hidden = s.role !== 'friend';
    // Who is online over the app link, with their ping, and whether their game and mod match this PC's.
    const re4Mod = (x) => ({ theirs: 'their mod', ours: 'our mod', none: 'no mod' }[x.mod] || 'no mod') + (x.modVersion ? ' ' + x.modVersion : '');
    const peer = (p, name) => {
      if (!p || !p.online) return { level: 'idle', title: `${name}: offline`, detail: 'their Premade isn’t on the RE4 co-op page, or the link can’t reach them' };
      const diff = p.build && s.build && p.build !== s.build ? `a different game build: theirs is ${p.build}, yours ${s.build}`
        : p.mod !== s.mod || p.modVersion !== s.modVersion ? `a different co-op mod: they have ${re4Mod(p)}, you have ${re4Mod(s)}` : '';
      return { level: diff ? 'warn' : 'good', title: `${name}: online, ${p.ms == null ? '…' : p.ms + ' ms'}${p.running ? ', in RE4' : ''}`, detail: diff || 'same game build and co-op mod as you' };
    };
    re4Rows('re4FriendList', (s.friends || []).map((f) => peer((s.peers || []).find((x) => x.name === f.name), f.name)));
    [...$('re4FriendList').children].forEach((row, i) => {
      const b = document.createElement('button'), f = s.friends[i];
      b.className = 'btn small'; b.type = 'button'; b.textContent = 'Remove';
      b.addEventListener('click', () => { if (confirm(`Take ${f.name} off your list?`)) re4('unfriend', f.name); });
      row.querySelector('small').append(' ', b);
    });
    if (!s.friends || !s.friends.length) re4Rows('re4FriendList', [{ level: 'idle', title: 'No friends invited yet', detail: 'Make an invite below for each friend.' }]);
    if (s.role === 'friend') re4Rows('re4HostRow', [peer((s.peers || []).find((x) => x.ip === s.hostIp), 'Host')]);
    // Invite a friend: your Premade friends who aren't invited yet (online first), or someone else by name
    const pick = $('re4Pick'), had = pick.value, invited = new Set((s.friends || []).map((f) => f.name));
    const names = [...new Set(frRows().map((x) => x.riot.split('#')[0]))].filter((n) => !invited.has(n));
    pick.replaceChildren(...names.map((n) => new Option(n, n)), new Option('Someone else…', '*'));
    pick.value = [...pick.options].some((o) => o.value === had) ? had : pick.options[0].value;
    $('re4NameField').hidden = pick.value !== '*';
    if (what !== 'status') $('re4InviteBox').hidden = !(s.invite && what === 'invite');
    if (s.invite && what === 'invite') { $('re4InviteCode').value = s.invite; $('re4Name').value = ''; $('re4Link').value = ''; }
    if (what === 'join') { $('re4Code').value = ''; $('re4NewCode').value = ''; }
    $('re4Note').textContent = s.note || s.why || 'Backs up your saves, then starts RE4 through Steam.';
    // Their mod in a running game: Play as writes its character swap command, and its own files say if you're connected
    $('re4CharBox').hidden = s.mod !== 'theirs';
    $('re4CharGo').disabled = !s.inGame;
    re4Rows('re4InGame', [!s.inGame ? { level: 'idle', title: 'RE4 isn’t running', detail: 'Play, then load into your game' }
      : s.inGame.connected ? { level: 'good', title: s.role === 'friend' ? 'Connected to your host' : 'Your friend is connected', detail: s.inGame.character }
      : { level: 'warn', title: 'Not connected yet', detail: s.inGame.character || 'Premade connects you when the mod’s window opens. If it doesn’t, use Matchmaking, Direct Connect in the mod’s menu.' }]);
    const steps = s.mod === 'ours' ? ['Insert', 'RE4 co-op', 'Find Steam friends playing RE4', 'Play with your friend']
      : [s.role === 'friend' ? `Nothing to click: it joins your host (${s.hostIp}) by itself` : 'Nothing to click: it hosts by itself and waits for your friend', 'Load into the same chapter and area together'];
    $('re4Steps').replaceChildren(...steps.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
  }
  $('re4Play').addEventListener('click', () => re4('play'));
  $('re4Backup').addEventListener('click', () => re4('backup'));
  $('re4Backups').addEventListener('click', () => re4('backups'));
  $('re4Setup').addEventListener('click', () => re4('setup'));
  $('re4CharGo').addEventListener('click', () => re4('char', $('re4Char').value));
  $('re4Invite').addEventListener('click', () => {
    const n = $('re4Pick').value === '*' ? $('re4Name').value.trim() : $('re4Pick').value, link = $('re4Link').value.trim();
    if (!n) $('re4Name').focus(); else if (!link) $('re4Link').focus(); else re4('invite', n + '\n' + link);
  });
  $('re4Share').addEventListener('click', () => re4('share'));
  $('re4SignIn').addEventListener('click', () => re4('signin'));
  $('re4Pick').addEventListener('change', () => { $('re4NameField').hidden = $('re4Pick').value !== '*'; if ($('re4Pick').value === '*') $('re4Name').focus(); });
  $('re4Copy').addEventListener('click', () => navigator.clipboard.writeText($('re4InviteCode').value).then(() => notify('Copied. Send it to your friend in a private message.', true), () => notify('Couldn’t copy it. Select it and copy it yourself.', true)));
  $('re4Join').addEventListener('click', () => { if ($('re4Code').value.trim()) re4('join', $('re4Code').value.trim()); });
  $('re4Update').addEventListener('click', () => { if ($('re4NewCode').value.trim()) re4('join', $('re4NewCode').value.trim()); });
  $('re4Remove').addEventListener('click', () => { if (confirm('Remove RE4 co-op from this PC? Its firewall rules and friends list go; Tailscale and your saves stay.')) re4('remove'); });
  setInterval(() => { if (!document.querySelector('.view[data-view="re4"]').hidden && !document.hidden) re4(); }, 15000);
  // the sidebar's size (What's new 178): full or icons only. Its edge follows the mouse (at any App size) and settles on
  // the nearer size when let go; a click, Enter or Space switches; Premade remembers it
  const rail = document.querySelector('.rail'), grip = $('railGrip'), RAIL = [60, 212], RAIL_MID = 136;
  const railScale = () => rail.getBoundingClientRect().width / rail.offsetWidth || 1; // App size zooms the page
  function railSlim(slim) {
    rail.style.width = '';
    document.documentElement.classList.toggle('slim-rail', slim);
    grip.setAttribute('aria-label', slim ? 'Make the sidebar bigger' : 'Make the sidebar smaller');
    if (opts.slimRail !== slim) { opts.slimRail = slim; saveOpts(); }
  }
  railSlim(opts.slimRail);
  let railDrag = null, railMoved = false;
  grip.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    railDrag = { x: e.clientX, w: rail.offsetWidth, k: railScale() }; railMoved = false;
    grip.setPointerCapture(e.pointerId);
    railTip(null);
  });
  grip.addEventListener('pointermove', (e) => {
    if (!railDrag) return;
    const dx = (e.clientX - railDrag.x) / railDrag.k;
    if (!railMoved && Math.abs(dx) < 3) return;
    railMoved = true;
    const w = Math.max(RAIL[0], Math.min(RAIL[1], railDrag.w + dx));
    rail.style.width = w + 'px';
    document.documentElement.classList.add('rail-drag');
    document.documentElement.classList.toggle('slim-rail', w < RAIL_MID);
  });
  const railLetGo = () => {
    if (!railDrag) return;
    railDrag = null;
    document.documentElement.classList.remove('rail-drag');
    if (railMoved) railSlim(rail.offsetWidth < RAIL_MID);
  };
  grip.addEventListener('pointerup', railLetGo);
  grip.addEventListener('pointercancel', railLetGo);
  grip.addEventListener('click', () => { if (railMoved) railMoved = false; else railSlim(!document.documentElement.classList.contains('slim-rail')); });
  // icons only: the name of the button under the mouse or keyboard, beside it
  function railTip(b) {
    const tip = $('railTip');
    if (!b || PHONE || rail.offsetWidth >= RAIL_MID || railDrag) { tip.classList.remove('on'); return; }
    const k = railScale(), r = b.getBoundingClientRect();
    tip.textContent = b.querySelector('span').textContent;
    tip.style.left = r.right / k + 14 + 'px';
    tip.style.top = (r.top + r.height / 2) / k + 'px';
    tip.classList.add('on');
  }
  rail.addEventListener('pointerover', (e) => railTip(e.target.closest('.nav')));
  rail.addEventListener('pointerleave', () => railTip(null));
  rail.addEventListener('focusin', (e) => railTip(e.target.matches('.nav:focus-visible') ? e.target : null));
  rail.addEventListener('focusout', () => railTip(null));
  rail.addEventListener('scroll', () => railTip(null));
  function view(name, fade, list) { // fade: picked in the menu, so the page fades in (a shortcut's page is just there); list: true for League's list, false for Premade's, else the page's own
    bump('u', '#' + name);
    if (name === 'voice' || name === 'profile') store.set('lpc-start', name); // Premade opens on the one of these two you used last
    const btn = document.querySelector(`.nav[data-view="${name}"]`), inL = $('leagueList').contains(btn), lol = !!opts.justLeague || (list ?? inL); // a League page (or Just League): the sidebar shows League's list
    const swap = railLol !== null && lol !== railLol; // the list slides, so the page doesn't also fade in (never at startup)
    for (const v of document.querySelectorAll('main > .view')) { v.hidden = v.dataset.view !== name; v.classList.toggle('enter', !!fade && !swap); }
    for (const b of document.querySelectorAll('.rail .nav')) if (b.dataset.view === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    if (inL && !$('leagueFoot').contains(btn)) leaguePage = name; else if (btn && !inL) premadePage = name;
    if (lol !== railLol) {
      railLol = lol;
      rail.classList.toggle('lol', lol);
      $('premadeList').hidden = $('brandP').hidden = lol;
      $('leagueList').hidden = $('brandL').hidden = !lol;
      $('leagueNav').querySelector('span').textContent = lol ? 'Premade' : 'League';
      (lol ? $('leagueFoot') : $('premadeList')).append(document.querySelector('.rail [data-view="settings"]')); // What's new 229: Settings ends whichever list shows, so it opens without a swap
      if (swap) for (const el of lol ? [$('leagueList'), $('brandL')] : [$('premadeList'), $('brandP')]) el.classList.add(lol ? 'from-right' : 'from-left'); // shown again, so it plays again
    }
    railTip(null);
    if (name === 'profile') renderProfile();
    else proTint(); // Every page keeps your skin; the others leave it on Profile
    if (name === 'stats') renderStats();
    if (name === 'clips') { loadClips(); loadVids(); } // again: a game's row shows its match video (renderVids draws the rows)
    if (name === 'record') loadVids();
    if (name === 'val') loadClips();
    if (name === 'settings') { loadScreens(); serverStats(); setSec(store.get('lpc-setsec') || 'overlay'); }
    if (name === 'tft') renderTft();
    if (name === 'squad') renderSquadPage();
    if (name === 'help') renderRemoteHelp();
    if (name === 're4') re4();
    if (name === 'aion' && !$('aionFrame').getAttribute('src')) $('aionFrame').src = AION_URL;
    else if (name === 'aion') try { $('aionFrame').contentWindow.aionShown?.(); } catch {} // another site's in a local copy
    if (name === 'voice') refreshOpenRooms();
    main.scrollTop = 0;
    queueMicrotask(wtPlace); // the Watch together player follows you to a corner
    render();
    if (name === 'game' || name === 'pregame') renderGame();
  }
  const main = document.querySelector('main'), statsView = main.querySelector('.view[data-view="stats"]');
  for (const b of document.querySelectorAll('.nav[data-view]')) b.addEventListener('click', () => view(b.dataset.view, true));
  $('leagueNav').addEventListener('click', () => view(railLol ? premadePage : leaguePage, true, !railLol)); // the other list, Settings included (it sits in whichever list shows)
  // Settings (What's new 207): one section at a time, the last one picked (Overlay the first time); one this device
  // doesn't show (Overlay in a browser, Voice in Just League outside a room) gives way to the first one it does
  function setSec(want) {
    const btns = [...$('setList').querySelectorAll('[data-sec]')], b = btns.find((x) => x.dataset.sec === want && x.checkVisibility()) || btns.find((x) => x.checkVisibility());
    if (!b) return;
    store.set('lpc-setsec', b.dataset.sec);
    for (const x of btns) if (x === b) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current');
    for (const s of ovView.querySelectorAll('.setsec')) s.hidden = s.dataset.sec !== b.dataset.sec;
    if (b.dataset.sec === 'overlay') ovOpen();
    ovSync();
  }
  const openSet = (sec) => { store.set('lpc-setsec', sec); view('settings', true); }; // a hint's link: Settings on that section
  $('setList').addEventListener('click', (e) => { const b = e.target.closest('[data-sec]'); if (b) { setSec(b.dataset.sec); main.scrollTop = 0; } });

