// The proximity chat's own connection server: a Cloudflare Worker that speaks the PeerJS server protocol, so the
// voice page's PeerJS client works with it unchanged. It only introduces players (WebRTC offers, answers and
// candidates); voice goes directly between players. Each room is one Durable Object, holding its players' sockets.
// Only ids the voice page uses are let in: lolprox-<room>-<slot>, and once a room is locked, only those with its
// password. /stats counts rooms and players each day for the voice page (Settings > Our server), and /hello and /who
// are who has Premade, and /friends and /invite which of your friends have it and invites to your room (all in the Stats
// object). /push/... is the phone remote's notifications (push.js), /squad/...
// friends' squads (squad.js) and /esports the matches for their pick'em (esports.js), each kept by a room object of its
// own. /riot/... is Riot data (the Riot object, at the end). /aion is the Aion 2 tracker's claimed characters, and
// /aion/boss, /aion/ticks and /aion/fights its legion's field boss kills, daily and weekly checklist and fights (DPS)
// (all in Stats).
import { DurableObject } from 'cloudflare:workers';
import { push, tell as tellPhones } from './push.js';
import { squad } from './squad.js';
import { events } from './esports.js';
import { deepAram } from './deeparam.js';

const ID = /^lolprox-[a-z0-9]{1,20}-\d$/;
const RELAYED = new Set(['OFFER', 'ANSWER', 'CANDIDATE', 'LEAVE', 'EXPIRE']);
const CORS = { 'access-control-allow-origin': '*' };
const stats = (env) => env.STATS.get(env.STATS.idFromName('all')); // ponytail: one counter for every room, fine for friend groups
const day = (ago = 0) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10); // UTC
// what a page says when Premade opens (/hello): its device's own random id, the app version ('web' on the website,
// 'old' before 1.3), its voice name and its League accounts' Riot IDs; null for anything else
const DEVICE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const riotIdList = (a, n) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string' && /^[^#]{1,32}#[^#]{1,8}$/.test(x)).slice(0, n) : []);
// a page served from the same computer: one of our tests, not anyone's Premade, so its hello isn't kept
const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;
// day: what that copy did on the last day it was used before today (the page's lpc-usage), with no content: d, the
// day; h, counts of its health (HEALTH); u, how often each feature was used (at most 80, by the feature's name)
const HEALTH = new Set(['start', 'err', 'crash', 'fail', 'relay', 'mem']);
const count = (n) => Number.isInteger(n) && n >= 0 && n <= 1e6;
const dayOf = (x) => {
  if (!x || typeof x !== 'object' || !/^\d{4}-\d\d-\d\d$/.test(x.d) || !x.h || typeof x.h !== 'object' || !x.u || typeof x.u !== 'object') return '';
  const h = Object.entries(x.h).filter(([k, n]) => HEALTH.has(k) && count(n)), u = Object.entries(x.u).filter(([k, n]) => /^[#\p{L}\p{N} ,.:’'()+&/-]{1,48}$/u.test(k) && count(n) && n > 0).slice(0, 80);
  return JSON.stringify({ d: x.d, h: Object.fromEntries(h), u: Object.fromEntries(u) });
};
const helloOf = (b) => {
  if (!b || !DEVICE.test(b.id) || !/^(web|old|\d{1,4}\.\d{1,4}\.\d{1,4})$/.test(b.v)) return null;
  return { id: b.id, v: b.v, name: typeof b.name === 'string' ? b.name.slice(0, 24) : '', riot: riotIdList(b.riot, 10), day: dayOf(b.day),
    skin: Number.isInteger(b.skin) && b.skin >= 1 && b.skin <= 999999 ? b.skin : 0 }; // skin: the one that copy's Profile shows (/skins)
};
// the owner's key (the secret OWNER_KEY), checked in constant time; nobody is the owner without one
const owner = (env, key) => {
  const [a, b] = [typeof key === 'string' ? key : '', env.OWNER_KEY || ''].map((s) => new TextEncoder().encode(s));
  return b.byteLength > 0 && a.byteLength === b.byteLength && crypto.subtle.timingSafeEqual(a, b);
};

// The Aion 2 tracker's Refresh now (/aion?q=name&s=server): one character's sheet straight from PLAYNC, in the shape
// the tracker's fetch.py saves, kept 2 minutes so a busy button doesn't hammer PLAYNC
const AION_SEARCH = (q) => `https://api-search.plaync.com/aion2global/search/v2/character?keyword=${encodeURIComponent(q)}&region=eu&localeInfo=en-US&page=1&size=20`;
const AION_FETCH = { headers: { 'user-agent': 'premade-aion2-tracker (small friends group)' }, cf: { cacheEverything: true, cacheTtl: 120 } };
// a fight for /aion/fights, as Premade read it off the game's Combat Analysis: c the character (the tracker matches it by
// its skills, '' if none did), tg the target, t the battle time (s), d DPS, dmg the total damage, k the top skills
// [[name, damage, %]]; null if it doesn't add up
function aionFight(b) {
  const { c = '', tg = '', t, d, dmg, k = [] } = b, int = (x, hi) => Number.isInteger(x) && x >= 0 && x <= hi;
  if (typeof c !== 'string' || (c && !/^[^\s,<>#]{1,24}$/.test(c)) || typeof tg !== 'string' || !/^[\p{L}\p{N}' :,-]{0,40}$/u.test(tg)) return null;
  if (!int(t, 86400) || t < 3 || !int(d, 1e9) || !int(dmg, 1e13) || !dmg || d * (t - 1.5) > dmg || dmg > d * (t + 1.5)) return null; // the window shows the time to the second
  const skill = (x) => Array.isArray(x) && x.length === 3 && typeof x[0] === 'string' && /^[\p{L}\p{N}' :-]{1,32}$/u.test(x[0]) && int(x[1], dmg) && int(x[2], 100);
  return Array.isArray(k) && k.length <= 7 && k.every(skill) ? { c, tg, t, d, dmg, k } : null;
}
async function aionLive(req, name, server) {
  const key = new Request(new URL(`/aion?q=${encodeURIComponent(name.toLowerCase())}&s=${encodeURIComponent(server.toLowerCase())}`, req.url)); // one entry whatever else the ask has
  const hit = await caches.default.match(key);
  if (hit) return hit;
  const get = (u) => fetch(u, AION_FETCH).then((x) => { if (!x.ok) throw new Error(x.status); return x.json(); });
  const clean = (n) => String(n).replace(/<[^>]+>/g, '');
  try {
    const c = (await get(AION_SEARCH(name))).list.find((x) => clean(x.name).toLowerCase() === name.toLowerCase() && String(x.serverName).toLowerCase() === server.toLowerCase());
    if (!c) return Response.json({ error: 'Not found' }, { status: 404, headers: CORS });
    const api = (kind) => `https://aion2.plaync.com/api/character/${kind}?region=eu&lang=en-US&characterId=${c.characterId}&serverId=${c.serverId}`; // characterId comes URL-encoded
    const [info, equip] = await Promise.all([get(api('info')), get(api('equipment'))]);
    // every node of each open board as "row|col|grade|open|name", the start node counting as open (fetch.py's board())
    const boards = Object.fromEntries(await Promise.all((info.daevanion?.boardList || []).filter((b) => b.open).map(async (b) =>
      [b.id, (await get(api('daevanion/detail') + '&boardId=' + b.id)).nodeList.filter((n) => n.grade !== 'None' || n.type === 'Start')
        .map((n) => `${n.row}|${n.col}|${n.type === 'Start' ? 'Start' : n.grade}|${+!!(n.open || n.type === 'Start')}|${n.name}`)])));
    const res = Response.json({
      level: c.level, cp: info.profile.combatPower, il: info.stat.statList.find((x) => x.type === 'ItemLevel')?.value ?? null,
      gear: equip.equipment.equipmentList.map(({ slotPosName, name, grade, enchantLevel, icon }) => ({ slotPosName, name, grade, enchantLevel, icon })),
      stats: info.stat.statList, title: info.title ?? null, ranking: info.ranking ?? null, daevanion: info.daevanion ?? null, boards,
      skill: equip.skill ?? null, petwing: equip.petwing ?? null,
    }, { headers: { ...CORS, 'cache-control': 'public, max-age=120' } });
    await caches.default.put(key, res.clone()).catch(() => {});
    return res;
  } catch {
    return Response.json({ error: 'PLAYNC didn’t answer' }, { status: 502, headers: CORS });
  }
}

// Cloudflare Realtime TURN (free up to 1,000 GB a month): the TURN_KEY_ID and TURN_KEY_TOKEN secrets make credentials
// for 6 hours, shared by the rooms for an hour (so any handed out last 5 hours or more), and only to players connected
// to a room: the Room object sends them as {type: 'TURN', payload: {iceServers}} before OPEN, and again when the page
// asks ({type: 'TURN'}). /turn itself gives only STUN now (pages from before this still work, without the relay).
const STUN = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] };
let turnAt = 0, turnBody = null, turnTry = null, turnFailed = 0;
async function turnNew(env, ttl) { // new relay credentials from Cloudflare, lasting ttl seconds; throws when it doesn't answer in 3 s
  const r = await fetch(`${env.TURN_API || 'https://rtc.live.cloudflare.com'}/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
    method: 'POST', headers: { authorization: `Bearer ${env.TURN_KEY_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl }), signal: AbortSignal.timeout(3000),
  });
  if (!r.ok) throw new Error(`TURN ${r.status}`);
  const { iceServers } = await r.json();
  if (!Array.isArray(iceServers) || !iceServers.length) throw new Error('TURN gave no servers');
  // port 53 is blocked by browsers and only slows the connection down (Cloudflare's docs)
  return { iceServers: iceServers.map((s) => ({ ...s, urls: [].concat(s.urls).filter((u) => !/:53\b/.test(u)) })) };
}
// the relay servers, else STUN only (no TURN key, or Cloudflare not answering): one ask at a time, shared by every
// player joining meanwhile, and after a failure none for a minute, so joins don't each wait 3 s while it's down
async function relays(env) {
  if (!env.TURN_KEY_ID || !env.TURN_KEY_TOKEN) return STUN;
  if (turnBody && Date.now() - turnAt < 3600000) return turnBody;
  if (Date.now() - turnFailed < 60000) return turnBody || STUN; // an hour-old answer still has 5 hours left
  turnTry ||= turnNew(env, 6 * 3600).then((b) => { turnBody = b; turnAt = Date.now(); }, (e) => { console.error('TURN:', e && e.message); turnFailed = Date.now(); }).finally(() => { turnTry = null; });
  await turnTry;
  return turnBody || STUN;
}

// Every 30 minutes (the cron): whether the site, the app's update file (latest.yml) and the relay answer, asked again
// after 30 s before counting as down. When that's different from the last check, it starts Premade's health.yml on
// GitHub (GH_TOKEN, which may run Premade's workflows) with what's down, '' once all is well again, and that opens or
// closes an issue, which GitHub emails. Kept in the Stats object (health), so nothing goes to GitHub while it stays the same.
const GH_UA = 'Premade (github.com/Rayn16/Premade)';
async function downNow(env) {
  const site = env.SITE_URL || 'https://rayn16.github.io/Premade/', bad = [];
  const get = async (u, ok) => { const r = await fetch(u, { signal: AbortSignal.timeout(10000), headers: { 'user-agent': GH_UA } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); if (!ok.test(await r.text())) throw new Error('not what it should be'); };
  await get(site, /Premade/).catch((e) => bad.push(`the site, ${site} (${e.message})`));
  await get(site + 'latest.yml', /^version: \d+\.\d+\.\d+/m).catch((e) => bad.push(`the app's update file, latest.yml (${e.message})`));
  if (env.TURN_KEY_ID && env.TURN_KEY_TOKEN) await turnNew(env, 60).catch((e) => bad.push(`the relay, Cloudflare TURN (${e.message})`));
  return bad;
}
async function health(env) {
  if (!env.GH_TOKEN) return;
  let bad = await downNow(env);
  if (bad.length) { await new Promise((r) => setTimeout(r, +env.HEALTH_RETRY || 30000)); const again = await downNow(env); bad = bad.filter((b) => again.some((x) => x.split(' (')[0] === b.split(' (')[0])); }
  // what's down, by name only: the same things down with another error ('HTTP 503', a timeout) is no news
  const down = bad.join('; '), what = bad.map((b) => b.split(' (')[0]).join('; '), st = stats(env);
  if (what === (await st.health())) return;
  const r = await fetch(`${env.GH_API || 'https://api.github.com'}/repos/Rayn16/Premade/actions/workflows/health.yml/dispatches`, {
    method: 'POST', body: JSON.stringify({ ref: env.HEALTH_REF || 'claude/voice-clips-6a9va7', inputs: { down } }),
    headers: { authorization: `Bearer ${env.GH_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': GH_UA },
  });
  if (r.ok) await st.health(what); else console.error('Premade health:', r.status); // not kept, so it's sent again in 30 minutes
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/peerjs' && req.headers.get('Upgrade') === 'websocket') {
      const id = url.searchParams.get('id') || '';
      if (!ID.test(id) || !url.searchParams.get('token')) return new Response('Not a proximity chat player', { status: 400 });
      return env.ROOMS.get(env.ROOMS.idFromName(id.slice(0, id.lastIndexOf('-')))).fetch(req);
    }
    if (url.pathname === '/inbox' && req.headers.get('Upgrade') === 'websocket') return stats(env).fetch(req); // invites the moment they're sent
    if (url.pathname === '/game' && req.headers.get('Upgrade') === 'websocket') return gameChannel(req, url, env);
    if (url.pathname === '/turn') return Response.json(STUN, { headers: CORS }); // the relays go only to players in a room (relays)
    if (url.pathname === '/stats') return Response.json({ days: await stats(env).days() }, { headers: CORS });
    if (url.pathname === '/mayhem/augments' && req.method === 'GET') {
      const champion = url.searchParams.get('champ') || '';
      if (!/^[A-Za-z][A-Za-z0-9]{1,30}$/.test(champion)) return Response.json({ error: 'Invalid champion' }, { status: 400, headers: CORS });
      const source = `https://deeparam.com/champions/${encodeURIComponent(champion)}`;
      try { // fetch's cf options keep DeepARAM's page an hour in Cloudflare's cache; the Cache API does nothing on workers.dev
        const upstream = await fetch(source, { cf: { cacheEverything: true, cacheTtl: 3600 } });
        if (!upstream.ok) return Response.json({ error: 'DeepARAM is unavailable' }, { status: 502, headers: CORS });
        const { patch, rows, pairs, why, items, builds, changes } = deepAram(await upstream.text());
        if (!patch || !rows.length) return Response.json({ error: 'DeepARAM data could not be read' }, { status: 502, headers: CORS });
        return Response.json({ source: 'https://deeparam.com/tier-list', champion, patch, rows, pairs, why, items, builds, changes }, { headers: { ...CORS, 'cache-control': 'public, max-age=3600' } });
      } catch {
        return Response.json({ error: 'DeepARAM is unavailable' }, { status: 502, headers: CORS });
      }
    }
    if (url.pathname === '/rooms' && req.method === 'GET') { // me: the asking page's own Riot IDs (a JSON list), for the hidden rooms shared with them
      let me = [];
      try { me = riotIdList(JSON.parse(url.searchParams.get('me') || '[]'), 20).map(low); } catch {}
      return Response.json(await directory(env).list(me), { headers: { ...CORS, 'cache-control': 'no-store' } });
    }
    if (url.pathname === '/rooms' && req.method === 'POST') {
      const b = await req.json().catch(() => null);
      if (!b || !/^[a-z0-9]{4,20}$/.test(b.room) || !DEVICE.test(b.owner) || (b.count != null && (!Number.isInteger(b.count) || b.count < 1 || b.count > 10)) || (b.playing != null && typeof b.playing !== 'boolean')) return Response.json({ error: 'Invalid room listing' }, { status: 400, headers: CORS });
      // a hidden room (Hide room): listed only for the Riot IDs in allow, with its password and the host's name
      const allow = b.hidden === true ? riotIdList(b.allow, 50).map(low) : [], key = typeof b.key === 'string' && /^[a-z]{6}$/.test(b.key) ? b.key : '';
      if (b.remove === true) await directory(env).remove(b.room, b.owner);
      else if (allow.length && key) await directory(env).put(b.room, b.owner, b.count || 1, b.playing === true, { allow, key, n: typeof b.n === 'string' ? b.n.slice(0, 24) : '' });
      else if (b.locked === true) await directory(env).remove(b.room, b.owner);
      else await directory(env).put(b.room, b.owner, b.count || 1, b.playing === true);
      return Response.json({ ok: true }, { headers: CORS });
    }
    if (url.pathname === '/skins' && req.method === 'GET') { // ?riot=Name%23TAG,... (20 at most): { 'name#tag': skin id } for friends' Profile
      return Response.json(await stats(env).skins(riotIdList((url.searchParams.get('riot') || '').split(','), 20)), { headers: CORS });
    }
    if (req.method === 'POST' && (url.pathname === '/hello' || url.pathname === '/who')) { // a plain text body, so no preflight
      const b = await req.json().catch(() => null);
      if (url.pathname === '/who') return owner(env, b && b.key) ? Response.json({ apps: await stats(env).who() }, { headers: CORS }) : new Response('Not the owner key', { status: 403, headers: CORS });
      const h = helloOf(b);
      if (!h) return new Response('Not a Premade hello', { status: 400, headers: CORS });
      if (!LOCAL.test(req.headers.get('origin') || '')) await stats(env).hello(h);
      return new Response(null, { status: 204, headers: CORS });
    }
    if (url.pathname === '/aion') { // the Aion 2 tracker (github.com/Rayn16/aion2-tracker): who plays which character
      // ?q=: PLAYNC's character search, which turns away other sites' pages (403), so the tracker searches through here
      const q = (url.searchParams.get('q') || '').trim().slice(0, 24);
      if (q && url.searchParams.has('s')) return aionLive(req, q, url.searchParams.get('s'));
      if (q) {
        const r = await fetch(AION_SEARCH(q), AION_FETCH).then((x) => x.json()).catch(() => null);
        if (!r || !Array.isArray(r.list)) return Response.json({ error: 'Search failed' }, { status: 502, headers: CORS });
        const list = r.list.filter((c) => c && typeof c.name === 'string').map((c) => ({ n: c.name.replace(/<[^>]+>/g, ''), s: c.serverName, level: c.level }));
        return Response.json({ list }, { headers: { ...CORS, 'cache-control': 'public, max-age=300' } });
      }
      if (req.method !== 'POST') return Response.json({ chars: await stats(env).aion() }, { headers: { ...CORS, 'cache-control': 'no-store' } });
      const b = await req.json().catch(() => null), [o] = riotIdList(b && [b.o], 1);
      const n = b && typeof b.n === 'string' && /^[^\s,<>#]{1,24}$/.test(b.n) ? b.n : '', s = b && typeof b.s === 'string' && /^[A-Za-z' -]{2,20}$/.test(b.s) ? b.s : '';
      if (!b || !DEVICE.test(b.id) || !o || !n || !s) return Response.json({ error: 'Not a character' }, { status: 400, headers: CORS });
      return Response.json(await stats(env).aion(b.id, o, n, s, b.del === true, b.m === true), { headers: CORS });
    }
    const ap = /^\/aion\/(boss|ticks|fights)$/.exec(url.pathname); // the Aion 2 tracker's Timers, Checklist and DPS pages
    if (ap) {
      const boss = ap[1] === 'boss';
      if (req.method !== 'POST') return Response.json(boss ? { kills: await stats(env).aionBoss() } : ap[1] === 'ticks' ? { ticks: await stats(env).aionTicks() } : { fights: await stats(env).aionFights() }, { headers: { ...CORS, 'cache-control': 'no-store' } });
      const b = await req.json().catch(() => null), [o] = riotIdList(b && [b.o], 1), now = Date.now();
      if (!b || !DEVICE.test(b.id) || !o) return Response.json({ error: 'Not a player' }, { status: 400, headers: CORS });
      if (boss) { // b: the boss, s: its server, at: when it died (ms, now if left out)
        const s = typeof b.s === 'string' && /^[A-Za-z' -]{2,20}$/.test(b.s) ? b.s : '', n = typeof b.b === 'string' && /^[A-Za-z' -]{2,40}$/.test(b.b) ? b.b : '', at = b.at ?? now;
        if (!s || !n || !Number.isFinite(at) || at > now + 6e4 || at < now - 864e5) return Response.json({ error: 'Not a boss kill' }, { status: 400, headers: CORS });
        return Response.json(await stats(env).aionBoss(b.id, o, s, n, Math.min(now, Math.round(at)), b.del === true), { headers: CORS });
      }
      if (ap[1] === 'fights') { // at: when Premade saw it (ms), which a fight keeps when it's sent again
        const f = b.del === true ? null : aionFight(b);
        if (!Number.isInteger(b.at) || b.at > now + 6e4 || b.at < now - 60 * 864e5 || (b.del !== true && !f)) return Response.json({ error: 'Not a fight' }, { status: 400, headers: CORS });
        return Response.json(await stats(env).aionFights(b.id, o, b.at, f), { headers: CORS });
      }
      // k: 'Character:item', or 'Server:item' for what a server's characters share; n: how many done
      const k = typeof b.k === 'string' && /^[^\s,<>#:]{1,24}:[a-z]{1,16}$/.test(b.k) ? b.k : '';
      if (!k || !Number.isInteger(b.n) || b.n < 0 || b.n > 99) return Response.json({ error: 'Not a tick' }, { status: 400, headers: CORS });
      return Response.json(await stats(env).aionTicks(b.id, o, k, b.n), { headers: CORS });
    }
    if (req.method === 'POST' && (url.pathname === '/friends' || url.pathname === '/invite')) { // a plain text body too
      const b = await req.json().catch(() => null), id = b && DEVICE.test(b.id) ? b.id : '';
      if (url.pathname === '/friends') return Response.json(await stats(env).friends(id, riotIdList(b && b.riot, 300)), { headers: CORS });
      const [to] = riotIdList(b && [b.to], 1), room = b && /^[a-z0-9]{1,20}$/.test(b.room) ? b.room : '', key = (b && b.key) ?? '', lob = (b && b.lob) ?? '';
      if (!id || !to || !room || typeof key !== 'string' || !/^[a-z]{0,12}$/.test(key) || typeof lob !== 'string' || !/^([0-9a-f]{64})?$/.test(lob)) return Response.json({ error: 'Not an invite' }, { status: 400, headers: CORS });
      return Response.json(await stats(env).invite(id, to, room, key, lob), { headers: CORS });
    }
    const code = /^\/push\/([a-z0-9]{12})(\/ring)?$/.exec(url.pathname); // the phone remote's notifications (push.js)
    if (code) return env.ROOMS.get(env.ROOMS.idFromName(`lolprox-r${code[1]}`)).fetch(req);
    const sq = /^\/squad\/([a-z0-9]{12})(\/(call|answer|ping|pick))?$/.exec(url.pathname); // squads (squad.js)
    if (sq) return env.ROOMS.get(env.ROOMS.idFromName(`squad:${sq[1]}`)).fetch(req);
    if (url.pathname === '/esports') return env.ROOMS.get(env.ROOMS.idFromName('esports')).fetch(req);
    if (url.pathname.startsWith('/riot/')) return riot(env).fetch(req);
    if (url.pathname === '/') return new Response('League proximity chat connection server', { headers: CORS });
    return new Response('Not found', { status: 404 });
  },
  async scheduled(event, env, ctx) { // every 30 minutes: wakes the Riot object's counting if it ever stopped, and runs the
    // Aion 2 tracker's update (GH_TOKEN: a GitHub token that may run its workflow), since GitHub ran the tracker's own
    // 30-minute schedule only every 4 to 6 hours
    if (env.GH_TOKEN) ctx.waitUntil(fetch(`${env.GH_API || 'https://api.github.com'}/repos/Rayn16/aion2-tracker/actions/workflows/update.yml/dispatches`, {
      method: 'POST', body: '{"ref":"main"}',
      headers: { authorization: `Bearer ${env.GH_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': GH_UA },
    }).then((r) => { if (!r.ok) console.error('Aion 2 tracker update:', r.status); }, (e) => console.error('Aion 2 tracker update:', e)));
    ctx.waitUntil(health(env).catch((e) => console.error('Premade health:', e && e.message)));
    await riot(env).kick();
  },
};

const directory = (env) => env.DIRECTORY.get(env.DIRECTORY.idFromName('open-rooms'));

// Open room listings use short leases, so a host that closes unexpectedly disappears automatically. A hidden room's row
// keeps hide ({ allow, key, n }) and is listed only for a page whose own Riot IDs (me) include one in allow.
// ponytail: trusts the Riot IDs a page says are its own, like /invite does; fine among friends
export class Directory extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS rooms (room TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL) WITHOUT ROWID');
    const columns = new Set(this.sql.exec('PRAGMA table_info(rooms)').toArray().map((x) => x.name));
    if (!columns.has('count')) this.sql.exec('ALTER TABLE rooms ADD COLUMN count INTEGER NOT NULL DEFAULT 1');
    if (!columns.has('playing')) this.sql.exec('ALTER TABLE rooms ADD COLUMN playing INTEGER NOT NULL DEFAULT 0');
    if (!columns.has('hide')) this.sql.exec("ALTER TABLE rooms ADD COLUMN hide TEXT NOT NULL DEFAULT ''");
  }
  async put(room, owner, count = 1, playing = false, hide = null) {
    this.sql.exec('INSERT INTO rooms (room, owner, expires, count, playing, hide) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(room) DO UPDATE SET owner = excluded.owner, expires = excluded.expires, count = excluded.count, playing = excluded.playing, hide = excluded.hide', room, owner, Date.now() + 120000, count, playing ? 1 : 0, hide ? JSON.stringify(hide) : '');
  }
  async remove(room, owner) { this.sql.exec('DELETE FROM rooms WHERE room = ? AND owner = ?', room, owner); }
  async list(me = []) {
    this.sql.exec('DELETE FROM rooms WHERE expires < ?', Date.now());
    const mine = new Set(me);
    return this.sql.exec('SELECT room, count, playing, hide FROM rooms ORDER BY room').toArray().flatMap(({ room, count, playing, hide }) => {
      if (!hide) return [{ room, count, playing: !!playing }];
      const h = JSON.parse(hide);
      return h.allow.some((x) => mine.has(x)) ? [{ room, count, playing: !!playing, hidden: true, key: h.key, n: h.n }] : [];
    });
  }
}

// A locked room: each page sends {type: 'LOCK', payload: {key}} whenever its socket opens, key being a hash of the
// password it knows ('' for none). In a locked room a newcomer is let in (its messages passed on, and others' to it)
// only once its key matches; else it gets INVALID-KEY and is closed. Only the host, the lowest slot that's in, can
// lock the room or change its password, and out names a player it removed, whose socket closes. The lock is kept on
// the sockets themselves, so it's forgotten once everyone has left, like the page does.
const KEY = /^[0-9a-f]{64}$/;
const slotOf = (ws) => +ws.deserializeAttachment().id.split('-').pop();

// A game channel (What's new 183): enemy spell timers and callouts between Premade players on the same team in the
// same League game, room or not. /game?plat=<platform>&u=<puuid>&g=<gameId>&team=<100|200> joins only when Riot's live
// game (spectator-v5, the lookup Profile's live game uses, under its limits) shows that puuid in that game on that
// team; each game and team is a room of its own (a Room object named game:<plat>:<g>:<team>), which passes each small
// {t:'timer'} or {t:'call'} on to the others in it. Nothing is kept.
// ponytail: a puuid isn't secret, so someone who knows a player's Riot ID could listen to that team's timers; fine
// among friends, a sign-in through League's client if strangers ever use it
async function gameChannel(req, url, env) {
  const q = url.searchParams, plat = q.get('plat') || '', u = q.get('u') || '', g = q.get('g') || '', team = q.get('team') || '';
  if (!(plat in REGION) || !RegExp(`^${PUUID}$`).test(u) || !/^\d{1,15}$/.test(g) || !/^(100|200)$/.test(team)) return new Response('Not a game', { status: 400 });
  const r = await riot(env).fetch(new Request(`https://riot/riot/api/${plat}/lol/spectator/v5/active-games/by-summoner/${u}`, { headers: { 'cf-connecting-ip': req.headers.get('cf-connecting-ip') || '' } }));
  const live = r.ok ? await r.json().catch(() => null) : null, me = live && Array.isArray(live.participants) && live.participants.find((x) => x && x.puuid === u);
  if (!me || String(live.gameId) !== g || String(me.teamId) !== team) return new Response('Not in that game', { status: 403 });
  return env.ROOMS.get(env.ROOMS.idFromName(`game:${plat}:${g}:${team}`)).fetch(new Request(`https://game/game?u=${u}`, req));
}

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // PeerJS clients send a heartbeat every 5 s; answering it here doesn't wake the room up
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"HEARTBEAT"}', '{"type":"HEARTBEAT"}'));
  }
  open(id) {
    return (id === undefined ? this.ctx.getWebSockets() : this.ctx.getWebSockets(id)).filter((ws) => ws.readyState === WebSocket.OPEN);
  }
  async fetch(req) {
    const url = new URL(req.url), id = url.searchParams.get('id'), token = url.searchParams.get('token');
    if (url.pathname.startsWith('/push/')) return push(req, this.ctx.storage, this.env);
    if (url.pathname.startsWith('/squad/')) return squad(req, this.ctx.storage, this.env, this);
    if (url.pathname === '/esports') return Response.json({ ev: await this.esports() }, { headers: CORS });
    if (url.pathname === '/game') { // a game channel's socket (gameChannel), the same player's older one closed
      const [client, server] = Object.values(new WebSocketPair()), u = url.searchParams.get('u');
      for (const ws of this.ctx.getWebSockets('game:' + u)) ws.close(1000, 'Reconnected');
      this.ctx.acceptWebSocket(server, ['game:' + u]);
      server.serializeAttachment({ game: u });
      return new Response(null, { status: 101, webSocket: client });
    }
    const ice = await relays(this.env); // first, so nothing else happens to this player's socket while it waits
    const [client, server] = Object.values(new WebSocketPair());
    const old = this.open(id), [any] = this.open(), lock = (any && any.deserializeAttachment().lock) || '';
    this.ctx.acceptWebSocket(server, [id]);
    server.serializeAttachment({ id, token, lock, in: !lock });
    if (old.some((ws) => ws.deserializeAttachment().token !== token)) {
      server.send(JSON.stringify({ type: 'ID-TAKEN', payload: { msg: 'ID is taken' } })); // the voice page then tries the next slot
      server.close(1000, 'ID is taken');
    } else {
      for (const ws of old) ws.close(1000, 'Reconnected'); // the same player coming back
      server.send(JSON.stringify({ type: 'TURN', payload: ice })); // before OPEN, so the first calls can use them
      this.roster();
      server.send(JSON.stringify({ type: 'OPEN' }));
      const room = id.slice(8, id.lastIndexOf('-'));
      if (!/^r[a-z0-9]{12}$/.test(room)) stats(this.env).seen(room, req.headers.get('cf-connecting-ip') || token).catch(() => {}); // not phone remotes
    }
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws, data) {
    let m;
    try { m = JSON.parse(data); } catch { return; }
    const a = ws.deserializeAttachment();
    if (a.game) { // a game channel: a timer or a callout, on to the rest of the team
      if (String(data).length > 600 || !m || !['timer', 'call'].includes(m.t)) return;
      for (const w of this.open()) if (w !== ws && w.deserializeAttachment().game) try { w.send(String(data)); } catch {}
      return;
    }
    if (m && m.type === 'LOCK') return this.lock(ws, a, m.payload || {});
    if (m && m.type === 'TURN') return relays(this.env).then((r) => ws.send(JSON.stringify({ type: 'TURN', payload: r }))).catch(() => {}); // the page's refresh
    if (!m || !a.in || !RELAYED.has(m.type) || typeof m.dst !== 'string') return;
    const [to] = this.open(m.dst).filter((w) => w.deserializeAttachment().in);
    if (to) to.send(JSON.stringify({ type: m.type, src: a.id, dst: m.dst, payload: m.payload }));
    else if (m.type === 'OFFER') ws.send(JSON.stringify({ type: 'EXPIRE', src: m.dst, dst: a.id })); // nobody in that slot
  }
  lock(ws, a, { key, out }) {
    key = KEY.test(key) ? key : '';
    if (!a.in) {
      if (key === a.lock) { ws.serializeAttachment({ ...a, in: true }); return this.roster(); }
      ws.send(JSON.stringify({ type: 'INVALID-KEY', payload: { msg: 'This room is locked' } }));
      return ws.close(1000, 'Locked');
    }
    const ins = this.open().filter((w) => w.deserializeAttachment().in);
    if (!key || key === a.lock || slotOf(ws) !== Math.min(...ins.map(slotOf))) return;
    let gone = false;
    for (const w of this.open()) {
      const b = w.deserializeAttachment();
      if (b.id === out) { w.close(1000, 'Removed'); gone = true; } else w.serializeAttachment({ ...b, lock: key });
    }
    if (gone) this.roster();
  }
  // Who's in (ROOM {ids}), to each player let in, whenever that changes: a page dials only those slots, not every empty
  // one every 15 s (each try was ~20 messages relayed here). Messages out of here aren't billed.
  roster(not) {
    const ins = this.open().filter((w) => w !== not && w.deserializeAttachment().in);
    const msg = JSON.stringify({ type: 'ROOM', payload: { ids: ins.map((w) => w.deserializeAttachment().id) } });
    for (const w of ins) try { w.send(msg); } catch {}
  }
  webSocketClose(ws, code) {
    try { ws.close(code === 1005 ? 1000 : code, 'Bye'); } catch {}
    if (!ws.deserializeAttachment().game) this.roster(ws);
  }
  webSocketError(ws) { if (!ws.deserializeAttachment().game) this.roster(ws); }
  tell(msg) { return tellPhones(this.ctx.storage, msg); } // a squad's call or ping, on this remote code's phones (squad.js)
  esports() { return events(this, this.env); } // the esports object's matches, for the pick'em (squad.js)
}

// Rooms and players each day, kept 60 days. A player is a hash of their internet address and that day's random salt,
// which is deleted once the day is over, so nobody can turn it back into an address. No names are kept with them.
// Who has Premade (apps), for its owner only (/who): each device that opened it, by the random id it made itself, with
// what its last hello said (helloOf) and when it first and last opened Premade (seconds); kept a year from the last.
// ponytail: anyone can add a line, fine for a friends' app; a limit for each address if it ever gets spammed
// Friends (the Voice page's Friends): /friends says which of the Riot IDs asked about a device opened Premade with in
// the last 90 days and when it was last open, only for devices that asked /friends themselves (friendly), so ones
// whose page has Friends and whose Settings say friends can see them. Each /friends call counts as open (kept at most
// every 45 s, so a page asking every 30 s, or 10 s in a lobby, shows as open now: under 90 s), and it gives that device
// the invites to its own Riot IDs. /invite keeps an invite to a Riot ID's apps for
// 10 minutes, from a device that has said hello, one from each device to each Riot ID (a new one replaces it). lob: for
// an invite to a League lobby's member, a hash of the lobby's party id and the room, which only someone really in that
// lobby can make, so the invited page joins by itself only when it matches its own lobby ('' for none).
// ponytail: anyone can say hello with anyone's Riot ID and so get their invites, room password included; fine among
// friends, a sign-in through League's client if strangers ever use it
const low = (n) => n.toLowerCase();
const AION_HELLO = 'Turn on “Let whoever runs Premade and my friends see I have it” in Premade’s Settings > App, then open the Aion 2 page again';
export class Stats extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS seen (day TEXT, kind TEXT, k TEXT, PRIMARY KEY (day, kind, k))');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS salt (day TEXT PRIMARY KEY, salt TEXT)');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS apps (id TEXT PRIMARY KEY, v TEXT, name TEXT, riot TEXT, first INTEGER, last INTEGER)');
    const cols = ctx.storage.sql.exec('PRAGMA table_info(apps)').toArray();
    if (!cols.some((c) => c.name === 'day')) ctx.storage.sql.exec("ALTER TABLE apps ADD COLUMN day TEXT NOT NULL DEFAULT ''"); // helloOf's day
    if (!cols.some((c) => c.name === 'skin')) ctx.storage.sql.exec('ALTER TABLE apps ADD COLUMN skin INTEGER NOT NULL DEFAULT 0'); // helloOf's skin
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS invites (dest TEXT, src TEXT, room TEXT, key TEXT, at INTEGER, lob TEXT NOT NULL DEFAULT '', PRIMARY KEY (dest, src))");
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS friendly (id TEXT PRIMARY KEY) WITHOUT ROWID');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS aion (n TEXT, s TEXT, o TEXT, PRIMARY KEY (n, s)) WITHOUT ROWID');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS aionboss (s TEXT, b TEXT, at INTEGER, o TEXT, PRIMARY KEY (s, b)) WITHOUT ROWID');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS aiontick (o TEXT, k TEXT, n INTEGER, at INTEGER, PRIMARY KEY (o, k)) WITHOUT ROWID');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS aionfight (o TEXT, at INTEGER, f TEXT, PRIMARY KEY (o, at)) WITHOUT ROWID');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID');
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // the inbox's keep-alive doesn't wake it
  }
  // o as the device's last hello gave it, when it's one of that hello's Riot IDs; else null
  helloRiot(id, o) {
    const me = this.ctx.storage.sql.exec('SELECT riot FROM apps WHERE id = ?', id).toArray()[0];
    return (me && JSON.parse(me.riot).find((x) => low(x) === low(o))) || null;
  }
  // Aion 2 characters (/aion): with no id, every claim [{ n: name, s: server, o: owner's Riot ID }]; else o claims n on s,
  // or lets it go (del), when o is one of the Riot IDs that device's last hello gave. A new claim takes a character from
  // whoever had it. Ten for each Riot ID. ponytail: trusts the Riot ID like /invite does; fine among friends
  // m: a legion member who doesn't use Premade, added by o and kept as o '+' + o (50 each); never takes a claimed character,
  // and its player claiming it later makes it theirs
  aion(id, o, n, s, del, m) {
    const sql = this.ctx.storage.sql;
    if (!id) return sql.exec('SELECT n, s, o FROM aion ORDER BY o, n').toArray();
    if (!this.helloRiot(id, o)) return { error: AION_HELLO };
    const by = m ? '+' + o : o, all = sql.exec('SELECT n, s, o FROM aion').toArray();
    // by's claims found here, not with SQLite's lower(), which leaves capitals like Ö as they are
    const mine = all.filter((r) => low(r.o) === low(by)), had = mine.some((r) => r.n === n && r.s === s);
    if (del) { if (had) sql.exec('DELETE FROM aion WHERE n = ? AND s = ?', n, s); }
    else if (m && !had && all.some((r) => r.n === n && r.s === s)) return { error: 'Already in the legion' };
    else if (!had && mine.length >= (m ? 50 : 10)) return { error: m ? 'Fifty members at most' : 'Ten characters at most' };
    else sql.exec('INSERT OR REPLACE INTO aion VALUES (?, ?, ?)', n, s, by);
    return { ok: true };
  }
  // Aion 2 field bosses (/aion/boss): each boss's last kill on each server, [{ s: server, b: boss, at: when it died (ms),
  // o: who marked it }]; with id, o marks b on s killed at at, or takes the mark off (del). A day keeps every one:
  // the longest respawn is 12 hours
  aionBoss(id, o, s, b, at, del) {
    const sql = this.ctx.storage.sql, now = Date.now();
    // a GET comes from memory until the next write, so pages asking every few seconds read no rows (the free plan's
    // 5 million a day are shared with voice rooms)
    if (!id) return (this.bossMemo ??= sql.exec('SELECT s, b, at, o FROM aionboss ORDER BY at').toArray()).filter((r) => r.at > now - 864e5);
    const who = this.helloRiot(id, o);
    if (!who) return { error: AION_HELLO };
    this.bossMemo = null;
    if (del) sql.exec('DELETE FROM aionboss WHERE s = ? AND b = ?', s, b);
    else sql.exec('INSERT OR REPLACE INTO aionboss VALUES (?, ?, ?, ?)', s, b, at, who);
    sql.exec('DELETE FROM aionboss WHERE at < ?', now - 864e5);
    return { ok: true };
  }
  // Aion 2 checklist (/aion/ticks): how many of each daily and weekly thing each player has done, [{ o, k, n, at (ms) }],
  // k 'Character:item' or 'Server:item'; the page counts one only since its last reset. With id, o sets its k to n (0
  // takes it off). A week and a day keeps every one; 300 for each Riot ID
  aionTicks(id, o, k, n) {
    const sql = this.ctx.storage.sql, now = Date.now();
    if (!id) return (this.tickMemo ??= sql.exec('SELECT o, k, n, at FROM aiontick').toArray()).filter((r) => r.at > now - 8 * 864e5); // from memory, like aionBoss
    const who = this.helloRiot(id, o);
    if (!who) return { error: AION_HELLO };
    const mine = sql.exec('SELECT k FROM aiontick WHERE o = ?', who).toArray();
    if (n && !mine.some((r) => r.k === k) && mine.length >= 300) return { error: 'Too many ticks' };
    this.tickMemo = null;
    if (n) sql.exec('INSERT OR REPLACE INTO aiontick VALUES (?, ?, ?, ?)', who, k, n, now);
    else sql.exec('DELETE FROM aiontick WHERE o = ? AND k = ?', who, k);
    sql.exec('DELETE FROM aiontick WHERE at < ?', now - 8 * 864e5);
    return { ok: true, at: now };
  }
  // Aion 2 fights (/aion/fights): each player's fights as their Premade read them off Combat Analysis, [{ o, at (ms),
  // ...aionFight's }]; with id, o adds its fight at at (the same at again replaces it), or takes it off (no f). The
  // newest 100 for each Riot ID, for 60 days
  aionFights(id, o, at, f) {
    const sql = this.ctx.storage.sql, now = Date.now();
    if (!id) return (this.fightMemo ??= sql.exec('SELECT o, at, f FROM aionfight').toArray().map((r) => ({ o: r.o, at: r.at, ...JSON.parse(r.f) }))).filter((r) => r.at > now - 60 * 864e5); // from memory, like aionBoss
    const who = this.helloRiot(id, o);
    if (!who) return { error: AION_HELLO };
    this.fightMemo = null;
    if (!f) sql.exec('DELETE FROM aionfight WHERE o = ? AND at = ?', who, at);
    else {
      sql.exec('INSERT OR REPLACE INTO aionfight VALUES (?, ?, ?)', who, at, JSON.stringify(f));
      sql.exec('DELETE FROM aionfight WHERE o = ? AND at NOT IN (SELECT at FROM aionfight WHERE o = ? ORDER BY at DESC LIMIT 100)', who, who);
    }
    sql.exec('DELETE FROM aionfight WHERE at < ?', now - 60 * 864e5);
    return { ok: true };
  }
  friends(id, riot) { // { has: { riot id (lower case): last open (s) }, inv: [{ n, riot, room, key, lob, at }] }
    const sql = this.ctx.storage.sql, now = Math.round(Date.now() / 1000), want = new Set(riot.map(low)), has = {};
    sql.exec('DELETE FROM invites WHERE at < ?', now - 600);
    // ponytail: reads every app each time, fine for hundreds; a table of Riot IDs if it's ever thousands
    for (const r of sql.exec('SELECT a.id, a.riot, a.last FROM apps a JOIN friendly f ON f.id = a.id WHERE a.last > ?', now - 90 * 86400))
      if (r.id !== id) for (const n of JSON.parse(r.riot).map(low)) if (want.has(n)) has[n] = Math.max(has[n] || 0, r.last);
    const me = id && sql.exec('SELECT riot, last FROM apps WHERE id = ?', id).toArray()[0];
    if (!me) return { has, inv: [] };
    sql.exec('INSERT OR IGNORE INTO friendly VALUES (?)', id);
    if (now - me.last >= 45) sql.exec('UPDATE apps SET last = ? WHERE id = ?', now, id);
    const mine = JSON.parse(me.riot).map(low);
    const inv = mine.length ? sql.exec(`SELECT a.name AS n, a.riot, i.room, i.key, i.lob, i.at FROM invites i JOIN apps a ON a.id = i.src WHERE i.dest IN (${mine.map(() => '?').join()})`, ...mine).toArray() : [];
    return { has, inv: inv.map((x) => ({ ...x, riot: JSON.parse(x.riot)[0] || '' })) };
  }
  invite(id, to, room, key, lob) {
    const sql = this.ctx.storage.sql;
    if (!sql.exec('SELECT 1 FROM apps WHERE id = ?', id).toArray().length) return { error: 'Turn on “Let whoever runs Premade and my friends see I have it” in Settings > App first' };
    sql.exec('INSERT OR REPLACE INTO invites (dest, src, room, key, at, lob) VALUES (?, ?, ?, ?, ?, ?)', low(to), id, room, key, Math.round(Date.now() / 1000), lob);
    for (const ws of this.ctx.getWebSockets(low(to))) try { ws.send('inv'); } catch {} // their page asks /friends now
    return { ok: true };
  }
  // /inbox?id=<device>: a page's socket, tagged with the Riot IDs its device's last hello gave, that hears 'inv' when one
  // of them is invited, so the page asks /friends at once instead of on its next 30 s round. It carries no invite itself.
  fetch(req) {
    const id = new URL(req.url).searchParams.get('id') || '';
    const me = DEVICE.test(id) && this.ctx.storage.sql.exec('SELECT riot FROM apps WHERE id = ?', id).toArray()[0];
    if (!me) return new Response('Say hello first', { status: 404, headers: CORS });
    const [client, server] = Object.values(new WebSocketPair());
    // no tags while League is closed: a socket that hears nothing until the next hello opens a new one, rather than a
    // refusal the page would try again every minute
    this.ctx.acceptWebSocket(server, [...new Set(JSON.parse(me.riot).map(low))].slice(0, 10));
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketClose(ws, code) {
    try { ws.close(code === 1005 ? 1000 : code, 'Bye'); } catch {}
  }
  hello({ id, v, name, riot, day, skin = 0 }) { // a hello without day (a page from before it) keeps the day already kept
    const now = Math.round(Date.now() / 1000);
    this.ctx.storage.sql.exec("INSERT INTO apps (id, v, name, riot, first, last, day, skin) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET v = excluded.v, name = excluded.name, riot = excluded.riot, last = excluded.last, day = CASE excluded.day WHEN '' THEN day ELSE excluded.day END, skin = excluded.skin",
      id, v, name, JSON.stringify(riot), now, now, day, skin);
  }
  skins(riot) { // { riot id (lower case): skin id } for the copies heard from in the last 30 days that show one, the newest first
    const want = new Set(riot.map(low)), out = {};
    if (!want.size) return out;
    for (const r of this.ctx.storage.sql.exec('SELECT riot, skin FROM apps WHERE skin > 0 AND last > ? ORDER BY last DESC', Math.round(Date.now() / 1000) - 30 * 86400)) // ponytail: reads every app, as friends() does
      for (const n of JSON.parse(r.riot).map(low)) if (want.has(n) && !(n in out)) out[n] = r.skin;
    return out;
  }
  who() { // [{ v, name, riot: [Riot ID], first, last, day: { d, h, u } or null }], the last opened first
    const sql = this.ctx.storage.sql;
    // a year after the last opening, and the lines our tests' pages made before /hello turned away pages on the same
    // computer: app 1.13 or 1.15, voice name Rayan, no League account, all within 10 minutes (ponytail: drop that half
    // once who.html shows none)
    sql.exec("DELETE FROM apps WHERE last < ? OR (name = 'Rayan' AND riot = '[]' AND v IN ('1.13.0', '1.15.0') AND last - first < 600)", Math.round(Date.now() / 1000) - 365 * 86400);
    return sql.exec('SELECT v, name, riot, first, last, day FROM apps ORDER BY last DESC LIMIT 500').toArray().map((r) => ({ ...r, riot: JSON.parse(r.riot), day: r.day ? JSON.parse(r.day) : null }));
  }
  health(down) { // what the cron's last check found down ('' for nothing), or with down, keeps it (health)
    const sql = this.ctx.storage.sql;
    if (down === undefined) return (sql.exec("SELECT v FROM kv WHERE k = 'health'").toArray()[0] || { v: '' }).v;
    sql.exec("INSERT INTO kv VALUES ('health', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", down);
  }
  prune() {
    this.ctx.storage.sql.exec('DELETE FROM salt WHERE day < ?', day());
    this.ctx.storage.sql.exec('DELETE FROM seen WHERE day < ?', day(60));
  }
  async seen(room, ip) {
    const sql = this.ctx.storage.sql, today = day();
    this.prune();
    let salt = sql.exec('SELECT salt FROM salt WHERE day = ?', today).toArray()[0]?.salt;
    if (!salt) sql.exec('INSERT INTO salt VALUES (?, ?)', today, (salt = crypto.randomUUID()));
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ip)));
    const who = Array.from(hash.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
    sql.exec('INSERT OR IGNORE INTO seen VALUES (?, ?, ?), (?, ?, ?)', today, 'room', room, today, 'player', who);
  }
  days() { // the last 14 days: [{ day: 'YYYY-MM-DD', rooms, players }], days with nobody left out
    this.prune();
    const out = {};
    for (const r of this.ctx.storage.sql.exec('SELECT day, kind, COUNT(*) AS n FROM seen WHERE day >= ? GROUP BY day, kind', day(13)))
      (out[r.day] ??= { day: r.day, rooms: 0, players: 0 })[r.kind === 'room' ? 'rooms' : 'players'] = r.n;
    return Object.values(out);
  }
}

// ---- Riot data. Our Riot API key (the secret RIOT_KEY) only lives here, in the Riot object (one for everything).
// It counts high-elo ranked games for the voice page's popular builds, runes, skill orders, matchups and bans
// (/riot/champ, /riot/summary): the last 3 days' in full, one Riot call every 15 s on Korea's, Europe West's and
// North America's ladders in turn, Europe West's and North America's Emerald and Diamond games apart (t=ed), and
// Korea's last year more lightly (the sweep, a few calls every 15 s), and about 4,000 of each day's games more lightly
// still, for the rune pages taken against each lane opponent (the rune count, /riot/runes). It passes a few read-only
// calls through for player lookups and server status (/riot/api/<region>/<path>), keeping under our key's limits: 20
// calls a second and 100 every 2 minutes, per region. What it keeps of a game is each champion, its role and what it
// did, with a code for each player that can't be turned back into their account (to find one-tricks), and the name
// and team of the pro players Leaguepedia lists. The ranks lookups get are kept for each season (/riot/past), since
// Riot only gives the season being played. /riot/alike says which champions the same high elo players play.
// /riot/summary also says how much of Cloudflare's free plan it used.
const riot = (env) => env.RIOT.get(env.RIOT.idFromName('riot'));
const ROLES = new Set(['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']);
const REGION = { kr: 'asia', jp1: 'asia', euw1: 'europe', eun1: 'europe', tr1: 'europe', ru: 'europe', me1: 'europe', na1: 'americas', br1: 'americas', la1: 'americas', la2: 'americas', oc1: 'sea', sg2: 'sea', tw2: 'sea', vn2: 'sea' };
const REGIONS = new Set(Object.values(REGION));
const ORIGIN = /^(https:\/\/([a-z0-9]+--)?league-proxchat\.netlify\.app|https:\/\/rayn16\.github\.io|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?)$/; // the site on Netlify (older apps) and on GitHub Pages
const PUUID = '[A-Za-z0-9_-]{60,100}';
const LOOKUPS = [ // [path, on a region (else a platform), the query parameters it may have]
  [/^\/riot\/account\/v1\/accounts\/by-riot-id\/[^/]{1,200}\/[^/]{1,40}$/, true, []],
  [RegExp(`^/riot/account/v1/region/by-game/lol/by-puuid/${PUUID}$`), true, []], // the server they play League on
  [RegExp(`^/lol/league/v4/entries/by-puuid/${PUUID}$`), false, []],
  [RegExp(`^/lol/summoner/v4/summoners/by-puuid/${PUUID}$`), false, []],
  [RegExp(`^/lol/champion-mastery/v4/champion-masteries/by-puuid/${PUUID}/top$`), false, ['count']],
  [RegExp(`^/lol/spectator/v5/active-games/by-summoner/${PUUID}$`), false, []], // in a game right now (404 when not)
  [RegExp(`^/lol/match/v5/matches/by-puuid/${PUUID}/ids$`), true, ['start', 'count', 'queue', 'type']],
  [/^\/lol\/match\/v5\/matches\/[A-Z0-9]{2,6}_\d{5,15}$/, true, []],
  [/^\/lol\/match\/v5\/matches\/[A-Z0-9]{2,6}_\d{5,15}\/timeline$/, true, []], // a game's timeline, for its buy times when League's copy has none
  [/^\/lol\/status\/v4\/platform-data$/, false, []], // the maintenance and problems Riot reports on a server
];
// Cloudflare's free plan, each UTC day: Durable Object requests, SQLite rows read and written, and running time
// (13,000 GB-s at 128 MB is 101,562.5 s). They're for the whole account: the voice rooms use a little too.
const FREE = { req: 1e5, read: 5e6, write: 1e5, ms: 101562500 };
const AUG_DAY = 20000; // rows a day the augment games may write (augIn), about 400 real Mayhem games, so with the crawl's ~57k and the rune count's ~5k the day stays under FREE.write
const CRAWL = 'kr,euw1,na1,kr,euw1,na1,euw1:ed,na1:ed'; // the ladders the crawl takes in turn, unless the variable CRAWL says others
// adds games n and wins w at t[k1][k2]..., making the levels it needs
const inc = (t, ks, n, w) => { const v = ks.reduce((o, k, i) => (o[k] ||= (i < ks.length - 1 ? {} : [0, 0])), t); v[0] += n; v[1] += w; };
const LADDER = (p) => (p === 'kr' ? 'ladder' : `ladder:${p}`); // where a server's ladder is kept (Korea's from before the others)
const KEEP = 500; // games kept for each champion and role: a new one takes a random place, so older ones thin out
const TIERS = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
const rkVal = ([t, d, lp]) => { const i = TIERS.indexOf(t); return i * 1e5 + (i < 7 ? Math.max(0, ['IV', 'III', 'II', 'I'].indexOf(d)) * 1e4 : 0) + lp; }; // the higher rank is bigger
const DAY = 86400; // seconds
// what the ladder places count: Master and up by LP, then Diamond I down to Iron IV
const PLACES = [...['CHALLENGER', 'GRANDMASTER', 'MASTER'].map((t) => `${t} I`), ...TIERS.slice(0, 7).reverse().flatMap((t) => ['I', 'II', 'III', 'IV'].map((d) => `${t} ${d}`))];
const POOLS = ['kr', 'euw1', 'na1']; // the ladders /riot/alike asks about
const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
// the Riot IDs (Name#TAG) in a player's soloqueue ids on Leaguepedia, wiki text: bold server names, links, notes in
// brackets, line breaks (escaped, as Cargo sends them)
const riotIds = (s) => [...new Set(String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]*>|''':?|\[\[[^\]|]*\||\[\[|\]\]|\([^)]*\)/g, ',').split(/[,;\n•|]|\b[A-Z]{2,4}\d?:/)
  .map((x) => x.trim().replace(/\s*#\s*/, '#')).filter((x) => /^[^#]{3,16}#[\p{L}\p{N}]{2,5}$/u.test(x)))].slice(0, 5);
const newer = (a, b) => { const [x, y] = a.split('.').map(Number), [u, v] = (b || '0.0').split('.').map(Number); return x > u || (x === u && y > v); };
const runesOf = (pk) => { // [primary tree, secondary tree, its six runes, the offense, flex and defense shards]
  const [a, b] = (pk && pk.styles) || [], s = (pk && pk.statPerks) || {};
  if (!a || !b || (a.selections || []).length !== 4 || (b.selections || []).length !== 2) return null;
  return [a.style, b.style, ...a.selections.map((x) => x.perk), ...b.selections.map((x) => x.perk), s.offense, s.flex, s.defense];
};
// a game that counts: full ranked solo on Summoner's Rift (15 minutes or more, every role filled once a team), with
// its patch, when it started (in seconds), how long it lasted, its players and the champions banned; else null
const gameOf = (m) => {
  const i = m && m.info, ps = (i && i.participants) || [], patch = i ? String(i.gameVersion || '').split('.').slice(0, 2).join('.') : '';
  if (!i || i.queueId !== 420 || i.mapId !== 11 || !(i.gameDuration >= 900) || ps.length !== 10 || !/^\d+\.\d+$/.test(patch)
    || !ps.every((x) => ROLES.has(x.teamPosition) && Number.isInteger(x.championId)) || new Set(ps.map((x) => x.teamId + x.teamPosition)).size !== 10) return null;
  return { patch, at: Math.round(i.gameCreation / 1000), len: i.gameDuration, ps,
    bans: [...new Set((i.teams || []).flatMap((t) => ((t && t.bans) || []).map((b) => b && b.championId)))].filter((c) => Number.isInteger(c) && c > 0) };
};

export class Riot extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = (this.db = ctx.storage.sql);
    this.cur = []; // this turn's SQL, for the meter: the rows it read and wrote
    this.sql = { exec: (...a) => { const c = sql.exec(...a); this.cur.push(c); return c; } };
    this.sql.exec('CREATE TABLE IF NOT EXISTS games (champ INTEGER, role TEXT, slot INTEGER, patch TEXT, at INTEGER, win INTEGER, opp INTEGER, gd INTEGER, d TEXT, PRIMARY KEY (champ, role, slot)) WITHOUT ROWID');
    this.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID');
    // the sweep's lane matchups, for champions by id % 16 (b) and month ('YYYY-MM'): champion -> role -> lane opponent -> [games, wins]
    this.sql.exec('CREATE TABLE IF NOT EXISTS matchups (b INTEGER, m TEXT, v TEXT, PRIMARY KEY (b, m)) WITHOUT ROWID');
    this.sql.exec('CREATE TABLE IF NOT EXISTS ranks (u TEXT, s INTEGER, q TEXT, peak TEXT, last TEXT, at INTEGER, PRIMARY KEY (u, s, q)) WITHOUT ROWID');
    this.sql.exec('CREATE TABLE IF NOT EXISTS pros (u TEXT PRIMARY KEY, n TEXT, tm TEXT, p TEXT, at INTEGER) WITHOUT ROWID'); // pro players' accounts (pro())
    this.sql.exec('CREATE TABLE IF NOT EXISTS proids (id TEXT PRIMARY KEY, n TEXT, tm TEXT) WITHOUT ROWID'); // and the Riot IDs still to look up
    this.sql.exec('CREATE TABLE IF NOT EXISTS pools (u TEXT PRIMARY KEY, c TEXT, at INTEGER) WITHOUT ROWID'); // ladder players' top champions (pool())
    // augment ratings from Premade players' games (augIn): the games counted, by id; ARAM: Mayhem's champions (a 0: the
    // champion's games) and each augment they took, with wins; TFT's augments by set, with their games, places and top 4s
    this.sql.exec('CREATE TABLE IF NOT EXISTS augseen (g TEXT PRIMARY KEY, at INTEGER) WITHOUT ROWID');
    this.sql.exec('CREATE TABLE IF NOT EXISTS mayhem (c INTEGER, a INTEGER, n INTEGER, w INTEGER, PRIMARY KEY (c, a)) WITHOUT ROWID');
    this.sql.exec('CREATE TABLE IF NOT EXISTS tftaug (s INTEGER, a TEXT, n INTEGER, p INTEGER, t4 INTEGER, PRIMARY KEY (s, a)) WITHOUT ROWID');
    // rune pages against each lane opponent (runes()), by patch and champion % 16 (b): champion -> role -> lane opponent -> 'keystone-second tree' -> [games, wins]
    this.sql.exec('CREATE TABLE IF NOT EXISTS runes (p TEXT, b INTEGER, v TEXT, PRIMARY KEY (p, b)) WITHOUT ROWID');
    this.sent = new Map(); // games each address sent in the last hour
    this.calls = {}; // routing value -> times of our calls in the last 2 minutes
    this.until = {}; // routing value -> when Riot lets us call again
    this.ips = new Map(); // lookups each address made in the last 2 minutes
    this.memo = new Map(); // the last /riot/champ answers (remember())
    ctx.blockConcurrencyWhile(() => this.kick());
  }
  // sets the alarm when there's none or it's a minute overdue: once an alarm's retries all fail, Cloudflare never runs it
  // again until setAlarm, yet getAlarm still gives its time, so checking for none left the counting stopped 5-23 Nov 2026
  async kick() { if (this.env.RIOT_KEY && !((await this.ctx.storage.getAlarm()) > Date.now() - 60000)) await this.ctx.storage.setAlarm(Date.now() + 1000); }
  get(k, d) { const [r] = this.sql.exec('SELECT v FROM kv WHERE k = ?', k).toArray(); return r ? JSON.parse(r.v) : d; }
  put(k, v) { this.sql.exec('INSERT INTO kv VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v)); }
  room(host, most) { // whether a call to host keeps under Riot's limits, with at most `most` calls in 2 minutes
    const now = Date.now(), t = (this.calls[host] || []).filter((x) => now - x < 120000);
    this.calls[host] = t;
    return now >= (this.until[host] || 0) && t.length < most && t.filter((x) => now - x < 1000).length < 15;
  }
  async riot(host, path, hold = true) { // Riot's answer; a 429, or Riot refusing our key (unless hold is false), holds that host off
    (this.calls[host] ||= []).push(Date.now());
    const r = await fetch((this.env.RIOT_BASE || 'https://{host}.api.riotgames.com').replace('{host}', host) + path, { headers: { 'X-Riot-Token': this.env.RIOT_KEY } });
    if (r.status === 429) this.until[host] = Date.now() + 1000 * Math.min(600, +r.headers.get('retry-after') || 10);
    if (hold && (r.status === 401 || r.status === 403)) this.until[host] = Date.now() + 600000;
    return r;
  }
  async json(host, path) { const r = await this.riot(host, path); return r.ok ? r.json() : null; }
  async code(u) { // a player's code: 8 hex digits from their account id and this server's own secret, so it can't be turned back
    if (typeof u !== 'string') return undefined;
    let salt = this.salt || this.get('salt');
    if (!salt) this.put('salt', (salt = crypto.randomUUID()));
    this.salt = salt;
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + u)));
    return Array.from(h.slice(0, 4), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // what this object used of the free plan today (UTC), after each turn (an alarm, w = 1) or call (on route r): its
  // requests (by: each route's), the rows its SQL read and wrote, w more written (an alarm's next alarm) and how long
  // it ran, with the day before as prev. Kept in memory and saved (a row) by each alarm turn; by a call only when no
  // turn saved it in the last 20 s (the counting off), as saving it every call was a tenth of a busy day's writes.
  // Rows aren't split by route: a call can take in what an alarm turn read while it waited for Riot
  // ponytail: the calls after the last turn go uncounted if the object leaves memory before the next one
  use(t, w = 0, r = 'alarm') {
    const today = day(), u = (this.u ||= this.get('use', { day: today, req: 0, read: 0, write: 0, ms: 0 }));
    if (u.day !== today) { const { day: d, req, read, write, ms } = u; Object.assign(u, { day: today, req: 0, read: 0, write: 0, ms: 0, by: {}, prev: { day: d, req, read, write, ms } }); }
    for (const c of this.cur.splice(0)) { u.read += c.rowsRead; u.write += c.rowsWritten; }
    u.req++;
    (u.by ||= {})[r] = (u.by[r] | 0) + 1;
    u.write += w;
    u.ms += Date.now() - t;
    if (!w && Date.now() - (this.saved || 0) < 20000) return;
    if (w) this.saved = Date.now();
    u.write++;
    this.db.exec('INSERT INTO kv VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', 'use', JSON.stringify(u));
  }

  // The whole account's Durable Object requests today (UTC), every room, invite and Aion page included, from Cloudflare's
  // GraphQL analytics (secrets CF_ACCOUNT_ID and CF_ANALYTICS_TOKEN, a read-only Account Analytics token): asked at most
  // every 10 minutes, kept in memory. Analytics count each message a room hears in full, where the bill counts 20 as
  // one, so it's on the high side, never the low. null without the secrets; req null when Cloudflare didn't answer.
  async budget() {
    const a = this.env.CF_ACCOUNT_ID, token = this.env.CF_ANALYTICS_TOKEN, today = day();
    if (!a || !token) return null;
    if (this.bud && this.bud.day === today && Date.now() - this.bud.at < (+this.env.BUDGET_EVERY || 600000)) return this.bud;
    const was = this.bud && this.bud.day === today ? this.bud.req : null;
    try {
      const r = await fetch(this.env.CF_GRAPHQL || 'https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(5000),
        body: JSON.stringify({ query: 'query ($a: string!, $d: Date!) { viewer { accounts(filter: { accountTag: $a }) { durableObjectsInvocationsAdaptiveGroups(filter: { date: $d }, limit: 10) { sum { requests } } } } }', variables: { a, d: today } }),
      });
      const j = await r.json(), g = j && j.data && j.data.viewer && j.data.viewer.accounts && j.data.viewer.accounts[0];
      if (!g || !Array.isArray(g.durableObjectsInvocationsAdaptiveGroups)) throw new Error(`${r.status} ${JSON.stringify((j && j.errors) || '').slice(0, 300)}`);
      this.bud = { day: today, at: Date.now(), req: g.durableObjectsInvocationsAdaptiveGroups.reduce((n, x) => n + ((x.sum && x.sum.requests) || 0), 0) };
    } catch (e) {
      console.log('budget:', e && e.message);
      this.bud = { day: today, at: Date.now(), req: was, err: true };
    }
    return this.bud;
  }
  async fetch(req) {
    const t = Date.now(), r = new URL(req.url).pathname.split('/')[2];
    // the meter's write fails once the account's free rows written are used up for the day (Rayan, 21 Dec: every
    // /riot/summary answered error 1101, so the pick helper had nothing): the answer still goes out
    try { return await this.route(req); } finally { try { this.use(t, 0, /^(summary|champ|runes|alike|past|places|mayhem|tftaug|api)$/.test(r) ? r : 'other'); } catch (e) { console.log('use:', e && e.message); } }
  }
  async route(req) {
    const url = new URL(req.url), o = req.headers.get('origin') || '', cors = ORIGIN.test(o) ? { 'access-control-allow-origin': o, vary: 'origin' } : {};
    const json = { ...cors, 'content-type': 'application/json' };
    if (url.pathname === '/riot/summary') {
      // b and bn: the games each champion was banned in, of the bn games whose bans were counted (old has them too);
      // by: the games counted from each server; from: the oldest day the sweep counted (seconds); on: the day it's on,
      // [day, players asked, games found, games left]; use: what this object used of the free plan (lim) today; ed:
      // the same counts for Emerald and Diamond. With more (Settings > Our server): pros, the pro players' accounts
      // known, from Leaguepedia, last read at lp ({at, ok}); pools, the high elo players /riot/alike goes by (counting
      // them reads every row, so not for the page's checks every minute); acct: the whole account's requests today, from
      // Cloudflare's analytics (budget), and whether the counting is paused for them; runes: the rune count's day
      // (seconds), ladder (k of CRAWL's), games left that day, games read (n) and patches (p)
      const { p, c, b, bn, old, total, by, at } = this.sumOf(), sw = this.swOf(), w = sw.w, e = this.sumOf('ed'), n = (t) => this.sql.exec(`SELECT COUNT(*) AS n FROM ${t}`).one().n;
      const today = (s) => (s.day === day() ? s.today : 0), rc = this.rc || this.get('rc', null); // no games counted today when none were
      return new Response(JSON.stringify({ p, c, b, bn, old, today: today(this.sumOf()), total, by: by || { kr: total }, at, from: sw.lo < sw.hi ? sw.lo * DAY : undefined,
        on: w ? [w.d * DAY, w.asked, w.found.length, w.q.length] : undefined, use: { ...(this.u || this.get('use', {})), lim: FREE },
        acct: this.bud ? { req: this.bud.req, at: this.bud.at, day: this.bud.day, paused: !!this.paused, lim: FREE.req } : undefined,
        runes: rc ? { at: rc.d * DAY, k: rc.k, left: (rc.q || []).length, n: rc.n, p: rc.ps } : undefined,
        ed: { p: e.p, c: e.c, b: e.b, bn: e.bn, old: e.old, today: today(e), total: e.total, by: e.by || {}, at: e.at },
        ...(url.searchParams.has('more') && { pros: n('pros'), lp: this.get('lp', {}), pools: n('pools') }) }), { headers: json });
    }
    if (url.pathname === '/riot/champ') return new Response(this.champ(+url.searchParams.get('c'), url.searchParams.get('r'), url.searchParams.get('t')), { headers: { ...json, 'cache-control': 'public, max-age=300' } });
    if (url.pathname === '/riot/runes') return new Response(this.vs(+url.searchParams.get('c')), { headers: { ...json, 'cache-control': 'public, max-age=600' } });
    if (url.pathname === '/riot/alike') return new Response(this.alike(+url.searchParams.get('c')), { headers: { ...json, 'cache-control': 'public, max-age=3600' } }); // it reads every pools row
    if (url.pathname === '/riot/past') return new Response(this.past(url.searchParams.get('u') || ''), { headers: json });
    if (url.pathname === '/riot/places') { const p = url.searchParams.get('p') || ''; return new Response(JSON.stringify(Object.hasOwn(REGION, p) ? this.get(`places:${p}`, {}) : {}), { headers: { ...json, 'cache-control': 'public, max-age=3600' } }); }
    if (url.pathname === '/riot/mayhem' || url.pathname === '/riot/tftaug') {
      if (req.method === 'POST') { // a game is under 3 KB; a bigger body isn't read, as this object also does the counting
        if (+req.headers.get('content-length') > 8192) return new Response('too big', { headers: cors });
        return new Response(this.augIn(url.pathname.slice(6), await req.text().catch(() => ''), req.headers.get('cf-connecting-ip') || ''), { headers: cors });
      }
      return new Response(JSON.stringify(url.pathname === '/riot/mayhem' ? this.mayhem(+url.searchParams.get('c')) : this.tftaug(+url.searchParams.get('s'))), { headers: { ...json, 'cache-control': 'public, max-age=600' } });
    }
    const m = url.pathname.match(/^\/riot\/api\/([a-z0-9]+)(\/.+)$/);
    if (m && this.env.RIOT_KEY) return this.lookup(m[1], m[2], url.searchParams, req.headers.get('cf-connecting-ip') || '', cors);
    return new Response('Not found', { status: 404, headers: cors });
  }
  // A game's augments from a Premade app, which read them from League's client: { g: its id (EUW1_123), ps: each of
  // the 10 players' { c: champion, w: 1 if they won, a: augment ids } } for ARAM: Mayhem, or { g, s: the set, ps: each
  // of the 8 players' { p: place, a: augment ids } } for TFT. Each game counts once, and an address sends at most 200 an
  // hour. 'ok', or why not: 'later' once today's (UTC) new games would write more than AUG_DAY rows, so a game to send
  // again another day. Rows, not games: a made-up game with 8 augments for everyone writes twice a real one's.
  // ponytail: it trusts what an app says its game was; a changed app could send made-up games, 200 an hour from each address
  augIn(kind, text, ip) {
    let b;
    try { b = JSON.parse(text); } catch { return 'not JSON'; }
    const ints = (a, max) => Array.isArray(a) && a.length <= 8 && a.every((x) => Number.isInteger(x) && x > 0 && x < max) && new Set(a).size === a.length;
    const may = kind === 'mayhem', ps = b && Array.isArray(b.ps) ? b.ps : [];
    if (!b || typeof b.g !== 'string' || !/^[A-Z0-9]{2,5}_\d{5,14}$/.test(b.g)) return 'no game id';
    if (may ? !(ps.length === 10 && ps.every((p) => p && Number.isInteger(p.c) && p.c > 0 && p.c < 10000 && (p.w === 0 || p.w === 1) && ints(p.a, 1e6)) && ps.filter((p) => p.w).length === 5)
      : !(Number.isInteger(b.s) && b.s > 0 && b.s < 100 && ps.length === 8 && ps.every((p) => p && Number.isInteger(p.p) && Array.isArray(p.a) && p.a.length <= 4 && p.a.every((a) => typeof a === 'string' && /^[A-Za-z0-9_]{1,64}$/.test(a)))
        && ps.map((p) => p.p).sort((x, y) => x - y).join() === '1,2,3,4,5,6,7,8')) return 'not a game';
    const now = Date.now(), mine = (this.sent.get(ip) || []).filter((t) => now - t < 3600000);
    if (mine.length >= 200) return 'too many';
    this.sent.set(ip, [...mine, now]);
    if (this.sent.size > 500) for (const [k, t] of this.sent) if (now - t[t.length - 1] > 3600000) this.sent.delete(k);
    if (this.sql.exec('SELECT 1 FROM augseen WHERE g = ?', b.g).toArray().length) return 'ok';
    const d = this.get('augday', {}); // histories sent at once mustn't use up the day's rows written
    if (d.day !== day()) Object.assign(d, { day: day(), n: 0 });
    const rows = 2 + ps.reduce((n, p) => n + (may ? 1 + p.a.length : new Set(p.a).size), 0); // with augseen's and augday's
    if (d.n + rows > AUG_DAY) return 'later';
    d.n += rows;
    this.put('augday', d);
    this.sql.exec('INSERT INTO augseen VALUES (?, ?)', b.g, Math.round(now / 1000));
    for (const p of ps) {
      if (may) for (const a of [0, ...p.a]) this.sql.exec('INSERT INTO mayhem VALUES (?, ?, 1, ?) ON CONFLICT (c, a) DO UPDATE SET n = n + 1, w = w + excluded.w', p.c, a, p.w);
      else for (const a of new Set(p.a)) this.sql.exec('INSERT INTO tftaug VALUES (?, ?, 1, ?, ?) ON CONFLICT (s, a) DO UPDATE SET n = n + 1, p = p + excluded.p, t4 = t4 + excluded.t4', b.s, a, p.p, p.p <= 4 ? 1 : 0);
    }
    return 'ok';
  }
  mayhem(c) { // a champion's Mayhem games counted (n) and the games each augment was taken in (a: { id: games })
    const out = { n: 0, a: {} };
    if (Number.isInteger(c) && c > 0) for (const r of this.sql.exec('SELECT a, n FROM mayhem WHERE c = ?', c)) { if (r.a) out.a[r.a] = r.n; else out.n = r.n; }
    return out;
  }
  tftaug(s) { // set s's augments, else the newest set's: { s: the set, a: { id: [games, places added up, top 4s] } }
    if (!(Number.isInteger(s) && s > 0)) s = this.sql.exec('SELECT MAX(s) AS s FROM tftaug').one().s || 0;
    const out = { s, a: {} };
    for (const x of this.sql.exec('SELECT a, n, p, t4 FROM tftaug WHERE s = ?', s)) out.a[x.a] = [x.n, x.p, x.t4];
    return out;
  }
  // a player lookup's call, passed through as Riot answers it: only the calls in LOOKUPS, 60 every 2 minutes from
  // one address, and while our key has room (90 every 2 minutes for each region)
  async lookup(host, path, q, ip, cors) {
    const rule = (host in REGION || REGIONS.has(host)) && !/\.\.|%2e|%2f|%5c|\\/i.test(path) && LOOKUPS.find(([re, regional]) => re.test(path) && regional === REGIONS.has(host));
    if (!rule) return new Response('Not a lookup this server makes', { status: 404, headers: cors });
    const qs = new URLSearchParams();
    for (const [k, v] of q) if (rule[2].includes(k) && /^[A-Za-z0-9_]{1,12}$/.test(v)) qs.set(k, k === 'count' ? String(Math.max(1, Math.min(20, +v || 1))) : v);
    const now = Date.now(), mine = (this.ips.get(ip) || []).filter((t) => now - t < 120000);
    if (mine.length >= 60 || !this.room(host, 90)) return new Response('Too many lookups for now', { status: 429, headers: { ...cors, 'retry-after': '30' } });
    this.ips.set(ip, [...mine, now]);
    if (this.ips.size > 500) for (const [k, t] of this.ips) if (now - t[t.length - 1] > 120000) this.ips.delete(k);
    const r = await this.riot(host, path + (qs.size ? '?' + qs : '')), headers = { ...cors, 'content-type': 'application/json', 'cache-control': `private, max-age=${/\/matches\/[A-Z]/.test(path) ? 86400 : 60}` };
    if (!r.ok || !path.includes('/entries/by-puuid/')) return new Response(r.body, { status: r.status, headers });
    const text = await r.text();
    try { this.keep(path.split('/').pop(), JSON.parse(text)); } catch {}
    return new Response(text, { headers });
  }
  // someone's Solo/Duo and Flex ranks from a lookup, kept for this season (its patch's year: 16.x is 2026): the
  // highest seen and the last, with when (an unchanged rank is written again only after 6 hours)
  keep(u, list) {
    const a = parseInt(this.sumOf().p, 10), s = a >= 15 ? a + 2010 : new Date().getUTCFullYear(), at = Math.round(Date.now() / 1000);
    for (const e of Array.isArray(list) ? list : []) {
      if (!e || !['RANKED_SOLO_5x5', 'RANKED_FLEX_SR'].includes(e.queueType) || !TIERS.includes(e.tier)) continue;
      const rk = [e.tier, String(e.rank || ''), e.leaguePoints | 0], [old] = this.sql.exec('SELECT peak, last, at FROM ranks WHERE u = ? AND s = ? AND q = ?', u, s, e.queueType).toArray();
      const peak = old && rkVal(JSON.parse(old.peak)) > rkVal(rk) ? old.peak : JSON.stringify(rk);
      if (old && old.peak === peak && old.last === JSON.stringify(rk) && at - old.at < 6 * 3600) continue; // as kept in the last 6 hours: no row written
      this.sql.exec('INSERT INTO ranks VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (u, s, q) DO UPDATE SET peak = excluded.peak, last = excluded.last, at = excluded.at', u, s, e.queueType, peak, JSON.stringify(rk), at);
    }
  }
  past(u) { // what keep() has for someone: { s: { season: { queue: { peak, last: [tier, division, LP], at } } } }
    const s = {};
    if (RegExp(`^${PUUID}$`).test(u)) for (const r of this.sql.exec('SELECT s, q, peak, last, at FROM ranks WHERE u = ?', u)) (s[r.s] ||= {})[r.q] = { peak: JSON.parse(r.peak), last: JSON.parse(r.last), at: r.at };
    return JSON.stringify({ s });
  }

  // games and wins for each champion and role (c), and bans (b, bn), this patch and the one before (old); and how
  // many games were counted, from each server (by). t: '' for high elo, 'ed' for Emerald and Diamond
  sumOf(t = '') { return ((this.sums ||= {})[t] ||= this.get(t ? `sum:${t}` : 'sum', { p: '', c: {}, old: null, day: '', today: 0, total: 0, at: 0 })); }
  pt(patch, t) { // a patch's counts: this patch's (the summary itself), the one before's (old), else null
    const s = this.sumOf(t);
    if (newer(patch, s.p)) { s.old = s.p ? { p: s.p, c: s.c, b: s.b, bn: s.bn } : null; Object.assign(s, { p: patch, c: {}, b: {}, bn: 0 }); }
    if (!s.old && newer(s.p, patch)) s.old = { p: patch, c: {}, b: {}, bn: 0 }; // the sweep, which goes back in time, meets the patch before first
    return patch === s.p ? s : s.old && patch === s.old.p ? s.old : null;
  }
  count(patch, c, role, w, t) {
    const x = this.pt(patch, t), v = x && ((x.c[c] ||= {})[role] ||= [0, 0]);
    if (v) { v[0]++; v[1] += w; }
  }
  ban(patch, bans, t) { // a game's bans, each champion once; a game kept from before bans were kept has none
    const x = Array.isArray(bans) && this.pt(patch, t);
    if (!x) return;
    x.b ||= {};
    for (const c of bans) x.b[c] = (x.b[c] | 0) + 1;
    x.bn = (x.bn | 0) + 1;
  }
  counted(n, p = 'kr', t = '') { // n more games counted, from server p
    const s = this.sumOf(t), by = (s.by ||= t ? {} : { kr: s.total });
    if (s.day !== day()) { s.day = day(); s.today = 0; }
    by[p] = (by[p] | 0) + n;
    s.today += n;
    s.total += n;
    this.put(t ? `sum:${t}` : 'sum', s);
  }
  // a champion's games in a role (its most played role when none is asked for), newest patch first, from every server
  // the crawl is on, for the page to count builds, runes, skill orders and matchups from (with each player's code, u,
  // and pro players' [name, team], pro); and y, the sweep's games of Korea's last year (none of them among those
  // games): its games and wins there, and against each lane opponent (champion id -> [games, wins]). t=ed: Emerald and
  // Diamond's games instead, without a year
  champ(c, role, t) {
    if (!Number.isInteger(c) || c <= 0 || c > 1e5) return '{"games":[]}';
    t = t === 'ed' ? t : '';
    const s = this.sumOf(t), mine = s.c[c] || (s.old && s.old.c[c]) || {}, y = { n: 0, w: 0, vs: {} };
    if (!ROLES.has(role)) role = Object.keys(mine).sort((a, b) => mine[b][0] - mine[a][0])[0] || 'MIDDLE';
    const k = `${c} ${role} ${t}`, hit = this.memo.get(k);
    if (hit && Date.now() - hit.at < 3 * 36e5) return hit.v;
    if (!t) for (const { v } of this.sql.exec('SELECT v FROM matchups WHERE b = ?', c % 16)) for (const [o, [n, w]] of Object.entries((JSON.parse(v)[c] || {})[role] || {})) { const x = (y.vs[o] ||= [0, 0]); x[0] += n; x[1] += w; y.n += n; y.w += w; }
    // sorted here, not by SQL's ORDER BY, which the free plan counts as reading every row twice
    const rows = this.sql.exec('SELECT patch, at, win, opp, gd, d FROM games WHERE champ = ? AND role = ? AND slot >= ? AND slot < ?', c, role, t ? KEEP : 0, t ? 2 * KEEP : KEEP).toArray().sort((a, b) => b.at - a.at);
    return this.remember(k, `{"t":"${t}","patch":${JSON.stringify(s.p)},"role":"${role}","roles":${JSON.stringify(s.c[c] || {})},"y":${JSON.stringify(y)},"games":[${rows.map((x) => `{"p":${JSON.stringify(x.patch)},"t":${x.at},"w":${x.win},"o":${x.opp},"g":${x.gd ?? 'null'},${x.d.slice(1)}`).join(',')}]}`);
  }
  // an ask reads up to 500 rows, so its answer is kept 3 hours, the crawl's new games waiting that long, or until
  // the sweep adds a day (memo.clear()): the last 120 asked (up to about 450 KB each), the oldest leaving first. Rayan,
  // 22 Dec: 40 was less than one champ select's pick helper asks (every champion for a role), so each ask read its
  // rows again and the account's 5M free rows read ran out every evening (error 1101 on everything with SQL)
  // ponytail: 120 x 450 KB worst case is ~54 MB of the object's 128 MB; count bytes if answers grow
  remember(k, v) {
    this.memo.delete(k);
    this.memo.set(k, { at: Date.now(), v });
    if (this.memo.size > 120) this.memo.delete(this.memo.keys().next().value);
    return v;
  }
  // the champions the same high elo players play (pool()): of the n players (of all those asked) with c among their 8
  // champions with the most mastery points, how many have each other one, 3 or more, the closest first (the most of
  // them for how many players have it at all: cosine similarity). Every pools row (about 3,000) is read at most once an
  // hour and kept in memory, as reading them each ask was the free plan's biggest read after /riot/champ
  alike(c) {
    const n = new Map(), both = new Map();
    let of = 0;
    if (Number.isInteger(c) && c > 0 && !(Date.now() - (this.pools || {}).at < 36e5)) this.pools = { at: Date.now(), v: this.sql.exec('SELECT c FROM pools').toArray().map((x) => x.c.split(',').map(Number)) };
    if (Number.isInteger(c) && c > 0) for (const cs of this.pools.v) {
      const has = cs.includes(c);
      of++;
      for (const x of cs) { n.set(x, (n.get(x) | 0) + 1); if (has && x !== c) both.set(x, (both.get(x) | 0) + 1); }
    }
    const list = [...both].filter(([, k]) => k >= 3).sort((a, b) => b[1] / Math.sqrt(n.get(b[0])) - a[1] / Math.sqrt(n.get(a[0]))).slice(0, 10);
    return JSON.stringify({ n: n.get(c) | 0, of, list });
  }
  // a champion's rune pages against each lane opponent from the rune count (runes()), this patch and the one before
  // together: { p: the patches, n: games read, r: { role: { opponent: { 'keystone-second tree': [games, wins] } } } }
  vs(c) {
    const s = this.rc || this.get('rc', {}), out = { p: s.ps || [], n: s.n | 0, r: {} };
    if (Number.isInteger(c) && c > 0) for (const { v } of this.sql.exec('SELECT v FROM runes WHERE b = ?', c % 16)) for (const [role, os] of Object.entries(JSON.parse(v)[c] || {})) for (const [o, ks] of Object.entries(os)) for (const [k, [n, w]] of Object.entries(ks)) inc(out.r, [role, o, k], n, w);
    return JSON.stringify(out);
  }
  // the days the sweep has done: lo up to (not with) hi, in days since 1970; li, the next ladder player it asks; w, the
  // day it's on
  swOf() { const d = Math.floor(Date.now() / 864e5) - 3; return (this.sw ||= this.get('sweep', { lo: d, hi: d, li: 0 })); }

  // Every 15 s: a step of the crawl, then, unless the crawl just read a big answer (a timeline or eight ladder lists), a
  // turn of the rune count, then, unless that read games, a turn of the sweep, the ladder places, the champion pools
  // and the pro players. A turn only has 10 ms of CPU time on the free plan.
  async alarm() {
    if (!this.env.RIOT_KEY) return;
    const t = Date.now();
    try {
      await this.ctx.storage.setAlarm(t + (+this.env.CRAWL_EVERY || 15000));
      // past 80% of the day's free requests, or once this object wrote 70% of the day's free rows (the whole account's,
      // so rooms, invites and the meter keep 30k), the counting waits (asking again every 10 minutes) so the rest keeps working
      const b = await this.budget(), u = this.u || this.get('use', {});
      if ((this.paused = !!(b && b.req >= 0.8 * FREE.req) || (u.day === day() && u.write >= 0.7 * FREE.write))) return void (await this.ctx.storage.setAlarm(t + (+this.env.BUDGET_EVERY || 600000)));
      let big = false;
      try { big = await this.crawl(); } catch (e) { console.log('crawl:', e && e.message); }
      if (!big) try { big = await this.runes(); } catch (e) { console.log('runes:', e && e.message); }
      if (!big) try { await this.sweep(); } catch (e) { console.log('sweep:', e && e.message); }
      if (!big) try { await this.places(); } catch (e) { console.log('places:', e && e.message); }
      if (!big) try { await this.pool(); await this.pro(); } catch (e) { console.log('pools and pros:', e && e.message); }
    } finally { this.use(t, 1); }
  }
  // the crawl's state: the day's steps, whose turn it is (n) and each server's (p): the next ladder player, when its
  // ladder was asked for, the games to look at and the game it's on (Korea's, from before the others, was on its own)
  crawlOf() { const s = this.get('crawl', {}); return s.p ? s : { day: s.day, steps: s.steps | 0, n: 0, p: s.q ? { kr: { li: s.li, lat: s.lat, q: s.q, cur: s.cur } } : {} }; }
  ladder(p) { return ((this.lads ||= {})[p] ||= this.get(LADDER(p), [])); } // a server's Challenger and Grandmaster players
  // One step each time, mostly one Riot call, on the servers in CRAWL in turn (Korea, Europe West and North America,
  // then Europe West's and North America's Emerald and Diamond, :ed): its ladder every 6 hours (Challenger and
  // Grandmaster with the pro players Leaguepedia lists there, or the first 205 players of each Emerald and Diamond
  // division), then a ladder player's ranked solo games of the last 3 days, a game nobody counted yet, or that game's
  // timeline. Only full Summoner's Rift games count (15 minutes or more, every role filled once a team).
  // ponytail: 4,000 steps a day at most (all servers), so the free plan's daily writes stay mostly free for the voice
  // rooms; the meter (use) shows how much is used
  async crawl() {
    // ponytail: the high elo ladders twice a round, so they keep 3/4 of the day's steps and Emerald and Diamond's 1/4
    const all = (this.st ||= this.crawlOf()), ps = (this.env.CRAWL || CRAWL).split(','), p = ps[all.n++ % ps.length], [pl, t = ''] = p.split(':'), r = REGION[pl];
    if (all.day !== day()) { all.day = day(); all.steps = 0; }
    if (all.steps >= 4000 || !this.room(pl, 50) || !this.room(r, 50)) return;
    all.steps++;
    const st = (all.p[p] ||= { li: 0, lat: 0, q: [], cur: null }), lad = this.ladder(p);
    this.seen ||= new Set(this.get('seen', []));
    if (st.cur) { await this.timeline(r, pl, st); return true; }
    while (st.q.length) {
      const id = st.q.shift();
      if (this.seen.has(id)) continue;
      this.seen.add(id);
      for (const x of this.seen) { if (this.seen.size <= 6000) break; this.seen.delete(x); }
      this.put('seen', [...this.seen]);
      this.put('crawl', all);
      return this.match(r, id, st, t);
    }
    if (!lad.length || Date.now() - st.lat > 6 * 3600e3) {
      st.lat = Date.now();
      this.put('crawl', all); // first, so a ladder that fails on us isn't asked for again each turn, the others' held up
      const lists = t ? ['EMERALD', 'DIAMOND'].flatMap((x) => ['I', 'II', 'III', 'IV'].map((d) => `/lol/league/v4/entries/RANKED_SOLO_5x5/${x}/${d}`))
        : ['challenger', 'grandmaster'].map((x) => `/lol/league/v4/${x}leagues/by-queue/RANKED_SOLO_5x5`);
      const lads = await Promise.all(lists.map((x) => this.json(pl, x)));
      const ids = lads.flatMap((l) => (Array.isArray(l) ? l : l && Array.isArray(l.entries) ? l.entries : []).map((e) => e && e.puuid).filter((x) => typeof x === 'string'));
      if (ids.length) this.put(LADDER(p), (this.lads[p] = t ? ids : [...new Set([...ids, ...this.sql.exec('SELECT u FROM pros WHERE p = ?', pl).toArray().map((x) => x.u)])]));
      return !!t; // eight lists are a big answer to read
    }
    const who = lad[st.li++ % lad.length];
    const ids = await this.json(r, `/lol/match/v5/matches/by-puuid/${who}/ids?queue=420&type=ranked&count=20&startTime=${Math.floor(Date.now() / 1000) - 3 * 86400}`);
    if (Array.isArray(ids)) st.q = [...st.q, ...ids.filter((id) => typeof id === 'string' && !this.seen.has(id) && !st.q.includes(id))].slice(-300);
    this.put('crawl', all);
  }
  async match(r, id, st, t) { // t: the ladder's, 'ed' for Emerald and Diamond
    const g = gameOf(await this.json(r, `/lol/match/v5/matches/${id}`));
    if (!g) return;
    const us = await Promise.all(g.ps.map((x) => this.code(x.puuid))), pros = {};
    for (const x of this.sql.exec(`SELECT u, n, tm FROM pros WHERE u IN (${g.ps.map(() => '?')})`, ...g.ps.map((x) => String(x.puuid)))) pros[x.u] = [x.n, x.tm];
    st.cur = { id, t, patch: g.patch, at: g.at, len: g.len, b: g.bans, ps: g.ps.map((x, i) => ({ id: x.participantId, c: x.championId, r: x.teamPosition, t: x.teamId, w: x.win ? 1 : 0,
      s: [x.summoner1Id, x.summoner2Id], rn: runesOf(x.perks), x: [x.kills, x.deaths, x.assists, x.totalMinionsKilled + x.neutralMinionsKilled],
      m: [x.goldEarned, x.visionScore, x.totalDamageDealtToChampions].map((v) => v | 0), u: us[i], pro: pros[x.puuid] })) };
    this.put('crawl', this.st);
  }
  // what each player bought (undone buys taken out) and levelled, their gold, CS and XP at 10 minutes against their
  // lane opponent's, the champions with (a) and against (e) them, for the draft's scores, m, for the game reports: the
  // game's length (s), their gold, vision score and damage to champions, and their team's kills and damage to
  // champions; and their code (u) and, for a pro player, [name, team] (pro)
  async timeline(r, p, st) {
    const g = st.cur;
    st.cur = null;
    this.put('crawl', this.st); // first, so a timeline that fails on us isn't tried again
    const tl = await this.json(r, `/lol/match/v5/matches/${g.id}/timeline`), frames = (tl && tl.info && Array.isArray(tl.info.frames) && tl.info.frames) || [];
    if (!frames.length) return;
    const buys = {}, skills = {};
    for (const f of frames) for (const e of f.events || []) {
      const p = e.participantId, b = buys[p];
      if (e.type === 'ITEM_PURCHASED') (buys[p] ||= []).push([Math.round(e.timestamp / 1000), e.itemId]);
      else if (e.type === 'ITEM_UNDO' && e.beforeId > 0 && b) { const i = b.map((x) => x[1]).lastIndexOf(e.beforeId); if (i >= 0) b.splice(i, 1); }
      else if (e.type === 'SKILL_LEVEL_UP' && e.levelUpType === 'NORMAL' && e.skillSlot >= 1 && e.skillSlot <= 4) (skills[p] ||= []).push(e.skillSlot);
    }
    const f10 = frames.find((f) => Math.abs(f.timestamp - 600000) <= 45000);
    const at10 = (id) => { const q = (f10 && f10.participantFrames && f10.participantFrames[id]) || {}; return [q.totalGold | 0, (q.minionsKilled | 0) + (q.jungleMinionsKilled | 0), q.xp | 0]; };
    const slot = (g.t ? KEEP : 0) + (hash(g.id) % KEEP); // Emerald and Diamond's games take the places from KEEP up
    for (const x of g.ps) {
      const o = g.ps.find((y) => y.t !== x.t && y.r === x.r), [gx, cx, xx] = at10(x.id), [go, co, xo] = at10(o.id);
      const mates = g.ps.filter((y) => y.t === x.t), team = (f) => mates.reduce((n, y) => n + f(y), 0); // a game from before m was kept has none
      const d = JSON.stringify({ s: x.s, rn: x.rn, b: (buys[x.id] || []).slice(0, 60), k: (skills[x.id] || []).slice(0, 18), x: x.x, l: f10 ? [cx - co, xx - xo] : null,
        a: mates.filter((y) => y !== x).map((y) => y.c), e: g.ps.filter((y) => y.t !== x.t).map((y) => y.c), m: g.len && x.m ? [g.len, ...x.m, team((y) => y.x[0] | 0), team((y) => y.m[2])] : undefined, u: x.u, pro: x.pro });
      this.sql.exec('INSERT INTO games VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (champ, role, slot) DO UPDATE SET patch = excluded.patch, at = excluded.at, win = excluded.win, opp = excluded.opp, gd = excluded.gd, d = excluded.d',
        x.c, x.r, slot, g.patch, g.at, x.w, o.c, f10 ? gx - go : null, d);
      this.count(g.patch, x.c, x.r, x.w, g.t);
    }
    this.ban(g.patch, g.b, g.t);
    this.sumOf(g.t).at = g.at;
    this.counted(1, p, g.t);
  }

  // The sweep: Korea's ladder's ranked solo games of the last year (SWEEP_DAYS), where the crawl only asks for the
  // last 3 days. One UTC day at a time: up to 50 ladder players' games that day until 200 are found, then each game,
  // without its timeline (builds and runes that old are out of date). A day that turns 3 days old goes first, then
  // it works back to a year ago, only while our calls on the region stay under 40 in 2 minutes, so the crawl and
  // lookups keep their room. A turn is small, 6 lists of games or 4 games (a game is a big answer to read), and saves
  // where it is, so a restart carries on. A game counts toward its patch's games, wins and bans (this patch and the
  // one before) and its champions' lane matchups (/riot/champ y), kept by month so a month leaves once it's a year old.
  async sweep() {
    const r = REGION.kr, cap = +this.env.SWEEP_ROOM || 40, today = Math.floor(Date.now() / 864e5), back = today - (+this.env.SWEEP_DAYS || 365);
    const sw = this.swOf(), lad = this.ladder('kr'), room = () => this.room(r, cap);
    if (!lad.length || !room()) return;
    if (!sw.w) {
      const d = sw.hi < today - 3 ? sw.hi : sw.lo > back ? sw.lo - 1 : null;
      if (d === null) return;
      sw.w = { d, asked: 0, found: [], q: [], g: [] }; // g: the day's games, [patch, when, [champion, role, win, lane opponent] x 10]
    }
    const w = sw.w, most = Math.min(50, lad.length);
    if (w.q.length) {
      const jobs = [];
      while (w.q.length && jobs.length < 4 && room()) jobs.push(this.json(r, `/lol/match/v5/matches/${w.q.shift()}`).catch(() => null));
      for (const g of (await Promise.all(jobs)).map(gameOf)) if (g) {
        (w.b ||= w.g.map(() => null)).push(g.bans); // each game's bans, none for the games it had before it kept them
        w.g.push([g.patch, g.at, ...g.ps.map((x) => [x.championId, x.teamPosition, x.win ? 1 : 0, g.ps.find((y) => y.teamId !== x.teamId && y.teamPosition === x.teamPosition).championId])]);
      }
    } else if (w.asked < most && w.found.length < 200) {
      const seen = (this.seen ||= new Set(this.get('seen', []))), q = ((this.st ||= this.crawlOf()).p.kr || {}).q || []; // the crawl's games
      for (let n = 0; n < 6 && w.asked < most && w.found.length < 200 && room(); n++) {
        w.asked++;
        const ids = await this.json(r, `/lol/match/v5/matches/by-puuid/${lad[sw.li++ % lad.length]}/ids?queue=420&type=ranked&startTime=${w.d * DAY}&endTime=${w.d * DAY + DAY - 1}&count=100`);
        for (const id of Array.isArray(ids) ? ids : []) if (typeof id === 'string' && !w.found.includes(id) && !seen.has(id) && !q.includes(id)) { w.found.push(id); w.q.push(id); }
      }
    } else this.done(sw, back);
    this.put('sweep', sw);
  }
  done(sw, back) { // a day the sweep finished: its games join the counts, all at once
    const w = sw.w, keep = new Date(back * 864e5).toISOString().slice(0, 7), add = {}; // 'month b' -> champion -> role -> lane opponent -> [games, wins]
    const inc = (t, c, role, o, n, wins) => { const v = (((t[c] ||= {})[role] ||= {})[o] ||= [0, 0]); v[0] += n; v[1] += wins; };
    w.g.forEach(([patch, at, ...ps], i) => {
      const m = new Date(at * 1000).toISOString().slice(0, 7);
      for (const [c, role, win, o] of ps) { this.count(patch, c, role, win); inc((add[`${m} ${c % 16}`] ||= {}), c, role, o, 1, win); }
      this.ban(patch, w.b && w.b[i]);
    });
    for (const [k, t] of Object.entries(add)) {
      const [m, b] = k.split(' '), [row] = this.sql.exec('SELECT v FROM matchups WHERE b = ? AND m = ?', +b, m).toArray(), all = row ? JSON.parse(row.v) : {};
      for (const [c, rs] of Object.entries(t)) for (const [role, os] of Object.entries(rs)) for (const [o, [n, wins]] of Object.entries(os)) inc(all, c, role, o, n, wins);
      this.sql.exec('INSERT INTO matchups VALUES (?, ?, ?) ON CONFLICT (b, m) DO UPDATE SET v = excluded.v', +b, m, JSON.stringify(all));
    }
    this.sql.exec('DELETE FROM matchups WHERE m < ?', keep); // over a year old
    if (w.d < sw.lo) sw.lo = w.d;
    else sw.hi = w.d + 1;
    sw.lo = Math.max(sw.lo, Date.parse(keep + '-01') / 864e5);
    sw.w = null;
    this.memo.clear(); // every champion's year of matchups (y) may have changed
    this.counted(w.g.length);
  }

  // The rune count (/riot/runes): rune pages against each lane opponent, from more games than the crawl reads in full.
  // Each ladder in CRAWL in turn (a different one first each day), yesterday's (UTC) ranked solo games: up to 6 ladder
  // players' ids that day a turn until RUNES_DAY (800) games are found, then 2 games a turn without their timelines:
  // each laner's keystone and second tree against their lane opponent, with wins, this patch and the one before (ps).
  // The counts wait in a tally (t, kept with the rest in kv rc) that joins the runes rows one row a turn, so a turn
  // stays small and the day writes about 2 rows a turn. True when it read games (a big turn).
  // ponytail: a game in two ladders of one server (a Grandmaster's with a Diamond I player) counts twice; rare
  async runes() {
    const d = Math.floor(Date.now() / 864e5) - 1, lads = [...new Set((this.env.CRAWL || CRAWL).split(','))], most = +this.env.RUNES_DAY || 800;
    const s = (this.rc ||= this.get('rc', { d, k: 0, q: null, li: {}, ps: [], t: {}, n: 0 }));
    let did = s.d !== d, big = false;
    if (did) Object.assign(s, { d, k: 0, q: null }); // a new day, from its first ladder
    const [tk] = Object.keys(s.t); // a tally row joins its runes row
    if (tk) {
      const [p, b] = tk.split(' ');
      if (s.ps.includes(p)) {
        const [row] = this.sql.exec('SELECT v FROM runes WHERE p = ? AND b = ?', p, +b).toArray(), all = row ? JSON.parse(row.v) : {};
        for (const [x, [n, w]] of Object.entries(s.t[tk])) inc(all, x.split(' '), n, w);
        this.sql.exec('INSERT INTO runes VALUES (?, ?, ?) ON CONFLICT (p, b) DO UPDATE SET v = excluded.v', p, +b, JSON.stringify(all));
      }
      delete s.t[tk];
      did = true;
    }
    const lp = lads[(s.k + d) % lads.length], r = REGION[lp.split(':')[0]], room = () => this.room(r, 40);
    if (s.k < lads.length && room()) {
      const lad = this.ladder(lp);
      did = true;
      if (!lad.length) Object.assign(s, { k: s.k + 1, q: null });
      else if (!s.q || s.a >= 0) { // the ladder players' games that day
        if (!s.q) Object.assign(s, { q: [], a: 0 });
        for (let i = 0; i < 6 && s.a >= 0 && room(); i++) {
          const x = s.li[lp] | 0;
          s.li[lp] = x + 1;
          const ids = await this.json(r, `/lol/match/v5/matches/by-puuid/${lad[x % lad.length]}/ids?queue=420&type=ranked&startTime=${d * DAY}&endTime=${d * DAY + DAY - 1}&count=100`);
          for (const id of Array.isArray(ids) ? ids : []) if (typeof id === 'string' && !s.q.includes(id)) s.q.push(id);
          if (++s.a >= Math.min(lad.length, 400) || s.q.length >= most) Object.assign(s, { q: s.q.slice(0, most), a: -1 });
        }
      } else if (s.q.length) { // 2 games
        big = true;
        for (const g of (await Promise.all(s.q.splice(0, 2).map((id) => this.json(r, `/lol/match/v5/matches/${id}`).catch(() => null)))).map(gameOf)) if (g) this.tally(s, g);
      } else Object.assign(s, { k: s.k + 1, q: null }); // this ladder's day is done
    }
    if (did) this.put('rc', s);
    return big;
  }
  tally(s, g) { // a game's rune pages against each lane opponent, into the rune count's tally
    if (!s.ps.length || newer(g.patch, s.ps[0])) { // a new patch: the one before stays, older ones go
      s.ps = [g.patch, ...s.ps].slice(0, 2);
      this.sql.exec('DELETE FROM runes WHERE p NOT IN (?, ?)', s.ps[0], s.ps[1] || '');
    }
    if (!s.ps.includes(g.patch)) return;
    for (const x of g.ps) {
      const o = g.ps.find((y) => y.teamId !== x.teamId && y.teamPosition === x.teamPosition), rn = runesOf(x.perks);
      if (rn) inc((s.t[`${g.patch} ${x.championId % 16}`] ||= {}), [`${x.championId} ${x.teamPosition} ${o.championId} ${rn[2]}-${rn[1]}`], 1, x.win ? 1 : 0);
    }
    s.n++;
  }

  // The ladder places (the Profile's "Top 14% of EUW"): once a day on each server in CRAWL, how many players each
  // Solo/Duo division has, Diamond I down to Iron IV (d), and from Master up how many have each 10 LP (lp), kept
  // without names or ids (places:<server>). A division's size comes from its last page, found by doubling and then
  // halving the page asked for (about 20 calls for a big one); Master and up are read page by page for their LP. Up to
  // 3 calls a turn, while our calls on that server stay under 20 in 2 minutes (PLACES_ROOM), so lookups keep their
  // room. When Riot doesn't answer it tries again in 10 minutes, without holding off that server's lookups.
  async places() {
    const pl = (this.pl ||= this.get('placing', { at: {}, cur: null })), now = Date.now();
    if (now < (pl.wait || 0)) return;
    if (!pl.cur) {
      const p = [...new Set((this.env.CRAWL || 'kr,euw1,na1').split(',').map((x) => x.split(':')[0]))] // a server once, whichever of its ladders the crawl takes
        .filter((x) => !(now - (pl.at[x] || 0) < 864e5)).sort((a, b) => (pl.at[a] || 0) - (pl.at[b] || 0))[0];
      if (!p) return;
      pl.cur = { p, i: 0, lo: 0, hi: 0, n: 0, size: 0, d: {}, lp: [] }; // lo: the last page with players so far (n of them), hi: the first without
    }
    const c = pl.cur;
    let asked = 0;
    for (; asked < 3 && pl.cur && this.room(c.p, +this.env.PLACES_ROOM || 20); asked++) {
      const apex = c.i < 3, page = apex ? c.lo + 1 : c.hi ? (c.lo + c.hi) >> 1 : c.lo ? c.lo * 2 : 1;
      const r = await this.riot(c.p, `/lol/league-exp/v4/entries/RANKED_SOLO_5x5/${PLACES[c.i].replace(' ', '/')}?page=${page}`, false), l = r.ok ? await r.json().catch(() => null) : null;
      if (!Array.isArray(l)) { pl.wait = now + 600000; asked++; break; }
      if (l.length) {
        c.lo = page;
        c.n = l.length;
        if (page === 1) c.size = l.length;
        if (apex) for (const e of l) { const b = Math.min(500, Math.floor((e && e.leaguePoints) / 10) | 0); c.lp[b] = (c.lp[b] | 0) + 1; }
      } else c.hi = page;
      if (!c.hi || c.hi - c.lo > 1) continue;
      if (!apex) c.d[PLACES[c.i]] = c.lo ? (c.lo - 1) * c.size + c.n : 0; // every page before the last is full
      Object.assign(c, { i: c.i + 1, lo: 0, hi: 0, n: 0 });
      if (c.i < PLACES.length) continue;
      this.put(`places:${c.p}`, { at: now, d: c.d, lp: Array.from(c.lp, (x) => x | 0) });
      pl.at[c.p] = now;
      pl.cur = null;
    }
    if (asked) this.put('placing', pl);
  }

  // Champions to try (/riot/alike): the 8 champions with the most mastery points of each Challenger and Grandmaster
  // player, under their code, 500 players a day in turn (everyone in about a week); a player not asked about for 30
  // days is left out
  async pool() {
    const s = this.get('pool', { day: '', n: 0, i: 0 }), now = Math.round(Date.now() / 1000), p = POOLS[s.i % POOLS.length], lad = this.ladder(p), who = lad[Math.floor(s.i / POOLS.length) % lad.length];
    if (s.day !== day()) { Object.assign(s, { day: day(), n: 0 }); this.sql.exec('DELETE FROM pools WHERE at < ?', now - 30 * DAY); }
    if (s.n >= 500 || !this.room(p, 40)) return;
    s.i++;
    if (who) s.n++;
    this.put('pool', s);
    const m = who && (await this.json(p, `/lol/champion-mastery/v4/champion-masteries/by-puuid/${who}/top?count=8`));
    const cs = Array.isArray(m) ? m.map((x) => x && x.championId).filter((x) => Number.isInteger(x) && x > 0) : [];
    if (cs.length) this.sql.exec('INSERT INTO pools VALUES (?, ?, ?) ON CONFLICT (u) DO UPDATE SET c = excluded.c, at = excluded.at', await this.code(who), cs.join(), now);
  }
  // Pro players: the Riot IDs (Name#TAG) Leaguepedia's player list (lol.fandom.com, CC BY-SA) has for players on a
  // team, read once a week, 100 players a step (more is too much to store in a turn's 10 ms of CPU time) and 5,000 at
  // most (1,737 had a team and soloqueue ids in October 2026); then one Riot ID a step becomes their account id and the
  // server they play League on, so the crawl takes their games with the ladder's and keeps their name and team on
  // their part of a game. An account Leaguepedia stops listing is let go two weeks later.
  async pro() {
    const now = Date.now(), [q] = this.sql.exec('SELECT id, n, tm FROM proids LIMIT 1').toArray();
    if (q) {
      const h = ['americas', 'europe', 'asia'].find((x) => this.room(x, 30)); // accounts are on every region
      if (!h) return;
      this.sql.exec('DELETE FROM proids WHERE id = ?', q.id);
      const [name, tag] = q.id.split('#'), a = await this.json(h, `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(name)}/${encodeURIComponent(tag)}`), u = a && typeof a.puuid === 'string' ? a.puuid : '';
      const g = u && (await this.json(h, `/riot/account/v1/region/by-game/lol/by-puuid/${u}`)), p = String((g && g.region) || '').toLowerCase();
      if (p in REGION) this.sql.exec('INSERT INTO pros VALUES (?, ?, ?, ?, ?) ON CONFLICT (u) DO UPDATE SET n = excluded.n, tm = excluded.tm, p = excluded.p, at = excluded.at', u, q.n, q.tm, p, Math.round(now / 1000));
      return;
    }
    const s = this.get('lp', { at: 0, off: 0 });
    if (!s.off && now - s.at < (s.ok ? 7 * 864e5 : 36e5)) return; // a week, or an hour once Leaguepedia didn't answer
    if (!s.off) s.from = now;
    // from its Cargo export page, as the API's cargoquery turns away askers who aren't logged in ("ratelimited"). The
    // page doesn't take a # in where, so riotIds picks the Riot IDs out; an error comes back as plain text
    const qs = new URLSearchParams({ tables: 'Players', fields: 'Player,Team,SoloqueueIds', where: 'Team != "" AND SoloqueueIds != ""', order_by: 'Players._pageName', limit: '100', offset: String(s.off), format: 'json' });
    const j = await fetch(`${this.env.LEAGUEPEDIA || 'https://lol.fandom.com/wiki/Special:CargoExport'}?${qs}`, { headers: { 'user-agent': 'Premade/1.0 (https://github.com/Rayn16/Premade)' } })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const rows = Array.isArray(j) ? j.filter((x) => x && x.Player != null) : null; // a name like 1116 comes as a number
    for (const x of rows || []) for (const id of riotIds(x.SoloqueueIds)) this.sql.exec('INSERT OR IGNORE INTO proids VALUES (?, ?, ?)', id, String(x.Player).slice(0, 40), String(x.Team || '').slice(0, 40));
    if (rows && rows.length >= 100 && s.off < 4900) s.off += 100;
    else {
      if (rows) this.sql.exec('DELETE FROM pros WHERE at < ?', Math.round(s.from / 1000) - 14 * DAY);
      Object.assign(s, { at: now, off: 0, ok: !!rows });
    }
    this.put('lp', s);
  }
}
