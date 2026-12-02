'use strict';
// Throwables and stickers: the send checks (unit), then the server events over real sockets.
const assert = require('assert');
const { checkReaction, COOLDOWN_MS } = require('../src/react');
const REACTIONS = require('../public/reactions');

{ // checkReaction: who may send what, at whom, and how often
  const room = { seats: ['human', 'human', 'bot', 'empty', 'human', 'bot'].map((kind) => ({ kind })) };
  assert.equal(COOLDOWN_MS, 5000);
  assert.deepEqual(checkReaction(room, 0, 'throw', { to: 2, item: 'egg' }, 1000), { from: 0, to: 2, item: 'egg' });
  assert.equal(checkReaction(room, 0, 'throw', { to: 4, item: 'crown' }, 5999), null);     // cooldown, shared with stickers
  assert.deepEqual(checkReaction(room, 0, 'sticker', { id: 'ayyo' }, 6000), { from: 0, id: 'ayyo' });   // 5000 ms later: allowed
  assert.equal(checkReaction(room, -1, 'sticker', { id: 'ayyo' }, 9e9), null);             // watcher
  for (const to of [1, 3, 6, -1, '4', 2.5, undefined]) assert.equal(checkReaction(room, 1, 'throw', { to, item: 'egg' }, 9e9), null);   // self, empty, out of range, wrong type
  assert.deepEqual(checkReaction(room, 1, 'throw', { to: 5, item: 'egg' }, 9e9), { from: 1, to: 5, item: 'egg' });   // a bot is a fine target
  for (const item of ['__proto__', 'constructor', '', null, 'rock']) assert.equal(checkReaction(room, 4, 'throw', { to: 0, item }, 9e9), null);
  assert.equal(checkReaction(room, 4, 'sticker', { id: 'toString' }, 9e9), null);
  assert.equal(checkReaction(room, 4, 'throw', null, 9e9), null);
  assert.equal(checkReaction(room, 4, 'wave', { id: 'ayyo' }, 9e9), null);
  assert.equal(REACTIONS.throws.length, 12);
  assert.equal(REACTIONS.stickers.length, 11);
  for (const f of [...REACTIONS.throws.map((x) => x.id), ...Object.values(REACTIONS.fx)]) assert.ok(require('fs').existsSync(require('path').join(__dirname, '../public/rx', f + '.webp')), 'missing picture ' + f);
  console.log('react checks passed');
}

{ // over the server: two seated players and a watcher on one table
  process.env.PORT = 0; process.env.PLAYERS_FILE = 'off';
  process.env.HAND_LOG = require('path').join(require('os').tmpdir(), `g56_react_test_${process.pid}.jsonl`);
  process.env.BOT_DELAY_MS = 5; process.env.BOT_BID_DELAY_MS = 5; process.env.TRICK_PAUSE_MS = 5;
  const { server, rooms } = require('../src/server');
  const { io } = require('socket.io-client');
  const fail = (m) => { console.error('react socket:', m); process.exit(1); };
  setTimeout(() => fail('timeout'), 15000).unref();
  server.listen(0, async () => {
    const url = `http://localhost:${server.address().port}`;
    const sock = () => { const x = io(url, { transports: ['websocket'] }); x.last = null; x.on('room', (r) => (x.last = r)); x.on('connect', () => x.emit('hello', {})); return x; };
    const once = (x, ev) => new Promise((ok) => x.once(ev, ok));
    const until = async (x, test) => { while (!(x.last && test(x.last))) await once(x, 'room'); return x.last; };
    // resolves with the payload, or 'none' if nothing arrives within ms
    const within = (x, ev, ms = 300) => new Promise((ok) => { const t = setTimeout(() => { x.off(ev, h); ok('none'); }, ms); const h = (p) => { clearTimeout(t); ok(p); }; x.once(ev, h); });
    try {
      const a = sock(), b = sock(), w = sock();
      await Promise.all([once(a, 'token'), once(b, 'token'), once(w, 'token')]);
      a.emit('createRoom', { name: 'A', players: 6 });
      const ra = await until(a, (r) => r.mySeat !== null);
      b.emit('joinRoom', { code: ra.code, name: 'B' });
      const rb = await until(b, (r) => r.mySeat !== null);
      a.emit('start');
      await until(a, (r) => r.game);
      w.emit('joinRoom', { code: ra.code, name: 'W' });
      const rw = await until(w, (r) => r.code === ra.code);
      if (rw.mySeat !== null) fail('W should be a watcher');
      const r = await until(a, () => true);
      if (r.reactions !== true) fail('room payload should say reactions: true');
      const extra = Object.keys(r).filter((k) => /react/i.test(k) && k !== 'reactions');
      if (extra.length) fail('room payload carries reaction data: ' + extra);
      const room = rooms.get(ra.code), chatBefore = room.chat.length;

      const thrown = within(w, 'thrown', 2000);
      a.emit('throw', { to: rb.mySeat, item: 'tomato' });
      const t = await thrown;
      if (t === 'none' || t.from !== ra.mySeat || t.to !== rb.mySeat || t.item !== 'tomato') fail('watcher did not see the throw: ' + JSON.stringify(t));

      let s = within(w, 'stickered');
      a.emit('sticker', { id: 'kollam' });       // inside A's 5 s
      if ((await s) !== 'none') fail('cooldown not kept');
      s = within(a, 'stickered');
      w.emit('sticker', { id: 'ayyo' });         // a watcher cannot send
      if ((await s) !== 'none') fail('a watcher sent a sticker');
      s = within(a, 'stickered', 2000);
      b.emit('sticker', { id: 'cool' });
      const st = await s;
      if (st === 'none' || st.from !== rb.mySeat || st.id !== 'cool') fail('sticker not delivered: ' + JSON.stringify(st));
      if (room.chat.slice(chatBefore).some((m) => /tomato|kollam|cool|ayyo/.test(m.text))) fail('a reaction landed in the chat');
      require('fs').rmSync(process.env.HAND_LOG, { force: true });
      console.log('react socket passed');
      process.exit(0);
    } catch (e) { fail(e.stack); }
  });
}
