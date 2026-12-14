// Форма карты, высоты, линии, лагеря и точки интереса.
// Чистая математика без зависимостей от Three.js — используется и навигацией,
// и рендером, и игровой логикой.
import { clamp, smoothstep, fbm, dist2 } from '../core/utils.js';

export const MAP_HALF = 85;
export const PLAY_BOUND = 77;
export const RADIANT_BASE = { x: -58, z: 58 };
export const DIRE_BASE = { x: 58, z: -58 };
export const RADIANT_FOUNTAIN = { x: -70, z: 70 };
export const DIRE_FOUNTAIN = { x: 70, z: -70 };
export const ROSHAN_POS = { x: -36, z: -36 };
export const ROSHAN_RADIUS = 7.5;
export const RIVER_WIDTH = 12;

export const BASE_RADIUS = 23;

const RAW_LANES = {
  mid: [
    { x: -44, z: 44 }, { x: -29, z: 29 }, { x: -14, z: 14 }, { x: 0, z: 0 },
    { x: 14, z: -14 }, { x: 29, z: -29 }, { x: 44, z: -44 },
  ],
  bottom: [
    { x: -44, z: 58 }, { x: -17, z: 63 }, { x: 12, z: 63 }, { x: 40, z: 58 },
    { x: 56, z: 44 }, { x: 61, z: 20 }, { x: 60, z: -8 }, { x: 56, z: -32 }, { x: 48, z: -46 },
  ],
  top: [
    { x: -58, z: 44 }, { x: -63, z: 17 }, { x: -63, z: -12 }, { x: -58, z: -40 },
    { x: -44, z: -56 }, { x: -20, z: -61 }, { x: 8, z: -60 }, { x: 32, z: -56 }, { x: 46, z: -48 },
  ],
};

function chaikin(points, iterations = 2) {
  let p = points.map(v => ({ ...v }));
  for (let it = 0; it < iterations; it++) {
    if (p.length < 3) break;
    const out = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1];
      out.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 });
      out.push({ x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
    }
    out.push(p[p.length - 1]);
    p = out;
  }
  return p;
}

function buildLane(raw) {
  const points = chaikin(raw, 2);
  const samples = [];
  let total = 0;
  let prev = points[0];
  samples.push({ x: prev.x, z: prev.z, d: 0 });
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    const seg = dist2(prev.x, prev.z, p.x, p.z);
    const steps = Math.max(1, Math.ceil(seg / 2.0));
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      samples.push({ x: prev.x + (p.x - prev.x) * t, z: prev.z + (p.z - prev.z) * t, d: total + seg * t });
    }
    total += seg;
    prev = p;
  }
  return { points, samples, length: total };
}

export const LANES = {
  mid: buildLane(RAW_LANES.mid),
  bottom: buildLane(RAW_LANES.bottom),
  top: buildLane(RAW_LANES.top),
};

export function lanePoint(laneId, distance) {
  const lane = LANES[laneId];
  const d = clamp(distance, 0, lane.length);
  const s = lane.samples;
  let lo = 0, hi = s.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (s[mid].d < d) lo = mid; else hi = mid;
  }
  const a = s[lo], b = s[Math.min(s.length - 1, lo + 1)];
  const t = b.d === a.d ? 0 : (d - a.d) / (b.d - a.d);
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, d };
}

export function laneTangent(laneId, distance) {
  const a = lanePoint(laneId, Math.max(0, distance - 1));
  const b = lanePoint(laneId, distance + 1);
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
}

const laneDistGrid = { cols: 96, data: null };
function buildLaneGrid() {
  const cols = laneDistGrid.cols;
  const data = new Float32Array(cols * cols);
  const samples = [...LANES.mid.samples, ...LANES.bottom.samples, ...LANES.top.samples];
  for (let j = 0; j < cols; j++) {
    for (let i = 0; i < cols; i++) {
      const x = -MAP_HALF + (i + 0.5) / cols * MAP_HALF * 2;
      const z = -MAP_HALF + (j + 0.5) / cols * MAP_HALF * 2;
      let best = 1e9;
      for (let k = 0; k < samples.length; k++) {
        const dx = samples[k].x - x, dz = samples[k].z - z;
        const d = dx * dx + dz * dz;
        if (d < best) best = d;
      }
      data[j * cols + i] = Math.sqrt(best);
    }
  }
  laneDistGrid.data = data;
}
buildLaneGrid();

export function laneDistanceAt(x, z) {
  if (!laneDistGrid.data) buildLaneGrid();
  const cols = laneDistGrid.cols;
  const fx = clamp((x + MAP_HALF) / (MAP_HALF * 2) * cols - 0.5, 0, cols - 1.001);
  const fz = clamp((z + MAP_HALF) / (MAP_HALF * 2) * cols - 0.5, 0, cols - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz);
  const tx = fx - i, tz = fz - j;
  const d = laneDistGrid.data;
  const a = d[j * cols + i], b = d[j * cols + i + 1];
  const c = d[(j + 1) * cols + i], e = d[(j + 1) * cols + i + 1];
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + e * tx) * tz;
}

export function riverDistance(x, z) {
  return Math.abs(x - z) / Math.SQRT2;
}

export function isInRiver(x, z) {
  return riverDistance(x, z) < RIVER_WIDTH * 0.5;
}

export function baseDistance(x, z) {
  return Math.min(dist2(x, z, RADIANT_BASE.x, RADIANT_BASE.z), dist2(x, z, DIRE_BASE.x, DIRE_BASE.z));
}

// Высота земли. Края карты приподняты в виде гор, базы — на плато.
export function heightAt(x, z) {
  const baseD = baseDistance(x, z);
  const plateau = 1.25 * (1 - smoothstep(22, 44, baseD));
  const riverD = riverDistance(x, z);
  const river = -1.35 * (1 - smoothstep(3.2, 7.2, riverD)) * (1 - smoothstep(62, 80, Math.hypot(x, z)) * 0.35);
  const laneD = laneDistanceAt(x, z);
  const flatten = smoothstep(3.5, 11, laneD);
  const n1 = (fbm(x * 0.052, z * 0.052, 3, 13) - 0.5) * 2.6;
  const n2 = (fbm(x * 0.14, z * 0.14, 2, 29) - 0.5) * 0.55;
  let h = 0.3 + plateau + river + (n1 + n2) * flatten;
  const edge = smoothstep(70, 86, Math.max(Math.abs(x), Math.abs(z)));
  h += edge * edge * 16;
  // Ровные площадки под башни и бараки
  return h;
}

export const CAMPS = [
  { id: 'r_small_1', x: -22, z: 34, tier: 1, kind: 'wolf' },
  { id: 'r_small_2', x: -4, z: 46, tier: 1, kind: 'kobold' },
  { id: 'r_med_1', x: -36, z: 20, tier: 2, kind: 'troll' },
  { id: 'r_med_2', x: -12, z: 18, tier: 2, kind: 'golem' },
  { id: 'r_med_3', x: -48, z: 4, tier: 2, kind: 'satyr' },
  { id: 'r_large_1', x: -30, z: -8, tier: 2, kind: 'bear' },
  { id: 'r_ancient_1', x: -6, z: 26, tier: 3, kind: 'dragon' },
  { id: 'd_small_1', x: 22, z: -34, tier: 1, kind: 'wolf' },
  { id: 'd_small_2', x: 4, z: -46, tier: 1, kind: 'kobold' },
  { id: 'd_med_1', x: 36, z: -20, tier: 2, kind: 'troll' },
  { id: 'd_med_2', x: 12, z: -18, tier: 2, kind: 'golem' },
  { id: 'd_med_3', x: 48, z: -4, tier: 2, kind: 'satyr' },
  { id: 'd_large_1', x: 30, z: 8, tier: 2, kind: 'bear' },
  { id: 'd_ancient_1', x: 6, z: -26, tier: 3, kind: 'dragon' },
];

export const RUNE_SPOTS = [
  { id: 'rune_top', x: -17, z: 17, type: 'power' },
  { id: 'rune_bottom', x: 17, z: -17, type: 'power' },
  { id: 'bounty_top', x: -58, z: -58, type: 'bounty' },
  { id: 'bounty_bottom', x: 58, z: 58, type: 'bounty' },
];

export const SECRET_SHOPS = [
  { x: 52, z: 44, team: 'dire' },
  { x: -44, z: -52, team: 'radiant' },
];

export const BASE_SHOP = {
  radiant: { x: -38, z: 38 },
  dire: { x: 38, z: -38 },
};

export function distanceToBase(team, x, z) {
  const b = team === 'radiant' ? RADIANT_BASE : DIRE_BASE;
  return dist2(x, z, b.x, b.z);
}

export function teamOfSide(x, z) {
  return x < z ? 'radiant' : 'dire';
}

// Точки пересечения реки и линий — для мостов.
export const BRIDGES = (() => {
  const out = [];
  const riverD = (x, z) => x - z;
  for (const laneId of ['mid', 'bottom', 'top']) {
    const lane = LANES[laneId];
    for (let i = 1; i < lane.samples.length; i++) {
      const a = lane.samples[i - 1], b = lane.samples[i];
      const fa = riverD(a.x, a.z), fb = riverD(b.x, b.z);
      if (fa === 0 || (fa < 0 && fb > 0) || (fa > 0 && fb < 0)) {
        const t = fa / (fa - fb);
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        const dir = laneTangent(laneId, a.d + (b.d - a.d) * t);
        out.push({ lane: laneId, x, z, angle: Math.atan2(dir.x, dir.z), width: laneId === 'mid' ? 8 : 9 });
        break;
      }
    }
  }
  return out;
})();
