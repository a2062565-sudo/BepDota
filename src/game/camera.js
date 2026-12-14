// Камера матча: следование за героем, панорамирование, зум, тряска.
import { clamp, lerp } from '../core/utils.js';

export class MatchCamera {
  constructor(game) {
    this.game = game;
    this.x = game.playerHero?.x ?? 0;
    this.z = game.playerHero?.z ?? 0;
    this.panX = 0;
    this.panZ = 0;
    this.distance = 43;
    this.targetDistance = 43;
    // Камера смотрит по диагонали карты от своей базы к центру.
    this.viewX = game.playerTeam === 'dire' ? -1 : 1;
    this.viewZ = game.playerTeam === 'dire' ? 1 : -1;
    this.lookAhead = 4;
    this.freePan = false;
    this.panSpeed = 34;
    this._apply(0, true);
  }

  setFocus(x, z, instant = false) {
    this.panX = 0;
    this.panZ = 0;
    this.freePan = false;
    if (instant) {
      this.x = x; this.z = z;
      this._apply(0, true);
    }
  }

  zoom(delta) {
    this.targetDistance = clamp(this.targetDistance + delta * 3.2, 18, 62);
  }

  pan(dx, dz) {
    const scale = this.distance / 34;
    this.panX = clamp(this.panX + dx * this.panSpeed * scale, -52, 52);
    this.panZ = clamp(this.panZ + dz * this.panSpeed * scale, -52, 52);
    this.freePan = Math.abs(this.panX) > 0.5 || Math.abs(this.panZ) > 0.5;
  }

  recenter() {
    this.panX = 0; this.panZ = 0; this.freePan = false;
    this.freeUntil = 0;
    const h = this.game.playerHero;
    if (h) { this.x = h.x; this.z = h.z; }
    this._apply(0, true);
  }

  jumpTo(x, z) {
    this.x = clamp(x, -80, 80);
    this.z = clamp(z, -80, 80);
    this.panX = 0; this.panZ = 0;
    this.freePan = true;
    this.freeUntil = (this.game.time || 0) + 4;
    this._apply(0, true);
  }

  update(dt) {
    const g = this.game;
    const h = g.playerHero;
    if (!h) return;
    if (!h.alive) {
      const src = h.lastDamagedBy?.alive ? h.lastDamagedBy : null;
      if (src) {
        this.x = lerp(this.x, src.x, Math.min(1, dt * 2));
        this.z = lerp(this.z, src.z, Math.min(1, dt * 2));
      }
    } else if (!this.freePan) {
      this.x = lerp(this.x, h.x, Math.min(1, dt * 5));
      this.z = lerp(this.z, h.z, Math.min(1, dt * 5));
    } else if (this.freePan && (this.freeUntil || 0) > (g.time || 0)) {
      // свободный обзор по клику на миникарте
    } else {
      this.x = lerp(this.x, h.x, Math.min(1, dt * 0.8));
      this.z = lerp(this.z, h.z, Math.min(1, dt * 0.8));
    }
    if (!this.freePan) {
      this.panX = lerp(this.panX, 0, Math.min(1, dt * 2.2));
      this.panZ = lerp(this.panZ, 0, Math.min(1, dt * 2.2));
    }
    this.distance = lerp(this.distance, this.targetDistance, Math.min(1, dt * 6));
    this._apply(dt, false);
  }

  _apply(dt, instant) {
    const cam = this.game.engine.camera;
    const cx = clamp(this.x + this.panX, -80, 80);
    const cz = clamp(this.z + this.panZ, -80, 80);
    const h = this.game.map?.heightAt ? this.game.map.heightAt(cx, cz) : 0;
    const dist = this.distance;
    const height = dist * 0.92;
    const back = dist * 0.62;
    const dirX = this.viewX;
    const dirZ = this.viewZ;
    let sx = 0, sy = 0;
    if (this.game.effects && !instant) {
      const s = this.game.effects.shake;
      if (s > 0.001) {
        sx = (Math.random() - 0.5) * s * 2.2;
        sy = (Math.random() - 0.5) * s * 1.4;
      }
    }
    cam.position.set(cx - dirX * back + sx, h + height + sy, cz - dirZ * back);
    cam.lookAt(cx + dirX * this.lookAhead, h + 1.0, cz + dirZ * this.lookAhead);
    cam.updateMatrixWorld();
  }
}
