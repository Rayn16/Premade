  // ---- customs with friends (League, Proximity voice): the inhouse ladder and Fearless series. Each custom game you
  // play to the end (League's client says it's a custom game) is kept (lpc-customs, the last 500: its id, when it ended,
  // and each team's Riot IDs and champions, bots left out) and shared with the room, where everyone keeps the games
  // they didn't have: {t:'cg', g: [games]} to each newcomer and after a game. So the ladder is the same on every page.
  // ponytail: anyone in the room could send made-up games; fine among friends, signed results if strangers ever join
  let customs = load('lpc-customs', []);
  if (!Array.isArray(customs)) customs = [];
  const riotIdOk = (n) => typeof n === 'string' && n.length <= 40 && /^[^#]+#[^#]+$/.test(n);
  const sideOk = (t) => Array.isArray(t) && t.length >= 1 && t.length <= 5 && t.every((x) => Array.isArray(x) && riotIdOk(x[0]) && typeof x[1] === 'string' && /^[A-Za-z0-9]{0,30}$/.test(x[1]));
  function takeCustoms(list) { // true when any were new
    const all = new Map(customs.map((g) => [g.id, g]));
    for (const g of Array.isArray(list) ? list.slice(-500) : []) if (g && Number.isSafeInteger(g.id) && g.id > 0 && !all.has(g.id) && Number.isFinite(g.at) && sideOk(g.w) && sideOk(g.l)) all.set(g.id, { id: g.id, at: g.at, w: g.w, l: g.l });
    if (all.size === customs.length) return false;
    customs = [...all.values()].sort((a, b) => a.at - b.at).slice(-500);
    store.set('lpc-customs', JSON.stringify(customs));
    renderRoomGames(); // the ladder and the Fearless series
    return true;
  }
  function customDone() { // League says the game is over: a custom game's teams, its winners first (w)
    if (!curGame || !curGame.custom || !mine.team || !/^(Win|Lose)$/.test(league.result) || /^(PRACTICETOOL|CHERRY)$/.test(league.mode)) return;
    const won = league.result === 'Win' ? mine.team : mine.team === 'ORDER' ? 'CHAOS' : 'ORDER', side = (w) => (league.players || []).filter((p) => (p.team === won) === w && riotIdOk(p.name)).map((p) => [p.name, p.champ]);
    const g = { id: curGame.id, at: Date.now(), w: side(true), l: side(false) };
    if (takeCustoms([g])) send({ t: 'cg', g: [g] });
  }
  // the inhouse ladder: everyone's Elo in these games (1,000 to start, K 32, each team by its players' average) and record
  function inhouse() { // the ladder: Riot ID in lower case -> { name, r, w, l }
    const out = new Map(), of = ([n]) => { const k = n.toLowerCase(); if (!out.has(k)) out.set(k, { name: n, r: 1000, w: 0, l: 0 }); return out.get(k); };
    for (const g of customs) {
      const w = g.w.map(of), l = g.l.map(of), avg = (t) => t.reduce((n, p) => n + p.r, 0) / t.length, d = 32 / (1 + 10 ** ((avg(w) - avg(l)) / 400));
      for (const p of w) { p.r += d; p.w++; }
      for (const p of l) { p.r -= d; p.l++; }
    }
    return out;
  }
  const idOf = (s) => (s === slot ? (me0 && me0.gameName ? `${me0.gameName}#${me0.tagLine || ''}` : '') : ((slotted(s) || {}).lol || {}).n || ''); // a player's Riot ID, when they share it
  const ladderOf = (s) => { const e = idOf(s) && inhouse().get(idOf(s).toLowerCase()); return e ? e.r : null; };
  // Fearless series (Room games, the host starts and ends it): custom games where nobody picks a champion already played
  // in it, and champ select shows the ones used up. The host's 'me' carries it (fs: { n, at (when it began), on }); the
  // champions come from the custom games kept since.
  let fs = { n: 0, at: 0, on: false };
  function takeFs(f) {
    if (!f || typeof f !== 'object' || !Number.isInteger(f.n) || f.n <= fs.n || !Number.isFinite(f.at)) return;
    const was = fs.on;
    fs = { n: f.n, at: f.at, on: f.on === true };
    if (fs.on !== was) notify(fs.on ? 'A Fearless series started: nobody picks a champion already played in it.' : 'The Fearless series is over.', true);
    renderRoomGames();
  }
  const fsGames = () => (fs.on ? customs.filter((g) => g.at >= fs.at) : []);
  const usedUp = () => [...new Set(fsGames().flatMap((g) => [...g.w, ...g.l].map(([, c]) => c)))].filter((c) => champOf(c)); // Data Dragon ids
  function fsToggle() {
    if (!isHost()) return;
    takeFs({ n: fs.n + 1, at: Date.now(), on: !fs.on });
    send(meMsg());
  }
  function renderCustoms() {
    if (!peer || document.hidden) return;
    const rows = [...inhouse().values()].sort((a, b) => b.r - a.r).slice(0, 20);
    $('ladderList').replaceChildren(...(rows.length ? rows.map((e) => Object.assign(document.createElement('li'), { textContent: `${e.name.split('#')[0]}: ${Math.round(e.r)} · ${e.w}W ${e.l}L` }))
      : [Object.assign(document.createElement('li'), { className: 'hint', textContent: 'No custom games yet. Each one played to the end counts, for everyone in it with the desktop app.' })]));
  }

  // the MVP vote's counts as the host sends them: slot -> number
  const scoresOk = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => /^\d$/.test(k) && Number.isFinite(v)).map(([k, v]) => [k, Math.max(0, Math.round(v))]));

  // Mock draft: a tournament draft like Clash's (three bans each, three picks each, two more bans, two more picks), 30
  // seconds a turn, on the balanced teams or every other player. Anyone on the side whose turn it is can choose, and
  // the host chooses for a side nobody's on; a ban nobody makes is skipped, a pick nobody makes is a random champion.
  const DRAFT = 'BRBRBRBRRBBRRBRBRBBR', DRAFT_MS = 30000;
  const draftBan = (i) => i < 6 || (i >= 12 && i < 16);
  let draft = null, dv = null; // the host's draft; and the draft as this page shows it
  function startDraft() {
    if (!isHost()) return;
    ddragon().catch(() => {});
    const here = roomSlots(), t = teamsHere();
    draft = { n: Date.now(), blue: t ? t.a : here.filter((_, i) => i % 2 === 0), red: t ? t.b : here.filter((_, i) => i % 2), step: 0, acts: [], ends: performance.now() + DRAFT_MS };
    draftSay();
  }
  const draftSay = () => hostSay({ t: 'draft', n: draft.n, blue: draft.blue, red: draft.red, step: draft.step, acts: draft.acts, left: Math.max(0, draft.ends - performance.now()) });
  const sideOf = (d, i) => (DRAFT[i] === 'B' ? d.blue : d.red);
  const emptySide = (d, i) => !sideOf(d, i).some((s) => roomSlots().includes(s));
  function draftAct(from, step, c, force) { // the host: a ban or pick from a player on the side whose turn it is
    if (!draft || step !== draft.step || draft.step >= DRAFT.length) return;
    if (!force && !sideOf(draft, step).includes(from) && !(from === slot && emptySide(draft, step))) return;
    if (c && (!ddChamp[c] || ddChamp[c].id !== c || draft.acts.includes(c))) return;
    draft.acts.push(c);
    draft.step++;
    draft.ends = draft.step < DRAFT.length ? performance.now() + DRAFT_MS : 0;
    draftSay();
  }
  function draftTimeout() {
    if (!draft || draft.step >= DRAFT.length) return;
    const free = allChamps().map((c) => c.id).filter((id) => !draft.acts.includes(id));
    draftAct(slot, draft.step, draftBan(draft.step) || !free.length ? '' : free[Math.floor(Math.random() * free.length)], true);
  }
  const myTurn = () => !!dv && !dv.over && dv.step < DRAFT.length && (sideOf(dv, dv.step).includes(slot) || (isHost() && emptySide(dv, dv.step)));
  function draftPick(c) {
    if (!myTurn() || dv.acts.includes(c)) return;
    const m = { t: 'draftA', n: dv.n, step: dv.step, c };
    if (isHost()) gameMsg(slot, m); else sendOnce(m);
  }

  // Room awards after each game with friends in voice, from talk time and League's scoreboard (desktop app). g: the game
  // as gameCheck kept it, with board, the scoreboard's last look.
  function roomAwards(g) {
    const all = [g.me, ...g.players].map((e) => {
      const b = g.board && e.champ ? g.board.find((x) => x.champ === e.champ && (!e.team || x.team === e.team)) : null;
      return { name: e.name, talk: e.talk || 0, ...(b && { k: b.k | 0, d: b.d | 0, a: b.a | 0, cs: b.cs | 0 }) };
    });
    if (all.length < 2) return [];
    const out = [], scored = all.filter((e) => Number.isInteger(e.k)), top = (l, f) => l.reduce((x, y) => (f(y) > f(x) ? y : x));
    const kda = (e) => (e.k + e.a) / Math.max(1, e.d), loud = top(all, (e) => e.talk), quiet = top(all, (e) => -e.talk), mid = all.map((e) => e.talk).sort((a, b) => a - b)[Math.floor((all.length - 1) / 2)];
    const carry = scored.filter((e) => e !== loud && e.talk <= mid).sort((x, y) => kda(y) - kda(x))[0];
    if (loud.talk >= 30) out.push(['Chatterbox', loud.name, `${mmss(loud.talk)} of talking`]);
    if (carry && kda(carry) >= 3) out.push(['Silent carry', carry.name, `${carry.k}/${carry.d}/${carry.a} with only ${mmss(carry.talk)} of talking`]);
    else if (all.length >= 3 && quiet !== loud) out.push(['Quiet one', quiet.name, quiet.talk < 1 ? 'didn’t say a word' : `only ${mmss(quiet.talk)} of talking`]);
    if (scored.length >= 2) {
      const play = top(scored, (e) => e.k + e.a), safe = top(scored, (e) => e.k + e.a - 100 * e.d), farm = top(scored, (e) => e.cs);
      if (play.k + play.a >= 5) out.push(['Playmaker', play.name, `${play.k + play.a} kills and assists`]);
      if (g.ms >= 600000 && safe.d <= 3) out.push(['Survivor', safe.name, safe.d ? `died only ${['once', 'twice', 'three times'][safe.d - 1]}` : 'never died']);
      if (farm.cs >= 50) out.push(['Farmer', farm.name, `${farm.cs} CS`]);
    }
    return out;
  }
  function awardEl([title, name, why]) { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = title; li.append(b, ` ${name}: ${why}`); return li; }

  // MVP vote: after a game with friends in voice (5 minutes or more, on the host's page) or when the host asks, everyone
  // votes for the MVP, not themselves, for a minute or until all have voted. Most votes wins (a tie is drawn by lot),
  // and the winner wears a crown on their card until the next vote.
  const MVP_MS = 60000;
  let vote = null, vv = null; // the host's vote, with everyone's; and the vote as this page shows it
  function startVote(c) {
    if (!isHost() || vote || c.length < 2) return;
    vote = { n: Date.now(), c, voters: roomSlots(), votes: new Map(), ends: performance.now() + MVP_MS };
    hostSay({ t: 'mvp', n: vote.n, c, left: MVP_MS });
  }
  function voteCheck() { // the host: the result once everyone voted or time's up
    if (!vote || (performance.now() < vote.ends && !vote.voters.filter((s) => roomSlots().includes(s)).every((s) => vote.votes.has(s)))) return;
    const counts = {};
    for (const v of vote.votes.values()) counts[v] = (counts[v] || 0) + 1;
    const top = Math.max(0, ...Object.values(counts)), [w = -1] = shuffled(Object.keys(counts).filter((k) => counts[k] === top).map(Number));
    const n = vote.n;
    vote = null;
    if (w >= 0) { mv = { n: nextN(mv.n), s: w, name: w === slot ? myName || `Player ${slot + 1}` : nameOf(slotted(w) || { slot: w }) }; mvBy = slot; }
    hostSay({ t: 'mvpR', n, w, counts });
    send(meMsg());
    render();
  }
  function takeMvp(v, from) {
    if (!v || typeof v !== 'object' || !Number.isInteger(v.n) || v.n < 1 || (v.n <= mv.n && from === mvBy) || !Number.isInteger(v.s) || typeof v.name !== 'string') return;
    mvBy = from;
    mv = { n: v.n, s: v.s, name: v.name.slice(0, 24) };
    render();
  }
  const crowned = (p) => mv.n > 0 && mv.s === p.slot && mv.name === nameOf(p);
  function mvpVote(s) {
    if (!vv || vv.over || vv.mine >= 0 || s === slot) return;
    vv.mine = s;
    const m = { t: 'mvpV', n: vv.n, v: s };
    if (isHost()) gameMsg(slot, m); else sendOnce(m);
    renderMvp();
  }
  function renderMvp() {
    $('mvpBox').hidden = !vv;
    if (!vv) return;
    const left = Math.max(0, Math.ceil((vv.ends - performance.now()) / 1000)), box = $('mvpOpts'), votes = (s) => vv.counts[s] || 0, you = (s) => (s === slot ? 'You' : slotName(s));
    $('mvpHead').textContent = vv.over === 'left' ? 'The host left, so the vote ended.'
      : vv.over ? (vv.w < 0 ? 'Nobody voted, so there’s no MVP this time.' : `MVP of the last game: ${you(vv.w)}, with ${votes(vv.w)} vote${votes(vv.w) === 1 ? '' : 's'}. ${vv.w === slot ? 'You wear' : `${slotName(vv.w)} wears`} the crown next game.`)
      : `Vote for the MVP of the last game: ${left} s left.${vv.mine >= 0 ? ` You voted for ${slotName(vv.mine)}.` : ''}`;
    if (box.dataset.n !== String(vv.n)) {
      box.dataset.n = vv.n;
      box.replaceChildren(...vv.c.filter((s) => s !== slot).map((s) => { const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn' }); b.dataset.slot = s; b.addEventListener('click', () => mvpVote(s)); return b; }));
    }
    for (const b of box.children) {
      const s = +b.dataset.slot;
      b.textContent = slotName(s) + (vv.over && votes(s) ? ` · ${votes(s)} vote${votes(s) === 1 ? '' : 's'}` : '');
      b.disabled = !!vv.over || vv.mine >= 0;
      b.dataset.s = vv.over ? (s === vv.w ? 'right' : '') : vv.mine === s ? 'picked' : '';
    }
    box.hidden = vv.over === 'left';
    $('mvpClose').hidden = !vv.over;
  }

  function renderRoomGames() {
    if (!peer || document.hidden) return;
    const host = isHost(), n = roomSlots().length;
    for (const id of ['rolesBtn', 'bestBtn', 'draftBtn']) $(id).disabled = !host;
    $('teamsBtn').disabled = $('mvpBtn').disabled = !host || n < 2 || !!vote;
    $('fsBtn').disabled = !host || (n < 2 && !fs.on);
    $('fsBtn').textContent = fs.on ? 'End the Fearless series' : 'Fearless series';
    $('gamesNote').textContent = !host ? 'The host starts these.' : n < 2 ? 'Room games are for friends in the room: invite some first.' : '';
    $('fsBox').hidden = !fs.on;
    if (fs.on) {
      const used = usedUp();
      $('fsHead').textContent = `Fearless series: game ${fsGames().length + 1}. ${used.length ? `Used up, so nobody picks them again: ${used.length} champion${used.length > 1 ? 's' : ''}.` : 'No champions used up yet.'}`;
      $('fsUsed').replaceChildren(...used.map((c) => Object.assign(new Image(), { src: champImg(c), alt: champName(c), title: champName(c) })));
    }
    renderCustoms();
    renderTeams();
    renderRoles();
    renderDraft();
    renderMvp();
    const g = games[0], on = !!g && g.room === room && Array.isArray(g.awards) && g.awards.length > 0 && Date.now() - g.at - g.ms < 3600e3;
    $('awardsBox').hidden = !on;
    if (on && $('awardsList').dataset.at !== String(g.at)) { $('awardsList').dataset.at = g.at; $('awardsList').replaceChildren(...g.awards.map(awardEl)); }
  }
  function renderTeams() {
    const t = teamsHere();
    $('teamsBox').hidden = !t;
    if (!t) return;
    $('teamsBox').replaceChildren(...[t.a, t.b].map((l, i) => {
      const div = document.createElement('div'), h = document.createElement('h3'), ul = document.createElement('ul'), rs = l.map((s) => (teams.l ? ladderOf(s) : rating(rkOf(s)))).filter((r) => r != null);
      const avg = rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : 0;
      h.className = 'ph';
      h.textContent = `Team ${i + 1}${rs.length ? ` · about ${teams.l ? `${Math.round(avg)} on the ladder` : ratingText(avg)}` : ''}`;
      ul.className = 'plain';
      ul.append(...l.map((s) => {
        const rk = rkOf(s), r = ladderOf(s), li = document.createElement('li');
        if (teams.l) li.append(`${slotName(s)}: ${r != null ? `${Math.round(r)} on the ladder` : 'not on the ladder yet'}`);
        else li.append(emblem(rk && rk[0]), `${slotName(s)}: ${rk ? rankText({ tier: rk[0], division: rk[1], leaguePoints: rk[2] }) : 'rank not known'}`);
        return li;
      }));
      div.append(h, ul);
      return div;
    }));
  }
  function renderRoles() {
    const here = roomSlots().filter((s) => roles.map[s]), r = roles.map[slot];
    $('rolesBox').hidden = !here.length;
    if (!here.length) return;
    $('rolesMine').textContent = r ? `Your role: ${POS[r]}.${roles.b ? ' Best roles: from everyone’s wins in each role lately.' : ''}` : 'You joined after the roles were handed out.';
    $('rolesList').replaceChildren(...here.map((s) => Object.assign(document.createElement('li'), { textContent: `${slotName(s)}: ${POS[roles.map[s]]}${roles.b ? ` (${roleRecord(s, roles.map[s])})` : ''}` })));
    $('rolesSet').hidden = !canSetRole();
  }
  let gridOf = 0; // how many champions the draft's grid was made with
  function renderDraft() {
    $('draftBox').hidden = !dv;
    if (!dv) return;
    const done = dv.step >= DRAFT.length, turn = myTurn(), left = Math.max(0, Math.ceil((dv.ends - performance.now()) / 1000)), cs = allChamps();
    $('draftHead').textContent = dv.over ? (dv.over === 'left' ? 'The host left, so the draft ended.' : 'The host ended the draft.') : done ? 'Draft done.'
      : `${DRAFT[dv.step] === 'B' ? 'Blue' : 'Red'} side ${draftBan(dv.step) ? 'bans' : 'picks'}: ${left} s left.${turn ? ' Your turn: choose below.' : ''}`;
    $('draftBoard').replaceChildren(...['B', 'R'].map((side) => {
      const div = document.createElement('div'), h = document.createElement('h3'), steps = [...DRAFT].map((x, i) => (x === side ? i : -1)).filter((i) => i >= 0);
      h.className = 'ph';
      h.textContent = `${side === 'B' ? 'Blue' : 'Red'} side: ${(side === 'B' ? dv.blue : dv.red).map(slotName).join(', ') || 'nobody'}`;
      const row = (label, list) => { const r = document.createElement('div'); r.className = 'draftrow'; r.append(Object.assign(document.createElement('span'), { className: 'hint', textContent: label }), ...list.map(draftCell)); return r; };
      div.append(h, row('Bans', steps.filter(draftBan)), row('Picks', steps.filter((i) => !draftBan(i))));
      return div;
    }));
    if (gridOf !== cs.length) {
      gridOf = cs.length;
      $('draftGrid').replaceChildren(...cs.map((c) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'champbtn';
        b.dataset.c = c.id;
        b.title = c.name;
        b.innerHTML = '<img alt=""><span></span>';
        b.firstChild.src = champPic(c.id);
        b.lastChild.textContent = c.name;
        b.addEventListener('click', () => draftPick(c.id));
        return b;
      }));
    }
    const find = $('draftFind').value.trim().toLowerCase();
    for (const b of $('draftGrid').children) {
      const taken = dv.acts.includes(b.dataset.c);
      b.disabled = !turn || taken;
      b.dataset.taken = taken ? '1' : '';
      b.hidden = !!find && !b.title.toLowerCase().includes(find);
    }
    $('draftPicker').hidden = done || dv.over;
    renderMdHelp(done);
    $('draftAgain').hidden = !isHost();
    $('draftStop').textContent = isHost() && draft && !done ? 'End the draft' : 'Close';
  }
  // the pick helper in a Mock draft (What's new 190): each player on a side sees the top 3 for their side (champion, a
  // word, their lane and team as pictures) and every champion's score on its square, for one role: Role roulette's or
  // Best roles' for you, else the first one your side still needs (roles guessed from its picks), or the one picked
  let mdRole = '';
  function renderMdHelp(done) {
    const side = done || dv.over ? '' : dv.blue.includes(slot) ? 'B' : dv.red.includes(slot) ? 'R' : '', t = tiers(), sq = [...$('draftGrid').children];
    if (side && !t) riotCheck(); // our server's high elo games, asked once a minute at most
    $('mdHelp').hidden = !side || !t || !t.n;
    if ($('mdHelp').hidden) { for (const b of sq) b.querySelector('.dsc')?.remove(); $('mdHelp').dataset.key = ''; return; }
    const num = (id) => +((champOf(id) || {}).key) || 0, acts = dv.acts.slice(0, dv.step);
    const team = (S) => { const ps = acts.map((c, i) => (DRAFT[i] === S && !draftBan(i) ? { c: num(c), pos: '' } : null)).filter((p) => p && p.c), r = rolesOf(ps); return ps.map((p) => ({ ...p, role: r.get(p.c) || '', hover: false })); };
    const d = advFill({ try: true, us: team(side), them: team(side === 'B' ? 'R' : 'B'), bans: acts.map(num).filter(Boolean) });
    const mine = roles.map && POS[roles.map[slot]] ? roles.map[slot] : '', role = mdRole || mine || Object.keys(POS).find((r) => !d.us.some((p) => p.role === r)) || 'MIDDLE', pool = advPool(role, d, '');
    const key = JSON.stringify([side, role, dv.step, ddVersion, pool.map((x) => [x.id, x.s.toFixed(1), x.off])]);
    if ($('mdHelp').dataset.key === key) return;
    $('mdHelp').dataset.key = key;
    $('mdHead').textContent = `Top 3 for ${side === 'B' ? 'blue' : 'red'} side, ${POS[role]}`;
    for (const b of $('mdRoles').children) b.setAttribute('aria-selected', String(b.dataset.role === role));
    const lane = d.them.some((p) => p.c > 0 && (DUO[role] ? !!DUO[p.role] : p.role === role)), id = (c) => (champOf(c) || {}).id;
    $('mdRows').replaceChildren(...pool.filter((x) => !x.off).slice(0, 3).map((x) => topRow(x, d, role, { compact: true, click: () => draftPick(id(x.id)) })));
    $('mdNote').textContent = `${lane ? '' : `Their ${POS[role].toLowerCase()} isn’t picked yet, so the lane pictures wait. `}The number on each square is how it does in this draft for your side.`;
    const by = new Map(pool.map((x) => [id(x.id), x.s]));
    for (const b of sq) { b.querySelector('.dsc')?.remove(); if (by.has(b.dataset.c)) b.append(advBadge(by.get(b.dataset.c))); }
  }
  $('mdRoles').addEventListener('click', (e) => { const b = e.target.closest('[data-role]'); if (b) { mdRole = b.dataset.role; renderDraft(); } });
  function draftCell(i) {
    const c = dv.acts[i], el = document.createElement('span');
    el.className = 'draftcell';
    if (i === dv.step && !dv.over) el.dataset.now = '1';
    const name = (t) => Object.assign(document.createElement('span'), { textContent: t, title: t });
    if (i < dv.step && c) { const img = document.createElement('img'); img.alt = ''; img.src = champPic(c); el.append(img, name(champName(c))); }
    else if (i < dv.step) el.append(name('No ban'));
    return el;
  }
  $('teamsBtn').addEventListener('click', balance);
  $('fsBtn').addEventListener('click', () => { if (!fs.on || confirm('End the Fearless series? Every champion can be picked again.')) fsToggle(); });
  $('rolesBtn').addEventListener('click', spinRoles);
  $('bestBtn').addEventListener('click', bestRoles);
  $('rolesSet').addEventListener('click', setRole);
  $('draftBtn').addEventListener('click', startDraft);
  $('draftAgain').addEventListener('click', startDraft);
  $('draftStop').addEventListener('click', () => {
    if (isHost() && draft) { const { n, step } = draft; draft = null; if (step < DRAFT.length) hostSay({ t: 'draftEnd', n }); }
    dv = null;
    renderDraft();
  });
  $('draftFind').addEventListener('input', renderDraft);
  $('mvpBtn').addEventListener('click', () => startVote(roomSlots()));
  $('mvpClose').addEventListener('click', () => { vv = null; renderMvp(); });
  function gamesTick() {
    const now = performance.now();
    if (isHost()) { voteCheck(); if (draft && draft.ends && now >= draft.ends) draftTimeout(); }
    // nothing came from the host on time: the host left, so it ends here
    if (dv && !dv.over && !draft && dv.step < DRAFT.length && now > dv.ends + 5000) dv.over = 'left';
    if (vv && !vv.over && !vote && now > vv.ends + 5000) vv.over = 'left';
    renderRoomGames();
  }
  function resetGames() { teams = { n: 0, a: [], b: [] }; roles = { n: 0, map: {} }; draft = dv = vote = vv = null; mv = { n: 0, s: -1, name: '' }; mvBy = -1; }

