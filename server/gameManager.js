const config = require("../shared/config");
const { PHASES } = require("../shared/constants");
const {
  createFighter,
  createGameState,
  createSnapshot,
  stepRoom
} = require("./simulation");

class GameManager {
  constructor(io, roomManager) {
    this.io = io;
    this.roomManager = roomManager;
    this.ticksPerSnapshot = Math.max(1, Math.round(config.game.tickRate / config.game.snapshotRate));
    this.timer = setInterval(() => this.tick(), 1000 / config.game.tickRate);
    this.timer.unref();
  }

  initializeRoom(room) {
    room.game = createGameState();
  }

  addPlayer(room, player) {
    if (!room.game) this.initializeRoom(room);
    const fighterIndex = player.slot - 1;
    if (!room.game.fighters[fighterIndex]) room.game.fighters[fighterIndex] = createFighter(player);
    else room.game.fighters[fighterIndex].heroId = player.heroId;
  }

  removeLobbyPlayer(room, player) {
    if (room.game && room.game.phase === PHASES.LOBBY) {
      room.game.fighters[player.slot - 1] = null;
    }
  }

  setReady(room, player, ready) {
    if (room.game.phase !== PHASES.LOBBY) return false;
    player.ready = ready;
    return true;
  }

  startMatch(room) {
    const joined = room.players.filter(Boolean);
    if (!room.game || room.game.phase !== PHASES.LOBBY || joined.length < 2) return false;
    if (!joined.every((player) => player.connected && player.ready)) return false;
    room.game.phase = PHASES.COUNTDOWN;
    room.game.countdownRemaining = config.game.countdownSeconds;
    room.game.timer = room.game.countdownRemaining;
    return true;
  }

  handleAction(room, player, action) {
    if (action !== "jump" || room.game.phase !== PHASES.FIGHTING) return;
    const fighter = room.game.fighters[player.slot - 1];
    if (!fighter || !fighter.alive || !player.connected || !fighter.grounded) return;
    fighter.velocityY = -config.game.jumpVelocity;
    fighter.grounded = false;
    fighter.platformId = null;
    fighter.dropThroughElapsedMs = 0;
    fighter.state = "jumping";
  }

  tick() {
    for (const room of this.roomManager.rooms.values()) {
      if (!room.game || room.paused) continue;
      stepRoom(room, 1 / config.game.tickRate);
      if (room.game.tick % this.ticksPerSnapshot === 0) {
        this.io.to(room.code).emit("state:snapshot", createSnapshot(room));
      }
    }
  }

  emitSnapshot(room, socket) {
    if (!room.game) return;
    if (socket) socket.emit("state:snapshot", createSnapshot(room));
    else this.io.to(room.code).emit("state:snapshot", createSnapshot(room));
  }

  dispose() {
    clearInterval(this.timer);
  }
}

module.exports = GameManager;
