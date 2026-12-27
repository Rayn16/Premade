  // ---- in-game helpers on the overlay, from Rayan's list of ideas without Riot's rules (Rayan's Riot contact said
  // yes): the tips for your lane while you're dead, what to buy next, your team's chance to win and a teammate's screen
  // while you're dead. Each can be turned off on the Overlay page.
  // Your lane's tips (tipsFor) each time you die, until you're back, on Summoner's Rift once League says your lane;
  // without the runes and spells players take, which are no use mid-game.
  function deadTips() {
    if (!opts.deadTips || !boardOk() || !league || !mine.dead || !SR.test(league.mode)) return null;
    const lane = myLane(liveList()), t = lane && (lane.foe || lane.duo) ? tipsFor(lane.me.champ, lane.foe, lane.me.pos, lane.duo) : null;
    return t && { title: t.title, lines: t.lines.filter((x) => !/ players take /.test(x)).slice(0, 6) };
  }
  // What to buy (What's new 228): all game on Summoner's Rift and in ARAM: Mayhem, your next 3 items as pictures under
  // League's score (the strip), and with the rank board up in a game the whole build in the panel beside it, in the
  // version picked on either (buyVer, kept for that game only, every game starting on Best win rate):
  // - Best win rate: the build whose first 3 finished items, as a set, won the most in the games champ select reads
  //   (topMineNow: your rank's while there are enough, else high elo), in its usual order (bestSet, buildFrom);
  // - Vs their team: of the finished items and boots those players build on your champion in your role, the one bought
  //   soonest after builds most like yours, weighed up for what the other team needs answering: armor against mostly
  //   physical damage (by their items, else their champion), magic resist against magic damage, Grievous Wounds against
  //   healers and penetration against two or more stacking armor or magic resist, each of them counted by their item gold
  //   and kills; never an item those players never build with one you have (vsNext), run again on what you'd have then;
  // - Yours, once you changed your build for this champion and role (myBuild), in your order;
  // - in Mayhem only DeepARAM's build (mayItems).
  // Worked out again only when your items, the other team's items or kills, or the games change (planWas); gold only
  // moves the strip's bar.
  // ponytail: hand-set weights and a hand list of healers; tune them once real games say otherwise
  const HEALERS = new Set(['Aatrox', 'Briar', 'DrMundo', 'Fiddlesticks', 'Illaoi', 'Maokai', 'Milio', 'Nami', 'Nasus', 'Olaf', 'Renata', 'Seraphine', 'Sona', 'Soraka', 'Swain', 'Sylas', 'Vladimir', 'Volibear', 'Warwick', 'Yuumi']);
  let planWas = { top: null, key: '', out: null }, buyVer = { room: null, v: 'wr' };
  const buyVerNow = () => (league && buyVer.room === league.room ? buyVer.v : 'wr');
  const leftOf = (id, have) => ddItems[id].gold - ddItems[id].from.filter((f) => have.has(f)).reduce((n, f) => n + ((ddItems[f] || {}).gold || 0), 0); // its gold less the parts you have
  function weighOf(p) { // a player in this game, for what their team needs answering: by their items, else their champion
    const it = (id) => (ddItems && ddItems[id]) || {}, f = champOf(p.champ), st = (k) => (p.items || []).reduce((v, [id, k2]) => v + ((it(id).st || {})[k] || 0) * (k2 || 1), 0), ad = st('ad'), ap = st('ap');
    return f && { name: f.name, pic: champImg(p.champ), w: 1 + goldOf(p) / 3000 + (p.k || 0) / 4, magic: ad || ap ? ap > ad : isMagic(f), heal: HEALERS.has(f.id), ar: st('ar') >= 80, mr: st('mr') >= 80 };
  }
  function vsNext(top, have, foes, champ) { // Vs their team's next item: { id, why, faces } or null
    const it = (id) => ddItems[id] || {}, fin = (id) => !!(it(id).done || it(id).boots), n = new Map(), paired = new Set(), score = new Map();
    const mine = new Set([...have].filter(fin)), shod = [...mine].some((id) => it(id).boots);
    const up = (x) => !(shod && it(x).boots && !it(x).from.some((f) => mine.has(f))); // boots only as an upgrade of yours
    for (const s of top.buys.map((b) => [...new Set(b.map(([, id]) => id).filter(fin))])) {
      for (const x of s) { n.set(x, (n.get(x) || 0) + 1); for (const y of s) if (mine.has(y)) paired.add(`${x},${y}`); }
      const like = (s.filter((x) => mine.has(x)).length + 1) / (mine.size + 1); // how much of your build this game's has
      s.filter((x) => !have.has(x) && up(x)).forEach((x, i) => score.set(x, (score.get(x) || 0) + like / (i + 1)));
    }
    for (const x of score.keys()) if (n.get(x) >= 3 && [...mine].some((y) => n.get(y) >= 3 && !paired.has(`${x},${y}`))) score.delete(x);
    if (!score.size) return null;
    const all = foes.reduce((v, f) => v + f.w, 0) || 1, of = (k, on) => foes.filter((f) => f[k] === on), part = (k, on = true) => of(k, on).reduce((v, f) => v + f.w, 0) / all;
    const two = (k, on = true) => of(k, on).sort((a, b) => b.w - a.w).slice(0, 2), names = (k, on) => two(k, on).map((f) => f.name).join(' and ');
    const needs = { // an item's answer: [how much the other team needs it, why, who]
      ar: [Math.max(0, part('magic', false) - 0.55) * 2.5, () => `armor against ${names('magic', false)}`, () => two('magic', false)],
      mr: [Math.max(0, part('magic') - 0.55) * 2.5, () => `magic resist against ${names('magic')}`, () => two('magic')],
      gw: [part('heal') >= 0.2 ? 2 * part('heal') : 0, () => `Grievous Wounds against ${names('heal')}`, () => two('heal')],
      pa: [Math.min(1, of('ar', true).length / 2), () => `armor penetration against ${names('ar')}`, () => two('ar')],
      pm: [Math.min(1, of('mr', true).length / 2), () => `magic penetration against ${names('mr')}`, () => two('mr')],
    };
    const most = Math.max(...score.values());
    let best = null;
    for (const [id, s] of score) {
      const i = it(id), st = i.st || {}, [need, why, who] = [st.ar > 0 && 'ar', st.mr > 0 && 'mr', i.gw && 'gw', i.pen === 'ar' && 'pa', i.pen === 'mr' && 'pm'].filter(Boolean).map((k) => needs[k]).sort((a, b) => b[0] - a[0])[0] || [0];
      const v = Math.sqrt(s / most) * (1 + need);
      if (!best || v > best.v) best = { id, v, up: need >= 0.3, why, who };
    }
    return { id: best.id, why: best.up ? `Moved up: ${best.why()}` : `Usual next on ${champ}`, faces: best.up ? best.who().map((f) => f.pic) : [] };
  }
  const first3 = (b) => [...new Set(b.filter(([, id]) => ((ddItems && ddItems[id]) || {}).done).map(([, id]) => id))].slice(0, 3); // a game's first 3 finished items
  // a build's win rate, w of n games: pulled by K_WIN games toward what all the games with 3 finished items won, as builds'
  // win rates differ by a point at most (What's new 272: "64%" won 55% in games it hadn't seen)
  function builtWon(top, w, n) {
    const l = top.buys.flatMap((b, i) => (first3(b).length === 3 ? [top.bw[i] ? 1 : 0] : []));
    return adj(w, n, K_WIN, l.length ? l.reduce((x, y) => x + y, 0) / l.length : 0.5);
  }
  function bestSet(top) { // the first 3 finished items (as a set) that won the most (k, by builtWon), of 20 games or more: { buys, n, w, k } or null
    const sets = new Map();
    top.buys.forEach((b, i) => {
      const s = first3(b);
      if (s.length < 3) return;
      const k = s.sort((x, y) => x - y).join(), v = sets.get(k) || { buys: [], n: 0, w: 0 };
      v.buys.push(b); v.n++; v.w += top.bw[i] ? 1 : 0;
      sets.set(k, v);
    });
    return [...sets.values()].filter((v) => v.n >= 20).map((v) => ({ ...v, k: builtWon(top, v.w, v.n) })).sort((a, b) => b.k - a.k)[0] || null;
  }
  function pathOf(ids, have, n) { // a build's next n items you haven't got
    const h = new Set(have), out = [];
    for (let id; out.length < n && (id = nextOf(ids, h));) { out.push(id); for (const x of owned([[id]])) h.add(x); }
    return out;
  }
  function planFor(m, c, top, may, mb) { // each version: { path: [{ id, why, faces, of }] (the next 6), start, boots }
    const have = owned(m.items), vers = {}, of = new Map(), ok = topOk(top);
    if (ok) for (const b of top.buys) for (const id of new Set(b.map(([, x]) => x))) of.set(id, (of.get(id) || 0) + 1);
    const entry = (id, why, faces = []) => ({ id, why, faces, of: of.get(id) ? `${eloIn(top.elo, true)} ${c.name} players buy it in ${pct(of.get(id) / top.buys.length)} of games` : '' });
    if (may) vers.may = { path: pathOf(may, have, 6).map((id) => entry(id, 'DeepARAM’s Mayhem build')), start: [], boots: 0 };
    const all = ok ? buildFrom(top.buys) : null;
    if (ok) {
      const set = bestSet(top), b = set ? buildFrom(set.buys) : all, why = set ? `Best win rate build: about ${pct(set.k)} won with its first 3 items, from ${set.n} games` : 'Most bought: too few games for win rates';
      vers.wr = { path: pathOf([...b.core, b.boots, ...b.more].filter(Boolean), have, 6).map((id) => entry(id, b.core.includes(id) ? why : 'Usual next in that build')), start: b.start, boots: b.boots };
      const foes = league.players.filter((p) => p.team !== m.team).map(weighOf).filter(Boolean), h = new Set(have), path = [];
      for (let x; path.length < 6 && (x = vsNext(top, h, foes, c.name));) { path.push(entry(x.id, x.why, x.faces)); for (const y of owned([[x.id]])) h.add(y); }
      vers.team = { path, start: all.start, boots: all.boots };
    }
    if (mb) vers.mine = { path: pathOf(mb, have, 6).map((id) => entry(id, 'Next in your build')), start: all ? all.start : [], boots: 0 };
    return { top: ok ? top : null, vers };
  }
  function buyPlan() { // the version you're on: { top, vers, ver, v: that version } or null
    const m = league && meIn(), c = m && champOf(m.champ);
    if (!c) return null;
    itemsSoon();
    const may = mayhem() && mayItems(m.champ), role = posIn(m);
    if (!ddItems || !(may || (SR.test(league.mode) && POS[role]))) return null;
    const top = may ? null : topMineNow(+c.key, role, renderGame), mb = may ? null : myBuild(+c.key, role);
    if (!may && !topOk(top) && !mb) return null;
    const key = JSON.stringify([c.key, role, m.items, may, mb, league.players.filter((p) => p.team !== m.team).map((p) => [p.champ, p.items, p.k])]);
    if (planWas.top !== top || planWas.key !== key) planWas = { top, key, out: planFor(m, c, top, may, mb) };
    const p = planWas.out, has = Object.keys(p.vers).filter((k) => p.vers[k].path.length), ver = has.includes(buyVerNow()) ? buyVerNow() : has[0]; // a version all bought: the next one
    return ver ? { ...p, ver, v: p.vers[ver], has: has.filter((k) => k !== 'may') } : null;
  }
  function buyNext() { // the strip: { items: [{ name, pic, why, of, faces }], gold, left (the first's gold less the parts you have), ver, vers }
    const p = opts.overlayBuy ? buyPlan() : null;
    if (!p) return null;
    const g = league.me && league.me.gold, l = p.v.path.slice(0, 3);
    return { items: l.map((x) => ({ name: ddItems[x.id].name, pic: itemPic(x.id), why: x.why, of: x.of, faces: x.faces })), gold: Number.isFinite(g) ? Math.floor(g) : null,
      left: leftOf(l[0].id, owned(meIn().items)), ver: p.ver, vers: p.has };
  }
  // the build you're on in full (What's new 228): Item build in the panel beside the rank board in a game, and the Game
  // page (What's new 239); next is the item What to buy shows first; null when What to buy has no build
  function buildNow() {
    const p = buyPlan(), m = meIn(), it = (id) => (ddItems && ddItems[id]) || {};
    if (!p) return null;
    const have = owned(m.items), path = p.v.path, at = new Map(path.map((x) => [x.id, x])), item = (id) => ({ id, pic: itemPic(id), name: it(id).name || '', have: have.has(id), faces: (at.get(id) || {}).faces || [], why: [(at.get(id) || {}).why, (at.get(id) || {}).of].filter(Boolean).join('. ') });
    const ids = (m.items || []).map(([id]) => (+id > 99999 ? +id % 10000 : +id)), done = [...new Set([...ids, ...path.map((x) => x.id)].filter((id) => it(id).done))];
    const boots = ids.filter((id) => it(id).boots && !it(id).done).pop() || (path.find((x) => it(x.id).boots) || {}).id || p.v.boots, core = done.slice(0, 3);
    const t = p.top, with3 = t && core.length ? t.buys.map((b, i) => (core.every((x) => b.some(([, y]) => y === x)) ? i : -1)).filter((i) => i >= 0) : [], sk = t && skillsFrom(t.skills), o = laneFoeIn(m);
    return { ver: p.ver, vers: p.has, next: path[0].id, picked: t ? with3.length / t.buys.length : null, won: with3.length ? builtWon(t, with3.filter((i) => t.bw[i]).length, with3.length) : null,
      vs: o ? champImg(o.champ) : '', start: p.v.start.filter((id) => id !== 2003).map(item), pots: p.v.start.filter((id) => id === 2003).length, core: core.map(item), boots: boots ? item(boots) : null,
      later: done.slice(3, 6).map(item), lv: sk ? sk.first.split(', ') : [], max: sk ? sk.max.split(', then ') : [] };
  }
  // the panel beside the rank board in a game (What's new 228): Item build (buildNow), and each team's averages from
  // the rank cards' last 20 games, damage, front line and tags (Their team, Your team)
  function boardItems(rows) {
    const build = buildNow();
    const team = (ally) => {
      const ps = rows.filter((x) => x.ally === ally), gs = ps.map((x) => x.puuid && (scoutData.get(x.puuid) || {}).games).filter((g) => Array.isArray(g) && g.length);
      const avg = (f) => gs.reduce((v, g) => v + g.reduce((a, x) => a + f(x), 0) / g.length, 0) / gs.length;
      const live = league ? league.players.filter((q) => ps.some((x) => x.team === q.team)).map(weighOf).filter(Boolean) : [], all = live.reduce((v, f) => v + f.w, 0), magic = all ? live.filter((f) => f.magic).reduce((v, f) => v + f.w, 0) / all : null;
      const lean = magic == null ? [] : magic <= 0.3 ? [ally ? 'Mostly physical' : 'Mostly physical: armor helps'] : magic >= 0.7 ? [ally ? 'Mostly magic' : 'Mostly magic: magic resist helps'] : [];
      return { n: gs.length, ...(gs.length && { wr: avg((x) => +!!x.win), k: avg((x) => x.k), d: avg((x) => x.d), a: avg((x) => x.a) }), magic,
        front: ps.filter((x) => sqFront(champOf(x.champ))).map((x) => champImg(x.champ)), tags: [...lean, ...lacksOf(ps.map((x) => x.champ)).map((l) => `No ${l.replace(/^a /, '')}`)].slice(0, 2) };
    };
    return { build, us: team(true), them: team(false) };
  }
  // Your team's chance to win on Summoner's Rift: from the gold in everyone's items, kills, towers, dragons and the soul,
  // Baron and Elder while their buffs last (3:00 and 2:30) and inhibitors down, gold counting for less as the game goes
  // on. At the end of the objective timers' line on the overlay.
  // ponytail: hand-set weights (2,000 gold up at 10:00 is about 75%, 8,000 at 20:00 about 95%, Elder alone about 77%);
  // fit them on real games' timelines if they read wrong
  function winChance() {
    const g = league && SR.test(league.mode) ? teamGold() : null;
    if (!g || g.gold == null) return null;
    const t = gameNow(), ev = league.events || [], us = mine.team || 'ORDER', side = (e) => (!e.team ? 0 : e.team === us ? 1 : -1);
    const sum = (what, f = side) => ev.filter((e) => e.e === what).reduce((v, e) => v + f(e), 0), buff = (what, s) => sum(what, (e) => (t - e.t < s ? side(e) : 0));
    const drakes = ev.filter((e) => e.e === 'dragon'), soul = drakes.find((e) => drakes.filter((x) => x.team === e.team && x.t <= e.t).length === 4);
    const down = sum('inhib', (e) => (!e.of || t - e.t >= 300 || ev.some((b) => b.e === 'inhib-back' && b.name === e.name && b.t > e.t) ? 0 : e.of === us ? -1 : 1));
    const z = 0.00055 * (10 / Math.max(10, t / 60)) ** 0.6 * g.gold + 0.03 * (g.kills[0] - g.kills[1]) + 0.12 * (g.towers[0] - g.towers[1])
      + 0.12 * sum('dragon') + 0.5 * (soul ? side(soul) : 0) + 0.8 * buff('baron', 180) + 1.2 * buff('elder', 150) + 0.4 * down;
    return 1 / (1 + Math.exp(-z));
  }
  const winText = () => { const w = opts.overlayWin ? winChance() : null; return w == null ? '' : `Win chance ${pct(Math.min(0.99, Math.max(0.01, w)))}`; };
  // It also pops up beside League's surrender vote box while a vote is on, with what it comes from. Your screen share
  // sees the box (CameraBox.seeVote, share.vote), so it needs your League screen shared; not for a remake (before 2:30).
  const votePop = () => {
    const t = share && share.vote >= 2 && boardOk() && gameNow() >= 150 ? winText() : '', g = t && teamGold();
    return g ? { title: t, win: winChance() >= 0.5, lines: [`Gold ${goldText(g.gold)} · Kills ${g.kills[0]}–${g.kills[1]} · Towers ${g.towers[0]}–${g.towers[1]}`] } : null;
  };
  // A teammate's screen while you're dead: a friend in your room who lets teammates watch (Voice settings, In a game:
  // lendScreen, said in their 'me' as lend while they share their screen) sends you theirs while you wait to respawn,
  // straight from their PC like voice, and the overlay shows it in a corner: the first one alive on your team in this
  // game. Both sides check the other is a teammate in the same game, so the other team never gets it. {t:'watch', on}
  // asks for it (again every 5 s until it comes) and lets it go. It comes as a call of its own (metadata.screen), at
  // most 1280x720 and 1.2 Mbps so their game and voice don't feel it, and the overlay gets a 640 px picture of it 8
  // times a second (cam.img, as of cam.at).
  // ponytail: each app's own word on its team and champion decides who's a teammate, so a changed app could pretend;
  // that's why lending is off until you turn it on, for rooms of people you trust
  const mate = (p) => !!league && !!mine.team && p.team === mine.team && !!p.champ && (league.players || []).some((q) => q.team === p.team && q.champ === p.champ);
  const tell = (p, m) => { for (const c of p.conns) if (c.open) { try { c.send(m); } catch {} } };
  const camCv = document.createElement('canvas'), camG = camCv.getContext('2d');
  let cam = null; // the screen you're watching: { p, call, stop, img, at, asked }
  function camTick() { // every second
    const ok = (p) => !!p && p.lend && !p.dead && mate(p) && peers.get(idFor(p.slot)) === p;
    const want = opts.watchMates && boardOk() && !!league && mine.dead ? (cam && ok(cam.p) ? cam.p : [...peers.values()].sort((a, b) => a.slot - b.slot).find(ok)) : null;
    if (cam && cam.p !== want) camOff();
    if (!want) return;
    cam = cam || { p: want, call: null, stop: null, img: '', at: 0, asked: -Infinity };
    if (!cam.call && performance.now() - cam.asked >= 5000) { cam.asked = performance.now(); tell(want, { t: 'watch', on: true }); }
  }
  function camOff() {
    const c = cam;
    cam = null;
    if (!c) return;
    tell(c.p, { t: 'watch', on: false });
    if (c.stop) c.stop();
    if (c.call && ![...seen.values()].some((v) => v.call === c.call)) c.call.close();
  }
  // a screen's sound in stereo at 128 kbps, not a voice's mono 32: the sharer's encoder does what the watcher's answer asks
  const stereoSound = (sdp) => {
    const pt = (/a=rtpmap:(\d+) opus\/48000\/2/i.exec(sdp) || [])[1];
    return pt ? sdp.replace(new RegExp(`a=fmtp:${pt} [^\r\n]*`), (f) => f + ';stereo=1;maxaveragebitrate=128000') : sdp;
  };
  function screenIn(call) { // a screen coming in: taken only from the one you asked, for the overlay, your room or both
    const p = peers.get(call.peer), forCam = !!cam && cam.p === p, forSee = seen.has(p);
    if (!forCam && !forSee) return call.close();
    call.answer(undefined, { sdpTransform: stereoSound }); // nothing goes back
    if (forCam) camCall(call);
    if (forSee) seeCall(call, p);
  }
  function camCall(call) {
    const c = cam;
    if (c.call && c.call !== call) c.call.close();
    c.call = call;
    call.on('stream', (s) => {
      if (cam !== c || c.call !== call) return;
      if (c.stop) c.stop();
      c.stop = CameraBox.watch(s, 125, (src, w, h) => {
        const H = Math.round(Math.min(480, (640 * h) / w));
        if (camCv.width !== 640 || camCv.height !== H) Object.assign(camCv, { width: 640, height: H });
        camG.drawImage(src, 0, 0, 640, H);
        c.img = camCv.toDataURL('image/jpeg', 0.7);
        c.at = performance.now();
      });
    });
    call.on('close', () => { if (c.call === call) { c.call = null; if (c.stop) c.stop(); c.stop = null; } });
  }
  // lending yours: to each teammate who asked and is dead, while you share your screen; you're told once a game who
  const lends = new Map(), lendSaid = new Set(); let lendLogAt = 0, lendStatAt = 0; // a teammate -> { call, track }: the call carrying your screen to them
  // H.264 first in the offer: Chromium encodes it on the graphics card where it can (VP8 is always the CPU's), and the
  // watcher's answer keeps that order; a watcher without H.264 answers VP8
  const h264First = (sdp) => sdp.replace(/^(m=video \d+ [\w/]+ )([\d ]+)$/m, (m, head, pts) => {
    const h = new Set([...sdp.matchAll(/^a=rtpmap:(\d+) H264\//gm)].map((x) => x[1])), all = pts.split(' ');
    return head + [...all.filter((x) => h.has(x)), ...all.filter((x) => !h.has(x))].join(' ');
  });
  function lendSet(p, l) { // the call's size, frame rate and bit rate; again when a room watcher's tile changes size
    const pc = l.call.peerConnection;
    if (!pc) return;
    const full = l.room ? +opts.shareQ : 720, h = l.room && p.seeH ? Math.min(full, p.seeH) : full; // a dead teammate's is small: they're in a game
    const fps = l.room ? opts.shareFps : 10, rate = l.room ? Math.max(600000, Math.round((vRate(opts.shareQ, opts.shareFps) / 3) * (h / full) ** 2)) : 1200000;
    l.h = h;
    l.idle = !!(l.room && p.seeIdle); // they can't see it: nothing made or sent until they can (seeIdle)
    for (const x of pc.getSenders()) {
      if (!x.track || x.track.kind !== 'video') continue;
      const q = x.getParameters();
      if (!q.encodings || !q.encodings[0]) continue;
      Object.assign(q.encodings[0], { active: !l.idle, maxBitrate: rate, maxFramerate: fps, scaleResolutionDownBy: Math.max(1, (l.track.getSettings().height || h) / h) });
      // under load (a fight, a busy PC or upload) fewer frames, not a smaller picture: 'motion' alone let WebRTC drop
      // a 1080p share to 480x270 and keep it there
      q.degradationPreference = 'maintain-resolution';
      x.setParameters(q).catch(() => {});
    }
  }
  function lendTick() { // every second, and when a teammate asks
    const ok = (p) => !!share && !!peer && peers.get(idFor(p.slot)) === p && ((opts.lendScreen && !!p.watch && p.dead && mate(p)) || (opts.roomScreen && !!p.wantSee));
    for (const [p, l] of lends) {
      // a call whose path is down 10 s is closed, so the one below takes its place: a stuck one never came back
      const pc = l.call.peerConnection, down = !!pc && ['disconnected', 'failed', 'closed'].includes(pc.iceConnectionState);
      if (!down) l.okAt = performance.now();
      if (!ok(p) || performance.now() - l.okAt > 10000) { lends.delete(p); l.call.close(); l.track.stop(); if (l.sound) l.sound.stop(); }
      else {
        if (l.sound) l.sound.enabled = !!(opts.roomSound && p.wantSee && !p.seeIdle);
        if (l.on && l.room && (l.h !== Math.min(+opts.shareQ, p.seeH || Infinity) || l.idle !== !!p.seeIdle)) lendSet(p, l);
      }
    }
    for (const p of peers.values()) {
      if (lends.has(p) || !ok(p)) continue;
      const room = !!(opts.roomScreen && p.wantSee), sound = room && share.sound ? share.sound.clone() : null; // a dead teammate's has no sound: they're in a game
      if (sound) sound.enabled = !!opts.roomSound;
      const track = share.track.clone(), call = peer.call(idFor(p.slot), new MediaStream([track, sound].filter(Boolean)), { metadata: { screen: true }, sdpTransform: h264First });
      if (!call) { track.stop(); if (sound) sound.stop(); continue; }
      // scaled by the call, not the track: a track's constraints would change the one capture the recording uses too
      if (room) track.contentHint = 'motion'; // keeps the frame rate you picked; WebRTC's default for a screen drops it to keep text sharp
      const l = { call, track, sound, room, on: false, h: 0, okAt: performance.now() };
      lends.set(p, l);
      call.on('iceStateChanged', (st) => { if (st === 'connected') { l.on = true; lendSet(p, l); } });
      call.on('close', () => { track.stop(); if (sound) sound.stop(); if (lends.get(p) && lends.get(p).call === call) lends.delete(p); });
      const k = (league ? league.room : room) + p.slot + !!p.wantSee;
      if (!lendSaid.has(k)) { lendSaid.add(k); notify(p.wantSee ? `${nameOf(p)} is watching your screen.` : `${nameOf(p)} is watching your screen while they’re dead.`, true); }
    }
    if (lends.size && performance.now() - lendStatAt > 3000) { // what holds each watcher's back, for their tile; once a minute for the connection log too
      const log = performance.now() - lendLogAt > 60000;
      lendStatAt = performance.now();
      if (log) lendLogAt = lendStatAt;
      for (const [p, l] of lends) if (l.call.peerConnection) l.call.peerConnection.getStats().then((st) => {
        const of = (type) => [...st.values()].find((r) => r.type === type && r.kind === 'video'), r = of('outbound-rtp'), src = (of('media-source') || {}).framesPerSecond;
        if (!r) return;
        // What's new 250: under 5 frames a second from the screen itself is a still screen (a loading screen, a page
        // being read): Windows hands over a picture only when something on it changes, so the tile says so, not just "1 fps"
        const why = r.qualityLimitationReason && r.qualityLimitationReason !== 'none' ? r.qualityLimitationReason : src < 5 ? 'still' : 'none';
        if (log) clog(`screen to ${nameOf(p)}: ${r.frameWidth || 0}x${r.frameHeight || 0} ${Math.round(r.framesPerSecond || 0)} fps of the screen's ${Math.round(src || 0)}, held back by ${why}, ${r.encoderImplementation || '?'}`);
        if (l.room) tellOnce(p, { t: 'shq', why });
      }).catch(() => {});
    }
    shareSound();
  }
  // app 1.56: the share's sound filter (audio-capture.exe, its sound relay and the worklet) runs only while a friend
  // hears your screen: 10 s after the last one stops it sleeps, and the next one starts it again
  function shareSound() {
    const f = share && share.filteredAudio;
    if (!f || f.broken || !client.pauseFilteredAudio) return;
    const heard = [...lends.values()].some((l) => l.sound && l.sound.enabled);
    if (heard) f.quietAt = 0; else f.quietAt ||= performance.now();
    if (heard && f.paused) {
      f.paused = false;
      f.ctx.resume();
      client.startFilteredAudio().then((ok) => { if (!ok) throw new Error('not started'); }).catch((err) => { f.broken = true; console.warn('screen-share audio filter:', err); notify('Screen audio stopped. Share your screen again to bring it back.'); });
    } else if (!heard && !f.paused && performance.now() - f.quietAt > 10000) {
      f.paused = true;
      client.pauseFilteredAudio();
      f.ctx.suspend();
    }
  }
  // Screens in the room (opts.roomScreen, on, the toggle under Players in your room): while you share your screen
  // ('me' says see), everyone in the room sees it by itself in a tile in their room (#roomScreens), sent the same
  // way as lending above, to each one who asks ({t:'see', on}). Hide on a tile stops theirs and puts Show screen on
  // their card; hidden names are kept (lpc-screens-hidden). Games don't change who sees it (Rayan, 13 Nov: "fix it that
  // everyone can see it"; it was only your own team in a game, which cut it off for the room as a game started). Off:
  // yours isn't shown; you still see theirs. Sent at the Screen share quality under Players (a third of the recording rate: 1080p 30 fps is ~2.8 Mbps).
  // ponytail: one call per watcher; a room of 10 all watching one PC at 1080p 30 fps is ~25 Mbps up
  const canSee = (p) => !!p.see && peers.get(idFor(p.slot)) === p;
  const screensHidden = new Set(load('lpc-screens-hidden', []));
  const seen = new Map(); // a screen in your room -> { call, asked, tile, vid }
  function seeTick() { // every second
    for (const p of seen.keys()) if (!canSee(p) || screensHidden.has(nameOf(p))) seeOff(p);
    for (const p of peers.values()) {
      if (!canSee(p) || screensHidden.has(nameOf(p))) continue;
      let v = seen.get(p);
      if (!v) {
        const tile = document.createElement('figure');
        tile.className = 'screentile';
        tile.dataset.slot = p.slot;
        tile.innerHTML = '<figcaption><span></span><span><small class="shq"></small> <button class="btn small" type="button">Hide</button> <button class="btn small pop" type="button">Pop out</button> <button class="btn small pt" type="button">Point</button> <button class="btn small unzoom" type="button" hidden></button></span></figcaption><div class="scrwrap"><video autoplay playsinline controls tabindex="0"></video></div>';
        tile.querySelector('button').addEventListener('click', () => hideScreen(p, true));
        ptTile(tile, p);
        seen.set(p, (v = { call: null, asked: -Infinity, tile, vid: tile.querySelector('video'), callAt: 0, streamAt: 0, okAt: 0, restarts: 0, h: 0, why: '', statAt: 0, pip: null, z: 1, zx: 0, zy: 0 }));
        popTile(v);
        zoomTile(v, () => ptTo === p);
        bySlot($('screenGrid'), tile, p.slot);
      }
      if (v.call && screenFrozen(v, performance.now())) {
        const old = v.call;
        v.call = null;
        v.vid.srcObject = null;
        v.streamAt = 0;
        v.restarts++;
        v.asked = -Infinity;
        old.close(); // ask again below; the sender starts a fresh screen call
      }
      v.tile.querySelector('span').textContent = v.call ? `${nameOf(p)}’s screen` : `${nameOf(p)}’s screen: connecting…`;
      v.tile.querySelector('button').setAttribute('aria-label', `Hide ${nameOf(p)}’s screen`);
      const idle = seeIdle(v, p);
      if (!v.call && !idle && performance.now() - v.asked >= 5000) { v.asked = performance.now(); tell(p, { t: 'see', on: true, h: v.h }); }
      if (v.call && v.streamAt) {
        const h = seeWant(v);
        if (h !== v.h || idle !== v.idle) { v.h = h; v.idle = idle; v.idleAt = performance.now(); tell(p, { t: 'see', on: true, h, idle }); } // their app sends only that much
        // paused 2 minutes (a game behind League): the call goes too, so both apps free what it holds, and it's asked
        // for again once the tile can be seen
        if (idle && performance.now() - v.idleAt > 120e3) { const old = v.call; v.call = null; v.vid.srcObject = null; v.streamAt = 0; tell(p, { t: 'see', on: false }); old.close(); }
        else if (performance.now() - v.statAt > 3000 && v.call.peerConnection) { v.statAt = performance.now(); seeStats(v, p); }
      } else v.tile.querySelector('.shq').textContent = '';
    }
    if (ptTo && !seen.has(ptTo)) ptTo = null;
    ptShow();
    $('roomScreens').hidden = !seen.size;
    $('sideBtn').hidden = seen.size < 2 && !document.fullscreenElement;
  }
  // Side by side (What's new 121): every screen in the room full screen at once, 2 across (4 as 2x2, more 3 across);
  // the tiles themselves move, so nothing is decoded twice. Esc goes back.
  $('sideBtn').addEventListener('click', () => {
    const g = $('screenGrid');
    if (document.fullscreenElement === g) return void document.exitFullscreen().catch(() => {});
    g.style.setProperty('--cols', seen.size <= 2 ? seen.size : seen.size <= 4 ? 2 : 3);
    g.requestFullscreen().catch((e) => notify(`Couldn’t go full screen: ${e.message}`, true));
  });
  document.addEventListener('fullscreenchange', () => { $('sideBtn').textContent = document.fullscreenElement === $('screenGrid') ? 'Back' : 'Side by side'; });
  // full screen videos (What's new 139, Rayan: "this doesn't go away"): Chromium kept its control bar and shade over a
  // full screen screen share, so the bar and the mouse hide after 3 s of no mouse or keys while it plays, like any player
  let fsVids = [], fsIdle = 0;
  const fsShow = (on) => { for (const v of fsVids) { v.controls = on; v.style.cursor = on ? '' : 'none'; } };
  const fsWake = () => {
    if (!fsVids.length) return;
    fsShow(true);
    clearTimeout(fsIdle);
    fsIdle = setTimeout(() => { if (fsVids.some((v) => !v.paused)) fsShow(false); }, 3000);
  };
  document.addEventListener('fullscreenchange', () => {
    clearTimeout(fsIdle); fsShow(true);
    const f = document.fullscreenElement;
    fsVids = !f ? [] : f.matches('video[controls]') ? [f] : [...f.querySelectorAll('video[controls]')];
    fsWake();
  });
  for (const ev of ['mousemove', 'mousedown', 'keydown']) document.addEventListener(ev, fsWake, { passive: true });
  document.addEventListener('pause', fsWake, true);
  // Zoom (What's new 121): Ctrl + scroll or a touchpad pinch on a screen zooms in at the pointer (1x to 4x), a drag
  // moves around while zoomed (unless you're pointing), and the button with the zoom on it goes back to 1x. Only a
  // CSS transform, so it costs nothing; zoomed in, seeWant asks the sharer for a sharper picture.
  function zoomTile(v, pointing) {
    const vid = v.vid, wrap = vid.parentElement, b = v.tile.querySelector('.unzoom');
    const apply = () => {
      const w = wrap.clientWidth, h = wrap.clientHeight;
      v.zx = Math.min(0, Math.max(w - w * v.z, v.zx)); // the picture always covers the tile
      v.zy = Math.min(0, Math.max(h - h * v.z, v.zy));
      vid.style.transform = v.z > 1 ? `translate(${v.zx}px, ${v.zy}px) scale(${v.z})` : '';
      vid.controls = v.z === 1; // the controls would zoom too
      b.hidden = v.z === 1;
      b.textContent = `${v.z.toFixed(1)}x · Reset`;
    };
    wrap.addEventListener('wheel', (e) => {
      if (e.defaultPrevented || (!e.ctrlKey && v.z === 1)) return; // Remote help had it; plain scrolling scrolls the page until you've zoomed
      e.preventDefault();
      const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, z = Math.min(4, Math.max(1, v.z * Math.exp(-e.deltaY / 300)));
      v.zx = x - ((x - v.zx) * z) / v.z; // the spot under the pointer stays put
      v.zy = y - ((y - v.zy) * z) / v.z;
      v.z = z;
      apply();
    }, { passive: false });
    let drag = null;
    wrap.addEventListener('pointerdown', (e) => { if (v.z > 1 && e.button === 0 && !pointing() && !v.tile.classList.contains('controlling')) { drag = { x: e.clientX - v.zx, y: e.clientY - v.zy }; wrap.setPointerCapture(e.pointerId); e.preventDefault(); } });
    wrap.addEventListener('pointermove', (e) => { if (drag) { v.zx = e.clientX - drag.x; v.zy = e.clientY - drag.y; apply(); } });
    wrap.addEventListener('pointerup', () => { drag = null; });
    b.addEventListener('click', () => { v.z = 1; v.zx = v.zy = 0; apply(); });
  }
  // Point on a friend's screen tile (from AnyDesk, app 1.27 on their side) shows your pointer and what you draw on their
  // screen ({t:'pt', x, y, d while your button is down}), which works even inside games, as it only draws. Their app
  // answers {t:'pt', no} once when it can't.
  let ptTo = null, ptQ = null, ptAt = 0; // the friend whose screen you point at; your newest point not sent yet; when the last one went
  const tellOnce = (p, m) => { const c = [...p.conns].find((x) => x.open); if (c) try { c.send(m); } catch {} }; // tell sends on each link: a point mustn't arrive twice
  const vidAt = (vid, ev) => { // where on their screen, past the black bars
    const r = vid.getBoundingClientRect(), w = vid.videoWidth, h = vid.videoHeight, k = Math.min(r.width / w, r.height / h);
    const x = (ev.clientX - r.left - (r.width - w * k) / 2) / (w * k), y = (ev.clientY - r.top - (r.height - h * k) / 2) / (h * k);
    return w && h && x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x: +x.toFixed(4), y: +y.toFixed(4) } : null;
  };
  function ptTile(tile, p) {
    const vid = tile.querySelector('video'), pointing = () => ptTo === p;
    tile.querySelector('.pt').addEventListener('click', () => { ptTo = ptTo === p ? null : p; ptShow(); });
    vid.addEventListener('mousemove', (ev) => { const q = pointing() && vidAt(vid, ev); if (q) ptSend({ ...q, d: (ev.buttons & 1) === 1 }); });
    vid.addEventListener('mousedown', (ev) => { if (pointing() && ev.button === 0) { ev.preventDefault(); const q = vidAt(vid, ev); if (q) ptSend({ ...q, d: true }); } });
    vid.addEventListener('mouseup', (ev) => { if (pointing() && ev.button === 0) { const q = vidAt(vid, ev); if (q) ptSend({ ...q, d: false }); } });
  }
  function ptSend(q) { // at most every 30 ms, the newest too
    if (!ptQ) setTimeout(() => { const t = ptQ; ptQ = null; if (ptTo && t) { tellOnce(ptTo, { t: 'pt', ...t }); ptAt = performance.now(); } }, Math.max(0, ptAt + 30 - performance.now()));
    ptQ = q;
  }
  async function ptMsg(p, m) { // a friend you share your screen with points at it; or theirs can't show yours (no)
    if (typeof m.no === 'string') { if (ptTo === p) { ptTo = null; ptShow(); notify(`${nameOf(p)}: ${m.no.slice(0, 120)}`, true); } return; }
    if (!lends.has(p) || !Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
    const why = !opts.letPoint ? 'They turned off pointing on their screen.' : !client || !client.point ? (client ? 'Their Premade app needs updating to show your pointer.' : 'They need the Premade app for Windows to see your pointer.')
      : await client.point({ x: m.x, y: m.y, d: m.d === true, who: nameOf(p), c: p.slot });
    if (why) { if (!p.ptNo) tellOnce(p, { t: 'pt', no: why }); p.ptNo = true; return; } // once
    p.ptNo = false;
    if (!p.ptSaid) { p.ptSaid = true; notify(`${nameOf(p)} is pointing at your screen. Turn it off under Players in your room.`, true); }
  }
  function ptShow() {
    for (const [p, v] of seen) {
      v.tile.querySelector('.pt').textContent = ptTo === p ? 'Stop pointing' : 'Point';
      v.tile.classList.toggle('pointing', ptTo === p);
      v.vid.controls = ptTo !== p; // its own clicks would pause it
    }
  }
