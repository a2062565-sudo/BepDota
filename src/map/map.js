// Сборка 3D-карты: ландшафт, река, мосты, базы, растительность и миникарта.
import * as THREE from 'three';
import {
  heightAt, laneDistanceAt, riverDistance, baseDistance, LANES, CAMPS,
  RUNE_SPOTS, BRIDGES, SECRET_SHOPS, BASE_SHOP, RADIANT_BASE, DIRE_BASE,
  RADIANT_FOUNTAIN, DIRE_FOUNTAIN, ROSHAN_POS, MAP_HALF, PLAY_BOUND,
} from './terrain.js';
import {
  buildTreeInstances, buildRockInstances, buildFountain, buildSecretShop,
  buildShopStall, updatePropModel,
} from '../engine/props.js';
import {
  grassTexture, waterNormal, runeTexture, stoneMaterial, metalMaterial,
  glowMaterial, glowSprite, barkMaterial,
} from '../core/textures.js';
import { mulberry32, clamp, lerp, smoothstep, fbm, dist2, TAU } from '../core/utils.js';

const MAP_SIZE = 170;
const TEX_SIZE = 1024;
export const WATER_LEVEL = -0.55;

export function generateTrees() {
  const rnd = mulberry32(918273);
  const trees = [];
  const blockedNear = (x, z, list, r) => list.some(p => dist2(x, z, p.x, p.z) < r);
  const laneBlock = 7.4;
  const attempts = 9000;
  for (let i = 0; i < attempts && trees.length < 780; i++) {
    const x = (rnd() * 2 - 1) * 84;
    const z = (rnd() * 2 - 1) * 84;
    if (laneDistanceAt(x, z) < laneBlock) continue;
    if (riverDistance(x, z) < 7.2) continue;
    if (baseDistance(x, z) < 28) continue;
    if (blockedNear(x, z, CAMPS, 9)) continue;
    if (blockedNear(x, z, RUNE_SPOTS, 6)) continue;
    if (blockedNear(x, z, BRIDGES, 9)) continue;
    if (dist2(x, z, ROSHAN_POS.x, ROSHAN_POS.z) < 13) continue;
    if (blockedNear(x, z, SECRET_SHOPS, 9)) continue;
    if (blockedNear(x, z, [BASE_SHOP.radiant, BASE_SHOP.dire], 7)) continue;
    const h = heightAt(x, z);
    if (h > 5.5) continue;
    // Лесные кластеры: плотность выше на удалении от линий
    const ld = laneDistanceAt(x, z);
    const density = fbm(x * 0.055, z * 0.055, 2, 31);
    if (density < 0.38 && ld < 16 && rnd() < 0.55) continue;
    // Держим коридор вдоль реки
    if (riverDistance(x, z) < 11 && rnd() < 0.7) continue;
    trees.push({
      x, z, y: h,
      scale: 0.75 + rnd() * 0.9,
      rot: rnd() * TAU,
      hue: rnd(),
      sx: 0.85 + rnd() * 0.35,
      sz: 0.85 + rnd() * 0.35,
    });
  }
  // Плотная стена по краям карты
  for (let i = 0; i < 120; i++) {
    const a = i / 120 * TAU;
    const r = 74 + rnd() * 8;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (laneDistanceAt(x, z) < 7.5 || baseDistance(x, z) < 26) continue;
    trees.push({ x, z, y: heightAt(x, z), scale: 1.1 + rnd() * 0.7, rot: rnd() * TAU, hue: rnd() });
  }
  return trees;
}

export function generateRocks() {
  const rnd = mulberry32(55142);
  const rocks = [];
  for (let i = 0; i < 260; i++) {
    const x = (rnd() * 2 - 1) * 84;
    const z = (rnd() * 2 - 1) * 84;
    if (laneDistanceAt(x, z) < 5) continue;
    if (riverDistance(x, z) < 6.5) continue;
    if (baseDistance(x, z) < 24) continue;
    if (dist2(x, z, ROSHAN_POS.x, ROSHAN_POS.z) < 10) continue;
    const y = heightAt(x, z);
    if (y > 8) continue;
    rocks.push({
      x, z, y: y - 0.1,
      scale: 0.35 + rnd() * 1.25,
      rx: rnd() * 0.6, ry: rnd() * TAU, rz: rnd() * 0.6,
      sx: 0.8 + rnd() * 0.8, sy: 0.5 + rnd() * 0.9, sz: 0.8 + rnd() * 0.8,
    });
  }
  return rocks;
}

function makeGroundCanvas() {
  const S = TEX_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const rnd = mulberry32(424242);
  const k = S / MAP_SIZE;
  const px = x => (x + MAP_HALF) * k;
  const pz = z => (z + MAP_HALF) * k;

  // Базовая трава
  const grass = grassTexture().image;
  if (grass) {
    const pat = ctx.createPattern(grass, 'repeat');
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, S, S);
  } else {
    ctx.fillStyle = '#334f2b';
    ctx.fillRect(0, 0, S, S);
  }
  // Цветовые пятна
  for (let i = 0; i < 260; i++) {
    const x = rnd() * S, y = rnd() * S, r = 30 + rnd() * 140;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const bright = rnd() > 0.5;
    g.addColorStop(0, bright ? 'rgba(96,124,58,0.10)' : 'rgba(20,38,18,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Река
  ctx.save();
  ctx.translate(S / 2, S / 2);
  ctx.rotate(Math.PI / 4);
  const riverW = 24 * k;
  const rg = ctx.createLinearGradient(0, -riverW / 2, 0, riverW / 2);
  rg.addColorStop(0, 'rgba(34,58,54,0.0)');
  rg.addColorStop(0.16, 'rgba(38,66,62,0.85)');
  rg.addColorStop(0.5, 'rgba(26,48,52,0.95)');
  rg.addColorStop(0.84, 'rgba(38,66,62,0.85)');
  rg.addColorStop(1, 'rgba(34,58,54,0.0)');
  ctx.fillStyle = rg;
  ctx.fillRect(-S, -riverW / 2, S * 2, riverW);
  // Песчаные отмели
  for (let i = 0; i < 90; i++) {
    const x = -S + rnd() * S * 2;
    const y = (rnd() - 0.5) * riverW;
    ctx.fillStyle = `rgba(96,88,62,${0.08 + rnd() * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 6 + rnd() * 30, 2 + rnd() * 7, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Линии
  const drawLane = (laneId, width, color, alpha) => {
    const pts = LANES[laneId].samples;
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width * k;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(px(pts[0].x), pz(pts[0].z));
    for (let i = 6; i < pts.length; i += 6) ctx.lineTo(px(pts[i].x), pz(pts[i].z));
    ctx.lineTo(px(pts[pts.length - 1].x), pz(pts[pts.length - 1].z));
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  for (const id of ['mid', 'bottom', 'top']) {
    drawLane(id, 11, '#3c3524', 0.55);
  }
  for (const id of ['mid', 'bottom', 'top']) {
    drawLane(id, 8.6, '#7a6a4a', 0.85);
  }
  for (const id of ['mid', 'bottom', 'top']) {
    drawLane(id, 5.0, '#94805a', 0.7);
  }
  // Дорожки от баз к линиям
  ctx.strokeStyle = 'rgba(112,96,66,0.7)';
  ctx.lineWidth = 6 * k;
  ctx.lineCap = 'round';
  for (const base of [RADIANT_BASE, DIRE_BASE]) {
    ctx.beginPath();
    ctx.moveTo(px(base.x), pz(base.z));
    const target = base === RADIANT_BASE ? { x: -44, z: 44 } : { x: 44, z: -44 };
    ctx.lineTo(px(target.x), pz(target.z));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px(base.x), pz(base.z));
    const t2 = base === RADIANT_BASE ? { x: -50, z: 56 } : { x: 50, z: -56 };
    ctx.lineTo(px(t2.x), pz(t2.z));
    ctx.stroke();
  }

  // Площадки баз
  for (const [base, team] of [[RADIANT_BASE, 'radiant'], [DIRE_BASE, 'dire']]) {
    const cx = px(base.x), cy = pz(base.z);
    const r = 30 * k;
    const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    if (team === 'radiant') {
      g.addColorStop(0, 'rgba(132,128,104,0.92)');
      g.addColorStop(0.55, 'rgba(104,102,84,0.82)');
      g.addColorStop(1, 'rgba(70,86,60,0)');
    } else {
      g.addColorStop(0, 'rgba(104,88,82,0.92)');
      g.addColorStop(0.55, 'rgba(82,70,66,0.82)');
      g.addColorStop(1, 'rgba(60,60,52,0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    // Каменные плиты
    ctx.strokeStyle = team === 'radiant' ? 'rgba(160,152,120,0.35)' : 'rgba(150,120,110,0.3)';
    ctx.lineWidth = 1.5;
    for (let ring = 1; ring <= 4; ring++) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * ring / 4.4, 0, TAU);
      ctx.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.22, cy + Math.sin(a) * r * 0.22);
      ctx.lineTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
  }

  // Лагеря
  for (const camp of CAMPS) {
    const r = (camp.tier === 3 ? 10 : camp.tier === 2 ? 8 : 7) * k;
    const g = ctx.createRadialGradient(px(camp.x), pz(camp.z), 0, px(camp.x), pz(camp.z), r);
    g.addColorStop(0, 'rgba(68,58,42,0.75)');
    g.addColorStop(0.6, 'rgba(58,52,38,0.45)');
    g.addColorStop(1, 'rgba(40,48,32,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(px(camp.x), pz(camp.z), r, 0, TAU); ctx.fill();
    // Кости
    for (let i = 0; i < 8; i++) {
      const a = rnd() * TAU, rr = rnd() * r * 0.7;
      ctx.strokeStyle = `rgba(196,184,152,${0.25 + rnd() * 0.35})`;
      ctx.lineWidth = 1 + rnd() * 2;
      ctx.beginPath();
      ctx.moveTo(px(camp.x) + Math.cos(a) * rr, pz(camp.z) + Math.sin(a) * rr);
      ctx.lineTo(px(camp.x) + Math.cos(a + 0.3) * (rr + 5), pz(camp.z) + Math.sin(a + 0.3) * (rr + 5));
      ctx.stroke();
    }
  }

  // Яма Рошана
  {
    const cx = px(ROSHAN_POS.x), cy = pz(ROSHAN_POS.z);
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 13 * k);
    g.addColorStop(0, 'rgba(40,34,32,0.95)');
    g.addColorStop(0.7, 'rgba(48,42,38,0.8)');
    g.addColorStop(1, 'rgba(40,48,38,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, 13 * k, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(120,104,86,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 11.5 * k, 0, TAU); ctx.stroke();
  }

  // Рунные площадки
  const runeImg = runeTexture().image;
  for (const spot of RUNE_SPOTS) {
    const cx = px(spot.x), cy = pz(spot.z), r = 3.2 * k;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(56,50,40,0.55)';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    if (runeImg) {
      ctx.globalAlpha = 0.4;
      ctx.drawImage(runeImg, -r * 0.9, -r * 0.9, r * 1.8, r * 1.8);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // Секретные лавки
  for (const s of SECRET_SHOPS) {
    ctx.fillStyle = 'rgba(70,56,62,0.5)';
    ctx.beginPath();
    ctx.ellipse(px(s.x), pz(s.z), 5 * k, 4 * k, 0.6, 0, TAU);
    ctx.fill();
  }

  // Каменные обрывы по краям
  const edge = 70;
  ctx.save();
  const vg = ctx.createRadialGradient(S / 2, S / 2, S * 0.33, S / 2, S / 2, S * 0.56);
  vg.addColorStop(0, 'rgba(24,30,22,0)');
  vg.addColorStop(0.75, 'rgba(44,42,34,0.35)');
  vg.addColorStop(1, 'rgba(58,54,46,0.95)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();
  // Горы-скалы
  for (let i = 0; i < 380; i++) {
    const a = rnd() * TAU;
    const r = (edge + rnd() * 14) * k;
    const cx = S / 2 + Math.cos(a) * r;
    const cy = S / 2 + Math.sin(a) * r;
    const rad = (2 + rnd() * 5) * k;
    ctx.fillStyle = `rgba(${64 + rnd() * 30},${60 + rnd() * 28},${52 + rnd() * 20},${0.22 + rnd() * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rad, rad * (0.6 + rnd() * 0.6), rnd() * TAU, 0, TAU);
    ctx.fill();
  }

  // Мелкая крошка и травинки
  for (let i = 0; i < 26000; i++) {
    const x = rnd() * S, y = rnd() * S;
    const v = rnd();
    if (v < 0.5) {
      ctx.fillStyle = `rgba(${20 + rnd() * 40},${38 + rnd() * 52},${16 + rnd() * 34},${0.14 + rnd() * 0.4})`;
      ctx.fillRect(x, y, 1 + rnd() * 2, 1 + rnd() * 4);
    } else if (v < 0.8) {
      ctx.fillStyle = `rgba(${110 + rnd() * 60},${96 + rnd() * 50},${62 + rnd() * 40},${0.08 + rnd() * 0.2})`;
      ctx.fillRect(x, y, 1 + rnd() * 2, 1 + rnd() * 2);
    } else {
      ctx.strokeStyle = `rgba(${40 + rnd() * 50},${70 + rnd() * 70},${30 + rnd() * 30},${0.2 + rnd() * 0.3})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 1, y - 3, x + (rnd() - 0.5) * 4, y - 4 - rnd() * 5);
      ctx.stroke();
    }
  }

  // Лёгкая общая текстура
  for (let i = 0; i < 9000; i++) {
    const x = rnd() * S, y = rnd() * S;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,250,220,0.03)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(x, y, 2, 2);
  }
  return canvas;
}

export class GameMap {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'map';
    scene.add(this.group);
    this.time = 0;
    this.animated = [];
    this.treeList = generateTrees();
    this.rockList = generateRocks();
    this.obstacles = [];
    for (const t of this.treeList) {
      this.obstacles.push({ x: t.x, z: t.z, r: 0.75 * t.scale });
    }
    this._buildGround();
    this._buildWater();
    this._buildBridges();
    this._buildBases();
    this._buildCampsAndRunes();
    this._buildVegetation();
    this._buildRoshanPit();
    this._buildAmbient();
    this.minimap = this._makeMinimap();
  }

  _buildGround() {
    this.groundCanvas = makeGroundCanvas();
    const tex = new THREE.CanvasTexture(this.groundCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    const geo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, 190, 190);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.97, metalness: 0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.terrainMesh = mesh;

    // Тёмное дно под картой
    const under = new THREE.Mesh(
      new THREE.CircleGeometry(170, 32),
      new THREE.MeshBasicMaterial({ color: '#1a2018' }),
    );
    under.rotation.x = -Math.PI / 2;
    under.position.y = -5;
    this.group.add(under);

    // Невидимые стены по краям
    const wallMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });
    this.bounds = [];
    for (const side of [-1, 1]) {
      const wallX = new THREE.Mesh(new THREE.PlaneGeometry(MAP_SIZE, 30), wallMat);
      wallX.position.set(side * (PLAY_BOUND + 1), 8, 0);
      wallX.rotation.y = side * Math.PI / 2;
      this.group.add(wallX);
      const wallZ = new THREE.Mesh(new THREE.PlaneGeometry(MAP_SIZE, 30), wallMat);
      wallZ.position.set(0, 8, side * (PLAY_BOUND + 1));
      wallZ.rotation.y = side > 0 ? Math.PI : 0;
      this.group.add(wallZ);
    }
  }

  _buildWater() {
    const geo = new THREE.PlaneGeometry(260, 26, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const normal = waterNormal().clone();
    normal.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({
      color: '#2f6a74', transparent: true, opacity: 0.78,
      roughness: 0.12, metalness: 0.35, normalMap: normal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      depthWrite: false,
    });
    const water = new THREE.Mesh(geo, mat);
    water.rotation.y = -Math.PI / 4;
    water.position.y = WATER_LEVEL;
    water.renderOrder = 2;
    this.group.add(water);
    this.water = water;
    // Подводная глубина
    const deepMat = new THREE.MeshBasicMaterial({ color: '#123a44', transparent: true, opacity: 0.5 });
    const deep = new THREE.Mesh(geo.clone(), deepMat);
    deep.rotation.y = -Math.PI / 4;
    deep.position.y = WATER_LEVEL - 0.32;
    this.group.add(deep);
    // Блики
    for (let i = 0; i < 26; i++) {
      const glint = glowSprite('#a8f0ff', 0.6 + Math.random() * 1.1, 0.16);
      const t = (Math.random() * 2 - 1) * 80;
      glint.position.set(
        Math.cos(Math.PI / 4) * t + (Math.random() - 0.5) * 14,
        WATER_LEVEL + 0.05,
        Math.sin(Math.PI / 4) * t + (Math.random() - 0.5) * 14,
      );
      glint.userData.phase = Math.random() * TAU;
      glint.userData.baseX = glint.position.x;
      glint.userData.baseZ = glint.position.z;
      this.group.add(glint);
      this.animated.push({ kind: 'glint', obj: glint });
    }
  }

  heightAt(x, z) {
    let h = heightAt(x, z);
    for (const b of BRIDGES) {
      const dx = x - b.x, dz = z - b.z;
      const cos = Math.cos(b.angle), sin = Math.sin(b.angle);
      const along = dx * sin + dz * cos;
      const across = dx * cos - dz * sin;
      const halfL = 11;
      if (Math.abs(across) < b.width * 0.55 && Math.abs(along) < halfL + 2.5) {
        const deck = 0.55;
        const t = smoothstep(halfL + 2.5, halfL - 3, Math.abs(along));
        const edge = smoothstep(b.width * 0.55, b.width * 0.42, Math.abs(across));
        const lift = Math.max(0, (deck - h)) * t * edge;
        h = Math.max(h, h + lift);
      }
    }
    return h;
  }

  _buildBridges() {
    for (const b of BRIDGES) {
      const g = new THREE.Group();
      g.position.set(b.x, 0, b.z);
      g.rotation.y = b.angle;
      const width = b.width + 2.6;
      const stone = stoneMaterial('#8a8272');
      const dark = stoneMaterial('#6e6758');
      // устои
      for (const s of [-1, 1]) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 2.2, 7), dark);
        pier.position.set(s * (width * 0.33), -0.6, 0);
        g.add(pier);
      }
      // настил
      const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.22, 22), stone);
      deck.position.y = 0.45;
      deck.rotation.x = 0;
      g.add(deck);
      for (let i = 0; i < 11; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, 0.08, 1.65), i % 2 ? stoneMaterial('#948b78') : stone);
        plank.position.set(0, 0.57, -9.6 + i * 1.92);
        g.add(plank);
      }
      // перила
      for (const s of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.15, 6), stone);
          post.position.set(s * (width / 2 - 0.28), 1.05, -9.5 + i * 3.8);
          g.add(post);
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 5), metalMaterial('#a08a5a'));
          cap.position.set(s * (width / 2 - 0.28), 1.65, -9.5 + i * 3.8);
          g.add(cap);
        }
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 21.5), stone);
        rail.position.set(s * (width / 2 - 0.28), 1.45, 0);
        g.add(rail);
      }
      // Фонари
      for (const s of [-1, 1]) {
        const lamp = glowSprite('#ffd28a', 1.4, 0.5);
        lamp.position.set(0, 2.0, s * 10.4);
        g.add(lamp);
        const frame = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.5, 6), metalMaterial('#8a7448'));
        frame.position.set(0, 1.95, s * 10.4);
        g.add(frame);
      }
      this.group.add(g);
    }
  }

  _buildBases() {
    for (const [base, team] of [[RADIANT_BASE, 'radiant'], [DIRE_BASE, 'dire']]) {
      const g = new THREE.Group();
      g.position.set(base.x, heightAt(base.x, base.z), base.z);
      this.group.add(g);
      const color = team === 'radiant' ? '#9ad0ff' : '#ff9a7a';
      const accent = team === 'radiant' ? '#e8d48a' : '#d8a05a';
      // Рунический круг базы
      const ring = new THREE.Mesh(new THREE.RingGeometry(18, 19.2, 64), new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.2, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 1.3;
      g.add(ring);
      this.animated.push({ kind: 'baseRing', obj: ring, base: 0.16 });
      // Колонны по краю базы
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * TAU;
        if (i === 2 || i === 7) continue; // входы
        const col = new THREE.Group();
        col.position.set(Math.cos(a) * 21, heightAt(base.x + Math.cos(a) * 21, base.z + Math.sin(a) * 21) - heightAt(base.x, base.z), Math.sin(a) * 21);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 4.2, 7), stoneMaterial('#9a9282'));
        shaft.position.y = 2.1;
        col.add(shaft);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 1.3), stoneMaterial('#aaa290'));
        cap.position.y = 4.3;
        col.add(cap);
        const orb = glowSprite(color, 1.5, 0.35);
        orb.position.y = 4.9;
        col.add(orb);
        g.add(col);
      }
      // Факелы у фонтана
      const fountainPos = team === 'radiant' ? RADIANT_FOUNTAIN : DIRE_FOUNTAIN;
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * TAU + 0.4;
        const tx = fountainPos.x + Math.cos(a) * 6.4 - base.x;
        const tz = fountainPos.z + Math.sin(a) * 6.4 - base.z;
        const torch = new THREE.Group();
        torch.position.set(tx, heightAt(fountainPos.x + Math.cos(a) * 6.4, fountainPos.z + Math.sin(a) * 6.4) - heightAt(base.x, base.z), tz);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 2.6, 6), metalMaterial('#6a5a42'));
        pole.position.y = 1.3;
        torch.add(pole);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.32, 8), metalMaterial('#8a7448'));
        bowl.position.y = 2.7;
        torch.add(bowl);
        const flame = glowSprite('#ffb050', 1.6, 0.75);
        flame.position.y = 3.1;
        torch.add(flame);
        flame.userData.phase = Math.random() * TAU;
        this.animated.push({ kind: 'flame', obj: flame, baseScale: 1.6 });
        g.add(torch);
      }
      // Статуи-стражи у входа
      const gateA = team === 'radiant' ? -Math.PI * 0.25 : Math.PI * 0.75;
      for (const s of [-1, 1]) {
        const a = gateA + s * 0.28;
        const sx = base.x + Math.cos(a) * 19, sz = base.z + Math.sin(a) * 19;
        const statue = new THREE.Group();
        statue.position.set(sx - base.x, heightAt(sx, sz) - heightAt(base.x, base.z), sz - base.z);
        statue.rotation.y = -a;
        const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 1.2, 8), stoneMaterial('#8e8676'));
        pedestal.position.y = 0.6;
        statue.add(pedestal);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.62, 2.4, 7), stoneMaterial('#a49c88'));
        body.position.y = 2.4;
        statue.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 6), stoneMaterial('#b0a894'));
        head.position.y = 3.9;
        statue.add(head);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 0.5), metalMaterial('#8a8f98'));
        blade.position.set(s * 0.7, 2.4, 0.4);
        blade.rotation.z = s * -0.2;
        statue.add(blade);
        const halo = glowSprite(color, 1.2, 0.3);
        halo.position.y = 4.6;
        statue.add(halo);
        g.add(statue);
      }
      // Фонтан
      const fountain = buildFountain(team);
      const fp = fountainPos;
      fountain.position.set(fp.x - base.x, heightAt(fp.x, fp.z) - heightAt(base.x, base.z), fp.z - base.z);
      g.add(fountain);
      this.fountainProp = this.fountainProp || {};
      this.fountainProp[team] = fountain;
      // Лавка
      const shop = buildShopStall(team);
      const sp = BASE_SHOP[team];
      shop.position.set(sp.x - base.x, heightAt(sp.x, sp.z) - heightAt(base.x, base.z), sp.z - base.z);
      shop.rotation.y = team === 'radiant' ? -0.7 : Math.PI - 0.7;
      g.add(shop);
    }
    // Секретные магазины
    for (const s of SECRET_SHOPS) {
      const shop = buildSecretShop();
      shop.position.set(s.x, heightAt(s.x, s.z), s.z);
      shop.rotation.y = s.team === 'radiant' ? 0.6 : Math.PI + 0.6;
      this.group.add(shop);
      this.animated.push({ kind: 'prop', obj: shop });
    }
  }

  _buildCampsAndRunes() {
    const boneMat = new THREE.MeshStandardMaterial({ color: '#d8cfae', roughness: 0.9 });
    for (const camp of CAMPS) {
      const g = new THREE.Group();
      g.position.set(camp.x, heightAt(camp.x, camp.z), camp.z);
      const rocks = 3 + camp.tier;
      for (let i = 0; i < rocks; i++) {
        const a = Math.random() * TAU;
        const r = 3.5 + Math.random() * 4;
        const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 + Math.random() * 0.9, 0), stoneMaterial('#6e6a5e'));
        rock.position.set(Math.cos(a) * r, 0.2, Math.sin(a) * r);
        rock.rotation.set(Math.random(), Math.random() * TAU, Math.random());
        rock.scale.y = 0.6;
        rock.castShadow = true;
        g.add(rock);
      }
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * TAU;
        const r = 1 + Math.random() * 4;
        const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.8 + Math.random() * 0.6, 5), boneMat);
        bone.position.set(Math.cos(a) * r, 0.1, Math.sin(a) * r);
        bone.rotation.z = Math.PI / 2;
        bone.rotation.y = Math.random() * TAU;
        g.add(bone);
      }
      this.group.add(g);
    }
    for (const spot of RUNE_SPOTS) {
      const g = new THREE.Group();
      g.position.set(spot.x, heightAt(spot.x, spot.z), spot.z);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.09, 5, 24), stoneMaterial('#8a8272'));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.08;
      g.add(ring);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * TAU;
        const stone = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.6), stoneMaterial('#7e786a'));
        stone.position.set(Math.cos(a) * 1.7, 0.15, Math.sin(a) * 1.7);
        stone.rotation.y = -a;
        g.add(stone);
      }
      const glow = glowSprite(spot.type === 'bounty' ? '#ffd27a' : '#c8a0ff', 2.2, 0.2);
      glow.position.y = 0.3;
      g.add(glow);
      this.animated.push({ kind: 'runeSlot', obj: glow });
      this.group.add(g);
    }
  }

  _buildVegetation() {
    const trees = buildTreeInstances(this.treeList);
    this.group.add(trees);
    this.trees = trees;
    const rocks = buildRockInstances(this.rockList);
    this.group.add(rocks);
    this.rocks = rocks;
    // Кусты для густоты
    const bushGeo = new THREE.IcosahedronGeometry(0.75, 0);
    const bushMat = new THREE.MeshStandardMaterial({ color: '#3d5c30', roughness: 0.95, flatShading: true });
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, 220);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const rnd = mulberry32(8812);
    let n = 0;
    let guard = 0;
    while (n < 220 && guard++ < 3000) {
      const x = (rnd() * 2 - 1) * 82, z = (rnd() * 2 - 1) * 82;
      if (laneDistanceAt(x, z) < 6.5 || riverDistance(x, z) < 6.5 || baseDistance(x, z) < 25) continue;
      p.set(x, heightAt(x, z) + 0.2, z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * TAU);
      s.set(0.7 + rnd() * 0.9, 0.5 + rnd() * 0.5, 0.7 + rnd() * 0.9);
      m.compose(p, q, s);
      bushes.setMatrixAt(n++, m);
    }
    bushes.count = n;
    bushes.instanceMatrix.needsUpdate = true;
    bushes.castShadow = true;
    this.group.add(bushes);
    // Цветы — маленькие светящиеся точки
    const flowerGeo = new THREE.BufferGeometry();
    const fpos = [];
    const fcol = [];
    const c = new THREE.Color();
    for (let i = 0; i < 900; i++) {
      const x = (rnd() * 2 - 1) * 80, z = (rnd() * 2 - 1) * 80;
      if (laneDistanceAt(x, z) < 4.5 || baseDistance(x, z) < 22) continue;
      fpos.push(x, heightAt(x, z) + 0.16, z);
      c.setHSL(0.16 + rnd() * 0.55, 0.6, 0.62);
      fcol.push(c.r, c.g, c.b);
    }
    flowerGeo.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3));
    flowerGeo.setAttribute('color', new THREE.Float32BufferAttribute(fcol, 3));
    const flowers = new THREE.Points(flowerGeo, new THREE.PointsMaterial({
      size: 0.18, vertexColors: true, transparent: true, opacity: 0.9,
      map: glowSprite('#fff', 0.1).material.map, depthWrite: false, alphaTest: 0.1,
    }));
    this.group.add(flowers);
  }

  _buildRoshanPit() {
    const p = ROSHAN_POS;
    const g = new THREE.Group();
    g.position.set(p.x, heightAt(p.x, p.z), p.z);
    const rock = stoneMaterial('#6a6458');
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * TAU;
      const h = 2.6 + (i % 3) * 1.3;
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, h, 6), rock);
      stone.position.set(Math.cos(a) * 10.5, h / 2 - 0.2, Math.sin(a) * 10.5);
      stone.rotation.y = a;
      g.add(stone);
      if (i % 2 === 0) {
        const skull = new THREE.Mesh(new THREE.SphereGeometry(0.42, 7, 5), new THREE.MeshStandardMaterial({ color: '#d4c8a8', roughness: 0.9 }));
        skull.position.set(Math.cos(a) * 10.5, h + 0.1, Math.sin(a) * 10.5);
        skull.scale.set(0.9, 1, 0.8);
        g.add(skull);
      }
    }
    // Цепи и кости
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * TAU;
      const r = 3 + Math.random() * 6;
      const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7 + Math.random(), 5), new THREE.MeshStandardMaterial({ color: '#cfc4a4', roughness: 0.9 }));
      bone.position.set(Math.cos(a) * r, 0.1, Math.sin(a) * r);
      bone.rotation.z = Math.PI / 2;
      bone.rotation.y = Math.random() * TAU;
      g.add(bone);
    }
    const brazier = new THREE.Group();
    brazier.position.set(-7, 0, 7);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.35, 0.6, 8), metalMaterial('#5a5248'));
    bowl.position.y = 1.6;
    brazier.add(bowl);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.8, 6), metalMaterial('#4a443c'));
    pole.position.y = 0.8;
    brazier.add(pole);
    const flame = glowSprite('#ff7a3a', 2.2, 0.65);
    flame.position.y = 2.2;
    brazier.add(flame);
    flame.userData.phase = Math.random() * TAU;
    this.animated.push({ kind: 'flame', obj: flame, baseScale: 2.2 });
    g.add(brazier);
    const glow = glowSprite('#ff6a3a', 9, 0.14);
    glow.position.y = 1.2;
    g.add(glow);
    this.group.add(g);
    this.roshanPit = g;
  }

  _buildAmbient() {
    const rnd = mulberry32(6767);
    const make = (count, color, size, yBase, area) => {
      const geo = new THREE.BufferGeometry();
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        arr[i * 3] = (rnd() * 2 - 1) * area;
        arr[i * 3 + 1] = yBase + rnd() * 5;
        arr[i * 3 + 2] = (rnd() * 2 - 1) * area;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const mat = new THREE.PointsMaterial({
        color, size, map: glowSprite(color, 0.1).material.map,
        transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending,
        depthWrite: false, sizeAttenuation: true, toneMapped: false,
      });
      const pts = new THREE.Points(geo, mat);
      this.group.add(pts);
      return { pts, arr, geo };
    };
    this.fireflies = [
      make(90, '#d8ff9a', 0.3, 0.8, 70),
      make(50, '#a8e0ff', 0.24, 0.6, 76),
    ];
  }

  _makeMinimap() {
    const S = 512;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const ctx = c.getContext('2d');
    ctx.drawImage(this.groundCanvas, 0, 0, S, S);
    // Рамка
    ctx.strokeStyle = 'rgba(200,180,130,0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, S - 3, S - 3);
    // Метки лагерей
    for (const camp of CAMPS) {
      const x = (camp.x + MAP_HALF) / MAP_SIZE * S;
      const y = (camp.z + MAP_HALF) / MAP_SIZE * S;
      ctx.fillStyle = camp.tier === 3 ? 'rgba(255,140,80,0.85)' : camp.tier === 2 ? 'rgba(220,190,120,0.75)' : 'rgba(180,180,140,0.6)';
      ctx.beginPath(); ctx.arc(x, y, camp.tier === 3 ? 4 : 3, 0, TAU); ctx.fill();
    }
    // Рошан
    {
      const x = (ROSHAN_POS.x + MAP_HALF) / MAP_SIZE * S;
      const y = (ROSHAN_POS.z + MAP_HALF) / MAP_SIZE * S;
      ctx.fillStyle = 'rgba(255,110,70,0.9)';
      ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill();
    }
    // Руны
    for (const r of RUNE_SPOTS) {
      const x = (r.x + MAP_HALF) / MAP_SIZE * S;
      const y = (r.z + MAP_HALF) / MAP_SIZE * S;
      ctx.fillStyle = 'rgba(200,160,255,0.9)';
      ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
    }
    // Базы
    for (const b of [RADIANT_BASE, DIRE_BASE]) {
      const x = (b.x + MAP_HALF) / MAP_SIZE * S;
      const y = (b.z + MAP_HALF) / MAP_SIZE * S;
      const col = b === RADIANT_BASE ? 'rgba(120,210,150,0.85)' : 'rgba(230,120,100,0.85)';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, 13, 0, TAU); ctx.stroke();
    }
    return c;
  }

  worldToMinimap(x, z, size) {
    return {
      x: (x + MAP_HALF) / MAP_SIZE * size,
      y: (z + MAP_HALF) / MAP_SIZE * size,
    };
  }

  update(dt, time) {
    this.time = time;
    if (this.water) {
      this.water.material.normalMap.offset.x = time * 0.008;
      this.water.material.normalMap.offset.y = time * 0.011;
      this.water.material.opacity = 0.74 + Math.sin(time * 0.9) * 0.04;
    }
    for (const a of this.animated) {
      if (a.kind === 'flame') {
        const f = 0.85 + Math.sin(time * 6 + a.obj.userData.phase) * 0.12 + Math.sin(time * 11 + a.obj.userData.phase * 2) * 0.06;
        a.obj.scale.setScalar(a.baseScale * f);
        a.obj.material.opacity = 0.55 + Math.sin(time * 7 + a.obj.userData.phase) * 0.15;
      } else if (a.kind === 'glint') {
        a.obj.material.opacity = 0.05 + Math.abs(Math.sin(time * 0.8 + a.obj.userData.phase)) * 0.22;
        a.obj.position.x = a.obj.userData.baseX + Math.sin(time * 0.4 + a.obj.userData.phase) * 0.9;
        a.obj.position.z = a.obj.userData.baseZ + Math.cos(time * 0.35 + a.obj.userData.phase) * 0.9;
      } else if (a.kind === 'baseRing') {
        a.obj.material.opacity = a.base + Math.sin(time * 1.2) * 0.06;
        a.obj.rotation.z += dt * 0.05;
      } else if (a.kind === 'runeSlot') {
        a.obj.material.opacity = 0.12 + Math.sin(time * 1.6) * 0.07;
      } else if (a.kind === 'prop') {
        updatePropModel(a.obj, dt, time);
      }
    }
    for (const f of this.fireflies) {
      const arr = f.arr;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += Math.sin(time * 0.5 + i) * dt * 0.18;
        arr[i + 1] += Math.sin(time * 0.7 + i * 0.7) * dt * 0.12;
        arr[i + 2] += Math.cos(time * 0.45 + i * 0.5) * dt * 0.18;
        if (arr[i + 1] < 0.4) arr[i + 1] = 4.5;
      }
      f.geo.attributes.position.needsUpdate = true;
    }
    if (this.trees) {
      // лёгкое покачивание крон
      const meshes = this.trees.userData.instances;
      if (meshes && !this._treeBase) {
        this._treeBase = {};
        for (const key of ['l1', 'l2', 'l3']) {
          this._treeBase[key] = meshes[key].instanceMatrix.array.slice();
        }
      }
      if (this._treeBase) {
        const m = new THREE.Matrix4();
        for (const key of ['l1', 'l2', 'l3']) {
          const mesh = meshes[key];
          const base = this._treeBase[key];
          const arr = mesh.instanceMatrix.array;
          for (let i = 0; i < mesh.count; i++) {
            const off = i * 16;
            const sway = Math.sin(time * 0.9 + i * 0.7) * 0.008;
            m.fromArray(base, off);
            m.elements[0] += sway;
            m.elements[4] += sway * 0.5;
            m.toArray(arr, off);
          }
          mesh.instanceMatrix.needsUpdate = true;
        }
      }
    }
  }
}
