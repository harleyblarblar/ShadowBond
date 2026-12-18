/* SHADOWBOUND maps: shared data for the server (collision, spawns) and the client (visuals).
   Logical arena 1600x900. Platforms: x = left edge, y = top surface, w = width (one-way platforms).
   Spawns: P1 and P3 on the ground, P2 and P4 on the first two platforms. All maps are left/right symmetric for fairness. */
(function (root) {
  'use strict';
  const G = 760;
  const mk = (id, name, tag, theme, platforms) => ({
    id, name, tag, theme, groundY: G, platforms,
    spawns: [{ x: 300, y: G }, { x: platforms[0].x + platforms[0].w / 2, y: platforms[0].y }, { x: 1300, y: G }, { x: platforms[1].x + platforms[1].w / 2, y: platforms[1].y }],
  });
  const LIST = [
    mk('citadel', 'Ruined Citadel', 'Moonlit towers and chained stone.', 'citadel', [{ x: 340, y: 580, w: 340 }, { x: 920, y: 580, w: 340 }]),
    mk('forge', 'Ashen Forge', 'A volcanic furnace. The floor never cools.', 'forge', [{ x: 180, y: 620, w: 320 }, { x: 1100, y: 620, w: 320 }, { x: 640, y: 470, w: 320 }]),
    mk('graveyard', 'Hollow Graveyard', 'Pale fog and restless wisps.', 'graveyard', [{ x: 120, y: 520, w: 220 }, { x: 1260, y: 520, w: 220 }, { x: 560, y: 620, w: 480 }]),
    mk('thornwood', 'Thornwood Hollow', 'Giant roots and drifting fireflies.', 'thornwood', [{ x: 240, y: 600, w: 260 }, { x: 1100, y: 600, w: 260 }, { x: 520, y: 470, w: 230 }, { x: 850, y: 470, w: 230 }]),
    mk('abyss', 'Void Spire', 'Broken stone floating in the dark.', 'abyss', [{ x: 300, y: 560, w: 240 }, { x: 1060, y: 560, w: 240 }, { x: 680, y: 400, w: 240 }]),
  ];
  const BY = {}; LIST.forEach((m) => { BY[m.id] = m; });
  const api = {
    list: LIST, ids: LIST.map((m) => m.id), get: (id) => BY[id] || LIST[0],
    isValid: (id) => Object.prototype.hasOwnProperty.call(BY, id),
    random: () => LIST[Math.floor(Math.random() * LIST.length)].id,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Maps = api;
})(typeof window !== 'undefined' ? window : globalThis);