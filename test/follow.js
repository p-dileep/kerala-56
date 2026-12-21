'use strict';
// Follows: the store (unit), then search, follow and "who is online and where" over real sockets.
const assert = require('assert');
const { makeFollows, MAX_FOLLOWS } = require('../src/follows');

(async () => {
  { // the store: one-way follows, friends when both follow, limits
    const f = makeFollows();
    await f.loaded;
    assert.equal(f.available(), true);
    assert.deepEqual(await f.set(1, 2, true), { ok: true });
    assert.deepEqual(await f.set(1, 2, true), { ok: true });                    // twice is fine
    assert.equal(f.isFollowing(1, 2), true); assert.equal(f.isFollowing(2, 1), false);
    assert.deepEqual(f.following(1), [2]); assert.deepEqual(f.followers(2), [1]);
    assert.ok((await f.set(1, 1, true)).err);                                   // not yourself
    assert.ok((await f.set(1, 9, true, (id) => id < 5)).err);                   // not an unknown player
    assert.ok((await f.set(1, '2', true)).err);
    await f.set(1, 2, false);
    assert.deepEqual(f.following(1), []); assert.deepEqual(f.followers(2), []);
    for (let i = 2; i < 2 + MAX_FOLLOWS; i++) await f.set(1, i, true);
    assert.ok((await f.set(1, 999, true)).err);                                 // at most MAX_FOLLOWS
  }
  { // a shared store whose table does not exist yet: the feature is off, and comes on by itself once it does
    let rows = null;
    const remote = { all: async () => { if (!rows) throw new Error('follows 404'); return rows; }, add: async (a, b) => { rows.push({ follower: a, followed: b }); }, remove: async () => {} };
    const quiet = console.error; console.error = () => {};
    const f = makeFollows({ remote, retryMs: 20 });
    await f.loaded;
    console.error = quiet;
    assert.equal(f.available(), false);
    assert.ok((await f.set(1, 2, true)).err);
    rows = [{ follower: 3, followed: 4 }];
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(f.available(), true);
    assert.equal(f.isFollowing(3, 4), true);
    await f.set(1, 2, true);
    assert.equal(rows.length, 2);
  }
  console.log('follow store passed');

  // over the server
  process.env.PORT = 0; process.env.PLAYERS_FILE = 'off';
  process.env.HAND_LOG = require('path').join(require('os').tmpdir(), `g56_follow_test_${process.pid}.jsonl`);
  process.env.BOT_DELAY_MS = 5; process.env.BOT_BID_DELAY_MS = 5; process.env.TRICK_PAUSE_MS = 5;
  const { server } = require('../src/server');
  const { io } = require('socket.io-client');
  const fail = (m) => { console.error('follow socket:', m); process.exit(1); };
  setTimeout(() => fail('timeout'), 20000).unref();
  server.listen(0, async () => {
    const url = `http://localhost:${server.address().port}`;
    const once = (x, ev) => new Promise((ok) => x.once(ev, ok));
    const within = (x, ev, ms = 300) => new Promise((ok) => { const t = setTimeout(() => { x.off(ev, h); ok('none'); }, ms); const h = (p) => { clearTimeout(t); ok(p); }; x.once(ev, h); });
    const player = async (name) => {
      const x = io(url, { transports: ['websocket'] });
      x.on('connect', () => x.emit('hello', {}));
      assert.equal(await once(x, 'follows'), true);
      x.emit('register', { name, pin: '1234' });
      x.me = (await once(x, 'login')).account;
      return x;
    };
    try {
      const a = await player('Fol Anu'), b = await player('Fol Biju'), c = await player('Fol Chinna');
      const guest = io(url, { transports: ['websocket'] }); guest.on('connect', () => guest.emit('hello', {}));
      await once(guest, 'follows');

      // search: by part of a name, never yourself, nothing for a guest or for one letter
      a.emit('findPlayers', { q: 'fol' });
      let found = await once(a, 'players');
      assert.deepEqual(found.list.map((p) => p.name).sort(), ['Fol Biju', 'Fol Chinna']);
      assert.deepEqual(Object.keys(found.list[0]).sort(), ['avatar', 'following', 'followsMe', 'id', 'name', 'provisional', 'rating']);
      guest.emit('findPlayers', { q: 'fol' }); assert.equal(await within(guest, 'players'), 'none');
      await new Promise((r) => setTimeout(r, 300));
      a.emit('findPlayers', { q: 'f' }); assert.deepEqual((await once(a, 'players')).list, []);
      guest.emit('follow', { id: b.me.id, on: true }); assert.equal(await once(guest, 'errorMsg'), 'Sign in to follow players.');

      // A follows B: B is online in the lobby; B is told nothing about A's whereabouts (B does not follow A)
      a.emit('follow', { id: b.me.id, on: true });
      let la = await once(a, 'following');
      assert.equal(la.list.length, 1);
      assert.deepEqual({ name: la.list[0].name, friend: la.list[0].friend, online: la.list[0].online, where: la.list[0].where }, { name: 'Fol Biju', friend: false, online: true, where: 'lobby' });
      b.emit('following'); const lb0 = await once(b, 'following');
      assert.deepEqual(lb0.list, []); assert.equal(lb0.followers, 1);

      // B starts a private table: A sees "a private table" but not its code
      const made = once(b, 'room');
      b.emit('createRoom', { name: 'Fol Biju', players: 6, team: 0 });
      la = await once(a, 'following');
      assert.equal(la.list[0].where, 'private'); assert.equal(la.list[0].code, null); assert.equal(la.list[0].free, 0);
      const bRoom = await made;

      // B follows A back: friends, and now A gets the code and the free seats
      await new Promise((r) => setTimeout(r, 350));
      b.emit('follow', { id: a.me.id, on: true });
      la = await once(a, 'following');
      assert.equal(la.list[0].friend, true); assert.equal(la.list[0].code, bRoom.code); assert.equal(la.list[0].free, 5); assert.equal(la.list[0].seated, true);

      // A watches that table without taking a seat
      const seen = once(a, 'room');
      a.emit('joinRoom', { code: bRoom.code, name: 'Fol Anu', watch: true });
      const ar = await seen;
      assert.equal(ar.mySeat, null); assert.ok(ar.watchers.includes('Fol Anu'));
      a.emit('leave');

      // B moves to a public table: any follower may see where, C (follows B, not followed back) included
      c.emit('follow', { id: b.me.id, on: true }); await once(c, 'following');
      b.emit('leave'); await once(c, 'following');
      b.emit('joinRoom', { code: 'TABLE6', name: 'Fol Biju', team: 0 });
      let lc = await once(c, 'following');
      while (lc.list[0].where !== 'public') lc = await once(c, 'following');
      assert.equal(lc.list[0].code, 'TABLE6'); assert.equal(lc.list[0].friend, false); assert.equal(lc.list[0].seated, true);

      // B goes offline: followers hear of it
      const gone = once(c, 'following'); b.close();
      let off = await gone; while (off.list[0].online) off = await once(c, 'following');
      assert.equal(off.list[0].online, false); assert.equal(off.list[0].code, undefined);

      // profile card: anyone may look; who follows whom only for a signed-in viewer; whereabouts only for a follower
      c.emit('profile', { id: a.me.id });
      let pf = await once(c, 'profile');
      assert.deepEqual([pf.name, pf.hands, pf.rank, pf.provisional, pf.canFollow, pf.following, pf.presence], ['Fol Anu', 0, null, true, true, false, null]);
      assert.ok(!('pin_hash' in pf) && !('name_key' in pf) && pf.since);
      await new Promise((r) => setTimeout(r, 300));
      c.emit('profile', { id: b.me.id }); pf = await once(c, 'profile');
      assert.equal(pf.following, true); assert.equal(pf.presence.online, false);
      guest.emit('profile', { id: a.me.id }); pf = await once(guest, 'profile');
      assert.deepEqual([pf.canFollow, pf.following, pf.followsMe, pf.presence], [false, false, false, null]);
      await new Promise((r) => setTimeout(r, 300));
      guest.emit('profile', { id: 99999 }); assert.equal(await once(guest, 'errorMsg'), 'No such player.');

      // pictures: an id from public/avatars.js or nothing; on the account for a player, on the seat for a guest
      await new Promise((r) => setTimeout(r, 450));
      a.emit('avatar', { id: 'tiger' });
      assert.equal((await once(a, 'account')).avatar, 'tiger');
      await new Promise((r) => setTimeout(r, 450));
      c.emit('profile', { id: a.me.id }); assert.equal((await once(c, 'profile')).avatar, 'tiger');
      a.emit('avatar', { id: '<img src=x>' });
      assert.equal((await once(a, 'account')).avatar, '');
      guest.emit('avatar', { id: 'owl' }); assert.equal(await once(guest, 'avatar'), 'owl');
      const sat = once(guest, 'room');
      guest.emit('joinRoom', { code: 'TABLE8', name: 'Gus', team: 0 });
      const gr = await sat, mine = gr.seats[gr.mySeat];
      assert.deepEqual([mine.name, mine.pid, mine.avatar], ['Gus', null, 'owl']);
      await new Promise((r) => setTimeout(r, 450));
      const again = once(guest, 'room');
      guest.emit('avatar', { id: 'lamp' });
      assert.equal((await again).seats[gr.mySeat].avatar, 'lamp');

      // unfollow
      await new Promise((r) => setTimeout(r, 350));
      c.emit('follow', { id: b.me.id, on: false });
      assert.deepEqual(await once(c, 'followed'), { id: b.me.id, on: false });
      console.log('follow socket passed');
      process.exit(0);
    } catch (e) { fail(e.stack || e.message); }
  });
})().catch((e) => { console.error(e); process.exit(1); });
