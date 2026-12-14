// Косметика BepDota: скины-палитры, титулы и рамки профиля.
// Всё генерируется процедурно и хранится в IndexedDB.

export const SKINS = [
  {
    id: 'skin_ember', name: 'Пламя Авангарда', tag: 'Огонь', cost: 900,
    palette: { primary: '#7e2a20', secondary: '#ff7a35', cloth: '#2b1210', metal: '#c9a86a', glow: '#ff8a45' },
    desc: 'Раскалённая броня и угли, тлеющие в каждом шве.',
  },
  {
    id: 'skin_frost', name: 'Ледяной Клинок', tag: 'Лёд', cost: 900,
    palette: { primary: '#2d5a78', secondary: '#9fe8ff', cloth: '#14283a', metal: '#c8e4f0', glow: '#8fe4ff' },
    desc: 'Доспехи, выкованные в вечной мерзлоте северных пиков.',
  },
  {
    id: 'skin_venom', name: 'Токсичный Удел', tag: 'Токсин', cost: 1100,
    palette: { primary: '#3d5c22', secondary: '#a8ff4a', cloth: '#1b2612', metal: '#b8b070', glow: '#9cff5a' },
    desc: 'Ядовитая зелень, от которой стынет кровь у врагов.',
  },
  {
    id: 'skin_void', name: 'Пустотный Разлом', tag: 'Пустота', cost: 1400,
    palette: { primary: '#3a2458', secondary: '#c08aff', cloth: '#160f22', metal: '#8a70b0', glow: '#b07aff' },
    desc: 'Ткань, прошитая нитями пустоты между мирами.',
  },
  {
    id: 'skin_gold', name: 'Золотой Лорд', tag: 'Золото', cost: 1600,
    palette: { primary: '#8a681f', secondary: '#ffe08a', cloth: '#3a2a10', metal: '#ffd75a', glow: '#ffe9a0' },
    desc: 'Позолоченные доспехи для тех, кто не считает золото.',
  },
  {
    id: 'skin_blood', name: 'Багровый Ритуал', tag: 'Кровь', cost: 1200,
    palette: { primary: '#6e1a28', secondary: '#ff5a6a', cloth: '#24090e', metal: '#a06058', glow: '#ff4a5a' },
    desc: 'Красное, как закат над полем последней битвы.',
  },
  {
    id: 'skin_moon', name: 'Лунное Полотно', tag: 'Луна', cost: 1300,
    palette: { primary: '#40507a', secondary: '#e0e8ff', cloth: '#1a2036', metal: '#d8e4ff', glow: '#d8e4ff' },
    desc: 'Серебристые одеяния, светящиеся в темноте, как луна.',
  },
  {
    id: 'skin_jade', name: 'Нефритовый Страж', tag: 'Джунгли', cost: 1000,
    palette: { primary: '#2a6048', secondary: '#8affc8', cloth: '#14261e', metal: '#b8d8b0', glow: '#8affc8' },
    desc: 'Нефрит и лианы — броня тех, кто сросся с джунглями.',
  },
  {
    id: 'skin_storm', name: 'Грозовой Клинок', tag: 'Шторм', cost: 1500,
    palette: { primary: '#2a4a6e', secondary: '#8fe8ff', cloth: '#101e2e', metal: '#a8c8e0', glow: '#8fe8ff' },
    desc: 'В каждом ударе слышен раскат далёкого грома.',
  },
  {
    id: 'skin_sand', name: 'Песчаный Фараон', tag: 'Пустыня', cost: 1200,
    palette: { primary: '#8a6a38', secondary: '#ffe0a0', cloth: '#3a2a18', metal: '#e8c890', glow: '#ffe0a0' },
    desc: 'Древние бинты и золото забытых династий.',
  },
  {
    id: 'skin_abyss', name: 'Глубинный Ужас', tag: 'Бездна', cost: 1350,
    palette: { primary: '#1e4a52', secondary: '#5fffd8', cloth: '#0c2226', metal: '#70b8b0', glow: '#5fffd8' },
    desc: 'Чешуя и кораллы, поднятые со дна бездонного океана.',
  },
  {
    id: 'skin_ashen', name: 'Пепельный Призрак', tag: 'Пепел', cost: 800,
    palette: { primary: '#4a4a4a', secondary: '#d8d8d8', cloth: '#1e1e1e', metal: '#a0a0a0', glow: '#cfd8e0' },
    desc: 'Серый пепел сгоревших королевств на плечах.',
  },
];

export const TITLES = [
  { id: 'title_rookie', name: 'Новобранец', cost: 0, desc: 'Каждый путь начинается с первого шага.' },
  { id: 'title_hunter', name: 'Охотник за головами', cost: 300, desc: 'Награда за 10 убийств героев.' },
  { id: 'title_guardian', name: 'Хранитель Линий', cost: 500, desc: 'Награда за 25 побед.' },
  { id: 'title_archmage', name: 'Архимаг', cost: 800, desc: 'Награда за 1000 убийств крипов.' },
  { id: 'title_legend', name: 'Живая Легенда', cost: 1500, desc: 'Для тех, кто пережил тысячу сражений.' },
  { id: 'title_immortal', name: 'Бессмертный', cost: 2000, desc: 'Только для величайших полководцев.' },
];

export const AVATAR_COLORS = [
  '#e3c06a', '#8fe0ff', '#ff8a6a', '#a8ff9f', '#c8a0ff', '#ff9ad8', '#ffe08a', '#8fe0c0',
];

export const SKIN_BY_ID = Object.fromEntries(SKINS.map(s => [s.id, s]));
export const TITLE_BY_ID = Object.fromEntries(TITLES.map(t => [t.id, t]));

export function equippedSkin(cosmetics, heroId) {
  const id = cosmetics?.equipped?.[heroId];
  return id ? SKIN_BY_ID[id] || null : null;
}

export function paletteForHero(cosmetics, heroId) {
  const skin = equippedSkin(cosmetics, heroId);
  return skin ? skin.palette : null;
}

export function titleFor(cosmetics) {
  return TITLE_BY_ID[cosmetics?.title] || TITLE_BY_ID.title_rookie;
}

// Краткая сводка дневных заданий PLUS.
export const PLUS_QUESTS = [
  { id: 'daily_win', name: 'Одержите 1 победу', target: 1, reward: 120, field: 'wins' },
  { id: 'daily_kills', name: 'Совершите 15 убийств героев', target: 15, reward: 100, field: 'kills' },
  { id: 'daily_games', name: 'Сыграйте 3 матча', target: 3, reward: 90, field: 'games' },
];
