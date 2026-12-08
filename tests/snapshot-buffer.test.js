const assert = require("node:assert/strict");
const { SnapshotBuffer } = require("../public/js/snapshot-buffer");

function makeSnapshot({
  x,
  y,
  round = 1,
  tick,
  phase = "fighting",
  state = "idle",
  p = 0,
  heroId = "warden"
}) {
  return {
    round,
    tick,
    phase,
    fighters: [{
      slot: 1,
      heroId,
      x,
      y,
      state,
      p
    }]
  };
}

const buffer = new SnapshotBuffer({ maxSamples: 4, maxExtrapolationMs: 50 });
buffer.push(makeSnapshot({ x: 10, y: 20, tick: 1, state: "idle" }), 0);
buffer.push(makeSnapshot({
  x: 110,
  y: 220,
  tick: 2,
  state: "walk",
  p: 0.4,
  heroId: "veil"
}), 100);

const interpolated = buffer.interpolate(50);
assert.equal(interpolated.fighters[0].x, 60);
assert.equal(interpolated.fighters[0].y, 120);
assert.equal(interpolated.fighters[0].state, "idle", "discrete fighter state stays at render time");

assert.equal(buffer.interpolate(180).fighters[0].x, 160, "extrapolation is capped at 50 ms");
assert.equal(buffer.interpolate(-10).fighters[0].x, 10, "the buffer does not extrapolate backward");

const reset = buffer.push(makeSnapshot({ x: 500, y: 600, round: 2, tick: 0 }), 200);
assert.equal(reset, true, "a round reset clears prior positions");
assert.equal(buffer.interpolate(200).fighters[0].x, 500);

console.log("Snapshot buffer assertions passed");
