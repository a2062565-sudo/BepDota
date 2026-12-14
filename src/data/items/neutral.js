import { I, ACT } from './common.js';

// Нейтральные предметы выпадают из нейтральных крипов и занимают отдельный слот.
export const NEUTRALS = [
  I('n_occult', 'Оккультный браслет', 0, 'neutral', 'bracelet', '#8ab8c8', { str: 3, agi: 3, int: 3, manaRegen: 0.8 }, { neutral: true, tier: 1, flavor: 'Найден в гнезде, которого нет на карте.' }),
  I('n_mask', 'Одержимая маска', 0, 'neutral', 'mask', '#c87a7a', { lifesteal: 0.12, attackSpeed: 10 }, { neutral: true, tier: 1, flavor: 'Она улыбается, когда её надевают.' }),
  I('n_broom', 'Метла ведьмы', 0, 'neutral', 'broom', '#a8c87a', { moveSpeed: 0.08, hpRegen: 2 }, { neutral: true, tier: 1, flavor: 'Летает невысоко, зато быстро.' }),
  I('n_heart', 'Сердце океана', 0, 'neutral', 'heart', '#7aa8d8', { hp: 150, mana: 100 }, { neutral: true, tier: 1, flavor: 'В нём слышен прибой чужого мира.' }),
  I('n_vambrace', 'Наруч', 0, 'neutral', 'armor', '#b88a6a', { armor: 5, str: 5 }, { neutral: true, tier: 2, flavor: 'Снят с павшего стража.' }),
  I('n_gossamer', 'Паутинный плащ', 0, 'neutral', 'cloak', '#b8a8c8', { evasion: 0.15, moveSpeed: 0.05 }, { neutral: true, tier: 2, flavor: 'Почти невесом.' }),
  I('n_claw', 'Коготь беса', 0, 'neutral', 'claw', '#c87a5a', { damage: 20, attackSpeed: 10 }, { neutral: true, tier: 2, flavor: 'Ещё тёплый.' }),
  I('n_aquila', 'Орлиное кольцо', 0, 'neutral', 'ring', '#c8b87a', { armor: 2, manaRegen: 1, aura: { stats: { armor: 1, damage: 8 } } }, { neutral: true, tier: 2, flavor: 'Хранит гордость павшего орла.' }),
  I('n_titan', 'Осколок титана', 0, 'neutral', 'stone', '#a8c8b8', { statusResist: 0.2, damage: 20, hp: 150 }, { neutral: true, tier: 3, flavor: 'В нём застыла секунда чужой ярости.' }),
  I('n_spider', 'Маска паука', 0, 'neutral', 'mask', '#a87ac8', { attackSpeed: 35, evasion: 0.15 }, { neutral: true, tier: 3, flavor: 'Восемь глаз видят все восемь сторон.' }),
  I('n_storm', 'Штормовой шар', 0, 'neutral', 'orb', '#8ad8e0', { moveSpeed: 0.1, chainLightning: { chance: 0.25, damage: 90, jumps: 3 } }, { neutral: true, tier: 3, flavor: 'Внутри бьётся маленькая гроза.' }),
  I('n_idol', 'Запретный идол', 0, 'neutral', 'idol', '#b88ae0', { spellAmp: 0.15, mana: 200, int: 10 }, { neutral: true, tier: 3, flavor: 'Не смотри на него слишком долго.' }),
  I('n_apex', 'Вершина', 0, 'neutral', 'crown', '#e0c05a', { str: 12, agi: 12, int: 12 }, { neutral: true, tier: 4, flavor: 'Венец мира, который уже закончился.' }),
  I('n_fang', 'Клык пустоты', 0, 'neutral', 'fang', '#8a6aa8', { damage: 30, armorBreakOnHit: 6, armorBreakDur: 5 }, { neutral: true, tier: 4, flavor: 'Он кусает не плоть, а саму защиту.' }),
  I('n_sky', 'Падшее небо', 0, 'neutral', 'star', '#c8b8ff', { spellAmp: 0.2, cdr: 0.1, mana: 300 }, { neutral: true, tier: 4, flavor: 'Кусочек неба, упавший слишком далеко.' }),
  I('n_mirror', 'Зеркальный щит', 0, 'neutral', 'shield', '#a8c8e0', { block: 40, magicResist: 0.2 }, { neutral: true, tier: 4, flavor: 'Отражает то, чего не должно быть.' }),
];

export const SPECIAL_ITEMS = [
  I('aegis', 'Эгида бессмертия', 0, 'artifact', 'aegis', '#e0d8a0', {}, {
    special: true, flavor: 'Один раз смерть отступает.',
  }),
  I('cheese', 'Сыр Рошана', 0, 'consumable', 'cheese', '#e0c87a', {}, {
    special: true, consumable: true,
    active: ACT('Съесть', 'heal', { cd: 0, target: 'none', value: 2500, desc: 'Восстанавливает 2500 здоровья и 1500 маны.' }),
    flavor: 'Пахнет легендой и немного ногами.',
  }),
];
