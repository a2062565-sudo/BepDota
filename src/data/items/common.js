// Фабрики предметов. Все числовые бонусы реально применяются в игре.
export function I(id, name, cost, cat, icon, color, stats = {}, extra = {}) {
  return { id, name, cost, cat, icon, color, stats, ...extra };
}
export function ACT(name, kind, o = {}) {
  return {
    name, kind,
    target: o.target || 'none',
    cd: o.cd ?? 0,
    mana: o.mana ?? 0,
    range: o.range ?? 0,
    radius: o.radius ?? 0,
    value: o.value ?? 0,
    value2: o.value2 ?? 0,
    duration: o.duration ?? 0,
    charges: o.charges ?? 0,
    desc: o.desc || '',
    ...o,
  };
}

export const ITEM_CATEGORIES = [
  { id: 'early', name: 'Начальные', color: '#8fc99b' },
  { id: 'consumable', name: 'Расходники', color: '#d8c07a' },
  { id: 'attr', name: 'Атрибуты', color: '#8fb8d8' },
  { id: 'defense', name: 'Защита', color: '#9aa8b8' },
  { id: 'damage', name: 'Урон', color: '#d88a6a' },
  { id: 'magic', name: 'Магия', color: '#b88ae0' },
  { id: 'utility', name: 'Поддержка', color: '#7ac8c8' },
  { id: 'artifact', name: 'Артефакты', color: '#e0b05a' },
  { id: 'neutral', name: 'Нейтральные', color: '#c8b070' },
];

export const STAT_NAMES = {
  str: 'к силе', agi: 'к ловкости', int: 'к интеллекту',
  hp: 'к здоровью', mana: 'к мане', damage: 'к урону', armor: 'к броне',
  magicResist: '% магического сопротивления', attackSpeed: 'к скорости атаки',
  moveSpeed: '% к скорости передвижения', hpRegen: 'к регенерации здоровья',
  manaRegen: 'к регенерации маны', lifesteal: '% вампиризма',
  spellAmp: '% к силе способностей', evasion: '% уклонения', critChance: '% шанс крита',
  cdr: '% сокращения перезарядки', vision: 'к обзору', attackRange: 'к дальности атаки',
  statusResist: '% сопротивления контролю', spellLifesteal: '% вампиризма от способностей',
  block: 'блокировка урона', thorns: '% отражения урона', cleave: '% рассечения',
  extraGold: 'дополнительного золота', castRange: 'к дальности способностей',
};

export function itemStatText(stats = {}) {
  const out = [];
  for (const [k, v] of Object.entries(stats)) {
    if (v == null || v === 0) continue;
    if (k === 'critMult') continue;
    if (k === 'magicResist' || k === 'evasion' || k === 'lifesteal' || k === 'spellAmp' || k === 'critChance' || k === 'cdr' || k === 'moveSpeed' || k === 'cleave' || k === 'thorns' || k === 'statusResist' || k === 'spellLifesteal') {
      out.push(`+${Math.round(v * 100)}${STAT_NAMES[k] || k}`);
    } else if (k === 'block') out.push(`+${v} ${STAT_NAMES[k]}`);
    else if (k === 'extraGold') out.push(`+${v} ${STAT_NAMES[k]}`);
    else out.push(`+${v} ${STAT_NAMES[k] || k}`);
  }
  return out;
}
