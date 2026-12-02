// The race itself. One job: own the state machine — menu, countdown, racing,
// finished — plus laps, positions, timing and the screenshot presets.
//
// Screenshot presets (?shot=start|play|end) put the game in the exact state a
// screenshot needs: the title screen, mid-race at the hairpin, or the results.

import { makeRng, clamp } from './rng.js';
import { buildTrack, wrapS, pointAtS } from './track.js';
import { CAR_DEFS, makeCar, stepCar, separateCars } from './car.js';
import { makeDriver, driveAi, driveAutoPilot } from './ai.js';
import { makeParticles, addTireMarks, addSmoke, addSparks, stepParticles } from './particles.js';
import { makeAudio, unlockAudio, countdownBeeps, finishFanfare, updateEngineSound, toggleMute } from './audio.js';
import { makeInput, driveInput, wasPressed, takeClick, insideButton, endFrameInput } from './input.js';
import { makeCamera, updateCamera } from './render.js';

export const TOTAL_LAPS = 3;

/** Build a fresh race. `seed` fixes the rivals and the scenery. */
export function makeGame(canvas, seed) {
  const rng = makeRng(seed);
  const track = buildTrack();
  const cars = CAR_DEFS.map((def, i) => makeCar(def, track, i));
  const drivers = cars.map((car, i) => (car.def.player ? null : makeDriver(car.def, rng, i)));
  const game = {
    canvas,
    rng,
    track,
    cars,
    drivers,
    player: cars[0],
    particles: makeParticles(),
    audio: makeAudio(),
    input: makeInput(canvas),
    camera: makeCamera(),
    state: 'menu',
    time: 0,
    raceTime: 0,
    countdownT: 0,
    countdownLights: 0,
    countdownGo: false,
    countdownBeepsPlayed: false,
    playerPosition: 1,
    playerInBrakeZone: false,
    results: [],
    fanfarePlayed: false,
    decor: makeDecor(rng, track),
    menuButton: { x: 490, y: 648, w: 300, h: 56 },
    shot: null,
  };
  return game;
}

/** Grass patches and trees that never sit on the road. */
function makeDecor(rng, track) {
  const patches = [];
  const trees = [];
  for (let i = 0; i < 26; i++) {
    const x = 150 + rng() * 2300;
    const y = 60 + rng() * 1640;
    const near = track.points.some((p) => Math.hypot(p.x - x, p.y - y) < 190);
    if (near) continue;
    patches.push({ x, y, r: 60 + rng() * 130 });
  }
  for (let i = 0; i < 60; i++) {
    const x = 100 + rng() * 2400;
    const y = 40 + rng() * 1680;
    const near = track.points.some((p) => Math.hypot(p.x - x, p.y - y) < 170);
    if (near) continue;
    trees.push({ x, y, r: 12 + rng() * 14 });
  }
  return { patches, trees };
}

/** Reset every car to the grid and start the countdown. */
export function startRace(game) {
  game.cars.forEach((car, i) => {
    const fresh = makeCar(car.def, game.track, i);
    Object.assign(car, fresh);
  });
  game.particles = makeParticles();
  game.state = 'countdown';
  game.raceTime = 0;
  game.countdownT = 0;
  game.countdownLights = 0;
  game.countdownGo = false;
  game.countdownBeepsPlayed = false;
  game.results = [];
  game.fanfarePlayed = false;
  game.playerPosition = 1;
  updateCamera(game.camera, game.player, 1280, 720);
  game.camera.x = game.player.x;
  game.camera.y = game.player.y;
  unlockAudio(game.audio);
  if (!game.audio.unlocked) {
    // No sound available: the lights still run on the same clock.
  } else {
    countdownBeeps(game.audio);
  }
}

/** One frame of the race: input, physics, laps, positions, sound. */
export function stepGame(game, dt) {
  game.time += dt;
  const input = game.input;

  if (wasPressed(input, 'KeyM')) {
    unlockAudio(game.audio);
    toggleMute(game.audio);
  }
  if (game.state === 'menu') {
    const click = takeClick(input);
    if (wasPressed(input, 'Enter') || wasPressed(input, 'Space') || insideButton(click, game.menuButton)) {
      startRace(game);
    }
    endFrameInput(input);
    return;
  }
  if (game.state === 'finished') {
    const click = takeClick(input);
    if (wasPressed(input, 'KeyR') || wasPressed(input, 'Enter') || (click && click.y > 300)) {
      game.state = 'menu';
    }
    endFrameInput(input);
    return;
  }
  if (game.state === 'countdown') {
    game.countdownT += dt;
    game.countdownLights = clamp(Math.floor(game.countdownT) + 1, 0, 3);
    if (game.countdownT >= 3) {
      game.countdownGo = true;
      game.state = 'racing';
    }
    endFrameInput(input);
    return;
  }

  // Racing.
  game.raceTime += dt;
  const playerInput = game.shot === 'play' ? driveAutoPilot(game.player, game.track, game.time) : driveInput(input);
  if (wasPressed(input, 'KeyR')) {
    startRace(game);
    endFrameInput(input);
    return;
  }
  for (let i = 0; i < game.cars.length; i++) {
    const car = game.cars[i];
    if (car.finished) continue;
    const driverInput = car.def.player ? playerInput : driveAi(game.drivers[i], car, game.track, game.player.progress, dt, game.time);
    const events = stepCar(car, driverInput, game.track, dt);
    if (events.drift) {
      addTireMarks(game.particles, car);
      addSmoke(game.particles, car, game.rng);
    }
    if (car.def.player) game.playerInBrakeZone = car.trackS >= 0 && inBrakeZoneNow(game, car);
    updateLap(game, car);
  }
  // Car-to-car contact: push apart, sparks where they touch.
  for (let i = 0; i < game.cars.length; i++) {
    for (let j = i + 1; j < game.cars.length; j++) {
      const a = game.cars[i];
      const b = game.cars[j];
      if (a.finished || b.finished) continue;
      if (separateCars(a, b)) addSparks(game.particles, (a.x + b.x) / 2, (a.y + b.y) / 2, game.rng);
    }
  }
  stepParticles(game.particles, dt);
  updatePositions(game);
  updateCamera(game.camera, game.player, 1280, 720);
  updateEngineSound(game.audio, game.player.speed, game.player.drifting, true);
  if (game.player.finished && !game.fanfarePlayed) {
    game.fanfarePlayed = true;
    finishFanfare(game.audio);
  }
  if (game.cars.every((c) => c.finished)) {
    game.state = 'finished';
    game.results = [...game.cars].sort((a, b) => (a.finishTime || Infinity) - (b.finishTime || Infinity));
  }
  endFrameInput(input);
}

function inBrakeZoneNow(game, car) {
  return game.track.brakingZones.some((zone) => {
    const s = car.trackS;
    const start = zone.zoneStartS;
    const end = zone.zoneEndS;
    return start <= end ? s >= start && s <= end : s >= start || s <= end;
  });
}

/** Lap counting: crossing the line counts only after the halfway checkpoint. */
function updateLap(game, car) {
  const track = game.track;
  const prevS = car.prevS ?? car.trackS;
  const ds = wrapS(track, car.trackS - prevS);
  const forward = ds < track.length / 2 ? ds : ds - track.length;
  car.progress += forward;
  car.prevS = car.trackS;
  const half = track.halfS;
  if (!car.passedHalf && car.trackS > half * 0.6 && car.trackS < half * 1.4) car.passedHalf = true;
  // Crossed the start line going forward after the checkpoint: a lap is done.
  if (prevS > track.length - 200 && car.trackS < 200 && car.passedHalf) {
    car.passedHalf = false;
    const lapTime = game.raceTime - car.lapStart;
    if (car.lap > 0 && (car.bestLap === 0 || lapTime < car.bestLap)) car.bestLap = lapTime;
    car.lapStart = game.raceTime;
    car.lap += 1;
    if (car.lap > TOTAL_LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = game.raceTime;
    }
  }
}

/** Rank the field by total progress: laps plus distance along the lap. */
function updatePositions(game) {
  const order = [...game.cars].sort((a, b) => {
    const pa = (a.finished ? 1e9 - (a.finishTime || 0) : 0) + a.progress;
    const pb = (b.finished ? 1e9 - (b.finishTime || 0) : 0) + b.progress;
    return pb - pa;
  });
  game.playerPosition = order.indexOf(game.player) + 1;
}

/**
 * Screenshot presets, driven by ?shot=start|play|end in the page URL.
 * Each one leaves the game in a fixed, readable state for a still image.
 */
export function applyShotPreset(game, shot) {
  game.shot = shot;
  if (shot === 'start') {
    game.state = 'menu';
    game.camera.x = 1300;
    game.camera.y = 850;
    game.camera.zoom = 0.82;
    return;
  }
  if (shot === 'play') {
    // Lap 2, the pack bunched at the Karang Hairpin, flat out in the drift.
    startRace(game);
    game.state = 'racing';
    game.countdownGo = true;
    const hairpinS = game.track.brakingZones[0].apexS;
    // The player sits mid-pack for the shot: third into the hairpin.
    const packOrder = [1, 2, 0, 3, 4, 5];
    packOrder.forEach((carIdx, place) => {
      const car = game.cars[carIdx];
      const s = hairpinS - 320 + place * 70;
      const p = pointAtS(game.track, s);
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      const side = place % 2 === 0 ? -30 : 30;
      car.x = p.x + nx * side;
      car.y = p.y + ny * side;
      car.angle = p.angle;
      car.trackS = s;
      car.trackIndex = p.index;
      car.lap = 2;
      car.lapStart = 15.6;
      car.bestLap = 15.2 + place * 0.3;
      car.progress = trackLength(game) + s;
      car.prevS = s;
      car.passedHalf = true;
      const speed = 430 + (5 - place) * 12;
      car.vx = Math.cos(p.angle) * speed;
      car.vy = Math.sin(p.angle) * speed;
      car.speed = speed;
    });
    game.raceTime = 31.4;
    game.playerPosition = 3;
    // Simulate a few seconds so tire marks and smoke are already on the road.
    // The pack runs hot into the hairpin (pace 1.15, braking late) so the drift reads.
    const savedPace = game.drivers.map((d) => (d ? d.pace : 0));
    const savedBrake = game.drivers.map((d) => (d ? d.brakeLate : 0));
    game.drivers.forEach((d) => {
      if (d) {
        d.pace = 1.15;
        d.brakeLate = 1.3;
      }
    });
    for (let i = 0; i < 200; i++) {
      for (let j = 0; j < game.cars.length; j++) {
        const car = game.cars[j];
        const input = car.def.player
          ? driveAutoPilot(car, game.track, game.time, 1.15, 1.3)
          : driveAi(game.drivers[j], car, game.track, game.player.progress, 1 / 60, game.time);
        const events = stepCar(car, input, game.track, 1 / 60);
        if (events.drift) {
          addTireMarks(game.particles, car);
          addSmoke(game.particles, car, game.rng);
        }
        updateLap(game, car);
      }
      stepParticles(game.particles, 1 / 60);
      game.time += 1 / 60;
    }
    game.drivers.forEach((d, j) => {
      if (d) {
        d.pace = savedPace[j];
        d.brakeLate = savedBrake[j];
      }
    });
    updatePositions(game);
    updateCamera(game.camera, game.player, 1280, 720);
    game.camera.x = game.player.x + Math.cos(game.player.angle) * 90;
    game.camera.y = game.player.y + Math.sin(game.player.angle) * 90;
    return;
  }
  if (shot === 'end') {
    // Finished race: the player takes the win after a last-lap fight, results up.
    startRace(game);
    game.state = 'finished';
    game.raceTime = 50.5;
    const order = [1, 0, 2, 3, 4, 5];
    game.results = order.map((idx) => game.cars[idx]);
    game.cars.forEach((car, i) => {
      car.finished = true;
      car.finishTime = 46.1 + i * 0.8 + (car.def.player ? -0.9 : 0);
      car.bestLap = 14.9 + i * 0.3;
      car.lap = 4;
    });
    game.results.sort((a, b) => a.finishTime - b.finishTime);
    game.playerPosition = game.results.indexOf(game.player) + 1;
    // Park the cars just past the finish line for the backdrop.
    game.cars.forEach((car, i) => {
      const s = 120 + i * 60;
      const p = pointAtS(game.track, s);
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      car.x = p.x + nx * (i % 2 === 0 ? -30 : 30);
      car.y = p.y + ny * (i % 2 === 0 ? -30 : 30);
      car.angle = p.angle;
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
    });
    updateCamera(game.camera, game.player, 1280, 720);
    game.camera.x = game.player.x;
    game.camera.y = game.player.y;
  }
}

function trackLength(game) {
  return game.track.length;
}
