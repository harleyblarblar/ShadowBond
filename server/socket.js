const config = require("../shared/config");
const { ERROR_CODES, HERO_IDS } = require("../shared/constants");
const Maps = require("../shared/maps");

function isValidMapChoice(mapId) {
  return mapId === "random" || Maps.isValid(mapId);
}

function createWindowLimiter(windowMs, limit) {
  const timestamps = [];
  return () => {
    const now = Date.now();
    while (timestamps.length && timestamps[0] <= now - windowMs) timestamps.shift();
    if (timestamps.length >= limit) return false;
    timestamps.push(now);
    return true;
  };
}

function validPayload(value, fields) {
  return value !== null && typeof value === "object" && fields.every((field) => Object.prototype.hasOwnProperty.call(value, field));
}

function setupSocket(io, roomManager, gameManager) {
  const heartbeatTimer = setInterval(() => {
    if (!roomManager.clearTimedOutInputs()) return;
    for (const room of roomManager.rooms.values()) {
      io.to(room.code).emit("room:status", roomManager.status(room));
    }
  }, 250);
  heartbeatTimer.unref();

  io.on("connection", (socket) => {
    const ip = socket.handshake.address;
    socket.data.ip = ip;
    socket.data.createLimiter = createWindowLimiter(60 * 1000, config.networking.roomCreateLimitPerMinute);
    socket.data.joinLimiter = createWindowLimiter(60 * 1000, config.networking.joinLimitPerMinute);
    socket.data.mapLimiter = createWindowLimiter(1000, config.networking.mapChangeLimitPerSecond);
    socket.data.inputLimiter = createWindowLimiter(1000, config.networking.inputRateLimitPerSecond);
    socket.data.actionLimiter = createWindowLimiter(1000, config.networking.actionRateLimitPerSecond);
    socket.data.pingLimiter = createWindowLimiter(60 * 1000, config.networking.pingRateLimitPerMinute);

    socket.on("net:ping", (...args) => {
      const ack = args.pop();
      if (typeof ack !== "function") return;
      if (args.length > 0) {
        ack({ error: { code: ERROR_CODES.INVALID_PAYLOAD, message: "net:ping takes no payload" } });
        return;
      }
      if (!socket.data.pingLimiter()) {
        ack({ error: { code: ERROR_CODES.RATE_LIMITED, message: "Ping rate limit exceeded" } });
        return;
      }
      ack({ ok: true });
    });

    socket.on("host:create", (...args) => {
      const ack = args.pop();
      if (typeof ack !== "function") return;
      const payload = args[0] === undefined ? {} : args[0];
      if (!payload || typeof payload !== "object" || Array.isArray(payload)
        || Object.keys(payload).some((key) => key !== "mapId")) {
        ack({ error: { code: ERROR_CODES.INVALID_PAYLOAD, message: "Invalid room creation payload" } });
        return;
      }
      const mapId = payload.mapId === undefined ? "citadel" : payload.mapId;
      if (!isValidMapChoice(mapId)) {
        ack({ error: { code: ERROR_CODES.INVALID_PAYLOAD, message: "Invalid map selection" } });
        return;
      }
      if (!socket.data.createLimiter()) {
        ack({ error: { code: ERROR_CODES.RATE_LIMITED, message: "Too many room creation attempts" } });
        return;
      }
      try {
        const room = roomManager.createRoom(socket.id, mapId);
        gameManager.initializeRoom(room);
        socket.join(room.code);
        socket.data.hostRoomCode = room.code;
        ack({ roomCode: room.code, hostToken: room.hostToken });
        io.to(room.code).emit("room:status", roomManager.status(room));
      } catch (error) {
        ack({ error: { code: ERROR_CODES.INVALID_PAYLOAD, message: error.message } });
      }
    });

    socket.on("host:resume", (payload, ack) => {
      if (!validPayload(payload || {}, ["roomCode", "hostToken"])) {
        if (typeof ack === "function") ack({ error: { code: ERROR_CODES.INVALID_PAYLOAD, message: "Invalid resume payload" } });
        return;
      }
      const hasMapId = Object.prototype.hasOwnProperty.call(payload, "mapId");
      if (hasMapId && !isValidMapChoice(payload.mapId)) {
        if (typeof ack === "function") {
          ack({ error: { code: ERROR_CODES.INVALID_PAYLOAD, message: "Invalid map selection" } });
        }
        return;
      }
      const ok = roomManager.resumeHost(payload.roomCode, payload.hostToken, socket.id);
      if (!ok) {
        if (typeof ack === "function") ack({ error: { code: ERROR_CODES.INVALID_SESSION, message: "Invalid host session" } });
        return;
      }
      const room = roomManager.getRoom(payload.roomCode);
      if (hasMapId && room.game?.phase === "lobby") {
        roomManager.setMap(room, payload.mapId);
        gameManager.refreshLobbyFighters(room);
      }
      socket.join(room.code);
      socket.data.hostRoomCode = room.code;
      if (typeof ack === "function") ack({ ok: true });
      io.to(room.code).emit("room:status", roomManager.status(room));
      gameManager.emitSnapshot(room, socket);
    });

    socket.on("host:setMap", (payload, ack) => {
      if (typeof ack !== "function") return;
      if (!validPayload(payload || {}, ["mapId"]) || Array.isArray(payload)
        || typeof payload.mapId !== "string") {
        ack({ error: { code: ERROR_CODES.INVALID_PAYLOAD, message: "mapId is required" } });
        return;
      }
      const room = socket.data.hostRoomCode
        ? roomManager.getRoom(socket.data.hostRoomCode)
        : null;
      if (!room || room.hostSocketId !== socket.id || !room.hostConnected) {
        ack({ error: { code: ERROR_CODES.INVALID_SESSION, message: "Invalid host session" } });
        return;
      }
      if (!room.game || room.game.phase !== "lobby") {
        ack({ error: { code: ERROR_CODES.MATCH_IN_PROGRESS, message: "Maps can only be changed in the lobby" } });
        return;
      }
      if (!isValidMapChoice(payload.mapId)) {
        ack({ error: { code: ERROR_CODES.INVALID_PAYLOAD, message: "Invalid map selection" } });
        return;
      }
      if (!socket.data.mapLimiter()) {
        ack({ error: { code: ERROR_CODES.RATE_LIMITED, message: "Map change rate limit exceeded" } });
        return;
      }
      roomManager.setMap(room, payload.mapId);
      gameManager.refreshLobbyFighters(room);
      ack({ ok: true, mapId: room.mapId });
      io.to(room.code).emit("room:status", roomManager.status(room));
      gameManager.emitSnapshot(room);
    });

    socket.on("host:start", (ack) => {
      if (typeof ack !== "function") return;
      const room = socket.data.hostRoomCode ? roomManager.getRoom(socket.data.hostRoomCode) : null;
      if (!room || room.hostSocketId !== socket.id || !room.hostConnected) {
        ack({ error: { code: ERROR_CODES.INVALID_SESSION, message: "Invalid host session" } });
        return;
      }
      if (!gameManager.startMatch(room)) {
        ack({
          error: {
            code: ERROR_CODES.NOT_READY,
            message: "At least two connected players must all be READY"
          }
        });
        return;
      }
      roomManager.touch(room);
      ack({ ok: true });
      io.to(room.code).emit("room:status", roomManager.status(room));
      gameManager.emitSnapshot(room);
    });

    socket.on("player:join", (payload, ack) => {
      if (typeof ack !== "function") return;
      if (!validPayload(payload || {}, ["roomCode", "name", "heroId"])) {
        ack({ error: { code: ERROR_CODES.INVALID_PAYLOAD, message: "roomCode, name, and heroId are required" } });
        return;
      }
      if (!socket.data.joinLimiter()) {
        ack({ error: { code: ERROR_CODES.RATE_LIMITED, message: "Too many join attempts" } });
        return;
      }
      if (typeof payload.roomCode !== "string" || typeof payload.name !== "string"
        || typeof payload.heroId !== "string" || !HERO_IDS.includes(payload.heroId)) {
        ack({ error: { code: ERROR_CODES.INVALID_PAYLOAD, message: "Invalid join payload" } });
        return;
      }
      if (payload.name.length > 64) {
        ack({ error: { code: ERROR_CODES.INVALID_PAYLOAD, message: "Name is too long" } });
        return;
      }
      const sessionToken = typeof payload.sessionToken === "string" ? payload.sessionToken : undefined;
      const result = roomManager.joinPlayer(payload.roomCode, payload.name, payload.heroId, sessionToken, socket.id);
      if (result.error) {
        ack({ error: { code: result.error, message: result.error.replace(/_/g, " ") } });
        return;
      }
      const room = roomManager.getRoom(payload.roomCode);
      const player = room.players[result.slot - 1];
      gameManager.addPlayer(room, player);
      socket.join(room.code);
      socket.data.playerRoomCode = room.code;
      socket.data.playerSlot = result.slot;
      if (result.replacedSocketId) {
        const oldSocket = io.sockets.sockets.get(result.replacedSocketId);
        if (oldSocket) oldSocket.disconnect(true);
      }
      ack({ slot: result.slot, sessionToken: result.sessionToken });
      io.to(room.code).emit("room:status", roomManager.status(room));
    });

    socket.on("player:ready", (payload) => {
      if (!validPayload(payload || {}, ["ready"]) || typeof payload.ready !== "boolean") {
        socket.emit("error:notice", { code: ERROR_CODES.INVALID_PAYLOAD, message: "ready must be a boolean" });
        return;
      }
      const room = roomManager.findRoomBySocket(socket.id);
      if (!room) return;
      const player = room.players[socket.data.playerSlot - 1];
      if (!player || player.socketId !== socket.id) return;
      if (!gameManager.setReady(room, player, payload.ready)) {
        socket.emit("error:notice", {
          code: ERROR_CODES.ACTION_REJECTED,
          message: "READY is only available in the lobby or after a match"
        });
        return;
      }
      roomManager.touch(room);
      io.to(room.code).emit("room:status", roomManager.status(room));
      gameManager.emitSnapshot(room);
    });

    socket.on("lobby:emote", (payload, ack) => {
      if (!validPayload(payload || {}, ["emote"])
        || !["victory", "light", "heavy", "special"].includes(payload.emote)) {
        const error = {
          code: ERROR_CODES.INVALID_PAYLOAD,
          message: "emote must be victory, light, heavy, or special"
        };
        if (typeof ack === "function") ack({ error });
        socket.emit("error:notice", error);
        return;
      }

      const room = socket.data.playerRoomCode
        ? roomManager.getRoom(socket.data.playerRoomCode)
        : null;
      const player = room && socket.data.playerSlot
        ? room.players[socket.data.playerSlot - 1]
        : null;
      if (!room || !player || player.socketId !== socket.id) {
        if (typeof ack === "function") {
          ack({ error: { code: ERROR_CODES.INVALID_SESSION, message: "Invalid player session" } });
        }
        return;
      }
      if (!room.game || room.game.phase !== "lobby") {
        if (typeof ack === "function") ack({ ignored: true });
        return;
      }

      const now = Date.now();
      if (now - (player.lastLobbyEmoteAt || 0) < config.lobby.emoteRateLimitMs) {
        const error = {
          code: ERROR_CODES.RATE_LIMITED,
          message: "Lobby emotes are limited to one per second"
        };
        if (typeof ack === "function") ack({ error });
        socket.emit("error:notice", error);
        return;
      }

      player.lastLobbyEmoteAt = now;
      const emote = { slot: player.slot, emote: payload.emote };
      io.to(room.code).emit("lobby:emote", emote);
      if (typeof ack === "function") ack({ ok: true });
    });

    socket.on("input:heartbeat", () => {
      const room = roomManager.findRoomBySocket(socket.id);
      if (room) {
        roomManager.touch(room);
        const player = room.players[socket.data.playerSlot - 1];
        if (player && player.socketId === socket.id) player.heartbeatAt = Date.now();
      }
    });

    socket.on("input:state", (payload) => {
      if (!socket.data.inputLimiter()) {
        socket.emit("error:notice", { code: ERROR_CODES.RATE_LIMITED, message: "Input rate limit exceeded" });
        return;
      }
      const room = roomManager.findRoomBySocket(socket.id);
      const player = room && socket.data.playerSlot
        ? room.players[socket.data.playerSlot - 1]
        : null;
      if (!room || !player || player.socketId !== socket.id) return;
      if (!payload || typeof payload !== "object"
        || !Number.isInteger(payload.seq) || payload.seq < 0
        || typeof payload.left !== "boolean"
        || typeof payload.right !== "boolean"
        || typeof payload.crouch !== "boolean"
        || typeof payload.block !== "boolean") {
        socket.emit("error:notice", { code: ERROR_CODES.INVALID_PAYLOAD, message: "Invalid held-input payload" });
        return;
      }
      if (payload.seq <= (player.lastSequence || 0)) return;
      player.lastSequence = payload.seq;
      player.heldInputs = {
        left: payload.left,
        right: payload.right,
        crouch: payload.crouch,
        block: payload.block
      };
      player.heartbeatAt = Date.now();
    });

    socket.on("input:action", (payload) => {
      if (!socket.data.actionLimiter()) {
        socket.emit("error:notice", { code: ERROR_CODES.RATE_LIMITED, message: "Action rate limit exceeded" });
        return;
      }
      const room = roomManager.findRoomBySocket(socket.id);
      const player = room && socket.data.playerSlot
        ? room.players[socket.data.playerSlot - 1]
        : null;
      if (!room || !player || player.socketId !== socket.id) return;
      const allowed = ["jump", "light", "heavy", "special"];
      if (!payload || typeof payload !== "object"
        || !Number.isInteger(payload.seq) || payload.seq < 0
        || !allowed.includes(payload.action)) {
        socket.emit("error:notice", { code: ERROR_CODES.INVALID_PAYLOAD, message: "Invalid input action" });
        return;
      }
      if (payload.seq <= (player.lastSequence || 0)) return;
      player.lastSequence = payload.seq;
      player.heartbeatAt = Date.now();
      const result = gameManager.handleAction(room, player, payload.action);
      if (!result.ok) {
        socket.emit("error:notice", {
          code: ERROR_CODES.ACTION_REJECTED,
          message: result.reason
        });
      }
    });

    socket.on("host:rematch", (ack) => {
      if (typeof ack !== "function") return;
      const room = socket.data.hostRoomCode ? roomManager.getRoom(socket.data.hostRoomCode) : null;
      if (!room || room.hostSocketId !== socket.id || !room.hostConnected) {
        ack({ error: { code: ERROR_CODES.INVALID_SESSION, message: "Invalid host session" } });
        return;
      }
      if (!gameManager.rematch(room)) {
        ack({ error: { code: ERROR_CODES.ACTION_REJECTED, message: "A rematch is only available after a match" } });
        return;
      }
      roomManager.touch(room);
      ack({ ok: true });
      io.to(room.code).emit("room:status", roomManager.status(room));
      gameManager.emitSnapshot(room);
    });

    socket.on("disconnect", () => {
      const hostRoom = socket.data.hostRoomCode
        ? roomManager.getRoom(socket.data.hostRoomCode)
        : null;
      if (hostRoom && hostRoom.hostSocketId === socket.id) {
        roomManager.markHostDisconnected(hostRoom, io);
        io.to(hostRoom.code).emit("room:status", roomManager.status(hostRoom));
        gameManager.emitSnapshot(hostRoom);
        if (hostRoom.hostDisconnectTimer) clearTimeout(hostRoom.hostDisconnectTimer);
        hostRoom.hostDisconnectTimer = setTimeout(() => {
          roomManager.removeRoom(hostRoom.code);
          io.to(hostRoom.code).emit("error:notice", {
            code: "ROOM_NOT_FOUND",
            message: "Room ended after host disconnected"
          });
        }, config.room.hostDisconnectTimeoutMs);
      }

      const playerRoomCode = socket.data.playerRoomCode;
      const room = playerRoomCode ? roomManager.getRoom(playerRoomCode) : null;
      if (room && socket.data.playerSlot) {
        const player = room.players[socket.data.playerSlot - 1];
        if (player && player.socketId === socket.id) {
          roomManager.markPlayerDisconnected(room, player, () => {
            io.to(room.code).emit("room:status", roomManager.status(room));
            const fighter = room.game && room.game.fighters[player.slot - 1];
            if (fighter && room.game.phase !== "lobby") {
              const wasAlive = fighter.alive;
              io.to(room.code).emit("match:event", {
                type: "ko",
                targetSlot: player.slot,
                reason: "disconnect",
                x: fighter.x,
                y: fighter.y
              });
              if (wasAlive) {
                fighter.defeatElapsedMs = 0;
              }
              gameManager.emitSnapshot(room);
            }
          });
          roomManager.touch(room);
          io.to(room.code).emit("room:status", roomManager.status(room));
          gameManager.emitSnapshot(room);
        }
      }
    });
  });
}

module.exports = setupSocket;
