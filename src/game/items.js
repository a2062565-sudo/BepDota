// Использование активных предметов.
import { clamp, dist2, av } from '../core/utils.js';
import { ITEM_BY_ID } from '../data/items.js';
import { triggerHeroAnim } from '../engine/heroModel.js';

export function itemCooldown(inst) { return inst.cooldown || 0; }

export function canUseItem(game, hero, inst, info = {}) {
  const def = ITEM_BY_ID[inst?.id];
  if (!def || !def.active) return { ok: false, reason: 'Нет активной способности' };
  if (!hero.alive) return { ok: false, reason: 'Герой мёртв' };
  if (hero.isStunned) return { ok: false, reason: 'Оглушение' };
  if ((inst.cooldown || 0) > 0) return { ok: false, reason: 'Перезарядка' };
  if (def.active.charges && (inst.charges || 0) <= 0 && def.id !== 'bottle') {
    return { ok: false, reason: 'Нет зарядов' };
  }
  if (def.active.mana && hero.mana < def.active.mana) return { ok: false, reason: 'Не хватает маны' };
  const t = def.active.target;
  if ((t === 'unit' || t === 'ally') && !info.unit) return { ok: false, reason: 'Нужна цель' };
  if (t === 'ally' && info.unit && info.unit.team !== hero.team) return { ok: false, reason: 'Нужен союзник' };
  if (t === 'unit' && info.unit && info.unit.team === hero.team) return { ok: false, reason: 'Нужен враг' };
  if (t === 'unit' && info.unit) {
    const range = def.active.range || 6;
    if (hero.distanceTo(info.unit) > range + 1.5) return { ok: false, reason: 'Цель слишком далеко' };
  }
  if (t === 'ally' && info.unit && info.unit !== hero) {
    const range = def.active.range || 8;
    if (hero.distanceTo(info.unit) > range + 1.5) return { ok: false, reason: 'Цель слишком далеко' };
  }
  return { ok: true };
}

function spend(game, hero, inst, def) {
  if (def.consumable) {
    if (inst.charges > 0) {
      inst.charges--;
      if (inst.charges <= 0 && inst.id !== 'bottle') hero.removeItem(inst);
    } else {
      hero.removeItem(inst);
    }
  }
  const cd = def.active.cd || 0;
  if (cd > 0) inst.cooldown = cd;
}

function allyTarget(game, hero, info) {
  if (info.unit && info.unit.team === hero.team && info.unit.alive) return info.unit;
  return hero;
}

function alliesInRadius(game, hero, radius) {
  const out = [];
  const r2 = radius * radius;
  for (const u of game.units) {
    if (!u.alive || u.team !== hero.team) continue;
    if (!u.isHero && !u.isSummon && !u.isCreep) continue;
    if (dist2(u.x, u.z, hero.x, hero.z) <= r2) out.push(u);
  }
  return out;
}

export function useItem(game, hero, inst, info = {}) {
  const def = ITEM_BY_ID[inst?.id];
  if (!def) return false;
  const check = canUseItem(game, hero, inst, info);
  if (!check.ok) {
    if (hero.playerControlled) game.ui?.toast(check.reason, 'warn');
    return false;
  }
  const A = def.active;
  const now = game.time;
  const color = def.color || '#c8a05a';
  if (A.mana) hero.mana = Math.max(0, hero.mana - A.mana);
  if (hero.rig) triggerHeroAnim(hero.rig, 'cast');
  game.audio?.play('cast', { pos: { x: hero.x, z: hero.z } });

  const target = info.unit && info.unit.alive ? info.unit : null;
  const point = {
    x: info.x != null ? info.x : target ? target.x : hero.x,
    z: info.z != null ? info.z : target ? target.z : hero.z,
  };

  const damage = (t, amount, type = 'magic', opts = {}) => {
    game.combat.damage(hero, t, amount, type, { ability: true, color, ...opts });
  };

  switch (A.kind) {
    case 'tango': {
      hero.addBuff({ name: 'tango', stats: { hpRegen: 20 }, until: now + (A.duration || 10), source: hero });
      game.effects.healBurst(hero.getChestPos(), '#7affa0', 0.7);
      break;
    }
    case 'heal_over_time': {
      hero.addBuff({ name: 'potion', stats: { hpRegen: A.value / Math.max(1, A.duration) }, until: now + (A.duration || 8), source: hero });
      game.effects.healBurst(hero.getChestPos(), '#7affa0', 0.9);
      game.audio?.play('regen');
      break;
    }
    case 'mana_over_time': {
      hero.addBuff({ name: 'clarity', stats: { manaRegen: A.value / Math.max(1, A.duration) }, until: now + (A.duration || 10), source: hero });
      game.effects.sparkle(hero.getChestPos(), '#8fc8ff', 1.2, 14);
      game.audio?.play('regen');
      break;
    }
    case 'tp': {
      game.startChannel(hero, A.duration || 3, () => {
        const base = hero.team === 'radiant' ? { x: -68, z: 68 } : { x: 68, z: -68 };
        game.effects.beam(hero.getChestPos(), { x: base.x, y: game.map.heightAt(base.x, base.z) + 1, z: base.z }, '#8fc8ff', { life: 0.6, width: 0.5 });
        game.effects.flash(hero.getChestPos(), '#8fc8ff', 4, 0.6);
        hero.x = base.x + (Math.random() - 0.5) * 4;
        hero.z = base.z + (Math.random() - 0.5) * 4;
        hero.y = game.map.heightAt(hero.x, hero.z);
        hero.path = null; hero.order = null;
        game.effects.flash({ x: hero.x, y: hero.y + 1, z: hero.z }, '#8fc8ff', 3.4, 0.7);
        game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#8fc8ff', { r0: 0.4, r1: 3, life: 0.7 });
        game.audio?.play('teleport');
        if (hero.playerControlled) game.camera?.setFocus(hero.x, hero.z, true);
      });
      break;
    }
    case 'heal': {
      const healed = game.combat.heal(hero, hero, A.value);
      if (inst.id === 'cheese') hero.mana = Math.min(hero.maxMana, hero.mana + 1500);
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#7affa0', { r0: 0.5, r1: 2.6, life: 0.6 });
      break;
    }
    case 'ward': {
      const p = game.nav.nearestFree(point.x, point.z, 5) || point;
      const type = inst.id === 'sentry_ward' ? 'sentry' : 'observer';
      game.spawnWard(hero, type, p.x, p.z, A.duration || 300);
      game.effects.flash({ x: p.x, y: game.map.heightAt(p.x, p.z) + 0.5, z: p.z }, '#c8a0ff', 2, 0.5);
      break;
    }
    case 'invis_team': {
      const allies = alliesInRadius(game, hero, 14);
      for (const u of allies) {
        u.addBuff({ name: 'smoke', stats: { invis: true, moveSpeed: 0.1 }, until: now + (A.duration || 14), source: hero });
      }
      game.effects.burst(hero.getChestPos(), '#9a9ab0', 24, { speed: 4, size: 0.5, life: 0.9, gravity: 0.4 });
      game.effects.text(hero.getHeadPos(), 'ДЫМ', 'shield', { size: 0.55 });
      break;
    }
    case 'bottle': {
      if ((inst.charges || 0) > 0) {
        inst.charges--;
        game.combat.heal(hero, hero, A.value);
        hero.mana = Math.min(hero.maxMana, hero.mana + (A.value2 || 0));
        game.effects.healBurst(hero.getChestPos(), '#7affa0', 1.1);
        game.audio?.play('regen');
      } else if (game.isNearFountain(hero)) {
        inst.charges = def.maxCharges || 3;
      }
      break;
    }
    case 'team_shield': {
      const allies = alliesInRadius(game, hero, A.radius || 9);
      for (const u of allies) {
        u.addShield(A.value, A.duration || 8);
        game.effects.flash(u.getChestPos(), '#ffb08a', 1.8, 0.4);
      }
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#ffb08a', { r0: 0.6, r1: A.radius || 9, life: 0.7 });
      break;
    }
    case 'reflect': {
      hero.addStatus('reflect', A.duration || 4, A.value || 1, hero);
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#ff8a6a', { r0: 0.6, r1: 2.4, life: 0.6 });
      game.effects.flash(hero.getChestPos(), '#ff8a6a', 2.2, 0.5);
      break;
    }
    case 'freeze_nova': {
      const enemies = game.unitsNear(hero.x, hero.z, A.radius || 9, hero.team, hero);
      for (const e of enemies) {
        damage(e, A.value, 'magic');
        e.addStatus('slow', A.duration || 4, 0.4, hero);
      }
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#a8e0ff', { r0: 0.6, r1: A.radius || 9, life: 0.8 });
      game.effects.burst({ x: hero.x, y: hero.y + 1, z: hero.z }, '#a8e0ff', 30, { speed: 7, size: 0.3, life: 0.7, gravity: 2 });
      game.audio?.play('cast_ice');
      break;
    }
    case 'immunity': {
      hero.purgeDebuffs();
      hero.addStatus('immunity', A.duration || 6, 1, hero);
      game.effects.flash(hero.getChestPos(), '#ffe08a', 3.4, 0.6);
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#ffe08a', { r0: 0.5, r1: 2.8, life: 0.7 });
      game.effects.text(hero.getHeadPos(), 'ИММУНИТЕТ', 'gold', { size: 0.5 });
      game.audio?.play('cast_holy');
      break;
    }
    case 'team_shield_magic': {
      const allies = alliesInRadius(game, hero, A.radius || 10);
      for (const u of allies) {
        u.addShield(A.value, A.duration || 8);
        game.effects.flash(u.getChestPos(), '#a8e8ff', 1.8, 0.4);
      }
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#a8e8ff', { r0: 0.6, r1: A.radius || 10, life: 0.7 });
      break;
    }
    case 'shield_dispel': {
      hero.purgeDebuffs();
      hero.addShield(A.value, A.duration || 7);
      game.effects.flash(hero.getChestPos(), '#a8e8ff', 2.6, 0.6);
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#a8e8ff', { r0: 0.5, r1: 2.6, life: 0.7 });
      break;
    }
    case 'invis_ally': {
      const t = allyTarget(game, hero, info);
      t.addBuff({ name: 'glimmer', stats: { invis: true, magicResist: 0.25 }, until: now + (A.duration || 5), source: hero });
      game.effects.sparkle(t.getChestPos(), '#c8a0ff', 1.4, 18);
      game.effects.flash(t.getChestPos(), '#c8a0ff', 2, 0.5);
      break;
    }
    case 'shield': {
      const t = allyTarget(game, hero, info);
      t.addShield(A.value, A.duration || 6);
      game.effects.flash(t.getChestPos(), '#ffd8a0', 2.4, 0.6);
      break;
    }
    case 'lifesteal_burst': {
      hero.addBuff({ name: 'satanic', stats: { lifesteal: A.value }, until: now + (A.duration || 6), source: hero });
      game.effects.flash(hero.getChestPos(), '#ff6a6a', 2.6, 0.6);
      game.effects.text(hero.getHeadPos(), 'ВАМПИРИЗМ', 'crit', { size: 0.45 });
      break;
    }
    case 'slow_target': {
      if (!target) break;
      target.addStatus('slow', A.duration || 4, A.value || 0.5, hero);
      damage(target, 60, 'magic', { silent: true });
      game.effects.beam(hero.getChestPos(), target.getChestPos(), '#8fa0ff', { life: 0.3, width: 0.2 });
      game.effects.burst(target.getChestPos(), '#8fa0ff', 12, { size: 0.25 });
      break;
    }
    case 'stun': {
      if (!target) break;
      damage(target, A.value, 'magic');
      target.addStatus('stun', A.duration || 2, 0, hero);
      game.effects.burst(target.getHeadPos(), '#ffe9a0', 18, { speed: 3, size: 0.3, life: 0.7 });
      game.audio?.play('stun');
      break;
    }
    case 'nullify': {
      if (!target) break;
      target.buffs = [];
      target.recompute?.();
      target.addStatus('silence', A.duration || 5, 0, hero);
      target.addStatus('slow', A.duration || 5, 0.2, hero);
      game.effects.ring({ x: target.x, y: target.y + 0.1, z: target.z }, '#b0b0c0', { r0: 0.5, r1: 2, life: 0.6 });
      game.effects.flash(target.getChestPos(), '#b0b0c0', 2, 0.5);
      break;
    }
    case 'silence_amp': {
      if (!target) break;
      target.addStatus('silence', A.duration || 5, 0, hero);
      target.addStatus('amplify', A.duration || 5, A.value2 || 0.3, hero);
      damage(target, 100, 'magic', { silent: true });
      game.effects.beam(hero.getChestPos(), target.getChestPos(), '#ff8ac8', { life: 0.35, width: 0.22 });
      game.effects.burst(target.getChestPos(), '#ff8ac8', 16, { size: 0.28 });
      break;
    }
    case 'nuke_slow': {
      if (!target) break;
      damage(target, A.value, 'magic');
      target.addStatus('slow', A.duration || 3.5, 0.4, hero);
      game.effects.beam(hero.getChestPos(), target.getChestPos(), '#c8a0ff', { life: 0.4, width: 0.3 });
      game.effects.flash(target.getChestPos(), '#c8a0ff', 2.4, 0.5);
      break;
    }
    case 'nuke': {
      if (!target) break;
      damage(target, A.value, 'pure');
      game.effects.flash(target.getChestPos(), '#ff8a6a', 3, 0.55);
      game.effects.beam(hero.getChestPos(), target.getChestPos(), '#ff8a6a', { life: 0.35, width: 0.35 });
      game.effects.shakeCamera(0.2);
      break;
    }
    case 'silence': {
      if (!target) break;
      target.addStatus('silence', A.duration || 5, 0, hero);
      game.effects.ring({ x: target.x, y: target.y + 0.1, z: target.z }, '#c8a0ff', { r0: 0.4, r1: 1.8, life: 0.5 });
      game.effects.flash(target.getChestPos(), '#c8a0ff', 1.8, 0.4);
      break;
    }
    case 'hex': {
      if (!target) break;
      target.addStatus('hex', A.duration || 3.5, 0, hero);
      game.effects.burst(target.getChestPos(), '#ffd28a', 20, { speed: 3.4, size: 0.34, life: 0.8 });
      game.effects.text(target.getHeadPos(), 'КУРИЦА!', 'gold', { size: 0.55 });
      game.audio?.play('cast_void');
      break;
    }
    case 'refresher': {
      const refreshed = [];
      for (let i = 0; i < 4; i++) {
        if (hero.abilityCooldowns[i] > 0) { hero.abilityCooldowns[i] = 0; refreshed.push(i); }
      }
      for (const it of hero.inventory) {
        if (it !== inst && it.cooldown > 0) it.cooldown = 0;
      }
      game.effects.flash(hero.getChestPos(), '#8fe8ff', 4, 0.8);
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#8fe8ff', { r0: 0.4, r1: 3.4, life: 0.9 });
      game.effects.text(hero.getHeadPos(), 'ОБНОВЛЕНИЕ', 'gold', { size: 0.6 });
      break;
    }
    case 'cyclone_self': case 'cyclone': {
      const t = A.kind === 'cyclone_self' ? hero : target;
      if (!t) break;
      t.addStatus('cyclone', A.duration || 2.5, 0, hero);
      t.addStatus('stun', A.duration || 2.5, 0, hero);
      game.effects.ring({ x: t.x, y: t.y + 0.1, z: t.z }, '#a8e0ff', { r0: 0.4, r1: 2.2, life: 0.6 });
      game.effects.burst({ x: t.x, y: t.y + 1, z: t.z }, '#a8e0ff', 24, { speed: 4, up: 6, size: 0.3, life: 0.9, gravity: 1 });
      game.audio?.play('whoosh');
      break;
    }
    case 'root': {
      if (!target) break;
      target.addStatus('root', A.duration || 2.5, 0, hero);
      target.addStatus('slow', A.duration || 2.5, 0.3, hero);
      game.effects.ring({ x: target.x, y: target.y + 0.1, z: target.z }, '#9cff5a', { r0: 0.4, r1: 2, life: 0.6 });
      game.effects.burst(target.getChestPos(), '#9cff5a', 14, { size: 0.24, life: 0.6, gravity: 3 });
      break;
    }
    case 'mana_burn': {
      if (!target) break;
      const burn = Math.min(target.mana, A.value || 280);
      target.mana -= burn;
      damage(target, burn * 1.4, 'magic', { silent: true });
      game.effects.burst(target.getHeadPos(), '#8fc8ff', 18, { speed: 3, size: 0.26 });
      game.effects.text(target.getHeadPos(), `-${Math.round(burn)} маны`, 'magic', { size: 0.4 });
      break;
    }
    case 'blink': {
      let dest = { x: point.x, z: point.z };
      const maxR = A.range || 10;
      const d = Math.hypot(dest.x - hero.x, dest.z - hero.z);
      if (d > maxR) {
        const k = maxR / d;
        dest = { x: hero.x + (dest.x - hero.x) * k, z: hero.z + (dest.z - hero.z) * k };
      }
      const safe = game.nav.nearestFree(dest.x, dest.z, 10);
      if (!safe) break;
      game.effects.burst(hero.getChestPos(), '#8fe0ff', 20, { speed: 5, size: 0.3, life: 0.5 });
      hero.x = safe.x; hero.z = safe.z;
      hero.y = game.map.heightAt(safe.x, safe.z);
      hero.path = null;
      game.effects.flash({ x: hero.x, y: hero.y + 1, z: hero.z }, '#8fe0ff', 3, 0.5);
      game.effects.burst(hero.getChestPos(), '#8fe0ff', 20, { speed: 4.5, size: 0.3, life: 0.5 });
      break;
    }
    case 'force': {
      const t = allyTarget(game, hero, info);
      let dx = t.x - hero.x, dz = t.z - hero.z;
      if (Math.hypot(dx, dz) < 0.2) { dx = Math.sin(hero.facing); dz = Math.cos(hero.facing); }
      const len = Math.hypot(dx, dz) || 1;
      const dest = game.nav.nearestFree(t.x + dx / len * (A.value || 5), t.z + dz / len * (A.value || 5), 10);
      if (dest) {
        game.effects.beam(t.getChestPos(), { x: dest.x, y: game.map.heightAt(dest.x, dest.z) + 1, z: dest.z }, '#c8e0ff', { life: 0.3, width: 0.25 });
        t.x = dest.x; t.z = dest.z; t.y = game.map.heightAt(dest.x, dest.z);
        t.path = null; t.order = null;
        game.effects.burst(t.getChestPos(), '#c8e0ff', 16, { speed: 3, size: 0.26, life: 0.5 });
      }
      break;
    }
    case 'buff_ally': {
      const t = allyTarget(game, hero, info);
      t.addBuff({
        name: 'solar_crest',
        stats: { armor: A.value || 8, attackSpeed: Math.round((A.value2 || 0.2) * 100) },
        until: now + (A.duration || 6), source: hero,
      });
      game.effects.flash(t.getChestPos(), '#ffd28a', 2, 0.5);
      break;
    }
    case 'armor_break': {
      if (!target) break;
      target.addStatus('reduceArmor', A.duration || 5, A.value || 5, hero);
      game.effects.burst(target.getChestPos(), '#ffb06a', 12, { size: 0.24 });
      break;
    }
    case 'urn': {
      if (!target) break;
      target.addDot(Math.max(8, A.value / 8), 8, hero, '#b0c8b0');
      game.effects.burst(target.getChestPos(), '#b0c8b0', 10, { size: 0.22 });
      break;
    }
    case 'vessel': {
      if (!target) break;
      target.addDot(Math.max(12, A.value / Math.max(1, A.duration)), A.duration || 4, hero, '#ff8a8a');
      target.addStatus('healReduce', A.duration || 4, 0.6, hero);
      game.effects.flash(target.getChestPos(), '#ff8a8a', 2, 0.5);
      break;
    }
    case 'team_buff': {
      const allies = alliesInRadius(game, hero, A.radius || 9);
      for (const u of allies) {
        u.addBuff({
          name: 'drums', stats: { moveSpeed: A.value || 0.15, attackSpeed: A.value2 || 25 },
          until: now + (A.duration || 6), source: hero,
        });
      }
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#ffb06a', { r0: 0.5, r1: A.radius || 9, life: 0.7 });
      game.audio?.play('cast');
      break;
    }
    case 'team_heal': {
      const allies = alliesInRadius(game, hero, A.radius || 8);
      for (const u of allies) game.combat.heal(hero, u, A.value, { silent: u !== hero });
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#7affa0', { r0: 0.5, r1: A.radius || 8, life: 0.8 });
      game.audio?.play('heal');
      break;
    }
    case 'team_heal_mana': {
      const allies = alliesInRadius(game, hero, A.radius || 9);
      for (const u of allies) {
        game.combat.heal(hero, u, A.value, { silent: true });
        u.mana = Math.min(u.maxMana, u.mana + (A.value2 || 200));
      }
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#a8ffa0', { r0: 0.5, r1: A.radius || 9, life: 0.8 });
      game.audio?.play('heal');
      break;
    }
    case 'restore_mana': {
      const allies = alliesInRadius(game, hero, A.radius || 7);
      for (const u of allies) u.mana = Math.min(u.maxMana, u.mana + A.value);
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#8fc8ff', { r0: 0.5, r1: A.radius || 7, life: 0.7 });
      break;
    }
    case 'phase': {
      hero.addBuff({
        name: 'phase', stats: { moveSpeed: A.value || 0.18 },
        until: now + (A.duration || 4), source: hero,
      });
      game.effects.burst({ x: hero.x, y: hero.y + 0.3, z: hero.z }, '#c8d8ff', 14, { speed: 2, size: 0.24, life: 0.5 });
      break;
    }
    case 'gold': {
      hero.gainGold(A.value || 180, 'kill');
      game.effects.text(hero.getHeadPos(), `+${A.value || 180}`, 'gold', { size: 0.55 });
      game.effects.sparkle(hero.getChestPos(), '#ffd75a', 1.2, 16);
      game.audio?.play('coins');
      break;
    }
    case 'summon': {
      game.spawnSummons(hero, 'dominated', 1, A.duration || 50, { level: 1 });
      game.effects.ring({ x: hero.x, y: hero.y + 0.1, z: hero.z }, '#ffb06a', { r0: 0.5, r1: 2.6, life: 0.7 });
      break;
    }
    case 'hp_to_mana': {
      hero.hp = Math.max(1, hero.hp - (A.value || 150));
      hero.mana = Math.min(hero.maxMana, hero.mana + (A.value2 || 200));
      game.effects.burst(hero.getChestPos(), '#8fc8ff', 12, { size: 0.24 });
      break;
    }
    case 'invis': {
      hero.addBuff({
        name: 'shadow_blade', stats: { invis: true, moveSpeed: A.value || 0.15 },
        until: now + (A.duration || 5), source: hero,
      });
      game.effects.burst(hero.getChestPos(), '#6a6a8a', 18, { speed: 2.6, size: 0.3, life: 0.6 });
      break;
    }
    default:
      if (hero.playerControlled) game.ui?.toast('Этот предмет пока не сработал', 'warn');
      return false;
  }

  spend(game, hero, inst, def);
  game.ui?.onItemUsed?.(hero, inst);
  return true;
}
