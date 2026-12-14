import { I, ACT } from './common.js';

// Стартовые предметы, расходники и базовые атрибуты.
export const BASICS = [
  I('tango', 'Танго', 90, 'consumable', 'leaf', '#7fc86a', {}, {
    consumable: true,
    active: ACT('Съесть дерево', 'tango', { cd: 0, target: 'none', value: 140, duration: 10, desc: 'Съедает ближайшее дерево и восстанавливает 140 здоровья за 10 секунд.' }),
    flavor: 'Сладкая кора лечит раны и портит лес.',
  }),
  I('potion', 'Лечебное зелье', 110, 'consumable', 'potion', '#e07a7a', {}, {
    consumable: true,
    active: ACT('Выпить', 'heal_over_time', { cd: 0, target: 'none', value: 400, duration: 8, desc: 'Восстанавливает 400 здоровья за 8 секунд.' }),
    flavor: 'Пахнет травами и отчаянием.',
  }),
  I('clarity', 'Клэрити', 60, 'consumable', 'mana', '#6a9ae0', {}, {
    consumable: true,
    active: ACT('Выпить', 'mana_over_time', { cd: 0, target: 'none', value: 250, duration: 10, desc: 'Восстанавливает 250 маны за 10 секунд.' }),
    flavor: 'Вода из подземного источника. На вкус как мысли.',
  }),
  I('tp_scroll', 'Свиток телепорта', 90, 'consumable', 'scroll', '#d8c07a', {}, {
    consumable: true,
    active: ACT('Телепорт', 'tp', { cd: 0, target: 'none', duration: 3, desc: 'Через 3 секунды телепортирует героя на фонтан своей базы.' }),
    flavor: 'Расстояние — понятие для тех, у кого есть время.',
  }),
  I('branches', 'Железная ветка', 55, 'early', 'twig', '#a88a5a', { str: 1, agi: 1, int: 1 }, { flavor: 'Маленькая, но гордая часть дерева.' }),
  I('circlet', 'Обруч', 155, 'early', 'ring', '#c8a05a', { str: 2, agi: 2, int: 2 }, { flavor: 'Простое украшение с удивительной силой.' }),
  I('quelling_blade', 'Успокаивающий клинок', 130, 'early', 'blade', '#a8b0b0', { damage: 8 }, {
    passive: { treeChop: true }, flavor: 'Рубит деревья и вражеские надежды.',
  }),
  I('stout_shield', 'Крепкий щит', 200, 'early', 'shield', '#a88a6a', { block: 18 }, { flavor: 'Дуб, железо и немного удачи.' }),
  I('magic_stick', 'Волшебная палочка', 200, 'early', 'wand', '#d8b84a', { str: 1, agi: 1, int: 1 }, {
    active: ACT('Заряд', 'heal', { cd: 14, target: 'none', value: 160, desc: 'Мгновенно восстанавливает 160 здоровья.' }),
    flavor: 'Работает лучше, когда рядом кто-то страдает.',
  }),
  I('observer_ward', 'Обзорный тотем', 100, 'consumable', 'ward', '#7ac8a0', {}, {
    consumable: true,
    active: ACT('Установить', 'ward', { cd: 0, target: 'point', range: 9, value: 1, duration: 360, wardType: 'observer', desc: 'Устанавливает невидимый тотем с обзором на 6 минут.' }),
    flavor: 'Смотрит туда, куда не смотрят герои.',
  }),
  I('sentry_ward', 'Сентри-тотем', 110, 'consumable', 'sentry', '#a8d87a', {}, {
    consumable: true,
    active: ACT('Установить', 'ward', { cd: 0, target: 'point', range: 9, value: 1, duration: 300, wardType: 'sentry', desc: 'Устанавливает тотем, раскрывающий невидимых врагов на 5 минут.' }),
    flavor: 'Видит то, чего нет. Или то, что не должно быть.',
  }),
  I('smoke', 'Дым войны', 80, 'consumable', 'smoke', '#9a9a9a', {}, {
    consumable: true,
    active: ACT('Использовать', 'invis_team', { cd: 0, target: 'none', value: 1, duration: 14, desc: 'Делает всех союзников рядом невидимыми на 14 секунд. Атака раскрывает.' }),
    flavor: 'Завеса, за которой начинается охота.',
  }),
  I('bottle', 'Бутылка', 650, 'consumable', 'bottle', '#7ac8c8', { hpRegen: 1, manaRegen: 1 }, {
    charges: 3, maxCharges: 3,
    active: ACT('Глоток', 'bottle', { cd: 0, target: 'none', value: 250, value2: 150, charges: 1, desc: 'Восстанавливает 250 здоровья и 150 маны. Заряжается у фонтана и рун.' }),
    flavor: 'В ней плещется что-то древнее.',
  }),
  I('boots', 'Ботинки', 450, 'early', 'boot', '#b89a6a', { moveSpeed: 0.1 }, { flavor: 'Простые, но быстрые.' }),
  I('gloves', 'Перчатки ловкости', 500, 'early', 'glove', '#c88a5a', { attackSpeed: 25 }, { flavor: 'Руки должны успевать за мыслями.' }),
  I('ring_prot', 'Кольцо защиты', 175, 'early', 'ring', '#9aa8b8', { armor: 2 }, { flavor: 'Тонкое кольцо, толстая защита.' }),
  I('solar_stone', 'Солнечный камень', 300, 'early', 'sunstone', '#e0b05a', { hpRegen: 4 }, { flavor: 'Тёплый даже в самую холодную ночь.' }),

  // ── Атрибуты ──
  I('gauntlets', 'Рукавицы силы', 450, 'attr', 'fist', '#d86a5a', { str: 8 }, { flavor: 'Кулаки, которые не знают усталости.' }),
  I('slippers', 'Туфли ловкости', 450, 'attr', 'boot', '#7ac87a', { agi: 8 }, { flavor: 'Почти невесомые.' }),
  I('mantle', 'Мантия интеллекта', 450, 'attr', 'robe', '#6a9ae0', { int: 8 }, { flavor: 'Ткань, пропитанная знаниями.' }),
  I('ogre_axe', 'Топор огра', 1000, 'attr', 'axe', '#c86a5a', { str: 15 }, { flavor: 'Им рубили деревья и черепа.' }),
  I('blade_alacrity', 'Клинок скорости', 1000, 'attr', 'blade', '#7ac87a', { agi: 15 }, { flavor: 'Легче пера, острее слова.' }),
  I('staff_wizardry', 'Посох чародея', 1000, 'attr', 'staff', '#8a9ae0', { int: 15 }, { flavor: 'Проводит не только ману.' }),
  I('reaver', 'Разрушитель', 2800, 'attr', 'hammer', '#d85a4a', { str: 25 }, { flavor: 'Тяжёлое наследие великанов.' }),
  I('eaglesong', 'Песня орла', 2800, 'attr', 'feather', '#6ac87a', { agi: 25 }, { flavor: 'Скорость, которую слышно.' }),
  I('mystic_staff', 'Мистический посох', 2800, 'attr', 'staff', '#7a7ae0', { int: 25 }, { flavor: 'Хранит чужие тайны.' }),
  I('ultimate_orb', 'Ультимативный шар', 2100, 'attr', 'orb', '#d8b85a', { str: 10, agi: 10, int: 10 }, { flavor: 'Маленькая вселенная в стекле.' }),
  I('crown', 'Корона', 1200, 'attr', 'crown', '#e0c05a', { str: 8, agi: 8, int: 8 }, { flavor: 'Тяжела голова, но крепка шея.' }),
  I('point_booster', 'Усилитель жизни', 1200, 'attr', 'heart', '#d86a7a', { hp: 200 }, { flavor: 'Бьётся громче с каждым ударом.' }),
  I('energy_booster', 'Энергетический кристалл', 900, 'attr', 'crystal', '#6a9ae0', { mana: 250 }, { flavor: 'Кристаллизованная мысль.' }),
  I('vitality_booster', 'Кристалл жизненности', 1100, 'attr', 'crystal', '#c86a7a', { hp: 300 }, { flavor: 'В нём пульсирует чужое сердце.' }),
  I('soul_booster', 'Кристалл души', 1000, 'attr', 'orb', '#8a6ac8', { hp: 200, mana: 150 }, { flavor: 'Две силы в одном сосуде.' }),
  I('ring_health', 'Кольцо здоровья', 700, 'attr', 'ring', '#c87a6a', { hpRegen: 5 }, { flavor: 'Медленно, но верно.' }),
  I('void_stone', 'Камень пустоты', 700, 'attr', 'stone', '#6a7ac8', { manaRegen: 1.8 }, { flavor: 'Пьёт тишину и отдаёт силу.' }),
  I('ring_basilius', 'Кольцо Василиска', 425, 'utility', 'ring', '#7aa8c8', { armor: 2, manaRegen: 0.8 }, {
    passive: { aura: { stats: { armor: 1.2 } } }, flavor: 'Даже враги рядом чувствуют себя увереннее.',
  }),
  I('headdress', 'Повязка', 425, 'utility', 'helm', '#b8a87a', { hpRegen: 2 }, {
    passive: { aura: { stats: { hpRegen: 1.2 } } }, flavor: 'Тепло для всей команды.',
  }),
];
