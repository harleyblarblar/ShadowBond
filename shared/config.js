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
    maxPlayers: 2,
    idleTimeoutMs: 15 * 60 * 1000,
    hostDisconnectTimeoutMs: 60 * 1000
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
