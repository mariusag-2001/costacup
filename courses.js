// Banekort (par, indeks, lengder, rating/slope) hentet fra GolfPass 09.12.2026 og kontrollert hull for hull.
// ld = ett hull med lengste drive (par 5), ctp = ett par 3-hull med nærmest flagget. Maks ett hull av hver per runde.
(function () {
  const split = s => s.split(',').map(Number);
  const yd = s => split(s).map(v => Math.round(v * 0.9144));

  // Hullbilder (med avstander) fra klubbenes egne nettsider. Lenkes direkte, ingenting kopieres.
  const LU = 'https://laurogolf.com/wp-content/uploads/', LT = 'rrfj3yffudxcb88s3w05pbn1tkvbtam888rw9usykg';
  const th = n => `${LU}elementor/thumbs/hoyo-${n}-${LT}.jpg`, fu = f => `${LU}2026/07/${f}.jpg`;
  const LAURO_IMG = { A: [fu('hoyo1'), fu('hoyo-2'), th(3), fu('hoyo-4'), th(5), th(6), fu('hoyo-7'), th(8), th(9)],
    B: [fu('hoyo-10'), fu('hoyo-11'), fu('hoyo-12'), fu('hoyo-13'), th(14), th(15), fu('hoyo-16'), th(17), fu('hoyo-18')] };
  const GUADALHORCE_IMG = Array.from({ length: 18 }, (_, i) => `https://guadalhorce.com/wp-content/uploads/Hoyo_${i + 1}_hoyo.png`);
  const CALANOVA_IMG = Array.from({ length: 18 }, (_, i) => `https://www.calanovagolf.es/web/img/hoyos/hoyo-${i + 1}.jpg`);

  // Lauro har tre nihullssløyfer (A, B, C). Indeksen avhenger av kombinasjonen.
  const nine = {
    A: { par: split('4,3,4,3,5,4,5,4,4'), white: split('303,132,335,152,512,398,559,307,322'), yellow: split('303,125,303,152,463,398,505,307,322') },
    B: { par: split('4,3,4,5,3,4,4,5,4'), white: split('328,119,307,549,183,342,421,500,329'), yellow: split('328,119,307,549,158,342,372,500,329') },
    C: { par: split('5,4,3,4,4,4,4,3,5'), white: split('470,331,195,349,354,311,308,144,487'), yellow: split('436,331,164,332,342,311,308,144,476') }
  };
  function lauro(name, a, b, si, white, yellow, ld, ctp) {
    return {
      name, note: 'Gul = Gold-teen (CR 71,1 / slope 133 på 1+2), hvit = White (73,0 / 132). Sjekk at klubben starter dere på riktig sløyfekombinasjon.', ld, ctp,
      par: nine[a].par.concat(nine[b].par), si: split(si),
      img: LAURO_IMG[a] && LAURO_IMG[b] ? LAURO_IMG[a].concat(LAURO_IMG[b]) : null,
      tees: {
        yellow: { label: 'Gul', cr: yellow[0], slope: yellow[1], len: nine[a].yellow.concat(nine[b].yellow) },
        white: { label: 'Hvit', cr: white[0], slope: white[1], len: nine[a].white.concat(nine[b].white) }
      }
    };
  }

  window.COURSES = {
    lauro_ab: lauro('Lauro Golf (sløyfe 1 + 2)', 'A', 'B', '14,18,10,6,8,4,2,12,16,13,15,11,1,7,17,5,9,3', [73.0, 132], [71.1, 133], [5], [11]),
    lauro_bc: lauro('Lauro Golf (sløyfe 2 + 3)', 'B', 'C', '13,15,11,1,7,17,5,9,3,12,18,6,2,8,14,16,10,4', [72.4, 134], [70.8, 132], [4], [12]),
    lauro_ca: lauro('Lauro Golf (sløyfe 3 + 1)', 'C', 'A', '11,17,5,1,7,13,15,9,3,14,18,10,6,8,4,2,12,16', [72.1, 131], [70.0, 133], [9], [13]),
    guadalhorce: {
      name: 'Real Guadalhorce Golf',
      note: '', ld: [7], ctp: [17], img: GUADALHORCE_IMG, map: 'https://guadalhorce.com/wp-content/uploads/mapa-nuevo-recorrido-1.jpg',
      par: split('4,3,4,5,3,4,5,4,4,5,4,5,3,4,4,4,3,4'),
      si: split('14,17,16,18,15,10,8,2,4,5,1,12,11,9,7,13,6,3'),
      tees: {
        yellow: { label: 'Gul', cr: 72.0, slope: 135, len: yd('350,135,364,471,156,340,513,440,374,546,428,503,187,395,388,332,173,423') },
        white: { label: 'Hvit', cr: 73.6, slope: 134, len: yd('359,139,393,486,160,340,517,453,404,565,449,519,202,409,420,338,194,445') }
      }
    },
    calanova: {
      name: 'Calanova Golf Club', note: '', ld: [9], ctp: [13], img: CALANOVA_IMG,
      par: split('5,4,4,4,4,3,4,3,5,5,4,4,3,5,4,4,3,4'),
      si: split('9,5,13,11,1,7,15,17,3,6,4,18,12,2,8,10,16,14'),
      tees: {
        yellow: { label: 'Gul', cr: 71.5, slope: 136, len: split('487,350,327,311,368,163,339,146,434,455,349,251,150,528,291,374,146,304') },
        white: { label: 'Hvit', cr: 72.1, slope: 136, len: split('487,350,327,311,424,163,339,146,434,455,386,251,150,528,291,374,146,304') }
      }
    }
  };
})();
