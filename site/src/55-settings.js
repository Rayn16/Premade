  // ---- keyboard shortcuts. The Windows client registers them system-wide (keysOk says which took); otherwise
  // they work while this page has focus.
  let keysOk = {}, capture = '', lone = false;
  const PTT_KEYS = /^(Key[A-Z]|Digit\d|Numpad\d|F\d{1,2}|Mouse[345]|Backquote|CapsLock|Tab|Space|(Alt|Control|Shift)(Left|Right))$/;
  const keyName = (c) => c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Numpad ').replace(/^Mouse/, 'Mouse ').replace('Backquote', '`').replace('CapsLock', 'Caps Lock')
    .replace(/^(Alt|Control|Shift)(Left|Right)$/, (m, a, b) => `${b} ${a === 'Control' ? 'Ctrl' : a}`);
  const comboOf = (e) => {
    const k = (/^Key([A-Z])$/.exec(e.code) || /^Digit(\d)$/.exec(e.code) || /^(F\d{1,2}|PageUp|PageDown|Home|End|Insert|Delete)$/.exec(e.code) || [])[1]; // and the keys above the arrows
    return k ? [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', k].filter(Boolean).join('+') : '';
  };
  const mouseCode = (e) => ({ 1: 'Mouse3', 3: 'Mouse4', 4: 'Mouse5' })[e.button] || '';
  async function applyKeys() {
    store.set('lpc-keys', JSON.stringify(keys));
    pttDown = false;
    if (client) { try { keysOk = (await client.keys(keys)) || {}; } catch { keysOk = {}; } }
    applyMic();
    renderKeys();
  }
  function renderKeys() {
    $('kMute').textContent = keys.mute || 'Off';
    $('kShow').textContent = keys.show || 'Off';
    $('kClip').textContent = $('kValClip').textContent = keys.clip || 'Off';
    $('kRec').textContent = keys.rec || 'Off';
    $('kOverlay').textContent = keys.overlay || 'Off';
    $('kBoard').textContent = keys.board || 'Off';
    $('kPtt').textContent = keys.ptt ? keyName(keys.ptt) : 'Off (open mic)';
    for (const b of document.querySelectorAll('.keyrow [data-key]')) { // only these buttons: other boxes keep what they drew in data-key
      b.textContent = capture === b.dataset.key ? (capture === 'ptt' ? 'Press a key or mouse button…' : lone ? 'Hold Ctrl, Alt or Shift too…' : 'Press the keys…') : b.dataset.key === 'ptt' ? 'Set key' : 'Change';
    }
    $('pttOff').hidden = !keys.ptt;
    const busy = (ks) => ks.filter((k) => keys[k] && !keysOk[k]).map((k) => keys[k]), taken = (b) => `Another app already uses ${b.join(' and ')}, so pick something else.`;
    $('keysNote').textContent = busy(['overlay', 'board']).length ? taken(busy(['overlay', 'board'])) : '';
    $('showNote').textContent = busy(['show']).length ? taken(busy(['show'])) : '';
    $('clipKeyNote').textContent = busy(['clip']).length ? taken(busy(['clip'])) : '';
    renderRec();
    $('talkNote').textContent = !client ? 'In a browser these work while this page is in front.'
      : busy(['mute']).length ? taken(busy(['mute']))
      : keys.ptt && !keysOk.ptt ? 'Push to talk only works while this window is in front on this computer.' : '';
  }
  function onCapture(e) {
    e.preventDefault();
    if (e.key === 'Escape') { capture = ''; return applyKeys(); }
    if (capture === 'ptt') {
      const c = e.type === 'mousedown' ? mouseCode(e) : e.code;
      if (PTT_KEYS.test(c)) { keys.ptt = c; capture = ''; applyKeys(); }
      return;
    }
    if (e.type !== 'keydown') return;
    const c = comboOf(e);
    if (c.includes('+') || /^(F\d|PageUp$|PageDown$|Insert$)/.test(c)) { keys[capture] = c; capture = ''; applyKeys(); } // alone, Home, End and Delete would be taken from typing everywhere
    else if (c) { lone = true; renderKeys(); } // a letter alone would fire while you type
  }
  // while a button waits for keys, the app lets go of its Windows hotkeys: Windows hands a hotkey's keys to the app that
  // took it and never to this page, so pressing one of ours (or picking the same keys again) did nothing
  for (const b of document.querySelectorAll('.keyrow [data-key]')) b.addEventListener('click', () => {
    capture = b.dataset.key; lone = false; renderKeys();
    if (client) client.keys({ capture: true }).catch(() => {});
  });
  // app 1.45.1 reads the keys too and sends them here: keys another app took as its hotkey (NVIDIA's Alt+Z...) never reach this page
  if (client && client.on) client.on('key', (k) => { if (capture && capture !== 'ptt' && /^combo:/.test(k)) { keys[capture] = k.slice(6); capture = ''; applyKeys(); } });
  addEventListener('mousedown', (e) => { if (capture && !e.target.closest?.('.keyrow [data-key]') && !(capture === 'ptt' && mouseCode(e))) { capture = ''; applyKeys(); } }); // a click elsewhere cancels
  $('pttOff').addEventListener('click', () => { keys.ptt = ''; applyKeys(); });
  const typing = (e) => e.target instanceof Element && !!e.target.closest('input, select, textarea');
  const pushTalk = (down) => { if (pttDown !== down) { pttDown = down; applyMic(); } };
  addEventListener('keydown', (e) => {
    if (capture) return onCapture(e);
    if (e.repeat) return;
    if (keys.mute && !keysOk.mute && comboOf(e) === keys.mute) { e.preventDefault(); toggleMute(); }
    else if (keys.clip && !keysOk.clip && client && comboOf(e) === keys.clip) { e.preventDefault(); saveClip('key'); }
    else if (keys.rec && !keysOk.rec && client && comboOf(e) === keys.rec) { e.preventDefault(); toggleScreenRec(); }
    else if (keys.overlay && !keysOk.overlay && client && comboOf(e) === keys.overlay) { e.preventDefault(); toggleOverlay(); }
    else if (keys.board && !keysOk.board && client && comboOf(e) === keys.board) { e.preventDefault(); toggleBoard(); }
    else if (keys.ptt && !keysOk.ptt && e.code === keys.ptt && !typing(e)) pushTalk(true);
  });
  addEventListener('keyup', (e) => { if (keys.ptt && !keysOk.ptt && e.code === keys.ptt) pushTalk(false); });
  addEventListener('mousedown', (e) => {
    if (capture === 'ptt' && mouseCode(e)) return onCapture(e);
    if (keys.ptt && !keysOk.ptt && mouseCode(e) === keys.ptt) { e.preventDefault(); pushTalk(true); }
  });
  addEventListener('mouseup', (e) => { if (keys.ptt && !keysOk.ptt && mouseCode(e) === keys.ptt) { e.preventDefault(); pushTalk(false); } });
  addEventListener('blur', () => { if (!keysOk.ptt) pushTalk(false); });
  $('muteBtn').addEventListener('click', toggleMute);
  $('railMic').addEventListener('click', toggleMute);

  // ---- screens to share (Windows client)
  async function loadScreens() {
    if (!client) return;
    let list = [];
    try { list = await client.screens(); } catch {}
    const want = store.get('lpc-screen') || (list.find((s) => s.main) || list[0] || {}).id;
    $('screens').replaceChildren(...list.map((s, i) => {
      const b = document.createElement('button'), img = new Image(), label = document.createElement('span');
      b.type = 'button';
      b.className = 'screen';
      b.setAttribute('aria-pressed', String(s.id === want));
      img.alt = '';
      img.src = s.thumb;
      label.textContent = `Screen ${i + 1}${s.main ? ' (main)' : ''}`;
      b.append(img, label);
      b.addEventListener('click', () => {
        store.set('lpc-screen', s.id);
        client.useScreen(s.id);
        loadScreens();
        if (share && share.mode === 'league') { stopShare(); startShare(); }
      });
      return b;
    }));
  }

  // ---- setup wizard, on first launch and from Settings
  const setup = $('setup');
  let step = 1, use = ''; // How will you use Premade? 'rooms', 'league' (Just League, What's new 184) or not picked yet
  // what you play (store lpc-plays): the screen check finds League's minimap, so only League players on a PC get it.
  // Just League plays League. lpc-plays-re4: saved since RE4 co-op was a choice (an older list keeps RE4 co-op showing)
  const plays = () => (use === 'league' ? ['league'] : [...$('wPlays').querySelectorAll('input:checked')].map((i) => i.value));
  const playsHad = (v, none) => { const had = store.get('lpc-plays'); return had === null ? none : had.split(',').includes(v) || (v === 're4' && !store.get('lpc-plays-re4')); };
  const savePlays = (l) => { store.set('lpc-plays', l.join(',')); store.set('lpc-plays-re4', '1'); lpcRoot(); };
  const lookShow = () => { presetShow(); for (const b of $('wLooks').children) b.setAttribute('aria-pressed', $('ovPresets').querySelector(`[data-preset="${b.dataset.preset}"]`).getAttribute('aria-pressed')); };
  function showStep(n) {
    const mini = !PHONE && plays().includes('league'), noMic = use === 'league'; // Just League has no voice, so no mic test (What's new 207)
    if (n === 2 && noMic) n = step < 2 ? 3 : 1;
    if (n === 3 && !mini) n = step < 3 ? 4 : noMic ? 1 : 2;
    step = n;
    const skip = [noMic && 2, !mini && 3].filter(Boolean); // steps this path leaves out
    setup.querySelectorAll('.step .eyebrow').forEach((e, i) => { e.textContent = `Step ${i + 1 - skip.filter((s) => s < i + 1).length} of ${4 - skip.length}`; });
    $('wLeague').hidden = !plays().includes('league');
    for (const b of $('wUse').children) b.setAttribute('aria-pressed', String(b.dataset.use === use));
    $('wPlays').hidden = use !== 'rooms';
    $('wRooms').hidden = use === 'league';
    $('wJustHint').hidden = use !== 'league';
    $('wLol').hidden = use !== 'league';
    $('wNext').disabled = n === 1 && !use;
    $('wNext').classList.toggle('primary', n !== 4 || use === 'league'); // one red button: Create a room on the rooms path
    if (n === 4 && use === 'league') lookShow();
    for (const s of setup.querySelectorAll('.step')) s.hidden = +s.dataset.step !== n;
    setup.querySelectorAll('.steps li').forEach((li, i) => { li.toggleAttribute('data-done', i < n); li.hidden = noMic && i === 1; });
    $('wBack').hidden = n === 1;
    $('wNext').textContent = n === 4 ? 'Done' : 'Next';
    (n === 2 ? $('wMic') : $('micHome')).append($('micBox'));
    (n === 3 ? $('wScreens') : $('screenHome')).append($('screenBox'));
    if (n === 3) loadScreens();
    renderWizard();
  }
  function renderWizard() {
    if (step !== 3) return;
    const found = !!(share && share.sq);
    $('wShare').hidden = !!share;
    $('wMini').hidden = !found;
    if (found) $('wMini').getContext('2d').drawImage(mini, 0, 0, 160, 160);
    $('wScreen').textContent = !share ? `Not checked yet.${use === 'league' ? '' : ' You can also do this later under your room, with League mode on.'}`
      : !found ? share.hint || 'Looking for your minimap…'
      : fresh(me) ? 'Found your minimap and your champion. Tracking works.'
      : 'Found your minimap. Now it looks for your champion: hold Space for a moment while you walk.';
  }
  function closeSetup() {
    store.set('lpc-setup', '1');
    $('micHome').append($('micBox'));
    $('screenHome').append($('screenBox'));
    if (setup.open) setup.close();
  }
  function openSetup() {
    $('wName').value = myName;
    for (const i of $('wPlays').querySelectorAll('input')) i.checked = playsHad(i.value, false);
    use = store.get('lpc-setup') ? (opts.justLeague ? 'league' : 'rooms') : ''; // run again: the current choice
    $('wWithLeague').checked = store.get('lpc-setup') ? $('optWithLeague').checked : true;
    $('wWithLeague').disabled = $('optWithLeague').disabled;
    showStep(1);
    setup.showModal();
  }
  $('wNext').addEventListener('click', () => {
    if (step === 1) { setName($('wName').value); savePlays(plays()); playsShow(); }
    if (step < 4) showStep(step + 1); else { setupDone(); closeSetup(); }
  });
  // Done, Create a room or Join: how you use Premade takes effect; Just League takes Start with League from its last step
  function setupDone() {
    const w = $('optWithLeague');
    if (use === 'league' && client && !w.disabled && w.checked !== $('wWithLeague').checked) { w.checked = $('wWithLeague').checked; w.dispatchEvent(new Event('change')); }
    if (use) setJust(use === 'league', use === 'league' ? 'profile' : null);
  }
  $('wUse').addEventListener('click', (e) => { const b = e.target.closest('[data-use]'); if (b) { use = b.dataset.use; showStep(1); } });
  $('wLooks').addEventListener('click', (e) => { const b = e.target.closest('[data-preset]'); if (b) { $('ovPresets').querySelector(`[data-preset="${b.dataset.preset}"]`).click(); lookShow(); } });
  $('wPlays').addEventListener('change', () => showStep(1));
  $('wCreate').addEventListener('click', () => { setupDone(); closeSetup(); joinRoom(newCode(), false, '', true); });
  $('wJoin').addEventListener('submit', (e) => { e.preventDefault(); if (!cleanRoom($('wCode').value)) return $('wCode').focus(); setupDone(); closeSetup(); joinRoom($('wCode').value); });
  $('wBack').addEventListener('click', () => showStep(step - 1));
  $('wSkip').addEventListener('click', closeSetup);
  $('wShare').addEventListener('click', () => { if (!share) startShare(); });
  setup.addEventListener('close', closeSetup);
  $('setupAgain').addEventListener('click', openSetup);

  // ---- Just League (What's new 184, Settings, App): the sidebar holds League's list only, with Recording and Settings at its foot; Rooms still open from an invite, outside the list. What you play: Aion 2 and RE4 co-op only if ticked
  function justMove() {
    const [rec, set] = ['record', 'settings'].map((v) => document.querySelector(`.rail [data-view="${v}"]`)); // Recording too (What's new 197): screen recording and Clip anywhere live there
    if (opts.justLeague) $('leagueFoot').append(rec, set); else { $('premadeList').insertBefore(rec, $('premadeList').querySelector('[data-view="aion"]')); $('premadeList').append(set); }
    $('optJustLeague').checked = !!opts.justLeague;
  }
  function setJust(on, page) {
    opts.justLeague = on; saveOpts(); lpcRoot(); justMove();
    railLol = null; // the list changes without a slide
    view(page || main.querySelector(':scope > .view:not([hidden])').dataset.view);
  }
  justMove();
  $('optJustLeague').addEventListener('change', (e) => setJust(e.target.checked));
  const playsShow = () => { for (const i of $('optPlays').querySelectorAll('input')) i.checked = playsHad(i.value, true); };
  playsShow();
  $('optPlays').addEventListener('change', () => savePlays([...$('optPlays').querySelectorAll('input:checked')].map((i) => i.value)));

  // ---- the rest of Settings
  function setName(v) {
    myName = v.trim().slice(0, 24) || myName || 'Player';
    store.set('lpc-name', myName);
    $('name').value = myName;
    if (peer) send({ t: 'hi', name: myName });
    checkIn();
  }
  $('name').addEventListener('change', (e) => setName(e.target.value));
  const optDone = { motionGame: () => motionTick(), themeAuto: () => relook(), denoise: () => (raw ? getMic().catch(() => say('Could not reopen your microphone.')) : wireMic()), studio, hurt: applyHurt, echo: volumes, discord: pushDiscord, remote: remoteCheck, clips: () => { clipsCheck(); renderClips(); renderVoice(); }, clipsAll: () => { clipsCheck(); renderClips(); renderVoice(); }, gameVideo: () => { clipsCheck(); renderVids(); }, clipVoice: () => { voiceErr = ''; renderVoice(); renderClips(); voiceCheck(); }, clipMulti: renderClips, clipBig: renderClips, autoAccept: pushRemote, scout: renderGame, runes: renderGame, gamePlan: renderGame, squadCoach: renderSquadPage, itemSet: renderGame, shareLol: () => { if (peer) send(meMsg()); },
    surround: volumes, record: () => client && client.record && client.record(opts.record), hello: () => checkIn(), roomSound: () => { lendTick(); $('roomSoundState').textContent = opts.roomSound ? (share && share.sound ? 'Screen audio is on and ready to share with the room.' : 'Screen audio is on by default. The next screen share will include sound when selected in the picker.') : 'Screen audio sharing is off. Turn it on here to share sound.'; },
    foeTimers: () => { voiceErr = ''; voiceCheck(); if (ear) vosk.then(listen); pushOverlay(); pushRemote(); ovDraw(); }, askVoice: () => { voiceErr = ''; voiceCheck(); if (ear) vosk.then(listen); }, shareFilter: () => { if (!share) return; const auto = share.auto; startShare(share.mode, share.src).then(() => { if (share) share.auto = auto; }); }, lendScreen: () => { if (peer) send(meMsg()); lendTick(); }, roomScreen: () => { if (peer) send(meMsg()); lendTick(); seeTick(); render(); }, autoShare: () => { if (!opts.autoShare && share && share.auto) stopShare(); } }; // what else to redo; pushOverlay for the rest
  for (const [id, k] of [['optOverlay', 'overlay'], ['optOverlayChat', 'overlayChat'], ['optAutoRoom', 'autoRoom'], ['optNotify', 'notify'],
    ['optChimes', 'chimes'], ['optBeeps', 'beeps'], ['optEcho', 'echo'], ['optDenoise', 'denoise'], ['optStudio', 'studio'], ['optHurt', 'hurt'], ['optDiscord', 'discord'],
    ['optGameView', 'gameView'], ['optFront', 'front'], ['optAutoAccept', 'autoAccept'], ['optScout', 'scout'], ['optRunes', 'runes'], ['optOverlayGame', 'overlayGame'], ['optRemote', 'remote'], ['optClips', 'clips'], ['optClipMulti', 'clipMulti'], ['optClipVoice', 'clipVoice'], ['optClipSolo', 'clipSolo'], ['optClipFirst', 'clipFirst'], ['optClipTake', 'clipTake'], ['optClipWin', 'clipWin'],
    ['optOverlayMe', 'overlayMe'], ['optOverlayCs', 'overlayCs'], ['optOverlayToasts', 'overlayToasts'], ['optOverlayBoard', 'overlayBoard'], ['optClipBig', 'clipBig'], ['optSurround', 'surround'], ['optMutedWarn', 'mutedWarn'], ['optEchoCheck', 'echoCheck'],
    ['optTurnAlarm', 'turnAlarm'], ['optAutoLock', 'autoLock'], ['optGamePlan', 'gamePlan'], ['optSquadCoach', 'squadCoach'], ['optSpawnSounds', 'spawnSounds'], ['optRecord', 'record'], ['optHello', 'hello'], ['optShareLol', 'shareLol'], ['optItemSet', 'itemSet'], ['optThemeAuto', 'themeAuto'], ['optMotionGame', 'motionGame'],
    ['optOverlayLane', 'overlayLane'], ['optLaneBox', 'laneBox'], ['optOverlayAfter', 'overlayAfter'], ['optOverlayTft', 'overlayTft'], ['optTftAugs', 'tftAugs'], ['optMayhemAugs', 'mayhemAugs'], ['optGankCall', 'gankCall'], ['optMissCall', 'missCall'], ['optInvadeCall', 'invadeCall'], ['optMissList', 'missList'], ['optGankClock', 'gankClock'], ['optSpeakCalls', 'speakCalls'],
    ['optFoeTimers', 'foeTimers'], ['optFlashAuto', 'flashAuto'], ['optChatPings', 'chatPings'], ['optSpikeCall', 'spikeCall'], ['optCoach', 'coach'], ['optCoachNew', 'coachNew'], ['optJgClock', 'jgClock'], ['optLaneCall', 'laneCall'], ['optObjCall', 'objCall'], ['optGrubCall', 'grubCall'], ['optCallSounds', 'callSounds'], ['optTeamCall', 'teamCall'], ['optFightCheck', 'fightCheck'], ['optAskVoice', 'askVoice'],
    ['optDeadTips', 'deadTips'], ['optOverlayBuy', 'overlayBuy'], ['optOverlayWin', 'overlayWin'], ['optWatchMates', 'watchMates'], ['optLendScreen', 'lendScreen'], ['optAutoShare', 'autoShare'], ['optRoomScreen', 'roomScreen'], ['optRoomSound', 'roomSound'], ['optShareFilter', 'shareFilter'], ['optLetPoint', 'letPoint'], ['optHistory', 'history'],
    ['optHookGames', 'hookGames'], ['optHookClips', 'hookClips'], ['optLolStatus', 'lolStatus'], ['optGameVideo', 'gameVideo'], ['optRecMic', 'recMic'], ['optClipsAll', 'clipsAll'], ['optAionRec', 'aionRec'], ['optAionBoss', 'aionBoss'], ['optGameHigh', 'gameHigh']]) {
    $(id).checked = opts[k];
    $(id).addEventListener('change', (e) => { opts[k] = e.target.checked; saveOpts(); (optDone[k] || (() => { pushOverlay(); ovDraw(); }))(); });
  }
  $('discordRow').hidden = !DISCORD_APP || !(client && client.discord);
  $('attenRow').hidden = !client;
  for (const [id, ok] of [['optAtten', client && client.attenuate], ['optFront', client && client.front], ['optCombo', client && client.combo], ['optGameVideo', client && client.gameVideo], ['optFlashAuto', client && client.flashMarks && boardOk()], ['optChatPings', client && client.flashMarks && boardOk()], ...['optOverlayBoard', 'optOverlayAfter', 'optMapNudge', 'optJgCall', 'optGankCall', 'optMissCall', 'optInvadeCall', 'optMissList', 'optGankClock', 'optLaneBox', 'optSpeakCalls', 'optCallVoice', 'optSpikeCall', 'optCoach', 'optCoachNew', 'optJgClock', 'optLaneCall', 'optObjCall', 'optGrubCall', 'optCallSounds', 'optCallVol', 'optTeamCall', 'optFightCheck', 'optDeadTips', 'optWatchMates', 'optTftAugs', 'optMayhemAugs'].map((x) => [x, boardOk()])]) {
    if (!ok) { $(id).disabled = true; $(id).parentElement.append(Object.assign(document.createElement('span'), { className: 'hint', textContent: ' (comes with the next app update)' })); }
  }
  $('optOverlayAny').value = ['full', 'always', 'off'].includes(opts.overlayAny) ? opts.overlayAny : 'full';
  $('optOverlayAny').addEventListener('change', (e) => { opts.overlayAny = e.target.value; saveOpts(); pushOverlay(); });
  $('optMayhemRating').value = opts.mayhemRating === 'tier' ? 'tier' : 'rate';
  $('optMayhemRating').addEventListener('change', (e) => { opts.mayhemRating = e.target.value === 'tier' ? 'tier' : 'rate'; saveOpts(); pushOverlay(); ovDraw(); });
  if (!boardOk()) { $('optMayhemRating').disabled = true; $('optMayhemRating').parentElement.append(Object.assign(document.createElement('span'), { className: 'hint', textContent: ' (comes with the next app update)' })); }
  // App updates (Windows client): the installed app updates itself and says when one is ready; the old portable .exe
  // can't, so it gets a link to the installer
  if (client) {
    $('appVersion').textContent = client.version || '1.2 or older';
    $('getNew').hidden = !!client.update;
    client.on('update', (u) => {
      if (u && u.error) { if (appUpdate === 'getting') { appUpdate = ''; notify(`The update didn't download: ${u.error}. Try again in a bit, or get the installer from the site.`, true); render(); } return; }
      appUpdate = 'ready'; render(); notify('An app update is ready. Restart the app to use it, or it installs when you quit.', true);
    });
    // Update: installs a downloaded update; 1.34.3 and later fetch it right away, older apps fetch it when they start
    const update = () => {
      if (appUpdate === 'ready' || !newer('1.34.3', client.version)) { client.update(); if (appUpdate !== 'ready') { appUpdate = 'getting'; render(); } }
      else notify(`Close Premade and open it again: it fetches ${latest} as it starts, and this button then says Update ready.`, true);
    };
    $('restartBtn').addEventListener('click', update);
    $('updLater').addEventListener('click', () => $('updDlg').close());
    $('updateBtn').addEventListener('click', update);
  }
  // Test version first: the site's test/ folder gets page changes before everyone else. The page's address is the
  // switch, and the app (1.13 and later) opens the same copy next time.
  // Start with League (app 1.18): Windows keeps the setting, so the app is asked, not opts
  if (client && client.withLeague) {
    client.withLeague().then((on) => { $('optWithLeague').checked = !!on; });
    $('optWithLeague').addEventListener('change', async (e) => { e.target.checked = !!(await client.withLeague(e.target.checked)); });
  } else if (client) {
    $('optWithLeague').disabled = true;
    $('optWithLeague').parentElement.append(Object.assign(document.createElement('span'), { className: 'hint', textContent: ' (comes with the next app update)' }));
  }
  $('optTest').checked = TEST;
  $('optTest').addEventListener('change', (e) => location.assign((e.target.checked ? ROOT + 'test/' : ROOT) + location.hash));
  $('optFlash').value = opts.flash;
  $('optFlash').addEventListener('change', (e) => { opts.flash = e.target.value; saveOpts(); });
  $('optRuneSrc').value = opts.runeSrc;
  $('optRuneSrc').addEventListener('change', (e) => { opts.runeSrc = e.target.value; saveOpts(); });
  $('optElo').value = opts.elo;
  $('optElo').addEventListener('change', (e) => { opts.elo = e.target.value; saveOpts(); renderGame(); });
  // How everyone's rank looks (What's new 166): cards (the usual), rows or your lane first, on the loading screen and Alt+V
  $('optPos').value = opts.overlayPos;
  $('optPos').addEventListener('change', (e) => { opts.overlayPos = e.target.value; saveOpts(); pushOverlay(); ovDraw(); });
  // A new voice connection setting: a new call with everyone whose calls you start; the others start one when your
  // 'me' message tells them (vq)
  function voiceChanged() {
    send(meMsg());
    for (const [id, p] of peers) { if (p.call && slot < p.slot) callPeer(id); useBitrate(p); }
  }
  // a new quality starts the recording and your screen share again, together, so the one capture is made anew
  async function recAgain() {
    clipQText();
    const auto = share && share.auto, again = share && { mode: share.mode, src: share.src };
    if (recorder) stopRec();
    stopShare();
    if (again) await startShare(again.mode, again.src);
    if (share) share.auto = auto;
    clipsCheck();
  }
  const clipQText = () => { $('clipQNote').textContent = `About ${(vRate(opts.clipQ, opts.clipFps) * 1800 / 8e9).toFixed(1)} GB for 30 minutes of match video.`; };
  clipQText();
  const recQText = () => { $('recQNote').textContent = `Never bigger than what you record. About ${(vRate(opts.recQ, opts.recFps) * 3600 / 8e9).toFixed(0)} GB an hour, recorded by your graphics card when it can.`; };
  recQText();
  for (const [id, k, num, done] of [['optVoice', 'voice', false, voiceChanged], ['optAtten', 'attenuate', true, attenuateCheck], ['optFade', 'fade', false, volumes], ['optClipLen', 'clipLen', true, renderClips], ['optClipCap', 'clipCap', true, cleanClips], ['optGameDays', 'gameDays', true, renderVids],
    ['optClipQ', 'clipQ', false, recAgain], ['optClipFps', 'clipFps', true, recAgain], ['optShareQ', 'shareQ', false, recAgain], ['optShareFps', 'shareFps', true, recAgain], ['optRecQ', 'recQ', false, recQText], ['optRecFps', 'recFps', true, recQText]]) {
    $(id).value = String(opts[k]);
    $(id).addEventListener('change', (e) => { opts[k] = num ? +e.target.value : e.target.value; saveOpts(); done(); });
  }
  // pill buttons for a short choice (Open Design): the select stays, out of sight, and the pills set it
  for (const sel of document.querySelectorAll('select.pillsel')) {
    const box = document.createElement('div');
    box.className = 'pills';
    box.setAttribute('role', 'group');
    if (sel.classList.contains('cards')) box.classList.add('cards');
    const sync = () => { for (const b of box.children) { b.setAttribute('aria-pressed', String(b.value === sel.value)); b.disabled = sel.disabled; } };
    for (const o of sel.options) {
      const b = Object.assign(document.createElement('button'), { type: 'button', value: o.value, textContent: o.textContent });
      if (o.title) b.append(Object.assign(document.createElement('small'), { textContent: o.title }));
      b.addEventListener('click', () => { if (sel.value !== o.value) { sel.value = o.value; sel.dispatchEvent(new Event('change')); } sync(); });
      box.append(b);
    }
    sel.addEventListener('change', sync);
    sel.addEventListener('pillsync', sync);
    sel.after(box);
    sync();
  }
  $('recordingsBtn').addEventListener('click', () => client && client.recordingsFolder && client.recordingsFolder());
  // Look: the theme, Custom's background and text, your own main colour and Light with your computer's light mode
  // (lpcLook, at the top, puts them on the page and on the Custom card), then everything drawn in its colours again
  const themeRadios = [...document.querySelectorAll('input[name="theme"]')];
  (themeRadios.find((r) => r.value === store.get('lpc-theme')) || themeRadios[0]).checked = true; // the old 'dark' is red and black now
  const lookUi = () => {
    lpcLook($('customSw'), 'custom');
    $('customRow').hidden = store.get('lpc-theme') !== 'custom';
    $('optCustomBg').value = opts.customBg || look.bg;
    $('optCustomFg').value = opts.customFg || look.fg;
    $('optMain').value = opts.main || look.accent;
    $('mainReset').hidden = !opts.main;
  };
  function relook() {
    lpcLook();
    look = lookNow();
    lookUi();
    render();
    pushOverlay();
  }
  lookUi();
  for (const r of themeRadios) r.addEventListener('change', () => { store.set('lpc-theme', r.value); relook(); });
  for (const [id, k] of [['optCustomBg', 'customBg'], ['optCustomFg', 'customFg'], ['optMain', 'main']]) $(id).addEventListener('input', (e) => {
    opts[k] = e.target.value;
    if (k === 'main') opts.champLook = $('optChampLook').checked = false; // your own colour over your champion's
    saveOpts();
    relook();
  });
  $('mainReset').addEventListener('click', () => { opts.main = ''; saveOpts(); relook(); });
  // Champion colours: the champion you're playing gives the main colour, the most colourful hue in its splash art
  // (Data Dragon; its square picture if the splash won't load), kept in opts.champMain until your next champion
  async function champLook() {
    const id = mine.champ;
    if (!opts.champLook || !id || (opts.champMain && opts.champMain.c === id)) return;
    const hex = await champColour(id);
    if (!hex || !opts.champLook || mine.champ !== id) return;
    opts.champMain = { c: id, hex };
    saveOpts();
    relook();
  }
  async function champColour(id) { // '#rrggbb': the average of the hue (24 of them) with the most colour, brighter and purer pixels counting more
    const img = (await loadImg(`${DD}/cdn/img/champion/splash/${id}_0.jpg`)) || (await loadImg(champPic(id))), c = document.createElement('canvas').getContext('2d');
    if (!img) return '';
    c.canvas.width = c.canvas.height = 64;
    c.drawImage(img, 0, 0, 64, 64);
    let px;
    try { px = c.getImageData(0, 0, 64, 64).data; } catch { return ''; }
    const bins = Array.from({ length: 24 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i], g = px[i + 1], b = px[i + 2], max = Math.max(r, g, b), ch = max - Math.min(r, g, b);
      if (max < 60 || ch < 40) continue; // too dark or too grey
      const h = max === r ? ((g - b) / ch + 6) % 6 : max === g ? (b - r) / ch + 2 : (r - g) / ch + 4, bin = bins[Math.floor(h * 4) % 24], w = ch * ch;
      bin[0] += r * w; bin[1] += g * w; bin[2] += b * w; bin[3] += w;
    }
    const top = bins.reduce((a, b) => (b[3] > a[3] ? b : a));
    return top[3] ? '#' + top.slice(0, 3).map((v) => Math.round(v / top[3]).toString(16).padStart(2, '0')).join('') : '';
  }
  // Animations (Settings > Look): Follow Windows (its Show animations), On or Reduced; and none at all while League is in
  // a game or Premade is watching Aion 2's window, if ticked. Checked every 2 s, so motion comes back when the game closes.
  const osCalm = matchMedia('(prefers-reduced-motion: reduce)');
  function motionTick() {
    const m = opts.motionGame && (league || dps) ? 'off' : opts.motion === 'on' || opts.motion === 'reduced' ? opts.motion : osCalm.matches ? 'reduced' : 'on';
    if (document.documentElement.dataset.motion !== m) document.documentElement.dataset.motion = m;
  }
  $('optMotion').value = ['on', 'reduced'].includes(opts.motion) ? opts.motion : 'auto';
  $('optMotion').addEventListener('change', (e) => { opts.motion = e.target.value; saveOpts(); motionTick(); });
  osCalm.addEventListener('change', motionTick);
  setInterval(motionTick, 2000);
  motionTick();
  $('optChampLook').checked = !!opts.champLook;
  $('optChampLook').addEventListener('change', (e) => { opts.champLook = e.target.checked; saveOpts(); relook(); champLook(); });
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (opts.themeAuto) relook(); });
  if (!client && window.Notification) {
    $('notifyAllow').hidden = Notification.permission !== 'default';
    $('notifyAllow').addEventListener('click', async () => { await Notification.requestPermission(); $('notifyAllow').hidden = Notification.permission !== 'default'; });
  }
  // Chrome and Edge offer to install the site as an app (own window and taskbar icon); this button asks for it
  let installAsk = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installAsk = e; $('installBtn').hidden = false; });
  $('installBtn').addEventListener('click', () => { if (installAsk) installAsk.prompt(); installAsk = null; $('installBtn').hidden = true; });

  // ---- backup: everything this app keeps on this computer (settings, your games, LP and reports, clip favorites) in
  // one file, to load on another PC. The phone remote's code stays behind, so an old backup can't let a phone back in,
  // and so does this device's own id (who has Premade), so the other PC keeps its own.
  function download(name, data, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const today = () => new Date().toISOString().slice(0, 10);
  const kept = (k) => /^lpc-[\w-]+$/.test(k) && k !== 'lpc-remote' && k !== 'lpc-device';
  $('backupBtn').addEventListener('click', () => {
    const data = {};
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (kept(k)) data[k] = localStorage.getItem(k); } } catch {}
    download(`Premade backup ${today()}.json`, JSON.stringify({ app: 'league-proxchat', at: Date.now(), data }), 'application/json');
  });
  $('restoreFile').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    let b = null;
    try { b = JSON.parse(await f.text()); } catch {}
    if (!b || b.app !== 'league-proxchat' || !b.data || typeof b.data !== 'object') return say('That file isn’t a Premade backup.');
    if (!confirm(`Load the backup from ${new Date(+b.at || 0).toLocaleString()}? It replaces the settings, games and LP history in this app.`)) return;
    for (const [k, v] of Object.entries(b.data)) if (kept(k) && typeof v === 'string') store.set(k, v);
    location.reload();
  });
  // ---- export: the games on Profile's Recent games (filtered, the ones that match) as a spreadsheet file
  const csvCell = (v) => (/[",\r\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  $('exportBtn').addEventListener('click', () => {
    const p = shownPro(), rows = [['Date', 'Champion', 'Queue', 'Result', 'Kills', 'Deaths', 'Assists', 'CS', 'Minutes', 'Game ID'],
      ...(p ? matchList(proAll(p).filter((x) => !x.tft && qOk(x, proQ)), !proOther) : []).map((x) => [new Date(x.at).toLocaleString('sv').slice(0, 16), champName(x.champ), QUEUES[x.queue] || cap(x.mode), x.win ? 'Win' : 'Loss', x.k, x.d, x.a, x.cs, Math.round(x.len / 60), x.id])];
    download(`Match history ${today()}.csv`, '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'), 'text/csv'); // the BOM tells Excel it's UTF-8
  });
  // ---- performance meter (desktop app 1.7+): how much of the PC the app uses, and whether what costs the most is on
  setInterval(async () => {
    if (!client || !client.metrics || document.hidden || main.querySelector('.view[data-view="settings"]').hidden) return;
    const m = await client.metrics().catch(() => null);
    if (m) $('perf').textContent = `Right now the app uses ${m.cpu.toFixed(1)}% of your CPU and ${m.mb} MB of memory. Recording for clips: ${recorder && recorder.mr ? 'on' : opts.clips ? 'only during a game' : 'off'}. Smart noise removal: ${opts.denoise ? 'on' : 'off'}.`;
  }, 2000);
