# SHADOWBOUND: Specification (v2.1)

Save this file as `docs/SPEC.md`. Rules, security, and workflow are in `.github/copilot-instructions.md`.
All numeric values below are starting values. They must live in `shared/config.js` and be easy to rebalance.

---

## 1. Concept and flow

Real-time 4-player fighting game. The fight is shown on a laptop. Each player uses their own smartphone as a controller. Players can be on different networks (mobile data or Wi-Fi) over the public internet.

Expected flow:

1. Open https://shadowbound.web.id on the laptop and press CREATE ROOM.
2. The desktop shows a room code and a QR code.
3. Each player scans the QR code and enters a name.
4. All joined phones show their player identity. At least two players must join, and every joined, connected player must press READY.
5. The host presses START MATCH. The server starts the countdown only if every joined, connected player is READY.
6. Countdown, then a free-for-all match.
7. The server decides the winner. Players press READY again (or the host presses REMATCH) to rematch.

The QR code points to `${PUBLIC_BASE_URL}/controller?room=CODE`. Generate it server-side with the `qrcode` npm package so no CDN is needed. Manual room-code entry must also work.

---

## 2. Rooms and players

- Room code: 5 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (no look-alike characters). Codes must be unique among active rooms.
- Maximum four players per room. The first four valid controllers fill slots P1-P4; a fifth receives `ROOM_FULL`.
- Each player gets a unique session token. In the lobby, a disconnected slot remains reclaimable for 10 seconds, then becomes empty. During a match, a disconnected fighter stands still with inputs cleared; after 30 seconds it is KO'd and remains in the match roster. Both grace periods are configurable. Reconnecting with a valid token reclaims the original slot.
- A second connection using the same token replaces the first (duplicate protection). One phone must never control both fighters.
- Player name: entered on the controller (max 12 characters, default "Player N" for the assigned slot), remembered in localStorage.
- Hero: choose one of `HERO_IDS` on the controller before joining. `HERO_INFO` in `shared/constants.js` is the canonical name/tagline map. Choices are cosmetic only, may be duplicated, and never change stats or hitboxes. The selection is remembered with the controller session.
- Hero taglines: Warden — "Sworn guardian of a fallen citadel."; Veil — "Gone before the blade is seen."; Ember — "Burns bright. Burns everything."; Thorn — "Hunts what the forest forgot."; Grim — "Collects what the others leave behind."
- Spawn positions are assigned by slot from the selected map: P1 left ground, P2 upper-left platform, P3 right ground, P4 upper-right platform. Map geometry and spawns are defined in `shared/maps.js`.
- Players may join only in the lobby. Once countdown begins, no new players may join; returning players may reclaim their existing slots.
- Abandoned rooms are cleaned up after a configurable idle timeout.

---

## 3. Socket.IO protocol

Client to server:

| Event | Payload | Notes |
|---|---|---|
| `host:create` | `{ mapId? }` | Optional valid map ID or `random`; defaults to `citadel`. Ack: `{ roomCode, hostToken }` |
| `host:resume` | `{ roomCode, hostToken, mapId? }` | Desktop reconnect; restores the remembered map choice while in the lobby |
| `host:setMap` | `{ mapId }` | Host-only, lobby-only, rate-limited; accepts a map ID or `random` |
| `host:start` | none | Host-only; ack succeeds only with at least two joined, connected, READY players |
| `player:join` | `{ roomCode, name, heroId, sessionToken? }` | `heroId` must be in shared `HERO_IDS`; ack: `{ slot, sessionToken }` or `{ error }` |
| `player:ready` | `{ ready }` | Used for start and rematch |
| `lobby:emote` | `{ emote }` | Lobby-only cosmetic emote (`victory`, `light`, `heavy`, or `special`); at most one per second per player |
| `input:state` | `{ seq, left, right, crouch, block }` | Held inputs. Sent on change. |
| `input:action` | `{ seq, action }` | `action` is `jump`, `light`, `heavy`, or `special` |
| `input:heartbeat` | none | Every 250 ms |
| `net:ping` | none | Acknowledged, rate-limited round-trip measurement for the desktop ping setting |
| `host:rematch` | none | Host-only rematch after match end; ack `{ ok }` or `{ error }` |

Server to clients:

| Event | Payload |
|---|---|
| `room:status` | `{ hostConnected, maxPlayers, phase, mapId, groundY, platforms, players: [{slot, name, heroId, connected, ready, spawn}], paused }` |
| `state:snapshot` | `{ tick, phase, timer, round, score, paused, mapId, roundResult, suddenDeath, suddenDeathSlots, winnerSlot, draw, fighters: [{slot, heroId, x, y, facing, state, p, attackType, attackProgress, hitbox, hurtbox, hp, meter, alive, grounded, platformId}] }` |
| `lobby:emote` | `{ slot, emote }` | Server rebroadcast after validation so the desktop can animate that player's lobby slot |
| `match:event` | `{ type, ... }` where type is `hit`, `block`, `ko`, `roundEnd`, `matchEnd`, or `suddenDeath` |
| `error:notice` | `{ code, message }` |

Error codes: `ROOM_NOT_FOUND`, `ROOM_FULL`, `INVALID_SESSION`, `INVALID_PAYLOAD`, `RATE_LIMITED`, `MATCH_IN_PROGRESS`, `NOT_READY`.
Clients may include a sequence number for ordering and debugging. The server ignores stale sequence numbers.
`shared/constants.js` is the canonical source for the cosmetic hero ID allowlist. A join with any other ID is rejected as `INVALID_PAYLOAD`.
The server rejects unsupported emote values with `INVALID_PAYLOAD`, ignores valid emotes outside the lobby phase, and returns `RATE_LIMITED` when a player exceeds the lobby emote limit. Lobby emotes never affect gameplay.
Snapshots provide the cosmetic hero state and normalized `p` (0..1) for every occupied fighter. Attack `p` spans startup, active, and recovery; hit `p` tracks hitstun; defeat `p` advances for the configured 1.5-second death animation and holds at 1 until the round resets. Attack hitboxes and timing remain server-configured and independent of effects. Internal movement states map to the hero renderer's `idle`, `walk`, `jump`, `crouch`, `block`, `hit`, `light`, `heavy`, `special`, `victory`, and `defeat` states. `attackProgress` remains available for compatibility.
Round-end snapshots include the round result and updated score. Match-end snapshots include the winner slot or draw flag and final score. Players may READY on their controllers or the authenticated host may request a rematch; either path resets the score and starts a fresh countdown.
The host may select a map only in the lobby. Valid map IDs and geometry are defined in `shared/maps.js`; the client carousel may also choose `random`, which the server resolves to a concrete map at match start and broadcasts before the countdown.
Map changes are limited by `networking.mapChangeLimitPerSecond` in `shared/config.js`.

### Desktop menu and presentation

- The desktop menu provides Play, How to Play, and Settings views. Room-code entry validates the configured length and alphabet before opening the same-origin controller route.
- Four device-local presentation settings are persisted using the key in `shared/config.js`: screen shake, server hitbox/hurtbox debug display, ping display, and synthesized sound-effects volume.
- Presentation effects use server match events and snapshots; they do not change gameplay, hitboxes, or server authority. Screen shake and decorative motion respect reduced-motion preferences.
- When enabled, the desktop ping display sends `net:ping` with no payload and shows the acknowledged round-trip time. Its rate limit is configured in `shared/config.js`.

---

## 4. Gameplay

### Arena and movement

- 2D side view. Logical size 1600 x 900. `shared/maps.js` defines each map's ground level, one-way platforms, four slot spawns, name, tag, and visual theme. The renderer scales to any desktop resolution.
- The desktop lobby has a map carousel with a thumbnail, map name/tag, previous/next controls, and a RANDOM choice. The last choice is remembered in localStorage and included in host create/resume. Controllers display the selected map read-only.
- Available map IDs are `citadel` (Ruined Citadel), `forge` (Ashen Forge), `graveyard` (Hollow Graveyard), `thornwood` (Thornwood Hollow), and `abyss` (Void Spire). Each map's visuals are cosmetic; platforms and spawns used by the renderer match those used by server collision and simulation.
- Four fighters use the selected map's P1-P4 spawns. Map spawns must place the complete fighter on ground or platform and inside the arena walls.
- Arena maps have a ground floor, one-way platforms, and solid side walls. Fighters cannot leave the arena; wall collision clamps the fighter center by at least half the standing hurtbox width, and map spawns respect the same inset.
- Platforms are one-way: fighters can jump through them from below, land on top, and drop through by holding down for the configured duration in `shared/config.js`.
- Fighters softly push apart but do not block one another. Push behavior is configurable.
- Fighters face the nearest living enemy.
- Hero choice is cosmetic: every hero uses the same server-side movement, stats, and hitboxes.
- One movement speed (walk). There is no run state.
- Fighter states: idle, walking, jumping, crouching, attacking, blocking, hit, victory, defeat.

### Starting config values

| Parameter | Value |
|---|---|
| Max health | 1000 |
| Walk speed | 320 units/s |
| Jump duration / peak height | 700 ms / 220 units |
| Standing hurtbox | 90 x 240 |
| Crouching hurtbox | 90 x 150 |
| Round time | 99 s |
| Countdown | 3 s |
| Max rounds in a match | 5 (first to 2 wins) |

### Attacks

| Attack | Damage | Startup | Active | Recovery | Cooldown | Hitbox (w x h) | Knockback | Hitstun | Meter gained |
|---|---|---|---|---|---|---|---|---|---|
| Light | 50 | 80 ms | 100 ms | 170 ms | 350 ms | 110 x 60 | 40 units | 200 ms | +10 |
| Heavy | 120 | 250 ms | 120 ms | 380 ms | 900 ms | 150 x 80 | 120 units | 400 ms | +20 |
| Special | 200 | 300 ms | 200 ms | 500 ms | 5000 ms | 300 x 120 | 220 units | 600 ms | costs 100 |

- Hitboxes extend from the attacker toward their facing direction. Hurtboxes depend on standing or crouching.
- An attack can damage the opponent only once per use.
- Fighters cannot start a new attack during startup, active, or recovery of their current one.
- Special meter: 0 to 100, server-controlled. Meter is gained only when a light or heavy attack hits an unblocked opponent. Blocked hits and whiffs give no meter. Special requires a full meter and is rejected otherwise.

### Blocking

- Holding block (standing or crouching) reduces damage by 70% and halves knockback. A blocking fighter cannot move or attack.
- No high/low block distinction in this version.

### Rounds and matches

- Free-for-all: the last fighter standing wins the round. On time-out, the player with the highest health wins. A tie among the top-health players is a draw and awards no point.
- First to 2 round wins takes the match. A match can have at most 5 rounds. If nobody has 2 wins after 5 rounds, play sudden death among the players tied for most wins; the first hit wins.
- An attack can hit several enemies, but each enemy can be hit at most once per attack use.
- The host starts the match from the desktop. The server begins the countdown only when at least two players have joined and every joined player is connected and READY. No new players can join after countdown begins; existing players may reclaim their slots.
- The desktop lobby lists only joined players; empty player slots are not displayed.
- Phases: lobby, countdown, fighting, round end, match end.

### Rematch

After the match end screen, players press READY on their phones, or the host presses REMATCH on the desktop. The match then restarts with scores reset.

---

## 5. Mobile controller

The controller uses two full-screen states:

- Join screen: room code entry and fighter name entry on a full-screen join screen.
- Controller screen: shown after joining; the join form is hidden.

The controller is full-viewport landscape (`100dvh`) with safe-area insets and no scrolling. Portrait mode shows a "rotate your phone" overlay.

- Small top bar: P1-P4 identity and color, connection status, own health, and own special meter.
- Before joining, the player selects one of the five shared hero IDs. Duplicate selections are allowed; the lobby shows the chosen hero.
- READY lives in a lobby overlay over the controller layout before the match.
- After joining, show a large animated cosmetic hero card with the selected hero's name and tagline, plus a small roster of other players' hero icons and READY/WAITING status from `room:status`.
- The controller lobby is a local practice space: joystick left/right, down, and upward flick pose the hero as walk, crouch, and jump; Light/Heavy/Special/Block pose the local hero accordingly. These practice inputs send no `input:state` or `input:action` events. A separate tap on the hero card cycles through and sends the lobby-only `victory`, `light`, `heavy`, and `special` emotes.
- Left side: a floating virtual joystick that appears wherever the thumb first touches inside the left half of the screen and disappears on release.
  - The touch point is the joystick center.
  - The knob follows the thumb and is capped at a fixed, configurable radius.
  - Left/right control held movement, down controls crouching, and an upward flick emits the `jump` action.
  - Use an approximately 25% dead zone and small hysteresis so direction does not flicker at the edge.
  - Touches that begin in the right half never move the joystick.
  - Idle, show a faint hint ring or label in the left zone.
- Right side: four large circular buttons in a thumb-friendly arc: Light, Heavy, Special, and Block.
- Use Pointer Events with pointer capture and multitouch. Always clear held direction on `pointerup`, `pointercancel`, page hide, and window blur.
- Releasing or leaving a button always clears Block or its pressed state.
- Prevent scrolling, pinch-zoom, text selection, and browser gestures during play.
- Give large touch targets, high contrast, and immediate local pressed-state feedback.
- Request the Screen Wake Lock API and handle unsupported browsers gracefully.
- Do not assume iOS Safari supports vibration, orientation lock, or fullscreen. Haptics are optional and never required.
- Controller stays responsive under latency: show pressed state locally and do not wait for the server to update the button.
- The joystick sends `input:state` and `input:action` using the protocol in section 3.
- Joystick radius, dead zone, and hysteresis are configurable in `shared/config.js`.
- Desktop and laptop players can use the keyboard without focusing a control. The `event.code` keymap is configurable in `shared/config.js` and is a client-side layer over the existing input protocol:

  | Action | Keys |
  |---|---|
  | Move left / right (held) | `KeyA` / `ArrowLeft`; `KeyD` / `ArrowRight` |
  | Jump (single press) | `KeyW` / `ArrowUp` / `Space` |
  | Crouch and drop-through (held) | `KeyS` / `ArrowDown` |
  | Light / Heavy / Special (single press) | `KeyJ` / `KeyK` / `KeyL` |
  | Block (held) | `KeyI` / `ShiftLeft` |
  | READY / CANCEL READY in the lobby | `Enter` |
  | Lobby victory pose | `KeyE` |

- Keyboard and touch held states are combined; opposing left and right cancel. Repeated keydown events do not retrigger discrete actions. Lobby movement/actions remain local practice, except READY and the configured lobby victory emote.
- Ignore game keys while an input or textarea has focus. Prevent browser scrolling for Space, arrow, and Shift controls. Clear held keyboard and touch state on window blur, page hide, and connection loss; send neutral `input:state` through the existing pipeline when applicable.
- Show keyboard hints on fine-pointer devices or after the first mapped key press. Touch remains available alongside keyboard on hybrid devices. The desktop How to Play screen includes the key table.
- Provide a web app manifest with `display: fullscreen`. Automatically attempt browser fullscreen at startup and when the page becomes visible, with a single user-gesture retry when browser policy requires it. Browsers may deny unaided fullscreen outside an installed PWA; document this limitation rather than relying on a visible fullscreen button.
- Practice input must remain local through the lobby and countdown; clear it when the match phase begins.

---

## 6. Visual direction

Premium dark fantasy. Charcoal and black surfaces, deep blue and violet accents, controlled lighting, strong typography, sharp minimal HUD. Prefer flat dark surfaces with one or two accent colors. Avoid generic dashboard styling, heavy gradients, and unnecessary animation.

Main menu (all buttons must work):

- PLAY opens the room selection screen.
- CREATE ROOM creates a room.
- JOIN ROOM opens room-code entry.
- HOW TO PLAY explains the controller and the rules.
- SETTINGS contains exactly: screen shake on/off, hitbox debug on/off, ping display on/off, and sound effects volume (using simple synthesized WebAudio sounds, no audio files required). Settings persist in localStorage.

HUD: four health bars and meters in four player colors, player names, round score, match timer, connection indicators, room code (in lobby).
Effects (restrained): attack flashes, hit effects, screen shake, damage numbers, victory transition.
The desktop lobby shows four colored slots with the selected idle hero (or a muted placeholder), player name, and READY/WAITING badge. READY briefly triggers a victory pose; validated lobby emotes play on that slot. Show which player is expected next, then the countdown. Subtle low-cost ember/fog canvas particles stop moving when `prefers-reduced-motion` is enabled.

---

## 7. Rendering

HTML5 Canvas with requestAnimationFrame. Rendering never decides gameplay outcomes. Draw fighters with `public/js/heroes.js` using the server-selected hero ID and player-color ring. Map server states to the hero renderer's `idle`, `walk`, `jump`, `crouch`, `block`, `hit`, `light`, `heavy`, `special`, `victory`, and `defeat` states, and pass animation progress as `p` in the range 0..1. Heroes remain cosmetic and do not alter hitboxes or stats. Draw health bars, arena background, camera, and screen effects. Provide an optional hitbox debug overlay.

---

## 8. Suggested structure

```
shadowbound/
├── .github/copilot-instructions.md
├── docs/SPEC.md
├── PROGRESS.md
├── server/        index.js, socket.js, rooms.js, gameManager.js, simulation.js, combat.js
├── shared/        config.js, constants.js
├── public/        index.html, controller.html, css/, js/, assets/
├── tests/         multiplayer-bots.js, combat.test.js
├── package.json, .gitignore, README.md, .env.example
```

Create files only when they serve a purpose. Do not create empty placeholder files.

---

## 9. Automated testing

`tests/multiplayer-bots.js` starts in Milestone 1 and grows with every milestone. It uses two (and a third) independent `socket.io-client` bots with real assertions. It must fail when behavior is wrong and never just print SUCCESS.

Coverage by the end: create room, join four bots, independent identities, fifth bot rejected with `ROOM_FULL`, movement updates, invalid and rate-limited input rejected, attacks and health changes, blocking, cooldown enforcement, special meter, full match with winner, draw handling, heartbeat timeout clearing held inputs, controller disconnect and token reclaim within the grace period, slot release after grace expiry, host disconnect pause and resume, and the server staying alive throughout.
Lobby-specific assertions also cover invalid hero and emote rejection, hero propagation through room status, per-player emote rate limiting, no emote broadcast outside the lobby, and wall clamping for fighters.

`tests/combat.test.js` covers damage, blocking, meter, and round rules directly.

Manual device checklist (document it, and mark each item as performed or not performed):

- Laptop shows the game.
- Four Android phones control Players 1-4 independently.
- The phones are tested across different networks.
- Touch controls, landscape layout, and wake lock work.
- Reconnection works.
- Gameplay stays responsive under ordinary network conditions.

Keep automated results clearly separate from manual tests that have not been done.

---

## 10. Deployment and domain

- Provide a production start command, `.env.example`, dynamic `PORT`, HTTPS-compatible Socket.IO, production CORS, error handling, logging, and deployment docs.
- Research hosts that support persistent Node.js and WebSockets. Render's free tier may sleep after inactivity and have cold starts. That is acceptable for the prototype if documented. Do not claim free hosting suits uninterrupted competitive play. Compare alternatives if needed.
- After choosing a host, give exact DNS instructions: record type, host/name, target/value, TTL, A versus CNAME, HTTPS setup, and how to verify propagation. Do not invent DNS targets.
- Do not claim the domain is connected unless verified.

---

## 11. Milestones

Each milestone ends with the report and approval stop described in the instructions file.

**Milestone 1: Backend, rooms, and desktop lobby**
Project init, Express, Socket.IO, room creation and joining, room codes, session tokens, validation and rate limits, desktop lobby with room code and QR code, minimal controller join page, `PROGRESS.md`, and the first version of `tests/multiplayer-bots.js`.
Acceptance: the desktop shows a code and QR code. Four bots join one room with different identities, a fifth is rejected, and the bot test passes with real assertions.

**Milestone 2: Mobile controllers**
Full controller UI, name entry, touch controls, input events, heartbeat, reconnection with token, wake lock, rotate overlay.
Acceptance: four controllers send validated inputs to one room. A stuck input clears after heartbeat loss. A reconnecting phone reclaims its slot during the grace period. Bot test extended and passing.

**Milestone 3: Arena, simulation, and rendering**
60 tps movement simulation, lobby READY/countdown, snapshots, canvas arena, four fighters, one-way platforms, nearest-enemy facing, HUD, interpolation, host disconnect pause and resume.
Acceptance: four controllers move their fighters, all four appear on the desktop, upper fighters land and drop through platforms, facing tracks the nearest living enemy, and host disconnect pauses/resumes. Bot test extended and passing.

**Milestone 4: Combat and match flow**
Hitboxes, hurtboxes, attacks, blocking, damage, cooldowns, meter, knockback, rounds, draws, sudden death, ready and rematch flow.
Acceptance: four bots complete a full match with verified damage, blocking, cooldowns, meter, winner, and rematch.

**Milestone 5: Menu, settings, and polish**
Main menu, how to play, settings, visual effects, transitions, improved procedural graphics, responsive layouts.
Acceptance: every visible button and setting works.

**Milestone 6: Hardening and deployment**
Security review, performance review, full automated suite, production config, deployment guide, DNS guide, manual device checklist.
Acceptance: automated tests pass and the deployment procedure is documented.

---

## 12. Definition of done

Mark an item complete only when verified.

- [ ] Desktop can create a room with a unique code and QR code
- [ ] Players 1-4 join from separate phones with independent identities
- [ ] A fifth join is rejected
- [ ] All four controllers work independently and all fighters appear on the desktop
- [ ] Movement synchronizes correctly
- [ ] Combat is server-authoritative; attacks, blocking, and cooldowns work
- [ ] Special meter and health update correctly
- [ ] Best-of-three, draws, and sudden death work
- [ ] Winner is determined correctly and rematch works
- [ ] Phone and host disconnects and reconnects are handled
- [ ] Held inputs clear after heartbeat loss
- [ ] Automated multiplayer tests pass
- [ ] Mobile interfaces are usable
- [ ] Production configuration is prepared
- [ ] Deployment and domain instructions are documented
- [ ] No known critical errors remain