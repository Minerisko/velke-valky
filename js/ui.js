// Ovládání myší a dotykem, herní panel. Z kláves fungují jen šipky a Esc.
(function (VV) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const RES_ICON = { food: 'i-food', wood: 'i-wood', gold: 'i-gold' };
  const costHtml = (cost, res) => (!Object.keys(cost).length ? '<span class="cost">zdarma</span>' : Object.keys(cost).map((k) => `<span class="cost${res && res[k] < cost[k] ? ' short' : ''}"><i class="${RES_ICON[k]}"></i>${cost[k]}</span>`).join(''));
  const GOODS = { food: 'jídla', wood: 'dřeva', gold: 'zlata' };
  const goodsHtml = (g) => Object.keys(g).map((k) => `<i class="${RES_ICON[k]}"></i> ${Math.floor(g[k])}`).join(' &nbsp; ');

  class UI {
    constructor(game, renderer, me, hooks) {
      this.game = game; this.r = renderer; this.me = me; this.hooks = hooks;
      this.sel = []; this.tab = 0; this.placing = null; this.attackMode = false; this.hold = false; this.keys = {};
      this.mouse = { x: 0, y: 0, in: false }; this.pointers = new Map(); this.idleAt = 0; this.alertAt = -99;
      this.ac = new AbortController();
      this.bind();
      this.skills = new VV.SkillPanel(this);
      // Nabídka je ve všech záložkách stejně široká, podle té nejplnější.
      $('build').style.setProperty('--cols', Math.max(2, ...VV.BUILD_TABS.map((t) => Math.ceil(t.list.length / 2))));
    }
    get country() { return this.game.players[this.me].country; }
    on(el, type, fn, opt = {}) { el.addEventListener(type, fn, { signal: this.ac.signal, ...opt }); }
    destroy() { this.ac.abort(); }
    order(o) { return this.game.order(this.me, o); }

    bind() {
      const c = this.r.c;
      this.on(window, 'resize', () => { this.r.resize(); this.r.clamp(); });
      this.on(c, 'contextmenu', (e) => e.preventDefault());
      this.on($('hud'), 'contextmenu', (e) => e.preventDefault());
      this.on(c, 'pointerdown', (e) => this.down(e));
      this.on(window, 'pointermove', (e) => this.moveP(e));
      this.on(window, 'pointerup', (e) => this.up(e));
      this.on(window, 'pointercancel', (e) => { this.pointers.delete(e.pointerId); this.drag = null; this.hideBox(); });
      this.on(document, 'pointerleave', () => { this.mouse.in = false; });
      this.on(window, 'blur', () => { this.keys = {}; this.mouse.in = false; });
      this.on(c, 'wheel', (e) => { e.preventDefault(); this.r.zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
      this.on(window, 'keydown', (e) => this.key(e));
      this.on(window, 'keyup', (e) => { this.keys[e.code] = false; });
      // Po kliknutí nesmí tlačítko zůstat aktivní, jinak by ho mačkal mezerník a Enter.
      this.on($('hud'), 'click', (e) => { const b = e.detail && e.target.closest('button'); if (b) b.blur(); });
      const mini = $('minimap');
      const go = (e, cmd) => {
        const b = mini.getBoundingClientRect(), t = this.r.miniToTile((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height);
        if (t.x < 0 || t.y < 0 || t.x > VV.MAP_SIZE || t.y > VV.MAP_SIZE) return;
        const us = this.myUnits();
        if (cmd && us.length) { this.order({ type: 'move', units: us.map((u) => u.id), x: t.x, y: t.y, attack: this.attackMode }); this.marker(t, '#7dff6a'); } else this.r.centerOn(t.x, t.y);
      };
      this.on(mini, 'pointerdown', (e) => { mini.setPointerCapture(e.pointerId); go(e, e.button === 2); });
      this.on(mini, 'pointermove', (e) => { if (e.buttons & 1) go(e); });
      for (const [id, list] of [['commands', () => this.cmds], ['ups', () => this.ups], ['raze', () => this.raze], ['tabs', () => this.tabs], ['build', () => this.builds]]) {
        this.on($(id), 'click', (e) => { const b = e.target.closest('button'); if (b) list()[+b.dataset.i].run(); });
        this.on($(id), 'pointerover', (e) => { const b = e.target.closest('button'); if (b && e.pointerType === 'mouse') this.tip(list()[+b.dataset.i]); });
        this.on($(id), 'pointerleave', () => { $('tip').hidden = true; });
      }
      this.on($('selection'), 'click', (e) => {
        const q = e.target.closest('[data-cancel]'), u = e.target.closest('[data-unit]');
        if (q && this.sel[0]) this.order({ type: 'cancel', id: this.sel[0].id, index: +q.dataset.cancel });
        if (u) { const x = this.game.byId.get(+u.dataset.unit); if (x) this.select([x]); }
      });
      this.on($('b-idle'), 'click', () => this.idleWorker());
      this.on($('b-army'), 'click', () => this.selectArmy());
    }

    local(e) { const b = this.r.c.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }

    down(e) {
      if (this.hooks.paused()) return;
      const p = this.local(e); this.mouse = { ...p, in: e.pointerType === 'mouse' };
      this.pointers.set(e.pointerId, p);
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      const touch = e.pointerType === 'touch';
      if (touch && this.pointers.size === 2) { this.drag = { mode: 'pinch', d: this.spread() }; this.hideBox(); return; }
      if (e.button === 1) { e.preventDefault(); this.drag = { mode: 'pan', ...p }; return; }
      if (e.button === 2) { if (this.placing || this.attackMode) this.cancelMode(); else this.command(p); return; }
      if (this.placing === 'wall') { this.drag = { mode: 'wall', from: this.spotFor(p), shift: e.shiftKey }; this.mouse = { ...p, in: !touch }; return; }
      this.drag = { mode: touch ? 'touch' : 'box', sx: p.x, sy: p.y, x: p.x, y: p.y, moved: false, shift: e.shiftKey };
    }
    spread() { const [a, b] = [...this.pointers.values()]; return { l: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
    moveP(e) {
      const p = this.local(e);
      if (e.pointerType === 'mouse') this.mouse = { ...p, in: true };
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p);
      const d = this.drag; if (!d) return;
      const pan = (dx, dy) => { this.r.cam.x -= dx / this.r.cam.zoom; this.r.cam.y -= dy / this.r.cam.zoom; this.r.clamp(); };
      if (d.mode === 'pinch') { if (this.pointers.size < 2) return; const s = this.spread(); pan(s.x - d.d.x, s.y - d.d.y); this.r.zoomAt(s.x, s.y, s.l / d.d.l); d.d = s; return; }
      if (d.mode === 'wall') { this.mouse = { ...p, in: this.mouse.in }; return; }
      if (d.mode === 'pan') { pan(p.x - d.x, p.y - d.y); d.x = p.x; d.y = p.y; return; }
      if (Math.hypot(p.x - d.sx, p.y - d.sy) > (d.mode === 'touch' ? 10 : 5)) d.moved = true;
      if (d.mode === 'touch') { if (this.placing) this.mouse = { ...p }; if (d.moved) { pan(p.x - d.x, p.y - d.y); } d.x = p.x; d.y = p.y; return; }
      d.x = p.x; d.y = p.y;
      if (d.moved && !this.placing && !this.attackMode) { const s = $('box').style; $('box').hidden = false; s.left = Math.min(d.sx, p.x) + 'px'; s.top = Math.min(d.sy, p.y) + 'px'; s.width = Math.abs(d.sx - p.x) + 'px'; s.height = Math.abs(d.sy - p.y) + 'px'; }
    }
    hideBox() { $('box').hidden = true; }
    up(e) {
      this.pointers.delete(e.pointerId);
      const d = this.drag; if (!d) return;
      if (d.mode === 'pinch') { if (!this.pointers.size) this.drag = null; return; }
      this.drag = null; this.hideBox();
      if (d.mode === 'pan') return;
      const p = this.local(e);
      if (d.mode === 'wall') { if (this.placing === 'wall') this.placeWall(d.from, this.spotFor(p), d.shift); return; }
      if (this.placing) { if (!(d.mode === 'touch' && d.moved)) this.place(p, d.shift); return; }
      if (this.attackMode) { if (!d.moved) { this.command(p, true); if (!d.shift) this.cancelMode(); } return; }
      if (d.mode === 'touch') {
        if (d.moved || this.shoot(p)) return;
        const hit = this.r.pick(p.x, p.y, 8);
        const own = hit && hit.owner === this.me;
        const job = own && this.myUnits().some((u) => this.game.canEnter(u, hit) || (u.def.hauler && hit.def.dropoff && hit.progress >= 1)) || own && hit.kind === 'building' && this.myUnits().some((u) => u.def.worker) && (hit.progress < 1 || hit.hp < hit.maxHp || (hit.def.dropoff && this.myUnits().some((u) => u.carry)));
        if (this.myUnits().length && (!own || job)) this.command(p); else this.select(hit ? [hit] : []);
        return;
      }
      if (d.moved) { this.boxSelect(d, p); return; }
      if (!d.shift && this.shoot(p)) return;
      const hit = this.r.pick(p.x, p.y), now = performance.now();
      if (hit && hit.kind === 'unit' && hit.owner === this.me && this.lastClick && this.lastClick.type === hit.type && now - this.lastClick.t < 350) {
        this.select(this.game.units.filter((u) => u.owner === this.me && u.type === hit.type && !u.post && this.onScreen(u)));
      } else if (hit && d.shift && hit.owner === this.me && hit.kind === 'unit') {
        const cur = this.myUnits(); this.select(cur.includes(hit) ? cur.filter((u) => u !== hit) : [...cur, hit]);
      } else this.select(hit ? [hit] : []);
      this.lastClick = hit ? { type: hit.type, t: now } : null;
    }
    onScreen(u) { const [x, y] = this.r.toScreen(u.x, u.y); return x > 0 && y > 0 && x < this.r.w && y < this.r.h; }
    boxSelect(d, p) {
      const x0 = Math.min(d.sx, p.x), x1 = Math.max(d.sx, p.x), y0 = Math.min(d.sy, p.y), y1 = Math.max(d.sy, p.y);
      let us = this.game.units.filter((u) => { if (u.owner !== this.me || u.post) return false; const [x, y] = this.r.toScreen(u.x, u.y), h = 26 * this.r.cam.zoom; return x > x0 - 5 && x < x1 + 5 && y > y0 && y - h < y1; });
      // Vojáci mají přednost před vesničany a vesničané před vagónem, který teprve čeká na posádku.
      const army = us.filter((u) => !u.def.worker && !u.def.hauler), workers = us.filter((u) => u.def.worker);
      if (army.some((u) => this.game.manned(u))) us = army; else if (workers.length) us = workers;
      this.select(d.shift ? [...new Set([...this.myUnits(), ...us])] : us);
    }

    myUnits() { return this.sel.filter((e) => e.kind === 'unit' && e.owner === this.me); }
    select(list) { this.sel = list; this.hold = false; this.cancelMode(); this.dirty = true; }
    cancelMode() { this.placing = null; this.attackMode = false; this.dirty = true; $('tip').hidden = true; }
    marker(t, color) { this.r.markers.push({ x: t.x, y: t.y, color, t: 0 }); }

    // ---- míření trebuchetem ----
    // Označené trebuchety, které můžou hned vystřelit. Ve smíšeném vojsku se nemíří, tam klik jen označuje.
    ready() { const us = this.myUnits(); return us.every((u) => u.def.hurl) ? us.filter((u) => u.charge >= 1 && this.game.manned(u)) : []; }
    // Kam míří kurzor: vždy přesně na zem pod ním, k nepříteli se nepřichytává. Null nad vlastní jednotkou či budovou, tu klik označí.
    aimSpot(p) {
      const guns = this.placing || this.attackMode || this.hold ? [] : this.ready(); if (!guns.length) return null;
      const hit = this.r.pick(p.x, p.y); if (hit && hit.owner === this.me) return null;
      const s = this.r.toTile(p.x, p.y), N = VV.MAP_SIZE;
      if (s.x < 0 || s.y < 0 || s.x >= N || s.y >= N) return null;
      return { x: s.x, y: s.y, ok: !this.game.fireError(guns, s.x, s.y), spread: Math.max(...guns.map((u) => this.game.scatter(u, s.x, s.y))) };
    }
    shoot(p) { const s = this.aimSpot(p); if (s) this.fire(s); return !!s; }
    fire(s) {
      const res = this.order({ type: 'fire', units: this.myUnits().map((u) => u.id), x: s.x, y: s.y });
      if (res.error) this.toast(res.error, true); else this.marker(s, '#ff5a48');
      this.dirty = true;
    }

    command(p, attack = false) {
      const t = this.r.toTile(p.x, p.y), N = VV.MAP_SIZE;
      if (t.x < 0 || t.y < 0 || t.x >= N || t.y >= N) return;
      const hit = this.r.pick(p.x, p.y), us = this.myUnits(), b = this.sel[0];
      if (us.length) {
        const ok = hit && (!us.includes(hit) || us.some((u) => this.game.canEnter(u, hit))) && (!attack || (hit.owner !== undefined && hit.owner !== this.me));
        if (ok && hit.owner === this.me && hit.kind === 'building' && this.game.crew(hit) && hit.hp >= hit.maxHp) this.toast('Na věži už někdo hlídá.');
        if (hit && hit.owner === this.me && hit.def.soldiers && this.game.room(hit) && !us.includes(hit) && us.every((u) => u.def.worker)) { this.toast(`${hit.def.name} obslouží jen vojáci.`, true); return; }
        const idle = us.find((u) => !this.game.manned(u)), give = !!idle && idle.def.hauler && ok && hit.owner === this.me && hit.def.store && hit.progress >= 1; // kemp jde přidělit i vozu bez vozky
        if (idle && us.length === 1 && idle.def.driver) { this.toast(`${give ? 'Kemp je přidělený. ' : ''}Vůz ještě potřebuje vozku. Označ vesničana a klikni na vůz pravým tlačítkem.`, !give); if (!give) return; } else if (idle && us.length === 1) { this.toast(`${idle.def.name} potřebuje posádku. Označ ${idle.def.crew === 1 ? 'vojáka nebo vesničana' : `${idle.def.crew} vojáky${idle.def.soldiers ? '' : ' nebo vesničany'}`} a klikni na něj pravým tlačítkem.`, true); return; }
        if (hit && hit.owner !== undefined && hit.owner !== this.me && us.every((u) => u.def.hurl)) { this.fire(t); return; }
        const souls = ok && us.some((u) => u.def.converts) ? this.game.isNeutral(hit) : null; // null = kněz tu není
        if (souls === false && hit.owner !== undefined && hit.owner !== this.me && us.every((u) => u.def.converts)) { this.toast('Kněz přetáhne jen neutrální jednotky, ne soupeřovy.', true); return; }
        if (souls && !this.game.nextSoul(us.find((u) => u.def.converts), hit.site, hit)) this.toast('Nikdo tu už nezbyl. Kněz přetahuje jen jednotky, ne budovy.');
        if (ok) { this.order({ type: 'target', units: us.map((u) => u.id), target: hit.id }); const c = this.game.center(hit); this.marker(hit.kind === 'resource' ? { x: hit.x + 0.5, y: hit.y + 0.5 } : c, hit.owner !== undefined && hit.owner !== this.me && !souls ? '#ff5a48' : '#ffe28a'); } else { this.order({ type: 'move', units: us.map((u) => u.id), x: t.x, y: t.y, attack }); this.marker(t, attack ? '#ff5a48' : '#7dff6a'); }
      } else if (b && b.kind === 'building' && b.owner === this.me && b.def.trains.length && !b.def.store) {
        this.order({ type: 'rally', id: b.id, x: t.x, y: t.y, target: hit && (hit.kind === 'resource' || (hit.owner === this.me && hit.def.store)) ? hit.id : 0 }); this.marker(t, '#ffffff');
      }
    }

    spotFor(p) {
      const t = this.r.toTile(p.x, p.y), w = VV.BUILDINGS[this.placing].size;
      return { x: Math.round(t.x - w / 2), y: Math.round(t.y - w / 2) };
    }
    place(p, keep) {
      const s = this.spotFor(p), res = this.order({ type: 'place', building: this.placing, x: s.x, y: s.y, units: this.myUnits().map((u) => u.id) });
      if (res.error) { this.toast(res.error, true); return; }
      this.placed();
      if (!keep) this.cancelMode();
    }
    // Bez označených vesničanů zůstane jen staveniště, na které je potřeba někoho poslat.
    placed() { if (!this.myUnits().some((u) => u.def.worker)) this.toast('Staveniště čeká. Pošli na něj vesničany.'); }
    // Hradby se táhnou od místa stisku k místu puštění.
    placeWall(a, b, keep) {
      const cut = this.game.wallPlan(a.x, a.y, b.x, b.y, this.me).some((t) => t.free && !t.ok);
      const inside = (s) => ({ x: Math.max(0, Math.min(VV.MAP_SIZE - 1, s.x)), y: Math.max(0, Math.min(VV.MAP_SIZE - 1, s.y)) }), p = inside(a), q = inside(b);
      const res = this.order({ type: 'wall', x: p.x, y: p.y, x2: q.x, y2: q.y, units: this.myUnits().map((u) => u.id) });
      if (res.error) { this.toast(res.error, true); return; }
      this.placed();
      if (cut) this.toast('Na celé hradby nemáš dost dřeva, postaví se jen část.', true);
      if (!keep) this.cancelMode();
    }
    ghost() {
      if (!this.placing) return null;
      if (this.placing === 'wall') {
        const b = this.spotFor(this.mouse), a = this.drag && this.drag.mode === 'wall' ? this.drag.from : b;
        const tiles = this.game.wallPlan(a.x, a.y, b.x, b.y, this.me), n = tiles.filter((t) => t.ok).length, cost = this.game.price(this.me, VV.BUILDINGS.wall.cost);
        if (a !== b) { $('tip').hidden = false; this.html('tip', `<b>Hradby: ${n} ${n === 1 ? 'díl' : n > 1 && n < 5 ? 'díly' : 'dílů'}</b> ${costHtml(Object.fromEntries(Object.keys(cost).map((k) => [k, cost[k] * n])))}`); }
        return { type: 'wall', tiles };
      }
      const s = this.spotFor(this.mouse); return { type: this.placing, ...s, ok: this.game.canPlace(this.placing, s.x, s.y, this.me) };
    }

    key(e) {
      if (e.code === 'Escape') { if (!this.hooks.paused() && this.skills.open) this.skills.toggle(false); else if (!this.hooks.paused() && (this.placing || this.attackMode)) this.cancelMode(); else if (!this.hooks.paused() && !this.hold && this.ready().length) { this.hold = true; this.dirty = true; } else this.hooks.togglePause(); return; }
      if (this.hooks.paused() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^Arrow/.test(e.code)) { this.keys[e.code] = true; e.preventDefault(); }
    }
    idleWorkers() { return this.game.units.filter((u) => u.owner === this.me && (u.def.worker || u.def.hauler) && u.order.type === 'idle'); }
    idleWorker() { const l = this.idleWorkers(); if (!l.length) { this.toast('Všichni vesničané pracují.'); return; } const u = l[this.idleAt++ % l.length]; this.select([u]); this.r.centerOn(u.x, u.y); }
    selectArmy() { const l = this.game.units.filter((u) => u.owner === this.me && !u.def.worker && !u.def.hauler && !u.def.converts && !u.post); if (l.length) this.select(l); else this.toast('Zatím nemáš žádné vojáky. Postav kasárna.'); }

    toast(text, bad = false) {
      const el = document.createElement('div'); el.className = 'toast' + (bad ? ' bad' : ''); el.textContent = text;
      const box = $('toasts'); if (box.lastChild && box.lastChild.textContent === text) box.lastChild.remove();
      box.append(el); while (box.children.length > 4) box.firstChild.remove();
      setTimeout(() => el.remove(), 4200);
    }

    // ---- každý snímek ----
    update(dt) {
      const r = this.r, k = this.keys, s = (900 * dt) / r.cam.zoom;
      let dx = 0, dy = 0;
      if (k.ArrowLeft) dx--; if (k.ArrowRight) dx++; if (k.ArrowUp) dy--; if (k.ArrowDown) dy++;
      if (this.mouse.in && !this.drag) { const m = this.mouse, E = 6; if (m.x < E) dx--; if (m.x > r.w - E) dx++; if (m.y < E) dy--; if (m.y > window.innerHeight - E) dy++; }
      if (dx || dy) { r.cam.x += dx * s; r.cam.y += dy * s * 0.75; r.clamp(); }
      // Kdo nastoupil do posádky vagónu, místo toho je označený vagón.
      const cart = (e) => { const w = e.post && this.game.byId.get(e.post); return w && w.kind === 'unit' ? w : e; };
      if (this.sel.some((e) => cart(e) !== e)) { this.sel = [...new Set(this.sel.map(cart))]; this.dirty = true; }
      const alive = this.sel.filter((e) => this.game.byId.has(e.id) && (e.kind !== 'unit' || r.shown(e)));
      if (alive.length !== this.sel.length) { this.sel = alive; if (this.attackMode && !this.myUnits().length) this.cancelMode(); this.dirty = true; }
      for (const e of this.game.events.splice(0)) {
        if (e.type === 'hit' && e.owner === this.me && this.game.time - this.alertAt > 15) { this.alertAt = this.game.time; const seen = this.onScreen(e); if (!seen) this.toast('Útočí na tebe nepřítel!', true); } else if (e.type === 'built' && e.owner === this.me && e.building.type === 'wall') { if (!this.game.buildings.some((b) => b.owner === this.me && b.type === 'wall' && b.progress < 1)) this.toast('Hradby jsou hotové.'); } else if (e.type === 'built' && e.owner === this.me) this.toast(`${e.building.def.name}: stavba je hotová.${e.building.def.becomes ? ' Pošli k němu pravým tlačítkem vesničana nebo vojáka.' : e.building.def.post ? ' Pošli na ni vojáka nebo vesničana.' : e.building.def.store ? ' Kup v městském centru vůz s oslem a přiděl mu kemp pravým tlačítkem.' : ''}`);
        else if (e.type === 'level' && e.owner === this.me) this.toast(`${e.building.def.name} má ${e.building.level}. úroveň. ${[e.building.def.upgrade.done, ...this.unlocks(e.building).map((d) => `Můžeš cvičit: ${d.name}.`)].filter(Boolean).join(' ')}`);
        else if (e.type === 'sermon') { const t = this.game.byId.get(e.target); if (e.owner === this.me) { if (e.revolt) this.toast('Obyvatelé se vzbouřili a útočí na tvého kněze!', true); if (t) this.marker(t, e.revolt ? '#ff5a48' : '#b9b9b9'); this.dirty = true; } } else if (e.type === 'join') { if (e.owner === this.me) { this.toast(`Na tvou stranu se přidal: ${e.unit.def.name}.`); this.marker(e.unit, '#ffd45e'); this.dirty = true; } } else if (e.type === 'loot') {
          if (e.owner !== this.me && e.victim !== this.me) continue; // soupeř vyloupil neutrální kemp
          const got = Object.keys(e.got).filter((k) => e.got[k]).map((k) => `${e.got[k]} ${GOODS[k]}`).join(', '), mine = e.owner === this.me;
          this.toast(e.from === 'camp' ? (mine ? `Kemp je dobytý. Získáváš: ${got}.` : `Nepřítel dobyl tvůj kemp a získal: ${got}.`) : (mine ? `Vůz je zničený. Získáváš: ${got}.` : `Nepřítel zničil tvůj vůz a získal: ${got}.`), !mine);
        } else if (e.type === 'skill' && e.owner === this.me) this.toast(`${VV.SKILLS[e.skill].name}: vylepšení je hotové.`);
        else if (e.type === 'end') this.hooks.end(e.winner);
      }
      r.aim = this.mouse.in && !this.drag ? this.aimSpot(this.mouse) : null;
      r.c.style.cursor = this.placing ? 'cell' : this.attackMode || r.aim ? 'crosshair' : 'default';
      this.hudT = (this.hudT || 0) - dt;
      if (this.dirty || this.hudT <= 0) { this.dirty = false; this.hudT = 0.12; this.hud(); }
    }

    set(id, v) { const e = $(id); if (e.textContent !== String(v)) e.textContent = v; }
    html(id, v) { if (this['_' + id] !== v) { this['_' + id] = v; $(id).innerHTML = v; return true; } return false; }

    // Jednotky, které v budově odemkne až její 2. úroveň
    unlocks(b) { return VV.trainsIn(this.country, b.type).map((t) => VV.UNITS[t]).filter((d) => d.level > 1); }

    hud() {
      const g = this.game, p = g.players[this.me];
      for (const k of ['food', 'wood', 'gold']) { this.set('r-' + k, Math.floor(p.res[k])); this.set('n-' + k, g.units.filter((u) => u.owner === this.me && u.order.type === 'gather' && u.order.res === k).length); }
      const pop = g.pop(this.me), cap = g.popCap(this.me);
      this.set('r-pop', `${pop}/${cap}`); $('pop').classList.toggle('full', pop + g.queued(this.me) >= cap);
      this.set('clock', `${Math.floor(g.time / 60)}:${String(Math.floor(g.time % 60)).padStart(2, '0')}`);
      const idle = this.idleWorkers().length; this.set('idle-n', idle); $('b-idle').classList.toggle('on', idle > 0);
      this.skills.update(); this.commands(p); this.info(); this.r.minimap($('minimap'));
    }

    commands(p) {
      const g = this.game, us = this.myUnits(), b = this.sel[0], acts = [];
      if (this.placing || this.attackMode) acts.push({ label: 'Zrušit', glyph: '✕', run: () => this.cancelMode(), desc: this.placing ? 'Klikni na mapu, kam chceš stavět.' : 'Klikni na mapu, kam má vojsko útočit.' });
      else if (us.length) {
        if (us.some((u) => !u.def.worker && u.def.attack)) acts.push({ label: 'Útočný pochod', glyph: '⚔', desc: 'Vojáci půjdou na místo a cestou zaútočí na vše nepřátelské.', run: () => { this.attackMode = true; this.dirty = true; } });
        acts.push({ label: 'Zastavit', glyph: '■', desc: 'Jednotky nechají práce a zůstanou stát.', run: () => this.order({ type: 'stop', units: us.map((u) => u.id) }) });
        // Tlačítko míření je na svém místě pořád, i když se trebuchet nabíjí, aby se ostatní pod rukou neposouvala.
        if (us.every((u) => u.def.hurl)) {
          const wait = this.ready().length ? null : us.map((u) => g.hurlError(u, u.x, u.y))[0], loading = us.some((u) => g.manned(u));
          acts.push({ label: !wait ? (this.hold ? 'Zamířit' : 'Nemířit') : loading ? 'Nabíjí se' : 'Zamířit', glyph: '◎', locked: !!wait, desc: wait ? `${wait} Mířit půjde, až bude nabitý.` : this.hold ? 'Na zemi se objeví kurzor. Kliknutím trebuchet vystřelí.' : 'Schová kurzor, trebuchet zůstane nabitý.', run: () => { if (wait) this.toast(wait, true); else { this.hold = !this.hold; this.dirty = true; } } });
        }
        if (us.length === 1 && g.crewOf(us[0]).length) acts.push({ label: us[0].def.driver ? 'Uvolnit vozku' : 'Uvolnit', title: us[0].def.driver ? '' : 'Uvolnit posádku', glyph: '↓', desc: us[0].def.driver ? 'Vozka sleze a vůz zůstane stát, dokud nenasedne jiný vesničan.' : us[0].def.cover ? 'Posádka od vagónu odejde. Vagón zůstane stát a dál kryje okolí.' : us[0].def.hurl ? 'Obsluha od trebuchetu odejde. Zůstane stát a přestane se nabíjet.' : 'Obsluha od kanonu odejde. Kanon zůstane stát a přestane střílet.', run: () => { this.order({ type: 'leave', id: us[0].id }); this.dirty = true; } });
      } else if (b && b.kind === 'building' && b.owner === this.me && b.progress >= 1) {
        const trains = VV.trainsIn(p.country, b.type);
        trains.forEach((type) => {
          const d = VV.UNITS[type], locked = b.level < (d.level || 1);
          acts.push({ label: d.name, cost: g.price(this.me, d.cost), locked, desc: locked ? `${d.desc} Nejdřív vylepši kasárna na ${d.level}. úroveň.` : d.desc, pic: ['u', type], run: () => { const r = this.order({ type: 'train', id: b.id, unit: type }); if (r.error) this.toast(r.error, true); this.dirty = true; } });
        });
        const up = b.def.upgrade;
        if (up && b.up !== null) acts.push({ group: 'up', label: 'Zrušit vylepšení', glyph: '✕', desc: 'Suroviny se vrátí.', run: () => { this.order({ type: 'unupgrade', id: b.id }); this.dirty = true; } });
        else if (up && b.level < 2) acts.push({ group: 'up', label: '2. úroveň', cost: g.price(this.me, up.cost), desc: `${up.name}. ${[up.desc, ...this.unlocks(b).map((d) => `Odemkne: ${d.name}.`)].filter(Boolean).join(' ') || 'Tvojí zemi zatím přinese jen nový vzhled.'}`, pic: ['b2', b.type], run: () => { const r = this.order({ type: 'upgrade', id: b.id }); if (r.error) this.toast(r.error, true); this.dirty = true; } });
        if (g.crew(b)) acts.push({ label: 'Slézt z věže', glyph: '↓', desc: 'Hlídka sleze dolů a věž přestane vidět do dálky.', run: () => { this.order({ type: 'leave', id: b.id }); this.dirty = true; } });
      }
      const own = this.sel.length === 1 && b.owner === this.me;
      if (own && !b.def.fixed && !this.placing) acts.push({ group: 'raze', label: b.kind === 'unit' ? 'Propustit' : 'Zbourat', glyph: '☠', desc: b.kind === 'unit' ? 'Odstraní jednotku.' : b.def.store ? 'Zboří kemp. Suroviny, které v něm leží, propadnou.' : 'Zboří budovu. Suroviny se nevrátí.', run: () => { if (this.arm === b.id && performance.now() - this.armT < 2500) this.order({ type: 'demolish', id: b.id }); else { this.arm = b.id; this.armT = performance.now(); this.toast('Pro potvrzení klikni ještě jednou.'); } } });
      // Vylepšení má vlastní sloupec a bourání je stranou u popisu, ať se nepletou s výcvikem.
      this.cmds = acts.filter((a) => !a.group); this.ups = acts.filter((a) => a.group === 'up'); this.raze = acts.filter((a) => a.group === 'raze');
      // Budovy jsou v nabídce pořád.
      this.tabs = VV.BUILD_TABS.map((t, i) => ({ label: t.name, icon: t.icon, desc: t.desc, on: this.tab === i, run: () => this.openTab(i) }));
      this.builds = VV.BUILD_TABS[this.tab].list.filter((t) => VV.canBuild(p.country, t)).map((t) => {
        const d = VV.BUILDINGS[t], locked = g.townLevel(this.me) < (d.town || 0), need = `Nejdřív vylepši městské centrum na ${d.town}. úroveň.`;
        const cost = g.price(this.me, d.cost);
        return { label: d.name, cost, locked, on: this.placing === t, desc: locked ? `${d.desc} ${need}` : d.desc, pic: d.becomes ? ['u', d.becomes] : ['b', t], run: () => { if (locked) this.toast(need, true); else if (!g.canAfford(this.me, cost)) this.toast('Nemáš dost surovin.', true); else { this.attackMode = false; this.placing = t; this.dirty = true; if (t === 'wall') this.toast('Táhni po mapě, kudy mají hradby vést.'); if (t === 'gate') this.toast('Klikni na hradbu nebo na volné místo.'); } } };
      });
      const fresh = ['commands', 'ups', 'raze'].filter((id, i) => this.buttons(id, [this.cmds, this.ups, this.raze][i], p));
      $('commands').classList.toggle('dense', this.cmds.length > 8); // tolik tlačítek se vejde jen menších, ve třech řadách
      if (fresh.length) { $('tip').hidden = true; $('acts').scrollLeft = 0; }
      this.buttons('tabs', this.tabs, p);
      this.buttons('build', this.builds, p);
    }
    openTab(i) {
      this.tab = i; $('tip').hidden = true;
      this.commands(this.game.players[this.me]);
      // Na úzké obrazovce se řada posouvá do stran: ať jsou budovy ze záložky hned vidět.
      const row = $('acts'); if (row.scrollWidth > row.clientWidth) row.scrollLeft += $('tabs').getBoundingClientRect().left - row.getBoundingClientRect().left;
    }
    buttons(id, acts, p) {
      const g = this.game;
      const html = acts.map((a, i) => `<button data-i="${i}" class="${a.on ? 'on ' : ''}${a.locked || (a.cost && !g.canAfford(this.me, a.cost)) ? 'poor' : ''}" aria-label="${a.title || a.label}"${a.icon ? ` aria-pressed="${a.on}"` : ''}>${a.icon ? `<i class="${a.icon}"></i>` : a.pic ? `<canvas width="112" height="88" data-pic="${a.pic.join('|')}"></canvas>` : `<b class="glyph">${a.glyph}</b>`}<span>${a.label}</span></button>`).join('');
      if (!this.html(id, html)) return false;
      for (const c of $(id).querySelectorAll('canvas')) { const [k, t] = c.dataset.pic.split('|'); VV.portrait(c, k, t, p.country); }
      return true;
    }
    tip(a) { const t = $('tip'); this.html('tip', `<b>${a.title || a.label}</b> ${a.cost ? costHtml(a.cost, this.game.players[this.me].res) : ''}<p>${a.desc}</p>`); t.classList.toggle('right', a.group === 'raze'); t.hidden = false; }

    info() {
      const s = this.sel, e = s[0], g = this.game;
      let h = '';
      if (!e) h = `<p class="hint">${matchMedia('(pointer: coarse)').matches ? 'Ťukni na vesničana a potom na strom, keř s bobulemi nebo zlato.' : 'Označ vesničany tažením myši. Pravým tlačítkem je pošli na strom, keř s bobulemi nebo zlato.'}</p>`;
      else if (s.length > 1) h = '<div class="many">' + s.slice(0, 40).map((u) => `<button data-unit="${u.id}" title="${u.def.name}"><canvas width="72" height="72" data-pic="u|${u.type}|${g.players[u.owner].country}"></canvas><i style="width:${Math.ceil((u.hp / u.maxHp) * 10) * 10}%"></i></button>`).join('') + '</div>';
      else if (e.kind === 'resource') h = `<h3>${{ wood: 'Strom', food: 'Keř s bobulemi', gold: 'Ložisko zlata' }[e.res]}</h3><p><i class="${RES_ICON[e.res]}"></i> zbývá ${Math.ceil(e.amount)}</p>`;
      else {
        const c = g.players[e.owner].country, d = e.def, mine = e.owner === this.me;
        h = `<div class="one"><canvas class="face" width="168" height="168" data-pic="${e.kind === 'unit' ? 'u' : e.level > 1 ? 'b2' : 'b'}|${e.type}|${c}"></canvas><div><h3>${d.name}${e.level > 1 ? `, ${e.level}. úroveň` : ''}</h3><small style="color:${VV.COUNTRIES[c].light}">${VV.COUNTRIES[c].name}</small>`
          + `<div class="hp"><i style="width:${Math.round((e.hp / e.maxHp) * 100)}%"></i><b>${Math.ceil(e.hp)} / ${e.maxHp}</b></div>`;
        const pct = (v) => `${Math.round(v * 100)} %`, aim = e.order && e.order.type === 'convert' && g.byId.get(e.order.target), soul = g.isNeutral(aim) ? aim : null;
        const soft = g.isNeutral(e), priest = soft && VV.unitTypes(this.country, 'priest').length;
        if (soft && e.kind === 'unit') h += `<p>Sám nezaútočí, ale umí se bránit. ${priest ? `Kněz ho může přetáhnout. Riziko útoku po neúspěchu ${pct(g.risk(e.site, this.me))}.` : ''}</p>`;
        if (e.kind === 'unit') {
          if (d.converts && mine) h += e.order.type === 'convert' ? `<p>${e.charge ? `Přesvědčuje: ${Math.floor(e.charge * 100)} % · Úspěch ${pct(d.converts.chance)}${soul ? ` · Riziko útoku ${pct(g.risk(soul.site, this.me))}` : ''}` : 'Jde přesvědčovat.'}</p>` : '<p>Klikni pravým tlačítkem na neutrální jednotku nebo vesnici.</p>';
          if (d.hurl && mine) h += !g.manned(e) ? '<p>Chybí obsluha. Pošli k němu vesničana nebo vojáka.</p>' : e.charge < 1 ? `<p>Nabíjí se: ${Math.floor(e.charge * 100)} %</p>` : '<p>Je nabitý. Klikni na zem, kam má vystřelit.</p>';
          h += `<p>${d.hauler ? `Uveze ${d.hauler} · ` : ''}${d.attack ? `Útok ${d.attack} · ` : ''}${d.hurl ? `Útok ${d.hurl.damage} · Do budov ${d.hurl.siege} · ` : ''}Zbroj ${d.armor}${d.hurl ? ` · Dostřel ${d.hurl.range}` : ''}${d.range ? ` · Dostřel ${String(d.range).replace('.', ',')}` : ''}</p>`;
          if (d.driver && mine) h += g.manned(e) ? '<p>Řídí ho vesničan.</p>' : '<p>Chybí vozka. Označ vesničana a klikni na vůz pravým tlačítkem.</p>';
          else if (d.crew && !d.hurl && mine) { const n = g.crewOf(e).length; h += `<p>Posádka ${n} z ${d.crew}. ${n < d.crew ? d.soldiers ? 'Pošli k němu vojáky, jinak nepojede ani nevystřelí.' : 'Pošli k němu vojáky nebo vesničany, jinak nepojede.' : d.cover ? 'Kryje okolí před střelbou.' : 'Je připravený střílet.'}</p>`; } else if (mine && g.cover(e) < 1) h += '<p>Před střelbou ho kryje vagón.</p>';
          if (d.hauler) h += `<p>Veze ${goodsHtml(e.load)}</p>${mine && e.order.type === 'idle' && !g.byId.has(e.camp) ? `<p>${g.buildings.some((b) => b.owner === this.me && b.def.store) ? 'Nemá kemp. Označ vůz a klikni na kemp pravým tlačítkem.' : 'Čeká na kemp. Postav ho v záložce Hospodářství a přiděl mu ho pravým tlačítkem.'}</p>` : ''}`;
          if (mine && e.carry && e.carry.n >= 1) h += `<p>Nese <i class="${RES_ICON[e.carry.res]}"></i> ${Math.floor(e.carry.n)}</p>`;
        } else if (e.progress < 1) h += mine && !e.progress ? '<p>Staveniště čeká. Označ vesničany a pošli je sem.</p>' : `<p>Staví se: ${Math.floor(e.progress * 100)} %</p>`;
        else if (mine && e.queue.length) h += `<div class="queue">${e.queue.map((q, i) => `<button data-cancel="${i}" title="Zrušit: ${VV.UNITS[q.type].name}"><canvas width="72" height="72" data-pic="u|${q.type}|${c}"></canvas></button>`).join('')}</div><div class="bar"><i style="width:${Math.round(e.queue[0].t * 50) * 2}%"></i></div>`;
        else if (soft && !d.store) h += `<p>Patří neutrální vesnici.${priest ? ' Její obyvatele může přetáhnout kněz.' : ''}</p>`;
        else if (mine && d.post) { const u = g.crew(e); h += u ? `<p>Hlídá: ${u.def.name}. Věž vidí daleko do okolí.</p>` : `<p>Věž je prázdná. ${d.desc}</p>`; } else if (d.store) h += `<p>Leží tu ${goodsHtml(e.store)}</p>${!mine ? '<p>Když kemp dobydeš, získáš 30 % těchto surovin.</p>' : g.units.some((u) => u.owner === this.me && u.def.hauler && u.camp === e.id) ? `<p>Přidělené vozy: ${g.units.filter((u) => u.owner === this.me && u.def.hauler && u.camp === e.id).length}</p>` : '<p>Žádný vůz tu není přidělený. Kup vůz s oslem v městském centru, označ ho a klikni pravým tlačítkem sem.</p>'}`; else h += `<p>${d.desc}</p>${d.attack && e.up === null ? `<p>Útok ${d.attack} · Dostřel ${String(d.range).replace('.', ',')}</p>` : ''}`;
        if (mine && e.up >= 0 && e.up !== null) h += `<p>Vylepšuje se: ${Math.floor(e.up * 100)} %</p><div class="bar"><i style="width:${Math.round(e.up * 50) * 2}%"></i></div>`;
        h += '</div></div>';
      }
      if (this.html('selection', h)) for (const c of $('selection').querySelectorAll('canvas')) { const [k, t, cc] = c.dataset.pic.split('|'); VV.portrait(c, k, t, cc); }
    }
  }

  VV.UI = UI; VV.costHtml = costHtml;
})(globalThis.VV = globalThis.VV || {});
