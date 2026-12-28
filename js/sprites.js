// Veškerá grafika se kreslí kódem do pomocných pláten (žádné obrázky ke stažení).
// Políčko má na obrazovce 64 x 32 bodů, světlo přichází zleva.
(function (VV) {
  'use strict';
  const HW = 32, HH = 16, S = 2; // S = rozlišení spritů vůči obrazovce
  VV.HW = HW; VV.HH = HH;

  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  VV.canvas = canvas;

  function mix(hex, amt) { // amt < 0 ztmaví, > 0 zesvětlí
    const n = parseInt(hex.slice(1), 16), t = amt < 0 ? 0 : 255, a = Math.abs(amt);
    const f = (v) => Math.round(v + (t - v) * a);
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }

  const STYLE = {
    cz: { wall: '#e9dcbf', stone: '#a89c86', roof: '#b4472c', beam: '#5b3a22', kind: 'gable' },
    fr: { wall: '#ddd3bd', stone: '#b3ab9b', roof: '#4c5f7c', beam: '#54483c', kind: 'spire' },
    os: { wall: '#e3c795', stone: '#c5a36c', roof: '#3f9c92', beam: '#7a4f28', kind: 'dome' },
  };

  // Malíř jedné budovy. Souřadnice: x, y v políčkách, z v bodech nad zemí.
  class Painter {
    constructor(w, height, seed) {
      this.w = w;
      this.pad = 26;
      this.ox = w * HW + this.pad; this.oy = height;
      this.width = w * HW * 2 + this.pad * 2; this.height = height + w * HH * 2 + this.pad;
      this.c = canvas(this.width * S, this.height * S);
      this.g = this.c.getContext('2d');
      this.g.scale(S, S);
      this.rnd = VV.rng(seed);
      this.flags = [];
    }
    p(x, y, z = 0) { return [this.ox + (x - y) * HW, this.oy + (x + y) * HH - z]; }
    poly(pts, fill, stroke, lw = 0.7) {
      const g = this.g;
      g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath();
      if (fill) { g.fillStyle = fill; g.fill(); }
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); }
    }
    // Kreslí do roviny stěny: X zleva doprava v bodech, Y nahoru (záporné).
    face(side, x0, y0, x1, y1, z, fn) {
      const g = this.g, o = side === 'L' ? this.p(x0, y1, z) : this.p(x1, y1, z);
      g.save(); g.transform(1, side === 'L' ? 0.5 : -0.5, 0, 1, o[0], o[1]);
      fn(g, (side === 'L' ? x1 - x0 : y1 - y0) * HW); g.restore();
    }
    shadow(x0, y0, x1, y1, len) {
      const g = this.g; g.save(); g.filter = 'blur(3px)';
      this.poly([this.p(x0, y1), this.p(x1, y1), this.p(x1 + len, y0 + len * 0.5), this.p(x1 + len * 0.7, y0 - len * 0.2), this.p(x0, y0)], 'rgba(20,16,8,.38)');
      g.restore();
    }
    ground(x0, y0, x1, y1, color) {
      const g = this.g, q = [this.p(x0, y0), this.p(x1, y0), this.p(x1, y1), this.p(x0, y1)];
      this.poly(q, color);
      g.save(); this.poly(q); g.clip();
      for (let i = 0; i < (x1 - x0) * (y1 - y0) * 34; i++) {
        const [x, y] = this.p(x0 + this.rnd() * (x1 - x0), y0 + this.rnd() * (y1 - y0));
        g.fillStyle = this.rnd() < 0.5 ? 'rgba(255,245,215,.13)' : 'rgba(40,28,12,.15)';
        g.beginPath(); g.ellipse(x, y, 2 + this.rnd() * 3.5, 1 + this.rnd() * 1.6, 0, 0, 7); g.fill();
      }
      g.restore();
    }
    wallTexture(g, w, h, color, tex, shade) {
      g.fillStyle = mix(color, shade); g.fillRect(0, -h, w, h);
      const r = this.rnd;
      if (tex === 'stone') {
        for (let y = 0, row = 0; y < h; y += 5, row++) for (let x = row % 2 ? -5 : 0; x < w; x += 9) {
          const a = Math.max(0, x), b = Math.min(w, x + 9), hh = Math.min(5, h - y);
          g.fillStyle = r() < 0.5 ? `rgba(255,250,230,${r() * 0.16})` : `rgba(30,20,8,${r() * 0.2})`;
          g.fillRect(a, -y - hh, b - a, hh);
          g.fillStyle = 'rgba(40,28,14,.28)'; g.fillRect(a, -y - 0.6, b - a, 0.6); g.fillRect(a, -y - hh, 0.6, hh);
        }
      } else {
        for (let i = 0; i < (w * h) / 26; i++) {
          g.fillStyle = r() < 0.5 ? 'rgba(255,250,235,.16)' : 'rgba(70,45,20,.1)';
          g.fillRect(r() * (w - 4), -r() * (h - 2) - 2, 2 + r() * 4, 1 + r() * 1.5);
        }
      }
      const gr = g.createLinearGradient(0, -h, 0, 0);
      gr.addColorStop(0, 'rgba(20,10,0,.24)'); gr.addColorStop(0.22, 'rgba(20,10,0,0)');
      gr.addColorStop(0.75, 'rgba(20,10,0,0)'); gr.addColorStop(1, 'rgba(20,10,0,.28)');
      g.fillStyle = gr; g.fillRect(0, -h, w, h);
    }
    box(x0, y0, x1, y1, z, h, color, tex = 'plaster', top) {
      this.face('L', x0, y0, x1, y1, z, (g, w) => this.wallTexture(g, w, h, color, tex, 0.04));
      this.face('R', x0, y0, x1, y1, z, (g, w) => this.wallTexture(g, w, h, color, tex, -0.3));
      this.poly([this.p(x0, y0, z + h), this.p(x1, y0, z + h), this.p(x1, y1, z + h), this.p(x0, y1, z + h)], top || mix(color, -0.12), 'rgba(40,25,10,.4)');
    }
    timber(side, x0, y0, x1, y1, z, h, color) {
      this.face(side, x0, y0, x1, y1, z, (g, w) => {
        g.strokeStyle = side === 'L' ? color : mix(color, -0.3); g.lineWidth = 2;
        const n = Math.max(1, Math.round(w / 17));
        g.beginPath();
        for (let i = 0; i <= n; i++) { const x = Math.min(w - 1, Math.max(1, (i * w) / n)); g.moveTo(x, 0); g.lineTo(x, -h); }
        g.moveTo(0, -1); g.lineTo(w, -1); g.moveTo(0, -h + 1); g.lineTo(w, -h + 1); g.moveTo(0, -h * 0.5); g.lineTo(w, -h * 0.5);
        for (let i = 0; i < n; i += 2) { g.moveTo((i * w) / n, 0); g.lineTo(((i + 1) * w) / n, -h * 0.5); }
        g.stroke();
      });
    }
    // Otvor ve stěně; u = střed 0..1, arch: oblouk
    opening(side, r, z, u, w, h, o = {}) {
      this.face(side, r[0], r[1], r[2], r[3], z, (g, len) => {
        const x = u * len - w / 2, shape = (e) => {
          g.beginPath(); g.moveTo(x - e, e ? 0.5 : 0); g.lineTo(x - e, -h + (o.arch ? w / 2 : 0));
          if (o.arch) { g.quadraticCurveTo(x - e, -h - e - 1, x + w / 2, -h - e - (o.point ? 4 : 1)); g.quadraticCurveTo(x + w + e, -h - e - 1, x + w + e, -h + w / 2); }
          else { g.lineTo(x - e, -h - e); g.lineTo(x + w + e, -h - e); }
          g.lineTo(x + w + e, e ? 0.5 : 0); g.closePath();
        };
        shape(1.7); g.fillStyle = o.frame || '#7d6c53'; g.fill();
        shape(0); g.fillStyle = o.fill || '#2b1d14'; g.fill();
        if (o.door) {
          g.save(); g.clip(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.7; g.beginPath();
          for (let i = x + 3; i < x + w; i += 3) { g.moveTo(i, 0); g.lineTo(i, -h - 5); } g.stroke(); g.restore();
        }
        if (o.pane) { g.strokeStyle = 'rgba(255,240,200,.45)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x + w / 2, 0); g.lineTo(x + w / 2, -h); g.moveTo(x, -h * 0.5); g.lineTo(x + w, -h * 0.5); g.stroke(); }
      });
    }
    // Střešní plocha mezi okapem a hřebenem s řadami tašek.
    slope(a, b, c, d, color, shade) {
      const g = this.g; g.save(); this.poly([a, b, c, d], mix(color, shade)); g.clip();
      const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      const h = Math.max(Math.hypot(d[0] - a[0], d[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]));
      const rows = Math.max(3, Math.round(h / 4.2)), len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(4, Math.round(len / 4.5));
      for (let i = 0; i < rows; i++) {
        const t0 = i / rows, t1 = (i + 1) / rows, l = lerp(a, d, t0), r = lerp(b, c, t0), l2 = lerp(a, d, t1), r2 = lerp(b, c, t1);
        for (let k = 0; k < n; k++) {
          const s = (k + (i % 2) * 0.5) / n, e = s + 1 / n;
          g.fillStyle = this.rnd() < 0.5 ? `rgba(255,225,180,${this.rnd() * 0.2})` : `rgba(20,5,0,${this.rnd() * 0.24})`;
          this.polyRaw([lerp(l, r, s), lerp(l, r, e), lerp(l2, r2, e), lerp(l2, r2, s)]);
        }
        g.strokeStyle = 'rgba(25,8,0,.36)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(l[0], l[1]); g.lineTo(r[0], r[1]); g.stroke();
      }
      g.restore();
      this.poly([a, b, c, d], null, 'rgba(30,12,4,.55)', 0.9);
    }
    polyRaw(pts) { const g = this.g; g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.fill(); }

    // Sedlová střecha; axis = směr hřebene. Štít je na viditelné straně.
    gable(x0, y0, x1, y1, z, rise, axis, roof, wall, beam, o = 0.14) {
      const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2, g = this.g, drop = 4;
      if (axis === 'x') {
        this.poly([this.p(x1, y1, z), this.p(x1, y0, z), this.p(x1, ym, z + rise)], mix(wall, -0.3), 'rgba(30,12,4,.4)');
        if (beam) this.beams([this.p(x1, y1, z), this.p(x1, y0, z), this.p(x1, ym, z + rise)], mix(beam, -0.3));
        this.poly([this.p(x1 + o, y0 - o, z - drop), this.p(x1 + o, ym, z + rise + 2), this.p(x1 - 0.04, ym, z + rise + 2), this.p(x1 - 0.04, y0 - o, z - drop)], mix(roof, -0.5));
        this.slope(this.p(x0 - o, y1 + o, z - drop), this.p(x1 + o, y1 + o, z - drop), this.p(x1 + o, ym, z + rise + 2), this.p(x0 - o, ym, z + rise + 2), roof, 0.06);
        this.line(this.p(x0 - o, ym, z + rise + 2.5), this.p(x1 + o, ym, z + rise + 2.5), mix(roof, 0.28), 2);
      } else {
        this.poly([this.p(x0, y1, z), this.p(x1, y1, z), this.p(xm, y1, z + rise)], mix(wall, 0.04), 'rgba(30,12,4,.4)');
        if (beam) this.beams([this.p(x0, y1, z), this.p(x1, y1, z), this.p(xm, y1, z + rise)], beam);
        this.poly([this.p(x0 - o, y1 + o, z - drop), this.p(xm, y1 + o, z + rise + 2), this.p(xm, y1 - 0.04, z + rise + 2), this.p(x0 - o, y1 - 0.04, z - drop)], mix(roof, -0.35));
        this.slope(this.p(x1 + o, y1 + o, z - drop), this.p(x1 + o, y0 - o, z - drop), this.p(xm, y0 - o, z + rise + 2), this.p(xm, y1 + o, z + rise + 2), roof, -0.28);
        this.line(this.p(xm, y0 - o, z + rise + 2.5), this.p(xm, y1 + o, z + rise + 2.5), mix(roof, 0.12), 2);
      }
      g.lineWidth = 1;
    }
    beams([a, b, c], color) {
      const m = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], mid = m(a, b, 0.5);
      this.line(mid, c, color, 1.8); this.line(m(a, c, 0.45), m(b, c, 0.45), color, 1.8); this.line(a, b, color, 1.8);
    }
    line(a, b, color, w) { const g = this.g; g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    // Jehlancová střecha
    spire(x0, y0, x1, y1, z, rise, roof, o = 0.12) {
      const a = this.p((x0 + x1) / 2, (y0 + y1) / 2, z + rise);
      const l = this.p(x0 - o, y1 + o, z - 3), f = this.p(x1 + o, y1 + o, z - 3), r = this.p(x1 + o, y0 - o, z - 3);
      this.slope(l, f, a, a, roof, 0.1); this.slope(f, r, a, a, roof, -0.32);
      this.g.fillStyle = '#e6c35c'; this.g.beginPath(); this.g.arc(a[0], a[1] - 1, 1.8, 0, 7); this.g.fill();
      return a;
    }
    dome(cx, cy, z, r, color, crescent = true) {
      const g = this.g, [x, y] = this.p(cx, cy, z);
      g.fillStyle = mix(color, -0.45); g.beginPath(); g.ellipse(x, y, r, r * 0.5, 0, 0, 7); g.fill();
      const gr = g.createRadialGradient(x - r * 0.4, y - r * 0.65, r * 0.1, x, y - r * 0.2, r * 1.15);
      gr.addColorStop(0, mix(color, 0.5)); gr.addColorStop(0.45, color); gr.addColorStop(1, mix(color, -0.55));
      const shape = () => { g.beginPath(); g.moveTo(x - r, y); g.bezierCurveTo(x - r * 1.05, y - r * 0.75, x - r * 0.42, y - r * 1.02, x, y - r * 1.18); g.bezierCurveTo(x + r * 0.42, y - r * 1.02, x + r * 1.05, y - r * 0.75, x + r, y); g.ellipse(x, y, r, r * 0.5, 0, 0, Math.PI); };
      shape(); g.fillStyle = gr; g.fill();
      g.save(); g.clip(); g.strokeStyle = 'rgba(0,30,30,.22)'; g.lineWidth = 0.8;
      for (const k of [-0.7, -0.35, 0, 0.35, 0.7]) { g.beginPath(); g.moveTo(x, y - r * 1.18); g.quadraticCurveTo(x + r * k * 1.25, y - r * 0.7, x + r * k, y + r * 0.45 * Math.sqrt(1 - k * k)); g.stroke(); }
      g.restore();
      if (crescent) {
        const t = y - r * 1.18; this.line([x, t], [x, t - 5], '#e6c35c', 1.2);
        g.strokeStyle = '#f0d070'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, t - 8, 2.8, -0.9, 4.0); g.stroke();
      }
    }
    crenel(x0, y0, x1, y1, z, color, n) {
      const s = (x1 - x0) / (n * 2 - 1), sy = (y1 - y0) / (n * 2 - 1);
      for (let i = 0; i < n; i++) { const y = y0 + i * 2 * sy; this.box(x0, y, x0 + s, y + sy, z, 6, color); }
      for (let i = 1; i < n; i++) this.box(x0 + i * 2 * s, y0, x0 + (i * 2 + 1) * s, y0 + sy, z, 6, color);
      for (let i = 1; i < n; i++) { const y = y0 + i * 2 * sy; this.box(x1 - s, y, x1, y + sy, z, 6, color); }
      for (let i = 0; i < n; i++) this.box(x0 + i * 2 * s, y1 - sy, x0 + (i * 2 + 1) * s, y1, z, 6, color);
    }
    cylinder(cx, cy, z, r, h, color) {
      const g = this.g, [x, y] = this.p(cx, cy, z), gr = g.createLinearGradient(x - r, 0, x + r, 0);
      gr.addColorStop(0, mix(color, 0.12)); gr.addColorStop(0.4, color); gr.addColorStop(1, mix(color, -0.42));
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r / 2, 0, 0, Math.PI); g.lineTo(x - r, y - h); g.ellipse(x, y - h, r, r / 2, 0, Math.PI, 0, true); g.closePath(); g.fill();
      g.fillStyle = mix(color, -0.1); g.beginPath(); g.ellipse(x, y - h, r, r / 2, 0, 0, 7); g.fill();
    }
    banner(side, r, z, u, w, h, color) {
      this.face(side, r[0], r[1], r[2], r[3], z, (g, len) => {
        const x = u * len - w / 2;
        g.fillStyle = side === 'L' ? color : mix(color, -0.25);
        g.beginPath(); g.moveTo(x, -h); g.lineTo(x + w, -h); g.lineTo(x + w, 0); g.lineTo(x + w / 2, -w * 0.45); g.lineTo(x, 0); g.closePath(); g.fill();
        g.fillStyle = '#e8c766'; g.fillRect(x - 0.6, -h - 1, w + 1.2, 1.6); g.fillRect(x + w / 2 - 1, -h * 0.72, 2, h * 0.34); g.fillRect(x + w / 2 - 2.6, -h * 0.6, 5.2, 1.8);
      });
    }
    flag(x, y, z, h = 20) {
      const a = this.p(x, y, z), b = [a[0], a[1] - h];
      this.line(a, b, '#4b3520', 1.5); this.flags.push({ x: b[0] - this.ox, y: b[1] - this.oy });
    }
    barrel(x, y) { this.cylinder(x, y, 0, 4.2, 8, '#8d6236'); const q = this.p(x, y, 5); this.g.strokeStyle = '#3a2a1b'; this.g.lineWidth = 0.9; this.g.beginPath(); this.g.ellipse(q[0], q[1], 4.2, 2.1, 0, 0, Math.PI); this.g.stroke(); }
    crate(x, y, s = 0.2) { this.box(x, y, x + s, y + s, 0, 7, '#a3763f'); }
    logs(x, y) { for (const [dx, z] of [[0, 0], [0.13, 0], [0.26, 0], [0.07, 5], [0.2, 5]]) { const a = this.p(x + dx, y - 0.55, z + 3), b = this.p(x + dx, y, z + 3); this.line(a, b, '#6d4a29', 5); this.g.fillStyle = '#d3a76b'; this.g.beginPath(); this.g.arc(b[0], b[1], 2.1, 0, 7); this.g.fill(); } }
    done() { return { c: this.c, ox: this.ox, oy: this.oy, w: this.width, h: this.height, flags: this.flags }; }
  }

  const DOOR = { door: true, fill: '#6a4425' }, WIN = { fill: '#33291f', pane: true };

  const DRAW = {
    house(p, st, team, k) {
      p.ground(0.08, 0.08, 1.92, 1.92, '#94835a');
      if (k === 'cz') {
        p.shadow(0.3, 0.35, 1.6, 1.65, 0.7);
        const r = [0.25, 0.35, 1.7, 1.6];
        p.box(...r, 0, 8, st.stone, 'stone'); p.box(...r, 8, 22, st.wall);
        p.timber('L', ...r, 8, 22, st.beam); p.timber('R', ...r, 8, 22, st.beam);
        p.opening('L', r, 0, 0.3, 9, 19, DOOR); p.opening('L', r, 13, 0.7, 8, 9, WIN); p.opening('R', r, 13, 0.5, 8, 9, WIN);
        p.box(0.6, 0.65, 0.82, 0.87, 40, 40, '#9c6b52', 'stone');
        p.gable(...r, 30, 36, 'x', st.roof, st.wall, st.beam);
        p.barrel(1.78, 1.25); p.logs(1.35, 1.92);
      } else if (k === 'fr') {
        p.shadow(0.3, 0.3, 1.7, 1.6, 0.8);
        const r = [0.35, 0.25, 1.55, 1.7];
        p.box(...r, 0, 32, st.wall, 'stone');
        p.opening('L', r, 0, 0.5, 10, 20, { ...DOOR, arch: true }); p.opening('R', r, 13, 0.28, 7, 12, { ...WIN, arch: true }); p.opening('R', r, 13, 0.72, 7, 12, { ...WIN, arch: true });
        p.box(1.0, 0.45, 1.2, 0.65, 40, 42, st.stone, 'stone');
        p.gable(...r, 32, 42, 'y', st.roof, st.wall, st.beam);
        p.barrel(0.5, 1.88); p.crate(1.66, 1.6);
      } else {
        p.shadow(0.3, 0.3, 1.7, 1.65, 0.6);
        const r = [0.22, 0.25, 1.72, 1.68];
        p.box(...r, 0, 32, st.wall, 'plaster', mix(st.wall, -0.06)); p.crenel(...r, 32, st.wall, 5);
        p.opening('L', r, 0, 0.3, 10, 19, { ...DOOR, arch: true, point: true, frame: st.roof }); p.opening('L', r, 12, 0.72, 7, 11, { arch: true, point: true, frame: st.roof });
        p.opening('R', r, 12, 0.32, 7, 11, { arch: true, point: true, frame: st.roof }); p.opening('R', r, 12, 0.7, 7, 11, { arch: true, point: true, frame: st.roof });
        p.cylinder(0.95, 0.95, 32, 21, 6, st.wall); p.dome(0.95, 0.95, 38, 21, st.roof);
        p.barrel(1.84, 1.5);
      }
      p.flag(k === 'os' ? 1.6 : 1.55, k === 'os' ? 0.4 : k === 'cz' ? 0.98 : 0.3, k === 'cz' ? 66 : 38, 16);
    },

    barracks(p, st, team, k) {
      p.ground(0.08, 0.08, 2.92, 2.92, '#a18d62');
      p.shadow(0.2, 0.2, 2.8, 1.2, 0.8); p.shadow(0.2, 0.2, 1.1, 2.7, 0.6);
      const tower = [0.15, 0.15, 1.15, 1.15], long = [1.15, 0.25, 2.8, 1.2], wing = [0.2, 1.15, 1.15, 2.8];
      const wall = k === 'cz' ? st.wall : st.wall, tex = k === 'os' ? 'plaster' : 'stone';
      p.box(...tower, 0, 70, k === 'cz' ? st.stone : wall, tex);
      p.opening('L', tower, 48, 0.5, 6, 12, { arch: true }); p.opening('R', tower, 48, 0.5, 6, 12, { arch: true });
      if (k === 'cz') p.spire(...tower, 70, 44, st.roof, 0.16);
      else if (k === 'fr') { p.crenel(...tower, 70, st.wall, 4); p.spire(0.3, 0.3, 1.0, 1.0, 72, 48, st.roof, 0.05); } else { p.crenel(...tower, 70, st.wall, 4); p.dome(0.65, 0.65, 72, 18, st.roof); }
      const hall = (r, axis) => {
        const side = axis === 'x' ? 'L' : 'R', end = axis === 'x' ? 'R' : 'L';
        if (k === 'cz') { p.box(...r, 0, 12, st.stone, 'stone'); p.box(...r, 12, 20, wall); p.timber(side, ...r, 12, 20, st.beam); p.timber(end, ...r, 12, 20, st.beam); } else p.box(...r, 0, 34, wall, tex);
        for (const u of [0.2, 0.8]) p.opening(side, r, 14, u, 7, 11, { ...WIN, arch: k !== 'cz', point: k === 'os' });
        p.opening(side, r, 0, 0.5, 13, 23, { ...DOOR, arch: true, point: k === 'os', frame: k === 'os' ? st.roof : undefined });
        p.banner(end, r, 9, 0.5, 11, 22, team.color);
        if (k === 'os') { p.crenel(...r, 34, st.wall, 6); } else p.gable(...r, 32, 34, axis, st.roof, wall, k === 'cz' ? st.beam : null);
      };
      hall(long, 'x'); hall(wing, 'y');
      // Cvičiště: terče, stojan se zbraněmi, sudy
      for (const [x, y] of [[2.55, 1.75], [2.55, 2.3]]) {
        const a = p.p(x, y), b = p.p(x, y, 20); p.line(a, b, '#5d3f22', 2);
        for (const [r, c] of [[7, '#e8dcc0'], [4.8, team.color], [2.4, '#e8dcc0']]) { p.g.fillStyle = c; p.g.beginPath(); p.g.ellipse(b[0], b[1], r * 0.8, r, 0, 0, 7); p.g.fill(); }
      }
      const a = p.p(1.45, 2.75), b = p.p(2.1, 2.75);
      for (let i = 0; i <= 5; i++) { const t = i / 5, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; p.line([x, y], [x + 3, y - 24], '#7a5a34', 1.3); p.line([x + 3, y - 24], [x + 3.8, y - 29], '#dfe3e6', 2); }
      p.line([a[0], a[1] - 9], [b[0], b[1] - 9], '#5d3f22', 2);
      p.barrel(2.75, 2.75);
      p.flag(0.65, 0.65, k === 'cz' ? 112 : k === 'fr' ? 118 : 96, 18);
    },

    town(p, st, team, k) {
      p.ground(0.06, 0.06, 3.94, 3.94, '#a89a78');
      const g = p.g;
      for (let i = 0; i < 230; i++) { // dlažba
        const [x, y] = p.p(0.2 + p.rnd() * 3.6, 0.2 + p.rnd() * 3.6);
        g.fillStyle = p.rnd() < 0.5 ? 'rgba(235,225,200,.28)' : 'rgba(80,68,48,.24)';
        g.beginPath(); g.ellipse(x, y, 4, 2, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(60,48,30,.25)'; g.lineWidth = 0.6; g.stroke();
      }
      p.shadow(0.3, 0.3, 3.6, 1.8, 1.1); p.shadow(0.3, 0.3, 1.5, 3.5, 0.8);
      const wall = st.wall, tex = k === 'os' ? 'plaster' : 'stone', arch = { arch: true, point: k === 'os', frame: k === 'os' ? st.roof : undefined };
      const tower = [0.3, 0.3, 1.5, 1.5], hall = [1.5, 0.45, 3.6, 1.75], wing = [0.45, 1.5, 1.65, 3.5];
      p.box(...tower, 0, 104, k === 'cz' ? st.stone : wall, tex);
      p.opening('L', tower, 74, 0.32, 7, 17, arch); p.opening('L', tower, 74, 0.68, 7, 17, arch);
      p.opening('R', tower, 74, 0.32, 7, 17, arch); p.opening('R', tower, 74, 0.68, 7, 17, arch);
      if (k === 'cz') {
        p.box(0.2, 0.2, 1.6, 1.6, 100, 6, st.stone, 'stone'); p.spire(0.25, 0.25, 1.55, 1.55, 106, 58, st.roof, 0.16);
        for (const [x, y] of [[0.3, 1.4], [1.4, 0.3], [1.4, 1.4]]) p.spire(x - 0.1, y - 0.1, x + 0.24, y + 0.24, 108, 30, st.roof, 0.03);
      } else if (k === 'fr') { p.crenel(0.24, 0.24, 1.56, 1.56, 104, st.wall, 5); p.spire(0.42, 0.42, 1.38, 1.38, 106, 74, st.roof, 0.05); } else {
        p.crenel(...tower, 104, st.wall, 5); p.cylinder(0.9, 0.9, 104, 25, 8, st.wall); p.dome(0.9, 0.9, 112, 26, st.roof);
      }
      const part = (r, axis) => {
        const side = axis === 'x' ? 'L' : 'R', end = axis === 'x' ? 'R' : 'L';
        if (k === 'cz') { p.box(...r, 0, 22, st.stone, 'stone'); p.box(...r, 22, 24, wall); p.timber(side, ...r, 22, 24, st.beam); p.timber(end, ...r, 22, 24, st.beam); } else p.box(...r, 0, 46, wall, tex);
        for (const u of [0.17, 0.39, 0.61, 0.83]) p.opening(side, r, 28, u, 7, 12, { ...WIN, ...(k === 'cz' ? {} : arch) });
        p.opening(side, r, 0, 0.5, 17, 24, { ...DOOR, ...arch, arch: true }); for (const u of [0.2, 0.8]) p.opening(side, r, 0, u, 11, 17, { ...arch, arch: true });
        p.opening(end, r, 0, 0.5, 13, 20, { ...DOOR, ...arch, arch: true });
        p.banner(end, r, 24, 0.24, 9, 20, team.color); p.banner(end, r, 24, 0.76, 9, 20, team.color);
        if (k === 'os') { p.crenel(...r, 46, st.wall, 7); const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2; for (const d of [-0.5, 0.5]) p.dome(axis === 'x' ? cx + d : cx, axis === 'x' ? cy : cy + d, 47, 19, st.roof, false); } else p.gable(...r, 46, k === 'fr' ? 50 : 44, axis, st.roof, wall, k === 'cz' ? st.beam : null);
      };
      part(hall, 'x'); part(wing, 'y');
      if (k === 'os') { p.cylinder(3.72, 0.35, 0, 7, 120, st.wall); p.cylinder(3.72, 0.35, 92, 10, 5, st.stone); p.cylinder(3.72, 0.35, 120, 8, 3, st.stone); p.dome(3.72, 0.35, 123, 8, st.roof); }
      // Tržní stánek v barvě země
      const sx = 2.45, sy = 2.6, ex = 3.3, ey = 3.3;
      for (const [x, y] of [[sx, sy], [ex, sy], [sx, ey]]) p.line(p.p(x, y), p.p(x, y, 24), '#5d3f22', 2);
      p.crate(2.6, 2.75, 0.3); p.crate(2.95, 2.85, 0.24);
      p.line(p.p(ex, ey), p.p(ex, ey, 24), '#5d3f22', 2);
      const n = 6;
      for (let i = 0; i < n; i++) {
        const a = sx - 0.08 + ((ex - sx + 0.16) * i) / n, b = sx - 0.08 + ((ex - sx + 0.16) * (i + 1)) / n, c = i % 2 ? '#efe4c8' : team.color;
        p.poly([p.p(a, ey + 0.1, 21), p.p(b, ey + 0.1, 21), p.p(b, sy - 0.1, 33), p.p(a, sy - 0.1, 33)], c);
        p.poly([p.p(a, ey + 0.1, 21), p.p(b, ey + 0.1, 21), p.p(b, ey + 0.1, 16), p.p(a, ey + 0.1, 16)], i % 2 ? '#d8ccad' : team.dark);
      }
      p.barrel(3.65, 2.5); p.barrel(3.78, 2.72); p.logs(2.2, 3.85); p.crate(1.85, 3.5, 0.24);
      p.flag(0.9, 0.9, k === 'cz' ? 163 : k === 'fr' ? 179 : 150, 24);
    },

    site(p, st) { // základy rozestavěné budovy
      const w = p.w;
      p.ground(0.08, 0.08, w - 0.08, w - 0.08, '#8a7448');
      for (const r of [[0.2, 0.2, w - 0.2, 0.34], [0.2, 0.34, 0.34, w - 0.34], [w - 0.34, 0.34, w - 0.2, w - 0.34], [0.2, w - 0.34, w - 0.2, w - 0.2]]) p.box(...r, 0, 5, st.stone, 'stone');
      p.logs(w * 0.4, w * 0.75); p.crate(w * 0.62, w * 0.3, 0.26);
    },
  };

  const buildings = {};
  VV.buildingSprite = function (type, country, foundation = false) {
    const key = type + country + foundation;
    if (!buildings[key]) {
      const w = VV.BUILDINGS[type].size;
      const p = new Painter(w, foundation ? 40 : { house: 100, barracks: 150, town: 215 }[type], 42 + w);
      DRAW[foundation ? 'site' : type](p, STYLE[country], VV.COUNTRIES[country], country);
      buildings[key] = p.done();
    }
    return buildings[key];
  };

  // Průhlednost v bodě spritu, kvůli přesnému klikání.
  VV.spriteHit = function (s, x, y) {
    if (x < 0 || y < 0 || x >= s.w || y >= s.h) return false;
    if (!s.mask) {
      const c = canvas(Math.ceil(s.w / 2), Math.ceil(s.h / 2)), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(s.c, 0, 0, s.w / 2, s.h / 2);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      s.mask = { w: c.width, a: Uint8Array.from({ length: c.width * c.height }, (_, i) => d[i * 4 + 3]) };
    }
    return s.mask.a[Math.floor(y / 2) * s.mask.w + Math.floor(x / 2)] > 140;
  };

  // ---- příroda ----
  const nature = {};
  function natureSprite(kind, v, w, h, draw) {
    const key = kind + v;
    if (!nature[key]) {
      const c = canvas(w * S, h * S), g = c.getContext('2d');
      g.scale(S, S); g.translate(w / 2, h - 14);
      draw(g, VV.rng(v * 91 + 7), v);
      nature[key] = { c, ox: w / 2, oy: h - 14, w, h, flags: [] };
    }
    return nature[key];
  }
  function softShadow(g, x, y, rx, ry, a = 0.34) {
    g.save(); g.translate(x, y); g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, `rgba(15,18,5,${a})`); gr.addColorStop(0.6, `rgba(15,18,5,${a * 0.7})`); gr.addColorStop(1, 'rgba(15,18,5,0)');
    g.fillStyle = gr; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore();
  }
  function tree(g, r, v) {
    softShadow(g, 10, 1, 27, 10);
    g.fillStyle = '#5a3f26'; g.beginPath(); g.moveTo(-3.5, 2); g.lineTo(-2, -20); g.lineTo(2, -20); g.lineTo(3.5, 2); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0.5, -20, 2, 21);
    if (v % 3 === 2) { // jehličnan
      for (let i = 0; i < 5; i++) {
        const y = -10 - i * 11, w = 19 - i * 3.3;
        for (let k = 0; k < 26; k++) {
          const t = r() * 2 - 1, d = r();
          g.fillStyle = `hsl(${118 + r() * 22},${30 + r() * 10}%,${(17 + i * 1.6 + (t < 0 ? 7 : 0) + r() * 5) * (1 - d * 0.2)}%)`;
          const x = t * w * (1 - d * 0.75), yy = y - d * 15 + Math.abs(t) * 3;
          g.beginPath(); g.moveTo(x - 4, yy + 3); g.lineTo(x, yy - 5); g.lineTo(x + 4, yy + 3); g.closePath(); g.fill();
        }
      }
      return;
    }
    const hue = 84 + (v % 5) * 7, H = 46 + (v % 2) * 7;
    const blobs = [];
    for (let i = 0; i < 95; i++) { const a = r() * 6.283, d = Math.sqrt(r()); blobs.push([Math.cos(a) * d * 21, -H + Math.sin(a) * d * 19 + 4]); }
    blobs.sort((a, b) => b[1] - a[1]);
    for (const [x, y] of blobs) {
      const lit = Math.max(0, Math.min(1, 0.5 - x / 46 - (y + H) / 42));
      const s = 3.4 + r() * 3.6;
      g.fillStyle = `hsl(${hue - lit * 14 + r() * 8},${36 + lit * 10}%,${15 + lit * 25 + r() * 4}%)`;
      g.beginPath(); g.ellipse(x, y, s, s * 0.8, 0, 0, 7); g.fill();
    }
    for (let i = 0; i < 60; i++) { const a = r() * 6.283, d = Math.sqrt(r()); const x = Math.cos(a) * d * 17 - 4, y = -H - 4 + Math.sin(a) * d * 13; g.fillStyle = `hsla(${hue - 18},50%,${44 + r() * 14}%,.5)`; g.fillRect(x, y, 1.6, 1.1); }
  }
  VV.resourceSprite = function (e) {
    if (e.res === 'wood') return natureSprite('wood', e.variant, 84, 100, tree);
    if (e.res === 'food') return natureSprite('food', e.variant, 70, 56, (g, r) => {
      softShadow(g, 4, 1, 27, 10);
      for (let i = 0; i < 80; i++) { const a = r() * 6.283, d = Math.sqrt(r()), x = Math.cos(a) * d * 20, y = -11 + Math.sin(a) * d * 11, lit = 0.5 - x / 44 - (y + 11) / 26; g.fillStyle = `hsl(${104 + r() * 14},38%,${15 + Math.max(0, lit) * 22}%)`; g.beginPath(); g.ellipse(x, y, 4, 3, 0, 0, 7); g.fill(); }
      for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = Math.sqrt(r()), x = Math.cos(a) * d * 18, y = -12 + Math.sin(a) * d * 10; g.fillStyle = '#a3163a'; g.beginPath(); g.arc(x, y, 1.9, 0, 7); g.fill(); g.fillStyle = 'rgba(255,200,210,.85)'; g.fillRect(x - 1, y - 1, 0.9, 0.9); }
    });
    return natureSprite('gold', e.variant, 76, 62, (g, r) => {
      softShadow(g, 5, 1, 30, 11);
      const rock = (x, y, w, h) => {
        const t = [x - w * 0.1, y - h], l = [x - w, y - h * 0.25], m = [x + w * 0.15, y - h * 0.45], b = [x + w * 0.05, y + w * 0.3], rr = [x + w, y - h * 0.2], u = [x + w * 0.5, y - h * 0.9];
        const f = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.fill(); };
        f([t, l, b, m], '#a59a82'); f([t, m, u], '#c9bea2'); f([m, b, rr, u], '#6b6252');
        for (let i = 0; i < 13; i++) { const q = r(), s = r(), gx = l[0] + (rr[0] - l[0]) * (0.18 + q * 0.62), gy = y - h * (0.12 + s * 0.65); g.fillStyle = gx < x ? '#f7cf4a' : '#c08a1e'; g.beginPath(); g.moveTo(gx - 2.4, gy); g.lineTo(gx, gy - 2.6); g.lineTo(gx + 2.6, gy - 0.4); g.lineTo(gx + 0.4, gy + 2); g.fill(); g.fillStyle = '#fff3b8'; g.fillRect(gx - 0.8, gy - 1.4, 1, 1); }
      };
      rock(-9, -6, 14, 24 + r() * 6); rock(11, -4, 13, 19 + r() * 6); rock(-1, 3, 13, 14 + r() * 5);
    });
  };

  // ---- jednotky ----
  const SKIN = { cz: '#e2b48c', fr: '#e2b48c', os: '#c9935f' };
  const FRAMES = 8, UW = 60, UH = 58, UX = 30, UY = 46;

  function drawHuman(g, type, country, dir, act, t, tool) {
    const team = VV.COUNTRIES[country], a = (dir * Math.PI) / 4;
    const fx = Math.cos(a), fy = Math.sin(a) * 0.55, sx = -Math.sin(a), sy = Math.cos(a) * 0.55;
    const L = (x1, y1, x2, y2, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
    const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    const worker = type === 'vesnican', ph = t * Math.PI * 2;
    softShadow(g, 3, 0.5, 11, 4.6, 0.5);
    const swing = act === 'walk' ? Math.sin(ph) : 0, bob = act === 'walk' ? Math.abs(Math.cos(ph)) * 1.1 : 0;
    const legC = worker ? '#5b4a38' : type === 'janicar' ? '#d9cfb8' : '#4a4038';
    for (const k of [-1, 1]) {
      const hx = sx * 2.1 * k, hy = sy * 2.1 * k, st = swing * k * 4.6;
      const fxx = hx + fx * st, fyy = hy + fy * st;
      L(hx, -10.5 - bob, fxx, fyy - 1.3 - Math.max(0, st * 0.25), k * sy < 0 ? mix(legC, -0.25) : legC, 3); L(fxx, fyy - 0.8, fxx + fx * 1.6, fyy - 0.6 + fy * 1.4, '#2e2219', 2.7);
    }
    const y0 = -bob;
    // Fáze úderu: nápřah nahoru, rychle dolů
    const strike = act === 'work' || act === 'attack' || act === 'build';
    const up = strike ? (t < 0.6 ? Math.sin((t / 0.6) * Math.PI * 0.5) : Math.max(0, 1 - (t - 0.6) * 5)) : 0;
    const gun = type === 'kusnik' || type === 'janicar', gather = act === 'work' && tool === 'food';
    const arm = (k, front) => {
      const X = sx * 4.4 * k, Y = -19.2 + sy * 4.4 * k + y0;
      let hx, hy;
      if (gun && act === 'attack') { hx = fx * (k > 0 ? 4 : 8); hy = -18 + fy * 8 + y0; } else if (gather) { hx = X + fx * 6; hy = -10 + fy * 5 + Math.sin(ph + k) * 2.4; } else if (strike && k > 0) { hx = X + fx * (7 - up * 5); hy = -12 + fy * 6 - up * 15 + y0; } else { hx = X * 1.15 + fx * (1.6 - swing * k * 3.4); hy = -11.2 + fy * 2 + sy * k + y0; }
      const c = worker ? '#d8c6a0' : type === 'pesak' || type === 'cepnik' ? '#8b9095' : team.color;
      if (k > 0 && !front) weapon(hx, hy);
      L(X, Y, hx, hy, front ? c : mix(c.length === 7 ? c : '#888888', -0.22), 3); dot(hx, hy, 1.6, SKIN[country]);
      if (k > 0 && front) weapon(hx, hy);
      if (k < 0 && type === 'pesak') shield(hx + fx * 2, hy - 2);
    };
    const shield = (x, y) => {
      const w = 3.6 + Math.abs(fy / 0.55) * 3.2;
      g.fillStyle = '#d9c27a'; g.beginPath(); g.ellipse(x, y, w + 0.9, 6.6, 0, 0, 7); g.fill();
      g.fillStyle = team.color; g.beginPath(); g.ellipse(x, y, w, 5.7, 0, 0, 7); g.fill(); dot(x, y, 1.4, '#f0dfa0');
    };
    const weapon = (x, y) => {
      if (gather) { return; }
      if (worker) {
        if (act === 'work' || act === 'build') {
          const an = strike ? -1.5 + (1 - up) * 1.5 : 0, side = fx >= -0.01 ? 1 : -1, ex = x + Math.cos(an) * 10 * side, ey = y + Math.sin(an) * 10;
          L(x, y, ex, ey, '#7a5630', 1.7);
          if (tool === 'gold') { L(ex - Math.sin(an) * 4.5, ey - Math.cos(an) * -4.5, ex + Math.sin(an) * 4.5, ey - Math.cos(an) * 4.5, '#b9c0c6', 1.9); } else if (tool === 'wood') { g.fillStyle = '#c4cbd0'; g.beginPath(); g.moveTo(ex - 1, ey - 1); g.lineTo(ex + 3 * side, ey + 4.5); g.lineTo(ex - 3 * side, ey + 4.5); g.fill(); } else L(ex, ey - 2.2, ex, ey + 2.2, '#8f979d', 3.4);
        } else if (act === 'attack') L(x, y, x + fx * 6, y - 3 - up * 3, '#c4cbd0', 1.6);
        return;
      }
      if (type === 'pesak') {
        const ex = x + fx * (act === 'attack' ? 11 - up * 8 : 5), ey = y + fy * 8 - (act === 'attack' ? up * 12 - 1 : 11);
        L(x, y, ex, ey, '#e6ebee', 1.9); L(x - 2, y - 0.6, x + 2, y - 1.2, '#c9a244', 1.4);
      } else if (type === 'cepnik') {
        const ex = x + fx * (act === 'attack' ? 12 - up * 10 : 3), ey = y + fy * 8 - (act === 'attack' ? 2 + up * 13 : 17);
        L(x - (ex - x) * 0.35, y - (ey - y) * 0.35, ex, ey, '#7a5630', 1.9);
        const sw = act === 'attack' ? 5 - up * 9 : 3; const bx = ex + fx * sw + 2, by = ey + 6 - up * 7;
        L(ex, ey, bx, by, '#3b4045', 1); L(bx, by, bx + fx * 1.5 + 0.5, by + 5, '#4b3a28', 3.6); dot(bx + 1, by + 2.5, 0.9, '#e8edf0'); dot(bx + 0.4, by + 5, 0.9, '#e8edf0');
      } else if (type === 'kusnik') {
        const aim = act === 'attack', ex = x + (aim ? fx * 8 : fx * 5 + 1), ey = y + (aim ? fy * 8 : 2);
        L(x - fx * 4, y - (aim ? fy * 4 : 2), ex, ey, '#74512d', 2.4);
        L(ex + sx * 6.5 - fx * 2, ey + sy * 6.5 - fy * 2, ex, ey, '#4b3420', 1.8); L(ex - sx * 6.5 - fx * 2, ey - sy * 6.5 - fy * 2, ex, ey, '#4b3420', 1.8);
      } else {
        const aim = act === 'attack';
        if (aim) { L(x - fx * 5, y + 1 - fy * 5, x + fx * 13, y - 0.5 + fy * 13, '#5b3b1e', 2.3); L(x + fx * 3, y - 1.4 + fy * 3, x + fx * 14, y - 1.4 + fy * 14, '#aab1b6', 1.3); if (t < 0.22) { dot(x + fx * 17, y - 1.4 + fy * 17, 3.4, 'rgba(255,214,110,.95)'); dot(x + fx * 21, y - 3 + fy * 20, 4.6, 'rgba(225,220,210,.6)'); } } else { L(x - sx, y + 3, x + sx * 2 - fx * 2, y - 19, '#5b3b1e', 2.2); L(x + sx, y - 8, x + sx * 2 - fx * 2, y - 21, '#aab1b6', 1.3); }
      }
    };
    const nearRight = sy >= 0;
    arm(nearRight ? -1 : 1, false);
    // Trup
    const bw = 4.2 + Math.abs(sx) * 1.6, tunic = worker ? team.color : type === 'pesak' ? team.color : type === 'cepnik' ? '#7d8388' : team.color;
    const gr = g.createLinearGradient(-bw, 0, bw, 0); gr.addColorStop(0, mix(tunic, 0.2)); gr.addColorStop(0.5, tunic); gr.addColorStop(1, mix(tunic, -0.35));
    g.fillStyle = gr; g.beginPath(); g.moveTo(-bw, -20.5 + y0); g.quadraticCurveTo(0, -23.4 + y0, bw, -20.5 + y0); g.lineTo(bw * 0.86, -13 + y0); g.lineTo(bw * 1.12, type === 'janicar' ? -4.5 + y0 : -7.6 + y0); g.quadraticCurveTo(0, -6 + y0 + (type === 'janicar' ? 3 : 0), -bw * 1.12, type === 'janicar' ? -4.5 + y0 : -7.6 + y0); g.lineTo(-bw * 0.86, -13 + y0); g.closePath(); g.fill();
    if (type === 'cepnik') { g.fillStyle = team.color; g.fillRect(-2.6, -21 + y0, 5.2, 14); g.fillStyle = '#f0e2bd'; g.fillRect(-1, -18 + y0, 2, 5); }
    if (worker && country !== 'os') { g.fillStyle = 'rgba(240,228,200,.85)'; if (fy > 0) g.fillRect(-2.2 + fx, -14 + y0, 4.4, 6.6); }
    L(-bw * 0.86, -13 + y0, bw * 0.86, -13 + y0, country === 'os' && type === 'janicar' ? '#d8a83c' : '#3d2a1a', 1.5);
    if (type === 'kusnik' && fy < 0.2) { L(-1, -20 + y0, 2, -12 + y0, '#5a3b20', 3.4); }
    // Hlava
    const hx = fx * 1.2, hy = -25.6 + y0 + fy * 0.8;
    dot(hx, hy, 3.7, SKIN[country]);
    if (fy > -0.2) { g.fillStyle = 'rgba(60,30,15,.75)'; const ex = hx + fx * 1.8; if (fy > 0.1) { g.fillRect(ex - 1.7, hy - 0.3, 1, 1.1); g.fillRect(ex + 0.7, hy - 0.3, 1, 1.1); } else g.fillRect(ex, hy - 0.3, 1, 1.1); } else { dot(hx, hy, 3.7, '#5a3c22'); }
    if (country === 'os' && fy > -0.2) { g.fillStyle = '#33221a'; g.beginPath(); g.arc(hx + fx, hy + 1.2, 2.5, 0.1, Math.PI - 0.1); g.fill(); }
    const cap = (c, r = 4) => { g.fillStyle = c; g.beginPath(); g.arc(hx, hy - 0.7, r, Math.PI, 0); g.fill(); };
    if (worker) {
      if (country === 'cz') { g.fillStyle = '#d9b665'; g.beginPath(); g.ellipse(hx, hy - 1.6, 6.4, 2.6, 0, 0, 7); g.fill(); g.fillStyle = '#e8ca80'; g.beginPath(); g.ellipse(hx, hy - 3.4, 3.4, 2.6, 0, 0, 7); g.fill(); } else if (country === 'fr') { cap('#f1ead8', 4.2); g.fillRect(hx - 4.2, hy - 1.2, 8.4, 1.3); } else { g.fillStyle = '#efe7d3'; g.beginPath(); g.ellipse(hx, hy - 2.6, 4.9, 2.9, 0, 0, 7); g.fill(); dot(hx, hy - 5, 2, '#b23a2e'); }
    } else if (type === 'pesak' || type === 'cepnik') {
      if (country === 'os') { cap('#c8ced2', 4.1); g.beginPath(); g.moveTo(hx - 3, hy - 3); g.lineTo(hx, hy - 9.5); g.lineTo(hx + 3, hy - 3); g.fill(); g.fillStyle = '#efe7d3'; g.beginPath(); g.ellipse(hx, hy - 1.6, 4.6, 1.5, 0, 0, 7); g.fill(); } else { cap('#c8ced2', 4.2); g.fillStyle = '#eef2f4'; g.beginPath(); g.ellipse(hx - 1.4, hy - 3, 1.3, 1, 0, 0, 7); g.fill(); g.fillStyle = '#969da3'; g.beginPath(); g.ellipse(hx, hy - 1.1, type === 'cepnik' ? 6.4 : 4.7, type === 'cepnik' ? 2 : 1.1, 0, 0, 7); g.fill(); }
    } else if (type === 'kusnik') { cap(team.dark, 4.4); g.fillRect(hx - 4.4, hy - 1, 8.8, 1.2); L(hx + 2, hy - 4, hx - fx * 4 + 2, hy - 9, '#f0e6cf', 1.5); } else {
      g.fillStyle = '#f4efe0'; g.beginPath(); g.moveTo(hx - 3.8, hy - 1); g.lineTo(hx - 3.2, hy - 11); g.quadraticCurveTo(hx, hy - 13, hx + 3.2 - fx * 2, hy - 10.5); g.lineTo(hx - fx * 5 + 2, hy - 3); g.lineTo(hx + 3.8, hy - 1); g.closePath(); g.fill();
      g.fillStyle = '#d8a83c'; g.fillRect(hx - 3.9, hy - 2.4, 7.8, 1.7);
    }
    arm(nearRight ? 1 : -1, true);
  }

  const unitCache = new Map();
  // dir 0-7 ve směru hodin na obrazovce (0 = vpravo), phase 0-1 v rámci pohybu
  VV.unitSprite = function (type, country, dir, act, phase, tool = '') {
    const f = act === 'stand' ? 0 : Math.floor(phase * FRAMES) % FRAMES, key = `${type}|${country}|${dir}|${act}|${f}|${tool}`;
    let s = unitCache.get(key);
    if (!s) {
      const c = canvas(UW * S, UH * S), g = c.getContext('2d');
      g.scale(S, S); g.translate(UX, UY);
      drawHuman(g, type, country, dir, act, f / FRAMES, tool);
      s = { c, ox: UX, oy: UY, w: UW, h: UH };
      unitCache.set(key, s);
    }
    return s;
  };

  // ---- erby a ikony surovin ----
  VV.drawShield = function (g, country, x, y, s) {
    const c = VV.COUNTRIES[country];
    g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
    const shape = () => { g.beginPath(); g.moveTo(-40, -48); g.lineTo(40, -48); g.lineTo(40, 0); g.bezierCurveTo(40, 30, 16, 46, 0, 54); g.bezierCurveTo(-16, 46, -40, 30, -40, 0); g.closePath(); };
    shape(); g.save(); g.clip();
    g.fillStyle = c.color; g.fillRect(-50, -60, 100, 120);
    g.fillStyle = '#f0cf62';
    if (country === 'cz') {
      g.fillStyle = '#f2ead8'; g.fillRect(-50, -60, 100, 58);
      g.fillStyle = '#e2b53c'; g.strokeStyle = '#7c5410'; g.lineWidth = 2.5; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-24, 20); g.lineTo(-29, -16); g.lineTo(-14, -2); g.lineTo(0, -26); g.lineTo(14, -2); g.lineTo(29, -16); g.lineTo(24, 20); g.closePath(); g.fill(); g.stroke();
      g.fillRect(-24, 11, 48, 9); g.strokeRect(-24, 11, 48, 9);
      for (const [a, b] of [[-29, -18], [0, -29], [29, -18]]) { g.beginPath(); g.arc(a, b, 4, 0, 7); g.fill(); g.stroke(); }
    } else if (country === 'fr') {
      const lily = (X, Y, k) => {
        g.save(); g.translate(X, Y); g.scale(k, k);
        g.beginPath(); g.moveTo(0, -20); g.bezierCurveTo(9, -9, 7, 0, 3, 8); g.lineTo(-3, 8); g.bezierCurveTo(-7, 0, -9, -9, 0, -20); g.fill();
        for (const m of [1, -1]) { g.save(); g.scale(m, 1); g.beginPath(); g.moveTo(4, 8); g.bezierCurveTo(6, -4, 12, -12, 18, -7); g.bezierCurveTo(22, -2, 19, 4, 14, 3); g.bezierCurveTo(17, -2, 11, -3, 8, 8); g.fill(); g.beginPath(); g.moveTo(2, 11); g.quadraticCurveTo(8, 14, 10, 20); g.quadraticCurveTo(3, 19, 2, 11); g.fill(); g.restore(); }
        g.fillRect(-10, 7, 20, 4); g.beginPath(); g.moveTo(-2, 11); g.lineTo(2, 11); g.lineTo(0, 23); g.fill(); g.restore();
      };
      lily(-18, -22, 0.85); lily(18, -22, 0.85); lily(0, 19, 0.95);
    } else {
      g.fillStyle = '#f6efdc'; g.beginPath(); g.arc(-4, 0, 25, 0, 7); g.fill();
      g.fillStyle = c.color; g.beginPath(); g.arc(5, -1, 20, 0, 7); g.fill();
      g.fillStyle = '#f6efdc'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 4 : 10; g.lineTo(13 + Math.cos(a) * r, Math.sin(a) * r); } g.fill();
    }
    const sh = g.createLinearGradient(-40, -40, 40, 50); sh.addColorStop(0, 'rgba(255,255,255,.28)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = sh; g.fillRect(-50, -60, 100, 120);
    g.restore(); shape(); g.strokeStyle = '#2b1a0c'; g.lineWidth = 7; g.stroke(); g.strokeStyle = '#d3a94e'; g.lineWidth = 3.5; g.stroke(); g.restore();
  };
})(globalThis.VV = globalThis.VV || {});
