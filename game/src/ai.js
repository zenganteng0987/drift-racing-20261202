// The five rivals. One job: drive the racing line like a driver, not a train —
// each with its own line, braking point and pace, and a gentle rubber band
// that keeps the field close for the whole race without ever gifting a win.

import { clamp } from './rng.js';
import { pointAtS, maxCurveAhead, wrapS } from './track.js';
import { steerToward } from './car.js';

/** A rival's character: racing-line offset, pace and how late it brakes. */
export function makeDriver(def, rng, index) {
  return {
    def,
    lineOffset: (rng() - 0.5) * 64,
    pace: 0.93 + rng() * 0.06,
    brakeLate: 0.85 + rng() * 0.25,
    wobble: rng() * Math.PI * 2,
    targetSpeed: 0,
    index,
  };
}

function cornerSpeed(curve) {
  // curve is radians turned per px of arc; tighter corner, slower target.
  if (curve < 0.0012) return 540;
  if (curve < 0.0022) return 450;
  if (curve < 0.0035) return 360;
  if (curve < 0.005) return 270;
  return 200;
}

/**
 * What this rival does this step: throttle, brake and steering.
 * `playerProgress` is the player's total race progress, for the rubber band.
 */
export function driveAi(driver, car, track, playerProgress, dt, time) {
  const ahead = 420;
  const curve = maxCurveAhead(track, car.trackS, ahead);
  let target = cornerSpeed(curve) * driver.pace;

  // Rubber band: a rival far ahead eases off, one far behind pushes a little,
  // so the field stays close without deciding the race for anyone.
  const gap = playerProgress - car.progress;
  if (gap > 500) target *= 1.04;
  else if (gap < -900) target *= 0.94;

  // Look ahead along the racing line, with a human wobble, and steer at it.
  // The look-ahead is short, so the car steers firmly into each corner —
  // hard enough to slide when it arrives too fast.
  const lookS = wrapS(track, car.trackS + 90 + car.speed * 0.18);
  const look = pointAtS(track, lookS);
  const nx = Math.cos(look.angle + Math.PI / 2);
  const ny = Math.sin(look.angle + Math.PI / 2);
  const wobble = Math.sin(time * 0.7 + driver.wobble) * 8;
  const tx = look.x + nx * (driver.lineOffset + wobble);
  const ty = look.y + ny * (driver.lineOffset + wobble);
  const targetAngle = Math.atan2(ty - car.y, tx - car.x);
  const steer = steerToward(car, targetAngle, 1);

  // Brake before a corner the line says is too fast; brake late, slide wide.
  const speed = Math.hypot(car.vx, car.vy);
  const braking = speed > target * driver.brakeLate + 20;
  driver.targetSpeed = target;
  return {
    throttle: braking ? 0 : clamp((target - speed) / 180 + 0.55, 0, 1),
    brake: braking ? 1 : 0,
    steer,
  };
}

/** Autopilot for the player's car in screenshot mode: drives like a mid-field rival. */
export function driveAutoPilot(car, track, time, pace = 0.97, brakeLate = 1) {
  const fake = { pace, lineOffset: 10, brakeLate, wobble: 0.4, targetSpeed: 0, index: 99 };
  return driveAi(fake, car, track, car.progress, time, time);
}
