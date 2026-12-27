  // ---- Data Dragon's items and runes, for builds, item sets, the item timeline and rune names
  let ddItems = null, ddItemsAt = -Infinity, runeNames = null, runeNamesAt = -Infinity, runeTrees = [], runeIdx = {}, runeDesc = {}, shardOf = {}; // runeTrees, runeIdx: Data Dragon's rune trees and each rune's tree and row, for champ select's rune editor
  // and for what to buy next: st (its armor, magic resist, attack damage and ability power), pen (armor or magic
  // penetration: 'ar' or 'mr') and gw (it gives Grievous Wounds)
  function itemsSoon() { // id -> { name, gold, done (a finished item), boots, use (a consumable or trinket), trinket, rift (in the Rift's shop), from (its parts), ah, uh, sh (ability, ultimate and summoner spell haste), st, pen, gw }
    if (ddItems || !ddVersion || performance.now() - ddItemsAt < 60000) return;
    ddItemsAt = performance.now();
    fetch(`${DD}/cdn/${ddVersion}/data/en_US/item.json`).then((r) => r.json()).then((j) => {
      ddItems = Object.fromEntries(Object.entries(j.data).map(([id, it]) => {
        const tags = it.tags || [], gold = +(it.gold && it.gold.total) || 0, boots = tags.includes('Boots') && gold > 300, s = it.stats || {};
        const d = String(it.description || ''), text = (t) => t.replace(/<[^>]+>/g, ' '), num = (t, re) => +((re.exec(text(t)) || [])[1] || 0), stats = (/<stats>([\s\S]*?)<\/stats>/.exec(d) || [])[1] || '';
        return [id, { name: String(it.name || ''), gold, boots, trinket: tags.includes('Trinket'), use: tags.includes('Consumable') || tags.includes('Trinket'), done: !(it.into && it.into.length) && gold >= 2000 && !boots,
          rift: !!(it.maps && it.maps['11']) && it.inStore !== false && !it.requiredAlly && !it.requiredChampion, from: (it.from || []).map(Number),
          ah: num(stats, /(\d+)\s+Ability Haste/), uh: num(d, /(\d+)\s+Ultimate Ability Haste/), sh: num(d, /(\d+)\s+Summoner Spell Haste/), // haste, for enemy timers
          st: { ar: +s.FlatArmorMod || 0, mr: +s.FlatSpellBlockMod || 0, ad: +s.FlatPhysicalDamageMod || 0, ap: +s.FlatMagicDamageMod || 0 }, ms: +s.FlatMovementSpeedMod || 0, // ms: boots' and items' move speed, for the gank clock
          pen: tags.includes('ArmorPenetration') ? 'ar' : tags.includes('MagicPenetration') ? 'mr' : '', gw: /Grievous Wounds/i.test(d) }];
      }));
      for (const it of Object.values(ddItems)) if (!it.boots && it.from.some((f) => ddItems[f] && ddItems[f].boots)) it.boots = true; // tier 3 boots, tagged or not
      itemGold = Object.fromEntries(Object.entries(ddItems).map(([id, it]) => [id, it.gold]));
    }).catch(() => {});
  }
  function runesSoon() {
    if (runeNames || !ddVersion || performance.now() - runeNamesAt < 60000) return;
    runeNamesAt = performance.now();
    fetch(`${DD}/cdn/${ddVersion}/data/en_US/runesReforged.json`).then((r) => r.json()).then((trees) => {
      const out = {};
      for (const t of trees) { out[t.id] = t.name; for (const s of t.slots || []) for (const r of s.runes || []) { out[r.id] = r.name; runeDesc[r.id] = String(r.shortDesc || '').replace(/<[^>]*>/g, ''); } }
      for (const t of trees) (t.slots || []).forEach((row, i) => { for (const r of row.runes || []) runeIdx[r.id] = { tree: t.id, row: i }; });
      runeTrees = trees.filter((t) => t && Array.isArray(t.slots));
      runeNames = out;
    }).catch(() => {});
    fetch(`${CD}/v1/perks.json`).then((r) => r.json()).then((l) => { // the stat shards' icons and stats, from League's game data
      for (const x of Array.isArray(l) ? l : []) if (x && x.id >= 5000 && x.id < 5100 && typeof x.iconPath === 'string') shardOf[x.id] = { icon: CD + x.iconPath.replace(/^\/lol-game-data\/assets/, '').toLowerCase(), desc: String(x.shortDesc || '').replace(/<[^>]*>/g, '') };
      if (cs) renderGame();
    }).catch(() => {});
  }
  const runeName = (id) => (runeNames && runeNames[id]) || '';
  const itemPic = (id) => (ddVersion ? `${DD}/cdn/${ddVersion}/img/item/${id}.png` : '');
  const itemName = (id) => (ddItems && ddItems[id] && ddItems[id].name) || `Item ${id}`;

  // ---- your own runes, build and skill order on a champion
  // your usual rune page: the six runes you took together most often, in that role when you have two games there
  function myRunesOf(champ, pos) {
    const on = (myHist || []).filter((g) => g.champ === champ && g.perks), there = pos ? on.filter((g) => g.lane === pos) : [], use = there.length >= 2 ? there : on;
    const n = new Map();
    for (const g of use) { const k = g.perks.join(','); n.set(k, (n.get(k) || 0) + 1); }
    const [k, c] = [...n].sort((a, b) => b[1] - a[1])[0] || [];
    return k ? { perks: k.split(',').map(Number), n: c, of: use.length } : null;
  }
  // your build: what you buy before 1:30, your first three finished items in your usual order, your boots and the
  // other items you finish most, from your Summoner's Rift games' timelines (in that role when you have three games
  // there); without timelines, from the items you ended your games with
  function buildOf(champ, pos) {
    if (!ddItems) return null;
    const all = myGames().filter((g) => g.ps[g.me].c === champ && g.tl && g.tl.buys.length);
    const there = pos ? all.filter((g) => g.ps[g.me].l === pos) : [], games = (there.length >= 3 ? there : all).sort((a, b) => b.at - a.at).slice(0, 20);
    const finals = games.length ? [] : (myHist || []).filter((g) => g.champ === champ && g.mode === 'CLASSIC' && g.items.length);
    if (!games.length && !finals.length) return null;
    return { n: games.length || finals.length, timed: games.length > 0, ...buildFrom(games.map((g) => g.tl.buys), finals.map((g) => g.items)) };
  }
  // a build from games' buys ([seconds, item id], in order) or, without them, the items games ended with: the most
  // common start, the three finished items bought most (in their usual order), boots, and the next six
  function buildFrom(buys, finals = []) {
    const it = (id) => ddItems[id] || {}, count = new Map(), order = new Map(), starts = new Map(), boots = new Map(), add = (m, k, v = 1) => m.set(k, (m.get(k) || 0) + v);
    for (const b of buys) {
      const start = b.filter(([t, id]) => t <= 90 && !it(id).done && !it(id).trinket).map(([, id]) => id).sort((x, y) => x - y);
      if (start.length) add(starts, start.join(','));
      [...new Set(b.filter(([, id]) => it(id).done).map(([, id]) => id))].forEach((id, i) => { add(count, id); add(order, id, i); });
      const bt = b.map(([, id]) => id).filter((id) => it(id).boots).pop(); // the last boots: tier 2 or 3
      if (bt) add(boots, bt);
    }
    for (const items of finals) items.forEach((id, i) => { if (it(id).done) { add(count, id); add(order, id, i); } else if (it(id).boots) add(boots, id); });
    const avg = (id) => order.get(id) / count.get(id), top = [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || avg(a) - avg(b));
    const best = (m) => ([...m].sort((a, b) => b[1] - a[1])[0] || [])[0];
    return { start: best(starts) ? best(starts).split(',').map(Number) : [], core: top.slice(0, 3).sort((a, b) => avg(a) - avg(b)), boots: best(boots) || 0, more: top.slice(3, 9) };
  }
  // the most popular build (topMine: your rank's games, else high elo) and yours as an item set in League's shop ("LPC
  // <champion>", Summoner's Rift), over the one this app made before, once you lock in
  let buildNote = '', itemsFor = '';
  async function setItems(champ, pos) {
    if (itemsFor === `${champ}/${pos}`) return;
    itemsFor = `${champ}/${pos}`;
    buildNote = '';
    if (!opts.itemSet || !has17() || !me0 || !me0.summonerId || mapNow() !== 11) return;
    itemsSoon();
    const top = await topMine(champ, pos);
    for (let i = 0; i < 10 && !ddItems; i++) await sleep(500);
    const b = buildOf(champ, pos), t = topOk(top) && ddItems ? buildFrom(top.buys) : null, name = champName(champ);
    if (!b && !(t && t.core.length) && !myBuild(champ, pos)) { buildNote = ddItems ? `No build of yours on ${name} yet: it comes from your games on it.` : ''; return renderGame(); }
    const block = (type, ids) => ({ type, hideIfSummonerSpell: '', showIfSummonerSpell: '', items: ids.map((id) => ({ id: String(id), count: 1 })) });
    const mb = myBuild(champ, pos), E = top && eloIn(top.elo, true), blocks = [...(mb ? [block('Your build, as you changed it', mb)] : []), ...(t && t.core.length ? [t.start.length && block(`${E} start`, t.start), block(`${E} first items, in order`, t.core), t.boots && block(`${E} boots`, [t.boots]), t.more.length && block(`${E} also build`, t.more)] : []),
      ...(b ? [b.start.length && block('Your start', b.start), b.core.length && block(b.timed ? 'Your first items, in order' : 'Your usual items', b.core), b.boots && block('Your boots', [b.boots]), b.more.length && block('You also build', b.more)] : [])].filter(Boolean);
    const set = { uid: `lpc-${champ}`, title: `LPC ${name}`.slice(0, 25), mode: 'any', map: 'any', type: 'custom', sortrank: 0, startedFrom: 'blank', associatedChampions: [champ], associatedMaps: [11], blocks, preferredItemSlots: [] };
    const path = `/lol-item-sets/v1/item-sets/${me0.summonerId}/sets`, cur = await lcuGet(path);
    const r = cur && Array.isArray(cur.itemSets) ? await lcuAsk('PUT', path, { accountId: cur.accountId, timestamp: Date.now(), itemSets: [...cur.itemSets.filter((s) => s && s.uid !== set.uid), set] }) : { status: 0 };
    buildNote = !okStatus(r) ? 'Couldn’t add the build to League’s shop.' : !(t && t.core.length) ? `Items: your build on ${name} from ${b.n} of your games is in League’s shop as “${set.title}”.`
      : `Items: the ${eloIn(top.elo)} build on ${name} (from ${top.kept} games)${b ? ` and yours (from ${b.n} of your games) are` : ' is'} in League’s shop as “${set.title}”.`;
    renderGame();
  }
  // ---- the build you can change (What's new 47): the whole build what to buy next goes by, on the Pregame page once
  // you've a champion and on the Game page in a game, with why Premade picked it: the most popular build at your rank
  // (buildFrom over topMineNow's games, with how many games had each item and what the games with all three first
  // items won), else your own usual build. Move items up and down, take them out or add others; your build is kept for
  // that champion and role (lpc-builds: { "champion/role": [item ids] }) and then what to buy next (the overlay, the
  // coach and League's shop item set) goes by it, in your order.
  let myBuilds = load('lpc-builds', {});
  if (!myBuilds || typeof myBuilds !== 'object' || Array.isArray(myBuilds)) myBuilds = {};
  const buildKey = (c, pos) => `${c}/${pos || ''}`;
  const myBuild = (c, pos) => { const l = myBuilds[buildKey(c, pos)]; return Array.isArray(l) && l.length ? l.filter(Number.isInteger) : null; };
  // Premade's build for a champion and role: { ids, why, of (item -> how many games had it), n (games) } or null
  function pickedBuild(c, pos, redraw) {
    if (!ddItems || !c) return null;
    const may = mayItems(c);
    if (may) return { ids: may, of: new Map(), n: 0, title: 'DeepARAM’s Mayhem build', why: `From DeepARAM, patch ${mayData.patch}: the items in the order ARAM: Mayhem players buy them on ${champName(c)}.` };
    const top = topMineNow(c, pos, redraw), name = champName(c);
    if (topOk(top)) {
      const b = buildFrom(top.buys), ids = [...b.core, b.boots, ...b.more].filter(Boolean), of = new Map();
      for (const s of top.buys) for (const id of new Set(s.map(([, x]) => x))) of.set(id, (of.get(id) || 0) + 1);
      const with3 = (top.bw || []).filter((w, i) => b.core.length && b.core.every((x) => top.buys[i].some(([, y]) => y === x))), won = with3.filter(Boolean).length;
      return { ids, of, n: top.buys.length, why: `Premade’s build: what ${eloIn(top.elo)} players buy on ${name}${POS[top.role] ? ' ' + POS[top.role].toLowerCase() : ''} (${top.buys.length} games${top.patch ? ' this patch' : ''}, counted from Riot’s games). The three items they finish first most, in their usual order, then their boots and what they build after.${with3.length >= 5 ? ` Games with all three first items: won ${pct(won / with3.length)} of ${with3.length}.` : ''}` };
    }
    const b = buildOf(c, pos);
    return b ? { ids: [...b.core, b.boots, ...b.more].filter(Boolean), of: new Map(), n: 0, why: `Your own usual build on ${name}, from ${b.n} of your games: not enough games at your rank yet.` } : null;
  }
  // the next item of a build you haven't got: boots only when you've none, or they're an upgrade of yours
  function nextOf(ids, have) {
    const it = (id) => (ddItems && ddItems[id]) || {}, shod = [...have].some((id) => it(id).boots);
    return ids.find((id) => ddItems[id] && !have.has(id) && !(shod && it(id).boots && !it(id).from.some((f) => have.has(f)))) || 0;
  }
  const buildWas = new WeakMap();
  function renderBuild(box, c, pos, base) { // base: the build to start from instead of Premade's (the Game page's, What's new 239)
    itemsSoon();
    const picked = pickedBuild(c, pos, renderGame), mineB = c ? myBuild(c, pos) : null, ids = mineB || base || (picked && picked.ids) || [];
    box.hidden = !ids.length;
    if (box.hidden) return;
    const m = league && meIn(), have = owned(m && +(champOf(m.champ) || {}).key === c ? m.items : []), next = nextOf(ids, have);
    const key = JSON.stringify([c, pos, ids, [...have], next, picked && picked.why]);
    if (buildWas.get(box) === key) return;
    buildWas.set(box, key);
    box.dataset.c = c;
    box.dataset.pos = pos || '';
    box.dataset.base = base ? base.join() : '';
    box.querySelector('h3').textContent = `${mineB ? 'Your build' : (picked && picked.title) || 'Premade’s build'} on ${champName(c)}`;
    box.querySelector('.bwhy').textContent = mineB ? `You changed this build, so what to buy next goes by it, in this order.${picked ? ' Premade’s is a click away.' : ''}` : picked ? picked.why : '';
    box.querySelector('.breset').hidden = !mineB;
    box.querySelector('.blist').replaceChildren(...ids.map((id, i) => {
      const li = document.createElement('li'), img = Object.assign(new Image(), { src: itemPic(id), alt: '' }), name = document.createElement('span'), sub = document.createElement('span');
      name.textContent = itemName(id);
      sub.className = 'sub';
      name.append(sub);
      const n = picked && picked.n && picked.of.get(id);
      sub.textContent = [have.has(id) ? 'You have it' : id === next ? 'Next' : '', n ? `in ${pct(n / picked.n)} of games` : mineB && !(picked && picked.ids.includes(id)) ? 'you added it' : ''].filter(Boolean).join(' · ');
      li.dataset.k = have.has(id) ? 'have' : id === next ? 'next' : '';
      const btn = (t, label, f) => Object.assign(document.createElement('button'), { type: 'button', className: 'btn small', textContent: t, ariaLabel: `${label} ${itemName(id)}`, onclick: f });
      li.append(img, name, btn('↑', 'Move up', () => editBuild(box, (l) => { if (i) l.splice(i - 1, 0, l.splice(i, 1)[0]); })),
        btn('↓', 'Move down', () => editBuild(box, (l) => { if (i < l.length - 1) l.splice(i + 1, 0, l.splice(i, 1)[0]); })), btn('✕', 'Take out', () => editBuild(box, (l) => l.splice(i, 1))));
      return li;
    }));
  }
  function editBuild(box, f) {
    const c = +box.dataset.c, pos = box.dataset.pos, picked = pickedBuild(c, pos, renderGame), base = box.dataset.base ? box.dataset.base.split(',').map(Number) : null;
    const l = [...(myBuild(c, pos) || base || (picked && picked.ids) || [])];
    f(l);
    myBuilds[buildKey(c, pos)] = l.slice(0, 12);
    store.set('lpc-builds', JSON.stringify(myBuilds));
    if (itemsFor === buildKey(c, pos)) { itemsFor = ''; setItems(c, pos); } // League's shop item set too
    if (league) { buyVer = { room: league.room, v: 'mine' }; pushOverlay(); } // in a game, What to buy goes by it from now (What's new 239)
    renderGame();
  }
  for (const box of document.querySelectorAll('.buildbox')) {
    const input = box.querySelector('input');
    box.querySelector('.badd').addEventListener('submit', (e) => {
      e.preventDefault();
      const v = input.value.trim().toLowerCase(), hit = ddItems && Object.entries(ddItems).find(([, it]) => (it.done || it.boots) && it.rift && it.name.toLowerCase() === v);
      if (!hit) return notify('Pick an item from the list.', true);
      input.value = '';
      editBuild(box, (l) => { if (!l.includes(+hit[0])) l.push(+hit[0]); });
    });
    input.addEventListener('focus', () => { // the Rift's finished items and boots, once
      const dl = $('itemList');
      if (ddItems && !dl.children.length) dl.append(...[...new Set(Object.values(ddItems).filter((it) => (it.done || it.boots) && it.rift && it.name).map((it) => it.name))].sort().map((n) => Object.assign(document.createElement('option'), { value: n })));
    });
    box.querySelector('.breset').addEventListener('click', () => {
      const c = +box.dataset.c, pos = box.dataset.pos;
      delete myBuilds[buildKey(c, pos)];
      store.set('lpc-builds', JSON.stringify(myBuilds));
      if (itemsFor === buildKey(c, pos)) { itemsFor = ''; setItems(c, pos); }
      renderGame();
    });
  }
  // The Game page in a game (What's new 239): the build you're on, drawn like Item build beside the rank board but page
  // sized, in the version picked here or on the overlay (one choice for both): picked and won, start, core, boots, later
  // and skills, items you have dimmed, the next one with a bar your gold fills (a ring once you can buy it) and, on Vs
  // their team, the faces of the enemies an item moved up for; hover an item for why. Change it opens your build below
  // (#liveBuild, starting from the build shown). Before the game starts, and where What to buy has no build (not on
  // Summoner's Rift or in Mayhem), #liveBuild shows as before.
  const VERS = { wr: 'Best win rate', team: 'Vs their team', mine: 'Yours' };
  let ibEdit = false, ibWas = '';
  function renderItems(c, pos, b) { // b: buildNow()
    const box = $('liveItems'), ed = $('liveBuild');
    box.hidden = !b;
    ed.classList.toggle('edit', !!b);
    if (!b) return renderBuild(ed, c, pos);
    renderBuild(ed, c, pos, [...b.core, ...(b.boots ? [b.boots] : []), ...b.later].map((x) => x.id));
    if (!ibEdit) ed.hidden = true;
    const chg = box.querySelector('.ibchg');
    chg.textContent = ibEdit ? 'Done' : 'Change it';
    chg.setAttribute('aria-expanded', String(ibEdit));
    const m = meIn(), g = league.me && league.me.gold, gold = Number.isFinite(g) ? Math.floor(g) : null, left = leftOf(b.next, owned(m.items)), can = gold !== null && gold >= left;
    const key = JSON.stringify([b, can, gold !== null]);
    if (key !== ibWas) {
      ibWas = key;
      box.querySelector('.ibchamp').src = champImg(m.champ);
      box.querySelector('.vpills').replaceChildren(...(b.vers.length > 1 ? b.vers : []).map((v) => {
        const x = mk('button', 'vpill', VERS[v]);
        x.type = 'button';
        x.dataset.v = v;
        x.setAttribute('aria-pressed', String(v === b.ver));
        return x;
      }));
      const rate = [];
      for (const [v, w, cls] of [[b.picked, 'picked', ''], [b.won, 'won', ' won']]) {
        if (!Number.isFinite(v)) continue;
        const d = mk('div'), t = mk('span'), track = mk('span', 'ibtrack' + cls), fill = mk('i');
        t.append(mk('b', '', `${Math.round(v * 100)}%`), ` ${w}`);
        fill.style.width = `${Math.round(v * 100)}%`;
        track.append(fill);
        d.append(t, track);
        rate.push(d);
      }
      if (b.vs) { const d = mk('div', 'ibvs', 'vs'); d.append(img(b.vs)); rate.push(d); }
      box.querySelector('.ibrate').replaceChildren(...rate);
      const tile = (x) => {
        const d = mk('div', `ibit${x.have ? ' have' : ''}${x.id === b.next ? ' next' : ''}${x.id === b.next && can ? ' can' : ''}`);
        d.title = x.why;
        d.append(img(x.pic));
        if (x.id === b.next && gold !== null) { const bar = mk('span', 'ibbar'); bar.append(mk('i')); d.append(bar); }
        d.append(mk('span', '', x.name));
        if (x.id === b.next && gold !== null) d.append(mk('small'));
        if (x.faces.length) { const f = mk('span', 'ibfaces'); f.append(...x.faces.slice(0, 2).map((src) => img(src))); d.append(f); }
        return d;
      };
      const sec = (name, parts) => { const d = mk('div', 'ibsec'), r = mk('div', 'ibrow'); r.append(...parts); d.append(mk('span', '', name), r); return d; };
      const order = (l, f) => l.flatMap((x, i) => (i ? [mk('span', 'gt', '›'), f(x)] : [f(x)])), skill = (k) => mk('span', 'ibkey', String(k).slice(0, 1));
      const items = mk('div'), skills = mk('div');
      if (b.start.length || b.pots) items.append(sec('Start', [...b.start.map(tile), ...(b.pots ? [mk('span', 'ibpots', `+${b.pots} potion${b.pots === 1 ? '' : 's'}`)] : [])]));
      if (b.core.length) items.append(sec('Core, in order', order(b.core, tile)));
      if (b.boots) items.append(sec('Boots', [tile(b.boots)]));
      if (b.later.length) items.append(sec('Later', b.later.map(tile)));
      if (b.lv.length) skills.append(sec('Levels 1 to 3', b.lv.slice(0, 3).map(skill)));
      if (b.max.length) skills.append(sec('Skill order', order(b.max.slice(0, 3), skill)));
      box.querySelector('.ibgrid').replaceChildren(...[items, skills].filter((x) => x.childElementCount));
    }
    const fill = box.querySelector('.ibit.next .ibbar > i');
    if (fill) {
      fill.style.width = `${(left ? Math.min(1, gold / left) : 1) * 100}%`;
      box.querySelector('.ibit.next small').textContent = can ? 'You can buy it now' : `${(left - gold).toLocaleString('en-US')} gold to go`;
    }
  }
  $('liveItems').addEventListener('click', (e) => {
    const v = e.target.closest('.vpill');
    if (v && league) { buyVer = { room: league.room, v: v.dataset.v }; pushOverlay(); renderGame(); } // the overlay's strip and panel follow
    if (e.target.closest('.ibchg')) { ibEdit = !ibEdit; renderGame(); }
  });
  // Below the build (What's new 239): your lane, the tips the overlay shows while you're dead with high elo's numbers
  // drawn, beside your team's chance to win over the game (the game report's lead graph, objectives over it); then both
  // teams from the panel beside the rank board, side by side
  let laneWas = null, winWas = '', teamsWas = '';
  function renderLane(rows) {
    const box = $('liveLane'), lane = league && SR.test(league.mode) ? myLane(rows) : null, t = lane && (lane.foe || lane.duo) ? tipsFor(lane.me.champ, lane.foe, lane.me.pos, lane.duo) : null;
    box.hidden = !t;
    if (!t || t === laneWas) return;
    laneWas = t;
    const v = t.vs, head = mk('div', 'ibhead'), parts = [head];
    head.append(...[lane.foe, lane.duo].filter(Boolean).map((c) => img(champImg(c), 'ibchamp')), mk('h3', 'ph', t.title));
    if (v) {
      const tag = mk('span', 'tag', v.gold <= -LEAD ? 'Hard matchup' : v.gold >= LEAD ? 'Good matchup' : 'Even matchup'), rate = mk('div', 'ibrate'), won = mk('div'), num = mk('span'), track = mk('span', 'ibtrack won'), fill = mk('i');
      if (Math.abs(v.gold) >= LEAD) tag.dataset.k = v.gold < 0 ? 'bad' : 'good';
      head.append(tag);
      num.append(mk('b', '', pct(v.w / v.n)), ' won');
      fill.style.width = pct(v.w / v.n);
      track.append(fill);
      won.append(num, track, mk('small', '', `${v.n} games`));
      rate.append(won);
      for (const [x, what] of [[v.gold, 'gold at 10'], [v.cs, 'CS at 10']]) {
        if (x == null) continue;
        const d = mk('div'), n = mk('span');
        n.append(mk('b', Math.round(x) > 0 ? 'up' : Math.round(x) < 0 ? 'dn' : '', sgn(x)), ` ${what}`);
        d.append(n);
        rate.append(d);
      }
      parts.push(rate);
    }
    const tips = t.lines.filter((l) => l !== (v && v.line) && !/^Your note/.test(l)); // your notes are just below
    if (tips.length) { const ul = mk('ul', 'itips'); ul.append(...tips.map((l) => mk('li', '', l))); parts.push(ul); }
    box.replaceChildren(...parts);
  }
  let winLine = { room: '', pts: [] }; // your team's chance to win every 15 s of game time while Premade is open: [[s, chance]]
  function winTick() { // on each of League's updates, so the line goes on while the page is closed
    if (!league) return;
    if (winLine.room !== league.room) winLine = { room: league.room, pts: [] };
    const t = gameNow(), l = winLine.pts;
    if (l.length && t - l[l.length - 1][0] < 15) return;
    const w = winChance();
    if (w != null) l.push([Math.round(t), w]);
  }
  const TOOK_NOW = { dragon: ['dragon', 'a dragon'], elder: ['dragon', 'the Elder Dragon'], herald: ['baron', 'the Rift Herald'], baron: ['baron', 'Baron'], tower: ['tower', 'a tower'] };
  function renderWin() {
    const box = $('liveWin'), l = league && winLine.room === league.room ? winLine.pts : [], ev = (league && league.events) || [], key = `${l.length},${ev.length}`;
    box.hidden = l.length < 2;
    if (box.hidden || key === winWas) return;
    winWas = key;
    const us = mine.team || 'ORDER', now = l[l.length - 1], fig = leadGraph([[0, 0], ...l.map(([t, w]) => [t, w - 0.5])], 'Win chance', (v) => pct(v + 0.5), 0.02, ['Your team ahead', 'Their team ahead']); // every game starts even
    fig.querySelector('figcaption b').replaceWith(mk('h3', 'ph', 'Win chance'));
    fig.querySelector('figcaption .sub').replaceChildren(mk('b', '', pct(now[1])), ' now');
    fig.querySelector('svg').setAttribute('aria-label', `Your team’s chance to win over the game: ${pct(now[1])} now`);
    const strip = mk('div', 'when');
    strip.append(...ev.filter((e) => TOOK_NOW[e.e] && (e.e === 'tower' ? e.of : e.team) && e.t <= now[0]).map((e) => {
      const [k, what] = TOOK_NOW[e.e], ours = e.e === 'tower' ? e.of !== us : e.team === us, s = mk('span'); // a tower: whose fell
      s.innerHTML = svgPath(WHEN[k], 14).replace('0 0 24 24', '0 0 16 16');
      s.dataset.side = ours ? 'us' : 'them';
      s.style.left = `${fig.at(e.t)[0]}%`;
      s.title = `${mmss(e.t)}: ${ours ? 'your' : 'their'} team took ${what}`;
      return s;
    }));
    if (strip.childElementCount) fig.insertBefore(strip, fig.querySelector('.leadbox'));
    box.replaceChildren(fig);
  }
  function renderBoth(rows, bi) { // both teams
    const box = $('liveTeams'), key = JSON.stringify([rows.map((p) => [p.champ, p.ally]), bi.us, bi.them]);
    box.hidden = !rows.length;
    if (box.hidden || key === teamsWas) return;
    teamsWas = key;
    const { us, them } = bi, g = mk('div', 'itgrid'), row = (label, a, b) => g.append(mk('span', 'lab', label), a, b);
    const faces = (l) => { const d = mk('div', 'itfaces'); d.append(...l.map((src) => img(src))); return d; };
    const head = (name, ally) => { const d = mk('div', 'ithead'); d.append(mk('h3', 'ph', name), faces(rows.filter((p) => p.ally === ally).map((p) => champImg(p.champ)))); return d; };
    row('', head('Your team', true), head('Their team', false));
    if (us.n > 0 || them.n > 0) for (const [k, name] of [['wr', 'Win rate'], ['k', 'Kills'], ['d', 'Deaths'], ['a', 'Assists']]) {
      const show = (t) => (!(t.n > 0) ? '–' : k === 'wr' ? pct(t[k]) : t[k].toFixed(1)), better = (t, o) => t.n > 0 && o.n > 0 && show(t) !== show(o) && (k === 'd' ? t[k] < o[k] : t[k] > o[k]); // fewer deaths is better
      row(name, mk('b', better(us, them) ? 'up' : '', show(us)), mk('b', better(them, us) ? 'dn' : '', show(them))); // green where your team is better, red where theirs is
    }
    const dmg = (t) => {
      if (!Number.isFinite(t.magic)) return mk('span');
      const d = mk('div', 'itdmg'), bar = mk('span'), ph = mk('i'), p = Math.round((1 - t.magic) * 100);
      ph.style.width = `${p}%`;
      bar.append(ph);
      d.append(bar, mk('small', '', `${p}% physical, ${100 - p}% magic`));
      return d;
    };
    row('Damage', dmg(us), dmg(them));
    row('Front line', us.front.length ? faces(us.front) : mk('span', 'lab', 'None'), them.front.length ? faces(them.front) : mk('span', 'lab', 'None'));
    const tags = (t) => { const d = mk('div', 'tags'); d.append(...t.tags.map((x) => mk('span', 'tag', x))); return d; };
    if (us.tags.length || them.tags.length) row('', tags(us), tags(them));
    box.replaceChildren(g, ...(us.n > 0 || them.n > 0 ? [mk('p', 'hint', 'Win rate, kills, deaths and assists: each player’s last 20 games.')] : []));
  }
  // A player's runes or items from a game report, copied into League (desktop app): the runes as a rune page of this
  // app's own ("Copy: ...", one, reused), with the shards from Riot's copy of the game (League's client leaves them
  // out, so without it the usual adaptive, adaptive and health); the items as an item set for that champion ("lpc-copy-"
  // and its id, one a champion): their start and finished items in the order they bought them, from the timeline when
  // League has it, and what they ended the game with
  async function copyRunes(r, p, btn) {
    if (!lcu) return notify('Open League to save runes in it.', true);
    btn.disabled = true;
    if (p.rn.length < 11) await Promise.race([extrasFor(r), sleep(4000)]);
    const who = p.name.split('#')[0] || 'Their', name = champName(p.champ), rn = p.rn;
    const page = { name: `Copy: ${who}’s ${name}`.slice(0, 25), primaryStyleId: rn[0], subStyleId: rn[1], selectedPerkIds: [...rn.slice(2, 8), ...(rn.length >= 11 ? rn.slice(8, 11) : [5008, 5008, 5011])], current: true };
    const pages = await lcuGet('/lol-perks/v1/pages'), old = Array.isArray(pages) && pages.find((x) => x && String(x.name).startsWith('Copy: ') && x.isEditable);
    const res = old ? await lcuAsk('PUT', `/lol-perks/v1/pages/${old.id}`, { ...old, ...page }) : await lcuAsk('POST', '/lol-perks/v1/pages', page);
    if (okStatus(res) && old) await lcuAsk('PUT', '/lol-perks/v1/currentpage', old.id);
    btn.disabled = false;
    notify(okStatus(res) ? `${who}’s runes on ${name} are your rune page “${page.name}” in League.` : 'Couldn’t add a rune page: League may be out of room for pages. Delete one in League and try again.', true);
  }
  async function copyItems(r, p, btn) {
    if (!lcu || !me0 || !me0.summonerId) return notify('Open League to save items in it.', true);
    btn.disabled = true;
    itemsSoon();
    const tl = await Promise.race([timelineOf(r.id), sleep(5000)]), all = await Promise.race([buysFor(r, goodTl(tl) ? tl : null), sleep(8000).then(() => null)]), buys = (all && all[r.players.indexOf(p)]) || [];
    for (let i = 0; i < 10 && !ddItems; i++) await sleep(500);
    const it = (id) => (ddItems && ddItems[id]) || {}, who = p.name.split('#')[0] || champName(p.champ), name = champName(p.champ);
    const block = (type, ids) => ids.length && { type, hideIfSummonerSpell: '', showIfSummonerSpell: '', items: ids.map((id) => ({ id: String(id), count: 1 })) };
    const set = { uid: `lpc-copy-${p.champ}`, title: `${who}’s ${name}`.slice(0, 25), mode: 'any', map: 'any', type: 'custom', sortrank: 0, startedFrom: 'blank', associatedChampions: [p.champ],
      associatedMaps: r.mode === 'CLASSIC' ? [11] : r.mode === 'ARAM' ? [12] : [], preferredItemSlots: [],
      blocks: [block('Start', buys.filter(([t, id]) => t <= 90 && !it(id).done && !it(id).trinket).map(([, id]) => id)), block('Then, in order', [...new Set(buys.filter(([, id]) => it(id).done || it(id).boots).map(([, id]) => id))]),
        block('Ended the game with', p.it)].filter(Boolean) };
    const path = `/lol-item-sets/v1/item-sets/${me0.summonerId}/sets`, cur = await lcuGet(path);
    const res = cur && Array.isArray(cur.itemSets) ? await lcuAsk('PUT', path, { accountId: cur.accountId, timestamp: Date.now(), itemSets: [...cur.itemSets.filter((s) => s && s.uid !== set.uid), set] }) : { status: 0 };
    btn.disabled = false;
    notify(okStatus(res) ? `${who}’s items on ${name} are in League’s shop as “${set.title}”.` : 'Couldn’t add the items to League’s shop.', true);
  }
  // the order you usually level your abilities: your most common first three, then which of Q, W and E you max first
  // (the order they get their fifth point)
  const SK = ['', 'Q', 'W', 'E', 'R'];
  function skillText(champ) {
    const seqs = champ ? myGames().filter((g) => g.ps[g.me].c === champ && g.tl && g.tl.skills.length >= 9).map((g) => g.tl.skills) : [], sk = skillsFrom(seqs);
    return sk ? `Your skill order on ${champName(champ)} (from ${seqs.length} game${seqs.length === 1 ? '' : 's'}): start ${sk.first}, then max ${sk.max}.` : '';
  }
  function skillsFrom(seqs) { // games' ability level-ups (1 Q to 4 R): the most common first three, and max order
    if (!seqs.length) return null;
    const most = (keys) => { const n = new Map(); for (const k of keys) n.set(k, (n.get(k) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0][0]; };
    return { first: most(seqs.map((s) => s.slice(0, 3).map((x) => SK[x]).join(', '))), max: most(seqs.map((s) => {
      const pts = { 1: 0, 2: 0, 3: 0 }, at = {};
      s.forEach((x, i) => { if (x < 4 && ++pts[x] === 5) at[x] = i; });
      return [1, 2, 3].sort((a, b) => (at[a] ?? 99 - pts[a]) - (at[b] ?? 99 - pts[b])).map((x) => SK[x]).join(', then ');
    })) };
  }

  // ---- champ select: auto hover, ban ideas and matchup notes
  // Auto hover (Pregame settings): your pick as soon as champ select starts and your ban on your turn: the first on
  // your list you may pick (or ban) that nobody banned, picked or hovered, and, for picks, that Riot recommends for
  // your role. Only when you haven't hovered one yourself, once per pick or ban.
  const autoDone = new Set();
  const champList = (s) => String(s || '').split(',').map((x) => champByName(x)).filter(Boolean).map((c) => +c.key);
  async function autoHover() {
    const left = csActions().filter((a) => a.actorCellId === cs.localPlayerCellId && !a.completed && !a.championId && !autoDone.has(a.id) && (a.type === 'pick' || (a.type === 'ban' && a.isInProgress)));
    if (!left.length) return;
    const banned = new Set(csBans().flat());
    const taken = new Set([...cs.myTeam.filter((p) => p.cellId !== cs.localPlayerCellId).flatMap((p) => [p.championId, p.championPickIntent]), ...(cs.theirTeam || []).map((p) => p.championId)].filter(Boolean));
    const pos = myPos(), fits = (id) => !pos || !champPos || !champPos[id] || (champPos[id].recommendedPositions || []).includes(pos);
    for (const a of left) {
      const list = champList(a.type === 'ban' ? opts.hoverBans : opts.hoverPicks), can = a.type === 'ban' ? bannable : pickable;
      if (!list.length) continue;
      autoDone.add(a.id);
      const c = list.find((id) => !banned.has(id) && !taken.has(id) && (!Array.isArray(can) || can.includes(id)) && (a.type === 'ban' || fits(id)));
      if (c) await lcuAsk('PATCH', `/lol-champ-select/v1/session/actions/${a.id}`, { championId: c });
    }
  }
  // Lock in before time runs out (Pregame settings): with 3 s left on your pick, the champion you hover is locked in
  // for you, since a pick timer that runs out is a dodge. Once a pick.
  let lockTried = -1;
  async function autoLock() {
    const a = myAction(), left = cs.timer ? cs.timer.adjustedTimeLeftInPhase : Infinity;
    if (!opts.autoLock || !a || !a.isInProgress || a.type !== 'pick' || !a.championId || a.id === lockTried || left > 3000) return;
    lockTried = a.id;
    if (okStatus(await lockCall(a, a.championId))) notify(`Time was almost up, so Premade locked in ${champName(a.championId)} for you.`, true);
    else notify('Time is almost up: lock in a champion now!', true);
  }
  function renderHoverNote() {
    const bad = [opts.hoverPicks, opts.hoverBans].flatMap((s) => String(s || '').split(',').map((x) => x.trim()).filter((x) => x && !champByName(x)));
    $('hoverNote').textContent = bad.length ? `Not a champion: ${bad.join(', ')}.` : opts.hoverPicks || opts.hoverBans ? 'The first one that’s free and fits your role gets hovered; you still lock in yourself.' : '';
  }
  for (const [id, k] of [['optHoverPicks', 'hoverPicks'], ['optHoverBans', 'hoverBans']]) {
    $(id).value = opts[k] || '';
    $(id).addEventListener('change', (e) => { opts[k] = e.target.value.trim(); saveOpts(); renderHoverNote(); });
  }
  // the champions you lose to most: your lane opponents in your Summoner's Rift games (all five on the other team
  // when there are no lanes), at least three games and more lost than won; and the teammates' champions you win most with
  function nemeses(gs = myGames()) { // gs: Stats gives its own (statsGames)
    const st = new Map();
    for (const g of gs) {
      const m = g.ps[g.me];
      if (g.mode !== 'CLASSIC') continue;
      for (const o of g.ps.filter((p) => p.t !== m.t && (!m.l || p.l === m.l))) { const s = st.get(o.c) || { c: o.c, n: 0, l: 0 }; s.n++; s.l += !m.w; st.set(o.c, s); }
    }
    return [...st.values()].filter((s) => s.n >= 3 && s.l > s.n / 2).sort((a, b) => b.l / b.n - a.l / a.n || b.n - a.n);
  }
  function allies(gs = myGames()) {
    const st = new Map();
    for (const g of gs) {
      const m = g.ps[g.me];
      for (const o of g.ps) if (o !== m && o.t === m.t) { const s = st.get(o.c) || { c: o.c, n: 0, w: 0 }; s.n++; s.w += m.w; st.set(o.c, s); }
    }
    return [...st.values()].filter((s) => s.n >= 3 && s.w > s.n / 2).sort((a, b) => b.w / b.n - a.w / a.n || b.n - a.n);
  }
  // bans you may make now that nobody on your team wants: your nemeses, then the strongest in your role in high elo by
  // the pick helper's own number (advBase; What's new 264: pulled to 50% by 20 games, Rammus came first in the jungle
  // from 20 wins in 28 games), leaving out champions you play yourself (3 of your last 100 games or more)
  function banIdeas() {
    const banned = new Set(csBans().flat());
    const team = new Set(cs.myTeam.flatMap((p) => [p.championId, p.championPickIntent]).filter(Boolean)), mine = new Map();
    for (const g of myHist || []) mine.set(g.champ, (mine.get(g.champ) || 0) + 1);
    const ok = (c) => !!champOf(c) && !banned.has(c) && !team.has(c) && !((mine.get(c) || 0) >= 3) && (!Array.isArray(bannable) || bannable.includes(c));
    const nem = nemeses().filter((x) => ok(x.c)).slice(0, 3).map((x) => ({ c: x.c, why: `You lost ${x.l} of ${x.n} against it` })), pos = myPos();
    const strong = [...((pos && (tiers() || { by: {} }).by[pos]) || [])].filter(([c, [n]]) => n >= 10 && playsIn(c, pos) && ok(c) && !nem.some((x) => x.c === c))
      .sort((a, b) => advBase(b[0], pos) - advBase(a[0], pos)).map(([c, [n, w]]) => ({ c, why: `${eloIn(eloNow(), true)}: ${pct(w / n)} of ${n} games, ${POS[pos].toLowerCase()}` }));
    return [...nem, ...strong].slice(0, 6);
  }
  // Matchup notes: what you wrote about playing one champion against another (lpc-notes, "yours|theirs" by number),
  // shown in champ select and the game for the champions you meet
  let notes = load('lpc-notes', {});
  if (!notes || typeof notes !== 'object' || Array.isArray(notes)) notes = {};
  const noteKey = (a, b) => `${a}|${b}`;
  const saveNotes = () => store.set('lpc-notes', JSON.stringify(notes));
  function renderNotes(el, mineC, them) {
    const form = el.querySelector('form'), list = el.querySelector('.notelist'), shown = [...new Set(them)].filter((c) => notes[noteKey(mineC, c)]);
    form.dataset.mine = mineC || '';
    el.querySelector('.notehint').textContent = mineC ? '' : 'Hover or pick your champion to write a note for a matchup.';
    const key = mineC + ':' + shown.map((c) => c + notes[noteKey(mineC, c)]).join('\n');
    if (list.dataset.key === key) return;
    list.dataset.key = key;
    list.replaceChildren(...shown.map((c) => {
      const p = document.createElement('p'), b = document.createElement('b');
      p.className = 'note';
      b.textContent = `${champName(mineC)} against ${champName(c)}: `;
      p.append(b, notes[noteKey(mineC, c)]);
      return p;
    }));
  }
  for (const form of document.querySelectorAll('.noteform')) {
    const vs = form.querySelector('input'), text = form.querySelector('textarea');
    vs.addEventListener('change', () => { const c = champByName(vs.value); text.value = (c && form.dataset.mine && notes[noteKey(form.dataset.mine, c.key)]) || ''; });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const c = champByName(vs.value), m = form.dataset.mine, t = text.value.trim().slice(0, 500);
      if (!m || !c) return notify(!m ? 'Hover or pick your champion first.' : 'Pick their champion from the list.', true);
      if (t) notes[noteKey(m, c.key)] = t; else delete notes[noteKey(m, c.key)];
      saveNotes();
      notify(t ? `Saved your note on ${champName(+m)} against ${c.name}.` : 'Note deleted.', true);
      renderGame();
    });
  }
  const myChampNow = () => { const m = meIn(), c = m && champOf(m.champ); if (c) return +c.key; const l = me0 && livePlayers.find((p) => p.puuid === me0.puuid); return l ? l.champ : 0; };

  // ---- scouting: premades (on one team in each other's recent games too), from the last 20 games scouting looks up
  let premade = new Map(); // puuid -> [[player, games together]]
  function findPremades(players) {
    const out = new Map();
    for (const a of players) for (const b of players) {
      const ga = a.puuid && (scoutData.get(a.puuid) || {}).games, gb = b.puuid && (scoutData.get(b.puuid) || {}).games;
      if (a === b || a.team !== b.team || !ga || !gb) continue;
      const n = ga.filter((x) => gb.some((y) => y.id === x.id && y.team === x.team)).length;
      if (n >= 2) out.set(a.puuid, [...(out.get(a.puuid) || []), [b, n]]);
    }
    return out;
  }
  // League's client reads match histories one at a time, and as a game starts someone's last 20 take it about 10 s
  // (its own log on Rayan's PC, 2026-11-24: 10, 21, 31 and 40 s for 4 asked at once), while the app gives up on a
  // League call after 8 s: every card past the first said "Match history hidden" (What's new 224). League still
  // finishes and keeps the answer, so the same ask again gets it at once: one player at a time, asked again until League
  // answers, 5 tries. null: it never did.
  let histLine = Promise.resolve();
  function histOf(puuid) {
    const ask = histLine.then(async () => {
      for (let i = 0; i < 5; i++) { const h = await lcuGet(`/lol-match-history/v1/products/lol/${puuid}/matches?begIndex=0&endIndex=19`); if (h) return gamesOf(h); }
      return null;
    });
    histLine = ask.catch(() => {});
    return ask;
  }
  async function scoutFetch(puuid, first) { // someone's rank, mastery and summoner level (to first(), when given), then their last 20 games
    const games = histOf(puuid), [ranked, mastery, who] = await Promise.all([
      lcuGet(`/lol-ranked/v1/ranked-stats/${puuid}`),
      lcuGet(`/lol-champion-mastery/v1/${puuid}/champion-mastery`),
      lcuGet(`/lol-summoner/v2/summoners/puuid/${puuid}`),
    ]);
    const d = { ranked: ranked && ranked.queueMap ? ranked.queueMap : {}, games: undefined, mastery: Array.isArray(mastery) ? mastery : [], level: (who && who.summonerLevel) | 0, icon: (who && who.profileIconId) | 0 };
    riotRecord(d.ranked, who);
    if (first) first(d);
    d.games = await games;
    return d;
  }
  // League's client gives someone else's ranked wins but never their losses (always 0), which made every win rate on
  // the overlay, the Game page and Profile 100% (Rayan 2026-11-21, What's new 194). A record without losses is dropped,
  // and Riot's (league-v4 through our server, by Riot ID) fills it in when it answers; without our server, no win rate.
  function riotRecord(ranked, who) {
    const qs = QS.filter((k) => ranked[k] && TIERS.includes(ranked[k].tier) && !(ranked[k].losses > 0));
    if (!qs.length) return;
    for (const k of qs) ranked[k].wins = ranked[k].losses = 0;
    const n = who && who.gameName && who.tagLine ? `${who.gameName}#${who.tagLine}` : '';
    if (n) riotUp({ n, plat: myPlat }).then((u) => u && riotGet(myPlat, `/lol/league/v4/entries/by-puuid/${u}`)).then((e) => {
      const rk = ranksOf(e);
      for (const k of qs) if (rk[k]) Object.assign(ranked[k], { wins: rk[k].wins | 0, losses: rk[k].losses | 0 });
      if (qs.some((k) => rk[k])) { renderGame(); if (!profView.hidden) renderProfile(); }
    }).catch(() => {});
  }
  // someone's best champions: their most played in their last 20 games, and their top mastery
  function bestText(s) {
    const by = new Map();
    for (const x of s.games || []) { const b = by.get(x.champ) || { n: 0, w: 0 }; b.n++; b.w += x.win; by.set(x.champ, b); }
    const top = [...by].sort((a, b) => b[1].n - a[1].n).slice(0, 3).map(([c, b]) => `${champName(c)} ${b.n} (${Math.round((100 * b.w) / b.n)}%)`);
    const ms = s.mastery.slice().sort((a, b) => b.championPoints - a.championPoints).slice(0, 3).map((m) => `${champName(m.championId)} ${Math.round(m.championPoints / 1000)}k`);
    return [top.length ? `Plays most: ${top.join(', ')}` : '', ms.length ? `Mastery: ${ms.join(', ')}` : ''].filter(Boolean).join(' · ');
  }

  // ---- Clash: your next match's other team, from League's Clash bracket, with their ranks and best champions
  let clash = null, clashAt = -Infinity, clashBusy = false;
  async function clashTick() {
    if (clashBusy || performance.now() - clashAt < 60000) return;
    clashAt = performance.now();
    clashBusy = true;
    try {
      const sums = await lcuGet('/lol-clash/v1/tournament-summary'), t = Array.isArray(sums) ? sums.find((x) => x && x.bracketId && !['IDLE', 'RESULTS'].includes(x.state)) : null;
      if (!t) { clash = null; return; }
      const [b, ours] = await Promise.all([lcuGet(`/lol-clash/v1/bracket/${t.bracketId}`), t.rosterId ? lcuGet(`/lol-clash/v1/roster/${encodeURIComponent(t.rosterId)}`) : null]);
      const us = b && Array.isArray(b.rosters) ? b.rosters.find((r) => String(r.rosterId) === String(t.rosterId) || (ours && r.name === ours.name)) : null;
      const m = us && Array.isArray(b.matches) ? b.matches.filter((x) => x.status !== 'COMPLETED' && (x.rosterId1 === us.rosterId || x.rosterId2 === us.rosterId)).sort((x, y) => x.round - y.round)[0] : null;
      const themId = m && (m.rosterId1 === us.rosterId ? m.rosterId2 : m.rosterId1);
      if (!themId) { clash = { name: '', players: [], note: 'Clash: no match to scout yet. The other team shows up here once the bracket is out.' }; return; }
      const them = await lcuGet(`/lol-clash/v1/roster/${themId}`), info = b.rosters.find((r) => r.rosterId === themId) || {}, players = [];
      for (const mem of (them && Array.isArray(them.members) ? them.members : []).slice(0, 10)) {
        const s = Number.isInteger(mem.summonerId) ? await lcuGet(`/lol-summoner/v1/summoners/${mem.summonerId}`) : null;
        if (s && s.puuid) { players.push({ puuid: s.puuid, name: s.gameName ? `${s.gameName}#${s.tagLine || ''}` : String(s.displayName || ''), pos: String(mem.position || '').toUpperCase() }); scoutOf(s.puuid); }
      }
      clash = { name: info.name || (them && them.name) || 'the other team', players, note: players.length ? '' : 'Clash: League didn’t share the other team’s players yet.' };
    } finally { clashBusy = false; renderGame(); }
  }
  function renderClash(ph) {
    $('clashBox').hidden = !(clash && /^(None|Lobby|CheckedIntoTournament)$/.test(ph));
    if ($('clashBox').hidden) return;
    $('clashNote').textContent = clash.note || `Your next Clash match is against ${clash.name}.`;
    $('clashRows').replaceChildren(...clash.players.map((p) => scoutRow({ ...p, ally: false, best: true })));
  }

