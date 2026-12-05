const assert = require("node:assert/strict");
const { io: createClient } = require("socket.io-client");
const { createServer } = require("../server");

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
  const { server } = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const url = `http://127.0.0.1:${address.port}`;

  const host = createClient(url, { transports: ["websocket"], reconnection: false });
  const player1 = createClient(url, { transports: ["websocket"], reconnection: false });
  const player2 = createClient(url, { transports: ["websocket"], reconnection: false });
  const third = createClient(url, { transports: ["websocket"], reconnection: false });

  try {
    await Promise.all([waitForConnect(host), waitForConnect(player1), waitForConnect(player2), waitForConnect(third)]);

    const created = await emitAck(host, "host:create");
    assert.ok(created.roomCode, "host:create must return a room code");
    assert.match(created.roomCode, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/, "room code format");
    assert.ok(created.hostToken, "host:create must return a host token");

    const join1 = await emitAck(player1, "player:join", {
      roomCode: created.roomCode,
      name: "Alpha"
    });
    assert.equal(join1.slot, 1);
    assert.ok(join1.sessionToken);

    const join2 = await emitAck(player2, "player:join", {
      roomCode: created.roomCode,
      name: "Beta"
    });
    assert.equal(join2.slot, 2);
    assert.ok(join2.sessionToken);
    assert.notEqual(join1.sessionToken, join2.sessionToken);
    assert.notEqual(join1.slot, join2.slot);

    const rejected = await emitAck(third, "player:join", {
      roomCode: created.roomCode,
      name: "Intruder"
    });
    assert.equal(rejected.error.code, "ROOM_FULL");

    const statusPromise = new Promise((resolve) => {
      host.once("room:status", resolve);
    });
    player1.emit("player:ready", { ready: true });
    const status = await statusPromise;
    assert.equal(status.players.length, 2);
    assert.deepEqual(status.players.map((player) => player.name), ["Alpha", "Beta"]);
    assert.equal(status.players[0].connected, true);
    assert.equal(status.players[1].connected, true);
    assert.equal(status.players[0].ready, true);

    const resumed = await emitAck(host, "host:resume", {
      roomCode: created.roomCode,
      hostToken: created.hostToken
    });
    assert.equal(resumed.ok, true);

    const missing = await emitAck(third, "player:join", {
      roomCode: "ZZZZZ",
      name: "Nobody"
    });
    assert.equal(missing.error.code, "ROOM_NOT_FOUND");

    console.log("Multiplayer bot assertions passed");
  } finally {
    host.disconnect();
    player1.disconnect();
    player2.disconnect();
    third.disconnect();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
