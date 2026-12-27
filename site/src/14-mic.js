  // ---- mic: raw mic -> smart noise removal (when on) -> noise gate (an AudioWorklet, so it keeps running while the
  // tab is in the background) -> hurt voice -> voice effects -> mic, the stream the others get. Switching microphones swaps only the
  // raw mic, so calls keep going. Mute and push to talk switch that stream's track off.
  const GATE = `registerProcessor('gate', class extends AudioWorkletProcessor {
    static get parameterDescriptors() { return [{ name: 'threshold', defaultValue: 0 }]; }
    constructor() { super(); this.g = 0; this.hold = 0; this.peak = 0; this.n = 0; }
    process([inp], [out], { threshold }) {
      const x = inp[0];
      if (!x) return true;
      let e = 0;
      for (const v of x) e += v * v;
      const level = Math.min(1, Math.sqrt(e / x.length) * 5);
      this.hold = level >= threshold[0] ? sampleRate * 0.3 : Math.max(0, this.hold - x.length); // stays open 0.3 s after you stop
      const want = this.hold > 0 ? 1 : 0;
      for (let i = 0; i < x.length; i++) { this.g += (want - this.g) * 0.005; out[0][i] = x[i] * this.g; }
      this.peak = Math.max(this.peak, level);
      if (++this.n % 8 === 0) { this.port.postMessage([this.peak, want]); this.peak = 0; }
      return true;
    }
  });`;
  // clips by voice: hands your raw mic to the speech recognition in blocks of 4096 samples, only while you make a sound
  // and 1.5 s after (with the 0.5 s before it), so it has nothing to do while you're quiet
  const TAP = `registerProcessor('tap', class extends AudioWorkletProcessor {
    constructor() { super(); this.b = new Float32Array(4096); this.n = 0; this.pre = []; this.hold = 0; }
    process([inp]) {
      const x = inp[0];
      if (!x) return true;
      let e = 0;
      for (const v of x) e += v * v;
      this.hold = Math.sqrt(e / x.length) * 5 >= 0.02 ? sampleRate * 1.5 : Math.max(0, this.hold - x.length);
      this.b.set(x, this.n);
      this.n += x.length;
      if (this.n < this.b.length) return true;
      if (this.hold > 0) { for (const b of this.pre.splice(0)) this.port.postMessage(b); this.port.postMessage(this.b); }
      else if (this.pre.push(this.b) > 6) this.pre.shift();
      this.b = new Float32Array(4096);
      this.n = 0;
      return true;
    }
  });`;
  // No crackle: everyone's voices go through this limiter on their way to your speakers, so five people yelling at once
  // (or a friend at 200%) can't go over full scale and distort. It turns the mix down at once when it would, and back
  // up over about 0.1 s.
  const LIMIT = `registerProcessor('limit', class extends AudioWorkletProcessor {
    constructor() { super(); this.g = 1; }
    process([inp], [out]) {
      if (!inp.length) return true;
      for (let i = 0; i < out[0].length; i++) {
        let peak = 0;
        for (const ch of inp) peak = Math.max(peak, Math.abs(ch[i]));
        this.g = Math.min(peak > 0.9 ? 0.9 / peak : 1, this.g + (1 - this.g) * 0.0002);
        for (let c = 0; c < out.length; c++) out[c][i] = (inp[c] || inp[0])[i] * this.g;
      }
      return true;
    }
  });`;
  // echo check: how loud your voice (input 0) and a friend's (input 1) are, every 512 samples (about 94 times a second),
  // posted about every half second
  const ENV = `registerProcessor('env', class extends AudioWorkletProcessor {
    constructor() { super(); this.e = [0, 0]; this.n = 0; this.out = [[], []]; }
    process(ins) {
      for (let k = 0; k < 2; k++) { const x = ins[k][0]; if (x) for (const v of x) this.e[k] += v * v; }
      if (++this.n % 4) return true;
      for (let k = 0; k < 2; k++) { this.out[k].push(Math.sqrt(this.e[k] / 512)); this.e[k] = 0; }
      if (this.out[0].length >= 48) { this.port.postMessage(this.out); this.out = [[], []]; }
      return true;
    }
  });`;
  let raw = null, ac = null, gateNode = null, micSrc = null, micTap = null, micAn = null, bus = null, limiter = null, hurtDry = null, hurtWet = null, hurtDepth = null, hurtLevel = 0;
  const HEAT = 32; // talk map cells across the minimap
  let myTalk = 0;
  const myHeat = new Float32Array(HEAT * HEAT);
  let gate = +(store.get('lpc-gate') ?? 0.05);
  let micBusy = 0; // mics being opened, which micIdle leaves alone
  async function getMic() {
    micBusy++;
    try { await openMic(); } finally { micBusy--; }
  }
  async function openMic() {
    const ins = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
    const want = store.get('lpc-mic') || notBtMic(ins);
    // Studio voice: without the browser's echo cancelling, noise cutting and volume levelling. With smart noise removal
    // on, the browser's own noise cutting is off, as Discord turns its Standard one off for Krisp: both together took
    // 4 to 5 dB off 3 to 6 kHz (what makes a voice clear) with a fan in the room, RNNoise alone 1 dB, and cut more noise
    const studio = opts.studio ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : opts.denoise && !rnFailed ? { noiseSuppression: false } : {};
    // the old mic closes first: Chrome opens the same mic again with none of its processing at all while it's still open
    // with other settings (smart noise removal or studio voice switched)
    if (raw) raw.getTracks().forEach((t) => t.stop());
    // exact, as newer Chrome opens the mic it prefers over an ideal one; a picked mic that isn't plugged in leaves the default
    const next = await navigator.mediaDevices.getUserMedia({ audio: { ...(want && ins.some((d) => d.deviceId === want) && { deviceId: { exact: want } }), ...studio } });
    raw = next;
    raw.getAudioTracks()[0].addEventListener('ended', micMoved); // unplugged
    if (!ac) {
      ac = new AudioContext({ sampleRate: 48000 }); // what the noise removal works at
      await ac.audioWorklet.addModule(WORKLETS);
      gateNode = new AudioWorkletNode(ac, 'gate', { outputChannelCount: [1] });
      gateNode.parameters.get('threshold').value = gate;
      gateNode.port.onmessage = ({ data: [level, open] }) => {
        if (coach) coach.push(level);
        if (level > 0.02) micAt = performance.now();
        if (muted && opts.mutedWarn && level >= Math.max(gate, 0.08)) mutedTalk();
        // talk time: about 21 ms per message; counts while you're heard and louder than the gate (5% when it's off)
        if (open && level >= Math.max(gate, 0.05) && micOn()) {
          const dt = 1024 / ac.sampleRate;
          mySpokeAt = performance.now();
          myTalk += dt;
          if (fresh(me)) myHeat[Math.min(HEAT - 1, Math.floor(me.y * HEAT)) * HEAT + Math.min(HEAT - 1, Math.floor(me.x * HEAT))] += dt;
        }
        if (document.hidden) return;
        $('micLevel').value = level;
        $('roomMicLevel').value = level;
        $('gateState').textContent = open ? 'Heard' : 'Gated';
      };
      // hurt voice: a soft clipper makes it rough and a 9 Hz wobble in volume makes it shaky, both mixed in as your
      // champion's health drops (applyHurt)
      const dest = ac.createMediaStreamDestination(), shaky = ac.createGain(), rough = ac.createWaveShaper(), wobble = ac.createOscillator();
      hurtDry = ac.createGain(); hurtWet = ac.createGain(); hurtDepth = ac.createGain();
      rough.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh(6 * (i / 511.5 - 1)));
      hurtWet.gain.value = hurtDepth.gain.value = 0;
      wobble.frequency.value = 9;
      wobble.connect(hurtDepth).connect(shaky.gain);
      wobble.start();
      gateNode.connect(hurtDry).connect(shaky);
      gateNode.connect(rough).connect(hurtWet).connect(shaky);
      fx = buildFx(dest);
      shaky.connect(fx.pitch);
      mic = dest.stream;
      bus = ac.createGain(); // everyone's voices, through the limiter (no crackle) to your speakers
      limiter = new AudioWorkletNode(ac, 'limit', { outputChannelCount: [2] });
      bus.connect(limiter).connect(ac.destination);
      micAn = ac.createAnalyser(); // the raw mic, for the mic coach and the Bluetooth warning (micCheck)
      micAn.fftSize = 2048;
      applyMic();
      applyHurt();
      applyFx();
      useOut();
    }
    ac.resume();
    if (micSrc) micSrc.disconnect();
    micSrc = ac.createMediaStreamSource(raw);
    wireMic();
    await listDevices();
    btCheck();
    duckCheck();
    $('micTest').hidden = true;
  }
  // your mic closes again once nothing needs it: out of a room, with clips by voice and enemy timers not listening, and
  // its meter out of sight. While a mic is open, a Bluetooth headset plays everything in phone quality (muffled), and
  // Windows turns other sounds down for voice chat (Chromium marks the mic as voice chat).
  function micIdle() {
    // nothing to hear, say or record (What's new 196): the audio engine (noise removal, the voices' limiter, the level
    // meters' 47 messages a second) sleeps; openMic, a recording or a sound (soundOn) starts it again
    if (ac && ac.state === 'running' && !raw && !peer && !joining && !(recorder && recorder.mix) && !(screenRec && screenRec.mix) && performance.now() - soundAt > 5000) ac.suspend().catch(() => {});
    if (bell && bell.state === 'running' && performance.now() - soundAt > 5000) bell.suspend().catch(() => {});
    if (!raw || micBusy || peer || joining || coach || voiceWant() || (!document.hidden && $('micBox').checkVisibility())) return;
    raw.getTracks().forEach((t) => t.stop());
    raw = null;
    if (micSrc) micSrc.disconnect();
    micSrc = null;
    $('micTest').hidden = false;
    $('micLevel').value = 0;
    $('gateState').textContent = 'Not tested';
  }
  // the mics and speakers to pick from, again when one is plugged in or out
  async function listDevices() {
    const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.deviceId !== 'default' && d.deviceId !== 'communications');
    const devs = all.filter((d) => d.kind === 'audioinput'), outs = all.filter((d) => d.kind === 'audiooutput');
    const sel = $('micSel'), used = raw.getAudioTracks()[0].getSettings().deviceId;
    sel.replaceChildren(...devs.map((d, i) => new Option(d.label || `Microphone ${i + 1}`, d.deviceId, false, d.deviceId === used)));
    sel.hidden = devs.length < 2;
    $('outSel').replaceChildren(new Option('Default', ''), ...outs.map((d, i) => new Option(d.label || `Speakers ${i + 1}`, d.deviceId, false, d.deviceId === outId)));
    $('outRow').hidden = !outs.length || !ac.setSinkId;
    const sink = outs.some((d) => d.deviceId === outId) ? outId : ''; // the speakers you picked, or the default while they're unplugged
    if (outId && !sink !== outGone) { outGone = !sink; $('roomSoundState').textContent = outGone ? 'Your selected speaker was disconnected; voice plays through the default output until it’s back.' : 'Your selected speaker is back, and voice plays through it again.'; }
    if (ac.setSinkId && ac.sinkId !== sink) ac.setSinkId(sink).catch(() => { $('roomSoundState').textContent = 'Could not switch audio output. Choose another speaker in Settings, Voice.'; });
    return devs;
  }
  // ---- headset swap: when your mic goes away (unplugged, a headset switched off), the one you picked comes back, or
  // Windows' default mic changes while you use the default, the mic opens again on the right one by itself. Only the
  // raw mic is swapped, so calls keep going.
  let micSwap = null, micAgain = false;
  function micMoved() {
    if (!raw) return;
    if (micSwap) { micAgain = true; return; }
    micSwap = swapMic().catch((err) => console.warn('mic swap:', err)).finally(() => { micSwap = null; if (micAgain) { micAgain = false; micMoved(); } });
  }
  async function swapMic() {
    const t = raw.getAudioTracks()[0], s = t.getSettings(), want = store.get('lpc-mic');
    const ins = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput'), def = ins.find((d) => d.deviceId === 'default');
    const picked = !!want && ins.some((d) => d.deviceId === want);
    if (t.readyState === 'live' && (picked ? s.deviceId === want : !def || def.label === t.label)) return listDevices();
    try { await getMic(); } catch { return notify('Your mic was unplugged. Plug one in and Premade picks it up by itself.', true); }
    if (raw.getAudioTracks()[0].label !== t.label) notify(`Your mic is now ${raw.getAudioTracks()[0].label || 'another one'}.`, true);
  }
  navigator.mediaDevices.addEventListener('devicechange', micMoved);
  navigator.mediaDevices.addEventListener('devicechange', () => { if (raw) listDevices().catch((err) => console.warn('audio output refresh:', err)); });
  // where voices play: another output than the default, like a Wave Link channel (Chrome and the client only)
  let outId = store.get('lpc-out') || '', outGone = false; // outGone: it's unplugged now
  function useOut(picked) {
    if (!ac || !ac.setSinkId || (!outId && !picked)) return;
    ac.setSinkId(outId).catch(() => {
      $('outSel').value = '';
      if (picked) say('Could not play voices there. Pick another output.');
    });
  }
  $('outSel').addEventListener('change', (e) => { outId = e.target.value; outGone = false; store.set('lpc-out', outId); useOut(true); });
  function applyMic() {
    if (mic) mic.getAudioTracks()[0].enabled = micOn();
    renderStatus();
    pushOverlay();
  }
  // Smart noise removal: RNNoise (vendor/rnnoise), a small neural network that takes keyboard, fan and background
  // noise out of the mic and keeps the voice. Loaded the first time it's on.
  let rn = null, rnFailed = false;
  function denoiser() {
    rn = rn || (async () => {
      const simd = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
      const [wasmBinary] = await Promise.all([
        fetch(`vendor/rnnoise/rnnoise${simd ? '_simd' : ''}.wasm`).then((r) => { if (!r.ok) throw new Error(`rnnoise.wasm: ${r.status}`); return r.arrayBuffer(); }),
        ac.audioWorklet.addModule('vendor/rnnoise/workletProcessor.js'),
      ]);
      await WebAssembly.compile(wasmBinary); // a bad download fails here, not as a silent mic inside the worklet
      return new AudioWorkletNode(ac, '@sapphi-red/web-noise-suppressor/rnnoise', { channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1], processorOptions: { maxChannels: 1, wasmBinary } });
    })();
    return rn;
  }
  async function wireMic() {
    let node = null;
    if (opts.denoise && ac) {
      try { node = await denoiser(); } catch (err) {
        rn = null;
        console.warn('noise removal:', err);
        if (!rnFailed) { rnFailed = true; getMic().catch(() => {}); } // with the browser's noise cutting back
        say('Smart noise removal couldn’t start on this computer, so your mic is used without it.');
      }
    }
    if (!micSrc) return;
    micSrc.disconnect();
    micSrc.connect(node || gateNode);
    micSrc.connect(micAn);
    if (node) node.connect(gateNode);
    if (micTap) micSrc.connect(micTap);
  }
  // Hurt voice: nothing above 35% health, all of it at 5% (League's own data, so the Windows client only)
  function applyHurt() {
    const hp = league && league.me && Number.isFinite(league.me.hp) ? league.me.hp : 1;
    hurtLevel = opts.hurt && league && !mine.dead ? clamp((0.35 - hp) / 0.3) : 0;
    if (!hurtDry) return;
    const now = ac.currentTime;
    hurtDry.gain.setTargetAtTime(1 - 0.6 * hurtLevel, now, 0.3);
    hurtWet.gain.setTargetAtTime(0.5 * hurtLevel, now, 0.3);
    hurtDepth.gain.setTargetAtTime(0.45 * hurtLevel, now, 0.3);
  }
  // ---- voice effects on your own voice, so everyone hears them: the game modes' and voice swap's disguise. After the
  // hurt voice come the 'fx' worklet (pitch shift and a fire crackle), filters, a distortion, a wobbling delay (watery,
  // hollow, whoosh), a ring modulator (buzz, growl) and an echo; they let your voice through untouched until applyFx
  // turns some on. Each FX entry is one effect: pitch (times), crackle and drive (0..1), hp and lp (Hz), lo and hi
  // (bass and treble, dB), mod [delay s, depth s, rate Hz, feedback, dry, wet], ring [Hz, wet], echo [delay s,
  // feedback, wet] and gain (times). mixFx adds up the ones that are on; they're listed from lasting to momentary, and
  // when two want the delay, the ring modulator or the echo, the later one gets it.
  // The pitch shift reads the voice back through two taps of a delay line that slide at the new speed, each faded in
  // and out (sin²) half a turn apart, so their jumps back are never heard.
  const FXW = `registerProcessor('fx', class extends AudioWorkletProcessor {
    static get parameterDescriptors() { return [{ name: 'ratio', defaultValue: 1, automationRate: 'k-rate' }, { name: 'crackle', defaultValue: 0, automationRate: 'k-rate' }]; }
    constructor() { super(); this.b = new Float32Array(8192); this.w = 0; this.ph = 0; this.wet = 0; this.env = 0; this.pop = 0; }
    tap(ph) {
      const N = this.b.length, p = this.w - 1 - ph * 2400 + N, j = Math.floor(p), f = p - j, s = Math.sin(Math.PI * ph);
      return s * s * (this.b[j % N] * (1 - f) + this.b[(j + 1) % N] * f);
    }
    process([inp], [out], { ratio, crackle }) {
      const x = inp[0], y = out[0], r = ratio[0], k = crackle[0], step = (1 - r) / 2400, want = Math.abs(r - 1) > 0.002 ? 1 : 0;
      if (!x) return true;
      for (let i = 0; i < x.length; i++) {
        this.b[this.w] = x[i];
        this.ph = (this.ph + step + 1) % 1;
        this.wet += (want - this.wet) * 0.002;
        let v = this.wet < 1e-4 ? x[i] : x[i] + (this.tap(this.ph) + this.tap((this.ph + 0.5) % 1) - x[i]) * this.wet; // no shift: no work
        this.env += (Math.abs(x[i]) - this.env) * 0.001;
        if (k > 0 && Math.random() < (k * 60) / sampleRate) this.pop = this.env * 6 * k; // about 60 pops a second at full
        v += this.pop * (Math.random() * 2 - 1);
        this.pop *= 0.9;
        y[i] = v;
        this.w = (this.w + 1) % this.b.length;
      }
      return true;
    }
  });`;
  const WORKLETS = URL.createObjectURL(new Blob([GATE, FXW, TAP, LIMIT, ENV], { type: 'text/javascript' }));
  const FX = {
    ocean: { name: 'Ocean soul', lp: 2800, mod: [0.008, 0.004, 1.5, 0.3, 0.4, 0.8] },        // watery
    mountain: { name: 'Mountain soul', pitch: 0.9, lo: 10, ring: [35, 0.25] },              // rumbling
    infernal: { name: 'Infernal soul', crackle: 0.4, drive: 0.3 },                          // crackling
    cloud: { name: 'Cloud soul', hp: 300, hi: 6, echo: [0.2, 0.35, 0.3] },                  // airy
    hextech: { name: 'Hextech soul', hi: 2, ring: [110, 0.45] },                            // buzzing
    chemtech: { name: 'Chemtech soul', lp: 3500, mod: [0.004, 0.003, 9, 0, 0.2, 0.9] },     // gurgling
    ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => ['spree' + n, { name: 'Killing spree', pitch: 1 - 0.025 * n, lo: 1.6 * n, gain: 1 + 0.04 * n, echo: [0.08, 0.05 * n, 0.05 * n] }])), // bigger each kill
    baron: { name: 'Baron', pitch: 0.8, lo: 8, echo: [0.09, 0.3, 0.3], gain: 1.1 },           // deep and booming
    elder: { name: 'Elder', crackle: 0.6, drive: 0.5, hi: 3, echo: [0.06, 0.15, 0.15] },     // fiery, crackling
    herald: { name: 'Herald', pitch: 0.88, lo: 6, ring: [55, 0.2], echo: [0.12, 0.25, 0.3] }, // a big metal shell
    grubs: { name: 'Voidgrubs', hi: 2, ring: [70, 0.3], mod: [0.004, 0.0015, 7, 0.2, 0.8, 0.5] }, // buzzing, a bit alien
    steal: { name: 'Steal', echo: [0.14, 0.3, 0.45] },                                      // a cocky echo
    river: { name: 'River', lp: 3800, mod: [0.007, 0.0025, 1.2, 0.2, 0.6, 0.5] },           // a bit watery
    ghost: { name: 'Ghost', pitch: 1.04, hp: 400, mod: [0.012, 0.0008, 0.25, 0.7, 0.3, 0.8], echo: [0.35, 0.45, 0.4] }, // hollow, spooky
    speed: { name: 'Speed', mod: [0.003, 0.0026, 0.5, 0.75, 0.7, 0.7] },                    // a whoosh (flanger)
    inhib: { name: 'Inhibitor', pitch: 0.9, drive: 0.3, ring: [60, 0.35] },                 // a super minion
    tower: { name: 'Tower', crackle: 0.25, lo: 6, echo: [0.15, 0.3, 0.35] },                // crumbling stone
    multi: { name: 'Multikill', pitch: 0.75, lo: 12, gain: 1.25, echo: [0.18, 0.5, 0.5] },  // a boom
    ace: { name: 'Ace', hp: 150, echo: [0.3, 0.55, 0.55] },                                 // a stadium
    win: { name: 'Victory', hi: 4, gain: 1.05, echo: [0.25, 0.45, 0.45] },                  // a cheering echo
    lose: { name: 'Defeat', pitch: 0.93, lp: 2000, gain: 0.85 },                            // a bit gloomy
  };
  const RANK = Object.keys(FX);
  const SOULS = { Water: 'ocean', Earth: 'mountain', Fire: 'infernal', Air: 'cloud', Hextech: 'hextech', Chemtech: 'chemtech' };
  function mixFx(list) {
    const m = { pitch: 1, crackle: 0, hp: 20, lp: 20000, lo: 0, hi: 0, drive: 0, mod: null, ring: null, echo: null, gain: 1 };
    for (const f of list) {
      m.pitch *= f.pitch || 1;
      m.gain *= f.gain || 1;
      m.crackle = Math.max(m.crackle, f.crackle || 0);
      m.drive = Math.max(m.drive, f.drive || 0);
      m.hp = Math.max(m.hp, f.hp || 0);
      m.lp = Math.min(m.lp, f.lp || 20000);
      m.lo += f.lo || 0;
      m.hi += f.hi || 0;
      m.mod = f.mod || m.mod;
      m.ring = f.ring || m.ring;
      m.echo = f.echo || m.echo;
    }
    return m;
  }
  function buildFx(out) {
    const amp = (v) => { const g = ac.createGain(); g.gain.value = v; return g; };
    const biq = (type, hz) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = hz; return b; };
    const f = { pitch: new AudioWorkletNode(ac, 'fx', { outputChannelCount: [1] }), hp: biq('highpass', 20), lp: biq('lowpass', 20000), lo: biq('lowshelf', 180), hi: biq('highshelf', 3000) };
    const shaper = ac.createWaveShaper(), mid = amp(1), mod = amp(1), ring = amp(1);
    shaper.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh(4 * (i / 511.5 - 1)));
    Object.assign(f, { dry: amp(1), drive: amp(0), modDry: amp(1), modWet: amp(0), modFb: amp(0), modDepth: amp(0), dl: ac.createDelay(0.05), lfo: ac.createOscillator(),
      ringDry: amp(1), ringWet: amp(0), ringMul: amp(0), ringOsc: ac.createOscillator(), echoWet: amp(0), echoFb: amp(0), echoDl: ac.createDelay(1), echoTone: biq('lowpass', 3500), out: amp(1) });
    f.pitch.connect(f.hp).connect(f.lp).connect(f.lo).connect(f.hi);
    f.hi.connect(f.dry).connect(mid);
    f.hi.connect(shaper).connect(f.drive).connect(mid);
    f.dl.delayTime.value = 0.005;
    f.lfo.connect(f.modDepth).connect(f.dl.delayTime);
    mid.connect(f.modDry).connect(mod);
    mid.connect(f.dl).connect(f.modWet).connect(mod);
    f.dl.connect(f.modFb).connect(f.dl);
    f.ringOsc.connect(f.ringMul.gain); // the voice times a sine wave
    mod.connect(f.ringDry).connect(ring);
    mod.connect(f.ringMul).connect(f.ringWet).connect(ring);
    ring.connect(f.out);
    ring.connect(f.echoWet).connect(f.echoDl).connect(f.echoTone).connect(f.out);
    f.echoTone.connect(f.echoFb).connect(f.echoDl);
    f.out.connect(out);
    f.lfo.start();
    f.ringOsc.start();
    return f;
  }
  // Which effects are on your voice now (FX names), from the room's mode, League's game data and your minimap
  let ended = null; // { result, room, at } once League says the game is over: the victory or defeat voice for 2 minutes
  const gameNow = () => (league ? (+league.t || 0) + (performance.now() - leagueAt) / 1000 : 0); // League's clock, s
  function myFx() {
    const out = [], L = league, ev = (L && Array.isArray(L.events) && L.events) || [], t = gameNow(), team = mine.team;
    if (has('legends')) {
      if (L && team) {
        const died = Math.max(-1, ...ev.filter((e) => e.e === 'kill' && e.on).map((e) => e.t)); // your last death
        const buff = (what, s) => !mine.dead && ev.some((e) => e.e === what && e.team === team && e.alive && e.t > died && t - e.t < s);
        if (buff('baron', 180)) out.push('baron');
        if (buff('elder', 150)) out.push('elder');
        if (buff('herald', 90)) out.push('herald');
        if (buff('grubs', 90)) out.push('grubs');
        // an enemy tower or inhibitor your team took (of: whose it was), for everyone on the team
        const took = (what, s) => ev.some((e) => e.e === what && e.of && e.of !== team && t - e.t < s);
        if (took('inhib', 20)) out.push('inhib');
        if (took('tower', 10)) out.push('tower');
        const drakes = ev.filter((e) => e.e === 'dragon' && e.team === team);
        if (drakes.length >= 4) out.push(SOULS[drakes[3].type]); // the fourth dragon brings the soul
        const kills = ev.filter((e) => e.e === 'kill' && e.me && !e.on && e.t > died).length;
        if (ev.some((e) => e.e === 'multi' && t - e.t < 4)) out.push('multi');
        else if (kills && !mine.dead) out.push('spree' + Math.min(5, kills));
        if (ev.some((e) => e.me && e.stolen && t - e.t < 60)) out.push('steal');
        if (ev.some((e) => e.e === 'ace' && e.team === team && t - e.t < 8)) out.push('ace');
      }
      if (ended && performance.now() - ended.at < 120000) out.push(ended.result === 'Win' ? 'win' : 'lose');
    }
    if (has('immersive')) {
      if (L && mine.dead) out.push('ghost');
      else if (fresh(me) && Terrain.atMinimap(me) === 2) out.push('river');
      if (L && !mine.dead && L.me && L.me.speed >= 500) out.push('speed'); // Ghost, Homeguard, speed ultimates
    }
    return out.filter((n) => FX[n]).sort((a, b) => RANK.indexOf(a) - RANK.indexOf(b));
  }
  let fx = null, fxNow = [], fxMix = mixFx([]), fxWas = ''; // the nodes, the effects on now (FX names), their mix
  function applyFx() {
    const names = myFx(), disguise = swapOn() && rm.pitch && sw.pitch[slot];
    if (names.join() !== fxNow.join()) { fxNow = names; send(meMsg()); }
    fxMix = mixFx([...names.map((n) => FX[n]), ...(disguise ? [{ pitch: disguise }] : [])]);
    const m = fxMix, key = JSON.stringify(m);
    if (!fx || key === fxWas) return;
    fxWas = key;
    const now = ac.currentTime, to = (param, v) => param.setTargetAtTime(v, now, 0.1);
    const [md, depth, rate, fb, dry, wet] = m.mod || [0.005, 0, 1, 0, 1, 0], [hz, rw] = m.ring || [50, 0], [ed, efb, ew] = m.echo || [0.2, 0, 0];
    to(fx.pitch.parameters.get('ratio'), Math.min(1.5, Math.max(0.6, m.pitch)));
    to(fx.pitch.parameters.get('crackle'), m.crackle);
    to(fx.hp.frequency, m.hp);
    to(fx.lp.frequency, m.lp);
    to(fx.lo.gain, Math.min(15, m.lo));
    to(fx.hi.gain, Math.min(12, m.hi));
    to(fx.dry.gain, 1 - 0.5 * m.drive);
    to(fx.drive.gain, 0.8 * m.drive);
    to(fx.dl.delayTime, md);
    to(fx.modDepth.gain, depth);
    to(fx.lfo.frequency, rate);
    to(fx.modFb.gain, fb);
    to(fx.modDry.gain, dry);
    to(fx.modWet.gain, wet);
    to(fx.ringOsc.frequency, hz);
    to(fx.ringDry.gain, 1 - rw);
    to(fx.ringWet.gain, rw);
    to(fx.echoDl.delayTime, ed);
    to(fx.echoFb.gain, efb);
    to(fx.echoWet.gain, ew);
    to(fx.out.gain, Math.min(1.6, Math.max(0.4, m.gain)));
  }
  // Gibberish, for each of the other team's voices: speech inversion, the old radio scrambler. The voice times a
  // 3.4 kHz tone turns it inside out (high sounds low, low sounds high), so it's still there but makes no sense.
  function scrambler(c) {
    const lp = () => { const b = c.createBiquadFilter(); b.frequency.value = 3000; b.Q.value = 0.707; return b; };
    const a = lp(), mul = c.createGain(), b = lp(), d = lp(), out = c.createGain(), osc = c.createOscillator();
    mul.gain.value = out.gain.value = 0;
    osc.frequency.value = 3400;
    osc.connect(mul.gain);
    osc.start();
    a.connect(mul).connect(b).connect(d).connect(out);
    return { in: a, out, osc };
  }
  // Studio voice: your mic again without the browser's processing, and every call at 96 kbps; Less data: 16 kbps; else
  // 80: WebRTC's own choice for a voice, about 32, mixes in its speech coder, which takes 2 to 4 dB off 3 to 7 kHz
  function studio() {
    if (raw) getMic().catch(() => say('Could not reopen your microphone.'));
    for (const p of peers.values()) useBitrate(p);
  }
  async function useBitrate(p) {
    const want = lowCall(p) || p.weak ? 16000 : opts.studio ? 96000 : 80000, s = p.call && p.call.peerConnection && p.call.peerConnection.getSenders().find((x) => x.track && x.track.kind === 'audio');
    if (!s || p.rate === want) return;
    try {
      const q = s.getParameters();
      if (!q.encodings || !q.encodings.length) return; // not connected yet: the 5 s check tries again
      q.encodings[0].maxBitrate = want;
      // voice first on a busy connection, as Discord's packet priority: Chromium sends these packets ahead of the rest
      // (screens, files) and marks them for routers that honour it
      q.encodings[0].priority = q.encodings[0].networkPriority = 'high';
      await s.setParameters(q);
      p.rate = want;
    } catch (err) { console.warn('bitrate:', err); }
  }
  const toggleMute = () => { muted = !muted; applyMic(); if (opts.beeps) chime(muted ? 'mute' : 'unmute'); };
  // Muted warning: talking for most of a second while muted gets a popup (and on the overlay), at most every 30 s
  let loudFrom = 0, loudAt = -Infinity, mutedWarned = -Infinity;
  function mutedTalk() {
    const now = performance.now();
    if (now - loudAt > 1500) loudFrom = now; // a new stretch of talking
    loudAt = now;
    if (now - loudFrom < 800 || now - mutedWarned < 30000) return;
    mutedWarned = now;
    notify(`You’re muted.${keys.mute ? ` Press ${keys.mute} to unmute.` : ''}`, true);
  }
  const showGate = () => { $('gateOut').textContent = gate ? pct(gate) : 'Off'; };
  $('gate').value = gate;
  showGate();
  $('gate').addEventListener('input', (e) => {
    gate = +e.target.value;
    store.set('lpc-gate', gate);
    showGate();
    if (gateNode) gateNode.parameters.get('threshold').value = gate;
  });
  $('micTest').addEventListener('click', () => getMic().catch(() => say('Could not open a microphone. Plug one in or allow it for this site.')));
  $('micSel').addEventListener('change', (e) => { store.set('lpc-mic', e.target.value); getMic().catch(() => say('Could not switch to that microphone.')); });
  // ---- mic coach: Set the gate for me listens to your room for 3 s while you're quiet and puts the noise gate just
  // above its background noise. A mic that clips again and again (its loudest sounds cut off at full scale, which
  // crackles: 5 times in 10 s) gets a note here, a popup once while you're in a room, and a line in friends' Help.
  let coach = null, clipped = [], clipAt = -Infinity, clipWarned = false;
  const coachSay = (text) => { $('coachNote').textContent = text; $('coachNote').hidden = !text; };
  $('gateAuto').addEventListener('click', async () => {
    if (coach) return;
    try { if (!raw) await getMic(); } catch { return say('Could not open a microphone. Plug one in or allow it for this site.'); }
    coach = [];
    coachSay('Listening to your room: stay quiet for 3 seconds…');
    await sleep(3000);
    const noise = coach.sort((a, b) => a - b)[Math.floor(coach.length * 0.95)] || 0; // the gate's levels, about 47 a second
    coach = null;
    if (noise > 0.2) return coachSay('That was too loud for background noise. Stay quiet and press it again; in a loud room, Smart noise removal helps more.');
    $('gate').value = Math.max(0.02, Math.round((noise * 1.5 + 0.02) * 100) / 100);
    $('gate').dispatchEvent(new Event('input'));
    coachSay(`Noise gate set to ${pct(gate)}, just above your room’s background noise.`);
  });
  // ---- Bluetooth warning: on Windows a Bluetooth headset's mic works in phone quality, and while it's in use the
  // headset plays everything in phone quality too, so all of it sounds muffled. So while Windows' default mic is a
  // Bluetooth headset's and you haven't picked one, another real mic is picked for you, as if in Voice settings (where
  // you can pick the headset's again).
  // Bluetooth headset microphones normally expose their hands-free profile in the Windows device label. Use that
  // stable device signal; synthetic beeps and quiet speech can lack high frequencies and must not trigger a warning.
  let btMic = false;
  const phoneQuality = (label) => /hands-?free|bluetooth|\bAG Audio\b|\bHeadset \(/i.test(label); // Headset (…): Windows 11's name for one
  const NOT_A_MIC = /stereo mix|wave ?link|\bcable\b|voicemeeter|virtual|loopback|\bmix\b|line in|broadcast|krisp|sonar|steam streaming|mirror|iriun|droidcam/i;
  function notBtMic(ins) {
    const def = ins.find((d) => d.deviceId === 'default');
    const other = def && phoneQuality(def.label) && ins.find((d) => d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications' && d.label && !phoneQuality(d.label) && !NOT_A_MIC.test(d.label));
    if (!other) return '';
    store.set('lpc-mic', other.deviceId);
    notify(`Premade now uses ${other.label} as your mic: your Bluetooth headset’s own mic makes it play everything in phone quality, which sounds muffled. You can pick the headset’s mic again in Settings, Voice.`, true);
    return other.deviceId;
  }
  function btCheck() {
    const label = raw.getAudioTracks()[0].label;
    btMic = phoneQuality(label);
    $('btNote').hidden = !btMic;
    const seen = load('lpc-btwarned', []);
    if (!btMic || seen.includes(label)) return;
    store.set('lpc-btwarned', JSON.stringify([...seen, label].slice(-20)));
    notify('Your mic is in phone quality (a Bluetooth headset’s mic, most likely), and while it’s on, the headset plays everything in phone quality too, so it all sounds muffled. Any other mic, or the headset’s own USB dongle or cable, fixes it.', true);
  }
  // ---- Windows' own ducking (app 1.28.4): while a mic is open for voice chat, as Chromium marks yours, Windows turns
  // every other sound down, your game too, unless its Communications setting (Sound control panel) is Do nothing. It
  // turns down the sounds already playing when the mic opens, and Chromium opens its speakers before the mic, so most
  // likely Premade's voices too. A note by your mic with a button that opens that setting, and a popup the first time
  // (again since What's new 103, which says it can quiet your friends' voices).
  const DUCK = ['mute every other sound', 'turn every other sound down by 80%', 'turn every other sound down by half'];
  async function duckCheck() {
    const d = client && client.ducking ? await client.ducking().catch(() => 3) : 3;
    $('duckNote').hidden = !DUCK[d];
    if (!DUCK[d] || store.get('lpc-duckwarned2')) return;
    store.set('lpc-duckwarned2', '1');
    notify(`Windows is set to ${DUCK[d]} while you’re in voice chat, your game too, and it can make your friends’ voices quiet as well. Settings, Voice, Microphone can turn that off.`, true);
  }
  $('duckFix').addEventListener('click', () => client.soundSettings());
  addEventListener('focus', () => { if (!$('duckNote').hidden) duckCheck(); }); // back from Windows' setting
  // the raw mic, ten times a second: clipping
  function micCheck() {
    if (!micAn || !raw) return;
    micAn.getFloatTimeDomainData(wave);
    let n = 0, e = 0;
    for (const v of wave) { if (Math.abs(v) >= 0.99) n++; e += v * v; }
    const now = performance.now();
    if (n >= 4 && (clipped = clipped.filter((t) => now - t < 10000)).push(now) >= 5) {
      clipAt = now;
      coachSay(`Your mic is too loud: its loudest sounds get cut off, which crackles. ${PHONE ? 'Hold your phone a little further from your mouth.' : 'Turn it down in Windows’ sound settings (Recording, your mic, Levels) or move it further from your mouth.'}`);
      if (peer && !clipWarned) { clipWarned = true; notify(PHONE ? 'Your mic is too loud, so your voice crackles. Hold your phone a little further from your mouth.' : 'Your mic is too loud, so your voice crackles. Turn it down in Windows’ sound settings.', true); }
    }
  }
  // ---- echo check: when a friend's mic sends your own voice back to you (their speakers, whose sound their echo
  // cancelling takes out unless Studio voice turned it off), you're both told, at most every 10 minutes. It's an echo
  // when their sound follows yours closely (the env worklet: both loudnesses, about 94 times a second) 30 ms to 1.2 s
  // later, not the other way round, at a level you'd hear (-30 dB or more).
  const corr = (x, y, lag) => { // how closely y follows x, lag steps later, and how loud y is for each bit of x
    let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i + lag < x.length; i++) { const u = x[i], v = y[i + lag]; n++; sx += u; sy += v; sxx += u * u; syy += v * v; sxy += u * v; }
    const cxy = sxy - (sx * sy) / n, vx = sxx - (sx * sx) / n, vy = syy - (sy * sy) / n;
    return vx > 0 && vy > 0 ? [cxy / Math.sqrt(vx * vy), cxy / vx] : [0, 0];
  };
  function follows(x, y) {
    let best = [0, 0];
    for (let lag = 3; lag <= 110; lag++) { const c = corr(x, y, lag); if (c[0] > best[0]) best = c; }
    return best;
  }
  function echoCheck(p, [a, b]) {
    if (!opts.echoCheck) return;
    const e = p.env || (p.env = { a: [], b: [], n: 0, hits: 0 });
    e.a.push(...a); e.b.push(...b);
    e.a.splice(0, e.a.length - 750); e.b.splice(0, e.b.length - 750); // the last 8 s
    if (++e.n % 4 || e.a.filter((v) => v > 0.01).length < 50) return; // every 2 s, once you've talked half a second of them
    const [c, k] = follows(e.a, e.b), [back] = follows(e.b, e.a);
    e.hits = c > 0.6 && back < c - 0.25 && k > 0.03 ? e.hits + 1 : 0; // twice in a row: an echo
    if (e.hits < 2 || performance.now() - (p.echoes || -Infinity) < 600000) return;
    p.echoes = performance.now();
    const [conn] = p.conns;
    if (conn) conn.send({ t: 'echo' });
    notify(`You hear your own voice back from ${nameOf(p)}’s mic, so Premade told them how to fix it.`, true);
  }
  let echoedAt = -Infinity;
  function echoMine(p) { // a friend hears themselves through your mic
    if (performance.now() - echoedAt < 300000) return;
    echoedAt = performance.now();
    notify(`${nameOf(p)} hears their own voice back through your mic. Headphones fix it${opts.studio ? ', or turn off Studio voice, which turns off echo cancelling' : ''}.`, true);
  }

