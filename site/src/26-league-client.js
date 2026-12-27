  // ---- League's own client (desktop app 1.6+): the ready check, champ select with everyone's rank and recent games,
  // your best champions for your role, Riot's recommended runes and spells, the loading screen's players, objective
  // timers and the gold difference, your LP, match history and a report after each game. client.lcu only lets the calls
  // in main.js's LCU_OK through. Riot hides other players' names in Ranked Solo/Duo champ select, and so does this
  // page: a player whose name is hidden is never looked up.
  const lcuOn = () => !!(client && client.lcu);
  async function lcuAsk(method, p, body) {
    try { return (await client.lcu(method, p, body)) || { status: 0, data: null }; } catch { return { status: 0, data: null }; }
  }
  const lcuGet = async (p) => { const r = await lcuAsk('GET', p); return r.status === 200 ? r.data : null; };
  const okStatus = (r) => r.status >= 200 && r.status < 300;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const TIERS = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
  const POS = { TOP: 'Top', JUNGLE: 'Jungle', MIDDLE: 'Middle', BOTTOM: 'Bottom', UTILITY: 'Support' };
  const SPELLS = { 1: 'Cleanse', 3: 'Exhaust', 4: 'Flash', 6: 'Ghost', 7: 'Heal', 11: 'Smite', 12: 'Teleport', 13: 'Clarity', 14: 'Ignite', 21: 'Barrier', 32: 'Mark' };
  const QUEUES = { 400: 'Draft', 420: 'Ranked Solo/Duo', 430: 'Blind', 440: 'Ranked Flex', 450: 'ARAM', 480: 'Swiftplay', 490: 'Quickplay', 700: 'Clash', 900: 'URF', 1700: 'Arena', 1710: 'Arena', 1900: 'URF', 2400: 'ARAM: Mayhem', 0: 'Custom',
    1090: 'Normal TFT', 1100: 'Ranked TFT', 1130: 'Hyper Roll', 1160: 'Double Up', 1210: 'TFT: Choncc’s Treasure', 1220: 'TFT: Tocker’s Trials' };
  // League's servers: the platform (its id in Riot's API, lower case) -> its name, and the region its accounts and matches are on
  const PLATS = { euw1: ['EUW', 'europe'], eun1: ['EUNE', 'europe'], na1: ['NA', 'americas'], kr: ['KR', 'asia'], jp1: ['JP', 'asia'], br1: ['BR', 'americas'], la1: ['LAN', 'americas'], la2: ['LAS', 'americas'],
    oc1: ['OCE', 'sea'], tr1: ['TR', 'europe'], ru: ['RU', 'europe'], me1: ['ME', 'europe'], sg2: ['SEA', 'sea'], tw2: ['TW', 'sea'], vn2: ['VN', 'sea'] };
  const cap = (s) => String(s || '').charAt(0) + String(s || '').slice(1).toLowerCase();
  const champOf = (k) => (k && (ddChamp[k] || ddChampByName[String(k).toLowerCase()])) || null; // a champion by its number, id or display name
  const champName = (k) => (champOf(k) || {}).name || (k ? 'a champion' : '');
  const champImg = (k) => champPic((champOf(k) || {}).id);
  const kda = (k, d, a) => ((k + a) / Math.max(1, d)).toFixed(1);
  let me0 = null;        // you in League: { puuid, gameName, tagLine, summonerLevel, profileIconId }
  let myPlat = '';       // your League server (PLATS), from your match history
  let rc = null;         // the ready check, while there is one
  let cs = null, csAt = 0, pickable = null, bannable = null; // the champ select session, and who you may pick or ban
  let lastSkin = 0; // the skin you last had in champ select (champion number x 1000 + skin), for the game's row on the Clips page
  let riotSum = null;    // our server's /riot/summary: each champion's high elo games and wins in each role, this patch (c) and the last (old), and Emerald and Diamond's (ed)
  let tierMemo = {}, tierRole = '', tierElo = null; // the tier list's counts (tiers) for each kind of games, the role picked for it ('': yours) and the games (null: for your rank)
  let gfs = null;        // League's gameflow session in champ select and in a game: the queue, the map and the teams
  let curGame = null;    // the game being played: { id, queue, ranked, custom, result, tft (a TFT game), champ, clips (saved in it) }
  let phaseWas = '', lcuBusy = false, accepting = false, runesFor = '', runesNote = '';
  const scoutData = new Map(), scouting = new Set(); // puuid -> { ranked, games, mastery, level }
  const aliasPuuid = new Map(); // a Riot ID in the game -> puuid, when League's client didn't say

  // where someone played in a Summoner's Rift game, from Riot's match history: TOP, JUNGLE, MIDDLE, BOTTOM, UTILITY
  // (support), or '' when it doesn't say or it's another mode
  function laneOf(g, p) {
    const t = (p && p.timeline) || {}, l = { TOP: 'TOP', JUNGLE: 'JUNGLE', MIDDLE: 'MIDDLE', MID: 'MIDDLE', BOTTOM: 'BOTTOM', BOT: 'BOTTOM' }[String(t.lane || '').toUpperCase()] || '';
    return g.gameMode !== 'CLASSIC' ? '' : l === 'BOTTOM' && /SUPPORT/i.test(t.role || '') ? 'UTILITY' : l;
  }
  // games from a match history: newest first, without remakes (under 5 minutes). perks: the rune trees, then the six
  // runes (match history leaves out the stat shards). spells: the D and F summoner spells. Profile's tags use the rest,
  // undefined where a game's data doesn't have it (League's client gives no kill participation, solo kills, steals or pings)
  function gamesOf(h) {
    const list = (h && h.games && Array.isArray(h.games.games) && h.games.games) || [];
    return list.map((g) => {
      const p = (g.participants && g.participants[0]) || {}, s = p.stats || {}, c = s.challenges || {}, num = (v) => (typeof v === 'number' ? v : undefined), pk = Object.keys(s).filter((k) => /Pings$/.test(k));
      return { id: g.gameId, at: +g.gameCreation || 0, len: +g.gameDuration || 0, queue: g.queueId, mode: g.gameMode, champ: p.championId, win: !!s.win, gold: s.goldEarned | 0, pid: p.participantId | 0,
        k: s.kills | 0, d: s.deaths | 0, a: s.assists | 0, cs: (s.totalMinionsKilled | 0) + (s.neutralMinionsKilled | 0), team: p.teamId | 0, lane: laneOf(g, p),
        vision: s.visionScore | 0, dmg: s.totalDamageDealtToChampions | 0, penta: s.pentaKills | 0, quadra: s.quadraKills | 0, multi: s.largestMultiKill | 0, fb: !!s.firstBloodKill,
        spells: [p.spell1Id || s.summoner1Id | 0, p.spell2Id || s.summoner2Id | 0], pinks: num(s.visionWardsBoughtInGame), towers: num(s.turretKills), cc: num(s.timeCCingOthers),
        taken: num(s.totalDamageTaken), spree: num(s.largestKillingSpree), kp: num(c.killParticipation), solo: num(c.soloKills), steals: num(s.objectivesStolen),
        qping: num(s.enemyMissingPings), pings: pk.length ? pk.reduce((t, k) => t + (s[k] | 0), 0) : undefined,
        items: [0, 1, 2, 3, 4, 5].map((i) => s['item' + i] | 0).filter(Boolean), augs: [1, 2, 3, 4, 5, 6].map((i) => s['playerAugment' + i] | 0).filter(Boolean), perks: s.perk0 ? [s.perkPrimaryStyle | 0, s.perkSubStyle | 0, ...[0, 1, 2, 3, 4, 5].map((i) => s['perk' + i] | 0)] : null };
    }).filter((g) => g.len >= 300).sort((a, b) => b.at - a.at);
  }
  function scoutOf(puuid) {
    if (!opts.scout || !puuid || scouting.has(puuid)) return;
    scouting.add(puuid);
    scoutFetch(puuid, (d) => { scoutData.set(puuid, d); renderGame(); }).then(() => renderGame()); // the rank first, the games when League gives them
  }
  function rankCell(td, solo, flex) {
    const t = document.createElement('span');
    t.append(rankText(solo));
    if (flex && TIERS.includes(flex.tier)) t.append(Object.assign(document.createElement('span'), { className: 'sub', textContent: 'Flex: ' + rankText(flex) }));
    td.replaceChildren(withEmblem(solo && solo.tier, t));
  }
  function rankText(q) {
    if (!q || !TIERS.includes(q.tier)) return 'Unranked';
    const n = (q.wins | 0) + (q.losses | 0);
    return `${cap(q.tier)}${TIERS.indexOf(q.tier) < 7 && q.division && q.division !== 'NA' ? ' ' + q.division : ''} · ${q.leaguePoints | 0} LP${n ? ` · ${Math.round((100 * q.wins) / n)}% of ${n}` : ''}`;
  }
  // Porofessor-style tags from someone's last 20 games, mastery and level; p is their row (their position, whether
  // it's you) for off-role, seen before and premade
  function tagsOf(s, champ, p = {}) {
    const out = [], g = s.games || [], on = g.filter((x) => x.champ === champ), m = s.mastery.find((x) => x.championId === champ);
    let streak = 0;
    for (const x of g) { if (x.win !== g[0].win) break; streak++; }
    if (streak >= 3) out.push([g[0].win ? 'good' : 'bad', `${streak} ${g[0].win ? 'wins' : 'losses'} in a row`]);
    if (champ && (!m || m.championPoints < 1000) && !on.length) out.push(['bad', `First time on ${champName(champ)}`]);
    else if (on.length >= 5 && on.filter((x) => x.win).length / on.length >= 0.6) out.push(['good', 'Comfort pick']);
    const most = {};
    for (const x of g) most[x.champ] = (most[x.champ] || 0) + 1;
    const [top, n] = Object.entries(most).sort((a, b) => b[1] - a[1])[0] || [];
    if (g.length >= 10 && n / g.length >= 0.7) out.push(['', `One-trick: ${champName(+top)}`]);
    if (champ && m && m.championPoints >= 1e6) out.push(['good', `Millionaire: ${champName(champ)}`]);
    const known = g.filter((x) => x.lane), inPos = known.filter((x) => x.lane === p.pos).length;
    const lanes = {};
    for (const x of known) lanes[x.lane] = (lanes[x.lane] || 0) + 1;
    const usual = Object.keys(lanes).sort((a, b) => lanes[b] - lanes[a])[0];
    if (POS[p.pos] && known.length >= 8 && inPos / known.length < 0.15) out.push(['bad', `Autofill: usually ${POS[usual].toLowerCase()} (${POS[p.pos].toLowerCase()} in ${inPos} of ${known.length})`]);
    const solo = s.ranked && s.ranked.RANKED_SOLO_5x5, sn = solo ? (solo.wins | 0) + (solo.losses | 0) : 0, sw = sn >= 15 ? solo.wins / sn : 0;
    const rw = g.length >= 10 ? g.filter((x) => x.win).length / g.length : 0;
    if (s.level && s.level < 50 && (sw >= 0.7 || rw >= 0.75)) out.push(['', `Maybe a smurf: level ${s.level}, ${Math.round(100 * (sw >= 0.7 ? sw : rw))}% won`]);
    const met = !p.me && p.puuid ? metIn(p.puuid) : [], with_ = met.filter((x) => x.with), vs = met.filter((x) => !x.with);
    if (met.length) out.push(['', `Seen before: ${[with_.length ? `${with_.length} with you (${with_.filter((x) => x.win).length}W ${with_.filter((x) => !x.win).length}L)` : '', vs.length ? `${vs.length} against you (you won ${vs.filter((x) => x.win).length})` : ''].filter(Boolean).join(', ')}`]);
    for (const [b, k] of (p.puuid && premade.get(p.puuid)) || []) out.push(['', `Premade with ${b.name ? b.name.split('#')[0] : champName(b.champ || b.hover) || 'a teammate'} (${k} recent games)`]);
    out.push(...moreTags(s, champ, p, on, m, met));
    return out;
  }
  // The 10 new tags (What's new 168): your record against them, ranks, a rusty or off-meta champion, the patch's tier
  // list, a counter pick, your voice room, and, from our server, a pro player's account and a top 10 on a champion
  let lockOrder = []; // champions in the order they were locked in, kept from champ select for the loading screen
  function moreTags(s, champ, p, on, m, met) {
    if (!champ) return []; // only for a player in a game, not on Profile
    const out = [], vs = met.filter((x) => !x.with), solo = s.ranked && s.ranked.RANKED_SOLO_5x5, now = solo && TIERS.includes(solo.tier) ? solo.tier : '';
    if (vs.length >= 2 && vs.every((x) => x.win === vs[0].win)) out.push(['', vs[0].win ? `You beat them ${vs.length} of ${vs.length}` : `Beat you ${vs.length} of ${vs.length}`]);
    const pro = champ && p.puuid ? proOf(p) : null;
    if (pro && pro.pro) out.push(['', `Pro player: ${pro.pro[1] ? pro.pro[1] + ' ' : ''}${pro.pro[0]}`]);
    if (pro && pro.top > 0 && pro.top <= 10) out.push(['', `Top ${pro.top} ${champName(champ)} in high elo`]);
    if (now && TIERS.indexOf(now) < 7 && (solo.leaguePoints | 0) >= 90) out.push(['', `Almost promoted: ${solo.leaguePoints | 0} LP`]);
    const last = solo && TIERS.includes(solo.previousSeasonEndTier) ? solo.previousSeasonEndTier : '';
    if (last && last !== now) out.push(['', `${cap(last)} last season`]);
    if (m && m.lastPlayTime > 0 && Date.now() - m.lastPlayTime > 90 * 864e5 && s.games && !on.length) out.push(['bad', `Rusty on ${champName(champ)}`]);
    const t = tiers(), role = POS[p.pos] ? p.pos : '';
    if (t && role) {
      const all = Object.values(t.by).reduce((n, r) => n + ((r.get(champ) || [0])[0] | 0), 0), here = (t.by[role] && t.by[role].get(champ)) || [0, 0];
      if (all >= 30 && here[0] / all < 0.05) out.push(['', 'Off-meta pick']);
      else if (here[0] >= 10 && tierOf(champ, role, t) === 'S') out.push(['good', 'Patch pick: S tier']);
    }
    const foe = role && liveList().find((x) => x.ally !== p.ally && x.pos === role), i = lockOrder.indexOf(champ);
    if (foe && i > 0 && lockOrder.indexOf(foe.champ) >= 0 && lockOrder.indexOf(foe.champ) < i) {
      const v = ((topNow(champ, role, renderGame) || {}).vs || []).find((y) => y.c === foe.champ);
      if (v && v.n >= 20 && v.w / v.n >= 0.52) out.push(['', 'Counter pick']);
    }
    if (!p.me && [...peers.values()].some((x) => x.team && x.champ && x.team === p.team && champOf(x.champ) && +champOf(x.champ).key === champ)) out.push(['good', 'On Premade voice']);
    return out;
  }
  // The overlay's tags (What's new 168): only the important ones, the first n of them in this order
  const KEY_TAGS = [/^On your avoid list/, /^Autofill/, /^First time on/, /^Millionaire/, /^Pro player/, /^One-trick/, /^Maybe a smurf/, /^(Beat you|You beat them) /, /^Premade with/, / in a row$/];
  const keyTags = (list, n) => KEY_TAGS.flatMap((re) => list.filter(([, t]) => re.test(t)).slice(0, 1)).slice(0, n).map(([k, t]) => [k, t.replace(/ \(.*$/, '').replace(/^(Maybe a smurf):.*$/, '$1')]);
  const tag = (k, text) => { const s = document.createElement('span'); s.className = 'tag'; s.dataset.k = k; s.textContent = text; return s; };
  // one player's row: champion (picked, or hovered in champ select), name (unless Riot hides it), rank, recent games and tags
  function scoutRow(p) {
    const tr = document.createElement('tr'), k = p.champ || p.hover || 0, c = champOf(k), s = !p.hidden && p.puuid ? p.data || scoutData.get(p.puuid) : null;
    tr.dataset.team = p.ally ? 'ally' : 'enemy';
    tr.toggleAttribute('data-me', !!p.me);
    tr.innerHTML = '<td><div class="who"><span class="pic0"></span><span><b></b><span class="sub"></span></span></div></td><td></td><td></td><td><div class="tags"></div></td>';
    const [who, rank, recent, tags] = tr.children;
    if (c) who.querySelector('.pic0').replaceWith(Object.assign(new Image(), { src: champImg(k), alt: '', className: 'pic0' }));
    who.querySelector('b').textContent = p.hidden ? 'Name hidden by Riot' : p.name || '—';
    who.querySelector('.sub').textContent = [POS[p.pos] || '', c ? (p.champ ? c.name : `hovering ${c.name}`) : '', p.score || '', p.best && s && s.level ? `Level ${s.level}` : ''].filter(Boolean).join(' · ');
    if (p.hidden) return tr;
    if (avoidOf(p)) tags.firstChild.append(tag('bad', 'On your avoid list'));
    if (!p.me && p.name && !p.best) tags.append(avoidBtn(p)); // in champ select and a game, not a lookup or Clash (best)
    if (!s) { rank.textContent = p.puuid && opts.scout ? 'Looking up…' : ''; return tr; }
    rankCell(rank, s.ranked.RANKED_SOLO_5x5, s.ranked.RANKED_FLEX_SR);
    if (!s.games) recent.textContent = s.games === null ? 'Match history didn’t load' : 'Looking up…';
    else {
      const g = s.games, w = g.filter((x) => x.win).length, on = g.filter((x) => x.champ === k), m = s.mastery.find((x) => x.championId === k);
      recent.textContent = g.length ? `Last ${g.length}: ${w}W ${g.length - w}L · KDA ${kda(...['k', 'd', 'a'].map((k) => g.reduce((t, x) => t + x[k], 0)))}` : 'No recent games';
      if (c) recent.append(Object.assign(document.createElement('span'), { className: 'sub', textContent: `${c.name}: ${on.length ? `${on.length} games, ${Math.round((100 * on.filter((x) => x.win).length) / on.length)}% won` : 'not in the last 20'}${m ? ` · mastery ${m.championLevel}, ${Math.round(m.championPoints / 1000)}k` : ''}` }));
      // every tag here (What's new 168): the scouting ones and Profile's, good and bad first, then plain, then the fun ones
      const all = [...tagsOf(s, k, p), ...proTags({ m: s.mastery, rk: s.ranked, lvl: s.level }, g)], seen = new Set(), order = ['good', 'bad', '', 'fun'];
      tags.firstChild.append(...all.filter(([, t]) => !seen.has(t) && seen.add(t)).sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([how, t]) => tag(how, t)));
      if (p.best && bestText(s)) recent.append(Object.assign(document.createElement('span'), { className: 'sub', textContent: bestText(s) }));
    }
    return tr;
  }

  // ---- the ready check: Accept and Decline here and on the phone remote, or accepted for you (Pregame settings) once
  // 3 of League's 12 seconds are left (What's new 233; its timer counts up 0 to 12 in whole seconds), so until then
  // your own Accept or Decline, here or in League, stands
  async function readyTick() {
    rc = await lcuGet('/lol-matchmaking/v1/ready-check');
    if (!rc || rc.state !== 'InProgress' || rc.playerResponse !== 'None' || !opts.autoAccept || accepting || rc.timer < 9) return;
    accepting = true;
    if (lcu === 'ReadyCheck' && okStatus(await lcuAsk('POST', '/lol-matchmaking/v1/ready-check/accept'))) notify('Match found: accepted it for you', true);
    accepting = false;
  }
  const answerReady = (yes) => lcuAsk('POST', `/lol-matchmaking/v1/ready-check/${yes ? 'accept' : 'decline'}`).then(() => readyTick()).then(renderGame);
  $('acceptBtn').addEventListener('click', () => answerReady(true));
  $('declineBtn').addEventListener('click', () => answerReady(false));

