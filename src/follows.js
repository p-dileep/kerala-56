'use strict';
// Who follows whom (registered players only). One-way, no approval, as on lichess: A follows B; when B also
// follows A the two are friends. Used to show a player which of the people they follow are online and where.
// Store: Supabase table `follows` (SQL in docs/claude-plans/2026-12-15_follow-and-friends.md) when SUPABASE_URL
// is set, else a JSON file (local server), else memory only (file '' = the tests).
// With Supabase and no such table yet the feature is simply off (available() false); it is tried again every
// few minutes, so creating the table switches it on without a restart.
const fs = require('fs');
const path = require('path');

const MAX_FOLLOWS = 200, REREAD_MS = 60 * 1000, RETRY_MS = 5 * 60 * 1000;

function supabaseRemote(url, key) {
  const rest = async (q, opts = {}) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    try {
      return await fetch(`${url}/rest/v1/follows${q}`, {
        ...opts, signal: ctrl.signal,
        headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(opts.headers || {}) }
      });
    } finally { clearTimeout(t); }
  };
  return {
    async all() { const r = await rest('?select=follower,followed'); if (!r.ok) throw new Error(`follows ${r.status}`); return r.json(); },
    async add(follower, followed) {
      const r = await rest('?on_conflict=follower,followed', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ follower, followed }) });
      if (!r.ok) throw new Error(`follows add ${r.status}`);
    },
    async remove(follower, followed) {
      const r = await rest(`?follower=eq.${follower}&followed=eq.${followed}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      if (!r.ok) throw new Error(`follows remove ${r.status}`);
    }
  };
}

// remote: the shared store (Supabase, or a fake in the tests); without one, `file` or memory.
function makeFollows({ url = '', key = '', file = '', remote = null, retryMs = RETRY_MS } = {}) {
  remote = remote || (url ? supabaseRemote(url, key) : null);
  const out = new Map(), inn = new Map();   // follower -> Set(followed), followed -> Set(follower)
  let ok = !remote, readAt = 0;
  const put = (a, b) => { (out.get(a) || out.set(a, new Set()).get(a)).add(b); (inn.get(b) || inn.set(b, new Set()).get(b)).add(a); };
  const drop = (a, b) => { if (out.has(a)) out.get(a).delete(b); if (inn.has(b)) inn.get(b).delete(a); };
  const fill = (rows) => { out.clear(); inn.clear(); rows.forEach((r) => put(Number(r.follower), Number(r.followed))); };
  const save = () => {
    if (!file) return;
    const rows = []; out.forEach((set, a) => set.forEach((b) => rows.push({ follower: a, followed: b })));
    fs.promises.mkdir(path.dirname(file), { recursive: true }).then(() => fs.promises.writeFile(file, JSON.stringify(rows))).catch((e) => console.error('follows save', e.message));
  };
  async function read() {
    readAt = Date.now();
    try { fill(await remote.all()); ok = true; } catch (e) { if (ok) console.error('follows off:', e.message); ok = false; }
  }
  let loaded;
  if (remote) {
    loaded = read();
    setInterval(() => { if (!ok) read(); }, retryMs).unref();
  } else {
    try { if (file && fs.existsSync(file)) fill(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch (e) { console.error('follows file', e.message); }
    loaded = Promise.resolve();
  }
  const isFollowing = (a, b) => !!(out.get(a) && out.get(a).has(b));
  // follow (on) or unfollow; `exists(id)` says whether an id is a registered player
  async function set(a, b, on, exists = () => true) {
    if (!ok) return { err: 'Following is not available right now.' };
    if (!Number.isInteger(a) || !Number.isInteger(b) || a === b || !exists(b)) return { err: 'No such player.' };
    if (on === isFollowing(a, b)) return { ok: true };
    if (on && out.get(a) && out.get(a).size >= MAX_FOLLOWS) return { err: `You can follow at most ${MAX_FOLLOWS} players.` };
    if (remote) {
      try { await (on ? remote.add(a, b) : remote.remove(a, b)); } catch (e) { console.error(e.message); return { err: 'Following is not available right now.' }; }
    }
    (on ? put : drop)(a, b);
    save();
    return { ok: true };
  }
  return {
    loaded, set, isFollowing,
    available: () => ok,
    following: (a) => [...(out.get(a) || [])],
    followers: (b) => [...(inn.get(b) || [])],
    // with a shared store the other server may have written since: re-read at most once a minute
    refresh: () => (remote && ok && Date.now() - readAt > REREAD_MS ? read() : Promise.resolve())
  };
}

module.exports = { makeFollows, MAX_FOLLOWS };
