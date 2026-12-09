(() => {
  const config = window.SHADOWBOUND_GAME_CONFIG;
  const Maps = window.Maps;
  const colors = config.arena.fighterColors;
  const heroStates = {
    idle: "idle",
    walk: "walk",
    jump: "jump",
    crouch: "crouch",
    block: "block",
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
    if (heroStates[fighter.state]) return heroStates[fighter.state];
    if (!fighter.alive) return "defeat";
    if (fighter.state === "attacking" && ["light", "heavy", "special"].includes(fighter.attackType)) {
      return fighter.attackType;
    }
    return "idle";
  }

  class LobbyRosterRenderer {
    constructor(canvas, slotsElement) {
      this.canvas = canvas;
      this.context = canvas.getContext("2d");
      this.slotsElement = slotsElement;
      this.players = new Map();
      this.readyUntil = new Map();
      this.emotes = new Map();
      this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      this.cards = [];
      this.buildSlots();
      this.render = this.render.bind(this);
      requestAnimationFrame(this.render);
    }

    buildSlots() {
      this.slotsElement.replaceChildren();
      for (let slot = 1; slot <= config.room.maxPlayers; slot += 1) {
        const card = document.createElement("article");
        card.className = "lobby-hero-slot";
        card.style.setProperty("--fighter-color", colors[slot - 1]);
        const canvas = document.createElement("canvas");
        canvas.width = 220;
        canvas.height = 250;
        canvas.setAttribute("aria-hidden", "true");
        const name = document.createElement("strong");
        name.className = "lobby-hero-slot-name";
        const badge = document.createElement("span");
        badge.className = "lobby-ready-badge";
        card.append(canvas, name, badge);
        this.slotsElement.append(card);
        this.cards.push({ slot, card, context: canvas.getContext("2d"), name, badge });
      }
    }

    setPlayers(players) {
      const previous = this.players;
      this.players = new Map(players.map((player) => [player.slot, player]));
      const now = performance.now();
      for (const player of players) {
        const oldPlayer = previous.get(player.slot);
        if (player.ready && oldPlayer && !oldPlayer.ready) {
          this.readyUntil.set(player.slot, now + config.lobby.readyVictoryDurationMs);
        }
      }

      for (const item of this.cards) {
        const player = this.players.get(item.slot);
        item.name.textContent = `P${item.slot} · ${player ? player.name : "Waiting"}`;
        item.badge.textContent = !player
          ? "OPEN"
          : !player.connected
            ? "OFFLINE"
            : player.ready
              ? "READY"
              : "WAITING";
        item.badge.classList.toggle("is-ready", Boolean(player && player.ready));
        item.card.classList.toggle("is-empty", !player);
      }
    }

    playEmote(slot, emote) {
      if (!["victory", "light", "heavy", "special"].includes(emote)) return;
      this.emotes.set(slot, {
        state: emote,
        until: performance.now() + config.lobby.emoteDurationMs
      });
    }

    drawParticles(now) {
      if (this.reducedMotion.matches || document.hidden) return;
      const context = this.context;
      const width = this.canvas.width;
      const height = this.canvas.height;
      const count = config.lobby.backgroundParticleCount;
      for (let index = 0; index < count; index += 1) {
        const travel = (now * (0.008 + (index % 4) * 0.002) + index * 137) % (width + 40);
        const x = travel - 20;
        const y = (index * 67 + Math.sin(now / 1700 + index) * 12) % height;
        context.globalAlpha = 0.18 + (index % 3) * 0.04;
        context.fillStyle = index % 3 === 0 ? "#ff9a3c" : "#b9aaff";
        context.beginPath();
        context.arc(x, y, 1 + index % 2, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
    }

    render(now) {
      if (!document.hidden) {
        this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.drawParticles(now);
        for (const item of this.cards) {
          const player = this.players.get(item.slot);
          const emote = this.emotes.get(item.slot);
          const readyUntil = this.readyUntil.get(item.slot) || 0;
          let state = "idle";
          let p = 0;
          if (emote && now < emote.until) {
            state = emote.state;
            p = 1 - (emote.until - now) / config.lobby.emoteDurationMs;
          } else if (readyUntil > now) {
            state = "victory";
            p = 1 - (readyUntil - now) / config.lobby.readyVictoryDurationMs;
          } else {
            this.emotes.delete(item.slot);
          }

          const context = item.context;
          context.clearRect(0, 0, 220, 250);
          context.save();
          context.globalAlpha = player && !player.connected ? 0.45 : player ? 1 : 0.3;
          const heroId = player?.heroId || Object.keys(config.heroInfo || {})[item.slot - 1] || "warden";
          Heroes.draw(context, heroId, {
            x: 110,
            y: 242,
            facing: item.slot <= 2 ? 1 : -1,
            state,
            t: this.reducedMotion.matches ? 0 : now / 1000,
            p: this.reducedMotion.matches ? 0 : Math.max(0, Math.min(1, p)),
            ring: colors[item.slot - 1]
          });
          context.restore();
        }
      }
      requestAnimationFrame(this.render);
    }
  }

  class ArenaRenderer {
    constructor(canvas, hudElement, phaseElement) {
      this.canvas = canvas;
      this.context = canvas.getContext("2d");
      this.hudElement = hudElement;
      this.phaseElement = phaseElement;
      this.players = new Map();
      this.snapshotBuffer = new window.ShadowBoundSnapshotBuffer.SnapshotBuffer({
        maxSamples: config.presentation.snapshotBufferSize,
        maxExtrapolationMs: config.presentation.snapshotMaxExtrapolationMs
      });
      this.latestSnapshot = null;
      this.heroAnimations = Array.from({ length: config.room.maxPlayers }, () => ({}));
      this.mapId = null;
      this.setMapId("citadel");
      this.hudCards = [];
      this.presentationSettings = { ...config.presentation.defaults };
      this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      this.effects = [];
      this.shakeUntil = 0;
      this.shakeAmplitude = 0;
      this.buildHud();
      this.render = this.render.bind(this);
      requestAnimationFrame(this.render);
    }

    setMapId(mapId) {
      let selectedMapId = mapId;
      if (selectedMapId !== "random" && !Maps.isValid(selectedMapId)) {
        console.error(`Ignoring unsupported arena map "${String(selectedMapId)}"`);
        selectedMapId = "citadel";
      }
      if (selectedMapId === this.mapId) return;
      const map = Maps.get(selectedMapId === "random" ? "citadel" : selectedMapId);
      this.mapId = selectedMapId;
      this.arenaBackground = {
        w: config.arena.width,
        h: config.arena.height,
        groundY: map.groundY,
        platforms: map.platforms.map((platform) => ({
          x: platform.x,
          y: platform.y,
          w: platform.width
        })),
        theme: map.theme
      };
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
        const vitals = document.createElement("div");
        vitals.className = "fighter-vitals";
        const health = document.createElement("section");
        health.className = "fighter-vital fighter-vital-health";
        const healthHeading = document.createElement("div");
        healthHeading.className = "fighter-vital-heading";
        const healthLabel = document.createElement("span");
        healthLabel.className = "fighter-vital-label";
        healthLabel.textContent = "HP";
        const healthValue = document.createElement("strong");
        healthValue.className = "fighter-vital-value";
        healthValue.textContent = String(config.game.maxHealth);
        healthHeading.append(healthLabel, healthValue);
        const healthTrack = document.createElement("div");
        healthTrack.className = "fighter-health-track";
        healthTrack.setAttribute("role", "progressbar");
        healthTrack.setAttribute("aria-label", "Health");
        healthTrack.setAttribute("aria-valuemin", "0");
        healthTrack.setAttribute("aria-valuemax", String(config.game.maxHealth));
        const healthFill = document.createElement("span");
        healthFill.className = "fighter-health-fill";
        const healthGhost = document.createElement("span");
        healthGhost.className = "fighter-health-ghost";
        healthTrack.append(healthGhost, healthFill);
        health.append(healthHeading, healthTrack);

        const special = document.createElement("section");
        special.className = "fighter-vital fighter-vital-special";
        const specialHeading = document.createElement("div");
        specialHeading.className = "fighter-vital-heading";
        const specialIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        specialIcon.classList.add("fighter-lightning-icon");
        specialIcon.setAttribute("viewBox", "0 0 24 24");
        specialIcon.setAttribute("aria-hidden", "true");
        const specialPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
        specialPath.setAttribute("d", "M13.5 1.8 5 13h5.7l-.5 9.2L19 10.8h-5.8l.3-9z");
        specialIcon.append(specialPath);
        const specialLabel = document.createElement("span");
        specialLabel.className = "fighter-vital-label fighter-special-label";
        specialLabel.textContent = "SPECIAL";
        const specialValue = document.createElement("strong");
        specialValue.className = "fighter-vital-value";
        specialValue.textContent = "0%";
        specialHeading.append(specialIcon, specialLabel, specialValue);
        const specialTrack = document.createElement("div");
        specialTrack.className = "fighter-special-track";
        specialTrack.setAttribute("role", "progressbar");
        specialTrack.setAttribute("aria-label", "Special charge");
        specialTrack.setAttribute("aria-valuemin", "0");
        specialTrack.setAttribute("aria-valuemax", String(config.game.maxMeter));
        const specialFills = [];
        for (let segment = 0; segment < 10; segment += 1) {
          const cell = document.createElement("span");
          cell.className = "fighter-special-segment";
          const fill = document.createElement("span");
          cell.append(fill);
          specialTrack.append(cell);
          specialFills.push(fill);
        }
        special.append(specialHeading, specialTrack);
        const score = document.createElement("small");
        score.className = "fighter-hud-score";
        score.textContent = "ROUNDS 0";
        header.append(name, status);
        vitals.append(health, special);
        card.append(header, vitals, score);
        this.hudElement.append(card);
        this.hudCards.push({
          card,
          name,
          status,
          healthTrack,
          healthValue,
          healthFill,
          healthGhost,
          previousHealthPercent: null,
          specialLabel,
          specialValue,
          specialTrack,
          specialFills,
          score
        });
      }
    }

    setPlayers(players) {
      this.players = new Map(players.map((player) => [player.slot, player]));
      this.updateHud(this.latestSnapshot);
    }

    setSnapshot(snapshot) {
      if (snapshot.mapId) this.setMapId(snapshot.mapId);
      const receivedAt = performance.now();
      const reset = this.snapshotBuffer.push(snapshot, receivedAt);
      if (reset) {
        for (const anim of this.heroAnimations) {
          for (const key of Object.keys(anim)) delete anim[key];
        }
      }
      this.latestSnapshot = snapshot;
      this.updateHud(snapshot);
      this.updatePhase(snapshot);
    }

    setPresentationSettings(settings) {
      this.presentationSettings = {
        screenShake: settings.screenShake,
        hitboxDebug: settings.hitboxDebug,
        pingDisplay: settings.pingDisplay,
        soundVolume: settings.soundVolume
      };
      if (!this.presentationSettings.screenShake) this.shakeUntil = 0;
    }

    playMatchEvent(event) {
      if (!event || typeof event.type !== "string") return;
      const now = performance.now();
      if (["hit", "block", "ko"].includes(event.type)
        && Number.isFinite(event.x) && Number.isFinite(event.y)) {
        this.effects.push({
          type: event.type,
          x: event.x,
          y: event.y,
          damage: Number.isFinite(event.damage) ? event.damage : 0,
          color: colors[(event.targetSlot || 1) - 1] || "#f4f4fa",
          startedAt: now
        });
        if (this.effects.length > 32) this.effects.shift();
      }

      const shakeKey = event.type === "hit" ? event.attackType : event.type;
      const amplitude = config.presentation.screenShakeAmplitude[shakeKey] || 0;
      if (this.presentationSettings.screenShake && !this.reducedMotion.matches && amplitude > 0) {
        this.shakeAmplitude = amplitude;
        this.shakeUntil = now + config.presentation.screenShakeDurationMs;
      }
    }

    updatePhase(snapshot) {
      if (snapshot.paused) {
        this.phaseElement.textContent = "HOST DISCONNECTED · PAUSED";
      } else if (snapshot.phase === "countdown") {
        this.phaseElement.textContent = `FIGHT BEGINS IN ${Math.ceil(snapshot.timer)}`;
      } else if (snapshot.phase === "roundEnd" && snapshot.roundResult) {
        const winner = this.players.get(snapshot.roundResult.winnerSlot);
        this.phaseElement.textContent = snapshot.roundResult.draw
          ? `ROUND ${snapshot.round} · DRAW`
          : `ROUND ${snapshot.round} · ${winner?.name || `P${snapshot.roundResult.winnerSlot}`} WINS`;
      } else if (snapshot.suddenDeath) {
        this.phaseElement.textContent = "SUDDEN DEATH";
      } else if (snapshot.phase === "matchEnd") {
        const winner = this.players.get(snapshot.winnerSlot);
        this.phaseElement.textContent = snapshot.draw
          ? "MATCH DRAW"
          : `${winner?.name || `P${snapshot.winnerSlot}`} WINS`;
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
        const health = fighter && Number.isFinite(fighter.hp)
          ? Math.max(0, Math.min(config.game.maxHealth, fighter.hp))
          : 0;
        const hp = health / config.game.maxHealth;
        const meter = fighter && Number.isFinite(fighter.meter)
          ? Math.max(0, Math.min(config.game.maxMeter, fighter.meter))
          : 0;
        const meterRatio = meter / config.game.maxMeter;
        const meterPercent = Math.round(meterRatio * 100);
        const previousHp = card.previousHealthPercent;
        if (previousHp !== null && hp < previousHp) {
          card.healthGhost.style.transition = "none";
          card.healthGhost.style.width = `${previousHp * 100}%`;
          void card.healthGhost.offsetWidth;
          card.healthGhost.style.transition = "";
        } else {
          card.healthGhost.style.width = `${hp * 100}%`;
        }
        card.healthGhost.style.width = `${hp * 100}%`;
        card.healthFill.style.width = `${hp * 100}%`;
        card.healthValue.textContent = String(Math.round(health));
        card.healthTrack.setAttribute("aria-valuenow", String(Math.round(health)));
        card.previousHealthPercent = hp;
        card.specialLabel.textContent = meterRatio >= 1 ? "READY" : "SPECIAL";
        card.specialValue.textContent = `${meterPercent}%`;
        card.specialTrack.setAttribute("aria-valuenow", String(meter));
        card.specialFills.forEach((fill, index) => {
          const segmentProgress = Math.max(0, Math.min(1, meterRatio * 10 - index));
          fill.style.width = `${segmentProgress * 100}%`;
        });
        card.card.classList.toggle("is-special-ready", meterRatio >= 1);
        card.specialTrack.classList.toggle("is-ready", meterRatio >= 1);
        card.score.textContent = `ROUNDS ${snapshot?.score?.[i] || 0}`;
      }
    }

    interpolatedSnapshot(now) {
      return this.snapshotBuffer.interpolate(
        now - config.presentation.snapshotInterpolationDelayMs
      );
    }

    drawFighter(context, fighter, now) {
      if (!fighter) return;
      const latestFighter = this.latestSnapshot?.fighters?.[fighter.slot - 1];
      const currentFighter = latestFighter?.slot === fighter.slot ? latestFighter : fighter;
      const anim = this.heroAnimations[fighter.slot - 1];
      const elapsedMs = now - anim.motionAt;
      const speed = Number.isFinite(anim.motionX)
        && Number.isFinite(anim.motionAt)
        && elapsedMs > 0
        && elapsedMs <= 100
        ? ((fighter.x - anim.motionX) * 1000 / elapsedMs)
          * (currentFighter.facing < 0 ? -1 : 1)
        : 0;
      anim.motionX = fighter.x;
      anim.motionAt = now;

      if (fighter.alive && fighter.meter >= config.game.maxMeter) {
        const alpha = this.reducedMotion.matches ? 0.12 : 0.105 + Math.sin(now / 310) * 0.025;
        const centerY = fighter.y - 128;
        const aura = context.createRadialGradient(
          fighter.x,
          centerY,
          12,
          fighter.x,
          centerY,
          190
        );
        aura.addColorStop(0, `rgba(245, 179, 53, ${alpha})`);
        aura.addColorStop(1, "rgba(245, 179, 53, 0)");
        context.save();
        context.fillStyle = aura;
        context.beginPath();
        context.arc(fighter.x, centerY, 190, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
      Heroes.draw(context, currentFighter.heroId || fighter.heroId, {
        x: fighter.x,
        y: fighter.y,
        facing: currentFighter.facing,
        state: heroState(currentFighter),
        t: now / 1000,
        p: Number.isFinite(currentFighter.p)
          ? Math.max(0, Math.min(1, currentFighter.p))
          : Number.isFinite(currentFighter.attackProgress)
            ? Math.max(0, Math.min(1, currentFighter.attackProgress))
          : 0,
        ring: colors[fighter.slot - 1],
        anim,
        speed
      });
    }

    drawDebugHitboxes(context, snapshot) {
      if (!this.presentationSettings.hitboxDebug) return;
      for (const fighter of snapshot.fighters) {
        if (!fighter) continue;
        if (fighter.hurtbox) {
          context.fillStyle = "rgba(255, 107, 120, 0.12)";
          context.strokeStyle = "rgba(255, 107, 120, 0.8)";
          context.fillRect(
            fighter.hurtbox.x,
            fighter.hurtbox.y,
            fighter.hurtbox.width,
            fighter.hurtbox.height
          );
          context.strokeRect(
            fighter.hurtbox.x,
            fighter.hurtbox.y,
            fighter.hurtbox.width,
            fighter.hurtbox.height
          );
        }
        if (fighter.hitbox) {
          context.fillStyle = "rgba(255, 220, 100, 0.2)";
          context.strokeStyle = "#ffdc64";
          context.fillRect(
            fighter.hitbox.x,
            fighter.hitbox.y,
            fighter.hitbox.width,
            fighter.hitbox.height
          );
          context.strokeRect(
            fighter.hitbox.x,
            fighter.hitbox.y,
            fighter.hitbox.width,
            fighter.hitbox.height
          );
        }
      }
    }

    drawMatchEffects(context, now) {
      const fullDuration = Math.max(
        config.presentation.hitEffectDurationMs,
        config.presentation.damageNumberDurationMs
      );
      this.effects = this.effects.filter((effect) => now - effect.startedAt < fullDuration);
      for (const effect of this.effects) {
        const age = now - effect.startedAt;
        const ringProgress = Math.min(1, age / config.presentation.hitEffectDurationMs);
        const numberProgress = Math.min(1, age / config.presentation.damageNumberDurationMs);
        context.save();
        context.globalAlpha = Math.max(0, 1 - ringProgress);
        context.strokeStyle = effect.type === "block" ? "#b9dfff" : effect.color;
        context.lineWidth = 5 * (1 - ringProgress) + 1;
        context.beginPath();
        context.arc(effect.x, effect.y, 14 + ringProgress * 38, 0, Math.PI * 2);
        context.stroke();
        const particleCount = config.presentation.hitEffectParticleCount;
        for (let index = 0; index < particleCount; index += 1) {
          const angle = index * Math.PI * 2 / particleCount;
          const distance = 12 + ringProgress * 42;
          context.fillStyle = index % 2 ? "#f5e9bb" : effect.color;
          context.beginPath();
          context.arc(
            effect.x + Math.cos(angle) * distance,
            effect.y + Math.sin(angle) * distance,
            Math.max(1, 4 * (1 - ringProgress)),
            0,
            Math.PI * 2
          );
          context.fill();
        }
        context.restore();

        if (effect.damage > 0 && age < config.presentation.damageNumberDurationMs) {
          context.save();
          context.globalAlpha = 1 - numberProgress;
          context.textAlign = "center";
          context.font = "800 26px Inter, system-ui, sans-serif";
          context.fillStyle = effect.type === "block" ? "#c8e7ff" : "#fff3d4";
          context.shadowColor = "#080a10";
          context.shadowBlur = 8;
          context.fillText(
            `-${effect.damage}`,
            effect.x,
            effect.y - 22 - numberProgress * 42
          );
          context.restore();
        }
      }
    }

    render() {
      if (this.canvas.closest("[hidden]")) {
        requestAnimationFrame(this.render);
        return;
      }

      const now = performance.now();
      const snapshot = this.interpolatedSnapshot(now);
      const context = this.context;
      context.clearRect(0, 0, this.canvas.width, this.canvas.height);
      context.save();
      if (!this.reducedMotion.matches
        && this.presentationSettings.screenShake
        && now < this.shakeUntil) {
        const progress = (this.shakeUntil - now) / config.presentation.screenShakeDurationMs;
        context.translate(
          Math.sin(now * 0.05) * this.shakeAmplitude * progress,
          Math.cos(now * 0.07) * this.shakeAmplitude * progress * 0.6
        );
      }
      Arena.draw(context, {
        ...this.arenaBackground,
        t: now / 1000
      });
      if (snapshot) {
        for (const fighter of snapshot.fighters) this.drawFighter(context, fighter, now);
        this.drawDebugHitboxes(context, snapshot);
      }
      this.drawMatchEffects(context, now);
      Arena.vignette(context, this.arenaBackground);
      context.restore();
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
  window.shadowBoundLobby = new LobbyRosterRenderer(
    document.querySelector("#lobbyParticles"),
    document.querySelector("#lobbyHeroSlots")
  );
})();
