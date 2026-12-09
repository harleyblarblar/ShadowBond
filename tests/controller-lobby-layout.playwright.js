const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");
const { createServer } = require("../server");
const config = require("../shared/config");

const viewports = [
  { width: 640, height: 360 },
  { width: 740, height: 360 },
  { width: 844, height: 390 },
  { width: 932, height: 430 }
];

async function joinController(page, baseUrl, roomCode, name, heroId) {
  await page.goto(`${baseUrl}/controller?room=${roomCode}`);
  await page.locator("#nameInput").fill(name);
  if (heroId) {
    await page.locator(`input[name="heroId"][value="${heroId}"]`).check();
  }
  await page.locator("#joinButton").click();
  await page.locator("#controlPanel").waitFor({ state: "visible" });
  await page.waitForFunction(() =>
    document.querySelector("#lobbyRoster").children.length === 4
  );
}

async function touchStart(session, point, id) {
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ id, x: point.x, y: point.y, radiusX: 2, radiusY: 2, force: 1 }]
  });
}

async function touchEnd(session) {
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: []
  });
}

async function touchTap(page, session, selector, id) {
  const box = await page.locator(selector).boundingBox();
  assert.ok(box, `${selector} should be visible`);
  await touchStart(session, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, id);
  await touchEnd(session);
}

async function touchButton(page, session, selector, expectedState, id) {
  const box = await page.locator(selector).boundingBox();
  assert.ok(box, `${selector} should be visible`);
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await touchStart(session, point, id);
  try {
    await page.locator(selector).waitFor({ state: "visible" });
    await page.waitForFunction((buttonSelector) =>
      document.querySelector(buttonSelector).classList.contains("pressed"), selector
    );
    if (expectedState) {
      await page.waitForFunction((state) =>
        window.__lobbyHeroStates.includes(state), expectedState
      );
    }
  } finally {
    await touchEnd(session);
  }
}

async function inspectLayout(page, viewport) {
  await page.setViewportSize(viewport);
  await page.waitForFunction(() => {
    const canvas = document.querySelector("#lobbyHeroCanvas");
    const box = canvas.getBoundingClientRect();
    return box.width > 0 && box.height > 0
      && canvas.width === Math.round(box.width * window.devicePixelRatio)
      && canvas.height === Math.round(box.height * window.devicePixelRatio);
  });
  const layout = await page.evaluate(() => {
    const box = (selector) => {
      const { x, y, width, height, right, bottom } =
        document.querySelector(selector).getBoundingClientRect();
      return { x, y, width, height, right, bottom };
    };
    const canvas = document.querySelector("#lobbyHeroCanvas");
    const specialLabel = document.querySelector(".special-button .action-label");
    const lightLabel = document.querySelector(".light-button .action-label");
    return {
      viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      sideZone: box("#leftZone"),
      centerPanel: box(".lobby-preview"),
      status: box("#lobbyStatus"),
      roster: box("#lobbyRoster"),
      heroCanvas: box("#lobbyHeroCanvas"),
      heroBacking: { width: canvas.width, height: canvas.height },
      rosterIcons: [...document.querySelectorAll(".lobby-roster-player canvas")]
        .map((icon) => icon.getBoundingClientRect().height),
      rosterFigureHeights: [...document.querySelectorAll(".lobby-roster-player canvas")]
        .map((icon) => {
          const pixels = icon.getContext("2d").getImageData(0, 0, icon.width, icon.height).data;
          let top = icon.height;
          let bottom = -1;
          for (let y = 0; y < icon.height; y += 1) {
            for (let x = 0; x < icon.width; x += 1) {
              if (pixels[(y * icon.width + x) * 4 + 3] > 0) {
                top = Math.min(top, y);
                bottom = Math.max(bottom, y);
              }
            }
          }
          return (bottom - top + 1) * icon.getBoundingClientRect().height / icon.height;
        }),
      specialFont: getComputedStyle(specialLabel).fontSize,
      lightFont: getComputedStyle(lightLabel).fontSize,
      specialOverflow: getComputedStyle(document.querySelector("#specialActionName")).textOverflow,
      actionButtons: [...document.querySelectorAll(".action-button")].map((button) => {
        const { x, y, width, height, right, bottom } = button.getBoundingClientRect();
        return { x, y, width, height, right, bottom };
      }),
      rosterLabels: [...document.querySelectorAll(".lobby-roster-player")]
        .map((item) => item.getAttribute("aria-label"))
    };
  });

  const centerStart = viewport.width * 0.28;
  const centerEnd = viewport.width * 0.72;
  for (const selector of ["#lobbyStatus", ".lobby-preview", "#lobbyRoster"]) {
    const item = layout[selector === "#lobbyStatus" ? "status"
      : selector === ".lobby-preview" ? "centerPanel" : "roster"];
    assert.ok(item.x >= centerStart - 1, `${selector} crosses the left controller zone`);
    assert.ok(item.right <= centerEnd + 1, `${selector} crosses the right controller zone`);
  }
  assert.ok(layout.heroCanvas.height >= viewport.height * 0.45, "hero canvas should use most of the panel height");
  assert.ok(layout.rosterIcons.every((height) => height >= 40), "roster hero icons should be at least 40px tall");
  assert.ok(layout.rosterFigureHeights.filter((height) => height > 0).every((height) => height >= 40),
    `rendered roster heroes should be at least 40px tall: ${layout.rosterFigureHeights.join(", ")}`);
  assert.equal(layout.specialFont, layout.lightFont, "SPECIAL should match the other action labels");
  assert.equal(layout.specialOverflow, "ellipsis");
  assert.ok(layout.rosterLabels.includes("P1: Ready"));
  assert.ok(layout.rosterLabels.includes("P2: Ready"));
  assert.ok(layout.rosterLabels.includes("P3: Empty"));
  for (const button of layout.actionButtons) {
    assert.ok(button.x >= centerEnd - 1, "an action button crossed into the center lobby column");
    assert.ok(button.width >= 56 && button.height >= 56, "action buttons must remain thumb-sized");
    assert.ok(button.right <= viewport.width - 16, "action button is too close to the right edge");
    assert.ok(button.y >= 42 && button.bottom <= viewport.height, "action button is clipped vertically");
  }
  return layout;
}

async function verifyHeroFraming(page) {
  const bounds = await page.evaluate(() => {
    const result = [];
    const states = ["idle", "walk", "jump", "crouch", "block", "hit", "light", "heavy", "special", "victory", "defeat"];
    for (const heroId of window.Heroes.ids) {
      for (const state of states) {
        const canvas = document.createElement("canvas");
        canvas.width = 360;
        canvas.height = 220;
        const context = canvas.getContext("2d");
        const feetY = 220 * 0.88;
        const scale = Math.min(220 / 360, Math.max(0, (feetY - 8) / 390));
        context.translate(180, feetY);
        context.scale(scale, scale);
        window.Heroes.draw(context, heroId, {
          x: 0,
          y: 0,
          facing: 1,
          state,
          t: 0.7,
          p: 0.65,
          ring: "#57a7ff",
          fx: false
        });
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        let top = canvas.height;
        let bottom = -1;
        for (let y = 0; y < canvas.height; y += 1) {
          for (let x = 0; x < canvas.width; x += 1) {
            if (pixels[(y * canvas.width + x) * 4 + 3] > 0) {
              top = Math.min(top, y);
              bottom = Math.max(bottom, y);
            }
          }
        }
        result.push({ heroId, state, top, bottom });
      }
    }
    return result;
  });
  assert.equal(bounds.length, 55);
  for (const frame of bounds) {
    assert.ok(frame.top >= 1, `${frame.heroId} ${frame.state} clips at the top`);
    assert.ok(frame.bottom < 220, `${frame.heroId} ${frame.state} clips at the bottom`);
  }
}

async function main() {
  config.game.countdownSeconds = 3;
  const { server, io, roomManager } = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const screenshotDirectory = process.env.SHADOWBOUND_LOBBY_SCREENSHOT_DIR
    || path.join(os.tmpdir(), "shadowbound-controller-lobby");
  fs.mkdirSync(screenshotDirectory, { recursive: true });

  let browser;
  let hostContext;
  let firstContext;
  let secondContext;
  try {
    browser = await chromium.launch({ headless: true });
    hostContext = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    firstContext = await browser.newContext({
      viewport: viewports[0],
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true
    });
    secondContext = await browser.newContext({
      viewport: viewports[0],
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true
    });
    const hostPage = await hostContext.newPage();
    const firstPage = await firstContext.newPage();
    const secondPage = await secondContext.newPage();
    const pageErrors = [];
    firstPage.on("pageerror", (error) => pageErrors.push(error.message));

    await hostPage.goto(baseUrl);
    await hostPage.locator("#playButton").click();
    await hostPage.locator("#createRoom").click();
    const roomCode = (await hostPage.locator("#roomCode").textContent()).trim();
    await joinController(firstPage, baseUrl, roomCode, "Ember Test", "ember");
    await joinController(secondPage, baseUrl, roomCode, "Warden Test", "warden");
    const touchSession = await firstContext.newCDPSession(firstPage);
    await touchTap(firstPage, touchSession, "#readyButton", 1);
    await firstPage.waitForFunction(() =>
      document.querySelector("#readyButton").classList.contains("ready")
    );
    await firstPage.waitForFunction(() =>
      document.querySelector("#lobbyStatus").textContent === "Waiting for P2"
    );
    await secondPage.locator("#readyButton").click();
    await firstPage.waitForFunction(() =>
      document.querySelector("#lobbyStatus").textContent === "Starting soon"
    );

    await firstPage.evaluate(() => {
      window.__lobbyHeroStates = [];
      const draw = window.Heroes.draw;
      window.Heroes.draw = function (context, heroId, options) {
        if (context.canvas.id === "lobbyHeroCanvas") window.__lobbyHeroStates.push(options.state);
        return draw.call(this, context, heroId, options);
      };
    });

    for (const viewport of viewports) {
      const layout = await inspectLayout(firstPage, viewport);
      await firstPage.screenshot({
        path: path.join(screenshotDirectory, `controller-lobby-${viewport.width}x${viewport.height}.png`)
      });
      console.log(`Captured ${viewport.width}x${viewport.height}; hero canvas ${layout.heroCanvas.width.toFixed(1)}x${layout.heroCanvas.height.toFixed(1)} CSS px`);
    }

    await verifyHeroFraming(firstPage);

    await touchButton(firstPage, touchSession, ".light-button", "light", 1);
    await touchButton(firstPage, touchSession, ".heavy-button", "heavy", 2);
    await touchButton(firstPage, touchSession, ".special-button", "special", 3);
    await touchButton(firstPage, touchSession, ".block-button", "block", 4);

    const leftZone = await firstPage.locator("#leftZone").boundingBox();
    const touchPoint = { x: leftZone.x + leftZone.width * 0.45, y: leftZone.y + leftZone.height * 0.55 };
    await touchStart(touchSession, touchPoint, 5);
    try {
      await touchSession.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ id: 5, x: touchPoint.x + 65, y: touchPoint.y, radiusX: 2, radiusY: 2, force: 1 }]
      });
      await firstPage.waitForFunction(() => window.__lobbyHeroStates.includes("walk"));
    } finally {
      await touchEnd(touchSession);
    }
    await firstPage.locator("#heroCard").click();
    await firstPage.waitForFunction(
      () => document.querySelector("#lobbyPoseHint").textContent.includes("VICTORY"),
      undefined,
      { timeout: 3000 }
    );
    await firstPage.waitForFunction(() => window.__lobbyHeroStates.includes("victory"));
    assert.deepEqual(roomManager.getRoom(roomCode).players[0].heldInputs, {
      left: false,
      right: false,
      crouch: false,
      block: false
    });

    const portraitViewport = { width: 360, height: 640 };
    await firstPage.setViewportSize(portraitViewport);
    await firstPage.locator("#rotateOverlay").waitFor({ state: "visible" });
    const portraitLayout = await firstPage.evaluate(() => ({
      rotateDisplay: getComputedStyle(document.querySelector("#rotateOverlay")).display,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      width: innerWidth,
      height: innerHeight
    }));
    assert.equal(portraitLayout.rotateDisplay, "grid");
    assert.ok(portraitLayout.scrollWidth <= portraitLayout.width);
    assert.ok(portraitLayout.scrollHeight <= portraitLayout.height);
    await firstPage.screenshot({
      path: path.join(screenshotDirectory, "controller-lobby-360x640-portrait.png")
    });

    await firstPage.setViewportSize(viewports[0]);
    await hostPage.waitForFunction(() => !document.querySelector("#startMatch").disabled);
    await hostPage.locator("#startMatch").click();
    await firstPage.waitForFunction(() => /^Starting in [1-3]$/.test(
      document.querySelector("#lobbyStatus").textContent
    ));
    assert.equal(await firstPage.locator("#lobbyOverlay").isVisible(), true);
    assert.deepEqual(pageErrors, []);
    console.log("Controller lobby layout, touch controls, countdown, and hero framing assertions passed");
    console.log(`Screenshots saved to ${screenshotDirectory}`);
  } finally {
    if (hostContext) await hostContext.close();
    if (firstContext) await firstContext.close();
    if (secondContext) await secondContext.close();
    if (browser) await browser.close();
    await new Promise((resolve) => io.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
