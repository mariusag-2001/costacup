// All poengberegning. Ren funksjon av data, uten skjermkode.
(function () {
  const ROUNDS = ['r1', 'r2', 'r3'];
  const PIDS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
  const HOLES = Array.from({ length: 18 }, (_, i) => i + 1);

  const DEFAULTS = {
    cfg: { name: 'Costa Cup 2026', allowance: 100, teamA: 'Lag Rød', teamB: 'Lag Blå' },
    players: Object.fromEntries(PIDS.map((p, i) => [p, { name: i === 0 ? 'Marius' : 'Spiller ' + (i + 1), hcp: 18, team: i % 2 ? 'b' : 'a' }])),
    rounds: {
      r1: { day: 'Torsdag', course: 'lauro_ab', tee: 'yellow', format: 'best', g1: 'p1,p2,p3,p4', g2: 'p5,p6,p7,p8' },
      r2: { day: 'Fredag', course: 'guadalhorce', tee: 'yellow', format: 'sum', g1: 'p1,p2,p7,p8', g2: 'p3,p4,p5,p6' },
      r3: { day: 'Lørdag', course: 'calanova', tee: 'yellow', format: 'single', g1: 'p1,p2,p5,p6', g2: 'p3,p4,p7,p8' }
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
    for (const k of ['scores', 'comps', 'jokers', 'pins']) d[k] = raw[k] || {};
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
    const ld = rd.ld ? nums(rd.ld).filter(Boolean)
      : (c.ld || [par5.find(h => h <= 9), par5.find(h => h > 9)]).filter(Boolean);
    return { name: c.name, note: c.note, tee, par, si, parTotal, len: tee.len, par3, ld };
  }

  function playingHcp(d, r, p) {
    const c = card(d, r);
    const hcp = Number(d.players[p].hcp) || 0;
    const course = hcp * c.tee.slope / 113 + (c.tee.cr - c.parTotal);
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
      fw: 0, fwHoles: 0, gir: 0, girHoles: 0, three: 0, pen: 0, front: 0, back: 0, pickups: 0 };
    for (const h of HOLES) {
      const s = score(d, r, p, h);
      if (!done(s)) continue;
      const pts = points(d, r, p, h, c, ph), par = c.par[h - 1];
      t.thru++; t.pts += pts; t.pen += s.pen || 0;
      if (h <= 9) t.front += pts; else t.back += pts;
      if (s.x) { t.pickups++; continue; }
      t.gross += s.g; t.par += par;
      if (s.g <= par - 2 || s.g === 1) t.eagles++;
      else if (s.g === par - 1) t.birdies++;
      else if (s.g === par) t.pars++;
      if (s.p != null) {
        t.putts += s.p; t.puttHoles++; t.girHoles++;
        if (s.g - s.p <= par - 2) t.gir++;
        if (s.p >= 3) t.three++;
      }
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

  const group = (d, r, g) => String(d.rounds[r][g] || '').split(',').filter(p => PIDS.includes(p));
  const groupOf = (d, r, p) => group(d, r, 'g2').includes(p) ? 'g2' : 'g1';

  // Lagkamper (matchplay på stablefordpoeng).
  function matches(d, r) {
    const fmt = d.rounds[r].format, list = [];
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

  function teamScore(d) {
    const t = { a: 0, b: 0, projA: 0, projB: 0 };
    for (const r of ROUNDS) for (const m of matches(d, r)) {
      t.a += m.ptsA; t.b += m.ptsB; t.projA += m.projA; t.projB += m.projB;
    }
    return t;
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

  window.Golf = { ROUNDS, PIDS, HOLES, build, card, playingHcp, strokes, score, done, points, jokerHole,
    roundStats, standings, group, groupOf, matches, teamScore, skins, snake };
})();
