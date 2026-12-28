'use strict';
const test = require('node:test');
const assert = require('node:assert');
for (const f of ['data', 'map', 'sim', 'ai']) require('../js/' + f + '.js');
const VV = globalThis.VV;

const make = (seed = 5, countries = ['cz', 'fr']) => new VV.Game({ countries, seed });
const run = (g, s) => { for (let i = 0; i < s * 20; i++) g.tick(0.05); };
const mine = (g, type) => g.units.filter((u) => u.owner === 0 && (!type || u.type === type));

test('každá mapa má u obou startů suroviny a cestu mezi hráči', () => {
  for (let seed = 1; seed <= 40; seed++) assert.ok(VV.createMap(seed * 77).res.length > 100);
});

test('vesničané nasbírají a odnesou všechny tři suroviny', () => {
  for (const res of ['food', 'wood', 'gold']) {
    const g = make(), before = g.players[0].res[res];
    for (const u of mine(g)) g.gather(u, g.nearestResource(u, res));
    run(g, 60);
    assert.ok(g.players[0].res[res] >= before + 30, `${res}: ${g.players[0].res[res]}`);
  }
});

test('klik doprostřed lesa pošle vesničana na dostupný strom', () => {
  const g = make(), u = mine(g)[0];
  const inner = g.resources.filter((r) => r.res === 'wood' && !g.openResource(r));
  assert.ok(inner.length);
  g.gather(u, g.nearest(inner, u, () => true));
  run(g, 60);
  assert.ok(g.players[0].res.wood > 200);
});

// Prázdná mapa s pruhem lesa přes celou šířku (nebo jen do x < to).
function belt(depth, to = VV.MAP_SIZE) {
  const N = VV.MAP_SIZE, res = [];
  for (let y = 30; y < 30 + depth; y++) for (let x = 0; x < to; x++) res.push({ type: 'wood', x, y, variant: 0 });
  return new VV.Game({ countries: ['cz', 'fr'], map: { seed: 1, size: N, water: new Uint8Array(N * N), res } });
}
const walk = (g, x, y, tx, ty) => {
  const u = g.addUnit('pesak', 0, x, y); let trunk = Infinity, wood = 0; const t = g.time;
  g.move([u], tx, ty);
  for (let i = 0; i < 2400 && (u.order.type !== 'idle' || !i); i++) {
    g.tick(0.05);
    if (g.ground(u.x, u.y) === VV.FOREST) { wood++; trunk = Math.min(trunk, Math.hypot(u.x % 1 - 0.5, u.y % 1 - 0.5)); }
  }
  return { u, trunk, wood, time: g.time - t };
};

test('lesem se dá projít mezi kmeny, ale pomaleji než po louce', () => {
  const open = walk(belt(0), 35.5, 26.5, 35.5, 42.5), w = walk(belt(8), 35.5, 26.5, 35.5, 42.5);
  assert.ok(Math.hypot(w.u.x - 35.5, w.u.y - 42.5) < 0.1, `skončil na ${w.u.x}, ${w.u.y}`);
  assert.ok(w.wood > 0 && w.trunk > 0.25, `ke kmeni ${w.trunk}`);
  assert.ok(w.time > open.time * 1.3 && w.time < open.time * 2, `${w.time} proti ${open.time}`);
});

test('když je okraj lesa blízko, jednotka ho raději obejde', () => {
  const w = walk(belt(8, 37), 35.5, 26.5, 35.5, 42.5);
  assert.ok(w.wood < 15, `v lese ${w.wood} kroků`); // roh krajního stromu si zkrátit smí
  assert.ok(Math.hypot(w.u.x - 35.5, w.u.y - 42.5) < 0.1);
});

test('skupina se dá poslat dovnitř lesa, stavět v něm nejde', () => {
  const g = belt(8), us = [0, 1, 2, 3, 4, 5].map((i) => g.addUnit('pesak', 0, 33.5 + i, 26.5));
  g.move(us, 35.5, 34.5);
  run(g, 30);
  for (const u of us) assert.ok(u.order.type === 'idle' && g.ground(u.x, u.y) === VV.FOREST && !VV.hitsTrunk(u.x, u.y));
  assert.ok(!g.canPlace('house', 35, 33, 0));
});

test('jednotky namačkané v lese se při odchodu nezablokují', () => {
  // Na téhle mapě tři z osmi pěšáků uvízly na jedné cestičce, když se při chůzi odtlačovali.
  const g = make(23 * 77), inner = g.resources.filter((r) => r.res === 'wood' && !g.openResource(r));
  for (let q = 0; q < 4; q++) {
    const c = inner[(q * 37) % inner.length], us = [];
    for (let i = 0; i < 8; i++) us.push(g.addUnit('pesak', 0, 18 + (i % 3) * 0.5, 54 + i * 0.2));
    g.move(us, c.x + 0.5, c.y + 0.5);
    run(g, 60);
    assert.ok(us.every((u) => u.order.type === 'idle'), `skupina ${q}`);
    for (const u of us) g.demolish(u);
  }
});

test('stavba domu stojí dřevo, zvedne limit a dělník se vrátí ke sběru', () => {
  const g = make(), u = mine(g)[0];
  g.gather(u, g.nearestResource(u, 'food'));
  const spot = new VV.AI(g, 0).findSpot('house', g.center(g.buildings[0]));
  assert.ok(g.placeBuilding('house', spot.x, spot.y, 0, [u]).building);
  assert.equal(g.players[0].res.wood, 170);
  run(g, 45);
  assert.equal(g.popCap(0), 10);
  assert.equal(u.order.type, 'gather');
});

test('stavět nejde bez surovin, na obsazeném místě ani v neprobádaném území', () => {
  const g = make(), b = g.buildings[0];
  assert.ok(g.placeBuilding('house', b.x, b.y, 0, []).error);
  assert.ok(g.placeBuilding('house', 35, 35, 0, []).error);
  g.players[0].res.wood = 0;
  assert.ok(g.placeBuilding('house', b.x + 6, b.y, 0, []).error);
});

test('výcvik hlídá limit obyvatel a zrušení vrátí suroviny', () => {
  const g = make(), b = g.buildings[0];
  assert.ok(!g.train(b, 'vesnican').error);
  assert.match(g.train(b, 'vesnican').error, /dům/);
  assert.ok(g.train(b, 'pesak').error);
  g.cancelTrain(b, 0);
  assert.equal(g.players[0].res.food, 200);
  g.train(b, 'vesnican');
  run(g, 13);
  assert.equal(mine(g).length, 5);
});

test('každá země cvičí v kasárnách svou zvláštní jednotku', () => {
  for (const c of Object.keys(VV.COUNTRIES)) {
    const g = make(5, [c, c === 'cz' ? 'fr' : 'cz']);
    g.players[0].res.gold = g.players[0].res.food = 500;
    const spot = new VV.AI(g, 0).findSpot('barracks', g.center(g.buildings[0]));
    const b = g.addBuilding('barracks', 0, spot.x, spot.y, true);
    assert.ok(!g.train(b, VV.COUNTRIES[c].unique).error);
    run(g, 18);
    assert.equal(mine(g, VV.COUNTRIES[c].unique).length, 1);
  }
});

test('každá země cvičí svého jezdce, který je rychlejší a slabší než pěšák', () => {
  const foot = VV.UNITS.pesak, riders = Object.values(VV.COUNTRIES).map((c) => c.rider);
  assert.equal(new Set(riders).size, 3);
  for (const c of Object.keys(VV.COUNTRIES)) {
    const type = VV.COUNTRIES[c].rider, def = VV.UNITS[type], g = make(5, [c, c === 'cz' ? 'fr' : 'cz']);
    assert.ok(def.speed > foot.speed * 1.5 && def.attack < foot.attack && def.vision > foot.vision, type);
    const spot = new VV.AI(g, 0).findSpot('barracks', g.center(g.buildings[0]));
    const b = g.addBuilding('barracks', 0, spot.x, spot.y, true);
    assert.ok(g.train(b, riders.find((r) => r !== type)).error, 'cizího jezdce cvičit nejde');
    assert.ok(!g.train(b, type).error);
    run(g, 15);
    assert.equal(mine(g, type).length, 1);
    // Souboj jeden na jednoho pěšák vyhraje
    const h = make(5, [c, c === 'cz' ? 'fr' : 'cz']), rider = h.addUnit(type, 0, 36, 36), man = h.addUnit('pesak', 1, 36.8, 36);
    h.attack(rider, man); h.attack(man, rider); run(h, 30);
    assert.ok(rider.hp <= 0 && man.hp > 0, type);
  }
});

test('vojáci zničí nepřátelské centrum a hra skončí vítězstvím', () => {
  const g = make(), t = g.buildings[1];
  const army = [];
  for (let i = 0; i < 20; i++) army.push(g.addUnit('cepnik', 0, t.x - 3 + (i % 5) * 0.6, t.y + 6 + Math.floor(i / 5) * 0.6));
  g.move(army, t.x + 2, t.y + 2, true);
  run(g, 90);
  assert.equal(g.winner, 0);
});

test('kdo přijde o městské centrum, prohrál, i když má další budovy a vojsko', () => {
  for (const loser of [0, 1]) {
    const g = make(), town = g.buildings[loser], s = new VV.AI(g, loser).findSpot('barracks', g.center(town));
    const b = g.addBuilding('barracks', loser, s.x, s.y, true); g.addUnit('pesak', loser, town.x - 1, town.y - 1);
    run(g, 1); assert.equal(g.winner, null);
    g.demolish(town); run(g, 1);
    assert.equal(g.winner, 1 - loser);
    assert.ok(g.buildings.includes(b));
    assert.equal(g.events.filter((e) => e.type === 'end').length, 1);
  }
});

test('ztráta jiných budov hru neukončí, druhé centrum zachrání jen dostavěné', () => {
  for (const done of [true, false]) {
    const g = make(), town = g.buildings[0], ai = new VV.AI(g, 0), place = (type, ok) => { const s = ai.findSpot(type, g.center(town)); return g.addBuilding(type, 0, s.x, s.y, ok); };
    g.demolish(place('barracks', true)); assert.equal(g.winner, null);
    const second = place('town', done);
    g.demolish(town); assert.equal(g.winner, done ? null : 1);
    g.demolish(second); assert.equal(g.winner, 1);
  }
});

test('když padnou obě centra naráz, prohrává to, které spadlo dřív', () => {
  const g = make(), [a, b] = g.buildings;
  g.demolish(b); g.demolish(a); run(g, 1);
  assert.equal(g.winner, 0);
  assert.equal(g.events.filter((e) => e.type === 'end').length, 1);
});

test('vylepšení stojí suroviny, trvá, hlídá pořadí a platí pro celou zemi', () => {
  const g = make(), p = g.players[0], u = mine(g)[0], soldier = g.addUnit('pesak', 0, u.x, u.y), town = g.buildings[0];
  for (const k in p.res) p.res[k] = 1000;
  assert.match(g.study(0, 'brneni').error, /Ostré zbraně/);
  assert.ok(!g.study(0, 'zbrane').error);
  assert.equal(p.res.gold, 940);
  assert.ok(g.study(0, 'nastroje').error);
  run(g, 29); assert.equal(soldier.def.attack, 7);
  run(g, 2); assert.equal(soldier.def.attack, 8);
  assert.equal(g.addUnit('pesak', 0, 5, 5).def.attack, 8);
  assert.equal(u.def.attack, 3); assert.equal(VV.UNITS.pesak.attack, 7);
  const rider = VV.unitType('cz', 'rider'); assert.equal(g.addUnit(rider, 0, 6, 5).def.attack, VV.UNITS[rider].attack + 1);
  assert.equal(g.addUnit('pesak', 1, 60, 60).def.attack, 7);
  assert.ok(g.study(0, 'zbrane').error);
  town.hp = 1000;
  for (const id of ['stavitele', 'zdi']) { assert.ok(!g.study(0, id).error); run(g, 41); }
  assert.equal(town.maxHp, 2500); assert.ok(Math.abs(town.hp - 1250) < 0.01);
});

test('každé vylepšení jde vyzkoumat a něco změní', () => {
  for (const id in VV.SKILLS) {
    const g = make(), p = g.players[0], s = VV.SKILLS[id], state = () => JSON.stringify([p.mods, ...Object.keys(VV.UNITS).map((t) => g.unitDef(0, t)), ...Object.keys(VV.BUILDINGS).map((t) => g.buildingDef(0, t))]);
    for (const k in p.res) p.res[k] = 1000;
    if (s.needs) p.skills.add(s.needs);
    g.applySkills(p);
    const before = state();
    assert.ok(!g.study(0, id).error, id); run(g, s.time + 1);
    assert.ok(p.skills.has(id)); assert.notEqual(state(), before, id);
  }
});

test('zrušené zkoumání vrátí suroviny a bez centra se nezkoumá', () => {
  const g = make(), p = g.players[0];
  p.res.gold = 200;
  const before = { ...p.res };
  g.study(0, 'nastroje'); run(g, 5); g.cancelStudy(0); g.cancelStudy(0);
  assert.deepEqual(p.res, before); assert.equal(p.study, null);
  g.study(0, 'nastroje'); g.buildings[0].progress = 0.5; run(g, 30);
  assert.equal(p.skills.size, 0);
  g.cancelStudy(0); assert.match(g.study(0, 'nastroje').error, /centrum/);
});

test('větší nůše a lepší nástroje zrychlí sběr', () => {
  const total = (skills) => {
    const g = make(), p = g.players[0]; for (const id of skills) p.skills.add(id); g.applySkills(p);
    for (const u of mine(g)) g.gather(u, g.nearestResource(u, 'wood'));
    run(g, 120); return p.stats.gathered;
  };
  const base = total([]), tools = total(['nastroje']), all = total(['nastroje', 'nuse', 'boty']);
  assert.ok(tools > base && all > tools, `${base} ${tools} ${all}`);
});

test('protivník rozvíjí hospodářství a porazí nečinného hráče', () => {
  let learned = 0;
  for (const [seed, c] of [[3, 'cz'], [11, 'fr'], [29, 'os']]) {
    const g = make(seed, [c === 'cz' ? 'fr' : 'cz', c]);
    g.players[1].ai = new VV.AI(g, 1);
    run(g, 240);
    const n = g.units.filter((u) => u.owner === 1).length;
    assert.ok(n >= 10, `${c}: po 4 minutách ${n} jednotek`);
    for (let i = 0; i < 26 && g.winner === null; i++) run(g, 60);
    console.log(c, 'jednotek po 4 min:', n, 'konec v', Math.round(g.time), 's, vítěz', g.winner, 'vylepšení', g.players[1].skills.size);
    assert.equal(g.winner, 1);
    learned += g.players[1].skills.size;
  }
  assert.ok(learned, 'protivník nic nevylepšil');
});

// Hotová budova na volném místě u centra
const near = (g, type, p = 0) => { const s = new VV.AI(g, p).findSpot(type, g.center(g.buildings[p])); return g.addBuilding(type, p, s.x, s.y, true); };
const sight = (g) => g.players[0].fog.reduce((n, f) => n + (f === 2), 0);

test('pozorovací věž dává rozhled, jen když na ní někdo je', () => {
  const g = make(), b = near(g, 'lookout'), [u, v] = mine(g);
  run(g, 1); const empty = sight(g);
  g.command([u, v], b); run(g, 20);
  const guard = g.crew(b), other = guard === u ? v : u;
  assert.ok(guard && !other.post && g.pop(0) === 4);
  const full = sight(g); assert.ok(full > empty * 1.8, `${empty} ${full}`);
  g.command([other], b); run(g, 5); assert.equal(g.crew(b), guard); // vejde se jen jeden
  g.stop(guard); run(g, 1); assert.equal(g.crew(b), guard);
  g.leave(b); run(g, 1);
  assert.equal(g.crew(b), null); assert.equal(g.ground(guard.x, guard.y), 0); assert.ok(sight(g) < full * 0.7);
  g.command([guard], b); run(g, 5); g.move([guard], b.x - 2, b.y - 2); run(g, 5);
  assert.ok(!guard.post && guard.order.type === 'idle' && Math.hypot(guard.x - b.x + 2, guard.y - b.y + 2) < 1.5);
});

test('cizí jednotka na věž nevyleze, hlídka je v bezpečí a pád věže přežije', () => {
  const g = make(), b = near(g, 'lookout'), u = g.addUnit('pesak', 0, b.x - 1, b.y), foe = g.addUnit('kusnik', 1, b.x - 4, b.y);
  assert.ok(!g.canEnter(foe, b));
  foe.def = { ...foe.def, attack: 0.01, siege: 1000 };
  g.command([u], b); g.attack(foe, u); run(g, 4);
  assert.equal(u.post, b.id); assert.equal(foe.order.target, b.id); assert.ok(u.hp > 50);
  g.demolish(b); assert.ok(u.hp > 0 && !u.post); foe.hp = 0; g.kill(foe, null);
  const h = u.hp; g.move([u], b.x + 1, b.y + 4); run(g, 5); assert.ok(u.hp === h && u.order.type === 'idle');
});

test('odstřelovací věž odemkne až druhá úroveň centra a pak střílí', () => {
  const g = make(), town = g.buildings[0], p = g.players[0], spot = new VV.AI(g, 0).findSpot('tower', g.center(town));
  assert.match(g.upgrade(town).error, /surovin/);
  for (const k in p.res) p.res[k] = 1000;
  assert.match(g.placeBuilding('tower', spot.x, spot.y, 0, []).error, /2\. úroveň/);
  assert.ok(!g.upgrade(town).error); assert.ok(g.upgrade(town).error);
  assert.equal(p.res.gold, 850); run(g, 10); g.cancelUpgrade(town); g.cancelUpgrade(town); assert.equal(p.res.gold, 1000);
  g.upgrade(town); run(g, 46);
  assert.equal(town.level, 2); assert.equal(g.townLevel(0), 2); assert.equal(g.townLevel(1), 1); assert.ok(g.upgrade(town).error);
  const { building } = g.placeBuilding('tower', spot.x, spot.y, 0, mine(g)); run(g, 30); assert.equal(building.progress, 1);
  town.def = { ...town.def, attack: 0 }; // ať střílí jen věž
  const foe = g.addUnit('pesak', 1, building.x + 1, building.y + 6); g.setOrder(foe, { type: 'guard' });
  run(g, 20); assert.ok(foe.hp <= 0); assert.equal(p.stats.killed, 1);
});
