const socket = io();
const joinPanel = document.querySelector("#joinPanel");
const controlPanel = document.querySelector("#controlPanel");
const roomCodeInput = document.querySelector("#roomCodeInput");
const nameInput = document.querySelector("#nameInput");
const joinButton = document.querySelector("#joinButton");
const joinError = document.querySelector("#joinError");
const identity = document.querySelector("#identity");
const playerName = document.querySelector("#playerName");
const connectionStatus = document.querySelector("#connectionStatus");
const readyButton = document.querySelector("#readyButton");

const params = new URLSearchParams(window.location.search);
const queryRoom = (params.get("room") || "").toUpperCase();
roomCodeInput.value = queryRoom;

const savedName = localStorage.getItem("shadowbound-player-name");
if (savedName) nameInput.value = savedName;

let joinedSlot = null;
let ready = false;
let reconnecting = false;

function currentSessionKey(roomCode) {
  return `shadowbound-session-${roomCode}`;
}

function joinRoom() {
  const roomCode = roomCodeInput.value.trim().toUpperCase();
  const name = nameInput.value.trim();
  joinError.textContent = "";
  joinButton.disabled = true;

  let sessionToken;
  try {
    sessionToken = localStorage.getItem(currentSessionKey(roomCode)) || undefined;
  } catch {
    sessionToken = undefined;
  }

  socket.emit("player:join", { roomCode, name, sessionToken }, (response) => {
    joinButton.disabled = false;
    if (!response || response.error) {
      joinError.textContent = response?.error?.message || "Could not join room";
      return;
    }

    joinedSlot = response.slot;
    reconnecting = false;
    localStorage.setItem(currentSessionKey(roomCode), response.sessionToken);
    localStorage.setItem("shadowbound-player-name", name);
    joinPanel.hidden = true;
    controlPanel.hidden = false;
    identity.textContent = `P${joinedSlot} CONTROLLER`;
    identity.style.color = joinedSlot === 1 ? "#57a7ff" : "#ff6b78";
    playerName.textContent = name || `Player ${joinedSlot}`;
  });
}

joinButton.addEventListener("click", joinRoom);
roomCodeInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") joinRoom();
});

readyButton.addEventListener("click", () => {
  ready = !ready;
  readyButton.classList.toggle("ready", ready);
  readyButton.textContent = ready ? "READY" : "READY";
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
});

socket.on("room:status", (status) => {
  const player = status.players.find((item) => item.slot === joinedSlot);
  if (player) {
    ready = player.ready;
    readyButton.classList.toggle("ready", ready);
  }
});

socket.on("error:notice", (notice) => {
  if (!joinPanel.hidden) joinError.textContent = `${notice.code}: ${notice.message}`;
});

for (const button of document.querySelectorAll(".touch-button")) {
  const clear = (event) => {
    button.classList.remove("pressed");
    if (event && button.hasPointerCapture?.(event.pointerId)) button.releasePointerCapture(event.pointerId);
  };
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture?.(event.pointerId);
    button.classList.add("pressed");
  });
  button.addEventListener("pointerup", clear);
  button.addEventListener("pointercancel", clear);
  button.addEventListener("pointerleave", clear);
}
