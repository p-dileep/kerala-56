/* 56 — throwables and stickers. One list for the browser (window.REACTIONS) and the server (require).
   kind 'bad' = thrown for a bad play, 'good' = given for a good one. Pictures are in public/rx/<id>.webp. */
(() => {
  'use strict';
  const REACTIONS = {
    throws: [
      { id: 'egg', kind: 'bad', name: 'Rotten egg' },
      { id: 'tomato', kind: 'bad', name: 'Tomato' },
      { id: 'slipper', kind: 'bad', name: 'Slipper' },
      { id: 'coconut', kind: 'bad', name: 'Coconut' },
      { id: 'chilli', kind: 'bad', name: 'Green chilli' },
      { id: 'water', kind: 'bad', name: 'Bucket of water' },
      { id: 'garland', kind: 'good', name: 'Jasmine garland' },
      { id: 'ponnada', kind: 'good', name: 'Ponnada' },
      { id: 'crown', kind: 'good', name: 'Crown' },
      { id: 'clap', kind: 'good', name: 'Applause' },
      { id: 'payasam', kind: 'good', name: 'Payasam' },
      { id: 'fireworks', kind: 'good', name: 'Fireworks' }
    ],
    stickers: [
      { id: 'ayyo', text: 'അയ്യോ!' }, { id: 'kollam', text: 'കൊള്ളാം!' }, { id: 'paali', text: 'പണി പാളി' },
      { id: 'chathi', text: 'ചതിച്ചല്ലോ' }, { id: 'entammo', text: 'എന്റമ്മോ' },
      { id: 'laugh', text: '😂' }, { id: 'angry', text: '😡' }, { id: 'shock', text: '😱' },
      { id: 'pray', text: '🙏' }, { id: 'facepalm', text: '🤦' }, { id: 'cool', text: '😎' }
    ],
    // landing pictures: egg, tomato, water
    fx: { egg: 'fx-splat', tomato: 'fx-tomato', water: 'fx-splash' }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = REACTIONS;
  else window.REACTIONS = REACTIONS;
})();
