'use strict';
// Throwables and stickers: is this send allowed? Returns the payload to pass on to the room, or null.
// Nothing about a send is kept except the time of the seat's last one (room.reactAt) for the cooldown.
const REACTIONS = require('../public/reactions');

const COOLDOWN_MS = 5000;
const THROWS = new Set(REACTIONS.throws.map((x) => x.id));
const STICKERS = new Set(REACTIONS.stickers.map((x) => x.id));

function checkReaction(room, seat, kind, msg, now) {
  if (!(seat >= 0) || !msg || typeof msg !== 'object') return null;
  room.reactAt = room.reactAt || {};
  if (now - (room.reactAt[seat] ?? -Infinity) < COOLDOWN_MS) return null;
  let out = null;
  if (kind === 'throw') {
    const { to, item } = msg;
    if (THROWS.has(item) && Number.isInteger(to) && to >= 0 && to < room.seats.length && to !== seat && room.seats[to].kind !== 'empty') out = { from: seat, to, item };
  } else if (kind === 'sticker' && STICKERS.has(msg.id)) out = { from: seat, id: msg.id };
  if (out) room.reactAt[seat] = now;
  return out;
}

module.exports = { checkReaction, COOLDOWN_MS };
