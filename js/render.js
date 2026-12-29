// Vykreslování světa ve 3D: kamera, budovy, jednotky, suroviny, efekty, mlha války a minimapa.
(function (VV) {
  'use strict';
  const T = THREE, N = VV.MAP_SIZE, HW = VV.HW, HH = VV.HH;
  const GROUND_W = N * HW * 2, GROUND_H = N * HH * 2;
  const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  const V = new T.Vector3(), V2 = new T.Vector3(), S3 = new T.Vector3(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), M = new T.Matrix4(), C = new T.Color(), UP = new T.Vector3(0, 1, 0), AX = new T.Vector3(1, 0, 0);

  // Postupné zjednodušování, když počítač nestíhá: [největší hustota bodů, velikost stínů, tráva]
  const LEVELS = [[2, 2048, true], [1.35, 2048, true], [1, 1024, true], [0.75, 1024, false]];
  let gl = null, level = 0; // plátno hry má jediný vykreslovač pro všechny partie

  // Sada stejných modelů kreslených najednou, plní se znovu každý snímek
  class Batch {
    constructor(scene, geo, mat, max, o = {}) {
      this.mesh = new T.InstancedMesh(geo, mat, max); this.max = max; this.n = 0; this.colored = !!o.color;
      this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); if (o.color) this.mesh.setColorAt(0, C.set('#ffffff'));
      this.mesh.frustumCulled = false; this.mesh.castShadow = !!o.cast; this.mesh.receiveShadow = !!o.receive; this.mesh.renderOrder = o.order || 0; this.mesh.count = 0; scene.add(this.mesh);
    }
    add(m, color) { if (this.n >= this.max) return; this.mesh.setMatrixAt(this.n, m); if (color) this.mesh.setColorAt(this.n, color); this.n++; }
    flush() {
      const m = this.mesh; m.count = this.n; m.visible = this.n > 0;
      if (this.n) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, this.n * 16); m.instanceMatrix.needsUpdate = true; if (this.colored) m.instanceColor.needsUpdate = true; }
      this.n = 0;
    }
    dispose() { this.mesh.dispose(); }
  }

  const place = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) => M.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, ry), S3.set(sx, sy, sz));
  // Rozrytá hlína po dopadu kamene: tmavý střed, světlejší vyhozený okraj, do ztracena
  function craterGeo() {
    const pos = [0, 0.012, 0], nor = [0, 1, 0], col = [0.045, 0.028, 0.014, 0.95], idx = [], n = 28, rnd = VV.rng(9), R = [[0.2, 0.05, 0.95], [0.34, 0.13, 0.9], [0.48, 0.17, 0.6], [0.8, 0.15, 0]];
    for (const [r, c, a] of R) for (let i = 0; i < n; i++) { const q = (i / n) * Math.PI * 2, d = r * (0.84 + rnd() * 0.32); pos.push(Math.cos(q) * d, 0.012, Math.sin(q) * d); nor.push(0, 1, 0); col.push(c, c * 0.7, c * 0.42, a); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(0, 1 + j, 1 + i); for (let k = 0; k < R.length - 1; k++) { const a = 1 + k * n, b = a + n; idx.push(a + i, a + j, b + i, a + j, b + j, b + i); } }
    const g = new T.BufferGeometry(), f = (l, s) => new T.BufferAttribute(new Float32Array(l), s); g.setAttribute('position', f(pos, 3)); g.setAttribute('normal', f(nor, 3)); g.setAttribute('color', f(col, 4)); g.setIndex(idx); return g;
  }
  let small = null; // společné drobné tvary
  function shapes() {
    if (small) return small;
    const mk = (fn, seed = 1) => { const g = new VV.Geo(seed); fn(g); return g.build(); }, W = '#ffffff';
    const cloth = new T.PlaneGeometry(0.52, 0.3, 12, 3); cloth.translate(0.26, -0.15, 0);
    const white = (g) => { const n = g.attributes.position.count; g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); return g; };
    const basic = (o) => VV.patch(new T.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, ...o }), { basic: true, key: 'mark' });
    small = {
      cloth: white(cloth),
      puff: white(new T.IcosahedronGeometry(1, 2)),
      flame: mk((g) => g.lathe(0, 0, 0, [[0.02, -0.1], [0.5, 0.05], [0.62, 0.35], [0.45, 0.8], [0.2, 1.3], [0, 1.75]], 9, W, { paint: (s, i) => ['#fff3b0', '#ffe07a', '#ffb93a', '#ff8a24', '#e8551a'][Math.min(4, i)] })),
      arrow: mk((g) => { g.rod([0, 0, -0.24], [0, 0, 0.2], 0.012, '#8b6437'); g.cyl(0, 0, 0.19, 0.026, 0.001, 0.09, 4, '#dfe6ea', { rx: Math.PI / 2, shine: 1 }); for (const r of [0, 1.57]) g.box(0, 0, -0.2, 0.075, 0.004, 0.1, '#f4efe0', { rz: r, skip: '' }); }),
      ball: mk((g) => g.ball(0, 0, 0, 0.075, 0.075, 0.075, '#2c3034', { shine: 0.8, seg: 10 })),
      stone: mk((g) => g.rock(0, 0, 0, 0.11, 0.11, 0.11, '#a39c8d', { d: 1 })),
      crater: craterGeo(),
      bullet: mk((g) => g.box(0, 0, -0.25, 0.022, 0.022, 0.55, '#ffe9a8', { skip: '' })),
      rubble: mk((g) => { g.box(0, 0.3, 0, 1, 0.6, 0.7, W, { skip: '' }); }),
      beam: mk((g) => g.rod([-0.5, 0, 0], [0.5, 0, 0], 0.07, '#5b3d24', { seg: 6 })),
      dash: mk((g) => g.box(0, 0, 0, 0.16, 0.02, 0.04, W)),
      pole: mk((g) => { g.cyl(0, 0, 0, 0.018, 0.013, 0.75, 6, '#5c3f24'); g.ball(0, 0.76, 0, 0.03, 0.03, 0.03, '#f0b93a', { shine: 1, seg: 6 }); g.cyl(0, 0, 0, 0.09, 0.06, 0.03, 8, '#8c7850'); }),
      ring: mk((g) => g.with(new T.Matrix4().makeScale(1, 0.45, 1), () => g.ring(0, 0, 0, 1, 0.065, W, { rx: Math.PI / 2, seg: 32 }))),
      plate: white(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5)),
      basic,
    };
    return small;
  }

  class Renderer {
    constructor(canvas, game, me) {
      this.c = canvas; this.game = game; this.me = me;
      if (!gl) { gl = VV.makeRenderer(canvas, false); gl.setClearColor('#070604'); gl.info.autoReset = true; }
      this.bars = document.getElementById('bars'); this.b = this.bars.getContext('2d');
      this.cam = { x: 0, y: 0, zoom: 1 }; this.last = 0; this.time = 0; this.markers = []; this.puffs = []; this.fires = []; this.falling = []; this.stumps = [];
      this.sites = new WeakMap(); this.homes = new Map(); this.figures = new Map(); this.shotsSeen = new WeakSet(); this.flying = new Set(); this.clouds = []; this.craters = []; this.landed = new WeakSet(); this.wrecks = new Map(); this.slow = 0;

      const s = this.scene = new T.Scene();
      this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 300);
      this.sun = VV.lights(s, LEVELS[level][1]);
      this.terrain = new VV.Terrain(game.map.seed); s.add(this.terrain.group);
      this.fogA = new Float32Array(N * N).fill(1); this.fogT = new T.DataTexture(new Uint8Array((N + 2) * (N + 2) * 4).fill(255), N + 2, N + 2, T.RGBAFormat);
      this.fogT.magFilter = this.fogT.minFilter = T.LinearFilter;
      this.restore();

      const k = shapes(), nature = VV.natureModels(), solid = VV.MAT.solid, leaf = VV.MAT.leaf, count = (res, test = () => true) => Math.max(1, game.resources.filter((r) => r.res === res && test(r)).length + 8), cast = { cast: true, receive: true };
      this.wood = nature.wood.map((g, i) => new Batch(s, g, leaf, count('wood', (r) => r.variant % 6 === i), { ...cast, color: true }));
      const low = { ...cast, order: 6 }; // kreslí se po obrysech zakrytých jednotek: nízký keř obrys nevyvolá
      this.food = nature.food.map((g) => [new Batch(s, g[0], leaf, count('food'), low), new Batch(s, g[1], leaf, count('food'), low)]);
      this.gold = nature.gold.map((g) => new Batch(s, g, solid, count('gold'), low));
      this.stumpB = new Batch(s, nature.stump, solid, 400, cast);
      this.puffB = new Batch(s, k.puff, VV.MAT.puff, 700, { color: true, cast: false, receive: true });
      this.chipB = new Batch(s, k.puff, solid, 200, { color: true });
      this.flameB = new Batch(s, k.flame, VV.MAT.glow, 200); this.arrowB = new Batch(s, k.arrow, solid, 150, { cast: true }); this.bulletB = new Batch(s, k.bullet, VV.MAT.glow, 100); this.ballB = new Batch(s, k.ball, solid, 60, { cast: true }); this.stoneB = new Batch(s, k.stone, solid, 150, { cast: true, receive: true });
      this.smokeB = new Batch(s, k.puff, VV.MAT.smoke, 300, { color: true, order: 12 }); this.craterB = new Batch(s, k.crater, VV.MAT.dirt, 20, { receive: true });
      this.rubbleB = new Batch(s, k.rubble, solid, 900, { ...cast, color: true }); this.beamB = new Batch(s, k.beam, solid, 200, cast);
      this.dashB = new Batch(s, k.dash, k.basic({}), 300, { color: true }); this.poleB = new Batch(s, k.pole, solid, 40, { cast: true });
      this.markMat = k.basic({}); this.ringB = new Batch(s, k.ring, this.markMat, 200, { color: true });
      const over = { depthTest: false, transparent: true }; this.aimDash = new Batch(s, k.dash, k.basic(over), 40, { color: true, order: 30 }); this.aimRing = new Batch(s, k.ring, k.basic(over), 4, { color: true, order: 30 }); // zaměřovač je vidět i za stromy
      this.batches = [this.aimDash, this.aimRing, ...this.wood, ...this.food.flat(), ...this.gold, this.stumpB, this.puffB, this.chipB, this.flameB, this.arrowB, this.bulletB, this.ballB, this.stoneB, this.smokeB, this.craterB, this.rubbleB, this.beamB, this.dashB, this.poleB, this.ringB];
      this.rally = new T.Mesh(k.cloth, this.clothOf(me)); this.rally.visible = false; s.add(this.rally);
      this.woods = new Map(game.resources.filter((r) => r.res === 'wood').map((r) => [r.id, r])); this.resCount = game.resources.length;
      for (const r of game.resources) if (r.res !== 'wood') this.terrain.clear(r.x, r.y, 1);
      this.resize();
    }
    clothOf(owner) { const c = this.game.players[owner].country, all = Renderer.cloths || (Renderer.cloths = {}); return all[c] || (all[c] = VV.patch(new T.MeshLambertMaterial({ color: VV.COUNTRIES[c].color, vertexColors: true, side: T.DoubleSide }), { cloth: true })); }

    // Podklady pro minimapu; po výpadku grafické karty se nakreslí znovu
    restore() {
      this.miniC = null; this.terrain.redrawMini();
      this.fogC = VV.canvas(N + 2, N + 2); this.fogG = this.fogC.getContext('2d'); this.fogImg = this.fogG.createImageData(N, N);
      this.fogG.fillStyle = 'rgb(7,6,4)'; this.fogG.fillRect(0, 0, N + 2, N + 2);
    }
    dispose() {
      for (const h of this.homes.values()) this.dropHome(h);
      for (const f of this.figures.values()) f.dispose();
      for (const b of this.batches) b.dispose();
      this.terrain.dispose(); this.fogT.dispose(); this.sun.dispose();
      this.b.clearRect(0, 0, this.bars.width, this.bars.height);
    }
    resize() {
      this.dpr = Math.min(LEVELS[level][0], window.devicePixelRatio || 1);
      this.w = this.c.clientWidth; this.h = this.c.clientHeight;
      gl.setPixelRatio(this.dpr); gl.setSize(this.w, this.h, false);
      this.bars.width = this.w * this.dpr; this.bars.height = this.h * this.dpr;
    }
    // Když je obraz delší dobu trhaný, sníží se nároky.
    adapt(ms) {
      if (ms > 250 || document.hidden || VV.keepQuality) return;
      this.slow = Math.max(0, this.slow + (ms > 36 ? 1 : -1.5));
      if (this.slow < 80 || level >= LEVELS.length - 1) return;
      this.slow = 0; level++;
      const size = LEVELS[level][1], sh = this.sun.shadow; if (sh.mapSize.x !== size) { sh.mapSize.set(size, size); if (sh.map) { sh.map.dispose(); sh.map = null; } }
      this.resize();
    }

    // ---- kamera: stejné převody bodů a políček jako u pohledu shora v AoE2 ----
    world(x, y) { return [(x - y) * HW, (x + y) * HH]; }
    toScreen(x, y) { const [a, b] = this.world(x, y), c = this.cam; return [(a - c.x) * c.zoom + this.w / 2, (b - c.y) * c.zoom + this.h / 2]; }
    toWorldPx(sx, sy) { const c = this.cam; return [(sx - this.w / 2) / c.zoom + c.x, (sy - this.h / 2) / c.zoom + c.y]; }
    toTile(sx, sy) { const [a, b] = this.toWorldPx(sx, sy); return { x: (a / HW + b / HH) / 2, y: (b / HH - a / HW) / 2 }; }
    centerOn(x, y) { [this.cam.x, this.cam.y] = this.world(x, y); this.clamp(); }
    clamp() {
      const c = this.cam; c.zoom = Math.max(0.9, Math.min(2.8, c.zoom));
      c.y = Math.max(0, Math.min(GROUND_H, c.y));
      const lim = GROUND_W / 2 - Math.abs(c.y - GROUND_H / 2) * 2;
      c.x = Math.max(-lim, Math.min(lim, c.x));
    }
    zoomAt(sx, sy, k) { const a = this.toWorldPx(sx, sy); this.cam.zoom *= k; this.clamp(); const b = this.toWorldPx(sx, sy); this.cam.x += a[0] - b[0]; this.cam.y += a[1] - b[1]; this.clamp(); }
    placeCamera() {
      const k = VV.UNIT * this.cam.zoom, c = this.camera, x = (this.cam.x / HW + this.cam.y / HH) / 2, z = (this.cam.y / HH - this.cam.x / HW) / 2, w = this.w / k / 2, h = this.h / k / 2;
      c.left = -w; c.right = w; c.top = h; c.bottom = -h; c.position.set(x, 0, z).addScaledVector(VV.VIEW, 140); c.lookAt(x, 0, z); c.updateProjectionMatrix(); c.updateMatrixWorld();
      // Stíny pokrývají jen viditelnou část; střed se posouvá po celých bodech, aby se nechvěly.
      const r = Math.ceil(Math.hypot(w, h * 2) + 4), sh = this.sun.shadow.camera, step = (r * 2) / this.sun.shadow.mapSize.x;
      const ry = V.set(0, 1, 0).cross(VV.SUN).normalize().clone(), up = V2.copy(VV.SUN).cross(ry).normalize(), a = Math.round((x * ry.x + z * ry.z) / step) * step, b = Math.round((x * up.x + z * up.z) / step) * step, d = x * VV.SUN.x + z * VV.SUN.z;
      const o = new T.Vector3().addScaledVector(ry, a).addScaledVector(up, b).addScaledVector(VV.SUN, d);
      this.sun.target.position.copy(o); this.sun.position.copy(o).addScaledVector(VV.SUN, 70); this.sun.target.updateMatrixWorld();
      if (sh.right !== r) { sh.left = sh.bottom = -r; sh.right = sh.top = r; sh.near = 1; sh.far = 70 + r + 10; sh.updateProjectionMatrix(); }
    }

    fogAt(x, y) { return this.game.players[this.me].fog[Math.floor(y) * N + Math.floor(x)]; }
    shown(e) {
      if (e.owner === this.me) return true;
      if (e.kind === 'unit') return this.fogAt(e.x, e.y) === 2;
      if (e.kind === 'building') return e.seen;
      return this.fogAt(e.x, e.y) > 0;
    }
    upos(u) { const a = this.game.alpha || 0; return { x: u.px + (u.x - u.px) * a, y: u.py + (u.y - u.py) * a }; }

    // Co je pod kurzorem: jednotky mají přednost, pak budovy a suroviny odpředu dozadu.
    pick(sx, sy, slack = 0) {
      const [wx, wy] = this.toWorldPx(sx, sy), g = this.game;
      let best = null, bd = 1;
      for (const u of g.units) {
        if (!this.shown(u) || this.cart(u)) continue; // místo posádky se označí vagón
        const p = this.upos(u), [ux, uy] = this.world(p.x, p.y), big = u.def.hauler ? 8 : u.def.hurl ? 16 : u.def.crew ? 12 : u.def.huge ? 18 : u.def.mounted && !u.post ? 6 : 0, d = Math.hypot((wx - ux) / (10 + big + slack), (wy - uy + (u.post ? VV.DECK * VV.RISE : 0) + 15 + big) / (20 + big + slack));
        if (d < bd) { bd = d; best = u; }
      }
      if (best) return best;
      const t = this.toTile(sx, sy), ray = this.ray || (this.ray = new T.Raycaster()), probe = this.probe || (this.probe = new T.Mesh(undefined, new T.MeshBasicMaterial({ side: T.DoubleSide })));
      this.placeCamera(); ray.setFromCamera(new T.Vector2((sx / this.w) * 2 - 1, 1 - (sy / this.h) * 2), this.camera);
      const list = [...g.buildings, ...g.resources].filter((e) => this.shown(e) && Math.hypot(e.x - t.x, e.y - t.y) < 9).sort((a, b) => b.x + b.y + b.w - a.x - a.y - a.w);
      for (const e of list) {
        if (t.x >= e.x && t.x < e.x + e.w && t.y >= e.y && t.y < e.y + e.w) return e;
        if (e.kind === 'building') { if (e.progress < 0.35) continue; probe.geometry = VV.buildingModel(e.type, g.players[e.owner].country, this.look(e)).geo; probe.matrixWorld.makeTranslation(e.x, 0, e.y); } else { const n = VV.natureModels(); probe.geometry = e.res === 'wood' ? n.wood[e.variant % 6] : e.res === 'food' ? n.food[e.variant % 2][0] : n.gold[e.variant % 3]; probe.matrixWorld.copy(this.resMatrix(e)); }
        const hits = []; probe.raycast(ray, hits); if (hits.length) return e;
      }
      return null;
    }

    // ---- snímek ----
    draw(now, sel, ghost) {
      if (this.last) this.adapt(now - this.last);
      const dt = Math.min(0.1, (now - this.last) / 1000), game = this.game; this.last = now; this.time += dt;
      VV.U.uTime.value = this.time; VV.U.uFog.value = this.fogT; VV.U.uFogOn.value = 1;
      const [vx0, vy0] = this.toWorldPx(0, 0), [vx1, vy1] = this.toWorldPx(this.w, this.h);
      this.inView = (x, y, m) => { const a = (x - y) * HW, b = (x + y) * HH; return a > vx0 - m && a < vx1 + m && b > vy0 - m && b < vy1 + m * 1.6; };
      this.placeCamera(); this.fog(dt);
      this.resources(dt); this.buildings(dt); this.units(dt); this.corpses(dt); this.shots(); this.smoke(dt); this.effects(dt);
      this.marks(sel, dt); this.target(this.aim); this.ghost(ghost);
      for (const t of this.terrain.tufts) t.visible = LEVELS[level][2];
      for (const b of this.batches) b.flush();
      gl.render(this.scene, this.camera);
      this.healthBars(sel);
    }

    resMatrix(r, tilt = 0, dir = 0, sink = 0) {
      const h = ((r.id * 0.61803) % 1), h2 = ((r.id * 0.7548) % 1);
      if (r.res === 'wood') {
        const s = 0.9 + h * 0.26; Q.setFromAxisAngle(UP, h2 * 6.283); if (tilt) Q.premultiply(Q2.setFromAxisAngle(V2.set(Math.sin(dir), 0, -Math.cos(dir)), -tilt));
        return M.compose(V.set(r.x + 0.5 + (h - 0.5) * 0.26, -sink, r.y + 0.5 + (h2 - 0.5) * 0.26), Q, S3.set(s, s * (0.94 + h2 * 0.14), s));
      }
      const left = r.amount / VV.RES[r.res].amount, s = r.res === 'gold' ? 0.66 + 0.4 * left : 1.05;
      return place(r.x + 0.5, 0, r.y + 0.5, h2 * 6.283, s);
    }
    resources(dt) {
      const g = this.game, near = this.cam.zoom * this.dpr > (level ? 1.25 : 0.9), far = VV.natureModels().far;
      for (const i in far) this.wood[i].mesh.geometry = near ? VV.natureModels().wood[i] : far[i];
      const tone = (r) => { const k = 0.88 + ((r.id * 0.4142) % 1) * 0.24; return C.setRGB(k * 1.02, k, k * 0.96); };
      for (const r of g.resources) {
        if (!this.inView(r.x + 0.5, r.y + 0.5, 130) || !this.fogAt(r.x, r.y)) continue;
        const m = this.resMatrix(r);
        if (r.res === 'wood') this.wood[r.variant % 6].add(m, tone(r));
        else if (r.res === 'gold') this.gold[r.variant % 3].add(m);
        else { const [bush, fruit] = this.food[r.variant % 2]; bush.add(m); const k = 0.7 + 0.35 * (r.amount / VV.RES.food.amount) ** 0.7; fruit.add(place(r.x + 0.5, 0, r.y + 0.5, ((r.id * 0.7548) % 1) * 6.283, 1.05 * k)); }
      }
      if (g.resources.length !== this.resCount) { // pokácené stromy se skácí a zůstane pařez
        this.resCount = g.resources.length;
        for (const [id, r] of this.woods) if (!g.byId.has(id)) { this.woods.delete(id); this.stumps.push(r); if (this.fogAt(r.x, r.y) === 2) this.falling.push({ r, t: 0, dir: ((id * 0.37) % 1) * 6.283 }); }
      }
      for (const f of this.falling) {
        f.t += dt; const a = Math.min(1, f.t / 1.1) ** 2.4 * 1.5; this.wood[f.r.variant % 6].add(this.resMatrix(f.r, a, f.dir, Math.max(0, f.t - 2.2) * 0.5), tone(f.r));
        if (!f.hit && f.t > 1.1) { f.hit = true; for (let i = 0; i < 9; i++) { const d = 0.3 + i * 0.18; this.dust(f.r.x + 0.5 + Math.cos(f.dir) * d, 0.08, f.r.y + 0.5 + Math.sin(f.dir) * d, 0.1 + Math.random() * 0.06); } }
      }
      this.falling = this.falling.filter((f) => f.t < 3.6);
      for (const r of this.stumps) if (!g.occ[r.y * N + r.x] && this.fogAt(r.x, r.y) && this.inView(r.x, r.y, 40)) { const h = (r.id * 0.61803) % 1, h2 = (r.id * 0.7548) % 1; this.stumpB.add(place(r.x + 0.5 + (h - 0.5) * 0.26, 0, r.y + 0.5 + (h2 - 0.5) * 0.26, h2 * 6)); }
    }

    // ---- budovy ----
    home(b) {
      const country = this.game.players[b.owner].country, variant = this.look(b), model = VV.buildingModel(b.type, country, variant), root = new T.Group(), h = { b, root, model, variant, level: b.level, flags: [] };
      root.position.set(b.x, 0, b.y); root.rotation.order = 'YXZ';
      const mesh = (geo, mat) => { const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; root.add(m); return m; };
      h.pad = b.type === 'wall' ? new T.Group() : new T.Mesh(VV.padModel(b.w), VV.MAT.dirt); h.pad.receiveShadow = true; h.pad.position.set(b.x, 0, b.y);
      h.body = mesh(model.geo, VV.MAT.solid);
      if (b.progress < 1) {
        h.mat = VV.buildMaterial(); h.body.material = h.mat.m; h.body.customDepthMaterial = h.mat.d;
        h.scaf = mesh(VV.scaffoldModel(b.type, country), h.mat.m); h.scaf.customDepthMaterial = h.mat.d;
        if (b.w > 2) { h.crane = VV.craneModel(b.w); h.crane.root.position.set(b.w * 0.66, 0, b.w * 0.66); root.add(h.crane.root); }
      }
      for (const f of model.flags) { const m = new T.Mesh(shapes().cloth, this.clothOf(b.owner)); m.customDepthMaterial = VV.clothDepth; m.castShadow = true; m.rotation.y = 0.6; m.position.set(f.x, f.y, f.z); const s = b.w > 2 ? 1.15 : 0.9; m.scale.set(s, s, s); root.add(m); h.flags.push(m); }
      this.scene.add(root, h.pad); this.terrain.clear(b.x, b.y, b.w); this.homes.set(b, h);
      return h;
    }
    look(b) { return b.def.barrier ? this.variant(b.type, b.x, b.y, b.owner) : b.level > 1 ? b.level : undefined; }
    // Podoba hradeb a brány podle toho, s čím sousedí. extra = políčka teprve plánovaných hradeb.
    variant(type, x, y, owner, extra) {
      if (!VV.BUILDINGS[type].barrier) return undefined;
      const g = this.game;
      return VV.barrierVariant(type, (dx, dy) => {
        const i = x + dx, j = y + dy; if (i < 0 || j < 0 || i >= N || j >= N) return false;
        const b = g.byId.get(g.occ[j * N + i]); return !!(b && b.owner === owner && (b.def.barrier || b.type === 'tower' || b.type === 'lookout')) || !!(extra && extra.has(j * N + i));
      });
    }
    // Mříž v bráně se zvedne, když jde kolem někdo z vlastních.
    gate(h, b, dt) {
      if (!h.bars) { h.bars = new T.Mesh(VV.gateBars(), VV.MAT.solid); h.bars.castShadow = h.bars.receiveShadow = true; h.bars.position.set(0.5, VV.GATE_H, 0.5); h.root.add(h.bars); h.open = 0; }
      const near = this.game.units.some((u) => u.owner === b.owner && Math.abs(u.x - b.x - 0.5) < 1.5 && Math.abs(u.y - b.y - 0.5) < 1.5);
      h.open += ((near ? 1 : 0) - h.open) * Math.min(1, dt * 7); h.bars.scale.y = 1 - h.open * 0.9; h.bars.rotation.y = (-h.variant * Math.PI) / 4;
    }
    // Hromady odložených surovin v kempu rostou podle toho, kolik jich tam leží.
    goods(h, b) {
      if (!h.piles) h.piles = Object.keys(b.store).map((k, i) => { const m = new T.Mesh(VV.campPile(k), VV.MAT.solid); m.castShadow = m.receiveShadow = true; m.position.set(0.42 + i * 0.58, 0, 1.5); h.root.add(m); return m; });
      Object.values(b.store).forEach((n, i) => { const m = h.piles[i]; m.visible = n >= 1; m.scale.setScalar(0.45 + 0.6 * Math.min(1, Math.sqrt(n / 200))); });
    }
    finish(h) { // stavba skončila: lešení a jeřáb zmizí
      h.body.material = VV.MAT.solid; h.body.customDepthMaterial = undefined; h.root.remove(h.scaf);
      if (h.crane) { h.root.remove(h.crane.root); h.crane.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); h.crane = null; }
      h.mat.m.dispose(); h.mat.d.dispose(); h.mat = h.scaf = null;
    }
    // Vylepšovaná budova stojí v lešení.
    renovate(h, b) {
      h.mat = VV.buildMaterial(); h.mat.progress = 0.8; h.renov = true;
      h.scaf = new T.Mesh(VV.scaffoldModel(b.type, this.game.players[b.owner].country), h.mat.m); h.scaf.customDepthMaterial = h.mat.d; h.scaf.castShadow = h.scaf.receiveShadow = true; h.root.add(h.scaf);
    }
    dropHome(h) { if (h.mat) this.finish(h); this.scene.remove(h.root, h.pad); this.homes.delete(h.b); }
    buildings(dt) {
      const g = this.game, alive = new Set(g.buildings);
      for (const [b, h] of [...this.homes]) if (!alive.has(b)) { this.homes.delete(b); if (b.seen || b.owner === this.me) this.wrecks.set(`${b.x},${b.y}`, h); else this.dropHome(h); }
      for (const b of g.buildings) {
        const vis = this.shown(b) && this.inView(b.x + b.w / 2, b.y + b.w / 2, 330); let h = this.homes.get(b);
        if (!vis) { if (h) h.root.visible = h.pad.visible = false; continue; }
        if (h && h.level !== b.level) { this.dropHome(h); h = null; for (let i = 0; i < b.w * 9; i++) { const u = Math.random() * b.w; this.dust(b.x + (i % 2 ? u : b.w), 0.1, b.y + (i % 2 ? b.w : u), 0.1 + Math.random() * 0.13); } }
        if (!h) h = this.home(b);
        h.root.visible = h.pad.visible = true;
        if (b.def.barrier) { const v = this.variant(b.type, b.x, b.y, b.owner); if (v !== h.variant) { h.variant = v; h.model = VV.buildingModel(b.type, g.players[b.owner].country, v); h.body.geometry = h.model.geo; } }
        if (b.progress < 1) {
          const busy = this.siteTick(b, dt); h.shownP = h.shownP === undefined ? b.progress : h.shownP + (b.progress - h.shownP) * Math.min(1, dt * 8); h.mat.progress = h.shownP;
          if (h.crane) this.crane(h, b);
          for (const f of h.flags) f.visible = false;
          if (busy && Math.random() < dt * 2.4 * b.w) { const u = Math.random() * b.w, s = Math.random() < 0.5; this.dust(b.x + (s ? u : b.w), 0.06, b.y + (s ? b.w : u), 0.07 + Math.random() * 0.07); }
          continue;
        }
        const site = this.sites.get(b);
        if (h.mat && !(h.renov && b.up !== null)) this.finish(h);
        if (b.up !== null && !h.mat) this.renovate(h, b);
        if (site && site.done === undefined) { site.done = g.time; for (let i = 0; i < b.w * 9; i++) { const u = Math.random() * b.w; this.dust(b.x + (i % 2 ? u : b.w), 0.1, b.y + (i % 2 ? b.w : u), 0.1 + Math.random() * 0.13); } }
        const raise = site ? 1 - ease((g.time - site.done) / 1.4) : 0; // vztyčení vlajky
        h.flags.forEach((f, i) => { f.visible = true; f.position.y = h.model.flags[i].y - raise * 0.35; });
        if (b.def.gate) this.gate(h, b, dt);
        if (b.store) this.goods(h, b);
        const hurt = 1 - b.hp / b.maxHp;
        if (hurt > 0.35 && b.type !== 'wall') for (let i = 0, n = Math.ceil((hurt - 0.3) * 7); i < n; i++) {
          const a = 0.1 + ((i * 0.618 + b.id * 0.31) % 1) * 0.8, s = i % 2, walls = VV.shell(b.type, g.players[b.owner].country).r, r = walls[(i + (walls.length > 1 ? 1 : 0)) % walls.length]; // plameny šlehají ze zdí a střech
          const x = b.x + (s ? r[0] + (r[2] - r[0]) * a : r[2] + 0.02), z = b.y + (s ? r[3] + 0.02 : r[1] + (r[3] - r[1]) * a), y = r[4] * (0.45 + ((i * 0.37) % 1) * 0.6), k = 0.2 + hurt * 0.12, w = Math.sin(this.time * 11 + i * 2);
          for (const [dx, dz, q] of [[0, 0, 1], [0.09, -0.06, 0.65], [-0.07, 0.09, 0.55]]) this.flameB.add(place(x + dx, y, z + dz, this.time * 3 + i, k * q, k * q * (1.15 + w * 0.22), k * q));
          if (Math.random() < dt * 3.5) this.puffs.push({ x, y: y + 0.4, z, vx: 0.15, vy: 0.55 + Math.random() * 0.3, vz: -0.1, t: 0, life: 2.6, r: 0.1 + Math.random() * 0.1, c: 0.13 + Math.random() * 0.1 });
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
    // Jeřáb nabere kámen, zvedne ho, otočí se ke zdi a vrátí se.
    crane(h, b) {
      const { root, arm, rope, load, H } = h.crane, q = b.progress, up = ease((q - 0.03) / 0.05) * (1 - ease((q - 0.88) / 0.05));
      root.visible = up > 0; if (!up) return; root.scale.set(1, Math.max(0.01, up), 1);
      const c = (this.sites.get(b).clock / 6) % 1, e = (a, z) => ease((c - a) / (z - a)), turn = e(0.32, 0.5) - e(0.72, 0.92), lift = e(0.08, 0.36) - e(0.5, 0.6) * 0.35 + e(0.66, 0.74) * 0.35 - e(0.9, 1);
      arm.rotation.y = -0.6 + turn * 2.7; const len = (H + 0.1) * (1 - lift * 0.72) - 0.12;
      rope.scale.y = len; load.position.y = 0.14 - len; load.rotation.y = Math.sin(this.time * 1.7) * 0.4; load.visible = c > 0.05 && c < 0.62;
    }

    // ---- jednotky ----
    figure(e, look, type = e.type) { const f = new VV.Figure(type, this.game.players[e.owner].country, look); f.face = e.face; f.owner = e.owner; this.scene.add(f.root); this.figures.set(e.id, f); return f; }
    cart(u) { const w = u.post && this.game.byId.get(u.post); return w && w.kind === 'unit' ? w : null; }
    units(dt) {
      const g = this.game, seen = new Set();
      for (const u of g.units) {
        const p = this.upos(u), type = u.post && u.def.mounted ? 'pesak' : u.type; let f = this.figures.get(u.id); seen.add(u.id); // jezdec nechá koně pod věží
        if (f && (f.type !== type || f.owner !== u.owner)) { this.scene.remove(f.root); f.dispose(); this.figures.delete(u.id); f = null; }
        if (!this.shown(u) || !this.inView(p.x, p.y, 70)) { if (f) { f.root.visible = false; f.face = u.face; } continue; }
        if (!f) f = this.figure(u, u.def.worker ? u.id % 4 : 0, type);
        f.root.visible = true;
        const cart = this.cart(u);
        let d = (u.post && !cart ? Math.PI / 4 + Math.sin(this.time * 0.5 + u.id) * 1.3 : u.face) - f.face; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; f.face += d * Math.min(1, dt * ((cart || u).def.hauler ? 6 : cart || u.def.crew || u.def.huge ? 4 : 14));
        if (cart && cart.def.hauler) { // vozka sedí na lavici vozu
          f.root.position.set(p.x - Math.cos(f.face) * 0.124, 0.115, p.y - Math.sin(f.face) * 0.124);
        } else if (cart) { // posádka tlačí vagón zezadu, každý na jedné straně
          const c = Math.cos(f.face), s = Math.sin(f.face), side = g.units.some((o) => o.post === u.post && o.id < u.id) ? 0.17 : -0.17;
          const back = cart.def.hurl ? 0.88 : 0.74; f.root.position.set(p.x - c * back - s * side, 0, p.y - s * back + c * side);
        } else {
          if (u.def.crew) f.roll = (f.roll || 0) + (f.seen ? Math.min(0.5, Math.hypot(p.x - f.root.position.x, p.y - f.root.position.z)) : 0); // kola se točí podle ujeté dráhy
          f.root.position.set(p.x, u.post ? VV.DECK : 0, p.y);
        }
        f.seen = true; f.root.rotation.y = -f.face;
        const worker = u.def.worker, tool = worker && u.act === 'work' ? u.order.res || '' : '', cargo = worker && u.carry && u.carry.n > 3 && (u.act === 'walk' || u.act === 'stand') ? u.carry.res : '', drive = !!cart && !!cart.def.hauler, push = !!cart && !drive && (u.act === 'walk' || cart.act === 'attack' || (cart.def.hurl && cart.charge < 1));
        let t = (u.actT * 0.28 + u.id * 0.37) % 1;
        if (u.act === 'walk') t = (u.actT * (cart ? 1 : u.def.huge ? 1.4 : u.def.mounted ? 2.1 : 1.6) + u.id * 0.13) % 1;
        else if (u.act === 'attack') { t = Math.min(0.999, u.actT / Math.min(u.def.huge ? 2 : 1.2, u.def.reload)); if (!u.def.range) t = (t + 0.62) % 1; } else if (u.act !== 'stand') t = (u.actT * 0.9 + u.id * 0.17) % 1; // úder dopadne ve chvíli zásahu
        if (u.act === 'pray') this.pray(u, dt);
        const hit = (u.act === 'work' && tool !== 'food') || u.act === 'build';
        if (hit && f.t < 0.68 && t >= 0.68) this.chips(p, f.face, tool);
        // Zpětný ráz kanonu: prudce couvne a pomalu se vrátí
        if (f.strikes !== undefined && f.strikes !== (u.strikes || 0)) f.shotAt = this.time; f.strikes = u.strikes || 0;
        const since = this.time - f.shotAt, kick = since < 1.4 ? (since < 0.08 ? since / 0.08 : 1 - ease((since - 0.08) / 1.3)) : 0;
        f.t = t; f.pose({ act: drive ? 'stand' : u.act, t, time: u.actT, tool, cargo: drive ? 'drive' : push ? 'push' : cart ? '' : cargo, reload: u.def.reload, roll: f.roll, load: u.load, kick, since, charge: u.charge }); f.charge = u.charge;
      }
      for (const k of g.corpses) if (!k.building) seen.add(k.id);
      for (const [id, f] of this.figures) if (!seen.has(id)) { this.scene.remove(f.root); f.dispose(); this.figures.delete(id); }
    }
    // Přesvědčování: kolem kněze i toho, koho přetahuje, stoupají zlaté jiskry.
    pray(u, dt) {
      const t = this.game.byId.get(u.order.target);
      for (const e of [u, t]) if (e && Math.random() < dt * (e === t ? 6 + 26 * u.charge : 7)) { const p = this.upos(e), a = Math.random() * 6.283, r = 0.18 + Math.random() * 0.16; this.puffs.push({ x: p.x + Math.cos(a) * r, y: 0.1 + Math.random() * 0.5, z: p.y + Math.sin(a) * r, vx: 0, vy: 0.5 + Math.random() * 0.5, vz: 0, t: 0, life: 0.9, r: 0.02 + Math.random() * 0.018, rgb: [1, 0.8, 0.25] }); }
      if (t) this.ringB.add(place(this.upos(t).x, 0.035, this.upos(t).y, 0, 0.16 + 0.2 * u.charge), C.set('#ffd45e'));
    }
    side(owner) { return owner === this.me ? '#ffffff' : this.game.players[owner].neutral ? '#ffe9a8' : '#ff5a48'; }
    // Odletující třísky, kamínky a prach od nářadí
    chips(p, face, tool) {
      const x = p.x + Math.cos(face) * 0.42, z = p.y + Math.sin(face) * 0.42, c = tool === 'wood' ? [0.72, 0.5, 0.26] : tool === 'gold' ? [1, 0.72, 0.15] : [0.55, 0.45, 0.3];
      for (let i = 0; i < 5; i++) this.puffs.push({ x, y: tool === 'gold' ? 0.22 : 0.36, z, vx: (Math.random() - 0.5) * 1.6, vy: 1 + Math.random() * 0.9, vz: (Math.random() - 0.5) * 1.6, g: 5, t: 0, life: 0.5, r: 0.018 + Math.random() * 0.016, rgb: c });
    }

    corpses(dt) {
      const live = new Set();
      for (const k of this.game.corpses) {
        const vis = this.fogAt(k.x, k.y) === 2;
        if (k.building) { const key = `${k.x},${k.y}`; live.add(key); this.wreck(k, this.wrecks.get(key), vis, dt); continue; }
        let f = this.figures.get(k.id); if (!vis) { if (f) f.root.visible = false; continue; }
        if (!f) f = this.figure(k, k.type === 'vesnican' ? k.id % 4 : 0);
        const cart = VV.UNITS[k.type].crew, a = Math.min(1, k.t * 2.6) ** 2, side = k.id % 2 ? 1 : -1; f.root.visible = true; // vagón se převrátí
        f.pose({ act: 'stand', t: 0, time: 9, tool: '', cargo: '', reload: 1, load: k.load, charge: f.charge || 0 }); const horse = VV.UNITS[k.type].mounted || VV.UNITS[k.type].hauler || cart; // kůň padne na bok
        f.root.rotation.set(side * a * (horse ? 1.42 : 0.35), -f.face, horse ? 0 : a * 1.5, 'YXZ'); f.root.position.set(k.x, (cart || VV.UNITS[k.type].huge ? 0.3 : 0.1) * a - Math.max(0, k.t - 6) * 0.16, k.y);
      }
      for (const [key, h] of this.wrecks) if (!live.has(key)) { this.dropHome(h); this.wrecks.delete(key); }
    }
    wreck(k, h, vis, dt) { // dům se zřítí a zůstane hromada trosek
      if (h) { const q = Math.min(1, k.t / 1.5); h.root.visible = vis && q < 1; h.pad.visible = vis; h.root.position.y = -h.model.h * q * q; h.root.rotation.z = Math.sin(k.t * 34) * 0.012 * (1 - q) + q * 0.08; h.root.rotation.x = -q * 0.05; }
      if (!vis) return;
      if (k.t < 1.4 && Math.random() < dt * 60) this.dust(k.x + Math.random() * k.w, 0.2 + Math.random() * 0.6, k.y + Math.random() * k.w, 0.16 + Math.random() * 0.22);
      const st = VV.STYLE[VV.styleOf(this.game.players[k.owner].country, k.building)], r = VV.rng(k.x * 71 + k.y), up = ease((k.t - 0.5) / 0.8), sink = Math.max(0, k.t - 6.2) * 0.32, cols = [st.stone, st.wall, '#6d6352', st.roof];
      for (let i = 0; i < k.w * k.w * 9; i++) {
        const x = 0.15 + r() * (k.w - 0.3), z = 0.15 + r() * (k.w - 0.3), pile = Math.min(x, z, k.w - x, k.w - z) * 0.3, s = 0.1 + r() * 0.16, kind = r(), y = r() * pile * up - sink - (1 - up) * 0.4;
        M.compose(V.set(k.x + x, y, k.y + z), Q.setFromEuler(new T.Euler(r() * 1.2, r() * 6, r() * 1.2)), kind > 0.86 ? S3.set(0.5 + s * 2, 1, 1) : S3.set(s * 1.3, s, s)); if (kind > 0.86) { M.elements[13] += 0.08; this.beamB.add(M); } else this.rubbleB.add(M, C.set(cols[Math.floor(kind * 4.6) % 4]).multiplyScalar(0.8));
      }
    }

    // ---- střely, kouř a prach ----
    shots() {
      for (const s of this.flying) if (!this.game.projectiles.includes(s)) { this.flying.delete(s); this.crater(s.tx, s.ty); }
      for (const s of this.game.projectiles) {
        const now = s.t + this.game.acc / s.dur; // pravidla počítají po krocích 0,05 s, mezi nimi střela letí plynule dál
        if (now < 0) continue; // kámen je ještě v praku
        const stone = s.shot === 'stone', arrow = s.shot === 'arrow', y0 = s.z / VV.RISE, y1 = s.tz / VV.RISE, len = Math.hypot(s.tx - s.x, s.ty - s.y), ball = s.shot === 'ball', arc = arrow ? Math.min(1, len * 0.12) : ball ? len * 0.05 : stone ? 0.8 + len * 0.28 : 0;
        const at = (t, v) => v.set(s.x + (s.tx - s.x) * t, y0 + (y1 - y0) * t + (stone ? 4 * t * (1 - t) : Math.sin(t * Math.PI)) * arc, s.y + (s.ty - s.y) * t), dx = (s.tx - s.x) / (len || 1), dz = (s.ty - s.y) / (len || 1);
        if (!this.shotsSeen.has(s)) { // výšleh a kouř z ručnice
          this.shotsSeen.add(s);
          if (ball && this.fogAt(s.x, s.y) === 2) this.blast(s.x + dx * 0.78, 0.46, s.y + dz * 0.78, dx, dz);
          else if (!arrow && !stone && this.fogAt(s.x, s.y) === 2) { this.fires.push({ x: s.x + dx * 0.62, y: 0.56, z: s.y + dz * 0.62, t: 0 }); for (let i = 0; i < 7; i++) this.puffs.push({ x: s.x + dx * (0.6 + i * 0.06), y: 0.56, z: s.y + dz * (0.6 + i * 0.06), vx: dx * 0.5 + (Math.random() - 0.5) * 0.3, vy: 0.12 + Math.random() * 0.2, vz: dz * 0.5 + (Math.random() - 0.5) * 0.3, t: 0, life: 1.3, r: 0.045 + Math.random() * 0.04, c: 0.72 }); }
        }
        if (this.fogAt(s.x, s.y) !== 2 && this.fogAt(s.tx, s.ty) !== 2) continue;
        const t = Math.min(1, now), a = at(t, new T.Vector3()), b = at(Math.min(1.02, t + 0.02), new T.Vector3()).sub(a); if (b.lengthSq() < 1e-9) b.set(dx, 0, dz);
        if (stone) { this.flying.add(s); this.stoneB.add(M.compose(a, Q.setFromAxisAngle(V2.set(-dz, 0.3, dx).normalize(), -now * s.dur * 5), S3.set(1.15, 1.15, 1.15))); continue; }
        M.compose(a, Q.setFromUnitVectors(V2.set(0, 0, 1), b.normalize()), S3.set(1, 1, 1)); (arrow ? this.arrowB : ball ? this.ballB : this.bulletB).add(M);
        if (ball && s.t > 0.88 && !this.landed.has(s)) { this.landed.add(s); for (let i = 0; i < 12; i++) this.dust(s.tx + (Math.random() - 0.5) * 0.5, y1 * Math.random(), s.ty + (Math.random() - 0.5) * 0.5, 0.1 + Math.random() * 0.14); }
      }
    }
    // Dopad kamene z trebuchetu: prstenec prachu po zemi, sloup nahoru, odletující hlína a kráter
    crater(x, y) {
      if (this.fogAt(x, y) !== 2) return;
      const g = this.game, i0 = Math.floor(y) * N + Math.floor(x), b = g.byId.get(g.occ[i0]), roof = b && b.kind === 'building' ? 0.7 : 0, rnd = (a, z) => a + Math.random() * (z - a);
      for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2 + rnd(-0.12, 0.12), v = rnd(2.4, 4.2); this.clouds.push({ x, y: 0.1, z: y, vx: Math.cos(a) * v, vy: rnd(0.1, 0.4), vz: Math.sin(a) * v, drag: 3.2, t: 0, life: rnd(1, 1.9), r0: 0.12, r1: rnd(0.34, 0.52), a: 0.5, c: rnd(0.85, 1.15) }); }
      for (let i = 0; i < 12; i++) this.clouds.push({ x: x + rnd(-0.15, 0.15), y: roof + 0.15, z: y + rnd(-0.15, 0.15), vx: rnd(-0.5, 0.5), vy: rnd(0.8, 3.4), vz: rnd(-0.5, 0.5), drag: 2.4, t: 0, life: rnd(1.3, 2.4), r0: 0.16, r1: rnd(0.4, 0.62), a: 0.6, c: rnd(0.8, 1.1) });
      for (let i = 0; i < 22; i++) { const a = Math.random() * 6.283, v = rnd(0.6, 2.6); this.puffs.push({ x, y: roof + 0.08, z: y, vx: Math.cos(a) * v, vy: rnd(1.8, 4.2), vz: Math.sin(a) * v, g: 8, t: 0, life: rnd(0.7, 1.2), r: rnd(0.02, 0.055), rgb: i % 3 ? [0.2, 0.13, 0.07] : [0.4, 0.37, 0.31] }); }
      if (!roof && !g.map.water[i0]) this.craters.push({ x, y, t: 0, ry: Math.random() * 6.283 });
    }
    smoke(dt) {
      for (const p of this.clouds) {
        p.t += dt; const q = p.t / p.life; if (q >= 1) continue;
        const slow = Math.exp(-p.drag * dt); p.vx *= slow; p.vy *= slow; p.vz *= slow; p.x += p.vx * dt; p.y += (p.vy + 0.12) * dt; p.z += p.vz * dt;
        const s = p.r0 + (p.r1 - p.r0) * (1 - (1 - q) ** 3); this.smokeB.add(place(p.x, p.y + s * 0.3, p.z, p.c * 90, s, s * 0.8, s), C.setRGB(p.a * Math.min(1, q * 14) * (1 - q) ** 1.4, p.c, 1));
      }
      this.clouds = this.clouds.filter((p) => p.t < p.life);
      for (const c of this.craters) {
        c.t += dt; if (this.game.occ[Math.floor(c.y) * N + Math.floor(c.x)]) c.t = 99; // někdo tu staví
        const k = 1 - ease((c.t - 16) / 4); if (k <= 0 || !this.fogAt(c.x, c.y)) continue;
        this.craterB.add(place(c.x, 0, c.y, c.ry, k)); this.stoneB.add(place(c.x, 0.03 * k, c.y, c.ry, k));
        for (let i = 0; i < 5; i++) { const a = c.ry + i * 1.4, r = 0.3 + ((i * 0.37) % 1) * 0.28; this.stoneB.add(place(c.x + Math.cos(a) * r, 0.01, c.y + Math.sin(a) * r, a * 3, k * (0.22 + ((i * 0.61) % 1) * 0.25))); }
      }
      this.craters = this.craters.filter((c) => c.t < 20);
    }
    // Kurzor na zemi, kterým se míří trebuchetem
    target(a) {
      if (!a) return;
      const color = a.ok ? '#ffb02e' : '#ff4a3a', turn = this.time * 0.6, dash = (r, n, w) => { for (let i = 0; i < n; i++) { const q = (i / n) * Math.PI * 2 + turn; this.aimDash.add(place(a.x + Math.cos(q) * r, 0.05, a.y + Math.sin(q) * r, -q - Math.PI / 2, w, 1, 1.5), C.set(color)); } };
      if (a.ok) { const r = Math.max(0.6, a.spread), n = Math.max(12, Math.round(r * 13)); dash(r, n, 1.6); } // kam všude může kámen dopadnout
      this.aimRing.add(place(a.x, 0.05, a.y, 0, 0.42), C.set(color)); this.aimRing.add(place(a.x, 0.05, a.y, 0, 0.09), C.set(color));
      for (let i = 0; i < 4; i++) { const q = (i * Math.PI) / 2 + Math.PI / 4; this.aimDash.add(place(a.x + Math.cos(q) * 0.5, 0.06, a.y + Math.sin(q) * 0.5, -q, 3, 1, 1.4), C.set(color)); }
    }
    // Výstřel z kanonu: velký plamen a oblak kouře
    blast(x, y, z, dx, dz) {
      for (let i = 0; i < 3; i++) this.fires.push({ x: x + dx * i * 0.13, y: y + 0.04, z: z + dz * i * 0.13, t: -0.03 * i });
      for (let i = 0; i < 22; i++) { const k = Math.random(); this.puffs.push({ x: x + dx * k * 0.4, y: y + (Math.random() - 0.5) * 0.12, z: z + dz * k * 0.4, vx: dx * k * 1.5 + (Math.random() - 0.5) * 0.5, vy: 0.12 + Math.random() * 0.3, vz: dz * k * 1.5 + (Math.random() - 0.5) * 0.5, t: 0, life: 1.5 + Math.random(), r: 0.09 + Math.random() * 0.1, c: 0.62 + Math.random() * 0.16 }); }
    }
    dust(x, y, z, r) { this.puffs.push({ x, y, z, vx: (Math.random() - 0.5) * 0.3, vy: 0.16 + Math.random() * 0.2, vz: (Math.random() - 0.5) * 0.3, t: 0, life: 1 + Math.random() * 0.6, r: r * 0.85, rgb: [0.56, 0.47, 0.32] }); }
    effects(dt) {
      for (const p of this.puffs) {
        p.t += dt; const q = p.t / p.life; if (q >= 1) continue;
        if (p.g) p.vy -= p.g * dt; else { p.vx *= 1 - dt; p.vz *= 1 - dt; }
        p.x += p.vx * dt; p.y = Math.max(0.01, p.y + p.vy * dt); p.z += p.vz * dt;
        const s = p.g ? p.r * (1 - q * 0.6) : p.r * (0.55 + Math.sqrt(q) * 1.3) * (1 - ease((q - 0.55) / 0.45));
        if (p.rgb) C.setRGB(...p.rgb); else C.setRGB(p.c, p.c * 0.97, p.c * 0.93);
        (p.g ? this.chipB : this.puffB).add(place(p.x, p.y, p.z, p.r * 90, s, s * 0.86, s), C);
      }
      this.puffs = this.puffs.filter((p) => p.t < p.life);
      for (const f of this.fires) { f.t += dt; const k = 0.17 * (1 - f.t / 0.1); if (k > 0) this.flameB.add(place(f.x, f.y - 0.08, f.z, f.t * 40, k)); }
      this.fires = this.fires.filter((f) => f.t < 0.1);
    }

    // ---- označení, shromaždiště, umístění stavby ----
    marks(sel, dt) {
      const foe = '#ff5a48'; this.rally.visible = false;
      const line = (x0, z0, x1, z1, color, gap, lift = 0.03) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / gap)), a = -Math.atan2(z1 - z0, x1 - x0); for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; this.dashB.add(place(x0 + (x1 - x0) * k, lift, z0 + (z1 - z0) * k, a, gap < 0.2 ? (len / n) * 6.4 : 1, 1, 1), C.set(color)); } };
      for (const e of sel) {
        if (!this.shown(e)) continue;
        if (e.kind === 'unit') { const p = this.upos(e), color = this.side(e.owner); this.ringB.add(place(p.x, (e.post ? VV.DECK : 0) + 0.03, p.y, 0, e.def.hauler ? 0.56 : e.def.hurl ? 0.85 : e.def.crew ? 0.68 : e.def.huge ? 0.74 : e.def.mounted && !e.post ? 0.44 : 0.29), C.set(color));
          const camp = e.owner === this.me && e.camp && this.game.byId.get(e.camp); if (camp) line(p.x, p.y, camp.x + camp.w / 2, camp.y + camp.w / 2, '#ffe28a', 0.34); // přidělený kemp
          if (e.def.hurl && e.owner === this.me) for (let i = 0, r = e.def.hurl.range, n = 96; i < n; i++) { const a = (i / n) * Math.PI * 2; this.dashB.add(place(p.x + Math.cos(a) * r, 0.04, p.y + Math.sin(a) * r, -a - Math.PI / 2, 2, 1, 1.4), C.set('#ffb02e')); } // dostřel
          if (e.def.cover) for (let i = 0, n = 48, r = e.def.cover.range; i < n; i++) { const a = (i / n) * Math.PI * 2; this.dashB.add(place(p.x + Math.cos(a) * r, 0.04, p.y + Math.sin(a) * r, -a - Math.PI / 2, 1.5, 1, 1.4), C.set(e.owner === this.me ? '#ffd45e' : foe)); } // okruh, ve kterém vagón kryje
          continue;
        }
        const color = e.kind === 'resource' ? '#fff3b0' : this.side(e.owner), a = e.x - 0.04, b = e.y - 0.04, w = e.w + 0.08;
        for (const q of [[a, b, a + w, b], [a + w, b, a + w, b + w], [a + w, b + w, a, b + w], [a, b + w, a, b]]) { const len = w, m = place((q[0] + q[2]) / 2, 0.04, (q[1] + q[3]) / 2, -Math.atan2(q[3] - q[1], q[2] - q[0]), len * 6.25 + 0.25, 1, 1); this.dashB.add(m, C.set(color)); }
        if (e.kind === 'building' && e.rally && e.owner === this.me) { line(e.x + e.w / 2, e.y + e.w / 2, e.rally.x, e.rally.y, '#ffffff', 0.34); this.poleB.add(place(e.rally.x, 0, e.rally.y)); this.rally.visible = true; this.rally.position.set(e.rally.x, 0.74, e.rally.y); this.rally.rotation.y = 0.6; }
      }
      this.markers = this.markers.filter((m) => (m.t += dt) < 0.6);
      for (const m of this.markers) { const k = 1 - m.t / 0.6; this.ringB.add(place(m.x, 0.04, m.y, 0, 0.1 + 0.42 * k), C.set(m.color)); this.ringB.add(place(m.x, 0.04, m.y, 0, 0.05 + 0.2 * k), C.set(m.color)); }
    }
    ghost(gh) {
      this.wallGhost(gh && gh.tiles); if (gh && gh.tiles) gh = null;
      const variant = gh ? this.variant(gh.type, gh.x, gh.y, this.me) : 0, key = gh && gh.type + (variant || '');
      if (this.ghostKey !== key) {
        this.ghostKey = key; if (this.ghostM) { this.scene.remove(this.ghostM); this.ghostM = null; }
        if (key) {
          this.ghostMat = this.ghostMat || VV.patch(new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.68 }), { key: 'plan' }); this.plateMat = this.plateMat || shapes().basic({ transparent: true, opacity: 0.45, depthWrite: false });
          const g = this.ghostM = new T.Group(), p = new T.Mesh(shapes().plate, this.plateMat), w = VV.BUILDINGS[gh.type].size; p.scale.set(w, 1, w); p.position.y = 0.05; g.add(new T.Mesh(VV.buildingModel(gh.type, this.game.players[this.me].country, variant).geo, this.ghostMat), p); this.scene.add(g);
        }
      }
      if (!gh) return;
      this.ghostM.position.set(gh.x, 0, gh.y); this.ghostMat.color.set(gh.ok ? '#d6ffd0' : '#ff8d7c'); this.plateMat.color.set(gh.ok ? '#4fd04f' : '#e23a26');
    }

    // Plán tažených hradeb: zelené díly se postaví, na červené není místo nebo suroviny
    wallGhost(tiles) {
      const key = tiles ? tiles.map((t) => [t.x, t.y, t.ok, t.have]).join() : '';
      if (this.wallKey === key) return;
      this.wallKey = key;
      if (!this.wallG) {
        this.wallG = new T.Group(); this.scene.add(this.wallG);
        const plan = (color) => VV.patch(new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.68, color }), { key: 'plan' }), plate = (color) => shapes().basic({ transparent: true, opacity: 0.45, depthWrite: false, color });
        this.wallMats = [[plan('#ff8d7c'), plate('#e23a26')], [plan('#d6ffd0'), plate('#4fd04f')]];
      }
      this.wallG.clear(); if (!tiles) return;
      const country = this.game.players[this.me].country, extra = new Set(tiles.filter((t) => t.ok).map((t) => t.y * N + t.x));
      for (const t of tiles) {
        if (t.have) continue; // tady už hradba stojí
        const [plan, plate] = this.wallMats[t.ok ? 1 : 0], p = new T.Mesh(shapes().plate, plate); p.position.set(t.x, 0.05, t.y); this.wallG.add(p);
        if (t.ok) { const m = new T.Mesh(VV.buildingModel('wall', country, this.variant('wall', t.x, t.y, this.me, extra)).geo, plan); m.position.set(t.x, 0, t.y); this.wallG.add(m); }
      }
    }

    // Ukazatele zdraví jsou součást ovládání, kreslí se na samostatné plátno nad scénou.
    healthBars(sel) {
      const g = this.b, z = this.cam.zoom, game = this.game, selected = new Set(sel);
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.w, this.h);
      const bar = (x, y, w, f, owner) => { g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 5.5); g.fillStyle = owner === this.me ? (f > 0.5 ? '#58c83c' : f > 0.25 ? '#e6b52c' : '#e0452c') : game.players[owner].neutral ? '#dcc27a' : '#e0452c'; g.fillRect(x - w / 2, y, w * Math.max(0, f), 3.5); };
      for (const e of [...game.units, ...game.buildings]) {
        if (!(selected.has(e) || (e.def.converts && e.charge && e.owner === this.me) || (e.hitT !== undefined && game.time - e.hitT < 3)) || !this.shown(e)) continue;
        if (e.kind === 'unit') { const p = this.upos(e), [x, y] = this.toScreen(p.x, p.y);
          if (e.def.hurl && e.owner === this.me) { const w = 20 * Math.max(0.8, z), top = y - 92 * z + 7; g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(x - w / 2 - 1, top - 1, w + 2, 5.5); g.fillStyle = '#ffb02e'; g.fillRect(x - w / 2, top, w * e.charge, 3.5); } // nabití
          if (e.def.converts && e.charge) { const w = 20 * Math.max(0.8, z), top = y - 52 * z - 7; g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(x - w / 2 - 1, top - 1, w + 2, 5.5); g.fillStyle = '#ffd45e'; g.fillRect(x - w / 2, top, w * e.charge, 3.5); } // přesvědčování
          bar(x, y - (this.cart(e) ? 45 : e.post ? 45 + VV.DECK * VV.RISE : e.def.hurl ? 92 : e.def.huge ? 96 : e.def.mounted || e.def.crew ? 58 : 45) * z, 20 * Math.max(0.8, z), e.hp / e.maxHp, e.owner); } else { const [x, y] = this.toScreen(e.x + e.w / 2, e.y + e.w / 2), h = VV.buildingModel(e.type, game.players[e.owner].country, this.look(e)).h; bar(x, Math.max(48, y - (1 + (h * (e.def.post ? 1 : 0.72) - 1) * e.progress) * VV.RISE * z), (24 + e.w * 14) * z, e.hp / e.maxHp, e.owner); }
      }
    }

    fog(dt) {
      const f = this.game.players[this.me].fog, d = this.fogT.image.data, k = Math.min(1, dt * 5), W = N + 2;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * N + i, t = f[q] === 2 ? 0 : f[q] ? 0.42 : 1; this.fogA[q] += (t - this.fogA[q]) * k; d[((j + 1) * W + i + 1) * 4] = this.fogA[q] * 255; }
      this.fogT.needsUpdate = true;
    }

    minimap(c) {
      const g = c.getContext('2d'), W = c.width, H = c.height, k = W / GROUND_W, f = this.game.players[this.me].fog, iso = (q, s = 1) => q.transform(HW * k * s, HH * k * s, -HW * k * s, HH * k * s, N * HW * k, 0);
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
      if (!this.miniC) { this.miniC = VV.canvas(W, H); const m = this.miniC.getContext('2d'); m.imageSmoothingQuality = 'high'; iso(m, N / this.terrain.mini.width); m.drawImage(this.terrain.mini, 0, 0); }
      g.drawImage(this.miniC, 0, 0);
      const dot = (x, y, s, color) => { g.fillStyle = color; g.fillRect((x - y + N) * HW * k - s / 2, (x + y) * HH * k - s / 2, s, s); };
      const u = W / 220;
      for (const r of this.game.resources) if (f[r.y * N + r.x]) dot(r.x + 0.5, r.y + 0.5, 2.4 * u, { wood: '#26471f', gold: '#ffd83a', food: '#d13a62' }[r.res]);
      const d = this.fogImg.data; for (let i = 0; i < f.length; i++) { d[i * 4] = 7; d[i * 4 + 1] = 6; d[i * 4 + 2] = 4; d[i * 4 + 3] = this.fogA[i] * 255; } this.fogG.putImageData(this.fogImg, 1, 1);
      g.save(); iso(g); g.drawImage(this.fogC, -1, -1); g.restore();
      for (const b of this.game.buildings) if (this.shown(b)) dot(b.x + b.w / 2, b.y + b.w / 2, (2.5 + b.w * 1.2) * u, VV.COUNTRIES[this.game.players[b.owner].country].light);
      for (const e of this.game.units) if (this.shown(e)) dot(e.x, e.y, 2.8 * u, VV.COUNTRIES[this.game.players[e.owner].country].light);
      const [x0, y0] = this.toWorldPx(0, 0), [x1, y1] = this.toWorldPx(this.w, this.h);
      g.strokeStyle = '#fff'; g.lineWidth = 1.2 * u; g.strokeRect((x0 + GROUND_W / 2) * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k);
    }
    miniToTile(fx, fy) { const wx = (fx - 0.5) * GROUND_W, wy = fy * GROUND_H; return { x: (wx / HW + wy / HH) / 2, y: (wy / HH - wx / HW) / 2 }; }
  }
  VV.Renderer = Renderer;
  VV.graphics = () => ({ level, info: gl && gl.info.render });
})(globalThis.VV = globalThis.VV || {});
