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
  const { server, roomManager } = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const url = `http://127.0.0.1:${address.port}`;

  const host = createClient(url, { transports: ["websocket"], reconnection: false });
  const player1 = createClient(url, { transports: ["websocket"], reconnection: false });
  const player2 = createClient(url, { transports: ["websocket"], reconnection: false });
  const third = createClient(url, { transports: ["websocket"], reconnection: false });
  const reconnectPlayer1 = createClient(url, { transports: ["websocket"], reconnection: false });

  try {
    await Promise.all([
      waitForConnect(host),
      waitForConnect(player1),
      waitForConnect(player2),
      waitForConnect(third),
      waitForConnect(reconnectPlayer1)
    ]);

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

    const rejoined = await emitAck(reconnectPlayer1, "player:join", {
      roomCode: created.roomCode,
      name: "Alpha Reconnected",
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
    let room = roomManager.getRoom(created.roomCode);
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

    await new Promise((resolve) => setTimeout(resolve, 700));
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

    console.log("Multiplayer bot assertions passed");
  } finally {
    host.disconnect();
    player1.disconnect();
    player2.disconnect();
    third.disconnect();
    reconnectPlayer1.disconnect();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
