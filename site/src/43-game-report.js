  // ---- a game report's extras (desktop app 1.7), when it opens: League's replay, your laning at 10 and 15 minutes,
  // and when everyone bought each item, from the game's timeline
  const REPLAY = { incompatible: 'No replay: it’s from an older patch', missingOrExpired: 'No replay: Riot no longer keeps it', unsupported: 'No replay for this kind of game', lost: 'No replay right now', error: 'No replay right now' };
  // From patch 26.21 (16.21 to League's client) Riot keeps replay downloads for League's own match history, and only
  // of games you played in: when League won't give one then, the button says why. mine: you played in the game.
  const REPLAY_RULE = ['No replay here: since patch 26.21, download it in League’s match history', 'No replay: since patch 26.21, Riot gives replays only of games you played in'];
  const replayRule = () => !!patch && (([a, b]) => a > 16 || (a === 16 && b >= 21))(patch.v.split('.').map(Number));
  async function replayState(id, btn, mine) {
    const m = await lcuGet(`/lol-replays/v1/metadata/${id}`), st = (m && m.state) || 'error', busy = ['downloading', 'checking', 'found'].includes(st);
    const ruled = replayRule() && !busy && !['watch', 'download', 'retryDownload', 'incompatible', 'missingOrExpired', 'unsupported'].includes(st);
    btn.dataset.st = st;
    btn.disabled = !['download', 'retryDownload', 'watch'].includes(st);
    btn.textContent = st === 'watch' ? 'Watch the replay' : st === 'download' || st === 'retryDownload' ? 'Download the replay' : st === 'downloading' ? `Downloading the replay: ${m.downloadProgress | 0}%`
      : st === 'checking' || st === 'found' ? 'Looking for the replay…' : ruled ? REPLAY_RULE[mine ? 0 : 1] : REPLAY[st] || 'No replay';
    if (btn.dataset.asked && !busy && st !== 'download' && st !== 'retryDownload') { delete btn.dataset.asked; checked('replay', st === 'watch'); } // the patch check: a download of yours worked, or not
    if (busy) setTimeout(() => { if (btn.isConnected) replayState(id, btn, mine); }, 2000);
  }
  async function replayClick(id, btn, mine) {
    const watch = btn.dataset.st === 'watch', body = { componentType: 'replay-button_match-history' };
    btn.disabled = true;
    const ok = okStatus(await lcuAsk('POST', `/lol-replays/v1/rofls/${id}/${watch ? 'watch' : 'download'}`, body));
    if (!watch && mine) { if (ok) btn.dataset.asked = '1'; else checked('replay', false, true); }
    if (!ok) notify(!watch && replayRule() ? CHECKS.replay[1] : `League didn’t ${watch ? 'start' : 'download'} the replay.`, true);
    await replayState(id, btn, mine);
  }
  // the app stays open for days, so these caches of whole games keep only their newest few: a timeline is a megabyte or
  // two, and the jungle clock alone asks five a game
  const keepNewest = (m, n) => { for (const k of m.keys()) { if (m.size <= n) break; m.delete(k); } };
  const timelines = new Map(); // game id -> Promise of its timeline, the newest 10
  const timelineOf = (id) => { // asked again next time when Riot has none yet
    if (!timelines.has(id)) { timelines.set(id, lcuGet(`/lol-match-history/v1/game-timelines/${id}`).then((tl) => { if (!goodTl(tl)) timelines.delete(id); return tl; })); keepNewest(timelines, 10); }
    return timelines.get(id);
  };
  function reportOpen(box, r) {
    if (!box) return;
    riotMore(box, r);
    if (box.dataset.done || !lcuOn() || !has17()) return;
    box.dataset.done = '1';
    const btn = mk('button', 'btn small replay', 'Looking for the replay…'), mine = !!me0 && r.players.some((p) => p.puuid === me0.puuid), bar = box.querySelector('.rbar');
    btn.type = 'button';
    btn.disabled = true;
    btn.addEventListener('click', () => replayClick(r.id, btn, mine));
    if (bar) bar.append(btn); else { const tb = mk('div', 'toolbar'); tb.append(btn); paneOf(box, 'overview').prepend(tb); }
    replayState(r.id, btn, mine);
    itemsSoon();
    timelineOf(r.id).then(async (tl) => {
      for (let i = 0; i < 10 && !ddItems; i++) await sleep(300);
      const ok = goodTl(tl), buys = await buysFor(r, ok ? tl : null), how = await hiBits(r).catch(() => null), ov = paneOf(box, 'overview');
      if (ok) {
        const lane = laningEl(r, tl, how), mine = laneRepEl(r, tl);
        rtabFill(box, 'laning', lane ? [mine, lane, junglerEl(r, tl)].filter(Boolean) : mine ? [mine] : []);
        const grubs = teamMonsters(r, tl, 'HORDE'), vs = box.querySelector('.sbvs');
        if (vs && grubs) vs.append(vsBar('Voidgrubs', ...grubs));
        let fig = ov.querySelector(':scope > .goldfig.lead');
        if (!fig) { const g = tlTeamGold(r, tl); if (g) ov.prepend((fig = goldFig(g))); }
        if (fig) whenEl(r, tl, fig);
        const gpc = planReportEl(r, tl), cre = coachReportEls(r, tl); // What's new 245, 247
        if (gpc) ov.append(gpc);
        if (cre) (gpc || ov.appendChild(elm('section', 'gpcheck', elm('h3', 'ph', 'Game plan')))).append(...cre);
        laneWinners(r, tl, box);
        Object.assign(box, { tl, l10: r.mode === 'CLASSIC' ? lanesAt10(r, tl) : null });
        r.plates = platesOf(tl, r.players.map((p, i) => p.pid || i + 1)) || r.plates;
        drawerFill(box, r);
      } else ov.append(mk('p', 'hint', 'Riot has no timeline for this game.'));
      rtabFill(box, 'builds', [buildsEl(r, buys, how)]);
    });
  }

  // ---- a report's parts from Riot, when it opens (no League needed): Riot's extra numbers for all ten, from Riot's
  // copy of the game (League's client leaves them out), and how each player's game ranks among high elo games on their
  // champion in their role
  const copies = new Map(); // game id -> Riot's copy of it (a promise), the newest 20 (Trends reads one for each of your games); asked again when there was none
  function riotCopy(id, plat) {
    if (!PLATS[plat]) return Promise.resolve(null);
    if (!copies.has(id)) {
      copies.set(id, riotCheck().then(() => (riotOn ? riotGet(PLATS[plat][1], `/lol/match/v5/matches/${plat.toUpperCase()}_${id}`) : null)).catch(() => null)
        .then((m) => (m && m.info && Array.isArray(m.info.participants) ? m : (copies.delete(id), null))));
      keepNewest(copies, 20);
    }
    return copies.get(id);
  }
  // your games' extra numbers, for Trends: game id -> [when, ...EXTRA's], newest 150 (lpc-extra)
  let extras = load('lpc-extra', {});
  if (!extras || typeof extras !== 'object' || Array.isArray(extras)) extras = {};
  function keepExtra(id, at, x) {
    extras = Object.fromEntries([...Object.entries(extras), [id, [at, ...(x || [])]]].sort((a, b) => b[1][0] - a[1][0]).slice(0, 150));
    store.set('lpc-extra', JSON.stringify(extras));
  }
  // each player's extra numbers (x), and their whole rune page, from Riot's copy of the game; whether it had them
  async function extrasFor(r) {
    if (r.players.every((p) => p.x)) return true;
    const m = await riotCopy(r.id, r.plat || myPlat), ps = m ? m.info.participants : [];
    r.players.forEach((p, i) => {
      const q = ps.find((x) => x.participantId === (p.pid || i + 1) && x.championId === p.champ) || ps.find((x) => x.championId === p.champ && x.teamId === p.team);
      if (!q) return;
      p.x = extraIn(q);
      if (!p.rn || p.rn.length < 11) p.rn = runesIn(q) || p.rn;
    });
    const me = r.players[r.me];
    if (me && me.x && me0 && me.puuid === me0.puuid) keepExtra(r.id, r.at, me.x);
    if (reports[r.id] === r) store.set('lpc-reports', JSON.stringify(reports));
    return r.players.some((p) => p.x);
  }
  // how a game ranks among high elo games on that champion in that role (our server keeps each game's length, gold,
  // vision and damage since it was updated): where its KDA, kill participation, and damage, gold, CS and vision a minute
  // fall among them, averaged, from 0 to 100 (50: their middle). x: [kills, deaths, assists, CS]; m: [seconds, gold,
  // vision, damage, the team's kills, the team's damage], as our server keeps them. Null without 20 such games.
  const hiOk = (g) => Array.isArray(g.x) && g.x.length === 4 && Array.isArray(g.m) && g.m.length === 6 && g.m[0] > 0;
  const HI = [(x) => (x[0] + x[2]) / Math.max(1, x[1]), (x, m) => Math.min(1, (x[0] + x[2]) / Math.max(1, m[4])), (x, m) => (60 * m[3]) / m[0], (x, m) => (60 * m[1]) / m[0], (x, m) => (60 * x[3]) / m[0], (x, m) => (60 * m[2]) / m[0]];
  const hiShape = (r, p) => { const team = r.players.filter((q) => q.team === p.team); return [[p.k, p.d, p.a, p.cs], [r.len, p.gold, p.vision, p.dmg, team.reduce((n, q) => n + q.k, 0), team.reduce((n, q) => n + q.dmg, 0)]]; };
  // ---- a player's game by area (What's new 219): each number as how many of the games it's measured against it beats
  // (ties count half), an area the average of its numbers, the overall ring the areas' average. A game: { x, m } as our
  // server keeps them (hiShape for a player in a report), l: CS, gold and XP at 10 against the lane opponent.
  const RINGS = [['fight', 'Fighting'], ['dmg', 'Damage'], ['farm', 'Farming'], ['vis', 'Vision'], ['lane', 'Laning']];
  const one1 = (v) => v.toFixed(1), int0 = (v) => Math.round(v).toLocaleString('en-US');
  const MEASURES = [ // [area, what, a game's number, fewer is better, how it reads]
    ['fight', 'KDA', (g) => HI[0](g.x, g.m), 0, one1], ['fight', 'Deaths', (g) => g.x[1], 1, String], ['fight', 'Kill participation', (g) => HI[1](g.x, g.m), 0, pct],
    ['dmg', 'Damage a minute', (g) => HI[2](g.x, g.m), 0, int0], ['dmg', 'Share of team damage', (g) => g.m[3] / Math.max(1, g.m[5]), 0, pct],
    ['farm', 'CS a minute', (g) => HI[4](g.x, g.m), 0, one1], ['farm', 'Gold a minute', (g) => HI[3](g.x, g.m), 0, int0], ['vis', 'Vision score a minute', (g) => HI[5](g.x, g.m), 0, (v) => v.toFixed(2)],
    ['lane', 'CS at 10', (g) => (g.l ? g.l[0] : NaN), 0, (v) => sgn(v)], ['lane', 'Gold at 10', (g) => (g.l ? g.l[1] : NaN), 0, (v) => sgn(v)], ['lane', 'XP at 10', (g) => (g.l ? g.l[2] : NaN), 0, (v) => sgn(v)]];
  const benchGame = (g) => ({ x: g.x, m: g.m, l: Array.isArray(g.l) ? [g.l[0], Number.isFinite(g.g) ? g.g : NaN, g.l[1]] : null }); // our server keeps CS and XP at 10 in l, gold in g
  const gameOf = (box, r, i) => { const [x, m] = hiShape(r, r.players[i]); return { x, m, l: box.l10 ? box.l10[i] : null }; };
  const quant = (s, q) => s[Math.round(q * (s.length - 1))];
  function measure(g, games) { // [{ area, what, v, beat (0 to 100), lo, mid, hi (their middle half and middle), a0, a1 (a bar's ends), less, fmt }]
    const out = [];
    for (const [area, what, f, less, fmt] of MEASURES) {
      const v = f(g), s = games.map(f).filter(Number.isFinite).sort((a, b) => a - b);
      if (!Number.isFinite(v) || s.length < 9) continue;
      const beat = Math.round((100 * s.reduce((n, w) => n + (w === v ? 0.5 : (less ? w > v : w < v) ? 1 : 0), 0)) / s.length);
      out.push({ area, what, v, beat, less, fmt, lo: quant(s, 0.25), mid: quant(s, 0.5), hi: quant(s, 0.75), a0: Math.min(v, s[0]), a1: Math.max(v, s[s.length - 1]) });
    }
    return out;
  }
  function ringsOf(ms) {
    const areas = RINGS.map(([k]) => { const l = ms.filter((x) => x.area === k); return l.length ? Math.round(avgOf(l.map((x) => x.beat))) : null; }), has = areas.filter((v) => v != null);
    return has.length ? { areas, all: Math.round(avgOf(has)) } : null;
  }
  // the games a player's game is measured against: in other modes the other players of this game; on the Rift high elo
  // games on their champion in their role (benchOf, once our server answers: undefined till then)
  function benchFor(box, r, i) {
    if (r.mode !== 'CLASSIC') return { gs: r.players.map((q, j) => j !== i && gameOf(box, r, j)).filter(Boolean), what: `the other ${r.players.length - 1} players in this game` };
    return box.bench ? box.bench[i] : undefined;
  }
  // high elo games of a champion in a role, or in its most played role when that has under 20 (our server answers the
  // most played role when none is asked for); { gs: [] } under 20 either way, null without a role
  async function benchOf(p) {
    if (!POS[p.l]) return null;
    const ask = (role) => Promise.race([riotCheck().then(() => topGet(p.champ, role)), sleep(5000).then(() => null)]); // if our server answers within 5 s
    const name = champName(p.champ), t = await ask(p.l), main = t && Object.entries(t.roles).sort((a, b) => b[1][0] - a[1][0])[0];
    for (const x of [t, main && main[0] !== p.l ? await ask('') : null]) {
      const gs = x ? x.all.filter(hiOk).map(benchGame) : [];
      if (gs.length >= 20) return { gs, hi: true, what: `${gs.length} high elo ${name} ${(POS[x.role] || '').toLowerCase()} games`.replace('  ', ' ') };
    }
    return { gs: [], what: `high elo ${name} games` };
  }
  // your game in three cards: your best number, your biggest leak (where you died, or its bar) and a target for next game
  const lower = (s) => s.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
  function barEl(x, at = x.v) { // a number on its bar: a grey band for their middle half, a line for their middle, the dot at you
    const s = mk('span', 'pgbar'), w = x.a1 - x.a0 || 1, pos = (v) => (100 * Math.max(0, Math.min(1, (v - x.a0) / w))).toFixed(1);
    s.innerHTML = '<i class="pband"></i><i class="pmid"></i><i class="pdot"></i>';
    Object.assign(s.children[0].style, { left: `${pos(x.lo)}%`, width: `${(pos(x.hi) - pos(x.lo)).toFixed(1)}%` });
    s.children[1].style.left = `${pos(x.mid)}%`;
    s.children[2].style.left = `${pos(at)}%`;
    s.children[2].dataset.k = kOf(x.beat);
    s.setAttribute('aria-hidden', 'true');
    return s;
  }
  function deathsOf(box, r, i) { // your deaths from the timeline, each with who was in on it
    if (!box.tl) return null;
    const id = r.players[i].pid || i + 1, who = (k) => r.players.find((q, j) => (q.pid || j + 1) === k);
    return tlEvents(box.tl, 'CHAMPION_KILL').filter((e) => e.victimId === id).map((e) => ({ t: e.timestamp / 1000, pos: e.position, by: [e.killerId, ...(e.assistingParticipantIds || [])].map(who).filter(Boolean) }));
  }
  function miniMap(died) { // the Rift with your death crosses, the first 14 minutes bright
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), W = 192;
    cv.width = cv.height = W;
    cv.className = 'pmini';
    g.drawImage(rift, 0, 0, W, W);
    g.strokeStyle = look.bad;
    g.lineWidth = 4;
    for (const e of died.filter((x) => x.pos)) {
      const x = (e.pos.x / MAP) * W, y = (1 - e.pos.y / MAP) * W;
      g.globalAlpha = e.t < 840 ? 1 : 0.45;
      g.beginPath(); g.moveTo(x - 8, y - 8); g.lineTo(x + 8, y + 8); g.moveTo(x + 8, y - 8); g.lineTo(x - 8, y + 8); g.stroke();
    }
    cv.setAttribute('aria-hidden', 'true');
    return cv;
  }
  function cardsEl(box, r, i, ms, b) {
    const p = r.players[i], foe = repFoe(r, p), name = (x) => (x.area === 'lane' && foe ? `${x.what} against ${champName(foe.champ)}` : x.what), noun = b.hi ? `high elo ${champName(p.champ)} games` : b.what.replace(/ in this game$/, '');
    const best = ms.reduce((a, x) => (x.beat > a.beat ? x : a)), leak = ms.reduce((a, x) => (x.beat < a.beat ? x : a)), died = leak.what === 'Deaths' ? deathsOf(box, r, i) : null;
    const card = (k, kind, pic, head, sub) => { const c = mk('div', 'pcard'), t = mk('span'); c.dataset.k = k; t.append(mk('span', 'pk', kind), mk('b', '', head), mk('span', 'sub', sub)); c.append(pic, t); return c; };
    const out = mk('div', 'pcards'), early = died ? died.filter((e) => e.t < 840).length : 0;
    out.append(card('good', 'Your best', barEl(best), `${name(best)}: ${best.fmt(best.v)}`, `Better than ${best.beat}% of ${noun}.`));
    out.append(died ? card('bad', 'Biggest leak', miniMap(died), `${leak.v} death${leak.v === 1 ? '' : 's'}`, `More than ${100 - leak.beat}% of their games.${early ? ` ${early} came before 14:00.` : ''}`)
      : card('bad', 'Biggest leak', barEl(leak), `${name(leak)}: ${leak.fmt(leak.v)}`, `Behind ${100 - leak.beat}% of ${noun}.`));
    // next game: their middle for your leak, and one reason from this game
    let pic = barEl(leak, leak.mid), why = '';
    if (died && died.length) {
      const n = new Map();
      for (const e of died) for (const q of new Set(e.by)) n.set(q, (n.get(q) || 0) + 1);
      const [q, k] = [...n].sort((a, c) => c[1] - a[1])[0] || [];
      if (q) { pic = mk('span', 'pface'); pic.append(img(champImg(q.champ)), mk('span', '', `${k} of ${died.length}`)); why = ` ${champName(q.champ)} was in on ${k} of your ${died.length}.`; }
    } else if (foe && leak.area !== 'lane') { const f = MEASURES.find(([, w]) => w === leak.what)[2], v = f(gameOf(box, r, r.players.indexOf(foe))); if (Number.isFinite(v)) why = ` ${champName(foe.champ)} had ${leak.fmt(v)}.`; }
    const aim = leak.what === 'Deaths' ? `Aim for ${Math.round(leak.mid)} deaths or fewer` : `Aim for ${leak.fmt(leak.mid)} ${lower(name(leak))}`;
    out.append(card('', 'Next game', pic, aim, `That’s their middle.${why}`));
    return out;
  }
  // a ring's numbers as bars, where you rank among the 10 in this game on Riot's extra numbers that fit your champion
  // (best on the left), and for Fighting the Rift with your kills, assists and deaths and your deaths list. area '':
  // only where you rank among the 10 (too few high elo games for rings)
  const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const TENS = { // [what, a player's number, fewer is better, how it reads, left out when yours is 0]
    fight: [['Time dead', (p) => p.x && p.x[4], 1, mmss], ['Skillshots dodged', (p) => p.x && p.x[1], 0, String], ['Allies saved', (p) => p.x && p.x[2], 0, String, 1]],
    dmg: [['Skillshots hit', (p) => p.x && p.x[0], 0, String, 1], ['Damage to towers', (p) => p.tower, 0, int0]],
    farm: [['Turret plates', (p, j, r) => r.plates && r.plates[j], 0, String]],
    vis: [['Wards placed', (p) => p.wards && p.wards[0], 0, String], ['Control wards', (p) => p.wards && p.wards[2], 0, String], ['Wards destroyed', (p) => p.wards && p.wards[1], 0, String]] };
  function tenEl(r, i, [what, f, less, fmt, fits]) {
    const vs = r.players.map((p, j) => f(p, j, r));
    if (!vs.every(Number.isFinite) || (fits && !vs[i])) return null;
    const order = vs.map((v, j) => j).sort((a, b) => (less ? vs[a] - vs[b] : vs[b] - vs[a])), row = mk('div', 'pten'), faces = mk('span', 'pfaces'), n = mk('span');
    faces.append(...order.map((j) => { const e = img(champImg(r.players[j].champ)); e.alt = champName(r.players[j].champ); e.toggleAttribute('data-me', j === i); return e; }));
    n.append(mk('b', '', fmt(vs[i])), mk('span', 'sub', `${nth(order.indexOf(i) + 1)} of ${vs.length}`));
    row.title = what === 'Turret plates' ? 'Your own plates, most on the left' : less ? 'Least on the left' : 'Most on the left';
    row.append(mk('span', '', what), faces, n);
    return row;
  }
  function detailEl(box, r, i, k, ms, b) {
    const p = r.players[i], det = mk('div', 'pdet'), left = mk('div', 'pcol'), right = mk('div', 'pcol'), label = k ? RINGS.find(([x]) => x === k)[1] : '';
    det.setAttribute('aria-label', k ? `${label} against ${b.hi ? 'high elo' : 'the others'}` : 'Among the 10 in this game');
    if (k) {
      left.append(mk('b', 'ph', `${label} against ${b.hi ? 'high elo' : `the other ${r.players.length - 1}`}`), ...ms.filter((x) => x.area === k).map((x) => {
        const row = mk('div', 'prow'), n = mk('span');
        n.append(mk('b', '', x.fmt(x.v)), mk('span', 'sub', `middle ${x.fmt(x.mid)}`));
        n.firstChild.dataset.k = kOf(x.beat);
        row.title = `${x.what}: ${x.fmt(x.v)}. Better than ${x.beat}% of their games; their middle ${x.fmt(x.mid)}`;
        row.append(mk('span', '', x.what), barEl(x), n);
        return row;
      }));
      const key = mk('span', 'pkey');
      key.innerHTML = '<span><i class="pband"></i>Their middle half of games</span><span><i class="pmid"></i>Their middle</span><span><i class="pdot"></i>You</span>';
      left.append(key);
      const dm = Array.isArray(p.dmgs) ? p.dmgs[0] + p.dmgs[1] + p.dmgs[2] : 0, foe = repFoe(r, p);
      if (k === 'dmg' && dm) {
        const s = mk('div', 'pmore'), bar = mk('span', 'dmgbar');
        bar.append(...p.dmgs.map((v, n) => { const e = mk('i'); e.dataset.k = n; e.style.width = `${(100 * v) / dm}%`; return e; }));
        s.append(mk('span', '', 'Your damage by kind'), bar, mk('span', 'sub', ['physical', 'magic', 'true'].map((w, n) => `${pct(p.dmgs[n] / dm)} ${w}`).join(' · ')));
        left.append(s);
      }
      if (k === 'vis' && foe) left.append(Object.assign(vsBar(`Vision score against ${champName(foe.champ)}`, p.vision, foe.vision), { className: 'vs pmore' }));
    }
    const tens = (k ? TENS[k] || [] : Object.values(TENS).flat()).map((x) => tenEl(r, i, x)).filter(Boolean);
    if (tens.length) right.append(mk('b', 'ph', 'Among the 10 in this game'), ...tens);
    const died = k === 'fight' && deathsOf(box, r, i);
    if (died && r.mode === 'CLASSIC') right.append(fightEl(box, r, i, died));
    det.append(...(k ? [left] : []), ...(right.childElementCount ? [right] : []));
    return det.childElementCount ? det : null;
  }
  // where you got kills (dots), assists (rings) and died (crosses) on the Rift, and your deaths: when (red before 14:00),
  // who was in on it and where
  function fightEl(box, r, i, died) {
    const id = r.players[i].pid || i + 1, team = r.players[i].team, you = tlEvents(box.tl, 'CHAMPION_KILL').filter((e) => e.position && (e.killerId === id || e.victimId === id || (e.assistingParticipantIds || []).includes(id)));
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), W = 480;
    cv.width = cv.height = W;
    cv.className = 'fightmap';
    g.drawImage(rift, 0, 0, W, W);
    g.lineWidth = 4;
    for (const e of you) {
      const x = (e.position.x / MAP) * W, y = (1 - e.position.y / MAP) * W;
      g.strokeStyle = g.fillStyle = e.victimId === id ? look.bad : look.good;
      g.beginPath();
      if (e.victimId === id) { g.moveTo(x - 8, y - 8); g.lineTo(x + 8, y + 8); g.moveTo(x + 8, y - 8); g.lineTo(x - 8, y + 8); g.stroke(); } else { g.arc(x, y, 7, 0, 7); if (e.killerId === id) g.fill(); else g.stroke(); }
    }
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', `Where on Summoner’s Rift you got kills (${you.filter((e) => e.killerId === id).length}), assists (${you.filter((e) => e.killerId !== id && e.victimId !== id).length}) and died (${died.length})`);
    const box2 = mk('div', 'pfight'), ol = mk('ol', 'pdeaths');
    ol.append(...died.map((e) => {
      const li = mk('li'), t = mk('time', '', mmss(e.t)), by = mk('span', 'pby');
      t.dataset.k = e.t < 840 ? 'bad' : '';
      by.append(...e.by.map((q) => Object.assign(img(champImg(q.champ)), { alt: champName(q.champ) })));
      li.append(t, by, mk('span', 'sub', e.by.length ? `${champName(e.by[0].champ)}${e.by.length > 1 ? ` with ${e.by.slice(1).map((q) => champName(q.champ)).join(', ')}` : ''}${e.pos ? `, in ${placeOf(e.pos, team)}` : ''}` : `a tower or minions${e.pos ? `, in ${placeOf(e.pos, team)}` : ''}`));
      return li;
    }));
    box2.append(cv, ...(died.length ? [ol] : [mk('span', 'sub', 'You didn’t die.')]));
    return box2;
  }
  // over the gold graph (What's new 219): objectives in the taking team's colour on top, fights of 3 kills or more
  // (each within 20 s of the last) under them coloured by who won, hover for what and where; your deaths on the line
  const WHEN = { dragon: 'M8 2c1 3 4 4 4 8a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-7z', baron: 'M2 8c3-4 9-4 12 0-3 4-9 4-12 0zM8 6.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3z',
    tower: 'M5 14h6l-1-7h1V3H9.5v1.5h-.75V3h-1.5v1.5H6.5V3H5v4h1z', fight: 'M3 3l7 7M13 3 6 10M3 13l2-2M13 13l-2-2' };
  const TOOK = { DRAGON: 'a dragon', ELDER: 'the Elder Dragon', RIFT_HERALD: 'the Rift Herald', BARON_NASHOR: 'Baron', ATAKHAN: 'Atakhan' };
  function whenEl(r, tl, fig) {
    const me = r.players[r.me], ours = me ? me.team : 100, team = (id) => (r.players.find((p, i) => (p.pid || i + 1) === id) || {}).team, evs = [];
    const by = (t) => (t === ours ? ['us', me ? 'Your team' : 'Blue side'] : ['them', me ? 'Their team' : 'Red side']);
    for (const e of tlEvents(tl, 'ELITE_MONSTER_KILL')) {
      const k = /ELDER/.test(`${e.monsterType} ${e.monsterSubType}`) ? 'ELDER' : e.monsterType, [sd, who] = by(e.killerTeamId || team(e.killerId));
      if (TOOK[k]) evs.push([e.timestamp, /DRAGON|ELDER/.test(k) ? 'dragon' : 'baron', sd, `${who} took ${TOOK[k]}`, 0]);
    }
    for (const e of tlEvents(tl, 'BUILDING_KILL')) if (e.buildingType === 'TOWER_BUILDING' && e.teamId) { const [sd, who] = by(e.teamId === 100 ? 200 : 100); evs.push([e.timestamp, 'tower', sd, `${who} took a tower`, 0]); } // teamId: whose tower fell
    const ks = tlEvents(tl, 'CHAMPION_KILL').slice().sort((a, b) => a.timestamp - b.timestamp);
    for (let a = 0; a < ks.length;) {
      let z = a + 1;
      while (z < ks.length && ks[z].timestamp - ks[z - 1].timestamp <= 20000) z++;
      const f = ks.slice(a, z), won = f.filter((e) => team(e.victimId) !== ours).length;
      a = z;
      if (f.length >= 3) evs.push([f[0].timestamp, 'fight', won > f.length - won ? 'us' : won < f.length - won ? 'them' : '', `a fight, ${won} for ${f.length - won}${f[0].position ? ` in ${placeOf(f[0].position, ours)}` : ''}`, 1]);
    }
    const strip = mk('div', 'when');
    strip.setAttribute('aria-label', 'What happened when');
    strip.append(...evs.sort((a, b) => a[0] - b[0]).map(([t, k, sd, what, row]) => {
      const s = mk('span');
      s.innerHTML = svgPath(WHEN[k], 14).replace('0 0 24 24', '0 0 16 16');
      Object.assign(s.dataset, { side: sd, row });
      s.style.left = `${fig.at(t / 1000)[0]}%`;
      s.title = `${mmss(t / 1000)}: ${what}`;
      return s;
    }));
    fig.querySelector('.when')?.remove();
    if (evs.length) fig.insertBefore(strip, fig.querySelector('.leadbox'));
    const lb = fig.querySelector('.leadbox'), id = me && (me.pid || r.me + 1);
    for (const x of lb.querySelectorAll('.ldeath')) x.remove();
    if (me) for (const e of tlEvents(tl, 'CHAMPION_KILL').filter((x) => x.victimId === id)) {
      const [x, y] = fig.at(e.timestamp / 1000), k = r.players.find((p, i) => (p.pid || i + 1) === e.killerId), s = mk('span', 'ldeath', '×');
      Object.assign(s.style, { left: `${x}%`, top: `${y}%` });
      s.title = `${mmss(e.timestamp / 1000)}: you died${k ? ` to ${champName(k.champ)}` : ''}`;
      lb.append(s);
    }
  }
  // each lane's winner: more gold at 14:00 than the lane opponent, an arrow towards them (hover says by how much)
  function laneWinners(r, tl, box) {
    const f = (tl.frames || []).find((x) => Math.abs(x.timestamp - 840000) <= 40000), gold = (p) => (((f.participantFrames || {})[p.pid || r.players.indexOf(p) + 1] || {}).totalGold | 0);
    if (!f) return;
    for (const row of box.querySelectorAll('.lrow[data-lane]')) {
      const [a, b] = [...row.querySelectorAll('button.pside')].map((s) => r.players[+s.dataset.i]), mid = row.querySelector('.lmid');
      mid.querySelector('.larrow')?.remove();
      if (!a || !b || a.team === b.team || gold(a) === gold(b)) continue;
      const d = gold(a) - gold(b), w = d > 0 ? a : b, s = mk('span', 'larrow');
      s.innerHTML = svgPath(d > 0 ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6', 18);
      s.dataset.side = row.querySelector(`.pside[data-i="${r.players.indexOf(w)}"]`).dataset.side;
      mid.title = `${row.getAttribute('aria-label')}: ${champName(w.champ)} won the lane, ${k1(Math.abs(d))} more gold at 14:00`;
      mid.append(s);
    }
  }
  // each player's CS, gold and XP at 10 against their lane opponent, from the timeline, for the Laning ring
  function lanesAt10(r, tl) {
    const ps = r.players.map((p, i) => ({ id: p.pid || i + 1, t: p.team, l: p.l || '', c: p.champ }));
    fillLanes(ps, tl);
    return ps.map((m) => { const o = m.l && ps.find((q) => q.t !== m.t && q.l === m.l), x = o ? laneAt(tl, m.id, o.id).find(([t]) => t === 10) : null; return x ? [0, 1, 2].map((k) => x[1][k] - x[2][k]) : null; });
  }
  // each player's own turret plates from the timeline (Riot's turretPlatesTaken counts their team's), null without any
  function platesOf(tl, ids) {
    const ev = tlEvents(tl, 'TURRET_PLATE_DESTROYED');
    return ev.length ? ids.map((id) => ev.filter((e) => e.killerId === id).length) : null;
  }
  async function riotMore(box, r, tries = 0) {
    if (!box || (!tries && box.dataset.riot)) return;
    box.dataset.riot = '1';
    if (!tries && r.mode === 'CLASSIC') Promise.all(r.players.map(benchOf)).then((bs) => { box.bench = bs; drawerFill(box, r); }); // each player's rings (What's new 219)
    if (await extrasFor(r)) return void drawerFill(box, r);
    if (tries < 5 && Date.now() - r.at - r.len * 1000 < 3600e3) setTimeout(() => { if (box.isConnected) riotMore(box, r, tries + 1); }, 60000); // a game that just ended: Riot may not have it yet
  }
  // a team's epic monsters of a kind from the timeline: [yours, theirs], or null when neither took one
  function teamMonsters(r, tl, kind) {
    const me = r.players[r.me], ours = me ? me.team : 100, team = (id) => (r.players.find((p, i) => (p.pid || i + 1) === id) || {}).team;
    const n = { [ours]: 0, them: 0 };
    for (const e of tlEvents(tl, 'ELITE_MONSTER_KILL')) if (e.monsterType === kind) { if ((e.killerTeamId || team(e.killerId)) === ours) n[ours]++; else n.them++; }
    return n[ours] || n.them ? [n[ours], n.them] : null;
  }
  // your team's gold lead minute by minute from the timeline, for reports kept without one
  function tlTeamGold(r, tl) {
    const me = r.players[r.me], ours = me ? me.team : 100, fr = (tl && tl.frames) || [];
    if (fr.length < 2) return null;
    return fr.map((f) => [Math.round(f.timestamp / 1000), r.players.reduce((s, p, i) => s + (p.team === ours ? 1 : -1) * (((f.participantFrames || {})[p.pid || i + 1] || {}).totalGold | 0), 0)]);
  }
  const k1 = (v) => (Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + 'k' : String(v));
  // Laning: you against your lane opponent at 10 and 15 minutes as bars (blue you, red them), your gold and CS leads
  // over the game against them; their jungler follows (junglerEl). how: How you played, for the matchup in high elo.
  function laningEl(r, tl, how) {
    if (!r.players[r.me] || r.mode !== 'CLASSIC') return null;
    const ps = r.players.map((p, i) => ({ id: p.pid || i + 1, t: p.team, l: p.l || '', c: p.champ }));
    fillLanes(ps, tl);
    const m = ps[r.me], o = m.l && ps.find((p) => p.t !== m.t && p.l === m.l), rows = o ? laneAt(tl, m.id, o.id) : [];
    if (!rows.length) return null;
    const box = mk('div', 'laning'), head = mk('div', 'lhead'), foe = r.players[ps.indexOf(o)], name = champName(o.c);
    head.append(img(champImg(m.c), 'pic0 us'), mk('b', '', 'You'), mk('span', 'sub', 'against'), img(champImg(o.c), 'pic0 them'), mk('b', '', name), mk('span', 'sub', `${pname(foe)}, ${(POS[o.l] || '').toLowerCase()}${o.l === 'JUNGLE' || o.l === 'UTILITY' ? '' : ' lane'}`));
    box.append(head);
    if (how && how.matchup) box.append(mk('p', '', how.matchup));
    const at = mk('div', 'lats');
    for (const [min, a, b] of rows) {
      const sec = mk('section', 'lat');
      sec.setAttribute('aria-label', `At ${min} minutes`);
      sec.append(mk('h3', 'ph', `At ${min} minutes`), ...['CS', 'Gold', 'XP'].map((what, i) => {
        const f = i ? k1 : String, d = a[i] - b[i], row = mk('div', 'latrow');
        row.innerHTML = '<span class="sub"></span><b class="us"></b><span class="vsbar"><i></i><i></i></span><b class="them"></b><b class="gap"></b>';
        row.children[0].textContent = what;
        row.children[1].textContent = f(a[i]);
        row.querySelector('.vsbar i').style.width = `${a[i] + b[i] ? (100 * a[i]) / (a[i] + b[i]) : 50}%`;
        row.children[3].textContent = f(b[i]);
        row.children[4].textContent = `${d >= 0 ? '+' : '−'}${f(Math.abs(d))}`;
        row.children[4].dataset.k = d > 0 ? 'good' : d < 0 ? 'bad' : '';
        row.title = `${what} at ${min} minutes: ${f(a[i])} vs ${f(b[i])}`;
        return row;
      }));
      at.append(sec);
    }
    box.append(at);
    const fr = (tl && tl.frames) || [], pf = (f, p) => (f.participantFrames || {})[p.id] || {}, csOf = (q) => (q.minionsKilled | 0) + (q.jungleMinionsKilled | 0), lead = (f) => fr.map((x) => [Math.round(x.timestamp / 1000), f(x)]);
    if (fr.length > 1) {
      const charts = mk('div', 'trends');
      charts.append(leadGraph(lead((x) => (pf(x, m).totalGold | 0) - (pf(x, o).totalGold | 0)), `Your gold against ${name}`, (v) => k1(Math.round(v)), 100),
        leadGraph(lead((x) => csOf(pf(x, m)) - csOf(pf(x, o))), `Your CS against ${name}`, (v) => `${Math.round(v)} CS`, 3));
      box.append(charts);
    }
    return box;
  }
  // Your lane, 0:00 to 14:00 (What's new 241): the lane box's report kept at 14:00 (lpc-lanes: { g, at, pos, us, them
  // (champions), race ('won', 'lost', 'even', ''), raceT, cs and gold [you, your lane opponent], backs [[s, gold]],
  // deaths [[s, gank]] }), with your deaths before 14:00 from Riot's timeline: when, who (a gank: anyone not in your
  // lane), where. The deaths are kept back into it for the week's card.
  function laneRepEl(r, tl) {
    const all = load('lpc-lanes', []), x = Array.isArray(all) && all.find((y) => y && y.g === String(r.id)), me = r.players[r.me];
    if (!x || !me) return null;
    const pid = me.pid || r.me + 1, champAt = (id) => (r.players.find((p, i) => (p.pid || i + 1) === id) || {}).champ, inLane = new Set(x.them.map((c) => (champOf(c) || {}).id));
    const died = tlEvents(tl, 'CHAMPION_KILL').filter((e) => e.victimId === pid && e.timestamp < 840000).map((e) => {
      const by = [e.killerId, ...(e.assistingParticipantIds || [])].map(champAt).filter((c) => champOf(c));
      return { t: Math.round(e.timestamp / 1000), by, gank: by.some((c) => !inLane.has(champOf(c).id)), pos: e.position };
    });
    if (!x.deaths) { x.deaths = died.map((d) => [d.t, d.gank]); store.set('lpc-lanes', JSON.stringify(all)); }
    const box = mk('section', 'laning lanerep'), faces = mk('div', 'lrhead');
    box.setAttribute('aria-label', 'Your lane, 0:00 to 14:00');
    faces.append(...x.us.map((c) => img(champImg(c), 'us')), mk('span', 'sub', 'against'), ...x.them.map((c) => img(champImg(c), 'them')));
    box.append(mk('h3', 'ph', 'Your lane, 0:00 to 14:00'), faces);
    const vs = (what, a, b, f) => {
      const row = mk('div', 'latrow');
      row.innerHTML = '<span class="sub"></span><b class="us"></b><span class="vsbar"><i></i><i></i></span><b class="them"></b>';
      row.children[0].textContent = what; row.children[1].textContent = f(a); row.children[3].textContent = f(b);
      row.querySelector('.vsbar i').style.width = `${a + b ? (100 * a) / (a + b) : 50}%`;
      return row;
    };
    box.append(vs('CS at 14:00', x.cs[0] | 0, x.cs[1] | 0, String), vs('Gold in items', x.gold[0] | 0, x.gold[1] | 0, k1));
    const list = mk('dl', 'lrlist'), line = (dt, ...dd) => { const d = mk('dd'); d.append(...dd); list.append(mk('dt', '', dt), d); };
    if (x.race) line('Level 2 race', mk('span', 'opill' + (x.race === 'won' ? ' good' : x.race === 'lost' ? ' bad' : ''), x.race === 'won' ? 'Won' : x.race === 'lost' ? 'Lost' : 'Even'), mk('span', 'mono', mmss(x.raceT)));
    for (const d of died) line('Death', mk('span', 'mono', mmss(d.t)), ...d.by.map((c) => img(champImg(c), 'pic0 sm')), `${d.gank ? 'a gank' : d.by.length > 1 ? `${d.by.length} on you` : 'one on one'}${d.pos ? ` in ${placeOf(d.pos, me.team)}` : ''}`);
    for (const [t, g] of x.backs) line('Back', mk('span', 'mono', mmss(t)), `with ${Math.round(g).toLocaleString('en-US')} gold`);
    if (!died.length) line('Deaths', 'None before 14:00');
    box.append(list);
    return box;
  }
  // Your lane this week (What's new 241), on Stats > You: the last 7 days' lane reports
  function renderLaneWeek() {
    const all = load('lpc-lanes', []), xs = (Array.isArray(all) ? all : []).filter((x) => x && Date.now() - x.at < 7 * 864e5), out = [];
    $('laneWeek').closest('section').hidden = !xs.length;
    if (!xs.length) return;
    const races = xs.filter((x) => x.race === 'won' || x.race === 'lost').map((x) => x.race === 'won'), won = races.filter(Boolean).length;
    if (races.length) {
      const row = mk('div', 'lwrow'), b = mk('div', 'blk');
      b.append(...wlBlocks(races));
      row.append(b, mk('b', '', `Won ${won} of ${races.length}`));
      out.push(mk('span', 'hint', `Level 2 races, last ${races.length === 1 ? 'game' : `${races.length} games`}`), row);
    }
    const avg = (i) => Math.round(avgOf(xs.map((x) => x.cs[i] | 0))), a = avg(0), o = avg(1);
    const bars = mk('div', 'lwbars');
    bars.innerHTML = '<i class="us"></i><b></b><i class="them"></i><b></b>';
    bars.children[0].style.width = `${(100 * a) / Math.max(1, a, o)}%`; bars.children[1].textContent = String(a);
    bars.children[2].style.width = `${(100 * o) / Math.max(1, a, o)}%`; bars.children[3].textContent = String(o);
    out.push(mk('span', 'hint', 'CS at 14:00, you against them on average'), bars);
    const ds = xs.filter((x) => Array.isArray(x.deaths)).flatMap((x) => x.deaths), ganks = ds.filter(([, g]) => g).length;
    if (xs.some((x) => Array.isArray(x.deaths))) {
      const dots = mk('div', 'lwrow'), d = mk('div', 'lwdots');
      d.append(...ds.map(([, g]) => mk('i', g ? 'gank' : '')));
      dots.append(d, mk('span', '', ds.length ? `${ds.length}, and ${ganks} of them ${ganks === 1 ? 'was a gank' : 'were ganks'}` : 'None'));
      out.push(mk('span', 'hint', 'Deaths in lane'), dots);
    }
    const late = ds.filter(([t]) => t >= 480).length;
    out.push(mk('p', 'lwsay', ds.length >= 2 && ganks * 2 > ds.length ? `Most of your lane deaths are ganks${late * 2 > ds.length ? ', and most come after 8:00' : ''}: watch your minimap for their jungler.`
      : races.length >= 3 && won * 5 >= races.length * 3 ? 'You win the level 2 race in most games: look for a trade when you hit 2.'
      : races.length >= 3 && won * 5 <= races.length * 2 ? 'You lose the level 2 race in most games: step back when they hit 2 first.'
      : a < o - 5 ? `You’re ${o - a} CS behind them at 14:00 on average: last hits before trades.` : 'Your lane is about even this week.'));
    $('laneWeek').replaceChildren(...out);
  }
  // Their jungler in the first 14 minutes, to learn what to watch for on the minimap: where they were each minute
  // (Riot's timeline has everyone's spot once a minute), the deaths of yours they were in on, and where they were
  // before each. After the game only, like all of How you played.
  function junglerEl(r, tl) {
    if (!r.players[r.me] || r.mode !== 'CLASSIC') return null;
    const ps = r.players.map((p, i) => ({ id: p.pid || i + 1, t: p.team, l: p.l || '', c: p.champ }));
    fillLanes(ps, tl);
    const me = ps[r.me], jg = ps.find((p) => p.t !== me.t && p.l === 'JUNGLE'), at = (f) => ((f.participantFrames || {})[jg.id] || {}).position;
    const path = jg ? tl.frames.filter((f) => f.timestamp >= 60000 && f.timestamp <= 840000 && at(f)) : [];
    if (path.length < 2) return null;
    const name = champName(jg.c), side = (pos) => (pos.y > pos.x ? 'the top side' : 'the bottom side'); // Riot's y grows up from the blue base, bottom left
    const died = tlEvents(tl, 'CHAMPION_KILL').filter((e) => e.victimId === me.id && e.timestamp < 840000 && e.position);
    const ganks = died.filter((e) => e.killerId === jg.id || (e.assistingParticipantIds || []).includes(jg.id)), start = at(path[0]);
    const says = [`At ${mmss(path[0].timestamp / 1000)}, ${name} was in ${placeOf(start, me.t)} on ${side(start)}.`];
    if (died.length) says.push(!ganks.length ? `${name} wasn’t in on ${died.length > 1 ? `any of your ${died.length} deaths` : 'your death'} before 14 minutes.`
      : `${name} was in on ${ganks.length === died.length ? (died.length > 1 ? `all ${died.length} of your deaths` : 'your death') : `${ganks.length} of your ${died.length} deaths`} before 14 minutes.`);
    for (const e of ganks) {
      const f = tl.frames.filter((x) => x.timestamp <= e.timestamp - 30000 && at(x)).pop(); // their last spot at least 30 s before
      says.push(`${mmss(e.timestamp / 1000)}: ${name} ${e.killerId === jg.id ? 'killed' : 'helped kill'} you in ${placeOf(e.position, me.t)}.${f ? ` At ${mmss(f.timestamp / 1000)} they were in ${placeOf(at(f), me.t)} on ${side(at(f))}.` : ''}`);
    }
    if (ganks.length) says.push(`Next game, glance at your minimap every few seconds, and play safe when their jungler shows up near your lane until you see them again.${opts.mapNudge || opts.jgCall ? '' : ' Settings, Callouts can remind you, or call out their jungler when they show up.'}`);
    // What's new 235: Premade's calls this game against Riot's copy, the ones within 20 s of one of its minute spots
    // ponytail: near = 900 units (the spot names' reach) plus 100 a second between the call and Riot's spot; a jungler
    // walks ~350 a second, so a call far from its minute can still miss; Riot keeps no finer path
    const calls = jgLog.g && jgLog.g === String(r.id) ? jgLog.list.filter((c) => champOf(c.id) === champOf(jg.c)).map((c) => {
      const f = tl.frames.find((x) => at(x) && Math.abs(x.timestamp / 1000 - c.t) <= 20), p = f && at(f);
      return p ? { ...c, f: f.timestamp / 1000, p, ok: Math.hypot(p.x - c.x, p.y - c.y) <= 900 + 100 * Math.abs(f.timestamp / 1000 - c.t) } : null;
    }).filter(Boolean) : [];
    const miss = calls.filter((c) => !c.ok);
    if (calls.length) {
      const was = load('lpc-jgmiss', []).filter((x) => x.g !== jgLog.g);
      store.set('lpc-jgmiss', JSON.stringify([...was, { g: jgLog.g, m: miss.map((c) => c.name) }].slice(-10)));
    }
    // their spot each minute (gold, numbered) and where you died (crosses)
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), W = 480, xy = (pos) => [(pos.x / MAP) * W, (1 - pos.y / MAP) * W];
    cv.width = cv.height = W;
    cv.className = 'fightmap';
    g.drawImage(rift, 0, 0, W, W);
    g.strokeStyle = '#f2b630'; // gold, as on the tracker: the Rift behind it is dark in every theme, and red crosses stand out
    g.lineWidth = 3;
    g.beginPath();
    path.forEach((f, i) => g[i ? 'lineTo' : 'moveTo'](...xy(at(f))));
    g.stroke();
    g.font = 'bold 12px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const f of path) {
      const [x, y] = xy(at(f));
      g.fillStyle = '#f2b630';
      g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
      g.fillStyle = '#000';
      g.fillText(String(Math.round(f.timestamp / 60000)), x, y + 1);
    }
    g.strokeStyle = look.bad;
    g.lineWidth = 4;
    for (const e of died) { const [x, y] = xy(e.position); g.beginPath(); g.moveTo(x - 8, y - 8); g.lineTo(x + 8, y + 8); g.moveTo(x + 8, y - 8); g.lineTo(x - 8, y + 8); g.stroke(); }
    g.strokeStyle = g.fillStyle = '#f59e5b'; // the calls that didn't match: an orange ring where the call said, with its time
    g.lineWidth = 3;
    g.font = 'bold 11px system-ui, sans-serif';
    for (const c of miss) { const [x, y] = xy(c); g.beginPath(); g.arc(x, y, 13, 0, 7); g.stroke(); g.fillText(mmss(c.t), x, y + 23); }
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', `Where ${name} was each minute for the first 14 minutes, and where you died${miss.length ? `, and the ${miss.length} calls that didn’t match` : ''}`);
    const box = document.createElement('div'), fig = document.createElement('figure'), side2 = document.createElement('div'), ul = document.createElement('ul');
    box.className = 'analysis';
    fig.className = 'goldfig';
    fig.append(cv, Object.assign(document.createElement('figcaption'), { className: 'hint', textContent: `Where ${name} was at each minute (numbers)${miss.length ? `, where you died (crosses) and the ${miss.length > 1 ? `${miss.length} calls` : 'call'} that didn’t match (orange rings)` : ' and where you died (crosses)'}, in the first 14 minutes.` }));
    ul.className = 'takeaways';
    ul.append(...says.map((x) => Object.assign(document.createElement('li'), { textContent: x })));
    side2.append(Object.assign(document.createElement('h3'), { className: 'ph', textContent: `Their jungler, ${name}` }), ul);
    if (calls.length) {
      const chk = mk('div', 'jgchk'), bl = mk('span', 'blk sm');
      bl.setAttribute('aria-hidden', 'true');
      bl.append(...calls.map((c) => mk('i', c.ok ? 'ok' : 'miss')));
      chk.append(mk('b', '', `${calls.length - miss.length} of ${calls.length} jungler calls matched Riot’s copy of the game`), bl,
        ...miss.map((c) => mk('p', '', `${mmss(c.t)} “${name} ${spotSay(c)}”: at ${mmss(c.f)} Riot had ${name} ${spotSay(riftSpot(c.p.x, c.p.y, me.t))}.`)),
        mk('p', 'hint', `${miss.length ? 'Premade tunes its jungler calls from these by itself. ' : ''}Calls more than 20 s from one of Riot’s once-a-minute spots aren’t counted.`));
      side2.append(chk);
    }
    const duo = document.createElement('div');
    duo.className = 'duo';
    duo.append(fig, side2);
    box.append(duo);
    return box;
  }
  // Builds: yours and your lane opponent's by shop trip (buys within a minute of the trip's first), finished items
  // ringed gold, final items at the right; Everyone shows all 10. all: everyone's buys (buysFor), or null without
  // buy times; how: How you played, for high elo's first item.
  function tripsOf(buys) {
    const out = [];
    for (const [t, it] of buys || []) {
      if (ddItems && ddItems[it] && ddItems[it].use) continue; // no trinkets or consumables
      const last = out[out.length - 1];
      if (last && t - last[0] <= 60) last[1].push(it); else out.push([t, [it]]);
    }
    return out;
  }
  function tripEl([t, items]) {
    const s = mk('span', 'trip');
    s.append(mk('time', '', mmss(t)), mk('span', 'ti'));
    s.lastChild.append(...items.map((it) => {
      const i = img(itemPic(it));
      i.alt = itemName(it);
      i.title = `${i.alt} at ${mmss(t)}`;
      i.classList.toggle('done', !!(ddItems && ddItems[it] && ddItems[it].done));
      return i;
    }));
    return s;
  }
  function buildsEl(r, all, how) {
    const me = r.players[r.me], foe = repFoe(r, me), box = mk('div', 'builds'), ours = me ? me.team : 100;
    const final = (p) => { const f = mk('span', 'bfinal'); f.append(mk('span', 'sub', 'Final'), ...(p.it || []).map((it) => Object.assign(img(itemPic(it)), { alt: itemName(it), title: itemName(it) }))); return f; };
    const row = (p, big) => {
      const i = r.players.indexOf(p), el = mk('section', big ? 'buyrow' : 'buyrow small'), who = mk('span', 'bwho');
      el.toggleAttribute('data-me', i === r.me);
      el.dataset.side = p.team === ours ? 'us' : 'them';
      who.append(mk('b', '', big ? `${i === r.me ? 'You' : pname(p)}, ${champName(p.champ)}` : pname(p)), mk('span', 'sub', big ? (i === r.me ? 'Your build' : 'Your lane opponent') : `${champName(p.champ)}, ${p.team === ours ? 'your team' : 'their team'}`));
      el.setAttribute('aria-label', who.firstChild.textContent);
      el.append(img(champImg(p.champ), 'pic0'), who, final(p), Object.assign(mk('div', 'trips'), { hidden: !all }));
      if (all) el.lastChild.append(...tripsOf(all[i]).map(tripEl));
      return el;
    };
    const head = mk('div', 'bhead'), duo = mk('div', 'bduo'), every = mk('div', 'ball');
    if (me) {
      const sw = mk('div', 'bswitch');
      sw.setAttribute('role', 'group');
      sw.setAttribute('aria-label', 'Whose builds');
      for (const [label, el] of [[foe ? `You and ${champName(foe.champ)}` : 'You', duo], ['Everyone', every]]) {
        const b = mk('button', 'tab', label);
        b.type = 'button';
        b.addEventListener('click', () => { for (const x of sw.children) x.setAttribute('aria-pressed', String(x === b)); duo.hidden = el !== duo; every.hidden = el !== every; });
        b.setAttribute('aria-pressed', String(el === duo));
        sw.append(b);
      }
      head.append(sw);
      duo.append(...[me, foe].filter(Boolean).map((p) => row(p, true)));
      const first = (p) => all && firstDone(all[r.players.indexOf(p)]), line = mk('div', 'bfirst'), part = (cls, who, f) => { const s = mk('span'); s.append(mk('b', cls, `${who} ${mmss(f[0])}`), ' ', mk('span', 'sub', itemName(f[1]))); return s; };
      const mf = first(me), ff = foe && first(foe), hi = how && how.hi1;
      if (mf || ff) {
        line.append(mk('b', '', 'First item done'), ...(mf ? [part('us', 'You', mf)] : []), ...(ff ? [part('them', champName(foe.champ), ff)] : []), ...(hi != null ? [mk('b', 'hi', `High elo ${champName(me.champ)} ${mmss(hi)}`)] : []));
        duo.append(line);
      }
      every.hidden = true;
    }
    head.append(mk('span', 'sub', all ? 'Each group is one trip to the shop, with the minute you bought it.' : 'Buy times show once Riot has this game’s timeline.'));
    every.append(...r.players.slice().sort((a, b) => (b.team === ours) - (a.team === ours)).map((p) => row(p, false)));
    box.append(head, ...(me ? [duo] : []), every);
    return box;
  }

  // ---- after a game: how you played, on the Game page once it's over and in each of your reports. Your numbers against
  // your usual on that champion (your last 100 games, or your games in that role when you've played it under 3 times),
  // high elo players on it in that role (our server's games) and your lane opponent, and what stood out; your gold and
  // CS against them minute by minute; where you got kills and died; and the objectives each team took. From Riot's
  // match history and the game's timeline, so only after a game: Riot bars advice during one.
  const tlEvents = (tl, type) => ((tl && tl.frames) || []).flatMap((f) => (f.events || []).filter((e) => e.type === type));
  const firstDone = (buys) => (buys || []).find(([, id]) => ddItems && ddItems[id] && ddItems[id].done) || null; // [seconds, item] of the first finished item
  const avgOf = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
  const midOf = (l) => (l.length ? l.slice().sort((a, b) => a - b)[l.length >> 1] : null);
  // where on the Rift a spot is for a player of team (100 is blue): a base, a lane, the river or a jungle. Riot's
  // positions are game units from the blue base, bottom left.
  // ponytail: straight-line zones and terrain.js's river, not Riot's own map regions
  function placeOf(pos, team) {
    const x = pos.x / MAP, y = pos.y / MAP, ours = (x + y < 1) === (team === 100);
    if (Math.max(x, y) < 0.22 || Math.min(x, y) > 0.78) return ours ? 'your base' : 'their base';
    if (Terrain.at(x, 1 - y) === 2) return 'the river';
    if (x < 0.13 || y > 0.87) return 'the top lane';
    if (y < 0.13 || x > 0.87) return 'the bottom lane';
    if ((x < 0.21 && y > 0.765) || (x > 0.79 && y < 0.235)) return 'the river'; // where it meets top or bot lane
    if (Math.abs(x - y) < 0.07) return 'the middle lane';
    return ours ? 'your jungle' : 'their jungle';
  }
  async function highOf(c, role) { // high elo games of a champion in a role, if our server answers within 5 s
    const t = await Promise.race([riotCheck().then(() => topGet(c, role)), sleep(5000).then(() => null)]);
    return topOk(t) && t.role === role ? t : null;
  }
  // high elo's matchup against your lane opponent (for Laning) and their first finished item's time (for Builds)
  async function hiBits(r) {
    const m = r.players[r.me], foe = repFoe(r, m), top = m && r.mode === 'CLASSIC' && POS[m.l] ? await highOf(m.champ, m.l) : null;
    if (!top) return null;
    const vf = foe ? top.vs.find((v) => v.c === foe.champ && v.n >= 10) : null;
    return { hi1: midOf(top.buys.map(firstDone).filter(Boolean).map(([t]) => t)),
      matchup: vf && Math.abs(vf.w / vf.n - 0.5) > 0.04 ? `High elo ${champName(m.champ)} players won ${pct(vf.w / vf.n)} of ${vf.n} games against ${champName(foe.champ)}: a ${vf.w < vf.n / 2 ? 'hard' : 'good'} matchup.` : null };
  }
  // the Game page once a game is over: your last game's report with how you played, until the next game loads
  function renderPost(live) {
    const box = $('postBox'), r = live || postWait ? null : Object.values(reports).sort((a, b) => b.at - a.at)[0], p = r && r.players[r.me];
    box.hidden = !!live || (!postWait && !p);
    const key = box.hidden ? '' : p ? `${r.id} ${ddVersion}` : `wait ${postWait}`;
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    $('postHead').hidden = !!p; // the report's own head says it (What's new 187): one head, not two
    if (!p) {
      $('postHead').textContent = 'Game over. How you played shows up here once Riot has the game, usually within a few minutes.';
      $('postBody').replaceChildren();
      return;
    }
    const rep = reportEl(r);
    $('postBody').replaceChildren(rep);
    reportOpen(rep, r);
  }

  // ---- Whole history (What's new 261): every game Riot keeps (about 2 years) for each of your accounts (lpc-accounts),
  // kept on this PC in IndexedDB (premade-games: one record per account, by Riot ID in lower case), from Riot's match-v5
  // through our server. League's client gives only your last 20 (its later pages come from its cache, nothing new).
  // One call every 6 s at most, marked bg=1 (our server's slow lane), never in champ select or a game; a refusal waits 2
  // minutes. An account's first load lists every page of its game ids (so the loading line knows the total), then
  // reads the games newest first; after that each start reads only the newest page(s), down to a game it knows. The
  // account League has now goes first, then the one Stats shows, then the rest, one at a time. Each game keeps you in
  // gamesOf's shape plus all ten players ({ n: Riot ID, c, t, l, w }): Riot's puuids aren't League's, so views that
  // join both key people by Riot ID.
  const SEASON_AT = { 2026: Date.UTC(2026, 0, 8, 11) }; // the January rank reset (Stats' This season)
  const seasonFrom = () => { const y = new Date().getFullYear(); return SEASON_AT[y] || Date.UTC(y, 0, 8, 11); }; // ponytail: 8 Jan until Riot's next date is known; add it to SEASON_AT
  let gst = {}, gstVer = 0, gstWait = 0, gstMs = 6000, gstBusy = false;
  const gstFresh = new Set(), gstSkip = new Set(), gstScan = new Map(), gstMemo = new Map(); // read its newest games this session; Riot doesn't know it; the newest page being read
  const gstDb = new Promise((res) => { try { const r = indexedDB.open('premade-games', 1); r.onupgradeneeded = () => r.result.createObjectStore('acct'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch { res(null); } });
  const gstReady = gstDb.then((db) => db && new Promise((res) => { const q = db.transaction('acct').objectStore('acct').getAll(); q.onsuccess = () => { for (const r of q.result || []) if (r && r.k) gst[r.k] = r; gstVer++; res(); }; q.onerror = () => res(); }))
    .then(() => { gstReady.ok = true; gstShown(); });
  function gstSave(r) {
    gstVer++;
    gstDb.then((db) => db && db.transaction('acct', 'readwrite').objectStore('acct').put(r, r.k));
  }
  function storedOf(k) { // an account's stored games, newest first, in gamesOf's shape
    const r = gst[k], m = gstMemo.get(k);
    if (!r) return [];
    if (m && m.v === gstVer) return m.l;
    const l = Object.values(r.g).filter(Boolean).map(({ ps, me, ...x }) => x).sort((a, b) => b.at - a.at);
    gstMemo.set(k, { v: gstVer, l });
    return l;
  }
  const mergeG = (a, b) => { const seen = new Set(); return [...a, ...b].filter((x) => !seen.has(x.id) && seen.add(x.id)).sort((x, y) => y.at - x.at); }; // a's copy of a game wins
  const histTop = (l) => mergeG(storedOf(myAcct()), l).slice(0, 100); // your last 100 for the helpers: League's 20 and the stored ones (Riot's copy has kill participation)
  function gstGame(m, u) { // a match-v5 game for player u: gamesOf's shape and the ten players; null for a remake or a game they're not in
    const v = v4of(m), i = v ? m.info.participants.findIndex((q) => q.puuid === u) : -1;
    const [x] = i < 0 ? [] : gamesOf({ games: { games: [{ ...v, participants: [v.participants[i]] }] } });
    return x ? { ...x, me: i, ps: v.participants.map((p, k) => { const w = v.participantIdentities[k].player; return { n: w.gameName ? `${w.gameName}#${w.tagLine || ''}` : '', c: p.championId | 0, t: p.teamId | 0, l: laneOf(v, p), w: !!p.stats.win }; }) } : null;
  }
  async function gstGet(host, path) { // as riotGet, in the slow lane and without asking again
    const r = await fetch(`${serverUrl}/riot/api/${host}${path}${path.includes('?') ? '&' : '?'}bg=1`);
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('busy');
    return r.json();
  }
  function gstNext() { // the account to load now: League's, the one Stats shows, then the rest
    const ks = [...new Set([myAcct(), acctOf((shownMine() || {}).n), ...Object.keys(accounts)])];
    return ks.find((k) => k && accounts[k] && !gstSkip.has(k) && (!gst[k] || !gst[k].done || !gstFresh.has(k)));
  }
  async function gstTick() {
    if (!riotOn) riotCheck();
    if (gstBusy || !gstReady.ok || !riotOn || Date.now() < gstWait || /^(ReadyCheck|ChampSelect|GameStart|InProgress|Reconnect)$/.test(lcu || '')) return;
    const k = gstNext(), a = k && accounts[k];
    if (!a) return;
    if (!PLATS[a.plat]) return void gstSkip.add(k);
    gstBusy = true;
    const r = (gst[k] ||= { k, n: a.n, u: '', ids: [], g: {}, listed: false, done: false, full: false });
    try {
      if (!r.u) { r.u = (await riotUp(a)) || ''; if (!r.u) return void gstSkip.add(k); }
      const reg = PLATS[a.plat][1], by = `/lol/match/v5/matches/by-puuid/${r.u}/ids?count=20&start=`, ok = (l) => (Array.isArray(l) ? l : []).filter((x) => /^[A-Z0-9]{2,6}_\d{5,15}$/.test(x));
      if (!r.listed) { // the first load: every page of ids
        const ids = ok(await gstGet(reg, by + r.ids.length)), had = new Set(r.ids);
        r.ids.push(...ids.filter((x) => !had.has(x)));
        if (!ids.length) { r.listed = true; gstFresh.add(k); }
      } else if (!gstFresh.has(k)) { // a start: the newest page(s), down to a game it knows
        const s = gstScan.get(k) || 0, ids = ok(await gstGet(reg, by + s)), had = new Set(r.ids), fresh = ids.filter((x) => !had.has(x));
        r.ids.splice(s, 0, ...fresh);
        if (ids.length && fresh.length === ids.length) gstScan.set(k, s + 20); else gstFresh.add(k);
      } else { // the games, newest first
        const id = r.ids.find((x) => !(x in r.g));
        if (id) r.g[id] = gstGame(await gstGet(reg, `/lol/match/v5/matches/${id}`), r.u) || 0; // 0: a remake, or a game Riot no longer has
      }
      r.done = r.listed && r.ids.every((x) => x in r.g);
      r.full ||= r.done; // the first load is over: no loading line again
      gstSave(r);
      if (myHist && k === myAcct()) myHist = histTop(myHist);
      gstShown(k);
    } catch { gstWait = Date.now() + 120000; } finally { gstBusy = false; }
  }
  function gstShown(k) { // Stats and Profile draw again when the account they show got games
    const p = shownMine();
    if (k && (!p || acctOf(p.n) !== k)) return;
    if (!statsView.hidden) renderStats();
  }
  setTimeout(function gstLoop() { gstTick(); setTimeout(gstLoop, gstMs); }, 3000);

