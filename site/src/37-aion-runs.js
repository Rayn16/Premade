  // ---- an Aion 2 run's boss fights (Rayan, 2026-11-06: "auto record only the boss fights"; app 1.42, 2026-11-07: keep the
  // kill, no menus or walking, named fights, a timeline file, bosses you don't target). Once a second the run's video is
  // read: the cyan gauge under a target's health bar with its red or yellow name above it, the health bar's fill, the red
  // cast bar above the skill bar ("<cast> <seconds left>", which shows for a boss you don't target too) and the white
  // "<name> Defeated" banner, the text by Tesseract (augLoad) only when it's there. A stretch with 20 s or more of boss
  // (gaps up to 45 s joined) is a fight; it's kept only with a kill banner or a boss that died in that dungeon before, and
  // runs to its banner + 5 s (a banner up to 20 s after the bar goes). When the run ends each one is marked with its
  // boss's name, with Keep only the boss fights on the video is cut down to them, and <video>.json beside it has the
  // bosses, kills, respawns, casts and health read.
  // ponytail: places measured on Rayan's 2560x1440 videos (6-7 Nov 2026) as shares of the screen; another UI size needs
  // measuring again. Nothing read by Tesseract at all (it failed): the gauge's fights are kept as before.
  // top reaches down to a Level 4 dungeon's "Transcendence Complete" (y 0.137-0.149 on Rayan's 8-9 Nov videos): its last boss's kill, with no Defeated banner
  const RUN_AT = { name: [0.4492, 0.025, 0.1133, 0.0181], hp: [0.4219, 0.0479, 0.157, 0.0049], cast: [0.4375, 0.7861, 0.125, 0.0208], top: [0.3906, 0.0278, 0.2188, 0.13],
    quest: [0.8781, 0.25, 0.0121, 0.1111] }; // the quest tracker's gold diamond: its row (y 380-402 in a party dungeon, 478-500 in a challenge) has the dungeon's name
  const RUN_INK = { // how much a pixel is text, 0 to 1 (over 0.5 counts): kept soft for Tesseract, which reads the game's thin outlined letters better that way
    name: (r, g, b) => Math.max(r - Math.max(g, b) - 50, Math.min(r, g) - b - 60) / 80, // red: a higher level than you; yellow: yours
    red: (r, g, b) => +(r > 140 && g < 90 && b < 90), gold: (r, g, b) => (r > 140 ? Math.min(r, g) - b - 10 : 0) / 40,
    white: (r, g, b) => (Math.min(r, g, b) - 130) / 70, top: (r, g, b) => (Math.min(r, g, b) - 160) / 60 };
  const bossCv = document.createElement('canvas'), runCvs = {};
  function bossBar(src, w, h) { // at the screen's own size: the gauge is a line 2-3 px high
    const W = Math.round(w * 0.118), H = Math.round(h * 0.01);
    if (bossCv.width !== W || bossCv.height !== H) Object.assign(bossCv, { width: W, height: H });
    const g = bossCv.getContext('2d', { willReadFrequently: true });
    g.drawImage(src, Math.round(w * 0.441), Math.round(h * 0.076), W, H, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 150 && d[i + 2] > 150 && d[i] < 120) n++;
    return n > 0.03 * W * H;
  }
  function runCrop(src, w, h, k, at = RUN_AT[k]) { // one of RUN_AT's places (or at), at the screen's own size
    const [x, y, cw, ch] = at, W = Math.max(1, Math.round(w * cw)), H = Math.max(1, Math.round(h * ch)), c = (runCvs[k] = runCvs[k] || document.createElement('canvas'));
    if (c.width !== W || c.height !== H) Object.assign(c, { width: W, height: H });
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(src, Math.round(w * x), Math.round(h * y), W, H, 0, 0, W, H);
    return g.getImageData(0, 0, W, H);
  }
  const runShare = (img, ink) => { const d = img.data; let n = 0; for (let i = 0; i < d.length; i += 4) if (ink(d[i], d[i + 1], d[i + 2]) > 0.5) n++; return (n * 4) / d.length; };
  function runInk(img, ink, k) { // its text black on white, k times the size: what Tesseract reads best
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), o = new ImageData(img.width, img.height), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const v = 255 - 255 * Math.min(1, Math.max(0, ink(d[i], d[i + 1], d[i + 2]))); o.data[i] = o.data[i + 1] = o.data[i + 2] = v; o.data[i + 3] = 255; }
    c.getContext('2d').putImageData(o, 0, 0);
    const big = Object.assign(document.createElement('canvas'), { width: img.width * k, height: img.height * k }), g = big.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(c, 0, 0, big.width, big.height);
    return big;
  }
  function runHp(img) { // the health bar's fill from the left, in %: yellow-green filled, dark empty; null if it isn't there
    const { width: W, height: H, data: d } = img;
    let end = -1;
    for (let x = 0; x < W; x++) {
      let n = 0;
      for (let y = 0; y < H; y++) { const i = (y * W + x) * 4; if (Math.max(d[i], d[i + 1]) > 150 && d[i + 2] < 140) n++; }
      if (n * 2 > H) { if (end < 0 && x > W * 0.015) return null; if (x - end > W * 0.02 && end >= 0) break; end = x; }
    }
    return end < 0 ? null : Math.round((100 * (end + 1)) / W);
  }
  function runRead(r, cv, done) { // Tesseract on cv, one at a time, then done(text); at most 3 waiting
    if (r.ocrN > 2) return;
    r.ocrN = (r.ocrN || 0) + 1;
    r.ocr = r.ocr || augLoad('6', '');
    r.ocrQ = (r.ocrQ || Promise.resolve()).then(() => r.ocr).then((w) => w.recognize(cv)).then((x) => { r.ocrOk = true; done(x.data.text.replace(/\s+/g, ' ').trim()); }, () => {}).finally(() => r.ocrN--);
  }
  const runBosses = () => load('lpc-aion-run-bosses', {}); // { map: [boss names that died there] }
  function runName(r, text) { // a boss name read: letters only, and one read before if it's nearly that
    const s = text.replace(/[^A-Za-z' -]/g, '').replace(/\s+/g, ' ').trim(), k = augKey(s);
    if ((s.match(/[A-Za-z]/g) || []).length < 4) return '';
    let best = s, top = 0.75;
    const own = guide.map === r.map ? guide.bosses : []; // the dungeon's bosses (its guide files) win even read a bit worse: "B Ruthili Pain" is Ruthilis of Pain (8 Nov)
    for (const n of new Set([...own, ...r.names.map((x) => x[1]), ...Object.values(runBosses()).flat()])) {
      const v = (k.includes(augKey(n)) ? 1 : 1 - lev(k, augKey(n)) / Math.max(k.length, augKey(n).length, 1)) + (own.includes(n) ? 0.15 : 0); // a banner's misread first line before the name
      if (v > top) { top = v; best = n; }
    }
    return best;
  }
  function runFrame(r, src, w, h) {
    const t = Math.round((Date.now() - r.at) / 1000), gauge = bossBar(src, w, h), nm = runCrop(src, w, h, 'name'), named = runShare(nm, RUN_INK.name) > 0.012;
    const boss = () => { if (r.boss[r.boss.length - 1] !== t) r.boss.push(t); r.seen = Date.now(); };
    if (gauge && named) { // a boss you target: its name now and then, its health when it changes
      boss();
      const hp = runHp(runCrop(src, w, h, 'hp'));
      if (hp !== null && !(t - r.hpAt <= 10 && hp <= r.hpLast + 20)) { r.nameAt = -99; r.barAt = t; } // another fight (after a gap, or back at full health): its name now, for Live fight (liveName)
      if (hp !== null && (hp !== r.hpLast || t - r.hpAt > 10)) { r.hpLast = hp; r.hp.push([t, hp]); } // and again after a gap: another fight
      if (hp !== null) r.hpAt = t;
      if (!(t - r.nameAt < 20)) { r.nameAt = t; runRead(r, runInk(nm, RUN_INK.name, 3), (s) => { const n = runName(r, s); if (n) r.names.push([t, n]); }); }
    }
    const cast = runCrop(src, w, h, 'cast');
    if (runShare(cast, RUN_INK.red) > 0.08) { // the cast bar: a blood pool is red too, so it counts once its text reads
      if (!r.castAt) {
        r.castAt = t;
        runRead(r, runInk(cast, RUN_INK.white, 3), (s) => {
          const name = s.replace(/\d+(?:\.\d)?/g, '').replace(/[^A-Za-z' ]/g, ' ').replace(/\s+/g, ' ').trim(), secs = /(\d+(?:\.\d)?)\D*$/.exec(s); // "<cast> <seconds left>" between the bar's end marks
          if (/[A-Za-z]{3}/.test(name) && r.castAt === t) { r.casts.push({ t, name, secs: secs ? (secs[1].includes('.') ? +secs[1] : secs[1] / 10) : null }); r.castOk = t; } // it always shows tenths: a lost dot
        });
      }
      if (r.castOk === r.castAt) boss();
    } else r.castAt = 0;
    if (guide.map === r.map && guide.dungeon) r.dungeon = guide.dungeon; // the guide's files name it (or you did)
    else if (t < 300 && !(t - r.questAt < 10) && isDungeon(r.map) && !aionMapNames[r.map]) { r.questAt = t; runQuest(r, src, w, h); }
    if (named || runHp(runCrop(src, w, h, 'hp')) !== null) return; // the banner comes once the target's bar has gone (its own cyan line passes for the gauge)
    const top = runCrop(src, w, h, 'top'), white = runShare(top, RUN_INK.top);
    if (white > 0.01 && Math.abs(white - (r.topWas || 0)) > 0.002 && !(t - r.topAt < 2)) { // a banner, read when it changes
      r.topAt = t; r.topWas = white;
      runRead(r, runInk(top, RUN_INK.top, 2), (s) => {
        const p = s.split(/\s*Defeated\b/), who = (p.length > 2 ? p[1] : p[0]).trim(), done = /\bComplete\b/i.test(s) && t - (r.boss[r.boss.length - 1] ?? -99) <= 30; // "Boss Defeated" over "<name> Defeated"; not your own death; Complete only just after a boss
        if ((done || (p.length > 1 && !/\b(you|been|were|was)\b/i.test(who))) && !r.kills.some((k) => t - k.t < (done ? 60 : 10))) { // the Complete screen stays up a while
          r.kills.push({ t, name: done ? (guide.map === r.map && Object.keys(guide.seeds).pop()) || '' : /^boss$/i.test(who) ? '' : runName(r, who) }); // Complete: the guide's last boss
          r.seen = Date.now();
        }
      });
    }
  }
  function runQuest(r, src, w, h) { // a dungeon not named yet: its name from the quest tracker, the same twice in its first 5 minutes
    const img = runCrop(src, w, h, 'quest'), { width: W, height: H, data: d } = img;
    const rows = Array.from({ length: H }, (_, y) => { let n = 0; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (RUN_INK.gold(d[i], d[i + 1], d[i + 2]) > 0.5) n++; } return n; });
    const most = Math.max(...rows), on = rows.map((n, y) => (n * 2 >= most ? y : -1)).filter((y) => y >= 0);
    if (most < 3) return;
    const row = (on[0] + on[on.length - 1]) / 2; // the diamond's middle
    const [, y0, , qh] = RUN_AT.quest, mid = y0 + (qh * row) / H;
    runRead(r, runInk(runCrop(src, w, h, 'qtext', [0.8891, mid - 0.009, 0.1031, 0.018]), RUN_INK.gold, 3), (s) => {
      const n = s.replace(/[^A-Za-z' -]/g, '').replace(/\s+/g, ' ').trim(); // not a quest ("[Lv. 46] ...") nor an objective of the dungeon: one seen once
      if (/^\W*[Il|]?\s*L[vy]\b/i.test(s) || n.length < 4 || aionMapNames[r.map]) return; // "[Lv" read as "ILy" too (Deus Research Base, 9 Nov)
      if (r.quest !== n) { r.quest = n; return; }
      aionMapNames[r.map] = n.slice(0, 40); // ponytail: a dungeon showing an objective from the start (Draupnir: "Forgotten Commander") gets that; renamed on the Recording page
      store.set('lpc-aion-maps', JSON.stringify(aionMapNames));
    });
  }
  function bossFights(r) { // -> [{ a, z (s in the video), name, kill }]: the fights worth keeping
    const out = [], known = runBosses()[r.map] || [], read = !!r.ocrOk;
    for (const t of r.boss) { const l = out[out.length - 1]; if (l && t - l[1] <= 45) { l[1] = t; l[2]++; } else out.push([t, t, 1]); }
    const fights = out.filter((f) => f[2] >= 20).map(([a, z]) => {
      const kill = r.kills.find((k) => k.t >= a && k.t <= z + 20), names = r.names.filter(([t]) => t >= a && t <= z).map((x) => x[1]);
      const name = (kill && kill.name) || names.sort((x, y) => names.filter((n) => n === y).length - names.filter((n) => n === x).length)[0] || '';
      return { a: Math.max(0, a - 10), z: Math.max(z, kill ? kill.t : z) + 5, name, kill: kill ? kill.t : null };
    }).filter((f) => !read || f.kill !== null || known.includes(f.name));
    // ponytail: a kill with no fight around it (a boss you never targeted, with no cast read): its last minute
    for (const k of r.kills) if (!fights.some((f) => k.t >= f.a && k.t <= f.z)) fights.push({ a: Math.max(0, k.t - 60), z: k.t + 5, name: k.name, kill: k.t });
    const joined = [];
    for (const f of fights.sort((x, y) => x.a - y.a)) { const l = joined[joined.length - 1]; if (l && f.a <= l.z) l.z = Math.max(l.z, f.z); else joined.push(f); } // overlaps joined
    return joined;
  }
  function bossWatch(r, map, open) {
    Object.assign(r, { run: true, map, open, boss: [], names: [], hp: [], casts: [], kills: [], re: [], deaths: [], seen: Date.now() });
    const t = r.stream.getVideoTracks()[0].clone(), stop = CameraBox.watch(new MediaStream([t]), 1000, (src, w, h) => runFrame(r, src, w, h));
    r.unwatch = () => {
      stop();
      t.stop();
      r.ocrDone = (r.ocrQ || Promise.resolve()).then(() => r.ocr && r.ocr.then((w) => w.terminate())).catch(() => {}); // Tesseract's worker goes with the run
    };
    r.after = async (name) => {
      await r.ocrDone;
      const fights = bossFights(r), parts = fights.map((f) => [f.a, f.z]), label = (k) => fights[k].name || `Boss fight ${k + 1}`;
      if (open && !fights.length) { // started by a boss bar outside a dungeon, and no boss after all (a training dummy): not kept, nor started there again for 30 min
        runNo[map] = Date.now() + 1800000;
        await client.gameVideo('trash', name).catch(() => {});
        delete vidMarks[name];
        return store.set('lpc-vid-marks', JSON.stringify(vidMarks));
      }
      const bosses = runBosses(), died = fights.filter((f) => f.kill !== null && f.name);
      if (died.length) { bosses[map] = [...new Set([...(bosses[map] || []), ...died.map((f) => f.name)])].slice(-20); store.set('lpc-aion-run-bosses', JSON.stringify(bosses)); }
      const cut = fights.length && opts.aionBoss && (await keepOnly(name, parts, label));
      if (fights.length && !cut) { vidMarks[name] = [...(vidMarks[name] || []), ...fights.map((f, k) => ({ s: f.a + 10, from: f.a, text: label(k) }))].sort((x, y) => x.s - y.s); store.set('lpc-vid-marks', JSON.stringify(vidMarks)); }
      const at = (t) => { if (!cut) return t; let o = 0; for (const [a, z] of parts) { if (t >= a && t <= z) return o + t - a; o += z - a; } return null; }; // a second of the run in the saved video
      const keep = (l, f) => l.map((x) => { const s = at(x.t ?? x[0]); return s === null ? null : f(x, s); }).filter((x) => x !== null);
      const tl = { // the run's timeline beside its video, times in seconds of that video (parts: what was kept of the whole run)
        game: 'Aion 2', map, dungeon: r.dungeon || aionMapNames[map] || null, start: new Date(r.at).toISOString(), parts: cut ? parts : null,
        bosses: fights.map((f, k) => ({ name: label(k), from: at(f.a), to: at(f.z), kill: f.kill === null ? null : at(f.kill), hp: keep(r.hp.filter(([t]) => t >= f.a && t <= f.z), (x, s) => [s, x[1]]) })),
        kills: keep(r.kills, (x, s) => ({ t: s, name: x.name || null })), respawns: keep(r.re.map((t) => ({ t })), (x, s) => s),
        casts: keep(r.casts, (x, s) => ({ t: s, name: x.name, secs: x.secs })), marks: vidMarks[name] || [],
        deaths: keep(r.deaths, (x, s) => ({ t: s, name: x.name, me: x.me })), // Live fight's, when it's on (What's new 133)
      };
      client.gameVideo('json', name, JSON.stringify(tl)).catch(() => {});
      runKeep(name, tl);
    };
  }
  function runDeaths(r, f, all) { // Live fight's deaths (a party player's HP going to 0, or anyone's with all) as seconds of the run
    if (!f.active) return; // a fight that's over: its deaths came while it was on, or before the run
    const t = Math.round((Date.now() - r.at) / 1000), since = t - (f.secs | 0) - 15;
    // a player's count is of their deaths in this fight's time (so another target's fight then has them too): only more
    // than the run already has for them since it began is new
    // ponytail: a player first shown as "Player 123" and named later counts their earlier deaths again; a death event from
    // client/aionlive.js would end that (an app change)
    for (const p of f.players) {
      if (!all && !p.me && !p.party) continue;
      const had = r.deaths.filter((d) => d.name === p.name && d.t >= since).length;
      for (let i = had; i < (p.deaths | 0) && r.deaths.length < 500; i++) r.deaths.push({ t, name: p.name, me: !!p.me });
    }
  }
  function runFought(f) { // a fight Live fight finished: a boss kill the screen didn't read (Talisra, 8-9 Nov: no Defeated banner) goes on the run's video
    const r = screenRec && screenRec.run ? screenRec : null, z = r ? Math.round((f.at - r.at) / 1000 + f.secs) : 0;
    if (!f.killed || !f.target) return;
    if (r && r.boss.some((t) => t >= z - f.secs && t <= z) && !r.kills.some((k) => Math.abs(k.t - z) < 15)) r.kills.push({ t: z, name: f.target });
  }
  const RUN_TOWN = new Set([0, 901, 1010, 1110]); // the lobby, character select and the two towns (Rayan's log, 16 Oct to 5 Nov)
  let runSpot = 0, runNo = {}; // seconds in a row with a boss bar outside a dungeon; maps where one turned out not to be a boss: until when
  function bossSpot(src, w, h) { // app 1.42: a boss bar on a map that isn't a dungeon (a field boss, new content) records a run too; on Live fight's frames, so it costs two small reads a second
    if (!opts.aionRec || screenRec || !crumb || RUN_TOWN.has(crumb.map) || isDungeon(crumb.map) || Date.now() < (runNo[crumb.map] || 0)) { runSpot = 0; return; }
    runSpot = bossBar(src, w, h) && runShare(runCrop(src, w, h, 'name'), RUN_INK.name) > 0.012 ? runSpot + 1 : 0;
    if (runSpot >= 5) { runSpot = 0; runStart(crumb.map, true); }
  }
  // a video cut down to parts ([[from, to] s] in order) by the app, and its marks inside them moved with them; label(k):
  // a mark at each part's start + 10 s. Says whether it was cut.
  async function keepOnly(name, parts, label) {
    if (!parts.length || !(await client.gameVideo('cut', name, parts).catch(() => false))) return false;
    const old = vidMarks[name] || [];
    let at = 0; // each part's start in the cut video
    vidMarks[name] = parts.flatMap(([a, z], k) => {
      const m = [...(label ? [{ s: at + 10, from: at, text: label(k) }] : []), ...old.filter((x) => x.s >= a && x.s <= z).map((x) => ({ ...x, s: at + x.s - a, from: Math.max(at, at + (x.from ?? x.s - 10) - a) }))];
      at += z - a;
      return m;
    });
    store.set('lpc-vid-marks', JSON.stringify(vidMarks));
    return true;
  }
  // ---- Aion 2 run review on the Recording page (What's new 133; Rayan's owner review 7 Nov 2026, items 44, 45, 37): each
  // run's timeline, as written beside its video but without its health readings, in lpc-aion-runs (newest 60 runs, kept
  // after a video goes so your best still counts it). Under each recording a strip: its boss fights (gold when
  // killed), casts (red ticks) and deaths (skulls), each fight's time from the pull against your best, and which cast was
  // up at each death.
  let aionRunTl = load('lpc-aion-runs', {});
  function runKeep(name, tl) {
    const { marks, ...t } = tl;
    aionRunTl[name] = { ...t, bosses: t.bosses.map(({ hp, ...b }) => ({ ...b, pull: hp && hp.length ? hp[0][0] : null })) };
    aionRunTl = Object.fromEntries(Object.entries(aionRunTl).sort(([, a], [, b]) => (a.start < b.start ? 1 : -1)).slice(0, 60));
    store.set('lpc-aion-runs', JSON.stringify(aionRunTl));
  }
  const runNamed = (b) => !!b.name && !/^Boss fight \d+$/.test(b.name);
  // the pull: the boss's first health reading, or 10 s after the fight's start (it's kept from 10 s before the bar showed);
  // null for a kill with no fight read around it (its last minute is kept): no time for it
  // ponytail: that kind is told by its shape (60 s to the kill, 5 s after); a flag in the timeline would be surer
  const runPull = (b) => b.pull ?? (b.kill != null && b.kill - b.from === 60 && b.to - b.kill === 5 ? null : Math.min(b.from + 10, b.kill ?? b.to));
  const runSecs = (b) => { const p = runPull(b); return b.kill != null && p != null ? b.kill - p : null; }; // from the pull to the kill
  // Live fight's deaths, or (Live fight off, or a run before What's new 133) each time you came back in
  const runDeathsOf = (tl) => (tl.deaths && tl.deaths.length ? tl.deaths : (tl.respawns || []).map((t) => ({ t, name: '', me: true, re: true })));
  const runBossAt = (tl, d) => tl.bosses.find((b) => d.t >= b.from && d.t <= b.to + (d.re ? 60 : 0)); // coming back in is after the death
  function runCastAt(tl, d) { // the cast up at a death: the last one before it, if its countdown (or 10 s) still ran; a minute before coming back in
    const c = (tl.casts || []).filter((x) => x.t <= d.t).pop();
    return c && d.t - c.t <= (d.re ? 60 : (c.secs ?? 10) + 2) ? c.name : '';
  }
  let runStatsOf = null, runStatsWere = null;
  function runStats() { // boss name -> { name, tries, killed, kills: [s from the pull], deaths (yours), casts: { cast: your deaths } }; again only after a new run
    if (runStatsOf === aionRunTl) return runStatsWere;
    const by = {};
    for (const tl of Object.values(aionRunTl)) {
      for (const b of tl.bosses) if (runNamed(b)) {
        const o = (by[b.name] = by[b.name] || { name: b.name, tries: 0, killed: 0, kills: [], deaths: 0, casts: {} });
        o.tries++;
        if (runSecs(b) != null) o.kills.push(runSecs(b));
        if (b.kill != null) o.killed++;
      }
      for (const d of runDeathsOf(tl)) {
        const b = runBossAt(tl, d), o = b && runNamed(b) && by[b.name], c = o && runCastAt(tl, d);
        if (!o || !d.me) continue; // yours (or each time you came back in); your party's show on the strip
        o.deaths++;
        if (c) o.casts[c] = (o.casts[c] || 0) + 1;
      }
    }
    runStatsOf = aionRunTl;
    return (runStatsWere = by);
  }
  const runTop = (casts) => Object.entries(casts).sort((a, b) => b[1] - a[1])[0] || null; // [cast, deaths]
  function runStrip(name, tl, stats) {
    const box = Object.assign(document.createElement('div'), { className: 'runrev' }), bar = Object.assign(document.createElement('div'), { className: 'runbar' }), deaths = runDeathsOf(tl);
    const pic = vidPics[name], L = Math.max(1, (pic && pic[1]) || 0, ...tl.bosses.map((b) => b.to), ...deaths.map((d) => d.t)), at = (t) => `${Math.min(100, (100 * Math.max(0, t)) / L).toFixed(2)}%`;
    const go = (cls, label, left, width, from, s, text) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: cls, title: label, textContent: cls === 'rd' ? '☠' : '' });
      b.setAttribute('aria-label', label);
      b.style.left = at(left);
      if (width != null) b.style.width = at(width);
      b.addEventListener('click', () => playGame(name, [{ s, from: Math.max(0, from), text }]));
      return b;
    };
    const line = [];
    for (const b of tl.bosses) {
      const best = stats[b.name] && stats[b.name].kills.length ? Math.min(...stats[b.name].kills) : null, secs = runSecs(b);
      const said = `${b.name}: ${b.kill != null && secs == null ? 'killed' : secs != null ? `killed in ${mmss(secs)}${runNamed(b) && best != null && best < secs ? `, best ${mmss(best)}` : runNamed(b) && best === secs ? ', your best' : ''}` : 'no kill'}`;
      bar.append(go(`rb${b.kill != null ? ' kill' : ''}`, said, b.from, b.to - b.from, b.from, b.to - 5, b.name));
      line.push(said);
    }
    for (const c of tl.casts || []) { const el = Object.assign(document.createElement('span'), { className: 'rc', title: c.name }); el.style.left = at(c.t); bar.append(el); }
    const casts = {};
    for (const d of deaths) {
      const c = runCastAt(tl, d), who = d.re ? 'Came back in' : `${d.me ? 'You' : d.name} died`;
      if (c) casts[c] = (casts[c] || 0) + 1;
      bar.append(go('rd', `${who} at ${mmss(d.t)}${c ? `, during ${c}` : ''}`, d.t, null, d.t - 10, d.t, who));
    }
    const top = runTop(casts), re = deaths.length && deaths[0].re;
    if (deaths.length) line.push(`${deaths.length} ${re ? 'time' : 'death'}${deaths.length > 1 ? 's' : ''}${re ? ' back in' : ''}${top ? `: ${top[1]} of ${deaths.length} during ${top[0]}` : ''}`);
    box.append(bar, Object.assign(document.createElement('div'), { className: 'runline', textContent: line.join(' · ') || 'No boss fight read in this run.' }));
    return box;
  }
  // ---- Aion 2 boss files (owner review 42, 2026-11-07): one small file per boss in aion/bosses/ (index.json: { map:
  // { dungeon, bosses: [file names, in order] } }). In a dungeon they name it and its bosses for the run reader.
  let bossIdx = null;
  const bossFiles = {};
  const guideIndex = () => (bossIdx = bossIdx || fetch('aion/bosses/index.json').then((r) => r.json()).catch(() => { bossIdx = null; return {}; }));
  const bossFile = (f) => (bossFiles[f] = bossFiles[f] || fetch(`aion/bosses/${f}.json`).then((r) => r.json()).catch(() => { delete bossFiles[f]; return null; }));
  const guide = { map: 0, dungeon: '', bosses: [], seeds: {} };
  async function guideEnter(map) { // a map loaded: a dungeon's name and bosses
    if (map === guide.map) return;
    Object.assign(guide, { map, dungeon: '', bosses: [], seeds: {} });
    if (!isDungeon(map)) return;
    const e = (await guideIndex())[map], seeds = e ? (await Promise.all(e.bosses.map(bossFile))).filter(Boolean) : [];
    if (guide.map !== map) return;
    guide.dungeon = (e && e.dungeon) || aionMapNames[map] || '';
    guide.seeds = Object.fromEntries(seeds.map((s) => [s.name, s]));
    guide.bosses = [...new Set([...seeds.map((s) => s.name), ...(runBosses()[map] || [])])];
  }
  let aionMapNames = load('lpc-aion-maps', {}); // a dungeon's name, read off the quest tracker
  $('recsFolder').addEventListener('click', () => client.gameVideo('folder'));
  // a match's highlights, from League's game events (league.events, as client/main.js's moments reads them), read
  // every second (clipMoments) while it records: s is
  // seconds into its video, from the game clock less how long the video had been recording when it was first read
  // ponytail: lands within a second or two of the moment; a pause in a custom game moves the later ones
  const OBJ = { dragon: 'Dragon', elder: 'Elder Dragon', baron: 'Baron', herald: 'Rift Herald', grubs: 'Voidgrubs' };
  let vidMarks = load('lpc-vid-marks', {});
  function marksOf(ev, t0, team) {
    const multis = ev.filter((e) => e.e === 'multi'), out = [];
    for (const e of ev) {
      const ours = !!team && e.team === team;
      const text = e.e === 'multi' ? MULTI[Math.min(5, e.n)]
        : e.e === 'kill' ? (e.on ? 'You died' : multis.some((m) => m.t >= e.t && m.t - e.t < 11) ? '' : 'Your kill') // a multikill's kills are in it
        : e.e === 'assist' ? 'Your assist' // app 1.20
        : e.e === 'ace' ? (ours ? 'Your team’s Ace' : 'Your team was aced')
        : OBJ[e.e] ? `${ours ? 'Your team' : 'The enemy'} ${e.stolen ? 'stole' : 'took'} ${OBJ[e.e]}`
        : e.e === 'tower' || e.e === 'inhib' ? `${e.of === team ? 'Lost' : 'Took'} ${e.e === 'tower' ? 'a tower' : 'an inhibitor'}` : '';
      if (text && e.t >= t0) out.push({ s: Math.round((e.t - t0) * 10) / 10, text });
    }
    return out;
  }
  // your champion and K/D/A on each clip's and match video's card (Rayan, 2026-10-22): a match's kept as its game goes,
  // a clip's when it's saved, a cut's from the video it came from
  // ponytail: never pruned (about 40 bytes each); prune with the lists if it ever grows big
  let vidKda = load('lpc-vid-kda', {});
  const vidT0 = load('lpc-vid-t0', {}); // each match video's game clock at its start (What's new 246: the Squad coach's clips)
  function keepKda(name, from) {
    const p = from ? vidKda[from] : meIn(), m = p && { c: p.c || p.champ, k: p.k, d: p.d, a: p.a };
    if (!name || !m || JSON.stringify(m) === JSON.stringify(vidKda[name])) return;
    vidKda[name] = m;
    store.set('lpc-vid-kda', JSON.stringify(vidKda));
  }
  // older match videos without one: the champion from the end of the name
  const vidChamp = (name) => (vidKda[name] ? champOf(vidKda[name].c) : champByName((/^Game \S+ \S+ (.+?)(?: \(\d\))?\.webm$/i.exec(name) || [])[1] || ''));
  function kdaLine(name) {
    const m = vidKda[name], c = vidChamp(name);
    if (!m && !c) return null;
    const el = Object.assign(document.createElement('span'), { className: 'kda' });
    if (c) el.append(Object.assign(document.createElement('img'), { src: champPic(c.id), alt: '' }));
    el.append([c && c.name, m && `${m.k}/${m.d}/${m.a}`].filter(Boolean).join(' '));
    if (m) el.title = 'Kills / deaths / assists';
    return el;
  }
  function keepMarks(g) {
    if (!g.name || !league || !Array.isArray(league.events)) return;
    keepKda(g.name);
    if (g.t0 == null) { g.t0 = Math.max(0, gameNow() - (performance.now() - g.wall) / 1000); vidT0[g.name] = g.t0; store.set('lpc-vid-t0', JSON.stringify(vidT0)); } // the Squad coach's clips (What's new 246)
    const m = marksOf(league.events, g.t0, mine.team);
    if (m.length === (vidMarks[g.name] || []).length) return;
    vidMarks[g.name] = m;
    store.set('lpc-vid-marks', JSON.stringify(vidMarks));
  }
  // after each game, the ones older than opts.gameDays go to the Recycle Bin, but not the saved ones (by the page, so
  // every app since 1.15 keeps them)
  let vidSaved = new Set(load('lpc-vid-saved', []));
  const saveVidSaved = () => store.set('lpc-vid-saved', JSON.stringify([...vidSaved]));
  async function vidsDone() {
    const days = opts.gameDays, gone = [];
    for (const v of (await client.gameVideo('list').catch(() => [])) || []) if (days > 0 && !v.rec && !vidSaved.has(v.name) && !isRec(v.name) && Date.now() - v.at > days * 864e5 && (await client.gameVideo('trash', v.name).catch(() => false))) gone.push(v.name);
    if (gone.length) notify(`Moved ${gone.length} game video${gone.length > 1 ? 's' : ''} older than ${days} day${days > 1 ? 's' : ''} to the Recycle Bin.`, true);
    loadVids();
  }
  let vidsList = [], vidPics = load('lpc-vid-pics', {}), picBusy = false; // vidPics: nextPic's
  const picFailed = new Set();
  async function loadVids() {
    if (client && client.gameVideo) vidsList = (await client.gameVideo('list').catch(() => [])) || [];
    const kept = Object.fromEntries(vidsList.filter((v) => vidMarks[v.name]).map((v) => [v.name, vidMarks[v.name]])); // not the binned ones'
    if (Object.keys(kept).length !== Object.keys(vidMarks).length) store.set('lpc-vid-marks', JSON.stringify((vidMarks = kept)));
    const pics = Object.fromEntries(vidsList.filter((v) => vidPics[v.name]).map((v) => [v.name, vidPics[v.name]]));
    if (Object.keys(pics).length !== Object.keys(vidPics).length) store.set('lpc-vid-pics', JSON.stringify((vidPics = pics)));
    if (client && client.gameVideo && [...vidSaved].some((n) => !vidsList.some((v) => v.name === n))) { vidSaved = new Set(vidsList.filter((v) => vidSaved.has(v.name)).map((v) => v.name)); saveVidSaved(); }
    renderVids();
  }
  function renderVids() {
    $('vidBox').hidden = !client;
    if ($('vidBox').hidden) return;
    const games = vidsList.filter((v) => !isRec(v.name)), recs = vidsList.filter((v) => isRec(v.name)), rest = games.filter((v) => !vidSaved.has(v.name));
    $('recList').replaceChildren(...recs.map(vidRow));
    $('recsNote').textContent = recs.length ? 'Kept until you bin one.' : 'Nothing recorded yet: press Record above.';
    const where = client.clips ? 'in its row under Your clips' : 'here'; // rows by game (app 1.7+) hold the videos
    $('vidNote').textContent = !opts.gameVideo && !vidsList.length ? `Tick Record every match at the top of this page, and each game you play is kept ${where}, with its highlights.`
      : !rest.length ? `No game videos yet: your next game is kept ${where}.` : `Each one is kept for ${opts.gameDays} day${opts.gameDays > 1 ? 's' : ''}, then it goes to the Recycle Bin. Save one to keep it.`;
    $('vidList').replaceChildren(...(client.clips ? [] : games.map(vidRow)));
    if (client.clips) renderClips(); // its row
    nextPic();
  }
  // line icons for the clip editor and the Clips page cards (What's new 211): ico(name) is the SVG; data-i="name" on a
  // button in the page puts it before its text
  const ICO = {
    x: '<path d="M6 6l12 12M18 6 6 18"/>', play: '<path d="M7 4.5v15l12.5-7.5z"/>', pause: '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>',
    vol: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>', mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
    full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>', cut: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
    speed: '<path d="M4.5 17a8.5 8.5 0 1 1 15 0"/><path d="M12 13l3.5-4"/>', crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
    text: '<path d="M5 7V4h14v3M12 4v16M9 20h6"/>', wave: '<path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/>', reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    from: '<path d="M4 5v14M20 12H9M13 8l-4 4 4 4"/>', to: '<path d="M20 5v14M4 12h11M11 8l4 4-4 4"/>', star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>',
    dots: '<circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>', folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/>',
    bin: '<path d="M4 7h16M10 3h4M6 7l1 13h10l1-13M10 11v6M14 11v6"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  };
  const ICO_FILL = new Set(['play', 'pause', 'dots']);
  const ico = (k, fill) => `<svg class="ico${ICO_FILL.has(k) || fill ? ' fill' : ''}" viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;
  for (const el of document.querySelectorAll('[data-i]')) el.insertAdjacentHTML('afterbegin', ico(el.dataset.i));
  // a ⋯ menu of [icon, label, class, fn] under a card's buttons, like a clip's Rename and Bin
  function moreMenu(items) {
    const d = Object.assign(document.createElement('details'), { className: 'cmore' });
    d.innerHTML = `<summary class="btn small" aria-label="More">${ico('dots')}</summary><div class="cmenu"></div>`;
    for (const [k, text, cls, fn] of items) {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: `btn small ${cls}` });
      b.innerHTML = ico(k);
      b.append(text);
      b.addEventListener('click', () => { d.open = false; fn(); });
      d.lastChild.append(b);
    }
    return d;
  }
  const starBtn = (b, on) => { b.innerHTML = ico('star', on); b.append(on ? 'Saved' : 'Save'); b.setAttribute('aria-pressed', String(on)); };
  // each match video as a card (Rayan's Medal screenshot, 2026-10-22): its picture with the length in the corner (click
  // to watch, highlights on the timeline), the name, then when, size and how many highlights, then the buttons
  function vidRow(v) {
    const li = document.createElement('li'), label = v.name.replace(/\.webm$/i, ''), kept = vidSaved.has(v.name), marks = vidMarks[v.name] || [], pic = vidPics[v.name];
    li.className = 'clip vcard';
    li.dataset.vid = v.name;
    li.toggleAttribute('data-fav', kept);
    li.innerHTML = '<span class="thumb"><img class="shot" alt=""><span class="vlen"></span></span><span class="cname"></span><span class="sub"></span><div class="cacts"></div>';
    const img = li.querySelector('.shot'), acts = li.querySelector('.cacts');
    img.src = (pic && pic[0]) || 'icon-192.png';
    if (!pic) img.style.objectFit = 'contain';
    li.querySelector('.vlen').textContent = v.rec ? '● Recording' : pic ? mmss(pic[1]) : '';
    li.querySelector('.vlen').hidden = !v.rec && !pic;
    li.querySelector('.cname').textContent = label;
    const kda = kdaLine(v.name);
    if (kda) li.querySelector('.cname').after(kda);
    if (aionRunTl[v.name] && !v.rec) li.querySelector('.sub').after(runStrip(v.name, aionRunTl[v.name], runStats()));
    li.querySelector('.sub').textContent = [whenText(v.at), `${Math.round(v.size / 1e6)} MB`, v.rec ? 'recording now' : marks.length ? `${marks.length} highlight${marks.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
    if (v.rec) return li;
    // a League game's (What's new 160): Full match on its picture. Its highlights show only in the player (What's new 209)
    if (!isRec(v.name)) li.querySelector('.thumb').prepend(Object.assign(document.createElement('span'), { className: 'vfull', textContent: 'Full match' }));
    const btn = (k, text, cls, fn, aria) => { const b = Object.assign(document.createElement('button'), { className: `btn small ${cls}`, type: 'button', innerHTML: ico(k) }); b.append(text); if (aria) b.setAttribute('aria-label', aria); b.addEventListener('click', fn); acts.append(b); return b; };
    const thumb = li.querySelector('.thumb'), watch = Object.assign(document.createElement('button'), { type: 'button', className: 'thumb' });
    watch.setAttribute('aria-label', `Watch ${label}`);
    watch.append(...thumb.childNodes);
    thumb.replaceWith(watch);
    watch.addEventListener('click', () => playGame(v.name));
    // What's new 211 (Rayan's card 3): line icons; its picture plays it (no Watch the match); Show in folder and Bin under ⋯
    if (!isRec(v.name)) starBtn(btn('star', '', 'star', () => { if (!vidSaved.delete(v.name)) vidSaved.add(v.name); saveVidSaved(); renderVids(); }), kept);
    if (marks.length) btn('play', 'Highlights', 'primary', () => playGame(v.name, marks), `Play the highlights of ${label}`);
    acts.append(moreMenu([['folder', 'Show in folder', 'show', () => client.gameVideo('show', v.name)], ['bin', 'Bin', 'bin', async () => {
      if (!confirm(`Move “${label}” to the Recycle Bin?`)) return;
      if (!(await client.gameVideo('trash', v.name))) notify('Couldn’t move that video to the Recycle Bin.', true);
      vidSaved.delete(v.name); saveVidSaved(); loadVids();
    }]]));
    return li;
  }
  // a picture and the length of each match video, for its card: one at a time, from the middle third of the video,
  // kept (lpc-vid-pics) until the video goes. App 1.20 streams it; older apps would read the whole file, so none.
  async function nextPic() {
    const v = !picBusy && client && client.media && client.version !== '1.19.0' && vidsList.find((x) => !x.rec && !vidPics[x.name] && !picFailed.has(x.name));
    if (!v) return;
    picBusy = true;
    const el = Object.assign(document.createElement('video'), { muted: true, crossOrigin: 'anonymous', preload: 'auto' }), ev = (n) => new Promise((res, rej) => { el.addEventListener(n, res, { once: true }); el.addEventListener('error', rej, { once: true }); setTimeout(rej, 15000); });
    try {
      el.src = client.media('game', v.name);
      await ev('loadedmetadata');
      if (!Number.isFinite(el.duration)) throw new Error('no length'); // a game the app closed during
      el.currentTime = el.duration / 3;
      await ev('seeked');
      const c = Object.assign(document.createElement('canvas'), { width: 320, height: 180 });
      c.getContext('2d').drawImage(el, 0, 0, 320, 180);
      vidPics[v.name] = [c.toDataURL('image/jpeg', 0.7), Math.round(el.duration)];
      store.set('lpc-vid-pics', JSON.stringify(vidPics));
    } catch { picFailed.add(v.name); }
    el.removeAttribute('src');
    el.load();
    picBusy = false;
    renderVids();
  }
  // a match's highlights in the clips player: each from 10 s before to 5 s after (ones that overlap become one), one
  // after another, and Save the cut keeps the one on screen as a clip. Apps before 1.18 can't hand the page a game's
  // video, so it opens in your video player instead.
  // Watch (no marks) plays the whole video with its highlights on the timeline.
  // ponytail: apps before 1.19 read the whole video into memory (clipBytes); 1.19 streams it (client.media)
  let reel = [];
  function reelOf(marks) { // [[from, to] s] each highlight plays, overlapping ones joined; from: a dungeon run's fight starts there
    const out = [];
    for (const m of marks) { const last = out[out.length - 1], a = Math.max(0, m.from ?? m.s - 10), z = m.s + 5; if (last && a <= last[1]) last[1] = Math.max(last[1], z); else out.push([a, z]); }
    return out;
  }
  async function playGame(name, marks = []) {
    if (!(await openPlayer('game', name, vidMarks[name] || marks))) {
      if (!(await client.gameVideo('open', name))) return notify('Couldn’t open that video. It may have been moved or deleted.', true);
      return notify(marks.length === 1 ? `Opened in your video player: skip to ${mmss(Math.floor(Math.max(0, marks[0].s - 10)))}.` : 'Opened in your video player. Update the app to watch highlights here.', true);
    }
    reel = reelOf(marks);
    if (reel.length) vid.addEventListener('playerready', () => nextMark(), { once: true }); // after the trimmer takes the whole video
    else vid.play().catch(() => {});
    $('clipTitle').textContent = `${name.replace(/\.webm$/i, '')}${marks.length ? `: ${marks.length === 1 ? marks[0].text : 'highlights'}` : ''}`;
  }
  function nextMark() {
    const r = reel.shift(), d = Number.isFinite(vid.duration) ? vid.duration : 0;
    if (!r) return;
    $('trimFrom').value = Math.min(r[0], d);
    $('trimTo').value = Math.min(r[1], d);
    setView((r[0] + r[1]) / 2);
    showTrim();
    vid.currentTime = +$('trimFrom').value;
    vid.play().catch(() => {});
  }
  $('vidsFolder').addEventListener('click', () => client && client.gameVideo && client.gameVideo('folder'));
  // where clips and games are saved (app 1.18): Change folder picks another; what's saved stays where it was
  const showWhere = (p) => { for (const el of document.querySelectorAll('.where')) el.hidden = !p; for (const el of document.querySelectorAll('.whereAt')) el.textContent = `Clips are saved in ${p}, games in its Games folder.`; };
  if (client && client.videoFolder) client.videoFolder('get').then(showWhere, () => {});
  for (const b of document.querySelectorAll('[data-where]')) b.addEventListener('click', async () => {
    const p = await client.videoFolder(b.dataset.where).catch(() => '');
    if (!p) return notify('A game is being recorded: change the folder once it’s over.', true);
    showWhere(p);
    loadClips();
    loadVids();
  });
  // the head is the recording's first chunks up to its first Cluster: on a busy PC Chrome can hand the WebM header over
  // in pieces (even its first byte alone), and every clip needs all of it
  function headChunk(r, blob) {
    const n = r.pre.push(blob), b = new Blob(r.pre);
    b.arrayBuffer().then((a) => {
      const u = new Uint8Array(a), cluster = u.some((x, i) => x === 0x1f && u[i + 1] === 0x43 && u[i + 2] === 0xb6 && u[i + 3] === 0x75);
      if (r.head || (!cluster && n < 10)) return; // ten chunks without one: not a recording cutClip can read anyway
      r.head = b;
      for (const later of r.pre.splice(n)) r.parts.push({ at: performance.now(), blob: later }); // what came while reading
    });
  }
  function stopRec() {
    const r = recorder;
    recorder = null;
    if (r.mr && r.mr.state !== 'inactive') r.mr.stop();
    if (r.stream) r.stream.getTracks().forEach((t) => t.stop());
    for (const n of r.srcs || []) n.disconnect();
    ringEnd(r);
  }
  // a small JPEG of a video track's picture now, or of a video element's, for the gallery
  async function shot(from) {
    try {
      const img = from instanceof HTMLVideoElement || from instanceof HTMLCanvasElement ? from : await new ImageCapture(from).grabFrame(), w = img.videoWidth || img.width, h = img.videoHeight || img.height, c = document.createElement('canvas');
      c.width = 320;
      c.height = Math.round((320 * h) / w) || 180;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const b = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.75));
      return b ? await b.arrayBuffer() : null;
    } catch { return null; }
  }
  // why a clip was saved: what the toast says, and what its file and card are called
  const CLIP_WHY = { multi: ' of your multikill', penta: ' of your pentakill', steal: ' of the steal', ace: ' of the Ace', solo: ' of your solo kill', first: ' of your first blood', baron: ' of Baron', elder: ' of the Elder Dragon', win: ' of the win' };
  const CLIP_TAG = { key: 'clip', voice: 'clip', multi: 'multikill', penta: 'pentakill', steal: 'steal', ace: 'Ace', solo: 'solo kill', first: 'first blood', baron: 'Baron', elder: 'Elder Dragon', win: 'win', reel: 'reel' };
  const EXT = /\.(webm|mp4)$/i, MULTI_TAG = ['', '', 'double kill', 'triple kill', 'quadra kill', 'pentakill'];
  // what the page knows about each clip and its game (Rayan, 2026-11-16: the Clips page by game), kept on this computer:
  // clipMeta[file name] = { g: game id, w: why, n: kills in a multikill, s: 1 once you played it };
  // clipGames[game id] = { c: champion, k, d, a, r: result, q: 'Ranked' | 'ARAM'..., at, v: the match's video, s: the skin you played }.
  // Both are pruned to the clips still in the folder each time the gallery loads.
  let clipMeta = load('lpc-clip-meta', {}), clipGames = load('lpc-clip-games', {});
  const saveMeta = () => { store.set('lpc-clip-meta', JSON.stringify(clipMeta)); store.set('lpc-clip-games', JSON.stringify(clipGames)); };
  const autoClip = (n) => !!clipMeta[n] && !['key', 'voice', 'reel'].includes(clipMeta[n].w);
  function keepGame(r) { // this game's line for its row, as it stands now
    if (!curGame || !league) return 0;
    const p = meIn() || {}, was = clipGames[curGame.id] || {};
    const c = p.champ || (league.me && league.me.champ) || was.c || '', ch = champOf(c), skin = ch && Math.floor(lastSkin / 1000) === +ch.key ? lastSkin % 1000 : 0;
    const g = { c, s: was.s || skin, k: p.k | 0, d: p.d | 0, a: p.a | 0, r: league.result || curGame.result || was.r || '', q: curGame.ranked ? 'Ranked' : curGame.custom ? 'Custom' : { ARAM: 'ARAM', PRACTICETOOL: 'Practice Tool' }[curGame.mode] || '', at: was.at || Date.now(), v: (r && r.game && r.game.name) || was.v || '' };
    if (JSON.stringify(g) !== JSON.stringify(was)) { clipGames[curGame.id] = g; saveMeta(); }
    return curGame.id;
  }
  async function saveClip(why, secs = opts.clipLen, said = '', n = 0) {
    const r = recorder;
    if (!r || !r.mr || !r.head || !clipsOn() || r.saving) return void ((why === 'key' || why === 'voice') && notify(r && r.saving ? 'Still saving the last clip…' : clipsOn() ? 'Clips are kept during a game, or anywhere with Clip anywhere on the Recording page.' : 'Clips are off: turn them on in Settings, Clips, or Clip anywhere on the Recording page.', true));
    r.saving = true;
    const lol = !!league, val = !lol && valOpen();
    try {
      await new Promise((res) => { r.flushed = res; r.mr.requestData(); setTimeout(res, 2000); });
      for (let i = 0; i < 20 && r.parts.some((p) => p.blob instanceof Blob); i++) await sleep(50); // What's new 236: the last second on its way to the ring
      // only the seconds this clip needs (and a key frame's worth before them) are joined, not all that's kept;
      // joined here, not in a Blob: a Blob of the whole ring would copy it to the app's main process until a clean-up
      const since = performance.now() - (secs + 8) * 1000, keep = r.parts.filter((p) => p.at >= since), whole = keep.length === r.parts.length && !r.trimmed;
      // the seconds on disk (app 1.53) read back in one go, in order with any still on their way there
      const snap = keep.map((p) => (p.blob === null ? [p.off, p.len] : p.blob)), disk = snap.filter(Array.isArray);
      const got = disk.length ? await client.ring('read', await r.ring, disk) : null;
      if (disk.length && (!got || got.length !== disk.reduce((n, x) => n + x[1], 0))) throw new Error('the clip ring didn’t read back');
      const head = new Uint8Array(await r.head.arrayBuffer()), list = [...(whole ? [head] : [])];
      let o = 0;
      for (const x of snap) list.push(Array.isArray(x) ? got.subarray(o, (o += x[1])) : x instanceof Blob ? new Uint8Array(await x.arrayBuffer()) : x);
      // What's new 236: all of it read back from the ring is already one piece, in order: not copied again (up to 100 MB)
      const body = !whole && disk.length && disk.length === snap.length ? got : new Uint8Array(list.reduce((n, u) => n + u.length, 0));
      if (body !== got) list.reduce((at, u) => (body.set(u, at), at + u.length), 0);
      const out = cutClip(head, body, secs);
      // "Yasuo triple kill 21-04": the champion, the moment and the time, so the file says what it is wherever it goes
      const d = new Date(), what = (why === 'multi' && MULTI_TAG[Math.min(5, n)]) || CLIP_TAG[why] || 'clip';
      const stem = `${lol ? String((league.me && league.me.champName) || 'League').replace(/[\\/:*?"<>|.\x00-\x1f]/g, '').trim() || 'League' : val ? 'Valorant' : 'Screen'} ${what} ${two(d.getHours())}-${two(d.getMinutes())}`;
      let name = out && (await client.clip(out, client.clips ? await shot(r.stream.getVideoTracks()[0]) : undefined, undefined, stem));
      if (!name) throw new Error('nothing to save');
      if (!lol && !val && /^Clip /.test(name)) name = (await client.clipRename(name, name.replace(/^Clip /, 'Screen clip ').replace(EXT, '')).catch(() => '')) || name; // an app before 1.48 names it itself; for the Recording page
      keepKda(name);
      if (val && !clipGames[`v${valGame}`]) clipGames[`v${valGame}`] = { val: 1, at: valGame }; // this Valorant session's row
      clipMeta[name] = { g: lol ? keepGame(r) : val ? `v${valGame}` : 0, w: why, ...(n && { n }) };
      saveMeta();
      clipNames.unshift(name);
      if (curGame) curGame.clips = (curGame.clips || 0) + 1; // for the card after the game
      notify(`Clip saved${said ? ` when you said “${said}”` : CLIP_WHY[why] || ''}: ${name}`, true);
      // ponytail: your Discord server gets the clip as recorded (.webm), under 10 MB; the .mp4 is in the folder
      if (opts.hookClips && out.length < 10e6) hookPost(`**${myName || 'Player'}**’s clip${(CLIP_WHY[why] || '').replace(' your ', ' a ')}`, [out, name.replace(EXT, '.webm')]);
      await cleanClips();
      loadClips();
    } catch (err) { console.warn('clip:', err); notify('Couldn’t save that clip.', true); }
    r.saving = false;
  }
  // the moments that save a clip by themselves, each with its box in Clip settings: your double kill or better (5 s
  // later, waiting for more kills) and your solo kills; your pentakills and your team's steals of Dragon, Elder or
  // Baron and Aces; your first blood; your team's Baron and Elder; the win (at once: the game is about to close).
  // Several close together make one clip, named after the biggest.
  const MOMENT_RANK = ['win', 'solo', 'first', 'baron', 'elder', 'ace', 'steal', 'multi', 'penta'];
  function momentOf(e) {
    const ours = !!mine.team && e.team === mine.team;
    if (e.e === 'multi' && e.me) return e.n >= 5 && opts.clipBig ? 'penta' : opts.clipMulti ? 'multi' : '';
    if (e.e === 'ace' && ours) return opts.clipBig ? 'ace' : '';
    if (e.stolen && ours && ['dragon', 'elder', 'baron'].includes(e.e) && opts.clipBig) return 'steal';
    if ((e.e === 'baron' || e.e === 'elder') && ours) return opts.clipTake ? e.e : '';
    if (e.e === 'kill' && e.me && e.solo) return opts.clipSolo ? 'solo' : '';
    if (e.e === 'first' && e.me) return opts.clipFirst ? 'first' : '';
    if (e.e === 'end' && e.win) return opts.clipWin ? 'win' : '';
    return '';
  }
  let momentBest = null; // the biggest moment of the clip that's waiting: { why, n }
  function clipMoments() {
    if (recorder && recorder.game) keepMarks(recorder.game); // every second, with the game's video's highlights
    if (!league || !Array.isArray(league.events)) return;
    if (curGame && clipGames[curGame.id]) keepGame(recorder); // the row's K/D/A and result follow the game
    if (momentRoom !== league.room) { momentRoom = league.room; momentT = -1; }
    const news = league.events.filter((e) => e.t > momentT);
    if (!news.length) return;
    momentT = Math.max(...news.map((x) => x.t)); // seen once, wanted or not: a box ticked later doesn't clip an old moment
    const fresh = news.filter((e) => momentOf(e) && gameNow() - e.t <= 20); // not from before the app was watching
    if (!fresh.length) return;
    for (const e of fresh) { const why = momentOf(e); if (!momentBest || MOMENT_RANK.indexOf(why) >= MOMENT_RANK.indexOf(momentBest.why)) momentBest = { why, n: e.n | 0 }; }
    clearTimeout(clipTimer);
    clipTimer = setTimeout(() => { const m = momentBest; momentBest = null; saveClip(m.why, opts.clipLen, '', m.n); }, momentBest.why === 'win' ? 300 : ['multi', 'penta', 'solo'].includes(momentBest.why) ? 5000 : 3000);
  }
