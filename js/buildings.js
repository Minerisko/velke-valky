// 3D modely budov. Skládají se z jednotlivých kamenů, trámů a tašek, proto se můžou stavět kus po kuse.
(function (VV) {
  'use strict';
  const T = THREE, Geo = VV.Geo, blend = VV.blend;

  const STYLE = {
    cz: { wall: '#ead9b4', stone: '#a79a84', trim: '#c9bca0', roof: '#a8583a', beam: '#573620', wood: '#7b522f', arch: 'round', shutter: '#7f8f4a' },
    fr: { wall: '#d8ccb2', stone: '#cbbfa6', trim: '#ece3cd', roof: '#5a6c86', beam: '#4d4034', wood: '#6d4a2e', arch: 'round', shutter: '#3f5c92' },
    os: { wall: '#e6cb98', stone: '#cda874', trim: '#f0dcb0', roof: '#2f9c94', beam: '#7a4f28', wood: '#8a5a30', arch: 'point', shutter: '#2f8f88' },
    jp: { wall: '#f1ece0', stone: '#96938c', trim: '#ddd5c4', roof: '#4b535d', beam: '#43302a', wood: '#75492c', arch: 'flat', shutter: '#c2432c', paper: '#f5e8c4' },
  };
  VV.DECK = 2.1; // výška podlahy pozorovací věže, na které stojí hlídka
  const GOLD = '#f0b93a', IRON = '#5a5d60', DARK = '#1d1712', MORTAR = '#6f6552';

  // Stěny obdélníku r = [x0, z0, x1, z1]: v každé je u podél zdi, y nahoru a z ven.
  const SIDES = {
    front: (r) => [r[0], r[3], 1, 0, 0, 1, r[2] - r[0]], right: (r) => [r[2], r[3], 0, -1, 1, 0, r[3] - r[1]],
    back: (r) => [r[2], r[1], -1, 0, 0, -1, r[2] - r[0]], left: (r) => [r[0], r[1], 0, 1, -1, 0, r[3] - r[1]],
  };
  function side(g, name, r, fn) {
    const [ox, oz, ux, uz, nx, nz, len] = SIDES[name](r);
    g.with(new T.Matrix4().set(ux, 0, nx, ox, 0, 1, 0, 0, uz, 0, nz, oz, 0, 0, 0, 1), () => fn(len));
  }

  // Obrys oblouku nad otvorem: výška v místě u (−1..1)
  const archAt = (kind, u, w, h) => {
    const a = w / 2, k = Math.min(1, Math.abs(u));
    if (kind === 'round') return h - a + Math.sqrt(1 - k * k) * a;
    if (kind === 'point') return h - a * 1.35 + a * 1.35 * (1 - k ** 1.7);
    return h;
  };
  function archPath(kind, u, w, y, h) {
    const pts = [[u - w / 2, y], [u + w / 2, y]], n = kind === 'flat' ? 1 : 8;
    for (let i = 0; i <= n; i++) { const k = 1 - (2 * i) / n; pts.push([u + (k * w) / 2, y + archAt(kind, k, w, h)]); }
    return pts;
  }

  // Zeď s řádkováním a otvory. holes: { u: střed 0..1, w, y, h, kind: door|window|gate|dark }
  function wall(g, len, y0, h, st, mode, holes = [], th = 0.12) {
    const course = mode === 'plaster' ? 0.2 : 0.135, n = Math.max(1, Math.round(h / course)), c = h / n;
    const hs = holes.map((q) => {
      const a = Math.max(0, Math.round((q.y - y0) / c)), b = Math.min(n, Math.max(a + 1, Math.round((q.y + q.h - y0) / c)));
      return { ...q, u: q.u * len, a, b, y: y0 + a * c, h: (b - a) * c };
    });
    const base = mode === 'plaster' ? st.wall : st.stone;
    for (let i = 0; i < n; i++) {
      let spans = [[0, len]];
      for (const q of hs) if (i >= q.a && i < q.b) spans = spans.flatMap(([a, b]) => [[a, Math.min(b, q.u - q.w / 2)], [Math.max(a, q.u + q.w / 2), b]]).filter(([a, b]) => b - a > 0.012);
      const y = y0 + (i + 0.5) * c;
      for (const [a, b] of spans) {
        if (mode === 'plaster') { for (let x = a; x < b - 1e-4;) { const w = Math.min(b - x, 0.5); g.box(x + w / 2, y, -th / 2, w, c, th, base, { j: 0.018, skip: 'u' }); x += w; } continue; }
        g.box((a + b) / 2, y, -th / 2 - 0.012, b - a, c, th - 0.024, MORTAR);
        for (let x = a; x < b - 1e-4;) {
          let w = 0.2 + g.rnd() * 0.16; if (x === a && i % 2) w *= 0.55; if (b - x - w < 0.09) w = b - x;
          const out = g.rnd() * 0.014;
          g.box(x + w / 2, y, out / 2 - 0.02, w - 0.014, c - 0.013, 0.04 + out, base, { j: 0.09, skip: 'ub' });
          x += w;
        }
      }
    }
    for (const q of hs) opening(g, q, st, th);
  }

  function opening(g, q, st, th) {
    const pane = q.kind === 'window', kind = q.arch || (pane && st.arch !== 'point' && q.flat ? 'flat' : st.arch), { u, w, y, h } = q, trim = q.trim || st.trim, f = pane ? 0.028 : 0.045, back = pane ? -0.05 : -th + 0.012;
    g.box(u, y + h / 2, back, w + 0.02, h, 0.02, pane ? st.paper || '#33424a' : DARK, { shine: pane && !st.paper ? 0.7 : 0, skip: 'ub' });
    // Ostění s obloukem
    const inner = archPath(kind, u, w - 0.02, y - 0.001, h - f * 0.7), o = [[u - w / 2 - f, y], [u + w / 2 + f, y], [u + w / 2 + f, y + h + f], [u - w / 2 - f, y + h + f]];
    const outline = [...o.slice(0, 1), inner[0], ...inner.slice(1).reverse(), ...o.slice(1)];
    g.piece(u, y + h * 0.5, 0, () => g.plate(outline.filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]), pane ? -0.045 : -th + 0.02, pane ? 0.018 : 0.028, trim, { j: 0.03 }));
    if (q.kind === 'door') g.piece(u, y + h * 0.4, 0, () => {
      const n = Math.max(3, Math.round(w / 0.07));
      for (let i = 0; i < n; i++) { const k = -1 + (2 * i + 1) / n, dh = archAt(kind, k, w - 0.02, h - f * 0.7); g.box(u + (k * w) / 2, y + dh / 2, -th * 0.55, w / n - 0.008, dh, 0.03, st.wood, { j: 0.12, skip: 'ub' }); }
      for (const t of [0.22, 0.62]) g.box(u, y + h * t, -th * 0.55 + 0.022, w * 0.92, 0.022, 0.012, IRON, { shine: 0.5, skip: 'ub' });
      g.ball(u + w * 0.24, y + h * 0.42, -th * 0.55 + 0.03, 0.016, 0.016, 0.016, GOLD, { shine: 1, seg: 5 });
    });
    if (pane) {
      g.piece(u, y + h / 2, 0, () => {
        g.box(u, y + h / 2, -0.032, 0.016, h, 0.014, st.beam, { skip: 'ub' });
        for (const t of [0.36, 0.7]) g.box(u, y + h * t, -0.032, w, 0.014, 0.014, st.beam, { skip: 'ub' });
        if (st.paper) for (const s of [-1, 1]) g.box(u + s * w * 0.27, y + h / 2, -0.032, 0.012, h, 0.014, st.beam, { skip: 'ub' });
      });
      g.box(u, y - 0.01, 0.02, w + 0.09, 0.024, 0.05, trim);
      if (q.shutters) for (const s of [-1, 1]) g.piece(u + s * w * 0.8, y + h / 2, 0.03, () => { for (let i = 0; i < 3; i++) g.box(u + s * (w / 2 + 0.035 + i * 0.028), y + h * 0.47, 0.03, 0.025, h * 0.94, 0.016, st.shutter, { j: 0.08 }); });
      if (q.flowers) g.piece(u, y, 0.08, () => { g.box(u, y - 0.03, 0.08, w + 0.06, 0.05, 0.06, st.wood); for (let i = 0; i < 6; i++) g.rock(u + (i / 5 - 0.5) * w, y + 0.012, 0.085, 0.02, 0.022, 0.02, i % 3 ? '#4f7f35' : '#d8483f'); });
    }
  }

  // Hrázdění přes omítku
  function timber(g, len, y, h, st, holes = [], brace = true) {
    const b = 0.055, d = 0.02, beam = (u, v, w, hh, o) => g.box(u, v, d / 2, w, hh, d + 0.02, st.beam, { j: 0.1, skip: 'b', ...o });
    beam(len / 2, y + b / 2, len + 0.03, b * 1.2, {}); beam(len / 2, y + h - b / 2, len + 0.03, b * 1.2, {});
    const n = Math.max(2, Math.round(len / 0.36)), clear = (u) => holes.every((q) => Math.abs(q.u * len - u) > q.w / 2 + 0.05);
    for (let i = 0; i <= n; i++) { const u = Math.min(len - b / 2, Math.max(b / 2, (i / n) * len)); if (i === 0 || i === n || clear(u)) beam(u, y + h / 2, b, h, {}); }
    if (brace) for (const s of [0, 1]) { const u = s ? len - len / n / 2 : len / n / 2, l = Math.hypot(len / n, h) * 0.86; if (clear(u)) beam(u, y + h / 2, b * 0.8, l, { rz: (s ? 1 : -1) * Math.atan2(len / n, h) * 0.9 }); }
  }

  // Celý obvod: stejná zeď ze všech čtyř stran, otvory podle stran
  function walls(g, r, y, h, st, mode, holes = {}, frame) {
    for (const s of ['back', 'left', 'front', 'right']) side(g, s, r, (len) => { wall(g, len, y, h, st, mode, holes[s] || holes.all || []); if (frame) timber(g, len, y, h, st, holes[s] || holes.all || []); });
  }

  // Pole tašek na šikmé ploše: X podél okapu, Z dolů po sklonu. width(t) = šířka v dané části.
  function tiles(g, len, sl, width, st) {
    const tw = 0.115, tl = 0.15, rows = Math.max(2, Math.round(sl / tl)), rl = sl / rows;
    for (let i = 0; i < rows; i++) {
      const z = (i + 0.5) * rl, half = width((i + 0.75) / rows) / 2, n = Math.max(1, Math.round((half * 2) / tw)), w = (half * 2) / n, off = i % 2 ? w / 2 : 0;
      g.box(0, -0.012, z, half * 2, 0.024, rl, '#4a3525');
      for (let k = 0; k <= n; k++) {
        const a = Math.max(-half, -half + k * w - off), b = Math.min(half, -half + (k + 1) * w - off); if (b - a < 0.02) continue;
        const c = blend(st.roof, g.rnd() < 0.12 ? '#6b5a3a' : '#ffffff', g.rnd() * 0.1);
        g.box((a + b) / 2, 0.018 + g.rnd() * 0.006, z + rl * 0.12, b - a - 0.008, 0.026, rl * 1.24, c, { j: 0.13, rx: 0.13, skip: 'ub' });
      }
    }
  }

  function gable(g, r, y, rise, axis, st, o = {}) {
    const alongX = axis === 'x', cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2, L = alongX ? r[2] - r[0] : r[3] - r[1], S = (alongX ? r[3] - r[1] : r[2] - r[0]) / 2;
    const over = 0.1, eave = 0.12, a = Math.atan2(rise, S), sl = Math.hypot(S, rise) + eave;
    g.in(cx, 0, cz, alongX ? 0 : -Math.PI / 2, () => {
      // Štíty
      for (const s of [1, -1]) g.in((s * L) / 2, 0, 0, (s * Math.PI) / 2, () => {
        const n = Math.max(3, Math.round(rise / 0.15)), c = rise / n;
        for (let i = 0; i < n; i++) {
          const w0 = S * (1 - i / n), w1 = S * (1 - (i + 1) / n), v = y + i * c;
          g.plate([[-w0, v], [w0, v], [w1 + 1e-4, v + c], [-w1 - 1e-4, v + c]], -0.1, o.stone ? -0.012 : 0, o.stone ? MORTAR : st.wall);
          if (o.stone) for (let x = -w0 + 0.03; x < w1 - 0.02;) { let w = 0.2 + g.rnd() * 0.14; if (w1 - x - w < 0.09) w = w1 - x; if (w > 0.03) g.box(x + w / 2, v + c / 2, 0, w - 0.014, c - 0.013, 0.03, st.stone, { j: 0.09, skip: 'ub' }); x += w; }
        }
        if (!o.stone) { // trámy ve štítu
          g.box(0, y + rise * 0.42, 0.012, 0.055, rise * 0.84, 0.04, st.beam, { j: 0.1 }); g.box(0, y + rise * 0.4, 0.014, S * 1.16, 0.055, 0.04, st.beam, { j: 0.1 });
          for (const k of [-1, 1]) g.box(k * S * 0.42, y + rise * 0.2, 0.012, 0.045, rise * 0.42, 0.04, st.beam, { j: 0.1 });
        }
        if (o.eye) g.piece(0, y + rise * 0.36, 0, () => { g.cyl(0, y + rise * 0.36, 0, 0.12, 0.12, 0.05, 14, st.trim, { rx: Math.PI / 2 }); g.cyl(0, y + rise * 0.36, 0.03, 0.085, 0.085, 0.03, 12, '#34444e', { rx: Math.PI / 2, shine: 0.8 }); for (const q of [0, Math.PI / 2]) g.box(0, y + rise * 0.36, 0.066, 0.17, 0.014, 0.012, st.trim, { rz: q }); });
      });
      // Krov, pak krytina
      for (const s of [0, Math.PI]) g.in(0, y + rise, 0, s, () => {
        const n = Math.max(1, Math.round(L / 0.3)); for (let i = 0; i <= n; i++) g.box(-L / 2 - over + 0.03 + ((L + over * 2 - 0.06) * i) / n, -0.06, sl / 2, 0.045, 0.06, sl, st.beam, { j: 0.1 });
      }, a);
      const late = g.time && ((h) => { const t = g.time0(h); return [Math.min(0.93, t[0] + 0.07), t[1]]; });
      const cover = () => {
        for (const s of [0, Math.PI]) g.in(0, y + rise, 0, s, () => tiles(g, L, sl, () => L + over * 2, st), a);
        const n = Math.round((L + over * 2) / 0.16);
        for (let i = 0; i < n; i++) g.cyl(-L / 2 - over + ((i + 0.5) * (L + over * 2)) / n + 0.085, y + rise + 0.012, 0, 0.055, 0.047, 0.17, 7, blend(st.roof, '#000000', 0.12), { rz: Math.PI / 2, j: 0.08 });
        for (const s of [1, -1]) for (const k of [0, Math.PI]) g.in(0, y + rise, 0, k, () => g.box(s * (L / 2 + over), -0.02, sl / 2, 0.035, 0.08, sl + 0.02, o.stone ? st.trim : st.beam, { j: 0.06, skip: '' }), a);
      };
      if (late) g.during(late, 0, cover); else cover();
    });
  }

  // Jehlanová střecha. flare = rozevření u okapu
  function spire(g, r, y, h, st, over = 0.1, finial = true) {
    const cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2, b = (r[2] - r[0]) / 2 + over, sl = Math.hypot(b, h), a = Math.atan2(h, b);
    for (let i = 0; i < 4; i++) g.cyl(cx, y + (h * i) / 4, cz, b * Math.SQRT2 * (1 - i / 4) * 0.97, b * Math.SQRT2 * (1 - (i + 1) / 4) * 0.97 + 1e-4, h / 4, 4, '#4a3525', { ry: Math.PI / 4, flat: true });
    for (let k = 0; k < 4; k++) {
      g.in(cx, y + h, cz, (k * Math.PI) / 2, () => tiles(g, b * 2, sl, (t) => Math.max(0.04, b * 2 * t), st), a);
      const q = (k + 0.5) * (Math.PI / 2), X = Math.SQRT2 * b * Math.cos(q), Z = Math.SQRT2 * b * Math.sin(q), n = Math.round(h / 0.17);
      for (let i = 0; i < n; i++) { const s = i / n, e = (i + 1.15) / n; g.rod([cx + X * s, y + h * (1 - s) + 0.015, cz + Z * s], [cx + X * e, y + h * (1 - e) + 0.02, cz + Z * e], 0.026, blend(st.roof, '#000000', 0.15), { r1: 0.032, j: 0.08 }); }
    }
    if (finial) g.piece(cx, y + h, cz, () => { g.cyl(cx, y + h - 0.03, cz, 0.028, 0.012, 0.2, 6, GOLD, { shine: 1 }); g.ball(cx, y + h + 0.06, cz, 0.045, 0.045, 0.045, GOLD, { shine: 1 }); });
  }

  // Kuželová střecha věžičky
  function cone(g, x, z, y, r, h, st) {
    const rows = Math.round(h / 0.13);
    for (let i = 0; i < rows; i++) {
      const y0 = y + (h * i) / rows, ra = r * (1 - i / rows), rb = r * (1 - (i + 1) / rows), n = Math.max(6, Math.round((ra * 6.28) / 0.12));
      g.cyl(x, y0, z, ra * 0.96, rb * 0.96 + 1e-3, h / rows, 12, blend(st.roof, '#000000', 0.65));
      for (let k = 0; k < n; k++) { const q = ((k + (i % 2) / 2) / n) * 6.283; g.in(x + Math.cos(q) * (ra + rb) * 0.5, y0 + h / rows / 2, z + Math.sin(q) * (ra + rb) * 0.5, Math.PI / 2 - q, () => g.box(0, 0.004, 0.006, (ra * 6.28) / n - 0.006, 0.02, (h / rows) * 1.35, st.roof, { j: 0.13, skip: 'ub' }), Math.atan2(h, r) - 0.09); }
    }
    g.piece(x, y + h, z, () => { g.cyl(x, y + h - 0.04, z, 0.02, 0.008, 0.18, 6, GOLD, { shine: 1 }); g.ball(x, y + h + 0.03, z, 0.03, 0.03, 0.03, GOLD, { shine: 1 }); });
  }

  const DOME = [[1, 0], [1.05, 0.12], [1.07, 0.26], [1.03, 0.42], [0.95, 0.58], [0.82, 0.74], [0.65, 0.89], [0.46, 1.01], [0.27, 1.1], [0.12, 1.19], [0.035, 1.3], [0, 1.38]];
  function dome(g, x, y, z, r, st, moon = true) {
    const seg = 32, light = blend(st.roof, '#ffffff', 0.14), dark = blend(st.roof, '#0b2b33', 0.25);
    g.cyl(x, y - 0.03, z, r * 1.12, r * 1.12, 0.05, 20, st.trim);
    g.lathe(x, y, z, DOME.map(([a, b]) => [a * r, b * r]), seg, st.roof, { bands: 4, wedge: 4, shine: 0.45, paint: (s) => (s % 4 === 0 ? dark : s % 8 < 4 ? st.roof : light) });
    g.piece(x, y + r * 1.4, z, () => {
      const t = y + r * 1.34, k = Math.max(0.55, Math.min(1, r * 2)); g.cyl(x, t, z, 0.018 * k, 0.012 * k, 0.2 * k, 6, GOLD, { shine: 1 }); g.ball(x, t + 0.05 * k, z, 0.04 * k, 0.04 * k, 0.04 * k, GOLD, { shine: 1 });
      if (moon) g.ring(x, t + 0.26 * k, z, 0.062 * k, 0.016 * k, GOLD, { arc: 4.7, ry: Math.PI / 4, rz: Math.PI / 2 + 0.8, shine: 1 });
    });
  }

  // Válcová věž z prstenců kamene
  function drum(g, x, z, y, r, h, color, o = {}) {
    const n = Math.max(1, Math.round(h / 0.2)), seg = o.seg || 16;
    for (let i = 0; i < n; i++) g.cyl(x, y + (h * i) / n, z, r, r, h / n, seg, color, { j: 0.035 });
    for (const q of o.windows || []) g.in(x + Math.sin(q) * r, y + h * (o.wy || 0.5), z + Math.cos(q) * r, q, () => { const w = o.ww || 0.13, H = o.wh || 0.26; g.plate(archPath(o.arch || 'round', 0, w + 0.06, -H / 2 - 0.02, H + 0.05), -0.03, 0.02, o.trim || '#ffffff'); g.plate(archPath(o.arch || 'round', 0, w, -H / 2, H), 0, 0.026, '#29231d'); });
  }

  // Kruhová věž z jednotlivých kvádrů
  function stones(g, x, z, r, h, st) {
    const n = Math.max(1, Math.round(h / 0.15)), c = h / n, m = Math.max(8, Math.round((r * 6.283) / 0.24)), w = (r * 6.283) / m;
    for (let i = 0; i < n; i++) {
      g.cyl(x, i * c, z, r - 0.02, r - 0.02, c, 18, MORTAR);
      for (let k = 0; k < m; k++) { const q = ((k + (i % 2) / 2) / m) * 6.283; g.in(x + Math.sin(q) * r, (i + 0.5) * c, z + Math.cos(q) * r, q, () => g.box(0, 0, -0.03, w - 0.012, c - 0.013, 0.07 + g.rnd() * 0.012, st.stone, { j: 0.09, skip: 'ub' })); }
    }
  }
  // Střílna v kruhové věži
  const loop = (g, x, y, z, r, q, h = 0.32) => g.in(x + Math.sin(q) * r, y, z + Math.cos(q) * r, q, () => g.piece(0, h / 2, 0, () => { g.box(0, h / 2, 0.005, 0.15, h + 0.08, 0.04, '#e6dcc4'); g.box(0, h / 2, 0.02, 0.07, h, 0.02, DARK); }));

  function crenel(g, r, y, st, o = {}) {
    const t = 0.05, q = [r[0] - t, r[1] - t, r[2] + t, r[3] + t], h = o.h || 0.17, pointy = st.arch === 'point';
    g.box((q[0] + q[2]) / 2, y - 0.01, (q[1] + q[3]) / 2, q[2] - q[0], 0.06, q[3] - q[1], st.trim);
    if (o.floor !== false) g.box((r[0] + r[2]) / 2, y + 0.025, (r[1] + r[3]) / 2, r[2] - r[0] - 0.08, 0.03, r[3] - r[1] - 0.08, blend(st.stone, '#5f4a30', 0.3), { j: 0.05 });
    for (const s of ['back', 'left', 'front', 'right']) side(g, s, q, (len) => {
      g.box(len / 2, y + 0.055, -0.05, len, 0.08, 0.09, st.wall, { j: 0.03 });
      const n = Math.max(3, Math.round(len / 0.24)), w = (len / (n * 2 - 1));
      for (let i = 0; i < n; i++) { const u = (i * 2 + 0.5) * w; if (pointy) g.plate([[u - w / 2, y + 0.09], [u + w / 2, y + 0.09], [u + w / 2, y + 0.09 + h * 0.55], [u, y + 0.1 + h * 1.15], [u - w / 2, y + 0.09 + h * 0.55]], -0.09, -0.01, st.wall, { j: 0.05 }); else { g.box(u, y + 0.09 + h / 2, -0.05, w, h, 0.09, st.stone, { j: 0.07 }); g.box(u, y + 0.1 + h, -0.05, w + 0.025, 0.025, 0.115, st.trim); } }
    });
  }

  // Praporec se znakem země na zdi
  function banner(g, u, y, w, h, team, k) {
    g.piece(u, y, 0.05, () => {
      g.rod([u - w * 0.62, y, 0.05], [u + w * 0.62, y, 0.05], 0.013, GOLD, { shine: 0.8 });
      g.plate([[u - w / 2, y], [u - w / 2, y - h], [u, y - h * 0.8], [u + w / 2, y - h], [u + w / 2, y]], 0.035, 0.05, blend(team.color, '#5a5045', 0.18));
      for (const s of [-1, 1]) g.box(u + s * (w / 2 - 0.012), y - h * 0.46, 0.051, 0.014, h * 0.9, 0.006, GOLD, { skip: 'ub' });
      emblem(g, u, y - h * 0.4, 0.055, w * 0.3, k);
    });
  }
  function emblem(g, x, y, z, s, k) {
    const p = (pts, c = GOLD) => g.plate(pts.map(([a, b]) => [x + a * s, y + b * s]), z, z + 0.012, c, { shine: 0.5 });
    if (k === 'cz') p([[-0.9, -0.7], [0.9, -0.7], [1.1, 0.7], [0.45, 0.05], [0, 1], [-0.45, 0.05], [-1.1, 0.7]]);
    else if (k === 'fr') { p([[0, -1.1], [0.35, -0.2], [0.4, 0.5], [0, 1.3], [-0.4, 0.5], [-0.35, -0.2]]); for (const m of [1, -1]) p([[0.35 * m, -0.6], [0.6 * m, 0.2], [1 * m, 0.6], [1.25 * m, 0.1], [1 * m, -0.05], [0.9 * m, -0.6]]); } else if (k === 'jp') {
      const o = []; for (let i = 0; i < 5; i++) for (const [a, r] of [[-0.63, 0.42], [-0.42, 0.95], [-0.16, 1.2], [0, 1], [0.16, 1.2], [0.42, 0.95]]) { const q = Math.PI / 2 + (i * Math.PI * 2) / 5 + a; o.push([Math.cos(q) * r, Math.sin(q) * r]); }
      p(o, '#fbe9ee'); g.cyl(x, y, z + 0.012, s * 0.28, s * 0.28, 0.008, 8, GOLD, { rx: Math.PI / 2, shine: 0.5 });
    } else {
      const o = []; for (let i = 0; i <= 12; i++) { const a = 0.6 + (i / 12) * 5.08; o.push([Math.cos(a), Math.sin(a)]); } for (let i = 12; i >= 0; i--) { const a = 0.85 + (i / 12) * 4.58; o.push([0.3 + Math.cos(a) * 0.76, Math.sin(a) * 0.76]); } p(o, '#f6efdc');
    }
  }

  // ---- drobnosti kolem domů ----
  function barrel(g, x, z, s = 1) {
    g.piece(x, 0.15, z, () => { g.lathe(x, 0, z, [[0.085, 0], [0.108, 0.07], [0.115, 0.13], [0.108, 0.19], [0.085, 0.26]].map(([a, b]) => [a * s, b * s]), 12, '#8d5c30', { paint: (q) => blend('#8d5c30', q % 2 ? '#5f3b1c' : '#b07c45', 0.4) }); g.cyl(x, 0.235 * s, z, 0.083 * s, 0.083 * s, 0.01, 12, '#a87643'); for (const y of [0.06, 0.2]) g.ring(x, y * s, z, 0.106 * s, 0.009, IRON, { rx: Math.PI / 2, shine: 0.5, seg: 12 }); });
  }
  function crate(g, x, z, s, ry = 0.3, y = 0) {
    g.piece(x, y + s / 2, z, () => g.in(x, y, z, ry, () => { g.box(0, s / 2, 0, s * 0.94, s * 0.94, s * 0.94, '#a9793f'); for (const a of [-1, 1]) for (const b of [-1, 1]) { g.box((a * s) / 2, s / 2, (b * s) / 2, 0.03, s, 0.03, '#76502a'); g.box(0, s / 2 + (a * s) / 2, (b * s) / 2, s, 0.03, 0.03, '#76502a'); g.box((b * s) / 2, s / 2 + (a * s) / 2, 0, 0.03, 0.03, s, '#76502a'); } }));
  }
  function logs(g, x, z, ry = 0, rows = 3, len = 0.6) {
    g.in(x, 0, z, ry, () => { for (let i = 0; i < rows; i++) for (let k = 0; k < rows - i; k++) { const Z = (k - (rows - i - 1) / 2) * 0.115, y = 0.055 + i * 0.098; g.piece(0, y, Z, () => { g.cyl(-len / 2, y, Z, 0.056, 0.056, len, 8, '#7a5230', { rz: -Math.PI / 2, j: 0.12 }); g.cyl(len / 2, y, Z, 0.047, 0.047, 0.006, 8, '#dcb27a', { rz: -Math.PI / 2 }); g.cyl(-len / 2 - 0.006, y, Z, 0.047, 0.047, 0.006, 8, '#dcb27a', { rz: -Math.PI / 2 }); }); } });
  }
  function sack(g, x, z, s = 1) { g.piece(x, 0.1, z, () => { g.ball(x, 0.09 * s, z, 0.1 * s, 0.11 * s, 0.09 * s, '#c9ae7c'); g.cyl(x, 0.18 * s, z, 0.03 * s, 0.05 * s, 0.05 * s, 7, '#b4986a'); }); }
  function pole(g, x, y, z, h) { g.cyl(x, y, z, 0.02, 0.014, h, 6, '#5c3f24'); g.ball(x, y + h, z, 0.03, 0.03, 0.03, GOLD, { shine: 1, seg: 6 }); return { x, y: y + h - 0.02, z }; }
  function chimney(g, x, z, y0, y1, st) { const n = Math.round((y1 - y0) / 0.11); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) g.in(x, y0 + (i + 0.5) * ((y1 - y0) / n), z, (k * Math.PI) / 2, () => g.box(0, 0, 0.07, 0.16 + (k % 2) * 0.01, (y1 - y0) / n - 0.008, 0.06, st.stone, { j: 0.12 })); g.box(x, y1, z, 0.26, 0.045, 0.26, st.trim); g.box(x, y1 + 0.03, z, 0.15, 0.03, 0.15, DARK); }
  function awning(g, x0, z0, x1, z1, y, team) { // plátěná stříška tržiště
    for (const [x, z, h] of [[x0, z0, y + 0.2], [x1, z0, y + 0.2], [x0, z1, y], [x1, z1, y]]) g.cyl(x, 0, z, 0.024, 0.02, h, 6, '#6d4a2a');
    const n = 7, m = 5, dx = (x1 - x0 + 0.16) / n;
    for (let i = 0; i < n; i++) g.piece(x0 + i * dx, y + 0.1, (z0 + z1) / 2, () => {
      const c = i % 2 ? '#f0e6cc' : blend(team.color, '#5a5045', 0.18), X = x0 - 0.08 + (i + 0.5) * dx;
      for (let k = 0; k < m; k++) { const f = (t) => y + 0.2 - 0.2 * t - Math.sin(t * Math.PI) * 0.045, a = k / m, b = (k + 1) / m, z = (t) => z0 - 0.06 + (z1 - z0 + 0.14) * t, l = Math.hypot(z(b) - z(a), f(b) - f(a)); g.box(X, (f(a) + f(b)) / 2 + 0.02, (z(a) + z(b)) / 2, dx, 0.014, l + 0.004, c, { rx: Math.atan2(f(a) - f(b), z(b) - z(a)) }); }
      g.plate([[X - dx / 2, y + 0.02], [X - dx / 2, y - 0.05], [X, y - 0.085], [X + dx / 2, y - 0.05], [X + dx / 2, y + 0.02]], z1 + 0.075, z1 + 0.09, i % 2 ? '#dccfae' : team.color);
    });
  }
  function paving(g, w, seed) { // nepravidelná dlažba, na krajích řídne
    const rnd = VV.rng(seed), s = 0.2;
    for (let j = 0; j * s < w; j++) for (let i = 0; i * s < w; i++) {
      const x = (i + 0.5 + (j % 2) * 0.4 + (rnd() - 0.5) * 0.25) * s, z = (j + 0.5 + (rnd() - 0.5) * 0.25) * s, e = Math.min(x, z, w - x, w - z);
      if (e < 0.06 || (e < 0.5 && rnd() > 0.25 + e * 1.4)) continue;
      const r = s * (0.5 + rnd() * 0.12);
      g.cyl(x, 0, z, r, r * 0.86, 0.022 + rnd() * 0.014, 6, ['#a99f8b', '#988d78', '#b9af9a', '#8f8674'][Math.floor(rnd() * 4)], { ry: rnd() * 3, j: 0.05, flat: true, oval: 0.8 + rnd() * 0.25 });
    }
  }
  function target(g, x, z, team) {
    g.piece(x, 0.3, z, () => g.in(x, 0, z, 0.75, () => { for (const s of [-1, 1]) g.rod([s * 0.15, 0, 0.06], [s * 0.03, 0.62, -0.02], 0.016, '#6d4a2a'); g.rod([0, 0, -0.24], [0, 0.6, -0.03], 0.016, '#6d4a2a'); [[0.2, '#d9b878'], [0.15, '#f0e6cc'], [0.105, team.color], [0.045, GOLD]].forEach(([r, c], i) => g.cyl(0, 0.42, i * 0.012, r, r, 0.05, 16, c, { rx: Math.PI / 2 - 0.1 })); g.rod([0.06, 0.47, 0.06], [0.12, 0.54, 0.3], 0.007, '#4a321c'); }));
  }
  function rack(g, x, z, ry) {
    g.piece(x, 0.3, z, () => g.in(x, 0, z, ry, () => {
      for (const s of [-1, 1]) { g.rod([s * 0.36, 0, 0], [s * 0.36, 0.42, 0], 0.022, '#6d4a2a'); }
      g.rod([-0.38, 0.38, 0], [0.38, 0.38, 0], 0.018, '#6d4a2a'); g.rod([-0.38, 0.1, 0.02], [0.38, 0.1, 0.02], 0.014, '#6d4a2a');
      for (let i = 0; i < 6; i++) { const X = -0.29 + i * 0.116; g.rod([X, 0, 0.09], [X, 0.74, -0.03], 0.011, '#8b6437'); g.cyl(X, 0.73, -0.028, 0.026, 0.001, 0.12, 4, '#e3e8ec', { shine: 1, rx: -0.16, flat: true }); }
    }));
  }
  function dummy(g, x, z) { g.piece(x, 0.35, z, () => g.in(x, 0, z, 0.8, () => { g.rod([0, 0, 0], [0, 0.72, 0], 0.024, '#6d4a2a'); g.rod([-0.24, 0.52, 0], [0.24, 0.52, 0], 0.02, '#6d4a2a'); g.ball(0, 0.46, 0, 0.09, 0.14, 0.08, '#cfa95c'); g.ball(0, 0.7, 0, 0.065, 0.07, 0.065, '#dcbb73'); g.ring(0, 0.42, 0, 0.088, 0.012, '#7a5230', { rx: Math.PI / 2 }); })); }
  function hay(g, x, z, ry) { g.piece(x, 0.1, z, () => g.in(x, 0, z, ry, () => { g.box(0, 0.1, 0, 0.34, 0.2, 0.2, '#d6b35c', { j: 0.05 }); for (const s of [-0.09, 0.09]) g.box(s, 0.1, 0, 0.02, 0.21, 0.21, '#8a6a30'); })); }
  function dormer(g, x, y, z, ry, st) { // vikýř ve střeše
    g.piece(x, y + 0.1, z, () => g.in(x, y, z, ry, () => { g.box(0, 0.11, -0.12, 0.24, 0.24, 0.4, st.wall); g.box(0, 0.12, 0.083, 0.13, 0.15, 0.014, '#34444e', { shine: 0.8 }); g.box(0, 0.12, 0.09, 0.014, 0.15, 0.014, st.beam); for (const s of [-1, 1]) { g.box(s * 0.085, 0.12, 0.09, 0.024, 0.2, 0.02, st.beam); g.box(s * 0.085, 0.29, -0.09, 0.23, 0.03, 0.46, st.roof, { rz: -s * 0.72, j: 0.05 }); } g.plate([[-0.12, 0.23], [0.12, 0.23], [0, 0.34]], 0.06, 0.082, st.wall); }));
  }

  const win = (u, w, y, h, o) => ({ kind: 'window', u, w, y, h, ...o }), door = (u, w, h, o) => ({ kind: 'door', u, w, y: 0, h, ...o }), gate = (u, w, h, o) => ({ kind: 'gate', u, w, y: 0, h, ...o });

  // ---- japonské stavby ----
  const grow = (r, d) => [r[0] - d, r[1] - d, r[2] + d, r[3] + d];
  // Kamenná podezdívka, která se dolů rozšiřuje
  function plinth(g, r, h, st, out = 0.12) { const n = Math.max(2, Math.round(h / 0.15)); for (let i = 0; i < n; i++) walls(g, grow(r, out * (1 - i / n) ** 1.6), (h * i) / n, h / n, st, 'stone', {}); }
  // Prohnutá stříška kolem obdélníku r: přesah `over` ven, `inset` dovnitř, nahoře o h výš, rohy se zvedají
  function skirt(g, r, y, h, st, over, inset) {
    const cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2, run = over + inset, out = grow(r, over), W = out[2] - out[0], D = out[3] - out[1], prof = [[0, 1], [0.5, 0.36], [1, 0]];
    g.box(cx, y - 0.005, cz, W - 0.05, 0.035, D - 0.05, st.trim);
    for (let k = 0; k < 4; k++) {
      const len = k % 2 ? D : W, dist = (k % 2 ? W : D) / 2 - run;
      for (let i = 0; i < 2; i++) {
        const [a, ha] = prof[i], [b, hb] = prof[i + 1], dz = (b - a) * run, dy = (ha - hb) * h;
        g.in(cx, 0, cz, (k * Math.PI) / 2, () => g.in(0, y + ha * h, dist + a * run, 0, () => tiles(g, len, Math.hypot(dz, dy), (t) => len - 2 * run * (1 - a - (b - a) * t), st), Math.atan2(dy, dz)));
      }
      const sx = k === 0 || k === 3 ? 1 : -1, sz = k < 2 ? 1 : -1, at = (t, u) => [cx + sx * (W / 2 - run * (1 - t)), y + u * h + 0.03, cz + sz * (D / 2 - run * (1 - t))], dark = blend(st.roof, '#000000', 0.2);
      const p = [at(0, 1), at(0.5, 0.36), at(0.86, 0.1), at(1.06, 0.1 + 0.06 / h)]; for (let i = 0; i < 3; i++) g.rod(p[i], p[i + 1], 0.034, dark, { j: 0.06 });
      g.ball(...p[3], 0.028, 0.028, 0.028, GOLD, { shine: 0.8, seg: 5 });
    }
  }
  // Valbová střecha se štíty; vrací výšku hřebene
  function irimoya(g, r, y, st, o = {}) {
    const { over = 0.17, inset = 0.24, h = 0.26, rise = 0.34, axis = 'x' } = o, q = grow(r, -inset), cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2, top = y + h + rise;
    skirt(g, r, y, h, st, over, inset); gable(g, q, y + h - 0.03, rise, axis, st);
    const e = (axis === 'x' ? q[2] - q[0] : q[3] - q[1]) / 2 + 0.07;
    for (const s of [-1, 1]) { // zlaté ryby na koncích hřebene
      const x = axis === 'x' ? cx + s * e : cx, z = axis === 'x' ? cz : cz + s * e, ux = axis === 'x' ? -s : 0, uz = axis === 'x' ? 0 : -s;
      if (o.fish) g.piece(x, top, z, () => { g.ball(x, top + 0.05, z, 0.05, 0.05, 0.05, GOLD, { shine: 1, seg: 7 }); g.rod([x, top + 0.06, z], [x - ux * 0.05, top + 0.17, z - uz * 0.05], 0.04, GOLD, { r1: 0.02, shine: 1 }); g.rod([x - ux * 0.05, top + 0.16, z - uz * 0.05], [x + ux * 0.02, top + 0.25, z + uz * 0.02], 0.02, GOLD, { r1: 0.045, shine: 1 }); });
      else g.ball(x, top + 0.03, z, 0.05, 0.06, 0.05, blend(st.roof, '#000000', 0.25), { seg: 7 });
    }
    return top;
  }
  // Bílé patro s tmavým dřevem dole a trámem pod střechou
  function storey(g, r, y, h, st, holes = {}) {
    walls(g, r, y, h, st, 'plaster', holes); const dado = Math.min(0.2, h * 0.3);
    for (const s of Object.keys(SIDES)) side(g, s, r, (len) => {
      const doors = (holes[s] || []).filter((q) => q.kind !== 'window'), n = Math.max(3, Math.round(len / 0.13));
      for (let i = 0; i < n; i++) { const u = ((i + 0.5) * len) / n; if (doors.every((q) => Math.abs(q.u * len - u) > q.w / 2 + 0.06)) g.box(u, y + dado / 2, 0.012, len / n - 0.01, dado, 0.03, st.beam, { j: 0.12, skip: 'b' }); }
      g.box(len / 2, y + h - 0.03, 0.012, len + 0.04, 0.06, 0.05, st.beam, { j: 0.08 }); for (const u of [0.025, len - 0.025]) g.box(u, y + h / 2, 0.01, 0.05, h, 0.04, st.beam, { j: 0.08 });
    });
  }
  // Ozdobný štít nad okapem: u = střed, z = líc, w = šířka
  function peak(g, u, y, z, w, st) {
    const h = w * 0.52, a = Math.atan2(h, w / 2), l = Math.hypot(h, w / 2) + 0.07;
    g.piece(u, y + h / 2, z, () => {
      g.plate([[u - w / 2, y], [u + w / 2, y], [u, y + h]], z - 0.22, z, st.wall); g.box(u, y + h * 0.4, z + 0.01, 0.04, h * 0.7, 0.03, st.beam);
      for (const s of [-1, 1]) { g.box(u + s * (w / 4 + 0.015), y + h / 2 + 0.03, z - 0.1, l, 0.05, 0.36, st.roof, { rz: -s * a, j: 0.08, skip: '' }); g.box(u + s * (w / 4 + 0.015), y + h / 2 + 0.012, z + 0.085, l, 0.05, 0.03, st.trim, { rz: -s * a, skip: '' }); }
      g.ball(u, y + h + 0.05, z + 0.07, 0.045, 0.045, 0.045, GOLD, { shine: 1, seg: 6 });
    });
  }
  // Hradní věž: podezdívka a patra, každé menší a se svou střechou; vrací výšku hřebene
  function keep(g, r, base, tiers, st, o = {}) {
    const step = o.step || 0.13; plinth(g, r, base, st, o.out); let y = base;
    for (let i = 0; i < tiers.length; i++) {
      const q = grow(r, -step * i), h = tiers[i], wy = y + h - 0.36, m = Math.max(1, Math.round((q[2] - q[0]) / 0.55)), all = Array.from({ length: m }, (_, j) => win((j + 0.5) / m, 0.22, wy, 0.2, { flat: true }));
      storey(g, q, y, h, st, { all }); y += h;
      if (i < tiers.length - 1) {
        skirt(g, q, y, 0.2, st, 0.16, step);
        if (o.gables && i % 2 === 0) for (const s of ['front', 'right']) side(g, s, q, (len) => peak(g, len / 2, y + 0.02, 0.07, 0.62 - i * 0.08, st));
        y += 0.2;
      } else y = irimoya(g, q, y, st, { over: 0.17, inset: 0.15, h: 0.2, rise: o.rise || 0.36, axis: 'x', fish: true });
    }
    return y;
  }
  function torii(g, x, z, ry, s, red) {
    g.piece(x, 0.4, z, () => g.in(x, 0, z, ry, () => {
      for (const k of [-1, 1]) { g.cyl(k * 0.3, 0, 0, 0.055, 0.05, 0.08, 9, '#3a3532'); g.rod([k * 0.3, 0.05, 0], [k * 0.265, 0.72, 0], 0.036, red, { seg: 9 }); }
      g.box(0, 0.56, 0, 0.72, 0.05, 0.045, red); g.box(0, 0.64, 0, 0.06, 0.12, 0.03, GOLD, { shine: 0.5 }); g.box(0, 0.74, 0, 0.84, 0.05, 0.07, red);
      for (const k of [-1, 1]) g.box(k * 0.235, 0.795, 0, 0.5, 0.045, 0.1, '#34302f', { rz: k * 0.09 });
    }, 0, 0, s));
  }
  function sakura(g, x, z, s) {
    const at = (a, b, c) => [x + a * s, b * s, z + c * s];
    g.rod(at(0, 0, 0), at(0.05, 0.4, 0.02), 0.045 * s, '#5a4038', { r1: 0.032 * s }); g.rod(at(0.05, 0.38, 0.02), at(-0.17, 0.66, 0.06), 0.028 * s, '#5a4038'); g.rod(at(0.05, 0.38, 0.02), at(0.2, 0.68, -0.06), 0.026 * s, '#5a4038'); g.rod(at(0.05, 0.38, 0.02), at(0.02, 0.76, 0.1), 0.024 * s, '#5a4038');
    const pink = ['#f3b6c8', '#f8cfda', '#eaa0b8', '#fbdde4'];
    for (const [a, b, c, r] of [[-0.19, 0.7, 0.06, 0.17], [0.2, 0.72, -0.05, 0.17], [0.02, 0.84, 0.08, 0.19], [0.05, 0.72, -0.17, 0.14], [0.08, 0.66, 0.2, 0.14]]) g.piece(...at(a, b, c), () => { for (let i = 0; i < 11; i++) { const q = i * 2.4, e = 1 - (2 * i + 1) / 11, w = Math.sqrt(1 - e * e) * r * 0.75, k = r * (0.4 + g.rnd() * 0.16) * s; g.rock(...at(a + Math.cos(q) * w, b + e * r * 0.6, c + Math.sin(q) * w), k, k * 0.8, k, pink[i % 4]); } });
    for (let i = 0; i < 9; i++) g.box(x + Math.cos(i * 2.4) * 0.09 * Math.sqrt(i) * s, 0.025, z + Math.sin(i * 2.4) * 0.09 * Math.sqrt(i) * s, 0.03, 0.008, 0.025, pink[i % 4], { ry: i });
  }
  function lantern(g, x, z, st) { // kamenná lucerna
    g.piece(x, 0.2, z, () => { g.box(x, 0.03, z, 0.16, 0.06, 0.16, st.stone); g.cyl(x, 0.06, z, 0.035, 0.03, 0.17, 8, st.stone); g.box(x, 0.25, z, 0.15, 0.035, 0.15, st.stone); g.box(x, 0.31, z, 0.09, 0.09, 0.09, '#ffdf8e', { shine: 0.6 }); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(x + a * 0.045, 0.31, z + b * 0.045, 0.02, 0.09, 0.02, st.stone); g.cyl(x, 0.355, z, 0.14, 0.03, 0.08, 4, blend(st.stone, '#000000', 0.15), { ry: Math.PI / 4, flat: true }); g.ball(x, 0.45, z, 0.025, 0.03, 0.025, st.stone, { seg: 6 }); });
  }

  // ---- budovy ----
  // Vybavení kempu: přístřešek, bedny, ohniště a plůtek
  function campGear(g, st, k) {
    const R = [1.4, 0.2, 1.84, 0.98];
    for (const x of [R[0], R[2]]) for (const z of [R[1], R[3]]) g.cyl(x, 0, z, 0.026, 0.022, x === R[0] ? 0.78 : 0.62, 6, st.beam);
    for (let i = 0; i < 5; i++) g.box((R[0] + R[2]) / 2, 0.71, R[1] - 0.04 + (i + 0.5) * 0.17, 0.6, 0.028, 0.16, '#a77a45', { rz: -0.35, j: 0.12, skip: '' });
    for (let i = 0; i < 9; i++) g.box(0.2 + i * 0.2, 0.15, 0.07, 0.03, 0.3 + (i % 2) * 0.04, 0.03, st.wood, { j: 0.1 });
    for (const y of [0.12, 0.24]) g.box(1, y, 0.07, 1.7, 0.03, 0.02, st.wood);
    for (let i = 0; i < 3; i++) g.box(1.0, 0.02, 1.32 + i * 0.18, 1.74, 0.035, 0.165, '#9a7143', { j: 0.12 }); // rošt pod suroviny
    g.during(0.8, 9, () => {
      crate(g, 1.62, 0.4, 0.24, 0.1); barrel(g, 1.6, 0.74, 0.95); sack(g, 1.44, 0.98, 0.8);
      for (let i = 0; i < 7; i++) { const a = i * 0.9; g.rock(1.32 + Math.cos(a) * 0.09, 0.03, 1.12 + Math.sin(a) * 0.09, 0.035, 0.03, 0.035, '#8b8578', { j: 0.1 }); }
      if (k === 'jp') lantern(g, 1.84, 1.2, st);
    });
  }
  // Hromada jedné suroviny v kempu, střed v počátku
  const heaps = {};
  VV.campPile = function (res) {
    if (heaps[res]) return heaps[res];
    const g = new Geo(11);
    if (res === 'wood') logs(g, 0, 0, Math.PI / 2, 4, 0.52);
    else for (const [x, z] of [[-0.12, -0.13], [0.12, -0.1], [0, 0.12]]) {
      if (res === 'gold') { g.box(x, 0.06, z, 0.21, 0.12, 0.17, '#76502a'); for (let i = 0; i < 6; i++) g.rock(x + (g.rnd() - 0.5) * 0.13, 0.14 + g.rnd() * 0.05, z + (g.rnd() - 0.5) * 0.1, 0.045, 0.04, 0.045, i % 2 ? '#f2b92c' : '#ffd95e', { shine: 1 }); } else {
        g.lathe(x, 0, z, [[0.075, 0], [0.105, 0.07], [0.115, 0.13], [0.09, 0.125]], 12, '#b98a4c', { paint: (s, i) => ((s + i) % 2 ? '#a87539' : '#cf9f5e') });
        for (let i = 0; i < 10; i++) { const a = i * 2.4, d = Math.sqrt(i / 10) * 0.085; g.ball(x + Math.cos(a) * d, 0.17 - d * 0.35, z + Math.sin(a) * d, 0.028, 0.028, 0.028, i % 4 ? '#c21f45' : '#e65377', { seg: 6, shine: 0.8 }); }
      }
    }
    return (heaps[res] = g.build());
  };

  const DRAW = {
    house(g, st, team, k) {
      if (k === 'cz') {
        const r = [0.27, 0.38, 1.7, 1.62], d = door(0.27, 0.27, 0.5), w1 = win(0.72, 0.2, 0.33, 0.24, { flat: true, shutters: true, flowers: true }), w2 = win(0.5, 0.2, 0.33, 0.24, { flat: true, shutters: true });
        const holes = { front: [d, w1], right: [w2], back: [w2], left: [w2] };
        g.box(0.985, 0.1, 1, 1.47, 0.2, 1.28, st.stone, { j: 0.03 });
        walls(g, [0.25, 0.36, 1.72, 1.64], 0, 0.2, st, 'stone', { front: [{ ...d, h: 0.2, kind: 'none', arch: 'flat' }] });
        walls(g, r, 0, 0.78, st, 'plaster', holes, false);
        for (const s of Object.keys(SIDES)) side(g, s, r, (len) => timber(g, len, 0.2, 0.58, st, holes[s]));
        chimney(g, 0.62, 0.78, 0.9, 1.72, st);
        gable(g, r, 0.78, 0.88, 'x', st); dormer(g, 1.2, 0.98, 1.42, 0, st);
        g.during(0.88, 9, () => { logs(g, 1.22, 1.84, 0.05, 3, 0.52); barrel(g, 1.86, 1.42); hay(g, 0.3, 1.82, 0.2); });
        return [pole(g, 1.72, 1.62, 1, 0.5)];
      }
      if (k === 'fr') {
        const r = [0.34, 0.27, 1.56, 1.7], w = win(0.72, 0.22, 0.36, 0.3, { shutters: true, flowers: true });
        walls(g, r, 0, 0.84, st, 'stone', { front: [door(0.5, 0.29, 0.52)], right: [win(0.27, 0.22, 0.36, 0.3, { shutters: true }), w], back: [], left: [w] });
        chimney(g, 1.32, 0.62, 0.9, 1.98, st);
        gable(g, r, 0.84, 1.02, 'z', st, { stone: true, eye: true }); dormer(g, 1.36, 1.12, 1.2, Math.PI / 2, st);
        g.during(0.88, 9, () => { barrel(g, 0.42, 1.88); sack(g, 1.75, 1.4); crate(g, 1.76, 1.68, 0.2); g.rock(0.7, 0.07, 1.8, 0.1, 0.09, 0.08, '#4e7a36'); g.rock(1.28, 0.08, 1.8, 0.11, 0.1, 0.09, '#557f38'); });
        return [pole(g, 0.95, 1.84, 0.27, 0.42)];
      }
      if (k === 'jp') {
        const r = [0.36, 0.36, 1.64, 1.5], w = (u) => win(u, 0.27, 0.36, 0.28, { flat: true });
        g.box(1, 0.05, 0.96, 1.46, 0.1, 1.34, st.stone, { j: 0.03 });
        for (let i = 0; i < 9; i++) g.box(0.3 + ((i + 0.5) * 1.4) / 9, 0.12, 1.6, 1.4 / 9 - 0.01, 0.04, 0.26, '#a77a45', { j: 0.12, skip: '' }); // veranda
        storey(g, r, 0, 0.8, st, { front: [door(0.5, 0.34, 0.6), w(0.18), w(0.82)], right: [w(0.3), w(0.7)], back: [w(0.5)], left: [w(0.5)] });
        for (const x of [0.32, 0.76, 1.24, 1.68]) g.rod([x, 0.1, 1.7], [x, 0.82, 1.62], 0.022, st.shutter);
        const top = irimoya(g, r, 0.8, st, { over: 0.2, inset: 0.26, h: 0.34, rise: 0.42 });
        g.during(0.88, 9, () => { sakura(g, 0.28, 1.86, 0.85); lantern(g, 1.8, 1.8, st); barrel(g, 1.86, 1.3, 0.9); });
        return [pole(g, 1, top - 0.02, 0.93, 0.45)];
      }
      const r = [0.24, 0.27, 1.72, 1.68], w = (u) => win(u, 0.23, 0.32, 0.32);
      walls(g, r, 0, 0.82, st, 'plaster', { front: [door(0.3, 0.27, 0.52, { trim: st.roof }), w(0.74)], right: [w(0.3), w(0.7)], back: [w(0.5)], left: [w(0.5)] });
      crenel(g, r, 0.82, st, { h: 0.12 });
      drum(g, 0.98, 0.98, 0.84, 0.53, 0.2, st.wall, { seg: 20, trim: st.trim, windows: [0.2, 1.37], arch: 'point', ww: 0.09, wh: 0.13 }); dome(g, 0.98, 1.06, 0.98, 0.5, st);
      g.during(0.88, 9, () => { barrel(g, 1.86, 1.5); sack(g, 1.86, 1.2, 0.9); sack(g, 1.5, 1.85); hay(g, 0.45, 1.85, 0); });
      return [pole(g, 1.6, 0.86, 0.4, 0.55)];
    },

    barracks(g, st, team, k, level) {
      const tower = [0.18, 0.18, 1.18, 1.18], long = [1.18, 0.28, 2.82, 1.2], wing = [0.22, 1.18, 1.16, 2.82], mode = k === 'os' ? 'plaster' : 'stone';
      const slit = [win(0.5, 0.20, 1.22, 0.32)], TH = 1.8;
      let flagY = k === 'cz' ? 2.95 : k === 'fr' ? 3.0 : 2.4;
      if (k === 'jp') flagY = keep(g, tower, 0.65, [0.95, 0.5], st) - 0.04; else walls(g, tower, 0, TH, st, mode, { front: slit, right: slit, back: slit, left: slit });
      if (k === 'cz') { // dřevěné podsebití
        const q = [0.08, 0.08, 1.28, 1.28]; g.box(0.68, TH + 0.02, 0.68, 1.24, 0.07, 1.24, st.beam);
        walls(g, q, TH + 0.05, 0.34, { ...st, wall: '#8a5f38' }, 'plaster', {}); for (const s of Object.keys(SIDES)) side(g, s, q, (len) => timber(g, len, TH + 0.05, 0.34, st, [], false));
        spire(g, q, TH + 0.39, 1.05, st, 0.1, false);
      } else if (k === 'fr') { crenel(g, tower, TH, st); spire(g, [0.36, 0.36, 1.0, 1.0], TH + 0.06, 1.2, st, 0.02, false); } else if (k === 'os') { crenel(g, tower, TH, st, { h: 0.14 }); drum(g, 0.68, 0.68, TH + 0.03, 0.4, 0.14, st.wall); dome(g, 0.68, TH + 0.18, 0.68, 0.37, st); }
      const hall = (r, axis) => {
        const s = axis === 'x' ? 'front' : 'right', e = axis === 'x' ? 'right' : 'front', arch = k === 'os' ? { trim: st.roof } : {};
        const holes = { [s]: [win(0.17, 0.21, 0.36, 0.28), door(0.5, 0.34, 0.6, arch), win(0.83, 0.21, 0.36, 0.28)], [e]: [] };
        if (k === 'cz') { walls(g, r, 0, 0.84, st, 'plaster', holes); g.with(new T.Matrix4(), () => { for (const q of Object.keys(SIDES)) side(g, q, r, (len) => { wall(g, len, 0, 0.26, st, 'stone', (holes[q] || []).filter((h) => h.kind === 'door').map((h) => ({ ...h, h: 0.26, kind: 'none', arch: 'flat' })), 0.06); timber(g, len, 0.26, 0.58, st, holes[q]); }); }); } else if (k === 'jp') storey(g, r, 0, 0.84, st, holes); else walls(g, r, 0, 0.86, st, mode, holes);
        side(g, e, r, (len) => banner(g, len / 2, 0.76, 0.26, 0.5, team, k));
        if (k === 'os') crenel(g, r, 0.86, st, { h: 0.14 }); else if (k === 'jp') irimoya(g, r, 0.84, st, { over: 0.15, inset: 0.2, h: 0.28, rise: 0.36, axis }); else gable(g, r, 0.85, k === 'fr' ? 0.92 : 0.8, axis, st, { stone: k === 'fr' });
      };
      hall(long, 'x'); hall(wing, 'z');
      g.during(0.9, 9, () => {
        target(g, 2.55, 1.72, team); target(g, 2.6, 2.3, team); rack(g, 1.78, 2.72, 0); dummy(g, 1.75, 1.9); barrel(g, 2.76, 2.76); hay(g, 2.2, 1.45, 0.1); hay(g, 2.28, 1.62, 0.5); crate(g, 1.42, 2.6, 0.2);
      });
      const flags = [pole(g, 0.68, flagY + 0.02, 0.68, 0.55)];
      if (level > 1) for (const [x, z] of [[2.76, 1.3], [1.3, 2.76]]) { // 2. úroveň: na koncích křídel strážní bašty s praporci
        const R = 0.25, h = 1.5;
        if (k === 'jp') { flags.push(pole(g, x - 0.02, keep(g, [x - 0.24, z - 0.24, x + 0.2, z + 0.2], 0.5, [0.85], st, { out: 0.08, rise: 0.24 }) - 0.04, z - 0.02, 0.5)); continue; }
        if (k === 'os') drum(g, x, z, 0, R, h, st.wall, { seg: 16 }); else stones(g, x, z, R, h, st);
        g.cyl(x, 0, z, R + 0.06, R + 0.03, 0.12, 16, st.trim); g.cyl(x, h - 0.07, z, R, R + 0.08, 0.1, 16, st.trim); drum(g, x, z, h + 0.03, R + 0.06, 0.22, st.wall, { seg: 16 });
        for (const q of [0, Math.PI / 4, Math.PI / 2]) { loop(g, x, h + 0.07, z, R + 0.06, q, 0.11); if (q % 1.5) loop(g, x, 0.95, z, R + 0.01, q, 0.24); }
        if (k === 'os') { dome(g, x, h + 0.28, z, 0.28, st, false); flags.push(pole(g, x, h + 0.6, z, 0.5)); } else { cone(g, x, z, h + 0.25, R + 0.11, 0.62, st); flags.push(pole(g, x, h + 0.82, z, 0.42)); }
      }
      return flags;
    },

    // Otevřená dřevěná věž: nahoře je místo pro jednoho člověka.
    lookout(g, st, team, k) {
      const r = [0.52, 0.52, 1.48, 1.48], D = VV.DECK - 0.03, a = 0.4, b = 0.52, mode = k === 'os' ? 'plaster' : 'stone';
      walls(g, r, 0, 0.62, st, mode, { front: [door(0.5, 0.27, 0.48, k === 'os' ? { trim: st.roof } : {})] });
      g.box(1, 0.65, 1, 1.12, 0.07, 1.12, st.beam, { j: 0.05 });
      const at = (t) => a + (b - a) * t, C4 = [[0, 0], [1, 0], [1, 1], [0, 1]], pt = (i, t) => { const [x, z] = C4[i % 4], e = at(t); return [x ? 2 - e : e, D * t, z ? 2 - e : e]; };
      for (let i = 0; i < 4; i++) {
        for (let s = 0; s < 4; s++) g.rod(pt(i, s / 4), pt(i, (s + 1) / 4 + 0.005), 0.055, st.beam, { seg: 6, j: 0.06 });
        g.rod(pt(i, 0.62), pt(i + 1, 0.62), 0.035, st.beam); g.rod(pt(i, 0.36), pt(i + 1, 0.62), 0.028, st.wood); g.rod(pt(i + 1, 0.36), pt(i, 0.62), 0.028, st.wood);
        g.rod(pt(i, 0.64), pt(i + 1, 0.96), 0.028, st.wood); g.rod(pt(i + 1, 0.64), pt(i, 0.96), 0.028, st.wood);
      }
      for (const z of [0.86, 1.14]) g.rod([1.94, 0, z], [1.72, D + 0.2, z], 0.022, st.wood);
      for (let i = 1; i < 12; i++) { const t = i / 12, x = 1.94 - 0.22 * t; g.rod([x, (D + 0.2) * t, 0.84], [x, (D + 0.2) * t, 1.16], 0.016, '#a77a45'); }
      for (const z of [0.4, 1, 1.6]) g.box(1, D - 0.07, z, 1.5, 0.08, 0.08, st.beam);
      for (let i = 0; i < 9; i++) g.box(0.25 + ((i + 0.5) * 1.5) / 9, D, 1, 1.5 / 9 - 0.01, 0.06, 1.5, '#a77a45', { j: 0.12, skip: '' });
      const rail = k === 'cz' ? st.wood : k === 'os' ? st.roof : st.shutter, q = [0.27, 0.27, 1.73, 1.73];
      for (const s of Object.keys(SIDES)) side(g, s, q, (len) => {
        const n = 9; for (let i = 0; i < n; i++) if (s !== 'right' || Math.abs(i - 4) > 1) g.box(((i + 0.5) * len) / n, D + 0.17, -0.02, len / n - 0.012, 0.26 + (i % 2) * 0.03, 0.03, rail, { j: 0.12, skip: '' });
        for (const u of [0.02, len - 0.02]) g.box(u, D + 0.2, -0.02, 0.07, 0.42, 0.07, st.beam);
        if (s !== 'right') g.box(len / 2, D + 0.33, -0.02, len, 0.035, 0.06, st.beam);
        if (s === 'front') banner(g, len / 2, D + 0.02, 0.32, 0.56, team, k);
      });
      g.during(0.88, 9, () => { barrel(g, 0.3, 1.8, 0.9); logs(g, 1.4, 1.84, 0.05, 2, 0.45); });
      return [pole(g, 0.36, D, 0.36, 1.2)];
    },

    // Kemp: stan podle země, za ním přístřešek se zásobami, vpředu místo na odložené suroviny.
    camp(g, st, team, k) {
      const cloth = k === 'jp' ? '#efe7d6' : '#e9dcbc', stripe = blend(team.color, '#5a5045', 0.15), dark = blend(cloth, '#000000', 0.25);
      let top;
      if (k === 'fr' || k === 'os') { // kulatý stan
        const x = 0.72, z = 0.68, r = 0.5, H = k === 'fr' ? 0.62 : 0.5; top = k === 'fr' ? 1.42 : 1.2;
        const roof = k === 'fr' ? [[r + 0.09, H - 0.02], [r * 0.62, H + 0.26], [r * 0.28, H + 0.52], [0.02, top]] : [[r + 0.08, H - 0.02], [r * 0.95, H + 0.2], [r * 0.7, H + 0.42], [r * 0.32, H + 0.58], [0.02, top]];
        g.lathe(x, 0, z, [[r + 0.05, 0], [r, H * 0.5], [r, H]], 24, cloth, { bands: 2, wedge: 3, paint: (s) => (s % 6 < 3 ? cloth : stripe) });
        g.lathe(x, 0, z, roof, 24, cloth, { wedge: 3, paint: (s) => (s % 6 < 3 ? stripe : cloth) });
        g.ring(x, H, z, r + 0.07, 0.022, k === 'os' ? GOLD : team.dark, { rx: Math.PI / 2, seg: 24 });
        const q = Math.PI / 4; g.in(x + Math.sin(q) * (r + 0.02), 0, z + Math.cos(q) * (r + 0.02), q, () => g.piece(0, 0.2, 0, () => { g.plate([[-0.13, 0], [0.13, 0], [0, 0.44]], -0.02, 0.03, DARK); for (const s of [-1, 1]) g.plate([[s * 0.13, 0], [s * 0.2, 0], [0, 0.48], [0, 0.42]], 0, 0.05, dark); }));
        for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.2, c = Math.cos(a), n = Math.sin(a); g.rod([x + c * (r + 0.07), H, z + n * (r + 0.07)], [x + c * (r + 0.16), 0, z + n * (r + 0.16)], 0.007, '#e6dcc0', { seg: 3 }); }
        g.during(0.7, 9, () => pole(g, x, top - 0.05, z, 0.42)); top += 0.33;
        const flag = { x, y: top, z };
        campGear(g, st, k); return [flag];
      }
      // Stan se sedlovou plachtou, vchod míří doprava
      const x0 = 0.24, x1 = 1.24, z = 0.7, half = 0.52, n = 6, dx = (x1 - x0) / n; top = 0.98;
      for (const x of [x0 + 0.03, x1 - 0.03]) g.cyl(x, 0, z, 0.028, 0.022, top + 0.06, 6, st.beam);
      g.rod([x0 - 0.06, top, z], [x1 + 0.08, top, z], 0.024, st.beam);
      const len = Math.hypot(half, top), an = Math.atan2(top, half);
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) g.box(x0 + (i + 0.5) * dx, top / 2, z + (s * half) / 2, dx, 0.022, len + 0.03, i % 3 === 1 ? stripe : cloth, { rx: s * an, skip: '' });
      g.in(x0 + 0.03, 0, z, Math.PI / 2, () => g.plate([[-half + 0.03, 0], [half - 0.03, 0], [0, top - 0.04]], -0.01, 0.01, dark));
      g.in(x1 - 0.06, 0, z, Math.PI / 2, () => { g.plate([[-half + 0.03, 0], [half - 0.03, 0], [0, top - 0.04]], -0.02, 0, DARK); for (const s of [-1, 1]) g.plate([[s * (half - 0.03), 0], [s * 0.2, 0], [0, top - 0.04]], 0.005, 0.025, cloth); });
      for (const x of [x0, x1]) for (const s of [-1, 1]) g.rod([x, 0.3, z + s * half * 0.7], [x + (x === x0 ? -0.1 : 0.1), 0, z + s * (half + 0.12)], 0.007, '#e6dcc0', { seg: 3 });
      campGear(g, st, k);
      return [pole(g, x0 + 0.03, top + 0.02, z, 0.45)];
    },

    // Kamenná věž se střílnami, každá země má jiný vršek.
    tower(g, st, team, k) {
      const TH = 2.1, r = [0.36, 0.36, 1.64, 1.64], slit = (y) => win(0.5, 0.13, y, 0.34, k === 'os' ? { trim: st.roof } : {});
      g.during(0.88, 9, () => { barrel(g, 1.84, 0.5, 0.9); crate(g, 0.24, 1.86, 0.2, 0.3); });
      if (k === 'fr') {
        stones(g, 1, 1, 0.66, TH, st); g.cyl(1, 0, 1, 0.76, 0.69, 0.16, 20, st.trim);
        for (const q of [0, Math.PI / 2]) { loop(g, 1, 1.5, 1, 0.68, q); g.in(1 + Math.sin(q) * 0.66, 0, 1 + Math.cos(q) * 0.66, q, () => banner(g, 0, 1.28, 0.28, 0.54, team, k)); }
        const dq = Math.PI / 4; g.in(1 + Math.sin(dq) * 0.68, 0, 1 + Math.cos(dq) * 0.68, dq, () => g.piece(0, 0.28, 0, () => { g.plate(archPath('round', 0, 0.38, 0, 0.62), -0.06, 0.04, st.trim); g.plate(archPath('round', 0, 0.28, 0, 0.56), 0, 0.055, st.wood); }));
        g.cyl(1, TH - 0.12, 1, 0.66, 0.84, 0.2, 20, st.trim); drum(g, 1, 1, TH + 0.08, 0.82, 0.42, st.stone, { seg: 20 });
        for (let i = 0; i < 8; i++) loop(g, 1, TH + 0.18, 1, 0.82, (i * Math.PI) / 4, 0.2);
        cone(g, 1, 1, TH + 0.5, 0.94, 1.1, st);
        return [pole(g, 1, TH + 1.55, 1, 0.55)];
      }
      if (k === 'jp') {
        const q = [0.38, 0.38, 1.62, 1.62], top = keep(g, q, 0.75, [0.95, 0.62], st, { out: 0.16, rise: 0.4 });
        side(g, 'front', grow(q, 0.13), (len) => g.piece(len / 2, 0.3, 0, () => { g.box(len / 2, 0.27, -0.04, 0.46, 0.54, 0.14, st.beam); for (let i = 0; i < 5; i++) g.box(len / 2 + (i - 2) * 0.07, 0.25, 0.035, 0.062, 0.48, 0.02, st.wood, { j: 0.1 }); }));
        for (const s of ['front', 'right']) side(g, s, q, (len) => banner(g, len / 2, 1.6, 0.24, 0.56, team, k));
        return [pole(g, 1, top - 0.04, 1, 0.6)];
      }
      const holes = [slit(0.62), slit(1.4)];
      walls(g, r, 0, TH, st, k === 'os' ? 'plaster' : 'stone', { front: [door(0.5, 0.3, 0.52, k === 'os' ? { trim: st.roof } : {}), slit(1.4)], right: holes, back: holes, left: holes });
      for (const s of Object.keys(SIDES)) side(g, s, r, (len) => { g.box(len / 2, 0.06, 0.02, len + 0.1, 0.12, 0.1, st.trim); for (const u of [0.2, 0.8]) if (s === 'front' || s === 'right') banner(g, len * u, 1.62, 0.22, 0.5, team, k); });
      if (k === 'cz') {
        const q = [0.22, 0.22, 1.78, 1.78], o = [0.2, 0.5, 0.8].map((u) => win(u, 0.17, TH + 0.14, 0.18, { flat: true })), all = { front: o, right: o, back: o, left: o };
        for (const s of Object.keys(SIDES)) side(g, s, r, (len) => { for (let i = 0; i < 5; i++) g.box(0.06 + (i * (len - 0.12)) / 4, TH - 0.08, 0.05, 0.06, 0.15, 0.16, st.beam); });
        g.box(1, TH + 0.02, 1, 1.58, 0.07, 1.58, st.beam);
        walls(g, q, TH + 0.05, 0.4, { ...st, wall: '#8a5f38' }, 'plaster', all); for (const s of Object.keys(SIDES)) side(g, s, q, (len) => timber(g, len, TH + 0.05, 0.4, st, o, false));
        spire(g, q, TH + 0.45, 1.05, st, 0.1, false);
        return [pole(g, 1, TH + 1.42, 1, 0.6)];
      }
      crenel(g, r, TH, st, { h: 0.2 });
      drum(g, 1, 1, TH + 0.03, 0.44, 0.26, st.wall, { seg: 18, trim: st.trim, windows: [0.2, 1.37], arch: 'point', ww: 0.09, wh: 0.16 }); dome(g, 1, TH + 0.32, 1, 0.41, st);
      return [pole(g, 0.52, TH, 0.52, 1.25)];
    },

    // Hlavní budova má v každé zemi vlastní stavbu, viz js/towns.js
    town: (g, st, team, k, level) => VV.TOWNS[k](g, st, team, k, level),
  };

  // ---- hradby a brána ----
  // Směry k sousedům po 45 stupních: 0 = +x, 2 = +z. Hradba je střed a rameno ke každému sousedovi.
  const DIR8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], THICK = 0.19, WALL_H = 0.98, GATE_H = VV.GATE_H = 1.34;
  // has(dx, dy) = stojí tam vlastní hradba nebo brána. Hradby: maska směrů, brána: směr zdi 0–3.
  VV.barrierVariant = function (type, has) {
    const on = DIR8.map(([x, y]) => has(x, y));
    if (type === 'gate') { let best = 0, top = 0; for (const k of [0, 2, 1, 3]) { const n = on[k] + on[k + 4]; if (n > top) { top = n; best = k; } } return best; }
    let m = 0;
    on.forEach((v, k) => { if (v && !(k % 2 && (on[k - 1] || on[(k + 1) % 8]))) m |= 1 << k; }); // úhlopříčka jen tam, kde nevede cesta přes roh
    return m;
  };
  function merlon(g, u, y, z, w, h, st) {
    if (st.arch === 'point') g.plate([[u - w / 2, y], [u + w / 2, y], [u + w / 2, y + h * 0.6], [u, y + h * 1.2], [u - w / 2, y + h * 0.6]], z - 0.045, z + 0.045, st.wall, { j: 0.05 });
    else { g.box(u, y + h / 2, z, w, h, 0.09, st.stone, { j: 0.07 }); g.box(u, y + h + 0.01, z, w + 0.025, 0.025, 0.115, st.trim); }
  }
  // Stříška na bílé zdi podél osy x
  function capRoof(g, a, b, st) {
    const n = Math.max(2, Math.round((b - a) / 0.1)), w = (b - a) / n;
    for (const s of [0, Math.PI]) g.in((a + b) / 2, WALL_H + 0.12, 0, s, () => { g.box(0, -0.015, 0.16, b - a, 0.03, 0.34, blend(st.roof, '#000000', 0.2)); for (let i = 0; i < n; i++) g.box(-(b - a) / 2 + (i + 0.5) * w, 0.012, 0.165, w * 0.62, 0.035, 0.35, st.roof, { j: 0.1 }); }, 0.5);
    g.box((a + b) / 2, WALL_H + 0.135, 0, b - a, 0.07, 0.08, blend(st.roof, '#000000', 0.12), { j: 0.05 });
  }
  // Kus zdi podél osy x od a do b, ochoz nahoře
  function rampart(g, a, b, st, k) {
    const r = [a, -THICK, b, THICK], len = b - a, n = Math.max(1, Math.round(len / 0.25));
    if (k === 'jp') {
      for (const s of ['back', 'front']) side(g, s, r, (l) => { wall(g, l, 0, 0.42, st, 'stone', []); wall(g, l, 0.42, WALL_H - 0.42, st, 'plaster', []); g.box(l / 2, 0.44, 0.01, l, 0.04, 0.04, st.beam); for (let i = 0; i < n; i++) g.box(((i + 0.5) * l) / n, 0.68, 0.002, 0.045, i % 2 ? 0.045 : 0.12, 0.012, DARK); });
      capRoof(g, a, b, st); return;
    }
    for (const s of ['back', 'front']) side(g, s, r, (l) => wall(g, l, 0, WALL_H, st, k === 'os' ? 'plaster' : 'stone', []));
    // Kameny přes spáru mezi díly, aby zdivo pokračovalo
    if (k !== 'os') for (let i = 0; i < 7; i += 2) for (const u of [a, b]) for (const z of [-1, 1]) g.box(u + (u === a ? 0.055 : -0.055), (i + 0.5) * (WALL_H / 7), z * (THICK - 0.009), 0.11, WALL_H / 7 - 0.013, 0.05, st.stone, { skip: 'ulr' });
    g.box((a + b) / 2, WALL_H - 0.02, 0, len, 0.07, THICK * 2 + 0.09, st.trim); g.box((a + b) / 2, WALL_H + 0.02, 0, len, 0.03, THICK * 2 - 0.08, blend(st.stone, '#5f4a30', 0.3));
    for (const z of [-1, 1]) for (let i = 0; i < n; i++) merlon(g, a + ((i + 0.5) * len) / n, WALL_H + 0.015, z * THICK, (len / n) * 0.56, 0.15, st);
  }
  DRAW.wall = function (g, st, team, k, mask = 17) {
    const on = DIR8.map((_, i) => (mask >> i) & 1), dirs = on.flatMap((v, i) => (v ? [i] : []));
    for (const i of dirs) g.in(0.5, 0, 0.5, (-i * Math.PI) / 4, () => rampart(g, 0, i % 2 ? Math.SQRT1_2 : 0.5, st, k));
    const bend = dirs.length === 2 ? Math.min(dirs[1] - dirs[0], 8 - dirs[1] + dirs[0]) : 0;
    if (bend === 4) return [];
    if (k === 'jp') {
      const R = THICK + 0.015;
      if (bend === 3) { g.cyl(0.5, 0, 0.5, R, R, 0.42, 12, st.stone); g.cyl(0.5, 0.42, 0.5, R, R, WALL_H - 0.42, 12, st.wall); g.cyl(0.5, WALL_H - 0.04, 0.5, R + 0.12, 0.04, 0.2, 12, st.roof); return []; }
      const q = [0.24, 0.24, 0.76, 0.76]; walls(g, q, 0, 0.5, st, 'stone', {}); storey(g, q, 0.5, 0.62, st); spire(g, q, 1.12, 0.3, st, 0.1, false); g.ball(0.5, 1.44, 0.5, 0.04, 0.05, 0.04, GOLD, { shine: 1, seg: 7 });
      return [];
    }
    if (bend === 3) { g.cyl(0.5, 0, 0.5, THICK + 0.015, THICK + 0.015, WALL_H + 0.05, 12, st.arch === 'point' ? st.wall : st.stone); return []; } // mírný ohyb jen vyplní spáru
    // Na rozích, koncích a křižovatkách stojí pilíř
    const q = [0.22, 0.22, 0.78, 0.78], top = WALL_H + 0.22;
    walls(g, q, 0, top, st, k === 'os' ? 'plaster' : 'stone', {}); crenel(g, q, top, st, { h: 0.13 });
    return [];
  };
  DRAW.gate = function (g, st, team, k, dir = 0) {
    const mode = k === 'os' ? 'plaster' : 'stone', D = 0.33, W = 0.3, R = 0.52, top = GATE_H + 0.42, flag = [];
    g.in(0.5, 0, 0.5, (-dir * Math.PI) / 4, () => {
      if (dir % 2) for (const s of [0, Math.PI]) g.in(0, 0, 0, s, () => rampart(g, R - 0.03, Math.SQRT1_2, st, k));
      for (const s of [-1, 1]) walls(g, s < 0 ? [-R, -D, -W, D] : [W, -D, R, D], 0, k === 'jp' ? 0.42 : GATE_H, st, mode, {});
      if (k === 'jp') for (const s of [-1, 1]) storey(g, s < 0 ? [-R, -D, -W, D] : [W, -D, R, D], 0.42, GATE_H - 0.42, st);
      const up = [-R, -D, R, D]; if (k === 'jp') storey(g, up, GATE_H, top - GATE_H, st); else walls(g, up, GATE_H, top - GATE_H, st, mode, {});
      g.box(0, GATE_H + 0.01, 0, W * 2, 0.02, D * 2 - 0.04, DARK, { skip: '' });
      // Oblouk nad průchodem z obou stran
      const arc = archPath(st.arch, 0, W * 2, 0.6, GATE_H - 0.66).slice(2), low = arc[0][1];
      for (const s of ['front', 'back']) side(g, s, up, () => {
        g.plate([[R - W, low], [R - W, GATE_H + 0.03], [R + W, GATE_H + 0.03], ...arc.map(([x, y]) => [x + R, y])], -0.08, 0.02, k === 'jp' ? st.shutter : st.trim, { j: 0.03 });
        banner(g, R, top - 0.05, 0.2, 0.36, team, k);
      });
      if (k === 'cz') { g.box(0, top + 0.02, 0, R * 2 + 0.12, 0.06, D * 2 + 0.12, st.beam); gable(g, [-R, -D, R, D], top + 0.03, 0.42, 'x', st); } else if (k === 'jp') irimoya(g, up, top, st, { over: 0.08, inset: 0.15, h: 0.16, rise: 0.24 }); else crenel(g, up, top, st, { h: 0.15 });
      if (k === 'fr') for (const s of [-1, 1]) { drum(g, s * 0.42, 0, top - 0.1, 0.13, 0.42, st.stone, { seg: 12 }); cone(g, s * 0.42, 0, top + 0.32, 0.17, 0.42, st); }
      if (k === 'os') { drum(g, 0, 0, top + 0.03, 0.24, 0.1, st.wall); dome(g, 0, top + 0.14, 0, 0.22, st, false); }
    });
    flag.push(pole(g, 0.5, top + (k === 'fr' ? 0.03 : k === 'jp' ? 0.36 : 0.42), 0.5, 0.5));
    return flag;
  };
  // Kostel: loď s lomenou střechou, hranolová věž s jehlancem a zlatými kříži
  DRAW.church = function (g, st, team, k) {
    const nave = [1.05, 0.95, 2.72, 2.1], tower = [0.32, 1.08, 1.12, 1.88], ap = [1.5, 0.55, 2.3, 0.95], H = 1.15, T = 2.35;
    const cross = (x, y, z, s) => g.piece(x, y, z, () => { g.box(x, y + 0.2 * s, z, 0.045 * s, 0.42 * s, 0.045 * s, GOLD, { shine: 1, skip: '' }); for (const a of [Math.PI / 4]) g.box(x, y + 0.26 * s, z, 0.26 * s, 0.045 * s, 0.045 * s, GOLD, { shine: 1, skip: '', ry: a }); });
    paving(g, 3, 31);
    plinth(g, nave, 0.16, st); plinth(g, tower, 0.16, st);
    walls(g, ap, 0, 0.8, st, 'plaster', {}); // sakristie vzadu
    walls(g, nave, 0.15, H - 0.15, st, 'plaster', { front: [win(0.2, 0.2, 0.36, 0.58), win(0.5, 0.2, 0.36, 0.58), win(0.8, 0.2, 0.36, 0.58)], back: [win(0.85, 0.2, 0.36, 0.58)], right: [door(0.5, 0.36, 0.72)] });
    for (const u of [1.08, 1.6, 2.15, 2.69]) g.piece(u, 0.4, 2.16, () => { g.box(u, 0.36, 2.17, 0.12, 0.72, 0.16, st.stone, { j: 0.06, skip: '' }); g.box(u, 0.76, 2.15, 0.13, 0.09, 0.13, st.trim, { rx: 0.5, skip: '' }); }); // opěráky
    gable(g, ap, 0.8, 0.3, 'z', st);
    gable(g, nave, H, 0.82, 'x', st, { eye: true });
    walls(g, tower, 0.15, T - 0.15, st, 'stone', { front: [door(0.5, 0.3, 0.62), win(0.5, 0.15, 1.02, 0.34), win(0.32, 0.17, 1.76, 0.42), win(0.68, 0.17, 1.76, 0.42)], all: [win(0.32, 0.17, 1.76, 0.42), win(0.68, 0.17, 1.76, 0.42)] });
    for (const y of [1.5, T]) g.box(0.72, y, 1.48, 0.92, 0.07, 0.92, st.trim, { j: 0.03, skip: '' });
    spire(g, tower, T + 0.03, 1.25, st, 0.09, false);
    cross(0.72, T + 1.2, 1.48, 1.15); cross(2.74, H + 0.85, 1.525, 0.75);
    side(g, 'front', tower, (len) => banner(g, len / 2, 1.42, 0.26, 0.36, team, k));
    // Živý plot, květiny a lavička u zdi
    for (const [x, z] of [[1.35, 2.5], [1.6, 2.54], [1.85, 2.5], [2.62, 2.42]]) g.piece(x, 0.1, z, () => { g.rock(x, 0.09, z, 0.13, 0.11, 0.11, '#4f7f35', { d: 1 }); for (let i = 0; i < 4; i++) g.rock(x + Math.cos(i * 1.7) * 0.09, 0.15, z + Math.sin(i * 1.7) * 0.08, 0.022, 0.022, 0.022, i % 2 ? '#f4efe2' : '#d8483f'); });
    return [pole(g, 0.3, 0, 2.55, 1.25)];
  };
  DRAW.trebuchet = function (g, st, team, k, variant, country) { VV.trebuchet.draw(g, country); return []; };
  // Padací mříž: visí dolů od vrchu průchodu, otevírá se zkrácením
  let bars = null;
  VV.gateBars = function () {
    if (bars) return bars;
    const g = new Geo(8);
    for (let i = 0; i < 5; i++) { const x = -0.24 + i * 0.12; g.box(x, -GATE_H / 2 + 0.03, 0, 0.032, GATE_H - 0.06, 0.032, '#5b3d24', { j: 0.1, skip: '' }); g.cyl(x, -GATE_H + 0.06, 0, 0.018, 0.002, 0.06, 4, IRON, { rx: Math.PI, shine: 0.5 }); }
    for (let i = 0; i < 6; i++) g.box(0, -0.15 - i * 0.2, 0, 0.58, 0.032, 0.045, IRON, { shine: 0.4, skip: '' });
    return (bars = g.build());
  };

  // Lešení, kolíky a hromady materiálu: na stavbě se objeví a po ní zmizí.
  const SHELL = VV.SHELL = { house: { r: [[0.27, 0.3, 1.7, 1.68, 0.95]], piles: [[1.75, 1.8], [0.4, 1.86]] }, barracks: { r: [[0.18, 0.18, 1.18, 1.18, 1.95], [1.18, 0.28, 2.82, 1.2, 0.95], [0.22, 1.18, 1.16, 2.82, 0.95]], piles: [[2.3, 2.2], [1.8, 1.7]] }, town: { r: [[0.32, 0.32, 1.5, 1.5, 2.9], [1.5, 0.46, 3.62, 1.76, 1.3], [0.46, 1.5, 1.66, 3.55, 1.3]], piles: [[2.6, 2.4], [3.2, 2.9], [2.3, 3.3]] },
    // podle země: 'town' + země
    towncz: { r: [[0.4, 0.4, 1.7, 1.7, 3.3], [1.7, 0.5, 3.4, 1.6, 1.9], [0.45, 2.2, 1.35, 3.1, 2.4]], piles: [[2.6, 2.4], [3.0, 2.9], [2.1, 2.9]] },
    townfr: { r: [[1.42, 0.45, 2.58, 2.14, 2.4], [0.65, 0.55, 3.35, 1.9, 1.6]], piles: [[2.6, 3.0], [3.3, 2.8], [1.2, 3.1]] },
    townos: { r: [[0.45, 0.45, 2.6, 2.6, 1.3], [0.8, 0.8, 2.25, 2.25, 2.1]], piles: [[3.4, 3.5], [3.6, 2.4], [2.3, 3.6]] },
    townjp: { r: [[0.5, 0.5, 2.5, 2.5, 3.2], [2.86, 0.42, 3.62, 1.18, 1.2], [0.42, 2.86, 1.18, 3.62, 1.2]], piles: [[3.2, 2.7], [3.4, 2], [2.4, 3.3]] },
    wall: { r: [[0.3, 0.3, 0.7, 0.7, 0.6]], piles: [] }, gate: { r: [[0.05, 0.17, 0.95, 0.83, 1.5]], piles: [] },
    trebuchet: { r: [[0.45, 0.35, 1.55, 1.65, 1.25]], piles: [[1.8, 1.6], [0.45, 1.88]] },
    church: { r: [[1.05, 0.95, 2.72, 2.1, 1.3], [0.32, 1.08, 1.12, 1.88, 2.4]], piles: [[2.3, 2.6], [1.3, 2.6]] },
    camp: { r: [[0.24, 0.2, 1.24, 1.2, 0.8]], piles: [[1.65, 1.6], [0.7, 1.7]] },
    lookout: { r: [[0.4, 0.4, 1.6, 1.6, 1.9]], piles: [[1.7, 1.8], [0.5, 1.86]] }, tower: { r: [[0.34, 0.34, 1.66, 1.66, 2.3]], piles: [[1.75, 1.86], [0.5, 1.88]] } };
  VV.shell = (type, country) => SHELL[type + VV.styleOf(country, type)] || SHELL[type];
  function scaffold(type, country, seed) {
    const shell = VV.shell(type, country);
    const g = new Geo(seed), w = VV.BUILDINGS[type].size, wood = '#a77a45', D = 0.15, gap = 0.5, rise = 0.42;
    const top = Math.max(...shell.r.map((q) => q[4]));
    const when = (y, h) => [0.05 + 0.6 * (y / top), 0.985 - 0.09 * (y / h)];
    for (const [x0, z0, x1, z1, h] of shell.r) for (const s of Object.keys(SIDES)) side(g, s, [x0, z0, x1, z1], (len) => {
      const n = Math.max(2, Math.round(len / gap)), levels = Math.floor(h / rise);
      for (let l = 0; l <= levels; l++) g.during(...when(l * rise, h), () => {
        for (let i = 0; i <= n; i++) g.rod([(i / n) * len, l * rise, D], [(i / n) * len, (l + 1) * rise + 0.06, D], 0.017, wood, { j: 0.12 });
        if (!l) return;
        g.rod([-0.05, l * rise, D], [len + 0.05, l * rise, D], 0.013, wood, { j: 0.1 });
        for (let i = 0; i < 2; i++) g.box(len / 2, l * rise + 0.02, 0.055 + i * 0.075, len + 0.06, 0.016, 0.066, '#c39a5c', { j: 0.12 });
        g.rod([((l % 2 ? 0 : 1) / n) * len, (l - 1) * rise, D], [((l % 2 ? 1 : 0) / n) * len, l * rise, D], 0.011, wood);
      });
    });
    // Kolíky s provazem
    g.during(-1, 0.12, () => { const e = 0.12, q = [[e, e], [w - e, e], [w - e, w - e], [e, w - e]]; q.forEach(([x, z], i) => { const b = q[(i + 1) % 4]; g.cyl(x, 0, z, 0.02, 0.026, 0.24, 5, wood); g.rod([x, 0.18, z], [b[0], 0.18, b[1]], 0.006, '#e6dcc0', { seg: 3 }); }); });
    // Hromady kamene a klád se postupně spotřebují
    shell.piles.forEach(([x, z], i) => {
      if (i % 2) for (let k = 0; k < 6; k++) g.during(0.01 + k * 0.004, 0.35 + (5 - k) * 0.09, () => { const row = k < 3 ? 0 : k < 5 ? 1 : 2, c = k < 3 ? k - 1 : k < 5 ? k - 3.5 : 0; g.cyl(x - 0.3, 0.05 + row * 0.09, z + c * 0.11, 0.052, 0.052, 0.62, 7, '#8a5d36', { rz: -Math.PI / 2, j: 0.12 }); });
      else for (let k = 0; k < 14; k++) g.during(0.01 + k * 0.003, 0.3 + ((13 - k) / 13) * 0.55, () => { const l = k < 9 ? 0 : k < 13 ? 1 : 2, q = k < 9 ? k : k < 13 ? k - 9 : 0, m = [3, 2, 1][l]; g.box(x + ((q % m) - (m - 1) / 2) * 0.16, 0.05 + l * 0.1, z + (Math.floor(q / m) - (m - 1) / 2) * 0.13, 0.145, 0.09, 0.115, '#b9ad97', { j: 0.1, ry: (g.rnd() - 0.5) * 0.3 }); });
    });
    return g.build();
  }

  const models = {}, sites = {};
  // Model budovy: { geo, flags: místa vlajek, h: výška }
  // variant = podoba: u hradeb a brány podle sousedů, u centra 2 pro druhou úroveň
  VV.buildingModel = function (type, country, variant) {
    const key = type + country + (variant === undefined ? '' : variant);
    if (models[key]) return models[key];
    const g = new Geo(42 + VV.BUILDINGS[type].size), H = { house: 1.9, barracks: 3.4, church: 4.2, town: 5, camp: 1.6, lookout: 2.6, tower: 3.8, wall: 1.3, gate: 2.6, trebuchet: 2.2 }[type], done = 9;
    g.time0 = (y) => [0.08 + 0.8 * Math.min(1, Math.max(0, y) / H) ** (type === 'house' ? 1 : 0.8), done];
    g.time = g.time0;
    // Okolí domů dostane na konci místo stavebního materiálu své vybavení, spodek zdí je ušpiněný.
    g.tint = (x, y) => 0.74 + 0.26 * Math.min(1, Math.max(0, y) / 0.3);
    const k = VV.styleOf(country, type), flags = DRAW[type](g, STYLE[k], VV.COUNTRIES[country], k, variant, country), geo = g.build();
    return (models[key] = { geo, flags, h: geo.boundingBox.max.y });
  };
  VV.scaffoldModel = (type, country) => { const own = type + VV.styleOf(country, type), key = SHELL[own] ? own : type; return sites[key] || (sites[key] = scaffold(type, country, 5)); };

  // Udusaná hlína pod stavbou: do ztracena
  const pads = {};
  VV.padModel = function (w) {
    if (pads[w]) return pads[w];
    const n = w * 8, pos = [], nor = [], col = [], idx = [], rnd = VV.rng(w * 7), c = new T.Color('#8c7850'), e0 = 0.35;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = -e0 + ((w + e0 * 2) * i) / n, z = -e0 + ((w + e0 * 2) * j) / n, d = Math.min(x, z, w - x, w - z), corner = Math.hypot(Math.max(0, w * 0.32 - Math.min(x, w - x)), Math.max(0, w * 0.32 - Math.min(z, w - z)));
      const a = Math.max(0, Math.min(1, (d + e0) / 0.5 - Math.max(0, corner - w * 0.28) * 3.5 - rnd() * 0.25)), k = 0.9 + rnd() * 0.2;
      pos.push(x, 0.008, z); nor.push(0, 1, 0); col.push(c.r * k, c.g * k, c.b * k, a * 0.92);
      if (i < n && j < n) { const p = j * (n + 1) + i; idx.push(p, p + n + 1, p + 1, p + 1, p + n + 1, p + n + 2); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(col), 4)); g.setIndex(idx);
    return (pads[w] = g);
  };

  // Jeřáb u větších staveb: { root, arm, rope, load }
  VV.craneModel = function (w) {
    const root = new T.Group(), arm = new T.Group(), load = new T.Group(), H = w * 0.72, R = w * 0.36, wood = '#a77a45', mesh = (g) => { const m = new T.Mesh(g.build(), VV.MAT.solid); m.castShadow = m.receiveShadow = true; return m; };
    const a = new Geo(3); for (const q of [0, 2.09, 4.19]) a.rod([Math.cos(q) * 0.32, 0, Math.sin(q) * 0.32], [0, H * 0.45, 0], 0.025, wood); a.cyl(0, 0, 0, 0.045, 0.035, H, 7, wood); a.ring(0, 0.05, 0, 0.3, 0.02, wood, { rx: Math.PI / 2 });
    const b = new Geo(4); b.rod([-R * 0.5, -0.06, 0], [R, 0.16, 0], 0.03, wood); b.rod([0, 0, 0], [0, 0.32, 0], 0.024, wood); b.rod([0, 0.3, 0], [R, 0.17, 0], 0.007, '#3a2d1c', { seg: 3 }); b.rod([0, 0.3, 0], [-R * 0.5, -0.05, 0], 0.007, '#3a2d1c', { seg: 3 }); b.box(-R * 0.48, -0.1, 0, 0.2, 0.18, 0.18, '#857a64', { j: 0.1 }); b.cyl(R - 0.02, 0.14, -0.025, 0.05, 0.05, 0.05, 10, '#6d4a2a', { rx: Math.PI / 2 });
    const r = new Geo(5); r.cyl(0, -1, 0, 0.007, 0.007, 1, 4, '#2f2417'); const l = new Geo(6); l.box(0, -0.11, 0, 0.18, 0.12, 0.14, '#c9bea6', { j: 0.05 }); l.box(0, -0.11, 0, 0.03, 0.13, 0.15, '#4a3a24');
    const rope = mesh(r); load.add(mesh(l)); arm.add(mesh(b), rope, load); rope.position.x = load.position.x = R; rope.position.y = 0.14; arm.position.y = H; root.add(mesh(a), arm);
    return { root, arm, rope, load, H };
  };
  VV.STYLE = STYLE;
  // Stavebnice pro js/towns.js
  VV.Kit = { keep, storey, torii, sakura, lantern, SIDES, GOLD, IRON, DARK, MORTAR, side, archPath, wall, timber, walls, tiles, gable, spire, cone, dome, drum, stones, loop, crenel, banner, barrel, crate, logs, sack, pole, chimney, awning, paving, target, rack, dummy, hay, dormer, win, door, gate };
})(globalThis.VV = globalThis.VV || {});
