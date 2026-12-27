  // ---- Aion 2 live fight (desktop app 1.34): client.aionLive turns client/aionlive.js on, which reads the game's
  // traffic through Npcap; the fight comes back four times a second (app 1.37.1; twice before). The Aion 2 tabs (the tracker, on this same site, so it
  // shares this storage) show it all: DPS has the fight, its switch and past fights, Checklist the entry tickets, Profile
  // your party. Written here: lpc-aion-live { at, state, party, fight } at most four times a second (state: off, on, game,
  // npcap, error, update), lpc-aion-party ({ at, members }, with class, CP and gear from NC's pages), lpc-aion-skills
  // ({ id: name }), lpc-aion-history (finished fights, newest 200), lpc-aion-tickets, lpc-aion-sched ({ day, week,
  // siege, siegeEnded, at }: the game's next resets and siege, ms) and lpc-aion-bosses ({ world: { world, at, list: [{ id,
  // up, at }] } }: each zone's field boss list as its map last showed it; at is a dead boss's respawn). The tracker asks with
  // lpc-aion-want: '1' after its ban warning, '0' to stop, 'party' or 'all' for whose damage, each followed by '|' and a time.
  let aionFight = null, aionState = 'off', aionWritten = 0, aionPartyWas = '', aionTixWas = '', aionSchedWas = '', aionBossesWas = 0;
  const aionPut = (k, v) => store.set(k, JSON.stringify(v));
  let aionLater = 0;
  function aionPublish(force) {
    const now = Date.now();
    if (!force && now - aionWritten < 250) { aionLater = aionLater || setTimeout(() => { aionLater = 0; aionPublish(true); }, 250 - (now - aionWritten)); return; } // the latest goes out a moment later
    aionWritten = now;
    // in a dungeon each player's deaths are the whole run's (all its bosses), not the fight's (Rayan, 8 Nov); after you
    // leave, still on the fight that was up
    const f = aionFight && aionFight.players ? aionFight : null, run = f && aionRun && (!aionRun.done || f.target === aionRun.target) ? aionRun : null;
    aionPut('lpc-aion-live', { at: now, state: aionState, party: opts.aionParty, fight: run ? { ...f, players: f.players.map((p) => ({ ...p, deaths: run.deaths.filter((d) => d.name === p.name).length })) } : f });
  }
  // party members: server, level and item level come with the party; class, combat power, gear and skill names from
  // NC's pages, asked once per member
  const aionChars = new Map(), aionSkills = load('lpc-aion-skills', {});
  function aionParty(members) {
    aionPut('lpc-aion-party', { at: Date.now(), members: members.map((m) => ({ ...m, ...(aionChars.get(`${m.name}@${m.server}`) || {}) })) });
    for (const m of members) {
      const key = `${m.name}@${m.server}`;
      if (aionChars.has(key) || !client || !client.aionChar) continue;
      aionChars.set(key, null);
      client.aionChar(m.name, m.server, m.cls, m.level).then((v) => {
        if (!v) return;
        const { skills, ...rest } = v;
        aionChars.set(key, rest);
        Object.assign(aionSkills, skills);
        aionPut('lpc-aion-skills', aionSkills);
        if (aionFight && aionFight.members) aionParty(aionFight.members);
      });
    }
  }
  // entry tickets: each as it changes, all of them at login
  let aionTix = load('lpc-aion-tickets', {});
  function aionTickets(list) {
    for (const x of list) aionTix[x.id] = { ...aionTix[x.id], ...x };
    aionPut('lpc-aion-tickets', aionTix);
  }
  async function aionLiveSet() {
    if (!client || !client.aionLive) { aionState = client ? 'update' : 'off'; return aionPublish(true); }
    const r = await client.aionLive(opts.aionLive, opts.aionParty);
    if (opts.aionLive && r !== 'on') { opts.aionLive = false; saveOpts(); }
    aionState = opts.aionLive ? 'on' : r === 'npcap' || r === 'error' ? r : 'off';
    aionFight = null;
    aionPublish(true);
  }
  // the meter names players only (client/aionlive.js): a boss fight gets its name off the screen, from the run reader's
  // boss bar while it shows the same health (Rayan's runs 8-9 Nov: every boss fight saved with no name, so pace and the
  // Pull log mixed all three). Kept per fight, by when it started: the last 20.
  // ponytail: trash you hit at the boss's health while the boss is targeted would get its name; rare, and short
  const aionNames = new Map();
  function liveName(s) {
    const start = Date.now() - s.secs * 1000;
    for (const [a, n] of aionNames) if (Math.abs(a - start) < 4000) return n;
    const r = screenRec && screenRec.run ? screenRec : null, t = r ? Math.round((Date.now() - r.at) / 1000) : 0, n = r && r.names[r.names.length - 1];
    if (!n || !(n[0] >= r.barAt) || !(t - r.hpAt <= 2) || s.pct == null || !(Math.abs(s.pct - r.hpLast) <= 3)) return ''; // its name read since this bar showed, its health just now
    aionNames.set(start, n[1]);
    if (aionNames.size > 20) aionNames.delete(aionNames.keys().next().value);
    return n[1];
  }
  if (client && client.on) client.on('aion-live', (s) => {
    if (s && s.players && !s.target) s.target = liveName(s);
    aionFight = s;
    if (s && s.players && aionRun && !aionRun.done) { runDeaths(aionRun, s, true); aionRun.target = s.target; }
    if (s && s.off) aionState = 'game';
    else if (aionState === 'game') aionState = 'on';
    const tix = JSON.stringify((s && s.tickets) || []);
    if (tix !== aionTixWas) { aionTixWas = tix; if (tix !== '[]') aionTickets(s.tickets); } // none while the game is closed ({ off })
    // the game's own schedule and the map's field boss lists (one per zone), as it sends them
    const sched = JSON.stringify((s && s.sched) || {});
    if (sched !== aionSchedWas) { aionSchedWas = sched; if (sched !== '{}') aionPut('lpc-aion-sched', { ...load('lpc-aion-sched', {}), ...s.sched, at: Date.now() }); }
    if (s && s.bosses && s.bosses.at !== aionBossesWas) { aionBossesWas = s.bosses.at; aionPut('lpc-aion-bosses', { ...load('lpc-aion-bosses', {}), [s.bosses.world]: s.bosses }); }
    const party = JSON.stringify((s && s.members) || []);
    if (party !== aionPartyWas) { aionPartyWas = party; aionParty(s.members || []); }
    aionPublish();
    if (s && s.active && s.players) aionTrack(s);
    if (s && s.players && screenRec && screenRec.run) runDeaths(screenRec, s);
  });
  // ---- pace and rotation tests (What's new 130): each live fight's clock gives, once a second, the boss's HP and your
  // damage. The fastest kill of each boss keeps its HP each second (lpc-aion-pace { target: { at, secs, hp } }) for the
  // pop-up's "+4% vs your best". With a test on (lpc-aion-test { name, at }, from the DPS page or the pop-up), each fight
  // Live fight saves after it started is a run (lpc-aion-tests, newest 300): DPS, opener (0-10 s) and burst (10-20 s)
  // damage and skill shares. Only Live fight's own numbers; the last 5 targets' curves, 30 minutes each at most.
  const aionCurves = new Map();
  function aionTrack(f) {
    const now = Date.now(), k = f.target || ''; // unnamed fights share '' (one at a time): a boss's curve goes on under the name liveName gives it a few seconds in
    let c = aionCurves.get(k);
    const u = k && aionCurves.get(''); // this fight's curve from before it had its name (not an earlier pull's under it)
    if (u && f.secs - u.sec >= 0 && f.secs - u.sec <= 3) { c = u; aionCurves.delete(''); }
    aionCurves.delete(k); // kept in order of last use, so the 5-target cap drops the adds, not the boss
    // the same fight only while its clock has run on with real time: one under the same name later starts over; one first
    // seen late (Premade restarted) gets no opener or pace
    if (!c || f.secs < c.sec || f.secs - c.sec > (now - c.at) / 1000 + 3) c = { sec: f.secs > 3 ? f.secs - 1 : -1, late: f.secs > 3, hp: [], dmg: [] };
    aionCurves.set(k, c);
    if (aionCurves.size > 5) aionCurves.delete(aionCurves.keys().next().value);
    c.at = now;
    if (f.secs <= c.sec || f.secs > 1800) return;
    const me = f.players.find((p) => p.me), d = me ? me.damage : null; // not known yet: no opener rather than 0
    for (let i = c.sec + 1; i <= f.secs; i++) { c.hp[i] = f.pct; c.dmg[i] = d; }
    c.sec = f.secs;
  }
  function aionDone(f) {
    const c = f.target && aionCurves.get(f.target);
    if (!c || Math.abs(c.sec - f.secs) > 3) return;
    aionCurves.delete(f.target);
    if (f.killed && !c.late && c.hp.some((v) => v != null)) {
      const pace = load('lpc-aion-pace', {}), best = pace[f.target];
      if (!best || f.secs < best.secs) {
        pace[f.target] = { at: f.at, secs: f.secs, hp: c.hp };
        aionPut('lpc-aion-pace', Object.fromEntries(Object.entries(pace).sort(([, a], [, b]) => b.at - a.at).slice(0, 40)));
      }
    }
    const t = load('lpc-aion-test', null), me = f.players.find((p) => p.me);
    if (!t || !t.name || !me || f.at < t.at - 2000) return;
    const run = { test: t.name, at: f.at, target: f.target, secs: f.secs, dps: me.dps, dmg: me.damage, crit: me.crit,
      open: c.dmg[10] ?? null, burst: c.dmg[20] != null && c.dmg[10] != null ? c.dmg[20] - c.dmg[10] : null, skills: (me.skills || []).map((k) => [k.id, k.share]) };
    aionPut('lpc-aion-tests', [run, ...load('lpc-aion-tests', [])].slice(0, 300));
  }
  // finished fights: the app keeps the newest 200 (aion-fights.json), most of them trash (Rayan's, 9 Nov: 160 under a
  // minute, so a day and a half). Boss fights (named here, or a minute and more) are also kept here
  // (lpc-aion-boss-fights, newest 100), and lpc-aion-history is both, newest first, 200 at most.
  let aionHist = [], aionApp = [], aionBossHist = load('lpc-aion-boss-fights', []);
  function aionHistSet() {
    const b = new Set(aionBossHist.map((f) => f.at)); // the same fight in both: this copy has its name
    aionHist = [...aionBossHist, ...aionApp.filter((f) => !b.has(f.at)).slice(0, 200 - aionBossHist.length)].sort((x, y) => y.at - x.at);
    aionPut('lpc-aion-history', aionHist);
  }
  if (client && client.on) client.on('aion-fight', (f) => {
    const n = !f.target && [...aionNames].find(([a]) => Math.abs(a - f.at) < 4000);
    if (n) f = { ...f, target: n[1] };
    aionApp = [f, ...aionApp].slice(0, 200);
    if (n || f.secs >= 60) { aionBossHist = [f, ...aionBossHist].slice(0, 100); aionPut('lpc-aion-boss-fights', aionBossHist); }
    aionHistSet();
    aionDone(f);
    runFought(f);
  });
  if (client && client.aionFights) client.aionFights().then((l) => {
    aionApp = Array.isArray(l) ? l : [];
    const had = new Set(aionBossHist.map((f) => f.at));
    aionBossHist = [...aionBossHist, ...aionApp.filter((f) => f.secs >= 60 && !had.has(f.at))].sort((x, y) => y.at - x.at).slice(0, 100);
    aionPut('lpc-aion-boss-fights', aionBossHist);
    aionHistSet();
  });
  // the meter pop-up (desktop app 1.36): the DPS tab asks with lpc-aion-meter '1' or '0' (then '|' and a time); this
  // page gives it the theme's colours (lpc-aion-theme) and says '0' again when it's closed in its own window
  const aionMeterTheme = () => { const cs = getComputedStyle(document.documentElement), v = {};
    for (const k of ['--bg', '--panel', '--raised', '--fg', '--muted', '--line', '--gold', '--gold-hi', '--gold-line', '--accent-fg', '--bad']) v[k] = cs.getPropertyValue(k).trim();
    aionPut('lpc-aion-theme', v); };
  addEventListener('storage', (e) => {
    if (e.key !== 'lpc-aion-meter' || !e.newValue) return;
    const on = e.newValue.split('|')[0] === '1';
    if (!client || !client.aionMeter) { if (on) notify('The DPS pop-up needs the newest desktop app: Settings, Update.', true); return; }
    if (on) aionMeterTheme();
    client.aionMeter(on);
  });
  if (client && client.on) client.on('aion-meter', (on) => { if (!on) store.set('lpc-aion-meter', '0|' + Date.now()); });
  addEventListener('storage', (e) => {
    if (e.key !== 'lpc-aion-want' || !e.newValue) return;
    const ask = e.newValue.split('|')[0]; // then a time, so asking the same twice is still a change
    if (ask === 'party' || ask === 'all') opts.aionParty = ask === 'party';
    else opts.aionLive = ask === '1';
    saveOpts();
    aionLiveSet();
  });
  aionLiveSet();
