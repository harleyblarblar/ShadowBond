(() => {
  const config = window.SHADOWBOUND_GAME_CONFIG;
  const colors = config.arena.fighterColors;
  const heroStates = {
    idle: "idle",
    walking: "walk",
    jumping: "jump",
    crouching: "crouch",
    blocking: "block",
    hit: "hit",
    light: "light",
    heavy: "heavy",
    special: "special",
    victory: "victory",
    defeat: "defeat"
  };

  function heroState(fighter) {
    if (!fighter.alive) return "defeat";
    if (fighter.state === "attacking") {
      return ["light", "heavy", "special"].includes(fighter.attackType)
        ? fighter.attackType
        : "idle";
    }
    return heroStates[fighter.state] || "idle";
  }

  class ArenaRenderer {
    constructor(canvas, hudElement, phaseElement) {
      this.canvas = canvas;
      this.context = canvas.getContext("2d");
      this.hudElement = hudElement;
      this.phaseElement = phaseElement;
      this.players = new Map();
      this.snapshots = [];
      this.interpolationDelayMs = 100;
      this.hudCards = [];
      this.buildHud();
      this.render = this.render.bind(this);
      requestAnimationFrame(this.render);
    }

    buildHud() {
      this.hudElement.replaceChildren();
      for (let slot = 1; slot <= config.room.maxPlayers; slot += 1) {
        const card = document.createElement("article");
        card.className = "fighter-hud";
        card.style.setProperty("--fighter-color", colors[slot - 1]);
        const header = document.createElement("div");
        header.className = "fighter-hud-head";
        const name = document.createElement("strong");
        name.className = "fighter-hud-name";
        name.textContent = `P${slot} · Waiting`;
        const status = document.createElement("span");
        status.className = "fighter-hud-status";
        status.textContent = "OPEN";
        const health = document.createElement("div");
        health.className = "fighter-meter";
        const healthFill = document.createElement("span");
        health.append(healthFill);
        const meter = document.createElement("div");
        meter.className = "fighter-meter";
        const meterFill = document.createElement("span");
        meter.append(meterFill);
        header.append(name, status);
        card.append(header, health, meter);
        this.hudElement.append(card);
        this.hudCards.push({ name, status, healthFill, meterFill });
      }
    }

    setPlayers(players) {
      this.players = new Map(players.map((player) => [player.slot, player]));
      this.updateHud(this.snapshots.length ? this.snapshots[this.snapshots.length - 1].snapshot : null);
    }

    setSnapshot(snapshot) {
      const receivedAt = performance.now();
      this.snapshots.push({ receivedAt, snapshot });
      if (this.snapshots.length > 12) this.snapshots.shift();
      this.updateHud(snapshot);
      this.updatePhase(snapshot);
    }

    updatePhase(snapshot) {
      if (snapshot.paused) {
        this.phaseElement.textContent = "HOST DISCONNECTED · PAUSED";
      } else if (snapshot.phase === "countdown") {
        this.phaseElement.textContent = `FIGHT BEGINS IN ${Math.ceil(snapshot.timer)}`;
      } else if (snapshot.phase === "fighting") {
        const minutes = Math.floor(snapshot.timer / 60);
        const seconds = Math.floor(snapshot.timer % 60).toString().padStart(2, "0");
        this.phaseElement.textContent = `ROUND ${snapshot.round} · ${minutes}:${seconds}`;
      } else {
        this.phaseElement.textContent = snapshot.phase.toUpperCase();
      }
    }

    updateHud(snapshot) {
      if (!this.hudCards) return;
      for (let i = 0; i < this.hudCards.length; i += 1) {
        const card = this.hudCards[i];
        const player = this.players.get(i + 1);
        const fighter = snapshot?.fighters?.[i];
        card.name.textContent = `P${i + 1} · ${player ? player.name : "Waiting"}`;
        card.status.textContent = !player
          ? "OPEN"
          : !player.connected
            ? "DISCONNECTED"
            : fighter && !fighter.alive
              ? "KO"
              : "CONNECTED";
        const hp = fighter ? Math.max(0, Math.min(1, fighter.hp / config.game.maxHealth)) : 0;
        const meter = fighter ? Math.max(0, Math.min(1, fighter.meter / config.game.maxMeter)) : 0;
        card.healthFill.style.width = `${hp * 100}%`;
        card.meterFill.style.width = `${meter * 100}%`;
      }
    }

    interpolatedSnapshot(now) {
      if (this.snapshots.length < 2) {
        return this.snapshots.length ? this.snapshots[this.snapshots.length - 1].snapshot : null;
      }
      const target = now - this.interpolationDelayMs;
      let before = this.snapshots[0];
      let after = this.snapshots[this.snapshots.length - 1];
      for (let i = 1; i < this.snapshots.length; i += 1) {
        if (this.snapshots[i].receivedAt >= target) {
          before = this.snapshots[i - 1];
          after = this.snapshots[i];
          break;
        }
        before = this.snapshots[i];
      }
      const span = after.receivedAt - before.receivedAt;
      const amount = span > 0 ? Math.max(0, Math.min(1, (target - before.receivedAt) / span)) : 1;
      const fighters = before.snapshot.fighters.map((fighter, index) => {
        const next = after.snapshot.fighters[index];
        if (!fighter || !next) return next || fighter;
        return {
          ...next,
          x: fighter.x + (next.x - fighter.x) * amount,
          y: fighter.y + (next.y - fighter.y) * amount
        };
      });
      return { ...after.snapshot, fighters };
    }

    drawBackground(context) {
      const { width, height, groundY } = config.arena;
      context.fillStyle = "#0b101a";
      context.fillRect(0, 0, width, height);
      context.fillStyle = "#111827";
      context.fillRect(0, groundY, width, height - groundY);

      context.strokeStyle = "rgba(130, 143, 180, 0.08)";
      context.lineWidth = 1;
      const gridStep = 100;
      for (let x = gridStep; x < width; x += gridStep) {
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x, groundY);
        context.stroke();
      }
      for (let y = gridStep; y < groundY; y += gridStep) {
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(width, y);
        context.stroke();
      }

      context.fillStyle = "#252c3b";
      for (const platform of config.arena.platforms) {
        context.fillRect(platform.x, platform.y, platform.width, platform.height);
        context.fillStyle = "#8b79ff";
        context.fillRect(platform.x, platform.y, platform.width, 4);
        context.fillStyle = "#252c3b";
      }
      context.fillStyle = "#8b79ff";
      context.fillRect(0, groundY, width, 5);
      context.fillStyle = "#333a4d";
      context.fillRect(0, 0, 6, height);
      context.fillRect(width - 6, 0, 6, height);
    }

    drawFighter(context, fighter, now) {
      if (!fighter) return;
      Heroes.draw(context, fighter.heroId, {
        x: fighter.x,
        y: fighter.y,
        facing: fighter.facing,
        state: heroState(fighter),
        t: now / 1000,
        p: Number.isFinite(fighter.attackProgress)
          ? Math.max(0, Math.min(1, fighter.attackProgress))
          : 0,
        ring: colors[fighter.slot - 1]
      });
    }

    render(now) {
      const snapshot = this.interpolatedSnapshot(now);
      const context = this.context;
      context.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.drawBackground(context);
      if (snapshot) {
        for (const fighter of snapshot.fighters) this.drawFighter(context, fighter, now);
        this.updatePhase(snapshot);
      }
      requestAnimationFrame(this.render);
    }
  }

  const hud = document.querySelector("#arenaHud");
  const arena = new ArenaRenderer(
    document.querySelector("#arenaCanvas"),
    hud,
    document.querySelector("#phaseLabel")
  );
  window.shadowBoundArena = arena;
})();
