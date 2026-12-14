// Герой: характеристики, уровни, способности, предметы и возрождение.
import { Unit } from './unit.js';
import { buildHeroModel, triggerHeroAnim, updateHeroRig } from '../engine/heroModel.js';
import { ITEM_BY_ID } from '../data/items.js';
import { clamp, dist2, lerpAngle, TAU } from '../core/utils.js';

const XP_BASE = 90;
const XP_GROWTH = 55;
const MAX_LEVEL = 25;

export class Hero extends Unit {
  constructor(game, def, cfg = {}) {
    const level = cfg.level ?? 1;
    super(game, {
      team: cfg.team,
      kind: 'hero',
      name: def.name,
      heroDef: def,
      x: cfg.x,
      z: cfg.z,
      radius: 0.52,
      maxHp: 1,
      maxMana: 1,
      vision: 22,
      attackRange: def.stats.range,
      moveSpeed: def.stats.speed,
      bat: def.stats.bat,
      attackable: true,
      autoAcquire: true,
      headY: 2.1,
      playerControlled: cfg.playerControlled,
    });
    this.isHero = true;
    this.def = def;
    this.attr = def.attr;
    this.level = level;
    this.xp = 0;
    this.gold = cfg.gold ?? 600;
    this.skillPoints = 1;
    this.abilityLevels = [0, 0, 0, 0];
    this.abilityCooldowns = [0, 0, 0, 0];
    this.inventory = [];
    this.heroAuras = [];
    this.itemMods = {};
    this.kills = 0;
    this.deaths = 0;
    this.assists = 0;
    this.lastHits = 0;
    this.denies = 0;
    this.heroDamage = 0;
    this.respawnTimer = 0;
    this.respawnTime = 0;
    this.streak = 0;
    this.buyRange = 12;
    this.voiceLine = 0;

    this.cosmeticPalette = cfg.palette || null;
    this.rig = buildHeroModel(def, { team: cfg.team, palette: cfg.palette });
    // Обёртка: анимация рига двигает корень по локальной Y, а мировая
    // позиция героя (высота рельефа) живёт на контейнере.
    this.model = new THREE.Group();
    this.model.add(this.rig.root);
    this.headY = 2.15;
    this.modelYOffset = 0;
    this.model.position.set(this.x, this.y, this.z);
    game.scene.add(this.model);

    // Кольцо выбора
    const ringMat = new THREE.MeshBasicMaterial({
      color: cfg.team === 'radiant' ? '#9ff0c0' : '#ff9a8a',
      transparent: true, opacity: 0.85, side: THREE.DoubleSide,
      depthWrite: false, toneMapped: false,
    });
    this.selectionRing = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.95, 32), ringMat);
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.05;
    game.scene.add(this.selectionRing);

    this.recompute(true);
    this.hp = this.maxHp;
    this.mana = this.maxMana;
    this.giveStartingItems();
    this.autoLearn();
    this.hp = this.maxHp;
    this.mana = this.maxMana;
  }

  giveStartingItems() {
    this.addItem('tango', { silent: true });
    this.addItem('branches', { silent: true });
    this.addItem('tp_scroll', { silent: true });
  }

  get primaryAttr() { return this.attr; }

  getTotalAttr(attr) {
    return attr === 'str' ? this.totalStr : attr === 'agi' ? this.totalAgi : this.totalInt;
  }

  recompute(initial = false) {
    const oldMaxHp = this.maxHp || 1;
    const oldMaxMana = this.maxMana || 1;
    const def = this.def;
    const st = def.stats;
    const L = this.level;
    let str = st.str + st.sg * (L - 1);
    let agi = st.agi + st.ag * (L - 1);
    let int = st.int + st.ig * (L - 1);

    const acc = {
      hp: 0, mana: 0, damage: 0, armor: 0, attackSpeed: 0, moveSpeed: 0,
      hpRegen: 0, manaRegen: 0, magicResist: 0, evasion: 0, lifesteal: 0,
      spellAmp: 0, critChance: 0, critMult: 0, cdr: 0, ultCdr: 0, statusResist: 0,
      thorns: 0, cleave: 0, block: 0, spellBlock: 0, attackRange: 0, vision: 0,
      extraGold: 0, spellLifesteal: 0, manaBreak: 0,
    };
    const mods = {
      bashChance: 0, bashDur: 0, bashDmg: 0, slowOnHit: 0, slowOnHitDur: 0,
      armorBreakOnHit: 0, armorBreakDur: 0, chainLightning: null, trueStrike: false,
      treeChop: false,
    };

    // ── предметы ──
    for (const inst of this.inventory) {
      const item = ITEM_BY_ID[inst.id];
      if (!item) continue;
      const s = item.stats || {};
      if (s.str) str += s.str;
      if (s.agi) agi += s.agi;
      if (s.int) int += s.int;
      for (const k of ['hp', 'mana', 'damage', 'armor', 'attackSpeed', 'moveSpeed', 'hpRegen', 'manaRegen',
        'magicResist', 'evasion', 'lifesteal', 'spellAmp', 'critChance', 'critMult', 'cdr', 'ultCdr',
        'statusResist', 'thorns', 'cleave', 'block', 'spellBlock', 'attackRange', 'vision', 'extraGold',
        'spellLifesteal', 'manaBreak']) {
        if (s[k]) acc[k] += s[k];
      }
      if (s.critMult) acc.critMult = Math.max(acc.critMult, s.critMult);
      if (item.passive) {
        const p = item.passive;
        if (p.critChance) acc.critChance += p.critChance;
        if (p.critMult) acc.critMult = Math.max(acc.critMult, p.critMult);
        if (p.cleave) acc.cleave += p.cleave;
        if (p.bashChance) { mods.bashChance = Math.max(mods.bashChance, p.bashChance); mods.bashDur = Math.max(mods.bashDur, p.bashDur || 1); mods.bashDmg = Math.max(mods.bashDmg, p.bashDmg || 0); }
        if (p.slowOnHit) { mods.slowOnHit = Math.max(mods.slowOnHit, p.slowOnHit); mods.slowOnHitDur = Math.max(mods.slowOnHitDur, p.slowOnHitDur || 2); }
        if (p.armorBreakOnHit) { mods.armorBreakOnHit = Math.max(mods.armorBreakOnHit, p.armorBreakOnHit); mods.armorBreakDur = Math.max(mods.armorBreakDur, p.armorBreakDur || 3); }
        if (p.chainLightning) mods.chainLightning = p.chainLightning;
        if (p.trueStrike) mods.trueStrike = true;
        if (p.treeChop) mods.treeChop = true;
      }
      if (s.manaBreak) mods.manaBreak = Math.max(mods.manaBreak, s.manaBreak);
    }

    // ── пассивные способности и их ауры ──
    this.heroAuras = [];
    let attackPoison = null;
    let attackSlow = null;
    let extraLifesteal = 0;
    def.abilities.forEach((ab, i) => {
      if (this.abilityLevels[i] <= 0) return;
      if (ab.kind !== 'passive' || !ab.passive) return;
      const p = ab.passive;
      const s = p.stats || {};
      if (s.str) str += s.str;
      if (s.agi) agi += s.agi;
      if (s.int) int += s.int;
      for (const k of ['hp', 'mana', 'damage', 'armor', 'attackSpeed', 'moveSpeed', 'hpRegen', 'manaRegen',
        'magicResist', 'evasion', 'lifesteal', 'spellAmp', 'critChance', 'critMult', 'cdr', 'statusResist',
        'thorns', 'cleave', 'block', 'spellBlock', 'attackRange', 'vision', 'extraGold']) {
        if (s[k]) acc[k] += s[k];
      }
      if (p.lifesteal) extraLifesteal += p.lifesteal;
      if (p.critChance) acc.critChance += p.critChance;
      if (p.critMult) acc.critMult = Math.max(acc.critMult, p.critMult);
      if (p.cleave) acc.cleave += p.cleave;
      if (p.thorns) acc.thorns += p.thorns;
      if (p.extraGold) acc.extraGold += p.extraGold;
      if (p.attack) {
        if (p.attack.poisonDps) attackPoison = p.attack;
        if (p.attack.slow) attackSlow = p.attack;
      }
      if (p.aura) this.heroAuras.push({ ...p.aura, source: ab.name });
      if (ab.aura) this.heroAuras.push({ ...ab.aura, source: ab.name });
    });

    // ── баффы (только те, что меняют максимумы/регенерацию) ──
    for (const b of this.buffs) {
      const s = b.stats || {};
      if (s.hp) acc.hp += s.hp;
      if (s.hpRegen) acc.hpRegen += s.hpRegen;
      if (s.evasion) acc.evasion += s.evasion;
      if (s.lifesteal) acc.lifesteal += s.lifesteal;
      if (s.critChance) acc.critChance += s.critChance;
      if (s.spellAmp) acc.spellAmp += s.spellAmp;
      if (s.cdr) acc.cdr += s.cdr;
    }

    this.totalStr = str;
    this.totalAgi = agi;
    this.totalInt = int;
    this._attrDamage = this.primaryAttr === 'str' ? str : this.primaryAttr === 'agi' ? agi : int;

    this.maxHp = Math.round(200 + str * 20 + acc.hp);
    this.maxMana = Math.round(75 + int * 12 + acc.mana);
    this.baseDamage = st.dmg + this._attrDamage + acc.damage;
    this.armor = st.armor + agi / 7 + acc.armor;
    this.attackSpeedBonus = agi + acc.attackSpeed;
    this.attackRange = st.range + acc.attackRange;
    this.baseSpeed = st.speed * (1 + clamp(acc.moveSpeed, -0.5, 1.2));
    this.bat = st.bat;
    this.hpRegen = 0.6 + str * 0.06 + acc.hpRegen;
    this.manaRegen = 0.4 + int * 0.045 + acc.manaRegen;
    this.magicResist = clamp(0.25 + acc.magicResist, 0, 0.75);
    this.evasion = clamp(acc.evasion, 0, 0.75);
    this.lifesteal = clamp(acc.lifesteal + extraLifesteal, 0, 0.9);
    this.spellLifesteal = clamp(acc.spellLifesteal, 0, 0.8);
    this.spellAmp = acc.spellAmp;
    this.critChance = clamp(acc.critChance, 0, 1);
    this.critMult = Math.max(1.5, acc.critMult || 1.6);
    this.cdr = clamp(acc.cdr, 0, 0.45);
    this.ultCdr = clamp(acc.ultCdr, 0, 0.5);
    this.statusResist = clamp(acc.statusResist, 0, 0.6);
    this.thorns = acc.thorns;
    this.cleave = acc.cleave;
    this.block = acc.block;
    this.spellBlock = acc.spellBlock;
    this.extraGold = acc.extraGold;
    this.vision = 22 + acc.vision;
    this.attackPoison = attackPoison;
    this.attackSlow = attackSlow;
    this.itemMods = mods;

    if (!initial) {
      const dh = this.maxHp - oldMaxHp;
      const dm = this.maxMana - oldMaxMana;
      if (dh > 0) this.hp = Math.min(this.maxHp, this.hp + dh);
      if (dm > 0) this.mana = Math.min(this.maxMana, this.mana + dm);
      this.hp = Math.min(this.hp, this.maxHp);
      this.mana = Math.min(this.mana, this.maxMana);
    }
  }

  get currentArmor() {
    let a = this.armor;
    for (const b of this.buffs) if (b.stats?.armor) a += b.stats.armor;
    for (const s of this.statuses) if (s.type === 'reduceArmor') a -= s.value;
    if (this.hasStatus('hex')) a += 0;
    return a;
  }

  get currentMoveSpeed() {
    let slow = 0;
    for (const s of this.statuses) {
      if (s.type === 'slow') slow = Math.max(slow, s.value);
      if (s.type === 'stun' || s.type === 'root') return 0;
      if (s.type === 'hex') slow = Math.max(slow, 0.45);
    }
    if (this.hasStatus('haste')) slow = -0.55;
    if (this.auraSlowed) slow = Math.max(slow, this.auraSlowed);
    let mult = 1;
    for (const b of this.buffs) if (b.stats?.moveSpeed) mult += b.stats.moveSpeed;
    return Math.max(2.6, this.baseSpeed * Math.max(0.2, mult) * (1 - clamp(slow, -1, 0.9)));
  }

  learnAbility(i) {
    const ab = this.def.abilities[i];
    if (!ab) return false;
    const cur = this.abilityLevels[i];
    if (cur >= ab.maxLevel) return false;
    if (ab.ult) {
      const req = [6, 12, 18][cur] || 99;
      if (this.level < req) return false;
    }
    if (this.skillPoints <= 0) return false;
    this.skillPoints--;
    this.abilityLevels[i]++;
    this.recompute();
    return true;
  }

  autoLearn() {
    // Начисляем очки за все достигнутые уровни
    while (this.skillPoints > 0) {
      const ult = this.def.abilities.findIndex(a => a.ult);
      const ultLvl = ult >= 0 ? this.abilityLevels[ult] : 3;
      const ultReq = [6, 12, 18][ultLvl] ?? 99;
      if (ult >= 0 && ultLvl < 3 && this.level >= ultReq) {
        this.learnAbility(ult);
        continue;
      }
      let learned = false;
      for (let pass = 0; pass < 2 && !learned; pass++) {
        for (let i = 0; i < 4; i++) {
          if (i === ult) continue;
          if (pass === 0 && this.def.abilities[i].kind === 'passive') continue;
          if (this.abilityLevels[i] < this.def.abilities[i].maxLevel) {
            if (this.learnAbility(i)) { learned = true; break; }
          }
        }
      }
      if (!learned) break;
    }
  }

  gainXp(amount) {
    if (this.level >= MAX_LEVEL) return;
    this.xp += amount;
    let leveled = false;
    while (this.level < MAX_LEVEL) {
      const need = this.xpToNext();
      if (this.xp < need) break;
      this.xp -= need;
      this.level++;
      this.skillPoints++;
      leveled = true;
    }
    if (leveled) {
      this.recompute();
      this.autoLearn();
      const head = this.getHeadPos();
      this.game.effects.levelUp(head, '#ffd75a');
      this.game.audio?.play('levelup');
      if (this.playerControlled) this.game.ui?.toast(`Уровень ${this.level}!`, 'levelup');
    }
    if (this.level >= MAX_LEVEL) this.xp = 0;
  }

  xpToNext() {
    return XP_BASE + (this.level - 1) * XP_GROWTH;
  }

  xpProgress() {
    return this.level >= MAX_LEVEL ? 1 : clamp(this.xp / this.xpToNext(), 0, 1);
  }

  gainGold(amount, reason = '') {
    this.gold += amount;
    if (reason === 'kill' && this.playerControlled) this.game.ui?.toast(`+${Math.round(amount)} золота`, 'gold');
  }

  spendGold(amount) {
    if (this.gold < amount) return false;
    this.gold -= amount;
    return true;
  }

  addItem(id, opts = {}) {
    if (this.inventory.length >= 6) {
      if (!opts.silent) this.game.ui?.toast('Инвентарь полон', 'warn');
      return null;
    }
    const def = ITEM_BY_ID[id];
    if (!def) return null;
    const inst = {
      id, uid: Math.random().toString(36).slice(2) + Date.now().toString(36),
      charges: def.maxCharges ?? (id === 'tango' ? 3 : 0),
      cooldown: 0,
    };
    this.inventory.push(inst);
    this.recompute();
    if (!opts.silent) this.game.audio?.play('buy');
    return inst;
  }

  removeItem(inst) {
    const i = this.inventory.indexOf(inst);
    if (i >= 0) this.inventory.splice(i, 1);
    this.recompute();
  }

  findItem(id) {
    return this.inventory.find(it => it.id === id) || null;
  }

  itemCooldownReady(inst) { return (inst.cooldown || 0) <= 0; }

  update(dt) {
    if (!this.alive) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0 && this.game.state === 'playing') this.respawn();
      if (this.rig) updateHeroRig(this.rig, dt, { dead: true });
      return;
    }
    super.update(dt);
    for (let i = 0; i < 4; i++) this.abilityCooldowns[i] = Math.max(0, this.abilityCooldowns[i] - dt);
    for (const inst of this.inventory) if (inst.cooldown > 0) inst.cooldown = Math.max(0, inst.cooldown - dt);
    if (this.rig) {
      if (this.isHexed) this.rig.root.scale.setScalar(0.55);
      else if (this.rig.root.scale.x !== 1) this.rig.root.scale.setScalar(1);
      if (this.isInvisible) this.rig.root.visible = this.visibleToPlayer;
      else this.rig.root.visible = this.visibleToPlayer;
    }
  }

  die(source) {
    if (!this.alive) return;
    // Эгида
    const aegisIdx = this.inventory.findIndex(it => it.id === 'aegis');
    if (aegisIdx >= 0) {
      this.inventory.splice(aegisIdx, 1);
      this.hp = this.maxHp;
      this.mana = this.maxMana;
      this.recompute();
      this.game.effects.flash(this.getChestPos(), '#ffe9a0', 6, 1.2);
      this.game.effects.text(this.getHeadPos(), 'ЭГИДА!', 'gold', { big: true, life: 2 });
      this.game.audio?.play('respawn');
      return;
    }
    super.die(source);
    this.deaths++;
    this.streak = 0;
    this.respawnTime = Math.min(75, 6 + this.level * 2.4) * (this.game.mode === 'turbo' ? 0.55 : 1);
    this.respawnTimer = this.respawnTime;
    if (this.selectionRing) this.selectionRing.visible = false;
  }

  respawn() {
    const base = this.team === 'radiant'
      ? { x: -68, z: 68 }
      : { x: 68, z: -68 };
    this.alive = true;
    this.hp = this.maxHp;
    this.mana = this.maxMana;
    this.x = base.x + (Math.random() - 0.5) * 6;
    this.z = base.z + (Math.random() - 0.5) * 6;
    this.y = this.game.map.heightAt(this.x, this.z);
    this.path = null;
    this.order = null;
    this.target = null;
    this.statuses = [];
    this.dots = [];
    this.shieldAmount = 0;
    this.deathTimer = 0;
    if (this.rig) {
      triggerHeroAnim(this.rig, 'respawn');
      this.rig.root.rotation.set(0, 0, 0);
      this.rig.root.position.y = 0;
      this.rig.root.visible = true;
    }
    if (this.selectionRing) this.selectionRing.visible = true;
    this.game.effects.flash({ x: this.x, y: this.y + 1, z: this.z }, '#a8f0ff', 5, 0.8);
    this.game.effects.ring({ x: this.x, y: this.y + 0.1, z: this.z }, '#8fe0ff', { r0: 0.4, r1: 4, life: 0.8 });
    if (this.playerControlled) this.game.camera?.setFocus(this.x, this.z, true);
  }

  netWorth() {
    let v = this.gold;
    for (const it of this.inventory) v += ITEM_BY_ID[it.id]?.cost || 0;
    return v;
  }

  buyBackCost() {
    return 200 + this.level * 30;
  }
}

// THREE нужен только для кольца выбора; импортируем здесь, чтобы не тянуть лишнего в unit.js
import * as THREE from 'three';
