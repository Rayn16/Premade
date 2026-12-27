// Rooms while our server is down (What's new 269), in headless Chromium with two local PeerServers: "ours", behind a
// gate this test shuts (every request answers 500, open sockets cut), and the backup. Checks that a room is made and
// joined on the backup, goes back to ours and over again with the same voice call, that someone who took a slot on ours
// meanwhile doesn't lock its owner out, that a server that's down isn't asked without a pause, and that a room with a
// password never uses the backup.
// Needs the npm packages peer@1.0.2, peerjs@1.5.4 and playwright; run with NODE_PATH listing their node_modules.
require('./site/join');
const fs = require('fs'), path = require('path'), http = require('http'), net = require('net'), assert = require('assert');
const { PeerServer } = require('peer');
const { chromium } = require('playwright');
const SITE = path.join(__dirname, 'site'), PEERJS = fs.readFileSync(require.resolve('peerjs/dist/peerjs.min.js'));
const cors = { 'access-control-allow-origin': '*' };
const URL_ = 'http://127.0.0.1:8121/index.html?peer=127.0.0.1:9121&backup=127.0.0.1:9123&debug', ROOM = 'backuproom';
const ID = `lolprox-${ROOM}-`;
let down = true, asked = 0; // asked: sockets asked of ours while it was down
const socks = new Set(), onBackup = new Set();

const ours = PeerServer({ host: '127.0.0.1', port: 9122, path: '/' });
const backup = PeerServer({ host: '127.0.0.1', port: 9123, path: '/' });
backup.on('connection', (c) => onBackup.add(c.getId()));
backup.on('disconnect', (c) => onBackup.delete(c.getId()));
http.createServer((q, r) => { r.writeHead(down ? 500 : 200, cors); r.end(down ? 'error code: 1101' : '[]'); })
  .on('upgrade', (q, s, head) => {
    s.on('error', () => {});
    if (down) { asked++; return s.end('HTTP/1.1 500 Internal Server Error\r\nConnection: close\r\n\r\n'); }
    const up = net.connect(9122, '127.0.0.1', () => {
      up.write(`${q.method} ${q.url} HTTP/1.1\r\n${q.rawHeaders.reduce((t, v, i) => t + v + (i % 2 ? '\r\n' : ': '), '')}\r\n`);
      up.write(head);
      s.pipe(up).pipe(s);
    });
    up.on('error', () => s.destroy());
    up.on('close', () => s.destroy());
    s.on('close', () => { up.destroy(); socks.delete(s); });
    socks.add(s);
  }).listen(9121, '127.0.0.1');
const shut = () => { down = true; for (const s of socks) s.destroy(); };
http.createServer((q, r) => {
  const f = path.join(SITE, new URL(q.url, 'http://x').pathname);
  if (!f.startsWith(SITE + path.sep) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'text/html' });
  fs.createReadStream(f).pipe(r);
}).listen(8121, '127.0.0.1');

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const player = async (name) => {
    const c = await browser.newContext();
    await c.route((u) => u.hostname !== '127.0.0.1', (r) => (/npm\/peerjs/.test(r.request().url()) ? r.fulfill({ body: PEERJS, headers: { 'content-type': 'text/javascript', ...cors } }) : r.abort()));
    await c.addInitScript((n) => { localStorage.setItem('lpc-setup', '1'); localStorage.setItem('lpc-name', n); localStorage.setItem('lpc-news', '9999'); }, name);
    const p = await c.newPage();
    p.on('pageerror', (e) => { console.log(`[${name}] page error:`, e.message); process.exitCode = 1; });
    return p;
  };
  const until = (p, fn, arg, what) => p.waitForFunction(fn, arg, { timeout: 40000, polling: 100 }).catch(async () => {
    throw new Error(`timed out waiting for ${what}: ${JSON.stringify(await p.evaluate(() => [document.getElementById('msg').textContent, lpc.slot(), lpc.server(), lpc.backup(), lpc.peers()]))}`);
  });
  const join = async (p, room = ROOM) => { await p.goto(`${URL_}#${room}`); await p.click('#joinBtn'); };
  const live = (p, names, what) => until(p, (n) => lpc.peers().length === n.length && n.every((x) => lpc.peers().some((q) => q.name === x && q.live)), names, what);
  const on = (p, b, what) => until(p, (b) => lpc.server() && lpc.backup() === b, b, what);
  const msg = (p) => p.textContent('#msg');
  try {
    const ana = await player('Ana'), ben = await player('Ben');
    await join(ana);
    await on(ana, true, 'Ana on the backup');
    assert.match(await msg(ana), /runs on a backup/, 'and told so');
    await join(ben);
    await live(ben, ['Ana'], 'Ben hears Ana on the backup');
    await live(ana, ['Ben'], 'Ana hears Ben on the backup');
    const benId = `${ID}1`, call = await ana.evaluate((id) => lpc.callId(id), benId);

    down = false;
    await on(ana, false, 'Ana back on ours');
    await on(ben, false, 'Ben back on ours');
    assert.strictEqual(await msg(ana), '', 'the note goes');
    assert.strictEqual(await ana.evaluate((id) => lpc.callId(id), benId), call, 'on the same voice call');

    shut();
    await on(ana, true, 'Ana over to the backup');
    await on(ben, true, 'Ben over to the backup');
    assert.strictEqual(await ana.evaluate((id) => lpc.callId(id), benId), call, 'still the same voice call');
    const cat = await player('Cat');
    await join(cat);
    await live(cat, ['Ana', 'Ben'], 'Cat comes in on the backup');

    // Dee joins the moment ours is back and gets Ana's slot there: everyone ends up in one room
    const dee = await player('Dee');
    await dee.goto(`${URL_}#${ROOM}`);
    down = false;
    await dee.click('#joinBtn');
    await live(dee, ['Ana', 'Ben', 'Cat'], 'Dee with everyone');
    await live(ana, ['Ben', 'Cat', 'Dee'], 'Ana with everyone');
    for (const p of [ana, ben, cat, dee]) await on(p, false, 'everyone on ours');
    await live(ben, ['Ana', 'Cat', 'Dee'], 'Ben with everyone'); // or a pair still connecting as ours shuts can't in a hidden room
    await live(cat, ['Ana', 'Ben', 'Dee'], 'Cat with everyone');

    // hidden on the backup: off it at once, the voice stays, and ours isn't asked without a pause
    shut();
    for (const p of [ana, ben, cat, dee]) await on(p, true, 'everyone on the backup again');
    const host = (await Promise.all([ana, ben, cat, dee].map(async (p) => [await p.evaluate(() => lpc.slot()), p]))).sort((a, b) => a[0] - b[0])[0][1];
    await host.evaluate(() => document.getElementById('lockBtn').click());
    for (const p of [ana, ben, cat, dee]) await until(p, () => !lpc.server() && lpc.peers().length === 3, null, 'off the backup with the voice on');
    for (let i = 0; i < 50 && onBackup.size; i++) await ana.waitForTimeout(100);
    asked = 0;
    await ana.waitForTimeout(6000);
    assert(asked <= 16, `ours asked ${asked} times in 6 s by 4 players`);
    assert.strictEqual(onBackup.size, 0, 'a hidden room stays off the backup');
    assert.match(await msg(ana), /hidden rooms need it/);

    const eve = await player('Eve');
    await eve.goto(`${URL_}#${ROOM}.abcdef`);
    await until(eve, () => /rooms with a password need it/.test(document.getElementById('msg').textContent) || !document.getElementById('joinBtn').disabled, null, 'Eve\'s page');
    if (!/rooms with a password/.test(await msg(eve))) await eve.click('#joinBtn');
    await until(eve, () => /rooms with a password need it/.test(document.getElementById('msg').textContent), null, 'Eve told why');
    assert.strictEqual(onBackup.size, 0, 'nor does she try it there');

    down = false;
    for (const p of [ana, ben, cat, dee]) await on(p, false, 'the hidden room back on ours');
    // why joining failed, and nothing kept of rooms while Past sessions is hidden (What's new 273): Fay's PC has a session
    // and a room's chat from 40 days ago, which go, and ones from yesterday, which stay
    const fay = await player('Fay');
    await fay.goto(`${URL_}#fayroom`);
    const db = (put) => fay.evaluate(async (put) => {
      const out = {};
      for (const [name, store, key] of [['premade-sessions', 'sessions', 'id'], ['premade-roomchat', 'rooms', 'room']]) {
        const d = await new Promise((ok) => { const r = indexedDB.open(name, 1); r.onsuccess = () => ok(r.result); });
        const t = d.transaction(store, 'readwrite').objectStore(store), day = 864e5, now = Date.now();
        if (put) for (const [k, n] of [['old', 40], ['new', 1]]) t.put({ [key]: k, room: k, start: now - n * day, end: now - n * day, at: now - n * day, people: [], msgs: [] });
        out[store] = await new Promise((ok) => { const r = t.getAllKeys(); r.onsuccess = () => ok(r.result); });
        d.close();
      }
      return out;
    }, put);
    await until(fay, () => window.lpc, null, 'Fay’s page');
    await db(true);
    await fay.reload();
    await until(fay, () => window.lpc, null, 'Fay’s page again');
    await fay.waitForTimeout(6000);
    assert.deepStrictEqual(await db(), { sessions: ['new'], rooms: ['new'] }, 'over 30 days: gone at the start');
    const fails = async (name, re) => {
      await fay.evaluate((n) => { window.gum ||= navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('test', n); }; }, name);
      await fay.click('#joinBtn');
      await until(fay, (r) => new RegExp(r).test(document.getElementById('msg').textContent), re.source, `“${re.source}”`);
    };
    await fails('NotFoundError', /^Voice chat needs a microphone/);
    await fails('AbortError', /^Something went wrong while joining/);
    await fay.evaluate(() => { navigator.mediaDevices.getUserMedia = window.gum; });
    await fay.click('#joinBtn');
    await on(fay, false, 'Fay in a room');
    const gus = await player('Gus');
    await join(gus, 'fayroom');
    await live(fay, ['Gus'], 'Fay with Gus');
    await fay.waitForTimeout(2500);
    assert.deepStrictEqual(await db(), { sessions: ['new'], rooms: ['new'] }, 'the room she’s in now isn’t kept');

    // ours goes down the moment Hal comes in, before reaching anyone: they all find each other as soon as they're on the
    // backup, not on the 15 s round of dialling
    const hal = await player('Hal');
    await hal.goto(`${URL_}#fayroom`);
    ours.once('message', shut); // Hal's first offer
    await hal.click('#joinBtn');
    await on(hal, true, 'Hal on the backup');
    for (const p of [fay, gus]) await on(p, true, 'Fay and Gus on the backup');
    const t = Date.now();
    await live(hal, ['Fay', 'Gus'], 'Hal with Fay and Gus');
    assert(Date.now() - t < 5000, `Hal reached them ${Date.now() - t} ms after all three were on the backup`);
    console.log('backup: all passed');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await browser.close(); process.exit(); }
})();
