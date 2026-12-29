// Síťová hra: pravidla počítá jen zakladatel a soupeři posílá změny.
// Snapshot je sbírá na straně zakladatele, RemoteGame je skládá u připojeného hráče.
(function (VV) {
  'use strict';
  const UNIT = Object.keys(VV.UNITS), BUILDING = Object.keys(VV.BUILDINGS), RES = Object.keys(VV.RES), SKILL = Object.keys(VV.SKILLS);
  const ACT = ['stand', 'walk', 'attack', 'work', 'build', 'pray'];
  const ORDER = ['idle', 'move', 'amove', 'attack', 'gather', 'build', 'enter', 'guard', 'haul', 'convert'];
  const SHOT = ['arrow', 'bullet', 'ball', 'stone'];
  const r2 = (v) => Math.round(v * 100) / 100;
  const goods = (g) => (g ? RES.map((k) => r2(g[k])) : 0), unpackGoods = (l) => Object.fromEntries(RES.map((k, i) => [k, l[i]]));
  const r3 = (v) => Math.round(v * 1000) / 1000;

  VV.packMap = (map) => ({ seed: map.seed, res: map.res.map((r) => [RES.indexOf(r.type), r.x, r.y, r.variant]) });
  VV.unpackMap = function (m) {
    const N = VV.MAP_SIZE, water = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (VV.waterLevel(x + 0.5, y + 0.5, m.seed) > 0) water[y * N + x] = 1;
    return { seed: m.seed, size: N, water, res: m.res.map(([t, x, y, variant]) => ({ type: RES[t], x, y, variant })) };
  };

  class Snapshot {
    constructor(game, to) {
      this.game = game; this.to = to; // to = hráč, kterému se posílá
      this.sent = new Map(); // id -> naposledy poslaný řádek
      this.sermons = 0; this.loots = 0; // kolik záznamů o kořisti už odešlo
      for (const r of game.resources) this.sent.set(r.id, String(VV.RES[r.res].amount));
    }

    unit(u) {
      const o = u.order;
      return [u.id, UNIT.indexOf(u.type), u.owner, r2(u.x), r2(u.y), r2(u.hp), r2(u.face), ACT.indexOf(u.act), u.strikes || 0,
        ORDER.indexOf(o.type), o.type === 'gather' ? RES.indexOf(o.res) : -1, u.carry ? RES.indexOf(u.carry.res) : -1, u.carry ? Math.floor(u.carry.n) : 0, u.post || 0, goods(u.load), u.camp || 0, u.charge ? Math.floor(u.charge * 100) / 100 : 0, o.type === 'convert' ? o.target : 0];
    }
    building(b) {
      const mine = b.owner === this.to;
      return [b.id, BUILDING.indexOf(b.type), b.owner, b.x, b.y, r2(b.hp), b.progress >= 1 ? 1 : Math.min(0.999, r3(b.progress)),
        mine ? b.queue.map((q) => [UNIT.indexOf(q.type), r2(q.t)]) : [], mine && b.rally ? [r2(b.rally.x), r2(b.rally.y)] : 0, b.level, b.up === null ? -1 : r3(b.up), goods(b.store)];
    }

    // Vše, co se změnilo od minula.
    take() {
      const g = this.game, p = g.players[this.to];
      const changed = (list, row) => list.map(row).filter((r) => {
        const s = JSON.stringify(r); if (this.sent.get(r[0]) === s) return false;
        this.sent.set(r[0], s); return true;
      });
      const msg = {
        type: 'state', time: r3(g.time), winner: g.winner,
        res: RES.map((k) => r2(p.res[k])), stats: { ...p.stats },
        skills: g.players.map((q) => [...q.skills].map((id) => SKILL.indexOf(id))), study: p.study ? [SKILL.indexOf(p.study.id), r3(p.study.t)] : 0,
        b: changed(g.buildings, (b) => this.building(b)), u: changed(g.units, (u) => this.unit(u)),
        r: [], gone: [], shots: [], loot: g.loots.slice(this.loots), sermon: g.sermons.slice(this.sermons),
      };
      this.loots = g.loots.length; this.sermons = g.sermons.length;
      for (const r of g.resources) { const n = Math.ceil(r.amount), s = String(n); if (this.sent.get(r.id) !== s) { this.sent.set(r.id, s); msg.r.push([r.id, n]); } }
      for (const id of this.sent.keys()) if (!g.byId.has(id)) { this.sent.delete(id); msg.gone.push(id); }
      for (const s of g.projectiles) if (!s.sent) { s.sent = true; msg.shots.push([r2(s.x), r2(s.y), s.z, r2(s.tx), r2(s.ty), s.tz, s.target, r3(s.dur), SHOT.indexOf(s.shot)]); }
      return msg;
    }
  }

  // Obraz hry u připojeného hráče. Nic nerozhoduje, jen plynule ukazuje přijatý stav.
  class RemoteGame extends VV.Game {
    constructor({ countries, map, me, send }) {
      super({ countries, map, viewer: me });
      this.me = me; this.send = send;
      this.gap = 0.1; this.since = 0; this.alpha = 1; this.fogT = 0;
    }

    order(p, o) {
      // Chyby, které jsou jasné už tady, se ohlásí hned bez čekání na odpověď.
      let error = null;
      if (o.type === 'place') error = this.placeError(o.building, o.x, o.y, p);
      if (o.type === 'wall') error = this.wallError(o.x, o.y, o.x2, o.y2, p);
      if (o.type === 'train') { const b = this.byId.get(o.id); error = b ? this.trainError(b, o.unit) : null; }
      if (o.type === 'upgrade') { const b = this.byId.get(o.id); error = b ? this.upgradeError(b) : null; }
      if (o.type === 'fire') error = this.fireError(o.units.map((id) => this.byId.get(id)).filter(Boolean), o.x, o.y);
      if (o.type === 'study') error = this.studyError(p, o.skill);
      if (error) return { error };
      this.send({ type: 'order', order: o });
      return {};
    }

    update(dt) {
      this.since += dt;
      this.alpha = Math.min(1, this.since / this.gap);
      if (this.winner !== null) return;
      this.time += dt;
      for (const u of this.units) u.actT += dt;
      for (const s of this.projectiles) {
        s.t += dt / s.dur;
        const t = this.byId.get(s.target); if (t) { const c = this.center(t); s.tx = c.x; s.ty = c.y; }
      }
      this.projectiles = this.projectiles.filter((s) => s.t < 1);
      for (const c of this.corpses) c.t += dt;
      this.corpses = this.corpses.filter((c) => c.t < 8);
      this.fogT -= dt;
      if (this.fogT <= 0) { this.fogT = 0.25; this.updateFog(); }
    }

    apply(m) {
      // Jednotky pokračují z místa, kde je hráč právě vidí.
      const a = this.alpha;
      for (const u of this.units) { u.px += (u.x - u.px) * a; u.py += (u.y - u.py) * a; }
      this.gap = Math.min(0.3, Math.max(0.08, this.gap * 0.9 + Math.min(this.since, 0.5) * 0.1));
      this.since = 0; this.alpha = 0;
      this.time = m.time;
      const p = this.players[this.me];
      RES.forEach((k, i) => { p.res[k] = m.res[i]; });
      Object.assign(p.stats, m.stats);
      // Vylepšení musí přijít na řadu před jednotkami a budovami, mění jim nejvyšší zdraví.
      m.skills.forEach((list, i) => {
        const q = this.players[i], fresh = list.map((k) => SKILL[k]).filter((id) => !q.skills.has(id));
        if (!fresh.length) return;
        for (const id of fresh) { q.skills.add(id); this.events.push({ type: 'skill', owner: i, skill: id }); }
        this.applySkills(q);
      });
      p.study = m.study ? { id: SKILL[m.study[0]], t: m.study[1] } : null;
      for (const id of m.gone) this.vanish(id);
      for (const r of m.b) this.applyBuilding(r);
      for (const r of m.u) this.applyUnit(r);
      for (const [id, n] of m.r) { const r = this.byId.get(id); if (r) r.amount = n; }
      for (const [x, y, z, tx, ty, tz, target, dur, shot] of m.shots) this.projectiles.push({ x, y, z, tx, ty, tz, target, dur, t: SHOT[shot] === 'stone' ? -VV.HURL / dur : 0, shot: SHOT[shot] });
      for (const [owner, victim, from, ...got] of m.loot) this.events.push({ type: 'loot', owner, victim, from, got: unpackGoods(got) });
      for (const [owner, site, revolt, target] of m.sermon) this.sermon(owner, site, !!revolt, target);
      if (m.winner !== null && this.winner === null) { this.winner = m.winner; this.events.push({ type: 'end', winner: m.winner }); }
    }

    vanish(id) {
      const e = this.byId.get(id); if (!e) return;
      if (e.kind === 'resource') { this.removeResource(e); return; }
      e.hp = 0; e.queue = []; e.up = null; // suroviny za frontu a vylepšení vrací zakladatel
      this.kill(e, null);
    }

    hurt(e, hp) {
      if (hp < e.hp) { e.hitT = this.time; const c = this.center(e); this.events.push({ type: 'hit', owner: e.owner, x: c.x, y: c.y }); }
      e.hp = hp;
    }

    applyUnit([id, type, owner, x, y, hp, face, act, strikes, order, res, carry, n, post, load, camp, charge, soul]) {
      let u = this.byId.get(id);
      if (!u) {
        this.nextId = id; u = this.addUnit(UNIT[type], owner, x, y);
        // Stroj z dostavěné budovy: staveniště se nezřítilo, jen se proměnilo.
        const site = this.corpses.find((c) => c.building && c.t === 0 && VV.BUILDINGS[c.building].becomes === u.type && c.x + c.w / 2 === x && c.y + c.w / 2 === y);
        if (site) { this.corpses.splice(this.corpses.indexOf(site), 1); this.events.push({ type: 'built', owner, building: { type: site.building, def: VV.BUILDINGS[site.building] } }); }
      }
      if (u.owner !== owner) this.turn(u, owner); // přetáhl ho kněz
      if (u.def.hurl || u.def.converts) u.charge = charge;
      u.x = x; u.y = y; u.face = face;
      if ((u.post || 0) !== post) { u.post = post; u.px = x; u.py = y; } // na věž a z věže se neklouže
      this.hurt(u, hp);
      if (u.act !== ACT[act] || u.strikes !== strikes) { u.act = ACT[act]; if (u.act !== 'walk') u.actT = 0; }
      u.strikes = strikes;
      u.order = { type: ORDER[order], res: RES[res], target: soul };
      u.carry = carry < 0 ? null : { res: RES[carry], n };
      if (load) { u.load = unpackGoods(load); u.camp = camp; }
    }

    applyBuilding([id, type, owner, x, y, hp, progress, queue, rally, level, up, store]) {
      let b = this.byId.get(id);
      const fresh = !b;
      // Brána postavená místo hradby: stará hradba se nezřítila, jen ji vystřídala.
      if (fresh && VV.BUILDINGS[BUILDING[type]].gate) this.corpses = this.corpses.filter((c) => !(c.building && c.t === 0 && c.x === x && c.y === y));
      if (fresh) { this.nextId = id; b = this.addBuilding(BUILDING[type], owner, x, y); b.hp = hp; }
      if (!fresh && b.progress < 1 && progress >= 1) this.events.push({ type: 'built', owner, building: b });
      b.progress = progress;
      if (b.level !== level) { b.level = level; if (!fresh) this.events.push({ type: 'level', owner, building: b }); }
      b.up = up < 0 ? null : up;
      if (store) b.store = unpackGoods(store);
      this.hurt(b, hp);
      b.queue = queue.map(([t, k]) => ({ type: UNIT[t], t: k }));
      b.rally = rally ? { x: rally[0], y: rally[1], target: 0 } : null;
    }
  }

  VV.Snapshot = Snapshot;
  VV.RemoteGame = RemoteGame;
})(globalThis.VV = globalThis.VV || {});
