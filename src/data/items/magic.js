import { I, ACT } from './common.js';

// Магия.
export const MAGIC = [
  I('aether_lens', 'Эфирная линза', 2200, 'magic', 'lens', '#8ac8e0', { int: 12, mana: 300, manaRegen: 1.5, spellAmp: 0.1, castRange: 2 }, { flavor: 'Мир становится ближе, когда смотришь сквозь неё.' }),
  I('kaya', 'Кая', 1950, 'magic', 'staff', '#b87ae0', { int: 16, spellAmp: 0.12, manaRegen: 1 }, { flavor: 'Колдовская древесина, которая помнит заклинания.' }),
  I('sange', 'Санге', 2000, 'magic', 'sword', '#d87a6a', { str: 16, statusResist: 0.15 }, { flavor: 'Сила, которая не терпит чужой воли.' }),
  I('yasha', 'Яша', 2000, 'magic', 'blade', '#7ac87a', { agi: 16, moveSpeed: 0.08, attackSpeed: 15 }, { flavor: 'Ветер под ногами.' }),
  I('sange_yasha', 'Санге и Яша', 4100, 'artifact', 'dualblade', '#d8986a', { str: 16, agi: 16, moveSpeed: 0.1, attackSpeed: 25, statusResist: 0.2 }, { flavor: 'Два клинка, одна судьба.' }),
  I('kaya_yasha', 'Кая и Яша', 4100, 'artifact', 'dualblade', '#b88ad8', { int: 16, agi: 16, moveSpeed: 0.08, spellAmp: 0.15 }, { flavor: 'Скорость и магия сплетены в одно.' }),
  I('ethereal_blade', 'Эфирный клинок', 3500, 'magic', 'ghostblade', '#9ad8e0', { agi: 10, int: 10 }, {
    active: ACT('Эфирный удар', 'nuke_slow', { cd: 20, target: 'unit', range: 9, value: 300, duration: 3.5, desc: 'Наносит 300 магического урона и замедляет на 50% на 3.5 секунды.' }),
    flavor: 'Клинок проходит сквозь плоть и оставляет холод.',
  }),
  I('destruction_staff', 'Посох разрушения', 3200, 'magic', 'staff', '#d86ae0', { int: 15, spellAmp: 0.1 }, {
    active: ACT('Разрушение', 'nuke', { cd: 30, target: 'unit', range: 9, value: 420, desc: 'Наносит 420 магического урона цели.' }),
    flavor: 'Одно слово — и от башни остаётся пыль.',
  }),
  I('orchid', 'Орхидея', 3200, 'magic', 'flower', '#c87ae0', { int: 20, manaRegen: 2, damage: 15 }, {
    active: ACT('Молчание', 'silence', { cd: 18, target: 'unit', range: 8, duration: 5, desc: 'Заставляет цель замолчать на 5 секунд.' }),
    flavor: 'Красивый цветок, который душит слова.',
  }),
  I('sheepstick', 'Посох овцы', 5200, 'magic', 'sheep', '#e0c87a', { int: 30, mana: 300, manaRegen: 3 }, {
    active: ACT('Превращение', 'hex', { cd: 40, target: 'unit', range: 8, duration: 3.5, desc: 'Превращает врага в овцу на 3.5 секунды: он не может атаковать и колдовать.' }),
    secret: true, flavor: 'Бее. Это всё, что осталось от великого воина.',
  }),
  I('refresher', 'Обновитель', 5000, 'magic', 'orb', '#c8b8e8', { int: 20, manaRegen: 3, hp: 200 }, {
    active: ACT('Обновление', 'refresher', { cd: 180, target: 'none', desc: 'Мгновенно сбрасывает перезарядку всех способностей и предметов.' }),
    secret: true, flavor: 'Время — это ресурс, если умеешь его просить.',
  }),
  I('octarine', 'Октариновое ядро', 5000, 'magic', 'core', '#a87ae0', { int: 25, hp: 200, mana: 250, cdr: 0.25, spellLifesteal: 0.2 }, {
    secret: true, flavor: 'Сердце мага, которое бьётся быстрее реальности.',
  }),
  I('aghanims', 'Скипетр Агханима', 4200, 'artifact', 'scepter', '#e0b05a', { str: 10, agi: 10, int: 10, hp: 200, mana: 200, spellAmp: 0.15, ultCdr: 0.25 }, {
    flavor: 'Усиливает ультимейт героя и сокращает его перезарядку.',
  }),
  I('aghanims_shard', 'Осколок Агханима', 1400, 'artifact', 'shard', '#c8a0e0', { str: 6, agi: 6, int: 6, cdr: 0.1 }, {
    flavor: 'Маленькая часть большой силы.',
  }),
  I('wind_waker', 'Пробудитель ветра', 6800, 'magic', 'wand', '#a8e0d8', { int: 20, moveSpeed: 0.1 }, {
    active: ACT('Ветряной сон', 'cyclone_self', { cd: 25, target: 'none', duration: 2.5, desc: 'Поднимает героя в воздух на 2.5 секунды, делая неуязвимым.' }),
    secret: true, flavor: 'Ветер уносит прочь от неприятностей.',
  }),
  I('cyclone', 'Эульский скипетр', 2850, 'magic', 'cyclone', '#9ac8d8', { int: 10, manaRegen: 2, moveSpeed: 0.05 }, {
    active: ACT('Циклон', 'cyclone', { cd: 25, target: 'unit', range: 8, duration: 2.5, desc: 'Поднимает цель в воздух на 2.5 секунды.' }),
    flavor: 'Круговорот, из которого не выйти.',
  }),
  I('atos', 'Посох Атоса', 2200, 'magic', 'rod', '#8ab87a', { int: 12, hp: 150, mana: 200 }, {
    active: ACT('Корни', 'root', { cd: 18, target: 'unit', range: 8, duration: 2.5, desc: 'Обездвиживает цель на 2.5 секунды.' }),
    flavor: 'Корни прорастают сквозь камень.',
  }),
  I('void_ring', 'Кольцо пустоты', 2900, 'magic', 'ring', '#8a7ae0', { int: 15, mana: 200, spellAmp: 0.12 }, {
    active: ACT('Пустота', 'mana_burn', { cd: 20, target: 'unit', range: 8, value: 280, duration: 3, desc: 'Сжигает 280 маны цели, наносит урон и замедляет.' }),
    flavor: 'В пустоте нет ни маны, ни надежды.',
  }),
];

// Поддержка, мобильность и экономика.
export const UTILITY = [
  I('blink', 'Кинжал-телепорт', 2250, 'utility', 'dagger', '#c8a05a', {}, {
    active: ACT('Мерцание', 'blink', { cd: 15, target: 'point', range: 10, desc: 'Мгновенно телепортирует героя на расстояние до 10 метров.' }),
    flavor: 'Один шаг — и ты уже не там.',
  }),
  I('force', 'Посох силы', 2200, 'utility', 'staff', '#7ac8a8', { int: 10, manaRegen: 1 }, {
    active: ACT('Толчок', 'force', { cd: 20, target: 'ally', range: 9, value: 5, desc: 'Отталкивает союзника на 5 метров вперёд.' }),
    flavor: 'Иногда лучшая помощь — это пинок.',
  }),
  I('solar_crest', 'Солнечный гребень', 2500, 'utility', 'crest', '#e0c05a', { armor: 6, manaRegen: 2 }, {
    active: ACT('Благословение', 'buff_ally', { cd: 15, target: 'ally', range: 9, duration: 6, value: 8, value2: 0.2, desc: 'Даёт союзнику +8 брони и +20% скорости на 6 секунд.' }),
    flavor: 'Луч солнца в металле.',
  }),
  I('medallion', 'Медальон отваги', 1100, 'utility', 'medal', '#c8b87a', { armor: 3, manaRegen: 1 }, {
    active: ACT('Проклятие брони', 'armor_break', { cd: 12, target: 'unit', range: 8, value: 5, duration: 5, desc: 'Снижает броню цели на 5 на 5 секунд.' }),
    flavor: 'Награда за смелость или метка жертвы.',
  }),
  I('urn', 'Урна душ', 850, 'utility', 'urn', '#8ac87a', { str: 5, manaRegen: 1 }, {
    active: ACT('Душа', 'urn', { cd: 12, target: 'unit', range: 9, value: 160, desc: 'Исцеляет союзника на 160 или наносит 160 урона врагу.' }),
    flavor: 'Собирает то, что осталось после смерти.',
  }),
  I('spirit_vessel', 'Сосуд духа', 2800, 'utility', 'urn', '#b87a9a', { str: 10, armor: 5, hp: 200 }, {
    active: ACT('Духовная порча', 'vessel', { cd: 20, target: 'unit', range: 9, value: 250, duration: 4, desc: 'Наносит 250 урона за 4 секунды и замедляет цель.' }),
    flavor: 'В сосуде плещется чужое страдание.',
  }),
  I('drums', 'Барабаны войны', 1650, 'utility', 'drum', '#c88a5a', { str: 5, agi: 5, int: 5, moveSpeed: 0.08, attackSpeed: 15 }, {
    active: ACT('Боевой ритм', 'team_buff', { cd: 40, target: 'none', radius: 9, duration: 6, value: 0.15, value2: 25, desc: 'Даёт союзникам рядом +15% скорости и +25 скорости атаки на 6 секунд.' }),
    flavor: 'Ритм, под который удобно убивать.',
  }),
  I('mekansm', 'Мекансм', 1800, 'utility', 'mekansm', '#8ac8a0', { armor: 4, hp: 150 }, {
    active: ACT('Исцеление', 'team_heal', { cd: 45, target: 'none', radius: 8, value: 260, desc: 'Исцеляет союзников рядом на 260.' }),
    flavor: 'Свет, который не спрашивает имён.',
  }),
  I('guardian_greaves', 'Сапоги стража', 4950, 'artifact', 'boots', '#a8c8a0', { armor: 6, hp: 300, moveSpeed: 0.1, manaRegen: 3 }, {
    active: ACT('Спасение', 'team_heal_mana', { cd: 50, target: 'none', radius: 9, value: 320, value2: 220, desc: 'Исцеляет союзников на 320, восстанавливает 220 маны и снимает негативные эффекты.' }),
    flavor: 'Последний шаг к тем, кому нужна помощь.',
  }),
  I('arcane_boots', 'Арканные ботинки', 1400, 'utility', 'boot', '#8a9ae0', { moveSpeed: 0.1, mana: 150 }, {
    active: ACT('Мана', 'restore_mana', { cd: 35, target: 'none', radius: 7, value: 200, desc: 'Восстанавливает 200 маны себе и союзникам рядом.' }),
    flavor: 'Шаги, оставляющие следы из искр.',
  }),
  I('phase_boots', 'Фазовые ботинки', 1500, 'utility', 'boot', '#c8a87a', { moveSpeed: 0.1, armor: 3, damage: 10 }, {
    active: ACT('Фаза', 'phase', { cd: 12, target: 'none', duration: 4, value: 0.18, desc: 'Даёт +18% скорости и позволяет проходить сквозь юнитов 4 секунды.' }),
    flavor: 'Между шагами есть зазор.',
  }),
  I('power_treads', 'Силовые ботинки', 1400, 'utility', 'boot', '#b88a5a', { moveSpeed: 0.07, attackSpeed: 30 }, { flavor: 'Каждый шаг — удар.' }),
  I('tranquil', 'Спокойные ботинки', 925, 'utility', 'boot', '#a8b8a8', { moveSpeed: 0.12, armor: 3, hpRegen: 6 }, { flavor: 'Тишина в ногах и в голове.' }),
  I('boots_travel', 'Ботинки путешественника', 2500, 'utility', 'boot', '#c8b87a', { moveSpeed: 0.16 }, {
    active: ACT('Телепорт', 'tp', { cd: 45, target: 'none', duration: 2, desc: 'Через 2 секунды возвращает на фонтан.' }),
    flavor: 'Дорога сама стелется под ноги.',
  }),
  I('midas', 'Рука Мидаса', 2200, 'utility', 'hand', '#e0c05a', { attackSpeed: 30 }, {
    active: ACT('Золото', 'gold', { cd: 90, target: 'none', value: 180, desc: 'Превращает время в 180 золота.' }),
    flavor: 'Осторожно с тем, к чему прикасаешься.',
  }),
  I('dominator', 'Шлем повелителя', 2400, 'utility', 'helm', '#b85a5a', { hp: 200, armor: 3 }, {
    active: ACT('Подчинение', 'summon', { cd: 60, target: 'none', duration: 50, summon: 'dominated', desc: 'Призывает подчинённого зверя, который сражается за вас.' }),
    flavor: 'Звери понимают силу лучше людей.',
  }),
  I('soul_ring', 'Кольцо души', 800, 'utility', 'ring', '#a87a9a', { str: 5, hp: 100 }, {
    active: ACT('Жертва', 'hp_to_mana', { cd: 20, target: 'none', value: 150, value2: 200, desc: 'Превращает 150 здоровья в 200 маны.' }),
    flavor: 'Кровь помнит, как быть мыслью.',
  }),
  I('shadow_blade', 'Клинок тени', 3000, 'utility', 'blade', '#7a6a9a', { damage: 25, attackSpeed: 20 }, {
    active: ACT('Скрытность', 'invis', { cd: 20, target: 'none', duration: 5, value: 0.15, desc: 'Делает героя невидимым на 5 секунд и даёт +15% скорости.' }),
    flavor: 'Тень идёт впереди клинка.',
  }),
];
