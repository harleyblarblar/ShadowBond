const crypto = require("crypto");
const config = require("../shared/config");
const Maps = require("../shared/maps");

function spawnFor(mapId, slotIndex) {
  const map = Maps.get(mapId === "random" ? "citadel" : mapId);
  const spawn = { ...map.spawns[slotIndex] };
  const halfWidth = config.game.standingHurtbox.width / 2;
  spawn.x = Math.min(config.arena.width - halfWidth, Math.max(halfWidth, spawn.x));
  return spawn;
}

class RoomManager {
  constructor() {
    this.rooms = new Map();
  }

  createRoom(hostSocketId, mapId = "citadel") {
    const roomCode = this.generateUniqueCode();
    const hostToken = crypto.randomBytes(24).toString("base64url");
    const room = {
      code: roomCode,
      mapId,
      hostToken,
      hostSocketId,
      hostConnected: true,
      paused: false,
      hostDisconnectTimer: null,
      idleTimer: null,
      players: Array(config.room.maxPlayers).fill(null),
      lastActivity: Date.now()
    };
    this.rooms.set(roomCode, room);
    this.touch(room);
    return room;
  }

  generateUniqueCode() {
    for (let attempt = 0; attempt < 1000; attempt += 1) {
      let code = "";
      for (let i = 0; i < config.room.codeLength; i += 1) {
        const index = crypto.randomInt(config.room.codeAlphabet.length);
        code += config.room.codeAlphabet[index];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new Error("Unable to allocate a unique room code");
  }

  normalizeCode(roomCode) {
    return typeof roomCode === "string"
      ? roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, config.room.codeLength)
      : "";
  }

  getRoom(roomCode) {
    return this.rooms.get(this.normalizeCode(roomCode));
  }

  touch(room) {
    room.lastActivity = Date.now();
    if (room.idleTimer) clearTimeout(room.idleTimer);
    room.idleTimer = setTimeout(() => {
      this.removeRoom(room.code);
    }, config.room.idleTimeoutMs);
  }

  setMap(room, mapId) {
    room.mapId = mapId;
    for (const player of room.players) {
      if (player) player.spawn = spawnFor(mapId, player.slot - 1);
    }
    this.touch(room);
  }

  joinPlayer(roomCode, name, heroId, sessionToken, socketId) {
    const room = this.getRoom(roomCode);
    if (!room) return { error: "ROOM_NOT_FOUND" };

    if (typeof sessionToken === "string" && sessionToken.length > 0) {
      const slotIndex = room.players.findIndex((player) => player && player.sessionToken === sessionToken);
      if (slotIndex >= 0) {
        const player = room.players[slotIndex];
        const previousSocketId = player.socketId;
        if (player.disconnectTimer) {
          clearTimeout(player.disconnectTimer);
          player.disconnectTimer = null;
        }
        player.socketId = socketId;
        player.name = this.sanitizeName(name, slotIndex);
        player.heroId = heroId;
        player.connected = true;
        player.heartbeatAt = Date.now();
        player.lastSequence = 0;
        player.heldInputs = player.heldInputs || {
          left: false,
          right: false,
          crouch: false,
          block: false
        };
        this.touch(room);
        return {
          slot: slotIndex + 1,
          sessionToken,
          reclaimed: true,
          replacedSocketId: previousSocketId !== socketId ? previousSocketId : null
        };
      }
      return { error: "INVALID_SESSION" };
    }

    if (room.game && room.game.phase !== "lobby") return { error: "MATCH_IN_PROGRESS" };

    const slotIndex = room.players.findIndex((player) => player === null);
    if (slotIndex < 0) return { error: "ROOM_FULL" };

    const spawn = spawnFor(room.mapId, slotIndex);
    const token = crypto.randomBytes(24).toString("base64url");
    room.players[slotIndex] = {
      slot: slotIndex + 1,
      name: this.sanitizeName(name, slotIndex),
      heroId,
      sessionToken: token,
      socketId,
      connected: true,
      ready: false,
      forfeited: false,
      lastLobbyEmoteAt: 0,
      heartbeatAt: Date.now(),
      heldInputs: { left: false, right: false, crouch: false, block: false },
      lastSequence: 0,
      spawn,
      disconnectTimer: null
    };
    this.touch(room);
    return { slot: slotIndex + 1, sessionToken: token };
  }

  sanitizeName(name, slotIndex) {
    const plain = typeof name === "string"
      ? name.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim()
      : "";
    return (plain.slice(0, 12) || `Player ${slotIndex + 1}`);
  }

  resumeHost(roomCode, hostToken, socketId) {
    const room = this.getRoom(roomCode);
    if (!room || room.hostToken !== hostToken) return false;
    room.hostSocketId = socketId;
    room.hostConnected = true;
    room.paused = false;
    if (room.hostDisconnectTimer) {
      clearTimeout(room.hostDisconnectTimer);
      room.hostDisconnectTimer = null;
    }
    this.touch(room);
    return true;
  }

  markHostDisconnected(room, io) {
    room.hostConnected = false;
    room.paused = true;
    this.touch(room);
  }

  clearTimedOutInputs(now = Date.now()) {
    let changed = false;
    for (const room of this.rooms.values()) {
      for (const player of room.players) {
        if (!player || !player.connected || player.heartbeatAt == null) continue;
        if (now - player.heartbeatAt <= config.networking.heartbeatTimeoutMs) continue;
        const held = player.heldInputs;
        if (held.left || held.right || held.crouch || held.block) {
          player.heldInputs = { left: false, right: false, crouch: false, block: false };
          changed = true;
        }
      }
    }
    return changed;
  }

  markPlayerDisconnected(room, player, onExpired) {
    player.connected = false;
    player.heldInputs = { left: false, right: false, crouch: false, block: false };
    const fighter = room.game && room.game.fighters[player.slot - 1];
    if (fighter && fighter.alive) fighter.state = "idle";
    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    const inMatch = room.game && room.game.phase !== "lobby";
    const graceMs = inMatch
      ? config.room.matchDisconnectGraceMs
      : config.room.lobbyDisconnectGraceMs;
    player.disconnectTimer = setTimeout(() => {
      const currentPlayer = room.players[player.slot - 1];
      if (currentPlayer !== player || player.connected) return;
      player.disconnectTimer = null;
      if (inMatch) {
        const fighter = room.game.fighters[player.slot - 1];
        if (fighter) {
          player.forfeited = true;
          fighter.alive = false;
          fighter.hp = 0;
          fighter.state = "defeat";
          fighter.defeatElapsedMs = 0;
        }
      } else {
        room.players[player.slot - 1] = null;
        if (room.game) room.game.fighters[player.slot - 1] = null;
      }
      this.touch(room);
      onExpired();
    }, graceMs);
    if (player.disconnectTimer.unref) player.disconnectTimer.unref();
  }

  status(room) {
    const map = Maps.get(room.mapId === "random" ? "citadel" : room.mapId);
    return {
      hostConnected: room.hostConnected,
      maxPlayers: config.room.maxPlayers,
      phase: room.game ? room.game.phase : "lobby",
      mapId: room.mapId,
      groundY: map.groundY,
      platforms: map.platforms,
      players: room.players
        .filter(Boolean)
        .map((player) => ({
          slot: player.slot,
          name: player.name,
          heroId: player.heroId,
          connected: player.connected,
          ready: player.ready,
          spawn: player.spawn
        })),
      paused: room.paused
    };
  }

  findRoomBySocket(socketId) {
    for (const room of this.rooms.values()) {
      if (room.hostSocketId === socketId) return room;
      if (room.players.some((player) => player && player.socketId === socketId)) return room;
    }
    return null;
  }

  removeRoom(roomCode) {
    const room = this.getRoom(roomCode);
    if (!room) return;
    if (room.idleTimer) clearTimeout(room.idleTimer);
    if (room.hostDisconnectTimer) clearTimeout(room.hostDisconnectTimer);
    for (const player of room.players) {
      if (player && player.disconnectTimer) clearTimeout(player.disconnectTimer);
    }
    this.rooms.delete(room.code);
  }
}

module.exports = RoomManager;
