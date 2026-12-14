import { NavGrid } from './src/game/nav.js';
import { lanePoint } from './src/map/terrain.js';
const nav = new NavGrid();
const from = { x: -53, z: 55.8 };
const to = lanePoint('top', 10);
console.log('call', from, to);
const t0 = performance.now();
const p = nav.findPath(from, to, { snap: 8 });
console.log('result', p?.length, 'total ms', (performance.now() - t0).toFixed(1));
