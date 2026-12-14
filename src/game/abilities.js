// Исполнитель способностей: все виды из DSL героев.
import * as THREE from 'three';
import { av, clamp, dist2, rand, TAU } from '../core/utils.js';
import { ITEM_BY_ID } from '../data/items.js';
import { triggerHeroAnim } from '../engine/heroModel.js';

function fail(reason) { return { ok: false, reason }; }

export function abilityLevel(hero, i) { return hero.abilityLevels[i] || 0; }

export function canCast(game, hero, i, info) {
  const ab = hero.def.abilities[i];
  if (!hero.alive) return fail('Герой мёртв');
  if (!ab) return fail('Нет способности');
  const lvl = hero.abilityLevels[i];
  if (lvl <= 0) return fail('Способность не изучена');
  if (ab.kind === 'passive') return fail('Пассивная способность');
  if (hero.isStunned) return fail('Оглушение');
  if (hero.isSilenced) return fail('Немота');
  if (hero.abilityCooldowns[i] > 0) return fail('Перезарядка');
  const mana = av(ab.mana, lvl);
  if (hero.mana < mana) return fail('Не хватает маны');
  if (ab.target === 'unit' && !info?.unit) return fail('Нужна цель');
  if (ab.target === 'ally') {
    const t = info?.unit;
    if (t && t.team !== hero.team) return fail('Нужен союзник');
  }
  if (ab.target === 'point' && info?.unit) {
    // допустимо
  }
  return { ok: true, level: lvl };
}

export function castAbility(game, hero, i, info = {}) {
  const check = canCast(game, hero, i, info);
  if (!check.ok) {
    if (hero.playerControlled) game.ui?.toast(check.reason, 'warn');
    return false;
  }
  const ab = hero.def.abilities[i];
  const lvl = check.level;
  const color = ab.color || '#e8c47a';
  const isPoint = ab.target === 'point';
  let point = { x: hero.x, z: hero.z };
  const targetUnit = info.unit && info.unit.alive ? info.unit : null;

  if (isPoint) {
    if (info.unit) {
      point = { x: info.unit.x, z: info.unit.z };
    } else if (info.x != null) {
      point = { x: info.x, z: info.z };
    }
    if (!ab.global && !info.unit) {
      const d = Math.hypot(point.x - hero.x, point.z - hero.z);
      const maxR = ab.range || 8;
      if (d > maxR) {
        const k = maxR / d;
        point = { x: hero.x + (point.x - hero.x) * k, z: hero.z + (point.z - hero.z) * k };
      }
    }
  } else if (targetUnit) {
    point = { x: targetUnit.x, z: targetUnit.z };
  }

  if (targetUnit && !ab.global) {
    const range = ab.range || 0;
    if (range > 0 && hero.distanceTo(targetUnit) > range + 1.2) {
      if (hero.playerControlled) game.ui?.toast('Цель слишком далеко', 'warn');
      return false;
    }
  }

  // Стоимость
  const mana = av(ab.mana, lvl);
  hero.mana -= mana;
  const cd = av(ab.cd, lvl) || 0;
  const cdr = 1 - (hero.cdr || 0);
  const ultCdr = ab.ult ? 1 - (hero.ultCdr || 0) : 1;
  hero.abilityCooldowns[i] = cd * cdr * ultCdr;
  hero.path = null;
  hero.order = null;
  hero.pendingAttack = null;
  if (hero.rig) triggerHeroAnim(hero.rig, 'cast');
  game.audio?.castSound(ab, { x: hero.x, z: hero.z });
  hero.faceToward(point.x, point.z, 0.4);
  hero.skillCasts = (hero.skillCasts || 0) + 1;

  const dmg = av(ab.dmg, lvl) * (1 + (hero.spellAmp || 0));
  const radius = ab.radius || 0;
  const spellColor = color;

  const castTime = ab.kind === 'global' ? 0.3 : 0.2;
  game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, color, { r0: 0.4, r1: 1.6, life: 0.45, opacity: 0.5 });

  switch (ab.kind) {
    case 'nuke': {
      if (!targetUnit) return refund();
      if (radius > 0) {
        const targets = enemiesNear(game, point.x, point.z, radius, hero.team);
        for (const t of targets) hitTarget(game, hero, t, ab, lvl, dmg, { color: spellColor });
        game.effects.ring({ x: point.x, y: point.y ?? game.map.heightAt(point.x, point.z) + 0.1, z: point.z }, color, { r0: 0.5, r1: radius, life: 0.6 });
      } else {
        hitTarget(game, hero, targetUnit, ab, lvl, dmg, { color: spellColor });
        game.effects.beam(hero.getChestPos(), targetUnit.getChestPos(), color, { life: 0.3, width: 0.22 });
      }
      game.effects.flash(targetUnit.getChestPos(), color, 2.4, 0.3);
      game.audio?.play('zap');
      break;
    }
    case 'projectile': {
      if (!targetUnit) return refund();
      game.projectiles.spawnHoming({
        source: hero, target: targetUnit, speed: ab.speed || 20,
        color, size: 0.24,
        onHit: (t) => {
          hitTarget(game, hero, t, ab, lvl, dmg, { color: spellColor });
          game.effects.flash(t.getChestPos(), color, 2.4, 0.35);
        },
      });
      break;
    }
    case 'skillshot': {
      const angle = Math.atan2(point.x - hero.x, point.z - hero.z);
      const length = ab.range || 9;
      if (ab.dash) {
        const dest = {
          x: hero.x + Math.sin(angle) * length,
          z: hero.z + Math.cos(angle) * length,
        };
        const safe = game.nav.nearestFree(dest.x, dest.z, 10) || { x: hero.x, z: hero.z };
        game.effects.beam(hero.getChestPos(), { x: safe.x, y: (game.map.heightAt(safe.x, safe.z)) + 1, z: safe.z }, color, { life: 0.4, width: 0.4 });
        game.effects.burst(hero.getChestPos(), color, 20, { speed: 5, size: 0.3, life: 0.5 });
        // урон по линии
        const width = ab.width || 2.2;
        for (const e of game.units) {
          if (!e.alive || e.team === hero.team || e.isBuilding) continue;
          const d = distToSegment(e.x, e.z, hero.x, hero.z, safe.x, safe.z);
          if (d < width + e.radius) hitTarget(game, hero, e, ab, lvl, dmg, { color: spellColor });
        }
        hero.x = safe.x;
        hero.z = safe.z;
        hero.y = game.map.heightAt(safe.x, safe.z);
        game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, color, { r0: 0.4, r1: 2.8, life: 0.6 });
        game.effects.shakeCamera(0.2);
      } else {
        game.projectiles.spawnLine({
          source: hero, x: hero.x, z: hero.z, angle, length,
          speed: ab.speed || 24, width: ab.width || 2.2, color,
          pierce: true,
          onHit: (t) => hitTarget(game, hero, t, ab, lvl, dmg, { color: spellColor }),
          onEnd: (p) => game.effects.ring({ x: p.x, y: game.map.heightAt(p.x, p.z) + 0.1, z: p.z }, color, { r0: 0.4, r1: 1.8, life: 0.4 }),
        });
      }
      game.audio?.play('whoosh');
      break;
    }
    case 'aoe': case 'trap': {
      const delay = ab.kind === 'trap' ? 0.55 : Math.min(0.45, ab.delay || 0.3);
      const pos = { x: point.x, z: point.z };
      game.effects.telegraph(pos, radius || 3.5, color, delay + 0.15);
      game.after(delay, () => {
        const targets = enemiesNear(game, pos.x, pos.z, radius || 3.5, hero.team);
        for (const t of targets) hitTarget(game, hero, t, ab, lvl, dmg, { color: spellColor });
        const y = game.map.heightAt(pos.x, pos.z);
        game.effects.ring({ x: pos.x, y: y + 0.12, z: pos.z }, color, { r0: 0.6, r1: (radius || 3.5) * 1.1, life: 0.7, opacity: 0.9 });
        game.effects.burst({ x: pos.x, y: y + 0.6, z: pos.z }, color, 26, { speed: 5, up: 5, size: 0.34, life: 0.8, spread: radius * 0.5 });
        game.effects.flash({ x: pos.x, y: y + 0.8, z: pos.z }, color, radius * 1.1, 0.4);
        game.effects.shakeCamera(0.25);
      });
      break;
    }
    case 'nova': {
      const targets = enemiesNear(game, hero.x, hero.z, radius || 5, hero.team);
      for (const t of targets) hitTarget(game, hero, t, ab, lvl, dmg, { color: spellColor });
      const y = hero.y;
      game.effects.ring({ x: hero.x, y: y + 0.12, z: hero.z }, color, { r0: 0.6, r1: radius || 5, life: 0.7 });
      game.effects.ring({ x: hero.x, y: y + 0.14, z: hero.z }, '#ffffff', { r0: 0.2, r1: (radius || 5) * 0.7, life: 0.45, opacity: 0.5 });
      game.effects.burst({ x: hero.x, y: y + 1, z: hero.z }, color, 34, { speed: 7, up: 4, size: 0.36, life: 0.7 });
      game.effects.flash({ x: hero.x, y: y + 1, z: hero.z }, color, (radius || 5) * 0.9, 0.4);
      game.effects.shakeCamera(0.18);
      break;
    }
    case 'meteor': {
      const pos = { x: point.x, z: point.z };
      const delay = Math.max(0.4, ab.delay || 1);
      game.effects.telegraph(pos, radius || 5, color, delay + 0.2);
      // падающая комета
      const meteorSteps = 6;
      for (let s = 0; s < meteorSteps; s++) {
        const t = (s / meteorSteps) * delay;
        game.after(t, () => {
          const k = s / meteorSteps;
          const y = game.map.heightAt(pos.x, pos.z) + 14 * (1 - k) + 0.5;
          game.effects.burst({ x: pos.x + rand(-1, 1), y, z: pos.z + rand(-1, 1) }, color, 6, {
            speed: 1.5, up: 0.4, size: 0.5 + k * 0.3, life: 0.4, gravity: 6,
          });
        });
      }
      game.after(delay, () => {
        const targets = enemiesNear(game, pos.x, pos.z, radius || 5, hero.team);
        for (const t of targets) hitTarget(game, hero, t, ab, lvl, dmg, { color: spellColor });
        const y = game.map.heightAt(pos.x, pos.z);
        game.effects.flash({ x: pos.x, y: y + 1, z: pos.z }, color, (radius || 5) * 1.5, 0.7);
        game.effects.ring({ x: pos.x, y: y + 0.1, z: pos.z }, color, { r0: 0.5, r1: (radius || 5) * 1.25, life: 0.9 });
        game.effects.burst({ x: pos.x, y: y + 0.5, z: pos.z }, color, 50, {
          speed: 9, up: 8, size: 0.5, life: 1.1, spread: (radius || 5) * 0.35,
          colors: [color, '#ffffff', '#ffd28a'],
        });
        game.effects.shakeCamera(0.6);
        game.audio?.play('meteor');
      });
      break;
    }
    case 'dot_area': {
      const dur = av(ab.duration, lvl) || 4;
      const areaRadius = radius || 4;
      const pos = { x: point.x, z: point.z };
      const area = {
        x: pos.x, z: pos.z, radius: areaRadius,
        until: game.time + dur, source: hero, team: hero.team,
        dps: av(ab.dmg, lvl), tick: 0, interval: 0.5,
        color: spellColor, effect: ab.effect, level: lvl, ability: ab,
        visualTick: 0,
      };
      game.areas.push(area);
      game.effects.telegraph(pos, areaRadius, color, Math.min(0.6, dur));
      const initial = enemiesNear(game, pos.x, pos.z, areaRadius, hero.team);
      for (const t of initial) game.combat.applyEffect(hero, t, ab.effect, lvl, { color, abilityId: ab.id });
      break;
    }
    case 'buff': {
      applyBuff(game, hero, ab, lvl, color);
      break;
    }
    case 'heal': {
      applyBuff(game, hero, ab, lvl, color);
      const targets = [];
      if (targetUnit && targetUnit.team === hero.team) targets.push(targetUnit);
      else if (ab.target === 'unit') {
        const t = nearestAlly(game, hero, ab.range || 8);
        if (t) targets.push(t);
      } else if (radius >= 50 || ab.global) {
        for (const u of game.units) if (u.alive && u.isHero && u.team === hero.team) targets.push(u);
      } else if (radius > 0) {
        for (const u of game.units) {
          if (!u.alive || u.team !== hero.team) continue;
          if (!u.isHero && !u.isSummon) continue;
          if (dist2(u.x, u.z, hero.x, hero.z) <= radius * radius) targets.push(u);
        }
      } else {
        targets.push(hero);
      }
      const amount = av(ab.heal, lvl);
      for (const t of targets) {
        game.combat.heal(hero, t, amount);
        game.combat.applyEffect(hero, t, ab.effect, lvl, { color, abilityId: ab.id });
        if (ab.effect?.shield) t.addShield(av(ab.effect.shield, lvl), av(ab.effect.buffDur, lvl) || 6);
      }
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#7affa0', { r0: 0.5, r1: Math.max(2.4, Math.min(radius, 12)), life: 0.8 });
      break;
    }
    case 'shield': {
      const t = targetUnit && targetUnit.team === hero.team ? targetUnit : nearestAlly(game, hero, ab.range || 9) || hero;
      t.addShield(av(ab.shield, lvl), av(ab.duration, lvl) || 5);
      game.combat.applyEffect(hero, t, ab.effect, lvl, { color, abilityId: ab.id });
      game.effects.flash(t.getChestPos(), '#a8e8ff', 2.2, 0.5);
      game.effects.ring({ x: t.x, y: t.y + 0.1, z: t.z }, '#a8e8ff', { r0: 0.5, r1: 2.2, life: 0.6 });
      break;
    }
    case 'blink': {
      let dest = { x: point.x, z: point.z };
      const maxR = ab.range || 8;
      const d = Math.hypot(dest.x - hero.x, dest.z - hero.z);
      if (d > maxR) {
        const k = maxR / d;
        dest = { x: hero.x + (dest.x - hero.x) * k, z: hero.z + (dest.z - hero.z) * k };
      }
      const safe = game.nav.nearestFree(dest.x, dest.z, 12);
      if (!safe) { refund(); break; }
      game.effects.burst(hero.getChestPos(), color, 18, { speed: 5.5, size: 0.3, life: 0.5 });
      game.effects.beam(hero.getChestPos(), { x: safe.x, y: game.map.heightAt(safe.x, safe.z) + 1, z: safe.z }, color, { life: 0.25, width: 0.18 });
      hero.x = safe.x;
      hero.z = safe.z;
      hero.y = game.map.heightAt(safe.x, safe.z);
      hero.path = null;
      game.effects.flash({ x: hero.x, y: hero.y + 1, z: hero.z }, color, 3, 0.4);
      game.effects.burst(hero.getChestPos(), color, 18, { speed: 4, size: 0.3, life: 0.5 });
      if (radius > 0 && dmg > 0) {
        const targets = enemiesNear(game, hero.x, hero.z, radius, hero.team);
        for (const t of targets) hitTarget(game, hero, t, ab, lvl, dmg, { color });
        game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, color, { r0: 0.4, r1: radius, life: 0.6 });
      }
      break;
    }
    case 'summon': {
      const count = av(ab.count, lvl) || 1;
      const dur = av(ab.duration, lvl) || 30;
      game.spawnSummons(hero, ab.summon, count, dur, { level: lvl, ability: ab });
      applyBuff(game, hero, ab, lvl, color);
      if (av(ab.heal, lvl) && radius > 0) {
        for (const u of game.units) {
          if (u.alive && u.team === hero.team && (u.isHero || u.isSummon) && dist2(u.x, u.z, hero.x, hero.z) <= radius * radius) {
            game.combat.heal(hero, u, av(ab.heal, lvl));
          }
        }
      }
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, color, { r0: 0.5, r1: 3, life: 0.7 });
      game.effects.flash({ x: hero.x, y: hero.y + 1, z: hero.z }, color, 3, 0.5);
      break;
    }
    case 'global': {
      break;
    }
    case 'execute': {
      if (!targetUnit) return refund();
      const pct = ab.effect?.executePct || 0.25;
      let amount = dmg;
      if (targetUnit.hp / targetUnit.maxHp <= pct + 0.1) amount += targetUnit.maxHp * pct;
      const dealt = hitTarget(game, hero, targetUnit, ab, lvl, amount, { color });
      if (targetUnit.alive && targetUnit.hp / targetUnit.maxHp <= pct) {
        game.effects.text(targetUnit.getHeadPos(), 'КАЗНЬ', 'crit', { big: true, life: 1.4 });
        game.killUnit(targetUnit, hero, { ability: true });
      }
      game.effects.flash(targetUnit.getChestPos(), color, 4, 0.55);
      game.effects.shakeCamera(0.3);
      break;
    }
    case 'chain': {
      if (!targetUnit) return refund();
      let current = targetUnit;
      const jumps = av(ab.count, lvl) || 3;
      const hit = new Set();
      for (let j = 0; j < jumps; j++) {
        if (!current) break;
        hit.add(current.id);
        game.effects.lightning(hero.getChestPos(), current.getChestPos(), color, { life: 0.25, jitter: 0.8 });
        hitTarget(game, hero, current, ab, lvl, dmg, { color });
        current = game.findEnemyNear(current, 7, { exclude: hit, team: hero.team });
      }
      game.audio?.play('lightning');
      break;
    }
    case 'passive':
      return refund();
    default:
      return refund();
  }

  function refund() {
    hero.mana += mana;
    hero.abilityCooldowns[i] = 0;
    return false;
  }
  return true;
}

function hitTarget(game, hero, target, ab, lvl, amount, opts = {}) {
  if (!target || !target.alive) return 0;
  const dealt = game.combat.damage(hero, target, amount, ab.damageType || 'magic', {
    ability: true,
    color: opts.color,
    randomPct: ab.effect?.randomPct,
  });
  // эффекты применяются, даже если урон заблокирован (кроме иммунитета)
  if (dealt > 0 || !target.isMagicImmune) {
    game.combat.applyEffect(hero, target, ab.effect, lvl, {
      dealt, color: opts.color, abilityId: ab.id,
    });
  }
  return dealt;
}

function applyBuff(game, hero, ab, lvl, color) {
  const now = game.time;
  if (ab.shield) {
    hero.addShield(av(ab.shield, lvl), av(ab.duration, lvl) || 5);
    game.effects.flash(hero.getChestPos(), '#a8e8ff', 2, 0.5);
  }
  if (ab.buff) {
    hero.addBuff({
      name: ab.id,
      stats: ab.buff,
      until: now + (av(ab.buffDur, lvl) || 5),
      source: hero,
    });
  }
  if (ab.effect?.buff) {
    hero.addBuff({
      name: ab.id + '_e',
      stats: ab.effect.buff,
      until: now + (av(ab.effect.buffDur, lvl) || 5),
      source: hero,
    });
  }
  if (ab.effect?.dispel) hero.purgeDebuffs();
  game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, color, { r0: 0.5, r1: 2.4, life: 0.55 });
  game.effects.flash(hero.getChestPos(), color, 1.8, 0.4);
  if (ab.buff?.invis) game.effects.text(hero.getHeadPos(), 'невидимость', 'shield', { size: 0.4 });
}

export function enemiesNear(game, x, z, radius, team) {
  const out = [];
  const r2 = radius * radius;
  for (const u of game.units) {
    if (!u.alive || u.team === team || u.isBuilding) continue;
    if (u.invulnerable) continue;
    if (dist2(u.x, u.z, x, z) <= r2 + (u.radius || 0) ** 2) out.push(u);
  }
  return out;
}

function nearestAlly(game, hero, range) {
  let best = null, bd = range * range;
  for (const u of game.units) {
    if (!u.alive || u.team !== hero.team || u === hero) continue;
    if (!u.isHero && !u.isSummon) continue;
    const d = dist2(u.x, u.z, hero.x, hero.z);
    if (d < bd) { bd = d; best = u; }
  }
  return best;
}

function distToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  let t = len2 ? ((px - ax) * dx + (pz - az) * dz) / len2 : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

// ───────── Зоны урона по площади ─────────
export function updateAreas(game, dt) {
  for (let i = game.areas.length - 1; i >= 0; i--) {
    const a = game.areas[i];
    if (game.time > a.until || !a.source?.alive) {
      game.areas.splice(i, 1);
      continue;
    }
    a.tick -= dt;
    a.visualTick -= dt;
    if (a.visualTick <= 0) {
      a.visualTick = 0.4;
      game.effects.telegraph({ x: a.x, z: a.z }, a.radius, a.color, 0.55, { fillOpacity: 0.08 });
      for (let k = 0; k < 2; k++) {
        const ang = Math.random() * TAU;
        const r = Math.random() * a.radius;
        game.effects.burst({
          x: a.x + Math.cos(ang) * r,
          y: game.map.heightAt(a.x, a.z) + 0.2,
          z: a.z + Math.sin(ang) * r,
        }, a.color, 3, { speed: 1, up: 2, size: 0.3, life: 0.6, gravity: 0.5 });
      }
    }
    if (a.tick <= 0) {
      a.tick += a.interval || 0.5;
      const targets = enemiesNear(game, a.x, a.z, a.radius, a.team);
      for (const t of targets) {
        game.combat.damage(a.source, t, a.dps * (a.interval || 0.5), a.ability.damageType || 'magic', {
          ability: true, silent: false, color: a.color,
        });
        if (a.effect?.slow) t.addStatus('slow', 0.4, a.effect.slow, a.source);
        if (a.effect?.silence) t.addStatus('silence', 0.6, 0, a.source);
        if (a.effect?.dot) t.addDot(av(a.effect.dot, a.level) * 0.25, 1, a.source, a.color);
      }
    }
  }
}

// ───────── Ауры героев и предметов ─────────
export function updateAuras(game, dt) {
  game.auraTimer = (game.auraTimer || 0) - dt;
  if (game.auraTimer > 0) return;
  game.auraTimer = 0.4;
  const now = game.time;
  for (const hero of game.units) {
    if (!hero.alive || !hero.isHero) continue;
    const auras = hero.heroAuras || [];
    for (let ai = 0; ai < auras.length; ai++) {
      const aura = auras[ai];
      const radius = aura.radius || 8;
      if (aura.slow) {
        for (const e of game.units) {
          if (!e.alive || e.team === hero.team || e.isBuilding) continue;
          if (dist2(e.x, e.z, hero.x, hero.z) <= radius * radius) {
            e.addStatus('slow', 0.5, aura.slow, hero);
          }
        }
      }
      const stats = { ...(aura.stats || {}) };
      if (aura.armor) stats.armor = (stats.armor || 0) + aura.armor;
      if (aura.manaRegen) stats.manaRegen = (stats.manaRegen || 0) + aura.manaRegen;
      if (aura.vision) stats.vision = (stats.vision || 0) + aura.vision;
      if (aura.hpRegen) stats.hpRegen = (stats.hpRegen || 0) + aura.hpRegen;
      if (Object.keys(stats).length) {
        for (const u of game.units) {
          if (!u.alive || u.team !== hero.team) continue;
          if (!u.isHero && !u.isSummon && !u.isCreep) continue;
          if (dist2(u.x, u.z, hero.x, hero.z) <= radius * radius) {
            u.addBuff({
              name: `aura_${hero.id}_${ai}`,
              stats,
              until: now + 0.55,
              source: hero,
            });
          }
        }
      }
    }
    // ауры предметов
    for (const inst of hero.inventory) {
      const item = ITEM_BY_ID[inst.id];
      if (!item) continue;
      const s = item.stats || {};
      if (s.aura?.stats) {
        for (const u of game.units) {
          if (!u.alive || u.team !== hero.team) continue;
          if (!u.isHero && !u.isSummon && !u.isCreep) continue;
          if (dist2(u.x, u.z, hero.x, hero.z) <= 81) {
            u.addBuff({
              name: `itemaura_${hero.id}_${inst.uid}`,
              stats: s.aura.stats,
              until: now + 0.55,
              source: hero,
            });
          }
        }
      }
      if (s.auraSlow) {
        for (const e of game.units) {
          if (!e.alive || e.team === hero.team || e.isBuilding) continue;
          if (dist2(e.x, e.z, hero.x, hero.z) <= 81) e.addStatus('slow', 0.5, s.auraSlow, hero);
        }
      }
    }
  }
}
