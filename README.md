# Velké války

Strategie v reálném čase ve stylu Age of Empires 2. Běží v prohlížeči, nic se neinstaluje.

## Spuštění

Stáhni repozitář a otevři `index.html` v prohlížeči.

## Co hra umí

- Izometrický pohled shora, náhodná mapa s lesy a jezery, mlha války a minimapa.
- **Tři země**, každá má vlastní vzhled budov, bonus a zvláštní jednotku:

  | Země | Bonus | Zvláštní jednotka |
  | --- | --- | --- |
  | České království | zlato o 25 % rychleji | Cepník |
  | Francouzské království | jídlo o 25 % rychleji | Kušník |
  | Osmanská říše | výcvik vojáků o 25 % rychleji | Janičář |

- **Tři budovy**: Městské centrum (vesničané, sklad surovin, obrana), Dům (+5 obyvatel), Kasárna (vojáci).
- Stavba po krocích: výkop, zdi v lešení, krov, krytina; u větších budov pracuje jeřáb.
- Vesničané a vesničanky ve čtyřech podobách pro každou zemi, s nářadím a nákladem.
- Tři suroviny: jídlo, dřevo a zlato.
- Počítačový protivník, který hraje podle stejných pravidel. Vyhrává ten, kdo zničí všechny budovy soupeře.

## Ovládání

| Vstup | Akce |
| --- | --- |
| Levé tlačítko, tažení | označit jednotky |
| Dvojklik na jednotku | označit všechny stejného druhu na obrazovce |
| Pravé tlačítko | jít, sbírat, stavět, útočit; u budovy nastaví shromaždiště |
| Šipky, okraj obrazovky, prostřední tlačítko | posun mapy |
| Kolečko | přiblížení |
| Q W E | tlačítka v panelu (stavba, výcvik) |
| A / S | útočný pochod / zastavit |
| H / I / M | městské centrum / nečinný vesničan / celé vojsko |
| Shift + 1 až 9 | uložit skupinu, samotné číslo ji vyvolá |
| Esc | pauza a nápověda |

Na dotyku: ťuknutí označí a pošle, tažení posouvá mapu, dva prsty přibližují.

## Kód

| Soubor | Obsah |
| --- | --- |
| `js/data.js` | země, budovy, jednotky, ceny; tady se hra vyvažuje |
| `js/map.js` | generování mapy a hledání cesty |
| `js/sim.js` | pravidla hry, nezávislá na prohlížeči |
| `js/ai.js` | počítačový protivník |
| `js/sprites.js` | grafika budov, jednotek a přírody kreslená kódem |
| `js/render.js` | vykreslování světa |
| `js/ui.js`, `js/main.js` | ovládání, panel, menu |

Testy pravidel (Node 20 a novější): `node --test tests/sim.test.js`
