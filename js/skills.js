// Strom vylepšení: 3D ikony a okno, ve kterém se vylepšení vybírají. Samotná pravidla jsou v sim.js, čísla v data.js.
(function (VV) {
  'use strict';
  const WOOD = '#8a5f34', STEEL = '#c3cbd1', EDGE = '#e8eef1', GOLD = '#efb93c', LEATHER = '#6b4529', STONE = '#a9a091';

  // ---- ikony ---- (model v bodech od -10 do 10, x = vpravo, y = vzhůru, z = k divákovi)
  function sword(g) {
    g.box(0, 3.4, 0, 1.9, 12.6, 0.6, EDGE, { shine: 1, skip: '' }); g.box(0, 3.4, 0, 0.6, 12.4, 0.9, STEEL, { shine: 0.8, skip: '' });
    g.cyl(0, 9.7, 0, 0.95, 0.02, 1.8, 4, EDGE, { shine: 1 });
    g.box(0, -3.2, 0, 6, 1.1, 1.4, GOLD, { shine: 0.9, skip: '' }); g.cyl(0, -7, 0, 0.7, 0.7, 3.6, 8, LEATHER); g.ball(0, -7.6, 0, 1.2, 1.2, 1.2, GOLD, { shine: 1 });
  }
  function boot(g) {
    g.cyl(-1.4, -4, 0, 2.3, 2.8, 9.4, 12, LEATHER); g.ball(-1.4, -4.4, 0, 2.5, 2.4, 2.4, LEATHER, { seg: 12 }); g.ball(1.8, -5, 0, 4, 2, 2.3, LEATHER, { seg: 12 });
    g.box(1, -7, 0, 9.4, 1.1, 4.4, '#33200f', { skip: '' }); g.cyl(-1.4, 4.6, 0, 3.1, 3.1, 2, 12, '#a87a4a');
    for (const y of [-2, 1.4]) { g.ring(-1.4, y, 0, 2.7, 0.4, '#33200f', { rx: Math.PI / 2 }); g.box(1.4, y, 0, 0.6, 1.5, 1.7, GOLD, { shine: 1, skip: '' }); }
  }
  const ICONS = {
    nastroje(g) {
      g.in(0, 0, -0.9, 0, () => { g.cyl(0, -9, 0, 0.8, 0.7, 17, 8, WOOD); for (const s of [1, -1]) { g.rod([0, 7.4, 0], [4.4 * s, 6.6, 0], 1.1, '#8d979d', { r1: 0.9, shine: 0.8 }); g.rod([4.3 * s, 6.65, 0], [8 * s, 4, 0], 0.9, STEEL, { r1: 0.12, shine: 1 }); } }, 0, 0.6);
      g.in(0, 0, 0.9, 0, () => { g.cyl(0, -9, 0, 0.8, 0.7, 17.6, 8, WOOD); g.box(1.8, 6, 0, 4.4, 3.4, 1.3, '#8d979d', { shine: 0.7, skip: '' }); g.plate([[3.6, 4.2], [6.2, 2.4], [6.8, 6], [6.2, 9.4], [3.6, 7.8]], -0.4, 0.4, EDGE, { shine: 1 }); }, 0, -0.6);
    },
    nuse(g) {
      const weave = (s, i) => ((s + i) % 2 ? '#a87539' : '#cf9f5e');
      g.lathe(0, -8.4, 0, [[0.1, 0], [4.4, 0], [4.9, 2], [5.4, 4], [5.9, 6], [6.3, 8], [6.6, 10], [6.2, 10.4], [5.2, 8.6]], 20, '#b98a4c', { paint: weave });
      g.ring(0, 1.8, 0, 6.5, 0.6, WOOD, { rx: Math.PI / 2, seg: 24 }); g.ring(0, 1.6, 0, 5.8, 0.55, LEATHER, { arc: Math.PI, seg: 20 });
      for (let i = 0; i < 26; i++) { const a = i * 2.4, d = Math.sqrt(i / 26) * 5; g.ball(Math.cos(a) * d, 2 + (1 - d / 5) * 2.4, Math.sin(a) * d, 1.35, 1.35, 1.35, i % 4 ? '#c21f45' : '#e65377', { seg: 8, shine: 0.7 }); }
    },
    boty(g) { for (const [x, y, z] of [[-3.6, 1.2, -2], [3.4, -0.8, 2]]) g.in(x, y, z, 0.35, () => boot(g), 0, 0, 0.88); },
    zbrane(g) { g.in(0, 0, -0.8, 0, () => sword(g), 0, 0.68); g.in(0, 0, 0.8, 0, () => sword(g), 0, -0.68); },
    brneni(g, team) {
      g.with(new THREE.Matrix4().makeScale(1.3, 1, 0.85), () => {
        g.lathe(0, -7.6, 0, [[4.9, 0], [4.2, 2.6], [4, 4.2], [4.9, 8], [5, 10.6], [3.6, 13], [2.2, 13.8]], 24, STEEL, { shine: 0.9 });
        g.lathe(0, -9.4, 0, [[5.6, 0], [4.9, 2.4]], 24, team.color, { paint: (s) => (s % 4 < 2 ? team.color : team.dark) });
        g.ring(0, -4.4, 0, 4.2, 0.6, LEATHER, { rx: Math.PI / 2, seg: 24 }); g.ring(0, 6.1, 0, 2.5, 0.7, GOLD, { rx: Math.PI / 2, seg: 18, shine: 0.9 });
      });
      g.box(0, 0.8, 4.15, 0.7, 8.6, 0.7, EDGE, { shine: 1, skip: '' }); g.box(0, -4.4, 4, 2, 2, 0.9, GOLD, { shine: 1, skip: '' });
      for (const s of [1, -1]) { g.ball(6.6 * s, 4.2, 0, 2.7, 2.3, 3, STEEL, { shine: 0.9, seg: 14 }); g.ball(7.4 * s, 2.4, 0, 2.3, 2, 2.6, '#9fa9b0', { shine: 0.8, seg: 14 }); for (const y of [-1.4, 1.6, 4.4]) g.ball(3 * s, y, 3.6, 0.4, 0.4, 0.4, GOLD, { shine: 1, seg: 6 }); }
    },
    dril(g, team) {
      g.cyl(0, -7.6, 0, 6.4, 6.4, 9, 24, team.color); g.cyl(0, 1.3, 0, 6, 6, 0.5, 24, '#f1e6cc');
      for (const y of [-7.4, 1.2]) g.ring(0, y, 0, 6.5, 0.75, GOLD, { rx: Math.PI / 2, seg: 24, shine: 0.8 });
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, b = ((i + (i % 2 ? 1 : -1) * 0.5) / 12) * Math.PI * 2; g.rod([Math.cos(a) * 6.6, 1, Math.sin(a) * 6.6], [Math.cos(b) * 6.6, -7, Math.sin(b) * 6.6], 0.25, '#f1e6cc'); }
      for (const s of [1, -1]) { g.rod([1.6 * s, 2.5, 1.5], [-6.6 * s, 8.6, -0.6 + s], 0.5, WOOD, { seg: 8 }); g.ball(1.6 * s, 2.6, 1.5, 1, 1, 1, '#d8b27a'); }
    },
    stavitele(g) {
      for (const [y, xs] of [[-7.4, [-5.2, 0, 5.2]], [-4.6, [-2.6, 2.6]]]) for (const x of xs) g.box(x, y, 0, 4.9, 2.5, 4, '#b5563c', { skip: '', j: 0.14 });
      g.in(0.4, 1.6, 0.6, 0, () => { g.cyl(0, -7.4, 0, 0.8, 0.7, 14, 8, WOOD); g.box(0, 6, 0, 8.4, 3.6, 3.6, '#8d979d', { shine: 0.8, skip: '' }); for (const s of [1, -1]) g.box(4.4 * s, 6, 0, 1, 4.2, 4.2, STEEL, { shine: 1, skip: '' }); }, 0, -0.5);
    },
    zdi(g) {
      g.box(0, -2.6, 0, 17, 10.6, 3.6, '#7d7568', { skip: '' });
      for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) { const x = -6.8 + i * 3.4 + (r % 2 ? 0.8 : -0.8); g.box(Math.max(-6.9, Math.min(6.9, x)), -6.5 + r * 2.6, 0, 3.1, 2.3, 4.6, STONE, { skip: '', j: 0.13 }); }
      g.box(0, 3.3, 0, 18, 1.2, 5.6, '#8f8778', { skip: '' }); for (const x of [-7.2, -2.4, 2.4, 7.2]) g.box(x, 5.8, 0, 3, 3.8, 4.8, STONE, { skip: '', j: 0.1 });
    },
    strelci(g, team) {
      g.in(-2, 0, 0, 0, () => {
        const pts = []; for (let i = 0; i <= 12; i++) { const a = -1.25 + (i / 12) * 2.5; pts.push([Math.cos(a) * 9 - 4, Math.sin(a) * 9.4, 0]); }
        for (let i = 0; i < 12; i++) g.rod(pts[i], pts[i + 1], 0.75, i === 5 || i === 6 ? LEATHER : WOOD, { seg: 8 });
        g.rod(pts[0], [-4.4, 0, 0], 0.18, '#f1e6cc'); g.rod([-4.4, 0, 0], pts[12], 0.18, '#f1e6cc');
        g.rod([-4.4, 0, 0.4], [9.4, 0, 0.4], 0.45, '#d8b27a', { seg: 8 }); g.rod([9, 0, 0.4], [12, 0, 0.4], 1.2, STEEL, { r1: 0.05, shine: 1, seg: 4 });
        for (const s of [1, -1]) g.box(-3, 0.9 * s, 0.4, 3.2, 1.3, 0.25, team.color, { skip: '' });
      }, 0, 0.5);
    },
  };
  const models = new Map();
  VV.skillModel = function (id, country) {
    const key = id + country;
    if (!models.has(key)) { const g = new VV.Geo(9); g.in(0, 0, 0, 0, () => ICONS[id](g, VV.COUNTRIES[country]), 0, 0, 1 / 22); models.set(key, g.build()); }
    return models.get(key);
  };

  // ---- okno se stromem ----
  const $ = (id) => document.getElementById(id);
  class SkillPanel {
    constructor(ui) {
      this.ui = ui; this.nodes = {};
      const all = Object.entries(VV.SKILLS), node = (id) => `<button class="skill" data-skill="${id}"><canvas width="144" height="144"></canvas><b>${VV.SKILLS[id].name}</b><small>${VV.SKILLS[id].desc}</small><span class="state"></span><i class="done"></i></button>`;
      $('branches').innerHTML = Object.entries(VV.BRANCHES).map(([branch, name]) => {
        const own = all.filter(([, s]) => s.branch === branch).map(([id]) => id), root = own.find((id) => !VV.SKILLS[id].needs);
        return `<section><h3>${name}</h3>${node(root)}<div class="next">${own.filter((id) => id !== root).map(node).join('')}</div></section>`;
      }).join('');
      for (const el of $('branches').querySelectorAll('.skill')) { this.nodes[el.dataset.skill] = el; VV.portrait(el.querySelector('canvas'), 's', el.dataset.skill, ui.country); }
      const quiet = (e) => { if (e.detail) e.currentTarget.blur(); }; // po kliknutí nesmí mezerník mačkat tlačítko místo hry
      ui.on($('b-skills'), 'click', (e) => { this.toggle(); quiet(e); });
      ui.on($('b-skills-close'), 'click', () => this.toggle(false));
      ui.on($('branches'), 'click', (e) => { const b = e.target.closest('.skill'); if (b) { this.pick(b.dataset.skill); if (e.detail) b.blur(); } });
      this.toggle(false);
    }
    get open() { return !$('skills').hidden; }
    toggle(on = !this.open) { $('skills').hidden = !on; $('b-skills').setAttribute('aria-expanded', on); if (on) this.update(); }

    pick(id) {
      const ui = this.ui, { study } = ui.game.players[ui.me];
      const r = ui.order(study && study.id === id ? { type: 'unstudy' } : { type: 'study', skill: id });
      if (r.error) ui.toast(r.error, true);
      ui.dirty = true;
    }

    // Překresluje jen to, co se změnilo: vyměněné tlačítko by pod myší ztratilo kliknutí.
    update() {
      const { game, me } = this.ui, p = game.players[me], s = p.study, put = (el, html) => { if (el.put !== html) { el.put = html; el.innerHTML = html; } };
      const left = s && Math.ceil((1 - s.t) * VV.SKILLS[s.id].time), town = game.hasTown(me);
      put($('skill-n'), s ? `${Math.floor(s.t * 100)} %` : '');
      $('b-skills').classList.toggle('on', Object.keys(VV.SKILLS).some((id) => !game.studyError(me, id)));
      if (!this.open) return;
      put($('skills-note'), !town ? 'K vylepšování potřebuješ městské centrum.' : s ? `Zkoumá se ${VV.SKILLS[s.id].name}, zbývá ${left} s.` : 'Vyber vylepšení. Zkoumá se vždy jen jedno a platí pro celou zemi.');
      for (const id in this.nodes) {
        const el = this.nodes[id], k = VV.SKILLS[id], done = p.skills.has(id), now = !!s && s.id === id, locked = !done && !!k.needs && !p.skills.has(k.needs);
        el.className = 'skill' + (done ? ' got' : now ? ' now' : locked ? ' locked' : s || !town ? ' later' : game.canAfford(me, k.cost) ? ' ready' : '');
        el.style.setProperty('--t', now ? s.t : 0);
        el.title = now ? 'Kliknutím zrušíš, suroviny se vrátí.' : locked ? `Nejdřív potřebuješ: ${VV.SKILLS[k.needs].name}.` : '';
        put(el.querySelector('.state'), done ? 'Hotovo' : now ? 'Zrušit' : VV.costHtml(k.cost, p.res));
      }
    }
  }
  VV.SkillPanel = SkillPanel;
})(globalThis.VV = globalThis.VV || {});
