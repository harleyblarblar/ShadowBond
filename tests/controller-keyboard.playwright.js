const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { createServer } = require("../server");
const config = require("../shared/config");

function waitFor(predicate, message, timeoutMs = 3000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      if (predicate()) {
        resolve();
      } else if (Date.now() - startedAt >= timeoutMs) {
        reject(new Error(message));
      } else {
        setTimeout(check, 25);
      }
    };
    check();
  });
}

async function main() {
  config.game.countdownSeconds = 0.25;
  const { server, io, roomManager } = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  let browser;
  let hostContext;
  let controllerContext;
  let secondControllerContext;

  try {
    browser = await chromium.launch({ headless: true });
    hostContext = await browser.newContext();
    controllerContext = await browser.newContext();
    secondControllerContext = await browser.newContext();
    const hostPage = await hostContext.newPage();
    const controllerPage = await controllerContext.newPage();
    const secondControllerPage = await secondControllerContext.newPage();
    const pageErrors = [];
    controllerPage.on("pageerror", (error) => pageErrors.push(error.message));

    await hostPage.goto(`${baseUrl}/?debug=1`);
    await hostPage.locator("#playButton").click();
    await hostPage.locator("#createRoom").click();
    const roomCode = (await hostPage.locator("#roomCode").textContent()).trim();

    await controllerPage.goto(`${baseUrl}/controller?room=${roomCode}&debug=1`);
    await controllerPage.locator("#nameInput").fill("Keyboard One");
    await controllerPage.keyboard.down("d");
    await controllerPage.waitForFunction(() =>
      document.querySelector("#keyboardDebug").textContent.includes("keydown.code: KeyD")
    );
    const focusedInputDebug = await controllerPage.locator("#keyboardDebug").textContent();
    assert.match(focusedInputDebug, /document\.activeElement: input#nameInput/);
    assert.match(focusedInputDebug, /held: \{"left":false,"right":false/);
    assert.match(focusedInputDebug, /input:state sent: none/);
    await controllerPage.keyboard.up("d");

    await controllerPage.locator("#joinButton").click();
    await controllerPage.locator("#controlPanel").waitFor({ state: "visible" });
    await controllerPage.waitForFunction(() =>
      document.querySelector("#keyboardDebug").textContent.includes("game phase: lobby")
    );
    assert.match(
      await controllerPage.locator("#keyboardDebug").textContent(),
      /document\.activeElement: body/,
      "JOIN should leave keyboard focus on the page, not a control"
    );

    await secondControllerPage.goto(`${baseUrl}/controller?room=${roomCode}`);
    await secondControllerPage.locator("#nameInput").fill("Keyboard Two");
    await secondControllerPage.locator("#joinButton").click();
    await secondControllerPage.locator("#controlPanel").waitFor({ state: "visible" });
    await controllerPage.locator("#readyButton").click();
    await secondControllerPage.locator("#readyButton").click();
    await hostPage.waitForFunction(() => !document.querySelector("#startMatch").disabled);
    await hostPage.locator("#startMatch").click();
    await controllerPage.waitForFunction(() =>
      document.querySelector("#keyboardDebug").textContent.includes("game phase: fighting"),
      undefined,
      { timeout: 8000 }
    );
    await hostPage.waitForFunction(() =>
      document.querySelector("#arenaDebug").textContent.includes("fighters: 2/4")
    );
    assert.match(
      await hostPage.locator("#arenaDebug").textContent(),
      /P1: warden · idle · x=180 y=780/
    );
    assert.match(
      await hostPage.locator("#arenaDebug").textContent(),
      /P2: warden · idle · x=430 y=600/
    );
    const fighterPixels = await hostPage.evaluate(() => {
      const context = document.querySelector("#arenaCanvas").getContext("2d");
      return window.shadowBoundArena.latestSnapshot.fighters
        .filter(Boolean)
        .map((fighter) => {
          const x = Math.round(fighter.x);
          const y = Math.round(fighter.y);
          const image = context.getImageData(x - 70, y - 180, 140, 190);
          let matches = 0;
          for (let index = 0; index < image.data.length; index += 4) {
            const red = image.data[index];
            const green = image.data[index + 1];
            const blue = image.data[index + 2];
            const isPlayerColor = fighter.slot === 1
              ? red < 130 && green > 70 && blue > 130
              : red > 150 && green < 180 && blue < 200;
            if (isPlayerColor) matches += 1;
          }
          return { slot: fighter.slot, matches };
        });
    });
    assert.ok(
      fighterPixels.every((fighter) => fighter.matches > 0),
      `Expected colored fighter pixels on canvas, got ${JSON.stringify(fighterPixels)}`
    );
    assert.match(
      await controllerPage.locator("#keyboardDebug").textContent(),
      /document\.activeElement: body/,
      "screen transitions should blur the previously focused READY button"
    );

    const room = roomManager.getRoom(roomCode);
    await controllerPage.keyboard.down("d");
    await controllerPage.waitForFunction(() =>
      /input:state sent:.*"right":true/.test(
        document.querySelector("#keyboardDebug").textContent
      )
    );
    assert.match(
      await controllerPage.locator("#keyboardDebug").textContent(),
      /keydown\.code: KeyD/
    );
    await waitFor(
      () => room.players[0].heldInputs.right,
      "Server did not accept the KeyD held state"
    );
    await controllerPage.evaluate(() => window.dispatchEvent(new Event("blur")));
    await waitFor(
      () => !room.players[0].heldInputs.right,
      "Window blur did not clear the server held state"
    );
    assert.match(
      await controllerPage.locator("#keyboardDebug").textContent(),
      /held: \{"left":false,"right":false,"crouch":false,"block":false\}/
    );
    await controllerPage.keyboard.up("d");

    await controllerPage.keyboard.down("d");
    await waitFor(
      () => room.players[0].heldInputs.right,
      "KeyD held state was not restored after blur"
    );
    await controllerPage.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(
      () => !room.players[0].heldInputs.right,
      "Visibility change did not clear the server held state"
    );
    await controllerPage.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: false });
    });
    await controllerPage.keyboard.up("d");

    await controllerPage.keyboard.press("w");
    await controllerPage.waitForFunction(() =>
      /input:action sent:.*"action":"jump"/.test(
        document.querySelector("#keyboardDebug").textContent
      )
    );
    assert.match(
      await controllerPage.locator("#keyboardDebug").textContent(),
      /keydown\.code: KeyW/
    );
    await waitFor(
      () => room.game.fighters[0].state === "jumping",
      "Server did not accept the KeyW jump action"
    );

    await controllerPage.keyboard.press("j");
    await controllerPage.waitForFunction(() =>
      /input:action sent:.*"action":"light"/.test(
        document.querySelector("#keyboardDebug").textContent
      )
    );
    assert.match(
      await controllerPage.locator("#keyboardDebug").textContent(),
      /keydown\.code: KeyJ/
    );
    await waitFor(
      () => room.game.fighters[0].attackType === "light",
      "Server did not accept the KeyJ light action"
    );

    assert.deepEqual(pageErrors, []);
    console.log("Controller keyboard Playwright assertions passed");
  } finally {
    if (hostContext) await hostContext.close();
    if (controllerContext) await controllerContext.close();
    if (secondControllerContext) await secondControllerContext.close();
    if (browser) await browser.close();
    await new Promise((resolve) => io.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
