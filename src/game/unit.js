// Базовая боевая единица: герои, крипы, строения, нейтралы, призывы.
import * as THREE from 'three';
import { clamp, lerp, lerpAngle, dist2, angleTo, TAU } from '../core/utils.js';
import { updateHeroRig, triggerHeroAnim } from '../engine/heroModel.js';
import { updatePropModel } from '../engine/props.js';

let NEXT_ID = 1;

export class Unit {
  constructor(game, cfg = {}) {
    this.game = game;
    this.id = NEXT_ID++;
    this.team = cfg.team || 'neutral';
    this.kind = cfg.kind || 'creep';
    this.name = cfg.name || 'Юнит';
    this.heroDef = cfg.heroDef || null;
    this.playerControlled = !!cfg.playerControlled;

    this.x = cfg.x ?? 0;
    this.z = cfg.z ?? 0;
    this.y = game.map?.heightAt ? game.map.heightAt(this.x, this.z) : 0;
    this.facing = cfg.facing ?? -Math.PI / 4;
    this.radius = cfg.radius ?? 0.45;
    this.flying = !!cfg.flying;
    this.modelYOffset = cfg.modelYOffset ?? 0;

    this.maxHp = cfg.maxHp ?? 100;
    this.hp = cfg.hp ?? this.maxHp;
    this.maxMana = cfg.maxMana ?? 0;
    this.mana = cfg.mana ?? this.maxMana;
    this.armor = cfg.armor ?? 0;
    this.magicResist = cfg.magicResist ?? 0.25;
    this.baseDamage = cfg.damage ?? 10;
    this.bat = cfg.bat ?? 1.5;
    this.attackSpeedBonus = cfg.attackSpeedBonus ?? 0;
    this.attackRange = cfg.attackRange ?? 2;
    this.baseSpeed = (cfg.moveSpeed ?? 300) / 26;
    this.vision = cfg.vision ?? 14;
    this.attackType = cfg.attackType || (this.attackRange > 3 ? 'ranged' : 'melee');
    this.projectileSpeed = cfg.projectileSpeed ?? 22;
    this.projectileColor = cfg.projectileColor || '#ffe0a0';
    this.hpRegen = cfg.hpRegen ?? 0;
    this.manaRegen = cfg.manaRegen ?? 0;

    this.attackable = cfg.attackable !== false;
    this.invulnerable = !!cfg.invulnerable;
    this.isBuilding = !!cfg.isBuilding;
    this.isHero = false;
    this.isAncient = !!cfg.isAncient;
    this.isTower = !!cfg.isTower;
    this.isBarracks = !!cfg.isBarracks;
    this.isFountain = !!cfg.isFountain;
    this.isWard = !!cfg.isWard;
    this.isCreep = !!cfg.isCreep;
    this.isNeutral = !!cfg.isNeutral;
    this.isSummon = !!cfg.isSummon;
    this.isRoshan = !!cfg.isRoshan;
    this.bounty = cfg.bounty ?? 0;
    this.xpValue = cfg.xpValue ?? 0;
    this.lane = cfg.lane || null;
    this.laneDir = cfg.laneDir ?? 1;
    this.laneDistance = cfg.laneDistance ?? 0;
    this.leash = cfg.leash ?? 0;
    this.homeX = this.x;
    this.homeZ = this.z;
    this.spellImmune = !!cfg.spellImmune;
    this.stationary = !!cfg.stationary;
    this.autoAcquire = cfg.autoAcquire !== false;
    this.acquireRange = cfg.acquireRange ?? (this.isTower ? this.attackRange : this.attackRange + 2.5);

    this.alive = true;
    this.deathTimer = 0;
    this.respawnTimer = 0;
    this.buffs = [];
    this.statuses = [];
    this.dots = [];
    this.shieldAmount = 0;
    this.shieldUntil = 0;
    this.attackCooldown = Math.random() * 0.3;
    this.pendingAttack = null;
    this.order = null;
    this.target = null;
    this.path = null;
    this.pathIndex = 0;
    this.stuckTimer = 0;
    this.lastDamagedBy = null;
    this.damageLog = [];
    this.lastDamagedAt = -99;
    this.visibleToPlayer = this.team === game.playerTeam;
    this.everSeen = this.team === game.playerTeam;
    this.selectionRing = null;
    this.expiresAt = cfg.expiresAt ?? 0;
    this.auraSlowRadius = 0;
    this.auraSlowValue = 0;

    this.model = cfg.model || null;
    if (this.model) {
      this.model.position.set(this.x, this.y + this.modelYOffset, this.z);
      this.model.rotation.y = this.facing;
      this.game.scene.add(this.model);
    }
    this.rig = cfg.rig || null;
    if (this.rig) this.model = this.rig.root;
    this.headY = cfg.headY ?? this.model?.userData?.headY ?? 2.0;
    this.modelRadius = cfg.modelRadius ?? this.radius;
    if (Array.isArray(game?.units) && !game.units.includes(this)) game.units.push(this);
  }

  get isAlive() { return this.alive; }

  get currentArmor() {
    let a = this.armor;
    for (const s of this.statuses) {
      if (s.type === 'reduceArmor') a -= s.value;
      if (s.type === 'hex') a += 0;
    }
    return a;
  }

  get currentMagicResist() {
    let mr = this.magicResist;
    for (const b of this.buffs) if (b.stats?.magicResist) mr += b.stats.magicResist;
    return clamp(mr, -0.5, 0.9);
  }

  get currentMoveSpeed() {
    let speed = this.baseSpeed;
    let slow = 0;
    let hex = false;
    for (const s of this.statuses) {
      if (s.type === 'slow') slow = Math.max(slow, s.value);
      if (s.type === 'hex') hex = true;
      if (s.type === 'stun' || s.type === 'root') return 0;
    }
    for (const b of this.buffs) if (b.stats?.moveSpeed) speed *= 1 + b.stats.moveSpeed;
    if (this.auraSlowed) slow = Math.max(slow, this.auraSlowed);
    if (hex) slow = Math.max(slow, 0.5);
    return Math.max(2.4, speed * (1 - clamp(slow, 0, 0.9)));
  }

  get currentDamage() {
    let d = this.baseDamage;
    for (const b of this.buffs) if (b.stats?.damage) d += b.stats.damage;
    if (this.heroDef && this.isHero) d += this._attrDamage || 0;
    return d;
  }

  get currentAttackSpeed() {
    let as = this.attackSpeedBonus;
    for (const b of this.buffs) if (b.stats?.attackSpeed) as += b.stats.attackSpeed;
    return Math.min(600, Math.max(20, as));
  }

  get attackInterval() {
    return this.bat * 100 / (100 + this.currentAttackSpeed);
  }

  get currentAttackRange() {
    let r = this.attackRange;
    for (const b of this.buffs) if (b.stats?.attackRange) r += b.stats.attackRange;
    return r;
  }

  get currentVision() {
    let v = this.vision;
    for (const b of this.buffs) if (b.stats?.vision) v += b.stats.vision;
    return v;
  }

  get isStunned() { return this.hasStatus('stun'); }
  get isRooted() { return this.hasStatus('root') || this.hasStatus('stun'); }
  get isSilenced() { return this.hasStatus('silence') || this.hasStatus('hex') || this.hasStatus('stun'); }
  get isDisarmed() { return this.hasStatus('disarm') || this.hasStatus('hex') || this.hasStatus('stun'); }
  get isHexed() { return this.hasStatus('hex'); }
  get isInvisible() { return this.buffs.some(b => b.stats?.invis); }
  get isMagicImmune() { return this.hasStatus('immunity'); }

  hasStatus(type) {
    for (const s of this.statuses) if (s.type === type && s.until > this.game.time) return true;
    return false;
  }

  statusValue(type) {
    let v = 0;
    for (const s of this.statuses) if (s.type === type && s.until > this.game.time) v = Math.max(v, s.value || 0);
    return v;
  }

  hasBuff(name) {
    return this.buffs.some(b => b.name === name && b.until > this.game.time);
  }

  addBuff(buff) {
    if (!buff || !buff.until) return;
    // обновляем такой же бафф
    const existing = this.buffs.find(b => b.name === buff.name);
    if (existing) {
      existing.until = Math.max(existing.until, buff.until);
      existing.stats = buff.stats || existing.stats;
    } else {
      this.buffs.push(buff);
    }
    this.recompute?.();
    this.checkAuras?.();
  }

  addStatus(type, dur, value = 0, source = null) {
    if (dur <= 0) return;
    if (this.isBuilding) return;
    if (this.isRoshan && ['hex', 'silence', 'disarm', 'cyclone'].includes(type)) return;
    if (this.isMagicImmune && ['stun', 'slow', 'root', 'silence', 'disarm', 'hex', 'amplify', 'reduceArmor'].includes(type)) return;
    // сопротивление контролю
    let d = dur;
    if (['stun', 'root', 'silence', 'disarm', 'hex'].includes(type)) d *= 1 - clamp(this.statusResist || 0, 0, 0.8);
    const existing = this.statuses.find(s => s.type === type);
    if (existing) {
      existing.until = Math.max(existing.until, this.game.time + d);
      existing.value = Math.max(existing.value || 0, value);
      existing.source = source || existing.source;
    } else {
      this.statuses.push({ type, until: this.game.time + d, value, source });
    }
    if (type === 'stun' && this.rig) triggerHeroAnim(this.rig, 'hurt');
    this.appliedStatus(type, d, value, source);
  }

  appliedStatus() {}

  removeStatus(type) {
    this.statuses = this.statuses.filter(s => s.type !== type);
  }

  purgeDebuffs() {
    this.statuses = this.statuses.filter(s => s.type === 'reflect' || s.type === 'immunity');
    this.dots = [];
    this.recompute?.();
  }

  addDot(dps, dur, source, color = '#9cff5a') {
    if (!dps) return;
    this.dots.push({ dps, until: this.game.time + dur, source, color, tick: 0 });
  }

  addShield(amount, dur) {
    this.shieldAmount = Math.max(this.shieldAmount, amount);
    this.shieldUntil = this.game.time + dur;
  }

  faceToward(x, z, dt = 1) {
    const target = angleTo(this.x, this.z, x, z);
    this.facing = lerpAngle(this.facing, target, Math.min(1, dt * 12));
  }

  getHeadPos() {
    return { x: this.x, y: this.y + this.modelYOffset + this.headY * (this.model?.scale?.y || 1) * 0.75, z: this.z };
  }

  getChestPos() {
    return { x: this.x, y: this.y + this.modelYOffset + 1.15, z: this.z };
  }

  canAttack(target) {
    return target && target !== this && target.alive && target.team !== this.team &&
      target.attackable && !target.invulnerable;
  }

  canTarget(target) {
    return target && target !== this && target.alive && target.team !== this.team && target.attackable;
  }

  distanceTo(target) {
    return Math.hypot(target.x - this.x, target.z - this.z) - (target.radius || 0) - (this.radius || 0);
  }

  moveTo(x, z, opts = {}) {
    if (this.isStunned) return;
    x = clamp(x, -77, 77);
    z = clamp(z, -77, 77);
    this.order = { type: opts.attackMove ? 'attackMove' : 'move', x, z };
    this.target = null;
    this.pendingAttack = null;
    const path = this.game.nav.findPath({ x: this.x, z: this.z }, { x, z }, { snap: 8 });
    if (path && path.length) {
      this.path = path;
      this.pathIndex = 0;
    } else {
      this.path = [{ x, z }];
      this.pathIndex = 0;
    }
    this.stuckTimer = 0;
  }

  attackOrder(target) {
    if (!target || !target.alive) return;
    this.target = target;
    this.order = { type: 'attack', target };
    this.pendingAttack = null;
    if (this.distanceTo(target) > this.currentAttackRange) {
      const p = this.game.nav.findPath({ x: this.x, z: this.z }, { x: target.x, z: target.z }, { snap: 6 });
      if (p) { this.path = p; this.pathIndex = 0; }
    } else {
      this.path = null;
    }
  }

  stop() {
    this.order = null;
    this.target = null;
    this.path = null;
    this.pendingAttack = null;
  }

  update(dt) {
    if (!this.alive) {
      this.deathTimer += dt;
      return;
    }
    const now = this.game.time;
    // статусы, доты, щит
    if (this.statuses.length) {
      this.statuses = this.statuses.filter(s => s.until > now);
    }
    if (this.buffs.length) {
      const before = this.buffs.length;
      this.buffs = this.buffs.filter(b => b.until > now);
      if (this.buffs.length !== before) { this.recompute?.(); this.checkAuras?.(); }
    }
    if (this.shieldAmount > 0 && now > this.shieldUntil) this.shieldAmount = 0;

    // Доты
    if (this.dots.length) {
      for (let i = this.dots.length - 1; i >= 0; i--) {
        const d = this.dots[i];
        d.tick += dt;
        if (d.tick >= 0.5) {
          d.tick -= 0.5;
          this.game.combat.damage(d.source, this, d.dps * 0.5, 'magic', { ability: true, silent: false, color: d.color });
        }
        if (d.until <= now) this.dots.splice(i, 1);
      }
    }

    // Регенерация
    if (this.hpRegen > 0 || this.manaRegen > 0) {
      if (this.hp < this.maxHp && this.lastDamagedAt < now - 2) this.hp = Math.min(this.maxHp, this.hp + this.hpRegen * dt);
      if (this.mana < this.maxMana) this.mana = Math.min(this.maxMana, this.mana + this.manaRegen * dt);
    }
    if (this.isFountain) this.fountainTick(dt);

    this.attackCooldown = Math.max(0, this.attackCooldown - dt);

    if (this.expiresAt && now > this.expiresAt) {
      this.game.killUnit(this, null, { quiet: true });
      return;
    }

    // Атака в процессе
    if (this.pendingAttack) {
      const { target, timer } = this.pendingAttack;
      if (!this.canAttack(target)) {
        this.pendingAttack = null;
      } else {
        this.faceToward(target.x, target.z, dt);
        this.pendingAttack.timer -= dt;
        if (this.pendingAttack.timer <= 0) {
          if (this.distanceTo(target) <= this.currentAttackRange + 0.4) {
            this.game.combat.performAttack(this, target);
          }
          this.pendingAttack = null;
        }
      }
    }

    if (this.isStunned) {
      this.path = null;
      return;
    }

    // Прямое управление (мобильный джойстик)
    if (this.directMove) {
      this.order = null;
      this.target = null;
      this.pendingAttack = null;
      this.path = null;
      const len = Math.hypot(this.directMove.x, this.directMove.z);
      if (len > 0.08) {
        this.steerTo(this.x + (this.directMove.x / len) * 9, this.z + (this.directMove.z / len) * 9, dt);
      }
      this.updateVisual(dt);
      return;
    }

    // Приказы и автоатака
    if (this.target && !this.target.alive) {
      this.target = null;
      if (this.order?.type === 'attack') this.order = null;
    }

    if (this.order?.type === 'attack' && !this.pendingAttack) {
      const t = this.target;
      if (t && t.alive) {
        const d = this.distanceTo(t);
        if (d <= this.currentAttackRange) {
          this.path = null;
          this.faceToward(t.x, t.z, dt);
          this.startAttack(t);
        } else {
          if (!this.path || this.pathIndex >= this.path.length) {
            const p = this.game.nav.findPath({ x: this.x, z: this.z }, { x: t.x, z: t.z }, { snap: 5 });
            if (p) { this.path = p; this.pathIndex = 0; }
          }
          this.followPath(dt);
          if (this.distanceTo(t) <= this.currentAttackRange + 0.2) this.startAttack(t);
        }
      }
    } else if (this.order?.type === 'move' || this.order?.type === 'attackMove') {
      this.followPath(dt);
      if (this.order?.type === 'attackMove') {
        if (!this.pendingAttack && this.attackCooldown <= 0.05) {
          const t = this.game.findEnemyNear(this, this.currentAttackRange + 3, { attackMove: true });
          if (t) this.startAttack(t);
        }
        if (!this.path || this.pathIndex >= this.path.length) {
          this.order = null;
        }
      } else if (!this.path || this.pathIndex >= this.path.length) {
        this.order = null;
      }
    } else if (!this.pendingAttack) {
      // Автоатака в покое
      if (this.autoAcquire && (!this.isBuilding || this.isTower || this.isFountain)) {
        if (this.attackCooldown <= 0.05) {
          const range = this.isTower || this.isFountain ? this.currentAttackRange : Math.max(this.currentAttackRange + 1.5, 3);
          const t = this.game.findEnemyNear(this, range, { tower: this.isTower || this.isFountain });
          if (t) this.startAttack(t);
        }
      }
      // негероические юниты с приказом линии
      if (this.lane && !this.stationary) this.followLane(dt);
    }

    this.updateVisual(dt);
  }

  followLane(dt) {
    if (!this.lane) return;
    // Ищем врага на линии. Если он чуть впереди — подходим, а не стоим.
    if (!this.isStunned) {
      const t = this.game.findEnemyNear(this, this.currentAttackRange + 4, { lane: this.lane });
      if (t) {
        if (this.distanceTo(t) <= this.currentAttackRange + 0.25) {
          if (this.attackCooldown <= 0.05) this.startAttack(t);
          else this.faceToward(t.x, t.z, dt);
        } else {
          this.steerTo(t.x, t.z, dt);
        }
        return;
      }
    }
    const target = this.game.laneTarget(this, this.laneDir);
    if (!target) return;
    this.steerTo(target.x, target.z, dt);
  }

  followPath(dt) {
    if (!this.path || this.pathIndex >= this.path.length) {
      this.path = null;
      return;
    }
    const wp = this.path[this.pathIndex];
    const d = Math.hypot(wp.x - this.x, wp.z - this.z);
    if (d < 0.7) {
      this.pathIndex++;
      if (this.pathIndex >= this.path.length) {
        this.path = null;
        if (this.order?.type === 'move') this.order = null;
      }
      return;
    }
    this.steerTo(wp.x, wp.z, dt);
  }

  steerTo(tx, tz, dt) {
    const speed = this.currentMoveSpeed;
    if (speed <= 0) return;
    const angle = angleTo(this.x, this.z, tx, tz);
    this.facing = lerpAngle(this.facing, angle, Math.min(1, dt * 9));
    let nx = this.x + Math.sin(angle) * speed * dt;
    let nz = this.z + Math.cos(angle) * speed * dt;
    nx = clamp(nx, -77, 77);
    nz = clamp(nz, -77, 77);
    if (this.game.nav.isWalkable(nx, nz) || this.flying) {
      this.x = nx;
      this.z = nz;
      this.stuckTimer = 0;
    } else {
      // скольжение вдоль препятствия
      if (this.game.nav.isWalkable(nx, this.z)) this.x = nx;
      else if (this.game.nav.isWalkable(this.x, nz)) this.z = nz;
      else {
        this.stuckTimer += dt;
        if (this.stuckTimer > 0.55) {
          this.stuckTimer = 0;
          if (this.order?.x != null) {
            const p = this.game.nav.findPath({ x: this.x, z: this.z }, { x: this.order.x, z: this.order.z });
            this.path = p || null;
            this.pathIndex = 0;
          } else if (this.order?.target) {
            const t = this.order.target;
            const p = this.game.nav.findPath({ x: this.x, z: this.z }, { x: t.x, z: t.z });
            this.path = p || null;
            this.pathIndex = 0;
          }
        }
      }
    }
    this.y = this.game.map.heightAt(this.x, this.z);
  }

  startAttack(target) {
    if (this.attackCooldown > 0 || this.isDisarmed || !this.canAttack(target)) return false;
    if (this.distanceTo(target) > this.currentAttackRange + 0.3) return false;
    const windup = Math.min(0.28, this.attackInterval * 0.35);
    this.pendingAttack = { target, timer: windup };
    this.attackCooldown = this.attackInterval;
    this.faceToward(target.x, target.z, 0.2);
    if (this.rig) triggerHeroAnim(this.rig, 'attack');
    if (this.isHero && this.playerControlled) {
      // срыв невидимости атакой
      if (this.isInvisible) this.game.breakInvisibility(this);
    }
    return true;
  }

  die(source) {
    if (!this.alive) return;
    this.alive = false;
    this.hp = 0;
    this.path = null;
    this.order = null;
    this.target = null;
    this.pendingAttack = null;
    this.shieldAmount = 0;
    if (this.rig) triggerHeroAnim(this.rig, 'death');
    const pos = this.getChestPos();
    this.game.effects.burst(pos, this.isHero ? '#ffb890' : '#c8b898', 18, {
      speed: 3.6, up: 3.4, size: this.isBuilding ? 0.7 : 0.32, life: 0.9, gravity: -5,
    });
    if (this.isHero) {
      this.game.effects.ring({ x: this.x, y: this.y + 0.1, z: this.z }, '#ff9a7a', { r0: 0.5, r1: 3.4, life: 0.8 });
      this.game.effects.flash(pos, '#ff8a6a', 3.4, 0.6);
    }
    this.game.onUnitDeath(this, source);
  }

  updateVisual(dt) {
    if (!this.model) return;
    const targetY = this.y + this.modelYOffset;
    this.model.position.x = this.x;
    this.model.position.z = this.z;
    this.model.position.y = lerp(this.model.position.y, targetY, Math.min(1, dt * 14));
    this.model.rotation.y = this.facing;
    const moving = !!(this.path && this.pathIndex < this.path.length) || !!this.order;
    if (this.rig) {
      updateHeroRig(this.rig, dt, {
        moving, speed: this.currentMoveSpeed / 11.5,
        dead: !this.alive,
      });
    } else if (this.isBuilding || this.isRoshan) {
      updatePropModel(this.model, dt, this.game.time + this.id);
    } else {
      // простая покачивающаяся походка
      if (moving) {
        const t = this.game.time * 10 + this.id;
        this.model.position.y = targetY + Math.abs(Math.sin(t)) * 0.07;
        this.model.rotation.z = Math.sin(t) * 0.035;
      } else {
        this.model.rotation.z = lerp(this.model.rotation.z, 0, dt * 6);
      }
    }
    if (this.selectionRing) {
      this.selectionRing.position.set(this.x, this.y + 0.06, this.z);
    }
  }

  fountainTick(dt) {
    const allies = this.game.units.filter(u => u.alive && u.team === this.team && dist2(u.x, u.z, this.x, this.z) < (this.team === 'radiant' ? 20 : 20));
    for (const u of allies) {
      if (u.isHero) {
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.18 * dt);
        u.mana = Math.min(u.maxMana, u.mana + u.maxMana * 0.18 * dt);
      }
    }
    const enemies = this.game.units.filter(u => u.alive && u.team !== this.team && u.isHero && dist2(u.x, u.z, this.x, this.z) < 18);
    for (const e of enemies) {
      if (this._fountainCd === undefined) this._fountainCd = 0;
      if (this._fountainCd <= 0) {
        this._fountainCd = 1;
        this.game.effects.beam({ x: this.x, y: this.y + 3, z: this.z }, e.getChestPos(), '#ffd28a', { life: 0.3, width: 0.4 });
        this.game.combat.damage(this, e, 300, 'pure', { silent: false });
      }
    }
    this._fountainCd = Math.max(0, (this._fountainCd || 0) - dt);
  }

  disposeModel() {
    if (!this.model) return;
    this.game.scene.remove(this.model);
    this.model.traverse?.(o => {
      if (o.geometry && o.geometry.userData?.unique) o.geometry.dispose?.();
    });
    this.model = null;
    this.rig = null;
  }
}
