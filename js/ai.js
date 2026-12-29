// Počítačový protivník. Hraje podle stejných pravidel a se stejnými surovinami jako hráč.
(function (VV) {
  'use strict';

  class AI {
    constructor(game, id, opts = {}) {
      this.game = game;
      this.id = id;
      this.foe = 1 - id;
      this.timer = 0;
      this.wave = opts.wave || 5;
      this.nextAttack = opts.firstAttack || 270;
      this.maxWorkers = opts.workers || 18;
      this.nextStudy = 300; // dřív by kvůli šetření prohrával první bitvy
      this.attackers = new Set();
    }

    update(dt) {
      this.timer -= dt;
      if (this.timer > 0) return;
      this.timer = 1;
      const g = this.game, id = this.id;
      const workers = g.units.filter((u) => u.owner === id && u.def.worker && !u.post);
      const army = g.units.filter((u) => u.owner === id && !u.def.worker && !u.def.hauler && !u.post);
      const mine = g.buildings.filter((b) => b.owner === id);
      const town = mine.find((b) => b.type === 'town' && b.progress >= 1);
      const barracks = mine.filter((b) => b.type === 'barracks');
      this.economy(workers, town, barracks);
      this.construct(workers, mine, town, barracks);
      this.carts(mine, workers);
      this.study(workers, barracks, town);
      this.recruit(workers, town, barracks);
      this.fight(army);
    }

    economy(workers, town, barracks) {
      const g = this.game;
      const want = barracks.length ? { food: 0.42, wood: 0.28, gold: 0.3 } : { food: 0.5, wood: 0.5, gold: 0 };
      const have = { food: 0, wood: 0, gold: 0 };
      for (const u of workers) if (u.order.type === 'gather') have[u.order.res]++;
      const pick = () => Object.keys(want).filter((k) => want[k]).sort((a, b) => have[a] / want[a] - have[b] / want[b]);
      const send = (u) => {
        for (const res of pick()) {
          const r = this.source(res, u);
          if (r) { g.gather(u, r); have[res]++; return; }
        }
      };
      for (const u of workers) if (u.order.type === 'idle') send(u);
      // Když je některé suroviny málo, přesune po jednom dělníkovi.
      const order = pick(), low = order[0], high = order[order.length - 1];
      if (have[high] - want[high] * workers.length > 1.5) {
        const u = workers.find((w) => w.order.type === 'gather' && w.order.res === high && !w.carry);
        const r = u && this.source(low, u);
        if (r) g.gather(u, r);
      }
    }

    // Nejvýhodnější zdroj: co nejblíž k centru nebo kempu, kam se suroviny odnášejí.
    source(res, u) {
      const g = this.game, drops = g.buildings.filter((b) => b.owner === this.id && b.def.dropoff && b.progress >= 1);
      let best = null, bd = Infinity;
      for (const c of drops.length ? drops.map((b) => g.center(b)) : [u]) { const r = g.nearestResource(c, res), d = r ? g.dist(c, r) : Infinity; if (d < bd) { bd = d; best = r; } }
      return best;
    }
    // Místo pro kemp u suroviny, ke které to mají vesničané daleko. Null, když není potřeba.
    campSpot() {
      const g = this.game;
      for (const res of ['wood', 'gold', 'food']) {
        const r = this.source(res), drops = g.buildings.filter((b) => b.owner === this.id && b.def.dropoff);
        if (!r || drops.some((b) => g.dist({ x: r.x + 0.5, y: r.y + 0.5 }, b) < 7)) continue;
        const spot = this.findSpot('camp', g.center(r), 2.5, 6);
        if (spot) return spot;
      }
      return null;
    }
    // Každý kemp potřebuje svůj vůz, jinak by v něm suroviny zůstaly ležet. Když se hromadí, přidá další.
    carts(mine, workers) {
      const g = this.game, carts = g.units.filter((u) => u.owner === this.id && u.def.hauler), town = mine.find((b) => b.type === 'town' && b.progress >= 1);
      // Vozka: nejbližší vesničan, který zrovna nestaví.
      for (const c of carts) if (!g.manned(c) && !workers.some((u) => u.order.type === 'enter' && u.order.target === c.id)) { const u = g.nearest(workers, c, (w) => w.order.type === 'gather' || w.order.type === 'idle'); if (u) g.command([u], c); }
      if (!town || town.queue.some((q) => VV.UNITS[q.type].hauler)) return;
      for (const camp of mine) {
        if (!camp.def.store || camp.progress < 1 || carts.filter((u) => u.camp === camp.id).length >= Math.min(3, 1 + Math.floor(VV.total(camp.store) / 150))) continue;
        const idle = carts.find((u) => !g.byId.has(u.camp));
        if (idle) g.haul(idle, camp); else { g.train(town, 'vuz'); return; }
      }
    }

    construct(workers, mine, town, barracks) {
      const g = this.game, id = this.id;
      if (!workers.length) return;
      const site = mine.find((b) => b.progress < 1);
      if (site) {
        if (!workers.some((u) => u.order.type === 'build' && u.order.target === site.id)) g.build(this.closest(workers, site), site);
        return;
      }
      const cap = g.popCap(id), pop = g.pop(id) + g.queued(id);
      let type = null, spot = null;
      if (cap - pop <= 2 && cap < VV.POP_MAX) type = 'house';
      else if (!barracks.length && workers.length >= 7) type = 'barracks';
      else if (barracks.length === 1 && workers.length >= 14) type = 'barracks';
      else if (barracks.length && workers.length >= 9 && mine.filter((b) => b.def.store).length < 3 && (spot = this.campSpot())) type = 'camp';
      else if (g.townLevel(id) >= 2 && mine.filter((b) => b.type === 'tower').length < 2) type = 'tower';
      if (!town || !type || !g.canAfford(id, g.price(id, VV.BUILDINGS[type].cost))) return;
      spot = spot || this.findSpot(type, g.center(town));
      if (!spot) return;
      const c = { x: spot.x + 1, y: spot.y + 1 };
      const crew = [...workers].sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y)).slice(0, type === 'house' ? 1 : 2);
      g.placeBuilding(type, spot.x, spot.y, id, crew);
    }

    closest(list, e) { return this.game.nearest(list, this.game.center(e), () => true); }

    // Volné místo s jedním políčkem uličky kolem, aby si AI nezastavěla cestu.
    findSpot(type, c, ring = 6.5, max = 9) {
      const g = this.game, w = VV.BUILDINGS[type].size, N = VV.MAP_SIZE;
      let best = null, bd = Infinity;
      for (let y = 2; y < N - w - 2; y++) for (let x = 2; x < N - w - 2; x++) {
        const d = Math.abs(Math.hypot(x + w / 2 - c.x, y + w / 2 - c.y) - ring);
        if (d >= bd || d > max || !g.canPlace(type, x, y, this.id)) continue;
        let free = true;
        for (let j = y - 1; j <= y + w && free; j++) for (let i = x - 1; i <= x + w; i++) if (g.blocked[j * N + i]) { free = false; break; }
        if (free) { bd = d; best = { x, y }; }
      }
      return best;
    }

    recruit(workers, town, barracks) {
      const g = this.game, p = g.players[this.id];
      if (town && town.queue.length < 2 && workers.length + town.queue.length < this.maxWorkers) g.train(town, 'vesnican');
      const saving = workers.length < 9 ? 50 : 0; // nejdřív hospodářství
      if (this.saving) return;
      for (const b of barracks) {
        if (b.progress < 1 || b.queue.length >= 2 || p.res.food < saving) continue;
        const any = (slot) => { const l = VV.unitTypes(p.country, slot); return l[Math.floor(Math.random() * l.length)]; }, unique = any('unique'), rider = any('rider');
        if (Math.random() < 0.15 && !g.train(b, rider).error) continue;
        if (Math.random() < 0.55) { if (g.train(b, unique).error) g.train(b, 'pesak'); } else g.train(b, 'pesak');
      }
    }

    // Jednou za čas na vylepšení našetří: vojáky pak chvíli necvičí, pokud ho zrovna nikdo neohrožuje.
    study(workers, barracks, town) {
      const g = this.game, p = g.players[this.id];
      this.saving = false;
      if (p.study || g.time < this.nextStudy || workers.length < 12 || !barracks.some((b) => b.progress >= 1)) return;
      // Po prvním vylepšení (bez stromu hned) přijde na řadu druhá úroveň centra, aby mohl stavět odstřelovací věže.
      const tree = VV.skillsOf(p.country);
      if (town && town.level < 2 && (p.skills.size || !tree.length)) {
        if (town.up !== null) return;
        if (!g.upgrade(town).error) this.nextStudy = g.time + 90; else this.saving = !this.threat();
        return;
      }
      const next = tree.find((id) => !p.skills.has(id) && (!VV.SKILLS[id].needs || p.skills.has(VV.SKILLS[id].needs)));
      if (!next) return;
      if (!g.study(this.id, next).error) this.nextStudy = g.time + 90; else this.saving = g.hasTown(this.id) && !this.threat();
    }
    threat() { const g = this.game, mine = g.buildings.filter((b) => b.owner === this.id); return g.units.find((u) => u.owner === this.foe && mine.some((b) => g.dist(u, b) < 7)); }

    fight(army) {
      const g = this.game;
      for (const id of this.attackers) if (!g.byId.has(id)) this.attackers.delete(id);
      const threat = this.threat();
      const free = army.filter((u) => u.order.type === 'idle' || u.order.type === 'move');
      if (threat) {
        const ready = free.filter((u) => !this.attackers.has(u.id));
        if (ready.length) g.move(ready, threat.x, threat.y, true);
        return;
      }
      const home = army.filter((u) => !this.attackers.has(u.id));
      if (g.time > this.nextAttack && home.length >= this.wave) {
        for (const u of home) this.attackers.add(u.id);
        this.wave = Math.min(this.wave + 3, 20);
        this.nextAttack = g.time + 100;
        this.march(home);
      }
      const idle = army.filter((u) => this.attackers.has(u.id) && u.order.type === 'idle');
      if (idle.length) this.march(idle);
    }

    march(units) {
      const g = this.game;
      const foe = (b) => b.owner === this.foe, t = g.nearest(g.buildings, units[0], (b) => foe(b) && !b.def.barrier) || g.nearest(g.buildings, units[0], foe);
      if (t) { const c = g.center(t); g.move(units, c.x, c.y, true); }
    }
  }

  VV.AI = AI;
})(globalThis.VV = globalThis.VV || {});
