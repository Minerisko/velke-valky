// Neutrální obyvatelé mapy: vesnice, kempy a skupinky vojáků. Nikomu neublíží, dokud na ně někdo nezaútočí,
// a kněz je umí přetáhnout na svou stranu. Na mapě jsou, jen když hraje země s `neutrals` (js/data.js).
(function (VV) {
  'use strict';
  const N = VV.MAP_SIZE, SET = VV.NEUTRAL;

  Object.assign(VV.Game.prototype, {
    isNeutral(e) { return !!e && e.owner !== undefined && this.players[e.owner].neutral; },

    // Bojuje jeden s druhým? S neutrálními jen chvíli po tom, co je někdo napadl.
    hostile(a, b) {
      if (a.owner === b.owner) return false;
      const n = this.isNeutral(a) ? a : this.isNeutral(b) ? b : null;
      return !n || (this.sites[n.site].foes[(n === a ? b : a).owner] || 0) > this.time;
    },

    // ---- rozmístění ----
    // Závisí jen na mapě, takže oba hráči po síti dostanou totéž.
    settle() {
      const owner = this.players.find((p) => p.neutral).id, rnd = VV.rng(this.map.seed + 4242), open = this.reachable(), mid = VV.STARTS.map((s) => ({ x: s.x + 2, y: s.y + 2 }));
      const free = (x, y, w) => {
        for (let j = y; j < y + w; j++) for (let i = x; i < x + w; i++) if (i < 2 || j < 2 || i >= N - 2 || j >= N - 2 || this.blocked[j * N + i]) return false;
        return true;
      };
      for (const kind of SET.kinds) for (let n = 0; n < kind.count; n++) for (let t = 0; t < 6000; t++) { // na plné mapě se později spokojí s menšími rozestupy
        const x = 8 + Math.floor(rnd() * (N - 16)), y = 8 + Math.floor(rnd() * (N - 16)), d = mid.map((s) => Math.hypot(x - s.x, y - s.y));
        // Střídavě blíž k jednomu a druhému hráči, aby na tom byli oba stejně.
        if (d[n % 2] >= d[1 - n % 2] || Math.min(...d) < SET.far || !open[y * N + x] || !free(x - 1, y - 1, 3)) continue;
        if (this.sites.some((s) => Math.hypot(s.x - x, s.y - y) < SET.apart * (t < 2000 ? 1 : 0.6)) || !kind.buildings.every(([type, dx, dy]) => free(x + dx - 1, y + dy - 1, VV.BUILDINGS[type].size + 2))) continue;
        this.addSite(kind, x, y, owner, rnd);
        break;
      }
    },
    addSite(kind, x, y, owner, rnd) {
      const site = this.sites.length;
      this.sites.push({ kind: kind.name, x, y, foes: {}, wary: {} }); // foes = do kdy se brání kterému hráči, wary = kolikrát u nich jeho kněz neuspěl
      for (const [type, dx, dy] of kind.buildings) {
        const b = this.addBuilding(type, owner, x + dx, y + dy, true);
        b.site = site;
        if (b.store) Object.assign(b.store, kind.stock);
      }
      const types = [...kind.units, ...Array.from({ length: kind.soldiers }, () => SET.soldiers[Math.floor(rnd() * SET.soldiers.length)])];
      types.forEach((type, i) => {
        const a = (i / types.length) * Math.PI * 2 + 0.6, u = this.addUnit(type, owner, x + 0.5 + Math.cos(a) * 0.95, y + 0.5 + Math.sin(a) * 0.95);
        u.site = site; u.home = { x: u.x, y: u.y }; u.stroll = 2 + (i * 3.7) % 9; u.face = a;
      });
    },
    // Políčka, kam se dá dojít od městského centra.
    reachable() {
      const seen = new Uint8Array(N * N), s = VV.STARTS[0], list = [(s.y + 5) * N + s.x + 1];
      seen[list[0]] = 1;
      for (let k = 0; k < list.length; k++) {
        const i = list[k], x = i % N;
        for (const j of [x ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) if (j >= 0 && j < N * N && !seen[j] && this.blocked[j] !== VV.SOLID) { seen[j] = 1; list.push(j); }
      }
      return seen;
    },

    // ---- chování ----
    // Nečinný obyvatel se občas projde kolem domova. Vrací true, když vyrazil.
    stroll(u, dt) {
      if (u.held > this.time) return false; // poslouchá kněze
      u.stroll -= dt;
      if (u.stroll > 0) return false;
      u.stroll = 5 + Math.random() * 10;
      const x = u.home.x + (Math.random() - 0.5) * 5, y = u.home.y + (Math.random() - 0.5) * 5;
      if (this.ground(x, y)) return false;
      this.move([u], x, y);
      return true;
    },
    // Neutrální se při pronásledování nevzdalují od domova.
    strayed(u) { return this.isNeutral(u) && Math.hypot(u.x - u.home.x, u.y - u.home.y) > SET.leash; },
    // Kdo zaútočí na jednoho, má proti sobě vojáky celé vesnice.
    provoke(t, by) {
      if (!this.isNeutral(t) || by.owner === t.owner) return;
      this.rouse(t.site, by, false);
    },
    // Vesnice se obrátí proti hráči. everyone = útočí i vesničané, jinak jen vojáci.
    rouse(site, by, everyone) {
      this.sites[site].foes[by.owner] = this.time + SET.anger;
      if (!(by.hp > 0)) return;
      for (const u of this.units) {
        if (u.site !== site || !this.isNeutral(u) || (u.def.worker && !everyone) || !u.def.attack || u.order.type === 'attack' || this.strayed(u)) continue;
        this.setOrder(u, { type: 'attack', target: by.id, home: { ...u.home } });
      }
    },

    // ---- kněz ----
    // Koho má kněz z místa `site` přesvědčovat. Vybraného (want), jinak nejbližšího, ke kterému ještě nejde jiný kněz.
    nextSoul(u, site, want) {
      const taken = new Set(this.units.filter((o) => o !== u && o.owner === u.owner && o.order.type === 'convert').map((o) => o.order.target));
      const here = this.units.filter((e) => e.site === site && this.isNeutral(e) && e.hp > 0);
      if (here.includes(want) && !taken.has(want.id)) return want;
      return this.nearest(here, u, (e) => !taken.has(e.id)) || this.nearest(here, u, () => true);
    },
    updateConvert(u, o, dt) {
      let t = this.byId.get(o.target);
      if (!t || t.hp <= 0 || !this.isNeutral(t)) { // hotovo nebo ho získal někdo jiný: na řadě je další z vesnice
        t = this.nextSoul(u, o.site);
        if (t) this.setOrder(u, { type: 'convert', target: t.id, site: o.site }); else this.stop(u);
        return;
      }
      const { range, time, chance } = u.def.converts;
      if (this.dist(u, t) > range + (u.act === 'pray' ? 1 : 0)) {
        u.charge = 0;
        if (u.act === 'pray') u.act = 'stand';
        o.repath = (o.repath || 0) - dt;
        if (!u.path || o.repath <= 0) {
          o.repath = 0.6;
          if (!this.goTo(u, this.rect(t), range * 0.9) && !u.path.length && (o.stuck = (o.stuck || 0) + 1) > 20) { this.stop(u); return; }
        }
        this.follow(u, dt);
        return;
      }
      u.path = null;
      this.lookAt(u, t);
      if (u.act !== 'pray') { u.act = 'pray'; u.actT = 0; }
      t.held = this.time + 0.3;
      if (t.order.type === 'move') this.stop(t);
      u.charge = Math.min(1, u.charge + dt / time);
      if (u.charge < 1) return;
      u.charge = 0;
      if (Math.random() < chance) { this.turn(t, u.owner); return; }
      if ((this.sites[t.site].foes[u.owner] || 0) > this.time) return; // už se bouří
      const revolt = Math.random() < this.risk(t.site, u.owner);
      this.sermon(u.owner, t.site, revolt, t.id);
      if (revolt) this.rouse(t.site, u, true);
    },
    // Šance, že po příštím neúspěchu vesnice na kněze zaútočí.
    risk(site, owner) { return Math.min(SET.waryMax, SET.wary * ((this.sites[site].wary[owner] || 0) + 1)); },
    // Neúspěšný pokus. Volá se i u připojeného hráče, aby riziko viděl stejně.
    sermon(owner, site, revolt, target) {
      const s = this.sites[site];
      s.wary[owner] = revolt ? 0 : (s.wary[owner] || 0) + 1; // po vzpouře začíná riziko růst znovu od začátku
      this.sermons.push([owner, site, revolt ? 1 : 0, target]);
      this.events.push({ type: 'sermon', owner, revolt, target });
    },
    // Jednotka přejde k jinému hráči. Zdraví jí zůstane.
    turn(u, owner) {
      const part = u.hp / u.maxHp;
      u.owner = owner; u.def = this.unitDef(owner, u.type); u.maxHp = u.def.hp; u.hp = part * u.maxHp;
      u.site = undefined;
      this.setOrder(u, { type: 'idle' });
      this.events.push({ type: 'join', owner, unit: u });
    },
  });
})(globalThis.VV = globalThis.VV || {});
