  // ---- Last Card in the room's Games panel (What's new 148): 2 to 10 in the room play a color-and-number card game,
  // everyone else watches. Like chess, a game is a header (id, the players' names in seat order, seed) plus every
  // action ({t:'lc', g}); every Premade replays it with the rules below, so a wrong or out-of-turn action is refused.
  // The deck comes from the seed, so every page deals the same hands without sending them, and shows you only yours.
  // Only the player whose turn it is acts: at 30 s their own page plays the turn for them ('time'); a player who left
  // the room is dropped by the next player still here, 10 s into their turn ('drop'). Two lists that split settle on
  // the one whose first different action sorts first as JSON. ponytail: every PC can work out every hand (dev tools).
  const LC = (() => {
    const COLS = ['r', 'y', 'g', 'b'], CNAME = { r: 'red', y: 'yellow', g: 'green', b: 'blue' };
    const DECK = COLS.flatMap((c) => ['0', ...[...'123456789'].flatMap((n) => [n, n]), 'S', 'S', 'R', 'R', '+2', '+2'].map((v) => c + v))
      .concat(Array(4).fill('kW'), Array(4).fill('k+4'), 'kX', 'kX', 'kF', 'kF', 'kH', 'kH'); // 114 cards
    const VNAME = { S: 'Skip', R: 'Reverse', '+2': '+2', W: 'Wild', '+4': 'Wild +4', X: 'Swap', F: 'Freeze', H: 'Shield' };
    const val = (c) => c.slice(1);
    const cardName = (c) => (c[0] === 'k' ? VNAME[val(c)] : `${CNAME[c[0]]} ${VNAME[val(c)] || val(c)}`);
    const ord = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
    function deal(names, seed) {
      const r = chRng(seed), deck = chShuffle(DECK.slice(), r);
      const players = names.map((name) => ({ name, hand: deck.splice(0, 7), place: 0, frozen: false, shout: false, outs: 0 }));
      const top = deck.splice(deck.findIndex((c) => /^[rygb]\d$/.test(c)), 1)[0]; // the pile starts on a number card
      return { r, players, deck, pile: [top], color: top[0], dir: 1, turn: Math.floor(r() * names.length), stack: 0, drawn: -1,
        pending: null, forgot: -1, catchable: -1, shoutNext: false, places: [], dropped: [], over: false, log: [] };
    }
    const top = (S) => S.pile[S.pile.length - 1];
    const live = (S) => S.players.filter((p) => !p.place); // place: 0 still playing, 1, 2... finished, -1 dropped
    const say = (S, t) => { S.log.unshift(t); S.log.length = Math.min(S.log.length, 4); };
    const targets = (S) => S.players.map((q, j) => j).filter((j) => j !== S.turn && !S.players[j].place);
    function step(S, i, n) { while (n > 0) { i = (i + S.dir + S.players.length) % S.players.length; if (!S.players[i].place) n--; } return i; }
    function fits(S, c) {
      const t = val(top(S)), v = val(c);
      if (S.stack) return c === 'kH' || (v === '+2' && t === '+2') || (v === '+4' && (t === '+2' || t === '+4'));
      return c[0] === 'k' || c[0] === S.color || v === t;
    }
    function take(S, p, n) { // draw n; an empty deck takes the played cards under the top one, shuffled
      for (let k = 0; k < n; k++) {
        if (!S.deck.length && S.pile.length > 1) { const keep = S.pile.pop(); S.deck = chShuffle(S.pile, S.r); S.pile = [keep]; }
        if (!S.deck.length) break;
        p.hand.push(S.deck.pop());
      }
      p.shout = false;
    }
    function play(S, i, call) { // call: Last card was pressed for this play
      const p = S.players[S.turn], c = p.hand[i];
      if (S.over || S.pending || c == null || !fits(S, c) || (S.drawn >= 0 && i !== S.drawn)) return false;
      S.catchable = S.drawn = -1;
      p.outs = 0;
      p.hand.splice(i, 1);
      S.pile.push(c);
      S.forgot = p.hand.length === 1 && !call ? S.turn : -1;
      p.shout = S.shoutNext = p.hand.length === 1 && !!call;
      if (c === 'kH' && S.stack) { say(S, `${p.name} blocked +${S.stack} with a Shield.`); S.stack = 0; return pass(S, 1); }
      if (c[0] === 'k') { S.pending = { k: 'color', c }; return true; }
      S.color = c[0];
      const v = val(c);
      if (v === '+2') S.stack += 2;
      say(S, `${p.name} played ${cardName(c)}${S.stack ? `: +${S.stack} for the next player` : ''}.`);
      if (v === 'S') return pass(S, 2);
      if (v === 'R') { S.dir = -S.dir; return pass(S, live(S).length === 2 && p.hand.length ? 2 : 1); } // with 2 players, Reverse works like Skip
      return pass(S, 1);
    }
    function pickColor(S, col) {
      if (!S.pending || S.pending.k !== 'color' || !COLS.includes(col)) return false;
      const p = S.players[S.turn], c = S.pending.c;
      S.color = col;
      if (c === 'k+4') S.stack += 4;
      say(S, `${p.name} played ${cardName(c)} and picked ${CNAME[col]}${S.stack ? `: +${S.stack} for the next player` : ''}.`);
      if ((c === 'kF' || (c === 'kX' && p.hand.length)) && targets(S).length) { S.pending = { k: 'who', c }; return true; } // a last Swap swaps nothing
      return pass(S, 1);
    }
    function pickWho(S, j) {
      if (!S.pending || S.pending.k !== 'who' || !targets(S).includes(j)) return false;
      const p = S.players[S.turn], q = S.players[j];
      if (S.pending.c === 'kX') { [p.hand, q.hand] = [q.hand, p.hand]; p.shout = q.shout = false; say(S, `${p.name} swapped hands with ${q.name}.`); }
      else { q.frozen = true; say(S, `${p.name} froze ${q.name}: they miss their next turn.`); }
      return pass(S, 1);
    }
    function draw(S) {
      if (S.over || S.pending || S.drawn >= 0) return false;
      const p = S.players[S.turn], had = p.hand.length;
      S.catchable = -1;
      p.outs = 0;
      if (S.stack) { const n = S.stack; take(S, p, n); S.stack = 0; say(S, `${p.name} drew ${n} cards.`); return pass(S, 1); }
      take(S, p, 1);
      if (p.hand.length > had && fits(S, p.hand[had])) { S.drawn = had; return true; } // it fits: play it or keep it
      say(S, `${p.name} drew a card.`);
      return pass(S, 1);
    }
    function keep(S) {
      if (S.over || S.drawn < 0) return false;
      S.drawn = -1;
      say(S, `${S.players[S.turn].name} drew a card and kept it.`);
      return pass(S, 1);
    }
    function catchIt(S) { // only the player whose turn it is, before they do anything else
      const j = S.catchable;
      if (S.over || j < 0) return false;
      const q = S.players[j];
      S.catchable = -1;
      take(S, q, 2);
      say(S, `${S.players[S.turn].name} caught ${q.name} without a Last card call: +2.`);
      return true;
    }
    function pass(S, n) { // the turn ends: finishers take a place, frozen players sit one out
      const p = S.players[S.turn];
      S.pending = null;
      if (S.shoutNext && p.shout) say(S, `${p.name}: Last card!`);
      S.shoutNext = false;
      if (!p.hand.length && !p.place) { p.place = S.places.push(p.name); say(S, `${p.name} is out of cards: ${ord(p.place)} place.`); }
      if (live(S).length < 2) return end(S);
      let i = step(S, S.turn, n);
      while (S.players[i].frozen) {
        const q = S.players[i];
        q.frozen = false;
        if (S.stack) { take(S, q, S.stack); say(S, `${q.name} is frozen: draws ${S.stack} and misses the turn.`); S.stack = 0; }
        else say(S, `${q.name} is frozen and misses the turn.`);
        i = step(S, i, 1);
      }
      S.catchable = S.forgot >= 0 && S.forgot !== i && S.players[S.forgot].hand.length === 1 && !S.players[S.forgot].place ? S.forgot : -1;
      S.forgot = -1;
      S.turn = i;
      return true;
    }
    function drop(S, p, why) { // left the room, or 3 timeouts in a row: last place still open
      const had = S.players[S.turn] === p;
      p.place = -1;
      S.dropped.push(p);
      S.deck.unshift(...p.hand);
      p.hand = [];
      say(S, why);
      if (live(S).length < 2) return end(S);
      if (had) { S.pending = null; S.drawn = -1; S.catchable = -1; S.turn = step(S, S.turn, 1); }
      return true;
    }
    function end(S) {
      for (const p of live(S)) p.place = S.places.push(p.name);
      for (const p of S.dropped.slice().reverse()) p.place = S.places.push(p.name);
      Object.assign(S, { over: true, pending: null, drawn: -1, catchable: -1 });
      return true;
    }
    function bestColor(hand) { // the color you hold most of (ties: the first), the same on every page
      const n = { r: 0, y: 0, g: 0, b: 0 };
      for (const c of hand) if (c[0] !== 'k') n[c[0]]++;
      return COLS.reduce((a, b) => (n[b] > n[a] ? b : a));
    }
    function timeout(S) { // 30 s gone: Premade draws a card for you and passes
      if (S.over) return false;
      const p = S.players[S.turn], outs = p.outs + 1;
      if (S.pending && S.pending.k === 'color') pickColor(S, bestColor(p.hand));
      if (S.pending && S.pending.k === 'who') pickWho(S, targets(S)[0]);
      else if (S.drawn >= 0) keep(S);
      else if (!S.pending && S.players[S.turn] === p) { draw(S); if (S.drawn >= 0) keep(S); }
      p.outs = outs;
      if (outs >= 3 && !p.place) drop(S, p, `${p.name} ran out of time 3 turns in a row and is out of this game.`);
      return true;
    }
    function act(S, a) { // one action from a game's list -> true when the rules allow it
      if (!a || typeof a !== 'object' || S.over) return false;
      switch (a.k) {
        case 'play': return Number.isInteger(a.i) && play(S, a.i, a.call === true);
        case 'color': return pickColor(S, a.c);
        case 'who': return Number.isInteger(a.j) && pickWho(S, a.j);
        case 'draw': return draw(S);
        case 'keep': return keep(S);
        case 'catch': return catchIt(S);
        case 'time': return timeout(S);
        case 'drop': { const p = S.players[S.turn]; return drop(S, p, `${p.name} left the room and is out of this game.`); }
      }
      return false;
    }
    return { COLS, CNAME, VNAME, val, cardName, ord, deal, top, live, targets, step, fits, act };
  })();
  const LC_BIG = { S: '⊘', R: '⇄', '+2': '+2', W: '★', '+4': '+4', X: '⇅', F: '❄︎', H: '◈' };
  const LC_SUB = { S: 'skip', R: 'reverse', '+2': 'draw 2', W: 'wild', '+4': 'wild +4', X: 'swap', F: 'freeze', H: 'shield' };
  const LC_TURN = 30000;
  const LC_ORDER = 'rygbk', LC_VORD = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'S', 'R', '+2', 'W', '+4', 'X', 'F', 'H'];
  const lcSortKey = (c) => LC_ORDER.indexOf(c[0]) * 100 + LC_VORD.indexOf(LC.val(c));
  // the game -> its state now, or null when an action breaks the rules; from n on, each action must be from's
  function lcReplay(g, from, n) {
    const S = LC.deal(g.names, g.seed);
    for (let i = 0; i < g.acts.length; i++) {
      const a = g.acts[i], turn = S.players[S.turn].name;
      if (i >= n && (a && a.k === 'drop' ? from === turn || !LC.live(S).some((p) => p.name === from) : from !== turn)) return null;
      if (!LC.act(S, a)) return null;
    }
    return S;
  }
  const lcOk = (g) => g && typeof g === 'object' && typeof g.id === 'string' && /^\w{1,16}$/.test(g.id) && Array.isArray(g.names) && g.names.length >= 2 && g.names.length <= 10
    && g.names.every(chName) && new Set(g.names).size === g.names.length && Number.isInteger(g.seed) && Number.isFinite(g.at) && Array.isArray(g.acts) && g.acts.length <= 6000;

  let lcG = null, lcS = null, lcAt = 0, lcTick = 0, lcArmed = false, lcPileLen = 0, lcGame = 'chess';
  const lcOut = new Set(); // names you unticked in Who plays
  const lcHere = () => [...peers.values()].filter((p) => p.hello).map(nameOf);
  const lcMeI = () => (lcS ? lcS.players.findIndex((p) => p.name === chMe()) : -1);
  function lcTake(p, g) { // a game from someone in the room
    if (!lcOk(g)) return;
    const from = nameOf(p);
    let S;
    if (lcG && g.id === lcG.id) {
      const n = lcG.acts.length;
      let k = 0;
      while (k < n && k < g.acts.length && JSON.stringify(g.acts[k]) === JSON.stringify(lcG.acts[k])) k++;
      if (k >= g.acts.length) return; // nothing new
      if (k === n) S = lcReplay(g, from, n);
      else if (JSON.stringify(g.acts[k]) < JSON.stringify(lcG.acts[k])) S = lcReplay(g, '', Infinity); // a split: theirs sorts first, so everyone keeps theirs
    } else if (!lcG || g.at > lcG.at) S = lcReplay(g, '', Infinity); // ponytail: a new game isn't checked against who sent it; friends only
    if (S) lcApply(g, S, from);
  }
  function lcApply(g, S, from) {
    const was = lcS, same = was && lcG.id === g.id, grew = same ? g.acts.length - lcG.acts.length : 0, me = chMe();
    const meI = S.players.findIndex((p) => p.name === me), turnNow = !S.over && meI === S.turn, turnWas = same && !was.over && was.players[was.turn].name === me;
    if (grew === 1 && /^(play|draw|keep|time)$/.test(g.acts[g.acts.length - 1].k)) chSnd('flip');
    if (grew > 0 && S.over && !was.over) chSnd(meI < 0 ? 'draw' : S.players[meI].place === 1 ? 'win' : 'lose');
    else if (grew > 0 && turnNow && !turnWas) chSnd('turn', 0.25);
    if (!same) {
      lcArmed = false;
      lcPileLen = 0;
      if (meI >= 0 && from && !g.acts.length) { notify(`${from} started Last Card with you`, true); lcPick('lc'); }
    }
    if (S.over && !(same && was.over)) notify(`Last Card: ${S.places[0]} wins.`);
    else if (from && turnNow && !turnWas && document.hidden) notify('Your turn in Last Card', true);
    lcG = g;
    lcS = S;
    lcAt = performance.now();
    lcDraw();
  }
  function lcAct(a) { // your action: checked like anyone's, then sent to the room
    if (!lcG || !lcS || lcS.over) return;
    const g = { ...lcG, acts: [...lcG.acts, { ...a, ms: Math.round(performance.now() - lcAt) }] };
    const S = lcReplay(g, chMe(), lcG.acts.length);
    if (!S) return lcDraw();
    lcApply(g, S, '');
    sendOnce({ t: 'lc', g });
  }
  function lcStart(names) {
    const g = { id: Math.random().toString(36).slice(2, 12), names: chShuffle(names.slice(), Math.random), seed: (Math.random() * 2 ** 31) | 0, at: Date.now(), acts: [] };
    lcApply(g, lcReplay(g, '', 0), '');
    sendOnce({ t: 'lc', g });
  }
  function lcReset() { lcG = lcS = null; lcDraw(); }
  function lcHello(p) { const [c] = p.conns; if (lcG && c) c.send({ t: 'lc', g: lcG }); }
  function lcPick(game) {
    lcGame = game;
    for (const b of $('gamePick').children) b.setAttribute('aria-pressed', b.dataset.g === game);
    $('chBox').hidden = $('chWatch').hidden = game !== 'chess';
    $('lcBox').hidden = $('lcWatch').hidden = game !== 'lc';
    lcDraw();
  }
  function lcTicker() { // while a game is on: the turn's clock, your own timeout, and dropping a player who left
    const on = !!(lcS && !lcS.over);
    if (on && !lcTick) lcTick = setInterval(() => {
      if (!lcS || lcS.over) return lcTicker();
      const S = lcS, left = Math.max(0, LC_TURN - (performance.now() - lcAt)), turn = S.players[S.turn].name, me = chMe();
      const bar = $('lcSeats').querySelector('.lcturn .lcbar');
      if (bar) { bar.style.width = `${left / (LC_TURN / 100)}%`; bar.classList.toggle('lclow', left < 10000); }
      $('lcSecs').textContent = `${Math.ceil(left / 1000)} s`;
      $('lcSecs').classList.toggle('lclow', left < 10000);
      if (turn === me) { if (!left) lcAct({ k: 'time' }); return; }
      const here = new Set([me, ...lcHere()]);
      if (!LC.live(S).some((p) => here.has(p.name))) { if (!left) lcReset(); return; } // every player left: the watchers let it go
      if (here.has(turn) || LC_TURN - left < 10000) return;
      for (let i = LC.step(S, S.turn, 1); i !== S.turn; i = LC.step(S, i, 1)) { // the next player still in the room drops them
        if (here.has(S.players[i].name)) { if (S.players[i].name === me) lcAct({ k: 'drop' }); return; }
      }
    }, 250);
    else if (!on && lcTick) { clearInterval(lcTick); lcTick = 0; }
  }
  function lcCardEl(c, tag = 'div') {
    const el = document.createElement(tag), v = LC.val(c), big = LC_BIG[v] || v;
    el.className = 'lccard';
    el.dataset.c = c[0];
    el.append(Object.assign(document.createElement('i'), { textContent: big }), Object.assign(document.createElement('b'), { textContent: big }), Object.assign(document.createElement('i'), { textContent: big }));
    if (LC_SUB[v]) el.title = LC_SUB[v];
    return el;
  }
  const lcBack = (w, r) => { const el = document.createElement('span'); el.className = 'lcback'; el.style.cssText = `--w:${w}px;--r:${r}deg`; return el; };
  function lcSpot(S, i, meI) { // where a seat sits around the table, in %: you at the bottom left, the rest round the top in turn order
    const n = S.players.length, k = (i - Math.max(meI, 0) + n) % n;
    if (meI >= 0 && !k) return null; // .lcme: pinned to the bottom left
    const slots = meI >= 0 ? n - 1 : n, a = (meI >= 0 ? (slots === 1 ? 270 : 165 + ((k - 1) * 210) / (slots - 1)) : 90 + (k * 360) / n) * (Math.PI / 180);
    return [50 + 39 * Math.cos(a), 47 + 36 * Math.sin(a)];
  }
  function lcStatusText(me) {
    const S = lcS;
    if (S.over) return 'Game over.';
    const p = S.players[S.turn], t = LC.top(S), mine = S.turn === me;
    if (!mine) {
      const what = !S.pending ? '' : S.pending.k === 'color' ? ' is picking a color' : S.pending.c === 'kX' ? ' is picking who to swap with' : ' is picking who to freeze';
      return (me >= 0 && S.players[me].place > 0 ? `You finished ${LC.ord(S.players[me].place)}. ` : '') + (what ? p.name + what + '.' : `${p.name}’s turn.`);
    }
    if (S.pending) return S.pending.k === 'color' ? 'Pick the next color.' : S.pending.c === 'kX' ? 'Pick who to swap hands with.' : 'Pick who to freeze.';
    if (S.drawn >= 0) return `You drew ${LC.cardName(S.players[me].hand[S.drawn])}. It fits: play it or keep it.`;
    if (S.stack) return `+${S.stack} on you: stack a ${LC.val(t) === '+4' ? '+4' : '+2 or +4'}, play a Shield, or draw ${S.stack}.`;
    const v = LC.val(t);
    return `Your turn: play ${LC.CNAME[S.color]}${t[0] === 'k' ? '' : `, a ${/\d/.test(v) ? v : LC.VNAME[v]}`}, a black card, or draw.`;
  }
  function lcSeatEl(p, i) {
    const S = lcS, li = document.createElement('li'), n = p.hand.length, at = lcSpot(S, i, lcMeI());
    li.className = 'lcseat' + (at ? '' : ' lcme') + (i === S.turn && !S.over ? ' lcturn' : '') + (p.place ? ' lcdone' : '');
    if (at) li.style.cssText = `--x:${at[0]}%;--y:${at[1]}%`;
    li.setAttribute('aria-label', `${chYou(p.name)}: ${p.place > 0 ? `${LC.ord(p.place)} place` : p.place < 0 ? 'dropped' : `${n} card${n === 1 ? '' : 's'}`}`);
    const av = Object.assign(document.createElement('span'), { className: 'lcav', textContent: (p.name[0] || '?').toUpperCase() });
    av.style.setProperty('--h', [...p.name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7));
    av.append(Object.assign(document.createElement('span'), { className: 'lccount', textContent: p.place > 0 ? LC.ord(p.place) : n }));
    const fan = Object.assign(document.createElement('span'), { className: 'lcfan' }), m = Math.min(n, S.players.length > 6 ? 4 : 10);
    for (let k = 0; k < m; k++) fan.append(lcBack(24, (k - (m - 1) / 2) * 7));
    const badges = Object.assign(document.createElement('span'), { className: 'lcbadges' });
    const badge = (cls, text) => badges.append(Object.assign(document.createElement('span'), { className: 'lcbadge ' + cls, textContent: text }));
    if (p.place < 0) badge('', 'Dropped');
    if (p.frozen) badge('lcice', '❄ Frozen');
    if (p.shout && n === 1 && !p.place) badge('lcshout', 'Last card!');
    li.append(Object.assign(document.createElement('span'), { className: 'lcname', textContent: chYou(p.name) }), av, fan, badges, Object.assign(document.createElement('span'), { className: 'lcbar' }));
    return li;
  }
  function lcDraw() {
    const S = lcS, here = lcHere(), me = chMe();
    $('lcIdle').hidden = !!S;
    $('lcGame').hidden = !S;
    lcTicker();
    if (!S) {
      $('lcWatch').textContent = '';
      for (const n of lcOut) if (!here.includes(n)) lcOut.delete(n);
      const who = [me, ...here];
      $('lcWho').replaceChildren(...who.map((n) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', textContent: chYou(n), disabled: n === me, value: n });
        b.setAttribute('aria-pressed', !lcOut.has(n));
        return b;
      }));
      const n = who.filter((x) => !lcOut.has(x)).length;
      $('lcPlay').disabled = n < 2 || n > 10;
      $('lcPlay').title = n < 2 ? 'Someone else needs to be in the room' : n > 10 ? 'Up to 10 players: untick some' : '';
      return;
    }
    const meI = lcMeI(), P = S.players[meI], mine = !!P && S.turn === meI && !S.over, free = mine && !S.pending && S.drawn < 0;
    const watching = [me, ...here].filter((n) => !S.players.some((p) => p.name === n));
    $('lcWatch').textContent = watching.length ? `${watching.join(', ')} watching` : '';
    if (!P || P.hand.length !== 2) lcArmed = false;
    $('lcN').textContent = `${S.players.length} players`;
    $('lcStatus').textContent = lcStatusText(meI);
    $('lcStatusBox').classList.toggle('lcmine', mine);
    $('lcSecs').hidden = S.over;
    $('lcSeats').replaceChildren(...S.players.map(lcSeatEl));
    $('lcTable').hidden = $('lcHandBox').hidden = S.over || !P;
    if (!S.over && !P) $('lcTable').hidden = false;
    $('lcWatchNote').hidden = !!P || S.over;
    $('lcWatchNote').textContent = 'You’re watching. You’ll be dealt in next game.';
    $('lcEnd').hidden = !S.over;
    $('lcChoice').hidden = true;
    if (S.over) {
      $('lcPlaces').replaceChildren(...S.places.map((n, k) => {
        const li = document.createElement('li');
        li.append(Object.assign(document.createElement('span'), { className: 'lcn', textContent: LC.ord(k + 1) }), Object.assign(document.createElement('span'), { textContent: chYou(n) + (S.dropped.some((p) => p.name === n) ? ' (dropped)' : '') }));
        return li;
      }));
      $('lcRematch').hidden = !P;
      $('lcRematch').disabled = S.players.filter((p) => p.name === me || here.includes(p.name)).length < 2;
      return;
    }
    const shown = S.pile.slice(-3).map((c, k, a) => { const el = lcCardEl(c), at = S.pile.length - a.length + k; el.style.setProperty('--r', `${((at * 47) % 25) - 12}deg`); return el; });
    if (S.pile.length !== lcPileLen) { shown.at(-1).classList.add('chnew'); lcPileLen = S.pile.length; }
    $('lcPile').replaceChildren(...shown);
    $('lcTable').style.setProperty('--ring', `var(--card-${S.color})`);
    $('lcRing').classList.toggle('lcccw', S.dir < 0);
    $('lcColor').textContent = `Color: ${LC.CNAME[S.color]}`;
    $('lcStack').hidden = !S.stack;
    $('lcStack').textContent = `+${S.stack}`;
    $('lcDir').textContent = S.dir > 0 ? 'Order: left to right →' : 'Order: right to left ←';
    $('lcDeckN').textContent = `${S.deck.length} left`;
    $('lcDeck').disabled = !free;
    $('lcDeck').classList.toggle('lcready', free);
    $('lcLog').replaceChildren(...S.log.map((x) => Object.assign(document.createElement('li'), { textContent: x })));
    if (!P) return;

    const choose = mine && S.pending;
    $('lcChoice').hidden = !choose;
    if (choose && S.pending.k === 'color') {
      $('lcChoiceT').textContent = 'Pick the next color';
      $('lcChoiceBtns').replaceChildren(...LC.COLS.map((c) => { const b = Object.assign(document.createElement('button'), { type: 'button', className: 'lccol', textContent: LC.CNAME[c][0].toUpperCase() + LC.CNAME[c].slice(1) }); b.dataset.col = c; return b; }));
    } else if (choose) {
      $('lcChoiceT').textContent = S.pending.c === 'kX' ? 'Swap your whole hand with' : 'Freeze, so they miss their next turn';
      $('lcChoiceBtns').replaceChildren(...LC.targets(S).map((j) => { const q = S.players[j], b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: `${q.name} · ${q.hand.length} card${q.hand.length === 1 ? '' : 's'}` }); b.dataset.j = j; return b; }));
    }
    $('lcDraw').hidden = S.drawn >= 0 && mine;
    $('lcDraw').disabled = !free;
    $('lcDraw').textContent = mine && S.stack ? `Draw ${S.stack}` : 'Draw a card';
    $('lcKeep').hidden = !(mine && S.drawn >= 0);
    $('lcLast').hidden = !(mine && !S.pending && P.hand.length === 2);
    $('lcLast').setAttribute('aria-pressed', lcArmed);
    $('lcLast').textContent = lcArmed ? 'Last card! ✓' : 'Last card!';
    $('lcCatch').hidden = !(mine && S.catchable >= 0);
    if (S.catchable >= 0) $('lcCatch').textContent = `Catch ${S.players[S.catchable].name}!`;
    $('lcHand').classList.toggle('lcwait', !mine);
    if (P.place > 0) return $('lcHand').replaceChildren(Object.assign(document.createElement('p'), { className: 'hint', textContent: `You’re out of cards: ${LC.ord(P.place)} place. You’re watching the rest.` }));
    const order = P.hand.map((c, i) => i).sort((a, b) => lcSortKey(P.hand[a]) - lcSortKey(P.hand[b])), mid = (order.length - 1) / 2, tilt = Math.min(4, 30 / order.length);
    $('lcHand').replaceChildren(...order.map((i, k) => {
      const c = P.hand[i], ok = mine && !S.pending && LC.fits(S, c) && (S.drawn < 0 || i === S.drawn), b = lcCardEl(c, 'button');
      b.type = 'button';
      b.style.cssText = `--r:${(k - mid) * tilt}deg;--arc:${Math.round((k - mid) ** 2 * tilt * 0.35)}px`;
      b.dataset.i = i;
      b.classList.add(ok ? 'lcok' : 'lcno');
      b.setAttribute('aria-label', LC.cardName(c) + (ok ? '' : ', can’t be played now'));
      if (!ok) b.setAttribute('aria-disabled', 'true');
      return b;
    }));
  }
  $('lcRules').replaceChildren(...[['g7', 'Match the top card’s color, number or symbol. Black cards go on anything, and you pick the next color.'],
    ['rS', 'Skip: the next player misses a turn.'], ['yR', 'Reverse: the order turns around. With 2 players it works like Skip.'],
    ['b+2', '+2: the next player draws 2, or stacks a +2 or +4 to pass the total on.'], ['kW', 'Wild: pick the next color.'],
    ['k+4', 'Wild +4: pick the color. The next player draws 4, or stacks another +4.'],
    ['kX', 'Swap: pick the color, then trade your whole hand with a player you pick.'],
    ['kF', 'Freeze: pick the color, then a player you pick misses their next turn.'],
    ['kH', 'Shield: when a +2 or +4 hits you, play it and you draw nothing. Any other time it works like a Wild.'],
    ['', 'Can’t play? Draw 1. If it fits, you can play it straight away.'],
    ['', 'Two cards left? Press Last card as you play one. Forget, and the next player can catch you: +2.'],
    ['', 'Out of cards takes the next place. The rest play on until one is left. 30 seconds a turn, and 3 timeouts in a row drop you.']].map(([c, text]) => {
    const li = document.createElement('li');
    li.append(c ? lcCardEl(c) : document.createElement('span'), Object.assign(document.createElement('span'), { textContent: text }));
    return li;
  }));
  $('gamePick').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) lcPick(b.dataset.g); });
  $('lcWho').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (lcOut.has(b.value)) lcOut.delete(b.value); else lcOut.add(b.value); lcDraw(); });
  $('lcPlay').addEventListener('click', () => { const names = [chMe(), ...lcHere()].filter((n) => !lcOut.has(n)); if (names.length >= 2 && names.length <= 10) lcStart(names); });
  $('lcRematch').addEventListener('click', () => { if (!lcS) return; const here = [chMe(), ...lcHere()], names = lcS.players.map((p) => p.name).filter((n) => here.includes(n)); if (names.length >= 2) lcStart(names); });
  $('lcClose').addEventListener('click', lcReset);
  $('lcHand').addEventListener('click', (e) => { const b = e.target.closest('button.lccard'); if (b && b.classList.contains('lcok')) { const call = lcArmed; lcArmed = false; lcAct({ k: 'play', i: +b.dataset.i, call }); } });
  $('lcChoiceBtns').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) lcAct(b.dataset.col ? { k: 'color', c: b.dataset.col } : { k: 'who', j: +b.dataset.j }); });
  for (const id of ['lcDraw', 'lcDeck']) $(id).addEventListener('click', () => lcAct({ k: 'draw' }));
  $('lcKeep').addEventListener('click', () => lcAct({ k: 'keep' }));
  $('lcCatch').addEventListener('click', () => lcAct({ k: 'catch' }));
  $('lcLast').addEventListener('click', () => { lcArmed = !lcArmed; lcDraw(); });

  // Watch together (What's new 150): one YouTube video for the room. Each Premade plays it straight from YouTube (the
  // IFrame Player API, loaded the first time someone watches) and the room only shares the state, {t:'wt', w}, the whole
  // of it on every change: w = { id, n, v (video), title, on (playing), at (seconds when it changed), r (speed),
  // q (Up next), who (started it), by, did, x (the title a did is about) }. The highest n wins, on a tie the smaller by.
  // Each page keeps an anchor (when w arrived) and seeks its own player when it's more than 1.5 s off: that's the
  // catch-up after an ad or a stall, and for late joiners. Nothing the player does by itself is sent, except a pause or
  // play from a click on the video. YouTube's rules: each friend presses Join, the player is never hidden or covered.
  const WT_ID = /^[\w-]{11}$/, WT_R = [0.5, 0.75, 1, 1.25, 1.5, 2];
  let wt = null, wtAt = 0, wtJoined = false, wtP = null, wtReady = false, wtLoaded = '', wtCmd = 0, wtSeekAt = 0, wtTick = 0, wtAC = null, wtRO = null, wtApiP = null, wtTitle = '', wtSeeking = false, wtNewAt = 0;
  let wtVol = Math.min(100, Math.max(0, +(store.get('lpc-wt-vol') ?? 70))), wtCc = store.get('lpc-wt-cc') === '1', wtSpot = store.get('lpc-wt-corner') || 'br';
  const wtNow = () => (!wt ? 0 : wt.on ? wt.at + ((performance.now() - wtAt) / 1000) * wt.r : wt.at);
  const wtName = (w) => w.title || (w.v === wtLoaded && wtTitle) || 'a YouTube video';
  function wtClean(w) { // what a friend sent, checked
    if (!w || typeof w !== 'object' || typeof w.id !== 'string' || !Number.isInteger(w.n) || w.n < 1) return null;
    const s = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
    return {
      id: s(w.id, 12), n: w.n, v: WT_ID.test(w.v) ? w.v : '', title: s(w.title, 200), on: w.on === true, at: Number.isFinite(w.at) ? Math.max(0, w.at) : 0,
      r: WT_R.includes(w.r) ? w.r : 1, q: Array.isArray(w.q) ? w.q.filter((i) => i && WT_ID.test(i.v)).slice(0, 50).map((i) => ({ v: i.v, title: s(i.title, 200), by: s(i.by, 24) })) : [],
      who: s(w.who, 24), by: s(w.by, 24), did: s(w.did, 12), x: s(w.x, 200),
    };
  }
  function wtTake(p, raw) {
    const w = wtClean(raw);
    if (!w || (wt && (w.n < wt.n || (w.n === wt.n && w.by >= wt.by)))) return; // older, or lost the tie
    const was = wt;
    if (!was || was.v !== w.v) wtNewAt = performance.now();
    wtSet(w);
    if (w.v && (!was || !was.v) && w.did === 'start') notify(`${w.who} is watching: ${wtName(w)}`, true);
    if (w.did === 'end') notify(`${w.by} ended Watch together`);
    if (w.did === 'blocked') notify(`“${w.x || 'That video'}” can’t play outside YouTube, so it was skipped`);
  }
  function wtSet(w) { wt = w; wtAt = performance.now(); if (!w.v) wtJoined = false; wtShow(); }
  function wtChange(ch, did) { // your change, for the whole room
    const base = wt || { id: Math.random().toString(36).slice(2, 12), n: 0, v: '', title: '', on: false, at: 0, r: 1, q: [], who: '', x: '' };
    const w = { ...base, at: wtNow(), x: '', ...ch, n: base.n + 1, by: chMe(), did };
    wtSet(w);
    sendOnce({ t: 'wt', w });
  }
  function wtHello(p) { const [c] = p.conns; if (wt && wt.v && c) c.send({ t: 'wt', w: { ...wt, at: wtNow() } }); }
  function wtReset() { wt = null; wtJoined = false; wtShow(); }
  const wtNextOf = (ch = {}) => (wt.q.length ? { v: wt.q[0].v, title: wt.q[0].title, q: wt.q.slice(1), at: 0, on: true, ...ch } : null);
  function wtSaid() {
    const w = wt, t = `“${w.x || wtName(w)}”`;
    return ({
      start: `${w.by} started it`, play: `${w.by} played`, pause: `${w.by} paused`, seek: `${w.by} moved to ${mmss(w.at)}`, speed: `${w.by} set the speed to ${w.r}×`,
      next: `${w.by} skipped to the next video`, now: `${w.by} played ${t} now`, add: `${w.by} added ${w.x || 'a video'} to Up next`, rm: `${w.by} removed ${t} from Up next`,
      ended: 'Up next is on', over: 'That was the last video. Find another one, or End for everyone.', blocked: `${t} can’t play outside YouTube (its owner turned that off, or it’s age-restricted), so it was skipped`,
    })[w.did] || '';
  }

  // your picks: from the app's YouTube window, or a YouTube link in the room chat; a playlist adds its videos from the
  // one picked on (at most 50), read by a player that's only cued, never played, off the page
  async function wtPick(v, list) {
    if (!room) return notify('Join a room first, then pick a video', true);
    let ids = [v];
    if (list) ids = await wtApi().then(() => new Promise((ok) => {
      const box = document.createElement('div'), el = document.createElement('div');
      box.className = 'wtprobe';
      box.append(el);
      document.body.append(box);
      let p = null;
      const end = (l) => { clearTimeout(t); try { p.destroy(); } catch {} box.remove(); const i = l.indexOf(v); ok((i >= 0 ? l.slice(i) : [v, ...l]).filter((x) => WT_ID.test(x)).slice(0, 50)); };
      const t = setTimeout(() => end([]), 8000);
      p = new YT.Player(el, { width: 200, height: 200, events: { onReady: () => p.cuePlaylist({ list, listType: 'playlist' }), onStateChange: (e) => { if (e.data === 5) end(p.getPlaylist() || []); } } });
    })).catch(() => [v]);
    const titles = await Promise.all(ids.map((id) => (client && client.ytTitle ? client.ytTitle(id).catch(() => '') : '')));
    const items = ids.map((id, i) => ({ v: id, title: titles[i] || '', by: chMe() }));
    if (!wt || !wt.v) {
      wtJoined = true;
      wtChange({ v: items[0].v, title: items[0].title, q: items.slice(1), at: 0, on: true, r: 1, who: chMe() }, 'start');
    } else wtChange({ q: [...wt.q, ...items].slice(0, 50), x: items.length > 1 ? `${items.length} videos` : `“${items[0].title || 'a video'}”` }, 'add');
  }
  function wtFind() {
    if (client && client.youtube) return client.youtube();
    notify(client ? 'Finding videos needs the newest Premade app: it updates by itself, then restart it.' : 'Finding videos needs the Premade app on a PC. Here you can join, watch and control what a friend on a PC starts.', true);
  }

  // the player: one YouTube frame in #wtBox, outside the room, so it's never moved in the page (that would reload it);
  // it's only placed, over the Watch panel's slot while that's on screen, else in a corner of the page
  function wtApi() {
    if (window.YT && YT.Player) return Promise.resolve();
    return (wtApiP ||= new Promise((ok, no) => {
      window.onYouTubeIframeAPIReady = ok;
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => { wtApiP = null; s.remove(); no(new Error('YouTube didn’t load')); };
      document.head.append(s);
    }));
  }
  async function wtOpen() {
    if (wtAC) return;
    wtAC = new AbortController();
    const sig = { signal: wtAC.signal, passive: true };
    main.addEventListener('scroll', wtPlace, sig);
    window.addEventListener('resize', wtPlace, sig);
    document.addEventListener('fullscreenchange', wtPlace, sig);
    wtRO = new ResizeObserver(() => wtPlace());
    wtRO.observe($('wtSlot'));
    wtRO.observe($('wtBox'));
    $('wtBox').hidden = false;
    $('wtVol').value = wtVol;
    $('wtCc').setAttribute('aria-pressed', wtCc);
    wtPlace();
    try { await wtApi(); } catch { $('wtNote').textContent = 'YouTube didn’t load. Check your internet, then Close and Join again.'; return; }
    if (!wtAC || wtP) return; // closed meanwhile
    const el = document.createElement('div');
    $('wtPlayer').replaceChildren(el);
    wtP = new YT.Player(el, {
      width: '100%', height: '100%',
      playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0, cc_load_policy: wtCc ? 1 : 0, origin: location.origin },
      events: {
        onReady: () => { wtReady = true; wtP.setVolume(wtVol); wtSync(); },
        onStateChange: wtState,
        onError: (e) => {
          // ponytail: an error says nothing of which video it's about, so one coming just after a friend moved the room on
          // is taken for the old video's; the friend's own player reports the new one's
          if (!wt || wt.v !== wtLoaded || ![2, 5, 100, 101, 150].includes(e.data) || performance.now() - wtNewAt < 700) return;
          const x = wtName(wt);
          wtChange({ ...(wtNextOf() || { v: '', title: '', on: false }), x }, 'blocked');
          notify(`“${x}” can’t play outside YouTube, so it was skipped`);
        },
      },
    });
    wtTick = setInterval(wtTicked, 500);
  }
  function wtStop() {
    if (!wtAC) return;
    if (document.fullscreenElement === $('wtBox')) document.exitFullscreen().catch(() => {});
    wtAC.abort();
    wtAC = null;
    wtRO.disconnect();
    wtRO = null;
    clearInterval(wtTick);
    try { if (wtP) wtP.destroy(); } catch {}
    wtP = null;
    wtReady = false;
    wtLoaded = wtTitle = '';
    $('wtPlayer').replaceChildren();
    $('wtBox').hidden = true;
  }
  function wtSync() { // this page's player to the room's spot
    if (!wtReady || !wt || !wt.v) return;
    const t = wtNow(), now = performance.now();
    if (wtLoaded !== wt.v) {
      wtLoaded = wt.v;
      wtTitle = '';
      wtCmd = wtSeekAt = now;
      if (wt.on) wtP.loadVideoById(wt.v, t); else wtP.cueVideoById(wt.v, t);
    } else {
      const st = wtP.getPlayerState();
      if (st !== 0 && Math.abs(wtP.getCurrentTime() - t) > 1.5 && now - wtSeekAt > 3000) { wtCmd = wtSeekAt = now; wtP.seekTo(t, true); }
      if (wt.on && st !== 1 && st !== 3 && st !== 0) { wtCmd = now; wtP.playVideo(); }
      if (!wt.on && (st === 1 || st === 3)) { wtCmd = now; wtP.pauseVideo(); }
    }
    if (wtP.getPlaybackRate() !== wt.r) wtP.setPlaybackRate(wt.r);
  }
  function wtState(e) {
    if (!wt || !wt.v || wt.v !== wtLoaded) return;
    if (e.data === 1 && !wtTitle) { wtTitle = (wtP.getVideoData() || {}).title || ''; wtShow(); }
    if (e.data === 0 && wtNow() < wtP.getDuration() - 3) return; // an old video's end, or someone moved back
    if (e.data === 0) return wtChange(wtNextOf() || { on: false, at: wtP.getDuration() }, wt.q.length ? 'ended' : 'over');
    if (performance.now() - wtCmd < 1500) return; // what we asked for
    if (e.data === 2 && wt.on) wtChange({ on: false, at: wtP.getCurrentTime() }, 'pause'); // a click on the video
    else if (e.data === 1 && !wt.on) wtChange({ on: true, at: wtP.getCurrentTime() }, 'play');
  }
  function wtTicked() {
    if (!wtReady) return;
    wtSync();
    const d = wtP.getDuration() || 0, t = Math.min(wtNow(), d || Infinity);
    if (!wtSeeking) { $('wtSeek').max = Math.floor(d); $('wtSeek').value = Math.floor(t); }
    $('wtTime').textContent = mmss(t);
    $('wtDur').textContent = mmss(d);
  }
  function wtPlace() {
    if (!wtAC) return;
    const box = $('wtBox'), z = main.currentCSSZoom || 1;
    if (document.fullscreenElement === box) return;
    const slot = $('wtSlot'), r = slot.getBoundingClientRect(), m = main.getBoundingClientRect();
    const seen = !$('roomView').hidden && !$('wtSlot').hidden && r.width > 0 && Math.min(r.bottom, m.bottom) - Math.max(r.top, m.top) >= r.height / 2;
    box.classList.toggle('corner', !seen);
    if (seen) {
      Object.assign(box.style, { left: `${r.left / z}px`, top: `${r.top / z}px`, width: `${r.width / z}px` });
      slot.style.height = `${box.offsetHeight}px`;
      return;
    }
    box.style.width = '';
    const w = box.offsetWidth * z, h = box.offsetHeight * z, gap = 12 * z;
    const x = wtSpot[1] === 'l' ? m.left + gap : m.right - w - gap, y = wtSpot[0] === 't' ? m.top + gap : m.bottom - h - gap;
    Object.assign(box.style, { left: `${Math.max(0, x) / z}px`, top: `${Math.max(0, y) / z}px` });
  }

  // the Watch panel, the Join banner and Up next
  function wtShow() {
    const on = !!(wt && wt.v);
    $('roomWatch').hidden = !on;
    if (!on) { wtStop(); $('wtQueue').replaceChildren(); return; }
    $('wtTitle').textContent = wtName(wt);
    $('wtWho').textContent = wtSaid();
    $('wtNote').textContent = '';
    $('wtJoinBox').hidden = wtJoined;
    $('wtJoinText').textContent = `${wt.who || 'Someone'} is watching: ${wtName(wt)}`;
    $('wtSlot').hidden = !wtJoined;
    $('wtPlay').textContent = $('wtMiniPlay').textContent = wt.on ? 'Pause' : 'Play';
    $('wtSpeed').value = String(wt.r);
    $('wtQueue').replaceChildren(...wt.q.map((i, n) => {
      const li = document.createElement('li'), img = document.createElement('img'), b = document.createElement('span');
      img.src = `https://i.ytimg.com/vi/${i.v}/default.jpg`;
      img.alt = '';
      img.loading = 'lazy';
      b.textContent = `${n + 1}. ${i.title || 'YouTube video'}${i.by ? ` (${i.by})` : ''}`;
      li.append(img, b);
      for (const [k, t] of [['now', 'Play now'], ['rm', 'Remove']]) { const x = document.createElement('button'); x.className = 'btn small'; x.type = 'button'; x.dataset.k = k; x.dataset.v = i.v; x.textContent = t; li.append(x); }
      return li;
    }));
    if (wtJoined) { wtOpen(); wtSync(); } else wtStop();
    wtPlace();
  }
  $('wtBtn').addEventListener('click', wtFind);
  $('wtFind').addEventListener('click', wtFind);
  $('wtJoin').addEventListener('click', () => { wtJoined = true; wtShow(); });
  for (const id of ['wtClose', 'wtLeave']) $(id).addEventListener('click', () => { wtJoined = false; wtShow(); });
  $('wtEnd').addEventListener('click', () => wt && wtChange({ v: '', title: '', q: [], on: false, at: 0 }, 'end'));
  for (const id of ['wtPlay', 'wtMiniPlay']) $(id).addEventListener('click', () => wt && wt.v && wtChange({ on: !wt.on }, wt.on ? 'pause' : 'play'));
  $('wtNext').addEventListener('click', () => { const n = wt && wt.v && wtNextOf(); if (n) wtChange(n, 'next'); else $('wtNote').textContent = 'Nothing in Up next yet.'; });
  $('wtSeek').addEventListener('input', () => { wtSeeking = true; $('wtTime').textContent = mmss(+$('wtSeek').value); });
  $('wtSeek').addEventListener('change', () => { wtSeeking = false; if (wt && wt.v) wtChange({ at: +$('wtSeek').value }, 'seek'); });
  $('wtSpeed').addEventListener('change', () => wt && wt.v && wtChange({ r: +$('wtSpeed').value }, 'speed'));
  $('wtVol').addEventListener('input', () => { wtVol = +$('wtVol').value; store.set('lpc-wt-vol', String(wtVol)); if (wtReady) wtP.setVolume(wtVol); });
  $('wtCc').addEventListener('click', () => {
    wtCc = !wtCc;
    store.set('lpc-wt-cc', wtCc ? '1' : '0');
    $('wtCc').setAttribute('aria-pressed', wtCc);
    if (wtReady) { if (wtCc) wtP.loadModule('captions'); else wtP.unloadModule('captions'); }
  });
  $('wtFull').addEventListener('click', () => { $('wtBox').classList.remove('corner'); $('wtBox').requestFullscreen().catch(() => {}); });
  $('wtBack').addEventListener('click', () => { view('voice'); $('roomWatch').scrollIntoView({ block: 'start' }); wtPlace(); });
  $('wtQueue').addEventListener('click', (e) => {
    const b = e.target.closest('button'), i = b && wt ? wt.q.findIndex((x) => x.v === b.dataset.v) : -1;
    if (i < 0) return;
    const it = wt.q[i], q = wt.q.filter((_, j) => j !== i);
    if (b.dataset.k === 'rm') wtChange({ q, x: it.title }, 'rm');
    else wtChange({ v: it.v, title: it.title, q, at: 0, on: true, x: it.title }, 'now');
  });
  $('chatLog').addEventListener('click', (e) => { const b = e.target.closest('button[data-wt]'); if (b) wtPick(b.dataset.wt, b.dataset.list || ''); });
  $('wtGrip').addEventListener('pointerdown', (e) => {
    const box = $('wtBox'), z = main.currentCSSZoom || 1, dx = e.clientX - box.getBoundingClientRect().left, dy = e.clientY - box.getBoundingClientRect().top;
    $('wtGrip').setPointerCapture(e.pointerId);
    const move = (ev) => Object.assign(box.style, { left: `${(ev.clientX - dx) / z}px`, top: `${(ev.clientY - dy) / z}px` });
    const up = (ev) => {
      $('wtGrip').removeEventListener('pointermove', move);
      const m = main.getBoundingClientRect();
      wtSpot = (ev.clientY < (m.top + m.bottom) / 2 ? 't' : 'b') + (ev.clientX < (m.left + m.right) / 2 ? 'l' : 'r');
      store.set('lpc-wt-corner', wtSpot);
      wtPlace();
    };
    $('wtGrip').addEventListener('pointermove', move);
    $('wtGrip').addEventListener('pointerup', up, { once: true });
  });
  if (client && client.on) client.on('yt-pick', (p) => { if (p && WT_ID.test(p.v)) wtPick(p.v, typeof p.list === 'string' ? p.list : ''); });

  // Balance teams: each player's Solo/Duo rank as a number (Iron IV 0 LP is 0, Diamond I 99 LP 2,799, Master and up
  // 2,800 plus their LP); anyone whose rank isn't known (no desktop app with League, unranked, or not shared) counts as
  // the room's average. The teams are a random one of the most even splits, within half a division.
  const DIVS = ['IV', 'III', 'II', 'I'];
  const rating = (rk) => (!rk ? null : TIERS.indexOf(rk[0]) >= 7 ? 2800 + rk[2] : TIERS.indexOf(rk[0]) * 400 + Math.max(0, DIVS.indexOf(rk[1])) * 100 + Math.min(99, rk[2]));
  const ratingText = (r) => (r >= 2800 ? 'Master or higher' : `${cap(TIERS[Math.floor(r / 400)])} ${DIVS[Math.floor((r % 400) / 100)]}`);
  const myRk = () => { const q = rankNow && rankNow.RANKED_SOLO_5x5; return q && TIERS.includes(q.tier) ? [q.tier, q.division || '', q.leaguePoints | 0] : null; };
  const rkOf = (s) => (s === slot ? myRk() : ((slotted(s) || {}).lol || {}).rk || null);
  function split(rs) { // ratings (null when not known) -> [team 1, team 2], as indexes into rs
    const known = rs.filter((r) => r != null), avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 1000, v = rs.map((r) => (r == null ? avg : r));
    const all = v.reduce((a, b) => a + b, 0), ways = [];
    for (let m = 0; m < 1 << v.length; m++) {
      let c = 0, s = 0;
      for (let i = 0; i < v.length; i++) if (m & (1 << i)) { c++; s += v[i]; }
      if (c === Math.floor(v.length / 2)) ways.push([Math.abs(all - 2 * s), m]);
    }
    const best = Math.min(...ways.map(([d]) => d)), [, m] = shuffled(ways.filter(([d]) => d <= best + 50))[0];
    return [[...v.keys()].filter((i) => m & (1 << i)), [...v.keys()].filter((i) => !(m & (1 << i)))];
  }
  function takeTeams(t) {
    if (!t || typeof t !== 'object' || !Number.isInteger(t.n) || t.n <= teams.n || !slotsOk(t.a) || !slotsOk(t.b)) return;
    teams = { n: t.n, a: t.a, b: t.b, l: t.l === true }; // l: by the inhouse ladder
    renderRoomGames();
  }
  // the teams, while everyone in the room is on one (someone who joined since means balancing again)
  const teamsHere = () => { const h = roomSlots(), a = teams.a.filter((s) => h.includes(s)), b = teams.b.filter((s) => h.includes(s)); return teams.n && a.length + b.length === h.length ? { a, b } : null; };
  function balance() { // by the inhouse ladder once 2 of the room are on it (Customs), else by League's ranks
    const here = roomSlots();
    if (!isHost() || here.length < 2) return;
    const lr = here.map(ladderOf), l = lr.filter((r) => r != null).length >= 2, [a, b] = split(l ? lr : here.map((s) => rating(rkOf(s))));
    takeTeams({ n: teams.n + 1, a: a.map((i) => here[i]), b: b.map((i) => here[i]), l });
    send(meMsg());
  }

  // Role roulette: a random role each, different within each team (the balanced teams, or groups of five); in the
  // desktop app, one click puts yours first in League's lobby, with Fill second. Best roles (b) does the same with the
  // roles that fit each team best: each player's win rate in each role from their recent games (lolShare's rl), pulled
  // toward 50% and counting for less below 10 games, summed over the team, the best of every way to hand them out
  const ROLES = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
  function takeRoles(r) {
    if (!r || typeof r !== 'object' || !Number.isInteger(r.n) || r.n <= roles.n || !r.map || typeof r.map !== 'object') return;
    const map = {};
    for (const [k, v] of Object.entries(r.map)) if (/^\d$/.test(k) && ROLES.includes(v)) map[k] = v;
    roles = { n: r.n, map, b: r.b === true };
    if (map[slot]) notify(`${roles.b ? 'Best roles' : 'Role roulette'}: you’re ${POS[map[slot]]}.`, true);
    renderRoomGames();
  }
  const roleGroups = () => { const here = roomSlots(), t = teamsHere(); return t ? [t.a, t.b] : here.filter((_, i) => i % 5 === 0).map((_, i) => here.slice(i * 5, i * 5 + 5)); };
  function spinRoles() {
    if (!isHost()) return;
    const map = {};
    for (const g of roleGroups()) { const r = shuffled(ROLES); g.forEach((s, i) => { map[s] = r[i % 5]; }); }
    takeRoles({ n: roles.n + 1, map });
    send(meMsg());
  }
  const rlOf = (s) => (s === slot ? (lolShare() || {}).rl : ((slotted(s) || {}).lol || {}).rl) || null; // [games, wins] in each role
  const perms = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
  function bestRoles() {
    if (!isHost()) return;
    const fit = (s, i) => { const [n, w] = (rlOf(s) || [])[i] || [0, 0]; return ((w + 1) / (n + 2)) * (Math.min(n, 10) / 10); }, map = {};
    for (const g of roleGroups()) { // shuffled first, so equally good ways (no games known) come out at random
      const [, best] = shuffled(perms([0, 1, 2, 3, 4])).reduce((b, p) => { const v = g.reduce((t, s, i) => t + fit(s, p[i]), 0); return v > b[0] ? [v, p] : b; }, [-1, null]);
      g.forEach((s, i) => { map[s] = ROLES[best[i]]; });
    }
    takeRoles({ n: roles.n + 1, map, b: true });
    send(meMsg());
  }
  const roleRecord = (s, r) => { const [n, w] = (rlOf(s) || [])[ROLES.indexOf(r)] || [0, 0]; return n ? `${plural(n, 'recent game')}, ${pct(w / n)} won` : 'no recent games there'; };
  const canSetRole = () => !!roles.map[slot] && lcuOn() && lcu === 'Lobby' && !!(lobby && lobby.gameConfig && lobby.gameConfig.showPositionSelector);
  async function setRole() {
    const r = roles.map[slot];
    if (!r) return;
    const res = await lcuAsk('PUT', '/lol-lobby/v2/lobby/members/localMember/position-preferences', { firstPreference: r, secondPreference: 'FILL' });
    notify(okStatus(res) ? `League: ${POS[r]} first, Fill second.` : 'League didn’t take the role. It only works in a lobby where you pick roles.', true);
  }

