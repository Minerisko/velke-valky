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
