const path = require("path");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const QRCode = require("qrcode");
const config = require("../shared/config");
const { HERO_IDS, HERO_INFO } = require("../shared/constants");
const Maps = require("../shared/maps");
const RoomManager = require("./rooms");
const GameManager = require("./gameManager");
const setupSocket = require("./socket");

function createServer() {
  const app = express();
  const server = http.createServer(app);
  const allowedOrigins = config.server.allowedOrigins.length
    ? config.server.allowedOrigins
    : true;
  const io = new Server(server, {
    maxHttpBufferSize: config.networking.maxHttpBufferSize,
    cors: {
      origin: allowedOrigins,
      methods: ["GET", "POST"]
    }
  });
  const roomManager = new RoomManager();
  const gameManager = new GameManager(io, roomManager);
  setupSocket(io, roomManager, gameManager);
  server.on("close", () => gameManager.dispose());

  app.disable("x-powered-by");
  app.use(express.json({ limit: "1kb" }));
  app.use(express.static(path.join(__dirname, "..", "public")));

  app.get("/shared/maps.js", (req, res) => {
    res.type("application/javascript");
    res.sendFile(path.join(__dirname, "..", "shared", "maps.js"));
  });

  app.get("/js/controller-config.js", (req, res) => {
    res.type("application/javascript");
    res.send(`window.SHADOWBOUND_CONFIG=${JSON.stringify({
      controller: config.controller,
      heartbeatTimeoutMs: config.networking.heartbeatTimeoutMs,
      heroIds: HERO_IDS,
      heroInfo: HERO_INFO,
      fighterColors: config.arena.fighterColors,
      lobby: config.lobby,
      game: {
        maxHealth: config.game.maxHealth,
        maxMeter: config.game.maxMeter
      }
    })};`);
  });

  app.get("/js/game-config.js", (req, res) => {
    res.type("application/javascript");
    res.send(`window.SHADOWBOUND_GAME_CONFIG=${JSON.stringify({
      arena: config.arena,
      game: config.game,
      room: {
        maxPlayers: config.room.maxPlayers,
        codeLength: config.room.codeLength,
        codeAlphabet: config.room.codeAlphabet
      },
      lobby: config.lobby,
      presentation: config.presentation,
      heroInfo: HERO_INFO,
      mapIds: Maps.ids
    })};`);
  });

  app.get("/controller", (req, res) => {
    res.sendFile(path.join(__dirname, "..", "public", "controller.html"));
  });

  app.get("/room/:code/qr.png", async (req, res, next) => {
    try {
      const code = roomManager.normalizeCode(req.params.code);
      const room = roomManager.getRoom(code);
      if (!room) {
        res.status(404).send("Room not found");
        return;
      }
      const protocol = req.get("x-forwarded-proto") || req.protocol;
      const host = req.get("x-forwarded-host") || req.get("host");
      const baseUrl = config.server.publicBaseUrl || `${protocol}://${host}`;
      const controllerUrl = `${baseUrl.replace(/\/$/, "")}/controller?room=${encodeURIComponent(code)}`;
      res.type("png");
      res.send(await QRCode.toBuffer(controllerUrl, {
        width: 320,
        margin: 2,
        errorCorrectionLevel: "M"
      }));
    } catch (error) {
      next(error);
    }
  });

  app.use((error, req, res, next) => {
    console.error(error);
    res.status(500).json({ error: "INTERNAL_ERROR" });
  });

  return { app, server, io, roomManager, gameManager };
}

function startServer(port = config.server.port) {
  const { server } = createServer();
  server.listen(port, () => {
    console.log(`ShadowBound listening on port ${server.address().port}`);
  });
  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = { createServer, startServer };
