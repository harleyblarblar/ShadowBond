const config = require("../shared/config");
const { PHASES } = require("../shared/constants");
const Maps = require("../shared/maps");
const {
  getAttackHitbox,
  getHurtbox,
  initializeCombatState,
  stepCombat
} = require("./combat");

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
    defeatElapsedMs: 0,
    hp: config.game.maxHealth,
    meter: 0,
    alive: true,
    grounded: true,
    platformId: spawn.platformId,
    dropThroughElapsedMs: 0,
    dropThroughPlatformId: null,
    crouching: false
  };
  initializeCombatState(fighter);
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
    fighters: Array(config.room.maxPlayers).fill(null),
    roundResult: null,
    roundAdvance: null,
    suddenDeath: false,
    suddenDeathSlots: [],
    winnerSlot: null,
    draw: false
  };
}

function activeHurtbox(fighter) {
  return fighter.crouching
    ? config.game.crouchingHurtbox
    : config.game.standingHurtbox;
}

function clampFighter(fighter) {
  const halfWidth = config.game.standingHurtbox.width / 2;
  const rightLimit = Math.max(halfWidth, config.arena.width - halfWidth);
  fighter.x = Math.min(rightLimit, Math.max(halfWidth, fighter.x));
}

function arenaMapFor(room) {
  return Maps.get(room.mapId === "random" ? "citadel" : room.mapId);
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
    if (!fighter || !fighter.alive || fighter.attackType) continue;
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
  const map = arenaMapFor(room);
  if (fighter.hitstunRemainingMs > 0) {
    fighter.state = "hit";
    return;
  }
  if (fighter.attackType) {
    fighter.state = "attacking";
    return;
  }
  const input = player.heldInputs || {};
  const crouching = input.crouch === true;
  const blocking = input.block === true;
  const direction = input.left === input.right ? 0 : input.left ? -1 : 1;
  const previousY = fighter.y;
  fighter.crouching = crouching;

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
    const support = map.platforms.find((platform) => platform.id === fighter.platformId);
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
    const droppedPlatform = map.platforms.find(
      (platform) => platform.id === fighter.dropThroughPlatformId
    );
    if (droppedPlatform && fighter.y > droppedPlatform.y + droppedPlatform.height) {
      fighter.dropThroughPlatformId = null;
    }
  }

  if (!fighter.grounded && fighter.velocityY >= 0) {
    for (const platform of map.platforms) {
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

  if (fighter.y >= map.groundY) {
    fighter.y = map.groundY;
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

function clearFighterAction(fighter) {
  fighter.attackType = null;
  fighter.attackElapsedMs = 0;
  fighter.attackHitSlots = [];
  fighter.attackPresentationType = null;
  fighter.attackPresentationRemainingMs = 0;
  fighter.attackProgress = 0;
  fighter.hitstunRemainingMs = 0;
  fighter.hitstunDurationMs = 0;
  fighter.state = "idle";
}

function finishMatch(room, winnerSlot, onMatchEvent) {
  const game = room.game;
  if (game.phase === PHASES.MATCH_END) return;
  game.phase = PHASES.MATCH_END;
  game.timer = 0;
  game.countdownRemaining = 0;
  game.winnerSlot = winnerSlot || null;
  game.draw = !winnerSlot;
  game.roundResult = null;
  game.roundAdvance = null;
  game.suddenDeath = false;
  game.suddenDeathSlots = [];
  for (const fighter of game.fighters) {
    if (!fighter) continue;
    const alreadyDefeated = fighter.state === "defeat";
    const defeatElapsedMs = fighter.defeatElapsedMs;
    clearFighterAction(fighter);
    fighter.state = winnerSlot === fighter.slot ? "victory" : "defeat";
    if (fighter.state === "defeat") {
      fighter.defeatElapsedMs = alreadyDefeated ? defeatElapsedMs : 0;
    }
  }
  onMatchEvent({
    type: "matchEnd",
    winnerSlot: game.winnerSlot,
    draw: game.draw,
    score: [...game.score],
    round: game.round
  });
}

function resolveRound(room, winnerSlot, reason, onMatchEvent) {
  const game = room.game;
  if (game.phase !== PHASES.FIGHTING) return;
  if (winnerSlot) game.score[winnerSlot - 1] += 1;
  game.roundResult = {
    round: game.round,
    winnerSlot: winnerSlot || null,
    draw: !winnerSlot,
    reason
  };
  game.roundAdvance = winnerSlot && game.score[winnerSlot - 1] >= config.game.winsToMatch
    ? { type: "matchEnd", winnerSlot }
    : null;
  game.phase = PHASES.ROUND_END;
  game.timer = config.game.roundEndSeconds;
  for (const fighter of game.fighters) {
    if (!fighter) continue;
    clearFighterAction(fighter);
    fighter.state = winnerSlot === fighter.slot
      ? "victory"
      : fighter.alive ? "idle" : "defeat";
  }
  onMatchEvent({
    type: "roundEnd",
    ...game.roundResult,
    score: [...game.score]
  });
}

function resetRoundFighter(player) {
  const fighter = createFighter(player);
  if (player.forfeited) {
    fighter.alive = false;
    fighter.hp = 0;
    fighter.state = "defeat";
  }
  return fighter;
}

function beginRound(room, onMatchEvent, suddenDeathSlots = null) {
  const game = room.game;
  if (suddenDeathSlots) {
    game.suddenDeath = true;
    game.suddenDeathSlots = [...suddenDeathSlots];
    game.round = config.game.maxRounds + 1;
  } else {
    game.suddenDeath = false;
    game.suddenDeathSlots = [];
    game.round += 1;
  }
  game.roundResult = null;
  game.roundAdvance = null;
  game.winnerSlot = null;
  game.draw = false;
  for (let index = 0; index < game.fighters.length; index += 1) {
    const player = room.players[index];
    if (!player) {
      game.fighters[index] = null;
      continue;
    }
    const fighter = resetRoundFighter(player);
    if (suddenDeathSlots && !suddenDeathSlots.includes(fighter.slot)) {
      fighter.alive = false;
      fighter.hp = 0;
      fighter.state = "defeat";
    }
    game.fighters[index] = fighter;
  }
  game.phase = PHASES.COUNTDOWN;
  game.countdownRemaining = config.game.countdownSeconds;
  game.timer = game.countdownRemaining;
  if (suddenDeathSlots) {
    onMatchEvent({ type: "suddenDeath", slots: [...suddenDeathSlots], score: [...game.score] });
  }
}

function startSuddenDeath(room, onMatchEvent) {
  const game = room.game;
  const highestScore = Math.max(...game.score);
  const tiedSlots = game.score
    .map((score, index) => ({ score, slot: index + 1, player: room.players[index] }))
    .filter((entry) => entry.score === highestScore && entry.player && !entry.player.forfeited)
    .map((entry) => entry.slot);
  if (tiedSlots.length === 1) {
    finishMatch(room, tiedSlots[0], onMatchEvent);
    return;
  }
  if (tiedSlots.length === 0) {
    finishMatch(room, null, onMatchEvent);
    return;
  }
  beginRound(room, onMatchEvent, tiedSlots);
}

function advanceRoundEnd(room, dt, onMatchEvent) {
  const game = room.game;
  game.timer = Math.max(0, game.timer - dt);
  if (game.timer > 0) return;
  if (game.roundAdvance?.type === "matchEnd") {
    finishMatch(room, game.roundAdvance.winnerSlot, onMatchEvent);
  } else if (game.round >= config.game.maxRounds) {
    startSuddenDeath(room, onMatchEvent);
  } else {
    beginRound(room, onMatchEvent);
  }
}

function resolveTimeoutWinner(fighters) {
  const present = fighters.filter(Boolean);
  if (!present.length) return null;
  const highestHealth = Math.max(...present.map((fighter) => fighter.hp));
  const leaders = present.filter((fighter) => fighter.hp === highestHealth);
  return leaders.length === 1 ? leaders[0].slot : null;
}

function advanceDefeatAnimations(fighters, dt) {
  const durationMs = config.presentation.defeatAnimationMs;
  for (const fighter of fighters) {
    if (!fighter || fighter.state !== "defeat") continue;
    fighter.defeatElapsedMs = Math.min(durationMs, fighter.defeatElapsedMs + dt * 1000);
  }
}

function stepRoom(room, dt, emitMatchEvent = () => {}) {
  const game = room.game;
  if (!game || room.paused) return;
  game.tick += 1;
  advanceDefeatAnimations(game.fighters, dt);

  if (game.phase === PHASES.ROUND_END) {
    advanceRoundEnd(room, dt, emitMatchEvent);
    return;
  }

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
  if (!game.suddenDeath) game.timer = Math.max(0, game.timer - dt);
  stepCombat(game.fighters, room.players, dt, (event) => {
    emitMatchEvent(event);
    if (game.suddenDeath && event.type === "hit") {
      finishMatch(room, event.attackerSlot, emitMatchEvent);
      return false;
    }
    return game.phase === PHASES.FIGHTING;
  });
  if (game.phase !== PHASES.FIGHTING) return;
  for (let i = 0; i < game.fighters.length; i += 1) {
    const player = room.players[i];
    const fighter = game.fighters[i];
    if (!fighter) continue;
    if (player) moveFighter(room, player, fighter, dt);
    clampFighter(fighter);
  }
  applySoftPush(game.fighters, room.players);
  updateFacing(game.fighters);

  const alive = game.fighters.filter((fighter) => fighter && fighter.alive);
  if (game.suddenDeath && alive.length <= 1) {
    finishMatch(room, alive[0] ? alive[0].slot : null, emitMatchEvent);
  } else if (!game.suddenDeath && (alive.length <= 1 || game.timer === 0)) {
    const winnerSlot = alive.length <= 1
      ? alive[0]?.slot || null
      : resolveTimeoutWinner(game.fighters);
    resolveRound(room, winnerSlot, game.timer === 0 ? "timeout" : "elimination", emitMatchEvent);
  }
}

function snapshotHeroState(fighter) {
  if (fighter.state === "attacking") {
    return ["light", "heavy", "special"].includes(fighter.attackType)
      ? fighter.attackType
      : "idle";
  }
  if (fighter.attackPresentationRemainingMs > 0
    && ["light", "heavy", "special"].includes(fighter.attackPresentationType)) {
    return fighter.attackPresentationType;
  }
  const states = {
    walking: "walk",
    jumping: "jump",
    crouching: "crouch",
    blocking: "block"
  };
  return states[fighter.state] || fighter.state;
}

function normalizedProgress(progress) {
  if (!Number.isFinite(progress)) return 0;
  return Math.max(0, Math.min(1, Math.round(progress * 1000) / 1000));
}

function snapshotAnimationProgress(fighter, state) {
  if (["light", "heavy", "special"].includes(state)) {
    if (fighter.attackType === null && fighter.attackPresentationRemainingMs > 0) return 1;
    return normalizedProgress(fighter.attackProgress || 0);
  }
  if (state === "hit" && fighter.hitstunDurationMs > 0) {
    return normalizedProgress(1 - fighter.hitstunRemainingMs / fighter.hitstunDurationMs);
  }
  if (state === "defeat" && config.presentation.defeatAnimationMs > 0) {
    return normalizedProgress(fighter.defeatElapsedMs / config.presentation.defeatAnimationMs);
  }
  return 0;
}

function createSnapshot(room) {
  const game = room.game;
  return {
    mapId: room.mapId || "citadel",
    tick: game.tick,
    phase: game.phase,
    timer: game.timer,
    round: game.round,
    score: [...game.score],
    paused: room.paused,
    roundResult: game.roundResult ? { ...game.roundResult } : null,
    suddenDeath: game.suddenDeath,
    suddenDeathSlots: [...game.suddenDeathSlots],
    winnerSlot: game.winnerSlot,
    draw: game.draw,
    fighters: game.fighters.map((fighter) => {
      if (!fighter) return null;
      const state = snapshotHeroState(fighter);
      return {
        slot: fighter.slot,
        heroId: fighter.heroId,
        x: fighter.x,
        y: fighter.y,
        facing: fighter.facing,
        state,
        p: snapshotAnimationProgress(fighter, state),
        attackType: fighter.attackType,
        attackProgress: fighter.attackProgress,
        hitbox: getAttackHitbox(fighter),
        hurtbox: getHurtbox(fighter),
        hp: fighter.hp,
        meter: fighter.meter,
        alive: fighter.alive,
        grounded: fighter.grounded,
        platformId: fighter.platformId
      };
    })
  };
}

module.exports = {
  createFighter,
  createGameState,
  createSnapshot,
  finishMatch,
  resolveRound,
  stepRoom,
  updateFacing
};
