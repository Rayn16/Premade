  // ---- TFT: team codes for the Team Planner (build a comp or paste anyone's code, then copy it in one click and paste
  // it there), saved comps, your TFT ranks and games from League's client, and Riot's shop odds. A team code: 02, each champion's Team Planner number in three hex digits (000 for an empty spot, 10
  // spots), then the set (TFTSet18). Riot keeps those numbers in League's game data only, so the Team Planner's
  // champions come from CommunityDragon's copy of it; Riot's TFT API would need a TFT key of its own.
  // ponytail: that list is League's client's (rcp-be-lol-game-data). TFT moves to an app of its own on November 4 (patch
  // 18.6); if the list stops following new sets after that, read it from wherever TFT's app keeps it
  const CD = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default';
  const tftView = main.querySelector('.view[data-view="tft"]');
  let tftPlan = null, tftPlanAt = -Infinity, tftPlanErr = false; // set ('TFTSet18') -> its Team Planner champions [{ id, name, cost, code, img, traits }]
  let tftPick = load('lpc-tft-pick', []), tftComps = load('lpc-tft-comps', []); // the comp being built (champion ids), and saved comps [{ n: name, c: code }]
  let tftGames = null, tftGamesAt = -Infinity, tftOdds = null; // your last 20 TFT games (tftOf), and Riot's shop odds by level
  function tftPlanSoon() {
    if (tftPlan || performance.now() - tftPlanAt < 60000) return;
    tftPlanAt = performance.now();
    fetch(`${CD}/v1/tftchampions-teamplanner.json`).then((r) => r.json()).then((j) => {
      const out = {};
      for (const [set, rows] of Object.entries(j || {})) if (/^TFTSet\d+$/.test(set) && Array.isArray(rows)) out[set] = rows.filter((c) => c && c.character_id && c.team_planner_code > 0 && c.team_planner_code < 4096)
        .map((c) => ({ id: String(c.character_id), name: String(c.display_name || tftName(c.character_id)), cost: c.tier | 0, code: c.team_planner_code | 0,
          img: c.squareIconPath ? CD + String(c.squareIconPath).replace(/^\/lol-game-data\/assets/i, '').toLowerCase() : '', traits: (Array.isArray(c.traits) ? c.traits : []).map((t) => String((t && t.name) || t)) }));
      tftPlan = out;
      if (!tftView.hidden) renderTft();
    }).catch(() => { tftPlanErr = true; if (!tftView.hidden) renderTft(); });
  }
  const tftSet = () => Object.keys(tftPlan || {}).sort((a, b) => b.slice(6) - a.slice(6))[0] || ''; // the newest set: the only one League's Team Planner takes
  const tftRows = () => (tftPlan && tftPlan[tftSet()]) || [];
  const tftCodeOf = (set, units) => '02' + units.map((c) => c.code.toString(16).padStart(3, '0')).join('') + '000'.repeat(10 - units.length) + set;
  function tftRead(text) { // a team code -> { set, units } (champions it doesn't know left out), or null. Older codes (01, two digits a champion) only say their set
    const m = /\b(0[12])([0-9a-f]{20,30})TFTSet(\d+)\b/i.exec(text || ''), w = m && (m[1] === '01' ? 2 : 3), set = m && 'TFTSet' + m[3], rows = (m && w === 3 && tftPlan && tftPlan[set]) || [], units = [];
    if (!m || m[2].length !== 10 * w) return null;
    for (let i = 0; i < m[2].length; i += w) { const n = parseInt(m[2].slice(i, i + w), 16), c = n && rows.find((r) => r.code === n); if (c && !units.includes(c)) units.push(c); }
    return { set, units };
  }
  const tftNow = () => { const set = tftSet(), units = tftPick.map((id) => tftRows().find((r) => r.id === id)).filter(Boolean); return { set, units, code: units.length ? tftCodeOf(set, units) : '' }; };
  function tftTraits(units) { // [[trait, champions with it]], most first
    const t = {};
    for (const c of units) for (const x of c.traits) t[x] = (t[x] || 0) + 1;
    return Object.entries(t).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }
  const tftLabel = (units) => tftTraits(units).slice(0, 2).map(([t, n]) => `${n} ${t}`).join(', ') || units.slice(0, 3).map((c) => c.name).join(', ');
  // a game's final board as a team code: its champions in the Team Planner by the same id, else the same name (League's
  // match history and its Team Planner don't always name a champion alike), the 10 dearest. Only this set's games.
  function tftBoardCode(x) {
    const set = tftSet(), rows = tftRows(), key = (s) => String(s).toLowerCase().replace(/[^a-z]/g, ''), units = [];
    if (!rows.length || (x.sn && 'TFTSet' + x.sn !== set)) return '';
    for (const [id] of x.units) { const c = rows.find((r) => r.id === id) || rows.find((r) => key(r.name) === key(tftName(id))); if (c && !units.includes(c)) units.push(c); }
    return units.length ? tftCodeOf(set, units.sort((a, b) => b.cost - a.cost).slice(0, 10)) : '';
  }
  async function tftCopy(code) { // League's Team Planner pastes it: TFT tab, the planner beside Play (or top right in a game), Paste
    try { await navigator.clipboard.writeText(code); notify('Team code copied. In TFT, open the Team Planner and press Paste.', true); } catch { say(`Copy this team code: ${code}`); }
  }
  const tftBtn = (textContent, onclick) => Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent, onclick });
  const tftImg = (src) => { const i = Object.assign(new Image(), { alt: '', loading: 'lazy' }); i.onerror = () => { i.style.visibility = 'hidden'; }; if (src) i.src = src; return i; }; // a picture CommunityDragon doesn't have: a blank
  function tftFace(c, onclick) { // a champion's picture in its cost's colour, as a button; traits on hover
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'tftface', title: [c.name, ...c.traits].join(' · '), onclick });
    b.dataset.cost = c.cost;
    b.setAttribute('aria-label', c.name);
    b.append(tftImg(c.img));
    return b;
  }
  const tftKeep = () => { store.set('lpc-tft-pick', JSON.stringify(tftPick)); $('tftCodeNote').textContent = ''; renderTftBuild(); };
  function tftOpen(text) { // a pasted code (or a saved comp) onto the board
    const t = tftRead(text);
    if (!text.trim()) return void ($('tftCodeNote').textContent = '');
    if (!t) return void ($('tftCodeNote').textContent = 'That isn’t a whole team code: it starts with 02 and ends with the set, like TFTSet18.');
    if (!tftPlan) return void ($('tftCodeNote').textContent = 'This set’s champions are still loading. Try again in a moment.');
    if (t.set !== tftSet()) return void ($('tftCodeNote').textContent = `That code is for Set ${t.set.slice(6)}. TFT’s Team Planner takes Set ${tftSet().slice(6)} codes.`);
    if (!t.units.length) return void ($('tftCodeNote').textContent = 'None of that code’s champions are in this set’s Team Planner.');
    tftPick = t.units.map((c) => c.id);
    tftKeep();
    $('tftCodeNote').textContent = `Opened a comp of ${t.units.length} champion${t.units.length === 1 ? '' : 's'}.`;
  }
  // a trait's colour by the breakpoint it reached (CommunityDragon's numbers, tftItems.t): bronze, silver, gold, and
  // prismatic for the top of a 4 step trait; orange for a trait of one step. Without the numbers, every trait is on
  const HEX = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z"/><path d="M12 8.5l3 1.75v3.5L12 15.5l-3-1.75v-3.5z"/></svg>';
  function tftTraitRow(name, n) {
    const bps = (tftItems && tftItems.t && tftItems.t[name]) || [], hit = bps.filter((b) => n >= b).length, b = Object.assign(document.createElement('button'), { type: 'button', className: 'tfttrait', onclick: () => { tftTrait = tftTrait === name ? '' : name; renderTftBuild(); } });
    if (!bps.length || hit) { b.dataset.on = ''; b.dataset.t = bps.length === 1 ? 'u' : hit === bps.length && bps.length > 3 ? 'p' : hit === bps.length ? 'g' : ['b', 's', 'g'][Math.max(0, hit - 1)]; }
    b.setAttribute('aria-pressed', tftTrait === name);
    b.innerHTML = HEX;
    const ps = Object.assign(document.createElement('span'), { className: 'bps' });
    ps.append(...bps.map((v, i) => Object.assign(document.createElement('span'), { textContent: v, className: i === hit - 1 ? 'cur' : n >= v ? 'hit' : '' })));
    b.append(Object.assign(document.createElement('b'), { textContent: n }), Object.assign(document.createElement('span'), { textContent: name }), ps);
    const li = document.createElement('li');
    li.append(b);
    return li;
  }
  let tftTrait = ''; // the trait whose champions the cost rows show, or '' for all
  function renderTftBuild() {
    const { units } = tftNow(), rows = tftRows(), traits = tftTraits(units), on = new Set(traits.map(([t]) => t)), all = [...new Set(rows.flatMap((c) => c.traits))];
    if (!all.includes(tftTrait)) tftTrait = '';
    for (const id of ['tftCopy', 'tftSave', 'tftClear']) $(id).disabled = !units.length;
    const now = +tftSet().slice(6);
    $('tftNewSet').hidden = !(now && ddTftSet > now);
    $('tftNewSet').textContent = `Set ${ddTftSet}’s champions aren’t out yet, so this is still Set ${now}.`;
    $('tftBoard').replaceChildren(...Array.from({ length: 10 }, (_, i) => {
      const li = document.createElement('li'), c = units[i];
      if (!c) { li.append(Object.assign(document.createElement('span'), { className: 'none' })); return li; }
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'tftslot', title: `Take ${c.name} off`, onclick: () => { tftPick = tftPick.filter((id) => id !== c.id); tftKeep(); } });
      b.dataset.cost = c.cost;
      b.append(tftImg(c.img), Object.assign(document.createElement('span'), { textContent: c.name }));
      li.append(b);
      return li;
    }));
    $('tftPool').dataset.empty = tftPlanErr && !tftPlan ? 'Couldn’t load this set’s champions. It tries again when you come back to this page.' : !tftPlan ? 'Loading this set’s champions…' : 'No Team Planner champions for this set yet.';
    $('tftPool').replaceChildren(...[1, 2, 3, 4, 5].map((k) => [k, rows.filter((c) => c.cost === k && (!tftTrait || c.traits.includes(tftTrait))).sort((a, b) => a.name.localeCompare(b.name))]).filter(([, l]) => l.length).map(([k, l]) => {
      const row = Object.assign(document.createElement('div'), { className: 'tftrow' }), faces = document.createElement('div');
      row.dataset.cost = k;
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', `${k} cost`);
      faces.append(...l.map((c) => {
        const b = tftFace(c, () => { tftPick = tftPick.includes(c.id) ? tftPick.filter((id) => id !== c.id) : tftPick.length < 10 ? [...tftPick, c.id] : tftPick; tftKeep(); if (tftPick.length === 10 && !tftPick.includes(c.id)) $('tftCodeNote').textContent = 'The Team Planner holds 10 champions.'; });
        b.setAttribute('aria-pressed', tftPick.includes(c.id));
        return b;
      }));
      row.append(Object.assign(document.createElement('b'), { textContent: k }), faces);
      return row;
    }));
    $('tftTraits').replaceChildren(...traits.map(([t, n]) => tftTraitRow(t, n)));
    $('tftOther').replaceChildren(...all.filter((t) => !on.has(t)).sort().map((t) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t, onclick: () => { tftTrait = tftTrait === t ? '' : t; renderTftBuild(); } }); b.setAttribute('aria-pressed', tftTrait === t); return b; }));
    // My comps: with champions on the board, the comps that share most of them first
    const has = (m) => ((tftRead(m.c) || {}).units || []).filter((c) => tftPick.includes(c.id)).length;
    $('tftMineBox').hidden = !tftComps.length;
    $('tftMine').replaceChildren(...(tftPick.length ? tftComps.map((m) => [m, has(m)]).sort((a, b) => b[1] - a[1]).map(([m]) => m) : tftComps).map((m) => {
      const us = (tftRead(m.c) || {}).units || [], li = document.createElement('li'), load = Object.assign(document.createElement('button'), { type: 'button', className: 'tftload', onclick: () => tftOpen(m.c) }), faces = document.createElement('span'), txt = document.createElement('span');
      load.setAttribute('aria-label', `Load ${m.n}`);
      faces.append(...us.map((c) => Object.assign(tftImg(c.img), { title: c.name })));
      us.forEach((c, i) => { faces.children[i].dataset.cost = c.cost; });
      txt.append(Object.assign(document.createElement('b'), { textContent: m.n }), Object.assign(document.createElement('small'), { textContent: tftTraits(us).slice(0, 3).map(([t, n]) => `${n} ${t}`).join(' · ') }));
      load.append(faces, txt);
      const del = Object.assign(document.createElement('button'), { type: 'button', className: 'sx', title: `Delete ${m.n}`, onclick: () => { tftComps = tftComps.filter((x) => x !== m); store.set('lpc-tft-comps', JSON.stringify(tftComps)); renderTftBuild(); } });
      del.setAttribute('aria-label', `Delete ${m.n}`);
      del.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
      li.append(load, tftBtn('Copy code', () => tftCopy(m.c)), del);
      return li;
    }));
    renderTftRoll();
    renderTftItems();
  }
  function tile(label, v) { const s = document.createElement('span'), b = document.createElement('b'); b.textContent = label; s.append(b, v); return s; } // a number with its name over it (.timers)
  // League numbers as pictures (What's new 176, the 174 look of the overlay): a win-rate ring (green from 55%, red at 45%
  // or less) with its number beside it, not in it; a block a game, newest first; a bar against the most. No text inside,
  // so the rows read the same as before, and nothing fills on load.
  function rateC(p) { return p >= 55 ? 'var(--good)' : p <= 45 ? 'var(--bad)' : 'var(--fg)'; }
  function wrRing(p) {
    const s = document.createElement('span');
    s.className = 'ring';
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5"/><circle cx="18" cy="18" r="15.5" stroke-dasharray="${((Math.max(0, Math.min(100, p)) / 100) * 97.39).toFixed(1)} 97.39" transform="rotate(-90 18 18)" style="stroke: ${rateC(p)}"/></svg>`;
    return s;
  }
  function wlBlocks(wins) { return wins.map((w) => Object.assign(document.createElement('i'), { className: w ? 'w' : '' })); }
  function hbar(pc, color) {
    const b = document.createElement('i'), f = document.createElement('i');
    b.className = 'hbar';
    b.setAttribute('aria-hidden', 'true');
    f.style.cssText = `width: ${Math.max(2, Math.min(100, pc))}%; background: ${color}`;
    b.append(f);
    return b;
  }
  async function renderTftGames() { // your TFT ranks (League's client, or as it last said) and last 20 games, from League's client
    const app = lcuOn() && client.front && lcu;
    if (app) await myRank();
    const rk = rankNow || (proMine && proMine.src === 'league' && proMine.rk) || null;
    $('tftRanks').replaceChildren(...(rk ? [['TFT', 'RANKED_TFT'], ['Double Up', 'RANKED_TFT_DOUBLE_UP'], ['Hyper Roll', 'RANKED_TFT_TURBO']].map(([n, k]) => tftCard(n, rk[k])) : []));
    if (app) await tftGamesLoad();
    const g = tftGames || [], n = g.length, top4 = g.filter((x) => x.place <= 4).length, stat = (v, label) => { const s = document.createElement('span'); s.append(Object.assign(document.createElement('b'), { textContent: v }), label); return s; };
    $('tftGamesBox').hidden = !n; // none: League's client has no TFT games (TFT has its own app since November 4), and the ranks stay
    $('h-tftgames').firstChild.nodeValue = `Your last ${n} game${n === 1 ? '' : 's'} `;
    $('tftPlaces').replaceChildren(...g.map((x) => { const li = Object.assign(document.createElement('li'), { textContent: x.place, title: `${ord(x.place)}, ${whenText(x.at)}` }); li.dataset.r = x.place === 1 ? 'first' : x.place <= 4 ? 'top' : ''; return li; }));
    $('tftForm').replaceChildren(...(n ? [stat((g.reduce((t, x) => t + x.place, 0) / n).toFixed(1), 'Average place'), stat(`${top4} of ${n}`, 'Top 4'), stat(String(g.filter((x) => x.place === 1).length), 'Firsts')] : []));
    placed('tftTraitBox', 'tftTraitRows', g.flatMap((x) => x.traits.map(([t]) => [t, x.place]))); // the traits you played (active)
    placed('tftAugBox', 'tftAugRows', g.flatMap((x) => x.augs.map((a) => [a, x.place]))); // and the augments you took
    $('tftGames').replaceChildren(...g.map(tftLi));
    tftShowAll();
    renderTftItems(); // the gold rings: items from these games
  }
  let tftAllOn = false; // Show all 20: else 6 games
  function tftShowAll() {
    const l = [...$('tftGames').children];
    l.forEach((li, i) => { li.hidden = !tftAllOn && i >= 6; });
    $('tftAll').hidden = l.length <= 6;
    $('tftAll').textContent = tftAllOn ? 'Show fewer' : `Show all ${l.length}`;
  }
  $('tftAll').addEventListener('click', () => { tftAllOn = !tftAllOn; tftShowAll(); });
  async function tftGamesLoad() { // your last 20 TFT games, from League's client at most once a minute
    if (!me0 || performance.now() - tftGamesAt <= 60000) return;
    tftGamesAt = performance.now();
    const h = await lcuGet(`/lol-match-history/v1/products/tft/${me0.puuid}/matches?begin=0&count=20`);
    if (h && Array.isArray(h.games)) { tftGames = tftOf(h.games, me0.puuid); tftSend(h.games); }
  }
  function placed(box, rows, list) { // a table of what's in two or more of [id, place], most games first: games, average place, top 4s
    const by = {};
    for (const [k, p] of list) { const v = (by[k] ||= { n: 0, p: 0, t4: 0 }); v.n++; v.p += p; v.t4 += p <= 4; }
    const top = Object.entries(by).filter(([, v]) => v.n >= 2).sort((a, b) => b[1].n - a[1].n || a[1].p / a[1].n - b[1].p / b[1].n).slice(0, 8);
    $(box).hidden = !top.length;
    $(rows).replaceChildren(...top.map(([k, v]) => { const tr = document.createElement('tr'); tr.append(...[tftName(k), v.n, (v.p / v.n).toFixed(1), pct(v.t4 / v.n)].map((s) => Object.assign(document.createElement('td'), { textContent: String(s) }))); return tr; }));
  }
  function tftOddsSoon() { // Riot's shop odds for this patch, from Data Dragon
    if (tftOdds || !ddVersion) return;
    tftOdds = [];
    fetch(`${DD}/cdn/${ddVersion}/data/en_US/tft-shop-drop-rates-data.json`).then((r) => r.json()).then((j) => { tftOdds = (j && j.data && Array.isArray(j.data.Shop) && j.data.Shop) || []; if (!tftView.hidden) renderTft(); }).catch(() => {});
  }
  // ---- the roll calculator: the chance of a champion's 2 and 3 star in the shops your gold buys. Each of a shop's 5
  // slots is a cost by Riot's odds for your level, then one of that cost's copies left at random; a copy you buy
  // leaves the pool. The gold to buy the copies you need is kept back, and each roll costs 2. Copies of other
  // champions of that cost that players hold aren't known, so it's a little hopeful.
  // ponytail: the copies of each champion by cost are Set 18's (30, 25, 18, 10 and 9, from a third-party calculator):
  // Riot's data doesn't have them, so they need a look when a set changes them
  const TFT_POOL = [0, 30, 25, 18, 10, 9];
  function tftHit(p, left, all, need, rolls) { // the chance of need more copies in rolls shops (p: the cost's odds; left of all that cost's copies are the champion's)
    if (need <= 0) return 1;
    if (rolls <= 0 || left < need || !(p > 0)) return 0;
    const d = new Array(need + 1).fill(0); // d[k]: the chance of having found k so far
    d[0] = 1;
    for (let s = 0; s < rolls * 5; s++) for (let k = need - 1; k >= 0; k--) { const m = (d[k] * p * (left - k)) / (all - k); d[k + 1] += m; d[k] -= m; }
    return d[need];
  }
  let tftRollId = '', tftLvl = 8; // the champion picked from your board (else its first), and your level
  function tftRing(p, star, text) { // a chance as a ring: silver for the 2 star, gold for the 3 star
    const s = Object.assign(document.createElement('span'), { className: 'tftring' }), v = Math.max(0, Math.min(1, p));
    s.innerHTML = `<svg viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="38" stroke="var(--soft-2)"/><circle cx="44" cy="44" r="38" stroke="${star === 3 ? 'var(--best)' : '#c3ccd1'}" stroke-dasharray="${(v * 238.76).toFixed(1)} 238.76" transform="rotate(-90 44 44)"/></svg><b></b>`;
    s.querySelector('b').textContent = text;
    s.append(`${star} star`);
    return s;
  }
  function renderTftRoll() {
    const odds = (tftOdds || []).filter((l) => l && Array.isArray(l.dropRatesByTier) && l.level >= 3 && l.level <= 10);
    $('tftRollBox').hidden = !odds.length || !tftPlan;
    if ($('tftRollBox').hidden) return;
    const lvl = odds.find((l) => l.level === tftLvl) || odds[odds.length - 1], rate = (k) => ((lvl.dropRatesByTier.find((x) => x && x.cost === k) || {}).rate || 0) / 100;
    $('tftLvls').replaceChildren(Object.assign(document.createElement('span'), { className: 'hint', textContent: 'Level' }), ...odds.map((l) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: String(l.level), onclick: () => { tftLvl = l.level; renderTftRoll(); } });
      b.setAttribute('aria-pressed', l === lvl);
      return b;
    }));
    $('tftOdds').replaceChildren(...[1, 2, 3, 4, 5].map((k) => {
      const li = document.createElement('li'), bar = document.createElement('i'), fill = document.createElement('i');
      li.dataset.cost = k;
      fill.style.transform = `scaleX(${rate(k)})`;
      bar.append(fill);
      li.append(Object.assign(document.createElement('span'), { textContent: `${k} cost` }), bar, Object.assign(document.createElement('b'), { textContent: pct(rate(k)) }));
      return li;
    }));
    const rows = tftRows(), mine = tftNow().units.filter((x) => TFT_POOL[x.cost]), c = mine.find((x) => x.id === tftRollId) || mine[0];
    $('tftRollPick').replaceChildren(...mine.map((x) => { const b = tftFace(x, () => { tftRollId = x.id; renderTftRoll(); }); b.setAttribute('aria-pressed', x === c); return b; }));
    $('tftRoll').replaceChildren();
    $('tftRollNote').textContent = '';
    if (!c) return;
    const p = rate(c.cost), num = (id, max) => Math.min(max, Math.max(0, Math.floor(+$(id).value || 0))), gold = num('tftRollGold', 999), have = num('tftRollHave', 9), took = num('tftRollTaken', TFT_POOL[c.cost]);
    const left = Math.max(0, TFT_POOL[c.cost] - have - took), all = TFT_POOL[c.cost] * rows.filter((r) => r.cost === c.cost).length - have - took;
    const go = (n) => { const need = Math.max(0, n - have), rolls = Math.floor((gold - c.cost * need) / 2); return { need, rolls, p: tftHit(p, left, all, need, rolls) }; };
    const two = go(3), three = go(9), odd = (v) => (v > 0 && v < 0.01 ? '<1%' : v < 1 && v > 0.99 ? '>99%' : pct(v));
    const why = (x, star) => (!x.need ? `You have the ${star} star.` : left < x.need ? `Not enough copies left for the ${star} star.` : x.rolls <= 0 ? `Not enough gold to roll for the ${star} star.` : !p ? `A ${c.cost} cost doesn’t show at level ${lvl.level}.` : '');
    $('tftRoll').replaceChildren(tftRing(two.p, 2, odd(two.p)), tftRing(three.p, 3, odd(three.p)));
    $('tftRollNote').textContent = [`${left} of ${TFT_POOL[c.cost]} ${c.name} left in the pool.`, ...new Set([why(two, 2), why(three, 3)])].filter(Boolean).join(' ');
  }
  for (const id of ['tftRollGold', 'tftRollHave', 'tftRollTaken']) $(id).addEventListener('input', () => renderTftRoll());

  // ---- item recipes: what each pair of components makes, from CommunityDragon's copy of TFT's game data (Data Dragon
  // has no recipes), kept in this browser for each patch: the items of two components in this set's own item list
  // (setData). The list also has the old engine's items (TFT_Item_..., Set 18 plays DA_...), which only combine with
  // each other, so the biggest family of components wins. If a pair still has two, the one Data Dragon has wins. Gold
  // rings: the items you put most on your comp's champions in your last games (tftWants).
  const TFT_PARTS = ['BFSword', 'RecurveBow', 'NeedlesslyLargeRod', 'TearOfTheGoddess', 'ChainVest', 'NegatronCloak', 'GiantsBelt', 'SparringGloves', 'Spatula', 'FryingPan']; // the game's order
  // CommunityDragon's file is big (every set's data), so it's fetched at most once a patch each time Premade starts, even
  // if it fails. It also has the set's augments, for the ratings on the augment cards: their tier comes from their icon's
  // name (grab-bag-ii.tex, missing-t2.tex: 1 silver, 2 gold, 3 prismatic; 0 if it doesn't say)
  let tftItems = load('lpc-tft-recipes', null), tftItemsFor = ''; // { v: Data Dragon's version, c: components [[id, name, icon]], r: { 'id id': [[id, name, icon]] }, a: augments [[id, name, tier]], t: trait name -> its breakpoints } (lpc-tft-items held the first version's mixed list)
  const augTierOf = (icon) => { const i = String(icon || '').toLowerCase(), m = /-t(\d)\.tex$/.exec(i) || /[_-](i{1,3})(?:_[a-z]+)?\.tex$/.exec(i) || /(\d)\.tex$/.exec(i); return m ? (m[1][0] === 'i' ? m[1].length : Math.min(3, +m[1])) : 0; };
  function tftItemsSoon() {
    if (!ddVersion || (tftItems && tftItems.v === ddVersion && tftItems.a && tftItems.t) || tftItemsFor === ddVersion) return;
    tftItemsFor = ddVersion;
    fetch('https://raw.communitydragon.org/latest/cdragon/tft/en_us.json').then((r) => r.json()).then((j) => {
      const set = Math.max(0, ...Object.keys((j && j.sets) || {}).map(Number).filter(Number.isFinite)), sd = ((j && j.setData) || []).find((d) => d && d.mutator === `TFTSet${set}`) || {};
      const list = new Set(sd.items || []), augIds = new Set(sd.augments || []), items = (Array.isArray(j && j.items) ? j.items : []).filter((x) => x && typeof x.apiName === 'string' && x.name);
      const all = items.filter((x) => list.has(x.apiName)), byId = new Map(all.map((x) => [x.apiName, x]));
      const part = (id) => byId.has(id) && !(byId.get(id).composition || []).length, it = (x) => [x.apiName, String(x.name), String(x.icon || '')], r = {}, c = new Set();
      const two = all.filter((x) => Array.isArray(x.composition) && x.composition.length === 2 && x.composition.every(part));
      const up = {}, root = (p) => (up[p] && up[p] !== p ? (up[p] = root(up[p])) : p), n = {}; // the families of components
      for (const x of two) up[root(x.composition[0])] = root(x.composition[1]);
      for (const x of two) n[root(x.composition[0])] = (n[root(x.composition[0])] || 0) + 1;
      const big = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
      for (const x of two) if (root(x.composition[0]) === big) { (r[[...x.composition].sort().join(' ')] ||= []).push(it(x)); for (const p of x.composition) c.add(p); }
      const at = (id) => { const i = TFT_PARTS.indexOf(id.replace(/^.*_/, '')); return i < 0 ? 99 : i; };
      if (!c.size) throw new Error('no recipes');
      tftItems = { v: ddVersion, c: [...c].sort((a, b) => at(a) - at(b) || a.localeCompare(b)).map((id) => it(byId.get(id))), r, a: items.filter((x) => augIds.has(x.apiName)).map((x) => [x.apiName, String(x.name), augTierOf(x.icon)]),
        t: Object.fromEntries(((((j.sets || {})[set] || {}).traits) || []).filter((x) => x && x.name).map((x) => [String(x.name), [...new Set((x.effects || []).map((e) => (e && e.minUnits) | 0).filter((v) => v > 0))].sort((a, b) => a - b)])) };
      store.set('lpc-tft-recipes', JSON.stringify(tftItems));
      if (!tftView.hidden) renderTftBuild(); // the traits' breakpoints too
      pushOverlay();
    }).catch(() => {});
  }
  const tftKey = (s) => String(s).toLowerCase().replace(/[^a-z]/g, '');
  function tftItemPic([id, name, icon]) { // Data Dragon's picture by its id, else by its name, else CommunityDragon's
    const dd = ddTft && (ddTft[id] || Object.entries(ddTft).find(([k, v]) => /item/i.test(k) && tftKey(v.name) === tftKey(name))?.[1]);
    return (dd && dd.img) || (icon ? 'https://raw.communitydragon.org/latest/game/' + icon.toLowerCase().replace(/\.(tex|dds)$/, '.png') : '');
  }
  function tftWants() { // [champion on your board, the items you put on it most in your last games (up to 3)]
    return tftNow().units.map((c) => {
      const n = {};
      for (const g of tftGames || []) for (const [id, , items] of g.units) if (id === c.id || tftKey(tftName(id)) === tftKey(c.name)) for (const i of items) n[i] = (n[i] || 0) + 1;
      return [c, Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([i]) => i)];
    }).filter(([, items]) => items.length);
  }
  let tftRecWas = null;
  function tftRecipes() { // { c: the components, g: a row for each, of what it makes with each (or null) }: { id, name, pic, want }
    if (!tftItems) return null;
    const key = [tftItems.v, !!ddTft, tftPick.join()].join('|');
    if (tftRecWas && tftRecWas.key === key && tftRecWas.games === tftGames) return tftRecWas.val;
    const want = new Set(tftWants().flatMap(([, items]) => items.flatMap((i) => [i, tftKey(tftName(i))])));
    const one = (x) => ({ id: x[0], name: x[1], pic: tftItemPic(x), want: want.has(x[0]) || want.has(tftKey(x[1])) });
    const pick = (l) => (l.length > 1 && l.find(([id, name]) => ddTft && (ddTft[id] || Object.values(ddTft).some((v) => tftKey(v.name) === tftKey(name))))) || l[0];
    const c = tftItems.c.map(one), g = tftItems.c.map(([a]) => tftItems.c.map(([b]) => { const l = tftItems.r[[a, b].sort().join(' ')]; return l ? one(pick(l)) : null; }));
    tftRecWas = { key, games: tftGames, val: { c, g } };
    return tftRecWas.val;
  }
  let tftPart = ''; // the component whose items show, else the first
  function renderTftItems() { // the 10 components; the one picked shows what it makes with each, ringed in gold if you built it in your last games
    tftItemsSoon();
    const t = tftRecipes();
    $('tftItemsBox').hidden = !t;
    if (!t) return;
    const used = new Set((tftGames || []).flatMap((g) => g.units.flatMap(([, , items]) => items.flatMap((i) => [i, tftKey(tftName(i))])))), i = Math.max(0, t.c.findIndex((x) => x.id === tftPart));
    const pic = (x) => Object.assign(tftImg(x.pic), { title: x.name });
    $('tftParts').replaceChildren(...t.c.map((x, k) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', title: x.name, onclick: () => { tftPart = x.id; renderTftItems(); } });
      b.setAttribute('aria-label', x.name);
      b.setAttribute('aria-pressed', k === i);
      b.append(pic(x));
      return b;
    }));
    $('tftMakes').setAttribute('aria-label', `What ${t.c[i].name} makes`);
    $('tftMakes').replaceChildren(...t.g[i].map((x, k) => x && [x, t.c[k]]).filter(Boolean).map(([x, w]) => {
      const li = document.createElement('li'), im = pic(x), txt = document.createElement('span'), sm = document.createElement('small');
      if (used.has(x.id) || used.has(tftKey(x.name))) im.classList.add('used');
      sm.append(pic(w), `with ${w.name}`);
      txt.append(Object.assign(document.createElement('b'), { textContent: x.name }), sm);
      li.append(im, txt);
      return li;
    }));
  }
  // over a TFT game (the Overlay page's "TFT item recipes"): the same grid, small. TFT games are known from League's client.
  // ponytail: TFT leaves League's client for an app of its own on November 3 or 4; if League's client stops seeing TFT
  // games then, this needs another way to know one's on
  function tftPlaying() { return !!(curGame && curGame.tft); }
  function tftSheet() { // for overlay.html: { c: [[name, picture]], g: [[[name, picture, wanted] or 0]] }
    if (!ddVersion) ddSoon();
    tftItemsSoon();
    const t = tftRecipes(), x = (i) => (i ? [i.name, i.pic, i.want ? 1 : 0] : 0);
    return t && { c: t.c.map(x), g: t.g.map((row) => row.map(x)) };
  }

  // ---- ratings on TFT's augment cards (the Overlay page's "How I placed with each augment"): while you pick an augment,
  // the desktop app reads the three cards off your screen (a game tells apps nothing, so it's read like the minimap) and
  // the overlay puts on each card how you placed with it in your last games. A pick is three icons in one tier's colour
  // (silver, gold or prismatic) over green name banners, at their places on a 16:9 screen (a wider or narrower one is read
  // in its middle 16:9). Tesseract (vendor/tesseract-5.1.1, Apache 2.0) reads each banner, and the name is the closest of
  // that tier's augments in CommunityDragon's list (tftItemsSoon). Nothing read leaves your PC.
  // ponytail: the places, colours and green banners are Set 18's, measured on 1280x720 videos of patches 18.3 and 18.4;
  // another set's cards, or another UI scale, need measuring again (the project's results/tft-helpers/screens/README.md)
  const AUG_X = [366, 640, 913]; // the cards' middles at 1280x720
  let augs = null, augsAt = -Infinity, augOcr = null; // reading the cards: { stop, track, g (the screen at 1280x720), box, cards: [{ px (its banner when read), name } or null] }; Tesseract
  function augTick() { // every second: in a TFT or ARAM: Mayhem game with it on, the app shares the screen Settings picks, by itself
    const want = !!client && boardOk() && ((!!opts.tftAugs && tftPlaying()) || (!!opts.mayhemAugs && mayhem()));
    if (augs && !want) augStop();
    else if (!augs && want && performance.now() - augsAt > 30000) augStart();
    if (augs) { if (!ddVersion) ddSoon(); if (augs.may) { mayNamesSoon(); mayDataSoon(); } else tftItemsSoon(); } // the augments' names, once Data Dragon says the patch
  }
  async function augStart() {
    augsAt = performance.now();
    const may = mayhem(), a = (augs = { cards: may ? [] : [null, null, null], busy: false, may, owed: 1, reads: 0 }); // owed: Mayhem picks still to come (mayOpen); a Mayhem pick's cards: 3, or 4 (Maestro)
    let s;
    try { s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: a.may ? 5 : 2 }, audio: false }); } catch (err) {
      console.warn('augment cards:', err);
      if (augs === a) augs = null; // again in 30 s
      return;
    }
    if (augs !== a) return s.getTracks().forEach((t) => t.stop());
    a.track = s.getVideoTracks()[0];
    a.g = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }).getContext('2d', { willReadFrequently: true });
    a.stop = CameraBox.watch(s, a.may ? 200 : 1000, (src, w, h) => augFrame(a, src, w, h));
    if (lcuOn()) tftGamesLoad(); // your games
  }
  function augStop() {
    const a = augs;
    augs = null;
    mayClicks(false);
    if (a.stop) a.stop();
    if (a.track) a.track.stop();
    if (augOcr) augOcr.then((w) => w.terminate()).catch(() => {});
    augOcr = null;
    pushOverlay();
  }
  const hsl = (r, g, b) => { // [hue 0-360, saturation, lightness 0-1], as Python's colorsys
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn, l = (mx + mn) / 510;
    return [!c ? 0 : (mx === r ? ((g - b) / c + 6) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4) * 60, !c ? 0 : l <= 0.5 ? c / (mx + mn) : c / (510 - mx - mn), l];
  };
  function augTier(d) { // a card's icon (90x82 at 1280x720) by the colour of its bright part: 1 silver, 2 gold, 3 prismatic, else 0
    let n = 0, sat = 0, gold = 0, prism = 0;
    for (let y = 0; y < 82; y += 2) for (let x = 0; x < 90; x += 2) {
      const i = (y * 90 + x) * 4, [h, s, l] = hsl(d[i], d[i + 1], d[i + 2]);
      if (l <= 0.55) continue;
      n++; sat += s; gold += h >= 30 && h <= 60 && s > 0.45; prism += (h >= 250 || h <= 10) && s > 0.2;
    }
    return n < 50 ? 0 : gold / n >= 0.6 ? 2 : prism / n >= 0.3 ? 3 : gold / n < 0.1 && prism / n < 0.1 && sat / n < 0.45 ? 1 : 0;
  }
  function augBanner(d) { // a card's name banner (196x34 at 1280x720): mostly dark green
    let n = 0, green = 0;
    for (let y = 0; y < 34; y += 2) for (let x = 0; x < 196; x += 2) { const i = (y * 196 + x) * 4, [h, s, l] = hsl(d[i], d[i + 1], d[i + 2]); n++; green += h >= 70 && h <= 170 && s > 0.2 && l > 0.06 && l < 0.4; }
    return green / n >= 0.7;
  }
  function augFrame(a, src, w, h) { // once a second: the cards, read again where a banner changed (a reroll, or still flying in)
    if (augs !== a) return;
    if (a.may) return mayFrame(a, src, w, h);
    const bw = Math.min(w, (h * 16) / 9), bh = (bw * 9) / 16, x0 = (w - bw) / 2, y0 = (h - bh) / 2;
    a.g.drawImage(src, x0, y0, bw, bh, 0, 0, 1280, 720);
    a.box = [x0 / w, y0 / h, bw / w, bh / h];
    const tiers = AUG_X.map((x) => augTier(a.g.getImageData(x - 45, 240, 90, 82).data)), names = AUG_X.map((x) => a.g.getImageData(x - 98, 344, 196, 34));
    const tier = tiers.every((t) => t === tiers[0]) && names.every((n) => augBanner(n.data)) ? tiers[0] : 0;
    if (!tier) { if (a.cards.some(Boolean)) { a.cards = [null, null, null]; pushOverlay(); } return; }
    const redo = [0, 1, 2].filter((i) => !a.cards[i] || augDiff(a.cards[i].px, names[i].data) > 8);
    if (a.busy || a.failed || !redo.length) return;
    a.busy = true;
    augRead(redo.map((i) => names[i])).then((texts) => {
      if (augs !== a) return;
      redo.forEach((i, k) => { a.cards[i] = { px: names[i].data, name: augMatch(texts[k], tier) }; });
      pushOverlay();
    }).catch((e) => { a.failed = true; console.warn('augment cards:', e); }).finally(() => { a.busy = false; }); // Tesseract didn't load: not again this game
  }
  const augDiff = (p, q) => { let d = 0; for (let i = 0; i < p.length; i += 4) d += Math.abs(p[i] - q[i]); return (d * 4) / p.length; }; // the red's average change
  const augCv = [196, 588].map((w) => Object.assign(document.createElement('canvas'), { width: w, height: (w * 34) / 196 }));
  async function augRead(list) { // the banners' text: their red, three times the size, dark on light and levelled 20% to 75%
    augOcr = augOcr || augLoad('7');
    const w = await augOcr, g = augCv[1].getContext('2d', { willReadFrequently: true }), out = [];
    for (const img of list) {
      augCv[0].getContext('2d').putImageData(img, 0, 0);
      g.imageSmoothingQuality = 'high';
      g.drawImage(augCv[0], 0, 0, 588, 102);
      const p = g.getImageData(0, 0, 588, 102), d = p.data;
      for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = ((204 - d[i]) * 255) / 140.25;
      g.putImageData(p, 0, 0);
      out.push((await w.recognize(augCv[1])).data.text);
    }
    return out;
  }
  function augLoad(psm, chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-.'! ") { // Tesseract and its English model, from our own site, once a game (psm: Tesseract's page mode, 7 one line, 11 lines anywhere; chars: the only ones it may read, '' any)
    const V = new URL('vendor/tesseract-5.1.1/', location.href).href;
    const lib = window.Tesseract ? Promise.resolve() : new Promise((res, rej) => document.head.append(Object.assign(document.createElement('script'), { src: V + 'tesseract.min.js', onload: res, onerror: rej })));
    return lib.then(() => window.Tesseract.createWorker('eng', 1, { workerPath: V + 'worker.min.js', corePath: V + 'tesseract-core-simd-lstm.wasm.js', langPath: V, workerBlobURL: false }))
      .then(async (w) => { await w.setParameters({ tessedit_pageseg_mode: psm, tessedit_char_whitelist: chars }); return w; });
  }
  const augKey = (s) => String(s).toLowerCase().replace(/[^a-z0-9+]/g, '');
  function lev(a, b) { // the edits from a to b
    let row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  }
  function augMatch(text, tier) { // the augment of that tier (or none) whose name is closest to what was read, if it's close
    // a lone first letter is a leaf of the card's frame, and the card font's I reads as l, 1, | or !
    const k = augKey(String(text).trim().replace(/^\S\s+(?=\S\S)/, '').replace(/\s([Il1|!]{1,3})$/, (m, g) => ' ' + 'I'.repeat(g.length)));
    let best = null, top = 0.79;
    for (const [, name, t] of (tftItems && tftItems.a) || []) {
      if (t && t !== tier) continue;
      const n = augKey(name), s = 1 - lev(k, n) / Math.max(k.length, n.length, 1);
      if (s > top) { top = s; best = name; }
    }
    return best;
  }
  function augYou(name) { // how you placed with an augment in your last games
    const k = augKey(name), ids = new Map(((tftItems && tftItems.a) || []).map(([id, n]) => [id, n])), l = (tftGames || []).filter((g) => g.augs.some((id) => augKey(ids.get(id) || tftName(id)) === k));
    if (!tftGames) return { t: 'Your games haven’t loaded', k: '' };
    if (!l.length) return { t: `Not in your last ${tftGames.length} games`, k: '' };
    const avg = l.reduce((t, g) => t + g.place, 0) / l.length;
    return { t: `Your average: ${avg.toFixed(1)} in ${l.length} game${l.length === 1 ? '' : 's'}`, k: l.length < 2 ? '' : avg <= 4 ? 'good' : 'bad' };
  }
  function tftAugCards() { // for overlay.html: where each TFT augment was read, and its result from your recent games
    if (!augs || augs.may || !augs.box || !augs.cards.some((c) => c && c.name)) return null;
    const [x0, y0, bw, bh] = augs.box;
    return augs.cards.map((c, i) => c && c.name && { x: +(x0 + (AUG_X[i] / 1280) * bw).toFixed(4), y: +(y0 + 0.73 * bh).toFixed(4), ...(tftTierOf(c.name) || augYou(c.name)) }).filter(Boolean);
  }
  function mayhemAugCards() { // ARAM: Mayhem has its own card overlay data and doesn't share TFT's ratings renderer
    if (!augs || !augs.may) return null;
    const cards = augs.cards.map((c) => ({ x: c.x, y: c.y, rr: !!c.rr, name: c.name, rarity: (mayAug(c.name) || {}).rarity, ...mayRate(c.name) }));
    if (!cards.length) return null;
    // the strongest card is the Best pick and the weakest, if it's C or D and its reroll is unused, says Reroll?: by
    // DeepScore when the cards are one rarity, else by Boost (Command Line's reroll can raise a card's rarity, and
    // DeepScore ranks within one rarity)
    const one = new Set(cards.map((c) => c.rarity)).size === 1, by = (c) => (one ? c.score : c.b), rated = cards.filter((c) => by(c) != null);
    const best = rated.reduce((b, c) => (!b || by(c) > by(b) ? c : b), null), weak = rated.reduce((w, c) => (!w || by(c) < by(w) ? c : w), null);
    const b = mayBuild(), fits = new Set(((b && b.augs) || []).map((id) => augKey((mayAug(id) || {}).name || '')));
    const mine = myPicks().map((p) => p.name), pairs = (mayData && mayData.pairs) || [];
    return cards.map((c) => {
      const k = augKey(c.name), with_ = mine.find((m) => pairs.some((p) => p.map(augKey).sort().join() === [k, augKey(m)].sort().join())); // one of DeepARAM's pairs with an augment you have
      const tags = [c === best && ['Best pick', 'best'], fits.has(k) && ['Fits your build', 'fit'], with_ && [`Goes with ${with_}`, 'pair', mayPic(with_).i], c.fresh && [`New in ${MAY_NEW_PATCH}`, 'new'],
        c === weak && c !== best && /^[CD]$/.test(c.tier) && !c.rr && ['Reroll?', 'bad']].filter(Boolean);
      const { rr, name, rarity, b: boost, fresh, ...o } = c;
      return { ...o, k: c === best ? 'good' : '', tags };
    });
  }

  // ---- TFT's numbers on the cards come from Premade players' own games: League's client has every player's augments in
  // a game it played (Riot's TFT API needs a key of its own), so each app sends its games' augments to our server once,
  // and the server adds them up in /riot/tftaug: each augment's games and places in this set's ranked and normal games
  let augSent = load('lpc-aug-sent', []);
  async function augSend(kind, g, body) { // our server's answer: 'ok'; 'later' or 'too many' (it's full for today or this hour: kept to send again); or why it refused the game
    if (!g || augSent.includes(g)) return 'ok';
    const a = await fetch(`${serverUrl}/riot/${kind}`, { method: 'POST', body: JSON.stringify({ g, ...body }) }).then((r) => (r.ok ? r.text() : 'later')).catch(() => 'later'); // plain text: no preflight
    if (a === 'later' || a === 'too many' || augSent.includes(g)) return a;
    augSent = [...augSent, g].slice(-3000);
    store.set('lpc-aug-sent', JSON.stringify(augSent));
    return a;
  }
  function tftSend(list) { // TFT games from League's client: each player's place and augments, in ranked and normal games
    for (const g of list || []) {
      const j = g && (typeof g.json === 'string' ? jsonOr(g.json) : g.json), i = j && (j.info || j), id = String(((g && g.metadata) || {}).match_id || '');
      if (i && [1090, 1100].includes(+(i.queue_id ?? i.queueId)) && Array.isArray(i.participants) && i.participants.length === 8)
        augSend('tftaug', id, { s: +i.tft_set_number || 0, ps: i.participants.map((p) => ({ p: (p && p.placement) | 0, a: (p && Array.isArray(p.augments) ? p.augments : []).map(String) })) });
    }
  }
  const augRates = {}; // 'tftaug?s=<the set of your newest TFT game>' -> { at, d: our server's answer }, asked at most every 10 minutes
  function augRatesOf(q) {
    const r = (augRates[q] ||= { at: -Infinity, d: null });
    if (performance.now() - r.at > 600000) {
      r.at = performance.now();
      fetch(`${serverUrl}/riot/${q}`).then((x) => (x.ok ? x.json() : null)).then((j) => { if (j) { r.d = j; pushOverlay(); } }).catch(() => {});
    }
    return r.d;
  }
  // a TFT augment's tier by its average place (every id with its name: the set's DA_ and old TFT_ ids, and Data Dragon's), from 20 games
  // ponytail: fixed cut-offs on the average place, tiers by share of augments if they bunch up
  const TFT_TIERS = [[3.9, 'S', 'good'], [4.2, 'A', 'good'], [4.5, 'B', ''], [4.8, 'C', 'bad'], [9, 'D', 'bad']];
  function tftTierOf(name) {
    const sn = tftGames && tftGames[0] && tftGames[0].sn, d = augRatesOf(sn ? `tftaug?s=${sn}` : 'tftaug'), k = augKey(name), ids = new Set(((tftItems && tftItems.a) || []).filter(([, n]) => augKey(n) === k).map(([id]) => id));
    let n = 0, p = 0;
    for (const [id, v] of Object.entries((d && d.a) || {})) if ((ids.has(id) || augKey(tftName(id)) === k) && Array.isArray(v)) { n += v[0] | 0; p += v[1] | 0; }
    if (n < 20) return null;
    const avg = p / n, [, t, k2] = TFT_TIERS.find(([c]) => avg <= c);
    return { t: `Tier ${t} · ${avg.toFixed(2)} average place · ${n} games`, k: k2 };
  }

