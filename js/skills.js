// Strom vylepšení: 3D ikony a okno, ve kterém se vylepšení vybírají. Samotná pravidla jsou v sim.js, čísla v data.js.
(function (VV) {
  'use strict';
  const WOOD = '#8a5f34', STEEL = '#c3cbd1', IRON = '#8d979d', GOLD = '#efb93c', STONE = '#a9a091';

  // ---- ikony ---- (model v bodech od -10 do 10, x = vpravo, y = vzhůru, z = k divákovi)
  const nugget = (g, x, y, z, s, turn = 0) => g.in(x, y, z, turn, () => { g.rock(0, 0, 0, s, s * 0.8, s * 0.9, GOLD, { shine: 1 }); g.rock(s * 0.6, -s * 0.2, s * 0.3, s * 0.55, s * 0.5, s * 0.5, '#ffd668', { shine: 1 }); });
  const ICONS = {
    krumpace(g) {
      for (const s of [1, -1]) g.in(0, 0.6, 0.9 * s, 0, () => {
        g.cyl(0, -9, 0, 0.85, 0.7, 17, 8, WOOD); g.box(0, 7.2, 0, 2.2, 2.4, 1.9, IRON, { shine: 0.7, skip: '' });
        for (const k of [1, -1]) { g.rod([0, 7.4, 0], [4.4 * k, 6.6, 0], 1.1, IRON, { r1: 0.9, shine: 0.8 }); g.rod([4.3 * k, 6.65, 0], [8 * k, 4, 0], 0.9, STEEL, { r1: 0.12, shine: 1 }); }
      }, 0, 0.62 * s);
      nugget(g, 0, -7.2, 3, 2.3); nugget(g, -3.6, -8, 2, 1.5, 1); nugget(g, 3.7, -8, 2.2, 1.6, 2);
    },
    zila(g) {
      g.rock(-1, -3.4, -1, 7.4, 5.6, 5.4, STONE, { d: 1 }); g.rock(4.4, -5.4, 1, 4, 3.4, 4, '#8f8778', { d: 1 }); g.rock(-5.4, -5.6, 1.6, 3.4, 3, 3.4, '#8f8778', { d: 1 });
      for (const [x, y, z, s] of [[-4.4, 0.2, 3, 1.7], [-1.6, -1.6, 4.4, 1.9], [1.4, -3.4, 4.5, 1.8], [4.6, -4.2, 4.4, 1.6], [-6, -4.6, 4, 1.2]]) nugget(g, x, y, z, s, x);
      nugget(g, 1.2, 6, 0.6, 3, 0.4); // kus navíc
      for (const [x, y] of [[-4.4, 7.4], [6.6, 7], [1.2, 9.6]]) g.ball(x, y, 0.6, 0.5, 0.5, 0.5, '#fff2cc', { shine: 1, seg: 6 });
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
      const own = VV.skillsOf(ui.country); this.empty = !own.length;
      const node = (id) => `<button class="skill" data-skill="${id}"><canvas width="144" height="144"></canvas><b>${VV.SKILLS[id].name}</b><small>${VV.SKILLS[id].desc}</small><span class="state"></span><i class="done"></i></button>`;
      // Políčko a pod ním všechna, která na něj navazují
      const grow = (root) => own.filter((id) => VV.SKILLS[id].needs === root).map((id) => { const next = grow(id); return `<div class="twig">${node(id)}${next ? `<div class="next">${next}</div>` : ''}</div>`; }).join('');
      $('branches').innerHTML = grow(null);
      $('b-skills').hidden = this.empty; $('skills-title').textContent = `Strom vylepšení: ${VV.COUNTRIES[ui.country].name}`;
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
      $('b-skills').classList.toggle('on', Object.keys(this.nodes).some((id) => !game.studyError(me, id)));
      if (!this.open) return;
      put($('skills-note'), !town ? 'K vylepšování potřebuješ městské centrum.' : s ? `Zkoumá se ${VV.SKILLS[s.id].name}, zbývá ${left} s.` : Object.keys(this.nodes).every((id) => p.skills.has(id)) ? 'Všechna vylepšení máš hotová.' : 'Vyber vylepšení. Zkoumá se vždy jen jedno a platí pro celou zemi.');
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
