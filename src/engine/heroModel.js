// Процедурные скелетные модели героев. Каждый герой собирается из
// геометрии, раскрашенной под свою палитру, и получает уникальные
// доспехи, голову, оружие и ауру. Анимации — процедурные.
import * as THREE from 'three';
import {
  heroMaterial, clothMaterial, metalMaterial, glowMaterial,
  glowSprite, stoneMaterial, shadowTexture,
} from '../core/textures.js';
import { mulberry32, clamp, lerp } from '../core/utils.js';

const gc = new Map();
function G(key, make) {
  if (gc.has(key)) return gc.get(key);
  const g = make();
  gc.set(key, g);
  return g;
}
const box = (w, h, d) => G(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (rt, rb, h, s = 8) => G(`c${rt}|${rb}|${h}|${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
const sph = (r, s = 10, t = 8) => G(`s${r}|${s}|${t}`, () => new THREE.SphereGeometry(r, s, t));
const cone = (r, h, s = 7) => G(`k${r}|${h}|${s}`, () => new THREE.ConeGeometry(r, h, s));
const ico = (r, d = 0) => G(`i${r}|${d}`, () => new THREE.IcosahedronGeometry(r, d));
const torus = (r, t, rs = 8, ts = 20) => G(`t${r}|${t}|${rs}|${ts}`, () => new THREE.TorusGeometry(r, t, rs, ts));

const TEAM = { radiant: '#58c48a', dire: '#d85a4a', neutral: '#c8b070' };

function paletteOf(hero, override) {
  return { ...(hero.palette || {}), ...(override || {}) };
}

function addMesh(parent, geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function glowSphere(parent, r, color, x, y, z) {
  return addMesh(parent, sph(r, 8, 6), glowMaterial(color), x, y, z);
}

const AURA_COLORS = {
  fire: '#ff7a35', frost: '#8fe4ff', poison: '#9cff5a', nature: '#8ae07a',
  holy: '#ffe9a0', souls: '#b8ff9e', shadow: '#b07aff', wind: '#b8f0ff',
  moon: '#d8e4ff', sand: '#e8c890', blood: '#ff4a5a', water: '#7ad8ff',
  spirit: '#c8e8ff', mist: '#b8d8d8', void: '#b07aff', chaos: '#e08aff',
  arcane: '#c8a0ff', stars: '#e8e0ff', time: '#d8f0ff', spark: '#ffe082',
  lightning: '#8fe8ff', dust: '#d8c090',
};

// ──────────────────────────── Тело ────────────────────────────
export function buildHeroModel(hero, opts = {}) {
  const palette = paletteOf(hero, opts.palette);
  const model = hero.model || {};
  const rnd = mulberry32(hashStr(hero.id) + 17);
  const scale = (model.scale || 1) * (opts.scale || 1);
  const bodyType = model.body || 'warrior';
  const skin = palette.skin || '#c8956e';
  const primary = palette.primary || '#384a5c';
  const secondary = palette.secondary || '#c8a05a';
  const metal = palette.metal || '#98a4ae';
  const cloth = palette.cloth || '#1c222c';
  const glow = palette.glow || '#e8c47a';
  const eye = palette.eye || glow;

  const root = new THREE.Group();
  root.name = 'hero:' + hero.id;
  const inner = new THREE.Group();
  inner.scale.setScalar(scale);
  root.add(inner);

  const rig = {
    root, inner, hero, palette, model,
    parts: {}, state: { phase: Math.random() * 10, attackT: 0, castT: 0, hurtT: 0, deadT: 0, time: 0, move: 0 },
    team: opts.team || 'radiant', glowColor: opts.effectColor || glow,
  };

  const isSpirit = bodyType === 'spirit';
  const isGolem = bodyType === 'golem';
  const isBeast = bodyType === 'beast';
  const isBrute = bodyType === 'brute';
  const isRobed = bodyType === 'robed';
  const isMech = bodyType === 'mech';
  const isInsect = bodyType === 'insect';
  const legLen = isGolem ? 0.62 : isSpirit ? 0 : isBeast ? 0.7 : 0.82;
  const hipY = isSpirit ? 0.48 : legLen;
  const torsoH = isGolem ? 0.96 : isBrute ? 0.8 : isBeast ? 0.76 : isRobed ? 0.74 : 0.78;
  const torsoW = isGolem ? 1.18 : isBrute ? 1.0 : isBeast ? 0.92 : isInsect ? 0.66 : 0.78;
  rig.hipY = hipY; rig.torsoH = torsoH; rig.torsoW = torsoW;

  // Тень
  const shadow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: shadowTexture(), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false,
  }));
  shadow.scale.set(1.7, 1.7, 1);
  shadow.position.y = 0.025;
  rig.root.add(shadow);
  rig.parts.shadow = shadow;

  // Командное кольцо
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(TEAM[rig.team] || TEAM.radiant), transparent: true,
    opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 36), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  inner.add(ring);
  rig.parts.ring = ring;

  // Торс
  const torso = new THREE.Group();
  torso.position.y = hipY;
  inner.add(torso);
  rig.parts.torso = torso;

  buildTorso(torso, {
    bodyType, torsoH, torsoW, primary, secondary, metal, cloth, skin, glow, isGolem, isRobed, isSpirit, isMech,
  }, rig);

  // Голова
  const headY = torsoH + (isBeast ? 0.14 : 0.08) + 0.24;
  const head = new THREE.Group();
  head.position.set(0, headY, isBeast ? 0.12 : 0);
  torso.add(head);
  rig.parts.head = head;
  buildHead(head, { headType: model.head || 'hood', horns: model.horns, skin, primary, secondary, metal, cloth, glow, eye, bodyType, rnd, cape: model.cape }, rig);
  rig.headRadius = 0.25;

  // Руки
  const shoulderY = torsoH * 0.82;
  const shoulderX = torsoW * 0.5 + 0.1;
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * shoulderX, shoulderY, 0);
    arm.rotation.z = side * -0.12;
    torso.add(arm);
    const upper = addMesh(arm, cyl(0.075, 0.095, 0.36, 7), bodyType === 'undead' ? heroMaterial(skin, { roughness: 0.9 }) : clothMaterial(primary), 0, -0.18, 0);
    upper.scale.set(1.15, 1, 1.15);
    const fore = new THREE.Group();
    fore.position.y = -0.34;
    arm.add(fore);
    addMesh(fore, cyl(0.06, 0.075, 0.34, 7), isGolem ? stoneMaterial(metal) : heroMaterial(skin, { roughness: 0.85 }), 0, -0.17, 0);
    const hand = new THREE.Group();
    hand.position.y = -0.35;
    fore.add(hand);
    addMesh(hand, sph(0.075, 7, 6), isGolem ? stoneMaterial(metal) : heroMaterial(skin, { roughness: 0.85 }));
    rig.parts[side === -1 ? 'armL' : 'armR'] = arm;
    rig.parts[side === -1 ? 'foreL' : 'foreR'] = fore;
    rig.parts[side === -1 ? 'handL' : 'handR'] = hand;

    // Наплечник
    buildShoulder(arm, model.shoulders, { primary, secondary, metal, cloth, skin, glow }, side, rig);

    if (side === 1) buildWeapon(hand, model.weapon, { metal, secondary, glow, primary, skin, cloth }, rig);
  }

  // Ноги / мантия / хвост духа
  const legs = new THREE.Group();
  legs.position.y = hipY;
  inner.add(legs);
  rig.parts.legs = legs;

  if (isSpirit) {
    buildSpiritLower(legs, { primary, glow, secondary }, rig);
  } else if (isRobed) {
    const robe = addMesh(legs, cone(0.55, 1.05, 10), clothMaterial(primary), 0, -0.52, 0);
    robe.scale.z = 0.75;
    rig.parts.robe = robe;
    const trim = addMesh(legs, new THREE.TorusGeometry(0.42, 0.035, 6, 16), metalMaterial(secondary), 0, -0.93, 0);
    trim.rotation.x = Math.PI / 2;
    trim.scale.z = 0.75;
    rig.parts.robeTrim = trim;
  } else {
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.18, 0, 0);
      legs.add(leg);
      const thighMat = isGolem ? stoneMaterial(metal) : (isMech ? metalMaterial(metal) : clothMaterial(cloth));
      const thigh = addMesh(leg, cyl(0.105, 0.09, legLen * 0.56, 7), thighMat, 0, -legLen * 0.28, 0);
      thigh.scale.x = isGolem ? 1.4 : 1;
      const shin = addMesh(leg, cyl(0.08, 0.07, legLen * 0.48, 7), isGolem ? stoneMaterial(metal) : heroMaterial(skin, { roughness: 0.9 }), 0, -legLen * 0.74, 0);
      if (isMech) shin.material = metalMaterial(metal);
      const foot = addMesh(leg, box(0.16, 0.1, 0.28), metalMaterial(metal), 0, -legLen + 0.02, 0.05);
      rig.parts[side === -1 ? 'legL' : 'legR'] = leg;
      rig.parts[side === -1 ? 'footL' : 'footR'] = foot;
    }
  }

  if (model.tail) buildTail(torso, { primary, secondary, skin, glow }, rig);
  if (model.cape && model.cape !== 'none') buildCape(torso, { cape: model.cape, primary, secondary, cloth, glow }, rig);
  if (model.wings) buildWings(torso, { type: model.wings, primary, secondary, cloth, glow }, rig);

  // Аура
  if (model.aura && opts.aura !== false) {
    const auraColor = AURA_COLORS[model.aura] || glow;
    const aura = glowSprite(auraColor, 1.9, 0.26);
    aura.position.y = 0.32;
    aura.material.depthWrite = false;
    inner.add(aura);
    rig.parts.aura = aura;
    rig.auraColor = auraColor;
    if (opts.lod !== 'low') {
      const auraRing = new THREE.Mesh(
        new THREE.RingGeometry(0.5, 1.25, 40),
        new THREE.MeshBasicMaterial({ color: auraColor, transparent: true, opacity: 0.12, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      );
      auraRing.rotation.x = -Math.PI / 2;
      auraRing.position.y = 0.04;
      inner.add(auraRing);
      rig.parts.auraRing = auraRing;
    }
  }

  if (model.halo) {
    const halo = new THREE.Mesh(torus(0.27, 0.028, 6, 24), new THREE.MeshBasicMaterial({
      color: glow, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, toneMapped: false, depthWrite: false,
    }));
    halo.position.y = headY + 0.52;
    halo.position.z = -0.05;
    torso.add(halo);
    rig.parts.halo = halo;
  }

  // Небольшая эмблема на груди
  if (opts.lod !== 'low') {
    const emblem = new THREE.Mesh(new THREE.RingGeometry(0.055, 0.075, 12), new THREE.MeshBasicMaterial({
      color: glow, transparent: true, opacity: 0.9, side: THREE.DoubleSide, toneMapped: false,
    }));
    emblem.position.set(0, torsoH * 0.55, torsoW * 0.4);
    torso.add(emblem);
    rig.parts.emblem = emblem;
  }

  // Свечение оружия
  const weapon = rig.parts.weapon;
  if (weapon) {
    const tip = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowSprite(glow, 0.01).material.map, color: glow, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    tip.scale.set(0.38, 0.38, 0.38);
    tip.position.y = weapon.userData.tipY ?? 0.8;
    weapon.add(tip);
    rig.parts.weaponGlow = tip;
  }

  root.traverse(o => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = true; }
    if (o.isSprite) o.castShadow = false;
  });
  return rig;
}

function buildTorso(torso, P, rig) {
  const { bodyType, torsoH, torsoW, primary, secondary, metal, cloth, skin, glow, isGolem, isRobed, isSpirit, isMech } = P;
  if (isMech) {
    const chest = addMesh(torso, box(torsoW, torsoH * 0.9, 0.5), metalMaterial(metal), 0, torsoH * 0.5, 0);
    addMesh(torso, box(torsoW * 0.7, torsoH * 0.32, 0.54), metalMaterial(primary), 0, torsoH * 0.32, 0);
    const core = glowSphere(torso, 0.09, glow, 0, torsoH * 0.58, 0.27);
    core.scale.z = 0.45;
    rig.parts.core = core;
    addMesh(torso, cyl(0.05, 0.05, torsoW * 0.9, 8), metalMaterial(secondary), 0, torsoH * 0.78, 0).rotation.z = Math.PI / 2;
  } else if (isRobed) {
    addMesh(torso, cyl(torsoW * 0.44, torsoW * 0.5, torsoH, 9), clothMaterial(primary), 0, torsoH * 0.5, 0);
    addMesh(torso, box(torsoW * 0.62, 0.12, 0.4), clothMaterial(secondary), 0, torsoH * 0.36, 0.01);
    const stole = addMesh(torso, box(0.16, torsoH * 0.7, 0.03), clothMaterial(secondary), 0, torsoH * 0.48, torsoW * 0.27);
    stole.rotation.z = 0.04;
    addMesh(torso, new THREE.TorusGeometry(0.07, 0.015, 5, 10), metalMaterial(secondary), 0, torsoH * 0.2, torsoW * 0.28);
  } else if (isGolem) {
    addMesh(torso, ico(0.55, 1), stoneMaterial(metal), 0, torsoH * 0.52, 0).scale.set(1.15, 0.95, 0.8);
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      const rock = addMesh(torso, ico(0.16 + (i % 2) * 0.07), stoneMaterial(i % 2 ? metal : '#7a7a70'),
        Math.cos(a) * 0.42, torsoH * (0.2 + (i % 3) * 0.22), Math.sin(a) * 0.24);
      rock.rotation.set(a, a * 1.7, a * 0.4);
    }
    const crackMat = new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.9, toneMapped: false });
    const crack = addMesh(torso, box(0.04, 0.3, 0.05), crackMat, 0.16, torsoH * 0.55, 0.42);
    crack.rotation.z = 0.3;
    rig.parts.crack = crack;
  } else if (isSpirit) {
    addMesh(torso, cyl(torsoW * 0.35, torsoW * 0.55, torsoH * 0.9, 8), new THREE.MeshStandardMaterial({
      color: primary, transparent: true, opacity: 0.72, roughness: 0.5, metalness: 0.1,
      emissive: new THREE.Color(glow), emissiveIntensity: 0.22,
    }), 0, torsoH * 0.48, 0);
    addMesh(torso, new THREE.TorusGeometry(0.3, 0.035, 6, 18), glowMaterial(secondary), 0, torsoH * 0.55, 0).rotation.x = Math.PI / 2;
    const wisp = glowSphere(torso, 0.18, glow, 0, torsoH * 0.7, 0.15);
    wisp.material.transparent = true; wisp.material.opacity = 0.45;
    rig.parts.wisp = wisp;
  } else {
    // Живой торс
    const chestMat = bodyType === 'undead' ? heroMaterial(skin, { roughness: 0.92 }) : (bodyType === 'beast' ? clothMaterial(primary) : clothMaterial(primary));
    const torsoMesh = addMesh(torso, cyl(torsoW * 0.45, torsoW * 0.4, torsoH, 9), chestMat, 0, torsoH * 0.5, 0);
    torsoMesh.scale.z = 0.74;
    if (bodyType === 'undead') {
      for (let i = 0; i < 4; i++) {
        addMesh(torso, box(torsoW * 0.6, 0.035, 0.36), heroMaterial('#d8d0b8'), 0, torsoH * (0.32 + i * 0.13), 0);
      }
      addMesh(torso, box(0.08, torsoH * 0.7, 0.08), heroMaterial('#d8d0b8'), 0, torsoH * 0.5, 0.25);
    }
    // Нагрудная броня
    if (!['beast', 'undead', 'insect', 'spirit'].includes(bodyType)) {
      const plate = addMesh(torso, box(torsoW * 0.78, torsoH * 0.6, 0.16), metalMaterial(metal), 0, torsoH * 0.52, torsoW * 0.25);
      plate.scale.z = 0.8;
      addMesh(torso, box(torsoW * 0.26, torsoH * 0.22, 0.05), metalMaterial(secondary), 0, torsoH * 0.56, torsoW * 0.35);
      addMesh(torso, new THREE.TorusGeometry(torsoW * 0.24, 0.025, 5, 14), metalMaterial(secondary), 0, torsoH * 0.58, torsoW * 0.36).rotation.z = Math.PI / 2;
    } else if (bodyType === 'beast') {
      addMesh(torso, new THREE.TorusGeometry(torsoW * 0.35, 0.11, 6, 12), new THREE.MeshStandardMaterial({ color: secondary, roughness: 1 }), 0, torsoH * 0.42, -0.02).rotation.x = Math.PI / 2;
    } else if (bodyType === 'insect') {
      for (let i = 0; i < 3; i++) {
        const seg = addMesh(torso, ico(0.18 - i * 0.03, 0), new THREE.MeshStandardMaterial({ color: i % 2 ? metal : primary, roughness: 0.5, metalness: 0.3 }), 0, torsoH * (0.25 + i * 0.2), 0.06);
        seg.scale.set(1.5, 0.55, 0.9);
      }
    }
    // Пояс
    addMesh(torso, box(torsoW * 0.7, 0.1, 0.4), metalMaterial(secondary), 0, 0.02, 0);
    const beltGem = glowSphere(torso, 0.045, glow, 0, 0.03, torsoW * 0.23);
    beltGem.scale.z = 0.5;
  }
}

function buildShoulder(arm, style, P, side, rig) {
  if (!style || style === 'none') return;
  const { primary, secondary, metal, cloth, skin, glow } = P;
  const g = new THREE.Group();
  g.position.set(side * 0.03, 0.02, 0);
  arm.add(g);
  const kind = style;
  if (kind === 'plates' || kind === 'spikes') {
    addMesh(g, sph(0.2, 8, 6), metalMaterial(metal), side * 0.02, -0.02, 0).scale.set(1.15, 0.75, 1.1);
    addMesh(g, sph(0.15, 8, 6), metalMaterial(secondary), side * 0.03, 0.06, 0).scale.set(1.1, 0.55, 1.05);
    if (kind === 'spikes') for (let i = 0; i < 3; i++) {
      const s = addMesh(g, cone(0.045, 0.25, 5), metalMaterial(metal), -0.08 + i * 0.08, 0.16, 0);
      s.rotation.z = -0.35 - i * 0.18;
    }
  } else if (kind === 'spiked') {
    addMesh(g, ico(0.2, 0), metalMaterial(metal), 0, 0, 0).scale.set(1.2, 0.8, 1.1);
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2;
      addMesh(g, cone(0.04, 0.26, 5), metalMaterial(secondary), Math.cos(a) * 0.12, 0.05, Math.sin(a) * 0.12);
    }
  } else if (kind === 'fur') {
    addMesh(g, sph(0.24, 7, 6), new THREE.MeshStandardMaterial({ color: secondary, roughness: 1 }), 0, 0.02, 0).scale.set(1.25, 0.7, 1.15);
    for (let i = 0; i < 5; i++) {
      const c = addMesh(g, cone(0.06, 0.22, 5), new THREE.MeshStandardMaterial({ color: secondary, roughness: 1 }), -0.12 + i * 0.06, 0.13, 0.03);
      c.rotation.z = -0.5 + i * 0.22;
    }
  } else if (kind === 'crystal') {
    addMesh(g, ico(0.18, 0), new THREE.MeshStandardMaterial({ color: primary, roughness: 0.25, metalness: 0.2, emissive: new THREE.Color(glow), emissiveIntensity: 0.25 }), 0, 0, 0).scale.set(1.1, 0.7, 1);
    for (let i = 0; i < 3; i++) {
      const c = addMesh(g, ico(0.08 + i * 0.02, 0), glowMaterial(glow), -0.1 + i * 0.1, 0.18, 0);
      c.scale.y = 2.4; c.rotation.z = -0.2 + i * 0.2;
    }
  } else if (kind === 'bone') {
    addMesh(g, box(0.28, 0.12, 0.24), heroMaterial('#d8d0b8', { roughness: 0.9 }), 0, 0, 0).rotation.z = side * 0.15;
    for (let i = 0; i < 3; i++) {
      const b = addMesh(g, cyl(0.03, 0.035, 0.24, 5), heroMaterial('#d8d0b8'), -0.09 + i * 0.09, 0.06, 0);
      b.rotation.z = -0.3 + i * 0.3;
    }
  } else if (kind === 'stone') {
    addMesh(g, ico(0.22, 0), stoneMaterial(metal), 0, 0, 0).scale.set(1.2, 0.8, 1.1);
    const crack = addMesh(g, box(0.025, 0.16, 0.02), glowMaterial(glow), 0.04, 0.06, 0.2);
    crack.rotation.z = -0.4;
  } else if (kind === 'dragon') {
    addMesh(g, box(0.26, 0.1, 0.26), heroMaterial(primary, { roughness: 0.7 }), 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const c = addMesh(g, cone(0.05, 0.26, 5), heroMaterial(secondary, { roughness: 0.8 }), -0.12 + i * 0.08, 0.12, 0);
      c.rotation.z = -0.45 + i * 0.3;
    }
  } else if (kind === 'chitin') {
    for (let i = 0; i < 3; i++) {
      addMesh(g, ico(0.14 - i * 0.025, 0), new THREE.MeshStandardMaterial({ color: i % 2 ? secondary : primary, roughness: 0.35, metalness: 0.45 }), 0, 0.06 - i * 0.04, 0).scale.set(1.3, 0.5, 1.2);
    }
  } else if (kind === 'feathers') {
    for (let i = 0; i < 4; i++) {
      const f = addMesh(g, cone(0.075, 0.36, 5), clothMaterial(secondary), -0.12 + i * 0.08, 0.06, -0.02);
      f.rotation.z = -0.7 + i * 0.45;
      f.scale.z = 0.25;
    }
  } else if (kind === 'gears') {
    addMesh(g, new THREE.TorusGeometry(0.16, 0.045, 6, 14), metalMaterial(metal), 0, 0, 0).rotation.y = Math.PI / 2;
    addMesh(g, cyl(0.06, 0.06, 0.2, 8), metalMaterial(secondary), 0, 0, 0).rotation.z = Math.PI / 2;
  }
  rig.parts[side === -1 ? 'shoulderL' : 'shoulderR'] = g;
}

function buildHead(head, P, rig) {
  const { headType, horns, skin, primary, secondary, metal, cloth, glow, eye, bodyType, rnd } = P;
  const isAnimal = ['wolf', 'bear', 'fox', 'beast', 'spider'].includes(headType);
  const isSkull = headType === 'skull';
  const isStone = headType === 'stone';
  const isMech = headType === 'mech';
  const isHood = headType === 'hood';
  const isMask = headType === 'mask';
  const isHelm = headType === 'helm';
  const r = 0.24;

  // Затылок / капюшон
  if (isHood) {
    addMesh(head, cone(0.34, 0.7, 8), clothMaterial(primary), 0, 0.06, -0.03);
    addMesh(head, sph(0.25, 9, 7), clothMaterial(primary), 0, 0, -0.02).scale.set(1.05, 1.05, 0.9);
    const voidFace = addMesh(head, sph(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: '#06080b' }), 0, -0.02, 0.11);
    voidFace.scale.z = 0.55;
    glowSphere(head, 0.035, eye, -0.075, 0.01, 0.22);
    glowSphere(head, 0.035, eye, 0.075, 0.01, 0.22);
  } else if (isMask) {
    addMesh(head, sph(0.23, 9, 7), heroMaterial('#20242c', { roughness: 0.6, metalness: 0.4 }), 0, 0, 0);
    addMesh(head, box(0.3, 0.34, 0.06), metalMaterial(metal), 0, -0.01, 0.19);
    const slit = addMesh(head, box(0.24, 0.035, 0.02), glowMaterial(eye), 0, 0.02, 0.225);
    slit.rotation.z = -0.04;
    for (const s of [-1, 1]) {
      addMesh(head, box(0.035, 0.2, 0.02), metalMaterial(secondary), s * 0.11, -0.12, 0.2);
    }
  } else if (isSkull) {
    addMesh(head, sph(0.25, 9, 7), heroMaterial('#d8d1b8', { roughness: 0.8 }), 0, 0, 0).scale.set(0.92, 1.05, 0.95);
    addMesh(head, box(0.24, 0.16, 0.26), heroMaterial('#cfc6ac', { roughness: 0.85 }), 0, -0.23, 0.06);
    for (const s of [-1, 1]) {
      addMesh(head, sph(0.07, 7, 5), new THREE.MeshBasicMaterial({ color: '#0a0b0d' }), s * 0.09, 0.02, 0.2);
      glowSphere(head, 0.025, eye, s * 0.09, 0.02, 0.235);
    }
    addMesh(head, cone(0.03, 0.07, 4), new THREE.MeshBasicMaterial({ color: '#0a0b0d' }), 0, -0.09, 0.23).rotation.x = Math.PI;
    for (let i = 0; i < 4; i++) addMesh(head, box(0.035, 0.06, 0.02), heroMaterial('#d8d1b8'), -0.06 + i * 0.04, -0.27, 0.19);
  } else if (isMech) {
    addMesh(head, box(0.4, 0.36, 0.36), metalMaterial(metal), 0, 0, 0);
    addMesh(head, box(0.34, 0.13, 0.05), new THREE.MeshBasicMaterial({ color: '#080a0e' }), 0, 0.02, 0.19);
    addMesh(head, box(0.27, 0.055, 0.02), glowMaterial(eye), 0, 0.02, 0.215);
    addMesh(head, box(0.04, 0.18, 0.04), metalMaterial(secondary), 0.16, 0.22, 0);
    glowSphere(head, 0.035, glow, 0.16, 0.33, 0);
    for (const s of [-1, 1]) addMesh(head, cyl(0.05, 0.05, 0.14, 6), metalMaterial(secondary), s * 0.24, -0.02, 0).rotation.z = Math.PI / 2;
  } else if (isStone) {
    addMesh(head, ico(0.27, 1), stoneMaterial(metal), 0, 0, 0).scale.set(1.0, 1.1, 0.9);
    const crack = addMesh(head, box(0.025, 0.22, 0.02), glowMaterial(glow), -0.1, 0.04, 0.22);
    crack.rotation.z = 0.4;
    for (const s of [-1, 1]) glowSphere(head, 0.03, eye, s * 0.09, 0.03, 0.22);
  } else if (isAnimal) {
    const fur = heroMaterial(skin, { roughness: 0.95 });
    addMesh(head, sph(0.25, 9, 7), fur, 0, 0, 0).scale.set(1.0, 0.95, 1.0);
    // морда
    addMesh(head, box(0.19, 0.16, 0.24), fur, 0, -0.08, 0.23);
    addMesh(head, sph(0.075, 7, 5), new THREE.MeshStandardMaterial({ color: '#1a1410', roughness: 0.6 }), 0, -0.11, 0.34);
    // уши
    for (const s of [-1, 1]) {
      const ear = addMesh(head, cone(0.09, headType === 'bear' ? 0.14 : 0.28, 5), fur, s * 0.16, 0.24, -0.02);
      ear.rotation.z = s * -0.25;
      if (headType === 'fox') ear.scale.set(0.8, 1.35, 0.7);
      if (headType === 'bear') ear.scale.set(1.2, 0.7, 1.2);
      if (headType !== 'bear') {
        addMesh(head, cone(0.045, 0.16, 4), heroMaterial(shiftDark(skin, -18)), s * 0.16, 0.24, 0.02);
      }
    }
    for (const s of [-1, 1]) {
      glowSphere(head, 0.026, eye, s * 0.09, 0.03, 0.23);
      if (headType === 'beast') {
        addMesh(head, cone(0.024, 0.14, 4), heroMaterial('#e8e0c8'), s * 0.07, -0.12, 0.28).rotation.x = 0.2;
      }
    }
    if (headType === 'beast') addMesh(head, box(0.22, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: '#1a0f0c' }), 0, -0.16, 0.34);
  } else if (headType === 'spider') {
    const chitin = new THREE.MeshStandardMaterial({ color: primary, roughness: 0.35, metalness: 0.35 });
    addMesh(head, sph(0.25, 9, 7), chitin, 0, 0, 0);
    for (const [ex, ey, er] of [[-0.1, 0.05, 0.055], [0.1, 0.05, 0.055], [-0.16, -0.04, 0.035], [0.16, -0.04, 0.035], [-0.06, -0.1, 0.03], [0.06, -0.1, 0.03]]) {
      addMesh(head, sph(er, 6, 4), new THREE.MeshBasicMaterial({ color: '#150f1c' }), ex, ey, 0.21);
      glowSphere(head, 0.012, eye, ex, ey, 0.235);
    }
    for (const s of [-1, 1]) {
      const mand = addMesh(head, cone(0.035, 0.18, 5), chitin, s * 0.12, -0.16, 0.2);
      mand.rotation.x = 0.7; mand.rotation.z = s * 0.4;
    }
  } else {
    // Человеческое / эльфийское лицо
    const faceMat = heroMaterial(skin, { roughness: 0.82 });
    addMesh(head, sph(0.25, 10, 8), faceMat, 0, 0, 0).scale.set(0.92, 1.06, 0.9);
    // подбородок
    addMesh(head, sph(0.12, 7, 5), faceMat, 0, -0.19, 0.07).scale.set(1, 0.8, 0.9);
    for (const s of [-1, 1]) {
      const e = addMesh(head, box(0.09, 0.025, 0.02), new THREE.MeshBasicMaterial({ color: '#141014' }), s * 0.085, 0.02, 0.225);
      e.rotation.z = s * 0.06;
      glowSphere(head, 0.018, eye, s * 0.085, 0.02, 0.237);
      if (bodyType === 'undead') addMesh(head, box(0.04, 0.22, 0.06), heroMaterial('#1a1418'), s * 0.24, 0.02, -0.02);
    }
    // нос и рот
    addMesh(head, cone(0.035, 0.1, 4), faceMat, 0, -0.055, 0.235).rotation.x = 0.6;
    addMesh(head, box(0.1, 0.018, 0.01), heroMaterial('#5a3030', { roughness: 0.7 }), 0, -0.14, 0.22);
    // волосы для некоторых
    if (!isHood && !isMask && !isHelm) {
      addMesh(head, sph(0.24, 8, 6), heroMaterial(cloth, { roughness: 0.95 }), 0, 0.08, -0.06).scale.set(1.02, 0.9, 0.95);
    }
  }

  // Головные уборы поверх
  if (isHelm) {
    const cap = addMesh(head, sph(0.29, 9, 7), metalMaterial(secondary), 0, 0.04, -0.01);
    cap.scale.set(1.02, 0.9, 1.0);
    addMesh(head, box(0.05, 0.24, 0.34), metalMaterial(metal), 0, 0.02, 0.06);
    addMesh(head, box(0.34, 0.04, 0.05), metalMaterial(secondary), 0, 0.16, 0.05);
    for (const s of [-1, 1]) addMesh(head, cone(0.05, 0.24, 5), metalMaterial(secondary), s * 0.22, 0.26, -0.04).rotation.z = s * -0.42;
  }
  if (headType === 'crown') {
    const band = addMesh(head, cyl(0.25, 0.26, 0.1, 12, true), metalMaterial(secondary), 0, 0.25, 0);
    band.scale.z = 0.92;
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      addMesh(head, cone(0.035, 0.18 + (i % 2) * 0.1, 4), metalMaterial(secondary), Math.cos(a) * 0.24, 0.34, Math.sin(a) * 0.22);
    }
    glowSphere(head, 0.03, glow, 0, 0.25, 0.26);
  } else if (headType === 'circlet') {
    const circ = addMesh(head, new THREE.TorusGeometry(0.255, 0.018, 5, 20), metalMaterial(secondary), 0, 0.14, 0);
    circ.rotation.x = Math.PI / 2;
    circ.scale.z = 0.92;
    glowSphere(head, 0.032, glow, 0, 0.16, 0.24);
  } else if (headType === 'hat') {
    addMesh(head, cyl(0.42, 0.46, 0.04, 16), clothMaterial(primary), 0, 0.22, 0);
    const top = addMesh(head, cone(0.3, 0.6, 10), clothMaterial(primary), 0, 0.52, 0);
    top.rotation.z = 0.12;
    addMesh(head, new THREE.TorusGeometry(0.29, 0.03, 5, 16), metalMaterial(secondary), 0, 0.27, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) glowSphere(head, 0.02, glow, -0.1 + i * 0.08, 0.5 - i * 0.06, 0.15).scale.setScalar(0.8);
  } else if (headType === 'antler') {
    buildAntlers(head, secondary, 1);
  } else if (headType === 'topknot') {
    addMesh(head, sph(0.11, 7, 5), heroMaterial(cloth, { roughness: 1 }), 0, 0.36, -0.05).scale.set(0.8, 1.4, 0.8);
    addMesh(head, new THREE.TorusGeometry(0.08, 0.018, 5, 10), metalMaterial(secondary), 0, 0.3, -0.05).rotation.x = Math.PI / 2;
    addMesh(head, box(0.07, 0.05, 0.01), metalMaterial(secondary), 0.09, 0.16, 0.23);
  } else if (headType === 'native') {
    addMesh(head, new THREE.TorusGeometry(0.25, 0.018, 5, 16), heroMaterial(secondary, { roughness: 0.9 }), 0, 0.15, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      const feather = addMesh(head, cone(0.03, 0.28, 4), clothMaterial(i % 2 ? secondary : glow), 0.2 + i * 0.03, 0.3 + i * 0.03, -0.04);
      feather.rotation.z = -0.5 + i * 0.12;
    }
    for (let i = 0; i < 3; i++) addMesh(head, box(0.14, 0.018, 0.01), new THREE.MeshBasicMaterial({ color: '#a83a3a' }), 0, -0.08 - i * 0.035, 0.225);
  }

  // Рога
  if (horns && horns !== 'none') buildHorns(head, horns, { secondary, metal, glow });
}

function buildHorns(head, type, P) {
  const { secondary, metal, glow } = P;
  const mat = type === 'stone' ? stoneMaterial(metal) : metalMaterial(secondary);
  for (const s of [-1, 1]) {
    if (type === 'antler') {
      buildAntlerSide(head, s, secondary);
      continue;
    }
    const group = new THREE.Group();
    group.position.set(s * 0.18, 0.16, -0.02);
    head.add(group);
    const segs = type === 'ram' ? 4 : type === 'demon' ? 3 : 2;
    let prev = group;
    for (let i = 0; i < segs; i++) {
      const len = type === 'dragon' ? 0.22 : type === 'ram' ? 0.16 : 0.2;
      const c = addMesh(prev, cone(0.055 - i * 0.009, len, 5), mat, 0, i === 0 ? len / 2 : 0.14, 0);
      c.rotation.z = s * (type === 'ram' ? 0.5 : type === 'bull' ? 0.35 : 0.18);
      c.rotation.x = type === 'demon' ? -0.4 - i * 0.15 : -i * 0.12;
      const pivot = new THREE.Group();
      pivot.position.y = 0.13;
      c.add(pivot);
      prev = pivot;
    }
    if (type === 'stone') {
      const crack = addMesh(group, box(0.02, 0.08, 0.02), glowMaterial(glow), 0, 0.06, 0.035);
      crack.rotation.z = s * 0.3;
    }
  }
}

function buildAntlers(head, color, alpha = 1) {
  for (const s of [-1, 1]) buildAntlerSide(head, s, color);
}
function buildAntlerSide(head, s, color) {
  const mat = heroMaterial(color, { roughness: 0.85 });
  const group = new THREE.Group();
  group.position.set(s * 0.16, 0.2, -0.02);
  head.add(group);
  const main = addMesh(group, cyl(0.022, 0.035, 0.5, 5), mat, s * 0.1, 0.2, 0);
  main.rotation.z = s * -0.55;
  main.rotation.x = -0.2;
  for (let i = 0; i < 3; i++) {
    const branch = addMesh(group, cyl(0.012, 0.02, 0.18, 4), mat, s * (0.18 + i * 0.05), 0.22 + i * 0.1, 0.02);
    branch.rotation.z = s * (-0.2 - i * 0.35);
  }
}

// ────────────────────────── Оружие ──────────────────────────
function buildWeapon(hand, weapon, P, rig) {
  const { metal, secondary, glow, primary, skin, cloth } = P;
  const g = new THREE.Group();
  g.position.set(0, -0.02, 0.02);
  hand.add(g);
  g.rotation.x = 0.35;
  g.rotation.z = -0.15;
  rig.parts.weapon = g;
  const steel = metalMaterial(metal);
  switch (weapon) {
    case 'staff': {
      addMesh(g, cyl(0.022, 0.035, 1.65, 6), heroMaterial(secondary, { roughness: 0.8 }), 0, 0.25, 0);
      addMesh(g, new THREE.TorusGeometry(0.11, 0.022, 5, 12), metalMaterial(secondary), 0, 1.05, 0);
      const orb = glowSphere(g, 0.11, glow, 0, 1.12, 0);
      orb.scale.z = 0.8;
      g.userData.tipY = 1.12;
      for (let i = 0; i < 3; i++) {
        const prong = addMesh(g, cone(0.025, 0.22, 4), metalMaterial(secondary), Math.cos(i / 3 * Math.PI * 2) * 0.13, 0.98, Math.sin(i / 3 * Math.PI * 2) * 0.13);
        prong.rotation.z = Math.cos(i / 3 * Math.PI * 2) * -0.35;
      }
      break;
    }
    case 'wand': {
      addMesh(g, cyl(0.018, 0.028, 0.8, 6), heroMaterial(secondary), 0, 0.2, 0);
      addMesh(g, ico(0.09, 0), glowMaterial(glow), 0, 0.62, 0);
      g.userData.tipY = 0.62;
      break;
    }
    case 'totem': {
      addMesh(g, box(0.18, 1.1, 0.18), barkMaterialSafe(secondary), 0, 0.2, 0);
      addMesh(g, box(0.24, 0.22, 0.24), metalMaterial(secondary), 0, 0.66, 0);
      glowSphere(g, 0.03, glow, -0.06, 0.7, 0.13);
      glowSphere(g, 0.03, glow, 0.06, 0.7, 0.13);
      g.userData.tipY = 0.7;
      break;
    }
    case 'hammer': {
      addMesh(g, cyl(0.028, 0.04, 1.0, 6), heroMaterial(primary), 0, 0.18, 0);
      const headG = new THREE.Group();
      headG.position.y = 0.72;
      g.add(headG);
      addMesh(headG, box(0.46, 0.24, 0.24), steel);
      addMesh(headG, box(0.14, 0.3, 0.3), metalMaterial(secondary));
      for (const s of [-1, 1]) {
        addMesh(headG, cone(0.06, 0.2, 5), steel, s * 0.25, 0, 0).rotation.z = s * -Math.PI / 2;
      }
      g.userData.tipY = 0.8;
      break;
    }
    case 'mace': {
      addMesh(g, cyl(0.028, 0.04, 0.9, 6), heroMaterial(primary), 0, 0.14, 0);
      addMesh(g, ico(0.15, 0), steel, 0, 0.65, 0);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2;
        const sp = addMesh(g, cone(0.035, 0.14, 4), steel, Math.cos(a) * 0.15, 0.65 + (i % 2) * 0.05, Math.sin(a) * 0.15);
        sp.rotation.z = Math.cos(a) * -0.9;
        sp.rotation.x = Math.sin(a) * 0.9;
      }
      g.userData.tipY = 0.68;
      break;
    }
    case 'axe': {
      addMesh(g, cyl(0.03, 0.04, 1.15, 6), heroMaterial(secondary), 0, 0.2, 0);
      const blade = addMesh(g, cyl(0.28, 0.05, 0.1, 12, false, -0.9, 0.9), steel, 0.2, 0.56, 0);
      blade.rotation.z = Math.PI / 2;
      blade.scale.set(1.5, 1, 1);
      addMesh(g, box(0.22, 0.3, 0.06), steel, 0.18, 0.48, 0);
      g.userData.tipY = 0.62;
      break;
    }
    case 'sword': {
      addMesh(g, cyl(0.026, 0.034, 0.28, 6), heroMaterial(cloth), 0, 0.08, 0);
      addMesh(g, box(0.32, 0.045, 0.08), metalMaterial(secondary), 0, 0.23, 0);
      const blade = addMesh(g, box(0.085, 0.95, 0.022), steel, 0, 0.72, 0);
      blade.geometry = G('swordblade', () => {
        const s = new THREE.Shape();
        s.moveTo(-0.045, 0); s.lineTo(0.045, 0); s.lineTo(0.035, 0.86); s.lineTo(0, 1.0); s.lineTo(-0.035, 0.86); s.closePath();
        return new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
      });
      blade.position.set(0, 0.24, 0);
      blade.rotation.x = 0;
      addMesh(g, box(0.03, 0.8, 0.006), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.5, toneMapped: false }), 0, 0.72, 0.014);
      g.userData.tipY = 1.1;
      break;
    }
    case 'scythe': {
      addMesh(g, cyl(0.028, 0.04, 1.65, 6), heroMaterial(primary), 0, 0.32, 0);
      const arc = addMesh(g, new THREE.TorusGeometry(0.36, 0.04, 5, 16, Math.PI * 1.05), steel, 0.28, 0.95, 0);
      arc.rotation.z = -0.2;
      arc.rotation.x = Math.PI / 2.4;
      addMesh(g, cone(0.04, 0.24, 4), steel, 0.62, 0.85, 0).rotation.z = 1.9;
      g.userData.tipY = 1.05;
      break;
    }
    case 'spear': case 'trident': {
      addMesh(g, cyl(0.022, 0.032, 1.9, 6), heroMaterial(secondary), 0, 0.4, 0);
      addMesh(g, cone(0.08, 0.35, 5), steel, 0, 1.45, 0);
      if (weapon === 'trident') {
        addMesh(g, cone(0.035, 0.26, 4), steel, -0.1, 1.36, 0).rotation.z = 0.35;
        addMesh(g, cone(0.035, 0.26, 4), steel, 0.1, 1.36, 0).rotation.z = -0.35;
      }
      addMesh(g, new THREE.TorusGeometry(0.09, 0.02, 5, 10), metalMaterial(glow), 0, 1.25, 0);
      g.userData.tipY = 1.55;
      break;
    }
    case 'claw': {
      addMesh(g, box(0.18, 0.2, 0.24), metalMaterial(metal), 0, 0.05, 0);
      for (let i = 0; i < 3; i++) {
        const c = addMesh(g, cone(0.045, 0.55, 5), steel, -0.08 + i * 0.08, 0.35, 0.05);
        c.rotation.x = 0.25;
      }
      g.userData.tipY = 0.55;
      break;
    }
    case 'daggers': {
      for (const s of [-1, 1]) {
        const d = new THREE.Group();
        d.position.set(s * 0.06, 0, 0);
        g.add(d);
        addMesh(d, cyl(0.02, 0.025, 0.2, 5), heroMaterial(cloth), 0, 0.1, 0);
        addMesh(d, box(0.16, 0.03, 0.05), metalMaterial(secondary), 0, 0.2, 0);
        addMesh(d, cone(0.04, 0.5, 4), steel, 0, 0.44, 0);
        d.rotation.z = s * 0.12;
      }
      g.userData.tipY = 0.7;
      break;
    }
    case 'bow': case 'crossbow': {
      const wood = heroMaterial(secondary, { roughness: 0.75 });
      if (weapon === 'bow') {
        const arc = addMesh(g, new THREE.TorusGeometry(0.5, 0.028, 5, 20, Math.PI * 1.15), wood, 0, 0.4, 0.1);
        arc.rotation.z = Math.PI / 2;
        const str = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0.0, 0.1), new THREE.Vector3(0, 0.86, 0.1),
          ]),
          new THREE.LineBasicMaterial({ color: '#d8d0b0', transparent: true, opacity: 0.8 }),
        );
        g.add(str);
        addMesh(g, sph(0.04, 6, 4), glowMaterial(glow), 0, 0.43, 0.12);
      } else {
        addMesh(g, box(0.12, 0.85, 0.1), wood, 0, 0.35, 0);
        addMesh(g, box(0.7, 0.08, 0.06), metalMaterial(metal), 0, 0.62, 0).rotation.z = Math.PI / 2;
        addMesh(g, box(0.05, 0.05, 0.5), metalMaterial(metal), 0, 0.55, -0.18);
      }
      g.userData.tipY = 0.7;
      break;
    }
    case 'orb': {
      const orb = glowSphere(g, 0.17, glow, 0, 0.3, 0.08);
      orb.material.transparent = true; orb.material.opacity = 0.85;
      addMesh(g, new THREE.TorusGeometry(0.22, 0.018, 5, 16), metalMaterial(secondary), 0, 0.3, 0.08).rotation.x = Math.PI / 2;
      addMesh(g, new THREE.TorusGeometry(0.28, 0.01, 5, 20), glowMaterial(secondary), 0, 0.3, 0.08).rotation.y = Math.PI / 2;
      g.userData.tipY = 0.3;
      break;
    }
    case 'gun': {
      addMesh(g, box(0.14, 0.1, 0.75), metalMaterial(metal), 0, 0.22, 0.2);
      addMesh(g, box(0.1, 0.2, 0.16), heroMaterial(secondary), 0, 0.14, -0.12);
      addMesh(g, cyl(0.045, 0.045, 0.5, 7), metalMaterial(secondary), 0, 0.24, 0.62).rotation.x = Math.PI / 2;
      addMesh(g, box(0.035, 0.15, 0.1), metalMaterial(metal), 0, 0.38, 0.05);
      glowSphere(g, 0.025, glow, 0, 0.3, 0.78);
      g.userData.tipY = 0.75;
      break;
    }
    case 'wrench': {
      addMesh(g, box(0.08, 0.85, 0.08), metalMaterial(metal), 0, 0.25, 0);
      addMesh(g, new THREE.TorusGeometry(0.12, 0.035, 5, 10, Math.PI * 1.4), metalMaterial(secondary), 0, 0.7, 0).rotation.z = 0.8;
      break;
    }
    case 'flask': {
      addMesh(g, cyl(0.045, 0.045, 0.18, 6), metalMaterial(metal), 0, 0.1, 0);
      const flaskMat = new THREE.MeshPhysicalMaterial({
        color: glow, transparent: true, opacity: 0.6, roughness: 0.1, metalness: 0.05,
        emissive: new THREE.Color(glow), emissiveIntensity: 0.5,
      });
      addMesh(g, sph(0.14, 8, 6), flaskMat, 0, 0.28, 0);
      addMesh(g, cyl(0.035, 0.035, 0.1, 6), metalMaterial(secondary), 0, 0.42, 0);
      g.userData.tipY = 0.28;
      break;
    }
    case 'fist': {
      addMesh(g, box(0.2, 0.2, 0.24), metalMaterial(metal), 0, 0.05, 0);
      for (let i = 0; i < 3; i++) addMesh(g, box(0.04, 0.05, 0.13), metalMaterial(secondary), -0.06 + i * 0.06, 0.11, 0.13);
      glowSphere(g, 0.035, glow, 0, 0.05, 0.18);
      break;
    }
    default: {
      addMesh(g, cyl(0.026, 0.035, 1.2, 6), heroMaterial(secondary), 0, 0.2, 0);
      addMesh(g, cone(0.08, 0.3, 5), steel, 0, 0.95, 0);
      g.userData.tipY = 0.95;
    }
  }
}

function barkMaterialSafe(color) {
  return heroMaterial(color, { roughness: 0.95, metalness: 0 });
}

// ────────────────────────── Крылья / плащ / хвост ──────────────────────────
function buildCape(torso, P, rig) {
  const { cape, primary, secondary, cloth, glow } = P;
  const colorMap = {
    white: '#e8e4d8', tattered: '#3a3228', flame: '#c85a32', snow: '#d8e8f0',
    shadow: '#2a2438', wind: '#a8d8d0', moon: '#c8cfe8', silver: '#c8ccd8',
    sand: '#c8ac7a', blood: '#8a2f34', feather: '#d8c8b0', sail: '#c8b890',
    mist: '#8a9a98', storm: '#5a7a8a', void: '#3a2a4a', arcane: '#6a5a9a',
    frost: '#a8d8e8', fire: '#d86a3a', leaf: '#5a7a42', star: '#b8b8d8',
    apron: '#7a5a3a', rune: '#7a6a5a', time: '#b8c8d8', moss: '#5a6a42',
    soul: '#8ac89a', wolf: '#6a5a4a', fur: '#8a7458', hide: '#7a5a3a',
    ash: '#8a7a6a',
  };
  const color = colorMap[cape] || secondary;
  const w = 1.15, h = 1.45;
  const geo = new THREE.PlaneGeometry(w, h, 4, 7);
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide,
    transparent: cape === 'mist' || cape === 'soul', opacity: cape === 'mist' ? 0.6 : 0.96,
  });
  const capeMesh = new THREE.Mesh(geo, mat);
  capeMesh.position.set(0, 0.02, -0.28);
  capeMesh.rotation.x = 0.12;
  const pivot = new THREE.Group();
  pivot.position.set(0, rig.torsoH * 0.92, -0.2);
  pivot.add(capeMesh);
  rig.parts.torso.add(pivot);
  rig.parts.cape = capeMesh;
  rig.parts.capePivot = pivot;
  capeMesh.userData.base = geo.attributes.position.array.slice();
  // Кайма
  if (rig.model.cape !== 'tattered') {
    const trim = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.92, 0.1), metalMaterial(secondary));
    trim.position.set(0, -h / 2 + 0.08, 0.01);
    capeMesh.add(trim);
  }
  if (cape === 'star' || cape === 'arcane' || cape === 'void' || cape === 'moon') {
    for (let i = 0; i < 6; i++) {
      const dot = glowSphere(capeMesh, 0.018, glow, (Math.random() - 0.5) * w * 0.7, (Math.random() - 0.5) * h * 0.7, 0.02);
      dot.scale.z = 0.2;
    }
  }
}

function buildWings(torso, P, rig) {
  const { type, primary, secondary, cloth, glow } = P;
  const y = rig.torsoH * 0.85;
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(side * 0.28, y, -0.22);
    torso.add(wing);
    if (type === 'dragon') {
      const boneMat = metalMaterial(secondary);
      for (let i = 0; i < 3; i++) {
        const bone = addMesh(wing, cyl(0.02, 0.035, 0.8 - i * 0.12, 5), boneMat, side * (0.2 + i * 0.1), 0.1, 0);
        bone.rotation.z = side * (-0.5 - i * 0.25);
      }
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(side * 1.0, 0.42);
      shape.lineTo(side * 0.9, 0.05);
      shape.lineTo(side * 0.75, 0.3);
      shape.lineTo(side * 0.55, -0.05);
      shape.lineTo(side * 0.35, 0.2);
      shape.lineTo(0, -0.12);
      shape.closePath();
      const membrane = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({
        color: primary, roughness: 0.8, metalness: 0.05, side: THREE.DoubleSide,
        transparent: true, opacity: 0.9, emissive: new THREE.Color(glow), emissiveIntensity: 0.08,
      }));
      membrane.position.z = -0.02;
      wing.add(membrane);
      rig.parts[side === -1 ? 'wingL' : 'wingR'] = wing;
    } else {
      const featherMat = new THREE.MeshStandardMaterial({ color: secondary, roughness: 0.85, side: THREE.DoubleSide });
      for (let i = 0; i < 5; i++) {
        const f = addMesh(wing, cone(0.09 + i * 0.01, 0.7 + i * 0.08, 5), featherMat, side * (0.15 + i * 0.07), 0.03 + i * 0.05, -0.02);
        f.rotation.z = side * (-0.7 - i * 0.18);
        f.scale.z = 0.18;
      }
      for (let i = 0; i < 3; i++) {
        const f = addMesh(wing, cone(0.07, 0.5, 5), new THREE.MeshStandardMaterial({ color: glow, roughness: 0.8 }), side * (0.1 + i * 0.08), -0.08 - i * 0.03, 0.02);
        f.rotation.z = side * (-1.0 - i * 0.22);
        f.scale.z = 0.16;
      }
      rig.parts[side === -1 ? 'wingL' : 'wingR'] = wing;
    }
  }
}

function buildTail(torso, P, rig) {
  const { primary, secondary, skin, glow } = P;
  const segs = [];
  let parent = torso;
  let y = 0.05, z = -0.3;
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, y, z);
    parent.add(seg);
    const r = 0.11 - i * 0.017;
    const m = addMesh(seg, sph(Math.max(0.03, r), 7, 5), heroMaterial(skin, { roughness: 0.95 }), 0, 0, -0.12);
    m.scale.set(0.8, 0.8, 1.5);
    const pivot = new THREE.Group();
    pivot.position.z = -0.22;
    seg.add(pivot);
    segs.push(seg);
    parent = pivot;
    y = 0.03;
    z = 0;
  }
  const tip = addMesh(parent, cone(0.055, 0.25, 5), new THREE.MeshStandardMaterial({ color: secondary, roughness: 0.9 }), 0, 0, -0.18);
  tip.rotation.x = -Math.PI / 2;
  rig.parts.tail = segs;
}

function buildSpiritLower(legs, P, rig) {
  const { primary, glow, secondary } = P;
  const mat = new THREE.MeshStandardMaterial({
    color: primary, transparent: true, opacity: 0.55, roughness: 0.4,
    emissive: new THREE.Color(glow), emissiveIntensity: 0.3, side: THREE.DoubleSide, depthWrite: false,
  });
  const tail = addMesh(legs, cone(0.4, 1.0, 9), mat, 0, -0.5, 0);
  tail.rotation.x = Math.PI;
  rig.parts.spiritTail = tail;
  for (let i = 0; i < 3; i++) {
    const wisp = glowSphere(legs, 0.035 + i * 0.012, glow, Math.cos(i * 2.1) * 0.2, -0.7 - i * 0.1, Math.sin(i * 2.1) * 0.2);
    wisp.material.transparent = true; wisp.material.opacity = 0.5;
    if (!rig.parts.spiritWisps) rig.parts.spiritWisps = [];
    rig.parts.spiritWisps.push(wisp);
  }
}

// ────────────────────────── Анимация ──────────────────────────
export function triggerHeroAnim(rig, name) {
  if (!rig?.state) return;
  if (name === 'attack') rig.state.attackT = 0.34;
  else if (name === 'cast') rig.state.castT = 0.5;
  else if (name === 'hurt') rig.state.hurtT = 0.18;
  else if (name === 'death') rig.state.deadT = 0.01;
  else if (name === 'respawn') { rig.state.deadT = 0; rig.root.rotation.set(0, 0, 0); rig.root.position.y = 0; }
}

export function updateHeroRig(rig, dt, anim = {}) {
  if (!rig || !rig.state) return;
  const s = rig.state;
  const p = rig.parts;
  s.time += dt;
  s.move = lerp(s.move, anim.moving ? 1 : 0, Math.min(1, dt * 8));
  s.attackT = Math.max(0, s.attackT - dt);
  s.castT = Math.max(0, s.castT - dt);
  s.hurtT = Math.max(0, s.hurtT - dt);
  if (anim.dead) s.deadT = Math.min(1.5, s.deadT + dt); else if (s.deadT > 0) s.deadT = Math.max(0, s.deadT - dt * 3);
  const dead = clamp(s.deadT / 1.1, 0, 1);
  const speed = (anim.speed || 1) * 4.6;
  s.phase += dt * speed * (0.35 + s.move * 0.65);

  const bodyType = rig.model.body;
  const isSpirit = bodyType === 'spirit';
  const isBeast = bodyType === 'beast';

  if (dead > 0) {
    rig.root.rotation.x = -1.45 * ease(dead);
    rig.root.position.y = -0.35 * ease(dead);
    if (p.armL) p.armL.rotation.z = -1.2 * dead;
    if (p.armR) p.armR.rotation.z = 1.2 * dead;
    return;
  }
  rig.root.rotation.x = 0;
  rig.root.position.y = 0;

  const walk = Math.sin(s.phase) * 0.55 * s.move;
  const walk2 = Math.sin(s.phase + Math.PI) * 0.55 * s.move;
  const idle = Math.sin(s.time * 1.7) * 0.025;

  if (p.legL) { p.legL.rotation.x = walk; p.legL.rotation.z = 0; }
  if (p.legR) { p.legR.rotation.x = walk2; p.legR.rotation.z = 0; }
  if (p.legs) {
    p.legs.position.y = rig.hipY + (isSpirit ? Math.sin(s.time * 2) * 0.05 : Math.abs(Math.sin(s.phase * 2)) * 0.025 * s.move);
  }
  if (p.torso) {
    p.torso.position.y = rig.hipY + 0.05 + (isBeast ? 0.1 : 0) + Math.abs(Math.sin(s.phase * 2)) * 0.035 * s.move + idle;
    p.torso.rotation.x = isBeast ? 0.18 + s.move * 0.06 : 0;
    p.torso.rotation.y = Math.sin(s.phase) * 0.055 * s.move;
    p.torso.rotation.z = Math.sin(s.time * 1.2) * 0.01;
  }
  if (p.head) { p.head.rotation.y = Math.sin(s.time * 1.3) * 0.07 + Math.sin(s.phase) * 0.03 * s.move; p.head.rotation.x = Math.sin(s.time * 1.7) * 0.02; }

  if (p.armL) {
    p.armL.rotation.x = walk2 * 0.8;
    p.armL.rotation.z = 0.12 + Math.sin(s.time * 1.4) * 0.02;
  }
  if (p.armR) {
    p.armR.rotation.x = walk * 0.55;
    p.armR.rotation.z = -0.12;
  }
  // Атака
  if (s.attackT > 0) {
    const t = 1 - s.attackT / 0.34;
    const swing = Math.sin(t * Math.PI);
    if (p.armR) p.armR.rotation.x = -2.15 * swing;
    if (p.armL) p.armL.rotation.x = -0.6 * swing;
    if (p.torso) p.torso.rotation.y = -0.35 * swing;
    if (p.weapon) p.weapon.rotation.x = 0.35 - 0.55 * swing;
  } else if (s.castT > 0) {
    const t = 1 - s.castT / 0.5;
    const raise = Math.sin(Math.min(1, t * 3) * Math.PI / 2) * (1 - Math.max(0, (t - 0.7) / 0.3));
    if (p.armR) p.armR.rotation.x = -1.75 * raise;
    if (p.armL) p.armL.rotation.x = -1.35 * raise;
    if (p.armR) p.armR.rotation.z = -0.45 * raise;
    if (p.armL) p.armL.rotation.z = 0.45 * raise;
    if (p.weaponGlow) { p.weaponGlow.material.opacity = 0.5 + raise * 0.5; p.weaponGlow.scale.setScalar(0.38 + raise * 0.3); }
  } else {
    if (p.weapon) p.weapon.rotation.x = 0.35;
    if (p.weaponGlow) { p.weaponGlow.material.opacity = 0.4 + Math.sin(s.time * 2) * 0.1; p.weaponGlow.scale.setScalar(0.38); }
  }
  // Плащ
  if (p.cape && p.cape.geometry) {
    const pos = p.cape.geometry.attributes.position;
    const base = p.cape.userData.base;
    if (base) {
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3], by = base[i * 3 + 1];
        const t = (hNorm(by, rig.torsoH) + 1) / 2;
        pos.setZ(i, Math.sin(s.time * 2.2 + by * 2.4 + bx * 1.2) * (0.045 + s.move * 0.08) * t + s.move * 0.08 * t);
        pos.setX(i, bx + Math.sin(s.time * 1.4 + by * 2) * 0.018 * t);
      }
      pos.needsUpdate = true;
      p.cape.geometry.computeVertexNormals();
    }
  }
  // Крылья
  if (p.wingL) { p.wingL.rotation.y = 0.18 + Math.sin(s.time * 1.5) * 0.08 + s.move * 0.1; p.wingL.rotation.z = Math.sin(s.time * 1.5) * 0.04; }
  if (p.wingR) { p.wingR.rotation.y = -0.18 - Math.sin(s.time * 1.5) * 0.08 - s.move * 0.1; p.wingR.rotation.z = -Math.sin(s.time * 1.5) * 0.04; }
  // Хвост
  if (p.tail) {
    for (let i = 0; i < p.tail.length; i++) {
      p.tail[i].rotation.y = Math.sin(s.time * 1.8 - i * 0.5) * (0.12 + s.move * 0.06);
      p.tail[i].rotation.x = Math.sin(s.time * 1.2 - i * 0.3) * 0.05;
    }
  }
  // Дух
  if (p.spiritTail) { p.spiritTail.rotation.x = Math.PI + Math.sin(s.time * 1.5) * 0.06; p.spiritTail.scale.x = 1 + Math.sin(s.time * 1.9) * 0.04; }
  if (p.spiritWisps) p.spiritWisps.forEach((w, i) => { w.position.y = -0.7 - i * 0.08 + Math.sin(s.time * 2 + i) * 0.05; });
  // Аура
  if (p.aura) {
    const pulse = 1 + Math.sin(s.time * 2.2) * 0.1;
    p.aura.scale.set(1.9 * pulse, 1.9 * pulse, 1);
    p.aura.material.opacity = 0.18 + Math.sin(s.time * 2.5) * 0.05;
  }
  if (p.auraRing) { p.auraRing.rotation.z += dt * 0.2; p.auraRing.material.opacity = 0.08 + Math.sin(s.time * 1.6) * 0.035; }
  if (p.halo) { p.halo.rotation.z += dt * 0.4; p.halo.position.y = (rig.torsoH + 0.32) + 0.55 + Math.sin(s.time * 1.6) * 0.02; }
  if (p.ring) p.ring.material.opacity = 0.5 + Math.sin(s.time * 2) * 0.12;
  if (p.emblem) p.emblem.rotation.z += dt * 0.3;
  if (p.core) p.core.material.opacity = 0.75 + Math.sin(s.time * 3) * 0.2;
  if (p.crack) p.crack.material.opacity = 0.65 + Math.sin(s.time * 2.4) * 0.25;
  if (p.robe) p.robe.rotation.x = Math.sin(s.phase) * 0.015 * s.move;
  if (p.robeTrim) p.robeTrim.rotation.z = Math.sin(s.time * 1.1) * 0.04;
}

function hNorm(y, h) { return y / Math.max(1, h); }
function ease(t) { return t * t * (3 - 2 * t); }
function shiftDark(hex, amt) {
  if (!hex || !hex.startsWith('#')) return '#777';
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) + amt, 0, 255);
  const g = clamp(((n >> 8) & 255) + amt, 0, 255);
  const b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}
function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function disposeHeroRig(rig) {
  if (!rig?.root) return;
  rig.root.traverse(o => {
    if (o.geometry && ![...gc.values()].includes(o.geometry)) o.geometry.dispose?.();
  });
}
