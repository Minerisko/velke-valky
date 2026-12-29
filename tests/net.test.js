'use strict';
// Síťová hra bez sítě: zprávy projdou přes JSON stejně jako mezi dvěma počítači.
const test = require('node:test');
const assert = require('node:assert');
for (const f of ['data', 'map', 'sim', 'neutral', 'orders', 'sync', 'ai']) require('../js/' + f + '.js');
const VV = globalThis.VV;
const wire = (m) => JSON.parse(JSON.stringify(m));

function pair(seed = 5, countries = ['cz', 'fr']) {
  const host = new VV.Game({ countries, seed });
  const guest = new VV.RemoteGame({ countries, map: VV.unpackMap(wire(VV.packMap(host.map))), me: 1, send: (m) => host.order(1, wire(m).order) });
  const snap = new VV.Snapshot(host, 1);
  const stats = { max: 0, sum: 0, n: 0 };
  const run = (s, each) => {
    for (let i = 0; i < s * 10; i++) {
      host.tick(0.05); host.tick(0.05);
      const m = wire(snap.take()), size = JSON.stringify(m).length;
      stats.max = Math.max(stats.max, size); stats.sum += size; stats.n++;
      guest.apply(m); guest.update(0.1);
      if (each) each();
    }
  };
  return { host, guest, run, stats };
}

function same(host, guest) {
  const ids = (l) => l.map((e) => e.id).sort((a, b) => a - b);
  for (const k of ['units', 'buildings', 'resources']) assert.deepEqual(ids(guest[k]), ids(host[k]), k);
  for (const u of host.units) {
    const v = guest.byId.get(u.id);
    assert.ok(v.type === u.type && v.owner === u.owner && Math.hypot(v.x - u.x, v.y - u.y) < 0.02 && Math.abs(v.hp - u.hp) < 0.02 && (v.post || 0) === (u.post || 0), `jednotka ${u.id}`);
  }
  for (const b of host.buildings) assert.equal(guest.byId.get(b.id).level, b.level);
  for (const b of host.buildings) assert.ok(Math.abs(guest.byId.get(b.id).hp - b.hp) < 0.02, `budova ${b.id}`);
  assert.deepEqual(Array.from(guest.blocked), Array.from(host.blocked), 'průchodnost');
  assert.deepEqual(guest.walk.map((w) => Array.from(w)), host.walk.map((w) => Array.from(w)), 'průchodnost bran');
  host.players.forEach((p, i) => assert.deepEqual([...guest.players[i].skills], [...p.skills], 'vylepšení'));
  for (const e of [...host.units, ...host.buildings]) assert.deepEqual([guest.byId.get(e.id).maxHp, guest.byId.get(e.id).def], [e.maxHp, e.def], 'vlastnosti');
  for (const k in host.players[1].res) assert.ok(Math.abs(host.players[1].res[k] - guest.players[1].res[k]) < 0.02, k);
}

test('připojený hráč vidí celou hru stejně jako zakladatel až do konce', () => {
  const { host, guest, run, stats } = pair(3, ['os', 'cz']);
  host.players[0].ai = new VV.AI(host, 0);
  host.players[1].ai = new VV.AI(host, 1, { wave: 9 });
  let shots = 0, corpses = 0;
  for (let i = 0; i < 20 && host.winner === null; i++) { run(30, () => { shots = Math.max(shots, guest.projectiles.length); corpses = Math.max(corpses, guest.corpses.length); }); same(host, guest); }
  console.log('čas', Math.round(host.time), 'průměr', Math.round(stats.sum / stats.n), 'B, nejvíc', stats.max, 'B');
  assert.ok(shots && corpses);
  host.players[0].ai = null;
  for (const b of host.buildings.filter((x) => x.owner === 0)) host.demolish(b);
  run(1); same(host, guest);
  assert.notEqual(host.winner, null);
  assert.equal(guest.winner, host.winner);
  assert.ok(stats.sum / stats.n < 4000);
});

test('konec po ztrátě městského centra vyjde oběma hráčům stejně', () => {
  for (const loser of [0, 1]) {
    const { host, guest, run } = pair(), town = host.buildings[loser], s = new VV.AI(host, loser).findSpot('barracks', host.center(town));
    host.addBuilding('barracks', loser, s.x, s.y, true);
    run(1); assert.equal(guest.winner, null);
    // Vlastní centrum rozkazem zbourat nejde, ani připojenému hráči.
    if (loser) guest.order(1, { type: 'demolish', id: town.id }); else host.order(0, { type: 'demolish', id: town.id });
    run(1); same(host, guest); assert.equal(guest.winner, null); assert.ok(town.hp > 0);
    host.demolish(town);
    run(1); same(host, guest);
    assert.deepEqual([host.winner, guest.winner], [1 - loser, 1 - loser]);
    assert.equal(guest.events.filter((e) => e.type === 'end').length, 1);
    assert.ok(guest.buildings.some((b) => b.type === 'barracks'));
  }
});

test('hra s Japonskem vyjde oběma hráčům stejně', () => {
  for (const lands of [['jp', 'fr'], ['cz', 'jp']]) {
    const { host, guest, run } = pair(7, lands);
    host.players[0].ai = new VV.AI(host, 0); host.players[1].ai = new VV.AI(host, 1, { wave: 9 });
    const seen = new Set();
    for (let i = 0; i < 16 && host.winner === null; i++) { run(30, () => { for (const u of guest.units) seen.add(u.type); }); same(host, guest); }
    assert.ok(seen.has('samuraj'));
    assert.equal(guest.winner, host.winner);
  }
});

test('jezdci všech zemí se u připojeného hráče cvičí a jezdí stejně', () => {
  for (const c of Object.keys(VV.COUNTRIES).filter((k) => !VV.COUNTRIES[k].everything)) {
    const { host, guest, run } = pair(5, [c === 'cz' ? 'fr' : 'cz', c]), type = VV.COUNTRIES[c].rider;
    const spot = new VV.AI(host, 1).findSpot('barracks', host.center(host.buildings[1])), b = host.addBuilding('barracks', 1, spot.x, spot.y, true);
    run(1);
    assert.ok(!guest.order(1, { type: 'train', id: b.id, unit: type }).error);
    run(16);
    const u = guest.units.find((x) => x.type === type);
    assert.ok(u && u.owner === 1);
    guest.order(1, { type: 'move', units: [u.id], x: 36, y: 36 });
    run(4); same(host, guest);
    assert.equal(u.act, 'walk');
  }
});

test('rozkazy připojeného hráče se provedou u zakladatele', () => {
  const { host, guest, run } = pair();
  run(1);
  const workers = guest.units.filter((u) => u.owner === 1), town = guest.buildings.find((b) => b.owner === 1);
  const gold = guest.nearestResource(workers[0], 'gold');
  guest.order(1, { type: 'target', units: workers.map((u) => u.id), target: gold.id });
  assert.ok(!guest.order(1, { type: 'train', id: town.id, unit: 'vesnican' }).error);
  guest.order(1, { type: 'rally', id: town.id, x: 50, y: 15, target: 0 });
  run(60);
  assert.ok(host.players[1].res.gold > 100);
  assert.equal(host.units.filter((u) => u.owner === 1).length, 5);
  const spot = new VV.AI(host, 1).findSpot('house', host.center(host.buildings[1]));
  assert.ok(!guest.order(1, { type: 'place', building: 'house', ...spot, units: [workers[0].id] }).error);
  run(40);
  assert.equal(guest.popCap(1), 10);
  assert.ok(guest.events.some((e) => e.type === 'built' && e.owner === 1));
  same(host, guest);
});

test('vylepšení připojeného hráče počítá zakladatel a oba vidí totéž', () => {
  const { host, guest, run } = pair(5, ['fr', 'cz']);
  for (const k in host.players[1].res) host.players[1].res[k] = 1000;
  run(1);
  assert.match(guest.order(1, { type: 'study', skill: 'zila' }).error, /krumpáče/);
  assert.ok(!guest.order(1, { type: 'study', skill: 'krumpace' }).error);
  run(10); assert.ok(Math.abs(guest.players[1].study.t - 0.4) < 0.02); assert.equal(guest.players[0].study, null);
  guest.order(1, { type: 'unstudy' }); run(1);
  assert.equal(guest.players[1].res.wood, 1000); assert.equal(guest.players[1].study, null);
  guest.events.length = 0;
  for (const skill of ['krumpace', 'zila']) { assert.ok(!guest.order(1, { type: 'study', skill }).error); run(41); same(host, guest); }
  assert.deepEqual(guest.players[1].mods, host.players[1].mods); assert.equal(guest.players[1].mods.luck.gold, 0.25); assert.equal(guest.players[0].skills.size, 0);
  for (const u of host.units.filter((x) => x.owner === 1)) host.gather(u, host.nearestResource(u, 'gold'));
  run(60); same(host, guest); assert.ok(guest.players[1].res.gold > 1000);
  assert.deepEqual(guest.events.filter((e) => e.type === 'skill').map((e) => e.skill), ['krumpace', 'zila']);
  assert.ok(!guest.events.some((e) => e.type === 'hit'));
});

test('hradby a bránu připojeného hráče vidí oba stejně, i když brána vystřídá hradbu', () => {
  const { host, guest, run } = pair(); host.players[1].res.wood = 1000; run(1);
  const us = guest.units.filter((u) => u.owner === 1), t = guest.buildings.find((b) => b.owner === 1);
  let line = null;
  for (let y = t.y + 6; y < t.y + 9 && !line; y++) for (let x = t.x - 6; x < t.x + 6 && !line; x++) if (guest.wallPlan(x, y, x + 4, y, 1).every((q) => q.ok)) line = { x, y, x2: x + 4, y2: y };
  assert.ok(line);
  assert.ok(!guest.order(1, { type: 'wall', ...line, units: us.map((u) => u.id) }).error);
  run(1); assert.equal(guest.buildings.filter((b) => b.type === 'wall').length, 5); assert.equal(host.players[1].res.wood, 975);
  run(40); same(host, guest); assert.ok(guest.buildings.every((b) => b.progress === 1));
  assert.ok(!guest.order(1, { type: 'place', building: 'gate', x: line.x + 2, y: line.y, units: us.map((u) => u.id) }).error);
  run(1); assert.equal(guest.corpses.length, 0); run(20); same(host, guest);
  assert.equal(guest.buildings.filter((b) => b.type === 'wall').length, 4);
  assert.match(guest.order(1, { type: 'wall', ...line, units: [] }).error, /nedá/);
});

test('průchod lesem vidí oba hráči stejně', () => {
  const { host, guest, run } = pair();
  run(1);
  const u = guest.units.find((x) => x.owner === 1);
  const inner = guest.nearest(guest.resources, u, (r) => r.res === 'wood' && !guest.openResource(r));
  guest.order(1, { type: 'move', units: [u.id], x: inner.x + 0.5, y: inner.y + 0.5 });
  let steps = 0;
  run(40, () => { const h = host.byId.get(u.id); if (host.ground(h.x, h.y) === VV.FOREST) steps++; same(host, guest); });
  assert.ok(steps > 0);
  assert.equal(host.byId.get(u.id).order.type, 'idle');
  assert.equal(guest.ground(u.x, u.y), VV.FOREST);
});

test('soupeř nemůže ovládat cizí jednotky ani shodit hru nesmyslem', () => {
  const { host, run } = pair();
  const foe = host.units.find((u) => u.owner === 0), own = host.units.find((u) => u.owner === 1);
  const town = host.buildings[0];
  const bad = [
    { type: 'move', units: [foe.id], x: 5, y: 5 }, { type: 'demolish', id: town.id }, { type: 'train', id: town.id, unit: 'vesnican' },
    { type: 'move', units: [own.id], x: NaN, y: 5 }, { type: 'move', units: [own.id], x: -4, y: 1e9 }, { type: 'move', units: 'x' }, {},
    { type: 'place', building: 'constructor', x: 1, y: 1 }, { type: 'place', building: 'house', x: 1.5, y: 'a', units: [] },
    { type: 'cancel', id: host.buildings[1].id, index: -1 }, { type: 'target', units: [own.id], target: 99999 },
    { type: 'train', id: host.buildings[1].id, unit: 'toString' },
    { type: 'wall', x: 1.5, y: 2, x2: 3, y2: 4 }, { type: 'wall', x: 0, y: 0, x2: 1e9, y2: 0 }, { type: 'wall' }, { type: 'wall', x: 0, y: 0, x2: 71, y2: 0, units: [foe.id] },
    { type: 'study', skill: 'constructor' }, { type: 'study' }, { type: 'study', skill: 'krumpace' }, { type: 'unstudy' },
    { type: 'upgrade', id: town.id }, { type: 'upgrade', id: own.id }, { type: 'unupgrade', id: host.buildings[1].id }, { type: 'leave', id: town.id }, { type: 'leave' },
    { type: 'place', building: 'tower', x: 60, y: 20, units: [] },
  ];
  for (const o of bad) host.order(1, wire(o));
  assert.equal(foe.order.type, 'idle'); assert.equal(own.order.type, 'idle');
  assert.equal(town.queue.length, 0);
  run(5);
  assert.equal(host.buildings.length, 2);
});

test('věže a úroveň centra vidí oba hráči stejně', () => {
  const { host, guest, run } = pair();
  for (const k in host.players[1].res) host.players[1].res[k] = 1000;
  const ai = new VV.AI(host, 1), c = host.center(host.buildings[1]), s = ai.findSpot('lookout', c), b = host.addBuilding('lookout', 1, s.x, s.y, true);
  run(1);
  const town = guest.buildings.find((x) => x.owner === 1 && x.type === 'town'), t = ai.findSpot('tower', c), place = { type: 'place', building: 'tower', ...t, units: [] };
  assert.match(guest.order(1, place).error, /úroveň/);
  assert.ok(!guest.order(1, { type: 'upgrade', id: town.id }).error); run(5); assert.ok(guest.order(1, { type: 'upgrade', id: town.id }).error);
  const u = guest.units.find((x) => x.owner === 1);
  guest.order(1, { type: 'target', units: [u.id], target: b.id }); run(41); same(host, guest);
  assert.equal(guest.crew(guest.byId.get(b.id)), u); assert.equal(town.level, 2); assert.equal(town.up, null);
  assert.deepEqual([...guest.players[1].fog], [...host.players[1].fog]);
  assert.ok(guest.events.some((e) => e.type === 'level'));
  assert.ok(!guest.order(1, place).error); run(1); assert.ok(guest.buildings.some((x) => x.type === 'tower'));
  guest.order(1, { type: 'leave', id: b.id }); run(1); same(host, guest); assert.equal(u.post, 0);
  guest.order(1, { type: 'target', units: [u.id], target: b.id }); run(5); assert.equal(u.post, b.id);
  host.demolish(b); run(1); same(host, guest); assert.equal(u.post, 0);
});

test('staveniště bez vesničanů čeká i u připojeného hráče a oba vidí totéž', () => {
  const { host, guest, run } = pair(); run(1);
  const spot = new VV.AI(host, 1).findSpot('house', host.center(host.buildings[1])), u = guest.units.find((x) => x.owner === 1);
  assert.ok(!guest.order(1, { type: 'place', building: 'house', ...spot, units: [] }).error);
  run(20); const site = guest.buildings.find((b) => b.type === 'house'); assert.equal(site.progress, 0); same(host, guest);
  guest.order(1, { type: 'target', units: [u.id], target: site.id }); run(40);
  assert.equal(site.progress, 1); same(host, guest);
});

test('kasárna 2. úrovně, vagón, jeho posádku i krytí vidí oba hráči stejně', () => {
  const { host, guest, run } = pair(5, ['fr', 'cz']);
  for (const k in host.players[1].res) host.players[1].res[k] = 1000;
  const s = new VV.AI(host, 1).findSpot('barracks', host.center(host.buildings[1])), b = host.addBuilding('barracks', 1, s.x, s.y, true), train = { type: 'train', id: b.id, unit: 'vagon' };
  run(1);
  assert.match(guest.order(1, train).error, /2\. úroveň/);
  assert.ok(!guest.order(1, { type: 'upgrade', id: b.id }).error); run(41); same(host, guest);
  assert.ok(!guest.order(1, train).error); run(26); same(host, guest);
  const w = guest.units.find((u) => u.type === 'vagon'), [u, v] = guest.units.filter((x) => x.owner === 1 && x.def.worker);
  const x0 = w.x, y0 = w.y, far = { type: 'move', units: [w.id], x: 36, y: 36 };
  guest.order(1, far); run(2); assert.deepEqual([w.x, w.y], [x0, y0]);
  guest.order(1, { type: 'target', units: [u.id, v.id], target: w.id }); run(20); same(host, guest);
  assert.equal(guest.crewOf(w).length, 2);
  guest.order(1, far); run(6, () => same(host, guest));
  assert.ok(Math.hypot(w.x - x0, w.y - y0) > 3 && w.act === 'walk'); assert.deepEqual([u.x, u.y, u.act], [w.x, w.y, 'walk']);
  assert.equal(guest.cover(u), 0.5);
  host.order(0, { type: 'leave', id: w.id }); run(1); assert.equal(guest.crewOf(w).length, 2); // soupeř posádku nevyžene
  guest.order(1, { type: 'leave', id: w.id }); run(1); same(host, guest); assert.equal(guest.crewOf(w).length, 0);
});

test('kanon, jeho obsluhu a střely vidí oba hráči stejně', () => {
  const { host, guest, run } = pair(5, ['cz', 'os']), t = host.buildings[1], k = host.addUnit('kanon', 1, t.x - 2, t.y - 2);
  const men = [0, 1].map((i) => { const u = host.addUnit('pesak', 1, k.x, k.y); host.setOrder(u, { type: 'guard' }); u.post = k.id; return u; });
  const foe = host.addUnit('pesak', 0, k.x - 7, k.y); foe.hp = 500; host.setOrder(foe, { type: 'guard' });
  const shots = new Set(); run(1); const g = guest.byId.get(k.id);
  guest.order(1, { type: 'target', units: [k.id], target: foe.id });
  run(8, () => { same(host, guest); for (const s of guest.projectiles) shots.add(s.shot); });
  assert.ok(shots.has('ball')); assert.ok(g.strikes >= 1 && men.every((u) => guest.byId.get(u.id).post === k.id));
});

test('kemp, vůz, jeho náklad i kořist vidí oba hráči stejně', () => {
  const { host, guest, run } = pair(), town = host.buildings[1], spot = new VV.AI(host, 1).findSpot('camp', host.center(town));
  const camp = host.addBuilding('camp', 1, spot.x, spot.y, true); camp.store.gold = 100; host.players[1].res.wood = 500;
  run(0.2); assert.equal(guest.order(1, { type: 'train', id: town.id, unit: 'vuz' }).error, undefined);
  run(16); const bought = guest.units.find((u) => u.load); assert.equal(bought.order.type, 'idle');
  const driver = guest.units.find((u) => u.owner === 1 && u.def.worker); guest.order(1, { type: 'target', units: [driver.id], target: bought.id }); run(12); assert.equal(guest.byId.get(driver.id).post, bought.id);
  guest.order(1, { type: 'target', units: [bought.id], target: camp.id }); run(0.2); assert.equal(guest.byId.get(bought.id).camp, camp.id);
  const goods = () => { for (const e of [...host.units, ...host.buildings]) { const a = e.load || e.store, q = guest.byId.get(e.id), b = q.load || q.store; assert.equal(!!a, !!b); for (const k in a) assert.ok(Math.abs(a[k] - b[k]) < 0.02); } };
  let full = false;
  for (let i = 0; i < 40; i++) { run(1, () => { full = full || guest.units.some((u) => u.load && u.load.gold === 78); }); same(host, guest); goods(); }
  assert.ok(full);
  const cart = guest.units.find((u) => u.load);
  guest.order(1, { type: 'stop', units: [cart.id] }); run(0.2);
  assert.equal(guest.byId.get(cart.id).order.type, 'idle');
  guest.order(1, { type: 'target', units: [cart.id], target: camp.id }); run(0.2);
  assert.equal(guest.byId.get(cart.id).order.type, 'haul');
  camp.store.gold = 100; guest.events.length = 0;
  host.damage(camp, 9999, { owner: 0, hp: 0 }); run(0.5); same(host, guest);
  const loot = guest.events.filter((e) => e.type === 'loot');
  assert.equal(loot.length, 1); assert.equal(loot[0].owner, 0); assert.equal(loot[0].got.gold, 30);
});

test('stavbu trebuchetu, nabíjení i výstřel vidí oba hráči stejně', () => {
  const { host, guest, run } = pair(5, ['fr', 'cz']); for (const k in host.players[1].res) host.players[1].res[k] = 1000; run(1);
  const s = new VV.AI(host, 1).findSpot('trebuchet', host.center(host.buildings[1])), men = guest.units.filter((u) => u.owner === 1), ids = men.map((u) => u.id);
  assert.ok(!guest.order(1, { type: 'place', building: 'trebuchet', ...s, units: ids }).error); guest.events.length = 0; run(40, () => assert.equal(guest.corpses.length, 0)); same(host, guest);
  assert.equal(guest.events.filter((e) => e.type === 'built').length, 1);
  const t = guest.units.find((u) => u.type === 'trebuchet'); guest.order(1, { type: 'target', units: [ids[0]], target: t.id }); run(5); same(host, guest);
  assert.match(guest.order(1, { type: 'fire', units: [t.id], x: t.x - 5, y: t.y }).error, /nabíjí/); run(21); assert.equal(t.charge, 1);
  const foe = host.addUnit('pesak', 0, t.x - 8, t.y); foe.hp = 500; host.setOrder(foe, { type: 'guard' });
  assert.ok(!guest.order(1, { type: 'fire', units: [t.id], x: t.x - 8, y: t.y }).error);
  let seen = 0; run(3, () => { same(host, guest); seen += guest.projectiles.some((q) => q.shot === 'stone'); });
  assert.ok(seen > 5 && t.strikes === 1 && t.charge < 0.2); assert.ok(guest.byId.get(foe.id).hp <= 441);
});

test('rytířskou jízdu z kasáren 2. úrovně vidí oba hráči stejně', () => {
  const { host, guest, run } = pair(5, ['cz', 'fr']), spot = new VV.AI(host, 1).findSpot('barracks', host.center(host.buildings[1])), b = host.addBuilding('barracks', 1, spot.x, spot.y, true);
  for (const k in host.players[1].res) host.players[1].res[k] = 1000;
  b.level = 2; run(1);
  assert.ok(!guest.order(1, { type: 'train', id: b.id, unit: 'rytir' }).error); run(24);
  const u = guest.units.find((x) => x.type === 'rytir'); assert.ok(u && u.owner === 1);
  guest.order(1, { type: 'move', units: [u.id], x: 36, y: 36 }); run(4); same(host, guest);
});

test('testovací zemi se slonem vidí oba hráči stejně', () => {
  const { host, guest, run } = pair(5, ['cz', 'tt']), spot = new VV.AI(host, 1).findSpot('barracks', host.center(host.buildings[1])), b = host.addBuilding('barracks', 1, spot.x, spot.y, true);
  for (const k in host.players[1].res) host.players[1].res[k] = 0;
  b.level = 2; run(1);
  assert.ok(!guest.order(1, { type: 'train', id: b.id, unit: 'slon' }).error); run(25);
  const u = guest.units.find((x) => x.type === 'slon'); assert.ok(u && u.owner === 1);
  const foes = [0, 0.7].map((d) => host.addUnit('pesak', 0, u.x + 3, u.y + d)); run(1); guest.order(1, { type: 'target', units: [u.id], target: foes[0].id }); run(12); same(host, guest);
  assert.ok(foes.every((f) => f.hp <= 0) && u.strikes > 1);
  assert.ok(!guest.order(1, { type: 'study', skill: 'krumpace' }).error); run(26); same(host, guest); assert.ok(guest.players[1].skills.has('krumpace'));
});

test('neutrální vesnice a práci kněze vidí oba hráči stejně', () => {
  const { host, guest, run } = pair(5, ['cz', 'tt']);
  assert.deepEqual(guest.sites.map((s) => [s.x, s.y]), host.sites.map((s) => [s.x, s.y])); run(1); same(host, guest);
  const i = host.sites.findIndex((s) => s.kind === 'kemp'), s = host.sites[i], p = host.freeSpot({ x: s.x + 4, y: s.y + 2, w: 1 }, { x: s.x + 5, y: s.y + 2 }), k = host.addUnit('knez', 1, p.x, p.y), men = host.units.filter((u) => u.site === i);
  run(0.2); guest.order(1, { type: 'target', units: [k.id], target: men[0].id });
  const old = Math.random; let roll = 0.9; Math.random = () => roll; // nejdřív dva neúspěchy, potom úspěch
  let seen = false; run(11, () => { const g = guest.byId.get(k.id); seen = seen || (g.act === 'pray' && g.charge > 0 && g.order.target === k.order.target); });
  assert.ok(seen, 'je vidět, jak přesvědčuje'); same(host, guest);
  assert.equal(host.sites[i].wary[1], 2); assert.equal(guest.risk(i, 1), host.risk(i, 1)); assert.equal(guest.events.filter((e) => e.type === 'sermon' && !e.revolt).length, 2);
  roll = 0.1; run(6); Math.random = old; same(host, guest);
  assert.ok(men.some((u) => u.owner === 1)); assert.ok(guest.events.some((e) => e.type === 'join' && e.owner === 1));
  const gun = host.addUnit('slon', 0, p.x, p.y), camp = host.buildings.find((b) => b.site === i); host.attack(gun, camp); run(25); same(host, guest);
  const loot = guest.events.find((e) => e.type === 'loot'); assert.deepEqual([loot.owner, loot.victim], [0, 2]);
});
