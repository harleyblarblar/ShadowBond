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
- Four-player target selection and scoring details remain to be resolved before implementing combat.

### Next
Milestone 3 must render and simulate all four fighters and platforms.
