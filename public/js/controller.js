const socket = io();
const joinScreen = document.querySelector("#joinPanel");
const controlPanel = document.querySelector("#controlPanel");
const roomCodeInput = document.querySelector("#roomCodeInput");
const nameInput = document.querySelector("#nameInput");
const heroChoices = document.querySelector("#heroChoices");
const joinButton = document.querySelector("#joinButton");
const joinError = document.querySelector("#joinError");
const identity = document.querySelector("#identity");
const connectionStatus = document.querySelector("#connectionStatus");
const healthText = document.querySelector("#healthText");
const meterText = document.querySelector("#meterText");
const lobbyPlayerName = document.querySelector("#lobbyPlayerName");
const lobbyHeroName = document.querySelector("#lobbyHeroName");
const lobbyHeroTagline = document.querySelector("#lobbyHeroTagline");
const lobbyOverlay = document.querySelector("#lobbyOverlay");
const readyButton = document.querySelector("#readyButton");
const heroCard = document.querySelector("#heroCard");
const lobbyHeroContext = document.querySelector("#lobbyHeroCanvas").getContext("2d");
const lobbyEmoteHint = document.querySelector("#lobbyEmoteHint");
const lobbyFeedback = document.querySelector("#lobbyFeedback");
const lobbyRoster = document.querySelector("#lobbyRoster");
const leftZone = document.querySelector("#leftZone");
const joystick = document.querySelector("#joystick");
const joystickKnob = document.querySelector("#joystickKnob");
const joystickHint = document.querySelector("#joystickHint");

const controllerConfig = window.SHADOWBOUND_CONFIG?.controller || {
  joystickRadius: 72,
  joystickDeadZone: 0.25,
  joystickHysteresis: 0.05,
  practiceActionDurationMs: 700
};
const heroIds = window.SHADOWBOUND_CONFIG.heroIds;
const heroInfo = window.SHADOWBOUND_CONFIG.heroInfo;
const fighterColors = window.SHADOWBOUND_CONFIG.fighterColors;
const lobbyEmotes = ["victory", "light", "heavy", "special"];
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const params = new URLSearchParams(window.location.search);
roomCodeInput.value = (params.get("room") || "").toUpperCase();
nameInput.value = localStorage.getItem("shadowbound-player-name") || "";

let joinedSlot = null;
let roomCode = "";
const savedHeroId = localStorage.getItem("shadowbound-hero-id");
let selectedHeroId = heroIds.includes(savedHeroId) ? savedHeroId : heroIds[0];
let ready = false;
let reconnecting = false;
let sequence = 0;
let wakeLock = null;
let activeJoystickPointer = null;
let joystickCenter = { x: 0, y: 0 };
let joystickDirections = { left: false, right: false, crouch: false, block: false };
let upwardFlicked = false;
let latestRoomStatus = null;
let practiceState = "";
let practiceStateUntil = 0;
let practiceDurationMs = controllerConfig.practiceActionDurationMs;
let nextLobbyEmoteIndex = 0;

function updateLobbyIdentity() {
  const playerName = nameInput.value.trim() || `Player ${joinedSlot}`;
  const info = heroInfo[selectedHeroId];
  lobbyPlayerName.textContent = playerName;
  lobbyHeroName.textContent = info.name;
  lobbyHeroTagline.textContent = info.tagline;
  lobbyEmoteHint.textContent = `TAP · ${lobbyEmotes[nextLobbyEmoteIndex].toUpperCase()}`;
}

function renderHeroPicker() {
  heroChoices.replaceChildren();
  for (const heroId of heroIds) {
    const info = window.Heroes.info(heroId);
    const choice = document.createElement("label");
    choice.className = "hero-choice";
    choice.style.setProperty("--hero-accent", info.accent);

    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "heroId";
    radio.value = heroId;
    radio.checked = heroId === selectedHeroId;
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      selectedHeroId = heroId;
      localStorage.setItem("shadowbound-hero-id", heroId);
      for (const item of heroChoices.querySelectorAll(".hero-choice")) {
        item.classList.toggle("selected", item === choice);
      }
    });

    const preview = document.createElement("canvas");
    preview.width = 120;
    preview.height = 120;
    preview.setAttribute("aria-hidden", "true");
    const context = preview.getContext("2d");
    context.scale(0.4, 0.4);
    window.Heroes.draw(context, heroId, {
      x: 150,
      y: 280,
      facing: 1,
      state: "idle",
      t: 0,
      p: 0,
      ring: info.accent
    });

    const name = document.createElement("span");
    name.textContent = info.name;
    choice.append(radio, preview, name);
    choice.classList.toggle("selected", radio.checked);
    heroChoices.append(choice);
  }
}

function sessionKey(code) {
  return `shadowbound-session-${code}`;
}

function sendHeldState() {
  if (latestRoomStatus?.phase !== "fighting") return;
  sequence += 1;
  socket.emit("input:state", {
    seq: sequence,
    left: joystickDirections.left,
    right: joystickDirections.right,
    crouch: joystickDirections.crouch,
    block: joystickDirections.block
  });
}

function sendAction(action) {
  if (latestRoomStatus?.phase === "lobby") {
    practiceState = action === "jump" ? "jump" : action;
    practiceDurationMs = controllerConfig.practiceActionDurationMs;
    practiceStateUntil = performance.now() + practiceDurationMs;
    return;
  }
  if (latestRoomStatus?.phase !== "fighting") return;
  sequence += 1;
  socket.emit("input:action", { seq: sequence, action });
}

function renderLobbyRoster(players) {
  lobbyRoster.replaceChildren();
  for (const player of players) {
    if (player.slot === joinedSlot) continue;
    const item = document.createElement("div");
    item.className = "lobby-roster-player";
    const icon = document.createElement("canvas");
    icon.width = 64;
    icon.height = 64;
    icon.setAttribute("aria-hidden", "true");
    const context = icon.getContext("2d");
    context.scale(0.25, 0.25);
    window.Heroes.draw(context, player.heroId, {
      x: 128,
      y: 240,
      facing: 1,
      state: "idle",
      t: 0,
      p: 0,
      ring: fighterColors[player.slot - 1]
    });
    const identity = document.createElement("span");
    identity.textContent = `P${player.slot} · ${player.name}`;
    const status = document.createElement("small");
    status.textContent = !player.connected
      ? "OFFLINE"
      : player.ready
        ? "READY"
        : "WAITING";
    item.append(icon, identity, status);
    lobbyRoster.append(item);
  }
}

function joinRoom() {
  roomCode = roomCodeInput.value.trim().toUpperCase();
  const name = nameInput.value.trim();
  const heroId = selectedHeroId;
  joinError.textContent = "";
  joinButton.disabled = true;
  const sessionToken = localStorage.getItem(sessionKey(roomCode)) || undefined;

  const handleJoin = (response, allowExpiredTokenRetry) => {
    if (response?.error?.code === "INVALID_SESSION" && sessionToken && allowExpiredTokenRetry) {
      localStorage.removeItem(sessionKey(roomCode));
      socket.emit("player:join", { roomCode, name, heroId }, (retryResponse) => handleJoin(retryResponse, false));
      return;
    }
    joinButton.disabled = false;
    if (!response || response.error) {
      joinError.textContent = response?.error?.message || "Could not join room";
      return;
    }

    joinedSlot = response.slot;
    reconnecting = false;
    localStorage.setItem(sessionKey(roomCode), response.sessionToken);
    localStorage.setItem("shadowbound-player-name", name);
    localStorage.setItem("shadowbound-hero-id", heroId);
    joinScreen.hidden = true;
    controlPanel.hidden = false;
    identity.textContent = `P${joinedSlot}`;
    identity.style.color = ["#57a7ff", "#ff6b78", "#78daa5", "#e7bb67"][joinedSlot - 1];
    updateLobbyIdentity();
    lobbyOverlay.hidden = false;
    controlPanel.classList.add("is-lobby");
    requestWakeLock();
  };
  socket.emit("player:join", { roomCode, name, heroId, sessionToken }, (response) => handleJoin(response, true));
}

renderHeroPicker();
joinButton.addEventListener("click", joinRoom);
roomCodeInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") joinRoom();
});

readyButton.addEventListener("click", () => {
  ready = !ready;
  readyButton.classList.toggle("ready", ready);
  readyButton.textContent = ready ? "CANCEL READY" : "READY";
  socket.emit("player:ready", { ready });
});

socket.on("connect", () => {
  connectionStatus.textContent = "ONLINE";
  connectionStatus.classList.add("online");
  if (joinedSlot && reconnecting) joinRoom();
});

socket.on("disconnect", () => {
  connectionStatus.textContent = "OFFLINE";
  connectionStatus.classList.remove("online");
  reconnecting = Boolean(joinedSlot);
  clearJoystick();
  clearBlock();
});

socket.on("room:status", (status) => {
  const previousPhase = latestRoomStatus?.phase;
  latestRoomStatus = status;
  renderLobbyRoster(status.players);
  if (status.phase !== "lobby") {
    if (previousPhase === "lobby") clearAllInputs();
    lobbyOverlay.hidden = true;
    controlPanel.classList.remove("is-lobby");
  }
  const player = status.players.find((item) => item.slot === joinedSlot);
  if (player) {
    ready = player.ready;
    readyButton.classList.toggle("ready", ready);
    readyButton.textContent = ready ? "CANCEL READY" : "READY";
    if (heroIds.includes(player.heroId) && player.heroId !== selectedHeroId) {
      selectedHeroId = player.heroId;
      localStorage.setItem("shadowbound-hero-id", selectedHeroId);
      updateLobbyIdentity();
    }
  }
});

socket.on("state:snapshot", (snapshot) => {
  if (!snapshot) return;
  const previousPhase = latestRoomStatus?.phase;
  latestRoomStatus = { ...(latestRoomStatus || {}), phase: snapshot.phase };
  if (previousPhase === "lobby" && snapshot.phase !== "lobby") clearAllInputs();
  if (!snapshot.fighters || !joinedSlot) return;
  const fighter = snapshot.fighters[joinedSlot - 1];
  if (!fighter) return;
  healthText.textContent = `HP ${fighter.hp}`;
  meterText.textContent = `METER ${fighter.meter}`;
  if (snapshot.phase && snapshot.phase !== "lobby") lobbyOverlay.hidden = true;
});

heroCard.addEventListener("click", () => {
  if (latestRoomStatus?.phase !== "lobby" || !socket.connected) return;
  const emote = lobbyEmotes[nextLobbyEmoteIndex];
  nextLobbyEmoteIndex = (nextLobbyEmoteIndex + 1) % lobbyEmotes.length;
  lobbyEmoteHint.textContent = `TAP · ${lobbyEmotes[nextLobbyEmoteIndex].toUpperCase()}`;
  practiceState = emote;
  practiceDurationMs = window.SHADOWBOUND_CONFIG.lobby.emoteDurationMs;
  practiceStateUntil = performance.now() + practiceDurationMs;
  socket.emit("lobby:emote", { emote }, (response) => {
    if (response?.error?.code === "RATE_LIMITED") {
      lobbyFeedback.textContent = "One emote per second.";
    } else if (response?.error) {
      lobbyFeedback.textContent = response.error.message;
    } else {
      lobbyFeedback.textContent = "";
    }
  });
});

function practiceHeroState(now) {
  if (practiceState && now < practiceStateUntil) return practiceState;
  practiceState = "";
  if (joystickDirections.block) return "block";
  if (joystickDirections.crouch) return "crouch";
  if (joystickDirections.left || joystickDirections.right) return "walk";
  return "idle";
}

function renderPracticeHero(now) {
  if (!document.hidden && joinedSlot && latestRoomStatus?.phase === "lobby") {
    const state = practiceHeroState(now);
    const progress = practiceState
      ? Math.max(0, Math.min(1, 1 - (practiceStateUntil - now) / Math.max(1, practiceDurationMs)))
      : 0;
    lobbyHeroContext.clearRect(0, 0, 220, 250);
    window.Heroes.draw(lobbyHeroContext, selectedHeroId, {
      x: 110,
      y: 238,
      facing: 1,
      state,
      t: prefersReducedMotion.matches ? 0 : now / 1000,
      p: prefersReducedMotion.matches ? 0 : progress,
      ring: fighterColors[joinedSlot - 1]
    });
  }
  requestAnimationFrame(renderPracticeHero);
}
requestAnimationFrame(renderPracticeHero);

socket.on("error:notice", (notice) => {
  if (!joinScreen.hidden) joinError.textContent = `${notice.code}: ${notice.message}`;
});

function axisDirection(previous, value, positive) {
  const enter = controllerConfig.joystickDeadZone;
  const exit = Math.max(0, enter - controllerConfig.joystickHysteresis);
  if (previous) return (positive ? value : -value) > exit;
  return (positive ? value : -value) > enter;
}

function updateJoystick(event) {
  if (activeJoystickPointer !== event.pointerId) return;
  const dx = event.clientX - joystickCenter.x;
  const dy = event.clientY - joystickCenter.y;
  const radius = controllerConfig.joystickRadius;
  const length = Math.hypot(dx, dy);
  const scale = length > radius ? radius / length : 1;
  const knobX = dx * scale;
  const knobY = dy * scale;
  joystickKnob.style.transform = `translate(calc(-50% + ${knobX}px), calc(-50% + ${knobY}px))`;

  const nx = knobX / radius;
  const ny = knobY / radius;
  const previousLeft = joystickDirections.left;
  const previousRight = joystickDirections.right;
  const previousCrouch = joystickDirections.crouch;
  const left = axisDirection(previousLeft, nx, false);
  const right = axisDirection(previousRight, nx, true);
  const crouch = axisDirection(previousCrouch, ny, true);

  if (ny < -0.55 && !upwardFlicked) {
    upwardFlicked = true;
    sendAction("jump");
  } else if (ny > -0.35) {
    upwardFlicked = false;
  }

  const changed = left !== previousLeft || right !== previousRight || crouch !== previousCrouch;
  joystickDirections.left = left;
  joystickDirections.right = right;
  joystickDirections.crouch = crouch;
  if (changed) sendHeldState();
}

function clearJoystick(event) {
  if (event && activeJoystickPointer !== event.pointerId) return;
  if (activeJoystickPointer !== null && joystick.hasPointerCapture?.(activeJoystickPointer)) {
    joystick.releasePointerCapture(activeJoystickPointer);
  }
  activeJoystickPointer = null;
  joystick.hidden = true;
  joystickHint.hidden = false;
  joystickKnob.style.transform = "translate(-50%, -50%)";
  upwardFlicked = false;
  const changed = joystickDirections.left || joystickDirections.right || joystickDirections.crouch;
  joystickDirections.left = false;
  joystickDirections.right = false;
  joystickDirections.crouch = false;
  if (changed) sendHeldState();
}

leftZone.addEventListener("pointerdown", (event) => {
  if (activeJoystickPointer !== null || event.pointerType === "mouse" && event.button !== 0) return;
  if (event.clientX >= window.innerWidth / 2) return;
  event.preventDefault();
  activeJoystickPointer = event.pointerId;
  joystickCenter = { x: event.clientX, y: event.clientY };
  joystick.style.left = `${event.clientX}px`;
  joystick.style.top = `${event.clientY}px`;
  joystick.hidden = false;
  joystickHint.hidden = true;
  joystick.setPointerCapture(event.pointerId);
  joystickKnob.style.transform = "translate(-50%, -50%)";
  upwardFlicked = false;
});

joystick.addEventListener("pointermove", updateJoystick);
joystick.addEventListener("pointerup", clearJoystick);
joystick.addEventListener("pointercancel", clearJoystick);
joystick.addEventListener("pointerleave", clearJoystick);

function clearBlock() {
  if (!joystickDirections.block) return;
  joystickDirections.block = false;
  sendHeldState();
}

for (const button of document.querySelectorAll(".action-button")) {
  const action = button.dataset.action;

  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture?.(event.pointerId);
    button.classList.add("pressed");
    if (action === "block") {
      joystickDirections.block = true;
      sendHeldState();
    } else {
      sendAction(action);
    }
  });

  const clearAction = (event) => {
    button.classList.remove("pressed");
    if (event && button.hasPointerCapture?.(event.pointerId)) {
      button.releasePointerCapture(event.pointerId);
    }
    if (action === "block") clearBlock();
  };

  button.addEventListener("pointerup", clearAction);
  button.addEventListener("pointercancel", clearAction);
  button.addEventListener("pointerleave", clearAction);
}

function clearAllInputs() {
  clearJoystick();
  for (const button of document.querySelectorAll(".action-button")) {
    button.classList.remove("pressed");
  }
  clearBlock();
}

window.addEventListener("blur", clearAllInputs);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearAllInputs();
});

async function requestWakeLock() {
  if (!("wakeLock" in navigator)) return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
  } catch {
    wakeLock = null;
  }
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && joinedSlot) requestWakeLock();
});

async function requestAutomaticFullscreen() {
  if (!document.fullscreenEnabled || document.fullscreenElement) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
  } catch {
    // Browsers may require a user gesture outside installed/PWA fullscreen mode.
  }
}

requestAutomaticFullscreen();
document.addEventListener("pointerdown", requestAutomaticFullscreen, { once: true });
document.addEventListener("keydown", requestAutomaticFullscreen, { once: true });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) requestAutomaticFullscreen();
});

setInterval(() => {
  if (socket.connected) socket.emit("input:heartbeat");
}, 250);
