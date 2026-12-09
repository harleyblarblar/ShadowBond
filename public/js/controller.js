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
const roomCodeText = document.querySelector("#roomCodeText");
const healthText = document.querySelector("#healthText");
const healthTrack = document.querySelector("#healthTrack");
const healthFill = document.querySelector("#healthFill");
const healthGhost = document.querySelector("#healthGhost");
const meterText = document.querySelector("#meterText");
const meterPercent = document.querySelector("#meterPercent");
const meterTrack = document.querySelector("#meterTrack");
const lobbyPlayerName = document.querySelector("#lobbyPlayerName");
const lobbyHeroName = document.querySelector("#lobbyHeroName");
const lobbyHeroTagline = document.querySelector("#lobbyHeroTagline");
const lobbyStatusLine = document.querySelector("#lobbyStatus");
const lobbyMapName = document.querySelector("#lobbyMapName");
const lobbyOverlay = document.querySelector("#lobbyOverlay");
const readyButton = document.querySelector("#readyButton");
const heroCard = document.querySelector("#heroCard");
const lobbyHeroCanvas = document.querySelector("#lobbyHeroCanvas");
const lobbyHeroContext = lobbyHeroCanvas.getContext("2d");
const lobbyPoseHint = document.querySelector("#lobbyPoseHint");
const practiceHint = document.querySelector("#practiceHint");
const lobbyFeedback = document.querySelector("#lobbyFeedback");
const lobbyRoster = document.querySelector("#lobbyRoster");
const rematchOverlay = document.querySelector("#rematchOverlay");
const rematchTitle = document.querySelector("#rematchTitle");
const rematchScore = document.querySelector("#rematchScore");
const rematchStatus = document.querySelector("#rematchStatus");
const rematchReadyButton = document.querySelector("#rematchReadyButton");
const specialButton = document.querySelector(".special-button");
const specialActionLabel = document.querySelector("#specialActionLabel");
const specialActionName = document.querySelector("#specialActionName");
const specialMeterRingFill = document.querySelector("#specialMeterRingFill");
const readyButtonLabel = document.querySelector("#readyButtonLabel");
const leftZone = document.querySelector("#leftZone");
const joystick = document.querySelector("#joystick");
const joystickKnob = document.querySelector("#joystickKnob");
const joystickHint = document.querySelector("#joystickHint");
const keyboardDebug = document.querySelector("#keyboardDebug");

const emptyKeymap = { held: {}, actions: {}, commands: {}, preventDefault: [] };
const controllerConfig = window.SHADOWBOUND_CONFIG?.controller || {
  joystickRadius: 72,
  joystickDeadZone: 0.25,
  joystickHysteresis: 0.05,
  practiceActionDurationMs: 700,
  keymap: emptyKeymap
};
const gameConfig = window.SHADOWBOUND_CONFIG?.game || { maxHealth: 1000, maxMeter: 100 };
const maxHealth = gameConfig.maxHealth;
const maxMeter = gameConfig.maxMeter;
const keymap = controllerConfig.keymap || emptyKeymap;
const keyboardMapper = window.ShadowBoundKeyboard.createMapper(keymap);
const preventDefaultCodes = new Set(keymap.preventDefault || []);
const actionButtons = new Map(
  [...document.querySelectorAll(".action-button")].map((button) => [button.dataset.action, button])
);
const heroIds = window.Heroes.ids;
const Maps = window.Maps;
const heroTaglines = window.SHADOWBOUND_CONFIG?.heroInfo || {};
const fighterColors = window.SHADOWBOUND_CONFIG?.fighterColors || ["#57a7ff", "#ff6b78", "#78daa5", "#e7bb67"];
const lobbyEmotes = ["victory", "light", "heavy", "special"];
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const params = new URLSearchParams(window.location.search);
const keyboardDebugEnabled = params.get("debug") === "1";
const keyboardDebugState = {
  keydown: "none",
  keyup: "none",
  inputState: null,
  inputAction: null
};

function activeElementLabel() {
  const activeElement = document.activeElement;
  if (!(activeElement instanceof HTMLElement)) return activeElement?.nodeName || "none";
  const type = activeElement.getAttribute("type");
  return `${activeElement.tagName.toLowerCase()}${activeElement.id ? `#${activeElement.id}` : ""}${type ? `[type=${type}]` : ""}`;
}

function renderKeyboardDebug() {
  if (!keyboardDebug) return;
  keyboardDebug.hidden = !keyboardDebugEnabled;
  if (!keyboardDebugEnabled) return;
  const phase = latestRoomStatus?.phase || latestSnapshot?.phase || "unknown";
  keyboardDebug.textContent = [
    "KEYBOARD DEBUG",
    `keydown.code: ${keyboardDebugState.keydown}`,
    `keyup.code: ${keyboardDebugState.keyup}`,
    `document.activeElement: ${activeElementLabel()}`,
    `held: ${JSON.stringify(getHeldState())}`,
    `input:state sent: ${keyboardDebugState.inputState ? JSON.stringify(keyboardDebugState.inputState) : "none"}`,
    `input:action sent: ${keyboardDebugState.inputAction ? JSON.stringify(keyboardDebugState.inputAction) : "none"}`,
    `game phase: ${phase}`
  ].join("\n");
}

function recordKeyboardDebugEvent(event) {
  const detail = `${event.code || "(no code)"}${event.repeat ? " (repeat)" : ""}`;
  if (event.type === "keydown") keyboardDebugState.keydown = detail;
  else keyboardDebugState.keyup = detail;
  renderKeyboardDebug();
  window.setTimeout(renderKeyboardDebug, 0);
}

function readStoredValue(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    console.warn(`Could not read ${key} from local storage.`, error);
    return null;
  }
}

function storeValue(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    console.warn(`Could not save ${key} to local storage.`, error);
  }
}

function removeStoredValue(key) {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    console.warn(`Could not remove ${key} from local storage.`, error);
  }
}

roomCodeInput.value = (params.get("room") || "").toUpperCase();
nameInput.value = readStoredValue("shadowbound-player-name") || "";

let joinedSlot = null;
let roomCode = "";
const savedHeroId = readStoredValue("shadowbound-hero-id");
let selectedHeroId = heroIds.includes(savedHeroId) ? savedHeroId : heroIds[0];
let ready = false;
let reconnecting = false;
let joinPending = false;
let sequence = 0;
let wakeLock = null;
let activeJoystickPointer = null;
let joystickCenter = { x: 0, y: 0 };
let joystickDirections = { left: false, right: false, crouch: false, block: false };
let touchPressedActions = new Set();
let lastSentHeldState = { left: false, right: false, crouch: false, block: false };
let upwardFlicked = false;
let latestRoomStatus = null;
let latestSnapshot = null;
let specialMeterReady = false;
let specialMeterLocked = false;
let previousHealthPercent = null;
let specialShakeTimer = 0;
let practiceState = "";
let practiceStateUntil = 0;
let lobbyPoseHintUntil = 0;
let lobbyPoseResetTimer = 0;
let practiceDurationMs = controllerConfig.practiceActionDurationMs;
let nextLobbyEmoteIndex = 0;
const lobbyParticles = Array.from({ length: 14 }, (_, index) => ({
  x: (index * 71 + 23) % 450 + 10,
  y: (index * 97 + 31) % 340 + 12,
  speed: 4 + (index % 4) * 2,
  radius: 1 + (index % 3) * 0.45,
  phase: index * 0.7
}));

function addMeterSegments(track) {
  const fills = [];
  for (let index = 0; index < 10; index += 1) {
    const segment = document.createElement("span");
    segment.className = "controller-vital-segment";
    const fill = document.createElement("span");
    segment.append(fill);
    track.append(segment);
    fills.push(fill);
  }
  return fills;
}

const meterSegmentFills = addMeterSegments(meterTrack);

function updateLobbyIdentity() {
  const playerName = nameInput.value || `Player ${joinedSlot}`;
  const info = window.Heroes.info(selectedHeroId);
  updateSpecialActionLabel(selectedHeroId);
  lobbyPlayerName.textContent = playerName;
  lobbyPlayerName.style.color = fighterColors[joinedSlot - 1];
  lobbyHeroName.textContent = info.name;
  lobbyHeroName.style.color = info.accent;
  lobbyHeroTagline.textContent = heroTaglines[selectedHeroId]?.tagline || "";
  lobbyPoseHint.textContent = "Tap your hero to pose";
}

function updateSpecialActionLabel(heroId) {
  const specialName = window.Heroes.info(heroId).special;
  specialActionLabel.textContent = specialMeterReady ? "READY" : "SPECIAL";
  specialActionName.textContent = specialName;
  specialButton.setAttribute(
    "aria-label",
    specialMeterReady
      ? `Special ready: ${specialName}`
      : specialMeterLocked
        ? `Special locked: ${specialName}`
        : `Special: ${specialName}`
  );
  specialButton.setAttribute("aria-disabled", String(specialMeterLocked));
}

function resetSpecialMeterState() {
  specialMeterReady = false;
  specialMeterLocked = false;
  specialButton.classList.remove("is-locked", "is-ready", "locked-shake");
  updateSpecialActionLabel(selectedHeroId);
}

function updateVitals(fighter) {
  const health = Math.max(0, Math.min(maxHealth, Number(fighter.hp) || 0));
  const healthPercent = health / maxHealth;
  if (previousHealthPercent !== null && healthPercent < previousHealthPercent) {
    healthGhost.style.transition = "none";
    healthGhost.style.width = `${previousHealthPercent * 100}%`;
    void healthGhost.offsetWidth;
    healthGhost.style.transition = "";
  } else {
    healthGhost.style.width = `${healthPercent * 100}%`;
  }
  healthGhost.style.width = `${healthPercent * 100}%`;
  healthFill.style.width = `${healthPercent * 100}%`;
  healthText.textContent = `HP ${Math.round(health)}`;
  healthTrack.setAttribute("aria-valuemax", String(maxHealth));
  healthTrack.setAttribute("aria-valuenow", String(Math.round(health)));
  previousHealthPercent = healthPercent;

  const meter = Math.max(0, Math.min(maxMeter, Number(fighter.meter) || 0));
  const meterRatio = meter / maxMeter;
  const percent = Math.round(meterRatio * 100);
  specialMeterReady = meterRatio >= 1;
  specialMeterLocked = !specialMeterReady;
  meterText.textContent = specialMeterReady ? "READY" : "SPECIAL";
  meterPercent.textContent = `${percent}%`;
  meterTrack.setAttribute("aria-valuemax", String(maxMeter));
  meterTrack.setAttribute("aria-valuenow", String(meter));
  meterSegmentFills.forEach((fill, index) => {
    const segmentProgress = Math.max(0, Math.min(1, meterRatio * 10 - index));
    fill.style.width = `${segmentProgress * 100}%`;
  });
  const circumference = 2 * Math.PI * 46;
  specialMeterRingFill.style.strokeDashoffset = String(circumference * (1 - meterRatio));
  specialButton.classList.toggle("is-locked", !specialMeterReady);
  specialButton.classList.toggle("is-ready", specialMeterReady);
  updateSpecialActionLabel(selectedHeroId);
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
      storeValue("shadowbound-hero-id", heroId);
      updateSpecialActionLabel(heroId);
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

function getHeldState() {
  const keyboard = keyboardMapper.getState();
  const movingLeft = joystickDirections.left || keyboard.left;
  const movingRight = joystickDirections.right || keyboard.right;
  return {
    left: movingLeft && !movingRight,
    right: movingRight && !movingLeft,
    crouch: joystickDirections.crouch || keyboard.crouch,
    block: joystickDirections.block || keyboard.block
  };
}

function sameHeldState(left, right) {
  return left.left === right.left
    && left.right === right.right
    && left.crouch === right.crouch
    && left.block === right.block;
}

function sendHeldState(force = false) {
  const heldState = getHeldState();
  if (latestRoomStatus?.phase !== "fighting") {
    lastSentHeldState = heldState;
    return;
  }
  if (!force && sameHeldState(heldState, lastSentHeldState)) return;
  sequence += 1;
  const payload = {
    seq: sequence,
    ...heldState
  };
  socket.emit("input:state", payload);
  keyboardDebugState.inputState = payload;
  lastSentHeldState = heldState;
  renderKeyboardDebug();
}

function sendAction(action) {
  if (latestRoomStatus?.phase === "lobby") {
    practiceState = action === "jump" ? "jump" : action;
    practiceDurationMs = controllerConfig.practiceActionDurationMs;
    practiceStateUntil = performance.now() + practiceDurationMs;
    return;
  }
  if (latestRoomStatus?.phase !== "fighting") return;
  if (action === "special" && specialButton.classList.contains("is-locked")) {
    window.clearTimeout(specialShakeTimer);
    specialButton.classList.remove("locked-shake");
    void specialButton.offsetWidth;
    specialButton.classList.add("locked-shake");
    specialShakeTimer = window.setTimeout(() => {
      specialButton.classList.remove("locked-shake");
      specialShakeTimer = 0;
    }, 240);
  }
  sequence += 1;
  const payload = { seq: sequence, action };
  socket.emit("input:action", payload);
  keyboardDebugState.inputAction = payload;
  renderKeyboardDebug();
}

function renderLobbyRoster(players) {
  lobbyRoster.replaceChildren();
  const bySlot = new Map(players.map((player) => [player.slot, player]));
  for (let slot = 1; slot <= 4; slot += 1) {
    const player = bySlot.get(slot);
    const item = document.createElement("div");
    item.className = "lobby-roster-player";
    const number = document.createElement("strong");
    number.className = "lobby-roster-number";
    number.textContent = `P${slot}`;
    let icon;
    if (player) {
      icon = document.createElement("canvas");
      icon.width = 128;
      icon.height = 128;
      icon.setAttribute("aria-hidden", "true");
      const context = icon.getContext("2d");
      context.scale(0.4, 0.4);
      window.Heroes.draw(context, player.heroId, {
        x: 160,
        y: 300,
        facing: 1,
        state: "idle",
        t: 0,
        p: 0,
        ring: fighterColors[slot - 1]
      });
    } else {
      icon = document.createElement("span");
      icon.className = "lobby-roster-empty-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = "·";
    }
    const status = document.createElement("small");
    status.textContent = !player ? "Empty" : player.connected && player.ready ? "Ready" : "Waiting";
    item.setAttribute("aria-label", `P${slot}: ${status.textContent}`);
    const meta = document.createElement("span");
    meta.className = "lobby-roster-meta";
    meta.append(number, status);
    item.append(icon, meta);
    lobbyRoster.append(item);
  }
}

function updateLobbyMapName(mapId) {
  if (mapId === "random") {
    lobbyMapName.textContent = "ARENA · RANDOM";
    return;
  }
  if (!Maps.isValid(mapId)) {
    console.error(`Ignoring unsupported arena map "${String(mapId)}"`);
    return;
  }
  lobbyMapName.textContent = `ARENA · ${Maps.get(mapId).name}`;
}

function updateLobbyStatus(status) {
  const players = status.players || [];
  const bySlot = new Map(players.map((player) => [player.slot, player]));
  const allReady = players.length >= 2
    && players.every((player) => player.connected && player.ready);
  if (status.phase === "countdown") {
    const seconds = latestSnapshot?.phase === "countdown" && Number.isFinite(latestSnapshot.timer)
      ? Math.max(1, Math.ceil(latestSnapshot.timer))
      : 3;
    lobbyStatusLine.textContent = `Starting in ${seconds}`;
    return;
  }
  if (allReady) {
    lobbyStatusLine.textContent = "Starting soon";
    return;
  }

  const waitingSlots = players
    .filter((player) => !player.connected || !player.ready)
    .map((player) => player.slot);
  if (players.length < 2) {
    const nextSlot = [1, 2, 3, 4].find((slot) => !bySlot.has(slot));
    if (nextSlot) waitingSlots.push(nextSlot);
  }
  const uniqueSlots = [...new Set(waitingSlots)];
  lobbyStatusLine.textContent = uniqueSlots.length
    ? `Waiting for ${uniqueSlots.map((slot) => `P${slot}`).join(", ")}`
    : "Starting soon";
}

function updateRematchStatus(status) {
  const players = status.players || [];
  const readyCount = players.filter((player) => player.connected && player.ready).length;
  const ownPlayer = players.find((player) => player.slot === joinedSlot);
  const rematchReady = Boolean(ownPlayer && ownPlayer.ready);
  rematchReadyButton.classList.toggle("ready", rematchReady);
  rematchReadyButton.textContent = rematchReady ? "CANCEL READY" : "READY TO REMATCH";
  rematchReadyButton.setAttribute("aria-pressed", String(rematchReady));
  rematchStatus.textContent = `${readyCount} of ${players.length} players ready`;

  const snapshot = latestSnapshot;
  const winner = players.find((player) => player.slot === snapshot?.winnerSlot);
  rematchTitle.textContent = snapshot?.draw
    ? "The match is a draw"
    : winner ? `${winner.name} wins` : "Match complete";
  rematchScore.textContent = (snapshot?.score || []).map((score, index) => {
    const player = players.find((item) => item.slot === index + 1);
    return player ? `P${index + 1} ${score}` : "";
  }).filter(Boolean).join("  ·  ");
}

function dismissPracticeHint() {
  controlPanel.classList.add("practice-started");
}

function resetLobbyPoseHint() {
  if (performance.now() < lobbyPoseHintUntil) return;
  lobbyPoseHintUntil = 0;
  if (performance.now() >= practiceStateUntil) practiceState = "";
  lobbyPoseHint.textContent = "Tap your hero to pose";
  window.clearTimeout(lobbyPoseResetTimer);
  lobbyPoseResetTimer = 0;
}

function finishJoinAttempt() {
  joinPending = false;
  joinButton.disabled = false;
  joinButton.textContent = "JOIN";
}

function getJoinErrorMessage(error) {
  const messages = {
    ROOM_FULL: "This room is full. (ROOM_FULL)",
    ROOM_NOT_FOUND: "Room not found. Check the room code. (ROOM_NOT_FOUND)",
    INVALID_PAYLOAD: "Check the room code, name, and selected hero. (INVALID_PAYLOAD)",
    RATE_LIMITED: "Too many join attempts. Wait a moment and retry. (RATE_LIMITED)",
    INVALID_SESSION: "Your saved session is invalid. Please try joining again. (INVALID_SESSION)"
  };
  if (messages[error?.code]) return messages[error.code];
  if (error?.code) return `${error.message || "Could not join the room."} (${error.code})`;
  return error?.message || "Could not join the room. Please try again.";
}

function handleJoinResponse(request, allowExpiredTokenRetry, transportError, response) {
  try {
    if (transportError) {
      console.error("Join request did not receive a server response.", transportError);
      joinError.textContent = "The server did not respond. Check your connection and try again.";
      finishJoinAttempt();
      return;
    }

    if (response?.error?.code === "INVALID_SESSION" && request.sessionToken && allowExpiredTokenRetry) {
      removeStoredValue(sessionKey(request.roomCode));
      sendJoinRequest({ ...request, sessionToken: undefined }, false);
      return;
    }
    if (response?.error) {
      console.warn("Server rejected the join request.", response.error);
      joinError.textContent = getJoinErrorMessage(response.error);
      finishJoinAttempt();
      return;
    }
    if (!Number.isInteger(response?.slot) || typeof response.sessionToken !== "string") {
      throw new Error("The server returned an invalid join response.");
    }

    joinedSlot = response.slot;
    reconnecting = false;
    storeValue(sessionKey(request.roomCode), response.sessionToken);
    storeValue("shadowbound-player-name", request.name);
    storeValue("shadowbound-hero-id", request.heroId);
    blurActiveControl();
    joinScreen.hidden = true;
    controlPanel.hidden = false;
    resizeLobbyHeroCanvas();
    blurActiveControl();
    identity.textContent = `P${joinedSlot}`;
    identity.style.color = fighterColors[joinedSlot - 1];
    roomCodeText.textContent = request.roomCode;
    updateLobbyIdentity();
    lobbyOverlay.hidden = false;
    controlPanel.classList.add("is-lobby");
    controlPanel.classList.remove("is-match");
    requestWakeLock();
    finishJoinAttempt();
    renderKeyboardDebug();
  } catch (error) {
    console.error("Could not complete the join request.", error);
    joinError.textContent = getJoinErrorMessage(error);
    finishJoinAttempt();
  }
}

function sendJoinRequest(request, allowExpiredTokenRetry) {
  try {
    socket.timeout(8000).emit("player:join", request, (transportError, response) => {
      handleJoinResponse(request, allowExpiredTokenRetry, transportError, response);
    });
  } catch (error) {
    console.error("Could not send the join request.", error);
    joinError.textContent = getJoinErrorMessage(error);
    finishJoinAttempt();
  }
}

function joinRoom() {
  if (joinPending) return;
  joinError.textContent = "";
  if (!socket.connected) {
    joinError.textContent = "Not connected to the game server. Check your connection and try again.";
    return;
  }

  try {
    roomCode = roomCodeInput.value.trim().toUpperCase();
    const name = nameInput.value.trim();
    const heroId = heroIds.includes(selectedHeroId) ? selectedHeroId : heroIds[0];
    selectedHeroId = heroId;
    const sessionToken = readStoredValue(sessionKey(roomCode)) || undefined;
    joinPending = true;
    joinButton.disabled = true;
    joinButton.textContent = "Joining...";
    sendJoinRequest({ roomCode, name, heroId, sessionToken }, true);
  } catch (error) {
    console.error("Could not start the join request.", error);
    joinError.textContent = getJoinErrorMessage(error);
    finishJoinAttempt();
  }
}

updateSpecialActionLabel(selectedHeroId);
renderHeroPicker();
joinButton.addEventListener("click", joinRoom);
roomCodeInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") joinRoom();
});

readyButton.addEventListener("click", () => {
  ready = !ready;
  readyButton.classList.toggle("ready", ready);
  readyButtonLabel.textContent = ready ? "CANCEL READY" : "READY";
  readyButton.setAttribute("aria-pressed", String(ready));
  socket.emit("player:ready", { ready });
});

rematchReadyButton.addEventListener("click", () => {
  if (latestRoomStatus?.phase !== "matchEnd") return;
  const ownPlayer = latestRoomStatus.players.find((player) => player.slot === joinedSlot);
  socket.emit("player:ready", { ready: !ownPlayer?.ready });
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
  clearAllInputs();
});

socket.on("room:status", (status) => {
  const previousPhase = latestRoomStatus?.phase;
  if (previousPhase !== status.phase) blurActiveControl();
  latestRoomStatus = status;
  if (status.mapId) updateLobbyMapName(status.mapId);
  if (status.phase !== "fighting") resetSpecialMeterState();
  renderLobbyRoster(status.players);
  updateLobbyStatus(status);
  const lobbyVisible = status.phase === "lobby" || status.phase === "countdown";
  if (!lobbyVisible) {
    if (previousPhase === "lobby") clearAllInputs();
    lobbyOverlay.hidden = true;
  } else {
    lobbyOverlay.hidden = false;
  }
  rematchOverlay.hidden = status.phase !== "matchEnd";
  if (status.phase === "matchEnd") updateRematchStatus(status);
  controlPanel.classList.toggle("is-lobby", lobbyVisible);
  controlPanel.classList.toggle("is-match", status.phase === "fighting");
  const player = status.players.find((item) => item.slot === joinedSlot);
  if (player) {
    ready = player.ready;
    readyButton.classList.toggle("ready", ready);
    readyButtonLabel.textContent = ready ? "CANCEL READY" : "READY";
    readyButton.setAttribute("aria-pressed", String(ready));
    if (heroIds.includes(player.heroId) && player.heroId !== selectedHeroId) {
      selectedHeroId = player.heroId;
      storeValue("shadowbound-hero-id", selectedHeroId);
      updateLobbyIdentity();
    }
  }
  renderKeyboardDebug();
});

socket.on("state:snapshot", (snapshot) => {
  if (!snapshot) return;
  latestSnapshot = snapshot;
  if (snapshot.mapId) updateLobbyMapName(snapshot.mapId);
  const previousPhase = latestRoomStatus?.phase;
  if (previousPhase !== snapshot.phase) blurActiveControl();
  latestRoomStatus = { ...(latestRoomStatus || {}), phase: snapshot.phase };
  if (previousPhase === "lobby" && snapshot.phase !== "lobby") clearAllInputs();
  const lobbyVisible = snapshot.phase === "lobby" || snapshot.phase === "countdown";
  controlPanel.classList.toggle("is-lobby", lobbyVisible);
  controlPanel.classList.toggle("is-match", snapshot.phase === "fighting");
  rematchOverlay.hidden = snapshot.phase !== "matchEnd";
  if (snapshot.phase === "matchEnd" && latestRoomStatus?.players) {
    updateRematchStatus(latestRoomStatus);
  }
  if (snapshot.phase !== "fighting") resetSpecialMeterState();
  if (snapshot.phase === "countdown") {
    lobbyOverlay.hidden = false;
    lobbyStatusLine.textContent = `Starting in ${Math.max(1, Math.ceil(snapshot.timer))}`;
  } else if (snapshot.phase !== "lobby") {
    lobbyOverlay.hidden = true;
  } else {
    lobbyOverlay.hidden = false;
  }
  if (!snapshot.fighters || !joinedSlot) return;
  const fighter = snapshot.fighters[joinedSlot - 1];
  if (!fighter) return;
  if (snapshot.phase === "fighting") updateVitals(fighter);
  renderKeyboardDebug();
});

function triggerLobbyEmote(emote) {
  if (latestRoomStatus?.phase !== "lobby" || !socket.connected) return;
  practiceState = emote;
  practiceDurationMs = window.SHADOWBOUND_CONFIG?.lobby?.emoteDurationMs || 900;
  practiceStateUntil = performance.now() + practiceDurationMs;
  lobbyPoseHint.textContent = `POSE · ${emote.toUpperCase()}`;
  lobbyPoseHintUntil = practiceStateUntil;
  window.clearTimeout(lobbyPoseResetTimer);
  lobbyPoseResetTimer = window.setTimeout(resetLobbyPoseHint, practiceDurationMs);
  dismissPracticeHint();
  socket.emit("lobby:emote", { emote }, (response) => {
    if (response?.error?.code === "RATE_LIMITED") {
      lobbyFeedback.textContent = "One emote per second.";
    } else if (response?.error) {
      lobbyFeedback.textContent = response.error.message;
    } else {
      lobbyFeedback.textContent = "";
    }
  });
}

heroCard.addEventListener("click", () => {
  const emote = lobbyEmotes[nextLobbyEmoteIndex];
  nextLobbyEmoteIndex = (nextLobbyEmoteIndex + 1) % lobbyEmotes.length;
  triggerLobbyEmote(emote);
});

function practiceHeroState(now) {
  const heldState = getHeldState();
  if (heldState.block) return "block";
  if (practiceState === "jump" && now < practiceStateUntil) return "jump";
  if (heldState.crouch) return "crouch";
  if (heldState.left || heldState.right) return "walk";
  if (practiceState && now < practiceStateUntil) return practiceState;
  practiceState = "";
  return "idle";
}

function renderPracticeHero(now) {
  if (!document.hidden && joinedSlot && latestRoomStatus?.phase === "lobby") {
    const { width, height } = lobbyHeroCanvas.getBoundingClientRect();
    if (width <= 0 || height <= 0) {
      requestAnimationFrame(renderPracticeHero);
      return;
    }
    const state = practiceHeroState(now);
    const progress = practiceState
      ? Math.max(0, Math.min(1, 1 - (practiceStateUntil - now) / Math.max(1, practiceDurationMs)))
      : 0;
    if (lobbyPoseHintUntil && now >= lobbyPoseHintUntil) {
      resetLobbyPoseHint();
    }
    lobbyHeroContext.clearRect(0, 0, width, height);
    drawLobbyAtmosphere(lobbyHeroContext, now, width, height);
    lobbyHeroContext.save();
    const feetY = height * 0.88;
    const scale = Math.min(height / 360, Math.max(0, (feetY - 8) / 390));
    lobbyHeroContext.translate(width / 2, feetY);
    lobbyHeroContext.scale(scale, scale);
    window.Heroes.draw(lobbyHeroContext, selectedHeroId, {
      x: 0,
      y: 0,
      facing: 1,
      state,
      t: prefersReducedMotion.matches ? 0 : now / 1000,
      p: prefersReducedMotion.matches ? 0 : progress,
      ring: fighterColors[joinedSlot - 1]
    });
    lobbyHeroContext.restore();
  }
  requestAnimationFrame(renderPracticeHero);
}
requestAnimationFrame(renderPracticeHero);

function drawLobbyAtmosphere(context, now, width, height) {
  const accent = window.Heroes.info(selectedHeroId).accent;
  const time = prefersReducedMotion.matches ? 0 : now / 1000;
  const glow = context.createRadialGradient(width / 2, height * 0.48, 4, width / 2, height * 0.48, height * 0.48);
  glow.addColorStop(0, `${accent}30`);
  glow.addColorStop(1, `${accent}00`);
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  context.fillStyle = accent;
  for (const particle of lobbyParticles) {
    const x = ((particle.x - 10 + time * particle.speed) % 450 + 450) % 450 / 450 * width;
    const y = particle.y / 400 * height
      + (prefersReducedMotion.matches ? 0 : Math.sin(time + particle.phase) * 4 * height / 400);
    context.globalAlpha = 0.16;
    context.beginPath();
    context.arc(x, y, particle.radius * height / 400, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 0.42;
  context.strokeStyle = fighterColors[joinedSlot - 1];
  context.lineWidth = Math.max(1, 1.5 * height / 400);
  context.beginPath();
  context.moveTo(width * 0.05, height * 0.88);
  context.lineTo(width * 0.95, height * 0.88);
  context.stroke();
  context.globalAlpha = 1;
}

function resizeLobbyHeroCanvas() {
  const { width, height } = lobbyHeroCanvas.getBoundingClientRect();
  if (width <= 0 || height <= 0) return;
  const pixelRatio = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * pixelRatio);
  const pixelHeight = Math.round(height * pixelRatio);
  if (lobbyHeroCanvas.width === pixelWidth && lobbyHeroCanvas.height === pixelHeight) return;
  lobbyHeroCanvas.width = pixelWidth;
  lobbyHeroCanvas.height = pixelHeight;
  lobbyHeroContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

if (typeof ResizeObserver !== "undefined") {
  new ResizeObserver(resizeLobbyHeroCanvas).observe(lobbyHeroCanvas);
}
window.addEventListener("resize", resizeLobbyHeroCanvas);

socket.on("error:notice", (notice) => {
  if (!joinScreen.hidden) joinError.textContent = `${notice.code}: ${notice.message}`;
});

function axisDirection(previous, value, positive) {
  const enter = controllerConfig.joystickDeadZone;
  const exit = Math.max(0, enter - controllerConfig.joystickHysteresis);
  if (previous) return (positive ? value : -value) > exit;
  return (positive ? value : -value) > enter;
}

function startJoystick(event) {
  if (activeJoystickPointer !== null || event.pointerType === "mouse" && event.button !== 0) return;
  if (event.clientX >= window.innerWidth / 2) return;
  event.preventDefault();
  dismissPracticeHint();
  activeJoystickPointer = event.pointerId;
  joystickCenter = { x: event.clientX, y: event.clientY };
  joystick.style.left = `${event.clientX}px`;
  joystick.style.top = `${event.clientY}px`;
  joystick.hidden = false;
  joystickHint.hidden = true;
  joystick.setPointerCapture(event.pointerId);
  joystickKnob.style.transform = "translate(-50%, -50%)";
  upwardFlicked = false;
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

function clearJoystick(event, shouldSend = true) {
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
  if (changed && shouldSend) sendHeldState();
}

leftZone.addEventListener("pointerdown", startJoystick);

joystick.addEventListener("pointermove", updateJoystick);
joystick.addEventListener("pointerup", clearJoystick);
joystick.addEventListener("pointercancel", clearJoystick);
joystick.addEventListener("pointerleave", clearJoystick);

function clearBlock() {
  if (!joystickDirections.block) return;
  joystickDirections.block = false;
  sendHeldState();
  refreshActionButton("block");
}

function refreshActionButton(action) {
  const button = actionButtons.get(action);
  if (button) {
    const lockedSpecial = action === "special" && button.classList.contains("is-locked");
    button.classList.toggle(
      "pressed",
      !lockedSpecial && (touchPressedActions.has(action) || keyboardMapper.isActionPressed(action))
    );
  }
}

function refreshActionButtons() {
  for (const action of actionButtons.keys()) refreshActionButton(action);
}

for (const button of document.querySelectorAll(".action-button")) {
  const action = button.dataset.action;

  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    dismissPracticeHint();
    button.setPointerCapture?.(event.pointerId);
    touchPressedActions.add(action);
    refreshActionButton(action);
    if (action === "block") {
      joystickDirections.block = true;
      sendHeldState();
    } else {
      sendAction(action);
    }
  });

  const clearAction = (event) => {
    touchPressedActions.delete(action);
    refreshActionButton(action);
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
  const neutral = { left: false, right: false, crouch: false, block: false };
  const shouldSendNeutral = !sameHeldState(getHeldState(), neutral)
    || !sameHeldState(lastSentHeldState, neutral);
  clearJoystick(undefined, false);
  joystickDirections.block = false;
  keyboardMapper.handleBlur();
  touchPressedActions.clear();
  refreshActionButtons();
  if (shouldSendNeutral) sendHeldState(true);
  renderKeyboardDebug();
}

function isTextEntryFocused() {
  const activeElement = document.activeElement;
  return activeElement instanceof HTMLElement
    && activeElement.matches("input, textarea");
}

function blurActiveControl() {
  const activeElement = document.activeElement;
  if (activeElement instanceof HTMLElement && activeElement.matches("input, textarea, button")) {
    activeElement.blur();
  }
}

function shouldPreventKeyboardDefault(event) {
  return preventDefaultCodes.has(event.code)
    || event.shiftKey && event.code.startsWith("Arrow");
}

function handleKeyboardDown(event) {
  if (isTextEntryFocused()) return;
  const preventReadyActivation = joinedSlot
    && latestRoomStatus?.phase === "lobby"
    && event.code === "Enter";
  if (shouldPreventKeyboardDefault(event) || preventReadyActivation) event.preventDefault();
  if (!joinedSlot || !keyboardMapper.isMapped(event.code)) return;

  controlPanel.classList.add("keyboard-active");
  if (!event.repeat) dismissPracticeHint();
  const result = keyboardMapper.handleKeyDown(event.code, event.repeat);
  refreshActionButtons();
  if (result.changed) sendHeldState();
  for (const action of result.actions) sendAction(action);
  for (const command of result.commands) {
    if (command === "ready" && latestRoomStatus?.phase === "lobby") {
      readyButton.click();
    } else if (command === "heroPose") {
      triggerLobbyEmote("victory");
    }
  }
  renderKeyboardDebug();
}

function handleKeyboardUp(event) {
  if (!isTextEntryFocused() && shouldPreventKeyboardDefault(event)) event.preventDefault();
  const result = keyboardMapper.handleKeyUp(event.code);
  if (!joinedSlot) return;
  refreshActionButtons();
  if (result.changed) sendHeldState();
  renderKeyboardDebug();
}

window.addEventListener("keydown", recordKeyboardDebugEvent, true);
window.addEventListener("keyup", recordKeyboardDebugEvent, true);
window.addEventListener("keydown", handleKeyboardDown, true);
window.addEventListener("keyup", handleKeyboardUp, true);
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

document.addEventListener("focusin", renderKeyboardDebug, true);
document.addEventListener("focusout", () => window.setTimeout(renderKeyboardDebug, 0), true);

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

renderKeyboardDebug();

setInterval(() => {
  if (socket.connected) socket.emit("input:heartbeat");
}, 250);
