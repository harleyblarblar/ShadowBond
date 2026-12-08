const socket = io();
const createButton = document.querySelector("#createRoom");
const lobbyEmpty = document.querySelector("#lobbyEmpty");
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

const hostSessionKey = "shadowbound-host";
let latestRoomStatus = null;
let startPending = false;
let rematchPending = false;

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
  arenaRenderer.setPlayers(status.players);
  window.shadowBoundLobby.setPlayers(status.players);
  updateStartControl(status);

  if (status.phase !== "lobby") {
    lobbyRoom.hidden = true;
    arenaPanel.hidden = false;
  }
});

socket.on("lobby:emote", (payload) => {
  if (payload && Number.isInteger(payload.slot)) {
    window.shadowBoundLobby.playEmote(payload.slot, payload.emote);
  }
});

socket.on("state:snapshot", (snapshot) => {
  arenaRenderer.setSnapshot(snapshot);
  updateMatchResult(snapshot);
  if (snapshot.phase === "countdown") {
    lobbyMessage.textContent = `FIGHT BEGINS IN ${Math.ceil(snapshot.timer)}`;
  }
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
