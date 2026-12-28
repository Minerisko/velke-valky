// 3D modely přírody: stromy, keře, zlato, tráva a kameny.
(function (VV) {
  'use strict';
  const T = THREE, Geo = VV.Geo, blend = VV.blend;

  // Trojúhelník s vlastní barvou a normálou v každém vrcholu: q = [bod, normála, barva] x 3
  const tri = (g, a, b, c) => { for (const [p, n, k] of [a, b, c]) g.vertex(p[0], p[1], p[2], n[0], n[1], n[2], k, 0); };
  const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

  // Smrk: patra větví, každá větev je samostatná a k okraji se sklání. Špičky jsou světlejší.
  function spruce(seed, H, R, hue) {
    const g = new Geo(seed), r = g.rnd, dark = blend('#1d3a22', '#15301f', r()), mid = blend('#2c5a30', hue, 0.4), tip = blend('#5b8f4a', hue, 0.35);
    g.cyl(0, 0, 0, 0.075, 0.02, H * 0.92, 7, '#5d4129');
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + r(); g.rod([Math.cos(a) * 0.05, 0.06, Math.sin(a) * 0.05], [Math.cos(a) * 0.14, -0.02, Math.sin(a) * 0.14], 0.03, '#543a25', { r1: 0.012 }); }
    const layers = Math.round(H * 5.2), y0 = H * 0.17;
    for (let l = 0; l < layers; l++) {
      const t = l / (layers - 1), rad = R * (1 - t) ** 0.86 + 0.06, y = y0 + (H * 0.93 - y0) * t, n = Math.max(5, Math.round(12 - t * 6)), turn = l * 2.4 + r();
      const drop = rad * (0.5 - t * 0.12), rise = 0.12 + rad * 0.12, sun = 0.35 + t * 0.65;
      for (let k = 0; k < n; k++) {
        const a = turn + ((k + (r() - 0.5) * 0.35) / n) * Math.PI * 2, len = rad * (0.86 + r() * 0.24), half = (Math.PI / n) * 1.12, ca = Math.cos(a), sa = Math.sin(a), dy = (r() - 0.5) * 0.05;
        const at = (rr, da, h) => [Math.cos(a + da) * rr, y + dy + h, Math.sin(a + da) * rr], nm = (da, up) => unit(Math.cos(a + da), up, Math.sin(a + da));
        const cIn = blend(dark, mid, sun * 0.5), cMid = blend(mid, tip, sun * 0.35), cTip = blend(mid, tip, 0.35 + sun * 0.65);
        const top = [at(0.015, 0, rise), nm(0, 1.4), cIn], ridge = [at(len * 0.6, 0, -drop * 0.32), nm(0, 1.1), cMid], end = [at(len, 0, -drop), nm(0, 0.7), cTip];
        for (const s of [1, -1]) {
          const w1 = [at(len * 0.52, half * s, -drop * 0.55), nm(half * s * 1.7, 0.6), blend(cIn, cMid, 0.6)], w2 = [at(len * 0.8, half * 0.55 * s, -drop * 0.86), nm(half * s * 1.3, 0.6), cTip];
          if (s > 0) { tri(g, top, w1, ridge); tri(g, ridge, w1, w2); tri(g, ridge, w2, end); } else { tri(g, top, ridge, w1); tri(g, ridge, w2, w1); tri(g, ridge, end, w2); }
        }
        const under = blend(dark, '#000000', 0.35), dn = [ca * 0.4, -0.9, sa * 0.4]; // spodek větve
        tri(g, [at(0.02, 0, -drop * 0.35), dn, under], [at(len * 0.95, 0, -drop * 0.98), dn, under], [at(len * 0.52, half, -drop * 0.56), dn, under]);
        tri(g, [at(0.02, 0, -drop * 0.35), dn, under], [at(len * 0.52, -half, -drop * 0.56), dn, under], [at(len * 0.95, 0, -drop * 0.98), dn, under]);
      }
    }
    g.cyl(0, H * 0.9, 0, 0.045, 0.002, H * 0.12, 5, tip);
    return g.build();
  }

  // Listy na povrchu koruny: normála míří od středu trsu, proto koruna působí oble.
  function leaves(g, c, rx, ry, count, size, cols, light) {
    const r = g.rnd;
    for (let i = 0; i < count; i++) {
      const v = 1 - 2 * ((i + 0.5) / count), a = i * 2.39996 + r() * 0.5, s = Math.sqrt(1 - v * v); if (v < -0.75) continue;
      const n = [Math.cos(a) * s, v, Math.sin(a) * s], k = 0.92 + r() * 0.2, p = [c[0] + n[0] * rx * k, c[1] + v * ry * k, c[2] + n[2] * rx * k];
      const u = unit(-Math.sin(a) + (r() - 0.5), (r() - 0.5) * 1.2, Math.cos(a) + (r() - 0.5)), w = unit(n[1] * u[2] - n[2] * u[1] + n[0] * 0.4 + r() - 0.5, n[2] * u[0] - n[0] * u[2] + (r() - 0.6) * 1.5, n[0] * u[1] - n[1] * u[0] + n[2] * 0.4 + r() - 0.5), z = size * (0.7 + r() * 0.7);
      const h = Math.max(0, Math.min(1, (p[1] - light[0]) / light[1])), col = blend(blend(cols[0], cols[1], Math.min(1, h * 1.5 + r() * 0.25)), cols[2], Math.max(0, h * 1.3 - 0.45 + r() * 0.3) * 0.8);
      const at = (e, f) => [p[0] + (u[0] * e + w[0] * f) * z, p[1] + (u[1] * e + w[1] * f) * z, p[2] + (u[2] * e + w[2] * f) * z], q = [at(-0.5, 0), at(0, -0.6), at(0.5, 0), at(0, 0.75)], nn = unit(n[0], n[1] + 0.25, n[2]);
      const A = [q[0], nn, col], B = [q[1], nn, col], C = [q[2], nn, col], D = [q[3], nn, blend(col, '#ffffc0', 0.06)];
      tri(g, A, B, C); tri(g, A, C, D);
    }
  }
  function core(g, c, rx, ry, col) { g.ball(c[0], c[1], c[2], rx * 0.93, ry * 0.93, rx * 0.93, col, { seg: 9 }); }

  function broadleaf(seed, H, R, cols, far) {
    const g = new Geo(seed), r = g.rnd, bark = '#6b4a2e', split = H * 0.4, blobs = [[0, H * 0.74, 0, R * 0.72]];
    const n = 6; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + r() * 0.5, d = R * (0.5 + r() * 0.12); blobs.push([Math.cos(a) * d, H * (0.56 + r() * 0.12), Math.sin(a) * d, R * (0.46 + r() * 0.1)]); }
    blobs.push([(r() - 0.5) * 0.15, H * 0.9, (r() - 0.5) * 0.15, R * 0.48]);
    g.cyl(0, 0, 0, 0.095, 0.06, split, 8, bark); g.cyl(0, split, 0, 0.06, 0.03, H * 0.3, 7, bark);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + r(); g.rod([Math.cos(a) * 0.06, 0.08, Math.sin(a) * 0.06], [Math.cos(a) * 0.18, -0.02, Math.sin(a) * 0.18], 0.035, bark, { r1: 0.012 }); }
    for (const b of blobs.slice(1, 6)) g.rod([0, split * 0.85, 0], [b[0] * 0.8, b[1] - 0.05, b[2] * 0.8], 0.04, bark, { r1: 0.018 });
    const light = [H * 0.36, H * 0.64];
    for (const [x, y, z, s] of blobs) { core(g, [x, y, z], s, s * 0.82, blend(cols[0], cols[1], 0.35)); leaves(g, [x, y, z], s, s * 0.84, Math.round((far ? 62 : 150) * (s / 0.35)), far ? 0.16 : 0.105, cols, light); }
    return g.build();
  }

  function berryBush(seed) {
    const g = new Geo(seed), r = g.rnd, f = new Geo(seed + 50), cols = ['#234a22', '#3f7a34', '#7fae52'];
    const blobs = [[0, 0.24, 0, 0.3], [0.22, 0.17, 0.14, 0.21], [-0.2, 0.17, 0.16, 0.22], [0.05, 0.16, -0.24, 0.2], [-0.05, 0.15, 0.27, 0.19]];
    for (const [x, y, z, s] of blobs) { core(g, [x, y, z], s, s * 0.85, '#1d3a1c'); leaves(g, [x, y, z], s, s * 0.88, Math.round(s * 420), 0.075, cols, [0.02, 0.5]); }
    for (let i = 0; i < 34; i++) { // bobule jsou zvlášť, při sběru mizí
      const [x, y, z, s] = blobs[i % blobs.length], a = r() * 6.283, v = r() * 0.85, w = Math.sqrt(1 - v * v), k = 1.04;
      f.ball(x + Math.cos(a) * w * s * k, y + v * s * 0.9 * k, z + Math.sin(a) * w * s * k, 0.034, 0.034, 0.034, i % 4 ? '#c21f45' : '#e0476a', { seg: 6, shine: 0.9 });
    }
    return [g.build(), f.build()];
  }

  function goldRock(seed) {
    const g = new Geo(seed), r = g.rnd, stone = ['#8f8778', '#a39a88', '#7a7265'];
    const rocks = [[-0.14, 0.12, -0.08, 0.27, 0.36], [0.17, 0.1, -0.02, 0.22, 0.28], [0, 0.08, 0.2, 0.2, 0.2], [-0.27, 0.05, 0.16, 0.13, 0.12], [0.3, 0.05, 0.2, 0.11, 0.1]];
    for (const [x, y, z, s, h] of rocks) {
      const o = { rx: r() * 0.5, ry: r() * 6, rz: r() * 0.4 };
      g.rock(x, y, z, s, h, s * 0.92, stone[Math.floor(r() * 3)], { ...o, j: 0.05 });
      const n = Math.round(s * 40);
      for (let i = 0; i < n; i++) { // valouny a žíly zlata
        const a = r() * 6.283, v = r() * 0.9, w = Math.sqrt(1 - v * v) * 0.86, big = 0.028 + r() * 0.034;
        g.rock(x + Math.cos(a) * w * s, y + v * h * 0.84, z + Math.sin(a) * w * s, big, big * 0.85, big, i % 3 ? '#f2b92c' : '#ffd95e', { ry: r() * 6, rx: r() * 3, shine: 1 });
      }
    }
    for (let i = 0; i < 9; i++) { const a = r() * 6.283, d = 0.32 + r() * 0.12; g.rock(Math.cos(a) * d, 0.015, Math.sin(a) * d, 0.03, 0.025, 0.03, i % 3 ? stone[i % 3] : '#f2b92c', { ry: r() * 6, shine: i % 3 ? 0 : 1 }); }
    return g.build();
  }

  function stump() {
    const g = new Geo(3); g.cyl(0, 0, 0, 0.1, 0.075, 0.13, 8, '#5d4129'); g.cyl(0, 0.125, 0, 0.072, 0.072, 0.012, 10, '#d2a76c'); g.cyl(0, 0.13, 0, 0.035, 0.035, 0.01, 9, '#b98a50');
    for (let i = 0; i < 5; i++) { const a = i * 1.257; g.rod([Math.cos(a) * 0.05, 0.06, Math.sin(a) * 0.05], [Math.cos(a) * 0.17, -0.02, Math.sin(a) * 0.17], 0.03, '#543a25', { r1: 0.012 }); }
    return g.build();
  }
  function tuft(seed) { // trs trávy; barvu dostane podle půdy
    const g = new Geo(seed), r = g.rnd;
    for (let i = 0; i < 7; i++) {
      const a = r() * 6.283, d = r() * 0.07, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.07 + r() * 0.08, l = 0.03 + r() * 0.04, w = 0.011, b = r() * 6.283, up = [0, 1, 0];
      tri(g, [[x - Math.cos(b) * w, 0, z - Math.sin(b) * w], up, [0.72, 0.72, 0.72]], [[x + Math.cos(b) * w, 0, z + Math.sin(b) * w], up, [0.72, 0.72, 0.72]], [[x + Math.cos(a) * l, h, z + Math.sin(a) * l], up, [1.5, 1.5, 1.25]]);
    }
    return g.build();
  }
  function flower(seed, color) {
    const g = new Geo(seed), r = g.rnd;
    for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * 0.34, z = (r() - 0.5) * 0.34, h = 0.06 + r() * 0.05; g.rod([x, 0, z], [x, h, z], 0.005, '#4d7a32', { seg: 3 }); g.cyl(x, h, z, 0.028, 0.02, 0.01, 6, color); g.ball(x, h + 0.012, z, 0.01, 0.008, 0.01, '#f3cf4a', { seg: 5 }); }
    return g.build();
  }
  function pebbles(seed) { const g = new Geo(seed), r = g.rnd; for (let i = 0; i < 4; i++) { const s = 0.03 + r() * 0.055; g.rock((r() - 0.5) * 0.3, s * 0.3, (r() - 0.5) * 0.3, s * 1.2, s * 0.8, s, '#a09a8a', { ry: r() * 6, j: 0.1 }); } return g.build(); }

  let models = null;
  // Druhy: wood[varianta 0-5], food[keř, bobule], gold[...], a drobnosti v krajině
  VV.natureModels = function () {
    if (models) return models;
    const G = [['#264a1e', '#4d8232', '#93b955'], ['#2b4a1c', '#5f8a30', '#aebf56'], ['#223f1f', '#3f7634', '#7fae4e']];
    models = {
      wood: [spruce(11, 2.15, 0.6, '#2f6b46'), broadleaf(12, 1.75, 0.62, G[0]), spruce(13, 2.5, 0.64, '#3a6a3a'), broadleaf(14, 1.95, 0.6, G[1]), spruce(15, 1.8, 0.56, '#2a6350'), broadleaf(16, 1.6, 0.66, G[2])],
      far: { 1: broadleaf(12, 1.75, 0.62, G[0], true), 3: broadleaf(14, 1.95, 0.6, G[1], true), 5: broadleaf(16, 1.6, 0.66, G[2], true) }, // úspornější koruny pro oddálený pohled
      food: [21, 22].map(berryBush), gold: [31, 32, 33].map(goldRock), stump: stump(),
      tufts: [41, 42, 43].map(tuft), flowers: [flower(51, '#f4eed8'), flower(52, '#e6c94e'), flower(53, '#cf6a70')], pebbles: [pebbles(61), pebbles(62)],
    };
    return models;
  };
})(globalThis.VV = globalThis.VV || {});
