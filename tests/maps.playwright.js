const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { createServer } = require("../server");
const config = require("../shared/config");
const Maps = require("../shared/maps");

config.game.countdownSeconds = 0.1;

async function joinController(page, baseUrl, roomCode, name) {
  await page.goto(`${baseUrl}/controller?room=${roomCode}`);
  await page.locator("#nameInput").fill(name);
  await page.locator("#joinButton").click();
  await page.locator("#controlPanel").waitFor({ state: "visible" });
}

async function main() {
  const { server, io, roomManager } = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  let browser;
  let hostContext;
  const controllerContexts = [];

  try {
    browser = await chromium.launch({ headless: true });
    hostContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const hostPage = await hostContext.newPage();
    const pageErrors = [];
    hostPage.on("pageerror", (error) => pageErrors.push(error.message));
    await hostPage.goto(baseUrl);
    await hostPage.evaluate(() => localStorage.setItem("shadowbound-map-id", "thornwood"));
    await hostPage.reload();
    await hostPage.locator("#playButton").click();
    await hostPage.locator("#createRoom").click();
    await hostPage.locator("#roomCode").waitFor({ state: "visible" });

    const roomCode = (await hostPage.locator("#roomCode").textContent()).trim();
    assert.equal(roomManager.getRoom(roomCode).mapId, "thornwood",
      "host:create sends the remembered map choice");
    assert.equal(await hostPage.locator("#mapName").textContent(), Maps.get("thornwood").name);
    const thumbnailAlpha = await hostPage.locator("#mapThumbnail").evaluate((canvas) =>
      canvas.getContext("2d").getImageData(160, 90, 1, 1).data[3]
    );
    assert.ok(thumbnailAlpha > 0, "the map carousel renders an Arena.draw thumbnail");

    await hostPage.locator("#mapNext").click();
    await hostPage.waitForFunction(() => window.shadowBoundArena.mapId === "abyss");
    await hostPage.waitForFunction(() =>
      localStorage.getItem("shadowbound-map-id") === "abyss"
    );
    assert.equal(roomManager.getRoom(roomCode).mapId, "abyss");

    await hostPage.locator("#randomMap").click();
    await hostPage.waitForFunction(() => localStorage.getItem("shadowbound-map-id") === "random");
    await hostPage.waitForFunction(() => window.shadowBoundArena.mapId === "random");
    await hostPage.reload();
    await hostPage.locator("#roomCode").waitFor({ state: "visible" });
    await hostPage.waitForFunction(() => window.shadowBoundArena.mapId === "random");

    const room = roomManager.getRoom(roomCode);
    assert.equal(room.mapId, "random", "host:resume sends the saved map choice");
    assert.equal(await hostPage.locator("#mapName").textContent(), "Random arena");
    assert.equal(await hostPage.locator("#randomMap").getAttribute("aria-pressed"), "true");

    const controllers = [];
    for (let index = 0; index < 2; index += 1) {
      const context = await browser.newContext({
        viewport: { width: 844, height: 390 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true
      });
      controllerContexts.push(context);
      const page = await context.newPage();
      page.on("pageerror", (error) => pageErrors.push(error.message));
      controllers.push(page);
      await joinController(page, baseUrl, roomCode, `Map Player ${index + 1}`);
      await page.locator("#lobbyMapName").waitFor();
      assert.equal(await page.locator("#lobbyMapName").textContent(), "ARENA · RANDOM");
      await page.locator("#readyButton").click();
    }

    await hostPage.waitForFunction(() => !document.querySelector("#startMatch").disabled);
    await hostPage.locator("#startMatch").click();
    await hostPage.waitForFunction(() =>
      document.querySelector("#phaseLabel").textContent.startsWith("ROUND")
    );
    const selectedMapId = room.mapId;
    assert.ok(Maps.isValid(selectedMapId), "the server resolves RANDOM at match start");
    await hostPage.waitForFunction((mapId) => window.shadowBoundArena.mapId === mapId, selectedMapId);
    for (const page of controllers) {
      await page.waitForFunction((mapName) =>
        document.querySelector("#lobbyMapName").textContent === `ARENA · ${mapName}`,
      Maps.get(selectedMapId).name);
    }

    assert.deepEqual(pageErrors, []);
    console.log("Map selection browser assertions passed");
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
