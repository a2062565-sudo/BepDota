// Боевая система: атаки, урон, криты, вампиризм, эффекты способностей.
import { clamp, av, rand, dist2 } from '../core/utils.js';

export class CombatSystem {
  constructor(game) {
    this.game = game;
    this._textCooldown = new Map();
  }

  armorMultiplier(armor) {
    if (armor >= 0) return 1 - (0.06 * armor) / (1 + 0.06 * armor);
    return 1 - (0.06 * armor) / (1 - 0.06 * armor);
  }

  canHit(source, target, opts = {}) {
    if (!source || !target || !target.alive || target.invulnerable) return false;
    if (target.hasStatus?.('cyclone')) return false;
    if (target.team === source.team) return false;
    if (opts.attack && target.evasion > 0 && Math.random() < target.evasion) {
      this.game.effects.text(target.getHeadPos(), 'промах', 'miss', { size: 0.4 });
      return false;
    }
    return true;
  }

  damage(source, target, amount, type = 'physical', opts = {}) {
    if (!target || !target.alive || target.invulnerable) return 0;
    if (target.hasStatus?.('cyclone')) return 0;
    if (amount <= 0) return 0;
    if (type === 'magic' && target.isMagicImmune) {
      if (!opts.silent) this.game.effects.text(target.getHeadPos(), 'иммунитет', 'miss', { size: 0.38 });
      return 0;
    }
    if (target.spellImmune && opts.ability && type !== 'pure') return 0;
    // Блок магии (Линка)
    if (opts.ability && type === 'magic' && target.spellBlock > 0 && Math.random() * 100 < target.spellBlock) {
      this.game.effects.text(target.getHeadPos(), 'блок', 'shield', { size: 0.4 });
      return 0;
    }

    let dmg = amount;
    if (opts.randomPct && Math.random() < opts.randomPct) dmg *= 2;

    if (type === 'magic') {
      dmg *= 1 - clamp(target.currentMagicResist ?? target.magicResist ?? 0, -0.5, 0.9);
      const amp = target.statusValue ? target.statusValue('amplify') : 0;
      if (amp) dmg *= 1 + amp;
    } else if (type === 'physical') {
      dmg *= this.armorMultiplier(target.currentArmor ?? target.armor ?? 0);
      if (opts.attack && target.block) dmg = Math.max(1, dmg - target.block);
    }

    // Щиты
    let absorbed = 0;
    if (target.shieldAmount > 0) {
      absorbed = Math.min(target.shieldAmount, dmg);
      target.shieldAmount -= absorbed;
      dmg -= absorbed;
      if (absorbed > 0) {
        this.game.effects.text(target.getHeadPos(), 'щит', 'shield', { size: 0.36 });
      }
    }

    dmg = Math.max(0, dmg);
    if (dmg <= 0 && absorbed <= 0) return 0;
    const dealt = Math.round(dmg);
    if (dealt > 0) {
      target.hp -= dealt;
      target.lastDamagedAt = this.game.time;
      target.lastDamagedBy = source;
      if (source) {
        target.damageLog.push({ source, amount: dealt, at: this.game.time });
        if (target.damageLog.length > 12) target.damageLog.shift();
        if (source.isHero) {
          source.heroDamage += dealt;
          if (source.spellLifesteal > 0 && opts.ability && !opts.noLifesteal) {
            this.heal(source, source, dealt * source.spellLifesteal, { silent: true });
          }
        }
      }
      if (!opts.silent) {
        const kind = opts.crit ? 'crit' : type === 'magic' ? 'magic' : type === 'pure' ? 'pure' : 'physical';
        const text = opts.crit ? `${dealt}!` : `${dealt}`;
        this.game.effects.text(target.getHeadPos(), text, kind, {
          size: opts.crit ? 0.72 : opts.textSize || 0.5,
          big: !!opts.crit,
        });
        if (opts.crit) this.game.audio?.play('crit');
      }
    }
    if (absorbed > 0 && dealt <= 0) {
      this.game.effects.flash(target.getChestPos(), '#a8e8ff', 1.2, 0.2);
    }

    if (target.hp <= 0) {
      this.game.killUnit(target, source, opts);
    }
    return dealt;
  }

  performAttack(attacker, target) {
    if (!this.canHit(attacker, target, { attack: true })) {
      if (attacker.rig) attacker.rig.state.attackT = 0;
      return;
    }
    if (attacker.distanceTo(target) > attacker.currentAttackRange + 0.7) return;
    // Поворот и снаряд
    if (attacker.attackType === 'ranged') {
      this.game.projectiles.spawnHoming({
        source: attacker, target, speed: attacker.projectileSpeed,
        color: attacker.projectileColor, size: attacker.isHero ? 0.18 : 0.12,
        onHit: (t) => this.resolveAttack(attacker, t, true),
      });
      this.game.audio?.play('arrow');
      return;
    }
    this.resolveAttack(attacker, target, false);
  }

  resolveAttack(attacker, target, fromProjectile) {
    if (!attacker || !attacker.alive || !target || !target.alive) return;
    let dmg = attacker.currentDamage;
    let crit = false;
    const critChance = attacker.critChance || 0;
    if (critChance > 0 && Math.random() < critChance) {
      dmg *= attacker.critMult || 1.6;
      crit = true;
    }
    const dealt = this.damage(attacker, target, dmg, 'physical', { attack: true, crit });
    if (!fromProjectile) {
      const p = target.getChestPos();
      this.game.effects.flash(p, attacker.isHero ? attacker.rig?.glowColor || '#ffd28a' : '#ffd0a0', 1.0, 0.18);
      this.game.effects.burst(p, '#ffd6a0', 4, { speed: 2, size: 0.14, life: 0.3, gravity: -2 });
      this.game.audio?.play('hit');
    }
    if (dealt <= 0) return;

    // Вампиризм
    if (attacker.lifesteal > 0) this.heal(attacker, attacker, dealt * attacker.lifesteal, { silent: true });
    // Рассечение
    if (attacker.cleave > 0) {
      const enemies = this.game.unitsNear(target.x, target.z, 3.0, attacker.team, attacker);
      for (const e of enemies) this.damage(attacker, e, dealt * attacker.cleave, 'physical', { silent: true, noCleave: true });
    }
    // Ядовитый/замедляющий удар пассивки
    if (attacker.attackPoison) {
      target.addDot(attacker.attackPoison.poisonDps, attacker.attackPoison.poisonDur, attacker);
      this.game.effects.burst(target.getChestPos(), '#9cff5a', 5, { size: 0.16, life: 0.5 });
    }
    if (attacker.attackSlow) {
      target.addStatus('slow', attacker.attackSlow.slowDur, attacker.attackSlow.slow, attacker);
    }
    const mods = attacker.itemMods || {};
    if (mods.bashChance && Math.random() < mods.bashChance) {
      target.addStatus('stun', mods.bashDur, 0, attacker);
      if (mods.bashDmg) this.damage(attacker, target, mods.bashDmg, 'magic', { ability: true, silent: true });
      this.game.effects.burst(target.getHeadPos(), '#ffe9a0', 10, { size: 0.24 });
      this.game.audio?.play('stun');
    }
    if (mods.slowOnHit) target.addStatus('slow', mods.slowOnHitDur, mods.slowOnHit, attacker);
    if (mods.armorBreakOnHit) target.addStatus('reduceArmor', mods.armorBreakDur, mods.armorBreakOnHit, attacker);
    if (mods.manaBreak && target.mana > 0) {
      const burn = Math.min(target.mana, mods.manaBreak);
      target.mana -= burn;
      this.damage(attacker, target, burn * 0.8, 'physical', { silent: true });
      this.game.effects.burst(target.getHeadPos(), '#8fc8ff', 4, { size: 0.16 });
    }
    if (mods.chainLightning && Math.random() < mods.chainLightning.chance) {
      this.chainLightning(attacker, target, mods.chainLightning);
    }
    // Шипы
    if (target.thorns > 0) {
      this.damage(target, attacker, dealt * target.thorns, 'magic', { silent: true });
    }
    // Отражение (Blade Mail)
    if (target.hasStatus?.('reflect') && dealt > 0) {
      const reflected = dealt * 0.6;
      this.game.effects.beam(target.getChestPos(), attacker.getChestPos(), '#ff8a6a', { life: 0.22, width: 0.16 });
      this.damage(target, attacker, reflected, 'pure', { silent: true, noReflect: true });
      if (!opts.noReflect) this.game.effects.text(attacker.getHeadPos(), `↩${Math.round(reflected)}`, 'magic', { size: 0.42 });
    }
    if (attacker.rig) attacker.rig.state.attackT = 0;
  }

  chainLightning(attacker, target, cfg) {
    let current = target;
    const hit = new Set([target]);
    for (let i = 0; i < (cfg.jumps || 3); i++) {
      const next = this.game.findEnemyNear(current, 7, { exclude: hit, team: attacker.team });
      if (!next) break;
      this.game.effects.lightning(current.getChestPos(), next.getChestPos(), '#8fe8ff', { life: 0.22, jitter: 0.7 });
      this.damage(attacker, next, cfg.damage || 80, 'magic', { ability: true, silent: true });
      hit.add(next);
      current = next;
    }
    this.game.audio?.play('lightning');
  }

  heal(source, target, amount, opts = {}) {
    if (!target || !target.alive) return 0;
    const reduce = target.statusValue?.('healReduce') || 0;
    if (reduce > 0) amount *= Math.max(0.1, 1 - reduce);
    const before = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + amount);
    const healed = Math.round(target.hp - before);
    if (!opts.silent && healed > 0) {
      this.game.effects.text(target.getHeadPos(), `+${healed}`, 'heal', { size: 0.46 });
      this.game.effects.healBurst(target.getChestPos(), '#7affa0', 0.9);
    }
    return healed;
  }

  applyEffect(source, target, effect, level, opts = {}) {
    if (!effect || !target || !target.alive) return;
    const color = opts.color || '#e8c47a';
    if (effect.stun) {
      target.addStatus('stun', av(effect.stun, level), 0, source);
      this.game.effects.burst(target.getHeadPos(), '#ffe9a0', 8, { speed: 2, size: 0.22 });
      this.game.audio?.play('stun');
    }
    if (effect.root) {
      target.addStatus('root', av(effect.root, level), 0, source);
      this.game.effects.ring({ x: target.x, y: target.y + 0.1, z: target.z }, '#9cff5a', { r0: 0.4, r1: 1.7, life: 0.5 });
    }
    if (effect.silence) target.addStatus('silence', av(effect.silence, level), 0, source);
    if (effect.disarm) target.addStatus('disarm', av(effect.disarm, level), 0, source);
    if (effect.hex) target.addStatus('hex', av(effect.hex, level), 0, source);
    if (effect.slow) {
      const dur = av(effect.slowDur, level) || 2;
      target.addStatus('slow', dur, effect.slow, source);
      this.game.effects.burst(target.getChestPos(), '#8fd8ff', 5, { speed: 1.4, size: 0.18, life: 0.4, gravity: 0.2 });
    }
    if (effect.dot) {
      const dps = av(effect.dot, level);
      const dur = av(effect.dotDur, level) || 3;
      target.addDot(dps, dur, source, color);
    }
    if (effect.shield) {
      target.addShield(av(effect.shield, level), av(effect.buffDur, level) || 5);
      this.game.effects.flash(target.getChestPos(), '#a8e8ff', 1.6, 0.4);
    }
    if (effect.buff) {
      target.addBuff({
        name: `eff_${opts.abilityId || 'x'}`,
        stats: effect.buff,
        until: this.game.time + (av(effect.buffDur, level) || 4),
        source,
      });
    }
    if (effect.dispel) {
      target.purgeDebuffs();
      this.game.effects.ring({ x: target.x, y: target.y + 0.1, z: target.z }, '#b8f0ff', { r0: 1, r1: 2.4, life: 0.5 });
    }
    if (effect.reduceArmor) target.addStatus('reduceArmor', av(effect.reduceArmorDur, level) || 4, effect.reduceArmor, source);
    if (effect.amplify) target.addStatus('amplify', av(effect.amplifyDur, level) || 4, effect.amplify, source);
    if (effect.manaBurn) {
      const burn = Math.min(target.mana, av(effect.manaBurn, level));
      target.mana -= burn;
      this.damage(source, target, burn, 'magic', { ability: true, silent: true });
    }
    if (effect.healPct && opts.dealt) this.heal(source, source, opts.dealt * effect.healPct, { silent: false });
    if (effect.executePct) { /* обрабатывается в способности */ }
  }
}
