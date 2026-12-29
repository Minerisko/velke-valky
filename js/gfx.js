// Základ 3D grafiky: světlo, společné materiály a stavebnice tvarů, ze které se skládají modely.
// Souřadnice: 1 = strana políčka, osa x a z leží na zemi (z = y ze simulace), osa y míří vzhůru.
(function (VV) {
  'use strict';
  const T = THREE;
  // Pohled shora: políčko má na obrazovce 64 x 32 bodů, stejně jako v Age of Empires 2.
  VV.HW = 32; VV.HH = 16;
  VV.UNIT = VV.HW * Math.SQRT2;                // bodů obrazovky na jednotku délky
  VV.RISE = VV.UNIT * Math.cos(Math.PI / 6);   // bodů obrazovky na jednotku výšky
  VV.VIEW = new T.Vector3(Math.cos(Math.PI / 6) / Math.SQRT2, 0.5, Math.cos(Math.PI / 6) / Math.SQRT2); // směr ke kameře
  VV.SUN = new T.Vector3(-0.3, 1, 0.8).normalize(); // směr ke slunci

  // ---- šum pro povrchy ----
  function noiseTexture() {
    const S = 256, d = new Uint8Array(S * S * 4), rnd = VV.rng(77), grids = {};
    const val = (n, x, y) => { // hodnotový šum, který na sebe na okrajích navazuje
      const g = grids[n] || (grids[n] = Float32Array.from({ length: n * n }, rnd));
      const fx = (x / S) * n, fy = (y / S) * n, i = Math.floor(fx), j = Math.floor(fy);
      let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const at = (a, b) => g[((b + n) % n) * n + ((a + n) % n)];
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
    const h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] = val(8, x, y) * 0.5 + val(16, x, y) * 0.28 + val(32, x, y) * 0.14 + val(64, x, y) * 0.08;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, k = i * 4;
      d[k] = h[i] * 255;
      d[k + 1] = (val(64, x, y) * 0.45 + val(128, x, y) * 0.55) * 255;
      d[k + 2] = 128 + (h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)]) * 1400;
      d[k + 3] = 128 + (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * 1400;
    }
    const t = new T.DataTexture(d, S, S, T.RGBAFormat);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  }

  // Hodnoty společné pro všechny materiály. Mlha války se počítá přímo na modelech.
  const N = VV.MAP_SIZE;
  const clear = new T.DataTexture(new Uint8Array(4), 1, 1, T.RGBAFormat); clear.needsUpdate = true;
  const U = VV.U = { uTime: { value: 0 }, uFog: { value: clear }, uFogOn: { value: 0 }, uNoise: { value: noiseTexture() } };

  const FOG = `
    if (uFogOn > 0.5) {
      vec2 fu = (vWP.xz + 1.0) / ${(N + 2).toFixed(1)}; float fe = 0.55 / ${(N + 2).toFixed(1)};
      float fogA = 0.25 * (texture2D(uFog, fu + vec2(fe, fe)).r + texture2D(uFog, fu + vec2(-fe, fe)).r + texture2D(uFog, fu + vec2(fe, -fe)).r + texture2D(uFog, fu - vec2(fe, fe)).r);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.027, 0.023, 0.016), smoothstep(0.0, 1.0, fogA));
    }`;
  // Stavba po kusech: každý díl má čas příchodu a odchodu a přiletí shora na své místo.
  const BUILD_V = `
    { float bk = clamp((uBuild - aLife.x) * 28.0, 0.0, 1.0), be = clamp((aLife.y - uBuild) * 40.0, 0.0, 1.0);
      float bs = bk * bk * (3.0 - 2.0 * bk) * be;
      transformed = aPivot + (transformed - aPivot) * bs + vec3(0.0, (1.0 - bk) * 0.45, 0.0); }`;
  const SWAY_V = `
    { vec3 at = vec3(0.0);
      #ifdef USE_INSTANCING
        at = instanceMatrix[3].xyz;
      #endif
      float sw = max(0.0, transformed.y); sw *= sw;
      transformed.x += sw * uSway * (sin(uTime * 1.3 + at.x * 0.6 + at.z * 0.4) + 0.4 * sin(uTime * 3.1 + at.x * 2.0 + transformed.z * 4.0));
      transformed.z += sw * uSway * 0.7 * sin(uTime * 1.1 + at.z * 0.7); }`;
  const CLOTH_V = `
    { float w = clamp(position.x * 1.6, 0.0, 1.0);
      transformed.z += sin(uTime * 5.2 - position.x * 11.0 + modelMatrix[3][0] * 3.0) * 0.055 * w;
      transformed.y += sin(uTime * 3.7 - position.x * 7.0) * 0.02 * w - position.x * position.x * 0.12; }`;

  // Doplní materiál knihovny three o herní efekty.
  function patch(m, o = {}) {
    const own = m.userData.u = { uBuild: { value: 1 }, uSway: { value: o.sway || 0 } };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U, own, o.uniforms);
      const pars = 'uniform float uTime; uniform float uBuild; uniform float uSway;';
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${pars} attribute float aShine; varying float vShine; varying vec3 vWP; varying vec3 vOP; varying vec3 vON;${o.build ? ' attribute vec2 aLife; attribute vec3 aPivot;' : ''}\n${o.vPars || ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n vShine = aShine; vOP = position; vON = normal;${o.build ? BUILD_V : ''}${o.sway ? SWAY_V : ''}${o.cloth ? CLOTH_V : ''}${o.vertex || ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 q = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            q = instanceMatrix * q;
          #endif
          vWP = (modelMatrix * q).xyz; }`);
      if (o.depth) return;
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uTime; uniform sampler2D uFog; uniform float uFogOn; uniform sampler2D uNoise; varying float vShine; varying vec3 vWP; varying vec3 vOP; varying vec3 vON;\n${o.fPars || ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${o.grain ? `
          { vec3 an = abs(vON); vec3 q = vOP * ${o.grain.toFixed(2)};
            vec2 g = texture2D(uNoise, q.xy).rg * an.z + texture2D(uNoise, q.zy).rg * an.x + texture2D(uNoise, q.xz).rg * an.y;
            g /= (an.x + an.y + an.z); diffuseColor.rgb *= 0.72 + 0.34 * g.r + 0.24 * g.g; }` : ''}${o.color || ''}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normal || ''}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${o.basic ? '' : `
          #if NUM_DIR_LIGHTS > 0
            { vec3 hv = normalize(directLight.direction + geometryViewDir); float sp = pow(max(dot(normal, hv), 0.0), 42.0);
              float sky = smoothstep(-0.2, 1.0, (vec4(normal, 0.0) * viewMatrix).y);
              totalEmissiveRadiance += vShine * (directLight.color * sp * 0.8 + diffuseColor.rgb * vec3(0.75, 0.85, 1.0) * sky * 0.35);
              ${o.rim ? 'totalEmissiveRadiance += diffuseColor.rgb * pow(1.0 - max(dot(normal, geometryViewDir), 0.0), 2.5) * 0.9;' : ''} }
          #endif`}\n${o.light || ''}`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${FOG}`);
    };
    const key = JSON.stringify([m.type, o.sway ? 1 : 0, o.build, o.cloth, o.grain, o.rim, o.key]);
    m.customProgramCacheKey = () => key;
    return m;
  }
  VV.patch = patch;
  const lambert = (o, p = {}) => patch(new T.MeshLambertMaterial({ vertexColors: true, ...p }), o);

  VV.MAT = {
    solid: lambert({ grain: 0.55 }),
    // listy jsou vidět z obou stran, ale osvětlené mají být stejně
    leaf: lambert({ sway: 0.012, normal: 'normal *= faceDirection;', key: 'leaf' }, { side: T.DoubleSide }),
    grass: lambert({ sway: 0.9, normal: 'normal *= faceDirection;', key: 'grass' }, { side: T.DoubleSide }),
    man: lambert({ rim: true }),
    cloth: lambert({ cloth: true }, { side: T.DoubleSide }),
    glow: patch(new T.MeshBasicMaterial({ vertexColors: true }), { basic: true, key: 'glow' }),
    puff: lambert({ key: 'puff', light: 'diffuseColor.a *= smoothstep(0.1, 1.0, normal.z);' }, { transparent: true, opacity: 0.7, depthWrite: false }),
    // prach po dopadu kamene: červená složka barvy kusu je jeho průhlednost, zelená světlost
    smoke: lambert({ key: 'smoke', color: 'float puffA = vColor.r; diffuseColor.rgb = vec3(0.5, 0.41, 0.28) * vColor.g;', light: 'diffuseColor.a *= puffA * smoothstep(0.0, 0.95, normal.z) * (0.35 + 0.95 * texture2D(uNoise, vOP.xy * 0.3 + vWP.xz * 0.05).r);' }, { transparent: true, depthWrite: false }),
    dirt: lambert({ grain: 0.4 }, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
  };
  // Materiál jedné stavby: postup se nastavuje přes `progress`.
  VV.buildMaterial = function () {
    const m = lambert({ build: true, grain: 0.55 }), d = patch(new T.MeshDepthMaterial(), { build: true, depth: true });
    return { m, d, set progress(v) { m.userData.u.uBuild.value = d.userData.u.uBuild.value = v; } };
  };
  VV.clothDepth = patch(new T.MeshDepthMaterial(), { cloth: true, depth: true });

  // Slunce s měkkými stíny a světlo oblohy
  VV.lights = function (scene, size) {
    const sun = new T.DirectionalLight('#ffedd0', 3.3), sky = new T.HemisphereLight('#dfe8f5', '#a89f78', 2.1);
    sun.castShadow = true; sun.shadow.mapSize.set(size, size); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; sun.shadow.radius = 2.2;
    sun.shadow.intensity = 0.86;
    scene.add(sun, sun.target, sky);
    return sun;
  };
  VV.makeRenderer = function (canvas, alpha) {
    const r = new T.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
    r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1.02;
    return r;
  };

  // ---- stavebnice tvarů ----
  const colors = new Map();
  const rgb = (c) => {
    if (Array.isArray(c)) return c;
    let v = colors.get(c); if (!v) { const k = new T.Color(c); colors.set(c, (v = [k.r, k.g, k.b])); }
    return v;
  };
  // Smíchá dvě barvy; k = podíl druhé.
  VV.blend = (a, b, k) => { const p = rgb(a), q = rgb(b); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]; };
  const flat = new Map();
  const cached = (key, make) => { let g = flat.get(key); if (!g) { g = make(); g = g.index ? g.toNonIndexed() : g; flat.set(key, g); } return g; };

  const M = new T.Matrix4(), M2 = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), SC = new T.Vector3(), Vn = new T.Vector3();
  const FACES = [ // strana, normála, rohy
    ['r', [1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]], ['l', [-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
    ['t', [0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]], ['u', [0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
    ['f', [0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]], ['b', [0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
  ];

  class Geo {
    constructor(seed = 1) {
      this.pos = []; this.nor = []; this.col = []; this.shi = []; this.life = []; this.piv = []; this.bone = [];
      this.rnd = VV.rng(seed); this.stack = [new T.Matrix4()]; this.at = 0;
      this.time = null;   // funkce výška -> [příchod, odchod]; jen pro stavby
      this.group = null;  // společný střed dílu složeného z více tvarů
      this.tint = null;   // úprava barvy podle polohy vrcholu
    }
    get top() { return this.stack[this.stack.length - 1]; }
    // Provede fn v posunuté a natočené soustavě
    in(x, y, z, ry, fn, rx = 0, rz = 0, s = 1) {
      const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), new T.Vector3(s, s, s));
      this.with(m, fn);
    }
    with(m, fn) { this.stack.push(m.clone().premultiply(this.top)); fn(this); this.stack.pop(); }
    // Víc tvarů, které při stavbě přijdou najednou
    piece(x, y, z, fn) { const was = this.group, p = new T.Vector3(x, y, z).applyMatrix4(this.top); this.group = [p.x, p.y, p.z]; fn(this); this.group = was; }
    // Provede fn s jiným časem příchodu dílů
    during(a, b, fn) { const was = this.time; this.time = typeof a === 'function' ? a : () => [a, b]; fn(this); this.time = was; }
    vary(c, j) { const p = rgb(c), k = 1 + (this.rnd() - 0.5) * 2 * j, w = (this.rnd() - 0.5) * j * 0.35; return [p[0] * (k + w), p[1] * k, p[2] * (k - w)]; }

    vertex(x, y, z, nx, ny, nz, c, shine, piv, life) {
      this.pos.push(x, y, z); this.nor.push(nx, ny, nz);
      if (this.tint) { const k = this.tint(x, y, z, nx, ny, nz); this.col.push(c[0] * k, c[1] * k, c[2] * k); } else this.col.push(c[0], c[1], c[2]);
      this.shi.push(shine);
      if (life) { this.piv.push(piv[0], piv[1], piv[2]); this.life.push(life[0], life[1]); }
      this.bone.push(this.at);
    }
    // Vloží hotový tvar s maticí m
    add(g, m, color, o = {}) {
      const w = M2.multiplyMatrices(this.top, m), c = o.j ? this.vary(color, o.j) : rgb(color), p = g.attributes.position.array, n = g.attributes.normal.array;
      const piv = this.group || [w.elements[12], w.elements[13], w.elements[14]], life = this.time && this.time(piv[1]), nm = new T.Matrix3().getNormalMatrix(w);
      for (let i = 0; i < p.length; i += 3) {
        P.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(w); Vn.set(n[i], n[i + 1], n[i + 2]).applyMatrix3(nm).normalize();
        this.vertex(P.x, P.y, P.z, Vn.x, Vn.y, Vn.z, c, o.shine || 0, piv, life);
      }
      return this;
    }
    mat(x, y, z, o, sx = 1, sy = 1, sz = 1) { E.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); return M.compose(P.set(x, y, z), Q.setFromEuler(E), SC.set(sx, sy, sz)); }
    // Kvádr se středem v (x, y, z). Spodní stěna se vynechává, shora není vidět.
    box(x, y, z, sx, sy, sz, color, o = {}) {
      const w = M2.multiplyMatrices(this.top, this.mat(x, y, z, o)), e = w.elements, c = o.j ? this.vary(color, o.j) : rgb(color), skip = o.skip === undefined ? 'u' : o.skip;
      const piv = this.group || [e[12], e[13], e[14]], life = this.time && this.time(piv[1]), hx = sx / 2, hy = sy / 2, hz = sz / 2, tp = o.taper === undefined ? 1 : o.taper;
      for (const [name, n, q] of FACES) {
        if (skip.includes(name)) continue;
        let nx = e[0] * n[0] + e[4] * n[1] + e[8] * n[2], ny = e[1] * n[0] + e[5] * n[1] + e[9] * n[2], nz = e[2] * n[0] + e[6] * n[1] + e[10] * n[2];
        const l = 1 / Math.hypot(nx, ny, nz); nx *= l; ny *= l; nz *= l;
        for (const i of [0, 1, 2, 0, 2, 3]) {
          const k = q[i][1] > 0 ? tp : 1, X = q[i][0] * hx * k, Y = q[i][1] * hy, Z = q[i][2] * hz * k;
          this.vertex(e[0] * X + e[4] * Y + e[8] * Z + e[12], e[1] * X + e[5] * Y + e[9] * Z + e[13], e[2] * X + e[6] * Y + e[10] * Z + e[14], nx, ny, nz, c, o.shine || 0, piv, life);
        }
      }
      return this;
    }
    // Válec nebo kužel, spodek v y
    cyl(x, y, z, r0, r1, h, seg, color, o = {}) {
      const g = cached(`c${(r1 / r0).toFixed(3)}|${seg}|${o.open ? 1 : 0}|${o.flat ? 1 : 0}`, () => { const q = new T.CylinderGeometry(r1 / r0, 1, 1, seg, 1, !!o.open); if (!o.flat) return q; const f = q.toNonIndexed(); f.computeVertexNormals(); return f; });
      E.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); Q.setFromEuler(E); P.set(0, h / 2, 0).applyQuaternion(Q);
      return this.add(g, M.compose(P.add(Vn.set(x, y, z)), Q, SC.set(r0, h, r0 * (o.oval || 1))), color, o);
    }
    ball(x, y, z, rx, ry, rz, color, o = {}) { const s = o.seg || 8; return this.add(cached(`s${s}`, () => new T.SphereGeometry(1, s, Math.max(4, Math.round(s * 0.7)))), this.mat(x, y, z, o, rx, ry, rz), color, o); }
    rock(x, y, z, sx, sy, sz, color, o = {}) { return this.add(cached(`i${o.d || 0}`, () => { const g = new T.IcosahedronGeometry(1, o.d || 0); g.computeVertexNormals(); return g; }), this.mat(x, y, z, o, sx, sy, sz), color, o); }
    ring(x, y, z, r, t, color, o = {}) { const arc = o.arc || Math.PI * 2; return this.add(cached(`t${(t / r).toFixed(3)}|${arc.toFixed(2)}|${o.seg || 14}`, () => new T.TorusGeometry(1, t / r, 5, o.seg || 14, arc)), this.mat(x, y, z, o, r, r, r), color, o); }
    // Tyč mezi dvěma body
    rod(a, b, r, color, o = {}) {
      const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(), seg = o.seg || 5, r1 = o.r1 === undefined ? r : o.r1;
      const g = cached(`c${(r1 / r).toFixed(3)}|${seg}|0|0`, () => new T.CylinderGeometry(r1 / r, 1, 1, seg, 1, false));
      Q.setFromUnitVectors(new T.Vector3(0, 1, 0), d.divideScalar(len));
      return this.add(g, M.compose(P.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), Q, SC.set(r, len, r)), color, o);
    }
    // Deska z obrysu [[x, y], ...] (případně s dírou) v rovině xy, tlustá od z0 do z1
    plate(pts, z0, z1, color, o = {}) {
      const s = new T.Shape(pts.map(([a, b]) => new T.Vector2(a, b)));
      if (o.hole) s.holes.push(new T.Path(o.hole.map(([a, b]) => new T.Vector2(a, b))));
      let cx = 0, cy = 0; for (const q of pts) { cx += q[0] / pts.length; cy += q[1] / pts.length; }
      const g = new T.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false }); g.translate(-cx, -cy, 0);
      return this.add(g.index ? g.toNonIndexed() : g, new T.Matrix4().makeTranslation(cx, cy, z0), color, o);
    }
    // Rotační plocha z profilu [[poloměr, výška], ...], po dílech, s hladkými normálami
    lathe(x, y, z, prof, seg, color, o = {}) {
      const bands = o.bands || 1, step = (prof.length - 1) / bands, wedge = o.wedge || seg;
      const nrm = prof.map((q, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], l = Math.hypot(b[1] - a[1], b[0] - a[0]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
      const w = this.top, put = (i, s, c, piv, life) => {
        const an = (s / seg) * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an);
        P.set(x + ca * prof[i][0], y + prof[i][1], z + sa * prof[i][0]).applyMatrix4(w); Vn.set(ca * nrm[i][0], nrm[i][1], sa * nrm[i][0]).transformDirection(w);
        this.vertex(P.x, P.y, P.z, Vn.x, Vn.y, Vn.z, c, o.shine || 0, piv, life);
      };
      for (let b = 0; b < bands; b++) for (let s0 = 0; s0 < seg; s0 += wedge) {
        const i0 = Math.round(b * step), i1 = Math.round((b + 1) * step), im = Math.floor((i0 + i1) / 2), an = ((s0 + wedge / 2) / seg) * Math.PI * 2;
        P.set(x + (wedge < seg ? Math.cos(an) * prof[im][0] : 0), y + prof[im][1], z + (wedge < seg ? Math.sin(an) * prof[im][0] : 0)).applyMatrix4(w);
        const piv = this.group || [P.x, P.y, P.z], life = this.time && this.time(piv[1]);
        for (let s = s0; s < s0 + wedge; s++) for (let i = i0; i < i1; i++) {
          const c = o.paint ? rgb(o.paint(s, i)) : o.j ? this.vary(color, o.j) : rgb(color);
          for (const [a, k] of [[i, s], [i + 1, s], [i + 1, s + 1], [i, s], [i + 1, s + 1], [i, s + 1]]) put(a, k, c, piv, life);
        }
      }
      return this;
    }
    build() {
      const g = new T.BufferGeometry(), f = (a, n) => new T.BufferAttribute(new Float32Array(a), n);
      g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('aShine', f(this.shi, 1));
      if (this.life.length) { g.setAttribute('aLife', f(this.life, 2)); g.setAttribute('aPivot', f(this.piv, 3)); }
      if (this.skinned) {
        const n = this.bone.length, i = new Uint16Array(n * 4), w = new Float32Array(n * 4);
        for (let k = 0; k < n; k++) { i[k * 4] = this.bone[k]; w[k * 4] = 1; }
        g.setAttribute('skinIndex', new T.BufferAttribute(i, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(w, 4));
      }
      g.computeBoundingSphere(); g.computeBoundingBox();
      return g;
    }
  }
  VV.Geo = Geo;
})(globalThis.VV = globalThis.VV || {});
