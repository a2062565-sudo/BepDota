import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { clamp } from './utils.js';

export const QUALITY_PRESETS = {
  verylow: { pixelRatio: 0.8, shadows: 'off', shadowSize: 0, bloom: false, particles: 0.35, viewDistance: 0.6, antialias: false, segments: 0.55, textureScale: 0.5 },
  low: { pixelRatio: 1.0, shadows: 'low', shadowSize: 512, bloom: false, particles: 0.55, viewDistance: 0.78, antialias: false, segments: 0.7, textureScale: 0.65 },
  medium: { pixelRatio: 1.2, shadows: 'medium', shadowSize: 1024, bloom: false, particles: 0.8, viewDistance: 0.9, antialias: true, segments: 0.85, textureScale: 0.85 },
  high: { pixelRatio: 1.6, shadows: 'high', shadowSize: 2048, bloom: true, particles: 1.0, viewDistance: 1.0, antialias: true, segments: 1.0, textureScale: 1.0 },
  ultra: { pixelRatio: 2.0, shadows: 'ultra', shadowSize: 4096, bloom: true, particles: 1.35, viewDistance: 1.2, antialias: true, segments: 1.25, textureScale: 1.0 },
};

export class RenderEngine {
  constructor(canvas, settings, opts = {}) {
    this.canvas = canvas;
    this.settings = settings;
    this.opts = opts;
    this.isMenu = !!opts.menu;
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.isMenu ? 1.12 : 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.isMenu ? 0x0d1420 : 0x9fb6c8);
    this.scene.fog = new THREE.FogExp2(this.isMenu ? 0x0b121c : 0xa8bccb, this.isMenu ? 0.006 : 0.0032);
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 900);
    this.camera.position.set(0, 42, 44);
    this.camera.lookAt(0, 0, 0);
    this.clock = new THREE.Clock();
    this.composer = null;
    this.quality = QUALITY_PRESETS[settings?.graphics?.preset] || QUALITY_PRESETS.high;
    this.fps = 60; this.avgFps = 60; this.frameCount = 0; this.lastFpsTime = performance.now();
    this._updateSize();
    this._setupLights();
    this._setupSky();
    this.applyQuality(settings, true);
    this.running = false;
    this._loop = this._loop.bind(this);
    window.addEventListener('resize', () => this._updateSize());
  }

  _setupLights() {
    this.hemi = new THREE.HemisphereLight(this.isMenu ? 0x8298c8 : 0xbfd4e8, this.isMenu ? 0x14100c : 0x4a4330, this.isMenu ? 1.25 : 1.5);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(this.isMenu ? 0xffe2b0 : 0xfff3d6, this.isMenu ? 2.3 : 2.6);
    sun.position.set(-42, 70, 34);
    sun.castShadow = true;
    sun.shadow.mapSize.set(this.quality.shadowSize || 1024, this.quality.shadowSize || 1024);
    sun.shadow.camera.left = -this.isMenu ? -25 : -65;
    sun.shadow.camera.right = this.isMenu ? 25 : 65;
    sun.shadow.camera.top = this.isMenu ? 25 : 65;
    sun.shadow.camera.bottom = this.isMenu ? -25 : -65;
    sun.shadow.camera.near = 5; sun.shadow.camera.far = 190;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.035;
    this.sun = sun;
    this.scene.add(sun);
    this.scene.add(sun.target);
    const fill = new THREE.DirectionalLight(this.isMenu ? 0x5a7aa8 : 0x8aa8c8, this.isMenu ? 1.2 : 0.8);
    fill.position.set(45, 28, -38);
    this.scene.add(fill);
    this.fill = fill;
    const rim = new THREE.DirectionalLight(this.isMenu ? 0xff9a4a : 0xffd8a0, this.isMenu ? 1.6 : 0.45);
    rim.position.set(-20, 12, -50);
    this.scene.add(rim);
    this.rim = rim;
  }

  _setupSky() {
    const uniforms = {
      topColor: { value: new THREE.Color(this.isMenu ? 0x050a14 : 0x5f8fb8) },
      midColor: { value: new THREE.Color(this.isMenu ? 0x1c3048 : 0xb9d2e0) },
      bottomColor: { value: new THREE.Color(this.isMenu ? 0x6a4a3a : 0xdfe4d5) },
      sunColor: { value: new THREE.Color(this.isMenu ? 0xffcf8a : 0xffe9c4) },
      sunDir: { value: new THREE.Vector3(-0.45, 0.62, 0.36).normalize() },
      offset: { value: 0.0 },
      night: { value: 0.0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `
        varying vec3 vDir;
        void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
      `,
      fragmentShader: `
        uniform vec3 topColor, midColor, bottomColor, sunColor, sunDir;
        uniform float offset, night;
        varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y * 1.4 + offset, 0.0, 1.0);
          vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.32, h));
          col = mix(col, topColor, smoothstep(0.3, 0.95, h));
          float sun = max(dot(normalize(vDir), sunDir), 0.0);
          col += sunColor * (pow(sun, 220.0) * 1.9 + pow(sun, 7.0) * 0.16);
          float stars = step(0.9985, fract(sin(dot(vDir.xy * 733.0, vec2(12.9898,78.233))) * 43758.5453));
          col += vec3(stars * 0.7 * night * smoothstep(0.1, 0.6, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyUniforms = uniforms;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), skyMat);
    this.scene.add(this.sky);
  }

  setTimeOfDay(t) {
    if (!this.skyUniforms || this.isMenu) return;
    const night = Math.max(0, 0.18 + Math.sin(t * Math.PI * 2 - Math.PI / 2) * 0.72);
    this.skyUniforms.night.value = clamp(night, 0, 1);
    this.skyUniforms.topColor.value.setHex(night > 0.5 ? 0x0a1428 : 0x5f8fb8);
    this.skyUniforms.bottomColor.value.setHex(night > 0.5 ? 0x2a3448 : 0xdfe4d5);
    this.hemi.intensity = 1.5 - night * 0.7;
    this.sun.intensity = 2.6 - night * 1.7;
    this.rim.intensity = 0.45 + night * 0.4;
  }

  applyQuality(settings, force = false) {
    if (!settings) return;
    this.settings = settings;
    const presetId = settings.graphics?.preset || 'high';
    const preset = QUALITY_PRESETS[presetId] || QUALITY_PRESETS.high;
    this.quality = { ...preset };
    const g = settings.graphics;
    if (g.shadows) this.quality.shadows = g.shadows;
    if (g.particles) this.quality.particles = preset.particles * g.particles;
    if (g.renderScale) this.quality.pixelRatio = preset.pixelRatio * g.renderScale;
    this.renderer.shadowMap.enabled = this.quality.shadows !== 'off';
    if (this.sun) {
      this.sun.castShadow = this.quality.shadows !== 'off';
      const size = { off: 0, low: 512, medium: 1024, high: 2048, ultra: 4096 }[this.quality.shadows] || 1024;
      if (size !== this.sun.shadow.mapSize.x) {
        this.sun.shadow.mapSize.set(size, size);
        if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
      }
      // Меню имеет компактную сцену, игровой мир — большую
      const camSize = this.isMenu ? 22 : 62;
      this.sun.shadow.camera.left = -camSize;
      this.sun.shadow.camera.right = camSize;
      this.sun.shadow.camera.top = camSize;
      this.sun.shadow.camera.bottom = -camSize;
      this.sun.shadow.camera.updateProjectionMatrix();
    }
    this.renderer.shadowMap.type = this.quality.shadows === 'ultra' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this._updateSize();
    const wantBloom = !!g.postfx && this.quality.bloom;
    if (wantBloom) this._setupComposer();
    else if (this.composer) { this.composer = null; }
    if (this.scene?.fog) {
      const f = this.scene.fog;
      if (f.isFogExp2) f.density = (this.isMenu ? 0.006 : 0.0032) / (g.viewDistance || 1);
    }
  }

  _setupComposer() {
    if (this.composer) { this._resizeComposer(); return; }
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    const target = new THREE.WebGLRenderTarget(Math.max(2, size.x), Math.max(2, size.y), {
      type: THREE.HalfFloatType, samples: this.quality.antialias ? 2 : 0,
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.33, 0.55, 0.82);
    this.composer.addPass(bloom);
    this.composer.addPass(new OutputPass());
    this.bloomPass = bloom;
    this._resizeComposer();
  }

  _resizeComposer() {
    if (!this.composer) return;
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    this.composer.setSize(size.x, size.y);
  }

  _updateSize() {
    if (!this.canvas) return;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.2) * (this.quality?.pixelRatio || 1);
    const cap = this.isMobile() ? 1.4 : 2.2;
    this.renderer.setPixelRatio(Math.min(dpr, cap));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    if (this.composer) this.composer.setSize(w, h);
  }

  isMobile() { return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''); }

  dynamicResolution(fps) {
    if (!this.settings?.graphics?.dynamicQuality) return;
    if (fps < 38 && this.quality.pixelRatio > 0.65) {
      this.quality.pixelRatio = Math.max(0.65, this.quality.pixelRatio - 0.04);
      this._updateSize();
    } else if (fps > 57 && this.quality.pixelRatio < (QUALITY_PRESETS[this.settings.graphics.preset]?.pixelRatio || 1.4)) {
      this.quality.pixelRatio = Math.min(QUALITY_PRESETS[this.settings.graphics.preset]?.pixelRatio || 1.4, this.quality.pixelRatio + 0.01);
      this._updateSize();
    }
  }

  start(update) {
    this.updateFn = update;
    if (this.running) return;
    this.running = true;
    this.clock.start();
    this.renderer.setAnimationLoop(this._loop);
  }

  stop() { this.running = false; this.renderer.setAnimationLoop(null); }

  _loop(time) {
    if (!this.running) return;
    const raw = this.clock.getDelta();
    let dt = Math.min(raw, 0.05);
    const limit = this.settings?.graphics?.fpsLimit || 0;
    if (limit > 0) {
      this._accum = (this._accum || 0) + raw;
      if (this._accum < 1 / limit) return;
      dt = Math.min(this._accum, 0.05);
      this._accum = 0;
    }
    this.frameCount++;
    if (time - this.lastFpsTime > 700) {
      this.fps = Math.round(this.frameCount * 1000 / (time - this.lastFpsTime));
      this.avgFps = this.avgFps * 0.7 + this.fps * 0.3;
      this.frameCount = 0; this.lastFpsTime = time;
      if (!this.isMenu) this.dynamicResolution(this.fps);
    }
    if (this.updateFn) this.updateFn(dt, time);
    if (this.sky) this.sky.position.copy(this.camera.position);
    if (this.sun) {
      if (this.isMenu) {
        this.sun.position.set(this.camera.position.x - 24, 40, this.camera.position.z + 24);
        this.sun.target.position.set(0, 0, 0);
        this.sun.target.updateMatrixWorld();
      }
    }
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.stop();
    if (this.composer) this.composer.dispose?.();
    this.renderer.dispose();
    this.scene.traverse(o => {
      if (o.geometry) o.geometry.dispose?.();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) { for (const k in m) { if (m[k]?.isTexture) m[k].dispose?.(); } m.dispose?.(); }
      }
    });
  }
}
