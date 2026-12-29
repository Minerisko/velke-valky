// Start hry: výběr země, lobby, herní smyčka, pauza a konec.
(function (VV) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const SNAP = 0.1; // jak často zakladatel posílá stav (s)
  const HOLD = 3, GIVE_UP = 30; // po kolika sekundách ticha se hra zastaví a kdy se vzdá čekání
  let game = null, ui = null, renderer = null, me = 0, paused = false, over = false, speed = 1, last = 0, chosen = 'cz', solo = true;
  let net = null; // síťová hra: { link, role, id, room, snapshot, inRoom, stopTimer, ... }

  // Karty zemí s 3D náhledem: před hrou proti počítači (countries) i v lobby (l-countries).
  function cards(id, pick) {
    const box = $(id);
    box.innerHTML = Object.entries(VV.COUNTRIES).map(([k, c]) => `
      <label class="card${c.everything ? ' wide' : ''}" style="--c:${c.color};--d:${c.dark}">
        <input type="radio" name="${id}" value="${k}">
        <canvas class="town" width="600" height="600"></canvas>
        <div class="who"><canvas class="shield" width="120" height="132"></canvas><h2>${c.name}</h2></div>
        <p class="motto">${c.motto}</p>
        <ul><li>${c.bonus}</li>${c.everything ? `<li>Všechny jednotky, budovy a vylepšení ostatních zemí. Nic nestojí, čas výcviku a stavby zůstává.</li><li>Jen tady: <b>${VV.UNITS[c.beast].name}</b>. ${VV.UNITS[c.beast].desc}</li><li><b>${VV.UNITS[c.priest].name}</b> z městského centra. Na mapě jsou neutrální vesnice, kempy a skupinky: přetáhni jejich obyvatele knězem, nebo na ně zaútoč a získej část zásob.</li>` : `<li>Zvláštní jednotka: <b>${VV.UNITS[c.unique].name}</b>. ${VV.UNITS[c.unique].desc}</li>`}</ul>
      </label>`).join('');
    for (const el of box.children) {
      const k = el.querySelector('input').value;
      VV.portrait(el.querySelector('.town'), 'b', 'town', k);
      VV.drawShield(el.querySelector('.shield').getContext('2d'), k, 60, 63, 118);
    }
    box.onchange = (e) => { chosen = e.target.value; pick(chosen); };
  }
  // Úvodní stránka má jen tlačítka (home), země se vybírá až po kliknutí na hru proti počítači (pick).
  function show(part) {
    for (const id of ['home', 'pick']) $(id).hidden = id !== part;
    $('menu').scrollTop = 0;
    if (part === 'pick') { const on = $('countries').querySelector(`[value=${chosen}]`); on.checked = true; on.focus({ preventScroll: true }); }
  }

  const randomSeed = () => Math.floor(Math.random() * 1e6);

  function start(seed) {
    const others = LANDS.filter((k) => k !== chosen && !VV.COUNTRIES[k].everything);
    const enemy = others[Math.floor(Math.random() * others.length)];
    const g = new VV.Game({ countries: [chosen, enemy], seed: seed || randomSeed() });
    g.players[1].ai = new VV.AI(g, 1);
    open(g, 0);
  }

  // Zobrazí hru z pohledu hráče `player`.
  function open(g, player) {
    if (ui) ui.destroy();
    if (renderer) renderer.dispose();
    game = g; me = player;
    for (const id of ['menu', 'lobby', 'end', 'pause', 'wait']) $(id).hidden = true;
    $('hud').hidden = false; $('toasts').innerHTML = '';
    paused = over = false; speed = 1; $('b-speed').textContent = '1×'; $('b-speed').hidden = !!net;
    $('b-quit').textContent = net ? 'Vzdát se' : 'Ukončit hru';
    $('b-again').textContent = net ? 'Zpět do lobby' : 'Hrát znovu'; $('b-again').disabled = $('b-again').hidden = false;
    solo = !net; $('b-menu').textContent = solo ? 'Vybrat jinou zemi' : 'Hlavní nabídka';
    renderer = new VV.Renderer($('view'), game, me);
    ui = new VV.UI(game, renderer, me, { paused: () => paused || over, togglePause: () => togglePause(), end });
    const s = VV.STARTS[me]; renderer.centerOn(s.x + 2.5, s.y + 2.5);
    const mine = game.players[me].country, enemy = game.players[1 - me].country;
    const foe = net ? `${net.room.players[1 - me].name}, ${VV.COUNTRIES[enemy].name}` : VV.COUNTRIES[enemy].name;
    VV.drawShield($('my-shield').getContext('2d'), mine, 30, 32, 58);
    VV.current = { game, ui, renderer };
    ui.toast(`Proti tobě stojí ${foe}. Znič ${!net && enemy === 'os' ? 'její' : 'jeho'} městské centrum a ubraň svoje.`);
    if (game.sites.length) ui.toast('Na mapě jsou neutrální vesnice a kempy. Můžeš je napadnout, nebo k nim poslat kněze.');
  }

  // V síťové hře platí pauza pro oba a zrušit ji může kterýkoliv z hráčů.
  function togglePause(v = !paused) {
    if (over || !game) return;
    setPause(v, false);
    if (net) net.link.send({ type: 'pause', on: v });
  }
  function setPause(v, byFoe) {
    paused = v; $('pause').hidden = !v;
    $('pause-by').hidden = !(v && net); $('pause-by').textContent = byFoe ? 'Hru pozastavil soupeř. Pokračovat může kterýkoliv z vás.' : 'Hra stojí i soupeři.';
    if (v) $('b-resume').focus();
  }

  function end(winner, left = false) {
    if (over) return;
    over = true; $('pause').hidden = $('wait').hidden = true;
    const p = game.players[me], won = winner === me, t = Math.floor(game.time);
    $('end-title').textContent = won ? 'Vítězství' : 'Porážka';
    $('end-text').textContent = left ? 'Soupeř opustil hru.' : won ? 'Nepřítel přišel o městské centrum. Země je tvoje.' : 'Přišel jsi o městské centrum.';
    $('end-stats').innerHTML = [['Čas', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`], ['Vycvičeno', p.stats.trained], ['Zničeno', p.stats.killed], ['Nasbíráno', Math.floor(p.stats.gathered)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    $('b-again').hidden = left;
    $('end').hidden = false; (left ? $('b-menu') : $('b-again')).focus();
  }

  function toMenu(part) {
    leaveNet(); closeGame(); $('lobby').hidden = true; show(part);
  }
  function closeGame() {
    if (ui) ui.destroy();
    if (renderer) renderer.dispose();
    game = ui = renderer = VV.current = null; paused = over = false;
    for (const id of ['end', 'pause', 'hud', 'wait']) $(id).hidden = true;
    $('menu').hidden = false;
  }

  // ---- lobby ----
  // Stav lobby drží zakladatel: { wealth, players: [{ name, country, ready }, …] }. Připojený hráč jen posílá přání.
  // Vložená ukázka na claude.ai spojení s jiným počítačem nedovolí.
  const CAN_NET = typeof Peer !== 'undefined' && window.top === window.self;
  const LANDS = Object.keys(VV.COUNTRIES);
  const cleanName = (s, fallback) => (typeof s === 'string' && s.trim().slice(0, 16)) || fallback;
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* bez úložiště to jde taky */ } return null; };

  function lobby(part, status = '', bad = false) {
    $('lobby').hidden = false;
    for (const id of ['l-choose', 'l-room']) $(id).hidden = id !== part;
    $('l-status').textContent = status; $('l-status').classList.toggle('bad', bad);
  }
  function openLobby() {
    if (!CAN_NET) {
      lobby(null); $('l-status').innerHTML = 'V téhle ukázce hra po síti nefunguje, spojení s druhým počítačem tu není povolené. Stáhni si hru z <a href="https://github.com/Minerisko/velke-valky" target="_blank" rel="noopener">GitHubu</a> a otevři <b>index.html</b>.';
      return;
    }
    lobby('l-choose');
  }
  const lobbyError = (text) => { leaveNet(); lobby('l-choose', text, true); };

  function hostGame() {
    lobby(null, 'Zakládám hru…');
    connect('host', (on) => VV.Link.host({ ...on, code: (code) => { net.code = code; showRoom(); } }));
    net.room = { wealth: 1, players: [{ name: cleanName(store('vv-name'), 'Hráč 1'), country: chosen, ready: true }] };
  }
  function joinGame(raw) {
    const code = VV.cleanCode(raw);
    if (code.length !== VV.CODE_LENGTH) { lobby('l-choose', `Kód má ${VV.CODE_LENGTH} znaků.`, true); return; }
    lobby(null, 'Připojuji se…');
    connect('guest', (on) => VV.Link.join(code, on));
  }

  function connect(role, make) {
    leaveNet();
    const n = net = { role, id: role === 'host' ? 0 : 1, beat: 0, snapT: 0, inRoom: true };
    const mine = (fn) => (...a) => { if (net === n) fn(...a); };
    n.link = make({
      open: mine(() => { if (role === 'guest') n.link.send({ type: 'hello', version: VV.NET_VERSION, name: cleanName(store('vv-name'), 'Hráč 2'), country: chosen }); }),
      message: mine(receive),
      closed: mine(foeLeft),
      error: mine(lobbyError),
    });
    n.stopTimer = VV.steadyTimer(50, () => { if (net !== n) return; pulse(); if (net === n && document.hidden) step(performance.now()); });
  }

  function leaveNet() {
    if (!net) return;
    const n = net; net = null;
    if (n.stopTimer) n.stopTimer();
    if (n.link) { n.link.send({ type: 'bye' }); n.link.close(); }
  }
  function foeLeft() {
    if (!game) { lobbyError(net.role === 'host' ? 'Kamarád odešel. Založ hru znovu a pošli mu nový kód.' : 'Zakladatel hru zrušil.'); return; }
    if (over) { $('b-again').disabled = true; $('b-again').textContent = 'Soupeř odešel'; leaveNet(); return; }
    end(me, true); leaveNet();
  }

  // Změní údaje hráče. Zemi, kterou už má druhý, nedostane.
  function setPlayer(id, want) {
    const room = net.room, p = room.players[id], other = room.players[1 - id];
    if ('name' in want) p.name = cleanName(want.name, p.name);
    if (LANDS.includes(want.country) && !(other && other.country === want.country)) p.country = want.country;
    if (id === 1 && 'ready' in want) p.ready = !!want.ready;
    share();
  }
  function change(want) {
    if (!net || !net.room) return;
    if (net.role === 'host') setPlayer(0, want); else net.link.send({ type: 'want', want });
  }
  function share() { net.link.send({ type: 'room', room: net.room }); showRoom(); }

  function showRoom() {
    if (!net || !net.room || !net.inRoom) return;
    const { players, wealth } = net.room, host = net.role === 'host', self = players[net.id], foe = players[1 - net.id];
    if ($('l-room').hidden) $('i-name').value = self.name;
    lobby('l-room');
    $('l-code').hidden = !host || !!foe;
    if (host) { $('o-code').textContent = net.code; $('b-copy-link').hidden = !/^http/.test(location.protocol); }
    $('l-players').replaceChildren(...[0, 1].map((i) => {
      const p = players[i], el = document.createElement('div'), text = document.createElement('div'), name = document.createElement('b');
      el.className = 'player';
      const line = (t, cls) => { const s = document.createElement('small'); s.textContent = t; if (cls) s.className = cls; text.append(s); };
      name.textContent = p ? p.name + (i === net.id ? ' (ty)' : '') : 'Volné místo'; text.append(name);
      if (p) {
        el.style.setProperty('--c', VV.COUNTRIES[p.country].color);
        const c = document.createElement('canvas'); c.width = 120; c.height = 132; VV.drawShield(c.getContext('2d'), p.country, 60, 63, 118); el.append(c);
        line(VV.COUNTRIES[p.country].name); line(i === 0 ? 'Zakladatel' : p.ready ? 'Připraven' : 'Ještě vybírá', i && p.ready ? 'ok' : '');
      } else line('Čeká se na kamaráda…');
      el.append(text); return el;
    }));
    for (const el of $('l-countries').children) {
      const input = el.querySelector('input'), taken = !!foe && foe.country === input.value;
      input.checked = input.value === self.country; input.disabled = taken; el.title = taken ? 'Tuhle zemi už má soupeř.' : '';
    }
    $('i-wealth').value = String(wealth); $('i-wealth').disabled = !host;
    $('b-go').textContent = host ? 'Začít hru' : self.ready ? 'Ještě počkat' : 'Jsem připraven';
    $('b-go').disabled = host && !(foe && foe.ready);
    if (foe) $('l-status').textContent = host ? (foe.ready ? '' : 'Začít půjde, až bude soupeř připravený.') : self.ready ? 'Čeká se, až zakladatel hru spustí.' : '';
    else $('l-status').textContent = 'Pošli kamarádovi kód a nech tohle okno otevřené.';
  }
  function go() {
    if (net.role === 'guest') { change({ ready: !net.room.players[1].ready }); return; }
    const { players, wealth } = net.room;
    if (!players[1] || !players[1].ready) return;
    const countries = players.map((p) => p.country), g = new VV.Game({ countries, seed: randomSeed(), wealth });
    net.link.send({ type: 'start', countries, map: VV.packMap(g.map) });
    net.snapshot = new VV.Snapshot(g, 1); net.snapT = 0; net.inRoom = false;
    players[1].ready = false; // do další hry se musí přihlásit znovu
    open(g, 0);
  }
  function backToRoom() {
    closeGame(); net.inRoom = true; showRoom();
  }

  // ---- zprávy od druhého hráče ----
  function receive(m) {
    const host = net.role === 'host';
    switch (m.type) {
      case 'hello':
        if (!host || net.room.players[1]) return;
        if (m.version !== VV.NET_VERSION) { net.link.send({ type: 'version' }); lobbyError('Kamarád má jinou verzi hry. Stáhněte si oba tu nejnovější.'); return; }
        net.room.players[1] = { name: 'Hráč 2', country: LANDS.find((k) => k !== net.room.players[0].country), ready: false };
        setPlayer(1, { name: m.name, country: m.country });
        break;
      case 'want': if (host && net.room.players[1] && m.want && typeof m.want === 'object') setPlayer(1, m.want); break;
      case 'room': if (!host) { net.room = m.room; showRoom(); } break;
      case 'full': if (!host) lobbyError('V téhle hře už dva hráči jsou.'); break;
      case 'version': if (!host) lobbyError('Kamarád má jinou verzi hry. Stáhněte si oba tu nejnovější.'); break;
      case 'start':
        if (host) return;
        net.inRoom = false; net.room.players[1].ready = false;
        open(new VV.RemoteGame({ countries: m.countries, map: VV.unpackMap(m.map), me: 1, send: (o) => { if (net) net.link.send(o); } }), 1);
        break;
      case 'state': if (!host && game && !over) game.apply(m); break;
      case 'order': if (host && game && !paused && !over && m.order && typeof m.order === 'object') game.order(1, m.order); break;
      case 'pause': if (game && !over) setPause(!!m.on, true); break;
      case 'bye': net.link.close(); foeLeft(); break;
    }
  }

  // Dává o sobě vědět a hlídá, jestli se ozývá soupeř.
  function pulse() {
    const now = performance.now();
    if (now - net.beat > 500) { net.beat = now; net.link.send({ type: 'ping' }); }
    if (net.link.silence > GIVE_UP) { net.link.close(); foeLeft(); return; }
    const wait = net.link.silence > HOLD && !!game && !over;
    if (net.wait !== wait) { net.wait = wait; $('wait').hidden = !wait; }
  }

  // ---- smyčka ----
  function step(now) {
    // Na skryté kartě chodí kroky řidčeji, čas se ale nesmí ztratit.
    const dt = Math.min(net ? 0.5 : 0.1, (now - last) / 1000); last = now;
    if (!game || paused || over || (net && net.wait)) return dt;
    game.update(dt * speed);
    if (net && net.role === 'host') {
      net.snapT -= dt;
      if (net.snapT <= 0 || game.winner !== null) { net.snapT = Math.max(0, net.snapT + SNAP); net.link.send(net.snapshot.take()); }
    }
    ui.update(dt);
    return dt;
  }
  // Na kartách se vybrané město pomalu otáčí.
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let spinT = 0, spinAt = 0, spinning = null;
  function spin(now) {
    if (still.matches || now - spinT < 33) return;
    const box = !$('lobby').hidden ? !$('l-room').hidden && 'l-countries' : !$('pick').hidden && 'countries';
    const on = box && $(box).querySelector('input:checked'); if (!on) return;
    const c = on.parentElement.querySelector('.town');
    const dt = Math.min(0.1, (now - spinT) / 1000); spinT = now;
    if (!spinning || spinning.c !== c) { // předchozí karta se vrátí do základního pohledu
      if (spinning) VV.portrait(spinning.c, 'b', 'town', spinning.country);
      spinning = { c, country: on.value }; spinAt = 0;
    }
    spinAt += dt * 0.35;
    VV.portrait(c, 'b', 'town', on.value, spinAt);
  }

  function frame(now) {
    step(now);
    if (renderer) renderer.draw(now, ui.sel, over ? null : ui.ghost()); else spin(now);
    requestAnimationFrame(frame);
  }

  const copy = (btn, text) => {
    const label = btn.textContent, done = (t) => { btn.textContent = t; setTimeout(() => { btn.textContent = label; }, 1600); };
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => done('Zkopírováno'), () => done('Nejde to, opiš kód'));
  };

  // Prohlížeč po výpadku grafické karty vrátí plátna prázdná: všechno se nakreslí znovu.
  let redraw = 0;
  document.addEventListener('contextrestored', () => {
    clearTimeout(redraw);
    redraw = setTimeout(() => {
      if (renderer) renderer.restore();
      VV.redrawAll();
    }, 100);
  }, true);

  try { cards('countries', () => {}); cards('l-countries', (k) => change({ country: k })); } catch (e) { // bez WebGL se 3D nedá kreslit
    console.error(e);
    $('menu').innerHTML = '<h1>Velké války</h1><p class="lead">Hra potřebuje 3D grafiku (WebGL) a tvůj prohlížeč ji nemá zapnutou. V nastavení prohlížeče zapni hardwarovou akceleraci, nebo hru otevři v jiném prohlížeči.</p>';
    return;
  }
  $('b-solo').onclick = () => show('pick');
  $('b-home').onclick = () => { show('home'); $('b-solo').focus(); };
  $('b-start').onclick = () => start();
  $('b-net').onclick = openLobby;
  $('b-host').onclick = hostGame;
  $('f-join').onsubmit = (e) => { e.preventDefault(); joinGame($('i-code').value); };
  $('i-name').onchange = (e) => { const name = cleanName(e.target.value, ''); if (name) { store('vv-name', name); change({ name }); } };
  $('i-wealth').onchange = (e) => { if (net && net.role === 'host') { net.room.wealth = +e.target.value; share(); } };
  $('b-go').onclick = go;
  $('b-copy').onclick = (e) => copy(e.currentTarget, net.code);
  $('b-copy-link').onclick = (e) => copy(e.currentTarget, `${location.href.split('#')[0]}#hra=${net.code}`);
  $('b-lobby-back').onclick = () => toMenu('home');
  $('b-pause').onclick = () => togglePause();
  $('b-resume').onclick = () => togglePause(false);
  $('b-quit').onclick = () => toMenu('home');
  $('b-menu').onclick = () => toMenu(solo ? 'pick' : 'home');
  $('b-again').onclick = () => (net ? backToRoom() : start());
  $('b-speed').onclick = () => { speed = speed === 1 ? 2 : 1; $('b-speed').textContent = speed + '×'; };
  document.addEventListener('visibilitychange', () => { if (document.hidden && game && !over && !net) togglePause(true); });
  window.addEventListener('pagehide', leaveNet);
  // Odkaz od kamaráda vede rovnou do jeho lobby.
  const invite = /^#hra=(\w+)$/.exec(location.hash);
  if (invite) {
    history.replaceState(null, '', location.pathname + location.search);
    openLobby();
    if (CAN_NET) joinGame(invite[1]);
  }
  VV.start = start;
  requestAnimationFrame(frame);
})(globalThis.VV = globalThis.VV || {});
