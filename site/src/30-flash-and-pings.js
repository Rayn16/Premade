  // ---- auto enemy Flash (What's new 230, Rayan 2026-11-25): flash-finder.js reads League's share track 15 times a
  // second (a clone of it, beside the minimap reader); an enemy's Flash starts their Flash timer on the strip by itself,
  // marked auto (What's new 242: on Premade friends' strips in the game too, through the room and the game channel). Which enemy: the one whose minimap icon
  // jumped then (seeFoes' trails), else their faces to click for 10 s. After the game a check (flashDlg) asks about
  // every Flash-like light, its replay kept during the game (480x300 crops of the full screen, 12 frames); the marks
  // go in Games\Flash marks (app 1.55) and the clues are re-weighed on all of them (FlashFinder.retune), a version kept
  // only if it scores better. Off for everyone until ticked.
  // ponytail: on the page's own thread (~5 ms a frame on fixtures); a worker if Rayan's PC shows it costs too much
  const flashOn = () => !!(opts.flashAuto && opts.foeTimers && client && client.flashMarks && league && SR.test(league.mode) && mine.team && boardOk());
  let fl = null, flashGame = null; // fl: this game's finder; flashGame: the last game's lights, for the check
  function flashTick() {
    const want = flashOn() && share && share.mode === 'league' && share.track && share.track.readyState === 'live';
    if (fl && (!want || fl.room !== league.room || fl.s !== share)) flashStop();
    if (fl) { flashRate(); mineTick(); if (fl.ask && performance.now() > fl.ask.until) { fl.ask = null; pushOverlay(); } return; }
    if (!want) return;
    const f = FlashFinder.create(), meP = meIn(), cv = Object.assign(document.createElement('canvas'), { width: FlashFinder.W, height: FlashFinder.H });
    f.flashSlot = meP && Array.isArray(meP.spells) && spellId(meP.spells[0]) === 4 ? 0 : 1; // which key holds your Flash: League's live data
    const track = share.track.clone();
    fl = { room: league.room, s: share, f, track, g: cv.getContext('2d', { willReadFrequently: true }), full: [...Array(5)].map(() => document.createElement('canvas')), caps: new Map(), lights: [], ticks: [], ask: null, slow: false,
      start: Date.now(), champ: (league.me && league.me.champName) || '', P: { ...FlashFinder.P0, ...opts.flashP } };
    const stop = CameraBox.watch(new MediaStream([track]), 60, flashFrame);
    fl.stop = () => { stop(); track.stop(); };
  }
  function flashFrame(src, w, h) {
    if (!fl) return;
    const now = performance.now(), fi = fl.f.frames, full = fl.full[fi % 5];
    fl.ticks.push(now);
    fl.g.drawImage(src, 0, 0, FlashFinder.W, FlashFinder.H);
    if (full.width !== w || full.height !== h) Object.assign(full, { width: w, height: h });
    full.getContext('2d').drawImage(src, 0, 0);
    const { started, done } = fl.f.push(fl.g.getImageData(0, 0, FlashFinder.W, FlashFinder.H).data, now), sc = w / FlashFinder.W;
    const cell = (c, n, from) => c.cv.getContext('2d').drawImage(from, c.x * sc, c.y * sc, 160 * sc, 100 * sc, (n % 4) * 480, Math.floor(n / 4) * 300, 480, 300);
    for (const c of fl.caps.values()) if (c.n < 12) cell(c, c.n++, full); // the frames after a light, as they come
    for (const b of started) { // a light's replay: 160x100 of the 360p screen around it, sharp from the full screen, the 4 frames before it too
      const x = Math.max(0, Math.min(FlashFinder.W - 160, b.xb - 80)), y = Math.max(0, Math.min(FlashFinder.H - 100, Math.round((b.yb + b.yt) / 2) - 50));
      const c = { x, y, n: 0, cv: Object.assign(document.createElement('canvas'), { width: 1920, height: 900 }) };
      for (let j = fi - 4; j <= fi; j++) { if (j >= 0) cell(c, c.n, fl.full[j % 5]); c.n++; }
      fl.caps.set(b.id, c);
    }
    for (const l of done) flashLight(l);
  }
  function flashRate() { // frames in the last 10 s: under 12 a second, no auto timers (said once a game)
    const now = performance.now();
    fl.ticks = fl.ticks.filter((t) => now - t < 10000);
    if (now - fl.ticks[0] < 9000 && !fl.slow) return;
    fl.slow = fl.ticks.length < 120;
    if (fl.slow && !fl.warned) { fl.warned = true; notify(`Auto Flash timers are paused: Premade sees League’s screen ${Math.round(fl.ticks.length / 10)} times a second, and Flash needs 15.`, true); }
  }
  function flashLight(l) {
    const c = fl.caps.get(l.id);
    fl.caps.delete(l.id);
    if (l.self) fl.mine = gameNow() - (performance.now() - l.t) / 1000; // your own Flash, for the lane box
    if (!FlashFinder.loose(l) || !c) return; // not Flash-like, or your own Flash (your F key says so)
    const call = FlashFinder.call(l, fl.P), x = { ...l, call, clock: Math.round(gameNow() - (performance.now() - l.t) / 1000), foe: '', timer: '', asked: [], off: false, mark: '', spot: [(l.xb - c.x) * 3, (l.yb - c.y) * 3], pic: null };
    fl.lights.push(x);
    c.cv.toBlob((b) => { x.pic = b; }, 'image/jpeg', 0.85);
    if (call !== 'enemy' || fl.slow) return;
    const running = new Set(foeTimers().filter(([, s]) => s > 0).map(([, , k]) => k));
    const can = (league.players || []).filter((p) => p.team !== mine.team && !p.dead && champOf(p.champ)).map((p) => champOf(p.champ).id).filter((id) => !running.has(`flash:${id}`));
    const foes = share && share.foes && share.foes.room === league.room ? share.foes.list.map((f) => ({ id: f.id, trail: f.trail })) : [];
    // which enemy (What's new 257): the one whose icon jumped, or whose icon sat where the light was on your screen,
    // mapped into the minimap's camera box as it was then; both lists in the marks, for the weekly check
    const box = share && (share.boxes || []).reduce((a, b) => (!a || Math.abs(b.t - l.t) < Math.abs(a.t - l.t) ? b : a), null), spot = box && Math.abs(box.t - l.t) < 1000 && { x: box.x + (l.xb / FlashFinder.W) * box.w, y: box.y + (l.yb / FlashFinder.H) * box.h };
    const jump = FlashFinder.jumped(foes, l.t).filter((id) => can.includes(id)), near = spot ? FlashFinder.near(foes, l.t, spot).filter((id) => can.includes(id)) : [], both = jump.filter((id) => near.includes(id));
    x.who = { jump, near, spot: !!spot };
    const ids = both.length === 1 ? both : jump.length === 1 && !near.length ? jump : near.length === 1 && !jump.length ? near : both.length ? both : [...new Set([...jump, ...near])];
    if (ids.length === 1) return flashTimer(x, ids[0], 'auto');
    x.asked = ids.length ? ids : can;
    if (x.asked.length) { fl.ask = { x, until: performance.now() + 10000 }; pushOverlay(); }
  }
  function flashTimer(x, id, how) { // that enemy's Flash from when the light was, on your strip and your Premade friends' in the game (What's new 242)
    const k = `flash:${id}`, cd = cooldown(k), end = Math.round(gameNow() - (performance.now() - x.t) / 1000 + cd);
    if (!cd) return;
    Object.assign(x, { foe: id, timer: how });
    addTimer(league.room, k, end, 'auto');
    send({ t: 'timer', g: league.room, k, end, auto: 1 });
    gameSend({ t: 'timer', g: league.room, k, end, by: myName, auto: 1 });
  }
  function flashAsked(id) { // a face clicked by the strip
    if (!fl || !fl.ask || !fl.ask.x.asked.includes(id)) return;
    const { x } = fl.ask;
    fl.ask = null;
    flashTimer(x, id, 'picked');
    pushOverlay();
  }
  const flashAsk = () => (fl && fl.ask && performance.now() < fl.ask.until ? fl.ask.x.asked.slice(0, 5).map((id) => ({ k: id, pic: champImg(id), name: champName(id) })) : null);
  function flashStop() {
    if (!fl) return;
    fl.stop();
    if (fl.lights.length) flashGame = { lights: fl.lights, start: fl.start, champ: fl.champ, slot: fl.f.flashSlot, P: fl.P };
    fl = null;
    pushOverlay();
    if (flashGame && !flashGame.shown) { flashGame.shown = true; setTimeout(flashCheck, 1500); } // its pictures are made by then
  }
  // ---- timers from chat pings (What's new 262, Rayan 2026-12-03): “Teemo used Flash” or “Lulu used R - Wild Growth”
  // pinged in League's chat by you or a teammate starts that timer on the enemy strip, from the time printed on the line,
  // with a blue letter of who pinged it, and on Premade friends' strips in the game. League shows chat only on the screen
  // (not in its logs or live data), so the League share is looked at twice a second: rows with gold (“used Flash”) and
  // red (the enemy's name) text in the left of the screen, each new one read by Tesseract and matched only against this
  // game's enemies and their spells, never trusted raw. Only the first ping counts: never over a running timer (Auto
  // enemy Flash's too), never twice for one line, nothing for a line over 20 s old (old chat shows again when you open
  // chat). Every line read goes in Games\Flash marks (“Game … chat.json” and its pictures) for checking his games.
  // ponytail: English League only (“used”); tuned on a blurry recording (9 of ~25 lines read, none wrong), retune on his marks
  const chatOn = () => !!(opts.chatPings && opts.foeTimers && client && client.flashMarks && league && SR.test(league.mode) && mine.team && boardOk());
  let cp = null; // this game's reader: { room, s (the share), start, champ, at, ocr, q, n (reads waiting), seen (line look -> when read), done ('k@clock'), lines (for the check) }
  function pingTick() {
    const want = chatOn() && share && share.mode === 'league' && share.track && share.track.readyState === 'live';
    if (cp && (!want || cp.room !== league.room || cp.s !== share)) chatStop();
    if (!cp && want) cp = { room: league.room, s: share, start: Date.now(), champ: (league.me && league.me.champName) || '', at: 0, ocr: null, q: Promise.resolve(), n: 0, seen: new Map(), done: new Set(), lines: [] };
  }
  function chatStop() { // the reader ended, and what it read saved once its last read is done
    const c = cp;
    cp = null;
    c.q.then(() => {
      if (c.ocr) c.ocr.then((w) => w.terminate()).catch(() => {});
      if (!c.lines.length) return;
      const stem = `${flashStem(c)} chat`;
      client.flashMarks('save', `${stem}.json`, JSON.stringify({ v: 1, at: c.start, champ: c.champ, lines: c.lines.map(({ pic, ...x }, i) => ({ ...x, pic: `${stem} ${i + 1}.jpg` })) })).catch(() => {});
      c.lines.forEach((x, i) => x.pic && x.pic.arrayBuffer().then((b) => client.flashMarks('save', `${stem} ${i + 1}.jpg`, b)).catch(() => {}));
    });
  }
  const chatGold = (r, g, b) => r > 110 && r - b > 60 && g - b > 35 && r - g < 70, chatRed = (r, g, b) => r > 110 && r - g > 50 && r - b > 30;
  function chatRows(d, W, H) { // the text rows with gold right of red: [{ y0, y1, x1, look }], look: where its gold is, the same as the line scrolls up
    const out = [];
    let cur = null;
    for (let y = 0; y < H; y++) {
      let gold = 0, red = 0, gx = -1;
      for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (chatGold(d[i], d[i + 1], d[i + 2])) { gold++; gx = x; } else if (chatRed(d[i], d[i + 1], d[i + 2])) red++; }
      if (gold < 4) continue;
      if (cur && y - cur.y1 <= 1) Object.assign(cur, { y1: y, x1: Math.max(cur.x1, gx), red: cur.red + red });
      else out.push((cur = { y0: y, y1: y, x1: gx, red }));
    }
    return out.filter((l) => l.red >= 8 && l.y1 - l.y0 < H * 0.03).map((l) => {
      let look = '';
      for (let x = 0, run = false; x <= l.x1; x++) {
        let on = false;
        for (let y = l.y0; y <= l.y1 && !on; y++) { const i = (y * W + x) * 4; on = chatGold(d[i], d[i + 1], d[i + 2]); }
        if (on !== run) { look += (look ? ',' : '') + (x >> 2); run = on; }
      }
      return { ...l, look };
    });
  }
  function chatInk(src, l, k = 4) { // the line, 4 times bigger, dark text on white: how far each pixel is from the line's own background
    const pad = Math.max(2, Math.round((l.y1 - l.y0 + 1) * 0.7)), sy = Math.max(0, l.y0 - pad), sh = l.y1 + pad + 1 - sy, sw = l.x1 + 6;
    const cv = Object.assign(document.createElement('canvas'), { width: sw * k, height: sh * k }), g = cv.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, sy, sw, sh, 0, 0, cv.width, cv.height);
    const p = g.getImageData(0, 0, cv.width, cv.height), d = p.data, v = new Float32Array(d.length / 4);
    const med = [0, 1, 2].map((c) => { const a = []; for (let i = c; i < d.length; i += 4) a.push(d[i]); a.sort((x, y) => x - y); return a[a.length >> 1]; });
    for (let i = 0, j = 0; i < d.length; i += 4, j++) v[j] = Math.max(d[i] - med[0], d[i + 1] - med[1], d[i + 2] - med[2]);
    const s = [...v].sort((a, b) => a - b), lo = s[Math.floor(s.length * 0.5)], hi = s[Math.floor(s.length * 0.985)];
    for (let i = 0, j = 0; i < d.length; i += 4, j++) d[i] = d[i + 1] = d[i + 2] = 255 - Math.max(0, Math.min(255, ((v[j] - lo) * 255) / Math.max(1, hi - lo)));
    g.putImageData(p, 0, 0);
    return cv;
  }
  function levAt(a, b) { // the stretch of b closest to a: [edits, start, end]
    let row = Array(b.length + 1).fill(0), st = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const next = [i], ns = [0];
      for (let j = 1; j <= b.length; j++) {
        const sub = row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), del = row[j] + 1, ins = next[j - 1] + 1;
        [next[j], ns[j]] = sub <= del && sub <= ins ? [sub, st[j - 1]] : del <= ins ? [del, st[j]] : [ins, ns[j - 1]];
      }
      row = next;
      st = ns;
    }
    let e = 0;
    for (let j = 1; j <= b.length; j++) if (row[j] < row[e]) e = j;
    return [row[e], st[e], e];
  }
  const chatBest = (l, min, gap) => { l.sort((a, b) => b[1] - a[1]); const [a, b] = l; return a && a[1] >= min && (!b || a[1] - b[1] >= gap) ? a[0] : null; };
  // a line read: { clock (s), k (the timer, '' when unsure), who }. foes: [{ name, spells: [[k, words]] }], team: your team's names.
  // “<time> <who> (<their champion>): <enemy> used <spell>”: the enemy closest before “used”, then their spell after it
  function chatMatch(text, foes, team) {
    const t = /(\d{1,2})\s?[:.;,]?\s?(\d{2})/.exec(text), rest = text.slice(t ? t.index + t[0].length : 0), key = augKey(rest), [d, s, e] = levAt('used', key);
    const raw = rest.split('(')[0].trim(), who = chatBest(team.map((n) => [n, 1 - lev(augKey(n), augKey(raw)) / Math.max(augKey(n).length, augKey(raw).length, 1)]), 0.4, 0.1)
      || (/^[A-Za-z0-9]/.test(raw) ? raw.split(' ')[0].slice(0, 20) : '?'), out = { clock: t ? +t[1] * 60 + +t[2] : NaN, k: '', who }; // who: ? when the name doesn't read
    if (d > 2) return out; // no “used”: “Yunara R”, “Teemo - Alive”, “has targeted”
    const pre = key.slice(0, s), post = key.slice(e);
    const f = chatBest(foes.map((x) => { const n = augKey(x.name); return [x, 1 - levAt(n, pre.slice(-n.length - 3))[0] / n.length]; }), 0.4, 0.15);
    if (f) out.k = chatBest(f.spells.map(([k, w]) => { const n = augKey(w); return [k, 1 - levAt(n, post.slice(0, n.length + 3))[0] / n.length]; }), 0.3, 0.15) || '';
    return out;
  }
  function chatLook(src, w, h) { // League's chat sits in the left of the screen, where the player put it
    const W = Math.round(w * 0.36), y0 = Math.round(h * 0.2), H = Math.round(h * 0.65), cv = cp.cv || (cp.cv = document.createElement('canvas'));
    if (cv.width !== W || cv.height !== H) Object.assign(cv, { width: W, height: H });
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage(src, 0, y0, W, H, 0, 0, W, H);
    const now = performance.now();
    for (const l of chatRows(g.getImageData(0, 0, W, H).data, W, H)) if (!(now - (cp.seen.get(l.look) || -1e9) < 8000) && cp.n < 3) { cp.seen.set(l.look, now); chatRead(cp, chatInk(cv, l)); } // a line read again 8 s on: the same words pinged later look the same
  }
  function chatRead(c, cv) { // Tesseract (loaded at the first line) on one line, one at a time; what it did kept for the check
    c.n++;
    c.ocr = c.ocr || augLoad('7', '');
    c.q = c.q.then(() => c.ocr).then((w) => w.recognize(cv)).then(async (x) => {
      const read = x.data.text.replace(/\s+/g, ' ').trim(), team = (league.players || []).filter((p) => p.team === mine.team).map((p) => String(p.name || '').split('#')[0]);
      const m = chatMatch(read, (stripRows() || []).map((r) => ({ name: r.name, spells: r.spells.map((y) => [y.k, y.k.startsWith('r:') ? `R ${y.name}` : y.name]) })), team), did = cp === c ? chatPing(m) : 'after the game';
      if (c.lines.length < 300) c.lines.push({ clock: m.clock, read, k: m.k, who: m.who, did, at: Math.round(gameNow()), pic: await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.8)) });
    }).catch(() => {}).finally(() => c.n--);
  }
  function chatPing(m) { // a line read: its timer started, or why not
    if (!m.k) return 'no match';
    if (!Number.isFinite(m.clock) || m.clock > gameNow() + 5) return 'time unread';
    if (gameNow() - m.clock > 20) return 'old line';
    const id = `${m.k}@${m.clock}`;
    if (cp.done.has(id)) return 'already read';
    cp.done.add(id);
    if (foeTimers().some(([, s, k]) => k === m.k && s > 0)) return 'already running'; // spam, Auto enemy Flash's, a click, a friend's
    const cd = cooldown(m.k), end = Math.round(m.clock + cd);
    if (!cd) return 'no cooldown';
    addTimer(league.room, m.k, end, m.who, m.clock);
    send({ t: 'timer', g: league.room, k: m.k, end, by: m.who, chat: m.clock });
    gameSend({ t: 'timer', g: league.room, k: m.k, end, by: m.who, chat: m.clock });
    return 'started';
  }
  // ---- the check after the game: each light replayed slowly, one click or key 1-5, its own guess after your answer
  const FL_MARKS = [['enemy', 'Enemy Flash'], ['ally', 'Ally Flash'], ['mine', 'My Flash'], ['no', 'Not Flash'], ['unsure', 'Not sure']];
  const flashSaid = (x) => ({ enemy: x.timer ? `Enemy Flash: it started ${champName(x.foe)}’s timer${x.timer === 'picked' ? ' after you picked them' : ''}${x.off ? ', and you turned it off' : ''}` : x.asked.length ? 'Enemy Flash: it asked you whose' : 'Enemy Flash, but it couldn’t time it',
    ally: 'Ally Flash', self: 'Your Flash', '?': 'Flash, but it couldn’t tell whose', no: 'Not Flash' })[x.call];
  const flashStem = (g) => { const d = new Date(g.start), two = (n) => String(n).padStart(2, '0'); return `Game ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}-${two(d.getMinutes())}-${two(d.getSeconds())}${/^[\w .'&-]{1,30}$/.test(g.champ) ? ' ' + g.champ : ''}`; };
  function flashSave(g) { // the game's lights with their clues and your marks (pictures beside them, once)
    const stem = flashStem(g), lights = g.lights.map(({ pic, ...x }, i) => ({ ...x, pic: `${stem} ${i + 1}.jpg` }));
    client.flashMarks('save', `${stem}.json`, JSON.stringify({ v: 1, at: g.start, champ: g.champ, flashSlot: g.slot, P: g.P, lights })).catch(() => {});
    if (!g.picsSaved) { g.picsSaved = true; g.lights.forEach((x, i) => x.pic && x.pic.arrayBuffer().then((b) => client.flashMarks('save', `${stem} ${i + 1}.jpg`, b)).catch(() => {})); }
  }
  let flashI = 0, flashPlay = 0, flashWait = 0;
  function flashCheck() {
    const g = flashGame;
    if (!g || !g.lights.length) return;
    flashSave(g);
    if (client.notify && !document.hasFocus()) client.notify('Flash check', `${g.lights.length} Flash-like ${g.lights.length === 1 ? 'light' : 'lights'} from your game to check in Premade.`);
    flashI = 0;
    $('flashEnd').hidden = true;
    $('flashOne').hidden = false;
    flashShow();
    if (!$('flashDlg').open) $('flashDlg').showModal();
  }
  function flashShow() {
    const g = flashGame, x = g.lights[flashI];
    clearInterval(flashPlay);
    if (!x) return flashEnd();
    $('flashOf').textContent = `${flashI + 1} of ${g.lights.length} · ${mmss(Math.max(0, x.clock))} in the game`;
    $('flashSaid').textContent = '';
    for (const b of $('flashKeys').children) b.disabled = false;
    const cv = $('flashCv'), c = cv.getContext('2d'), img = new Image();
    if (x.pic) img.src = URL.createObjectURL(x.pic);
    let n = 0, hold = 0;
    const draw = () => {
      c.fillStyle = '#000'; c.fillRect(0, 0, 480, 300);
      if (img.complete && img.naturalWidth) c.drawImage(img, (n % 4) * 480, Math.floor(n / 4) * 300, 480, 300, 0, 0, 480, 300);
      c.strokeStyle = '#f2b630'; c.lineWidth = 2; c.setLineDash([6, 5]);
      c.beginPath(); c.arc(x.spot[0], x.spot[1], 26, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
      if (n === 4 && hold++ < 3) return; // a second on the light's own frame
      hold = 0; n = (n + 1) % 12;
    };
    draw();
    flashPlay = setInterval(draw, 300); // 15 frames a second, played at about 3
  }
  function flashMark(mark) {
    const g = flashGame, x = g && g.lights[flashI];
    if (!x || flashWait) return;
    x.mark = mark;
    flashSave(g);
    for (const b of $('flashKeys').children) b.disabled = true;
    $('flashSaid').textContent = `It said: ${flashSaid(x)}.`;
    flashWait = setTimeout(() => { flashWait = 0; flashI++; flashShow(); }, 1000);
  }
  async function flashEnd() {
    clearInterval(flashPlay);
    $('flashOne').hidden = true;
    const g = flashGame, end = $('flashEnd');
    end.hidden = false;
    end.textContent = 'Working out how it did…';
    const all = ((await client.flashMarks('list').catch(() => [])) || []).map((t) => { try { return JSON.parse(t); } catch { return null; } }).filter((d) => d && Array.isArray(d.lights) && d.at !== g.start);
    all.push({ at: g.start, lights: g.lights }); // this game as it is now (its file may still be on its way)
    all.sort((a, b) => a.at - b.at);
    const marks = all.flatMap((d) => d.lights.filter((l) => l.mark && l.arr)), was = { ...FlashFinder.P0, ...opts.flashP }, next = FlashFinder.retune(marks, was);
    const [s0, s1] = [FlashFinder.score(marks, was), FlashFinder.score(marks, next)], better = s1.points > s0.points;
    if (better) { opts.flashP = next; saveOpts(); }
    const me = FlashFinder.score(g.lights, null), blocks = (n, cls) => Array.from({ length: n }, () => `<i class="${cls}"></i>`).join('');
    const games = all.map((d) => FlashFinder.score(d.lights, null)).filter((s) => s.caught + s.missed + s.wrong > 0).slice(-20);
    const chart = games.length < 2 ? '' : `<svg class="fltrend" viewBox="0 0 ${games.length * 14} 60" role="img" aria-label="Enemy Flashes caught in each game, wrong calls in red">${games.map((s, i) => {
      const n = s.caught + s.missed, h = n ? Math.round((s.caught / n) * 48) : 0;
      return `<rect x="${i * 14 + 2}" y="${52 - h}" width="10" height="${h}" class="ok"></rect><rect x="${i * 14 + 2}" y="0" width="10" height="52" class="all"></rect>${s.wrong ? `<circle cx="${i * 14 + 7}" cy="57" r="${Math.min(3, 1 + s.wrong)}" class="bad"></circle>` : ''}`;
    }).join('')}</svg>`;
    end.innerHTML = `<h3>This game</h3>
      <div class="flrow"><span>Its enemy calls</span><span class="flb">${blocks(me.right, 'ok')}${blocks(me.wrong, 'bad')}</span><span class="hint">${me.right} right, ${me.wrong} wrong</span></div>
      <div class="flrow"><span>Enemy Flashes you marked</span><span class="flb">${blocks(me.caught, 'ok')}${blocks(me.missed, 'miss')}</span><span class="hint">${me.caught} caught, ${me.missed} missed</span></div>
      ${chart ? `<h3>Each game since you started</h3>${chart}<p class="hint">Filled: the share of your marked enemy Flashes it caught. Red dot: wrong calls.</p>` : ''}
      ${better ? `<p class="flgood">Better now: re-tuned on your ${marks.length} marks, it catches ${s1.caught} of ${s1.caught + s1.missed} (was ${s0.caught}) with ${s1.wrong} wrong (was ${s0.wrong}).</p>` : ''}`;
  }
  for (const b of $('flashKeys').children) b.addEventListener('click', () => flashMark(b.dataset.m));
  document.addEventListener('keydown', (e) => { const m = FL_MARKS[+e.key - 1]; if (m && $('flashDlg').open && !$('flashOne').hidden && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); flashMark(m[0]); } });
  $('flashClose').addEventListener('click', () => $('flashDlg').close());
  $('flashDlg').addEventListener('close', () => { clearInterval(flashPlay); if (!$('flashOne').hidden && flashGame && flashGame.lights.some((x) => x.mark)) flashEnd(); }); // closed early: what you marked still teaches it
  try { localStorage.removeItem('lpc-calllog'); } catch {} // the callout log's last game (What's new 183, gone in 193)
