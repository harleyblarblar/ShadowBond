const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { createServer } = require("../server");

async function main() {
  const { server, io } = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  let browser;

  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto(baseUrl);
    await page.waitForFunction(() => Boolean(window.shadowBoundArena));

    const frames = await page.evaluate(() => {
      const arena = window.shadowBoundArena;
      const canvas = document.querySelector("#arenaCanvas");
      document.querySelector("#arenaPanel").hidden = false;
      window.requestAnimationFrame = () => 0;

      let clock = 1000;
      Object.defineProperty(performance, "now", {
        configurable: true,
        value: () => clock
      });

      const calls = [];
      const animIds = new Map();
      const originalDraw = window.Heroes.draw;
      window.Heroes.draw = (context, heroId, options) => {
        if (context.canvas === canvas) {
          if (!animIds.has(options.anim)) animIds.set(options.anim, animIds.size + 1);
          calls.push({
            x: options.x,
            facing: options.facing,
            state: options.state,
            t: options.t,
            p: options.p,
            speed: options.speed,
            animId: animIds.get(options.anim)
          });
        }
        return originalDraw(context, heroId, options);
      };

      function snapshot({ round = 1, tick, x, facing, state, p }) {
        const fighters = Array(4).fill(null);
        fighters[0] = {
          slot: 1,
          heroId: "warden",
          x,
          y: 700,
          facing,
          state,
          p,
          alive: true,
          hp: 1000,
          meter: 0
        };
        return {
          phase: "fighting",
          round,
          tick,
          timer: 60,
          fighters,
          score: [0, 0, 0, 0]
        };
      }

      arena.setSnapshot(snapshot({ tick: 1, x: 0, facing: 1, state: "idle", p: 0.1 }));
      clock = 1100;
      arena.setSnapshot(snapshot({ tick: 2, x: 100, facing: 1, state: "heavy", p: 0.8 }));

      clock = 1150;
      arena.render();
      clock = 1166;
      arena.render();

      clock = 1200;
      arena.setSnapshot(snapshot({ tick: 3, x: 200, facing: -1, state: "special", p: 0.45 }));
      clock = 1250;
      arena.render();

      clock = 1300;
      arena.setSnapshot(snapshot({ round: 2, tick: 0, x: 700, facing: 1, state: "idle", p: 0 }));
      arena.render();

      return calls;
    });

    assert.equal(frames.length, 4);
    assert.equal(frames[0].x, 50, "positions interpolate at the 100 ms render delay");
    assert.equal(frames[0].state, "heavy", "state comes from the newest snapshot");
    assert.equal(frames[0].p, 0.8, "attack progress comes from the newest snapshot");
    assert.equal(frames[0].t, 1.15, "animation time comes from performance.now");
    assert.equal(frames[0].speed, 0, "the initial frame has no velocity history");
    assert.equal(frames[1].x, 66);
    assert.equal(frames[1].speed, 1000, "speed uses interpolated positions in units per second");
    assert.ok(frames[1].t > frames[0].t, "animation time stays continuous between snapshots");
    assert.equal(frames[2].x, 150);
    assert.equal(frames[2].facing, -1);
    assert.equal(frames[2].speed, -1000, "speed is signed relative to the fighter's facing");
    assert.equal(frames[2].state, "special");
    assert.equal(frames[2].p, 0.45);
    assert.equal(frames[3].x, 700, "a round reset may snap to the new spawn");
    assert.equal(frames[3].speed, 0, "velocity history clears on round reset");
    assert.ok(frames.every((frame) => frame.animId === frames[0].animId),
      "each fighter keeps one animation object across frames and rounds");
    assert.deepEqual(pageErrors, []);

    console.log("Arena renderer animation browser assertions passed");
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => io.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
