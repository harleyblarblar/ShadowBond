const socket = io();
const createButton = document.querySelector("#createRoom");
const lobbyEmpty = document.querySelector("#lobbyEmpty");
const lobbyRoom = document.querySelector("#lobbyRoom");
const arenaPanel = document.querySelector("#arenaPanel");
const roomCode = document.querySelector("#roomCode");
const roomQr = document.querySelector("#roomQr");
const playerList = document.querySelector("#playerList");
const hostError = document.querySelector("#hostError");
const lobbyMessage = document.querySelector("#lobbyMessage");
const lobbyError = document.querySelector("#lobbyError");
const startButton = document.querySelector("#startMatch");
const arenaRoomCode = document.querySelector("#arenaRoomCode");
const arenaRenderer = window.shadowBoundArena;

const hostSessionKey = "shadowbound-host";
let latestRoomStatus = null;
let startPending = false;

function restoreHost() {
  try {
    const saved = JSON.parse(localStorage.getItem(hostSessionKey));
    if (!saved || !saved.roomCode || !saved.hostToken) return;
    socket.emit("host:resume", saved, (response) => {
      if (response && response.ok) showRoom(saved.roomCode);
    });
  } catch {
    localStorage.removeItem(hostSessionKey);
  }
}

function showRoom(code) {
  lobbyEmpty.hidden = true;
  lobbyRoom.hidden = false;
  roomCode.textContent = code;
  arenaRoomCode.textContent = code;
  roomQr.src = `/room/${encodeURIComponent(code)}/qr.png?cache=${Date.now()}`;
  document.title = `ShadowBound - Room ${code}`;
}

createButton.addEventListener("click", () => {
  createButton.disabled = true;
  hostError.textContent = "";
  socket.emit("host:create", (response) => {
    createButton.disabled = false;
    if (!response || response.error) {
      hostError.textContent = response?.error?.message || "Could not create room";
      return;
    }
    localStorage.setItem(hostSessionKey, JSON.stringify({
      roomCode: response.roomCode,
      hostToken: response.hostToken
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
    lobbyMessage.textContent = "Waiting for players to join.";
  } else if (players.length < 2) {
    lobbyMessage.textContent = "At least two players must join before the match can start.";
  } else if (!allReady) {
    lobbyMessage.textContent = "Waiting for every connected player to be READY.";
  } else {
    lobbyMessage.textContent = "All players are READY. Start the match when you're ready.";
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

socket.on("room:status", (status) => {
  latestRoomStatus = status;
  arenaRenderer.setPlayers(status.players);
  playerList.replaceChildren();
  playerList.hidden = status.players.length === 0;
  for (const player of status.players) {
    const chip = document.createElement("div");
    chip.className = `player-chip p${player.slot}`;
    const label = document.createElement("span");
    label.textContent = `P${player.slot}`;
    const name = document.createElement("strong");
    name.textContent = player.name;
    const state = document.createElement("small");
    state.textContent = `${player.connected ? "Connected" : "Disconnected — grace period"}${player.ready ? " - Ready" : ""}`;
    chip.append(label, name, state);
    playerList.appendChild(chip);
  }
  updateStartControl(status);

  if (status.phase !== "lobby") {
    lobbyRoom.hidden = true;
    arenaPanel.hidden = false;
  }
});

socket.on("state:snapshot", (snapshot) => {
  arenaRenderer.setSnapshot(snapshot);
  if (snapshot.phase !== "lobby") {
    lobbyRoom.hidden = true;
    arenaPanel.hidden = false;
  }
});

socket.on("connect", restoreHost);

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
