  // ---- in the game: everyone's rank and recent games from the loading screen on (League's client knows who's in
  // it; once the game runs, League's game data adds the scoreboard), the objective timers and the gold difference
  let livePlayers = []; // from League's client: { puuid, name, champ (number), team }
  async function gameStart() {
    gfs = await lcuGet('/lol-gameflow/v1/session');
    const gd = (gfs && gfs.gameData) || {}, q = gd.queue || {};
    curGame = gd.gameId ? { id: gd.gameId, queue: q.id, mode: String(q.gameMode || gd.gameMode || ''), ranked: !!q.isRanked || q.id === 420 || q.id === 440, custom: !!gd.isCustomGame, result: '', tft: (q.gameMode || gd.gameMode) === 'TFT' } : null;
    const nameOf_ = (p) => (p.gameName ? `${p.gameName}#${p.tagLine || ''}` : String(p.summonerName || ''));
    livePlayers = [...(gd.teamOne || []).map((p) => [p, 'ORDER']), ...(gd.teamTwo || []).map((p) => [p, 'CHAOS'])]
      .filter(([p]) => p && typeof p === 'object').map(([p, team]) => ({ puuid: typeof p.puuid === 'string' ? p.puuid : '', name: nameOf_(p), champ: +p.championId || 0, team, pos: String(p.selectedPosition || '').toUpperCase() }));
    for (const p of livePlayers) scoutOf(p.puuid);
    if (!me0) loadMine(true);
    if (curGame && me0) planKeep(curGame.id, livePlayers);
  }
  const sameName = (a, b) => !!a && !!b && a.toLowerCase().split('#')[0] === b.toLowerCase().split('#')[0];
  // Lobby rank: each team's average rank in the queue being played (Flex in Flex, else Solo/Duo), from the players
  // whose rank is known, and the team favored when they're half a division or more apart. us, them: their ranks
  // ({ tier, division, leaguePoints }, null unranked); who: whose team us is, when it isn't yours
  function lobbyOf(us, them, who) {
    const mean = (l) => { const v = l.map(rkRating).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const a = mean(us), b = mean(them);
    if (a == null || b == null) return null;
    const d = Math.abs(a - b), n = Math.max(1, Math.round(d / 100)), fav = d < 50 ? 0 : a > b ? 1 : -1, A = who ? `${who}’s team` : 'your team', B = who ? 'the other team' : 'theirs';
    const by = a >= 2800 && b >= 2800 ? `${Math.round(d)} LP` : `${n} division${n === 1 ? '' : 's'}`, up = (t) => t[0].toUpperCase() + t.slice(1);
    return { us: ratingText(a), them: ratingText(b), fav, by,
      text: `Average rank: ${A} ${ratingText(a)}, ${B} ${ratingText(b)}. ${!fav ? 'Even teams.' : `${up(fav > 0 ? A : who ? B : 'their team')} is favored, by about ${by}.`}` };
  }
  const rkRating = (q) => (q && TIERS.includes(q.tier) ? rating([q.tier, q.division || '', q.leaguePoints | 0]) : null);
  function lobbyNow(rows) { // the game you're in, from scouting
    const k = curGame && curGame.queue === 440 ? 'RANKED_FLEX_SR' : 'RANKED_SOLO_5x5', q = (p) => { const s = p.puuid && scoutData.get(p.puuid); return s ? s.ranked[k] || null : null; };
    return lobbyOf(rows.filter((p) => p.ally).map(q), rows.filter((p) => !p.ally).map(q));
  }
  function liveList() {
    const team = mine.team || (me0 && (livePlayers.find((p) => p.puuid === me0.puuid) || {}).team) || 'ORDER';
    const rows = league && Array.isArray(league.players) && league.players.length
      ? league.players.map((q) => {
        const c = champOf(q.champ), m = livePlayers.find((p) => p.team === q.team && c && p.champ === +c.key) || livePlayers.find((p) => sameName(p.name, q.name)) || {};
        return { puuid: m.puuid || aliasPuuid.get(q.name) || '', name: q.name, champ: c ? +c.key : 0, team: q.team, pos: q.pos || m.pos, score: `${q.k}/${q.d}/${q.a} · level ${q.lvl}` };
      })
      : livePlayers.map((p) => (p.puuid ? p : { ...p, puuid: aliasPuuid.get(p.name) || '' }));
    return rows.map((p) => ({ ...p, ally: p.team === team, me: !!me0 && (p.puuid === me0.puuid || sameName(p.name, `${me0.gameName}#${me0.tagLine}`)) })).sort((a, b) => b.ally - a.ally);
  }
  // players League's client didn't name with a puuid: looked up by their Riot ID, once
  async function aliasTick() {
    for (const p of liveList()) {
      const [g, t] = p.name.split('#');
      if (p.puuid || !t || aliasPuuid.has(p.name)) continue;
      aliasPuuid.set(p.name, '');
      const r = await lcuGet(`/lol-summoner/v1/alias/lookup?gameName=${encodeURIComponent(g)}&tagLine=${encodeURIComponent(t)}`);
      if (r && typeof r.puuid === 'string') { aliasPuuid.set(p.name, r.puuid); scoutOf(r.puuid); }
    }
  }
  // Dragon at 5:00, then 5 minutes after each, Elder 6 minutes after a team's fourth (the soul) and after each Elder;
  // Baron at 20:00 and 6 minutes after each; an inhibitor 5 minutes after it fell. In seconds from now.
  function timers() {
    if (!league || !Array.isArray(league.events)) return [];
    const t = gameNow(), ev = league.events, last = (what) => ev.filter((e) => e.e === what).pop(), drakes = ev.filter((e) => e.e === 'dragon');
    const soul = drakes.find((e) => drakes.filter((x) => x.team === e.team && x.t <= e.t).length === 4), elder = last('elder'), baron = last('baron');
    const out = [elder || soul ? ['Elder', (elder || soul).t + 360 - t] : ['Dragon', (drakes.length ? drakes[drakes.length - 1].t + 300 : 300) - t], ['Baron', (baron ? baron.t + 360 : 1200) - t]];
    // the 2026 Rift (What's new 182): Voidgrubs once at 8:00 (gone at 14:45) and the Herald once at 15:00 (gone at 19:45)
    if (SR.test(league.mode)) for (const [n, e, at, gone] of [['Voidgrubs', 'grubs', 480, 885], ['Herald', 'herald', 900, 1185]]) if (t < gone && !last(e)) out.splice(out.length - 1, 0, [n, at - t]);
    const lane = (n) => ({ L: 'top', C: 'mid', R: 'bot' })[(/_T\d_([LCR])/.exec(n) || [])[1]] || '';
    for (const e of ev.filter((x) => x.e === 'inhib')) {
      const left = e.t + 300 - t, side = !mine.team ? (e.of === 'ORDER' ? 'Blue' : 'Red') : e.of === mine.team ? 'Your' : 'Their';
      if (left > 0 && !ev.some((b) => b.e === 'inhib-back' && b.name === e.name && b.t > e.t)) out.push([`${side} ${lane(e.name)} inhibitor`.replace('  ', ' '), left]);
    }
    return [...out, ...foeTimers()];
  }
  const clock = (s) => (s <= 0 ? 'up' : mmss(Math.ceil(s)));
  // ---- enemy timers (the Overlay page, In game): “Premade, mid flash”, “Premade, top ultimate” or “Premade,
  // their red” said in a game (heard as clips by voice are), or a tap on the phone remote, counts down their Flash,
  // their ultimate or their red or blue buff with the objective timers (the overlay, the Game page and the phone), for
  // everyone in the room in this game who has them on. By role, as the speech model knows no champion names: League's
  // positions, or the jungle pet. Flash takes 5 minutes and an ultimate Data Dragon's cooldown for its rank at their
  // level, less the haste in their items (Ionian Boots: Summoner Spell Haste); a buff is back 5 minutes after it's taken.
  // A tap on a running one takes it off. In the room: {t:'timer', g (the game's room), k, end (League's clock, s; 0: off)}.
  // What's new 183: every summoner spell (sp<id>:<champion>, Data Dragon's cooldown) and their runes from Riot's live
  // game (gameSpec): Cosmic Insight, Ultimate Hunter (its stacks guessed from their takedowns) and Transcendence; a click
  // on the overlay's enemy strip starts or stops one; each reaches Premade teammates in the game outside your room too,
  // through our server's game channel ({ t, g, k, end, by: who started it })
  // ponytail: Unsealed Spellbook's swaps aren't seen (League's game data doesn't show spells), so the strip keeps the spells they started with
  let foeT = { room: '', list: [] }; // list: { k: 'flash:Zed', 'sp14:Zed', 'r:Zed', 'red' or 'blue' (theirs), end, by }
  const SAY_ROLE = { top: 'TOP', jungle: 'JUNGLE', mid: 'MIDDLE', bot: 'BOTTOM', support: 'UTILITY' };
  const timerSays = () => [...(opts.foeTimers ? [...Object.keys(SAY_ROLE).flatMap((r) => [`premade ${r} flash`, `premade ${r} ultimate`]), 'premade their red', 'premade their blue'] : []), ...(opts.teamCall ? [...CALL_LANES.map((l) => `premade ${l} missing`), ...Object.keys(SHOTS)] : [])];
  const TIMER_K = /^(red|blue|(flash|r|sp\d{1,3}):[A-Za-z0-9]{1,30})$/;
  const timerName = (k) => { const [w, id] = k.split(':'); return id ? `${champName(id)} ${w === 'r' ? 'ultimate' : w === 'flash' ? 'Flash' : SPELLS[+w.slice(2)] || 'spell'}` : `Their ${k}`; };
  const foeTimers = () => (opts.foeTimers && league && foeT.room === league.room ? foeT.list.map((x) => [timerName(x.k), x.end - gameNow(), x.k]).filter(([, s]) => s > -10) : []); // “up” for 10 s
  function cooldown(k, own) { // in seconds, or 0 when it can't be timed (not on the other team, or their ultimate's cooldown not loaded yet); own: you (What's new 242)
    const [w, id] = k.split(':'), c = champOf(id), p = own || (c && (league.players || []).find((q) => q.team !== mine.team && q.champ === c.id)), tips = c && riotTips(c);
    if (!id) return 300;
    if (!p || !ddItems || (w === 'r' && !(tips && tips.r.length))) return 0;
    const haste = (f) => (p.items || []).reduce((n, [i]) => n + ((ddItems[i] || {})[f] || 0), 0), rn = runesOf(c);
    if (w !== 'r') { const base = w === 'flash' ? 300 : spellCd(+w.slice(2)); return base ? (base * 100) / (100 + haste('sh') + (rn.has(8347) ? 18 : 0)) : 0; } // Cosmic Insight: 18 summoner spell haste
    const rh = (rn.has(8106) ? 6 + 5 * Math.min(5, p.k + p.a) : 0) + (rn.has(8210) ? (p.lvl >= 8 ? 10 : p.lvl >= 5 ? 5 : 0) : 0); // Ultimate Hunter, Transcendence
    // ponytail: an ultimate's ranks at 6, 11 and 16; the few champions whose ultimate ranks otherwise get those ranks' cooldowns
    return (tips.r[Math.min(tips.r.length, p.lvl >= 16 ? 3 : p.lvl >= 11 ? 2 : 1) - 1] * 100) / (100 + haste('ah') + haste('uh') + rh);
  }
  function addTimer(g, k, end, by = '', chat) { // chat: the clock on the chat line that started it (What's new 262)
    if (foeT.room !== g) foeT = { room: g, list: [] };
    foeT.list = [...foeT.list.filter((x) => x.k !== k), ...(end > 0 ? [{ k, end, by, ...(chat >= 0 && { chat }) }] : [])];
    pushOverlay();
    pushRemote();
  }
  function startTimer(k, tap) {
    if (!league || !opts.foeTimers || !TIMER_K.test(k)) return;
    const was = foeT.room === league.room && foeT.list.find((x) => x.k === k);
    if (tap && was && was.by === 'auto' && was.end > gameNow()) for (const x of fl ? fl.lights : []) if (`flash:${x.foe}` === k && x.timer) x.off = true; // an auto Flash timer turned off: off on friends' strips too (What's new 242)
    const off = tap && foeTimers().some(([, s, x]) => x === k && s > 0), cd = off ? 0 : cooldown(k);
    if (!off && !cd) return notify(`Couldn’t time ${timerName(k)}${k.startsWith('r:') ? ': its cooldown isn’t loaded yet. Try again in a moment.' : '.'}`, true);
    const end = off ? 0 : Math.round(gameNow() + cd);
    addTimer(league.room, k, end);
    send({ t: 'timer', g: league.room, k, end });
    gameSend({ t: 'timer', g: league.room, k, end, by: myName });
    notify(off ? `${timerName(k)} timer off.` : `${timerName(k)}: ${clock(cd)}`, true);
  }
  function heardTimer(p) { // “premade mid flash”, or “premade mid missing” (sendCall)
    const [, role, what] = p.split(' '), pos = SAY_ROLE[role];
    if (SHOTS[p]) return sendShot(p.slice(8));
    if (what === 'missing') return sendCall(role);
    if (!pos) return startTimer(what);
    const id = pos === 'JUNGLE' ? theirJungler() : (champOf((liveList().find((x) => !x.ally && x.pos === pos) || {}).champ) || {}).id;
    if (!id) return notify(`Premade doesn’t know who’s ${role} on their team. Tap them on your phone remote instead.`, true);
    startTimer(`${what === 'flash' ? 'flash' : 'r'}:${id}`);
  }
  function timerTick() { // their items' haste and ultimates' cooldowns, ready before anyone asks
    gameTick();
    if (!opts.foeTimers || !league) return;
    itemsSoon();
    spellsSoon();
    for (const p of league.players || []) if (p.team !== mine.team && champOf(p.champ)) riotTips(champOf(p.champ));
  }
  // Riot's live game (What's new 183), for everyone's summoner spells and runes and the game channel: asked once a game
  // through our server's lookup (spectator-v5), again a minute later while Riot doesn't show it yet
  let gameSpec = { room: '', at: -Infinity, g: '', team: 0, plat: '', foes: new Map() }; // foes: champion key -> { spells, perks }
  function specTick() {
    if (!league || !SR.test(league.mode) || !me0 || !myPlat || !(opts.foeTimers || opts.teamCall)) return;
    if (gameSpec.room !== league.room) gameSpec = { room: league.room, at: -Infinity, g: '', team: 0, plat: myPlat, foes: new Map() };
    if (gameSpec.g || performance.now() - gameSpec.at < 60000) return;
    const s = gameSpec, u = me0.puuid;
    s.at = performance.now();
    riotGet(myPlat, `/lol/spectator/v5/active-games/by-summoner/${u}`).then((g) => {
      const ps = g && Array.isArray(g.participants) ? g.participants.filter(Boolean) : [], me = ps.find((x) => x.puuid === u);
      if (!me || gameSpec !== s) return;
      Object.assign(s, { g: String(g.gameId), team: me.teamId | 0 });
      for (const x of ps) if ((x.teamId | 0) !== s.team) s.foes.set(x.championId | 0, { spells: [x.spell1Id | 0, x.spell2Id | 0], perks: new Set(((x.perks || {}).perkIds || []).map(Number)) });
      pushOverlay();
    }).catch(() => {});
  }
  const runesOf = (c) => ((c && gameSpec.room === (league && league.room) && gameSpec.foes.get(+c.key)) || { perks: new Set() }).perks;
  // summoner spells' cooldowns from Data Dragon (summoner.json), by their key
  let ddSpells = null, ddSpellsAt = -Infinity;
  function spellsSoon() {
    if (ddSpells || !ddVersion || performance.now() - ddSpellsAt < 60000) return;
    ddSpellsAt = performance.now();
    fetch(`${DD}/cdn/${ddVersion}/data/en_US/summoner.json`).then((r) => r.json()).then((j) => { ddSpells = Object.fromEntries(Object.values(j.data || {}).map((x) => [+x.key, +(x.cooldown || [])[0] || 0])); }).catch(() => {});
  }
  const spellCd = (n) => (ddSpells && ddSpells[n]) || 0;
  // a summoner spell's id from its key as League's live data has it (app 1.52): SummonerSmitePlayerGanker is Smite,
  // SummonerTeleportUpgrade Teleport
  const spellId = (k) => +(Object.entries(SPELL_KEY).find(([, v]) => typeof k === 'string' && k.startsWith(v)) || [0])[0];
  // The enemy strip on the overlay (What's new 183): each of the other team's face, two summoner spells (Flash and the
  // rest from Riot's live game, Flash alone until then) and ultimate, with the time left on each one running and who
  // started it. [{ name, pic, spells: [{ k, icon, name, left (s), by }] }]
  function stripRows() {
    if (!opts.foeTimers || !league || !SR.test(league.mode) || !mine.team || !boardOk()) return null;
    const run = new Map(foeT.room === league.room ? foeT.list.map((x) => [x.k, x]) : []), t = gameNow();
    const rows = (league.players || []).filter((p) => p.team !== mine.team && champOf(p.champ)).slice(0, 5).map((p) => {
      const c = champOf(p.champ), sp = gameSpec.room === league.room && gameSpec.foes.get(+c.key), tips = riotTips(c), r = tips && tips.sheet.find((x) => x.key === 'R');
      const one = (k, icon, name) => { const x = run.get(k), left = x ? Math.max(0, Math.ceil(x.end - t)) : 0; return { k, icon, name, left, by: left && x.by ? String(x.by).slice(0, 1).toUpperCase() : '', ...(left && x.by === 'auto' && { auto: true }), ...(left && x.chat >= 0 && { chat: x.chat, who: String(x.by) }) }; }; // auto: Premade started it (What's new 230); chat: a chat ping (262)
      const live = Array.isArray(p.spells) && p.spells.map(spellId).filter(Boolean);
      return { name: c.name, pic: champImg(c.id), spells: [...(live && live.length === 2 ? live : sp ? sp.spells : [4]).filter((id) => spellPic(id)).map((id) => one(id === 4 ? `flash:${c.id}` : `sp${id}:${c.id}`, spellPic(id), SPELLS[id] || 'Spell')),
        ...(r && r.icon ? [one(`r:${c.id}`, r.icon, r.name)] : [])] };
    });
    return rows.length ? rows : null;
  }
  // The game channel (What's new 183): a socket to our server for this game and team, which lets in only players Riot's
  // live game shows there, so enemy timers and callouts reach Premade teammates outside your room. Messages that come
  // both ways (a friend also in your room) are told apart by their id or end.
  let gameWs = null, gameWsAt = -Infinity, gameWsKey = '';
  const gameSeen = new Set();
  function gameTick() {
    const want = !!league && !!gameSpec.g && gameSpec.room === league.room && !!me0 && (opts.foeTimers || opts.teamCall || coachWants()), key = want ? `${gameSpec.plat}:${gameSpec.g}:${gameSpec.team}` : '';
    specTick();
    if (gameWs && gameWsKey !== key) { try { gameWs.close(); } catch {} gameWs = null; }
    if (!want || gameWs || performance.now() - gameWsAt < 15000) return;
    gameWsAt = performance.now();
    gameWsKey = key;
    const ws = (gameWs = new WebSocket(`${serverUrl.replace(/^http/, 'ws')}/game?plat=${gameSpec.plat}&u=${encodeURIComponent(me0.puuid)}&g=${gameSpec.g}&team=${gameSpec.team}`));
    const beat = setInterval(() => { if (ws.readyState === 1) ws.send('{"type":"HEARTBEAT"}'); }, 30000);
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m && league && m.g === league.room) fromTeam(m, typeof m.by === 'string' ? m.by.slice(0, 20) : ''); };
    ws.onclose = () => { clearInterval(beat); if (gameWs === ws) gameWs = null; };
  }
  function gameSend(m) { if (gameWs && gameWs.readyState === 1) gameWs.send(JSON.stringify(m)); }
  function fromTeam(m, by) { // a timer or a callout from a teammate, in the room or through the game channel
    if (m.t === 'call' && m.coach && typeof m.id === 'string' && !gameSeen.has(m.id)) { gameSeen.add(m.id); return coachHeard(m.coach, m.u); } // the Squad coach (What's new 247)
    if (m.t === 'timer' && typeof m.k === 'string' && MINE_K.test(m.k)) return mateHeard(m.k.slice(3), m);
    if (m.t === 'timer' && typeof m.k === 'string' && TIMER_K.test(m.k) && Number.isFinite(m.end)) return addTimer(league.room, m.k, Math.min(7200, m.end), m.auto ? 'auto' : Number.isFinite(m.chat) && typeof m.by === 'string' ? m.by.slice(0, 20) : by, Number.isFinite(m.chat) ? Math.max(0, Math.min(7200, Math.round(m.chat))) : undefined); // a chat ping: who pinged it (What's new 262)
    if (m.t === 'call' && opts.teamCall && typeof m.shot === 'string' && SHOTS['premade ' + m.shot] && typeof m.id === 'string' && !gameSeen.has(m.id)) { gameSeen.add(m.id); return heardShot(m.shot, by, m.c); }
    if (m.t === 'call' && opts.teamCall && typeof m.id === 'string' && CALL_LANES.includes(m.lane) && !gameSeen.has(m.id)) { gameSeen.add(m.id); heardCall(m.lane, by); }
  }
  // Teammates' callouts (What's new 183): “Premade, mid missing” said in a game or tapped on the phone remote shows and is
  // read out on every Premade teammate's overlay in the game: “Kai: Zed missing from mid”. {t:'call', g, lane, id, by}
  const CALL_LANES = ['top', 'jungle', 'mid', 'bot'], CALL_POS = { top: ['TOP'], jungle: ['JUNGLE'], mid: ['MIDDLE'], bot: ['BOTTOM', 'UTILITY'] };
  function sendCall(lane) {
    if (!league || !opts.teamCall || !CALL_LANES.includes(lane)) return notify('Turn on Teammates’ callouts in Settings, Callouts first.', true);
    const m = { t: 'call', g: league.room, lane, id: id12(), by: myName };
    gameSeen.add(m.id);
    send(m);
    gameSend(m);
    notify(`Sent to your team: ${lane} missing`, true);
  }
  function heardCall(lane, by) {
    const who = (by || 'A teammate').slice(0, 20), foe = liveList().find((q) => !q.ally && CALL_POS[lane].includes(q.pos)), c = foe && champOf(foe.champ), where = lane === 'jungle' ? 'their jungle' : lane;
    sayCall(c ? `${who}: ${c.name} missing from ${where}` : `${who}: ${lane} missing`, 2, undefined, ['p:' + who.slice(0, 1).toUpperCase(), ...(c ? [foeFace(c.id)] : []), 's:missing', `w:missing ${lane}`]);
  }
  // Shotcaller phrases (What's new 242): “Premade, group mid”, “Premade, go Dragon”, “Premade, back off” or “Premade,
  // reset” puts your face, a sign and the words at the top of every Premade friend's overlay in the game for 5 s (yours
  // for 2 s), never read out loud. {t:'call', g, shot ('go dragon'), c (your champion), id, by}
  const SHOTS = { 'premade group top': ['Group top', 'pin'], 'premade group mid': ['Group mid', 'pin'], 'premade group bot': ['Group bot', 'pin'], 'premade go dragon': ['Go Dragon', 'flame'],
    'premade go herald': ['Go Herald', 'flame'], 'premade go baron': ['Go Baron', 'flame'], 'premade go void grubs': ['Go Voidgrubs', 'bug'], 'premade back off': ['Back off', 'back'], 'premade reset': ['Reset', 'home'] };
  function sendShot(shot) {
    if (!league || !opts.teamCall) return;
    const c = league.me && champOf(league.me.champ), m = { t: 'call', g: league.room, shot, c: c ? c.id : '', id: id12(), by: myName }, [words, sign] = SHOTS['premade ' + shot];
    gameSeen.add(m.id);
    send(m);
    gameSend(m);
    sayCall(`Sent: ${words}`, 3, 'shot', [myFace() || 'p:' + (myName || 'Y').slice(0, 1).toUpperCase(), 's:' + sign, 'w:' + words], false, 2000, true);
  }
  function heardShot(shot, by, id) {
    const who = (by || 'A teammate').slice(0, 20), c = typeof id === 'string' && champOf(id), mate = c && (league.players || []).some((p) => p.team === mine.team && p.champ === c.id), [words, sign] = SHOTS['premade ' + shot];
    sayCall(`${who}: ${words}`, 3, 'shot:' + who, [mate ? 'a:' + champImg(c.id) : 'p:' + who.slice(0, 1).toUpperCase(), 's:' + sign, 'w:' + words], false, 5000, true);
  }
  // Friends' rows on the strip (What's new 242): with Auto enemy Flash reading your screen, your Premade sends your own
  // Flash and ultimate times (your F key and R slot going dark, Data Dragon's cooldowns less your haste) to Premade
  // friends in the game every 10 s and when they change; each friend who sends gets a row under the enemies on your
  // strip, gone after 30 s of nothing. {t:'timer', g, k: 'me:<your champion>', f, r (League's clock, s; 0: up), end: 1}
  const MINE_K = /^me:[A-Za-z0-9]{1,30}$/;
  let mates = { room: '', map: new Map() }; // champion -> { f, r, at }
  function mateHeard(id, m) {
    if (mates.room !== league.room) mates = { room: league.room, map: new Map() };
    mates.map.set(id, { f: Math.min(7200, +m.f || 0), r: Math.min(7200, +m.r || 0), at: performance.now() });
    pushOverlay();
  }
  function mineTick() {
    const p = fl && fl.room === league.room && meIn(), c = p && champOf(p.champ);
    if (!c) return;
    riotTips(c);
    if (fl.f.ultAt && fl.ultSeen !== fl.f.ultAt && !p.dead) { const cd = cooldown(`r:${c.id}`, p); if (cd) fl.ultEnd = Math.round(gameNow() - (performance.now() - fl.f.ultAt) / 1000 + cd); }
    fl.ultSeen = fl.f.ultAt;
    const f = fl.mine ? Math.round(fl.mine + (cooldown(`flash:${c.id}`, p) || 300)) : 0, m = { t: 'timer', g: league.room, k: `me:${c.id}`, f, r: fl.ultEnd || 0, end: 1 }, key = `${f},${m.r}`;
    if (key === fl.sent && performance.now() - fl.sentAt < 10000) return;
    Object.assign(fl, { sent: key, sentAt: performance.now() });
    send(m);
    gameSend({ ...m, by: myName });
  }
  function mateRows() { // [{ name, pic, spells: [{ icon, name, left }] }]
    if (!opts.foeTimers || !league || mates.room !== league.room) return null;
    const t = gameNow(), now = performance.now(), left = (end) => Math.max(0, Math.ceil(end - t)), you = meIn();
    const rows = (league.players || []).filter((p) => p.team === mine.team && p !== you && champOf(p.champ)).map((p) => {
      const c = champOf(p.champ), x = mates.map.get(c.id), tips = x && now - x.at < 30000 && riotTips(c), r = tips && tips.sheet.find((q) => q.key === 'R');
      if (!x || now - x.at >= 30000) return null;
      const flash = !Array.isArray(p.spells) || p.spells.map(spellId).includes(4);
      return { name: c.name, pic: champImg(c.id), spells: [...(flash ? [{ icon: spellPic(4), name: 'Flash', left: left(x.f) }] : []), ...(r && r.icon ? [{ icon: r.icon, name: r.name, left: left(x.r) }] : [])] };
    }).filter(Boolean).slice(0, 4);
    return rows.length ? rows : null;
  }
