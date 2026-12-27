  // ---- ARAM: Mayhem's augment cards: three cards in the middle of the screen at the start and after levels 7, 11 and
  // 15 (mayOpen's times). Their size goes with the UI scale, so Tesseract finds them by reading the whole middle of the
  // screen (light text made dark), and each line that's an augment's name (CommunityDragon's list of Arena and Mayhem
  // augments, 0.85 alike or better) gets its pick rate and tier on your champion (mayDataSoon) near the foot of its card.
  // Then each name is watched, not read: one that looks different (a reroll, the pick) is read again by itself, in its own
  // third of the screen. Nothing read leaves your PC.
  let mayNames = null, mayNamesAt = -Infinity; // [[id, name, rarity, icon path]]
  function mayNamesSoon() {
    if (mayNames || performance.now() - mayNamesAt < 60000) return;
    mayNamesAt = performance.now();
    fetch('https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/cherry-augments.json').then((r) => r.json())
      .then((j) => {
        mayNames = (Array.isArray(j) ? j : []).filter((x) => x && Number.isInteger(x.id) && x.nameTRA).map((x) => [x.id, String(x.nameTRA), String(x.rarity || '').replace(/^k/, '').toLowerCase(), String(x.augmentSmallIconPath || '')]);
        if (document.querySelector('#proGames .gaugs')) { proList = ''; renderProfile(); } // your Mayhem games' augments as pictures
        pushOverlay();
      }).catch(() => {});
  }
  const mayCv = document.createElement('canvas'), mayTv = Object.assign(document.createElement('canvas'), { width: 96, height: 12 });
  const mayLook = (src, [x, y, w, h]) => { const g = mayTv.getContext('2d', { willReadFrequently: true }); g.drawImage(src, x, y, w, h, 0, 0, 96, 12); return g.getImageData(0, 0, 96, 12).data; }; // a name's look, small, for augDiff
  function mayFrame(a, src, w, h) {
    if (!mayNames && !mayData) return;
    const every = mayOpen(a);
    if (!every) { if (a.cards.length) { a.cards = []; mayClicks(false); pushOverlay(); } return; }
    a.vw = w; a.vh = h;
    // The offers occupy the middle band; excluding the rest of the game makes OCR faster and avoids unrelated text.
    const now = performance.now(), sx = w * 0.1, sy = h * 0.25, sw = w * 0.8, sh = h * 0.5, k = 1280 / sw;
    // a card whose name looks as it did when it was read is still there; one whose name changed (a reroll, the pick) is read again
    const moved = a.cards.map((c) => augDiff(c.px, mayLook(src, c.box)) > 8);
    a.cards.forEach((c, i) => { if (!moved[i]) c.seenAt = now; });
    if (a.busy || (a.retryAt && now < a.retryAt)) return;
    const redo = a.cards.map((c, i) => i).filter((i) => moved[i]), one = a.cards.length >= 3 && redo.length === 1 && a.cards[redo[0]];
    const again = a.cards.length === 3 && a.checkAt && now > a.checkAt; // once, 1.5 s after three were read: a fourth card (Maestro) still flying in
    if ((a.cards.length && !redo.length && !again) || (!one && now - (a.at || 0) < every)) return; // one changed card at once, the whole middle at most every 0.7 s (or 3 or 10 s)
    a.at = now;
    a.checkAt = again ? 0 : a.checkAt;
    // one card: a third of the middle around where its name was; else the whole middle
    const x0 = one ? Math.min(Math.max(one.x * w - sw / 6, sx), sx + (sw * 2) / 3) : sx, xw = one ? sw / 3 : sw;
    mayCv.width = Math.round(xw * k);
    mayCv.height = Math.round(sh * k);
    const g = mayCv.getContext('2d', { willReadFrequently: true });
    g.drawImage(src, x0, sy, xw, sh, 0, 0, mayCv.width, mayCv.height);
    const p = g.getImageData(0, 0, mayCv.width, mayCv.height), d = p.data;
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 255 - Math.max(d[i], d[i + 1], d[i + 2]);
    g.putImageData(p, 0, 0);
    a.busy = true;
    a.reads++;
    const still = src.clone ? src.clone() : src; // this frame, kept till it's read: each name's look is taken from it
    (augOcr = augOcr || augLoad('11')).then((ocr) => ocr.recognize(mayCv, {}, { blocks: true })).then((r) => {
      if (augs !== a) return;
      const lines = ((r && r.data && r.data.blocks) || []).flatMap((b) => b.paragraphs || []).flatMap((q) => q.lines || []);
      const found = [];
      for (const l of lines) {
        const b = l.bbox, cy = (b.y0 + b.y1) / 2;
        // The augment titles sit near the top of the cards; ignore the lower description rows so they aren't mistaken for titles.
        if (cy < mayCv.height * 0.08 || cy > mayCv.height * 0.4) continue;
        const name = mayMatch(l.text);
        if (!name) continue;
        const cx = x0 + (b.x0 + b.x1) / 2 / k, y = b.y1 + 0.42 * mayCv.height;
        const box = [x0 + b.x0 / k, sy + b.y0 / k, (b.x1 - b.x0) / k, (b.y1 - b.y0) / k];
        found.push({ name, x: +(cx / w).toFixed(4), y: +((sy + y / k) / h).toFixed(4), confidence: +l.confidence || 0, seenAt: performance.now(), box, px: mayLook(still, box) });
      }
      // one name per card, the surest of those within 6% of the screen of each other: 3 cards, or 4 with Maestro
      const read = [];
      for (const c of found.sort((x, y) => y.confidence - x.confidence)) if (!read.some((q) => Math.abs(q.x - c.x) < 0.06)) read.push(c);
      const now = performance.now(), same = (c) => a.cards.find((o) => Math.abs(o.x - c.x) < 0.06 && augKey(o.name) === augKey(c.name));
      let next = [...a.cards], fresh = [];
      if (!one && read.length >= 3) { // the whole middle with 3 or 4 names: these are the cards now
        next = read.map((c) => { const o = same(c); return o ? { ...c, y: o.y * 0.7 + c.y * 0.3, rr: o.rr } : c; });
        fresh = next.filter((c) => !same(c));
        if (fresh.length === 1 && read.length !== a.cards.length) fresh.push(null); // a card more or fewer: another set
      } else {
        a.cards.forEach((old, i) => {
          const j = one && i !== redo[0] ? -1 : read.findIndex((q) => Math.abs(q.x - old.x) < 0.06), c = j < 0 ? null : read.splice(j, 1)[0];
          if (c) { next[i] = augKey(old.name) === augKey(c.name) ? { ...c, y: old.y * 0.7 + c.y * 0.3, rr: old.rr } : c; if (next[i] === c) fresh.push(c); } // a new name shows at once
          else if (moved[i] && now - old.seenAt >= 3500) next[i] = null; // changed and unreadable for 3.5 s: gone, so a moment's miss never drops it
        });
        if (!one) next.push(...read); // names not read before
      }
      if (!a.cards.length) fresh = [];
      if (fresh.length > 1) { mayPicked(a); a.owed = Math.max(0, a.owed - 1); } // another set of cards in its place: that pick was made (two picks in a row)
      else if (fresh.length === 1 && a.cards.length >= 3 && next.every(Boolean)) fresh[0].rr = true; // one card changed, the others stayed: its reroll is used
      if (!a.cards.length && next.length) a.checkAt = now + 1500;
      a.cards = next.filter(Boolean).sort((x, y) => x.x - y.x);
      if (a.cards.length) a.seen = true;
      else if (a.seen) { a.seen = false; mayPicked(a); a.owed = Math.max(0, a.owed - 1); } // picked and gone
      mayClicks(a.cards.length > 0);
      pushOverlay();
    }).catch((e) => {
      a.retryAt = performance.now() + 5000;
      const broken = augOcr;
      augOcr = null;
      if (broken) Promise.resolve(broken).then((w) => w.terminate()).catch(() => {});
      console.warn('Mayhem augment cards; retrying:', e);
    }).finally(() => { a.busy = false; if (still !== src) still.close(); });
  }
  // the card you clicked (app 1.51: while cards are up, client/main.js sends where the left button went down on the
  // shared screen, as fractions): the one under it, from its name's top to above League's reroll button. It's your pick
  // once the cards go. ponytail: the card's reach is measured from its name's height (6 above, 15 below), from the
  // mockup's 1080p cards; measure again on a real screen if picks go missing
  let mayPicks = { room: '', list: [] }, mayClickOn = false; // your picks this game: [{ name, at }]
  const PICK_AT = ['Start', 'Level 7', 'Level 11', 'Level 15', 'Level 21'];
  const myPicks = () => (league && mayPicks.room === league.room ? mayPicks.list : []);
  function mayPicked(a) {
    if (!a.click || !league) return;
    if (mayPicks.room !== league.room) mayPicks = { room: league.room, list: [] };
    mayPicks.list.push({ name: a.click, at: PICK_AT[mayPicks.list.length] || 'Extra' });
    a.click = null;
  }
  function mayClicks(on) {
    on = on && !!client && !!client.mayCards;
    if (on !== mayClickOn) { mayClickOn = on; client.mayCards(on); }
  }
  if (client && client.mayCards) client.on('may-click', (p) => {
    const a = augs;
    if (!a || !a.may || !a.vw || !p) return;
    const px = +p.x * a.vw, py = +p.y * a.vh, l = a.cards, gap = l.length > 1 ? ((l.at(-1).x - l[0].x) * a.vw) / (l.length - 1) : 0.27 * a.vw;
    const c = l.find((c) => Math.abs(px - c.x * a.vw) < gap / 2 && py > c.box[1] - 6 * c.box[3] && py < c.box[1] + 15 * c.box[3]);
    if (c) a.click = c.name;
  });
  // how often to read the middle while a pick may be up, in ms (0: not at all). Picks owed (a.owed): 1 at the start, one
  // more on reaching level 7, 11, 15 and 21 (Superfans goes past 18), one less once a set of cards was read and has gone
  // (or another set took its place). The cards come only once the shop opens (dead, or back in the fountain), and owed
  // picks come one after another, so while one is owed: every 0.7 s in the first 3 minutes, while dead and for 45 s
  // after respawning, else every 3 s (you may walk back). With none owed: every 10 s while dead (K/DA's extra augment
  // comes any time), and nothing alive.
  function mayOpen(a) {
    const m = mayhem() && meIn();
    if (!m) return 0;
    if (a.lvl) a.owed += [7, 11, 15, 21].filter((l) => a.lvl < l && m.lvl >= l).length;
    a.lvl = m.lvl;
    const dead = !!league.me.dead;
    if (a.dead && !dead) a.fastTill = performance.now() + 45000;
    a.dead = dead;
    if (!a.owed && !a.cards.length) return dead ? 10000 : 0;
    return gameNow() < 180 || dead || performance.now() < (a.fastTill || 0) ? 700 : 3000;
  }
  function mayMatch(text) { // the augment whose name is closest to a line read, if it's close: CommunityDragon's Arena and Mayhem ones, and DeepARAM's for your champion (a new one it lists first)
    const k = augKey(String(text).trim());
    if (k.length < 4) return null;
    let best = null, top = 0.84;
    for (const name of [...(mayNames || []).map(([, n]) => n), ...(mayData ? [...mayData.rows.values()].map((r) => r.name) : []), ...Object.keys(MAY_NEW)]) { const n = augKey(name), s = 1 - lev(k, n) / Math.max(k.length, n.length, 1); if (s > top) { top = s; best = name; } }
    return best;
  }
  // DeepARAM's champion pages publish patch-specific augment pick rates and DeepScores. Premade caches the current
  // champion's rows through our Worker and links to DeepARAM in the Overlay setting (permission granted with attribution).
  let mayData = null, mayDataAt = -Infinity, mayDataFor = '';
  const mayChamp = () => { const me = league && league.me; return champOf(me && me.champ) || champOf(me && me.champName); };
  function mayDataSoon() {
    const c = mayChamp();
    if (!c || (mayData && mayData.champion === c.id) || (mayDataFor === c.id && performance.now() - mayDataAt < 30000)) return; // retry a failed fetch after 30 seconds, not 10 minutes
    mayDataAt = performance.now();
    mayDataFor = c.id;
    fetch(`${serverUrl}/mayhem/augments?champ=${encodeURIComponent(c.id)}`).then((r) => { if (!r.ok) throw new Error('DeepARAM data unavailable'); return r.json(); }).then((j) => {
      if (mayDataFor !== c.id) return;
      if (!Array.isArray(j.rows) || !j.patch || j.champion !== c.id) throw new Error('DeepARAM data invalid');
      // from the server of 13 Nov on: pairs (the best augment pairs) and items (Mayhem's build, item ids); of 21 Nov on (What's
      // new 180): why (each pair's reason), builds (DeepARAM's core builds: items, then, win and pick rate in %, Boost,
      // augs: the ids of the augments that fit it) and changes (your champion's Mayhem changes: ability, what, Rift, Mayhem)
      const list = (x) => (Array.isArray(x) ? x : []), ids = (x) => list(x).map(Number).filter((id) => id > 0), n = (x) => (Number.isFinite(x) ? x : null);
      mayData = { champion: c.id, patch: j.patch, rows: new Map(j.rows.map((r) => [augKey(r.name), r])), pairs: list(j.pairs).filter((p) => Array.isArray(p) && p.length === 2).map((p) => p.map(String)).slice(0, 5), why: list(j.why).map(String), items: ids(j.items),
        builds: list(j.builds).filter((b) => b && ids(b.items).length).slice(0, 2).map((b) => ({ items: ids(b.items), then: ids(b.then), win: n(b.win), pick: n(b.pick), boost: n(b.boost), augs: ids(b.augs) })),
        changes: list(j.changes).filter((r) => Array.isArray(r) && r.length === 4).map((r) => r.map(String)) };
      pushOverlay();
    }).catch(() => {});
  }
  // DeepARAM stopped publishing a champion's augment DeepScores in December 2026 (only its tier): then the bar and the
  // Best pick go by the tier's middle, and pick rate within a tier
  const mayScore = (row) => (Number.isFinite(row.deepScore) ? row.deepScore : ({ S: 85, A: 65, B: 51, C: 38, D: 16 }[row.tier] || 0) + (+row.pickRate || 0));
  function mayRate(name) { // the augment's tier, DeepScore (its bar), pick rate and Boost (win rate points it adds) on your champion
    const c = mayChamp(), row = mayData && c && mayData.champion === c.id && mayData.rows.get(augKey(name));
    if (!row && MAY_NEW[name]) return { t: `${name}: new in ${MAY_NEW_PATCH}, no numbers yet on DeepARAM`, p: 'No numbers yet', s: 'DeepARAM hasn’t got enough games', fresh: true, k: '' };
    if (!row) return { t: `${name}: no ${mayData && mayData.patch || 'current patch'} champion data`, k: '' };
    const rate = +row.pickRate || 0, score = mayScore(row), real = Number.isFinite(row.deepScore), tier = String(row.tier || ''), boost = Number.isFinite(row.boost) ? `${row.boost >= 0 ? '+' : ''}${row.boost.toFixed(1)} pts` : '';
    const text = `${name}: ${tier} tier${real ? ` (${score} DeepScore)` : ''}, ${pct(rate)} pick rate${boost ? `, ${boost} win rate` : ''} on ${c.name} · DeepARAM patch ${mayData.patch}`;
    return { t: text, p: `${tier} tier`, s: [real && `${score} DeepScore`, `${pct(rate)} picked`, boost].filter(Boolean).join(' · '), v: Math.min(1, score / 100), tier, score, b: Number.isFinite(row.boost) ? row.boost : null, tierOnly: opts.mayhemRating === 'tier', k: '' };
  }
  // the 4 augments patch 26.23 added (Riot's notes, 17 Nov 2026): read by name and shown as new before DeepARAM has numbers
  const MAY_NEW = { Fortified: 'silver', 'Mystic Guard': 'silver', 'Slime Time': 'silver', 'Steadfaster Presence': 'gold' }, MAY_NEW_PATCH = '26.23';
  const CD_GAME = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/';
  function mayAug(x) { // an augment by name or id: { id, name, rarity, icon }, from DeepARAM's rows, CommunityDragon's list (Mayhem's copy, the newer id) and the new ones
    const k = typeof x === 'number' ? '' : augKey(x), rows = mayData ? [...mayData.rows.values()] : [];
    const row = k ? mayData && mayData.rows.get(k) : rows.find((r) => r.id === x), name = (row && row.name) || '';
    const cds = (mayNames || []).filter(([id, n]) => (k || name ? augKey(n) === (k || augKey(name)) : id === x)), cd = cds.find(([id]) => row && id === row.id) || cds.at(-1);
    const out = name || (cd && cd[1]) || (k ? String(x) : '');
    return out ? { id: (row && row.id) || (cd && cd[0]) || 0, name: out, rarity: (row && row.rarity) || (cd && cd[2]) || MAY_NEW[out] || '', icon: cd && cd[3] ? CD_GAME + cd[3].replace(/^\/lol-game-data\/assets\//i, '').toLowerCase() : '' } : null;
  }
  function mayBuild() { // the DeepARAM build you're on: the one your items match most, else (none yet) the one with the higher win rate
    const m = meIn(), c = mayChamp(), b = c && mayData && mayData.champion === c.id ? mayData.builds : [];
    if (!m || !b.length) return null;
    const have = owned(m.items), n = (x) => [...x.items, ...x.then].filter((id) => have.has(id)).length;
    return b.reduce((p, q) => (n(q) > n(p) || (n(q) === n(p) && (q.win || 0) > (p.win || 0)) ? q : p));
  }
  function mayItems(k) { // DeepARAM's Mayhem build for a champion (the one you're on), in a Mayhem game, if our server sent one
    const c = champOf(k), b = c && mayhem() && mayData && mayData.champion === c.id && mayBuild();
    return b ? [...b.items, ...b.then] : c && mayhem() && mayData && mayData.champion === c.id && mayData.items.length ? mayData.items : null;
  }
  function mayTop() { // your champion's best augments on DeepARAM: the top 2 of each rarity by DeepScore, as [rarity, [rows]]
    mayDataSoon();
    const c = mayChamp();
    if (!c || !mayData || mayData.champion !== c.id) return null;
    const rows = [...mayData.rows.values()], l = ['prismatic', 'gold', 'silver'].map((r) => [r, rows.filter((x) => x.rarity === r).sort((x, y) => mayScore(y) - mayScore(x)).slice(0, 2)]).filter(([, t]) => t.length);
    return l.length ? l : null;
  }
  const mayPic = (name) => { const x = mayAug(name); return { n: x ? x.name : String(name), i: x ? x.icon : '', r: x ? x.rarity : '' }; }; // for the overlay: name, icon, rarity
  function mayBox() { // the overlay's Best for <champion>: 2 of each rarity as icons with their tier, then your picks (app 1.51)
    const top = mayTop(), c = mayChamp();
    if (!top) return null;
    const mine = myPicks().map((p) => mayPic(p.name));
    return { champ: c.name, best: top.map(([r, l]) => [r, l.map((x) => ({ ...mayPic(x.name), t: x.tier }))]), ...(client && client.mayCards && { mine, due: Math.max(0, 4 - mine.length) }) };
  }

  // Game in a Mayhem game (What's new 180, mockup board 3): your picks (app 1.51), your champion's best augments as
  // icons with tiers, DeepARAM's top 5 pairs with why (yours marked), both core builds (the one you're on marked) and
  // your champion's Mayhem changes. Each part only when our server sent it. true when shown.
  let mayWas = '';
  function renderMay() {
    const box = $('mayBox'), top = mayhem() && meIn() && mayTop(), c = top && mayChamp();
    box.hidden = !top;
    if (!top) return false;
    const d = mayData, mine = myPicks(), b = mayBuild(), have = owned((meIn() || {}).items);
    const key = JSON.stringify([c.id, d.patch, d.rows.size, mine, b && b.items, !!mayNames, !!ddItems, !!(client && client.mayCards)]);
    if (key === mayWas) return true;
    mayWas = key;
    const E = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const icon = (name, tier, big) => {
      const x = mayAug(name) || { name, rarity: '', icon: '' }, e = E('span', `maug ${x.rarity}${big ? ' big' : ''}`);
      e.title = x.name;
      if (x.icon) e.append(Object.assign(new Image(), { src: x.icon, alt: '', loading: 'lazy' }));
      else e.append(x.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2));
      if (tier) e.append(E('b', tier === 'S' ? 'top' : '', tier));
      return e;
    };
    const sec = (title, ...kids) => { const s = E('div', 'maysec'); s.append(E('h3', 'ph', title), ...kids); return s; };
    const left = E('div', 'maycol'), right = E('div', 'maycol');
    if (client && client.mayCards) { // your picks, then rings for the picks to come
      const row = E('div', 'maymine');
      row.append(...mine.map((p) => { const s = E('div', 'mayslot'); s.append(icon(p.name, (d.rows.get(augKey(p.name)) || {}).tier, true), E('b', '', p.name), E('small', '', p.at)); return s; }),
        ...PICK_AT.slice(mine.length, 4).map((at) => { const s = E('div', 'mayslot'); s.append(E('span', 'maug big next'), E('b', 'next', 'Next'), E('small', '', at)); return s; }));
      left.append(sec('Your augments', row, E('p', 'hint', 'From the card you click.')));
    }
    const best = E('div', 'maybest');
    best.append(...top.map(([r, l]) => { const g = E('div', 'maygrp'); g.append(E('span', '', r[0].toUpperCase() + r.slice(1))); const two = E('div', 'maytwo'); two.append(...l.map((x) => { const o = E('div', 'mayone'); o.append(icon(x.name, x.tier), x.name); return o; })); g.append(two); return g; }));
    left.append(sec(`Best for ${c.name}`, best));
    if (d.pairs.length) {
      const l = E('div', 'maypairs'), mk = mine.map((p) => augKey(p.name));
      l.append(...d.pairs.map((p, i) => {
        const r = E('div', 'maypair'), duo = E('span', 'mayduo'), t = E('span'), got = p.filter((n) => mk.includes(augKey(n)));
        duo.append(icon(p[0]), '+', icon(p[1]));
        t.append(E('b', '', p.join(' + ')), ...(d.why[i] ? [E('i', '', d.why[i])] : []));
        r.append(duo, t, got.length ? tag('good', got.length === 2 ? 'You have both' : `You have ${got[0]}`) : E('span'));
        return r;
      }));
      left.append(sec('Best pairs', l, E('p', 'hint', `DeepARAM’s top ${d.pairs.length} for ${c.name}. At your next pick, a card that finishes one says “Goes with …”.`)));
    }
    if (d.builds.length) {
      const l = E('div', 'maybuilds');
      l.append(...d.builds.map((x) => {
        const r = E('div', `maybld${x === b ? ' sel' : ''}`), items = E('span', 'mayitems'), wr = E('span', 'maywr');
        const it = (id, sm) => { const e = Object.assign(new Image(), { src: itemPic(id), alt: '', title: itemName(id), loading: 'lazy' }); e.className = `mayit${sm ? ' sm' : ''}${have.has(id) ? ' have' : ''}`; return e; };
        items.append(...x.items.map((id) => it(id)), ...(x.then.length ? [E('span', 'maythen', 'Then'), ...x.then.map((id) => it(id, true))] : []));
        const w = E('div'), sm = E('small', '', x.pick != null ? `${x.pick}% picked` : '');
        if (x.boost != null) sm.append(x.pick != null ? ' · ' : '', E('span', x.boost >= 0 ? 'plus' : 'minus', `${x.boost >= 0 ? '+' : '−'}${Math.abs(x.boost).toFixed(1)} pts`));
        w.append(E('strong', '', x.win != null ? `${x.win}%` : ''), sm);
        wr.append(w);
        r.append(items, wr, ...(x === b ? [tag('', 'You’re on this one')] : []));
        return r;
      }));
      right.append(sec('Build', l, E('p', 'hint', `DeepARAM’s core builds for ${c.name}, win rate first. What to buy on the overlay follows the one you’re on, and at a pick, a card in its best augments says “Fits your build”.`)));
    }
    if (d.changes.length) {
      const t = E('div', 'maychg');
      t.append(...['Change', 'Summoner’s Rift', 'Mayhem'].map((h) => E('span', 'hd', h)), ...d.changes.flatMap(([ab, what, rift, may]) => [E('span', '', [ab, what].filter(Boolean).join(' ')), E('span', '', rift), E('span', '', may)]));
      right.append(sec(`${c.name} in Mayhem`, t, E('p', 'hint', `From DeepARAM’s Mayhem changes for ${c.name}.`)));
    }
    box.replaceChildren(left, ...(right.childElementCount ? [right] : []));
    return true;
  }

