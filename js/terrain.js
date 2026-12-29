// Krajina: půda s prohlubněmi pro vodu, hladina, trsy trávy, květiny a kameny.
(function (VV) {
  'use strict';
  const T = THREE, N = VV.MAP_SIZE, Q = 8, M = N * Q;
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const WATER = -0.13;
  const bed = (w) => -0.75 * smooth(-0.02, 0.11, w); // výška dna podle úrovně vody

  // Barevná mapa půdy při pohledu shora; používá ji i minimapa.
  function paint(seed) {
    const d = new Uint8Array(M * M * 4), level = new Uint8Array(M * M * 4);
    const mix = (a, c, t) => { a[0] += (c[0] - a[0]) * t; a[1] += (c[1] - a[1]) * t; a[2] += (c[2] - a[2]) * t; }, clamp = (v, m = 1) => Math.max(0, Math.min(m, v));
    const GRASS = [100, 118, 62], LUSH = [78, 103, 54], DRY = [138, 130, 80], SAND = [202, 180, 126], WET = [140, 126, 88], DEEP = [44, 84, 84], YARD = [158, 136, 92];
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const x = i / Q, y = j / Q, w = VV.waterLevel(x, y, seed), k = (j * M + i) * 4, c = [...GRASS];
      const t = VV.fbm(x / 7, y / 7, seed + 500), f = VV.fbm(x / 8, y / 8, seed + 300);
      mix(c, DRY, clamp((t - 0.55) * 5)); mix(c, LUSH, clamp((f - 0.5) * 8, 0.9));
      if (w > -0.035) mix(c, SAND, clamp((w + 0.035) * 45));
      if (w > 0.004) mix(c, WET, clamp((w - 0.004) * 60)); if (w > 0.03) mix(c, DEEP, clamp((w - 0.03) * 12));
      for (const s of VV.STARTS) { const r = Math.hypot(x - s.x - 2, y - s.y - 2) + (t - 0.5) * 5; if (r < 4.6) mix(c, YARD, Math.min(0.75, (4.6 - r) * 0.6)); }
      d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; level[k] = clamp((w + 0.1) / 0.4) * 255;
    }
    const mini = VV.canvas(M, M), m = mini.getContext('2d'), mi = m.createImageData(M, M); // na minimapě je voda modrá
    for (let k = 0; k < d.length; k += 4) { const w = (level[k] / 255) * 0.4 - 0.1, c = [d[k], d[k + 1], d[k + 2]]; if (w > 0) { c[0] = 74; c[1] = 128; c[2] = 146; mix(c, [34, 82, 112], clamp(w * 13)); } mi.data[k] = c[0]; mi.data[k + 1] = c[1]; mi.data[k + 2] = c[2]; mi.data[k + 3] = 255; }
    return { data: d, level, mini, redraw: () => m.putImageData(mi, 0, 0) };
  }

  // Dlaždice s jemnými stébly, kterou se půda násobí
  let blades = null;
  function bladeTexture() {
    if (blades) return blades;
    const S = 512, c = VV.canvas(S, S), g = c.getContext('2d'), rnd = VV.rng(8);
    g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, S, S); g.lineCap = 'round';
    for (let i = 0; i < 15000; i++) {
      const x = rnd() * S, y = rnd() * S, l = 5 + rnd() * 11, a = -Math.PI * 0.75 + (rnd() - 0.5) * 1.5, v = Math.round(rnd() < 0.5 ? 78 + rnd() * 40 : 136 + rnd() * 52);
      g.strokeStyle = `rgba(${v},${v},${Math.round(v * 0.94)},.5)`; g.lineWidth = 0.8 + rnd() * 1.3;
      for (const dx of x < 20 ? [0, S] : x > S - 20 ? [0, -S] : [0]) for (const dy of y < 20 ? [0, S] : y > S - 20 ? [0, -S] : [0]) { g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); g.stroke(); }
    }
    // Data zůstávají v paměti, takže textura přežije i výpadek grafické karty.
    blades = new T.DataTexture(new Uint8Array(g.getImageData(0, 0, S, S).data.buffer), S, S, T.RGBAFormat); blades.needsUpdate = blades.generateMipmaps = true; blades.magFilter = T.LinearFilter; blades.minFilter = T.LinearMipmapLinearFilter; blades.wrapS = blades.wrapT = T.RepeatWrapping; blades.colorSpace = T.NoColorSpace; blades.anisotropy = 4;
    return blades;
  }

  class Terrain {
    constructor(seed) {
      const p = paint(seed);
      this.mini = p.mini; this.redrawMini = p.redraw; this.group = new T.Group(); this.byTile = new Map(); this.owned = [];
      const macro = new T.DataTexture(p.data, M, M, T.RGBAFormat); macro.magFilter = macro.minFilter = T.LinearFilter; macro.colorSpace = T.SRGBColorSpace; macro.needsUpdate = true;
      const level = new T.DataTexture(p.level, M, M, T.RGBAFormat); level.magFilter = level.minFilter = T.LinearFilter; level.needsUpdate = true;
      const uniforms = { uMacro: { value: macro }, uLevel: { value: level }, uBlades: { value: bladeTexture() } }, dim = N.toFixed(1);
      const fPars = 'uniform sampler2D uMacro; uniform sampler2D uLevel; uniform sampler2D uBlades;';
      const soil = VV.patch(new T.MeshLambertMaterial(), {
        key: 'soil', uniforms, fPars,
        color: `
          vec2 gu = vWP.xz / ${dim}; vec3 base = texture2D(uMacro, gu).rgb; vec4 n1 = texture2D(uNoise, vWP.xz * 0.043), n2 = texture2D(uNoise, vWP.zx * 0.31);
          float green = smoothstep(0.0, 0.05, base.g - base.r), bl = texture2D(uBlades, vWP.xz / 3.1).r * 0.65 + texture2D(uBlades, vWP.zx / 5.3 + 0.37).r * 0.35;
          base *= 0.78 + 0.44 * n1.r; base *= mix(0.8 + 0.4 * n2.g, (bl - 0.5) * 2.6 + 1.0, green * 0.85 + 0.12);
          base = mix(base, base * vec3(1.1, 1.02, 0.82), smoothstep(0.5, 0.72, n1.r) * green * 0.6);
          diffuseColor.rgb = mix(base, vec3(dot(base, vec3(0.35, 0.5, 0.15))), 0.14);`,
        normal: 'normal = normalize(normal + (viewMatrix * vec4((n2.b - 0.5) * 0.30, 0.0, (n2.a - 0.5) * 0.30, 0.0)).xyz);',
      });
      this.owned.push(macro, level, soil);
      this.ground(seed, soil);
      if (p.level.some((v, i) => i % 4 === 0 && v > 64)) this.water(uniforms, fPars, dim);
      this.plants(seed, p);
    }

    ground(seed, soil) {
      const C = Math.round(N / 12), R = 3, cut = (c) => Math.round((N * R * c) / C), h = new Float32Array((N * R + 3) ** 2), L = N * R + 3;
      for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) h[j * L + i] = bed(VV.waterLevel((i - 1) / R, (j - 1) / R, seed));
      const at = (i, j) => h[(j + 1) * L + i + 1];
      for (let cj = 0; cj < C; cj++) for (let ci = 0; ci < C; ci++) {
        const pos = [], nor = [], idx = [], x0 = cut(ci), z0 = cut(cj), n = cut(ci + 1) - x0, m = cut(cj + 1) - z0; // díly nemusí být stejně velké
        for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
          const a = x0 + i, b = z0 + j, dx = (at(a - 1, b) - at(a + 1, b)) * R * 0.5, dz = (at(a, b - 1) - at(a, b + 1)) * R * 0.5, l = Math.hypot(dx, 1, dz);
          pos.push(a / R, at(a, b), b / R); nor.push(dx / l, 1 / l, dz / l);
          if (i < n && j < m) { const q = j * (n + 1) + i; idx.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
        }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(nor), 3)); g.setIndex(idx); g.computeBoundingSphere();
        const tile = new T.Mesh(g, soil); tile.receiveShadow = true; tile.matrixAutoUpdate = false; this.group.add(tile); this.owned.push(g);
      }
    }

    water(uniforms, fPars, dim) {
      const mat = VV.patch(new T.MeshLambertMaterial({ transparent: true, depthWrite: false }), {
        key: 'water', uniforms, fPars,
        color: `
          float lv = texture2D(uLevel, vWP.xz / ${dim}).r * 0.4 - 0.1, deep = smoothstep(0.012, 0.13, lv); if (lv < 0.002) discard;
          vec4 w1 = texture2D(uNoise, vWP.xz * 0.11 + vec2(uTime * 0.011, uTime * 0.007)), w2 = texture2D(uNoise, vWP.zx * 0.23 + vec2(-uTime * 0.015, uTime * 0.012));
          diffuseColor.rgb = mix(vec3(0.10, 0.33, 0.33), vec3(0.022, 0.10, 0.17), deep); diffuseColor.a = mix(0.42, 0.93, smoothstep(0.0, 0.55, deep));
          float edge = 1.0 - smoothstep(0.014, 0.034, lv), wave = sin(lv * 520.0 + uTime * 1.5 + w1.r * 9.0) * 0.5 + 0.5;
          float foam = edge * smoothstep(0.55, 0.95, wave * 0.7 + w2.g * 0.55);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.93, 0.92), foam * 0.75); diffuseColor.a = max(diffuseColor.a, foam * 0.85);`,
        normal: 'normal = normalize((viewMatrix * vec4((w1.b + w2.b - 1.0) * 0.55, 1.0, (w1.a + w2.a - 1.0) * 0.55, 0.0)).xyz);',
        light: `
          #if NUM_DIR_LIGHTS > 0
            { vec3 hw = normalize(directLight.direction + geometryViewDir); float fr = pow(1.0 - max(dot(normal, geometryViewDir), 0.0), 3.0);
              totalEmissiveRadiance += directLight.color * pow(max(dot(normal, hw), 0.0), 90.0) * 0.55 + vec3(0.42, 0.56, 0.68) * fr * 0.55; }
          #endif`,
      });
      const g = new T.PlaneGeometry(N, N); g.rotateX(-Math.PI / 2); g.translate(N / 2, WATER, N / 2);
      const m = new T.Mesh(g, mat); m.receiveShadow = true; this.group.add(m); this.owned.push(g, mat);
    }

    plants(seed, p) {
      const rnd = VV.rng(seed + 5), models = VV.natureModels(), C = Math.round(N / 18), W = N / C, sets = new Map(), mat = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), c = new T.Color();
      const put = (key, geo, m, x, z, s, color) => { let l = sets.get(key); if (!l) sets.set(key, (l = { geo, m, list: [] })); l.list.push([x, z, s, rnd() * 6.28, color]); };
      for (let i = 0; i < N * N * 2.1; i++) {
        const x = rnd() * N, z = rnd() * N, w = VV.waterLevel(x, z, seed), k = (Math.floor(z * Q) * M + Math.floor(x * Q)) * 4, r = p.data[k], g = p.data[k + 1], b = p.data[k + 2], green = g - r, kind = rnd();
        if (w > -0.02) continue;
        const chunk = Math.floor(z / W) * C + Math.floor(x / W);
        if (kind < 0.93) { if (green < 6 && rnd() > 0.25) continue; put('t' + chunk, models.tufts[chunk % 3], VV.MAT.grass, x, z, 0.8 + rnd() * 0.75, c.setRGB(r / 255, g / 255, b / 255, T.SRGBColorSpace).clone()); } else if (kind < 0.965) { if (green > 8) { const f = Math.floor(rnd() * 3); put('f' + f, models.flowers[f], VV.MAT.solid, x, z, 0.9 + rnd() * 0.5); } } else { const f = Math.floor(rnd() * 2); put('p' + f, models.pebbles[f], VV.MAT.solid, x, z, 0.8 + rnd() * 0.9); }
      }
      this.tufts = [];
      for (const [key, { geo, m, list }] of sets) {
        const mesh = new T.InstancedMesh(geo, m, list.length);
        list.forEach(([x, z, s, a, color], i) => {
          mesh.setMatrixAt(i, mat.compose(new T.Vector3(x, 0, z), q.setFromAxisAngle(up, a), new T.Vector3(s, s, s))); if (color) mesh.setColorAt(i, color);
          const t = Math.floor(z) * N + Math.floor(x); let l = this.byTile.get(t); if (!l) this.byTile.set(t, (l = [])); l.push([mesh, i]);
        });
        mesh.receiveShadow = true; mesh.castShadow = key[0] === 'p'; mesh.computeBoundingSphere(); this.group.add(mesh); this.owned.push(mesh);
        if (key[0] === 't') this.tufts.push(mesh);
      }
    }
    // Pod budovou a u surovin tráva nepřekáží
    clear(x0, z0, w) {
      const zero = new T.Matrix4().makeScale(0, 0, 0);
      for (let z = z0; z < z0 + w; z++) for (let x = x0; x < x0 + w; x++) { const t = z * N + x; for (const [mesh, i] of this.byTile.get(t) || []) { mesh.setMatrixAt(i, zero); mesh.instanceMatrix.needsUpdate = true; } this.byTile.delete(t); }
    }
    dispose() { for (const o of this.owned) o.dispose(); }
  }
  VV.Terrain = Terrain;
})(globalThis.VV = globalThis.VV || {});
