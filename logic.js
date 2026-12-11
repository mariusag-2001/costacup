// All poengberegning. Ren funksjon av data, uten skjermkode.
(function () {
  const ROUNDS = ['r1', 'r2', 'r3'];
  const PIDS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
  const HOLES = Array.from({ length: 18 }, (_, i) => i + 1);

  // Lag 1 (a) = Skoda, lag 2 (b) = Tesla. Hcp tomt = ingen slag på dag 1; dag 2 og 3 regnes ut fra dag 1.
  const NAMES = [['Marius', 'b'], ['Ørjan', 'b'], ['Jonas', 'b'], ['Petter Ø', 'b'], ['Mikkel', 'a'], ['Truls', 'a'], ['Petter S', 'a'], ['Bjarte', 'a']];
  const DEFAULTS = {
    cfg: { name: 'Costa Cup 2026', allowance: 100, teamA: 'Lag Skoda', teamB: 'Lag Tesla',
      // En premie per linje. @ = vinneren velger en på det andre laget, @* = hvem som helst.
      prizePool: [
        '@Velg en på det andre laget som må ta en shot',
        '@Velg en på det andre laget som går med valgfritt hodeplagg i kveld (resten av gruppen velger plagget)',
        '@Velg en på det andre laget som må hoppe i bassenget ved huset',
        '@*Velg en valgfri spiller som må ta en shot',
        'Få en øl av hver person på det andre laget'
      ].join('\n') },
    players: Object.fromEntries(PIDS.map((p, i) => [p, { name: NAMES[i][0], hcp: '', team: NAMES[i][1] }])),
    rounds: {
      r1: { day: 'Torsdag', course: 'lauro_ab', tee: 'yellow', format: 'team', g1: 'p1,p2,p3,p4', g2: 'p5,p6,p7,p8' },
      r2: { day: 'Fredag', course: 'guadalhorce', tee: 'yellow', format: 'none', g1: 'p1,p2,p7,p8', g2: 'p3,p4,p5,p6' },
      r3: { day: 'Lørdag', course: 'calanova', tee: 'yellow', format: 'none', g1: 'p1,p2,p5,p6', g2: 'p3,p4,p7,p8' }
    }
  };

  function merge(base, over) {
    if (!over || typeof over !== 'object') return structuredClone(base);
    const out = structuredClone(base);
    for (const [k, v] of Object.entries(over)) {
      if (v === undefined || v === null) continue;
      out[k] = v && typeof v === 'object' && out[k] && typeof out[k] === 'object' ? merge(out[k], v) : v;
    }
    return out;
  }

  function build(raw) {
    const d = merge(DEFAULTS, { cfg: raw.cfg, players: raw.players, rounds: raw.rounds });
    for (const k of ['scores', 'comps', 'jokers', 'pins', 'chat', 'beers', 'prizes', 'dares', 'holeimg']) d[k] = raw[k] || {};
    return d;
  }

  const nums = s => String(s || '').split(',').map(Number);

  function card(d, r) {
    const rd = d.rounds[r];
    const c = window.COURSES[rd.course] || window.COURSES.calanova;
    const tee = c.tees[rd.tee] || c.tees.yellow;
    const par = rd.par && nums(rd.par).length === 18 ? nums(rd.par) : c.par;
    const si = rd.si && nums(rd.si).length === 18 ? nums(rd.si) : c.si;
    const parTotal = par.reduce((a, b) => a + b, 0);
    const par3 = HOLES.filter(h => par[h - 1] === 3);
    const par5 = HOLES.filter(h => par[h - 1] === 5);
    // Maks ett hull per runde på lengste drive og ett på nærmest flagget.
    const ld = (rd.ld ? nums(rd.ld) : (c.ld || [par5[0]])).filter(Boolean).slice(0, 1);
    const ctp = (rd.ctp ? nums(rd.ctp) : (c.ctp || [par3[0]])).filter(Boolean).slice(0, 1);
    return { key: rd.course, img: c.img || null, map: c.map || '', tees: c.tees, name: c.name, note: c.note, tee, par, si, parTotal, len: tee.len, par3, ld, ctp };
  }

  // Slag på ett hull. Plukket opp teller som netto dobbeltbogey (par + 2 + handicapslag).
  function holeGross(d, r, p, h, c, ph) {
    const s = score(d, r, p, h);
    if (!done(s)) return null;
    return s.x ? c.par[h - 1] + 2 + strokes(ph, c.si[h - 1]) : s.g;
  }

  function grossLine(d, r, p) {
    const c = card(d, r), ph = playingHcp(d, r, p);
    let thru = 0, g = 0, par = 0;
    for (const h of HOLES) {
      const v = holeGross(d, r, p, h, c, ph);
      if (v === null) continue;
      thru++; g += v; par += c.par[h - 1];
    }
    return { thru, strokes: g, over: g - par };
  }

  // Hcp fra spilleren selv (dag 1). Tomt = ingen.
  function startIndex(d, p) {
    const v = d.players[p].hcp;
    return v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v);
  }

  // Dag 2 og 3: hcp regnes ut fra slagene på dag 1 (som en handicapdifferanse), 0 til 36.
  function derivedIndex(d, p) {
    const g = grossLine(d, ROUNDS[0], p);
    if (g.thru < 18) return null;
    const c = card(d, ROUNDS[0]);
    return Math.min(36, Math.max(0, Math.round((g.strokes - c.tee.cr) * 113 / c.tee.slope * 10) / 10));
  }

  function hcpIndex(d, r, p) {
    if (r === ROUNDS[0]) return startIndex(d, p);
    const o = d.players[p].hcp2;
    if (o !== '' && o != null && Number.isFinite(Number(o))) return Number(o);
    const v = derivedIndex(d, p);
    return v !== null ? v : startIndex(d, p);
  }

  // Spillehcp for én spiller alene (uten scramble-lagshcp).
  function indivHcp(d, r, p) {
    const idx = hcpIndex(d, r, p);
    if (idx === null) return 0;
    const c = card(d, r);
    const course = idx * c.tee.slope / 113 + (c.tee.cr - c.parTotal);
    return Math.round(course * (Number(d.cfg.allowance) || 100) / 100);
  }

  function strokes(ph, si) {
    if (ph >= 0) return Math.floor(ph / 18) + (si <= ph % 18 ? 1 : 0);
    return si > 18 + ph ? -1 : 0;
  }

  const score = (d, r, p, h) => d.scores[r]?.[p]?.['h' + h];
  const done = s => !!s && (s.x || s.g > 0);
  const jokerHole = (d, r, p) => d.jokers[r]?.[p]?.h || 0;

  // raw = uten joker.
  function points(d, r, p, h, c, ph, raw) {
    const s = score(d, r, p, h);
    if (!done(s)) return null;
    if (s.x) return 0;
    c = c || card(d, r);
    ph = ph ?? playingHcp(d, r, p);
    const pts = Math.max(0, 2 + c.par[h - 1] + strokes(ph, c.si[h - 1]) - s.g);
    return !raw && jokerHole(d, r, p) === h ? pts * 2 : pts;
  }

  function roundStats(d, r, p) {
    const c = card(d, r), ph = playingHcp(d, r, p);
    const t = { thru: 0, pts: 0, gross: 0, par: 0, ph, birdies: 0, eagles: 0, pars: 0, putts: 0, puttHoles: 0,
      fw: 0, fwHoles: 0, gir: 0, girHoles: 0, three: 0, front: 0, back: 0, pickups: 0 };
    for (const h of HOLES) {
      const s = score(d, r, p, h);
      if (!done(s)) continue;
      const pts = points(d, r, p, h, c, ph), par = c.par[h - 1];
      t.thru++; t.pts += pts;
      if (h <= 9) t.front += pts; else t.back += pts;
      if (s.x) { t.pickups++; continue; }
      t.gross += s.g; t.par += par;
      if (s.g <= par - 2 || s.g === 1) t.eagles++;
      else if (s.g === par - 1) t.birdies++;
      else if (s.g === par) t.pars++;
      if (s.p != null) { t.putts += s.p; t.puttHoles++; if (s.p >= 3) t.three++; }
      // Green i regulering: knappen «Green» hvis trykket, ellers regnet ut fra putter.
      const hit = s.gir != null ? !!s.gir : s.p != null ? s.g - s.p <= par - 2 : null;
      if (hit !== null) { t.girHoles++; if (hit) t.gir++; }
      if (par > 3 && s.fw != null) { t.fwHoles++; if (s.fw) t.fw++; }
    }
    return t;
  }

  function standings(d, rounds = ROUNDS) {
    return PIDS.map(p => {
      const per = rounds.map(r => roundStats(d, r, p));
      const sum = k => per.reduce((a, t) => a + t[k], 0);
      return { p, per, pts: sum('pts'), thru: sum('thru'), diff: sum('pts') - 2 * sum('thru') };
    }).sort((a, b) => b.diff - a.diff || b.pts - a.pts || b.thru - a.thru);
  }

  // Scramble: plass 1+2 og plass 3+4 i hver flight er lag. Begge på laget får samme score og lagshcp.
  const isScramble = (d, r) => d.rounds[r].format === 'scramble';
  function pairs(d, r) {
    const out = [];
    for (const g of ['g1', 'g2']) { const m = group(d, r, g); for (let i = 0; i < m.length; i += 2) out.push(m.slice(i, i + 2)); }
    return out;
  }
  const partner = (d, r, p) => isScramble(d, r) ? (pairs(d, r).find(x => x.includes(p))?.find(q => q !== p) || null) : null;
  const isSecond = (d, r, p) => isScramble(d, r) && pairs(d, r).some(x => x[1] === p);
  // Lagshcp i scramble: 35 % av laveste og 15 % av høyeste spillehcp.
  function playingHcp(d, r, p) {
    const q = partner(d, r, p), a = indivHcp(d, r, p);
    if (!q) return a;
    const b = indivHcp(d, r, q);
    return Math.round(0.35 * Math.min(a, b) + 0.15 * Math.max(a, b));
  }

  const group = (d, r, g) => String(d.rounds[r][g] || '').split(',').filter(p => PIDS.includes(p));
  const groupOf = (d, r, p) => group(d, r, 'g2').includes(p) ? 'g2' : 'g1';

  // Lagkamper (matchplay på stablefordpoeng).
  function matches(d, r) {
    const fmt = d.rounds[r].format, list = [];
    if (fmt === 'team' || fmt === 'none' || fmt === 'scramble') return list;
    for (const g of ['g1', 'g2']) {
      const m = group(d, r, g);
      const a = m.filter(p => d.players[p].team === 'a'), b = m.filter(p => d.players[p].team === 'b');
      if (!a.length || !b.length) continue;
      if (fmt === 'single') a.forEach((p, i) => b[i] && list.push({ g, a: [p], b: [b[i]], worth: 1 }));
      else list.push({ g, a, b, worth: 2 });
    }
    return list.map(m => {
      let up = 0, thru = 0, over = false;
      const c = card(d, r);
      for (const h of HOLES) {
        const side = ps => {
          const v = ps.map(p => points(d, r, p, h, c));
          if (v.some(x => x === null)) return null;
          return fmt === 'sum' ? v.reduce((x, y) => x + y, 0) : Math.max(...v);
        };
        const x = side(m.a), y = side(m.b);
        if (x === null || y === null) break;
        thru = h;
        up += Math.sign(x - y);
        if (Math.abs(up) > 18 - h) { over = true; break; }
      }
      if (thru === 18) over = true;
      const ptsA = !over ? 0 : up > 0 ? m.worth : up < 0 ? 0 : m.worth / 2;
      const ptsB = !over ? 0 : m.worth - ptsA;
      const projA = !thru ? 0 : up > 0 ? m.worth : up < 0 ? 0 : m.worth / 2;
      return Object.assign(m, { up, thru, over, ptsA, ptsB, projA, projB: thru ? m.worth - projA : 0 });
    });
  }

  // Lagkamp på dagen: samlet netto stableford og samlet slag over par. Ett lagpoeng for hver.
  function teamTotals(d, r) {
    const all = group(d, r, 'g1').concat(group(d, r, 'g2')), c = card(d, r);
    const holes = HOLES.filter(h => all.every(p => done(score(d, r, p, h))));
    const side = t => {
      let pts = 0, over = 0;
      for (const p of all.filter(x => d.players[x].team === t)) {
        const ph = playingHcp(d, r, p);
        for (const h of holes) { pts += points(d, r, p, h, c, ph, true); over += holeGross(d, r, p, h, c, ph) - c.par[h - 1]; }
      }
      return { pts, over };
    };
    const a = side('a'), b = side('b');
    const win = (x, y, low) => x === y ? 0.5 : (low ? x < y : x > y) ? 1 : 0;
    const got = holes.length ? win(a.pts, b.pts, false) + win(a.over, b.over, true) : 0;
    const over = holes.length === 18;
    return { holes: holes.length, a, b, over, ptsA: over ? got : 0, ptsB: over ? 2 - got : 0, projA: got, projB: holes.length ? 2 - got : 0 };
  }

  function teamScore(d) {
    const t = { a: 0, b: 0, projA: 0, projB: 0, possible: 0 };
    for (const r of ROUNDS) {
      if (d.rounds[r].format === 'team') {
        const x = teamTotals(d, r);
        t.a += x.ptsA; t.b += x.ptsB; t.projA += x.projA; t.projB += x.projB; t.possible += 2;
        continue;
      }
      for (const m of matches(d, r)) {
        t.a += m.ptsA; t.b += m.ptsB; t.projA += m.projA; t.projB += m.projB; t.possible += m.worth;
      }
    }
    return t;
  }

  // Dag 1: den med flest slag spanderer pils på alle.
  function beer(d) {
    const r = ROUNDS[0];
    const rows = PIDS.map(p => ({ p, g: grossLine(d, r, p) })).filter(x => x.g.thru);
    if (!rows.length) return null;
    const top = Math.max(...rows.map(x => x.g.over)), w = rows.filter(x => x.g.over === top);
    return { who: w.map(x => x.p), final: rows.length === PIDS.length && rows.every(x => x.g.thru === 18), strokes: w[0].g.strokes, over: top, thru: w[0].g.thru };
  }

  // Skins: laveste netto alene vinner hullet, uavgjort ruller videre.
  function skins(d, r) {
    const players = group(d, r, 'g1').concat(group(d, r, 'g2'));
    const c = card(d, r), won = {}, holes = {};
    let pot = 0;
    for (const h of HOLES) {
      if (!players.every(p => done(score(d, r, p, h)))) break;
      pot++;
      const nets = players.map(p => {
        const s = score(d, r, p, h);
        return { p, n: s.x ? 99 : s.g - strokes(playingHcp(d, r, p), c.si[h - 1]) };
      }).sort((a, b) => a.n - b.n);
      if (nets.length > 1 && nets[0].n < nets[1].n) {
        won[nets[0].p] = (won[nets[0].p] || 0) + pot;
        holes[h] = { p: nets[0].p, n: pot };
        pot = 0;
      }
    }
    return { won, holes, carry: pot };
  }

  // Slangen: den som treputtet sist i flighten.
  function snake(d, r, g) {
    let best = null;
    for (const p of group(d, r, g)) for (const h of HOLES) {
      const s = score(d, r, p, h);
      if (done(s) && s.p >= 3 && (!best || h > best.h || (h === best.h && s.t > best.t))) best = { p, h, t: s.t };
    }
    return best;
  }

  // Pils: hver pils er en egen linje med tidspunkt. Natt før kl. 05 teller på dagen før.
  const PARTY_SHIFT = 5 * 3600 * 1000;
  function partyDay(t) {
    const wd = new Date(t - PARTY_SHIFT).getDay();
    return wd === 4 ? 'r1' : wd === 5 ? 'r2' : wd === 6 ? 'r3' : 'other';
  }

  function beers(d, now = Date.now()) {
    const today = partyDay(now);
    const per = {};
    let total = 0;
    const team = { a: 0, b: 0 };
    const teamDays = { a: { r1: 0, r2: 0, r3: 0, other: 0 }, b: { r1: 0, r2: 0, r3: 0, other: 0 } };
    for (const p of PIDS) {
      const list = Object.values(d.beers?.[p] || {}).filter(x => x && x.t);
      const days = { r1: 0, r2: 0, r3: 0, other: 0 };
      list.forEach(x => { days[partyDay(x.t)]++; });
      per[p] = { total: list.length, days, today: today === 'other' ? 0 : days[today] };
      total += list.length;
      team[d.players[p].team] += list.length;
      for (const k of Object.keys(days)) teamDays[d.players[p].team][k] += days[k];
    }
    return { total, per, team, teamDays, today };
  }

  window.Golf = { ROUNDS, PIDS, HOLES, build, card, playingHcp, strokes, score, done, points, jokerHole,
    roundStats, standings, group, groupOf, matches, teamScore, teamTotals, beer, skins, snake,
    holeGross, grossLine, indivHcp, isScramble, pairs, partner, isSecond, startIndex, derivedIndex, hcpIndex, beers };
})();
