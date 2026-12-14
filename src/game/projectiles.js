// Снаряды: самонаводящиеся и линейные (скиллшоты).
import * as THREE from 'three';
import { glowSprite } from '../core/textures.js';
import { clamp, dist2 } from '../core/utils.js';

export class Projectiles {
  constructor(game) {
    this.game = game;
    this.list = [];
  }

  spawnHoming({ source, target, speed = 20, color = '#ffe0a0', size = 0.16, onHit, onMiss }) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(size, 6, 5),
      new THREE.MeshBasicMaterial({ color, toneMapped: false }),
    );
    group.add(core);
    group.add(glowSprite(color, size * 8, 0.75));
    const start = source.getChestPos();
    group.position.set(start.x, start.y, start.z);
    this.game.scene.add(group);
    this.list.push({
      kind: 'homing', group, source, target, speed, color, size,
      life: 4, onHit, onMiss, trail: 0,
    });
  }

  spawnLine({ source, x, z, angle, length = 10, speed = 25, width = 2, color = '#8fe0ff', onHit, pierce = true, onEnd, maxHits = 99 }) {
    const group = new THREE.Group();
    const start = source.getChestPos();
    group.position.set(start.x, start.y, start.z);
    const dirX = Math.sin(angle), dirZ = Math.cos(angle);
    // вытянутое тело
    const core = new THREE.Mesh(
      new THREE.CapsuleGeometry(width * 0.22, 1.2, 3, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    core.rotation.x = Math.PI / 2;
    core.position.z = 0.9;
    group.add(core);
    const glow = glowSprite(color, width * 2.2, 0.6);
    glow.position.z = 0.7;
    group.add(glow);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(width * 0.6, width * 0.06, 4, 16),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    ring.position.z = 0.8;
    group.add(ring);
    group.rotation.y = angle;
    this.game.scene.add(group);
    this.list.push({
      kind: 'line', group, source, x: start.x, z: start.z, angle, dirX, dirZ,
      speed, width, color, length, traveled: 0, hit: new Set(),
      onHit, onEnd, pierce, maxHits, trail: 0,
    });
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (p.kind === 'homing') {
        const t = p.target;
        if (!t || !t.alive) {
          this._end(p, i);
          p.onMiss?.();
          continue;
        }
        const targetPos = t.getChestPos();
        const pos = p.group.position;
        const dx = targetPos.x - pos.x, dy = targetPos.y - pos.y, dz = targetPos.z - pos.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const step = p.speed * dt;
        p.life -= dt;
        if (d <= Math.max(0.55, step)) {
          pos.set(targetPos.x, targetPos.y, targetPos.z);
          this._burst(p, pos);
          p.onHit?.(t);
          this._end(p, i);
          continue;
        }
        pos.x += dx / d * step;
        pos.y += dy / d * step;
        pos.z += dz / d * step;
        p.trail -= dt;
        if (p.trail <= 0) {
          p.trail = 0.035;
          this.game.effects.burst(pos, p.color, 1, { speed: 0.3, size: p.size * 1.3, life: 0.25, gravity: 0, drag: 2, up: 0.2 });
        }
        if (p.life <= 0) this._end(p, i);
      } else {
        p.traveled += p.speed * dt;
        p.x += p.dirX * p.speed * dt;
        p.z += p.dirZ * p.speed * dt;
        p.group.position.x = p.x;
        p.group.position.z = p.z;
        p.group.position.y = this.game.map.heightAt(p.x, p.z) + 1.1;
        p.trail -= dt;
        if (p.trail <= 0) {
          p.trail = 0.03;
          this.game.effects.burst({ x: p.x, y: p.group.position.y, z: p.z }, p.color, 1, {
            speed: 0.5, size: p.width * 0.4, life: 0.3, gravity: 0, up: 0.2,
          });
        }
        // попадания
        const enemies = this.game.unitsNear(p.x, p.z, p.width, p.source.team, p.source);
        for (const e of enemies) {
          if (p.hit.has(e.id) || e.isBuilding || !e.alive) continue;
          p.hit.add(e.id);
          p.onHit?.(e);
          this.game.effects.burst(e.getChestPos(), p.color, 12, { speed: 3, size: 0.28, life: 0.5 });
          if (!p.pierce || p.hit.size >= p.maxHits) {
            p.traveled = p.length;
            break;
          }
        }
        if (p.traveled >= p.length) {
          p.onEnd?.(p);
          this._end(p, i);
        }
      }
    }
  }

  _burst(p, pos) {
    this.game.effects.flash(pos, p.color, p.size * 14, 0.25);
    this.game.effects.burst(pos, p.color, 10, { speed: 3, size: p.size * 1.6, life: 0.4, gravity: -3 });
  }

  _end(p, i) {
    this.game.scene.remove(p.group);
    p.group.traverse(o => {
      o.material?.dispose?.();
      if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.();
    });
    this.list.splice(i, 1);
  }

  clear() {
    for (const p of this.list) {
      this.game.scene.remove(p.group);
      p.group.traverse(o => { o.material?.dispose?.(); o.geometry?.dispose?.(); });
    }
    this.list.length = 0;
  }
}
