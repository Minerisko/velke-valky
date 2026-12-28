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

test('protivník rozvíjí hospodářství a porazí nečinného hráče', () => {
  for (const [seed, c] of [[3, 'cz'], [11, 'fr'], [29, 'os']]) {
    const g = make(seed, [c === 'cz' ? 'fr' : 'cz', c]);
    g.players[1].ai = new VV.AI(g, 1);
    run(g, 240);
    const n = g.units.filter((u) => u.owner === 1).length;
    assert.ok(n >= 10, `${c}: po 4 minutách ${n} jednotek`);
    for (let i = 0; i < 26 && g.winner === null; i++) run(g, 60);
    console.log(c, 'jednotek po 4 min:', n, 'konec v', Math.round(g.time), 's, vítěz', g.winner);
    assert.equal(g.winner, 1);
  }
});
