// Ввод: мышь, клавиатура, тач; прицеливание способностей, приказы, камера.
import * as THREE from 'three';
import { castAbility, canCast } from './abilities.js';
import { useItem, canUseItem } from './items.js';
import { ITEM_BY_ID } from '../data/items.js';

export const DEFAULT_KEYS = {
  ability1: 'KeyQ', ability2: 'KeyW', ability3: 'KeyE', ability4: 'KeyR',
  item1: 'Digit1', item2: 'Digit2', item3: 'Digit3', item4: 'Digit4', item5: 'Digit5', item6: 'Digit6',
  stop: 'KeyS', attack: 'KeyA', center: 'Space', scoreboard: 'Tab',
  shop: 'KeyB', pause: 'Escape', chat: 'Enter', quickBuy: 'KeyG',
};

export class InputController {
  constructor(game) {
    this.game = game;
    this.canvas = game.engine.renderer.domElement;
    this.settings = game.settings || {};
    this.keys = { ...DEFAULT_KEYS, ...(this.settings.controls || {}) };
    this.enabled = true;
    this.mode = null;
    this.attackMode = false;
    this.mouse = { x: 0, y: 0, inside: false };
    this.cameraKeys = { x: 0, z: 0 };
    this.drag = null;
    this.cursor = { x: 0, z: 0 };
    this.raycaster = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._buildReticle();
    this._bind();
    this._hint = null;
  }

  _buildReticle() {
    const scene = this.game.scene;
    const mk = (color, opacity) => new THREE.Mesh(
      new THREE.RingGeometry(0.86, 1, 48),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
    );
    this.aim = mk('#ffd28a', 0.9);
    this.aim.rotation.x = -Math.PI / 2;
    this.aim.visible = false;
    this.aim.renderOrder = 6;
    scene.add(this.aim);
    this.rangeRing = mk('#8fe0ff', 0.32);
    this.rangeRing.rotation.x = -Math.PI / 2;
    this.rangeRing.visible = false;
    this.rangeRing.renderOrder = 5;
    scene.add(this.rangeRing);
  }

  _bind() {
    this._onPointerDown = e => this.pointerDown(e);
    this._onPointerUp = e => this.pointerUp(e);
    this._onPointerMove = e => this.pointerMove(e);
    this._onPointerLeave = () => { this.mouse.inside = false; };
    this._onWheel = e => { e.preventDefault(); this.game.camera?.zoom(Math.sign(e.deltaY)); };
    this._onContext = e => e.preventDefault();
    this._onKeyDown = e => this.keyDown(e);
    this._onKeyUp = e => this.keyUp(e);
    this._onBlur = () => { this.cameraKeys.x = 0; this.cameraKeys.z = 0; };
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerleave', this._onPointerLeave);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', this._onContext);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  dispose() {
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
    this.canvas.removeEventListener('wheel', this._onWheel);
    this.canvas.removeEventListener('contextmenu', this._onContext);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    this.game.scene.remove(this.aim);
    this.game.scene.remove(this.rangeRing);
  }

  setEnabled(v) {
    this.enabled = v;
    this.clearMode();
  }

  refreshBindings() {
    this.keys = { ...DEFAULT_KEYS, ...(this.game.settings?.controls || {}) };
  }

  get hero() { return this.game.playerHero; }

  pointerDown(e) {
    if (!this.enabled) return;
    const g = this.game;
    if (e.button === 1) {
      this.drag = { x: e.clientX, y: e.clientY };
      e.preventDefault();
      return;
    }
    const point = this.screenToGround(e.clientX, e.clientY);
    this.cursor = point;
    if (e.button === 2) {
      e.preventDefault();
      if (this.mode) { this.clearMode(); return; }
      this.command(point);
      return;
    }
    if (e.button !== 0) return;
    if (e.pointerType === 'touch' && !this.mode) {
      this.command(point);
      return;
    }
    if (this.mode) {
      this.executeMode(point);
      return;
    }
    if (this.attackMode) {
      const h = this.hero;
      if (h?.alive) h.moveTo(point.x, point.z, { attackMove: true });
      this.setAttackMode(false);
      return;
    }
    // выбор своего героя кликом
    const picked = g.pickUnit(point.x, point.z, null, 1.6);
    if (picked === this.hero) g.camera?.recenter();
  }

  pointerUp(e) {
    if (e.button === 1) this.drag = null;
  }

  pointerMove(e) {
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
    if (this.drag) {
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      this.drag.x = e.clientX; this.drag.y = e.clientY;
      this.game.camera?.pan(-dx * 0.09, -dy * 0.09);
    }
    if (this.mode) {
      this.cursor = this.screenToGround(e.clientX, e.clientY);
      this.updateAim();
    }
  }

  screenToGround(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, z: 0 };
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.game.engine.camera);
    const point = new THREE.Vector3();
    let y = 0;
    let height = 0;
    for (let i = 0; i < 3; i++) {
      this.plane.constant = -height;
      if (!this.raycaster.ray.intersectPlane(this.plane, point)) break;
      height = this.game.map ? this.game.map.heightAt(point.x, point.z) : 0;
    }
    return { x: point.x, z: point.z };
  }

  command(point) {
    const g = this.game;
    const h = this.hero;
    if (!h || !h.alive) return;
    h.directMove = null;
    this.clearMode();
    if (h.channel) g.cancelChannel(h);
    const picked = g.pickUnit(point.x, point.z, null, 2.1);
    if (picked && g.canSee(picked, g.playerTeam)) {
      if (picked.team === h.team) {
        if (picked.isCreep && picked.hp / picked.maxHp < 0.5) h.attackOrder(picked);
        else if (picked === h) g.camera?.recenter();
        else h.moveTo(picked.x, picked.z);
      } else if (picked.attackable && !picked.invulnerable) {
        h.attackOrder(picked);
      } else {
        h.moveTo(point.x, point.z);
      }
    } else {
      h.moveTo(point.x, point.z);
    }
    g.effects?.ring({ x: point.x, y: g.map.heightAt(point.x, point.z) + 0.08, z: point.z }, picked?.team === h.team ? '#8fe0a0' : '#ff9a6a', { r0: 0.2, r1: 0.8, life: 0.35, opacity: 0.6 });
  }

  setAttackMode(v) {
    this.attackMode = v;
    this.canvas.style.cursor = v || this.mode ? 'crosshair' : '';
    this.game.ui?.setAttackCursor?.(v);
  }

  clearMode() {
    this.mode = null;
    this.attackMode = false;
    this.aim.visible = false;
    this.rangeRing.visible = false;
    this.canvas.style.cursor = '';
    this.game.ui?.setCasting?.(null);
  }

  updateAim() {
    if (!this.mode || !this.hero) return;
    const h = this.hero;
    let radius = 1, color = '#ffd28a';
    if (this.mode.type === 'ability') {
      const ab = h.def.abilities[this.mode.index];
      if (!ab) return;
      radius = ab.radius || (ab.target === 'unit' ? 1.3 : 1);
      color = ab.color || '#ffd28a';
      const range = ab.target === 'unit' || ab.target === 'ally' ? (ab.range || 0) : (ab.range || 0);
      if (range > 0) {
        this.rangeRing.visible = true;
        this.rangeRing.position.set(h.x, h.y + 0.07, h.z);
        this.rangeRing.scale.setScalar(range);
        this.rangeRing.material.color.set(color);
      } else this.rangeRing.visible = false;
    } else {
      const inst = h.inventory[this.mode.slot];
      const def = inst ? ITEM_BY_ID[inst.id] : null;
      radius = def?.active?.radius || (def?.active?.target === 'point' ? 0.8 : 1.2);
      color = def?.color || '#ffd28a';
      const range = def?.active?.range || 0;
      if (range > 0) {
        this.rangeRing.visible = true;
        this.rangeRing.position.set(h.x, h.y + 0.07, h.z);
        this.rangeRing.scale.setScalar(range);
        this.rangeRing.material.color.set(color);
      } else this.rangeRing.visible = false;
    }
    this.aim.visible = true;
    this.aim.position.set(this.cursor.x, this.game.map.heightAt(this.cursor.x, this.cursor.z) + 0.09, this.cursor.z);
    this.aim.scale.setScalar(Math.max(0.6, radius));
    this.aim.material.color.set(color);
  }

  executeMode(point) {
    const g = this.game;
    const h = this.hero;
    if (!h) { this.clearMode(); return; }
    const mode = this.mode;
    this.clearMode();
    if (mode.type === 'ability') {
      this.castAbilityIndex(mode.index, { quick: true, point });
    } else {
      this.useItemSlot(mode.slot, { quick: true, point });
    }
  }

  castAbilityIndex(i, opts = {}) {
    const g = this.game;
    const h = this.hero;
    if (!h || !h.alive) { g.ui?.toast('Герой мёртв', 'warn'); return false; }
    const ab = h.def.abilities[i];
    if (!ab) return false;
    if (ab.kind === 'passive') { g.ui?.toast('Пассивная способность', 'warn'); return false; }
    if (h.abilityLevels[i] <= 0) {
      if (h.skillPoints > 0 && h.learnAbility(i)) {
        g.audio?.play('ui_tab');
        g.ui?.toast(`Изучено: ${ab.name}`, 'info');
        g.ui?.refreshHud?.();
        return true;
      }
      g.ui?.toast('Способность не изучена', 'warn');
      return false;
    }
    if (h.abilityCooldowns[i] > 0) return false;
    const needsTarget = ab.target === 'unit' || ab.target === 'ally' || ab.target === 'point';
    const quick = opts.quick || this.settings.game?.quickCast;
    if (!needsTarget || ab.noTarget) {
      const info = ab.target === 'ally' ? { unit: h } : {};
      const ok = castAbility(g, h, i, info);
      g.ui?.refreshHud?.();
      return ok;
    }
    if (!quick) {
      this.mode = { type: 'ability', index: i };
      this.attackMode = false;
      this.canvas.style.cursor = 'crosshair';
      this.cursor = opts.point || this.cursor;
      this.updateAim();
      g.ui?.setCasting?.({ type: 'ability', index: i, ability: ab });
      return true;
    }
    return this.castAt(i, opts.point || this.cursor);
  }

  castAt(i, point) {
    const g = this.game;
    const h = this.hero;
    const ab = h.def.abilities[i];
    const info = {};
    if (ab.target === 'unit') {
      const u = g.pickUnit(point.x, point.z, null, 2.2);
      if (!u || u.team === h.team) {
        g.ui?.toast('Нужна вражеская цель', 'warn');
        return false;
      }
      info.unit = u;
      info.x = u.x; info.z = u.z;
    } else if (ab.target === 'ally') {
      const u = g.pickUnit(point.x, point.z, h.team, 2.4) || h;
      info.unit = u;
      info.x = u.x; info.z = u.z;
    } else {
      info.x = point.x; info.z = point.z;
    }
    const ok = castAbility(g, h, i, info);
    if (ok) g.audio?.play('ui_click');
    g.ui?.refreshHud?.();
    return ok;
  }

  useItemSlot(slot, opts = {}) {
    const g = this.game;
    const h = this.hero;
    if (!h || !h.alive) return false;
    const inst = h.inventory[slot];
    if (!inst) { g.ui?.toast('Слот пуст', 'warn'); return false; }
    const def = ITEM_BY_ID[inst.id];
    if (!def?.active) { g.ui?.toast('У предмета нет активной способности', 'warn'); return false; }
    const needsTarget = def.active.target === 'unit' || def.active.target === 'ally' || def.active.target === 'point';
    const quick = opts.quick || this.settings.game?.quickCast;
    if (!needsTarget) {
      const ok = useItem(g, h, inst, {});
      g.ui?.refreshHud?.();
      return ok;
    }
    if (!quick) {
      this.mode = { type: 'item', slot };
      this.attackMode = false;
      this.canvas.style.cursor = 'crosshair';
      this.cursor = opts.point || this.cursor;
      this.updateAim();
      g.ui?.setCasting?.({ type: 'item', slot, item: def });
      return true;
    }
    const point = opts.point || this.cursor;
    const info = {};
    if (def.active.target === 'unit') {
      const u = g.pickUnit(point.x, point.z, null, 2.2);
      if (!u || u.team === h.team) { g.ui?.toast('Нужна вражеская цель', 'warn'); return false; }
      info.unit = u;
    } else if (def.active.target === 'ally') {
      info.unit = g.pickUnit(point.x, point.z, h.team, 2.4) || h;
    } else {
      info.x = point.x; info.z = point.z;
    }
    const ok = useItem(g, h, inst, info);
    g.ui?.refreshHud?.();
    return ok;
  }

  keyDown(e) {
    if (e.repeat) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (!this.enabled) return;
    const k = e.code;
    const c = this.keys;
    if (k === c.ability1) { this.castAbilityIndex(0); e.preventDefault(); return; }
    if (k === c.ability2) { this.castAbilityIndex(1); e.preventDefault(); return; }
    if (k === c.ability3) { this.castAbilityIndex(2); e.preventDefault(); return; }
    if (k === c.ability4) { this.castAbilityIndex(3); e.preventDefault(); return; }
    if (k === c.item1) { this.useItemSlot(0); e.preventDefault(); return; }
    if (k === c.item2) { this.useItemSlot(1); e.preventDefault(); return; }
    if (k === c.item3) { this.useItemSlot(2); e.preventDefault(); return; }
    if (k === c.item4) { this.useItemSlot(3); e.preventDefault(); return; }
    if (k === c.item5) { this.useItemSlot(4); e.preventDefault(); return; }
    if (k === c.item6) { this.useItemSlot(5); e.preventDefault(); return; }
    if (k === c.stop) { this.hero?.stop(); if (this.hero) this.game.cancelChannel(this.hero, true); this.clearMode(); e.preventDefault(); return; }
    if (k === c.attack) { this.setAttackMode(true); e.preventDefault(); return; }
    if (k === c.center) { this.game.camera?.recenter(); e.preventDefault(); return; }
    if (k === c.scoreboard) { this.game.ui?.setScoreboard?.(true); e.preventDefault(); return; }
    if (k === c.shop) { this.game.ui?.toggleShop?.(); e.preventDefault(); return; }
    if (k === c.quickBuy) { this.game.ui?.quickBuyNext?.(); e.preventDefault(); return; }
    if (k === c.pause) {
      if (this.mode) this.clearMode();
      else this.game.ui?.togglePauseMenu?.();
      e.preventDefault();
      return;
    }
    if (k === c.chat) { this.game.ui?.openChat?.(); e.preventDefault(); return; }
    if (k === 'Escape') {
      if (this.mode) { this.clearMode(); e.preventDefault(); }
      return;
    }
    if (k === 'ArrowLeft') { this.cameraKeys.x = -1; e.preventDefault(); }
    if (k === 'ArrowRight') { this.cameraKeys.x = 1; e.preventDefault(); }
    if (k === 'ArrowUp') { this.cameraKeys.z = -1; e.preventDefault(); }
    if (k === 'ArrowDown') { this.cameraKeys.z = 1; e.preventDefault(); }
  }

  keyUp(e) {
    const k = e.code;
    if (k === this.keys.scoreboard) this.game.ui?.setScoreboard?.(false);
    if (k === 'ArrowLeft' && this.cameraKeys.x < 0) this.cameraKeys.x = 0;
    if (k === 'ArrowRight' && this.cameraKeys.x > 0) this.cameraKeys.x = 0;
    if (k === 'ArrowUp' && this.cameraKeys.z < 0) this.cameraKeys.z = 0;
    if (k === 'ArrowDown' && this.cameraKeys.z > 0) this.cameraKeys.z = 0;
  }

  update(dt) {
    const g = this.game;
    if (!this.enabled) return;
    const cam = g.camera;
    if (!cam) return;
    if (this.cameraKeys.x || this.cameraKeys.z) {
      cam.pan(this.cameraKeys.x * dt * 3.4, this.cameraKeys.z * dt * 3.4);
    }
    if (this.settings.game?.edgePan !== false && this.mouse.inside) {
      const rect = this.canvas.getBoundingClientRect();
      const edge = 16;
      let dx = 0, dz = 0;
      if (this.mouse.x - rect.left < edge) dx = -1;
      else if (rect.right - this.mouse.x < edge) dx = 1;
      if (this.mouse.y - rect.top < edge) dz = -1;
      else if (rect.bottom - this.mouse.y < edge) dz = 1;
      if (dx || dz) cam.pan(dx * dt * 2.8, dz * dt * 2.8);
    }
    if (this.mode) {
      this.cursor = this.screenToGround(this.mouse.x, this.mouse.y);
      this.updateAim();
      // автоотмена при смерти
      if (!this.hero?.alive) this.clearMode();
    }
  }
}
