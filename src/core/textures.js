import * as THREE from 'three';
import { makeCanvas, mulberry32, clamp } from './utils.js';

const cache = new Map();
let rendererRef = null;

export function initTextures(renderer) { rendererRef = renderer; }

function register(name, texture, colorSpace = false) {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  if (rendererRef) texture.anisotropy = Math.min(8, rendererRef.capabilities.getMaxAnisotropy());
  texture.colorSpace = colorSpace ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.needsUpdate = true;
  cache.set(name, texture);
  return texture;
}

function toTexture(canvas, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

function heightToNormal(canvas, strength = 2.0) {
  const w = canvas.width, h = canvas.height;
  const src = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(w, h);
  const height = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) height[i] = (src[i * 4] * 0.299 + src[i * 4 + 1] * 0.587 + src[i * 4 + 2] * 0.114) / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const xl = (x - 1 + w) % w, xr = (x + 1) % w, yu = (y - 1 + h) % h, yd = (y + 1) % h;
      const dx = (height[y * w + xl] - height[y * w + xr]) * strength;
      const dy = (height[yu * w + x] - height[yd * w + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      img.data[i] = (dx / len * 0.5 + 0.5) * 255;
      img.data[i + 1] = (dy / len * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / len * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function paintNoise(ctx, w, h, rnd, base, variance) {
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const n = (rnd() - 0.5) * variance;
    img.data[i * 4] = clamp(base[0] + n, 0, 255);
    img.data[i * 4 + 1] = clamp(base[1] + n, 0, 255);
    img.data[i * 4 + 2] = clamp(base[2] + n, 0, 255);
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

export function grassTexture() {
  if (cache.has('grass')) return cache.get('grass');
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(4412);
  paintNoise(ctx, size, size, rnd, [49, 78, 43], 34);
  for (let i = 0; i < 7000; i++) {
    const x = rnd() * size, y = rnd() * size;
    const len = 2 + rnd() * 9;
    const g = 45 + rnd() * 55;
    ctx.strokeStyle = `rgba(${28 + rnd() * 24},${g},${24 + rnd() * 20},${0.18 + rnd() * 0.4})`;
    ctx.lineWidth = 0.6 + rnd() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (rnd() - 0.5) * 5, y - len * 0.6, x + (rnd() - 0.5) * 8, y - len);
    ctx.stroke();
  }
  for (let i = 0; i < 260; i++) {
    const x = rnd() * size, y = rnd() * size, r = 6 + rnd() * 30;
    const grd = ctx.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(${70 + rnd() * 40},${85 + rnd() * 40},${45},0.08)`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return register('grass', toTexture(c, true), true);
}

export function dirtTexture() {
  if (cache.has('dirt')) return cache.get('dirt');
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(991);
  paintNoise(ctx, size, size, rnd, [104, 86, 61], 26);
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = `rgba(${60 + rnd() * 70},${45 + rnd() * 50},${28 + rnd() * 40},${0.15 + rnd() * 0.3})`;
    const w = 1 + rnd() * 4;
    ctx.beginPath(); ctx.ellipse(rnd() * size, rnd() * size, w, w * 0.5, rnd() * 6, 0, Math.PI * 2); ctx.fill();
  }
  return register('dirt', toTexture(c, true), true);
}

export function rockTexture() {
  if (cache.has('rock')) return cache.get('rock');
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(2299);
  paintNoise(ctx, size, size, rnd, [100, 100, 94], 42);
  for (let i = 0; i < 90; i++) {
    ctx.strokeStyle = `rgba(30,30,28,${0.12 + rnd() * 0.2})`;
    ctx.lineWidth = 0.8 + rnd() * 3;
    ctx.beginPath();
    let x = rnd() * size, y = rnd() * size;
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 80; y += (rnd() - 0.5) * 80; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return register('rock', toTexture(c, true), true);
}

export function stoneNormal() {
  if (cache.has('stoneNormal')) return cache.get('stoneNormal');
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(8812);
  paintNoise(ctx, size, size, rnd, [128, 128, 128], 70);
  for (let i = 0; i < 80; i++) {
    const x = rnd() * size, y = rnd() * size, w = 10 + rnd() * 50, h = 8 + rnd() * 40;
    ctx.strokeStyle = `rgba(${rnd() > 0.5 ? 200 : 60},${rnd() > 0.5 ? 200 : 60},${rnd() > 0.5 ? 200 : 60},0.25)`;
    ctx.lineWidth = 1 + rnd() * 2;
    ctx.strokeRect(x, y, w, h);
  }
  const normal = heightToNormal(c, 1.6);
  return register('stoneNormal', toTexture(normal, false), false);
}

export function clothNormal() {
  if (cache.has('clothNormal')) return cache.get('clothNormal');
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, size, size);
  const rnd = mulberry32(5511);
  for (let i = 0; i < size; i += 3) {
    ctx.strokeStyle = `rgba(${90 + rnd() * 80},${90 + rnd() * 80},${90 + rnd() * 80},0.35)`;
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + Math.sin(i) * 2, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i + Math.cos(i) * 2); ctx.stroke();
  }
  return register('clothNormal', toTexture(heightToNormal(c, 0.8), false), false);
}

export function metalNormal() {
  if (cache.has('metalNormal')) return cache.get('metalNormal');
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, size, size);
  const rnd = mulberry32(9182);
  for (let i = 0; i < 400; i++) {
    ctx.strokeStyle = `rgba(${rnd() > 0.5 ? 190 : 50},${rnd() > 0.5 ? 190 : 50},${rnd() > 0.5 ? 190 : 50},0.22)`;
    ctx.lineWidth = 0.5 + rnd() * 1.5;
    const y = rnd() * size;
    ctx.beginPath(); ctx.moveTo(rnd() * 60, y); ctx.lineTo(size - rnd() * 60, y + (rnd() - 0.5) * 6); ctx.stroke();
  }
  return register('metalNormal', toTexture(heightToNormal(c, 1.2), false), false);
}

export function barkTexture() {
  if (cache.has('bark')) return cache.get('bark');
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(7712);
  paintNoise(ctx, size, size, rnd, [60, 43, 30], 26);
  for (let i = 0; i < 90; i++) {
    ctx.strokeStyle = `rgba(${25 + rnd() * 30},${18 + rnd() * 20},${10 + rnd() * 15},${0.3 + rnd() * 0.4})`;
    ctx.lineWidth = 1 + rnd() * 4;
    ctx.beginPath();
    let x = rnd() * size, y = 0;
    ctx.moveTo(x, y);
    while (y < size) { y += 12 + rnd() * 22; x += (rnd() - 0.5) * 8; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return register('bark', toTexture(c, true), true);
}

export function waterNormal() {
  if (cache.has('waterNormal')) return cache.get('waterNormal');
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, size, size);
  const rnd = mulberry32(3388);
  for (let i = 0; i < 55; i++) {
    const cx = rnd() * size, cy = rnd() * size;
    for (let k = 0; k < 4; k++) {
      ctx.strokeStyle = `rgba(${110 + rnd() * 70},${110 + rnd() * 70},${110 + rnd() * 70},0.5)`;
      ctx.lineWidth = 1 + rnd();
      ctx.beginPath();
      ctx.ellipse(cx, cy, 8 + k * 12 + rnd() * 10, 3 + k * 4, rnd() * Math.PI, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  return register('waterNormal', toTexture(heightToNormal(c, 0.7), false), false);
}

export function particleTexture() {
  if (cache.has('particle')) return cache.get('particle');
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.25)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  cache.set('particle', t);
  return t;
}

export function runeTexture() {
  if (cache.has('rune')) return cache.get('rune');
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(128, 128, 100, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(128, 128, 76, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80);
    ctx.lineTo(128 + Math.cos(a) * 98, 128 + Math.sin(a) * 98);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(128 + Math.cos(a + Math.PI / 8) * 90, 128 + Math.sin(a + Math.PI / 8) * 90, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
  }
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 - Math.PI / 2;
    const x = 128 + Math.cos(a) * 54, y = 128 + Math.sin(a) * 54;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set('rune', t);
  return t;
}

export function shadowTexture() {
  if (cache.has('shadow')) return cache.get('shadow');
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.3)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  cache.set('shadow', t);
  return t;
}

export function selectionTexture() {
  if (cache.has('selection')) return cache.get('selection');
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.translate(128, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 6;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, 108, i * Math.PI / 2 + 0.18, i * Math.PI / 2 + Math.PI / 2 - 0.18);
    ctx.stroke();
  }
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 96, 0, Math.PI * 2); ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set('selection', t);
  return t;
}

export function disposeTextures() {
  for (const t of cache.values()) t.dispose?.();
  cache.clear();
}

// Материалы: базовая PBR-палитра для процедурных моделей.
const matCache = new Map();

export function heroMaterial(color, { metalness = 0.15, roughness = 0.72, map = null, normalMap = null, emissive = null, emissiveIntensity = 0, flatShading = false, transparent = false, opacity = 1 } = {}) {
  const key = [color, metalness, roughness, map, normalMap, emissive, emissiveIntensity, flatShading, transparent, opacity].join('|');
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({
    color, metalness, roughness, map, normalMap,
    emissive: emissive || 0x000000, emissiveIntensity,
    flatShading, transparent, opacity,
    side: transparent ? THREE.DoubleSide : THREE.FrontSide,
  });
  matCache.set(key, m);
  return m;
}

export function clothMaterial(color) {
  return heroMaterial(color, { roughness: 0.9, metalness: 0.02, normalMap: clothNormal() });
}
export function metalMaterial(color) {
  return heroMaterial(color, { roughness: 0.34, metalness: 0.8, normalMap: metalNormal() });
}
export function glowMaterial(color) {
  return new THREE.MeshBasicMaterial({ color, toneMapped: false });
}
export function stoneMaterial(color = '#8c8474') {
  return heroMaterial(color, { roughness: 0.92, metalness: 0.03, map: rockTexture(), normalMap: stoneNormal() });
}
export function barkMaterial() {
  return heroMaterial('#6a4a34', { roughness: 0.95, metalness: 0, map: barkTexture() });
}
export function clearMaterialCache() {
  for (const m of matCache.values()) m.dispose();
  matCache.clear();
}

export function glowSprite(color, scale = 1, opacity = 0.6) {
  const mat = new THREE.SpriteMaterial({ map: particleTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(scale, scale, scale);
  return s;
}
