// Sword of the Three Lands: co-op lobbies.
//   Directory (one object): lists public lobbies, finds private ones by name + password.
//   Lobby (one object a room): relays JSON between up to three heroes; slot 1 hosts, and the room closes when the host goes.
// Routes: GET /lobbies, POST /lobbies {name, pw, public, seed, settings, v}, POST /join {name, pw}, GET /lobby/:id (WebSocket).
import { DurableObject } from 'cloudflare:workers';

const ORIGINS = [/^https:\/\/([a-z0-9-]+\.)?sword-of-the-three-lands\.pages\.dev$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const MAX = 3;                 // heroes a room
const TTL = 3 * 60 * 1000;     // a room the host stopped beating for is gone
const BEAT = 60 * 1000;
const MSG = 16384;             // bytes a message

const okOrigin = (o) => !o || ORIGINS.some((r) => r.test(o));
function cors(req) {
  const o = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.some((r) => r.test(o)) ? o : 'https://sword-of-the-three-lands.pages.dev',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}
const json = (req, body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(req) } });
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const clean = (s, n) => String(s ?? '').replace(/[^A-Za-z0-9 _.'!?-]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const settingsOf = (s) => ({ shared: !!s?.shared, master: !!s?.master });

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
    const url = new URL(req.url), p = url.pathname;
    const dir = env.DIRECTORY.get(env.DIRECTORY.idFromName('main'));
    try {
      if (p === '/') return json(req, { ok: true });
      if (p === '/lobbies' && req.method === 'GET') return json(req, { lobbies: await dir.list() });
      if (p === '/lobbies' && req.method === 'POST') {
        const b = await req.json().catch(() => ({}));
        const name = clean(b.name, 20), pub = !!b.public, pw = String(b.pw ?? '').slice(0, 32);
        if (name.length < 2) return json(req, { error: 'Name the lobby' }, 400);
        if (!pub && !pw) return json(req, { error: 'A private lobby needs a password' }, 400);
        const r = await dir.create({ name, pw, pub, settings: settingsOf(b.settings), v: b.v | 0 });
        if (r.error) return json(req, r, 409);
        const token = hex(16);
        await env.LOBBY.get(env.LOBBY.idFromName(r.id)).init({ id: r.id, token, name, public: pub, seed: b.seed | 0, settings: settingsOf(b.settings), v: b.v | 0 });
        return json(req, { id: r.id, token, name });
      }
      if (p === '/join' && req.method === 'POST') {
        const b = await req.json().catch(() => ({}));
        const r = await dir.resolve({ name: clean(b.name, 20), pw: String(b.pw ?? '').slice(0, 32) });
        return json(req, r, r.error ? 404 : 200);
      }
      const m = p.match(/^\/lobby\/([0-9a-f]{24})$/);
      if (m) {
        if (req.headers.get('Upgrade') !== 'websocket') return json(req, { error: 'WebSocket only' }, 426);
        if (!okOrigin(req.headers.get('Origin'))) return new Response('origin', { status: 403 });
        return env.LOBBY.get(env.LOBBY.idFromName(m[1])).fetch(req);
      }
      return json(req, { error: 'not found' }, 404);
    } catch (e) {
      return json(req, { error: 'server error' }, 500);
    }
  },
};

export class Directory extends DurableObject {
  async load() {
    if (!this.rooms) this.rooms = (await this.ctx.storage.get('rooms')) || {};
    const now = Date.now();
    for (const [id, r] of Object.entries(this.rooms)) if (now - r.seen > TTL) delete this.rooms[id];
    return this.rooms;
  }
  save() { return this.ctx.storage.put('rooms', this.rooms); }
  async list() {
    await this.load();
    return Object.values(this.rooms).filter((r) => r.public && r.players >= 1).map((r) => ({ id: r.id, name: r.name, players: r.players, max: MAX, settings: r.settings, v: r.v }));
  }
  async create({ name, pw, pub, settings, v }) {
    await this.load();
    const key = name.toLowerCase();
    if (Object.values(this.rooms).some((r) => r.key === key)) return { error: 'That name is taken' };
    if (Object.keys(this.rooms).length >= 300) return { error: 'Too many lobbies open, try again soon' };
    const id = hex(12), salt = hex(8);
    this.rooms[id] = { id, key, name, public: pub, salt, pw: pub ? '' : await sha(salt + pw), settings, v, players: 0, seen: Date.now() };
    await this.save();
    return { id };
  }
  async resolve({ name, pw }) {
    await this.load();
    const r = Object.values(this.rooms).find((x) => x.key === name.toLowerCase());
    if (!r || r.players < 1) return { error: 'No lobby by that name' };
    if (!r.public && (await sha(r.salt + pw)) !== r.pw) return { error: 'Wrong password' };
    if (r.players >= MAX) return { error: 'That lobby is full' };
    return { id: r.id, name: r.name, players: r.players, settings: r.settings, v: r.v };
  }
  async touch(id, patch) {
    await this.load();
    const r = this.rooms[id];
    if (!r) return false;
    Object.assign(r, patch, { seen: Date.now() });
    await this.save();
    return true;
  }
  async remove(id) {
    await this.load();
    delete this.rooms[id];
    await this.save();
  }
}

export class Lobby extends DurableObject {
  dir() { return this.env.DIRECTORY.get(this.env.DIRECTORY.idFromName('main')); }
  socks(except) { return this.ctx.getWebSockets().filter((w) => w !== except && w.readyState === 1); }
  slotOf(w) { return w.deserializeAttachment()?.slot; }
  async init(meta) {
    await this.ctx.storage.put('meta', meta);
    await this.ctx.storage.setAlarm(Date.now() + BEAT * 2);   // the host has two minutes to arrive
  }
  async fetch(req) {
    const meta = await this.ctx.storage.get('meta');
    if (!meta) return new Response('no lobby', { status: 404 });
    const token = new URL(req.url).searchParams.get('token');
    const taken = new Set(this.socks().map((w) => this.slotOf(w)));
    let slot;
    if (token) {
      if (token !== meta.token || taken.has(1)) return new Response('forbidden', { status: 403 });
      slot = 1;
    } else {
      if (!taken.has(1)) return new Response('no host', { status: 409 });
      slot = [2, 3].find((s) => !taken.has(s));
      if (!slot) return new Response('full', { status: 409 });
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ slot });
    server.send(JSON.stringify({ t: 'hello', slot, peers: [...taken].filter(Boolean), name: meta.name, public: meta.public, seed: meta.seed, settings: meta.settings, v: meta.v }));
    this.cast({ t: 'join', slot }, server);
    await this.count();
    return new Response(null, { status: 101, webSocket: client });
  }
  cast(msg, except, to) {
    const s = typeof msg === 'string' ? msg : JSON.stringify(msg);
    for (const w of this.socks(except)) {
      if (to && this.slotOf(w) !== to) continue;
      try { w.send(s); } catch {}
    }
  }
  async count(except) {
    const meta = await this.ctx.storage.get('meta');
    if (meta) await this.dir().touch(meta.id, { players: this.socks(except).length, settings: meta.settings });
  }
  async webSocketMessage(ws, data) {
    if (typeof data !== 'string' || data.length > MSG) return;
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const slot = this.slotOf(ws);
    if (m.t === 'ping') { ws.send('{"t":"pong"}'); return; }
    if (m.t === 'kick' && slot === 1) {       // the host closes a slot
      for (const w of this.socks(ws)) if (this.slotOf(w) === m.slot) { try { w.send('{"t":"kicked"}'); w.close(4002, 'kicked'); } catch {} }
      return;
    }
    if (m.t === 'settings' && slot === 1) {
      const meta = await this.ctx.storage.get('meta');
      meta.settings = settingsOf(m.settings);
      await this.ctx.storage.put('meta', meta);
      await this.count();
    }
    m.from = slot;
    const to = m.to | 0;
    delete m.to;
    this.cast(m, ws, to || 0);
  }
  async webSocketClose(ws) { await this.gone(ws); }
  async webSocketError(ws) { await this.gone(ws); }
  async gone(ws) {
    const slot = this.slotOf(ws);
    try { ws.close(1000, 'bye'); } catch {}
    if (slot === 1) await this.shut(ws);
    else { this.cast({ t: 'left', slot }, ws); await this.count(ws); }
  }
  async shut(except) {
    const meta = await this.ctx.storage.get('meta');
    this.cast({ t: 'closed' }, except);
    for (const w of this.socks(except)) try { w.close(4000, 'host left'); } catch {}
    if (meta) await this.dir().remove(meta.id);
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
  async alarm() {
    const meta = await this.ctx.storage.get('meta');
    if (!meta) return;
    if (!this.socks().some((w) => this.slotOf(w) === 1)) { await this.shut(); return; }
    await this.count();
    await this.ctx.storage.setAlarm(Date.now() + BEAT);
  }
}
