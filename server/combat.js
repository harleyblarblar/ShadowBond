const config = require("../shared/config");

const attackNames = Object.keys(config.game.attacks);

function initializeCombatState(fighter) {
  fighter.attackElapsedMs = 0;
  fighter.attackCooldowns = Object.fromEntries(attackNames.map((name) => [name, 0]));
  fighter.attackHitSlots = [];
  fighter.attackPresentationType = null;
  fighter.attackPresentationRemainingMs = 0;
  fighter.attackFacing = fighter.facing;
  fighter.hitstunRemainingMs = 0;
  fighter.hitstunDurationMs = 0;
  fighter.crouching = false;
  return fighter;
}

function startAttack(fighter, action, blocking) {
  const attack = config.game.attacks[action];
  if (!attack) return { ok: false, reason: "Unknown attack" };
  if (!fighter.alive) return { ok: false, reason: "Fighter is knocked out" };
  if (blocking) return { ok: false, reason: "Cannot attack while blocking" };
  if (fighter.attackType || fighter.hitstunRemainingMs > 0) {
    return { ok: false, reason: "Fighter is recovering from an attack" };
  }
  if (fighter.attackCooldowns[action] > 0) return { ok: false, reason: `${action} is on cooldown` };
  if (attack.meterCost && fighter.meter < attack.meterCost) {
    return { ok: false, reason: "Special requires a full meter" };
  }

  if (attack.meterCost) fighter.meter -= attack.meterCost;
  fighter.attackCooldowns[action] = attack.cooldownMs;
  fighter.attackElapsedMs = 0;
  fighter.attackHitSlots = [];
  fighter.attackFacing = fighter.facing;
  fighter.attackType = action;
  fighter.attackProgress = 0;
  fighter.attackPresentationType = null;
  fighter.attackPresentationRemainingMs = 0;
  fighter.state = "attacking";
  return { ok: true };
}

function attackIsActive(fighter) {
  const attack = fighter.attackType && config.game.attacks[fighter.attackType];
  return Boolean(attack
    && fighter.attackElapsedMs >= attack.startupMs
    && fighter.attackElapsedMs < attack.startupMs + attack.activeMs);
}

function getAttackHitbox(fighter) {
  if (!attackIsActive(fighter)) return null;
  const attack = config.game.attacks[fighter.attackType];
  const bodyHeight = config.game.standingHurtbox.height;
  return {
    x: fighter.attackFacing > 0 ? fighter.x : fighter.x - attack.hitbox.width,
    y: fighter.y - bodyHeight + (bodyHeight - attack.hitbox.height) / 2,
    width: attack.hitbox.width,
    height: attack.hitbox.height
  };
}

function getHurtbox(fighter) {
  const dimensions = fighter.crouching
    ? config.game.crouchingHurtbox
    : config.game.standingHurtbox;
  return {
    x: fighter.x - dimensions.width / 2,
    y: fighter.y - dimensions.height,
    width: dimensions.width,
    height: dimensions.height
  };
}

function overlaps(a, b) {
  return a.x < b.x + b.width
    && a.x + a.width > b.x
    && a.y < b.y + b.height
    && a.y + a.height > b.y;
}

function clampFighter(fighter) {
  const halfWidth = config.game.standingHurtbox.width / 2;
  fighter.x = Math.min(config.arena.width - halfWidth, Math.max(halfWidth, fighter.x));
}

function clearCurrentAttack(fighter) {
  fighter.attackPresentationType = fighter.attackType;
  fighter.attackPresentationRemainingMs = config.presentation.attackCompletionHoldMs;
  fighter.attackType = null;
  fighter.attackElapsedMs = 0;
  fighter.attackHitSlots = [];
  fighter.attackProgress = 1;
  fighter.attackFacing = fighter.facing;
  if (fighter.hitstunRemainingMs <= 0) fighter.state = "idle";
}

function stepCombat(fighters, players, dt, onEvent = () => {}) {
  const elapsedMs = dt * 1000;

  for (const fighter of fighters) {
    if (!fighter) continue;
    if (fighter.attackPresentationRemainingMs > 0) {
      fighter.attackPresentationRemainingMs = Math.max(
        0,
        fighter.attackPresentationRemainingMs - elapsedMs
      );
      if (fighter.attackPresentationRemainingMs === 0) fighter.attackPresentationType = null;
    }
    for (const name of attackNames) {
      fighter.attackCooldowns[name] = Math.max(0, fighter.attackCooldowns[name] - elapsedMs);
    }
    if (fighter.hitstunRemainingMs > 0) {
      fighter.hitstunRemainingMs = Math.max(0, fighter.hitstunRemainingMs - elapsedMs);
      if (fighter.hitstunRemainingMs === 0 && !fighter.attackType) {
        fighter.hitstunDurationMs = 0;
        fighter.state = "idle";
      }
    }
    if (!fighter.attackType) continue;

    const attack = config.game.attacks[fighter.attackType];
    const durationMs = attack.startupMs + attack.activeMs + attack.recoveryMs;
    fighter.attackElapsedMs += elapsedMs;
    fighter.attackProgress = Math.max(0, Math.min(1, fighter.attackElapsedMs / durationMs));
    fighter.state = "attacking";
    const hitbox = getAttackHitbox(fighter);
    if (hitbox) {
      for (let index = 0; index < fighters.length; index += 1) {
        const target = fighters[index];
        if (!target || target === fighter || !target.alive
          || fighter.attackHitSlots.includes(target.slot)
          || !overlaps(hitbox, getHurtbox(target))) continue;

        const targetPlayer = players[index];
        const blocked = Boolean(targetPlayer && targetPlayer.heldInputs.block)
          && !target.attackType
          && target.hitstunRemainingMs <= 0;
        const damage = blocked
          ? Math.round(attack.damage * (1 - config.game.blockDamageReduction))
          : attack.damage;
        const knockback = blocked
          ? attack.knockback * config.game.blockKnockbackRatio
          : attack.knockback;
        fighter.attackHitSlots.push(target.slot);
        target.hp = Math.max(0, target.hp - damage);
        target.x += fighter.attackFacing * knockback;
        clampFighter(target);

        if (blocked) {
          target.state = "blocking";
        } else {
          target.attackType = null;
          target.attackElapsedMs = 0;
          target.attackHitSlots = [];
          target.attackProgress = 0;
          target.hitstunRemainingMs = attack.hitstunMs;
          target.hitstunDurationMs = attack.hitstunMs;
          target.state = target.hp === 0 ? "defeat" : "hit";
          if (target.hp === 0) target.defeatElapsedMs = 0;
          if (fighter.attackType !== "special") {
            fighter.meter = Math.min(config.game.maxMeter, fighter.meter + attack.meterGain);
          }
        }

        const event = {
          type: blocked ? "block" : "hit",
          attackerSlot: fighter.slot,
          targetSlot: target.slot,
          attackType: fighter.attackType,
          damage,
          hp: target.hp,
          meter: fighter.meter,
          x: target.x,
          y: target.y - config.game.standingHurtbox.height / 2
        };
        if (onEvent(event) === false) return;

        if (target.hp === 0) {
          target.alive = false;
          target.state = "defeat";
          if (onEvent({
            type: "ko",
            attackerSlot: fighter.slot,
            targetSlot: target.slot,
            x: target.x,
            y: target.y
          }) === false) return;
        }
      }
    }

    if (fighter.attackType && fighter.attackElapsedMs >= durationMs) clearCurrentAttack(fighter);
  }
}

module.exports = {
  attackIsActive,
  getAttackHitbox,
  getHurtbox,
  initializeCombatState,
  startAttack,
  stepCombat
};
