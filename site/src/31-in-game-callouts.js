  // ---- power spikes (the Overlay page, Callouts): the other team reaching level 6, 11 or 16 (their ultimate's
  // ranks) or finishing an item, from League's scoreboard (what Tab shows), on the line at the top: “Zed is level 6”,
  // “Jinx finished Infinity Edge”. What they had when Premade first saw them isn't news.
  let spk = { room: '', seen: new Map() }; // their name -> { lvl, items: their finished items }
  function spikeTick() {
    if (!opts.spikeCall || !callsOn()) return;
    itemsSoon();
    if (!ddItems) return;
    if (spk.room !== league.room) spk = { room: league.room, seen: new Map() };
    for (const p of league.players || []) {
      if (p.team === mine.team || !champOf(p.champ)) continue;
      const was = spk.seen.get(p.name), done = (p.items || []).map(([i]) => i).filter((i) => ddItems[i] && ddItems[i].done), lvl = was && [16, 11, 6].find((l) => was.lvl < l && p.lvl >= l);
      spk.seen.set(p.name, { lvl: p.lvl, items: done });
      if (!was) continue;
      if (lvl) sayCall(`${champName(p.champ)} is level ${lvl}`, 1, undefined, [champImg(p.champ), String(lvl)]);
      for (const i of done) if (!was.items.includes(i)) sayCall(`${champName(p.champ)} finished ${ddItems[i].name}`, 1, undefined, [champImg(p.champ), itemPic(i)]);
    }
  }
  // Dragons and Baron on the line at the top, with callouts on: soul point (a team on 3 dragons, while neither has its
  // soul) and a team's Baron or Elder buff ending in 30 s (180 s and 150 s after the take), once each a game
  let objSaid = { room: '', set: new Set() };
  function objTick() {
    if (!callsOn() || !mine.team || !Array.isArray(league.events)) return;
    if (objSaid.room !== league.room) objSaid = { room: league.room, set: new Set() };
    const ev = league.events, t = gameNow(), say = (k, text) => { if (!objSaid.set.has(k)) { objSaid.set.add(k); sayCall(text, 1); } };
    const drakes = (ours) => ev.filter((e) => e.e === 'dragon' && (e.team === mine.team) === ours).length;
    // with the soul's element (What's new 182): the third dragon's, from League's game data; a red ring when it's theirs
    const SOULS = { Water: 'Ocean', Fire: 'Infernal', Earth: 'Mountain', Air: 'Cloud', Hextech: 'Hextech', Chemtech: 'Chemtech' }, el = SOULS[(ev.filter((e) => e.e === 'dragon')[2] || {}).type] || '';
    if (drakes(true) < 4 && drakes(false) < 4) for (const ours of [true, false]) if (drakes(ours) === 3 && !objSaid.set.has(`soul${ours}`)) { objSaid.set.add(`soul${ours}`); sayCall(`${ours ? 'You’re' : 'They’re'} on ${el ? el + ' ' : ''}soul point`, 1, undefined, [ours ? 's:drop' : 's!:drop', `w:${el ? el + ' ' : ''}soul point`]); }
    for (const [what, s, name] of [['baron', 180, 'Baron'], ['elder', 150, 'Elder']]) {
      for (const e of ev.filter((x) => x.e === what && x.team)) { const left = e.t + s - t; if (left > 0 && left <= 30) say(`${what}${e.t}`, `${e.team === mine.team ? 'Your' : 'Their'} ${name} ends in 0:30`); }
    }
  }
  // The fight check (What's new 243): a minute before Dragon, the Herald and Baron, the line at the top for 8 s: “Dragon in
  // 1:00. Ults 2 of 5 up, their Flash 2 of 5 down”. Ults: the green dots League shows above your 4 teammates' portraits
  // (read once a second from your share, 28% of the minimap's size above its square; a dot counts as changed after 2
  // readings in a row) and your own R slot (ready = bright); left out till someone on your team is level 6, and while
  // no dot has shown green this game (no portraits on your HUD). Their Flash: Flash timers running on your strip.
  // ponytail: the dots' and R's spots are where Rayan's HUD puts them (HUD scale 100%); other HUD scales need their own
  const DOTS = [0.165, 0.405, 0.645, 0.885], DOT_Y = -0.285, R_SLOT = [315 / 640, 331 / 360, 9 / 640, 9 / 360];
  const fightOn = () => !!(opts.fightCheck && league && SR.test(league.mode) && mine.team && boardOk());
  let fight = { room: '', dots: [0, 0, 0, 0], pend: [0, 0, 0, 0], green: false, r: null, said: new Set() };
  function readDots(s, src, w, h) {
    if (fight.room !== league.room) fight = { room: league.room, dots: [0, 0, 0, 0], pend: [0, 0, 0, 0], green: false, r: null, said: new Set() };
    if (!s.dsq || (s.dn = (s.dn || 0) + 1) % 5 === 0) s.dsq = s.sq || CameraBox.locateMinimap(cctx, src, w, h); // every 5 s, as the minimap reader does
    const sq = s.dsq;
    if (!sq) return;
    const top = Math.max(0, Math.round(sq.y + DOT_Y * sq.s) - 1), rx = Math.round(R_SLOT[0] * w), ry = Math.round(R_SLOT[1] * h), rw = Math.max(1, Math.round(R_SLOT[2] * w)), rh = Math.max(1, Math.round(R_SLOT[3] * h));
    cctx.canvas.width = sq.s; cctx.canvas.height = 3;
    cctx.drawImage(src, sq.x, top, sq.s, 3, 0, 0, sq.s, 3);
    const px = cctx.getImageData(0, 0, sq.s, 3).data;
    DOTS.forEach((f, i) => { // 3x3 around the dot: green when ready
      let r = 0, g = 0, b = 0;
      const x = Math.round(f * sq.s);
      for (let y = 0; y < 3; y++) for (let dx = -1; dx <= 1; dx++) { const p = (y * sq.s + Math.min(sq.s - 1, Math.max(0, x + dx))) * 4; r += px[p]; g += px[p + 1]; b += px[p + 2]; }
      const up = g / 9 > 100 && g - r > 540 && g - b > 135 ? 1 : 0;
      if (up === fight.dots[i]) fight.pend[i] = 0; else if (++fight.pend[i] >= 2) { fight.dots[i] = up; fight.pend[i] = 0; }
      if (fight.dots[i]) fight.green = true;
    });
    cctx.canvas.width = rw; cctx.canvas.height = rh;
    cctx.drawImage(src, rx, ry, rw, rh, 0, 0, rw, rh);
    const q = cctx.getImageData(0, 0, rw, rh).data;
    let l = 0;
    for (let i = 0; i < q.length; i += 4) l += q[i] * 0.299 + q[i + 1] * 0.587 + q[i + 2] * 0.114;
    fight.r = l / (rw * rh) >= 95; // ready ~120, its cooldown shade 60-80 (flash-finder.js)
  }
  function fightLine(name) { // “Dragon in 1:00. Ults 2 of 5 up, their Flash 2 of 5 down”
    const ps = league.players || [], ours = ps.filter((p) => p.team === mine.team), theirs = ps.filter((p) => p.team !== mine.team && champOf(p.champ)), you = meIn();
    const parts = [];
    if (fight.room === league.room && fight.green && ours.some((p) => p.lvl >= 6)) parts.push(`Ults ${fight.dots.reduce((a, b) => a + b, 0) + (fight.r && you && !you.dead && !(league.me && league.me.dead) && you.lvl >= 6 ? 1 : 0)} of ${Math.max(ours.length, 1)} up`);
    if (opts.foeTimers && theirs.length) parts.push(`their Flash ${new Set(foeTimers().filter(([, s, k]) => s > 0 && /^flash:/.test(k || '')).map(([, , k]) => k)).size} of ${theirs.length} down`);
    return `${name} in 1:00.${parts.length ? ' ' + parts.join(', ') : ''}`;
  }
  function fightTick() {
    if (!fightOn() || !Array.isArray(league.events)) return;
    if (fight.room !== league.room) fight = { room: league.room, dots: [0, 0, 0, 0], pend: [0, 0, 0, 0], green: false, r: null, said: new Set() };
    const t = gameNow();
    for (const [n, left] of timers()) {
      const k = `${n}${Math.round(t + left)}`;
      if (!/^(Dragon|Herald|Baron)$/.test(n) || left > 60 || left <= 50 || fight.said.has(k)) continue;
      fight.said.add(k);
      const text = fightLine(n), shown = planWords(n, text); // the Game plan's words shown, never said (What's new 245)
      coachUlt(n, text); // What's new 246
      sayCall(text, 1, 'fight', [n === 'Herald' ? 's:bug' : 's:flame', 'w:' + shown.charAt(0).toUpperCase() + shown.slice(1)], false, 8000);
    }
  }
  // Objective windows and Voidgrubs and Herald (What's new 182): their jungler dying with Dragon, Voidgrubs, Herald or
  // Baron up or coming before they're back: "Vi dead for 40 seconds. Dragon is up." (I'm new adds "Take it."); and
  // Voidgrubs and the Herald 30 s before they spawn
  let objw = { room: '', d: -1, said: new Set() };
  function windowTick() {
    if (!objOn() || !mine.team || !Array.isArray(league.events)) return;
    if (objw.room !== league.room) objw = { room: league.room, d: -1, said: new Set() };
    const c = champOf(theirJungler()), p = c && (league.players || []).find((q) => q.team !== mine.team && q.champ === c.id), t = gameNow(), tm = timers();
    if (opts.objCall && p) {
      const died = objw.d >= 0 && p.d > objw.d, wait = p.respawn > 0 ? p.respawn : deadFor(p.lvl, t);
      objw.d = p.d;
      const [n, left] = (died && tm.find(([x, l]) => /^(Dragon|Elder|Voidgrubs|Herald|Baron)$/.test(x) && l <= wait)) || [];
      if (n) {
        const up = left <= 0, sign = n === 'Voidgrubs' ? 's:bug' : 's:flame';
        sayCall(`${c.name} dead for ${Math.round(wait)} seconds. ${up ? `${n} ${n === 'Voidgrubs' ? 'are' : 'is'} up.` : `${n} in ${Math.round(left)} seconds.`}${opts.coachNew ? ' Take it.' : ''}`, 2, undefined,
          ['d:' + champImg(c.id), 's:clock', 'w:' + mmss(Math.round(wait)), sign, `w:${n} ${up ? 'up' : 'in ' + mmss(Math.round(left))}`]);
      }
    }
    if (opts.grubCall) for (const [n, left] of tm) if (/^(Voidgrubs|Herald)$/.test(n) && left <= 30 && left > 24 && !objw.said.has(n)) { objw.said.add(n); sayCall(`${n} in 30 seconds`, 1, undefined, [n === 'Voidgrubs' ? 's:bug' : 's:clock', `w:${n} in 0:30`]); }
  }
  // ---- the coach (the Overlay page, Callouts): a tip now and then on the line at the top, from League's game
  // data, each once a game: the gold for the next item of your build (app 1.14: your gold), an objective in 60 s, 3 or
  // more of them dead with 15 s or more to wait (app 1.14: who's dead, for how long), and 2 levels or more behind your
  // lane opponent (once for each size of gap). I'm new adds why, and what to do.
  let coachSaid = { room: '', set: new Set() };
  const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
  // What you have, for what to buy next: your items, what they're built from (so tier 3 boots have their tier 2 boots)
  // and the item a transformed one was (Muramana was Manamune), so none of them comes up again once bought.
  // ponytail: a hand list of the Rift's items that transform; Data Dragon doesn't link them, so add new ones here
  const GREW = { 3042: 3004, 3040: 3003, 3121: 3119 };
  function owned(items) {
    const out = new Set(), add = (id) => { if (!id || out.has(id)) return; out.add(id); add(GREW[id]); for (const f of ((ddItems && ddItems[id]) || {}).from || []) add(f); };
    for (const [id] of items || []) add(+id > 99999 ? +id % 10000 : +id); // a map's own copy of an item (ARAM's 223158 for 3158) as the item
    return out;
  }
  function nextBuy() { // the next item of the build you're on (What to buy's version, What's new 228), else champ select's or your own, you haven't got: { id, name, left (its gold less the parts you have) }
    const m = meIn(), c = m && champOf(m.champ), p = buyPlan();
    if (p) return { id: p.v.path[0].id, name: ddItems[p.v.path[0].id].name, left: leftOf(p.v.path[0].id, owned(m.items)) };
    if (!c || !ddItems) return null;
    const pos = posIn(m), mb = myBuild(+c.key, pos), t = mb ? null : topMineNow(+c.key, pos, () => {}), b = mb ? null : topOk(t) ? buildFrom(t.buys) : buildOf(+c.key, pos), have = owned(m.items);
    const id = nextOf(mb || (b ? [...b.core, b.boots, ...b.more].filter(Boolean) : []), have);
    return id ? { id, name: ddItems[id].name, left: leftOf(id, have) } : null;
  }
  function coachTick() {
    if (!opts.coach || !callsOn() || !SR.test(league.mode)) return;
    if (coachSaid.room !== league.room) coachSaid = { room: league.room, set: new Set() };
    const tip = (key, text, more) => { if (!coachSaid.set.has(key)) { coachSaid.set.add(key); sayCall(opts.coachNew ? `${text}. ${more}` : text, 0); } };
    const gold = league.me && league.me.gold, b = Number.isFinite(gold) && nextBuy(), tm = timers(), t = gameNow();
    if (b && gold >= b.left) tip('buy' + b.id, `${league.me.dead ? 'Shop now' : 'Back now'}: you can buy ${b.name}`, league.me.dead ? 'You can shop while you’re dead' : 'Press B to go back to your base, then open the shop');
    for (const [n, left] of tm) if (/^(Dragon|Elder|Baron)$/.test(n) && left <= 60 && left > 50) tip(n + Math.round(t + left), `${n} in 60 seconds: push your wave`, `Then your lane’s minions keep their tower busy while you go to ${n === 'Baron' ? 'Baron' : 'the dragon'} with your team`);
    const dead = (league.players || []).filter((p) => p.team !== mine.team && p.dead && p.respawn >= 15), up = tm.filter(([, s]) => s <= 0).map(([n]) => n);
    if (dead.length < 3) coachSaid.set.delete('dead'); // said again the next time
    else tip('dead', `${dead.length} of them are dead: ${['Baron', 'Elder', 'Dragon'].filter((n) => up.includes(n)).map((n) => 'take ' + n)[0] || 'push a tower'}`, `They can’t stop you for ${Math.min(...dead.map((p) => p.respawn))} seconds`);
    const m = meIn(), o = m && laneFoeIn(m), gap = o ? o.lvl - m.lvl : 0;
    if (gap >= 2 && !laneRows()) tip('lvl' + gap, `You’re ${WORDS[gap] || gap} levels down: play safe`, `${champName(o.champ)} wins fights until you catch up, so farm near your tower`);
  }
  // ---- the jungle clock (the Overlay page, Callouts): where their jungler likely is when their first clear
  // ends, on the line at the top at 2:10: “Lee Sin likely topside around 2:40” (2026's camps come about 35 s sooner). From their own last jungle games (5 with
  // Riot's timeline, which has everyone's spot once a minute): the side they were on at 3:00; and with the side your
  // minimap first showed them on this game (the callouts' tracker), whether they usually end on the side they started.
  // Only from 3 games or more, and when 60% of them agree.
  let jgc = { room: '', asked: false, past: null, said: false }; // past: their games' [started on their blue buff's side, there at 3:00]
  function jgClockTick() {
    if (!opts.jgClock || !callsOn() || league.mode !== 'CLASSIC') return;
    if (jgc.room !== league.room) jgc = { room: league.room, asked: false, past: null, said: false };
    const t = gameNow(), c = champOf(theirJungler()), row = c && liveList().find((p) => !p.ally && p.champ === +c.key), s = row && row.puuid && scoutData.get(row.puuid);
    if (jgc.said || t > 165 || !s || !Array.isArray(s.games)) return;
    if (!jgc.asked) { jgc.asked = true; const r = jgc.room; jgPast(s.games).then((v) => { if (jgc.room === r) jgc.past = v; }); }
    if (t < 130 || !jgc.past) return;
    jgc.said = true;
    const side = jgSide(jgc.past, share && share.foes ? share.foes.jg1 : '', row.team === 'ORDER' ? 100 : 200);
    if (side) sayCall(`${c.name} likely ${side}side around 2:40`, 2, undefined, [foeFace(c.id), 's:clock', `w:${side}side 2:40`]);
  }
  async function jgPast(games) {
    const out = [];
    for (const g of games.filter((x) => x.lane === 'JUNGLE' && x.pid).slice(0, 5)) {
      const tl = await timelineOf(g.id), at = (ms) => { const f = goodTl(tl) && tl.frames.find((x) => Math.abs(x.timestamp - ms) <= 30000), q = f && (f.participantFrames || {})[g.pid]; return q && q.position; };
      const a = at(60000), b = at(180000), blue = (pos) => (pos.y > pos.x) === (g.team === 100); // the blue team's blue buff is on the top side, the red team's on the bottom side
      if (a && b) out.push([blue(a), blue(b)]);
    }
    return out;
  }
  function jgSide(past, first, team) { // 'top', 'bot' or '' (not sure); first: the side this game's start was seen on, or ''
    const n = past.length, f = first ? (first === 'top') === (team === 100) : null, k = past.filter(([a, b]) => (f === null ? b : a !== b)).length; // ended on the blue side, or crossed over
    if (n < 3 || Math.max(k, n - k) / n < 0.6) return '';
    const blue = f === null ? 2 * k > n : 2 * k > n ? !f : f;
    return blue === (team === 100) ? 'top' : 'bot';
  }
  // A sound and a popup 30 s before Dragon (or Elder) and Baron come up
  let spawnSaid = new Set(), spawnRoom = '';
  function spawnTick() {
    if (!opts.spawnSounds || !league) return;
    if (spawnRoom !== league.room) { spawnRoom = league.room; spawnSaid = new Set(); }
    for (const [n, left] of timers()) {
      const key = n + Math.round(gameNow() + left); // this one spawn
      if (!/^(Dragon|Elder|Baron)$/.test(n) || left > 30 || left <= 24 || spawnSaid.has(key)) continue;
      spawnSaid.add(key);
      chime('spawn');
      notify(`${n} in 30 seconds`, true);
    }
  }
  // you and your lane opponent on League's scoreboard (what Tab shows): level, CS and kills; and your CS a minute
  // against your usual on this champion in your recent games of this mode
  const meIn = () => (league && league.me && Array.isArray(league.players) ? league.players.find((q) => q.team === mine.team && q.champ === league.me.champ) || null : null);
  const posIn = (q) => q.pos || (livePlayers.find((p) => p.team === q.team && champOf(q.champ) && p.champ === +champOf(q.champ).key) || {}).pos || '';
  const laneFoeIn = (m) => { const pos = m && posIn(m); return (pos && league.players.find((q) => q.team !== m.team && posIn(q) === pos)) || null; };
  function laneLine() { // for the overlay: your CS and the gold in your items against theirs
    const m = meIn(), o = laneFoeIn(m), d = o && m.cs - o.cs, g = o && itemGold ? goldOf(m) - goldOf(o) : null;
    if (o) itemsSoon();
    return o ? `vs ${champName(o.champ)}: CS ${d ? (d > 0 ? '+' : '−') + Math.abs(d) : 'even'}${g == null ? '' : ` · gold ${goldText(g)}`}` : '';
  }
  // ---- the lane box (What's new 238, idea 40): for the first 14 minutes of a Summoner's Rift game with League's
  // positions, Your lane on the overlay grows into a box: each laner's face, level, Flash (yours only while Auto Flash
  // reads your spell slot, your support's never), the gold in their items and the carries' CS; bot all 4 bot laners,
  // mid and top you and your lane opponent. Then one line: the level 2 race for 20 s once it's decided (on the line at
  // the top for 5 s too), "Both went back" while their side of the lane is buying or dead, else who's stronger. At
  // 14:00 it's Your lane's one line again. The Coach's levels-down tip is quiet meanwhile.
  // lb: race ('won', 'lost', 'even', 'late': decided before the box saw it), raceAt (game s), back: { name: when
  // they're in lane again (performance ms) }, items: { name: their item ids }
  let lb = { room: '' }, lbWalk = {};
  const laneOn = () => !!(opts.overlayLane && opts.laneBox && league && SR.test(league.mode) && boardOk()), laneBoxOn = () => laneOn() && gameNow() < 840;
  function laneRows(late) { // { m: you, foe: your lane opponent, us, them } (League's players, carries first), or null; late: after 14:00 too
    const m = (late ? laneOn() : laneBoxOn()) && meIn(), pos = m && posIn(m), foe = pos && laneFoeIn(m);
    if (!foe || pos === 'JUNGLE') return null;
    const ps = DUO[pos] ? ['BOTTOM', 'UTILITY'] : [pos], at = (mine, x) => (x === pos && mine ? m : league.players.find((q) => (q.team === m.team) === mine && posIn(q) === x));
    return { m, foe, us: ps.map((x) => at(true, x)).filter(Boolean), them: ps.map((x) => at(false, x)).filter(Boolean) };
  }
  // seconds from their fountain to the middle of their lane round the walls (the gank clock's Terrain.walk), at their speed
  const LANE_AT = { TOP: [2200, 12600], MIDDLE: [7400, 7400], BOTTOM: [12600, 2200], UTILITY: [12600, 2200] }; // map units
  function walkBack(q) {
    const k = q.team + posIn(q), [x, y] = LANE_AT[posIn(q)] || LANE_AT.MIDDLE, o = Terrain.onMinimap;
    if (!(k in lbWalk)) lbWalk[k] = Terrain.walkTo(Terrain.walk(fountain(q.team)), { x: (x / MAP) * o.w + o.x, y: (1 - y / MAP) * o.h + o.y });
    return lbWalk[k] / speedOf(q, champOf(q.champ) || {});
  }
  function laneTick() {
    const L = laneRows(true), now = performance.now(), t = gameNow();
    if (!L) return;
    if (lb.room !== league.room) lb = { room: league.room, race: '', raceAt: 0, back: {}, items: {}, mine: null, gold: NaN, died: -99, backs: [], kept: false };
    // your backs for the lane report (What's new 241): a new item while alive, not within 30 s of a death or another back,
    // with the gold you had the tick before
    const mine = (L.m.items || []).map(([i]) => i), last = lb.backs[lb.backs.length - 1];
    if (L.m.dead) lb.died = t;
    else if (lb.mine && t > 60 && t - lb.died > 30 && !(last && t - last[0] < 30) && Number.isFinite(lb.gold) && mine.some((i) => !lb.mine.includes(i) && !(i >= 3865 && i <= 3877))) lb.backs.push([Math.round(t), lb.gold]);
    Object.assign(lb, { mine, gold: league.me ? league.me.gold : NaN });
    if (t >= 840 && !lb.kept && curGame && curGame.id) { // 14:00: the lane report, kept for the game report's Laning tab and the week's card
      lb.kept = true;
      const gi = (q) => (itemGold ? goldOf(q) : 0), r = { g: String(curGame.id), at: Date.now(), pos: posIn(L.m), us: L.us.map((q) => q.champ), them: L.them.map((q) => q.champ),
        race: ['won', 'lost', 'even'].includes(lb.race) ? lb.race : '', raceT: Math.round(lb.raceAt), cs: [L.m.cs, L.foe.cs], gold: [gi(L.m), gi(L.foe)], backs: lb.backs.filter(([x]) => x < 840), deaths: null };
      store.set('lpc-lanes', JSON.stringify([...load('lpc-lanes', []).filter((x) => x.g !== r.g), r].slice(-60)));
    }
    if (t >= 840) return;
    if (!lb.race && (L.m.lvl >= 2 || L.foe.lvl >= 2)) { // League has no XP, so it's known within the 2 s poll after someone hits 2
      lb.race = t > 150 ? 'late' : L.m.lvl === L.foe.lvl ? 'even' : L.m.lvl > L.foe.lvl ? 'won' : 'lost';
      lb.raceAt = t;
      if (lb.race === 'won' || lb.race === 'lost') sayCall(raceText(), 1, 'lane2', null, false, 5000);
    }
    for (const q of L.them) { // dead, or a new item on League's scoreboard: back in their base
      // ponytail: items that change by themselves in lane (the support item's quest, 3865 to 3877) don't count; others that do would
      const its = (q.items || []).map(([i]) => i), was = lb.items[q.name];
      if (q.dead) lb.back[q.name] = now + (q.respawn + walkBack(q)) * 1000;
      else if (!lb.back[q.name] && was && its.some((i) => !was.includes(i) && !(i >= 3865 && i <= 3877))) lb.back[q.name] = now + walkBack(q) * 1000;
      if (lb.back[q.name] && now >= lb.back[q.name] && !q.dead) delete lb.back[q.name];
      lb.items[q.name] = its;
    }
  }
  const raceText = () => (lb.race === 'won' ? 'You hit 2 first: trade now' : lb.race === 'lost' ? 'They hit 2 first: back off' : '');
  function laneBoxNow() { // for the overlay: { t: '6:54', fi: Flash's icon, rows: [{ pic, ally, lvl, fl ('' up, '3:12' its time left, null unknown), back, g (gold in items), cs }], line, jg: { pic, t } (your jungler coming) }
    const L = laneRows(), now = performance.now(), t = gameNow();
    if (!L) return null;
    itemsSoon();
    const gold = (q) => (itemGold ? goldOf(q) : 0), clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const myFl = (() => { const has = Array.isArray(L.m.spells) && L.m.spells.map(spellId).includes(4); return has && fl && fl.room === league.room ? (fl.mine && t < fl.mine + 300 ? clock(fl.mine + 300 - t) : '') : null; })();
    const flOf = (q) => { if (q === L.m) return myFl; if (q.team === L.m.team) return null; const c = champOf(q.champ), f = c && flashOf(q, c); return !f || !f.has ? null : f.end ? clock(f.end - t) : ''; };
    const row = (q) => ({ pic: champImg(q.champ), ally: q.team === L.m.team, lvl: q.lvl, fl: flOf(q), back: q.team !== L.m.team && !!(lb.room === league.room && lb.back[q.name]), g: gold(q), cs: posIn(q) === 'UTILITY' ? null : q.cs });
    const rows = [...L.us, ...L.them].map(row), they = rows.filter((r) => !r.ally);
    let line = lb.room === league.room && t - lb.raceAt < 20 ? raceText() : '';
    if (!line && they.length && they.every((r) => r.back)) {
      const s = Math.max(...L.them.map((q) => lb.back[q.name] - now)) / 1000;
      line = `${they.length > 1 ? 'Both went back' : `${champName(L.foe.champ)} went back`}: about ${Math.max(1, Math.ceil(s))} s till they’re in lane`;
    }
    const jg = myJg.room === league.room && myJg.s && now - myJg.at < 1500 ? { pic: champImg(myJg.id), t: `${champName(myJg.id)} coming ${{ TOP: 'top', MIDDLE: 'mid' }[posIn(L.m)] || 'bot'}, about ${Math.max(1, Math.ceil(myJg.s - (now - myJg.at) / 1000))} s` } : null;
    return { t: clock(t), fi: spellPic(4), rows, line: line || strongerLine(L, rows), jg };
  }
  function strongerLine(L, rows) { // from levels, Flash and the gold in items: "You're stronger: level 5 vs 4, their Flash is down"
    const d = L.m.lvl - L.foe.lvl, g = rows.reduce((n, r) => n + (r.ally ? r.g : -r.g), 0), down = (us) => rows.some((r) => r.ally === us && r.fl);
    const score = Math.sign(d) * Math.min(2, Math.abs(d)) + (down(false) ? 1 : 0) - (down(true) ? 1 : 0) + (Math.abs(g) >= 500 ? Math.sign(g) : 0);
    const us = score > 0, why = [], lvl = us || !score ? `level ${L.m.lvl} vs ${L.foe.lvl}` : `level ${L.foe.lvl} vs ${L.m.lvl}`; // the stronger side's first
    if (!score) return `Even: ${lvl}`;
    if (d && d > 0 === us) why.push(lvl);
    if (down(!us)) why.push(us ? 'their Flash is down' : 'your Flash is down');
    if (Math.abs(g) >= 500 && g > 0 === us) why.push(`${(Math.abs(g) / 1000).toFixed(1)}k more gold in items`);
    return `${us ? 'You’re' : 'They’re'} stronger: ${why.join(', ')}`;
  }
  const csUsual = (m) => { // your CS a minute on this champion in this mode, from your games (0: none)
    const c = m && champOf(m.champ), on = c && myHist ? myHist.filter((g) => g.champ === +c.key && g.mode === league.mode && g.len > 0) : [];
    return on.length ? on.reduce((n, g) => n + g.cs / (g.len / 60), 0) / on.length : 0;
  };
  function csText() {
    const m = meIn(), min = gameNow() / 60;
    if (!m || min < 1) return '';
    const usual = csUsual(m);
    return `CS ${m.cs} · ${(m.cs / min).toFixed(1)} a minute${usual ? ` (usual ${usual.toFixed(1)})` : ''}`;
  }
  const trOf = (...cells) => { const tr = document.createElement('tr'); for (const v of cells) tr.append(Object.assign(document.createElement('td'), { textContent: String(v) })); return tr; };
  // ---- combo trainer (app 1.15): in a Practice Tool game with it on, the app sends each press of League's usual keys
  // (client/main.js COMBO): abilities, summoner spells, items and right clicks. Presses less than opts.comboGap seconds
  // apart make a combo, named by its keys but not its clicks (moving between casts doesn't make it another combo) and
  // timed from its first key to its last. Each champion's best for each combo is kept (lpc-combos: { champion:
  // { 'E Q R': { best, last, n } } }, in ms). combo: the one going on or the last one, { champ, keys: [[key, t]], done,
  // name, ms, best (before it) }.
  let combos = load('lpc-combos', {}), combo = null, comboTimer = 0, comboWas = false;
  if (!combos || typeof combos !== 'object' || Array.isArray(combos)) combos = {};
  const comboOn = () => !!opts.combo && !!client && !!client.combo && !!league && league.mode === 'PRACTICETOOL';
  const inSecs = (ms) => (ms / 1000).toFixed(2);
  function comboCheck() { // the app reads the keys only while they're wanted
    const on = comboOn();
    if (on !== comboWas) { comboWas = on; client.combo(on); }
    if (!on) combo = null;
  }
  if (client && client.combo) client.on('press', (p) => {
    if (!comboOn() || !p || !/^([QWERDF1-7]|Click)$/.test(p.k) || !Number.isFinite(p.t)) return;
    const last = combo && !combo.done && combo.keys[combo.keys.length - 1];
    if (!last || p.t - last[1] > opts.comboGap * 1000) combo = { champ: mine.champ, keys: [], done: false };
    combo.keys.push([p.k, p.t]);
    clearTimeout(comboTimer);
    comboTimer = setTimeout(comboEnd, opts.comboGap * 1000);
    if (!gameViewEl.hidden) renderCombo();
    pushOverlay();
  });
  function comboEnd() {
    const c = combo, ks = c ? c.keys.filter(([k]) => k !== 'Click') : [];
    if (!c || c.done) return;
    c.done = true;
    if (ks.length >= 2) {
      const by = (combos[c.champ || '?'] ||= {}), name = ks.map(([k]) => k).join(' '), was = by[name], ms = ks[ks.length - 1][1] - ks[0][1];
      Object.assign(c, { name, ms, best: was ? was.best : null });
      by[name] = { best: Math.min(ms, was ? was.best : ms), last: ms, n: (was ? was.n : 0) + 1 };
      store.set('lpc-combos', JSON.stringify(combos));
    }
    if (!gameViewEl.hidden) renderCombo();
    pushOverlay();
  }
  function comboLine() { // the keys with the time since the one before, then the combo's time against its best
    const c = combo;
    if (!c || !comboOn()) return '';
    const keys = c.keys.slice(-12).map(([k, t], i, all) => `${k === 'Click' ? 'click' : k}${i ? ` +${inSecs(t - all[i - 1][1])}` : ''}`).join(' · ');
    return !c.name ? keys : `${keys} = ${inSecs(c.ms)} s${c.best == null ? '' : c.ms < c.best ? `, your best yet (was ${inSecs(c.best)})` : `, best ${inSecs(c.best)}`}`;
  }
  function renderCombo() {
    const on = !!league && league.mode === 'PRACTICETOOL', all = Object.entries(on ? { [mine.champ]: combos[mine.champ] || {} } : combos);
    const rows = all.flatMap(([ch, list]) => Object.entries(list).map(([name, r]) => [ch, name, r])).sort((a, b) => b[2].n - a[2].n).slice(0, 20);
    $('comboBox').hidden = !client || !(on || rows.length);
    if ($('comboBox').hidden) return;
    $('comboNow').textContent = !client.combo ? 'Restart the app to finish its update: version 1.15 adds the combo trainer.'
      : !on ? 'Your best combos. Start a Practice Tool game on Pregame to train them.'
      : !opts.combo ? 'Tick the box to see your key presses on the overlay and time your combos.'
      : comboLine() || `Press your keys: a combo is timed once you stop for ${opts.comboGap === 1 ? 'a second' : opts.comboGap === 2 ? '2 seconds' : 'half a second'}.`;
    $('comboRows').closest('.tablewrap').hidden = !rows.length;
    $('comboRows').replaceChildren(...rows.map(([ch, name, r]) => trOf(on ? name : `${(champOf(ch) || {}).name || ch}: ${name}`, `${inSecs(r.best)} s`, `${inSecs(r.last)} s`, r.n)));
  }
  $('optCombo').checked = !!opts.combo;
  $('optCombo').addEventListener('change', (e) => { opts.combo = e.target.checked; saveOpts(); comboCheck(); renderCombo(); pushOverlay(); ovDraw(); });
  $('optComboGap').value = String(opts.comboGap);
  $('optComboGap').addEventListener('change', (e) => { opts.comboGap = +e.target.value; saveOpts(); renderCombo(); });

  // ---- jungle clear (app 1.14, which passes your gold; 1.15 does it every half second in Practice Tool): in a Practice
  // Tool game with a jungle pet, each camp is timed by League's clock from the gold it gives. Gold coming in faster than
  // income (2 a second) is a monster's, and a camp is done at its last gold, once 4 s go by without more. A clear is done at the number of camps picked (opts.jgCamps)
  // and kept with each camp's time and gold (lpc-jungle, the last 50); the fastest on a champion with that many camps is
  // its best, and each camp is held against that clear's (vs, the best when this one began).
  // jgRun: this Practice Tool game's, { room, t, gold, camps: [[t, gold]], cur (the camp being taken), done, vs }
  let jgRuns = load('lpc-jungle', []), jgRun = null;
  if (!Array.isArray(jgRuns)) jgRuns = [];
  const jgEnd = (r) => r.camps[r.camps.length - 1][0];
  const jgBest = (champ, n) => jgRuns.filter((r) => r.champ === champ && r.camps.length === n).reduce((b, r) => (!b || jgEnd(r) < jgEnd(b) ? r : b), null);
  const hasPet = (p) => !!p && (p.items || []).some(([i]) => i >= 1101 && i <= 1103); // as theirJungler: the jungle pets
  const jgVs = (d) => (Math.abs(d) < 0.5 ? 'as fast as your best' : `${Math.round(Math.abs(d))} s ${d < 0 ? 'faster' : 'slower'} than your best`);
  function jgTick() {
    const p = league && league.mode === 'PRACTICETOOL' && Number.isFinite(league.me.gold) ? meIn() : null;
    if (!p) return;
    const t = +league.t || 0, gold = league.me.gold;
    if (!jgRun || jgRun.room !== league.room || t < jgRun.t - 5) jgRun = { room: league.room, t, gold, camps: [], cur: null, done: false }; // a new game, or Practice Tool's reset
    const got = gold - jgRun.gold, dt = Math.max(0.5, t - jgRun.t);
    jgRun.t = t;
    jgRun.gold = gold;
    if (jgRun.done || !hasPet(p)) return;
    if (got > 2.5 * dt + 4 && got < 1000) { // a monster's (Practice Tool's gold buttons give thousands)
      if (jgRun.cur && t - jgRun.cur[0] <= 4) return void (jgRun.cur = [t, jgRun.cur[1] + got]);
      jgDone();
      if (!jgRun.done) jgRun.cur = [t, got];
    } else if (jgRun.cur && t - jgRun.cur[0] > 4) jgDone();
  }
  function jgDone() { // the camp being taken is done
    const r = jgRun, n = opts.jgCamps;
    if (!r.cur) return;
    if (!r.camps.length) r.vs = jgBest(mine.champ, n);
    r.camps.push(r.cur);
    r.cur = null;
    if (r.camps.length < n) return;
    r.done = true;
    jgRuns = [...jgRuns, { at: Date.now(), champ: mine.champ, camps: r.camps }].slice(-50);
    store.set('lpc-jungle', JSON.stringify(jgRuns));
    notify(`Jungle clear: ${n} camps at ${mmss(jgEnd(r))}${!r.vs ? '' : jgEnd(r) < jgEnd(r.vs) ? ', your best yet' : `, your best is ${mmss(jgEnd(r.vs))}`}.`, true);
  }
  function jgLine() { // the last camp done against your best, or the whole clear
    const r = jgRun, i = r ? r.camps.length - 1 : -1, b = r && r.vs && r.vs.camps[i];
    if (i < 0 || !league || r.room !== league.room) return '';
    const vs = b ? ` · ${jgVs(r.camps[i][0] - b[0])}` : '';
    return r.done ? `Clear: ${i + 1} camps at ${mmss(jgEnd(r))}${!r.vs ? '' : jgEnd(r) < jgEnd(r.vs) ? ' · your best yet' : vs}` : `Camp ${i + 1} at ${mmss(r.camps[i][0])}${vs}`;
  }
  function renderJg() {
    const on = !!league && league.mode === 'PRACTICETOOL', r = on && jgRun && jgRun.room === league.room ? jgRun : null;
    $('jgBox').hidden = !client || !(on || jgRuns.length);
    if ($('jgBox').hidden) return;
    $('jgNow').textContent = on && !Number.isFinite(league.me.gold) ? 'Restart the app to finish its update: version 1.15 times jungle clears.'
      : r && r.camps.length ? jgLine() : on && !hasPet(meIn()) ? 'Buy a jungle pet in this Practice Tool game, then clear your camps: each one is timed.'
      : on ? `Clear your camps: each one is timed by the game clock, and your clear is kept at ${opts.jgCamps} camps.`
      : 'Your jungle clears in Practice Tool games. Start one on Pregame and buy a jungle pet.';
    $('jgRows').closest('.tablewrap').hidden = !(r && r.camps.length);
    if (r) $('jgRows').replaceChildren(...r.camps.map(([t, g], i) => trOf(i + 1, mmss(t), `+${Math.round(g)}`, r.vs && r.vs.camps[i] ? jgVs(t - r.vs.camps[i][0]).replace(' than your best', '') : '')));
    $('jgList').replaceChildren(...jgRuns.slice(-10).reverse().map((x) => Object.assign(document.createElement('li'), {
      textContent: `${whenText(x.at)} · ${(champOf(x.champ) || {}).name || x.champ} · ${x.camps.length} camps at ${mmss(jgEnd(x))}${x === jgBest(x.champ, x.camps.length) && jgRuns.filter((y) => y.champ === x.champ && y.camps.length === x.camps.length).length > 1 ? ' · your best' : ''}`,
    })));
  }
  $('optJgCamps').value = String(opts.jgCamps);
  $('optJgCamps').addEventListener('change', (e) => { opts.jgCamps = +e.target.value; saveOpts(); renderJg(); });
  // ARAM: Mayhem's augments: your champion's best on DeepARAM (mayBox), else what kind suits it, from its class in Data
  // Dragon. On the overlay at the start, for a minute after levels 7, 11, 15 and 21 and while you're dead; Game has Mayhem's part (renderMay).
  const AUG_TIPS = { // a class (AP: one that deals magic damage) -> [look for, skip]
    Marksman: ['attack speed, critical strikes, attack damage and on-hit', 'ability power and tank stats'],
    Mage: ['ability power, ability haste, magic penetration and mana', 'attack speed and critical strikes'],
    Assassin: ['attack damage, lethality, ability haste and movement speed', 'tank stats and attack speed'],
    AssassinAP: ['ability power, magic penetration, ability haste and movement speed', 'tank stats, attack speed and critical strikes'],
    Fighter: ['attack damage, health, ability haste and healing', 'critical strikes and ability power'],
    FighterAP: ['ability power, health, ability haste and healing', 'critical strikes and attack speed'],
    Tank: ['health, armor, magic resist, shields and ability haste', 'critical strikes and attack speed'],
    Support: ['heal and shield power, ability haste, mana and ability power', 'critical strikes and attack speed'],
  };
  const isMayhemMode = (mode) => String(mode || '').toUpperCase() === 'KIWI';
  const mayhem = () => !!league && ((!!curGame && (+curGame.queue === 2400 || isMayhemMode(curGame.mode))) || isMayhemMode(league.mode));
  function augTip(k) {
    const c = champOf(k), t = c && (c.tags || [])[0], tip = c && (AUG_TIPS[t + (isMagic(c) ? 'AP' : '')] || AUG_TIPS[t]);
    return tip ? `Augments for ${c.name}: look for ${tip[0]}; skip ${tip[1]}.` : '';
  }
  let augLvl = 0, augUntil = 0;
  function augNow() {
    const m = mayhem() && meIn();
    if (!m) return '';
    if (m.lvl !== augLvl) { if (augLvl && [7, 11, 15, 21].includes(m.lvl)) augUntil = performance.now() + 60000; augLvl = m.lvl; } // levelled up to it while watched
    return gameNow() < 120 || league.me.dead || performance.now() < augUntil ? mayBox() || augTip(m.champ) : '';
  }
  // the gold difference from everyone's items (what Tab shows), kills and towers: your team first
  let itemGold = null; // item id -> its cost, from Data Dragon (itemsSoon)
  function teamGold() {
    if (!league || !Array.isArray(league.players) || !league.players.length) return null;
    itemsSoon();
    const us = mine.team || 'ORDER', sum = (team, f) => league.players.filter((p) => p.team === team).reduce((n, p) => n + f(p), 0);
    const them = us === 'ORDER' ? 'CHAOS' : 'ORDER', towers = (team) => (league.events || []).filter((e) => e.e === 'tower' && e.of && e.of !== team).length;
    return { gold: itemGold ? sum(us, goldOf) - sum(them, goldOf) : null, kills: [sum(us, (p) => p.k), sum(them, (p) => p.k)], towers: [towers(us), towers(them)] };
  }
  const goldOf = (p) => (p.items || []).reduce((n, [id, k]) => n + (itemGold ? itemGold[id] || 0 : 0) * (k || 1), 0); // a player's items
  const gameLine = () => { const g = teamGold(); return [...timers().map(([n, s]) => `${n} ${clock(s)}`), ...(g ? [`Kills ${g.kills[0]}–${g.kills[1]}`, ...(g.gold != null ? [`Gold ${goldText(g.gold)}`] : [])] : [])].join(' · '); }; // for the overlay
  const goldText = (g) => (g == null ? '' : Math.abs(g) < 100 ? 'even' : `${g > 0 ? '+' : '−'}${(Math.abs(g) / 1000).toFixed(1)}k`);
  let goldLog = { room: '', pts: [] }; // the gold difference every 30 s of the game, for the report's graph
  function goldTick() {
    const g = league && teamGold();
    if (!g || g.gold == null) return;
    if (goldLog.room !== league.room) goldLog = { room: league.room, pts: [] };
    const t = Math.floor(gameNow() / 30) * 30, lastPt = goldLog.pts[goldLog.pts.length - 1];
    if (!lastPt || lastPt[0] < t) goldLog.pts.push([t, g.gold]);
  }

