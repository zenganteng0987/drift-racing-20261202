// Everything the player sees. One job: draw the world, the cars, the HUD,
// the menus and the results — so one screenshot shows a complete racing game.
//
// The HUD stays in a top strip and a corner minimap, never over the road.
// The camera follows the player with a little look-ahead, so speed reads in
// the frame: the world slides past, the car stays centred.

import { clamp } from './rng.js';
import { TRACK_WIDTH, TRACK_HALF, pointAtS } from './track.js';
import { CAR_LENGTH, CAR_WIDTH, speedKmh } from './car.js';
import { drawParticles, drawSpeedLines } from './particles.js';

const ASPHALT = '#3a3f46';
const GRASS = '#1f5c33';
const GRASS_DARK = '#1a4d2b';
const KERB_RED = '#d23b2e';
const KERB_WHITE = '#f2f2e8';

/** The camera: where it looks and how far it is zoomed out. */
export function makeCamera() {
  return { x: 1300, y: 850, zoom: 0.82 };
}

/** Follow the player, looking a little way down the road ahead. */
export function updateCamera(camera, player, width, height) {
  const look = 90;
  const tx = player.x + Math.cos(player.angle) * look;
  const ty = player.y + Math.sin(player.angle) * look;
  camera.x += (tx - camera.x) * 0.12;
  camera.y += (ty - camera.y) * 0.12;
  camera.zoom = 0.68;
  void width;
  void height;
}

/** One full frame: world in camera space, then HUD in screen space. */
export function drawFrame(ctx, game, width, height) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = GRASS;
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(game.camera.zoom, game.camera.zoom);
  ctx.translate(-game.camera.x, -game.camera.y);
  drawGrassDecor(ctx, game);
  drawTrack(ctx, game.track);
  drawParticles(ctx, game.particles);
  const ordered = [...game.cars].sort((a, b) => a.y - b.y);
  for (const car of ordered) drawCar(ctx, car, car === game.player);
  ctx.restore();
  drawSpeedLines(ctx, width, height, game.player.speed, game.rng);
  if (game.state === 'menu') drawMenu(ctx, game, width, height);
  else {
    drawHud(ctx, game, width, height);
    if (game.state === 'countdown') drawCountdown(ctx, game, width, height);
    if (game.state === 'finished') drawResults(ctx, game, width, height);
  }
}

/** Grass texture: darker patches and trees, fixed per race from the seed. */
function drawGrassDecor(ctx, game) {
  ctx.fillStyle = GRASS_DARK;
  for (const patch of game.decor.patches) {
    ctx.beginPath();
    ctx.arc(patch.x, patch.y, patch.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const tree of game.decor.trees) {
    ctx.fillStyle = '#0e3a1e';
    ctx.beginPath();
    ctx.arc(tree.x + 4, tree.y + 5, tree.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f8f4e';
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#57b877';
    ctx.beginPath();
    ctx.arc(tree.x - tree.r * 0.25, tree.y - tree.r * 0.25, tree.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  // The harbour: a blue bay in the middle of the loop, where no road runs.
  ctx.fillStyle = '#1d6f8f';
  ctx.beginPath();
  ctx.ellipse(1300, 850, 210, 150, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b8ab0';
  ctx.beginPath();
  ctx.ellipse(1280, 830, 170, 115, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8f4f8';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KARANG BAY', 1300, 856);
}

/** The road: white edge, asphalt, dashed centre, kerbs, brake chevrons, finish line. */
function drawTrack(ctx, track) {
  const pts = track.points;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  path();
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = TRACK_WIDTH + 10;
  ctx.stroke();
  path();
  ctx.strokeStyle = ASPHALT;
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke();
  // Centre dashes.
  ctx.save();
  path();
  ctx.strokeStyle = 'rgba(255,210,62,0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.restore();
  // Kerbs on the tight corners: alternating red and white blocks on both edges.
  for (let i = 0; i < pts.length; i += 2) {
    const p = pts[i];
    if (p.curve < 0.0026) continue;
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    const block = Math.floor(i / 2) % 2 === 0 ? KERB_RED : KERB_WHITE;
    ctx.fillStyle = block;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(p.x + nx * side * (TRACK_HALF + 2), p.y + ny * side * (TRACK_HALF + 2));
      ctx.rotate(p.angle);
      ctx.fillRect(-7, -5, 14, 10);
      ctx.restore();
    }
  }
  // Braking zones: amber chevrons and BRAKE painted on the road.
  for (const zone of track.brakingZones) {
    for (let d = 0; d < 3; d++) {
      const p = pointAtS(track, zone.zoneStartS + 40 + d * 70);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = d === 2 ? '#ff5a3c' : '#ffb020';
      ctx.beginPath();
      ctx.moveTo(26, -34);
      ctx.lineTo(-6, 0);
      ctx.lineTo(26, 34);
      ctx.lineTo(8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    const label = pointAtS(track, zone.zoneStartS - 30);
    ctx.save();
    ctx.translate(label.x, label.y);
    ctx.rotate(label.angle);
    ctx.fillStyle = '#ffb020';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BRAKE', 0, 10);
    ctx.restore();
  }
  drawFinishLine(ctx, track);
  drawGridSlots(ctx, track);
}

/** The checkered finish line across the road at the start. */
function drawFinishLine(ctx, track) {
  const p = track.points[0];
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  const fx = Math.cos(p.angle);
  const fy = Math.sin(p.angle);
  const cell = TRACK_WIDTH / 8;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#ffffff';
      const cx = p.x + nx * (-TRACK_HALF + col * cell) + fx * (row * 14 - 14);
      const cy = p.y + ny * (-TRACK_HALF + col * cell) + fy * (row * 14 - 14);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(p.angle);
      ctx.fillRect(-cell / 2, -7, cell, 14);
      ctx.restore();
    }
  }
}

/** White grid boxes where the six cars line up. */
function drawGridSlots(ctx, track) {
  for (let slot = 0; slot < 6; slot++) {
    const back = 70 + slot * 58;
    const side = slot % 2 === 0 ? -34 : 34;
    const p = track.points[0];
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    const x = p.x - Math.cos(p.angle) * back + nx * side;
    const y = p.y - Math.sin(p.angle) * back + ny * side;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.angle);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(-24, -13, 48, 26);
    ctx.restore();
  }
}

/** One car, drawn from above: silhouette by body type, number, player ring. */
export function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(4, 6, CAR_LENGTH / 2, CAR_WIDTH / 2, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  const def = car.def;
  const len = def.body === 'sedan' ? CAR_LENGTH + 6 : def.body === 'hatch' ? CAR_LENGTH - 8 : CAR_LENGTH;
  const wid = def.body === 'hatch' ? CAR_WIDTH + 2 : CAR_WIDTH;
  // Wheels.
  ctx.fillStyle = '#141414';
  for (const [wx, wy] of [[-len / 2 + 8, -wid / 2 - 2], [len / 2 - 8, -wid / 2 - 2], [-len / 2 + 8, wid / 2 - 2], [len / 2 - 8, wid / 2 - 2]]) {
    ctx.fillRect(wx, wy, 12, 6);
  }
  // Body: silhouette differs by type.
  ctx.fillStyle = def.color;
  roundRect(ctx, -len / 2, -wid / 2, len, wid, def.body === 'hatch' ? 10 : 6);
  ctx.fill();
  if (def.body === 'coupe') {
    // Rear wing.
    ctx.fillStyle = '#222222';
    ctx.fillRect(-len / 2 - 2, -wid / 2 - 2, 5, wid + 4);
  }
  if (def.body === 'sedan') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(len / 2 - 14, -wid / 2 + 3, 10, wid - 6);
  }
  // Windshield and roof.
  ctx.fillStyle = '#1c2733';
  roundRect(ctx, -2, -wid / 2 + 4, 12, wid - 8, 3);
  ctx.fill();
  ctx.fillStyle = def.roof;
  const roofLen = def.body === 'hatch' ? 20 : 14;
  roundRect(ctx, -roofLen - 2, -wid / 2 + 5, roofLen, wid - 10, 4);
  ctx.fill();
  // Number on the roof.
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(def.number), -roofLen / 2 - 2, 0);
  ctx.restore();
  if (isPlayer) {
    ctx.save();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(car.x, car.y, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOU', car.x, car.y - 44);
    ctx.restore();
  } else {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(def.name, car.x, car.y - 34);
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Format seconds as M:SS.t */
export function formatTime(seconds) {
  if (!seconds || !isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

/** The HUD strip: lap, position, speed, time — and the minimap in the corner. */
function drawHud(ctx, game, width, height) {
  const player = game.player;
  ctx.save();
  ctx.fillStyle = 'rgba(8, 20, 14, 0.82)';
  ctx.fillRect(0, 0, width, 66);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(0, 66, width, 3);
  ctx.textBaseline = 'middle';
  // Lap.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAP', 24, 22);
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText(`${Math.min(player.lap, 3)}/3`, 24, 48);
  // Position.
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillStyle = '#9fd8b4';
  ctx.fillText('POSITION', width / 2 - 170, 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText(`P${game.playerPosition}/6`, width / 2 - 170, 48);
  // Race time.
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillStyle = '#9fd8b4';
  ctx.fillText('TIME', width / 2, 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText(formatTime(game.raceTime), width / 2, 48);
  // Best lap.
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillStyle = '#9fd8b4';
  ctx.fillText('BEST LAP', width / 2 + 170, 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText(formatTime(player.bestLap), width / 2 + 170, 48);
  // Speed, big on the right.
  ctx.textAlign = 'right';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillStyle = '#9fd8b4';
  ctx.fillText('SPEED', width - 24, 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText(`${speedKmh(player)}`, width - 110, 48);
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillStyle = '#9fd8b4';
  ctx.fillText('km/h', width - 24, 48);
  ctx.restore();
  // Brake warning above the road when the hairpin is coming.
  if (game.state === 'racing' && game.playerInBrakeZone && player.speed > 300) {
    const blink = Math.floor(game.time * 6) % 2 === 0;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillStyle = blink ? '#ffb020' : '#ff5a3c';
    ctx.fillText('BRAKE!  HAIRPIN AHEAD', width / 2, 108);
    ctx.restore();
  }
  if (player.offTrack && game.state === 'racing') {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillStyle = '#ff8a7a';
    ctx.fillText('OFF TRACK — BACK ON THE ROAD!', width / 2, 140);
    ctx.restore();
  }
  drawMinimap(ctx, game, width, height);
}

/** Corner minimap: the whole circuit, every car a dot, you the big yellow one. */
function drawMinimap(ctx, game, width, height) {
  const mw = 230;
  const mh = 165;
  const x0 = width - mw - 18;
  const y0 = height - mh - 18;
  const pts = game.track.points;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const scale = Math.min((mw - 24) / (maxX - minX), (mh - 24) / (maxY - minY));
  const ox = x0 + 12 + ((mw - 24) - (maxX - minX) * scale) / 2;
  const oy = y0 + 12 + ((mh - 24) - (maxY - minY) * scale) / 2;
  const map = (x, y) => [ox + (x - minX) * scale, oy + (y - minY) * scale];
  ctx.save();
  ctx.fillStyle = 'rgba(8, 20, 14, 0.82)';
  roundRect(ctx, x0, y0, mw, mh, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#9fd8b4';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('KARANG BAY CIRCUIT', x0 + 10, y0 + 16);
  ctx.beginPath();
  const [sx, sy] = map(pts[0].x, pts[0].y);
  ctx.moveTo(sx, sy);
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = map(pts[i].x, pts[i].y);
    ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = '#8a929c';
  ctx.lineWidth = 5;
  ctx.stroke();
  // Finish line tick.
  const [fx, fy] = map(pts[0].x, pts[0].y);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(fx - 3, fy - 3, 6, 6);
  for (const car of game.cars) {
    const [cx, cy] = map(car.x, car.y);
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(cx, cy, car === game.player ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car === game.player) {
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Start lights: three red lamps, then green on GO. */
function drawCountdown(ctx, game, width, height) {
  const lights = game.countdownLights;
  const cx = width / 2;
  const cy = 190;
  ctx.save();
  ctx.fillStyle = 'rgba(8, 20, 14, 0.85)';
  roundRect(ctx, cx - 120, cy - 44, 240, 88, 12);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const on = lights > i;
    ctx.fillStyle = on ? '#ff2e1f' : '#3a1512';
    ctx.beginPath();
    ctx.arc(cx - 70 + i * 70, cy, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (game.countdownGo) {
    ctx.fillStyle = '#22c55e';
    ctx.font = 'bold 54px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GO!', cx, cy + 120);
  }
  ctx.restore();
}

/** Title screen: the circuit itself behind the title, rules, controls, START. */
function drawMenu(ctx, game, width, height) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 18, 12, 0.72)';
  ctx.fillRect(0, 0, width, height);
  // The circuit, drawn small so its shape reads at a glance.
  const pts = game.track.points;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const tw = 560;
  const th = 380;
  const tx0 = (width - tw) / 2;
  const ty0 = 118;
  const scale = Math.min(tw / (maxX - minX), th / (maxY - minY));
  const ox = tx0 + (tw - (maxX - minX) * scale) / 2;
  const oy = ty0 + (th - (maxY - minY) * scale) / 2;
  const map = (x, y) => [ox + (x - minX) * scale, oy + (y - minY) * scale];
  ctx.beginPath();
  const [sx, sy] = map(pts[0].x, pts[0].y);
  ctx.moveTo(sx, sy);
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = map(pts[i].x, pts[i].y);
    ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = '#8a929c';
  ctx.lineWidth = 22;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 12]);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const car of game.cars) {
    const [cx, cy] = map(car.x, car.y);
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 58px Arial, sans-serif';
  ctx.fillText('HARBOR DRIFT GP', width / 2, 78);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('Karang Bay Circuit  •  3 laps  •  6 cars  •  one winner', width / 2, 528);
  ctx.font = '18px Arial, sans-serif';
  ctx.fillStyle = '#cfe8d6';
  ctx.fillText('Brake early for the Karang Hairpin — late braking slides wide and slow.', width / 2, 560);
  ctx.fillText('Steer hard at speed to drift. Drift keeps momentum, but scrubs speed.', width / 2, 586);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText('DRIVE  ↑ / W accelerate    ↓ / S brake    ← → / A D steer    R restart    M mute', width / 2, 622);
  const btn = game.menuButton;
  ctx.fillStyle = '#ff5a3c';
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('START RACE', width / 2, btn.y + btn.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  ctx.restore();
}

/** Results: the standings after the finish line, with times and best laps. */
function drawResults(ctx, game, width, height) {
  const panelW = 620;
  const panelH = 420;
  const x0 = (width - panelW) / 2;
  const y0 = (height - panelH) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 18, 12, 0.88)';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#0e2a1c';
  roundRect(ctx, x0, y0, panelW, panelH, 16);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Checkered banner.
  for (let i = 0; i < 20; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#111111' : '#ffffff';
    ctx.fillRect(x0 + 16 + i * ((panelW - 32) / 20), y0 + 14, (panelW - 32) / 20, 18);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.fillText('RACE COMPLETE', width / 2, y0 + 84);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px Arial, sans-serif';
  const winner = game.results[0];
  ctx.fillText(winner ? `${winner.def.name} wins the Karang Bay Circuit!` : '', width / 2, y0 + 116);
  // Standings table.
  const rows = game.results;
  const rowY = y0 + 150;
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fd8b4';
  ctx.fillText('POS', x0 + 30, rowY);
  ctx.fillText('CAR', x0 + 100, rowY);
  ctx.fillText('DRIVER', x0 + 190, rowY);
  ctx.fillText('TOTAL', x0 + 360, rowY);
  ctx.fillText('BEST LAP', x0 + 470, rowY);
  rows.forEach((car, i) => {
    const y = rowY + 30 + i * 32;
    const isPlayer = car === game.player;
    if (isPlayer) {
      ctx.fillStyle = 'rgba(255,210,62,0.16)';
      ctx.fillRect(x0 + 14, y - 20, panelW - 28, 30);
    }
    ctx.fillStyle = isPlayer ? '#ffd23e' : '#ffffff';
    ctx.font = 'bold 19px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`P${i + 1}`, x0 + 30, y);
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(x0 + 116, y - 6, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(car.def.number), x0 + 116, y - 2);
    ctx.fillStyle = isPlayer ? '#ffd23e' : '#ffffff';
    ctx.font = 'bold 19px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(car.def.name, x0 + 190, y);
    ctx.font = '18px Arial, sans-serif';
    ctx.fillText(formatTime(car.finishTime || game.raceTime), x0 + 360, y);
    ctx.fillText(formatTime(car.bestLap), x0 + 470, y);
  });
  ctx.fillStyle = '#cfe8d6';
  ctx.font = '18px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press R or click to race again', width / 2, y0 + panelH - 22);
  ctx.restore();
}
