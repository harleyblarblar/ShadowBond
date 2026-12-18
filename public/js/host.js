const socket = io();
const menuViews = document.querySelector("#menuScreens");
const menuHome = document.querySelector("#lobbyEmpty");
const playScreen = document.querySelector("#playScreen");
const howToPlayScreen = document.querySelector("#howToPlayScreen");
const settingsScreen = document.querySelector("#settingsScreen");
const createButton = document.querySelector("#createRoom");
const playButton = document.querySelector("#playButton");
const openJoinRoom = document.querySelector("#openJoinRoom");
const joinRoomForm = document.querySelector("#joinRoomForm");
const joinRoomCode = document.querySelector("#joinRoomCode");
const joinRoomError = document.querySelector("#joinRoomError");
const screenShakeSetting = document.querySelector("#screenShakeSetting");
const hitboxDebugSetting = document.querySelector("#hitboxDebugSetting");
const pingDisplaySetting = document.querySelector("#pingDisplaySetting");
const soundVolumeSetting = document.querySelector("#soundVolumeSetting");
const soundVolumeValue = document.querySelector("#soundVolumeValue");
const settingsError = document.querySelector("#settingsError");
const pingStatus = document.querySelector("#pingStatus");
const lobbyRoom = document.querySelector("#lobbyRoom");
const arenaPanel = document.querySelector("#arenaPanel");
const roomCode = document.querySelector("#roomCode");
const roomQr = document.querySelector("#roomQr");
const hostError = document.querySelector("#hostError");
const lobbyMessage = document.querySelector("#lobbyMessage");
const lobbyError = document.querySelector("#lobbyError");
const startButton = document.querySelector("#startMatch");
const arenaRoomCode = document.querySelector("#arenaRoomCode");
const matchResult = document.querySelector("#matchResult");
const matchResultTitle = document.querySelector("#matchResultTitle");
const matchResultScore = document.querySelector("#matchResultScore");
const matchResultError = document.querySelector("#matchResultError");
const hostRematch = document.querySelector("#hostRematch");
const arenaRenderer = window.shadowBoundArena;
const Maps = window.Maps;
const gameConfig = window.SHADOWBOUND_GAME_CONFIG;
const presentationConfig = gameConfig.presentation;
const mapThumbnail = document.querySelector("#mapThumbnail");
const mapThumbnailContext = mapThumbnail.getContext("2d");
const mapName = document.querySelector("#mapName");
const mapTag = document.querySelector("#mapTag");
const mapError = document.querySelector("#mapError");
const mapPrevious = document.querySelector("#mapPrevious");
const mapNext = document.querySelector("#mapNext");
const randomMapButton = document.querySelector("#randomMap");
const arenaDebug = document.querySelector("#arenaDebug");
const arenaDebugEnabled = new URLSearchParams(window.location.search).get("debug") === "1";

const hostSessionKey = "shadowbound-host";
const mapChoiceKey = "shadowbound-map-id";
const mapChoices = [...Maps.ids, "random"];
let latestRoomStatus = null;
let selectedMapId = loadMapChoice();
let startPending = false;
let rematchPending = false;
let pingInterval = null;
let audioContext = null;
let preferences = loadPreferences();
const menuViewsById = [menuHome, playScreen, howToPlayScreen, settingsScreen];
const menuMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const menuHeroContext = document.querySelector("#menuHeroCanvas").getContext("2d");
const menuAtmosphereCanvas = document.querySelector("#menuAtmosphere");
const menuAtmosphereContext = menuAtmosphereCanvas.getContext("2d");
const menuParticles = Array.from({ length: 24 }, (_, index) => ({
  x: (index * 67 + 13) % menuAtmosphereCanvas.width,
  y: (index * 131 + 37) % menuAtmosphereCanvas.height,
  speed: 5 + (index % 5) * 2,
  radius: 1 + (index % 3) * 0.6
}));

function validMapChoice(mapId) {
  return mapId === "random" || Maps.isValid(mapId);
}

function loadMapChoice() {
  try {
    const savedMapId = localStorage.getItem(mapChoiceKey);
    return validMapChoice(savedMapId) ? savedMapId : "citadel";
  } catch {
    mapError.textContent = "The saved map choice could not be read.";
    return "citadel";
  }
}

function saveMapChoice() {
  try {
    localStorage.setItem(mapChoiceKey, selectedMapId);
    return true;
  } catch {
    mapError.textContent = "The map choice could not be saved in this browser.";
    return false;
  }
}

function renderMapPicker() {
  const map = Maps.get(selectedMapId === "random" ? "citadel" : selectedMapId);
  mapName.textContent = selectedMapId === "random" ? "Random arena" : map.name;
  mapTag.textContent = selectedMapId === "random"
    ? "The server chooses the battlefield when the match starts."
    : map.tag;
  randomMapButton.setAttribute("aria-pressed", String(selectedMapId === "random"));
  const disabled = Boolean(latestRoomStatus && latestRoomStatus.phase !== "lobby");
  mapPrevious.disabled = disabled;
  mapNext.disabled = disabled;
  randomMapButton.disabled = disabled;
  mapThumbnailContext.clearRect(0, 0, mapThumbnail.width, mapThumbnail.height);
  mapThumbnailContext.save();
  mapThumbnailContext.scale(mapThumbnail.width / 1600, mapThumbnail.height / 900);
  const arena = {
    w: 1600,
    h: 900,
    groundY: map.groundY,
    platforms: map.platforms.map((platform) => ({
      x: platform.x,
      y: platform.y,
      w: platform.width
    })),
    theme: map.theme,
    t: 0
  };
  window.Arena.draw(mapThumbnailContext, arena);
  window.Arena.vignette(mapThumbnailContext, arena);
  mapThumbnailContext.restore();
}

function selectMap(mapId) {
  if (!validMapChoice(mapId) || mapId === selectedMapId) return;
  const previousMapId = latestRoomStatus?.mapId || selectedMapId;
  selectedMapId = mapId;
  mapError.textContent = "";
  saveMapChoice();
  renderMapPicker();
  if (!latestRoomStatus || latestRoomStatus.phase !== "lobby") return;
  socket.emit("host:setMap", { mapId }, (response) => {
    if (response?.error) {
      mapError.textContent = response.error.message || response.error.code || "Could not change map.";
      selectedMapId = previousMapId;
      saveMapChoice();
      renderMapPicker();
      return;
    }
    if (response?.mapId) selectedMapId = response.mapId;
    mapError.textContent = "";
    saveMapChoice();
    renderMapPicker();
  });
}

function stepMapChoice(direction) {
  const currentIndex = mapChoices.indexOf(selectedMapId);
  const nextIndex = (currentIndex + direction + mapChoices.length) % mapChoices.length;
  selectMap(mapChoices[nextIndex]);
}

function renderArenaDebug(snapshot = arenaRenderer.latestSnapshot) {
  if (!arenaDebug) return;
  arenaDebug.hidden = !arenaDebugEnabled;
  if (!arenaDebugEnabled) return;
  const canvas = arenaRenderer.canvas;
  const fighters = Array.isArray(snapshot?.fighters) ? snapshot.fighters : [];
  const activeFighters = fighters.filter(Boolean);
  arenaDebug.textContent = [
    "ARENA DEBUG",
    `Heroes: ${typeof window.Heroes?.draw} · Arena: ${typeof window.Arena?.draw}`,
    `phase: ${snapshot?.phase || latestRoomStatus?.phase || "no snapshot"} · paused: ${Boolean(snapshot?.paused)}`,
    `fighters: ${activeFighters.length}/${fighters.length || gameConfig.room.maxPlayers}`,
    `canvas: ${canvas.width}x${canvas.height} · hidden: ${Boolean(canvas.closest("[hidden]"))}`,
    ...fighters.map((fighter, index) => fighter
      ? `P${fighter.slot}: ${fighter.heroId || "no hero"} · ${fighter.state || "no state"} · x=${fighter.x} y=${fighter.y} · alive=${fighter.alive}`
      : `P${index + 1}: no fighter`)
  ].join("\n");
}

function loadPreferences() {
  const defaults = presentationConfig.defaults;
  let saved = {};
  try {
    const serialized = localStorage.getItem(presentationConfig.settingsKey);
    if (serialized) {
      saved = JSON.parse(serialized);
      if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
        saved = {};
        settingsError.textContent = "Saved settings were invalid; choose values and save again.";
      }
    }
  } catch {
    settingsError.textContent = "Saved settings could not be read; choose values and save again.";
  }
  return {
    screenShake: typeof saved.screenShake === "boolean" ? saved.screenShake : defaults.screenShake,
    hitboxDebug: typeof saved.hitboxDebug === "boolean" ? saved.hitboxDebug : defaults.hitboxDebug,
    pingDisplay: typeof saved.pingDisplay === "boolean" ? saved.pingDisplay : defaults.pingDisplay,
    soundVolume: Number.isFinite(saved.soundVolume)
      ? Math.max(0, Math.min(1, saved.soundVolume))
      : defaults.soundVolume
  };
}

function savePreferences() {
  try {
    localStorage.setItem(presentationConfig.settingsKey, JSON.stringify(preferences));
    settingsError.textContent = "";
  } catch {
    settingsError.textContent = "Settings could not be saved in this browser.";
  }
}

function applyPreferences() {
  screenShakeSetting.checked = preferences.screenShake;
  hitboxDebugSetting.checked = preferences.hitboxDebug;
  pingDisplaySetting.checked = preferences.pingDisplay;
  soundVolumeSetting.value = String(preferences.soundVolume);
  soundVolumeValue.value = `${Math.round(preferences.soundVolume * 100)}%`;
  arenaRenderer.setPresentationSettings(preferences);
  updatePingDisplay();
}

function showMenuView(view) {
  menuViews.hidden = false;
  for (const section of menuViewsById) {
    const active = section === view;
    section.hidden = !active;
    if (!active) section.classList.remove("is-entering");
  }
  view.classList.remove("is-entering");
  if (!menuMotion.matches) {
    void view.offsetWidth;
    view.classList.add("is-entering");
  }
}

function drawMenuShowcase(now = 0) {
  if (document.hidden) {
    if (!menuMotion.matches) requestAnimationFrame(drawMenuShowcase);
    return;
  }
  const canvas = menuHeroContext.canvas;
  const context = menuHeroContext;
  context.clearRect(0, 0, canvas.width, canvas.height);
  const spacing = canvas.width / 6;
  for (let index = 0; index < window.Heroes.ids.length; index += 1) {
    const heroId = window.Heroes.ids[index];
    context.save();
    context.translate(spacing * (index + 1), canvas.height - 30);
    context.scale(0.52, 0.52);
    window.Heroes.draw(context, heroId, {
      x: 0,
      y: 0,
      facing: index < 2 ? 1 : -1,
      state: "idle",
      t: menuMotion.matches ? 0 : now / 1000,
      p: 0,
      ring: window.Heroes.info(heroId).accent
    });
    context.restore();
  }
  if (!menuMotion.matches) requestAnimationFrame(drawMenuShowcase);
}

function drawMenuAtmosphere(now = 0) {
  menuAtmosphereContext.clearRect(0, 0, menuAtmosphereCanvas.width, menuAtmosphereCanvas.height);
  const seconds = menuMotion.matches ? 0 : now / 1000;
  for (let index = 0; index < menuParticles.length; index += 1) {
    const particle = menuParticles[index];
    const x = (particle.x + seconds * particle.speed) % menuAtmosphereCanvas.width;
    const y = particle.y + (menuMotion.matches ? 0 : Math.sin(seconds + index) * 8);
    menuAtmosphereContext.globalAlpha = 0.16 + (index % 3) * 0.035;
    menuAtmosphereContext.fillStyle = index % 4 === 0 ? "#ff9a3c" : "#b9aaff";
    menuAtmosphereContext.beginPath();
    menuAtmosphereContext.arc(x, y, particle.radius, 0, Math.PI * 2);
    menuAtmosphereContext.fill();
  }
  menuAtmosphereContext.globalAlpha = 1;
  if (!menuMotion.matches && !document.hidden) requestAnimationFrame(drawMenuAtmosphere);
}

function ensureAudioContext() {
  if (!window.AudioContext) {
    settingsError.textContent = "Synthesized audio is unavailable in this browser.";
    return null;
  }
  if (!audioContext) audioContext = new window.AudioContext();
  if (audioContext.state === "suspended") {
    audioContext.resume().catch(() => {
      settingsError.textContent = "Audio could not start. Interact with the page to enable it.";
    });
  }
  return audioContext;
}

function playMatchSound(event) {
  if (preferences.soundVolume <= 0) return;
  const key = event.type === "hit" ? "hit" : event.type;
  const frequency = presentationConfig.soundFrequencies[key];
  if (!frequency) return;
  const context = ensureAudioContext();
  if (!context) return;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const now = context.currentTime;
  oscillator.type = event.type === "block" ? "triangle" : "sine";
  oscillator.frequency.setValueAtTime(frequency, now);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(50, frequency * 0.72), now + 0.13);
  gain.gain.setValueAtTime(preferences.soundVolume * 0.24, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.17);
}

function pingOnce() {
  if (!preferences.pingDisplay || !socket.connected) return;
  const startedAt = performance.now();
  socket.timeout(1200).emit("net:ping", (error) => {
    if (!preferences.pingDisplay) return;
    pingStatus.textContent = error
      ? "PING LOST"
      : `PING ${Math.round(performance.now() - startedAt)} MS`;
  });
}

function updatePingDisplay() {
  pingStatus.hidden = !preferences.pingDisplay;
  if (!preferences.pingDisplay) {
    if (pingInterval) clearInterval(pingInterval);
    pingInterval = null;
    return;
  }
  pingStatus.textContent = "PING --";
  if (!pingInterval) {
    pingOnce();
    pingInterval = setInterval(pingOnce, presentationConfig.pingIntervalMs);
  }
}

function restoreHost() {
  try {
    const saved = JSON.parse(localStorage.getItem(hostSessionKey));
    if (!saved || !saved.roomCode || !saved.hostToken) return;
    socket.emit("host:resume", { ...saved, mapId: selectedMapId }, (response) => {
      if (response && response.ok) showRoom(saved.roomCode);
    });
  } catch {
    localStorage.removeItem(hostSessionKey);
  }
}

function showRoom(code) {
  menuViews.hidden = true;
  lobbyRoom.hidden = false;
  roomCode.textContent = code;
  arenaRoomCode.textContent = code;
  roomQr.src = `/room/${encodeURIComponent(code)}/qr.png?cache=${Date.now()}`;
  document.title = `ShadowBound - Room ${code}`;
  renderMapPicker();
}

playButton.addEventListener("click", () => showMenuView(playScreen));
document.querySelector("#howToPlayButton").addEventListener("click", () => showMenuView(howToPlayScreen));
document.querySelector("#settingsButton").addEventListener("click", () => showMenuView(settingsScreen));
document.querySelector("#backFromPlay").addEventListener("click", () => showMenuView(menuHome));
document.querySelector("#backFromHowToPlay").addEventListener("click", () => showMenuView(menuHome));
document.querySelector("#backFromSettings").addEventListener("click", () => showMenuView(menuHome));
mapPrevious.addEventListener("click", () => stepMapChoice(-1));
mapNext.addEventListener("click", () => stepMapChoice(1));
randomMapButton.addEventListener("click", () => selectMap("random"));

openJoinRoom.addEventListener("click", () => {
  joinRoomForm.hidden = false;
  openJoinRoom.setAttribute("aria-expanded", "true");
  joinRoomCode.maxLength = gameConfig.room.codeLength;
  joinRoomCode.focus();
});
joinRoomForm.addEventListener("submit", (event) => {
  const normalizedCode = joinRoomCode.value.trim().toUpperCase();
  const validCharacters = [...normalizedCode].every((character) =>
    gameConfig.room.codeAlphabet.includes(character)
  );
  if (normalizedCode.length !== gameConfig.room.codeLength || !validCharacters) {
    event.preventDefault();
    joinRoomError.textContent = `Enter a ${gameConfig.room.codeLength}-character room code.`;
    return;
  }
  joinRoomCode.value = normalizedCode;
  joinRoomError.textContent = "";
  event.preventDefault();
  const controllerUrl = new URL("/controller", window.location.origin);
  controllerUrl.searchParams.set("room", normalizedCode);
  const controllerWindow = window.open(controllerUrl.href, "_blank");
  if (controllerWindow) {
    controllerWindow.opener = null;
  } else {
    window.location.assign(controllerUrl.href);
  }
});

for (const [input, key] of [
  [screenShakeSetting, "screenShake"],
  [hitboxDebugSetting, "hitboxDebug"],
  [pingDisplaySetting, "pingDisplay"]
]) {
  input.addEventListener("change", () => {
    preferences[key] = input.checked;
    savePreferences();
    applyPreferences();
  });
}
soundVolumeSetting.addEventListener("input", () => {
  preferences.soundVolume = Number(soundVolumeSetting.value);
  soundVolumeValue.value = `${Math.round(preferences.soundVolume * 100)}%`;
  savePreferences();
});
document.addEventListener("pointerdown", () => {
  if (preferences.soundVolume > 0) ensureAudioContext();
}, { once: true });
document.addEventListener("keydown", () => {
  if (preferences.soundVolume > 0) ensureAudioContext();
}, { once: true });

createButton.addEventListener("click", () => {
  createButton.disabled = true;
  hostError.textContent = "";
  socket.emit("host:create", { mapId: selectedMapId }, (response) => {
    createButton.disabled = false;
    if (!response || response.error) {
      hostError.textContent = response?.error?.message || "Could not create room";
      return;
    }
    localStorage.setItem(hostSessionKey, JSON.stringify({
      roomCode: response.roomCode,
      hostToken: response.hostToken,
      mapId: selectedMapId
    }));
    showRoom(response.roomCode);
  });
});

function updateStartControl(status) {
  const players = status.players;
  const allReady = players.length >= 2 && players.every((player) => player.connected && player.ready);
  startButton.disabled = startPending || status.phase !== "lobby" || !allReady;

  if (startPending) {
    lobbyMessage.textContent = "Starting match...";
  } else if (players.length === 0) {
    lobbyMessage.textContent = "Waiting for P1 to join.";
  } else if (players.some((player) => !player.connected)) {
    const disconnected = players.find((player) => !player.connected);
    lobbyMessage.textContent = `Waiting for P${disconnected.slot} to reconnect.`;
  } else if (players.some((player) => !player.ready)) {
    const unready = players.filter((player) => !player.ready).map((player) => `P${player.slot}`);
    lobbyMessage.textContent = `Waiting for ${unready.join(" and ")} to READY.`;
  } else if (players.length < 2) {
    lobbyMessage.textContent = "Waiting for at least one more fighter to join.";
  } else {
    const occupied = new Set(players.map((player) => player.slot));
    const maxPlayers = window.SHADOWBOUND_GAME_CONFIG.room.maxPlayers;
    const nextSlot = Array.from({ length: maxPlayers }, (_, index) => index + 1)
      .find((slot) => !occupied.has(slot));
    lobbyMessage.textContent = nextSlot
      ? `All joined fighters are READY. Start now, or wait for P${nextSlot}.`
      : "All four fighters are READY. Start the match when you're ready.";
  }
}

startButton.addEventListener("click", () => {
  if (!latestRoomStatus || startButton.disabled) return;
  startPending = true;
  lobbyError.textContent = "";
  updateStartControl(latestRoomStatus);
  socket.emit("host:start", (response) => {
    startPending = false;
    if (!response || response.error) {
      lobbyError.textContent = response?.error?.message || "Could not start the match";
    }
    if (latestRoomStatus) updateStartControl(latestRoomStatus);
  });
});

hostRematch.addEventListener("click", () => {
  if (rematchPending) return;
  rematchPending = true;
  hostRematch.disabled = true;
  matchResultError.textContent = "";
  socket.emit("host:rematch", (response) => {
    rematchPending = false;
    hostRematch.disabled = false;
    if (!response || response.error) {
      matchResultError.textContent = response?.error?.message || "Could not start the rematch";
    }
  });
});

function updateMatchResult(snapshot) {
  const players = latestRoomStatus?.players || [];
  const winner = players.find((player) => player.slot === snapshot.winnerSlot);
  matchResultTitle.textContent = snapshot.draw
    ? "DRAW"
    : winner ? `${winner.name} WINS THE MATCH` : "MATCH COMPLETE";
  matchResultScore.textContent = (snapshot.score || []).map((score, index) => {
    const player = players.find((item) => item.slot === index + 1);
    return player ? `P${index + 1} ${score}` : "";
  }).filter(Boolean).join("  ·  ");
  matchResult.hidden = snapshot.phase !== "matchEnd";
}

socket.on("room:status", (status) => {
  latestRoomStatus = status;
  if (status.mapId) {
    arenaRenderer.setMapId(status.mapId);
    if (status.phase === "lobby") {
      selectedMapId = status.mapId;
      saveMapChoice();
      renderMapPicker();
    }
  }
  arenaRenderer.setPlayers(status.players);
  window.shadowBoundLobby.setPlayers(status.players);
  updateStartControl(status);
  renderArenaDebug();

  if (status.phase !== "lobby") {
    lobbyRoom.hidden = true;
    arenaPanel.hidden = false;
  }
});

socket.on("match:event", (event) => {
  arenaRenderer.playMatchEvent(event);
  playMatchSound(event);
});

socket.on("lobby:emote", (payload) => {
  if (payload && Number.isInteger(payload.slot)) {
    window.shadowBoundLobby.playEmote(payload.slot, payload.emote);
  }
});

socket.on("state:snapshot", (snapshot) => {
  arenaRenderer.setSnapshot(snapshot);
  if (snapshot.mapId) arenaRenderer.setMapId(snapshot.mapId);
  renderArenaDebug(snapshot);
  updateMatchResult(snapshot);
  if (snapshot.phase === "countdown") {
    lobbyMessage.textContent = `FIGHT BEGINS IN ${Math.ceil(snapshot.timer)}`;
  }
  if (snapshot.phase !== "lobby") {
    lobbyRoom.hidden = true;
    arenaPanel.hidden = false;
  }
});

socket.on("connect", () => {
  restoreHost();
  updatePingDisplay();
});
socket.on("disconnect", () => {
  if (preferences.pingDisplay) pingStatus.textContent = "PING LOST";
});

applyPreferences();
drawMenuShowcase();
drawMenuAtmosphere();

async function requestAutomaticFullscreen() {
  if (!document.fullscreenEnabled || document.fullscreenElement) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
  } catch {
    // Browser security policy may require a user gesture.
  }
}

requestAutomaticFullscreen();
document.addEventListener("pointerdown", requestAutomaticFullscreen, { once: true });
document.addEventListener("keydown", requestAutomaticFullscreen, { once: true });
