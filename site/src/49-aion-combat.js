  // ---- Aion 2's Combat Analysis (Ctrl+X in the game), for the Aion 2 page's DPS tracker: for players with Aion 2
  // characters, the app watches Aion 2's window once a second (that window only, as you see it), finds Combat Analysis
  // by its header line (cyan figures at set places along it, whatever its size), and once the line stops changing (the
  // fight is over) Tesseract reads the battle time, DPS, total damage, target and top 7 skills. Each fight is kept on
  // this PC (lpc-aion-fights) for the Aion 2 page, which shares it with friends.
  // ponytail: the places are measured on one English screenshot (Rayan's, 29 Oct 2026, the window 1217 px wide); another
  // language, or a patch that moves them, needs measuring again
  const AION_WIN = /^\s*aion\s*2(?!.* [-–—|] )(?!\s*meter\b)/i; // the game's window, not a browser's or a chat's about it, nor Premade's own DPS pop-up ("Aion 2 meter": two runs on 5 Nov recorded it)
  const CA_HAS = [[0.01, 0.11], [0.35, 0.37], [0.7, 0.82], [0.96, 1]], CA_GAPS = [[0.13, 0.22], [0.39, 0.52], [0.84, 0.9]]; // the header line's figures and the gaps between them, as shares of its length
  let dps = null, dpsLookAt = -Infinity, dpsOcr = null; // watching: { track, stop, sig (the line last read), last (what it said), done, busy, readAt, seen, beat }; Tesseract
  const dpsCv = document.createElement('canvas'), dpsNorm = Object.assign(document.createElement('canvas'), { width: 1217, height: 910 });
  function dpsTick() { // every second: looks for Aion 2's window every 30 s
    const want = !!client && !!client.captureSources && !league && !!store.get('lpc-aion') && store.get('aion-dps') !== '0';
    if (dps && !want) dpsStop();
    if (dps && dps.track && Date.now() - (dps.beat || 0) > 30000) { dps.beat = Date.now(); dpsSay('w'); }
    if (dps || !want || performance.now() - dpsLookAt < 30000) return;
    dpsLookAt = performance.now();
    client.captureSources(false).then((list) => { const w = list.find((s) => s.type === 'window' && AION_WIN.test(s.name)); if (w && !dps) dpsStart(w.id); }).catch(() => {}); // names only: pictures leaked in the app (1.35.1)
  }
  const dpsSay = (k) => { const o = load('lpc-aion-dps', {}); o[k] = Date.now(); store.set('lpc-aion-dps', JSON.stringify(o)); }; // for the Aion 2 page: w, watching Aion 2's window (every 30 s); s, Combat Analysis seen
  async function dpsStart(id) {
    const d = (dps = {});
    let s = null;
    try { if (await client.captureSource(id)) s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 1 }, audio: false }); } catch (err) { console.warn('Aion 2 window:', err); }
    if (dps !== d || !s) { if (s) s.getTracks().forEach((t) => t.stop()); if (dps === d) dps = null; return; } // again in 30 s
    d.track = s.getVideoTracks()[0];
    d.track.addEventListener('ended', () => { if (dps === d) dpsStop(); }); // the game closed
    d.stop = CameraBox.watch(s, 1000, (src, w, h) => { bossSpot(src, w, h); dpsFrame(d, src, w, h); });
  }
  function dpsStop() {
    const d = dps;
    dps = null;
    if (d.stop) d.stop();
    if (d.track) d.track.stop();
    if (dpsOcr) dpsOcr.then((w) => w.terminate()).catch(() => {});
    dpsOcr = null;
  }
  function dpsFrame(d, src, w, h) {
    const k = Math.min(1, 960 / w), W = Math.round(w * k), H = Math.round(h * k);
    if (dpsCv.width !== W || dpsCv.height !== H) Object.assign(dpsCv, { width: W, height: H });
    const g = dpsCv.getContext('2d', { willReadFrequently: true });
    g.drawImage(src, 0, 0, W, H);
    const f = caFind(g.getImageData(0, 0, W, H), W, H), now = performance.now();
    if (!f) return;
    if (Date.now() - (d.seen || 0) > 30000) { d.seen = Date.now(); dpsSay('s'); }
    if (d.busy || (f.sig === d.sig && d.done) || now - (d.readAt || 0) < 1500) return;
    // the window, at the size the places were measured on (it's 1195 of its 1217 px across the line, and 146 px down)
    const u = (f.x1 - f.x0) / k / 1195, n = dpsNorm.getContext('2d', { willReadFrequently: true });
    n.clearRect(0, 0, 1217, 910);
    n.imageSmoothingQuality = 'high';
    n.drawImage(src, f.x0 / k - 13 * u, (f.y0 + f.y1) / 2 / k - 146 * u, 1217 * u, 910 * u, 0, 0, 1217, 910);
    const same = f.sig === d.sig && d.last, sig = f.sig; // the very line read last time: the same numbers
    d.busy = true;
    d.readAt = now;
    (dpsOcr = dpsOcr || augLoad('7', '')).then(async (ocr) => {
      const head = same || dpsHead(await dpsText(ocr, 0, 128, 1217, 36, 'max'));
      if (dps !== d) return;
      const stopped = !!head && !!d.last && head.t === d.last.t && head.dmg === d.last.dmg; // as it was a read ago: the fight is over
      Object.assign(d, { sig, last: head, done: !head || stopped }); // unreadable: again once it changes; still counting: again in 1.5 s
      if (stopped) dpsSave({ ...head, ...(await dpsRest(ocr, head.dmg)) });
    }).catch((e) => {
      console.warn('Combat Analysis:', e);
      const broken = dpsOcr;
      dpsOcr = null;
      if (broken) broken.then((x) => x.terminate()).catch(() => {});
    }).finally(() => { d.busy = false; });
  }
  const caCyan = (d, i) => d[i + 1] > 100 && d[i + 2] > 100 && d[i] * 2 < d[i + 1] && Math.abs(d[i + 1] - d[i + 2]) * 4 < d[i + 1];
  function caFind(img, W, H) { // Combat Analysis's header line: { x0, x1, y0, y1, sig (its cyan pixels, to see it change) }, or null
    const d = img.data, cy = new Uint8Array(W * H), rows = new Uint16Array(H), col = new Uint8Array(W);
    for (let p = 0; p < W * H; p++) if (caCyan(d, p * 4)) { cy[p] = 1; rows[(p / W) | 0]++; }
    const fill = (ya, yb, xa, xb) => { col.fill(0); for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) col[x] |= cy[y * W + x]; };
    const part = (x0, x1, [a, b]) => { const s = Math.round(x0 + a * (x1 - x0)), e = Math.round(x0 + b * (x1 - x0)); let n = 0; for (let x = s; x <= e; x++) n += col[x]; return n / (e - s + 1); };
    for (let y0 = 0; y0 < H; y0++) {
      if (rows[y0] < 3) continue;
      let y1 = y0;
      while (y1 + 1 < H && rows[y1 + 1] >= 3) y1++;
      // a band of rows with cyan: the pairs of its cyan runs with the line's figures at their places between them
      fill(y0, y1, 0, W - 1);
      const runs = [], ends = [];
      for (let x = 0; x < W; x++) if (col[x]) { if (runs.length && x - runs[runs.length - 1][1] <= 7) runs[runs.length - 1][1] = x; else runs.push([x, x]); }
      for (const [x0] of runs) for (const [, x1] of runs) if (x1 - x0 >= 150 && CA_HAS.every((h) => part(x0, x1, h) > 0.3)) ends.push([x0, x1]);
      // and within each, rows with cyan between them as tall as the line is at that length, with its gaps empty
      for (const [x0, x1] of ends)
        for (let ya = y0; ya <= y1; ya++) {
          const has = (y) => { let n = 0; for (let x = x0; x <= x1; x++) n += cy[y * W + x]; return n >= 3; };
          if (!has(ya)) continue;
          let yb = ya;
          while (yb + 1 <= y1 && has(yb + 1)) yb++;
          const tall = yb - ya + 1;
          if (tall * 120 >= x1 - x0 && tall * 25 <= x1 - x0) {
            fill(ya, yb, x0, x1);
            if (CA_HAS.every((h) => part(x0, x1, h) > 0.3) && CA_GAPS.every((h) => part(x0, x1, h) < 0.05)) {
              let sig = '';
              for (let y = ya; y <= yb; y++) for (let x = x0; x <= x1; x++) sig += cy[y * W + x];
              return { x0, x1, y0: ya, y1: yb, sig };
            }
          }
          ya = yb;
        }
      y0 = y1;
    }
    return null;
  }
  function dpsCell(x, y, w, h, mode) { // a part of the window, twice the size, as dark text on white: by brightness (max), or whiteness (min: the skills' names on their teal bars)
    const c = Object.assign(document.createElement('canvas'), { width: w * 2, height: h * 2 }), g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(dpsNorm, x, y, w, h, 0, 0, w * 2, h * 2);
    const p = g.getImageData(0, 0, c.width, c.height), a = p.data;
    for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = 255 - (((mode === 'min' ? Math.min : Math.max)(a[i], a[i + 1], a[i + 2]) - 60) * 255) / 140;
    g.putImageData(p, 0, 0);
    return c;
  }
  const dpsText = async (ocr, ...cell) => (await ocr.recognize(dpsCell(...cell))).data.text.trim();
  const dpsNum = (s) => +String(s).replace(/\D/g, '');
  function dpsHead(text) { // "Total Battle Time 01:13 | DPS 15,938 | Total Damage Given 1,175,060" -> { t (s), d, dmg }, or null when it doesn't add up
    const m = /Battle\s*Time\D*(\d{1,2})\s*:\s*(\d{2})(?:\s*:\s*(\d{2}))?.*?DPS\D*([\d.,]+).*?Given\D*([\d.,]+)/i.exec(text);
    if (!m) return null;
    const t = m[3] == null ? +m[1] * 60 + +m[2] : +m[1] * 3600 + +m[2] * 60 + +m[3], d = dpsNum(m[4]), dmg = dpsNum(m[5]);
    return t >= 3 && dmg > 0 && d * (t - 1.5) <= dmg && dmg <= d * (t + 1.5) ? { t, d, dmg } : null; // the DPS is the damage over the time to the fraction of a second
  }
  async function dpsRest(ocr, total) { // the target, and the top 7 skills while the list is where it starts ("Total Damage" heads its column, nothing left of it)
    const clean = (s, n) => s.replace(/[^\p{L}\p{N}' :-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
    const tg = clean((await dpsText(ocr, 530, 74, 520, 30, 'max')).replace(/^\W*metric\W*/i, ''), 40), k = [];
    const px = (x, y, w, h, f) => { const a = dpsNorm.getContext('2d', { willReadFrequently: true }).getImageData(x, y, w, h).data; let c = 0; for (let i = 0; i < a.length; i += 4) c += f(a, i) ? 1 : 0; return c; };
    const listed = px(1050, 572, 125, 24, caCyan) > 250 && px(20, 572, 340, 24, (a, i) => Math.max(a[i], a[i + 1], a[i + 2]) > 150) < 50;
    for (let i = 0; i < 7 && listed; i++) {
      const y = 611 + 42.5 * i, m = /([\d.,]+)\s*\((\d{1,3})\s*%\)/.exec(await dpsText(ocr, 1030, y, 175, 32, 'max')), v = m ? dpsNum(m[1]) : 0;
      if (!v || Math.abs(+m[2] - (v * 100) / total) > 1.5 || (k.length && v > k[k.length - 1][1])) break; // its share of the total, and biggest first
      const name = clean(await dpsText(ocr, 60, y, 292, 32, 'min'), 32);
      if (!name) break;
      k.push([name, v, +m[2]]);
    }
    return { tg, k };
  }
  // Live fight's skills that NC's pages don't name (extra hits such as 18050000) get their name from Combat Analysis:
  // your last Live fight with the same total damage (to 2%), then a line whose damage is that skill's (to 1.5%), or
  // a named skill's plus it (its extra hits). ponytail: top 7 lines only, so a small skill stays unnamed
  function aionLearn(f) {
    const me = [aionFight, ...aionHist.slice(0, 5)].map((h) => ((h && h.players) || []).find((p) => p.me)).find((p) => p && Math.abs(p.damage - f.dmg) <= 0.02 * f.dmg);
    if (!me) return;
    const near = (a, b) => Math.abs(a - b) <= 0.015 * b, named = new Map((me.skills || []).filter((k) => aionSkills[k.id]).map((k) => [aionSkills[k.id], k.damage]));
    let learnt = false;
    for (const k of me.skills || []) {
      if (aionSkills[k.id]) continue;
      const lines = f.k.filter(([n, v]) => !named.has(n) && near(k.damage, v)), plus = f.k.filter(([n, v]) => named.has(n) && near(named.get(n) + k.damage, v));
      if (lines.length + plus.length !== 1) continue; // none, or two that fit: leave it unnamed rather than guess
      aionSkills[k.id] = lines.length ? lines[0][0] : `${plus[0][0]} (extra hits)`; learnt = true;
    }
    if (learnt) aionPut('lpc-aion-skills', aionSkills);
  }
  function dpsSave(f) { // the last 200 fights: { at (ms), t (s), d (DPS), dmg, tg (target), k: [[skill, damage, %]] }
    const list = load('lpc-aion-fights', []);
    if (list.some((x) => x.t === f.t && x.dmg === f.dmg)) return; // seen before: the window opened again, or the game's own record of it
    store.set('lpc-aion-fights', JSON.stringify([...list, { at: Date.now(), ...f }].slice(-200)));
    aionLearn(f);
    notify(`Aion 2 fight saved: ${f.d.toLocaleString('en-US')} DPS${f.tg ? ` on ${f.tg}` : ''} over ${Math.floor(f.t / 60)}:${String(f.t % 60).padStart(2, '0')}`);
  }

  function renderTft() {
    if (!ddVersion) ddragon().then(() => { if (!tftView.hidden) renderTft(); }).catch(() => {});
    if (tftPlanErr && !tftPlan) { tftPlanErr = false; tftPlanAt = -Infinity; } // try again
    tftSoon();
    tftOddsSoon();
    renderTftBuild();
    renderTftGames();
  }
  $('tftPaste').addEventListener('click', async () => { // a code you copied, from the clipboard onto the board
    let t = '';
    try { t = await navigator.clipboard.readText(); } catch {}
    if (!t.trim()) return void ($('tftCodeNote').textContent = 'Copy a team code first, then press Paste code.');
    tftOpen(t);
  });
  $('tftCopy').addEventListener('click', () => tftCopy(tftNow().code));
  $('tftSave').addEventListener('click', () => {
    const { units, code } = tftNow();
    if (!tftComps.some((m) => m.c === code)) { tftComps = [{ n: tftLabel(units), c: code }, ...tftComps].slice(0, 30); store.set('lpc-tft-comps', JSON.stringify(tftComps)); }
    renderTftBuild();
    $('tftCodeNote').textContent = 'Saved in My comps.';
  });
  $('tftClear').addEventListener('click', () => { tftPick = []; tftKeep(); });
  $('proForget').addEventListener('click', () => { // Not you?: the shown account's profile goes (its LP stays), and the newest other one shows
    delete accounts[acctOf((shownMine() || {}).n)];
    store.set('lpc-accounts', JSON.stringify(accounts));
    checkIn();
    proMine = Object.values(accounts).sort((a, b) => b.at - a.at)[0] || null;
    proSaved = '';
    proAcct = '';
    store.set('lpc-profile', JSON.stringify(proMine));
    renderProfile();
  });

