// Искусственный интеллект героев: линии, фарм, бой, отступление, покупки.
import { castAbility, canCast } from './abilities.js';
import { useItem, canUseItem } from './items.js';
import { ITEM_BY_ID } from '../data/items.js';
import { LANES, lanePoint } from '../map/terrain.js';
import { recommendBuild } from './shop.js';
import { clamp, rand, dist2 } from '../core/utils.js';

const DIFFICULTY = {
  easy: { think: 0.75, ability: 0.3, lastHit: 0.55, retreat: 0.28, aggression: 0.6, item: 0.25 },
  normal: { think: 0.42, ability: 0.55, lastHit: 0.75, retreat: 0.36, aggression: 0.85, item: 0.55 },
  hard: { think: 0.26, ability: 0.8, lastHit: 0.9, retreat: 0.44, aggression: 0.98, item: 0.8 },
  nightmare: { think: 0.16, ability: 0.97, lastHit: 1, retreat: 0.52, aggression: 1.05, item: 0.95 },
};

const HEAL_KINDS = new Set(['tango', 'heal_over_time', 'heal', 'bottle', 'magic_stick', 'cheese']);
const MANA_KINDS = new Set(['mana_over_time', 'restore_mana', 'team_heal_mana', 'hp_to_mana']);
const DEF_KINDS = new Set(['immunity', 'reflect', 'team_shield', 'team_shield_magic', 'shield_dispel', 'shield', 'lifesteal_burst', 'phase', 'invis', 'cyclone_self', 'cyclone']);
const OFFENSE_KINDS = new Set(['slow_target', 'stun', 'nullify', 'silence_amp', 'nuke_slow', 'nuke', 'silence', 'hex', 'root', 'mana_burn', 'armor_break', 'urn', 'vessel']);
const ESCAPE_KINDS = new Set(['blink', 'force', 'cyclone_self', 'invis']);

export class AIController {
  constructor(game) {
    this.game = game;
    this.diff = DIFFICULTY[game.difficulty] || DIFFICULTY.normal;
    this.tracks = new Map();
  }

  update(dt) {
    const g = this.game;
    for (const h of g.heroes) {
      if (!h.alive) continue;
      const prev = this.tracks.get(h.id);
      if (prev) {
        const dt2 = Math.max(0.03, g.time - prev.t);
        h.aiVx = (h.x - prev.x) / dt2;
        h.aiVz = (h.z - prev.z) / dt2;
      } else {
        h.aiVx = 0; h.aiVz = 0;
      }
      this.tracks.set(h.id, { x: h.x, z: h.z, t: g.time });
      if (!h.isBot) continue;
      h.botTimer = (h.botTimer || 0) - dt;
      if (h.botTimer > 0) continue;
      h.botTimer = this.diff.think * (0.75 + Math.random() * 0.5);
      try {
        this.think(h);
      } catch (e) {
        if (!this._warned) { console.warn('AI error', e); this._warned = true; }
      }
    }
  }

  assignLanes(heroes) {
    for (const team of ['radiant', 'dire']) {
      const list = heroes.filter(h => h.team === team);
      if (!list.length) continue;
      const safe = team === 'radiant' ? 'bottom' : 'top';
      const off = team === 'radiant' ? 'top' : 'bottom';
      const roles = h => h.heroDef?.roles || [];
      const mid = list.find(h => roles(h).includes('Midlaner')) || list[1] || list[0];
      let carry = list.find(h => h !== mid && roles(h).includes('Carry'));
      if (!carry) carry = list.find(h => h !== mid) || list[0];
      const offlane = list.find(h => h !== mid && h !== carry && roles(h).includes('Offlaner')) || list.find(h => h !== mid && h !== carry);
      const supports = list.filter(h => h !== mid && h !== carry && h !== offlane);
      mid.botLane = 'mid';
      mid.botRole = 'mid';
      carry.botLane = safe;
      carry.botRole = 'carry';
      if (offlane) {
        offlane.botLane = off;
        offlane.botRole = roles(offlane).includes('Offlaner') ? 'offlane' : 'support';
      }
      supports.forEach((h, i) => {
        h.botLane = i === 0 ? safe : off;
        h.botRole = 'support';
      });
      for (const h of list) {
        h.botLane = h.botLane || safe;
        h.botRole = h.botRole || 'support';
        h.botBuild = recommendBuild(h);
      }
    }
  }

  think(hero) {
    const g = this.game;
    const hpPct = hero.hp / Math.max(1, hero.maxHp);
    const manaPct = hero.mana / Math.max(1, hero.maxMana);
    if (hero.channel) return;
    const fountain = hero.team === 'radiant' ? { x: -70, z: 70 } : { x: 70, z: -70 };
    const distFountain = Math.hypot(hero.x - fountain.x, hero.z - fountain.z);

    if (distFountain < 22) {
      if (hero.alive) this.autoBuy(hero);
      if (hpPct < 0.92 || manaPct < 0.65) {
        if (distFountain > 4) hero.moveTo(fountain.x + rand(-2, 2), fountain.z + rand(-2, 2));
        else hero.stop();
        return;
      }
    }

    this.selfSustain(hero, hpPct, manaPct);

    const enemies = this.visibleEnemies(hero, 15).filter(u => u.isHero);
    const nearestEnemy = enemies.sort((a, b) => {
      const da = hero.distanceTo(a), db = hero.distanceTo(b);
      return (a.hp / a.maxHp) * 10 + da * 0.1 - ((b.hp / b.maxHp) * 10 + db * 0.1);
    })[0];

    const retreating = hpPct < this.diff.retreat || (hpPct < this.diff.retreat + 0.18 && nearestEnemy && nearestEnemy.distanceTo(hero) < 8) || (manaPct < 0.05 && hpPct < 0.5);
    if (retreating && distFountain > 6) {
      this.retreat(hero, nearestEnemy);
      return;
    }

    // Не лезем под вражеский фонтан: лазер убивает за пару секунд.
    const enemyFountain = hero.team === 'radiant' ? { x: 70, z: -70 } : { x: -70, z: 70 };
    if (dist2(hero.x, hero.z, enemyFountain.x, enemyFountain.z) < 13 * 13) {
      const anchor = this.laneAnchor(hero);
      hero.moveTo(anchor.x, anchor.z);
      return;
    }

    if (nearestEnemy && this.shouldEngage(hero, nearestEnemy, enemies)) {
      this.fight(hero, nearestEnemy);
      return;
    }

    const teamFight = this.findTeamFight(hero);
    if (teamFight) { this.fight(hero, teamFight); return; }

    this.farm(hero);
  }

  visibleEnemies(hero, range) {
    const g = this.game;
    const out = [];
    for (const u of g.units) {
      if (!u.alive || u.team === hero.team || u.team === 'neutral') continue;
      if (!u.isHero && !u.isSummon) continue;
      if (hero.distanceTo(u) > range) continue;
      if (g.canSee && !g.canSee(u, hero.team)) continue;
      out.push(u);
    }
    return out;
  }

  shouldEngage(hero, enemy, enemies) {
    const g = this.game;
    const hpPct = hero.hp / hero.maxHp;
    const ehp = enemy.hp / enemy.maxHp;
    if (ehp < 0.3) return true;
    if (g.isUnderEnemyTower && g.isUnderEnemyTower(enemy.x, enemy.z, hero.team) && !this.hasAlliedCreepNear(enemy.x, enemy.z, hero.team, 10)) return false;
    const allies = g.units.filter(u => u.alive && u.isHero && u.team === hero.team && u !== hero && Math.hypot(u.x - hero.x, u.z - hero.z) < 13);
    if (enemies.length >= 2 && allies.length === 0) return false;
    if (hpPct < 0.45 && ehp > 0.5) return false;
    if (allies.length >= 1 && hpPct > 0.5) return true;
    if (hpPct > 0.62 && enemy.distanceTo(hero) < hero.currentAttackRange + 2) return true;
    return Math.random() < this.diff.aggression * 0.5 && hpPct > 0.68;
  }

  fight(hero, enemy) {
    const g = this.game;
    if (!enemy || !enemy.alive) { this.farm(hero); return; }
    const ehp = enemy.hp / enemy.maxHp;
    if (g.isUnderEnemyTower && g.isUnderEnemyTower(enemy.x, enemy.z, hero.team)
      && !this.hasAlliedCreepNear(enemy.x, enemy.z, hero.team, 10) && ehp > 0.25) {
      const anchor = this.laneAnchor(hero);
      hero.moveTo(anchor.x, anchor.z);
      return;
    }
    this.useOffenseAbilities(hero, enemy);
    this.useSupportAbilities(hero, enemy);
    this.tryItems(hero, enemy, 'fight');
    const dist = hero.distanceTo(enemy);
    if (dist <= hero.currentAttackRange + 0.5) hero.attackOrder(enemy);
    else if (dist < 15) hero.attackOrder(enemy);
    else hero.moveTo(enemy.x, enemy.z, { attackMove: true });
  }

  farm(hero) {
    const g = this.game;
    const lane = hero.botLane || 'mid';
    const anchor = this.laneAnchor(hero);
    const dAnchor = Math.hypot(hero.x - anchor.x, hero.z - anchor.z);
    if (dAnchor > 20) {
      hero.moveTo(anchor.x, anchor.z, { attackMove: true });
      this.useSupportAbilities(hero, null, true);
      return;
    }
    const enemyCreeps = g.units.filter(u => u.alive && u.isCreep && u.team !== hero.team && u.lane === lane);
    enemyCreeps.sort((a, b) => a.hp - b.hp);
    const target = enemyCreeps.find(c => hero.distanceTo(c) < 14) || null;
    if (target) {
      const d = hero.distanceTo(target);
      const lethal = target.hp <= hero.currentDamage * 1.15 + 8;
      if (d <= hero.currentAttackRange + 0.2) {
        if (lethal || target.hp / target.maxHp < 0.34 || this.diff.lastHit > Math.random()) {
          hero.attackOrder(target);
          this.useFarmAbilities(hero, target);
        } else if (dAnchor > 7) {
          hero.moveTo(anchor.x, anchor.z);
        }
      } else if (d < 12) {
        hero.attackOrder(target);
        this.useFarmAbilities(hero, target);
      } else {
        hero.moveTo(anchor.x, anchor.z, { attackMove: true });
      }
      this.useSupportAbilities(hero, null, true);
      return;
    }
    // башни / казармы / древний
    const push = this.pushTarget(hero);
    if (push) {
      const ownCreepsNear = this.hasAlliedCreepNear(push.x, push.z, hero.team, 22);
      const dPush = Math.hypot(hero.x - push.x, hero.z - push.z);
      if (ownCreepsNear || push.isAncient || (hero.hp / hero.maxHp > 0.65 && dPush < 16)) {
        if (dPush <= hero.currentAttackRange + 2.5) hero.attackOrder(push);
        else hero.moveTo(push.x, push.z, { attackMove: true });
        this.useSupportAbilities(hero, null, true);
        return;
      }
    }
    hero.moveTo(anchor.x, anchor.z, { attackMove: true });
    this.useSupportAbilities(hero, null, true);
  }

  retreat(hero, enemy) {
    const g = this.game;
    const fountain = hero.team === 'radiant' ? { x: -70, z: 70 } : { x: 70, z: -70 };
    this.useEscapeAbilities(hero, enemy, fountain);
    this.tryItems(hero, enemy, 'retreat');
    if (enemy) this.useDefensiveAbility(hero, enemy);
    const dist = Math.hypot(hero.x - fountain.x, hero.z - fountain.z);
    const tp = hero.inventory.find(it => it.id === 'tp_scroll' || it.id === 'boots_travel');
    if (tp && dist > 34 && hero.inventory.includes(tp)) {
      if (useItem(g, hero, tp, {})) return;
    }
    if (!hero.order || hero.order.type !== 'move') hero.moveTo(fountain.x, fountain.z);
  }

  autoBuy(hero) {
    const g = this.game;
    if (!g.shop || !g.shop.isNearShop(hero)) return;
    const build = hero.botBuild || recommendBuild(hero);
    // телепорт
    if (!hero.findItem('tp_scroll') && hero.inventory.length < 6 && hero.gold >= 95) {
      g.shop.buy(hero, 'tp_scroll', { force: true, silent: true });
    }
    for (const id of build) {
      const def = ITEM_BY_ID[id];
      if (!def) continue;
      if (hero.inventory.some(it => it.id === id)) continue;
      if (hero.gold < def.cost) break;
      if (hero.inventory.length >= 6) {
        const sellable = hero.inventory
          .filter(it => !build.includes(it.id) && !ITEM_BY_ID[it.id]?.consumable)
          .sort((a, b) => (ITEM_BY_ID[a.id]?.cost || 0) - (ITEM_BY_ID[b.id]?.cost || 0))[0];
        if (sellable) g.shop.sell(hero, sellable, { silent: true });
        else break;
      }
      if (g.shop.buy(hero, id, { force: true, silent: true })) break;
    }
    // расходники в слот
    if (hero.inventory.length < 6) {
      if (!hero.findItem('tango') && !hero.findItem('potion') && hero.gold > 100 && Math.random() < this.diff.item) {
        g.shop.buy(hero, 'tango', { force: true, silent: true });
      }
    }
  }

  selfSustain(hero, hpPct, manaPct) {
    const g = this.game;
    if (hpPct > 0.8 && manaPct > 0.5) return;
    for (const inst of [...hero.inventory]) {
      const def = ITEM_BY_ID[inst.id];
      if (!def?.active) continue;
      const k = def.active.kind;
      const wantHp = hpPct < 0.8 && HEAL_KINDS.has(k) && k !== 'cheese';
      const wantMana = manaPct < 0.5 && MANA_KINDS.has(k) && k !== 'hp_to_mana' && k !== 'team_heal_mana';
      if (!wantHp && !wantMana) continue;
      if (canUseItem(g, hero, inst, {}).ok) {
        if (useItem(g, hero, inst, {})) return;
      }
    }
  }

  tryItems(hero, enemy, mode) {
    const g = this.game;
    const hpPct = hero.hp / hero.maxHp;
    const enemiesNear = this.visibleEnemies(hero, 11);
    const inFight = mode === 'fight' || (enemiesNear.length > 0 && mode !== 'retreat');
    for (const inst of [...hero.inventory]) {
      const def = ITEM_BY_ID[inst.id];
      if (!def?.active) continue;
      const k = def.active.kind;
      if (mode === 'sustain') {
        if (!HEAL_KINDS.has(k) && !MANA_KINDS.has(k)) continue;
      } else if (mode === 'retreat') {
        if (!ESCAPE_KINDS.has(k) && !HEAL_KINDS.has(k) && !DEF_KINDS.has(k) && k !== 'tp') continue;
      } else {
        if ((HEAL_KINDS.has(k) || MANA_KINDS.has(k)) && hpPct > 0.45) continue;
        const offensive = OFFENSE_KINDS.has(k);
        const defensive = DEF_KINDS.has(k);
        const team = k.startsWith('team_') || k === 'drums' || k === 'mekansm';
        if (!offensive && !defensive && !team && !['gold', 'summon', 'refresher', 'midas'].includes(k)) continue;
        if (offensive && !enemy) continue;
        if (!inFight && !['gold', 'summon', 'midas'].includes(k)) continue;
      }
      const info = {};
      const targetMode = def.active.target;
      if (targetMode === 'unit') {
        const t = enemy && enemy.alive ? enemy : this.visibleEnemies(hero, def.active.range || 6)[0];
        if (!t) continue;
        info.unit = t;
      } else if (targetMode === 'ally') {
        const t = this.lowestAlly(hero, def.active.range || 9);
        if (t) info.unit = t;
      } else if (targetMode === 'point') {
        if (k === 'blink' && mode === 'retreat') {
          const fountain = hero.team === 'radiant' ? { x: -70, z: 70 } : { x: 70, z: -70 };
          const a = Math.atan2(fountain.x - hero.x, fountain.z - hero.z);
          info.x = hero.x + Math.sin(a) * (def.active.range || 9);
          info.z = hero.z + Math.cos(a) * (def.active.range || 9);
        } else if (enemy) {
          info.x = enemy.x; info.z = enemy.z;
        } else if (k === 'ward') {
          info.x = hero.x + rand(-4, 4); info.z = hero.z + rand(-4, 4);
        } else continue;
      }
      if (Math.random() > this.diff.item) continue;
      if (canUseItem(g, hero, inst, info).ok) {
        if (useItem(g, hero, inst, info)) return;
      }
    }
  }

  useOffenseAbilities(hero, enemy) {
    const g = this.game;
    if (!enemy || !enemy.alive) return;
    if (enemy.isMagicImmune && enemy.hasStatus('immunity')) return;
    const dist = hero.distanceTo(enemy);
    for (let i = 0; i < 4; i++) {
      const ab = hero.def.abilities[i];
      if (!ab || ab.kind === 'passive') continue;
      if (['heal', 'shield', 'buff', 'summon'].includes(ab.kind)) continue;
      if (ab.kind === 'blink') {
        if (dist < 12 && dist > 4 && Math.random() < this.diff.ability) {
          const info = { x: enemy.x, z: enemy.z };
          if (canCast(g, hero, i, info).ok) castAbility(g, hero, i, info);
        }
        continue;
      }
      if (ab.target === 'unit' && dist > (ab.range || 6) + 0.5) continue;
      if (ab.ult && enemy.hp / enemy.maxHp > 0.6 && Math.random() < 0.55) continue;
      if (hero.mana < (Array.isArray(ab.mana) ? ab.mana[hero.abilityLevels[i] - 1] : ab.mana) + 30) continue;
      if (Math.random() > this.diff.ability) continue;
      const delay = ab.delay || (ab.kind === 'meteor' ? 0.9 : 0.25);
      const px = enemy.x + (enemy.aiVx || 0) * delay * 0.7;
      const pz = enemy.z + (enemy.aiVz || 0) * delay * 0.7;
      const info = { unit: enemy, x: px, z: pz };
      if (!canCast(g, hero, i, info).ok) continue;
      if (ab.kind === 'nuke' && (ab.radius || 0) === 0 && ab.target === 'unit') {
        if (castAbility(g, hero, i, { unit: enemy })) return;
      } else {
        if (castAbility(g, hero, i, info)) return;
      }
    }
  }

  useFarmAbilities(hero, target) {
    const g = this.game;
    const cluster = g.units.filter(u => u.alive && u.team !== hero.team && !u.isBuilding && Math.hypot(u.x - target.x, u.z - target.z) < 5).length;
    for (let i = 0; i < 4; i++) {
      const ab = hero.def.abilities[i];
      if (!ab || ab.kind === 'passive' || ['heal', 'shield', 'buff', 'summon', 'blink'].includes(ab.kind)) continue;
      if (ab.ult && Math.random() < 0.8) continue;
      if (hero.mana < hero.maxMana * 0.55) continue;
      if (cluster < 3 && Math.random() > 0.25) continue;
      if (Math.random() > this.diff.ability) continue;
      const info = { unit: target, x: target.x, z: target.z };
      if (!canCast(g, hero, i, info).ok) continue;
      if (castAbility(g, hero, i, info)) return;
    }
  }

  useSupportAbilities(hero, enemy, pushing = false) {
    const g = this.game;
    for (let i = 0; i < 4; i++) {
      const ab = hero.def.abilities[i];
      if (!ab || ab.kind === 'passive') continue;
      if (!['heal', 'shield', 'buff', 'summon'].includes(ab.kind)) continue;
      if (Math.random() > this.diff.ability) continue;
      const info = {};
      if (ab.kind === 'heal') {
        const t = this.lowestAlly(hero, ab.global ? 999 : (ab.range || 8) + 2);
        if (!t) continue;
        const tp = t.hp / t.maxHp;
        if (tp > 0.75 && !enemy) continue;
        if (ab.target === 'unit' || ab.target === 'ally') info.unit = t;
      } else if (ab.kind === 'shield') {
        const t = this.lowestAlly(hero, ab.range || 9);
        if (t) info.unit = t;
      } else if (ab.kind === 'buff') {
        if (!enemy && !pushing) continue;
      } else if (ab.kind === 'summon') {
        if (!enemy && !pushing) continue;
        if (!enemy && hero.hp / hero.maxHp < 0.5) continue;
      }
      if (hero.mana < hero.maxMana * 0.3) continue;
      if (!canCast(g, hero, i, info).ok) continue;
      if (castAbility(g, hero, i, info)) return;
    }
  }

  useDefensiveAbility(hero, enemy) {
    const g = this.game;
    for (let i = 0; i < 4; i++) {
      const ab = hero.def.abilities[i];
      if (!ab || ab.kind === 'passive') continue;
      if (!['shield', 'heal', 'buff'].includes(ab.kind)) continue;
      if (hero.mana < hero.maxMana * 0.15) continue;
      const info = { unit: hero };
      if (canCast(g, hero, i, info).ok) castAbility(g, hero, i, info);
    }
  }

  useEscapeAbilities(hero, enemy, fountain) {
    const g = this.game;
    for (let i = 0; i < 4; i++) {
      const ab = hero.def.abilities[i];
      if (!ab || ab.kind === 'passive') continue;
      if (!['blink', 'buff', 'shield', 'heal'].includes(ab.kind)) continue;
      if (hero.mana < hero.maxMana * 0.1) continue;
      if (ab.kind === 'blink') {
        const a = Math.atan2(fountain.x - hero.x, fountain.z - hero.z);
        const info = { x: hero.x + Math.sin(a) * (ab.range || 8), z: hero.z + Math.cos(a) * (ab.range || 8) };
        if (canCast(g, hero, i, info).ok) { castAbility(g, hero, i, info); return; }
      } else {
        const info = { unit: hero };
        if (canCast(g, hero, i, info).ok) { castAbility(g, hero, i, info); return; }
      }
    }
  }

  lowestAlly(hero, range) {
    const g = this.game;
    let best = null, bestScore = Infinity;
    for (const u of g.units) {
      if (!u.alive || u.team !== hero.team || !u.isHero) continue;
      if (Math.hypot(u.x - hero.x, u.z - hero.z) > range) continue;
      const pct = u.hp / Math.max(1, u.maxHp);
      const score = pct + (u === hero ? 0.04 : 0);
      if (score < bestScore && pct < 0.9) { bestScore = score; best = u; }
    }
    return best;
  }

  laneAnchor(hero) {
    const lane = hero.botLane || 'mid';
    const len = LANES[lane].length;
    const ownCreeps = this.game.units.filter(u => u.alive && u.isCreep && u.team === hero.team && u.lane === lane);
    if (ownCreeps.length) {
      let front = hero.team === 'radiant' ? -Infinity : Infinity;
      for (const c of ownCreeps) {
        const d = this.laneProject(lane, c.x, c.z);
        front = hero.team === 'radiant' ? Math.max(front, d) : Math.min(front, d);
      }
      const d = clamp(front + (hero.team === 'radiant' ? -6 : 6), 3, len - 3);
      return lanePoint(lane, d);
    }
    const ownTowers = this.game.spawner.buildings.filter(u => u.buildingType === 'tower' && u.team === hero.team && u.lane === lane && u.alive);
    let d;
    if (ownTowers.length) {
      const dists = ownTowers.map(t => t.laneDist ?? len / 2);
      d = hero.team === 'radiant' ? Math.max(...dists) : Math.min(...dists);
      d += hero.team === 'radiant' ? -4 : 4;
    } else {
      d = hero.team === 'radiant' ? 22 : len - 22;
    }
    return lanePoint(lane, clamp(d, 3, len - 3));
  }

  laneProject(lane, x, z) {
    const samples = LANES[lane].samples;
    let bi = 0, bd = Infinity;
    for (let i = 0; i < samples.length; i += 2) {
      const s = samples[i];
      const d = (s.x - x) ** 2 + (s.z - z) ** 2;
      if (d < bd) { bd = d; bi = i; }
    }
    return samples[bi].d;
  }

  pushTarget(hero) {
    const g = this.game;
    const lane = hero.botLane || 'mid';
    const enemyTeam = hero.team === 'radiant' ? 'dire' : 'radiant';
    const buildings = g.spawner.buildings;
    const towers = buildings
      .filter(u => u.buildingType === 'tower' && u.team === enemyTeam && u.lane === lane && u.alive && !u.invulnerable)
      .sort((a, b) => (a.tier || 0) - (b.tier || 0));
    if (towers.length) return towers[0];
    // После третьей башни — казармы этой линии.
    const barracks = buildings
      .filter(u => u.buildingType === 'barracks' && u.team === enemyTeam && u.lane === lane && u.alive && !u.invulnerable);
    if (barracks.length) return barracks[0];
    // Когда линия сломана — древний.
    const ancient = buildings.find(u => u.buildingType === 'ancient' && u.team === enemyTeam && u.alive && !u.invulnerable);
    if (ancient) return ancient;
    // Базовые башни — последняя цель, пока древний защищён.
    const baseTowers = buildings
      .filter(u => u.buildingType === 'tower' && u.team === enemyTeam && u.lane === 'base' && u.alive && !u.invulnerable)
      .sort((a, b) => (a.tier || 0) - (b.tier || 0));
    return baseTowers[0] || null;
  }

  hasAlliedCreepNear(x, z, team, radius) {
    return this.game.units.some(u => u.alive && u.isCreep && u.team === team && Math.hypot(u.x - x, u.z - z) < radius);
  }

  findTeamFight(hero) {
    const g = this.game;
    const enemyFountain = hero.team === 'radiant' ? { x: 70, z: -70 } : { x: -70, z: 70 };
    let best = null, bestD = 24;
    for (const e of g.units) {
      if (!e.alive || !e.isHero || e.team === hero.team) continue;
      if (g.canSee && !g.canSee(e, hero.team)) continue;
      const d = Math.hypot(e.x - hero.x, e.z - hero.z);
      if (d > bestD) continue;
      if (dist2(e.x, e.z, enemyFountain.x, enemyFountain.z) < 16 * 16) continue;
      const allyNear = g.units.some(u => u.alive && u.isHero && u.team === hero.team && u !== hero && Math.hypot(u.x - e.x, u.z - e.z) < 11);
      if (allyNear) { bestD = d; best = e; }
    }
    return best;
  }
}
