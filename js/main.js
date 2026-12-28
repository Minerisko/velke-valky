// Start hry: výběr země, herní smyčka, pauza a konec.
(function (VV) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  let game = null, ui = null, renderer = null, paused = false, over = false, speed = 1, last = 0, chosen = 'cz';

  function menu() {
    $('countries').innerHTML = Object.entries(VV.COUNTRIES).map(([k, c]) => `
      <label class="card" style="--c:${c.color};--d:${c.dark}">
        <input type="radio" name="country" value="${k}" ${k === chosen ? 'checked' : ''}>
        <canvas class="town" width="600" height="600"></canvas>
        <div class="who"><canvas class="shield" width="120" height="132"></canvas><h2>${c.name}</h2></div>
        <p class="motto">${c.motto}</p>
        <ul><li>${c.bonus}</li><li>Zvláštní jednotka: <b>${VV.UNITS[c.unique].name}</b>. ${VV.UNITS[c.unique].desc}</li></ul>
      </label>`).join('');
    for (const el of $('countries').children) {
      const k = el.querySelector('input').value;
      VV.portrait(el.querySelector('.town'), 'b', 'town', k);
      VV.drawShield(el.querySelector('.shield').getContext('2d'), k, 60, 63, 118);
    }
    $('countries').onchange = (e) => { chosen = e.target.value; };
  }

  function start(seed) {
    if (ui) ui.destroy();
    const others = Object.keys(VV.COUNTRIES).filter((k) => k !== chosen);
    const enemy = others[Math.floor(Math.random() * others.length)];
    game = new VV.Game({ countries: [chosen, enemy], seed: seed || Math.floor(Math.random() * 1e6) });
    game.players[1].ai = new VV.AI(game, 1);
    $('menu').hidden = true; $('end').hidden = true; $('pause').hidden = true; $('hud').hidden = false; $('toasts').innerHTML = '';
    paused = over = false; speed = 1; $('b-speed').textContent = '1×';
    renderer = new VV.Renderer($('view'), game, 0);
    ui = new VV.UI(game, renderer, 0, { paused: () => paused || over, togglePause: () => togglePause(), end });
    const s = VV.STARTS[0]; renderer.centerOn(s.x + 2.5, s.y + 2.5);
    VV.drawShield($('my-shield').getContext('2d'), chosen, 30, 32, 58);
    VV.current = { game, ui, renderer };
    ui.toast(`Proti tobě stojí ${VV.COUNTRIES[enemy].name}. Znič všechny jeho budovy.`.replace('jeho', enemy === 'os' ? 'její' : 'jeho'));
  }

  function togglePause(v = !paused) { if (over || !game) return; paused = v; $('pause').hidden = !v; if (v) $('b-resume').focus(); }
  function end(winner) {
    over = true; const me = game.players[0], won = winner === 0, t = Math.floor(game.time);
    $('end-title').textContent = won ? 'Vítězství' : 'Porážka';
    $('end-text').textContent = won ? 'Nepřítel přišel o poslední budovu. Země je tvoje.' : 'Přišel jsi o poslední budovu.';
    $('end-stats').innerHTML = [['Čas', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`], ['Vycvičeno', me.stats.trained], ['Zničeno', me.stats.killed], ['Nasbíráno', Math.floor(me.stats.gathered)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    $('end').hidden = false; $('b-again').focus();
  }
  function toMenu() { if (ui) ui.destroy(); game = ui = renderer = VV.current = null; for (const id of ['end', 'pause', 'hud']) $(id).hidden = true; $('menu').hidden = false; }

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (game) {
      if (!paused && !over) game.update(dt * speed);
      if (!paused && !over) ui.update(dt);
      if (renderer) renderer.draw(now, ui.sel, over ? null : ui.ghost());
    }
    requestAnimationFrame(frame);
  }

  menu();
  $('b-start').onclick = () => start();
  $('b-pause').onclick = () => togglePause();
  $('b-resume').onclick = () => togglePause(false);
  $('b-quit').onclick = $('b-menu').onclick = toMenu;
  $('b-again').onclick = () => start();
  $('b-speed').onclick = () => { speed = speed === 1 ? 2 : 1; $('b-speed').textContent = speed + '×'; };
  document.addEventListener('visibilitychange', () => { if (document.hidden && game && !over) togglePause(true); });
  VV.start = start;
  requestAnimationFrame(frame);
})(globalThis.VV = globalThis.VV || {});
