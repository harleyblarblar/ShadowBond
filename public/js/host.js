const socket = io();
const createButton = document.querySelector("#createRoom");
const lobbyEmpty = document.querySelector("#lobbyEmpty");
const lobbyRoom = document.querySelector("#lobbyRoom");
const arenaPanel = document.querySelector("#arenaPanel");
const roomCode = document.querySelector("#roomCode");
const roomQr = document.querySelector("#roomQr");
const playerList = document.querySelector("#playerList");
const hostError = document.querySelector("#hostError");
const arenaRoomCode = document.querySelector("#arenaRoomCode");
const arenaRenderer = window.shadowBoundArena;

const hostSessionKey = "shadowbound-host";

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

socket.on("room:status", (status) => {
  arenaRenderer.setPlayers(status.players);
  playerList.replaceChildren();
  for (let slot = 1; slot <= status.maxPlayers; slot += 1) {
    const player = status.players.find((item) => item.slot === slot);
    const chip = document.createElement("div");
    chip.className = `player-chip p${slot}`;
    const label = document.createElement("span");
    label.textContent = `P${slot}`;
    const name = document.createElement("strong");
    name.textContent = player ? player.name : "Waiting...";
    const state = document.createElement("small");
    state.textContent = player
      ? `${player.connected ? "Connected" : "Disconnected — grace period"}${player.ready ? " - Ready" : ""}`
      : "Open slot";
    chip.append(label, name, state);
    playerList.appendChild(chip);
  }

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
