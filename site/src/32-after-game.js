  // ---- after a game: the LP it won or lost (ranked), then the report once Riot's match history has the game
  let lpLog = load('lpc-lp', []), reports = load('lpc-reports', {});
  if (!Array.isArray(lpLog)) lpLog = [];
  if (!reports || typeof reports !== 'object') reports = {};
  const afterDone = new Set();
  let postWait = 0; // the game that just ended, while its report isn't ready (the Game page says so)
  // The card over League's end screen (the Overlay page, app 1.10): win or loss and your champion, then the LP it won or
  // lost, your score and the clips you saved in it as each comes in, for 3 minutes or until you leave the end screen.
  // afterCard: { id, at, result, champ, clips }.
  let afterCard = null;
  function afterNow() {
    const a = afterCard;
    if (!a || !opts.overlayAfter || !boardOk() || PHASES[lcu] !== 'end' || Date.now() - a.at > 180000) return null;
    const lp = lpLog.find((e) => e.id === a.id), r = reports[a.id], m = r && r.players[r.me];
    return {
      title: [a.result === 'Win' ? 'Victory' : a.result === 'Lose' ? 'Defeat' : 'Game over', champName(a.champ)].filter(Boolean).join(' · '), win: a.result ? a.result === 'Win' : null, board: !!r, // its Scoreboard button (What's new 169)
      lines: [lp ? `${lp.delta < 0 ? '−' : '+'}${Math.abs(lp.delta)} LP: ${rankText({ tier: lp.tier, division: lp.div, leaguePoints: lp.lp })}` : '', m ? `Score ${m.score}${m.badge ? ` · ${m.badge}` : ''}` : '',
        a.clips ? `${a.clips} ${a.clips === 1 ? 'clip' : 'clips'} saved` : ''].filter(Boolean),
    };
  }
  async function afterGame(g) {
    if (!g || afterDone.has(g.id)) return;
    afterDone.add(g.id);
    afterCard = { id: g.id, at: Date.now(), result: g.result, champ: g.champ || '', clips: g.clips || 0 };
    postWait = g.id;
    const gold = goldLog.pts.length > 1 ? goldLog.pts : null;
    let lp = null, up = ''; // the LP entry, and the rank you went up to
    if (g.ranked) for (let i = 0; i < 20; i++) {
      const n = await lcuGet('/lol-ranked/v1/current-lp-change-notification');
      if (n && n.gameId === g.id) {
        const prev = lpOf(myAcct()).filter((e) => e.q === n.queueType).pop(), was = prev ? { tier: prev.tier, division: prev.div } : rankNow && rankNow[n.queueType];
        if (was && TIERS.includes(was.tier) && rkVal({ tier: n.tier, division: n.division }) > rkVal(was)) {
          up = `${rkName({ tier: n.tier, division: n.division })} in ${QN[n.queueType] || 'ranked'}`;
        }
        lp = { id: g.id, at: Date.now(), q: n.queueType, tier: n.tier, div: n.division, lp: n.leaguePoints | 0, delta: n.leaguePointsDelta | 0, win: g.result ? g.result === 'Win' : n.leaguePointsDelta > 0, a: myAcct() };
        lpLog = [...lpLog, lp].slice(-300);
        store.set('lpc-lp', JSON.stringify(lpLog));
        notify(`${n.leaguePointsDelta >= 0 ? '+' : ''}${n.leaguePointsDelta | 0} LP: ${rankText({ ...n, wins: 0, losses: 0 })}`, true);
        rankAt = -Infinity; // your rank changed
        if (!statsView.hidden) renderRanked();
        break;
      }
      await sleep(6000);
    }
    for (let i = 0; i < 30; i++) {
      const m = await lcuGet(`/lol-match-history/v1/games/${g.id}`), r = m && makeReport(m, gold);
      if (r) {
        for (const p of r.players) { // each player's rank as scouting saw it this game (What's new 169)
          const q = p.puuid && scoutData.get(p.puuid), k = q && [q.ranked.RANKED_SOLO_5x5, q.ranked.RANKED_FLEX_SR].find((x) => x && TIERS.includes(x.tier));
          if (k) p.rk = [k.tier, rkName(k)];
        }
        const mine = r.players[r.me], ch = mine && champOf(mine.champ), cg = clipGames[g.id];
        if (ch && Math.floor(lastSkin / 1000) === +ch.key) { // the skin you played (What's new 187), for the report's head
          r.sk = +(/_(\d+)\.jpg$/.exec(splashOf(mine.champ, lastSkin)) || [0, 0])[1];
          r.skn = (csx.skins.find((x) => x.id === lastSkin || x.ch.some(([id]) => id === lastSkin)) || {}).name || '';
        } else if (cg && cg.s && ch && champOf(cg.c) === ch) r.sk = cg.s | 0;
        keepDeep(g.id, m);
        reports = Object.fromEntries([...Object.entries(reports), [g.id, r]].slice(-40));
        store.set('lpc-reports', JSON.stringify(reports));
        const mePl = r.players[r.me];
        notify(`Game report ready${mePl ? `: you scored ${mePl.score}${mePl.badge ? ` (${mePl.badge})` : ''}` : ''}. See how you played on the Game page.`, true);
        break;
      }
      await sleep(20000);
    }
    if (postWait === g.id) postWait = 0;
    hookGame(g, lp, up);
    loadMine(true);
  }
  // A score out of 100 for each player, against the other nine: KDA (up to 10), kill participation, damage dealt or
  // taken (whichever is better), CS or vision (supports), and gold. MVP: the best on the winning team, ACE: the best on
  // the losing team.
  const patchName = (v) => { const [a, b] = String(v).split('.').map(Number); return `${a >= 15 ? a + 10 : a}.${b}`; }; // Data Dragon 16.20 is patch 26.20
  function makeReport(m, gold, who = me0 && me0.puuid) { // who: the player it's for
    if (!m || !Array.isArray(m.participants) || m.participants.length < 2) return null;
    const ids = new Map((m.participantIdentities || []).map((x) => [x.participantId, x.player || {}]));
    const ps = m.participants.map((p) => {
      const s = p.stats || {}, w = ids.get(p.participantId) || {};
      return { name: w.gameName ? `${w.gameName}#${w.tagLine || ''}` : String(w.summonerName || ''), puuid: String(w.puuid || ''), team: p.teamId, champ: p.championId, win: !!s.win, pid: p.participantId | 0, l: laneOf(m, p),
        k: s.kills | 0, d: s.deaths | 0, a: s.assists | 0, dmg: s.totalDamageDealtToChampions | 0, gold: s.goldEarned | 0, vision: s.visionScore | 0,
        cs: (s.totalMinionsKilled | 0) + (s.neutralMinionsKilled | 0), tank: (s.totalDamageTaken | 0) + (s.damageSelfMitigated | 0),
        dmgs: [s.physicalDamageDealtToChampions | 0, s.magicDamageDealtToChampions | 0, s.trueDamageDealtToChampions | 0], wards: [s.wardsPlaced | 0, s.wardsKilled | 0, s.visionWardsBoughtInGame | 0],
        tower: s.damageDealtToTurrets | 0, cc: s.timeCCingOthers | 0, it: [0, 1, 2, 3, 4, 5].map((i) => s['item' + i] | 0).filter(Boolean), rn: runesIn(s), x: extraIn(s),
        lvl: s.champLevel | 0, sp: [p.spell1Id | 0, p.spell2Id | 0], tr: s.item6 | 0, taken: s.totalDamageTaken | 0, fb: !!s.firstBloodKill, multi: s.pentaKills ? 5 : s.quadraKills ? 4 : 0 };
    });
    const kills = {}, ratio = (p) => Math.min(10, (p.k + p.a) / Math.max(1, p.d)), top = (f) => Math.max(1e-9, ...ps.map(f));
    for (const p of ps) kills[p.team] = (kills[p.team] || 0) + p.k;
    const [tk, td, tt, tc, tv, tg] = [ratio, (p) => p.dmg, (p) => p.tank, (p) => p.cs, (p) => p.vision, (p) => p.gold].map(top);
    for (const p of ps) p.score = Math.round(100 * (0.25 * (ratio(p) / tk) + 0.25 * Math.min(1, (p.k + p.a) / Math.max(1, kills[p.team])) + 0.25 * Math.max(p.dmg / td, p.tank / tt) + 0.15 * Math.max(p.cs / tc, p.vision / tv) + 0.1 * (p.gold / tg)));
    for (const [win, badge] of [[true, 'MVP'], [false, 'ACE']]) { const b = ps.filter((p) => p.win === win).sort((x, y) => y.score - x.score)[0]; if (b) b.badge = badge; }
    const teams = Object.fromEntries((Array.isArray(m.teams) ? m.teams : []).filter((t) => t && t.teamId).map((t) => [t.teamId, [t.towerKills | 0, t.dragonKills | 0, t.baronKills | 0]]));
    return { id: m.gameId, at: +m.gameCreation || 0, len: +m.gameDuration || 0, queue: m.queueId, mode: String(m.gameMode || ''), plat: String(m.platformId || '').toLowerCase(), players: ps, me: ps.findIndex((p) => !!who && p.puuid === who), gold,
      teams, patch: (/^(\d+\.\d+)/.exec(String(m.gameVersion || '')) || [])[1] || '' };
  }
  // a player's rune page in a game: the two trees and six runes (League's client), with the three shards in Riot's copy
  function runesIn(s) {
    const st = s.perks && Array.isArray(s.perks.styles) ? s.perks.styles : null, sh = (s.perks && s.perks.statPerks) || {};
    const r = st ? [(st[0] || {}).style, (st[1] || {}).style, ...st.slice(0, 2).flatMap((x) => (x.selections || []).map((y) => y.perk))] : [s.perkPrimaryStyle, s.perkSubStyle, ...[0, 1, 2, 3, 4, 5].map((i) => s['perk' + i])];
    if (r.length !== 8 || !r.every((v) => v > 0)) return null;
    const shards = [sh.offense, sh.flex, sh.defense];
    return shards.every((v) => v > 0) ? [...r, ...shards] : r;
  }
  // Riot's extra numbers about a player in a game, which only Riot's copy has (match-v5's challenges): skillshots hit and
  // dodged, allies saved from death, turret plates taken and seconds dead
  const EXTRA = [['Skillshots hit', (c) => c.skillshotsHit], ['Skillshots dodged', (c) => c.skillshotsDodged], ['Allies saved', (c) => c.saveAllyFromDeath], ['Turret plates', (c) => c.turretPlatesTaken], ['Time dead', (c, s) => s.totalTimeSpentDead]];
  const extraIn = (s) => (s.challenges && typeof s.challenges === 'object' ? EXTRA.map(([, f]) => f(s.challenges, s) | 0) : null);
  // A game's report (What's new 187), wherever a game opens (Stats games and Profile rows, the Game page after a game,
  // a room's past games, Clips): your game's own head over the skin you played (Victory or Defeat, LP, rank, the
  // queue, length, when and patch, your K/D/A, kill share, CS and score, Watch the match, Your clips and the replay),
  // then four tabs: Overview (your team on top, then theirs, a row per player you press for their drawer; the teams
  // side by side; the gold lead), How you played, Laning and Builds. A tab shows once its part can (reportOpen). A
  // report kept before What's new 169 has no level, spells, trinket, ranks or totals; before 187 no skin.
  const runeIcon = (id) => { for (const t of runeTrees || []) { if (t.id === id) return `${DD}/cdn/img/${t.icon}`; for (const row of t.slots) for (const x of row.runes || []) if (x.id === id) return `${DD}/cdn/img/${x.icon}`; } return ''; };
  const img = (src, cls = '') => Object.assign(new Image(), { src, alt: '', className: cls, loading: 'lazy' });
  const mk = (tagName, cls = '', text) => { const e = document.createElement(tagName); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function gameTags(r, p) { // This game's: the most damage, the most taken, the most vision, first blood, a quadra or penta
    const top = (f) => r.players.every((q) => f(q) <= f(p)) && f(p) > 0;
    return [top((q) => q.dmg) && ['good', 'Most damage'], top((q) => q.taken | 0) && ['', 'Took most damage'], top((q) => q.vision) && ['', 'Most vision'], p.fb && ['', 'First blood'],
      p.multi && ['good', p.multi === 5 ? 'Penta kill' : 'Quadra kill']].filter(Boolean);
  }
  const RTABS = [['overview', 'Overview'], ['laning', 'Laning'], ['builds', 'Builds']]; // How you played went into your drawer (What's new 219)
  let rtabN = 0;
  const repFoe = (r, p) => (p && r.mode === 'CLASSIC' && p.l ? r.players.find((q) => q.team !== p.team && q.l === p.l) || null : null);
  const pname = (p) => p.name.split('#')[0] || champName(p.champ);
  function reportEl(r, start = 'overview') {
    const box = mk('div', 'report'), me = r.players[r.me], n = ++rtabN;
    box.dataset.start = box.dataset.tab = start;
    if (me) box.append(reportHead(r, me, box));
    const tabs = mk('div', 'tabs rtabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'This game');
    tabs.hidden = true;
    box.append(tabs);
    for (const [id, label] of RTABS) {
      const pane = mk('div', 'rpane');
      Object.assign(pane, { id: `rp${n}-${id}`, hidden: id !== 'overview' });
      pane.dataset.tab = id;
      pane.setAttribute('role', 'tabpanel');
      pane.setAttribute('aria-label', label);
      box.append(pane);
    }
    paneOf(box, 'overview').dataset.on = '1';
    paneOf(box, 'overview').append(...overviewEl(r, box));
    rtabsDraw(box);
    return box;
  }
  const paneOf = (box, id) => box.querySelector(`:scope > .rpane[data-tab="${id}"]`);
  function rtabShow(box, id) {
    box.dataset.tab = id;
    for (const p of box.querySelectorAll(':scope > .rpane')) p.hidden = p.dataset.tab !== id;
    for (const b of box.querySelectorAll(':scope > .rtabs .tab')) b.setAttribute('aria-selected', String(b.dataset.tab === id));
  }
  function rtabsDraw(box) { // the tabs whose part can show; with only Overview, no tab row
    const on = RTABS.filter(([id]) => paneOf(box, id).dataset.on), bar = box.querySelector(':scope > .rtabs');
    bar.replaceChildren(...on.map(([id, label]) => {
      const b = mk('button', 'tab', label);
      b.type = 'button';
      b.dataset.tab = id;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-controls', paneOf(box, id).id);
      b.addEventListener('click', () => { box.dataset.picked = '1'; rtabShow(box, id); });
      return b;
    }));
    bar.hidden = on.length < 2;
    const want = !box.dataset.picked && paneOf(box, box.dataset.start).dataset.on ? box.dataset.start : box.dataset.tab;
    rtabShow(box, paneOf(box, want).dataset.on ? want : 'overview');
  }
  function rtabFill(box, id, kids) {
    const pane = paneOf(box, id);
    pane.replaceChildren(...kids.filter(Boolean));
    if (!pane.childElementCount) return;
    pane.dataset.on = '1';
    rtabsDraw(box);
  }
  // the head: the skin you played behind the result; in a list of games the arrow closes it
  function reportHead(r, me, box) {
    const h = mk('div', 'rhead'), lp = lpLog.find((e) => e.id === r.id), c = champOf(me.champ), art = img('', 'rart'), kills = r.players.filter((p) => p.team === me.team).reduce((s, p) => s + p.k, 0);
    art.addEventListener('error', () => { if (/_0\.jpg$/.test(art.src)) art.hidden = true; else art.src = art.src.replace(/_\d+\.jpg$/, '_0.jpg'); });
    if (c) art.src = `${DD}/cdn/img/champion/splash/${c.id}_${r.sk | 0}.jpg`; else art.hidden = true;
    const close = mk('button', 'rclose');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close this game');
    close.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m6 15 6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    close.addEventListener('click', () => { const d = box.closest('details'); if (d) { d.open = false; d.querySelector('summary').focus(); } });
    const top = mk('div', 'rtop'), who = mk('div', 'rme'), pic = mk('span', 'rpic'), line = mk('span', 'rline'), res = mk('b', 'sbres', me.win ? 'Victory' : 'Defeat');
    pic.append(img(champImg(me.champ)), ...(me.lvl ? [mk('i', '', me.lvl)] : []));
    res.dataset.r = me.win ? 'Win' : 'Lose';
    const rank = lp ? rankText({ tier: lp.tier, division: lp.div, leaguePoints: lp.lp }) : me.rk ? me.rk[1] : '';
    line.append(res, ...(lp ? [tag(lp.delta >= 0 ? 'good' : 'bad', `${lp.delta >= 0 ? '+' : '−'}${Math.abs(lp.delta)} LP`)] : []), ...(rank ? [mk('span', 'rrank', rank)] : []));
    who.append(pic, mk('span', ''));
    who.lastChild.append(line, mk('span', 'sub', [QUEUES[r.queue] || MODES[r.mode] || cap(r.mode), mmss(r.len), r.at ? whenText(r.at) : '', r.patch ? `Patch ${patchName(r.patch)}` : ''].filter(Boolean).join(' · ')));
    const nums = mk('div', 'rnums'), num = (big, rest) => { const s = mk('span'); s.append(mk('b', '', big), rest); return s; };
    nums.append(num(`${me.k} / ${me.d} / ${me.a}`, ` · ${kda(me.k, me.d, me.a)} KDA`), num(pct((me.k + me.a) / Math.max(1, kills)), ' of kills'),
      num(String(me.cs), r.len ? ` CS · ${(me.cs / (r.len / 60)).toFixed(1)} a minute` : ' CS'), num(String(me.score), ' score'));
    const g = clipGames[r.id], nc = Object.values(clipMeta).filter((m) => String(m.g) === String(r.id)).length, bar = mk('div', 'toolbar rbar');
    for (const [label, ok] of [['Watch the match', !!(g && g.v)], [`Your ${nc} clip${nc === 1 ? '' : 's'}`, nc > 0]]) if (ok) bar.append(mkBtn('btn small', [label], () => openGameClips(r.id)));
    top.append(who, nums, bar);
    h.append(art, close, ...(r.skn ? [mk('span', 'rskin', r.skn)] : []), top);
    return h;
  }
  // a number out of 100 as a ring: green 60 and up, plain 40 to 59, red under 40
  const kOf = (v) => (v >= 60 ? 'good' : v >= 40 ? '' : 'bad');
  function ringEl(v, title) {
    const s = mk('span', 'sbring');
    s.dataset.k = kOf(v);
    if (title) s.title = title;
    s.innerHTML = `<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15"/><circle cx="18" cy="18" r="15" stroke-dasharray="${((v / 100) * 94.25).toFixed(1)} 94.25" transform="rotate(-90 18 18)"/></svg><b></b>`;
    s.querySelector('b').textContent = v;
    return s;
  }
  const scoreRing = (v) => ringEl(v, `Score ${v} of 100 against the other nine in this game`);
  const goldFig = (pts) => leadGraph(pts, 'Gold difference', (v) => k1(Math.round(v)), 100, ['Your team ahead', 'Their team ahead']);
  const LANES = [['TOP', 'Top', 'M5 19V5h14M9 15V9h6'], ['JUNGLE', 'Jungle', 'M12 3c-2 4-2 8 0 12M8 6c-1 4 0 7 4 9M16 6c1 4 0 7-4 9M12 15v6'], ['MIDDLE', 'Middle', 'M5 19 19 5M5 13v6h6M13 5h6v6'],
    ['BOTTOM', 'Bottom', 'M19 5v14H5M15 9v6H9'], ['UTILITY', 'Support', 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z']];
  const svgPath = (d, w = 20) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  // the scoreboard's rows (What's new 219): on Summoner's Rift lane against lane, your laner facing theirs (players with
  // no lane, or a taken one, fill the rest by damage); other modes pair each team's players by damage; with more than
  // two teams (Arena) each team gets its own row
  function lanePairs(r, ours) {
    const teams = [...new Set(r.players.map((p) => p.team))].sort((a, b) => (a === ours ? -1 : b === ours ? 1 : a - b));
    const byDmg = (t) => r.players.filter((p) => p.team === t).sort((a, b) => b.dmg - a.dmg);
    if (teams.length !== 2) return teams.map((t) => { const l = byDmg(t); return [l[0], l[1] || null, null]; });
    const seat = (l) => { const out = LANES.map(([k]) => l.find((p) => p.l === k) || null), rest = l.filter((p) => !out.includes(p)); return out.map((p) => p || rest.shift() || null).concat(rest); };
    const [a, b] = teams.map(byDmg).map((l) => (r.mode === 'CLASSIC' ? seat(l) : l));
    return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i] || null, b[i] || null, r.mode === 'CLASSIC' && i < 5 ? LANES[i] : null]).filter(([x, y]) => x || y);
  }
  const oneTag = (r, p) => (p.badge ? [p.badge === 'MVP' ? 'good' : '', p.badge] : gameTags(r, p)[0]); // one at most: MVP or ACE, else the first of this game's
  // Overview (What's new 219): the gold lead on top (what happened when goes over it once the timeline is in), the teams
  // side by side, then the lanes; every player's drawer starts closed, yours too
  function overviewEl(r, box) {
    const me = r.players[r.me], ours = me ? me.team : 100, topDmg = Math.max(1, ...r.players.map((p) => p.dmg)), out = [], id0 = box.querySelector(':scope > .rpane').id.split('-')[0];
    const teams = [...new Set(r.players.map((p) => p.team))], kills = (t) => r.players.filter((p) => p.team === t).reduce((n, p) => n + p.k, 0);
    if (r.gold && r.gold.length > 1) out.push(goldFig(r.gold));
    if (teams.length === 2) {
      out.push(sideBySide(r, ours));
      const head = mk('div', 'sbhead');
      head.setAttribute('aria-hidden', 'true');
      head.append(...[ours, teams.find((t) => t !== ours)].map((t, k) => {
        const s = mk('span'), w = r.players.find((p) => p.team === t).win, wl = mk('span', 'sbwl', w ? 'Victory' : 'Defeat'), parts = [mk('b', '', me ? (t === ours ? 'Your team' : 'Their team') : t === 200 ? 'Red side' : 'Blue side'), wl, ...(me ? [mk('span', 'sub', t === 200 ? 'Red side' : 'Blue side')] : [])];
        s.dataset.side = t === ours ? 'us' : 'them';
        wl.dataset.r = w ? 'Win' : 'Lose';
        s.append(...(k ? parts : parts.reverse()));
        return s;
      }));
      head.insertBefore(mk('span'), head.lastChild);
      out.push(head);
    }
    const side = (p, at) => {
      if (!p) return mk('span', 'pside');
      const i = r.players.indexOf(p), b = mk('button', 'pside'), dr = mk('div', 'sbdrawer'), t = oneTag(r, p);
      b.type = 'button';
      b.dataset.i = dr.dataset.i = i;
      b.dataset.at = at;
      b.dataset.side = p.team === ours ? 'us' : 'them';
      b.toggleAttribute('data-me', i === r.me);
      dr.id = `${id0}-d${i}`;
      dr.hidden = true;
      b.setAttribute('aria-controls', dr.id);
      b.setAttribute('aria-expanded', 'false');
      b.innerHTML = '<span class="c-pic sbch"><img class="pic0" alt=""></span><span class="c-sp sbsp"></span><span class="c-who"><span class="sbname"><b></b></span><span class="sbrk"></span></span><span class="c-kda"><b></b><span class="sub"></span></span><span class="c-dmg"><span></span><span class="sbdmg"><i></i></span></span><span class="c-cs"><span></span><span class="sub"></span></span><span class="c-items sbit"></span><span class="c-score"></span>';
      Object.assign(b.querySelector('img'), { src: champImg(p.champ), alt: champName(p.champ) });
      if (p.lvl) b.querySelector('.sbch').append(mk('i', '', p.lvl));
      b.querySelector('.sbsp').append(...(p.sp || []).map(spellPic).filter(Boolean).map((x) => img(x)), ...(p.rn ? [runeIcon(p.rn[2]), runeIcon(p.rn[1])].filter(Boolean).map((x) => img(x, 'rn')) : []));
      Object.assign(b.querySelector('.sbname b'), { textContent: pname(p) }, riotIdOk(p.name) && { className: 'plink', title: `Open ${pname(p)}’s profile` });
      if (t) b.querySelector('.sbname').append(tag(...t));
      if (p.rk) b.querySelector('.sbrk').textContent = p.rk[1];
      b.querySelector('.c-kda').title = `${kda(p.k, p.d, p.a)} KDA`;
      b.querySelector('.c-kda b').textContent = `${p.k} / ${p.d} / ${p.a}`;
      b.querySelector('.c-kda .sub').textContent = `${pct((p.k + p.a) / Math.max(1, kills(p.team)))} of kills`;
      b.querySelector('.c-dmg').title = `${p.dmg.toLocaleString('en-US')} damage to champions`;
      b.querySelector('.c-dmg > span').textContent = k1(p.dmg);
      b.querySelector('.sbdmg i').style.width = `${Math.round((100 * p.dmg) / topDmg)}%`;
      b.querySelector('.c-cs > span').textContent = `${p.cs} CS`;
      b.querySelector('.c-cs .sub').textContent = `${k1(p.gold)} gold`;
      b.querySelector('.sbit').append(...[0, 1, 2, 3, 4, 5].map((k) => (p.it && p.it[k] ? Object.assign(img(itemPic(p.it[k])), { title: itemName(p.it[k]) }) : mk('span', 'none'))));
      b.querySelector('.c-score').append(scoreRing(p.score));
      b.addEventListener('click', (e) => {
        if (e.target.closest('.plink')) { view('profile', true); lookUp(p.name, r.plat); return; } // the name opens their profile (What's new 218)
        const on = dr.hidden;
        for (const x of box.querySelectorAll('.pside[aria-expanded="true"]')) { x.setAttribute('aria-expanded', 'false'); box.querySelector(`.sbdrawer[data-i="${x.dataset.i}"]`).hidden = true; } // one drawer at a time
        b.setAttribute('aria-expanded', String(on));
        dr.hidden = !on;
      });
      return [b, dr];
    };
    for (const [a, b, lane] of lanePairs(r, ours)) {
      const row = mk('div', 'lrow'), mid = mk('span', 'lmid'), [sa, da] = [].concat(side(a, 'l')), [sb, db] = [].concat(side(b, 'r'));
      row.setAttribute('role', 'group');
      if (lane) {
        row.dataset.lane = lane[0];
        row.setAttribute('aria-label', lane[1]);
        mid.innerHTML = svgPath(lane[2]);
        mid.append(mk('span', '', lane[1]));
      }
      row.append(sa, mid, sb);
      out.push(row, ...[da, db].filter(Boolean));
    }
    drawerFill(box, r, out);
    return out;
  }
  // kills, gold, towers, dragons and Barons, then Voidgrubs once the timeline gives them: yours blue, theirs red
  function sideBySide(r, ours) {
    const them = r.players.find((p) => p.team !== ours).team, sum = (t, f) => r.players.filter((p) => p.team === t).reduce((n, p) => n + f(p), 0), a = r.teams && r.teams[ours], b = r.teams && r.teams[them];
    const s = mk('div', 'sbvs');
    s.setAttribute('aria-label', 'The teams side by side');
    for (const [label, x, y, f] of [['Kills', sum(ours, (p) => p.k), sum(them, (p) => p.k), String], ['Gold', sum(ours, (p) => p.gold), sum(them, (p) => p.gold), k1],
      ...(a && b ? [['Towers', a[0], b[0], String], ['Dragons', a[1], b[1], String], ['Barons', a[2], b[2], String]] : [])]) s.append(vsBar(label, x, y, f));
    return s;
  }
  function vsBar(label, x, y, f = String) {
    const d = mk('div', 'vs');
    d.innerHTML = '<div><b class="us"></b><span></span><b class="them"></b></div><div class="vsbar"><i></i><i></i></div>';
    d.querySelector('.us').textContent = f(x);
    d.querySelector('span').textContent = label;
    d.querySelector('.them').textContent = f(y);
    d.querySelector('.vsbar i').style.width = `${x + y ? (100 * x) / (x + y) : 50}%`;
    d.title = `${label}: yours ${f(x)}, theirs ${f(y)}`;
    return d;
  }
  // Copy runes, Copy items and Avoid, at the bottom of a player's drawer
  function drawerActs(r, p, i) {
    const acts = mk('span', 'toolbar sbacts'), who = pname(p);
    if (lcuOn()) for (const [what, f, ok] of [['runes', copyRunes, !!p.rn], ['items', copyItems, has17() && !!(p.it && p.it.length)]]) {
      if (!ok) continue;
      const b = mk('button', 'btn small', `Copy ${what}`);
      b.type = 'button';
      b.setAttribute('aria-label', `Save ${who}’s ${what} on ${champName(p.champ)} in League`);
      b.addEventListener('click', () => f(r, p, b));
      acts.append(b);
    }
    if (i !== r.me && p.name) acts.append(avoidBtn({ name: p.name, puuid: p.puuid }));
    return acts;
  }
  // a player's drawer (What's new 219): their game against the games it's measured against (benchFor) as an overall ring
  // and a ring for each area; yours also has your best, your biggest leak and a target for next game, and a ring
  // opens its numbers as bars with where you rank among the 10 in this game; then Copy runes, Copy items, Avoid.
  // Redrawn as Riot's copy, the high elo games and the timeline come in, keeping the ring you opened.
  function drawerFill(box, r, root = [box]) {
    for (const dr of root.flatMap((e) => (e.matches('.sbdrawer') ? [e] : [...e.querySelectorAll('.sbdrawer')]))) {
      const i = +dr.dataset.i, p = r.players[i], b = benchFor(box, r, i), ms = b && b.gs.length ? measure(gameOf(box, r, i), b.gs) : [], rs = ringsOf(ms), mine = i === r.me;
      const kids = [];
      if (b) {
        const top = mk('div', 'ptop'), ovr = mk('div', 'povr'), txt = mk('span'), yours = mine && (me0 ? p.puuid === me0.puuid : reports[r.id] === r);
        txt.append(mk('b', '', yours ? 'Your game' : `${pname(p)}’s game`), mk('span', 'sub', rs ? `against ${b.what}` : `Not enough ${b.what} to compare with yet`));
        ovr.append(...(rs ? [ringEl(rs.all, `${rs.all} of 100: the five rings’ average`)] : []), txt);
        top.append(ovr);
        if (rs) {
          const rings = mk('div', 'prings');
          rings.setAttribute('role', 'group');
          rings.setAttribute('aria-label', `${yours ? 'Your' : `${pname(p)}’s`} game by area`);
          RINGS.forEach(([k, label], n) => {
            if (rs.areas[n] == null) return;
            const el = mk(mine ? 'button' : 'span', 'ringb'), lane = k === 'lane' && !!paneOf(box, 'laning').dataset.on;
            el.dataset.area = k;
            el.append(ringEl(rs.areas[n]), mk('span', '', label));
            el.title = mine ? (lane ? 'Laning: opens the Laning tab' : `${label}: tap for its numbers`) : `${label}: ${rs.areas[n]} of 100`;
            if (mine) {
              el.type = 'button';
              el.setAttribute('aria-pressed', String(dr.dataset.area === k));
              el.addEventListener('click', () => {
                if (lane) { box.dataset.picked = '1'; return rtabShow(box, 'laning'); } // the at-10 numbers live in Laning
                dr.dataset.area = dr.dataset.area === k ? '' : k; // one open at a time; again closes it
                drawerFill(box, r, [dr]);
                dr.querySelector(`.ringb[data-area="${k}"]`).focus();
              });
            }
            rings.append(el);
          });
          top.append(rings);
        }
        kids.push(top);
        if (mine && rs && ms.length > 1) kids.push(cardsEl(box, r, i, ms, b));
        if (mine && (dr.dataset.area || !rs)) kids.push(detailEl(box, r, i, rs ? dr.dataset.area : '', ms, b));
      }
      dr.replaceChildren(...kids.filter(Boolean), drawerActs(r, p, i));
    }
  }
  // a game's row on the Clips page, opened: from the head's Watch the match and Your clips
  function openGameClips(id) {
    openRows.add(`g${id}`);
    view('clips', true);
    setTimeout(() => { const el = [...$('clipGrid').querySelectorAll('.cgame[open]')].find((x) => x.dataset.g === String(id)); if (el) el.scrollIntoView({ block: 'start' }); }, 300);
  }
  // a lead over the game as a filled area (What's new 187): blue above the line while your side is ahead, red below,
  // 5-minute marks and the end time. pts [[seconds, lead]]; fmt: a lead's size as text; even: a lead smaller than that
  // is none; ends: what above and below the line mean, written on the chart
  function leadGraph(pts, title, fmt, even, ends) {
    const W = 640, H = 160, end = pts[pts.length - 1][0] || 1, top = Math.max(10 * even, ...pts.map(([, g]) => Math.abs(g))) * 1.12;
    const X = (t) => +((t / end) * W).toFixed(1), Y = (v) => +(H / 2 - (v / top) * (H / 2 - 2)).toFixed(1), seg = [];
    pts.forEach(([t, v], i) => { // where the line crosses, so each side's area ends there
      seg.push([t, v]);
      const nx = pts[i + 1];
      if (nx && v && (v > 0) !== (nx[1] > 0) && nx[1]) { const f = v / (v - nx[1]); seg.push([t + f * (nx[0] - t), 0]); }
    });
    const area = (keep) => `M0,${H / 2} ${seg.map(([t, v]) => `L${X(t)},${Y(keep(v))}`).join(' ')} L${X(end)},${H / 2} Z`;
    const marks = [];
    for (let m = 300; m < end; m += 300) marks.push(m);
    const best = pts.reduce((a, b) => (b[1] > a[1] ? b : a)), last = pts[pts.length - 1][1];
    const cap = [best[1] >= even ? `Up to ${fmt(best[1])} ahead at ${mmss(best[0])}` : 'Never ahead', Math.abs(last) < even ? 'even at the end' : `${fmt(Math.abs(last))} ${last > 0 ? 'ahead' : 'behind'} at the end`].join(', ');
    const fig = mk('figure', 'goldfig lead');
    fig.innerHTML = `<figcaption><b></b><span class="sub"></span></figcaption><div class="leadbox"><svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img">${marks.map((m) => `<line class="grid" x1="${X(m)}" x2="${X(m)}" y1="0" y2="${H}"/>`).join('')}<path class="up" d="${area((v) => Math.max(0, v))}"/><path class="down" d="${area((v) => Math.min(0, v))}"/><line class="axis" x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}"/><path class="line" d="${seg.map(([t, v], i) => `${i ? 'L' : 'M'}${X(t)},${Y(v)}`).join(' ')}"/></svg></div><div class="ticks" aria-hidden="true"></div>`;
    fig.querySelector('b').textContent = title;
    fig.querySelector('figcaption .sub').textContent = cap;
    fig.querySelector('svg').setAttribute('aria-label', `${title}: ${cap}`);
    if (ends) fig.querySelector('.leadbox').append(mk('span', 'lup', ends[0]), mk('span', 'ldown', ends[1]));
    fig.querySelector('.ticks').append(...[0, ...marks.filter((m) => end - m >= 240), end].map((t) => { const s = mk('span', '', mmss(t)); s.style.left = `${(100 * t) / end}%`; return s; }));
    fig.at = (t) => { const k = pts.findIndex(([x]) => x >= t), [t0, v0] = pts[Math.max(0, k - 1)], [t1, v1] = pts[k < 0 ? pts.length - 1 : k], v = t1 > t0 ? v0 + ((v1 - v0) * (t - t0)) / (t1 - t0) : v1; return [+((100 * t) / end).toFixed(2), +((100 * Y(v)) / H).toFixed(2)]; }; // where a moment sits: [left, top] in %
    return fig;
  }

