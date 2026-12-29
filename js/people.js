// 3D postavy: vesničané a vojáci s kostrou a pohyby.
// Model se popisuje v bodech: x = dopředu, y = vzhůru, z = vpravo; dospělý člověk má kolem 31 bodů.
(function (VV) {
  'use strict';
  const T = THREE, Geo = VV.Geo, blend = VV.blend, SCALE = 1 / 37;
  const B = { hips: 0, chest: 1, head: 2, armR: 3, foreR: 4, armL: 5, foreL: 6, thighR: 7, shinR: 8, thighL: 9, shinL: 10, a: 11, b: 12, c: 13, d: 14, e: 15, f: 16 };
  // Kosti koně navíc; předek R a L, zadek R a L po dvou článcích
  const H = { body: 17, neck: 18, head: 19, tail: 20, legs: 21 }, HORSE_BONES = 29;
  const OWN = { trebuchet: VV.trebuchet, slon: VV.elephant }; // modely s vlastním souborem
  const BONES = 17, GOLD = '#efb93c', STEEL = '#c3cbd1', WOOD = '#8a5f34', LEATHER = '#5a3c25';
  const SKIN = { cz: '#e6b58c', fr: '#e6b58c', os: '#c98f5d', jp: '#ecc096' };
  // Čtyři podoby vesničanů pro každou zemi
  const LOOKS = {
    cz: [
      { hair: '#6b4426', beard: true, sleeve: '#efe5cc', legs: '#6a5540', hat: 'straw' },
      { woman: true, hair: '#b98244', sleeve: '#f3ecda', apron: '#f1e8d2', hat: 'scarf', cloth: '#f4eee0' },
      { hair: '#8a5a2c', sleeve: '#d9cba6', legs: '#4f5a4a', hat: 'felt', cloth: '#5d4a34' },
      { woman: true, hair: '#6a3d22', sleeve: '#efe5cc', apron: '#d9c08a', hat: 'braid' },
    ],
    fr: [
      { hair: '#4c3322', beard: true, sleeve: '#e6dcc4', legs: '#5a5148', hat: 'hood', cloth: '#b07a48' },
      { woman: true, hair: '#7a4e2a', sleeve: '#efe7d6', apron: '#f4efe2', hat: 'coif', cloth: '#f7f2e6' },
      { hair: '#a8743c', sleeve: '#cdbb94', legs: '#6b5a3e', hat: 'coif', cloth: '#efe6d0' },
      { woman: true, hair: '#c4935a', sleeve: '#e9dfc8', apron: '#cdb98e', hat: 'scarf', cloth: '#7f9fd8' },
    ],
    os: [
      { hair: '#2e1f17', beard: true, sleeve: '#efe6d0', legs: '#c9b48a', baggy: true, hat: 'turban', cloth: '#f3ecda' },
      { woman: true, hair: '#2b1c15', sleeve: '#e8d9b4', apron: '#d8a83c', hat: 'veil', cloth: '#f0e4c6' },
      { hair: '#3a271b', beard: true, sleeve: '#d8c49a', legs: '#8c5a3a', baggy: true, hat: 'fez' },
      { woman: true, hair: '#3a261a', sleeve: '#f0e6cf', apron: '#b5563c', hat: 'veil', cloth: '#7cc4a0' },
    ],
    jp: [
      { hair: '#1f1916', sleeve: '#e9e0cb', legs: '#4a5468', hat: 'kasa' },
      { woman: true, hair: '#1b1513', sleeve: '#f3e3e4', apron: '#e9a9ba', hat: 'bun' },
      { hair: '#211a17', beard: true, sleeve: '#c9cfd2', legs: '#5d5145', hat: 'topknot' },
      { woman: true, hair: '#1f1815', sleeve: '#efe6d2', apron: '#5f7fa6', hat: 'kasa' },
    ],
  };
  const SOLDIER = {
    pesak: { hair: '#5a3c22', sleeve: '#8f969c', legs: '#5a4e44', metal: true, hat: 'helmet' },
    cepnik: { hair: '#6b4426', beard: true, sleeve: '#94846a', legs: '#5a4630', hat: 'kettle' },
    kusnik: { hair: '#6b4426', sleeve: '#d9cba6', legs: '#4f4438', hat: 'chaperon' },
    janicar: { hair: '#2b1c15', moustache: true, sleeve: null, legs: '#e4dac2', baggy: true, long: true, hat: 'bork' },
    harcovnik: { hair: '#6b4426', beard: true, sleeve: '#94846a', legs: '#5a4630', hat: 'kettle', horse: { coat: '#7d4a2a', mane: '#2a1a12', socks: '#2a1a12' } },
    zved: { hair: '#7a4e2a', sleeve: '#d9cba6', legs: '#4f4438', hat: 'chaperon', horse: { coat: '#cfcac0', mane: '#8d8980', socks: '#a39e95', star: true } },
    rytir: { hair: '#4c3322', sleeve: '#aab3ba', legs: '#aab3ba', metal: true, hat: 'greathelm', horse: { coat: '#4a2f20', mane: '#20140d', socks: '#d9d2c4', armored: true } },
    akindzi: { hair: '#2b1c15', moustache: true, sleeve: '#efe6d0', legs: '#b7382c', baggy: true, hat: 'turban', cloth: '#f3ecda', horse: { coat: '#33241c', mane: '#15100d', socks: '#d9d2c4', star: true } },
    knez: { hair: '#d8d2c6', beard: true, sleeve: '#f3ecda', legs: '#e6dcc4', robe: true, hat: 'mitre' },
    samuraj: { hair: '#1b1614', moustache: true, sleeve: '#3a3540', legs: '#e6dfd0', baggy: true, hat: 'kabuto' },
    kibamusa: { hair: '#1b1614', sleeve: '#3a3540', legs: '#4b4450', baggy: true, hat: 'jingasa', horse: { coat: '#a9713f', mane: '#ead9b0', socks: '#efe6d2', star: true } },
  };

  // ---- model ----
  const oval = (g, y, prof, wide, color, o) => g.with(new T.Matrix4().makeScale(1, 1, wide), () => g.lathe(0, y, 0, prof, o && o.seg || 14, color, o));
  function limb(g, bone, len, r0, r1, color, o = {}) { g.at = bone; g.cyl(0, 0, 0, r0, r1, len, 8, color, o); g.ball(0, 0, 0, r0 * 1.02, r0 * 1.02, r0 * 1.02, color, { seg: 8, ...o }); }

  function model(type, country, look) {
    if (VV.UNITS[type].hauler) return cartModel(country);
    if (OWN[type]) return OWN[type].model(country);
    if (VV.UNITS[type].crew) return type === 'kanon' ? cannonModel(country) : wagonModel(country);
    const team = VV.COUNTRIES[country], worker = type === 'vesnican'; country = VV.styleOf(country, type, look);
    const o = worker ? LOOKS[country][look] : SOLDIER[type], g = new Geo(look * 7 + 3), skin = SKIN[country];
    g.skinned = true;
    const coat = type === 'cepnik' ? '#8a7350' : blend(team.color, '#6b6257', 0.16), dark = blend(coat, '#000000', 0.35), belt = country === 'os' ? '#e0ae3c' : '#46301d';
    // Boky a sukně
    g.at = B.hips;
    if (o.woman) {
      const folds = (s) => (s % 2 ? coat : blend(coat, '#000000', 0.2));
      oval(g, 0, [[0.1, -9.6], [5.6, -9.4], [5.1, -7], [4.1, -3], [3.2, 0.6], [2.5, 3.4], [2.4, 4.2]], 1.15, coat, { seg: 18, paint: (s, i) => (i <= 1 ? '#ead08e' : s < 2 || s > 15 ? blend(o.apron, '#000000', s % 2 ? 0.1 : 0) : folds(s)) });
    } else if (o.robe) { // dlouhé roucho se štólou v barvě země
      oval(g, 0, [[0.1, -9.6], [5, -9.4], [4.6, -7], [3.9, -3], [3.2, 0.6], [2.6, 3.4], [2.4, 4.2]], 1.15, o.sleeve, { seg: 18, paint: (s, i) => (i <= 1 ? GOLD : s % 2 ? o.sleeve : blend(o.sleeve, '#6b5a3c', 0.16)) });
      for (const z of [-1.5, 1.5]) { g.rod([2.9, 4, z * 0.8], [4.9, -7, z * 1.15], 0.85, team.color, { seg: 6 }); g.ball(4.95, -7.3, z * 1.15, 0.7, 0.8, 1, GOLD, { shine: 0.8, seg: 7 }); }
    } else {
      const y1 = o.long ? -7.2 : -4.4;
      oval(g, 0, [[0.1, y1 + 0.3], [o.long ? 4.6 : 3.9, y1], [3.5, y1 * 0.4], [2.9, 1.2], [2.6, 3.6]], 1.22, coat, { seg: 16, paint: (s, i) => (i <= 1 ? (worker ? dark : type === 'cepnik' ? dark : GOLD) : s % 4 === 1 ? blend(coat, '#000000', 0.16) : coat) });
      if (type === 'cepnik') for (const s of [1, -1]) g.box(3.1 * s, -1, 0, 0.6, 7.4, 3.6, team.color, { skip: '', rz: 0.14 * s });
      if (type === 'janicar') g.box(3.6, -3.2, 0, 0.5, 7.4, 1.1, '#f3ead2', { skip: '', rz: 0.2 });
    }
    g.ring(0, 3, 0, 2.75, 0.62, belt, { rx: Math.PI / 2, seg: 14, shine: country === 'os' ? 0.4 : 0 });
    g.box(3.05, 3, 0, 0.7, 1.4, 1.5, GOLD, { shine: 1 });
    if (worker && !o.woman) { g.ball(-0.6, 0.9, 3.9, 1.1, 1.5, 0.8, LEATHER, { seg: 7 }); }
    if (type === 'kusnik') { g.in(-1.4, 0, 3.8, 0, () => { g.cyl(0, -2.4, 0, 1.1, 1.3, 5.4, 7, LEATHER); for (let i = 0; i < 5; i++) g.box(Math.cos(i * 1.26) * 0.6, 4, Math.sin(i * 1.26) * 0.6, 0.35, 2, 0.35, '#f0e6cf', { skip: '' }); }, 0.15); }
    if (type === 'pesak') g.rod([-1.5, 2.6, -3.8], [-3.5, -7, -4.4], 0.75, LEATHER, { r1: 0.45 });
    if (type === 'janicar') { g.rod([2.6, 3.4, -2.6], [1.8, 6.4, -3.6], 0.45, WOOD); g.rod([2, 2.6, -3.6], [-4, -3.6, -4.8], 0.6, '#34302c', { r1: 0.4 }); }
    // Hrudník: počátek u pasu, ramena v 7,6
    g.at = B.chest;
    const w = o.woman ? 1.28 : 1.45;
    oval(g, 0, [[2.5, -1], [2.75, 1.4], [3.1, 4.2], [3.05, 6.2], [2.3, 7.8], [1.2, 8.6], [0.1, 8.9]], w, coat, { seg: 16 });
    if (worker) { g.ball(1.5, 7, 0, 1.45, 1.7, 1.9, o.sleeve, { seg: 9 }); g.ring(0, 8.2, 0, 1.7, 0.45, o.sleeve, { rx: Math.PI / 2 }); }
    if (!o.woman && worker) g.box(3, 3.2, 0, 0.4, 5.4, 0.5, dark, { skip: '', rz: -0.05 });
    if (o.robe) { // pláštík přes ramena se zlatým lemem a křížem
      oval(g, 0, [[4.3, 2.6], [4.2, 3.2], [3.7, 5.6], [2.6, 7.8], [1.6, 8.8]], 1.36, team.color, { seg: 18, paint: (s, i) => (i < 1 ? GOLD : s % 2 ? team.color : blend(team.color, '#000000', 0.12)) });
      g.box(4.35, 3.6, 0, 0.35, 3, 0.7, GOLD, { skip: '', shine: 0.9 }); g.box(4.4, 4.2, 0, 0.35, 0.7, 2.1, GOLD, { skip: '', shine: 0.9 });
    }
    if (type === 'pesak') { emblemPlate(g, country, 3.15, 4); g.ring(0, 8.4, 0, 1.9, 0.8, '#8f969c', { rx: Math.PI / 2, shine: 0.6 }); for (const s of [-1, 1]) g.ball(0, 7.2, 4.4 * s, 1.9, 1.5, 1.9, STEEL, { shine: 0.9, seg: 9 }); }
    if (type === 'cepnik') { for (const s of [1, -1]) g.box(3 * s, 3.6, 0, 0.55, 8.4, 3.9, team.color, { skip: '', rz: s * 0.02 }); emblemPlate(g, country, 3.35, 4.2); for (const s of [-1, 1]) g.ball(0, 7.2, 4.4 * s, 1.8, 1.4, 1.8, '#7a5a3a', { seg: 8 }); }
    if (type === 'kusnik') { g.rod([-2.4, 7.4, -3], [2.4, 0.6, 3.6], 0.5, LEATHER); g.ring(0, 8.1, 0, 2.6, 1, team.dark, { rx: Math.PI / 2 }); }
    if (type === 'janicar') { for (const y of [1.6, 3.3, 5, 6.6]) g.box(3.15, y, 0, 0.35, 0.45, 3.4, GOLD, { shine: 0.9, skip: '' }); g.ring(0, 8.3, 0, 1.7, 0.5, '#f3ead2', { rx: Math.PI / 2 }); }
    if (type === 'samuraj' || type === 'kibamusa') lamellar(g, country, team, type === 'samuraj');
    // Hlava: počátek ve středu
    g.at = B.head; head(g, o, skin, team, country, type);
    // Ruce a nohy
    const sleeve = o.sleeve || coat, shine = o.metal ? { shine: 0.5 } : {};
    for (const [a, f] of [[B.armR, B.foreR], [B.armL, B.foreL]]) {
      limb(g, a, 5.2, 1.7, 1.45, sleeve, shine); limb(g, f, 3.5, 1.4, 1.25, worker || o.metal ? sleeve : blend(sleeve, '#000000', 0.12), shine);
      g.cyl(0, 3.3, 0, 1.02, 0.85, 1.6, 7, skin); g.ball(0, 5.3, 0, 1.25, 1.35, 1.1, skin, { seg: 7 }); if (!worker) g.cyl(0, 2.2, 0, 1.5, 1.6, 1.9, 8, type === 'pesak' ? STEEL : LEATHER, { shine: type === 'pesak' ? 0.9 : 0 });
    }
    for (const [a, f] of [[B.thighR, B.shinR], [B.thighL, B.shinL]]) {
      const c = o.woman ? '#e9dcc4' : o.legs, fat = o.baggy ? 1.35 : 1; limb(g, a, 5.6, 1.85 * fat, 1.55 * fat, c); limb(g, f, 5.2, 1.5 * fat, 1.15, c);
      const boot = type === 'janicar' ? '#b7382c' : '#4a3121'; g.cyl(0, o.woman ? 4.2 : 2.4, 0, 1.45, 1.4, o.woman ? 1.4 : 3.2, 8, boot); g.ball(0.9, 5.6, 0, 2.4, 1, 1.3, boot, { seg: 8 });
    }
    // Nástroje a zbraně
    if (worker) {
      g.at = B.a; g.cyl(0, -4, 0, 0.55, 0.5, 15.5, 6, WOOD); g.box(1.9, 9.6, 0, 3.6, 2.7, 0.7, '#8d979d', { shine: 0.7, skip: '' }); g.box(3.9, 9.6, 0, 1.3, 4, 0.45, '#e8eef1', { shine: 1, skip: '' });
      g.at = B.b; g.cyl(0, -4, 0, 0.55, 0.5, 15, 6, WOOD); for (const s of [1, -1]) { g.rod([0, 10.4, 0], [3.4 * s, 9.7, 0], 0.8, '#8d979d', { r1: 0.62, shine: 0.8 }); g.rod([3.3 * s, 9.75, 0], [6 * s, 7.8, 0], 0.62, '#c9d1d6', { r1: 0.12, shine: 1 }); }
      g.at = B.c; g.cyl(0, -1.6, 0, 0.5, 0.45, 8.2, 6, WOOD); g.box(0, 6.4, 0, 4.4, 1.9, 1.9, '#868f95', { shine: 0.8, skip: '' });
      g.at = B.d; g.lathe(0, -2.6, 0, [[0.1, 0], [2.7, 0], [3.3, 2.2], [3.9, 4], [3.6, 4.2], [2.9, 3]], 14, '#b98a4c', { paint: (s, i) => ((s + i) % 2 ? '#a87539' : '#cf9f5e') }); g.ring(0, 1.2, 0, 3.5, 0.3, '#8a5f34', { arc: Math.PI });
      for (let i = 0; i < 15; i++) { const a = i * 2.4, d = Math.sqrt(i / 15) * 2.7; g.ball(Math.cos(a) * d, 1.5 + (1 - d / 2.7) * 1.1, Math.sin(a) * d, 0.85, 0.85, 0.85, i % 4 ? '#c21f45' : '#e65377', { seg: 6, shine: 0.8 }); }
      g.at = B.e; for (const [y, z] of [[0, -1.3], [0, 1.3], [2.2, 0]]) { g.cyl(-8, y, z, 1.25, 1.25, 16, 9, '#7a5230', { rz: -Math.PI / 2, j: 0.1 }); for (const s of [1, -1]) g.cyl(s > 0 ? 8 : -8.15, y, z, 1.02, 1.02, 0.15, 9, '#e0b87e', { rz: -Math.PI / 2 }); }
      g.at = B.f; g.ball(0, 0, 0, 3.4, 4, 3.8, '#b39763', { seg: 10 }); g.cyl(0, 3.2, 0, 1.6, 2.1, 1.5, 9, '#9a7f4e'); for (let i = 0; i < 6; i++) g.rock(Math.cos(i) * 1.1, 4.8, Math.sin(i * 2) * 1.1, 0.8, 0.7, 0.8, i % 2 ? '#f2b92c' : '#ffd95e', { shine: 1 });
    }
    if (type === 'pesak') {
      g.at = B.a; sword(g, country);
      g.at = B.b; shieldModel(g, country, team);
    }
    if (type === 'cepnik') { g.at = B.a; g.cyl(0, -7, 0, 0.6, 0.55, 21, 6, WOOD); g.cyl(0, 12.6, 0, 0.75, 0.75, 1.5, 7, '#4a4e52', { shine: 0.7 }); g.at = B.b; g.cyl(0, 0, 0, 0.25, 0.25, 2.2, 4, '#4a4e52', { shine: 0.7 }); g.cyl(0, 2, 0, 0.95, 1.1, 6, 8, '#6b4526'); for (const y of [2.4, 5, 7.3]) g.ring(0, y, 0, 1.08, 0.24, '#8d979d', { rx: Math.PI / 2, shine: 0.9, seg: 9 }); for (let i = 0; i < 8; i++) { const a = i * 2.4, y = 3.1 + (i % 3) * 1.8; g.rod([Math.cos(a), y, Math.sin(a)], [Math.cos(a) * 2, y, Math.sin(a) * 2], 0.3, '#dfe6ea', { r1: 0.02, shine: 1 }); } }
    if (type === 'kusnik') { g.at = B.a; g.box(0, 1.5, 0, 1.2, 13, 1.1, WOOD, { skip: '', j: 0.05 }); g.box(0.75, 4, 0, 0.3, 7.4, 0.5, '#d8c9a8', { skip: '' }); for (const s of [1, -1]) { g.rod([0.2, 7.6, 0], [0.2, 6.8, 4 * s], 0.55, '#5b4a38'); g.rod([0.2, 6.8, 4 * s], [0.2, 4.6, 6.6 * s], 0.5, '#5b4a38', { r1: 0.28 }); g.rod([0.6, 4.7, 6.5 * s], [0.75, 2.4, 0], 0.12, '#f0e8d2', { seg: 3 }); } g.rod([0.9, 2.4, 0], [0.9, 9.4, 0], 0.2, '#3a2a18'); g.ring(0, 8.8, 0, 1.1, 0.22, '#8d979d', { shine: 0.8, ry: Math.PI / 2 }); g.box(-1.1, 0, 0, 1.6, 0.5, 0.5, '#8d979d', { skip: '' }); }
    if (type === 'janicar') { g.at = B.a; g.box(-0.5, -4.4, 0, 2.6, 4.4, 1.2, '#7a4c26', { skip: '', rz: 0.16 }); g.box(0, 3.4, 0, 1.2, 13, 1.1, '#7a4c26', { skip: '' }); g.cyl(0.55, -1.4, 0, 0.55, 0.5, 17, 7, '#9aa2a8', { shine: 1 }); for (const y of [1.5, 5.5, 9.4]) g.box(0.2, y, 0, 1.7, 0.6, 1.4, GOLD, { shine: 1, skip: '' }); g.box(0.5, -1.8, 0.8, 1.2, 1.6, 0.6, '#b9c0c6', { shine: 1, skip: '' }); }
    if (type === 'samuraj') { g.at = B.a; katana(g, 4.6); }
    if (o.robe) { // hůl se zlatým křížem
      g.at = B.a; g.cyl(0, -12.5, 0, 0.55, 0.5, 30, 7, WOOD); g.ball(0, 17.6, 0, 1.05, 0.9, 1.05, GOLD, { shine: 1, seg: 9 });
      g.box(0, 21.4, 0, 0.8, 7, 1.1, GOLD, { skip: '', shine: 1 }); g.box(0, 22.4, 0, 0.8, 1.1, 5, GOLD, { skip: '', shine: 1 });
      for (const [y, z] of [[25, 0], [22.4, 2.6], [22.4, -2.6]]) g.ball(0, y, z, 0.75, 0.75, 0.75, GOLD, { shine: 1, seg: 7 });
    }
    if (o.horse) { (type === 'rytir' ? knightGear : riderGear)(g, type, country, team); horseModel(g, o.horse, country, team); }
    return g.build();
  }

  // Katana: mírně prohnutá čepel, `grip` = délka jílce pod rukou
  function katana(g, grip) {
    g.cyl(0, -grip, 0, 0.5, 0.48, grip + 1.4, 6, '#2d2a33'); for (let i = 0; i < grip; i++) g.ball(0.3, -grip + 0.7 + i, 0, 0.3, 0.3, 0.5, '#efe4c8', { seg: 5 });
    g.cyl(0, 1.3, 0, 1.25, 1.25, 0.4, 10, GOLD, { shine: 1 });
    for (let i = 0; i < 6; i++) { g.box(0.05 - i * i * 0.055, 2.8 + i * 2.1, 0, 1 - i * 0.05, 2.35, 0.32, '#eef3f6', { shine: 1, skip: '', rz: i * 0.055 }); }
    g.cyl(-1.45, 14.3, 0, 0.5, 0.04, 1.3, 4, '#eef3f6', { shine: 1, oval: 0.4, rz: 0.35 });
  }
  // Japonská zbroj z destiček svázaných šňůrami
  function lamellar(g, country, team, laced) {
    const plate = blend(team.color, '#1d1620', 0.25), lace = '#f0d9a0';
    g.at = B.chest;
    for (let i = 0; i < 4; i++) for (const s of [1, -1]) { g.box(s * 3, 0.8 + i * 1.7, 0, 0.7, 1.45, 4.6, plate, { skip: '', shine: 0.5 }); g.box(s * 3.36, 0.2 + i * 1.7, 0, 0.14, 0.3, 4.4, lace, { skip: '' }); }
    emblemPlate(g, country, 3.5, 4.4);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.in(0, 7.7 - i * 1.25, (4.7 + i * 0.42) * s, 0, () => { g.box(0, 0, 0, 4.4, 1.15, 0.6, plate, { skip: '', shine: 0.5 }); g.box(0, -0.5, 0.32 * s, 4.2, 0.26, 0.12, lace, { skip: '' }); }, -0.3 * s);
    g.at = B.hips;
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; g.in(0, 0, 0, -a, () => { for (let i = 0; i < 3; i++) { g.box(3.4 + i * 0.35, 0.8 - i * 1.7, 0, 0.55, 1.5, 3, plate, { skip: '', shine: 0.5, rz: 0.2 }); if (laced) g.box(3.72 + i * 0.35, 0.2 - i * 1.7, 0, 0.12, 0.28, 2.8, lace, { skip: '' }); } }); }
  }

  // Husitský vagón: kosti 0 = korba, 1 až 4 = kola. Jede ve směru x, vysoká bočnice se střílnami je na obou stranách.
  const WHEEL = 6.4, WHEELS = [[11.5, 1], [11.5, -1], [-11.5, 1], [-11.5, -1]].map(([x, s]) => [x, s * 10.6]);
  function wagonModel(country) {
    const g = new Geo(17), team = VV.COUNTRIES[country], plank = '#9a6d3f', dark = '#5b3d24', iron = '#6f777c';
    g.skinned = true; g.at = 0;
    for (const z of [-3.4, 3.4]) g.box(0, 7, z, 36, 1.6, 1.8, dark, { skip: '' });
    for (const x of [-11.5, 11.5]) { g.cyl(x, WHEEL, -11.4, 0.9, 0.9, 22.8, 8, dark, { rx: Math.PI / 2 }); g.box(x, 7.4, 0, 2.6, 2, 16, dark, { skip: '' }); }
    for (let i = 0; i < 9; i++) g.box(-16 + i * 4, 8.6, 0, 3.8, 1, 17, plank, { skip: '', j: 0.12 });
    // Bočnice z prken, v horní řadě střílny
    for (const s of [-1, 1]) {
      const z = 8.6 * s;
      for (let i = 0; i < 3; i++) g.box(0, 10.8 + i * 3.6, z, 36.4, 3.4, 1.1, plank, { skip: '', j: 0.14 });
      for (let i = 0; i < 4; i++) g.box(-13.8 + i * 9.2, 21.6, z, 6.4, 3.4, 1.1, plank, { skip: '', j: 0.14 });
      g.box(0, 24.4, z, 36.4, 2.2, 1.2, plank, { skip: '', j: 0.1 });
      for (const x of [-17.4, -5.8, 5.8, 17.4]) { g.box(x, 17, z + s * 0.9, 1.6, 17.6, 1, dark, { skip: '' }); for (const y of [11, 18, 24.4]) g.ball(x, y, z + s * 1.5, 0.5, 0.5, 0.35, iron, { shine: 0.8, seg: 6 }); }
      for (const y of [12.6, 20]) g.box(0, y, z + s * 0.75, 36.6, 0.8, 0.5, iron, { skip: '', shine: 0.6 });
      // Závěsná deska mezi koly chrání před podlezením
      g.box(0, 4.6, 9.4 * s, 9, 4.6, 0.8, plank, { skip: '', j: 0.1 }); for (const x of [-3.6, 3.6]) g.rod([x, 6.6, 9.4 * s], [x, 10, 9 * s], 0.3, iron, { shine: 0.8 });
      // Pavéza s kalichem
      g.in(0, 16.4, 10.4 * s, s > 0 ? 0 : Math.PI, () => {
        g.plate([[-4.4, 5.4], [-4.4, -4.4], [0, -6.6], [4.4, -4.4], [4.4, 5.4]], -0.3, 0.4, GOLD, { shine: 0.6 }); g.plate([[-3.8, 4.8], [-3.8, -4], [0, -5.8], [3.8, -4], [3.8, 4.8]], 0.3, 0.7, team.color);
        chalice(g, 0.7);
      });
    }
    for (const x of [-17.6, 17.6]) for (let i = 0; i < (x > 0 ? 3 : 2); i++) g.box(x, 10.8 + i * 3.6, 0, 1.1, 3.4, 16.4, plank, { skip: '', j: 0.14 });
    // Oj vepředu, madlo pro posádku vzadu
    g.rod([17, 7, 0], [27, 4.4, 0], 0.9, dark, { r1: 0.65, seg: 7 }); g.rod([26, 4.7, -3.6], [26, 4.7, 3.6], 0.55, dark);
    for (const z of [-7, 7]) g.rod([-17.6, 13, z], [-20.4, 14.2, z], 0.6, dark); g.rod([-20.4, 14.2, -8.4], [-20.4, 14.2, 8.4], 0.7, dark, { seg: 7 });
    // Náklad: sudy, pytel, píky a praporec s kalichem
    for (const [x, z] of [[11, -3.6], [11, 3.6], [4.6, -4]]) { g.lathe(x, 9, z, [[2.4, 0], [3.1, 2], [3.3, 4], [3.1, 6], [2.4, 8], [0, 8.1]], 12, '#8d5c30', { paint: (q) => (q % 2 ? '#7a4d27' : '#a06c3a') }); for (const y of [11, 15]) g.ring(x, y, z, 3.15, 0.3, iron, { rx: Math.PI / 2, shine: 0.6, seg: 12 }); }
    g.ball(4, 11, 3.8, 3.4, 2.6, 2.8, '#c9ae7c', { seg: 9 }); g.ball(-4, 10.6, -4, 3.6, 2.2, 3, '#c9ae7c', { seg: 9 });
    for (const [z, x] of [[5.4, -9], [6.4, -11]]) { g.rod([x, 9, z], [x - 4, 37, z - 1], 0.45, WOOD); g.rod([x - 4, 37, z - 1], [x - 4.5, 40.6, z - 1.1], 0.9, STEEL, { r1: 0.05, shine: 1, seg: 4 }); }
    g.cyl(-14, 9, -6, 0.6, 0.45, 37, 7, WOOD); g.ball(-14, 46.4, -6, 1, 1, 1, GOLD, { shine: 1 });
    g.in(-14, 38.6, -6, 0, () => { g.plate([[0.4, 6.4], [0.4, -4.4], [13, -4], [9.6, 1], [13, 6]], -0.25, 0.25, team.color); for (const q of [0, Math.PI]) g.in(5.2, 1, 0, q, () => chalice(g, 0.25)); });
    WHEELS.forEach(([, z], i) => {
      g.at = i + 1; g.ring(0, 0, 0, WHEEL - 0.7, 0.85, dark, { seg: 20 }); g.ring(0, 0, 0, WHEEL - 0.1, 0.4, iron, { seg: 20, shine: 0.7 });
      for (let k = 0; k < 4; k++) g.box(0, 0, 0, 0.9, WHEEL * 2 - 1.6, 0.8, '#8a5f34', { skip: '', rz: (k * Math.PI) / 4 });
      g.cyl(0, 0, -1.4, 1.5, 1.5, 2.8, 10, dark, { rx: Math.PI / 2 }); g.ball(0, 0, Math.sign(z) * 1.5, 0.9, 0.9, 0.5, iron, { shine: 0.9, seg: 8 });
    });
    return g.build();
  }
  // Husitský kalich v rovině xy
  function chalice(g, z) { g.plate([[-2.1, 3], [-1.8, 1], [-0.7, 0], [-0.4, -1.6], [-1.6, -2.6], [1.6, -2.6], [0.4, -1.6], [0.7, 0], [1.8, 1], [2.1, 3]], z, z + 0.3, GOLD, { shine: 0.7 }); }
  function poseWagon(m, s) {
    const bob = s.act === 'walk' ? Math.sin((s.roll || 0) * 9) * 0.25 : 0, a = -(s.roll || 0) / (WHEEL * SCALE);
    m[0].makeTranslation(0, bob, 0);
    WHEELS.forEach(([x, z], i) => { m[i + 1].makeRotationZ(a); m[i + 1].setPosition(x, WHEEL, z); });
  }

  // Kanon: kosti 0 = lafeta, 1 a 2 = kola, 3 = hlaveň (počátek v čepech), 4 nic. Míří ve směru x, obsluha drží madlo vzadu.
  const GUN = { x: 5, y: 14.6, wheel: 8.6, z: 8.4 };
  function crescent(g, x, y, z, k) { // zlatý půlměsíc s hvězdou v rovině xy
    const arc = (cx, r, a, up) => Array.from({ length: 13 }, (_, i) => { const t = a + ((Math.PI * 2 - 2 * a) * (up ? i : 12 - i)) / 12; return [x + (cx + Math.cos(t) * r) * k, y + Math.sin(t) * r * k]; });
    g.plate([...arc(0, 2.7, 0.75, true), ...arc(0.9, 2.12, 1.05, false).slice(1, -1)], z, z + 0.3, GOLD, { shine: 0.7 });
    for (let i = 0; i < 3; i++) g.box(x + 1.5 * k, y, z + 0.2, 1.9 * k, 0.45 * k, 0.4, GOLD, { skip: '', rz: (i * Math.PI) / 3, shine: 0.7 });
  }
  function cannonModel(country) {
    const g = new Geo(23), team = VV.COUNTRIES[country], wood = '#7d5531', dark = '#50351f', iron = '#5d656b', bronze = '#b5803a', deep = '#8a5d28';
    g.skinned = true; g.at = 0;
    // Bočnice lafety v barvě země, mezi nimi trám k zemi a madlo pro obsluhu
    for (const s of [-1, 1]) {
      g.in(0, 0, 4.6 * s, s > 0 ? 0 : Math.PI, () => {
        const f = (p) => p.map(([x, y]) => [x * s, y]), side = f([[13, 8.4], [12, 15], [3, 15.4], [-8, 11.4], [-19, 5.6], [-19, 2.6], [-6, 5.4]]);
        g.plate(s > 0 ? side.reverse() : side, -0.8, 0.6, team.color);
        crescent(g, 9 * s, 11.4, 0.6, 0.85); crescent(g, -4.5 * s, 9, 0.6, 0.75);
      });
      g.rod([13, 8.2, 5.4 * s], [-6, 5.2, 5.4 * s], 0.45, iron, { shine: 0.7 }); g.rod([-6, 5.2, 5.4 * s], [-19, 2.4, 5.4 * s], 0.45, iron, { shine: 0.7 });
      g.rod([-17.5, 4.4, 4.2 * s], [-20.4, 14.2, 6.6 * s], 0.65, dark);
    }
    for (const [x, y] of [[11, 9.4], [-4, 7], [-12, 5.2], [-18, 3.6]]) g.box(x, y, 0, 2.2, 2, 8.6, dark, { skip: '' });
    g.box(-19, 1.4, 0, 3.6, 2.8, 5, iron, { skip: '', shine: 0.5 }); g.rod([-20.4, 14.2, -9], [-20.4, 14.2, 9], 0.7, dark, { seg: 7 });
    g.cyl(GUN.x, GUN.wheel, -10.2, 1, 1, 20.4, 8, iron, { rx: Math.PI / 2, shine: 0.5 });
    // Klín pod závěrem, koule v bedýnce a vytěrák
    g.box(-6, 10, 0, 6, 1.6, 4.4, wood, { skip: '', rz: 0.12 });
    g.box(-12.4, 7.4, 0, 7, 2.4, 6.4, wood, { skip: '', j: 0.1 }); for (const [x, z, y] of [[-14.2, -1.6, 9.2], [-14.2, 1.6, 9.2], [-10.8, -1.6, 9.2], [-10.8, 1.6, 9.2], [-12.5, 0, 11.4]]) g.ball(x, y, z, 1.55, 1.55, 1.55, '#3b4045', { shine: 0.8, seg: 9 });
    g.rod([-16, 7.4, 6.6], [12, 12.6, 6.6], 0.4, WOOD); g.cyl(12, 12.6, 6.6, 1.1, 1.1, 3.4, 8, '#d8cdb4', { rz: -Math.PI / 2 + 0.18 });
    [1, -1].forEach((s, i) => {
      g.at = i + 1; const R = GUN.wheel; g.ring(0, 0, 0, R - 0.9, 0.95, wood, { seg: 22 }); g.ring(0, 0, 0, R - 0.15, 0.45, iron, { seg: 22, shine: 0.7 });
      for (let k = 0; k < 5; k++) g.box(0, 0, 0, 1, R * 2 - 2, 0.9, wood, { skip: '', rz: (k * Math.PI) / 5 });
      g.cyl(0, 0, -1.6, 1.9, 1.9, 3.2, 10, dark, { rx: Math.PI / 2 }); g.ball(0, 0, 1.7 * s, 1.1, 1.1, 0.6, GOLD, { shine: 0.9, seg: 8 });
    });
    // Bronzová hlaveň s obručemi, čepy a rozšířeným ústím
    g.at = 3; const pipe = (x, r0, r1, len, c) => g.cyl(x, 0, 0, r0, r1, len, 16, c, { rz: -Math.PI / 2, shine: 0.75 });
    pipe(-13, 4.1, 3.7, 12, bronze); pipe(-1, 3.5, 3.2, 12, bronze); pipe(11, 3, 2.7, 9, bronze); pipe(20, 2.8, 3.8, 2.6, bronze); pipe(22.6, 3.8, 3.6, 0.8, deep);
    for (const [x, r] of [[-13.6, 4.5], [-1.8, 4.1], [10.3, 3.6], [18.4, 3.2]]) pipe(x, r, r, 1.5, deep);
    g.cyl(23.35, 0, 0, 2.2, 2.2, 0.12, 14, '#0c0a09', { rz: -Math.PI / 2 }); g.ball(-14.2, 0, 0, 1.8, 3.6, 3.6, bronze, { shine: 0.8, seg: 12 }); g.ball(-16.6, 0, 0, 1.5, 1.5, 1.5, deep, { shine: 0.9 });
    g.cyl(0, -0.6, -5.8, 1.2, 1.2, 11.6, 10, deep, { rx: Math.PI / 2, shine: 0.8 }); g.cyl(-10.5, 3.6, 0, 0.5, 0.35, 0.9, 7, '#1a1512');
    g.in(5, 3.1, 0, 0, () => crescent(g, 0, 0, 0, 0.9), -Math.PI / 2);
    return g.build();
  }
  // s.kick: 1 = právě vystřelil, pak se kanon vrací na místo
  function poseCannon(m, s) {
    const k = s.kick || 0, x = -4.5 * k, bob = s.act === 'walk' ? Math.sin((s.roll || 0) * 9) * 0.25 : 0, a = -((s.roll || 0) / SCALE + x) / GUN.wheel;
    m[0].makeTranslation(x, bob, 0);
    [1, -1].forEach((q, i) => { m[i + 1].makeRotationZ(a); m[i + 1].setPosition(GUN.x + x, GUN.wheel, GUN.z * q); });
    m[3].makeRotationZ(0.09 + k * 0.07); m[3].setPosition(GUN.x + x - k * 1.5, GUN.y + bob, 0); m[4].copy(ZERO);
  }

  // Vůz s oslem. Kosti: 0 = vůz, 1 a 2 = kola, 3 = trup osla, 4 = krk s hlavou, 5 = ocas, 6 až 13 = nohy po dvou článcích, 14 až 16 = náklad jídla, dřeva a zlata
  const CART_BONES = 17, CART_WHEEL = 5.8, AXLE = -11.5, DONKEY = 10, CARGO = ['food', 'wood', 'gold'];
  function cartModel(country) {
    const g = new Geo(23), team = VV.COUNTRIES[country], plank = '#a3743f', dark = '#5b3d24', iron = '#6f777c', coat = '#8b8078', pale = '#d9d0c2', mane = '#3d3531';
    g.skinned = true; g.at = 0;
    for (const z of [-3.2, 3.2]) g.rod([-20, 7.4, z], [-1, 7.6, z], 0.8, dark, { seg: 6 });
    g.cyl(AXLE, CART_WHEEL, -8.6, 0.7, 0.7, 17.2, 8, dark, { rx: Math.PI / 2 });
    for (let i = 0; i < 5; i++) g.box(-18.8 + i * 3.7, 8.4, 0, 3.55, 0.9, 13, plank, { skip: '', j: 0.12 });
    for (const s of [-1, 1]) {
      for (const y of [10, 12.5]) g.box(-11.4, y, 6.4 * s, 18.6, 2.2, 0.8, plank, { skip: '', j: 0.12 });
      g.box(-11.4, 14.1, 6.4 * s, 18.8, 0.8, 1.1, team.color, { skip: '' });
      for (const x of [-20, -11.4, -2.8]) g.box(x, 11.2, 7 * s, 1, 6.6, 0.7, dark, { skip: '' });
      g.rod([-3, 8, 5.6 * s], [DONKEY + 5, 11, 4.9 * s], 0.55, dark, { r1: 0.42, seg: 6 }); // oje
    }
    for (const x of [-20.6, -2.2]) for (const y of [10, 12.5]) g.box(x, y, 0, 0.8, 2.2, 12.6, plank, { skip: '', j: 0.12 });
    g.box(-4.6, 14.9, 0, 3.6, 0.9, 13.4, plank, { skip: '', j: 0.1 }); // lavice pro vozku
    for (const b of [1, 2]) {
      g.at = b; g.ring(0, 0, 0, CART_WHEEL - 0.6, 0.7, dark, { seg: 18 }); g.ring(0, 0, 0, CART_WHEEL - 0.1, 0.32, iron, { seg: 18, shine: 0.7 });
      for (let k = 0; k < 4; k++) g.box(0, 0, 0, 0.75, CART_WHEEL * 2 - 1.4, 0.65, '#8a5f34', { skip: '', rz: (k * Math.PI) / 4 });
      g.cyl(0, 0, -1.1, 1.2, 1.2, 2.2, 9, dark, { rx: Math.PI / 2 });
    }
    // Osel: šedý, světlé břicho a tlama, dlouhé uši
    g.at = 3;
    g.in(0, 0, 0, 0, () => g.with(new T.Matrix4().makeScale(1, 1, 0.88), () => g.lathe(0, 0, 0, [[0.1, -9.6], [2.4, -9.2], [3.7, -7.2], [4.1, -4.4], [4.1, 0], [4.2, 4], [3.6, 7], [2, 8.6], [0.1, 9]], 14, coat)), 0, -Math.PI / 2);
    g.ball(0, -1.2, 0, 6.6, 3.2, 3, pale, { seg: 10 });
    g.box(-0.6, 4.15, 0, 14, 0.4, 0.9, mane, { skip: '' }); g.ball(-0.4, 3.2, 0, 3.2, 1.6, 3.6, team.color, { seg: 10 });
    g.ring(5.4, 0.6, 0, 4.2, 0.9, '#5a3c25', { ry: Math.PI / 2, rz: 0.2, seg: 16 });
    g.at = 4; // krk: osa y vede od kohoutku k týlu
    g.cyl(0, -2, 0, 3, 1.9, 9.4, 10, coat, { oval: 0.68 }); for (let i = 0; i < 6; i++) g.box(-2.5 + i * 0.16, 0.6 + i * 1.3, 0, 1.4, 1.7, 0.9, mane, { skip: '' });
    g.in(0.4, 7.6, 0, 0, () => {
      g.ball(0, 0, 0, 2.4, 2.4, 1.9, coat, { seg: 10 }); g.rod([0.4, 0, 0], [5.6, -3, 0], 1.95, coat, { r1: 1.35, seg: 10 }); g.ball(6, -3.2, 0, 1.6, 1.45, 1.4, pale, { seg: 9 });
      for (const s of [-1, 1]) { g.rod([-0.6, 1.6, 0.9 * s], [-1.5, 7.2, 2.2 * s], 0.85, coat, { r1: 0.3, seg: 6 }); g.ball(1.6, 0.6, 1.55 * s, 0.5, 0.55, 0.35, '#140d09', { seg: 6, shine: 1 }); g.ball(7.2, -2.9, 0.6 * s, 0.25, 0.3, 0.25, '#2a1c16', { seg: 5 }); }
      g.with(new T.Matrix4().makeRotationZ(1.05), () => g.ring(0, -4, 0, 1.75, 0.3, '#5a3c25', { rx: Math.PI / 2 }));
    });
    g.at = 5; g.cyl(0, 0, 0, 0.6, 0.45, 6, 6, coat); g.ball(0, 7, 0, 0.9, 1.9, 0.9, mane, { seg: 7 });
    for (let i = 0; i < 4; i++) { const a = 6 + i * 2; limb(g, a, 5, i < 2 ? 1.6 : 2.1, 1.05, coat); g.at = a + 1; g.ball(0, 0, 0, 1.1, 1.2, 1.05, coat, { seg: 7 }); g.cyl(0, 0, 0, 0.95, 0.75, 4.4, 7, pale); g.cyl(0, 4.1, 0, 0.9, 1.15, 1.3, 8, '#2b211b'); }
    // Náklad: každá surovina má svou třetinu korby
    g.at = 14; for (const z of [-2.8, 2.8]) { g.lathe(0, 0, z, [[1.9, 0], [2.5, 2], [2.7, 3.8], [2.2, 3.6]], 12, '#b98a4c', { paint: (s, i) => ((s + i) % 2 ? '#a87539' : '#cf9f5e') }); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = Math.sqrt(i / 9) * 2; g.ball(Math.cos(a) * d, 4.6 - d * 0.4, z + Math.sin(a) * d, 0.75, 0.75, 0.75, i % 4 ? '#c21f45' : '#e65377', { seg: 5, shine: 0.8 }); } }
    g.at = 15; for (let i = 0; i < 3; i++) for (let k = 0; k < 3 - i; k++) { const x = (k - (2 - i) / 2) * 2.1; g.cyl(x, 1 + i * 1.8, -5.6, 1.02, 1.02, 11.2, 8, '#7a5230', { rx: Math.PI / 2, j: 0.12 }); for (const s of [-1, 1]) g.cyl(x, 1 + i * 1.8, s > 0 ? 5.6 : -5.75, 0.85, 0.85, 0.15, 8, '#dcb27a', { rx: Math.PI / 2 }); }
    g.at = 16; for (const z of [-2.8, 2.8]) { g.ball(0, 2, z, 2.5, 2.4, 2.5, '#b39763', { seg: 9 }); for (let i = 0; i < 5; i++) g.rock(Math.cos(i * 1.26) * 1.1, 4.2, z + Math.sin(i * 1.26) * 1.1, 0.85, 0.75, 0.85, i % 2 ? '#f2b92c' : '#ffd95e', { shine: 1 }); }
    return g.build();
  }
  // s.load = náklad podle surovin; bez něj (obrázek v panelu) je vůz plný
  function poseCart(m, s) {
    const walk = s.act === 'walk', ph = s.t * Math.PI * 2, bob = walk ? Math.sin((s.roll || 0) * 8) * 0.2 : 0, a = -(s.roll || 0) / (CART_WHEEL * SCALE), cy = 12.3 + (walk ? Math.abs(Math.sin(ph)) * 0.5 : Math.sin(ph) * 0.1);
    m[0].makeTranslation(0, bob, 0);
    [1, -1].forEach((k, i) => { m[i + 1].makeRotationZ(a); m[i + 1].setPosition(AXLE, CART_WHEEL, 8.3 * k); });
    m[3].makeTranslation(DONKEY, cy, 0);
    const base = [DONKEY + 6.4, cy + 1.6, 0], nod = Math.sin(ph) * (walk ? 0.12 : 0.05), dock = [DONKEY - 9, cy + 1.8, 0];
    aim(m[4], base, [base[0] + 0.62 + nod, base[1] + 0.8, 0], 0, [1, -0.7, 0]);
    aim(m[5], dock, [dock[0] - 0.35, dock[1] - 1, Math.sin(ph) * 0.25], 0, [-1, 0, 0]);
    for (let i = 0; i < 4; i++) {
      const front = i < 2, k = i % 2 ? -1 : 1, h = [DONKEY + (front ? 5.4 : -6.6), cy - 1.6, 2.1 * k], p = ph + (front === k > 0 ? 0 : Math.PI); // klus: nohy jdou křížem
      const foot = walk ? [h[0] - Math.cos(p) * 4.6, Math.max(0, Math.sin(p)) * 2.8, h[2]] : [h[0] + (i === 3 ? 0.8 : 0), 0, h[2]];
      const bend = joint(h, foot, 5.5, [front ? 1 : -1, 0, 0]); aim(m[6 + i * 2], h, bend, 5, [1, 0.2, 0]); aim(m[7 + i * 2], bend, foot, 5.4, [1, 0.2, 0]);
    }
    CARGO.forEach((k, i) => {
      const n = s.load ? s.load[k] || 0 : 60, b = m[14 + i];
      if (n < 1) b.copy(ZERO); else { b.makeScale(1, 0.6 + 0.4 * Math.min(1, n / 20), 1); b.setPosition(-17.2 + i * 5.8, 8.9 + bob, 0); }
    });
  }

  function sword(g, country) {
    if (country === 'jp') { katana(g, 2); return; }
    g.cyl(0, -1.7, 0, 0.45, 0.45, 3, 6, LEATHER); g.ball(0, -2, 0, 0.75, 0.75, 0.75, GOLD, { shine: 1, seg: 6 }); g.box(0, 1.6, 0, 4.6, 0.7, 0.9, GOLD, { shine: 0.9, skip: '' });
    if (country === 'os') for (let i = 0; i < 5; i++) g.box(-0.1 + i * i * 0.13, 3.2 + i * 2.3, 0, 1.4 - i * 0.12, 2.7, 0.35, '#e6ecef', { shine: 1, skip: '', rz: -i * 0.11 }); else { g.box(0, 7.2, 0, 1.35, 11, 0.4, '#e6ecef', { shine: 1, skip: '' }); g.cyl(0, 12.7, 0, 0.75, 0.05, 1.8, 4, '#e6ecef', { shine: 1, oval: 0.4 }); }
  }
  // Výstroj jezdce; na zemi stojící vojáky řeší model()
  function riderGear(g, type, country, team) {
    g.at = B.chest;
    if (country === 'cz') { for (const s of [1, -1]) g.box(3 * s, 3.6, 0, 0.55, 8.4, 3.9, '#f2ead8', { skip: '' }); emblemPlate(g, country, 3.35, 4.2); for (const s of [-1, 1]) g.ball(0, 7.2, 4.4 * s, 1.8, 1.4, 1.8, STEEL, { shine: 0.8, seg: 8 }); }
    if (country === 'fr') { emblemPlate(g, country, 3.2, 4.2); g.ring(0, 8.1, 0, 2.5, 0.9, team.dark, { rx: Math.PI / 2 }); g.in(-3.1, 3.6, 0, 0, () => { g.box(0, 0, 0, 0.6, 9.4, 7.4, team.dark, { skip: '', taper: 0.72 }); g.box(-0.1, -4.6, 0, 0.6, 0.7, 7.5, GOLD, { skip: '' }); }, 0, -0.3); }
    if (country === 'os') { for (const y of [1.6, 3.3, 5, 6.6]) g.box(3.15, y, 0, 0.35, 0.45, 3.4, GOLD, { shine: 0.9, skip: '' }); g.ball(-2.4, 4.6, 0, 1.7, 5.4, 4.2, '#c98a3e', { seg: 9 }); for (let i = 0; i < 9; i++) g.ball(-3.7, 1.6 + (i % 5) * 1.6, ((i * 1.7) % 5) - 2.5, 0.5, 0.55, 0.5, '#3a2415', { seg: 5 }); } // kožešina přes záda
    if (country === 'jp') { // praporec na zádech
      g.rod([-3.6, 0, 0], [-4.4, 25, 0], 0.32, WOOD); g.rod([-4.4, 24.6, 0], [-4.4, 24.6, 5.4], 0.24, WOOD);
      g.box(-4.2, 17.6, 2.8, 0.3, 13.6, 5, team.color, { skip: '' }); for (const y of [11, 24]) g.box(-4.2, y, 2.8, 0.36, 0.7, 5.05, '#f6efe2', { skip: '' }); for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.ball(-4.2 + s * 0.18, 18.6 + Math.cos(a) * 1.05, 2.8 + Math.sin(a) * 1.05, 0.12, 0.75, 0.75, '#fbe9ee', { seg: 5 }); }
    }
    g.at = B.a;
    if (country === 'jp') { g.cyl(0, -9, 0, 0.5, 0.42, 27, 6, '#7d2b22'); g.cyl(0, 17.6, 0, 0.6, 0.6, 1.2, 7, GOLD, { shine: 1 }); g.cyl(0, 18.6, 0, 0.85, 0.05, 5.4, 4, '#eef3f6', { shine: 1, oval: 0.4 }); } else if (country === 'cz') { g.cyl(0, -9, 0, 0.5, 0.42, 26, 6, WOOD); g.cyl(0, 17, 0, 1.05, 0.05, 4, 4, '#e6ecef', { shine: 1, oval: 0.45 }); g.plate([[-0.4, 16], [-0.4, 11.8], [-6.6, 13.2], [-4.6, 14.2], [-6.6, 15.4]], -0.12, 0.12, team.color); } else sword(g, country);
    if (country !== 'fr' && country !== 'jp') { // štít je vidět i zezadu, proto má dřevěný rub
      g.at = B.b; g.in(0, 0, 0, 0, () => { shieldModel(g, country, team); if (country === 'os') g.cyl(0, 0, -0.5, 5.3, 5.3, 0.4, 18, WOOD, { rx: Math.PI / 2 }); else g.plate([[-3.7, 4.9], [-3.7, 0], [-2.9, -3.3], [0, -6.6], [2.9, -3.3], [3.7, 0], [3.7, 4.9]], -0.7, -0.4, WOOD); }, 0, 0, 0.82);
    }
    for (const b of [B.c, B.d]) { g.at = b; g.cyl(0, 0, 0, 0.26, 0.26, 10, 4, LEATHER); } // otěže, délka 10
  }

  // Rytíř: plátová zbroj, erbovní suknice, dlouhý dřevec a štít
  function knightGear(g, type, country, team) {
    g.at = B.chest;
    for (const s of [1, -1]) g.box(3 * s, 3.4, 0, 0.6, 8.2, 4.2, team.color, { skip: '' });
    emblemPlate(g, country, 3.4, 4.2); g.ring(0, 8.2, 0, 2.1, 0.8, '#8f969c', { rx: Math.PI / 2, shine: 0.7 });
    for (const s of [-1, 1]) { g.ball(0, 7.3, 4.6 * s, 2.3, 1.8, 2.1, STEEL, { shine: 1, seg: 7 }); g.ball(0, 5.9, 5.2 * s, 2, 1.4, 1.5, '#aab3ba', { shine: 1, seg: 6 }); }
    for (const b of [B.foreR, B.foreL]) { g.at = b; g.ball(0, 0, 0, 1.9, 1.7, 1.9, STEEL, { shine: 1, seg: 6 }); g.cyl(0, 3.4, 0, 1.45, 1.9, 1.3, 9, STEEL, { shine: 1 }); }
    for (const b of [B.shinR, B.shinL]) { g.at = b; g.ball(0.3, 0, 0, 2, 1.9, 1.9, STEEL, { shine: 1, seg: 6 }); g.ball(0.9, 5.6, 0, 2.6, 1.15, 1.45, '#aab3ba', { shine: 1, seg: 6 }); }
    // Dřevec s chráničem ruky a točenými pruhy
    g.at = B.a; g.cyl(0, -10, 0, 0.75, 0.7, 9, 8, WOOD); g.cyl(0, 1.2, 0, 2.3, 0.8, 2.2, 10, STEEL, { shine: 1 });
    for (let i = 0; i < 7; i++) g.cyl(0, 3 + i * 3, 0, 0.8 - i * 0.05, 0.75 - i * 0.05, 3.05, 8, i % 2 ? '#f4efe2' : team.color);
    g.cyl(0, 24, 0, 0.8, 0.05, 3.8, 4, '#e6ecef', { shine: 1, oval: 0.5 }); g.plate([[-0.3, 23], [-0.3, 18.4], [-7.4, 19], [-5, 20.7], [-7.4, 22.4]], -0.14, 0.14, team.color); g.box(-2.6, 20.7, 0, 1, 1.8, 0.5, GOLD, { skip: '' });
    g.at = B.b; g.in(0, 0, 0, 0, () => { shieldModel(g, country, team); g.plate([[-3.7, 4.9], [-3.7, 0], [-2.9, -3.3], [0, -6.6], [2.9, -3.3], [3.7, 0], [3.7, 4.9]], -0.7, -0.4, WOOD); }, 0, 0, 0.9);
    for (const b of [B.c, B.d]) { g.at = b; g.cyl(0, 0, 0, 0.26, 0.26, 10, 4, LEATHER); }
  }
  // Dlouhá čabraka a plechová maska rytířského koně
  function barding(g, team) {
    const fold = blend(team.color, '#000000', 0.18);
    g.at = H.body;
    for (const s of [-1, 1]) for (const [x0, n] of [[-11.4, 4], [3.4, 3]]) for (let i = 0; i < n; i++) g.in(x0 + i * 2.5, -4.4, (5 + (i % 2) * 0.25) * s, 0, () => {
      g.box(0, 0, 0, 2.6, 8.6, 0.5, i % 2 ? fold : team.color, { skip: '' }); g.box(0, -4.5, 0, 2.62, 0.9, 0.6, GOLD, { skip: '' });
      if (i === 1) { g.box(0, 0.4, 0.35 * s, 0.6, 2.6, 0.2, GOLD, { skip: '' }); g.box(0, 0.2, 0.35 * s, 1.8, 0.6, 0.2, GOLD, { skip: '' }); }
    }, -0.1 * s);
    g.with(new T.Matrix4().makeScale(1, 1, 0.94), () => { g.ball(-9.6, 0.6, 0, 4.6, 5.6, 5.5, team.color, { seg: 9 }); g.ball(8, 0.4, 0, 4.9, 5.6, 5.4, team.color, { seg: 9 }); });
    g.at = H.neck; g.cyl(0.1, -1.6, 0, 5, 3, 11.4, 12, team.color, { oval: 0.68 }); g.cyl(0.1, 9.6, 0, 3.1, 3, 0.8, 12, GOLD, { oval: 0.7 });
    g.at = H.head; g.box(1.75, 3.6, 0, 0.6, 7.4, 2.6, STEEL, { skip: '', shine: 1, rz: 0.12 }); g.ball(1.9, 1.2, 0, 0.9, 1.6, 1.7, STEEL, { shine: 1, seg: 6 }); g.cyl(2.4, 1.4, 0, 0.45, 0.05, 3, 6, GOLD, { shine: 1, rz: -1.2 });
  }

  function horseModel(g, h, country, team) {
    if (h.armored) barding(g, team);
    const dark = blend(h.coat, '#000000', 0.22), eye = '#140d09';
    g.at = H.body;
    g.in(0, 0, 0, 0, () => g.with(new T.Matrix4().makeScale(1, 1, 0.88), () => g.lathe(0, 0, 0, [[0.1, -13.4], [3, -12.9], [4.7, -10.6], [5.3, -7.4], [4.9, -2.5], [5, 2.5], [5.3, 6.5], [4.6, 9.8], [2.6, 11.8], [0.1, 12.3]], 16, h.coat)), 0, -Math.PI / 2);
    if (!h.armored) for (const s of [-1, 1]) { g.ball(-8.4, -0.6, 2.3 * s, 4.6, 5.6, 2.7, h.coat, { seg: 10 }); g.ball(7, -0.8, 2.2 * s, 3.8, 5, 2.6, h.coat, { seg: 10 }); }
    // Čabraka v barvě země, sedlo a třmeny
    const cloth = (x0, x1, r, low, color, o) => g.in((x0 + x1) / 2, 0, 0, 0, () => { for (let i = 0; i < 9; i++) { const a = -low + (i + 0.5) * (2 * low / 9); g.box(0, Math.cos(a) * r, Math.sin(a) * r * 0.92, x1 - x0, 0.5, (2 * low / 9) * r * 1.02, color, { skip: '', rx: a, ...o }); } });
    cloth(-8.2, 5, 5.75, 1.75, team.color); cloth(-8.8, -8, 5.85, 1.78, GOLD); cloth(4.8, 5.5, 5.8, 1.78, GOLD);
    for (const s of [-1, 1]) { g.box(-1.6, -1.35, 5.25 * s, 13.6, 0.8, 0.6, GOLD, { skip: '' }); if (country === 'fr') for (const x of [-6, 3]) { g.box(x, 1.4, 5.6 * s, 0.7, 2.4, 0.3, GOLD, { skip: '' }); g.box(x, 1.2, 5.6 * s, 1.9, 0.6, 0.3, GOLD, { skip: '' }); } if (country === 'os' || country === 'jp') for (let i = 0; i < 6; i++) g.rod([-7.4 + i * 2.4, -1.6, 5.2 * s], [-7.4 + i * 2.4, -3.6, 5.1 * s], 0.45, i % 2 ? '#f3ead2' : GOLD, { r1: 0.25 }); }
    g.ball(-1.4, 5.7, 0, 4.4, 1, 3.4, LEATHER, { seg: 10 }); g.ball(-5, 6.8, 0, 1, 1.8, 3, LEATHER, { seg: 8 }); g.ball(2.4, 6.6, 0, 0.9, 1.5, 1.6, LEATHER, { seg: 8 });
    for (const s of [-1, 1]) { g.rod([0.6, 4.6, 4.7 * s], [1.3, -2.4, 6.3 * s], 0.3, LEATHER); g.ring(1.3, -3.4, 6.3 * s, 1.3, 0.28, '#8d979d', { shine: 0.8, ry: Math.PI / 2 }); }
    g.ring(9.4, 1.2, 0, 4.7, 0.42, LEATHER, { ry: Math.PI / 2, rz: 0.25, seg: 16 });
    // Krk: osa y vede od kohoutku k týlu, x je hrdlo
    g.at = H.neck;
    g.cyl(0, -2.6, 0, 4.5, 2.35, 14.2, 12, h.coat, { oval: 0.62 });
    for (let i = 0; i < 9; i++) g.box(-3.9 + i * 0.26, 0.4 + i * 1.45, i % 2 ? 0.35 : -0.35, 2.1, 2.3, 1.1, h.mane, { skip: '', rz: 0.35 });
    // Hlava: osa y vede od týlu k nozdrám, x je čelo
    g.at = H.head;
    g.ball(-0.5, 1.2, 0, 2.6, 2.9, 2, h.coat, { seg: 10 }); g.cyl(0, 0.8, 0, 2.35, 1.4, 7.8, 10, h.coat, { oval: 0.78 }); g.ball(0, 8.6, 0, 1.6, 1.5, 1.35, blend(h.coat, '#2a1c16', 0.45), { seg: 9 });
    for (const s of [-1, 1]) { g.rod([-0.4, 0, 1.2 * s], [0.5, -3.4, 1.6 * s], 0.85, dark, { r1: 0.1 }); g.ball(1.1, 2.6, 1.55 * s, 0.5, 0.65, 0.4, eye, { seg: 6, shine: 1 }); g.ball(0.8, 9, 0.9 * s, 0.35, 0.4, 0.35, eye, { seg: 5 }); }
    g.rod([1.2, -1.2, 0], [2, 3, 0], 0.9, h.mane, { r1: 0.3 }); if (h.star) g.box(1.9, 5, 0, 0.4, 4, 0.9, '#f4efe4', { skip: '', rz: 0.12 });
    for (const [y, r] of [[2, 2.35], [6.4, 1.75]]) g.with(new T.Matrix4().makeScale(1, 1, 0.82), () => g.ring(0, y, 0, r, 0.3, LEATHER, { rx: Math.PI / 2 }));
    for (const s of [-1, 1]) g.ball(0, 7, 1.5 * s, 0.6, 0.6, 0.3, GOLD, { shine: 1, seg: 6 });
    if (country === 'os') { g.rod([-1.8, 3, 0], [-3.2, 7.4, 0], 0.9, team.color, { r1: 0.5 }); g.ball(-1.8, 2.6, 0, 0.8, 0.8, 0.8, GOLD, { shine: 1, seg: 6 }); }
    // Ocas: osa y vede dolů ke konečkům
    g.at = H.tail; g.cyl(0, -0.6, 0, 0.9, 1.7, 5.4, 8, h.mane); g.cyl(0, 4.6, 0, 1.7, 0.25, 8, 8, h.mane);
    for (let i = 0; i < 4; i++) {
      const front = i < 2, a = H.legs + i * 2;
      limb(g, a, 7, front ? 2.3 : 2.9, 1.35, h.coat);
      g.at = a + 1; g.ball(0, 0, 0, 1.45, 1.6, 1.35, h.coat, { seg: 8 }); g.cyl(0, 0, 0, 1.25, 0.95, 5, 8, blend(h.coat, h.socks, 0.35)); g.cyl(0, 3.6, 0, 1.02, 1.1, 2.4, 8, h.socks); g.cyl(0, 5.8, 0, 1.15, 1.65, 1.8, 9, '#2b211b');
    }
  }

  function emblemPlate(g, country, x, y) {
    const c = country === 'os' ? '#f6efdc' : GOLD;
    if (country === 'jp') { for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.ball(x, y + Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0.25, 0.68, 0.68, '#fbe9ee', { seg: 7 }); } g.ball(x + 0.15, y, 0, 0.25, 0.45, 0.45, c, { seg: 6, shine: 0.5 }); return; }
    if (country === 'cz') { for (const z of [-1.1, 0, 1.1]) g.box(x, y + (z ? 0.2 : 0.4), z, 0.3, z ? 1.6 : 2, 0.6, c, { skip: '', shine: 0.5 }); g.box(x, y - 0.9, 0, 0.3, 0.8, 3, c, { skip: '', shine: 0.5 }); } else if (country === 'fr') { g.box(x, y, 0, 0.3, 3.4, 0.8, c, { skip: '', shine: 0.5 }); g.box(x, y - 0.3, 0, 0.3, 0.6, 2.4, c, { skip: '', shine: 0.5 }); for (const s of [-1, 1]) g.box(x, y + 0.6, s, 0.3, 1.7, 0.6, c, { skip: '', rx: s * 0.4, shine: 0.5 }); } else g.ring(x, y, 0, 1.3, 0.35, c, { ry: Math.PI / 2, arc: 4.6, rz: 0.8 });
  }
  function shieldModel(g, country, team) { // z = ven od těla
    if (country === 'jp') { // dřevěná pavéza s květem
      g.box(0, -0.8, 0, 8, 12.6, 0.6, WOOD, { skip: '', j: 0.05 }); g.box(0, -0.8, 0.36, 7.2, 11.8, 0.2, team.color, { skip: '' }); for (const y of [4.2, -5.8]) g.box(0, y, 0.45, 8.1, 0.8, 0.3, '#2d2a33', { skip: '' });
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.ball(Math.sin(a) * 1.7, -0.8 + Math.cos(a) * 1.7, 0.45, 1.2, 1.2, 0.25, '#fbe9ee', { seg: 8 }); } g.ball(0, -0.8, 0.6, 0.7, 0.7, 0.3, GOLD, { seg: 7, shine: 1 }); return;
    }
    if (country === 'os') { g.in(0, 0, 0, 0, () => { g.lathe(0, 0, 0, [[5.4, -0.4], [5.4, 0.1], [4.6, 0.8], [2.6, 1.5], [0, 1.8]], 20, team.color, { paint: (s, i) => (i < 1 ? GOLD : i === 2 ? '#f3ead2' : team.color), shine: 0.35 }); g.ball(0, 1.8, 0, 1.2, 0.9, 1.2, GOLD, { shine: 1 }); }, Math.PI / 2); return; }
    const outline = (k) => { const p = [[-4.2, 5.4], [-4.2, 0], [-3.3, -3.6], [0, -7.4], [3.3, -3.6], [4.2, 0], [4.2, 5.4]]; return p.map(([a, b]) => [a * k, b * k]); };
    g.plate(outline(1), -0.4, 0.3, GOLD, { shine: 0.7 }); g.plate(outline(0.87), 0.2, 0.6, team.color);
    if (country === 'cz') { g.box(0, 2.9, 0.62, 7.1, 3.4, 0.2, '#f2ead8', { skip: '' }); for (const x of [-1.6, 0, 1.6]) g.box(x, x ? -0.2 : 0.2, 0.75, 0.9, x ? 2.6 : 3.4, 0.3, GOLD, { skip: '', shine: 0.7 }); g.box(0, -1.8, 0.75, 4.2, 1, 0.3, GOLD, { skip: '', shine: 0.7 }); } else { g.box(0, -0.6, 0.7, 1.1, 9, 0.3, '#f4efe2', { skip: '' }); g.box(0, 1.4, 0.7, 6.8, 1.1, 0.3, '#f4efe2', { skip: '' }); g.ball(0, 1.4, 0.9, 1, 1, 0.5, GOLD, { shine: 1 }); }
  }

  function head(g, o, skin, team, country, type) {
    const cloth = o.cloth || team.color, wrap = o.hat === 'scarf' || o.hat === 'veil' || o.hat === 'hood', hair = o.hair;
    g.cyl(-0.3, -5.2, 0, 1.35, 1.25, 3.4, 8, blend(skin, '#5a2a10', 0.2));
    if (o.hat !== 'greathelm') { // pod hrncovou přilbou hlava není vidět
      g.ball(0, 0, 0, 3.15, 3.5, 3, skin, { seg: 14 }); g.ball(0.7, -1.7, 0, 2.2, 1.7, 2.1, skin, { seg: 10 });
      g.ball(3.2, -0.3, 0, 0.65, 0.75, 0.5, blend(skin, '#a04a30', 0.18), { seg: 6 });
      for (const s of [-1, 1]) { g.ball(2.72, 0.55, 1.15 * s, 0.42, 0.55, 0.42, '#22150e', { seg: 6 }); g.box(2.8, 1.45, 1.2 * s, 0.4, 0.35, 1.2, hair, { skip: '' }); if (!wrap) g.ball(0, -0.1, 3 * s, 0.7, 0.9, 0.4, skin, { seg: 6 }); }
      if (o.woman) g.box(2.95, -1.75, 0, 0.3, 0.45, 1.1, '#b4483e', { skip: '' });
      if (o.beard) { g.ball(1.5, -2.4, 0, 2, 2.1, 2.3, hair, { seg: 9 }); g.box(3, -1.5, 0, 0.5, 0.5, 2, hair, { skip: '' }); }
      if (o.moustache) for (const s of [-1, 1]) g.rod([3.1, -1.2, 0], [2.6, -1.9, 1.9 * s], 0.42, hair, { r1: 0.12 });
      if (!wrap) g.ball(-0.75, 0.6, 0, 3.1, 3.45, 3.3, hair, { seg: 12 });
    }
    switch (o.hat) {
      case 'straw': g.lathe(0, 1.7, 0, [[7, -0.5], [7.1, 0], [3.7, 0.9], [3.4, 2.6], [2.4, 3.6], [0, 3.9]], 20, '#e2c06c', { paint: (s, i) => (s % 2 ? '#dcb65e' : '#ecd08a') }); g.lathe(0, 1.6, 0, [[3.6, 0], [6.9, -1]].reverse(), 20, '#9b7430'); g.ring(0, 2.9, 0, 3.55, 0.5, team.color, { rx: Math.PI / 2 }); break;
      case 'felt': g.lathe(0, 1.2, 0, [[4.6, 0], [4.7, 0.9], [3.9, 1.3], [3.5, 3.2], [2, 4.6], [0, 5]], 16, cloth); g.rod([-0.6, 2.6, 3.6], [-3.6, 7.6, 4], 0.45, '#f0e6cf', { r1: 0.1 }); g.ring(0, 2.4, 0, 3.9, 0.3, blend(cloth, '#000000', 0.5), { rx: Math.PI / 2 }); break;
      case 'scarf': case 'veil': case 'hood':
        g.ball(-0.7, 0.5, 0, 3.5, 3.9, 3.75, cloth, { seg: 14 }); g.ring(0.75, 0.1, 0, 3.15, 0.62, blend(cloth, '#000000', 0.12), { ry: Math.PI / 2, seg: 18 });
        if (o.hat === 'scarf') { g.ball(1.6, -3.4, 0, 1, 0.7, 1.1, cloth, { seg: 7 }); g.rod([-2.6, -0.6, 0], [-4.4, -4.8, 0], 2.2, cloth, { r1: 0.15, seg: 7 }); } else g.lathe(-1.2, -7.2, 0, [[4.8, 0], [4.4, 1.6], [3.3, 3.8], [2.9, 7]], 16, cloth);
        if (o.hat === 'hood') g.rod([-2.4, 2.4, 0], [-6.6, 1, 0], 1.8, cloth, { r1: 0.2, seg: 7 }); if (o.hat === 'veil') g.ring(-0.3, 2.3, 0, 3.45, 0.35, GOLD, { rx: Math.PI / 2, shine: 1 }); break;
      case 'coif': g.ball(-0.5, 0.9, 0, 3.5, 3.6, 3.55, cloth, { seg: 14 }); if (o.woman) { g.ring(0.6, 0.8, 0, 3.4, 0.45, '#ffffff', { ry: Math.PI / 2, seg: 18 }); g.ball(-3.2, 0.4, 0, 1.7, 1.8, 1.9, cloth, { seg: 9 }); } break;
      case 'braid': g.ring(-0.2, 1.9, 0, 3.05, 0.75, blend(hair, '#ffffff', 0.08), { rx: Math.PI / 2 }); for (let i = 0; i < 5; i++) g.ball(-3.3 - i * 0.12, -1.4 - i * 1.4, 0, 1 - i * 0.08, 1, 1 - i * 0.08, i % 2 ? hair : blend(hair, '#ffffff', 0.1), { seg: 7 }); g.ring(-3.9, -7.6, 0, 0.7, 0.35, team.color, { rx: Math.PI / 2 }); break;
      case 'turban': for (const [y, r] of [[1.4, 3.3], [2.4, 3.2], [3.4, 2.5]]) g.ring(-0.1, y, 0, r, 1.15, y === 2.4 ? blend(cloth, '#b09a70', 0.25) : cloth, { rx: Math.PI / 2, rz: 0.08, seg: 16 }); g.ball(0, 3.6, 0, 2.2, 2.4, 2.2, '#b23a2e', { seg: 9 }); break;
      case 'fez': g.cyl(0, 1.3, 0, 3.45, 2.7, 4.7, 14, '#b23a2e'); g.rod([0, 6, 0], [-2.8, 5.4, 1], 0.2, '#22150e'); g.rod([-2.8, 5.4, 1], [-3.2, 2.8, 1.2], 0.35, '#22150e'); break;
      case 'kasa': g.lathe(0, 1.2, 0, [[7, -0.6], [7.1, -0.2], [4.6, 1.7], [2.2, 3.5], [0, 4.7]], 20, '#dcc07a', { paint: (s) => (s % 2 ? '#d3b468' : '#e6cf92') }); g.lathe(0, 1, 0, [[1, 2.2], [6.9, -0.5]], 20, '#94753a'); for (const s of [-1, 1]) g.rod([0.6, 1, 3.1 * s], [1.6, -3.2, 0.7 * s], 0.2, team.color); break;
      case 'topknot': g.ball(-1.5, 3.6, 0, 1.5, 0.8, 0.9, hair, { seg: 8 }); g.ring(-1.9, 3.7, 0, 0.7, 0.28, '#f3ead2', { ry: Math.PI / 2 }); g.ring(-0.1, 1.7, 0, 3.3, 0.42, '#f3ead2', { rx: Math.PI / 2 }); break;
      case 'bun': g.ball(-1.7, 3.5, 0, 2, 1.7, 2, hair, { seg: 10 }); for (const s of [-1, 1]) g.ball(-0.4, 0.9, 2.6 * s, 2.3, 2.6, 1.4, hair, { seg: 9 }); g.rod([-2, 3.6, -3.4], [-1.6, 4.4, 3.4], 0.22, GOLD, { shine: 1 }); for (let i = 0; i < 5; i++) g.ball(-0.6 + Math.cos(i * 1.257) * 0.6, 3.9 + Math.sin(i * 1.257) * 0.6, 2.3, 0.5, 0.5, 0.35, '#f3b6c8', { seg: 6 }); break;
      case 'jingasa': g.lathe(0, 1.5, 0, [[5.7, -0.6], [5.8, -0.2], [3.7, 1.2], [1.6, 2.7], [0, 3.3]], 18, '#35323b', { shine: 0.8 }); g.ring(0, 1.1, 0, 5.7, 0.25, GOLD, { rx: Math.PI / 2, shine: 1, seg: 18 }); g.ball(3.9, 2.6, 0, 0.4, 0.8, 0.8, GOLD, { shine: 1, seg: 7 }); break;
      case 'kabuto': { // přilba se zlatým půlměsícem a ochranou šíje
        const plate = blend(team.color, '#1d1620', 0.35); g.lathe(0, 1.2, 0, [[3.8, 0], [3.8, 1.2], [3.1, 3], [1.6, 4.2], [0, 4.6]], 16, '#35323b', { shine: 1, paint: (s) => (s % 4 ? '#35323b' : '#57525f') }); g.ball(0, 5.8, 0, 0.6, 0.5, 0.6, GOLD, { shine: 1, seg: 7 });
        for (let i = 0; i < 4; i++) for (let k = 0; k < 7; k++) { const a = Math.PI + (k - 3) * 0.52, r = 3.9 + i * 0.5; g.in(Math.cos(a) * r, 0.9 - i * 1.15, Math.sin(a) * r, -a, () => { g.box(0, 0, 0, 0.45, 1.2, r * 0.54, plate, { skip: '', shine: 0.5, rz: 0.35 }); g.box(0.2, -0.45, 0, 0.3, 0.24, r * 0.5, '#f0d9a0', { skip: '', rz: 0.35 }); }); }
        g.box(3.9, 1.6, 0, 1.7, 0.4, 4.4, '#35323b', { skip: '', shine: 0.8, rz: -0.25 });
        for (const s of [-1, 1]) { g.rod([4, 2.4, 0], [4.3, 3.9, 2.5 * s], 0.5, GOLD, { shine: 1, r1: 0.42 }); g.rod([4.3, 3.9, 2.5 * s], [4.2, 7, 3.6 * s], 0.42, GOLD, { shine: 1, r1: 0.08 }); }
        break;
      }
      case 'helmet': if (country === 'jp') { g.lathe(0, 1.3, 0, [[5.6, -0.7], [5.7, -0.3], [3.7, 1.1], [1.6, 2.8], [0, 3.4]], 18, STEEL, { shine: 1, paint: (s) => (s % 3 ? STEEL : '#a9b2b9') }); g.ring(0, 0.8, 0, 5.6, 0.25, GOLD, { rx: Math.PI / 2, shine: 1, seg: 18 }); g.ball(3.7, 2.5, 0, 0.4, 0.9, 0.9, team.color, { seg: 7 }); g.lathe(-1.3, -5, 0, [[4.1, 0], [3.3, 2], [2.9, 5.4]], 14, '#4a4652'); } else if (country === 'os') { g.lathe(0, 0.6, 0, [[3.6, 0], [3.6, 1.4], [2.8, 3.4], [1.2, 5.2], [0.4, 6.6], [0, 8.2]], 16, STEEL, { shine: 1, paint: (s) => (s % 2 ? STEEL : '#aeb7be') }); g.ring(0, 1.1, 0, 3.5, 0.85, '#f3ecda', { rx: Math.PI / 2 }); } else { g.lathe(0, 1.4, 0, [[3.7, 0], [3.6, 1.2], [2.8, 2.9], [1.4, 3.9], [0, 4.2]], 16, STEEL, { shine: 1 }); g.ring(0, 1.7, 0, 3.6, 0.42, country === 'fr' ? GOLD : '#8d979d', { rx: Math.PI / 2, shine: 1 }); if (country === 'fr') g.box(3.5, 0, 0, 0.5, 2.6, 0.9, STEEL, { shine: 1, skip: '' }); else for (let i = 0; i < 8; i++) { const a = i * 0.785; g.box(Math.cos(a) * 3.6, 1.7, Math.sin(a) * 3.6, 0.5, 0.5, 0.5, GOLD, { shine: 1, skip: '' }); } g.lathe(-1.5, -5.4, 0, [[4.2, 0], [3.4, 2], [2.9, 6]], 14, '#8f969c', { shine: 0.5 }); } break;
      case 'kettle': g.lathe(0, 1.1, 0, [[5.9, -0.9], [5.9, -0.5], [3.7, 0.5], [3.4, 2.2], [2.2, 3.8], [0, 4.4]], 18, STEEL, { shine: 1, paint: (s, i) => (i === 1 ? '#aab3b9' : STEEL) }); g.ring(0, 1.7, 0, 3.6, 0.3, '#7f888e', { rx: Math.PI / 2, shine: 1 }); break;
      case 'chaperon': g.ball(-0.6, 0.8, 0, 3.5, 3.6, 3.6, team.dark, { seg: 12 }); for (const y of [1.6]) g.ring(-0.1, y, 0, 3.3, 1.05, team.color, { rx: Math.PI / 2, rz: 0.12 }); g.rod([-1.6, 3, 2.4], [-6.4, 6.6, 3], 0.6, '#f0e6cf', { r1: 0.12 }); g.lathe(-1.3, -5.8, 0, [[4.4, 0], [3.4, 2], [2.9, 5]], 14, team.dark); break;
      case 'greathelm': // hrncová přilba s průzorem a chocholem
        g.lathe(0, 0, 0, [[3.1, -4.9], [3.65, -3.2], [3.7, 1], [3.5, 2.5], [2.2, 4.1], [0, 4.6]], 14, STEEL, { shine: 1 }); g.ring(0, 2.4, 0, 3.55, 0.33, GOLD, { rx: Math.PI / 2, shine: 1, seg: 14 });
        g.box(3.45, 0.7, 0, 0.6, 0.7, 3.8, '#1a1512', { skip: '' }); g.box(3.75, -1, 0, 0.45, 6.2, 0.8, GOLD, { skip: '', shine: 1 }); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) g.ball(3.45, -1.6 - i * 0.9, 1.3 * s, 0.3, 0.25, 0.25, '#1a1512', { seg: 5 });
        g.cyl(0, 4.6, 0, 0.8, 0.6, 1.3, 8, GOLD, { shine: 1 }); for (let i = 0; i < 7; i++) g.ball(-i * 1.05, 7 + Math.sin(i * 0.55) * 1.7 - i * 0.35, 0, 1.5 - i * 0.1, 1.5 - i * 0.1, 1.15 - i * 0.07, i % 2 ? '#f4efe2' : team.light, { seg: 5 }); break;
      case 'mitre': // vysoká bílá čapka se zlatým pruhem
        g.ring(-0.1, 1.7, 0, 3.15, 0.6, GOLD, { rx: Math.PI / 2, shine: 0.8, seg: 16 });
        for (const s of [1, -1]) g.lathe(0.5 * s, 1.6, 0, [[3.2, 0], [3.3, 2], [2.5, 4.6], [1.1, 6.8], [0, 7.6]], 14, '#f8f3e4');
        g.box(3.75, 4.4, 0, 0.35, 5, 0.8, GOLD, { skip: '', shine: 0.9, rz: 0.2 }); g.box(3.85, 4.4, 0, 0.35, 0.8, 2.4, GOLD, { skip: '', shine: 0.9, rz: 0.2 });
        for (const z of [-1, 1]) g.box(-3.7, -1.8, z, 0.4, 6.4, 1.1, team.color, { skip: '', rz: -0.12 }); break;
      case 'bork': g.cyl(0, 1.2, 0, 3.45, 3.2, 1.7, 14, GOLD, { shine: 0.8 }); g.lathe(0, 2.6, 0, [[3.2, 0], [3.1, 3.4], [2.9, 6.4], [2, 7.8], [0, 8.2]], 14, '#f6f0de'); g.box(-2.6, 5, 0, 1.5, 10.6, 5, '#efe7d2', { skip: '', rz: -0.26 }); g.box(3.4, 4.4, 0, 0.6, 3.4, 0.8, GOLD, { shine: 1, skip: '' }); break;
    }
  }

  // ---- pohyby ----
  const ez = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k, mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), ZERO = new T.Matrix4().makeScale(0, 0, 0);
  // Kost z bodu a směrem k b; fwd = kam míří její přední strana
  function aim(m, a, b, rest, fwd) {
    Y.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = Y.length() || 1; Y.divideScalar(len);
    X.set(fwd[0], fwd[1], fwd[2]); X.addScaledVector(Y, -X.dot(Y)); if (X.lengthSq() < 1e-6) X.set(Y.y, -Y.x, 0); X.normalize(); Z.crossVectors(X, Y);
    const s = rest ? len / rest : 1;
    m.set(X.x, Y.x * s, Z.x, a[0], X.y, Y.y * s, Z.y, a[1], X.z, Y.z * s, Z.z, a[2], 0, 0, 0, 1);
  }
  function joint(p, q, l, dir) { // loket nebo koleno
    const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), k = Math.sqrt(Math.max(0, l * l - (d * d) / 4));
    return [(p[0] + q[0]) / 2 + dir[0] * k, (p[1] + q[1]) / 2 + dir[1] * k, (p[2] + q[2]) / 2 + dir[2] * k];
  }

  // s = { type, act, t: fáze 0..1, time: s od začátku činnosti, tool, cargo, reload, woman }
  function pose(m, s) {
    const { type, act, t } = s, ph = t * Math.PI * 2, worker = type === 'vesnican', walk = act === 'walk', hit = act === 'work' || act === 'attack' || act === 'build', pick = worker && act === 'work' && s.tool === 'food', gun = type === 'kusnik' || type === 'janicar';
    const melee = hit && !gun && !pick, heavy = (worker && act === 'work') || type === 'cepnik' || type === 'samuraj';
    // Rozmach: nápřah, prudký úder, návrat (1 = dopad)
    const power = !melee ? 0 : t < 0.52 ? 1 - ez(t / 0.52) : t < 0.68 ? ((t - 0.52) / 0.16) ** 2 : 1;
    const breath = Math.sin(ph) * (act === 'stand' ? 0.25 : 0);
    const lean = pick ? 4 + Math.sin(ph) * 0.8 : melee ? (heavy ? -1 + power * 4.6 : -0.6 + power * 2.8) : walk ? (s.cargo === 'push' ? 3.6 : s.cargo === 'gold' ? 2.6 : 1.1) : 0;
    const twist = melee ? (0.5 - power) * 0.9 : walk ? Math.sin(ph) * 0.16 : gun && act === 'attack' ? 0.45 : 0;
    const drop = melee ? power * (heavy ? 1.6 : 0.8) : pick ? 2.2 : walk ? 0.6 - Math.abs(Math.sin(ph)) * 0.9 : 0;
    const hip = [melee ? power * 0.7 : 0, 11.4 - drop, 0], waist = [hip[0] + lean * 0.25, hip[1] + 3.1, 0], neck = [waist[0] + lean, waist[1] + 7.6 - Math.abs(lean) * 0.12 + breath, 0];
    const ct = Math.cos(twist), st = Math.sin(twist);
    aim(m[B.hips], hip, waist, 0, [ct, 0, (walk ? -0.5 : 0.3) * st]); if (s.woman && walk) { const q = Math.sin(ph) * 0.1; aim(m[B.hips], hip, [waist[0], waist[1], waist[2] + q * 3], 0, [1, 0, q]); }
    aim(m[B.chest], waist, neck, 0, [ct, 0, st]);
    const hd = [neck[0] + lean * 0.16 + 0.3, neck[1] + 5.4, 0], nod = melee || pick ? lean * 0.05 : 0; aim(m[B.head], hd, [hd[0] + nod, hd[1] + 1, 0], 0, [1, 0, 0]);

    const side = (k) => [k > 0 ? B.thighR : B.thighL, k > 0 ? B.shinR : B.shinL];
    for (const k of [1, -1]) {
      const c = Math.sin(ph) * k, h = [hip[0], hip[1] - 0.4, 1.9 * k];
      const foot = s.cargo === 'drive' ? [hip[0] + 7.6, hip[1] - 4.6, 2.2 * k] : walk ? [c * 5.2, 1.9 + Math.max(0, Math.cos(ph) * k) * 2.8, 1.9 * k] : hit ? [k * -3 + (heavy ? 0.6 : 0), 1.9, 2.7 * k] : [k * 0.5, 1.9, 2.1 * k], knee = joint(h, foot, 5.7, s.cargo === 'drive' ? [0.4, 1, 0.1 * k] : [1, 0.1, 0.12 * k]), [a, b] = side(k);
      aim(m[a], h, knee, 5.6, [1, 0.3, 0]); aim(m[b], knee, foot, 5.6, [1, walk ? 0.35 * Math.max(0, -c) : 0, 0.12 * k]);
    }

    const sh = (k) => [neck[0] - 0.2 - st * 4.4 * k, neck[1] - 0.6, 4.4 * k * ct], R = sh(1), L = sh(-1);
    let rh, lh, dir = null, face = [1, 0, 0];
    if (pick) { const u = (1 - Math.cos(ph)) / 2; rh = [lean + 10.5 - u * 5, 14.5 - u * 4 + Math.sin(ph * 2), 3.4 - u * 4]; lh = [lean + 5, 9.6, -3]; } else if (melee) {
      const an = heavy ? 2 - power * (s.tool === 'gold' ? 2.45 : 2.2) : 1.9 - power * 2, r = heavy ? 8 : 8.4;
      rh = [R[0] + Math.cos(an) * r, R[1] + Math.sin(an) * r, heavy ? 1.4 : 3 - power * 1.6];
      const w = an + (heavy ? 0.75 : 0.95) * (1 - power) + (s.tool === 'gold' ? -0.1 : heavy ? 0.1 : 0.25); dir = [Math.cos(w), Math.sin(w), 0]; face = [Math.sin(w), -Math.cos(w), 0];
      lh = heavy ? [rh[0] - dir[0] * 3.6, rh[1] - dir[1] * 3.6, -0.6] : act === 'build' ? [lean + 6.8, 13.6, -2.6] : type === 'pesak' ? [6.4 - power * 2, 15.4, -4.6] : [lean + 3, 14.5, -5];
    } else if (gun && act === 'attack') {
      const T0 = s.time, r = s.reload, load = ez((T0 - 0.25) / 0.3) * (1 - ez((T0 - (r - 0.55)) / 0.35)), kick = Math.max(0, 1 - T0 / 0.22), hy = neck[1] + 1.4, jan = type === 'janicar';
      const aR = [4.6 - kick * 1.6, hy, 1.7], aL = [jan ? 10 - kick * 1.5 : 8.6 - kick, hy - 0.4 + kick * 0.6, 0.3], cr = Math.sin(T0 * 9);
      rh = mix3(aR, jan ? [5.4, 17.5 + cr * 2.4, 1.2] : [4.6, 13.4 + cr * 1.6, 1.6], load); lh = mix3(aL, jan ? [5.6, 11, -1.4] : [7.4, 9.4, -1], load);
      dir = jan ? mix3([1, 0.02 + kick * 0.18, -0.09], [0.12, 1, 0], load) : mix3([1, kick * 0.12, -0.08], [0.55, -0.85, 0], load); face = jan ? mix3([0, 1, 0], [-1, 0.1, 0], load) : mix3([0, 1, 0], [0.8, 0.5, 0], load);
      if (jan) s.grip = mix3(aR, [5.6, 9, -0.6], load);
    } else if (s.cargo === 'drive') { rh = [7.4, 16.6 + breath, 1.9]; lh = [7.4, 16.6 + breath, -1.9]; } else if (s.cargo === 'push') { rh = [neck[0] + 6.6, 14.2, 3.4]; lh = [neck[0] + 6.6, 14.2, -3.4]; } else if (s.cargo === 'wood') { rh = [neck[0] + 4.6, neck[1] + 1.4, 4.6]; lh = [1.4 + Math.sin(ph) * 3.6, 12, -5.4]; } else if (s.cargo === 'gold') { rh = [neck[0] + 3.4, neck[1] - 1.4, 2.4]; lh = [neck[0] + 3.6, neck[1] - 2.4, -2.2]; } else if (s.cargo === 'food') { rh = [lean + 6, 13.6 - drop, 3.4]; lh = [lean + 6, 13.6 - drop, -3.4]; } else {
      const q = walk ? Math.sin(ph) * 4.4 : 0; rh = [1.4 - q, 11.8 + Math.abs(q) * 0.3 + breath, 5.3]; lh = [1.4 + q, 11.8 + Math.abs(q) * 0.3 + breath, -5.3];
      if (type === 'pesak') { rh = [4.4 - q * 0.4, 12.6, 5.4]; dir = [0.45, 0.9, 0.12]; face = [0.9, -0.45, 0]; lh = [4.6 + q * 0.2, 14, -5.4]; }
      if (type === 'cepnik') { rh = [4.6, 14.6 - q * 0.12, 3.6]; dir = [-0.34, 0.94, 0.16]; lh = [5.8, 11, 0.8]; }
      if (type === 'samuraj') { rh = [5.4, 12.4 - Math.abs(q) * 0.1, 2.4]; dir = [0.62, 0.78, -0.12]; face = [0.78, -0.62, 0]; lh = [rh[0] - dir[0] * 3.4, rh[1] - dir[1] * 3.4, rh[2] - 1.6]; }
      if (type === 'kusnik') { rh = [4.4, 12.4 + q * 0.15, 3.6]; lh = [7, 15.4 + q * 0.15, -1.6]; dir = [0.42, 0.72, -0.62]; face = [0.8, -0.2, 0.4]; }
      if (type === 'knez') { // opírá se o hůl; při přesvědčování ji zvedne a druhou rukou žehná
        rh = act === 'pray' ? [6, 17 + Math.sin(ph) * 0.8, 3.6] : [5.4, 13.6 + Math.abs(q) * 0.2, 4.4]; dir = act === 'pray' ? [0.12, 1, 0] : [walk ? 0.12 - q * 0.03 : 0, 1, 0];
        if (act === 'pray') lh = [6.6, 21 + Math.sin(ph + 1) * 1.1, -3.6];
      }
      if (type === 'janicar') { rh = [4, 12.4, 4.4]; dir = [-0.3, 0.95, 0.06]; face = [1, 0.3, 0]; }
    }
    // Ruka nedosáhne dál, než jak je dlouhá
    const arm = (k, S, H, a, b) => {
      const d = Math.hypot(H[0] - S[0], H[1] - S[1], H[2] - S[2]), q = Math.min(1, 10.3 / d), E = [S[0] + (H[0] - S[0]) * q, S[1] + (H[1] - S[1]) * q, S[2] + (H[2] - S[2]) * q], el = joint(S, E, 5.25, [-0.35, -0.72, 0.6 * k]);
      aim(m[a], S, el, 5.2, [1, 0, 0]); aim(m[b], el, E, 5.25, [1, 0.4, 0]); return E;
    };
    rh = arm(1, R, rh, B.armR, B.foreR); lh = arm(-1, L, lh, B.armL, B.foreL);

    for (const b of [B.a, B.b, B.c, B.d, B.e, B.f]) m[b].copy(ZERO);
    const along = (o, d) => [o[0] + d[0], o[1] + d[1], o[2] + d[2]];
    if (worker) {
      if (dir) aim(m[act === 'build' ? B.c : s.tool === 'gold' ? B.b : act === 'work' ? B.a : B.c], rh, along(rh, dir), 0, face);
      if (pick) aim(m[B.d], [lean + 5.4, 8.6, -1.6], [lean + 5.4, 9.6, -1.6], 0, [1, 0, 0]);
      if (s.cargo === 'food') aim(m[B.d], [lean + 6.8, 14 - drop, 0], [lean + 6.8, 15 - drop, 0], 0, [1, 0, 0]);
      if (s.cargo === 'wood') aim(m[B.e], [neck[0] - 0.6, neck[1] + 2.2, 4.8], [neck[0] - 0.8, neck[1] + 3.2, 4.8], 0, [1, 0.12, 0]);
      if (s.cargo === 'gold') aim(m[B.f], [neck[0] - 5.4, neck[1] - 3, 0], [neck[0] - 5, neck[1] - 2, 0], 0, [1, 0, 0]);
    } else if (s.cargo !== 'push') { // kdo tlačí vagón, má zbraň odloženou
      const o = s.grip || rh; s.grip = null; aim(m[B.a], o, along(o, dir || [0, 1, 0]), 0, face);
      if (type === 'pesak') { m[B.b].makeRotationY(act === 'attack' ? Math.PI / 2 + 0.5 : Math.PI * 0.8); m[B.b].setPosition(lh[0] + 1, lh[1] + 0.6, lh[2] - 1.3); }
      if (type === 'cepnik') { const e = [o[0] + dir[0] * 14, o[1] + dir[1] * 14, o[2] + dir[2] * 14], h = act === 'attack' ? [mix(-0.6, 0.75, power), mix(-0.5, -0.66, power), 0] : [walk ? Math.sin(ph) * 0.25 : 0, -1, 0]; aim(m[B.b], e, along(e, h), 0, [1, 0, 0]); }
    }
  }

  // Jezdec: nejdřív kůň, potom člověk v sedle
  function poseRider(m, s) {
    const { type, act, t } = s, ph = t * Math.PI * 2, walk = act === 'walk', hit = act === 'attack', lance = type === 'harcovnik' || type === 'kibamusa' || type === 'rytir';
    const power = !hit ? 0 : t < 0.52 ? 1 - ez(t / 0.52) : t < 0.68 ? ((t - 0.52) / 0.16) ** 2 : 1;
    const rock = walk ? Math.sin(ph + 0.6) * 0.075 : hit ? 0.05 * (1 - power) : 0, lift = walk ? 0.9 + Math.sin(ph) * 0.9 : Math.sin(ph) * 0.12;
    const cr = Math.cos(rock), sr = Math.sin(rock), cy = 15.6 + lift, on = (x, y, z) => [x * cr - y * sr, cy + x * sr + y * cr, z]; // bod na hřbetě
    aim(m[H.body], [0, cy, 0], on(0, 1, 0), 0, [cr, sr, 0]);
    const nodH = walk ? Math.sin(ph + 2.4) * 1.1 : Math.sin(ph) * 0.5, base = on(8.6, 2.6, 0), poll = walk ? [base[0] + 10, base[1] + 7.4 + nodH, 0] : [base[0] + 7.2, base[1] + 10 + nodH, 0];
    aim(m[H.neck], base, poll, 0, [1, -0.6, 0]);
    const nose = walk ? [poll[0] + 7, poll[1] - 5.4, 0] : [poll[0] + 5, poll[1] - 7.4, 0]; aim(m[H.head], poll, nose, 0, [1, 0.8, 0]);
    const dock = on(-12.4, 2.6, 0); aim(m[H.tail], dock, walk ? [dock[0] - 8, dock[1] - 2.6 + Math.sin(ph) * 1.6, Math.cos(ph) * 0.8] : [dock[0] - 2.6, dock[1] - 9, Math.sin(ph) * 1.8], 0, [-1, 0, 0]);
    for (let i = 0; i < 4; i++) {
      const front = i < 2, k = i % 2 ? -1 : 1, h = on(front ? 7.4 : -9, -1.2, 2.7 * k);
      // Cval: zadní nohy odrážejí skoro naráz, přední dopadají po nich
      const p = ph + (front ? 2.7 : 0) + (k > 0 ? 0 : 0.75), foot = walk ? [h[0] - Math.cos(p) * 8.4 + (front ? 1.4 : 0), Math.max(0, Math.sin(p)) * 5.4, h[2]] : [front ? 7.6 : -10.2, 0, 2.7 * k];
      if (!walk && i === 3) { foot[0] += 1.4; foot[1] += 0.5; } // odlehčená zadní noha
      const d = Math.hypot(foot[0] - h[0], foot[1] - h[1]), q = Math.min(1, 15 / d), f = [h[0] + (foot[0] - h[0]) * q, h[1] + (foot[1] - h[1]) * q, h[2]], bend = joint(h, f, 7.6, [front ? 1 : -1, 0, 0]), a = H.legs + i * 2;
      aim(m[a], h, bend, 7, [1, 0.2, 0]); aim(m[a + 1], bend, f, 7.6, [1, 0.2, 0]);
    }

    const seat = on(-1.4, 7.2, 0), lean = walk ? 2.4 : hit ? -0.8 + power * 3 : 0, twist = hit ? (0.5 - power) * 0.8 : 0, ct = Math.cos(twist), st = Math.sin(twist);
    const waist = [seat[0] + lean * 0.25, seat[1] + 3.1, 0], neck = [waist[0] + lean, waist[1] + 7.6 - Math.abs(lean) * 0.12, 0], hd = [neck[0] + lean * 0.16 + 0.3, neck[1] + 5.4, 0];
    aim(m[B.hips], seat, waist, 0, [1, 0, 0]); aim(m[B.chest], waist, neck, 0, [ct, 0, st]); aim(m[B.head], hd, [hd[0] + lean * 0.05, hd[1] + 1, 0], 0, [1, 0, 0]);
    for (const k of [1, -1]) { const h = [seat[0], seat[1] - 0.4, 1.9 * k], knee = on(2.8, 3.6, 5.9 * k), foot = on(1, -1.9, 6.4 * k); aim(m[k > 0 ? B.thighR : B.thighL], h, knee, 5.6, [1, 0.6, 0]); aim(m[k > 0 ? B.shinR : B.shinL], knee, foot, 5.6, [1, 0, 0.12 * k]); }

    const sh = (k) => [neck[0] - 0.2 - st * 4.4 * k, neck[1] - 0.6, 4.4 * k * ct], R = sh(1), L = sh(-1), rein = [neck[0] - lean * 0.4 + 5.6, seat[1] + 4.6, -1.6];
    let rh, dir, face;
    if (hit && lance) { rh = [R[0] - 3 + power * 8.4, R[1] - 3.4 + (1 - power) * 2, 5]; dir = [1, -0.3 - power * 0.12, -0.08]; face = [0.3, 1, 0]; } else if (hit) {
      const an = 1.9 - power * 2.3, w = an + 0.95 * (1 - power) + 0.15; rh = [R[0] + Math.cos(an) * 8.4, R[1] + Math.sin(an) * 8.4, 5 - power * 0.8]; dir = [Math.cos(w), Math.sin(w), 0.12]; face = [Math.sin(w), -Math.cos(w), 0];
    } else if (lance) { rh = [R[0] + 3.6, R[1] - 6, 6.4]; dir = walk ? [0.42, 0.9, 0.08] : [0.08, 1, 0.06]; face = [1, -0.2, 0]; } else { rh = [R[0] + 3.4, R[1] - 6.2, 6.2]; dir = walk ? [-0.35, 0.9, 0.22] : [0.3, 0.93, 0.2]; face = [0.9, -0.3, 0]; }
    const arm = (k, S, E, a, b) => { const d = Math.hypot(E[0] - S[0], E[1] - S[1], E[2] - S[2]), q = Math.min(1, 10.3 / d), e = S.map((v, i) => v + (E[i] - v) * q), el = joint(S, e, 5.25, [-0.35, -0.72, 0.6 * k]); aim(m[a], S, el, 5.2, [1, 0, 0]); aim(m[b], el, e, 5.25, [1, 0.4, 0]); return e; };
    rh = arm(1, R, rh, B.armR, B.foreR); const lh = arm(-1, L, rein, B.armL, B.foreL);
    for (const b of [B.e, B.f]) m[b].copy(ZERO);
    aim(m[B.a], rh, [rh[0] + dir[0], rh[1] + dir[1], rh[2] + dir[2]], 0, face);
    m[B.b].makeRotationY(Math.PI * 0.94); m[B.b].setPosition(L[0] + 1.6, L[1] - 4.6, -7.4);
    for (const [b, z] of [[B.c, 1.6], [B.d, -1.6]]) aim(m[b], lh, [poll[0] + (nose[0] - poll[0]) * 0.75, poll[1] + (nose[1] - poll[1]) * 0.75, z], 10, [0, 0, 1]);
  }

  // ---- jednotka ve scéně ----
  const geos = new Map(), ghosts = {}, IDENT = new T.Matrix4();
  VV.unitGeo = function (type, country, look = 0) { const k = `${type}|${country}|${look}`; let g = geos.get(k); if (!g) geos.set(k, (g = model(type, country, look))); return g; };
  // Obrys v barvě země je vidět, i když jednotku zakrývá dům nebo strom.
  const ghost = (country) => ghosts[country] || (ghosts[country] = VV.patch(new T.MeshBasicMaterial({ color: new T.Color(VV.COUNTRIES[country].light).lerp(new T.Color('#3a2a1c'), 0.35), depthFunc: T.GreaterDepth, depthWrite: false }), { basic: true, key: 'ghost', color: 'if (vWP.y < 0.1) discard;' }));

  class Figure {
    constructor(type, country, look = 0) {
      this.type = type; this.woman = type === 'vesnican' && !!LOOKS[VV.styleOf(country, type, look)][look].woman;
      const geo = VV.unitGeo(type, country, look), bones = Array.from({ length: OWN[type] ? OWN[type].BONES : VV.UNITS[type].hauler ? CART_BONES : VV.UNITS[type].crew ? 1 + WHEELS.length : VV.UNITS[type].mounted ? HORSE_BONES : BONES }, () => new T.Bone());
      this.skeleton = new T.Skeleton(bones, bones.map(() => IDENT)); this.m = bones.map((b) => b.matrixWorld);
      this.body = new T.SkinnedMesh(geo, VV.MAT.man); this.shade = new T.SkinnedMesh(geo, ghost(country));
      for (const b of [this.shade, this.body]) { b.bindMode = T.DetachedBindMode; b.bind(this.skeleton, IDENT); b.frustumCulled = false; }
      this.body.castShadow = this.body.receiveShadow = true; this.body.renderOrder = 10; this.shade.renderOrder = 5;
      this.root = new T.Group(); this.root.scale.setScalar(SCALE * (OWN[type] ? OWN[type].SIZE : 1)); this.root.add(this.shade, this.body);
    }
    pose(s) { s.type = this.type; s.woman = this.woman; (OWN[this.type] ? OWN[this.type].pose : this.type === 'kanon' ? poseCannon : VV.UNITS[this.type].hauler ? poseCart : VV.UNITS[this.type].crew ? poseWagon : VV.UNITS[this.type].mounted ? poseRider : pose)(this.m, s); }
    dispose() { this.skeleton.dispose(); }
  }
  VV.Figure = Figure;
})(globalThis.VV = globalThis.VV || {});
