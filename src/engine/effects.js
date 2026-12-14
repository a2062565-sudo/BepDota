// Визуальные эффекты: частицы, лучи, кольца, телеграфы и летающий текст.
// Один общий пул частиц (Points + шейдер), пул временных мешей и спрайтов.
import * as THREE from 'three';
import { particleTexture, runeTexture } from '../core/textures.js';
import { clamp, rand, TAU } from '../core/utils.js';

const MAX_PARTICLES = 2400;

const VERT = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vColor = aColor;
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * (420.0 / max(1.0, -mv.z));
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
uniform sampler2D uMap;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 tex = texture2D(uMap, gl_PointCoord);
  float a = tex.a * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor * tex.rgb, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const KIND_COLORS = {
  physical: '#ffe8d0',
  magic: '#8fc8ff',
  pure: '#ffd27a',
  heal: '#7affa0',
  shield: '#a8e8ff',
  gold: '#ffd75a',
  xp: '#c8a0ff',
  miss: '#b8bcc4',
  stun: '#ffd75a',
  crit: '#ff6a4a',
};

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.time = 0;
    this.items = [];
    this.texts = [];
    this.textPool = [];
    this.shake = 0;

    const n = MAX_PARTICLES;
    this.pPositions = new Float32Array(n * 3);
    this.pColors = new Float32Array(n * 3);
    this.pSizes = new Float32Array(n);
    this.pAlphas = new Float32Array(n);
    this.particles = new Array(n);
    for (let i = 0; i < n; i++) {
      this.particles[i] = {
        active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 1, size: 1, cr: 1, cg: 1, cb: 1,
        gravity: 0, drag: 0, grow: 0, fadeIn: 0,
      };
      this.pPositions[i * 3 + 1] = -999;
    }
    this.cursor = 0;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPositions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.pColors, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.pSizes, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.pAlphas, 1).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 400);

    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: particleTexture() } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    scene.add(this.points);
    this.geo = geo;

    this.flashTex = particleTexture();
    this._tmpV = new THREE.Vector3();
    this._tmpQ = new THREE.Quaternion();
    this._up = new THREE.Vector3(0, 1, 0);
    this._color = new THREE.Color();
  }

  // ─────────── частицы ───────────
  emit(x, y, z, opts = {}) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    const color = opts.color || '#ffffff';
    this._color.set(color);
    p.active = true;
    p.x = x; p.y = y; p.z = z;
    const sp = opts.speed ?? 2;
    const a = opts.angle ?? Math.random() * TAU;
    const up = opts.up ?? 2;
    p.vx = Math.cos(a) * sp * rand(0.3, 1) + (opts.vx || 0);
    p.vz = Math.sin(a) * sp * rand(0.3, 1) + (opts.vz || 0);
    p.vy = rand(0.15, 1) * up + (opts.vy || 0);
    p.life = p.maxLife = (opts.life ?? 0.7) * rand(0.75, 1.25);
    p.size = (opts.size ?? 0.4) * rand(0.7, 1.3);
    p.cr = this._color.r; p.cg = this._color.g; p.cb = this._color.b;
    p.gravity = opts.gravity ?? -4;
    p.drag = opts.drag ?? 1.6;
    p.grow = opts.grow ?? -0.4;
    p.fadeIn = opts.fadeIn ?? 0.06;
    return p;
  }

  burst(pos, color, count = 14, opts = {}) {
    const colors = opts.colors || null;
    const spread = opts.spread ?? 0;
    for (let i = 0; i < count; i++) {
      const c = colors ? colors[Math.floor(Math.random() * colors.length)] : color;
      const x = pos.x + rand(-spread, spread);
      const z = pos.z + rand(-spread, spread);
      const y = (pos.y ?? 0.6) + rand(-spread * 0.4, spread * 0.4);
      this.emit(x, y, z, { ...opts, color: c });
    }
  }

  sparkle(pos, color, radius = 0.8, count = 10, opts = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const r = Math.random() * radius;
      this.emit(pos.x + Math.cos(a) * r, (pos.y ?? 1) + Math.random() * 0.8, pos.z + Math.sin(a) * r, {
        color, speed: 0.4, up: 1.6, life: 0.8, size: 0.3, gravity: 1.2, drag: 0.6, ...opts,
      });
    }
  }

  // ─────────── вспышка ───────────
  flash(pos, color = '#ffffff', scale = 2.4, life = 0.28) {
    const mat = new THREE.SpriteMaterial({
      map: this.flashTex, color, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const s = new THREE.Sprite(mat);
    s.position.set(pos.x, pos.y ?? 1, pos.z);
    s.scale.setScalar(scale * 0.3);
    this.scene.add(s);
    this.items.push({ obj: s, kind: 'flash', life, maxLife: life, scale });
  }

  // ─────────── кольцо ───────────
  ring(pos, color = '#ffffff', opts = {}) {
    const r0 = opts.r0 ?? 0.4;
    const r1 = opts.r1 ?? 4;
    const life = opts.life ?? 0.5;
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: opts.opacity ?? 0.8, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const geo = new THREE.RingGeometry(0.82, 1, 48);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, (pos.y ?? 0.12) + 0.01, pos.z);
    mesh.scale.setScalar(r0);
    this.scene.add(mesh);
    this.items.push({ obj: mesh, kind: 'ring', life, maxLife: life, r0, r1, geo });
    return mesh;
  }

  // ─────────── телеграф области ───────────
  telegraph(pos, radius, color = '#ff8a5a', life = 0.6, opts = {}) {
    const group = new THREE.Group();
    group.position.set(pos.x, (pos.y ?? 0.1) + 0.02, pos.z);
    const fillMat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: opts.fillOpacity ?? 0.16, side: THREE.DoubleSide,
      depthWrite: false, toneMapped: false,
    });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(radius, 44), fillMat);
    fill.rotation.x = -Math.PI / 2;
    group.add(fill);
    const edgeMat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.85, side: THREE.DoubleSide,
      depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    });
    const edge = new THREE.Mesh(new THREE.RingGeometry(radius * 0.94, radius, 48), edgeMat);
    edge.rotation.x = -Math.PI / 2;
    edge.position.y = 0.01;
    group.add(edge);
    if (opts.rune !== false) {
      const runeMat = new THREE.MeshBasicMaterial({
        map: runeTexture(), color, transparent: true, opacity: 0.35,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      });
      const rune = new THREE.Mesh(new THREE.PlaneGeometry(radius * 1.6, radius * 1.6), runeMat);
      rune.rotation.x = -Math.PI / 2;
      rune.position.y = 0.02;
      group.add(rune);
      group.userData.rune = rune;
    }
    this.scene.add(group);
    this.items.push({ obj: group, kind: 'telegraph', life, maxLife: life, radius, fillMat, edgeMat });
    return group;
  }

  // ─────────── луч ───────────
  beam(from, to, color = '#8fe0ff', opts = {}) {
    const life = opts.life ?? 0.3;
    const width = opts.width ?? 0.16;
    const a = new THREE.Vector3(from.x, from.y ?? 1, from.z);
    const b = new THREE.Vector3(to.x, to.y ?? 1, to.z);
    const dir = b.clone().sub(a);
    const len = dir.length();
    if (len < 0.01) return;
    const geo = new THREE.CylinderGeometry(width, width * 0.65, 1, 6, 1, true);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(a);
    mesh.quaternion.setFromUnitVectors(this._up, dir.normalize());
    mesh.scale.set(1, len, 1);
    this.scene.add(mesh);
    this.items.push({ obj: mesh, kind: 'beam', life, maxLife: life, geo });
    // Яркое ядро
    const core = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.4, width * 0.2, 1, 5, 1, true), new THREE.MeshBasicMaterial({
      color: '#ffffff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    core.position.copy(a);
    core.quaternion.copy(mesh.quaternion);
    core.scale.set(1, len, 1);
    this.scene.add(core);
    this.items.push({ obj: core, kind: 'beamCore', life, maxLife: life });
    if (opts.flash !== false) {
      this.flash(from, color, 1.4, life);
      this.flash(to, color, 1.8, life);
    }
  }

  // ─────────── молния ───────────
  lightning(from, to, color = '#8fe8ff', opts = {}) {
    const life = opts.life ?? 0.28;
    const a = new THREE.Vector3(from.x, from.y ?? 1, from.z);
    const b = new THREE.Vector3(to.x, to.y ?? 1, to.z);
    const segs = 10;
    const jitter = opts.jitter ?? 1.1;
    const points = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = a.clone().lerp(b, t);
      if (i > 0 && i < segs) {
        p.x += rand(-jitter, jitter);
        p.y += rand(-jitter * 0.5, jitter * 0.5);
        p.z += rand(-jitter, jitter);
      }
      points.push(p);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({
      color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.items.push({ obj: line, kind: 'line', life, maxLife: life, geo });
    // утолщённое свечение
    const geo2 = new THREE.BufferGeometry().setFromPoints(points);
    const line2 = new THREE.Line(geo2, new THREE.LineBasicMaterial({
      color: '#ffffff', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    this.scene.add(line2);
    this.items.push({ obj: line2, kind: 'line', life, maxLife: life, geo: geo2 });
    this.flash(from, color, 1.6, life);
    this.flash(to, color, 2.2, life);
  }

  // ─────────── всплеск исцеления / ауры ───────────
  healBurst(pos, color = '#7affa0', radius = 1.2) {
    this.ring(pos, color, { r0: 0.3, r1: radius * 2.4, life: 0.7, opacity: 0.6 });
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * TAU;
      const r = Math.random() * radius;
      this.emit(pos.x + Math.cos(a) * r, pos.y ?? 0.2, pos.z + Math.sin(a) * r, {
        color, speed: 0.2, up: 3.2, life: 1.1, size: 0.32, gravity: -1.4, drag: 0.8,
      });
    }
  }

  levelUp(pos, color = '#ffd75a') {
    this.ring(pos, color, { r0: 0.5, r1: 3.2, life: 0.9, opacity: 0.9 });
    this.ring({ x: pos.x, y: 0.3, z: pos.z }, '#ffffff', { r0: 0.2, r1: 2.2, life: 0.6, opacity: 0.6 });
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * TAU;
      this.emit(pos.x + Math.cos(a) * 0.6, 0.4 + Math.random() * 1.6, pos.z + Math.sin(a) * 0.6, {
        color: i % 3 ? color : '#ffffff', speed: 0.8, up: 5, life: 1.2, size: 0.3, gravity: -2.2, drag: 1.0,
      });
    }
    this.flash({ x: pos.x, y: 1.2, z: pos.z }, color, 4, 0.5);
  }

  // ─────────── летающий боевой текст ───────────
  text(pos, str, kind = 'physical', opts = {}) {
    const color = opts.color || KIND_COLORS[kind] || '#ffffff';
    const size = opts.size || 0.55;
    let entry = this.textPool.pop();
    if (!entry) {
      const canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 96;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({
        map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.renderOrder = 20;
      entry = { sprite, canvas, ctx: canvas.getContext('2d'), tex };
    }
    const { canvas, ctx, sprite } = entry;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `800 ${opts.big ? 52 : 44}px Manrope, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(6,8,12,0.88)';
    ctx.strokeText(str, 128, 50);
    ctx.fillStyle = color;
    ctx.fillText(str, 128, 50);
    entry.tex.needsUpdate = true;
    sprite.material.opacity = 1;
    sprite.position.set(pos.x, (pos.y ?? 1.6) + 0.4, pos.z);
    const s = size * (opts.big ? 1.5 : 1);
    sprite.scale.set(s * 2.6, s, 1);
    if (!sprite.parent) this.scene.add(sprite);
    this.texts.push({
      entry, life: opts.life ?? 1.15, maxLife: opts.life ?? 1.15,
      vy: opts.vy ?? 1.1, vx: opts.vx ?? rand(-0.25, 0.25), vz: 0,
      scale: s,
    });
  }

  combatText(pos, amount, kind = 'physical', opts = {}) {
    const n = Math.round(amount);
    if (n <= 0 && kind !== 'heal') return;
    this.text(pos, kind === 'heal' ? `+${n}` : `${n}`, kind, opts);
  }

  shakeCamera(amount = 0.3) {
    this.shake = Math.min(1.2, this.shake + amount);
  }

  // ─────────── обновление ───────────
  update(dt) {
    this.time += dt;
    const pos = this.pPositions, col = this.pColors, sizes = this.pSizes, alphas = this.pAlphas;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) { alphas[i] = 0; continue; }
      p.life -= dt;
      if (p.life <= 0) { p.active = false; alphas[i] = 0; pos[i * 3 + 1] = -999; continue; }
      const t = 1 - p.life / p.maxLife;
      const drag = Math.max(0, 1 - p.drag * dt);
      p.vx *= drag; p.vz *= drag;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.25; }
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      col[i * 3] = p.cr; col[i * 3 + 1] = p.cg; col[i * 3 + 2] = p.cb;
      sizes[i] = p.size * (1 + p.grow * t);
      let a = t / Math.max(0.001, p.fadeIn);
      if (a > 1) a = 1 - (t - p.fadeIn) / Math.max(0.01, 1 - p.fadeIn);
      alphas[i] = clamp(a, 0, 1) * 0.95;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;

    // временные объекты
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life -= dt;
      const t = clamp(1 - it.life / it.maxLife, 0, 1);
      if (it.kind === 'ring') {
        const r = it.r0 + (it.r1 - it.r0) * easeOut(t);
        it.obj.scale.setScalar(r);
        it.obj.material.opacity = (1 - t) * 0.85;
      } else if (it.kind === 'telegraph') {
        it.fillMat.opacity = (1 - t) * 0.16;
        it.edgeMat.opacity = (1 - t) * 0.9;
        if (it.obj.userData.rune) it.obj.userData.rune.material.opacity = (1 - t) * 0.4;
        it.obj.scale.setScalar(1 + t * 0.03);
      } else if (it.kind === 'flash') {
        const s = it.scale * (0.4 + easeOut(t) * 0.9);
        it.obj.scale.setScalar(s);
        it.obj.material.opacity = (1 - t) * 0.95;
      } else if (it.kind === 'beam' || it.kind === 'beamCore') {
        it.obj.material.opacity = (1 - t) * (it.kind === 'beamCore' ? 0.9 : 0.85);
        it.obj.scale.x = 1 - t * 0.5;
        it.obj.scale.z = 1 - t * 0.5;
      } else if (it.kind === 'line') {
        it.obj.material.opacity = (1 - t) * 0.95;
      }
      if (it.life <= 0) {
        this.scene.remove(it.obj);
        it.obj.material?.dispose?.();
        it.geo?.dispose?.();
        if (it.kind === 'telegraph') {
          it.obj.traverse(o => { if (o.geometry) o.geometry.dispose?.(); });
        }
        this.items.splice(i, 1);
      }
    }

    // текст
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      const p = 1 - t.life / t.maxLife;
      t.entry.sprite.position.y += t.vy * dt;
      t.entry.sprite.position.x += t.vx * dt;
      t.entry.sprite.material.opacity = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
      const s = t.scale * (1 + p * 0.15);
      t.entry.sprite.scale.set(s * 2.6, s, 1);
      if (t.life <= 0) {
        this.scene.remove(t.entry.sprite);
        this.textPool.push(t.entry);
        this.texts.splice(i, 1);
      }
    }

    this.shake = Math.max(0, this.shake - dt * 2.4);
  }

  clear() {
    for (const it of this.items) {
      this.scene.remove(it.obj);
      it.obj.material?.dispose?.();
      it.geo?.dispose?.();
      if (it.kind === 'telegraph') it.obj.traverse(o => o.geometry?.dispose?.());
    }
    this.items.length = 0;
    for (const t of this.texts) this.scene.remove(t.entry.sprite);
    this.texts.length = 0;
    for (const p of this.particles) { p.active = false; }
    for (let i = 0; i < MAX_PARTICLES; i++) this.pAlphas[i] = 0;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.shake = 0;
  }

  dispose() {
    this.clear();
    this.scene.remove(this.points);
    this.geo.dispose();
    this.points.material.dispose();
    for (const e of this.textPool) { e.tex.dispose(); e.sprite.material.dispose(); }
    this.textPool.length = 0;
  }
}

function easeOut(t) { return 1 - (1 - t) * (1 - t); }
