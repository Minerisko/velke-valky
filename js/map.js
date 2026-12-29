// Mapa: generování terénu a surovin, hledání cesty (A*).
(function (VV) {
  'use strict';
  const N = VV.MAP_SIZE;

  VV.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  function hash(x, y, s) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function noise(x, y, s) {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    let u = x - x0, v = y - y0;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const a = hash(x0, y0, s), b = hash(x0 + 1, y0, s);
    const c = hash(x0, y0 + 1, s), d = hash(x0 + 1, y0 + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  VV.fbm = (x, y, s) => noise(x, y, s) * 0.6 + noise(x * 2.1, y * 2.1, s + 7) * 0.28 + noise(x * 4.3, y * 4.3, s + 13) * 0.12;

  // Levý horní roh městských center; druhý hráč je zrcadlově naproti.
  const NEAR = Math.round(N / 6), AWAY = N - NEAR - 4;
  VV.STARTS = [{ x: NEAR, y: AWAY }, { x: AWAY, y: NEAR }];
  const startDist = (x, y) => Math.min(...VV.STARTS.map((s) => Math.hypot(x - s.x - 2, y - s.y - 2)));

  // Hladina vody v libovolném bodě; kreslení i průchodnost používají stejnou funkci.
  VV.waterLevel = function (x, y, seed) {
    const near = Math.max(0, 1 - Math.max(0, startDist(x, y) - 11) / 6);
    return 0.31 - VV.fbm(x / 11, y / 11, seed + 100) - near * 0.4;
  };

  function generate(seed) {
    const water = new Uint8Array(N * N);
    const taken = new Uint8Array(N * N);
    const res = [];
    const rnd = VV.rng(seed);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (VV.waterLevel(x + 0.5, y + 0.5, seed) > 0) water[y * N + x] = 1;
    }
    for (const s of VV.STARTS) for (let y = -2; y < 6; y++) for (let x = -2; x < 6; x++) taken[(s.y + y) * N + s.x + x] = 1;

    const put = (type, x, y) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1) return false;
      const i = y * N + x;
      if (water[i] || taken[i]) return false;
      taken[i] = 1;
      res.push({ type, x, y, variant: Math.floor(rnd() * 6) });
      return true;
    };
    const patch = (type, cx, cy, count) => {
      let done = 0;
      for (let t = 0; t < 60 && done < count; t++) {
        const a = rnd() * 6.283, r = Math.sqrt(rnd()) * (0.7 + Math.sqrt(count) * 0.62);
        if (put(type, cx + Math.cos(a) * r, cy + Math.sin(a) * r)) done++;
      }
    };

    // Startovní suroviny: stejné rozložení pro oba hráče, jen zrcadlené.
    const base = rnd() * 6.283;
    const layout = [['food', 6.5, 0, 6], ['gold', 7.5, 1.7, 5], ['wood', 7.5, 3.3, 22], ['wood', 9, 4.9, 22]];
    VV.STARTS.forEach((s, p) => {
      for (const [type, dist, ang, count] of layout) {
        const dx = Math.cos(base + ang) * dist, dy = Math.sin(base + ang) * dist;
        patch(type, s.x + 1.5 + (p ? dy : dx), s.y + 1.5 + (p ? dx : dy), count);
      }
    });
    // Volná krajina: ložiska a lesy. Ložisek přibývá s plochou mapy.
    for (let i = 0; i < Math.round((N * N) / 324); i++) {
      const x = 5 + rnd() * (N - 10), y = 5 + rnd() * (N - 10);
      if (startDist(x, y) > 14) patch(i % 2 ? 'gold' : 'food', x, y, 5);
    }
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      if (startDist(x, y) < 12) continue;
      const f = VV.fbm(x / 8, y / 8, seed + 300);
      if (f > 0.585 ? rnd() < 0.86 : rnd() < 0.012) put('wood', x, y);
    }
    return { seed, size: N, water, res };
  }

  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  const gCost = new Float32Array(N * N), from = new Int32Array(N * N), mark = new Uint32Array(N * N), closed = new Uint32Array(N * N);
  let stamp = 0;

  VV.rectDist = function (px, py, r) {
    const dx = Math.max(r.x - px, 0, px - r.x - r.w), dy = Math.max(r.y - py, 0, py - r.y - r.w);
    return Math.hypot(dx, dy);
  };

  // Průchodnost políčka: 0 volno, SOLID neprůchozí (voda, budova, zlato, keř), FOREST strom, kolem kterého se dá pomalu projít.
  // BREACH je nepřátelská budova, když se hledá, kudy se probourat: projít se dá, ale draho.
  const SOLID = VV.SOLID = 1, FOREST = VV.FOREST = 2, BREACH = VV.BREACH = 3;
  // Kmeny stojí uprostřed políček, proto se lesem chodí po jejich rozích.
  const spotIn = (blocked, i) => { const o = blocked[i] === FOREST ? 0.08 : 0.5; return { x: (i % N) + o, y: ((i / N) | 0) + o }; };
  VV.hitsTrunk = (x, y) => Math.hypot(x - Math.floor(x) - 0.5, y - Math.floor(y) - 0.5) < 0.3;

  // Najde cestu z (sx,sy) k obdélníku r tak, aby byl konec nejvýš `reach` od něj.
  // Když se tam dojít nedá, vrátí cestu na nejbližší dosažitelné místo. forest = rychlost mezi stromy proti volné zemi.
  VV.findPath = function (blocked, sx, sy, r, reach, forest = VV.FOREST_SPEED) {
    const SLOW = 1 / forest, COST = [1, 1, SLOW, 13];
    stamp++;
    const start = Math.floor(sy) * N + Math.floor(sx);
    const heap = [], fs = [];
    const push = (i, f) => {
      let k = heap.length; heap.push(i); fs.push(f);
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (fs[p] <= f) break;
        heap[k] = heap[p]; fs[k] = fs[p]; k = p;
      }
      heap[k] = i; fs[k] = f;
    };
    const pop = () => {
      const top = heap[0], i = heap.pop(), f = fs.pop(), len = heap.length;
      if (len) {
        let k = 0;
        for (;;) {
          let c = 2 * k + 1;
          if (c >= len) break;
          if (c + 1 < len && fs[c + 1] < fs[c]) c++;
          if (fs[c] >= f) break;
          heap[k] = heap[c]; fs[k] = fs[c]; k = c;
        }
        heap[k] = i; fs[k] = f;
      }
      return top;
    };
    const h = (i) => { const p = spotIn(blocked, i); return Math.max(0, VV.rectDist(p.x, p.y, r) - reach); };
    gCost[start] = 0; from[start] = -1; mark[start] = stamp;
    push(start, h(start));
    let best = start, bestH = Infinity, reached = false;
    while (heap.length) {
      const i = pop();
      if (closed[i] === stamp) continue;
      closed[i] = stamp;
      const x = i % N, y = (i / N) | 0, d = h(i), wood = blocked[i] === FOREST;
      if (d < bestH) { bestH = d; best = i; }
      if (d <= 0.001 && blocked[i] !== SOLID) { best = i; reached = true; break; }
      for (const [dx, dy, c] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const j = ny * N + nx;
        if (blocked[j] === SOLID || closed[j] === stamp) continue;
        const wood2 = blocked[j] === FOREST;
        if (dx && dy && (wood || wood2 || blocked[y * N + nx] || blocked[ny * N + x])) continue;
        const g = gCost[i] + c * (COST[blocked[i]] + COST[blocked[j]]) / 2;
        if (mark[j] === stamp && g >= gCost[j]) continue;
        mark[j] = stamp; gCost[j] = g; from[j] = i;
        push(j, g + h(j));
      }
    }
    const tiles = [];
    for (let i = best; i !== -1 && i !== start; i = from[i]) tiles.push({ ...spotIn(blocked, i), g: gCost[i] });
    tiles.reverse();
    // Narovnání cesty: přeskočí body, mezi kterými je volná přímka. Lesem jen tehdy, když to není pomalejší.
    const path = [];
    let cur = { x: sx, y: sy, g: 0 }, k = 0;
    while (k < tiles.length) {
      let n = k;
      while (n + 1 < tiles.length && n - k < 24 && clearLine(blocked, cur, tiles[n + 1], tiles[n + 1].g - cur.g, SLOW)) n++;
      path.push({ x: tiles[n].x, y: tiles[n].y }); cur = tiles[n]; k = n + 1;
    }
    return { path, reached };
  };

  function clearLine(blocked, a, b, budget, SLOW) {
    const d = Math.hypot(b.x - a.x, b.y - a.y), steps = Math.ceil(d * 5);
    if (!d) return true;
    const ox = (-(b.y - a.y) / d) * 0.28, oy = ((b.x - a.x) / d) * 0.28;
    let wood = 0;
    for (let i = 1; i <= steps; i++) {
      const x = a.x + ((b.x - a.x) * i) / steps, y = a.y + ((b.y - a.y) * i) / steps;
      if (blocked[Math.floor(y + oy) * N + Math.floor(x + ox)] === SOLID || blocked[Math.floor(y - oy) * N + Math.floor(x - ox)] === SOLID) return false;
      if (blocked[Math.floor(y) * N + Math.floor(x)] === BREACH) return false;
      if (blocked[Math.floor(y) * N + Math.floor(x)] === FOREST) { if (VV.hitsTrunk(x, y)) return false; wood++; }
    }
    return !wood || d * (1 + (wood / steps) * (SLOW - 1)) <= budget + 0.01;
  }

  // Políčka na čáře mezi dvěma body; šikmo jdou přes roh, tím se projít nedá.
  VV.lineTiles = function (x0, y0, x1, y1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), out = [];
    for (let i = 0; i <= n; i++) out.push({ x: Math.round(x0 + ((x1 - x0) * i) / (n || 1)), y: Math.round(y0 + ((y1 - y0) * i) / (n || 1)) });
    return out;
  };

  VV.createMap = function (seed) {
    for (let t = 0; ; t++) {
      const map = generate(seed + t * 1009);
      const blocked = Uint8Array.from(map.water);
      for (const r of map.res) blocked[r.y * N + r.x] = 1;
      const [a, b] = VV.STARTS;
      const counts = VV.STARTS.map((s) => ['food', 'gold', 'wood'].map((type) =>
        map.res.filter((r) => r.type === type && Math.hypot(r.x - s.x - 1.5, r.y - s.y - 1.5) < 14).length));
      const rich = counts.every((c) => c[0] >= 5 && c[1] >= 4 && c[2] >= 25);
      if (rich && VV.findPath(blocked, a.x + 5.5, a.y + 1.5, { x: b.x, y: b.y, w: 4 }, 1).reached) return map;
      if (t > 200) throw new Error('Nepodařilo se vytvořit mapu');
    }
  };
})(globalThis.VV = globalThis.VV || {});
