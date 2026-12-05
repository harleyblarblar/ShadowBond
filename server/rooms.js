const crypto = require("crypto");
const config = require("../shared/config");

class RoomManager {
  constructor() {
    this.rooms = new Map();
  }

  createRoom(hostSocketId) {
    const roomCode = this.generateUniqueCode();
    const hostToken = crypto.randomBytes(24).toString("base64url");
    const room = {
      code: roomCode,
      hostToken,
      hostSocketId,
      hostConnected: true,
      paused: false,
      hostDisconnectTimer: null,
      idleTimer: null,
      players: [null, null],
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
      this.rooms.delete(room.code);
    }, config.room.idleTimeoutMs);
  }

  joinPlayer(roomCode, name, sessionToken, socketId) {
    const room = this.getRoom(roomCode);
    if (!room) return { error: "ROOM_NOT_FOUND" };

    if (typeof sessionToken === "string" && sessionToken.length > 0) {
      const slotIndex = room.players.findIndex((player) => player && player.sessionToken === sessionToken);
      if (slotIndex >= 0) {
        const previousSocketId = room.players[slotIndex].socketId;
        room.players[slotIndex].socketId = socketId;
        room.players[slotIndex].name = this.sanitizeName(name, slotIndex);
        room.players[slotIndex].connected = true;
        room.players[slotIndex].heartbeatAt = Date.now();
        room.players[slotIndex].heldInputs = room.players[slotIndex].heldInputs || {
          left: false,
          right: false,
          crouch: false,
          block: false
        };
        this.touch(room);
        return {
          slot: slotIndex + 1,
          sessionToken,
          replacedSocketId: previousSocketId !== socketId ? previousSocketId : null
        };
      }
      return { error: "INVALID_SESSION" };
    }

    const slotIndex = room.players.findIndex((player) => player === null);
    if (slotIndex < 0) return { error: "ROOM_FULL" };

    const token = crypto.randomBytes(24).toString("base64url");
    room.players[slotIndex] = {
      slot: slotIndex + 1,
      name: this.sanitizeName(name, slotIndex),
      sessionToken: token,
      socketId,
      connected: true,
      ready: false,
      heartbeatAt: Date.now(),
      heldInputs: { left: false, right: false, crouch: false, block: false },
      lastSequence: 0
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

  status(room) {
    return {
      hostConnected: room.hostConnected,
      players: room.players
        .filter(Boolean)
        .map((player) => ({
          slot: player.slot,
          name: player.name,
          connected: player.connected,
          ready: player.ready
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
    this.rooms.delete(room.code);
  }
}

module.exports = RoomManager;
