  // ---- room games (League, Proximity voice), started by the host: Balance teams (two even custom-game teams from everyone's Solo/Duo
  // rank), Role roulette, a Mock draft and an MVP vote; and Room awards after each game. The host's 'me'
  // message carries the teams (tm), roles (ro) and the MVP's crown (mv), numbered (n) so the newest wins and newcomers
  // get them. The draft and the vote run on the host's page: {t:'draft'} the draft so far, {t:'draftA'} a
  // ban or pick for the host, {t:'draftEnd'}; {t:'mvp'} a vote, {t:'mvpV'} a vote for the host, {t:'mvpR'} the result.
  // The host's page takes its own messages too (hostSay), so the host plays like everyone else.
  const isHost = () => !!peer && hostSlot() === slot;
  const roomSlots = () => [slot, ...[...peers.values()].filter((p) => p.hello).map((p) => p.slot)].sort((a, b) => a - b);
  const slotName = (s) => (s === slot ? `${myName || 'You'} (you)` : nameOf(slotted(s) || { slot: s }));
  const shuffled = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const allChamps = () => [...new Set(Object.values(ddChamp))].sort((a, b) => a.name.localeCompare(b.name));
  const slotsOk = (l) => Array.isArray(l) && l.length <= SLOTS && l.every((s) => Number.isInteger(s) && s >= 0 && s < SLOTS);
  function hostSay(m) { sendOnce(m); gameMsg(slot, m); }
  function gameMsg(from, m) { // from: the sender's slot
    const host = from === hostSlot(), now = performance.now();
    if (m.t === 'draft' && host && Number.isFinite(m.n) && slotsOk(m.blue) && slotsOk(m.red) && Number.isInteger(m.step) && m.step >= 0 && m.step <= DRAFT.length
      && Array.isArray(m.acts) && m.acts.length === m.step && m.acts.every((c) => typeof c === 'string' && /^[A-Za-z0-9]{0,30}$/.test(c))) {
      if (!dv || dv.n !== m.n) { ddSoon(); $('draftFind').value = ''; }
      dv = { n: m.n, blue: m.blue, red: m.red, step: m.step, acts: m.acts, ends: now + Math.min(DRAFT_MS, +m.left || 0), over: false };
    } else if (m.t === 'draftA' && isHost() && draft && m.n === draft.n) draftAct(from, m.step, typeof m.c === 'string' ? m.c : '');
    else if (m.t === 'draftEnd' && host && dv && dv.n === m.n) dv.over = true;
    else if (m.t === 'mvp' && host && Number.isFinite(m.n) && slotsOk(m.c) && m.c.length >= 2) {
      vv = { n: m.n, c: m.c, ends: now + Math.min(MVP_MS, +m.left || 0), mine: -1, over: false, w: -1, counts: {} };
      notify('Vote for the MVP of the last game, under your room.', true);
    } else if (m.t === 'mvpV' && isHost() && vote && m.n === vote.n && vote.c.includes(m.v) && m.v !== from && roomSlots().includes(from)) {
      vote.votes.set(from, m.v);
      voteCheck();
    } else if (m.t === 'mvpR' && host && vv && vv.n === m.n && !vv.over) {
      Object.assign(vv, { over: true, w: Number.isInteger(m.w) && vv.c.includes(m.w) ? m.w : -1, counts: scoresOk(m.counts) });
      if (vv.w >= 0) notify(vv.w === slot ? 'You’re the MVP of the last game! You wear the crown next game.' : `${slotName(vv.w)} is the MVP of the last game and wears the crown next game.`, true);
    } else return;
    renderRoomGames();
  }

  // ---- Chess in the room's Games panel (What's new 145): two in the room play, everyone else watches. A game is a
  // header (id, the players' names, mode, clock, seed) plus every action so far; after each action the player sends the
  // whole game ({t:'chess', g}) and every Premade replays it with the same rules, so an illegal or out-of-order list
  // is refused. Whoever joins gets the game from everyone there (hello). Card Chess flips cards from a deck shuffled by
  // the seed, so everyone gets the same cards without the deck being sent. Clocks belong to the players' names
  // (Reverse swaps armies, not clocks); each action carries the milliseconds since the one before (ms), charged to
  // whoever's turn it was. Sides are kept by name, as slots change when someone rejoins.
  const CH_FILES = 'abcdefgh', CH_GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
  const CH_NAME = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' }, CH_WORTH = { K: 0, Q: 9, R: 5, B: 3, N: 3, P: 1 };
  const CH_START = 'rnbqkbnrpppppppp' + '.'.repeat(32) + 'PPPPPPPPRNBQKBNR';
  const CH_STEPS = { N: [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]], B: [[-1, -1], [-1, 1], [1, -1], [1, 1]], R: [[-1, 0], [1, 0], [0, -1], [0, 1]] };
  CH_STEPS.Q = CH_STEPS.K = [...CH_STEPS.B, ...CH_STEPS.R];
  const CH_DECK = ['r', 'y', 'g', 'b'].flatMap((c) => ['0', '1', '1', '2', '2', '3', '3', 'S', 'R', '+2'].map((v) => c + v)).concat('kW', 'kW', 'k+4', 'k+4');
  const CH_DECK2 = CH_DECK.concat('kX', 'kX', 'kF', 'kF', 'kH', 'kH'); // What's new 146: games with d: 2 add Swap, Freeze and Shield
  const CH_BIG = { 0: '0', 1: '1', 2: '2', 3: '3', S: '⊘', R: '⇄', '+2': '+2', W: '1–3', '+4': '+4', X: '⇅', F: '❄︎', H: '◈' };
  const CH_SUB = { 0: 'no move', 1: 'move', 2: 'moves', 3: 'moves', S: 'skip', R: 'reverse', '+2': 'bring back', W: 'wild', '+4': 'wild', X: 'swap', F: 'freeze', H: 'shield' };
  const CH_RULES = [['g2', 'Make that many moves in a row (1 to 3). End turn stops early.'], ['r0', 'No move: your turn passes.'], ['bS', 'Skip: the other player misses a turn, so you flip again.'],
    ['yR', 'Reverse: you swap armies and the board turns around. You play on with your new army.'], ['g+2', 'Bring back 2 of your taken pieces to their starting squares.'],
    ['kW', 'Wild: pick 1, 2 or 3 moves.'], ['k+4', 'Wild +4: bring back up to 4 taken pieces.'],
    ['kX', 'Swap: two of your pieces change squares, the king too (a pawn can’t land on the first or last row). Then flip again.'],
    ['kF', 'Freeze: one of their pieces can’t move until your next turn. It can still be taken. Then flip again.'],
    ['kH', 'Shield: one of your pieces can’t be taken until your next turn. Then flip again.'], ['', 'Take the king to win. There’s no check in Card Chess, and a red king can be taken.']];
  const CH_HOME = { R: [0, 7], N: [1, 6], B: [2, 5], Q: [3], K: [4], P: [8, 9, 10, 11, 12, 13, 14, 15] }; // black's; white's mirror them
  const CH_BY = /^(resign|offer|accept|decline|flag)$/; // actions either player makes, with by: their name
  const chOther = (s) => (s === 'w' ? 'b' : 'w'), chColor = (s) => (s === 'w' ? 'white' : 'black');
  const chGlyph = (t) => CH_GLYPH[t] + '︎';
  const chHomes = (side, t) => CH_HOME[t].map((i) => (side === 'b' ? i : (7 - (i >> 3)) * 8 + (i & 7)));
  const chFree = (S, side, t) => chHomes(side, t).filter((i) => !S.board[i]);
  function chRng(seed) { // mulberry32: the same cards on every Premade
    return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const chShuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function chAttacked(b, i, by) { // is square i attacked by side by
    const r = i >> 3, c = i & 7, at = (r1, c1) => (r1 >= 0 && r1 < 8 && c1 >= 0 && c1 < 8 ? b[r1 * 8 + c1] : '');
    const pr = by === 'w' ? r + 1 : r - 1;
    if (at(pr, c - 1) === by + 'P' || at(pr, c + 1) === by + 'P') return true;
    if (CH_STEPS.N.some(([dr, dc]) => at(r + dr, c + dc) === by + 'N') || CH_STEPS.K.some(([dr, dc]) => at(r + dr, c + dc) === by + 'K')) return true;
    for (const [dr, dc] of CH_STEPS.Q) {
      for (let r1 = r + dr, c1 = c + dc; r1 >= 0 && r1 < 8 && c1 >= 0 && c1 < 8; r1 += dr, c1 += dc) {
        const q = b[r1 * 8 + c1];
        if (!q) continue;
        if (q[0] === by && (q[1] === 'Q' || q[1] === (dr && dc ? 'B' : 'R'))) return true;
        break;
      }
    }
    return false;
  }
  function chMoves(S, side) { // [from, to] without the check rule, with castling (the king's two steps) and en passant
    const b = S.board, out = [];
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (!p || p[0] !== side) continue;
      const t = p[1], r = i >> 3, c = i & 7;
      if (t === 'P') {
        const d = side === 'w' ? -1 : 1, r1 = r + d;
        if (r1 < 0 || r1 > 7) continue;
        if (!b[r1 * 8 + c]) {
          out.push([i, r1 * 8 + c]);
          if (r === (side === 'w' ? 6 : 1) && !b[(r + 2 * d) * 8 + c]) out.push([i, (r + 2 * d) * 8 + c]);
        }
        for (const c1 of [c - 1, c + 1]) {
          const j = r1 * 8 + c1;
          if (c1 >= 0 && c1 < 8 && ((b[j] && b[j][0] !== side) || (j === S.ep && b[r * 8 + c1] === chOther(side) + 'P'))) out.push([i, j]);
        }
        continue;
      }
      const slides = t === 'B' || t === 'R' || t === 'Q';
      for (const [dr, dc] of CH_STEPS[t]) {
        for (let r1 = r + dr, c1 = c + dc; r1 >= 0 && r1 < 8 && c1 >= 0 && c1 < 8; r1 += dr, c1 += dc) {
          const q = b[r1 * 8 + c1];
          if (q && q[0] === side) break;
          out.push([i, r1 * 8 + c1]);
          if (q || !slides) break;
        }
      }
    }
    const k = side === 'w' ? 60 : 4; // castling: the rights, a rook in its corner, nothing between; in Normal not out of, through or into check
    if (b[k] === side + 'K') {
      for (const [right, rook, between, pass] of [['K', k + 3, [k + 1, k + 2], [k, k + 1, k + 2]], ['Q', k - 4, [k - 1, k - 2, k - 3], [k, k - 1, k - 2]]]) {
        if (!S.castle.includes(side === 'w' ? right : right.toLowerCase()) || b[rook] !== side + 'R' || between.some((j) => b[j])) continue;
        if (S.mode === 'normal' && pass.some((j) => chAttacked(b, j, chOther(side)))) continue;
        out.push([k, pass[2]]);
      }
    }
    if (!S.frozen.length && !S.shields.length) return out;
    const fz = new Set(S.frozen.map((e) => e.i)), sh = new Set(S.shields.map((e) => e.i)); // Card Chess: Freeze and Shield
    return out.filter(([f, t]) => !fz.has(f) && !sh.has(b[t] ? t : b[f][1] === 'P' && t === S.ep ? (f & ~7) | (t & 7) : -1)
      && !(b[f][1] === 'K' && Math.abs(t - f) === 2 && fz.has(t > f ? f + 3 : f - 4)));
  }
  function chFollow(S, f, t, gone) { // Freeze and Shield stay with their piece: gone was taken, f moved to t
    for (const k of ['frozen', 'shields']) { S[k] = S[k].filter((e) => e.i !== gone); for (const e of S[k]) if (e.i === f) e.i = t; }
  }
  function chSwaps(S, side) { // [a, b] pairs of your pieces that can change squares: not frozen, no pawn onto the first or last row
    const own = [], ok = (i, to) => S.board[i][1] !== 'P' || ((to >> 3) > 0 && (to >> 3) < 7), out = [];
    for (let i = 0; i < 64; i++) if (S.board[i] && S.board[i][0] === side && !S.frozen.some((e) => e.i === i)) own.push(i);
    for (let x = 0; x < own.length; x++) for (let y = x + 1; y < own.length; y++) if (ok(own[x], own[y]) && ok(own[y], own[x])) out.push([own[x], own[y]]);
    return out;
  }
  function chAfter(S, f, t) { // the board after a move
    const b = S.board.slice(), p = b[f];
    if (p[1] === 'P' && t === S.ep && !b[t]) b[(f & ~7) | (t & 7)] = '';
    if (p[1] === 'K' && Math.abs(t - f) === 2) { const rf = t > f ? f + 3 : f - 4; b[(f + t) >> 1] = b[rf]; b[rf] = ''; }
    b[t] = p;
    b[f] = '';
    return b;
  }
  const chCheck = (b, side) => { const k = b.indexOf(side + 'K'); return k >= 0 && chAttacked(b, k, chOther(side)); }; // in check, or (Card Chess) can be taken
  const chLegal = (S, side) => chMoves(S, side).filter(([f, t]) => !chCheck(chAfter(S, f, t), side));
  const chNow = (S) => (S.over || S.phase !== 'move' ? [] : S.mode === 'normal' ? chLegal(S, S.turn) : chMoves(S, S.turn));
  function chCanMate(b, side) { // more than a lone king or a king and one bishop or knight
    const own = b.filter((p) => p && p[0] === side && p[1] !== 'K');
    return own.some((p) => /[PRQ]/.test(p[1])) || own.length > 1;
  }
  function chTooFew(b) { // neither side can checkmate: kings with at most one minor piece, or bishops all on one color
    const rest = b.map((p, i) => [p, i]).filter(([p]) => p && p[1] !== 'K');
    if (rest.some(([p]) => /[PRQ]/.test(p[1]))) return false;
    if (rest.length <= 1) return true;
    return rest.every(([p]) => p[1] === 'B') && new Set(rest.map(([, i]) => ((i >> 3) + (i & 7)) % 2)).size === 1;
  }
  function chRep(S) { // counts this position for the threefold rule (en passant only when it can be taken)
    const ep = S.ep >= 0 && chLegal(S, S.turn).some(([f, t]) => t === S.ep && S.board[f][1] === 'P') ? S.ep : -1;
    const key = S.board.join() + S.turn + S.castle + ep;
    S.reps.set(key, (S.reps.get(key) || 0) + 1);
    return S.reps.get(key);
  }
  const chEnd = (S, title, why) => { S.over = { title, why }; return true; };
  const chPass = (S, say) => { // a Freeze or Shield ends when the turn comes back to whoever played it
    S.turn = chOther(S.turn); S.phase = 'flip'; S.left = S.back = 0; S.say = say;
    const n = S.players[S.turn];
    S.frozen = S.frozen.filter((e) => e.by !== n);
    S.shields = S.shields.filter((e) => e.by !== n);
    return true;
  };
  const chUncastle = (S, x, y) => { for (const [sq, r] of [[60, /[KQ]/g], [63, /K/g], [56, /Q/g], [4, /[kq]/g], [7, /k/g], [0, /q/g]]) if (x === sq || y === sq) S.castle = S.castle.replace(r, ''); };
  function chStartBack(S, n) {
    const me = S.players[S.turn], label = n === 2 ? '+2' : 'Wild +4';
    if (!S.out[S.turn].some((t) => chFree(S, S.turn, t).length)) return chPass(S, `${label}: ${me} has ${S.out[S.turn].length ? 'no taken piece with a free starting square' : 'no taken pieces'}, so the turn passes.`);
    S.back = Math.min(n, S.out[S.turn].length);
    S.phase = 'back';
    S.say = `${label}: ${me} brings back up to ${S.back} taken piece${S.back > 1 ? 's' : ''}. Pick a piece, then a green square.`;
    return true;
  }
  function chMoveOn(S, say) { // Card Chess: after the moves were counted out, the turn goes on or passes
    if (S.left <= 0) return chPass(S, '');
    if (!chMoves(S, S.turn).length) return chPass(S, 'No piece can move, so the turn passes.');
    S.say = say || `${S.players[S.turn]} has ${S.left} more move${S.left > 1 ? 's' : ''}.`;
    return true;
  }
  function chStep(S, a) { // one action -> true when the rules allow it
    if (!a || typeof a !== 'object' || S.over) return false;
    const side = S.turn, me = S.players[side], them = S.players[chOther(side)], by = a.by, isP = by === S.players.w || by === S.players.b;
    const foe = by === S.players.w ? S.players.b : S.players.w;
    if (S.clock) S.time[me] -= Number.isFinite(a.ms) ? Math.max(0, Math.min(36e5, a.ms)) : 0;
    if (a.k === 'resign') return isP && chEnd(S, `${foe} wins`, `${by} resigned`);
    if (a.k === 'offer') { if (!isP || S.offer) return false; S.offer = by; return true; }
    if (a.k === 'accept') return isP && !!S.offer && S.offer !== by && chEnd(S, 'Draw', 'Agreed by both players');
    if (a.k === 'decline') { if (!isP || !S.offer || S.offer === by) return false; S.offer = ''; return true; }
    if (a.k === 'flag') { // the clock of whoever's turn it is ran out
      if (!isP || !S.clock || S.time[me] > 1500) return false;
      S.time[me] = 0;
      return chCanMate(S.board, chOther(side)) ? chEnd(S, `${them} wins`, `${me} ran out of time`) : chEnd(S, 'Draw', `${me} ran out of time, and ${them} can’t checkmate`);
    }
    if (a.k === 'm') {
      if (!Number.isInteger(a.f) || !Number.isInteger(a.t) || !chNow(S).some(([f, t]) => f === a.f && t === a.t)) return false;
      const p = S.board[a.f];
      if ((p[1] === 'P' && (a.t >> 3) === (side === 'w' ? 0 : 7)) !== /^[QRBN]$/.test(a.p || '')) return false; // a pawn on the far row needs its piece
      const b = chAfter(S, a.f, a.t), ep = p[1] === 'P' && a.t === S.ep && !S.board[a.t], cap = S.board[a.t] || (ep ? chOther(side) + 'P' : '');
      if (a.p) b[a.t] = side + a.p;
      S.board = b;
      if (cap) S.out[cap[0]].push(cap[1]);
      chFollow(S, a.f, a.t, ep ? (a.f & ~7) | (a.t & 7) : a.t);
      if (p[1] === 'K' && Math.abs(a.t - a.f) === 2) chFollow(S, a.t > a.f ? a.f + 3 : a.f - 4, (a.f + a.t) >> 1, -1);
      chUncastle(S, a.f, a.t);
      S.ep = p[1] === 'P' && Math.abs(a.t - a.f) === 16 ? (a.f + a.t) >> 1 : -1;
      S.half = p[1] === 'P' || cap ? 0 : S.half + 1;
      S.last = [a.f, a.t];
      S.offer = '';
      if (cap === chOther(side) + 'K') return chEnd(S, `${me} wins`, 'Took the king');
      if (S.mode === 'cards') { S.left--; return chMoveOn(S); }
      S.turn = chOther(side);
      const seen = chRep(S);
      if (!chLegal(S, S.turn).length) return chCheck(S.board, S.turn) ? chEnd(S, `${me} wins`, 'Checkmate') : chEnd(S, 'Draw', 'Stalemate: no legal move, and not in check');
      if (chTooFew(S.board)) return chEnd(S, 'Draw', 'Neither side has enough pieces to checkmate');
      if (seen >= 3) return chEnd(S, 'Draw', 'The same position three times');
      if (S.half >= 100) return chEnd(S, 'Draw', '50 moves each without a capture or a pawn move');
      return true;
    }
    if (S.mode !== 'cards') return false;
    if (a.k === 'flip') {
      if (S.phase !== 'flip') return false;
      let note = '';
      if (!S.deck.length) { S.deck = chShuffle(S.pile, S.rnd); S.pile = []; note = ' The deck ran out, so the played cards were shuffled back in.'; }
      if (S.card) S.pile.push(S.card);
      S.card = S.deck.pop();
      S.flips++;
      const v = S.card.slice(1);
      if (/^[123]$/.test(v)) { S.left = +v; S.phase = 'move'; chMoveOn(S, v === '1' ? `${me} makes one move.` : `${me} makes ${v} moves in a row.`); }
      else if (v === '0') chPass(S, `Zero: ${me} doesn’t move. ${them}’s turn.`);
      else if (v === 'S') S.say = `Skip: ${them} misses a turn, so ${me} flips again.`;
      else if (v === 'W') { S.phase = 'wild'; S.say = `Wild: ${me} picks 1, 2 or 3 moves.`; }
      else if (v === 'R') {
        S.players = { w: S.players.b, b: S.players.w };
        S.turn = chOther(side);
        S.say = `Reverse: ${me} and ${them} swap armies. ${me} plays on, now with ${chColor(S.turn)}: flip again.`;
      } else if (v === 'X') {
        if (chSwaps(S, side).length) { S.phase = 'swap'; S.say = `Swap: ${me} picks two of their pieces to change squares, then flips again.`; }
        else S.say = `Swap: ${me} has no two pieces that can change squares, so ${me} flips again.`;
      } else if (v === 'F') { S.phase = 'freeze'; S.say = `Freeze: ${me} picks one of ${them}’s pieces. It can’t move until ${me}’s next turn.`; }
      else if (v === 'H') { S.phase = 'shield'; S.say = `Shield: ${me} picks one of their pieces. It can’t be taken until ${me}’s next turn.`; }
      else chStartBack(S, v === '+2' ? 2 : 4);
      S.say += note;
      return true;
    }
    if (a.k === 'wild') {
      if (S.phase !== 'wild' || ![1, 2, 3].includes(a.n)) return false;
      S.left = a.n;
      S.phase = 'move';
      return chMoveOn(S, `Wild: ${me} picked ${a.n} move${a.n > 1 ? 's' : ''}.`);
    }
    if (a.k === 'back') {
      if (S.phase !== 'back' || !S.out[side].includes(a.t) || !chFree(S, side, a.t).includes(a.i)) return false;
      S.out[side].splice(S.out[side].indexOf(a.t), 1);
      S.board[a.i] = side + a.t;
      S.last = [a.i, a.i];
      if (--S.back <= 0 || !S.out[side].some((t) => chFree(S, side, t).length)) return chPass(S, '');
      S.say = `${me} can bring back ${S.back} more.`;
      return true;
    }
    if (a.k === 'end') return (S.phase === 'move' || S.phase === 'back') && chPass(S, `${me} ended the turn.`);
    if (a.k === 'swap') {
      if (S.phase !== 'swap' || !chSwaps(S, side).some(([x, y]) => (x === a.a && y === a.b) || (x === a.b && y === a.a))) return false;
      [S.board[a.a], S.board[a.b]] = [S.board[a.b], S.board[a.a]];
      for (const e of S.shields) e.i = e.i === a.a ? a.b : e.i === a.b ? a.a : e.i;
      chUncastle(S, a.a, a.b);
      S.ep = -1;
      S.last = [a.a, a.b];
      S.phase = 'flip';
      S.say = `${me} swapped two pieces: flip again.`;
      return true;
    }
    if (a.k === 'freeze' || a.k === 'shield') {
      const p = Number.isInteger(a.i) && S.board[a.i];
      if (S.phase !== a.k || !p || p[0] !== (a.k === 'freeze' ? chOther(side) : side)) return false;
      (a.k === 'freeze' ? S.frozen : S.shields).push({ i: a.i, by: me });
      S.phase = 'flip';
      S.say = `${me} ${a.k === 'freeze' ? 'froze' : 'shielded'} ${a.k === 'freeze' ? `${them}’s` : 'their'} ${CH_NAME[p[1]]}: flip again.`;
      return true;
    }
    if (a.k === 'skipcard') { if (!/^(swap|freeze|shield)$/.test(S.phase)) return false; S.phase = 'flip'; S.say = `${me} didn’t use the card: flip again.`; return true; }
    return false;
  }
  // the game -> its state now, or null when a step breaks the rules; from n on, each action must be from's
  function chReplay(g, from, n) {
    const cards = g.mode === 'cards', rnd = chRng(g.seed);
    const S = {
      id: g.id, mode: g.mode, clock: g.clock, players: { w: g.w, b: g.b }, turn: 'w', castle: 'KQkq', ep: -1, half: 0, reps: new Map(), last: null, out: { w: [], b: [] }, over: null, offer: '',
      board: [...CH_START].map((ch) => (ch === '.' ? '' : (ch < 'a' ? 'w' : 'b') + ch.toUpperCase())), time: { [g.w]: g.clock * 60000, [g.b]: g.clock * 60000 },
      rnd, deck: cards ? chShuffle((g.d === 2 ? CH_DECK2 : CH_DECK).slice(), rnd) : [], frozen: [], shields: [], pile: [], card: '', flips: 0, phase: cards ? 'flip' : 'move', left: 0, back: 0, say: cards ? `${g.w} plays white and goes first: flip a card.` : '',
    };
    if (!cards) chRep(S);
    for (let i = 0; i < g.acts.length; i++) {
      const a = g.acts[i];
      if (i >= n && (a && CH_BY.test(a.k) ? a.by : S.players[S.turn]) !== from) return null;
      if (!chStep(S, a)) return null;
    }
    return S;
  }
  const chName = (s) => typeof s === 'string' && s.length > 0 && s.length <= 24;
  const chOk = (g) => g && typeof g === 'object' && typeof g.id === 'string' && /^\w{1,16}$/.test(g.id) && chName(g.w) && chName(g.b) && g.w !== g.b
    && (g.mode === 'normal' || g.mode === 'cards') && [0, 3, 5, 10].includes(g.clock) && Number.isInteger(g.seed) && Number.isFinite(g.at) && Array.isArray(g.acts) && g.acts.length <= 3000 && (g.d == null || g.d === 2);

  let chG = null, chS = null, chAt = 0, chSel = -1, chBack = '', chPromo = null, chDrag = null, chTick = 0, chArm = 0, chFlips = 0, chMateSeen = '';
  const chMe = () => myName || `Player ${slot + 1}`;
  const chMine = () => (!chS ? '' : chS.players.w === chMe() ? 'w' : chS.players.b === chMe() ? 'b' : '');
  const chYou = (n) => (n === chMe() ? `${n} (you)` : n);
  function chTake(p, g) { // a game from someone in the room
    if (!chOk(g)) return;
    const from = nameOf(p);
    let S;
    if (chG && g.id === chG.id) {
      const n = chG.acts.length;
      if (g.acts.length <= n || JSON.stringify(g.acts.slice(0, n)) !== JSON.stringify(chG.acts)) return; // nothing new, or not after ours
      S = chReplay(g, from, n);
    } else if (!chG || g.at > chG.at) S = chReplay(g, '', Infinity); // ponytail: a new game isn't checked against who sent it (whoever joins gets it from anyone); friends only
    if (S) chApply(g, S, from);
  }
  function chApply(g, S, from) {
    const was = chS, prevActs = chG ? chG.acts.length : 0, me = chMe(), mine = S.players.w === me || S.players.b === me;
    chSounds(was, prevActs, S, g);
    chG = g;
    chS = S;
    chAt = performance.now();
    chSel = -1;
    chBack = '';
    chPromo = null;
    if (!was || was.id !== S.id) {
      if (mine && from && g.acts.length === 0) notify(`${from} started ${S.mode === 'cards' ? 'Card Chess' : 'chess'} with you`, true);
    }
    if (S.over && !(was && was.id === S.id && was.over)) notify(`Chess: ${S.over.title}. ${S.over.why}.`);
    else if (from && mine && !S.over && S.players[S.turn] === me && document.hidden) notify('Your move in chess', true);
    chDraw();
  }
  function chAct(a) { // your action: checked like anyone's, then sent to the room
    if (!chG || !chS || chS.over) return;
    const g = { ...chG, acts: [...chG.acts, { ...a, ms: Math.round(performance.now() - chAt), ...(CH_BY.test(a.k) && { by: chMe() }) }] };
    const S = chReplay(g, chMe(), chG.acts.length);
    if (!S) return chDraw();
    chApply(g, S, '');
    sendOnce({ t: 'chess', g });
  }
  function chStart(w, b, mode, clock) {
    const g = { id: Math.random().toString(36).slice(2, 12), w, b, mode, clock, seed: (Math.random() * 2 ** 31) | 0, at: Date.now(), d: 2, acts: [] };
    chApply(g, chReplay(g, '', 0), '');
    sendOnce({ t: 'chess', g });
  }
  function chReset() { chG = chS = null; chDraw(); }

  // Sounds (What's new 146): wooden clicks made here from noise and tones, on the voices' speakers like the chimes;
  // only for one new action, never for a whole game arriving. Each sound's nodes are let go when it ends.
  let chSoundOn = store.get('lpc-chess-sound') !== '0', chNoise = null, chHigh = true;
  const chPlayed = []; // for the test hooks
  function chSnd(name, delay = 0) {
    if (!chSoundOn) return;
    if (chPlayed.push(name) > 20) chPlayed.shift();
    if (!ac && window.AudioContext) bellCtx();
    const c = ac || bell;
    if (!c) return;
    soundOn(c);
    if (!chNoise || chNoise.sampleRate !== c.sampleRate) {
      chNoise = c.createBuffer(1, Math.round(c.sampleRate * 0.1), c.sampleRate);
      const d = chNoise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t0 = c.currentTime + delay;
    const out = (src, at, dur, vol, filter) => { // src -> (filter) -> a gain that falls fast -> speakers
      const g = c.createGain(), nodes = [src, g];
      g.gain.setValueAtTime(vol, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      if (filter) { nodes.splice(1, 0, filter); src.connect(filter).connect(g); } else src.connect(g);
      g.connect(c.destination);
      src.onended = () => nodes.forEach((n) => n.disconnect());
      src.start(at);
      src.stop(at + dur + 0.02);
    };
    const knock = (at, type, f, dur, vol) => {
      const src = c.createBufferSource(), flt = c.createBiquadFilter();
      src.buffer = chNoise;
      flt.type = type;
      flt.frequency.value = f;
      flt.Q.value = 3;
      out(src, at, dur, vol, flt);
    };
    const tone = (at, f, dur, vol) => { const o = c.createOscillator(); o.frequency.value = f; out(o, at, dur, vol); };
    if (name === 'move') knock(t0, 'bandpass', 1800, 0.03, 0.9);
    else if (name === 'capture') { knock(t0, 'bandpass', 900, 0.05, 1); tone(t0, 150, 0.09, 0.25); }
    else if (name === 'check') { knock(t0, 'bandpass', 2600, 0.03, 0.9); knock(t0 + 0.09, 'bandpass', 2600, 0.03, 0.9); }
    else if (name === 'flip') knock(t0, 'highpass', 3000, 0.06, 0.5);
    else if (name === 'low') { knock(t0, 'bandpass', 4000, 0.02, 0.6); knock(t0 + 0.12, 'bandpass', 4000, 0.02, 0.6); }
    else ({ turn: [660, 880], win: [523, 659, 784], lose: [523, 392], draw: [587, 587] })[name].forEach((f, i) => tone(t0 + i * 0.12, f, 0.18, 0.12));
  }
  function chSounds(was, prevActs, S, g) { // the sounds for the one action just made or got
    if (!was || was.id !== S.id || g.acts.length !== prevActs + 1) return;
    const a = g.acts[g.acts.length - 1], me = chMe(), mine = S.players.w === me || S.players.b === me;
    if (S.over) return chSnd(!mine || S.over.title === 'Draw' ? 'draw' : S.over.title === `${me} wins` ? 'win' : 'lose');
    const had = chDanger(was), now = chDanger(S);
    if (now.some((i) => !had.includes(i)) && (a.k === 'm' || a.k === 'swap' || a.k === 'back' || a.k === 'freeze' || a.k === 'shield')) chSnd('check');
    else if (a.k === 'm') chSnd(S.out.w.length + S.out.b.length > was.out.w.length + was.out.b.length ? 'capture' : 'move');
    else if (a.k === 'flip') chSnd('flip');
    else if (a.k === 'swap' || a.k === 'back' || a.k === 'freeze' || a.k === 'shield') chSnd('move');
    if (mine && was.players[was.turn] !== me && S.players[S.turn] === me) chSnd('turn', 0.25);
  }
  function chSoundBtn() { $('chSound').setAttribute('aria-pressed', chSoundOn); $('chSound').textContent = chSoundOn ? '🔊' : '🔇'; }
  chSoundBtn();
  $('chSound').addEventListener('click', () => { chSoundOn = !chSoundOn; store.set('lpc-chess-sound', chSoundOn ? '1' : '0'); chSoundBtn(); });
  function chHello(p) { const [c] = p.conns; if (chG && c) c.send({ t: 'chess', g: chG }); }

  // Input: click a piece then a square, or drag it there; keys work through the squares' buttons
  function chPress(i, e) {
    const S = chS, mine = chMine();
    if (!S || S.over || chPromo || !mine || S.turn !== mine) return;
    if (S.phase === 'back') { if (chBack && chFree(S, mine, chBack).includes(i)) chAct({ k: 'back', t: chBack, i }); return; }
    if (S.phase === 'freeze' || S.phase === 'shield') { if (chPicks(S).has(i)) chAct({ k: S.phase, i }); return; }
    if (S.phase === 'swap') {
      if (chSel >= 0 && chPicks(S).has(i)) return chAct({ k: 'swap', a: chSel, b: i });
      chSel = chSel < 0 && chPicks(S).has(i) ? i : -1;
      return chDraw();
    }
    const moves = chNow(S), p = S.board[i];
    if (chSel >= 0 && moves.some((m) => m[0] === chSel && m[1] === i)) return chMove(chSel, i);
    if (p && p[0] === mine && moves.some((m) => m[0] === i)) {
      chSel = i;
      chDraw();
      if (e) chDrag = { i, x: e.clientX, y: e.clientY, ghost: null };
      return;
    }
    if (chSel >= 0) { chSel = -1; chDraw(); }
  }
  function chPicks(S) { // the squares to pick now with a Swap (first piece, then its partner), Freeze or Shield
    if (S.phase === 'swap') return new Set(chSwaps(S, S.turn).flatMap(([x, y]) => (chSel < 0 ? [x, y] : x === chSel ? [y] : y === chSel ? [x] : [])));
    const side = S.phase === 'freeze' ? chOther(S.turn) : S.turn;
    return new Set(S.board.flatMap((p, i) => (p && p[0] === side ? [i] : [])));
  }
  const chDanger = (S) => ['w', 'b'].filter((c) => (S.mode === 'normal' ? chCheck(S.board, c) : chMoves(S, chOther(c)).some(([, t]) => S.board[t] === c + 'K'))).map((c) => S.board.indexOf(c + 'K'));
  function chMove(f, t) {
    if (chS.board[f][1] === 'P' && (t >> 3 === 0 || t >> 3 === 7)) { chPromo = [f, t]; chSel = -1; return chDraw(); }
    chAct({ k: 'm', f, t });
  }
  $('chBoard').addEventListener('pointerdown', (e) => {
    const sq = e.target.closest('.chsq');
    if (!sq || e.button > 0) return;
    e.preventDefault();
    chPress(+sq.dataset.i, e);
  });
  $('chBoard').addEventListener('click', (e) => { const sq = e.target.closest('.chsq'); if (sq && e.detail === 0) chPress(+sq.dataset.i); }); // Enter or Space
  addEventListener('pointermove', (e) => {
    if (!chDrag) return;
    if (!chDrag.ghost) {
      if (Math.hypot(e.clientX - chDrag.x, e.clientY - chDrag.y) < 5) return;
      const p = chS.board[chDrag.i];
      chDrag.ghost = Object.assign(document.createElement('span'), { className: 'chghost chpc ch' + p[0], textContent: chGlyph(p[1]) });
      chDrag.ghost.style.fontSize = ($('chBoard').getBoundingClientRect().width / 8) * 0.85 + 'px';
      chDrag.ghost.style.color = p[0] === 'w' ? '#fffaf8' : '#1a1013';
      document.body.append(chDrag.ghost);
      $('chBoard').classList.add('chlift');
    }
    chDrag.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
  });
  function chDrop(e) {
    const d = chDrag;
    chDrag = null;
    if (!d || !d.ghost) return; // just a click: the piece stays picked
    d.ghost.remove();
    $('chBoard').classList.remove('chlift');
    const sq = e.type === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY)?.closest('.chsq');
    if (sq && chS && chNow(chS).some((m) => m[0] === d.i && m[1] === +sq.dataset.i)) chMove(d.i, +sq.dataset.i);
    else chDraw();
  }
  addEventListener('pointerup', chDrop);
  addEventListener('pointercancel', chDrop);

  // Drawing
  function chCardEl(c) {
    const el = document.createElement('div'), v = c.slice(1);
    el.className = 'chcard';
    el.dataset.c = c[0];
    el.append(Object.assign(document.createElement('i'), { textContent: CH_BIG[v] }), Object.assign(document.createElement('b'), { textContent: CH_BIG[v] }), Object.assign(document.createElement('small'), { textContent: CH_SUB[v] }));
    return el;
  }
  const chPc = (side, t) => Object.assign(document.createElement('span'), { className: 'chpc ch' + side, textContent: chGlyph(t) });
  const chLeft = (name) => (chS.clock ? chS.time[name] - (chS.players[chS.turn] === name && !chS.over ? performance.now() - chAt : 0) : 0);
  function chClocks() {
    const fmt = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    const bottom = chMine() || 'w';
    for (const [id, c] of [['chTopSeat', chOther(bottom)], ['chBotSeat', bottom]]) {
      const el = $(id).querySelector('.chclock'), ms = chLeft(chS.players[c]);
      el.hidden = !chS.clock;
      el.textContent = fmt(ms);
      el.classList.toggle('chlow', ms < 20000);
    }
  }
  function chTicker() { // the clock, while a game with one is on: the player whose turn it isn't calls time
    const on = !!(chS && chS.clock && !chS.over);
    if (on && !chTick) chTick = setInterval(() => {
      if (!chS || chS.over || !chS.clock) return chTicker();
      chClocks();
      const turn = chS.players[chS.turn], mineNow = turn === chMe(), left = chLeft(turn);
      if (mineNow && chHigh && left <= 10000) chSnd('low'); // once a turn, as your clock passes 10 seconds
      chHigh = !mineNow || left > 10000;
      if (chMine() && left <= 0) chAct({ k: 'flag' });
    }, 200);
    else if (!on && chTick) { clearInterval(chTick); chTick = 0; }
  }
  function chStatusText() {
    const S = chS;
    if (S.over) return `${S.over.title}: ${S.over.why}.`;
    const n = S.players[S.turn], mine = n === chMe(), lead = mine ? 'Your turn' : `${n}’s turn`;
    if (S.mode === 'normal') return (mine ? 'Your move' : `${n} to move`) + (chCheck(S.board, S.turn) ? ' · Check!' : '');
    return { flip: `${lead}: flip a card`, move: `${lead}: ${S.left} move${S.left > 1 ? 's' : ''} left`, wild: `${lead}: pick 1, 2 or 3 moves`, back: `${lead}: bring back up to ${S.back} piece${S.back > 1 ? 's' : ''}`,
      swap: `${lead}: pick two of ${mine ? 'your' : 'their'} pieces to swap`, freeze: `${lead}: pick a piece to freeze`, shield: `${lead}: pick a piece to shield` }[S.phase];
  }
  function chSeat(el, takenEl, c) {
    const S = chS, n = S.players[c], took = S.out[chOther(c)].slice().sort((a, b) => CH_WORTH[b] - CH_WORTH[a]);
    el.querySelector('.chswatch').className = 'chswatch ch' + c;
    el.querySelector('.chnm').textContent = `${chYou(n)} · ${chColor(c)}`;
    el.classList.toggle('chrun', S.turn === c && !S.over);
    const lead = took.reduce((s, t) => s + CH_WORTH[t], 0) - S.out[c].reduce((s, t) => s + CH_WORTH[t], 0);
    takenEl.replaceChildren(...took.map((t) => chPc(chOther(c), t)));
    if (lead > 0) takenEl.append(Object.assign(document.createElement('span'), { className: 'chlead', textContent: '+' + lead }));
  }
  function chDraw() {
    const S = chS, here = [...peers.values()].filter((p) => p.hello).map(nameOf);
    const who = $('chWho'), keep = who.value;
    if (who.options.length !== here.length || here.some((n, i) => who.options[i].value !== n)) {
      who.replaceChildren(...here.map((n) => Object.assign(document.createElement('option'), { value: n, textContent: n })));
      if (here.includes(keep)) who.value = keep;
    }
    $('chPlay').disabled = !here.length;
    $('chPlay').title = here.length ? '' : 'Someone else needs to be in the room';
    $('chIdle').hidden = !!S;
    $('chGame').hidden = !S;
    chTicker();
    if (!S) { $('chWatch').textContent = ''; return; }
    const watching = [chMe(), ...here].filter((n) => n !== S.players.w && n !== S.players.b);
    $('chWatch').textContent = watching.length ? `${watching.join(', ')} watching` : '';
    const mine = chMine(), bottom = mine || 'w', myTurn = mine && S.turn === mine && !S.over, moves = myTurn && !chPromo ? chNow(S) : [];
    $('chTitle').textContent = `${S.players.w} vs ${S.players.b}`;
    $('chModeTag').textContent = S.mode === 'cards' ? 'Card Chess' : 'Normal';
    $('chClockTag').textContent = S.clock ? `${S.clock} min each` : 'No clock';
    $('chStatus').textContent = chStatusText();
    $('chStatus').classList.toggle('chdone', !!S.over);

    const targets = new Set(moves.filter((m) => m[0] === chSel).map((m) => m[1]));
    const greens = !myTurn ? new Set() : S.phase === 'back' && chBack ? new Set(chFree(S, mine, chBack)) : /^(swap|freeze|shield)$/.test(S.phase) ? chPicks(S) : new Set();
    const red = chDanger(S), fz = new Set(S.frozen.map((e) => e.i)), sh = new Set(S.shields.map((e) => e.i));
    const mateKey = S.over && S.over.why === 'Checkmate' ? S.board.join() : '', mated = mateKey && (mateKey === chMateSeen ? 'chmated' : 'chmate'); // the king topples once, then lies there
    chMateSeen = mateKey;
    const cells = [];
    for (let d = 0; d < 64; d++) {
      const i = bottom === 'b' ? 63 - d : d, p = S.board[i], r = i >> 3, c = i & 7;
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'chsq' + ((r + c) % 2 ? ' chd' : '') });
      b.dataset.i = i;
      if (S.last && S.last.includes(i)) b.classList.add('chlast');
      if (i === chSel) b.classList.add('chsel');
      if (targets.has(i)) b.classList.add(p ? 'chring' : 'chdot');
      if (greens.has(i)) b.classList.add('chhome');
      if (red.includes(i)) b.classList.add('chhot');
      if (fz.has(i)) b.classList.add('chfrozen');
      if (sh.has(i)) b.classList.add('chshield');
      if (mated && p && p[0] === S.turn && p[1] === 'K') b.classList.add(mated);
      if (p) b.append(chPc(p[0], p[1]));
      if (d % 8 === 0) b.append(Object.assign(document.createElement('span'), { className: 'chco chrk', textContent: 8 - r }));
      if (d >= 56) b.append(Object.assign(document.createElement('span'), { className: 'chco chfl', textContent: CH_FILES[c] }));
      b.setAttribute('aria-label', CH_FILES[c] + (8 - r) + (p ? `, ${chColor(p[0])} ${CH_NAME[p[1]]}${fz.has(i) ? ', frozen' : ''}${sh.has(i) ? ', shielded' : ''}` : ''));
      cells.push(b);
    }
    $('chBoard').replaceChildren(...cells);
    chSeat($('chTopSeat'), $('chTopTaken'), chOther(bottom));
    chSeat($('chBotSeat'), $('chBotTaken'), bottom);
    chClocks();

    $('chPromo').hidden = !chPromo;
    if (chPromo) $('chPromoBtns').replaceChildren(...['Q', 'R', 'B', 'N'].map((t) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', value: t });
      b.append(chPc(mine, t));
      b.setAttribute('aria-label', CH_NAME[t]);
      return b;
    }));
    $('chResult').hidden = !S.over;
    $('chRematch').hidden = !mine;
    if (S.over) { $('chResTitle').textContent = S.over.title; $('chResWhy').textContent = S.over.why; }

    const cards = S.mode === 'cards';
    $('chZone').hidden = !cards;
    if (cards) {
      $('chFlip').disabled = !(myTurn && S.phase === 'flip');
      $('chFlip').classList.toggle('chready', !$('chFlip').disabled);
      $('chDeckN').textContent = `${S.deck.length} in the deck`;
      const face = S.card ? chCardEl(S.card) : Object.assign(document.createElement('div'), { className: 'chcard chempty', textContent: 'No card yet' });
      face.id = 'chCard';
      if (S.flips !== chFlips) { if (S.card) face.classList.add('chnew'); chFlips = S.flips; }
      $('chCard').replaceWith(face);
      $('chSay').textContent = S.say;
      $('chWild').hidden = S.phase !== 'wild' || !!S.over;
      for (const b of $('chWild').children) b.disabled = !myTurn;
      $('chBackBox').hidden = S.phase !== 'back' || !!S.over;
      if (S.phase === 'back') $('chBackBox').replaceChildren(...[...new Set(S.out[S.turn])].sort((a, b) => CH_WORTH[b] - CH_WORTH[a]).map((t) => {
        const free = chFree(S, S.turn, t).length;
        const b = Object.assign(document.createElement('button'), { type: 'button', className: 'chchip', value: t, disabled: !myTurn || !free, title: free ? `Bring back a ${CH_NAME[t]}` : `Every ${CH_NAME[t]} starting square is taken` });
        b.append(chPc(S.turn, t));
        b.style.background = S.turn === 'w' ? 'var(--sq-dark)' : 'var(--sq-light)';
        b.setAttribute('aria-pressed', chBack === t);
        return b;
      }));
      $('chEnd').hidden = !(myTurn && (S.phase === 'move' || S.phase === 'back'));
      $('chSkipCard').hidden = !(myTurn && /^(swap|freeze|shield)$/.test(S.phase));
    }
    $('chActs').hidden = !mine || !!S.over;
    $('chDraw').disabled = !!S.offer;
    $('chResign').textContent = chArm ? 'Resign? Click again' : 'Resign';
    $('chOffer').hidden = !S.offer || !!S.over;
    if (S.offer) {
      const answer = mine && S.offer !== chMe();
      $('chOffer').firstChild.textContent = S.offer === chMe() ? 'You offered a draw.' : `${S.offer} offered a draw.`;
      $('chOffer').lastChild.hidden = !answer;
    }
    $('chWatchNote').hidden = !!mine || !!S.over;
    $('chWatchNote').textContent = `You’re watching ${S.players.w} and ${S.players.b}. Only they can move.`;
  }
  $('chRuleList').replaceChildren(...CH_RULES.map(([c, text]) => {
    const li = document.createElement('li');
    li.append(c ? chCardEl(c) : Object.assign(chPc('w', 'K'), { style: 'font-size:30px;text-align:center' }), Object.assign(document.createElement('span'), { textContent: text }));
    return li;
  }));

  // Buttons
  $('chMode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) for (const x of $('chMode').children) x.setAttribute('aria-pressed', x === b); });
  $('chPlay').addEventListener('click', () => {
    const opp = $('chWho').value;
    if (!opp || opp === chMe()) return;
    const [w, b] = Math.random() < 0.5 ? [chMe(), opp] : [opp, chMe()];
    chStart(w, b, $('chMode').querySelector('[aria-pressed="true"]').dataset.mode, +$('chClock').value);
  });
  $('chRematch').addEventListener('click', () => chG && chStart(chG.b, chG.w, chG.mode, chG.clock)); // colors swap
  $('chClose').addEventListener('click', chReset);
  $('chPromoBtns').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && chPromo) { const [f, t] = chPromo; chPromo = null; chAct({ k: 'm', f, t, p: b.value }); } });
  $('chFlip').addEventListener('click', () => chAct({ k: 'flip' }));
  $('chWild').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) chAct({ k: 'wild', n: +b.dataset.n }); });
  $('chBackBox').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { chBack = chBack === b.value ? '' : b.value; chDraw(); } });
  $('chEnd').addEventListener('click', () => chAct({ k: 'end' }));
  $('chSkipCard').addEventListener('click', () => chAct({ k: 'skipcard' }));
  $('chDraw').addEventListener('click', () => chAct({ k: 'offer' }));
  $('chYes').addEventListener('click', () => chAct({ k: 'accept' }));
  $('chNo').addEventListener('click', () => chAct({ k: 'decline' }));
  $('chResign').addEventListener('click', () => {
    if (!chArm) { chArm = setTimeout(() => { chArm = 0; chDraw(); }, 3000); return chDraw(); }
    clearTimeout(chArm);
    chArm = 0;
    chAct({ k: 'resign' });
  });

