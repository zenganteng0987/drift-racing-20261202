// One racing car: position, heading, speed and the feel of driving it.
// One job: arcade physics — accelerate, brake, steer, drift, and stay on the road.
//
// Braking early pays: inside a braking zone the car grips harder, so a driver
// who slows before the hairpin carries more speed out of it than one who
// slides in late. Drifting keeps momentum but scrubs speed and leaves marks.

import { clamp, wrapAngle } from './rng.js';
import { TRACK_HALF, nearestOnTrack, inBrakingZone } from './track.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

// Six cars, told apart by silhouette and colour. The player is always #7, coral.
export const CAR_DEFS = [
  { number: 7, name: 'YOU', color: '#ff5a3c', roof: '#ffd23e', body: 'coupe', player: true },
  { number: 12, name: 'MARA', color: '#2e86ff', roof: '#bfe3ff', body: 'hatch', player: false },
  { number: 23, name: 'BIMO', color: '#22c55e', roof: '#d1fae0', body: 'coupe', player: false },
  { number: 31, name: 'SARI', color: '#f5c542', roof: '#fff3c4', body: 'sedan', player: false },
  { number: 44, name: 'DEWA', color: '#a855f7', roof: '#e9d5ff', body: 'hatch', player: false },
  { number: 58, name: 'RINI', color: '#f472b6', roof: '#ffe4f1', body: 'sedan', player: false },
];

/** A fresh car on the grid: gridSlot 0 is pole, the rest line up behind. */
export function makeCar(def, track, gridSlot) {
  const back = 70 + gridSlot * 58;
  const side = gridSlot % 2 === 0 ? -34 : 34;
  const start = track.points[0];
  const nx = Math.cos(start.angle + Math.PI / 2);
  const ny = Math.sin(start.angle + Math.PI / 2);
  return {
    def,
    x: start.x - Math.cos(start.angle) * back + nx * side,
    y: start.y - Math.sin(start.angle) * back + ny * side,
    angle: start.angle,
    vx: 0,
    vy: 0,
    speed: 0,
    trackIndex: 0,
    trackS: 0,
    lateral: side,
    lap: 1,
    progress: 0,
    passedHalf: false,
    finished: false,
    finishTime: 0,
    bestLap: 0,
    lapStart: 0,
    drifting: false,
    offTrack: false,
    brakeHeld: false,
    steer: 0,
    throttle: 0,
    skid: 0,
  };
}

/**
 * Drive one step. `input` is { throttle 0..1, brake 0..1, steer -1..1 }.
 * Returns driving events the game turns into marks, smoke and sound.
 */
export function stepCar(car, input, track, dt) {
  const events = { drift: false, skid: false, scrape: false };
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const speedAlong = car.vx * forwardX + car.vy * forwardY;
  const speedSide = car.vx * -forwardY + car.vy * forwardX;
  const speed = Math.hypot(car.vx, car.vy);

  const zone = inBrakingZone(track, car.trackS);
  const brakingEarly = input.brake > 0 && zone !== null;
  const grip = car.offTrack ? 2.2 : brakingEarly ? 7.5 : 5.2;

  // Steering: sharper when slow, calmer flat-out; drifting loosens the rear.
  const steerAuthority = clamp(1 - speed / 900, 0.35, 1);
  const wantDrift = Math.abs(input.steer) > 0.55 && speed > 240;
  car.drifting = wantDrift;
  const turnRate = input.steer * 2.6 * steerAuthority * (wantDrift ? 1.25 : 1);
  car.angle += turnRate * dt * (speedAlong >= 0 ? 1 : -1) * clamp(Math.abs(speedAlong) / 60, 0, 1);
  car.steer = input.steer;

  // Throttle and brake along the heading.
  const accel = car.offTrack ? 260 : 480;
  const topSpeed = car.offTrack ? 300 : 540;
  let along = speedAlong + input.throttle * accel * dt;
  along -= input.brake * 900 * dt;
  along -= along * 0.12 * dt; // drag
  if (along > topSpeed) along = topSpeed;
  if (along < -120) along = -120;

  // Lateral velocity decays with grip; drifting keeps some slide on purpose.
  let side = speedSide * Math.exp(-grip * dt);
  if (wantDrift) {
    side += input.steer * 260 * dt;
    along -= 55 * dt; // drift scrubs a little speed
    events.drift = true;
    car.skid = Math.min(1, car.skid + dt * 3);
  } else {
    car.skid = Math.max(0, car.skid - dt * 4);
  }
  if (Math.abs(side) > 200) events.skid = true;

  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  car.vx = nx * along + -ny * side;
  car.vy = ny * along + nx * side;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.throttle = input.throttle;
  car.brakeHeld = input.brake > 0;

  // Where are we on the track? Off the asphalt the car bogs down and rumbles.
  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.trackS = near.s;
  car.lateral = near.lateral;
  const wasOff = car.offTrack;
  car.offTrack = Math.abs(near.lateral) > TRACK_HALF + 6;
  if (car.offTrack && !wasOff) events.scrape = true;
  if (car.offTrack) {
    car.vx *= 1 - 0.9 * dt;
    car.vy *= 1 - 0.9 * dt;
  }
  // Soft wall: far outside the road the car is pushed back, losing speed.
  if (Math.abs(near.lateral) > TRACK_HALF + 46) {
    const push = Math.sign(near.lateral);
    const px = Math.cos(near.index >= 0 ? track.points[near.index].angle + Math.PI / 2 : 0);
    const py = Math.sin(track.points[near.index].angle + Math.PI / 2);
    car.x -= px * push * 90 * dt;
    car.y -= py * push * 90 * dt;
    car.vx *= 1 - 1.6 * dt;
    car.vy *= 1 - 1.6 * dt;
  }
  return events;
}

/** Push two overlapping cars apart so the field stays honest in contact. */
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 44;
  if (d >= min || d === 0) return false;
  const push = (min - d) / 2;
  const ux = dx / d;
  const uy = dy / d;
  a.x -= ux * push;
  a.y -= uy * push;
  b.x += ux * push;
  b.y += uy * push;
  const swap = 0.5;
  const avx = a.vx;
  const avy = a.vy;
  a.vx = a.vx * (1 - swap) + b.vx * swap;
  a.vy = a.vy * (1 - swap) + b.vy * swap;
  b.vx = b.vx * (1 - swap) + avx * swap;
  b.vy = b.vy * (1 - swap) + avy * swap;
  return true;
}

/** Speed in km/h for the readout: the car tops out near 320 km/h. */
export function speedKmh(car) {
  return Math.round(Math.abs(car.speed) * 0.5);
}

/** Keep a heading change small: used by AI steering. */
export function steerToward(car, targetAngle, maxSteer) {
  const diff = wrapAngle(targetAngle - car.angle);
  return clamp(diff * 3.0, -maxSteer, maxSteer);
}
