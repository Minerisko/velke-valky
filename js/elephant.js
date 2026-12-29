// 3D model bojového slona: zvíře s věžičkou, na krku vůdce, ve věžičce dva kopiníci.
// Rozměry v bodech jako u postav: x = dopředu, y = vzhůru, z = vpravo.
(function (VV) {
  'use strict';
  const T = THREE, blend = VV.blend, GOLD = '#efb93c', STEEL = '#c3cbd1', WOOD = '#8a5f34', DARK = '#5b3d24', LEATHER = '#5a3c25', SKIN = '#8b857e', SHADE = '#6f6963', PINK = '#b89388', IVORY = '#f3ead2';
  // Kosti; chobot má čtyři články, nohy (přední P a L, zadní P a L) po dvou
  const P = { body: 0, head: 1, trunk: 2, earR: 6, earL: 7, tail: 8, legs: 9, guide: 17, menF: 18, menB: 19, armF: 20, armB: 21 }, BONES = 22;
  const TOP = 27, HIP = 21, SHIN = 10.5, LINK = 6.4, LEGS = [[11, 5.6], [11, -5.6], [-11, 5.6], [-11, -5.6]], NECK = [15.5, 4, 0], MEN = [[2.2, 13.6, 0], [-5.4, 13.6, 0]];

  function body(g, team) {
    const cloth = blend(team.color, '#5a4030', 0.12), fold = blend(cloth, '#000000', 0.2);
    g.with(new T.Matrix4().makeScale(1, 1, 0.9), () => g.in(0, 0, 0, 0, () => g.lathe(0, 0, 0, [[0.1, -20], [4.6, -19], [8.6, -15.6], [10.8, -10], [11.4, -3], [11.2, 4], [10.4, 10], [8.4, 15], [4.6, 18], [0.1, 18.8]], 18, SKIN), 0, -Math.PI / 2));
    for (const s of [-1, 1]) { g.ball(-11, -2.4, 4.8 * s, 6.6, 8, 4.8, SKIN, { seg: 9 }); g.ball(11, -2.2, 4.8 * s, 6, 8, 4.6, SKIN, { seg: 9 }); }
    // Čabraka přes hřbet: pruhy látky se zlatým lemem a třásněmi
    const drape = (x0, x1, r, low, color) => { for (let i = 0; i < 11; i++) { const a = -low + ((i + 0.5) * 2 * low) / 11; g.box((x0 + x1) / 2, Math.cos(a) * r, Math.sin(a) * r * 0.92, x1 - x0, 0.6, ((2 * low) / 11) * r * 1.03, color, { skip: '', rx: a }); } };
    drape(-12.5, 9.5, 11.9, 1.5, cloth); drape(-13.3, -12.3, 12, 1.52, GOLD); drape(9.2, 10.2, 11.9, 1.52, GOLD);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 9; i++) { g.box(-11.2 + i * 2.44, -3.4, 11.6 * s, 2.46, 8.6, 0.7, i % 2 ? fold : cloth, { skip: '' }); g.rod([-11.2 + i * 2.44, -8.4, 11.6 * s], [-11.2 + i * 2.44, -10.6, 11.6 * s], 0.7, i % 2 ? IVORY : GOLD, { r1: 0.35 }); }
      g.box(-1.4, -7.6, 11.75 * s, 22.4, 1.1, 0.7, GOLD, { skip: '' }); g.box(-1.4, 0.6, 11.8 * s, 22.4, 0.7, 0.6, GOLD, { skip: '' });
      g.cyl(-1.4, -3.5, s > 0 ? 12 : -12.5, 2.6, 2.6, 0.5, 14, GOLD, { rx: Math.PI / 2, shine: 0.8 }); g.cyl(-1.4, -3.5, s > 0 ? 12.3 : -12.8, 1.6, 1.6, 0.5, 10, team.light, { rx: Math.PI / 2 });
    }
    // Popruhy a věžička s cimbuřím a štíty
    for (const x of [-8.6, 5.4]) g.with(new T.Matrix4().makeScale(1, 1, 0.93), () => g.ring(x, 0, 0, 12.4, 0.5, LEATHER, { ry: Math.PI / 2, seg: 20 }));
    g.box(-1.6, 12.3, 0, 19, 2.2, 14.6, LEATHER, { skip: '' }); g.box(-1.6, 13.8, 0, 17.6, 1, 13.6, DARK, { skip: '' });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) g.box(-1.6, 15.6 + i * 2.7, 6.4 * s, 17, 2.55, 0.8, WOOD, { skip: '', j: 0.14 });
      for (let i = 0; i < 3; i++) g.box(-1.6 + 8.2 * s, 15.6 + i * 2.7, 0, 0.8, 2.55, 12.4, WOOD, { skip: '', j: 0.14 });
      g.box(-1.6, 22.7, 6.4 * s, 17.8, 0.8, 1.3, GOLD, { skip: '' }); g.box(-1.6 + 8.2 * s, 22.7, 0, 1.3, 0.8, 13.6, GOLD, { skip: '' });
      for (const x of [-7.4, -1.6, 4.2]) g.box(x, 24, 6.4 * s, 2.8, 2, 0.8, WOOD, { skip: '', j: 0.1 });
      for (const z of [-3.6, 3.6]) g.box(-1.6 + 8.2 * s, 24, z, 0.8, 2, 2.8, WOOD, { skip: '', j: 0.1 });
      for (const x of [-9.8, 6.6]) { g.box(x, 19.4, 6.4 * s, 1.5, 12.4, 1.5, DARK, { skip: '' }); g.ball(x, 26.2, 6.4 * s, 1.1, 1.1, 1.1, GOLD, { shine: 1, seg: 7 }); }
      for (const x of [-5.6, 2.4]) { g.cyl(x, 18.6, s > 0 ? 6.8 : -7.4, 2.9, 2.9, 0.6, 14, team.color, { rx: Math.PI / 2 }); g.ring(x, 18.6, 7.3 * s, 2.8, 0.35, GOLD, { shine: 0.8 }); g.ball(x, 18.6, 7.4 * s, 0.9, 0.9, 0.7, GOLD, { shine: 1, seg: 7 }); }
    }
    // Praporec na zadním rohu věžičky
    g.rod([-9.8, 20, -6.4], [-9.8, 42, -6.4], 0.45, WOOD); g.ball(-9.8, 42.6, -6.4, 0.9, 0.9, 0.9, GOLD, { shine: 1, seg: 7 });
    g.plate([[-9.9, 41.4], [-20.4, 40.4], [-17.4, 37.4], [-20.4, 34.4], [-9.9, 33.4]], -6.6, -6.2, team.color); g.plate([[-9.9, 38.2], [-18, 38], [-18, 36.8], [-9.9, 36.6]], -6.75, -6.05, GOLD);
  }
  function head(g, team) { // počátek v zátylku
    g.rod([-5, -1.4, 0], [4, 1, 0], 8.2, SKIN, { r1: 7.2, seg: 14 });
    g.ball(5.4, 1.4, 0, 7.4, 8.2, 6.7, SKIN, { seg: 12 }); for (const s of [-1, 1]) g.ball(5, 6.6, 2.5 * s, 4.4, 3.8, 3.5, SKIN, { seg: 10 });
    g.ball(9.8, -3.2, 0, 4.6, 5.4, 4.6, SKIN, { seg: 11 }); g.ball(6, -7.4, 0, 4.4, 2.8, 3, SHADE, { seg: 9 });
    for (const s of [-1, 1]) {
      g.ball(9.4, 1.4, 5.3 * s, 1.2, 1, 0.8, SHADE, { seg: 8 }); g.ball(9.9, 1.4, 5.7 * s, 0.7, 0.75, 0.55, '#140d09', { seg: 7, shine: 1 });
      // Kel: tři díly do oblouku, zlaté obruče a ocelová špička
      const pts = [[8.6, -5.6, 3.6], [14.4, -9.6, 5.4], [20.6, -10.4, 6], [26, -7.6, 5.4]].map(([x, y, z]) => [x, y, z * s]), r = [1.7, 1.45, 1.1, 0.1];
      for (let i = 0; i < 3; i++) g.rod(pts[i], pts[i + 1], r[i], i > 1 ? STEEL : IVORY, { r1: r[i + 1], seg: 9, shine: i > 1 ? 1 : 0.4 });
      for (const i of [1, 2]) g.ball(...pts[i], r[i] * 1.25, r[i] * 1.25, r[i] * 1.25, GOLD, { shine: 0.9, seg: 8 });
    }
    // Čelenka: látka přes temeno, zlatý plát a drahokam
    for (let i = 0; i < 5; i++) { const a = -0.5 + i * 0.36; g.in(5.2, 2.2, 0, 0, () => g.box(0, 8.5, 0, 3.2, 0.7, 7.6 - i * 0.9, i % 2 ? team.color : blend(team.color, '#000000', 0.15), { skip: '' }), 0, -a); }
    g.ball(12, 3.6, 0, 1.3, 3.6, 2.7, GOLD, { shine: 0.9, seg: 10 }); g.ball(13.1, 4, 0, 0.7, 1.3, 1.1, team.light, { shine: 1, seg: 8 });
    for (const s of [-1, 1]) g.rod([11.6, 5, 2.4 * s], [6.6, 4.4, 6.9 * s], 0.45, GOLD, { shine: 0.8 });
  }
  function trunk(g, i) { // článek visí dolů, délka LINK
    const r = [3.5, 2.75, 2.15, 1.65, 1.2]; g.rod([0, 0, 0], [0, -LINK, 0], r[i], i % 2 ? SKIN : blend(SKIN, SHADE, 0.35), { r1: r[i + 1], seg: 10 }); g.ball(0, 0, 0, r[i] * 1.02, r[i] * 1.02, r[i] * 1.02, SKIN, { seg: 9 });
    for (const k of [0.35, 0.75]) g.ring(0, -LINK * k, 0, r[i] + (r[i + 1] - r[i]) * k, 0.28, SHADE, { rx: Math.PI / 2, seg: 10 });
    if (!i) g.ring(0, -2.2, 0, 3.3, 0.6, GOLD, { rx: Math.PI / 2, shine: 0.8 }); if (i === 3) g.ball(0.3, -LINK, 0, 1.5, 0.9, 1.3, PINK, { seg: 8 });
  }
  function ear(g, s) { // závěs u hlavy, boltec míří dozadu
    const o = [[0.6, 5], [-4, 7.4], [-8.6, 6.4], [-11, 2], [-10.4, -3.6], [-7, -8.8], [-3.4, -11], [-1.4, -6.6], [0.6, -3]].reverse();
    g.plate(o, -0.45, 0.45, SKIN); g.plate(o.map(([x, y]) => [x * 0.8 - 0.7, y * 0.8 - 0.2]), s > 0 ? -0.6 : 0.3, s > 0 ? -0.3 : 0.6, PINK);
    g.ring(-3.2, -10.8, 0, 1, 0.3, GOLD, { shine: 1 });
  }
  function leg(g, i) {
    const front = i < 2; g.ball(0, 0, 0, front ? 4.9 : 5.5, 5.6, 4.6, SKIN, { seg: 8 }); g.cyl(0, -(HIP - SHIN), 0, 3.7, front ? 4.7 : 5.3, HIP - SHIN, 11, SKIN);
  }
  function shin(g) {
    g.ball(0, 0, 0, 3.8, 3.8, 3.8, SKIN, { seg: 7 }); g.cyl(0, -SHIN, 0, 4.1, 3.6, SHIN, 12, SKIN); g.cyl(0, -SHIN, 0, 4.4, 4.1, 1.6, 12, SHADE); g.ring(0, -6.4, 0, 3.9, 0.55, GOLD, { rx: Math.PI / 2, shine: 0.8 });
    for (const z of [-2.2, 0, 2.2]) g.ball(3.7 - Math.abs(z) * 0.35, -SHIN + 0.8, z, 0.9, 0.9, 1, '#d8cdb8', { seg: 6 });
  }
  // Trup s hlavou v kuželové přilbě, počátek u pasu
  function man(g, team, coat) {
    g.with(new T.Matrix4().makeScale(1, 1, 1.4), () => g.lathe(0, 0, 0, [[2.7, -1], [2.8, 1.6], [3.1, 4.4], [2.9, 6.6], [1.4, 8.4], [0.1, 8.8]], 12, coat)); g.ring(0, 0.6, 0, 3, 0.6, GOLD, { rx: Math.PI / 2 });
    for (const y of [2.4, 4.2, 6]) g.box(3.1, y, 0, 0.35, 0.5, 3.4, GOLD, { skip: '' });
    g.ball(0.3, 12.4, 0, 3, 3.4, 2.9, '#c98f5d', { seg: 11 }); g.ball(1.6, 10.6, 0, 1.8, 1.6, 2, '#2b1c15', { seg: 8 }); for (const s of [-1, 1]) g.ball(3, 12.9, 1.1 * s, 0.4, 0.5, 0.4, '#22150e', { seg: 5 });
    g.lathe(0, 13.4, 0, [[3.5, 0], [3.4, 1.2], [2.4, 3.2], [0.8, 5], [0, 7]], 12, STEEL, { shine: 1 }); g.ring(0, 13.8, 0, 3.3, 0.7, team.color, { rx: Math.PI / 2 });
  }
  const arm = (g, a, b, c, coat) => { g.rod(a, b, 1.35, coat, { r1: 1.2, seg: 7 }); g.rod(b, c, 1.2, coat, { r1: 0.95, seg: 7 }); g.ball(...c, 1.15, 1.15, 1.15, '#c98f5d', { seg: 7 }); };
  function guide(g, team) { // vůdce sedí obkročmo na krku a drží bodec
    man(g, team, IVORY);
    for (const s of [-1, 1]) { g.rod([0, -0.4, 2.4 * s], [3.8, -1.6, 6.4 * s], 1.9, '#b7382c', { r1: 1.5, seg: 7 }); g.rod([3.8, -1.6, 6.4 * s], [2, -5.8, 7 * s], 1.4, '#b7382c', { r1: 1.1, seg: 7 }); g.ball(2.7, -6.2, 7 * s, 2, 0.9, 1, LEATHER, { seg: 7 }); }
    arm(g, [0, 7, 4], [2, 3, 5.6], [6, 4.4, 4.6], IVORY); arm(g, [0, 7, -4], [2, 3, -5.2], [6, 2.4, -3], IVORY);
    g.rod([4, 1.6, 4.6], [9.4, 9, 4.6], 0.4, WOOD); g.rod([9.4, 9, 4.6], [11, 8, 4.6], 0.4, STEEL, { r1: 0.1, shine: 1 });
  }
  function spearman(g, team) { man(g, team, blend(team.color, '#6b6257', 0.25)); arm(g, [0, 7, -4], [2, 3.6, -5], [5, 5.6, -3.4], blend(team.color, '#6b6257', 0.25)); }
  function spear(g, team) { // rameno s kopím, počátek v rameni
    arm(g, [0, 0, 0], [-1.6, -3.4, 1.4], [2.6, -2.6, 2], blend(team.color, '#6b6257', 0.25));
    g.rod([-10, -1.4, 2], [21, -4.6, 2], 0.45, WOOD); g.rod([21, -4.6, 2], [26, -5.1, 2], 1, STEEL, { r1: 0.05, seg: 4, shine: 1 }); g.ball(20.6, -4.6, 2, 1, 1, 1, team.color, { seg: 6 });
  }

  const ez = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k, L = new T.Matrix4();
  const REST = [0.42, 0.16, 0.06, 0.55], UP = [1.7, 2.15, 2.55, 2.9], HIT = [0.95, 0.6, 0.45, 0.8]; // úhly článků chobotu od svislice
  // Útok: vzepne se, zvedne chobot a dupne; dopad je v čase 0.68 jako u ostatních
  function pose(m, s) {
    const ph = s.t * Math.PI * 2, walk = s.act === 'walk', hit = s.act === 'attack', power = !hit ? 1 : s.t < 0.5 ? 1 - ez(s.t / 0.5) : s.t < 0.68 ? ((s.t - 0.5) / 0.18) ** 2 : 1, up = 1 - power;
    const slam = hit && s.t >= 0.68 ? Math.exp(-(s.t - 0.68) * 9) : 0, sway = walk ? Math.sin(ph) * 0.035 : 0, bob = walk ? Math.sin(ph * 2) * 0.5 - 0.6 : Math.sin(ph) * 0.15;
    // Trup se zvedá kolem zadních kyčlí
    const B = m[P.body], back = LEGS[2][0]; B.makeTranslation(back, HIP + bob, 0).multiply(L.makeRotationZ(up * 0.3 + (walk ? Math.sin(ph * 2 + 1) * 0.012 : 0))).multiply(L.makeRotationX(sway)).multiply(L.makeTranslation(-back, TOP - HIP, 0));
    const on = (k, x, y, z, rz = 0, ry = 0) => { m[k].makeRotationY(ry).multiply(L.makeRotationZ(rz)); m[k].setPosition(x, y, z); return m[k]; };
    on(P.head, ...NECK, up * 0.3 - slam * 0.22 + (walk ? Math.sin(ph * 2 + 2) * 0.05 : Math.sin(ph) * 0.03)).premultiply(B);
    // Chobot: úhly článků jsou proti světu, proto se počítá jen poloha závěsu
    const root = new T.Vector3(13.2, -5.4, 0).applyMatrix4(m[P.head]), q = [root.x, root.y, root.z], a = REST.map((v, i) => (hit ? mix(mix(v, HIT[i], power), UP[i], up) : v + Math.sin(ph + i * 0.7) * (walk ? 0.12 : 0.07)));
    const side = hit ? 0 : Math.sin(ph + 1) * 0.12;
    a.forEach((v, i) => { on(P.trunk + i, ...q, v); q[0] += Math.sin(v) * LINK; q[1] -= Math.cos(v) * LINK; m[P.trunk + i].elements[14] = q[2] + side * i * 2; });
    const flap = hit ? 0.45 + up * 0.75 : 0.52 + Math.sin(ph * (walk ? 1 : 2)) * 0.16;
    on(P.earR, 3.4, 2.4, 6.7, 0, flap).premultiply(m[P.head]); on(P.earL, 3.4, 2.4, -6.7, 0, -flap).premultiply(m[P.head]);
    on(P.tail, -19.4, 3, 0, -0.18 + (walk ? Math.sin(ph) * 0.12 : 0), 0).multiply(L.makeRotationX(Math.sin(ph) * 0.22)).premultiply(B);
    LEGS.forEach(([x, z], i) => {
      const front = i < 2, p = ph + [0.25, 0.75, 0, 0.5][i] * -2 * Math.PI, h = new T.Vector3(x, HIP - TOP, z).applyMatrix4(B); // chodí mimochodem: noha za nohou
      const th = walk ? Math.cos(p) * 0.4 : hit && front ? up * (i ? 0.75 : 1.05) : 0, flex = walk ? Math.max(0, -Math.sin(p)) * 0.5 : hit && front ? up * (i ? 1.3 : 1.6) : 0, k = P.legs + i * 2;
      // Kyčel se zvedne jen tolik, aby stojící noha dosáhla na zem
      const reach = HIP - SHIN, y = hit && front ? h.y : Math.cos(th) * reach + Math.cos(th - flex) * SHIN + (walk ? Math.max(0, -Math.sin(p)) * 1.2 : 0);
      on(k, h.x, y, h.z, th); on(k + 1, h.x + Math.sin(th) * reach, y - Math.cos(th) * reach, h.z, th - flex);
    });
    on(P.guide, 11.6, 12, 0, -up * 0.2 + (walk ? Math.sin(ph * 2) * 0.03 : 0)).premultiply(B);
    MEN.forEach(([x, y, z], i) => {
      const lean = -up * 0.18 + (walk ? Math.sin(ph * 2 + i) * 0.03 : 0), stab = hit ? (Math.sin(ph * 2 + i * 2.4) + 1) * 2.4 : 0, k = i ? P.menB : P.menF, r = i ? P.armB : P.armF;
      on(k, x, y + 5.4, z, lean).premultiply(B); on(r, stab, 7.2, i ? -4 : 4, hit ? -0.42 : 0.95 - i * 0.25, i ? 0.12 : -0.12).premultiply(m[k]);
    });
  }

  VV.elephant = {
    BONES, SIZE: 1, pose,
    model(country) {
      const g = new VV.Geo(37), team = VV.COUNTRIES[country], at = (k, draw) => { g.at = k; draw(); };
      g.skinned = true;
      at(P.body, () => body(g, team)); at(P.head, () => head(g, team)); for (let i = 0; i < 4; i++) { at(P.trunk + i, () => trunk(g, i)); at(P.legs + i * 2, () => leg(g, i)); at(P.legs + i * 2 + 1, () => shin(g)); }
      at(P.earR, () => ear(g, 1)); at(P.earL, () => ear(g, -1)); at(P.tail, () => { g.rod([0, 0, 0], [-1.6, -13, 0], 1.1, SKIN, { r1: 0.5, seg: 7 }); g.ball(-1.7, -14.4, 0, 0.9, 2.2, 0.9, '#2f2a27', { seg: 7 }); });
      at(P.guide, () => guide(g, team)); for (const k of [P.menF, P.menB]) at(k, () => spearman(g, team)); for (const k of [P.armF, P.armB]) at(k, () => spear(g, team));
      return g.build();
    },
  };
})(globalThis.VV = globalThis.VV || {});
