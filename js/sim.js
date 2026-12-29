// Simulace hry bez vazby na prohlížeč (jde spustit i v Node).
(function (VV) {
  'use strict';
  const N = VV.MAP_SIZE;
  const REACH = 0.95; // na jakou vzdálenost dosáhne ruka nebo meč
  const STEP = 0.05;
  const EMPTY = () => Object.fromEntries(Object.keys(VV.RES).map((k) => [k, 0]));
  VV.total = (load) => Object.values(load).reduce((n, v) => n + v, 0);

  class Game {
    constructor({ countries, seed = 1, map = null, viewer = 0, wealth = 1 }) {
      this.map = map || VV.createMap(seed);
      // Neutrální obyvatelé jsou další strana ve hře, za kterou nikdo nehraje.
      if (countries.some((c) => VV.COUNTRIES[c].neutrals)) countries = [...countries, 'ne'];
      this.sermons = []; // neúspěšné pokusy kněží, aby se o nich dozvěděl i druhý hráč
      this.sites = []; // neutrální vesnice, kempy a skupinky, plní je js/neutral.js
      this.viewer = viewer; // hráč, který se na hru dívá
      this.time = 0;
      this.acc = 0;
      this.nextId = 1;
      this.units = [];
      this.buildings = [];
      this.resources = [];
      this.byId = new Map();
      this.occ = new Int32Array(N * N); // id entity, která políčko zabírá
      this.blocked = Uint8Array.from(this.map.water);
      this.walk = countries.map(() => Uint8Array.from(this.map.water)); // průchodnost pro každého hráče: vlastní brána je volná
      this.projectiles = [];
      this.corpses = [];
      this.loots = []; // všechna získaná kořist, aby se o ní dozvěděl i druhý hráč
      this.events = [];
      this.winner = null;
      this.players = countries.map((country, id) => ({
        id, country, neutral: !!VV.COUNTRIES[country].neutral, res: Object.fromEntries(Object.entries(VV.START).map(([k, n]) => [k, n * wealth])), fog: new Uint8Array(N * N),
        stats: { trained: 0, killed: 0, gathered: 0, built: 0 },
        skills: new Set(), study: null, // hotová vylepšení a to, které se právě zkoumá: { id, t }
      }));
      for (const p of this.players) this.applySkills(p);
      for (const r of this.map.res) {
        const e = this.add({ kind: 'resource', res: r.type, x: r.x, y: r.y, w: 1, amount: VV.RES[r.type].amount, variant: r.variant });
        this.resources.push(e);
        this.occupy(e);
      }
      VV.STARTS.forEach((s, p) => {
        this.addBuilding('town', p, s.x, s.y, true);
        for (let i = 0; i < 4; i++) this.addUnit('vesnican', p, s.x + 0.5 + i, s.y + 4.6);
      });
      if (this.players.some((p) => p.neutral)) this.settle();
      this.updateFog();
    }

    add(e) { e.id = this.nextId++; this.byId.set(e.id, e); return e; }

    occupy(e, on = true) {
      const kind = e.res === 'wood' ? VV.FOREST : VV.SOLID;
      for (let y = e.y; y < e.y + e.w; y++) for (let x = e.x; x < e.x + e.w; x++) {
        const i = y * N + x, v = on ? kind : this.map.water[i] ? VV.SOLID : 0;
        this.occ[i] = on ? e.id : 0;
        this.blocked[i] = v;
        this.walk.forEach((w, p) => { w[i] = on && e.kind === 'building' && e.def.gate && e.owner === p ? 0 : v; });
      }
    }

    addUnit(type, owner, x, y) {
      const def = this.unitDef(owner, type);
      const u = this.add({
        kind: 'unit', type, owner, x, y, px: x, py: y, hp: def.hp, maxHp: def.hp, def,
        order: { type: 'idle' }, path: null, carry: null, cd: 0, scan: Math.random() * 0.5, face: Math.PI / 2, act: 'stand', actT: 0,
      });
      if (def.hauler) u.load = EMPTY();
      if (def.hurl || def.converts) u.charge = 0; // nabití stroje nebo postup přesvědčování 0..1
      this.units.push(u);
      return u;
    }

    addBuilding(type, owner, x, y, done = false) {
      const def = this.buildingDef(owner, type);
      const b = this.add({
        kind: 'building', type, owner, x, y, w: def.size, def, hp: done ? def.hp : 1, maxHp: def.hp,
        progress: done ? 1 : 0, queue: [], rally: null, cd: 0, seen: false, hitT: -99,
        level: 1, up: null, // úroveň budovy a postup jejího vylepšování 0..1
      });
      if (def.store) b.store = EMPTY();
      this.buildings.push(b);
      this.occupy(b);
      return b;
    }

    // ---- strom vylepšení ----
    // Vlastnosti jednotek a budov se vylepšeními mění pro celou zemi, proto má každý hráč vlastní tabulku.
    applySkills(p) {
      p.mods = { gather: {}, luck: {}, carry: 0, build: 1, train: 1 };
      p.defs = { units: {}, buildings: {} };
      for (const id of p.skills) {
        const m = VV.SKILLS[id].player || {};
        for (const res in m.gather) p.mods.gather[res] = (p.mods.gather[res] || 1) * m.gather[res];
        for (const res in m.luck) p.mods.luck[res] = (p.mods.luck[res] || 0) + m.luck[res];
        p.mods.carry += m.carry || 0; p.mods.build *= m.build || 1; p.mods.train *= m.train || 1;
      }
      for (const u of this.units) if (u.owner === p.id) { u.def = this.unitDef(p.id, u.type); u.maxHp = u.def.hp; }
      for (const b of this.buildings) if (b.owner === p.id) { b.def = this.buildingDef(p.id, b.type); b.maxHp = b.def.hp; }
    }
    improved(owner, kind, type, base, fits) {
      const p = this.players[owner], table = p.defs[kind];
      if (table[type]) return table[type];
      const def = { ...base };
      for (const id of p.skills) {
        const s = VV.SKILLS[id][kind];
        if (!s || !fits(s.who)) continue;
        for (const k in s.mul) def[k] *= s.mul[k];
        for (const k in s.add) if (k !== 'attack' || base.attack) def[k] += s.add[k]; // kdo neútočí, tomu ostré zbraně nepomůžou
      }
      return (table[type] = def);
    }
    unitDef(owner, type) { const d = VV.UNITS[type]; return this.improved(owner, 'units', type, d, (who) => (who === 'worker' ? !!d.worker : !d.worker && !d.hauler)); }
    buildingDef(owner, type) { const d = VV.BUILDINGS[type]; return this.improved(owner, 'buildings', type, d, (who) => who === 'all' || !!d.attack); }

    hasTown(p) { return this.buildings.some((b) => b.owner === p && b.type === 'town' && b.progress >= 1); }
    // Proč vylepšení zkoumat nejde; null, když jde.
    studyError(p, id) {
      const pl = this.players[p], s = VV.SKILLS[id];
      if (!VV.skillsOf(pl.country).includes(id)) return 'Tohle vylepšení tvoje země nemá.';
      if (pl.skills.has(id)) return 'Tohle vylepšení už máš.';
      if (s.needs && !pl.skills.has(s.needs)) return `Nejdřív potřebuješ: ${VV.SKILLS[s.needs].name}.`;
      if (pl.study) return 'Zkoumat jde jen jedno vylepšení najednou.';
      if (!this.hasTown(p)) return 'K vylepšování potřebuješ městské centrum.';
      if (!this.canAfford(p, this.price(p, s.cost))) return 'Nemáš dost surovin.';
      return null;
    }
    study(p, id) {
      const error = this.studyError(p, id);
      if (error) return { error };
      this.pay(p, this.price(p, VV.SKILLS[id].cost));
      this.players[p].study = { id, t: 0 };
      return {};
    }
    cancelStudy(p) {
      const pl = this.players[p];
      if (pl.study) { this.pay(p, this.price(p, VV.SKILLS[pl.study.id].cost), 1); pl.study = null; }
    }
    updateStudy(p, dt) {
      if (!p.study || !this.hasTown(p.id)) return; // bez centra zkoumání stojí
      p.study.t += dt / VV.SKILLS[p.study.id].time;
      if (p.study.t < 1) return;
      const { id } = p.study;
      p.study = null; p.skills.add(id);
      const own = [...this.units, ...this.buildings].filter((e) => e.owner === p.id), health = own.map((e) => e.hp / e.maxHp);
      this.applySkills(p);
      own.forEach((e, i) => { e.hp = health[i] * e.maxHp; });
      this.events.push({ type: 'skill', owner: p.id, skill: id });
    }

    // ---- úroveň městského centra ----
    townLevel(p) { return this.buildings.reduce((n, b) => (b.owner === p && b.type === 'town' && b.progress >= 1 ? Math.max(n, b.level) : n), 0); }
    upgradeError(b) {
      if (!b.def.upgrade || b.progress < 1) return 'Tuhle budovu vylepšit nejde.';
      if (b.level > 1) return 'Budova už je na nejvyšší úrovni.';
      if (b.up !== null) return 'Budova se už vylepšuje.';
      if (!this.canAfford(b.owner, this.price(b.owner, b.def.upgrade.cost))) return 'Nemáš dost surovin.';
      return null;
    }
    upgrade(b) {
      const error = this.upgradeError(b);
      if (error) return { error };
      this.pay(b.owner, this.price(b.owner, b.def.upgrade.cost));
      b.up = 0;
      return {};
    }
    cancelUpgrade(b) { if (b.up !== null) { this.pay(b.owner, this.price(b.owner, b.def.upgrade.cost), 1); b.up = null; } }

    // ---- pozorovací věž, vagón a kanon ----
    // Kdo stojí na věži nebo veze vagón, zůstává obyčejnou jednotkou, jen má v `post` id věže nebo vagónu.
    crewOf(e) { return this.units.filter((u) => u.post === e.id); }
    crew(b) { return (b.def.post && this.units.find((u) => u.post === b.id)) || null; }
    room(e) { return e.kind === 'resource' || (e.kind === 'building' && e.progress < 1) ? 0 : Math.max(0, (e.kind === 'unit' ? e.def.crew || 0 : e.def.post ? 1 : 0) - this.crewOf(e).length); }
    canEnter(u, e) { return e.owner === u.owner && !u.def.crew && !u.def.huge && (!e.def.driver || !!u.def.worker) && (!e.def.soldiers || (!u.def.worker && !!u.def.attack)) && u.post !== e.id && this.room(e) > 0; }
    // Vagón bez plné posádky nikam nejede a kanon ani nestřílí.
    manned(u) { return !u.def.crew || !this.room(u); }
    // Kolik zranění ze střely projde: v okolí vlastního vagónu jen část. Víc vagónů se nesčítá.
    cover(t) {
      let taken = 1;
      if (t.kind === 'unit') for (const u of this.units) if (u.def.cover && u.owner === t.owner && u.hp > 0 && this.dist(t, u) <= u.def.cover.range) taken = Math.min(taken, u.def.cover.taken);
      return taken;
    }
    climbDown(u, order) {
      const b = this.byId.get(u.post), t = this.byId.get(order.target);
      u.post = 0;
      if (!b) return;
      const r = b.kind === 'unit' ? { x: Math.floor(b.x), y: Math.floor(b.y), w: 1 } : b;
      const s = this.freeSpot(r, Number.isFinite(order.x) ? order : t ? this.center(t) : { x: r.x + r.w + 1, y: r.y + r.w + 1 });
      if (s) { u.x = u.px = s.x; u.y = u.py = s.y; }
    }
    updateEnter(u, o, dt) {
      const b = this.byId.get(o.target);
      if (!b || !this.canEnter(u, b)) { this.stop(u); return; }
      if (this.dist(u, b) > REACH) {
        if (!u.path && !this.goTo(u, this.rect(b), 0.75) && !u.path.length) { this.stop(u); return; }
        this.follow(u, dt);
        return;
      }
      const c = this.center(b);
      this.setOrder(u, { type: 'guard' });
      u.post = b.id; u.x = u.px = c.x; u.y = u.py = c.y;
      // Vozka se rozjede ke kempu, který už vůz přidělený má.
      const camp = b.def.hauler && this.byId.get(b.camp);
      if (camp) this.haul(b, camp);
    }

    // ---- trebuchet ----
    hurlError(u, x, y) {
      if (!u.def.hurl) return 'Tahle jednotka na místo střílet neumí.';
      if (!this.manned(u)) return `${u.def.name} nemá obsluhu.`;
      if (u.charge < 1) return `${u.def.name} se ještě nabíjí.`;
      if (Math.hypot(x - u.x, y - u.y) > u.def.hurl.range) return `Tam ${u.def.name.toLowerCase()} nedostřelí.`;
      return null;
    }
    // Rozptyl: do jaké vzdálenosti od cíle může kámen dopadnout. Roste se vzdáleností.
    scatter(u, x, y) { return (u.def.hurl.spread * Math.hypot(x - u.x, y - u.y)) / u.def.hurl.range; }
    // Vystřelí všechny označené, které můžou. Chyba, jen když nemůže žádný.
    fireError(units, x, y) { const errors = units.map((u) => this.hurlError(u, x, y)); return errors.includes(null) ? null : errors[0]; }
    fire(units, x, y) {
      const error = this.fireError(units, x, y);
      if (error) return { error };
      for (const u of units) if (!this.hurlError(u, x, y)) {
        const { hurl } = u.def, d = Math.hypot(x - u.x, y - u.y), dur = Math.max(0.9, d / hurl.speed);
        this.setOrder(u, { type: 'idle' });
        if (d > 0.01) u.face = Math.atan2(y - u.y, x - u.x);
        u.charge = 0; u.strikes = (u.strikes || 0) + 1;
        const a = Math.random() * Math.PI * 2, off = Math.sqrt(Math.random()) * this.scatter(u, x, y), inside = (v) => Math.max(0.01, Math.min(N - 0.01, v));
        this.projectiles.push({ x: u.x, y: u.y, z: 92, tx: inside(x + Math.cos(a) * off), ty: inside(y + Math.sin(a) * off), target: 0, tz: 0, t: -VV.HURL / dur, dur, hurl, by: u.id, owner: u.owner, shot: 'stone' });
      }
      return {};
    }
    // Kámen dopadl: zraní nepřátele v okruhu. Vlastním neublíží a na posádky a hlídky nedosáhne.
    crash(s) {
      const by = this.byId.get(s.by) || { owner: s.owner, hp: 0 }, hit = (e) => e.owner !== s.owner && e.hp > 0 && !e.post && VV.rectDist(s.tx, s.ty, this.rect(e)) <= s.hurl.splash;
      for (const e of [...this.units, ...this.buildings].filter(hit)) this.damage(e, e.kind === 'building' ? s.hurl.siege : Math.max(1, s.hurl.damage - e.def.armor) * this.cover(e), by);
    }
    // Dostavěný stroj přestane být budovou a stane se jednotkou.
    rollOut(b) {
      const c = this.center(b);
      this.byId.delete(b.id); this.buildings.splice(this.buildings.indexOf(b), 1); this.occupy(b, false);
      const u = this.addUnit(b.def.becomes, b.owner, c.x, c.y);
      u.hp = Math.max(1, (b.hp / b.maxHp) * u.maxHp);
    }

    // ---- dotazy ----
    pop(p) { return this.units.reduce((n, u) => n + (u.owner === p), 0); }
    queued(p) { return this.buildings.reduce((n, b) => n + (b.owner === p ? b.queue.length : 0), 0); }
    popCap(p) {
      return Math.min(VV.POP_MAX, this.buildings.reduce((n, b) => n + (b.owner === p && b.progress >= 1 ? b.def.pop : 0), 0));
    }
    // Kolik to hráče opravdu stojí. Některá země má všechno zadarmo.
    price(p, cost) { return VV.COUNTRIES[this.players[p].country].free ? {} : cost; }
    canAfford(p, cost) { return Object.keys(cost).every((k) => this.players[p].res[k] >= cost[k]); }
    pay(p, cost, sign = -1) { for (const k in cost) this.players[p].res[k] += sign * cost[k]; }
    rect(e) { return e.kind === 'unit' ? { x: e.x, y: e.y, w: 0 } : { x: e.x, y: e.y, w: e.w }; }
    center(e) { return e.kind === 'unit' ? { x: e.x, y: e.y } : { x: e.x + e.w / 2, y: e.y + e.w / 2 }; }
    dist(u, e) { return VV.rectDist(u.x, u.y, this.rect(e)); }
    visible(p, e) { const c = this.center(e); return this.players[p].fog[Math.floor(c.y) * N + Math.floor(c.x)] === 2; }

    canPlace(type, x, y, owner) {
      // Hradby a brána smí až na okraj mapy, jinak by se daly obejít. Kolem ostatních budov tam zůstává cesta.
      const { size: w, barrier } = VV.BUILDINGS[type], edge = barrier ? 0 : 1;
      if (x < edge || y < edge || x + w > N - edge || y + w > N - edge) return false;
      for (let j = y; j < y + w; j++) for (let i = x; i < x + w; i++) {
        if (!this.players[owner].fog[j * N + i]) return false;
        if (this.blocked[j * N + i] && !(VV.BUILDINGS[type].gate && this.ownWall(i, j, owner))) return false;
      }
      return true;
    }
    // Vlastní hradba na políčku; bránu jde postavit místo ní.
    ownWall(x, y, owner) { const b = this.byId.get(this.occ[y * N + x]); return b && b.owner === owner && b.def.barrier && !b.def.gate ? b : null; }

    nearest(list, from, test, max = Infinity) {
      let best = null, bd = max;
      for (const e of list) {
        if (!test(e)) continue;
        const d = this.dist(from, e);
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    }

    openResource(r) {
      for (let y = r.y - 1; y <= r.y + 1; y++) for (let x = r.x - 1; x <= r.x + 1; x++) {
        if (x >= 0 && y >= 0 && x < N && y < N && !this.blocked[y * N + x]) return true;
      }
      return false;
    }
    nearestResource(from, res, max = Infinity) {
      return this.nearest(this.resources, from, (r) => r.res === res && this.openResource(r), max);
    }

    // ---- příkazy ----
    setOrder(u, order) {
      if (u.post && order.type !== 'guard') this.climbDown(u, order);
      u.order = order; u.path = null; u.act = 'stand';
      if (u.def.converts) u.charge = 0;
      if (order.type !== 'build' && order.type !== 'gather') u.lastGather = null;
    }

    move(units, x, y, attackMove = false) {
      // Jednotky se rozestaví do mřížky kolem cíle.
      const cols = Math.ceil(Math.sqrt(units.length));
      units.forEach((u, i) => {
        const ox = ((i % cols) - (cols - 1) / 2) * 0.8;
        const oy = (Math.floor(i / cols) - (Math.ceil(units.length / cols) - 1) / 2) * 0.8;
        const tx = Math.min(N - 0.6, Math.max(0.6, x + ox)), ty = Math.min(N - 0.6, Math.max(0.6, y + oy));
        this.setOrder(u, { type: attackMove && !u.def.worker && u.def.attack ? 'amove' : 'move', x: tx, y: ty });
      });
    }
    gather(u, r) {
      if (!u.def.worker) return;
      this.setOrder(u, { type: 'gather', target: r.id, res: r.res, x: r.x, y: r.y, state: 'go' });
    }
    // drop = budova, kterou hráč vybral; jinak se nese do nejbližší
    returnCargo(u, drop) {
      if (u.carry) this.setOrder(u, { type: 'gather', target: 0, res: u.carry.res, x: u.x, y: u.y, state: 'return', once: true, drop: drop ? drop.id : 0 });
    }
    // Vůz: do kempu jede nakládat, do městského centra vyložit. Kemp mu přidělí hráč (camp), potom mezi nimi jezdí sám.
    haul(u, b) {
      this.setOrder(u, b.def.store ? { type: 'haul', target: b.id, state: 'load', wait: 0 } : { type: 'haul', target: u.camp || 0, drop: b.id, state: 'unload', wait: 0 });
      if (b.def.store) u.camp = b.id;
    }
    attack(u, target) { this.setOrder(u, { type: 'attack', target: target.id }); }
    build(u, b) {
      if (!u.def.worker) return;
      const last = u.order.type === 'gather' ? { ...u.order, state: 'go' } : u.lastGather;
      this.setOrder(u, { type: 'build', target: b.id });
      b.waiting = false;
      u.lastGather = last;
    }
    stop(u) { if (!u.post) this.setOrder(u, { type: 'idle' }); }
    leave(e) { for (const u of this.crewOf(e)) this.setOrder(u, { type: 'idle' }); }

    // Příkaz pravým tlačítkem na entitu: podle cíle vybere správnou činnost.
    command(units, target) {
      // Na prázdnou věž nebo k vagónu jdou ti, kdo jsou nejblíž.
      const from = this.center(target), far = (u) => this.dist(u, target);
      const guards = units.filter((u) => this.canEnter(u, target)).sort((a, b) => far(a) - far(b) || a.id - b.id).slice(0, this.room(target));
      const neutral = this.isNeutral(target), peace = neutral && units.some((u) => u.def.converts); // s knězem se jde v míru, vojáci ho jen doprovodí
      for (const u of units) {
        if (u === target || (u.post && u.post === target.id)) continue;
        if (guards.includes(u)) { this.setOrder(u, { type: 'enter', target: target.id }); continue; }
        if (neutral && u.def.converts) { const t = this.nextSoul(u, target.site, target); if (t) this.setOrder(u, { type: 'convert', target: t.id, site: target.site }); else this.move([u], from.x, from.y); continue; }
        if (peace) { this.move([u], from.x, from.y); continue; }
        if (u.def.hauler && target.owner === u.owner && target.kind === 'building' && target.def.dropoff && target.progress >= 1) this.haul(u, target);
        else if (target.kind === 'resource') {
          if (u.def.worker) this.gather(u, target); else this.move([u], target.x + 0.5, target.y + 0.5);
        } else if (target.owner !== u.owner && u.def.attack) this.attack(u, target);
        else if (target.kind === 'building' && u.def.worker && (target.progress < 1 || (target.hp < target.maxHp && !(u.carry && target.def.dropoff)))) this.build(u, target);
        else if (target.kind === 'building' && u.carry && target.def.dropoff) this.returnCargo(u, target);
        else this.move([u], from.x, from.y);
      }
    }

    // Proč stavba nebo výcvik nejde; null, když jde.
    placeError(type, x, y, owner) {
      if (VV.BUILDINGS[type].fixed) return `${VV.BUILDINGS[type].name} se postavit nedá.`;
      if (!VV.canBuild(this.players[owner].country, type)) return 'Tohle tvoje země stavět neumí.';
      if (this.townLevel(owner) < (VV.BUILDINGS[type].town || 0)) return `Nejdřív vylepši městské centrum na ${VV.BUILDINGS[type].town}. úroveň.`;
      if (!this.canAfford(owner, this.price(owner, VV.BUILDINGS[type].cost))) return 'Nemáš dost surovin.';
      if (!this.canPlace(type, x, y, owner)) return 'Tady se stavět nedá.';
      return null;
    }
    trainError(b, type) {
      const p = b.owner;
      if (b.progress < 1 || !VV.trainsIn(this.players[p].country, b.type).includes(type)) return 'Tohle tady cvičit nejde.';
      if (b.level < (VV.UNITS[type].level || 1)) return `Nejdřív vylepši kasárna na ${VV.UNITS[type].level}. úroveň.`;
      if (b.queue.length >= 5) return 'Fronta je plná.';
      if (this.pop(p) + this.queued(p) >= this.popCap(p)) {
        return this.popCap(p) >= VV.POP_MAX ? 'Dosáhl jsi nejvyššího počtu obyvatel.' : 'Nemáš kde ubytovat další lidi. Postav dům.';
      }
      if (!this.canAfford(p, this.price(p, VV.UNITS[type].cost))) return 'Nemáš dost surovin.';
      return null;
    }

    placeBuilding(type, x, y, owner, builders) {
      const def = VV.BUILDINGS[type], error = this.placeError(type, x, y, owner);
      if (error) return { error };
      this.pay(owner, this.price(owner, def.cost));
      const old = def.gate && this.ownWall(x, y, owner);
      if (old) { this.byId.delete(old.id); this.buildings.splice(this.buildings.indexOf(old), 1); this.occupy(old, false); }
      const b = this.addBuilding(type, owner, x, y);
      b.waiting = !builders.some((u) => u.def.worker);
      for (const u of builders) this.build(u, b);
      return { building: b };
    }

    // Hradby v čáře. Obsazená políčka se přeskočí a staví se, dokud stačí suroviny.
    wallPlan(x0, y0, x1, y1, owner) {
      let left = Infinity;
      const cost = this.price(owner, VV.BUILDINGS.wall.cost), { res } = this.players[owner];
      for (const k in cost) left = Math.min(left, Math.floor(res[k] / cost[k]));
      return VV.lineTiles(x0, y0, x1, y1).map((t) => {
        const free = this.canPlace('wall', t.x, t.y, owner);
        return { ...t, free, ok: free && left-- > 0, have: !!this.ownWall(t.x, t.y, owner) };
      });
    }
    wallError(x0, y0, x1, y1, owner) {
      const plan = this.wallPlan(x0, y0, x1, y1, owner);
      return plan.some((t) => t.ok) ? null : plan.some((t) => t.free) ? 'Nemáš dost surovin.' : 'Tady se stavět nedá.';
    }
    placeWall(x0, y0, x1, y1, owner, builders) {
      const error = this.wallError(x0, y0, x1, y1, owner);
      if (error) return { error };
      const parts = this.wallPlan(x0, y0, x1, y1, owner).filter((t) => t.ok).map((t) => {
        this.pay(owner, this.price(owner, VV.BUILDINGS.wall.cost));
        return this.addBuilding('wall', owner, t.x, t.y);
      });
      if (!builders.some((u) => u.def.worker)) for (const b of parts) b.waiting = true;
      // Stavitelé se rozdělí po délce, na další díl pak přejdou sami.
      builders.forEach((u, i) => this.build(u, parts[Math.floor((i * parts.length) / builders.length)]));
      return { buildings: parts };
    }

    train(b, type) {
      const error = this.trainError(b, type);
      if (error) return { error };
      this.pay(b.owner, this.price(b.owner, VV.UNITS[type].cost));
      b.queue.push({ type, t: 0 });
      return {};
    }
    cancelTrain(b, i) {
      const [q] = b.queue.splice(i, 1);
      if (q) this.pay(b.owner, this.price(b.owner, VV.UNITS[q.type].cost), 1);
    }

    demolish(e) { this.damage(e, 1e9, null); }

    // ---- průběh ----
    update(dt) {
      this.acc += Math.min(dt, 0.5);
      while (this.acc >= STEP) { this.acc -= STEP; this.tick(STEP); }
      this.alpha = this.acc / STEP;
    }

    tick(dt) {
      if (this.winner !== null) return;
      this.time += dt;
      for (const u of this.units) { u.px = u.x; u.py = u.y; }
      for (const u of [...this.units]) if (u.hp > 0) this.updateUnit(u, dt);
      this.separate(dt);
      this.moveCrews();
      for (const b of [...this.buildings]) if (b.hp > 0) this.updateBuilding(b, dt);
      this.updateProjectiles(dt);
      for (const p of this.players) this.updateStudy(p, dt);
      for (const c of this.corpses) c.t += dt;
      this.corpses = this.corpses.filter((c) => c.t < 8);
      const beat = Math.floor(this.time / 0.25);
      if (beat !== this.fogBeat) { this.fogBeat = beat; this.updateFog(); }
      for (const p of this.players) if (p.ai) p.ai.update(dt);
    }

    // Posádka jede s vagónem.
    moveCrews() {
      for (const u of this.units) {
        const w = u.post && this.byId.get(u.post);
        if (w && w.kind === 'unit') { u.x = w.x; u.y = w.y; u.face = w.face; u.act = w.act === 'walk' ? 'walk' : 'stand'; }
      }
    }

    // Kdo přijde o poslední dostavěné městské centrum, prohrál. Volá se hned po zničení centra,
    // takže když padnou obě centra téměř naráz, prohrává ten, komu spadlo dřív.
    checkEnd() {
      if (this.winner !== null) return;
      const alive = this.players.filter((p) => this.hasTown(p.id));
      if (alive.length === 1) { this.winner = alive[0].id; this.events.push({ type: 'end', winner: this.winner }); }
    }

    ground(x, y) { return this.blocked[Math.floor(y) * N + Math.floor(x)]; }
    groundFor(u, x = u.x, y = u.y) { return this.walk[u.owner][Math.floor(y) * N + Math.floor(x)]; }

    goTo(u, r, reach) {
      const walk = this.walk[u.owner], res = VV.findPath(u.def.crew && !u.def.forest ? walk.map((v) => (v === VV.FOREST ? VV.SOLID : v)) : walk, u.x, u.y, r, reach, u.def.forest); // vagón ani kanon mezi stromy neprojede
      u.path = res.path;
      // Políčko je dost blízko, jen jednotka stojí na jeho vzdáleném okraji: popojde doprostřed.
      if (res.reached && reach && !u.path.length && this.ground(u.x, u.y) !== VV.FOREST) u.path.push({ x: Math.floor(u.x) + 0.5, y: Math.floor(u.y) + 0.5 });
      return res.reached;
    }

    // Když k cíli není volná cesta: nepřátelská budova, kterou je potřeba prorazit jako první. Null, když by to nepomohlo.
    breach(u, r, reach) {
      const grid = Uint8Array.from(this.walk[u.owner]);
      for (const b of this.buildings) if (b.owner !== u.owner && !this.isNeutral(b)) for (let y = b.y; y < b.y + b.w; y++) grid.fill(VV.BREACH, y * N + b.x, y * N + b.x + b.w);
      const { path } = VV.findPath(grid, u.x, u.y, r, reach), last = (p) => (p && p.length ? p[p.length - 1] : u), left = (p) => VV.rectDist(last(p).x, last(p).y, r);
      if (left(path) > left(u.path) - 0.3) return null;
      for (const p of path) { const i = Math.floor(p.y) * N + Math.floor(p.x); if (grid[i] === VV.BREACH) return this.byId.get(this.occ[i]); }
      return null;
    }

    // Posune jednotku po cestě. Vrací true, když došla.
    follow(u, dt) {
      if (!u.path || !u.path.length) { u.path = null; return true; }
      let left = u.def.speed * dt * (this.ground(u.x, u.y) === VV.FOREST ? u.def.forest || VV.FOREST_SPEED : 1);
      while (left > 0 && u.path.length) {
        const t = u.path[0], dx = t.x - u.x, dy = t.y - u.y, d = Math.hypot(dx, dy);
        if (d > 0.01) u.face = Math.atan2(dy, dx);
        const s = d > left ? left / d : 1, nx = u.x + dx * s, ny = u.y + dy * s;
        const here = Math.floor(u.y) * N + Math.floor(u.x), next = Math.floor(ny) * N + Math.floor(nx);
        // Mezitím tu někdo postavil budovu: cestu je potřeba najít znovu.
        const walk = this.walk[u.owner];
        if (next !== here && walk[next] === VV.SOLID && walk[here] !== VV.SOLID) { u.path = null; u.act = 'stand'; return false; }
        u.x = nx; u.y = ny;
        if (d > left) break;
        left -= d; u.path.shift();
      }
      u.act = 'walk';
      if (!u.path.length) { u.path = null; u.act = 'stand'; return true; }
      return false;
    }

    lookAt(u, e) { const c = this.center(e); u.face = Math.atan2(c.y - u.y, c.x - u.x); }

    findEnemy(u, range) {
      const foe = (e) => this.hostile(u, e) && e.hp > 0 && !e.post; // na toho, kdo je na věži, se nedosáhne
      return this.nearest(this.units, u, foe, range) || this.nearest(this.buildings, u, (b) => foe(b) && !b.def.barrier, range);
    }

    updateUnit(u, dt) {
      const o = u.order;
      u.cd = Math.max(0, u.cd - dt);
      u.actT += dt;
      if (u.def.hurl && u.charge < 1 && this.manned(u)) u.charge = Math.min(1, u.charge + dt / u.def.reload);
      // Bez posádky vagón stojí, jen uvolní místo stavbě, kterou na něm někdo založil.
      if (!this.manned(u) && this.groundFor(u) !== VV.SOLID) { if (o.type !== 'idle') this.setOrder(u, { type: 'idle' }); u.act = 'stand'; return; }
      switch (o.type) {
        case 'idle': {
          if (this.players[u.owner].neutral && this.stroll(u, dt)) break;
          // Jednotka, na které někdo založil stavbu, uhne na volné místo.
          if (this.groundFor(u) === VV.SOLID) { this.move([u], u.x, u.y); break; }
          u.act = 'stand';
          u.scan -= dt;
          if (u.scan <= 0 && !u.def.worker && u.def.attack) {
            u.scan = 0.4;
            const e = this.findEnemy(u, u.def.vision);
            if (e) this.setOrder(u, { type: 'attack', target: e.id, home: { x: u.x, y: u.y } });
          }
          break;
        }
        case 'move':
        case 'amove': {
          if (o.type === 'amove') {
            u.scan -= dt;
            if (u.scan <= 0) {
              u.scan = 0.4;
              const e = this.findEnemy(u, u.def.vision);
              if (e) { this.setOrder(u, { type: 'attack', target: e.id, then: { type: 'amove', x: o.x, y: o.y } }); break; }
            }
          }
          if (!u.path) {
            if (o.tries > 4) { this.stop(u); break; }
            o.tries = (o.tries || 0) + 1;
            this.goTo(u, { x: Math.floor(o.x), y: Math.floor(o.y), w: 1 }, 0);
            const last = u.path[u.path.length - 1];
            if (last && this.ground(o.x, o.y) !== VV.FOREST && Math.floor(last.x) === Math.floor(o.x) && Math.floor(last.y) === Math.floor(o.y)) { last.x = o.x; last.y = o.y; }
          }
          if (this.follow(u, dt)) {
            // Útočný pochod se zastavil o hradby: prorazí je a jde dál.
            const wall = o.type === 'amove' && Math.hypot(o.x - u.x, o.y - u.y) > 1 && this.breach(u, { x: Math.floor(o.x), y: Math.floor(o.y), w: 1 }, 0);
            if (wall) this.setOrder(u, { type: 'attack', target: wall.id, then: { type: 'amove', x: o.x, y: o.y } }); else this.stop(u);
          }
          break;
        }
        case 'attack': this.updateAttack(u, o, dt); break;
        case 'gather': this.updateGather(u, o, dt); break;
        case 'build': this.updateBuild(u, o, dt); break;
        case 'haul': this.updateHaul(u, o, dt); break;
        case 'enter': this.updateEnter(u, o, dt); break;
        case 'convert': this.updateConvert(u, o, dt); break;
        case 'guard': u.act = 'stand'; break;
      }
    }

    updateAttack(u, o, dt) {
      let t = this.byId.get(o.target);
      if (t && t.post) { o.target = t.post; t = this.byId.get(t.post); u.path = null; } // cíl vylezl na věž: zaútočí na ni
      const lost = t && t.kind === 'unit' && this.dist(u, t) > u.def.vision + 5;
      if (this.strayed(u)) { this.setOrder(u, { type: 'move', ...u.home }); return; }
      if (!t || t.hp <= 0 || lost || t.owner === u.owner || (this.isNeutral(u) && !this.hostile(u, t))) { // vlastní se z cíle stane, když ho mezitím přetáhne kněz
        const next = o.then || (o.home ? { type: 'amove', x: o.home.x, y: o.home.y } : { type: 'idle' });
        this.setOrder(u, { ...next });
        u.scan = 0;
        return;
      }
      const reach = u.def.reach || Math.max(REACH, u.def.range);
      if (this.dist(u, t) <= reach) {
        u.path = null;
        this.lookAt(u, t);
        if (u.act !== 'attack') { u.act = 'attack'; u.actT = 0; if (u.def.aim) u.cd = Math.max(u.cd, u.def.aim); }
        if (u.cd <= 0) { u.cd = u.def.reload; u.actT = 0; u.strikes = (u.strikes || 0) + 1; this.strike(u, t); }
        return;
      }
      o.repath = (o.repath || 0) - dt;
      if (!u.path || (t.kind === 'unit' && o.repath <= 0)) {
        o.repath = 0.6;
        const ok = this.goTo(u, this.rect(t), reach * 0.9);
        // Cíl je za hradbami: nejdřív je prorazí. Kdo jen hlídá, ten se do cizích hradeb sám nepustí.
        const wall = !ok && !o.home && this.breach(u, this.rect(t), reach * 0.9);
        if (wall && wall !== t) { this.setOrder(u, { type: 'attack', target: wall.id, then: { type: 'attack', target: t.id, then: o.then } }); return; }
        if (!ok && !u.path.length) {
          // K cíli se nedá dostat; po chvíli to vzdá.
          o.stuck = (o.stuck || 0) + 1;
          if (o.stuck > 20 || o.home) { u.scan = 2; this.setOrder(u, o.then ? { ...o.then } : { type: 'idle' }); return; }
        }
      }
      this.follow(u, dt);
    }

    strike(a, t) {
      const def = a.def;
      const dmg = t.kind === 'building' ? def.attack * ((t.def.barrier && def.breach) || def.siege || 1) : Math.max(1, def.attack - t.def.armor);
      if (def.range) {
        const s = this.center(a), c = this.center(t);
        this.projectiles.push({
          x: s.x, y: s.y, z: a.kind === 'building' ? 90 : 18, tx: c.x, ty: c.y, target: t.id, tz: t.kind === 'building' ? 30 : 12,
          t: 0, dur: Math.max(0.12, Math.hypot(c.x - s.x, c.y - s.y) / ({ bullet: 22, ball: 16 }[def.shot] || 10)), dmg, by: a.id, owner: a.owner, shot: def.shot || 'arrow',
        });
      } else {
        // Kdo dupe, zraní i nepřátele kolem cíle.
        const near = def.stomp ? this.units.filter((u) => u !== t && this.hostile(a, u) && u.hp > 0 && !u.post && this.dist(u, t) <= def.stomp.range) : [];
        this.damage(t, dmg, a);
        for (const u of near) this.damage(u, Math.max(1, def.attack * def.stomp.part - u.def.armor), a);
      }
    }

    damage(t, dmg, by) {
      if (t.hp <= 0) return;
      t.hp -= dmg;
      t.hitT = this.time;
      if (by) {
        this.provoke(t, by);
        this.events.push({ type: 'hit', owner: t.owner, x: this.center(t).x, y: this.center(t).y });
        // Napadený voják se brání.
        if (t.kind === 'unit' && !t.def.worker && t.def.attack && t.order.type === 'idle' && by.hp > 0 && by.owner !== t.owner) {
          this.setOrder(t, { type: 'attack', target: by.id, home: { x: t.x, y: t.y } });
        }
      }
      if (t.hp <= 0) {
        this.kill(t, by);
        if (t.type === 'town') this.checkEnd();
      }
    }

    // Kořist: kdo dobyje kemp nebo zničí vůz, získá část surovin, které tam byly.
    loot(t, owner) {
      const goods = t.store || t.load;
      if (!goods || owner === t.owner || this.players[owner].neutral) return;
      const from = t.store ? 'camp' : 'cart', got = {};
      for (const k in goods) got[k] = Math.round(goods[k] * VV.LOOT[from]);
      if (!VV.total(got)) return;
      this.pay(owner, got, 1);
      this.loots.push([owner, t.owner, from, ...Object.values(got)]);
      this.events.push({ type: 'loot', owner, victim: t.owner, from, got });
    }

    kill(t, by) {
      this.byId.delete(t.id);
      if (by) { this.players[by.owner].stats.killed++; this.loot(t, by.owner); }
      for (const u of this.units) if (u.post === t.id) { u.post = 0; this.setOrder(u, { type: 'idle' }); } // hlídka pád věže a posádka zkázu vagónu přežije
      if (t.kind === 'unit') {
        this.units.splice(this.units.indexOf(t), 1);
        this.corpses.push({ id: t.id, type: t.type, owner: t.owner, x: t.x, y: t.y, face: t.face, load: t.load, t: 0 });
      } else {
        this.buildings.splice(this.buildings.indexOf(t), 1);
        this.occupy(t, false);
        for (const q of t.queue) this.pay(t.owner, this.price(t.owner, VV.UNITS[q.type].cost), 1);
        this.cancelUpgrade(t);
        this.corpses.push({ building: t.type, w: t.w, owner: t.owner, x: t.x, y: t.y, t: 0 });
      }
    }

    updateGather(u, o, dt) {
      const p = this.players[u.owner];
      if (o.state === 'return') {
        const usable = (b) => !!b && b.owner === u.owner && b.def.dropoff && b.progress >= 1, chosen = this.byId.get(o.drop), drop = usable(chosen) ? chosen : this.nearest(this.buildings, u, usable);
        if (!drop || !u.carry) { this.stop(u); return; }
        if (this.dist(u, drop) <= REACH) {
          (drop.store || p.res)[u.carry.res] += u.carry.n;
          p.stats.gathered += u.carry.n;
          u.carry = null; u.path = null;
          if (o.once) { this.stop(u); return; }
          o.state = 'go';
          return;
        }
        if (!u.path && !this.goTo(u, this.rect(drop), 0.75) && !u.path.length) { this.stop(u); return; }
        this.follow(u, dt);
        return;
      }
      let r = this.byId.get(o.target);
      if (!r) {
        r = this.nearestResource({ x: o.x + 0.5, y: o.y + 0.5 }, o.res, 9);
        if (!r) {
          if (u.carry && u.carry.n >= 1) { o.state = 'return'; o.once = true; } else this.stop(u);
          return;
        }
        this.retarget(u, o, r);
      }
      if (this.dist(u, r) <= REACH) {
        u.path = null; o.tries = 0;
        this.lookAt(u, r);
        u.act = 'work';
        if (!u.carry || u.carry.res !== o.res) u.carry = { res: o.res, n: 0 };
        const rate = VV.RES[o.res].rate * (VV.COUNTRIES[p.country].gather[o.res] || 1) * (p.mods.gather[o.res] || 1), full = VV.CARRY_MAX + p.mods.carry;
        const got = Math.min(rate * dt, r.amount, Math.max(0, full - u.carry.n)), whole = Math.floor(u.carry.n);
        r.amount -= got; u.carry.n += got;
        if (r.amount <= 0.001) this.removeResource(r);
        if (u.carry.n >= full - 0.001) { u.carry.n = Math.max(full, u.carry.n); o.state = 'return'; }
        // Kus navíc: losuje se za každý celý vytěžený kus a z ložiska neubyde. Poslední se vejde i do plné nůše.
        if (Math.floor(u.carry.n) > whole && Math.random() < (p.mods.luck[o.res] || 0)) u.carry.n += 1;
        return;
      }
      if (!u.path) {
        const ok = this.goTo(u, this.rect(r), 0.75);
        if (!ok) {
          // Uvnitř lesa: vezme nejbližší dostupný kus stejné suroviny.
          o.tries = (o.tries || 0) + 1;
          const end = u.path[u.path.length - 1] || u;
          const alt = this.nearestResource(end, o.res, 6);
          if (o.tries > 5 || !alt) { this.stop(u); return; }
          if (alt.id !== o.target) { this.retarget(u, o, alt); return; }
        }
      }
      this.follow(u, dt);
    }

    updateHaul(u, o, dt) {
      const ready = (b, store) => !!b && b.owner === u.owner && b.def.dropoff && !!b.def.store === store && b.progress >= 1;
      const pick = (id, store) => { const b = this.byId.get(id); return ready(b, store) ? b : store ? null : this.nearest(this.buildings, u, (x) => ready(x, store)); };
      const loading = o.state === 'load', b = pick(loading ? o.target : o.drop, loading);
      if (!b) {
        // Bez přiděleného kempu (nebo když padl) doručí, co veze, a zastaví. Jiný kemp si sám nevybírá.
        if (loading && VV.total(u.load) >= 1) { o.state = 'unload'; u.path = null; } else this.stop(u);
        return;
      }
      if (!loading && o.drop !== b.id) { o.drop = b.id; u.path = null; }
      if (this.dist(u, b) > REACH) {
        if (!u.path && !this.goTo(u, this.rect(b), 0.75) && !u.path.length) { this.stop(u); return; }
        this.follow(u, dt);
        return;
      }
      u.path = null; u.act = 'stand';
      if (!loading) {
        this.pay(u.owner, u.load, 1);
        u.load = EMPTY(); o.state = 'load'; o.wait = 0; o.drop = 0;
        return;
      }
      for (const k of Object.keys(b.store).sort((x, y) => b.store[y] - b.store[x])) {
        const n = Math.min(b.store[k], Math.max(0, u.def.hauler - VV.total(u.load)));
        b.store[k] -= n; u.load[k] += n;
      }
      const n = VV.total(u.load);
      o.wait = n < 1 ? 0 : o.wait + dt;
      if (n >= u.def.hauler - 0.001 || o.wait >= VV.HAUL_WAIT) o.state = 'unload';
    }

    retarget(u, o, r) { o.target = r.id; o.x = r.x; o.y = r.y; u.path = null; }

    removeResource(r) {
      r.amount = 0;
      this.byId.delete(r.id);
      this.resources.splice(this.resources.indexOf(r), 1);
      this.occupy(r, false);
    }

    updateBuild(u, o, dt) {
      const b = this.byId.get(o.target);
      if (!b || (b.progress >= 1 && b.hp >= b.maxHp)) { this.afterBuild(u, b); return; }
      if (this.dist(u, b) > REACH) {
        if (!u.path && !this.goTo(u, this.rect(b), 0.75) && !u.path.length) { this.stop(u); return; }
        this.follow(u, dt);
        return;
      }
      u.path = null; u.act = 'build';
      this.lookAt(u, b);
      if (b.progress < 1) {
        const add = Math.min((dt / b.def.time) * this.players[b.owner].mods.build, 1 - b.progress);
        b.progress += add;
        b.hp = Math.min(b.maxHp, b.hp + add * b.maxHp);
        if (b.progress >= 0.99999) {
          b.progress = 1;
          this.players[b.owner].stats.built++;
          this.events.push({ type: 'built', owner: b.owner, building: b });
          if (b.def.becomes) this.rollOut(b);
        }
      } else {
        const { wood = 0 } = this.price(u.owner, { wood: dt });
        if (wood && this.players[u.owner].res.wood < 1) { this.stop(u); return; }
        this.pay(u.owner, { wood });
        b.hp = Math.min(b.maxHp, b.hp + 15 * dt);
      }
    }

    // Na staveniště bez přiřazených lidí (waiting) nikdo sám nejde. Jen u hradeb stačí poslat někoho na jeden díl.
    afterBuild(u, done) {
      const walls = !!done && !!done.def.barrier;
      const site = this.nearest(this.buildings, u, (b) => b.owner === u.owner && b.progress < 1 && (!b.waiting || (walls && b.def.barrier)), 10);
      if (site) { this.build(u, site); return; }
      const last = u.lastGather;
      this.setOrder(u, last ? { ...last, state: 'go' } : { type: 'idle' });
    }

    updateBuilding(b, dt) {
      if (b.progress < 1) return;
      const p = this.players[b.owner];
      if (b.queue.length) {
        const q = b.queue[0], def = VV.UNITS[q.type];
        q.t += (dt / def.time) * (def.worker || def.hauler || def.converts ? 1 : VV.COUNTRIES[p.country].trainSpeed * p.mods.train);
        if (q.t >= 1) {
          if (this.pop(b.owner) < this.popCap(b.owner)) { b.queue.shift(); this.spawn(b, q.type); } else q.t = 1;
        }
      }
      if (b.up !== null) {
        b.up += dt / b.def.upgrade.time;
        if (b.up >= 1) { b.up = null; b.level++; this.events.push({ type: 'level', owner: b.owner, building: b }); }
      }
      if (b.def.attack) {
        b.cd -= dt;
        if (b.cd <= 0) {
          b.cd = 0.3;
          const c = this.center(b);
          const e = this.nearest(this.units, c, (u) => this.hostile(b, u) && !u.post, b.def.range + b.w / 2);
          if (e) { b.cd = b.def.reload; this.strike(b, e); }
        }
      }
    }

    // Volné políčko u budovy, co nejblíž k cíli.
    freeSpot(b, goal) {
      let best = null, bd = Infinity;
      for (let ring = 1; ring < 8 && !best; ring++) {
        for (let y = b.y - ring; y < b.y + b.w + ring; y++) for (let x = b.x - ring; x < b.x + b.w + ring; x++) {
          if (x < 0 || y < 0 || x >= N || y >= N || this.blocked[y * N + x]) continue;
          const d = Math.hypot(x + 0.5 - goal.x, y + 0.5 - goal.y);
          if (d < bd) { bd = d; best = { x: x + 0.5, y: y + 0.5 }; }
        }
      }
      return best;
    }

    spawn(b, type) {
      const best = this.freeSpot(b, b.rally || { x: b.x + b.w + 1, y: b.y + b.w + 1 }) || this.center(b);
      const u = this.addUnit(type, b.owner, best.x, best.y);
      this.players[b.owner].stats.trained++;
      if (b.rally) {
        const t = b.rally.target && this.byId.get(b.rally.target);
        if (t && t.kind === 'resource' && u.def.worker) this.gather(u, t);
        else if (t && t.def && t.def.store && t.owner === u.owner && t.progress >= 1 && u.def.hauler) this.haul(u, t);
        else this.move([u], b.rally.x, b.rally.y);
      }
      return u;
    }

    updateProjectiles(dt) {
      for (const s of this.projectiles) {
        s.t += dt / s.dur;
        const t = this.byId.get(s.target);
        if (t) { const c = this.center(t); s.tx = c.x; s.ty = c.y; }
        if (s.t >= 1 && s.hurl) this.crash(s);
        if (s.t >= 1 && t) this.damage(t, s.dmg * this.cover(t), this.byId.get(s.by) || { owner: s.owner, hp: 0 });
      }
      this.projectiles = this.projectiles.filter((s) => s.t < 1);
    }

    // Jednotky se od sebe jemně odtlačují, aby nestály na jednom místě.
    separate(dt) {
      const us = this.units, bulk = (u) => (u.def.hauler ? 0.2 : u.def.hurl ? 0.4 : u.def.crew || u.def.huge ? 0.3 : u.def.mounted ? 0.12 : 0); // kůň a vagón zaberou víc místa
      for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
        const a = us[i], b = us[j], R = 0.5 + bulk(a) + bulk(b);
        let dx = b.x - a.x, dy = b.y - a.y;
        if (dx > R || dx < -R || dy > R || dy < -R || !a.path !== !b.path || a.post || b.post) continue;
        // Mezi stromy je místo jen na jednoho: kdo tam jde, projde, jinak by se navzájem zablokovali.
        if (a.path && (this.ground(a.x, a.y) === VV.FOREST || this.ground(b.x, b.y) === VV.FOREST)) continue;
        let d = Math.hypot(dx, dy);
        if (d >= R) continue;
        if (d < 0.001) { const t = a.id * 2.4; dx = Math.cos(t); dy = Math.sin(t); d = 1; }
        const f = Math.min((R - Math.min(d, R)) * 2.5, 0.8) * dt / d;
        this.nudge(a, -dx * f, -dy * f);
        this.nudge(b, dx * f, dy * f);
      }
    }
    nudge(u, dx, dy) {
      if (!this.manned(u)) return; // stojícím vagónem nikdo nehne
      const x = u.x + dx, y = u.y + dy;
      if (x < 0.1 || y < 0.1 || x > N - 0.1 || y > N - 0.1) return;
      const g = this.groundFor(u, x, y), w = this.walk[u.owner], tx = Math.floor(x), ty = Math.floor(y), ux = Math.floor(u.x), uy = Math.floor(u.y);
      if (tx !== ux && ty !== uy && (w[uy * N + tx] || w[ty * N + ux])) return; // škvírou mezi rohy se neprotlačí
      // Tlačenice nikoho nezažene do lesa a v lese nikoho nepřitlačí na kmen.
      if (g === VV.SOLID || (g === VV.FOREST && (this.ground(u.x, u.y) !== VV.FOREST || VV.hitsTrunk(x, y)))) return;
      if (u.act === 'work' || u.act === 'build' || u.act === 'attack') {
        const t = this.byId.get(u.order.target);
        if (t && VV.rectDist(x, y, this.rect(t)) > (u.def.reach || Math.max(REACH, u.def.range)) - 0.02) return;
      }
      u.x = x; u.y = y;
    }

    updateFog() {
      for (const p of this.players) {
        if (p.neutral) continue;
        const f = p.fog;
        for (let i = 0; i < f.length; i++) if (f[i] === 2) f[i] = 1;
        const reveal = (cx, cy, r) => {
          for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(N - 1, cy + r); y++) {
            for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(N - 1, cx + r); x++) {
              if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) f[y * N + x] = 2;
            }
          }
        };
        for (const u of this.units) if (u.owner === p.id) reveal(u.x, u.y, u.def.vision);
        for (const b of this.buildings) if (b.owner === p.id) { const c = this.center(b); reveal(c.x, c.y, b.progress < 1 ? 2 : (this.crew(b) ? b.def.post : b.def.vision) + b.w / 2); }
      }
      const f = this.players[this.viewer].fog;
      for (const b of this.buildings) if (!b.seen) {
        for (let y = b.y; y < b.y + b.w; y++) for (let x = b.x; x < b.x + b.w; x++) if (f[y * N + x] === 2) b.seen = true;
      }
    }
  }

  VV.Game = Game;
})(globalThis.VV = globalThis.VV || {});
