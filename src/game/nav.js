// Навигационная сетка и A* по карте. Деревья и строения — препятствия,
// река проходима, края карты закрыты.
import { PLAY_BOUND, MAP_HALF, CAMPS } from '../map/terrain.js';
import { clamp } from '../core/utils.js';

const COLS = 96;
const CELL = (MAP_HALF * 2) / COLS;
const ORIGIN = -MAP_HALF;

export class NavGrid {
  constructor(obstacles = []) {
    this.cols = COLS;
    this.cell = CELL;
    this.origin = ORIGIN;
    this.blocked = new Uint8Array(COLS * COLS);
    this.g = new Float32Array(COLS * COLS);
    this.f = new Float32Array(COLS * COLS);
    this.came = new Int32Array(COLS * COLS);
    this.stamp = new Int32Array(COLS * COLS);
    this.closed = new Uint8Array(COLS * COLS);
    this.version = 0;
    this.heap = new Int32Array(COLS * COLS * 8);
    this.heapSize = 0;
    this._markBounds();
    for (const o of obstacles) this.blockCircle(o.x, o.z, o.r * 0.85);
    // Небольшие открытые площадки в лагерях
    for (const c of CAMPS) this.carveCircle(c.x, c.z, 3.4);
  }

  _markBounds() {
    for (let j = 0; j < COLS; j++) {
      for (let i = 0; i < COLS; i++) {
        const x = ORIGIN + (i + 0.5) * CELL;
        const z = ORIGIN + (j + 0.5) * CELL;
        if (Math.abs(x) > PLAY_BOUND - 1 || Math.abs(z) > PLAY_BOUND - 1) {
          this.blocked[j * COLS + i] = 1;
        }
      }
    }
  }

  idx(x, z) {
    const i = clamp(Math.floor((x - ORIGIN) / CELL), 0, COLS - 1);
    const j = clamp(Math.floor((z - ORIGIN) / CELL), 0, COLS - 1);
    return j * COLS + i;
  }

  cellCenter(i, j) {
    return { x: ORIGIN + (i + 0.5) * CELL, z: ORIGIN + (j + 0.5) * CELL };
  }

  blockCircle(x, z, r) {
    const minI = clamp(Math.floor((x - r - ORIGIN) / CELL), 0, COLS - 1);
    const maxI = clamp(Math.floor((x + r - ORIGIN) / CELL), 0, COLS - 1);
    const minJ = clamp(Math.floor((z - r - ORIGIN) / CELL), 0, COLS - 1);
    const maxJ = clamp(Math.floor((z + r - ORIGIN) / CELL), 0, COLS - 1);
    for (let j = minJ; j <= maxJ; j++) {
      for (let i = minI; i <= maxI; i++) {
        const c = this.cellCenter(i, j);
        if ((c.x - x) ** 2 + (c.z - z) ** 2 <= r * r) this.blocked[j * COLS + i] = 1;
      }
    }
  }

  carveCircle(x, z, r) {
    const minI = clamp(Math.floor((x - r - ORIGIN) / CELL), 0, COLS - 1);
    const maxI = clamp(Math.floor((x + r - ORIGIN) / CELL), 0, COLS - 1);
    const minJ = clamp(Math.floor((z - r - ORIGIN) / CELL), 0, COLS - 1);
    const maxJ = clamp(Math.floor((z + r - ORIGIN) / CELL), 0, COLS - 1);
    for (let j = minJ; j <= maxJ; j++) {
      for (let i = minI; i <= maxI; i++) {
        const c = this.cellCenter(i, j);
        if ((c.x - x) ** 2 + (c.z - z) ** 2 <= r * r) this.blocked[j * COLS + i] = 0;
      }
    }
  }

  isWalkable(x, z) {
    if (Math.abs(x) > PLAY_BOUND - 1 || Math.abs(z) > PLAY_BOUND - 1) return false;
    return this.blocked[this.idx(x, z)] === 0;
  }

  nearestFree(x, z, maxR = 8) {
    if (this.isWalkable(x, z)) return { x, z };
    const ci = clamp(Math.floor((x - ORIGIN) / CELL), 0, COLS - 1);
    const cj = clamp(Math.floor((z - ORIGIN) / CELL), 0, COLS - 1);
    for (let r = 1; r <= maxR; r++) {
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.abs(di) !== r && Math.abs(dj) !== r) continue;
          const i = ci + di, j = cj + dj;
          if (i < 0 || j < 0 || i >= COLS || j >= COLS) continue;
          if (!this.blocked[j * COLS + i]) {
            return this.cellCenter(i, j);
          }
        }
      }
    }
    return null;
  }

  // Есть ли прямая видимость между точками (по сетке)
  lineOfSight(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(d / (CELL * 0.5));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      if (Math.abs(x) > PLAY_BOUND - 1.2 || Math.abs(z) > PLAY_BOUND - 1.2) return false;
      if (this.blocked[this.idx(x, z)]) return false;
    }
    return true;
  }

  findPath(from, to, opts = {}) {
    const start = this.nearestFree(from.x, from.z, opts.snap ?? 6);
    const goal = this.nearestFree(to.x, to.z, opts.snap ?? 8);
    if (!start || !goal) return null;
    const si = this.idx(start.x, start.z);
    const gi = this.idx(goal.x, goal.z);
    if (si === gi) return [{ ...goal }];
    this.version++;
    const ver = this.version;
    const { g, f, came, stamp, closed, blocked, cols } = this;
    this.heapSize = 0;
    stamp[si] = ver;
    g[si] = 0;
    f[si] = this._h(si, gi);
    came[si] = -1;
    closed[si] = 0;
    this._push(si, f[si]);
    let found = false;
    let iter = 0;
    const maxIter = opts.maxIter ?? 7000;
    while (this.heapSize > 0 && iter++ < maxIter) {
      const cur = this._pop();
      if (cur === gi) { found = true; break; }
      if (closed[cur] === 1 && stamp[cur] === ver) continue;
      closed[cur] = 1;
      const cj = (cur / cols) | 0;
      const ci = cur - cj * cols;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = ci + di, nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= cols || nj >= cols) continue;
          const n = nj * cols + ni;
          if (blocked[n]) continue;
          if (di && dj) {
            // нельзя срезать угол
            if (blocked[cj * cols + ni] || blocked[nj * cols + ci]) continue;
          }
          const cost = di && dj ? 1.4142 : 1;
          const tentative = g[cur] + cost;
          if (stamp[n] !== ver) {
            stamp[n] = ver;
            g[n] = Infinity;
            closed[n] = 0;
          }
          if (tentative < g[n]) {
            g[n] = tentative;
            f[n] = tentative + this._h(n, gi);
            came[n] = cur;
            this._push(n, f[n]);
          }
        }
      }
    }
    if (!found) return null;
    const cells = [];
    let node = gi;
    let guard = 0;
    while (node !== -1 && guard++ < 3000) {
      const j = (node / cols) | 0;
      const i = node - j * cols;
      const c = this.cellCenter(i, j);
      cells.push(c);
      if (node === si) break;
      node = came[node];
    }
    cells.reverse();
    // Сглаживание
    const path = [];
    let cx = from.x, cz = from.z;
    let k = 0;
    while (k < cells.length) {
      let furthest = k;
      for (let j = cells.length - 1; j > k; j--) {
        if (this.lineOfSight(cx, cz, cells[j].x, cells[j].z)) { furthest = j; break; }
      }
      path.push(cells[furthest]);
      cx = cells[furthest].x;
      cz = cells[furthest].z;
      if (furthest === cells.length - 1) break;
      k = furthest + 1;
    }
    // Последняя точка — точная цель, если проходима
    if (this.isWalkable(to.x, to.z) && this.lineOfSight(cx, cz, to.x, to.z)) {
      path.push({ x: to.x, z: to.z });
    }
    return path.length ? path : [{ ...goal }];
  }

  _h(a, b) {
    const cols = COLS;
    const aj = (a / cols) | 0, ai = a - aj * cols;
    const bj = (b / cols) | 0, bi = b - bj * cols;
    const dx = Math.abs(ai - bi), dz = Math.abs(aj - bj);
    return (dx + dz) + (1.4142 - 2) * Math.min(dx, dz);
  }

  _push(node, priority) {
    let i = this.heapSize++;
    const heap = this.heap;
    heap[i] = node;
    const prios = this._prios();
    prios[i] = priority;
    let guard = 0;
    while (i > 0) {
      if (++guard > 100000) throw new Error('NavGrid _push loop');
      const p = (i - 1) >> 1;
      if (prios[p] <= priority) break;
      heap[i] = heap[p];
      prios[i] = prios[p];
      i = p;
    }
    heap[i] = node;
    prios[i] = priority;
  }

  _pop() {
    const heap = this.heap;
    const prios = this._prios();
    const top = heap[0];
    const last = heap[--this.heapSize];
    const lastP = prios[this.heapSize];
    let i = 0;
    let guard = 0;
    while (true) {
      if (++guard > 100000) throw new Error('NavGrid _pop loop');
      let c = i * 2 + 1;
      if (c >= this.heapSize) break;
      if (c + 1 < this.heapSize && prios[c + 1] < prios[c]) c++;
      if (prios[c] >= lastP) break;
      heap[i] = heap[c];
      prios[i] = prios[c];
      i = c;
    }
    if (this.heapSize > 0) { heap[i] = last; prios[i] = lastP; }
    return top;
  }

  _prios() {
    if (!this.prio) this.prio = new Float32Array(COLS * COLS * 8);
    return this.prio;
  }
}
