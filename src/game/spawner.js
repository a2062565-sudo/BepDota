// Спавнер: строения, волны крипов, нейтралы, Рошан, руны, варды и призывы.
import { Unit } from './unit.js';
import {
  buildCreepModel, buildTower, buildBarracks, buildAncient, buildFountain,
  buildRoshan, buildWard, buildRune, buildNeutralModel, buildSummonModel,
} from '../engine/props.js';
import {
  LANES, lanePoint, laneTangent, CAMPS, RUNE_SPOTS, ROSHAN_POS,
  RADIANT_BASE, DIRE_BASE, RADIANT_FOUNTAIN, DIRE_FOUNTAIN,
} from '../map/terrain.js';

const NEUTRAL_NAMES = {
  wolf: 'Волк-охотник', kobold: 'Кобольд-рудокоп', troll: 'Лесной тролль',
  golem: 'Каменный голем', satyr: 'Сатир-осквернитель', bear: 'Древний медведь',
  dragon: 'Малый дракон',
};

const SUMMON_NAMES = {
  rock_golem: 'Каменный голем', skeleton: 'Скелет', skeleton_king: 'Король скелетов',
  bear: 'Медведь', elder_bear: 'Древний медведь', skeleton_archer: 'Скелет-лучник',
  skeleton_mage: 'Скелет-маг', turret: 'Турель', spirit: 'Дух', dominated: 'Подчинённый зверь',
};

const RUNE_TYPES = {
  power: { color: '#ff8a4a', label: 'Руна силы' },
  haste: { color: '#8affc8', label: 'Руна спешки' },
  regeneration: { color: '#7affa0', label: 'Руна восстановления' },
  arcane: { color: '#8fc8ff', label: 'Руна тайной магии' },
  bounty: { color: '#ffd75a', label: 'Руна награды' },
  shield: { color: '#c8b0ff', label: 'Руна щита' },
};

export class Spawner {
  constructor(game) {
    this.game = game;
    this.waveTimer = 3;
    this.waveInterval = () => (this.game.mode === 'turbo' ? 22 : 30);
    this.waveCount = 0;
    this.buildings = [];
    this.camps = new Map();
    this.runes = [];
    this.runTimers = [];
    this.roshan = null;
    this.roshanRespawn = 0;
    this.gateTimer = 0;
    this.campTimer = 0;
    this.runeTimer = 0;
    this.superTimer = 0;
  }

  init() {
    this.createBuildings();
    this.createCamps();
    this.spawnRoshan();
    this.spawnInitialRunes();
    this.runeTimer = 120;
  }

  // ─────────────────────────── Строения ───────────────────────────
  createBuildings() {
    const g = this.game;
    const towerFractions = {
      // Внешние башни не должны стоять у самой реки: иначе волны
      // встречаются под огнём обеих башен и не могут продавить линию.
      radiant: [0.38, 0.28, 0.155],
      dire: [0.62, 0.72, 0.845],
    };
    for (const team of ['radiant', 'dire']) {
      for (const laneId of ['top', 'mid', 'bottom']) {
        const lane = LANES[laneId];
        const L = lane.length;
        for (let tier = 1; tier <= 3; tier++) {
          const d = L * towerFractions[team][tier - 1];
          const p = lanePoint(laneId, d);
          const tower = this.createTower(team, tier, laneId, p.x, p.z);
          tower.laneDist = d;
          this.buildings.push(tower);
        }
        // казармы
        const d = L * (team === 'radiant' ? 0.085 : 0.915);
        const p = lanePoint(laneId, d);
        const tan = laneTangent(laneId, d);
        const px = -tan.z, pz = tan.x;
        for (const ranged of [false, true]) {
          const off = (ranged ? 1 : -1) * 3.8;
          const bx = p.x + px * off, bz = p.z + pz * off;
          this.buildings.push(this.createBarracks(team, laneId, ranged, bx, bz));
        }
      }
      // две башни у древнего
      const base = team === 'radiant' ? RADIANT_BASE : DIRE_BASE;
      const toCenter = Math.atan2(-base.x, -base.z);
      for (const side of [-1, 1]) {
        const a = toCenter + side * 0.55;
        const x = base.x + Math.sin(a) * 8.5;
        const z = base.z + Math.cos(a) * 8.5;
        this.buildings.push(this.createTower(team, 4, 'base', x, z));
      }
      // древний и фонтан
      this.buildings.push(this.createAncient(team, base.x, base.z));
      const fp = team === 'radiant' ? RADIANT_FOUNTAIN : DIRE_FOUNTAIN;
      this.buildings.push(this.createFountain(team, fp.x, fp.z));
    }
    this.updateBuildingGates(true);
  }

  createTower(team, tier, lane, x, z) {
    const g = this.game;
    const names = { 1: 'Башня', 2: 'Башня', 3: 'Башня', 4: 'Древняя башня' };
    const maxHp = tier === 4 ? 3200 : 1500 + tier * 450;
    const model = buildTower(team, tier);
    const u = new Unit(g, {
      team, kind: 'tower', name: `${names[tier]} (${team === 'radiant' ? 'Свет' : 'Тьма'})`,
      x, z, maxHp, armor: 9 + tier * 2, magicResist: 0.6,
      damage: 82 + tier * 16, attackRange: 8.6, bat: 1.05, moveSpeed: 0,
      attackable: true, stationary: true, isBuilding: true, isTower: true,
      vision: 24, model, radius: 1.25, bounty: 150 + tier * 40, xpValue: 100,
      projectileSpeed: 26, projectileColor: team === 'radiant' ? '#a8ffd0' : '#ffb0a0',
      autoAcquire: true, headY: 5.2,
    });
    u.tier = tier;
    u.lane = lane;
    u.isBuildingUnit = true;
    u.buildingType = 'tower';
    u.trueSight = 9;
    u.hasStatus = () => false;
    return u;
  }

  createBarracks(team, lane, ranged, x, z) {
    const g = this.game;
    const model = buildBarracks(team, ranged);
    const u = new Unit(g, {
      team, kind: 'barracks', name: ranged ? 'Казармы лучников' : 'Казармы мечников',
      x, z, maxHp: 1500, armor: 12, magicResist: 0.5,
      damage: 0, attackRange: 0, moveSpeed: 0, attackable: true,
      stationary: true, isBuilding: true, isBarracks: true, vision: 18,
      model, radius: 2.1, bounty: 200, xpValue: 120, autoAcquire: false, headY: 4,
    });
    u.barracksRanged = ranged;
    u.lane = lane;
    u.buildingType = 'barracks';
    u.hasStatus = () => false;
    return u;
  }

  createAncient(team, x, z) {
    const g = this.game;
    const model = buildAncient(team);
    const u = new Unit(g, {
      team, kind: 'ancient', name: team === 'radiant' ? 'Древо Света' : 'Трон Тьмы',
      x, z, maxHp: 5200, armor: 16, magicResist: 0.55,
      damage: 0, attackRange: 0, moveSpeed: 0, attackable: true,
      stationary: true, isBuilding: true, isAncient: true, vision: 20,
      model, radius: 3.4, bounty: 0, xpValue: 0, autoAcquire: false, headY: 7,
    });
    u.buildingType = 'ancient';
    u.hasStatus = () => false;
    return u;
  }

  createFountain(team, x, z) {
    const g = this.game;
    const model = buildFountain(team);
    const u = new Unit(g, {
      team, kind: 'fountain', name: 'Фонтан',
      x, z, maxHp: 99999, armor: 99, damage: 320, attackRange: 11,
      moveSpeed: 0, attackable: false, stationary: true, isBuilding: true,
      isFountain: true, invulnerable: true, vision: 22, model, radius: 3,
      autoAcquire: true, projectileSpeed: 30,
      projectileColor: team === 'radiant' ? '#bfffe0' : '#ffc0b0', headY: 4,
    });
    u.trueSight = 10;
    u.hasStatus = () => false;
    return u;
  }

  updateBuildingGates(force = false) {
    this.gateTimer -= 1;
    if (!force && this.gateTimer > 0) return;
    this.gateTimer = 0.35;
    const g = this.game;
    for (const team of ['radiant', 'dire']) {
      for (const lane of ['top', 'mid', 'bottom']) {
        const towers = this.buildings.filter(u => u.buildingType === 'tower' && u.team === team && u.lane === lane)
          .sort((a, b) => a.tier - b.tier);
        for (let i = 0; i < towers.length; i++) {
          const allowed = i === 0 || !towers[i - 1].alive;
          towers[i].invulnerable = !allowed;
        }
        const t3 = towers[2];
        const barracks = this.buildings.filter(u => u.buildingType === 'barracks' && u.team === team && u.lane === lane);
        for (const b of barracks) b.invulnerable = !!(t3?.alive);
      }
      const ancient = this.buildings.find(u => u.buildingType === 'ancient' && u.team === team);
      if (ancient) {
        const laneBroken = ['top', 'mid', 'bottom'].some(lane => {
          const b = this.buildings.filter(u => u.buildingType === 'barracks' && u.team === team && u.lane === lane);
          return b.length > 0 && b.every(x => !x.alive);
        });
        ancient.invulnerable = !laneBroken;
      }
      // фонтаны неуязвимы
      for (const f of this.buildings.filter(u => u.isFountain && u.team === team)) f.invulnerable = true;
    }
  }

  // ─────────────────────────── Волны крипов ───────────────────────────
  spawnWave() {
    this.waveCount++;
    const g = this.game;
    for (const team of ['radiant', 'dire']) {
      const brokenBarracks = this.buildings.filter(u => u.buildingType === 'barracks' && u.team !== team && !u.alive);
      const bonus = brokenBarracks.length * 0.14;
      for (const laneId of ['top', 'mid', 'bottom']) {
        const lane = LANES[laneId];
        const L = lane.length;
        const dir = team === 'radiant' ? 1 : -1;
        const baseDist = team === 'radiant' ? 0 : L;
        const tan = laneTangent(laneId, baseDist === 0 ? 1 : L - 1);
        const start = lanePoint(laneId, baseDist);
        const count = 3 + (this.waveCount % 3 === 0 ? 1 : 0);
        for (let i = 0; i < count; i++) {
          const off = 2.4 * i + 1.5;
          const x = start.x - tan.x * off * dir;
          const z = start.z - tan.z * off * dir;
          this.spawnCreep(team, laneId, 'melee', x, z, bonus);
        }
        for (let i = 0; i < 1; i++) {
          const off = 9 + i * 2.2;
          const x = start.x - tan.x * off * dir;
          const z = start.z - tan.z * off * dir;
          this.spawnCreep(team, laneId, 'ranged', x, z, bonus);
        }
        if (this.waveCount % 5 === 0) {
          const x = start.x - tan.x * 12.5 * dir;
          const z = start.z - tan.z * 12.5 * dir;
          this.spawnCreep(team, laneId, 'siege', x, z, bonus);
        }
      }
    }
    if (this.waveCount === 1) this.game.ui?.toast('Крипы вышли на линии!', 'info');
  }

  spawnCreep(team, laneId, type, x, z, bonus = 0) {
    const g = this.game;
    const scale = 1 + Math.min(1.6, this.game.time / 720) + bonus;
    const base = type === 'melee'
      ? { hp: 540, dmg: 19, armor: 2, range: 2.2, bounty: 40, xp: 58, speed: 325 }
      : type === 'ranged'
        ? { hp: 320, dmg: 23, armor: 1, range: 5.2, bounty: 50, xp: 64, speed: 320 }
        : { hp: 780, dmg: 35, armor: 4, range: 2.6, bounty: 72, xp: 92, speed: 300 };
    const model = buildCreepModel(type, team);
    const u = new Unit(g, {
      team, kind: 'creep', name: type === 'melee' ? 'Крип-мечник' : type === 'ranged' ? 'Крип-лучник' : 'Осадный крип',
      x, z, maxHp: Math.round(base.hp * scale), armor: base.armor + Math.floor(this.waveCount / 6),
      damage: base.dmg * (0.85 + scale * 0.3), attackRange: base.range,
      moveSpeed: base.speed, bat: 1.3, vision: 14, model,
      radius: type === 'siege' ? 0.75 : 0.46, bounty: base.bounty, xpValue: base.xp,
      isCreep: true, lane: laneId, laneDir: team === 'radiant' ? 1 : -1,
      projectileSpeed: 18, projectileColor: team === 'radiant' ? '#d8ffb0' : '#ffb090',
      headY: model.userData?.headY || 1.7,
    });
    u.laneTeam = team;
    u.creepType = type;
    u.laneProgress = team === 'radiant' ? 0 : LANES[laneId].length;
    return u;
  }

  // ─────────────────────────── Нейтралы ───────────────────────────
  createCamps() {
    for (const camp of CAMPS) this.spawnCamp(camp);
  }

  spawnCamp(camp) {
    const count = 2;
    const units = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const x = camp.x + Math.cos(a) * 2.1;
      const z = camp.z + Math.sin(a) * 2.1;
      units.push(this.spawnNeutral(camp, x, z, i));
    }
    this.camps.set(camp.id, { ...camp, units, respawn: 0, alive: true });
  }

  spawnNeutral(camp, x, z, idx = 0) {
    const g = this.game;
    const tier = camp.tier;
    const hp = tier === 1 ? 460 : tier === 2 ? 780 : 1450;
    const dmg = tier === 1 ? 26 : tier === 2 ? 42 : 68;
    const model = buildNeutralModel(camp.kind, tier);
    const u = new Unit(g, {
      team: 'neutral', kind: 'neutral', name: NEUTRAL_NAMES[camp.kind] || 'Нейтрал',
      x, z, maxHp: hp, armor: tier, magicResist: 0.2, damage: dmg,
      attackRange: camp.kind === 'dragon' ? 4.5 : 2.4, moveSpeed: 270, bat: 1.35,
      vision: 12, model, radius: camp.kind === 'dragon' ? 0.8 : 0.55,
      bounty: tier === 1 ? 45 : tier === 2 ? 68 : 110,
      xpValue: tier === 1 ? 70 : tier === 2 ? 110 : 180,
      autoAcquire: true, isNeutral: true,
      projectileSpeed: 16, projectileColor: '#ffd0a0',
      headY: model.userData?.headY || 1.6,
    });
    u.campId = camp.id;
    u.campTier = tier;
    u.leash = 9;
    u.neutralKind = camp.kind;
    u.homeX = camp.x;
    u.homeZ = camp.z;
    return u;
  }

  updateCamps(dt) {
    this.campTimer -= dt;
    if (this.campTimer > 0) return;
    this.campTimer = 1;
    for (const [id, camp] of this.camps) {
      if (camp.units.some(u => u.alive)) continue;
      camp.respawn = (camp.respawn || 0) + 1;
      if (camp.respawn >= 60) {
        const old = this.game.units.filter(u => u.campId === id);
        for (const u of old) this.game.removeUnit(u);
        this.spawnCamp(camp);
      }
    }
    // возврат нейтралов на точку
    for (const u of this.game.units) {
      if (!u.alive || !u.isNeutral) continue;
      const d = Math.hypot(u.x - u.homeX, u.z - u.homeZ);
      if (d > 13 && !u.order) {
        u.moveTo(u.homeX, u.homeZ);
      }
      if (d > 18) {
        u.x = u.homeX + (Math.random() - 0.5) * 2;
        u.z = u.homeZ + (Math.random() - 0.5) * 2;
        u.hp = u.maxHp;
        u.path = null;
        u.order = null;
        u.target = null;
      }
    }
  }

  // ─────────────────────────── Рошан ───────────────────────────
  spawnRoshan() {
    const g = this.game;
    const model = buildRoshan();
    const u = new Unit(g, {
      team: 'neutral', kind: 'roshan', name: 'Рошан',
      x: ROSHAN_POS.x, z: ROSHAN_POS.z, maxHp: 9000, armor: 16,
      magicResist: 0.45, damage: 130, attackRange: 3.4, bat: 1.25,
      moveSpeed: 300, vision: 16, model, radius: 1.8,
      bounty: 180, xpValue: 400, autoAcquire: true, isRoshan: true,
      projectileSpeed: 20, projectileColor: '#ffb060', headY: 5.2,
    });
    u.homeX = ROSHAN_POS.x;
    u.homeZ = ROSHAN_POS.z;
    u.leash = 15;
    this.roshan = u;
    this.game.ui?.announce?.('Рошан пробудился в своей яме', 'roshan');
  }

  updateRoshan(dt) {
    const r = this.roshan;
    if (!r) return;
    if (!r.alive) {
      this.roshanRespawn += dt;
      if (this.roshanRespawn >= 480) {
        this.roshanRespawn = 0;
        this.game.removeUnit(r);
        this.spawnRoshan();
      }
      return;
    }
    const d = Math.hypot(r.x - r.homeX, r.z - r.homeZ);
    if (d > 16) {
      r.x = r.homeX;
      r.z = r.homeZ;
      r.y = this.game.map.heightAt(r.homeX, r.homeZ);
      r.hp = r.maxHp;
      r.path = null;
      r.order = null;
      r.target = null;
      this.game.effects.flash({ x: r.x, y: r.y + 2, z: r.z }, '#ff8a4a', 4, 0.8);
    }
  }

  // ─────────────────────────── Руны ───────────────────────────
  spawnInitialRunes() {
    this.spawnRune('bounty', RUNE_SPOTS[2].x, RUNE_SPOTS[2].z);
    this.spawnRune('bounty', RUNE_SPOTS[3].x, RUNE_SPOTS[3].z);
    this.spawnRune('power', RUNE_SPOTS[0].x, RUNE_SPOTS[0].z);
    this.spawnRune('haste', RUNE_SPOTS[1].x, RUNE_SPOTS[1].z);
  }

  spawnRune(type, x, z) {
    const def = RUNE_TYPES[type] || RUNE_TYPES.power;
    const model = buildRune(def.color, type);
    model.position.set(x, this.game.map.heightAt(x, z) + 0.15, z);
    this.game.scene.add(model);
    const rune = { type, x, z, model, active: true, life: type === 'bounty' ? 120 : 120, phase: Math.random() * 6 };
    this.runes.push(rune);
    return rune;
  }

  updateRunes(dt) {
    const g = this.game;
    this.runeTimer -= dt;
    if (this.runeTimer <= 0) {
      this.runeTimer = 120;
      const types = ['power', 'haste', 'regeneration', 'arcane', 'shield'];
      for (const spot of RUNE_SPOTS) {
        if (this.runes.some(r => r.active && Math.hypot(r.x - spot.x, r.z - spot.z) < 1.5)) continue;
        if (spot.type === 'bounty') this.spawnRune('bounty', spot.x, spot.z);
        else this.spawnRune(types[Math.floor(Math.random() * types.length)], spot.x, spot.z);
      }
    }
    for (const rune of this.runes) {
      if (!rune.active) continue;
      rune.phase += dt;
      rune.model.position.y = g.map.heightAt(rune.x, rune.z) + 0.3 + Math.sin(rune.phase * 2) * 0.12;
      rune.model.rotation.y += dt * 0.8;
      rune.life -= dt;
      if (rune.life <= 0) { rune.active = false; g.scene.remove(rune.model); continue; }
      for (const u of g.units) {
        if (!u.alive || !u.isHero) continue;
        if (Math.hypot(u.x - rune.x, u.z - rune.z) < 1.7) {
          this.pickupRune(u, rune);
          break;
        }
      }
    }
    if (this.runes.length > 40) {
      for (let i = this.runes.length - 1; i >= 0; i--) {
        if (!this.runes[i].active) { this.runes[i].model?.parent?.remove(this.runes[i].model); this.runes.splice(i, 1); }
      }
    }
  }

  pickupRune(hero, rune) {
    const g = this.game;
    rune.active = false;
    g.scene.remove(rune.model);
    const color = (RUNE_TYPES[rune.type] || {}).color || '#ffd75a';
    g.effects.burst(hero.getChestPos(), color, 26, { speed: 4, up: 4, size: 0.3, life: 0.9 });
    g.effects.flash(hero.getChestPos(), color, 3, 0.6);
    g.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, color, { r0: 0.4, r1: 3, life: 0.7 });
    g.audio?.play('rune');
    const now = g.time;
    switch (rune.type) {
      case 'bounty': {
        const gold = 100 + Math.min(150, Math.floor(g.time / 60) * 8);
        hero.gainGold(gold, 'kill');
        for (const a of g.units) {
          if (a.alive && a.isHero && a.team === hero.team && a !== hero) a.gainGold(Math.round(gold * 0.35));
        }
        g.ui?.toast(`Руна награды: +${gold} золота`, 'gold');
        break;
      }
      case 'haste': {
        hero.addStatus('haste', 25, 1, hero);
        hero.addBuff({ name: 'rune_haste', stats: { attackSpeed: 40 }, until: now + 25, source: hero });
        g.ui?.toast('Руна спешки!', 'info');
        break;
      }
      case 'regeneration': {
        hero.addBuff({ name: 'rune_regen', stats: { hpRegen: 90, manaRegen: 45 }, until: now + 30, source: hero });
        g.ui?.toast('Руна восстановления!', 'info');
        break;
      }
      case 'arcane': {
        hero.addBuff({ name: 'rune_arcane', stats: { manaRegen: 80, spellAmp: 0.1 }, until: now + 30, source: hero });
        g.ui?.toast('Руна тайной магии!', 'info');
        break;
      }
      case 'shield': {
        hero.addShield(350, 30);
        g.ui?.toast('Руна щита!', 'info');
        break;
      }
      default: {
        hero.addBuff({ name: 'rune_power', stats: { damage: 35, attackSpeed: 30 }, until: now + 60, source: hero });
        g.ui?.toast('Руна силы! +35 к урону', 'gold');
        break;
      }
    }
  }

  // ─────────────────────────── Варды и призывы ───────────────────────────
  spawnWard(owner, type, x, z, duration) {
    const g = this.game;
    const model = buildWard(type, owner.team);
    const u = new Unit(g, {
      team: owner.team, kind: 'ward', name: type === 'sentry' ? 'Вард-сентинель' : 'Вард-наблюдатель',
      x, z, maxHp: 60, armor: 0, magicResist: 0, damage: 0,
      attackRange: 0, moveSpeed: 0, attackable: true, stationary: true,
      vision: type === 'sentry' ? 11 : 22, model, radius: 0.3,
      autoAcquire: false, isWard: true, headY: 1.4,
    });
    u.wardType = type;
    u.trueSight = type === 'sentry' ? 12 : (owner.team === 'radiant' ? 4 : 4);
    u.expiresAt = g.time + (duration || 300);
    u.buffs.push({ name: 'ward_invis', stats: { invis: true }, until: g.time + (duration || 300), source: owner });
    this.buildings.push(u);
    return u;
  }

  spawnSummons(owner, kind, count, duration, opts = {}) {
    const g = this.game;
    const stats = {
      rock_golem: { hp: 900, dmg: 48, armor: 5, range: 2.3, speed: 300 },
      skeleton: { hp: 320, dmg: 22, armor: 1, range: 2, speed: 310 },
      skeleton_king: { hp: 900, dmg: 52, armor: 4, range: 2.4, speed: 310 },
      bear: { hp: 750, dmg: 42, armor: 3, range: 2.2, speed: 320 },
      elder_bear: { hp: 1250, dmg: 65, armor: 5, range: 2.5, speed: 320 },
      skeleton_archer: { hp: 260, dmg: 27, armor: 0, range: 5.4, speed: 310 },
      skeleton_mage: { hp: 260, dmg: 27, armor: 0, range: 5.4, speed: 310 },
      turret: { hp: 520, dmg: 42, armor: 4, range: 6.2, speed: 0 },
      spirit: { hp: 320, dmg: 28, armor: 0, range: 4.2, speed: 340 },
      dominated: { hp: 1000, dmg: 55, armor: 4, range: 2.4, speed: 320 },
    }[kind] || { hp: 500, dmg: 30, armor: 2, range: 2.2, speed: 310 };
    const lvl = opts.level || 1;
    const model = buildSummonModel(kind, owner.team);
    const out = [];
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.4;
      const r = count > 1 ? 1.6 + i * 0.4 : 1.4;
      const x = owner.x + Math.cos(a) * r;
      const z = owner.z + Math.sin(a) * r;
      const u = new Unit(g, {
        team: owner.team, kind: 'summon', name: SUMMON_NAMES[kind] || 'Призыв',
        x, z, maxHp: Math.round(stats.hp * (1 + (lvl - 1) * 0.18)),
        armor: stats.armor, magicResist: 0.15,
        damage: Math.round(stats.dmg * (1 + (lvl - 1) * 0.15)),
        attackRange: stats.range, moveSpeed: stats.speed, bat: 1.2,
        vision: 12, model, radius: 0.5,
        bounty: 20, xpValue: 25, autoAcquire: true, isSummon: true,
        stationary: stats.speed === 0, headY: model.userData?.headY || 1.5,
        projectileSpeed: 18, projectileColor: owner.team === 'radiant' ? '#bfffd0' : '#ffb0a0',
        flying: kind === 'spirit',
      });
      u.owner = owner;
      u.followOwner = owner;
      u.summonKind = kind;
      u.expiresAt = g.time + (duration || 30);
      out.push(u);
    }
    return out;
  }

  // ─────────────────────────── Обновление ───────────────────────────
  update(dt) {
    this.waveTimer -= dt;
    if (this.waveTimer <= 0) {
      this.waveTimer = this.waveInterval();
      this.spawnWave();
    }
    this.updateCamps(dt);
    this.updateRoshan(dt);
    this.updateRunes(dt);
    this.updateBuildingGates();
    // призывы следуют за владельцем
    if ((this.superTimer -= dt) <= 0) {
      this.superTimer = 0.4;
      for (const u of this.game.units) {
        if (!u.alive || !u.followOwner) continue;
        if (!u.followOwner.alive) { u.followOwner = null; continue; }
        if (u.target || u.pendingAttack) continue;
        const d = Math.hypot(u.x - u.followOwner.x, u.z - u.followOwner.z);
        if (d > 7) u.moveTo(u.followOwner.x, u.followOwner.z);
      }
    }
  }
}
