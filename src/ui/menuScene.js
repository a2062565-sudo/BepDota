// Живой 3D-фон главного меню: остров, кристалл, статуи героев и искры.
import * as THREE from 'three';
import { buildHeroModel, updateHeroRig } from '../engine/heroModel.js';
import { HERO_BY_ID } from '../data/heroes.js';
import { glowMaterial, glowSprite, stoneMaterial, metalMaterial } from '../core/textures.js';
import { TAU, mulberry32, clamp } from '../core/utils.js';

export class MenuScene {
  constructor(engine) {
    this.engine = engine;
    this.scene = engine.scene;
    this.camera = engine.camera;
    this.time = 0;
    this.angle = 0.4;
    this.rigs = [];
    this.floaters = [];
    this.motes = null;
    this.build();
    this.setHero('thundermaw');
  }

  build() {
    const scene = this.scene;
    const rnd = mulberry32(20260808);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(46, 96),
      new THREE.MeshStandardMaterial({ color: 0x121720, roughness: 0.42, metalness: 0.68 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.3;
    floor.receiveShadow = true;
    scene.add(floor);
    this.floor = floor;

    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(17, 96),
      new THREE.MeshStandardMaterial({ color: 0x1d2532, roughness: 0.3, metalness: 0.8 }),
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = -0.27;
    inner.receiveShadow = true;
    scene.add(inner);

    // рунические кольца
    for (let i = 0; i < 3; i++) {
      const r = 7 + i * 5.5;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r, r + 0.22, 128),
        new THREE.MeshBasicMaterial({ color: i === 1 ? 0xffc46a : 0x7ad8ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.24 + i * 0.002;
      scene.add(ring);
      this.floaters.push({ obj: ring, kind: 'ring', baseY: ring.position.y, speed: 0.05 + i * 0.02, dir: i % 2 ? 1 : -1 });
    }

    // центральный кристалл
    const crystalGroup = new THREE.Group();
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(3.4, 0),
      new THREE.MeshStandardMaterial({
        color: 0x9ad8ff, emissive: 0x2f86c8, emissiveIntensity: 1.4,
        roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.9,
      }),
    );
    crystal.castShadow = true;
    crystalGroup.add(crystal);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(4.6, 0.06, 8, 80),
      new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.55, toneMapped: false }),
    );
    halo.rotation.x = Math.PI / 2.4;
    crystalGroup.add(halo);
    crystalGroup.position.y = 5.2;
    scene.add(crystalGroup);
    this.crystal = crystalGroup;
    this.crystalSpin = crystal;

    const light = new THREE.PointLight(0x8fd8ff, 70, 46, 2);
    light.position.set(0, 6, 0);
    scene.add(light);
    this.crystalLight = light;

    // обелиски
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      const h = 6 + rnd() * 7;
      const obelisk = new THREE.Mesh(
        new THREE.ConeGeometry(1.15, h, 4),
        new THREE.MeshStandardMaterial({ color: 0x26303e, roughness: 0.55, metalness: 0.4, flatShading: true }),
      );
      obelisk.position.set(Math.cos(a) * 25, h / 2 - 0.4, Math.sin(a) * 25);
      obelisk.rotation.y = rnd() * TAU;
      obelisk.castShadow = true;
      scene.add(obelisk);
      this.floaters.push({ obj: obelisk, kind: 'obelisk', baseY: obelisk.position.y, phase: rnd() * TAU, speed: 0.12 + rnd() * 0.1 });
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), glowMaterial(i % 2 ? '#ffcf8a' : '#8fe0ff'));
      tip.position.set(obelisk.position.x, h - 0.2, obelisk.position.z);
      scene.add(tip);
    }

    // парящие камни
    for (let i = 0; i < 34; i++) {
      const a = rnd() * TAU;
      const r = 8 + rnd() * 30;
      const size = 0.25 + rnd() * 1.2;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(size, 0),
        new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.8, metalness: 0.2, flatShading: true }),
      );
      const y = 1.2 + rnd() * 18;
      rock.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      rock.rotation.set(rnd() * TAU, rnd() * TAU, rnd() * TAU);
      scene.add(rock);
      this.floaters.push({ obj: rock, kind: 'rock', baseY: y, phase: rnd() * TAU, speed: 0.16 + rnd() * 0.25, spin: (rnd() - 0.5) * 0.3 });
    }

    // искры
    const count = 420;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = rnd() * TAU;
      const r = 3 + rnd() * 34;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = rnd() * 24;
      pos[i * 3 + 2] = Math.sin(a) * r;
      c.set(rnd() > 0.5 ? '#ffcf8a' : '#8fe0ff');
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.28, vertexColors: true, transparent: true, opacity: 0.85,
      map: glowSprite('#fff', 0.3).material.map, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const motes = new THREE.Points(geo, mat);
    scene.add(motes);
    this.motes = motes;
    this.moteGeo = geo;

    // статуи героев
    this.statueGroup = new THREE.Group();
    scene.add(this.statueGroup);
  }

  setHero(heroId) {
    const def = HERO_BY_ID[heroId] || HERO_BY_ID.thundermaw;
    if (!def || this.featuredId === def.id) return;
    this.featuredId = def.id;
    for (const statue of this.statues || []) {
      this.statueGroup.remove(statue.root);
      statue.root.traverse?.(o => { if (o.geometry && o.geometry.userData?.unique) o.geometry.dispose?.(); });
    }
    this.statues = [];
    const ids = [def.id, 'staroracle', 'runemage', 'ironhide'];
    ids.forEach((id, i) => {
      const hero = HERO_BY_ID[id] || def;
      const rig = buildHeroModel(hero, { team: 'radiant', scale: 2.25 });
      rig.root.position.set(Math.cos(-0.6 + i * 1.6) * 13.5, 0, Math.sin(-0.6 + i * 1.6) * 13.5);
      rig.root.rotation.y = Math.atan2(-rig.root.position.x, -rig.root.position.z);
      rig.root.traverse(o => { if (o.isMesh) o.castShadow = false; });
      this.statueGroup.add(rig.root);
      this.statues.push(rig);
      this.rigs.push(rig);
    });
  }

  update(dt, time) {
    this.time = time;
    this.angle += dt * 0.055;
    const radius = 26;
    this.camera.position.set(Math.cos(this.angle) * radius, 15 + Math.sin(this.angle * 0.7) * 1.6, Math.sin(this.angle) * radius);
    this.camera.lookAt(0, 4.6, 0);
    if (this.engine.sun) {
      this.engine.sun.position.set(this.camera.position.x - 22, 38, this.camera.position.z + 20);
      this.engine.sun.target.position.set(0, 0, 0);
      this.engine.sun.target.updateMatrixWorld();
    }
    if (this.crystal) {
      this.crystal.position.y = 5.2 + Math.sin(time * 0.7) * 0.5;
      this.crystalSpin.rotation.y += dt * 0.35;
      this.crystalSpin.rotation.x = Math.sin(time * 0.3) * 0.16;
      this.crystalLight.position.y = this.crystal.position.y;
      this.crystalLight.intensity = 62 + Math.sin(time * 1.3) * 10;
    }
    for (const f of this.floaters) {
      if (f.kind === 'ring') {
        f.obj.rotation.z += dt * f.dir * 0.06;
        f.obj.position.y = f.baseY + Math.sin(time * 0.5 + f.baseY) * 0.04;
      } else if (f.kind === 'rock') {
        f.obj.position.y = f.baseY + Math.sin(time * f.speed + f.phase) * 0.9;
        f.obj.rotation.y += dt * (f.spin || 0);
        f.obj.rotation.x += dt * (f.spin || 0) * 0.4;
      } else if (f.kind === 'obelisk') {
        f.obj.position.y = f.baseY + Math.sin(time * f.speed + f.phase) * 0.18;
      }
    }
    if (this.motes) {
      const pos = this.moteGeo.attributes.position;
      for (let i = 0; i < pos.count; i += 3) {
        let y = pos.getY(i) + dt * (0.22 + (i % 7) * 0.05);
        if (y > 24) y = 0;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
      this.motes.rotation.y += dt * 0.012;
    }
    for (const rig of this.statues || []) {
      updateHeroRig(rig, dt, { moving: false, speed: 0 });
    }
    if (this.floor) this.floor.rotation.z += dt * 0.002;
  }

  dispose() {
    // Сцена полностью уничтожается вместе с RenderEngine при переходе в матч.
  }
}
