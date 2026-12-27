  // ---- your champions: nemeses and best allies, the collection, a page for each champion, and patch changes
  function champTile(c, sub, open = true) { // open: a click opens its page (your games on it)
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'champ';
    b.innerHTML = '<img alt=""><b></b><span class="sub"></span>';
    b.querySelector('img').src = champImg(c);
    b.querySelector('b').textContent = champName(c);
    b.querySelector('.sub').textContent = sub;
    if (open) b.addEventListener('click', () => openChamp(c)); else b.disabled = true;
    return b;
  }
  // Stats' rows (What's new 203): a champion square (or a friend's initial), a name over a line, and what goes on the right
  const champSq = (c) => Object.assign(new Image(), { src: champImg(c), alt: champName(c), title: champName(c), className: 'sq', loading: 'lazy' });
  const hintP = (t) => Object.assign(document.createElement('p'), { className: 'hint', textContent: t });
  function nRow(c, name, sub, wins) {
    const d = document.createElement('div'), t = document.createElement('span');
    d.className = 'nrow';
    d.append(c ? champSq(c) : Object.assign(document.createElement('span'), { className: 'sq init', textContent: String(name)[0] || '?', ariaHidden: 'true' }), t);
    t.append(Object.assign(document.createElement('b'), { textContent: name }), Object.assign(document.createElement('small'), { className: 'hint', textContent: sub }));
    if (wins) { const b = document.createElement('span'); b.className = 'blk sm'; b.setAttribute('aria-hidden', 'true'); b.append(...wlBlocks(wins)); d.append(b); }
    return d;
  }
  const wlOf = (w, n) => { const k = Math.min(16, n), ww = Math.round((k * w) / n); return [...Array(ww).fill(true), ...Array(k - ww).fill(false)]; }; // up to 16 blocks, wins first
  function renderNemeses() {
    const gs = statsGames(), n = nemeses(gs).slice(0, 5), a = allies(gs).slice(0, 5), wait = gs.length < 10 ? 'Reading your games: this fills in while League is open.' : '';
    $('nemeses').replaceChildren(...(n.length ? n.map((s) => nRow(s.c, champName(s.c), `${s.n - s.l}W ${s.l}L · ${pct((s.n - s.l) / s.n)}`, wlOf(s.n - s.l, s.n))) : [hintP(wait || 'No champion beats you most of the time.')]));
    $('allies').replaceChildren(...(a.length ? a.map((s) => nRow(s.c, champName(s.c), `${s.w}W ${s.n - s.w}L · ${pct(s.w / s.n)}`, wlOf(s.w, s.n))) : [hintP(wait || 'Not enough games with the same teammates’ champions yet.')]));
  }
  function renderCollection(g) { // on All, every champion you played (kept, with your mastery) and in all your stored games; on This season, those games' only
    ddSoon();
    const season = statsRange === 'season', all = [...new Set(Object.values(ddChamp))].sort((a, b) => a.name.localeCompare(b.name));
    const played = new Set([...(season ? [] : coll.played || []), ...g.map((x) => x.champ)]), won = new Set([...(season ? [] : coll.won || []), ...g.filter((x) => x.win).map((x) => x.champ)]);
    $('collNote').textContent = !all.length ? 'Loading the champions…' : `Played ${all.filter((c) => played.has(+c.key)).length} of ${all.length} · won with ${all.filter((c) => won.has(+c.key)).length}`;
    $('collection').replaceChildren(...all.map((c) => {
      const img = new Image(), st = won.has(+c.key) ? 'won' : played.has(+c.key) ? 'played' : 'none';
      img.src = champPic(c.id);
      img.alt = `${c.name}: ${st === 'won' ? 'won with' : st === 'played' ? 'played, not won yet' : 'not played yet'}`;
      img.title = img.alt;
      img.dataset.s = st;
      img.loading = 'lazy';
      return img;
    }));
  }
  // your games on a champion against each lane opponent's champion
  function matchups(c) {
    const st = new Map();
    for (const g of myGames()) {
      const m = g.ps[g.me], o = m.c === c && m.l ? g.ps.find((p) => p.t !== m.t && p.l === m.l) : null;
      if (o) { const s = st.get(o.c) || { c: o.c, n: 0, w: 0 }; s.n++; s.w += m.w; st.set(o.c, s); }
    }
    return [...st.values()].sort((a, b) => b.n - a.n);
  }
  function itemRow(label, ids) {
    if (!ids.length) return null;
    const row = document.createElement('div'), b = document.createElement('b'), list = document.createElement('div');
    row.className = 'itemrow';
    b.textContent = label;
    list.className = 'buys';
    list.append(...ids.map((id) => { const s = document.createElement('span'), img = new Image(), n = document.createElement('span'); s.className = 'buy wide'; img.src = itemPic(id); img.alt = ''; n.textContent = itemName(id); s.append(img, n); return s; }));
    row.append(b, list);
    return row;
  }
  let champRole = '', champElo = null; // the role picked for a champion page's high elo part ('': its most played), and its games (null: for your rank)
  function openChamp(c, role = '', e = null) { // role: the one to open its high elo part in (else the one picked before, for the same champion); e: its games
    if (!champOf(c)) return;
    if (role || +$('champDlg').dataset.c !== c) { champRole = role; champElo = e; }
    itemsSoon();
    runesSoon();
    $('champDlgPic').src = champImg(c);
    $('champDlgTitle').textContent = champName(c);
    $('champDlg').dataset.c = c;
    renderChampPage(c);
    if (!$('champDlg').open) $('champDlg').showModal();
    if (!ddItems || !runeNames) setTimeout(() => { if ($('champDlg').open && +$('champDlg').dataset.c === c) renderChampPage(c); }, 1500); // names and pictures once Data Dragon answers
  }
  $('champDlgClose').addEventListener('click', () => $('champDlg').close());
  function renderChampPage(c) {
    const g = (myHist || []).filter((x) => x.champ === c), w = g.filter((x) => x.win).length, m = myMastery.find((x) => x.championId === c), ch = champOf(c);
    const sec = (title, ...kids) => { const s = document.createElement('section'), h = document.createElement('h3'); h.className = 'ph'; h.textContent = title; s.append(h, ...kids.filter(Boolean)); return s; };
    const p = (t) => Object.assign(document.createElement('p'), { textContent: t });
    const ul = (lines) => { const l = document.createElement('ul'); l.append(...lines.map((t) => Object.assign(document.createElement('li'), { textContent: t }))); return l; };
    const out = [p(g.length ? `${g.length} game${g.length === 1 ? '' : 's'} in your last ${myHist.length}: ${w}W ${g.length - w}L (${Math.round((100 * w) / g.length)}%), KDA ${kda(...['k', 'd', 'a'].map((k) => g.reduce((t, x) => t + x[k], 0)))}.${m ? ` Mastery ${m.championLevel}, ${m.championPoints.toLocaleString('en-US')} points.` : ''}`
      : `No games on ${champName(c)} in your last ${(myHist || []).length}.${m ? ` Mastery ${m.championLevel}, ${m.championPoints.toLocaleString('en-US')} points.` : ''}`)];
    const roles = Object.keys(POS).map((r) => [r, g.filter((x) => x.lane === r)]).filter(([, l]) => l.length);
    if (roles.length) out.push(sec('By role', ul(roles.map(([r, l]) => `${POS[r]}: ${l.length} games, ${l.filter((x) => x.win).length} won`))));
    const redraw = () => { if ($('champDlg').open && +$('champDlg').dataset.c === c) renderChampPage(c); };
    const top = champElo === null ? topMineNow(c, champRole, redraw) : topNow(c, champRole, redraw, champElo), hi = top && top.elo ? topNow(c, champRole, redraw) : top;
    if (top) out.push(topSec(c, top, sec, p));
    if (hi) out.push(...topMore(c, hi, sec, p));
    const al = alikeNow(c, redraw);
    if (al && al.list.length) out.push(sec('Champions to try', p(`If you like ${champName(c)}, try these: the champions high elo ${champName(c)} players also play most.`), tryTiles(c, al)));
    const rs = myRunesOf(c, '');
    if (rs) out.push(sec('Your runes', p(`${rs.perks.slice(2).map((id) => runeName(id) || `rune ${id}`).join(', ')}${runeName(rs.perks[0]) ? ` (${runeName(rs.perks[0])} with ${runeName(rs.perks[1])})` : ''}: in ${rs.n} of your ${rs.of} games with runes on it.`)));
    const b = buildOf(c, '');
    if (b) out.push(sec(`Your build (from ${b.n} games)`, itemRow('Start', b.start), itemRow(b.timed ? 'First items, in order' : 'Usual items', b.core), itemRow('Boots', b.boots ? [b.boots] : []), itemRow('Also', b.more)));
    const sk = skillText(c);
    if (sk) out.push(sec('Skill order', p(sk)));
    const mu = matchups(c);
    if (mu.length) out.push(sec('Against your lane opponents', ul(mu.slice(0, 8).map((s) => `${champName(s.c)}: ${s.w}W ${s.n - s.w}L`))));
    const ns = Object.entries(notes).filter(([k]) => k.startsWith(c + '|'));
    out.push(sec('Your matchup notes', ...(ns.length ? ns.map(([k, v]) => {
      const row = document.createElement('p'), bb = document.createElement('b'), del = document.createElement('button');
      row.className = 'note';
      bb.textContent = `Against ${champName(+k.split('|')[1])}: `;
      del.type = 'button';
      del.className = 'btn small';
      del.textContent = 'Delete';
      del.addEventListener('click', () => { delete notes[k]; saveNotes(); renderChampPage(c); });
      row.append(bb, v, ' ', del);
      return row;
    }) : [p('None yet. Write them in champ select, under Write a matchup note.')])));
    const pd = patchDiff && ch && patchDiff.lines[ch.id];
    if (pd) out.push(sec(`Patch ${patchName(patchDiff.v)}`, pd.length ? ul(pd) : p('No changes to its base stats, cooldowns, costs or ranges.')));
    $('champDlgBody').replaceChildren(...out);
  }
  // a champion page's high elo part: its record, the most popular runes, spells, build and skill order, and the lane
  // matchups it wins and loses most (5 games or more), in a role you can change, from Emerald and Diamond's games
  // instead once our server counts them and you pick them (or they're for your rank)
  function topSec(c, top, sec, p) {
    const roles = Object.entries(top.roles).filter(([r, v]) => POS[r] && Array.isArray(v) && v[0] > 0).sort((a, b) => b[1][0] - a[1][0]);
    const field = (label, options, value, set) => {
      const sel = document.createElement('select'), l = Object.assign(document.createElement('label'), { className: 'field' });
      sel.append(...options.map(([v, t]) => new Option(t, v)));
      sel.value = value;
      sel.addEventListener('change', () => { set(sel.value); renderChampPage(c); });
      l.append(label, sel);
      return l;
    };
    const pick = Object.assign(document.createElement('div'), { className: 'toolbar' });
    if (edOn()) pick.append(field('Games from ', [['', 'Challenger and Grandmaster'], ['ed', 'Emerald and Diamond']], top.elo, (v) => { champElo = v; }));
    if (roles.length > 1) pick.append(field('Role ', roles.map(([r, [n]]) => [r, `${POS[r]} (${n} game${n === 1 ? '' : 's'})`]), top.role, (v) => { champRole = v; }));
    const role = POS[top.role] ? ` ${POS[top.role].toLowerCase()}` : '', head = [`In ${eloIn(top.elo)}`, pick.children.length && pick];
    if (!topOk(top)) return sec(...head, p(`Not enough ${eloOf(top.elo)} games with ${champName(c)}${role} counted yet: our server adds some every few minutes.`));
    const b = ddItems ? buildFrom(top.buys) : null, sk = skillsFrom(top.skills), rn = top.runes, vs = top.vs.filter((v) => v.n >= 5), wr = (v) => v.w / v.n;
    const best = vs.filter((v) => wr(v) >= 0.5).sort((x, y) => wr(y) - wr(x)).slice(0, 4), worst = vs.filter((v) => wr(v) < 0.5).sort((x, y) => wr(x) - wr(y)).slice(0, 4);
    return sec(...head,
      p(`${champName(c)}${role} won ${pct(top.w / top.n)} of ${top.n} ${eloOf(top.elo)} games${top.patch ? ` on patch ${patchName(top.patch)}` : ''}.`),
      rn && p(`Runes: ${rn.perks.slice(2, 8).map((id) => runeName(id) || `rune ${id}`).join(', ')}${runeName(rn.perks[0]) ? ` (${runeName(rn.perks[0])} with ${runeName(rn.perks[1])})` : ''}: ${pct(rn.w / rn.n)} won in ${rn.n} games.`),
      top.spells && p(`Spells: ${top.spells.map((x) => SPELLS[x] || 'a spell').join(' and ')}.`),
      b && itemRow('Start', b.start), b && itemRow('First items, in order', b.core), b && itemRow('Boots', b.boots ? [b.boots] : []), b && itemRow('Also', b.more),
      sk && p(`Skill order: start ${sk.first}, then max ${sk.max}.`),
      best.length && p(`Best against: ${best.map(vsText).join('; ')}.`), worst.length && p(`Worst against: ${worst.map(vsText).join('; ')}.`));
  }
  // and its one-tricks: the high elo players with the most games on it (3 or more), each with their own most common
  // runes, spells, first items and skill order; and pro players' latest solo queue games on it, named by Leaguepedia
  function topMore(c, top, sec, p) {
    const it = (id) => (ddItems && ddItems[id]) || {}, line = (...parts) => parts.filter(Boolean).join('. ') + '.';
    const kit = (rn, s) => [rn && `${runeName(rn[2]) || 'Their keystone'}${runeName(rn[0]) ? ` (${runeName(rn[0])} with ${runeName(rn[1])})` : ''}`, s && s.map((x) => SPELLS[x] || 'a spell').join(' and ')].filter(Boolean).join(', ');
    const row = (text, ids) => itemRow(text, ids) || p(text);
    const out = [];
    if (top.ones.length) out.push(sec('One-tricks', p(`The players with the most of these games on ${champName(c)}, and what they take.`), ...top.ones.map((o, i) => {
      const b = ddItems && o.buys.length ? buildFrom(o.buys) : null, sk = skillsFrom(o.skills);
      return row(line(`Player ${i + 1}: ${plural(o.n, 'game')}, ${pct(o.w / o.n)} won`, kit(o.rn, o.s), sk && `Start ${sk.first}, then max ${sk.max}`), b ? [...b.core, ...(b.boots ? [b.boots] : [])] : []);
    })));
    if (top.pros.length) {
      const credit = document.createElement('p');
      credit.className = 'hint';
      credit.innerHTML = 'Pro players and their teams from <a href="https://lol.fandom.com/wiki/League_of_Legends_Esports_Wiki" target="_blank" rel="noopener">Leaguepedia</a>, under <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC BY-SA</a>.';
      out.push(sec('Pro players', p(`Their latest solo queue games on ${champName(c)}, with their items in the order they bought them.`), ...top.pros.map((x) =>
        row(line(`${x.name}${x.team ? ` (${x.team})` : ''}, ${dayText(x.at)}: ${x.w ? 'won' : 'lost'}${x.o ? ` against ${champName(x.o)}` : ''}`, kit(x.rn, x.s)), [...new Set(x.b.filter(([, id]) => it(id).done || it(id).boots).map(([, id]) => id))])), credit));
    }
    return out;
  }
  // Champions to try: the champions the same high elo players play (/riot/alike: of the n players with c among the 8 they
  // have the most mastery on, how many have each other one), asked again after an hour
  const alikes = new Map(); // champion -> { at, d: { n, list: [[champion, players]] } }
  function alikeNow(c, redraw) {
    const a = alikes.get(c);
    if (riotOn && (!a || performance.now() - a.at > 3600e3)) {
      const x = { at: performance.now(), d: a ? a.d : null };
      alikes.set(c, x);
      fetch(`${serverUrl}/riot/alike?c=${c}`).then((r) => (r.ok ? r.json() : null)).then((j) => {
        if (j && Array.isArray(j.list) && j.n > 0) { x.d = { n: j.n, list: j.list.filter((v) => Array.isArray(v) && champOf(v[0]) && v[1] > 0) }; redraw(); }
      }).catch(() => {});
    }
    return a ? a.d : null;
  }
  function tryTiles(c, al, skip = []) { // the first 4 of alikeNow(c), but those in skip
    const d = document.createElement('div');
    d.className = 'picks';
    d.append(...al.list.filter(([x]) => !skip.includes(x)).slice(0, 4).map(([x, k]) => champTile(x, `${pct(k / al.n)} of ${champName(c)} players play it`)));
    return d;
  }
  // Patch changes: the champions you play most, this patch against the last, from Riot's Data Dragon (base stats,
  // and each ability's cooldown, cost, range and description), kept until the next patch (lpc-patchdiff)
  let patchDiff = load('lpc-patchdiff', null), patchBusy = false;
  if (!patchDiff || typeof patchDiff !== 'object' || !patchDiff.lines) patchDiff = null;
  function topChamps(n) { // your most played champions in your last 100 games, then your highest mastery
    const by = new Map();
    for (const x of myHist || []) by.set(x.champ, (by.get(x.champ) || 0) + 1);
    const ids = [...by].sort((a, b) => b[1] - a[1]).map(([c]) => c);
    for (const m of myMastery.slice().sort((a, b) => b.championPoints - a.championPoints)) if (!ids.includes(m.championId)) ids.push(m.championId);
    return ids.filter((c) => champOf(c)).slice(0, n);
  }
  const STATS = { hp: 'Health', hpperlevel: 'Health per level', mp: 'Mana', mpperlevel: 'Mana per level', movespeed: 'Move speed', armor: 'Armor', armorperlevel: 'Armor per level',
    spellblock: 'Magic resist', spellblockperlevel: 'Magic resist per level', attackrange: 'Attack range', hpregen: 'Health regen', hpregenperlevel: 'Health regen per level', mpregen: 'Mana regen',
    attackdamage: 'Attack damage', attackdamageperlevel: 'Attack damage per level', attackspeed: 'Attack speed', attackspeedperlevel: 'Attack speed per level' };
  function champDiff(a, b) {
    const out = [];
    for (const [k, n] of Object.entries(STATS)) if (a.stats && b.stats && a.stats[k] !== b.stats[k]) out.push(`${n} ${a.stats[k]} → ${b.stats[k]}`);
    (b.spells || []).forEach((s, i) => {
      const o = (a.spells || [])[i], nm = `${SK[i + 1]} (${s.name})`, before = out.length;
      if (!o) return;
      for (const [f, n] of [['cooldownBurn', 'cooldown'], ['costBurn', 'cost'], ['rangeBurn', 'range']]) if (o[f] !== s[f]) out.push(`${nm} ${n} ${o[f]} → ${s[f]}`);
      if (out.length === before && (o.tooltip !== s.tooltip || o.description !== s.description)) out.push(`${nm}: its description changed`);
    });
    if (a.passive && b.passive && a.passive.description !== b.passive.description) out.push(`Passive (${b.passive.name}): its description changed`);
    return out;
  }
  async function patchChanges() {
    renderPatchList();
    ddSoon();
    if (patchBusy || ddVersions.length < 2) return;
    const [now, before] = ddVersions;
    if (!patchDiff || patchDiff.v !== now || patchDiff.from !== before) patchDiff = { v: now, from: before, lines: {} };
    const todo = topChamps(8).map(champOf).filter((c) => !(c.id in patchDiff.lines));
    if (!todo.length) return;
    patchBusy = true;
    try {
      for (const c of todo) {
        const [a, b] = await Promise.all([before, now].map((v) => fetch(`${DD}/cdn/${v}/data/en_US/champion/${c.id}.json`).then((r) => r.json()).then((j) => j.data[c.id]).catch(() => null)));
        if (a && b) patchDiff.lines[c.id] = champDiff(a, b);
      }
      store.set('lpc-patchdiff', JSON.stringify(patchDiff));
    } finally { patchBusy = false; }
    renderPatchList();
  }
  function renderPatchList() { // a row a champion: its changes on one line, green better, red worse
    const champs = topChamps(8).map(champOf).filter((c) => patchDiff && c.id in patchDiff.lines);
    $('h-patch').textContent = patchDiff ? `Patch ${patchName(patchDiff.v)} for your champions` : 'Patch changes';
    $('patchList').replaceChildren(...(!champs.length ? [hintP('Comparing this patch with the last one…')] : champs.map((c) => {
      const row = nRow(+c.key, c.name, ''), lines = patchDiff.lines[c.id], sub = row.querySelector('small');
      sub.className = 'plines';
      sub.append(...(lines.length ? lines : ['No changes']).map((t) => Object.assign(document.createElement('span'), { textContent: t, className: lines.length ? patchTone(t) : 'hint' })));
      return row;
    })));
  }
  // better or worse: a lower cooldown or cost, else a higher number; '' when it can't tell (a description changed)
  function patchTone(t) {
    const m = String(t).match(/(\d[\d.]*)[^→]*→\s*(\d[\d.]*)/), a = m && +m[1], b = m && +m[2];
    return !m || a === b ? '' : (/cooldown|cost/i.test(t) ? b < a : b > a) ? 'up' : 'down';
  }
  function patchBox(c) { // a champion's changes, here and in the patch day popup
    const box = document.createElement('div'), lines = patchDiff.lines[c.id];
    box.className = 'patchchamp';
    box.innerHTML = '<div class="who"><img class="pic0" alt=""><b></b></div>';
    box.querySelector('img').src = champPic(c.id);
    box.querySelector('b').textContent = c.name;
    if (lines.length) { const ul = document.createElement('ul'); ul.append(...lines.map((t) => Object.assign(document.createElement('li'), { textContent: t }))); box.append(ul); }
    else box.append(Object.assign(document.createElement('p'), { className: 'hint', textContent: 'No changes to its base stats, cooldowns, costs or ranges.' }));
    return box;
  }

  // ---- Riot IDs, and finding a player by one through League's client (your region)
  const riotId = (s) => { const [g, t] = String(s || '').split('#').map((x) => x.trim()); return g && t ? [g, t] : null; };
  async function findPlayer(s) {
    const id = riotId(s), r = id && await lcuGet(`/lol-summoner/v1/alias/lookup?gameName=${encodeURIComponent(id[0])}&tagLine=${encodeURIComponent(id[1])}`);
    return r && typeof r.puuid === 'string' && r.puuid ? { puuid: r.puuid, name: `${id[0]}#${id[1]}` } : null;
  }
  // ---- Profile and Stats extras: a rank goal, League's warnings on rank cards, match history filters, Compare with
  // me, everyone's champions, the weekly recap, duo and party picks, the champion pool and the patch day popup
  // Rank goal: a rank to reach in a queue, for each account (lpc-goals: 'account queue' -> 'GOLD II'), and how far it
  // is: LP to go, wins at the LP you usually win (your last 30 games in that queue; else a usual 25) and games at this
  // season's win rate
  let goals = load('lpc-goals', {});
  if (!goals || typeof goals !== 'object' || Array.isArray(goals)) goals = {};
  const GOALS = [...TIERS.slice(0, 7).flatMap((t) => LADDER_DIV.map((d) => `${t} ${d}`)), 'MASTER'];
  const goalRk = (g) => { const [tier, division] = String(g).split(' '); return { tier, division }; };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  function lpUsual(a, q) {
    const l = lpOf(a).filter((e) => e.q === q).slice(-30), avg = (x) => (x.length >= 3 ? x.reduce((t, e) => t + Math.abs(e.delta), 0) / x.length : null);
    const won = avg(l.filter((e) => e.win && e.delta > 0)), lost = avg(l.filter((e) => !e.win && e.delta < 0)), up = won ?? lost ?? 25;
    return { up, down: lost ?? up, guess: won == null || lost == null };
  }
  function goalOf(p, q) {
    const g = p && goals[`${acctOf(p.n)} ${q}`], r = p && p.rk && p.rk[q];
    if (!g || !p.rk) return null;
    if (!r || !TIERS.includes(r.tier)) return { g, unranked: true };
    const to = goalRk(g), togo = ladder({ tier: to.tier, div: to.division, lp: 0 }) - ladder({ tier: r.tier, div: r.division, lp: r.leaguePoints });
    if (togo <= 0) return { g, done: true };
    const u = lpUsual(acctOf(p.n), q), n = (r.wins | 0) + (r.losses | 0), wr = n >= 10 ? r.wins / n : null, net = wr == null ? 0 : wr * u.up - (1 - wr) * u.down;
    return { g, togo, wins: Math.ceil(togo / u.up), games: net > 0 ? Math.ceil(togo / net) : null, wr, ...u };
  }
  function goalShort(p, q) { // on the rank card
    const o = goalOf(p, q), name = o && rkName(goalRk(o.g));
    return !o ? '' : o.unranked ? `Goal ${name}: after your placements` : o.done ? `Goal ${name} reached` : `Goal ${name}: ${o.togo} LP, about ${plural(o.wins, 'win')}`;
  }
  function renderGoal(p, q) { // in Stats' Ranked climb, for the account and queue shown: the LP to go, a bar from where you picked it, and about how many wins
    const sel = $('lpGoal'), o = goalOf(p, q), r = p && p.rk && p.rk[q], name = o && rkName(goalRk(o.g)), ok = r && TIERS.includes(r.tier), from = p && o && goalFrom[`${acctOf(p.n)} ${q}`];
    if (!sel.options.length) sel.append(new Option('No goal', ''), ...GOALS.map((g) => new Option(rkName(goalRk(g)), g)));
    sel.disabled = !p;
    sel.value = (p && goals[`${acctOf(p.n)} ${q}`]) || '';
    $('lpRank').textContent = [ok ? `${rkName(r)} · ${r.leaguePoints | 0} LP` : 'Unranked', name && `goal ${name}`].filter(Boolean).join(' · ');
    $('lpGoalNote').textContent = !o ? 'No goal yet' : o.unranked ? 'Goal after your placements' : o.done ? `${name} reached` : `${o.togo} LP to go`;
    const now = ok ? ladder({ tier: r.tier, div: r.division, lp: r.leaguePoints }) : 0, to = o ? ladder({ tier: goalRk(o.g).tier, div: goalRk(o.g).division, lp: 0 }) : 0;
    $('lpGoalBar').style.width = `${o && o.done ? 100 : o && o.togo && from && from[0] === o.g && to > from[1] ? Math.max(0, Math.min(100, (100 * (now - from[1])) / (to - from[1]))) : 0}%`;
    $('lpGoalWins').textContent = !o ? 'Pick one to see how far it is' : o.togo ? `About ${plural(o.wins, 'win')} at ${o.guess ? 'a usual' : 'your usual'} +${Math.round(o.up)}` : o.done ? 'Pick a higher goal' : '';
  }
  // your goal on the goal board in your room (lolShare): the first queue with one, in ladder points: where you are, the
  // goal, and where you were when you picked it (lpc-goal-from: 'account queue' -> [goal, ladder points])
  let goalFrom = load('lpc-goal-from', {});
  if (!goalFrom || typeof goalFrom !== 'object' || Array.isArray(goalFrom)) goalFrom = {};
  function goalShare() {
    for (const q of QS) {
      const k = `${myAcct()} ${q}`, g = goals[k], r = rankNow && rankNow[q], to = g && goalRk(g);
      if (!g || !r || !TIERS.includes(r.tier)) continue;
      const at = ladder({ tier: r.tier, div: r.division, lp: r.leaguePoints });
      if (!goalFrom[k] || goalFrom[k][0] !== g) { goalFrom[k] = [g, at]; store.set('lpc-goal-from', JSON.stringify(goalFrom)); }
      return { q, g, at, to: ladder({ tier: to.tier, div: to.division, lp: 0 }), from: Math.min(goalFrom[k][1], at) };
    }
    return null;
  }
  $('lpGoal').addEventListener('change', (e) => {
    const p = shownMine(), k = p && `${acctOf(p.n)} ${lpQ}`, r = p && p.rk && p.rk[lpQ];
    if (!k) return;
    if (e.target.value) goals[k] = e.target.value; else delete goals[k];
    store.set('lpc-goals', JSON.stringify(goals));
    if (e.target.value && r && TIERS.includes(r.tier)) { goalFrom[k] = [e.target.value, ladder({ tier: r.tier, div: r.division, lp: r.leaguePoints })]; store.set('lpc-goal-from', JSON.stringify(goalFrom)); } // where the bar starts
    renderRanked();
  });
  // League's client's warnings on a rank card (Riot's API doesn't have them): placement games left, days until decay
  // (Diamond and up; each ranked game banks more days), and a demotion one loss away. LP lost below 0 carries into the
  // division below; a new tier has some protection, so it says 'can'
  function rankWarns(p, q, mine) {
    const r = p && p.rk && p.rk[q], out = [];
    if (!r) return out;
    const i = TIERS.indexOf(r.tier), w = r.warnings || {}, left = r.provisionalGamesRemaining | 0, of = r.provisionalGameThreshold | 0;
    if (left > 0) out.push(['warn', '', `Placements: ${left}${of > left ? ` of ${of}` : ''} game${left === 1 ? '' : 's'} left`]);
    if (i < 0) return out;
    const days = i >= 6 && Number.isFinite(w.daysUntilDecay) && w.daysUntilDecay >= 0 ? w.daysUntilDecay - Math.floor((Date.now() - (p.at || Date.now())) / 864e5) : null; // days kept count down while League is closed
    if (days != null) out.push(['warn', w.displayDecayWarning || days <= 3 ? 'bad' : '', days > 0 ? `Decays in ${plural(days, 'day')} without a ranked game` : 'Decaying: a ranked game stops it']);
    const d = LADDER_DIV.indexOf(r.division), below = i === 7 ? 'Diamond I' : i > 7 ? '' : d > 0 ? `${cap(r.tier)} ${LADDER_DIV[d - 1]}` : i ? `${cap(TIERS[i - 1])} I` : ''; // Iron IV, Grandmaster and Challenger: none
    const lp = r.leaguePoints | 0;
    if (below && mine && lp < lpUsual(acctOf(p.n), q).down) out.push(['warn', 'bad', `${lp} LP: one loss can drop you to ${below}`]);
    else if (below && w.demotionWarning > 0) out.push(['warn', 'bad', `League warns you could drop to ${below}`]);
    return out;
  }
  // Profile's Recent games filters (What's new 203, from Stats' match history): champion, role, result, a friend on your
  // team, when, and a search by champion or by anyone's name in the game (from your games in detail, so yours only).
  // Friend (What's new 221) finds them by puuid or Riot ID in your games in detail, and by puuid in older Rift games
  // (the duo store). Filtered, every match of the games Profile has shows.
  const MF = ['mfFind', 'mfChamp', 'mfRole', 'mfRes', 'mfWith', 'mfWhen'];
  const filtering = () => MF.some((id) => $(id).value.trim());
  function matchList(g, mine) {
    if (!filtering()) return g;
    const [find, c, role, res, u, when] = MF.map((id) => $(id).value.trim()), s = find.toLowerCase(), since = !when ? 0 : +when ? Date.now() - when * 864e5 : new Date().setHours(0, 0, 0, 0);
    const has = (t) => String(t || '').toLowerCase().includes(s);
    return g.filter((x) => {
      const d = mine && deep[x.id], m = d && d.ps && d.ps[d.me], o = mine && duoX.g[x.id];
      return (!c || x.champ === +c) && (!role || x.lane === role) && (!res || x.win === (res === 'w')) && x.at >= since
        && (!u || (m ? d.ps.some((p) => p !== m && p.t === m.t && (p.u === u || 'n:' + acctOf(p.n) === u)) : !!o && o.m.some(([v]) => v === u))) && (!s || has(champName(x.champ)) || (!!d && d.ps.some((p) => has(p.n) || has(champName(p.c)))));
    });
  }
  function fillSel(sel, list, any) { // a filter's choices ([value, text]), keeping the one picked
    const key = JSON.stringify(list), v = sel.value;
    if (sel.dataset.key === key) return;
    sel.dataset.key = key;
    sel.replaceChildren(new Option(any, ''), ...list.map(([k, t]) => new Option(t, k)));
    sel.value = list.some(([k]) => String(k) === v) ? v : '';
  }
  $('matchFilter').addEventListener('input', () => { proShow = 20; renderProfile(); });
  $('matchFilter').addEventListener('submit', (e) => e.preventDefault());
  // Compare with me: a player you looked up and you, side by side: ranks, and each one's last 20 games (not TFT); and
  // your games together, from your profile's games and your games in detail
  let proCmp = false;
  function statsOf(list) {
    const g = list.filter((x) => !x.tft).slice(0, 20), rift = g.filter((x) => x.mode === 'CLASSIC' && x.len > 0), sum = (l, f) => l.reduce((t, x) => t + f(x), 0), by = {}, lanes = {};
    for (const x of g) { by[x.champ] = (by[x.champ] || 0) + 1; if (x.lane) lanes[x.lane] = (lanes[x.lane] || 0) + 1; }
    return { n: g.length, w: sum(g, (x) => +x.win), k: sum(g, (x) => x.k), d: sum(g, (x) => x.d), a: sum(g, (x) => x.a), cs: rift.length ? sum(rift, (x) => x.cs / (x.len / 60)) / rift.length : null,
      vis: rift.length ? sum(rift, (x) => x.vision) / rift.length : null, role: Object.keys(lanes).sort((a, b) => lanes[b] - lanes[a])[0] || '', top: Object.keys(by).sort((a, b) => by[b] - by[a]).slice(0, 3).map(Number) };
  }
  function together(me, them) { // { w: [games, your wins] on the same team, v: against each other }
    const out = { w: [0, 0], v: [0, 0] }, seen = new Set(), theirs = new Map(proAll(them).map((x) => [x.id, x])), add = (k, win) => { out[k][0]++; out[k][1] += +win; };
    for (const x of me.games || []) { const y = theirs.get(x.id); if (y && !x.tft) { seen.add(x.id); add(y.team === x.team ? 'w' : 'v', x.win); } }
    for (const [id, g] of Object.entries(deep)) {
      const m = g.ps && g.ps[g.me], o = m && !seen.has(+id) && (m.u === me.u || acctOf(m.n) === acctOf(me.n)) ? g.ps.find((p) => p !== m && ((them.u && p.u === them.u) || acctOf(p.n) === acctOf(them.n))) : null; // Riot's puuids aren't League's: then the name
      if (o) add(o.t === m.t ? 'w' : 'v', m.w);
    }
    return out;
  }
  function renderCmp(p) {
    const me = proOther && shownMine(), box = $('proCmpBox');
    $('proCmp').hidden = !me;
    $('proCmp').setAttribute('aria-expanded', String(!!me && proCmp));
    $('proCmp').textContent = proCmp ? 'Hide the comparison' : 'Compare with me';
    box.hidden = !me || !proCmp;
    if (box.hidden) return;
    const a = statsOf(me.games || []), b = statsOf(proAll(p)), t = together(me, p), name = (x) => x.n.split('#')[0], rk = (x, q) => { const r = x.rk && x.rk[q]; return r && TIERS.includes(r.tier) ? r : null; };
    const both = (f) => [a, b].map((s) => (s.n ? f(s) : '—')), val = (f) => [a, b].map((s) => (s.n ? f(s) : null));
    const rows = [...QS.map((q) => [QN[q], ...[me, p].map((x) => { const r = rk(x, q); return r ? `${rkName(r)} · ${r.leaguePoints | 0} LP` : x.rk ? 'Unranked' : '…'; }), ...[me, p].map((x) => rkVal(rk(x, q)))]),
      ['Plays most', ...both((s) => s.top.map(champName).join(', '))], ['Record', ...both((s) => `${s.w}W ${s.n - s.w}L · ${pct(s.w / s.n)}`), ...val((s) => s.w / s.n)],
      ['KDA', ...both((s) => `${(s.k / s.n).toFixed(1)} / ${(s.d / s.n).toFixed(1)} / ${(s.a / s.n).toFixed(1)} · ${kda(s.k, s.d, s.a)}`), ...val((s) => (s.k + s.a) / Math.max(1, s.d))],
      ['CS a minute', ...[a, b].map((s) => (s.cs == null ? '—' : s.cs.toFixed(1))), a.cs, b.cs], ['Vision a game', ...[a, b].map((s) => (s.vis == null ? '—' : s.vis.toFixed(1))), a.vis, b.vis],
      ['Main role', ...[a, b].map((s) => POS[s.role] || '—')]];
    $('cmpA').textContent = `${name(me)} (you)`;
    $('cmpB').textContent = name(p);
    const txt = [t.w[0] ? `on the same team ${t.w[1]}W ${t.w[0] - t.w[1]}L` : '', t.v[0] ? `against each other you won ${t.v[1]} of ${t.v[0]}` : ''].filter(Boolean).join('; ');
    $('cmpNote').textContent = `Your last ${plural(a.n, 'game')} and their last ${b.n}, not TFT. ${txt ? `Together: ${txt}.` : 'No games together in your recent games.'}`;
    const key = JSON.stringify(rows);
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    $('cmpRows').replaceChildren(...rows.map(([label, x, y, vx, vy]) => {
      const tr = document.createElement('tr');
      for (const v of [label, x, y]) tr.append(Object.assign(document.createElement('td'), { textContent: v }));
      if (vx != null && vy != null && vx !== vy) tr.children[vx > vy ? 1 : 2].dataset.best = '';
      return tr;
    }));
  }
  $('proCmp').addEventListener('click', () => { proCmp = !proCmp; renderCmp(shownPro()); });
  $('proMineToo').addEventListener('click', () => { const p = proOther; if (!p) return; proOther = null; saveMine(p); pickAcct(acctOf(p.n)); }); // one of yours, like a second account
  // Profile's Champions: every champion in the shown player's loaded games of this tab, growing with Show more games
  function renderProChamps(p, all, label, open) {
    const box = $('proChampBox'), by = new Map();
    for (const x of all) {
      const s = by.get(x.champ) || { n: 0, w: 0, k: 0, d: 0, a: 0, cs: 0, min: 0 };
      s.n++; s.w += +x.win; s.k += x.k; s.d += x.d; s.a += x.a;
      if (x.mode === 'CLASSIC' && x.len > 0) { s.cs += x.cs; s.min += x.len / 60; }
      by.set(x.champ, s);
    }
    const rows = [...by].filter(([c]) => c).sort((x, y) => y[1].n - x[1].n || y[1].w - x[1].w), key = JSON.stringify([p.n, ddVersion, open, rows]);
    box.hidden = !rows.length;
    $('proChampNote').textContent = `From ${plural(all.length, label + 'game')}${moreFrom(p) ? ': Show more games adds older ones' : ''}.`;
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    $('proChampRows').replaceChildren(...rows.map(([c, s]) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${open ? '<button type="button" class="who champlink">' : '<div class="who">'}<img class="pic0" alt=""><b></b>${open ? '</button>' : '</div>'}</td><td></td><td></td><td></td><td></td>`;
      tr.querySelector('img').src = champImg(c);
      tr.querySelector('b').textContent = champName(c);
      if (open) tr.querySelector('button').addEventListener('click', () => openChamp(c));
      [s.n, pct(s.w / s.n), kda(s.k, s.d, s.a), s.min ? (s.cs / s.min).toFixed(1) : '—'].forEach((v, i) => { tr.children[i + 1].textContent = v; });
      return tr;
    }));
  }
  // Weekly recap: from Monday, a card on Profile about last week (Monday to Sunday) until you close it: games, LP in
  // each queue, the best champion and the stat that improved most against the 20 games before (lpc-week: each
  // account's week closed last)
  const GAINS = [['CS a minute', (x) => x.cs / (x.len / 60), 1], ['Vision score', (x) => x.vision, 1], ['Deaths', (x) => x.d, -1], ['KDA', (x) => (x.k + x.a) / Math.max(1, x.d), 1], ['Damage a minute', (x) => x.dmg / (x.len / 60), 1]];
  let weekSeen = load('lpc-week', {});
  if (!weekSeen || typeof weekSeen !== 'object' || Array.isArray(weekSeen)) weekSeen = {};
  function weekOf(p) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // this Monday
    const end = d.getTime(), start = d.setDate(d.getDate() - 7), all = (p.games || []).filter((x) => !x.tft), g = all.filter((x) => x.at >= start && x.at < end);
    if (!g.length) return null;
    const rift = (l) => l.filter((x) => x.mode === 'CLASSIC' && x.len > 0), now = rift(g), before = rift(all.filter((x) => x.at < start)).slice(0, 20), avg = (l, f) => l.reduce((t, x) => t + f(x), 0) / l.length, by = new Map();
    for (const x of g) { const s = by.get(x.champ) || { c: x.champ, n: 0, w: 0, k: 0, d: 0, a: 0 }; s.n++; s.w += +x.win; s.k += x.k; s.d += x.d; s.a += x.a; by.set(x.champ, s); }
    const score = (s) => (s.k + s.a) / Math.max(1, s.d), best = [...by.values()].sort((x, y) => y.w - x.w || y.w / y.n - x.w / x.n || score(y) - score(x))[0];
    const up = now.length < 2 || before.length < 5 ? null : GAINS.map(([n, f, k]) => { const a = avg(now, f), b = avg(before, f); return { n, a, b, gain: b ? (k * (a - b)) / b : 0 }; }).filter((x) => x.gain > 0.05).sort((x, y) => y.gain - x.gain)[0];
    const lp = QS.map((q) => [q, lpOf(acctOf(p.n)).filter((e) => e.q === q && e.at >= start && e.at < end)]).filter(([, l]) => l.length);
    return { start, end, n: g.length, w: g.filter((x) => x.win).length, lp, best, up };
  }
  function renderWeek(p) {
    const w = p && weekOf(p), tile = (label, v) => { const s = document.createElement('span'); s.append(Object.assign(document.createElement('b'), { textContent: label }), v); return s; };
    $('weekBox').hidden = !w || weekSeen[acctOf(p.n)] >= w.start;
    if ($('weekBox').hidden) return;
    const f = (v) => (v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(1)), b = w.best;
    $('h-week').textContent = `Your week: ${dayText(w.start)} to ${dayText(w.end - 1)}`;
    $('weekTiles').replaceChildren(...[tile('Games', `${w.n}: ${w.w}W ${w.n - w.w}L`), ...w.lp.map(([q, l]) => { const d = l.reduce((t, e) => t + e.delta, 0); return tile(`${QN[q]} LP`, `${d >= 0 ? '+' : '−'}${Math.abs(d)} in ${plural(l.length, 'game')}`); }),
      tile('Best champion', `${champName(b.c)}: ${b.w}W ${b.n - b.w}L`), w.up && tile('Most improved', `${w.up.n}: ${f(w.up.a)}, from ${f(w.up.b)}`)].filter(Boolean));
  }
  $('weekOk').addEventListener('click', () => {
    const p = shownMine(), w = p && weekOf(p);
    if (w) { weekSeen[acctOf(p.n)] = w.start; store.set('lpc-week', JSON.stringify(weekSeen)); }
    $('weekBox').hidden = true;
  });
  // Duo and party picks: each teammate in 3 or more of your Summoner's Rift games in detail, your record together and
  // the champion pairs and roles that won most for you two (2 games or more); then the groups of them you played in
  const whoOf = (p) => acctOf(p.n) || p.u; // a player in League's games (deep) and Riot's (stored) alike: by Riot ID, as their puuids differ
  function duoPicks(gs = myGames()) {
    const games = gs.filter((g) => g.mode === 'CLASSIC'), mates = new Map(), team = (g) => { const m = g.ps[g.me]; return [m, g.ps.filter((p) => p !== m && p.t === m.t && whoOf(p))]; };
    for (const g of games) { const [m, ps] = team(g); for (const p of ps) { const k = whoOf(p), f = mates.get(k) || { u: k, name: p.n, l: [] }; f.l.push([m, p]); f.name = p.n || f.name; mates.set(k, f); } }
    const best = (l) => [...l.reduce((mp, [k, w]) => { const v = mp.get(k) || [0, 0]; v[0]++; v[1] += +w; return mp.set(k, v); }, new Map())].filter(([, [n]]) => n >= 2).sort((a, b) => adj(b[1][1], b[1][0], 4) - adj(a[1][1], a[1][0], 4));
    const pals = [...mates.values()].filter((f) => f.l.length >= 3 && f.name).sort((a, b) => b.l.length - a.l.length).slice(0, 6), groups = new Map();
    for (const g of games) {
      const [m, ps] = team(g), with_ = pals.filter((f) => ps.some((p) => whoOf(p) === f.u)); // in the order of most games
      if (with_.length < 2) continue;
      const k = with_.map((f) => f.u).join(' '), x = groups.get(k) || { names: with_.map((f) => f.name), l: [] };
      x.l.push(m);
      groups.set(k, x);
    }
    return { pals: pals.map((f) => ({ ...f, w: f.l.filter(([m]) => m.w).length, champs: best(f.l.map(([m, p]) => [`${m.c} ${p.c}`, m.w])).slice(0, 3), roles: best(f.l.filter(([m, p]) => m.l && p.l).map(([m, p]) => [`${m.l} ${p.l}`, m.w])).slice(0, 2) })),
      groups: [...groups.values()].filter((x) => x.l.length >= 2).sort((a, b) => b.l.length - a.l.length).slice(0, 4).map((x) => ({ ...x, w: x.l.filter((m) => m.w).length, mine: best(x.l.map((m) => [m.c, m.w]))[0] })) };
  }
  function renderDuos() { // each friend: games together, your record, and the champion pair that won most for you two
    const gs = statsGames(), d = duoPicks(gs), short = (n) => String(n).split('#')[0];
    $('duos').replaceChildren(...(d.pals.length ? d.pals.map((f) => {
      const row = nRow(null, short(f.name), `${plural(f.l.length, 'game')} together · ${pct(f.w / f.l.length)}`), bp = f.champs[0];
      if (bp) {
        const [a, b] = bp[0].split(' ').map(Number), [n, w] = bp[1], s = document.createElement('span');
        s.className = 'pair';
        s.append(Object.assign(document.createElement('small'), { className: 'hint', textContent: 'Best together' }), champSq(b), '+', champSq(a), Object.assign(document.createElement('b'), { textContent: `${w}W ${n - w}L` }));
        row.append(s);
      }
      return row;
    }) : [hintP(gs.length < 10 ? 'Reading your games: this fills in while League is open.' : 'Nobody was on your team in three of your games yet.')]));
  }
  // Champion pool: each champion in your last 100 games on Summoner's Rift, in the role you play it most: keep it (you
  // win with it: 3 games or more, pulled toward 50%), practice it (S or A tier there in high elo, but you don't win
  // with it yet) or drop it (you lose more than you win, and it isn't S or A tier either)
  function poolOf(g) {
    const by = new Map(), out = { keep: [], practice: [], drop: [] };
    for (const x of g) if (x.mode === 'CLASSIC' && champOf(x.champ)) by.set(x.champ, [...(by.get(x.champ) || []), x]);
    for (const [c, l] of by) {
      const lanes = {};
      for (const x of l) if (x.lane) lanes[x.lane] = (lanes[x.lane] || 0) + 1;
      const role = Object.keys(lanes).sort((a, b) => lanes[b] - lanes[a])[0] || usualRole(), tier = recIn(c, role)[0] >= 10 ? tierOf(c, role) : '';
      const n = l.length, w = l.filter((x) => x.win).length, s = { c, n, w, role, tier, me: adj(w, n, 6) };
      if (n >= 3 && s.me >= 0.5) out.keep.push(s);
      else if (tier === 'S' || tier === 'A') out.practice.push(s);
      else if (n >= 3) out.drop.push(s);
    }
    out.keep.sort((a, b) => b.me - a.me);
    out.practice.sort((a, b) => a.tier.localeCompare(b.tier) || b.n - a.n);
    out.drop.sort((a, b) => a.me - b.me);
    return out;
  }
  // Patch day popup: on a new patch (Data Dragon's newest version), once, what changed for the champions you play most,
  // as Patch changes in Stats has it; not in champ select or a game (then later), and not for the first patch the app
  // sees (lpc-patch-seen)
  let patchPopping = false;
  async function patchPop() {
    if (patchPopping || !lcuOn() || !lcu || /^(ReadyCheck|ChampSelect|GameStart|InProgress|Reconnect)$/.test(lcu)) return;
    patchPopping = true;
    try {
      await ddragon().catch(() => {}); // without Data Dragon: next time
      const v = patchName(ddVersions[0]), seen = store.get('lpc-patch-seen'), champs = topChamps(8).map(champOf);
      if (ddVersions.length < 2 || seen === v || !champs.length) return;
      if (!seen) return void store.set('lpc-patch-seen', v);
      await patchChanges();
      if (!patchDiff || patchDiff.v !== ddVersions[0] || champs.some((c) => !(c.id in patchDiff.lines)) || document.querySelector('dialog[open]')) return; // not all compared yet, or another window is open: next time
      store.set('lpc-patch-seen', v);
      const changed = champs.filter((c) => patchDiff.lines[c.id].length);
      if (!changed.length) return void notify(`Patch ${v} is out: no changes to your champions’ base stats, cooldowns, costs or ranges.`, true);
      $('patchDlgTitle').textContent = `Patch ${v} is out`;
      $('patchDlgNote').textContent = `What changed for the champions you play most since patch ${patchName(patchDiff.from)}, from Riot’s Data Dragon: base stats, cooldowns, costs and ranges. Riot’s patch notes have the rest.`;
      $('patchDlgList').replaceChildren(...changed.map(patchBox));
      $('patchDlg').showModal();
    } finally { patchPopping = false; }
  }
  $('patchDlgClose').addEventListener('click', () => $('patchDlg').close());
  $('patchDlgGo').addEventListener('click', () => { $('patchDlg').close(); statsTab = 'champs'; store.set('lpc-stats-tab', statsTab); view('stats'); $('h-patch').scrollIntoView(); });

  // ---- friends in the room (desktop app with League): their rank and today's LP, your record together, and Watch to
  // spectate their game. Each app shares its own League name and rank in its 'me' message (lol), unless that's off in
  // Settings, League.
  async function rankTick() { // your own rank, for your friends' cards, every 5 minutes
    if (!lcu || performance.now() - rankAt < 300000) return;
    rankAt = performance.now();
    const r = await lcuGet('/lol-ranked/v1/current-ranked-stats');
    if (r && r.queueMap) rankNow = r.queueMap;
  }
  // also your rank goal for the goal board (g, goalShare) and your games and wins in each role for Best roles (rl:
  // [games, wins] for each of ROLES, from your recent Summoner's Rift games)
  function lolShare() {
    if (!opts.shareLol || !me0 || !me0.puuid) return undefined;
    const q = rankNow && rankNow.RANKED_SOLO_5x5, today = lpOf(myAcct()).filter((e) => e.q === 'RANKED_SOLO_5x5' && new Date(e.at).toDateString() === new Date().toDateString());
    const rl = myHist && ROLES.map((r) => { const l = myHist.filter((g) => g.mode === 'CLASSIC' && g.lane === r); return [l.length, l.filter((g) => g.win).length]; });
    return { id: me0.puuid, n: me0.gameName ? `${me0.gameName}#${me0.tagLine || ''}` : '', rk: q && TIERS.includes(q.tier) ? [q.tier, q.division || '', q.leaguePoints | 0] : null, d: today.length ? today.reduce((n, e) => n + e.delta, 0) : null,
      g: goalShare(), rl };
  }
  function lolOf(v) {
    if (!v || typeof v !== 'object' || typeof v.id !== 'string' || !/^[\w-]{1,100}$/.test(v.id)) return null;
    const rk = Array.isArray(v.rk) && TIERS.includes(v.rk[0]) ? [v.rk[0], /^(I|II|III|IV)$/.test(v.rk[1]) ? v.rk[1] : '', Math.max(0, Math.min(5000, v.rk[2] | 0))] : null;
    const g = v.g && typeof v.g === 'object' && QS.includes(v.g.q) && GOALS.includes(v.g.g) && [v.g.at, v.g.to, v.g.from].every((x) => Number.isInteger(x) && x >= 0 && x <= 9999) ? { q: v.g.q, g: v.g.g, at: v.g.at, to: v.g.to, from: v.g.from } : null;
    const rl = Array.isArray(v.rl) && v.rl.length === 5 && v.rl.every((x) => Array.isArray(x) && Number.isInteger(x[0]) && Number.isInteger(x[1]) && x[1] >= 0 && x[1] <= x[0] && x[0] <= 999) ? v.rl.map((x) => [x[0], x[1]]) : null;
    return { id: v.id, n: typeof v.n === 'string' ? v.n.slice(0, 40) : '', rk, d: Number.isFinite(v.d) ? Math.max(-999, Math.min(999, Math.round(v.d))) : null, g, rl };
  }
  function lolText(p) {
    if (!p.lol) return '';
    const r = p.lol.rk, met = me0 && p.lol.id !== me0.puuid ? metIn(p.lol.id).filter((x) => x.with) : [], w = met.filter((x) => x.win).length;
    return [r ? `${cap(r[0])}${TIERS.indexOf(r[0]) < 7 && r[1] ? ' ' + r[1] : ''} · ${r[2]} LP${p.lol.d ? `, ${p.lol.d > 0 ? '+' : '−'}${Math.abs(p.lol.d)} today` : ''}` : '',
      met.length ? `With you: ${w}W ${met.length - w}L` : ''].filter(Boolean).join(' · ');
  }
  const canWatch = (p) => !!(p.lol && playing(p.st) && lcuOn() && has17() && lcu && !inGameNow());
  async function watchFriend(p) {
    if (!p.lol) return;
    const name = nameOf(p), av = await lcuAsk('POST', '/lol-spectator/v3/buddy/spectate', [p.lol.id]);
    if (okStatus(av) && av.data && Array.isArray(av.data.availableForWatching) && !av.data.availableForWatching.includes(p.lol.id)) return notify(`Riot doesn’t let anyone watch ${name}’s game right now. Some games, like custom ones, can’t be watched.`, true);
    const r = await lcuAsk('POST', '/lol-spectator/v1/spectate/launch', { allowObserveMode: 'ALL', dropInSpectateGameId: p.lol.n.split('#')[0], gameQueueType: '', puuid: p.lol.id, spectatorKey: '' });
    notify(okStatus(r) ? `League is opening ${name}’s game. Spectating runs a few minutes behind.` : `League couldn’t open ${name}’s game.`, true);
  }

