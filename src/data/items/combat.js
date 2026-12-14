import { I, ACT } from './common.js';

// Защита и оружие.
export const COMBAT = [
  I('chainmail', 'Кольчуга', 500, 'defense', 'armor', '#9aa8b8', { armor: 6 }, { flavor: 'Металл, который знает своё дело.' }),
  I('platemail', 'Латные доспехи', 1400, 'defense', 'armor', '#a8b0c0', { armor: 10 }, { flavor: 'Тяжело идти, легко выживать.' }),
  I('cloak', 'Плащ сопротивления', 500, 'defense', 'cloak', '#8a7ac8', { magicResist: 0.18 }, { flavor: 'Ткань, которая помнит слова защиты.' }),
  I('hood', 'Капюшон мудреца', 1000, 'defense', 'hood', '#8a7ab8', { magicResist: 0.25, hpRegen: 2 }, { flavor: 'Тишина внутри капюшона громче любой молитвы.' }),
  I('vanguard', 'Авангард', 1800, 'defense', 'shield', '#c8a06a', { hp: 250, block: 30 }, { flavor: 'Первый удар всегда достаётся щиту.' }),
  I('crimson_guard', 'Багровый страж', 3500, 'defense', 'shield', '#d86a5a', { hp: 300, armor: 8, block: 35 }, {
    active: ACT('Барьер', 'team_shield', { cd: 60, target: 'none', radius: 9, value: 260, duration: 8, desc: 'Даёт союзникам рядом щит на 260 урона на 8 секунд.' }),
    flavor: 'Щит, который защищает не только владельца.',
  }),
  I('blade_mail', 'Кольчуга клинков', 2300, 'defense', 'armor', '#c87a6a', { armor: 6, damage: 15, thorns: 0.2 }, {
    active: ACT('Отражение', 'reflect', { cd: 25, target: 'none', duration: 4, value: 1, desc: 'Отражает 100% полученного урона обратно в атакующих на 4 секунды.' }),
    flavor: 'Враги бьют себя руками.',
  }),
  I('shivas_guard', 'Стража Шивы', 4800, 'defense', 'armor', '#7ac8e0', { armor: 15, int: 20, auraSlow: 0.15 }, {
    active: ACT('Морозная волна', 'freeze_nova', { cd: 27, target: 'none', radius: 9, value: 160, duration: 4, desc: 'Наносит 160 магического урона и замедляет врагов вокруг на 40% на 4 секунды.' }),
    flavor: 'Холод, который не выбирает.',
  }),
  I('heart', 'Сердце титана', 5200, 'defense', 'heart', '#d85a6a', { str: 35, hp: 900, hpRegen: 18 }, {
    secret: true, flavor: 'Оно не помещается в грудь — только в легенду.',
  }),
  I('assault', 'Штурмовая кираса', 5000, 'defense', 'armor', '#b8b84a', { armor: 10, attackSpeed: 30, aura: { stats: { armor: 5, attackSpeed: 20 } } }, {
    flavor: 'Броня, которая вдохновляет и пугает.',
  }),
  I('bkb', 'Чёрный король-барьер', 3900, 'defense', 'bkb', '#3a3a48', { str: 12, damage: 15, magicResist: 0.15 }, {
    active: ACT('Иммунитет', 'immunity', { cd: 70, target: 'none', duration: 6, desc: 'Даёт иммунитет к магии и контролю на 6 секунд.' }),
    flavor: 'Король не слышит ни молитв, ни проклятий.',
  }),
  I('pipe', 'Трубка тайн', 3200, 'defense', 'pipe', '#8aa87a', { magicResist: 0.25, hp: 200 }, {
    active: ACT('Барьер магии', 'team_shield_magic', { cd: 60, target: 'none', radius: 10, value: 300, duration: 8, desc: 'Даёт союзникам рядом 300 магического щита на 8 секунд.' }),
    flavor: 'Дым от неё пахнет защитой.',
  }),
  I('lotus', 'Сфера лотоса', 3850, 'defense', 'lotus', '#7ac8a8', { armor: 5, manaRegen: 2, magicResist: 0.1 }, {
    active: ACT('Лотос', 'shield_dispel', { cd: 45, target: 'none', value: 320, duration: 7, desc: 'Снимает с себя негативные эффекты и даёт щит на 320.' }),
    flavor: 'Цветок, который не пачкается в грязи.',
  }),
  I('glimmer', 'Мерцающий плащ', 2150, 'defense', 'cloak', '#7ab8c8', { magicResist: 0.15 }, {
    active: ACT('Мерцание', 'invis_ally', { cd: 25, target: 'ally', range: 9, duration: 5, desc: 'Делает союзника невидимым на 5 секунд.' }),
    flavor: 'Свет проходит сквозь него, как сквозь дым.',
  }),
  I('aeon', 'Диск Эона', 3000, 'defense', 'disk', '#8a8ae0', { hp: 300, mana: 200 }, {
    active: ACT('Спасение', 'shield', { cd: 80, target: 'ally', range: 9, value: 550, duration: 6, desc: 'Даёт союзнику щит на 550 на 6 секунд.' }),
    flavor: 'Когда время заканчивается, он даёт ещё немного.',
  }),
  I('linkens', 'Сфера связи', 4800, 'defense', 'orb', '#a87ac8', { str: 10, agi: 10, int: 10, hpRegen: 5, spellBlock: 18 }, {
    secret: true, flavor: 'Она знает, что ты сделаешь, раньше тебя.',
  }),

  // ── Урон ──
  I('broadsword', 'Широкий меч', 1200, 'damage', 'sword', '#b8b0a0', { damage: 15 }, { flavor: 'Просто много стали.' }),
  I('claymore', 'Клеймор', 1400, 'damage', 'sword', '#c8c0b0', { damage: 20 }, { flavor: 'Им удобно рубить и неудобно носить.' }),
  I('demon_edge', 'Клинок демона', 2200, 'damage', 'sword', '#d86a5a', { damage: 35 }, { flavor: 'Кровавый след остаётся даже в воздухе.' }),
  I('sacred_relic', 'Священная реликвия', 3800, 'damage', 'relic', '#e0c05a', { damage: 55 }, { secret: true, flavor: 'Мощь, которую нельзя объяснить.' }),
  I('crystalys', 'Кристаллис', 2150, 'damage', 'crystal', '#8ad8e0', { damage: 20 }, {
    passive: { critChance: 0.2, critMult: 1.75 }, flavor: 'Удар находит слабое место сам.',
  }),
  I('daedalus', 'Дедал', 5100, 'damage', 'bow', '#e0a85a', { damage: 60 }, {
    passive: { critChance: 0.3, critMult: 2.0 }, secret: true, flavor: 'Каждый третий удар — приговор.',
  }),
  I('battle_fury', 'Ярость битвы', 4100, 'damage', 'axe', '#d8a05a', { damage: 45, hpRegen: 4 }, {
    passive: { cleave: 0.35 }, flavor: 'Один удар — много сердец.',
  }),
  I('desolator', 'Опустошитель', 3500, 'damage', 'scythe', '#c85a5a', { damage: 50 }, {
    passive: { armorBreakOnHit: 5, armorBreakDur: 5 }, flavor: 'Броня — это просто ещё одна надежда.',
  }),
  I('mkb', 'Боевая палица', 4700, 'damage', 'mace', '#d8c07a', { damage: 50, attackSpeed: 20 }, {
    passive: { bashChance: 0.25, bashDur: 1.0, bashDmg: 70, trueStrike: true }, secret: true, flavor: 'Не промахивается. Никогда.',
  }),
  I('skadi', 'Око Скади', 5300, 'damage', 'orb', '#7ac8e0', { str: 15, agi: 15, int: 15, hp: 300 }, {
    passive: { slowOnHit: 0.22, slowOnHitDur: 2 }, secret: true, flavor: 'Холод, который остаётся в крови.',
  }),
  I('satanic', 'Сатанический клинок', 5000, 'damage', 'sword', '#a83a4a', { damage: 50, lifesteal: 0.25 }, {
    active: ACT('Кровавый пир', 'lifesteal_burst', { cd: 35, target: 'none', duration: 6, value: 1.2, desc: 'Усиливает вампиризм на 100% на 6 секунд.' }),
    secret: true, flavor: 'Голод, который невозможно утолить.',
  }),
  I('butterfly', 'Бабочка', 5000, 'damage', 'feather', '#b8a0e0', { agi: 30, evasion: 0.35, attackSpeed: 30 }, {
    secret: true, flavor: 'Не пытайся поймать — просто смотри.',
  }),
  I('diffusal', 'Клинок раздора', 2500, 'damage', 'blade', '#8a9ae0', { agi: 10, damage: 18, manaBreak: 25 }, {
    active: ACT('Похищение разума', 'slow_target', { cd: 12, target: 'unit', range: 8, value: 0.5, duration: 4, desc: 'Замедляет цель на 50% на 4 секунды и сжигает ману при атаке.' }),
    flavor: 'Он пьёт чужие мысли.',
  }),
  I('abyssal', 'Абиссальный клинок', 6000, 'damage', 'sword', '#4a4a6a', { damage: 70, block: 40 }, {
    active: ACT('Бездна', 'stun', { cd: 35, target: 'unit', range: 3.5, duration: 2.2, value: 80, desc: 'Оглушает цель на 2.2 секунды и наносит 80 урона.' }),
    secret: true, flavor: 'Из бездны не возвращаются те, кого он коснулся.',
  }),
  I('nullifier', 'Обнулитель', 4300, 'damage', 'orb', '#8a6aa8', { damage: 40, armor: 5 }, {
    active: ACT('Печать пустоты', 'nullify', { cd: 30, target: 'unit', range: 8, duration: 5, desc: 'Снимает бонусы и замедляет цель на 40% на 5 секунд.' }),
    flavor: 'Всё, что было, больше не важно.',
  }),
  I('bloodthorn', 'Кровавый шип', 5800, 'damage', 'thorn', '#c85a7a', { int: 20, attackSpeed: 30 }, {
    active: ACT('Кровавое молчание', 'silence_amp', { cd: 30, target: 'unit', range: 8, duration: 5, value: 0.3, desc: 'Заставляет цель замолчать и получать на 30% больше урона 5 секунд.' }),
    secret: true, flavor: 'Он цветёт только на поле боя.',
  }),
  I('maelstrom', 'Маэльстром', 2800, 'damage', 'bolt', '#7ac8e0', { damage: 15, attackSpeed: 25 }, {
    passive: { chainLightning: { chance: 0.25, damage: 80, jumps: 3 } }, flavor: 'Гроза в кармане.',
  }),
  I('mjollnir', 'Мьёльнир', 5500, 'damage', 'hammer', '#8ad8e0', { damage: 30, attackSpeed: 40 }, {
    passive: { chainLightning: { chance: 0.3, damage: 140, jumps: 4 } },
    active: ACT('Громовой щит', 'shield', { cd: 25, target: 'none', value: 300, duration: 5, desc: 'Даёт щит на 300 и при атаке бьёт молнией.' }),
    secret: true, flavor: 'Молот, который слышно за горизонтом.',
  }),
  I('basher', 'Сокрушитель', 2800, 'damage', 'mace', '#b89a6a', { damage: 20 }, {
    passive: { bashChance: 0.25, bashDur: 1.2, bashDmg: 45 }, flavor: 'Голова болит даже после боя.',
  }),
  I('echo_sabre', 'Клинок эха', 2500, 'damage', 'sword', '#a8b8c8', { str: 15, damage: 20, attackSpeed: 15 }, {
    passive: { slowOnHit: 0.25, slowOnHitDur: 1.5 }, flavor: 'Второй удар приходит из прошлого.',
  }),
  I('moon_shard', 'Лунный осколок', 4000, 'damage', 'moon', '#c8d4ff', { attackSpeed: 30, attackRange: 1.2, vision: 2 }, {
    secret: true, flavor: 'Осколок луны в награду за меткость.',
  }),
];
