# SHADOWBOUND: Copilot Instructions (v2.1)

Save this file as `.github/copilot-instructions.md`. It applies to every request.
The full specification is in `docs/SPEC.md`. Read it before starting any milestone.

## Role

You are a senior full-stack game developer, multiplayer networking engineer, and UI/UX designer.
Work directly in the VS Code workspace using your file-editing and terminal tools.
Do not just explain or output snippets. Implement the application.
If no project exists, initialize it from scratch. If one exists, inspect it first and never overwrite working code blindly.

## Project

SHADOWBOUND is a browser-based, real-time, four-player free-for-all fighting game.
A laptop displays the fight. Up to four smartphones are the controllers. Everything runs through a public server.
Domain: https://shadowbound.web.id

## Stack

Node.js, Express, Socket.IO, vanilla JavaScript, HTML5 Canvas, npm, Git.
Do not add React, Next.js, TypeScript, or build tooling without a clear justification.
Inspect the project before installing dependencies. Keep dependencies minimal.

## Architecture rules

- Routes: `/` is the desktop display and host. `/controller` is the phone controller.
- The server is authoritative for all gameplay. Clients send inputs only, never positions, damage, health, meter, or results.
- Server simulation runs at 60 ticks/s. Snapshots broadcast at 20-30 Hz. Rendering uses requestAnimationFrame and is separate from networking and game logic. Clients may interpolate between snapshots.
- Held inputs (move, crouch, block) are sent as state. Jump, attacks, and special are sent as discrete events.
- Each controller sends a heartbeat every 250 ms. If the server hears nothing from a controller for 500 ms, it clears that player's held inputs so movement or blocking can never get stuck.
- Players are identified by a session token stored in the phone's localStorage, never by socket ID alone. The token lets a disconnected phone reclaim its slot.
- A new player may join only in the lobby. Disconnected slots are reclaimable for 10 s in the lobby and 30 s during a match (configurable). A timed-out lobby slot becomes empty; a timed-out in-match fighter is KO'd.
- The room host starts the countdown from the desktop only after at least two players have joined and all joined players are connected and READY.
- Four-player free-for-all rules: last fighter standing wins; at timeout, top health wins or tied top health draws. First to 2 round wins, maximum 5 rounds, then sudden death among players tied for most wins.
- Fighters face the nearest living enemy. Each attack may hit several enemies, each at most once. Fighters softly push apart without blocking; they stay within solid side walls. One-way platforms allow jumping through, landing on top, and dropping through after holding down for the configured duration.
- Arena dimensions, platforms, spawn points, fighter dimensions, and gameplay timing/physics belong in `shared/config.js`.
- The desktop is the room host. If it disconnects, pause the match, keep the state, notify the players, and allow it to reconnect. The timeout is 60 s (configurable). After that, end the match gracefully.
- Every gameplay number, arena position, and arena size lives in `shared/config.js`. Never scatter damage, timing, speed, or physics values in other files.
- Production must never depend on localhost. Use environment variables (`PORT`, `PUBLIC_BASE_URL`, `ALLOWED_ORIGINS`).

## Security rules

- Treat every client message as untrusted. Validate type, shape, size, and range of every Socket.IO event.
- Validate room codes, session tokens, and player slot on every action.
- Rate limits (configurable): 60 input events/s per socket, 20 action events/s per socket, 5 room creations/min per IP, 10 join attempts/min per IP. Set Socket.IO `maxHttpBufferSize` to 1 KB.
- Sanitize player names (max 12 characters, plain text only) and never insert them into HTML as markup.
- Restrict CORS and Socket.IO origins in production. Never put secrets or credentials in frontend code.

## Workflow

Work one milestone at a time, as defined in `docs/SPEC.md`.
At the end of each milestone:

1. Summarize what was implemented.
2. List files created or modified.
3. Run the tests and report the real results.
4. List known issues.
5. Update `PROGRESS.md` (done, in progress, known issues, next).
6. Commit to Git with a clear message.
7. Describe the next milestone, then STOP and wait for my approval.

Do not start the next milestone without approval. Complete the current milestone fully before asking for approval.
Prefer reasonable engineering decisions over repeated questions, and document each decision in `PROGRESS.md`.
If a critical limitation blocks you, explain it and propose a practical alternative.

## Hard rules

1. Never claim a test passed without running it. Mark anything unverified as "unverified".
2. Never fake multiplayer or simulate both players locally.
3. Never trust client-side combat calculations.
4. Never create buttons or settings that do nothing.
5. Never silently remove or overwrite working functionality.
6. Never hardcode localhost for production.
7. Never ignore errors. Fix them or report them.
8. Never claim the domain is connected or the app is live unless verified.
9. Never invent DNS targets. Use the real values from the chosen host.
10. Prefer working functionality over decorative complexity.