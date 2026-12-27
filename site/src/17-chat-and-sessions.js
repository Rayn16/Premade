  // ---- room chat, like Discord (What's new 58). Every message has an id, so replies, reactions, edits and deletes
  // point at it. Pictures and videos (picked, pasted, dropped, or a clip sent from the Clips page) go to everyone in
  // 64 KB pieces over the same peer-to-peer connection, paced so voice messages aren't stuck behind them; nothing is
  // kept on our server. @name pings that player (a popup even in a game), @everyone and @here ping all. **bold**,
  // *italics*, `code`, ||spoiler||, and links to pictures, videos and YouTube show inline. The host sends whoever joins
  // the last 30 text messages. The phone remote and the overlay get the text. Links open in your browser.
  // What's new 120: any other file (or a video over 50 MB) is offered instead ({file: {name, size}}): each friend who
  // clicks Download picks where to save it and gets it straight from you ({t:'fileGet'}, then {t:'fpart'} pieces), any
  // size, while you stay in the room. Anyone can pin a message ({t:'pin', id, on}); pins sit above the chat and come
  // with the history. The search box hides what doesn't match.
  const msgs = new Map(); // id -> { id, from ('me', a peer id, or '' for history nobody can edit), who, text, at, re, att, file, to (a name, sent to them alone), dm (sent to you alone), url, done, edited, pin, react: { emoji: Set of names }, el }
  const offers = new Map(); // id -> a File you offered, until you leave
  const gets = new Map(); // id -> { from, w (where it's written, or null to keep it in memory), parts, got, i, chain } for a file you're downloading
  const incoming = new Map(); // id -> { from, parts, got } for a picture or video on its way
  const REACTS = ['👍', '😂', '🔥', '😮', '😢', '❤️'], FILE_MAX = 50e6, PART = 64e3;
  const ATT_TYPE = /^(image|video)\/[\w.+-]{1,40}$/;
  let replyTo = '', editing = '', typingSent = 0;
  const newId = () => Math.random().toString(36).slice(2, 12);
  const kindOf = (att) => (att.type.startsWith('image/') ? 'picture' : 'video');
  const lineText = (m) => m.text.replace(/\|\|(.+?)\|\|/g, '▒▒▒') || (m.att ? `sent a ${kindOf(m.att)}` : m.file ? `sent a file: ${m.file.name}` : ''); // spoilers hidden in previews, popups and the overlay
  const sizeText = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.ceil(b / 1e3)} KB`);
  const flash = (el) => { el.scrollIntoView({ block: 'nearest' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); };
  const remoteLines = () => [...msgs.values()].slice(-30).map((m) => ({ who: m.who, text: lineText(m), at: m.at }));
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const chatNames = () => [...new Set([myName, ...[...peers.values()].map(nameOf)].filter(Boolean))];
  const pings = (text) => new RegExp(`@(everyone|here${myName ? `|${reEsc(myName)}` : ''})(?![\\w])`, 'i').test(text);
  function chatEl(name, cls, text) { const e = document.createElement(name); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function chatMedia(type, src) {
    const e = chatEl(type.startsWith('image') ? 'img' : 'video', 'chatmedia');
    e.src = src;
    e.addEventListener(e.tagName === 'IMG' ? 'load' : 'loadedmetadata', () => { const log = $('chatLog'); if (log.scrollHeight - log.scrollTop - log.clientHeight < e.offsetHeight + 60) log.scrollTop = log.scrollHeight; }); // still at the end once it's in
    if (e.tagName === 'VIDEO') { e.controls = true; e.preload = 'metadata'; } else { e.alt = ''; e.loading = 'lazy'; e.addEventListener('click', () => window.open(src, '_blank')); }
    return e;
  }
  // the message's text with its links, team codes, mentions and formatting, then what its links show inline
  function chatBits(text) {
    const names = ['everyone', 'here', ...chatNames()].sort((a, b) => b.length - a.length).map(reEsc);
    const re = new RegExp(`(https?://\\S+)|(\\b0[12][0-9a-f]{20,30}TFTSet\\d+\\b)|(@(?:${names.join('|')}))(?![\\w])|\\*\\*(.+?)\\*\\*|\\*(\\S(?:.*?\\S)?)\\*|\`(.+?)\`|\\|\\|(.+?)\\|\\|`, 'gi');
    const out = [], shown = [];
    let last = 0;
    for (const m of text.matchAll(re)) { // ponytail: no formatting inside formatting
      out.push(text.slice(last, m.index));
      last = m.index + m[0].length;
      if (m[1]) {
        const a = chatEl('a', '', m[1]);
        a.href = m[1];
        a.target = '_blank';
        a.rel = 'noopener';
        out.push(a);
        const yt = m[1].match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})/i);
        if (yt) {
          const y = a.cloneNode(), w = chatEl('button', 'btn small', 'Watch together');
          y.className = 'chatyt';
          y.append(chatMedia('image', `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`));
          w.type = 'button';
          w.dataset.wt = yt[1];
          const list = (m[1].match(/[?&]list=([\w-]{10,64})/) || [])[1];
          if (list) w.dataset.list = list;
          shown.push(y, w);
        }
        else if (/\.(png|jpe?g|gif|webp|avif)(\?\S*)?$/i.test(m[1])) shown.push(chatMedia('image', m[1]));
        else if (/\.(mp4|webm|mov)(\?\S*)?$/i.test(m[1])) shown.push(chatMedia('video', m[1]));
      } else if (m[2]) out.push(Object.assign(tftBtn('Copy team code', () => tftCopy(m[2])), { title: m[2] })); // a TFT comp, for League's Team Planner
      else if (m[3]) out.push(chatEl('span', 'mention', m[3]));
      else if (m[4]) out.push(chatEl('strong', '', m[4]));
      else if (m[5]) out.push(chatEl('em', '', m[5]));
      else if (m[6]) out.push(chatEl('code', '', m[6]));
      else {
        const s = chatEl('span', 'spoiler', m[7]);
        s.tabIndex = 0;
        s.title = 'Spoiler: click to show';
        s.onclick = s.onkeydown = () => s.classList.add('shown');
        out.push(s);
      }
    }
    out.push(text.slice(last));
    return [out, shown];
  }
  function draw(m) {
    const li = m.el || (m.el = document.createElement('li'));
    li.replaceChildren();
    li.dataset.id = m.id;
    li.tabIndex = -1; // a tap focuses it, so a phone shows its buttons (:focus-within) as a mouse does on hover
    li.classList.toggle('pinged', m.from !== 'me' && pings(m.text));
    if (m.re) {
      const r = msgs.get(m.re), q = chatEl('button', 'quote', r ? `↪ ${r.who}: ${lineText(r).slice(0, 80)}` : '↪ a message that’s gone');
      q.type = 'button';
      q.onclick = () => { if (r && r.el.isConnected) flash(r.el); };
      li.append(q);
    }
    const time = chatEl('time', '', new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    const [bits, shown] = chatBits(m.text);
    li.append(time, chatEl('b', '', m.who), ...(m.to || m.dm ? [chatEl('small', 'muted', `to ${m.to || 'you'} `)] : []), ...bits);
    if (m.edited) li.append(chatEl('small', 'muted', ' (edited)'));
    if (m.att) {
      if (m.url && (m.from === 'me' || m.done)) li.append(chatMedia(m.att.type, m.url));
      if (!m.done) li.append(chatEl('span', 'hint chatprog', `${m.from === 'me' ? 'Sending' : 'Getting'} the ${kindOf(m.att)}… ${Math.floor(100 * (m.prog || 0))}%`));
    }
    if (m.file) {
      const f = chatEl('span', 'chatfile', `📄 ${m.file.name} · ${sizeText(m.file.size)} `);
      if (m.from === 'me') f.append(chatEl('span', 'hint', 'Friends can download it while you stay in the room.'));
      else if (m.done) f.append(chatEl('span', 'hint', 'Saved.'));
      else if (gets.has(m.id)) f.append(chatEl('span', 'hint chatprog', gets.get(m.id).paused ? `Paused at ${Math.floor(100 * (m.prog || 0))}%: waiting for ${m.who} to reconnect…` : `Downloading… ${Math.floor(100 * (m.prog || 0))}%`));
      else if (m.from) { const b = chatEl('button', 'btn small', 'Download'); b.type = 'button'; b.onclick = () => getFile(m); f.append(b); }
      li.append(f);
    }
    li.append(...shown);
    const rs = Object.entries(m.react).filter(([, who]) => who.size);
    if (rs.length) {
      const row = chatEl('div', 'reacts');
      for (const [e, who] of rs) {
        const b = chatEl('button', 'btn small', `${e} ${who.size}`);
        b.type = 'button';
        b.title = [...who].join(', ');
        b.setAttribute('aria-pressed', String(who.has(myName || 'You')));
        b.onclick = () => react(m.id, e);
        row.append(b);
      }
      li.append(row);
    }
    const acts = chatEl('div', 'acts');
    const act = (text, label, fn) => { const b = chatEl('button', '', text); b.type = 'button'; b.title = label; b.setAttribute('aria-label', `${label}: ${m.who}, ${lineText(m).slice(0, 40)}`); b.onclick = fn; acts.append(b); };
    for (const e of REACTS) act(e, `React ${e}`, () => react(m.id, e));
    act('Reply', 'Reply', () => { replyTo = m.id; editing = ''; chatBar(); $('chatText').focus(); });
    act(m.pin ? 'Unpin' : 'Pin', m.pin ? 'Unpin' : 'Pin', () => pinMsg(m.id, !m.pin, true));
    if (m.from === 'me' && m.text) act('Edit', 'Edit', () => editMsg(m.id));
    if (m.from === 'me') act('Delete', 'Delete', () => { if (confirm('Delete this message for everyone?')) { sendOnce({ t: 'chatDel', id: m.id }); roomKeep.delete(m.id); if (sess) sess.log.delete(m.id); dropMsg(m.id); unshare(m.id); } });
    li.append(acts);
    sessSave(); // an edit, a reaction or a picture that's in
    keepSave();
  }
  function addMsg(m, before) {
    if (!m.id || msgs.has(m.id)) return null;
    m.react = {};
    msgs.set(m.id, m);
    if (sess && !m.old) sess.log.set(m.id, m); // not what this PC kept from before
    if (m.text && !m.to && !m.dm) { roomKeep.set(m.id, m); if (roomKeep.size > KEEP + 50) roomKeep.delete(roomKeep.keys().next().value); }
    draw(m);
    const log = $('chatLog'), end = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    log.insertBefore(m.el, before || null);
    m.el.hidden = !found(m);
    if (m.pin) pinsShow();
    if (m.att || m.file) { shared.push({ id: m.id, who: m.who + (m.to ? ` to ${m.to}` : m.dm ? ' to you' : ''), at: m.at, name: m.file ? m.file.name : m.att.type.startsWith('image/') ? 'Picture' : 'Video', size: (m.file || m.att).size }); if (shared.length > 500) shared.shift(); filesShow(); }
    while (log.children.length > 100) dropMsg(log.firstElementChild.dataset.id);
    if (end || m.from === 'me') log.scrollTop = log.scrollHeight;
    pushRemote();
    return m;
  }
  function dropMsg(id) {
    const m = msgs.get(id);
    if (!m) return;
    msgs.delete(id);
    incoming.delete(id);
    offers.delete(id);
    getEnd(id);
    m.el.remove();
    if (roomKeep.has(id)) roomKeep.set(id, keepRow(m));
    if (sess && sess.log.has(id)) sess.log.set(id, sessRow(m)); // Past sessions keep its words, not its node and listeners (they piled up past the 100 shown)
    if (m.pin) pinsShow();
    if (m.url && m.url.startsWith('blob:')) URL.revokeObjectURL(m.url);
    pushRemote();
  }
  function react(id, e, who = myName || 'You', on) {
    const m = msgs.get(id);
    if (!m || !REACTS.includes(e)) return;
    const set = m.react[e] || (m.react[e] = new Set());
    if (on === undefined) { on = !set.has(who); sendOnce({ t: 'react', id, e, on }); }
    if (on) set.add(who); else set.delete(who);
    draw(m);
  }
  function pinMsg(id, on, mine) {
    const m = msgs.get(id);
    if (!m || !!m.pin === on) return;
    m.pin = on;
    if (mine) sendOnce({ t: 'pin', id, on });
    draw(m);
    pinsShow();
  }
  // the pinned messages above the chat, with their links: click one to see it in the chat
  function pinsShow() {
    const list = [...msgs.values()].filter((m) => m.pin);
    $('chatPins').hidden = !list.length;
    $('chatPins').replaceChildren(...list.map((m) => {
      const row = chatEl('div'), go = chatEl('button', 'btn small', 'Show'), x = chatEl('button', 'btn small', 'Unpin');
      go.type = x.type = 'button';
      go.onclick = () => { if (!$('chatFiles').hidden) $('chatFilesBtn').click(); if (m.el.hidden) { $('chatFind').value = ''; chatFind(); } flash(m.el); };
      x.onclick = () => pinMsg(m.id, false, true);
      row.append('📌', chatEl('span', 'grow'), go, x);
      row.children[0].append(chatEl('b', '', m.who), ...(m.text ? chatBits(m.text)[0] : [lineText(m)]));
      return row;
    }));
  }
  const found = (m) => { const q = $('chatFind').value.trim().toLowerCase(); return !q || `${m.who} ${m.text} ${m.file ? m.file.name : ''}`.toLowerCase().includes(q); };
  function chatFind() { for (const m of msgs.values()) m.el.hidden = !found(m); }
  $('chatFind').addEventListener('input', chatFind);
  // Files (What's new 120): every picture, video and file shared in this room, this visit (shared) and earlier visits
  // kept in Past sessions; drawn only while it's open
  let shared = []; // { id, who, at, kind, name, size } this visit, newest last
  const unshare = (id) => { shared = shared.filter((x) => x.id !== id); filesShow(); };
  $('chatFilesBtn').addEventListener('click', () => {
    const on = $('chatFiles').hidden;
    $('chatFilesBtn').setAttribute('aria-pressed', String(on));
    $('chatFiles').hidden = !on;
    $('chatLog').hidden = on;
    filesShow();
  });
  async function filesShow() {
    if ($('chatFiles').hidden) return;
    const here = room, old = !sess ? [] : (await histList()).filter((s) => s.room === here && s.id !== sess.id);
    if ($('chatFiles').hidden || room !== here) return;
    const row = (when, who, what, ...btns) => { const li = chatEl('li'); li.append(chatEl('time', '', when), chatEl('span', 'grow', `${who}: ${what}`), ...btns); return li; };
    const btn = (text, fn) => { const b = chatEl('button', 'btn small', text); b.type = 'button'; b.onclick = fn; return b; };
    const now = [...shared].reverse().map((x) => {
      const m = msgs.get(x.id), btns = [];
      if (m) btns.push(btn('Show', () => { $('chatFilesBtn').click(); if (m.el.hidden) { $('chatFind').value = ''; chatFind(); } flash(m.el); }));
      if (m && m.file && m.from && m.from !== 'me' && !m.done && !gets.has(m.id)) btns.push(btn('Download', () => getFile(m)));
      return row(new Date(x.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), x.who, `${x.name} · ${sizeText(x.size)}`, ...btns);
    });
    const before = old.flatMap((s) => s.msgs.filter((m) => m.att || m.file).reverse().map((m) => row(histWhen(m.at), m.who, m.file || (m.att.startsWith('image') ? 'Picture' : 'Video'), btn('Open', () => histOpen(s, m.id)))));
    $('chatFiles').replaceChildren(...now, ...before);
    if (!now.length && !before.length) $('chatFiles').append(chatEl('li', 'hint', 'Nothing shared in this room yet. Pictures, videos and files sent in the chat show here.'));
  }
  function editMsg(id) {
    const m = msgs.get(id);
    if (!m || m.from !== 'me' || !m.text) return;
    editing = id;
    replyTo = '';
    $('chatText').value = m.text;
    chatBar();
    $('chatText').focus();
  }
  // the line above the box: what you're replying to or editing, with Cancel
  function chatBar() {
    const r = msgs.get(replyTo), bar = $('chatBar');
    if (!msgs.has(editing)) editing = '';
    if (!r) replyTo = '';
    bar.hidden = !r && !editing;
    $('chatBarText').textContent = editing ? 'Editing your message. Esc to cancel.' : r ? `Replying to ${r.who}: ${lineText(r).slice(0, 60)}` : '';
    $('chatText').placeholder = editing ? 'Edit your message' : 'Message everyone in the room. @ to mention';
  }
  function chatCancel() { if (editing) $('chatText').value = ''; replyTo = editing = ''; chatBar(); }
  // a message from the room (or the history the host sends): shown, popped up, and on the overlay
  function takeChat(p, m) {
    const text = typeof m.text === 'string' ? m.text.trim().slice(0, 1000) : '';
    const att = m.att && typeof m.att === 'object' && ATT_TYPE.test(m.att.type) && Number.isFinite(m.att.size) && m.att.size > 0 && m.att.size <= FILE_MAX ? { type: m.att.type, size: m.att.size } : null;
    const file = !att && m.file && typeof m.file === 'object' && typeof m.file.name === 'string' && m.file.name.trim() && Number.isSafeInteger(m.file.size) && m.file.size > 0
      ? { name: m.file.name.trim().slice(-200).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_'), size: m.file.size } : null;
    if (!text && !att && !file) return;
    const got = addMsg({ id: typeof m.id === 'string' && /^\w{1,16}$/.test(m.id) ? m.id : newId(), from: p.id, who: nameOf(p), text, at: Date.now(), re: typeof m.re === 'string' ? m.re : '', att, file, dm: m.dm === 1 });
    if (!got) return;
    if (att) incoming.set(got.id, { from: p.id, parts: [], got: 0 });
    const line = lineText(got), ping = pings(text);
    chats.push({ name: got.who, text: line.slice(0, 140), at: performance.now() });
    if (chats.length > 3) chats.shift();
    if (ping) { notify(`${got.who} mentioned you: ${line.slice(0, 100)}`, true); if (opts.chimes) chime('ping'); }
    else if (!overlayOn && (league || document.hidden || !$('chatLog').offsetParent)) notify(`${got.who}: ${line.slice(0, 100)}`);
    $('chatTyping').textContent = '';
    p.typingAt = 0;
    pushOverlay();
  }
  function takePart(p, m) {
    const f = incoming.get(m.id), msg = msgs.get(m.id);
    if (!f || !msg || f.from !== p.id || !(m.d instanceof ArrayBuffer || m.d instanceof Uint8Array) || m.i !== f.parts.length) return;
    f.parts.push(m.d);
    f.got += m.d.byteLength;
    if (f.got > msg.att.size) return dropMsg(m.id); // more than they said
    msg.prog = f.got / msg.att.size;
    if (f.got === msg.att.size) {
      incoming.delete(m.id);
      const blob = new Blob(f.parts, { type: msg.att.type });
      msg.url = URL.createObjectURL(blob);
      msg.done = true;
      sessFile(msg.id, blob);
      draw(msg);
    } else if (f.parts.length % 16 === 1) draw(msg); // the percentage, now and then
  }
  function chatMsg(p, m) {
    if (m.t === 'chat') return takeChat(p, m);
    if (m.t === 'part') return takePart(p, m);
    if (m.t === 'fpart') return takeFilePart(p, m);
    if (m.t === 'fileGet') return sendOffer(p, m.id, m.o);
    if (m.t === 'fileGone') return getEnd(m.id, `${nameOf(p)} doesn’t have it anymore`);
    const own = msgs.get(m.id);
    if (m.t === 'pin' && own) { if (m.on === true && !own.pin) notify(`${nameOf(p)} pinned a message`); return pinMsg(m.id, m.on === true); }
    if (m.t === 'react' && own) return react(m.id, m.e, nameOf(p), m.on === true);
    if (m.t === 'chatEdit' && own && own.from === p.id && typeof m.text === 'string' && m.text.trim()) { own.text = m.text.trim().slice(0, 1000); own.edited = true; return draw(own); }
    if (m.t === 'chatDel' && own && own.from === p.id) { roomKeep.delete(m.id); if (sess) sess.log.delete(m.id); unshare(m.id); return dropMsg(m.id); }
    if (m.t === 'typing') { p.typingAt = performance.now(); return typingShow(); }
    if (m.t === 'chatAsk' && Array.isArray(m.ids)) return tellOnce(p, chatHist(new Set(m.ids.slice(-KEEP))));
    if (m.t === 'chatHist' && Array.isArray(m.list) && (p.slot === hostSlot() || p.asked)) { p.asked = false; histAdd(m.list.slice(-HIST_MAX)); }
  }
  // past messages (from who's there, or kept on this PC) go in by time, not at the end
  function histAdd(list, old) {
    const log = $('chatLog');
    for (const h of list) {
      if (!h || typeof h.text !== 'string' || !h.text.trim() || typeof h.id !== 'string' || !/^\w{1,16}$/.test(h.id) || msgs.has(h.id)) continue;
      const at = Number.isFinite(h.at) ? h.at : Date.now(), before = [...log.children].find((li) => (msgs.get(li.dataset.id) || {}).at > at);
      addMsg({ id: h.id, from: !old && h.by === peer.id ? 'me' : !old && peers.has(h.by) ? h.by : '', who: String(h.who || '').slice(0, 24) || 'Someone', text: h.text.trim().slice(0, 1000), at, re: typeof h.re === 'string' ? h.re : '', edited: h.edited === true, pin: h.pin === true, old }, before);
    }
  }
  // to whoever joins: the last 30 and what's pinned; to whoever asks: up to HIST_MAX they don't have
  const chatHist = (have) => {
    const all = [...roomKeep.values()].filter((m) => !have || !have.has(m.id)).sort((a, b) => a.at - b.at), list = all.filter((m, i) => i >= all.length - (have ? HIST_MAX : 30) || m.pin).slice(-HIST_MAX);
    return { t: 'chatHist', list: list.map((m) => ({ id: m.id, by: m.from === 'me' ? peer.id : m.from || '', who: m.who, text: m.text, at: m.at, re: m.re, edited: !!m.edited, pin: !!m.pin })) };
  };
  function typingShow() {
    const now = performance.now(), who = [...peers.values()].filter((p) => now - (p.typingAt || 0) < 4000).map(nameOf);
    $('chatTyping').textContent = !who.length ? '' : who.length > 2 ? 'Several people are typing…' : `${who.join(' and ')} ${who.length > 1 ? 'are' : 'is'} typing…`;
    if (who.length) setTimeout(typingShow, 1000);
  }
  function sendChat(text) {
    text = text.trim().slice(0, 1000);
    if (!text || !peer) return false;
    if (editing) {
      const m = msgs.get(editing);
      if (m && m.text !== text) { m.text = text; m.edited = true; sendOnce({ t: 'chatEdit', id: m.id, text }); draw(m); }
    } else {
      const id = newId(), re = msgs.has(replyTo) ? replyTo : '';
      sendOnce({ t: 'chat', id, text, ...(re && { re }) });
      addMsg({ id, from: 'me', who: myName || 'You', text, at: Date.now(), re });
    }
    replyTo = editing = '';
    chatBar();
    return true;
  }
  // a picture or video to everyone in the room: the message first, then its pieces to each friend in turn, waiting
  // whenever a connection has more than 1 MB still to send
  // dm: a friend it goes to alone (a file dropped on their card, What's new 120), marked as theirs ({dm: 1}) and never
  // in the history the host sends. Each piece is read from the file as it goes, so a 50 MB video isn't held twice.
  async function sendFile(file, dm) {
    if (!peer) return notify('Join a voice room first.', true), false;
    if (!file.size) return notify('That file is empty.', true), false;
    const media = ATT_TYPE.test(file.type) && file.size <= FILE_MAX; // shown in the chat; anything else is offered (getFile)
    const id = newId(), att = media ? { type: file.type, size: file.size } : null, fil = media ? null : { name: file.name.slice(-200) || 'file', size: file.size };
    const text = dm ? '' : $('chatText').value.trim().slice(0, 1000), re = !dm && msgs.has(replyTo) ? replyTo : '';
    if (!dm) {
      if (editing) chatCancel();
      $('chatText').value = '';
    }
    const msg = { t: 'chat', id, text, ...(media ? { att } : { file: fil }), ...(re && { re }), ...(dm && { dm: 1 }) };
    if (dm) tellOnce(dm, msg); else sendOnce(msg);
    const m = addMsg({ id, from: 'me', who: myName || 'You', text, at: Date.now(), re, att, file: fil, to: dm ? nameOf(dm) : '', url: media ? URL.createObjectURL(file) : '' });
    if (!dm) { replyTo = ''; chatBar(); }
    if (!media) { offers.set(id, file); return true; }
    sessFile(id, file);
    const to = (dm ? [dm] : [...peers.values()]).map((p) => [...p.conns][0]).filter(Boolean);
    for (let i = 0, o = 0; o < file.size; i++, o += PART) {
      const d = await file.slice(o, o + PART).arrayBuffer();
      for (const c of to) {
        while (c.open && c.dataChannel && c.dataChannel.bufferedAmount > 1e6) await new Promise((r) => setTimeout(r, 30));
        if (c.open) c.send({ t: 'part', id, i, d });
      }
      if (!msgs.has(id)) return true; // deleted while sending
      m.prog = Math.min(1, (o + PART) / file.size);
      if (i % 16 === 0) draw(m);
    }
    m.done = true;
    draw(m);
    return true;
  }
  // a file you offered, to the friend who asked, from byte o on (more than 0 when it resumes): read and sent a piece at
  // a time, so its size doesn't matter. A newer ask for the same file stops an older loop (p.up).
  async function sendOffer(p, id, o) {
    const file = offers.get(id), c = [...p.conns].find((x) => x.open);
    if (!c) return;
    if (!file) return c.send({ t: 'fileGone', id });
    const tok = {};
    (p.up || (p.up = new Map())).set(id, tok);
    for (o = Number.isSafeInteger(o) && o > 0 ? o : 0; o < file.size; o += PART) {
      while (c.open && c.dataChannel && c.dataChannel.bufferedAmount > 256e3) await new Promise((r) => setTimeout(r, 20)); // a short queue, so voice messages aren't stuck behind it
      if (!c.open || !offers.has(id) || p.up.get(id) !== tok) return;
      c.send({ t: 'fpart', id, o, d: await file.slice(o, o + PART).arrayBuffer() });
    }
    p.up.delete(id);
  }
  // Download on a file a friend offered: you pick where it goes (straight to disk, so any size), then ask them for it.
  // ponytail: a browser without the save picker (a phone) keeps it in memory until it's in, so a big one may not fit.
  async function getFile(m) {
    const p = peers.get(m.from);
    if (!p || !p.conns.size) return notify(`${m.who} isn’t in the room anymore, so their file can’t come.`, true);
    let w = null;
    if (window.showSaveFilePicker) {
      try { w = await (await window.showSaveFilePicker({ suggestedName: m.file.name })).createWritable(); } catch (e) { if (e.name === 'AbortError') return; }
    }
    if (gets.has(m.id) || !msgs.has(m.id)) { if (w) w.abort().catch(() => {}); return; } // clicked twice, or gone while you picked
    gets.set(m.id, { from: p.id, w, parts: [], got: 0, chain: Promise.resolve(), paused: 0, at: performance.now() });
    tellOnce(p, { t: 'fileGet', id: m.id, o: 0 });
    draw(m);
  }
  function takeFilePart(p, m) {
    const g = gets.get(m.id), msg = msgs.get(m.id);
    if (!g || !msg || g.from !== p.id || !(m.d instanceof ArrayBuffer || m.d instanceof Uint8Array) || m.o !== g.got) return; // each piece starts where the last ended (PeerJS may hand it over as either)
    g.got += m.d.byteLength;
    g.at = performance.now();
    if (g.got > msg.file.size) return getEnd(m.id, 'it came bigger than they said');
    if (g.w) { const d = m.d; g.chain = g.chain.then(() => g.w.write(d)).catch((e) => getEnd(m.id, e.message)); }
    else g.parts.push(m.d);
    msg.prog = g.got / msg.file.size;
    if (g.got < msg.file.size) { if (g.got % (64 * PART) < PART) draw(msg); return; }
    gets.delete(m.id);
    if (g.w) g.chain.then(() => g.w.close()).catch(() => {});
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(g.parts)); a.download = msg.file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    msg.done = true;
    draw(msg);
    notify(`${msg.file.name} is saved.`, true);
  }
  // a download that stops (why: shown), or one dropped with its message
  function getEnd(id, why) {
    const g = gets.get(id), m = msgs.get(id);
    if (!g) return;
    gets.delete(id);
    clearTimeout(g.paused);
    if (g.w) g.chain.then(() => g.w.abort()).catch(() => {});
    if (why && m) { notify(`${m.file.name} didn’t finish: ${why}.`, true); draw(m); }
  }
  // What's new 120: a friend's connection that drops pauses their downloads for 2 minutes (they left on purpose: they
  // stop); once they're back (letIn, same slot) each asks for the rest from where it stopped
  function getPause(p, left) {
    for (const [id, g] of gets) {
      if (g.from !== p.id) continue;
      if (left) { getEnd(id, `${nameOf(p)} left`); continue; }
      clearTimeout(g.paused);
      g.paused = setTimeout(() => getEnd(id, `${nameOf(p)} didn’t come back`), 120000);
      const m = msgs.get(id);
      if (m) draw(m);
    }
  }
  function getResume(p) {
    for (const [id, g] of gets) if (g.from === p.id && g.paused) { clearTimeout(g.paused); g.paused = 0; g.at = performance.now(); tellOnce(p, { t: 'fileGet', id, o: g.got }); const m = msgs.get(id); if (m) draw(m); }
  }
  // a download with nothing new for 15 s while its sender is here (an ask lost as a connection came back): asked again
  setInterval(() => {
    for (const [id, g] of gets) {
      const p = peers.get(g.from);
      if (g.paused || !p || performance.now() - g.at < 15000) continue;
      g.at = performance.now();
      tellOnce(p, { t: 'fileGet', id, o: g.got });
    }
  }, 5000);
  const chatText = $('chatText');
  $('chatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (sendChat(chatText.value)) chatText.value = '';
    $('chatPick').replaceChildren();
  });
  $('chatAttach').addEventListener('click', () => $('chatFile').click());
  $('chatFile').addEventListener('change', async (e) => { for (const f of [...e.target.files]) await sendFile(f); e.target.value = ''; });
  $('chatBarX').addEventListener('click', chatCancel);
  chatText.addEventListener('paste', (e) => { const fs = [...(e.clipboardData ? e.clipboardData.files : [])]; if (fs.length) { e.preventDefault(); fs.forEach(sendFile); } });
  const chatPanel = $('chatForm').closest('section');
  chatPanel.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); chatPanel.classList.add('dropping'); } });
  chatPanel.addEventListener('dragleave', (e) => { if (!chatPanel.contains(e.relatedTarget)) chatPanel.classList.remove('dropping'); });
  chatPanel.addEventListener('drop', (e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); chatPanel.classList.remove('dropping'); [...e.dataTransfer.files].forEach(sendFile); });
  // @ suggests the names in the room; Tab or a click fills one in
  function mentionPick() {
    const at = chatText.value.slice(0, chatText.selectionStart).match(/@([^@\s]*)$/);
    const list = !at ? [] : ['everyone', ...chatNames().filter((n) => n !== myName)].filter((n) => n.toLowerCase().startsWith(at[1].toLowerCase())).slice(0, 6);
    $('chatPick').replaceChildren(...list.map((n) => {
      const b = chatEl('button', 'btn small', `@${n}`);
      b.type = 'button';
      b.onclick = () => {
        const i = chatText.selectionStart - at[1].length;
        chatText.setRangeText(`${n} `, i, chatText.selectionStart, 'end');
        $('chatPick').replaceChildren();
        chatText.focus();
      };
      return b;
    }));
  }
  chatText.addEventListener('input', () => {
    mentionPick();
    if (peer && chatText.value && performance.now() - typingSent > 3000) { typingSent = performance.now(); sendOnce({ t: 'typing' }); }
  });
  chatText.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && $('chatPick').firstChild) { e.preventDefault(); $('chatPick').firstChild.click(); }
    else if (e.key === 'Escape' && (replyTo || editing)) chatCancel();
    else if (e.key === 'ArrowUp' && !chatText.value) { const mine = [...msgs.values()].filter((m) => m.from === 'me' && m.text).pop(); if (mine) { e.preventDefault(); editMsg(mine.id); } }
  });
  // ---- past sessions (What's new 59): every voice room you're in, who was there and its chat (pictures too), kept in
  // this browser's IndexedDB for 30 days and never sent anywhere. Saved two seconds after each change, every minute,
  // and when you leave. Opening the list deletes what's older.
  const HIST_DAYS = 30;
  let sess = null, sessT = 0;
  const histDb = new Promise((ok) => {
    try {
      const r = indexedDB.open('premade-sessions', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('sessions', { keyPath: 'id' }); r.result.createObjectStore('files', { keyPath: 'id' }); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null);
    } catch { ok(null); }
  });
  async function histDo(name, mode, fn, dbp = histDb) {
    const db = await dbp;
    if (!db) return null;
    return new Promise((ok) => {
      const t = db.transaction(name, mode), r = fn(t.objectStore(name));
      t.oncomplete = () => ok(r ? r.result : null);
      t.onerror = t.onabort = () => ok(null);
    });
  }
  function sessStart() { sess = opts.history ? { id: Date.now(), room, start: Date.now(), people: new Set(), log: new Map() } : null; }
  // a message as Past sessions keeps it
  const sessRow = (m) => ({ id: m.id, who: m.who, text: m.text, at: m.at, re: m.re, edited: !!m.edited, att: m.att ? m.att.type : '', file: m.file ? m.file.name : '',
    react: Object.fromEntries(Object.entries(m.react).filter(([, w]) => w.size).map(([e, w]) => [e, [...w]])) });
  function sessSave(now) {
    const s = sess;
    if (!s) return;
    clearTimeout(sessT);
    sessT = setTimeout(() => {
      if (!s.people.size && !s.log.size) return; // alone the whole time
      const msgs = [...s.log.values()].map((m) => (m.el ? sessRow(m) : m));
      histDo('sessions', 'readwrite', (o) => o.put({ id: s.id, room: s.room, start: s.start, end: Date.now(), people: [...s.people], msgs }));
    }, now ? 0 : 2000);
  }
  setInterval(() => sessSave(), 60000);
  // What's new 130: each room's chat, kept on this PC (its own IndexedDB, the last KEEP text messages per room, 30
  // days after you were last in it), shown when you come back; on joining you ask each friend there for what you missed
  // (chatAsk with the ids you have) and they ask you. Nothing on our server. Off with Keep my voice sessions.
  const KEEP = 200, HIST_MAX = 120;
  let roomKeep = new Map(), keepReady = Promise.resolve(), keepT = 0; // id -> a message (or its row once it's off screen), this room's public text
  const chatDb = new Promise((ok) => {
    try {
      const r = indexedDB.open('premade-roomchat', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('rooms', { keyPath: 'room' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null);
    } catch { ok(null); }
  });
  const keepRow = (m) => (m.el ? { id: m.id, who: m.who, text: m.text, at: m.at, re: m.re, edited: !!m.edited, pin: !!m.pin } : m);
  function keepLoad(code) {
    roomKeep = new Map();
    if (!opts.history) return (keepReady = Promise.resolve());
    keepReady = histDo('rooms', 'readonly', (o) => o.get(code), chatDb).then((k) => { if (room === code && k && Array.isArray(k.msgs)) histAdd(k.msgs.slice(-KEEP), true); });
    return keepReady;
  }
  function keepSave(now) {
    const k = roomKeep, r = room;
    if (!opts.history || !r) return;
    clearTimeout(keepT);
    const go = () => {
      const list = [...k.values()].map(keepRow).sort((a, b) => a.at - b.at).slice(-KEEP);
      if (list.length) histDo('rooms', 'readwrite', (o) => o.put({ room: r, at: Date.now(), msgs: list }), chatDb);
    };
    if (now) go(); else keepT = setTimeout(go, 2000);
  }
  function sessFile(id, blob) { if (sess) histDo('files', 'readwrite', (o) => o.put({ id, sess: sess.id, blob })); }
  // the sessions in these 30 days, newest first; older ones and their pictures are deleted
  async function histList() {
    const all = (await histDo('sessions', 'readonly', (o) => o.getAll())) || [], old = Date.now() - HIST_DAYS * 864e5;
    const gone = all.filter((s) => s.end < old).map((s) => s.id);
    if (gone.length) await histDrop(gone);
    return all.filter((s) => s.end >= old).sort((a, b) => b.start - a.start);
  }
  function histClean() { // once at the start: sessions, and rooms you haven't been in, for 30 days go
    const old = Date.now() - HIST_DAYS * 864e5;
    histList();
    histDo('rooms', 'readwrite', (o) => { const r = o.openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return; if (!(c.value.at >= old)) c.delete(); c.continue(); }; }, chatDb);
  }
  setTimeout(histClean, 5000);
  async function histDrop(ids) {
    const set = new Set(ids);
    await histDo('sessions', 'readwrite', (o) => { for (const id of set) o.delete(id); });
    await histDo('files', 'readwrite', (o) => { const r = o.openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return; if (set.has(c.value.sess)) c.delete(); c.continue(); }; });
  }
  const histRoom = (s) => (GAME_ROOM.test(s.room) ? 'League game' : `Room ${s.room.toUpperCase()}`);
  const histWhen = (t) => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  async function histShow() {
    if (!$('histBox').open) return;
    const list = await histList();
    $('histRows').replaceChildren(...list.map((s) => {
      const li = document.createElement('li'), b = chatEl('button', 'btn small', `${histWhen(s.start)} · ${histRoom(s)} · ${Math.max(1, Math.round((s.end - s.start) / 60000))} min`);
      b.type = 'button';
      b.onclick = () => histOpen(s);
      li.append(b, ` ${s.people.join(', ') || 'Just you'} · ${s.msgs.length} message${s.msgs.length === 1 ? '' : 's'}`);
      return li;
    }));
    $('histNote').textContent = list.length ? '' : 'No sessions yet. Join a voice room and it shows here.';
  }
  let histOpenId = 0;
  const histUrls = [];
  async function histOpen(s, at) {
    histOpenId = s.id;
    histUrls.splice(0).forEach((u) => URL.revokeObjectURL(u));
    $('histTitle').textContent = `${histRoom(s)}, ${histWhen(s.start)} to ${new Date(s.end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    $('histWho').textContent = `With ${s.people.join(', ') || 'nobody else'}.`;
    const byId = new Map(s.msgs.map((m) => [m.id, m]));
    $('histLog').replaceChildren(...await Promise.all(s.msgs.map(async (m) => {
      const li = document.createElement('li'), r = byId.get(m.re), [bits, shown] = chatBits(m.text);
      li.dataset.id = m.id;
      if (m.re) li.append(chatEl('span', 'quote', r ? `↪ ${r.who}: ${(r.text || 'a picture or video').slice(0, 80)}` : '↪ a message from before'));
      li.append(chatEl('time', '', new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })), chatEl('b', '', m.who), ...bits);
      if (m.edited) li.append(chatEl('small', 'muted', ' (edited)'));
      if (m.att) {
        const f = await histDo('files', 'readonly', (o) => o.get(m.id));
        if (f && f.blob) { const u = URL.createObjectURL(f.blob); histUrls.push(u); li.append(chatMedia(m.att, u)); } else li.append(chatEl('span', 'hint', ` (a ${m.att.startsWith('image') ? 'picture' : 'video'} that didn’t finish)`));
      }
      if (m.file) li.append(chatEl('span', 'chatfile', `📄 ${m.file}`));
      li.append(...shown);
      const rs = Object.entries(m.react || {});
      if (rs.length) li.append(chatEl('div', 'reacts', rs.map(([e, w]) => `${e} ${w.length}`).join('  ')));
      return li;
    })));
    $('histDlg').showModal();
    const hit = at && $('histLog').querySelector(`li[data-id="${CSS.escape(at)}"]`);
    if (hit) flash(hit);
  }
  // search every saved session's chat (What's new 120): up to 50 hits, newest first; a hit opens its session there
  let histFindT = 0;
  $('histFind').addEventListener('input', () => {
    clearTimeout(histFindT);
    histFindT = setTimeout(async () => {
      const q = $('histFind').value.trim().toLowerCase();
      if (!q) return $('histHits').replaceChildren();
      const hits = [];
      for (const s of await histList()) for (const m of [...s.msgs].reverse()) if (hits.length < 50 && `${m.who} ${m.text} ${m.file || ''}`.toLowerCase().includes(q)) hits.push([s, m]);
      if ($('histFind').value.trim().toLowerCase() !== q) return; // typed on meanwhile
      $('histHits').replaceChildren(...hits.map(([s, m]) => {
        const li = document.createElement('li'), b = chatEl('button', 'btn small', `${histWhen(m.at)} · ${histRoom(s)}`);
        b.type = 'button';
        b.onclick = () => histOpen(s, m.id);
        li.append(b, ` ${m.who}: ${(m.text || m.file || 'a picture or video').slice(0, 120)}`);
        return li;
      }));
      if (!hits.length) $('histHits').append(chatEl('li', 'hint', 'No past chat matches that.'));
    }, 250);
  });
  $('histBox').addEventListener('toggle', histShow);
  $('histClose').addEventListener('click', () => $('histDlg').close());
  $('histDel').addEventListener('click', async () => {
    if (!confirm('Delete this session and its chat from this computer?')) return;
    await histDrop([histOpenId]);
    $('histDlg').close();
    histShow();
  });
