  // ---- clips by voice (desktop app): with it on, during a game the app listens to your mic for “Premade, clip that”
  // and your own phrase, and saves a clip as the clip key does. Vosk (vendor/vosk: Kaldi's speech recognition in
  // WebAssembly, in a worker, with its small US English model) runs on this computer. The model (41 MB) downloads the
  // first time and stays in this app's storage (IndexedDB); it takes about 200 MB of memory, so it's loaded only while
  // it's wanted: in a game, or while Record my phrase or Test listens. It listens for the phrases alone (a grammar,
  // with [unk] for every other word), which finds them in the middle of a sentence too. While enemy timers are on, it
  // listens for their phrases too, in every game.
  // What's new 236: Clip anywhere records all the time, so the model used to stay loaded all day (Rayan's PC, 27 Nov:
  // most of the 160 MB it adds). Outside League games it's loaded now only while an app fills its screen in front (a
  // game in Borderless or full screen: the app's frontApp, asked every 5 s just for this) and for 5 minutes after.
  const SAY = 'Premade, clip that';
  const micWhere = () => (opts.justLeague && !peer ? 'Windows’ sound settings' : 'Settings, Voice'); // Just League has no Voice section outside a room (What's new 207)
  let vosk = null, ear = null, fired = false, testing = null, asking = null, recording = false, voiceErr = '', voiceBusy = null;
  const ears = new Set();
  const words = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9']+/g, ' ').trim();
  const phrases = () => [SAY, opts.clipPhrase].filter((p) => words(p).split(' ').length >= 2);
  const saidIn = (text) => phrases().find((p) => ` ${words(text)} `.includes(` ${words(p)} `));
  const quoted = (ps, or) => ps.map((p) => `“${p}”`).reduce((all, p, i) => all + (i === ps.length - 1 ? or : ', ') + p); // A, B and C
  const voiceWant = () => !!testing || !!asking || recording || (!voiceErr && ((opts.clipVoice && clipsOn() && !!recorder && !recorder.failed && (!!league || valOpen() || performance.now() - fullAt < 300e3)) || ((opts.foeTimers || opts.askVoice) && !!league))); // and enemy timers, Ask Premade
  const vendor = (f) => new URL('vendor/vosk/' + f, location.href).href;
  const voiceOn = () => (voiceBusy = voiceBusy || voiceStart().finally(() => { voiceBusy = null; }));
  async function voiceStart() {
    voiceErr = '';
    try { if (!raw) await getMic(); } catch (err) {
      console.warn('voice clips:', err);
      voiceErr = `Couldn’t open your microphone. Check it in ${micWhere()}, then try again.`;
      return false;
    }
    if (!vosk) {
      $('voiceNote').textContent = 'Getting voice recognition ready. The first time it downloads its speech model, about 40 MB…';
      vosk = import(vendor('vosk.wasm.js')).then(({ VoskClient }) => new Promise((res, rej) => {
        const v = new VoskClient({ modelUrl: vendor('vosk-model-small-en-us-0.15.tar.gz'), workerUrl: vendor('vosk.worker.js'), wasmUrl: vendor('vosk.wasm'), logLevel: -2 });
        v.on('load', (m) => (m.result ? res(v) : rej(new Error('the model didn’t load'))));
        v.on('error', (m) => rej(new Error(m.error)));
      }));
    }
    let v;
    try { v = await vosk; } catch (err) {
      console.warn('voice clips:', err);
      vosk = null;
      voiceErr = 'Couldn’t start voice recognition on this computer.';
      return false;
    }
    if (!micTap) {
      micTap = new AudioWorkletNode(ac, 'tap', { numberOfOutputs: 0 });
      micTap.port.onmessage = ({ data }) => { for (const e of ears) e.acceptWaveformFloat(data, ac.sampleRate); };
      micSrc.connect(micTap);
    }
    if (!ear) listen(v);
    return true;
  }
  function listen(v) {
    if (ear) { ears.delete(ear); ear.remove(); }
    ear = new v.KaldiRecognizer(ac.sampleRate, JSON.stringify([...phrases().map(words), ...timerSays(), ...(opts.askVoice || asking ? ASK_SAYS : []), '[unk]']));
    ear.on('partialresult', (m) => voiceHeard(m.result.partial));
    ear.on('result', (m) => { voiceHeard(m.result.text, true); fired = false; });
    ears.add(ear);
  }
  function voiceHeard(text, end) { // end: the sentence's end (Vosk's result), not a partial one
    const t = !fired && !testing && !recording && timerSays().find((x) => ` ${words(text)} `.includes(` ${x} `)), p = !fired && !t && saidIn(text);
    const q = end && !fired && !t && !p && !testing && !recording && (asking || (opts.askVoice && !!league)) && askOf(text);
    if (!t && !p && !q) return;
    fired = true; // once a sentence
    if (q) asking ? asking(q) : speak(answerOf(q));
    else if (t) heardTimer(t);
    else if (testing) testing(p);
    else if (!recording && opts.clipVoice) saveClip('voice', opts.clipLen, p);
  }
  function voiceOff() {
    for (const e of ears) e.remove();
    ears.clear();
    ear = null;
    if (micTap) { micTap.port.onmessage = null; try { micSrc.disconnect(micTap); } catch {} }
    micTap = null;
    if (vosk) vosk.then((v) => v.terminate(), () => {});
    vosk = null;
  }
  async function voiceCheck() {
    if (voiceBusy) return;
    if (voiceWant() && !ear) {
      const ok = await voiceOn();
      if (!testing && !recording) renderVoice();
      if (!ok) $('voiceNote').textContent = voiceErr;
    } else if (!voiceWant() && vosk) voiceOff();
  }
  function renderVoice() {
    const short = opts.clipPhrase && words(opts.clipPhrase).split(' ').length < 2;
    $('voiceNote').textContent = voiceErr || (short ? 'Your own phrase needs two words or more, so it isn’t said by accident.'
      : !opts.clipVoice ? '' : !clipsOn() ? 'Turn on “Keep the last part of each game” too: that’s what a clip is saved from.'
      : `${ear ? 'Listening' : opts.clipsAll ? 'In games and apps that fill your screen it listens' : 'During games it listens'} for ${quoted(phrases(), ' and ')}.`);
  }
  $('voiceTest').addEventListener('click', async () => {
    if (testing || recording) return;
    let got;
    const said = new Promise((res) => { got = res; });
    testing = got;
    fired = false;
    if (!(await voiceOn())) { testing = null; return void ($('voiceNote').textContent = voiceErr); }
    $('voiceNote').textContent = `Say ${quoted(phrases(), ' or ')}…`;
    const p = await Promise.race([said, sleep(10000)]);
    testing = null;
    $('voiceNote').textContent = !p ? 'Didn’t hear it. Say it a little louder, or record your own phrase.'
      : `Heard “${p}”.${opts.clipVoice ? ' In a game, that saves a clip.' : ' Turn on the box above to save clips with it.'}`;
    voiceCheck();
  });
  // ---- Ask Premade (What's new 248): with it on, in a game “Premade” and one of 10 words, anything in between
  // (“Premade, when’s Dragon?”), gets its answer out loud in the callouts' voice (the one under Read them out loud, even
  // with that off), cutting off what's being said, so before any callout waiting. The speech model hears your mic before
  // mute, so it works muted or with push to talk. Nothing new on the overlay, and only what Premade already shows: when
  // it doesn't know, it says so. Taken at the sentence's end, so “Premade, jungle flash” stays the timer and “Premade,
  // go Dragon” the call (What's new 242). The speech model knows no “jungler” or “ults”: it hears “jungle” and “ult”.
  // ponytail: set words only (the speech model's grammar); free questions need a local AI (idea 43)
  const ASK = { dragon: 'dragon', baron: 'baron', herald: 'herald', grubs: 'herald', flash: 'flash', ult: 'ults', ultimate: 'ults', ultimates: 'ults', jungle: 'jungler', buy: 'buy', winning: 'winning', lane: 'lane', dead: 'dead' };
  const ASK_SAYS = ['premade', 'their', ...Object.keys(ASK)];
  const ASK_WORD = { dragon: 'Dragon', baron: 'Baron', herald: 'Herald', flash: 'their Flash', ults: 'their ults', jungler: 'jungler', buy: 'buy', winning: 'winning', lane: 'lane', dead: 'dead' };
  const ASK_EX = { dragon: 'Dragon in 3:00', baron: 'Baron at 20:00', herald: 'Voidgrubs in 6:00', flash: 'Jinx Flash down, 1:40. The rest up', ults: 'Malphite ult down, 40 seconds', jungler: 'Lee Sin at their red, 25 seconds ago', buy: 'Infinity Edge, 340 short', winning: '58 percent, up 2.1k', lane: 'Level 7 against 8, 15 CS ahead', dead: 'Zed back in 22 seconds, Lee Sin in 8 seconds' }; // outside a game (Test)
  function askOf(text) { // 'dragon' for “premade unk dragon”, within 4 words of “premade”; nothing with “go” before the word (the call)
    const w = words(text).split(' '), i = w.indexOf('premade');
    if (i < 0) return null;
    for (const x of w.slice(i + 1, i + 5)) { if (x === 'go') return null; if (ASK[x]) return ASK[x]; }
    return null;
  }
  function answerOf(q) {
    if (!league) return ASK_EX[q];
    const secs = (s) => (s < 60 ? `${Math.max(1, Math.ceil(s))} seconds` : mmss(Math.ceil(s))), t = gameNow();
    const obj = (re, none) => { const x = timers().find(([n]) => re.test(n)); return !x ? none : x[1] <= 0 ? `${x[0]} is up` : x[1] > 600 ? `${x[0]} at ${mmss(Math.round(t + x[1]))}` : `${x[0]} in ${mmss(Math.ceil(x[1]))}`; };
    if (q === 'dragon') return obj(/^(Dragon|Elder)$/, 'No Dragon timer');
    if (q === 'baron') return obj(/^Baron$/, 'No Baron timer');
    if (q === 'herald') return obj(/^(Voidgrubs|Herald)$/, 'No Voidgrubs or Herald left this game');
    if (q === 'flash' || q === 'ults') {
      const what = q === 'flash' ? 'Flash' : 'ult', down = foeTimers().filter(([, s, k]) => k.startsWith(q === 'flash' ? 'flash:' : 'r:') && s > 0).sort((a, b) => a[1] - b[1]);
      if (!opts.foeTimers) return `Premade isn’t timing their ${what}s: turn on the enemy spell strip`;
      if (!down.length) return `No ${what} timers running`;
      return down.map(([n, s]) => `${n.replace(/ (Flash|ultimate)$/, '')} ${what} down, ${secs(s)}`).join('. ') + (q === 'flash' ? '. The rest up' : '');
    }
    if (q === 'jungler') {
      const id = theirJungler(), p = id && (league.players || []).find((x) => x.team !== mine.team && (champOf(x.champ) || {}).id === id), F = share && share.foes, f = F && F.room === league.room && F.list.find((x) => x.id === id);
      if (!id) return 'Premade doesn’t know their jungler';
      if (p && p.dead) return `${champName(id)} is dead, back in ${secs(p.respawn)}`;
      if (!f || !f.at) return `${champName(id)} not seen yet`;
      const ago = (performance.now() - f.seen) / 1000;
      return `${champName(id)} ${spotSay(mapSpot(f.at))}, ${ago < 2 ? 'now' : `${secs(ago)} ago`}`;
    }
    if (q === 'buy') {
      const b = nextBuy(), g = league.me && league.me.gold, short = b && Math.ceil(b.left - g);
      return !b ? 'Premade has no build for you this game' : !Number.isFinite(g) ? b.name : short > 0 ? `${b.name}, ${short} short` : `You can buy ${b.name}`;
    }
    if (q === 'winning') {
      const w = winChance(), d = w != null && teamGold().gold;
      return w == null ? 'No win chance yet' : `${Math.round(Math.min(0.99, Math.max(0.01, w)) * 100)} percent, ${Math.abs(d) < 100 ? 'gold even' : `${d > 0 ? 'up' : 'down'} ${(Math.abs(d) / 1000).toFixed(1)}k`}`;
    }
    if (q === 'lane') { // levels and CS against your lane opponent, as the lane box shows them
      const m = meIn(), o = m && laneFoeIn(m), cs = o && m.cs - o.cs;
      return !o ? 'Premade doesn’t know your lane opponent' : `Level ${m.lvl} against ${o.lvl}${posIn(m) === 'UTILITY' || !Number.isFinite(cs) ? '' : !cs ? ', even CS' : `, ${Math.abs(cs)} CS ${cs > 0 ? 'ahead' : 'behind'}`}`;
    }
    const dead = (league.players || []).filter((p) => p.team !== mine.team && p.dead).sort((a, b) => a.respawn - b.respawn); // 'dead'
    return !dead.length ? 'Nobody on their team is dead' : dead.map((p, i) => `${champName(p.champ)} ${i ? 'in' : 'back in'} ${secs(p.respawn)}`).join(', ');
  }
  $('askTest').addEventListener('click', async () => { // say one now and hear its answer (outside a game, an example)
    if (asking || testing || recording) return;
    let got;
    const heard = new Promise((res) => { got = res; });
    asking = got;
    fired = false;
    if (!(await voiceOn())) { asking = null; return void ($('askNote').textContent = voiceErr); }
    listen(await vosk); // with the words, also while Ask Premade is off
    $('askNote').textContent = 'Say “Premade” and a word…';
    const q = await Promise.race([heard, sleep(10000)]);
    asking = null;
    if (q) speak(answerOf(q));
    $('askNote').textContent = q ? `Heard “Premade, ${ASK_WORD[q]}”.` : 'Didn’t hear it. Say it a little louder.';
    await voiceCheck(); // let go of it when nothing else wants it
    if (ear && !opts.askVoice) listen(await vosk); // else without the words again
  });
  // Record my phrase: writes down the first thing you say with two words or more (Vosk without the grammar)
  $('phraseRec').addEventListener('click', async () => {
    if (testing || recording) return;
    recording = true;
    if (!(await voiceOn())) { recording = false; return void ($('voiceNote').textContent = voiceErr); }
    const v = await vosk, r = new v.KaldiRecognizer(ac.sampleRate);
    ears.add(r);
    $('voiceNote').textContent = 'Say your phrase now…';
    const text = await new Promise((res) => {
      let part = '';
      r.on('partialresult', (m) => { part = m.result.partial || part; });
      r.on('result', (m) => { part = m.result.text || part; if (words(m.result.text).split(' ').length >= 2) res(m.result.text); });
      setTimeout(() => res(part), 8000);
    });
    ears.delete(r);
    r.remove();
    recording = false;
    const ok = words(text).split(' ').length >= 2;
    if (ok) {
      opts.clipPhrase = $('optClipPhrase').value = words(text);
      saveOpts();
      if (ear) listen(v);
    }
    $('voiceNote').textContent = !text ? `Didn’t hear anything. Check your mic in ${micWhere()} and try again.`
      : !ok ? `Heard “${text}”. Use two words or more, so it isn’t said by accident.` : `Your phrase is “${opts.clipPhrase}”. Press Test to try it.`;
    voiceCheck();
  });
  $('optClipPhrase').value = opts.clipPhrase;
  $('optClipPhrase').addEventListener('change', (e) => {
    opts.clipPhrase = e.target.value.trim();
    saveOpts();
    if (ear) vosk.then(listen);
    renderVoice();
  });
  renderVoice();
  // A WebM of the last secs seconds of the recording: its header (from head, its first chunk) with a Duration, then the
  // clusters from the last one that starts on a video key frame at least secs before the end, their timecodes moved to
  // start at 0. (Chrome starts a cluster about every second, and a key frame comes every 2 s.) With range [from, to]
  // (seconds into a saved clip, for the trimmer; head and body are then both the clip): from the last key frame
  // cluster at or before from, up to the first cluster at to.
  // ponytail: reads what Chrome's MediaRecorder writes (clusters of unknown size, millisecond timecodes, no SeekHead or
  // Cues); a recorder that writes otherwise just gets "Couldn't save that clip"
  function cutClip(head, body, secs, range, part) { // part: body is a slice from the middle, so times count from the video's start
    const idAt = (b, i) => { let n = 1; while (n < 5 && !(b[i] & (0x80 >> (n - 1)))) n++; let v = 0; for (let k = 0; k < n; k++) v = v * 256 + b[i + k]; return [v, n]; };
    const sizeAt = (b, i) => { let n = 1; while (n < 9 && !(b[i] & (0x80 >> (n - 1)))) n++; let v = b[i] & (0xff >> n); for (let k = 1; k < n; k++) v = v * 256 + b[i + k]; return [v, n]; };
    const kids = (b, from, to) => { const out = []; for (let k = from; k < to;) { const [id, n] = idAt(b, k), [size, sn] = sizeAt(b, k + n); out.push([id, k + n + sn, size, k]); k += n + sn + size; } return out; }; // [id, payload, size, start]
    const uint = (b, st, size) => b.subarray(st, st + size).reduce((v, x) => v * 256 + x, 0);
    // the head: the EBML header, then the Segment's elements up to its first Cluster; Tracks says which track is the video
    const [, en] = idAt(head, 0), [es, esn] = sizeAt(head, en);
    let i = en + esn + es, video = 1;
    if (idAt(head, i)[0] !== 0x18538067) return null;
    i += 4 + sizeAt(head, i + 4)[1];
    const top = [];
    while (i < head.length) { const [id, n] = idAt(head, i), [size, sn] = sizeAt(head, i + n); if (id === 0x1f43b675) break; top.push([id, i + n + sn, size, i]); i += n + sn + size; }
    for (const [id, st, size] of top) if (id === 0x1654ae6b) for (const [eid, est, esize] of kids(head, st, st + size)) {
      const f = eid === 0xae ? Object.fromEntries(kids(head, est, est + esize).map(([fid, fst, fsize]) => [fid, uint(head, fst, fsize)])) : {};
      if (f[0x83] === 1) video = f[0xd7]; // TrackType 1 is video; its TrackNumber
    }
    // the clusters: where each is, its timecode, whether its first video frame is a key frame, and its last block's time
    const clusters = [];
    for (let i = body.indexOf(0x1f); i >= 0 && i < body.length - 16; i = body.indexOf(0x1f, i + 1)) {
      if (body[i + 1] !== 0x43 || body[i + 2] !== 0xb6 || body[i + 3] !== 0x75) continue;
      const t = i + 4 + sizeAt(body, i + 4)[1], [len, n] = sizeAt(body, t + 1);
      if (body[t] !== 0xe7 || n !== 1 || len < 1 || len > 6) continue;
      const c = { at: i, tc: uint(body, t + 2, len), tcAt: t + 2, len, key: null, end: 0 };
      if (clusters.length && c.tc < clusters[clusters.length - 1].tc) continue;
      for (let j = c.tcAt + len; j < body.length - 4;) {
        const [id, n2] = idAt(body, j), [size, sn] = sizeAt(body, j + n2), st = j + n2 + sn;
        if (![0xa3, 0xa0, 0xa7, 0xab, 0xbf, 0xec].includes(id) || st + size > body.length) break; // the next cluster, or the end
        let blk = id === 0xa3 ? st : -1, key = true; // a SimpleBlock, or a BlockGroup's Block: a key frame unless it has a ReferenceBlock
        if (id === 0xa0) for (const [bid, bst] of kids(body, st, st + size)) { if (bid === 0xa1) blk = bst; if (bid === 0xfb) key = false; }
        if (blk >= 0) {
          const [track, tn] = sizeAt(body, blk);
          c.end = Math.max(c.end, (((body[blk + tn] << 8) | body[blk + tn + 1]) << 16) >> 16);
          if (track === video && c.key === null) c.key = id === 0xa3 ? !!(body[blk + tn + 2] & 0x80) : key;
        }
        j = st + size;
      }
      clusters.push(c);
    }
    const starts = clusters.filter((c) => c.key);
    if (!starts.length) return null;
    const last = clusters[clusters.length - 1], t0 = part ? 0 : clusters[0].tc;
    const from = range ? starts.filter((c) => c.tc - t0 <= range[0] * 1000).pop() || starts[0] : starts.filter((c) => c.tc <= last.tc + last.end - secs * 1000).pop() || starts[0];
    const stop = range ? clusters.find((c) => c.at > from.at && c.tc - t0 >= range[1] * 1000) : null, until = stop ? stop.tc - 33 : last.tc + last.end;
    const out = body.slice(from.at, stop ? stop.at : body.length);
    for (const c of clusters) if (c.at >= from.at && (!stop || c.at < stop.at)) for (let v = c.tc - from.tc, k = c.len - 1; k >= 0; k--, v = Math.floor(v / 256)) out[c.tcAt - from.at + k] = v % 256;
    const parts = [head.subarray(0, en + esn + es), Uint8Array.of(0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff)]; // the Segment, of unknown size
    for (const [id, st, size, at] of top) {
      if (id === 0x1549a966) { // Info, with the clip's Duration (ms) instead of any
        const info = kids(head, st, st + size).filter(([cid]) => cid !== 0x4489).map(([, cst, csize, cat]) => head.subarray(cat, cst + csize));
        const d = new Uint8Array(11);
        d.set([0x44, 0x89, 0x88]);
        new DataView(d.buffer).setFloat64(3, until - from.tc + 33);
        info.push(d);
        const len = info.reduce((a, b) => a + b.length, 0);
        parts.push(Uint8Array.of(0x15, 0x49, 0xa9, 0x66, 0x01, 0, 0, 0, (len >>> 24) & 255, (len >> 16) & 255, (len >> 8) & 255, len & 255), ...info);
      } else if (id !== 0x114d9b74 && id !== 0x1c53bb6b && id !== 0xec) parts.push(head.subarray(at, st + size)); // not SeekHead, Cues or Void: their places would be wrong
    }
    parts.push(out);
    const all = new Uint8Array(parts.reduce((a, b) => a + b.length, 0));
    parts.reduce((o, p) => { all.set(p, o); return o + p.length; }, 0);
    return all;
  }
