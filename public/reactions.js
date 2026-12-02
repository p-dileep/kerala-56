/* 56 — throwables and stickers. One list for the browser (window.REACTIONS) and the server (require).
   kind 'bad' = thrown for a bad play, 'good' = given for a good one. Items without an emoji are drawn here. */
(() => {
  'use strict';
  const svg = (body) => `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;
  const PONNADA = svg('<path d="M10 8h44l-4 50H14z" fill="#FBF6E6" stroke="#E2D7B5" stroke-width="1.5"/>'
    + '<path d="M11.5 14h41M13.5 50h37" stroke="#D4A42A" stroke-width="4"/><path d="M12 19h40" stroke="#D4A42A" stroke-width="1.5"/>'
    + '<path d="M14 58l2 4m6-4 1 4m7-4v4m7-4-1 4m7-4-2 4" stroke="#D4A42A" stroke-width="1.5"/>');
  const GARLAND = svg('<path d="M10 10c2 30 12 44 22 44s20-14 22-44" fill="none" stroke="#3C8526" stroke-width="2"/>'
    + [[10, 10], [11, 19], [13, 28], [17, 37], [22, 45], [27, 51], [37, 51], [42, 45], [47, 37], [51, 28], [53, 19], [54, 10]]
      .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="4.2" fill="${i % 3 === 1 ? '#F4A23C' : '#FFFFFF'}" stroke="#D8D2BE" stroke-width="1"/>`).join('')
    + '<path d="M32 54l-4 8h8z" fill="#F4A23C"/>');
  const PAYASAM = svg('<path d="M18 14h28l-4 44H22z" fill="#EAF3F8" fill-opacity=".7" stroke="#9DB7C4" stroke-width="2"/>'
    + '<path d="M19.5 26h25l-3 30H22.5z" fill="#E9C58C"/><ellipse cx="32" cy="26" rx="12.5" ry="2.5" fill="#F3DDB0"/>'
    + '<circle cx="27" cy="25.5" r="1.6" fill="#B5652A"/><circle cx="35" cy="26.5" r="1.4" fill="#B5652A"/><circle cx="31" cy="24.5" r="1.2" fill="#7A4A2A"/>');
  const SPLAT = svg('<path d="M32 10c5 0 6 8 11 7s9-4 10 1-6 8-3 12 10 4 8 9-9 1-11 6 1 11-5 11-5-7-10-7-8 7-13 4 1-9-3-12-11-1-11-6 8-5 7-10-6-9-2-12 8 2 11-2S27 10 32 10z" fill="#F2C318"/>'
    + '<ellipse cx="33" cy="33" rx="9" ry="8" fill="#F28C18"/><ellipse cx="30" cy="30" rx="3" ry="2" fill="#FFF3B0"/>');
  const SPLASH = svg([[32, 30, 12], [16, 22, 6], [48, 20, 7], [12, 42, 5], [52, 44, 6], [30, 52, 5], [24, 12, 4], [42, 54, 4]]
    .map(([x, y, r]) => `<path d="M${x} ${y - r * 1.6}c${r * .7} ${r} ${r} ${r * 1.3} ${r} ${r * 1.9}a${r} ${r} 0 0 1-${r * 2} 0c0-${r * .6} ${r * .3}-${r * .9} ${r}-${r * 1.9}z" fill="#4FA3E0" fill-opacity=".85"/>`).join(''));

  const REACTIONS = {
    throws: [
      { id: 'egg', kind: 'bad', emoji: '🥚', name: 'Rotten egg' },
      { id: 'tomato', kind: 'bad', emoji: '🍅', name: 'Tomato' },
      { id: 'slipper', kind: 'bad', emoji: '🩴', name: 'Slipper' },
      { id: 'coconut', kind: 'bad', emoji: '🥥', name: 'Coconut' },
      { id: 'chilli', kind: 'bad', emoji: '🌶️', name: 'Green chilli' },
      { id: 'water', kind: 'bad', emoji: '🪣', name: 'Bucket of water' },
      { id: 'garland', kind: 'good', svg: GARLAND, name: 'Jasmine garland' },
      { id: 'ponnada', kind: 'good', svg: PONNADA, name: 'Ponnada' },
      { id: 'crown', kind: 'good', emoji: '👑', name: 'Crown' },
      { id: 'clap', kind: 'good', emoji: '👏', name: 'Applause' },
      { id: 'payasam', kind: 'good', svg: PAYASAM, name: 'Payasam' },
      { id: 'fireworks', kind: 'good', emoji: '🎆', name: 'Fireworks' }
    ],
    stickers: [
      { id: 'ayyo', text: 'അയ്യോ!' }, { id: 'kollam', text: 'കൊള്ളാം!' }, { id: 'paali', text: 'പണി പാളി' },
      { id: 'chathi', text: 'ചതിച്ചല്ലോ' }, { id: 'entammo', text: 'എന്റമ്മോ' },
      { id: 'laugh', text: '😂' }, { id: 'angry', text: '😡' }, { id: 'shock', text: '😱' },
      { id: 'pray', text: '🙏' }, { id: 'facepalm', text: '🤦' }, { id: 'cool', text: '😎' }
    ],
    fx: { splat: SPLAT, splash: SPLASH }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = REACTIONS;
  else window.REACTIONS = REACTIONS;
})();
