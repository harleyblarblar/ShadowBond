const config = require("../shared/config");
const { PHASES } = require("../shared/constants");
const Maps = require("../shared/maps");
const {
  createFighter,
  createGameState,
  createSnapshot,
  stepRoom
} = require("./simulation");
const { startAttack } = require("./combat");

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
    if (!room.game) return false;
    if (room.game.phase === PHASES.MATCH_END) {
      player.ready = ready;
      const joined = room.players.filter(Boolean);
      if (ready && joined.length >= 2 && joined.every((item) => item.connected && item.ready)) {
        this.resetMatch(room);
      }
      return true;
    }
    if (room.game.phase !== PHASES.LOBBY) return false;
    player.ready = ready;
    return true;
  }

  startMatch(room) {
    const joined = room.players.filter(Boolean);
    if (!room.game || room.game.phase !== PHASES.LOBBY || joined.length < 2) return false;
    if (!joined.every((player) => player.connected && player.ready)) return false;
    if (room.mapId === "random") this.roomManager.setMap(room, Maps.random());
    this.resetMatch(room);
    return true;
  }

  refreshLobbyFighters(room) {
    if (!room.game || room.game.phase !== PHASES.LOBBY) return;
    room.game.fighters = room.players.map((player) => player ? createFighter(player) : null);
  }

  resetMatch(room) {
    room.game = createGameState();
    for (let index = 0; index < room.players.length; index += 1) {
      const player = room.players[index];
      if (!player) continue;
      player.ready = false;
      if (player.connected) player.forfeited = false;
      const fighter = createFighter(player);
      if (player.forfeited) {
        fighter.alive = false;
        fighter.hp = 0;
        fighter.state = "defeat";
      }
      room.game.fighters[index] = fighter;
    }
    room.game.phase = PHASES.COUNTDOWN;
    room.game.countdownRemaining = config.game.countdownSeconds;
    room.game.timer = room.game.countdownRemaining;
  }

  rematch(room) {
    if (!room.game || room.game.phase !== PHASES.MATCH_END) return false;
    this.resetMatch(room);
    return true;
  }

  handleAction(room, player, action) {
    if (!room.game || room.paused || room.game.phase !== PHASES.FIGHTING) {
      return { ok: false, reason: "Match is not accepting actions" };
    }
    const fighter = room.game.fighters[player.slot - 1];
    if (!fighter || !fighter.alive || !player.connected) {
      return { ok: false, reason: "Fighter is not active" };
    }
    if (room.game.suddenDeath && !room.game.suddenDeathSlots.includes(player.slot)) {
      return { ok: false, reason: "Fighter is not in sudden death" };
    }
    if (action === "jump") {
      if (player.heldInputs.block || fighter.state === "blocking" || fighter.attackType
        || fighter.hitstunRemainingMs > 0 || !fighter.grounded) {
        return { ok: false, reason: "Jump is unavailable in the current state" };
      }
      fighter.velocityY = -config.game.jumpVelocity;
      fighter.grounded = false;
      fighter.platformId = null;
      fighter.dropThroughElapsedMs = 0;
      fighter.state = "jumping";
      return { ok: true };
    }
    return startAttack(fighter, action, Boolean(player.heldInputs.block));
  }

  tick() {
    for (const room of this.roomManager.rooms.values()) {
      if (!room.game || room.paused) continue;
      const previousPhase = room.game.phase;
      stepRoom(room, 1 / config.game.tickRate, (event) => {
        this.io.to(room.code).emit("match:event", event);
      });
      if (room.game.phase !== previousPhase) {
        this.io.to(room.code).emit("room:status", this.roomManager.status(room));
        this.emitSnapshot(room);
      } else if (room.game.tick % this.ticksPerSnapshot === 0) {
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
