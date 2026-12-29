// Rozkazy hráčů jako prostá data. Stejnou cestou jdou rozkazy z myši i ty, které přijdou po síti.
(function (VV) {
  'use strict';
  const N = VV.MAP_SIZE;
  const spot = (o) => Number.isFinite(o.x) && Number.isFinite(o.y) && o.x >= 0 && o.y >= 0 && o.x <= N && o.y <= N;

  // Provede rozkaz hráče p. Cizím jednotkám ani nesmyslům nevyhoví, protože rozkaz může přijít od soupeře.
  VV.Game.prototype.order = function (p, o) {
    const own = (id, kind) => { const e = this.byId.get(id); return e && e.owner === p && (!kind || e.kind === kind) ? e : null; };
    const units = Array.isArray(o.units) ? [...new Set(o.units)].map((id) => own(id, 'unit')).filter(Boolean) : [];
    switch (o.type) {
      case 'move': if (units.length && spot(o)) this.move(units, o.x, o.y, !!o.attack); break;
      case 'target': { const t = this.byId.get(o.target); if (units.length && t) this.command(units, t); break; }
      case 'fire': if (units.length && spot(o)) return this.fire(units, o.x, o.y); break;
      case 'stop': units.forEach((u) => this.stop(u)); break;
      case 'place':
        if (!Object.hasOwn(VV.BUILDINGS, o.building) || !Number.isInteger(o.x) || !Number.isInteger(o.y)) break;
        return this.placeBuilding(o.building, o.x, o.y, p, units);
      case 'wall':
        if (![o.x, o.y, o.x2, o.y2].every((v) => Number.isInteger(v) && v >= 0 && v < N)) break;
        return this.placeWall(o.x, o.y, o.x2, o.y2, p, units);
      case 'train': { const b = own(o.id, 'building'); if (b && Object.hasOwn(VV.UNITS, o.unit)) return this.train(b, o.unit); break; }
      case 'cancel': { const b = own(o.id, 'building'); if (b && Number.isInteger(o.index) && o.index >= 0) this.cancelTrain(b, o.index); break; }
      case 'rally': { const b = own(o.id, 'building'); if (b && spot(o)) b.rally = { x: o.x, y: o.y, target: Number.isInteger(o.target) ? o.target : 0 }; break; }
      case 'upgrade': { const b = own(o.id, 'building'); if (b) return this.upgrade(b); break; }
      case 'unupgrade': { const b = own(o.id, 'building'); if (b) this.cancelUpgrade(b); break; }
      case 'leave': { const e = own(o.id); if (e) this.leave(e); break; }
      case 'study': if (Object.hasOwn(VV.SKILLS, o.skill)) return this.study(p, o.skill); break;
      case 'unstudy': this.cancelStudy(p); break;
      case 'demolish': { const e = own(o.id); if (e && !e.def.fixed) this.demolish(e); break; }
    }
    return {};
  };
})(globalThis.VV = globalThis.VV || {});
