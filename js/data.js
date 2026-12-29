// Herní data: země, budovy, jednotky. Vyvážení hry se ladí tady.
(function (VV) {
  'use strict';

  VV.MAP_SIZE = 72;
  VV.POP_MAX = 60;
  VV.CARRY_MAX = 10;
  VV.FOREST_SPEED = 0.5; // rychlost chůze mezi stromy proti volné zemi
  VV.HAUL_WAIT = 8;      // jak dlouho vůz v kempu čeká, jestli se ještě nenaloží víc
  VV.LOOT = { camp: 0.3, cart: 0.65 }; // kolik surovin získá, kdo dobyje kemp nebo zničí naložený vůz
  VV.START = { food: 200, wood: 200, gold: 100 };

  VV.RES = {
    food: { name: 'Jídlo', amount: 300, rate: 0.75 },
    wood: { name: 'Dřevo', amount: 120, rate: 0.7 },
    gold: { name: 'Zlato', amount: 500, rate: 0.6 },
  };

  VV.COUNTRIES = {
    cz: {
      name: 'České království',
      motto: 'Stříbrné doly a husitské cepy',
      color: '#c62f2b', dark: '#7f1715', light: '#ef6a5c',
      unique: 'cepnik', rider: 'harcovnik', wagon: 'vagon',
      bonus: 'Těží zlato o 25 % rychleji',
      gather: { gold: 1.25 }, trainSpeed: 1,
    },
    fr: {
      name: 'Francouzské království',
      motto: 'Úrodná země a kušníci',
      color: '#2f5fc4', dark: '#1a3578', light: '#7ba2f0',
      unique: 'kusnik', rider: 'zved',
      bonus: 'Sbírá jídlo o 25 % rychleji',
      gather: { food: 1.25 }, trainSpeed: 1,
    },
    os: {
      name: 'Osmanská říše',
      motto: 'Kázeň a střelný prach',
      color: '#1f8f5a', dark: '#0f5233', light: '#64cf98',
      unique: 'janicar', rider: 'akindzi',
      bonus: 'Cvičí vojáky o 25 % rychleji',
      gather: {}, trainSpeed: 1.25,
    },
    jp: {
      name: 'Japonské císařství',
      motto: 'Cedrové lesy a cesta meče',
      color: '#8a3fa6', dark: '#4e1f61', light: '#cf92ea',
      unique: 'samuraj', rider: 'kibamusa',
      bonus: 'Kácí dřevo o 25 % rychleji',
      gather: { wood: 1.25 }, trainSpeed: 1,
    },
  };

  // size = strana v políčkách, time = sekundy práce jednoho vesničana
  VV.BUILDINGS = {
    town: {
      name: 'Městské centrum', size: 4, hp: 2000, time: 80, pop: 5, vision: 9,
      cost: { wood: 275, gold: 100 }, trains: ['vesnican'], dropoff: true,
      attack: 6, range: 6, reload: 1.6,
      desc: 'Cvičí vesničany, odnášejí se sem suroviny a střílí na nepřátele. Kdo o něj přijde, prohrál.',
      upgrade: { name: 'Vylepšit na 2. úroveň', time: 45, cost: { food: 300, wood: 200, gold: 150 }, desc: 'Odemkne stavbu odstřelovací věže.', done: 'Můžeš stavět odstřelovací věže.' },
    },
    house: {
      name: 'Dům', size: 2, hp: 500, time: 14, pop: 5, vision: 4,
      cost: { wood: 30 }, trains: [],
      desc: 'Zvyšuje limit obyvatel o 5.',
    },
    barracks: {
      name: 'Kasárna', size: 3, hp: 1100, time: 30, pop: 0, vision: 6,
      cost: { wood: 150 }, trains: ['pesak', 'unique', 'rider', 'wagon'],
      desc: 'Cvičí pěšáky, jezdce a zvláštní jednotku tvé země.',
      upgrade: { name: 'Vylepšit na 2. úroveň', time: 40, cost: { food: 200, wood: 150, gold: 100 }, },
    },
    // store = odložené suroviny tu zůstanou ležet, utrácet jdou, až je vůz doveze do městského centra
    camp: {
      name: 'Kemp', size: 2, hp: 500, time: 16, pop: 0, vision: 5,
      cost: { wood: 60 }, trains: ['vuz'], dropoff: true, store: true,
      desc: 'Vesničané sem odnášejí suroviny, když je blíž než městské centrum. Utrácet je můžeš, až je odveze vůz s oslem. Kdo kemp dobyje, získá 30 % surovin, které v něm leží.',
    },
    // post = dohled, když na věži někdo stojí; prázdná vidí jen kolem sebe
    lookout: {
      name: 'Pozorovací věž', size: 2, hp: 450, time: 20, pop: 0, vision: 2, post: 14,
      cost: { wood: 80 }, trains: [],
      desc: 'Pošli na ni jednoho vojáka nebo vesničana a uvidíš daleko do okolí.',
    },
    // town = potřebná úroveň městského centra
    tower: {
      name: 'Odstřelovací věž', size: 2, hp: 900, time: 35, pop: 0, vision: 8, town: 2,
      cost: { wood: 120, gold: 60 }, trains: [],
      attack: 8, range: 7, reload: 1.5,
      desc: 'Sama střílí na nepřátele v okolí.',
    },
    // barrier = opevnění: vojáci ho sami od sebe neničí, jen když jim stojí v cestě
    wall: {
      name: 'Hradby', size: 1, hp: 600, time: 5, pop: 0, vision: 2,
      cost: { wood: 5 }, trains: [], barrier: true,
      desc: 'Neprojde jimi nikdo. Stavějí se tažením po mapě, cena je za jeden díl.',
    },
    gate: {
      name: 'Brána', size: 1, hp: 900, time: 14, pop: 0, vision: 4,
      cost: { wood: 30 }, trains: [], barrier: true, gate: true,
      desc: 'Pouští jen tvoje lidi, nepřítel ji musí prorazit. Dá se postavit i do hotových hradeb.',
    },
  };

  // Lehký jezdec: rychlý a daleko vidí, ale v boji je slabší než pěšák. Každá země má vlastní podobu s drobnou výhodou.
  const RIDER = {
    hp: 50, attack: 5, armor: 0, range: 0, reload: 1.3, speed: 3.1,
    vision: 9, time: 14, cost: { food: 80 }, siege: 1, mounted: true,
  };

  VV.UNITS = {
    vesnican: {
      name: 'Vesničan', hp: 30, attack: 3, armor: 0, range: 0, reload: 1.5, speed: 1.9,
      vision: 5, time: 12, cost: { food: 50 }, siege: 1, worker: true,
      desc: 'Sbírá suroviny, staví a opravuje.',
    },
    // hauler = kolik surovin uveze z kempu
    vuz: {
      name: 'Vůz s oslem', hp: 80, attack: 0, armor: 0, range: 0, reload: 1, speed: 2.5,
      vision: 5, time: 14, cost: { wood: 80 }, siege: 0, hauler: 60,
      desc: 'Sám vozí suroviny z kempu do městského centra. Je rychlejší než vesničan a uveze 60 surovin. Lesem neprojede. Kdo ho zničí, získá 65 % nákladu.',
    },
    pesak: {
      name: 'Pěšák', hp: 55, attack: 7, armor: 1, range: 0, reload: 1.3, speed: 1.9,
      vision: 6, time: 13, cost: { food: 60, gold: 20 }, siege: 1.6,
      desc: 'Levný voják s mečem a štítem.',
    },
    cepnik: {
      name: 'Cepník', hp: 70, attack: 10, armor: 1, range: 0, reload: 1.6, speed: 1.85,
      vision: 6, time: 16, cost: { food: 60, gold: 40 }, siege: 2.4,
      desc: 'Husita s okovaným cepem. Drtí i budovy.',
    },
    kusnik: {
      name: 'Kušník', hp: 38, attack: 8, armor: 0, range: 5.5, reload: 2, speed: 1.8,
      vision: 8, time: 16, cost: { wood: 40, gold: 40 }, siege: 0.6, shot: 'arrow',
      desc: 'Střílí na velkou vzdálenost, zblízka je slabý.',
    },
    janicar: {
      name: 'Janičář', hp: 45, attack: 13, armor: 0, range: 4.5, reload: 3, speed: 1.85,
      vision: 7, time: 17, cost: { food: 50, gold: 45 }, siege: 0.7, shot: 'bullet',
      desc: 'Střelec s ručnicí. Silná rána, pomalé nabíjení.',
    },
    harcovnik: { ...RIDER, name: 'Harcovník', hp: 60, desc: 'Lehký jezdec s kopím. Rychlý průzkumník, slabší v boji. Vydrží víc než jezdci jiných zemí.' },
    zved: { ...RIDER, name: 'Jízdní zvěd', vision: 11, desc: 'Lehký jezdec s mečem. Rychlý průzkumník, slabší v boji. Vidí dál než jezdci jiných zemí.' },
    // crew = kolik lidí musí mít, aby jel; cover = krytí před střelbou: v okruhu range (políčka) ubírají střely jen `taken` zranění
    vagon: {
      name: 'Husitský vagón', hp: 300, attack: 0, armor: 2, range: 0, reload: 1, speed: 0.9,
      vision: 6, time: 25, cost: { wood: 150, gold: 60 }, siege: 0, level: 2, crew: 2, cover: { range: 4, taken: 0.5 },
      desc: 'Kryje vlastní lidi v okolí: střely jim ublíží jen napůl. Pojede, až k němu pošleš 2 vojáky nebo vesničany. Je pomalý, neútočí a neprojede lesem.',
    },
    akindzi: { ...RIDER, name: 'Akindži', speed: 3.4, desc: 'Lehký jezdec se šavlí. Slabší v boji, zato nejrychlejší ze všech.' },
    samuraj: {
      name: 'Samuraj', hp: 60, attack: 8, armor: 1, range: 0, reload: 1, speed: 1.95,
      vision: 6, time: 16, cost: { food: 60, gold: 40 }, siege: 0.8,
      desc: 'Šermíř s katanou. Seká nejrychleji ze všech, na budovy je slabý.',
    },
    kibamusa: { ...RIDER, name: 'Kibamuša', cost: { food: 65 }, desc: 'Lehký jezdec s kopím a praporcem na zádech. Slabší v boji, ale levnější než jezdci jiných zemí.' },
  };

  // Strom vylepšení. needs = co musí být hotové dřív, time = sekundy zkoumání v městském centru.
  // player mění čísla celé země (násobí se, carry se přičítá), units a buildings vlastnosti jednotek a budov.
  VV.BRANCHES = { eco: 'Hospodářství', army: 'Vojsko', town: 'Město' };
  VV.SKILLS = {
    nastroje: {
      name: 'Lepší nástroje', branch: 'eco', needs: null, time: 25, cost: { food: 100, wood: 50 },
      desc: 'Vesničané sbírají o 15 % rychleji', player: { gather: 1.15 },
    },
    nuse: {
      name: 'Velké nůše', branch: 'eco', needs: 'nastroje', time: 30, cost: { food: 50, wood: 120 },
      desc: 'Vesničan unese 15 místo 10', player: { carry: 5 },
    },
    boty: {
      name: 'Pevné boty', branch: 'eco', needs: 'nastroje', time: 30, cost: { food: 120, gold: 30 },
      desc: 'Vesničané chodí o 20 % rychleji', units: { who: 'worker', mul: { speed: 1.2 } },
    },
    zbrane: {
      name: 'Ostré zbraně', branch: 'army', needs: null, time: 30, cost: { food: 100, gold: 60 },
      desc: 'Vojáci mají útok +1', units: { who: 'soldier', add: { attack: 1 } },
    },
    brneni: {
      name: 'Pevné brnění', branch: 'army', needs: 'zbrane', time: 40, cost: { food: 120, gold: 100 },
      desc: 'Vojáci mají zbroj +1', units: { who: 'soldier', add: { armor: 1 } },
    },
    dril: {
      name: 'Vojenský dril', branch: 'army', needs: 'zbrane', time: 35, cost: { food: 150, gold: 50 },
      desc: 'Vojáci se cvičí o 25 % rychleji', player: { train: 1.25 },
    },
    stavitele: {
      name: 'Zkušení stavitelé', branch: 'town', needs: null, time: 25, cost: { food: 50, wood: 100 },
      desc: 'Stavby rostou o 30 % rychleji', player: { build: 1.3 },
    },
    zdi: {
      name: 'Silné zdi', branch: 'town', needs: 'stavitele', time: 40, cost: { wood: 200, gold: 50 },
      desc: 'Budovy vydrží o 25 % víc', buildings: { who: 'all', mul: { hp: 1.25 } },
    },
    strelci: {
      name: 'Hradní střelci', branch: 'town', needs: 'stavitele', time: 35, cost: { wood: 100, gold: 100 },
      desc: 'Centrum a věže střílí silněji a dál', buildings: { who: 'armed', add: { attack: 4, range: 1.5 } },
    },
  };

  // 'unique', 'rider' a 'wagon' znamenají jednotku podle země; undefined, když ji země nemá
  VV.unitType = (country, t) => (t === 'unique' || t === 'rider' || t === 'wagon' ? VV.COUNTRIES[country][t] : t);
  VV.trainsIn = (country, building) => VV.BUILDINGS[building].trains.map((t) => VV.unitType(country, t)).filter(Boolean);
})(globalThis.VV = globalThis.VV || {});
