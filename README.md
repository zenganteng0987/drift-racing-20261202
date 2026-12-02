# Harbor Drift GP

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/zenganteng0987/drift-racing-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/zenganteng0987/drift-racing-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down 2D racing game you play in a desktop browser: six cars, three laps
around the original Karang Bay Circuit, a tight hairpin that rewards braking
early, and drifting that keeps your momentum at the cost of speed.

## The game

- **Karang Bay Circuit** — an original star-shaped loop around a harbour bay:
  the Karang Hairpin (a tight inner bite), the Teluk S-curves, and a long
  harbour straight. Brake zones are painted on the road with amber chevrons.
- **A real race** — 3 laps against 5 rivals, each with its own racing line,
  braking point and pace. A gentle rubber band keeps the field close for the
  whole race. Positions, lap times and best laps are tracked live.
- **Feel** — start lights (three reds, then GO), drift smoke and tire marks,
  speed lines at full throttle, off-track slowdown, car-to-car contact with
  sparks, and a synthesized engine, skid and countdown sounds (WebAudio, no
  audio files). M mutes.
- **Readable at a glance** — lap counter, position, speed in km/h, race time
  and best lap in a top strip; a live minimap in the corner; the finish line
  is a checkered band across the road, and the results table follows it.

## Controls

- **↑ / W** accelerate, **↓ / S** brake, **← → / A D** steer
- Steer hard at speed to drift. **Enter** starts, **R** restarts, **M** mutes.
- Mouse: click START RACE on the title screen.

## Play it

Serve `game/` with any static server and open `game/index.html` in desktop
Chrome. No build step, no network request: every file the game loads sits
under `game/`.

```sh
node serve.ts
# open http://localhost:8080
```

## Layout

- `game/src/main.js` — canvas setup, game loop, screenshot presets
- `game/src/game.js` — race state machine, laps, positions, timing
- `game/src/track.js` — Karang Bay Circuit: shape, sampling, braking zones
- `game/src/car.js` — car physics: accelerate, brake, steer, drift
- `game/src/ai.js` — the five rivals and their racing lines
- `game/src/render.js` — world, cars, HUD, menus, results
- `game/src/particles.js` — tire marks, smoke, sparks, speed lines
- `game/src/audio.js` — synthesized engine, skid, countdown, fanfare
- `game/src/input.js` — keyboard and mouse
- `game/src/rng.js` — seeded random numbers and math helpers
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json`
