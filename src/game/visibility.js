// Туман войны: видимость юнитов для обеих команд.
export class Visibility {
  constructor(game) {
    this.game = game;
    this.timer = 0;
    this.sets = { radiant: new Set(), dire: new Set() };
    this.visibleForPlayer = new Set();
    this.initialized = false;
    this._lastPlayerSet = new Set();
  }

  update(dt, force = false) {
    this.timer -= dt;
    if (this.timer > 0 && !force) return;
    this.timer = 0.16;
    const g = this.game;
    const sources = { radiant: [], dire: [] };
    for (const u of g.units) {
      if (!u.alive || (u.team !== 'radiant' && u.team !== 'dire')) continue;
      const vision = u.currentVision ?? u.vision ?? 0;
      if (vision > 0) sources[u.team].push(u);
    }
    for (const team of ['radiant', 'dire']) {
      const set = new Set();
      const list = sources[team];
      for (const target of g.units) {
        if (!target.alive) continue;
        if (target.team === team) continue;
        if (target.isBuilding || target.isAncient) { set.add(target.id); continue; }
        if (target.team === 'neutral' && this._knownNeutrals?.has(target.id)) { /* все равно проверим */ }
        let visible = false;
        const invis = target.isInvisible || target.hasStatus?.('cyclone');
        for (const s of list) {
          const dx = s.x - target.x, dz = s.z - target.z;
          const r = s.currentVision ?? s.vision;
          if (dx * dx + dz * dz > r * r) continue;
          if (invis) {
            const detect = s.trueSight || 0;
            if (detect <= 0) continue;
            if (dx * dx + dz * dz > detect * detect) continue;
          }
          if (!g.nav.lineOfSight(s.x, s.z, target.x, target.z)) continue;
          visible = true;
          break;
        }
        if (visible) set.add(target.id);
      }
      this.sets[team] = set;
    }
    const playerSet = this.sets[g.playerTeam] || new Set();
    this.visibleForPlayer = playerSet;
    for (const u of g.units) {
      const ally = u.team === g.playerTeam || u.team === 'neutral' && false;
      const visible = ally || playerSet.has(u.id) || u.isBuilding;
      u.visibleToPlayer = visible;
      if (visible) u.everSeen = true;
      if (u.model && !u.isBuilding) {
        u.model.visible = visible && u.alive;
      }
      if (u.selectionRing) {
        u.selectionRing.visible = visible && u.alive && (u.playerControlled || u.team === g.playerTeam);
      }
    }
    this.initialized = true;
  }

  isUnitVisible(unit, team) {
    if (!unit) return false;
    if (unit.team === team) return true;
    if (unit.isBuilding) return true;
    return this.sets[team]?.has(unit.id) || false;
  }

  canDetect(unit) {
    if (!unit) return false;
    return unit.trueSight > 0;
  }
}
