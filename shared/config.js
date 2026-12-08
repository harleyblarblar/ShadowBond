const config = {
  server: {
    port: Number(process.env.PORT || 3000),
    publicBaseUrl: process.env.PUBLIC_BASE_URL || "",
    allowedOrigins: (process.env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean)
  },
  room: {
    codeLength: 5,
    codeAlphabet: "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
    maxPlayers: 4,
    idleTimeoutMs: 15 * 60 * 1000,
    hostDisconnectTimeoutMs: 60 * 1000,
    lobbyDisconnectGraceMs: 10 * 1000,
    matchDisconnectGraceMs: 30 * 1000
  },
  arena: {
    width: 1600,
    height: 900,
    groundY: 780,
    platforms: [
      { id: "upper-left", x: 250, y: 600, width: 360, height: 24 },
      { id: "upper-right", x: 990, y: 600, width: 360, height: 24 }
    ],
    playerSpawns: [
      { x: 180, y: 780, platformId: null },
      { x: 430, y: 600, platformId: "upper-left" },
      { x: 1420, y: 780, platformId: null },
      { x: 1170, y: 600, platformId: "upper-right" }
    ],
    groundHeight: 120,
    fighterColors: ["#57a7ff", "#ff6b78", "#78daa5", "#e7bb67"]
  },
  lobby: {
    emoteRateLimitMs: 1000,
    emoteDurationMs: 900,
    readyVictoryDurationMs: 800,
    backgroundParticleCount: 18
  },
  game: {
    tickRate: 60,
    snapshotRate: 30,
    countdownSeconds: 3,
    roundSeconds: 99,
    maxHealth: 1000,
    maxMeter: 100,
    walkSpeed: 320,
    jumpDurationMs: 700,
    jumpPeakHeight: 220,
    gravity: 3600,
    jumpVelocity: 1260,
    standingHurtbox: { width: 90, height: 240 },
    crouchingHurtbox: { width: 90, height: 150 },
    platformDropHoldMs: 250,
    softPushRatio: 0.18,
    maxRounds: 5,
    winsToMatch: 2,
    roundEndSeconds: 2.5,
    blockDamageReduction: 0.7,
    blockKnockbackRatio: 0.5,
    attacks: {
      light: {
        damage: 50,
        startupMs: 80,
        activeMs: 100,
        recoveryMs: 170,
        cooldownMs: 350,
        hitbox: { width: 110, height: 60 },
        knockback: 40,
        hitstunMs: 200,
        meterGain: 10
      },
      heavy: {
        damage: 120,
        startupMs: 250,
        activeMs: 120,
        recoveryMs: 380,
        cooldownMs: 900,
        hitbox: { width: 150, height: 80 },
        knockback: 120,
        hitstunMs: 400,
        meterGain: 20
      },
      special: {
        damage: 200,
        startupMs: 300,
        activeMs: 200,
        recoveryMs: 500,
        cooldownMs: 5000,
        hitbox: { width: 300, height: 120 },
        knockback: 220,
        hitstunMs: 600,
        meterCost: 100
      }
    }
  },
  presentation: {
    settingsKey: "shadowbound-settings",
    snapshotInterpolationDelayMs: 100,
    snapshotMaxExtrapolationMs: 50,
    snapshotBufferSize: 16,
    attackCompletionHoldMs: 100,
    defeatAnimationMs: 1500,
    defaults: {
      screenShake: true,
      hitboxDebug: false,
      pingDisplay: false,
      soundVolume: 0.4
    },
    pingIntervalMs: 2000,
    screenShakeDurationMs: 220,
    screenShakeAmplitude: { light: 3, heavy: 6, special: 10, block: 2, ko: 8 },
    hitEffectDurationMs: 420,
    damageNumberDurationMs: 900,
    hitEffectParticleCount: 6,
    soundFrequencies: { hit: 170, block: 260, ko: 100, roundEnd: 330, matchEnd: 440 }
  },
  networking: {
    heartbeatTimeoutMs: 500,
    inputRateLimitPerSecond: 60,
    actionRateLimitPerSecond: 20,
    pingRateLimitPerMinute: 30,
    roomCreateLimitPerMinute: 5,
    joinLimitPerMinute: 10,
    maxHttpBufferSize: 1024
  },
  controller: {
    joystickRadius: 72,
    joystickDeadZone: 0.25,
    joystickHysteresis: 0.05,
    practiceActionDurationMs: 700,
    keymap: {
      held: {
        left: ["KeyA", "ArrowLeft"],
        right: ["KeyD", "ArrowRight"],
        crouch: ["KeyS", "ArrowDown"],
        block: ["KeyI", "ShiftLeft"]
      },
      actions: {
        jump: ["KeyW", "ArrowUp", "Space"],
        light: ["KeyJ"],
        heavy: ["KeyK"],
        special: ["KeyL"]
      },
      commands: {
        ready: ["Enter"],
        heroPose: ["KeyE"]
      },
      preventDefault: [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Space",
        "ShiftLeft",
        "ShiftRight"
      ]
    }
  }
};

module.exports = config;
