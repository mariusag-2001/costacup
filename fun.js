// Premier som avsløres når runden er ferdig, og birdie-utfordringer. Ren logikk, ingen skjermkode.
(function () {
  const G = window.Golf;
  const DARE_MIN = 10, DARE_CAP = 3;
  const KEYS = ['ld', 'ctp', 'net', 'gross'];

  // ---------- Premier ----------
  function pool(d) {
    return String(d.cfg.prizePool || '').split('\n').map(x => x.trim()).filter(Boolean).map(line => {
      const any = line.startsWith('@*'), team = !any && line.startsWith('@');
      return { text: line.replace(/^@\*?/, ''), pick: any ? 'any' : team ? 'team' : '' };
    });
  }

  const players = (d, r) => G.group(d, r, 'g1').concat(G.group(d, r, 'g2'));
  const finished = (d, r, p) => G.HOLES.every(h => G.done(G.score(d, r, p, h)));
  const roundDone = (d, r) => players(d, r).length > 0 && players(d, r).every(p => finished(d, r, p));

  function lastT(d, r) {
    let t = 0;
    for (const p of G.PIDS) for (const h of G.HOLES) t = Math.max(t, G.score(d, r, p, h)?.t || 0);
    return t;
  }

  function winners(d, r) {
    const c = G.card(d, r), out = {};
    const ld = c.ld[0] && d.comps[r]?.[`h${c.ld[0]}_ld`];
    if (ld) out.ld = { label: `Lengste drive (hull ${c.ld[0]})`, pids: [ld.pid], detail: `${ld.d} m` };
    const ctp = c.ctp[0] && d.comps[r]?.[`h${c.ctp[0]}_ctp`];
    if (ctp) out.ctp = { label: `Nærmest flagget (hull ${c.ctp[0]})`, pids: [ctp.pid], detail: `${ctp.d} m` };
    const b = G.dayBoard(d, r);
    const net = b.angles.find(x => x.key === 'total');
    if (net) out.net = { label: 'Dagens beste (netto)', pids: net.who, detail: net.text };
    const gross = b.angles.find(x => x.key === 'gross');
    if (gross) out.gross = { label: 'Færrest slag (brutto)', pids: gross.who, detail: gross.text };
    return out;
  }

  // Trekningen er den samme på alle telefoner (fast frø), så ingen kan skrive forskjellig resultat.
  function draw(d, r) {
    const list = pool(d);
    if (!list.length) return {};
    let h = 2166136261;
    for (const ch of 'costacup-' + r) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    let a = h >>> 0;
    const rnd = () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const idx = list.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    return Object.fromEntries(KEYS.map((k, i) => [k, list[idx[i % idx.length]]]));
  }

  function prizeSnapshot(d, r) {
    const w = winners(d, r), dr = draw(d, r), items = {};
    for (const k of KEYS) if (w[k] && dr[k]) items[k] = { label: w[k].label, pids: w[k].pids, detail: w[k].detail, text: dr[k].text, pick: dr[k].pick };
    const closed = Number(d.prizes?.[r]?.closed);
    return { t: closed > 1 ? closed : lastT(d, r) || Date.now(), items };
  }

  function prizes(d, r) {
    const st = d.prizes?.[r] || {};
    const ps = players(d, r);
    const revealed = !!st.closed || roundDone(d, r);
    return { revealed, closed: !!st.closed, picks: st.pick || {}, done: ps.filter(p => finished(d, r, p)).length, total: ps.length,
      items: revealed ? (st.snap?.items || prizeSnapshot(d, r).items) : null };
  }

  // ---------- Birdie-utfordringer ----------
  function slots(d) {
    const out = [];
    for (const r of G.ROUNDS) {
      const c = G.card(d, r);
      for (const p of G.PIDS) for (const h of G.HOLES) {
        if (G.isSecond(d, r, p)) continue;
        const s = G.score(d, r, p, h);
        if (!G.done(s) || s.x || s.g > c.par[h - 1] - 1) continue;
        const two = s.g <= c.par[h - 1] - 2 || s.g === 1;
        for (let i = 1; i <= (two ? 2 : 1); i++) out.push({ id: `${r}_${p}_h${h}_${i}`, r, p, h, i, eagle: two });
      }
    }
    return out;
  }

  function dares(d, now = Date.now()) {
    return slots(d).map(s => {
      const rec = d.dares?.[s.id] || {};
      const to = rec.to && d.players[rec.to] ? rec.to : null;
      const o = Object.assign({}, s, { to, kind: rec.kind === 'chug' ? 'chug' : 'shot', t: Number(rec.t) || 0, sent: Number(rec.sent) || 0, ok: Number(rec.ok) || 0, alk: !!rec.alk });
      if (!to) return Object.assign(o, { status: 'pick' });
      o.deadline = o.t + DARE_MIN * 60000;
      o.doubled = o.sent ? o.sent > o.deadline : now > o.deadline;
      o.status = o.ok ? 'done' : o.sent ? 'confirm' : now > o.deadline ? 'late' : 'wait';
      return o;
    });
  }

  const targets = (d, p, any) => G.PIDS.filter(x => x !== p && (any || d.players[x].team !== d.players[p].team));
  const dareUsed = (d, to, r) => dares(d).filter(x => x.to === to && x.r === r).length;

  // ---------- Ølregel: 2 pils = 1 slag av på totalen, trukket først når runden er ferdig ----------
  // Slagene i de vanlige tabellene røres aldri. Fratrekket per runde gjelder pilsene tatt den dagen
  // (Tor/Fre/Lør), og settes inn når alle har ført hull 18 (eller admin avslutter runden).
  function beerRule(d) {
    const b = G.beers(d);
    return G.PIDS.map(p => {
      let beers = 0, applied = 0, pending = 0, strokes = 0, over = 0, thru = 0;
      const per = G.ROUNDS.map(r => {
        const gl = G.grossLine(d, r, p), n = b.per[p].days[r], cut = Math.floor(n / 2), final = G.prizes(d, r).revealed;
        beers += n; strokes += gl.strokes; over += gl.over; thru += gl.thru;
        if (final) applied += cut; else pending += cut;
        return { r, beers: n, cut, final, strokes: gl.strokes, thru: gl.thru };
      });
      return { p, per, beers, applied, pending, strokes, over, thru, adjStrokes: strokes - applied, adjOver: over - applied };
    });
  }

  Object.assign(G, { prizes, prizeSnapshot, dares, targets, dareUsed, beerRule, dareMin: DARE_MIN, dareCap: DARE_CAP });
})();
