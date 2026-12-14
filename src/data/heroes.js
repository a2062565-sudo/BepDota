import { STRENGTH_A } from './heroes/strength1.js';
import { STRENGTH_B } from './heroes/strength2.js';
import { AGILITY_A } from './heroes/agility1.js';
import { AGILITY_B } from './heroes/agility2.js';
import { INTELLIGENCE_A } from './heroes/intelligence1.js';
import { INTELLIGENCE_B } from './heroes/intelligence2.js';
import { ATTR_COLOR, ATTR_RU } from './heroes/common.js';

export { ATTR_COLOR, ATTR_RU };

export const HEROES = [...STRENGTH_A, ...STRENGTH_B, ...AGILITY_A, ...AGILITY_B, ...INTELLIGENCE_A, ...INTELLIGENCE_B];

export const HERO_BY_ID = Object.fromEntries(HEROES.map(h => [h.id, h]));

export const HERO_IDS = HEROES.map(h => h.id);

export const ROLES = ['Carry', 'Midlaner', 'Offlaner', 'Support', 'Disabler', 'Nuker', 'Initiator', 'Jungler'];

export const ROLE_RU = {
  Carry: 'Керри', Midlaner: 'Мидер', Offlaner: 'Оффлейнер', Support: 'Поддержка',
  Disabler: 'Дизейблер', Nuker: 'Нюкер', Initiator: 'Инициатор', Jungler: 'Лесник',
};

export const ATTR_ORDER = { str: 0, agi: 1, int: 2 };

export function getAttrName(attr) { return ATTR_RU[attr] || attr; }
export function getAttrColor(attr) { return ATTR_COLOR[attr] || '#e3c06a'; }

// Все герои проверяются при загрузке — защита от ошибок в данных.
const seen = new Set();
for (const h of HEROES) {
  if (seen.has(h.id)) throw new Error('Дублирующийся id героя: ' + h.id);
  seen.add(h.id);
  if (h.abilities.length !== 4) throw new Error('У героя ' + h.id + ' должно быть 4 способности');
  h.abilities.forEach((a, i) => {
    if (!a.name) throw new Error('Безымянная способность ' + h.id + ':' + i);
    if (!a.cd || a.cd.length !== a.maxLevel) a.cd = Array(a.maxLevel).fill(a.cd?.[0] ?? 10);
    if (!a.mana || a.mana.length !== a.maxLevel) a.mana = Array(a.maxLevel).fill(a.mana?.[0] ?? 75);
  });
}
