// Obrázky budov a jednotek do menu a panelu: vyfotí 3D model do obyčejného plátna.
(function (VV) {
  'use strict';
  const T = THREE, cache = new Map();
  let gl = null, scene, cam, sun, holder, figures;

  function setup() {
    gl = VV.makeRenderer(document.createElement('canvas'), true); gl.setClearColor(0, 0);
    gl.domElement.addEventListener('webglcontextrestored', () => setTimeout(VV.redrawAll, 50));
    scene = new T.Scene(); sun = VV.lights(scene, 1024); cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 60); holder = new T.Group(); figures = {}; scene.add(holder);
  }
  // Nakreslí model natočený o `turn` do plátna gl
  function shoot(kind, type, country, W, H, turn) {
    if (!gl) setup();
    holder.clear(); holder.rotation.y = 0;
    let w, h, mid, el, r;
    if (kind[0] === 'b') { // b = budova, b2 = budova na 2. úrovni
      const m = VV.buildingModel(type, country, +kind[1] || undefined), n = VV.BUILDINGS[type].size, pivot = new T.Group(), body = new T.Mesh(m.geo, VV.MAT.solid), pad = new T.Mesh(VV.padModel(n), VV.MAT.dirt);
      body.castShadow = body.receiveShadow = pad.receiveShadow = true; pivot.add(body, pad); pivot.position.set(-n / 2, 0, -n / 2); holder.add(pivot); holder.rotation.y = turn;
      el = Math.PI / 6; w = n * 1.5; h = n * 0.75 + m.h * Math.cos(el) * 0.98; mid = (m.h * 0.98 - (n * 0.02)) / 2; r = n * 1.3;
    } else if (kind === 's') { // ikona vylepšení
      const m = new T.Mesh(VV.skillModel(type, country), VV.MAT.solid); m.castShadow = m.receiveShadow = true; m.rotation.y = Math.PI / 4 - 0.3 + turn; holder.add(m);
      el = 0.3; w = h = 1; mid = 0; r = 1;
    } else {
      const key = type + country, f = figures[key] || (figures[key] = new VV.Figure(type, country, 0));
      f.shade.visible = false; f.pose({ act: 'stand', t: 0.1, time: 9, tool: '', cargo: '', reload: 1 }); f.root.rotation.y = -Math.PI / 4 + 0.35 + turn; holder.add(f.root);
      el = 0.26; w = 0.7; h = 1.14; mid = 0.5; r = 1.4;
      if (VV.UNITS[type].mounted) { f.root.rotation.y += 0.45; w = 1.12; h = 1.46; mid = 0.63; r = 1.8; }
      if (VV.UNITS[type].converts) { w = 0.8; h = 1.4; mid = 0.6; }
      if (VV.UNITS[type].huge) { w = 1.75; h = 2.15; mid = 0.88; }
      if (VV.UNITS[type].hauler) { f.root.rotation.y += 0.35; w = 1.25; h = 1.05; mid = 0.36; r = 1.8; }
      if (VV.UNITS[type].crew && !VV.UNITS[type].hauler) { f.root.rotation.y += 0.3; w = 1.5; h = 1.7; mid = 0.6; r = 1.8; }
      if (type === 'trebuchet') { w = 1.75; h = 2.05; mid = 0.7; }
      if (type === 'kanon') { w = 1.3; h = 1.05; mid = 0.27; } // nemá náklad ani praporec
    }
    const k = Math.max(w / W, h / H) * 0.52; cam.left = -W * k; cam.right = W * k; cam.top = H * k; cam.bottom = -H * k;
    cam.position.set(Math.cos(el) / Math.SQRT2, Math.sin(el), Math.cos(el) / Math.SQRT2).multiplyScalar(25).add(new T.Vector3(0, mid, 0)); cam.lookAt(0, mid, 0); cam.updateProjectionMatrix();
    sun.position.copy(VV.SUN).multiplyScalar(20); const s = sun.shadow.camera; s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = 40; s.updateProjectionMatrix();
    const fog = VV.U.uFogOn.value; VV.U.uFogOn.value = 0;
    gl.setPixelRatio(1); gl.setSize(W, H, false); gl.render(scene, cam); VV.U.uFogOn.value = fog;
    return gl.domElement;
  }

  VV.portrait = function (c, kind, type, country, turn = 0) {
    c.redraw = () => VV.portrait(c, kind, type, country, turn);
    const g = c.getContext('2d'), W = c.width, H = c.height, key = [kind, type, country, W, H].join('|');
    let pic = !turn && cache.get(key);
    if (!pic) {
      pic = shoot(kind, type, country, W, H, turn);
      if (!turn) { const keep = VV.canvas(W, H); keep.getContext('2d').drawImage(pic, 0, 0); cache.set(key, keep); }
    }
    g.clearRect(0, 0, W, H); g.drawImage(pic, 0, 0);
  };
  // Po výpadku grafické karty jsou uložené obrázky prázdné.
  VV.redrawAll = function () { cache.clear(); for (const c of document.querySelectorAll('canvas')) if (c.redraw) c.redraw(); };
})(globalThis.VV = globalThis.VV || {});
