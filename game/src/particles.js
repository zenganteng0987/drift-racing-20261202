// Tire marks, smoke, sparks and speed lines. One job: make speed and drift
// visible in the frame, with no sound needed to read them.

import { clamp } from './rng.js';

const MAX_MARKS = 700;
const MAX_PUFFS = 110;

/** A fresh particle world: fading tire marks on the asphalt and drifting smoke. */
export function makeParticles() {
  return { marks: [], puffs: [], sparks: [] };
}

function rearWheelPositions(car) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fx * 16;
  const ry = -fy * 16;
  const px = -fy * 9;
  const py = fx * 9;
  return [
    { x: car.x + rx + px, y: car.y + ry + py },
    { x: car.x + rx - px, y: car.y + ry - py },
  ];
}

/** Leave two dark tire marks where a drifting car slides. */
export function addTireMarks(world, car) {
  for (const w of rearWheelPositions(car)) {
    world.marks.push({ x: w.x, y: w.y, angle: car.angle, life: 1 });
    if (world.marks.length > MAX_MARKS) world.marks.shift();
  }
}

/** A puff of grey smoke at a drifting rear wheel. */
export function addSmoke(world, car, rng) {
  for (const w of rearWheelPositions(car)) {
    if (rng() < 0.6) {
      world.puffs.push({
        x: w.x + (rng() - 0.5) * 10,
        y: w.y + (rng() - 0.5) * 10,
        vx: (rng() - 0.5) * 30,
        vy: (rng() - 0.5) * 30,
        size: 5 + rng() * 6,
        life: 1,
      });
    }
  }
  if (world.puffs.length > MAX_PUFFS) world.puffs.splice(0, world.puffs.length - MAX_PUFFS);
}

/** Orange sparks where two cars touch. */
export function addSparks(world, x, y, rng) {
  for (let i = 0; i < 8; i++) {
    const a = rng() * Math.PI * 2;
    const sp = 120 + rng() * 180;
    world.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1 });
  }
}

/** Age every particle one step. */
export function stepParticles(world, dt) {
  for (const m of world.marks) m.life -= dt * 0.08;
  world.marks = world.marks.filter((m) => m.life > 0);
  for (const p of world.puffs) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.size += 16 * dt;
    p.life -= dt * 1.4;
  }
  world.puffs = world.puffs.filter((p) => p.life > 0);
  for (const s of world.sparks) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= 1 - 3 * dt;
    s.vy *= 1 - 3 * dt;
    s.life -= dt * 2.6;
  }
  world.sparks = world.sparks.filter((s) => s.life > 0);
}

/** Draw marks and puffs in world space (called inside the camera transform). */
export function drawParticles(ctx, world) {
  for (const m of world.marks) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);
    ctx.globalAlpha = clamp(m.life, 0, 1) * 0.5;
    ctx.fillStyle = '#14100c';
    ctx.fillRect(-7, -2.5, 14, 5);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  for (const p of world.puffs) {
    ctx.globalAlpha = clamp(p.life, 0, 1) * 0.28;
    ctx.fillStyle = '#d8d8d2';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of world.sparks) {
    ctx.globalAlpha = clamp(s.life, 0, 1);
    ctx.fillStyle = '#ffb020';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Speed lines at the screen edges when the player is flat out. */
export function drawSpeedLines(ctx, width, height, speed, rng) {
  if (speed < 430) return;
  const strength = clamp((speed - 430) / 210, 0, 1);
  const count = Math.floor(6 + strength * 14);
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${0.10 + strength * 0.16})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < count; i++) {
    const side = rng();
    const y = rng() * height;
    const x = side < 0.5 ? rng() * 90 : width - rng() * 90;
    const len = 30 + rng() * 70 * strength;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (side < 0.5 ? -len : len), y);
    ctx.stroke();
  }
  ctx.restore();
}
