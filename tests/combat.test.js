const assert = require("node:assert/strict");
const config = require("../shared/config");
const Maps = require("../shared/maps");
const { PHASES } = require("../shared/constants");
const {
  createFighter,
  createGameState,
  createSnapshot,
  stepRoom
} = require("../server/simulation");
const { startAttack, stepCombat } = require("../server/combat");
const citadel = Maps.get("citadel");

function createFixture(slotCount = 4) {
  const players = Array(config.room.maxPlayers).fill(null);
  const game = createGameState();
  for (let index = 0; index < slotCount; index += 1) {
    const spawn = { ...citadel.spawns[index] };
    players[index] = {
      slot: index + 1,
      heroId: "warden",
      spawn,
      connected: true,
      forfeited: false,
      heldInputs: { left: false, right: false, crouch: false, block: false }
    };
    game.fighters[index] = createFighter(players[index]);
  }
  return { players, game, mapId: citadel.id, paused: false };
}

function settleAttack(fighters, players, frames = 30) {
  const events = [];
  for (let frame = 0; frame < frames; frame += 1) {
    stepCombat(fighters, players, 1 / config.game.tickRate, (event) => events.push(event));
  }
  return events;
}

function testMultiTargetMeterAndHitstun() {
  const room = createFixture();
  const [attacker, first, second, third] = room.game.fighters;
  attacker.x = 500;
  attacker.y = citadel.groundY;
  attacker.facing = 1;
  first.x = 550;
  second.x = 590;
  third.x = 610;
  for (const target of [first, second, third]) target.y = citadel.groundY;

  assert.equal(startAttack(attacker, "light", false).ok, true);
  const events = [];
  let observedHitstun = false;
  for (let frame = 0; frame < 30; frame += 1) {
    stepCombat(room.game.fighters, room.players, 1 / config.game.tickRate, (event) => {
      events.push(event);
      if (event.type === "hit" && event.targetSlot === 2) {
        observedHitstun = first.hitstunRemainingMs > 0;
      }
    });
  }
  assert.deepEqual([first.hp, second.hp, third.hp], [950, 950, 950]);
  assert.equal(attacker.meter, config.game.attacks.light.meterGain * 3);
  assert.equal(observedHitstun, true, "unblocked hits must start configured hitstun");
  const hitTargets = events.filter((event) => event.type === "hit").map((event) => event.targetSlot);
  assert.deepEqual(hitTargets, [2, 3, 4], "one attack can hit each enemy once and multiple enemies overall");
}

function testBlockingAndSpecialMeter() {
  const room = createFixture(2);
  const [attacker, defender] = room.game.fighters;
  attacker.x = 500;
  defender.x = 550;
  attacker.y = defender.y = citadel.groundY;
  room.players[1].heldInputs.block = true;

  assert.equal(startAttack(attacker, "light", false).ok, true);
  settleAttack(room.game.fighters, room.players);
  const blockedDamage = Math.round(
    config.game.attacks.light.damage * (1 - config.game.blockDamageReduction)
  );
  assert.equal(defender.hp, config.game.maxHealth - blockedDamage);
  assert.equal(attacker.meter, 0, "blocked attacks grant no meter");
  assert.equal(defender.x, 550 + config.game.attacks.light.knockback * config.game.blockKnockbackRatio);

  room.players[1].heldInputs.block = false;
  attacker.x = 500;
  defender.x = 550;
  attacker.meter = config.game.attacks.special.meterCost - 1;
  const rejected = startAttack(attacker, "special", false);
  assert.equal(rejected.ok, false);
  assert.match(rejected.reason, /full meter/i);
  assert.equal(attacker.meter, config.game.attacks.special.meterCost - 1);

  attacker.attackType = null;
  attacker.attackCooldowns.special = 0;
  attacker.meter = config.game.attacks.special.meterCost;
  assert.equal(startAttack(attacker, "special", false).ok, true);
  settleAttack(room.game.fighters, room.players, Math.ceil(
    (config.game.attacks.special.startupMs + config.game.attacks.special.activeMs)
      / 1000 * config.game.tickRate
  ));
  assert.equal(defender.hp, config.game.maxHealth - blockedDamage - config.game.attacks.special.damage);
  assert.equal(attacker.meter, 0, "special spends the full meter and grants none back");
}

function testCooldownAndAttackRecovery() {
  const room = createFixture(2);
  const [fighter] = room.game.fighters;
  assert.equal(startAttack(fighter, "heavy", false).ok, true);
  const framesForRecovery = Math.ceil(
    (config.game.attacks.heavy.startupMs
      + config.game.attacks.heavy.activeMs
      + config.game.attacks.heavy.recoveryMs)
      / 1000 * config.game.tickRate
  );
  settleAttack(room.game.fighters, room.players, framesForRecovery + 1);
  const cooldown = startAttack(fighter, "heavy", false);
  assert.equal(cooldown.ok, false);
  assert.match(cooldown.reason, /cooldown/i);
  settleAttack(room.game.fighters, room.players, Math.ceil(
    config.game.attacks.heavy.cooldownMs / 1000 * config.game.tickRate
  ));
  assert.equal(startAttack(fighter, "heavy", false).ok, true);
}

function testSnapshotHeroAnimationProgress() {
  const room = createFixture(2);
  room.game.phase = PHASES.FIGHTING;
  const [attacker, target] = room.game.fighters;
  attacker.x = 400;
  target.x = 900;
  assert.equal(startAttack(attacker, "heavy", false).ok, true);

  const initialSnapshot = createSnapshot(room);
  assert.equal(initialSnapshot.fighters[0].state, "heavy");
  assert.equal(initialSnapshot.fighters[0].p, 0);
  assert.ok(initialSnapshot.fighters.filter(Boolean).every((fighter) =>
    fighter && typeof fighter.state === "string" && Number.isFinite(fighter.p)
  ));

  stepRoom(room, 6 / config.game.tickRate);
  const attackSnapshot = createSnapshot(room);
  assert.equal(attackSnapshot.fighters[0].state, "heavy");
  assert.ok(attackSnapshot.fighters[0].p > 0 && attackSnapshot.fighters[0].p < 1);
  assert.ok(attackSnapshot.fighters[0].p <= 1);
  for (let frame = 6; frame < Math.ceil(
    (config.game.attacks.heavy.startupMs
      + config.game.attacks.heavy.activeMs
      + config.game.attacks.heavy.recoveryMs)
      / 1000 * config.game.tickRate
  ); frame += 1) {
    stepRoom(room, 1 / config.game.tickRate);
  }
  stepRoom(room, 1 / config.game.tickRate);
  const completedAttack = createSnapshot(room).fighters[0];
  assert.equal(completedAttack.state, "heavy");
  assert.equal(completedAttack.p, 1);
  assert.equal(attacker.attackType, null, "the presentation tail must not extend gameplay recovery");

  target.state = "hit";
  target.hitstunDurationMs = config.game.attacks.heavy.hitstunMs;
  target.hitstunRemainingMs = target.hitstunDurationMs / 2;
  const hitSnapshot = createSnapshot(room);
  assert.equal(hitSnapshot.fighters[1].state, "hit");
  assert.equal(hitSnapshot.fighters[1].p, 0.5);

  target.alive = false;
  target.hp = 0;
  target.state = "defeat";
  target.defeatElapsedMs = config.presentation.defeatAnimationMs / 2;
  const defeatSnapshot = createSnapshot(room);
  assert.equal(defeatSnapshot.fighters[1].state, "defeat");
  assert.equal(defeatSnapshot.fighters[1].p, 0.5);

  room.game.phase = PHASES.ROUND_END;
  room.game.timer = config.game.roundEndSeconds;
  stepRoom(room, config.presentation.defeatAnimationMs / 1000);
  const completedDeath = createSnapshot(room);
  assert.equal(completedDeath.fighters[1].state, "defeat");
  assert.equal(completedDeath.fighters[1].p, 1);
  stepRoom(room, 0.25);
  assert.equal(createSnapshot(room).fighters[1].p, 1);

  stepRoom(room, config.game.roundEndSeconds);
  const nextRound = createSnapshot(room);
  assert.equal(nextRound.phase, PHASES.COUNTDOWN);
  assert.equal(nextRound.fighters[1].state, "idle");
}

function testTimeoutAndSuddenDeath() {
  const timeoutRoom = createFixture(2);
  timeoutRoom.game.phase = PHASES.FIGHTING;
  timeoutRoom.game.timer = 1 / config.game.tickRate;
  timeoutRoom.game.fighters[0].hp = 600;
  timeoutRoom.game.fighters[1].hp = 550;
  stepRoom(timeoutRoom, 1 / config.game.tickRate);
  assert.equal(timeoutRoom.game.phase, PHASES.ROUND_END);
  assert.equal(timeoutRoom.game.roundResult.winnerSlot, 1);
  assert.equal(timeoutRoom.game.score[0], 1);

  const drawRoom = createFixture(2);
  drawRoom.game.phase = PHASES.FIGHTING;
  drawRoom.game.timer = 1 / config.game.tickRate;
  drawRoom.game.fighters[0].hp = 500;
  drawRoom.game.fighters[1].hp = 500;
  stepRoom(drawRoom, 1 / config.game.tickRate);
  assert.equal(drawRoom.game.roundResult.draw, true);
  assert.deepEqual(drawRoom.game.score, [0, 0, 0, 0]);

  const suddenDeathRoom = createFixture();
  suddenDeathRoom.game.phase = PHASES.ROUND_END;
  suddenDeathRoom.game.round = config.game.maxRounds;
  suddenDeathRoom.game.timer = 1 / config.game.tickRate;
  suddenDeathRoom.game.score = [1, 1, 0, 0];
  const events = [];
  stepRoom(suddenDeathRoom, 1 / config.game.tickRate, (event) => events.push(event));
  assert.equal(suddenDeathRoom.game.phase, PHASES.COUNTDOWN);
  assert.equal(suddenDeathRoom.game.suddenDeath, true);
  assert.deepEqual(suddenDeathRoom.game.suddenDeathSlots, [1, 2]);
  assert.equal(suddenDeathRoom.game.fighters[2].alive, false);
  assert.equal(events[0].type, "suddenDeath");

  stepRoom(suddenDeathRoom, config.game.countdownSeconds);
  const [attacker, defender] = suddenDeathRoom.game.fighters;
  attacker.x = 500;
  defender.x = 550;
  attacker.y = defender.y = citadel.groundY;
  attacker.facing = 1;
  assert.equal(startAttack(attacker, "light", false).ok, true);
  for (let frame = 0; frame < Math.ceil(
    config.game.attacks.light.startupMs / 1000 * config.game.tickRate
  ) + 1 && suddenDeathRoom.game.phase !== PHASES.MATCH_END; frame += 1) {
    stepRoom(suddenDeathRoom, 1 / config.game.tickRate, (event) => events.push(event));
  }
  assert.equal(suddenDeathRoom.game.phase, PHASES.MATCH_END);
  assert.equal(suddenDeathRoom.game.winnerSlot, 1);
  assert.deepEqual(suddenDeathRoom.game.score, [1, 1, 0, 0]);
}

function testBestOfThreeAndRoundReset() {
  const room = createFixture(2);
  room.game.phase = PHASES.FIGHTING;
  room.game.round = 1;
  room.game.score[0] = 1;
  const events = [];
  const { resolveRound } = require("../server/simulation");
  resolveRound(room, 1, "elimination", (event) => events.push(event));
  assert.equal(room.game.score[0], config.game.winsToMatch);
  stepRoom(room, config.game.roundEndSeconds, (event) => events.push(event));
  assert.equal(room.game.phase, PHASES.MATCH_END);
  assert.equal(room.game.winnerSlot, 1);
  assert.equal(events[0].type, "roundEnd");
  assert.equal(events[1].type, "matchEnd");
}

testMultiTargetMeterAndHitstun();
testBlockingAndSpecialMeter();
testCooldownAndAttackRecovery();
testSnapshotHeroAnimationProgress();
testTimeoutAndSuddenDeath();
testBestOfThreeAndRoundReset();
console.log("Combat unit assertions passed");
