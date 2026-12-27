  // ---- the goal board in your room: everyone with a rank goal (lolShare's g), the closest first, with a bar from where
  // they were when they picked it
  function renderGoalBoard() {
    const all = [[`${myName || 'You'} (you)`, lolShare()], ...[...peers.values()].map((p) => [nameOf(p), p.lol])];
    $('goalBox').hidden = !all.some(([, l]) => l); // nobody here has the desktop app with League
    if ($('goalBox').hidden) return;
    const rows = all.filter(([, l]) => l && l.g).map(([n, l]) => ({ n, ...l.g, togo: Math.max(0, l.g.to - l.g.at) })).sort((a, b) => a.togo - b.togo);
    $('goalNote').textContent = rows.length ? '' : 'Nobody here has a rank goal yet. Pick yours in Stats, You: Goal.';
    const key = JSON.stringify(rows);
    if ($('goalRows').dataset.key === key) return;
    $('goalRows').dataset.key = key;
    $('goalRows').replaceChildren(...rows.map((r) => {
      const li = document.createElement('li'), bar = document.createElement('progress');
      bar.max = Math.max(1, r.to - r.from);
      bar.value = Math.min(bar.max, r.at - r.from);
      bar.setAttribute('aria-label', `${r.n}: how close`);
      li.append(`${r.n}: ${rkName(goalRk(r.g))} in ${QN[r.q]}, ${r.togo ? `${r.togo} LP to go` : 'reached!'}`, bar);
      return li;
    }));
  }

  // ---- Friends (Your group's first tab): your League friends (desktop app, from League's client) and friends added by
  // Riot ID (lpc-friends), with who has Premade and who has it open now, from our server (server/worker.js /friends:
  // the Riot IDs each device's hello gave). Invite leaves an invite to your room for that Riot ID's Premade (/invite,
  // kept 10 minutes); each page asks /friends every 60 s, which also brings its invites, or every 30 minutes while our
  // server's inbox tells it who has Premade open and when an invite comes. With Who has Premade off
  // (opts.hello) the page sends no device id, so it gets no invites and friends don't see it.
  let frMine = load('lpc-friends', []), frLol = load('lpc-lolfriends', []), frHas = {}, frInv = [], frAt = -Infinity, frLolAt = -Infinity, frBusy = false;
  let frOn = new Set(), frOnAt = -Infinity, frIds = ''; // who has Premade open, by a hash of their Riot IDs (the inbox's { on }), and when that last came; the friends /friends was last asked about
  if (!Array.isArray(frMine)) frMine = [];
  if (!Array.isArray(frLol)) frLol = []; // your League friends as League last listed them, so they show with League closed
  const frSeen = new Set(), RIOT_ID = /^[^#]{1,32}#[^#]{1,8}$/; // invites shown
  const riotOf = (x) => (x && x.gameName ? `${x.gameName}#${x.gameTag || ''}` : '');
  function frLolOf(x) { // a League friend: Riot ID, status line, puuid, profile icon and the status dot (busy: in a game, champ select or queue)
    const on = x.product === 'league_of_legends' && !['offline', 'mobile'].includes(x.availability), gs = on && x.lol ? GAME_STATUS[x.lol.gameStatus] : '', c = gs && x.lol.gameStatus === 'inGame' && +x.lol.championId > 0 ? champName(+x.lol.championId) : '';
    return { riot: riotOf(x), st: !on ? '' : gs ? gs + (c ? ` as ${c}` : '') : x.availability === 'away' ? 'Away in League' : 'In League', u: String(x.puuid || ''), ic: x.icon | 0, dot: !on ? '' : gs ? 'busy' : x.availability === 'away' ? 'away' : 'on' };
  }
  const mineIds = () => new Set([...Object.values(accounts).map((a) => acctOf(a && a.n)), acctOf(myCode)]);
  // the inbox's { on }: a friend's dot goes on or off now. Kept as our server names them, by the first 8 hex digits of a
  // SHA-256 of the Riot ID (frHash), so nobody's Riot ID goes to everyone
  const frLive = () => !!inbox && performance.now() - frOnAt < 600000, frHash = new Map();
  async function frHear(text) {
    let on;
    try { on = JSON.parse(text).on; } catch {}
    if (!Array.isArray(on)) return;
    for (const k of [...frMine, ...frLol.map((x) => x.riot)].map(acctOf)) if (!frHash.has(k)) frHash.set(k, [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k))).slice(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join(''));
    const was = frOn;
    frOn = new Set(on);
    frOnAt = performance.now();
    for (const [k, h] of frHash) if (frOn.has(h) || was.has(h)) frHas[k] = Date.now() / 1000; // open now, or until now
    renderGroup();
  }
  async function friendsLoop() {
    if (frBusy) return;
    frBusy = true;
    try {
      if (client && performance.now() - frLolAt > 60000) {
        frLolAt = performance.now();
        const f = await lcuGet('/lol-chat/v1/friends');
        if (Array.isArray(f)) frLol = f.map(frLolOf).filter((x) => RIOT_ID.test(x.riot));
        const kept = JSON.stringify(frLol.map((x) => ({ riot: x.riot, st: '', u: x.u, ic: x.ic })));
        if (Array.isArray(f) && kept !== store.get('lpc-lolfriends')) { store.set('lpc-lolfriends', kept); if (!profView.hidden) renderProfile(); } // its Friend filter lists them
      }
      const ids = [...new Set([...frMine, ...frLol.map((x) => x.riot)])], k = ids.join();
      if (performance.now() - frAt < (frLive() && k === frIds ? 1800000 : 60000)) return;
      frAt = performance.now();
      frIds = k;
      const r = await fetch(`${serverUrl}/friends`, { method: 'POST', body: JSON.stringify({ id: opts.hello ? myDevice : '', riot: ids }) }).then((x) => x.json()).catch(() => null);
      if (!r || typeof r.has !== 'object' || !Array.isArray(r.inv)) return;
      frHas = r.has;
      frInv = r.inv;
      for (const v of frInv) { // invites new to this page
        const k = `${v.riot}|${v.room}|${v.at}`;
        if (frSeen.has(k) || room === v.room) { frSeen.add(k); continue; }
        frSeen.add(k);
        if (HELP_ROOM.test(v.room)) { helpInvite(v); continue; } // a friend's Control on Remote help, not a room
        const inviter = v.n || v.riot, body = `${inviter} invites you to their voice room, ${v.room.toUpperCase()}.`;
        notify(`${body} Join from your Profile.`, true);
        if (client && client.notify) client.notify('Voice room invite', body, { type: 'room-invite', room: v.room, key: v.key || '' });
        if (opts.chimes) chime('call');
      }
      renderGroup();
    } finally { frBusy = false; }
  }
  async function frInvite(n) {
    if (!peer) await joinRoom(newCode(), false, '', true);
    if (!peer) return;
    const inviteBody = JSON.stringify({ id: myDevice, to: n, room, key: roomKey });
    let r, inviteFailure;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(`${serverUrl}/invite`, { method: 'POST', body: inviteBody }); // plain text: no preflight
        const text = await response.text();
        try { r = JSON.parse(text); } catch { throw new Error(`server returned HTTP ${response.status} without a valid reply`); }
        if (!response.ok && !r.error) r.error = `server returned HTTP ${response.status}`;
        inviteFailure = '';
        break;
      } catch (e) {
        inviteFailure = e && e.message ? e.message : 'network error';
        if (!attempt) await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
    if (!r) r = { error: `Our server didn’t answer after retry (${inviteFailure}).` };
    if (r.error) notify(`Couldn’t invite ${n}: ${r.error}.`, true);
    else notify(`Invited ${n} to room ${room.toUpperCase()}: it pops up in their Premade.`, true);
  }
  function renderInvites() {
    const now = Date.now() / 1000, list = frInv.filter((v) => room !== v.room && !HELP_ROOM.test(v.room) && now - v.at < 600 && !frSeen.has('x' + v.riot + v.at));
    const k = JSON.stringify([list, room]);
    if ($('frInvBox').dataset.key === k) return;
    $('frInvBox').dataset.key = k;
    $('frInvBox').hidden = !list.length;
    $('frInvBox').replaceChildren(...list.map((v) => {
      const d = document.createElement('div'), p = document.createElement('p'), who = frRows().find((x) => acctOf(x.riot) === acctOf(v.riot)) || { riot: v.riot, dot: 'on' }; // Premade open, so online
      p.append(frFace(who), document.createElement('span'));
      p.lastChild.append(Object.assign(document.createElement('b'), { textContent: v.n || v.riot }), ' invites you to their voice room');
      const yes = Object.assign(document.createElement('button'), { type: 'button', className: 'btn small frjoin', textContent: 'Join', onclick: () => { if (peer) leaveRoom(); joinRoom(v.room, false, v.key); } });
      const no = Object.assign(document.createElement('button'), { type: 'button', className: 'btn small', textContent: 'Not now', onclick: () => { frSeen.add('x' + v.riot + v.at); renderInvites(); } });
      d.append(p, Object.assign(document.createElement('div'), { className: 'toolbar' }));
      d.lastChild.append(yes, no);
      return d;
    }));
  }
  function frRows() { // [{ riot, st (League status), has (2 Premade open now, 1 has it, 0 not), mine (added by hand) }]
    const now = Date.now() / 1000, mine = mineIds(), byId = new Map();
    for (const x of frLol) byId.set(acctOf(x.riot), { riot: x.riot, st: x.st, lol: true, u: x.u || '', ic: x.ic | 0, dot: x.dot || '' });
    for (const n of frMine) if (!byId.has(acctOf(n))) byId.set(acctOf(n), { riot: n, st: '', lol: false, u: '', ic: 0, dot: '' });
    return [...byId.values()].filter((x) => !mine.has(acctOf(x.riot))).map((x) => { const t = frHas[acctOf(x.riot)] || 0, has = (frLive() ? frOn.has(frHash.get(acctOf(x.riot))) : now - t < 90) ? 2 : t ? 1 : 0; return { ...x, has, ago: t ? now - t : 0, mine: frMine.some((n) => acctOf(n) === acctOf(x.riot)), dot: x.dot || (has === 2 ? 'on' : '') }; })
      .sort((a, b) => b.has - a.has || !!b.st - !!a.st || a.riot.localeCompare(b.riot));
  }
  // ---- Friends you play with (What's new 214): Profile's right column, only friends you had on your team this season,
  // most games together first. Games: Summoner's Rift up to 1,000 back (duoAll) and every mode in the newest ~150
  // (deep); a League friend by puuid, a friend added by hand by Riot ID (deep games only, the duo store has no names)
  const frTogMemo = { k: '', v: null };
  function frTogether() { // puuid, or 'n:' + Riot ID -> { n: games together, w: your wins in them }
    const all = duoAll(), y = seasonNow() || new Date().getFullYear(), k = [duoMemo.k, deepVer, Object.keys(deep).length, y].join('/');
    if (frTogMemo.k === k) return frTogMemo.v;
    const from = new Date(y, 0, 1).getTime(), by = new Map(), add = (key, w) => { const s = by.get(key) || { n: 0, w: 0 }; s.n++; s.w += w ? 1 : 0; by.set(key, s); };
    for (const g of all) if (g.at >= from) for (const [u] of g.m) add(u, g.w);
    for (const g of myGames()) {
      if (g.at < from) continue;
      const m = g.ps[g.me];
      for (const p of g.ps) if (p !== m && p.t === m.t) { if (g.mode !== 'CLASSIC' && p.u) add(p.u, m.w); if (p.n) add('n:' + acctOf(p.n), m.w); }
    }
    frTogMemo.k = k;
    frTogMemo.v = by;
    return by;
  }
  const frTog = (x) => (x.u && frTogether().get(x.u)) || (!x.u && frTogether().get('n:' + acctOf(x.riot))) || null;
  function frFace(x) { // League's profile icon, or the name's first letter, with League's status dot
    const s = document.createElement('span');
    s.className = 'frface';
    if (x.dot) s.dataset.dot = x.dot;
    if (x.ic > 0 && ddVersion) s.append(Object.assign(document.createElement('img'), { src: `${DD}/cdn/${ddVersion}/img/profileicon/${x.ic}.png`, alt: '', loading: 'lazy' }));
    else s.dataset.i = (x.riot[0] || '?').toUpperCase();
    return s;
  }
  function frRing(t) { // the win rate together, its number inside (the FrMain board), coloured like the rank cards'
    const p = Math.round((100 * t.w) / t.n), s = document.createElement('span');
    s.className = 'frring';
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', `Won ${t.w} of ${t.n} together`);
    s.innerHTML = `<svg viewBox="0 0 38 38"><circle cx="19" cy="19" r="15.5"/><circle cx="19" cy="19" r="15.5" stroke-dasharray="${((p / 100) * 97.39).toFixed(1)} 97.39" transform="rotate(-90 19 19)" style="stroke: ${rateC(p)}"/><text x="19" y="23" text-anchor="middle">${p}%</text></svg>`;
    return s;
  }
  function renderProFriends() {
    const rows = client ? frRows().map((x) => ({ ...x, t: frTog(x) })).filter((x) => x.t).sort((a, b) => b.t.n - a.t.n || b.t.w - a.t.w || a.riot.localeCompare(b.riot)) : [];
    renderInvites();
    $('proFrNote').hidden = !!rows.length;
    $('proFrNote').textContent = client ? 'No friends on your team this season yet. Play a game with one and they show up here.' : 'The desktop app reads your games from League, so who you play with shows there.';
    const cur = proOther ? acctOf(proOther.n || '') : '', k = JSON.stringify([rows.map((x) => [x.riot, x.st, x.dot, x.ic, x.has, x.t]), cur, ddVersion]);
    if ($('proFrList').dataset.key === k) return;
    $('proFrList').dataset.key = k;
    $('proFrList').replaceChildren(...rows.map((x) => {
      const li = document.createElement('li'), go = document.createElement('button'), txt = document.createElement('span'), nm = document.createElement('span'), [name, tag] = x.riot.split('#');
      const pc = Math.round((100 * x.t.w) / x.t.n), games = plural(x.t.n, 'game') + ' together';
      li.className = 'fr';
      li.style.setProperty('--rc', rateC(pc)); // the face's ring in a small window
      if (cur && cur === acctOf(x.riot)) li.setAttribute('aria-current', 'true');
      go.type = 'button';
      go.className = 'frgo';
      go.title = [x.riot, x.st || (x.has === 2 ? 'Online in Premade' : 'Offline'), `${games}, ${pc}% won`].join(' · ');
      go.addEventListener('click', () => lookUp(x.riot));
      nm.className = 'frname';
      nm.append(Object.assign(document.createElement('b'), { textContent: name }), Object.assign(document.createElement('small'), { textContent: '#' + tag }));
      if (x.has) nm.append(Object.assign(document.createElement('img'), { src: 'icon-192.png', alt: 'Has Premade', className: 'frpm' }));
      txt.className = 'frtext';
      txt.append(nm, Object.assign(document.createElement('small'), { textContent: games }));
      go.append(frFace(x), txt);
      const acts = document.createElement('span'), more = document.createElement('details'), menu = document.createElement('div');
      acts.className = 'fracts';
      if (x.has) acts.append(Object.assign(document.createElement('button'), { type: 'button', className: 'btn small', textContent: 'Invite', onclick: () => frInvite(x.riot) }));
      more.className = 'cmore frmore';
      more.innerHTML = '<summary class="btn small"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></summary>';
      more.firstChild.setAttribute('aria-label', `More for ${name}`);
      menu.className = 'cmenu';
      if (x.has === 2 && !PHONE) menu.append(Object.assign(document.createElement('button'), { type: 'button', className: 'btn small', textContent: 'Control their PC', title: 'Ask to control their PC (Remote help)', onclick: () => { more.open = false; helpFriend(x.riot); } }));
      menu.append(Object.assign(document.createElement('button'), { type: 'button', className: 'btn small', textContent: 'Copy Riot ID', onclick: async () => { more.open = false; try { await navigator.clipboard.writeText(x.riot); notify(`Copied ${x.riot}.`, true); } catch { notify(x.riot, true); } } }));
      more.append(menu);
      acts.append(more);
      li.append(go, frRing(x.t), acts);
      return li;
    }));
  }
  // the column's size (What's new 220; Rayan, 24 Nov: "a click to show and a click to hide"): faces only, as in a smaller
  // window, or the whole list; the arrow at its top switches and Premade remembers it
  function frSlim(slim) {
    document.documentElement.classList.toggle('fr-slim', slim);
    $('proFrFold').title = slim ? 'Make the friends list bigger' : 'Make the friends list smaller';
    $('proFrFold').setAttribute('aria-label', $('proFrFold').title);
    if (opts.frSlim !== slim) { opts.frSlim = slim; saveOpts(); }
  }
  frSlim(opts.frSlim);
  $('proFrFold').addEventListener('click', () => frSlim(!opts.frSlim));
  function renderGroup() { if (!document.hidden) renderProFriends(); }
  async function groupTick() { // once a second
    friendsLoop();
    renderHide();
    if (!profView.hidden) renderProFriends(); else profileData();
    renderSquadPage();
  }

  // ---- your Discord server (Settings): with a webhook link (Discord's own way for an app to post in a channel), your
  // game results with any rank-up, and clips under 10 MB, post themselves there, straight from this PC
  const HOOK = /^https:\/\/(ptb\.|canary\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
  async function hookPost(content, file) { // file: [bytes, name]
    if (!HOOK.test(opts.hook)) return false;
    const f = new FormData();
    f.append('payload_json', JSON.stringify({ content, username: 'Premade', allowed_mentions: { parse: [] } }));
    if (file) f.append('files[0]', new Blob([file[0]], { type: 'video/webm' }), file[1]);
    try { return (await fetch(opts.hook, { method: 'POST', body: f })).ok; } catch { return false; }
  }
  function hookGame(g, lp, up) { // after a game: who won, as what, the score and LP
    const r = reports[g.id], p = r && r.players[r.me];
    if (!opts.hookGames || !(g.queue > 0) || (!p && !g.result)) return;
    hookPost([`**${myName || 'Player'}** ${(p ? p.win : g.result === 'Win') ? 'won' : 'lost'} ${QUEUES[g.queue] || 'a game'}${p ? ` as ${champName(p.champ)} · ${p.k}/${p.d}/${p.a} · score ${p.score}${p.badge ? ` (${p.badge})` : ''}` : ''}`,
      lp ? `${lp.delta < 0 ? '−' : '+'}${Math.abs(lp.delta)} LP: ${rankText({ tier: lp.tier, division: lp.div, leaguePoints: lp.lp })}` : '', up ? `Ranked up to ${up}!` : ''].filter(Boolean).join('\n'));
  }
  $('optHook').value = opts.hook;
  $('optHook').addEventListener('change', (e) => {
    const v = e.target.value.trim(), ok = !v || HOOK.test(v);
    $('hookNote').textContent = ok ? '' : 'That isn’t a Discord webhook link: those start with https://discord.com/api/webhooks/.';
    if (ok) { opts.hook = v; saveOpts(); }
  });
  $('hookTest').addEventListener('click', async () => {
    $('hookNote').textContent = !HOOK.test(opts.hook) ? 'Paste your webhook link first.' : 'Sending…';
    if (HOOK.test(opts.hook)) $('hookNote').textContent = (await hookPost(`${myName || 'Premade'}’s games and clips will post here.`)) ? 'Sent: have a look in your Discord channel.' : 'Discord didn’t take it. Check the link.';
  });

