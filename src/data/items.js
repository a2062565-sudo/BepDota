import { BASICS } from './items/basics.js';
import { COMBAT } from './items/combat.js';
import { MAGIC, UTILITY } from './items/magic.js';
import { NEUTRALS, SPECIAL_ITEMS } from './items/neutral.js';

export { ITEM_CATEGORIES, STAT_NAMES, itemStatText } from './items/common.js';

export const SHOP_ITEMS = [...BASICS, ...COMBAT, ...MAGIC, ...UTILITY];
export const NEUTRAL_ITEMS = NEUTRALS;
export const SPECIAL = SPECIAL_ITEMS;
export const ALL_ITEMS = [...SHOP_ITEMS, ...NEUTRAL_ITEMS, ...SPECIAL_ITEMS];
export const ITEM_BY_ID = Object.fromEntries(ALL_ITEMS.map(i => [i.id, i]));

const seen = new Set();
for (const item of ALL_ITEMS) {
  if (seen.has(item.id)) throw new Error('Дублирующийся id предмета: ' + item.id);
  seen.add(item.id);
}
