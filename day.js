// Dagens vinkler, flightkampen og kortet til GolfBox. Alt regnes ut av vanlig scoreføring.
(function () {
  const G = window.Golf;
  const sum = a => a.reduce((x, y) => x + y, 0);
  const nb = (n, dec = 1) => n.toFixed(dec).replace('.', ',');

  // Offisielt kort: 100 % banehandicap, ingen joker. Plukket opp føres som netto dobbeltbogey.
  function official(d, r, p) {
    const c = G.card(d, r);
    const idx = G.startIndex(d, p);
    const ch = idx === null ? 0 : Math.round(idx * c.tee.slope / 113 + (c.tee.cr - c.parTotal));
    const holes = G.HOLES.map(h => {
      const s = G.score(d, r, p, h), par = c.par[h - 1], n = G.strokes(ch, c.si[h - 1]);
      if (!G.done(s)) return { h, par, si: c.si[h - 1], n, gross: null, pts: null };
      const gross = s.x ? par + 2 + n : s.g;
      return { h, par, si: c.si[h - 1], n, gross, picked: !!s.x, pts: s.x ? 0 : Math.max(0, 2 + par + n - s.g) };
    });
    const total = (list, k) => sum(list.map(x => x[k] || 0));
    return { ch, holes, out: total(holes.slice(0, 9), 'gross'), in: total(holes.slice(9), 'gross'),
      gross: total(holes, 'gross'), pts: total(holes, 'pts'), thru: holes.filter(x => x.gross !== null).length };
  }

  function dayPlayer(d, r, p) {
    const c = G.card(d, r), ph = G.playingHcp(d, r, p), t = G.roundStats(d, r, p), gl = G.grossLine(d, r, p);
    const pts = G.HOLES.map(h => G.points(d, r, p, h, c, ph, true));
    const part = list => list.every(h => pts[h - 1] !== null) && list.length ? sum(list.map(h => pts[h - 1])) : null;
    let streak = 0, run = 0, bounce = 0, blow = null;
    G.HOLES.forEach(h => {
      const v = pts[h - 1];
      run = v !== null && v >= 2 ? run + 1 : 0;
      streak = Math.max(streak, run);
      if (h > 1 && pts[h - 2] === 0 && v >= 2) bounce++;
      const s = G.score(d, r, p, h);
      if (G.done(s) && !s.x) {
        const over = s.g - c.par[h - 1];
        if (!blow || over > blow.over) blow = { h, over, g: s.g };
      }
    });
    return { p, t, streak, bounce, blow,
      total: t.thru ? sum(pts.map(v => v || 0)) : null,
      front: part(G.HOLES.slice(0, 9)), back: part(G.HOLES.slice(9)),
      finish: part([16, 17, 18]), par3: part(c.par3), par5: part(G.HOLES.filter(h => c.par[h - 1] === 5)),
      // Brutto, putter og treff krever litt føring før det teller.
      gross: gl.thru === 18 ? gl.strokes : null,
      putts: t.puttHoles >= 9 ? t.putts / t.puttHoles * 18 : null,
      fw: t.fwHoles >= 6 ? t.fw / t.fwHoles * 100 : null,
      gir: t.girHoles >= 9 ? t.gir / t.girHoles * 100 : null,
      birdies: t.thru ? t.birdies + t.eagles : null };
  }

  const ANGLES = [
    ['total', 'Dagens beste', 'Hele runden', 'high', v => v + ' poeng'],
    ['front', 'Frontnieren', 'Hull 1–9', 'high', v => v + ' poeng'],
    ['back', 'Baknieren', 'Hull 10–18', 'high', v => v + ' poeng'],
    ['finish', 'Avslutteren', 'Hull 16–18', 'high', v => v + ' poeng'],
    ['gross', 'Brutto­mesteren', 'Færrest slag', 'low', v => v + ' slag'],
    ['par3', 'Par 3-kongen', 'Poeng på par 3', 'high', v => v + ' poeng'],
    ['par5', 'Par 5-kongen', 'Poeng på par 5', 'high', v => v + ' poeng'],
    ['birdies', 'Birdiejegeren', 'Flest birdier', 'high', v => v + ' stk', true],
    ['putts', 'Putteren', 'Putter per 18', 'low', v => nb(v)],
    ['fw', 'Rett i fairway', 'Fairwaytreff', 'high', v => Math.round(v) + ' %'],
    ['gir', 'Greentreffer', 'Green på regulering', 'high', v => Math.round(v) + ' %', true],
    ['streak', 'Maskinen', 'Flest hull på rad med minst 2 poeng', 'high', v => v + ' hull', true],
    ['bounce', 'Tilbake på hesten', 'Godt hull rett etter null poeng', 'high', v => v + ' ganger', true]
  ];

  function pick(rows, key, dir, skipZero) {
    const list = rows.filter(x => x[key] !== null && x[key] !== undefined);
    if (!list.length) return null;
    const vals = list.map(x => x[key]);
    const value = dir === 'high' ? Math.max(...vals) : Math.min(...vals);
    if (skipZero && value === 0) return null;
    return { value, who: list.filter(x => x[key] === value).map(x => x.p) };
  }

  function dayBoard(d, r) {
    const players = G.group(d, r, 'g1').concat(G.group(d, r, 'g2'));
    const rows = players.map(p => dayPlayer(d, r, p)).filter(x => x.t.thru);
    const angles = [], wins = {};
    for (const [key, title, sub, dir, fmt, skipZero] of ANGLES) {
      const w = pick(rows, key, dir, skipZero);
      if (!w) continue;
      angles.push({ key, title, sub, who: w.who, text: fmt(w.value) });
      if (key !== 'total') w.who.forEach(p => { wins[p] = (wins[p] || 0) + 1; });
    }
    const shame = [];
    const add = (title, sub, rowsIn, key, dir, fmt, skipZero) => {
      const w = pick(rowsIn, key, dir, skipZero);
      if (w) shame.push({ title, sub, who: w.who, text: fmt(w.value) });
    };
    add('Dagens jumbo', 'Færrest poeng', rows, 'total', 'low', v => v + ' poeng');
    add('Smellen', 'Verste enkelthull', rows.map(x => ({ p: x.p, v: x.blow && x.blow.over > 0 ? x.blow.over : null })), 'v', 'high', v => '+' + v + ' over par');
    add('Treputteren', 'Flest treputter', rows.map(x => ({ p: x.p, v: x.t.three })), 'v', 'high', v => v + ' stk', true);
    add('Vannbæreren', 'Flest straffeslag', rows.map(x => ({ p: x.p, v: x.t.pen })), 'v', 'high', v => v + ' stk', true);
    add('Skogvokteren', 'Færrest fairwaytreff', rows, 'fw', 'low', v => Math.round(v) + ' %');
    add('Plukkeren', 'Flest hull plukket opp', rows.map(x => ({ p: x.p, v: x.t.pickups })), 'v', 'high', v => v + ' hull', true);
    if (r === G.ROUNDS[0]) {
      const b = G.beer(d);
      if (b) shame.unshift({ title: 'Pilsregningen', sub: b.final ? 'Mest slag på dag 1. Spanderer pils på alle' : 'Foreløpig: mest slag. Spanderer pils på alle', who: b.who,
        text: b.final ? b.strokes + ' slag' : (b.over > 0 ? '+' : '') + b.over + ' over par etter ' + b.thru + ' hull' });
    }
    const allround = Object.entries(wins).sort((a, b) => b[1] - a[1]);
    return { rows, angles, shame, allround };
  }

  // Flight mot flight, bare på hull alle åtte har ført, så ingen får forsprang av å ligge foran.
  function flightBattle(d, r) {
    const c = G.card(d, r);
    const a = G.group(d, r, 'g1'), b = G.group(d, r, 'g2'), all = a.concat(b);
    const holes = G.HOLES.filter(h => all.every(p => G.done(G.score(d, r, p, h))));
    const stat = ps => {
      const t = { pts: 0, birdies: 0, pars: 0, putts: 0, puttN: 0, fw: 0, fwN: 0, pen: 0 };
      for (const p of ps) for (const h of holes) {
        const s = G.score(d, r, p, h), par = c.par[h - 1];
        t.pts += G.points(d, r, p, h, c, undefined, true);
        t.pen += s.pen || 0;
        if (s.x) continue;
        if (s.g < par) t.birdies++; else if (s.g === par) t.pars++;
        if (s.p != null) { t.putts += s.p; t.puttN++; }
        if (par > 3 && s.fw != null) { t.fw += s.fw; t.fwN++; }
      }
      return t;
    };
    const x = stat(a), y = stat(b), lines = [];
    const line = (label, u, v, low, fmt = n => n) => {
      if (u === null || v === null) return;
      const win = u === v ? 0 : (u > v) !== !!low ? 1 : 2;
      lines.push({ label, a: fmt(u), b: fmt(v), win });
    };
    if (holes.length) {
      line('Stablefordpoeng', x.pts, y.pts);
      line('Birdier', x.birdies, y.birdies);
      line('Par', x.pars, y.pars);
      line('Putter per hull', x.puttN ? x.putts / x.puttN : null, y.puttN ? y.putts / y.puttN : null, true, n => nb(n, 2));
      line('Fairwaytreff', x.fwN ? x.fw / x.fwN * 100 : null, y.fwN ? y.fw / y.fwN * 100 : null, false, n => Math.round(n) + ' %');
      line('Straffeslag', x.pen, y.pen, true);
    }
    const score = side => sum(lines.map(l => l.win === side ? 1 : l.win === 0 ? 0.5 : 0));
    return { a, b, holes: holes.length, lines, scoreA: score(1), scoreB: score(2) };
  }

  // Dagens vanskeligste og letteste hull.
  function holeRank(d, r) {
    const c = G.card(d, r);
    return G.HOLES.map(h => {
      const v = G.PIDS.map(p => G.score(d, r, p, h)).filter(s => G.done(s) && !s.x).map(s => s.g - c.par[h - 1]);
      return v.length >= 4 ? { h, par: c.par[h - 1], avg: sum(v) / v.length } : null;
    }).filter(Boolean).sort((a, b) => b.avg - a.avg);
  }

  Object.assign(G, { official, dayBoard, flightBattle, holeRank });
})();
