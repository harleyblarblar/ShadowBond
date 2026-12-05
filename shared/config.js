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
    playerDisconnectGraceMs: 10 * 1000
  },
  arena: {
    width: 1600,
    height: 900,
    groundY: 780,
    platforms: [
      { id: "upper-left", x: 250, y: 520, width: 360, height: 24 },
      { id: "upper-right", x: 990, y: 520, width: 360, height: 24 }
    ],
    playerSpawns: [
      { x: 180, y: 780, platformId: null },
      { x: 430, y: 520, platformId: "upper-left" },
      { x: 1420, y: 780, platformId: null },
      { x: 1170, y: 520, platformId: "upper-right" }
    ]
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
    joystickHysteresis: 0.05
  }
};

module.exports = config;
