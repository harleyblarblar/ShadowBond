const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");
const { createServer } = require("../server");
const config = require("../shared/config");

async function joinController(page, baseUrl, roomCode, name, framesSent) {
  if (framesSent) {
    page.on("websocket", (webSocket) => {
      webSocket.on("framesent", (frame) => framesSent.push(String(frame.payload)));
    });
  }
  await page.goto(`${baseUrl}/controller?room=${roomCode}`);
  await page.locator("#nameInput").fill(name);
  await page.locator("#joinButton").click();
  await page.locator("#controlPanel").waitFor({ state: "visible" });
}

async function main() {
  config.game.countdownSeconds = 0.1;
  const { server, io, roomManager } = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const screenshotDirectory = process.env.SHADOWBOUND_METER_SCREENSHOT_DIR
    || path.join(os.tmpdir(), "shadowbound-meter-hud");
  fs.mkdirSync(screenshotDirectory, { recursive: true });

  let browser;
  let hostContext;
  const controllerContexts = [];
  try {
    browser = await chromium.launch({ headless: true });
    hostContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const hostPage = await hostContext.newPage();
    const pageErrors = [];
    hostPage.on("pageerror", (error) => pageErrors.push(error.message));

    await hostPage.goto(baseUrl);
    await hostPage.locator("#howToPlayButton").click();
    await hostPage.getByText("Red = health. Amber = special charge.", { exact: true }).waitFor();
    await hostPage.locator("#backFromHowToPlay").click();
    await hostPage.locator("#playButton").click();
    await hostPage.locator("#createRoom").click();
    const roomCode = (await hostPage.locator("#roomCode").textContent()).trim();

    const controllerPages = [];
    const controllerFrames = [];
    for (let index = 0; index < 4; index += 1) {
      const context = await browser.newContext({
        viewport: { width: 740, height: 360 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true
      });
      controllerContexts.push(context);
      const page = await context.newPage();
      page.on("pageerror", (error) => pageErrors.push(error.message));
      controllerPages.push(page);
      await joinController(
        page,
        baseUrl,
        roomCode,
        `Fighter ${index + 1}`,
        index === 0 ? controllerFrames : null
      );
      await page.locator("#readyButton").click();
    }

    await hostPage.waitForFunction(() => !document.querySelector("#startMatch").disabled);
    await hostPage.locator("#startMatch").click();
    await hostPage.waitForFunction(() =>
      document.querySelector("#phaseLabel").textContent.startsWith("ROUND")
    );
    for (const page of controllerPages) {
      await page.waitForFunction(() => document.querySelector("#controlPanel").classList.contains("is-match"));
    }
    await controllerPages[0].waitForFunction(() =>
      document.querySelector("#healthText").textContent === `HP ${window.SHADOWBOUND_CONFIG.game.maxHealth}`
    );
    await controllerPages[0].waitForTimeout(120);

    const room = roomManager.getRoom(roomCode);
    assert.ok(room?.game?.fighters, "the running room should have server-side fighters");
    const health = [840, 620, 920, 480];
    const meters = [0, 40, 100, 100];
    room.game.fighters.forEach((fighter, index) => {
      fighter.hp = health[index];
      fighter.meter = meters[index];
    });

    await hostPage.waitForFunction(() =>
      [...document.querySelectorAll(".fighter-hud")].every((card, index) =>
        card.querySelector(".fighter-vital-health .fighter-vital-value").textContent
          === String([840, 620, 920, 480][index])
      )
    );
    await controllerPages[0].waitForFunction(() =>
      document.querySelector("#healthText").textContent === "HP 840"
    );
    await controllerPages[0].waitForFunction(() => {
      const ghost = document.querySelector("#healthGhost").getBoundingClientRect();
      const fill = document.querySelector("#healthFill").getBoundingClientRect();
      return ghost.width > fill.width;
    });
    await controllerPages[1].waitForFunction(() =>
      document.querySelector("#meterPercent").textContent === "40%"
    );
    await controllerPages[2].waitForFunction(() =>
      document.querySelector("#specialActionLabel").textContent === "READY"
    );

    const hudMetrics = await hostPage.evaluate(() => {
      const cards = [...document.querySelectorAll(".fighter-hud")];
      const bounds = cards.map((card) => {
        const { x, right, y, bottom, width } = card.getBoundingClientRect();
        return { x, right, y, bottom, width };
      });
      const healthTrack = document.querySelector(".fighter-health-track");
      const specialTrack = document.querySelector(".fighter-special-track");
      return {
        count: cards.length,
        bounds,
        healthColor: getComputedStyle(document.querySelector(".fighter-health-fill")).backgroundColor,
        meterColor: getComputedStyle(document.querySelector(".fighter-special-segment > span")).backgroundColor,
        healthHeight: healthTrack.getBoundingClientRect().height,
        meterHeight: specialTrack.getBoundingClientRect().height,
        segments: document.querySelectorAll(".fighter-special-segment").length,
        labels: [...cards].map((card) => [
          card.querySelector(".fighter-vital-health .fighter-vital-label").textContent,
          card.querySelector(".fighter-vital-special .fighter-vital-label").textContent
        ]),
        ready: cards[2].classList.contains("is-special-ready")
      };
    });
    assert.equal(hudMetrics.count, 4);
    assert.equal(hudMetrics.healthColor, "rgb(229, 72, 77)");
    assert.equal(hudMetrics.meterColor, "rgb(245, 179, 53)");
    assert.ok(hudMetrics.healthHeight > hudMetrics.meterHeight);
    assert.equal(hudMetrics.segments, 40);
    assert.deepEqual(hudMetrics.labels, [["HP", "SPECIAL"], ["HP", "SPECIAL"], ["HP", "READY"], ["HP", "READY"]]);
    assert.equal(hudMetrics.ready, true);

    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 1920, height: 1080 }
    ]) {
      await hostPage.setViewportSize(viewport);
      await hostPage.evaluate(() => document.querySelector("#arenaHud").scrollIntoView({ block: "end" }));
      const bounds = await hostPage.locator(".fighter-hud").evaluateAll((cards) =>
        cards.map((card) => {
          const { x, right, y, bottom } = card.getBoundingClientRect();
          return { x, right, y, bottom };
        })
      );
      assert.equal(bounds.length, 4);
      for (let index = 0; index < bounds.length; index += 1) {
        assert.ok(bounds[index].x >= 0 && bounds[index].right <= viewport.width,
          `P${index + 1} HUD should fit within ${viewport.width}px`);
        if (index > 0) {
          assert.ok(bounds[index].x >= bounds[index - 1].right,
            `HUD cards should not overlap at ${viewport.width}px`);
        }
      }
      await hostPage.screenshot({
        path: path.join(screenshotDirectory, `desktop-meter-${viewport.width}x${viewport.height}.png`)
      });
      if (viewport.width === 1280) {
        const grayscaleStyle = await hostPage.addStyleTag({ content: "body { filter: grayscale(1) !important; }" });
        const grayscaleLabels = await hostPage.evaluate(() => ({
          hp: [...document.querySelectorAll(".fighter-vital-health .fighter-vital-label")]
            .every((label) => label.textContent === "HP"),
          special: [...document.querySelectorAll(".fighter-vital-special .fighter-vital-label")]
            .some((label) => label.textContent === "SPECIAL"),
          segmentCount: document.querySelectorAll(".fighter-special-segment").length,
          hpHeight: document.querySelector(".fighter-health-track").getBoundingClientRect().height,
          meterHeight: document.querySelector(".fighter-special-track").getBoundingClientRect().height
        }));
        assert.equal(grayscaleLabels.hp, true);
        assert.equal(grayscaleLabels.special, true);
        assert.equal(grayscaleLabels.segmentCount, 40);
        assert.ok(grayscaleLabels.hpHeight > grayscaleLabels.meterHeight);
        await hostPage.screenshot({
          path: path.join(screenshotDirectory, "desktop-meter-1280x720-grayscale.png")
        });
        await grayscaleStyle.evaluate((style) => style.remove());
      }
    }

    await controllerPages[1].screenshot({
      path: path.join(screenshotDirectory, "controller-meter-740x360.png")
    });
    const controllerMeter = await controllerPages[1].evaluate(() => ({
      healthLabel: document.querySelector("#healthText").textContent,
      specialLabel: document.querySelector("#meterText").textContent,
      percent: document.querySelector("#meterPercent").textContent,
      segments: document.querySelectorAll("#meterTrack .controller-vital-segment").length,
      ringOffset: Number(document.querySelector("#specialMeterRingFill").style.strokeDashoffset),
      locked: document.querySelector(".special-button").classList.contains("is-locked"),
      track: document.querySelector("#meterTrack").getAttribute("aria-valuenow")
    }));
    assert.equal(controllerMeter.healthLabel, "HP 620");
    assert.equal(controllerMeter.specialLabel, "SPECIAL");
    assert.equal(controllerMeter.percent, "40%");
    assert.equal(controllerMeter.segments, 10);
    assert.ok(controllerMeter.ringOffset > 0);
    assert.equal(controllerMeter.locked, true);
    assert.equal(controllerMeter.track, "40");

    const lockedButton = await controllerPages[0].locator(".special-button").boundingBox();
    assert.ok(lockedButton, "locked special button should remain touchable");
    const touchSession = await controllerContexts[0].newCDPSession(controllerPages[0]);
    await touchSession.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{
        id: 1,
        x: lockedButton.x + lockedButton.width / 2,
        y: lockedButton.y + lockedButton.height / 2,
        radiusX: 2,
        radiusY: 2,
        force: 1
      }]
    });
    await controllerPages[0].waitForFunction(() =>
      document.querySelector(".special-button").classList.contains("locked-shake")
    );
    assert.equal(
      await controllerPages[0].locator(".special-button").evaluate((button) =>
        button.classList.contains("pressed")
      ),
      false,
      "locked special presses should not show the normal pressed state"
    );
    assert.ok(controllerFrames.some((frame) =>
      frame.includes("input:action") && frame.includes('"action":"special"')
    ), "locked special presses should still send the existing action event");
    await touchSession.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await controllerPages[0].waitForTimeout(100);
    assert.equal(room.game.fighters[0].meter, 0, "the locked special remains rejected by the server");
    assert.equal(room.game.fighters[0].hp, health[0], "the locked special must not apply damage");

    await controllerPages[2].emulateMedia({ reducedMotion: "reduce" });
    const readyButton = await controllerPages[2].evaluate(() => ({
      label: document.querySelector("#specialActionLabel").textContent,
      ready: document.querySelector(".special-button").classList.contains("is-ready"),
      locked: document.querySelector(".special-button").classList.contains("is-locked"),
      animation: getComputedStyle(document.querySelector(".special-button")).animationName,
      glow: getComputedStyle(document.querySelector(".special-button")).boxShadow,
      ringOffset: Number(document.querySelector("#specialMeterRingFill").style.strokeDashoffset)
    }));
    assert.equal(readyButton.label, "READY");
    assert.equal(readyButton.ready, true);
    assert.equal(readyButton.locked, false);
    assert.equal(readyButton.animation, "none");
    assert.notEqual(readyButton.glow, "none");
    assert.ok(readyButton.ringOffset < 1);
    assert.deepEqual(pageErrors, []);
    console.log("Meter HUD browser assertions passed at 1280x720 and 1920x1080");
    console.log(`Screenshots saved to ${screenshotDirectory}`);
  } finally {
    if (hostContext) await hostContext.close();
    for (const context of controllerContexts) await context.close();
    if (browser) await browser.close();
    await new Promise((resolve) => io.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
