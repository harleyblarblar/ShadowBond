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

Status: Implemented; automated checks passed, full live-client arena verification remains unverified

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

### Verification
- `npm test`: passed (`Multiplayer bot assertions passed`).
- `node --check` on the changed server, renderer, host, and test JavaScript: passed.
- `git diff --check`: passed; editor problem scan reported no errors in changed JavaScript.
- HTTP smoke checks for the host, controller, and dynamic config routes returned 200.
- Browser check: created a host room and verified the room code, QR, and four waiting slots.
- The attempted multi-controller browser check was not valid: same-origin tabs share localStorage, so they replaced/reclaimed the same session token. No independent physical controllers were available.

### Manual device checklist
- Laptop host creates a room and shows four open slots: performed.
- Four independent controllers move their fighters and all four render on the desktop: unverified.
- Upper-platform landing/drop-through and facing visually in the browser: unverified; server behavior is covered by automated bot assertions.
- Host pause/resume in a live browser match: unverified manually; covered by automated bot assertions.
- Four Android phones, different networks, touch/landscape/wake lock, and phone reconnection: not performed.

### Known Issues
- Combat, attack hit detection, round resolution, sudden death, and rematch remain for Milestone 4.
- Full live-client rendering and physical phone/cross-network behavior remain unverified.

### Next
Stop for approval before Milestone 4.
