const assert = require("node:assert/strict");
const { io: createClient } = require("socket.io-client");
const { createServer } = require("../server");
const config = require("../shared/config");
const Maps = require("../shared/maps");

config.game.countdownSeconds = 0.1;

function connectSocket(url) {
  const socket = createClient(url, {
    reconnection: false,
    timeout: 3000,
    transports: ["websocket"]
  });
  return new Promise((resolve, reject) => {
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} acknowledgement timed out`)), 3000);
    const ack = (response) => {
      clearTimeout(timer);
      resolve(response);
    };
    if (payload === undefined) socket.emit(event, ack);
    else socket.emit(event, payload, ack);
  });
}

function waitForStatus(socket, predicate) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off("room:status", onStatus);
      reject(new Error("Timed out waiting for map room status"));
    }, 3000);
    const onStatus = (status) => {
      if (!predicate(status)) return;
      clearTimeout(timer);
      socket.off("room:status", onStatus);
      resolve(status);
    };
    socket.on("room:status", onStatus);
  });
}

function waitForSnapshot(socket, predicate) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off("state:snapshot", onSnapshot);
      reject(new Error("Timed out waiting for map match snapshot"));
    }, 3000);
    const onSnapshot = (snapshot) => {
      if (!predicate(snapshot)) return;
      clearTimeout(timer);
      socket.off("state:snapshot", onSnapshot);
      resolve(snapshot);
    };
    socket.on("state:snapshot", onSnapshot);
  });
}

function validateMapSpawns() {
  const halfWidth = config.game.standingHurtbox.width / 2;
  for (const map of Maps.list) {
    assert.equal(map.spawns.length, config.room.maxPlayers, `${map.id} must define every player spawn`);
    for (const spawn of map.spawns) {
      assert.ok(spawn.x >= halfWidth && spawn.x <= config.arena.width - halfWidth,
        `${map.id} spawn must stay inside the side walls`);
      if (spawn.platformId) {
        const platform = map.platforms.find((item) => item.id === spawn.platformId);
        assert.ok(platform, `${map.id} spawn must reference a platform`);
        assert.equal(spawn.y, platform.y, `${map.id} platform spawn must use the top surface`);
        assert.ok(spawn.x - halfWidth >= platform.x
          && spawn.x + halfWidth <= platform.x + platform.width,
        `${map.id} fighter must fit on its platform`);
      } else {
        assert.equal(spawn.y, map.groundY, `${map.id} ground spawn must use the floor surface`);
      }
    }
  }
}

async function joinPlayer(socket, roomCode, index) {
  const result = await emitAck(socket, "player:join", {
    roomCode,
    name: `Map ${index + 1}`,
    heroId: "warden"
  });
  assert.ok(result.slot);
  return result;
}

async function runMapMatch(baseUrl, roomManager, mapId) {
  const host = await connectSocket(baseUrl);
  const players = await Promise.all(Array.from({ length: 4 }, () => connectSocket(baseUrl)));
  let roomCode;
  try {
    const created = await emitAck(host, "host:create", { mapId });
    assert.ok(created.roomCode);
    roomCode = created.roomCode;
    const room = roomManager.getRoom(roomCode);
    assert.equal(room.mapId, mapId);

    for (let index = 0; index < players.length; index += 1) {
      await joinPlayer(players[index], roomCode, index);
    }
    const playerMapChange = await emitAck(players[0], "host:setMap", { mapId });
    assert.equal(playerMapChange.error.code, "INVALID_SESSION",
      "player sockets cannot choose the room map");
    const invalidMap = await emitAck(host, "host:setMap", { mapId: "unknown-map" });
    assert.equal(invalidMap.error.code, "INVALID_PAYLOAD", "unknown map IDs must be rejected");

    const selectedStatus = waitForStatus(host, (value) => value.mapId === mapId);
    const selected = await emitAck(host, "host:setMap", { mapId });
    assert.deepEqual(selected, { ok: true, mapId });
    const status = await selectedStatus;
    assert.equal(status.players.length, 4);
    assert.equal(status.mapId, mapId, "room status broadcasts the selected map");
    assert.deepEqual(status.platforms, Maps.get(mapId).platforms);
    assert.deepEqual(status.players.map((player) => player.spawn), Maps.get(mapId).spawns);

    const allReady = waitForStatus(host, (value) =>
      value.players.length === 4 && value.players.every((player) => player.ready)
    );
    for (const player of players) player.emit("player:ready", { ready: true });
    await allReady;

    const fightingSnapshot = waitForSnapshot(host, (snapshot) =>
      snapshot.phase === "fighting" && snapshot.mapId === mapId
    );
    const started = await emitAck(host, "host:start");
    assert.equal(started.ok, true);
    const outsideLobbyChange = await emitAck(host, "host:setMap", { mapId: "citadel" });
    assert.equal(outsideLobbyChange.error.code, "MATCH_IN_PROGRESS",
      "map changes are rejected after the lobby phase");
    const snapshot = await fightingSnapshot;
    assert.equal(snapshot.mapId, mapId, "snapshots identify the simulation map");

    const startTick = room.game.tick;
    await new Promise((resolve) => setTimeout(resolve, 220));
    assert.ok(room.game.tick > startTick, `${mapId} match simulation must keep ticking`);
    const map = Maps.get(mapId);
    const halfWidth = config.game.standingHurtbox.width / 2;
    for (const fighter of room.game.fighters) {
      assert.ok(fighter.x >= halfWidth && fighter.x <= config.arena.width - halfWidth,
        `${mapId} fighter must remain within the side walls`);
      assert.ok(fighter.y >= 0 && fighter.y <= map.groundY,
        `${mapId} fighter must remain above the ground boundary`);
    }
  } finally {
    if (roomCode) roomManager.removeRoom(roomCode);
    for (const player of players) player.disconnect();
    host.disconnect();
  }
}

async function verifyMapChangeRateLimit(baseUrl, roomManager) {
  const host = await connectSocket(baseUrl);
  let roomCode;
  try {
    const created = await emitAck(host, "host:create", { mapId: "citadel" });
    roomCode = created.roomCode;
    for (const mapId of Maps.ids.slice(0, config.networking.mapChangeLimitPerSecond)) {
      const response = await emitAck(host, "host:setMap", { mapId });
      assert.equal(response.ok, true);
    }
    const limited = await emitAck(host, "host:setMap", { mapId: "random" });
    assert.equal(limited.error.code, "RATE_LIMITED", "host map changes must be rate limited");
  } finally {
    if (roomCode) roomManager.removeRoom(roomCode);
    host.disconnect();
  }
}

async function verifyRandomSelection(baseUrl, roomManager) {
  const host = await connectSocket(baseUrl);
  const players = await Promise.all([connectSocket(baseUrl), connectSocket(baseUrl)]);
  let roomCode;
  try {
    const created = await emitAck(host, "host:create", { mapId: "random" });
    roomCode = created.roomCode;
    await Promise.all(players.map((socket, index) => joinPlayer(socket, roomCode, index)));
    const allReady = waitForStatus(host, (status) => status.players.length === 2
      && status.players.every((player) => player.ready));
    players.forEach((socket) => socket.emit("player:ready", { ready: true }));
    await allReady;
    const fightingSnapshot = waitForSnapshot(host, (snapshot) => snapshot.phase === "fighting");
    assert.equal((await emitAck(host, "host:start")).ok, true);
    const snapshot = await fightingSnapshot;
    assert.ok(Maps.isValid(snapshot.mapId), "the server resolves RANDOM to a real map at match start");
    assert.equal(roomManager.getRoom(roomCode).mapId, snapshot.mapId);
  } finally {
    if (roomCode) roomManager.removeRoom(roomCode);
    for (const player of players) player.disconnect();
    host.disconnect();
  }
}

async function main() {
  validateMapSpawns();
  const { server, io, roomManager } = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const mapsResponse = await fetch(`${baseUrl}/shared/maps.js`);
    assert.equal(mapsResponse.status, 200, "shared maps must be served to browsers");
    assert.match(await mapsResponse.text(), /root\.Maps = api/);
    for (const map of Maps.list) {
      await runMapMatch(baseUrl, roomManager, map.id);
    }
    await verifyMapChangeRateLimit(baseUrl, roomManager);
    await verifyRandomSelection(baseUrl, roomManager);
    console.log("Map data and multiplayer assertions passed");
  } finally {
    await new Promise((resolve) => io.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
