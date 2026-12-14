// Процедурные модели крипов, строений, Рошана, деревьев и декораций.
import * as THREE from 'three';
import {
  heroMaterial, clothMaterial, metalMaterial, glowMaterial, glowSprite,
  stoneMaterial, barkMaterial, runeTexture, shadowTexture, particleTexture,
} from '../core/textures.js';
import { mulberry32 } from '../core/utils.js';

const TEAM_COLORS = {
  radiant: { main: '#4d8fc4', accent: '#e0c46a', glow: '#8fe0ff', dark: '#22394a' },
  dire: { main: '#a84a42', accent: '#d8a05a', glow: '#ff8a5a', dark: '#3a2020' },
  neutral: { main: '#7a7258', accent: '#c8b070', glow: '#ffd27a', dark: '#2e2a20' },
};

const cache = new Map();
function geom(key, make) {
  if (cache.has(key)) return cache.get(key);
  const g = make();
  cache.set(key, g);
  return g;
}
const box = (w, h, d) => geom(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (rt, rb, h, s = 8, open = false) => geom(`c${rt}|${rb}|${h}|${s}|${open}`, () => new THREE.CylinderGeometry(rt, rb, h, s, 1, open));
const sph = (r, s = 8, t = 6) => geom(`s${r}|${s}|${t}`, () => new THREE.SphereGeometry(r, s, t));
const cone = (r, h, s = 7) => geom(`k${r}|${h}|${s}`, () => new THREE.ConeGeometry(r, h, s));
const ico = (r, d = 0) => geom(`i${r}|${d}`, () => new THREE.IcosahedronGeometry(r, d));
const torus = (r, t, rs = 6, ts = 18, arc = Math.PI * 2) => geom(`t${r}|${t}|${rs}|${ts}|${arc}`, () => new THREE.TorusGeometry(r, t, rs, ts, arc));

function add(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function addGlow(parent, r, color, x, y, z) {
  const m = add(parent, sph(r, 7, 5), glowMaterial(color), x, y, z);
  m.castShadow = false;
  return m;
}
function addShadow(parent, scale = 2) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: shadowTexture(), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }));
  s.scale.set(scale, scale, 1);
  s.position.y = 0.02;
  parent.add(s);
  return s;
}
function addRing(parent, radius, color, opacity = 0.6) {
  const r = new THREE.Mesh(new THREE.RingGeometry(radius * 0.86, radius, 36), new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
  }));
  r.rotation.x = -Math.PI / 2;
  r.position.y = 0.03;
  parent.add(r);
  return r;
}
function boneBetween(parent, a, b, r1, r2, mat, segs = 6) {
  const va = new THREE.Vector3(a.x, a.y, a.z), vb = new THREE.Vector3(b.x, b.y, b.z);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const m = add(parent, cyl(r1, r2, len, segs), mat, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}
function banner(parent, color, accent, x, y, z, w = 0.5, h = 1.4) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  add(g, cyl(0.025, 0.025, h + 0.6, 5), metalMaterial('#7a6a54'), 0, 0, 0);
  const cloth = add(g, new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({
    color, roughness: 0.9, side: THREE.DoubleSide,
  }), w / 2 + 0.02, 0.15, 0);
  cloth.rotation.y = 0.18;
  add(g, new THREE.PlaneGeometry(w * 0.7, 0.06), metalMaterial(accent), w * 0.36, 0.08, 0.005);
  return g;
}

// ──────────────── Крипы и нейтралы ────────────────
export function buildCreepModel(type = 'melee', team = 'radiant', opts = {}) {
  const c = TEAM_COLORS[team] || TEAM_COLORS.neutral;
  const root = new THREE.Group();
  const teamMat = clothMaterial(c.main);
  const accentMat = metalMaterial(c.accent);
  const skinMat = heroMaterial(opts.skin || (team === 'dire' ? '#8a6048' : '#c09068'), { roughness: 0.9 });
  const darkMat = clothMaterial(c.dark);
  addShadow(root, type === 'siege' ? 2.2 : 1.25);

  if (type === 'siege') {
    add(root, box(1.4, 0.35, 2.0), darkMat, 0, 0.55, 0);
    for (const s of [-1, 1]) for (const f of [-1, 1]) {
      const wheel = add(root, torus(0.42, 0.12, 6, 14), metalMaterial('#5a5040'), s * 0.82, 0.45, f * 0.6);
      wheel.rotation.y = Math.PI / 2;
    }
    add(root, box(0.6, 0.5, 0.8), teamMat, 0, 0.95, -0.2);
    const barrel = add(root, cyl(0.18, 0.24, 1.2, 8), metalMaterial('#5a5a58'), 0, 1.15, 0.35);
    barrel.rotation.x = Math.PI / 2;
    add(root, torus(0.2, 0.05, 5, 10), accentMat, 0, 1.15, 0.9).rotation.x = Math.PI / 2;
    banner(root, c.main, c.accent, -0.55, 1.4, -0.7, 0.45, 1.0);
    return root;
  }

  const legH = 0.52;
  const bodyY = 0.95;
  // ноги
  for (const s of [-1, 1]) {
    add(root, cyl(0.07, 0.09, legH, 6), darkMat, s * 0.13, legH / 2, 0);
    add(root, box(0.13, 0.08, 0.22), metalMaterial('#6a5e4c'), s * 0.13, 0.04, 0.05);
  }
  // торс
  add(root, cyl(0.24, 0.3, 0.62, 7), teamMat, 0, bodyY, 0);
  add(root, box(0.34, 0.3, 0.18), accentMat, 0, bodyY + 0.08, 0.16);
  // голова
  add(root, sph(0.17, 8, 6), skinMat, 0, bodyY + 0.47, 0);
  add(root, cyl(0.18, 0.2, 0.12, 8), metalMaterial('#8a8a84'), 0, bodyY + 0.55, 0);
  add(root, box(0.03, 0.09, 0.12), metalMaterial('#8a8a84'), 0, bodyY + 0.48, 0.14);
  addGlow(root, 0.018, c.glow, -0.06, bodyY + 0.48, 0.15);
  addGlow(root, 0.018, c.glow, 0.06, bodyY + 0.48, 0.15);
  // наплечники
  for (const s of [-1, 1]) add(root, sph(0.1, 7, 5), accentMat, s * 0.26, bodyY + 0.25, 0);
  if (type === 'ranged') {
    // лук и колчан
    const bow = add(root, torus(0.34, 0.022, 5, 14, Math.PI * 1.2), heroMaterial('#7a5a36', { roughness: 0.85 }), -0.28, bodyY + 0.1, 0.18);
    bow.rotation.z = Math.PI / 2;
    add(root, box(0.16, 0.42, 0.14), darkMat, 0.22, bodyY + 0.16, -0.18).rotation.z = -0.25;
    for (let i = 0; i < 3; i++) add(root, cyl(0.008, 0.008, 0.4, 4), heroMaterial('#c8b890'), 0.2 + i * 0.03, bodyY + 0.4, -0.2).rotation.x = 0.2;
  } else {
    // меч и щит
    const sword = add(root, box(0.055, 0.7, 0.018), metalMaterial('#b8b8b0'), 0.32, bodyY + 0.05, 0.18);
    sword.rotation.z = -0.25;
    add(root, box(0.2, 0.04, 0.05), accentMat, 0.28, bodyY - 0.22, 0.18).rotation.z = -0.25;
    const shield = add(root, cyl(0.26, 0.3, 0.06, 10), teamMat, -0.28, bodyY + 0.08, 0.22);
    shield.rotation.x = Math.PI / 2;
    add(root, new THREE.TorusGeometry(0.24, 0.025, 5, 12), accentMat, -0.28, bodyY + 0.08, 0.26);
  }
  addRing(root, 0.48, team === 'radiant' ? '#58c48a' : '#d85a4a', 0.3);
  root.userData.headY = 2.0;
  return root;
}

export function buildNeutralModel(kind = 'wolf', tier = 1, team = 'neutral') {
  const c = TEAM_COLORS.neutral;
  const root = new THREE.Group();
  addShadow(root, tier === 3 ? 2.8 : tier === 2 ? 1.9 : 1.4);
  const scale = tier === 3 ? 1.45 : tier === 2 ? 1.15 : 1;
  root.scale.setScalar(scale);
  const fur = heroMaterial(kind === 'dragon' ? '#6a4a5a' : kind === 'golem' ? '#7a7a70' : '#7a6a50', { roughness: 0.9 });
  const dark = heroMaterial('#3a3028', { roughness: 0.95 });
  const bone = heroMaterial('#d8c8a8', { roughness: 0.8 });
  const glow = tier === 3 ? '#ff9a5a' : '#d8c080';

  if (kind === 'wolf' || kind === 'bear' || kind === 'dominated') {
    const big = kind === 'bear';
    const bodyR = big ? 0.55 : 0.38;
    const body = add(root, ico(bodyR, 0), fur, 0, 0.72, 0);
    body.scale.set(1.4, 0.9, 1.8);
    add(root, sph(big ? 0.32 : 0.24, 8, 6), fur, 0, 0.72, big ? 0.62 : 0.55);
    add(root, box(big ? 0.2 : 0.15, 0.15, 0.28), dark, 0, 0.58, big ? 0.88 : 0.78);
    addGlow(root, 0.025, glow, -0.1, 0.76, big ? 0.84 : 0.75);
    addGlow(root, 0.025, glow, 0.1, 0.76, big ? 0.84 : 0.75);
    for (const s of [-1, 1]) {
      add(root, cone(big ? 0.12 : 0.09, big ? 0.18 : 0.24, 5), fur, s * 0.2, big ? 1.02 : 0.92, 0.48).rotation.z = s * -0.3;
      for (let i = 0; i < 2; i++) add(root, cyl(0.07, 0.075, 0.45, 5), dark, s * 0.32, 0.28, -0.25 + i * 0.5);
    }
    const tail = add(root, cone(0.1, 0.65, 5), fur, 0, 0.65, -0.75);
    tail.rotation.x = -0.9;
    if (kind === 'dominated') {
      add(root, new THREE.TorusGeometry(0.25, 0.035, 5, 12), metalMaterial('#c8a050'), 0, 0.85, 0.63).rotation.x = Math.PI / 2;
    }
    root.userData.headY = 1.5;
    return root;
  }
  if (kind === 'kobold') {
    add(root, sph(0.28, 8, 6), fur, 0, 0.55, 0).scale.set(0.9, 1, 0.8);
    add(root, sph(0.2, 8, 6), fur, 0, 0.95, 0.08);
    add(root, cone(0.06, 0.2, 5), bone, -0.12, 1.12, 0.02).rotation.z = -0.3;
    add(root, cone(0.06, 0.2, 5), bone, 0.12, 1.12, 0.02).rotation.z = 0.3;
    addGlow(root, 0.02, glow, -0.06, 0.96, 0.22);
    addGlow(root, 0.02, glow, 0.06, 0.96, 0.22);
    for (const s of [-1, 1]) add(root, cyl(0.05, 0.06, 0.32, 5), dark, s * 0.15, 0.25, 0);
    const pick = add(root, cyl(0.03, 0.035, 0.7, 5), heroMaterial('#6a4a30'), 0.3, 0.5, 0.1);
    pick.rotation.z = -0.35;
    add(root, box(0.35, 0.06, 0.08), metalMaterial('#8a8a80'), 0.42, 0.82, 0.1).rotation.z = 0.2;
    root.userData.headY = 1.5;
    return root;
  }
  if (kind === 'troll' || kind === 'satyr') {
    const big = kind === 'troll';
    add(root, cyl(0.28, 0.36, big ? 0.95 : 0.7, 7), fur, 0, big ? 1.0 : 0.85, 0);
    add(root, sph(0.24, 8, 6), fur, 0, big ? 1.65 : 1.45, 0.05);
    add(root, box(0.24, 0.16, 0.2), dark, 0, big ? 1.55 : 1.36, 0.2);
    for (const s of [-1, 1]) {
      add(root, cone(0.05, big ? 0.32 : 0.26, 5), bone, s * 0.2, big ? 1.82 : 1.6, 0.02).rotation.z = s * -0.35;
      add(root, cyl(0.07, 0.08, 0.5, 5), dark, s * 0.2, 0.28, 0);
      add(root, sph(0.1, 6, 5), fur, s * 0.38, big ? 1.0 : 0.85, 0);
      addGlow(root, 0.02, glow, s * 0.08, big ? 1.65 : 1.45, 0.26);
    }
    if (kind === 'troll') {
      const club = add(root, cyl(0.08, 0.15, 1.2, 6), heroMaterial('#6a5236'), 0.55, 0.75, 0.15);
      club.rotation.z = -0.25;
      add(root, ico(0.22, 0), dark, 0.68, 1.3, 0.15);
    } else {
      const staff = add(root, cyl(0.025, 0.035, 1.6, 5), heroMaterial('#6a4a30'), -0.5, 0.9, 0.1);
      staff.rotation.z = 0.12;
      addGlow(root, 0.1, glow, -0.55, 1.65, 0.1);
    }
    root.userData.headY = kind === 'troll' ? 2.4 : 2.1;
    return root;
  }
  if (kind === 'golem' || kind === 'rock_golem') {
    const mat = stoneMaterial('#7a7a70');
    add(root, ico(0.55, 0), mat, 0, 0.9, 0).scale.set(1.1, 1.0, 0.85);
    add(root, ico(0.35, 0), mat, 0, 1.55, 0.08);
    addGlow(root, 0.04, glow, -0.13, 1.6, 0.32);
    addGlow(root, 0.04, glow, 0.13, 1.6, 0.32);
    for (const s of [-1, 1]) {
      const arm = add(root, ico(0.2, 0), mat, s * 0.55, 1.0, 0);
      arm.scale.set(0.8, 1.5, 0.8);
      add(root, ico(0.25, 0), mat, s * 0.3, 0.25, 0);
    }
    const crack = add(root, box(0.03, 0.3, 0.03), glowMaterial(glow), 0.2, 1.1, 0.4);
    crack.rotation.z = 0.4;
    root.userData.headY = 2.2;
    return root;
  }
  if (kind === 'dragon') {
    const body = add(root, ico(0.52, 1), fur, 0, 1.0, 0);
    body.scale.set(1.0, 0.85, 1.5);
    const neck = add(root, cyl(0.16, 0.24, 0.7, 6), fur, 0, 1.45, 0.5);
    neck.rotation.x = 0.5;
    add(root, sph(0.26, 8, 6), fur, 0, 1.72, 0.85).scale.set(1, 0.9, 1.2);
    addGlow(root, 0.035, '#ff7a3a', -0.1, 1.76, 1.05);
    addGlow(root, 0.035, '#ff7a3a', 0.1, 1.76, 1.05);
    for (const s of [-1, 1]) {
      add(root, cone(0.06, 0.25, 5), bone, s * 0.15, 1.95, 0.8).rotation.z = s * -0.25;
      const wing = new THREE.Group();
      wing.position.set(s * 0.35, 1.25, 0);
      root.add(wing);
      for (let i = 0; i < 3; i++) add(wing, cone(0.05, 0.8 - i * 0.15, 4), fur, s * (0.25 + i * 0.1), 0.1, 0).rotation.z = s * (-0.7 - i * 0.2);
      for (let i = 0; i < 2; i++) add(root, cyl(0.1, 0.12, 0.42, 5), fur, s * 0.26, 0.3, -0.2 + i * 0.45);
      add(root, cone(0.08, 0.3, 5), fur, s * 0.2, 1.0, -0.7).rotation.x = -0.8;
    }
    const tail = add(root, cyl(0.08, 0.14, 0.9, 6), fur, 0, 0.9, -0.8);
    tail.rotation.x = -1.0;
    root.userData.headY = 2.8;
    return root;
  }
  // fallback
  add(root, sph(0.4, 8, 6), fur, 0, 0.7, 0);
  root.userData.headY = 1.3;
  return root;
}

export function buildSummonModel(kind, team = 'radiant') {
  const c = TEAM_COLORS[team] || TEAM_COLORS.radiant;
  if (kind === 'turret') {
    const root = new THREE.Group();
    addShadow(root, 1.2);
    add(root, cyl(0.5, 0.65, 0.25, 10), metalMaterial('#5a5a54'), 0, 0.12, 0);
    add(root, cyl(0.24, 0.38, 0.7, 8), metalMaterial('#7a7a70'), 0, 0.55, 0);
    const head = new THREE.Group();
    head.position.y = 1.0;
    root.add(head);
    add(head, box(0.5, 0.36, 0.5), metalMaterial('#88887c'));
    add(head, cyl(0.09, 0.09, 0.6, 7), metalMaterial('#5a5a50'), 0, 0, 0.4).rotation.x = Math.PI / 2;
    addGlow(head, 0.08, c.glow, 0, 0.02, 0.3);
    add(root, new THREE.TorusGeometry(0.3, 0.03, 5, 12), metalMaterial(c.accent), 0, 0.35, 0).rotation.x = Math.PI / 2;
    addRing(root, 0.6, team === 'radiant' ? '#58c48a' : '#d85a4a', 0.4);
    root.userData.head = head;
    root.userData.headY = 1.6;
    return root;
  }
  if (kind === 'spirit') {
    const root = new THREE.Group();
    addShadow(root, 1.3);
    const mat = new THREE.MeshStandardMaterial({
      color: team === 'dire' ? '#a87ac8' : '#8ac8e8', transparent: true, opacity: 0.6,
      roughness: 0.3, emissive: new THREE.Color(c.glow), emissiveIntensity: 0.5,
    });
    add(root, ico(0.26, 0), mat, 0, 1.0, 0);
    add(root, cone(0.3, 0.8, 8), mat, 0, 0.55, 0).rotation.x = Math.PI;
    addGlow(root, 0.03, '#ffffff', -0.08, 1.05, 0.2);
    addGlow(root, 0.03, '#ffffff', 0.08, 1.05, 0.2);
    const halo = add(root, torus(0.32, 0.018, 5, 16), glowMaterial(c.glow), 0, 1.35, 0);
    halo.rotation.x = Math.PI / 2;
    root.userData.float = true;
    root.userData.headY = 1.8;
    return root;
  }
  if (kind.startsWith('skeleton')) {
    const isKing = kind === 'skeleton_king';
    const isMage = kind === 'skeleton_mage';
    const isArcher = kind === 'skeleton_archer';
    const root = new THREE.Group();
    addShadow(root, isKing ? 2 : 1.2);
    const boneMat = heroMaterial('#d8d0b8', { roughness: 0.8 });
    const armorMat = metalMaterial(isKing ? '#c8a050' : '#8a8a80');
    const clothMat = clothMaterial(isKing ? c.main : '#3a3a44');
    const sc = isKing ? 1.45 : isMage ? 1.05 : 1;
    root.scale.setScalar(sc);
    for (const s of [-1, 1]) {
      add(root, cyl(0.045, 0.055, 0.48, 5), boneMat, s * 0.1, 0.24, 0);
      add(root, box(0.12, 0.06, 0.2), boneMat, s * 0.1, 0.03, 0.04);
    }
    add(root, box(0.1, 0.55, 0.08), boneMat, 0, 0.62, 0);
    for (let i = 0; i < 3; i++) add(root, box(0.3, 0.035, 0.16), boneMat, 0, 0.52 + i * 0.1, 0);
    add(root, sp(0.19, 8, 6), boneMat, 0, 1.02, 0.02);
    add(root, box(0.16, 0.1, 0.18), boneMat, 0, 0.9, 0.04);
    for (const s of [-1, 1]) {
      addGlow(root, 0.025, isKing ? '#ffb050' : '#7affc8', s * 0.07, 1.04, 0.17);
      add(root, cyl(0.035, 0.04, 0.4, 5), boneMat, s * 0.2, 0.72, 0);
    }
    if (isKing) {
      add(root, cyl(0.18, 0.2, 0.09, 8), armorMat, 0, 1.18, 0).scale.z = 0.9;
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2;
        add(root, cone(0.035, 0.18, 4), armorMat, Math.cos(a) * 0.16, 1.27, Math.sin(a) * 0.15);
      }
      add(root, box(0.18, 0.34, 0.08), armorMat, 0, 0.72, 0.11);
      const sword = add(root, box(0.1, 1.0, 0.02), metalMaterial('#d8d8c8'), 0.36, 0.65, 0.14);
      sword.rotation.z = -0.2;
      add(root, box(0.3, 0.05, 0.08), armorMat, 0.32, 0.19, 0.14).rotation.z = -0.2;
    } else if (isArcher) {
      const bow = add(root, torus(0.3, 0.02, 5, 12, Math.PI * 1.2), heroMaterial('#6a5236'), -0.28, 0.7, 0.15);
      bow.rotation.z = Math.PI / 2;
    } else if (isMage) {
      add(root, cone(0.28, 0.62, 8), clothMat, 0, 0.35, 0);
      const staff = add(root, cyl(0.02, 0.03, 1.2, 5), heroMaterial('#5a4a38'), -0.28, 0.72, 0.12);
      staff.rotation.z = 0.1;
      addGlow(root, 0.07, '#9affd8', -0.33, 1.32, 0.12);
    } else {
      const sword = add(root, box(0.06, 0.55, 0.02), metalMaterial('#b8b8ac'), 0.3, 0.55, 0.12);
      sword.rotation.z = -0.3;
    }
    root.userData.headY = 1.6 * sc;
    return root;
  }
  if (kind === 'bear' || kind === 'elder_bear' || kind === 'dominated') {
    const root = buildNeutralModel('bear', kind === 'elder_bear' ? 3 : 2, team);
    root.scale.multiplyScalar(kind === 'elder_bear' ? 1.3 : 1);
    add(root, new THREE.TorusGeometry(0.32, 0.045, 5, 12), clothMaterial(c.main), 0, 0.86, 0.62).rotation.x = Math.PI / 2;
    addGlow(root, 0.03, c.glow, 0, 1.2, 0.72);
    root.userData.headY = 1.8 * (kind === 'elder_bear' ? 1.3 : 1);
    return root;
  }
  // rock golem
  const root = buildNeutralModel('golem', 3, team);
  add(root, new THREE.TorusGeometry(0.55, 0.05, 5, 14), glowMaterial(c.glow), 0, 0.6, 0).rotation.x = Math.PI / 2;
  return root;
}
function sp(r, s, t) { return sph(r, s, t); }

// ──────────────── Строения ────────────────
export function buildTower(team = 'radiant', tier = 1) {
  const c = TEAM_COLORS[team];
  const root = new THREE.Group();
  addShadow(root, 4);
  const scale = 0.85 + tier * 0.1;
  root.scale.setScalar(scale);
  addRing(root, 2.5, c.glow, 0.22);

  // Фундамент
  add(root, cyl(2.2, 2.6, 0.7, 10), stoneMaterial('#7a7468'), 0, 0.35, 0);
  add(root, cyl(1.9, 2.2, 0.45, 10), stoneMaterial('#8a8478'), 0, 0.8, 0);
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    add(root, box(0.35, 0.6, 0.6), stoneMaterial('#686256'), Math.cos(a) * 2.2, 0.3, Math.sin(a) * 2.2).rotation.y = a;
  }
  // Ствол
  add(root, cyl(1.5, 1.85, 1.4, 8), stoneMaterial('#8a8478'), 0, 1.5, 0);
  add(root, cyl(1.25, 1.5, 2.4, 8), stoneMaterial('#928c80'), 0, 3.3, 0);
  // Кольца и грани
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2;
    const buttress = add(root, box(0.3, 2.6, 0.7), stoneMaterial('#787264'), Math.cos(a) * 1.42, 2.6, Math.sin(a) * 1.42);
    buttress.rotation.y = a;
  }
  const band = add(root, torus(1.35, 0.09, 6, 14), metalMaterial(c.accent), 0, 4.6, 0);
  band.rotation.x = Math.PI / 2;
  // Зубцы
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    add(root, box(0.34, 0.5, 0.5), stoneMaterial('#9a9488'), Math.cos(a) * 1.15, 4.95, Math.sin(a) * 1.15).rotation.y = -a;
  }
  // Кристалл
  const crystal = add(root, ico(0.62, 1), new THREE.MeshStandardMaterial({
    color: c.glow, emissive: new THREE.Color(c.glow), emissiveIntensity: 1.6,
    metalness: 0.2, roughness: 0.15, transparent: true, opacity: 0.95,
  }), 0, 5.55, 0);
  crystal.scale.set(0.8, 1.5, 0.8);
  root.userData.crystal = crystal;
  const glow = glowSprite(c.glow, 4, 0.5);
  glow.position.y = 5.55;
  root.add(glow);
  root.userData.glow = glow;
  // Флаги
  banner(root, c.main, c.accent, -1.55, 3.4, 0, 0.65, 1.6);
  banner(root, c.main, c.accent, 1.55, 3.4, 0, 0.65, 1.6);
  // Руны на основании
  const rune = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({
    map: runeTexture(), color: c.glow, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  }));
  rune.rotation.x = -Math.PI / 2;
  rune.position.y = 0.88;
  root.add(rune);
  root.userData.rune = rune;
  root.userData.headY = 8.2 * scale;
  root.userData.radius = 2.2 * scale;
  return root;
}

export function buildBarracks(team = 'radiant', ranged = false) {
  const c = TEAM_COLORS[team];
  const root = new THREE.Group();
  addShadow(root, 4.2);
  addRing(root, 3.2, c.main, 0.3);
  add(root, box(1.0, 0.5, 4.6), stoneMaterial('#6e685c'), 0, 0.25, 0);
  add(root, box(4.0, 0.4, 5.0), stoneMaterial('#847e70'), 0, 0.45, 0);
  // Стены
  add(root, box(3.6, 2.2, 4.2), stoneMaterial('#8d8678'), 0, 1.5, 0);
  add(root, box(3.8, 0.35, 4.4), metalMaterial(c.accent), 0, 2.55, 0);
  for (let i = 0; i < 3; i++) {
    add(root, box(0.4, 0.8, 0.25), stoneMaterial('#9a9386'), -1.2 + i * 1.2, 3.0, 2.1);
    add(root, box(0.4, 0.8, 0.25), stoneMaterial('#9a9386'), -1.2 + i * 1.2, 3.0, -2.1);
  }
  // Крыша
  const roof = add(root, cone(3.1, 2.4, 4), clothMaterial(c.main), 0, 3.9, 0);
  roof.rotation.y = Math.PI / 4;
  roof.scale.z = 1.25;
  add(root, box(0.3, 0.4, 0.3), metalMaterial(c.accent), 0, 5.15, 0);
  // Дверь
  add(root, box(1.0, 1.5, 0.15), clothMaterial(c.dark), 0, 1.15, 2.14);
  add(root, new THREE.TorusGeometry(0.55, 0.05, 5, 12, Math.PI), metalMaterial(c.accent), 0, 1.92, 2.16);
  // Окна-бойницы
  for (const s of [-1, 1]) add(root, box(0.35, 0.55, 0.12), glowMaterial(c.glow), s * 1.2, 1.8, 2.16);
  // Баннеры
  banner(root, c.main, c.accent, -2.2, 2.4, 1.3, 0.55, 1.5);
  banner(root, c.main, c.accent, 2.2, 2.4, 1.3, 0.55, 1.5);
  if (ranged) {
    // Навес лучников
    const tower = new THREE.Group();
    tower.position.set(0, 2.3, -1.4);
    root.add(tower);
    add(tower, cyl(0.8, 1.0, 1.4, 7), stoneMaterial('#928c80'));
    const roof2 = add(tower, cone(1.3, 1.0, 7), clothMaterial(c.main), 0, 1.2, 0);
    addGlow(tower, 0.16, c.glow, 0, 1.5, 0);
    for (let i = 0; i < 3; i++) {
      const a = -0.8 + i * 0.8;
      add(tower, box(0.08, 0.7, 0.08), metalMaterial(c.accent), Math.cos(a) * 0.9, 0.2, Math.sin(a) * 0.9);
    }
  } else {
    // Горн / кузница
    const forge = add(root, cyl(0.5, 0.7, 0.6, 8), stoneMaterial('#6d6256'), 1.9, 0.7, -1.6);
    addGlow(root, 0.25, '#ff8a3a', 1.9, 1.05, -1.6);
    const hammer = add(root, box(0.12, 1.0, 0.12), heroMaterial('#6a5238'), -1.8, 1.6, 1.4);
    hammer.rotation.z = 0.4;
    add(root, box(0.4, 0.2, 0.2), metalMaterial('#88887c'), -2.05, 2.1, 1.4);
  }
  root.userData.headY = 6.6;
  root.userData.radius = 2.8;
  return root;
}

export function buildAncient(team = 'radiant') {
  const c = TEAM_COLORS[team];
  const root = new THREE.Group();
  addShadow(root, 9);
  addRing(root, 5.2, c.glow, 0.25);

  // Платформа
  add(root, cyl(5.0, 5.8, 0.8, 12), stoneMaterial('#756f62'), 0, 0.4, 0);
  add(root, cyl(4.3, 4.8, 0.5, 12), stoneMaterial('#8b8576'), 0, 0.95, 0);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    add(root, box(0.5, 0.5, 0.8), stoneMaterial('#6a6458'), Math.cos(a) * 4.6, 0.3, Math.sin(a) * 4.6).rotation.y = -a;
  }
  // Ступени
  for (let i = 0; i < 3; i++) {
    add(root, box(3.4 - i * 0.5, 0.18, 0.7), stoneMaterial('#8f8878'), 0, 0.3 + i * 0.18, 3.8 + i * 0.55);
  }

  // Корни / ствол
  const bark = team === 'radiant' ? heroMaterial('#b8aa88', { roughness: 0.9 }) : heroMaterial('#3a2c30', { roughness: 0.95 });
  const trunk = add(root, cyl(0.9, 1.8, 6.5, 9), bark, 0, 4.2, 0);
  trunk.rotation.y = 0.3;
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.2;
    const rootBone = boneBetween(root, { x: Math.cos(a) * 1.2, y: 1.2, z: Math.sin(a) * 1.2 }, { x: Math.cos(a) * 3.6, y: 0.15, z: Math.sin(a) * 3.6 }, 0.28, 0.1, bark, 6);
  }
  // Ветви
  const branchTips = [];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2;
    const mid = { x: Math.cos(a) * 1.8, y: 6.0 + (i % 3) * 0.5, z: Math.sin(a) * 1.8 };
    const tip = { x: Math.cos(a) * (4.2 + (i % 2)), y: 8.4 + (i % 3) * 0.8, z: Math.sin(a) * (4.2 + (i % 2)) };
    boneBetween(root, { x: 0, y: 5.5, z: 0 }, mid, 0.35, 0.22, bark, 6);
    boneBetween(root, mid, tip, 0.22, 0.07, bark, 5);
    branchTips.push(tip);
    for (let k = 0; k < 2; k++) {
      const ta = a + (k ? 0.5 : -0.5);
      const tt = { x: tip.x * 0.85 + Math.cos(ta) * 1.2, y: tip.y + 0.7, z: tip.z * 0.85 + Math.sin(ta) * 1.2 };
      boneBetween(root, mid, tt, 0.13, 0.04, bark, 4);
      branchTips.push(tt);
    }
  }
  // Листва / кристаллы
  const leafMat = new THREE.MeshStandardMaterial({
    color: team === 'radiant' ? '#a8c86a' : '#6a3a4a',
    roughness: 0.8, metalness: 0.05,
    emissive: new THREE.Color(team === 'radiant' ? '#d8e890' : '#ff6a4a'),
    emissiveIntensity: 0.18,
  });
  for (const t of branchTips) {
    const leaf = add(root, ico(0.9 + Math.random() * 0.7, 0), leafMat, t.x, t.y, t.z);
    leaf.scale.set(1, 0.65, 1);
  }
  // Ядро
  const coreMat = new THREE.MeshStandardMaterial({
    color: c.glow, emissive: new THREE.Color(c.glow), emissiveIntensity: 2.2,
    metalness: 0.3, roughness: 0.1, transparent: true, opacity: 0.95,
  });
  const core = add(root, ico(1.05, 1), coreMat, 0, 5.8, 0.4);
  root.userData.core = core;
  const coreGlow = glowSprite(c.glow, 8, 0.6);
  coreGlow.position.set(0, 5.8, 0.4);
  root.add(coreGlow);
  root.userData.glow = coreGlow;
  // Кольца
  const ring1 = add(root, torus(2.4, 0.06, 5, 32), glowMaterial(c.glow), 0, 5.0, 0);
  ring1.rotation.x = Math.PI / 2.3;
  root.userData.ring1 = ring1;
  const ring2 = add(root, torus(1.7, 0.04, 5, 24), glowMaterial(c.accent), 0, 6.9, 0);
  ring2.rotation.x = Math.PI / 1.7;
  root.userData.ring2 = ring2;
  // Обелиски
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    const ob = add(root, box(0.5, 3.0, 0.5), stoneMaterial('#7a7468'), Math.cos(a) * 3.3, 2.2, Math.sin(a) * 3.3);
    ob.rotation.y = -a;
    addGlow(root, 0.15, c.glow, Math.cos(a) * 3.3, 3.85, Math.sin(a) * 3.3);
  }
  root.userData.headY = 11;
  root.userData.radius = 4.6;
  return root;
}

export function buildFountain(team = 'radiant') {
  const c = TEAM_COLORS[team];
  const root = new THREE.Group();
  addShadow(root, 7);
  add(root, cyl(3.9, 4.3, 0.5, 16), stoneMaterial('#847e70'), 0, 0.25, 0);
  add(root, cyl(3.4, 3.7, 0.4, 16), stoneMaterial('#989080'), 0, 0.6, 0);
  // Вода
  const water = add(root, cyl(3.15, 3.15, 0.12, 24), new THREE.MeshStandardMaterial({
    color: team === 'radiant' ? '#5ac8e8' : '#e86a5a', emissive: new THREE.Color(c.glow),
    emissiveIntensity: 0.5, transparent: true, opacity: 0.8, roughness: 0.15, metalness: 0.2,
  }), 0, 0.78, 0);
  root.userData.water = water;
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    add(root, cyl(0.16, 0.22, 0.5, 6), stoneMaterial('#8c8474'), Math.cos(a) * 3.4, 0.95, Math.sin(a) * 3.4);
    addGlow(root, 0.07, c.glow, Math.cos(a) * 3.4, 1.25, Math.sin(a) * 3.4);
  }
  // Статуя
  const statue = new THREE.Group();
  statue.position.y = 1.2;
  root.add(statue);
  const stone = stoneMaterial(team === 'radiant' ? '#cfc6ad' : '#6a5a56');
  add(statue, cyl(0.7, 0.9, 0.5, 8), stone, 0, 0.25, 0);
  add(statue, cyl(0.28, 0.45, 1.1, 7), stone, 0, 1.0, 0);
  add(statue, sph(0.24, 8, 6), stone, 0, 1.7, 0);
  if (team === 'radiant') {
    for (const s of [-1, 1]) {
      const wing = add(statue, cone(0.3, 1.5, 4), stone, s * 0.55, 1.55, -0.1);
      wing.rotation.z = s * -0.6;
      wing.scale.z = 0.25;
    }
    const halo = add(statue, torus(0.28, 0.03, 5, 16), glowMaterial('#ffe9a0'), 0, 2.05, 0);
    halo.rotation.x = Math.PI / 2;
  } else {
    for (const s of [-1, 1]) {
      add(statue, cone(0.1, 0.5, 5), stone, s * 0.18, 1.92, 0).rotation.z = s * -0.4;
    }
    add(statue, cone(0.35, 1.0, 4), stone, 0, 1.3, -0.3).rotation.x = -0.4;
  }
  addGlow(root, 0.3, c.glow, 0, 3.1, 0);
  const fountainGlow = glowSprite(c.glow, 6, 0.4);
  fountainGlow.position.y = 2.4;
  root.add(fountainGlow);
  root.userData.glow = fountainGlow;
  for (let i = 0; i < 3; i++) {
    const ring = add(root, torus(3.0 - i * 0.5, 0.02, 4, 24), glowMaterial(c.glow), 0, 0.85 + i * 0.2, 0);
    ring.rotation.x = Math.PI / 2;
  }
  root.userData.headY = 4.0;
  root.userData.radius = 3.8;
  return root;
}

export function buildRoshan() {
  const root = new THREE.Group();
  addShadow(root, 7);
  addRing(root, 3.8, '#ff8a5a', 0.4);
  const rock = stoneMaterial('#6a6258');
  const dark = stoneMaterial('#4a443e');
  const glow = '#ff7a3a';
  // Ноги
  for (const s of [-1, 1]) {
    add(root, ico(0.85, 0), rock, s * 1.1, 1.0, 0).scale.set(0.85, 1.3, 0.9);
    add(root, ico(0.65, 0), dark, s * 1.15, 0.35, 0.3);
    for (let i = 0; i < 3; i++) add(root, cone(0.14, 0.7, 5), stoneMaterial('#c8bea8'), s * (0.9 + i * 0.18), 0.15, 0.75).rotation.x = 0.5;
  }
  // Тело
  add(root, ico(1.8, 1), rock, 0, 2.4, 0).scale.set(1.2, 1.05, 0.95);
  add(root, ico(1.2, 0), dark, 0, 3.1, 0.3);
  // Голова
  add(root, ico(0.9, 1), rock, 0, 3.6, 1.25).scale.set(1.1, 0.9, 1.0);
  add(root, box(0.7, 0.35, 0.5), dark, 0, 3.35, 1.85);
  for (const s of [-1, 1]) {
    addGlow(root, 0.07, glow, s * 0.35, 3.75, 1.9);
    const horn = add(root, cone(0.16, 1.1, 5), stoneMaterial('#c8bea8'), s * 0.72, 4.0, 1.2);
    horn.rotation.z = s * -0.5;
    horn.rotation.x = -0.3;
  }
  // Руки
  const armL = new THREE.Group();
  armL.position.set(-1.9, 3.0, 0);
  root.add(armL);
  add(armL, ico(0.7, 0), rock, 0, -0.7, 0).scale.set(0.8, 1.4, 0.8);
  add(armL, ico(0.55, 0), dark, 0, -1.7, 0.15);
  const armR = new THREE.Group();
  armR.position.set(1.9, 3.0, 0);
  root.add(armR);
  add(armR, ico(0.75, 0), rock, 0, -0.7, 0).scale.set(0.85, 1.4, 0.85);
  add(armR, ico(0.6, 0), dark, 0, -1.65, 0.2);
  // Дубина
  const club = add(armR, cyl(0.18, 0.35, 2.4, 7), heroMaterial('#5a4a38', { roughness: 0.95 }), 0.1, -2.0, 0.4);
  club.rotation.x = 0.5;
  add(armR, ico(0.55, 0), dark, 0.2, -3.1, 1.2);
  for (let i = 0; i < 6; i++) {
    const s = i % 2 ? 1 : -1;
    add(armR, cone(0.1, 0.45, 5), stoneMaterial('#c8bea8'), 0.2 + s * 0.35, -3.1 + (i % 3) * 0.25, 1.2);
  }
  add(root, ico(0.55, 0), dark, 0, 1.2, 0.9);
  add(root, ico(0.6, 0), dark, 0, 1.6, -0.9);
  const aura = glowSprite(glow, 4, 0.4);
  aura.position.set(0, 2.0, 0.7);
  root.add(aura);
  root.userData.armL = armL;
  root.userData.armR = armR;
  root.userData.headY = 5.3;
  root.userData.radius = 2.8;
  return root;
}

// ──────────────── Прочее ────────────────
export function buildWard(type = 'observer', team = 'radiant') {
  const c = TEAM_COLORS[team] || TEAM_COLORS.radiant;
  const root = new THREE.Group();
  const pole = add(root, cyl(0.035, 0.05, 1.1, 6), heroMaterial('#5a4a36'), 0, 0.55, 0);
  add(root, cyl(0.18, 0.24, 0.12, 8), stoneMaterial('#6a6258'), 0, 0.06, 0);
  const orb = add(root, sph(0.16, 8, 6), new THREE.MeshStandardMaterial({
    color: type === 'observer' ? '#8ae0ff' : '#a8ff9a',
    emissive: new THREE.Color(type === 'observer' ? '#8ae0ff' : '#a8ff9a'),
    emissiveIntensity: 1.6, transparent: true, opacity: 0.85, roughness: 0.1,
  }), 0, 1.2, 0);
  const ring = add(root, torus(0.26, 0.02, 5, 14), metalMaterial(c.accent), 0, 1.2, 0);
  ring.rotation.x = Math.PI / 2;
  if (type === 'observer') {
    const eye = add(root, box(0.22, 0.1, 0.04), glowMaterial('#b8f0ff'), 0, 1.2, 0.16);
  } else {
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2;
      add(root, cone(0.05, 0.2, 4), metalMaterial(c.accent), Math.cos(a) * 0.18, 1.38, Math.sin(a) * 0.18);
    }
  }
  addRing(root, 0.4, c.glow, 0.25);
  root.userData.headY = 1.6;
  return root;
}

export function buildRune(color = '#c8a0ff', type = 'power') {
  const root = new THREE.Group();
  const glow = glowSprite(color, 2.2, 0.55);
  glow.position.y = 0.7;
  root.add(glow);
  const shardMat = new THREE.MeshStandardMaterial({
    color, emissive: new THREE.Color(color), emissiveIntensity: 1.4,
    metalness: 0.4, roughness: 0.1, transparent: true, opacity: 0.9,
  });
  const shard = add(root, ico(0.3, 1), shardMat, 0, 0.8, 0);
  shard.scale.set(0.7, 1.6, 0.7);
  root.userData.shard = shard;
  const base = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({
    map: runeTexture(), color, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  }));
  base.rotation.x = -Math.PI / 2;
  base.position.y = 0.06;
  root.add(base);
  root.userData.base = base;
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    const p = add(root, ico(0.07, 0), glowMaterial(color), Math.cos(a) * 0.45, 0.55 + i * 0.12, Math.sin(a) * 0.45);
    p.userData.orbit = a;
  }
  root.userData.type = type;
  return root;
}

export function buildSecretShop() {
  const root = new THREE.Group();
  addShadow(root, 5);
  add(root, cyl(2.4, 2.8, 0.3, 10), stoneMaterial('#7a7468'), 0, 0.15, 0);
  const tent = add(root, cone(2.6, 2.4, 7), clothMaterial('#5a3a4a'), 0, 2.1, 0);
  tent.rotation.y = 0.3;
  add(root, cyl(0.08, 0.08, 2.4, 5), heroMaterial('#5a4a36'), 0, 1.2, 0);
  add(root, box(1.6, 0.7, 0.8), heroMaterial('#6a5238', { roughness: 0.9 }), 1.6, 0.65, 0.6);
  add(root, box(1.2, 0.5, 0.7), heroMaterial('#7a6244', { roughness: 0.9 }), 1.8, 1.05, 0.4).rotation.y = 0.3;
  addGlow(root, 0.16, '#c8a0ff', 1.6, 1.5, 0.4);
  add(root, box(0.5, 0.7, 0.05), metalMaterial('#c8b070'), 0, 1.8, 2.15).rotation.x = -0.2;
  banner(root, '#5a3a4a', '#c8b070', -2.2, 1.8, 0.2, 0.5, 1.3);
  root.userData.headY = 4;
  return root;
}

export function buildShopStall(team = 'radiant') {
  const c = TEAM_COLORS[team];
  const root = new THREE.Group();
  addShadow(root, 3.5);
  add(root, box(4.4, 0.3, 2.4), heroMaterial('#6a5238', { roughness: 0.9 }), 0, 0.15, 0);
  for (const s of [-1, 1]) {
    add(root, cyl(0.09, 0.11, 2.6, 6), heroMaterial('#5a4430'), s * 1.9, 1.4, -0.9);
  }
  const canopy = add(root, box(4.6, 0.12, 3.0), clothMaterial(c.main), 0, 2.7, 0);
  canopy.rotation.z = -0.06;
  add(root, box(4.7, 0.06, 0.2), metalMaterial(c.accent), 0, 2.78, 1.5);
  for (let i = 0; i < 4; i++) {
    add(root, box(0.5, 0.4, 0.5), heroMaterial('#7a6244'), -1.5 + i * 0.8, 0.55, 0.2).rotation.y = i * 0.3;
  }
  addGlow(root, 0.18, c.glow, 0, 2.3, 0.8);
  banner(root, c.main, c.accent, 2.35, 1.8, 0.4, 0.5, 1.2);
  root.userData.headY = 3.2;
  return root;
}

// Деревья через InstancedMesh для производительности.
export function treeGeometries() {
  const trunk = cyl(0.16, 0.3, 2.8, 5);
  trunk.translate(0, 1.4, 0);
  const leaf1 = cone(1.35, 2.6, 6);
  leaf1.translate(0, 3.4, 0);
  const leaf2 = cone(1.0, 2.1, 6);
  leaf2.translate(0, 4.5, 0);
  const leaf3 = cone(0.65, 1.7, 6);
  leaf3.translate(0, 5.4, 0);
  return { trunk, leaf1, leaf2, leaf3 };
}

export function buildTreeInstances(positions, quality = 1) {
  const geos = treeGeometries();
  const trunkMat = barkMaterial();
  const leafMat = new THREE.MeshStandardMaterial({ color: '#3d6634', roughness: 0.95, metalness: 0 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: '#4d7a3c', roughness: 0.95 });
  const trunk = new THREE.InstancedMesh(geos.trunk, trunkMat, positions.length);
  const l1 = new THREE.InstancedMesh(geos.leaf1, leafMat, positions.length);
  const l2 = new THREE.InstancedMesh(geos.leaf2, leafMat2, positions.length);
  const l3 = new THREE.InstancedMesh(geos.leaf3, leafMat, positions.length);
  trunk.castShadow = true; trunk.receiveShadow = true;
  l1.castShadow = true; l2.castShadow = true; l3.castShadow = true;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const color = new THREE.Color();
  positions.forEach((t, i) => {
    p.set(t.x, t.y ?? 0, t.z);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.rot || 0);
    const sc = t.scale || 1;
    s.set(sc * (t.sx || 1), sc, sc * (t.sz || 1));
    m.compose(p, q, s);
    trunk.setMatrixAt(i, m);
    l1.setMatrixAt(i, m);
    l2.setMatrixAt(i, m);
    l3.setMatrixAt(i, m);
    color.setHSL(0.26 + (t.hue || 0) * 0.05, 0.32 + (t.hue || 0) * 0.08, 0.24 + (t.hue || 0) * 0.07);
    l1.setColorAt(i, color);
    l3.setColorAt(i, color);
    color.setHSL(0.27 + (t.hue || 0) * 0.04, 0.36, 0.3 + (t.hue || 0) * 0.06);
    l2.setColorAt(i, color);
  });
  trunk.instanceMatrix.needsUpdate = true;
  for (const m2 of [l1, l2, l3]) { m2.instanceMatrix.needsUpdate = true; if (m2.instanceColor) m2.instanceColor.needsUpdate = true; }
  const group = new THREE.Group();
  group.add(trunk, l1, l2, l3);
  group.userData.instances = { trunk, l1, l2, l3 };
  return group;
}

export function buildRockInstances(positions) {
  const geo = ico(1, 0);
  const mat = stoneMaterial('#7a7568');
  const mesh = new THREE.InstancedMesh(geo, mat, positions.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  positions.forEach((r, i) => {
    p.set(r.x, r.y ?? 0, r.z);
    q.setFromEuler(new THREE.Euler(r.rx || 0, r.ry || 0, r.rz || 0));
    s.set(r.sx || 1, r.sy || 1, r.sz || 1).multiplyScalar(r.scale || 1);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildTreeBig(seed = 0, color = null) {
  const root = new THREE.Group();
  const bark = barkMaterial();
  const rnd = mulberry32(seed + 3);
  const trunk = add(root, cyl(0.6, 1.1, 6.0, 7), bark, 0, 3.0, 0);
  for (let i = 0; i < 5; i++) {
    const a = rnd() * Math.PI * 2;
    const tip = { x: Math.cos(a) * (2.5 + rnd() * 2), y: 5 + rnd() * 2, z: Math.sin(a) * (2.5 + rnd() * 2) };
    boneBetween(root, { x: 0, y: 4, z: 0 }, tip, 0.3, 0.08, bark, 5);
    add(root, ico(1.2 + rnd() * 0.6, 0), new THREE.MeshStandardMaterial({
      color: color || (i % 2 ? '#4d7a3c' : '#3d6634'), roughness: 0.9,
    }), tip.x, tip.y, tip.z).scale.set(1, 0.6, 1);
  }
  add(root, ico(2.0, 0), new THREE.MeshStandardMaterial({ color: color || '#456f38', roughness: 0.92 }), 0, 6.5, 0).scale.set(1.2, 0.7, 1.1);
  root.userData.headY = 7;
  return root;
}

export function buildFencePost(x, z, len, angle, team) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  root.rotation.y = angle;
  const c = TEAM_COLORS[team] || TEAM_COLORS.neutral;
  for (let i = 0; i < 3; i++) {
    add(root, cyl(0.06, 0.08, 1.0, 5), heroMaterial('#6a5036'), -len / 2 + i * len / 2, 0.5, 0);
  }
  add(root, box(len, 0.08, 0.06), heroMaterial('#7a5a3a'), 0, 0.75, 0);
  add(root, box(len, 0.08, 0.06), heroMaterial('#7a5a3a'), 0, 0.45, 0);
  return root;
}

export function updatePropModel(model, dt, time) {
  if (!model?.userData) return;
  const u = model.userData;
  if (u.crystal) {
    u.crystal.rotation.y += dt * 0.8;
    u.crystal.position.y = 5.55 + Math.sin(time * 1.6) * 0.12;
    if (u.glow) u.glow.material.opacity = 0.35 + Math.sin(time * 2.2) * 0.12;
  }
  if (u.core) {
    u.core.rotation.y += dt * 0.5;
    u.core.position.y = 5.8 + Math.sin(time * 1.3) * 0.15;
    if (u.glow) u.glow.material.opacity = 0.42 + Math.sin(time * 1.8) * 0.15;
    if (u.ring1) u.ring1.rotation.z += dt * 0.22;
    if (u.ring2) u.ring2.rotation.z -= dt * 0.3;
  }
  if (u.water) {
    u.water.material.opacity = 0.72 + Math.sin(time * 1.4) * 0.1;
    u.water.rotation.y += dt * 0.06;
  }
  if (u.float) {
    model.position.y += Math.sin(time * 1.7) * dt * 0.15;
  }
  if (u.shard) {
    u.shard.rotation.y += dt * 1.2;
    u.shard.position.y = 0.8 + Math.sin(time * 1.8) * 0.08;
    if (u.base) u.base.rotation.z += dt * 0.2;
  }
  if (u.head) u.head.rotation.y = Math.sin(time * 0.8) * 0.2;
  if (u.armL && u.armR) {
    u.armR.rotation.x = Math.sin(time * 0.8) * 0.05;
    u.armL.rotation.x = Math.sin(time * 0.8 + 0.5) * 0.05;
  }
  if (u.rune) u.rune.rotation.z += dt * 0.1;
}
