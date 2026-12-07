# CubeSat Builder 3D

A browser game where you assemble, test, and launch CubeSats (miniature satellites) from engineer blueprints. The 3D scene is drawn with Three.js on your own computer, and the leaderboard is saved in your browser. **The game does not need a server to run.**

## Quick start

1. Unzip the project folder.
2. Open `public/index.html` in a modern browser (Chrome, Edge, Firefox, or Safari).
3. Enter an engineer name and press **Start shift**.

Requirements:
- A modern browser with WebGL enabled.
- An internet connection the first time you open the page, because Three.js (r128) loads from the cdnjs CDN.

Optional: you can also serve the `public/` folder with any static web server (for example `python3 -m http.server` run inside `public/`). Do not use `index.js` for this; see "Legacy server" below.

## How the game is built

| File | Purpose |
|---|---|
| `public/index.html` | Page layout, HUD, tutorial, start, end, and leaderboard overlays. Loads Three.js and `game.js`. |
| `public/game.js` | All game logic: 3D models, drag and drop, tests, operations queue, scoring, tutorial, and leaderboard. |
| `public/style.css` | Visual styling. |
| `index.js` | Optional Node.js static server with an older score API. Not needed to play. |
| `data/scores.json` | Scores saved by the old server. Not read by the browser version. |

Everything the game computes (3D rendering, physics-style checks, scoring) happens in the player's browser, using the player's CPU and GPU.

## Gameplay

- **Parts bench:** drag parts onto the CubeSat. Each part has a mass and a power value.
- **Cleanroom assembly:** drag the CubeSat to rotate it. Click a solar panel to open or close it. Click another part to remove it.
- **Testing station:** run three tests in order: Electrical, Weigh, Vacuum chamber. Changing the CubeSat clears the results.
- **Mission operations queue:** the blueprint lists required operations. Drag the matching operations into the slots, in order.
- **Launch:** a launch is accepted only if the tests pass and the queue matches. A rejected launch costs one life (you start with three).
- **Score:** each accepted CubeSat earns base points, a speed bonus for fast builds, and points for each operation. Extra parts cost points.
- **Shift end:** when the lives run out, the shift ends and your result is shown.

## Leaderboard

- Scores are stored in the browser's `localStorage` under the key `cubesat-leaderboard`.
- Each engineer name keeps only its **best** score.
- Ranking: higher score first. On a tie, the faster average build time ranks higher.
- The leaderboard is **per browser and per device**. It is not shared between computers.
- To reset it, clear this site's data in the browser settings, or run `localStorage.removeItem("cubesat-leaderboard")` in the developer console.

## Performance notes

- The main 3D scene renders every animation frame, as needed for smooth dragging and rotation.
- The small part previews on the parts bench are drawn into images about once every three frames (about 20 times per second) instead of every frame. This keeps the browser responsive on lower-end computers without a visible change in the spinning previews.
- The page makes no network requests for gameplay or scores. The only network request is the one-time Three.js download.

## Changes from the server version

1. **Leaderboard moved to the browser.** The old `/api/score` and `/api/leaderboard` calls were replaced with local storage functions that return the same results (rank, total, and top 10).
2. **Preview rendering throttled.** Part previews are rendered at about 20 frames per second instead of 60.
3. **Name cleaning in the browser.** Engineer names are limited to 20 characters, using letters, numbers, spaces, `_`, `.`, and `-`, as before.

## Legacy server (optional)

`index.js` is a small Node.js server from an earlier version. It serves the same files and stores scores in `data/scores.json`. The browser version does not call it. You can ignore it, or delete it along with `data/` and `package.json`. Note that `package.json` refers to `server.js`, which does not exist in this project, so `npm start` will not work as written.

## Known limitations

- Scores are local to each browser and cannot be compared across players or devices.
- Three.js is loaded from a CDN, so the very first load needs internet access. Offline use would require a local copy of `three.min.js`.
- The part tests and the operations queue are simple rule checks written for this game. They do not simulate real spacecraft engineering.
- The game has not been tested in every browser or on mobile. Drag and drop is written for mouse and touch pointer events.

## Troubleshooting

- **Blank 3D area:** check that WebGL is enabled, or try another browser. Make sure the CDN script loaded (the browser console shows errors if it did not).
- **Leaderboard empty after switching browsers:** scores are stored per browser. This is expected.
- **Speed of the parts bench previews:** they update about 20 times per second by design.
