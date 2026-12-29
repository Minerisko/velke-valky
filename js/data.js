// Herní data: země, budovy, jednotky. Vyvážení hry se ladí tady.
(function (VV) {
  'use strict';

  VV.MAP_SIZE = 141; // strana mapy v políčkách
  VV.POP_MAX = 60;
  VV.CARRY_MAX = 10;
  VV.FOREST_SPEED = 0.5; // rychlost chůze mezi stromy proti volné zemi
  VV.HAUL_WAIT = 8;      // jak dlouho vůz v kempu čeká, jestli se ještě nenaloží víc
  VV.LOOT = { camp: 0.3, cart: 0.65 }; // kolik surovin získá, kdo dobyje kemp nebo zničí naložený vůz
  VV.HURL = 0.5; // sekundy od povelu k výstřelu, než kámen opustí prak trebuchetu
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
      unique: 'kusnik', rider: 'zved', knight: 'rytir',
      bonus: 'Sbírá jídlo o 25 % rychleji',
      gather: { food: 1.25 }, trainSpeed: 1,
    },
    os: {
      name: 'Osmanská říše',
      motto: 'Kázeň a střelný prach',
      color: '#1f8f5a', dark: '#0f5233', light: '#64cf98',
      unique: 'janicar', rider: 'akindzi', wagon: 'kanon',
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
    // everything = na zkoušku: umí všechno, co ostatní země dohromady (jednotky, budovy i stromy vylepšení se doplní samy), free = nic nestojí.
    // Počítač za ni nehraje. neutrals = když za ni někdo hraje, jsou na mapě neutrální vesnice (js/neutral.js). looks = po které zemi má budovu; jednotky vypadají jako doma, jen v její barvě.
    tt: {
      name: 'Testovací země',
      motto: 'Všechno ze všech zemí a zadarmo',
      color: '#e07b1a', dark: '#7f4006', light: '#ffc06a',
      everything: true, free: true, beast: 'slon', priest: 'knez', neutrals: true,
      looks: { town: 'jp', house: 'fr', camp: 'os', tower: 'os' },
      bonus: 'Bonusy všech zemí najednou: suroviny i výcvik vojáků o 25 % rychleji',
      gather: { food: 1.25, wood: 1.25, gold: 1.25 }, trainSpeed: 1.25,
    },
  };

  // Neutrální obyvatelé mapy. Není to země na výběr, proto se v seznamu zemí při procházení neukáže.
  Object.defineProperty(VV.COUNTRIES, 'ne', { value: {
    name: 'Neutrální', color: '#b3a88c', dark: '#5f5744', light: '#f1e9d2',
    neutral: true, everything: true, looks: { house: 'cz', camp: 'cz' }, gather: {}, trainSpeed: 1,
  } });
  // anger = kolik sekund po posledním zásahu se brání tomu, kdo na ně zaútočil; leash = jak daleko od domova ho pronásledují
  // wary = o kolik po každém neúspěchu kněze vzroste šance, že na něj celá vesnice zaútočí; waryMax = víc už neroste
  // count = kolik jich je na mapě (polovina blíž ke každému hráči), stock = zásoby v kempu, soldiers = kolik náhodných vojáků
  VV.NEUTRAL = {
    anger: 20, wary: 0.05, waryMax: 0.6, leash: 14, far: 24, apart: 13,
    soldiers: ['pesak', 'cepnik', 'kusnik', 'janicar', 'samuraj', 'harcovnik', 'zved', 'akindzi', 'kibamusa'],
    kinds: [
      { name: 'vesnice', count: 6, buildings: [['house', -4, -3], ['house', 2, -4], ['house', 2, 2], ['camp', -4, 2]], stock: { food: 300, wood: 300, gold: 200 }, units: ['vesnican', 'vesnican', 'vesnican', 'vesnican', 'pesak', 'pesak'], soldiers: 0 },
      { name: 'kemp', count: 6, buildings: [['camp', -3, -1]], stock: { food: 200, wood: 200, gold: 300 }, units: [], soldiers: 3 },
      { name: 'skupinka', count: 8, buildings: [], units: [], soldiers: 2 },
    ],
  };

  // size = strana v políčkách, time = sekundy práce jednoho vesničana
  // fixed = hráč ji má od začátku, nedá se postavit ani zbourat; zničit ji může jen soupeř
  VV.BUILDINGS = {
    town: {
      name: 'Městské centrum', size: 4, hp: 2000, time: 80, pop: 5, vision: 9, fixed: true,
      trains: ['vesnican', 'vuz'], dropoff: true,
      attack: 6, range: 6, reload: 1.6,
      desc: 'Cvičí vesničany a vozy s oslem, odnášejí se sem suroviny a střílí na nepřátele. Kdo o něj přijde, prohrál.',
      upgrade: { name: 'Vylepšit na 2. úroveň', time: 45, cost: { food: 300, wood: 200, gold: 150 }, desc: 'Odemkne stavbu odstřelovací věže.', done: 'Můžeš stavět odstřelovací věže.' },
    },
    house: {
      name: 'Dům', size: 2, hp: 500, time: 14, pop: 5, vision: 4,
      cost: { wood: 30 }, trains: [],
      desc: 'Zvyšuje limit obyvatel o 5.',
    },
    barracks: {
      name: 'Kasárna', size: 3, hp: 1100, time: 30, pop: 0, vision: 6,
      cost: { wood: 150 }, trains: ['pesak', 'unique', 'rider', 'knight', 'wagon', 'beast'],
      desc: 'Cvičí pěšáky, jezdce a zvláštní jednotku tvé země.',
      upgrade: { name: 'Vylepšit na 2. úroveň', time: 40, cost: { food: 200, wood: 150, gold: 100 }, },
    },
    // store = odložené suroviny tu zůstanou ležet, utrácet jdou, až je vůz doveze do městského centra
    camp: {
      name: 'Kemp', size: 2, hp: 500, time: 16, pop: 0, vision: 5,
      cost: { wood: 60 }, trains: [], dropoff: true, store: true,
      desc: 'Vesničané sem odnášejí suroviny, když je blíž než městské centrum. Utrácet je můžeš, až je odveze vůz s oslem. Kdo kemp dobyje, získá 30 % surovin, které v něm leží.',
    },
    church: {
      name: 'Kostel', size: 3, hp: 900, time: 30, pop: 0, vision: 6, country: 'tt',
      cost: { wood: 120, gold: 80 }, trains: ['priest'],
      desc: 'Cvičí kněze, kteří přetahují neutrální jednotky na tvou stranu.',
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
    // country = umí to postavit jen tahle země; becomes = po dostavění se z budovy stane jednotka
    trebuchet: {
      name: 'Trebuchet', size: 2, hp: 160, time: 30, pop: 0, vision: 4, country: 'cz', becomes: 'trebuchet',
      cost: { wood: 200, gold: 100 }, trains: [],
      desc: 'Hází kameny na 14 políček a boří budovy. Potřebuje 1 vesničana nebo vojáka. Nabíjí se 20 sekund, potom ho označ a klikni na zem, kam má vystřelit. Čím dál míříš, tím méně je přesný. Jezdí hodně pomalu.',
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

  // Záložky nabídky budov. Každá budova, která se dá postavit, musí být právě v jedné.
  VV.BUILD_TABS = [
    { name: 'Hospodářství', icon: 'i-eco', desc: 'Domy, sklady a kostel.', list: ['house', 'camp', 'church'] },
    { name: 'Vojsko', icon: 'i-war', desc: 'Kasárna a válečné stroje.', list: ['barracks', 'trebuchet'] },
    { name: 'Obrana', icon: 'i-def', desc: 'Hradby, brána a věže.', list: ['wall', 'gate', 'lookout', 'tower'] },
  ];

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
    // hauler = kolik surovin uveze z kempu, driver = vozkou může být jen vesničan, forest = rychlost v lese proti volné zemi
    vuz: {
      name: 'Vůz s oslem', hp: 80, attack: 0, armor: 0, range: 0, reload: 1, speed: 2.2, forest: 0.35,
      vision: 5, time: 14, cost: { wood: 80 }, siege: 0, hauler: 78, crew: 1, driver: true,
      desc: 'Vozí suroviny z kempu do městského centra. Potřebuje vesničana jako vozku: označ ho a klikni pravým tlačítkem na vůz. Pak vozu stejně přiděl kemp. Je rychlejší než vesničan, uveze 78 surovin a lesem jede pomalu. Kdo ho zničí, získá 65 % nákladu.',
    },
    // converts = přetahuje neutrální jednotky: na dálku range, jeden pokus trvá time sekund a vyjde s pravděpodobností chance
    knez: {
      name: 'Kněz', hp: 35, attack: 0, armor: 0, range: 0, reload: 1, speed: 1.75,
      vision: 8, time: 18, cost: { gold: 100 }, siege: 0, converts: { range: 4, time: 4.6, chance: 0.2 },
      desc: 'Přetáhne neutrální jednotky na tvou stranu. Označ ho a klikni pravým tlačítkem na neutrální jednotku nebo vesnici, pak už zkouší dál sám. Pokus vyjde na 20 % a po každém neúspěchu roste riziko, že na něj obyvatelé zaútočí. Soupeřovy jednotky nepřetáhne a neumí bojovat.',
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
      vision: 8, time: 16, cost: { food: 30, gold: 40 }, siege: 0.6, shot: 'arrow',
      desc: 'Střílí na velkou vzdálenost, zblízka je slabý.',
    },
    janicar: {
      name: 'Janičář', hp: 45, attack: 13, armor: 0, range: 4.5, reload: 3, speed: 1.85,
      vision: 7, time: 17, cost: { food: 50, gold: 45 }, siege: 0.7, shot: 'bullet',
      desc: 'Střelec s ručnicí. Silná rána, pomalé nabíjení.',
    },
    harcovnik: { ...RIDER, name: 'Harcovník', hp: 60, desc: 'Lehký jezdec s kopím. Rychlý průzkumník, slabší v boji. Vydrží víc než jezdci jiných zemí.' },
    zved: { ...RIDER, name: 'Jízdní zvěd', vision: 11, desc: 'Lehký jezdec s mečem. Rychlý průzkumník, slabší v boji. Vidí dál než jezdci jiných zemí.' },
    // Těžký jezdec: v boji nejsilnější, ale drahý a pomalejší než lehcí jezdci
    rytir: {
      name: 'Rytířská jízda', hp: 110, attack: 12, armor: 2, range: 0, reload: 1.4, speed: 2.7,
      vision: 7, time: 22, cost: { food: 90, gold: 70 }, siege: 1, mounted: true, level: 2,
      desc: 'Obrněný rytíř s dřevcem na koni. Zblízka porazí každého pěšáka a je rychlejší než pěší, ale drahý.',
    },
    // crew = kolik lidí musí mít, aby jel; cover = krytí před střelbou: v okruhu range (políčka) ubírají střely jen `taken` zranění
    vagon: {
      name: 'Husitský vagón', hp: 300, attack: 0, armor: 2, range: 0, reload: 1, speed: 0.9,
      vision: 6, time: 25, cost: { wood: 150, gold: 60 }, siege: 0, level: 2, crew: 2, cover: { range: 4, taken: 0.5 },
      desc: 'Kryje vlastní lidi v okolí: střely jim ublíží jen napůl. Pojede, až k němu pošleš 2 vojáky nebo vesničany. Je pomalý, neútočí a neprojede lesem.',
    },
    // soldiers = posádku tvoří jen vojáci; breach = účinnost proti hradbám a bráně místo siege; aim = sekundy míření před první ranou
    kanon: {
      name: 'Kanon', hp: 180, attack: 40, armor: 1, range: 9, reload: 5, speed: 0.9,
      vision: 10, time: 30, cost: { wood: 120, gold: 120 }, siege: 2.5, breach: 5, aim: 0.6, shot: 'ball', level: 2, crew: 2, soldiers: true,
      desc: 'Střílí daleko a hodně ničí hradby. Pojede a bude střílet, až k němu pošleš 2 vojáky. Je pomalý a neprojede lesem.',
    },
    // Staví se z nabídky budov. hurl = hod na místo, které vybere hráč: v okruhu splash zraní všechny nepřátele, spread = jak daleko od cíle může kámen dopadnout při největším dostřelu (blíž úměrně méně); sám od sebe neútočí
    trebuchet: {
      name: 'Trebuchet', hp: 160, attack: 0, armor: 0, range: 0, reload: 20, speed: 0.4,
      vision: 8, time: 30, cost: { wood: 200, gold: 100 }, siege: 0, crew: 1, hurl: { range: 14, damage: 60, siege: 350, splash: 1.5, spread: 2.5, speed: 7 },
      desc: 'Hází kameny na místo, které vybereš. Čím dál míříš, tím méně je přesný. Potřebuje 1 vesničana nebo vojáka, nabíjí se 20 sekund, jezdí hodně pomalu a neprojede lesem.',
    },
    akindzi: { ...RIDER, name: 'Akindži', speed: 3.4, desc: 'Lehký jezdec se šavlí. Slabší v boji, zato nejrychlejší ze všech.' },
    samuraj: {
      name: 'Samuraj', hp: 60, attack: 8, armor: 1, range: 0, reload: 1, speed: 1.95,
      vision: 6, time: 16, cost: { food: 60, gold: 40 }, siege: 0.8,
      desc: 'Šermíř s katanou. Seká nejrychleji ze všech, na budovy je slabý.',
    },
    kibamusa: { ...RIDER, name: 'Kibamuša', cost: { food: 65 }, desc: 'Lehký jezdec s kopím a praporcem na zádech. Slabší v boji, ale levnější než jezdci jiných zemí.' },
    // huge = zvíře velké jako stroj: nevleze na věž ani do posádky; reach = kam dosáhne ze středu těla; stomp = při úderu zraní i ostatní nepřátele do range políček od cíle, dostanou díl part
    slon: {
      name: 'Bojový slon', hp: 380, attack: 20, armor: 2, range: 0, reload: 2, speed: 1.4,
      vision: 7, time: 30, cost: { food: 200, gold: 120 }, siege: 3.5, mounted: true, huge: true, level: 2, reach: 1.15, stomp: { range: 1.2, part: 0.5 },
      desc: 'Obrovské zvíře s věžičkou na hřbetě. Jedním úderem zraní víc nepřátel najednou a boří budovy. Je pomalejší než pěšák a nevleze na věž.',
    },
  };

  // Stromy vylepšení: každá země má vlastní, zatím jen České království. country = čí strom to je,
  // needs = políčko, na které navazuje (musí být hotové dřív), time = sekundy zkoumání v městském centru.
  // player mění čísla celé země: gather násobí rychlost sběru suroviny, luck je šance na kus navíc z každého
  // vytěženého kusu (z ložiska neubyde), build a train násobí rychlost stavby a výcviku, carry přidává do nůše.
  // units a buildings mění vlastnosti jednotek a budov: { who, mul, add }.
  VV.SKILLS = {
    krumpace: {
      name: 'Ostré krumpáče', country: 'cz', needs: null, time: 25, cost: { food: 100, wood: 50 },
      desc: 'Zlato se těží o 5 % rychleji', player: { gather: { gold: 1.05 } },
    },
    zila: {
      name: 'Bohatá žíla', country: 'cz', needs: 'krumpace', time: 35, cost: { food: 120, wood: 100 },
      desc: 'Z každého kusu zlata má vesničan šanci 25 % na další zadarmo', player: { luck: { gold: 0.25 } },
    },
  };
  const every = (country) => !!VV.COUNTRIES[country].everything;
  VV.skillsOf = (country) => Object.keys(VV.SKILLS).filter((id) => every(country) || VV.SKILLS[id].country === country);
  VV.canBuild = (country, building) => { const only = VV.BUILDINGS[building].country; return !only || only === country || every(country); };

  // 'unique', 'rider', 'knight' (těžká jízda), 'wagon' (stroj s posádkou), 'beast' a 'priest' znamenají jednotku podle země. Vrací seznam: prázdný, když ji země nemá.
  const SLOTS = ['unique', 'rider', 'knight', 'wagon', 'beast', 'priest'];
  VV.unitTypes = (country, t) => (!SLOTS.includes(t) ? [t] : (every(country) ? Object.values(VV.COUNTRIES) : [VV.COUNTRIES[country]]).map((c) => c[t]).filter(Boolean));
  VV.trainsIn = (country, building) => VV.BUILDINGS[building].trains.flatMap((t) => VV.unitTypes(country, t));

  // Podle které země jednotka nebo budova vypadá: u obyčejné země podle ní samé, u testovací podle té, odkud pochází. look = podoba vesničana.
  const PLAIN = Object.keys(VV.COUNTRIES).filter((k) => !every(k));
  VV.styleOf = (country, type, look = 0) => (!every(country) ? country : VV.COUNTRIES[country].looks[type] || PLAIN.find((k) => SLOTS.some((s) => VV.COUNTRIES[k][s] === type)) || PLAIN[look % PLAIN.length]);
})(globalThis.VV = globalThis.VV || {});
