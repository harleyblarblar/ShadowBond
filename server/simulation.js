const config = require("../shared/config");
const { PHASES } = require("../shared/constants");

function createFighter(player) {
  const spawn = player.spawn;
  const fighter = {
    slot: player.slot,
    heroId: player.heroId,
    x: spawn.x,
    y: spawn.y,
    velocityY: 0,
    facing: 1,
    state: "idle",
    attackType: null,
    attackProgress: 0,
    hp: config.game.maxHealth,
    meter: 0,
    alive: true,
    grounded: true,
    platformId: spawn.platformId,
    dropThroughElapsedMs: 0,
    dropThroughPlatformId: null
  };
  clampFighter(fighter);
  return fighter;
}

function createGameState() {
  return {
    tick: 0,
    phase: PHASES.LOBBY,
    timer: config.game.roundSeconds,
    countdownRemaining: 0,
    round: 1,
    score: Array(config.room.maxPlayers).fill(0),
    fighters: Array(config.room.maxPlayers).fill(null)
  };
}

function activeHurtbox(fighter) {
  return fighter.state === "crouching"
    ? config.game.crouchingHurtbox
    : config.game.standingHurtbox;
}

function clampFighter(fighter) {
  const halfWidth = config.game.standingHurtbox.width / 2;
  const rightLimit = Math.max(halfWidth, config.arena.width - halfWidth);
  fighter.x = Math.min(rightLimit, Math.max(halfWidth, fighter.x));
}

function horizontalOverlap(a, b) {
  return Math.abs(a.x - b.x)
    < (config.game.standingHurtbox.width + config.game.standingHurtbox.width) / 2;
}

function verticalOverlap(a, b) {
  const aBox = activeHurtbox(a);
  const bBox = activeHurtbox(b);
  const aTop = a.y - aBox.height;
  const bTop = b.y - bBox.height;
  return aTop < b.y && bTop < a.y;
}

function updateFacing(fighters) {
  for (const fighter of fighters) {
    if (!fighter || !fighter.alive) continue;
    let nearest = null;
    let nearestDistance = Infinity;
    for (const enemy of fighters) {
      if (!enemy || !enemy.alive || enemy.slot === fighter.slot) continue;
      const dx = enemy.x - fighter.x;
      const dy = enemy.y - fighter.y;
      const distance = dx * dx + dy * dy;
      if (distance < nearestDistance) {
        nearest = enemy;
        nearestDistance = distance;
      }
    }
    if (nearest && nearest.x !== fighter.x) fighter.facing = nearest.x > fighter.x ? 1 : -1;
  }
}

function applySoftPush(fighters, players) {
  const halfWidth = config.game.standingHurtbox.width / 2;
  for (let i = 0; i < fighters.length; i += 1) {
    const a = fighters[i];
    if (!a || !a.alive) continue;
    for (let j = i + 1; j < fighters.length; j += 1) {
      const b = fighters[j];
      if (!b || !b.alive || !verticalOverlap(a, b)) continue;
      const dx = b.x - a.x;
      const overlap = halfWidth * 2 - Math.abs(dx);
      if (overlap <= 0) continue;
      const direction = dx === 0 ? (a.slot < b.slot ? 1 : -1) : Math.sign(dx);
      const separation = overlap * config.game.softPushRatio;
      const aConnected = Boolean(players[i] && players[i].connected);
      const bConnected = Boolean(players[j] && players[j].connected);
      if (aConnected && bConnected) {
        a.x -= direction * separation / 2;
        b.x += direction * separation / 2;
      } else if (aConnected) {
        a.x -= direction * separation;
      } else if (bConnected) {
        b.x += direction * separation;
      }
      clampFighter(a);
      clampFighter(b);
    }
  }
}

function moveFighter(room, player, fighter, dt) {
  if (!fighter.alive || !player.connected || room.paused) return;
  const input = player.heldInputs || {};
  const crouching = input.crouch === true;
  const blocking = input.block === true;
  const direction = input.left === input.right ? 0 : input.left ? -1 : 1;
  const previousY = fighter.y;

  if (fighter.grounded && fighter.platformId && crouching) {
    fighter.dropThroughElapsedMs += dt * 1000;
    if (fighter.dropThroughElapsedMs >= config.game.platformDropHoldMs) {
      fighter.dropThroughPlatformId = fighter.platformId;
      fighter.platformId = null;
      fighter.grounded = false;
      fighter.y += 1;
    }
  } else if (!crouching) {
    fighter.dropThroughElapsedMs = 0;
  }

  const canMoveHorizontally = !blocking;
  if (canMoveHorizontally) fighter.x += direction * config.game.walkSpeed * dt;
  clampFighter(fighter);

  if (fighter.grounded && fighter.platformId) {
    const support = config.arena.platforms.find((platform) => platform.id === fighter.platformId);
    const halfWidth = config.game.standingHurtbox.width / 2;
    if (!support || fighter.x + halfWidth <= support.x || fighter.x - halfWidth >= support.x + support.width) {
      fighter.grounded = false;
      fighter.platformId = null;
    }
  }

  if (!fighter.grounded) {
    fighter.velocityY += config.game.gravity * dt;
    fighter.y += fighter.velocityY * dt;
  }

  if (fighter.dropThroughPlatformId) {
    const droppedPlatform = config.arena.platforms.find(
      (platform) => platform.id === fighter.dropThroughPlatformId
    );
    if (droppedPlatform && fighter.y > droppedPlatform.y + droppedPlatform.height) {
      fighter.dropThroughPlatformId = null;
    }
  }

  if (!fighter.grounded && fighter.velocityY >= 0) {
    for (const platform of config.arena.platforms) {
      if (platform.id === fighter.dropThroughPlatformId) continue;
      if (previousY > platform.y || fighter.y < platform.y) continue;
      const halfWidth = config.game.standingHurtbox.width / 2;
      if (fighter.x + halfWidth <= platform.x || fighter.x - halfWidth >= platform.x + platform.width) continue;
      fighter.y = platform.y;
      fighter.velocityY = 0;
      fighter.grounded = true;
      fighter.platformId = platform.id;
      fighter.dropThroughElapsedMs = 0;
      break;
    }
  }

  if (fighter.y >= config.arena.groundY) {
    fighter.y = config.arena.groundY;
    fighter.velocityY = 0;
    fighter.grounded = true;
    fighter.platformId = null;
    fighter.dropThroughElapsedMs = 0;
    fighter.dropThroughPlatformId = null;
  }

  if (blocking) fighter.state = "blocking";
  else if (!fighter.grounded) fighter.state = "jumping";
  else if (crouching) fighter.state = "crouching";
  else if (canMoveHorizontally && direction !== 0) fighter.state = "walking";
  else fighter.state = "idle";
}

function stepRoom(room, dt) {
  const game = room.game;
  if (!game || room.paused) return;
  game.tick += 1;

  if (game.phase === PHASES.COUNTDOWN) {
    game.countdownRemaining = Math.max(0, game.countdownRemaining - dt);
    game.timer = game.countdownRemaining;
    updateFacing(game.fighters);
    if (game.countdownRemaining === 0) {
      game.phase = PHASES.FIGHTING;
      game.timer = config.game.roundSeconds;
    }
    return;
  }

  if (game.phase !== PHASES.FIGHTING) return;
  game.timer = Math.max(0, game.timer - dt);
  for (let i = 0; i < game.fighters.length; i += 1) {
    const player = room.players[i];
    const fighter = game.fighters[i];
    if (!fighter) continue;
    if (player) moveFighter(room, player, fighter, dt);
    clampFighter(fighter);
  }
  applySoftPush(game.fighters, room.players);
  updateFacing(game.fighters);
}

function createSnapshot(room) {
  const game = room.game;
  return {
    tick: game.tick,
    phase: game.phase,
    timer: game.timer,
    round: game.round,
    score: [...game.score],
    paused: room.paused,
    fighters: game.fighters.map((fighter) => fighter && ({
      slot: fighter.slot,
      heroId: fighter.heroId,
      x: fighter.x,
      y: fighter.y,
      facing: fighter.facing,
      state: fighter.state,
      p: Number.isFinite(fighter.attackProgress)
        ? Math.max(0, Math.min(1, fighter.attackProgress))
        : 0,
      attackType: fighter.attackType,
      attackProgress: fighter.attackProgress,
      hp: fighter.hp,
      meter: fighter.meter,
      alive: fighter.alive,
      grounded: fighter.grounded,
      platformId: fighter.platformId
    }))
  };
}

module.exports = {
  createFighter,
  createGameState,
  createSnapshot,
  stepRoom,
  updateFacing
};
