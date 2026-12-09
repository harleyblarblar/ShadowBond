(function (root) {
  "use strict";

  const groundY = 760;
  const makePlatform = (id, x, y, width) => Object.freeze({
    id,
    x,
    y,
    width,
    height: 24
  });
  const makeMap = (id, name, tag, theme, platformSpecs) => {
    const platforms = Object.freeze(platformSpecs.map((spec, index) =>
      makePlatform(index === 0 ? "upper-left" : index === 1 ? "upper-right" : `platform-${index + 1}`, ...spec)
    ));
    const spawns = Object.freeze([
      Object.freeze({ x: 180, y: groundY, platformId: null }),
      Object.freeze({
        x: platforms[0].x + platforms[0].width / 2,
        y: platforms[0].y,
        platformId: platforms[0].id
      }),
      Object.freeze({ x: 1420, y: groundY, platformId: null }),
      Object.freeze({
        x: platforms[1].x + platforms[1].width / 2,
        y: platforms[1].y,
        platformId: platforms[1].id
      })
    ]);
    return Object.freeze({ id, name, tag, theme, groundY, platforms, spawns });
  };

  const list = Object.freeze([
    makeMap("citadel", "Ruined Citadel", "Moonlit towers and chained stone.", "citadel", [
      [340, 580, 340],
      [920, 580, 340]
    ]),
    makeMap("forge", "Ashen Forge", "A volcanic furnace. The floor never cools.", "forge", [
      [180, 620, 320],
      [1100, 620, 320],
      [640, 470, 320]
    ]),
    makeMap("graveyard", "Hollow Graveyard", "Pale fog and restless wisps.", "graveyard", [
      [120, 520, 220],
      [1260, 520, 220],
      [560, 620, 480]
    ]),
    makeMap("thornwood", "Thornwood Hollow", "Giant roots and drifting fireflies.", "thornwood", [
      [240, 600, 260],
      [1100, 600, 260],
      [520, 470, 230],
      [850, 470, 230]
    ]),
    makeMap("abyss", "Void Spire", "Broken stone floating in the dark.", "abyss", [
      [300, 560, 240],
      [1060, 560, 240],
      [680, 400, 240]
    ])
  ]);
  const byId = new Map(list.map((map) => [map.id, map]));

  const api = Object.freeze({
    list,
    ids: Object.freeze(list.map((map) => map.id)),
    get: (mapId) => byId.get(mapId) || byId.get("citadel"),
    isValid: (mapId) => byId.has(mapId),
    random: () => list[Math.floor(Math.random() * list.length)].id
  });

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Maps = api;
})(typeof window !== "undefined" ? window : globalThis);
