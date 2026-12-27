  // ---- Stats (What's new 203): two tabs, You and Champions, for the account Profile shows (shownMine). Its games are
  // League's client's while League is open, else the ones Profile saved the last time it was, with newer ones from Riot
  // (saveMine keeps them together), so Stats never reads "0 games" with League closed.
  let statsTab = store.get('lpc-stats-tab') === 'champs' ? 'champs' : 'you', lpQ = 'RANKED_SOLO_5x5';
  // What's new 261: the stored games too (every game Riot keeps), and the This season / All switch (lpc-stats-range).
  // statsAll: every game, for the parts that stay on your newest games; statsHist: the switch's games
  let statsRange = store.get('lpc-stats-range') === 'season' ? 'season' : 'all';
  const statsAll = () => { const p = shownMine(); return mergeG(p ? storedOf(acctOf(p.n)) : [], (p && p.games) || myHist || []); };
  const statsHist = () => { const g = statsAll(); return statsRange === 'season' ? g.filter((x) => x.at >= seasonFrom()) : g; };
  const monthText = (t) => new Date(t).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  function statsGames() { // the shown account's games with all ten players, in the switch's range: League's in detail (deep), then the stored ones
    const p = shownMine(), k = p ? acctOf(p.n) : '', from = statsRange === 'season' ? seasonFrom() : 0, out = new Map(), r = gst[k];
    for (const [id, d] of Object.entries(deep)) if (d.ps && d.ps[d.me] && acctOf(d.ps[d.me].n) === k && d.at >= from) out.set(id, d);
    if (r) for (const x of Object.values(r.g)) if (x && x.at >= from && !out.has(String(x.id))) out.set(String(x.id), { at: x.at, q: x.queue, mode: x.mode, me: x.me, ps: x.ps });
    return [...out.values()];
  }
  function renderLoad(p) { // the first load's line: how many of the account's games are in, and how far back
    const r = p && gst[acctOf(p.n)], el = $('statsLoad'), n = r ? Object.keys(r.g).length : 0, old = p ? storedOf(acctOf(p.n)) : [];
    el.hidden = !r || r.full;
    if (el.hidden) return;
    el.firstChild.textContent = !r.listed ? `Finding your older games on Riot: ${r.ids.length} so far` : `Loading your older games from Riot: ${n} of ${r.ids.length}${old.length ? `, back to ${monthText(old[old.length - 1].at)}` : ''}`;
    el.querySelector('b').style.width = `${r.listed && r.ids.length ? ((100 * n) / r.ids.length).toFixed(1) : 0}%`;
  }
  const riftOf = (g) => g.filter((x) => x.mode === 'CLASSIC' && x.len > 0);
  function renderStats() {
    profileData(); // League's games and rank, or Riot's newer games while League is closed
    const p = shownMine(), all = statsAll(), g = statsHist();
    $('statsWho').textContent = p && all.length ? `${p.n} · ${g.length.toLocaleString('en-US')} game${g.length === 1 ? '' : 's'}${statsRange === 'all' && g.length ? ` since ${monthText(g[g.length - 1].at)}` : ''}` : '';
    $('statsNone').hidden = all.length > 0;
    $('recapBtn').hidden = !g.length;
    $('statsRange').hidden = !all.length;
    renderLoad(p);
    for (const b of statsView.querySelectorAll('.tab[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === statsTab));
    for (const b of $('statsRange').children) b.setAttribute('aria-selected', String(b.dataset.range === statsRange));
    for (const s of statsView.querySelectorAll('.panel[data-tab]')) s.hidden = !g.length || s.dataset.tab !== statsTab;
    if (!g.length) return;
    if (statsTab === 'you') { renderForm(all); renderWins(all); renderLaneWeek(); renderRanked(); renderWhen(g); renderHigh(g); renderSwings(); }
    else { renderMyChamps(g); renderNemeses(); renderDuos(); renderCollection(g); patchChanges(); }
  }
  for (const b of statsView.querySelectorAll('.tab[data-tab]')) b.addEventListener('click', () => { statsTab = b.dataset.tab; store.set('lpc-stats-tab', statsTab); renderStats(); });
  for (const b of $('statsRange').children) b.addEventListener('click', () => { statsRange = b.dataset.range; store.set('lpc-stats-range', statsRange); $('recapBox').hidden = true; renderStats(); });
  const dayText = (t) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });

  // 1. Your last 20 games on Summoner's Rift: five numbers, each with a line of the 20 (oldest on the left, the dashed
  // line its average) and the change in your last 5 against all 20, green when it's better (fewer deaths is better)
  const FORM = [['KDA', (x) => (x.k + x.a) / Math.max(1, x.d), (v) => v.toFixed(2), 1], ['CS a minute', (x) => x.cs / (x.len / 60), (v) => v.toFixed(1), 1], ['Vision score', (x) => x.vision, (v) => v.toFixed(1), 1],
    ['Kill participation', (x) => (typeof x.kp === 'number' ? 100 * x.kp : null), (v) => `${Math.round(v)}%`, 1], ['Deaths a game', (x) => x.d, (v) => v.toFixed(1), -1]];
  // What wins for you (What's new 235): habits in your last 100 Summoner's Rift games, from League's timelines (no
  // server reads), each game counted once into lpc-habits { game: [won, no deaths before 10:00, a Control Ward before
  // 10:00, first back worth 1,300+, 70+ CS at 10:00] } (null: the timeline doesn't say). Only habits with 20 games or
  // more each way that win 5 points more often, biggest gap first. ponytail: first item time left out; add it here
  const HABITS = ['No deaths before 10:00', 'A Control Ward before 10:00', 'First back with 1,300 gold or more', '70 CS or more at 10:00'];
  let habitsBusy = false;
  const habitsTried = new Set(); // once a session each, so a game League has no timeline for isn't asked again and again
  function habitsOf(tl, pid) {
    const fr = tl.frames, at10 = fr.find((x) => Math.abs(x.timestamp - 600000) < 30000), q = at10 && (at10.participantFrames || {})[pid];
    const buys = buysOf(tl, pid), back = tripsOf(buys).find(([t]) => t >= 120);
    return [!tlEvents(tl, 'CHAMPION_KILL').some((e) => e.victimId === pid && e.timestamp < 600000), buys.length ? buys.some(([t, i]) => i === 2055 && t < 600) : null,
      back ? back[1].reduce((n, i) => n + (((ddItems || {})[i] || {}).gold | 0), 0) >= 1300 : null, q ? (q.minionsKilled | 0) + (q.jungleMinionsKilled | 0) >= 70 : null];
  }
  async function countHabits(games) {
    habitsBusy = true;
    for (const x of games) {
      habitsTried.add(x.id);
      const tl = await lcuGet(`/lol-match-history/v1/game-timelines/${x.id}`), h = load('lpc-habits', {});
      if (!goodTl(tl)) continue; // asked again next time
      h[x.id] = [x.win, ...habitsOf(tl, x.pid)];
      const keep = new Set(riftOf(statsAll()).slice(0, 100).map((y) => String(y.id)));
      store.set('lpc-habits', JSON.stringify(Object.fromEntries(Object.entries(h).filter(([k]) => keep.has(k)))));
    }
    habitsBusy = false;
    if (!statsView.hidden && statsTab === 'you') renderWins(statsAll());
  }
  function renderWins(all) {
    const g = riftOf(all).slice(0, 100), h = load('lpc-habits', {}), todo = g.filter((x) => !h[x.id] && x.pid && !habitsTried.has(x.id));
    if (todo.length && lcuOn() && !habitsBusy) { if (ddItems) countHabits(todo); else itemsSoon(); }
    const done = g.filter((x) => h[x.id]).map((x) => h[x.id]), pct = (l) => Math.round((100 * l.filter((x) => x[0]).length) / l.length);
    const rows = HABITS.map((label, i) => {
      const yes = done.filter((x) => x[i + 1] === true), no = done.filter((x) => x[i + 1] === false);
      return yes.length >= 20 && no.length >= 20 ? { label, yes, no, gap: pct(yes) - pct(no) } : null;
    }).filter((r) => r && r.gap >= 5).sort((a, b) => b.gap - a.gap);
    $('winsNote').textContent = `Your last ${done.length} games on Summoner’s Rift${todo.length && lcuOn() ? `, ${todo.length} still to count` : ''}. Only habits with 20 games or more each way.${rows.length ? '' : ' None stands out yet.'}`;
    $('wins').replaceChildren(...rows.map((r) => {
      const d = mk('div', 'winrow'), bars = mk('div', 'winbars'), a = pct(r.yes), b = pct(r.no);
      bars.innerHTML = '<i class="w"></i><i class="o"></i><span class="half"></span>';
      bars.children[0].style.width = `${a}%`;
      bars.children[1].style.width = `${b}%`;
      bars.setAttribute('role', 'img');
      bars.setAttribute('aria-label', `${a}% won with it, ${b}% without; the line is half your games won`);
      d.append(mk('b', '', r.label), bars, mk('small', 'hint', `${a}% won in ${r.yes.length} games · without: ${b}% in ${r.no.length}`), mk('b', 'gap', `+${r.gap} points`));
      return d;
    }));
  }
  function renderForm(all) {
    const g = riftOf(all).slice(0, 20).reverse();
    $('form').replaceChildren(...FORM.map(([what, f, fmt, better]) => {
      const xs = g.map(f).filter(Number.isFinite), d = document.createElement('div'), a = xs.length ? avgOf(xs) : null;
      d.innerHTML = '<span class="hint"></span><b class="big"></b><svg viewBox="0 0 140 36" preserveAspectRatio="none" role="img"><line class="avg" x1="0" x2="140"/><polyline/></svg><small></small>';
      d.firstChild.textContent = what;
      d.querySelector('b').textContent = a == null ? '—' : fmt(a);
      const svg = d.querySelector('svg'), lo = Math.min(...xs), hi = Math.max(...xs), y = (v) => (33 - ((v - lo) / Math.max(0.001, hi - lo)) * 30).toFixed(1);
      svg.toggleAttribute('hidden', xs.length < 2);
      if (xs.length > 1) {
        svg.querySelector('line').setAttribute('y1', y(a));
        svg.querySelector('line').setAttribute('y2', y(a));
        svg.querySelector('polyline').setAttribute('points', xs.map((v, i) => `${((i / (xs.length - 1)) * 138 + 1).toFixed(1)},${y(v)}`).join(' '));
        svg.setAttribute('aria-label', `${what} in each of your last ${xs.length} games, oldest on the left; the dashed line is your average`);
      }
      const ch = xs.length > 5 ? avgOf(xs.slice(-5)) - a : null, sm = d.querySelector('small');
      sm.textContent = ch == null ? (a == null ? 'Not in these games' : '') : `${ch >= 0 ? '+' : '−'}${fmt(Math.abs(ch))} in your last 5`;
      if (ch) sm.dataset.d = ch * better > 0 ? 'up' : 'down';
      return d;
    }));
  }

  // 2. Ranked climb: your LP line over your last 30 ranked games in the queue (tier lines, your goal dashed, the last 10
  // as green or red dots), the goal (renderGoal) and today's games as blocks with their LP
  const ladderName = (v, lp) => (v >= 2800 ? `Master${lp ? ` ${v - 2800} LP` : ''}` : `${cap(TIERS[Math.floor(v / 400)])} ${LADDER_DIV[Math.floor((v % 400) / 100)]}${lp ? ` ${v % 100} LP` : ''}`);
  async function renderRanked() {
    await myRank();
    const p = shownMine(), q = lpQ, list = p ? lpOf(acctOf(p.n)).filter((e) => e.q === q && ladder(e) != null) : [], midnight = new Date().setHours(0, 0, 0, 0), today = list.filter((e) => e.at >= midnight);
    for (const b of $('lpQueue').children) b.setAttribute('aria-selected', String(b.dataset.q === q));
    renderGoal(p, q);
    const lp = today.reduce((n, e) => n + e.delta, 0), w = today.filter((e) => e.win).length;
    $('lpBlocks').replaceChildren(...wlBlocks(today.map((e) => e.win)));
    $('lpTodayText').replaceChildren(...(today.length ? [`${w}W ${today.length - w}L · `, Object.assign(document.createElement('span'), { className: lp >= 0 ? 'up' : 'down', textContent: `${lp >= 0 ? '+' : '−'}${Math.abs(lp)} LP` })] : ['No ranked games yet']));
    const es = list.slice(-30), vs = es.map(ladder), o = goalOf(p, q), gr = o && goalRk(o.g), gv = gr ? ladder({ tier: gr.tier, div: gr.division, lp: 0 }) : null, svg = $('lpChart');
    svg.toggleAttribute('hidden', vs.length < 2);
    $('lpNone').hidden = vs.length > 1;
    if (vs.length < 2) return;
    let lo = Math.floor((Math.min(...vs) - 20) / 100) * 100, hi = Math.ceil((Math.max(...vs) + 20) / 100) * 100; // whole divisions, so a tier line or two always shows
    const goalOn = gv != null && gv > lo && gv - hi < 300; // a goal far above would flatten your line
    if (goalOn) hi = Math.max(hi, gv + 10);
    const step = hi - lo > 800 ? 400 : 100, X = (i) => (30 + (i / (vs.length - 1)) * 600).toFixed(1), Y = (v) => (180 - ((v - lo) / (hi - lo)) * 170).toFixed(1);
    let h = '';
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) h += `<line x1="0" x2="640" y1="${Y(v)}" y2="${Y(v)}" class="axis"/><text x="4" y="${Y(v) - 4}" class="lbl">${ladderName(v)}</text>`;
    if (goalOn) h += `<line x1="0" x2="640" y1="${Y(gv)}" y2="${Y(gv)}" class="goal"/>`;
    h += `<polyline points="${vs.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}" class="line"/>`;
    h += es.slice(-10).map((e, k) => { const i = es.length - Math.min(10, es.length) + k; return `<circle cx="${X(i)}" cy="${Y(vs[i])}" r="4" class="${e.win ? 'w' : 'l'}"/>`; }).join('');
    svg.innerHTML = h;
    svg.setAttribute('aria-label', `Your ${QN[q]} rank after each of your last ${vs.length} ranked games, from ${ladderName(vs[0], true)} to ${ladderName(vs[vs.length - 1], true)}`);
  }
  $('lpQueue').addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) { lpQ = b.dataset.q; renderRanked(); } });

  // 3. When you win: your win rate by day and time of day (a day runs from 6:00 to 6:00, so a late night counts with its
  // evening), right after wins and losses the same day and by game of the day, and by game length; each with one line
  const BAND4 = [['Morning', 6, 12], ['Afternoon', 12, 17], ['Evening', 17, 22], ['Night', 22, 30]], WEEK = [1, 2, 3, 4, 5, 6, 0], DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const LENS = [['Under 25 min', 0, 1500], ['25 to 35 min', 1500, 2100], ['Over 35 min', 2100, Infinity]];
  const winRate = (l) => l.filter((x) => x.win).length / l.length;
  const late = (t) => new Date(t - 6 * 3600e3); // the 6:00 to 6:00 day
  const bandOf = (t) => { const h = late(t).getHours() + 6; return BAND4.findIndex(([, a, b]) => h >= a && h < b); };
  const toneOf = (wr) => (wr >= 0.55 ? 'w' : wr <= 0.45 ? 'l' : '');
  function renderWhen(all) {
    const g = all, span = (t, c = 'hint') => Object.assign(document.createElement('span'), { className: c, textContent: t });
    const cells = WEEK.map((d) => BAND4.map((_, b) => g.filter((x) => late(x.at).getDay() === d && bandOf(x.at) === b))), most = Math.max(1, ...cells.flat().map((l) => l.length));
    $('times').replaceChildren(span(''), ...BAND4.map(([n]) => span(n)), ...cells.flatMap((row, i) => [span(DAYS[WEEK[i]]), ...row.map((l) => {
      const c = document.createElement('i');
      c.title = l.length ? `${pct(winRate(l))} of ${l.length}` : 'No games';
      if (l.length) { c.dataset.r = toneOf(winRate(l)); c.style.setProperty('--a', (0.35 + (0.65 * l.length) / most).toFixed(2)); }
      return c;
    })]));
    const best = BAND4.map(([n], b) => [n, g.filter((x) => bandOf(x.at) === b)]).filter(([, l]) => l.length >= 5).sort((a, b) => winRate(b[1]) - winRate(a[1]))[0];
    $('timesNote').textContent = best ? `You win most in the ${best[0].toLowerCase()}: ${pct(winRate(best[1]))} of ${best[1].length}.` : 'Play a few more games to see when you win most.';
    // when to stop: after[k] the games right after k losses in a row (0: after a win, 2: two or more), nth[k] the k+1th game of the day
    const s = g.slice().sort((a, b) => a.at - b.at), day = (x) => late(x.at).toDateString(), after = [[], [], []], nth = [[], [], [], []];
    let n = 0, lost = 0;
    s.forEach((x, i) => {
      if (i && day(s[i - 1]) === day(x)) after[Math.min(lost, 2)].push(x);
      else n = lost = 0;
      nth[Math.min(n++, 3)].push(x);
      lost = x.win ? 0 : lost + 1;
    });
    $('stops').replaceChildren(...[['After a win', after[0]], ['After a loss', after[1]], ['After 2 losses', after[2]], ['1st game of the day', nth[0]], ['4th game or later', nth[3]]].filter(([, l]) => l.length).map(([t, l]) => {
      const r = document.createElement('div'), wr = winRate(l);
      r.className = 'barrow';
      r.append(span(t, ''), hbar(100 * wr, rateC(100 * wr)), span(` of ${l.length}`));
      r.lastChild.prepend(Object.assign(document.createElement('b'), { textContent: pct(wr), style: `color: ${rateC(100 * wr)}` }));
      return r;
    }));
    const k = [1, 2].find((k) => after[k].length >= 5 && winRate(after[k]) <= winRate(s) - 0.05);
    $('stopNote').textContent = after[1].length < 5 ? 'Play a few more games to see when to stop.' : k ? `After ${k === 1 ? 'a loss' : '2 losses in a row'} you win ${pct(winRate(after[k]))}. Call it there.` : 'Losses don’t make you lose more, so no need to stop after one.';
    // game length
    const rift = riftOf(g), lens = LENS.map(([t, a, b]) => [t, rift.filter((x) => x.len >= a && x.len < b)]);
    $('lens').replaceChildren(...lens.map(([t, l]) => {
      const c = document.createElement('div'), wr = l.length ? winRate(l) : 0, bar = document.createElement('i');
      bar.style.cssText = `height: ${Math.max(4, Math.round(140 * wr))}px; background: ${l.length ? rateC(100 * wr) : 'var(--soft-2)'}`;
      c.append(Object.assign(document.createElement('b'), { textContent: l.length ? pct(wr) : '—', style: `color: ${rateC(100 * wr)}` }), bar, span(`${t}`), span(plural(l.length, 'game')));
      return c;
    }));
    $('lens').setAttribute('aria-label', `Win rate by game length: ${lens.map(([t, l]) => `${t.toLowerCase()} ${l.length ? `${pct(winRate(l))} of ${l.length}` : 'no games'}`).join(', ')}`);
    const [sh, , lg] = lens.map(([, l]) => l), gap = sh.length >= 5 && lg.length >= 5 ? winRate(lg) - winRate(sh) : null;
    $('lensNote').textContent = gap == null ? 'Play a few more games on Summoner’s Rift to see this.' : gap <= -0.1 ? `You fall off late: ${pct(winRate(lg))} after 35 minutes.`
      : gap >= 0.1 ? `You win late: ${pct(winRate(lg))} after 35 minutes.` : 'Short or long, you win about the same.';
  }

  // 4. Highlights from your last 100 games: a pentakill when there is one, most kills, best KDA, most damage, longest win
  // streak; and your comebacks and throws. Each opens that game's report under them.
  function openGame(x) {
    const p = shownMine(), li = gameLi(x, p && p.u, p && p.plat);
    $('hlGame').replaceChildren(li);
    li.querySelector('details').open = true;
    li.scrollIntoView({ block: 'nearest' });
  }
  function hlBtn(x, label, value, when, cls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.innerHTML = '<img class="sq" alt=""><span><small class="hint"></small><b></b><small class="hint"></small></span>';
    b.querySelector('img').src = champImg(x.champ);
    const [l, v, w] = b.querySelectorAll('small, b');
    l.textContent = label;
    v.textContent = value;
    w.textContent = when;
    b.addEventListener('click', () => openGame(x));
    return b;
  }
  function renderHigh(g) {
    const top = (f) => g.reduce((b, x) => (!b || f(x) > f(b) ? x : b), null), on = (x) => ` on ${champName(x.champ)}`;
    const kill = top((x) => x.k), kd = top((x) => (x.k + x.a) / Math.max(1, x.d)), dmg = top((x) => x.dmg), penta = g.find((x) => x.penta);
    let run = 0, most = 0, end = null;
    for (const x of g.slice().reverse()) { run = x.win ? run + 1 : 0; if (run > most) { most = run; end = x; } }
    $('fame').replaceChildren(...[penta && [penta, 'Pentakill', champName(penta.champ), dayText(penta.at)], [kill, 'Most kills', kill.k + on(kill), dayText(kill.at)], [kd, 'Best KDA', `${kd.k}/${kd.d}/${kd.a}${on(kd)}`, dayText(kd.at)],
      dmg && dmg.dmg > 0 && [dmg, 'Most damage', dmg.dmg.toLocaleString('en-US') + on(dmg), dayText(dmg.at)], most > 1 && [end, 'Longest win streak', `${most} in a row`, `Up to ${dayText(end.at)}`]]
      .filter(Boolean).slice(0, 4).map(([x, ...t]) => hlBtn(x, ...t, 'hcard')));
  }
  // comebacks and throws: games won from 1,000 gold or more behind at 15 minutes, and lost from as far ahead, from the
  // timelines of your games in detail (deep); the biggest 3 of each
  function renderSwings() {
    const hist = new Map(statsAll().map((x) => [x.id, x])), sw = Object.entries(deep).map(([id, g]) => [hist.get(+id), g.tl && g.tl.g15]).filter(([x, g15]) => x && x.mode === 'CLASSIC' && Number.isFinite(g15));
    const back = sw.filter(([x, g15]) => x.win && g15 <= -1000).sort((a, b) => a[1] - b[1]).slice(0, 3), lost = sw.filter(([x, g15]) => !x.win && g15 >= 1000).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const key = JSON.stringify([ddVersion, sw.length, back, lost].flat(2).map((v) => (v && v.id) || v));
    if ($('comebacks').dataset.key === key) return;
    $('comebacks').dataset.key = key;
    for (const [id, list, how] of [['comebacks', back, 'behind'], ['throws', lost, 'ahead']]) {
      $(id).replaceChildren(...(list.length ? list.map(([x, g15]) => hlBtn(x, x.win ? 'Victory' : 'Defeat', `${k1(Math.abs(g15))} gold ${how} at 15`, dayText(x.at), `srow ${x.win ? 'w' : 'l'}`))
        : [hintP(sw.length < 5 ? 'Shows once more of your games are read.' : 'None in your recent games.')]));
    }
  }

  // 5. Your champions: one table of your last 100 games, each with Keep, Practice or Drop (poolOf), games as a Played bar,
  // the win rate bar, KDA and CS a minute, gold on the best in each column; a row opens the champion's page
  const POOL = [['keep', 'good', 'Keep'], ['practice', 'warn', 'Practice'], ['drop', 'bad', 'Drop']];
  function renderMyChamps(g) {
    const had = !!tiers(), pool = poolOf(g), pill = new Map(POOL.flatMap(([k, t, n]) => pool[k].map((s) => [s.c, [t, n]]))), by = new Map();
    riotCheck().then(() => { if (!had && tiers() && !statsView.hidden && statsTab === 'champs') renderStats(); }); // Practice needs the high elo tiers
    for (const x of g) {
      if (!champOf(x.champ)) continue;
      const s = by.get(x.champ) || { c: x.champ, n: 0, w: 0, k: 0, d: 0, a: 0, cs: 0, min: 0 };
      s.n++; s.w += x.win; s.k += x.k; s.d += x.d; s.a += x.a; s.cs += x.cs; s.min += x.len / 60;
      by.set(x.champ, s);
    }
    const rows = [...by.values()].sort((a, b) => b.n - a.n).slice(0, 15).map((s) => [s, s.n, (100 * s.w) / s.n, (s.k + s.a) / Math.max(1, s.d), s.cs / Math.max(1, s.min)]), best = [1, 2, 3, 4].map((i) => Math.max(...rows.map((r) => r[i])));
    $('champRows').replaceChildren(...rows.map(([s, ...v]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'crow';
      b.innerHTML = '<span class="who"><img class="sq" alt=""><b></b></span><span></span><span></span><span class="ck-kda"></span><span class="ck-cs"></span>';
      b.querySelector('img').src = champImg(s.c);
      b.querySelector('b').textContent = champName(s.c);
      if (pill.has(s.c)) b.firstChild.append(tag(...pill.get(s.c)));
      [String(v[0]), `${Math.round(v[1])}%`, v[2].toFixed(1), v[3].toFixed(1)].forEach((t, i) => { const c = b.children[i + 1]; c.textContent = t; c.classList.toggle('topv', v[i] === best[i] && rows.some((r) => r[i + 1] !== best[i])); });
      b.children[1].prepend(hbar((100 * v[0]) / best[0], '#4ea3e0'));
      b.children[2].prepend(hbar(v[1], rateC(v[1])));
      if (!b.children[2].classList.contains('topv')) b.children[2].style.color = rateC(v[1]);
      b.addEventListener('click', () => openChamp(s.c));
      return b;
    }));
  }
  // Hall of fame: your pentakills, best games and longest win streak, kept on this computer (lpc-fame) so they stay
  // after the games leave your last 100; and the champion collection, every champion you played and won with
  let fame = load('lpc-fame', {}), coll = load('lpc-collection', {});
  if (!fame || typeof fame !== 'object' || Array.isArray(fame)) fame = {};
  if (!coll || typeof coll !== 'object' || Array.isArray(coll)) coll = {};
  function historyChanged() {
    const g = myHist || [], short = (x, v) => ({ id: x.id, at: x.at, c: x.champ, k: x.k, d: x.d, a: x.a, v });
    const better = (key, x, v) => { if (!fame[key] || v > fame[key].v) fame[key] = short(x, v); };
    fame.pentas = Array.isArray(fame.pentas) ? fame.pentas : [];
    for (const x of g) {
      if (x.penta && !fame.pentas.some((p) => p.id === x.id)) fame.pentas.push(short(x, x.penta));
      better('kda', x, +((x.k + x.a) / Math.max(1, x.d)).toFixed(2));
      better('kills', x, x.k);
      better('dmg', x, x.dmg);
      better('long', x, x.len);
    }
    fame.quadras = [...new Set([...(Array.isArray(fame.quadras) ? fame.quadras : []), ...g.filter((x) => x.quadra > x.penta).map((x) => x.id)])].slice(-300);
    let run = 0, top = 0, topAt = 0;
    for (const x of g.slice().reverse()) { run = x.win ? run + 1 : 0; if (run > top) { top = run; topAt = x.at; } }
    if (top > ((fame.streak && fame.streak.n) || 0)) fame.streak = { n: top, at: topAt };
    store.set('lpc-fame', JSON.stringify(fame));
    coll.played = [...new Set([...(coll.played || []), ...g.map((x) => x.champ), ...myMastery.filter((m) => m.championPoints > 0).map((m) => m.championId)])].filter(Number.isInteger);
    coll.won = [...new Set([...(coll.won || []), ...g.filter((x) => x.win).map((x) => x.champ)])].filter(Number.isInteger);
    store.set('lpc-collection', JSON.stringify(coll));
  }
  // season recap: your last 100 games on a picture to save and share
  const gameScore = (v) => (v.win ? 1.5 : 1) * ((v.k + v.a) / Math.max(1, v.d)) + v.k / 10;
  function playedWith(gs = myGames()) { // the teammates in most of your games in detail
    const st = new Map();
    for (const g of gs) {
      const m = g.ps[g.me];
      for (const p of g.ps) if (p !== m && p.t === m.t && whoOf(p)) { const k = whoOf(p), s = st.get(k) || { u: k, n: 0, w: 0, name: p.n }; s.n++; s.w += m.w; s.name = p.n || s.name; st.set(k, s); }
    }
    return [...st.values()].filter((s) => s.n >= 2 && s.name).sort((a, b) => b.n - a.n);
  }
  const loadImg = (src) => new Promise((res) => { if (!src) return res(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  async function makeRecap() {
    const g = statsHist(), who = shownMine();
    if (!g.length) return notify('Your games are still loading.', true);
    const by = new Map();
    for (const v of g) { const s = by.get(v.champ) || { c: v.champ, n: 0, w: 0 }; s.n++; s.w += v.win; by.set(v.champ, s); }
    const top = [...by.values()].sort((a, b) => b.n - a.n).slice(0, 3), best = g.slice().sort((a, b) => gameScore(b) - gameScore(a))[0], pals = playedWith(statsGames()).slice(0, 3);
    const lanes = new Map();
    for (const v of g) if (v.lane) lanes.set(v.lane, (lanes.get(v.lane) || 0) + 1);
    const role = [...lanes].sort((a, b) => b[1] - a[1])[0], w = g.filter((v) => v.win).length;
    let run = 0, streak = 0;
    for (const v of g.slice().reverse()) { run = v.win ? run + 1 : 0; streak = Math.max(streak, run); }
    const pics = await Promise.all(top.map((s) => loadImg(champImg(s.c))));
    const cv = $('recap'), x = cv.getContext('2d'), W = cv.width, H = cv.height, css = getComputedStyle(document.documentElement);
    const { gold, fg, muted } = look, display = css.getPropertyValue('--display') || 'serif', body = css.getPropertyValue('--body') || 'sans-serif';
    const bg = x.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, look.panel);
    bg.addColorStop(1, look.bg);
    x.fillStyle = bg;
    x.fillRect(0, 0, W, H);
    x.strokeStyle = look['gold-line'];
    x.lineWidth = 3;
    x.strokeRect(10, 10, W - 20, H - 20);
    const text = (t, px, py, font, color, align = 'left') => { x.font = font; x.fillStyle = color; x.textAlign = align; x.fillText(t, px, py); };
    const head = (t, py) => { text(t.toUpperCase(), 40, py, `600 14px ${body}`, gold); x.fillStyle = look.line; x.fillRect(40, py + 8, W - 80, 1); };
    text('SEASON RECAP', W / 2, 70, `700 34px ${display}`, gold, 'center');
    text(`${who ? who.n.split('#')[0] + ' · ' : ''}${statsRange === 'season' ? `this season, ${g.length} games` : `${g.length} games since ${monthText(g[g.length - 1].at)}`}`, W / 2, 100, `400 16px ${body}`, muted, 'center');
    text(`${w}W ${g.length - w}L`, W / 2, 170, `700 46px ${display}`, fg, 'center');
    text(`${Math.round((100 * w) / g.length)}% won · ${Math.round(g.reduce((n, v) => n + v.len, 0) / 3600)} hours played`, W / 2, 202, `400 18px ${body}`, muted, 'center');
    head('Top champions', 250);
    top.forEach((s, i) => {
      const py = 275 + i * 78;
      if (pics[i]) x.drawImage(pics[i], 40, py, 60, 60);
      text(champName(s.c), 116, py + 26, `600 20px ${body}`, fg);
      text(`${s.n} games · ${Math.round((100 * s.w) / s.n)}% won`, 116, py + 50, `400 15px ${body}`, muted);
    });
    head('Best game', 525);
    text(`${champName(best.champ)} ${best.k}/${best.d}/${best.a}`, 40, 562, `600 20px ${body}`, fg);
    text(`${best.win ? 'A win' : 'A loss'}, ${dayText(best.at)}`, 40, 586, `400 15px ${body}`, muted);
    head('Played with most', 625);
    if (!pals.length) text('Your games with friends show up here as the app reads your history.', 40, 660, `400 15px ${body}`, muted);
    pals.forEach((s, i) => text(`${s.name.split('#')[0]}: ${s.n} games, ${s.w} won`, 40, 660 + i * 24, `400 16px ${body}`, fg));
    text([`Longest win streak ${streak}`, (fame.pentas || []).length ? `pentakills ${(fame.pentas || []).length}` : '', role ? `favourite role ${POS[role[0]].toLowerCase()}` : ''].filter(Boolean).join(' · '), W / 2, 755, `400 15px ${body}`, muted, 'center');
    text('Premade', W / 2, 780, `400 12px ${body}`, muted, 'center');
    $('recapBox').hidden = false;
    try { $('recapSave').href = cv.toDataURL('image/png'); $('recapSave').hidden = false; } catch { $('recapSave').hidden = true; } // a picture Riot's server didn't allow taints it
  }
  $('recapBtn').addEventListener('click', makeRecap);
  // profile link: a page (profile.html) with your rank, record and top champions, all of it in the link itself
  // (compressed after the #), so no server keeps anything; it shows them as they were when you made it
  async function packLink(o) {
    const b = new Uint8Array(await new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    let s = '';
    for (const x of b) s += String.fromCharCode(x);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  async function makeProfile() {
    const link = await profileUrl();
    if (!link) return notify(lcu ? 'Your match history is still loading.' : 'Start League first: the profile comes from your League account.', true);
    $('profileLink').value = $('profileOpen').href = link;
    $('profileOut').hidden = false;
  }
  async function profileUrl() { // also for the phone remote
    const g = myHist || [];
    if (!g.length || !me0 || !me0.gameName) return '';
    await ddragon().catch(() => null);
    const sum = (l, f) => l.reduce((n, v) => n + f(v), 0), avg = (x, n) => Math.round((10 * x) / Math.max(1, n)) / 10, id = (c) => (champOf(c) || {}).id || '';
    const rk = (q) => { const r = rankNow && rankNow[q]; return r && TIERS.includes(r.tier) ? [r.tier, r.division || '', r.leaguePoints | 0, r.wins | 0, r.losses | 0] : null; };
    const by = new Map(), lanes = new Map();
    for (const v of g) { by.set(v.champ, [...(by.get(v.champ) || []), v]); if (v.lane) lanes.set(v.lane, (lanes.get(v.lane) || 0) + 1); }
    const rift = g.filter((v) => v.mode === 'CLASSIC' && v.len > 0), best = g.slice().sort((a, b) => gameScore(b) - gameScore(a))[0];
    let run = 0, streak = 0;
    for (const v of g.slice().reverse()) { run = v.win ? run + 1 : 0; streak = Math.max(streak, run); }
    const p = {
      v: 1, n: `${me0.gameName}#${me0.tagLine || ''}`, at: Date.now(), dd: ddVersion, rk: [rk('RANKED_SOLO_5x5'), rk('RANKED_FLEX_SR')],
      g: [g.length, sum(g, (v) => +v.win), sum(g, (v) => v.len)], role: ([...lanes].sort((a, b) => b[1] - a[1])[0] || [''])[0],
      kda: ['k', 'd', 'a'].map((s) => avg(sum(g, (v) => v[s]), g.length)), cs: avg(sum(rift, (v) => v.cs / (v.len / 60)), rift.length),
      c: [...by.values()].sort((a, b) => b.length - a.length).slice(0, 5).map((l) => [id(l[0].champ), champName(l[0].champ), l.length, sum(l, (v) => +v.win), ...['k', 'd', 'a'].map((s) => avg(sum(l, (v) => v[s]), l.length))]),
      f: [(fame.pentas || []).length, (fame.quadras || []).length, Math.max(streak, (fame.streak && fame.streak.n) || 0)],
      best: [id(best.champ), champName(best.champ), best.k, best.d, best.a, best.win ? 1 : 0, best.at],
      ...(proBgMine && { bg: [proBgMine.c, proBgMine.num, Number.isFinite(hues.get(proBgMine.src)) && proBgSet.tint !== false ? hues.get(proBgMine.src) : -1] }), // your skin and its hue (-1: Premade's colors)
    };
    return new URL(`profile.html#${await packLink(p)}`, ROOT).href; // the normal page, also from the test version
  }
  $('profileBtn').addEventListener('click', makeProfile);
  // our connection server's own numbers (server/worker.js, /stats): rooms and players each day; the panel stays
  // hidden for a server without them
  let serverAt = -Infinity;
  async function serverStats() {
    if (performance.now() - serverAt < 60000) return;
    serverAt = performance.now();
    let days = null;
    try { const r = await fetch(`${serverUrl}/stats`); if (r.ok) days = (await r.json()).days; } catch {}
    if (!Array.isArray(days)) return;
    const by = new Map(days.filter((d) => d && /^\d{4}-\d\d-\d\d$/.test(d.day)).map((d) => [d.day, d])), list = [];
    for (let i = 13; i >= 0; i--) { const day = new Date(Date.now() - i * 86400e3).toISOString().slice(0, 10), d = by.get(day) || {}; list.push({ day, rooms: Math.max(0, d.rooms | 0), players: Math.max(0, d.players | 0) }); }
    const label = (d) => new Date(d.day + 'T12:00:00Z').toLocaleDateString([], { month: 'short', day: 'numeric' }), n = (v, one) => `${v} ${one}${v === 1 ? '' : 's'}`;
    const today = list[13], busiest = Math.max(...list.map((d) => d.players)), max = Math.max(1, busiest), W = 600, base = 112, top = 8, bw = (W - 16) / 14;
    $('serverToday').textContent = `Today: ${n(today.players, 'player')} in ${n(today.rooms, 'room')}. Busiest day of the last two weeks: ${n(busiest, 'player')}.`;
    $('serverChart').setAttribute('aria-label', `Players each day: ${list.map((d) => `${label(d)} ${d.players}`).join(', ')}`);
    $('serverChart').innerHTML = list.map((d, i) => {
      const h = Math.round(((base - top) * d.players) / max), x = 8 + i * bw + 3, w = bw - 6, y = base - h, r = Math.min(4, h, w / 2);
      const bar = h ? `<path class="bar" d="M${x} ${base}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${base}Z"/>` : '';
      return `<g>${bar}<rect class="hit" x="${8 + i * bw}" y="0" width="${bw}" height="${base}"/><title>${label(d)}: ${n(d.players, 'player')} in ${n(d.rooms, 'room')}</title></g>`;
    }).join('') + `<line class="axis" x1="8" x2="${W - 8}" y1="${base}" y2="${base}"/>`;
    $('serverFrom').textContent = label(list[0]);
    $('serverBox').hidden = false;
    let sum = null; // and the high elo games it counted from Riot, for popular runes, builds and matchups
    try { const r = await fetch(`${serverUrl}/riot/summary?more=1`); if (r.ok) sum = await r.json(); } catch {}
    $('serverRiot').hidden = !(sum && Number.isFinite(sum.total));
    const servers = Object.entries((sum && sum.by) || {}).filter(([p, v]) => PLATS[p] && v > 0); // the games from each server
    if (!$('serverRiot').hidden) $('serverRiot').textContent = `High elo games counted from Riot: ${(sum.total | 0).toLocaleString('en-US')}${servers.length > 1 ? ` (${servers.map(([p, v]) => `${PLATS[p][0]} ${v.toLocaleString('en-US')}`).join(', ')})` : ''}, ${n(sum.today | 0, 'game')} today${/^\d+\.\d+$/.test(sum.p) ? `, patch ${patchName(sum.p)}` : ''}${sum.from > 0
      ? `, going back to ${new Date(sum.from * 1000).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}. Matchups use all of them, and runes, builds and skill orders the recent ones (older ones are out of date).`
      : '. They give the most popular runes, builds, skill orders and matchups.'}`;
    // with more: Emerald and Diamond's games (ed), the pro players' accounts found from Leaguepedia's player list (pros,
    // last read at lp) and the high elo players asked about their champions (pools)
    const ed = sum && sum.ed, eds = Object.entries((ed && ed.by) || {}).filter(([p, v]) => PLATS[p] && v > 0), lp = (sum && sum.lp) || {};
    const more = [ed && ed.total > 0 && `Emerald and Diamond games counted from Riot: ${(ed.total | 0).toLocaleString('en-US')}${eds.length > 1 ? ` (${eds.map(([p, v]) => `${PLATS[p][0]} ${v.toLocaleString('en-US')}`).join(', ')})` : ''}, ${n(ed.today | 0, 'game')} today.`,
      lp.at > 0 && (lp.ok ? `Pro players found from Leaguepedia’s player list: ${(sum.pros | 0).toLocaleString('en-US')}, read ${dayText(lp.at)}.` : 'Leaguepedia’s player list didn’t answer last time; our server asks again within a day.'),
      sum && sum.pools > 0 && `High elo players asked which champions they play, for Champions to try: ${sum.pools.toLocaleString('en-US')}.`].filter(Boolean);
    $('serverMore').hidden = !more.length;
    $('serverMore').textContent = more.join(' ');
    // how much of Cloudflare's free plan the Riot data used today (server/worker.js use, with the plan's limits in lim)
    const u = sum && sum.use, lim = (u && u.lim) || {}, pc = (k) => `${Math.min(999, Math.round((100 * (+u[k] || 0)) / lim[k]))}%`;
    $('serverUse').hidden = !(u && u.day && ['write', 'req', 'read', 'ms'].every((k) => lim[k] > 0));
    if (!$('serverUse').hidden) $('serverUse').textContent = `Cloudflare's free plan today (UTC): the Riot data used ${pc('write')} of its writes, ${pc('req')} of its requests, ${pc('read')} of its reads and ${pc('ms')} of its running time. Past 100% our server stops until the next day; voice rooms use a little more.`;
    // the whole account's requests today, every room and invite included (server/worker.js budget, from Cloudflare's analytics)
    const ac = sum && sum.acct, acc = ac && ac.lim > 0 && Number.isFinite(ac.req) ? `The whole server today: ${(ac.req | 0).toLocaleString('en-US')} of ${ac.lim.toLocaleString('en-US')} free requests (${Math.round((100 * ac.req) / ac.lim)}%, counting every room message in full, so a little high).${ac.paused ? ' Counting Riot games is paused until 00:00 UTC so rooms keep working.' : ' Counting Riot games pauses at 80%, so rooms keep working.'}` : '';
    $('serverAcct').hidden = !acc;
    $('serverAcct').textContent = acc;
  }
  // Who has Premade, as on who.html, at the end of Our server: only for the owner's key (the server's secret OWNER_KEY),
  // which this computer keeps as premade-owner, shared with who.html (not lpc-, so backups leave it out)
  async function whoShow(key) {
    // ?peer (tests) only to a server on this computer, as on who.html: a link can't send the key anywhere else
    const at = local && !/^127\.0\.0\.1:\d+$/.test(local) ? 'https://league-proxchat.league-proxchat-server.workers.dev' : serverUrl;
    let r = null;
    try { r = await fetch(`${at}/who`, { method: 'POST', body: JSON.stringify({ key }) }); } catch {} // a plain text body, so no preflight
    const apps = r && r.ok ? (await r.json().catch(() => ({}))).apps : null, ok = Array.isArray(apps), week = Date.now() / 1000 - 7 * 86400;
    if (ok || (r && r.status === 403)) store.set('premade-owner', ok ? key : '');
    $('whoForm').hidden = ok;
    $('whoRows').closest('.tablewrap').hidden = !ok;
    $('whoNote').textContent = r && r.status === 403 ? 'That key didn’t work. It’s the OWNER_KEY you gave our server.' : !ok ? 'Our server didn’t answer. Try again in a moment.'
      : `${apps.length} device${apps.length === 1 ? '' : 's'}, ${apps.filter((a) => a.last > week).length} seen in the last 7 days, the last seen first. A device without League accounts yet hasn’t opened League with Premade, or given its Riot ID on the website.`;
    if (!ok) return;
    const when = (t) => new Date(t * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    $('whoRows').replaceChildren(...apps.map((a) => {
      const tr = document.createElement('tr'), riot = Array.isArray(a.riot) ? a.riot.join(', ') : '';
      for (const t of [riot || 'Not known yet', a.name || '—', a.v === 'web' ? 'Website' : a.v === 'old' ? 'App 1.2 or older' : `App ${a.v}`, when(a.first), when(a.last), healthText(a.day)]) tr.insertCell().textContent = t;
      return tr;
    }));
    $('whoUse').textContent = useText(apps);
    $('whoUse').hidden = !$('whoUse').textContent;
  }
  // a copy's last day (its hello's day, from lpc-usage): its health, and for every copy's last day in the past week,
  // which features were used, most first (feeds the clean-up of what nobody uses); the same on who.html
  function healthText(d) {
    if (!d || !d.h) return '—';
    const h = d.h, n = (k, one, many = one + 's') => (h[k] ? `${h[k]} ${h[k] === 1 ? one : many}` : '');
    return [new Date(d.d + 'T12:00:00Z').toLocaleDateString([], { month: 'short', day: 'numeric' }) + ':', [n('start', 'start'), n('crash', 'crash', 'crashes'), n('err', 'page error'), n('fail', 'failed connection'), n('relay', 'friend through the relay', 'friends through the relay'), h.mem ? `app memory peak ${h.mem} MB` : ''].filter(Boolean).join(', ') || 'nothing counted'].join(' ');
  }
  function useText(apps) {
    const week = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), sum = {};
    let n = 0;
    for (const a of apps) if (a.day && a.day.u && a.day.d >= week) { n++; for (const [k, v] of Object.entries(a.day.u)) sum[k] = (sum[k] || 0) + v; }
    const top = Object.entries(sum).sort((a, b) => b[1] - a[1]);
    return top.length ? `Features used on ${n === 1 ? 'one copy’s' : `${n} copies’`} last day in the past week (a page opened, #, or a click in it): ${top.map(([k, v]) => `${k} ${v}`).join(', ')}.` : '';
  }
  $('whoForm').addEventListener('submit', (e) => { e.preventDefault(); whoShow($('whoKey').value); });
  $('whoBox').addEventListener('toggle', () => { if ($('whoBox').open && store.get('premade-owner')) whoShow(store.get('premade-owner')); }); // fresh each time it opens
  $('profileCopy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('profileLink').value); notify('Profile link copied', true); } catch { $('profileLink').select(); }
  });

