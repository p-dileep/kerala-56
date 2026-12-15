'use strict';
// The year recap: buildRecap on a small hand log made by hand.
const assert = require('assert');
const { buildRecap } = require('../src/recap');

const seats = (me, mate, foe) => [{ kind: 'human', name: 'Me', pid: 7 }, { kind: 'human', name: foe, pid: 9 }, { kind: 'human', name: mate, pid: 8 },
  { kind: 'bot', name: 'Kuttan' }, { kind: 'bot', name: 'Ammini' }, { kind: 'bot', name: 'Unni' }];
const hand = (at, { by = 0, value = 28, suit = 'S', made = true, paid = 1, mate = 'Mate', foe = 'Foe', voided = false, players = 6 } = {}) => {
  const t = by % 2, receiver = made ? t : 1 - t;
  return { created_at: at, players, seats: players === 8 ? [...seats(0, mate, foe), { kind: 'bot', name: 'Pappan' }, { kind: 'bot', name: 'Chinnu' }] : seats(0, mate, foe),
    contract: { seat: by, team: t, value, suit }, result: voided ? { void: true, made: false, paid: 0, receiver: null } : { made, paid, receiver, payer: 1 - receiver } };
};
const log = [
  hand('2026-11-01T18:10:00Z'),                                          // I call 28 S and make it: +1
  hand('2026-11-01T18:20:00Z', { value: 40, suit: 'H', paid: 2 }),        // I call 40 H and make it: +2
  hand('2026-11-01T18:30:00Z', { by: 1, made: false, paid: 2 }),          // they call and fail: +2, a contract beaten
  hand('2026-11-02T20:05:00Z', { suit: 'H', made: false, paid: 2 }),      // I call and fail: -2
  hand('2026-11-02T20:15:00Z', { by: 1, made: true, paid: 1 }),           // they make theirs: -1
  hand('2026-11-02T20:25:00Z', { by: 2, made: true, paid: 1, players: 8 }),   // my partner makes one: +1
  hand('2026-11-03T09:00:00Z', { voided: true }),                         // a void hand counts for nothing
  { created_at: '2026-11-03T09:10:00Z', seats: [{ kind: 'human', name: 'Other', pid: 5 }], contract: { seat: 0, team: 0, value: 28, suit: 'C' }, result: { made: true, paid: 1, receiver: 0 } }
];
const r = buildRecap(log, 7);
assert.equal(r.hands, 6); assert.equal(r.won, 4); assert.equal(r.days, 2); assert.equal(r.streak, 3);
assert.deepEqual(r.busiest, { day: '2026-11-01', hands: 3 }); assert.equal(r.first, '2026-11-01');
assert.equal(r.called, 3); assert.equal(r.made, 2); assert.deepEqual(r.big, { value: 40, suit: 'H', at: '2026-11-01' });
assert.equal(r.suit, 'H'); assert.equal(r.chips, 1 + 2 + 2 - 2 - 1 + 1);
assert.equal(r.defended, 2); assert.equal(r.beaten, 1);
assert.deepEqual(r.partner, { name: 'Mate', bot: false, pid: 8, hands: 6, won: 4 });
assert.equal(r.bestMate, null);                                           // nobody with 8 hands together yet
assert.deepEqual(r.rival, { name: 'Foe', bot: false, pid: 9, hands: 6, won: 4 });
assert.equal(r.humans, 2); assert.equal(r.six, 5); assert.equal(r.eight, 1);
assert.equal(r.hours[18], 3); assert.equal(r.hours[20], 3);
assert.deepEqual(buildRecap([], 7).hands, 0);
assert.equal(buildRecap(log, 12345).hands, 0);
console.log('recap passed');
