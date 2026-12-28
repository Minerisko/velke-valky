// Hlavní budovy: každá země má vlastní stavbu. Čechy hrad na skále, Francie zámek se zahradou, Osmané palác s kopulí a minarety, Japonsko hrad s vysokou věží.
// VV.TOWNS[země](g, vzhled, země, zkratka, úroveň) postaví model na 4 x 4 políčkách a vrátí místa vlajek.
(function (VV) {
  'use strict';
  const { keep, storey, torii, sakura, lantern, gable, SIDES, GOLD, DARK, side, archPath, wall, timber, walls, tiles, spire, cone, dome, drum, stones, loop, crenel, banner, barrel, crate, logs, sack, pole, chimney, awning, paving, win, door, gate } = VV.Kit;
  const blend = VV.blend, TAU = Math.PI * 2;
  const all = (holes) => ({ front: holes, right: holes, back: holes, left: holes });

  // Valbová střecha: taškové plochy na všech čtyřech stranách
  function hip(g, r, y, rise, st, over = 0.1) {
    const alongX = r[2] - r[0] >= r[3] - r[1], L = Math.max(r[2] - r[0], r[3] - r[1]) + over * 2, S = Math.min(r[2] - r[0], r[3] - r[1]) / 2 + over, R = L / 2 - S, sl = Math.hypot(S, rise), a = Math.atan2(rise, S), ridge = blend(st.roof, '#000000', 0.14);
    g.in((r[0] + r[2]) / 2, y, (r[1] + r[3]) / 2, alongX ? 0 : -Math.PI / 2, () => {
      g.box(0, 0.01, 0, L - 0.04, 0.05, S * 2 - 0.04, st.trim);
      for (const s of [1, -1]) {
        g.in(0, rise, 0, s > 0 ? 0 : Math.PI, () => tiles(g, L, sl, (t) => 2 * R + 2 * S * t, st), a);
        g.in(s * R, rise, 0, (s * Math.PI) / 2, () => tiles(g, S * 2, sl, (t) => Math.max(0.04, 2 * S * t), st), a);
        for (const z of [1, -1]) { const n = Math.round(sl / 0.17); for (let i = 0; i < n; i++) { const p = i / n, q = (i + 1.1) / n; g.rod([s * (R + S * p), rise * (1 - p) + 0.02, z * S * p], [s * (R + S * q), rise * (1 - q) + 0.025, z * S * q], 0.024, ridge, { r1: 0.03, j: 0.08 }); } }
        g.piece(s * R, rise, 0, () => { g.cyl(s * R, rise - 0.02, 0, 0.022, 0.008, 0.22, 6, GOLD, { shine: 1 }); g.ball(s * R, rise + 0.07, 0, 0.034, 0.034, 0.034, GOLD, { shine: 1, seg: 6 }); });
      }
      const n = Math.max(1, Math.round((R * 2) / 0.16));
      if (R > 0.05) for (let i = 0; i < n; i++) g.cyl(-R + (i * R * 2) / n, rise + 0.012, 0, 0.047, 0.047, (R * 2) / n, 7, ridge, { rz: -Math.PI / 2, j: 0.08 });
    });
  }
  // Římsa kolem celé stavby
  const course = (g, r, y, st, h = 0.06, out = 0.05) => { for (const s of Object.keys(SIDES)) side(g, s, r, (len) => g.box(len / 2, y, out / 2, len + out * 2, h, out, st.trim, { skip: 'b' })); };
  // Volně stojící zeď s cimbuřím z bodu a do bodu b, vnější strana je vlevo od směru pohledu dovnitř
  function curtain(g, a, b, h, st, o = {}) {
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), t = 0.11;
    g.in(a[0], 0, a[1], Math.atan2(-dz, dx), () => {
      g.in(0, 0, t, 0, () => wall(g, len, 0, h, st, o.mode || 'stone', o.holes || []));
      g.in(len, 0, -t, Math.PI, () => wall(g, len, 0, h, st, o.mode || 'stone', []));
      g.box(len / 2, h + 0.01, 0, len, 0.05, t * 2 + 0.07, st.trim);
      const n = Math.max(2, Math.round(len / 0.27)), w = len / n;
      for (let i = 0; i < n; i++) { g.box((i + 0.5) * w, h + 0.11, t - 0.03, w * 0.56, 0.16, 0.09, st.stone, { j: 0.08 }); g.box((i + 0.5) * w, h + 0.2, t - 0.03, w * 0.62, 0.025, 0.12, st.trim); }
    });
  }
  // Kruhová věž s kuželovou střechou, vrátí výšku špičky
  function turret(g, x, z, r, h, roof, st, o = {}) {
    if (o.smooth) drum(g, x, z, 0, r, h, st.stone, { seg: 18 }); else stones(g, x, z, r, h, st);
    g.cyl(x, 0, z, r + 0.06, r + 0.02, 0.12, 18, st.trim);
    for (const y of o.rings || []) g.cyl(x, y, z, r + 0.035, r + 0.035, 0.05, 18, st.trim);
    g.cyl(x, h - 0.1, z, r, r + 0.08, 0.12, 18, st.trim);
    drum(g, x, z, h + 0.02, r + 0.06, 0.26, st.wall, { seg: 18, windows: [0, Math.PI / 4, Math.PI / 2], ww: 0.08, wh: 0.14, trim: st.trim });
    for (const [q, y] of o.loops || []) loop(g, x, y, z, r + 0.01, q, 0.24);
    cone(g, x, z, h + 0.28, r + 0.13, roof, st);
    return h + 0.28 + roof;
  }

  // ---- Čechy: gotický hrad na skále ----
  function cz(g, st, team, k, level) {
    const P = 0.42, flags = [], big = level > 1, W = big ? 0.78 : 0.56;
    // Skála: jádro a kolem něj balvany s trsy trávy
    g.box(2, P / 2, 2, 3.46, P, 3.46, '#8f8672', { skip: 'u' });
    const n = 15, rock = ['#9a9282', '#8a8273', '#a59c8a', '#7f786a'];
    for (const s of ['back', 'left', 'front', 'right']) side(g, s, [0.27, 0.27, 3.73, 3.73], (len) => {
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) / n) * len; if (s === 'front' && Math.abs(u - len / 2) < 0.3) continue;
        const h = 0.24 + g.rnd() * 0.12;
        g.rock(u, h * 0.78, -0.05 + g.rnd() * 0.05, 0.17 + g.rnd() * 0.06, h, 0.15 + g.rnd() * 0.05, rock[Math.floor(g.rnd() * 4)], { ry: g.rnd() * 6, j: 0.07 });
        if (i % 2) g.rock(u + 0.06, 0.06, 0.09 + g.rnd() * 0.05, 0.1, 0.1 + g.rnd() * 0.04, 0.09, rock[Math.floor(g.rnd() * 4)], { ry: g.rnd() * 6, j: 0.07 });
        if (i % 3 === 1) g.during(0.9, 9, () => g.rock(u, P - 0.02, 0.03, 0.1, 0.05, 0.08, '#6d8a3c', { ry: g.rnd() * 6, j: 0.12 }));
      }
    });
    // Cesta k bráně
    for (let i = 0; i < 4; i++) g.box(2, (P * (i + 0.5)) / 4 - 0.02, 4.02 - i * 0.11, 0.56, P / 4 + 0.05 + i * 0.02, 0.13, '#b3a78f', { j: 0.06 });
    g.in(0, P, 0, 0, () => {
      // Velká věž s podsebitím a arkýři
      const T0 = [0.5, 0.5, 1.72, 1.72], TH = 2.5, q = [0.39, 0.39, 1.83, 1.83];
      walls(g, T0, 0, TH, st, 'stone', all([win(0.5, 0.13, 1.25, 0.26), win(0.3, 0.2, 1.78, 0.38), win(0.7, 0.2, 1.78, 0.38)]));
      course(g, T0, 1.64, st);
      for (const s of Object.keys(SIDES)) side(g, s, T0, (len) => { for (let i = 0; i < 5; i++) g.box(0.06 + (i * (len - 0.12)) / 4, TH - 0.09, 0.05, 0.06, 0.16, 0.14, st.beam); });
      g.box(1.11, TH + 0.02, 1.11, 1.46, 0.07, 1.46, st.beam);
      const wh = [0.25, 0.5, 0.75].map((u) => win(u, 0.18, TH + 0.13, 0.2, { flat: true }));
      walls(g, q, TH + 0.05, 0.4, st, 'plaster', all(wh)); for (const s of Object.keys(SIDES)) side(g, s, q, (len) => timber(g, len, TH + 0.05, 0.4, st, wh, false));
      spire(g, q, TH + 0.45, 1.3, st, 0.12, false);
      for (const [x, z] of [[0.43, 1.79], [1.79, 0.43], [1.79, 1.79], [0.43, 0.43]]) { g.cyl(x, TH + 0.4, z, 0.12, 0.12, 0.16, 8, st.wall); cone(g, x, z, TH + 0.55, 0.17, 0.5, st); }
      flags.push(pole(g, 1.11, TH + 1.7, 1.11, 0.62));

      // Palác s gotickými okny
      const pal = [1.72, 0.58, 3.44, 1.62], up = [0.16, 0.39, 0.62, 0.85].map((u) => win(u, 0.19, 0.82, 0.38));
      const low = { front: [door(0.5, 0.28, 0.5), win(0.2, 0.14, 0.24, 0.24), win(0.8, 0.14, 0.24, 0.24)], right: [win(0.5, 0.14, 0.24, 0.24)] }, high = { front: up, back: up, right: [win(0.28, 0.19, 0.82, 0.38), win(0.72, 0.19, 0.82, 0.38)] };
      walls(g, pal, 0, 0.62, st, 'stone', low); walls(g, pal, 0.62, 0.74, { ...st, wall: '#f0e4c6' }, 'plaster', high); course(g, pal, 0.63, st); course(g, pal, 1.34, st);
      hip(g, pal, 1.38, 1.02, st, 0.12); chimney(g, 3.0, 0.92, 1.7, 2.62, st);

      // Kulatá věž nad západní hradbou
      turret(g, 0.8, 2.86, 0.4, 1.62, 1.05, st, { loops: [[0, 0.55], [Math.PI / 4, 1.05], [Math.PI / 2, 0.55]] });
      // Hradby kolem nádvoří
      curtain(g, [0.5, 1.72], [0.5, 3.5], W, st); curtain(g, [0.5, 3.5], [3.5, 3.5], W, st); curtain(g, [3.5, 3.5], [3.5, 1.4], W, st);
      // Brána s věžičkou
      const G = [1.64, 3.24, 2.36, 3.72]; walls(g, G, 0, 1.12, st, 'stone', { front: [gate(0.5, 0.4, 0.62)], back: [gate(0.5, 0.4, 0.62)] });
      g.piece(2, 0.55, 3.72, () => { for (let i = 0; i < 4; i++) g.box(1.86 + i * 0.093, 0.5, 3.69, 0.02, 0.22, 0.02, '#5b3d24'); g.box(2, 0.46, 3.69, 0.36, 0.02, 0.025, '#5b3d24'); });
      side(g, 'front', G, (len) => { for (const u of [0.13, 0.87]) banner(g, len * u, 0.98, 0.15, 0.42, team, k); banner(g, len * 0.5, 1.06, 0.17, 0.3, team, k); });
      hip(g, G, 1.12, 0.62, st, 0.1);
      if (big) { // 2. úroveň: vyšší hradby a dvě nárožní věže
        for (const [x, z, h] of [[3.42, 3.42, 1.32], [3.44, 1.98, 1.5]]) { const top = turret(g, x, z, 0.31, h, 0.8, st, { loops: [[0, 0.7], [Math.PI / 4, 0.95], [Math.PI / 2, 0.7]] }); flags.push(pole(g, x, top - 0.08, z, 0.46)); }
      } else { const c = [3.3, 3.3, 3.68, 3.68]; walls(g, c, 0, W + 0.2, st, 'stone', {}); crenel(g, c, W + 0.2, st, { h: 0.12 }); }

      // Nádvoří: lípa, studna a zásoby
      g.during(0.9, 9, () => {
        g.box(2.4, 0.012, 2.45, 1.9, 0.02, 1.5, '#a5967a');
        const lx = 1.62, lz = 2.42; g.rod([lx, 0, lz], [lx + 0.02, 0.55, lz], 0.05, '#5e4228', { r1: 0.035 });
        for (const [x, y, z, r] of [[0, 0.72, 0, 0.27], [0.17, 0.62, 0.1, 0.2], [-0.16, 0.64, 0.08, 0.2], [0.05, 0.9, 0, 0.19], [0, 0.62, -0.17, 0.19]]) g.rock(lx + x, y, lz + z, r, r * 0.86, r, '#6f9a35', { d: 1, j: 0.12, ry: x * 9 });
        well(g, 2.62, 2.42, st); barrel(g, 3.1, 1.92); barrel(g, 3.1, 2.2, 0.85); crate(g, 2.3, 1.9, 0.22); sack(g, 2.9, 1.86, 0.9); logs(g, 2.9, 2.95, 0.1, 3, 0.5); crate(g, 2.35, 2.95, 0.2, 0.7);
      });
    });
    return flags;
  }
  function well(g, X, Z, st) {
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; g.box(X + Math.cos(a) * 0.17, 0.1, Z + Math.sin(a) * 0.17, 0.11, 0.2, 0.08, st.stone, { ry: Math.PI / 2 - a, j: 0.1 }); }
    g.cyl(X, 0.02, Z, 0.14, 0.14, 0.1, 10, '#24404c', { shine: 1 });
    for (const s of [-1, 1]) { g.rod([X + s * 0.17, 0, Z], [X + s * 0.17, 0.52, Z], 0.018, '#6d4a2a'); g.box(X, 0.56, Z + s * 0.075, 0.46, 0.025, 0.19, st.roof, { rx: s * 0.7 }); }
    g.rod([X - 0.19, 0.42, Z], [X + 0.19, 0.42, Z], 0.02, '#6d4a2a');
  }

  // ---- Francie: zámek se symetrickou zahradou ----
  function fr(g, base, team, k, level) {
    const st = { ...base, stone: '#e2d6bb', wall: '#eadfc6', trim: '#f6efdc' }, big = level > 1, body = [0.62, 0.6, 3.38, 1.86], H = 1.5, flags = [];
    const tall = (u, y, h = 0.42) => win(u, 0.2, y, h), rows = (us) => us.flatMap((u) => [tall(u, 0.24), tall(u, 0.92)]);
    walls(g, body, 0, H, st, 'stone', { front: rows([0.19, 0.285, 0.715, 0.81]), back: rows([0.2, 0.4, 0.6, 0.8]), right: rows([0.5]), left: rows([0.5]) });
    course(g, body, 0.1, st, 0.2, 0.05); course(g, body, 0.79, st); course(g, body, H, st, 0.09, 0.07);
    hip(g, body, H + 0.04, 1.12, st, 0.09);
    // Střední pavilon s vysokou střechou a lucernou
    const mid = [1.44, 0.5, 2.56, 2.12], MH = 2.12, us = [0.24, 0.5, 0.76];
    walls(g, mid, 0, MH, st, 'stone', { front: [door(0.5, 0.36, 0.62), tall(0.17, 0.24), tall(0.83, 0.24), ...us.map((u) => tall(u, 0.92)), ...us.map((u) => tall(u, 1.56, 0.36))], right: [tall(0.72, 1.62, 0.34), tall(0.3, 1.62, 0.34)], left: [], back: [] });
    course(g, mid, 0.79, st); course(g, mid, 1.46, st); course(g, mid, MH, st, 0.1, 0.08);
    side(g, 'front', mid, (len) => { for (const u of [0.06, 0.345, 0.655, 0.94]) g.box(len * u, MH / 2, 0.02, 0.065, MH - 0.04, 0.05, st.trim, { skip: 'ub' }); });
    hip(g, mid, MH + 0.05, 1.3, st, 0.08);
    const LY = MH + 1.26; g.cyl(2, LY, 1.31, 0.2, 0.2, 0.06, 12, st.trim); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.cyl(2 + Math.cos(a) * 0.15, LY + 0.05, 1.31 + Math.sin(a) * 0.15, 0.024, 0.024, 0.28, 6, st.trim); }
    g.cyl(2, LY + 0.32, 1.31, 0.21, 0.21, 0.04, 12, st.trim); cone(g, 2, 1.31, LY + 0.35, 0.21, 0.42, st); flags.push(pole(g, 2, LY + 0.74, 1.31, 0.6));
    // Vikýře ze světlého kamene a komíny
    for (const x of [0.98, 1.26, 2.74, 3.02]) stoneDormer(g, x, H + 0.06, 1.8, 0, st);
    for (const x of [1.76, 2.24]) stoneDormer(g, x, MH + 0.08, 2.08, 0, st);
    stoneDormer(g, 2.52, MH + 0.08, 1.31, Math.PI / 2, st);
    for (const x of [1.12, 2.88]) chimney(g, x, 1.0, H + 0.6, H + 1.42, st);
    // Nárožní kulaté věže
    for (const [x, z] of [[0.6, 0.6], [3.4, 0.6], [0.6, 1.88], [3.4, 1.88]]) {
      turret(g, x, z, 0.35, 1.78, 1.25, st, { smooth: true, rings: [0.77, 1.46] });
      for (const q of [0, Math.PI / 2]) for (const y of [0.45, 1.13]) g.in(x + Math.sin(q) * 0.35, y, z + Math.cos(q) * 0.35, q, () => g.piece(0, 0, 0, () => { g.plate(archPath('round', 0, 0.22, -0.2, 0.42), -0.03, 0.02, st.trim); g.plate(archPath('round', 0, 0.15, -0.17, 0.35), 0, 0.028, '#33424a', { shine: 0.7 }); g.box(0, 0, 0.03, 0.014, 0.34, 0.008, st.trim); }));
      g.in(x + Math.SQRT1_2 * 0.36, 1.3, z + Math.SQRT1_2 * 0.36, Math.PI / 4, () => banner(g, 0, 0.06, 0.17, 0.42, team, k));
    }
    // Schodiště
    for (let i = 0; i < 3; i++) g.box(2, 0.025 + i * 0.035, 2.34 - i * 0.07, 0.8 - i * 0.12, 0.05 + i * 0.07, 0.16, st.trim, { j: 0.03 });
    // Zahrada: písek, stříhané záhony a kašna
    g.during(0.88, 9, () => {
      g.box(2, 0.012, 3.02, 3.5, 0.024, 1.56, '#d3c196'); for (const [x, z, a, b] of [[2, 3.82, 3.6, 0.07], [0.23, 3.02, 0.07, 1.6], [3.77, 3.02, 0.07, 1.6]]) g.box(x, 0.02, z, a, 0.05, b, '#c4b794', { j: 0.04 });
      const cx = 2, cz = 3.02;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const w = 1.08, d = 0.46, X = cx + sx * (0.36 + w / 2), Z = cz + sz * (0.13 + d / 2), hedge = (x, z, a, b) => { const m = Math.max(1, Math.round(Math.max(a, b) / 0.18)); for (let i = 0; i < m; i++) { const t = (i + 0.5) / m - 0.5; g.box(x + (a > b ? t * a : 0), 0.075, z + (a > b ? 0 : t * b), a > b ? a / m : a, 0.13, a > b ? b : b / m, '#4f7f35', { j: 0.09 }); } };
        g.box(X, 0.02, Z, w, 0.035, d, '#7fa049');
        hedge(X, Z - d / 2, w + 0.06, 0.07); hedge(X, Z + d / 2, w + 0.06, 0.07); hedge(X - w / 2, Z, 0.07, d); hedge(X + w / 2, Z, 0.07, d);
        for (let i = 0; i < 14; i++) g.rock(X - w / 2 + 0.12 + (i % 7) * ((w - 0.24) / 6), 0.06, Z + (i < 7 ? -0.09 : 0.09), 0.036, 0.04, 0.036, ['#d8483f', '#f3e6ee', '#5a6fd0'][(i + (sx > 0 ? 1 : 0)) % 3]);
        for (const e of [-1, 1]) g.cyl(X + e * (w / 2), 0.02, Z + sz * (d / 2), 0.085, 0.005, 0.36, 8, '#3f6f30', { j: 0.08 });
      }
      g.lathe(cx, 0.02, cz, [[0.27, 0], [0.29, 0.1], [0.25, 0.12], [0.24, 0.06]], 16, st.trim); g.cyl(cx, 0.03, cz, 0.24, 0.24, 0.06, 16, '#5f9fb5', { shine: 1 });
      g.cyl(cx, 0.06, cz, 0.05, 0.03, 0.26, 8, st.trim); g.cyl(cx, 0.3, cz, 0.04, 0.12, 0.05, 12, st.trim); g.cyl(cx, 0.35, cz, 0.1, 0.1, 0.012, 12, '#8cc4d6', { shine: 1 }); g.cyl(cx, 0.35, cz, 0.025, 0.006, 0.16, 6, '#d8eef4', { shine: 1 });
      barrel(g, 3.86, 2.36, 0.85); crate(g, 0.16, 2.34, 0.2); sack(g, 0.18, 2.62, 0.8);
    });
    if (big) { // 2. úroveň: zahradu uzavře balustráda se dvěma pavilony
      for (const x of [0.4, 3.6]) {
        const top = turret(g, x, 3.6, 0.3, 0.92, 0.85, st, { smooth: true, rings: [0.5] }); flags.push(pole(g, x, top - 0.08, 3.6, 0.46));
        g.in(x, 0, 3.9, 0, () => g.piece(0, 0.2, 0, () => { g.plate(archPath('round', 0, 0.22, 0.02, 0.42), -0.04, 0.02, st.trim); g.plate(archPath('round', 0, 0.16, 0.02, 0.37), 0, 0.03, st.wood); }));
        const s = x < 2 ? 1 : -1; rail(g, [x + s * 0.3, 3.8], [2 - s * 0.32, 3.8], st); rail(g, [x + s * -0.12, 2.28], [x + s * -0.12, 3.32], st);
      }
    }
    return flags;
  }
  function stoneDormer(g, x, y, z, ry, st) {
    g.piece(x, y + 0.15, z, () => g.in(x, y, z, ry, () => {
      g.box(0, 0.16, -0.16, 0.2, 0.32, 0.36, st.wall); g.plate(archPath('round', 0, 0.12, 0.05, 0.23), 0.015, 0.028, '#33424a', { shine: 0.7 });
      for (const s of [-1, 1]) { g.box(s * 0.09, 0.16, 0.03, 0.03, 0.32, 0.03, st.trim); g.box(s * 0.062, 0.4, -0.17, 0.2, 0.025, 0.42, st.roof, { rz: -s * 0.95, j: 0.05 }); }
      g.plate([[-0.125, 0.31], [0.125, 0.31], [0, 0.5]], 0.02, 0.05, st.trim); g.ball(0, 0.52, 0.035, 0.022, 0.03, 0.022, GOLD, { shine: 1, seg: 5 });
    }));
  }
  function rail(g, a, b, st) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(len / 0.11);
    g.in(a[0], 0, a[1], Math.atan2(a[1] - b[1], b[0] - a[0]), () => { g.box(len / 2, 0.03, 0, len, 0.06, 0.09, st.trim); g.box(len / 2, 0.25, 0, len, 0.045, 0.09, st.trim); for (let i = 0; i <= n; i++) g.cyl((i / n) * len, 0.05, 0, 0.026, 0.02, 0.19, 6, st.trim); });
  }

  // ---- Osmané: palác s velkou kopulí, podloubím a minarety ----
  function minaret(g, x, z, h, st) {
    g.box(x, 0.3, z, 0.38, 0.6, 0.38, st.stone, { j: 0.03 }); g.cyl(x, 0.6, z, 0.25, 0.14, 0.16, 8, st.trim); drum(g, x, z, 0.74, 0.135, h - 0.74, st.wall, { seg: 14 });
    const y = h - 0.12; g.cyl(x, y, z, 0.135, 0.235, 0.14, 14, st.trim); g.cyl(x, y + 0.14, z, 0.245, 0.245, 0.03, 14, st.stone);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.box(x + Math.cos(a) * 0.22, y + 0.23, z + Math.sin(a) * 0.22, 0.03, 0.14, 0.03, st.trim); } g.ring(x, y + 0.31, z, 0.22, 0.016, st.trim, { rx: Math.PI / 2 });
    drum(g, x, z, y + 0.17, 0.105, 0.52, st.wall, { seg: 12 }); const t = y + 0.69; g.cyl(x, t, z, 0.14, 0.14, 0.03, 14, st.trim); g.lathe(x, t + 0.03, z, [[0.135, 0], [0.095, 0.22], [0.045, 0.46], [0, 0.66]], 14, st.roof, { shine: 0.6 });
    g.piece(x, t + 0.7, z, () => { g.cyl(x, t + 0.64, z, 0.012, 0.008, 0.14, 5, GOLD, { shine: 1 }); g.ring(x, t + 0.83, z, 0.05, 0.012, GOLD, { arc: 4.7, ry: Math.PI / 4, rz: Math.PI / 2 + 0.8, shine: 1 }); });
  }
  function os(g, st, team, k, level) {
    const big = level > 1, trim = { trim: st.roof }, gold = { ...st, roof: '#d9a62e' }, flags = [], C = 1.5;
    g.during(0.86, 9, () => paving(g, 4, 9));
    // Hlavní sál: spodní krychle, horní krychle, tambur a kopule
    const low = [0.42, 0.42, 2.58, 2.58], up = [0.74, 0.74, 2.26, 2.26], H = 1.35, UH = 1.86;
    const hi = [0.2, 0.4, 0.6, 0.8].map((u) => win(u, 0.17, 0.92, 0.3, trim));
    walls(g, low, 0, H, st, 'plaster', all(hi)); course(g, low, H, { trim: st.trim }, 0.08, 0.06); g.box(C, H - 0.02, C, 2.1, 0.06, 2.1, blend(st.stone, '#5f4a30', 0.2));
    walls(g, up, H, UH - H, st, 'plaster', all([win(0.12, 0.12, H + 0.14, 0.26, trim), win(0.88, 0.12, H + 0.14, 0.26, trim)])); course(g, up, UH, st, 0.07, 0.05); g.box(C, UH - 0.02, C, 1.46, 0.06, 1.46, blend(st.stone, '#5f4a30', 0.2));
    drum(g, C, C, UH, 0.74, 0.3, st.wall, { seg: 24, trim: st.trim, windows: [-0.4, 0, 0.4, 0.8, 1.2, 1.6, 2], arch: 'point', ww: 0.11, wh: 0.2 });
    dome(g, C, UH + 0.33, C, 0.7, st);
    // Půlkopule po stranách a malé kopule v rozích
    for (const [x, z] of [[2.22, C], [C, 2.22], [0.78, C], [C, 0.78]]) { drum(g, x, z, H, 0.42, 0.12, st.wall, { seg: 20 }); dome(g, x, H + 0.14, z, 0.38, st, false); }
    for (const [x, z] of [[2.32, 2.32], [0.68, 2.32], [2.32, 0.68], [0.68, 0.68]]) { drum(g, x, z, H, 0.2, 0.2, st.wall, { seg: 12 }); dome(g, x, H + 0.22, z, 0.18, st, false); }
    // Podloubí s řadou kopulí
    const A = 0.78, D = 3.12, arch = (n, mid) => Array.from({ length: n }, (_, i) => gate((i + 0.5) / n, i === mid ? 0.36 : 0.32, i === mid ? 0.66 : 0.58, trim));
    for (const s of Object.keys(SIDES)) side(g, s, [0.42, 0.42, D, D], (len) => wall(g, len, 0, A, st, 'plaster', s === 'front' || s === 'right' ? arch(5, 2) : []));
    for (const s of ['front', 'right']) side(g, s, [0.42, 0.42, D, D], (len) => { g.box(len / 2, A + 0.02, 0, len + 0.1, 0.08, 0.12, st.trim); for (let i = 0; i <= 5; i++) g.cyl((i / 5) * len, 0, 0.03, 0.045, 0.035, A - 0.12, 8, '#efe3c8'); for (const i of [1, 4]) banner(g, (i / 5) * len, 0.7, 0.16, 0.36, team, k); });
    g.box(1.77, A, 2.85, 2.6, 0.05, 0.5, st.wall); g.box(2.85, A, 1.5, 0.5, 0.05, 2.1, st.wall);
    for (let i = 0; i < 5; i++) { const u = 0.69 + i * 0.54, r = i === 2 ? 0.24 : 0.2; dome(g, u, A + 0.08, 2.85, r, i === 2 ? gold : st, false); if (i < 4) dome(g, 2.85, A + 0.08, u, r, i === 2 ? gold : st, false); }
    minaret(g, 3.45, 0.42, 3.0, st); minaret(g, 0.42, 3.45, 3.0, st);
    flags.push(pole(g, 0.84, UH + 0.02, 2.16, 0.95));
    // Kašna pod kopulí na sloupech
    const X = 3.52, Z = 2.1; g.cyl(X, 0, Z, 0.38, 0.36, 0.06, 8, st.trim); g.cyl(X, 0.05, Z, 0.2, 0.2, 0.14, 8, st.stone); g.cyl(X, 0.17, Z, 0.17, 0.17, 0.03, 8, '#5f9fb5', { shine: 1 });
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; g.cyl(X + Math.cos(a) * 0.3, 0.05, Z + Math.sin(a) * 0.3, 0.024, 0.02, 0.5, 6, '#efe3c8'); } g.cyl(X, 0.55, Z, 0.4, 0.4, 0.06, 8, st.trim); dome(g, X, 0.63, Z, 0.32, st, false);
    g.during(0.9, 9, () => {
      awning(g, 0.98, 3.42, 1.62, 3.82, 0.52, team); g.box(1.3, 0.18, 3.66, 0.52, 0.04, 0.24, '#9a6c3c'); for (const x of [1.08, 1.52]) g.box(x, 0.09, 3.66, 0.04, 0.18, 0.2, '#6d4a2a');
      for (let i = 0; i < 12; i++) g.ball(1.1 + (i % 6) * 0.08, 0.225, 3.62 + Math.floor(i / 6) * 0.09, 0.034, 0.034, 0.034, i % 6 < 2 ? '#e08a2c' : i % 6 < 4 ? '#c8372f' : '#e0c23a', { seg: 6 });
      sack(g, 1.84, 3.72, 0.9); barrel(g, 3.62, 1.2); barrel(g, 3.8, 1.42, 0.85); crate(g, 3.44, 1.42, 0.2);
      if (!big) { sack(g, 3.6, 2.85); crate(g, 3.42, 3.4, 0.24, 0.5); barrel(g, 2.6, 3.6); }
    });
    if (big) { // 2. úroveň: dva vyšší minarety a vstupní brána se dvěma špičatými věžemi
      minaret(g, 2.05, 0.24, 3.55, st); minaret(g, 0.24, 2.05, 3.55, st);
      gatehouse(g, st, team, k, flags);
    }
    return flags;
  }
  // Brána palácového dvora stojí našikmo v předním rohu
  function gatehouse(g, st, team, k, flags) {
    const C = 3.4, W = 0.5, r = [-W, -0.15, W, 0.15], hole = [gate(0.5, 0.42, 0.74, { trim: st.roof })];
    g.in(C, 0, C, Math.PI / 4, () => {
      walls(g, r, 0, 1, st, 'plaster', { front: hole, back: hole }); crenel(g, r, 1, st, { h: 0.13 }); g.in(0, 0, 0.15, 0, () => g.piece(0, 0.9, 0, () => { g.box(0, 0.88, 0.01, 0.4, 0.1, 0.03, team.color); for (const y of [0.83, 0.93]) g.box(0, y, 0.02, 0.42, 0.015, 0.03, GOLD); }));
      for (const x of [-W, W]) {
        g.cyl(x, 0, 0, 0.29, 0.26, 0.12, 8, st.trim); for (let i = 0; i < 7; i++) g.cyl(x, 0.1 + i * 0.16, 0, 0.235, 0.235, 0.16, 8, st.wall, { j: 0.03, flat: true, ry: Math.PI / 8 });
        g.cyl(x, 1.2, 0, 0.235, 0.3, 0.1, 8, st.trim, { flat: true, ry: Math.PI / 8 }); g.lathe(x, 1.3, 0, [[0.33, 0], [0.21, 0.2], [0.1, 0.48], [0.02, 0.76]], 16, st.roof, { bands: 3, wedge: 4, shine: 0.45 });
        loop(g, x, 0.72, 0, 0.215, 0, 0.22);
      }
    });
    for (const s of [-1, 1]) flags.push(pole(g, C + s * W * Math.SQRT1_2, 2.02, C - s * W * Math.SQRT1_2, 0.42));
  }

  // Hlavní budova Japonska: hrad s vysokou věží na kamenné terase, vedlejší věžička a dvůr s bránou torii
  function jp(g, st, team, k, level) {
    const main = [0.5, 0.5, 2.5, 2.5], small = [2.86, 0.42, 3.62, 1.18], low = [0.42, 2.86, 1.18, 3.62], red = st.shutter;
    g.during(0.86, 9, () => paving(g, 4, 9));
    const top = keep(g, main, 0.8, [0.72, 0.5, 0.46, 0.46], st, { step: 0.24, out: 0.2, rise: 0.36, gables: true });
    // Spojovací chodby a dvě vedlejší věžičky
    for (const [r, axis] of [[[2.5, 0.56, 2.9, 1.06], 'x'], [[0.56, 2.5, 1.06, 2.9], 'z']]) { walls(g, r, 0, 0.55, st, 'stone', {}); storey(g, r, 0.55, 0.42, st); gable(g, r, 0.97, 0.24, axis, st); }
    const tips = [small, low].map((r) => keep(g, r, 0.55, level > 1 ? [0.6, 0.42, 0.4] : [0.6], st, { step: 0.08, out: 0.1, rise: 0.26 }));
    // Schodiště ke vchodu v podezdívce ze dvou viditelných stran
    for (const s of ['front', 'right']) side(g, s, main, (len) => {
      for (let i = 0; i < 6; i++) g.box(len / 2, 0.8 - (i + 0.5) * 0.133, 0.1 + i * 0.085, 0.56, 0.133, 0.2 + 0.02 * i, st.trim, { j: 0.05, skip: '' });
      for (const q of [-1, 1]) g.rod([len / 2 + q * 0.32, 0.9, 0.06], [len / 2 + q * 0.32, 0.2, 0.56], 0.028, red);
      g.piece(len / 2, 1, 0.03, () => { g.box(len / 2, 1.02, 0.02, 0.44, 0.46, 0.05, red, { skip: '' }); for (let i = 0; i < 4; i++) g.box(len / 2 + (i - 1.5) * 0.09, 1, 0.05, 0.08, 0.4, 0.02, st.wood, { j: 0.1 }); });
      for (const u of [0.2, 0.8]) banner(g, len * u, 1.36, 0.24, 0.54, team, k);
    });
    g.during(0.9, 9, () => {
      torii(g, 3.42, 3.42, Math.PI / 4, 1.35, red); lantern(g, 3.84, 2.86, st); lantern(g, 2.86, 3.84, st);
      sakura(g, 3.5, 2.05, 1.05); sakura(g, 1.95, 3.56, 0.85);
      crate(g, 3.72, 1.5, 0.22, 0.2); barrel(g, 3.4, 1.5, 0.9); sack(g, 1.45, 3.3); sack(g, 1.42, 3.56, 0.9);
    });
    const flags = [pole(g, 1.5, top - 0.04, 1.5, 0.6)];
    if (level > 1) flags.push(pole(g, 3.24, tips[0] - 0.04, 0.8, 0.5), pole(g, 0.8, tips[1] - 0.04, 3.24, 0.5)); // 2. úroveň: vyšší věžičky s praporci
    return flags;
  }

  VV.TOWNS = Object.assign(VV.TOWNS || {}, { cz, fr, os, jp });
})(globalThis.VV = globalThis.VV || {});
