// xvfb-run -a npx electron --no-sandbox --use-fake-device-for-media-stream --proxy-server=127.0.0.1:9 client.test.js (the dead
// proxy keeps it off the internet and out of real voice rooms; not --use-fake-ui-for-media-stream:
// it skips the client's own screen choice): opens the client on a local copy of site/ while a fake League
// game runs (on a self-signed certificate, like League's), and checks what the client adds: screen sharing without a
// picker, full speed in the background, the screen list, League's data on the page (with the game's big moments, the
// window mode from League's settings file and where you are in League's client, from a fake client API), the page's
// calls to League's client (only those on the list, with League's password, and nothing else), saving clips in Videos,
// the clip gallery (pictures, rename, the Recycle Bin, the clean-up), whole games on video (made a video you can skip
// around in once the game is over), the overlay window (the game's
// objective timers and kills from the page, moved and resized, with chat, who hears you, your voice effects and voice
// swap's countdown, and everyone's rank over the whole screen), the shortcuts, coming to the front when a match is found, Discord status (against a fake Discord
// pipe), the performance meter, app links, the window kept where you left it, test recordings with names hidden, the
// test version of the page (Settings > App) and the move of the page's saved data to its new address (1.16).
// Prints ok.
require('../site/join');
const http = require('http'), https = require('https'), net = require('net'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { execFileSync } = require('child_process');
const SITE = path.join(__dirname, '..', 'site');
const TYPES = { js: 'text/javascript', json: 'application/json', png: 'image/png', html: 'text/html' };
let testCopy = true; // the site has a test/ copy of the page (Settings > App: the test version)
const web = http.createServer((q, r) => {
  let p = new URL(q.url, 'http://x').pathname;
  if (p.startsWith('/test/')) { if (!testCopy) { r.writeHead(404); return r.end(); } p = p.slice(5); }
  const f = path.join(SITE, p.replace(/\/$/, '/index.html'));
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[f.split('.').pop()] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
}).listen(8083, '127.0.0.1');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lpc-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=127.0.0.1', '-days', '1', '-keyout', `${tmp}/key.pem`, '-out', `${tmp}/cert.pem`], { stdio: 'ignore' });
const player = (riotId, team, championName, raw, isDead = false, respawnTimer = 0) => ({ riotId, summonerName: riotId, team, championName, rawChampionName: `game_character_displayname_${raw}`, isDead, respawnTimer });
const GAME = {
  activePlayer: { riotId: 'Rayan#EUW', summonerName: 'Rayan#EUW', currentGold: 1234.7, championStats: { currentHealth: 150, maxHealth: 600, moveSpeed: 345.6 } },
  allPlayers: [player('Rayan#EUW', 'ORDER', 'Wukong', 'MonkeyKing', true, 12.4), player('Friend#EUW', 'CHAOS', 'Annie', 'Annie')],
  events: { Events: [{ EventID: 0, EventName: 'GameStart', EventTime: 0 }] },
  gameData: { gameMode: 'CLASSIC', gameTime: 100 },
};
const tls = { key: fs.readFileSync(`${tmp}/key.pem`), cert: fs.readFileSync(`${tmp}/cert.pem`) };
let gameOn = true; // the fake game is running
const league = https.createServer(tls, (q, r) => {
  r.writeHead(gameOn && q.url === '/liveclientdata/allgamedata' ? 200 : 404, { 'Content-Type': 'application/json' });
  r.end(JSON.stringify(GAME));
}).listen(8084, '127.0.0.1');
// A fake League client API: the port and password in its lockfile, the gameflow phase it says you're in, who you are,
// and your summoner spells; it keeps every other call the page makes through the client
let lcuPhase = 'InProgress';
const lcuGot = [];
const lcu = https.createServer(tls, (q, r) => {
  let body = '';
  q.on('data', (d) => { body += d; });
  q.on('end', () => {
    const auth = q.headers.authorization === 'Basic ' + Buffer.from('riot:s3cret').toString('base64');
    if (q.url !== '/lol-gameflow/v1/gameflow-phase') lcuGot.push([q.method, q.url, body, q.headers['content-type'] || '']);
    const [code, out] = !auth ? [401, { message: 'nope' }] : q.url === '/lol-gameflow/v1/gameflow-phase' ? [200, lcuPhase]
      : q.url === '/lol-summoner/v1/current-summoner' ? [200, { puuid: 'p-1', gameName: 'Rayan', tagLine: 'EUW' }] : q.url.endsWith('/my-selection') ? [204, null] : [404, { message: 'no' }];
    r.writeHead(code, { 'Content-Type': 'application/json' });
    r.end(code === 204 ? '' : JSON.stringify(out));
  });
}).listen(8085, '127.0.0.1');
fs.writeFileSync(path.join(tmp, 'lockfile'), 'LeagueClient:4242:8085:s3cret:https');
// A fake Discord: answers the handshake with READY and keeps what the client sends
const frame = (op, d) => { const j = Buffer.from(JSON.stringify(d)), h = Buffer.alloc(8); h.writeUInt32LE(op, 0); h.writeUInt32LE(j.length, 4); return Buffer.concat([h, j]); };
const discordGot = [];
let discordClosed = false;
const discord = net.createServer((sock) => {
  let buf = Buffer.alloc(0);
  sock.on('data', (d) => {
    for (buf = Buffer.concat([buf, d]); buf.length >= 8 && buf.length >= 8 + buf.readUInt32LE(4);) {
      const op = buf.readUInt32LE(0), len = buf.readUInt32LE(4);
      discordGot.push([op, JSON.parse(buf.subarray(8, 8 + len))]);
      buf = buf.subarray(8 + len);
      if (op === 0) sock.write(frame(1, { cmd: 'DISPATCH', evt: 'READY', data: { v: 1 } }));
    }
  });
  sock.on('close', () => { discordClosed = true; });
}).listen(path.join(tmp, 'discord-ipc-0'));

process.env.LPC_SITE = 'http://127.0.0.1:8083/';
process.env.LPC_OLD_SITE = 'http://localhost:8083/'; // where the page was before 1.16 (another address of this server)
process.env.LPC_LEAGUE = 'https://127.0.0.1:8084';
process.env.LPC_LEAGUE_DIR = tmp; // League's folder, for the window mode in Config/
fs.mkdirSync(path.join(tmp, 'Config'));
const { app, BrowserWindow, globalShortcut, screen, shell, clipboard } = require('electron');
const { ytPick, summary, vk, CTL_SCAN, controlInput, controlStart, ctlBlocked, lcuOk, linkRoom, hider, moveSaved, fetchTo } = require('./main.js');
assert(app.getPath('userData').endsWith(path.sep + 'League Proximity Chat'), 'settings stay in the folder from before the rename to Premade');
app.setPath('videos', path.join(tmp, 'Videos')); // where clips go
app.setPath('documents', path.join(tmp, 'Documents')); // where test recordings go
fs.mkdirSync(path.join(tmp, 'Videos', 'League Proximity Chat'), { recursive: true }); // clips from before the rename
fs.writeFileSync(path.join(tmp, 'Videos', 'League Proximity Chat', 'Old clip.webm'), 'old');
app.setPath('userData', path.join(tmp, 'profile')); // a first launch every time
// app 1.41 at the start: half-made video files a day old go to the Recycle Bin (a new one stays), the videos left
// unfinished are finished (one that isn't a WebM is left as it was, one gone is forgotten), log files past 3 days go
const oldDay = new Date(Date.now() - 2 * 864e5), finishList = path.join(tmp, 'profile', 'Videos to finish.json');
for (const n of ['Game x.webm.part', 'Game x.webm.0.part.webm', 'Fresh.webm.part']) {
  fs.writeFileSync(path.join(tmp, 'Videos', 'League Proximity Chat', n), 'part');
  if (!n.startsWith('Fresh')) fs.utimesSync(path.join(tmp, 'Videos', 'League Proximity Chat', n), oldDay, oldDay);
}
fs.mkdirSync(path.join(tmp, 'profile', 'logs'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'profile', 'logs', '2000-01-01.log'), '2000-01-01T10:00:00.000Z app: window restored\n'); // a run that didn't end in "quit"
fs.writeFileSync(path.join(tmp, 'Unfinished.webm'), Buffer.of(1, 2, 3));
fs.writeFileSync(finishList, JSON.stringify([path.join(tmp, 'Unfinished.webm'), path.join(tmp, 'Gone.webm')]));
const opened = [], binned = [], shown = [];
shell.openPath = async (p) => { opened.push(p); return ''; }; // the clips folder, instead of a file window
shell.showItemInFolder = (p) => shown.push(p);
shell.trashItem = async (p) => { binned.push(path.basename(p)); fs.rmSync(p); }; // the Recycle Bin

// League's data, as the page gets it
const s = summary(GAME);
assert.deepStrictEqual(s.me, { champ: 'MonkeyKing', champName: 'Wukong', team: 'ORDER', dead: true, respawn: 12, hp: 0.25, speed: 346, gold: 1234 });
assert(/^g[0-9a-f]{11}$/.test(s.room) && s.mode === 'CLASSIC' && s.result === '' && s.t === 100 && s.events.length === 0, JSON.stringify(s));
// the big moments for the Legends voices: your kills and deaths, multikills, dragons and Baron with the team that took
// them (by the killer's name), Aces. Rayan is dead, so what happened in the last 5 s happened to a dead Rayan.
const ev = (EventID, EventName, EventTime, more) => ({ EventID, EventName, EventTime, ...more });
const BIG = { ...GAME, events: { Events: [ev(0, 'GameStart', 0),
  ev(1, 'ChampionKill', 50, { KillerName: 'Rayan', VictimName: 'Friend' }), ev(2, 'Multikill', 51, { KillerName: 'Rayan', KillStreak: 2 }),
  ev(3, 'DragonKill', 60, { KillerName: 'Friend', DragonType: 'Water', Stolen: 'True' }), ev(4, 'BaronKill', 98, { KillerName: 'Rayan', Stolen: 'False' }),
  ev(5, 'Ace', 99, { Acer: 'Friend', AcingTeam: 'CHAOS' }), ev(6, 'ChampionKill', 99.5, { KillerName: 'Friend', VictimName: 'Rayan' }),
  ev(7, 'FirstBlood', 50.1, { Recipient: 'Rayan' }), ev(8, 'GameEnd', 99.8, { Result: 'Win' })] } }; // 1.48: solo kills, first blood and the win, for clips
assert.deepStrictEqual(summary(BIG).events, [
  { t: 50, team: 'ORDER', me: true, alive: true, e: 'kill', on: false, solo: true }, { t: 51, team: 'ORDER', me: true, alive: true, e: 'multi', n: 2 },
  { t: 60, team: 'CHAOS', me: false, alive: true, e: 'dragon', type: 'Water', stolen: true }, { t: 98, team: 'ORDER', me: true, alive: false, e: 'baron', type: '', stolen: false },
  { t: 99, team: 'CHAOS', me: false, alive: false, e: 'ace' }, { t: 99.5, team: 'CHAOS', me: false, alive: false, e: 'kill', on: true, solo: false },
  { t: 50.1, team: '', me: true, alive: true, e: 'first' }, { t: 99.8, team: '', me: false, alive: false, e: 'end', win: true }]);
const later = { ...BIG, allPlayers: [player('Rayan#EUW', 'ORDER', 'Wukong', 'MonkeyKing'), GAME.allPlayers[1]], gameData: { gameMode: 'CLASSIC', gameTime: 130 } };
assert.strictEqual(summary(later).events.find((e) => e.e === 'baron').alive, false, 'dead when the team took Baron: still no Baron voice after respawning');
const swapped = { ...GAME, allPlayers: [...GAME.allPlayers].reverse(), activePlayer: { riotId: 'Friend#EUW' } };
assert.strictEqual(summary(swapped).room, s.room, 'everyone in the game gets the same room');
assert.notStrictEqual(summary({ ...GAME, allPlayers: [GAME.allPlayers[0]] }).room, s.room, 'another game, another room');
assert.strictEqual(summary({ ...GAME, events: { Events: [{ EventName: 'GameEnd', Result: 'Win' }] } }).result, 'Win');
// everyone's scoreboard, for the Game page and the gold difference
const G2 = { ...GAME, allPlayers: [{ ...GAME.allPlayers[0], level: 9, position: 'MIDDLE', scores: { kills: 3, deaths: 1, assists: 4, creepScore: 120 }, items: [{ itemID: 3031, count: 1 }, { itemID: 2003, count: 2 }], summonerSpells: { summonerSpellOne: { rawDisplayName: 'GeneratedTip_SummonerFlash_DisplayName' }, summonerSpellTwo: { rawDisplayName: 'GeneratedTip_SummonerTeleport_DisplayName' } } }, GAME.allPlayers[1]] };
assert.deepStrictEqual(summary(G2).players, [
  { name: 'Rayan#EUW', team: 'ORDER', champ: 'MonkeyKing', champName: 'Wukong', pos: 'MIDDLE', lvl: 9, k: 3, d: 1, a: 4, cs: 120, items: [[3031, 1], [2003, 2]], dead: true, respawn: 12, spells: ['SummonerFlash', 'SummonerTeleport'] },
  { name: 'Friend#EUW', team: 'CHAOS', champ: 'Annie', champName: 'Annie', pos: '', lvl: 0, k: 0, d: 0, a: 0, cs: 0, items: [], dead: false, respawn: 0, spells: ['', ''] }]);
// towers and inhibitors with whose they were, Herald and Voidgrubs, for the objective timers
const OBJ = { ...GAME, events: { Events: [ev(1, 'TurretKilled', 300, { TurretKilled: 'Turret_T2_L_03_A', KillerName: 'Rayan' }), ev(2, 'InhibKilled', 900, { InhibKilled: 'Barracks_T1_C1', KillerName: 'Friend' }),
  ev(3, 'InhibRespawned', 1200, { InhibRespawned: 'Barracks_T1_C1' }), ev(4, 'HordeKill', 400, { KillerName: 'Friend' }), ev(5, 'HeraldKill', 800, { KillerName: 'Rayan' })] } };
assert.deepStrictEqual(summary(OBJ).events.map(({ e, t, of, name, team }) => [e, t, of, name, team]), [['tower', 300, 'CHAOS', 'Turret_T2_L_03_A', 'ORDER'], ['inhib', 900, 'ORDER', 'Barracks_T1_C1', 'CHAOS'],
  ['inhib-back', 1200, 'ORDER', 'Barracks_T1_C1', ''], ['grubs', 400, undefined, undefined, 'CHAOS'], ['herald', 800, undefined, undefined, 'ORDER']]);
// the calls the page may make to League's client
assert(lcuOk('GET', '/lol-ranked/v1/ranked-stats/abc-123') && lcuOk('POST', '/lol-champ-select/v1/session/actions/7/complete') && lcuOk('PUT', '/lol-perks/v1/pages/42'));
assert(lcuOk('GET', '/lol-match-history/v1/products/tft/abc-123/matches?begin=20&count=20') && lcuOk('POST', '/lol-champ-select/v1/session/bench/swap/86')
  && lcuOk('POST', '/lol-champ-select/v1/session/my-selection/reroll') && !lcuOk('POST', '/lol-champ-select/v1/session/bench/swap/86/x'), 'TFT games, ARAM’s bench and rerolls');
assert(lcuOk('POST', '/lol-lobby-team-builder/champ-select/v1/session/quit') && !lcuOk('GET', '/lol-lobby-team-builder/champ-select/v1/session/quit')
  && !lcuOk('POST', '/lol-lobby-team-builder/champ-select/v1/session/quit/x'), 'Dodge, and only that');
assert(lcuOk('GET', '/lol-game-queues/v1/queues') && lcuOk('GET', '/lol-chat/v1/friends') && lcuOk('POST', '/lol-lobby/v2/lobby/invitations') && lcuOk('DELETE', '/lol-lobby/v2/lobby')
  && !lcuOk('DELETE', '/lol-lobby/v2/lobby/members/abc') && !lcuOk('POST', '/lol-chat/v1/friends'), 'the lobby: games, friends, invites and leaving');
assert(lcuOk('GET', '/lol-game-settings/v1/game-settings') && lcuOk('PATCH', '/lol-game-settings/v1/game-settings') && lcuOk('POST', '/lol-game-settings/v1/save')
  && !lcuOk('PUT', '/lol-game-settings/v1/game-settings') && !lcuOk('PATCH', '/lol-game-settings/v1/input-settings'), 'League’s window mode, and nothing else in its settings');
assert(lcuOk('POST', '/riotclient/kill-and-restart-ux') && !lcuOk('GET', '/riotclient/kill-and-restart-ux') && !lcuOk('POST', '/riotclient/kill-ux'), 'restarting League’s window, and only that');
assert(lcuOk('GET', '/lol-chat/v1/me') && lcuOk('PUT', '/lol-chat/v1/me') && lcuOk('GET', '/lol-chat/v1/conversations') && lcuOk('GET', '/lol-chat/v1/conversations/a1-b2@eu1.pvp.net/messages')
  && lcuOk('POST', '/lol-chat/v1/conversations/a1-b2@eu1.pvp.net/messages') && lcuOk('GET', '/lol-lobby/v2/received-invitations') && lcuOk('POST', '/lol-lobby/v2/received-invitations/ab-12/accept')
  && !lcuOk('GET', '/lol-chat/v1/conversations/../../lol-store/v1/messages') && !lcuOk('GET', '/lol-chat/v1/conversations/../messages') && !lcuOk('POST', '/lol-chat/v1/conversations/a%2F..%2Fb/messages')
  && !lcuOk('DELETE', '/lol-chat/v1/conversations/a1@eu1.pvp.net') && !lcuOk('DELETE', '/lol-chat/v1/friends/a1@eu1.pvp.net') && !lcuOk('POST', '/lol-lobby/v2/received-invitations/ab-12/x'), 'League chat, and nothing else in it');
assert(lcuOk('GET', '/lol-summoner/v1/current-summoner/summoner-profile') && !lcuOk('PUT', '/lol-summoner/v1/current-summoner/summoner-profile'), 'your League background, read only');
assert(!lcuOk('DELETE', '/lol-perks/v1/pages') && !lcuOk('get', '/lol-gameflow/v1/session') && !lcuOk('POST', '/lol-chat/v1/friends/a1/groups') && !lcuOk('POST', '/lol-store/v1/purchase')
  && !lcuOk('GET', '/lol-ranked/v1/ranked-stats/../../lol-store/v1/purchase') && !lcuOk('GET', '/lol-summoner/v1/current-summoner?x=1') && !lcuOk('GET', null), 'nothing else');
assert.deepStrictEqual(summary(null), { inGame: false });
assert.deepStrictEqual(summary({ allPlayers: GAME.allPlayers }), { inGame: false }, 'spectating is not playing');
// Watch together's Find a video window: which addresses are a video picked (app 1.47)
assert.deepStrictEqual(ytPick('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s'), { v: 'dQw4w9WgXcQ', list: '' });
assert.deepStrictEqual(ytPick('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabcdefghij01'), { v: 'dQw4w9WgXcQ', list: 'PLabcdefghij01' });
assert.deepStrictEqual(ytPick('https://www.youtube.com/shorts/dQw4w9WgXcQ'), { v: 'dQw4w9WgXcQ', list: '' });
assert.deepStrictEqual(ytPick('https://youtu.be/dQw4w9WgXcQ'), { v: 'dQw4w9WgXcQ', list: '' });
assert.deepStrictEqual(ytPick('https://m.youtube.com/watch?v=dQw4w9WgXcQ'), { v: 'dQw4w9WgXcQ', list: '' });
assert.deepStrictEqual(['https://www.youtube.com/', 'https://www.youtube.com/results?search_query=x', 'https://www.youtube.com/watch?v=short', 'https://evil.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/@chan', 'not a url'].map(ytPick), [null, null, null, null, null, null, null], 'nothing else');
// app links: lolprox://join/<room>[.<password>] on the command line, nothing else
assert.strictEqual(linkRoom(['Premade.exe', '--allow-file-access', 'lolprox://join/ABCD.qwerty/']), 'abcd.qwerty');
assert.strictEqual(linkRoom(['x', 'lolprox://join/g0123456789a']), 'g0123456789a');
assert.deepStrictEqual(['lolprox://join/', 'lolprox://join/ab cd', 'lolprox://join/abcd.12', 'lolprox://join/abcd/x', 'lolprox://evil/abcd', 'https://join/abcd'].map((a) => linkRoom([a])), ['', '', '', '', '', '']);
// test recordings: names and account ids become stand-ins, the same all through a game; champions stay
const hide = hider();
assert.deepStrictEqual(hide({ riotId: 'Rayan#EUW', puuid: 'abc-123-def', summonerId: 4242, championName: 'Rayan', stats: { k: 3 }, note: 'Rayan' }),
  { riotId: 'Player 1#Player 2', puuid: 'id-3', summonerId: 1003, championName: 'Rayan', stats: { k: 3 }, note: 'Player 1' });
assert.deepStrictEqual(hide([{ gameName: 'Rayan', tagLine: 'EUW', summonerId: 4242 }]), [{ gameName: 'Player 1', tagLine: 'Player 2', summonerId: 1003 }], 'the same stand-ins later on');
assert.strictEqual(hide.path('/lol-ranked/v1/ranked-stats/abc-123-def'), '/lol-ranked/v1/ranked-stats/id-3');
assert.strictEqual(hide.path('/lol-summoner/v1/alias/lookup?gameName=Rayan&tagLine=EUW'), '/lol-summoner/v1/alias/lookup?gameName=Player%201&tagLine=Player%202');
assert.strictEqual(hide.path('/lol-summoner/v2/summoners/puuid/0123456789abcdef0123456789abcdef'), '/lol-summoner/v2/summoners/puuid/id-5', 'an account id not seen before');
// push-to-talk keys as Windows numbers them, and F2 to F5 (the camera on a teammate)
assert.deepStrictEqual(['KeyV', 'Digit4', 'Numpad0', 'F13', 'Mouse4', 'CapsLock', 'AltLeft', 'Nope', 'F2', 'F5'].map(vk), [0x56, 0x34, 0x60, 0x7c, 5, 0x14, 0xa4, 0, 0x71, 0x74]);
// remote control's keys by their place on the keyboard: scan codes, 0xe0.. for extended keys; no mouse buttons or made-up names
assert.deepStrictEqual(['Escape', 'KeyQ', 'KeyA', 'Enter', 'IntlBackslash', 'F12', 'NumpadEnter', 'ArrowLeft', 'MetaLeft', 'Mouse4', 'constructor', '-', 'Nope'].map((c) => CTL_SCAN.get(c) || 0),
  [1, 0x10, 0x1e, 0x1c, 0x56, 0x58, 0xe01c, 0xe04b, 0xe05b, 0, 0, 0, 0]);

// a WebM's top-level elements in its Segment (ids in hex), and whether the Segment's size covers the file
function tops(f) {
  const b = fs.readFileSync(f), idLen = (o) => { let n = 1; while (n < 4 && !(b[o] & (0x80 >> (n - 1)))) n++; return n; };
  const vint = (o) => { let n = 1; while (n < 8 && !(b[o] & (0x80 >> (n - 1)))) n++; let v = b[o] & (0xff >> n); for (let k = 1; k < n; k++) v = v * 256 + b[o + k]; return [v, n]; };
  const hn = idLen(0), [hs, hsn] = vint(hn), seg = hn + hsn + hs, [segLen, ssn] = vint(seg + 4), ids = [];
  for (let at = seg + 4 + ssn; at < b.length;) { const n = idLen(at), [len, ln] = vint(at + n); ids.push(b.readUIntBE(at, n).toString(16)); at += n + ln + len; }
  return { ids, whole: seg + 4 + ssn + segLen === b.length };
}
const until = async (fn, what, ms = 10000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (await fn()) return;
  throw new Error('timed out waiting for ' + what);
};
app.once('browser-window-created', (e, win) => win.webContents.once('did-finish-load', async () => {
  const js = (code) => win.webContents.executeJavaScript(code, true).catch((e) => { throw new Error(`${code.slice(0, 70)}: ${(e && e.message) || e}`); });
  try {
    const share = await js('navigator.mediaDevices.getDisplayMedia({ video: true }).then((s) => s.getVideoTracks()[0].getSettings().displaySurface || "screen")');
    const mic = await js('navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => s.getAudioTracks().length)');
    assert.strictEqual(share, 'monitor', 'whole screen shared without a picker');
    // a clip's recording asks for sound too (Windows gives what you hear); elsewhere it gets the screen alone
    const clipShare = await js('navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true }).then((s) => [s.getVideoTracks().length, s.getAudioTracks().length])');
    assert.deepStrictEqual(clipShare, [1, process.platform === 'win32' ? 1 : 0], `the screen for clips, with sound on Windows: ${clipShare}`);
    assert.strictEqual(mic, 1, 'microphone allowed');
    assert.strictEqual(win.webContents.getBackgroundThrottling(), false, 'not slowed down behind League');
    const screens = await js('lpcClient.screens()');
    assert(screens.length >= 1 && screens[0].thumb.startsWith('data:image/png') && screens.some((s) => s.main), 'screens to pick from, with pictures');
    assert(/^\d+\.\d+\.\d+/.test(await js('lpcClient.version')), 'the app version for the page');
    // League's window mode for the ready check: game.cfg, else PersistedSettings.json
    assert.strictEqual(await js('lpcClient.windowMode()'), '', 'no League settings: unknown');
    fs.writeFileSync(path.join(tmp, 'Config', 'PersistedSettings.json'), JSON.stringify({ files: [{ name: 'Game.cfg', sections: [{ name: 'General', settings: [{ name: 'WindowMode', value: '1' }] }] }] }, null, 4));
    assert.strictEqual(await js('lpcClient.windowMode()'), 'windowed');
    fs.writeFileSync(path.join(tmp, 'Config', 'game.cfg'), '[General]\r\nCfgVersion=1\r\nWindowMode=2\r\n');
    assert.strictEqual(await js('lpcClient.windowMode()'), 'borderless');
    assert.strictEqual(typeof await js('lpcClient.withLeague()'), 'boolean', 'Start with League: Windows says whether it is on');

    // the page's calls to League's client: those on the list go through with League's password; nothing else does
    assert.deepStrictEqual(await js(`lpcClient.lcu('GET', '/lol-summoner/v1/current-summoner')`), { status: 200, data: { puuid: 'p-1', gameName: 'Rayan', tagLine: 'EUW' } });
    assert.deepStrictEqual(await js(`lpcClient.lcu('PATCH', '/lol-champ-select/v1/session/my-selection', { spell1Id: 4, spell2Id: 14 })`), { status: 204, data: null });
    for (const [m, p, b] of [['DELETE', '/lol-perks/v1/pages'], ['DELETE', '/lol-chat/v1/friends/a1@eu1.pvp.net'], ['get', '/lol-summoner/v1/current-summoner'], ['POST', '/lol-perks/v1/pages', 'x'.repeat(400000)],
      ['GET', '/lol-summoner/v1/alias/lookup?gameName=a\r\nX-Evil: 1&tagLine=b']]) {
      assert.deepStrictEqual(await js(`lpcClient.lcu(${JSON.stringify(m)}, ${JSON.stringify(p)}, ${JSON.stringify(b)})`), { status: 0, data: null }, `${m} ${p} refused`);
    }
    const onList = () => assert(lcuGot.length && lcuGot.every(([m, p]) => lcuOk(m, p)), `only listed calls reached League: ${JSON.stringify(lcuGot)}`);
    onList();
    assert(lcuGot.some((c) => c.join() === 'PATCH,/lol-champ-select/v1/session/my-selection,{"spell1Id":4,"spell2Id":14},application/json'), 'the body as JSON');
    // clips go to Videos\Premade (the old Videos\League Proximity Chat moved there), a new name each time; anything but bytes is refused
    const c1 = await js('lpcClient.clip(new Uint8Array([26, 69, 223, 163]).buffer)'), c2 = await js('lpcClient.clip(new Uint8Array([1, 2, 3, 4, 5]).subarray(1, 3))');
    assert(/^Clip \d{4}-\d\d-\d\d \d\d-\d\d-\d\d( \(\d\))?\.webm$/.test(c1) && c1 !== c2, `clip names: ${c1}, ${c2}`);
    const dir = path.join(tmp, 'Videos', 'Premade');
    assert(fs.readFileSync(path.join(dir, 'Old clip.webm'), 'utf8') === 'old' && !fs.existsSync(path.join(tmp, 'Videos', 'League Proximity Chat')), 'the old clips folder moved to the new name');
    fs.unlinkSync(path.join(dir, 'Old clip.webm'));
    assert.deepStrictEqual([...fs.readFileSync(path.join(dir, c1))], [26, 69, 223, 163]);
    assert.deepStrictEqual([...fs.readFileSync(path.join(dir, c2))], [2, 3]);
    assert.strictEqual(await js('lpcClient.clip("not a video")'), '');
    await js('lpcClient.clipsFolder()');
    await until(() => opened.length === 1, 'the clips folder opened');
    assert.strictEqual(opened[0], dir);
    console.log(`League's client: only listed calls go through; clips saved as "${c1}" and "${c2}"`);
    // the clip gallery: a picture with each clip, a cut named after its clip, rename (never over another clip, never
    // out of the folder, the picture with it), the Recycle Bin, and the clean-up that keeps the starred ones
    const g1 = await js('lpcClient.clip(new Uint8Array(1000).buffer, new Uint8Array([255, 216, 255, 217]).buffer)');
    const cut = await js(`lpcClient.clip(new Uint8Array(10).buffer, null, ${JSON.stringify(g1)})`);
    assert.strictEqual(cut, g1.replace('.webm', ' cut.webm'));
    assert.strictEqual(await js(`lpcClient.clip(new Uint8Array(10).buffer, null, ${JSON.stringify(g1)})`), g1.replace('.webm', ' cut (2).webm'), 'a second cut');
    let list = await js('lpcClient.clips()');
    assert.deepStrictEqual(list.map((c) => c.name).sort(), [c1, c2, g1, cut, g1.replace('.webm', ' cut (2).webm')].sort());
    assert(list.find((c) => c.name === g1).pic === 'data:image/jpeg;base64,/9j/2Q==' && list.find((c) => c.name === cut).pic === '' && list.every((c) => c.size > 0 && c.at > 0), `pictures: ${JSON.stringify(list)}`);
    assert.strictEqual(await js(`lpcClient.clipRename(${JSON.stringify(g1)}, ' Baron steal ')`), 'Baron steal.webm');
    assert.strictEqual(await js(`lpcClient.clipRename(${JSON.stringify(c1)}, 'Baron steal')`), '', 'never over another clip');
    for (const bad of ['a/b', '..\\\\x', '.hidden', 'con?']) assert.strictEqual(await js(`lpcClient.clipRename(${JSON.stringify(c1)}, ${JSON.stringify(bad)})`), '', `no ${bad}`);
    assert.strictEqual((await js('lpcClient.clips()')).find((c) => c.name === 'Baron steal.webm').pic, 'data:image/jpeg;base64,/9j/2Q==', 'the picture follows the rename');
    assert.strictEqual(await js(`lpcClient.clipRead('Baron steal.webm').then((b) => b.byteLength)`), 1000);
    assert.strictEqual(await js(`lpcClient.clipRead('../profile/window.json')`), null);
    assert.strictEqual(await js(`lpcClient.clipTrash(${JSON.stringify(c2)})`), true);
    const gone = await js(`lpcClient.clipsClean(1005, [${JSON.stringify(c1)}, ${JSON.stringify(cut)}])`);
    assert(gone.includes('Baron steal.webm') && gone.every((n) => n === 'Baron steal.webm' || n === g1.replace('.webm', ' cut (2).webm')), `cleaned the oldest unstarred: ${gone}`);
    list = await js('lpcClient.clips()');
    assert(list.reduce((n, c) => n + c.size, 0) <= 1005 && list.some((c) => c.name === c1) && list.some((c) => c.name === cut), `under the limit, starred ones kept: ${JSON.stringify(list.map((c) => c.name))}`);
    assert(binned.includes(c2) && binned.includes('Baron steal.webm') && !fs.existsSync(path.join(tmp, 'profile', 'Clip pictures', 'Baron steal.webm.jpg')), `to the Recycle Bin, pictures gone: ${binned}`);
    assert.strictEqual(await js('typeof lpcClient.clipDrag'), 'function');
    console.log(`clip gallery: pictures, cuts, rename, the Recycle Bin and the clean-up (binned ${binned.join(', ')})`);
    // app 1.48: a real recording (H.264 and Opus, as the page's recorder writes) is saved as an .mp4 under the name the
    // page asked for; a cut and a reel of .mp4 clips; rename keeps .mp4; the clean-up takes the "first" ones first
    {
      const { execFileSync } = require('child_process'), ff = execFileSync('which', ['ffmpeg']).toString().trim(), src = path.join(tmp, 'src.mkv');
      execFileSync(ff, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=30:duration=3', '-f', 'lavfi', '-i', 'sine=duration=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'libopus', '-f', 'matroska', src]);
      const secs = (n) => +execFileSync(ff.replace(/ffmpeg$/, 'ffprobe'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(dir, n)]).toString();
      const send = (stem) => js(`lpcClient.clip(Uint8Array.from(atob(${JSON.stringify(fs.readFileSync(src).toString('base64'))}), (c) => c.charCodeAt(0)).buffer, new Uint8Array([255, 216, 255, 217]).buffer, undefined, ${JSON.stringify(stem)})`);
      const plain = await send('Yasuo clip 21-03');
      assert.strictEqual(plain, 'Yasuo clip 21-03.webm', 'without ffmpeg on this PC yet, the clip stays .webm');
      process.env.PREMADE_FFMPEG = ff;
      const m1 = await send('Yasuo triple kill 21-04'), m2 = await send('Yasuo triple kill 21-04'), m3 = await send('..\\evil');
      const made = fs.readFileSync(path.join(dir, m1));
      assert(m1 === 'Yasuo triple kill 21-04.mp4' && m2 === 'Yasuo triple kill 21-04 (2).mp4' && /^Clip \d{4}-.*\.mp4$/.test(m3), `clips named by the page, a bad name refused: ${[m1, m2, m3]}`);
      assert(made.subarray(4, 8).toString() === 'ftyp' && made.includes('avc1') && made.includes('mp4a') && !fs.existsSync(path.join(dir, m1.replace('.mp4', '.webm'))) && Math.abs(secs(m1) - 3) < 0.3, 'an .mp4 with H.264 and AAC, the .webm gone');
      assert.strictEqual((await js('lpcClient.clips()')).find((c) => c.name === m1).pic, 'data:image/jpeg;base64,/9j/2Q==', 'its picture follows it');
      const cut2 = await js(`lpcClient.clipCut(${JSON.stringify(m1)}, 0.5, 2)`), reel = await js(`lpcClient.clipReel(${JSON.stringify([m1, m2, plain])}, 'Yasuo reel 21-04')`);
      assert(cut2 === 'Yasuo triple kill 21-04 cut.mp4' && Math.abs(secs(cut2) - 1.5) < 0.3, `a cut of an .mp4: ${cut2}, ${secs(cut2)} s`);
      assert(reel === 'Yasuo reel 21-04.mp4' && Math.abs(secs(reel) - 9) < 0.6, `a reel of three clips, one still .webm: ${reel}, ${secs(reel)} s`);
      assert.strictEqual(await js(`lpcClient.clipReel(${JSON.stringify([m1, '../x.mp4'])}, 'x')`), '', 'a reel of anything but clips is refused');
      // app 1.54: the editor's Save clip through ffmpeg: 2 s at 2x, cropped square, a caption, louder; its % as it goes; muted has no sound
      const probe = (n) => execFileSync(ff.replace(/ffmpeg$/, 'ffprobe'), ['-v', 'error', '-show_entries', 'stream=codec_type,width,height', '-of', 'csv=p=0', path.join(dir, n)]).toString().trim().split('\n').sort().join(' ');
      const edit = (o, kind = 'clip', n = m1) => js(`(async () => { const p = []; const n = await lpcClient.clipEdit(${JSON.stringify(kind)}, ${JSON.stringify(n)}, 0.5, 2.5, ${JSON.stringify(o)}, new Uint8Array([255, 216, 255, 217]).buffer, (x) => p.push(x)); return [n, p]; })()`);
      const [ed1, pcts] = await edit({ speed: 2, crop: [180, 180, 70, 0], size: [180, 180], text: 'Outplayed: it\'s "50%"', px: 14, tx: 90, ty: 158, vol: 1.5, mute: false });
      assert(ed1 === 'Yasuo triple kill 21-04 cut (2).mp4' && Math.abs(secs(ed1) - 1) < 0.3 && probe(ed1) === 'audio video,180,180', `an edit: ${ed1}, ${secs(ed1)} s, ${probe(ed1)}`);
      assert(pcts.length && pcts.every((x, i) => x >= 0 && x <= 99 && (!i || x > pcts[i - 1])), `its % as it saved: ${pcts}`);
      assert(fs.existsSync(path.join(tmp, 'profile', 'Clip pictures', ed1 + '.jpg')), 'with the page’s picture');
      const [ed2] = await edit({ speed: 0.25, crop: null, text: '', vol: 1, mute: true });
      assert(Math.abs(secs(ed2) - 8) < 0.5 && probe(ed2) === 'video,320,180', `0.25x and muted: ${secs(ed2)} s, ${probe(ed2)}`);
      for (const [o, kind, n] of [[{ speed: 1, crop: [180, NaN, 0, 0], size: [180, 180] }], [{ speed: 1, text: 'x', px: 'big' }], [{ speed: 1 }, 'game', '../x.webm']]) assert.strictEqual((await edit(o, kind, n))[0], '', `refused: ${JSON.stringify([o, kind, n])}`);
      for (const n of [ed1, ed2]) await js(`lpcClient.clipTrash(${JSON.stringify(n)})`);
      assert.strictEqual(await js(`lpcClient.clipRename(${JSON.stringify(m2)}, 'Best one')`), 'Best one.mp4');
      const media = await js(`fetch(lpcClient.media('clip', ${JSON.stringify(m1)})).then((r) => r.headers.get('content-type'))`);
      assert.strictEqual(media, 'video/mp4');
      assert.strictEqual(await js(`lpcClient.clipCopy(${JSON.stringify(m1)})`), process.platform === 'win32', 'Copy is Windows’ own');
      const total = (await js('lpcClient.clips()')).reduce((n, c) => n + c.size, 0);
      assert.deepStrictEqual(await js(`lpcClient.clipsClean(${total - 1}, [], ${JSON.stringify([reel])})`), [reel], 'the clean-up takes the ones named first, though newest');
      for (const n of [plain, m1, 'Best one.mp4', m3, cut2]) await js(`lpcClient.clipTrash(${JSON.stringify(n)})`);
      delete process.env.PREMADE_FFMPEG;
      console.log(`clips as .mp4: ${m1} (H.264 + AAC), a cut, a reel of three and the clean-up's order`);
    }
    // the clip ring on disk (app 1.53): each second written in a circle (the smallest is 64 MB, a part at most a
    // quarter of it), read back joined in the order asked, and its file gone at the end
    {
      const r = await js(`(async () => {
        const id = await lpcClient.ring('start', 1), add = (n, v) => lpcClient.ring('add', id, new Uint8Array(n).fill(v).buffer);
        const at = [await add(3, 1), await add(2, 2)], joined = [...(await lpcClient.ring('read', id, [[at[1], 2], [at[0], 3]]))];
        for (let i = 0; i < 4; i++) at.push(await add(15e6, 3 + i)); // 60 MB
        at.push(await add(4e6, 9)); // past the 64 MB end: back to the start
        const back = [...(await lpcClient.ring('read', id, [[at[6], 4], [at[5], 1]]))], tooBig = await add(16e6 + 1, 0);
        return { id, at, joined, back, tooBig };
      })()`);
      assert.deepStrictEqual(r.at, [0, 3, 5, 15e6 + 5, 30e6 + 5, 45e6 + 5, 0], `where the seconds went: ${r.at}`);
      assert.deepStrictEqual(r.joined, [2, 2, 1, 1, 1], 'read back in the order asked');
      assert.deepStrictEqual(r.back, [9, 9, 9, 9, 6], 'round to the start, over the oldest');
      assert.strictEqual(r.tooBig, null, 'a part over a quarter of the ring is refused');
      const file = path.join(app.getPath('temp'), 'Premade ring', `${r.id}.webm`);
      assert(fs.existsSync(file) && fs.statSync(file).size === 60e6 + 5, 'the ring is a file of what was written');
      assert.strictEqual(await js(`lpcClient.ring('end', ${r.id})`), true);
      assert(!fs.existsSync(file), 'its file goes at the end');
      assert.strictEqual(await js(`lpcClient.ring('add', ${r.id}, new Uint8Array(1).buffer)`), null, 'an ended ring takes nothing');
      console.log('clip ring: in a circle on disk, read back in order, gone at the end');
    }
    // the performance meter
    const perf = await js('lpcClient.metrics()');
    assert(perf.cpu >= 0 && perf.cpu <= 100 && perf.mb > 30 && perf.mb < 5000, `the app's CPU and memory: ${JSON.stringify(perf)}`);
    // the connection log (Settings, App) gets the app's own lines too, the first one saying what this PC is (1.41: from
    // the log file, with the date)
    await js('document.getElementById("connLogBtn").click()');
    await until(async () => /\n\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z app: .+ threads of .+, full speed for \d+ processes/.test(await clipboard.readText()), 'the connection log copied, with the app’s line');
    // test recordings: on from here until League closes
    await js('lpcClient.record(true)');
    await js('document.getElementById("optGameVideo").click()'); // and the whole game on video
    assert.strictEqual(await js('typeof lpcClient.combo'), 'function', 'the combo trainer’s keys (Windows only)');

    // the fake game reaches the page
    await until(() => js('document.getElementById("statusRows").textContent.includes("(you)In game · 1 min")'), 'in game on the League status window');
    assert(win.getContentSize()[1] >= 480, 'the window keeps its size in a game (What’s new 212)');
    console.log('League data on the page');
    // the window is kept where you left it
    win.setBounds({ x: 40, y: 30, width: 1000, height: 700 });
    const winJson = path.join(tmp, 'profile', 'window.json');
    await until(() => { try { return JSON.parse(fs.readFileSync(winJson, 'utf8')).width === 1000; } catch { return false; } }, 'window.json'); // not mid-write
    const wb = JSON.parse(fs.readFileSync(winJson, 'utf8'));
    assert(wb.height === 700 && wb.max === false && Number.isFinite(wb.x), `the window remembered: ${JSON.stringify(wb)}`);

    // the page's own overlay in a game: the objective timers (Voidgrubs and Herald too, What's new 182) and kills, with the gold and win chance once Riot's item prices load
    const ovWin = () => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().split('?')[0].endsWith('overlay.html'));
    let ov;
    await until(async () => (ov = ovWin()) && ov.isVisible() && /Dragon \d:\d\d · Voidgrubs \d+:\d\d · Herald \d+:\d\d · Baron \d+:\d\d · Kills 0–0( · Gold even · Win chance 50%)?\nCS 0 · 0\.0 a minute/.test(await ov.webContents.executeJavaScript('document.body.innerText')), 'the game line and CS counter on the overlay');
    console.log(`the page's overlay: ${JSON.stringify(await ov.webContents.executeJavaScript('document.body.innerText'))}`);
    await js('for (const id of ["optOverlayGame", "optOverlayCs", "optOverlayWin"]) document.getElementById(id).click()'); // off in Settings: the page hides it, and the rest is set by hand
    await until(() => !ov.isVisible(), 'the overlay hidden with the game line off');
    // the overlay: on the right of the screen, see-through, showing who's talking and that you're muted
    await js(`lpcClient.overlay({ visible: true, pos: 'mr', muted: true, talkers: [{ name: 'Friend', pic: '', team: 'enemy' }], toasts: ['Friend joined the room'],
      chat: [{ name: 'Friend', text: 'gank top' }], hear: ['Friend'], fx: ['Baron', 'Killing spree'], swapIn: 7 })`);
    await until(() => ov.isVisible(), 'the overlay window');
    const b = ov.getBounds(), d = screen.getPrimaryDisplay().bounds;
    assert(b.x + b.width > d.x + d.width - 30 && ov.isAlwaysOnTop() && !ov.isFocusable(), `overlay on the right, on top, never focused: ${JSON.stringify(b)}`);
    await until(() => ov.webContents.executeJavaScript('document.body.innerText.includes("You’re muted") && !!document.querySelector(".pill.enemy") && document.body.innerText.includes("Friend joined")'), 'overlay pills');
    const text = await ov.webContents.executeJavaScript('document.body.innerText');
    for (const t of ['Friendgank top', 'Heard by Friend', 'Your voice: Baron, Killing spree', 'Voices swap in 7…']) assert(text.includes(t), `overlay shows ${JSON.stringify(t)}: ${JSON.stringify(text)}`);
    // Move it: 1.5 times bigger and taking the mouse; where it's dragged goes back to the page as fractions of the screen
    await js(`lpcClient.overlay({ visible: true, pos: 'mr', scale: 1.5, edit: true, muted: true, talkers: [], toasts: [] })`);
    await until(() => ov.getBounds().width === 450 && ov.getBounds().height === 540 && ov.isFocusable(), 'the overlay bigger, in move mode');
    await until(() => ov.webContents.executeJavaScript('document.body.classList.contains("edit") && document.body.innerText.includes("Drag this")'), 'the move frame');
    await js('window.moved = []; lpcClient.on("overlay-moved", (m) => moved.push(m))');
    await new Promise((r) => setTimeout(r, 400));
    ov.setPosition(d.x + 100, d.y + 200);
    await until(() => js('moved.length > 0'), 'the new place sent to the page');
    const m = (await js('moved'))[0];
    assert(Math.abs(m.x - 100 / d.width) < 0.002 && Math.abs(m.y - 200 / d.height) < 0.002, `dragged to ${JSON.stringify(m)}`);
    await ov.webContents.executeJavaScript('document.querySelector("button").click()');
    await until(() => js('moved.some((m) => m.done)'), 'Done on the overlay itself');
    await js(`lpcClient.overlay({ visible: true, pos: 'custom', box: { x: 0.25, y: 0.5 }, scale: 1, muted: true })`);
    await until(() => { const o = ov.getBounds(); return o.x === d.x + Math.round(0.25 * d.width) && o.y === d.y + Math.round(0.5 * d.height) && o.width === 300 && !ov.isFocusable(); }, 'the overlay where it was dragged');
    // moved by Windows, not dragged in Move it (a resolution change): the page keeps its place
    await js('moved = []');
    ov.setPosition(d.x + 40, d.y + 60);
    await new Promise((r) => setTimeout(r, 600));
    assert.deepStrictEqual(await js('moved'), [], 'a move outside Move it isn’t a new place');
    screen.emit('display-metrics-changed', {}, screen.getPrimaryDisplay(), ['bounds']); // and once the screens settle, it goes back
    await until(() => { const o = ov.getBounds(); return o.x === d.x + Math.round(0.25 * d.width) && o.y === d.y + Math.round(0.5 * d.height); }, 'the overlay back in its place after a screen change');
    console.log(`overlay moved and resized: ${JSON.stringify(ov.getBounds())}`);
    // What's new 225: Move it's own corner, dragged on the overlay, sizes it through the page (Settings' Size, kept) while
    // the window grows under the mouse: 150 x 180 px out is half as big again (at the page's place for it, which here
    // isn't where the calls above left the window)
    await js(`document.getElementById('moveBtn').click()`);
    await until(async () => ov.isFocusable() && !(await ov.webContents.executeJavaScript('document.getElementById("grip").hidden')), 'the corner in Move it');
    await new Promise((r) => setTimeout(r, 500));
    const g0 = ov.getBounds(), corner = (type, dx, dy, more) => ov.webContents.sendInputEvent({ type, x: g0.width - 6 + dx, y: g0.height - 6 + dy, globalX: g0.x + g0.width - 6 + dx, globalY: g0.y + g0.height - 6 + dy, button: 'left', clickCount: 1, ...more });
    corner('mouseDown', 0, 0);
    for (let i = 1; i <= 5; i++) { corner('mouseMove', 30 * i, 36 * i, { modifiers: ['leftButtonDown'] }); await new Promise((r) => setTimeout(r, 60)); }
    corner('mouseUp', 150, 180);
    const big = Math.min(1.5, d.width / 300, d.height / 360);
    await until(() => { const o = ov.getBounds(); return o.width === Math.round(300 * big) && o.height === Math.round(360 * big); }, 'the overlay sized from its corner');
    assert.strictEqual(await js(`document.getElementById('scaleOut').textContent`), '150%', 'Settings’ Size follows');
    await ov.webContents.executeJavaScript('document.querySelector("button").click()');
    await until(() => js(`document.getElementById('moveBtn').textContent === 'Move it on my screen'`), 'Done after sizing');
    await js(`document.getElementById('ovReset').click()`);
    console.log(`overlay sized from its corner: ${g0.width} x ${g0.height} to ${JSON.stringify(ov.getBounds())}`);
    // everyone's rank (board, app 1.10): over the whole screen, still click-through, then back where it was; behind it
    // your picture (What's new 226), put away by the page and read by the overlay's own window
    await js(`(async () => { const c = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }); c.getContext('2d').fillRect(0, 0, 64, 36);
      await (await caches.open('premade')).put('board-bg', new Response(await new Promise((r) => c.toBlob(r, 'image/jpeg')))); })()`);
    await js(`lpcClient.overlay({ visible: true, pos: 'custom', box: { x: 0.25, y: 0.5 }, scale: 1, toasts: ['Overlay back on.'], board: { load: true, bg: 'own:1',
      us: [{ name: 'Rayan', ch: 'Ahri', me: true, ally: true, rank: 'Gold II · 45 LP', tc: '#d9ad55', emb: 'https://ddragon.leagueoflegends.com/cdn/1.1/img/tft-regalia/TFT_Regalia_Gold.png', tags: [['good', '3 wins in a row']] }],
      them: [{ name: 'Shadow', ch: 'Zed', lane: true, rank: 'Silver I · 10 LP', tc: 'red;x', tags: [['bad', 'First time on this champion'], ['', 'Seen before']] }],
      tips: { title: 'Ahri against Zed', lines: ['High elo: Ahri won 4 of 10 games against Zed.'] } } })`);
    await until(() => { const o = ov.getBounds(); return o.x === d.x && o.y === d.y && o.width === d.width && o.height === d.height && !ov.isFocusable(); }, 'the overlay over the whole screen');
    const boardText = await ov.webContents.executeJavaScript('document.body.innerText');
    for (const t of ['Overlay back on.', 'Your team', 'Rayan', 'Ahri', 'Gold II · 45 LP', '3 wins in a row', 'Their team', 'Shadow', 'Your lane', 'First time on this champion', 'Ahri against Zed:', 'High elo: Ahri won 4 of 10'])
      assert(boardText.toLowerCase().includes(t.toLowerCase()), `the board shows ${JSON.stringify(t)}: ${JSON.stringify(boardText)}`);
    assert.deepStrictEqual(await ov.webContents.executeJavaScript('[...document.querySelectorAll(".rkl > b")].map((e) => e.style.color)'), ['', 'rgb(217, 173, 85)'], 'nothing that isn’t a color (their team first on the blue side), and the tier’s color');
    assert.deepStrictEqual(await ov.webContents.executeJavaScript('[...document.querySelectorAll(".kit img.emb")].map((e) => e.src)'), ['https://ddragon.leagueoflegends.com/cdn/1.1/img/tft-regalia/TFT_Regalia_Gold.png'], 'the rank’s emblem');
    await until(() => ov.webContents.executeJavaScript('(document.querySelector(".rb.hasbg > img.rbg") || {}).naturalWidth === 64'), 'your picture behind the cards');
    await js(`lpcClient.overlay({ visible: true, pos: 'custom', box: { x: 0.25, y: 0.5 }, scale: 1, muted: true })`);
    await until(() => { const o = ov.getBounds(); return o.x === d.x + Math.round(0.25 * d.width) && o.width === 300 && o.height === 360; }, 'the overlay back in its box');
    console.log(`everyone's rank over the whole screen: ${JSON.stringify(boardText.slice(0, 120))}`);
    // app 1.58: with parts to click on it (prog) the app tells the page where the mouse is, with no Windows mouse hook
    // (Windows can drop it for good, and the enemy spell strip then took no clicks for the rest of the game): over a
    // spell the window takes the mouse, off it gives it back, as often as you like; nothing is sent while the page has
    // the mouse or the overlay is hidden. The window's own setIgnoreMouseEvents is only noted: under X, a window taking
    // the mouse gets the real pointer's moves, which isn't where this made-up mouse is
    {
      const ignores = [], moves = [], realPoint = screen.getCursorScreenPoint, realIgnore = ov.setIgnoreMouseEvents, realSend = ov.webContents.sendInputEvent;
      const wait = (ms) => new Promise((res) => setTimeout(res, ms)), last = () => ignores[ignores.length - 1] || [];
      let mouse = { x: d.x + 1, y: d.y + 1 };
      screen.getCursorScreenPoint = () => mouse;
      ov.setIgnoreMouseEvents = (...a) => { ignores.push(a); };
      ov.webContents.sendInputEvent = (e) => { moves.push(e); return realSend.call(ov.webContents, e); };
      try {
        await js(`lpcClient.overlay({ visible: true, pos: 'tl', scale: 1, board: true, prog: true,
          strip: [{ name: 'Zed', pic: 'https://127.0.0.1:9/zed.png', spells: [{ k: 'f:Zed', icon: 'https://127.0.0.1:9/flash.png', name: 'Flash' }] }] })`);
        await until(async () => ov.getBounds().width === d.width && await ov.webContents.executeJavaScript('!!document.querySelector(".strip button")'), 'the enemy spell strip over the whole screen');
        const r = await ov.webContents.executeJavaScript('(({ x, y, width, height }) => ({ x, y, width, height }))(document.querySelector(".strip button").getBoundingClientRect())');
        const cx = Math.round(r.x + r.width / 2), cy = Math.round(r.y + r.height / 2);
        for (let i = 1; i <= 3; i++) {
          mouse = { x: d.x + cx, y: d.y + cy };
          await until(() => last()[0] === false, `the overlay takes the mouse over the spell (${i})`);
          assert(moves.some((m) => m.type === 'mouseMove' && m.x === cx && m.y === cy), `the move sent where the mouse is: ${JSON.stringify(moves.slice(-3))}`);
          const n = moves.length;
          mouse = { x: d.x + 5, y: d.y + 5 };
          await wait(150);
          assert.strictEqual(moves.length, n, 'no moves sent while the page has the mouse');
          realSend.call(ov.webContents, { type: 'mouseMove', x: 5, y: 5 }); // Windows' own move, off the spell, as the window has the mouse
          await until(() => last()[0] === true, `the overlay gives the mouse back off the spell (${i})`);
        }
        assert.strictEqual(ignores.filter((a) => a[0] === false).length, 3, `the mouse taken once each time: ${JSON.stringify(ignores)}`);
        assert(ignores.every((a) => a.length === 1), `no Windows mouse hook (forward): ${JSON.stringify(ignores)}`);
        await js('lpcClient.overlay({ visible: false })');
        await until(() => !ov.isVisible(), 'the strip hidden');
        const sent = moves.length;
        mouse = { x: d.x + cx, y: d.y + cy };
        await wait(300);
        assert.strictEqual(moves.length, sent, 'no moves sent while the overlay is hidden');
      } finally {
        screen.getCursorScreenPoint = realPoint;
        ov.setIgnoreMouseEvents = realIgnore;
        ov.webContents.sendInputEvent = realSend;
      }
      console.log(`the enemy spell strip takes the mouse over a spell and gives it back, 3 times (${moves.length} moves sent)`);
    }
    await js('lpcClient.overlay({ visible: false })');
    await until(() => !ov.isVisible(), 'the overlay hidden');

    // shortcuts: mute and show/hide register system-wide; push to talk needs Windows
    const keys = await js(`lpcClient.keys({ mute: 'Ctrl+Shift+M', show: 'Ctrl+Shift+L', clip: 'Ctrl+Shift+K', rec: 'Ctrl+Shift+R', overlay: 'Alt+V', board: 'Alt+X', ptt: 'KeyV' })`);
    assert.deepStrictEqual(keys, { mute: true, clip: true, rec: true, overlay: true, board: true, show: true, ptt: process.platform === 'win32' }, JSON.stringify(keys));
    assert(['M', 'L', 'K', 'R'].every((k) => globalShortcut.isRegistered('Ctrl+Shift+' + k)));
    assert.strictEqual(globalShortcut.isRegistered('Alt+V'), process.platform !== 'win32', 'the overlay key: read like push to talk on Windows, a hotkey elsewhere');
    assert.strictEqual(globalShortcut.isRegistered('Alt+X'), process.platform !== 'win32', 'and so is the key for everyone’s rank (app 1.49)');
    // a match found (Pregame settings): the window in front of League's client, on top for a moment only
    await js('lpcClient.front()');
    await until(() => win.isVisible() && win.isAlwaysOnTop(), 'the window in front');
    await until(() => !win.isAlwaysOnTop(), 'and not kept on top');
    // remote control: only the Windows app can be controlled. What a friend's input does there (user32 made up here): the
    // mouse on the shared screen only, a button or key let go only if they pressed it (not one you hold), keys by scan
    // code, and nothing from made-up buttons or key names
    if (process.platform !== 'win32') assert.deepStrictEqual(await js(`lpcClient.control('Ben')`), { ok: false, why: 'Only the Windows app can be controlled.' });
    const got = [], user32 = { at: (x, y) => got.push(['at', x, y]), mouse: (f, x, y, d) => got.push(['mouse', f, d]), key: (v, s, f) => got.push(['key', s, f]), vk: (s) => s & 0xff };
    const held = { u: user32, bounds: { x: 0, y: 0, width: 1921, height: 1081 }, keys: new Set(), buttons: new Set() };
    for (const m of [{ k: 'u', b: 0 }, { k: 'd', b: 0, x: 0.5, y: 2 }, { k: 'd', b: 'constructor' }, { k: 'd', b: '__proto__' }, { k: 'u', b: 0 }, { k: 'u', b: 0 }, { k: 'ku', c: 'KeyA' },
      { k: 'kd', c: 'toString' }, { k: 'kd', c: 'KeyA' }, { k: 'ku', c: 'KeyA' }, { k: 'kd', c: 'ArrowLeft' }, { k: 'w', d: 5000 }]) controlInput(held, m);
    assert.deepStrictEqual(got, [['at', 960, 1080], ['mouse', 2, 0], ['mouse', 4, 0], ['key', 0x1e, 8], ['key', 0x1e, 10], ['key', 0x4b, 9], ['mouse', 0x800, 1200]], JSON.stringify(got));
    assert.deepStrictEqual([...held.keys], ['ArrowLeft'], 'still down, to let go when it ends');
    // 1.27: their Ctrl+V puts the text they copied on your clipboard first (text only); nothing goes in while it's paused
    got.length = 0;
    controlInput(held, { k: 'clip', text: 'from Ben' });
    controlInput(held, { k: 'clip', text: { toString: () => 'not text' } });
    controlInput(held, { k: 'kd', c: 'KeyV' });
    assert.deepStrictEqual(got, [], 'their V waits for the clipboard (Electron 45 writes it async)');
    await held.wait;
    assert.strictEqual(await clipboard.readText(), 'from Ben');
    assert.deepStrictEqual(got, [['key', 0x2f, 8]], 'then their V goes in: ' + JSON.stringify(got));
    assert.strictEqual(held.wait, null, 'nothing left waiting');
    controlInput(held, { k: 'ku', c: 'KeyV' });
    got.length = 0;
    controlInput({ ...held, paused: true }, { k: 'kd', c: 'KeyB', x: 0.5, y: 0.5 });
    assert.deepStrictEqual(got, [], 'paused');
    // why their input can't land (Windows made up here): the secure screen up (a UAC prompt), or a window run as
    // administrator in front, unless Premade runs as one too; nothing when Windows won't say
    const win32 = (o) => ({ desk: () => ({}), deskEnd() {}, fg: () => ({}), thread: () => 7, admin: () => true, me: false, ...o });
    assert.deepStrictEqual([win32({ desk: () => null }), win32(), win32({ me: true }), win32({ admin: () => null }), win32({ fg: () => null })].map((u) => ctlBlocked(u)), ['prompt', 'admin', '', '', '']);
    // the red bar after a yes: who, then Pause stops their input (keys they hold let go) until Resume, and it ends by
    // itself after 10 minutes without their input. The page hears each change, to tell them.
    const toPage = [], send = win.webContents.send;
    win.webContents.send = function (ch, v) { if (ch.startsWith('control-')) toPage.push(`${ch} ${v}`); return send.apply(this, arguments); };
    const c = controlStart({ ...user32, ...win32(), down: () => 0 }, screen.getPrimaryDisplay(), 'Ben'), bar = () => c.bar.webContents.executeJavaScript('document.body.innerText').catch(() => '');
    await until(async () => (await bar()).startsWith('Ben is controlling your PC') && c.bar.isVisible(), 'the red bar');
    await until(() => toPage.includes('control-state admin'), 'an admin window in front, for the page');
    controlInput(c, { k: 'kd', c: 'KeyB' });
    c.bar.webContents.executeJavaScript('document.querySelector("a").click()');
    await until(async () => (await bar()).startsWith('Paused: Ben can’t use your PC') && toPage.at(-1) === 'control-state paused', 'Pause');
    controlInput(c, { k: 'kd', c: 'KeyN' });
    assert.deepStrictEqual(got, [['key', 0x30, 8], ['key', 0x30, 10]], `B let go on Pause, and no N: ${JSON.stringify(got)}`);
    c.bar.webContents.executeJavaScript('document.querySelector("a").click()');
    await until(async () => (await bar()).startsWith('Ben is controlling your PC') && toPage.at(-1) === 'control-state admin', 'Resume');
    controlInput(c, { k: 'kd', c: 'KeyB' });
    c.last = 0;
    await until(() => c.bar.isDestroyed(), 'the end after 10 minutes without input');
    assert.deepStrictEqual(got.slice(2), [['key', 0x30, 8], ['key', 0x30, 10]], 'let go at the end');
    assert.strictEqual(toPage.at(-1), 'control-end idle');
    win.webContents.send = send;
    // pointing: a friend's dot, name and lines, on a see-through window over the screen the room share shows (clicks go
    // through it), hidden again once there's nothing left to draw
    await js('lpcClient.shareAudioMode(), navigator.mediaDevices.getDisplayMedia({ video: true }).then((s) => s.getTracks().forEach((t) => t.stop()))');
    assert.strictEqual(await js('lpcClient.point({ x: "a", y: 0.5 })'), 'No.');
    assert.strictEqual(await js('lpcClient.point({ x: 0.5, y: 0.5, who: "Ben", c: 1 })'), '');
    const marks = BrowserWindow.getAllWindows().find((w) => w !== win && w !== ovWin());
    assert(marks && marks.isVisible() && marks.isAlwaysOnTop(), 'the pointer window, over everything');
    assert.deepStrictEqual(marks.getBounds(), screen.getPrimaryDisplay().bounds, 'on the shared screen');
    await until(() => !marks.webContents.isLoading(), 'the pointer window loaded');
    assert(marks.webContents.getURL().includes('function%20mark('));
    for (const x of [0.2, 0.4, 7]) await js(`lpcClient.point({ x: ${x}, y: 0.5, d: true, who: " Ben\\n", c: 7 })`);
    assert.deepStrictEqual(await marks.webContents.executeJavaScript('[...who].map(([n, p]) => [n, p.lines.length, p.c, p.x])'), [['Ben', 2, '#4fc3f7', 1]], 'a line while the button is down, on the screen');
    await until(() => !marks.isVisible(), 'the pointer window hidden', 8000);
    // its Full screen on a friend's screen tile: the Windows key, Alt+Tab and Alt+F4 go to their PC (keyboard lock)
    assert.strictEqual(await js(`document.body.requestFullscreen().then(() => navigator.keyboard.lock(['MetaLeft', 'Tab', 'F4'])).then(() => 'locked', (e) => e.message)`), 'locked', 'keyboard lock allowed');
    await js('navigator.keyboard.unlock(); document.exitFullscreen()');
    await until(async () => !(await js('!!document.fullscreenElement')) && !win.isFullScreen(), 'out of full screen');

    // Discord status through Discord's local pipe; null closes it, which clears the status
    process.env.XDG_RUNTIME_DIR = tmp; // where the fake Discord listens (here, not for the whole app: Chromium reads it too)
    await js(`lpcClient.discord({ clientId: '123456789012345678', activity: { details: 'In the lobby', state: 'In proximity voice chat' } })`);
    await until(() => discordGot.some(([op, m]) => op === 1 && m.cmd === 'SET_ACTIVITY' && m.args.activity.details === 'In the lobby'), 'the Discord status');
    assert(discordGot[0][0] === 0 && discordGot[0][1].client_id === '123456789012345678', `handshake with the app id: ${JSON.stringify(discordGot[0])}`);
    await js('lpcClient.discord(null)');
    await until(() => discordClosed, 'the Discord pipe closed');

    // the game ends and you're picking champions for the next: League's client says so
    gameOn = false;
    lcuPhase = 'ChampSelect';
    await until(() => js('document.getElementById("statusRows").textContent.includes("(you)In champ select")'), 'champ select from the League client');
    fs.rmSync(path.join(tmp, 'lockfile'));
    await until(() => js('document.getElementById("statusRows").textContent.includes("(you)League isn’t running")'), 'League closed: no lockfile');
    onList(); // the page's own calls during the game and champ select too
    console.log('League status: in game, then champ select from the League client, then closed');
    // the test recording of that game, saved once League closed: game data and the page's calls, no names or ids
    const recDir = path.join(tmp, 'Documents', 'Premade', 'Test recordings');
    await until(() => fs.existsSync(recDir) && fs.readdirSync(recDir).length === 1, 'the test recording');
    const recName = fs.readdirSync(recDir)[0], rec = require('zlib').gunzipSync(fs.readFileSync(path.join(recDir, recName))).toString();
    const take = JSON.parse(rec);
    assert(/^Game \d{4}-\d\d-\d\d \d\d-\d\d-\d\d\.json\.gz$/.test(recName) && take.frames.some((f) => f.game) && take.frames.some((f) => f.lcu) && take.frames.some((f) => f.phase === 'ChampSelect'), `a recording: ${recName}, ${take.frames.length} frames`);
    assert(!/Rayan|Friend|"p-1"/.test(rec) && rec.includes('Wukong') && rec.includes('Player 1#Player 2'), 'names and ids hidden, champions kept');
    await js('lpcClient.recordingsFolder()');
    await until(() => opened.includes(recDir), 'the recordings folder opened');
    console.log(`test recording: ${recName}, ${take.frames.length} frames, names hidden`);
    // whole games on video (app 1.15): the game went to Videos\Premade\Games as it was recorded, then became a video you
    // can skip around in once it was over (a Segment of known size): Chromium gives its length and skips to its middle,
    // and the Clips page lists it. Watch, Show in folder, the folder, the Recycle Bin and the days kept.
    const gamesDir = path.join(tmp, 'Videos', 'Premade', 'Games');
    const sized = (f) => { const b = fs.readFileSync(f).subarray(0, 64), i = b.indexOf(Buffer.of(0x18, 0x53, 0x80, 0x67)); return i > 0 && !b.subarray(i + 4, i + 12).equals(Buffer.of(1, 255, 255, 255, 255, 255, 255, 255)); };
    let gv;
    await until(async () => { [gv] = await js('lpcClient.gameVideo("list")'); return gv && !gv.rec && sized(path.join(gamesDir, gv.name)); }, 'the game’s video', 20000);
    const file = path.join(gamesDir, gv.name);
    // auto enemy Flash's marks (app 1.55): a game's JSON and a replay JPEG in Games\Flash marks, every JSON back to re-tune on,
    // no other names or folders
    const fm = await js(`(async () => [await lpcClient.flashMarks('save', 'Game 2026-11-25 13-00-00 Kai\\'Sa.json', '{"v":1}'), await lpcClient.flashMarks('save', 'Game 2026-11-25 13-00-00 Kai\\'Sa 1.jpg', new Uint8Array([255, 216, 255]).buffer),
      await lpcClient.flashMarks('save', '../x.json', '{}'), await lpcClient.flashMarks('save', 'notes.txt', 'x'), await lpcClient.flashMarks('list')])()`);
    assert.deepStrictEqual(fm, [true, true, false, false, ['{"v":1}']], `Flash marks: ${JSON.stringify(fm)}`);
    assert.deepStrictEqual(fs.readdirSync(path.join(gamesDir, 'Flash marks')).sort(), ["Game 2026-11-25 13-00-00 Kai'Sa 1.jpg", "Game 2026-11-25 13-00-00 Kai'Sa.json"]);
    fs.rmSync(path.join(gamesDir, 'Flash marks'), { recursive: true }); // the Games folder as the checks below expect it
    assert(/^Game \d{4}-\d\d-\d\d \d\d-\d\d-\d\d Wukong\.webm$/.test(gv.name) && gv.size > 20000, `the game’s video: ${JSON.stringify(gv)}`);
    const [len, mid] = await js(`(async () => {
      const v = document.createElement('video'), b = Uint8Array.from(atob(${JSON.stringify(fs.readFileSync(file).toString('base64'))}), (c) => c.charCodeAt(0));
      v.muted = true;
      v.src = URL.createObjectURL(new Blob([b], { type: 'video/webm' }));
      await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error('it doesn’t play')); });
      const len = v.duration;
      v.currentTime = len / 2;
      await new Promise((res) => { v.onseeked = res; });
      return [len, v.currentTime];
    })()`);
    assert(Number.isFinite(len) && len > 3 && Math.abs(mid - len / 2) < 1, `its length, and its middle: ${len} s, ${mid} s`);
    const probe = require('child_process').spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
    if (!probe.error) assert(!probe.stderr && Math.abs(+probe.stdout - len) < 0.5, `ffprobe agrees: ${probe.stdout} ${probe.stderr}`); // where it's installed
    // app 1.41: made seekable in place: the room its first part got (a Void after Tracks) took the SeekHead and the
    // Duration, the Cues went on the end, nothing was copied (no .part)
    const inPlace = tops(file), notCl = (t) => t.ids.filter((id) => id !== '1f43b675');
    assert.deepStrictEqual(notCl(inPlace), ['114d9b74', '1549a966', '1654ae6b', 'ec', '1c53bb6b'], `in place: ${inPlace.ids}`);
    assert(inPlace.whole && inPlace.ids[4] === '1f43b675' && !fs.readdirSync(gamesDir).some((n) => n.includes('.part')), 'the Segment’s size covers it, and no copy');
    // one whose first part didn't hold all of Tracks (the room can't go in): copied as before 1.41, and plays the same
    const [cp, cpLen] = await js(`(async () => {
      const c = document.createElement('canvas'), g = c.getContext('2d'), parts = [];
      c.width = 320; c.height = 180;
      const mr = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm;codecs=vp8' });
      let f = 0;
      const t = setInterval(() => { g.fillStyle = f++ % 2 ? '#c00' : '#00c'; g.fillRect(0, 0, 320, 180); }, 33);
      mr.ondataavailable = (e) => parts.push(e.data);
      mr.start(500);
      await new Promise((r) => setTimeout(r, 3000));
      await new Promise((r) => { mr.onstop = r; mr.stop(); });
      clearInterval(t);
      const b = new Uint8Array(await new Blob(parts).arrayBuffer()), n = await lpcClient.gameVideo('start', 'Copy');
      await lpcClient.gameVideo('add', n, b.slice(0, 10).buffer);
      await lpcClient.gameVideo('add', n, b.slice(10).buffer);
      await lpcClient.gameVideo('end', n);
      const v = document.createElement('video');
      v.muted = true;
      v.src = lpcClient.media('game', n);
      await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error('it doesn’t play')); });
      const len = v.duration;
      v.removeAttribute('src');
      v.load();
      return [n, len];
    })()`);
    const copied = tops(path.join(gamesDir, cp));
    assert.deepStrictEqual(notCl(copied), ['114d9b74', '1549a966', '1654ae6b', '1c53bb6b'], `copied: ${copied.ids}`);
    assert(copied.whole && Number.isFinite(cpLen) && cpLen > 2, `copied, and plays: ${cpLen} s`);
    assert.strictEqual(await js(`lpcClient.gameVideo('trash', ${JSON.stringify(cp)})`), true);
    await js('document.querySelector(\'.nav[data-view="clips"]\').click()');
    await until(() => js(`[...document.querySelectorAll('#clipGrid li[data-vid]')].some((li) => li.dataset.vid === ${JSON.stringify(gv.name)} && li.querySelector('.cacts').childElementCount === 2)`), 'the game on the Clips page');
    assert.strictEqual(await js(`lpcClient.gameVideo('open', ${JSON.stringify(gv.name)})`), true);
    assert.strictEqual(await js(`lpcClient.gameVideo('show', ${JSON.stringify(gv.name)})`), true);
    assert.strictEqual(await js('lpcClient.gameVideo("folder")'), true);
    assert(opened.includes(file) && opened.includes(gamesDir) && shown.includes(file), `Watch, Show in folder and the folder: ${opened}, ${shown}`);
    for (const bad of ['../Old clip.webm', 'Games/x.webm', 'x.txt', null]) assert.strictEqual(await js(`lpcClient.gameVideo('open', ${JSON.stringify(bad)})`), false, `not ${bad}`);
    // one left open (the page reloaded) ends when the next starts, only the one being recorded takes parts, and a
    // recording that isn't a WebM is left as it was
    const v1 = await js(`lpcClient.gameVideo('start', ${JSON.stringify("Kai'Sa")})`), v2 = await js(`lpcClient.gameVideo('start', '../evil')`);
    assert(/ Kai'Sa\.webm$/.test(v1) && /^Game \d{4}-\d\d-\d\d \d\d-\d\d-\d\d( \(\d\))?\.webm$/.test(v2), `names: ${v1}, ${v2}`);
    assert.strictEqual(await js(`lpcClient.gameVideo('add', ${JSON.stringify(v1)}, new Uint8Array(3).buffer)`), false, 'ended by the next one');
    assert.strictEqual(await js(`lpcClient.gameVideo('add', ${JSON.stringify(v2)}, new Uint8Array([1, 2, 3]).buffer)`), true);
    assert.strictEqual(await js(`lpcClient.gameVideo('add', ${JSON.stringify(v2)}, 'not bytes')`), false);
    assert.strictEqual((await js('lpcClient.gameVideo("list")')).find((v) => v.name === v2).rec, true, 'recording now');
    assert(JSON.parse(fs.readFileSync(finishList, 'utf8')).includes(path.join(gamesDir, v2)), 'finished at the next start if Premade closes now');
    assert.strictEqual(await js(`lpcClient.gameVideo('trash', ${JSON.stringify(v2)})`), false, 'not while it records');
    assert.strictEqual(await js(`lpcClient.gameVideo('end', ${JSON.stringify(v2)})`), true);
    assert.deepStrictEqual([...fs.readFileSync(path.join(gamesDir, v2))], [1, 2, 3], 'not a WebM: left as it was');
    assert(!JSON.parse(fs.readFileSync(finishList, 'utf8')).includes(path.join(gamesDir, v2)), 'nothing left to finish');
    assert.strictEqual(await js(`lpcClient.gameVideo('json', ${JSON.stringify(v2)}, '{"bosses":[]}')`), true); // app 1.42: an Aion 2 run's timeline beside its video
    assert.strictEqual(fs.readFileSync(path.join(gamesDir, v2.replace(/\.webm$/, '.json')), 'utf8'), '{"bosses":[]}');
    assert.strictEqual(await js(`lpcClient.gameVideo('json', '../evil.webm', '{}')`), false, 'only beside a video');
    assert.strictEqual(await js(`lpcClient.gameVideo('trash', ${JSON.stringify(v2)})`), true);
    const old = new Date(Date.now() - 10 * 864e5);
    fs.utimesSync(file, old, old);
    assert.deepStrictEqual(await js('lpcClient.gameVideo("clean", 14)'), [], 'kept for 14 days');
    assert.deepStrictEqual(await js('lpcClient.gameVideo("clean", 7)'), [gv.name], 'binned after 7');
    assert(binned.includes(v2) && binned.includes(v2.replace(/\.webm$/, '.json')) && binned.includes(gv.name) && fs.readdirSync(gamesDir).join() === v1, `the Recycle Bin: ${binned}`);
    console.log(`whole game on video: ${gv.name}, ${(gv.size / 1e6).toFixed(1)} MB, ${len.toFixed(1)} s, skips to ${mid.toFixed(1)} s`);

    // Test version first (Settings > App): the test/ copy of the page, kept for next time (test-version in the app's
    // folder) with the overlay from the same copy; the status bar's link goes back. No test copy: the normal page.
    const flag = path.join(tmp, 'profile', 'test-version'), went = [];
    win.webContents.on('did-navigate', (e, url, code) => went.push(`${code} ${url.split("?")[0].slice(process.env.LPC_SITE.length - 1)}`));
    const at = (where, what) => until(async () => win.webContents.getURL().split('?')[0] === process.env.LPC_SITE + where && fs.existsSync(flag) === !!where
      && ovWin().webContents.getURL().split('?')[0] === process.env.LPC_SITE + where + 'overlay.html' && await win.webContents.executeJavaScript(`document.readyState === 'complete' && document.getElementById('optTest').checked === ${!!where}`).catch(() => false), what); // not while it loads
    await js('setTimeout(() => document.getElementById("optTest").click())');
    await at('test/', 'the test version');
    assert(await js('getComputedStyle(document.getElementById("sbTest")).display !== "none"'), 'the status bar says it’s the test version');
    await js('setTimeout(() => document.getElementById("sbTest").click())');
    await at('', 'back to the normal page');
    assert(await js('getComputedStyle(document.getElementById("sbTest")).display === "none"'));
    testCopy = false;
    await js('setTimeout(() => location.assign("/test/"))');
    await until(() => went.length === 4, 'no test copy');
    await at('', 'the normal page again');
    assert.deepStrictEqual(went, ['200 /test/', '200 /', '404 /test/', '200 /'], 'the test version, back, and a missing test copy');
    console.log(`test version: ${went.join(', ')}`);

    // The move to GitHub (1.16): the first start copied what the page saved at its old address (nothing, on a new
    // profile). Run again with something saved there: it comes over, but not over what the new address already has.
    const moved = path.join(tmp, 'profile', 'moved-to-github');
    assert(fs.readFileSync(moved, 'utf8').startsWith('0 of 0 copied from http://localhost:8083/'), 'moved at the first start');
    fs.rmSync(moved);
    const was = new BrowserWindow({ show: false });
    await was.loadURL('http://localhost:8083/terms.html');
    await was.webContents.executeJavaScript('localStorage.setItem("lpc-test-a", "old"); localStorage.setItem("lpc-test-b", "old")');
    was.destroy();
    await js('localStorage.setItem("lpc-test-b", "new")');
    await moveSaved();
    assert.deepStrictEqual(await js('["lpc-test-a", "lpc-test-b"].map((k) => localStorage.getItem(k))'), ['old', 'new'], 'the old address’s data, without overwriting');
    assert(fs.readFileSync(moved, 'utf8').startsWith('1 of 2 copied'), fs.readFileSync(moved, 'utf8'));
    assert.strictEqual(await js('location.origin + location.pathname'), process.env.LPC_SITE, 'the page stays put');
    console.log(`saved data moved: ${fs.readFileSync(moved, 'utf8').trim()}`);

    // app 1.41, at the start (15 s in): the half-made files a day old binned, the new one kept, nothing left to finish
    const clipsDir = path.join(tmp, 'Videos', 'Premade');
    await until(() => !fs.existsSync(path.join(clipsDir, 'Game x.webm.part')) && JSON.parse(fs.readFileSync(finishList, 'utf8')).length === 0, 'the start’s clean-up', 20000);
    assert(binned.includes('Game x.webm.part') && binned.includes('Game x.webm.0.part.webm') && fs.existsSync(path.join(clipsDir, 'Fresh.webm.part')), `half-made files: ${binned}`);
    assert.deepStrictEqual([...fs.readFileSync(path.join(tmp, 'Unfinished.webm'))], [1, 2, 3], 'not a WebM: left as it was');
    // app 1.43, the PC check-up's app lines (Linux here: the Windows-only ones say so); a half-made file a day old counts,
    // a fresh one (a video being recorded) doesn't; its test overlay window is gone after
    const oldPart = path.join(clipsDir, 'Games', 'Old.webm.part');
    fs.mkdirSync(path.dirname(oldPart), { recursive: true });
    fs.writeFileSync(oldPart, Buffer.alloc(3e6));
    fs.utimesSync(oldPart, new Date(Date.now() - 2 * 864e5), new Date(Date.now() - 2 * 864e5));
    const wins = BrowserWindow.getAllWindows().length, up = await js('lpcClient.checkup()'), line = (n) => up.find((l) => l.name === n) || {};
    assert(/^Premade \d+\.\d+\.\d+, Electron /.test(line('App').say) && line('Overlay window').ok === true && line('Screen share sound filter').ok === null && line('FFmpeg (cuts)').ok === null && line('Windows Communications').ok === null, JSON.stringify(up));
    assert(/GB free/.test(line('Clips drive').say) && !/half-made/.test(line('Clips drive').say) && line('Games drive').ok === false && /GB free.*, 1 half-made video file over a day old \(3 MB/.test(line('Games drive').say) && /^CPU [\d.]+%, memory \d+ MB: /.test(line('App use now').say), JSON.stringify(up));
    fs.unlinkSync(oldPart);
    assert.strictEqual(BrowserWindow.getAllWindows().length, wins, 'the check-up’s overlay window closed');
    // the log file: the app's start and events, the page's lines, its errors (once a minute each) and failed saves; the
    // day before 3 days ago is gone; Copy connection log copies its last 24 hours
    await js('window.boom = () => { throw new Error("test boom"); }; setTimeout(boom); setTimeout(boom); setTimeout(() => Promise.reject(new Error("test reject")))');
    await js('(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); }; document.getElementById("optRecord").click(); document.getElementById("optRecord").click(); Storage.prototype.setItem = set; })()');
    let day = '';
    await until(async () => /page error: Error: test boom/.test((day = await js('lpcClient.logRead()'))) && /unhandled: Error: test reject/.test(day) && /couldn’t save lpc-opts .*QuotaExceededError/.test(day), 'the log file', 10000);
    const logs = fs.readdirSync(path.join(tmp, 'profile', 'logs'));
    assert(/^\S+Z Premade \d+\.\d+\.\d+ started/m.test(day) && /Z app: finished Unfinished\.webm: left as it was$/m.test(day) && /Z app: binned 2 half-made video files$/m.test(day) && /Z (no room|room )/m.test(day), day.slice(0, 2000));
    assert(day.match(/test boom/g).length === 1 && day.match(/couldn’t save lpc-opts/g).length === 1, `the same error once a minute, a failed save once: ${day.split("\n").filter((l) => /test boom|couldn’t save/.test(l)).join("\n")}`);
    assert(day.split('\n').some((l) => l.endsWith(' last run ended without closing after 2000-01-01T10:00:00.000Z, crash file: no, the PC has started again since')), `how the last run ended (1.60): ${day.slice(0, 500)}`);
    assert.deepStrictEqual(logs, [new Date().toISOString().slice(0, 10) + '.log'], `only the last 3 days: ${logs}`);
    await clipboard.writeText('');
    await js('document.getElementById("connLogBtn").click()');
    await until(async () => (await clipboard.readText()).includes('test reject'), 'Copy connection log');
    { const t = await clipboard.readText(); assert(t.startsWith('Premade connection log, the last 24 hours, app '), t.slice(0, 200)); }
    console.log(`log file: ${day.split('\n').length} lines in the last 24 hours, copied`);

    // a window picks itself back up: hung for 30 s, then crashed (back in its room), then a site it can't reach (the
    // can't-reach page, then back once the site is)
    const toJoin = [], send1 = win.webContents.send, loaded = () => Promise.race([js('document.readyState === "complete" && !!window.lpcClient && !window.beforeCrash'), new Promise((r) => setTimeout(r, 2000, false))]).catch(() => false); // a crashed page never answers
    win.webContents.send = function (ch, v) { if (ch === 'join') toJoin.push(v); return send1.apply(this, arguments); };
    await js('window.beforeCrash = 1; history.replaceState(null, "", "#abcd.qwerty")'); // as the page does in a room
    win.emit('unresponsive');
    await until(loaded, 'loaded again after hanging 30 s', 45000);
    assert.deepStrictEqual(toJoin, ['abcd.qwerty'], 'back in its room');
    await js('window.beforeCrash = 1');
    win.webContents.forcefullyCrashRenderer();
    await until(loaded, 'loaded again after a crash', 20000);
    assert.deepStrictEqual(toJoin, ['abcd.qwerty'], 'not in a room: none to rejoin');
    web.close();
    web.closeAllConnections();
    win.webContents.forcefullyCrashRenderer();
    await until(() => win.webContents.getURL().startsWith('data:'), 'the can’t-reach-Premade page', 30000);
    assert(decodeURIComponent(win.webContents.getURL()).includes('Can’t reach Premade'));
    web.listen(8083, '127.0.0.1');
    await until(async () => win.webContents.getURL().startsWith(process.env.LPC_SITE) && (await loaded()), 'back once the site is', 40000);
    win.webContents.send = send1;
    day = await js('lpcClient.logRead()');
    assert(/app: window: page not answering for 30 s, loading it again/.test(day) && /app: window: page [a-z-]+, exit code/.test(day) && /app: window: couldn’t load \(ERR_CONNECTION_REFUSED\), loading it again in \d+ s/.test(day), day.split('\n').filter((l) => l.includes('window:')).join('\n'));
    console.log(`picks itself back up: ${day.split('\n').filter((l) => l.includes('app: window:')).map((l) => l.slice(30)).join(' | ')}`);

    // the downloader's files: kept only with the SHA-256 their list gives
    const tool = Buffer.from('a downloaded tool'), sum = require('crypto').createHash('sha256').update(tool).digest('hex');
    const dl = http.createServer((q, r) => r.end(q.url === '/sums' ? `${'0'.repeat(64)}  other.exe\n${sum} *tool.exe\n` : q.url === '/bad' ? 'changed' : tool)).listen(0, '127.0.0.1');
    await new Promise((r) => dl.once('listening', r));
    const dlAt = `http://127.0.0.1:${dl.address().port}`, f = (n) => path.join(tmp, n);
    await fetchTo(dlAt + '/tool', f('tool.exe'), [dlAt + '/sums', 'tool.exe']);
    assert(fs.readFileSync(f('tool.exe')).equals(tool), 'the right one is kept');
    await assert.rejects(fetchTo(dlAt + '/bad', f('bad.exe'), [dlAt + '/sums', 'tool.exe']), /SHA-256/);
    await assert.rejects(fetchTo(dlAt + '/tool', f('other.exe'), [dlAt + '/sums', 'missing.exe']), /isn’t in/);
    assert(!fs.existsSync(f('bad.exe')) && !fs.existsSync(f('bad.exe.part')) && !fs.existsSync(f('other.exe')), 'a changed one isn’t kept');
    dl.close();
    console.log('downloader files checked against their SHA-256');
    console.log('ok');
  } catch (err) { console.error(err); process.exitCode = 1; }
  web.close();
  league.close();
  lcu.close();
  discord.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  app.exit(process.exitCode || 0);
}));
