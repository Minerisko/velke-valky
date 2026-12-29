'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
globalThis.THREE = new Function(fs.readFileSync(path.join(__dirname, '../js/vendor/three.min.js'), 'utf8') + '\nreturn THREE;')();
for (const f of ['data', 'map', 'gfx', 'buildings', 'towns', 'nature', 'trebuchet', 'elephant', 'people', 'skills']) require('../js/' + f + '.js');
const VV = globalThis.VV;

function check(geo, name, max) {
  for (const [k, a] of Object.entries(geo.attributes)) assert.ok(a.array.every(Number.isFinite), `${name}: ${k} obsahuje neplatné číslo`);
  const n = geo.attributes.position.count / 3;
  assert.ok(n > 10 && n < max, `${name}: ${n} trojúhelníků`);
}

test('modely všech budov jsou platné, stojí na zemi a drží se svého půdorysu', () => {
  for (const type in VV.BUILDINGS) for (const country in VV.COUNTRIES) for (const level of VV.BUILDINGS[type].upgrade ? [undefined, 2] : [undefined]) {
    const m = VV.buildingModel(type, country, level), b = m.geo.boundingBox, w = VV.BUILDINGS[type].size;
    check(m.geo, type + country, 50000);
    assert.ok(b.min.y > -0.1 && b.min.y < 0.05 && b.min.x > -0.2 && b.min.z > -0.2 && b.max.x < w + 0.2 && b.max.z < w + 0.2, type + country);
    assert.equal(m.flags.length, type === 'wall' || type === 'trebuchet' ? 0 : level > 1 ? 3 : 1);
  }
});

test('hradby a brána mají platný model pro každé napojení na sousedy', () => {
  for (const country in VV.COUNTRIES) {
    const variants = new Set();
    for (let m = 0; m < 256; m++) variants.add(VV.barrierVariant('wall', (x, y) => !!(m >> [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].findIndex((d) => d[0] === x && d[1] === y) & 1)));
    for (const [type, list] of [['wall', [...variants]], ['gate', [0, 1, 2, 3]]]) for (const v of list) {
      const { geo } = VV.buildingModel(type, country, v), b = geo.boundingBox;
      check(geo, type + country + v, 20000);
      assert.ok(b.min.x > -0.3 && b.min.z > -0.3 && b.max.x < 1.3 && b.max.z < 1.3, `${type} ${country} ${v} ${JSON.stringify(b)}`);
    }
  }
  check(VV.gateBars(), 'mříž', 2000);
});

test('koruna každého stromu navazuje na kmen', () => {
  const { wood } = VV.natureModels();
  assert.equal(wood.length, 6);
  wood.forEach((g, i) => {
    check(g, 'strom ' + i, 6000);
    // Ve sloupci kolem osy nesmí být svislá mezera
    const p = g.attributes.position.array, spans = [];
    for (let k = 0; k < p.length; k += 9) { const ys = [p[k + 1], p[k + 4], p[k + 7]]; if ([0, 3, 6].some((o) => Math.hypot(p[k + o], p[k + o + 2]) < 0.25)) spans.push([Math.min(...ys), Math.max(...ys)]); }
    spans.sort((a, b) => a[0] - b[0]);
    let top = spans[0][1]; for (const [a, b] of spans) { assert.ok(a <= top + 0.02, `strom ${i}: mezera ve výšce ${top}`); top = Math.max(top, b); }
  });
});

test('každé vylepšení má platnou ikonu, která se vejde do obrázku', () => {
  for (const country in VV.COUNTRIES) for (const id in VV.SKILLS) {
    const g = VV.skillModel(id, country), b = g.boundingBox;
    check(g, id, 9000);
    assert.ok(Math.min(b.min.x, b.min.y) > -0.56 && Math.max(b.max.x, b.max.y) < 0.56, id + JSON.stringify(b));
  }
});

test('postavy mají platný model i kostru při všech činnostech', () => {
  for (const country in VV.COUNTRIES) for (const type in VV.UNITS) for (let look = 0; look < (type === 'vesnican' ? 4 : 1); look++) {
    const f = new VV.Figure(type, country, look), loads = type === 'vesnican' ? ['', 'wood', 'gold', 'food'] : ['']; check(f.body.geometry, type + country, type === 'slon' ? 14000 : 9000);
    for (const act of ['stand', 'walk', 'attack', 'work', 'build']) for (const tool of loads) for (const cargo of loads) for (let t = 0; t < 1; t += 0.17) {
      f.pose({ act, t, time: t * 3, tool, cargo, reload: 2 });
      for (const m of f.m) assert.ok(m.elements.every(Number.isFinite), `${type} ${act} ${tool} ${cargo}`);
    }
  }
});
