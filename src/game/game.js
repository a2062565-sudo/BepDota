// Контроллер матча: юниты, герои, награды, победа/поражение, связь с UI.
import * as THREE from 'three';
import { HEROES, HERO_BY_ID } from '../data/heroes.js';
import { ITEM_BY_ID } from '../data/items.js';
import { GameMap } from '../map/map.js';
import { LANES, lanePoint, RADIANT_BASE, DIRE_BASE, RADIANT_FOUNTAIN, DIRE_FOUNTAIN } from '../map/terrain.js';
import { NavGrid } from './nav.js';
import { Effects } from '../engine/effects.js';
import { Projectiles } from './projectiles.js';
import { CombatSystem } from './combat.js';
import { Spawner } from './spawner.js';
import { AIController } from './ai.js';
import { Shop } from './shop.js';
import { updateAreas, updateAuras } from './abilities.js';
import { MatchCamera } from './camera.js';
import { Visibility } from './visibility.js';
import { InputController } from './input.js';
import { Hero } from './hero.js';
import { paletteForHero } from '../data/cosmetics.js';
import { clamp, dist2, rand } from '../core/utils.js';
import { storage } from '../core/storage.js';

const TEAM_LABEL = { radiant: 'Свет', dire: 'Тьма' };

export class Game {
  constructor(opts) {
    this.engine = opts.engine;
    this.scene = opts.engine.scene;
    this.settings = opts.settings || {};
    this.audio = opts.audio || null;
    this.ui = null;
    this.config = opts.config || {};
    this.playerTeam = this.config.team === 'dire' ? 'dire' : 'radiant';
    this.enemyTeam = this.playerTeam === 'radiant' ? 'dire' : 'radiant';
    this.mode = this.config.mode === 'turbo' ? 'turbo' : 'allpick';
    this.difficulty = this.config.difficulty || 'normal';
    this.playerName = this.config.playerName || 'Игрок';
    this.cosmetics = opts.cosmetics || this.config.cosmetics || null;
    this.onExit = opts.onExit || null;

    this.state = 'loading';
    this.time = 0;
    this.units = [];
    this.heroes = [];
    this.areas = [];
    this.callbacks = [];
    this.chatLog = [];
    this.killFeed = [];
    this.auraTimer = 0;
    this.playerHero = null;
    this.result = null;
    this.paused = false;
    this.featureTimer = 0;
  }

  attachUI(ui) { this.ui = ui; }

  init() {
    this.map = new GameMap(this.scene);
    const obstacles = (this.map.treeList || []).map(t => ({ x: t.x, z: t.z, r: 0.9 }));
    this.nav = new NavGrid(obstacles);
    this.effects = new Effects(this.scene);
    this.projectiles = new Projectiles(this);
    this.combat = new CombatSystem(this);
    this.shop = new Shop(this);
    this.spawner = new Spawner(this);
    this.spawner.init();
    this.visibility = new Visibility(this);
    this.createHeroes();
    this.ai = new AIController(this);
    this.ai.assignLanes(this.heroes);
    this.camera = new MatchCamera(this);
    this.input = new InputController(this);
    this.visibility.update(0, true);
    this.state = 'playing';
    this.audio?.startMusic('match');
    this.ui?.onMatchStart?.(this);
    this.ui?.announce?.(`Режим: ${this.mode === 'turbo' ? 'Turbo' : 'All Pick'} • Сложность: ${this.difficulty}`, 'info');
    setTimeout(() => {
      if (this.state === 'playing') this.ui?.toast?.('Крипы выходят на линии. Уничтожьте древнего врага!', 'info');
    }, 4000);
  }

  createHeroes() {
    const playerDef = HERO_BY_ID[this.config.heroId] || HEROES[0];
    const pool = HEROES.filter(h => h.id !== playerDef.id);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    let poolIdx = 0;
    const startGold = this.mode === 'turbo' ? 900 : 600;
    const fountain = this.playerTeam === 'radiant' ? RADIANT_FOUNTAIN : DIRE_FOUNTAIN;
    const enemyFountain = this.playerTeam === 'radiant' ? DIRE_FOUNTAIN : RADIANT_FOUNTAIN;

    const spawn = (def, team, isPlayer) => {
      const fp = team === 'radiant' ? RADIANT_FOUNTAIN : DIRE_FOUNTAIN;
      // Герои появляются у фонтана, чуть в стороне от древнего, чтобы камера
      // не упиралась в его крону на старте.
      const side = (Math.random() - 0.5) * 10;
      const toward = 3.5 + Math.random() * 2.5;
      const dirX = -Math.sign(fp.x || 1);
      const dirZ = -Math.sign(fp.z || 1);
      const x = fp.x + dirX * toward + dirZ * side * 0.7;
      const z = fp.z + dirZ * toward - dirX * side * 0.7;
      const hero = new Hero(this, def, {
        team, x, z, level: 1, gold: startGold, playerControlled: isPlayer,
        palette: isPlayer ? paletteForHero(this.cosmetics, def.id) : null,
      });
      hero.isBot = !isPlayer;
      hero.autoAcquire = isPlayer ? (this.settings.game?.autoAttack !== false) : false;
      hero.displayName = def.name;
      hero.spawnTime = this.time;
      this.heroes.push(hero);
      return hero;
    };

    this.playerHero = spawn(playerDef, this.playerTeam, true);
    this.playerHero.autoAcquire = this.settings.game?.autoAttack !== false;
    for (let i = 0; i < 4; i++) spawn(pool[poolIdx++], this.playerTeam, false);
    for (let i = 0; i < 5; i++) spawn(pool[poolIdx++], this.enemyTeam, false);

    this.heroes.sort((a, b) => (a.team === this.playerTeam ? 0 : 1) - (b.team === this.playerTeam ? 0 : 1));
  }

  after(seconds, fn) {
    this.callbacks.push({ at: this.time + seconds, fn });
    return this.callbacks.length - 1;
  }

  processCallbacks() {
    if (!this.callbacks.length) return;
    const due = [];
    for (let i = this.callbacks.length - 1; i >= 0; i--) {
      if (this.callbacks[i].at <= this.time) {
        due.push(this.callbacks[i]);
        this.callbacks.splice(i, 1);
      }
    }
    due.sort((a, b) => a.at - b.at);
    for (const c of due) {
      try { c.fn(); } catch (e) { console.warn('callback error', e); }
    }
  }

  startChannel(hero, duration, onDone) {
    if (!hero || !hero.alive) return;
    if (hero.channel) this.cancelChannel(hero, true);
    hero.stop();
    hero.channel = {
      until: this.time + duration,
      startedAt: this.time,
      damageMark: hero.lastDamagedAt,
      onDone,
    };
    this.ui?.onChannelStart?.(hero, duration);
    this.effects.text(hero.getHeadPos(), 'Телепорт...', 'shield', { size: 0.42 });
  }

  cancelChannel(hero, silent = false) {
    if (!hero?.channel) return;
    hero.channel = null;
    this.ui?.onChannelEnd?.();
    if (!silent && hero.playerControlled) this.ui?.toast('Телепортация прервана', 'warn');
  }

  updateChannels() {
    for (const h of this.heroes) {
      if (!h.channel) continue;
      if (!h.alive || h.isStunned) { this.cancelChannel(h, true); continue; }
      if (h.lastDamagedAt > h.channel.damageMark + 0.001) {
        this.cancelChannel(h, true);
        this.effects.text(h.getHeadPos(), 'прервано', 'miss', { size: 0.4 });
        continue;
      }
      if (this.time >= h.channel.until) {
        const fn = h.channel.onDone;
        h.channel = null;
        this.ui?.onChannelEnd?.();
        try { fn(); } catch (e) { console.warn(e); }
      }
    }
  }

  update(dt, stamp) {
    if (this.state === 'loading') return;
    if (this.paused) return;
    this.map?.update(dt, this.time);
    if (this.state === 'ended') {
      this.effects?.update(dt);
      this.projectiles?.update(dt);
      this.camera?.update(dt);
      this.ui?.update?.(dt);
      return;
    }
    this.time += dt;
    this.processCallbacks();
    this.spawner.update(dt);
    const units = this.units;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u) u.update(dt);
    }
    this.updateChannels();
    this.projectiles.update(dt);
    updateAreas(this, dt);
    updateAuras(this, dt);
    this.visibility.update(dt);
    this.ai.update(dt);
    this.input?.update(dt);
    this.camera.update(dt);
    this.effects.update(dt);
    this.cleanup(dt);
    this.ui?.update?.(dt);
  }

  cleanup(dt) {
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (!u || u.alive) continue;
      if (u.isHero || u.isBuilding || u.isAncient) continue;
      if (u.deathTimer > (u.isWard ? 1 : 7)) {
        this.removeUnit(u);
      }
    }
  }

  removeUnit(unit) {
    const i = this.units.indexOf(unit);
    if (i >= 0) this.units.splice(i, 1);
    const hi = this.heroes.indexOf(unit);
    if (hi >= 0) this.heroes.splice(hi, 1);
    if (unit.selectionRing) {
      this.scene.remove(unit.selectionRing);
      unit.selectionRing.geometry?.dispose?.();
      unit.selectionRing.material?.dispose?.();
      unit.selectionRing = null;
    }
    if (unit.model) {
      this.scene.remove(unit.model);
      unit.model.traverse?.(o => {
        if (o.geometry && o.geometry.userData?.unique) o.geometry.dispose?.();
      });
    }
    unit.model = null;
    unit.rig = null;
  }

  killUnit(unit, source, opts = {}) {
    if (!unit || !unit.alive) return;
    if (opts.quiet) {
      unit.alive = false;
      unit.hp = 0;
      this.removeUnit(unit);
      return;
    }
    if (unit.die) unit.die(source);
    else {
      unit.alive = false;
      unit.hp = 0;
      this.onUnitDeath(unit, source);
    }
  }

  onUnitDeath(unit, source) {
    const killer = this.resolveKiller(unit, source);
    const victimTeam = unit.team;
    const isEnemy = killer && killer.team !== victimTeam;

    if (unit.isHero) {
      this.handleHeroDeath(unit, killer);
      return;
    }
    if (unit.isRoshan) {
      this.handleRoshanDeath(unit, killer);
      return;
    }
    if (unit.isBuilding) {
      this.handleBuildingDeath(unit, killer);
      return;
    }
    if (unit.isWard) {
      this.effects.burst(unit.getChestPos(), '#c8a0ff', 8, { size: 0.2, life: 0.4 });
      return;
    }
    if (unit.isSummon) {
      this.effects.burst(unit.getChestPos(), '#c8b898', 8, { size: 0.2, life: 0.4 });
      return;
    }
    if (unit.team === 'neutral') {
      if (killer && isEnemy) {
        const gold = Math.round(unit.bounty * (this.mode === 'turbo' ? 1.4 : 1));
        killer.gainGold(gold);
        killer.gainXp(unit.xpValue);
        if (killer.isHero) killer.lastHits++;
        if (killer.playerControlled) this.audio?.play('last_hit');
      }
      return;
    }
    if (unit.isCreep) {
      const enemyTeam = unit.team === 'radiant' ? 'dire' : unit.team === 'dire' ? 'radiant' : null;
      // Опыт за смерть крипа получают все вражеские герои рядом — даже если
      // последний удар сделал крип. Иначе линии не развиваются.
      if (enemyTeam) {
        for (const h of this.heroes) {
          if (!h.alive || h.team !== enemyTeam) continue;
          if (h.distanceTo(unit) >= 14) continue;
          h.gainXp(unit.xpValue * (h === killer ? 1 : 0.55));
        }
      }
      if (killer && killer.isHero) {
        if (isEnemy) {
          const gold = Math.round(unit.bounty * (this.mode === 'turbo' ? 1.5 : 1) * (1 + (killer.extraGold || 0)));
          killer.gainGold(gold);
          killer.lastHits++;
          if (killer.playerControlled) this.audio?.play('last_hit');
        } else if (killer.team === unit.team) {
          killer.denies++;
          if (killer.playerControlled) this.audio?.play('deny');
        }
      }
      return;
    }
    if (unit.isAncient) {
      this.endMatch(unit.team === this.playerTeam ? this.enemyTeam : this.playerTeam, 'ancient');
    }
  }

  resolveKiller(victim, source) {
    let killer = null;
    if (source?.isHero) killer = source;
    else if (source?.owner?.isHero) killer = source.owner;
    if (!killer) {
      const recent = (victim.damageLog || []).filter(d => this.time - d.at < 12 && d.source?.alive);
      const heroHit = recent.reverse().find(d => d.source?.isHero);
      if (heroHit) killer = heroHit.source;
    }
    if (!killer && victim.lastDamagedBy?.isHero) killer = victim.lastDamagedBy;
    return killer;
  }

  handleHeroDeath(victim, killer) {
    const feed = {
      killer: killer ? killer.def.name : 'Крипы',
      victim: victim.def.name,
      killerTeam: killer?.team || null,
      victimTeam: victim.team,
      heroKill: true,
      at: this.time,
    };
    this.killFeed.unshift(feed);
    this.killFeed = this.killFeed.slice(0, 8);
    this.ui?.pushKill?.(feed);

    if (killer && killer.team !== victim.team) {
      killer.kills++;
      killer.streak = (killer.streak || 0) + 1;
      const bounty = Math.round((180 + victim.level * 14 + Math.min(360, killer.streak * 25)) * (this.mode === 'turbo' ? 1.3 : 1));
      killer.gainGold(bounty, 'kill');
      killer.gainXp(110 + victim.level * 18);
      victim.streak = 0;
      const assisters = new Set();
      for (const d of victim.damageLog || []) {
        if (this.time - d.at < 12 && d.source?.isHero && d.source !== killer && d.source.team !== victim.team) {
          assisters.add(d.source);
        }
      }
      for (const a of assisters) {
        a.assists++;
        a.gainGold(Math.round(70 + victim.level * 6), '');
        a.gainXp(60 + victim.level * 8);
      }
      this.audio?.play('hero_death');
      if (killer.playerControlled) {
        this.ui?.announce?.(`Вы убили ${victim.def.name}! +${bounty} золота`, 'kill');
        this.audio?.play('streak');
      } else if (victim.playerControlled) {
        this.ui?.announce?.(`Вас убил ${killer.def.name}`, 'death');
      }
      if (killer.streak >= 3) {
        const names = ['', '', '', 'Серия убийств', 'Жестокость', 'Неудержимость', 'Доминирование', 'Богоподобность'];
        const label = names[Math.min(names.length - 1, killer.streak)] || 'Легенда';
        this.ui?.announce?.(`${killer.def.name}: ${label} (${killer.streak})`, 'streak');
      }
    } else {
      this.audio?.play('deny_hero');
    }
  }

  handleRoshanDeath(roshan, killer) {
    this.audio?.play('roshan');
    this.effects.flash({ x: roshan.x, y: roshan.y + 3, z: roshan.z }, '#ff9a4a', 8, 1.4);
    this.camera?.setFocus?.(roshan.x, roshan.z, true);
    if (killer?.isHero) {
      killer.gainGold(200);
      const inst = killer.addItem('aegis', { silent: true });
      if (!inst) killer.addShield(1200, 1200);
      if (Math.random() < 0.5) {
        const cheese = killer.addItem('cheese', { silent: true });
        if (cheese) killer.gainGold(0);
      }
      this.ui?.announce?.(`${killer.def.name} получает Эгиду бессмертия!`, 'roshan');
    } else {
      this.ui?.announce?.('Рошан повержен!', 'roshan');
    }
    this.roshanRespawnPending = true;
  }

  handleBuildingDeath(building, killer) {
    const team = building.team;
    const isTower = building.isTower;
    this.audio?.play(isTower ? 'tower_fall' : 'explosion');
    this.effects.shakeCamera(0.7);
    this.effects.flash(building.getChestPos(), '#ffb060', 6, 1.2);
    const label = isTower ? (building.tier === 4 ? 'древняя башня' : `башня ${building.tier} уровня`) : 'казармы';
    if (building.tier !== 4) {
      this.ui?.announce?.(`${TEAM_LABEL[team]}: ${label} разрушена!`, 'objective');
    }
    if (killer?.isHero) {
      killer.gainGold(200 + (building.tier || 1) * 50);
      for (const h of this.heroes) {
        if (h.alive && h.team === killer.team && h !== killer) h.gainGold(120);
      }
    }
    this.spawner.updateBuildingGates(true);
    this.killFeed.unshift({
      killer: killer ? (killer.isHero ? killer.def.name : 'Крипы') : 'Крипы',
      victim: building.name,
      killerTeam: killer?.team || null,
      victimTeam: team,
      heroKill: false,
      at: this.time,
      building: true,
    });
    this.ui?.pushKill?.(this.killFeed[0]);
    if (building.isAncient) {
      this.endMatch(building.team === this.playerTeam ? this.enemyTeam : this.playerTeam, 'ancient');
    }
    // суперкрипы после казарм
    if (building.isBarracks) {
      const lane = building.lane;
      const barracks = this.spawner.buildings.filter(b => b.isBarracks && b.team === team && b.lane === lane);
      if (barracks.every(b => !b.alive)) {
        this.ui?.announce?.(`${TEAM_LABEL[building.team]}: линия ${laneName(lane)} открыта!`, 'objective');
      }
    }
  }

  endMatch(winner, reason = 'ancient') {
    if (this.state === 'ended') return;
    this.state = 'ended';
    this.cancelChannel(this.playerHero, true);
    const win = winner === this.playerTeam;
    const ph = this.playerHero;
    this.result = {
      win,
      reason,
      winner,
      duration: this.time,
      mode: this.mode,
      difficulty: this.difficulty,
      playerTeam: this.playerTeam,
      heroId: ph.def.id,
      heroName: ph.def.name,
      kills: ph.kills,
      deaths: ph.deaths,
      assists: ph.assists,
      lastHits: ph.lastHits,
      denies: ph.denies,
      heroDamage: Math.round(ph.heroDamage),
      netWorth: Math.round(ph.netWorth()),
      score: {
        [this.playerTeam]: this.heroes.filter(h => h.team === this.playerTeam).reduce((s, h) => s + h.kills, 0),
        [this.enemyTeam]: this.heroes.filter(h => h.team === this.enemyTeam).reduce((s, h) => s + h.kills, 0),
      },
      shardsEarned: win ? 140 : 45,
    };
    this.audio?.stopMusic();
    this.audio?.victorySound(win);
    this.effects.shakeCamera(win ? 0.4 : 0.8);
    this.ui?.showEndScreen?.(this.result);
    this.input?.setEnabled?.(false);
    this.matchStartToast = true;
    const record = {
      heroId: ph.def.id, win, kills: ph.kills, deaths: ph.deaths, assists: ph.assists,
      duration: Math.round(this.time), mode: this.mode, difficulty: this.difficulty,
      shardsEarned: this.result.shardsEarned, date: Date.now(),
    };
    storage.addMatch(record).catch(err => console.warn('save match', err));
  }

  spawnSummons(owner, kind, count, duration, opts = {}) {
    return this.spawner.spawnSummons(owner, kind, count, duration, opts);
  }

  spawnWard(owner, type, x, z, duration) {
    return this.spawner.spawnWard(owner, type, x, z, duration);
  }

  isNearFountain(hero) {
    if (!hero) return false;
    const f = hero.team === 'radiant' ? RADIANT_FOUNTAIN : DIRE_FOUNTAIN;
    return Math.hypot(hero.x - f.x, hero.z - f.z) < 18;
  }

  canSee(unit, team) {
    if (!unit || !unit.alive) return false;
    if (unit.team === team) return true;
    if (unit.isBuilding) return true;
    if (!this.visibility?.initialized) return true;
    return this.visibility.isUnitVisible(unit, team);
  }

  isUnderEnemyTower(x, z, team) {
    for (const u of this.units) {
      if (!u.alive || !u.isTower || u.team === team) continue;
      if (Math.hypot(u.x - x, u.z - z) < (u.currentAttackRange || 9) + 2.5) return true;
    }
    return false;
  }

  findEnemyNear(source, range, opts = {}) {
    if (!source) return null;
    const team = opts.team || source.team;
    const exclude = opts.exclude;
    let best = null;
    let bestScore = Infinity;
    for (const u of this.units) {
      if (!u.alive || u === source) continue;
      if (exclude && exclude.has(u.id)) continue;
      if (u.team === team) continue;
      if (u.team === 'neutral' && !source.isNeutral && !opts.neutrals && !opts.allowNeutral) continue;
      if (u.isBuilding && source.isHero && !opts.buildings) continue;
      if (u.isBuilding && opts.noBuildings) continue;
      if (u.isWard && !opts.wards) continue;
      if (u.isInvisible && !this.canSee(u, team)) continue;
      if (opts.lane && u.isCreep && u.lane && u.lane !== opts.lane) continue;
      if (!u.attackable || u.invulnerable) continue;
      const d = source.distanceTo(u);
      if (d > range) continue;
      if (u.isBuilding && source.isTower) continue;
      let score = d;
      if (opts.tower) {
        if (!u.isHero) score -= 6;
        if (u.isCreep) score -= 3;
      }
      if (opts.heroesFirst && u.isHero) score -= 4;
      if (u.hasStatus?.('cyclone')) continue;
      if (score < bestScore) { bestScore = score; best = u; }
    }
    return best;
  }

  unitsNear(x, z, radius, team, exclude = null) {
    const out = [];
    const r2 = radius * radius;
    for (const u of this.units) {
      if (!u.alive || u.team === team || u.isBuilding || u.invulnerable) continue;
      if (u === exclude) continue;
      if (u.hasStatus?.('cyclone')) continue;
      const dx = u.x - x, dz = u.z - z;
      if (dx * dx + dz * dz <= r2 + (u.radius || 0) ** 2) out.push(u);
    }
    return out;
  }

  pickUnit(x, z, team = null, radius = 2.0) {
    let best = null, bd = radius * radius;
    for (const u of this.units) {
      if (!u.alive || !u.attackable) continue;
      if (team && u.team !== team) continue;
      if (u.invisible) continue;
      const dx = u.x - x, dz = u.z - z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }

  laneTarget(unit, dir) {
    const laneId = unit.lane || 'mid';
    const lane = LANES[laneId];
    if (!lane) return null;
    const samples = lane.samples;
    let idx = unit._laneIdx ?? 0;
    if (!Number.isFinite(idx) || idx < 0) idx = 0;
    let best = idx, bd = Infinity;
    const from = Math.max(0, idx - 14), to = Math.min(samples.length - 1, idx + 14);
    for (let i = from; i <= to; i++) {
      const s = samples[i];
      const d = (s.x - unit.x) ** 2 + (s.z - unit.z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    if (bd > 100) {
      bd = Infinity;
      for (let i = 0; i < samples.length; i += 2) {
        const s = samples[i];
        const d = (s.x - unit.x) ** 2 + (s.z - unit.z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    }
    unit._laneIdx = best;
    const baseD = samples[best].d;
    const len = lane.length;
    let d = baseD + (dir >= 0 ? 1 : -1) * 8;
    if (d >= len - 1) {
      const enemyBase = unit.team === 'radiant' ? DIRE_BASE : RADIANT_BASE;
      return { x: enemyBase.x, z: enemyBase.z };
    }
    if (d <= 1) {
      const ownBase = unit.team === 'radiant' ? RADIANT_BASE : DIRE_BASE;
      return { x: ownBase.x, z: ownBase.z };
    }
    d = clamp(d, 1, len - 1);
    return lanePoint(laneId, d);
  }

  togglePause(force = null) {
    const next = force == null ? !this.paused : force;
    if (this.state === 'ended') return false;
    this.paused = next;
    this.ui?.setPaused?.(next);
    return next;
  }

  resume() {
    this.paused = false;
    this.ui?.setPaused?.(false);
  }

  sendChat(text) {
    const msg = (text || '').trim();
    if (!msg) return;
    if (msg.startsWith('/')) {
      const cmd = msg.slice(1).toLowerCase();
      if (cmd === 'pause') { this.togglePause(true); return; }
      if (cmd === 'resume') { this.resume(); return; }
      if (cmd === 'ff' || cmd === 'forfeit') {
        this.endMatch(this.enemyTeam, 'forfeit');
        return;
      }
      this.ui?.toast?.('Неизвестная команда', 'warn');
      return;
    }
    this.chatLog.push({ from: this.playerName, team: this.playerTeam, text: msg, at: this.time });
    this.chatLog = this.chatLog.slice(-60);
    this.ui?.pushChat?.(this.chatLog[this.chatLog.length - 1]);
    // союзники иногда отвечают
    if (Math.random() < 0.28) {
      const ally = this.heroes.find(h => h.isBot && h.team === this.playerTeam);
      if (ally) {
        const replies = ['Принято.', 'Идём на мид!', 'Нужны варды.', 'Не забудь про руны.', 'Соберёмся на бой.', 'Осторожно, ганк!'];
        setTimeout(() => {
          if (this.state !== 'playing') return;
          const reply = { from: ally.def.name, team: this.playerTeam, text: replies[Math.floor(Math.random() * replies.length)], at: this.time };
          this.chatLog.push(reply);
          this.ui?.pushChat?.(reply);
        }, 900 + Math.random() * 1400);
      }
    }
  }

  leaveMatch() {
    if (this.state !== 'ended' && this.playerHero?.alive && this.time > 30) {
      // выход без завершения матча не сохраняем
    }
    this.onExit?.();
  }

  dispose() {
    try { this.input?.dispose?.(); } catch (e) { /* noop */ }
    this.projectiles?.clear();
    this.effects?.clear();
    this.units = [];
    this.heroes = [];
    this.callbacks = [];
  }
}

function laneName(lane) {
  return { top: 'верхняя', mid: 'средняя', bottom: 'нижняя' }[lane] || lane;
}
