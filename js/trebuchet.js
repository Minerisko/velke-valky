// 3D model trebuchetu: stejné díly tvoří staveniště (budova) i pojízdný stroj s kostrou.
// Rozměry v bodech jako u postav: x = dopředu, y = vzhůru, z = vpravo.
(function (VV) {
  'use strict';
  const T = THREE, SIZE = 1.25, SCALE = SIZE / 37, /* SIZE = o kolik je stroj větší než měřítko postav */ GOLD = '#efb93c', WOOD = '#8a5f34', DARK = '#5b3d24', PLANK = '#9a6d3f', IRON = '#6f777c', ROPE = '#d9c79c';
  const TOP = { x: 2, y: 31 }, LONG = 34, SHORT = 11, WINCH = [-16, 9], HOOK = 26; // čep ramene, délky ramene, rumpál a kde je na rameni uvázané lano
  const R = 4.8, WHEELS = [[12, 10.6], [12, -10.6], [-13, 10.6], [-13, -10.6]];
  const LOADED = 0.83, REST = -1.5; // sklon ramene: stažené dolů a po výstřelu
  const PART = { frame: 0, wheel: 1, arm: 5, weight: 6, sling: 7, stone: 8, rope: 9 }, BONES = 10;

  function frame(g, country) {
    const team = VV.COUNTRIES[country];
    for (const s of [-1, 1]) {
      const z = 7 * s;
      g.box(-1.5, R + 1, z, 38, 2.4, 2.2, DARK, { skip: '', j: 0.1 });
      g.rod([-10, R + 1, z], [TOP.x, TOP.y + 1, z * 0.92], 1.25, WOOD, { seg: 7 }); g.rod([14, R + 1, z], [TOP.x, TOP.y + 1, z * 0.92], 1.25, WOOD, { seg: 7 });
      g.rod([-5.8, 15, z * 0.97], [9.8, 15, z * 0.97], 0.85, WOOD, { seg: 6 });
      g.rod([TOP.x, R + 1, 10.4 * s], [TOP.x, 21, z * 0.95], 0.75, DARK, { seg: 6 }); // šikmá vzpěra do strany
      g.box(TOP.x, TOP.y, z * 0.92, 4, 3.4, 2, IRON, { skip: '', shine: 0.5 });
      g.box(WINCH[0], 7.6, 5.4 * s, 2.4, 5.4, 1.4, DARK, { skip: '' });
      // Praporek v barvě země
      g.rod([TOP.x, TOP.y + 1, z * 0.92], [TOP.x, TOP.y + 11, z * 0.92], 0.4, WOOD); g.plate([[TOP.x, TOP.y + 11], [TOP.x - 8, TOP.y + 8.6], [TOP.x, TOP.y + 6.2]].reverse(), z * 0.92 - 0.2, z * 0.92 + 0.2, team.color);
    }
    for (const x of [-19, -8, 6, 16]) g.box(x, R + 1, 0, 2.2, 2, 15, DARK, { skip: '', j: 0.1 });
    for (const x of [12, -13]) g.cyl(x, R, -11.4, 0.8, 0.8, 22.8, 8, DARK, { rx: Math.PI / 2 });
    g.cyl(TOP.x, TOP.y, -8, 0.95, 0.95, 16, 10, IRON, { rx: Math.PI / 2, shine: 0.6 });
    // Žlab, ve kterém leží prak s kamenem, a rumpál s klikami
    g.box(-9.5, 3.2, 0, 24, 0.7, 5.4, PLANK, { skip: '', j: 0.12 });
    g.cyl(WINCH[0], WINCH[1], -7.4, 1.3, 1.3, 14.8, 10, WOOD, { rx: Math.PI / 2 }); g.cyl(WINCH[0], WINCH[1], -2, 1.75, 1.75, 4, 10, ROPE, { rx: Math.PI / 2 });
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) g.box(WINCH[0], WINCH[1], 7.2 * s, 0.7, 8.4, 0.7, WOOD, { skip: '', rz: (i * Math.PI) / 2 + 0.4 });
    for (const [x, z] of [[9, 4], [11.6, 2.2], [9.4, 0]]) g.rock(x, 8.4, z, 1.9, 1.7, 1.9, '#9b9486', { d: 1 }); // kameny do zásoby
  }
  function wheel(g) {
    g.ring(0, 0, 0, R - 0.7, 0.85, DARK, { seg: 18 }); g.ring(0, 0, 0, R - 0.1, 0.35, IRON, { seg: 18, shine: 0.7 });
    for (let k = 0; k < 3; k++) g.box(0, 0, 0, 0.9, R * 2 - 1.4, 0.8, WOOD, { skip: '', rz: (k * Math.PI) / 3 });
    g.cyl(0, 0, -1.4, 1.3, 1.3, 2.8, 9, DARK, { rx: Math.PI / 2 });
  }
  function arm(g) {
    g.rod([SHORT + 1, 0, 0], [-6, 0, 0], 1.9, WOOD, { seg: 8 }); g.rod([-6, 0, 0], [-LONG, 0, 0], 1.7, PLANK, { r1: 0.8, seg: 8 });
    for (const x of [6, 0, -5, -12, -19, -HOOK]) g.cyl(x, 0, 0, 2.05 - Math.max(0, -x) * 0.028, 2.05 - Math.max(0, -x) * 0.028, 1.3, 9, x === -HOOK ? IRON : ROPE, { rz: Math.PI / 2 });
  }
  function weight(g, country) { // bedna s kamením visí pod krátkým koncem ramene
    const team = VV.COUNTRIES[country];
    for (const s of [-1, 1]) g.rod([0, 0, 2.6 * s], [0, -4.4, 3.6 * s], 0.6, IRON, { shine: 0.6 });
    g.cyl(0, 0, -3, 0.8, 0.8, 6, 8, IRON, { rx: Math.PI / 2, shine: 0.6 });
    g.box(0, -8, 0, 9, 8, 9, team.color, { skip: '', taper: 1.12 });
    for (const y of [-5, -11]) g.box(0, y, 0, 9.9, 1.1, 9.9, DARK, { skip: '' });
    for (const [x, z] of [[-2.2, -2], [2, 1.8], [-1.6, 2.4], [2.4, -2.2], [0, 0]]) g.rock(x, -4, z, 2, 1.5, 2, '#8f887a');
    for (const s of [-1, 1]) { const k = (pts) => (s > 0 ? pts : pts.map(([x, y]) => [-x, y]).reverse()); g.plate(k([[-2, -6], [-1.7, -7.6], [-0.4, -8.6], [-0.4, -9.4], [-1.5, -10], [1.5, -10], [0.4, -9.4], [0.4, -8.6], [1.7, -7.6], [2, -6]]), s > 0 ? 4.8 : -5.1, s > 0 ? 5.1 : -4.8, GOLD, { shine: 0.7 }); }
  }
  function sling(g) { for (const s of [-1, 1]) g.rod([0, 0, 0.3 * s], [0, -8, 1.7 * s], 0.28, ROPE, { seg: 4 }); g.box(0, -9, 0, 3, 0.6, 3.6, '#5a3c25', { skip: '' }); }
  const stone = (g) => g.rock(0, -7.2, 0, 2.3, 2.3, 2.3, '#a39c8d', { d: 1 });
  const rope = (g) => g.rod([0, 0, 0], [0, 1, 0], 0.35, ROPE, { seg: 4 }); // délka 1, natahuje se

  const ez = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k;
  // s.charge = nabití 0..1, s.since = sekundy od výstřelu
  function pose(m, s) {
    const since = s.since >= 0 ? s.since : 99, wound = ez(s.charge === undefined ? 1 : s.charge), swing = since < VV.HURL, bob = s.act === 'walk' ? Math.sin((s.roll || 0) * 9) * 0.25 : 0;
    let a, hang, sw = 0;
    if (swing) { const k = (since / VV.HURL) ** 2; a = mix(LOADED, REST - 0.3, k); hang = mix(1.45, -2.9, k); } else {
      const t = since - VV.HURL, fade = Math.exp(-2.4 * t);
      a = mix(REST - 0.3 * fade * Math.cos(t * 7), LOADED, wound); hang = mix(-2.9 * fade * Math.cos(t * 5), 1.45, wound); sw = 0.35 * fade * Math.sin(t * 6);
    }
    const c = Math.cos(a), d = Math.sin(a), tip = [TOP.x - LONG * c, TOP.y - LONG * d + bob], roll = -(s.roll || 0) / (R * SCALE);
    m[PART.frame].makeTranslation(0, bob, 0);
    WHEELS.forEach(([x, z], i) => { m[PART.wheel + i].makeRotationZ(roll); m[PART.wheel + i].setPosition(x, R, z); });
    m[PART.arm].makeRotationZ(a); m[PART.arm].setPosition(TOP.x, TOP.y + bob, 0);
    m[PART.weight].makeRotationZ(sw); m[PART.weight].setPosition(TOP.x + SHORT * c, TOP.y + SHORT * d + bob, 0);
    m[PART.sling].makeRotationZ(hang); m[PART.sling].setPosition(tip[0], tip[1], 0);
    if (swing || wound > 0.95) m[PART.stone].copy(m[PART.sling]); else m[PART.stone].makeScale(0, 0, 0);
    if (swing || wound < 0.002) m[PART.rope].makeScale(0, 0, 0); else {
      const dx = TOP.x - HOOK * c - WINCH[0], dy = TOP.y - HOOK * d - WINCH[1], len = Math.hypot(dx, dy);
      m[PART.rope].makeRotationZ(Math.atan2(-dx, dy)).scale(new T.Vector3(1, len, 1)); m[PART.rope].setPosition(WINCH[0], WINCH[1] + bob, 0);
    }
  }
  function parts(country) { return [[PART.frame, frame], ...WHEELS.map((_, i) => [PART.wheel + i, wheel]), [PART.arm, arm], [PART.weight, weight], [PART.sling, sling], [PART.stone, stone], [PART.rope, rope]].map(([bone, draw]) => [bone, (g) => draw(g, country)]); }

  VV.trebuchet = {
    BONES, SIZE, pose,
    model(country) { const g = new VV.Geo(31); g.skinned = true; for (const [bone, draw] of parts(country)) { g.at = bone; draw(g); } return g.build(); },
    // Díly ve stavu po dostavění: nenabitý, natočený stejně jako hotový stroj
    draw(g, country) {
      const m = Array.from({ length: BONES }, () => new T.Matrix4()), base = new T.Matrix4().makeRotationY(-Math.PI / 2).scale(new T.Vector3(SCALE, SCALE, SCALE)).setPosition(1, 0, 1);
      pose(m, { charge: 0 });
      for (const [bone, draw] of parts(country)) if (bone !== PART.stone && bone !== PART.rope) g.with(base.clone().multiply(m[bone]), () => draw(g));
    },
  };
})(globalThis.VV = globalThis.VV || {});
