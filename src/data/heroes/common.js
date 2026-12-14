// Общие фабрики данных для героев BepDota.
export function A(name, kind, o = {}) {
  const ult = !!o.ult;
  const max = ult ? 3 : 4;
  const arr = (v, fallback = 0) => {
    if (v == null) return Array(max).fill(fallback);
    if (Array.isArray(v)) return v;
    return Array(max).fill(v);
  };
  const targets = {
    nuke: 'unit', projectile: 'unit', skillshot: 'point', aoe: 'point',
    nova: 'none', buff: 'none', heal: 'unit', blink: 'point', summon: 'none',
    passive: 'passive', global: 'none', dot_area: 'point', chain: 'unit',
    meteor: 'point', execute: 'unit', trap: 'point', shield: 'unit',
  };
  return {
    name, kind, ult, maxLevel: max,
    target: o.target || targets[kind] || 'none',
    cd: arr(o.cd, 10),
    mana: arr(o.mana, 75),
    range: o.range ?? 0,
    radius: o.radius ?? 0,
    dmg: o.dmg != null ? arr(o.dmg) : null,
    heal: o.heal != null ? arr(o.heal) : null,
    shield: o.shield != null ? arr(o.shield) : null,
    restoreMana: o.restoreMana != null ? arr(o.restoreMana) : null,
    duration: o.duration != null ? arr(o.duration) : null,
    effect: o.effect || null,
    buff: o.buff || null,
    buffDur: o.buffDur ?? 0,
    summon: o.summon || null,
    count: o.count != null ? arr(o.count) : null,
    speed: o.speed ?? 18,
    width: o.width ?? 2.2,
    delay: o.delay ?? 0,
    damageType: o.damageType || 'magic',
    icon: o.icon || kind,
    color: o.color || '#e3c06a',
    flavor: o.flavor || '',
    passive: o.passive || null,
    aura: o.aura || null,
    attackMod: o.attackMod || null,
    chain: o.chain || null,
    global: !!o.global,
    noTarget: !!o.noTarget,
    dash: !!o.dash,
  };
}

export function hero(h) {
  h.abilities.forEach((a, i) => { a.id = `${h.id}:${i}`; a.index = i; });
  h.ranged = !h.melee;
  h.stats.range = h.melee ? 2.15 : (h.stats.range ?? 6.4);
  h.model = h.model || {};
  h.palette = h.palette || {};
  return h;
}

export const ATTR_RU = { str: 'Сила', agi: 'Ловкость', int: 'Интеллект' };
export const ATTR_COLOR = { str: '#e05a4e', agi: '#68c46a', int: '#5aa9e6' };
