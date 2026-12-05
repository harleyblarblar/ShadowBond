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
    snapshotRate: 20,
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
    winsToMatch: 2
  },
  networking: {
    heartbeatTimeoutMs: 500,
    inputRateLimitPerSecond: 60,
    actionRateLimitPerSecond: 20,
    roomCreateLimitPerMinute: 5,
    joinLimitPerMinute: 10,
    maxHttpBufferSize: 1024
  },
  controller: {
    joystickRadius: 72,
    joystickDeadZone: 0.25,
    joystickHysteresis: 0.05,
    practiceActionDurationMs: 700
  }
};

module.exports = config;
