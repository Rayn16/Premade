  // ---- champ select in Premade's own window (What's new 162): tabs for your pick, a rune editor, spells and skins,
  // ported from the phone remote (remote.html). A rune page, spells or skin picked by hand, here or on the phone, is
  // never replaced by Premade's own at lock in (setRunes, the favorite skin). Pages and skins come from csExtras, every
  // 3 s while this page is on screen in champ select (renderChamps) or a phone is connected.
  const hand = { runes: false, spells: false, skin: false };
  let csTab = '', ruFoe = 0, ruSwap = false, spellSlot = 0, csEd = null, foeAt = null, allyAt = -1; // foeAt null: your lane opponent's abilities show
  const csArt = new Map(); // each card's splash picture by seat, the same one kept while the skin stays
  const favSkins = load('lpc-favskins', {}); // your favorite skin by champion number
  function csReset() { Object.assign(hand, { runes: false, spells: false, skin: false }); csTab = ''; ruFoe = 0; spellSlot = 0; csEd = null; foeAt = null; allyAt = -1; csArt.clear(); csx.favFor = 0; }
  const noteNow = (what) => (remoteNote && remoteNote.what === what && Date.now() - remoteNote.at < 8000 ? remoteNote.text : '');
  // a champion's splash in a skin (a chroma shows its skin's), falling back to the base skin
  function splashOf(champ, skin) {
    const c = champOf(champ);
    if (!c) return '';
    const base = csx.skins.find((x) => x.ch.some(([id]) => id === skin)), n = Math.floor(skin / 1000) === +c.key ? (base ? base.id : skin) % 1000 : 0;
    return `${DD}/cdn/img/champion/splash/${c.id}_${n}.jpg`;
  }
  function artFor(key, src) {
    if (!src) return null;
    let i = csArt.get(key);
    if (!i) {
      i = Object.assign(new Image(), { className: 'csart', alt: '', decoding: 'async' });
      i.addEventListener('error', () => { if (/_0\.jpg$/.test(i.src)) i.hidden = true; else i.src = i.src.replace(/_\d+\.jpg$/, '_0.jpg'); });
      csArt.set(key, i);
    }
    if (i.dataset.want !== src) { i.dataset.want = src; i.hidden = false; i.src = src; }
    return i;
  }
  const mkBtn = (cls, kids, click, pressed) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: cls });
    b.append(...kids);
    if (pressed != null) b.setAttribute('aria-pressed', String(!!pressed));
    b.addEventListener('click', click);
    return b;
  };
  $('csTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-cs]'); if (b) { csTab = b.dataset.cs; renderGame(); } });
  function csTabsShow(locked) { // the tab you clicked, else Picks until you lock in and Runes after
    const t = csTab || (locked ? 'runes' : 'picks');
    for (const b of $('csTabs').children) b.setAttribute('aria-selected', String(b.dataset.cs === t));
    for (const d of $('csBox').querySelectorAll('.cstab')) d.hidden = d.dataset.cs !== t;
  }
  // Runes (What's new 213): pages to tap as rows, over an editor. Against their laner: the pages high elo players take
  // on your champion against them, most taken first; for your champion: high elo's most taken, your usual and Riot's;
  // and your own pages. A tap puts the page on in League (Premade's rows as its own "LPC" page, with their spells) and
  // in the editor, which saves over the page League uses when it's yours to change, or as a new one. csEd: the page as
  // changed here.
  const SHARDS = [[[5008, 'Adaptive force'], [5005, 'Attack speed'], [5007, 'Ability haste']], [[5008, 'Adaptive force'], [5010, 'Move speed'], [5001, 'Health scaling']], [[5011, 'Health'], [5013, 'Tenacity'], [5001, 'Health scaling']]];
  const rowOf = (id) => (runeIdx[id] ? runeIdx[id].row : -1);
  function runesOk(p) {
    const pri = runeTrees.find((t) => t.id === p[0]), sec = runeTrees.find((t) => t.id === p[1]);
    return !!pri && !!sec && pri !== sec && pri.slots.every((row, i) => row.runes.some((r) => r.id === p[2 + i]))
      && [p[6], p[7]].every((k) => runeIdx[k] && runeIdx[k].tree === sec.id && runeIdx[k].row > 0) && rowOf(p[6]) !== rowOf(p[7]) && p.slice(8).every((k) => k > 0);
  }
  function csEdit(change) { change(csEd.p); csEd.dirty = true; renderGame(); }
  // the rune count from our server (/riot/runes, What's new 213): r[role][their champion]["keystone-second tree"] =
  // [games, wins], both patches, from more games than /riot/champ keeps. Asked once per champion, again after 10 minutes.
  const rcounts = new Map();
  function runeCountNow(c, redraw) {
    riotCheck();
    const t = rcounts.get(c);
    if (riotOn && c > 0 && (!t || performance.now() - t.at >= 600000)) {
      const n = { at: performance.now(), d: t ? t.d : null };
      rcounts.set(c, n);
      fetch(`${serverUrl}/riot/runes?c=${c}`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.r && typeof j.r === 'object') { n.d = j.r; redraw(); } }).catch(() => {});
    }
    return (rcounts.get(c) || {}).d || null;
  }
  // a page wins more than the most taken one: its win rate 3 standard errors or more above, 30 games or more each (as
  // trendOf). a, b: [games, wins]
  function winsMore(a, b) {
    if (a[0] < 30 || b[0] < 30) return false;
    const p = (a[1] + b[1]) / (a[0] + b[0]), d = a[1] / a[0] - b[1] / b[0];
    return d > 0 && d >= 3 * Math.sqrt(p * (1 - p) * (1 / a[0] + 1 / b[0]));
  }
  // the pages taken on a champion (its /riot/champ games, top) against a lane opponent: the rune count's keystones and
  // second trees (cnt), or the kept games' while they have more, up to 3, most taken first (k of n games, w won), each as the most popular
  // full page with them against that champion (3 games or more), else in all its games; and the spells half or more of
  // those games took (5 or more). No pages under 5 games. from: 'count' or 'kept'.
  function vsPages(top, cnt, pos, foe) {
    const ok = (g, k, n) => Array.isArray(g[k]) && g[k].length === n && g[k].every(Number.isInteger), pair = (rn) => `${rn[2]}-${rn[1]}`;
    const all = ((top && top.all) || []).filter((g) => ok(g, 'rn', 11)), kept = all.filter((g) => g.o === foe);
    const m = new Map(), sum = (l) => l.reduce((x, [, v]) => x + (v[0] | 0), 0);
    for (const g of kept) { const k = pair(g.rn), v = m.get(k) || [0, 0]; v[0]++; v[1] += g.w; m.set(k, v); }
    let by = Object.entries((cnt && cnt[pos] && cnt[pos][foe]) || {}).filter(([k, v]) => /^\d+-\d+$/.test(k) && Array.isArray(v) && v[0] > 0), from = 'count';
    if (sum(by) < kept.length) { by = [...m]; from = 'kept'; } // the count's first day can have fewer than the kept games
    const n = sum(by), full = (k) => {
      const here = kept.filter((g) => pair(g.rn) === k), l = here.length >= 3 ? here : all.filter((g) => pair(g.rn) === k);
      return l.length ? most(l.map((g) => g.rn.join()))[0].split(',').map(Number) : null;
    };
    const pages = n < 5 ? [] : by.sort((a, b) => b[1][0] - a[1][0]).map(([k, [g, w]]) => ({ p: full(k), k: g | 0, w: w | 0 })).filter((x) => x.p).slice(0, 3);
    for (const x of pages.slice(1)) x.more = winsMore([x.k, x.w], [pages[0].k, pages[0].w]);
    const sp = kept.filter((g) => ok(g, 's', 2)), two = most(sp.map((g) => g.s.slice().sort((a, b) => a - b).join()));
    return { n, from, pages, spells: sp.length >= 5 && 2 * two[1] >= sp.length ? two[0].split(',').map(Number) : null };
  }
  // Premade's own page (and its spells, never over yours) in League from a row
  async function putLpc(p, sp) {
    const me = myCell();
    if (!me || !me.championId) return;
    hand.runes = true;
    const r = await lpcPage({ name: `LPC ${champName(me.championId)}`.slice(0, 25), primaryStyleId: p[0], subStyleId: p[1], selectedPerkIds: p.slice(2), current: true });
    if (!okStatus(r)) remoteSay('Couldn’t add a rune page: League may be out of room for pages. Delete one in League and try again.');
    if (sp && sp.length === 2 && !hand.spells) await putSpells(sp, me);
    csx.at = -Infinity;
    await csExtras();
    csEd = null;
    ruSwap = true;
    renderGame();
  }
  const CHECK = '<svg class="ruchk" viewBox="0 0 20 20" role="img" aria-label="On in League"><path d="M4 10.5l4 4 8-9"></path></svg>';
  const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }; // its animation again
  const ruImg = (src, size, title = '') => Object.assign(new Image(), { src, alt: title, title, width: size, height: size, className: 'ruic', decoding: 'async' });
  const ruIc = (id, size) => (runeIcon(id) ? [ruImg(runeIcon(id), size, runeName(id))] : []);
  const ruName = (p) => [runeName(p[2]), runeName(p[1])].filter(Boolean).join(' + ') || 'An empty page';
  // a row: keystone; the 3 small runes, the second tree and its 2, the spells; k of n games as W/L blocks (20 or less)
  // or a bar, and w won. Coming in, each a little after the one above.
  function ruRow(r, i) {
    const p = r.p, stat = elm('span', 'rustat', elm('span', 'ruline', ...(r.stat ? [elm('span', '', r.stat)] : [])));
    if (r.k) {
      const pic = r.k <= 20 ? elm('span', 'rublocks', ...Array.from({ length: r.k }, (_, j) => elm('i', j < r.w ? 'w' : ''))) : elm('span', 'rubar', elm('i'));
      if (r.k > 20) pic.firstChild.style.width = `${Math.round((100 * r.w) / r.k)}%`;
      pic.setAttribute('aria-hidden', 'true');
      stat.append(pic, elm('span', 'ruwon', `${r.w} won`));
    }
    const b = mkBtn('rurow ruanim', [...ruIc(p[2], 36), elm('span', 'rumid',
      elm('span', 'runame', r.title, elm('small', '', r.sub), ...(r.tag ? [elm('span', 'rutag', 'Wins more')] : [])),
      elm('span', 'ruicons', ...[p[3], p[4], p[5]].flatMap((id) => ruIc(id, 20)), elm('span', 'rusep'), ...[p[1], p[6], p[7]].flatMap((id) => ruIc(id, 20)),
        ...(r.spells ? [elm('span', 'rusep'), ...r.spells.map((id) => Object.assign(new Image(), { src: spellPic(id), alt: SPELLS[id] || '', title: SPELLS[id] || '', className: 'ruspell' }))] : []))), stat], r.use);
    b.style.animationDelay = `${i * 45}ms`;
    return b;
  }
  // a group's rows, made again when what they show changes; the one League uses gets the fill and a check that draws
  function ruList(box, rows, empty) {
    const key = JSON.stringify([rows.map((r) => [r.title, r.sub, r.p, r.stat, r.k, r.w, r.tag, r.spells]), empty, ddVersion, runeTrees.length]);
    if (box.dataset.key !== key) { box.dataset.key = key; box.replaceChildren(...(empty ? [elm('div', 'ruempty ruanim', elm('b', '', empty[0]), elm('span', '', empty[1]))] : rows.map(ruRow))); }
    if (!empty) [...box.children].forEach((b, i) => {
      const on = !!rows[i].on, l = b.querySelector('.ruline');
      if (b.getAttribute('aria-pressed') === String(on)) return;
      b.setAttribute('aria-pressed', String(on));
      if (on) l.insertAdjacentHTML('afterbegin', CHECK);
      else if (l.querySelector('.ruchk')) l.querySelector('.ruchk').remove();
    });
  }
  // the Runes tab's rows, for this page and the phone's (What's new 215): { cur, vs, for, mine }, each row { title, sub,
  // p, spells, stat, k (games), n (of), w (won), tag, on, use }
  function ruRows(champ) {
    runesSoon();
    const pages = csx.pages, cur = pages.find((x) => x.cur) || pages[0], same = (p) => !!cur && cur.p.slice(0, 11).join() === p.join();
    const map = mapNow(), pos = myPos(), top = champ && map === 11 ? topMineNow(champ, pos, renderGame) : null;
    // against their laner: your lane's, or the one tapped (off Summoner's Rift, nothing)
    const theirs = (cs.theirTeam || []).map((p) => (p && p.championId) || 0).filter((c) => c > 0), foe = theirs.includes(ruFoe) ? ruFoe : laneFoe(pos);
    let vs = null;
    if (champ && foe && map === 11 && runeTrees.length) {
      const v = vsPages(top, runeCountNow(champ, renderGame), pos, foe), name = champName(foe), elo = v.from === 'count' ? 'high elo' : eloIn(top && top.elo);
      vs = { foe, theirs, name, note: `Most taken first, from ${v.n} ${elo} games against ${name}`,
        tip: v.from === 'count' ? 'Ranked Solo/Duo games our server counted from high elo ladders, this patch and the one before.' : `The ${eloOf(top && top.elo)} games of ${champName(champ)} our server keeps.`,
        rows: v.pages.map((x) => ({ title: runeName(x.p[2]) || 'A page', sub: `+ ${runeName(x.p[1])}`, p: x.p, spells: v.spells, stat: `${x.k} of ${v.n} games`, k: x.k, n: v.n, w: x.w, tag: x.more, on: same(x.p), use: () => putLpc(x.p, v.spells) })),
        empty: v.pages.length ? null : [`Not enough games against ${name} yet`, `${v.n ? `${v.n} ${elo} games so far.` : `No ${elo} games so far.`} Pages show here from 5.`] };
    }
    // for your champion: high elo's most taken, your usual (with high elo's or Riot's shards, as setRunes) and Riot's
    const pop = topOk(top) && top.runes && top.runes.n >= 5 ? top.runes : null, own = champ && map === 11 ? myRunesOf(champ, pos) : null, riot = champ ? csx.recs[0] : null;
    const mine = own && [...own.perks, ...(pop ? pop.perks.slice(8) : riot ? riot.p.slice(8) : [5008, 5008, 5011])];
    const fr = [pop && { title: `Most taken in ${eloIn(top.elo)}`, p: pop.perks, spells: top.spells, stat: `${pop.n} of ${top.n} games`, k: pop.n, n: top.n, w: pop.w },
      mine && { title: 'Your usual', p: mine, stat: 'From your games' }, riot && { title: 'Riot’s pick', p: riot.p }].filter(Boolean)
      .map((r) => ({ ...r, sub: ruName(r.p), on: same(r.p), use: () => putLpc(r.p, r.spells) }));
    // your pages: League's you can change, newest first, without Premade's own
    const mp = pages.filter((x) => x.edit && !x.name.startsWith('LPC ')).sort((a, b) => b.at - a.at || b.id - a.id)
      .map((x) => ({ title: x.name || 'A rune page', sub: ruName(x.p), p: x.p.slice(0, 11), on: !!cur && x.id === cur.id, use: async () => { await usePage(x.id); csEd = null; ruSwap = true; renderGame(); } }));
    return { cur, vs, for: fr, mine: mp };
  }
  function csRunes(champ) {
    const { cur, vs, for: fr, mine: mp } = ruRows(champ);
    $('ruVs').hidden = !vs;
    if (vs) {
      const fk = JSON.stringify([vs.theirs, vs.foe, ddVersion]);
      if ($('ruFaces').dataset.key !== fk) {
        $('ruFaces').dataset.key = fk;
        $('ruFaces').replaceChildren(...vs.theirs.map((c) => { const b = mkBtn('ruface', [Object.assign(new Image(), { src: champImg(c), alt: '' })], () => { ruFoe = c; renderGame(); }, c === vs.foe); b.setAttribute('aria-label', champName(c)); b.title = champName(c); return b; }));
      }
      $('ruVsHead').textContent = `Against ${vs.name}`;
      $('ruVsNote').hidden = !vs.rows.length;
      $('ruVsNote').textContent = vs.note;
      $('ruVsNote').title = vs.tip;
      ruList($('ruVsList'), vs.rows, vs.empty);
    }
    $('ruFor').hidden = !fr.length || !runeTrees.length;
    $('ruForHead').textContent = `For ${champName(champ)}`;
    if (!$('ruFor').hidden) ruList($('ruForList'), fr);
    $('ruMine').hidden = !mp.length || !runeTrees.length;
    if (!$('ruMine').hidden) ruList($('ruMineList'), mp);
    // the note on top (What's new 256: it was under the editor, which hides while League has no rune page for you, so a
    // page League refused said nothing)
    const note = (remoteNote && remoteNote.ok ? '' : noteNow('runes')) || runesWhy || (hand.runes ? 'Your own page. Premade won’t swap it for its runes when you lock in.' : '');
    $('csRunesNote').textContent = note;
    $('csRunesNote').hidden = !note;
    // the editor
    $('csRunes').hidden = !cur || !runeTrees.length;
    if ($('csRunes').hidden) return;
    const base = JSON.stringify(cur);
    if (!csEd || (csEd.base !== base && !csEd.dirty)) { csEd = { id: cur.id, edit: cur.edit, base, dirty: false, p: [...cur.p, ...Array(11).fill(0)].slice(0, 11) }; $('csPageName').value = cur.name; }
    ruEditor();
    if (ruSwap) { ruSwap = false; replay($('csEditor'), 'swap'); }
    $('csDirty').hidden = !csEd.dirty;
    $('csPageSave').disabled = !csEd.dirty || !csEd.edit || !runesOk(csEd.p);
    $('csPageNew').disabled = !runesOk(csEd.p);
  }
  // the editor: primary and secondary side by side when there's room. Trees with names; keystones big with names;
  // each row's runes with the picked one's name and what it does; the shards. A column is made again when its tree
  // changes (its rows come in one after another); a pick only changes what's pressed (it pops) and the text (it fades up).
  function ruEditor() {
    const box = $('csEditor'), p = csEd.p, pri = runeTrees.find((t) => t.id === p[0]), sec = runeTrees.find((t) => t.id === p[1]), info = [runeTrees.length, Object.keys(runeDesc).length, Object.keys(shardOf).length];
    if (box.children.length !== 2) box.replaceChildren(elm('div', 'rucol'), elm('div', 'rucol'));
    const [c1, c2] = box.children, pic = (r) => `${DD}/cdn/img/${r.icon}`;
    const rune = (id, name, src, size, on, has, ks) => {
      const b = mkBtn(ks ? 'ruks' : 'rurn', [], () => csEdit((q) => on(q, id))), img = src ? ruImg(src, size) : elm('span', 'rulbl', name), ring = elm('span', 'ruring');
      b.append(...(ks ? [elm('span', 'rusock', img, ring), elm('span', '', name)] : [img, ring]), elm('span', 'rucard', elm('b', '', name), elm('span', '', runeDesc[id] || (shardOf[id] || {}).desc || '')));
      b.setAttribute('aria-label', name);
      b._has = () => has(id);
      return b;
    };
    const tree = (t, on) => { const b = mkBtn('rutree', [ruImg(pic(t), 26), t.name], () => csEdit((q) => on(q, t.id))); b._has = () => csEd.p[on === primaryTree ? 0 : 1] === t.id; return b; };
    const text = (cls, val) => { const d = cls === 'rudesc' ? elm('p', cls) : elm('div', cls, elm('b'), elm('span')); d._val = val; return d; };
    const row = (runes, val, i) => { const d = elm('div', 'rubrow ruanim', elm('div', 'ruicons', ...runes), text('rutext', val)); d.style.animationDelay = `${i * 45}ms`; return d; };
    const picked = (list, ids) => { const r = list.find((x) => ids().includes(x.id)); return r ? [r.name, runeDesc[r.id] || ''] : null; };
    const k1 = JSON.stringify([p[0], ...info]);
    if (c1.dataset.key !== k1) {
      c1.dataset.key = k1;
      c1.replaceChildren(elm('p', 'rulab', 'Primary'), elm('div', 'rutrees', ...runeTrees.map((t) => tree(t, primaryTree))), ...(pri ? [
        elm('div', 'ruksrow ruanim', ...pri.slots[0].runes.map((r) => rune(r.id, r.name, pic(r), 48, (q, id) => { q[2] = id; }, (id) => csEd.p[2] === id, true))),
        text('rudesc', () => picked(pri.slots[0].runes, () => [csEd.p[2]])),
        ...pri.slots.slice(1).map((s, i) => row(s.runes.map((r) => rune(r.id, r.name, pic(r), 32, (q, id) => { q[3 + i] = id; }, (id) => csEd.p[3 + i] === id)), () => picked(s.runes, () => [csEd.p[3 + i]]), i + 1)),
      ] : []));
    }
    const k2 = JSON.stringify([p[0], p[1], ...info]);
    if (c2.dataset.key !== k2) {
      c2.dataset.key = k2;
      c2.replaceChildren(elm('p', 'rulab', 'Secondary'), elm('div', 'rutrees', ...runeTrees.filter((t) => t.id !== p[0]).map((t) => tree(t, (q, id) => { if (q[1] !== id) { q[1] = id; q.fill(0, 6, 8); } }))),
        ...(sec ? sec.slots.slice(1).map((s, i) => row(s.runes.map((r) => rune(r.id, r.name, pic(r), 32, secondaryRune, (id) => csEd.p[6] === id || csEd.p[7] === id)), () => picked(s.runes, () => [csEd.p[6], csEd.p[7]]), i)) : [elm('p', 'rudesc', 'Pick a second tree.')]),
        elm('p', 'rulab', 'Shards'),
        ...SHARDS.map((r, i) => row(r.map(([id, label]) => rune(id, label, (shardOf[id] || {}).icon, 24, (q) => { q[8 + i] = id; }, (x) => csEd.p[8 + i] === x)),
          () => { const s = r.find(([id]) => id === csEd.p[8 + i]); return s ? [s[1], (shardOf[s[0]] || {}).desc || ''] : null; }, i)));
    }
    for (const b of box.querySelectorAll('button')) if (b._has) b.setAttribute('aria-pressed', String(b._has()));
    for (const d of box.querySelectorAll('.rutext, .rudesc')) {
      if (!d._val) continue;
      const v = d._val(), k = JSON.stringify(v), fresh = d.dataset.v != null;
      if (d.dataset.v === k) continue;
      d.dataset.v = k;
      if (d.tagName === 'P') d.textContent = v ? v[1] : '';
      else { d.firstChild.textContent = v ? v[0] : 'Pick one'; d.firstChild.className = v ? '' : 'dim'; d.lastChild.textContent = v ? v[1] : ''; }
      if (fresh) replay(d, 'rufade');
    }
  }
  function primaryTree(q, id) {
    if (q[0] === id) return;
    if (q[1] === id) { q[1] = 0; q.fill(0, 6, 8); } // it was the secondary tree
    q[0] = id;
    q.fill(0, 2, 6);
  }
  function secondaryRune(q, id) { // two from different rows: a third row drops the one picked first
    const two = [...[q[6], q[7]].filter((k) => k && rowOf(k) !== rowOf(id)), id].slice(-2);
    [q[6], q[7]] = [two[0], two[1] || 0];
  }
  async function csSave(asNew) {
    const p = [...csEd.p];
    if (rowOf(p[6]) > rowOf(p[7])) [p[6], p[7]] = [p[7], p[6]]; // in row order
    csEd.dirty = false; // League's pages, with this one, take over again
    if (await savePage(asNew ? 0 : csEd.id, $('csPageName').value, p)) ruToast(asNew ? 'Saved as a new page' : 'Saved to League');
    renderGame();
  }
  function ruToast(text) { // over Save for 2.2 s
    const t = elm('p', 'rutoast', text);
    t.setAttribute('role', 'status');
    t.insertAdjacentHTML('afterbegin', CHECK.replace('role="img" aria-label="On in League"', 'aria-hidden="true"'));
    document.querySelector('.rusave').append(t);
    setTimeout(() => { t.classList.add('bye'); setTimeout(() => t.remove(), 210); }, 2200);
  }
  $('csPageName').addEventListener('input', () => { if (csEd) { csEd.dirty = true; renderGame(); } });
  $('csPageSave').addEventListener('click', () => csSave(false));
  $('csPageNew').addEventListener('click', () => csSave(true));
  // Spells: the one clicked goes on the key picked (D or F); if it's on the other one already, they swap, as in League
  const SPELL_KEY = { 1: 'SummonerBoost', 3: 'SummonerExhaust', 4: 'SummonerFlash', 6: 'SummonerHaste', 7: 'SummonerHeal', 11: 'SummonerSmite', 12: 'SummonerTeleport', 13: 'SummonerMana', 14: 'SummonerDot', 21: 'SummonerBarrier', 32: 'SummonerSnowball' };
  const spellPic = (id) => (SPELL_KEY[id] && ddVersion ? `${DD}/cdn/${ddVersion}/img/spell/${SPELL_KEY[id]}.png` : '');
  const csMode = () => (gfs && gfs.gameData && gfs.gameData.queue && gfs.gameData.queue.gameMode) || '';
  function csSpells(me) {
    const cur = [me.spell1Id | 0, me.spell2Id | 0], ids = (/ARAM/.test(csMode()) ? [21, 1, 3, 4, 6, 7, 13, 14, 32] : [21, 1, 3, 4, 6, 7, 11, 12, 14]).sort((a, b) => SPELLS[a].localeCompare(SPELLS[b]));
    const key = JSON.stringify([cur, spellSlot, ids, ddVersion]);
    $('csSpellsNote').textContent = noteNow('spell') || (hand.spells ? 'Your own pick. Premade won’t change your spells when you lock in.' : '');
    if ($('csSpellGrid').dataset.key === key) return;
    $('csSpellGrid').dataset.key = key;
    const pic = (id) => (spellPic(id) ? [Object.assign(new Image(), { alt: '', src: spellPic(id) })] : []);
    ['csSlotD', 'csSlotF'].forEach((id, i) => { $(id).replaceChildren(...pic(cur[i]), Object.assign(document.createElement('b'), { textContent: 'DF'[i] }), SPELLS[cur[i]] || 'None'); $(id).setAttribute('aria-pressed', String(spellSlot === i)); });
    $('csSpellGrid').replaceChildren(...ids.map((k) => mkBtn('', [...pic(k), SPELLS[k]], () => pickSpell(k), cur[spellSlot] === k)));
  }
  ['csSlotD', 'csSlotF'].forEach((id, i) => $(id).addEventListener('click', () => { spellSlot = i; renderGame(); }));
  function pickSpell(k) {
    const me = myCell();
    if (!me) return;
    const was = [me.spell1Id | 0, me.spell2Id | 0], next = [...was];
    next[spellSlot] = k;
    if (was[1 - spellSlot] === k) next[1 - spellSlot] = was[spellSlot];
    mySelection({ spell1Id: next[0], spell2Id: next[1] }, 'spell');
  }
  // Skins: the skins and chromas you own for your champion, Random skin, and a favorite per champion that goes on by
  // itself the next time you lock that champion in (csExtras)
  function csSkins(me) {
    const c = champOf(me.championId), skin = me.selectedSkinId | 0, old = !!client && !!client.version && newer('1.14.0', client.version), fav = c ? favSkins[c.key] | 0 : 0;
    const key = JSON.stringify([csx.skins, skin, c && c.id, fav, old, ddVersion]);
    if ($('csSkinGrid').dataset.key === key) return;
    $('csSkinGrid').dataset.key = key;
    const sel = csx.skins.find((x) => x.id === skin || x.ch.some(([id]) => id === skin)), favName = (csx.skins.find((x) => x.id === fav) || {}).name || ((csx.skins.flatMap((x) => x.ch).find(([id]) => id === fav) || [])[1]);
    $('csSkinsNote').textContent = noteNow('skin') || (!c ? 'Lock in a champion to pick its skin.' : old ? 'Update the app (1.14) to pick your skin here.' : !csx.skins.length ? 'Looking up your skins…' : '');
    $('csSkinGrid').replaceChildren(...(c ? csx.skins : []).map((x) => {
      const b = mkBtn('', [Object.assign(new Image(), { alt: '', loading: 'lazy', src: `${DD}/cdn/img/champion/loading/${c.id}_${x.id % 1000}.jpg` }), x.name], () => mySelection({ selectedSkinId: x.id }, 'skin'), x === sel);
      if (fav === x.id || x.ch.some(([id]) => id === fav)) b.append(Object.assign(document.createElement('span'), { className: 'fav', textContent: '★', title: 'Your favorite' }));
      return b;
    }));
    $('csChromas').replaceChildren(...(!sel ? [] : sel.ch.length ? [Object.assign(document.createElement('span'), { className: 'hint', textContent: 'Chromas' }), mkBtn('base', ['Base'], () => mySelection({ selectedSkinId: sel.id }, 'skin'), skin === sel.id),
      ...sel.ch.map(([id, n, color]) => { const b = mkBtn('', [], () => mySelection({ selectedSkinId: id }, 'skin'), id === skin); b.setAttribute('aria-label', n || 'A chroma'); b.title = n; if (/^#[0-9a-f]{3,8}$/i.test(color)) b.style.background = color; return b; })]
      : [Object.assign(document.createElement('span'), { className: 'hint', textContent: 'Chromas: you own none for this skin.' })]));
    $('csSkinRandom').hidden = csx.skins.length < 2;
    $('csSkinFav').hidden = !sel;
    $('csSkinFav').setAttribute('aria-pressed', String(!!fav && fav === skin));
    $('csSkinFav').textContent = fav && fav === skin ? '★ My favorite' : '☆ Make it my favorite';
    $('csFavNote').textContent = !c ? '' : fav && favName ? `${favName} goes on by itself the next time you lock in ${c.name}.` : `Make a skin your favorite and Premade picks it the next time you lock in ${c.name}.`;
  }
  $('csSkinRandom').addEventListener('click', () => {
    const me = myCell() || {}, list = csx.skins.filter((x) => x.id !== (me.selectedSkinId | 0) && !x.ch.some(([id]) => id === me.selectedSkinId));
    if (list.length) mySelection({ selectedSkinId: list[Math.floor(Math.random() * list.length)].id }, 'skin');
  });
  $('csSkinFav').addEventListener('click', () => {
    const me = myCell() || {}, c = champOf(me.championId);
    if (!c || !me.selectedSkinId) return;
    if (favSkins[c.key] === me.selectedSkinId) delete favSkins[c.key];
    else favSkins[c.key] = me.selectedSkinId;
    store.set('lpc-favskins', JSON.stringify(favSkins));
    renderGame();
  });
  // The enemy you click: their passive and Q, W, E and R, each with its icon, cooldown at each rank and Riot's first line
  // for it, the ultimate marked Watch this, then Riot's tips for playing against them
  function csSheet(them, at) {
    const c = champOf((them[at] || [])[0]), t = c ? riotTips(c) : null, key = JSON.stringify([c && c.id, !!t]);
    if ($('csSheet').dataset.key === key) return;
    $('csSheet').dataset.key = key;
    $('csSheet').hidden = !c;
    if (!c) return;
    $('h-sheet').textContent = t ? `${c.name}: abilities` : `${c.name}: loading…`;
    const [list, tips] = $('csSheet').querySelectorAll('ul');
    list.replaceChildren(...(t ? t.sheet : []).map((a) => {
      const li = document.createElement('li'), top = document.createElement('div');
      li.className = 'ab';
      top.className = 'abtop';
      top.append(Object.assign(document.createElement('b'), { textContent: a.key }), a.name, ...(a.cd ? [Object.assign(document.createElement('small'), { textContent: a.cd })] : []));
      li.append(a.icon ? Object.assign(new Image(), { alt: '', src: a.icon }) : document.createElement('span'), top);
      if (a.note) li.append(Object.assign(document.createElement('p'), { textContent: a.note }));
      if (a.key === 'R') li.append(Object.assign(document.createElement('span'), { className: 'watch', textContent: 'Watch this' }));
      return li;
    }));
    tips.replaceChildren(...(t ? t.enemy : []).map((x) => Object.assign(document.createElement('li'), { textContent: x })));
    tips.hidden = tips.previousElementSibling.hidden = !(t && t.enemy.length);
  }
  // The draft verdict, once both teams have locked in: you're ahead, even or behind by the draft's scores (renderAdv,
  // high elo win rates and matchups), in words only, and what each team lacks: a frontline, magic damage, crowd control
  // or engage. ponytail: "lacks" is a heuristic from Data Dragon's tags and ratings plus two short hand lists (CC, ENGAGE);
  // a champion missing from them counts as having none, so add champions there as they come up
  const ENGAGE = new Set(['Alistar', 'Amumu', 'Diana', 'Galio', 'Gragas', 'Hecarim', 'JarvanIV', 'Kennen', 'Leona', 'Lissandra', 'Malphite', 'Maokai', 'MonkeyKing', 'Nautilus', 'Nocturne', 'Ornn', 'Rakan', 'Rammus', 'Rell', 'Sejuani', 'Sion', 'Skarner', 'Thresh', 'Vi', 'Zac', 'Rumble', 'Orianna', 'Poppy', 'KSante', 'Volibear']);
  const CC = new Set([...ENGAGE, 'Ahri', 'Anivia', 'Annie', 'Ashe', 'Bard', 'Blitzcrank', 'Braum', 'Cassiopeia', 'Chogath', 'Fiddlesticks', 'Janna', 'Jax', 'Karma', 'Lulu', 'Lux', 'Milio', 'Morgana', 'Nami', 'Neeko', 'Nunu', 'Pyke', 'Renata', 'Seraphine', 'Sett', 'Swain', 'Syndra', 'TahmKench', 'Taric', 'Trundle', 'Varus', 'Veigar', 'Velkoz', 'Warwick', 'Xerath', 'Yuumi', 'Zilean', 'Zyra', 'Darius', 'Garen', 'Mordekaiser', 'Pantheon', 'Renekton', 'Shen', 'Singed', 'Urgot', 'Viego', 'Elise', 'Lillia', 'Jayce', 'Caitlyn', 'Jinx']);
  function lacksOf(ids) {
    const cs_ = ids.map(champOf).filter(Boolean), has = (f) => cs_.some(f), tag = (c, t) => (c.tags || []).includes(t);
    return [!has((c) => tag(c, 'Tank') || (tag(c, 'Fighter') && ((c.info && c.info.defense) | 0) >= 6)) && 'a frontline', !has((c) => !!c.info && c.info.magic > c.info.attack) && 'magic damage',
      !has((c) => CC.has(c.id)) && 'crowd control', !has((c) => ENGAGE.has(c.id)) && 'engage'].filter(Boolean);
  }
  const andList = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
  let advWord = ''; // ahead, even or behind, from renderAdv once both teams are in
  function renderVerdict() {
    const us = (cs.myTeam || []).map((p) => p.championId | 0).filter((c) => c > 0), them = (cs.theirTeam || []).map((p) => (p && p.championId) | 0).filter((c) => c > 0);
    const done = us.length >= (cs.myTeam || []).length && them.length >= Math.max(1, (cs.theirTeam || []).length), el = $('csVerdict');
    el.hidden = !done;
    if (!done) return;
    const a = lacksOf(us), b = lacksOf(them), dg = dodgeOrStay(), key = JSON.stringify([advWord, a, b, dg]);
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.dataset.v = advWord;
    const part = (head, l) => { const s = document.createElement('span'); s.append(head, ...(l.length ? [' lacks ', Object.assign(document.createElement('b'), { textContent: andList(l) })] : [' has a frontline, magic damage, crowd control and engage'])); return s; };
    el.replaceChildren(...(advWord ? [Object.assign(document.createElement('span'), { className: 'vword', textContent: `Draft: ${{ ahead: 'you’re ahead', even: 'even', behind: 'you’re behind' }[advWord]}` })] : []), part('Your team', a), part('Their team', b),
      ...(dg ? [Object.assign(document.createElement('span'), { className: 'dodge' })] : []));
    if (dg) el.lastChild.append(Object.assign(document.createElement('b'), { textContent: 'Dodge or stay?' }), ' ' + dg);
  }
  // Dodge or stay? (What's new 235): each locked-in draft is kept (lpc-drafts, the last 200: { g: the game, v: the
  // verdict, t: a teammate on Autofill or First time on, w: won, filled from your match history once the game is in it).
  // Drafts like this: the same verdict and t. It never dodges for you.
  function dodgeOrStay() {
    if (!advWord || !cs.gameId || cs.isCustomGame) return '';
    const tagged = (cs.myTeam || []).filter((p) => p.cellId !== cs.localPlayerCellId && !hidden(p)).map((p) => {
      const s = scoutData.get(p.puuid), k = p.championId | 0, t = s && s.games ? tagsOf(s, k, { pos: String(p.assignedPosition || '').toUpperCase(), puuid: p.puuid }).map(([, x]) => x) : [];
      const why = [t.some((x) => /^Autofill/.test(x)) && 'is on Autofill', t.some((x) => /^First time on/.test(x)) && `new to ${champName(k)}`].filter(Boolean);
      return why.length ? `${p.gameName || champName(k)} ${why.join(' and ')}` : '';
    }).filter(Boolean);
    let list = load('lpc-drafts', []);
    const g = String(cs.gameId), mine = list.find((d) => d.g === g), t = !!tagged.length;
    let changed = !mine || mine.v !== advWord || mine.t !== t;
    if (changed) list = [...list.filter((d) => d.g !== g), { g, v: advWord, t, w: null }].slice(-200);
    for (const d of list) if (d.w == null) { const x = (myHist || []).find((h) => String(h.id) === d.g); if (x) { d.w = x.win; changed = true; } }
    if (changed) store.set('lpc-drafts', JSON.stringify(list));
    return dodgeSay(list, g, advWord, tagged[0] || '');
  }
  function dodgeSay(list, g, v, who) { // who: the first tagged teammate ("Lina is on Autofill and new to Thresh"), or ''
    if (list.length < 50) return `Learning from your drafts: ${list.length} of 50 saved.`;
    const like = list.filter((d) => d.g !== g && d.w != null && d.v === v && d.t === !!who), n = like.length, x = like.filter((d) => d.w).length;
    const went = `drafts like this went ${x} of ${n} for you.`;
    return who && n >= 10 && x / n <= 0.4 ? `A dodge may be worth it: ${who}, and ${went}` : `Stay${n ? `: ${went}` : '.'}`;
  }
  function pushRemote() {
    if (!remoteConns.size) return;
    const s = remoteState(), j = JSON.stringify(s);
    if (j === remoteWas) return;
    remoteWas = j;
    for (const c of remoteConns) c.send({ ...s, now: Date.now() }); // the time it was sent, for the phone's champ select clock
  }
  function onRemote(m) {
    if (!m || typeof m !== 'object') return;
    if ((m.t === 'accept' || m.t === 'decline') && lcu === 'ReadyCheck') answerReady(m.t === 'accept');
    else if (m.t === 'hover' && Number.isInteger(m.champ)) hover(m.champ);
    else if (m.t === 'lock') lockIn(Number.isInteger(m.champ) ? m.champ : 0);
    else if (m.t === 'auto' && typeof m.on === 'boolean') { opts.autoAccept = $('optAutoAccept').checked = m.on; saveOpts(); }
    else if (m.t === 'queue' && typeof m.on === 'boolean') (m.on ? (lcu === 'Lobby' && lead() ? startQueue() : null) : lcu === 'Matchmaking' ? stopQueue() : null);
    else if (m.t === 'game' && Number.isInteger(m.id) && queueList.some((q) => q.id === m.id) && (lcu === 'None' || (lcu === 'Lobby' && lead()))) pickGame(m.id);
    else if (m.t === 'roles' && lcu === 'Lobby' && [m.first, m.second].every((r) => [...Object.keys(POS), 'FILL', 'UNSELECTED'].includes(r))) setRoles(m.first, m.second);
    else if (m.t === 'invite' && lcu === 'Lobby' && mayInvite() && friends.some((f) => f.puuid === m.puuid)) invite(friends.find((f) => f.puuid === m.puuid));
    else if (m.t === 'leave' && lcu === 'Lobby') leaveLobby();
    else if (m.t === 'trade' && typeof m.path === 'string' && typeof m.act === 'string') trade(m.path, m.id, m.act);
    else if (m.t === 'chat' && typeof m.text === 'string') sendChat(m.text);
    else if (m.t === 'call' && typeof m.lane === 'string') sendCall(m.lane);
    else if (m.t === 'timer' && typeof m.k === 'string') startTimer(m.k, true); // its key, as the overlay's strip
    else if (m.t === 'lolopen') chatOpen(m.id);
    else if (m.t === 'lolsay') chatSay(m.text);
    else if (m.t === 'lolinv' && typeof m.id === 'string') chatInvite(m.id, m.yes === true);
    else if (cs && m.t === 'spells' && [m.d, m.f].every((x) => Number.isInteger(x) && x > 0)) mySelection({ spell1Id: m.d, spell2Id: m.f }, 'spell');
    else if (cs && m.t === 'skin' && Number.isInteger(m.id) && m.id > 0) mySelection({ selectedSkinId: m.id }, 'skin');
    else if (cs && m.t === 'runerow' && ['vs', 'for', 'mine'].includes(m.g) && Number.isInteger(m.i)) { const ru = ruRows((myCell() || {}).championId | 0), r = (m.g === 'vs' ? (ru.vs || {}).rows || [] : ru[m.g])[m.i]; if (r) r.use(); }
    else if (cs && m.t === 'runefoe' && Number.isInteger(m.champ)) { ruFoe = m.champ; renderGame(); }
    else if (cs && m.t === 'runes' && Number.isInteger(m.id) && typeof m.name === 'string' && Array.isArray(m.p) && m.p.length === 11 && m.p.every((x) => Number.isInteger(x) && x > 0)) savePage(m.id, m.name, m.p);
    else if (cs && m.t === 'bench' && Number.isInteger(m.champ) && cs.benchEnabled) benchTake(m.champ);
    else if (cs && m.t === 'reroll' && cs.allowRerolling) reroll();
    else if (cs && m.t === 'dodge' && !cs.isCustomGame) dodge();
    remoteWas = '';
  }
  // the QR card: Copy link (Copied for 2 s), and New code asks first, in the card
  $('remoteCopy').addEventListener('click', () => navigator.clipboard.writeText(remoteUrl()).then(() => {
    $('remoteCopy').textContent = 'Copied';
    setTimeout(() => { $('remoteCopy').textContent = 'Copy link'; }, 2000);
  }, () => notify('Couldn’t copy the link. Select it and copy it instead.', true)));
  const remoteAsk = (on) => { $('remoteAsk').hidden = !on; $('remoteBtns').hidden = on; };
  $('remoteNew').addEventListener('click', () => remoteAsk(true));
  $('remoteKeep').addEventListener('click', () => remoteAsk(false));
  $('remoteRenew').addEventListener('click', () => {
    remoteAsk(false);
    newRemote();
    remoteFresh = true;
    if (remote) { remote.destroy(); remote = null; remoteConns.clear(); }
    remoteCheck();
  });

