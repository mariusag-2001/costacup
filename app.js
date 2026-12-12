(function () {
  const G = window.Golf;
  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ME = 'golf:me:' + window.GOLF_CONFIG.trip;
  const SEEN = 'golf:chatseen:' + window.GOLF_CONFIG.trip;

  let d = G.build(Store.data);
  const ui = {
    me: localStorage.getItem(ME), tab: 'play', r: todayRound(), g: null, hole: 1, liveG: null,
    login: null, compOpen: null, holeSet: false, dayView: 'day', cardP: null, show: null, pickSel: {}
  };

  function todayRound() {
    const day = new Date().getDay();
    return day === 5 ? 'r2' : day === 6 || day === 0 ? 'r3' : 'r1';
  }
  const name = p => esc(d.players[p]?.name || p);
  const teamName = t => esc(t === 'a' ? d.cfg.teamA : d.cfg.teamB);
  const dot = p => `<i class="team ${d.players[p].team}"></i>`;
  const admin = () => ui.me === 'p1';
  const signed = n => (n > 0 ? '+' : '') + n;
  const half = n => String(n).replace('.5', '½').replace(/^0½/, '½');
  const who = list => list.map(name).join(', ');
  const pairLabel = p => { const q = G.partner(d, ui.r, p); return q ? `${name(p)} + ${name(q)}` : name(p); };

  // ---------- Innlogging ----------
  function viewLogin() {
    if (ui.login) {
      const has = !!d.pins[ui.login];
      return `<section class="card login"><h2>${name(ui.login)}</h2>
        <p>${has ? 'Skriv PIN-koden din.' : 'Velg en tallkode på fire siffer (ikke bankkoden din).'}</p>
        <input id="pin" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••">
        <button class="primary" data-act="pin">Logg inn</button>
        <button class="link" data-act="back">Tilbake</button><p id="pinmsg" class="warn"></p></section>`;
    }
    return `<section class="card login"><h2>Hvem er du?</h2>
      ${G.PIDS.map(p => `<button class="who" data-act="who" data-p="${p}">${dot(p)}${name(p)}<small>${d.players[p].hcp === '' ? '' : 'hcp ' + esc(d.players[p].hcp)}</small></button>`).join('')}
    </section>`;
  }

  // ---------- Spill ----------
  const roundTabs = () => `<div class="seg">${G.ROUNDS.map(r =>
    `<button class="${ui.r === r ? 'on' : ''}" data-act="round" data-r="${r}">${esc(d.rounds[r].day)}</button>`).join('')}</div>`;

  function firstOpenHole() {
    const m = G.group(d, ui.r, ui.g);
    return G.HOLES.find(h => !m.every(p => G.done(G.score(d, ui.r, p, h)))) || 18;
  }

  function compRow(h, type, label, unit) {
    const key = `h${h}_${type}`, cur = d.comps[ui.r]?.[key], open = ui.compOpen === key;
    return `<div class="comp"><div class="comphead"><b>${label}</b>
      <span>${cur ? `${name(cur.pid)} · ${esc(cur.d)} ${unit}` : 'Ingen registrert'}</span>
      <button data-act="compopen" data-key="${key}">${open ? 'Lukk' : 'Ny leder'}</button></div>
      ${open ? `<div class="compform"><select id="comp_p">${G.group(d, ui.r, ui.g).map(p => `<option value="${p}">${name(p)}</option>`).join('')}</select>
        <input id="comp_d" inputmode="decimal" placeholder="${unit === 'm' ? 'meter' : unit}">
        <button class="primary" data-act="compsave" data-key="${key}">Lagre</button>
        ${cur ? `<button class="link" data-act="compdel" data-key="${key}">Slett</button>` : ''}</div>` : ''}</div>`;
  }

  function playerCard(p, h, c) {
    const s = G.score(d, ui.r, p, h) || {}, ph = G.playingHcp(d, ui.r, p), par = c.par[h - 1];
    const n = G.strokes(ph, c.si[h - 1]), pts = G.points(d, ui.r, p, h, c, ph);
    const total = G.roundStats(d, ui.r, p).pts;
    const joker = G.jokerHole(d, ui.r, p), jokerHere = joker === h;
    const jokerFree = !joker || !G.done(G.score(d, ui.r, p, joker));
    const canJoker = !G.done(s) && (jokerHere || jokerFree);
    const chip = (act, val, label, on) => `<button class="chip ${on ? 'on' : ''}" data-act="${act}" data-p="${p}" data-v="${val}">${label}</button>`;
    return `<section class="card player ${jokerHere ? 'jokered' : ''}">
      <header>${dot(p)}<b>${pairLabel(p)}</b><small class="sh">${G.isScramble(d, ui.r) ? 'uten hcp' : 'spillehcp ' + ph}</small><span class="strokes" title="Handicapslag på hullet">${n > 0 ? '●'.repeat(n) : n < 0 ? '−1' : ''}</span>
        <span class="tot">${total} p</span></header>
      <div class="stepper">
        <button data-act="score" data-p="${p}" data-v="-1" aria-label="Ett slag mindre">−</button>
        <div class="val ${s.g && s.g < par ? 'under' : ''}">${s.x ? 'X' : s.g || '–'}</div>
        <button data-act="score" data-p="${p}" data-v="1" aria-label="Ett slag mer">+</button>
        <div class="pts">${pts === null ? '' : `<b>${pts}</b> poeng${jokerHere ? ' ×2' : ''}`}</div>
      </div>
      ${!G.done(s) ? `<button class="chip wide" data-act="par" data-p="${p}">Par (${par})</button>` : ''}
      <div class="row"><label>Putter</label>${[0, 1, 2, 3, 4].map(v => chip('putts', v, v === 4 ? '4+' : v, s.p === v)).join('')}</div>
      ${par > 3 ? `<div class="row"><label>Fairway</label>${chip('fw', 1, 'Truffet', s.fw === 1)}${chip('fw', 0, 'Bom', s.fw === 0)}</div>` : ''}
      <div class="row"><label>Green</label>${chip('gir', 1, 'Truffet green', s.gir === 1)}${chip('gir', 0, 'Bom', s.gir === 0)}</div>
      <div class="row"><label>Annet</label>
        ${G.done(s) ? `<button class="chip" data-act="clear" data-p="${p}">Fjern score</button>` : ''}
        ${chip('pickup', 1, 'Plukket opp', s.x)}
        ${canJoker || jokerHere ? `<button class="chip joker ${jokerHere ? 'on' : ''}" data-act="joker" data-p="${p}">${jokerHere ? 'Joker (fjern)' : 'Joker'}</button>` : ''}
      </div></section>`;
  }

  // Hullkort: bilde (valgfritt, lastes opp av gruppa), lengder for begge tee og hva som er igjen etter drive.
  function holeCard(c, h) {
    const par = c.par[h - 1], own = d.holeimg?.[c.key]?.['h' + h], img = own || c.img?.[h - 1];
    const len = t => c.tees[t]?.len?.[h - 1];
    const tees = ['yellow', 'white'].filter(t => len(t)).map(t => `<div class="${t}${c.tees[t] === c.tee ? ' mine' : ''}"><span>${c.tees[t].label}</span><b>${len(t)} m</b></div>`).join('');
    const L = len(Object.keys(c.tees).find(t => c.tees[t] === c.tee)) || c.len[h - 1];
    const left = par > 3 ? [200, 230, 260].filter(x => x < L - 40).map(x => `<span>${x} m ut: <b>${L - x} m igjen</b></span>`).join('') : '';
    const tags = (c.ld.includes(h) ? '<span class="tag">Lengste drive</span>' : '') + (c.ctp.includes(h) ? '<span class="tag">Nærmest flagget</span>' : '');
    const sl = G.group(d, ui.r, ui.g).filter(p => G.playingHcp(d, ui.r, p) > 0).map(p => ({ p, n: G.strokes(G.playingHcp(d, ui.r, p), c.si[h - 1]) })).filter(x => x.n > 0);
    return `<section class="card holecard">
      ${img ? `<a href="${img}" target="_blank" rel="noopener"><img class="himg" src="${img}" alt="Hull ${h}" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></a>` : ''}
      <div class="hrow"><div class="tees">${tees}</div><div class="hpar"><b>Par ${par}</b><small>Indeks ${c.si[h - 1]}</small></div></div>
      ${tags ? `<div class="tags">${tags}</div>` : ''}
      ${left ? `<div class="left">${left}</div>` : ''}
      ${sl.length ? `<div class="hstr">Slag på hullet: ${sl.map(x => `${name(x.p)} ${x.n}`).join(' · ')}</div>` : ''}
      <div class="hbtn">${c.map ? `<a class="link" href="${c.map}" target="_blank" rel="noopener">Banekart</a>` : ''}<label class="link">${own ? 'Bytt bilde' : img ? 'Bruk eget bilde' : 'Legg til bilde av hullet'}<input type="file" accept="image/*" data-himg="${c.key}|${h}" hidden></label>${own ? `<button class="link" data-act="himgdel" data-key="${c.key}" data-h="${h}">Fjern eget</button>` : ''}</div></section>`;
  }

  function resizeImage(file, max = 900) {
    return new Promise((ok, fail) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const k = Math.min(1, max / Math.max(im.width, im.height)), cv = document.createElement('canvas');
        cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url); ok(cv.toDataURL('image/jpeg', 0.62));
      };
      im.onerror = () => { URL.revokeObjectURL(url); fail(); };
      im.src = url;
    });
  }

  function viewPlay() {
    if (!ui.g) ui.g = G.groupOf(d, ui.r, ui.me);
    if (!ui.holeSet) { ui.hole = firstOpenHole(); ui.holeSet = true; }
    const c = G.card(d, ui.r), h = ui.hole, snake = G.snake(d, ui.r, ui.g);
    const comps = [];
    if (c.ctp.includes(h)) comps.push(compRow(h, 'ctp', 'Nærmest flagget', 'm'));
    if (c.ld.includes(h)) comps.push(compRow(h, 'ld', 'Lengste drive', 'm'));
    return `${roundTabs()}
      <div class="seg small">${['g1', 'g2'].map((g, i) => `<button class="${ui.g === g ? 'on' : ''}" data-act="group" data-g="${g}">Flight ${i + 1}</button>`).join('')}</div>
      <div class="holenav"><button data-act="hole" data-v="-1" ${h === 1 ? 'disabled' : ''} aria-label="Forrige hull">‹</button>
        <div><h2>Hull ${h}</h2><span>Par ${c.par[h - 1]} · Indeks ${c.si[h - 1]} · ${c.len[h - 1]} m</span><small>${esc(c.name)}</small></div>
        <button data-act="hole" data-v="1" ${h === 18 ? 'disabled' : ''} aria-label="Neste hull">›</button></div>
      <div class="strip">${G.HOLES.map(n => {
        const all = G.group(d, ui.r, ui.g).every(p => G.done(G.score(d, ui.r, p, n)));
        return `<button class="${n === h ? 'on' : ''} ${all ? 'done' : ''}" data-act="goto" data-v="${n}">${n}</button>`;
      }).join('')}</div>
      ${holeCard(c, h)}
      ${comps.join('')}
      ${G.group(d, ui.r, ui.g).filter(p => !G.isSecond(d, ui.r, p)).map(p => playerCard(p, h, c)).join('')}
      ${G.isScramble(d, ui.r) ? '<p class="muted center">Scramble: ett resultat per lag. Den som fører, fører for begge på laget.</p>' : ''}
      ${snake ? `<p class="snake">Slangen eies av <b>${name(snake.p)}</b> (hull ${snake.h})</p>` : ''}
      ${h < 18 ? `<button class="primary big" data-act="hole" data-v="1">Neste hull</button>` : ''}`;
  }

  // ---------- Tavle ----------
  function beerCard() {
    if (ui.r !== G.ROUNDS[0]) return '';
    const b = G.beer(d);
    return `<section class="card beer"><h3>Pilsregningen</h3>${b
      ? `<div class="line"><span>${b.final ? 'Mest slag på dag 1' : 'Foreløpig mest slag'}</span><b>${who(b.who)}<small>${b.final ? b.strokes + ' slag' : signed(b.over) + ' over par etter ' + b.thru + ' hull'}</small></b></div>`
      : ''}<p class="muted">Den med flest slag på hele runden spanderer pils på alle.</p></section>`;
  }

  // Ølregel: 2 pils = 1 slag av på totalen. Trekkes først når alle er ferdige med hull 18 den dagen.
  function beerRuleCard() {
    const rows = G.beerRule(d).sort((a, b) => (b.thru > 0) - (a.thru > 0) || a.adjOver - b.adjOver || b.thru - a.thru);
    const waiting = G.ROUNDS.filter(r => !G.prizes(d, r).revealed && rows.some(x => x.per.find(q => q.r === r).beers >= 2));
    return `<section class="card"><h3>Slag med ølregel 🍺</h3>
      <table><tr><th>#</th><th class="l">Spiller</th><th>Slag</th><th>Øl</th><th>Av</th><th>Med øl</th><th>±</th></tr>
      ${rows.map((x, i) => `<tr class="${x.p === ui.me ? 'me' : ''}"><td>${i + 1}</td><td class="l">${dot(x.p)}${name(x.p)}</td>
        <td>${x.thru ? x.strokes : '·'}</td><td>${x.beers || '·'}</td>
        <td>${x.applied ? '−' + x.applied : ''}${x.pending ? `<span class="pend">${x.applied ? ' ' : ''}(−${x.pending})</span>` : ''}${x.applied || x.pending ? '' : '·'}</td>
        <td><b>${x.thru ? x.adjStrokes : '·'}</b></td><td class="${x.adjOver < 0 ? 'good' : ''}"><b>${x.thru ? signed(x.adjOver) : '·'}</b></td></tr>`).join('')}
      </table><p class="muted">Hver 2. pils tatt på rundedagen gir ett slag av på totalen. Fratrekket i parentes står klart, men trekkes først når alle åtte er ferdige med hull 18. Slag-kolonnen er alltid slagene uten øl.${waiting.length ? ' Venter på: ' + waiting.map(r => esc(d.rounds[r].day)).join(', ') + '.' : ''}</p></section>`;
  }

  // Handicap fra resultatet: torsdagens slag gir hcp-indeks (differanse) og spillehcp for fredag og lørdag.
  function hcpCard() {
    const R = G.ROUNDS, fmt = v => v === null || v === undefined ? '·' : String(v).replace('.', ',');
    const rows = G.PIDS.map(p => {
      const gl = G.grossLine(d, R[0], p), derived = G.derivedIndex(d, p), o = d.players[p].hcp2;
      const manual = o !== '' && o != null && Number.isFinite(Number(o));
      return { p, gl, derived, manual, idx: G.hcpIndex(d, R[1], p), ph: [R[1], R[2]].map(r => G.indivHcp(d, r, p)) };
    }).sort((a, b) => (a.idx === null) - (b.idx === null) || a.idx - b.idx);
    const waiting = rows.filter(x => x.derived === null && !x.manual).length;
    return `<section class="card"><h3>Handicap etter resultat</h3>
      <table><tr><th>#</th><th class="l">Spiller</th><th>Slag tor</th><th>Hcp</th><th>Fre</th><th>Lør</th></tr>
      ${rows.map((x, i) => `<tr class="${x.p === ui.me ? 'me' : ''}"><td>${i + 1}</td><td class="l">${dot(x.p)}${name(x.p)}</td>
        <td>${x.gl.thru === 18 ? x.gl.strokes : x.gl.thru ? `<span class="pend">${x.gl.thru} hull</span>` : '·'}</td>
        <td><b>${fmt(x.idx)}</b>${x.manual ? '*' : x.derived === null && x.idx !== null ? '<span class="pend"> (oppgitt)</span>' : ''}</td>
        <td>${x.idx === null ? '·' : x.ph[0]}</td><td>${x.idx === null ? '·' : x.ph[1]}</td></tr>`).join('')}
      </table><p class="muted">Hcp = (slag torsdag − banens CR) × 113 / slope, mellom 0 og 36. Fre og Lør er slagene man får på den banen (spillehcp). Lavest hcp øverst.${waiting ? ` ${waiting} venter på at torsdagen blir ferdig, og står på oppgitt hcp til da.` : ''}${rows.some(x => x.manual) ? ' * = satt for hånd under ⚙.' : ''}</p></section>`;
  }

  function viewBoard() {
    const team = G.teamScore(d), table = G.standings(d), today = Object.fromEntries(G.standings(d, [ui.r]).map(x => [x.p, x]));
    const gross = G.PIDS.map(p => {
      const per = G.ROUNDS.map(r => G.grossLine(d, r, p));
      return { p, per, strokes: per.reduce((a, g) => a + g.strokes, 0), over: per.reduce((a, g) => a + g.over, 0), thru: per.reduce((a, g) => a + g.thru, 0) };
    }).sort((a, b) => (b.thru > 0) - (a.thru > 0) || a.over - b.over || b.thru - a.thru);
    const fmt = d.rounds[ui.r].format, tt = fmt === 'team' ? G.teamTotals(d, ui.r) : null, matches = G.matches(d, ui.r);
    const cls = (x, y, low) => x === y ? '' : (low ? x < y : x > y) ? 'good' : '';
    return `<section class="teams">
        <div class="a"><span>${teamName('a')}</span><b>${half(team.a)}</b></div>
        <div class="b"><span>${teamName('b')}</span><b>${half(team.b)}</b></div></section>
      <p class="muted center">Slik det står akkurat nå: ${half(team.projA)} – ${half(team.projB)} (av ${team.possible})</p>
      ${pilsLine()}
      ${beerCard()}
      <section class="card"><h3>Med handicap (netto stableford)</h3>
        <table><tr><th>#</th><th class="l">Spiller</th><th>Tor</th><th>Fre</th><th>Lør</th><th>Sum</th><th>±</th></tr>
        ${table.map((x, i) => `<tr class="${x.p === ui.me ? 'me' : ''}"><td>${i + 1}</td><td class="l">${dot(x.p)}${name(x.p)}</td>
          ${x.per.map(t => `<td>${t.thru ? t.pts : '·'}</td>`).join('')}<td><b>${x.pts}</b></td><td class="${x.diff > 0 ? 'good' : ''}">${x.thru ? signed(x.diff) : '·'}</td></tr>`).join('')}
        </table><p class="muted">± = poeng mot 2 per spilte hull. Hull i dag: ${esc(d.rounds[ui.r].day)} ${G.PIDS.reduce((m, p) => Math.max(m, today[p].thru), 0)}.</p></section>
      <section class="card"><h3>Slag (brutto, over par)</h3>
        <table><tr><th>#</th><th class="l">Spiller</th><th>Tor</th><th>Fre</th><th>Lør</th><th>Slag</th><th>±</th></tr>
        ${gross.map((x, i) => `<tr class="${x.p === ui.me ? 'me' : ''}"><td>${i + 1}</td><td class="l">${dot(x.p)}${name(x.p)}</td>
          ${x.per.map(g => `<td>${g.thru ? signed(g.over) : '·'}</td>`).join('')}<td>${x.thru ? x.strokes : '·'}</td><td class="${x.over < 0 ? 'good' : ''}"><b>${x.thru ? signed(x.over) : '·'}</b></td></tr>`).join('')}
        </table><p class="muted">Plukket opp telles som netto dobbeltbogey. Dette er slagene uten ølregelen.</p></section>
      ${beerRuleCard()}
      ${hcpCard()}
      ${roundTabs()}
      ${tt ? `<section class="card"><h3>Lagkamp ${esc(d.rounds[ui.r].day.toLowerCase())}</h3>
        <table><tr><th class="l"></th><th>${teamName('a')}</th><th>${teamName('b')}</th></tr>
        <tr><td class="l">Netto poeng</td><td class="${cls(tt.a.pts, tt.b.pts)}"><b>${tt.a.pts}</b></td><td class="${cls(tt.b.pts, tt.a.pts)}"><b>${tt.b.pts}</b></td></tr>
        <tr><td class="l">Slag over par</td><td class="${cls(tt.a.over, tt.b.over, true)}"><b>${signed(tt.a.over)}</b></td><td class="${cls(tt.b.over, tt.a.over, true)}"><b>${signed(tt.b.over)}</b></td></tr></table>
        <p class="muted">Ett lagpoeng for netto og ett for slag. Teller de ${tt.holes} hullene alle åtte har ført.</p></section>` : ''}
      ${battleCard()}
      ${matches.length ? `<section class="card"><h3>Lagkamper – ${{ best: 'beste ball', sum: 'begge teller', single: 'singel' }[fmt]}</h3>
        ${matches.map(m => {
          const lead = m.up > 0 ? 'a' : m.up < 0 ? 'b' : '';
          const status = !m.thru ? 'Ikke startet' : !m.up ? 'Likt' : `${Math.abs(m.up)} opp`;
          return `<div class="match"><span class="${lead === 'a' ? 'lead' : ''}">${m.a.map(name).join(' / ')}</span>
            <span class="status ${lead}">${status}<small>${m.over ? 'Ferdig' : m.thru ? 'etter ' + m.thru : ''}</small></span>
            <span class="r ${lead === 'b' ? 'lead' : ''}">${m.b.map(name).join(' / ')}</span></div>`;
        }).join('')}</section>` : ''}`;
  }

  // ---------- Live ----------
  function feed() {
    const out = [];
    for (const r of G.ROUNDS) {
      const c = G.card(d, r), day = esc(d.rounds[r].day);
      for (const p of G.PIDS) {
        if (G.isSecond(d, r, p)) continue;
        for (const h of G.HOLES) {
          const s = G.score(d, r, p, h);
          if (!G.done(s) || s.x) continue;
          const par = c.par[h - 1];
          const text = s.g === 1 ? 'HOLE IN ONE' : s.g <= par - 2 ? 'EAGLE' : s.g === par - 1 ? 'Birdie' : s.g >= par + 4 ? `Kjempesmell (${s.g} slag)` : null;
          if (text) out.push({ t: s.t, html: `<b>${name(p)}</b>: ${text} på hull ${h}`, sub: day });
          if (s.p >= 3) out.push({ t: s.t, html: `<b>${name(p)}</b> treputtet hull ${h} og tok slangen`, sub: day });
        }
        const j = d.jokers[r]?.[p];
        if (j?.h) out.push({ t: j.t, html: `<b>${name(p)}</b> la jokeren på hull ${j.h}`, sub: day });
      }
      for (const [key, v] of Object.entries(d.comps[r] || {})) {
        const [h, type] = key.slice(1).split('_');
        const label = { ctp: 'nærmest flagget', ld: 'lengste drive', lp: 'lengste putt' }[type];
        out.push({ t: v.t, html: `<b>${name(v.pid)}</b> leder ${label} på hull ${esc(h)}: ${esc(v.d)} m`, sub: day });
      }
    }
    return out.sort((a, b) => b.t - a.t).slice(0, 40);
  }

  function scorecard(g) {
    const c = G.card(d, ui.r), m = G.group(d, ui.r, g);
    const cell = (p, h) => {
      const s = G.score(d, ui.r, p, h);
      if (!G.done(s)) return '<td>·</td>';
      if (s.x) return '<td>X</td>';
      const k = s.g - c.par[h - 1];
      return `<td><span class="sc ${k <= -2 ? 'eagle' : k === -1 ? 'birdie' : k === 1 ? 'bogey' : k > 1 ? 'double' : ''}">${s.g}</span></td>`;
    };
    return `<div class="scroll"><table class="card18"><tr><th class="l">Hull</th>${G.HOLES.map(h => `<th>${h}</th>`).join('')}<th>Slag</th><th>Poeng</th></tr>
      <tr class="muted"><td class="l">Par</td>${c.par.map(v => `<td>${v}</td>`).join('')}<td>${c.parTotal}</td><td></td></tr>
      ${m.map(p => {
        const t = G.roundStats(d, ui.r, p);
        return `<tr><td class="l">${name(p)}</td>${G.HOLES.map(h => cell(p, h)).join('')}<td>${t.gross || '·'}</td><td><b>${t.pts}</b></td></tr>`;
      }).join('')}</table></div>`;
  }

  function viewLive() {
    if (!ui.liveG) ui.liveG = G.groupOf(d, ui.r, ui.me) === 'g1' ? 'g2' : 'g1';
    const items = feed();
    return `${roundTabs()}
      <div class="seg small">${['g1', 'g2'].map((g, i) => `<button class="${ui.liveG === g ? 'on' : ''}" data-act="liveg" data-g="${g}">Flight ${i + 1}</button>`).join('')}</div>
      <section class="card">${scorecard(ui.liveG)}</section>
      <section class="card"><h3>Hva skjer</h3>
        ${items.length ? items.map(x => `<div class="feed">${x.html}<small>${x.sub} ${x.t ? new Date(x.t).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }) : ''}</small></div>`).join('') : '<p class="muted">Ingenting ennå.</p>'}</section>`;
  }

  // ---------- Pils ----------
  const beerKey = p => Object.entries(d.beers?.[p] || {}).filter(([, v]) => v && v.t).sort((a, b) => b[1].t - a[1].t)[0]?.[0];
  function addBeer(p) { Store.set(`beers/${p}/b${Date.now()}${Math.random().toString(36).slice(2, 5)}`, { t: Date.now() }); }
  function removeBeer(p) { const k = beerKey(p); if (k) Store.set(`beers/${p}/${k}`, null); }

  let toastTimer = null;
  function toast(html) {
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
    el.innerHTML = html; el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 6000);
  }

  function beerHeader() {
    const b = $('#beer');
    if (!b) return;
    b.hidden = !(ui.me && d.players[ui.me]);
    if (!b.hidden) b.textContent = '🍺 ' + G.beers(d).per[ui.me].total;
  }

  function pilsLine() {
    const b = G.beers(d);
    const rows = G.PIDS.slice().sort((x, y) => b.per[y].total - b.per[x].total), top = b.per[rows[0]].total;
    return `<p class="center pils">🍺 <b>${b.total}</b> pils totalt · ${teamName('a')} ${b.team.a} – ${b.team.b} ${teamName('b')}${top > 0 ? ` · Pilskongen ${who(rows.filter(p => b.per[p].total === top))} (${top})` : ''} · <a href="#" data-tab="games">se oversikt</a></p>`;
  }

  function pilsCard() {
    const b = G.beers(d), rows = G.PIDS.slice().sort((x, y) => b.per[y].total - b.per[x].total);
    const top = b.per[rows[0]].total;
    const can = p => p === ui.me || admin();
    return `<section class="card beers"><h3>Pilstelleren</h3>
      <div class="bigtotal"><b>${b.total}</b><span>pils totalt</span></div>
      <div class="teambeer">${['a', 'b'].map(t => `<div class="tb ${t}"><span>${teamName(t)}</span><b>${b.team[t]}</b><small>pils${b.team[t] ? ` · ${(b.team[t] / (G.PIDS.filter(p => d.players[p].team === t).length || 1)).toFixed(1).replace('.', ',')} per mann` : ''}</small>
          <em>${['r1', 'r2', 'r3'].map((r, i) => `${['Tor', 'Fre', 'Lør'][i]} ${b.teamDays[t][r]}`).join(' · ')}</em></div>`).join('')}</div>
      ${top > 0 ? `<p class="center muted">Pilskongen: <b>${who(rows.filter(p => b.per[p].total === top))}</b> (${top})</p>` : ''}
      <table><tr><th class="l">Spiller</th><th>Tor</th><th>Fre</th><th>Lør</th><th>Sum</th><th></th></tr>
      ${rows.map(p => `<tr class="${p === ui.me ? 'me' : ''}"><td class="l">${dot(p)}${name(p)}</td>
        ${['r1', 'r2', 'r3'].map(r => `<td>${b.per[p].days[r] || '·'}</td>`).join('')}<td><b>${b.per[p].total}</b></td>
        <td class="bb">${can(p) ? `<button data-act="beerminus" data-p="${p}" aria-label="Fjern en pils">−</button><button data-act="beerplus" data-p="${p}" aria-label="Legg til en pils">+</button>` : ''}</td></tr>`).join('')}
      </table><p class="muted">Trykk 🍺 øverst på skjermen for å telle din egen. Etter midnatt og frem til kl. 05 teller pilsen på dagen før.</p></section>`;
  }

  // ---------- Premier og utfordringer ----------
  const raw = p => d.players[p]?.name || p;
  const mmss = ms => { const t = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
  const kindText = k => k === 'chug' ? 'chugge drikken sin' : 'ta en shot';
  const kindShort = k => k === 'chug' ? 'chugg' : 'shot';
  const dareLabel = x => `${x.eagle ? 'Eagle' : 'Birdie'} på hull ${x.h}${x.eagle ? ` (utfordring ${x.i} av 2)` : ''}`;
  const post = (key, p, m, t) => Store.set(`chat/${key}`, { p, m, t: t || Date.now(), sys: 1 });

  function targetSelect(id, list, r, attr) {
    return `<select ${attr}="${id}">${list.map(t => { const full = G.dareUsed(d, t, r) >= G.dareCap;
      return `<option value="${t}" ${full ? 'disabled' : ''} ${ui.pickSel[id] === t ? 'selected' : ''}>${raw(t)}${full ? ' (full)' : ''}</option>`; }).join('')}</select>`;
  }

  function alertsHtml() {
    if (!ui.me || !d.players[ui.me]) return '';
    const me = ui.me, now = Date.now(), out = [];
    const otherTeam = teamName(d.players[me].team === 'a' ? 'b' : 'a');
    for (const x of G.dares(d, now)) {
      const day = esc(d.rounds[x.r].day.toLowerCase());
      if (x.p === me && x.status === 'pick') {
        out.push(`<div class="alert go"><b>${dareLabel(x)} (${day})! Velg hvem på ${otherTeam} som tar straffen</b>
          ${targetSelect(x.id, G.targets(d, me), x.r, 'data-dsel')}
          <div class="row"><button class="primary" data-act="dpick" data-id="${x.id}" data-kind="shot">Shot</button><button class="primary" data-act="dpick" data-id="${x.id}" data-kind="chug">Chugg drikken</button></div></div>`);
      } else if (x.to === me && (x.status === 'wait' || x.status === 'late')) {
        out.push(`<div class="alert red"><b>${name(x.p)} ga deg: ${kindText(x.kind)}</b> <small>(${dareLabel(x)})</small>
          ${x.status === 'wait'
            ? `<div>Film og send i gruppen innen <b class="count" data-deadline="${x.deadline}">${mmss(x.deadline - now)}</b>, ellers dobbel straff.</div>`
            : '<div><b>Tiden gikk ut. Straffen er doblet.</b> Send filmen likevel.</div>'}
          <div class="row"><button class="primary" data-act="dsent" data-id="${x.id}">Filmet og sendt</button>
            <label class="alk"><input type="checkbox" data-dalk="${x.id}" ${x.alk ? 'checked' : ''}> Alkoholfritt</label></div></div>`);
      } else if (x.to === me && x.status === 'confirm') {
        out.push(`<div class="alert info">Venter på at ${name(x.p)} godkjenner filmen din.</div>`);
      } else if (x.p === me && x.status === 'confirm') {
        out.push(`<div class="alert go"><b>${name(x.to)} sier filmen er sendt</b> <small>(${kindShort(x.kind)}, ${dareLabel(x)}${x.doubled ? ', doblet' : ''})</small>
          <div class="row"><button class="primary" data-act="dok" data-id="${x.id}">Godkjent</button><button data-act="dbad" data-id="${x.id}">Ikke mottatt</button></div></div>`);
      } else if (x.p === me && (x.status === 'wait' || x.status === 'late')) {
        out.push(`<div class="alert info">Venter på ${name(x.to)}: ${kindShort(x.kind)} ${x.status === 'wait' ? `(<span class="count" data-deadline="${x.deadline}">${mmss(x.deadline - now)}</span>)` : '(doblet, tiden gikk ut)'}</div>`);
      }
    }
    for (const r of G.ROUNDS) {
      const pv = G.prizes(d, r);
      if (!pv.revealed || !pv.items) continue;
      for (const [k, it] of Object.entries(pv.items)) {
        if (!it.pick || !it.pids.includes(me) || pv.picks[`${k}_${me}`]) continue;
        const id = `p_${r}_${k}`;
        out.push(`<div class="alert go"><b>Du vant ${esc(it.label)} (${esc(d.rounds[r].day.toLowerCase())})!</b><div>${esc(it.text)}</div>
          ${targetSelect(id, G.targets(d, me, it.pick === 'any'), 'none', 'data-psel')}
          <div class="row"><button class="primary" data-act="ppick" data-r="${r}" data-key="${k}">Velg</button></div></div>`);
      }
    }
    return out.length ? `<div class="alerts">${out.join('')}</div>` : '';
  }

  const posted = new Set();
  function ensureFun() {
    if (!ui.me || !d.players[ui.me]) return;
    const once = (key, fn) => { if (posted.has(key)) return; posted.add(key); setTimeout(fn, 0); };
    for (const r of G.ROUNDS) {
      if (G.prizes(d, r).revealed && !d.prizes?.[r]?.snap) once('snap_' + r + '_' + (d.prizes?.[r]?.closed || ''), () => {
        const snap = G.prizeSnapshot(d, r);
        Store.set(`prizes/${r}/snap`, snap);
        post(`msys_prizes_${r}`, 'p1', `Runden er ferdig! Premiene for ${d.rounds[r].day.toLowerCase()} er avslørt. Se Leker.`, snap.t);
      });
    }
    for (const x of G.dares(d)) {
      if (x.status === 'late' && !d.chat?.[`mdare_${x.id}_late`]) once('late_' + x.id, () =>
        post(`mdare_${x.id}_late`, x.p, `${raw(x.to)} rakk ikke fristen. Straffen fra ${raw(x.p)} er doblet.`, x.deadline));
    }
  }

  function prizeCard() {
    const r = ui.r, pv = G.prizes(d, r), day = esc(d.rounds[r].day.toLowerCase()), c = G.card(d, r);
    if (!pv.revealed) {
      const rows = [`Lengste drive (hull ${c.ld[0] || '–'})`, `Nærmest flagget (hull ${c.ctp[0] || '–'})`, 'Dagens beste (netto)', 'Færrest slag (brutto)'];
      return `<section class="card"><h3>Premier ${day}</h3>
        <p class="muted">Premiene avsløres med en gang runden er ferdig (${pv.done} av ${pv.total} har ført alle 18 hull).</p>
        ${rows.map(t => `<div class="line"><span>${t}</span><b>🔒</b></div>`).join('')}
        ${admin() ? `<button class="link" data-act="closeround" data-r="${r}">Avslutt runden nå og avslør premiene</button>` : ''}</section>`;
    }
    const rows = Object.entries(pv.items || {});
    return `<section class="card"><h3>Premier ${day}</h3>
      ${rows.length ? rows.map(([k, it]) => `<div class="line"><span>${esc(it.label)}<small>${who(it.pids)} · ${esc(it.detail)}</small></span>
        <b>${esc(it.text)}${it.pick ? `<small>${it.pids.map(p => { const pk = pv.picks[`${k}_${p}`]; return pk ? `${name(p)} valgte ${name(pk.to)}` : `${name(p)} har ikke valgt ennå`; }).join(' · ')}</small>` : ''}</b></div>`).join('')
        : '<p class="muted">Ingen vinnere registrert.</p>'}
      ${admin() ? `<button class="link" data-act="redraw" data-r="${r}">Regn ut vinnerne på nytt</button>` : ''}</section>`;
  }

  function dareCard() {
    const list = G.dares(d).filter(x => x.to).sort((a, b) => b.t - a.t);
    const st = { wait: 'Venter', late: 'Doblet', confirm: 'Venter på godkjenning', done: 'Gjennomført' };
    return `<section class="card"><h3>Utfordringer</h3>${list.length ? list.map(x => `<div class="line"><span>${name(x.p)} → ${name(x.to)}<small>${dareLabel(x)} · ${esc(d.rounds[x.r].day)} · ${kindShort(x.kind)}${x.alk ? ' (alkoholfritt)' : ''}</small></span>
        <b>${st[x.status]}${x.doubled && x.status !== 'late' ? '<small>doblet</small>' : ''}</b></div>`).join('') : '<p class="muted">Ingen utfordringer ennå. Birdie eller bedre gir deg en.</p>'}</section>`;
  }

  // ---------- Chat ----------
  const chatMsgs = () => Object.entries(d.chat || {}).map(([k, v]) => Object.assign({ k }, v))
    .filter(x => x.m && d.players[x.p]).sort((a, b) => (a.t - b.t) || (a.k < b.k ? -1 : 1));
  const unread = () => { const seen = Number(localStorage.getItem(SEEN) || 0); return chatMsgs().filter(x => x.t > seen && x.p !== ui.me).length; };
  const markSeen = () => { const last = chatMsgs().reduce((m, x) => Math.max(m, x.t || 0), 0); if (last) localStorage.setItem(SEEN, last); };
  function badge() {
    const b = document.querySelector('#nav [data-tab="chat"]');
    if (!b) return;
    const n = ui.tab === 'chat' ? 0 : unread();
    b.innerHTML = 'Chat' + (n ? `<i class="badge">${n > 9 ? '9+' : n}</i>` : '');
  }

  function chatList() {
    const msgs = chatMsgs().slice(-150);
    if (!msgs.length) return '<p class="muted center">Ingen meldinger ennå. Skriv noe til gruppa.</p>';
    let day = '';
    return msgs.map(x => {
      const dt = new Date(x.t), dl = dt.toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'short' });
      const head = dl !== day ? `<div class="chatday">${esc(dl)}</div>` : '';
      day = dl;
      const mine = x.p === ui.me, time = dt.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });
      if (x.sys) return `${head}<div class="sysmsg">${esc(x.m)}<small>${time}${admin() ? ` <button class="x" data-act="chatdel" data-k="${esc(x.k)}">slett</button>` : ''}</small></div>`;
      return `${head}<div class="msg ${mine ? 'mine' : ''}">${mine ? '' : `<small class="who">${dot(x.p)}${name(x.p)}</small>`}
        <div class="bubble">${esc(x.m)}</div>
        <small class="time">${time}${mine || admin() ? ` <button class="x" data-act="chatdel" data-k="${esc(x.k)}">slett</button>` : ''}</small></div>`;
    }).join('');
  }

  function refreshChat() {
    d = G.build(Store.data);
    const el = $('#chatlist');
    if (el) { el.innerHTML = chatList(); window.scrollTo(0, document.body.scrollHeight); markSeen(); }
    badge();
  }

  function viewChat() {
    markSeen();
    return `<section class="chat"><div id="chatlist" class="chatlist">${chatList()}</div>
      <form id="chatform" class="chatform"><input id="chatinput" maxlength="280" autocomplete="off" placeholder="Skriv en melding …"><button class="primary" type="submit">Send</button></form></section>`;
  }

  // ---------- Leker ----------
  function viewGames() {
    const c = G.card(d, ui.r), sk = G.skins(d, ui.r);
    const list = [...c.ctp.map(h => [h, 'ctp', 'Nærmest flagget']), ...c.ld.map(h => [h, 'ld', 'Lengste drive'])].sort((a, b) => a[0] - b[0]);
    const skinRows = Object.entries(sk.won).sort((a, b) => b[1] - a[1]);
    return `${pilsCard()}${roundTabs()}${prizeCard()}
      <section class="card"><h3>Hullkonkurranser</h3><p class="muted">Ett hull med lengste drive og ett med nærmest flagget per runde.</p>${list.map(([h, type, label]) => {
        const v = d.comps[ui.r]?.[`h${h}_${type}`];
        return `<div class="line"><span>Hull ${h} · ${label}</span><b>${v ? `${name(v.pid)} · ${esc(v.d)} m` : '–'}</b></div>`;
      }).join('')}</section>
      <section class="card"><h3>Skins (netto)</h3>
        ${skinRows.length ? skinRows.map(([p, n]) => `<div class="line"><span>${name(p)}</span><b>${n}</b></div>`).join('') : '<p class="muted">Ingen skins delt ut ennå. Begge flighter må ha ført hullet.</p>'}
        ${sk.carry ? `<p class="muted">${sk.carry} skins ligger i potten.</p>` : ''}</section>
      <section class="card"><h3>Slangen</h3>${['g1', 'g2'].map((g, i) => {
        const s = G.snake(d, ui.r, g);
        return `<div class="line"><span>Flight ${i + 1}</span><b>${s ? `${name(s.p)} (hull ${s.h})` : 'Ledig'}</b></div>`;
      }).join('')}<p class="muted">Den som har slangen etter hull 18 spanderer.</p></section>
      ${dareCard()}
      <section class="card rules"><h3>Regler</h3>
        <p><b>Joker:</b> ett hull per runde, velges før hullet føres. Poengene dobles.</p>
        <p><b>Green:</b> trykk «Truffet green» hvis ballen lå på green i regulering (par minus 2 slag). Brukes i statistikken.</p>
        <p><b>Skins:</b> laveste netto alene vinner. Likt: potten ruller videre.</p>
        <p><b>Flightkampen:</b> flight mot flight i fem øvelser hver dag.</p>
        <p><b>GolfBox:</b> alle spiller egen ball. Offisielt kort ligger under Dagen, uten joker.</p>
        <p><b>Handicap:</b> dag 1 spilles med oppgitt hcp (tomt = ingen slag). Dag 2 og 3 spilles på hcp regnet ut fra hva du slo på dag 1.</p>
        <p><b>Begge veier:</b> alle konkurrerer både med handicap (netto stableford) og på slag (brutto).</p>
        <p><b>Premier:</b> premiene for lengste drive, nærmest flagget, dagens beste og færrest slag er skjult til alle har ført 18 hull. Da trekkes de og avsløres for alle.</p>
        <p><b>Birdie-utfordring:</b> birdie eller bedre lar deg velge en på det andre laget som må ta en shot eller chugge drikken. Film og send i gruppen innen 10 minutter, ellers dobbel straff. Eagle gir to utfordringer. Maks 3 per person per dag.</p>
        <p><b>Pils:</b> den med flest slag på dag 1 spanderer pils på alle.</p>
        <p><b>Lag:</b> torsdag lagkamp, ${esc(d.cfg.teamA)} mot ${esc(d.cfg.teamB)}. Samlet netto poeng og samlet slag, ett lagpoeng hver.</p></section>`;
  }

  // ---------- Statistikk ----------
  function viewStats() {
    const rows = G.PIDS.map(p => {
      const per = G.ROUNDS.map(r => G.roundStats(d, r, p));
      const sum = k => per.reduce((a, t) => a + t[k], 0);
      const skins = G.ROUNDS.reduce((a, r) => a + (G.skins(d, r).won[p] || 0), 0);
      const comeback = Math.max(...per.map(t => t.thru === 18 ? t.back - t.front : -99));
      return { p, skins, comeback, best: Math.max(...per.map(t => t.thru === 18 ? t.pts : 0)),
        birdies: sum('birdies') + sum('eagles'), pars: sum('pars'), three: sum('three'), thru: sum('thru'),
        putts: sum('puttHoles') ? (sum('putts') / sum('puttHoles') * 18).toFixed(1).replace('.', ',') : '·',
        fw: sum('fwHoles') ? Math.round(sum('fw') / sum('fwHoles') * 100) + ' %' : '·',
        gir: sum('girHoles') ? Math.round(sum('gir') / sum('girHoles') * 100) + ' %' : '·' };
    });
    const award = (title, key, fmt = v => v) => {
      const top = Math.max(...rows.map(x => x[key]));
      const who = top > 0 ? rows.filter(x => x[key] === top).map(x => name(x.p)).join(', ') : '–';
      return `<div class="award"><small>${title}</small><b>${who}</b><span>${top > 0 ? fmt(top) : ''}</span></div>`;
    };
    return `<section class="awards">
        ${award('Birdiekongen', 'birdies', v => v + ' birdier')}${award('Beste runde', 'best', v => v + ' poeng')}
        ${award('Comebacket', 'comeback', v => '+' + v + ' på siste ni')}${award('Skins-kongen', 'skins', v => v + ' skins')}
        ${award('Treputteren', 'three', v => v + ' stk')}</section>
      <section class="card"><h3>Statistikk hele turen</h3><div class="scroll"><table>
        <tr><th class="l">Spiller</th><th>Hull</th><th>Birdie</th><th>Par</th><th>Putt/18</th><th>Fairway</th><th>GIR</th><th>3-putt</th></tr>
        ${rows.map(x => `<tr><td class="l">${dot(x.p)}${name(x.p)}</td><td>${x.thru}</td><td>${x.birdies}</td><td>${x.pars}</td><td>${x.putts}</td><td>${x.fw}</td><td>${x.gir}</td><td>${x.three}</td></tr>`).join('')}
        </table></div></section>`;
  }

  // ---------- Dagen ----------
  const winners = list => list.length > 3 ? `Delt på ${list.length}` : who(list);

  function battleCard() {
    const f = G.flightBattle(d, ui.r);
    const head = `<div class="flights"><div class="${f.scoreA > f.scoreB ? 'win' : ''}"><small>Flight 1</small><b>${half(f.scoreA)}</b><span>${who(f.a)}</span></div>
      <div class="${f.scoreB > f.scoreA ? 'win' : ''}"><small>Flight 2</small><b>${half(f.scoreB)}</b><span>${who(f.b)}</span></div></div>`;
    return `<section class="card"><h3>Flightkampen</h3>${head}
      ${f.holes ? `<table>${f.lines.map(l => `<tr><td class="${l.win === 1 ? 'good' : ''}">${l.a}</td><td class="muted">${l.label}</td><td class="${l.win === 2 ? 'good' : ''}">${l.b}</td></tr>`).join('')}</table>
        <p class="muted center">Teller de ${f.holes} hullene begge flighter har ført.</p>` : '<p class="muted">Starter når begge flighter har ført samme hull.</p>'}</section>`;
  }

  function slides() {
    const b = G.dayBoard(d, ui.r), f = G.flightBattle(d, ui.r), out = [];
    const ranks = G.holeRank(d, ui.r);
    b.shame.forEach(x => out.push({ title: x.title, sub: x.sub, who: winners(x.who), text: x.text }));
    if (ranks.length) out.push({ title: 'Dagens monsterhull', sub: 'Høyest snitt over par', who: 'Hull ' + ranks[0].h, text: signed(Number(ranks[0].avg.toFixed(1))).replace('.', ',') + ' i snitt' });
    b.angles.filter(x => x.key !== 'total').forEach(x => out.push({ title: x.title, sub: x.sub, who: winners(x.who), text: x.text }));
    if (f.holes) out.push({ title: 'Flightkampen', sub: 'Flight 1 mot flight 2', who: f.scoreA === f.scoreB ? 'Uavgjort' : who(f.scoreA > f.scoreB ? f.a : f.b), text: `${half(f.scoreA)} – ${half(f.scoreB)}` });
    if (b.allround.length) out.push({ title: 'Dagens allrounder', sub: 'Vant flest vinkler', who: who(b.allround.filter(x => x[1] === b.allround[0][1]).map(x => x[0])), text: b.allround[0][1] + ' seire' });
    const best = b.angles.find(x => x.key === 'total');
    if (best) out.push({ title: 'DAGENS BESTE', sub: 'Netto stableford', who: who(best.who), text: best.text });
    return out;
  }

  function viewShow() {
    const list = slides(), s = list[ui.show.i];
    if (!s) { ui.show = null; return viewDay(); }
    return `<div class="show"><button class="close" data-act="showclose" aria-label="Lukk">✕</button>
      <small>${ui.show.i + 1} av ${list.length}</small><h2>${s.title}</h2><p>${s.sub}</p>
      <div class="reveal ${ui.show.open ? 'open' : ''}">${ui.show.open ? `<b>${s.who}</b><span>${s.text}</span>` : '<b>?</b>'}</div>
      <button class="big" data-act="shownext">${ui.show.open ? (ui.show.i + 1 === list.length ? 'Ferdig' : 'Neste') : 'Avslør'}</button></div>`;
  }

  function dayList(title, items) {
    return items.length ? `<section class="card"><h3>${title}</h3>${items.map(x => `<div class="line"><span>${x.title}<small>${x.sub}</small></span><b>${winners(x.who)}<small>${x.text}</small></b></div>`).join('')}</section>` : '';
  }

  function golfboxCard() {
    const p = ui.cardP || ui.me, o = G.official(d, ui.r, p), c = G.card(d, ui.r);
    const row = h => `<tr><td>${h.h}</td><td>${h.par}</td><td>${h.si}</td><td><b>${h.gross ?? '·'}${h.picked ? '*' : ''}</b></td><td>${h.pts ?? '·'}</td></tr>`;
    const subtotal = (label, v) => `<tr class="sum"><td colspan="3">${label}</td><td><b>${v || '·'}</b></td><td></td></tr>`;
    return `<section class="card"><h3>Kort til GolfBox</h3>
      <div class="compform">${`<select data-card="1">${G.PIDS.map(x => `<option value="${x}" ${x === p ? 'selected' : ''}>${name(x)}</option>`).join('')}</select>`}</div>
      <p class="muted">${esc(c.name)} · ${esc(c.tee.label)} tee · CR ${c.tee.cr} / slope ${c.tee.slope} · banehandicap ${o.ch}</p>
      <table><tr><th>Hull</th><th>Par</th><th>Indeks</th><th>Slag</th><th>Poeng</th></tr>
        ${o.holes.slice(0, 9).map(row).join('')}${subtotal('Ut', o.out)}
        ${o.holes.slice(9).map(row).join('')}${subtotal('Inn', o.in)}
        <tr class="sum"><td colspan="3">Totalt (${o.thru} hull)</td><td><b>${o.gross || '·'}</b></td><td><b>${o.pts}</b></td></tr></table>
      <p class="muted">* Plukket opp, ført som netto dobbeltbogey. Joker teller ikke her.</p></section>`;
  }

  // Resultat per dag: hvem som var best, både med handicap (netto, med joker) og på slag (brutto).
  function dayRows(r) {
    return G.standings(d, [r]).filter(x => !G.isSecond(d, r, x.p)).map(x => {
      const t = x.per[0], gl = G.grossLine(d, r, x.p), q = G.partner(d, r, x.p);
      return { p: x.p, lab: q ? `${name(x.p)} + ${name(q)}` : name(x.p), thru: t.thru, pts: t.pts, diff: x.diff, front: t.front, back: t.back, strokes: gl.strokes, over: gl.over, gthru: gl.thru };
    }).filter(x => x.thru);
  }
  const netKey = x => -x.diff, grossKey = x => x.over;
  function leaders(rows, key) {
    if (!rows.length) return [];
    const best = Math.min(...rows.map(key));
    return rows.filter(x => key(x) === best);
  }
  const dayFinal = r => G.PIDS.every(p => G.grossLine(d, r, p).thru === 18) || G.prizes(d, r).revealed;

  function dayResultCard() {
    const r = ui.r, mode = ui.dayRank || 'net', rows = dayRows(r);
    if (!rows.length) return '';
    const key = mode === 'gross' ? grossKey : netKey;
    rows.sort((a, b) => key(a) - key(b) || b.pts - a.pts || b.thru - a.thru);
    const rank = x => 1 + rows.filter(y => key(y) < key(x)).length;
    const final = dayFinal(r), medal = ['🥇', '🥈', '🥉'];
    const win = (title, list, text) => `<div><small>${title}</small><b>${list.map(x => x.lab).join(', ')}</b><span>${text(list[0])}</span></div>`;
    const ln = leaders(rows, netKey), lg = leaders(rows, grossKey);
    return `<section class="card"><h3>${esc(d.rounds[r].day)}: hvem var best?</h3>
      <div class="wins">${win(final ? '🏆 Beste netto' : 'Leder netto', ln, x => x.pts + ' poeng')}${win(final ? '🏆 Beste brutto' : 'Leder brutto', lg, x => x.strokes + ' slag (' + signed(x.over) + ')')}</div>
      <div class="seg small"><button class="${mode === 'net' ? 'on' : ''}" data-act="dayrank" data-v="net">Netto (handicap)</button><button class="${mode === 'gross' ? 'on' : ''}" data-act="dayrank" data-v="gross">Brutto (slag)</button></div>
      <table><tr><th>#</th><th class="l">Spiller</th><th>Poeng</th><th>±</th><th>Slag</th><th>±</th><th>Hull</th></tr>
      ${rows.map(x => { const n = rank(x); return `<tr class="${x.p === ui.me ? 'me' : ''}"><td>${medal[n - 1] || n}</td>
        <td class="l">${dot(x.p)}${x.lab}<small class="sub">Ut ${x.front} · Inn ${x.back}</small></td>
        <td class="${mode === 'net' ? 'hl' : ''}"><b>${x.pts}</b></td><td class="${x.diff > 0 ? 'good' : ''}">${signed(x.diff)}</td>
        <td class="${mode === 'gross' ? 'hl' : ''}"><b>${x.gthru ? x.strokes : '·'}</b></td><td class="${x.over < 0 ? 'good' : ''}">${x.gthru ? signed(x.over) : '·'}</td>
        <td>${x.thru}</td></tr>`; }).join('')}</table>
      <p class="muted">${final ? 'Endelig resultat.' : 'Foreløpig, runden pågår.'} Poeng er netto stableford med joker, ± er poeng mot 2 per hull. Slag er brutto uten ølregelen, ± er over par. Ut/Inn er poeng på hull 1–9 og 10–18.</p></section>`;
  }

  function dayByDayCard() {
    const rows = G.ROUNDS.map(r => ({ r, list: dayRows(r), final: dayFinal(r) })).filter(x => x.list.length);
    if (!rows.length) return '';
    const cell = (x, key, text) => { const l = leaders(x.list, key); return `<b>${l.map(y => y.lab).join(', ')}</b><small class="sub">${text(l[0])}${x.final ? '' : ' · pågår'}</small>`; };
    return `<section class="card"><h3>Dag for dag</h3>
      <table><tr><th class="l">Dag</th><th class="l">Beste netto</th><th class="l">Beste brutto</th></tr>
      ${rows.map(x => `<tr><td class="l">${esc(d.rounds[x.r].day)}</td><td class="l">${cell(x, netKey, y => y.pts + ' poeng')}</td><td class="l">${cell(x, grossKey, y => y.strokes + ' slag')}</td></tr>`).join('')}</table></section>`;
  }

  function viewDay() {
    if (ui.show) return viewShow();
    const seg = `<div class="seg small">${[['day', 'Dagstavla'], ['trip', 'Hele turen'], ['card', 'Mitt kort']].map(([k, l]) => `<button class="${ui.dayView === k ? 'on' : ''}" data-act="dayview" data-v="${k}">${l}</button>`).join('')}</div>`;
    if (ui.dayView === 'trip') return seg + viewStats();
    if (ui.dayView === 'card') return roundTabs() + seg + golfboxCard();
    const b = G.dayBoard(d, ui.r), ranks = G.holeRank(d, ui.r);
    if (!b.rows.length) return roundTabs() + seg + '<section class="card"><p class="muted">Dagstavla fylles når scorene kommer inn.</p></section>';
    const holeLine = (label, h) => `<div class="line"><span>${label}</span><b>Hull ${h.h} (par ${h.par})<small>${(h.avg > 0 ? '+' : '') + h.avg.toFixed(1).replace('.', ',')} i snitt</small></b></div>`;
    return `${roundTabs()}${seg}
      ${dayResultCard()}
      ${dayByDayCard()}
      ${beerCard()}
      <button class="primary big showbtn" data-act="showstart">Start kveldsshowet</button>
      ${battleCard()}
      ${dayList('Dagens vinkler', b.angles)}
      ${dayList('Skammekroken', b.shame)}
      ${ranks.length ? `<section class="card"><h3>Banen i dag</h3>${holeLine('Verste hull', ranks[0])}${holeLine('Snilleste hull', ranks[ranks.length - 1])}</section>` : ''}`;
  }

  // ---------- Oppsett ----------
  function viewSetup() {
    const lock = admin() ? '' : 'disabled';
    const input = (path, val, attrs = '') => `<input data-path="${path}" value="${esc(val)}" ${attrs} ${lock}>`;
    const select = (path, val, opts) => `<select data-path="${path}" ${lock}>${opts.map(([v, l]) => `<option value="${v}" ${v === val ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    return `${admin() ? '' : '<p class="warn center">Bare Marius kan endre oppsettet.</p>'}
      <section class="card"><h3>Spillere</h3>
        <div class="prow head"><span>Navn</span><span>Hcp dag 1</span><span>Hcp 2–3</span><span>Lag</span></div>
        ${G.PIDS.map(p => `<div class="prow">${input(`players/${p}/name`, d.players[p].name, 'maxlength="20"')}
          ${input(`players/${p}/hcp`, d.players[p].hcp, 'inputmode="decimal" placeholder="–"')}
          ${input(`players/${p}/hcp2`, d.players[p].hcp2 ?? '', 'inputmode="decimal" placeholder="auto"')}
          ${select(`players/${p}/team`, d.players[p].team, [['a', d.cfg.teamA], ['b', d.cfg.teamB]])}</div>`).join('')}
        <label class="field">Navn på lag 1 ${input('cfg/teamA', d.cfg.teamA, 'maxlength="20"')}</label>
        <label class="field">Navn på lag 2 ${input('cfg/teamB', d.cfg.teamB, 'maxlength="20"')}</label>
        <label class="field">Hcp-andel i % ${input('cfg/allowance', d.cfg.allowance, 'inputmode="numeric"')}</label>
        <p class="muted">Hcp dag 1 tomt = ingen slag. Hcp 2–3 tomt = regnes ut fra dag 1 (0–36). Fyll inn bare for å overstyre.</p>
        <p class="muted">Fra dag 1: ${G.PIDS.map(p => { const v = G.derivedIndex(d, p); return `${name(p)} ${v === null ? 'venter' : String(v).replace('.', ',')}`; }).join(' · ')}</p></section>
      <section class="card"><h3>Premiepott</h3>
        <p class="muted">En premie per linje. Start med @ hvis vinneren velger en på det andre laget, @* hvis vinneren kan velge hvem som helst. Premiene trekkes tilfeldig når runden er ferdig.</p>
        <textarea data-path="cfg/prizePool" rows="7" ${lock}>${esc(d.cfg.prizePool)}</textarea></section>
      ${G.ROUNDS.map(r => {
        const rd = d.rounds[r], c = G.card(d, r);
        const fl = g => [0, 1, 2, 3].map(i => `<select data-group="${r}/${g}" ${lock}>${G.PIDS.map(p => `<option value="${p}" ${G.group(d, r, g)[i] === p ? 'selected' : ''}>${name(p)}</option>`).join('')}</select>`).join('');
        const dup = new Set(G.group(d, r, 'g1').concat(G.group(d, r, 'g2'))).size !== 8;
        return `<section class="card"><h3>${esc(rd.day)}</h3>
          <label class="field">Bane ${select(`rounds/${r}/course`, rd.course, Object.entries(window.COURSES).map(([k, v]) => [k, v.name]))}</label>
          <label class="field">Tee ${select(`rounds/${r}/tee`, rd.tee, Object.entries((window.COURSES[rd.course] || window.COURSES.calanova).tees).map(([k, v]) => [k, `${v.label} (CR ${v.cr} / slope ${v.slope})`]))}</label>
          ${c.note ? `<p class="warn">${esc(c.note)}</p>` : ''}
          <label class="field">Par hull 1–18 ${input(`rounds/${r}/par`, c.par.join(','))}</label>
          <label class="field">Indeks hull 1–18 ${input(`rounds/${r}/si`, c.si.join(','))}</label>
          <label class="field">Hull med lengste drive (ett hull) ${input(`rounds/${r}/ld`, c.ld.join(','))}</label>
          <label class="field">Hull med nærmest flagget (ett par 3-hull) ${input(`rounds/${r}/ctp`, c.ctp.join(','))}</label>
          <label class="field">Lagkamp ${select(`rounds/${r}/format`, rd.format, [['team', 'Lag mot lag (netto og slag)'], ['none', 'Ingen lagkamp'], ['best', 'Beste ball'], ['sum', 'Begge teller'], ['single', 'Singel'], ['scramble', 'Scramble (par, uten handicap)']])}</label>
          <div class="flight"><b>Flight 1</b>${fl('g1')}</div><div class="flight"><b>Flight 2</b>${fl('g2')}</div>
          ${rd.format === 'scramble' ? '<p class="muted">Scramble: plass 1+2 er ett lag og plass 3+4 er ett lag i hver flight.</p>' : ''}
          ${dup ? '<p class="warn">En spiller står to ganger eller mangler.</p>' : ''}
          <p class="muted">Spillehandicap: ${G.PIDS.map(p => `${name(p)} ${G.playingHcp(d, r, p)}`).join(' · ')}</p>
          ${admin() ? `<button class="link" data-act="wipe" data-r="${r}">Slett alle scorer ${esc(rd.day.toLowerCase())}</button>` : ''}</section>`;
      }).join('')}
      ${notifCard()}
      <section class="card">${admin() ? '<button class="link" data-act="chatclear">Tøm chatten</button><br>' : ''}${admin() ? `<p class="muted">Glemt PIN? Nullstill for den det gjelder:</p>${G.PIDS.filter(p => d.pins[p]).map(p => `<button class="link" data-act="resetpin" data-p="${p}">${name(p)}</button>`).join(' ')}<br><button class="link" data-act="resetpins">Nullstill alle PIN-koder</button>` : ''}
        <button class="link" data-act="logout">Logg ut</button></section>`;
  }

  // ---------- Tegn skjermen ----------
  const views = { play: viewPlay, board: viewBoard, live: viewLive, games: viewGames, day: viewDay, chat: viewChat, setup: viewSetup };

  function render(force) {
    const a = document.activeElement;
    // Skriver du en chatmelding, legges bare nye meldinger til uten å miste tastaturet.
    if (!force && a && a.id === 'chatinput') { refreshChat(); status(); return; }
    // Ikke tegn på nytt mens noen skriver i et felt.
    if (!force && a && (a.tagName === 'INPUT' || a.tagName === 'SELECT' || a.tagName === 'TEXTAREA')) { status(); return; }
    d = G.build(Store.data);
    const y = window.scrollY;
    const logged = ui.me && d.players[ui.me];
    $('#title').textContent = d.cfg.name;
    $('#nav').hidden = !logged;
    $('#gear').hidden = !logged;
    $('#main').innerHTML = logged ? alertsHtml() + views[ui.tab]() : viewLogin();
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
    badge();
    beerHeader();
    ensureFun();
    status();
    window.scrollTo(0, ui.tab === 'chat' && logged ? document.body.scrollHeight : y);
  }

  function status() {
    const el = $('#status');
    if (!Store.live) { el.textContent = 'Prøvemodus – bare denne telefonen'; el.className = 'off'; }
    else if (Store.unsent) { el.textContent = `Venter på nett (${Store.unsent})`; el.className = 'wait'; }
    else if (Store.online) { el.textContent = 'Live'; el.className = 'live'; }
    else { el.textContent = 'Kobler til …'; el.className = 'wait'; }
  }

  // ---------- Handlinger ----------
  function saveScore(p, change) {
    const old = G.score(d, ui.r, p, ui.hole) || {};
    const next = Object.assign({}, old, change(old));
    if (!old.t || next.g !== old.g) next.t = Date.now();
    for (const q of [p, G.partner(d, ui.r, p)].filter(Boolean)) {
      seen[`${ui.r}/${q}/${ui.hole}`] = next.t || 0;
      Store.set(`scores/${ui.r}/${q}/h${ui.hole}`, next);
    }
    saveSeen();
  }

  const actions = {
    who: b => { ui.login = b.dataset.p; },
    back: () => { ui.login = null; },
    pin: () => {
      const v = $('#pin').value.trim(), p = ui.login;
      if (!/^\d{4}$/.test(v)) { $('#pinmsg').textContent = 'Fire siffer.'; return false; }
      if (d.pins[p] && d.pins[p] !== v) { $('#pinmsg').textContent = 'Feil PIN-kode.'; return false; }
      if (!d.pins[p]) Store.set(`pins/${p}`, v);
      ui.me = p; ui.login = null; ui.g = null; ui.liveG = null; ui.holeSet = false;
      localStorage.setItem(ME, p);
    },
    logout: () => { localStorage.removeItem(ME); ui.me = null; ui.tab = 'play'; },
    round: b => { ui.r = b.dataset.r; ui.g = null; ui.liveG = null; ui.holeSet = false; ui.compOpen = null; },
    group: b => { ui.g = b.dataset.g; ui.holeSet = false; ui.compOpen = null; },
    liveg: b => { ui.liveG = b.dataset.g; },
    hole: b => { ui.hole = Math.min(18, Math.max(1, ui.hole + Number(b.dataset.v))); ui.compOpen = null; window.scrollTo(0, 0); },
    goto: b => { ui.hole = Number(b.dataset.v); ui.compOpen = null; },
    score: b => saveScore(b.dataset.p, s => {
      const par = G.card(d, ui.r).par[ui.hole - 1];
      return { x: false, g: s.g ? Math.min(15, Math.max(1, s.g + Number(b.dataset.v))) : par + (Number(b.dataset.v) < 0 ? -1 : 1) };
    }),
    par: b => saveScore(b.dataset.p, () => ({ x: false, g: G.card(d, ui.r).par[ui.hole - 1] })),
    clear: b => {
      if (!confirm(`Fjerne scoren til ${d.players[b.dataset.p].name} på hull ${ui.hole}?`)) return false;
      for (const q of [b.dataset.p, G.partner(d, ui.r, b.dataset.p)].filter(Boolean)) Store.set(`scores/${ui.r}/${q}/h${ui.hole}`, null);
    },
    putts: b => saveScore(b.dataset.p, s => ({ p: s.p === Number(b.dataset.v) ? null : Number(b.dataset.v) })),
    gir: b => saveScore(b.dataset.p, s => ({ gir: s.gir === Number(b.dataset.v) ? null : Number(b.dataset.v) })),
    fw: b => saveScore(b.dataset.p, s => ({ fw: s.fw === Number(b.dataset.v) ? null : Number(b.dataset.v) })),
    pickup: b => saveScore(b.dataset.p, s => ({ x: !s.x, g: 0 })),
    joker: b => {
      const p = b.dataset.p, on = G.jokerHole(d, ui.r, p) === ui.hole;
      const j = on ? null : { h: ui.hole, t: Date.now() };
      for (const q of [p, G.partner(d, ui.r, p)].filter(Boolean)) Store.set(`jokers/${ui.r}/${q}`, j);
    },
    compopen: b => { ui.compOpen = ui.compOpen === b.dataset.key ? null : b.dataset.key; },
    compsave: b => {
      const v = Number($('#comp_d').value.replace(',', '.'));
      if (!(v > 0)) { $('#comp_d').focus(); return false; }
      Store.set(`comps/${ui.r}/${b.dataset.key}`, { pid: $('#comp_p').value, d: v, t: Date.now() });
      ui.compOpen = null;
    },
    compdel: b => { Store.set(`comps/${ui.r}/${b.dataset.key}`, null); ui.compOpen = null; },
    wipe: b => {
      if (!confirm(`Slette alle scorer, jokere og hullkonkurranser for ${d.rounds[b.dataset.r].day.toLowerCase()}?`)) return false;
      for (const k of ['scores', 'jokers', 'comps']) Store.set(`${k}/${b.dataset.r}`, null);
    },
    dayview: b => { ui.dayView = b.dataset.v; },
    dayrank: b => { ui.dayRank = b.dataset.v; },
    notif: b => {
      localStorage.setItem('golf:notif', b.dataset.v);
      if (b.dataset.v === 'on' && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().then(() => render(true));
    },
    showstart: () => { ui.show = { i: 0, open: false }; window.scrollTo(0, 0); },
    showclose: () => { ui.show = null; },
    shownext: () => { if (!ui.show.open) ui.show.open = true; else ui.show = { i: ui.show.i + 1, open: false }; },
    beer: () => {
      if (!ui.me) return false;
      addBeer(ui.me);
      d = G.build(Store.data);
      const n = G.beers(d).per[ui.me].total;
      toast(`🍺 Pils nr ${n} registrert <button data-act="beerundo">Angre</button>`);
    },
    beerundo: () => { removeBeer(ui.me); $('#toast').hidden = true; },
    beerplus: b => { if (b.dataset.p === ui.me || admin()) addBeer(b.dataset.p); },
    beerminus: b => { if (b.dataset.p === ui.me || admin()) removeBeer(b.dataset.p); },
    dpick: b => {
      const id = b.dataset.id, to = document.querySelector(`[data-dsel="${id}"]`)?.value;
      const x = G.dares(d).find(y => y.id === id);
      if (!x || !to || x.p !== ui.me || x.status !== 'pick') return false;
      if (G.dareUsed(d, to, x.r) >= G.dareCap) { alert(`${raw(to)} har allerede fått ${G.dareCap} utfordringer i dag. Velg en annen.`); return false; }
      const kind = b.dataset.kind, t = Date.now();
      Store.set(`dares/${id}`, { to, kind, t, from: ui.me });
      post(`mdare_${id}_pick`, ui.me, `${raw(ui.me)} (${dareLabel(x).toLowerCase()}): ${raw(to)} må ${kindText(kind)}. Film og send i gruppen innen ${G.dareMin} minutter, ellers dobbel straff!`, t);
    },
    dsent: b => {
      const x = G.dares(d).find(y => y.id === b.dataset.id);
      if (!x || x.to !== ui.me) return false;
      Store.set(`dares/${x.id}/sent`, Date.now());
    },
    dok: b => {
      const x = G.dares(d).find(y => y.id === b.dataset.id);
      if (!x || x.p !== ui.me) return false;
      const t = Date.now();
      Store.set(`dares/${x.id}/ok`, t);
      post(`mdare_${x.id}_ok`, ui.me, `${raw(ui.me)} godkjente filmen fra ${raw(x.to)}${x.doubled ? ' (doblet straff)' : ''}.`, t);
    },
    dbad: b => {
      const x = G.dares(d).find(y => y.id === b.dataset.id);
      if (!x || x.p !== ui.me) return false;
      Store.set(`dares/${x.id}/sent`, null);
      post(`mdare_${x.id}_bad_${Date.now()}`, ui.me, `${raw(ui.me)} har ikke mottatt filmen fra ${raw(x.to)} ennå.`);
    },
    ppick: b => {
      const r = b.dataset.r, k = b.dataset.key, it = G.prizes(d, r).items?.[k];
      const to = document.querySelector(`[data-psel="p_${r}_${k}"]`)?.value;
      if (!it || !to || !it.pids.includes(ui.me)) return false;
      const t = Date.now();
      Store.set(`prizes/${r}/pick/${k}_${ui.me}`, { to, t });
      post(`mprize_${r}_${k}_${ui.me}`, ui.me, `${raw(ui.me)} vant ${it.label.toLowerCase()} og valgte ${raw(to)}: ${it.text}`, t);
    },
    closeround: b => {
      if (!confirm('Avslutte runden nå og avsløre premiene for alle?')) return false;
      Store.set(`prizes/${b.dataset.r}/closed`, Date.now());
    },
    redraw: b => { [...posted].filter(k => k.startsWith('snap_' + b.dataset.r)).forEach(k => posted.delete(k)); Store.set(`prizes/${b.dataset.r}/snap`, null); },
    himgdel: b => { if (!confirm('Fjerne bildet av dette hullet for alle?')) return false; Store.set(`holeimg/${b.dataset.key}/h${b.dataset.h}`, null); },
    chatdel: b => {
      const m = chatMsgs().find(x => x.k === b.dataset.k);
      if (!m || (m.p !== ui.me && !admin())) return false;
      if (!confirm('Slette meldingen?')) return false;
      Store.set(`chat/${b.dataset.k}`, null);
    },
    chatclear: () => { if (!confirm('Tømme hele chatten for alle?')) return false; Store.set('chat', null); },
    resetpin: b => {
      if (!confirm(`Nullstille PIN-koden til ${d.players[b.dataset.p].name}? Vedkommende velger ny kode ved neste innlogging.`)) return false;
      Store.set(`pins/${b.dataset.p}`, null);
    },
    resetpins: () => { if (!confirm('Nullstille alle PIN-koder?')) return false; Store.set('pins', null); }
  };

  document.addEventListener('click', e => {
    const tab = e.target.closest('[data-tab]');
    if (tab) { e.preventDefault(); ui.tab = tab.dataset.tab; ui.compOpen = null; ui.show = null; render(true); window.scrollTo(0, 0); return; }
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    if (actions[b.dataset.act](b) !== false) render(true);
  });

  document.addEventListener('submit', e => {
    if (e.target.id !== 'chatform') return;
    e.preventDefault();
    const inp = $('#chatinput'), m = inp.value.trim().slice(0, 280);
    if (!m || !ui.me) return;
    const t = Date.now();
    Store.set(`chat/m${t}_${ui.me}${Math.random().toString(36).slice(2, 5)}`, { p: ui.me, m, t });
    inp.value = '';
    refreshChat();
  });

  document.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.dsel || el.dataset.psel) { ui.pickSel[el.dataset.dsel || el.dataset.psel] = el.value; return; }
    if (el.dataset.himg) {
      const [key, h] = el.dataset.himg.split('|'), f = el.files && el.files[0];
      if (!f) return;
      resizeImage(f).then(url => Store.set(`holeimg/${key}/h${h}`, url), () => alert('Kunne ikke lese bildet.'));
      el.value = ''; return;
    }
    if (el.dataset.dalk) { Store.set(`dares/${el.dataset.dalk}/alk`, el.checked ? true : null); return; }
    if (el.dataset.card) { ui.cardP = el.value; el.blur(); render(true); return; }
    if (!admin()) return;
    if (el.dataset.group) {
      const [r, g] = el.dataset.group.split('/');
      const list = [...document.querySelectorAll(`[data-group="${r}/${g}"]`)].map(s => s.value);
      Store.set(`rounds/${r}/${g}`, list.join(','));
    } else if (el.dataset.path) {
      let v = el.value.trim();
      if (/\/hcp2?$/.test(el.dataset.path) && v === '') Store.set(el.dataset.path, null);
      else {
        if (/\/hcp2?$|allowance$/.test(el.dataset.path)) {
          v = Number(v.replace(',', '.'));
          if (!Number.isFinite(v)) return;
        }
        if (v === '') return;
        Store.set(el.dataset.path, v);
        if (el.dataset.path.endsWith('/course')) {
          const base = el.dataset.path.replace('/course', '');
          for (const k of ['par', 'si', 'ld', 'ctp']) Store.set(`${base}/${k}`, null);
        }
      }
    } else return;
    el.blur();
    render(true);
  });

  setInterval(() => {
    let flip = false;
    document.querySelectorAll('[data-deadline]').forEach(el => {
      const ms = Number(el.dataset.deadline) - Date.now();
      if (ms <= 0) flip = true; else el.textContent = mmss(ms);
    });
    if (flip) render();
  }, 1000);

  // ---------- Varsler: nye scorer fra de andre ----------
  const NKEY = 'golf:notifseen:' + window.GOLF_CONFIG.trip + (location.search.includes('db=') ? ':test' : '');
  const notifOn = () => localStorage.getItem('golf:notif') !== 'off';
  let seen = null, nSeeded = false, ntoastTimer = null;
  try { seen = JSON.parse(localStorage.getItem(NKEY)); } catch { seen = null; }
  if (seen) nSeeded = true; else seen = {};
  const saveSeen = () => { try { localStorage.setItem(NKEY, JSON.stringify(seen)); } catch {} };

  function scoreText(data, r, p, h, s) {
    const q = G.partner(data, r, p), nm = esc(data.players[p]?.name || p) + (q ? ' + ' + esc(data.players[q]?.name || q) : ''), c = G.card(data, r), par = c.par[h - 1];
    if (s.x) return `${nm} plukket opp på hull ${h}`;
    const diff = s.g - par;
    const lab = s.g === 1 ? 'Hole in one!' : diff <= -2 ? 'Eagle' : diff === -1 ? 'Birdie' : diff === 0 ? 'Par' : diff === 1 ? 'Bogey' : diff === 2 ? 'Dobbelbogey' : '+' + diff;
    return `${nm}: ${s.g} slag på hull ${h} (${lab})`;
  }

  function announce(items) {
    if (!items.length || !notifOn()) return;
    const lines = items.slice(-3).map(x => x.text);
    const extra = items.length > 3 ? `<small>+ ${items.length - 3} til</small>` : '';
    const plain = lines.map(t => t.replace(/<[^>]+>/g, '')).join('\n') + (items.length > 3 ? `\n+ ${items.length - 3} til` : '');
    if (document.hidden) {
      if ('Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) {
        navigator.serviceWorker.ready.then(reg => reg.showNotification('Costa Cup', { body: plain, icon: 'icon.png', tag: 'score', renotify: true, vibrate: [120, 60, 120] })).catch(() => {});
      }
      return;
    }
    let el = $('#ntoast');
    if (!el) { el = document.createElement('div'); el.id = 'ntoast'; document.body.appendChild(el); }
    el.innerHTML = '🔔 ' + lines.join('<br>🔔 ') + extra; el.hidden = false;
    clearTimeout(ntoastTimer);
    ntoastTimer = setTimeout(() => { el.hidden = true; }, 5000);
    if (navigator.vibrate) navigator.vibrate(120);
  }

  function checkNew() {
    const data = G.build(Store.data), fresh = [];
    for (const r of G.ROUNDS) for (const p of G.PIDS) for (const h of G.HOLES) {
      if (G.isSecond(data, r, p)) { seen[`${r}/${p}/${h}`] = G.score(data, r, p, h)?.t || 0; continue; }
      const s = G.score(data, r, p, h);
      if (!G.done(s)) continue;
      const key = `${r}/${p}/${h}`, t = s.t || 0;
      if (seen[key] === t) continue;
      seen[key] = t;
      fresh.push({ t, text: scoreText(data, r, p, h, s) });
    }
    if (!fresh.length) return;
    saveSeen();
    // Første gang, og til databasen har svart, merkes alt som sett uten varsel.
    if (!nSeeded) { if (Store.online) nSeeded = true; return; }
    announce(fresh.sort((a, b) => a.t - b.t));
  }

  function notifCard() {
    const supported = 'Notification' in window, perm = supported ? Notification.permission : 'unsupported', on = notifOn();
    return `<section class="card"><h3>Varsler</h3>
      <p class="muted">Du får en melding hver gang noen andre fører score på et hull, uansett flight og lag. Egne scorer varsles ikke.</p>
      <div class="seg small"><button class="${on ? 'on' : ''}" data-act="notif" data-v="on">På</button><button class="${on ? '' : 'on'}" data-act="notif" data-v="off">Av</button></div>
      <p class="muted">${perm === 'granted' ? 'Systemvarsler er tillatt: meldingen vises også når appen ligger i bakgrunnen (så lenge telefonen holder den våken).' : perm === 'denied' ? 'Systemvarsler er blokkert i nettleseren. Meldingen vises bare i appen mens den er åpen.' : perm === 'unsupported' ? 'Denne nettleseren støtter ikke systemvarsler. På iPhone må appen først legges til på hjemskjermen. Meldingen vises i appen mens den er åpen.' : 'Trykk På for å tillate systemvarsler. Ellers vises meldingen bare i appen mens den er åpen.'}</p></section>`;
  }

  Store.on(checkNew);
  Store.on(() => render());
  Store.start();
  render(true);
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js');
    // Ny versjon tar over: last siden på nytt én gang så alle ser siste endring.
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); });
  }
})();
