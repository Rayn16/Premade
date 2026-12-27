  // ---- Profile, the first page: you in League, like a stats site's profile. Your icon and level, Riot ID, server and
  // status (League's client says where you are: a lobby, champ select, in game as who and for how long); Solo/Duo and
  // Flex with today's LP; your last 20 games (and older ones with Show more games), your best champions in them and your mastery. League's client gives it
  // while it's open, and it's kept on this computer (lpc-profile) for when it isn't. Riot's API through our server
  // (server/worker.js /riot/api, which holds the key) gives anyone's by Riot ID, with whether they're in a game right
  // now, and keeps yours up to date while League is closed. In a browser, the first Riot ID you give is you.
  const profView = main.querySelector('.view[data-view="profile"]');
  let proMine = load('lpc-profile', null); // yours: { n: 'Name#TAG', u: puuid, lvl, icon, plat, rk: queueMap, games, m: top mastery, at, src, live }
  if (!proMine || typeof proMine !== 'object' || typeof proMine.n !== 'string' || !Array.isArray(proMine.games)) proMine = null;
  let proOther = null; // a player you looked up, while their profile is open
  let proMore = null, proShow = 20, proQ = 'all'; // the shown player's older games (Show more games), how many games are listed, and which queue's
  // the queue tabs: their name, the queues in them, and Riot's filter for their match list (Mayhem's games come in with the rest)
  const PROQ = { all: [''], solo: ['Solo/Duo', [420], '&queue=420'], flex: ['Flex', [440], '&queue=440'], normal: ['Normal', [400, 430, 480, 490], '&type=normal'], aram: ['ARAM', ARAMS, '&queue=450'] };
  const qOk = (x, q) => !x.tft && (!PROQ[q][1] || PROQ[q][1].includes(x.queue));
  let ddTft = null, ddTftAt = -Infinity, ddTftSet = 0; // TFT's units, traits, items and augments from Data Dragon: id -> { name, img }; the newest set in its champions
  // Profile's background (What's new 177): a skin's splash behind you. Yours is the one picked in Background, else the
  // one you set in League (app 1.50: summoner-profile's backgroundSkinId), else your most played champion's. lpc-probg:
  // { tint: the page takes the skin's colors, picks: puuid -> skin id }, so each account keeps its own. A friend who
  // uses Premade shows the one their Premade shows (their hello's skin, from our server's /skins); anyone else their top
  // mastery champion. Skin ids are the champion's number x 1000 + the skin's; names come from Data Dragon's champion
  // file, which has no chromas (they have no splash of their own), so a chroma shows the skin it belongs to.
  let proBgSet = load('lpc-probg', null), proBgMine = null, proBgChamp = '', tintSrc = '';
  if (!proBgSet || typeof proBgSet !== 'object' || !proBgSet.picks || typeof proBgSet.picks !== 'object' || Array.isArray(proBgSet.picks)) proBgSet = { tint: true, picks: {} };
  const saveBg = () => store.set('lpc-probg', JSON.stringify(proBgSet));
  const skinList = new Map(); // a champion's Data Dragon id -> [{ num, name }], null while it loads
  function skinsOf(c) {
    if (!c || !ddVersion) return null;
    if (!skinList.has(c.id)) {
      skinList.set(c.id, null);
      fetch(`${DD}/cdn/${ddVersion}/data/en_US/champion/${c.id}.json`).then((r) => r.json()).then((j) => j.data[c.id].skins.map((x) => ({ num: x.num | 0, name: x.num ? String(x.name) : c.name })))
        .catch(() => [{ num: 0, name: c.name }]).then((l) => { skinList.set(c.id, l); if (!profView.hidden) renderProfile(); renderBoardBg(); });
    }
    return skinList.get(c.id);
  }
  function skinArt(id) { // -> { id, c, num, name, src }
    const c = champOf(Math.floor(id / 1000));
    if (!c) return null;
    const want = id % 1000, s = (skinsOf(c) || []).filter((x) => x.num <= want).pop() || { num: want, name: '' };
    return { id: +c.key * 1000 + s.num, c, num: s.num, name: s.name || c.name, src: `${DD}/cdn/img/champion/splash/${c.id}_${s.num}.jpg` };
  }
  const friendSkin = new Map(); // a player's Riot ID in lower case -> { at, id } from /skins (0: none), asked again after 10 minutes
  function friendBg(p) {
    const k = p.n.toLowerCase(), f = friendSkin.get(k);
    if (!f || Date.now() - f.at > 600000) {
      friendSkin.set(k, { at: Date.now(), id: f ? f.id : 0 });
      fetch(`${serverUrl}/skins?riot=${encodeURIComponent(p.n)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { // an older server has no /skins: their top mastery, as for anyone
        const id = j && Number.isInteger(j[k]) ? j[k] : 0;
        friendSkin.set(k, { at: Date.now(), id });
        if (id !== (f ? f.id : 0) && !profView.hidden) renderProfile();
      });
    }
    return f ? f.id : 0;
  }
  function bgOf(p, mine, most) { // the skin behind p
    const top = p.m && p.m[0] ? p.m[0].championId * 1000 : 0;
    return (mine ? proBgSet.picks[p.u] || p.bg : friendBg(p) || top) || (most ? most * 1000 : top);
  }
  // the page's colors from the skin: its splash drawn small on one canvas, the hue with the most strong color in it
  // (grey, very dark and very bright pixels left out), worked out once a splash. Data Dragon lets pages read its pictures.
  const tintCv = Object.assign(document.createElement('canvas'), { width: 64, height: 38 }), hues = new Map(); // splash -> hue, null when it can't be read
  function hueOf(src) {
    if (hues.has(src)) return;
    hues.set(src, undefined);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      let h = null;
      try {
        const x = tintCv.getContext('2d', { willReadFrequently: true }), bins = new Array(24).fill(0);
        x.drawImage(img, 0, 0, 64, 38);
        const d = x.getImageData(0, 0, 64, 38).data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), c = mx - Math.min(r, g, b), sat = mx ? c / mx : 0;
          if (sat < 0.25 || mx < 0.15 || mx > 0.95) continue;
          const six = mx === r ? ((g - b) / c + 6) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4;
          bins[Math.floor(six * 4) % 24] += sat * mx;
        }
        const best = bins.indexOf(Math.max(...bins));
        if (bins[best] > 0) h = best * 15 + 7.5;
      } catch {} // a picture the page may not read: Premade's colors
      hues.set(src, h);
      proTint();
    };
    img.onerror = () => { hues.set(src, null); proTint(); };
    img.src = src;
  }
  const TINT = ['--bg', '--panel', '--raised', '--line', '--muted', '--fg'];
  // proBgSet.reach (What's new 191): 'top' the hero only (as 177), 'page' the whole Profile page, 'app' every page and
  // the menu, with the colors on the same reach. Away from Profile, Every page shows your own skin (proBgSet.mine, kept
  // so it's there when Premade opens on Rooms).
  function proTint() { // the text stays light, green, red and the red button as they are
    const reach = proBgSet.reach || 'top', onPro = !profView.hidden && tintSrc, src = onPro ? tintSrc : reach === 'app' ? proBgSet.mine || '' : '';
    if (src) hueOf(src);
    const h = proBgSet.tint !== false && src ? hues.get(src) : null, el = reach === 'app' ? document.documentElement : profView;
    const v = Number.isFinite(h) ? [`hsl(${h} 44% 5%)`, `hsl(${h} 37% 8%)`, `hsl(${h} 32% 11.5%)`, `hsl(${h} 25% 20%)`, `hsl(${h} 17.5% 72%)`, '#f4eeee'] : null;
    for (const e of [profView, document.documentElement]) { TINT.forEach((k, i) => (v && e === el ? e.style.setProperty(k, v[i]) : e.style.removeProperty(k))); e.style.colorScheme = v && e === el ? 'dark' : ''; }
    document.documentElement.classList.toggle('skin-page', reach === 'page' && !!src);
    document.documentElement.classList.toggle('skin-app', reach === 'app' && !!src);
    if (src) document.documentElement.style.setProperty('--skin', `url("${src}")`); else document.documentElement.style.removeProperty('--skin');
  }
  function proBgOpen(on) {
    const box = $('proBgBox'), was = !box.hidden;
    box.hidden = !on;
    $('proBgBtn').setAttribute('aria-expanded', String(on));
    if (on && !was) { proBgChamp = ''; $('proBgFind').value = ''; renderProfile(); (box.querySelector('.prolg:not([hidden]), #proBgFind')).focus(); }
    if (!on && was && (box.contains(document.activeElement) || document.activeElement === document.body)) $('proBgBtn').focus();
  }
  function renderBgBox(p, sk) { // the Background picker: League's own, your top champions (or the ones you search for) and the shown one's skins
    if ($('proBgBox').hidden) return;
    const lg = p.bg ? skinArt(p.bg) : null, picked = !!proBgSet.picks[p.u], q = $('proBgFind').value.trim().toLowerCase();
    $('proBgLeague').hidden = !lg;
    if (lg) {
      $('proBgLeague').setAttribute('aria-pressed', String(!picked));
      if ($('proBgLeague').firstChild.getAttribute('src') !== lg.src) $('proBgLeague').firstChild.src = lg.src;
      $('proBgLeague').querySelector('small').textContent = `${lg.name}, the background you set in League`;
    }
    skinPicker($('proBgChamps'), $('proBgSkins'), q, champOf(proBgChamp) || (sk && sk.c), (p.m || []).map((m) => champOf(m.championId)), sk && sk.id);
    $('proBgTint').setAttribute('aria-checked', String(proBgSet.tint !== false));
    for (const b of $('proBgReach').children) b.setAttribute('aria-pressed', String(b.dataset.reach === (proBgSet.reach || 'top')));
    $('proBgTintNote').textContent = `${proBgSet.reach === 'app' ? 'Every page' : 'Only Profile'}. Off keeps Premade’s usual colors`;
  }
  // the champions to pick from (those with q in their name, else c then tops) and c's skins as their splashes, picked
  // outlined: Profile's Background, and Settings > Overlay's background behind everyone's rank (What's new 226)
  function skinPicker(chipsBox, skinsBox, q, c, tops, picked) {
    const all = Object.values(ddChampByName).filter((x, i, l) => l.indexOf(x) === i);
    const champs = q ? all.filter((x) => x.name.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 6) : [...new Set([c, ...tops].filter(Boolean))].slice(0, 5);
    const skins = c ? skinsOf(c) || [] : [], key = JSON.stringify([champs.map((x) => x.id), c && c.id, picked, skins.length, ddVersion]);
    if (skinsBox.dataset.key === key) return;
    skinsBox.dataset.key = key;
    chipsBox.replaceChildren(...champs.map((x) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'prochip' });
      b.dataset.c = x.id;
      b.setAttribute('aria-pressed', String(!!c && x.id === c.id));
      b.append(Object.assign(new Image(), { src: champPic(x.id), alt: '' }), x.name);
      return b;
    }));
    skinsBox.replaceChildren(...skins.map((x) => {
      const b = Object.assign(document.createElement('button'), { type: 'button' }), id = +c.key * 1000 + x.num;
      b.dataset.skin = id;
      b.setAttribute('aria-pressed', String(picked === id));
      b.append(Object.assign(new Image(), { src: `${DD}/cdn/img/champion/splash/${c.id}_${x.num}.jpg`, alt: '', loading: 'lazy' }), x.name);
      return b;
    }));
  }
  function proBgPick(id) { // a skin, or 0 for Same as League
    const p = shownMine();
    if (!p || !p.u) return;
    if (id) proBgSet.picks[p.u] = id; else delete proBgSet.picks[p.u];
    saveBg();
    renderProfile();
    checkIn(); // friends see it from your next hello
  }
  $('proBgBtn').addEventListener('click', () => proBgOpen($('proBgBox').hidden));
  $('proBgX').addEventListener('click', () => proBgOpen(false));
  $('proBgBox').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); proBgOpen(false); } });
  document.addEventListener('pointerdown', (e) => { if (!$('proBgBox').hidden && !$('proBgBox').contains(e.target) && !$('proBgBtn').contains(e.target)) proBgOpen(false); });
  $('proBgLeague').addEventListener('click', () => proBgPick(0));
  $('proBgFind').addEventListener('input', () => renderProfile());
  $('proBgChamps').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { proBgChamp = b.dataset.c; renderProfile(); } });
  $('proBgSkins').addEventListener('click', (e) => { const b = e.target.closest('[data-skin]'); if (b) proBgPick(+b.dataset.skin); });
  $('proBgReach').addEventListener('click', (e) => { const b = e.target.closest('[data-reach]'); if (b) { proBgSet.reach = b.dataset.reach; saveBg(); proTint(); renderProfile(); } });
  $('proBgTint').addEventListener('click', () => { proBgSet.tint = proBgSet.tint === false; saveBg(); proTint(); renderProfile(); });
  // What's new 226: what's behind everyone's rank (the loading screen, and Alt+X's in a game), from Settings > Overlay >
  // Loading screen: Plain (the theme's), A skin (opts.boardBg: its id, as Profile keeps them) or Your picture
  // (opts.boardBg 'own'), cut to what covers 1920 x 1080 and kept in this site's Cache Storage, where the overlay's page
  // (the same site) reads it, so it never leaves the PC; opts.boardPic: when it was kept. A skin starts on your Profile's.
  let bgKind = opts.boardBg === 'own' ? 'own' : opts.boardBg ? 'skin' : 'plain', bgChamp = '', bgSkin = Number.isInteger(opts.boardBg) ? opts.boardBg : 0; // bgSkin: the last skin, for A skin again
  function boardBgNow() { // for the overlay: a splash's address, 'own:' and when yours was kept, or ''
    if (opts.boardBg === 'own') return opts.boardPic ? `own:${opts.boardPic}` : '';
    const s = Number.isInteger(opts.boardBg) && skinArt(opts.boardBg);
    return s ? s.src : '';
  }
  function boardBgSet(v) { opts.boardBg = v; if (Number.isInteger(v)) bgSkin = v; saveOpts(); renderBoardBg(); pushOverlay(); }
  function renderBoardBg() {
    for (const b of $('boardBgKind').children) b.setAttribute('aria-pressed', String(b.dataset.bg === bgKind));
    $('boardBgSkin').hidden = bgKind !== 'skin';
    $('boardBgOwn').hidden = bgKind !== 'own';
    if (bgKind === 'skin') {
      const art = Number.isInteger(opts.boardBg) ? skinArt(opts.boardBg) : null;
      skinPicker($('boardBgChamps'), $('boardBgSkins'), $('boardBgFind').value.trim().toLowerCase(), champOf(bgChamp) || (art && art.c), topChamps(5).map(champOf), art && art.id);
    }
    if (bgKind === 'own' && !$('boardBgImg').src && self.caches) caches.match('board-bg').then((r) => r && r.blob()).then((pic) => { if (pic && !$('boardBgImg').src) $('boardBgImg').src = URL.createObjectURL(pic); }).catch(() => {});
  }
  $('boardBgKind').addEventListener('click', (e) => {
    const k = (e.target.closest('[data-bg]') || {}).dataset?.bg;
    $('boardBgNote').hidden = true;
    if (k === 'own' && !opts.boardPic) return $('boardBgFile').click(); // none kept yet: it's picked first
    if (!k || k === bgKind) return;
    bgKind = k;
    const mine = bgSkin || (proBgMine && proBgMine.id) || (topChamps(1)[0] || 0) * 1000; // the last one, else your Profile's skin, else your top champion's
    if (k === 'skin' && !mine) renderBoardBg(); // nothing to start on: the picker
    else boardBgSet(k === 'own' ? 'own' : k === 'skin' ? mine : '');
  });
  $('boardBgFind').addEventListener('input', () => renderBoardBg());
  $('boardBgChamps').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { bgChamp = b.dataset.c; renderBoardBg(); } });
  $('boardBgSkins').addEventListener('click', (e) => { const b = e.target.closest('[data-skin]'); if (b) boardBgSet(+b.dataset.skin); });
  $('boardBgPick').addEventListener('click', () => $('boardBgFile').click());
  $('boardBgFile').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = ''; // the same file again is a new pick
    if (!f) return;
    try {
      const pic = await createImageBitmap(f), k = Math.min(1, Math.max(1920 / pic.width, 1080 / pic.height), 3840 / Math.max(pic.width, pic.height));
      const cv = Object.assign(document.createElement('canvas'), { width: Math.round(pic.width * k), height: Math.round(pic.height * k) });
      cv.getContext('2d').drawImage(pic, 0, 0, cv.width, cv.height);
      pic.close();
      const jpg = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.85));
      await (await caches.open('premade')).put('board-bg', new Response(jpg));
      if ($('boardBgImg').src) URL.revokeObjectURL($('boardBgImg').src);
      $('boardBgImg').src = URL.createObjectURL(jpg);
      bgKind = 'own';
      opts.boardPic = Date.now();
      boardBgSet('own');
    } catch {
      Object.assign($('boardBgNote'), { hidden: false, textContent: 'Premade can’t open that file. Pick a JPG, PNG or WebP picture.' });
    }
  });
  $('proMenu').addEventListener('click', (e) => { if (e.target.closest('.cmenu button')) $('proMenu').open = false; }); // a pick in the ⋯ menu closes it
  const liveRk = new Map(); // puuid -> { at, rk } for the players in a live game on Profile: undefined while asked, null when it failed
  let proSaved = '', proList = '', riotOn = false, riotAsked = false, riotAt = -Infinity, riotMineAt = -Infinity, riotBusy = false, riotSlot = 0;
  function liveMine() { // yours from League's client, once it has said who you are and given your games
    if (!lcuOn() || !me0 || !me0.gameName || !myHist) return null;
    return { n: `${me0.gameName}#${me0.tagLine || ''}`, u: me0.puuid, lvl: me0.summonerLevel | 0, icon: me0.profileIconId | 0, plat: myPlat || (proMine && proMine.plat) || '',
      rk: rankNow, games: myHist, m: myMastery.slice().sort((a, b) => b.championPoints - a.championPoints).slice(0, 5), at: Date.now(), src: 'league',
      bg: myBg || (proMine && acctOf(proMine.n) === acctOf(`${me0.gameName}#${me0.tagLine || ''}`) && proMine.bg) || 0, ms: myMastery.reduce((t, x) => t + (x.championLevel | 0), 0) }; // bg: League's background; ms: your mastery score
  }
  // More than one League account: each one's profile is kept (lpc-accounts, by Riot ID in lower case, as lpc-past keeps
  // past ranks) with its own LP (each lpc-lp entry's a) and games, and Account on Profile and in Stats' Ranked switches
  // between them. proAcct: the one picked there ('': League's, else the last one)
  const acctOf = (n) => String(n || '').toLowerCase();
  const myAcct = () => (me0 && me0.gameName ? acctOf(`${me0.gameName}#${me0.tagLine || ''}`) : '');
  let accounts = load('lpc-accounts', {}), proAcct = '';
  if (!accounts || typeof accounts !== 'object' || Array.isArray(accounts)) accounts = {};
  if (proMine && !accounts[acctOf(proMine.n)]) accounts[acctOf(proMine.n)] = proMine; // the one profile kept before
  const lpOf = (a) => lpLog.filter((e) => e.a === a);
  function lpAdopt(a) { // LP kept before there were accounts goes to the first account seen
    if (!a || !lpLog.some((e) => !e.a)) return;
    for (const e of lpLog) e.a ||= a;
    store.set('lpc-lp', JSON.stringify(lpLog));
  }
  lpAdopt(proMine && acctOf(proMine.n));
  // Who has Premade: when it opens, has another League account or voice name, and on each day it's used, it tells our
  // server (server/worker.js /hello) this device's own random id (lpc-device), the app version ('web' on the website),
  // your voice name and your accounts' Riot IDs, so whoever runs Premade can see who has it (who.html, with their key).
  // Settings > App can turn it off (opts.hello)
  let myDevice = store.get('lpc-device'), checkedIn = '';
  if (!myDevice) store.set('lpc-device', (myDevice = crypto.randomUUID()));
  // Your Premade code (Friends): Name#P-abcdef, made once from your voice name, for friends without a League account. It
  // goes with the hello as one more Riot ID (the last, so invites still name your League account), so friends,
  // invites, the inbox and who's online work by it as by a Riot ID; a real Riot tag can't have the dash.
  // Six random letters (148 million codes), so two never match and nobody finds one by trying.
  const PM_CODE = /^[^#]{1,16}#P-[a-z]{6}$/i;
  let myCode = store.get('lpc-code');
  if (!PM_CODE.test(myCode || '')) store.set('lpc-code', (myCode = `${(myName || 'Friend').replace(/#/g, '').slice(0, 16).trim() || 'Friend'}#P-${newCode(6)}`));
  const usedDay = () => { const p = useDay().prev; if (!p) return undefined; const u = Object.entries(p.u).sort((a, b) => b[1] - a[1]).slice(0, 60); return { d: p.d, h: p.h, u: Object.fromEntries(u) }; };
  function checkIn() {
    if (!opts.hello) { if (inbox) inboxOpen(); return void (checkedIn = ''); } // turned off in Settings > App: nothing goes, and turned on again it says hello at once
    const body = JSON.stringify({ id: myDevice, v: client ? client.version || 'old' : 'web', name: myName, riot: [...Object.values(accounts).map((a) => a && a.n).filter(Boolean).slice(0, 9), myCode], day: usedDay(), skin: (proBgMine && proBgMine.hello) || undefined }); // skin: the one you picked or set in League, for friends' Profile (/skins)
    const k = body + new Date().toISOString().slice(0, 10); // and again on a new day
    if (k === checkedIn) return;
    checkedIn = k;
    fetch(`${serverUrl}/hello`, { method: 'POST', body }).then(inboxOpen, () => {}); // a plain text body, so no preflight
  }
  // our server's inbox (/inbox): a socket that hears 'inv' the moment someone invites one of the Riot IDs your hello gave,
  // so Friends asks /friends on its next second instead of its next 60 s round. Opened again after each hello, and a
  // minute after it drops; with no inbox the rounds still bring invites.
  let inbox = null;
  function inboxOpen() {
    const old = inbox;
    inbox = null;
    if (old) old.close();
    if (!opts.hello) return;
    const ws = inbox = new WebSocket(`${serverUrl.replace(/^http/, 'ws')}/inbox?id=${myDevice}`), ping = setInterval(() => ws.readyState === 1 && ws.send('ping'), 50000);
    ws.onmessage = (e) => { if (e.data === 'inv') frAt = -Infinity; };
    ws.onclose = () => { clearInterval(ping); if (inbox === ws) { inbox = null; setTimeout(() => { if (!inbox) inboxOpen(); }, 60000); } };
  }
  checkIn();
  setInterval(checkIn, 3600000); // a new day's hello, with the day before's counts, for a copy left open overnight
  const isLive = (p) => { const lm = liveMine(); return !!p && !!lm && acctOf(p.n) === acctOf(lm.n); };
  function shownMine() { // yours: the account picked, else League's, else the last one
    const lm = liveMine(), k = proAcct && accounts[proAcct] ? proAcct : '';
    if (!k || (lm && acctOf(lm.n) === k)) return lm || proMine;
    return proMine && acctOf(proMine.n) === k ? proMine : accounts[k];
  }
  const shownPro = () => proOther || shownMine();
  function saveMine(p) {
    const old = accounts[acctOf(p.n)];
    if (old && !p.bg && old.bg) p = { ...p, bg: old.bg, ms: p.ms || old.ms }; // Riot's refresh doesn't know League's background
    if (old && p.src === 'riot' && Array.isArray(old.games)) { const seen = new Set(); p = { ...p, games: [...p.games, ...old.games].filter((x) => !seen.has(x.id) && seen.add(x.id)).sort((a, b) => b.at - a.at).slice(0, 100) }; } // Riot's newest 10 on top of the games League gave, for Stats with League closed
    proMine = p;
    if (p.src === 'riot') riotMineAt = performance.now(); // just asked
    const { live, ...keep } = p; // whether you're in a game is only true for now
    store.set('lpc-profile', JSON.stringify(keep));
    accounts[acctOf(p.n)] = keep;
    store.set('lpc-accounts', JSON.stringify(accounts));
    checkIn();
  }
  function pickAcct(k) {
    const lm = liveMine();
    proAcct = lm && acctOf(lm.n) === k ? '' : k;
    if (proAcct && accounts[k]) { proMine = accounts[k]; store.set('lpc-profile', JSON.stringify(proMine)); riotMineAt = -Infinity; } // a Refresh asks Riot for this one
    proOther = null;
    renderProfile();
    if (!statsView.hidden) renderStats();
  }
  function acctSelect(sel) { // the Account box: shown with two accounts or more, the shown one picked
    const ks = Object.keys(accounts).sort(), now = acctOf((shownMine() || {}).n);
    sel.hidden = ks.length < 2;
    if (sel.dataset.key !== ks.join()) { sel.dataset.key = ks.join(); sel.replaceChildren(...ks.map((k) => new Option(accounts[k].n, k))); }
    sel.value = now;
  }
  $('proAcct').addEventListener('change', (e) => pickAcct(e.target.value));
  const TIER_C = ['#8c7a73', '#b0714f', '#a9b9c4', '#d9ad55', '#4fb0aa', '#34b37a', '#7088e8', '#b867e6', '#e65c5c', '#f4cf73']; // each tier's crest
  const QS = ['RANKED_SOLO_5x5', 'RANKED_FLEX_SR'], QN = { RANKED_SOLO_5x5: 'Solo/Duo', RANKED_FLEX_SR: 'Flex' };
  const rkName = (q) => `${cap(q.tier)}${TIERS.indexOf(q.tier) < 7 && q.division && q.division !== 'NA' ? ' ' + q.division : ''}`; // Diamond II, Master
  const rkVal = (q) => { const i = q ? TIERS.indexOf(q.tier) : -1; return i < 0 ? -1 : i * 1e5 + (i < 7 ? Math.max(0, LADDER_DIV.indexOf(q.division)) * 1e4 : 0) + (q.leaguePoints | 0); }; // the higher rank is bigger
  const rankFrom = (t, d, lp) => (TIERS.includes(t) ? { tier: t, division: String(d || ''), leaguePoints: lp | 0 } : null);
  const rkArr = (a) => (Array.isArray(a) ? rankFrom(...a) : null); // [tier, division, LP], as our server keeps them
  // the ranked season League is in: Data Dragon's 16.x is 2026 (one ranked season a year since 2025), else this year
  const seasonNow = () => { const a = parseInt(ddVersion, 10); return !ddVersion ? 0 : a >= 15 ? a + 2010 : new Date().getFullYear(); };
  // the ranks our server got from Riot for someone, season by season (server/worker.js /riot/past): { season: { queue:
  // { peak, last: [tier, division, LP], at } } }; asked again after 10 minutes, null until it answers
  const pasts = new Map(); // puuid -> { at, s }
  let pastSent = ''; // you and the day our server was last asked for your rank, so it keeps yours season by season
  // someone's puuid in Riot's API: League's client has its own kind, which Riot and our server's record of ranks don't
  // know, so it's asked for by Riot ID, once (again after a failure, with again). riotUp: a promise of it, null when
  // Riot doesn't know them; riotU: it now, null until Riot answers (then Profile draws again)
  const riotUs = new Map(); // 'name#tag' -> that promise, with .u once Riot has answered and .bad when it failed
  function riotUp(p, again) {
    if (p.src === 'riot') return Promise.resolve(p.u);
    const id = riotOn && PLATS[p.plat] ? riotId(p.n) : null, reg = id && PLATS[p.plat][1], old = riotUs.get(p.n);
    if (!id || (old && !(again && old.bad))) return old || Promise.resolve(null);
    const w = riotGet(reg === 'sea' ? 'asia' : reg, `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(id[0])}/${encodeURIComponent(id[1])}`)
      .then((a) => { w.u = a && typeof a.puuid === 'string' ? a.puuid : null; if (!profView.hidden) renderProfile(); return w.u; }, (err) => { w.bad = true; throw err; });
    riotUs.set(p.n, w);
    return w;
  }
  const riotU = (p) => (p.src === 'riot' ? p.u : (riotUp(p).catch(() => {}), (riotUs.get(p.n) || {}).u || null));
  const riotKnown = (p) => (p.src === 'riot' ? p.u : (riotUs.get(p.n) || {}).u) || ''; // without asking: '' until Riot said
  function pastOf(u) {
    const t = pasts.get(u);
    if (riotOn && u && (!t || performance.now() - t.at > 600000)) {
      const n = { at: performance.now(), s: t ? t.s : null };
      pasts.set(u, n);
      fetch(`${serverUrl}/riot/past?u=${encodeURIComponent(u)}`).then((r) => (r.ok ? r.json() : null)).then((j) => {
        if (j && j.s && typeof j.s === 'object') { n.s = j.s; if (!profView.hidden) renderProfile(); }
      }).catch(() => {});
    }
    return t ? t.s : null;
  }
  // Pro player and Top 10 on a champion (What's new 170): our server's /riot/past also answers pro: [name, team] for a
  // pro player's account and, with c, top: their place by high elo games on that champion. Nothing until Rayan deploys
  // that server, so the tags just don't show. By Riot ID (League's client's puuid isn't Riot's), once a game each.
  const proInfo = new Map(); // 'name#tag champion' -> { pro, top }, null while asking
  function proOf(p) {
    const k = `${p.name} ${p.champ}`;
    if (!proInfo.has(k) && riotOn && /#/.test(p.name || '') && PLATS[myPlat]) {
      proInfo.set(k, null);
      riotUp({ n: p.name, plat: myPlat }).then((u) => (u ? fetch(`${serverUrl}/riot/past?u=${encodeURIComponent(u)}&c=${p.champ | 0}`) : null)).then((r) => (r && r.ok ? r.json() : null))
        .then((j) => { if (j && (Array.isArray(j.pro) || j.top > 0)) { proInfo.set(k, { pro: Array.isArray(j.pro) ? j.pro.slice(0, 2).map(String) : null, top: j.top | 0 }); renderGame(); } }).catch(() => {});
    }
    return proInfo.get(k) || null;
  }
  // what League's client says about someone's seasons, { season: { queue: [end, peak] } }: where last season ended and
  // its peak, and this season's peak. Yours is kept on this computer (lpc-past), for when League is closed; by Riot ID,
  // since your profile from Riot has another puuid than League's client.
  const leaguePast = load('lpc-past', {}); // 'name#tag' in lower case -> { season: { queue: [end, peak] } }
  function leagueRanks(p) {
    const now = seasonNow(), id = String(p.n || '').toLowerCase(), kept = JSON.parse(JSON.stringify(leaguePast[id] || {}));
    for (const q of QS) {
      const x = p.rk && p.rk[q], end = x && rankFrom(x.previousSeasonEndTier, x.previousSeasonEndDivision), peak = x && rankFrom(x.previousSeasonHighestTier, x.previousSeasonHighestDivision), hi = x && rankFrom(x.highestTier, x.highestDivision);
      if (now && (end || peak)) (kept[now - 1] ||= {})[q] = [end, peak];
      if (now && hi) (kept[now] ||= {})[q] = [null, hi];
    }
    if (me0 && p.u && p.u === me0.puuid && JSON.stringify(kept) !== JSON.stringify(leaguePast[id] || {})) { leaguePast[id] = kept; store.set('lpc-past', JSON.stringify(leaguePast)); }
    return kept;
  }
  // past seasons' ranks, newest first: from League's client (where a season ended and its peak), and each season our
  // server saw that's over (the last rank it saw then, and the highest)
  function pastRanks(p) {
    const now = seasonNow(), out = new Map(), rec = pastOf(riotU(p)) || {};
    for (const [s, qs] of Object.entries(rec)) for (const q of QS) { const v = qs && qs[q]; if (+s < now && v) out.set(`${s} ${q}`, { s: +s, q, end: rkArr(v.last), peak: rkArr(v.peak), at: +v.at || 0 }); }
    for (const [s, qs] of Object.entries(leagueRanks(p))) for (const q of QS) { const v = qs && qs[q]; if (+s < now && Array.isArray(v)) out.set(`${s} ${q}`, { s: +s, q, end: v[0], peak: v[1], league: true }); }
    return [...out.values()].filter((x) => x.end || x.peak).sort((a, b) => b.s - a.s || QS.indexOf(a.q) - QS.indexOf(b.q));
  }
  function pastChip(x) { // S2025 Diamond II · peak Diamond I, with the emblem
    const r = x.end || x.peak, up = x.end && x.peak && rkVal(x.peak) > rkVal(x.end), name = `S${x.s}${x.q === 'RANKED_FLEX_SR' ? ' Flex' : ''}`;
    const t = tag('', `${name} ${x.end ? rkName(x.end) : 'peak ' + rkName(x.peak)}${up ? ` · peak ${rkName(x.peak)}` : ''}`);
    t.prepend(emblem(r.tier));
    t.title = `Season ${x.s}, ${QN[x.q]}: ${x.league ? `${x.end ? `ended at ${rkName(x.end)}` : ''}${x.end && x.peak ? ', ' : ''}${x.peak ? `highest ${rkName(x.peak)}` : ''}. From League’s client.`
      : `${x.end ? `${rkName(x.end)} when our server last saw it${x.at ? ` (${new Date(x.at * 1000).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })})` : ''}` : ''}${x.end && x.peak ? ', ' : ''}${x.peak ? `highest it saw ${rkName(x.peak)}` : ''}. From Riot, kept by our server.`}`;
    return t;
  }
  const peakNow = (p, q) => { // this season's highest rank: from League's client (now or when it last said), or the highest our server saw
    const k = (leagueRanks(p)[seasonNow()] || {})[q], v = ((pastOf(riotU(p)) || {})[seasonNow()] || {})[q], a = Array.isArray(k) && k[1], b = v && rkArr(v.peak);
    return rkVal(a) >= rkVal(b) ? a : b;
  };
  // Porofessor-style tags for Profile: the scouting ones (a streak, a one-trick, a possible smurf, seen before) and
  // more from the last 20 games (Summoner's Rift's for play style), top mastery, level and Riot's ranked flags. Green
  // and red ones are good to know, gold ones ('fun') just for fun, shown in that order
  function proTags(p, own) { // own: a scouted player's own last 20 games, not the open Profile's
    const g = (own || proAll(p)).filter((x) => !x.tft).slice(0, 20), n = g.length, rift = g.filter((x) => x.mode === 'CLASSIC' && x.len > 0), avg = (l, f) => l.reduce((t, x) => t + f(x), 0) / l.length;
    const stat = (f, perMin) => { const l = rift.filter((x) => Number.isFinite(x[f])); return l.length >= 5 ? avg(l, (x) => x[f] / (perMin ? x.len / 60 : 1)) : NaN; }; // from 5 games that have it
    const won = (l) => l.filter((x) => x.win).length, top = (l, f) => l.reduce((m, x) => (x[f] > (m ? m[f] : 0) ? x : m), null);
    const out = own ? [] : tagsOf({ games: g, mastery: p.m || [], ranked: p.rk || {}, level: p.lvl }, 0, { puuid: proOther ? p.u : '', me: !proOther });
    for (const m of p.m || []) if (m.championPoints >= 1e6) out.push(['fun', `Millionaire: ${champName(m.championId)}`]);
    const by = {};
    for (const x of g) (by[x.champ] ||= []).push(x);
    const pool = Object.entries(by).sort((a, b) => b[1].length - a[1].length), [c, k = 0] = pool.length ? [pool[0][0], pool[0][1].length] : [];
    if (n >= 10 && k / n >= 0.4 && k / n < 0.7) out.push(['fun', `${champName(+c)} lover: ${k} of ${n} games`]); // 70% is a one-trick
    const rated = pool.filter(([, l]) => l.length >= 4).map(([c, l]) => [+c, won(l), l.length]).sort((a, b) => b[1] / b[2] - a[1] / a[2] || b[2] - a[2]), best = rated[0], worst = rated[rated.length - 1];
    if (best && best[1] / best[2] >= 0.75) out.push(['good', `Best on ${champName(best[0])}: ${best[1]} of ${best[2]} won`]);
    if (worst && worst[1] / worst[2] <= 0.25) out.push(['bad', `Struggles on ${champName(worst[0])}: ${worst[1]} of ${worst[2]} won`]);
    if (rift.length >= 5) {
      const d = avg(rift, (x) => x.d), kills = avg(rift, (x) => x.k), assists = avg(rift, (x) => x.a), lane = rift.filter((x) => x.lane && x.lane !== 'UTILITY'), cs = lane.length >= 5 ? avg(lane, (x) => x.cs / (x.len / 60)) : 0;
      if (d <= 3) out.push(['good', `Hard to kill: ${d.toFixed(1)} deaths a game`]);
      else if (d >= 8) out.push(['bad', `Dies a lot: ${d.toFixed(1)} deaths a game`]);
      if (kills >= 9) out.push(['good', `Kill hungry: ${kills.toFixed(1)} kills a game`]);
      else if (kills <= 2 && assists >= 10) out.push(['fun', `Pacifist: ${kills.toFixed(1)} kills a game`]);
      if (assists >= 12) out.push(['good', `Assist king: ${assists.toFixed(1)} assists a game`]);
      if (cs >= 8) out.push(['good', `Farmer: ${cs.toFixed(1)} CS a minute`]);
      const vis = stat('vision', true), pinks = stat('pinks'), kp = stat('kp'), solo = stat('solo'), dpm = stat('dmg', true), taken = stat('taken', true), cc = stat('cc'), towers = stat('towers');
      if (vis >= 1.8) out.push(['good', `Lights up the map: ${vis.toFixed(1)} vision a minute`]);
      else if (vis <= 0.5) out.push(['bad', `Plays in the dark: ${vis.toFixed(1)} vision a minute`]);
      if (pinks >= 2) out.push(['good', `Buys control wards: ${pinks.toFixed(1)} a game`]);
      else if (pinks < 0.3) out.push(['bad', `Rarely buys control wards: ${pinks.toFixed(1)} a game`]);
      if (kp >= 0.65) out.push(['good', `Team player: ${pct(kp)} kill participation`]);
      else if (kp <= 0.35) out.push(['', `Lone wolf: ${pct(kp)} kill participation`]);
      if (solo >= 1.5) out.push(['good', `Duelist: ${solo.toFixed(1)} solo kills a game`]);
      if (dpm >= 900) out.push(['good', `Big damage: ${Math.round(dpm)} a minute`]);
      if (taken >= 1100) out.push(['', `Frontline: takes ${Math.round(taken).toLocaleString('en-US')} damage a minute`]);
      if (cc >= 40) out.push(['good', `Lockdown: ${Math.round(cc)} s of crowd control a game`]);
      if (towers >= 1.5) out.push(['good', `Tower taker: ${towers.toFixed(1)} towers a game`]);
      const seen = rift.filter((x) => typeof x.fb === 'boolean'), fb = seen.filter((x) => x.fb).length; // games kept before first blood was
      if (seen.length >= 5 && fb / seen.length >= 0.25) out.push(['good', `First blood in ${fb} of ${seen.length} games`]);
      const long = rift.filter((x) => x.len >= 1800), short = rift.filter((x) => x.len < 1800);
      if (long.length >= 4 && short.length >= 4 && Math.abs(won(long) / long.length - won(short) / short.length) >= 0.3) {
        const lg = won(long) / long.length > won(short) / short.length, l = lg ? long : short;
        out.push(['', `Better in ${lg ? 'long' : 'short'} games: ${won(l)} of ${l.length} won ${lg ? 'over' : 'under'} 30 minutes`]);
      }
      const clean = rift.filter((x) => x.win && !x.d).length, fast = rift.filter((x) => x.win && x.len < 1200).length, roles = {}, champs = new Set(rift.map((x) => x.champ)).size;
      if (clean >= 2) out.push(['good', `Untouchable: ${clean} wins without dying`]);
      if (fast >= 2) out.push(['fun', `Speedrunner: ${fast} wins under 20 minutes`]);
      for (const x of rift) if (x.lane) roles[x.lane] = (roles[x.lane] || 0) + 1;
      const many = Object.values(roles).filter((v) => v >= 2).length;
      if (many >= 4) out.push(['', `Flexible: ${many} roles in ${rift.length} games`]);
      if (rift.length >= 15 && champs >= 0.6 * rift.length) out.push(['', `Wide champion pool: ${champs} champions in ${rift.length} games`]);
      const big = top(rift, 'dmg'), longest = top(rift, 'len');
      if (big && big.dmg >= 50000) out.push(['fun', `Big hitter: ${big.dmg.toLocaleString('en-US')} damage in one game`]);
      if (longest && longest.len >= 2700) out.push(['fun', `Marathon: a ${Math.round(longest.len / 60)}-minute game`]);
    }
    const penta = g.find((x) => x.penta || x.multi >= 5), quadra = g.find((x) => x.quadra || x.multi === 4), spree = top(g, 'spree');
    if (penta) out.push(['fun', `Pentakill on ${champName(penta.champ)}`]);
    else if (quadra) out.push(['fun', `So close: a quadra kill on ${champName(quadra.champ)}`]);
    if (spree && spree.spree >= 8) out.push(['fun', `Legendary: ${spree.spree} kills without dying on ${champName(spree.champ)}`]);
    const steals = g.reduce((t, x) => t + (x.steals | 0), 0), mejai = g.filter((x) => (x.items || []).includes(3041)).length, aram = g.filter((x) => ARAMS.includes(x.queue)).length;
    if (steals) out.push(['fun', `Objective thief: ${steals} steal${steals === 1 ? '' : 's'}`]);
    if (mejai >= 2) out.push(['fun', `Mejai’s gambler: ${mejai} games`]);
    if (n >= 10 && aram / n >= 0.5) out.push(['fun', `ARAM lover: ${aram} of ${n} games`]);
    const sp = g.filter((x) => (x.mode === 'CLASSIC' || x.mode === 'ARAM') && x.spells && x.spells[0]), fl = sp.filter((x) => x.spells.includes(4)), onF = fl.filter((x) => x.spells[1] === 4).length;
    if (fl.length >= 5 && onF / fl.length >= 0.8) out.push(['fun', 'Flash on F']);
    else if (fl.length >= 5 && onF / fl.length <= 0.2) out.push(['fun', 'Flash on D']);
    if (sp.length >= 5 && fl.length / sp.length <= 0.6) out.push(['fun', `Flashless: no Flash in ${sp.length - fl.length} of ${sp.length} games`]);
    const pinged = g.filter((x) => Number.isFinite(x.pings)), qp = pinged.length >= 5 ? avg(pinged, (x) => x.qping | 0) : 0, pings = pinged.length >= 5 ? avg(pinged, (x) => x.pings) : NaN;
    if (qp >= 5) out.push(['fun', `Loves the ? ping: ${qp.toFixed(1)} a game`]);
    else if (pings >= 50) out.push(['fun', `Shot caller: ${Math.round(pings)} pings a game`]);
    else if (pings <= 5) out.push(['fun', `Silent type: ${pings.toFixed(1)} pings a game`]);
    // ponytail: hours and days on this computer's clock, not the player's (off for someone far away); their server's time zone if it matters
    const hr = (x) => new Date(x.at).getHours(), night = g.filter((x) => hr(x) < 5).length, early = g.filter((x) => hr(x) >= 5 && hr(x) < 9).length, weekend = g.filter((x) => [0, 6].includes(new Date(x.at).getDay())).length;
    const today = g.filter((x) => new Date(x.at).toDateString() === new Date().toDateString()).length;
    if (n >= 10 && night / n >= 0.3) out.push(['fun', `Night owl: ${night} of ${n} games after midnight`]);
    if (n >= 10 && early / n >= 0.25) out.push(['fun', `Early bird: ${early} of ${n} games before 9 AM`]);
    if (n >= 10 && weekend / n >= 0.65) out.push(['fun', `Weekend warrior: ${weekend} of ${n} games on weekends`]);
    if (today >= 6) out.push(['fun', `Grinder: ${today} games today`]);
    if (n >= 2 && g[0].at - g[1].at >= 14 * 864e5) out.push(['', `Back after a break: ${Math.round((g[0].at - g[1].at) / 864e5)} days off`]);
    if (p.lvl >= 500) out.push(['fun', `Dedicated: level ${p.lvl}`]);
    const streak = out.some(([, t]) => / wins in a row$/.test(t));
    for (const q of QS) {
      const x = p.rk && p.rk[q], of = q === 'RANKED_FLEX_SR' ? ' in Flex' : '', gn = x ? (x.wins | 0) + (x.losses | 0) : 0;
      if (!x || !TIERS.includes(x.tier)) continue;
      if (x.hotStreak && !streak) out.push(['good', `Hot streak in ${QN[q]}`]);
      if (gn >= 30 && x.wins / gn >= 0.58) out.push(['good', `Climbing: ${pct(x.wins / gn)} won in ${QN[q]}`]);
      else if (gn >= 30 && x.wins / gn <= 0.44) out.push(['bad', `Struggling: ${pct(x.wins / gn)} won in ${QN[q]}`]);
      if (x.veteran) out.push(['', `Veteran of ${rkName(x)}${of}`]);
      if (x.freshBlood) out.push(['', `New to ${rkName(x)}${of}`]);
      if (x.inactive) out.push(['', `Inactive in ${QN[q]}`]);
    }
    const order = ['good', 'bad', '', 'fun'];
    return out.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  }
  function renderTags(p) { // past ranks under the name, and the tags
    const past = pastRanks(p), tags = proTags(p), pk = JSON.stringify([past, Object.keys(emblems).length]), tk = JSON.stringify(tags);
    $('proPast').hidden = !past.length;
    if ($('proPast').dataset.key !== pk) { $('proPast').dataset.key = pk; $('proPast').replaceChildren(...past.map(pastChip)); }
    $('proTagsBox').hidden = !tags.length;
    if ($('proTags').dataset.key !== tk) { $('proTags').dataset.key = tk; $('proTags').replaceChildren(...tags.map(([k, t]) => tag(k, t))); }
  }
  function rankCard(label, q, more, peak, lines = []) { // q: the queue's rank, null unranked, undefined not known yet; peak: this season's highest; lines: [class, kind, text] under it
    const s = document.createElement('section'), i = q ? TIERS.indexOf(q.tier) : -1, n = i < 0 ? 0 : (q.wins | 0) + (q.losses | 0);
    s.className = 'panel rank';
    s.innerHTML = '<svg class="crest" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4 56 14v19c0 13-9.5 22-24 27C17.5 55 8 46 8 33V14z"/><text x="32" y="40"></text></svg><h2 class="ph"></h2><p class="rtier"></p><p class="hint"></p>';
    s.style.setProperty('--tc', i < 0 ? 'var(--line)' : TIER_C[i]);
    s.querySelector('text').textContent = i < 0 ? '' : i === 8 ? 'GM' : q.tier[0];
    if (i >= 0 && emblems[q.tier]) s.querySelector('.crest').replaceWith(Object.assign(emblem(q.tier), { className: 'crest' }));
    s.querySelector('h2').textContent = label;
    s.querySelector('.rtier').textContent = q === undefined ? '…' : i < 0 ? 'Unranked' : rkName(q);
    s.querySelector('.hint').textContent = i < 0 ? '' : [`${q.leaguePoints | 0} LP`, n ? `${q.wins | 0}W ${q.losses | 0}L · ${Math.round((100 * q.wins) / n)}%` : '', more].filter(Boolean).join(' · ');
    if (n) s.append(wrRing((100 * q.wins) / n));
    if (i >= 0 && rkVal(peak) > rkVal(q)) s.append(Object.assign(document.createElement('p'), { className: 'hint peak', textContent: `Peak this season: ${rkName(peak)}` }));
    for (const [cls, k, t] of lines) if (t) { const l = Object.assign(document.createElement('p'), { className: cls, textContent: t }); if (k) l.dataset.k = k; s.append(l); }
    return s;
  }
  function tftCard(label, q) { // a TFT queue from League's client: its games, not a record (TFT's wins are firsts); Hyper Roll has a colour and a rating
    const n = q ? (q.wins | 0) + (q.losses | 0) : 0, hyper = !!q && !!q.ratedTier && q.ratedTier !== 'NONE', s = rankCard(label, q ? { ...q, wins: 0, losses: 0 } : null, n ? `${n} games` : '');
    if (hyper) { s.querySelector('.rtier').textContent = cap(q.ratedTier); s.querySelector('.hint').textContent = `${q.ratedRating | 0} rating`; }
    return s;
  }
  function lpToday(k, p) {
    const t = lpOf(acctOf(p.n)).filter((e) => e.q === k && new Date(e.at).toDateString() === new Date().toDateString()), d = t.reduce((n, e) => n + e.delta, 0), w = t.filter((e) => e.win).length;
    return t.length ? `today ${w}W ${t.length - w}L, ${d >= 0 ? '+' : '−'}${Math.abs(d)} LP` : '';
  }
  // your account, rank and games from League (or Riot), kept on every page, not only Profile: Friends, the hello and
  // Stats go by them. Each part asks again only after its own wait.
  function profileData() {
    const lm = liveMine();
    if (lm && lm.rk) { const key = JSON.stringify([lm.n, lm.lvl, lm.icon, lm.plat, lm.rk, lm.games.map((x) => x.id), lm.m, lm.bg, lm.ms]); if (key !== proSaved) { proSaved = key; saveMine(lm); } }
    const mine = !proOther, was = rankNow;
    ddSoon(); // champion names, for reports and Stats
    riotCheck();
    if (mine && lcuOn()) { loadMine(); myRank().then(() => { if (JSON.stringify(rankNow) !== JSON.stringify(was) && !profView.hidden) renderProfile(); }); }
    if (mine && !isLive(shownPro())) riotMine();
    const ru = lm && riotU(lm), day = ru + new Date().toDateString();
    if (ru && pastSent !== day) { pastSent = day; riotGet(lm.plat, `/lol/league/v4/entries/by-puuid/${ru}`).catch(() => {}); } // once a day, so our server keeps your rank
  }
  function renderProfile() {
    profileData();
    const lm = liveMine();
    const p = shownPro(), mine = !proOther, live = mine && isLive(p), pages = live, [name, tag] = p ? p.n.split('#') : [], was = rankNow; // live: League's account now; pages: champion pages are its games in League's client
    if (!ddVersion) ddragon().then(() => { if (!profView.hidden) renderProfile(); }).catch(() => {});
    itemsSoon();
    $('proName').textContent = p ? name : 'Your League profile';
    $('proTag').textContent = tag ? '#' + tag : '';
    $('proIcon').hidden = !(p && p.icon && ddVersion);
    if (!$('proIcon').hidden) $('proIcon').src = `${DD}/cdn/${ddVersion}/img/profileicon/${p.icon}.png`;
    $('proLvl').textContent = p && p.lvl ? String(p.lvl) : '';
    $('proSub').textContent = p ? [PLATS[p.plat] ? PLATS[p.plat][0] : '', p.lvl ? `Level ${p.lvl}` : ''].filter(Boolean).join(' · ') : '';
    const when = p ? new Date(p.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    $('proNote').textContent = !p ? (lcuOn() ? 'Start League and your profile fills in here: your rank, status and recent games.'
      : riotOn ? 'Type your Riot ID above to see your profile here: your rank, whether you’re in a game, and your recent games.'
      : 'Your League profile shows up here in the desktop app while League is open: your rank, status and recent games.')
      : mine && !live ? `As of ${when}.${!lcuOn() ? '' : lm ? ' Sign in to it in League to update it.' : ' Start League to update it.'}` : '';
    $('proNote').hidden = !$('proNote').textContent;
    $('proApp').hidden = !!p || lcuOn();
    $('proBack').hidden = mine;
    $('profileBtn').hidden = !live;
    $('proRefresh').hidden = !(p && (!mine ? riotOn || (lcuOn() && lcu) : live || (riotOn && PLATS[p.plat]))); // on every profile something can update
    $('proForget').hidden = !(mine && p && !live && (!lcuOn() || Object.keys(accounts).length > 1));
    $('proMineToo').hidden = mine;
    acctSelect($('proAcct'));
    $('proAcct').hidden ||= !mine;
    const setup = !lcuOn() && !proMine; // in a browser, the first Riot ID you give is you
    $('proFindBox').hidden = !(riotOn || (lcuOn() && lcu));
    $('proId').placeholder = setup ? 'Your Riot ID: Name#TAG' : 'Look up a player: Name#TAG';
    $('proId').setAttribute('aria-label', setup ? 'Your Riot ID' : 'Look up a player by Riot ID');
    $('proGo').textContent = setup ? 'Show my profile' : 'Look up';
    for (const id of ['proRanks', 'proRankBox', 'proGamesBox', 'proMasteryBox', 'proPast', 'proTagsBox', 'proRolesBox']) $(id).hidden = !p;
    $('proMenu').hidden = ['proForget', 'proCmp', 'proMineToo'].every((id) => $(id).hidden);
    $('proBgBtn').hidden = !(mine && p && p.u);
    if ($('proBgBtn').hidden) proBgOpen(false);
    proStatus();
    renderLive(p);
    renderWeek(mine && p);
    $('proChampBox').hidden ||= !p;
    if (!p) { proList = ''; proArt(null); $('proShow').replaceChildren(); return void renderCmp(p); }
    if (!proMore || proMore.n !== p.n) { proMore = { n: p.n, games: [], lcu: null, riot: {}, auto: {}, busy: false, note: '' }; proShow = 20; }
    renderCmp(p);
    renderTags(p);
    const q = proQ, all = proAll(p).filter((x) => qOk(x, q)), label = PROQ[q][0] ? PROQ[q][0] + ' ' : '';
    for (const b of $('proQueues').children) b.setAttribute('aria-selected', String(b.dataset.q === q));
    if (q !== 'all' && all.length < 20 && !proMore.busy && !proMore.auto[q] && moreFrom(p)) { proMore.auto[q] = true; return void moreGames(p); } // the tab's own games, once
    $('proRanks').replaceChildren(...QS.map((k) => rankCard(QN[k], p.rk ? p.rk[k] || null : undefined, mine ? lpToday(k, p) : '', peakNow(p, k), [...rankWarns(p, k, mine), ...(mine ? [['goal', '', goalShort(p, k)]] : []),
        ...(k === 'RANKED_SOLO_5x5' && p.rk ? [['hint ladder', '', placeLine(p.plat, p.rk[k])], ['hint mmr', '', live ? mmrLine(p.rk[k]) : '']] : [])])));
    const g = all.slice(0, 20), n = g.length, w = g.filter((x) => x.win).length, [k, d, a] = ['k', 'd', 'a'].map((s) => g.reduce((t, x) => t + (x[s] | 0), 0));
    const rift = g.filter((x) => x.mode === 'CLASSIC' && x.len > 0), lanes = {}, by = new Map();
    for (const x of g) { if (x.lane) { const v = (lanes[x.lane] ||= [0, 0]); v[0]++; v[1] += x.win; } if (x.champ) by.set(x.champ, [...(by.get(x.champ) || []), x]); }
    const roles = Object.entries(lanes).sort((x, y) => y[1][0] - x[1][0]), [role, [rn] = []] = roles[0] || [];
    $('h-proform').textContent = n ? `Last ${n} ${label}game${n === 1 ? '' : 's'}` : `Recent ${label}games`;
    $('proRolesBox').hidden = !roles.length; // Summoner's Rift games of this tab: games and wins in each role
    $('proRolesNote').textContent = $('h-proform').textContent;
    $('proRoles').replaceChildren(...roles.map(([r, [m, v]]) => { const tr = document.createElement('tr'); for (const t of [POS[r], m, `${v}W ${m - v}L · ${pct(v / m)}`]) tr.append(Object.assign(document.createElement('td'), { textContent: t })); tr.children[1].prepend(hbar((100 * m) / roles[0][1][0], '#4ea3e0')); tr.children[2].prepend(hbar((100 * v) / m, rateC((100 * v) / m))); return tr; }));
    $('proForm').replaceChildren(...(!n ? [] : [Object.assign(tile('Record', `${w}W ${n - w}L · ${Math.round((100 * w) / n)}%`), { className: 'wr' }), tile('KDA', `${(k / n).toFixed(1)} / ${(d / n).toFixed(1)} / ${(a / n).toFixed(1)} · ${kda(k, d, a)}`),
      rift.length && tile('CS a minute', (rift.reduce((t, x) => t + x.cs / (x.len / 60), 0) / rift.length).toFixed(1)), role && tile('Main role', `${POS[role]}, ${rn} of ${n}`)]).filter(Boolean));
    $('proWl').hidden = !n;
    $('proWl').replaceChildren(...wlBlocks(g.map((x) => x.win))); // a block a game, newest on the left
    if (n) $('proForm').firstChild.append(wrRing((100 * w) / n));
    const most = by.size ? [...by].sort((x, y) => y[1].length - x[1].length)[0][0] : 0, bg = bgOf(p, mine, most), sk = bg ? skinArt(bg) : null;
    proArt(sk);
    if (mine) {
      const was = proBgMine ? proBgMine.hello : 0;
      proBgMine = sk && { id: sk.id, c: sk.c.id, num: sk.num, src: sk.src, hello: proBgSet.picks[p.u] || p.bg ? sk.id : 0 }; // hello: only a skin you chose
      if (sk && proBgSet.mine !== sk.src) { proBgSet.mine = sk.src; saveBg(); } // for Every page, also when Premade opens on Rooms
      if ((proBgMine ? proBgMine.hello : 0) !== was) checkIn(); // your hello carries it
      if (sk) { $('proBgName').textContent = sk.name; if ($('proBgThumb').getAttribute('src') !== sk.src) $('proBgThumb').src = sk.src; }
      renderBgBox(p, sk);
    }
    renderShow(p);
    $('proChamps').replaceChildren(...[...by].sort((x, y) => y[1].length - x[1].length).slice(0, 3)
      .map(([c, l]) => champTile(c, `${l.length} game${l.length === 1 ? '' : 's'} · ${Math.round((100 * l.filter((x) => x.win).length) / l.length)}% won · ${kda(...['k', 'd', 'a'].map((s) => l.reduce((t, x) => t + x[s], 0)))} KDA`, pages)));
    renderProChamps(p, all, label, pages);
    fillSel($('mfChamp'), [...new Set(all.map((x) => x.champ))].filter((c) => champOf(c)).map((c) => [c, champName(c)]).sort((a, b) => a[1].localeCompare(b[1])), 'Any'); // the filters (What's new 203)
    const fr = mine && client ? frRows().map((x) => ({ ...x, t: frTog(x) })).filter((x) => x.t).sort((a, b) => b.t.n - a.t.n || b.t.w - a.t.w || a.riot.localeCompare(b.riot)) : []; // Friend (What's new 221): the Friends you play with, in the column's order
    $('mfWithBox').hidden = !fr.length;
    fillSel($('mfWith'), fr.map((x) => [x.u || 'n:' + acctOf(x.riot), x.riot]), 'Anyone'); // League's puuid, or the Riot ID of a friend added by hand
    const hits = matchList(all, mine), shown = hits.slice(0, proShow), list = `${p.n} ${q} ${ddVersion} ${shown.map((x) => x.id + ',').join('')}`;
    $('matchFilter').hidden = !all.length;
    $('matchNote').hidden = !filtering();
    $('matchNote').textContent = hits.length ? `${hits.length} of ${plural(all.length, 'game')} ${hits.length === 1 ? 'matches' : 'match'}.` : 'No games match.';
    if (filtering() && !hits.length) { $('proGames').replaceChildren(); proList = ''; }
    else if (!n) $('proGames').replaceChildren(...(proMore.busy ? [] : [Object.assign(document.createElement('li'), { className: 'hint', textContent: `No recent ${label}games.` })]));
    else if (list !== proList) { // only games added at the end when that's all that changed, so an open report stays open
      if (!proList || !list.startsWith(proList)) $('proGames').replaceChildren();
      $('proGames').append(...shown.slice($('proGames').children.length).map((x) => gameLi(x, p.u, p.plat)));
    }
    proList = n ? list : '';
    const more = (!!n || q !== 'all') && (hits.length > proShow || proMore.busy || !!moreFrom(p));
    $('proMore').hidden = !more;
    $('proMore').disabled = proMore.busy;
    $('proMoreNote').textContent = proMore.note;
    $('proMoreBar').hidden = !more && !proMore.note;
    for (const img of $('proGames').querySelectorAll('.gitems img[data-id]')) img.title = itemName(+img.dataset.id); // once Data Dragon has the names
    $('proMasteryBox').hidden = !(p.m || []).length;
    $('proMastery').replaceChildren(...(p.m || []).slice(0, 5).map((x) => champTile(x.championId, `Level ${x.championLevel} · ${Math.round(x.championPoints / 1000).toLocaleString('en-US')}k points`, pages)));
  }
  function proArt(sk) { // the hero's splash: the new one fades in (200 ms, none with Animations off), and the page's colors follow it
    const im = $('proArt'), src = sk ? sk.src : '';
    if (im.dataset.src !== src) {
      im.dataset.src = src;
      if (src) { im.classList.add('load'); im.onload = im.onerror = () => im.classList.remove('load'); im.src = src; } else im.removeAttribute('src');
    }
    im.hidden = !src;
    tintSrc = src;
    if (src) hueOf(src);
    proTint();
  }
  function renderShow(p) { // along the bottom of the hero: Solo/Duo and Flex as their emblems, and mastery with the best champion
    const best = (p.m || [])[0], bc = best && champOf(best.championId), pts = best ? `${Math.round(best.championPoints / 1000).toLocaleString('en-US')}k points` : '';
    const items = [...QS.map((k) => { const r = p.rk && p.rk[k]; return r && TIERS.includes(r.tier) && emblems[r.tier] ? [emblems[r.tier], `${cap(r.tier)}${TIERS.indexOf(r.tier) < 7 && r.division && r.division !== 'NA' ? ' ' + r.division : ''}`, `${QN[k]} · ${r.leaguePoints | 0} LP`, ''] : null; }),
      bc && ddVersion ? [champPic(bc.id), p.ms ? `Mastery ${p.ms.toLocaleString('en-US')}` : bc.name, p.ms ? `Best: ${bc.name}, ${pts}` : `Top mastery, ${pts}`, 'mast'] : null].filter(Boolean);
    const key = JSON.stringify(items);
    if ($('proShow').dataset.key === key) return;
    $('proShow').dataset.key = key;
    $('proShow').replaceChildren(...items.map(([src, b, small, cls]) => {
      const d = document.createElement('div'), f = document.createElement('figure');
      f.append(Object.assign(new Image(), { src, alt: '', className: cls }));
      d.append(f, Object.assign(document.createElement('b'), { textContent: b }), Object.assign(document.createElement('small'), { textContent: small }));
      return d;
    }));
  }
  // where you are: from League's client in the desktop app; for anyone else, or without it, from Riot (in a game right
  // now or not); and the voice room you're in. Every second with the page's render.
  function proStatus() {
    const p = shownPro(), live = p ? p.live : undefined, s = !proOther && lcuOn() ? myStatus() : '', min = (t) => Math.max(0, Math.floor(t / 60));
    const c = league && league.me && (league.me.champName || champName(league.me.champ));
    const st = s === 'game' && league ? ['good', `In game${c ? ' as ' + c : ''} · ${min(gameNow())} min`] : s ? STATUS[s]
      : live ? ['good', `In game${live.c ? ' as ' + champName(live.c) : ''} · ${QUEUES[live.q] || 'a custom game'}${live.start ? ` · ${min((Date.now() - live.start) / 1000)} min` : ''}`]
      : live === null ? ['', 'Not in a game right now'] : null;
    $('proStatus').hidden = !st;
    if (st) { $('proStatus').firstChild.dataset.h = st[0]; $('proStatus').lastChild.textContent = st[1]; }
  }
  async function riotCheck() { // whether our server has Riot data (it answers /riot/summary): asked once a minute at most
    if (performance.now() - riotAt < 60000) return;
    riotAt = performance.now();
    let on = false;
    let why = '';
    try { const r = await fetch(`${serverUrl}/riot/summary`), j = r.ok ? await r.json() : null; on = !!j && Number.isFinite(j.total); if (on) riotSum = j; else why = `HTTP ${r.status}`; } catch (e) { why = e.message; }
    if (!on && (riotOn || !riotAsked)) clog(`our server's /riot/summary failed: ${why}`); // once each time it stops answering
    riotAsked = true;
    $('eloBox').hidden = !edOn(); // Settings > Pregame: which games, once our server counts Emerald and Diamond's
    if (on !== riotOn) { riotOn = on; if (!profView.hidden) renderProfile(); }
    if (on || lcu === 'ChampSelect') renderGame(); // the tier list and the picks go by its counts; the pick helper says when it can't
  }
  async function riotGet(host, path, again) { // one of Riot's API calls through our server; null when Riot has nothing there
    await sleep((riotSlot = Math.max(Date.now(), riotSlot + 100)) - Date.now()); // 10 a second at most: our server lets 15 a second through for everyone
    const r = await fetch(`${serverUrl}/riot/api/${host}${path}`, again ? { cache: 'reload' } : {});
    if (r.status === 404) return null;
    if (!r.ok && !again) return sleep(1500).then(() => riotGet(host, path, true)); // a busy second, or a failure the browser kept (games are kept a day): once more, asking again
    if (!r.ok) throw new Error(r.status === 429 ? 'busy' : 'down');
    return r.json();
  }
  // anyone's profile from Riot: account, level and icon, ranks, top mastery, whether they're in a game and their last
  // 10 games. plat: their server when it's known, else Riot says which one they play League on (until our server passes
  // that call, a guess from their tag, like Name#EUW, or yours). 17 calls at most: our server lets one address make 60
  // every 2 minutes.
  const platOf = (s) => { const x = String(s || '').toLowerCase(); return Object.keys(PLATS).find((k) => k === x || PLATS[k][0].toLowerCase() === x.replace(/\d+$/, '')) || ''; }; // euw1, EUW, NA1 -> the platform
  async function riotProfile(id, plat, known) { // known: their puuid in Riot's API, when it is (a refresh): no Riot ID lookup
    const [g, t] = riotId(id), home = (PLATS[plat || myPlat || (proMine && proMine.plat)] || PLATS.euw1)[1], acc = home === 'sea' ? 'asia' : home; // accounts aren't on sea; every region has them all
    const a = known ? { puuid: known, gameName: g, tagLine: t } : await riotGet(acc, `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(g)}/${encodeURIComponent(t)}`);
    if (!a || typeof a.puuid !== 'string') return null;
    const u = a.puuid, by = `by-puuid/${u}`;
    if (!PLATS[plat]) plat = platOf(((await riotGet(acc, `/riot/account/v1/region/by-game/lol/${by}`)) || {}).region) || platOf(t) || myPlat || (proMine && proMine.plat);
    if (!PLATS[plat]) return null;
    const reg = PLATS[plat][1];
    const [s, e, m, live, ids] = await Promise.all([riotGet(plat, `/lol/summoner/v4/summoners/${by}`), riotGet(plat, `/lol/league/v4/entries/${by}`),
      riotGet(plat, `/lol/champion-mastery/v4/champion-masteries/${by}/top?count=5`), riotLive(u, plat), riotGet(reg, `/lol/match/v5/matches/${by}/ids?count=10`)]);
    if (!s) return null; // they don't play on that server
    const games = await riotGames(u, reg, (Array.isArray(ids) ? ids : []).slice(0, 10), true);
    return { n: `${a.gameName || g}#${a.tagLine || t}`, u, lvl: (s && s.summonerLevel) | 0, icon: (s && s.profileIconId) | 0, plat, rk: ranksOf(e), games, m: Array.isArray(m) ? m : [], live, at: Date.now(), src: 'riot' };
  }
  const ranksOf = (e) => Object.fromEntries((Array.isArray(e) ? e : []).filter((x) => x && /^RANKED_(SOLO_5x5|FLEX_SR)$/.test(x.queueType))
    .map((x) => [x.queueType, { tier: x.tier, division: x.rank, leaguePoints: x.leaguePoints, wins: x.wins, losses: x.losses, hotStreak: !!x.hotStreak, veteran: !!x.veteran, freshBlood: !!x.freshBlood, inactive: !!x.inactive }])); // Riot's ranks as League's client gives them, with Riot's flags
  // whether someone is in a League game right now (Riot's spectator: not TFT, and not someone in streamer mode), with
  // everyone in it: null when not. Players in streamer mode come without a name.
  async function riotLive(u, plat) {
    const g = await riotGet(plat, `/lol/spectator/v5/active-games/by-summoner/${u}`), ps = g && Array.isArray(g.participants) ? g.participants.filter(Boolean) : [], me = ps.find((x) => x.puuid === u);
    return me ? { q: g.gameQueueConfigId | 0, c: me.championId | 0, start: +g.gameStartTime || 0, team: me.teamId | 0,
      ps: ps.map((x) => ({ u: typeof x.puuid === 'string' ? x.puuid : '', n: typeof x.riotId === 'string' && x.riotId.includes('#') ? x.riotId : '', c: x.championId | 0, team: x.teamId | 0, bot: !!x.bot,
        s1: x.spell1Id | 0, s2: x.spell2Id | 0, k: ((x.perks && x.perks.perkIds) || [])[0] | 0, sub: (x.perks && x.perks.perkSubStyle) | 0 })) } : null; // spells, keystone and second tree for its strips
  }
  // the live game on Profile (What's new 263): two team columns of art strips, the shown player's team first: champion
  // art, keystone and second tree, spells, name (opens their profile), rank from Riot (asked for once in 10 minutes: the
  // game's puuids are Riot's, which League's client doesn't know) with Riot's season win rate and one of Riot's tags.
  // Show off (opts.proLive false) keeps only the title row on every profile, and asks no ranks
  function renderLive(p) {
    const live = p && p.live, box = $('proLiveBox'), on = opts.proLive !== false;
    box.hidden = !(live && live.ps && live.ps.length);
    $('proLiveOn').setAttribute('aria-checked', on);
    $('proLiveTeams').hidden = !on;
    if (box.hidden || !on) return void (box.dataset.key = '');
    runesSoon();
    const pu = riotU(p); // the shown player in it
    for (const x of live.ps) {
      const old = liveRk.get(x.u);
      if (!x.u || x.bot || x.u === pu || (old && performance.now() - old.at < 600000)) continue;
      const t = { at: performance.now(), rk: old ? old.rk : undefined };
      liveRk.set(x.u, t);
      riotGet(p.plat, `/lol/league/v4/entries/by-puuid/${x.u}`).then(ranksOf).catch(() => null).then((rk) => { t.rk = rk; if (!profView.hidden) renderLive(shownPro()); });
    }
    const rkFor = (x) => (x.u === pu ? p.rk : (liveRk.get(x.u) || {}).rk), qk = live.q === 440 ? 'RANKED_FLEX_SR' : 'RANKED_SOLO_5x5';
    const key = JSON.stringify([p.n, ddVersion, runeTrees.length, live.ps.map((x) => [x.u, x.c, rkFor(x)])]);
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    const team = (ours) => live.ps.filter((x) => (x.team === live.team) === ours), side = (ours) => team(ours).filter((x) => !x.bot && x.u).map((x) => (rkFor(x) || {})[qk] || null);
    const lb = lobbyOf(side(true), side(false));
    const el = (tag, cls, text) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, text != null ? { textContent: text } : {});
    const pic = (src, cls) => (src ? Object.assign(new Image(), { src, alt: '', className: cls || '' }) : '');
    const strip = (x) => {
      const d = el('div', 'lstrip'), rk = rkFor(x), q = rk && rk[qk], c = champOf(x.c), who = el('span', 'lwho'), sub = el('small', '', champName(x.c));
      d.toggleAttribute('data-me', x.u === pu);
      const ks = el('span', 'lks'), sp = el('span', 'lsp');
      ks.append(pic(runeIcon(x.k)), pic(runeIcon(x.sub)));
      sp.append(pic(spellPic(x.s1)), pic(spellPic(x.s2)));
      const run = el('span', 'lrun');
      run.append(ks, sp);
      if (x.n && x.u !== pu) {
        const b = el('button', 'plink', x.n.split('#')[0]);
        Object.assign(b, { type: 'button', title: `Open ${x.n}’s profile` });
        b.addEventListener('click', () => lookUp(x.n, p.plat));
        who.append(b);
      } else who.append(el('b', '', x.bot ? 'Bot' : x.n ? x.n.split('#')[0] : 'Name hidden (streamer mode)'));
      const tg = q && TIERS.includes(q.tier) && (q.hotStreak ? ['good', 'Hot streak'] : q.veteran ? ['', 'Veteran'] : q.freshBlood ? ['', `New to ${cap(q.tier)}`] : null);
      if (tg) { const t = el('span', 'tag', tg[1]); t.dataset.k = tg[0]; sub.append(t); }
      who.append(sub);
      const r = el('span', 'lrk'), txt = el('span');
      if (x.bot || !x.u) txt.textContent = '';
      else if (rk === undefined) txt.textContent = 'Looking up…';
      else if (!q || !TIERS.includes(q.tier)) txt.textContent = rk ? 'Unranked' : '—';
      else {
        const n = (q.wins | 0) + (q.losses | 0), w = n ? Math.round((100 * q.wins) / n) : 0, bar = el('i', 'lbar'), fill = el('i');
        fill.style.width = w + '%';
        bar.append(fill);
        const top = el('span'), tb = el('b', '', rkName(q)), wl = el('small');
        tb.style.color = TIER_C[TIERS.indexOf(q.tier)];
        top.append(tb, ` · ${q.leaguePoints | 0} LP`);
        wl.append(bar, el('b', w >= 55 ? 'good' : w <= 45 ? 'bad' : '', `${w}%`), ` of ${n}`);
        txt.append(top, ...(n ? [wl] : []));
        r.append(pic(emblems[q.tier], 'lemb'));
      }
      r.append(txt);
      d.append(pic(c ? `${DD}/cdn/img/champion/loading/${c.id}_0.jpg` : '', 'lart'), run, who, r);
      return d;
    };
    const col = (ours) => {
      const d = el('div', `lteam${ours ? '' : ' foe'}`), h = el('div', 'lthead'), avg = lb && (ours ? lb.us : lb.them), tier = avg && TIERS.find((t) => avg.toUpperCase().startsWith(t));
      d.dataset.team = ours ? 'ally' : 'enemy';
      h.append(el('b', '', ours ? (proOther ? `${p.n.split('#')[0]}’s team` : 'Your team') : 'Their team'));
      if (avg) h.append(pic(tier && emblems[tier]), el('span', '', `${avg} average`));
      if (lb && lb.fav === (ours ? 1 : -1)) h.append(el('span', 'fav', `· favored by about ${lb.by}`));
      d.append(h, ...team(ours).map(strip));
      return d;
    };
    $('proLiveTeams').replaceChildren(col(true), col(false));
  }
  $('proLiveOn').addEventListener('click', () => {
    opts.proLive = opts.proLive === false; // absent: on
    saveOpts();
    renderLive(shownPro());
  });
  // those of Riot's match ids (match-v5) that are games, through our server, as gamesOf gives them for player u. soft:
  // a game Riot doesn't give is left out; else one call that fails fails them all
  async function riotGames(u, reg, ids, soft) {
    const ms = await Promise.all(ids.filter((x) => /^[A-Z0-9]{2,6}_\d{5,15}$/.test(x)).map((x) => { const r = riotGet(reg, `/lol/match/v5/matches/${x}`); return soft ? r.catch(() => null) : r; }));
    const games = ms.map((x) => { const v = v4of(x), i = v ? x.info.participants.findIndex((q) => q.puuid === u) : -1; return i < 0 ? null : { ...v, participants: [v.participants[i]] }; }).filter(Boolean);
    return gamesOf({ games: { games } });
  }
  // a game from Riot's API (match-v5) in the shape League's client gives (gamesOf, makeReport)
  function v4of(m) {
    const i = m && m.info, ps = i && Array.isArray(i.participants) ? i.participants : [];
    if (ps.length < 2) return null;
    return { gameId: i.gameId, platformId: i.platformId, gameCreation: i.gameCreation, gameDuration: i.gameEndTimestamp ? i.gameDuration : Math.round(i.gameDuration / 1000), queueId: i.queueId, gameMode: i.gameMode,
      participantIdentities: ps.map((p, k) => ({ participantId: k + 1, player: { puuid: p.puuid, gameName: p.riotIdGameName, tagLine: p.riotIdTagline } })),
      participants: ps.map((p, k) => ({ participantId: k + 1, teamId: p.teamId, championId: p.championId, stats: p,
        timeline: { lane: p.teamPosition === 'UTILITY' ? 'BOTTOM' : p.teamPosition, role: p.teamPosition === 'UTILITY' ? 'SUPPORT' : 'SOLO' } })) };
  }
  async function riotMine(force) { // yours from Riot while League's client can't say (it's closed, or on another of your accounts): when Profile opens, every 3 minutes at most
    const p = shownMine(), lm = liveMine(), other = !!proAcct && !!lm && acctOf(lm.n) !== proAcct;
    if (!riotOn || riotBusy || !p || !PLATS[p.plat] || (lcuOn() && lcu && !other) || (!force && performance.now() - riotMineAt < 180000)) return;
    riotMineAt = performance.now();
    riotBusy = true;
    try { const r = await riotProfile(p.n, p.plat, riotKnown(p)); if (r) saveMine(r); } catch {} finally { riotBusy = false; }
    if (!profView.hidden) renderProfile();
    if (!statsView.hidden) renderStats();
  }
