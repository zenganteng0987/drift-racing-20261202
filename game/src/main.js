// Harbor Drift GP — entry point. One job: size the canvas, run the loop,
// and hand each frame to the race and the renderer.
//
// URL presets for screenshots (no network, no extra files):
//   ?shot=start  title screen with the rules and controls
//   ?shot=play   lap 2, the pack drifting through the Karang Hairpin
//   ?shot=end    the results after the finish line
//   ?seed=7      fix the rivals and scenery (default 20261202)

import { makeGame, stepGame, applyShotPreset } from './game.js';
import { drawFrame } from './render.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 20261202) || 20261202;
const shot = params.get('shot');

const game = makeGame(canvas, seed);

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w, h };
}

let view = resizeCanvas();
window.addEventListener('resize', () => {
  view = resizeCanvas();
});

if (shot) {
  // A still image needs a fixed frame: lay the preset out, then draw it once.
  applyShotPreset(game, shot);
  view = resizeCanvas();
  drawFrame(ctx, game, view.w, view.h);
  announceStatus();
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    stepGame(game, dt);
    drawFrame(ctx, game, view.w, view.h);
    announceStatus();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function announceStatus() {
  if (!statusLine) return;
  const player = game.player;
  if (game.state === 'menu') statusLine.textContent = 'Harbor Drift GP. Press Enter to start the race.';
  else if (game.state === 'countdown') statusLine.textContent = 'Get ready. The lights are going out.';
  else if (game.state === 'racing') statusLine.textContent = `Lap ${Math.min(player.lap, 3)} of 3, position ${game.playerPosition} of 6.`;
  else if (game.state === 'finished') statusLine.textContent = 'Race complete. Press R to race again.';
}
