'use strict';
// Player accounts: a name + PIN, kept so a player's record (rating, hands, matches) follows them across devices.
// Not a strict login: no email, no recovery (the owner resets a forgotten PIN in the table editor).
// Store: Supabase table `players` (see docs/claude-plans/2026-11-20_site-logins.md) when SUPABASE_URL is set,
// else a JSON file (local server), else memory only (file '' = the socket test).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const STATS = ['rating', 'hands', 'hands_won', 'bids', 'bids_made', 'matches', 'matches_won'];
// Elo per hand (docs/claude-plans/2026-11-20_player-rating-redesign.md, changed by
// 2026-12-21_rating-by-difficulty.md): everyone starts at 1000, bots and guests count at 1000 and never move.
// The side that takes the chips wins. Step 24 for a player's first 30 rated hands, then 12; weight 1 for a bid
// under 40, 1.5 from 40, 2 from 48, 3.5 for 56; a doubled hand counts 1.5 times, a redoubled one 4 times.
// A contract is not a coin toss: between equal teams the bidding side is expected to make it MAKE_RATE of the
// time, so making a bid earns a little less than defeating one. The rates follow the hand log (who holds the
// bid, human or bot; whether the bidding team plays the first card) but at about a third of the logged gap from
// 50%, so a failed bid costs at most about 1.4 times what a made one earns (1.25 times for a human bid with the
// first card). The seat that holds the bid moves BIDDER times its team.
const BASE = 1000, STEP_NEW = 24, STEP = 12, NEW_HANDS = 30, BIDDER = 1.25;
const MAKE_RATE = { human: { opens: 0.555, not: 0.527, unknown: 0.541 }, bot: { opens: 0.58, not: 0.565, unknown: 0.575 } };
const doubleOf = (mult) => (mult >= 4 ? 4 : mult >= 2 ? 1.5 : 1);
const weightOf = (value) => (value >= 56 ? 3.5 : value >= 48 ? 2 : value >= 40 ? 1.5 : 1);
// rating change for one hand: hands = the player's rated hands before this one, own/opp = the two sides' averages.
// ctx (absent = a plain 50/50 hand): { side: 'bid' | 'def' (the player's side), human (a human holds the bid),
// opens (the bidding team plays the first card; undefined = not known), bidder (this player holds the bid),
// mult (the contract's 1 / 2 doubled / 4 redoubled) }
function handDelta(hands, own, opp, won, value, ctx = null) {
  let shift = 0;
  if (ctx) {
    const p = MAKE_RATE[ctx.human ? 'human' : 'bot'][ctx.opens === undefined ? 'unknown' : ctx.opens ? 'opens' : 'not'];
    shift = 400 * Math.log10(p / (1 - p)) * (ctx.side === 'bid' ? 1 : -1);
  }
  const expect = 1 / (1 + 10 ** ((opp - own - shift) / 400));
  return (hands < NEW_HANDS ? STEP_NEW : STEP) * weightOf(value) * doubleOf(ctx ? ctx.mult : 1) * (ctx && ctx.bidder ? BIDDER : 1) * ((won ? 1 : 0) - expect);
}
const LOCK_FAILS = 5, LOCK_MS = 15 * 60 * 1000;
// Leaderboard: a rating is provisional (shown with a "?", not ranked) until NEW_HANDS rated hands;
// "active" = seen in the last ACTIVE_DAYS days. At most BOARD_MAX rows per list.
const ACTIVE_DAYS = 30, BOARD_MAX = 200, BOARD_REREAD_MS = 60 * 1000;

const nameKey = (n) => String(n || '').trim().replace(/\s+/g, ' ').toLowerCase();

function scryptHash(pin, salt = crypto.randomBytes(16)) {
  return new Promise((ok, bad) => crypto.scrypt(String(pin), salt, 32, (err, key) =>
    (err ? bad(err) : ok(`s1$${salt.toString('base64')}$${key.toString('base64')}`))));
}
async function pinMatches(pin, stored) {
  const [, salt, hash] = String(stored || '').split('$');
  if (!salt || !hash) return false;
  const again = (await scryptHash(pin, Buffer.from(salt, 'base64'))).split('$')[2];
  return crypto.timingSafeEqual(Buffer.from(again), Buffer.from(hash));
}

// The shared store when more than one server keeps accounts (play56.in and the Render copy): Supabase table `players`.
function supabaseRemote(url, key) {
  const rest = async (q, opts = {}) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    try {
      return await fetch(`${url}/rest/v1/players${q}`, {
        ...opts, signal: ctrl.signal,
        headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(opts.headers || {}) }
      });
    } finally { clearTimeout(t); }
  };
  const rows = async (q) => { const r = await rest(q); if (!r.ok) throw new Error(`players ${r.status}`); return r.json(); };
  return {
    all: () => rows('?select=*'),
    keys: () => rows('?select=id,name_key'),
    one: async (col, val) => (await rows(`?${col}=eq.${encodeURIComponent(val)}&select=*`))[0] || null,
    async insert(rec) {
      const r = await rest('', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(rec) });
      if (r.status === 409) return { conflict: true };
      if (!r.ok) throw new Error(`players insert ${r.status}`);
      return { row: (await r.json())[0] };
    },
    async patch(id, body) {
      const r = await rest(`?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(`players save ${r.status}`);
    }
  };
}

// remote: the shared store (Supabase, or a fake in the tests); without one, `file` (local server) or memory.
// With a remote this server's copy is only a cache: unknown names are looked up, a player's record is
// re-read when they sign in or reconnect, and the list of registered names is re-read every few minutes.
// bots: { name: starting record } gives each named bot a record of its own (rated like a player, no sign-in).
function makeAccounts({ url = '', key = '', file = '', secret = '', reserved = [], bots = null, remote = null, namesEveryMs = 5 * 60 * 1000 } = {}) {
  remote = remote || (url ? supabaseRemote(url, key) : null);
  const byId = new Map(), byKey = new Map();
  const heldKeys = new Set();   // names registered elsewhere that this server has not loaded yet
  const fails = new Map();      // name_key -> { n, until }
  const reservedKeys = new Set(reserved.map(nameKey));
  const hmacKey = secret || (key ? crypto.createHash('sha256').update('play56-login:' + key).digest() : crypto.randomBytes(32));
  let ready = false;
  const botKeys = new Set(Object.keys(bots || {}).map(nameKey));
  const isBot = (rec) => botKeys.has(rec.name_key);

  // a row from the store: update the cached record in place (callers may hold it), or add it
  const keep = (row) => {
    const rec = byId.has(row.id) ? Object.assign(byId.get(row.id), row) : row;
    byId.set(rec.id, rec); byKey.set(rec.name_key, rec); heldKeys.delete(rec.name_key);
    return rec;
  };
  const saveFile = () => {
    if (!file) return;
    fs.mkdir(path.dirname(file), { recursive: true }, () =>
      fs.writeFile(file, JSON.stringify([...byId.values()], null, 1), () => {}));
  };
  const fetchOne = (col, val) => (remote ? remote.one(col, val).then((row) => (row ? keep(row) : null)).catch(() => null) : Promise.resolve(null));
  const loadNames = () => remote.keys().then((ks) => ks.forEach((x) => { if (!byKey.has(x.name_key)) heldKeys.add(x.name_key); })).catch(() => {});

  async function load() {
    try {
      if (remote) (await remote.all()).forEach(keep);
      else if (file && fs.existsSync(file)) JSON.parse(fs.readFileSync(file, 'utf8')).forEach(keep);
      ready = true;
      await addBots();
      if (remote) setInterval(loadNames, namesEveryMs).unref();
    } catch (err) {
      console.error('accounts unavailable:', err.message);
      setTimeout(load, 60 * 1000).unref();
    }
  }
  // a record for each named bot that has none yet (pin_hash 'bot' matches no PIN, so nobody can sign in as one)
  async function addBots() {
    for (const [name, start] of Object.entries(bots || {})) {
      const k = nameKey(name);
      if (byKey.has(k)) continue;
      const rec = { name, name_key: k, pin_hash: 'bot', rating: BASE, hands: 0, hands_won: 0, bids: 0, bids_made: 0, matches: 0, matches_won: 0, ...start };
      if (remote) {
        const r = await remote.insert(rec).catch(() => null);
        if (r && r.row) keep(r.row); else if (r && r.conflict) await fetchOne('name_key', k);   // the other server added it
      } else {
        rec.id = byId.size ? Math.max(...byId.keys()) + 1 : 1;
        rec.created_at = new Date().toISOString();
        keep(rec);
      }
    }
    if (!remote && bots) saveFile();
  }
  const botId = (name) => { const rec = botKeys.has(nameKey(name)) && byKey.get(nameKey(name)); return rec ? rec.id : null; };
  const loaded = load();

  const sign = (rec) => `${rec.id}.${crypto.createHmac('sha256', hmacKey).update(`${rec.id}.${rec.pin_hash}`).digest('base64url').slice(0, 32)}`;
  const publicView = (rec) => ({ id: rec.id, name: rec.name, avatar: rec.avatar || '', ...Object.fromEntries(STATS.map((s) => [s, s === 'rating' ? Math.round(rec[s]) : rec[s]])), provisional: rec.hands < NEW_HANDS, ...(isBot(rec) ? { bot: true } : {}) });

  function checkName(name) {
    const n = String(name || '').replace(/[<>]/g, '').trim().replace(/\s+/g, ' ');
    if (n.length < 2 || n.length > 18) return { err: 'A player name needs 2 to 18 letters.' };
    if (reservedKeys.has(nameKey(n)) || /^(guest|player \d+|seat \d+|bot( \d+)?|any bot)$/i.test(n)) return { err: 'That name cannot be registered.' };
    return { name: n };
  }

  // name + PIN -> account (new or existing). Returns { account, session } or { err }.
  async function register(name, pin) {
    if (!ready) return { err: 'Sign-in is not available right now.' };
    const c = checkName(name);
    if (c.err) return c;
    if (!/^\d{4,8}$/.test(String(pin || ''))) return { err: 'The PIN must be 4 to 8 digits.' };
    const k = nameKey(c.name);
    const taken = { err: 'That name is already registered. Sign in instead.' };
    if (byKey.has(k)) return taken;
    const rec = { name: c.name, name_key: k, pin_hash: await scryptHash(pin), rating: BASE, hands: 0, hands_won: 0, bids: 0, bids_made: 0, matches: 0, matches_won: 0 };
    let out;
    if (remote) {
      const r = await remote.insert(rec).catch(() => null);
      if (!r) return { err: 'Sign-in is not available right now.' };
      if (r.conflict) { await fetchOne('name_key', k); return taken; }   // registered on the other server
      out = keep(r.row);
    } else {
      rec.id = byId.size ? Math.max(...byId.keys()) + 1 : 1;
      rec.created_at = new Date().toISOString();
      out = keep(rec);
      saveFile();
    }
    return { account: publicView(out), session: sign(out), id: out.id };
  }

  async function login(name, pin) {
    if (!ready) return { err: 'Sign-in is not available right now.' };
    const k = nameKey(name);
    const f = fails.get(k);
    if (f && f.until > Date.now()) return { err: 'Too many wrong PINs. Try again in 15 minutes.' };
    // a fresh copy from the store: the other server (or the table editor) may have changed it, or created it
    let rec = byKey.get(k);
    if (remote) rec = (await fetchOne(rec ? 'id' : 'name_key', rec ? rec.id : k)) || rec;
    if (!rec || isBot(rec) || !(await pinMatches(pin, rec.pin_hash))) {
      const n = (f && !(f.until && f.until <= Date.now()) ? f.n : 0) + 1;   // a lock that ran out starts a new count
      fails.set(k, { n, until: n >= LOCK_FAILS ? Date.now() + LOCK_MS : 0 });
      return { err: rec ? 'Wrong PIN.' : 'No player with that name. Register it first.' };
    }
    fails.delete(k);
    return { account: publicView(rec), session: sign(rec), id: rec.id };
  }

  // signed session token -> account id, or null
  function resume(session) {
    const id = Number(String(session || '').split('.')[0]);
    const rec = byId.get(id);
    if (!rec) return null;
    const a = Buffer.from(sign(rec)), b = Buffer.from(String(session));
    return a.length === b.length && crypto.timingSafeEqual(a, b) ? rec.id : null;
  }

  // Re-read one player's record from the store (on a reconnect: they may have played on the other server since).
  // Resolves to the public view, or null when there is no store or nothing could be read.
  const refresh = (id) => fetchOne('id', id).then((rec) => (rec ? publicView(rec) : null));

  // A player's picture (an id from public/avatars.js, checked by the caller). Kept on the record; with the
  // shared store it is written to the players.avatar column. Until that column exists the write fails: the
  // picture then lives in this server's memory and the player's browser sends it again at each sign-in.
  // After a failed write the store is left alone for ten minutes.
  let avatarOffUntil = 0;
  function setAvatar(id, avatar) {
    const rec = byId.get(id);
    if (!rec) return null;
    if ((rec.avatar || '') === avatar) return publicView(rec);
    rec.avatar = avatar;
    if (!remote) saveFile();
    else if (Date.now() > avatarOffUntil) remote.patch(id, { avatar }).catch(() => { avatarOffUntil = Date.now() + 10 * 60 * 1000; });
    return publicView(rec);
  }

  function save(rec) {
    rec.last_seen = new Date().toISOString();
    if (remote) remote.patch(rec.id, Object.fromEntries([...STATS, 'last_seen'].map((s) => [s, rec[s]]))).catch((err) => console.error(err.message));
    else saveFile();
  }

  // One finished hand. seats: [{ pid|null, human }] by seat index (human: a person sits there, registered or
  // guest), team = seat % 2; result as in engine.settle; opener = the seat that plays the first card of the
  // hand (undefined = not known). Returns the ids whose records changed.
  function recordHand(seats, result, matchWinner = null, opener = undefined) {
    if (!result || result.void || result.receiver == null) return [];
    const rating = (s) => (s.pid && byId.has(s.pid) ? byId.get(s.pid).rating : BASE);
    const teamAvg = (t) => { const xs = seats.filter((s, i) => i % 2 === t).map(rating); return xs.reduce((a, b) => a + b, 0) / xs.length; };
    const avg = [teamAvg(0), teamAvg(1)];
    const c = result.contract, value = c && c.value;
    const bid = c && Number.isInteger(c.seat) && seats[c.seat] ? { team: c.seat % 2, human: !!(seats[c.seat].pid || seats[c.seat].human), opens: Number.isInteger(opener) ? opener % 2 === c.seat % 2 : undefined } : null;
    const changed = [];
    seats.forEach((s, i) => {
      const rec = s.pid && byId.get(s.pid);
      if (!rec) return;
      const t = i % 2, won = result.receiver === t;
      rec.rating += handDelta(rec.hands, avg[t], avg[1 - t], won, value, bid && { side: t === bid.team ? 'bid' : 'def', human: bid.human, opens: bid.opens, bidder: c.seat === i, mult: c.mult });
      rec.hands++;
      if (won) rec.hands_won++;
      if (result.contract && result.contract.seat === i) { rec.bids++; if (result.made) rec.bids_made++; }
      if (matchWinner !== null) { rec.matches++; if (matchWinner === t) rec.matches_won++; }
      save(rec);
      changed.push(rec.id);
    });
    return changed;
  }

  // Leaderboard: { ranked, fresh }, each sorted by rating. ranked = NEW_HANDS hands or more; fresh = fewer
  // (provisional, not ranked). Players with no rated hand are left out. With a shared store the records
  // are re-read first (at most once a minute), since the other server may have rated hands since.
  let boardReadAt = 0;
  async function board(now = Date.now()) {
    if (remote && ready && now - boardReadAt > BOARD_REREAD_MS) {
      boardReadAt = now;
      await remote.all().then((rows) => rows.forEach(keep)).catch(() => {});
    }
    const row = (rec) => ({ id: rec.id, name: rec.name, avatar: rec.avatar || '', rating: Math.round(rec.rating), hands: rec.hands, hands_won: rec.hands_won, ...(isBot(rec) ? { bot: true } : {}),
      active: isBot(rec) || !!rec.last_seen && now - Date.parse(rec.last_seen) < ACTIVE_DAYS * 24 * 3600 * 1000 });
    const played = [...byId.values()].filter((rec) => rec.hands > 0).sort((a, b) => b.rating - a.rating || b.hands - a.hands || a.id - b.id);
    return {
      ranked: played.filter((rec) => rec.hands >= NEW_HANDS).slice(0, BOARD_MAX).map(row),
      fresh: played.filter((rec) => rec.hands < NEW_HANDS).slice(0, BOARD_MAX).map(row),
      minHands: NEW_HANDS, activeDays: ACTIVE_DAYS
    };
  }

  // Find players by name for the follow search: names that start with the text first, then names that contain
  // it; at least 2 characters, at most `limit` rows. Only what this server has loaded (see `remote` above).
  function search(q, limit = 10) {
    const k = nameKey(q);
    if (k.length < 2) return [];
    const hit = [...byId.values()].filter((rec) => rec.name_key.includes(k) && !isBot(rec));
    hit.sort((a, b) => (b.name_key.startsWith(k) - a.name_key.startsWith(k)) || a.name_key.localeCompare(b.name_key));
    return hit.slice(0, limit).map((rec) => ({ id: rec.id, name: rec.name, avatar: rec.avatar || '', rating: Math.round(rec.rating), provisional: rec.hands < NEW_HANDS }));
  }

  // A player's public card: the record, when they registered, and their place among the ranked players
  // (NEW_HANDS rated hands or more), or no rank yet.
  function profile(id) {
    const rec = byId.get(id);
    if (!rec) return null;
    const ranked = [...byId.values()].filter((r) => r.hands >= NEW_HANDS && (isBot(rec) || !isBot(r))).sort((a, b) => b.rating - a.rating || b.hands - a.hands || a.id - b.id);
    const at = ranked.indexOf(rec);
    return { ...publicView(rec), since: rec.created_at || null, rank: at < 0 ? null : at + 1, ranked: ranked.length, minHands: NEW_HANDS };
  }

  return {
    loaded, register, login, resume, refresh, recordHand, checkName, board, search, profile, setAvatar, botId,
    ready: () => ready,
    isHeld: (name) => byKey.has(nameKey(name)) || heldKeys.has(nameKey(name)),
    get: (id) => (byId.has(id) ? publicView(byId.get(id)) : null)
  };
}

module.exports = { makeAccounts, nameKey, handDelta, BASE, NEW_HANDS };
