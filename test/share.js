'use strict';
// Shareable hands: a player's hands of the past week carry a share link; anyone who holds a link sees that one
// hand in full (no player ids, no table code); a made-up or altered link shows nothing.
const assert = require('assert');
const fs = require('fs');
process.env.PORT = 0; process.env.PLAYERS_FILE = 'off';
process.env.HAND_LOG = require('path').join(require('os').tmpdir(), `g56_share_test_${process.pid}.jsonl`);
const { server } = require('../src/server');
const { io } = require('socket.io-client');

server.listen(0, async () => {
  const url = `http://localhost:${server.address().port}`;
  const once = (x, ev) => new Promise((ok) => x.once(ev, ok));
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  try {
    const a = io(url, { transports: ['websocket'] });
    a.on('connect', () => a.emit('hello', {}));
    await once(a, 'token');
    a.emit('register', { name: 'Sharer', pin: '1234' });
    const pid = (await once(a, 'login')).account.id;
    // two logged hands of Sharer's: one from today, one from 8 days ago
    const hand = (id, daysAgo) => ({ id, created_at: new Date(Date.now() - daysAgo * 86400e3).toISOString(), room: 'SECRT', players: 6, hand_no: id, dealer: 0,
      seats: [{ kind: 'human', name: 'Sharer', pid }, { kind: 'bot', name: 'Kuttan', pid: null }, { kind: 'human', name: 'Guest', pid: null }, { kind: 'bot', name: 'Ammini', pid: null }, { kind: 'bot', name: 'Unni', pid: null }, { kind: 'bot', name: 'Pappan', pid: null }],
      dealt: Array.from({ length: 6 }, () => ['JS1', '9S1']), auction: [{ type: 'bid', seat: 1, value: 28, suit: 'S' }], contract: { seat: 1, team: 1, value: 28, suit: 'S', mult: 1 },
      played: [{ seat: 1, trick: 0, card: { id: 'JS1', rank: 'J', suit: 'S' } }], result: { made: true, receiver: 1, points: [20, 36], contract: { seat: 1, value: 28 } } });
    fs.writeFileSync(process.env.HAND_LOG, [hand(7001, 0), hand(7002, 8)].map((h) => JSON.stringify(h)).join('\n') + '\n');

    a.emit('myHands');
    const mine = await once(a, 'myHands');
    assert.deepEqual(mine.map((h) => h.handNo), [7001]);                     // the past week only
    const share = mine[0].share;
    assert.match(share, /^7001-[\w-]{14}$/);

    const g = io(url, { transports: ['websocket'] });                       // someone else, not signed in
    g.on('connect', () => g.emit('hello', {}));
    await once(g, 'token');
    g.emit('sharedHand', { share });
    const seen = await once(g, 'sharedHand');
    assert.equal(seen.handNo, 7001); assert.equal(seen.me, -1); assert.equal(seen.review, null);
    assert.equal(seen.dealt.length, 6); assert.equal(seen.auction.length, 1); assert.equal(seen.played.length, 1);
    assert.deepEqual(seen.seats[0], { kind: 'human', name: 'Sharer' });      // names as at the table, no ids
    assert.ok(!JSON.stringify(seen).includes('SECRT') && !('id' in seen) && !('room' in seen));

    for (const bad of ['7001', '7002-' + share.split('-')[1], share.slice(0, -1) + (share.endsWith('A') ? 'B' : 'A'), '', null, { x: 1 }, '7001-' + 'A'.repeat(14)]) {
      await wait(750);
      g.emit('sharedHand', { share: bad });
      assert.equal(await once(g, 'sharedHand'), null, `link ${JSON.stringify(bad)} should show nothing`);
    }
    await wait(750);
    g.emit('shareLast');                                                     // not at a table: nothing happens, nothing breaks
    g.emit('sharedHand', null);
    await wait(750);
    g.emit('sharedHand', { share });
    assert.equal((await once(g, 'sharedHand')).handNo, 7001);
    console.log('share passed');
    fs.rmSync(process.env.HAND_LOG, { force: true });
    process.exit(0);
  } catch (err) { console.error(err); fs.rmSync(process.env.HAND_LOG, { force: true }); process.exit(1); }
});
