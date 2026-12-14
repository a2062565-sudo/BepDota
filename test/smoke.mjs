// Быстрый статический и логический смоук-тест BepDota.
// Запуск: npm test
import assert from 'node:assert/strict';
import { HEROES, HERO_BY_ID } from '../src/data/heroes.js';
import { ALL_ITEMS, ITEM_BY_ID, SHOP_ITEMS, NEUTRAL_ITEMS } from '../src/data/items.js';
import { NavGrid } from '../src/game/nav.js';
import { lanePoint, LANES, RADIANT_FOUNTAIN, DIRE_FOUNTAIN, CAMPS } from '../src/map/terrain.js';
import { QUESTS, SKINS, TITLES, paletteForHero } from '../src/data/cosmetics.js';

let checks = 0;
function check(cond, message) {
  checks++;
  assert.ok(cond, message);
}

// ── Герои ──────────────────────────────────────────────────────────────
check(HEROES.length === 50, `Ожидалось 50 героев, получено ${HEROES.length}`);
check(new Set(HEROES.map(h => h.id)).size === 50, 'ID героев должны быть уникальны');
const knownKinds = new Set([
  'nuke', 'projectile', 'skillshot', 'aoe', 'nova', 'buff', 'heal', 'blink',
  'summon', 'passive', 'global', 'dot_area', 'chain', 'meteor', 'execute',
  'trap', 'shield',
]);
const attrs = { str: 0, agi: 0, int: 0 };
for (const hero of HEROES) {
  attrs[hero.attr]++;
  check(!!HERO_BY_ID[hero.id], `Герой ${hero.id} не попал в индекс`);
  check(Array.isArray(hero.roles) && hero.roles.length > 0, `${hero.id}: нет ролей`);
  check(hero.abilities.length === 4, `${hero.id}: должно быть 4 способности`);
  check(hero.abilities.filter(a => a.ult).length === 1, `${hero.id}: должен быть ровно один ультимейт`);
  for (const [i, a] of hero.abilities.entries()) {
    check(!!a.name, `${hero.id}[${i}]: нет имени`);
    check(knownKinds.has(a.kind), `${hero.id}[${i}]: неизвестный вид ${a.kind}`);
    check(['unit', 'ally', 'point', 'none', 'passive'].includes(a.target), `${hero.id}[${i}]: цель ${a.target}`);
    check(Array.isArray(a.mana) && a.mana.length === a.maxLevel, `${hero.id}[${i}]: mana не по уровням`);
    check(Array.isArray(a.cd) && a.cd.length === a.maxLevel, `${hero.id}[${i}]: cd не по уровням`);
    if (a.dmg) check(Array.isArray(a.dmg) && a.dmg.length === a.maxLevel, `${hero.id}[${i}]: dmg не по уровням`);
    if (a.heal) check(Array.isArray(a.heal) && a.heal.length === a.maxLevel, `${hero.id}[${i}]: heal не по уровням`);
    if (a.kind !== 'passive') check(!!a.icon, `${hero.id}[${i}]: нет иконки`);
  }
}
check(attrs.str === 17 && attrs.agi === 17 && attrs.int === 16,
  `Атрибуты: ${attrs.str}/${attrs.agi}/${attrs.int}`);

// ── Предметы ───────────────────────────────────────────────────────────
check(ALL_ITEMS.length >= 110, `Ожидалось 110+ предметов, получено ${ALL_ITEMS.length}`);
check(SHOP_ITEMS.length >= 100, `В магазине должно быть 100+ предметов, сейчас ${SHOP_ITEMS.length}`);
check(NEUTRAL_ITEMS.length >= 12, 'Слишком мало нейтральных предметов');
check(new Set(ALL_ITEMS.map(i => i.id)).size === ALL_ITEMS.length, 'ID предметов неуникальны');
for (const item of ALL_ITEMS) {
  check(!!ITEM_BY_ID[item.id], `Предмет ${item.id} не в индексе`);
  check(!!item.name && !!item.icon, `${item.id}: нет имени или иконки`);
  check(Number.isFinite(item.cost) && item.cost >= 0, `${item.id}: некорректная цена`);
  if (item.active) {
    check(typeof item.active.kind === 'string', `${item.id}: active без kind`);
    check(['none', 'unit', 'ally', 'point'].includes(item.active.target || 'none'), `${item.id}: цель active ${item.active.target}`);
    check(Number.isFinite(item.active.cd ?? 0), `${item.id}: cd active`);
  }
}
check(ALL_ITEMS.filter(i => i.active).length >= 40, 'Слишком мало активных предметов');

// ── Косметика / PLUS ───────────────────────────────────────────────────
check(SKINS.length >= 20, 'Мало скинов');
check(TITLES.length >= 10, 'Мало титулов');
check(QUESTS.length >= 6, 'Мало заданий PLUS');
check(typeof paletteForHero({ equipped: {} }, HEROES[0].id) === 'object', 'paletteForHero не работает');

// ── Карта и навигация ─────────────────────────────────────────────────
for (const lane of ['top', 'mid', 'bottom']) {
  check(LANES[lane].length > 100, `Линия ${lane} слишком короткая`);
  check(LANES[lane].samples.length > 30, `Линия ${lane}: мало сэмплов`);
}
check(CAMPS.length >= 8, 'Мало лесных лагерей');
check(Math.hypot(RADIANT_FOUNTAIN.x + 70, RADIANT_FOUNTAIN.z - 70) < 1, 'Фонтан Света не там');
check(Math.hypot(DIRE_FOUNTAIN.x - 70, DIRE_FOUNTAIN.z + 70) < 1, 'Фонтан Тьмы не там');

const nav = new NavGrid();
const pairs = [
  [RADIANT_FOUNTAIN, lanePoint('top', 40)],
  [RADIANT_FOUNTAIN, lanePoint('mid', 60)],
  [RADIANT_FOUNTAIN, lanePoint('bottom', 30)],
  [lanePoint('top', 150), lanePoint('bottom', 150)],
  [DIRE_FOUNTAIN, lanePoint('mid', 20)],
];
for (const [from, to] of pairs) {
  const t0 = performance.now();
  const path = nav.findPath(from, to, { snap: 8, maxIter: 9000 });
  const ms = performance.now() - t0;
  check(Array.isArray(path) && path.length > 0, `Нет пути ${JSON.stringify(from)} → ${JSON.stringify(to)}`);
  check(ms < 1000, `Поиск пути занял ${ms.toFixed(0)} мс`);
}

console.log(`BepDota smoke OK: ${checks} проверок, ${HEROES.length} героев, ${ALL_ITEMS.length} предметов, ${CAMPS.length} лагерей.`);
