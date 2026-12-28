// Vykreslování světa: terén, budovy, jednotky, mlha války, minimapa.
(function (VV) {
  'use strict';
  const N = VV.MAP_SIZE, HW = VV.HW, HH = VV.HH;
  const GROUND_W = N * HW * 2, GROUND_H = N * HH * 2;

  function buildGround(seed) {
    const Q = 8, M = N * Q, base = VV.canvas(M, M), b = base.getContext('2d'), img = b.createImageData(M, M), d = img.data;
    const lerp = (a, c, t) => a.map((v, i) => v + (c[i] - v) * t);
    const GRASS = [104, 130, 62], LUSH = [78, 112, 50], DRY = [146, 142, 80], SAND = [190, 168, 114], SHALLOW = [82, 138, 146], DEEP = [34, 82, 112];
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const x = i / Q, y = j / Q, w = VV.waterLevel(x, y, seed);
      let c;
      if (w > 0) c = lerp(SHALLOW, DEEP, Math.min(1, w * 13));
      else {
        const t = VV.fbm(x / 7, y / 7, seed + 500), f = VV.fbm(x / 8, y / 8, seed + 300);
        c = lerp(GRASS, DRY, Math.max(0, Math.min(1, (t - 0.55) * 5)));
        c = lerp(c, LUSH, Math.max(0, Math.min(0.9, (f - 0.5) * 8)));
        if (w > -0.035) c = lerp(c, SAND, Math.min(1, (w + 0.035) * 45));
        for (const s of VV.STARTS) { const r = Math.hypot(x - s.x - 2, y - s.y - 2) + (t - 0.5) * 5; if (r < 4.6) c = lerp(c, [152, 130, 84], Math.min(0.75, (4.6 - r) * 0.6)); }
      }
      const k = (j * M + i) * 4;
      d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
    }
    b.putImageData(img, 0, 0);

    const out = VV.canvas(GROUND_W, GROUND_H), g = out.getContext('2d');
    g.save(); g.transform(HW / Q, HH / Q, -HW / Q, HH / Q, N * HW, 0);
    g.imageSmoothingQuality = 'high'; g.drawImage(base, 0, 0); g.restore();
    // Jemná zrnitost trávy
    const rnd = VV.rng(seed + 5), T = 256, grain = VV.canvas(T, T), q = grain.getContext('2d');
    for (let i = 0; i < 9000; i++) {
      q.fillStyle = rnd() < 0.5 ? `rgba(255,250,190,${0.04 + rnd() * 0.1})` : `rgba(16,26,4,${0.05 + rnd() * 0.13})`;
      const s = rnd(); q.fillRect(rnd() * T, rnd() * T, 1 + s * 2, 1 + (1 - s) * 1.6);
    }
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = g.createPattern(grain, 'repeat'); g.fillRect(0, 0, GROUND_W, GROUND_H);
    for (let i = 0; i < 9000; i++) {
      const x = rnd() * N, y = rnd() * N; if (VV.waterLevel(x, y, seed) > -0.03) continue;
      const sx = (x - y + N) * HW, sy = (x + y) * HH, kind = rnd();
      if (kind < 0.93) {
        g.strokeStyle = `hsla(${72 + rnd() * 26},36%,${22 + rnd() * 26}%,.6)`; g.lineWidth = 0.9; g.beginPath();
        for (const k of [-2, 0, 2]) { g.moveTo(sx + k * 0.5, sy); g.lineTo(sx + k + rnd() - 0.5, sy - 3 - rnd() * 2.6); } g.stroke();
      } else if (kind < 0.98) { g.fillStyle = ['#efe6b6', '#e6c95a', '#d8806a', '#dfe2f2'][Math.floor(rnd() * 4)]; for (let k = 0; k < 4; k++) g.fillRect(sx + rnd() * 9, sy + rnd() * 5, 1.4, 1.2); } else { g.fillStyle = 'rgba(20,20,10,.3)'; g.beginPath(); g.ellipse(sx + 1, sy + 1, 4, 2, 0, 0, 7); g.fill(); g.fillStyle = '#9b9582'; g.beginPath(); g.ellipse(sx, sy, 3.2, 2.1, 0, 0, 7); g.fill(); g.fillStyle = '#bfb9a4'; g.beginPath(); g.ellipse(sx - 0.8, sy - 0.8, 1.6, 0.9, 0, 0, 7); g.fill(); }
    }
    g.globalCompositeOperation = 'source-over';
    return out;
  }

  class Renderer {
    constructor(canvas, game, me) {
      this.c = canvas; this.g = canvas.getContext('2d'); this.game = game; this.me = me;
      this.cam = { x: 0, y: 0, zoom: 1 };
      this.fogA = new Float32Array(N * N).fill(1);
      this.restore();
      this.smoke = []; this.sites = new WeakMap(); this.markers = []; this.last = 0;
      this.waves = [];
      const rnd = VV.rng(game.map.seed + 9);
      for (let i = 0; i < 1500 && this.waves.length < 260; i++) { const x = rnd() * N, y = rnd() * N; if (VV.waterLevel(x, y, game.map.seed) > 0.025) this.waves.push({ x, y, t: rnd() * 6.28 }); }
      this.resize();
    }
    // Obrázky, které se kreslí jen jednou: terén, minimapa a podklad mlhy
    restore() {
      this.ground = buildGround(this.game.map.seed); this.mini = null;
      // Mlha má kolem mapy políčko navíc, aby okraj neprosvítal.
      this.fogC = VV.canvas(N + 2, N + 2); this.fogG = this.fogC.getContext('2d');
      this.fogImg = this.fogG.createImageData(N, N);
      this.fogG.fillStyle = 'rgb(7,6,4)'; this.fogG.fillRect(0, 0, N + 2, N + 2);
    }
    resize() {
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.w = this.c.clientWidth; this.h = this.c.clientHeight;
      this.c.width = this.w * this.dpr; this.c.height = this.h * this.dpr;
    }
    world(x, y) { return [(x - y) * HW, (x + y) * HH]; }
    toScreen(x, y) { const [a, b] = this.world(x, y), c = this.cam; return [(a - c.x) * c.zoom + this.w / 2, (b - c.y) * c.zoom + this.h / 2]; }
    toWorldPx(sx, sy) { const c = this.cam; return [(sx - this.w / 2) / c.zoom + c.x, (sy - this.h / 2) / c.zoom + c.y]; }
    toTile(sx, sy) { const [a, b] = this.toWorldPx(sx, sy); return { x: (a / HW + b / HH) / 2, y: (b / HH - a / HW) / 2 }; }
    centerOn(x, y) { [this.cam.x, this.cam.y] = this.world(x, y); this.clamp(); }
    clamp() {
      const c = this.cam; c.zoom = Math.max(0.45, Math.min(2.2, c.zoom));
      c.y = Math.max(0, Math.min(GROUND_H, c.y));
      const lim = GROUND_W / 2 - Math.abs(c.y - GROUND_H / 2) * 2;
      c.x = Math.max(-lim, Math.min(lim, c.x));
    }
    zoomAt(sx, sy, k) { const a = this.toWorldPx(sx, sy); this.cam.zoom *= k; this.clamp(); const b = this.toWorldPx(sx, sy); this.cam.x += a[0] - b[0]; this.cam.y += a[1] - b[1]; this.clamp(); }

    fogAt(x, y) { return this.game.players[this.me].fog[Math.floor(y) * N + Math.floor(x)]; }
    shown(e) {
      if (e.owner === this.me) return true;
      if (e.kind === 'unit') return this.fogAt(e.x, e.y) === 2;
      if (e.kind === 'building') return e.seen;
      return this.fogAt(e.x, e.y) > 0;
    }
    upos(u) { const a = this.game.alpha || 0; return { x: u.px + (u.x - u.px) * a, y: u.py + (u.y - u.py) * a }; }

    spriteOf(e) { return e.kind === 'resource' ? VV.resourceSprite(e) : VV.buildingSprite(e.type, this.game.players[e.owner].country); }

    // Co je pod kurzorem: jednotky mají přednost, pak budovy a suroviny odpředu dozadu.
    pick(sx, sy, slack = 0) {
      const [wx, wy] = this.toWorldPx(sx, sy), g = this.game;
      let best = null, bd = 1;
      for (const u of g.units) {
        if (!this.shown(u)) continue;
        const p = this.upos(u), [ux, uy] = this.world(p.x, p.y), d = Math.hypot((wx - ux) / (10 + slack), (wy - uy + 14) / (19 + slack));
        if (d < bd) { bd = d; best = u; }
      }
      if (best) return best;
      const list = [...g.buildings, ...g.resources].filter((e) => this.shown(e)).sort((a, b) => b.x + b.y + b.w - a.x - a.y - a.w);
      for (const e of list) {
        const [a, b] = this.world(e.kind === 'resource' ? e.x + 0.5 : e.x, e.kind === 'resource' ? e.y + 0.5 : e.y), s = this.spriteOf(e);
        const t = this.toTile(sx, sy), on = t.x >= e.x && t.x < e.x + e.w && t.y >= e.y && t.y < e.y + e.w;
        if (on || ((e.kind === 'resource' || e.progress > 0.35) && VV.spriteHit(s, wx - a + s.ox, wy - b + s.oy))) return e;
      }
      return null;
    }

    draw(now, sel, ghost) {
      const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
      const g = this.g, game = this.game, c = this.cam, z = c.zoom * this.dpr;
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#070604'; g.fillRect(0, 0, this.c.width, this.c.height);
      g.setTransform(z, 0, 0, z, (this.w / 2) * this.dpr - c.x * z, (this.h / 2) * this.dpr - c.y * z);
      const [vx0, vy0] = this.toWorldPx(0, 0), [vx1, vy1] = this.toWorldPx(this.w, this.h);
      const inView = (x, y, m) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m * 1.4;
      // Jen viditelný výřez terénu
      const gx = Math.max(0, Math.floor(vx0 + GROUND_W / 2)), gy = Math.max(0, Math.floor(vy0));
      const gw = Math.min(GROUND_W, Math.ceil(vx1 + GROUND_W / 2)) - gx, gh = Math.min(GROUND_H, Math.ceil(vy1)) - gy;
      if (gw > 0 && gh > 0) g.drawImage(this.ground, gx, gy, gw, gh, gx - GROUND_W / 2, gy, gw, gh);
      g.lineCap = 'round';
      for (const w of this.waves) {
        const [x, y] = this.world(w.x, w.y); if (!inView(x, y, 20)) continue;
        const a = Math.sin(now / 900 + w.t); if (a <= 0) continue;
        g.strokeStyle = `rgba(215,238,240,${a * 0.32})`; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x - 7, y); g.quadraticCurveTo(x - 3, y - 2, x, y); g.quadraticCurveTo(x + 3, y + 2, x + 7, y); g.stroke();
      }

      // Podklad označení
      const selected = new Set(sel);
      for (const e of sel) if (this.shown(e)) this.selection(e);
      for (const e of sel) if (e.kind === 'building' && e.rally && e.owner === this.me) {
        const [ax, ay] = this.world(e.x + e.w / 2, e.y + e.w / 2), [x, y] = this.world(e.rally.x, e.rally.y);
        g.setLineDash([5, 5]); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(ax, ay); g.lineTo(x, y); g.stroke(); g.setLineDash([]);
        this.flag(x, y - 24, now, e.owner, 24);
      }

      const items = [];
      for (const r of game.resources) { const [x, y] = this.world(r.x + 0.5, r.y + 0.5); if (inView(x, y, 90) && this.fogAt(r.x, r.y)) items.push({ d: r.x + r.y + 1, x, y, e: r }); }
      for (const b of game.buildings) if (this.shown(b)) { const [x, y] = this.world(b.x, b.y); if (inView(x, y, 280)) items.push({ d: b.x + b.y + b.w, x, y, e: b }); }
      const near = items.filter((it) => it.e.kind === 'building');
      for (const u of game.units) {
        if (!this.shown(u)) continue;
        const p = this.upos(u), [x, y] = this.world(p.x, p.y); if (!inView(x, y, 60)) continue;
        let d = p.x + p.y; // u rohů budov součet souřadnic nestačí, rozhoduje strana, na které postava stojí
        for (const { d: bd, e: b } of near) {
          if (p.x < b.x - 1.5 || p.y < b.y - 1.5 || p.x > b.x + b.w + 1.5 || p.y > b.y + b.w + 1.5) continue;
          const front = p.x >= b.x + b.w || p.y >= b.y + b.w;
          if (front && d <= bd) d = bd + 0.01; else if (!front && d >= bd) d = bd - 0.01;
        }
        items.push({ d, x, y, e: u });
      }
      for (const k of game.corpses) if (this.fogAt(k.x, k.y) === 2) { const [x, y] = this.world(k.x, k.y); items.push({ d: k.building ? k.x + k.y + k.w - 0.5 : k.x + k.y - 0.3, x, y, corpse: k }); }
      items.sort((a, b) => a.d - b.d);
      for (const it of items) {
        if (it.corpse) this.corpse(it.corpse, it.x, it.y);
        else if (it.e.kind === 'unit') this.unit(it.e, it.x, it.y);
        else if (it.e.kind === 'building') this.building(it.e, it.x, it.y, now, dt);
        else { const s = VV.resourceSprite(it.e); g.drawImage(s.c, it.x - s.ox, it.y - s.oy, s.w, s.h); }
      }
      this.shots();
      this.drawSmoke(dt);
      if (ghost) this.ghost(ghost);
      this.fog(dt);

      for (const it of items) if (it.e && it.e.maxHp) {
        const e = it.e; if (!selected.has(e) && !(e.hitT !== undefined && game.time - e.hitT < 3)) continue;
        if (e.kind === 'unit') this.bar(it.x, it.y - 40, 20, e.hp / e.maxHp, e.owner);
        else { const s = this.spriteOf(e); this.bar(it.x, it.y + e.w * HH - (40 + (s.oy * 0.72 - 40) * e.progress), 24 + e.w * 14, e.hp / e.maxHp, e.owner); }
      }
      this.markers = this.markers.filter((m) => (m.t += dt) < 0.6);
      for (const m of this.markers) {
        const [x, y] = this.world(m.x, m.y), k = 1 - m.t / 0.6;
        g.strokeStyle = m.color; g.globalAlpha = k; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, 4 + 14 * k, 2 + 7 * k, 0, 0, 7); g.stroke(); g.globalAlpha = 1;
      }
    }

    diamond(x, y, w) { const g = this.g, p = [this.world(x, y), this.world(x + w, y), this.world(x + w, y + w), this.world(x, y + w)]; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); }
    selection(e) {
      const g = this.g, color = e.kind === 'resource' ? '#fff3b0' : e.owner === this.me ? '#ffffff' : '#ff5a48';
      g.strokeStyle = color; g.lineWidth = 1.6;
      if (e.kind === 'unit') { const p = this.upos(e), [x, y] = this.world(p.x, p.y); g.beginPath(); g.ellipse(x, y, 11.5, 6, 0, 0, 7); g.stroke(); } else { this.diamond(e.x - 0.04, e.y - 0.04, e.w + 0.08); g.stroke(); }
    }
    bar(x, y, w, f, owner) {
      const g = this.g; g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
      g.fillStyle = owner === this.me ? (f > 0.5 ? '#58c83c' : f > 0.25 ? '#e6b52c' : '#e0452c') : '#e0452c'; g.fillRect(x - w / 2, y, w * Math.max(0, f), 3);
    }
    unit(u, x, y) {
      const dir = ((Math.round(u.face / (Math.PI / 4)) + 1) % 8 + 8) % 8;
      let phase = 0;
      if (u.act === 'walk') phase = (u.actT * 1.7 + u.id * 0.13) % 1;
      else if (u.act === 'attack') phase = Math.min(0.999, u.actT / Math.min(1.2, u.def.reload)) * 1;
      else if (u.act !== 'stand') phase = (u.actT * 0.9 + u.id * 0.17) % 1;
      if (u.act === 'attack' && u.def.range && u.actT > 1.2) phase = 0.9;
      if (u.act === 'attack' && !u.def.range) phase = (phase + 0.62) % 1; // úder dopadne ve chvíli zásahu
      const tool = u.def.worker && u.act === 'work' ? u.order.res || '' : '';
      const g = this.g, worker = u.def.worker, cargo = worker && u.carry && u.carry.n > 3 && (u.act === 'walk' || u.act === 'stand') ? u.carry.res : '';
      if (worker && u.act === 'stand') phase = (u.actT * 0.28 + u.id * 0.37) % 1;
      if (u.act === 'build' && phase > 0.68 && phase < 0.76 && Math.random() < 0.25) this.dust(x + Math.cos(dir * Math.PI / 4) * 13, y + Math.sin(dir * Math.PI / 4) * 7 - 9, 1.5);
      const s = VV.unitSprite(u.type, this.game.players[u.owner].country, dir, u.act, phase, tool, worker ? u.id % 4 : 0, cargo);
      g.drawImage(s.c, x - s.ox, y - s.oy, s.w, s.h);
    }
    flag(x, y, now, owner, pole) {
      const g = this.g, c = VV.COUNTRIES[this.game.players[owner].country];
      if (pole) { g.strokeStyle = '#4b3520'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y + pole); g.lineTo(x, y); g.stroke(); }
      const W = 17, H = 10, wv = (i) => Math.sin(now / 210 - i * 0.7 + x) * (i / 6) * 2.2;
      g.beginPath(); g.moveTo(x, y); for (let i = 1; i <= 6; i++) g.lineTo(x + (W * i) / 6, y + wv(i)); for (let i = 6; i >= 0; i--) g.lineTo(x + (W * i) / 6, y + H + wv(i)); g.closePath();
      g.fillStyle = c.color; g.fill(); g.strokeStyle = c.dark; g.lineWidth = 0.7; g.stroke();
    }
    building(b, x, y, now, dt) {
      const g = this.g, country = this.game.players[b.owner].country, s = this.spriteOf(b);
      if (b.progress < 1) {
        const f = VV.siteSprite(b.type, country, b.progress), busy = this.siteTick(b, dt);
        g.drawImage(f.c, x - f.ox, y - f.oy, f.w, f.h);
        if (b.w > 2) this.crane(b, x, y);
        if (busy && Math.random() < dt * 2.2 * b.w) { // prach kolem zdí
          const u = Math.random() * b.w, [a, c] = Math.random() < 0.5 ? this.world(u, b.w - 0.1) : this.world(b.w - 0.1, u);
          this.dust(x + a, y + c - 2, 3 + Math.random() * 3);
        }
        return;
      }
      g.drawImage(s.c, x - s.ox, y - s.oy, s.w, s.h);
      const site = this.sites.get(b);
      if (site && site.done === undefined) { // právě dostavěno
        site.done = this.game.time;
        for (let i = 0; i < b.w * 9; i++) { const u = Math.random() * b.w, [a, c] = i % 2 ? this.world(u, b.w) : this.world(b.w, u); this.dust(x + a, y + c, 5 + Math.random() * 6); }
      }
      const raise = site ? Math.max(0, 1 - (this.game.time - site.done) / 1.4) : 0; // vztyčení vlajky
      for (const f of s.flags) this.flag(x + f.x, y + f.y + raise * 14, now, b.owner);
      const hurt = 1 - b.hp / b.maxHp;
      if (hurt > 0.35) {
        const n = Math.ceil((hurt - 0.3) * 6);
        for (let i = 0; i < n; i++) {
          const fx = x + Math.sin(i * 2.4 + b.id) * b.w * HW * 0.42, fy = y + b.w * HH - 16 - ((i * 13) % 26), k = 1 + Math.sin(now / 70 + i * 2) * 0.2;
          for (const [r, c] of [[8, 'rgba(228,84,20,.75)'], [5, 'rgba(250,164,36,.9)'], [2.6, 'rgba(255,240,170,.95)']]) { g.fillStyle = c; g.beginPath(); g.moveTo(fx - r, fy); g.quadraticCurveTo(fx - r, fy - r * k, fx + Math.sin(now / 110 + i) * 2, fy - r * 2.3 * k); g.quadraticCurveTo(fx + r, fy - r * k, fx + r, fy); g.quadraticCurveTo(fx, fy + r * 0.7, fx - r, fy); g.fill(); }
          if (Math.random() < dt * 3) this.smoke.push({ x: fx, y: fy - 14, t: 0, v: 14 + Math.random() * 10, r: 4 + Math.random() * 4 });
        }
      }
    }
    // Hodiny stavby běží, jen když na ní někdo pracuje. Vrací, jestli se staví.
    siteTick(b, dt) {
      const time = this.game.time;
      let s = this.sites.get(b);
      if (!s) this.sites.set(b, (s = { progress: b.progress, at: -9, time, clock: 0 }));
      if (b.progress > s.progress) { s.progress = b.progress; s.at = time; }
      if (time > s.time) s.moved = 0; else s.moved = (s.moved || 0) + dt; // pauza zastaví i jeřáb
      s.time = time;
      const busy = time - s.at < 0.3 && s.moved < 0.2;
      if (busy) s.clock += dt;
      return busy;
    }
    dust(x, y, r) { this.smoke.push({ x, y, t: 0.6, v: 5 + Math.random() * 6, r, color: '168,146,106' }); }
    // Dřevěný jeřáb u větších staveb: nabere kámen, zvedne ho, otočí se ke zdi a vrátí se.
    crane(b, x, y) {
      const q = b.progress; if (q < 0.05 || q > 0.9) return;
      const g = this.g, H = b.w * 27 * Math.min(1, (q - 0.05) * 25), R = b.w * 11;
      const c = ((this.sites.get(b).clock / 6) % 1), ease = (a, z) => { const t = Math.max(0, Math.min(1, (c - a) / (z - a))); return t * t * (3 - 2 * t); };
      const turn = ease(0.32, 0.5) - ease(0.72, 0.92), lift = ease(0.08, 0.36) - ease(0.5, 0.6) * 0.35 + ease(0.66, 0.74) * 0.35 - ease(0.9, 1);
      const an = 1.2 + turn * 2.5, [mx, my] = [x, y + b.w * 0.66 * 2 * HH], top = my - H;
      const tx = mx + Math.cos(an) * R, ty = top + Math.sin(an) * R * 0.5 - 8, bx = mx - Math.cos(an) * R * 0.45, by = top - Math.sin(an) * R * 0.22 + 5;
      const L = (a, d, e, f, w) => { for (const [col, k] of [['#442c15', w + 1.2], ['#b08149', w * 0.7]]) { g.strokeStyle = col; g.lineWidth = k; g.beginPath(); g.moveTo(a, d); g.lineTo(e, f); g.stroke(); } };
      for (const [a, d] of [[-11, 0], [11, 0], [0, 6]]) L(mx + a, my + d, mx, my - 20, 1.6);
      L(mx, my, mx, top, 3); L(bx, by, tx, ty, 2.4); L(mx, top - 9, mx, top, 2);
      g.strokeStyle = '#2f2417'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(bx, by); g.lineTo(mx, top - 9); g.lineTo(tx, ty);
      const ground = my + Math.sin(an) * R * 0.5, hy = ground - 7 - (ground - ty - 16) * Math.max(0, lift), sway = Math.sin(c * 40) * 1.2 * lift;
      g.lineTo(tx + sway, hy - 5); g.stroke();
      g.fillStyle = '#5b4527'; g.beginPath(); g.arc(bx, by + 3, 4, 0, 7); g.fill();
      if (c > 0.06 && c < 0.62) { const X = tx + sway; for (const [col, p] of [['#d6ccb4', [-5, -3, 0, -5.5, 5, -3, 0, -0.5]], ['#b5aa90', [-5, -3, 0, -0.5, 0, 5, -5, 2.5]], ['#857a64', [5, -3, 0, -0.5, 0, 5, 5, 2.5]]]) { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 8; i += 2) g.lineTo(X + p[i], hy + p[i + 1]); g.fill(); } } else { g.strokeStyle = '#3b4045'; g.lineWidth = 1.3; g.beginPath(); g.arc(tx + sway, hy - 3, 2, -1, 3); g.stroke(); }
    }
    corpse(k, x, y) {
      const g = this.g;
      if (k.building) {
        g.globalAlpha = Math.min(1, (8 - k.t) / 3);
        const r = VV.rng(k.x * 71 + k.y);
        for (let i = 0; i < k.w * k.w * 9; i++) { const [a, b] = this.world(r() * k.w, r() * k.w), s = 4 + r() * 8; g.fillStyle = ['#6d6352', '#8b7f69', '#4a3c2d', '#3a3028'][Math.floor(r() * 4)]; g.beginPath(); g.moveTo(x + a - s, y + b); g.lineTo(x + a - s * 0.2, y + b - s * 0.8); g.lineTo(x + a + s, y + b - s * 0.1); g.lineTo(x + a, y + b + s * 0.45); g.fill(); }
        if (k.t < 0.1) for (let i = 0; i < 3; i++) { const [a, b] = this.world(Math.random() * k.w, Math.random() * k.w); this.smoke.push({ x: x + a, y: y + b, t: 0, v: 8, r: 12 + Math.random() * 10 }); }
      } else {
        const s = VV.unitSprite(k.type, this.game.players[k.owner].country, 1, 'stand', 0, '', k.type === 'vesnican' ? k.id % 4 : 0), a = Math.min(1, k.t * 3.5) * 1.45;
        g.globalAlpha = Math.min(1, (8 - k.t) / 3); g.save(); g.translate(x, y); g.scale(1, 1 - Math.min(1, k.t * 3.5) * 0.25); g.rotate(a); g.drawImage(s.c, -s.ox, -s.oy, s.w, s.h); g.restore();
      }
      g.globalAlpha = 1;
    }
    shots() {
      const g = this.g;
      for (const s of this.game.projectiles) {
        if (this.fogAt(s.x, s.y) !== 2 && this.fogAt(s.tx, s.ty) !== 2) continue;
        const [x0, y0] = this.world(s.x, s.y), [x1, y1] = this.world(s.tx, s.ty), arc = s.shot === 'arrow' ? 26 : 0;
        const at = (t) => [x0 + (x1 - x0) * t, y0 - s.z + (y1 - s.tz - y0 + s.z) * t - Math.sin(t * Math.PI) * arc];
        const t = Math.min(1, s.t), a = at(Math.max(0, t - (s.shot === 'arrow' ? 0.07 : 0.12))), b = at(t);
        g.strokeStyle = s.shot === 'arrow' ? '#4a321c' : 'rgba(255,236,170,.9)'; g.lineWidth = s.shot === 'arrow' ? 1.6 : 1.3; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      }
    }
    drawSmoke(dt) {
      const g = this.g; this.smoke = this.smoke.filter((s) => (s.t += dt) < 2.4);
      for (const s of this.smoke) { g.fillStyle = `rgba(${s.color || '62,56,50'},${0.36 * (1 - s.t / 2.4)})`; g.beginPath(); g.arc(s.x + s.t * 7, s.y - s.v * s.t, s.r * (1 + s.t), 0, 7); g.fill(); }
    }
    ghost(gh) {
      const g = this.g, s = VV.buildingSprite(gh.type, this.game.players[this.me].country), [x, y] = this.world(gh.x, gh.y), w = VV.BUILDINGS[gh.type].size;
      this.diamond(gh.x, gh.y, w); g.fillStyle = gh.ok ? 'rgba(90,220,90,.4)' : 'rgba(235,60,40,.5)'; g.fill();
      g.globalAlpha = 0.6; g.drawImage(s.c, x - s.ox, y - s.oy, s.w, s.h); g.globalAlpha = 1;
    }
    fog(dt) {
      const f = this.game.players[this.me].fog, d = this.fogImg.data, k = Math.min(1, dt * 5);
      for (let i = 0; i < f.length; i++) { const t = f[i] === 2 ? 0 : f[i] ? 0.42 : 1; this.fogA[i] += (t - this.fogA[i]) * k; d[i * 4] = 7; d[i * 4 + 1] = 6; d[i * 4 + 2] = 4; d[i * 4 + 3] = this.fogA[i] * 255; }
      this.fogG.putImageData(this.fogImg, 1, 1);
      const g = this.g; g.save(); g.transform(HW, HH, -HW, HH, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(this.fogC, -1, -1); g.restore();
    }

    minimap(c) {
      const g = c.getContext('2d'), W = c.width, H = c.height, k = W / GROUND_W, f = this.game.players[this.me].fog;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
      if (!this.mini) { this.mini = VV.canvas(W, H); const m = this.mini.getContext('2d'); m.imageSmoothingQuality = 'high'; m.drawImage(this.ground, 0, 0, W, H); }
      g.drawImage(this.mini, 0, 0);
      const dot = (x, y, s, color) => { g.fillStyle = color; g.fillRect((x - y + N) * HW * k - s / 2, (x + y) * HH * k - s / 2, s, s); };
      const u = W / 220;
      for (const r of this.game.resources) if (f[r.y * N + r.x]) dot(r.x + 0.5, r.y + 0.5, 2.4 * u, { wood: '#26471f', gold: '#ffd83a', food: '#d13a62' }[r.res]);
      g.save(); g.transform(HW * k, HH * k, -HW * k, HH * k, N * HW * k, 0); g.drawImage(this.fogC, -1, -1); g.restore();
      for (const b of this.game.buildings) if (this.shown(b)) dot(b.x + b.w / 2, b.y + b.w / 2, (2.5 + b.w * 1.2) * u, VV.COUNTRIES[this.game.players[b.owner].country].light);
      for (const e of this.game.units) if (this.shown(e)) dot(e.x, e.y, 2.8 * u, VV.COUNTRIES[this.game.players[e.owner].country].light);
      const [x0, y0] = this.toWorldPx(0, 0), [x1, y1] = this.toWorldPx(this.w, this.h);
      g.strokeStyle = '#fff'; g.lineWidth = 1.2 * u; g.strokeRect((x0 + GROUND_W / 2) * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k);
    }
    miniToTile(fx, fy) { const wx = (fx - 0.5) * GROUND_W, wy = fy * GROUND_H; return { x: (wx / HW + wy / HH) / 2, y: (wy / HH - wx / HW) / 2 }; }
  }
  VV.Renderer = Renderer;
})(globalThis.VV = globalThis.VV || {});
