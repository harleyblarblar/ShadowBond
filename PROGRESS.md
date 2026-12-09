# ShadowBound Progress

## Milestone 1 - Backend, rooms, and desktop lobby

Status: Complete - automated Milestone 1 checks passed

### Done
- Project structure and npm scripts
- Express and Socket.IO server
- Five-character active-room codes
- Host and player session tokens
- Room full and invalid session responses
- Desktop lobby with server-generated QR code
- Minimal controller join page
- Initial independent Socket.IO bot test
- Live HTTP verification of desktop and controller pages
- Live QR PNG endpoint verification

### Known Issues
- Gameplay, held inputs, movement, and combat are not implemented until later milestones.
- The host resume action is implemented, but full host-disconnect pause/resume behavior remains for Milestone 3.
- Manual phone testing has not been performed.

### Next
Milestone 2 complete.

## Milestone 2 - Mobile controllers

Status: Complete - automated Milestone 2 checks passed

### Done
- Full-screen room and name join screen
- Landscape controller screen with portrait rotate overlay
- Floating left-side virtual joystick with dead zone and hysteresis
- Circular Light, Heavy, Special, and Block controls
- Lobby READY overlay
- Small controller identity, connection, health, and meter top bar
- Automatic Fullscreen API startup attempts and web app manifest
- Wake Lock and page visibility/focus input clearing
- Server validation for held inputs and discrete actions
- 500 ms heartbeat timeout clearing held inputs
- Session-token player reconnection
- Stale sequence protection
- Configurable joystick radius and dead zone
- Desktop lobby player name and connection status on separate lines
- Extended multiplayer bot assertions

### Known Issues
- Movement simulation and combat are not implemented until Milestones 3 and 4.
- Manual phone, landscape, wake lock, and reconnection testing has not been performed.

### Next
Milestone 3: arena, server simulation, and desktop rendering.

## Four-player room update

Status: Room and spawn assignment implemented and verified

### Done
- Room capacity increased to four players, with a fifth rejected.
- Player slots remain reclaimable by token for 10 seconds after disconnect.
- Disconnected slots become available after the grace period.
- Lobby reports four slots and each player's configured spawn point.
- P1/P3 spawn on the ground; P2/P4 spawn on upper-left/upper-right platforms.
- Bot test covers full room, disconnect grace/reclaim, slot expiration, and reuse.

### Known Issues
- The arena renderer and movement simulation are not implemented yet, so the configured platforms/spawn points are not yet visible as fighters on the desktop.
- Combat and round resolution remain for Milestone 4.

### Next
Milestone 3 must render and simulate all four fighters and platforms.

## Milestone 3 - Arena, simulation, and rendering

Status: Implemented; automated checks passed, full four-player live-client verification remains unverified

### Done
- Free-for-all rules documented: nearest-enemy facing, multi-enemy attacks, timed-out health ties, and match limits.
- Configured 60-tick server movement, jump physics, arena bounds, ground, platforms, and fighter colors.
- Added lobby readiness countdown and snapshots.
- Added one-way platform landing and configurable hold-to-drop-through.
- Added solid side bounds and soft fighter separation.
- Added host disconnect pause and authenticated resume.
- Added canvas arena, four procedural fighters, four health/meter HUDs, phase/timer display, and snapshot interpolation.
- Extended independent bot test for four-player movement, platform landing/drop-through, nearest-enemy facing, match join lock, disconnect KO, and host pause/resume.
- Prevented paused rooms from broadcasting an unchanged snapshot on every simulation interval.
- Added host-only START MATCH control, gated by server-side readiness for at least two connected players; lobby cards now appear only for joined players.
- Added the shared five-hero ID allowlist and a cosmetic controller picker with duplicate selections allowed.
- Validated hero IDs on join and propagated the selected hero through room status, fighter snapshots, and reconnects.
- Replaced block placeholders with `public/js/heroes.js`, mapping authoritative fighter states and attack progress into the cosmetic renderer.
- Extended the bot test for invalid hero rejection, duplicate hero choices, and hero IDs in status/snapshots.

### Verification
- `npm test`: passed (`Multiplayer bot assertions passed`).
- `node --check` on the changed server, renderer, host, and test JavaScript: passed.
- `git diff --check`: passed; editor problem scan reported no errors in changed JavaScript.
- HTTP smoke checks for the host, controller, and dynamic config routes returned 200.
- Browser check: created a room, verified no player cards appear before a join, joined two controllers, confirmed only joined players are listed and START MATCH stays disabled until both are READY, then started the countdown and saw the arena.
- Browser check: selected Veil and Warden on separate controllers, confirmed each joined identity, readied both, started the match, and visually confirmed the two distinct hero designs rendered in the desktop arena.

### Manual device checklist
- Laptop host creates a room and shows its room code and QR: performed.
- Host lobby hides unjoined slots and gates START MATCH on all joined players being READY: performed with two browser controllers.
- Hero picker selection and distinct hero rendering: performed with two browser controllers and the desktop arena.
- Four independent controllers move their fighters and all four render on the desktop: unverified.
- Upper-platform landing/drop-through and facing visually in the browser: unverified; server behavior is covered by automated bot assertions.
- Host pause/resume in a live browser match: unverified manually; covered by automated bot assertions.
- Four Android phones, different networks, touch/landscape/wake lock, and phone reconnection: not performed.

### Known Issues
- Combat, attack hit detection, round resolution, sudden death, and rematch remain for Milestone 4.
- Full live-client rendering and physical phone/cross-network behavior remain unverified.

### Next
Milestone 4: combat and match flow.

## Milestone 4 - Combat and match flow

Status: Implemented; automated assertions passed. Physical-device and full browser-match presentation remain unverified.

### Done
- Added server-authoritative light, heavy, and special attacks with configured startup/active/recovery, hitboxes, damage, cooldowns, block reduction, meter, knockback, hitstun, and multi-target one-hit-per-target behavior.
- Added elimination and timeout round results, tied-health draws, first-to-two match wins, five-round sudden death, winner/draw snapshots, and both controller READY and authenticated host REMATCH flows.
- Preserved fighter defeat states through the round-end display and reset them only when the next round starts.
- Added normalized renderer states and `p` values to fighter snapshots. Attack progress spans its full configured action; hit progress follows hitstun; defeat progress reaches and holds 1 for the configured 1.5-second visual animation.
- Kept a short presentation-only attack completion frame so clients can receive `p: 1`; it does not extend gameplay recovery or alter hitboxes.
- Loaded `public/js/heroes-fx.js` after `heroes.js` on desktop and used the selected hero's `Heroes.info(heroId).special` for the controller action label.
- Added round scores to the desktop HUD and match-result/rematch UI to the host and controllers.
- Extended `tests/combat.test.js` and `tests/multiplayer-bots.js` for combat, round outcomes, full match, rematch, and animation snapshot progress. No dependencies were added.

### Files created or modified
- Created: `server/combat.js`, `tests/combat.test.js`, `public/js/heroes-fx.js`.
- Modified: `shared/config.js`, `shared/constants.js`, `server/simulation.js`, `server/gameManager.js`, `server/rooms.js`, `server/socket.js`, `server/index.js`, `public/index.html`, `public/controller.html`, `public/css/app.css`, `public/js/arena.js`, `public/js/controller.js`, `public/js/host.js`, `public/js/heroes.js`, `tests/multiplayer-bots.js`, `package.json`, and `docs/SPEC.md`.

### Verification
- `npm test`: passed (`Combat unit assertions passed`; `Multiplayer bot assertions passed`).
- `node --check` on the changed simulation, combat, socket, controller, and arena scripts: passed.
- `git diff --check`: passed.
- Bot/unit tests verified damage, block, meter, cooldown, hitstun, multi-target hits, timeout winner/draw, sudden death, full match win, host rematch, all-player READY rematch, and attack/hit/defeat snapshot progress including defeat persistence until round reset.
- Browser smoke check: the desktop page loaded `Heroes` and `HeroFx`; the controller displayed Warden's `Citadel Wave` and updated to Veil's `Umbral Barrage` after selection.
- Browser smoke check reused a server already listening on port 3000. Starting a second `npm start` instance was unavailable because that port was occupied.

### Manual tests still unverified
- Full match-end/rematch presentation in a live desktop-plus-controller browser session.
- Physical Android/iOS controllers, cross-network play, four independent phones, and the complete match experience on devices.
- Older mobile browser/GPU rendering and reduced-motion behavior for combat effects.

### Known Issues
- Automatic browser fullscreen can be rejected without a user gesture; F11-style fullscreen cannot be forced by a web page.

### Next
Milestone 5 is complete; do not start Milestone 6 without approval.

## Milestone 5 - Menu, settings, and polish

Status: Implemented; automated checks and listed browser-emulated checks passed. Physical-device checks remain unverified.

### Done
- Added desktop Main Menu, Play/room selection, How to Play, and Settings views with responsive transitions and a five-hero procedural showcase.
- Added four device-local settings: screen shake, hitbox/hurtbox debug overlays, ping display, and synthesized sound-effects volume. Values are persisted with the configured settings key.
- Added match-impact rings, damage numbers, optional camera shake, synthesized match sounds, and a live desktop ping indicator. These are presentation-only and consume server-provided events/snapshots.
- Added acknowledged, rate-limited `net:ping`; no gameplay messages or authority changed.
- Added responsive menu styling and reduced-motion behavior; documented the presentation settings and ping contract in `docs/SPEC.md`.
- No dependencies were added.

### Verification
- `npm test`: passed (`Combat unit assertions passed`; `Multiplayer bot assertions passed`).
- `node --check` on the changed JavaScript and `git diff --check`: passed.
- Browser checks: Main Menu → Play, How to Play, Settings, and back navigation worked. Invalid room-code length produced the expected validation error; the valid controller route was loaded directly.
- Browser checks: all four settings were changed, persisted, and restored after a page reload. A host created a room, two browser controllers joined with different identities/heroes, both readied, and the host started a match.
- Browser check: the in-match ping indicator displayed `PING 1 MS`; the renderer received the persisted screen-shake, hitbox-debug, ping, and volume preferences.
- Browser-emulated layout checks and screenshots: desktop menu at 1440×900, phone menu at 390×844, and controller at 844×390 had no document overflow.

### Manual tests still unverified
- The valid room form's `target="_blank"` popup was not exposed by the integrated browser automation; the same-origin controller route itself was tested directly.
- Physical phone/laptop interaction, cross-network play, real safe-area behavior, and installed-browser behavior.
- Audio audibility/quality and the visual appearance of live hit effects, damage numbers, screen shake, and debug hitboxes on physical displays.
- Full match-end and rematch presentation in a live browser session.

### Known Issues
- The browser's automatic Fullscreen API attempt may be rejected without a user gesture; F11-style fullscreen cannot be forced by a web page.
- Physical-device and cross-network behavior remains unverified.

### Next
Stop for approval before Milestone 6. Do not deploy.

## Overnight report

- Completed Milestones 4 and 5 on branch `overnight`. Milestone 4 commit `d5c4c90` is tagged `m4-done`; Milestone 5 is committed and tagged `m5-done`.
- Automated verification passed: combat unit tests, multiplayer bot tests, JavaScript syntax checks, and whitespace/diff validation. No tests were removed, weakened, or skipped, and no dependencies were added.
- Browser verification covered menu navigation, settings persistence, room creation, two-controller readiness/start, live-match presentation settings, and ping display. Responsive browser emulation covered desktop, phone portrait, and controller landscape sizes.
- Unverified: physical devices, cross-network connections, the form's new-tab popup under a real browser gesture, audible sound quality, live combat-effect appearance, and full browser match-end/rematch presentation.
- Known limitation: browsers do not allow a page to force F11-style fullscreen; automatic Fullscreen API requests may require a user gesture.
- No deployment or Milestone 6 work was started. Wait for approval before proceeding.

## Lobby heroes and waiting experience (pre-Milestone 4)

Status: Implemented; automated checks passed, manual device checks remain unverified

### Done
- Added canonical hero names and taglines for Warden, Veil, Ember, Thorn, and Grim in `shared/constants.js`; hero selection remains cosmetic.
- Added the controller lobby hero card, local-only practice poses, ready control, and other-player hero/status roster. Lobby practice does not send gameplay input events.
- Added validated, lobby-only desktop emotes with a per-player one-second rate limit and hero animation progress in snapshots.
- Added the desktop four-slot hero roster, READY pose, lobby emote playback, waiting/countdown copy, and reduced-motion-aware background particles.
- Clamped spawn positions and fighter movement by half the standing hurtbox width so fighters remain inside the arena walls.
- Updated the specification and extended bot assertions for invalid heroes/emotes, hero propagation, emote limiting/phase behavior, snapshots, and wall bounds.
- Tightened the short-landscape controller layout so the hero card and other-player roster fit without page scrolling.

### Verification
- `npm test`: passed three consecutive runs after synchronizing the disconnect position assertion. An earlier run timed out waiting for a snapshot; the retry passed.
- `node --check` on changed server, client, and test JavaScript: passed.
- `git diff --check`: passed.
- Browser checks: joined two independent browser controllers with different heroes; verified the lobby roster/status and desktop hero slots, and observed the host waiting/countdown status. Confirmed lobby practice controls emit no `input:state` or `input:action` events, and the lobby-emote event reaches the desktop.
- Responsive browser checks: at 812×375 and 720×320 landscape viewports, the controller hero card and other-player roster fit within the viewport with no document overflow.
- The desktop lobby hero roster and hero artwork were visually inspected. The desktop lobby emote pose itself was not visually confirmed.

### Manual tests still unverified
- Physical Android/iOS phone touch behavior, rotation, safe-area handling, wake lock, and reconnect behavior.
- Desktop lobby emote pose visualization and reduced-motion behavior on a physical device.
- Four independent physical controllers, cross-network play, and a complete four-player live match.

### Known Issues
- Combat, attack hit detection, round resolution, sudden death, and rematch remain for Milestone 4.
- The browser's automatic Fullscreen API attempt still produces the expected browser warning because fullscreen requires a user gesture; browser fullscreen cannot be forced like F11.

### Next
Stop for approval before Milestone 4.

## Health and special meter clarity

Status: Implemented; automated browser, unit, and multiplayer checks passed.

### Done
- Added shared CSS color tokens for health red, special amber, the lighter damage trail, and dark meter tracks. Player colors remain limited to fighter names and frames.
- Rebuilt the desktop four-player HUD with labeled HP and SPECIAL/READY values, a thick solid health bar, and a thin 10-segment special meter with a lightning icon.
- Added a fading HP damage trail, smooth segmented meter fill, ready-state glow/pulse, and a subtle amber aura around fully charged fighters. Reduced-motion mode uses a static glow.
- Replaced the controller's plain HP/METER text with compact labeled bars, shown only while fighting. The Special button now shows a meter ring, locked and ready states, and a brief shake on locked presses while still sending the existing action event for server rejection.
- Added the requested color legend to HOW TO PLAY. Exposed only the existing max HP/meter values through the controller's presentation-config response; gameplay events and authority were unchanged.
- Added a Playwright regression test and script. No dependencies were added.

### Verification
- `npm run test:browser:meter`: passed. Verified four HUD cards do not overlap at 1280x720 and 1920x1080, the red/amber colors and thickness/segmentation, HP ghost trail, 40% controller ring, locked-special shake and existing action event, server rejection without damage, READY state, and reduced-motion glow without pulse. Captured both desktop sizes, a 740x360 controller view, and a grayscale desktop view.
- `npm run test:browser:lobby`: passed at 640x360, 740x360, 844x390, 932x430 landscape, and 360x640 portrait.
- `npm run test:browser`: passed controller keyboard browser assertions.
- `npm test`: passed combat, controller keyboard, snapshot buffer, and multiplayer bot suites.
- JavaScript syntax checks and `git diff --check`: passed.
- Screenshots are saved in the system temporary directory `shadowbound-meter-hud`.

### Manual tests still unverified
- Physical device readability, touch feel, and color-vision testing on real hardware.
- Physical reduced-motion behavior and older mobile GPU rendering.

### Known Issues
- None observed in automated checks.

## Controller lobby landscape layout

Status: Implemented; automated browser-emulated checks passed.

### Done
- Reserved the controller's 28% left joystick zone, 44% centered lobby column, and 28% right action zone.
- Kept the waiting card, status, and four-player roster inside the center column. Enlarged roster hero artwork to at least 40 CSS pixels tall and kept the ready status visible.
- Resized the main hero canvas for device pixel ratio and kept the hero framed with the configured floor/ring visible. The SPECIAL label now matches other action labels, with the hero-specific special name below it.
- Kept the lobby visible during countdown and displayed the remaining seconds after the host starts the match.
- Extended the browser regression test for requested viewport sizes, rendered roster-figure size, hero framing, touch feedback for all four actions, joystick practice movement, countdown, and portrait rotation.

### Verification
- `npm run test:browser:lobby`: passed. Captured screenshots at 640x360, 740x360, 844x390, 932x430 landscape, and 360x640 portrait. Automated checks found no overlap or document overflow; all five heroes remained unclipped across eleven checked poses, rendered roster figures met the 40px minimum, and touch controls and the countdown worked in the lobby.
- `npm run test:browser`: passed the controller keyboard Playwright regression.
- `npm test`: passed combat, controller keyboard, snapshot buffer, and multiplayer bot suites on a serial rerun. The first run, parallel with browser tests, hit a timing-sensitive multiplayer assertion that expected a full-meter rejection but received the recovering-from-attack notice; the rerun passed without changing game code or tests.
- `node --check public/js/controller.js`, `node --check tests/controller-lobby-layout.playwright.js`, and `git diff --check`: passed.
- Screenshots are saved in the system temporary directory `shadowbound-controller-lobby`.

### Manual tests still unverified
- Physical Android/iOS device layout, real safe-area insets, touch feel, and rotation.
- Fullscreen behavior on installed mobile browsers and older mobile GPUs.

### Known Issues
- None observed in the automated layout and interaction checks.

## Smooth hero animation renderer

Status: Implemented; automated browser assertions passed.

### Done
- Kept one persistent animation object per fighter slot and passed it to `Heroes.draw` on every arena frame, with continuous `performance.now()` time.
- Derived signed forward speed from successive interpolated x positions. The renderer uses the newest snapshot's hero state, facing, and animation progress while retaining interpolated positions from the 100 ms render delay.
- Kept the existing `requestAnimationFrame` render loop and reset velocity history only when the snapshot buffer detects a round reset.
- Added a browser regression for position interpolation, latest-snapshot state/progress, continuous time, signed speed, persistent animation identity, and allowed round-reset snapping.

### Verification
- `npm run test:browser:rendering`: passed all renderer animation assertions.
- `npm test`: passed combat, keyboard mapper, snapshot buffer, and multiplayer bot suites.
- JavaScript syntax checks and `git diff --check`: passed.

### Manual tests still unverified
- Physical device frame pacing and animation smoothness on high-refresh displays.

### Known Issues
- None observed in automated checks.

## Controller keyboard diagnostics and regression test

Status: Implemented and automated checks passed.

### Findings and changes
- The debug overlay was added first and confirmed keydown/keyup events reach the controller. The apparent missing socket events in the lobby were due to phase behavior: lobby keyboard controls drive local practice only, and network input is emitted during fighting. Countdown is also not an input phase.
- The server accepts the existing held-state and action events during fighting; no server protocol, validation, or rate-limit changes were needed.
- Added `?debug=1` diagnostics for the last key events, active element, held input state, last emitted input payloads, and game phase.
- Keyboard listeners now run on `window` in capture phase from page load. Input and textarea focus suppress game keys; joins and phase transitions blur focused controls. Blur and page visibility still clear held input.
- Added a Playwright regression test that creates a room, joins two controllers, starts a match, and verifies KeyD movement, KeyW jump, KeyJ light attack, server acceptance, focus handling, and clearing held input on blur/visibility changes.
- Added Playwright 1.56.1 as a development dependency for browser testing. This release supports Node.js 18, matching the project's declared minimum.

### Verification
- `npm run test:browser`: passed with Chromium; controller keyboard Playwright assertions passed.
- `npm test`: passed combat, controller keyboard mapper, snapshot buffer, and multiplayer bot suites.
- `node --check public/js/controller.js` and `node --check tests/controller-keyboard.playwright.js`: passed.
- `git diff --check`: passed.
- Production dependency audit (`npm audit --omit=dev --audit-level=high`): zero vulnerabilities.

### Manual tests still unverified
- Physical keyboard/touch hybrid behavior and physical-device background-tab or disconnect handling.
- Cross-layout keyboard behavior and real hardware key-repeat behavior.

### Known Issues
- The Fullscreen API cannot guarantee F11-style fullscreen without a user gesture; unrelated to this keyboard fix.

## Desktop arena rendering

Status: Implemented; automated and browser-render checks passed. Production load headroom remains unverified.

### Done
- Preserved the desktop lobby and match renderer in `public/js/arena-renderer.js`, separate from the new `Arena.draw`/`Arena.vignette` background utility in `public/js/arena.js`.
- Added a timestamped snapshot buffer. The renderer targets 100 ms behind receipt time, interpolates fighter x/y between surrounding snapshots, and caps extrapolation at 50 ms.
- Clear the position buffer on round resets; persistent per-slot hero animation objects are reset in place. Hero animation time comes from `performance.now()`, while state and progress remain snapshot-driven.
- Draw the arena using the configured width, height, groundY, and platform x/y/width before fighters; apply the vignette after match effects.
- Raised the configurable snapshot rate from 20 Hz to 30 Hz (one broadcast every two 60 Hz simulation ticks). The four-player bot suite passed at this setting; production and multi-room capacity were not stress-tested.
- Skipped arena canvas drawing while its panel is hidden to avoid running the animated background behind menus.
- Added snapshot-buffer unit coverage for x/y interpolation, non-interpolated state, hero changes without position snaps, 50 ms extrapolation cap, backward hold, and round reset.

### Verification
- `npm test`: passed all four suites (combat, controller keyboard, snapshot buffer, multiplayer bots).
- `node --check` on the changed JavaScript and `git diff --check`: passed.
- Local browser check on port 3010: `heroes.js`, `heroes-fx.js`, `snapshot-buffer.js`, `arena.js`, and `arena-renderer.js` returned HTTP 200 and loaded in the expected order. `Arena`, `Heroes`, `HeroFx`, and the desktop renderer were available; the delivered snapshot rate was 30 Hz.
- Browser rendering check: the 1600×900 canvas rendered the configured arena and four distinct hero fixtures. A screenshot was inspected; the hidden panel stayed untouched until shown, then the canvas rendered with no JavaScript errors.
- Browser interpolation check: a 50 ms target between x=0 and x=100 snapshots rendered at x=50.

### Unverified
- Production server headroom and bandwidth under sustained 30 Hz broadcasts across multiple rooms.
- Visual smoothing during a real multi-client match with variable network jitter; automated bot/server tests and browser renderer fixtures were run separately.
- Physical display/GPU behavior.

### Known Issues
- The browser's existing automatic Fullscreen API attempt still emits a user-gesture warning; this is unrelated to arena rendering.

## Controller keyboard controls

Status: Implemented; automated and browser-emulated interaction checks passed. Physical keyboard and device checks remain unverified.

### Done
- Added a configurable `event.code` keymap in `shared/config.js` and a pure keyboard mapper used by the controller and unit tests.
- Combined keyboard and joystick held states through the existing `input:state` pipeline; opposing directions cancel, and keyboard actions reuse the existing `input:action` path.
- Added READY/CANCEL READY and lobby victory-pose keyboard commands, keyboard labels on the controller, and a Keyboard controls table in How to Play.
- Added input clearing on blur, page hide, and connection loss without changing server protocol or validation.
- Updated `docs/SPEC.md` and added controller keyboard design notes to `docs/GDD.md`. No dependencies were added.

### Verification
- `npm test`: passed all three suites: combat, controller keyboard, and multiplayer bots.
- `node --check` on changed JavaScript and `git diff --check`: passed.
- Playwright browser check at 844×390: typed in the name field without triggering game controls; Enter toggled READY; E sent the lobby victory pose; keyboard labels appeared.
- In a live two-controller match, holding A moved P1 from x=180 to x=100, J produced a `light` attack snapshot, and Space left page scroll at 0.
- In the live match, holding A and D together left the fighter stationary; releasing one restored movement. Dispatching blur while moving cleared held input and the fighter stopped after the next input/snapshot transition.

### Manual tests still unverified
- Physical keyboard/touch hybrid use and phone/laptop behavior.
- Actual browser tab hide and socket disconnect while a key is held; both use the same `clearAllInputs` path exercised by the blur check.
- Cross-layout keyboard behavior and physical-device key repeat.

### Known Issues
- The browser's automatic Fullscreen API attempt may be rejected without a user gesture; F11-style fullscreen cannot be forced by a web page.

### Next
Stop and wait for approval before any further milestone work.

## Join flow fix

Status: Fixed and verified in browser.

- Kept valid room-code validation and normalized codes before building the controller URL.
- Open the controller in a separate tab when allowed; if the browser blocks popups, navigate the current tab to the controller instead of leaving the Join Room action with no result.
- Browser verification: a valid room opened the controller route from Join Room; with popup creation blocked, the fallback reached the controller and joined as P2 in the existing room.
- No gameplay, server protocol, or authority changes.

## Controller hero picker and join reliability

Status: Fixed; automated tests and browser checks passed.

- Root cause in the client: the picker bootstrapped its hero IDs from `window.SHADOWBOUND_CONFIG.heroIds` and dereferenced that list before rendering the picker or registering JOIN. If the injected list was absent, controller initialization stopped. It now uses `Heroes.ids` and `Heroes.info`; server-side hero validation remains unchanged.
- Added `heroes-fx.js` to the controller page after `heroes.js` and before `controller.js`.
- The first hero is selected when there is no valid saved choice; valid choices are restored from localStorage.
- JOIN now shows `Joining...`, times out if the server does not acknowledge, retries once after an expired session token, displays readable messages for known server error codes, and logs unexpected failures.
- Bot test coverage includes a valid hero, missing hero (`INVALID_PAYLOAD`), and invalid hero (`INVALID_PAYLOAD`).
- Network/browser checks: `controller-config.js`, `heroes.js`, `heroes-fx.js`, and `controller.js` each returned HTTP 200 and were loaded in the required order. No browser console errors occurred; the existing automatic-fullscreen user-gesture warning remains.
- Playwright: selected Thorn, reloaded to verify the choice persisted, joined a room, and reached the lobby as P1 with Thorn displayed. Also verified the default Warden selection and readable `ROOM_NOT_FOUND` feedback with JOIN re-enabled.
- `npm test`, JavaScript syntax checks, and `git diff --check` passed. No dependencies were added.

## Controller lobby polish

Status: Implemented; browser-emulated visual and interaction checks passed

### Done
- Reworked the landscape controller lobby around a larger, centered hero card with player-colored name, hero name/tagline, wide READY/CANCEL READY control, waiting status, and four-slot roster.
- Added the room code to the controller top bar and kept HP/METER hidden outside a match.
- Improved hero framing and added an accent glow, floor line, and subtle lobby particles; particle motion stops when reduced motion is requested.
- Kept action controls at least 56 CSS pixels and 16 pixels from viewport edges, including safe-area spacing.
- Clarified pose and practice hints, with local practice feedback and no gameplay input events sent while in the lobby.
- Prioritized held block/crouch/movement poses over temporary practice attack poses where appropriate.

### Verification
- `npm test`: passed (`Multiplayer bot assertions passed`).
- `node --check public/js/controller.js`: passed.
- `git diff --check`: passed.
- Playwright screenshots captured at 640×360, 844×390, and 932×430 landscape, plus 360×640 portrait. Landscape layouts had no document overflow or overlap; the hero panel measured 38% of viewport width and 69–73% of viewport height. The portrait rotate overlay appeared with no overflow.
- At all three landscape sizes, action targets measured 56–72 CSS pixels with at least 16 pixels of viewport-edge clearance. HP/METER was hidden in the lobby.
- Sampled 1,125 hero renders (five heroes, nine lobby poses, five animation times, five progress values); no clipping was detected. The sampled artwork stayed between y=19 and y=371 on the 400-pixel canvas, with feet at y=352.
- Browser interaction checks covered local Light, Heavy, Special, Block, crouch, jump, and walk feedback; no `input:state` or `input:action` events were emitted. The practice hint faded after use, and the hero pose hint returned to idle copy after the pose.
- With reduced motion emulated, the lobby-atmosphere canvas rendered identically at simulated times 0 and 10 seconds.

### Manual tests still unverified
- Physical Android/iOS device layout, real safe-area insets, touch feel, and rotation.
- Fullscreen behavior on installed mobile browsers; the browser's automatic Fullscreen API attempt still requires a user gesture.
- Visual behavior on older mobile GPUs and browsers.

### Known Issues
- The controller's existing automatic Fullscreen API attempt can be rejected by browsers that require a user gesture; fullscreen cannot be forced like F11.

### Next
Stop for approval before Milestone 4.

## Selectable arenas

Status: Implemented; automated server and browser checks passed. Physical-device checks remain unverified.

### Done
- Added canonical UMD map data in `shared/maps.js` for Citadel, Forge, Graveyard, Thornwood, and Abyss, including ground level, one-way platforms, themes, and four spawn points.
- Replaced the fixed arena geometry in server simulation and room spawning with the selected map's data. Map changes refresh lobby fighter spawns; `random` resolves to a concrete map server-side when the match starts.
- Added host-only, lobby-only, validated and rate-limited `host:setMap`, with map IDs in room status and snapshots. The selected map is remembered by the desktop and sent on create/resume; controllers display it read-only.
- Added the desktop map carousel and Arena-rendered thumbnail, plus server delivery of `/shared/maps.js`.
- Added map data/server regression tests for spawn surfaces and wall insets, authorization, phase restrictions, invalid maps, rate limiting, random selection, map status/snapshots, and matches on every map.
- Corrected the existing platform-landing bot setup so it moves the full standing hurtbox onto the platform before jumping; this strengthens the geometry assertion and avoids a timing-dependent 5-unit-short approach.
- No dependencies were added.

### Verification
- `npm test`: passed combat, controller keyboard, snapshot buffer, multiplayer bot, and map suites.
- `npm run test:browser:maps`: passed in Chromium. Verified the remembered map is sent on host create and resume, the carousel and rendered thumbnail, lobby map synchronization to controllers, and server resolution of RANDOM at match start.
- `node --check` on changed server, client, and map-test JavaScript: passed.
- `git diff --check`: passed.
- One earlier full-suite run hit the pre-existing platform-landing wait threshold; after correcting the test setup to require the full fighter footprint on the platform, the full suite passed.

### Manual tests still unverified
- Physical-phone map display, cross-network host/controller sessions, and device-specific viewport behavior.
- Production multi-room load and visual comparison of every map on physical displays.

### Known Issues
- None observed in automated checks.

### Next
Stop for approval before starting another milestone. Do not deploy.
