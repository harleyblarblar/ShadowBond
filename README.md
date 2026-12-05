# ShadowBound

Real-time four-player browser fighting game. The desktop hosts a room and four smartphones act as controllers.

## Run locally

Requirements: Node.js 18 or newer.

```powershell
npm install
npm start
```

Open `http://localhost:3000` on the desktop. Create a room, then open the displayed QR code URL on each controller.

## Test

```powershell
npm test
```

The multiplayer bot test starts a temporary server and uses independent Socket.IO clients to verify four player slots, a rejected fifth player, reconnection, and input validation.
