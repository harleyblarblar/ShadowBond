const HERO_IDS = Object.freeze(["warden", "veil", "ember", "thorn", "grim"]);
const HERO_INFO = Object.freeze({
  warden: Object.freeze({ name: "Warden", tagline: "Sworn guardian of a fallen citadel." }),
  veil: Object.freeze({ name: "Veil", tagline: "Gone before the blade is seen." }),
  ember: Object.freeze({ name: "Ember", tagline: "Burns bright. Burns everything." }),
  thorn: Object.freeze({ name: "Thorn", tagline: "Hunts what the forest forgot." }),
  grim: Object.freeze({ name: "Grim", tagline: "Collects what the others leave behind." })
});

module.exports = Object.freeze({
  HERO_IDS,
  HERO_INFO,
  ERROR_CODES: Object.freeze({
    ROOM_NOT_FOUND: "ROOM_NOT_FOUND",
    ROOM_FULL: "ROOM_FULL",
    INVALID_SESSION: "INVALID_SESSION",
    NOT_READY: "NOT_READY",
    MATCH_IN_PROGRESS: "MATCH_IN_PROGRESS",
    INVALID_PAYLOAD: "INVALID_PAYLOAD",
    RATE_LIMITED: "RATE_LIMITED",
    ACTION_REJECTED: "ACTION_REJECTED"
  }),
  PHASES: Object.freeze({
    LOBBY: "lobby",
    COUNTDOWN: "countdown",
    FIGHTING: "fighting",
    ROUND_END: "roundEnd",
    MATCH_END: "matchEnd"
  })
});
