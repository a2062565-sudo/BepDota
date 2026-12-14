// Магазин: покупка/продажа предметов, рекомендации.
import { SHOP_ITEMS, NEUTRAL_ITEMS, ITEM_BY_ID } from '../data/items.js';
import { BASE_SHOP, SECRET_SHOPS, RADIANT_FOUNTAIN, DIRE_FOUNTAIN } from '../map/terrain.js';

export const SHOP_CATEGORIES = [
  { id: 'consumable', name: 'Расходники' },
  { id: 'early', name: 'Начальные' },
  { id: 'attr', name: 'Характеристики' },
  { id: 'defense', name: 'Защита' },
  { id: 'damage', name: 'Урон' },
  { id: 'magic', name: 'Магия' },
  { id: 'utility', name: 'Полезное' },
  { id: 'artifact', name: 'Артефакты' },
  { id: 'neutral', name: 'Нейтральные' },
];

const ROLE_BUILDS = {
  carry: ['power_treads', 'magic_stick', 'crystalys', 'maelstrom', 'bkb', 'butterfly', 'daedalus'],
  mid: ['power_treads', 'magic_stick', 'orchid', 'kaya', 'bkb', 'sheepstick', 'octarine'],
  offlane: ['phase_boots', 'magic_stick', 'vanguard', 'blade_mail', 'pipe', 'shivas_guard'],
  support: ['tranquil', 'magic_stick', 'glimmer', 'force', 'mekansm', 'pipe', 'aeon'],
  jungle: ['power_treads', 'magic_stick', 'maelstrom', 'vanguard', 'basher', 'satanic'],
  tank: ['phase_boots', 'magic_stick', 'vanguard', 'blade_mail', 'heart', 'assault'],
  caster: ['arcane_boots', 'magic_stick', 'aether_lens', 'kaya', 'atos', 'sheepstick', 'refresher'],
  ranged: ['power_treads', 'magic_stick', 'crystalys', 'maelstrom', 'bkb', 'skadi'],
};

export function recommendBuild(hero) {
  if (!hero) return ROLE_BUILDS.carry;
  const roles = hero.def?.roles || [];
  const attr = hero.def?.attr;
  if (roles.includes('Support')) return ROLE_BUILDS.support;
  if (roles.includes('Midlaner')) return attr === 'int' ? ROLE_BUILDS.caster : ROLE_BUILDS.mid;
  if (roles.includes('Offlaner')) return attr === 'str' ? ROLE_BUILDS.tank : ROLE_BUILDS.offlane;
  if (roles.includes('Jungler')) return ROLE_BUILDS.jungle;
  if (attr === 'int') return ROLE_BUILDS.caster;
  if ((hero.def?.stats?.range || 0) > 4) return ROLE_BUILDS.ranged;
  return ROLE_BUILDS.carry;
}

export class Shop {
  constructor(game) {
    this.game = game;
    this.items = SHOP_ITEMS;
    this.neutrals = NEUTRAL_ITEMS;
    this.quickBuy = [];
  }

  isNearShop(hero) {
    if (!hero) return false;
    const fountains = [RADIANT_FOUNTAIN, DIRE_FOUNTAIN];
    const own = hero.team === 'radiant' ? fountains[0] : fountains[1];
    if (Math.hypot(hero.x - own.x, hero.z - own.z) < 24) return true;
    const base = BASE_SHOP[hero.team];
    if (base && Math.hypot(hero.x - base.x, hero.z - base.z) < 16) return true;
    for (const s of SECRET_SHOPS) {
      if (Math.hypot(hero.x - s.x, hero.z - s.z) < 12) return true;
    }
    return false;
  }

  canBuy(hero, id) {
    const def = ITEM_BY_ID[id];
    if (!def) return { ok: false, reason: 'Предмет не найден' };
    if (def.special) return { ok: false, reason: 'Этот предмет нельзя купить' };
    if (hero.inventory.length >= 6) return { ok: false, reason: 'Инвентарь полон' };
    if (hero.gold < def.cost) return { ok: false, reason: 'Не хватает золота' };
    if (!this.isNearShop(hero)) return { ok: false, reason: 'Нужно быть в магазине' };
    return { ok: true };
  }

  buy(hero, id, opts = {}) {
    const def = ITEM_BY_ID[id];
    if (!def) return null;
    if (opts.force) {
      if (hero.inventory.length >= 6 || hero.gold < def.cost) return null;
    } else {
      const check = this.canBuy(hero, id);
      if (!check.ok) {
        if (hero.playerControlled && !opts.silent) this.game.ui?.toast(check.reason, 'warn');
        return null;
      }
    }
    hero.gold -= def.cost;
    const inst = hero.addItem(id, { silent: true });
    if (!inst) { hero.gold += def.cost; return null; }
    if (!opts.silent) {
      this.game.audio?.play('buy');
      this.game.ui?.toast(`Куплено: ${def.name}`, 'shop');
      this.game.ui?.refreshShop?.();
    }
    return inst;
  }

  sell(hero, inst, opts = {}) {
    const def = ITEM_BY_ID[inst?.id];
    if (!def || def.special) return 0;
    const value = Math.floor(def.cost * 0.6);
    hero.removeItem(inst);
    hero.gold += value;
    if (!opts.silent) {
      this.game.audio?.play('sell');
      this.game.ui?.toast(`Продано: ${def.name} (+${value})`, 'shop');
      this.game.ui?.refreshShop?.();
    }
    return value;
  }

  sellValue(inst) {
    const def = ITEM_BY_ID[inst?.id];
    return def ? Math.floor(def.cost * 0.6) : 0;
  }

  toggleQuickBuy(id) {
    const i = this.quickBuy.indexOf(id);
    if (i >= 0) this.quickBuy.splice(i, 1);
    else this.quickBuy.push(id);
    this.game.ui?.refreshQuickBuy?.();
  }

  itemsFor(hero) {
    return this.items.filter(it => {
      if (it.special) return false;
      return true;
    });
  }
}
