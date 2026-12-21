/* 56 — profile pictures. One list for the browser (window.AVATARS) and the server (require).
   A player's picture is one of these ids, or '' for the default (their initial on a colour). No uploads:
   nothing to store but the id, and nothing to moderate. [id, sign, background] */
(() => {
  'use strict';
  const LIST = [
    ['elephant', '🐘', '#4F6D7A'], ['peacock', '🦚', '#1F6F6B'], ['tiger', '🐯', '#8A5A2B'], ['lion', '🦁', '#7A5C1E'],
    ['owl', '🦉', '#4B4A6B'], ['turtle', '🐢', '#2F6B4F'], ['fish', '🐟', '#2C5F8A'], ['parrot', '🦜', '#2E7D5B'],
    ['coconut', '🥥', '#5B4636'], ['palm', '🌴', '#2F6B4F'], ['boat', '🛶', '#2C5F8A'], ['lamp', '🪔', '#7A4A1E'],
    ['drum', '🥁', '#7A2F3A'], ['mask', '🎭', '#5A3E7A'], ['tea', '☕', '#5B4636'], ['chilli', '🌶️', '#2F5B3A'],
    ['banana', '🍌', '#3F5F7A'], ['lotus', '🪷', '#3F6B5C'], ['sun', '🌞', '#2C5F8A'], ['moon', '🌙', '#2B2F5B'],
    ['cricket', '🏏', '#2F6B4F'], ['football', '⚽', '#3A5F3A'], ['crown', '👑', '#5A3E7A'], ['joker', '🃏', '#7A2F3A']
  ];
  const AVATARS = { list: LIST.map(([id, sign, bg]) => ({ id, sign, bg })), byId: Object.fromEntries(LIST.map(([id, sign, bg]) => [id, { id, sign, bg }])) };
  AVATARS.valid = (id) => (typeof id === 'string' && Object.prototype.hasOwnProperty.call(AVATARS.byId, id) ? id : '');
  if (typeof module !== 'undefined' && module.exports) module.exports = AVATARS;
  else window.AVATARS = AVATARS;
})();
