// 3D-просмотр героя в витрине: вращение, зум, смена скина.
import * as THREE from 'three';
import { buildHeroModel, updateHeroRig, triggerHeroAnim } from '../engine/heroModel.js';
import { glowSprite } from '../core/textures.js';

export class HeroViewer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    this.camera.position.set(0, 2.4, 7.2);
    this.camera.lookAt(0, 1.4, 0);
    this.scene.add(new THREE.HemisphereLight(0x9fb8e0, 0x201810, 2.1));
    const key = new THREE.DirectionalLight(0xffe2b0, 3.2);
    key.position.set(4, 8, 6);
    key.castShadow = true;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fc8ff, 2.2);
    rim.position.set(-5, 4, -5);
    this.scene.add(rim);
    const point = new THREE.PointLight(0xffb060, 22, 18, 2);
    point.position.set(0, 3.4, 3.2);
    this.scene.add(point);
    this.key = key;

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(2.25, 2.5, 0.28, 64),
      new THREE.MeshStandardMaterial({ color: 0x1b2230, metalness: 0.72, roughness: 0.3 }),
    );
    floor.position.y = -0.18;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.floor = floor;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.3, 2.62, 96),
      new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.6, side: THREE.DoubleSide, toneMapped: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.03;
    this.scene.add(ring);
    this.ring = ring;
    const glow = new THREE.Sprite(glowSprite('#ffcf8a', 0.5).material);
    glow.scale.set(6, 6, 1);
    glow.position.set(0, 1.6, -2.4);
    this.scene.add(glow);
    this.glow = glow;

    this.root = null;
    this.rotation = 0;
    this.targetRotation = 0;
    this.dragging = false;
    this.dragStart = 0;
    this.autoSpin = true;
    this.time = 0;
    this.visible = false;
    this.raf = null;
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this._bind();
  }

  _bind() {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.dragStart = e.clientX;
      this.autoSpin = false;
      this.canvas.setPointerCapture?.(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.dragStart;
      this.dragStart = e.clientX;
      this.targetRotation += dx * 0.012;
    });
    this.canvas.addEventListener('pointerup', () => {
      this.dragging = false;
      clearTimeout(this._spinTimer);
      this._spinTimer = setTimeout(() => { this.autoSpin = true; }, 2400);
    });
    this.canvas.addEventListener('pointercancel', () => { this.dragging = false; });
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z + Math.sign(e.deltaY) * 0.45, 4.2, 9.5);
      this.camera.lookAt(0, 1.35, 0);
    }, { passive: false });
  }

  setHero(def, palette = null) {
    if (this.root) {
      this.scene.remove(this.root);
      this.root.traverse?.(o => { if (o.geometry && o.geometry.userData?.unique) o.geometry.dispose?.(); });
    }
    this.heroDef = def;
    this.rig = buildHeroModel(def, { team: 'radiant', palette, scale: 1.25 });
    this.root = this.rig.root;
    this.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.scene.add(this.root);
    triggerHeroAnim(this.rig, 'spawn');
    this.rotation = 0;
    this.targetRotation = 0;
    this.resize();
    if (!this.visible) this.start();
    this.visible = true;
  }

  resize() {
    const w = this.canvas.clientWidth || 420;
    const h = this.canvas.clientHeight || 480;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  start() {
    if (this.raf) return;
    this.visible = true;
    this.resize();
    let last = performance.now();
    const loop = (now) => {
      if (!this.visible) { this.raf = null; return; }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.update(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  update(dt) {
    this.time += dt;
    if (!this.rig) return;
    if (this.autoSpin && !this.dragging) this.targetRotation += dt * 0.55;
    this.rotation += (this.targetRotation - this.rotation) * Math.min(1, dt * 10);
    this.root.rotation.y = this.rotation;
    updateHeroRig(this.rig, dt, { moving: false, speed: 0 });
    this.ring.rotation.z += dt * 0.3;
    this.glow.material.opacity = 0.32 + Math.sin(this.time * 1.4) * 0.08;
    if (this.heroDef) {
      const c = new THREE.Color(this.heroDef.palette?.glow || '#ffcf8a');
      this.glow.material.color.copy(c);
    }
    this.renderer.render(this.scene, this.camera);
  }

  stop() {
    this.visible = false;
  }

  dispose() {
    this.stop();
    window.removeEventListener('resize', this._onResize);
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.renderer.dispose();
    this.scene.clear();
  }
}
