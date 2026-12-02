// Karang Bay Circuit: the track itself. One job: define the racing line,
// sample it, and answer "where on the track is this point?" for cars, laps and AI.
//
// The circuit is an original star-shaped loop: twelve control points around a
// centre, each at its own radius, so the loop never crosses itself. The tight
// inner bite at 60 degrees is the Karang Hairpin; the dip at 210 degrees is
// the S of Teluk; the bulge at 270 degrees is the long harbour straight.

import { clamp } from './rng.js';

export const TRACK_WIDTH = 150;
export const TRACK_HALF = TRACK_WIDTH / 2;
export const CENTER_X = 1300;
export const CENTER_Y = 850;
export const SAMPLES_PER_SEGMENT = 24;

// [degrees around the centre, radius in px] — the shape you remember.
const CONTROL_POINTS = [
  [0, 780], [30, 700], [60, 520], [90, 620], [120, 800], [150, 760],
  [180, 640], [210, 540], [240, 700], [270, 820], [300, 780], [330, 720],
];

function controlPoint(index) {
  const [degrees, radius] = CONTROL_POINTS[((index % CONTROL_POINTS.length) + CONTROL_POINTS.length) % CONTROL_POINTS.length];
  const angle = (degrees * Math.PI) / 180;
  return { x: CENTER_X + Math.cos(angle) * radius, y: CENTER_Y + Math.sin(angle) * radius };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/** Build the sampled circuit. Returns the track object every other file uses. */
export function buildTrack() {
  const points = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i++) {
    const p0 = controlPoint(i - 1);
    const p1 = controlPoint(i);
    const p2 = controlPoint(i + 1);
    const p3 = controlPoint(i + 2);
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      const p = catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT);
      points.push({ x: p.x, y: p.y, angle: 0, s: 0, curve: 0 });
    }
  }
  const count = points.length;
  // Tangent angle and arc length per sample.
  let length = 0;
  for (let i = 0; i < count; i++) {
    const a = points[i];
    const b = points[(i + 1) % count];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  // Curvature: how sharply the tangent turns, per metre of arc.
  for (let i = 0; i < count; i++) {
    const prev = points[(i - 1 + count) % count];
    const next = points[(i + 1) % count];
    let turn = next.angle - prev.angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn <= -Math.PI) turn += Math.PI * 2;
    const ds = Math.max(1, (next.s - prev.s + length) % length || 1);
    points[i].curve = Math.abs(turn) / ds;
  }
  const track = { points, length, count, width: TRACK_WIDTH, startS: 0, halfS: length / 2, brakingZones: [] };
  track.brakingZones = findBrakingZones(track);
  return track;
}

/** The two braking zones: the arc before each of the two tightest corners. */
function findBrakingZones(track) {
  const apexes = [];
  // The Karang Hairpin lives near control point 60 deg (samples 48-72);
  // the Teluk S near 210 deg (samples 168-192). Take the sharpest sample in each.
  const windows = [
    [SAMPLES_PER_SEGMENT * 2, SAMPLES_PER_SEGMENT * 3],
    [SAMPLES_PER_SEGMENT * 7, SAMPLES_PER_SEGMENT * 8],
  ];
  for (const [from, to] of windows) {
    let best = from;
    for (let i = from; i <= to; i++) {
      if (track.points[i % track.count].curve > track.points[best % track.count].curve) best = i;
    }
    const apex = track.points[best % track.count];
    apexes.push({ apexS: apex.s, zoneStartS: (apex.s - 300 + track.length) % track.length, zoneEndS: apex.s });
  }
  return apexes;
}

/** Wrap an arc-length position into [0, length). */
export function wrapS(track, s) {
  let v = s % track.length;
  if (v < 0) v += track.length;
  return v;
}

/** The centreline point (with tangent angle) at arc length s. */
export function pointAtS(track, s) {
  const wrapped = wrapS(track, s);
  const pts = track.points;
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (pts[mid].s <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const a = pts[lo];
  const b = pts[(lo + 1) % pts.length];
  const segLen = (b.s - a.s + track.length) % track.length || 1;
  const t = clamp((wrapped - a.s) / segLen, 0, 1);
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: a.angle,
    index: lo,
  };
}

/**
 * Where a car is relative to the track: nearest sample index, arc length,
 * signed lateral offset (positive = left of travel) and distance from centreline.
 * `hint` is the car's last known sample index, so the search stays local and
 * never jumps across the loop where two parts run near each other.
 */
export function nearestOnTrack(track, x, y, hint) {
  const pts = track.points;
  const count = pts.length;
  const search = (from, to) => {
    let best = -1;
    let bestD2 = Infinity;
    for (let i = from; i <= to; i++) {
      const p = pts[((i % count) + count) % count];
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = ((i % count) + count) % count;
      }
    }
    return { index: best, d2: bestD2 };
  };
  let found = search(hint - 48, hint + 48);
  if (found.d2 > TRACK_HALF * TRACK_HALF * 4) found = search(0, count - 1);
  const p = pts[found.index];
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  const lateral = (x - p.x) * nx + (y - p.y) * ny;
  return { index: found.index, s: p.s, lateral, dist: Math.sqrt(found.d2) };
}

/** Is arc position s inside the braking zone that ends at apexS? */
export function inBrakingZone(track, s) {
  for (const zone of track.brakingZones) {
    const start = zone.zoneStartS;
    const end = zone.zoneEndS;
    if (start <= end ? s >= start && s <= end : s >= start || s <= end) return zone;
  }
  return null;
}

/** The sharpest curvature in the next `ahead` px of track from s. */
export function maxCurveAhead(track, s, ahead) {
  const step = 20;
  let worst = 0;
  for (let d = 0; d <= ahead; d += step) {
    const p = pointAtS(track, s + d);
    worst = Math.max(worst, track.points[p.index].curve);
  }
  return worst;
}
