const assert = require("node:assert/strict");
const { io: createClient } = require("socket.io-client");
const { createServer } = require("../server");
const config = require("../shared/config");
const { HERO_IDS } = require("../shared/constants");
const { createFighter, stepRoom } = require("../server/simulation");

function waitForSnapshot(socket, predicate, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    let lastSnapshot = null;
    const timer = setTimeout(() => {
      socket.off("state:snapshot", onSnapshot);
      reject(new Error(`Timed out waiting for state snapshot: ${JSON.stringify(lastSnapshot)}`));
    }, timeoutMs);
    const onSnapshot = (snapshot) => {
      lastSnapshot = snapshot;
      if (!predicate(snapshot)) return;
      clearTimeout(timer);
      socket.off("state:snapshot", onSnapshot);
      resolve(snapshot);
    };
    socket.on("state:snapshot", onSnapshot);
  });
}

function waitForRoomStatus(socket, predicate, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off("room:status", onStatus);
      reject(new Error("Timed out waiting for room status"));
    }, timeoutMs);
    const onStatus = (status) => {
      if (!predicate(status)) return;
      clearTimeout(timer);
      socket.off("room:status", onStatus);
      resolve(status);
    };
    socket.on("room:status", onStatus);
  });
}

function emitHeld(socket, seq, { left = false, right = false, crouch = false, block = false } = {}) {
  socket.emit("input:state", { seq, left, right, crouch, block });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), 3000);
    const onAck = (response) => {
      clearTimeout(timer);
      resolve(response);
    };
    if (payload === undefined) socket.emit(event, onAck);
    else socket.emit(event, payload, onAck);
  });
}

async function waitForConnect(socket) {
  if (socket.connected) return;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Socket connection timeout")), 3000);
    socket.once("connect", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function main() {
  config.room.lobbyDisconnectGraceMs = 300;
  config.room.matchDisconnectGraceMs = 300;
  config.game.countdownSeconds = 0.1;
  const { server, roomManager } = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const url = `http://127.0.0.1:${address.port}`;

  const host = createClient(url, { transports: ["websocket"], reconnection: false });
  const player1 = createClient(url, { transports: ["websocket"], reconnection: false });
  const player2 = createClient(url, { transports: ["websocket"], reconnection: false });
  const third = createClient(url, { transports: ["websocket"], reconnection: false });
  const fourth = createClient(url, { transports: ["websocket"], reconnection: false });
  const fifth = createClient(url, { transports: ["websocket"], reconnection: false });
  const fourthReconnect = createClient(url, { transports: ["websocket"], reconnection: false });
  const reconnectPlayer1 = createClient(url, { transports: ["websocket"], reconnection: false });
  const lateJoiner = createClient(url, { transports: ["websocket"], reconnection: false });
  const hostReconnect = createClient(url, { transports: ["websocket"], reconnection: false });

  try {
    await Promise.all([
      waitForConnect(host),
      waitForConnect(player1),
      waitForConnect(player2),
      waitForConnect(third),
      waitForConnect(fourth),
      waitForConnect(fifth),
      waitForConnect(fourthReconnect),
      waitForConnect(reconnectPlayer1),
      waitForConnect(lateJoiner),
      waitForConnect(hostReconnect)
    ]);

    const created = await emitAck(host, "host:create");
    assert.ok(created.roomCode, "host:create must return a room code");
    assert.match(created.roomCode, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/, "room code format");
    assert.ok(created.hostToken, "host:create must return a host token");
    const clampedSpawn = createFighter({
      slot: 1,
      heroId: HERO_IDS[0],
      spawn: { x: 0, y: config.arena.groundY, platformId: null }
    });
    assert.equal(
      clampedSpawn.x,
      config.game.standingHurtbox.width / 2,
      "spawn positions must include the fighter's half-width wall inset"
    );

    const emptyRoomStart = await emitAck(host, "host:start");
    assert.equal(emptyRoomStart.error.code, "NOT_READY", "the host cannot start with fewer than two players");

    const invalidHero = await emitAck(player1, "player:join", {
      roomCode: created.roomCode,
      name: "Invalid Hero",
      heroId: "dragon"
    });
    assert.equal(invalidHero.error.code, "INVALID_PAYLOAD", "unknown hero IDs must be rejected");

    const join1 = await emitAck(player1, "player:join", {
      roomCode: created.roomCode,
      name: "Alpha",
      heroId: HERO_IDS[0]
    });
    assert.equal(join1.slot, 1);
    assert.ok(join1.sessionToken);

    const join2 = await emitAck(player2, "player:join", {
      roomCode: created.roomCode,
      name: "Beta",
      heroId: HERO_IDS[0]
    });
    assert.equal(join2.slot, 2);
    assert.ok(join2.sessionToken);
    assert.notEqual(join1.sessionToken, join2.sessionToken);
    assert.notEqual(join1.slot, join2.slot);

    const join3 = await emitAck(third, "player:join", {
      roomCode: created.roomCode,
      name: "Gamma",
      heroId: HERO_IDS[2]
    });

    const join4 = await emitAck(fourth, "player:join", {
      roomCode: created.roomCode,
      name: "Delta",
      heroId: HERO_IDS[3]
    });
    assert.equal(join3.slot, 3);
    assert.equal(join4.slot, 4);

    const unauthorizedStart = await emitAck(player1, "host:start");
    assert.equal(unauthorizedStart.error.code, "INVALID_SESSION", "only the room host may start the match");

    const rejected = await emitAck(fifth, "player:join", {
      roomCode: created.roomCode,
      name: "Fifth",
      heroId: HERO_IDS[4]
    });
    assert.equal(rejected.error.code, "ROOM_FULL");

    const statusPromise = new Promise((resolve) => {
      host.once("room:status", resolve);
    });
    player1.emit("player:ready", { ready: true });
    const status = await statusPromise;
    assert.equal(status.maxPlayers, 4);
    assert.equal(status.players.length, 4);
    assert.deepEqual(status.players.map((player) => player.name), ["Alpha", "Beta", "Gamma", "Delta"]);
    assert.equal(status.players[0].connected, true);
    assert.equal(status.players[1].connected, true);
    assert.equal(status.players[0].ready, true);
    assert.equal(status.phase, "lobby", "the match must wait for every joined player to be ready");
    assert.deepEqual(status.players.map((player) => player.heroId), [
      HERO_IDS[0],
      HERO_IDS[0],
      HERO_IDS[2],
      HERO_IDS[3]
    ], "players may choose the same cosmetic hero");
    assert.deepEqual(status.players.map((player) => player.spawn), config.arena.playerSpawns);
    assert.deepEqual(status.platforms, config.arena.platforms);
    const notReadyStart = await emitAck(host, "host:start");
    assert.equal(notReadyStart.error.code, "NOT_READY", "the host cannot start until every player is ready");
    assert.equal(roomManager.getRoom(created.roomCode).game.phase, "lobby");

    const invalidEmote = await emitAck(player1, "lobby:emote", { emote: "taunt" });
    assert.equal(invalidEmote.error.code, "INVALID_PAYLOAD", "unknown lobby emotes must be rejected");

    const lobbyEmoteEvent = new Promise((resolve) => host.once("lobby:emote", resolve));
    const acceptedEmote = await emitAck(player1, "lobby:emote", { emote: "victory" });
    assert.equal(acceptedEmote.ok, true);
    assert.deepEqual(await lobbyEmoteEvent, { slot: 1, emote: "victory" });
    const limitedEmote = await emitAck(player1, "lobby:emote", { emote: "light" });
    assert.equal(limitedEmote.error.code, "RATE_LIMITED", "lobby emotes must be limited per player");

    const resumed = await emitAck(host, "host:resume", {
      roomCode: created.roomCode,
      hostToken: created.hostToken
    });
    assert.equal(resumed.ok, true);

    const missing = await emitAck(third, "player:join", {
      roomCode: "ZZZZZ",
      name: "Nobody",
      heroId: HERO_IDS[0]
    });
    assert.equal(missing.error.code, "ROOM_NOT_FOUND");

    fourth.emit("input:state", {
      seq: 25,
      left: true,
      right: false,
      crouch: false,
      block: false
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(roomManager.getRoom(created.roomCode).players[3].lastSequence, 25);
    fourth.disconnect();
    const unavailableDuringGrace = await emitAck(fifth, "player:join", {
      roomCode: created.roomCode,
      name: "Fifth During Grace",
      heroId: HERO_IDS[4]
    });
    assert.equal(unavailableDuringGrace.error.code, "ROOM_FULL");

    const reclaimDuringGrace = await emitAck(fourthReconnect, "player:join", {
      roomCode: created.roomCode,
      name: "Delta Reclaimed",
      heroId: HERO_IDS[3],
      sessionToken: join4.sessionToken
    });
    assert.equal(reclaimDuringGrace.slot, 4);
    fourthReconnect.emit("input:state", {
      seq: 1,
      left: false,
      right: true,
      crouch: false,
      block: false
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(roomManager.getRoom(created.roomCode).players[3].lastSequence, 1);

    fourthReconnect.disconnect();
    await new Promise((resolve) => setTimeout(resolve, config.room.lobbyDisconnectGraceMs + 100));
    let room = roomManager.getRoom(created.roomCode);
    assert.equal(room.players[3], null, "disconnected slot should be emptied when reclaim grace expires");

    const expiredToken = await emitAck(fifth, "player:join", {
      roomCode: created.roomCode,
      name: "Delta Returned",
      heroId: HERO_IDS[3],
      sessionToken: join4.sessionToken
    });
    assert.equal(expiredToken.error.code, "INVALID_SESSION");

    const joinedOpenSlot = await emitAck(fifth, "player:join", {
      roomCode: created.roomCode,
      name: "Epsilon",
      heroId: HERO_IDS[4]
    });
    assert.equal(joinedOpenSlot.slot, 4, "next player should take the expired slot");
    assert.equal(roomManager.getRoom(created.roomCode).players[3].spawn.platformId, "upper-right");

    const rejoined = await emitAck(reconnectPlayer1, "player:join", {
      roomCode: created.roomCode,
      name: "Alpha Reconnected",
      heroId: HERO_IDS[0],
      sessionToken: join1.sessionToken
    });
    assert.equal(rejoined.slot, 1);
    assert.equal(rejoined.sessionToken, join1.sessionToken);

    reconnectPlayer1.emit("input:state", {
      seq: 10,
      left: true,
      right: false,
      crouch: false,
      block: false
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    room = roomManager.getRoom(created.roomCode);
    assert.equal(room.players[0].heldInputs.left, true);

    reconnectPlayer1.emit("input:state", {
      seq: 9,
      left: false,
      right: true,
      crouch: false,
      block: false
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    room = roomManager.getRoom(created.roomCode);
    assert.equal(room.players[0].heldInputs.left, true);
    assert.equal(room.players[0].heldInputs.right, false);

    const invalidActionNotice = await new Promise((resolve) => {
      const timeout = setTimeout(() => resolve(null), 500);
      reconnectPlayer1.on("error:notice", function onNotice(notice) {
        if (notice.code !== "INVALID_PAYLOAD") return;
        clearTimeout(timeout);
        reconnectPlayer1.off("error:notice", onNotice);
        resolve(notice);
      });
      reconnectPlayer1.emit("input:action", { seq: 11, action: "jump" });
      reconnectPlayer1.emit("input:action", { seq: 12, action: "invalid" });
    });
    assert.equal(invalidActionNotice.code, "INVALID_PAYLOAD");

    const invalidStateNotice = await new Promise((resolve) => {
      const timeout = setTimeout(() => resolve(null), 500);
      reconnectPlayer1.on("error:notice", function onNotice(notice) {
        if (notice.code !== "INVALID_PAYLOAD") return;
        clearTimeout(timeout);
        reconnectPlayer1.off("error:notice", onNotice);
        resolve(notice);
      });
      reconnectPlayer1.emit("input:state", {
        seq: 13,
        left: "yes",
        right: false,
        crouch: false,
        block: false
      });
    });
    assert.equal(invalidStateNotice.code, "INVALID_PAYLOAD");

    await new Promise((resolve) => setTimeout(resolve, 900));
    room = roomManager.getRoom(created.roomCode);
    assert.deepEqual(room.players[0].heldInputs, {
      left: false,
      right: false,
      crouch: false,
      block: false
    });

    const rateNoticePromise = new Promise((resolve) => {
      const timeout = setTimeout(() => resolve(null), 1000);
      reconnectPlayer1.on("error:notice", function onNotice(notice) {
        if (notice.code !== "RATE_LIMITED") return;
        clearTimeout(timeout);
        reconnectPlayer1.off("error:notice", onNotice);
        resolve(notice);
      });
    });
    for (let seq = 100; seq < 165; seq += 1) {
      reconnectPlayer1.emit("input:state", {
        seq,
        left: false,
        right: false,
        crouch: false,
        block: false
      });
    }
    const rateNotice = await rateNoticePromise;
    assert.equal(rateNotice.code, "RATE_LIMITED");
    await new Promise((resolve) => setTimeout(resolve, 1100));

    const allPlayersReady = waitForRoomStatus(
      host,
      (nextStatus) => nextStatus.players.length === 4
        && nextStatus.players.every((player) => player.connected && player.ready)
    );
    player2.emit("player:ready", { ready: true });
    third.emit("player:ready", { ready: true });
    fifth.emit("player:ready", { ready: true });
    await allPlayersReady;
    assert.equal(
      roomManager.getRoom(created.roomCode).game.phase,
      "lobby",
      "all READY players must wait for the host to start the match"
    );
    const startResult = await emitAck(host, "host:start");
    assert.equal(startResult.ok, true, "the host may start once all joined players are ready");
    const emotesDuringMatch = [];
    const countMatchEmotes = (emote) => emotesDuringMatch.push(emote);
    host.on("lobby:emote", countMatchEmotes);
    const ignoredMatchEmote = await emitAck(reconnectPlayer1, "lobby:emote", { emote: "victory" });
    assert.equal(ignoredMatchEmote.ignored, true, "lobby emotes must be ignored outside the lobby");
    await new Promise((resolve) => setTimeout(resolve, 20));
    host.off("lobby:emote", countMatchEmotes);
    assert.deepEqual(emotesDuringMatch, [], "out-of-lobby emotes must not be rebroadcast");
    const fightingSnapshot = await waitForSnapshot(
      host,
      (snapshot) => snapshot.phase === "fighting"
    );
    assert.ok(
      fightingSnapshot.fighters.every((fighter) => Number.isFinite(fighter.p) && fighter.p >= 0 && fighter.p <= 1),
      "snapshots must expose normalized hero animation progress"
    );
    assert.deepEqual(
      fightingSnapshot.fighters.map((fighter) => fighter.facing),
      [1, -1, -1, 1],
      "each fighter should face its nearest living enemy"
    );
    assert.deepEqual(fightingSnapshot.fighters.map((fighter) => fighter.heroId), [
      HERO_IDS[0],
      HERO_IDS[0],
      HERO_IDS[2],
      HERO_IDS[4]
    ]);

    const roomForWallTest = roomManager.getRoom(created.roomCode);
    const wallTestFighter = roomForWallTest.game.fighters[0];
    const wallTestPlayer = roomForWallTest.players[0];
    const originalX = wallTestFighter.x;
    const wasConnected = wallTestPlayer.connected;
    wallTestPlayer.connected = false;
    wallTestFighter.x = 0;
    stepRoom(roomForWallTest, 1 / config.game.tickRate);
    assert.equal(
      wallTestFighter.x,
      config.game.standingHurtbox.width / 2,
      "fighters must remain fully inside the left wall even while disconnected"
    );
    wallTestFighter.x = originalX;
    wallTestPlayer.connected = wasConnected;

    emitHeld(reconnectPlayer1, 200, { right: true });
    emitHeld(player2, 1, { left: true });
    emitHeld(third, 1, { left: true });
    emitHeld(fifth, 1, { right: true });
    const movedSnapshot = await waitForSnapshot(host, (snapshot) =>
      snapshot.phase === "fighting"
      && snapshot.fighters[0].x > fightingSnapshot.fighters[0].x
      && snapshot.fighters[1].x < fightingSnapshot.fighters[1].x
      && snapshot.fighters[2].x < fightingSnapshot.fighters[2].x
      && snapshot.fighters[3].x > fightingSnapshot.fighters[3].x
    );
    assert.ok(movedSnapshot.tick > fightingSnapshot.tick);

    emitHeld(reconnectPlayer1, 201);
    emitHeld(player2, 2);
    emitHeld(third, 2);
    emitHeld(fifth, 2);
    const movedTowardPlatform = waitForSnapshot(host, (snapshot) =>
      snapshot.phase === "fighting" && snapshot.fighters[0].x >= 290
    );
    emitHeld(reconnectPlayer1, 202, { right: true });
    await movedTowardPlatform;
    emitHeld(reconnectPlayer1, 203);
    reconnectPlayer1.emit("input:action", { seq: 204, action: "jump" });
    const landedSnapshot = await waitForSnapshot(host, (snapshot) =>
      snapshot.phase === "fighting"
      && snapshot.fighters[0].grounded
      && snapshot.fighters[0].platformId === "upper-left"
    );
    assert.equal(landedSnapshot.fighters[0].y, config.arena.platforms[0].y);

    emitHeld(reconnectPlayer1, 205, { crouch: true });
    const droppedSnapshot = await waitForSnapshot(host, (snapshot) =>
      snapshot.phase === "fighting"
      && snapshot.fighters[0].y > config.arena.platforms[0].y + config.arena.platforms[0].height
      && snapshot.fighters[0].platformId !== "upper-left"
    );
    assert.equal(droppedSnapshot.fighters[0].grounded, false);

    emitHeld(fifth, 3, { right: true });
    const disconnectedStatus = new Promise((resolve) => {
      const onStatus = (nextStatus) => {
        const player = nextStatus.players.find((item) => item.slot === 4);
        if (!player || player.connected) return;
        host.off("room:status", onStatus);
        resolve(nextStatus);
      };
      host.on("room:status", onStatus);
    });
    fifth.disconnect();
    await disconnectedStatus;
    assert.deepEqual(roomManager.getRoom(created.roomCode).players[3].heldInputs, {
      left: false,
      right: false,
      crouch: false,
      block: false
    });
    const disconnectedX = roomManager.getRoom(created.roomCode).game.fighters[3].x;
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(roomManager.getRoom(created.roomCode).game.fighters[3].x, disconnectedX);
    const disconnectedKo = await waitForSnapshot(host, (snapshot) =>
      snapshot.phase === "fighting" && snapshot.fighters[3].alive === false
    );
    assert.equal(disconnectedKo.fighters[3].hp, 0);

    let pausedSnapshotCount = 0;
    const countPausedSnapshots = (snapshot) => {
      if (snapshot.paused) pausedSnapshotCount += 1;
    };
    player2.on("state:snapshot", countPausedSnapshots);
    host.disconnect();
    const pausedSnapshot = await waitForSnapshot(player2, (snapshot) => snapshot.paused);
    const pausedTick = pausedSnapshot.tick;
    await new Promise((resolve) => setTimeout(resolve, 150));
    player2.off("state:snapshot", countPausedSnapshots);
    assert.equal(roomManager.getRoom(created.roomCode).game.tick, pausedTick, "simulation tick must pause with the host");
    assert.equal(pausedSnapshotCount, 1, "paused rooms should not rebroadcast an unchanged snapshot each tick");

    const resumedStatus = new Promise((resolve) => {
      const onStatus = (nextStatus) => {
        if (!nextStatus.hostConnected || nextStatus.paused) return;
        hostReconnect.off("room:status", onStatus);
        resolve(nextStatus);
      };
      hostReconnect.on("room:status", onStatus);
    });
    const hostResumeResult = await emitAck(hostReconnect, "host:resume", {
      roomCode: created.roomCode,
      hostToken: created.hostToken
    });
    assert.equal(hostResumeResult.ok, true);
    await resumedStatus;
    const afterResume = await waitForSnapshot(hostReconnect, (snapshot) =>
      !snapshot.paused && snapshot.tick > pausedTick
    );
    assert.equal(afterResume.phase, "fighting");

    const lateJoin = await emitAck(lateJoiner, "player:join", {
      roomCode: created.roomCode,
      name: "Late",
      heroId: HERO_IDS[0]
    });
    assert.equal(lateJoin.error.code, "MATCH_IN_PROGRESS");

    console.log("Multiplayer bot assertions passed");
  } finally {
    host.disconnect();
    player1.disconnect();
    player2.disconnect();
    third.disconnect();
    fourth.disconnect();
    fifth.disconnect();
    fourthReconnect.disconnect();
    reconnectPlayer1.disconnect();
    lateJoiner.disconnect();
    hostReconnect.disconnect();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
