'use strict';
const test = require('node:test');
const assert = require('node:assert');
for (const f of ['data', 'map', 'sim', 'neutral', 'orders', 'ai']) require('../js/' + f + '.js');
const VV = globalThis.VV;
const LANDS = Object.keys(VV.COUNTRIES).filter((c) => !VV.COUNTRIES[c].everything); // bez testovací země, která umí všechno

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
    run(g, 120); // přes velkou mapu se jde i přes minutu
    assert.ok(us.every((u) => u.order.type === 'idle'), `skupina ${q}`);
    for (const u of us) g.demolish(u);
  }
});

// Prázdná mapa přehrazená hradbou hráče 1 v řadě y = 36, na x = gate je brána.
function walled(gate = null, from = 0, to = VV.MAP_SIZE) {
  const g = belt(0);
  for (let x = from; x < to; x++) g.addBuilding(x === gate ? 'gate' : 'wall', 1, x, 36, true);
  return g;
}
const squad = (g, owner, n, x, y, type = 'pesak') => Array.from({ length: n }, (_, i) => g.addUnit(type, owner, x + (i % 4) * 0.6, y + Math.floor(i / 4) * 0.6));

test('hradby zastaví všechny, brána pustí jen vlastní lidi', () => {
  const g = walled(35), own = squad(g, 1, 12, 30.5, 40.5), foe = squad(g, 0, 6, 10.5, 40.5);
  g.move(own, 34, 30); g.move(foe, 12, 30);
  let through = 0;
  for (let i = 0; i < 1200; i++) { g.tick(0.05); for (const u of foe) assert.ok(u.y > 36.9); for (const u of own) if (u.y > 36 && u.y < 37) { assert.equal(Math.floor(u.x), 35); through++; } }
  assert.ok(through);
  for (const u of own) assert.ok(u.y < 33 && u.order.type === 'idle', `${u.x} ${u.y}`);
});

test('hradby a brána jdou postavit až na okraj mapy a nedají se tam obejít', () => {
  const N = VV.MAP_SIZE, last = N - 1;
  for (const [line, from, to] of [[[0, 36, last, 36], [1.5, 40.5], [2, 30]], [[36, 0, 36, last], [40.5, 1.5], [30, 2]], [[last, 36, 0, 36], [N - 2.5, 40.5], [N - 3, 30]], [[36, last, 36, 0], [40.5, N - 2.5], [30, N - 3]]]) {
    const g = belt(0), p = g.players[1]; p.fog.fill(1); p.res.wood = 1000;
    assert.equal(g.placeWall(...line, 1, []).buildings.length, N);
    for (const b of g.buildings) { b.progress = 1; b.hp = b.maxHp; }
    const us = squad(g, 0, 6, ...from), side = (u) => (line[1] === line[3] ? u.y : u.x);
    g.move(us, ...to);
    for (let i = 0; i < 400; i++) { g.tick(0.05); for (const u of us) assert.ok(side(u) > 36.9, `${u.x} ${u.y}`); }
    for (const u of us) g.demolish(u); // ať se s nimi vlastní lidé nezdrží bojem
    // Vlastní brána na samém kraji pustí svoje lidi
    assert.ok(!g.placeBuilding('gate', line[0], line[1], 1, []).error);
    const own = squad(g, 1, 3, 40.5, 40.5); g.move(own, 30, 30); run(g, 60);
    for (const u of own) assert.ok(side(u) < 36, `${u.x} ${u.y}`);
  }
  const g = belt(0); g.players[0].fog.fill(1);
  for (const [x, y] of [[-1, 5], [5, -1], [N, 5], [5, N]]) assert.ok(!g.canPlace('wall', x, y, 0));
  assert.ok(!g.canPlace('house', 0, 5, 0) && !g.canPlace('house', N - 2, 5, 0));
});

test('šikmé hradby nemají mezi rohy škvíru', () => {
  const g = belt(0), N = VV.MAP_SIZE;
  for (let i = 0; i < N; i++) g.addBuilding('wall', 1, i, i, true);
  const us = squad(g, 0, 12, 36.5, 34.2);
  g.move(us, 30, 42); run(g, 40);
  for (const u of us) assert.ok(u.x > u.y, `${u.x} ${u.y}`);
});

test('útočný pochod i útok na cíl za hradbami hradby prorazí, obyčejný pochod ne', () => {
  const N = VV.MAP_SIZE;
  for (const how of ['amove', 'attack', 'move']) {
    const g = walled(), us = squad(g, 0, 8, 34.5, 45.5), house = g.addBuilding('house', 1, 35, 20, true);
    if (how === 'attack') for (const u of us) g.attack(u, house); else g.move(us, 36, 21, how === 'amove');
    run(g, 120);
    const walls = g.buildings.filter((b) => b.type === 'wall').length;
    if (how === 'move') { assert.equal(walls, N); assert.ok(house.hp === house.maxHp); } else { assert.ok(walls < N && walls >= N - 3, `${how}: ${walls}`); assert.ok(house.hp <= 0, how); }
  }
});

test('volnou cestou vojáci hradby obejdou a hlídka se do nich sama nepouští', () => {
  const g = walled(null, 20, 50), house = g.addBuilding('house', 1, 35, 30, true), us = squad(g, 0, 6, 34.5, 45.5);
  for (const u of us) g.attack(u, house); run(g, 90);
  assert.ok(house.hp <= 0); assert.ok(g.buildings.every((b) => b.type !== 'wall' || b.hp === b.maxHp));
  const h = walled(), guard = squad(h, 0, 3, 34.5, 39.5); squad(h, 1, 3, 34.5, 33.5); run(h, 30);
  assert.ok(h.buildings.every((b) => b.type !== 'wall' || b.hp === b.maxHp)); assert.ok(guard.every((u) => u.hp > 0));
});

test('hradby se staví v čáře, stavitelé postaví všechny díly a brána jde vsadit dovnitř', () => {
  const g = belt(0), p = g.players[0], t = g.buildings[0], us = mine(g);
  p.res.wood = 100;
  assert.equal(g.placeWall(t.x - 1, t.y + 7, t.x + 8, t.y + 7, 0, us).buildings.length, 10);
  assert.equal(p.res.wood, 50);
  run(g, 40);
  assert.ok(g.buildings.every((b) => b.progress === 1)); assert.ok(us.every((u) => u.order.type === 'idle'));
  assert.match(g.placeWall(t.x, t.y + 7, t.x + 3, t.y + 7, 0, us).error, /nedá/);
  assert.ok(g.placeBuilding('house', t.x, t.y + 7, 0, us).error);
  assert.ok(!g.placeBuilding('gate', t.x + 3, t.y + 7, 0, us).error);
  assert.ok(g.placeBuilding('gate', t.x + 3, t.y + 7, 0, us).error, 'na bránu další brána nejde');
  run(g, 20); assert.equal(g.buildings.filter((b) => b.type === 'wall').length, 9); assert.equal(g.occ[(t.y + 7) * VV.MAP_SIZE + t.x + 3], g.buildings.find((b) => b.type === 'gate').id);
  p.res.wood = 12; assert.equal(g.placeWall(t.x, t.y + 9, t.x + 8, t.y + 9, 0, us).buildings.length, 2);
  p.res.wood = 0; assert.match(g.placeWall(t.x, t.y + 10, t.x + 8, t.y + 10, 0, us).error, /surovin/);
});

test('počítač se probojuje i k hráči, který je celý za hradbami', () => {
  const g = make(3, ['fr', 'cz']), t = g.buildings[0], a = [t.x - 4, t.y - 4], b = [t.x + 8, t.y + 8];
  for (const [x0, y0, x1, y1] of [[a[0], a[1], b[0], a[1]], [b[0], a[1], b[0], b[1]], [b[0], b[1], a[0], b[1]], [a[0], b[1], a[0], a[1]]]) for (const q of VV.lineTiles(x0, y0, x1, y1)) if (!g.blocked[q.y * VV.MAP_SIZE + q.x]) g.addBuilding('wall', 0, q.x, q.y, true);
  g.players[1].ai = new VV.AI(g, 1);
  for (let i = 0; i < 35 && g.winner === null; i++) run(g, 60);
  console.log('hradby padly v', Math.round(g.time), 's');
  assert.equal(g.winner, 1);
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
  for (const c of LANDS) {
    const g = make(5, [c, c === 'cz' ? 'fr' : 'cz']);
    g.players[0].res.gold = g.players[0].res.food = 500;
    const spot = new VV.AI(g, 0).findSpot('barracks', g.center(g.buildings[0]));
    const b = g.addBuilding('barracks', 0, spot.x, spot.y, true);
    assert.ok(!g.train(b, VV.COUNTRIES[c].unique).error);
    run(g, 18);
    assert.equal(mine(g, VV.COUNTRIES[c].unique).length, 1);
  }
});

test('Japonsko kácí dřevo rychleji a samuraj porazí pěšáka, ale na budovy je slabší', () => {
  const chop = (c) => { const g = make(5, [c, 'fr']); for (const u of mine(g)) g.gather(u, g.nearestResource(u, 'wood')); run(g, 90); return g.players[0].stats.gathered; };
  assert.ok(chop('jp') > chop('cz') * 1.08);
  const g = belt(0), sam = g.addUnit('samuraj', 0, 36, 36), man = g.addUnit('pesak', 1, 36.8, 36);
  g.attack(sam, man); g.attack(man, sam); run(g, 30);
  assert.ok(sam.hp > 0 && man.hp <= 0);
  const dps = (t) => (VV.UNITS[t].attack * VV.UNITS[t].siege) / VV.UNITS[t].reload;
  assert.ok(dps('samuraj') < dps('pesak'));
});

test('každá země cvičí svého jezdce, který je rychlejší a slabší než pěšák', () => {
  const foot = VV.UNITS.pesak, riders = LANDS.map((c) => VV.COUNTRIES[c].rider);
  assert.equal(new Set(riders).size, riders.length);
  for (const c of LANDS) {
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

test('vylepšení stojí suroviny, trvá a hlídá pořadí i zemi', () => {
  const g = make(), p = g.players[0];
  for (const q of g.players) for (const k in q.res) q.res[k] = 1000;
  assert.match(g.study(0, 'zila').error, /Ostré krumpáče/);
  assert.ok(!g.study(0, 'krumpace').error);
  assert.deepEqual(p.res, { food: 900, wood: 950, gold: 1000 });
  assert.ok(g.study(0, 'krumpace').error);
  run(g, 24); assert.equal(p.skills.size, 0); run(g, 2); assert.ok(p.skills.has('krumpace'));
  assert.ok(g.study(0, 'krumpace').error);
  assert.ok(!g.study(0, 'zila').error); run(g, 36); assert.ok(p.skills.has('zila'));
  for (const id in VV.SKILLS) assert.match(g.study(1, id).error, /země nemá/);
  assert.equal(g.players[1].study, null);
});

test('strom vylepšení má zatím jen České království a políčka navazují uvnitř země', () => {
  for (const c of LANDS) assert.equal(VV.skillsOf(c).length, c === 'cz' ? 2 : 0, c);
  for (const s of Object.values(VV.SKILLS)) { assert.ok(VV.COUNTRIES[s.country]); if (s.needs) assert.equal(VV.SKILLS[s.needs].country, s.country); }
});

test('zrušené zkoumání vrátí suroviny a bez centra se nezkoumá', () => {
  const g = make(), p = g.players[0], before = { ...p.res };
  g.study(0, 'krumpace'); run(g, 5); g.cancelStudy(0); g.cancelStudy(0);
  assert.deepEqual(p.res, before); assert.equal(p.study, null);
  g.study(0, 'krumpace'); g.buildings[0].progress = 0.5; run(g, 30);
  assert.equal(p.skills.size, 0);
  g.cancelStudy(0); assert.match(g.study(0, 'krumpace').error, /centrum/);
});

// Jeden vesničan těží, dokud nemá plno. Vrací dobu, náklad a úbytek ložiska.
const load = (skills, res, random) => {
  const g = make(), u = mine(g)[0], r = g.nearestResource(u, res), was = Math.random;
  for (const id of skills) g.players[0].skills.add(id); g.applySkills(g.players[0]);
  g.gather(u, r); let steps = 0; const had = r.amount;
  Math.random = random;
  try { while (u.order.state !== 'return') { g.tick(0.01); if (u.carry) steps++; assert.ok(steps < 1e4); } } finally { Math.random = was; }
  return { steps, n: u.carry.n, taken: had - r.amount };
};
test('ostré krumpáče zrychlí těžbu zlata o 5 % a nic jiného', () => {
  const never = () => 0.99, ratio = (res) => load([], res, never).steps / load(['krumpace'], res, never).steps;
  assert.ok(Math.abs(ratio('gold') - 1.05) < 0.01, `${ratio('gold')}`); assert.equal(ratio('wood'), 1); assert.equal(ratio('food'), 1);
});

test('bohatá žíla dá se šancí 25 % kus zlata navíc, který z ložiska neubyde', () => {
  const both = ['krumpace', 'zila'], near0 = (a, b) => assert.ok(Math.abs(a - b) < 0.02, `${a} ${b}`);
  let l = load(both, 'gold', () => 0.26); near0(l.n, 10); near0(l.taken, 10);
  l = load(both, 'gold', () => 0.24); near0(l.n, 10); near0(l.taken, 5);
  l = load(both, 'wood', () => 0); near0(l.n, 10); near0(l.taken, 10);
  let n = 0, taken = 0; for (let i = 0; i < 150; i++) { l = load(both, 'gold', Math.random); n += l.n; taken += l.taken; assert.ok(l.n < 11.01); }
  assert.ok(Math.abs(n / taken - 1.25) < 0.06, `${n / taken}`);
});

test('stromy dalších zemí můžou měnit i jednotky, budovy, nůši, stavbu a výcvik', () => {
  Object.assign(VV.SKILLS, {
    x1: { country: 'cz', units: { who: 'soldier', add: { attack: 1 }, mul: { speed: 2 } } }, x2: { country: 'cz', buildings: { who: 'armed', mul: { hp: 1.25 } } },
    x3: { country: 'cz', player: { carry: 5, build: 1.3, train: 1.25 } },
  });
  try {
    const g = make(), p = g.players[0]; for (const id of ['x1', 'x2', 'x3']) p.skills.add(id); g.applySkills(p);
    assert.equal(g.unitDef(0, 'pesak').attack, 8); assert.equal(g.unitDef(0, 'pesak').speed, 3.8); assert.equal(g.unitDef(0, 'vagon').attack, 0);
    assert.equal(g.unitDef(0, 'vesnican').attack, 3); assert.equal(g.unitDef(1, 'pesak').attack, 7); assert.equal(VV.UNITS.pesak.attack, 7);
    assert.equal(g.buildings[0].maxHp, 2500); assert.equal(g.buildingDef(0, 'house').hp, 500);
    assert.deepEqual([p.mods.carry, p.mods.build, p.mods.train], [5, 1.3, 1.25]);
  } finally { for (const id of ['x1', 'x2', 'x3']) delete VV.SKILLS[id]; }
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

test('staveniště bez vesničanů čeká, dokud na něj někdo nedostane rozkaz', () => {
  const g = make(), us = mine(g), t = g.buildings[0], ai = new VV.AI(g, 0);
  const put = (type, who) => { const s = ai.findSpot(type, g.center(t)); return g.placeBuilding(type, s.x, s.y, 0, who).building; };
  const a = put('house', []); assert.equal(g.players[0].res.wood, 170);
  const b = put('house', [us[0]]); run(g, 60);
  assert.equal(b.progress, 1); assert.equal(a.progress, 0); assert.equal(us[0].order.type, 'idle');
  g.command([us[0]], a); run(g, 60); assert.equal(a.progress, 1);
});

test('na čekající hradby stačí poslat vesničana na jeden díl', () => {
  const g = make(), us = mine(g), t = g.buildings[0], { buildings } = g.placeWall(t.x - 1, t.y + 7, t.x + 5, t.y + 7, 0, []);
  assert.ok(buildings.length > 3); run(g, 20); assert.ok(buildings.every((b) => b.progress === 0));
  g.command([us[0]], buildings[0]); run(g, 90); assert.ok(buildings.every((b) => b.progress === 1));
});

// Louka bez surovin, na ní kasárna 2. úrovně a vagón
function camp(countries = ['cz', 'fr']) {
  const N = VV.MAP_SIZE, g = new VV.Game({ countries, map: { seed: 1, size: N, water: new Uint8Array(N * N), res: [] } });
  return { g, w: g.addUnit('vagon', 0, 36.5, 36.5) };
}

test('kasárna na 2. úrovni cvičí stejně rychle a jen Česku odemknou vagón', () => {
  for (const c of LANDS) {
    const g = make(5, [c, c === 'fr' ? 'cz' : 'fr']), p = g.players[0], b = near(g, 'barracks');
    for (const k in p.res) p.res[k] = 1000;
    assert.match(g.train(b, 'vagon').error, c === 'cz' ? /2\. úroveň/ : /nejde/);
    g.train(b, 'pesak'); run(g, 5); const before = b.queue[0].t; g.cancelTrain(b, 0);
    assert.ok(!g.upgrade(b).error); run(g, 41); assert.equal(b.level, 2);
    g.train(b, 'pesak'); run(g, 5); assert.ok(Math.abs(b.queue[0].t - before) < 1e-9, `${b.queue[0].t} ${before}`); g.cancelTrain(b, 0);
    if (c !== 'cz') { assert.match(g.train(b, 'vagon').error, /nejde/); continue; }
    assert.ok(!g.train(b, 'vagon').error); run(g, 25); assert.equal(mine(g, 'vagon').length, 1);
  }
});

test('vagón jede, jen když má dva lidi, a je pomalý', () => {
  const { g, w } = camp(), a = g.addUnit('pesak', 0, 34, 36), b = g.addUnit('vesnican', 0, 39, 36), c = g.addUnit('pesak', 0, 30, 36), foe = g.addUnit('pesak', 1, 60, 60);
  assert.ok(!g.canEnter(foe, w) && !g.canEnter(w, w));
  g.move([w], 46, 36); run(g, 3); assert.deepEqual([w.x, w.y, w.order.type], [36.5, 36.5, 'idle']);
  g.command([a], w); run(g, 5); assert.equal(a.post, w.id);
  g.move([w], 46, 36); run(g, 3); assert.equal(w.x, 36.5);
  g.command([a, b, c, w], w); run(g, 6);
  assert.deepEqual(g.crewOf(w), [a, b]); assert.ok(!c.post); // třetí se nevejde
  g.move([w], 46, 36, true); run(g, 5);
  assert.ok(w.x > 40 && w.x < 41.2, w.x); assert.deepEqual([a.x, a.y, b.x, b.y], [w.x, w.y, w.x, w.y]);
  g.move([a], 30, 30); run(g, 1); assert.ok(!a.post); const x = w.x; run(g, 3); assert.equal(w.x, x); // bez jednoho zastaví
  g.leave(w); run(g, 1); assert.ok(!b.post); assert.equal(g.pop(0), 8);
  g.command([a, b], w); run(g, 15); assert.equal(g.crewOf(w).length, 2);
  g.demolish(w); run(g, 1); assert.ok(!a.post && !b.post && a.hp > 0 && b.hp > 0);
});

test('vagón kryje před střelbou jen vlastní lidi v okruhu a jen před střelami', () => {
  const lost = (dx, owner, type, wagons = 1) => {
    const { g, w } = camp(); if (!wagons) g.demolish(w); if (wagons > 1) g.addUnit('vagon', 0, 36.5, 38.5);
    const t = g.addUnit('pesak', owner, 36.5 + dx, 36.5), s = g.addUnit(type, 1 - owner, 36.5 + dx + 0.9, 36.5);
    t.hp = t.maxHp = 1000; t.def = { ...t.def, attack: 0 }; g.setOrder(t, { type: 'guard' });
    g.attack(s, t); run(g, 6.5); return 1000 - t.hp;
  };
  const full = lost(2, 0, 'kusnik', 0);
  assert.ok(full > 0); assert.equal(lost(2, 0, 'kusnik'), full / 2); assert.equal(lost(2, 0, 'kusnik', 2), full / 2);
  assert.equal(lost(6, 0, 'kusnik'), full); assert.equal(lost(2, 1, 'kusnik'), full);
  assert.equal(lost(2, 0, 'pesak'), lost(2, 0, 'pesak', 0));
});

test('vagón neútočí a nejezdí lesem', () => {
  const { g, w } = camp(), foe = g.addUnit('vesnican', 1, 38, 36.5);
  g.attack(foe, w); run(g, 5); assert.equal(foe.hp, 30); assert.ok(w.hp < 300);
  const f = belt(4, 60), v = f.addUnit('vagon', 0, 50.5, 26.5); for (let i = 0; i < 2; i++) f.setOrder(f.addUnit('pesak', 0, 50, 26), { type: 'guard' });
  f.units.slice(-2).forEach((u) => { u.post = v.id; });
  f.move([v], 50.5, 40.5);
  for (let i = 0; i < 1200; i++) { f.tick(0.05); assert.notEqual(f.ground(v.x, v.y), VV.FOREST); }
  assert.ok(Math.hypot(v.x - 50.5, v.y - 40.5) < 1, `${v.x} ${v.y}`);
});

// Louka s kanonem a jeho obsluhou
function battery() {
  const { g, w } = camp(['os', 'cz']); g.demolish(w);
  const k = g.addUnit('kanon', 0, 36.5, 36.5), men = [0, 1].map((i) => g.addUnit('pesak', 0, 35, 36 + i));
  return { g, k, men };
}

test('kanon odemkne Osmanům druhá úroveň kasáren, nikdo jiný ho nemá', () => {
  for (const c of LANDS) {
    const g = make(5, [c, c === 'cz' ? 'fr' : 'cz']), b = near(g, 'barracks'); for (const k in g.players[0].res) g.players[0].res[k] = 1000;
    assert.match(g.train(b, 'kanon').error, c === 'os' ? /2\. úroveň/ : /nejde/); b.level = 2;
    if (c !== 'os') { assert.match(g.train(b, 'kanon').error, /nejde/); continue; }
    assert.ok(!g.train(b, 'kanon').error); run(g, 31); assert.equal(mine(g, 'kanon').length, 1);
  }
  assert.deepEqual(VV.UNITS.kusnik.cost, { food: 30, gold: 40 });
});

test('kanon obslouží jen dva vojáci, bez nich nejede ani nestřílí', () => {
  const { g, k, men } = battery(), peasant = g.addUnit('vesnican', 0, 35, 35), foe = g.addUnit('vesnican', 1, 44, 36.5);
  foe.hp = foe.maxHp = 1000; g.setOrder(foe, { type: 'guard' });
  assert.ok(!g.canEnter(peasant, k)); g.command([peasant, men[0]], k); run(g, 5);
  assert.deepEqual(g.crewOf(k), [men[0]]);
  g.attack(k, foe); run(g, 6); assert.deepEqual([k.x, foe.hp], [36.5, 1000]);
  g.command([men[1]], k); run(g, 5); assert.equal(g.crewOf(k).length, 2);
  g.leave(k); foe.hp = 1000; run(g, 6); assert.equal(foe.hp, 1000);
});

test('kanon střílí na 9 políček, jednou za 5 sekund a za 40', () => {
  const { g, k, men } = battery(), foe = g.addUnit('vesnican', 1, 46.5, 36.5);
  foe.hp = foe.maxHp = 1000; g.setOrder(foe, { type: 'guard' });
  for (const u of men) { g.setOrder(u, { type: 'guard' }); u.post = k.id; }
  g.attack(k, foe); const hits = []; let hp = 1000;
  for (let i = 0; i < 500; i++) { g.tick(0.05); if (foe.hp < hp) { hits.push(g.time); assert.equal(hp - foe.hp, 40); hp = foe.hp; } }
  assert.ok(hits.length >= 4, String(hits)); for (let i = 1; i < hits.length; i++) assert.ok(Math.abs(hits[i] - hits[i - 1] - 5) < 0.11, String(hits));
  assert.ok(g.dist(k, foe) <= 9 && g.dist(k, foe) > 7.9, String(g.dist(k, foe)));
  assert.ok(men.every((u) => u.act === 'stand' && u.x === k.x));
});

test('kanon boří hradby dvakrát účinněji než jiné budovy a prorazí si cestu', () => {
  const shot = (type) => { const { g, k, men } = battery(), b = g.addBuilding(type, 1, 42, 36, true); for (const u of men) { g.setOrder(u, { type: 'guard' }); u.post = k.id; } g.attack(k, b); run(g, 2); return b.maxHp - b.hp; };
  assert.deepEqual([shot('house'), shot('wall'), shot('gate')], [100, 200, 200]);
  const g = walled(), k = g.addUnit('kanon', 0, 35.5, 50.5); for (let i = 0; i < 2; i++) { const u = g.addUnit('pesak', 0, 35, 50); g.setOrder(u, { type: 'guard' }); u.post = k.id; }
  g.move([k], 35.5, 24.5, true); run(g, 90);
  assert.ok(k.y < 36, String(k.y)); assert.ok(g.buildings.filter((b) => b.type === 'wall').length < VV.MAP_SIZE);
});

// Louka s jedním zlatým ložiskem daleko od centra a kemp vedle něj.
const drive = (g, cart) => { const u = g.addUnit('vesnican', cart.owner, cart.x, cart.y); g.command([u], cart); g.tick(0.05); assert.equal(u.post, cart.id); return u; };
function outpost() {
  const N = VV.MAP_SIZE, s = VV.STARTS[0], x = s.x + 20, y = s.y;
  const g = new VV.Game({ countries: ['cz', 'fr'], map: { seed: 1, size: N, water: new Uint8Array(N * N), res: [{ type: 'gold', x: x + 4, y, variant: 0 }] } });
  return { g, camp: g.addBuilding('camp', 0, x, y, true), town: g.buildings[0], res: g.players[0].res };
}

test('suroviny odnesené do kempu jdou utrácet, až je vůz doveze do centra', () => {
  const { g, camp, town, res } = outpost(), u = g.addUnit('vesnican', 0, camp.x + 3, camp.y - 1), before = res.gold;
  g.gather(u, g.resources[0]);
  run(g, 60);
  assert.ok(camp.store.gold >= 20 && res.gold === before, `v kempu ${camp.store.gold}, doma ${res.gold}`);
  res.wood = 500; g.addBuilding('house', 0, camp.x - 6, camp.y + 8, true);
  assert.ok(g.train(camp, 'vuz').error, 'v kempu se vůz nekupuje');
  assert.equal(g.train(town, 'vuz').error, undefined);
  run(g, 15);
  const cart = mine(g, 'vuz')[0];
  drive(g, cart); g.command([cart], camp); run(g, 60);
  assert.equal(cart.order.type, 'haul');
  assert.ok(res.gold >= before + 20, `doma ${res.gold}`);
  assert.ok(Math.abs(res.gold - before + camp.store.gold + cart.load.gold + (u.carry ? u.carry.n : 0) - (VV.RES.gold.amount - g.resources[0].amount)) < 0.01, 'nic se neztratilo');
});

test('vůz je rychlejší než vesničan, uveze víc a neutočí', () => {
  const { vuz, vesnican } = VV.UNITS;
  assert.ok(vuz.speed > vesnican.speed && vuz.hauler > VV.CARRY_MAX && !vuz.attack);
  const { g, camp } = outpost(); camp.store.wood = 200;
  const cart = g.addUnit('vuz', 0, camp.x + 1, camp.y + 2.5), foe = g.addUnit('vesnican', 1, camp.x + 3, camp.y + 3); drive(g, cart);
  g.command([cart], camp); run(g, 1);
  assert.equal(cart.load.wood, 78); assert.equal(camp.store.wood, 122);
  g.command([cart], foe);
  assert.equal(cart.order.type, 'move');
});

test('vůz s nedoloženým nákladem chvíli počká a odjede, po pádu kempu si jiný sám nevybere', () => {
  const { g, camp, res } = outpost(), cart = g.addUnit('vuz', 0, camp.x + 1, camp.y + 2.5), food = res.food; drive(g, cart);
  g.command([cart], camp); run(g, 20);
  assert.ok(g.dist(cart, camp) < 1, 'u prázdného kempu čeká');
  camp.store.food = 15; run(g, VV.HAUL_WAIT - 1);
  assert.ok(g.dist(cart, camp) < 1);
  run(g, 14); assert.equal(res.food, food + 15);
  const other = g.addBuilding('camp', 0, camp.x, camp.y + 8, true); other.store.food = 60;
  cart.load.gold = 5; const gold = res.gold;
  g.demolish(camp); run(g, 40);
  assert.equal(cart.order.type, 'idle'); assert.equal(res.gold, gold + 5); assert.equal(res.food, food + 15);
  g.command([cart], other); run(g, 40);
  assert.equal(res.food, food + 75);
});

test('vesničan odnese náklad tam, kam ho hráč pošle, jinak do nejbližší budovy', () => {
  const { g, camp, town, res } = outpost(), wood = res.wood;
  const u = g.addUnit('vesnican', 0, camp.x + 1, camp.y + 3); u.carry = { res: 'wood', n: 10 };
  g.command([u], town); run(g, 20);
  assert.equal(res.wood, wood + 10); assert.equal(camp.store.wood, 0);
  u.carry = { res: 'wood', n: 10 }; g.command([u], camp); run(g, 20);
  assert.equal(camp.store.wood, 10);
});

test('kdo dobyje kemp, získá 30 % surovin, kdo zničí vůz, 65 % nákladu', () => {
  const { g, camp } = outpost(), foe = g.players[1].res, before = { ...foe };
  camp.store = { food: 100, wood: 50, gold: 10 };
  const cart = g.addUnit('vuz', 0, 40, 40), s = g.addUnit('pesak', 1, 41, 40); cart.load.wood = 40; cart.load.gold = 20;
  g.damage(cart, 999, s);
  assert.deepEqual([foe.wood - before.wood, foe.gold - before.gold], [26, 13]);
  g.damage(camp, 9999, s);
  assert.deepEqual([foe.food - before.food, foe.wood - before.wood, foe.gold - before.gold], [30, 41, 16]);
  assert.equal(g.loots.length, 2);
  // Vlastní zbourání nic nevynese.
  const own = g.addBuilding('camp', 0, 30, 30, true), mineBefore = { ...g.players[0].res }; own.store.gold = 100;
  g.demolish(own);
  assert.deepEqual(g.players[0].res, mineBefore); assert.equal(g.loots.length, 2);
});

test('vůz projede lesem, ale pomaleji než pěší, a nevleze na věž', () => {
  const g = belt(8), cart = g.addUnit('vuz', 0, 35.5, 26.5), foot = g.addUnit('pesak', 0, 45.5, 26.5); drive(g, cart);
  g.move([cart], 35.5, 42.5); g.move([foot], 45.5, 42.5);
  let wood = 0, first = null;
  for (let i = 0; i < 1000 && cart.order.type !== 'idle'; i++) { g.tick(0.05); wood += g.ground(cart.x, cart.y) === VV.FOREST; if (!first && foot.order.type === 'idle') first = 'pěšák'; }
  assert.ok(wood > 0 && Math.hypot(cart.x - 35.5, cart.y - 42.5) < 0.1, `${cart.x} ${cart.y}`); assert.equal(first, 'pěšák');
  const t = g.addBuilding('lookout', 0, 30, 24, true); g.command([cart], t);
  assert.notEqual(cart.order.type, 'enter');
});

test('vůz jede, jen když ho řídí vesničan, a vozka zkázu přežije', () => {
  const { g, camp, res } = outpost(), cart = g.addUnit('vuz', 0, camp.x + 1, camp.y + 5), gold = res.gold; camp.store.gold = 78;
  const s = g.addUnit('pesak', 0, cart.x + 1, cart.y); g.command([s], cart); run(g, 3);
  assert.ok(!s.post, 'voják vůz neřídí');
  g.command([cart], camp); run(g, 5);
  assert.ok(!cart.load.gold && Math.hypot(cart.x - camp.x - 1, cart.y - camp.y - 5) < 0.01, 'bez vozky stojí');
  const u = drive(g, cart); run(g, 40); // kemp už přidělený má, rozjede se hned
  assert.equal(res.gold, gold + 78); assert.ok(Math.hypot(u.x - cart.x, u.y - cart.y) < 0.01);
  g.leave(cart); run(g, 1);
  assert.equal(cart.order.type, 'idle'); assert.equal(u.post, 0);
  g.command([u], cart); run(g, 5); assert.equal(cart.order.type, 'haul');
  g.damage(cart, 999, null); assert.ok(u.hp > 0 && u.order.type === 'idle');
});

test('počítač si u vzdálené suroviny postaví kemp a vozí z něj', () => {
  const g = make(26, ['cz', 'cz']); g.players[1].ai = new VV.AI(g, 1, { firstAttack: 1e9 });
  let camp = false, hauled = false;
  for (let i = 0; i < 900 * 20 && !hauled; i++) { g.tick(0.05); camp = camp || g.buildings.some((b) => b.store); hauled = g.units.some((u) => u.load && VV.total(u.load) > 0 && u.order.state === 'unload'); }
  assert.ok(camp && hauled);
});

test('městské centrum nejde rozkazem postavit ani zbourat, ostatní budovy ano', () => {
  const g = make(), town = g.buildings[0], res = g.players[0].res; for (const k in res) res[k] = 5000;
  const s = new VV.AI(g, 0).findSpot('town', g.center(town)), before = { ...res };
  assert.match(g.order(0, { type: 'place', building: 'town', ...s, units: [] }).error, /postavit nedá/);
  assert.equal(g.buildings.length, 2); assert.deepEqual(res, before);
  g.order(0, { type: 'demolish', id: town.id });
  assert.ok(town.hp > 0 && g.winner === null);
  const { building } = g.order(0, { type: 'place', building: 'house', ...s, units: [] });
  g.order(0, { type: 'demolish', id: building.id }); assert.ok(!g.buildings.includes(building));
});

test('každá budova je v nabídce právě v jedné záložce', () => {
  const listed = VV.BUILD_TABS.flatMap((t) => t.list);
  assert.deepEqual([...listed].sort(), Object.keys(VV.BUILDINGS).filter((t) => !VV.BUILDINGS[t].fixed).sort());
});

test('koupený vůz stojí, dokud mu hráč nepřidělí kemp, a pak vozí jen z něj', () => {
  const { g, camp, town, res } = outpost(); res.wood = 500; g.addBuilding('house', 0, camp.x - 6, camp.y + 8, true);
  camp.store.gold = 60; const other = g.addBuilding('camp', 0, camp.x, camp.y + 6, true), gold = res.gold; other.store.gold = 60;
  g.train(town, 'vuz'); run(g, 30);
  const cart = mine(g, 'vuz')[0]; assert.equal(cart.order.type, 'idle'); assert.equal(res.gold, gold);
  drive(g, cart); g.command([cart], other); run(g, 60);
  assert.equal(cart.camp, other.id); assert.equal(res.gold, gold + 60); assert.equal(camp.store.gold, 60);
  // Kemp jde přidělit i předem, shromaždištěm městského centra.
  town.rally = { x: camp.x + 1, y: camp.y + 1, target: camp.id }; g.train(town, 'vuz'); run(g, 15);
  assert.equal(mine(g, 'vuz')[1].camp, camp.id);
});

// Louka s trebuchetem; crew = kolik lidí u něj hned stojí
function yard(crew = 1) {
  const { g } = camp(), t = g.addUnit('trebuchet', 0, 36.5, 36.5);
  if (crew) { const u = g.addUnit('vesnican', 0, 36.5, 36.5); g.setOrder(u, { type: 'guard' }); u.post = t.id; }
  return { g, t };
}

test('trebuchet postaví jen Češi, bez jakékoliv podmínky, a stane se z něj stroj', () => {
  for (const c of LANDS) {
    const g = make(5, [c, c === 'cz' ? 'fr' : 'cz']), s = new VV.AI(g, 0).findSpot('trebuchet', g.center(g.buildings[0])); for (const k in g.players[0].res) g.players[0].res[k] = 1000;
    const r = g.order(0, { type: 'place', building: 'trebuchet', ...s, units: mine(g).map((u) => u.id) });
    if (c !== 'cz') { assert.match(r.error, /neumí/); continue; }
    assert.ok(!r.error); assert.equal(g.players[0].res.wood, 800); run(g, 40);
    assert.equal(mine(g, 'trebuchet').length, 1); assert.ok(!g.buildings.includes(r.building) && !g.byId.has(r.building.id));
    assert.equal(g.blocked[s.y * VV.MAP_SIZE + s.x], 0); assert.equal(mine(g, 'trebuchet')[0].hp, 160);
  }
});

test('trebuchet se nabíjí 20 sekund a jen s obsluhou, stačí vesničan nebo voják', () => {
  for (const type of ['vesnican', 'pesak']) {
    const { g, t } = yard(0), u = g.addUnit(type, 0, 38, 36.5), x = t.x;
    g.move([t], 45, 36.5); run(g, 25); assert.deepEqual([t.charge, t.x], [0, x]);
    g.command([u], t); while (!g.crewOf(t).length) g.tick(0.05);
    run(g, 19.5); assert.ok(t.charge < 1); assert.match(g.order(0, { type: 'fire', units: [t.id], x: 40, y: 36 }).error, /nabíjí/);
    run(g, 0.7); assert.equal(t.charge, 1);
    const from = t.x; g.move([t], 45, 36.5); run(g, 5); assert.ok(Math.abs(t.x - from - 2) < 0.2, String(t.x - from));
  }
});

test('trebuchet střílí jen na povel, zasáhne okolí místa a vlastním neublíží', () => {
  const { g, t } = yard(), foe = [46.5, 47.3, 50].map((x) => g.addUnit('vesnican', 1, x, 36.5)), own = g.addUnit('vesnican', 0, 46.5, 37.2), h = g.addBuilding('house', 1, 46, 34, true);
  for (const u of [...foe, own]) { u.hp = u.maxHp = 500; g.setOrder(u, { type: 'guard' }); }
  run(g, 30); assert.equal(g.projectiles.length, 0); assert.equal(t.charge, 1);
  assert.match(g.order(0, { type: 'fire', units: [t.id], x: 52, y: 36.5 }).error, /nedostřelí/); assert.equal(t.charge, 1);
  assert.ok(g.order(1, { type: 'fire', units: [t.id], x: 46.5, y: 36.5 }).error === undefined && t.charge === 1, 'cizí trebuchet nevystřelí');
  const { random } = Math; Math.random = () => 0; // bez rozptylu
  assert.ok(!g.order(0, { type: 'fire', units: [t.id], x: 46.5, y: 36.5 }).error); Math.random = random; assert.equal(t.charge, 0);
  assert.ok(g.order(0, { type: 'fire', units: [t.id], x: 46.5, y: 36.5 }).error);
  run(g, 1); assert.equal(foe[0].hp, 500); run(g, 3);
  assert.deepEqual([...foe, own].map((u) => u.hp), [440, 440, 500, 500]); assert.equal(h.hp, 150); assert.equal(g.projectiles.length, 0);
});

test('rytířskou jízdu odemkne Francii druhá úroveň kasáren, nikdo jiný ji nemá', () => {
  for (const c of LANDS) {
    const g = make(5, [c, c === 'cz' ? 'fr' : 'cz']), b = near(g, 'barracks'); for (const k in g.players[0].res) g.players[0].res[k] = 1000;
    assert.match(g.train(b, 'rytir').error, c === 'fr' ? /2\. úroveň/ : /nejde/); b.level = 2;
    if (c !== 'fr') { assert.match(g.train(b, 'rytir').error, /nejde/); continue; }
    assert.ok(!g.train(b, 'rytir').error); run(g, 23); assert.equal(mine(g, 'rytir').length, 1);
  }
});

test('rytíř porazí zblízka každého pěšáka i lehkého jezdce, je mezi nimi rychlostí', () => {
  const k = VV.UNITS.rytir;
  for (const [type, d] of Object.entries(VV.UNITS)) {
    if (d.worker || d.crew || d.huge || type === 'rytir') continue;
    assert.ok(d.mounted ? d.speed > k.speed : d.speed < k.speed, type);
    const g = make(5, ['fr', 'cz']), a = g.addUnit('rytir', 0, 36, 36), m = g.addUnit(type, 1, 36.8, 36);
    g.attack(a, m); g.attack(m, a); run(g, 30);
    assert.ok(a.hp > 0 && m.hp <= 0, type);
  }
});

test('trebuchet má tím větší rozptyl, čím dál střílí', () => {
  const { g, t } = yard(), widest = (d) => {
    let far = 0;
    for (let i = 0; i < 300; i++) { t.charge = 1; g.projectiles.length = 0; assert.ok(!g.fire([t], t.x + d, t.y).error); const s = g.projectiles[0]; far = Math.max(far, Math.hypot(s.tx - t.x - d, s.ty - t.y)); }
    return far;
  };
  const near = widest(3), mid = widest(7), far = widest(14);
  assert.ok(near < 0.54 && mid > 0.9 && mid <= 1.25 && far > 1.9 && far <= 2.5, [near, mid, far].join());
});

test('testovací země umí všechno, co ostatní země dohromady, a slona má jen ona', () => {
  const all = VV.trainsIn('tt', 'barracks');
  assert.equal(new Set(all).size, all.length);
  for (const c of LANDS) { for (const t of VV.trainsIn(c, 'barracks')) assert.ok(all.includes(t), t); assert.ok(!VV.trainsIn(c, 'barracks').includes('slon'), c); }
  for (const t in VV.UNITS) assert.ok(all.includes(t) || VV.trainsIn('tt', 'town').includes(t) || VV.trainsIn('tt', 'church').includes(t) || Object.values(VV.BUILDINGS).some((b) => b.becomes === t), t);
  for (const t in VV.BUILDINGS) assert.ok(VV.canBuild('tt', t), t);
  assert.deepEqual(VV.skillsOf('tt'), Object.keys(VV.SKILLS));
  const test = VV.COUNTRIES.tt; // bonusy jsou stejné jako nejlepší z ostatních zemí
  for (const res in VV.RES) assert.equal(test.gather[res], Math.max(...LANDS.map((c) => VV.COUNTRIES[c].gather[res] || 1)), res);
  assert.equal(test.trainSpeed, Math.max(...LANDS.map((c) => VV.COUNTRIES[c].trainSpeed)));
});

test('testovací země za nic neplatí a zrušením nic nezíská', () => {
  const g = make(5, ['tt', 'cz']), p = g.players[0], town = g.buildings[0], b = near(g, 'barracks'), men = mine(g).map((u) => u.id);
  for (const k in p.res) p.res[k] = 0;
  const free = () => assert.deepEqual(p.res, { food: 0, wood: 0, gold: 0 }), ai = new VV.AI(g, 0), c = g.center(town);
  for (const id of ['krumpace', 'zila']) { assert.ok(!g.study(0, id).error); g.cancelStudy(0); assert.ok(!g.study(0, id).error); run(g, 36); assert.ok(p.skills.has(id)); }
  for (const x of [town, b]) { assert.ok(!g.upgrade(x).error); g.cancelUpgrade(x); assert.ok(!g.upgrade(x).error); } run(g, 46); assert.deepEqual([town.level, b.level], [2, 2]); free();
  for (const type of VV.BUILD_TABS.flatMap((t) => t.list).filter((t) => t !== 'gate')) { const s = ai.findSpot(type, c, 8, 30), r = g.order(0, { type: 'place', building: type, ...s, units: [] }); assert.ok(!r.error, type + r.error); }
  assert.ok(!g.order(0, { type: 'wall', x: town.x - 2, y: town.y - 3, x2: town.x + 3, y2: town.y - 3, units: [] }).error); free();
  for (let i = 0; i < 3; i++) { const s = ai.findSpot('house', c, 8, 30); g.addBuilding('house', 0, s.x, s.y, true); }
  for (const type of VV.trainsIn('tt', 'barracks')) { assert.ok(!g.train(b, type).error, type); g.cancelTrain(b, 0); assert.ok(!g.train(b, type).error); run(g, 31); assert.equal(mine(g, type).length, 1, type); }
  const h = g.buildings.find((x) => x.owner === 0 && x.type === 'house' && x.progress >= 1); h.hp = 100; g.command([g.byId.get(men[0])], h); run(g, 60); assert.equal(h.hp, h.maxHp); free();
  assert.ok(g.train(near(g, 'barracks', 1), 'pesak').error === undefined && g.players[1].res.food === 140, 'soupeř platí dál');
});

test('bojový slon porazí každého jednotlivce, zraní víc nepřátel naráz a nevleze na věž ani do posádky', () => {
  for (const [type, d] of Object.entries(VV.UNITS)) {
    if (d.crew || type === 'slon') continue;
    const g = belt(0), a = g.addUnit('slon', 0, 36, 36), m = g.addUnit(type, 1, 37, 36); g.attack(a, m); g.attack(m, a); run(g, 40); assert.ok(a.hp > 0 && m.hp <= 0, type);
  }
  const g = belt(0), a = g.addUnit('slon', 0, 36, 36), foes = [[37, 36], [37, 37], [37, 39]].map(([x, y]) => g.addUnit('vesnican', 1, x, y)), own = g.addUnit('vesnican', 0, 37, 35.2);
  for (const u of [...foes, own]) { u.hp = u.maxHp = 500; g.setOrder(u, { type: 'guard' }); }
  g.attack(a, foes[0]); g.tick(0.05); assert.deepEqual([...foes, own].map((u) => u.hp), [480, 490, 500, 500]);
  const gun = g.addUnit('kanon', 0, 30, 36), post = g.addBuilding('lookout', 0, 30, 40, true); assert.ok(!g.canEnter(a, gun) && !g.canEnter(a, post));
  assert.ok(VV.UNITS.slon.speed < VV.UNITS.pesak.speed);
});

test('počítač umí hrát i za testovací zemi', () => {
  const g = make(3, ['tt', 'cz']); g.players[0].ai = new VV.AI(g, 0); for (let i = 0; i < 400 * 10 && g.winner === null; i++) g.tick(0.1);
  assert.ok(mine(g).length > 10);
});

const folk = (g, site) => g.units.filter((u) => u.site === site);
// Klidné místo: kněz nebo vojáci začnou pár políček od neutrálního kempu.
const visit = (type, kind = 'kemp', n = 1) => {
  const g = make(5, ['tt', 'cz']), i = g.sites.findIndex((s) => s.kind === kind), s = g.sites[i];
  const us = Array.from({ length: n }, (_, k) => { const p = g.freeSpot({ x: s.x + 5, y: s.y + 2 + k, w: 1 }, { x: s.x + 6, y: s.y + 2 + k }); return g.addUnit(type, 0, p.x, p.y); });
  return { g, i, s, us };
};

test('neutrální vesnice jsou jen v partii s testovací zemí a oba hráči jich mají blíž stejně', () => {
  assert.ok(make().players.length === 2 && !make().sites.length);
  const want = VV.NEUTRAL.kinds.reduce((n, k) => n + k.count, 0);
  for (const seed of [1, 2, 3, 7, 11, 19]) {
    const g = make(seed, ['cz', 'tt']), near = [0, 0];
    assert.equal(g.sites.length, want, `mapa ${seed}`);
    for (const s of g.sites) { const d = VV.STARTS.map((q) => Math.hypot(s.x - q.x - 2, s.y - q.y - 2)); near[d[0] < d[1] ? 0 : 1]++; assert.ok(Math.min(...d) >= VV.NEUTRAL.far); }
    assert.equal(near[0], near[1]);
    for (const u of g.units.filter((x) => g.isNeutral(x))) assert.equal(g.ground(u.x, u.y), 0);
  }
});

test('neutrální sami neútočí a nikdo neútočí sám na ně', () => {
  const { g, i, s, us } = visit('pesak', 'kemp', 3), hp = [...folk(g, i), ...us].map((u) => u.hp);
  g.move(us, s.x + 2, s.y + 3, true); run(g, 40);
  assert.deepEqual([...folk(g, i), ...us].map((u) => u.hp), hp);
  assert.ok(g.units.filter((u) => g.isNeutral(u)).every((u) => Math.hypot(u.x - u.home.x, u.y - u.home.y) < 7), 'nerozutečou se');
});

test('napadený kemp se brání celý a za jeho dobytí je kořist', () => {
  const { g, i, us } = visit('slon', 'kemp', 2), men = folk(g, i), camp = g.buildings.find((b) => b.site === i), before = { ...g.players[0].res }, stock = { ...camp.store };
  g.command(us, men[0]); let fought = 0;
  for (let k = 0; k < 90 * 20; k++) { g.tick(0.05); fought = Math.max(fought, men.filter((u) => u.order.type === 'attack').length); }
  assert.ok(fought >= 2, 'brání se i ostatní'); assert.equal(folk(g, i).length, 0);
  assert.ok(!g.byId.has(camp.id), 'vojáci sami dobyli i kemp');
  for (const k in stock) assert.equal(g.players[0].res[k], before[k] + Math.round(stock[k] * VV.LOOT.camp));
  assert.equal(g.winner, null);
});

// Podstrčí náhodu: hod pod šanci je úspěch, nad ni neúspěch.
const luck = (v, fn) => { const old = Math.random; Math.random = typeof v === 'function' ? v : () => v; try { return fn(); } finally { Math.random = old; } };

test('kněz přetáhne celou vesnici, zdraví zůstane a z vesničanů jsou normální vesničané', () => {
  const { g, i, us } = visit('knez', 'vesnice'), men = folk(g, i), town = g.buildings.find((b) => b.site === i);
  men[0].hp = 10; g.command(us, men[0]); let t = 0;
  luck(0.1, () => { while (men[0].owner && t < 60) { g.tick(0.05); t += 0.05; } });
  assert.ok(t > VV.UNITS.knez.converts.time && men[0].hp === 10, `${t} s`);
  g.command(us, town); luck(0.1, () => run(g, 90));
  assert.ok(men.every((u) => u.owner === 0 && !g.isNeutral(u)), men.map((u) => u.owner).join()); assert.equal(us[0].order.type, 'idle');
  g.gather(men[0], g.nearestResource(men[0], 'wood')); run(g, 20); assert.equal(men[0].order.type, 'gather');
  assert.equal(town.owner, 2); assert.equal(g.players[0].res.wood, 200);
});

test('kněz nepřetáhne soupeře, vojáci s ním neútočí a cvičí ho jen testovací země', () => {
  const { g, i, us } = visit('knez'), foe = g.units.find((u) => u.owner === 1), guard = g.addUnit('pesak', 0, us[0].x, us[0].y);
  g.command(us, foe); assert.equal(us[0].order.type, 'move');
  g.command([us[0], guard], folk(g, i)[0]); assert.deepEqual([us[0].order.type, guard.order.type], ['convert', 'move']);
  for (const c of LANDS) assert.ok(!VV.canBuild(c, 'church') && !VV.trainsIn(c, 'church').length, c);
  assert.ok(!VV.trainsIn('tt', 'town').includes('knez') && VV.trainsIn('tt', 'church').includes('knez'));
  const other = g.addUnit('knez', 0, us[0].x + 1, us[0].y); g.command([other], folk(g, i)[0]); assert.notEqual(other.order.target, us[0].order.target, 'dva kněží si práci rozdělí');
  g.command([us[0]], g.buildings.find((b) => b.owner === 1)); run(g, 1); assert.equal(foe.owner, 1);
});

test('bojující přestane útočit na jednotku, kterou mu kněz přetáhl', () => {
  const { g, i, us } = visit('pesak'), t = folk(g, i)[0]; g.attack(us[0], t); g.tick(0.05); g.turn(t, 0); g.tick(0.05); g.tick(0.05);
  assert.notEqual(us[0].order.target, t.id);
});

test('kostel postaví testovací země a cvičí v něm kněze', () => {
  const g = make(5, ['tt', 'cz']), s = new VV.AI(g, 0).findSpot('church', g.center(g.buildings[0]), 8, 30), r = g.order(0, { type: 'place', building: 'church', ...s, units: mine(g).map((u) => u.id) });
  assert.ok(!r.error, r.error); run(g, 25); assert.equal(r.building.progress, 1);
  assert.ok(!g.order(0, { type: 'train', id: r.building.id, unit: 'knez' }).error); run(g, 19); assert.equal(mine(g, 'knez').length, 1);
  assert.ok(g.placeError('church', s.x, s.y, 1));
});

test('pokus kněze vyjde na 20 % a po neúspěších roste riziko, že zaútočí celá vesnice', () => {
  let wins = 0; const n = 400;
  for (let i = 0, { g, i: at, us } = visit('knez', 'vesnice'), t = folk(g, at)[0], seed = VV.rng(7); i < n; i++) luck(seed, () => { // stejný pokus pořád dokola
    g.sites[at].wary = {}; g.sites[at].foes = {}; us[0].x = t.x + 1; us[0].y = t.y; us[0].hp = 35; us[0].act = 'pray'; us[0].order = { type: 'convert', target: t.id, site: at }; us[0].charge = 0.9999;
    g.updateConvert(us[0], us[0].order, 0.05); if (t.owner === 0) { wins++; t.owner = 2; t.site = at; t.def = g.unitDef(2, t.type); }
  });
  assert.ok(wins > n * 0.14 && wins < n * 0.26, `${wins} z ${n}`);
  const { g, i, us } = visit('knez', 'vesnice'), men = folk(g, i), risk = [];
  g.command(us, men[0]);
  luck(0.7, () => { for (let k = 0; k < 14; k++) { risk.push(g.risk(i, 0)); for (let w = us[0].charge, done = false; !done;) { g.tick(0.05); done = us[0].charge < w; w = us[0].charge; } } }); // 0,7 je nad největším rizikem
  assert.ok(Math.abs(risk[1] - risk[0] - VV.NEUTRAL.wary) < 1e-9 && risk.every((r, k) => !k || r >= risk[k - 1]) && risk[13] === VV.NEUTRAL.waryMax, risk.join());
  assert.ok(men.every((u) => u.order.type !== 'attack' && u.owner === 2), 'zatím klid');
  luck(0.5, () => { for (let k = 0; k < 7 * 20 && !men.some((u) => u.order.type === 'attack'); k++) g.tick(0.05); });
  assert.ok(men.every((u) => u.order.type === 'attack' && u.order.target === us[0].id), 'útočí i vesničané');
  assert.equal(g.risk(i, 0), VV.NEUTRAL.wary, 'po vzpouře začíná riziko znovu');
});

test('vzpoura po čase skončí a vesnice se vrátí domů', () => {
  const { g, i, us } = visit('knez', 'vesnice'), men = folk(g, i); us[0].hp = us[0].maxHp = 1e6; g.setOrder(us[0], { type: 'guard' });
  g.rouse(i, us[0], true); run(g, 5); assert.ok(us[0].hp < 1e6); run(g, 35); const hp = us[0].hp; run(g, 10);
  assert.equal(us[0].hp, hp); assert.ok(men.every((u) => u.order.type !== 'attack' && Math.hypot(u.x - u.home.x, u.y - u.home.y) < 7));
});
