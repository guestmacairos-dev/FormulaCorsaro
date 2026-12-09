// Formula Corsaro: Football. Manager mode across 18 leagues: fixtures, live matches, tactics, transfers, cups, seasons.
(() => {
  const { U } = GP, D = window.FBDATA, esc = U.esc;
  const S = () => GP.cur && GP.cur.state;
  const mon = m => U.money(m).replace("$", "€");
  const save = () => GP.autosave();
  const GROUP = { GK: "GK", CB: "D", LB: "D", RB: "D", DM: "M", CM: "M", AM: "M", LM: "M", RM: "M", LW: "A", RW: "A", ST: "A" };
  const NEAR = { LB: ["LM"], RB: ["RM"], LM: ["LB", "LW"], RM: ["RB", "RW"], LW: ["LM", "ST"], RW: ["RM", "ST"], AM: ["CM", "ST"], CM: ["DM", "AM"], DM: ["CM", "CB"], ST: ["LW", "RW", "AM"], CB: ["DM"] };
  // formations: back line first, strikers last. Positions on the pitch are worked out from the rows.
  const FORM_ROWS = { "4-3-3": "LB CB CB RB|CM DM CM|LW ST RW", "4-3-3 Attack": "LB CB CB RB|CM AM CM|LW ST RW", "4-4-2": "LB CB CB RB|LM CM CM RM|ST ST", "4-4-1-1": "LB CB CB RB|LM CM CM RM|AM|ST",
    "4-2-3-1": "LB CB CB RB|DM DM|LW AM RW|ST", "4-1-4-1": "LB CB CB RB|DM|LM CM CM RM|ST", "4-1-2-1-2": "LB CB CB RB|DM|CM CM|AM|ST ST", "4-3-1-2": "LB CB CB RB|CM CM CM|AM|ST ST",
    "4-2-2-2": "LB CB CB RB|DM DM|AM AM|ST ST", "4-3-2-1": "LB CB CB RB|CM CM CM|AM AM|ST", "4-5-1": "LB CB CB RB|LM CM CM CM RM|ST", "3-5-2": "CB CB CB|LM CM DM CM RM|ST ST",
    "3-4-3": "CB CB CB|LM CM CM RM|LW ST RW", "3-4-2-1": "CB CB CB|LM CM CM RM|AM AM|ST", "3-4-1-2": "CB CB CB|LM CM CM RM|AM|ST ST", "5-3-2": "LB CB CB CB RB|CM CM CM|ST ST",
    "5-4-1": "LB CB CB CB RB|LM CM CM RM|ST", "5-2-3": "LB CB CB CB RB|CM CM|LW ST RW" };
  const FORMS = {};
  Object.entries(FORM_ROWS).forEach(([f, txt]) => {
    const rows = txt.split("|").map(r => r.split(" ")), n = rows.length, slots = [["GK", 50, 92]];
    rows.forEach((row, ri) => { const y = Math.round(76 - ri * (56 / Math.max(1, n - 1))); row.forEach((pos, k) => slots.push([pos, Math.round(10 + (k + .5) * 80 / row.length), y + (/^(LB|RB|LM|RM|LW|RW)$/.test(pos) ? -3 : 0)])); });
    FORMS[f] = slots;
  });
  const MENT = { d: { n: "Defensive", att: -5, def: 5 }, b: { n: "Balanced", att: 0, def: 0 }, a: { n: "Attacking", att: 5, def: -5 } };
  const CUP_DAYS = [11, 25, 39, 53, 67, 79], CONT_DAYS = [17, 33, 49, 63, 75];
  const WIN_SUMMER = [0, 8], WIN_JAN = [44, 52];
  const TV = { ENG1: 160, ESP1: 80, ITA1: 75, GER1: 75, FRA1: 55, ENG2: 12, TUR1: 22, NED1: 18, POR1: 18, BEL1: 12, SCO1: 8, BRA1: 25, ARG1: 10, MEX1: 18, USA1: 22, KSA1: 30, JPN1: 12, AUS1: 4 };
  const CONT_SLOTS = { ENG1: 4, ESP1: 4, ITA1: 4, GER1: 4, FRA1: 3, TUR1: 2, NED1: 2, POR1: 2, BEL1: 1, SCO1: 1 };
  const wageFor = o => Math.round(2000 * Math.pow(1.135, o - 50) / 100) * 100;
  const valueFor = (o, a) => { const r = o - (a <= 19 ? -5 : a <= 21 ? -3 : a <= 23 ? -1 : a <= 28 ? 0 : a <= 30 ? 1 : a <= 32 ? 3 : 5); return Math.round(Math.pow(10, (r - 40) / 12) * 1e4 / 1000) * 1000; };
  const dayLabel = (st, d) => { const x = new Date(st.season, 7, 8); x.setDate(x.getDate() + Math.round(d * 3.4)); return x.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }); };
  Object.entries(D.clubs).forEach(([id, c]) => c.id = id);
  // club badge: your own logo if you've added one, otherwise a crest generated from the club colours
  const kit = (c, size = 20) => GP.IMG.crest("club:" + c.id, c.n, c.col, size);
  const face = (id, p, size = 26) => GP.IMG.face("pl:" + id, p.n, p.c && S() && S().clubs[p.c] ? S().clubs[p.c].col : null, size);
  const NAMES = { en: [["James", "Jack", "Harry", "Oliver", "Liam", "Noah", "Ethan", "Ryan", "Callum", "Josh"], ["Smith", "Jones", "Taylor", "Brown", "Wilson", "Walker", "Hughes", "Clarke", "Mitchell", "Turner"]],
    es: [["Pablo", "Diego", "Mateo", "Thiago", "Iker", "Hugo", "Martín", "Bruno", "Joaquín", "Santi"], ["García", "López", "Martínez", "Rodríguez", "Sánchez", "Pérez", "Gómez", "Díaz", "Romero", "Torres"]],
    pt: [["João", "Pedro", "Gabriel", "Lucas", "Rafael", "Gustavo", "Vinícius", "Diogo", "Caio", "Igor"], ["Silva", "Santos", "Oliveira", "Souza", "Costa", "Almeida", "Lima", "Ferreira", "Rocha", "Gomes"]],
    it: [["Marco", "Luca", "Matteo", "Andrea", "Lorenzo"], ["Rossi", "Russo", "Ferrari", "Bianchi", "Romano"]], de: [["Leon", "Finn", "Jonas", "Lukas", "Felix"], ["Müller", "Schmidt", "Fischer", "Weber", "Wagner"]],
    fr: [["Hugo", "Théo", "Louis", "Enzo", "Rayan"], ["Martin", "Bernard", "Dubois", "Petit", "Moreau"]], nl: [["Daan", "Sem", "Milan", "Lars", "Bram"], ["de Jong", "Jansen", "de Vries", "Bakker", "Visser"]],
    tr: [["Emre", "Burak", "Mert", "Arda", "Kerem"], ["Yılmaz", "Kaya", "Demir", "Şahin", "Çelik"]], jp: [["Haruto", "Sota", "Yuto", "Ren", "Kaito"], ["Sato", "Suzuki", "Tanaka", "Ito", "Kato"]],
    ar: [["Mohammed", "Abdullah", "Fahad", "Saud", "Faisal"], ["Al-Shehri", "Al-Dawsari", "Al-Ghamdi", "Al-Harbi", "Al-Malki"]] };
  const LANG = { England: "en", Scotland: "en", USA: "en", Australia: "en", Spain: "es", Argentina: "es", Mexico: "es", Brazil: "pt", Portugal: "pt", Italy: "it", Germany: "de", France: "fr", Belgium: "fr", Netherlands: "nl", "Türkiye": "tr", Japan: "jp", "Saudi Arabia": "ar" };

  // ---------- new world ----------
  function newWorld(clubId, saveName, start) {
    const st = { id: "fb-" + U.uid(), kind: "fb", v: 1, mode: "manager", name: saveName, season: D.season, day: 0, club: clubId,
      clubs: {}, players: {}, leagues: {}, news: [], history: [], inbox: [], results: {}, cups: {}, cont: null, seq: 0, mgr: { seasons: 0, trophies: [] } };
    Object.entries(D.clubs).forEach(([id, c]) => {
      st.clubs[id] = { id, n: c.n, lg: c.lg, col: c.col, rep: c.rep, sq: c.sq.slice(), tac: { f: c.f || "4-3-3", m: "b" }, budget: 0, bal: 0, list: [] };
    });
    Object.entries(D.players).forEach(([id, p]) => {
      st.players[id] = { n: p.n, a: p.a, pos: p.pos, nat: p.nat, o: p.o, pt: p.pt, v: p.v, w: wageFor(p.o), ce: Math.max(D.season + 1, p.ce || D.season + 2), c: p.c, inj: 0, ban: 0, s: blankStats(), u: p.u || 0, fm: p.fr ? Math.round(U.clamp((p.fr - 6.95) * 3.5, -5, 5) * 10) / 10 : 0, mo: Math.round(U.clamp(62 + ((p.u || .4) - .4) * 35, 35, 85)) };
    });
    Object.values(st.clubs).forEach(c => {
      const val = c.sq.reduce((a, id) => a + st.players[id].v, 0);
      c.budget = Math.round(val * .1 / 1e5) / 10; // € millions
      c.bal = c.budget;
    });
    D.leagues.forEach(l => { st.leagues[l.id] = { id: l.id, n: l.n, cty: l.cty, flag: l.flag, tier: l.tier, clubs: l.clubs.slice(), fx: [] }; });
    seedContinental(st, true);
    newSeason(st);
    useRealFixtures(st, start === "today");
    const me = st.clubs[clubId];
    me.tac.f = (D.clubs[clubId] && D.clubs[clubId].f) || bestFormation(st, clubId);
    me.xi = autoXI(st, clubId, me.tac.f);
    setBoard(st);
    news(st, `👔 You're the new manager of ${me.n}. The board expects ${boardText(st)}.`);
    return st;
  }
  const blankStats = () => ({ ap: 0, g: 0, as: 0, rt: 0, yc: 0, rc: 0 });
  // real 2026/27 fixtures (and, when starting "today", the real results so far) for the leagues we have them for
  const dayOf = (st, date) => Math.max(0, Math.round((new Date(date + "T12:00:00") - new Date(st.season, 7, 8)) / 864e5 / 3.4));
  function useRealFixtures(st, today) {
    if (!D.real || st.season !== D.season) return;
    Object.entries(D.real).forEach(([lid, list]) => {
      const l = st.leagues[lid]; if (!l || !list.length) return;
      l.fx = list.map(([date, h, a, hg, ag]) => ({ id: "f" + (st.seq++), d: dayOf(st, date), h, a, hg: today ? hg : null, ag: today ? ag : null, comp: lid, real: today && hg != null ? 1 : 0 }));
      l.real = 1;
    });
    if (!today || !D.asof) return;
    // catch the rest of the world (cups, other leagues) up to today
    st.catchUp = 1;
    const target = dayOf(st, D.asof) + 1;
    while (st.day < target) { simDay(st, st.day); st.day++; }
    st.catchUp = 0; st.inbox = [];
    st.news = st.news.filter(n => /🏆/.test(n.txt));
    news(st, `📅 It's ${dayLabel(st, st.day)}. Tables and results are real up to ${new Date(D.asof + "T12:00:00").toLocaleDateString("en-AU", { day: "numeric", month: "short" })}.`);
  }
  function news(st, txt) { st.news.unshift({ d: st.day, s: st.season, txt }); st.news = st.news.slice(0, 80); }

  // ---------- fixtures ----------
  function roundRobin(ids, double) {
    const t = ids.slice(); if (t.length % 2) t.push(null);
    const n = t.length, rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const m = [];
      for (let i = 0; i < n / 2; i++) { const a = t[i], b = t[n - 1 - i]; if (a && b) m.push(r % 2 ? [b, a] : [a, b]); }
      rounds.push(m); t.splice(1, 0, t.pop());
    }
    if (!double) return rounds;
    return rounds.concat(rounds.map(r => r.map(([a, b]) => [b, a])));
  }
  function newSeason(st) {
    st.day = 0; st.results = {}; st.inbox = [];
    Object.values(st.leagues).forEach(l => {
      const rounds = roundRobin(U.shuffle(l.clubs.slice()), l.clubs.length <= 24);
      const N = rounds.length;
      l.fx = [];
      rounds.forEach((ms, r) => { const day = 2 + 2 * Math.round(r * 41 / Math.max(1, N - 1)); ms.forEach(([h, a]) => l.fx.push({ id: "f" + (st.seq++), d: day, h, a, hg: null, ag: null, comp: l.id })); });
    });
    // domestic cups (one per country)
    st.cups = {};
    const byCty = {};
    Object.values(st.leagues).forEach(l => (byCty[l.cty] = byCty[l.cty] || []).push(...l.clubs));
    Object.entries(byCty).forEach(([cty, ids]) => { st.cups[cty] = { n: cupName(cty), cty, alive: ids.slice(), round: 0, fx: [], winner: null }; drawCup(st, st.cups[cty], CUP_DAYS); });
    if (st.cont) { st.cont.round = 0; st.cont.fx = []; st.cont.winner = null; st.cont.alive = st.cont.teams.slice(); drawCup(st, st.cont, CONT_DAYS); }
    Object.values(st.players).forEach(p => { p.s = blankStats(); p.ban = 0; });
  }
  function cupName(cty) { return { England: "FA Cup", Spain: "Copa del Rey", Italy: "Coppa Italia", Germany: "DFB-Pokal", France: "Coupe de France", "Türkiye": "Turkish Cup", Netherlands: "KNVB Cup", Portugal: "Taça de Portugal", Belgium: "Belgian Cup", Scotland: "Scottish Cup", Brazil: "Copa do Brasil", Argentina: "Copa Argentina", Mexico: "Copa MX", USA: "US Open Cup", "Saudi Arabia": "King's Cup", Japan: "Emperor's Cup", Australia: "Australia Cup" }[cty] || cty + " Cup"; }
  function drawCup(st, cup, days) {
    const alive = U.shuffle(cup.alive.slice());
    let size = 1; while (size < alive.length) size *= 2;
    const byes = size - alive.length, sorted = alive.slice().sort((a, b) => st.clubs[b].rep - st.clubs[a].rep);
    const byeSet = new Set(sorted.slice(0, byes));
    const playing = alive.filter(id => !byeSet.has(id));
    cup.byes = [...byeSet];
    const day = days[Math.min(cup.round, days.length - 1)] + (cup.round >= days.length ? (cup.round - days.length + 1) * 4 : 0);
    for (let i = 0; i + 1 < playing.length; i += 2) cup.fx.push({ id: "f" + (st.seq++), d: day, h: playing[i], a: playing[i + 1], hg: null, ag: null, comp: cup.cty ? "cup:" + cup.cty : "cont", rnd: cup.round, of: size, ko: true });
  }
  function seedContinental(st, first) {
    const teams = [];
    Object.entries(CONT_SLOTS).forEach(([lid, n]) => {
      const l = st.leagues[lid]; if (!l) return;
      const order = first ? l.clubs.slice().sort((a, b) => st.clubs[b].rep - st.clubs[a].rep) : table(st, lid).map(r => r.id);
      teams.push(...order.slice(0, n));
    });
    const rest = Object.keys(CONT_SLOTS).flatMap(lid => st.leagues[lid] ? st.leagues[lid].clubs : []).filter(id => !teams.includes(id)).sort((a, b) => st.clubs[b].rep - st.clubs[a].rep);
    while (teams.length < 32 && rest.length) teams.push(rest.shift());
    st.cont = { n: "Champions Cup", teams, alive: teams.slice(), round: 0, fx: [], winner: null };
  }
  const allFixtures = st => [].concat(...Object.values(st.leagues).map(l => l.fx), ...Object.values(st.cups).map(c => c.fx), st.cont ? st.cont.fx : []);
  function myNext(st) { return allFixtures(st).filter(f => f.hg == null && (f.h === st.club || f.a === st.club)).sort((a, b) => a.d - b.d)[0]; }
  function compName(st, comp) { if (comp === "cont") return st.cont.n; if (comp.startsWith("cup:")) return st.cups[comp.slice(4)].n; return st.leagues[comp].n; }

  // ---------- team strength ----------
  // Dynamic OVR (like FC 27): a player's rating today = base rating + form + a little for morale
  const curO = p => U.clamp(p.o + (p.fm || 0) + ((p.mo != null ? p.mo : 65) - 65) / 12, 35, 99);
  function eff(p, slot) {
    if (!p) return 30;
    const o = curO(p);
    if (p.pos === slot) return o;
    if (slot === "GK" || p.pos === "GK") return o - 35;
    if ((NEAR[slot] || []).includes(p.pos)) return o - 2;
    return GROUP[p.pos] === GROUP[slot] ? o - 5 : o - 14;
  }
  const okFor = (st, cid, id) => { const p = st.players[id]; return p && p.c === cid && !p.inj && !p.ban; };
  // keep the line-up you picked; only swap out players who are injured, banned or gone
  function fillXI(st, cid) {
    const c = st.clubs[cid], slots = FORMS[c.tac.f] || FORMS["4-3-3"];
    if (!c.xi || c.xi.length !== slots.length) { c.xi = autoXI(st, cid); return []; }
    const out = [], used = new Set(c.xi.filter(id => okFor(st, cid, id)));
    c.xi = c.xi.map((id, i) => {
      if (okFor(st, cid, id)) return id;
      let best = null, bv = -1;
      c.sq.forEach(x => { if (used.has(x) || !okFor(st, cid, x)) return; const v = eff(st.players[x], slots[i][0]); if (v > bv) { bv = v; best = x; } });
      if (id && st.players[id]) out.push([id, best]);
      if (best) used.add(best);
      return best;
    });
    return out;
  }
  // new formation: keep the same players, put each in the slot that suits them best
  function refitXI(st, cid, f) {
    const c = st.clubs[cid], slots = FORMS[f], pool = (c.xi || []).filter(id => okFor(st, cid, id));
    c.tac.f = f; c.xi = assign(st, slots, pool, false); fillXI(st, cid);
  }
  // pick the XI: best player-slot pairs first (so a striker plays up front, not at left-back); regulars get a nudge
  function assign(st, slots, ids, bonus) {
    const pairs = [];
    ids.forEach(id => { const p = st.players[id]; slots.forEach((sl, i) => pairs.push([eff(p, sl[0]) + (bonus ? 5 * (p.u || 0) : 0), i, id])); });
    pairs.sort((a, b) => b[0] - a[0]);
    const xi = new Array(slots.length).fill(null), used = new Set();
    for (const [, i, id] of pairs) { if (xi[i] || used.has(id)) continue; xi[i] = id; used.add(id); }
    return xi;
  }
  function autoXI(st, cid, f) {
    const c = st.clubs[cid], slots = FORMS[f || c.tac.f] || FORMS["4-3-3"];
    return assign(st, slots, c.sq.filter(id => okFor(st, cid, id)), true);
  }
  function bestFormation(st, cid) {
    let best = "4-3-3", bv = -1;
    Object.keys(FORMS).forEach(f => { const xi = autoXI(st, cid, f); const v = xi.reduce((a, id, i) => a + eff(st.players[id], FORMS[f][i][0]), 0); if (v > bv) { bv = v; best = f; } });
    return best;
  }
  function strength(st, cid, xi, f, m) {
    const c = st.clubs[cid]; f = f || c.tac.f; xi = xi || (cid === st.club && c.xi ? c.xi : autoXI(st, cid, f));
    const slots = FORMS[f]; let att = 0, mid = 0, def = 0, na = 0, nm = 0, nd = 0;
    xi.forEach((id, i) => {
      const p = st.players[id]; const v = p && !p.inj && !p.ban ? eff(p, slots[i][0]) : 35, g = slots[i][0] === "GK" ? "GK" : GROUP[slots[i][0]];
      if (g === "A") { att += v; na++; } else if (g === "M") { mid += v; nm++; } else { def += v * (g === "GK" ? 1.4 : 1); nd += g === "GK" ? 1.4 : 1; }
    });
    const mt = MENT[m || c.tac.m] || MENT.b;
    att = (na ? att / na : 50) * .65 + (nm ? mid / nm : 50) * .35 + mt.att; def = (nd ? def / nd : 50) * .8 + (nm ? mid / nm : 50) * .2 + mt.def; mid = nm ? mid / nm : 50;
    if (cid === st.club) { const b = DIFF_BOOST[st.diff] || 0; att += b; mid += b; def += b; }
    return { att, mid, def, all: att * .38 + mid * .3 + def * .32 };
  }
  // difficulty: how much your team plays above or below itself, transfer prices, and how patient the board is
  const DIFF_BOOST = { easy: 2.5, normal: 0, hard: -1.5, legend: -3 }, DIFF_PRICE = { easy: .85, normal: 1, hard: 1.12, legend: 1.25 }, DIFF_BOARD = { easy: 3, normal: 0, hard: -1, legend: -3 };
  const sCache = {};
  function quickStrength(st, cid) { const k = cid + ":" + st.day; if (!sCache[k]) sCache[k] = strength(st, cid); return sCache[k]; }

  // ---------- quick result ----------
  function poisson(l) { let L = Math.exp(-l), k = 0, p = 1; do { k++; p *= Math.random(); } while (p > L); return k - 1; }
  function quickPlay(st, f) {
    const A = quickStrength(st, f.h), B = quickStrength(st, f.a);
    const home = f.comp === "cont" && f.rnd === 4 ? 0 : 2.2;
    const lh = U.clamp(Math.exp(.3 + (A.att - B.def + home) * .045), .15, 4.5), la = U.clamp(Math.exp(.08 + (B.att - A.def - home) * .045), .1, 4);
    f.hg = poisson(lh); f.ag = poisson(la);
    decBans(st, f.h); decBans(st, f.a);
    if (Math.random() < .1) { const c = st.clubs[Math.random() < .5 ? f.h : f.a]; const id = U.pick(c.sq); if (id && st.players[id]) { st.players[id].ban = 1; st.players[id].s.rc++; } }
    creditScorers(st, f.h, f.hg); creditScorers(st, f.a, f.ag);
    appearances(st, f.h, f.hg, f.ag); appearances(st, f.a, f.ag, f.hg);
    if (f.ko && f.hg === f.ag) f.pen = Math.random() < .5 + (A.all - B.all) * .02 ? "h" : "a";
  }
  function decBans(st, cid) { st.clubs[cid].sq.forEach(id => { const p = st.players[id]; if (p && p.ban > 0) p.ban--; }); }
  function pickScorer(st, cid) {
    const c = st.clubs[cid], ids = c.sq.filter(id => !st.players[id].inj);
    const w = { ST: 6, LW: 3.5, RW: 3.5, AM: 3, CM: 1.3, LM: 1.6, RM: 1.6, DM: .6, LB: .4, RB: .4, CB: .45, GK: 0 };
    let tot = 0; const arr = ids.slice(0, 26).map(id => { const p = st.players[id]; const x = (w[p.pos] || 1) * Math.pow(p.o / 70, 4); tot += x; return [id, x]; });
    let r = Math.random() * tot; for (const [id, x] of arr) { r -= x; if (r <= 0) return id; } return arr[0] && arr[0][0];
  }
  // form and morale after every match: good games lift form, playing time and winning keep players happy
  function afterMatch(st, cid, rated, gd) {
    const c = st.clubs[cid]; if (!c) return;
    const top = c.sq.map(id => st.players[id]).filter(Boolean).sort((a, b) => b.o - a.o)[12];
    c.sq.forEach(id => {
      const p = st.players[id]; if (!p) return;
      if (p.fm == null) p.fm = 0; if (p.mo == null) p.mo = 65;
      if (rated[id] != null) {
        p.fm = U.clamp(p.fm * .85 + (rated[id] - 6.7) * .9, -6, 6);
        p.mo += 1.2 + (gd > 0 ? 2 : gd < 0 ? -2 : 0);
      } else {
        p.fm *= .92;
        const expects = (top && p.o >= top.o) || (p.u || 0) >= .5;
        p.mo -= p.inj ? .3 : expects ? 2.2 : .6;
        if (cid === st.club && expects && p.mo < 30 && !p.moaned && !p.inj) { p.moaned = 1; news(st, `😠 ${p.n} is unhappy about his playing time.`); }
      }
      p.mo = U.clamp(p.mo, 5, 99); if (p.mo > 45) p.moaned = 0;
      p.fm = Math.round(p.fm * 10) / 10;
    });
  }
  function creditScorers(st, cid, n) { for (let i = 0; i < n; i++) { const s = pickScorer(st, cid); if (s) st.players[s].s.g++; if (Math.random() < .7) { const a = pickScorer(st, cid); if (a && a !== s) st.players[a].s.as++; } } }
  function appearances(st, cid, gf, ga) {
    const c = st.clubs[cid], xi = cid === st.club && c.xi ? c.xi : autoXI(st, cid);
    const rated = {};
    xi.forEach(id => { const p = st.players[id]; if (!p) return; p.s.ap++; const r = U.clamp(6.4 + (gf - ga) * .3 + (curO(p) - 70) * .03 + U.gauss() * .5, 4.5, 9.8); p.s.rt += r; rated[id] = r; });
    afterMatch(st, cid, rated, gf - ga);
    if (Math.random() < .08) { const id = U.pick(xi); if (id && st.players[id]) { st.players[id].inj = U.ri(2, 12); } }
  }

  // ---------- advancing time ----------
  function cupAdvance(st, cup, days, isCont) {
    const fx = cup.fx.filter(f => f.rnd === cup.round);
    if (!fx.length || fx.some(f => f.hg == null)) return;
    const winners = fx.map(f => f.hg > f.ag || (f.hg === f.ag && f.pen === "h") ? f.h : f.a);
    cup.alive = winners.concat(cup.byes || []); cup.byes = [];
    if (cup.alive.length === 1) {
      cup.winner = cup.alive[0];
      news(st, `🏆 ${st.clubs[cup.winner].n} win the ${cup.n}!`);
      if (cup.winner === st.club) st.mgr.trophies.push(`${cup.n} ${st.season}/${String(st.season + 1).slice(2)}`);
      return;
    }
    cup.round++; drawCup(st, cup, days);
    if (cup.alive.includes(st.club)) { const f = cup.fx.find(x => x.rnd === cup.round && (x.h === st.club || x.a === st.club)); if (f) news(st, `🎟 ${cup.n} draw: ${st.clubs[f.h].n} vs ${st.clubs[f.a].n}.`); }
  }
  function simDay(st, d, skipMine) {
    allFixtures(st).filter(f => f.d === d && f.hg == null).forEach(f => {
      if (skipMine && (f.h === st.club || f.a === st.club)) return;
      quickPlay(st, f);
    });
    Object.values(st.cups).forEach(c => cupAdvance(st, c, CUP_DAYS));
    if (st.cont) cupAdvance(st, st.cont, CONT_DAYS, true);
    // daily-ish: injuries heal, wages, AI transfers in windows
    Object.values(st.players).forEach(p => { if (p.inj > 0) p.inj--; });
    if (d % 2 === 0) Object.entries(st.clubs).forEach(([id, c]) => { const wb = wageBill(st, id) / 1e6; c.bal -= wb * .5; });
    if (inWindow(st, d) && !st.catchUp) aiTransfers(st);
    if (inWindow(st, d) && !st.catchUp && Math.random() < .25) incomingBid(st);
  }
  const inWindow = (st, d = st.day) => (d >= WIN_SUMMER[0] && d <= WIN_SUMMER[1]) || (d >= WIN_JAN[0] && d <= WIN_JAN[1]);
  function wageBill(st, cid) { return st.clubs[cid].sq.reduce((a, id) => a + (st.players[id] ? st.players[id].w : 0), 0); }
  function lastDay(st) { return Math.max(...allFixtures(st).map(f => f.d)); }
  // Continue: play every day up to your next match, then stop
  function advance(st) {
    const next = myNext(st);
    const target = next ? next.d : lastDay(st) + 1;
    while (st.day < target) {
      simDay(st, st.day);
      // collect the home gate for your home league matches
      st.day++;
      if (st.day === WIN_SUMMER[1] + 1) news(st, "🔒 The summer transfer window has closed.");
      if (st.day === WIN_JAN[0]) { news(st, "🔓 The January transfer window is open."); const n = expiring(st).length; if (n) news(st, `✍️ ${n} of your players are out of contract this summer. Renew them from the Squad page.`); }
      if (st.day === WIN_JAN[1] + 1) news(st, "🔒 The January window has closed.");
    }
    return next;
  }

  // ---------- tables ----------
  function table(st, lid) {
    const l = st.leagues[lid], rows = {};
    l.clubs.forEach(id => rows[id] = { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] });
    l.fx.filter(f => f.hg != null).sort((a, b) => a.d - b.d).forEach(f => {
      const h = rows[f.h], a = rows[f.a]; if (!h || !a) return;
      h.p++; a.p++; h.gf += f.hg; h.ga += f.ag; a.gf += f.ag; a.ga += f.hg;
      if (f.hg > f.ag) { h.w++; a.l++; h.pts += 3; h.form.push("W"); a.form.push("L"); }
      else if (f.hg < f.ag) { a.w++; h.l++; a.pts += 3; h.form.push("L"); a.form.push("W"); }
      else { h.d++; a.d++; h.pts++; a.pts++; h.form.push("D"); a.form.push("D"); }
    });
    return Object.values(rows).sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || st.clubs[a.id].n.localeCompare(st.clubs[b.id].n));
  }
  function setBoard(st) {
    const l = st.leagues[st.clubs[st.club].lg];
    const rank = l.clubs.slice().sort((a, b) => st.clubs[b].rep - st.clubs[a].rep).indexOf(st.club) + 1;
    st.board = { target: rank <= 1 ? 1 : rank <= 4 ? Math.max(2, rank) : Math.min(l.clubs.length - 3, rank + 1), conf: 70 };
  }
  function boardText(st) { const t = st.board.target, n = st.leagues[st.clubs[st.club].lg].clubs.length; return t === 1 ? "the title" : t <= 4 ? `a top ${t} finish` : t >= n - 3 ? "survival" : `at least ${U.ord(t)} place`; }

  // ---------- transfers ----------
  function askPrice(st, pid) {
    const p = st.players[pid], c = st.clubs[p.c];
    const rank = c ? c.sq.slice().sort((a, b) => st.players[b].o - st.players[a].o).indexOf(pid) : 20;
    const yrs = Math.max(0, p.ce - st.season - 1);
    return Math.round(p.v * (rank < 3 ? 1.5 : rank < 8 ? 1.25 : 1.05) * (yrs === 0 ? .6 : 1) * (DIFF_PRICE[st.diff] || 1) / 1e5) * 1e5;
  }
  function willJoin(st, pid, wage) {
    const p = st.players[pid], from = st.clubs[p.c], to = st.clubs[st.club];
    let score = (to.rep - (from ? from.rep : 40)) * 1.2 + (wage / p.w - 1) * 60 + 10;
    if (p.a >= 31) score += 10;
    return score > U.rnd(-5, 15);
  }
  function moveP(st, pid, toId, fee, wage) {
    const p = st.players[pid], from = st.clubs[p.c];
    if (from) { from.sq = from.sq.filter(x => x !== pid); from.bal += fee / 1e6; if (from.xi) from.xi = from.xi.map(x => x === pid ? null : x); }
    const to = st.clubs[toId]; to.sq.push(pid); to.bal -= fee / 1e6; p.c = toId; p.w = wage || p.w; p.ce = st.season + U.ri(2, 5);
  }
  function aiTransfers(st) {
    const ids = Object.keys(st.clubs).filter(id => id !== st.club);
    for (let k = 0; k < 6; k++) {
      const buyer = st.clubs[U.pick(ids)];
      if (buyer.bal < 1 || buyer.sq.length > 30) continue;
      // find the weakest position group and look for an upgrade at a smaller club
      const avg = buyer.sq.reduce((a, id) => a + st.players[id].o, 0) / buyer.sq.length;
      const cands = Object.entries(st.players).filter(([id, p]) => p.c && p.c !== st.club && st.clubs[p.c] && st.clubs[p.c].rep < buyer.rep && p.o > avg + 2 && p.v / 1e6 < buyer.bal * .8 && Math.random() < .02);
      if (!cands.length) continue;
      const [pid, p] = U.pick(cands); const fee = askPrice(st, pid);
      if (fee / 1e6 > buyer.bal) continue;
      const fromN = st.clubs[p.c].n, toId = Object.keys(st.clubs).find(id => st.clubs[id] === buyer);
      moveP(st, pid, toId, fee, Math.round(p.w * 1.2));
      if (p.o >= 78 || st.clubs[toId].lg === st.clubs[st.club].lg) news(st, `💸 ${p.n} joins ${buyer.n} from ${fromN} for ${U.eur(fee)}.`);
    }
  }
  function incomingBid(st) {
    const me = st.clubs[st.club];
    const listed = me.list || [];
    const pool = me.sq.filter(id => listed.includes(id) || Math.random() < .15);
    if (!pool.length) return;
    const pid = U.pick(pool), p = st.players[pid];
    const buyers = Object.keys(st.clubs).filter(id => id !== st.club && st.clubs[id].bal * 1e6 > p.v * .8 && st.clubs[id].rep >= me.rep - 25);
    if (!buyers.length) return;
    const b = U.pick(buyers), fee = Math.round(p.v * U.rnd(listed.includes(pid) ? .8 : .95, 1.35) / 1e5) * 1e5;
    if (st.inbox.some(x => x.pid === pid)) return;
    st.inbox.push({ id: "o" + (st.seq++), pid, from: b, fee, day: st.day });
    news(st, `📨 ${st.clubs[b].n} bid ${U.eur(fee)} for ${p.n}.`);
  }

  // ---------- end of season ----------
  function endSeason(st) {
    const myL = st.clubs[st.club].lg, tbl = table(st, myL), myPos = tbl.findIndex(r => r.id === st.club) + 1;
    const champs = {}; Object.values(st.leagues).forEach(l => champs[l.id] = table(st, l.id)[0].id);
    if (champs[myL] === st.club) st.mgr.trophies.push(`${st.leagues[myL].n} ${st.season}/${String(st.season + 1).slice(2)}`);
    st.history.push({ s: st.season, club: st.club, cn: st.clubs[st.club].n, lg: st.leagues[myL].n, pos: myPos, champs: Object.fromEntries(Object.entries(champs).map(([k, v]) => [k, st.clubs[v].n])),
      cup: (st.cups[st.leagues[myL].cty] || {}).winner ? st.clubs[st.cups[st.leagues[myL].cty].winner].n : "—", cont: st.cont && st.cont.winner ? st.clubs[st.cont.winner].n : "—",
      top: topScorers(st, myL, 1).map(([id, p]) => `${p.n} (${p.s.g})`)[0] || "" });
    // prize money
    Object.values(st.leagues).forEach(l => { const t = table(st, l.id), n = t.length; t.forEach((r, i) => { st.clubs[r.id].bal += (TV[l.id] || 8) * (1.4 - i / n); }); });
    const sacked = myPos > st.board.target + (st.board.target <= 4 ? 5 : 6) + (DIFF_BOARD[st.diff] || 0);
    // promotion / relegation (England)
    const p1 = table(st, "ENG1"), p2 = table(st, "ENG2");
    const down = p1.slice(-3).map(r => r.id), up = p2.slice(0, 3).map(r => r.id);
    st.leagues.ENG1.clubs = st.leagues.ENG1.clubs.filter(id => !down.includes(id)).concat(up);
    st.leagues.ENG2.clubs = st.leagues.ENG2.clubs.filter(id => !up.includes(id)).concat(down);
    up.forEach(id => st.clubs[id].lg = "ENG1"); down.forEach(id => st.clubs[id].lg = "ENG2");
    if (up.includes(st.club)) news(st, "🎉 PROMOTED to the Premier League!"); if (down.includes(st.club)) news(st, "😞 Relegated to the Championship.");
    // continental places from this season's tables
    seedContinental(st, false);
    // players: age, develop, retire, contracts
    const freeAgents = [];
    Object.entries(st.players).forEach(([id, p]) => {
      p.a++; p.fm = (p.fm || 0) * .3; p.mo = Math.round((p.mo != null ? p.mo : 65) * .5 + 33); p.u = (p.u || 0) * .5;
      const played = p.s.ap;
      if (p.a <= 23) p.o = Math.min(p.pt, p.o + Math.max(0, (p.pt - p.o) * (played > 15 ? .28 : .14) + U.rnd(-1, 2)));
      else if (p.a <= 29) p.o = Math.min(p.pt, p.o + U.rnd(-1, 1.5));
      else if (p.a <= 32) p.o -= U.rnd(0, 2);
      else p.o -= U.rnd(1, 4);
      p.o = Math.round(U.clamp(p.o, 40, 95)); p.pt = Math.max(p.pt, p.o); p.v = valueFor(p.o, p.a);
      if (p.a >= 38 || (p.a >= 34 && Math.random() < .35)) { retire(st, id); return; }
      if (p.ce <= st.season + 1 && p.c && p.c !== st.club) { if (Math.random() < .75) p.ce = st.season + U.ri(2, 4); else { leave(st, id); freeAgents.push(id); } }
    });
    // your expiring contracts: they leave unless you renewed them
    st.clubs[st.club].sq.slice().forEach(id => { const p = st.players[id]; if (p.ce <= st.season + 1) { news(st, `👋 ${p.n}'s contract ran out. He's left the club.`); leave(st, id); freeAgents.push(id); } });
    // youth intake + fill squads with free agents
    Object.entries(st.clubs).forEach(([cid, c]) => { for (let i = 0; i < 2; i++) youth(st, cid); });
    Object.entries(st.clubs).forEach(([cid, c]) => {
      while (c.sq.length < 22 && freeAgents.length) { const id = freeAgents.shift(); const p = st.players[id]; p.c = cid; p.ce = st.season + 2; c.sq.push(id); }
    });
    freeAgents.forEach(id => { st.players[id].c = null; });
    st.free = freeAgents;
    Object.values(st.clubs).forEach(c => { const val = c.sq.reduce((a, id) => a + st.players[id].v, 0); c.rep = Math.round(U.clamp(c.rep * .85 + (30 + 65 * (Math.log10(Math.max(val, 1e6)) - 6) / 3.2) * .15, 25, 99)); });
    st.season++; st.mgr.seasons++; st.renewAsked = 0;
    newSeason(st);
    const me = st.clubs[st.club]; fillXI(st, st.club); setBoard(st);
    return { myPos, sacked };
  }
  function retire(st, id) { const p = st.players[id]; leave(st, id); delete st.players[id]; }
  function leave(st, id) { const p = st.players[id]; const c = st.clubs[p.c]; if (c) { c.sq = c.sq.filter(x => x !== id); if (c.xi) c.xi = c.xi.map(x => x === id ? null : x); c.list = (c.list || []).filter(x => x !== id); } p.c = null; }
  function youth(st, cid) {
    const c = st.clubs[cid], cty = st.leagues[c.lg].cty, L = NAMES[LANG[cty] || "en"];
    const pos = U.pick(["GK", "CB", "CB", "LB", "RB", "DM", "CM", "CM", "AM", "LW", "RW", "ST", "ST"]);
    const o = Math.round(U.clamp(42 + c.rep * .18 + U.rnd(-4, 6), 42, 68)), pt = Math.round(U.clamp(o + U.rnd(10, 22) + c.rep * .08, o, 94));
    const id = "y" + (st.seq++);
    st.players[id] = { n: U.pick(L[0]) + " " + U.pick(L[1]), a: U.ri(16, 18), pos, nat: (D.leagues.find(l => l.cty === cty) || {}).flag || "", o, pt, v: valueFor(o, 17), w: wageFor(o), ce: st.season + 3, c: cid, inj: 0, ban: 0, s: blankStats(), youth: 1 };
    c.sq.push(id);
  }
  function topScorers(st, lid, n) {
    const ids = new Set(st.leagues[lid].clubs);
    return Object.entries(st.players).filter(([id, p]) => p.c && ids.has(p.c) && p.s.g > 0).sort((a, b) => b[1].s.g - a[1].s.g || b[1].s.as - a[1].s.as).slice(0, n);
  }

  // ---------- live match engine ----------
  const COMM = {
    goal: ["GOAL! {p} finishes it off!", "GOAL! {p} smashes it into the top corner!", "GOAL! A cool finish from {p}.", "GOAL! {p} heads it home!", "GOAL! {p} slots it past the keeper!"],
    save: ["Big save! {k} keeps out {p}'s effort.", "{p} forces a fine stop from {k}.", "{k} gets down well to deny {p}."],
    miss: ["{p} blazes it over.", "{p} drags a shot wide.", "So close! {p} hits the post!", "{p} can't keep the header down."],
    chance: ["{t} are pressing high.", "{t} knock it around at the back.", "Good spell of possession for {t}.", "{t} win a corner."]
  };
  function newMatch(st, f) {
    const me = st.clubs[st.club];
    const mine = f.h === st.club ? "h" : "a";
    fillXI(st, st.club);
    const side = id => ({ id, f: id === st.club ? me.tac.f : st.clubs[id].tac.f || bestFormation(st, id), m: id === st.club ? me.tac.m : "b", xi: id === st.club ? (me.xi || autoXI(st, id)).slice() : autoXI(st, id), subs: 0, onPitch: null });
    const M = { f, min: 0, h: side(f.h), a: side(f.a), hg: 0, ag: 0, ev: [], stats: { sh: [0, 0], ot: [0, 0], xg: [0, 0], pos: [0, 0] }, mine, done: false, scorers: [], speed: 1, paused: false, cards: {}, reds: [] };
    [M.h, M.a].forEach(s => { s.onPitch = s.xi.slice(); });
    M.ev.push({ m: 0, t: `Kick-off at ${st.clubs[f.h].n}. ${compName(st, f.comp)}.` });
    return M;
  }
  function mStrength(st, M, k) { const s = M[k]; return strength(st, s.id, s.onPitch, s.f, s.m); }
  function matchMinute(st, M) {
    M.min++;
    const A = mStrength(st, M, "h"), B = mStrength(st, M, "a");
    const homeAdv = M.f.comp === "cont" && M.f.rnd === 4 ? 0 : 2;
    const pH = U.clamp(.5 + (A.mid - B.mid + homeAdv) * .01, .3, .7);
    M.stats.pos[0] += pH; M.stats.pos[1] += 1 - pH;
    M.vis = { poss: Math.random() < pH ? "h" : "a", kind: "poss", t: performance.now(), r: Math.random() };
    // same expected-goals model as the quick sim, spread over 90 minutes as shots
    const lam = { h: U.clamp(Math.exp(.3 + (A.att - B.def + homeAdv) * .045), .15, 4.5), a: U.clamp(Math.exp(.08 + (B.att - A.def - homeAdv) * .045), .1, 4) };
    const QM = .11, shotP = k => Math.min(.45, lam[k] / (90 * QM));
    const atkSide = Math.random() < shotP("h") / (shotP("h") + shotP("a")) ? "h" : "a", defSide = atkSide === "h" ? "a" : "h";
    const att = atkSide === "h" ? A : B, def = atkSide === "h" ? B : A;
    const chanceP = shotP("h") + shotP("a") - shotP("h") * shotP("a");
    const ti = atkSide === "h" ? 0 : 1, tName = st.clubs[M[atkSide].id].n;
    if (Math.random() < chanceP) {
      const shooter = pickFrom(st, M[atkSide].onPitch, M[atkSide].f), keeper = st.players[M[defSide].onPitch[0]];
      const q = U.rnd(.02, .2);
      M.stats.sh[ti]++; M.stats.xg[ti] += q;
      const sp = st.players[shooter] || { n: "a striker" };
      M.vis = { poss: atkSide, kind: "shot", t: performance.now(), r: Math.random() };
      if (Math.random() < q) {
        M.vis.kind = "goal";
        M.stats.ot[ti]++; if (atkSide === "h") M.hg++; else M.ag++;
        const ast = Math.random() < .7 ? pickFrom(st, M[atkSide].onPitch.filter(x => x !== shooter), M[atkSide].f) : null;
        M.scorers.push({ side: atkSide, p: shooter, a: ast, m: M.min });
        M.ev.push({ m: M.min, t: U.pick(COMM.goal).replace("{p}", sp.n) + (ast && st.players[ast] ? ` Assist: ${st.players[ast].n}.` : "") + ` ${M.hg}–${M.ag}`, goal: atkSide, mine: atkSide === M.mine });
      } else if (Math.random() < .45) {
        M.stats.ot[ti]++; M.ev.push({ m: M.min, t: U.pick(COMM.save).replace("{p}", sp.n).replace("{k}", keeper ? keeper.n : "the keeper") });
      } else if (Math.random() < .55) M.ev.push({ m: M.min, t: U.pick(COMM.miss).replace("{p}", sp.n) });
    } else if (Math.random() < .05) M.ev.push({ m: M.min, t: U.pick(COMM.chance).replace("{t}", tName), dim: true });
    // cards & knocks
    if (Math.random() < .035) {
      const side = Math.random() < .5 ? "h" : "a", pid = U.pick(M[side].onPitch.slice(1)), p = st.players[pid];
      if (p) {
        M.cards[pid] = (M.cards[pid] || 0) + 1;
        if (M.cards[pid] >= 2 || Math.random() < .06) { M[side].onPitch = M[side].onPitch.map(x => x === pid ? null : x); M.ev.push({ m: M.min, t: `🟥 RED CARD! ${p.n} is sent off.`, big: true }); M.reds.push(pid); p.s.rc++; }
        else { M.ev.push({ m: M.min, t: `🟨 Yellow card for ${p.n}.`, dim: true }); p.s.yc++; }
      }
    }
    if (Math.random() < .006) {
      const side = Math.random() < .5 ? "h" : "a", pid = U.pick(M[side].onPitch.filter(Boolean)), p = st.players[pid];
      if (p) { p.inj = U.ri(3, 16); M.ev.push({ m: M.min, t: `🤕 ${p.n} goes down injured.`, big: side === M.mine }); if (side !== M.mine || true) aiSub(st, M, side, pid); }
    }
    if (M.min >= 60 && M[M.mine === "h" ? "a" : "h"].subs < 3 && Math.random() < .04) aiSub(st, M, M.mine === "h" ? "a" : "h");
    if (M.min === 45) M.ev.push({ m: 45, t: `Half-time: ${M.hg}–${M.ag}.` });
    if (M.min >= 90) { M.done = true; M.ev.push({ m: 90, t: `Full-time: ${st.clubs[M.f.h].n} ${M.hg}–${M.ag} ${st.clubs[M.f.a].n}.`, big: true }); }
  }
  function pickFrom(st, ids, f) {
    const w = { ST: 6, LW: 3.5, RW: 3.5, AM: 3, CM: 1.3, LM: 1.8, RM: 1.8, DM: .6, LB: .4, RB: .4, CB: .5, GK: 0 };
    const slots = FORMS[f]; let tot = 0;
    const arr = ids.map((id, i) => { const p = id && st.players[id]; const x = p ? (w[slots[i] ? slots[i][0] : p.pos] || 1) * Math.pow(p.o / 70, 3) : 0; tot += x; return [id, x]; });
    let r = Math.random() * tot; for (const [id, x] of arr) { r -= x; if (r <= 0) return id; } return arr.find(a => a[0])[0];
  }
  function aiSub(st, M, side, outId) {
    const s = M[side]; if (s.subs >= 5) return;
    const c = st.clubs[s.id], bench = c.sq.filter(id => !s.onPitch.includes(id) && !s.xi.includes(id) && st.players[id] && !st.players[id].inj && !st.players[id].ban);
    const idx = outId ? s.onPitch.indexOf(outId) : U.ri(5, 10); if (idx < 0) return;
    const slot = FORMS[s.f][idx][0];
    let best = null, bv = -1; bench.forEach(id => { const v = eff(st.players[id], slot); if (v > bv) { bv = v; best = id; } });
    if (!best) return;
    const out = s.onPitch[idx]; s.onPitch[idx] = best; s.subs++; s.used = (s.used || []).concat(best);
    M.ev.push({ m: M.min, t: `🔁 ${st.clubs[s.id].n}: ${st.players[best].n} on${out && st.players[out] ? " for " + st.players[out].n : ""}.`, dim: true });
  }
  function finishMatch(st, M) {
    const f = M.f; f.hg = M.hg; f.ag = M.ag;
    decBans(st, f.h); decBans(st, f.a); M.reds.forEach(id => { if (st.players[id]) st.players[id].ban = 1; });
    if (f.ko && f.hg === f.ag) { f.pen = Math.random() < .5 ? "h" : "a"; M.ev.push({ m: 90, t: `Penalties! ${st.clubs[f[f.pen]].n} win the shoot-out.`, big: true }); }
    M.scorers.forEach(s => { const p = st.players[s.p]; if (p) p.s.g++; const a = s.a && st.players[s.a]; if (a) a.s.as++; });
    ["h", "a"].forEach(k => {
      const s = M[k], gf = k === "h" ? M.hg : M.ag, ga = k === "h" ? M.ag : M.hg;
      const rated = {};
      new Set([...s.xi, ...(s.used || [])]).forEach(id => { const p = st.players[id]; if (!p) return; p.s.ap++;
        const g = M.scorers.filter(x => x.p === id).length, a = M.scorers.filter(x => x.a === id).length;
        const r = U.clamp(6.3 + (gf - ga) * .25 + g * .9 + a * .5 + (curO(p) - 70) * .02 + U.gauss() * .45, 4, 10); p.s.rt += r; rated[id] = r; });
      if (s.id === st.club) M.rated = rated;
      afterMatch(st, s.id, rated, gf - ga);
    });
    // home gate money
    st.clubs[f.h].bal += Math.pow(st.clubs[f.h].rep / 100, 3) * 3;
    f.rep = { sc: M.scorers.map(s => ({ s: s.side, n: st.players[s.p] ? st.players[s.p].n : "Own goal", m: s.m })), st: { sh: M.stats.sh, ot: M.stats.ot, xg: M.stats.xg.map(x => Math.round(x * 100) / 100), pos: Math.round(M.stats.pos[0] / (M.stats.pos[0] + M.stats.pos[1]) * 100) } };
    // AI clubs' fixtures on the same day
    simDay(st, f.d, true); st.day = f.d + 1;
    const won = (f.h === st.club ? f.hg > f.ag : f.ag > f.hg) || (f.pen && f[f.pen] === st.club), draw = f.hg === f.ag && !f.pen;
    st.board.conf = U.clamp(st.board.conf + (won ? 3 : draw ? 0 : -4), 0, 100);
    const opp = st.clubs[f.h === st.club ? f.a : f.h].n;
    news(st, `${won ? "✅" : draw ? "➖" : "❌"} ${st.clubs[f.h].n} ${f.hg}–${f.ag} ${st.clubs[f.a].n}${f.pen ? " (pens)" : ""} · ${compName(st, f.comp)}`);
  }

  // ---------- UI ----------
  const NAV = [{ id: "home", label: "Home", ic: "🏠", a: "fb:go" }, { id: "squad", label: "Squad", ic: "👕", a: "fb:go" }, { id: "tactics", label: "Tactics", ic: "📋", a: "fb:go" },
    { id: "fixtures", label: "Fixtures", ic: "🗓️", a: "fb:go" }, { id: "tables", label: "Tables", ic: "📊", a: "fb:go" }, { id: "cups", label: "Cups", ic: "🏆", a: "fb:go" },
    { id: "transfers", label: "Transfers", ic: "💸", a: "fb:go" }, { id: "finance", label: "Club & money", ic: "🏦", a: "fb:go" }, "-", { id: "hist", label: "History", ic: "📜", a: "fb:go" }];
  let page = "home", sub = {};
  function render() {
    const st = S(); if (!st) return;
    const me = st.clubs[st.club], nx = myNext(st);
    const right = `${inWindow(st) ? `<span class="tag" style="color:var(--good)">Transfer window open</span>` : ""}${nx ? `<button class="btn pri" data-a="fb:continue">Continue ›</button>` : `<button class="btn pri" data-a="fb:endseason">End of season ›</button>`}`;
    GP.shell({ title: `${kit(me)} ${esc(me.n)}`, sub: `${st.season}/${String(st.season + 1).slice(2)} · ${dayLabel(st, st.day)} · ${esc(st.leagues[me.lg].n)}`, nav: NAV, on: page, right, body: (PAGES[page] || PAGES.home)(st) });
  }
  GP.on("fb:go", el => { page = el.dataset.id; sub = {}; render(); });
  const PAGES = {};
  // Dynamic OVR display: current rating with an arrow showing how far form and morale have moved it from base
  const ovrNow = p => { const c = Math.round(curO(p)), d = c - p.o; return U.ovr(c) + (d ? `<span class="${d > 0 ? "good" : "bad"}" style="font-size:11px;font-weight:800;margin-left:3px">${d > 0 ? "▲" : "▼"}${Math.abs(d)}</span>` : ""); };
  const formTag = (p, big) => { const f = p.fm || 0, lvl = f >= 3 ? ["🔥", "Hot"] : f >= 1 ? ["↗", "Good"] : f > -1 ? ["→", "Steady"] : f > -3 ? ["↘", "Poor"] : ["🧊", "Cold"]; return `<span title="Form ${f > 0 ? "+" : ""}${f.toFixed(1)}" style="white-space:nowrap">${lvl[0]}${big ? " " + lvl[1] : ""}</span>`; };
  const moraleTag = (p, big) => { const m = p.mo != null ? p.mo : 65, lvl = m >= 80 ? ["😀", "Delighted"] : m >= 62 ? ["🙂", "Happy"] : m >= 45 ? ["😐", "OK"] : m >= 28 ? ["🙁", "Unhappy"] : ["😠", "Angry"]; return `<span title="Morale ${Math.round(m)}" style="white-space:nowrap">${lvl[0]}${big ? " " + lvl[1] : ""}</span>`; };
  const res = (st, f) => { if (f.hg == null) return ""; const me = f.h === st.club ? "h" : "a"; const w = f.hg === f.ag ? (f.pen ? (f.pen === me ? "W" : "L") : "D") : (me === "h") === (f.hg > f.ag) ? "W" : "L"; return `<span class="tag" style="background:${w === "W" ? "#14532d" : w === "D" ? "#3f3f46" : "#7f1d1d"};color:#fff;border:0">${w}</span>`; };
  PAGES.home = st => homePage(st) + `<div class="card" style="margin-top:14px"><h3>Difficulty</h3>${GP.diffPicker(st.diff, "fb:diff", "fb")}</div>`;
  const homePage = st => {
    const me = st.clubs[st.club], nx = myNext(st), tbl = table(st, me.lg), pos = tbl.findIndex(r => r.id === st.club) + 1;
    const recent = allFixtures(st).filter(f => f.hg != null && (f.h === st.club || f.a === st.club)).sort((a, b) => b.d - a.d).slice(0, 5);
    const around = tbl.slice(Math.max(0, pos - 4), Math.max(0, pos - 4) + 8);
    return `<div class="grid3" style="margin-bottom:14px">
      <div class="card"><h3>Next match</h3>${nx ? `<div class="row">${kit(st.clubs[nx.h])}<b>${esc(st.clubs[nx.h].n)}</b></div><div class="dim" style="margin:2px 0 2px 26px">vs</div><div class="row">${kit(st.clubs[nx.a])}<b>${esc(st.clubs[nx.a].n)}</b></div>
        <div class="muted" style="margin-top:8px">${esc(compName(st, nx.comp))} · ${dayLabel(st, nx.d)}</div><button class="btn pri" style="margin-top:10px" data-a="fb:continue">Continue to match ›</button>` : `<b>Season finished</b><br><button class="btn pri" style="margin-top:10px" data-a="fb:endseason">End of season ›</button>`}</div>
      <div class="card"><h3>League</h3><div class="row"><div class="kpi"><b>${U.ord(pos)}</b><span>${esc(st.leagues[me.lg].n)}</span></div><div class="kpi" style="margin-left:22px"><b>${tbl[pos - 1].pts}</b><span>Points</span></div></div>
        <div class="muted" style="margin-top:8px">Board wants ${boardText(st)}</div><div style="margin-top:6px">${U.bar(st.board.conf, 100, st.board.conf > 60 ? "var(--good)" : st.board.conf > 35 ? "var(--warn)" : "var(--bad)")}</div><div class="dim" style="font-size:12px;margin-top:3px">Board confidence ${Math.round(st.board.conf)}%</div></div>
      <div class="card"><h3>Money</h3><div class="kpi"><b>${mon(me.bal)}</b><span>Transfer funds (€)</span></div><div class="muted" style="margin-top:6px">Wages ${U.eur(wageBill(st, st.club))}/week</div>
        ${st.inbox.length ? `<button class="btn sm pri" style="margin-top:10px" data-a="fb:go" data-id="transfers">📨 ${st.inbox.length} offer${st.inbox.length > 1 ? "s" : ""} for your players</button>` : ""}</div></div>
    <div class="grid2"><div class="card"><h3>${esc(st.leagues[me.lg].n)}</h3>${miniTable(st, around, tbl)}</div>
      <div class="col"><div class="card"><h3>Recent results</h3>${recent.map(f => `<div class="row" style="margin:5px 0">${res(st, f)}<span class="grow">${esc(st.clubs[f.h].n)} <b>${f.hg}–${f.ag}</b> ${esc(st.clubs[f.a].n)}${f.pen ? " (p)" : ""}</span><span class="dim">${esc(compName(st, f.comp))}</span></div>`).join("") || `<div class="dim">No games yet.</div>`}</div>
      <div class="card"><h3>News</h3><div class="feed" style="max-height:240px">${st.news.slice(0, 14).map(n => `<div>${esc(n.txt)}</div>`).join("")}</div></div></div></div>`;
  };
  function miniTable(st, rows, full) {
    return `<table><tr><th>#</th><th>Club</th><th class="r">P</th><th class="r">GD</th><th class="r">Pts</th><th>Form</th></tr>${rows.map(r => { const i = full.indexOf(r); return `<tr class="${r.id === st.club ? "me" : ""}"><td class="pos">${i + 1}</td><td>${kit(st.clubs[r.id])} ${esc(st.clubs[r.id].n)}</td><td class="r num">${r.p}</td><td class="r num">${r.gf - r.ga > 0 ? "+" : ""}${r.gf - r.ga}</td><td class="r num"><b>${r.pts}</b></td><td>${r.form.slice(-5).map(x => `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:2px;background:${x === "W" ? "#22c55e" : x === "D" ? "#71717a" : "#ef4444"}"></span>`).join("")}</td></tr>`; }).join("")}</table>`;
  }
  // ----- squad -----
  PAGES.squad = st => {
    const me = st.clubs[st.club], key = sub.sort || "pos";
    const order = { GK: 0, CB: 1, LB: 2, RB: 3, DM: 4, CM: 5, AM: 6, LM: 7, RM: 8, LW: 9, RW: 10, ST: 11 };
    const list = me.sq.map(id => [id, st.players[id]]).sort((a, b) => key === "pos" ? order[a[1].pos] - order[b[1].pos] || b[1].o - a[1].o : key === "age" ? a[1].a - b[1].a : b[1][key] - a[1][key]);
    const xi = new Set(me.xi || []);
    return `<div class="page-h"><h1>Squad</h1><span class="muted">${me.sq.length} players</span><div class="grow"></div>${["pos", "o", "pt", "age", "v"].map(k => `<button class="btn sm ${key === k ? "pri" : ""}" data-a="fb:sort" data-k="${k}">${{ pos: "Position", o: "Rating", pt: "Potential", age: "Age", v: "Value" }[k]}</button>`).join("")}</div>
      <div class="card"><table><tr><th>Pos</th><th>Player</th><th class="r">Age</th><th>OVR</th><th>Form</th><th>Morale</th><th>POT</th><th class="r">Value</th><th class="r">Wage</th><th class="r">Contract</th><th class="r">Apps</th><th class="r">Goals</th><th class="r">Avg</th><th></th></tr>
      ${list.map(([id, p]) => `<tr class="click" data-a="fb:player" data-id="${id}"><td class="pos">${p.pos}</td><td>${face(id, p, 24)} ${U.flag(p.nat)} <b>${esc(p.n)}</b>${xi.has(id) ? ` <span class="tag">XI</span>` : ""}${p.inj ? ` <span class="tag bad">Injured ${p.inj}</span>` : ""}${p.ban ? ` <span class="tag bad">Banned</span>` : ""}${(me.list || []).includes(id) ? ` <span class="tag warn">Listed</span>` : ""}${p.youth ? ` <span class="tag good">Academy</span>` : ""}</td>
        <td class="r num">${p.a}</td><td>${ovrNow(p)}</td><td>${formTag(p)}</td><td>${moraleTag(p)}</td><td class="dim num">${p.pt}</td><td class="r num">${U.eur(p.v)}</td><td class="r num muted">${U.eur(p.w)}</td><td class="r num ${p.ce <= st.season + 1 ? "warn" : "muted"}">${p.ce}</td><td class="r num">${p.s.ap}</td><td class="r num">${p.s.g}</td><td class="r num muted">${p.s.ap ? (p.s.rt / p.s.ap).toFixed(1) : "–"}</td><td class="r dim">›</td></tr>`).join("")}</table></div>`;
  };
  GP.on("fb:sort", el => { sub.sort = el.dataset.k; render(); });
  GP.on("fb:player", el => playerModal(S(), el.dataset.id));
  function playerModal(st, id) {
    const p = st.players[id], c = p.c && st.clubs[p.c], mine = p.c === st.club;
    const ask = askPrice(st, id);
    GP.modal(`<div class="row">${face(id, p, 60)}${U.ovr(p.o)}<div class="grow"><h2>${U.flag(p.nat)} ${esc(p.n)}</h2><div class="muted">${p.pos} · ${p.a} years · ${c ? `${kit(c)} ${esc(c.n)}` : "Free agent"}</div></div><button class="btn sm" data-a="gp:close">Close</button></div>
      <div class="row wrap" style="gap:24px;margin:16px 0">${[["Rating now", Math.round(curO(p))], ["Base", p.o], ["Form", formTag(p, 1)], ["Morale", moraleTag(p, 1)], ["Potential", p.pt], ["Value", U.eur(p.v)], ["Wage", U.eur(p.w) + "/wk"], ["Contract", p.ce], ["Apps", p.s.ap], ["Goals", p.s.g], ["Assists", p.s.as]].map(([n, v]) => `<div class="kpi"><b style="font-size:19px">${v}</b><span>${n}</span></div>`).join("")}</div>
      ${mine ? `<div class="row wrap"><button class="btn" data-a="fb:renew" data-id="${id}">Renew contract (${U.eur(Math.round(p.w * 1.15 / 100) * 100)}/wk to ${st.season + 4})</button>
        <button class="btn" data-a="fb:list" data-id="${id}">${(c.list || []).includes(id) ? "Take off transfer list" : "Put on transfer list"}</button><button class="btn ghost" data-a="fb:release" data-id="${id}">Release</button></div>`
      : `<div class="card"><h3>Make an offer</h3>${inWindow(st) ? `<div class="row wrap"><div><div class="lbl">Fee (€m)</div><input id="bidFee" type="number" step="0.1" value="${(ask / 1e6).toFixed(1)}" style="width:110px"></div><div><div class="lbl">Wage (€k/wk)</div><input id="bidWage" type="number" value="${Math.round(p.w * 1.2 / 1000)}" style="width:110px"></div>
        <div class="muted" style="align-self:flex-end">They're asking about ${U.eur(ask)}. You have ${mon(st.clubs[st.club].bal)}.</div></div><button class="btn pri" style="margin-top:12px" data-a="fb:bid" data-id="${id}">Send offer</button><div id="bidOut" style="margin-top:10px"></div>` :
        `<div class="muted">The transfer window is shut. It opens again in ${st.day < WIN_JAN[0] ? "January" : "the summer"}.</div>`}</div>`}`);
  }
  GP.on("fb:renew", el => { const st = S(), p = st.players[el.dataset.id]; p.w = Math.round(p.w * 1.15 / 100) * 100; p.ce = st.season + 4; news(st, `✍️ ${p.n} signs a new deal to ${p.ce}.`); save(); playerModal(st, el.dataset.id); render(); GP.toast("Contract renewed"); });
  GP.on("fb:list", el => { const st = S(), me = st.clubs[st.club], id = el.dataset.id; me.list = me.list || []; me.list = me.list.includes(id) ? me.list.filter(x => x !== id) : me.list.concat(id); save(); playerModal(st, id); render(); });
  GP.on("fb:release", el => {
    const st = S(), id = el.dataset.id, p = st.players[id];
    if (!el.dataset.sure) { const pay = p.w * 52 * Math.max(0, p.ce - st.season - 1) / 2; el.dataset.sure = 1; el.textContent = `Pay ${U.eur(pay)} and release?`; el.classList.add("pri"); return; }
    const pay = p.w * 52 * Math.max(0, p.ce - st.season - 1) / 2; st.clubs[st.club].bal -= pay / 1e6; leave(st, id); (st.free = st.free || []).push(id);
    news(st, `🚪 ${p.n} released.`); GP.close(); save(); render();
  });
  GP.on("fb:bid", el => {
    const st = S(), id = el.dataset.id, p = st.players[id], me = st.clubs[st.club];
    const fee = Math.round(+document.getElementById("bidFee").value * 1e6), wage = Math.round(+document.getElementById("bidWage").value * 1000);
    const out = document.getElementById("bidOut");
    if (fee / 1e6 > me.bal) { out.innerHTML = `<span class="bad">You don't have ${U.eur(fee)} to spend.</span>`; return; }
    const ask = p.c ? askPrice(st, id) : 0;
    if (p.c && fee < ask * U.rnd(.88, 1)) { out.innerHTML = `<span class="bad">${esc(st.clubs[p.c].n)} rejected it. They want closer to ${U.eur(ask)}.</span>`; return; }
    if (!willJoin(st, id, wage)) { out.innerHTML = `<span class="bad">${esc(p.n)} isn't interested. Try a bigger wage.</span>`; return; }
    moveP(st, id, st.club, fee, wage); news(st, `✍️ ${p.n} signs for ${me.n}${fee ? " for " + U.eur(fee) : " on a free"}!`); st.free = (st.free || []).filter(x => x !== id);
    GP.close(); save(); render(); GP.toast(`${p.n} signed!`);
  });
  // ----- tactics -----
  PAGES.tactics = st => {
    const me = st.clubs[st.club]; me.xi = me.xi || autoXI(st, st.club);
    const slots = FORMS[me.tac.f], sel = sub.sel;
    const bench = me.sq.filter(id => !me.xi.includes(id)).map(id => [id, st.players[id]]).sort((a, b) => b[1].o - a[1].o);
    const S_ = strength(st, st.club);
    return `<div class="page-h"><h1>Tactics</h1><div class="grow"></div><button class="btn" data-a="fb:auto">Pick best XI</button></div>
    <div class="grid3" style="grid-template-columns:auto 1fr 1fr"><div class="col"><div class="pitch" style="width:330px">${slots.map(([pos, x, y], i) => { const p = st.players[me.xi[i]];
        return `<button class="pl ${sel === i ? "sel" : ""}" style="left:${x}%;top:${y}%;--k1:${me.col[0]};--k2:${me.col[1]}" data-a="fb:slot" data-i="${i}"><i>${pos}</i><span>${p ? esc(p.n.split(" ").slice(-1)[0]) : "—"}</span><span style="opacity:.8">${p ? Math.round(eff(p, pos)) : ""}</span></button>`; }).join("")}</div>
      <div class="muted" style="font-size:12.5px;width:330px">${sel != null ? "Now click a bench player to swap them in." : "Click a player on the pitch, then a bench player to swap."}</div></div>
      <div class="col"><div class="card"><h3>Formation</h3><div class="row wrap">${Object.keys(FORMS).map(f => `<button class="btn sm ${me.tac.f === f ? "pri" : ""}" data-a="fb:form" data-f="${f}">${f}</button>`).join("")}</div>
        <h3 style="margin-top:14px">Mentality</h3><div class="row">${Object.entries(MENT).map(([k, m]) => `<button class="btn sm ${me.tac.m === k ? "pri" : ""}" data-a="fb:ment" data-k="${k}">${m.n}</button>`).join("")}</div></div>
        <div class="card"><h3>Team strength</h3>${[["Attack", S_.att], ["Midfield", S_.mid], ["Defence", S_.def]].map(([n, v]) => `<div class="row" style="margin:6px 0"><span style="width:80px" class="muted">${n}</span><div class="grow">${U.bar(v - 40, 55)}</div><b class="num">${Math.round(v)}</b></div>`).join("")}</div></div>
      <div class="card"><h3>Bench &amp; reserves</h3><div class="scroll" style="max-height:520px"><table>${bench.map(([id, p]) => `<tr class="click" data-a="fb:benchpick" data-id="${id}" style="${p.inj || p.ban ? "opacity:.45" : ""}"><td class="pos">${p.pos}</td><td>${esc(p.n)}${p.inj ? " 🤕" : ""}${p.ban ? " 🟥" : ""}</td><td>${U.ovr(sel != null ? eff(p, slots[sel][0]) : curO(p))}</td></tr>`).join("")}</table></div></div></div>`;
  };
  GP.on("fb:slot", el => { const i = +el.dataset.i; sub.sel = sub.sel === i ? null : i; render(); });
  GP.on("fb:benchpick", el => { const st = S(), me = st.clubs[st.club]; if (sub.sel == null) { GP.toast("Pick a spot on the pitch first"); return; } me.xi[sub.sel] = el.dataset.id; sub.sel = null; save(); render(); });
  GP.on("fb:auto", () => { const st = S(), me = st.clubs[st.club]; me.xi = autoXI(st, st.club); save(); render(); GP.toast("Best XI picked"); });
  GP.on("fb:form", el => { const st = S(); refitXI(st, st.club, el.dataset.f); sub.sel = null; save(); render(); });
  GP.on("fb:ment", el => { const st = S(); st.clubs[st.club].tac.m = el.dataset.k; save(); render(); });
  // ----- fixtures -----
  PAGES.fixtures = st => {
    const list = allFixtures(st).filter(f => f.h === st.club || f.a === st.club).sort((a, b) => a.d - b.d);
    return `<div class="page-h"><h1>Fixtures &amp; results</h1></div><div class="card"><table><tr><th>Date</th><th>Competition</th><th>Home</th><th class="c">Score</th><th>Away</th><th></th></tr>${list.map(f => `<tr class="${f.rep ? "click" : ""}" ${f.rep ? `data-a="fb:report" data-id="${f.id}"` : ""}><td class="muted">${dayLabel(st, f.d)}</td><td class="dim">${esc(compName(st, f.comp))}</td>
      <td class="${f.h === st.club ? "" : "muted"}">${kit(st.clubs[f.h])} ${esc(st.clubs[f.h].n)}</td><td class="c num"><b>${f.hg == null ? "v" : f.hg + "–" + f.ag}</b>${f.pen ? " (p)" : ""}</td><td class="${f.a === st.club ? "" : "muted"}">${kit(st.clubs[f.a])} ${esc(st.clubs[f.a].n)}</td><td>${res(st, f)}</td></tr>`).join("")}</table></div>`;
  };
  GP.on("fb:report", el => {
    const st = S(), f = allFixtures(st).find(x => x.id === el.dataset.id); if (!f || !f.rep) return;
    GP.modal(`<div class="mscore"><div class="tm">${kit(st.clubs[f.h], 48)}${esc(st.clubs[f.h].n)}</div><div class="sc">${f.hg}–${f.ag}</div><div class="tm">${kit(st.clubs[f.a], 48)}${esc(st.clubs[f.a].n)}</div></div>
      <div class="grid2"><div>${f.rep.sc.filter(s => s.s === "h").map(s => `<div>⚽ ${esc(s.n)} ${s.m}'</div>`).join("")}</div><div style="text-align:right">${f.rep.sc.filter(s => s.s === "a").map(s => `<div>${s.m}' ${esc(s.n)} ⚽</div>`).join("")}</div></div>
      <table style="margin-top:12px">${[["Possession", f.rep.st.pos + "%", 100 - f.rep.st.pos + "%"], ["Shots", ...f.rep.st.sh], ["On target", ...f.rep.st.ot], ["xG", ...f.rep.st.xg]].map(r => `<tr><td class="num">${r[1]}</td><td class="c muted">${r[0]}</td><td class="r num">${r[2]}</td></tr>`).join("")}</table>
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-a="gp:close">Close</button></div>`);
  });
  // ----- tables -----
  PAGES.tables = st => {
    const lid = sub.lg || st.clubs[st.club].lg, tbl = table(st, lid), n = tbl.length;
    const tops = topScorers(st, lid, 10);
    return `<div class="page-h"><h1>${U.flag(st.leagues[lid].flag)} ${esc(st.leagues[lid].n)}</h1><div class="grow"></div><select data-fbsel="lg">${Object.values(st.leagues).map(l => `<option value="${l.id}" ${l.id === lid ? "selected" : ""}>${esc(l.n)} (${esc(l.cty)})</option>`).join("")}</select></div>
      <div class="grid2" style="grid-template-columns:1.6fr 1fr"><div class="card"><table><tr><th>#</th><th>Club</th><th class="r">P</th><th class="r">W</th><th class="r">D</th><th class="r">L</th><th class="r">GF</th><th class="r">GA</th><th class="r">GD</th><th class="r">Pts</th></tr>
      ${tbl.map((r, i) => { const zone = lid === "ENG1" && i >= n - 3 ? "border-left:3px solid var(--bad)" : lid === "ENG2" && i < 3 ? "border-left:3px solid var(--good)" : CONT_SLOTS[lid] && i < CONT_SLOTS[lid] ? "border-left:3px solid #3b82f6" : "";
        return `<tr class="${r.id === st.club ? "me" : ""} click" data-a="fb:club" data-id="${r.id}"><td class="pos" style="${zone}">${i + 1}</td><td>${kit(st.clubs[r.id])} ${esc(st.clubs[r.id].n)}</td><td class="r num">${r.p}</td><td class="r num">${r.w}</td><td class="r num">${r.d}</td><td class="r num">${r.l}</td><td class="r num">${r.gf}</td><td class="r num">${r.ga}</td><td class="r num">${r.gf - r.ga}</td><td class="r num"><b>${r.pts}</b></td></tr>`; }).join("")}</table></div>
      <div class="card"><h3>Top scorers${st.leagues[lid].real && st.season === D.season ? ` <span class="dim" style="text-transform:none;letter-spacing:0">(games played in your save)</span>` : ""}</h3><table>${tops.map(([id, p], i) => `<tr><td class="pos">${i + 1}</td><td>${U.flag(p.nat)} <b>${esc(p.n)}</b><div class="dim" style="font-size:12px">${esc(st.clubs[p.c].n)}</div></td><td class="r num"><b>${p.s.g}</b></td></tr>`).join("") || `<tr><td class="dim">No goals yet</td></tr>`}</table></div></div>`;
  };
  document.addEventListener("change", e => { if (e.target.matches("[data-fbsel]") && GP.cur && GP.cur.kind === "fb") { sub[e.target.dataset.fbsel] = e.target.value; render(); } });
  GP.on("fb:club", el => {
    const st = S(), c = st.clubs[el.dataset.id];
    GP.modal(`<div class="row">${kit(c)}<h2 class="grow">${esc(c.n)}</h2><button class="btn sm" data-a="gp:close">Close</button></div><div class="muted" style="margin-bottom:10px">${esc(st.leagues[c.lg].n)} · Reputation ${c.rep}</div>
      <div class="scroll"><table>${c.sq.map(id => [id, st.players[id]]).sort((a, b) => b[1].o - a[1].o).map(([id, p]) => `<tr class="click" data-a="fb:player" data-id="${id}"><td class="pos">${p.pos}</td><td>${U.flag(p.nat)} ${esc(p.n)}</td><td class="num">${p.a}</td><td>${U.ovr(p.o)}</td><td class="r num muted">${U.eur(p.v)}</td></tr>`).join("")}</table></div>`, "wide");
  });
  // ----- cups -----
  PAGES.cups = st => {
    const cty = st.leagues[st.clubs[st.club].lg].cty, cup = st.cups[cty], inCont = st.cont && st.cont.teams.includes(st.club);
    const showCup = (c, label) => {
      const rounds = [...new Set(c.fx.map(f => f.rnd))].sort((a, b) => b - a);
      return `<div class="card"><h3>${esc(c.n)}${c.winner ? ` · 🏆 ${esc(st.clubs[c.winner].n)}` : ""}</h3><div class="muted" style="margin-bottom:8px">${c.alive.includes(st.club) && !c.winner ? "You're still in it." : c.teams && !c.teams.includes(st.club) ? "You're not in it this season." : c.winner === st.club ? "Champions!" : "You've been knocked out."}</div>
        ${rounds.slice(0, 3).map(r => `<div class="lbl" style="margin-top:8px">${roundName((c.fx.find(f => f.rnd === r).of || c.fx.filter(f => f.rnd === r).length * 2) / 2)}</div>${c.fx.filter(f => f.rnd === r).map(f => `<div class="row" style="font-size:13px;margin:3px 0;${f.h === st.club || f.a === st.club ? "font-weight:800" : ""}"><span class="grow">${esc(st.clubs[f.h].n)} ${f.hg == null ? "v" : `<b>${f.hg}–${f.ag}</b>${f.pen ? " (p)" : ""}`} ${esc(st.clubs[f.a].n)}</span></div>`).join("")}`).join("")}</div>`;
    };
    return `<div class="page-h"><h1>Cups</h1></div><div class="grid2">${cup ? showCup(cup) : ""}${st.cont ? showCup(st.cont) : ""}</div>${!inCont && st.cont ? `<div class="muted" style="margin-top:10px">Finish high enough in a European league to qualify for the ${esc(st.cont.n)} next season.</div>` : ""}`;
  };
  const roundName = n => n === 1 ? "Final" : n === 2 ? "Semi-finals" : n === 4 ? "Quarter-finals" : `Round of ${n * 2}`;
  // ----- transfers -----
  PAGES.transfers = st => {
    const q = sub.q || "", pos = sub.pos || "", maxV = +(sub.maxV || 0), lg = sub.lg2 || "", maxA = +(sub.maxA || 0);
    const me = st.clubs[st.club];
    let list = Object.entries(st.players).filter(([id, p]) => p.c !== st.club && (!pos || p.pos === pos || (pos === "D" && GROUP[p.pos] === "D") || (pos === "M" && GROUP[p.pos] === "M") || (pos === "A" && GROUP[p.pos] === "A"))
      && (!maxV || p.v <= maxV * 1e6) && (!maxA || p.a <= maxA) && (!lg || (lg === "free" ? !p.c : p.c && st.clubs[p.c].lg === lg)) && (!q || p.n.toLowerCase().includes(q.toLowerCase())));
    list.sort((a, b) => b[1].o - a[1].o); const total = list.length; list = list.slice(0, 60);
    return `<div class="page-h"><h1>Transfers</h1><span class="tag" style="${inWindow(st) ? "color:var(--good)" : ""}">${inWindow(st) ? "Window open" : "Window shut"}</span><div class="grow"></div><span class="muted">Funds ${mon(me.bal)}</span></div>
      ${st.inbox.length ? `<div class="card" style="margin-bottom:14px"><h3>Offers for your players</h3>${st.inbox.map(o => { const p = st.players[o.pid]; return p ? `<div class="row" style="margin:6px 0"><b class="grow">${esc(p.n)} <span class="dim">${p.pos} · ${p.o}</span></b><span>${esc(st.clubs[o.from].n)} offer <b>${U.eur(o.fee)}</b></span><button class="btn sm pri" data-a="fb:accept" data-id="${o.id}">Accept</button><button class="btn sm" data-a="fb:reject" data-id="${o.id}">Reject</button></div>` : ""; }).join("")}</div>` : ""}
      <div class="card" style="margin-bottom:14px"><div class="row wrap"><input data-fbq="q" placeholder="Search a name…" value="${esc(q)}" style="width:200px">
        <select data-fbsel="pos"><option value="">Any position</option>${["GK", "D", "M", "A", "CB", "LB", "RB", "DM", "CM", "AM", "LW", "RW", "ST"].map(x => `<option ${pos === x ? "selected" : ""} value="${x}">${{ D: "Any defender", M: "Any midfielder", A: "Any attacker" }[x] || x}</option>`).join("")}</select>
        <select data-fbsel="maxV"><option value="">Any value</option>${[1, 5, 10, 20, 40, 80].map(v => `<option ${maxV === v ? "selected" : ""} value="${v}">Up to €${v}m</option>`).join("")}</select>
        <select data-fbsel="maxA"><option value="">Any age</option>${[21, 23, 25, 28].map(v => `<option ${maxA === v ? "selected" : ""} value="${v}">${v} or younger</option>`).join("")}</select>
        <select data-fbsel="lg2"><option value="">All leagues</option><option value="free" ${lg === "free" ? "selected" : ""}>Free agents</option>${Object.values(st.leagues).map(l => `<option ${lg === l.id ? "selected" : ""} value="${l.id}">${esc(l.n)}</option>`).join("")}</select></div></div>
      <div class="card"><div class="dim" style="margin-bottom:6px">${total} players${total > 60 ? " · showing the best 60" : ""}</div><table><tr><th>Pos</th><th>Player</th><th class="r">Age</th><th>OVR</th><th>POT</th><th>Club</th><th class="r">Value</th></tr>
      ${list.map(([id, p]) => `<tr class="click" data-a="fb:player" data-id="${id}"><td class="pos">${p.pos}</td><td>${U.flag(p.nat)} <b>${esc(p.n)}</b></td><td class="r num">${p.a}</td><td>${U.ovr(p.o)}</td><td class="dim num">${p.pt}</td><td class="muted">${p.c ? kit(st.clubs[p.c]) + " " + esc(st.clubs[p.c].n) : "Free agent"}</td><td class="r num">${U.eur(p.v)}</td></tr>`).join("")}</table></div>`;
  };
  let qT = null;
  document.addEventListener("input", e => { if (e.target.matches("[data-fbq]")) { const v = e.target.value; clearTimeout(qT); qT = setTimeout(() => { sub.q = v; render(); const i = document.querySelector("[data-fbq]"); if (i) { i.focus(); i.setSelectionRange(v.length, v.length); } }, 300); } });
  GP.on("fb:accept", el => {
    const st = S(), o = st.inbox.find(x => x.id === el.dataset.id); if (!o) return; const p = st.players[o.pid];
    if (st.clubs[o.from].bal * 1e6 < o.fee) { GP.toast("They can't afford it any more"); st.inbox = st.inbox.filter(x => x !== o); render(); return; }
    moveP(st, o.pid, o.from, o.fee, Math.round(p.w * 1.1)); st.inbox = st.inbox.filter(x => x !== o && x.pid !== o.pid);
    const me = st.clubs[st.club]; me.list = (me.list || []).filter(x => x !== o.pid);
    news(st, `💰 ${p.n} sold to ${st.clubs[o.from].n} for ${U.eur(o.fee)}.`); save(); render();
  });
  GP.on("fb:reject", el => { const st = S(); st.inbox = st.inbox.filter(x => x.id !== el.dataset.id); save(); render(); });
  // ----- finance & history -----
  PAGES.finance = st => {
    const me = st.clubs[st.club], wb = wageBill(st, st.club), val = me.sq.reduce((a, id) => a + st.players[id].v, 0);
    return `<div class="page-h"><h1>${kit(me)} ${esc(me.n)}</h1></div><div class="grid3"><div class="card"><div class="kpi"><b>${mon(me.bal)}</b><span>Transfer funds</span></div></div><div class="card"><div class="kpi"><b>${U.eur(wb)}</b><span>Wages per week</span></div></div><div class="card"><div class="kpi"><b>${U.eur(val)}</b><span>Squad value</span></div></div></div>
      <div class="grid2" style="margin-top:14px"><div class="card"><h3>Where the money comes from</h3><div class="muted">Home gates every home game, prize money at the end of the season (more for higher finishes and richer leagues), and player sales. Wages come out every week.</div></div>
      <div class="card"><h3>The board</h3><b>Target: ${boardText(st)}</b><div style="margin-top:8px">${U.bar(st.board.conf, 100, st.board.conf > 60 ? "var(--good)" : st.board.conf > 35 ? "var(--warn)" : "var(--bad)")}</div><div class="muted" style="margin-top:6px">Finish way below the target and you could be sacked at the end of the season.</div></div></div>
      <div class="card" style="margin-top:14px"><h3>Your record</h3><div class="row wrap" style="gap:24px"><div class="kpi"><b>${st.mgr.seasons}</b><span>Seasons</span></div><div class="kpi"><b>${st.mgr.trophies.length}</b><span>Trophies</span></div></div>${st.mgr.trophies.length ? `<div style="margin-top:10px">${st.mgr.trophies.map(t => `<span class="tag" style="margin:3px 4px 0 0">🏆 ${esc(t)}</span>`).join("")}</div>` : ""}</div>`;
  };
  PAGES.hist = st => `<div class="page-h"><h1>History</h1></div>${st.history.length ? `<div class="card"><table><tr><th>Season</th><th>Your club</th><th class="r">Finish</th><th>Champions</th><th>Cup</th><th>Champions Cup</th><th>Top scorer</th></tr>${st.history.slice().reverse().map(h => `<tr><td><b>${h.s}/${String(h.s + 1).slice(2)}</b></td><td>${esc(h.cn)}</td><td class="r">${U.ord(h.pos)}</td><td>${esc(h.champs[st.clubs[h.club] ? st.clubs[h.club].lg : "ENG1"] || "")}</td><td>${esc(h.cup)}</td><td>${esc(h.cont)}</td><td class="muted">${esc(h.top)}</td></tr>`).join("")}</table></div>` : `<div class="card muted">Finish a season and it'll show up here.</div>`}`;

  // ----- continue / match -----
  GP.on("fb:continue", () => {
    const st = S(); if (!st) return;
    const me = st.clubs[st.club];
    const f = advance(st);
    if (!f) { save(); render(); return; }
    // fix your XI if someone got injured/banned
    const swaps = fillXI(st, st.club);
    if (swaps.length) news(st, `📋 Line-up change: ${swaps.map(([o, n]) => `${st.players[n] ? st.players[n].n : "—"} in for ${st.players[o].n}`).join(", ")} (injury, ban or transfer).`);
    save(); render(); preMatch(st, f);
  });
  function preMatch(st, f) {
    const h = st.clubs[f.h], a = st.clubs[f.a], A = strength(st, f.h), B = strength(st, f.a);
    GP.modal(`<div class="dim c" style="text-align:center">${esc(compName(st, f.comp))} · ${dayLabel(st, f.d)}</div>
      <div class="mscore"><div class="tm">${kit(h, 48)}${esc(h.n)}<span class="dim">${Math.round(A.all)}</span></div><div class="sc">v</div><div class="tm">${kit(a, 48)}${esc(a.n)}<span class="dim">${Math.round(B.all)}</span></div></div>
      <div class="muted" style="text-align:center">Your setup: ${st.clubs[st.club].tac.f}, ${MENT[st.clubs[st.club].tac.m].n.toLowerCase()}. Change it in Tactics or during the match.</div>
      <div class="row" style="justify-content:center;margin-top:18px"><button class="btn" data-a="fb:totactics">Tactics first</button><button class="btn" data-a="fb:quickmatch" data-id="${f.id}">⏩ Quick result</button><button class="btn" data-a="fb:livematch" data-id="${f.id}">▶ Watch & manage</button><button class="btn pri" data-a="fb:playpick" data-id="${f.id}">🎮 Play it yourself</button></div>`);
  }
  // ----- play the match yourself (3D, you control the player nearest the ball) -----
  let playLen = 6;
  function openPlayPick(id) {
    const st = S(), f = allFixtures(st).find(x => x.id === id), me = st.clubs[st.club];
    GP.modal(`<div class="row"><h2>🎮 Play it yourself</h2><div class="grow"></div><button class="btn sm" data-a="gp:close">Cancel</button></div>
      <div class="muted" style="margin-bottom:14px">You control one ${esc(me.n)} player at a time (the one with the ball, or the nearest to it). Your line-up and formation from Tactics are used, and every player's rating decides how fast and sharp they are. Fouls, cards, offside, free kicks, penalties and stamina all count, and goals get a replay.</div>
      <h3>Match length</h3><div class="row wrap" style="margin-bottom:16px">${[[4, "Quick · 4 min"], [6, "Normal · 6 min"], [10, "Long · 10 min"]].map(([n, l]) => `<button class="btn sm ${playLen === n ? "pri" : ""}" data-a="fb:playlen" data-k="${n}" data-id="${id}">${l}</button>`).join("")}</div>
      <div class="dim" style="font-size:12.5px;margin-bottom:14px">Leave early and the rest of the match is simulated from the score at that point.</div>
      <button class="btn pri" data-a="fb:playgo" data-id="${f.id}">Walk out ›</button>`);
  }
  GP.on("fb:playpick", el => openPlayPick(el.dataset.id));
  GP.on("fb:playlen", el => { playLen = +el.dataset.k; openPlayPick(el.dataset.id); });
  const hexD = (x, y) => { const p = q => [1, 3, 5].map(i => parseInt((q || "#000000").slice(i, i + 2), 16)); const A = p(x), B = p(y); return Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) + Math.abs(A[2] - B[2]); };
  GP.on("fb:playgo", el => {
    const st = S(), f = allFixtures(st).find(x => x.id === el.dataset.id), M = newMatch(st, f);
    const h = st.clubs[f.h], a = st.clubs[f.a];
    // away side wears whichever colour clashes least with the home shirt
    const hs = h.col[0], as_ = [a.col[0], a.col[1], "#f8fafc", "#111827"].find(c => hexD(c, hs) > 200) || "#f8fafc";
    const gks = ["#facc15", "#22d3ee", "#f472b6", "#a3e635", "#111827"], pickGk = (...avoid) => gks.find(g => avoid.every(c => hexD(g, c) > 160)) || "#facc15";
    const hg = pickGk(hs, as_), ag = pickGk(hs, as_, hg);
    const team = (k, c, shirt, gk) => ({ n: c.n, kit: [shirt, shirt === c.col[1] ? c.col[0] : c.col[1] === shirt ? "#111827" : (shirt === c.col[0] ? c.col[1] : "#111827")], gk, players: M[k].onPitch.map((id, i) => {
      const p = st.players[id]; if (!p) return null; const [pos, px, py] = FORMS[M[k].f][i];
      return { id, n: p.n, pos, px, py, o: eff(p, pos) }; }) });
    GP.close();
    // European nights, and some league games, are under the floodlights
    const night = f.comp === "cont" || [...String(f.id)].reduce((x, ch) => x + ch.charCodeAt(0), 0) % 3 === 0;
    GP.Play.match({ home: team("h", h, hs, hg), away: team("a", a, as_, ag), mine: M.mine === "h" ? 0 : 1, diff: st.diff, mins: playLen, comp: compName(st, f.comp), night,
      onDone: res => {
        M.hg = res.hg; M.ag = res.ag; M.scorers = res.scorers.slice(); M.stats = { sh: res.stats.sh, ot: res.stats.ot, xg: res.stats.xg, pos: res.stats.pos };
        (res.cards || []).forEach(c => { const p = st.players[c.id]; if (!p) return; if (c.type === "y") p.s.yc++; else { p.s.rc++; M.reds.push(c.id); } M.ev.push({ m: res.minute, t: `${c.type === "y" ? "🟨 Yellow card" : "🟥 RED CARD"} for ${p.n}.`, big: c.type !== "y" }); });
        res.scorers.forEach(g => { const p = st.players[g.p]; M.ev.push({ m: g.m, t: `GOAL! ${p ? p.n : "Own goal"}.`, goal: g.side, mine: g.side === M.mine }); });
        if (res.quit) { M.min = res.minute; M.ev.push({ m: M.min, t: "You hand over to the sim for the rest of the match." }); while (!M.done) matchMinute(st, M); }
        else { M.min = 90; M.done = true; }
        finishMatch(st, M); GP.autosave(true); render(); showReportFor(st, f);
      } });
  });
  GP.on("fb:totactics", () => { GP.close(); page = "tactics"; render(); });
  GP.on("fb:quickmatch", el => {
    const st = S(), f = allFixtures(st).find(x => x.id === el.dataset.id), M = newMatch(st, f);
    while (!M.done) matchMinute(st, M);
    finishMatch(st, M); GP.autosave(true); GP.close(); render(); showReportFor(st, f);
  });
  function showReportFor(st, f) { const el = document.createElement("div"); el.dataset.id = f.id; GP.games.fb._report(el); }
  let LM = null;
  GP.on("fb:livematch", el => {
    const st = S(), f = allFixtures(st).find(x => x.id === el.dataset.id);
    LM = newMatch(st, f); LM.subSel = null;
    const m = GP.modal(`<div id="lm"></div>`, "wide"); m.dataset.lock = "1"; drawMatch(); tickMatch(); pitchLoop();
  });
  function tickMatch() {
    clearTimeout(LM.timer); if (LM.done || LM.paused) return;
    LM.timer = setTimeout(() => { const st = S(); if (!LM) return; matchMinute(st, LM); if (LM.done) { finishMatch(st, LM); GP.autosave(true); } drawMatch(); tickMatch(); }, [700, 250, 60, 8][LM.speed]);
  }
  document.addEventListener("gp:redraw", () => { if (LM && LM.dirty) { LM.dirty = 0; drawMatch(); } });
  function drawMatch() {
    if (LM && GP.busy) { LM.dirty = 1; return; }
    const st = S(), M = LM, el = document.getElementById("lm"); if (!el) return;
    const h = st.clubs[M.f.h], a = st.clubs[M.f.a], my = M[M.mine];
    const pos = M.stats.pos[0] + M.stats.pos[1] ? Math.round(M.stats.pos[0] / (M.stats.pos[0] + M.stats.pos[1]) * 100) : 50;
    const slots = FORMS[my.f];
    const bench = st.clubs[my.id].sq.filter(id => !my.onPitch.includes(id) && !my.xi.includes(id) && !(my.used || []).includes(id) && st.players[id] && !st.players[id].inj && !st.players[id].ban).sort((x, y) => st.players[y].o - st.players[x].o).slice(0, 9);
    el.innerHTML = `<div class="row"><span class="tag">${esc(compName(st, M.f.comp))}</span><div class="grow"></div>${M.done ? `<button class="btn pri" data-a="fb:matchdone">Done ›</button>` : `${["1×", "3×", "10×", "Max"].map((s, i) => `<button class="btn sm ${M.speed === i ? "pri" : ""}" data-a="fb:mspeed" data-s="${i}">${s}</button>`).join("")}<button class="btn sm" data-a="fb:mpause">${M.paused ? "▶ Resume" : "❚❚ Pause"}</button>`}</div>
      <div class="mscore"><div class="tm">${kit(h, 48)}${esc(h.n)}</div><div style="text-align:center"><div class="sc">${M.hg}–${M.ag}</div><div class="tag">${M.done ? "FT" : M.min + "'"}</div></div><div class="tm">${kit(a, 48)}${esc(a.n)}</div></div>
      <div class="card" style="padding:6px;margin-bottom:12px"><canvas id="lmpitch" style="width:100%;height:230px;display:block;border-radius:8px"></canvas></div>
      <div class="grid3" style="grid-template-columns:1fr 1.2fr 1fr"><div class="card"><h3>Stats</h3><table>${[["Possession", pos + "%", 100 - pos + "%"], ["Shots", ...M.stats.sh], ["On target", ...M.stats.ot], ["xG", ...M.stats.xg.map(x => x.toFixed(2))]].map(r => `<tr><td class="num">${r[1]}</td><td class="c muted">${r[0]}</td><td class="r num">${r[2]}</td></tr>`).join("")}</table>
        ${M.done ? "" : `<h3 style="margin-top:12px">Your tactics</h3><div class="row wrap">${Object.entries(MENT).map(([k, m]) => `<button class="btn sm ${my.m === k ? "pri" : ""}" data-a="fb:mment" data-k="${k}">${m.n}</button>`).join("")}</div>`}</div>
        <div class="card"><h3>Commentary</h3><div class="feed" style="max-height:360px">${M.ev.slice().reverse().map(e => `<div style="${e.goal ? `border-left:3px solid ${e.goal === M.mine ? "var(--good)" : "var(--bad)"};font-weight:700` : e.big ? "border-left:3px solid var(--warn)" : e.dim ? "opacity:.6" : ""}"><span class="dim">${e.m}'</span> ${esc(e.t)}</div>`).join("")}</div></div>
        <div class="card"><h3>Subs (${my.subs}/5)</h3>${M.done || my.subs >= 5 ? `<div class="dim">${M.done ? "Match over." : "No subs left."}</div>` : `<div class="dim" style="font-size:12px;margin-bottom:6px">${M.subSel == null ? "Click a player to take off, then one to bring on." : "Now pick who comes on."}</div>
          <table>${my.onPitch.map((id, i) => { const p = st.players[id]; return `<tr class="click ${M.subSel === i ? "me" : ""}" data-a="fb:msubout" data-i="${i}"><td class="pos">${slots[i][0]}</td><td>${p ? esc(p.n) : `<span class="bad">Sent off</span>`}</td></tr>`; }).join("")}</table>
          ${M.subSel != null ? `<div class="lbl" style="margin-top:8px">Bench</div><table>${bench.map(id => `<tr class="click" data-a="fb:msubin" data-id="${id}"><td class="pos">${st.players[id].pos}</td><td>${esc(st.players[id].n)}</td><td>${U.ovr(st.players[id].o)}</td></tr>`).join("")}</table>` : ""}`}</div></div>`;
  }
  GP.on("fb:mspeed", el => { LM.speed = +el.dataset.s; drawMatch(); tickMatch(); });
  GP.on("fb:mpause", () => { LM.paused = !LM.paused; drawMatch(); tickMatch(); });
  GP.on("fb:mment", el => { LM[LM.mine].m = el.dataset.k; LM.ev.push({ m: LM.min, t: `📋 You switch to a ${MENT[el.dataset.k].n.toLowerCase()} approach.` }); drawMatch(); });
  GP.on("fb:msubout", el => { const i = +el.dataset.i; if (!LM[LM.mine].onPitch[i]) return; LM.subSel = LM.subSel === i ? null : i; drawMatch(); });
  GP.on("fb:msubin", el => {
    const st = S(), my = LM[LM.mine], i = LM.subSel; if (i == null) return;
    const out = my.onPitch[i]; my.onPitch[i] = el.dataset.id; my.subs++; my.used = (my.used || []).concat(el.dataset.id); LM.subSel = null;
    LM.ev.push({ m: LM.min, t: `🔁 ${st.players[el.dataset.id].n} comes on for ${st.players[out] ? st.players[out].n : "—"}.`, mine: true }); drawMatch();
  });
  // ----- the match on a pitch: both teams in their formations, sliding with the ball -----
  const PV = { ball: [52.5, 34], tgt: [52.5, 34] };
  function pitchLoop() {
    if (!LM) return;
    const st = S(), cv = document.getElementById("lmpitch");
    if (cv && st) drawPitch(cv, st, LM);
    LM.raf = requestAnimationFrame(pitchLoop);
  }
  function drawPitch(cv, st, M) {
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sx = W / 109, sy = H / 72, X = x => (x + 2) * sx, Y = y => (y + 2) * sy;
    for (let i = 0; i < 12; i++) { ctx.fillStyle = i % 2 ? "#1d6b38" : "#1a6234"; ctx.fillRect(i * W / 12, 0, W / 12 + 1, H); }
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 1.5;
    ctx.strokeRect(X(0), Y(0), 105 * sx, 68 * sy); ctx.beginPath(); ctx.moveTo(X(52.5), Y(0)); ctx.lineTo(X(52.5), Y(68)); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(X(52.5), Y(34), 9.15 * sx, 9.15 * sy, 0, 0, 7); ctx.stroke();
    [[0, 1], [105, -1]].forEach(([x0, d]) => { ctx.strokeRect(X(x0 + (d < 0 ? -16.5 : 0)), Y(13.85), 16.5 * sx, 40.3 * sy); ctx.strokeRect(X(x0 + (d < 0 ? -5.5 : 0)), Y(24.85), 5.5 * sx, 18.3 * sy); ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fillRect(X(x0 + (d < 0 ? 0 : -1.6)), Y(30.3), 1.6 * sx, 7.3 * sy); });
    const v = M.vis || { poss: "h", kind: "poss", r: .5 }, dir = v.poss === "h" ? 1 : -1;
    // where the ball is heading this minute
    if (M.done) PV.tgt = [52.5, 34];
    else if (v.kind === "goal") PV.tgt = [v.poss === "h" ? 106 : -1, 31 + v.r * 6];
    else if (v.kind === "shot") PV.tgt = [v.poss === "h" ? 96 - v.r * 8 : 9 + v.r * 8, 22 + v.r * 24];
    else PV.tgt = [52.5 + dir * (8 + v.r * 30), 8 + ((v.r * 7919) % 1) * 52];
    const k = Math.min(1, (LM && LM.speed === 0 ? .03 : .09));
    PV.ball = [PV.ball[0] + (PV.tgt[0] - PV.ball[0]) * k, PV.ball[1] + (PV.tgt[1] - PV.ball[1]) * k];
    const h = st.clubs[M.f.h], a = st.clubs[M.f.a];
    const col = (c, other) => { const c1 = c.col[0]; const d = (x, y) => { const p = q => [1, 3, 5].map(i => parseInt(q.slice(i, i + 2), 16)); const A = p(x), B = p(y); return Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) + Math.abs(A[2] - B[2]); }; return other && d(c1, other) < 120 ? c.col[1] : c1; };
    const hc = col(h), ac = col(a, hc);
    ["h", "a"].forEach(side => {
      const S_ = M[side], slots = FORMS[S_.f] || FORMS["4-3-3"], att = v.poss === side ? 1 : 0;
      S_.onPitch.forEach((id, i) => {
        if (!id) return;
        const [pos, px, py] = slots[i];
        let depth = (100 - py) / 100 * .56 + .03 + (pos === "GK" ? -.02 : att * .1);
        let x = side === "h" ? depth * 105 : 105 - depth * 105, y = side === "h" ? px / 100 * 68 : 68 - px / 100 * 68;
        if (pos !== "GK") { x += (PV.ball[0] - x) * .22; y += (PV.ball[1] - y) * .2; }
        ctx.beginPath(); ctx.arc(X(x), Y(y), Math.max(4.5, 1.45 * sx), 0, 7); ctx.fillStyle = pos === "GK" ? "#facc15" : side === "h" ? hc : ac; ctx.fill();
        ctx.lineWidth = 1.2; ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.stroke();
      });
    });
    ctx.beginPath(); ctx.arc(X(PV.ball[0]), Y(PV.ball[1]), Math.max(3, .9 * sx), 0, 7); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = "#111"; ctx.lineWidth = 1; ctx.stroke();
    if (v.kind === "goal" && performance.now() - v.t < 2500 && !M.done) { ctx.font = "900 28px -apple-system,Helvetica,Arial"; ctx.fillStyle = "rgba(255,255,255,.95)"; ctx.textAlign = "center"; ctx.fillText("GOAL!", W / 2, H / 2 + 10); ctx.textAlign = "start"; }
    ctx.font = "800 12px -apple-system,Helvetica,Arial"; ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fillText(h.n + " →", 10, 16); const t = "← " + a.n; ctx.fillText(t, W - ctx.measureText(t).width - 10, 16);
  }
  GP.on("fb:matchdone", () => { const st = S(), f = LM.f; cancelAnimationFrame(LM.raf); clearTimeout(LM.timer); LM = null; GP.close(); render(); showReportFor(st, f); });

  // ----- end of season -----
  const expiring = st => st.clubs[st.club].sq.filter(id => st.players[id].ce <= st.season + 1);
  GP.on("fb:endseason", () => {
    const st = S(); if (myNext(st)) return;
    const ex = expiring(st);
    if (ex.length && !st.renewAsked) {
      const sorted = ex.map(id => [id, st.players[id]]).sort((a, b) => b[1].o - a[1].o);
      const med = st.clubs[st.club].sq.map(id => st.players[id].o).sort((a, b) => b - a)[13] || 0;
      GP.modal(`<h2>✍️ Contracts running out</h2><p class="muted">These players leave for free when the season ends unless you give them a new deal. Tick who to keep.</p>
        <div class="scroll"><table>${sorted.map(([id, p]) => `<tr><td style="width:28px"><input type="checkbox" data-renew="${id}" ${p.o >= med && p.a < 33 ? "checked" : ""}></td><td class="pos">${p.pos}</td><td><b>${esc(p.n)}</b></td><td class="num">${p.a}</td><td>${U.ovr(p.o)}</td><td class="r num muted">${U.eur(Math.round(p.w * 1.15 / 100) * 100)}/wk</td></tr>`).join("")}</table></div>
        <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-a="gp:close">Not yet</button><button class="btn pri" data-a="fb:renewgo">Renew ticked &amp; finish season ›</button></div>`);
      return;
    }
    // play out anything left (other leagues finishing later)
    while (st.day <= lastDay(st)) { simDay(st, st.day); st.day++; }
    const season = st.season, clubName = st.clubs[st.club].n;
    const r = endSeason(st); GP.autosave(true);
    const h = st.history[st.history.length - 1];
    if (r.sacked) {
      const offers = Object.keys(st.clubs).filter(id => id !== st.club && st.clubs[id].rep <= st.clubs[st.club].rep - 5).sort(() => Math.random() - .5).slice(0, 3);
      GP.modal(`<h2>😬 You've been sacked</h2><p class="muted">${esc(clubName)} finished ${U.ord(r.myPos)}. The board wanted better. A few clubs still want you though:</p>
        <div class="grid3">${offers.map(id => `<button class="opt" data-a="fb:newjob" data-id="${id}"><b>${kit(st.clubs[id])} ${esc(st.clubs[id].n)}</b><span>${esc(st.leagues[st.clubs[id].lg].n)} · Rep ${st.clubs[id].rep}</span></button>`).join("")}</div>`).dataset.lock = "1";
      return;
    }
    GP.modal(`<h2>🏁 ${season}/${String(season + 1).slice(2)} review</h2><p>${esc(clubName)} finished <b>${U.ord(r.myPos)}</b> in the ${esc(h.lg)}.</p>
      <table><tr><td class="muted">Champions</td><td><b>${esc(h.champs[st.clubs[st.club].lg] || Object.values(h.champs)[0])}</b></td></tr><tr><td class="muted">Cup</td><td>${esc(h.cup)}</td></tr><tr><td class="muted">Champions Cup</td><td>${esc(h.cont)}</td></tr><tr><td class="muted">Top scorer</td><td>${esc(h.top)}</td></tr></table>
      <p class="muted" style="margin-top:12px">Players aged a year, youngsters developed, contracts ran out and new academy kids joined every club. The summer transfer window is open.</p>
      <div class="row" style="justify-content:flex-end"><button class="btn pri" data-a="fb:newseasongo">Start ${st.season}/${String(st.season + 1).slice(2)} ›</button></div>`);
  });
  GP.on("fb:renewgo", () => {
    const st = S();
    document.querySelectorAll("[data-renew]").forEach(cb => { if (!cb.checked) return; const p = st.players[cb.dataset.renew]; p.w = Math.round(p.w * 1.15 / 100) * 100; p.ce = st.season + U.ri(3, 4); });
    st.renewAsked = 1; GP.close(); const b = document.createElement("button"); b.dataset.a = "fb:endseason"; document.body.appendChild(b); b.click(); b.remove();
  });
  GP.on("fb:newseasongo", () => { GP.close(); page = "home"; render(); });
  GP.on("fb:newjob", el => { const st = S(); st.club = el.dataset.id; const me = st.clubs[st.club]; me.tac.f = (D.clubs[st.club] && D.clubs[st.club].f) || bestFormation(st, st.club); me.xi = autoXI(st, st.club); setBoard(st); news(st, `👔 You take over at ${me.n}.`); GP.close(); save(); page = "home"; render(); });

  // ---------- new game wizard ----------
  let wz = null;
  function wizard() { wz = { lg: "ENG1", club: null, name: "", start: D.asof ? "today" : "start", diff: "normal" }; drawWizard(); }
  function drawWizard() {
    const l = D.leagues.find(x => x.id === wz.lg), clubs = l.clubs.map(id => [id, D.clubs[id]]).sort((a, b) => b[1].rep - a[1].rep);
    GP.modal(`<h2>New football career</h2><p class="muted">Pick a league, then a club. Big clubs have money and stars. Small clubs are a challenge.</p>
      <div class="row wrap" style="margin:12px 0;gap:6px">${D.leagues.map(x => `<button class="btn sm ${wz.lg === x.id ? "pri" : ""}" data-a="fbw:lg" data-id="${x.id}">${U.flag(x.flag)} ${esc(x.n)}</button>`).join("")}</div>
      <div class="grid3" style="max-height:340px;overflow:auto">${clubs.map(([id, c]) => { const top = c.sq.map(p => D.players[p]).sort((a, b) => b.o - a.o).slice(0, 2);
        return `<button class="opt ${wz.club === id ? "on" : ""}" data-a="fbw:club" data-id="${id}"><b>${kit(c)} ${esc(c.n)}</b><span>Rep ${c.rep} · ${top.map(p => esc(p.n) + " " + p.o).join(", ")}</span></button>`; }).join("")}</div>
      <div class="row" style="margin-top:14px"><div><div class="lbl">Save name</div><input data-fbw="name" value="${esc(wz.name)}" placeholder="My career" maxlength="30"></div><div class="grow"></div><button class="btn" data-a="gp:close">Cancel</button><button class="btn pri" data-a="fbw:start" ${wz.club ? "" : "disabled"}>Start ›</button></div>
      ${D.asof ? `<div class="row wrap" style="margin-top:12px;gap:8px"><span class="lbl" style="margin:0">Start</span>
        <button class="btn sm ${wz.start === "today" ? "pri" : ""}" data-a="fbw:when" data-k="today">📅 Today: real table &amp; results up to ${new Date(D.asof + "T12:00:00").toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })}</button>
        <button class="btn sm ${wz.start === "start" ? "pri" : ""}" data-a="fbw:when" data-k="start">🏁 Start of ${D.season}/${String(D.season + 1).slice(2)} (real fixtures)</button></div>` : ""}
      <div style="margin-top:12px"><div class="lbl">Difficulty</div>${GP.diffPicker(wz.diff, "fbw:diff", "fb")}</div>
      <div class="dim" style="font-size:12px;margin-top:10px">${D.season}/${String(D.season + 1).slice(2)} leagues. Premier League squads, values and contracts are current. Other squads come from the newest data available, so a few recent moves may be missing. Real results for the European leagues, Saudi and A-League. Some Saudi, Japanese, Argentine and A-League squads are topped up with made-up players.</div>`, "wide");
  }
  document.addEventListener("input", e => { if (wz && e.target.matches("[data-fbw]")) wz.name = e.target.value; });
  GP.on("fbw:diff", el => { wz.diff = el.dataset.k; drawWizard(); });
  GP.on("fb:diff", el => { const st = S(); st.diff = el.dataset.k; save(); render(); GP.toast(`Difficulty: ${GP.DIFF[st.diff].n}`); });
  GP.on("fbw:when", el => { wz.start = el.dataset.k; drawWizard(); });
  GP.on("fbw:lg", el => { wz.lg = el.dataset.id; wz.club = null; drawWizard(); });
  GP.on("fbw:club", el => { wz.club = el.dataset.id; drawWizard(); });
  GP.on("fbw:start", () => {
    if (!wz.club) return;
    GP.toast("Building the football world…");
    setTimeout(() => { const st = newWorld(wz.club, wz.name || D.clubs[wz.club].n, wz.start); st.diff = wz.diff; wz = null; GP.close(); page = "home"; sub = {}; GP.start("fb", st); }, 30);
  });

  GP.games.fb = {
    wizard,
    open(st) { Object.entries(st.clubs).forEach(([id, c]) => c.id = id); page = "home"; sub = {}; render(); },
    meta(st) { return { name: st.name, sub: `Football · ${st.clubs[st.club].n} · ${st.season}/${String(st.season + 1).slice(2)} · ${dayLabel(st, st.day)}` }; },
    _report(el) { const fn = el && el.dataset.id; const st = S(); const f = allFixtures(st).find(x => x.id === fn); if (f && f.rep) { const b = document.createElement("button"); b.dataset.a = "fb:report"; b.dataset.id = fn; document.body.appendChild(b); b.click(); b.remove(); } }
  };
  GP._fb = { newWorld, advance, table, quickPlay, endSeason, myNext, allFixtures, newMatch, matchMinute, finishMatch, simDay, lastDay };
})();
