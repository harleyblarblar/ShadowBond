const HERO_IDS = Object.freeze(["warden", "veil", "ember", "thorn", "grim"]);

module.exports = Object.freeze({
  HERO_IDS,
  ERROR_CODES: Object.freeze({
    ROOM_NOT_FOUND: "ROOM_NOT_FOUND",
    ROOM_FULL: "ROOM_FULL",
    INVALID_SESSION: "INVALID_SESSION",
    NOT_READY: "NOT_READY",
    MATCH_IN_PROGRESS: "MATCH_IN_PROGRESS",
    INVALID_PAYLOAD: "INVALID_PAYLOAD",
    RATE_LIMITED: "RATE_LIMITED"
  }),
  PHASES: Object.freeze({
    LOBBY: "lobby",
    COUNTDOWN: "countdown",
    FIGHTING: "fighting",
    ROUND_END: "roundEnd",
    MATCH_END: "matchEnd"
  })
});
