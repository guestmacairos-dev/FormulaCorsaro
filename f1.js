// Formula Corsaro: Formula 1. Driver career, team principal, fantasy grids, race simulation.
(() => {
  const { U } = GP, D = window.F1DATA, esc = U.esc;
  // a surname for codes and buttons: "Carlos Sainz Jr." is SAI, not JR.
  const surname = n => { const p = String(n || "").trim().split(/\s+/); while (p.length > 1 && /^(jr\.?|sr\.?|ii|iii|iv)$/i.test(p[p.length - 1])) p.pop(); return p.pop() || ""; };
  const PTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
  const TY = {
    S: { n: "Soft", c: "#ef4444", pace: -0.85, wear: 3.3 }, M: { n: "Medium", c: "#facc15", pace: -0.35, wear: 2.1 },
    H: { n: "Hard", c: "#e5e7eb", pace: 0, wear: 1.35 }, I: { n: "Inter", c: "#22c55e", pace: 0, wear: 1.6 }
  };
  const POWER = ["monza", "spa-francorchamps", "baku", "jeddah", "las-vegas", "spielberg", "montreal", "mexico-city", "interlagos", "hockenheimring", "silverstone", "reims", "avus", "madring"];
  const AERO = ["monaco", "hungaroring", "marina-bay", "zandvoort", "catalunya", "suzuka", "imola", "jerez"];
  const HARD_PASS = { monaco: .3, hungaroring: .15, "marina-bay": .12, imola: .12, zandvoort: .12, catalunya: .08 };
  const WET = { "spa-francorchamps": .32, interlagos: .3, silverstone: .25, suzuka: .25, nurburgring: .3, "marina-bay": .18, shanghai: .18, sepang: .3, montreal: .18, hungaroring: .14, bahrain: .02, "yas-marina": .02, lusail: .03, jeddah: .02, "las-vegas": .02 };
  const NATS = [["AU", "Australian"], ["GB", "British"], ["NL", "Dutch"], ["DE", "German"], ["FR", "French"], ["ES", "Spanish"], ["IT", "Italian"], ["MX", "Mexican"], ["BR", "Brazilian"], ["CA", "Canadian"], ["US", "American"], ["JP", "Japanese"], ["CN", "Chinese"], ["MC", "Monegasque"], ["FI", "Finnish"], ["DK", "Danish"], ["TH", "Thai"], ["NZ", "New Zealander"], ["AR", "Argentine"], ["IN", "Indian"], ["IE", "Irish"], ["BE", "Belgian"], ["AT", "Austrian"], ["SE", "Swedish"], ["CH", "Swiss"], ["PL", "Polish"], ["SA", "Saudi"], ["AE", "Emirati"]];
  // made-up drivers get a first and last name from the same country (and no real drivers' surnames)
  const NAMEPOOL = {
    GB: [["Harry", "Oliver", "Jack", "Charlie", "George", "Alfie", "Freddie", "Archie", "Thomas", "Callum"], ["Whitfield", "Ashworth", "Pemberton", "Hollis", "Radcliffe", "Thornton", "Kendrick", "Bramley", "Hadley", "Fairbairn"]],
    AU: [["Lachlan", "Cooper", "Mitchell", "Riley", "Bailey", "Jett", "Harrison", "Flynn", "Hamish", "Kai"], ["McAllister", "Fairweather", "Dunstan", "Kirkby", "Langford", "Pryce", "Treloar", "Whitlock", "Barrow", "Elsworth"]],
    NZ: [["Nikau", "Finn", "Ruben", "Lachie", "Tama"], ["Harland", "Wiremu", "Tasker", "McLeod", "Fenwick"]],
    US: [["Tyler", "Brandon", "Austin", "Cody", "Mason", "Carter", "Hunter", "Wyatt", "Chase", "Logan"], ["Callahan", "Brennan", "Whitaker", "Dawson", "Holloway", "Prescott", "Gaines", "Mercer", "Sutton", "Hale"]],
    CA: [["Liam", "Ethan", "Owen", "Nathan", "Mathis"], ["Tremblay", "Gagnon", "Bouchard", "MacKinnon", "Fraser"]],
    IE: [["Cian", "Oisín", "Darragh", "Rory", "Seán"], ["Gallagher", "Brennan", "Doherty", "Kavanagh", "Moloney"]],
    NL: [["Daan", "Sem", "Jesse", "Thijs", "Bram", "Lars"], ["Kuipers", "Brouwer", "Hendriks", "van Leeuwen", "Veldman", "de Groot"]],
    BE: [["Arthur", "Jules", "Wout", "Lander", "Mathis"], ["Peeters", "Janssens", "Claes", "Wouters", "Vermeulen"]],
    DE: [["Lukas", "Jonas", "Felix", "Moritz", "Niklas", "Paul"], ["Hartmann", "Brandt", "Krüger", "Lehmann", "Seidel", "Kühn"]],
    AT: [["Florian", "Tobias", "Jakob", "Simon"], ["Gruber", "Huber", "Pichler", "Moser"]],
    CH: [["Noah", "Levin", "Gian", "Luca"], ["Meier", "Brunner", "Gerber", "Keller"]],
    FR: [["Hugo", "Mathis", "Léo", "Arthur", "Raphaël", "Nolan"], ["Lefèvre", "Garnier", "Rousseau", "Chevalier", "Fontaine", "Marchand"]],
    MC: [["Louis", "Arthur", "Raphaël"], ["Médecin", "Bertrand", "Rossetti"]],
    ES: [["Pablo", "Álvaro", "Hugo", "Marc", "Javier", "Daniel"], ["Navarro", "Iglesias", "Ortega", "Delgado", "Castillo", "Serrano"]],
    IT: [["Lorenzo", "Matteo", "Tommaso", "Riccardo", "Filippo", "Edoardo"], ["Galli", "Conti", "Moretti", "Barbieri", "Fontana", "Rinaldi"]],
    PL: [["Jakub", "Kacper", "Filip", "Szymon"], ["Wiśniewski", "Kamiński", "Zieliński", "Wróbel"]],
    SE: [["Elias", "Hugo", "Viktor", "Oskar"], ["Lindgren", "Bergström", "Nyström", "Sandberg"]],
    DK: [["Mads", "Emil", "Magnus", "Oscar"], ["Kjær", "Madsen", "Thomsen", "Holm"]],
    FI: [["Eetu", "Aleksi", "Joonas", "Veeti"], ["Lehtonen", "Heikkinen", "Koskinen", "Salonen"]],
    BR: [["Gustavo", "Caio", "Matheus", "Thiago", "Enzo", "Davi"], ["Albuquerque", "Bezerra", "Cavalcanti", "Figueiredo", "Moraes", "Tavares"]],
    AR: [["Tomás", "Valentín", "Benjamín", "Joaquín"], ["Ibarra", "Quiroga", "Ledesma", "Sosa"]],
    MX: [["Diego", "Emiliano", "Santiago", "Iker", "Rodrigo"], ["Cárdenas", "Esquivel", "Montoya-Ruiz", "Zamora", "Olvera"]],
    JP: [["Haruto", "Sota", "Yuto", "Riku", "Daiki", "Kenta"], ["Fujimoto", "Okada", "Ishikawa", "Hayashi", "Morita", "Takeda"]],
    CN: [["Hao", "Jun", "Wei", "Zihan"], ["Liang", "Zhang", "Huang", "Zhou"]],
    TH: [["Krit", "Nattapong", "Thanawat"], ["Srisuk", "Wongsawat", "Chaiyaporn"]],
    IN: [["Arjun", "Rohan", "Vihaan", "Aarav"], ["Mehta", "Iyer", "Kapoor", "Reddy"]],
    SA: [["Faisal", "Omar", "Khalid"], ["Al-Rashid", "Al-Harbi", "Al-Qahtani"]],
    AE: [["Rashid", "Saif", "Hamdan"], ["Al-Mansoori", "Al-Falasi", "Al-Suwaidi"]]
  };
  const makeName = nat => { const p = NAMEPOOL[nat] || NAMEPOOL.GB; return U.pick(p[0]) + " " + U.pick(p[1]); };
  const nowYear = () => Math.max(...D.years);
  const S = () => GP.cur && GP.cur.state;
  const save = () => GP.autosave();

  // ---------- driver attributes (like the F1 games): Pace, Racecraft, Awareness, Experience ----------
  // OVR is worked out from these. Every race nudges them: out-qualify your teammate (pace), gain places (racecraft),
  // crash or finish clean (awareness), and every start adds experience. Form fades, so a few bad races don't define you.
  const AW = { pac: .45, rac: .3, awa: .15, exp: .1 }, ATTRS = [["pac", "PAC", "Pace"], ["rac", "RAC", "Racecraft"], ["awa", "AWA", "Awareness"], ["exp", "EXP", "Experience"]];
  const r1 = x => Math.round(x * 10) / 10;
  const cur = (d, k) => (d.at ? d.at[k] : d.sk) + (d.fm && d.fm[k] || 0);
  const ovrOf = d => AW.pac * cur(d, "pac") + AW.rac * cur(d, "rac") + AW.awa * cur(d, "awa") + AW.exp * cur(d, "exp");
  function syncSk(d) { d.sk = r1(U.clamp(ovrOf(d), 45, 99)); }
  function initAttrs(d, raw, R) {
    R = R != null ? R : d.sk;
    const exp = raw ? raw[2] : U.clamp(40 + Math.max(0, d.age - 19) * 4 + U.rnd(-4, 4), 35, 95);
    const racOff = raw ? raw[0] : U.rnd(-2.5, 2.5);
    const at = { pac: R - .35 * racOff + U.gauss() * .8, rac: R + racOff, awa: raw ? .5 * R + .5 * raw[1] : U.clamp(R + U.rnd(-6, 6), 55, 96), exp };
    const shift = (R - (AW.pac * at.pac + AW.rac * at.rac + AW.awa * at.awa + AW.exp * at.exp)) / (AW.pac + AW.rac);
    at.pac = r1(U.clamp(at.pac + shift, 40, 99)); at.rac = r1(U.clamp(at.rac + shift, 40, 99)); at.awa = r1(U.clamp(at.awa, 40, 99)); at.exp = Math.round(at.exp);
    d.at = at; d.fm = { pac: 0, rac: 0, awa: 0 }; syncSk(d);
  }
  // after each race: small, fading changes from how each driver did
  function rateRace(st, out, R) {
    const changes = {};
    const byTeam = {}; out.forEach(x => (byTeam[x.t] = byTeam[x.t] || []).push(x));
    out.forEach(x => {
      const d = st.drv[x.d]; if (!d) return;
      if (!d.at) initAttrs(d, null);
      const before = { sk: Math.round(d.sk) }; ATTRS.forEach(([k]) => before[k] = Math.round(cur(d, k)));
      Object.keys(d.fm).forEach(k => d.fm[k] *= .88);
      const mate = (byTeam[x.t] || []).find(y => y.d !== x.d);
      if (mate && x.grid && mate.grid) d.fm.pac += x.grid < mate.grid ? .55 : -.45;
      if (!x.dnf && x.grid) d.fm.rac += U.clamp((x.grid - x.pos) * .14, -.8, .9);
      if (x.dnf && /Accident|Collision|Spun/.test(x.why || "")) d.fm.awa -= 2.2; else if (!x.dnf) d.fm.awa += .25;
      Object.keys(d.fm).forEach(k => d.fm[k] = U.clamp(d.fm[k], -6, 6));
      d.at.exp = Math.min(99, d.at.exp + .3);
      // young drivers learn from every race
      if (d.age < 26 && d.sk < d.pot) { d.at.pac = Math.min(99, d.at.pac + .06); d.at.rac = Math.min(99, d.at.rac + .06); }
      syncSk(d);
      const ch = {}; let any = false;
      ["sk", ...ATTRS.map(a => a[0])].forEach(k => { const now = Math.round(k === "sk" ? d.sk : cur(d, k)); if (now !== before[k]) { ch[k] = now - before[k]; any = true; } });
      if (any) changes[x.d] = ch;
    });
    return changes;
  }
  const arrow = v => !v ? "" : `<span class="${v > 0 ? "good" : "bad"}" style="font-size:11px;font-weight:800"> ${v > 0 ? "▲" : "▼"}${Math.abs(v)}</span>`;
  function attrCells(d) { return ATTRS.map(([k]) => { const v = Math.round(cur(d, k)), f = d.fm && d.fm[k] ? Math.round(d.fm[k]) : 0; return `<td class="num" style="color:${U.ovrCol(v)}">${v}${f ? `<span style="font-size:10px" class="${f > 0 ? "good" : "bad"}">${f > 0 ? "▲" : "▼"}</span>` : ""}</td>`; }).join(""); }
  const attrHead = () => ATTRS.map(([, a, n]) => `<th class="num" title="${n}">${a}</th>`).join("");
  function attrCard(d) {
    return `<div class="col" style="gap:8px">${ATTRS.map(([k, a, n]) => { const v = cur(d, k), f = d.fm && d.fm[k] || 0; return `<div class="row"><span style="width:96px" class="muted">${n}</span><div class="grow">${U.bar(v - 40, 59, U.ovrCol(v))}</div><b class="num" style="width:34px;text-align:right">${Math.round(v)}</b><span style="width:34px">${f ? arrow(Math.round(f)) : ""}</span></div>`; }).join("")}
      <div class="dim" style="font-size:12px">Out-qualify your teammate for Pace, gain places for Racecraft, finish clean for Awareness. Every start adds Experience. Form (▲▼) fades over a few races.</div></div>`;
  }

  // ---------- building a grid ----------
  function driverFromData(did, rating, year, suffix, raw) {
    const x = D.drivers[did] || { n: did, ab: did.slice(0, 3).toUpperCase(), nat: "", dob: "" };
    const age = x.dob ? year - +x.dob.slice(0, 4) : 26;
    const sk = rating;
    return {
      id: did + "@" + year, src: did, n: x.n + (suffix || ""), ab: x.ab, nat: x.nat, num: x.num || "", age, sk, pot: Math.max(sk, Math.min(96, sk + (age < 24 ? (24 - age) * 1.3 : 0))),
      cons: Math.round(U.clamp(55 + (sk - 55) * .8 + U.rnd(-5, 5), 45, 98)), wet: Math.round(U.clamp(sk + U.rnd(-6, 6), 50, 99)),
      st: { st: 0, w: 0, pod: 0, pole: 0, pts: 0, t: 0 }, con: null, raw
    };
  }
  // ---------- how each team's car looks on track ----------
  // Colour schemes of the current-era cars (no logos or sponsors: just the colours and the team's name in text).
  // UI colours elsewhere stay the brighter "graphics" colours, like the TV graphics do.
  // each team's colours laid out like its real car (patterns 8-18: colour blocking only, no logos or sponsors)
  const LIVERY = {
    "mclaren": { col: "#ff7a00", acc: "#1c1e22", tri: "#ff7a00", pat: 108 }, "ferrari": { col: "#d8001a", acc: "#141518", tri: "#f6f7f9", pat: 109 },
    "red-bull": { col: "#141f3f", acc: "#d6001c", tri: "#ffc906", pat: 110, fin: "matte" }, "mercedes": { col: "#121417", acc: "#c9ced4", tri: "#00d2be", pat: 111 },
    "aston-martin": { col: "#00594f", acc: "#013a33", tri: "#cedc00", pat: 112 }, "alpine": { col: "#0055c4", acc: "#ff4fb0", tri: "#f4f5f7", pat: 113 },
    "williams": { col: "#041e57", acc: "#1e8bd6", tri: "#f4f5f7", pat: 114 }, "racing-bulls": { col: "#f4f5f7", acc: "#1636c8", tri: "#e30613", pat: 115 }, "rb": { col: "#f4f5f7", acc: "#1636c8", tri: "#e30613", pat: 115 },
    "haas": { col: "#f2f2f2", acc: "#18191c", tri: "#d40012", pat: 116 }, "audi": { col: "#9ba1a7", acc: "#17181b", tri: "#e2001a", pat: 117 }, "kick-sauber": { col: "#1b1d1f", acc: "#52e252", tri: "#52e252", pat: 4 },
    "cadillac": { col: "#111214", acc: "#f0f0f0", tri: "#b8bcc2", pat: 118 }
  };
  GP.LIVERY = LIVERY;
  function carLook(st, t) {
    if (!t) return {};
    const name = String(t.n || "").replace(/\s+'\d\d$/, ""), y = t.year || st.year, L = !t.cusCol && y >= 2022 && LIVERY[t.src || t.id];
    return L ? { col: L.col, accent: L.acc, tri: L.tri, fin: L.fin, pat: L.pat, name } : { col: t.col, pat: st.teams.indexOf(t), name };
  }
  function teamFromData(year, t, fantasy) {
    return {
      id: t.id + "@" + year, src: t.id, year, n: t.n + (fantasy ? ` '${String(year).slice(2)}` : ""), col: t.col, eng: t.eng, nat: t.nat,
      car: Object.assign({}, t.car), budget: Math.round(70 + (t.pace - 60) * 3.2), dev: [], spent: 0, d: []
    };
  }
  // ---------- driver archive: every F1 driver 1950–today, each season a separate "version" ----------
  let ARCH = null, ARCHM = null;
  function archive() {
    if (ARCH) return ARCH;
    const m = {};
    D.years.forEach(y => D.seasons[y].teams.forEach(t => t.drivers.forEach((did, i) => {
      const x = D.drivers[did] || { n: did };
      const a = m[did] || (m[did] = { id: did, n: x.n, nat: x.nat || "", seasons: [] });
      a.seasons.push({ y, r: t.dr[i] || 72, tn: t.n, col: t.col });
    })));
    ARCH = Object.values(m).map(a => { a.best = a.seasons.reduce((b, x) => x.r > b.r ? x : b); a.from = a.seasons[0].y; a.to = a.seasons[a.seasons.length - 1].y; return a; }).sort((a, b) => b.best.r - a.best.r || a.n.localeCompare(b.n));
    ARCHM = {}; ARCH.forEach(a => ARCHM[a.id] = a);
    return ARCH;
  }
  const jrList = () => { const J = D.juniors; return J ? J.f2.concat(J.f3) : []; };
  function archSeason(did, y) {
    const t = (D.seasons[y] || { teams: [] }).teams.find(x => x.drivers.includes(did)); if (!t) return null;
    const i = t.drivers.indexOf(did); return { did, r: t.dr[i] || 72, at: t.at && t.at[i], y };
  }
  function juniorDriver(id) {
    const J = D.juniors, x = jrList().find(j => j.id === id); if (!x) return null;
    const d = juniorFrom(x, J.year, (x.series === "F2" ? J.f2 : J.f3).length);
    initAttrs(d, null, d._sk); d.at.exp = U.ri(34, 46); syncSk(d); delete d._sk;
    d.jr = null; d.rookie = true; delete d.jteam; return d;
  }
  // what sits in seat i of a fantasy entry: the real driver, or your override
  function slotInfo(e, i) {
    const t = D.seasons[e.year].teams.find(x => x.id === e.teamId), o = e.dr && e.dr[i];
    if (o && o.kind === "rookie") return { key: "rookie-" + e.year + e.teamId + i, n: "Random rookie", sub: "made up", cus: 1 };
    if (o && o.kind === "jr") { const x = jrList().find(j => j.id === o.id) || { n: o.id, series: "" }; return { key: o.id, n: x.n, sub: `${x.series} · P${x.pos}`, cus: 1 }; }
    if (o && o.kind === "arch") { archive(); const a = ARCHM[o.id] || { n: o.id, seasons: [] }, x = a.seasons.find(z => z.y === o.y) || {}; return { key: o.id, n: a.n, sub: `${o.y}${x.r ? " · " + x.r : ""}`, cus: 1 }; }
    const did = t && t.drivers[i]; if (!did) return { key: "rookie-" + e.year + e.teamId + i, n: "Random rookie", sub: "empty seat" };
    return { key: did, n: (D.drivers[did] || { n: did }).n, sub: `${e.year} · ${t.dr[i] || 72}` };
  }
  function dupKeys(entries) {
    const c = {}; entries.forEach(e => [0, 1].forEach(i => { const k = slotInfo(e, i).key; c[k] = (c[k] || 0) + 1; }));
    return Object.keys(c).filter(k => c[k] > 1);
  }
  function buildGrid(entries, fantasy) { // entries: [{year, teamId, n?, col?, dr?: [override, override]}]
    const teams = [], drv = {}, nameN = {};
    entries.forEach(e => { const t = D.seasons[e.year].teams.find(x => x.id === e.teamId); if (t) nameN[e.n || t.n] = (nameN[e.n || t.n] || 0) + 1; });
    entries.forEach(e => {
      const { year, teamId } = e, t = D.seasons[year].teams.find(x => x.id === teamId); if (!t) return;
      // the year only goes on a team name when two teams would otherwise share it
      const T = teamFromData(year, t, fantasy && !e.n && nameN[t.n] > 1);
      if (fantasy && e.n) T.n = e.n; if (fantasy && e.col) { T.col = e.col; T.cusCol = true; }
      (fantasy ? [0, 1] : t.drivers.map((_, i) => i)).forEach(i => {
        const o = fantasy && e.dr && e.dr[i]; let d = null;
        if (o && o.kind === "jr") d = juniorDriver(o.id);
        else if (!(o && o.kind === "rookie")) {
          const src = o && o.kind === "arch" ? archSeason(o.id, o.y) : t.drivers[i] ? { did: t.drivers[i], r: t.dr[i], at: t.at && t.at[i], y: year } : null;
          if (src) { d = driverFromData(src.did, src.r || 72, src.y, "", src.at); initAttrs(d, d.raw, d.sk); delete d.raw; }
        }
        if (!d) d = rookie(year);
        if (drv[d.id]) d.id += "-" + U.uid();
        drv[d.id] = d; T.d.push(d.id);
      });
      while (T.d.length < 2) { const r = rookie(year); drv[r.id] = r; T.d.push(r.id); }
      teams.push(T);
    });
    return { teams, drv };
  }
  function rookie(year, sk) {
    const nat = U.pick(NATS)[0], n = makeName(nat);
    const s = sk || Math.round(U.rnd(66, 77));
    const r = { id: "r-" + U.uid(), n, ab: surname(n).replace(/^Al-/, "").slice(0, 3).toUpperCase(), nat, num: "", age: U.ri(18, 22), sk: s, pot: Math.round(U.clamp(s + U.rnd(4, 18), s, 96)), cons: U.ri(55, 75), wet: U.ri(60, 85), st: { st: 0, w: 0, pod: 0, pole: 0, pts: 0, t: 0 }, con: null, rookie: true };
    initAttrs(r, null, s); return r;
  }
  // ---------- junior drivers (F2 / F3) ----------
  const JR_TEAMS = ["Prema Racing", "ART Grand Prix", "Campos Racing", "MP Motorsport", "Trident", "Hitech", "Rodin Motorsport", "DAMS Lucas Oil", "Van Amersfoort Racing", "AIX Racing", "Invicta Racing"];
  const ACADEMY_MAX = 4, ACADEMY_COST = .5;
  function juniorFrom(x, year, n) {
    const rel = (n - x.pos) / Math.max(1, n - 1);
    const age = x.dob ? year - +x.dob.slice(0, 4) - (x.dob.slice(5) > "07-01" ? 1 : 0) : (x.series === "F2" ? 21 : 18);
    const sk = Math.round((x.series === "F2" ? 63 + 15 * Math.pow(rel, 1.2) : 57 + 13 * Math.pow(rel, 1.2)) * 10) / 10;
    const pot = Math.round(Math.min(95, sk + Math.max(0, 23 - age) * 2.2 + 3 + rel * 4));
    return { id: x.id, src: x.id, n: x.n, ab: surname(x.n).slice(0, 3).toUpperCase(), nat: x.nat, num: "", age, sk, pot, cons: U.ri(55, 75), wet: Math.round(U.clamp(sk + U.rnd(-6, 6), 50, 95)),
      st: { st: 0, w: 0, pod: 0, pole: 0, pts: 0, t: 0 }, con: null, jr: x.series, jteam: x.team, jpos: x.pos, jpts: x.pts, jreal: 1, academy: null, _sk: sk };
  }
  function genJunior(series, year) {
    const r = rookie(year, series === "F2" ? U.ri(62, 73) : U.ri(55, 66));
    r.age = series === "F2" ? U.ri(19, 22) : U.ri(16, 18); r.pot = Math.round(U.clamp(r.sk + U.rnd(8, 24), r.sk, 95));
    r.jr = series; r.jteam = U.pick(JR_TEAMS); r.rookie = false; r.academy = null; r.jpos = 99; r.jpts = 0; r.jnote = "New";
    initAttrs(r, null, r.sk); r.at.exp = U.ri(30, 45); syncSk(r); r.pot = Math.max(r.pot, r.sk);
    return r;
  }
  const juniors = (st, s) => Object.values(st.drv).filter(d => d.jr === s && !d.retired);
  function addJuniors(st) {
    const J = D.juniors;
    if (J && st.year >= J.year && !st.fantasy) ["f2", "f3"].forEach(k => J[k].forEach(x => { if (!st.drv[x.id]) { const d = juniorFrom(x, st.year, J[k].length); initAttrs(d, null, d._sk); d.at.exp = U.ri(32, 48); syncSk(d); delete d._sk; st.drv[x.id] = d; } }));
    else { for (let i = 0; i < 22; i++) { const r = genJunior("F2", st.year); st.drv[r.id] = r; } for (let i = 0; i < 30; i++) { const r = genJunior("F3", st.year); st.drv[r.id] = r; } rankJuniors(st); }
  }
  // a simulated F2/F3 season: the most skilled usually do best, with some luck
  function rankJuniors(st) {
    ["F2", "F3"].forEach(s => {
      const list = juniors(st, s).map(d => [d, d.sk + U.gauss() * 2.6]).sort((a, b) => b[1] - a[1]), n = list.length;
      list.forEach(([d], i) => { d.jpos = i + 1; d.jpts = Math.round(Math.pow(Math.max(0, (n - 1 - i) / (n - 1)), 1.7) * 230); d.jreal = 0; d.jnote = ""; });
    });
  }
  // end of season: juniors race their season, the best move up, F2 graduates join the F1 driver market
  function juniorsSeason(st) {
    rankJuniors(st);
    const f2 = juniors(st, "F2").sort((a, b) => a.jpos - b.jpos), f3 = juniors(st, "F3").sort((a, b) => a.jpos - b.jpos);
    if (f2[0]) news(st, `🏆 ${f2[0].n} wins the F2 title.`); if (f3[0]) news(st, `🏆 ${f3[0].n} wins the F3 title.`);
    const grads = [];
    f2.forEach(d => {
      if (d.academy) { if (d.age >= 25) { d.academy = null; news(st, `🌱 ${d.n} has left your academy.`); } else return; }
      if (d.jpos <= 3 || d.age >= 23 || (d.jpos <= 8 && Math.random() < .3)) { d.jr = null; d.rookie = true; grads.push(d.id); }
      else if (d.age >= 26) d.retired = true;
    });
    let slots = 22 - juniors(st, "F2").length;
    f3.forEach(d => { if (slots > 0 && (d.jpos <= 12 || d.age >= 20 || d.academy)) { d.jr = "F2"; d.jteam = U.pick(JR_TEAMS); d.jnote = `Up from F3 (P${d.jpos})`; d.jpos = 99; d.jpts = 0; slots--; } });
    juniors(st, "F3").forEach(d => { if (d.age >= 22 && !d.academy) d.retired = true; });
    while (juniors(st, "F2").length < 22) { const r = genJunior("F2", st.year + 1); st.drv[r.id] = r; }
    while (juniors(st, "F3").length < 30) { const r = genJunior("F3", st.year + 1); st.drv[r.id] = r; }
    if (st.mode === "team") { const t = team(st, st.me.team), n = juniors(st, "F2").concat(juniors(st, "F3")).filter(d => d.academy === t.id).length; if (n) t.budget -= n * ACADEMY_COST; }
    if (grads.length) news(st, `🎓 Out of F2 and looking for an F1 seat: ${grads.slice(0, 4).map(id => st.drv[id].n).join(", ")}${grads.length > 4 ? "…" : ""}.`);
    return grads;
  }
  // line-ups already announced for next season (real data), used when a real season rolls over
  const ANNOUNCED = { 2027: { src: "Announced 2027 line-ups (GPFans, 12 Nov 2026)", teams: { "mercedes": ["Kimi Antonelli", "George Russell"], "red-bull": ["Max Verstappen", "Isack Hadjar"], "ferrari": ["Lewis Hamilton", "Charles Leclerc"],
    "mclaren": ["Lando Norris", "Oscar Piastri"], "alpine": ["Pierre Gasly", "Franco Colapinto"], "williams": ["Carlos Sainz Jr.", "Alexander Albon"], "aston-martin": ["Fernando Alonso", "Lance Stroll"],
    "racing-bulls": ["Liam Lawson", "Arvid Lindblad"], "haas": ["Rafael Câmara"], "audi": ["Nico Hülkenberg", "Gabriel Bortoleto"], "cadillac": ["Sergio Pérez", "Valtteri Bottas"] } } };
  const plain = n => String(n).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
  function applyAnnouncedLineups(st, next, pool) {
    const A = ANNOUNCED[next]; if (!A || st.fantasy || st.year + 1 !== next) return;
    const byName = {}; Object.values(st.drv).forEach(d => { if (!d.retired) byName[plain(d.n)] = d; });
    let n = 0;
    st.teams.forEach(t => {
      const want = A.teams[t.src]; if (!want || (st.mode === "team" && t.id === st.me.team)) return;
      want.forEach(name => {
        const d = byName[plain(name)]; if (!d || t.d.includes(d.id)) return;
        if (st.mode === "driver" && d.id === st.me.driver) return;
        // take them from wherever they are (another team, the market, or F2)
        st.teams.forEach(o => { if (o.d.includes(d.id)) o.d = o.d.filter(x => x !== d.id); });
        const i = pool.indexOf(d.id); if (i >= 0) pool.splice(i, 1);
        if (d.jr) { d.jr = null; d.academy = null; d.rookie = true; }
        d.retired = false;
        // make room: drop whoever isn't on the announced list (never you)
        if (t.d.length >= 2) { const out = t.d.find(x => !want.some(w => plain(w) === plain(st.drv[x].n)) && !(st.mode === "driver" && x === st.me.driver)); if (out) { t.d = t.d.filter(x => x !== out); pool.push(out); } }
        if (t.d.length < 2) { t.d.push(d.id); d.con = { team: t.id, until: next + U.ri(1, 2), sal: salaryFor(d.sk) }; n++; }
      });
    });
    if (n) news(st, `📋 ${A.src} are in.`);
  }
  function normaliseCars(st) {
    // car ratings are relative: re-centre the field every winter so it keeps a real-world spread (about 2-3 s top to bottom)
    const avg = t => (t.car.aero + t.car.power + t.car.chassis) / 3;
    const xs = st.teams.map(avg), n = xs.length, mean = xs.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / n) || 1;
    const want = U.clamp(sd, 7.5, 10.5), k = want / sd, centre = 84 + U.rnd(-1, 1);
    st.teams.forEach(t => ["aero", "power", "chassis"].forEach(a => { t.car[a] = Math.round(U.clamp(centre + (t.car[a] - mean) * k, 55, 99)); }));
  }
  function calendarFor(year) { return D.seasons[year].cal.map(r => ({ gp: r.gp, c: r.c, laps: r.laps || 60, type: r.type, len: r.len || 5, res: null })); }

  function newState(opts) {
    const { teams, drv } = buildGrid(opts.entries, opts.fantasy);
    const st = {
      id: "f1-" + U.uid(), kind: "f1", v: 1, mode: opts.mode, name: opts.saveName, year: opts.calYear, calYear: opts.calYear, fantasy: !!opts.fantasy,
      teams, drv, cal: calendarFor(opts.calYear), round: 0, pts: { d: {}, t: {} }, history: [], news: [], me: {}, weekend: null, offers: [], sponsor: null
    };
    // contracts: everyone signed to the end of next season-ish
    teams.forEach(t => t.d.forEach(id => { const d = st.drv[id]; d.con = { team: t.id, until: st.year + (d.sk >= 82 ? U.ri(1, 3) : U.ri(0, 2)), sal: salaryFor(d.sk) }; }));
    addJuniors(st);
    return st;
  }
  function salaryFor(sk) { return Math.round(Math.max(1, Math.pow(Math.max(0, sk - 60) / 38, 2.2) * 45) * 10) / 10; }
  const team = (st, id) => st.teams.find(t => t.id === id);
  const teamOf = (st, did) => st.teams.find(t => t.d.includes(did));
  const carScore = (car, c) => {
    const w = POWER.includes(c) ? [.25, .5, .25] : AERO.includes(c) ? [.5, .15, .35] : [.4, .3, .3];
    return car.aero * w[0] + car.power * w[1] + car.chassis * w[2];
  };
  const tname = (st, id) => { const t = team(st, id); return t ? t.n : "—"; };
  const dname = (st, id) => { const d = st.drv[id]; return d ? d.n : "—"; };
  // F1 team: your own logo if you have added one, otherwise the colour chip
  const chip = (t, size) => t ? GP.IMG.chip("f1t:" + t.src, t.col, size) : `<span class="chip" style="--c:#555"></span>`;
  const dface = (st, id, size = 26) => { const d = st.drv[id] || {}, t = teamOf(st, id); return GP.IMG.face("drv:" + (d.src || id), d.n || "?", t ? t.col : null, size); };
  function news(st, txt) { st.news.unshift({ y: st.year, r: st.round, txt }); st.news = st.news.slice(0, 60); }

  // ---------- race simulation ----------
  function makeRace(st, rnd, opts) {
    const _diff = st.diff || "normal";
    const r = st.cal[rnd], wetBase = WET[r.c] != null ? WET[r.c] : .14, wr = rules(st).weather;
    // the weather is decided once per weekend so every session agrees
    const wkw = st.weekend && st.round === rnd ? st.weekend : null;
    let rain = wkw && wkw.rain !== undefined ? wkw.rain : (wr === "dry" ? null : wr === "wet" ? { from: 0, len: r.laps, hard: false } : Math.random() < wetBase ? { from: U.ri(0, Math.floor(r.laps * .7)), len: U.ri(6, Math.floor(r.laps * .6)), hard: Math.random() < .4 } : null);
    if (wkw && wkw.rain === undefined) wkw.rain = rain;
    const ref = U.clamp(r.len * 17.5, 62, 115);
    const cars = [];
    st.teams.forEach(t => t.d.forEach(did => {
      const d = st.drv[did];
      if (!d.at) initAttrs(d, null);
      const mine = isMine(st, did, t.id), kn = wkw && wkw.know && wkw.know[did] != null ? wkw.know[did] : .3;
      cars.push({ d: did, t: t.id, car: carScore(t.car, r.c), rel: t.car.rel, sk: d.sk, pac: cur(d, "pac"), rac: cur(d, "rac"), awa: cur(d, "awa"), exp: cur(d, "exp"), wet: d.wet, cons: d.cons, mine, kb: mine ? -(kn - .5) * .3 : 0 });
    }));
    return { r, rnd, rain, ref, cars, setup: (opts && opts.setup) || {}, lap: 0, diff: _diff, aiOff: aiOffOf(st), neutral: neutralOf(st) };
  }
  function isMine(st, did, tid) { return st.mode === "driver" ? st.me.driver === did : st.me.team === tid; }
  const rainingAt = (R, lap) => R.rain && lap >= R.rain.from && lap < R.rain.from + R.rain.len;
  function pace(R, c, wet, quali) { // lower is faster; ~0.1 s per rating point (qualifying is all about Pace)
    const drv = wet ? c.wet : c.pac == null ? c.sk : quali ? c.pac * .85 + c.rac * .15 : c.pac * .55 + c.rac * .3 + c.awa * .15;
    const perf = c.car * .7 + drv * .3;
    return R.ref + (100 - perf) * .1 + (c.mine ? 0 : R.aiOff || 0) + (c.kb || 0);
  }
  // a lap you drove yourself: ~115% of the perfect lap is your driver's usual pace; better or worse moves you up or down
  const DRIVE_NEUTRAL = { easy: 1.25, normal: 1.15, hard: 1.10, legend: 1.06 }, AI_OFF = { easy: .35, normal: 0, hard: -.12, legend: -.25 };
  const driveDelta = (R, ratio) => U.clamp((ratio - (R.neutral || DRIVE_NEUTRAL[R.diff] || 1.15)) * .12, -.015, .03) * R.ref;
  function qualify(st, R, drove) {
    const wet = rainingAt(R, 0);
    const out = R.cars.map(c => {
      const bonus = R.setup[c.d] === "q" ? -.12 : R.setup[c.d] === "r" ? .08 : 0;
      if (drove && drove[c.d]) return { d: c.d, t: c.t, time: pace(R, c, wet, true) + bonus + (wet ? 6 : 0) + driveDelta(R, drove[c.d]), drove: 1 };
      let t = pace(R, c, wet, true) + bonus + U.gauss() * (.15 + (100 - c.cons) * .0035) + (wet ? 6 : 0);
      if (Math.random() < .015 * (1 + (100 - c.cons) / 30) * U.clamp(1 + (70 - (c.exp || 70)) / 80, .7, 1.5)) t += U.rnd(.6, 2.5); // a mistake on the lap (less likely with experience)
      return { d: c.d, t: c.t, time: t };
    }).sort((a, b) => a.time - b.time);
    out.forEach((x, i) => { x.pos = i + 1; x.gap = x.time - out[0].time; });
    return out;
  }
  function startRace(st, R, grid) {
    const order = grid.map(g => R.cars.find(c => c.d === g.d));
    order.forEach((c, i) => {
      c.form = U.gauss() * .27; // how well it's all clicking today
      c.grid = i + 1; c.time = i * .28 + U.gauss() * .25 + (100 - c.sk) * .006; c.laps = 0; c.out = null; c.best = 999; c.last = 0;
      c.tyre = c.startTyre || (i < 10 ? "M" : U.pick(["M", "H", "S"])); c.wear = 0; c.stops = 0; c.mode = "n"; c.boxReq = null;
      c.stopAt = c.tyre === "S" ? U.ri(14, 20) : c.tyre === "M" ? U.ri(22, 30) : U.ri(30, 40);
    });
    R.order = order; R.sc = 0; R.log = []; R.fl = { t: 999, d: null }; R.lap = 0; R.prevPos = {};
    order.forEach((c, i) => R.prevPos[c.d] = i + 1);
    R.log.push({ lap: 0, txt: `Lights out at ${R.r.gp}! ${dname(st, order[0].d)} leads from pole.` });
    if (R.rain && R.rain.from === 0) R.log.push({ lap: 0, txt: "🌧 It's wet. Intermediates on." }), order.forEach(c => c.tyre = "I");
  }
  function aiStrategy(R, c, lapsLeft, wet) {
    if (wet && c.tyre !== "I") return "I";
    if (!wet && c.tyre === "I") return lapsLeft > 28 ? "M" : lapsLeft > 14 ? "M" : "S";
    if (c.mine && c.manual && !c.boxReq) { // on manual strategy your car only stops when you call it, unless the tyres are about to go
      if (c.wear >= 92 && lapsLeft >= 3) { R.log.push({ lap: R.lap, txt: `📻 "Tyres are gone, we're boxing you now!"`, mine: true, big: true }); return lapsLeft > 30 ? "H" : lapsLeft > 15 ? "M" : "S"; }
      return null;
    }
    if (c.boxReq) { const t = c.boxReq; c.boxReq = null; return t; }
    if (lapsLeft < 6) return null;
    const limit = c.tyre === "S" ? 62 : c.tyre === "M" ? 68 : 74;
    if (c.wear > limit || c.laps >= c.stopAt) return lapsLeft > 30 ? "H" : lapsLeft > 18 ? "M" : "S";
    return null;
  }
  function simLap(st, R) {
    const L = R.r.laps; R.lap++;
    const lap = R.lap, wet = rainingAt(R, lap), lapsLeft = L - lap;
    if (R.rain && lap === R.rain.from && lap > 0) R.log.push({ lap, txt: "🌧 Rain is falling! Expect a rush to the pits for inters." });
    if (R.rain && lap === R.rain.from + R.rain.len) R.log.push({ lap, txt: "☀️ Track drying. Slicks are the call now." });
    const running = R.order.filter(c => !c.out);
    const scActive = R.sc > 0;
    running.forEach(c => {
      // pit stops
      const want = c.mine && c.boxReq ? (() => { const t = c.boxReq; c.boxReq = null; return t; })() : aiStrategy(R, c, lapsLeft, wet);
      let t = pace(R, c, wet);
      if (want && lap > 1) {
        t += scActive ? 12 : 21.5 + U.rnd(-.4, 1.2);
        if (Math.random() < .03) { t += U.rnd(3, 8); R.log.push({ lap, txt: `Slow stop for ${dname(st, c.d)}!` }); }
        c.tyre = want; c.wear = 0; c.stops++; c.warned = false; c.stopAt = c.laps + (want === "S" ? U.ri(14, 20) : want === "M" ? U.ri(22, 30) : U.ri(30, 42));
        if (c.mine || R.order.indexOf(c) < 6) R.log.push({ lap, txt: `${dname(st, c.d)} pits for ${TY[want].n}s.`, mine: c.mine });
      }
      const ty = TY[c.tyre];
      const modeF = c.mode === "p" ? 1.35 : c.mode === "s" ? .72 : 1;
      c.wear += ty.wear * modeF * (wet && c.tyre !== "I" ? .6 : 1);
      if (c.mine && c.wear >= 66 && !c.warned && lapsLeft > 5) { c.warned = true; R.log.push({ lap, txt: `📻 "${dname(st, c.d)}, tyres at ${Math.round(c.wear)}%. Box when you're ready."`, mine: true }); }
      t += ty.pace + Math.pow(c.wear / 100, 2) * 3.2 + (lapsLeft / L) * 1.3 + (c.mode === "p" ? -.28 : c.mode === "s" ? .32 : 0);
      if (wet) t += c.tyre === "I" ? 4.5 : 11; else if (c.tyre === "I") t += 3.5;
      t += c.form + U.gauss() * (.2 + (100 - c.cons) * .004);
      if (lap === 1) t += 2.5 + U.gauss() * .6;
      if (scActive) t = R.ref + 28;
      // failures and crashes
      const failP = (100 - c.rel) / 100 * .0024, crashP = .00055 * (c.mode === "p" ? 1.8 : 1) * (wet ? 3.2 : 1) * (1 + (100 - c.cons) / 35) * (lap === 1 ? 4 : 1) * U.clamp(1 + (85 - (c.awa || 85)) / 30, .55, 2.2);
      if (!scActive && Math.random() < failP) { c.out = U.pick(["Engine", "Gearbox", "Hydraulics", "Power unit", "Brakes", "Electrics", "Suspension"]); }
      else if (!scActive && Math.random() < crashP) { c.out = U.pick(["Accident", "Spun off", "Collision"]); }
      if (c.out) {
        c.outLap = lap;
        R.log.push({ lap, txt: `❌ ${dname(st, c.d)} is out: ${c.out.toLowerCase()}.`, mine: c.mine, big: true });
        if (/Accident|Collision/.test(c.out) && Math.random() < .65 && lapsLeft > 3) { R.sc = U.ri(3, 5); R.log.push({ lap, txt: "🟡 SAFETY CAR deployed." , big: true }); }
        return;
      }
      c.time += t; c.laps++; c.last = t;
      if (!scActive && t < R.fl.t) { R.fl = { t, d: c.d, lap }; }
      c.best = Math.min(c.best, t);
    });
    // order + overtaking
    const alive = R.order.filter(c => !c.out).sort((a, b) => a.time - b.time);
    const prevOrder = R.order.filter(c => !c.out).sort((a, b) => R.prevPos[a.d] - R.prevPos[b.d]);
    const res = [];
    const diff = HARD_PASS[R.r.c] || 0;
    prevOrder.forEach(c => {
      // cars try to pass the car in front only if they were quick enough this lap
      let i = res.length;
      res.push(c);
      while (i > 0) {
        const ahead = res[i - 1];
        if (c.time >= ahead.time) break;
        const gain = ahead.time - c.time;
        const p = scActive ? 0 : U.clamp(.35 + gain * .55 - diff + (st.year >= 2011 ? .12 : 0) + ((c.rac || c.sk) - (ahead.rac || ahead.sk)) * .012, .03, .93);
        if (Math.random() < p) {
          res[i - 1] = c; res[i] = ahead; ahead.time = Math.max(ahead.time, c.time + .25);
          if (i - 1 < 3 || c.mine || ahead.mine) R.log.push({ lap, txt: `${dname(st, c.d)} passes ${dname(st, ahead.d)} for P${i}.`, mine: c.mine || ahead.mine });
          i--;
        } else { c.time = ahead.time + U.rnd(.25, .5); break; }
      }
    });
    if (scActive) { // bunch the field
      res.forEach((c, i) => { if (i > 0) c.time = Math.min(c.time, res[i - 1].time + .7); });
      R.sc--; if (R.sc === 0) R.log.push({ lap, txt: "🟢 Safety car in. Racing resumes!" , big: true });
    }
    R.order = res.concat(R.order.filter(c => c.out));
    R.order.forEach((c, i) => R.prevPos[c.d] = i + 1);
    if (lap === L - 4) R.log.push({ lap, txt: `5 laps to go. ${dname(st, res[0].d)} leads ${res[1] ? dname(st, res[1].d) + " by " + (res[1].time - res[0].time).toFixed(1) + "s" : ""}.` });
    return lap >= L;
  }
  function finishRace(st, R) {
    if (R.sprint) return finishSprint(st, R);
    const L = R.r.laps, run = R.order.filter(c => !c.out), lead = run[0];
    const out = R.order.map((c, i) => {
      const pos = i + 1, dnf = !!c.out;
      const lapsDown = dnf ? 0 : Math.max(0, L - c.laps + Math.floor((c.time - lead.time) / (R.ref + 2)));
      return { d: c.d, t: c.t, pos, dnf, why: c.out || "", gap: dnf ? null : c.time - lead.time, down: lapsDown, grid: c.grid, stops: c.stops, pts: !dnf && pos <= 10 ? PTS[pos - 1] : 0 };
    });
    const flOk = out.find(x => x.d === R.fl.d && !x.dnf && x.pos <= 10);
    if (flOk && st.year >= 2019 && st.year <= 2024) flOk.pts += 1;
    // record
    const rr = st.cal[R.rnd];
    rr.res = { order: out.map(x => ({ d: x.d, t: x.t, pos: x.pos, pts: x.pts, dnf: x.dnf, why: x.why, gap: x.gap, down: x.down, grid: x.grid })), fl: R.fl.d, flt: R.fl.t, wet: !!R.rain, pole: R.poleD };
    out.forEach(x => {
      const d = st.drv[x.d]; if (!d) return;
      st.pts.d[x.d] = (st.pts.d[x.d] || 0) + x.pts; st.pts.t[x.t] = (st.pts.t[x.t] || 0) + x.pts;
      d.st.st++; d.st.pts += x.pts; if (x.pos === 1 && !x.dnf) d.st.w++; if (x.pos <= 3 && !x.dnf) d.st.pod++;
    });
    const ch = rateRace(st, out, R);
    rr.res.rt = {}; Object.keys(ch).forEach(id => { if (isMine(st, id, (out.find(x => x.d === id) || {}).t)) rr.res.rt[id] = ch[id]; });
    if (R.poleD && st.drv[R.poleD]) st.drv[R.poleD].st.pole++;
    const w = out[0];
    news(st, `🏆 ${dname(st, w.d)} wins the ${rr.gp} GP for ${tname(st, w.t)}.`);
    // team money: prize per race + sponsor
    st.teams.forEach(t => {
      const p = out.filter(x => x.t === t.id).reduce((a, x) => a + x.pts, 0);
      t.budget += 0.6 + p * .12;
    });
    if (st.mode === "team" && st.sponsor) {
      const me = team(st, st.me.team); me.budget += st.sponsor.perRace;
    }
    // development parts arriving
    st.teams.forEach(t => {
      (t.dev || []).forEach(p => { p.eta--; if (p.eta <= 0 && !p.done) { p.done = true; t.car[p.area] = Math.min(99, t.car[p.area] + p.gain); if (st.mode === "team" && t.id === st.me.team) news(st, `🔧 New ${p.area} upgrade fitted (+${p.gain.toFixed(1)}).`); } });
      t.dev = (t.dev || []).filter(p => !p.done);
      // AI teams bring small upgrades during the season
      if (!(st.mode === "team" && t.id === st.me.team) && Math.random() < .35) { const a = U.pick(["aero", "power", "chassis"]); t.car[a] = Math.min(99, t.car[a] + U.rnd(.2, 1)); }
    });
    st.round++;
    st.weekend = null;
    if (st.mode === "driver") silly(st);
    return out;
  }
  // quick whole race (no live view)
  function finishSprint(st, R) {
    const L = R.r.laps, run = R.order.filter(c => !c.out), lead = run[0], SP = [8, 7, 6, 5, 4, 3, 2, 1];
    const out = R.order.map((c, i) => { const pos = i + 1, dnf = !!c.out; return { d: c.d, t: c.t, pos, dnf, gap: dnf ? null : c.time - lead.time, down: dnf ? 0 : Math.max(0, L - c.laps + Math.floor((c.time - lead.time) / (R.ref + 2))), grid: c.grid, pts: !dnf && pos <= 8 ? SP[pos - 1] : 0 }; });
    const rr = st.cal[R.rnd]; rr.sprint = { order: out };
    out.forEach(x => { const d = st.drv[x.d]; if (!d) return; st.pts.d[x.d] = (st.pts.d[x.d] || 0) + x.pts; st.pts.t[x.t] = (st.pts.t[x.t] || 0) + x.pts; d.st.pts += x.pts; });
    news(st, `⚡ ${dname(st, out[0].d)} wins the ${rr.gp} sprint.`);
    const w = wk(st); w.i = w.list.indexOf("sprint") + 1;
    return out;
  }
  function simWhole(st, R, grid) { startRace(st, R, grid); while (!simLap(st, R)); return finishRace(st, R); }

  // ---------- standings ----------
  function standings(st) {
    const ds = Object.keys(st.drv).filter(id => st.pts.d[id] != null || teamOf(st, id)).map(id => ({ id, pts: st.pts.d[id] || 0, w: countWins(st, id) }));
    const tp = id => carAvg(teamOf(st, id));
    ds.sort((a, b) => b.pts - a.pts || b.w - a.w || tp(b.id) - tp(a.id));
    const ts = st.teams.map(t => ({ id: t.id, pts: st.pts.t[t.id] || 0 })).sort((a, b) => b.pts - a.pts || carAvg(st.teams.find(x => x.id === b.id)) - carAvg(st.teams.find(x => x.id === a.id)));
    return { ds, ts };
  }
  const carAvg = t => t && t.car ? (t.car.aero + t.car.power + t.car.chassis) / 3 : 0;
  function countWins(st, did) { return st.cal.filter(r => r.res && r.res.order[0].d === did).length; }

  // ---------- driver career: the contract market ----------
  // Offers arrive from about a third of the way into the season: teams with a seat coming free (or a driver you're
  // quicker than) come in with salary, years, your status in the team, win and podium bonuses and sometimes a
  // performance clause. Each offer has a deadline. You can accept, decline or negotiate (they meet you, meet you
  // halfway or walk away), and your manager can sound out a team for you. Your own team offers a new deal if your
  // contract is ending and you've done enough.
  const ROLE_N = { "1": "Lead driver", "=": "Equal status", "2": "Second driver" };
  function myValue(st) {
    const me = st.drv[st.me.driver]; if (!me) return 0;
    const sd = standings(st), pos = sd.ds.findIndex(x => x.id === me.id) + 1, t = teamOf(st, me.id), mate = t && t.d.find(x => x !== me.id), h = mateH2H(st, me.id, mate);
    const races = h.r[0] + h.r[1], beat = races ? (h.r[0] + h.q[0]) / (races * 2) : .5;
    return me.sk + (pos && pos <= 3 ? 4 : pos <= 6 ? 2.5 : pos <= 10 ? 1 : 0) + (beat - .5) * 6 + (me.age <= 23 ? (me.pot - me.sk) * .15 : me.age >= 34 ? -1.5 : 0);
  }
  const teamRank = (st, t) => st.teams.slice().sort((a, b) => carScore(b.car, "x") - carScore(a.car, "x")).indexOf(t);
  function makeOffer(st, t, renewal, interest) {
    const me = st.drv[st.me.driver], val = myValue(st), rank = teamRank(st, t), L = st.cal.length;
    const mate = renewal ? t.d.map(id => st.drv[id]).find(d => d.id !== me.id) : t.d.map(id => st.drv[id]).sort((a, b) => b.sk - a.sk)[0];
    const pay = salaryFor(val) * (1.25 - rank * .045) * U.rnd(.88, 1.12) * (.85 + interest * .3);
    const role = mate && mate.sk >= val + 4 && rank <= 3 ? "2" : !mate || val >= mate.sk + 3 ? "1" : "=";
    const years = me.age <= 23 ? U.ri(2, 4) : me.age >= 33 ? 1 : U.ri(1, 3);
    const winB = Math.round(Math.max(.1, pay * .05) * 10) / 10, podB = Math.round(Math.max(.05, pay * .015) * 10) / 10;
    return { id: Math.random().toString(36).slice(2, 8), team: t.id, renewal: !!renewal, years, sal: Math.round(Math.max(.5, pay) * 10) / 10, role, bonus: { win: winB, pod: podB },
      clause: interest < .55 && Math.random() < .7, until: Math.min(L - 1, st.round + U.ri(2, 4)), status: "open", rounds: 0, interest: U.clamp(interest, .15, 1), mate: mate && mate.id };
  }
  function market(st) {
    const me = st.drv[st.me.driver]; if (!me || st.moveTo) return;
    const L = st.cal.length, myT = teamOf(st, me.id); st.offers = st.offers || []; st.me.asked = st.me.asked || {};
    if (!st.me.st0) st.me.st0 = Object.assign({}, me.st);
    // deadlines
    st.offers.forEach(o => { if (o.status === "open" && st.round > o.until) { o.status = "expired"; news(st, `⌛ ${tname(st, o.team)}'s offer has run out.`); } });
    if (st.round < Math.round(L * .33) || st.round >= L) return;
    const val = myValue(st), open = st.offers.filter(o => o.status === "open");
    // your own team: a new deal if your contract ends this year
    if (myT && me.con && me.con.until <= st.year && !st.renew && !st.offers.some(o => o.renewal && o.status !== "expired") && st.round >= Math.round(L * .4)) {
      const mate = myT.d.map(id => st.drv[id]).find(d => d.id !== me.id), want = U.clamp(.55 + (val - (mate ? mate.sk : val)) * .06, 0, 1);
      if (want > .3) { st.offers.push(makeOffer(st, myT, true, want)); news(st, `📝 ${myT.n} want to keep you: they've sent a new contract. Check Contracts.`); }
      else if (!st.me.warned) { st.me.warned = true; news(st, `⚠️ ${myT.n} haven't offered you a new deal. They're looking at other drivers. Time to impress, or find a new team.`); }
    }
    // other teams: a seat coming free, or a driver you're quicker than
    if (open.length >= 4) return;
    st.teams.filter(t => t !== myT && !st.offers.some(o => o.team === t.id && (o.status === "open" || o.status === "declined"))).forEach(t => {
      const ds = t.d.map(id => st.drv[id]), free = ds.find(d => d.con && d.con.until <= st.year), weakest = ds.slice().sort((a, b) => a.sk - b.sk)[0];
      const target = free || weakest; if (!target) return;
      const interest = U.clamp((val - target.sk + (free ? 2.5 : 0)) / 10, 0, 1);
      if (interest > .3 && Math.random() < .12 + interest * .25 && st.offers.filter(o => o.status === "open").length < 4) {
        const o = makeOffer(st, t, false, interest); st.offers.push(o);
        news(st, `📝 Offer from ${t.n}: ${o.years} year${o.years > 1 ? "s" : ""}, ${U.money(o.sal)}/yr, ${ROLE_N[o.role].toLowerCase()}. Reply by round ${o.until + 1}.`);
      }
    });
  }
  // what the team says to your counter-offer
  function negotiate(st, o, ask) {
    const val = myValue(st), mate = o.mate && st.drv[o.mate], I = o.interest;
    const maxSal = o.sal * (1 + .38 * I), salCost = Math.max(0, ask.sal / o.sal - 1) / Math.max(.03, .38 * I);
    const roleCost = ask.role === o.role ? 0 : ask.role === "1" ? (mate && val >= mate.sk + 2 ? .4 : I > .85 ? .7 : 1.6) : ask.role === "=" && o.role === "2" ? (I > .6 ? .5 : 1.2) : 0;
    const yearCost = Math.abs(ask.years - o.years) * (Math.abs(ask.years - o.years) > 1 ? .5 : .25);
    const clauseCost = o.clause && !ask.clause ? (I > .6 ? .25 : .7) : 0;
    const bonusCost = ask.bonusX > 1 ? (ask.bonusX - 1) * .6 : 0;
    const cost = salCost + roleCost + yearCost + clauseCost + bonusCost;
    o.rounds++;
    if (cost <= 1.05) { Object.assign(o, { sal: Math.round(ask.sal * 10) / 10, years: ask.years, role: ask.role, clause: ask.clause && o.clause, bonus: { win: Math.round(o.bonus.win * ask.bonusX * 10) / 10, pod: Math.round(o.bonus.pod * ask.bonusX * 10) / 10 } }); return { k: "yes", msg: "They've agreed to your terms. It's yours to sign." }; }
    if (cost > 2.6 || o.rounds >= 3) { o.status = "withdrawn"; return { k: "no", msg: o.rounds >= 3 ? "They've run out of patience and pulled the offer." : "That's too far apart. They've walked away from the table." }; }
    // halfway: they move on salary (up to their limit) and give the cheap asks
    o.sal = Math.round(Math.min(maxSal, (o.sal + ask.sal) / 2) * 10) / 10;
    if (roleCost <= .5) o.role = ask.role; if (yearCost <= .25) o.years = ask.years; if (clauseCost <= .25) o.clause = ask.clause && o.clause;
    o.interest = Math.max(.15, I - .08); o.until = Math.max(o.until, st.round + 1);
    return { k: "counter", msg: `They've come back with ${U.money(o.sal)}/yr${o.role !== ask.role ? `, but they won't budge on your status (${ROLE_N[o.role].toLowerCase()})` : ""}. ${3 - o.rounds} round${3 - o.rounds === 1 ? "" : "s"} of talks left.` };
  }
  function signOffer(st, o) {
    st.offers.forEach(x => { if (x !== o && x.status === "open") x.status = "declined"; });
    o.status = "signed";
    const terms = { team: o.team, years: o.years, sal: o.sal, role: o.role, bonus: o.bonus, clause: o.clause };
    if (o.renewal) { const d = st.drv[st.me.driver]; st.renew = terms; d.con = Object.assign({}, d.con, { until: st.year + o.years, sal: o.sal, role: o.role, bonus: o.bonus, clause: o.clause }); news(st, `✍️ You've signed a new ${o.years}-year deal with ${tname(st, o.team)}.`); }
    else { st.moveTo = terms; news(st, `✍️ You've agreed to join ${tname(st, o.team)} next season: ${o.years} year${o.years > 1 ? "s" : ""}, ${U.money(o.sal)}/yr.`); }
  }
  function silly(st) { market(st); }

  // ---------- end of season ----------
  function endSeason(st) {
    const sd = standings(st);
    const champ = sd.ds[0], cons = sd.ts[0];
    if (champ && st.drv[champ.id]) st.drv[champ.id].st.t++;
    const mine = st.mode === "driver" ? sd.ds.findIndex(x => x.id === st.me.driver) + 1 : sd.ts.findIndex(x => x.id === st.me.team) + 1;
    st.history.push({ y: st.year, d: champ && champ.id, dn: champ && dname(st, champ.id), dp: champ && champ.pts, t: cons && cons.id, tn: cons && tname(st, cons.id), tp: cons && cons.pts, mine,
      wins: st.cal.map(r => r.res ? { gp: r.gp, d: dname(st, r.res.order[0].d) } : null).filter(Boolean) });
    // prize money (team mode)
    st.teams.forEach(t => { const pos = sd.ts.findIndex(x => x.id === t.id); t.budget += Math.max(30, 150 - pos * 10); t.spent = 0; });
    if (st.mode === "team" && st.sponsor && st.sponsor.target && mine <= st.sponsor.target) { team(st, st.me.team).budget += st.sponsor.bonus; news(st, `💰 Sponsor bonus earned: ${U.money(st.sponsor.bonus)}.`); }
    // aging & development
    Object.values(st.drv).forEach(d => {
      d.age++;
      if (!d.at) initAttrs(d, null);
      const A = d.at;
      // part of this season's form sticks; the rest fades over the break
      ["pac", "rac", "awa"].forEach(k => { A[k] += d.fm[k] * .35; d.fm[k] *= .25; });
      if (d.age <= 25) { const g = U.rnd(.5, 2.5); A.pac += g * .9; A.rac += g; A.awa += U.rnd(0, 1.5); }
      else if (d.age >= 33) { A.pac -= U.rnd(.3, 1.8); A.rac -= U.rnd(0, 1); }
      else { A.pac += U.rnd(-.6, .6); A.rac += U.rnd(-.6, .6); }
      ["pac", "rac", "awa"].forEach(k => A[k] = r1(U.clamp(A[k], 40, 99)));
      syncSk(d);
      if (d.sk > d.pot) { const over = d.sk - d.pot; A.pac -= over; A.rac -= over; syncSk(d); }
    });
    // cars: everyone converges a bit, regulation shake-ups every 4 years
    const shake = (st.year + 1) % 4 === 0;
    const mean = a => st.teams.reduce((s, t) => s + t.car[a], 0) / st.teams.length;
    ["aero", "power", "chassis"].forEach(a => { const m = mean(a); st.teams.forEach(t => {
      const mine = st.mode === "team" && t.id === st.me.team;
      const k = shake ? .5 : .88;
      t.car[a] = U.clamp(m + (t.car[a] - m) * k + U.gauss() * (shake ? 4 : 2) + (mine ? 0 : (t.budget - 100) * .01), 55, 99);
    }); });
    st.teams.forEach(t => { t.car.rel = U.clamp(t.car.rel + U.rnd(-2, 3), 60, 98); t.car.aero = Math.round(t.car.aero); t.car.power = Math.round(t.car.power); t.car.chassis = Math.round(t.car.chassis); t.car.rel = Math.round(t.car.rel); });
    // keep the field realistic: car ratings are relative, so re-anchor every winter (top car ~96, a 2-3 second spread to the back)
    normaliseCars(st);
    if (shake) news(st, "📜 New regulations for next season. The pecking order could change.");
    // your pay for the season: salary plus win and podium bonuses
    if (st.mode === "driver" && st.drv[st.me.driver]) {
      const d = st.drv[st.me.driver], c = d.con || {}, s0 = st.me.st0 || { w: 0, pod: 0 }, w = d.st.w - (s0.w || 0), pd = d.st.pod - (s0.pod || 0);
      const earned = (c.sal || 0) + w * ((c.bonus && c.bonus.win) || 0) + pd * ((c.bonus && c.bonus.pod) || 0);
      st.me.earn = (st.me.earn || 0) + earned; (st.me.pay = st.me.pay || []).push({ y: st.year, sal: c.sal || 0, w, pd, total: Math.round(earned * 10) / 10, team: c.team });
      st.me.st0 = Object.assign({}, d.st); st.renew = null; st.me.warned = false; st.me.asked = {};
    }
    // contracts
    const next = st.year + 1;
    let pool = [];
    st.teams.forEach(t => {
      t.d = t.d.filter(id => {
        const d = st.drv[id];
        if (st.mode === "driver" && id === st.me.driver) { // you move if you signed elsewhere
          if (st.moveTo) return false;
          if (d.con && d.con.until < next && !st.renew) { // no deal done: the team keeps you on a one-year deal, on less money
            d.con = Object.assign({}, d.con, { until: next, sal: Math.round(Math.max(.5, d.con.sal * .8) * 10) / 10, role: "=", clause: true }); news(st, `✍️ No new deal was done, so ${t.n} keep you on a one-year contract with a performance clause.`); }
          return true; }
        const announced = ANNOUNCED[next] && !st.fantasy && Object.values(ANNOUNCED[next].teams).some(l => l.some(n => plain(n) === plain(d.n)));
        const retire = !announced && (d.age >= 42 || (d.age >= 38 && Math.random() < .3) || (d.age >= 35 && d.sk < 78 && Math.random() < .25) || (d.sk < 64 && d.age > 30 && Math.random() < .3));
        if (retire) { d.retired = true; news(st, `👋 ${d.n} retires from F1.`); return false; }
        if (d.con && d.con.until < next) {
          // most teams keep their drivers: only weaker or older drivers tend to lose their seat
          const mine = st.mode === "team" && t.id === st.me.team;
          const mate = t.d.filter(x => x !== id).map(x => st.drv[x])[0];
          let keep = mine ? 1 : d.age >= 36 ? .55 : d.sk < 74 && mate && mate.sk > d.sk ? .5 : .85;
          if (Math.random() < keep) { d.con.until = next + U.ri(1, 2); d.con.sal = salaryFor(d.sk); if (mine) news(st, `✍️ ${d.n} signs a new deal with ${t.n}.`); return true; }
          pool.push(id); return false;
        }
        return true;
      });
    });
    if (st.mode === "driver" && st.moveTo) {
      const nt = team(st, st.moveTo.team);
      const bump = nt.d.map(id => st.drv[id]).sort((a, b) => a.sk - b.sk)[0];
      if (nt.d.length >= 2 && bump) { nt.d = nt.d.filter(x => x !== bump.id); pool.push(bump.id); }
      nt.d.push(st.me.driver); st.drv[st.me.driver].con = { team: nt.id, until: st.year + st.moveTo.years, sal: st.moveTo.sal, role: st.moveTo.role, bonus: st.moveTo.bonus, clause: st.moveTo.clause };
      news(st, `✍️ You join ${nt.n} for ${next}.`); st.moveTo = null;
    }
    applyAnnouncedLineups(st, next, pool);
    // free agents re-sign: better teams pick first
    pool = pool.concat(juniorsSeason(st)).filter(id => !st.drv[id].retired).sort((a, b) => st.drv[b].sk - st.drv[a].sk);
    const order = st.teams.slice().sort((a, b) => carScore(b.car, "x") - carScore(a.car, "x"));
    order.forEach(t => {
      if (st.mode === "team" && t.id === st.me.team) return; // you pick your own drivers
      while (t.d.length < 2) {
        let id = pool.shift();
        if (!id) { const r = rookie(next); st.drv[r.id] = r; id = r.id; news(st, `🆕 ${t.n} signs rookie ${r.n}.`); }
        t.d.push(id); st.drv[id].con = { team: t.id, until: next + U.ri(0, 2), sal: salaryFor(st.drv[id].sk) };
      }
    });
    st.freeAgents = pool;
    // next season
    st.year = next; st.round = 0; st.cal = calendarFor(st.calYear); st.pts = { d: {}, t: {} }; st.offers = []; st.weekend = null;
    if (st.mode === "team") { st.sponsor = null; st.needSponsor = true; }
    // tidy: forget retired drivers who never raced in this save
    Object.keys(st.drv).forEach(id => { const d = st.drv[id]; if (d.retired && !d.st.st) delete st.drv[id]; });
  }

  // ---------- UI ----------
  const NAV = st => [
    { id: "home", label: "Home", ic: "🏠", a: "f1:go" }, { id: "race", label: "Race weekend", ic: "🏁", a: "f1:go" },
    { id: "stand", label: "Standings", ic: "📊", a: "f1:go" }, { id: "cal", label: "Calendar", ic: "🗓️", a: "f1:go" },
    { id: "me", label: st.mode === "team" ? "Your team" : "Your career", ic: st.mode === "team" ? "🔧" : "🪖", a: "f1:go" },
    ...(st.mode === "driver" ? [{ id: "contract", label: "Contracts", ic: "📝", a: "f1:go" }] : []), { id: "hq", label: "Team HQ", ic: "🏢", a: "f1:hq" }, { id: "house", label: "Your house", ic: "🏡", a: "f1:home3d" },
    { id: "drivers", label: st.mode === "team" ? "Driver market" : "Drivers", ic: "👥", a: "f1:go" },
    { id: "settings", label: "Settings", ic: "⚙️", a: "f1:go" }, "-",
    { id: "teams", label: "Teams & cars", ic: "🏎️", a: "f1:go", more: 1 }, { id: "jr", label: "Juniors (F2/F3)", ic: "🌱", a: "f1:go", more: 1 },
    { id: "hist", label: "Save history", ic: "🏆", a: "f1:go", more: 1 }, { id: "boards", label: "Leaderboards", ic: "🏆", a: "f1:go", more: 1 }, { id: "ency", label: "F1 history 1950–" + nowYear(), ic: "📚", a: "f1:go", more: 1 }, { id: "freeroam", label: "Free roam", ic: "🏁", a: "fr:open", more: 1 }
  ];
  let page = "home", sub = {};
  function render() {
    const st = S(); if (!st) return;
    const r = st.cal[st.round];
    const title = st.mode === "team" ? `${tname(st, st.me.team)} · Team principal` : `${dname(st, st.me.driver)} · Driver career`;
    const right = st.round < st.cal.length ? `<button class="btn pri" data-a="f1:go" data-id="race">🏁 ${esc(r.gp)} GP</button>` : `<button class="btn pri" data-a="f1:endseason">End of season ›</button>`;
    const body = (PAGES[page] || PAGES.home)(st);
    GP.shell({ title, sub: `${st.year} season · Round ${Math.min(st.round + 1, st.cal.length)} of ${st.cal.length}${st.fantasy ? " · Fantasy grid" : ""}`, nav: NAV(st), on: page, right, body });
  }
  GP.on("f1:go", el => { page = el.dataset.id || "home"; sub = {}; render(); });

  const PAGES = {};
  const diffCard = st => `<div class="card" style="margin-top:14px"><h3>Difficulty</h3>${GP.diffPicker(st.diff, "f1:diff", "f1")}</div>`;
  PAGES.home = st => homePage(st) + diffCard(st);
  const homePage = st => {
    const sd = standings(st), r = st.cal[st.round];
    const me = st.mode === "team" ? team(st, st.me.team) : teamOf(st, st.me.driver);
    const myPos = st.mode === "team" ? sd.ts.findIndex(x => x.id === st.me.team) + 1 : sd.ds.findIndex(x => x.id === st.me.driver) + 1;
    const myPts = st.mode === "team" ? st.pts.t[st.me.team] || 0 : st.pts.d[st.me.driver] || 0;
    return `<div class="page-h"><h1>${st.year} season</h1><div class="grow"></div>${st.needSponsor ? `<button class="btn pri" data-a="f1:sponsor">Pick a sponsor</button>` : ""}</div>
    <div class="grid3" style="margin-bottom:14px">
      <div class="card"><h3>Next race</h3>${r ? `<div style="font-size:20px;font-weight:850">${U.flag((D.circuits[r.c] || {}).nat)} ${esc(r.gp)} GP</div><div class="muted">${esc((D.circuits[r.c] || {}).n || r.c)} · ${r.laps} laps</div>
        <button class="btn pri" style="margin-top:12px" data-a="f1:go" data-id="race">Go to race weekend</button>` : `<div style="font-size:18px;font-weight:800">Season complete</div><button class="btn pri" style="margin-top:12px" data-a="f1:endseason">End of season ›</button>`}</div>
      <div class="card"><h3>${st.mode === "team" ? "Constructors" : "Your championship"}</h3><div class="row"><div class="kpi"><b>${myPos ? U.ord(myPos) : "—"}</b><span>Position</span></div><div class="kpi" style="margin-left:24px"><b>${myPts}</b><span>Points</span></div></div>
        <div class="muted" style="margin-top:8px">${chip(me)} ${esc(me ? me.n : "")}</div></div>
      <div class="card"><h3>${st.mode === "team" ? "Budget" : "Your rating"}</h3>${st.mode === "team" ? `<div class="kpi"><b>${U.money(me.budget)}</b><span>To spend</span></div>` :
        `<div class="row"><div class="kpi"><b>${Math.round(st.drv[st.me.driver].sk)}</b><span>Skill</span></div><div class="kpi" style="margin-left:24px"><b>${st.drv[st.me.driver].age}</b><span>Age</span></div></div>`}</div>
    </div>
    <div class="grid2"><div class="card"><h3>Drivers' championship</h3>${standTable(st, sd.ds.slice(0, 10), "d")}</div>
      <div class="col"><div class="card"><h3>Constructors</h3>${standTable(st, sd.ts.slice(0, 6), "t")}</div>
      <div class="card"><h3>News</h3><div class="feed" style="max-height:220px">${st.news.slice(0, 12).map(n => `<div>${esc(n.txt)}</div>`).join("") || `<div class="dim">Nothing yet. Go racing!</div>`}</div></div></div></div>`;
  };
  function standTable(st, rows, kind) {
    return `<table>${rows.map((x, i) => {
      const t = kind === "d" ? teamOf(st, x.id) : team(st, x.id);
      const me = kind === "d" ? (st.mode === "driver" ? x.id === st.me.driver : t && t.id === st.me.team) : x.id === st.me.team;
      return `<tr class="${me ? "me" : ""}"><td class="pos">${i + 1}</td><td>${chip(t)} ${kind === "d" ? `${U.flag(st.drv[x.id] && st.drv[x.id].nat)} ${esc(dname(st, x.id))}` : esc(tname(st, x.id))}</td><td class="dim">${kind === "d" && t ? esc(t.n) : ""}</td><td class="r num"><b>${x.pts}</b></td></tr>`;
    }).join("")}</table>`;
  }
  PAGES.stand = st => {
    const sd = standings(st), tab = sub.tab || "d";
    return `<div class="page-h"><h1>Standings</h1><div class="grow"></div><button class="btn sm ${tab === "d" ? "pri" : ""}" data-a="f1:tab" data-t="d">Drivers</button><button class="btn sm ${tab === "t" ? "pri" : ""}" data-a="f1:tab" data-t="t">Constructors</button></div>
      <div class="card">${tab === "d" ? `<table><tr><th>#</th><th>Driver</th><th>Team</th><th class="r">Wins</th><th class="r">Pts</th></tr>${sd.ds.map((x, i) => { const t = teamOf(st, x.id); return `<tr class="${st.mode === "driver" ? (x.id === st.me.driver ? "me" : "") : (t && t.id === st.me.team ? "me" : "")}"><td class="pos">${i + 1}</td><td>${U.flag(st.drv[x.id].nat)} <b>${esc(dname(st, x.id))}</b></td><td>${chip(t)} ${esc(t ? t.n : "Not racing")}</td><td class="r num">${x.w}</td><td class="r num"><b>${x.pts}</b></td></tr>`; }).join("")}</table>`
      : `<table><tr><th>#</th><th>Team</th><th>Drivers</th><th class="r">Pts</th></tr>${sd.ts.map((x, i) => { const t = team(st, x.id); return `<tr class="${x.id === st.me.team ? "me" : ""}"><td class="pos">${i + 1}</td><td>${chip(t)} <b>${esc(t.n)}</b></td><td class="muted">${t.d.map(id => esc(dname(st, id))).join(", ")}</td><td class="r num"><b>${x.pts}</b></td></tr>`; }).join("")}</table>`}</div>`;
  };
  GP.on("f1:tab", el => { sub.tab = el.dataset.t; render(); });
  PAGES.cal = st => `<div class="page-h"><h1>${st.year} calendar</h1></div><div class="card"><table><tr><th>Rd</th><th>Grand Prix</th><th>Circuit</th><th class="r">Laps</th><th>Winner</th><th></th></tr>
    ${st.cal.map((r, i) => { const c = D.circuits[r.c] || {}; const w = r.res && r.res.order[0]; return `<tr class="${r.res ? "click" : ""}" ${r.res ? `data-a="f1:result" data-i="${i}"` : ""}><td class="pos">${i + 1}</td><td><b>${U.flag(c.nat)} ${esc(r.gp)}</b></td><td class="muted">${esc(c.n || r.c)}</td><td class="r num">${r.laps}</td>
      <td>${w ? `${chip(team(st, w.t))} ${esc(dname(st, w.d))}${r.res.wet ? " 🌧" : ""}` : i === st.round ? `<span class="tag">Next</span>` : ""}</td><td class="r">${r.res ? "›" : ""}</td></tr>`; }).join("")}</table></div>`;
  GP.on("f1:result", el => showResult(S(), +el.dataset.i));
  function resultTable(st, res) {
    return `<table><tr><th>Pos</th><th>Driver</th><th>Team</th><th class="r">Grid</th><th class="r">Gap</th><th class="r">Pts</th></tr>${res.order.map(x => `<tr class="${isMine(st, x.d, x.t) ? "me" : ""}">
      <td class="pos">${x.dnf ? "DNF" : x.pos}</td><td>${U.flag((st.drv[x.d] || {}).nat)} <b>${esc(dname(st, x.d))}</b>${res.fl === x.d ? ` <span class="tag" style="color:#c084fc">⏱ Fastest lap</span>` : ""}</td><td>${chip(team(st, x.t))} ${esc(tname(st, x.t))}</td>
      <td class="r num">${x.grid}</td><td class="r num muted">${x.dnf ? esc(x.why) : x.pos === 1 ? "Winner" : x.down ? `+${x.down} lap${x.down > 1 ? "s" : ""}` : "+" + x.gap.toFixed(1) + "s"}</td><td class="r num"><b>${x.pts || ""}</b></td></tr>`).join("")}</table>`;
  }
  function showResult(st, i) {
    const r = st.cal[i];
    GP.modal(`<div class="row"><h2>${esc(r.gp)} GP · ${st.year}</h2><div class="grow"></div><button class="btn sm" data-a="gp:close">Close</button></div><div class="muted" style="margin-bottom:10px">${esc((D.circuits[r.c] || {}).n || "")}${r.res.wet ? " · Wet race" : ""}</div>${r.res.rt && Object.keys(r.res.rt).length ? `<div class="card" style="margin-bottom:12px;padding:10px 14px"><h3 style="margin-bottom:6px">Rating changes</h3>${Object.entries(r.res.rt).map(([id, c]) => `<div class="row" style="gap:12px;flex-wrap:wrap"><b>${esc(dname(st, id))}</b>${Object.entries(c).map(([k, v]) => `<span class="tag">${k === "sk" ? "OVR" : k.toUpperCase()} ${Math.round(k === "sk" ? st.drv[id].sk : cur(st.drv[id], k))}${arrow(v)}</span>`).join("")}</div>`).join("")}</div>` : ""}${r.res.real ? `<div class="muted" style="margin-bottom:10px">This race happened before you jumped in. The winner is real; the full result isn't in the game's data.</div>` : ""}${resultTable(st, r.res)}`, "wide");
  }

  // ----- race weekend -----
  PAGES.race = st => {
    if (st.round >= st.cal.length) return `<div class="card"><h2>Season's done</h2><p class="muted">Head to the end-of-season review.</p><button class="btn pri" data-a="f1:endseason">End of season ›</button></div>`;
    if (st.needSponsor) return `<div class="card"><h2>Pick a sponsor first</h2><p class="muted">New season, new deals.</p><button class="btn pri" data-a="f1:sponsor">See offers</button></div>`;
    const r = st.cal[st.round], c = D.circuits[r.c] || {}, w = wk(st), sp = w.list.includes("sprint");
    const wetP = WET[r.c] != null ? WET[r.c] : .14, rain = w.rain !== undefined ? w.rain : null, ruleW = rules(st).weather;
    const fc = ruleW === "dry" ? "☀️ Dry (setting)" : ruleW === "wet" ? "🌧 Wet (setting)" : w.rain !== undefined ? (rain ? (rain.from === 0 ? "🌧 Wet from the start" : `🌦 Rain expected around lap ${rain.from + 1}`) : "☀️ Dry") : (wetP >= .25 ? "🌦 Rain likely" : wetP >= .12 ? "⛅ Chance of rain" : "☀️ Dry");
    return `<div class="gp-hero" style="--tc:${(teamOf(st, myCars(st)[0]) || {}).col || "#e10600"}"><div><div class="dim">Round ${st.round + 1} of ${st.cal.length} · ${st.year}${sp ? ` · <span class="sprint-tag">⚡ SPRINT WEEKEND</span>` : ""}</div><h1>${U.flag(c.nat)} ${esc(r.gp)} Grand Prix</h1>
        <div class="muted">${esc(c.n || r.c)}${c.place ? " · " + esc(c.place) : ""}</div></div><div class="grow"></div>
        <div class="hero-stats"><div><b>${r.laps}</b><span>Laps</span></div><div><b>${(r.len || 5).toFixed(3)}</b><span>km</span></div>${c.turns ? `<div><b>${c.turns}</b><span>Turns</span></div>` : ""}<div><b>${POWER.includes(r.c) ? "Power" : AERO.includes(r.c) ? "Downforce" : "Balanced"}</b><span>Key to speed</span></div><div><b>${fc}</b><span>Forecast</span></div></div></div>
      ${weekendBar(st, w)}${lastSessionCard(st, w)}${sessionCard(st, w, r)}`;
  };
  // ----- difficulty level, weekend rules, sprint calendar -----
  const LVL = { easy: 20, normal: 60, hard: 80, legend: 96 };
  const aiLevel = st => st.ai != null ? st.ai : LVL[st.diff || "normal"];
  const neutralOf = st => 1.30 - aiLevel(st) * .0025;          // the lap (as % of perfect) that equals your driver's normal pace
  const aiOffOf = st => (60 - aiLevel(st)) * .0085;              // seconds a lap added to (or taken off) the AI in the sim
  const RULES_DEF = { prac: 3, qfmt: "ko", sprint: "real", raceLen: 5, weather: "real" };
  const rules = st => Object.assign({}, RULES_DEF, st.rules || {});
  // real sprint weekends (by Grand Prix name, for the calendar's year)
  const SPRINTS = { 2021: ["Great Britain", "Italy", "São Paulo"], 2022: ["Emilia Romagna", "Austria", "São Paulo"], 2023: ["Azerbaijan", "Austria", "Belgium", "Qatar", "United States", "São Paulo"],
    2024: ["China", "Miami", "Austria", "United States", "São Paulo", "Qatar"], 2025: ["China", "Miami", "Belgium", "United States", "São Paulo", "Qatar"], 2026: ["China", "Miami", "Canada", "Great Britain", "Netherlands", "Singapore"] };
  function isSprint(st, rnd) {
    const m = rules(st).sprint, r = st.cal[rnd]; if (!r || m === "off") return false;
    if (m === "every") return true;
    if (m === "random") { const v = i => Math.abs(Math.sin(st.year * 12.9898 + i * 78.233)) % 1; const pick = st.cal.map((_, i) => i).sort((a, b) => v(a) - v(b)).slice(0, 6); return pick.includes(rnd); }
    return (SPRINTS[st.calYear || st.year] || []).includes(r.gp);
  }
  const STAGE_N = { fp1: "Practice 1", fp2: "Practice 2", fp3: "Practice 3", sq: "Sprint Qualifying", sprint: "Sprint", quali: "Qualifying", race: "Race" };
  const STAGE_S = { fp1: "FP1", fp2: "FP2", fp3: "FP3", sq: "SQ", sprint: "SPRINT", quali: "QUALI", race: "RACE" };
  function stagesFor(st) {
    const R_ = rules(st), sp = isSprint(st, st.round), fp = sp ? Math.min(1, R_.prac) : R_.prac, out = [];
    for (let i = 1; i <= fp; i++) out.push("fp" + i);
    if (sp) out.push("sq", "sprint");
    return out.concat(["quali", "race"]);
  }
  function wk(st) {
    const w = st.weekend || (st.weekend = { setup: {}, tyres: {} });
    if (!w.know) { w.know = {}; if (st.simPrep === st.round) myCars(st).forEach(id => { w.know[id] = .45; }); }
    w.sess = w.sess || {};
    if (!w.list) { w.list = stagesFor(st); w.i = w.grid ? w.list.indexOf("race") : 0; }
    return w;
  }
  const curStage = w => w.list[w.i];
  // ----- practice: run laps (or let the team do it) to learn the track; knowledge is worth up to ~0.15 s a lap -----
  function simPractice(st, key, drove) {
    const w = wk(st), R = makeRace(st, st.round, { setup: w.setup }), wet = rainingAt(R, 0);
    const res = R.cars.map(c => {
      const dv = drove && drove[c.d];
      const time = pace(R, c, wet, true) + (wet ? 6 : 0) + .5 + (dv ? driveDelta(R, dv.ratio) : U.gauss() * .35 + Math.random() * .4);
      return { d: c.d, t: c.t, time, laps: dv ? dv.laps : U.ri(14, 32), drove: !!dv };
    }).sort((a, b) => a.time - b.time);
    res.forEach((x, i) => { x.pos = i + 1; x.gap = x.time - res[0].time; });
    myCars(st).forEach(id => {
      const dv = drove && drove[id], k = w.know[id] == null ? .3 : w.know[id];
      w.know[id] = U.clamp(k + (dv ? .14 + Math.min(.16, dv.laps * .03) + (dv.ratio < neutralOf(st) ? .08 : 0) : .12), 0, 1);
    });
    w.sess[key] = { res }; w.i++;
  }
  // ----- qualifying: Q1 / Q2 / Q3 knockout (or a single session) -----
  function qualifyKO(st, R, drove) {
    if (rules(st).qfmt !== "ko" || R.cars.length <= 12) return qualify(st, R, drove).map(x => Object.assign(x, { seg: 3 }));
    const n = R.cars.length, q2n = 10 + Math.ceil((n - 10) / 2), sub = ids => Object.assign({}, R, { cars: R.cars.filter(c => ids.has(c.d)) });
    const q1 = qualify(st, R, drove), q2 = qualify(st, sub(new Set(q1.slice(0, q2n).map(x => x.d))), drove);
    const q3 = qualify(st, sub(new Set(q2.slice(0, 10).map(x => x.d))), drove);
    const all = q3.map(x => Object.assign(x, { seg: 3 })).concat(q2.slice(10).map(x => Object.assign(x, { seg: 2 })), q1.slice(q2n).map(x => Object.assign(x, { seg: 1 })));
    all.forEach((x, i) => { x.pos = i + 1; x.gap = x.time - all[0].time; });
    return all;
  }
  function runQuali(st, key) {
    const w = wk(st), R = makeRace(st, st.round, { setup: w.setup }), drove = (w.qdrove || {})[key] || {};
    const g = qualifyKO(st, R, Object.fromEntries(Object.entries(drove).map(([k, v]) => [k, v])));
    const grid = g.map(x => ({ d: x.d, t: x.t, pos: x.pos, time: x.time, gap: x.gap, drove: x.drove, seg: x.seg }));
    if (key === "sq") w.sgrid = grid; else w.grid = grid;
    w.sess[key] = { done: 1 }; w.i++;
    return grid;
  }
  // ----- one-shot qualifying: a single flying lap in each of Q1, Q2 and Q3, and each lap only counts in its own part -----
  const osOK = (st, R) => rules(st).qfmt === "ko" && R.cars.length > 12;
  const qmOf = (w, k) => (w.qmode && w.qmode[k]) || "live"; // live sessions are the default, like the real thing
  const osOn = (st, w, k) => qmOf(w, k) === "os" || qmOf(w, k) === "live";
  const liveOn = (w, k) => qmOf(w, k) === "live";
  function osState(w, k) { w.os = w.os || {}; return w.os[k] || (w.os[k] = { seg: 1, drove: {}, q: [] }); }
  const osCut = (n, seg) => seg === 1 ? 10 + Math.ceil((n - 10) / 2) : 10;
  function osField(st, w, k) { // who's still in this part
    const O = osState(w, k), all = makeRace(st, st.round, { setup: w.setup }).cars.map(c => c.d);
    if (O.seg === 1) return all;
    const prev = O.q[O.seg - 2]; return prev.slice(0, osCut(all.length, O.seg - 1)).map(x => x.d);
  }
  function osRunSeg(st, k) {
    const w = wk(st), O = osState(w, k), R = makeRace(st, st.round, { setup: w.setup }), n = R.cars.length, ids = new Set(osField(st, w, k));
    const LT = O.live && O.live[O.seg];
    const res = LT ? (() => { // a session you drove live: everyone's real lap times from the track (no time: the back of the field)
      const out = R.cars.filter(c => ids.has(c.d)).map(c => ({ d: c.d, t: c.t, time: LT[c.d] || 999 + Math.random(), drove: LT._me === c.d ? 1 : undefined })).sort((a, b) => a.time - b.time);
      out.forEach((x, i) => { x.pos = i + 1; x.gap = x.time - out[0].time; }); return out; })() : qualify(st, Object.assign({}, R, { cars: R.cars.filter(c => ids.has(c.d)) }), O.drove[O.seg] || {});
    O.q[O.seg - 1] = res.map(x => ({ d: x.d, t: x.t, time: x.time, gap: x.gap, drove: x.drove }));
    const seg = O.seg;
    if (seg < 3) O.seg++;
    else { // final grid: Q3 order, then the ones knocked out in Q2, then Q1
      const q1 = O.q[0], q2 = O.q[1], q3 = O.q[2], c1 = osCut(n, 1);
      const all = q3.map(x => Object.assign({}, x, { seg: 3 })).concat(q2.slice(10).map(x => Object.assign({}, x, { seg: 2 })), q1.slice(c1).map(x => Object.assign({}, x, { seg: 1 })));
      all.forEach((x, i) => { x.pos = i + 1; x.gap = x.time - all[0].time; });
      if (k === "sq") w.sgrid = all; else w.grid = all;
      w.sess[k] = { done: 1 }; w.i++; delete w.os[k];
      return { seg, res, done: all };
    }
    return { seg, res };
  }
  // after a part: say how your drivers got on, and if none of them is left in, run the rest of the session
  function osAfter(st, k, out) {
    const w = wk(st), mine = myCars(st), cut = out.seg < 3 ? osCut(makeRace(st, st.round, { setup: w.setup }).cars.length, out.seg) : 0;
    const msg = mine.map(id => { const i = out.res.findIndex(x => x.d === id); return i < 0 ? "" : `${surname(dname(st, id))} P${i + 1}${out.seg < 3 ? (i < cut ? " ✓ through" : " ✗ out") : ""}`; }).filter(Boolean).join(" · ");
    GP.toast(`Q${out.seg}: ${msg || "done"}`);
    if (!out.done && !osField(st, w, k).some(id => mine.includes(id))) { let o; do { o = osRunSeg(st, k); } while (!o.done); }
  }
  function osCard(st, w, k) {
    const O = osState(w, k), mine = myCars(st), field = osField(st, w, k), alive = mine.filter(id => field.includes(id)), dv = O.drove[O.seg] || {};
    const n = makeRace(st, st.round, { setup: w.setup }).cars.length, cut = O.seg < 3 ? osCut(n, O.seg) : 0;
    const last = O.q[O.seg - 2], lastCut = O.seg > 1 ? osCut(n, O.seg - 1) : 0;
    const table = last ? `<table class="os-t">${last.map((x, i) => (i === lastCut ? `<tr class="seg"><td colspan="4">Knocked out in Q${O.seg - 1}</td></tr>` : "") + ((i < 10 || i >= lastCut - 1 || isMine(st, x.d, x.t)) ? `<tr class="${isMine(st, x.d, x.t) ? "me" : ""}"><td class="pos">${i + 1}</td><td>${chip(team(st, x.t))} <b>${esc(dname(st, x.d))}</b>${x.drove ? ` <span class="tag">🎮 you</span>` : ""}</td><td class="dim">${esc(tname(st, x.t))}</td><td class="r num muted">${i === 0 ? fmtLap(x.time) : "+" + x.gap.toFixed(3)}</td></tr>` : "")).join("")}</table>` : "";
    return `<div class="os-box"><div class="row" style="gap:8px;align-items:baseline"><h3 style="margin:0">Q${O.seg}</h3><span class="muted">${liveOn(w, k) ? "live session" : "one flying lap each"} · ${field.length} cars · ${O.seg < 3 ? `top ${cut} go through` : "for pole"}</span></div>
      ${last ? `<details open style="margin:8px 0"><summary class="muted">Q${O.seg - 1} result</summary>${table}</details>` : ""}
      ${liveOn(w, k) ? `<div class="row wrap" style="gap:8px;margin-top:8px;align-items:center"><span class="muted" style="font-size:12px">Session length</span><div class="seg">${[["short", "Short · 6/5/4 min"], ["mid", "Medium · 10/8/6"], ["full", "Real · 18/15/12"]].map(([v, n]) => `<button class="${(w.qlen || "short") === v ? "on" : ""}" data-a="f1:qlen" data-v="${v}">${n}</button>`).join("")}</div></div>
      <div class="row wrap" style="gap:8px;margin-top:8px">${alive.map(id => `<button class="btn pri" data-a="f1:livedrive" data-d="${id}">🎮 Drive Q${O.seg}: ${esc(dname(st, id))}</button>`).join("")}<button class="btn" data-a="f1:osrun">⏩ Simulate Q${O.seg}</button></div>` : `
      <div class="row wrap" style="gap:8px;margin-top:8px">${alive.map(id => `<button class="btn ${dv[id] ? "" : "pri"}" data-a="f1:osdrive" data-d="${id}">${dv[id] ? "✓ " : "🎮 "}${esc(dname(st, id))}${dv[id] ? ` · ${(dv[id] * 100).toFixed(1)}%` : ""}</button>`).join("")}
      <button class="btn ${Object.keys(dv).length ? "pri" : ""}" data-a="f1:osrun">${Object.keys(dv).length ? `Run Q${O.seg} ›` : `⏩ Simulate Q${O.seg}`}</button></div>`}</div>`;
  }
  // skip ahead: simulate every session before the one you want
  function skipTo(st, target) {
    const w = wk(st);
    while (curStage(w) !== target && w.i < w.list.length) {
      const k = curStage(w);
      if (k.startsWith("fp")) simPractice(st, k);
      else if (k === "sq" || k === "quali") runQuali(st, k);
      else if (k === "sprint") { const R = prepRace(st, true); startRace(st, R, w.sgrid); R.cars.forEach(c => c.mine = false); while (!simLap(st, R)); finishRace(st, R); }
      else break;
    }
  }
  function weekendBar(st, w) {
    return `<div class="wk-bar">${w.list.map((k, i) => `<div class="wk-step ${i < w.i ? "done" : i === w.i ? "now" : ""}"><b>${STAGE_S[k]}</b><span>${i < w.i ? "✓ Done" : i === w.i ? "Now" : ""}</span></div>`).join("")}</div>`;
  }
  function timesheet(st, res, mineOnly) {
    const show = res.filter((x, i) => i < 10 || isMine(st, x.d, x.t));
    return `<table>${show.map(x => `<tr class="${isMine(st, x.d, x.t) ? "me" : ""}"><td class="pos">${x.pos}</td><td>${chip(team(st, x.t))} <b>${esc(dname(st, x.d))}</b>${x.drove ? ` <span class="tag">🎮 you</span>` : ""}</td><td class="dim">${esc(tname(st, x.t))}</td><td class="r num">${x.laps != null ? x.laps + " laps" : ""}</td><td class="r num muted">${x.pos === 1 ? fmtLap(x.time) : "+" + x.gap.toFixed(3)}</td></tr>`).join("")}</table>`;
  }
  function qualiTable(st, grid) {
    let last = 0;
    return `<table>${grid.map(g => { const hd = g.seg !== last && grid.some(x => x.seg !== 3) ? `<tr class="seg"><td colspan="4">${g.seg === 3 ? "Q3 · top ten" : g.seg === 2 ? "Knocked out in Q2" : "Knocked out in Q1"}</td></tr>` : ""; last = g.seg;
      return hd + `<tr class="${isMine(st, g.d, g.t) ? "me" : ""}"><td class="pos">${g.pos}</td><td>${chip(team(st, g.t))} <b>${esc(dname(st, g.d))}</b>${g.drove ? ` <span class="tag">🎮 you</span>` : ""}</td><td class="dim">${esc(tname(st, g.t))}</td><td class="r num muted">${g.pos === 1 ? fmtLap(g.time) : "+" + g.gap.toFixed(3)}</td></tr>`; }).join("")}</table>`;
  }
  const knowBar = (st, w, id) => { const k = w.know[id] == null ? .3 : w.know[id]; return `<div class="row" style="gap:10px;margin:4px 0"><span class="dim" style="width:150px">Track knowledge</span><div class="grow">${U.bar(k * 100, 100)}</div><b class="num">${Math.round(k * 100)}%</b></div>`; };
  function sessionCard(st, w, r) {
    const k = curStage(w), mine = myCars(st), nextK = w.list[w.i + 1];
    const skip = `<div class="row wrap" style="margin-top:14px;gap:8px">${!["quali", "race"].includes(k) && w.list.includes("quali") ? `<button class="btn sm ghost" data-a="f1:skipto" data-k="quali">⏭ Skip to qualifying</button>` : ""}${k !== "race" ? `<button class="btn sm ghost" data-a="f1:skipto" data-k="race">⏭ Skip to the race</button>` : ""}</div>`;
    if (k.startsWith("fp")) {
      return `<div class="card session"><div class="row"><h2>${STAGE_N[k]}</h2><div class="grow"></div><span class="tag">60 min</span></div>
        <p class="muted">Run laps to learn the track (knowledge makes your driver quicker all weekend) and try setups. Or let the team run the programme.</p>
        ${mine.map(id => `<div class="sess-drv"><div class="row"><b style="width:190px">${esc(dname(st, id))}</b>${[["q", "Qualifying setup"], ["b", "Balanced"], ["r", "Race setup"]].map(([kk, n]) => `<button class="btn sm ${(w.setup[id] || "b") === kk ? "pri" : ""}" data-a="f1:setup" data-d="${id}" data-k="${kk}">${n}</button>`).join("")}</div>${knowBar(st, w, id)}</div>`).join("")}
        <div class="row wrap" style="margin-top:12px;gap:8px">${mine.map(id => `<button class="btn pri" data-a="f1:pracdrive" data-d="${id}">🎮 Drive ${esc(surname(dname(st, id)))}</button>`).join("")}<button class="btn" data-a="f1:pracsim">⏩ Simulate ${STAGE_S[k]}</button></div>${skip}</div>`;
    }
    if (k === "sq" || k === "quali") {
      const dv = ((w.qdrove || {})[k]) || {};
      return `<div class="card session"><div class="row"><h2>${STAGE_N[k]}</h2><div class="grow"></div><span class="tag">${rules(st).qfmt === "ko" ? "Q1 · Q2 · Q3" : "One session"}</span></div>
        ${(() => { const R0 = makeRace(st, st.round, { setup: w.setup }), can = osOK(st, R0), os = can && osOn(st, w, k), started = Object.keys(dv).length || (w.os && w.os[k] && w.os[k].q.length) || (w.os && w.os[k] && Object.keys(w.os[k].drove).length);
          const pick = can && !started ? `<div class="seg" style="margin:4px 0 10px"><button class="${os ? "" : "on"}" data-a="f1:qmode" data-m="best">3 laps, best counts</button><button class="${os && !liveOn(w, k) ? "on" : ""}" data-a="f1:qmode" data-m="os">One shot: Q1 · Q2 · Q3</button><button class="${liveOn(w, k) ? "on" : ""}" data-a="f1:qmode" data-m="live">Live session: Q1 · Q2 · Q3</button></div>` : "";
          if (os && liveOn(w, k)) return `<p class="muted">${k === "sq" ? "Sets the grid for Saturday's sprint." : "Sets the grid for the Grand Prix."} Live: the whole field on track with the session clock running. Go out when you like, as many runs as you can fit in, back to the garage between runs. Bottom of the order at the flag is knocked out.</p>${pick}${osCard(st, w, k)}${skip}</div>`;
          if (os) return `<p class="muted">${k === "sq" ? "Sets the grid for Saturday's sprint." : "Sets the grid for the Grand Prix."} One shot: a single flying lap in each part, and only that lap counts. Get knocked out and your grid slot is set.</p>${pick}${osCard(st, w, k)}${skip}</div>`;
          return `<p class="muted">${k === "sq" ? "Sets the grid for Saturday's sprint." : "Sets the grid for the Grand Prix."} Drive up to 3 flying laps yourself (your best lap counts in every part of the knockout), or let the sim do it.</p>${pick}`; })()}
        ${osOK(st, makeRace(st, st.round, { setup: w.setup })) && osOn(st, w, k) ? "" : `<div class="row wrap" style="gap:8px">${mine.map(id => `<button class="btn ${dv[id] ? "" : "pri"}" data-a="f1:qdrive" data-d="${id}">${dv[id] ? "✓ " : "🎮 "}${esc(dname(st, id))}${dv[id] ? ` · ${(dv[id] * 100).toFixed(1)}%` : ""}</button>`).join("")}
        <button class="btn ${Object.keys(dv).length ? "pri" : ""}" data-a="f1:qrun">${Object.keys(dv).length ? "Run the session ›" : "⏩ Simulate " + STAGE_S[k]}</button></div>${skip}</div>`}`;
    }
    if (k === "sprint") {
      return `<div class="grid2"><div class="card"><h3>Sprint grid</h3>${qualiTable(st, w.sgrid)}</div><div class="card session"><h2>Sprint</h2><p class="muted">${Math.ceil(r.laps / 3)} laps, no compulsory stop. Points for the top eight (8-7-6-5-4-3-2-1).</p>
        <div class="row wrap" style="gap:8px"><button class="btn pri" data-a="f1:racepick" data-k="sprint">🎮 Drive the sprint</button><button class="btn" data-a="f1:live" data-k="sprint">▶ Watch live</button><button class="btn" data-a="f1:quick" data-k="sprint">⏩ Quick sim</button></div>${skip}</div></div>`;
    }
    return `<div class="grid2"><div class="card"><h3>Starting grid</h3>${qualiTable(st, w.grid)}</div>
        <div class="card session"><h2>Race</h2><div class="muted" style="margin-bottom:10px">Pick starting tyres. In the race you control pace (push / normal / save) and when to pit.</div>
        ${mine.map(id => `<div style="margin-bottom:12px"><b>${esc(dname(st, id))}</b> <span class="dim">P${w.grid.find(g => g.d === id).pos}</span><div class="row" style="margin-top:6px">${["S", "M", "H"].map(kk => `<button class="btn sm ${(w.tyres[id] || "M") === kk ? "pri" : ""}" data-a="f1:tyre" data-d="${id}" data-k="${kk}">${tyreDot(kk)} ${TY[kk].n}</button>`).join("")}</div></div>`).join("")}
        <div class="row wrap" style="margin-top:16px"><button class="btn pri" data-a="f1:racepick">🎮 Drive the race</button><button class="btn" data-a="f1:live">▶ Watch live</button><button class="btn" data-a="f1:quick">⏩ Quick sim</button></div></div></div>`;
  }
  // the session you've just finished (shown above the next one)
  function lastSessionCard(st, w) {
    const k = w.list[w.i - 1]; if (!k) return "";
    if (k.startsWith("fp") && w.sess[k] && w.sess[k].res) return `<details class="card" open><summary><h3 style="display:inline">${STAGE_N[k]} · times</h3></summary>${timesheet(st, w.sess[k].res)}</details>`;
    if (k === "sq" && w.sgrid && curStage(w) !== "sprint") return `<details class="card"><summary><h3 style="display:inline">Sprint qualifying</h3></summary>${qualiTable(st, w.sgrid)}</details>`;
    if (k === "sprint" && st.cal[st.round].sprint) return `<details class="card" open><summary><h3 style="display:inline">Sprint result</h3></summary><table>${st.cal[st.round].sprint.order.slice(0, 10).map(x => `<tr class="${isMine(st, x.d, x.t) ? "me" : ""}"><td class="pos">${x.pos}</td><td>${chip(team(st, x.t))} <b>${esc(dname(st, x.d))}</b></td><td class="r num">${x.pts ? "+" + x.pts : ""}</td></tr>`).join("")}</table></details>`;
    return "";
  }
  GP.on("f1:skipto", el => { const st = S(); skipTo(st, el.dataset.k); save(); render(); GP.toast(`Skipped to ${STAGE_N[el.dataset.k].toLowerCase()}`); });
  GP.on("f1:pracsim", () => { const st = S(), w = wk(st), k = curStage(w); simPractice(st, k); save(); render(); GP.toast(`${STAGE_N[k]} done`); });
  GP.on("f1:pracdrive", el => {
    const st = S(), w = wk(st), id = el.dataset.d, r = st.cal[st.round], t = teamOf(st, id) || team(st, st.me.team), k = curStage(w);
    const R = makeRace(st, st.round, { setup: w.setup });
    GP.Track.drive({ mode: "practice", circuit: r.c, lenKm: r.len, car: t.car, col: t.col, num: (st.drv[id] || {}).num, pat: st.teams.indexOf(t), look: carLook(st, t), driverName: dname(st, id), title: `${r.gp} GP · ${STAGE_N[k]}`, wet: rainingAt(R, 0), diff: st.diff,
      onDone: res => { if (!res || !res.best) { GP.toast("No timed laps. Simulate the session or try again"); return; } simPractice(st, k, { [id]: { ratio: res.ratio, laps: res.laps.length } }); save(); render(); GP.toast(`${STAGE_N[k]}: best lap ${(res.ratio * 100).toFixed(1)}% of perfect over ${res.laps.length} laps`); } });
  });
  GP.on("f1:qdrive", el => {
    const st = S(), w = wk(st), id = el.dataset.d, r = st.cal[st.round], t = teamOf(st, id) || team(st, st.me.team), k = curStage(w);
    const R = makeRace(st, st.round, { setup: w.setup });
    GP.Track.drive({ circuit: r.c, lenKm: r.len, car: t.car, col: t.col, num: (st.drv[id] || {}).num, pat: st.teams.indexOf(t), look: carLook(st, t), driverName: dname(st, id), title: `${r.gp} GP · ${STAGE_N[k]}`, wet: rainingAt(R, 0), max: 3, diff: st.diff,
      onDone: res => {
        if (!res || !res.best) { if (res) GP.toast("No timed lap, so the sim will do it"); return; }
        ((w.qdrove = w.qdrove || {})[k] = w.qdrove[k] || {})[id] = res.ratio;
        if (myCars(st).every(x => w.qdrove[k][x])) { runQuali(st, k); GP.toast(`${STAGE_N[k]} done`); } else GP.toast("Lap saved. Drive your other car or run the session");
        save(); render();
      } });
  });
  GP.on("f1:qmode", el => { const st = S(), w = wk(st), k = curStage(w); (w.qmode = w.qmode || {})[k] = el.dataset.m; if (el.dataset.m !== "os" && w.os) delete w.os[k]; save(); render(); });
  GP.on("f1:osdrive", el => {
    const st = S(), w = wk(st), id = el.dataset.d, r = st.cal[st.round], t = teamOf(st, id) || team(st, st.me.team), k = curStage(w), seg = osState(w, k).seg;
    const R = makeRace(st, st.round, { setup: w.setup });
    GP.Track.drive({ circuit: r.c, lenKm: r.len, car: t.car, col: t.col, num: (st.drv[id] || {}).num, pat: st.teams.indexOf(t), look: carLook(st, t), driverName: dname(st, id), title: `${r.gp} GP · ${STAGE_N[k]} · Q${seg}`, wet: rainingAt(R, 0), max: 1, diff: st.diff,
      onDone: res => {
        const st2 = S(), w2 = wk(st2); if (curStage(w2) !== k || !w2.os || !w2.os[k] || w2.os[k].seg !== seg) return;
        const O = w2.os[k];
        // no clean lap: in one shot that's your time gone (a slow lap, not a free sim lap)
        (O.drove[seg] = O.drove[seg] || {})[id] = res && res.best ? res.ratio : 1.35;
        if (!(res && res.best)) GP.toast("No clean lap. That's your one shot gone");
        const alive = myCars(st2).filter(x => osField(st2, w2, k).includes(x));
        if (alive.every(x => O.drove[seg][x])) { const out = osRunSeg(st2, k); osAfter(st2, k, out); } else GP.toast("Lap saved. Drive your other car or run the session");
        save(); render();
      } });
  });
  GP.on("f1:qlen", el => { const st = S(), w = wk(st); w.qlen = el.dataset.v; save(); render(); });
  GP.on("f1:livedrive", el => {
    const st = S(), w = wk(st), id = el.dataset.d, r = st.cal[st.round], t = teamOf(st, id) || team(st, st.me.team), k = curStage(w), O = osState(w, k), seg = O.seg;
    const R = makeRace(st, st.round, { setup: w.setup }), wet = rainingAt(R, 0), ids = osField(st, w, k);
    const L = { short: [6, 5, 4], mid: [10, 8, 6], full: [18, 15, 12] }[w.qlen || "short"][seg - 1];
    const grid = ids.map(d => { const c = R.cars.find(x => x.d === d), tm = team(st, c.t), dd = st.drv[d] || {};
      const lap = pace(R, c, wet, true) + (R.setup[d] === "q" ? -.12 : R.setup[d] === "r" ? .08 : 0) + U.gauss() * (.12 + (100 - (c.cons || 80)) * .002);
      return { d, ab: dd.ab || dname(st, d).slice(0, 3).toUpperCase(), name: dname(st, d), col: tm.col, car: tm.car, pace: lap, tyre: "S", ti: st.teams.indexOf(tm), num: dd.num, look: carLook(st, tm), mine: d === id }; });
    GP.Track.drive({ mode: "quali", circuit: r.c, lenKm: r.len, car: t.car, col: t.col, num: (st.drv[id] || {}).num, pat: st.teams.indexOf(t), look: carLook(st, t), boxI: st.teams.indexOf(t), driverName: dname(st, id), title: `${r.gp} GP · ${STAGE_N[k]} · Q${seg}`, wet, diff: st.diff,
      grid, neutral: neutralOf(st), live: { seg, mins: L, cut: seg < 3 ? osCut(R.cars.length, seg) : 0 },
      onDone: res => {
        const st2 = S(), w2 = wk(st2); if (!res || !res.live || curStage(w2) !== k || !w2.os || !w2.os[k] || w2.os[k].seg !== seg) return;
        const O2 = w2.os[k], times = Object.assign({}, res.times, { _me: id }); times[id] = res.best || null;
        (O2.live = O2.live || {})[seg] = times;
        const out = osRunSeg(st2, k); osAfter(st2, k, out); save(); render();
      } });
  });
  GP.on("f1:osrun", () => { const st = S(), w = wk(st), k = curStage(w), out = osRunSeg(st, k); osAfter(st, k, out); save(); render(); });
  GP.on("f1:qrun", () => { const st = S(), w = wk(st), k = curStage(w), g = runQuali(st, k); save(); render(); GP.toast(`${k === "sq" ? "Sprint pole" : "Pole"}: ${dname(st, g[0].d)}`); });
  // ----- settings -----
  document.addEventListener("change", e => { if (e.target.dataset && e.target.dataset.a2 === "f1:voice") { const s = GP.settings(); s.f1 = Object.assign({}, s.f1 || {}, { voiceName: e.target.value || null }); GP.saveSettings(); GP.Track_sayTest && GP.Track_sayTest(e.target.value); } });
  GP.on("f1:voicetest", () => GP.Track_sayTest && GP.Track_sayTest((GP.settings().f1 || {}).voiceName));
  PAGES.settings = st => {
    const g = Object.assign({}, GP.Track.cfgDefaults, GP.settings().f1 || {}), R_ = rules(st), lvl = aiLevel(st);
    const seg = (scope, key, cur, opts) => `<div class="seg">${opts.map(([v, n]) => `<button class="${String(cur) === String(v) ? "on" : ""}" data-a="f1:set" data-s="${scope}" data-k="${key}" data-v="${v}">${n}</button>`).join("")}</div>`;
    const row = (label, hint, ctl) => `<div class="set-row"><div class="grow"><b>${label}</b>${hint ? `<span>${hint}</span>` : ""}</div>${ctl}</div>`;
    return `<div class="page-h"><h1>⚙️ Settings</h1><div class="grow"></div><span class="muted">Driving, HUD and graphics settings apply to every save. Weekend rules and AI level are for this save.</span></div><div class="grid2 settings">
      <div class="card"><h3>Difficulty</h3>${row("AI level", "0 is very slow, 110 is beyond Legend. Your own laps are judged against it too.", `<div class="row" style="gap:10px"><input type="range" min="0" max="110" value="${lvl}" data-f1set="ai" style="width:180px"><b class="num" id="aiLvl" style="width:28px">${lvl}</b></div>`)}
        ${row("Presets", "Easy 20 · Normal 60 · Hard 80 · Legend 96", GP.diffPicker(st.diff, "f1:diff", "f1"))}</div>
      <div class="card"><h3>Driving assists</h3>
        ${row("Braking assist", "Brakes for you when you arrive too fast", seg("g", "brakeAssist", g.brakeAssist, [["auto", "Auto"], ["off", "Off"], ["low", "Low"], ["full", "Full"]]))}
        ${row("ABS", "Off: lock the fronts if you brake while turning", seg("g", "abs", g.abs, [[true, "On"], [false, "Off"]]))}
        ${row("Traction control", "Full includes stability control, which catches slides. Off: wheelspin and slides are yours to catch", seg("g", "tc", g.tc, [["full", "Full"], ["medium", "Medium"], ["off", "Off"]]))}
        ${row("Racing line", "", seg("g", "line", g.line, [["auto", "Auto"], ["full", "Full"], ["corners", "Corners only"], ["off", "Off"]]))}
        ${row("Straight Line Mode", "Flattens the wings for you in the zones", seg("g", "autoAero", g.autoAero, [["auto", "Auto"], [true, "Assisted"], [false, "Manual"]]))}</div>
      <div class="card"><h3>Race weekend</h3>
        ${row("Practice", "", seg("r", "prac", R_.prac, [[3, "FP1–FP3"], [1, "One"], [0, "None"]]))}
        ${row("Qualifying", "", seg("r", "qfmt", R_.qfmt, [["ko", "Q1 · Q2 · Q3"], ["one", "One session"]]))}
        ${row("Sprint weekends", "Real calendar: 2021 onwards", seg("r", "sprint", R_.sprint, [["real", "Real"], ["random", "6 random"], ["every", "Every round"], ["off", "Off"]]))}
        ${row("Race length", "When you drive the race yourself", seg("r", "raceLen", R_.raceLen, [[3, "3 laps"], [5, "5 laps"], [10, "10"], [.25, "25%"], [.5, "50%"], [1, "100%"]]))}
        ${row("Weather", "", seg("r", "weather", R_.weather, [["real", "Realistic"], ["dry", "Always dry"], ["wet", "Always wet"]]))}
        ${row("Tyre wear", "", seg("g", "wear", g.wear, [["off", "Off"], ["low", "Low"], ["normal", "Normal"], ["high", "High"]]))}
        ${row("Car damage", "Full: wings and endplates can break off; suspension damage and punctures make the car pull", seg("g", "damage", g.damage, [["off", "Off"], ["reduced", "Reduced"], ["full", "Full"]]))}
        ${row("Safety Car", "Cars can stop on track: the Safety Car or a Virtual Safety Car comes out", seg("g", "safetyCar", g.safetyCar, [[true, "On"], [false, "Off"]]))}
        ${row("Flashbacks", "Rewind the last few seconds after a mistake (F, or from the pause menu)", seg("g", "flashback", g.flashback, [[true, "On"], [false, "Off"]]))}</div>
      <div class="card"><h3>HUD &amp; camera</h3>
        ${row("Proximity arrows", "Red arrows when a car is alongside or behind", seg("g", "arrows", g.arrows, [[true, "On"], [false, "Off"]]))}
        ${row("Car data panel", "Tyre temps and wear, energy, damage, pit (Tab)", seg("g", "mfd", g.mfd, [[true, "On"], [false, "Off"]]))}
        ${row("Mini-map", "", seg("g", "minimap", g.minimap, [[true, "On"], [false, "Off"]]))}
        ${row("Engineer radio", "", seg("g", "radio", g.radio, [[true, "On"], [false, "Off"]]))}
        ${row("Engineer's voice", "Your engineer speaks the radio messages (uses your computer's voice)", seg("g", "voice", g.voice, [[true, "On"], [false, "Text only"]]))}
        <h3 style="margin:18px 0 6px">Controller and wheel <button class="btn sm" data-a="f1:padtest" style="margin-left:8px">🎮 Test and setup guide</button></h3>
        ${row("Steering deadzone", "How far the stick moves before the car starts to turn", seg("g", "padDead", g.padDead != null ? g.padDead : .08, [[0, "0%"], [.04, "4%"], [.08, "8%"], [.14, "14%"], [.2, "20%"]]))}
        ${row("Steering sensitivity", "Higher turns more for the same stick movement", seg("g", "padSens", g.padSens != null ? g.padSens : 1, [[.7, "70%"], [.85, "85%"], [1, "100%"], [1.2, "120%"], [1.4, "140%"]]))}
        ${row("Steering linearity", "Higher is gentler around the middle, sharper at full lock", seg("g", "padLin", g.padLin != null ? g.padLin : 1.4, [[1, "Linear"], [1.4, "Soft"], [1.8, "Softer"], [2.2, "Very soft"]]))}
        ${row("Pedals", "A steering wheel's pedals usually come through as axes", seg("g", "pedals", g.pedals || "triggers", [["triggers", "Controller triggers"], ["axes", "Wheel pedals (axes)"]]))}
        ${g.pedals === "axes" ? row("Throttle / brake axis", "If the wrong pedal works, swap these", seg("g", "thrAxis", g.thrAxis != null ? g.thrAxis : 2, [0, 1, 2, 3, 4, 5].map(i => [i, "Throttle " + i])) + seg("g", "brkAxis", g.brkAxis != null ? g.brkAxis : 3, [0, 1, 2, 3, 4, 5].map(i => [i, "Brake " + i]))) + row("Pedal direction", "", seg("g", "pedInv", g.pedInv !== false, [[true, "Pressed = -1"], [false, "Pressed = +1"]])) : ""}
        ${row("Rumble", "Kerbs, grass, lock-ups and hits through the controller", seg("g", "rumble", g.rumble !== false, [[true, "On"], [false, "Off"]]))}
        ${row("Best-lap ghost", "Race your saved best lap in practice and hot laps", seg("g", "ghost", g.ghost !== false, [[true, "On"], [false, "Off"]]))}
        ${(() => { const vs = GP.Track_voices ? GP.Track_voices() : []; if (!vs.length) return ""; const best = vs[0] && vs[0].q >= 25;
          return row("Engineer's voice: who", best ? "Voices marked Premium or Enhanced sound the most natural" : "Tip: for a much more natural voice, download a Premium or Enhanced English voice on your Mac (System Settings › Accessibility › Spoken Content › System voice › Manage Voices), then pick it here",
            `<div class="row" style="gap:6px"><select data-a2="f1:voice">${[["", "Best available"]].concat(vs.slice(0, 40).map(v => [v.name, `${v.name} (${v.lang})`])).map(([v, n]) => `<option value="${esc(v)}" ${(g.voiceName || "") === v ? "selected" : ""}>${esc(n)}</option>`).join("")}</select><button class="btn sm ghost" data-a="f1:voicetest">Test</button></div>`); })()}
        ${row("Team radio feed", "Other drivers' radio, like on the TV broadcast", seg("g", "teamRadio", g.teamRadio, [[true, "On"], [false, "Off"]]))}
        ${row("Speed in", "", seg("g", "units", g.units, [["kmh", "km/h"], ["mph", "mph"]]))}
        ${row("Starting camera", "", seg("g", "cam", g.cam, [["chase", "Chase"], ["tcam", "T-cam"], ["cockpit", "Cockpit"], ["tv", "TV cameras"]]))}
        ${row("Field of view", "", `<div class="row" style="gap:10px"><input type="range" min="-10" max="20" value="${g.fov}" data-f1set="fov" style="width:160px"><b class="num" id="fovV" style="width:40px">${g.fov > 0 ? "+" : ""}${g.fov}°</b></div>`)}
        ${row("Camera shake", "", seg("g", "shake", g.shake, [[true, "On"], [false, "Off"]]))}
        ${row("Chase camera distance", "", `<div class="row" style="gap:10px"><input type="range" min="-2" max="4" step=".5" value="${g.camDist}" data-f1set="camDist" style="width:160px"><b class="num" id="camDistV" style="width:44px">${g.camDist > 0 ? "+" : ""}${g.camDist} m</b></div>`)}
        ${row("Chase camera height", "", `<div class="row" style="gap:10px"><input type="range" min="-0.8" max="1.6" step=".2" value="${g.camH}" data-f1set="camH" style="width:160px"><b class="num" id="camHV" style="width:44px">${g.camH > 0 ? "+" : ""}${(+g.camH).toFixed(1)} m</b></div>`)}
        ${row("Sector times", "Purple: fastest of anyone · green: your best · yellow: slower", seg("g", "sectors", g.sectors, [[true, "On"], [false, "Off"]]))}
        ${row("Pit stop camera", "TV shot of your crew changing the tyres", seg("g", "pitCam", g.pitCam, [[true, "Cinematic"], [false, "Off"]]))}
        ${row("Pit lane", "Manual: drive in yourself, press L for the limiter at the line, stop in your box", seg("g", "pitMode", g.pitMode, [["auto", "Automatic"], ["manual", "Manual"]]))}
        ${row("Track limits", "All four wheels over the white line: a warning, then a 5 s penalty (deleted lap in qualifying)", seg("g", "trackLimits", g.trackLimits, [[true, "On"], [false, "Off"]]))}</div>
      <div class="card"><h3>Graphics</h3>${row("Quality", "Ultra: realistic light, shadows, reflections. High: the same, easier on the computer. Classic: the low-poly look.", seg("x", "gfx", GP.settings().gfx || "ultra", [["ultra", "Ultra"], ["high", "High"], ["classic", "Classic"]]))}
        ${row("Render scale", "Lower runs faster, higher is sharper", seg("x", "gfxScale", GP.settings().gfxScale || 1, [[.75, "75%"], [1, "100%"], [1.25, "125%"]]))}
        ${row("Shadows", "", seg("x", "shadows", GP.settings().shadows !== false, [[true, "On"], [false, "Off"]]))}
        ${row("Ambient occlusion", "Soft shadows where things meet (Ultra). Turn off if it stutters", seg("x", "ao", GP.settings().ao !== false, [[true, "On"], [false, "Off"]]))}
        ${row("Bloom", "The glow around lights and bright sky", seg("x", "bloom", GP.settings().bloom !== false, [[true, "On"], [false, "Off"]]))}
        ${row("Motion blur", "Speed blur at the edges of the screen", seg("x", "blur", GP.settings().blur !== false, [[true, "On"], [false, "Off"]]))}
        <div class="dim" style="font-size:12px;margin-top:6px">Hills: 32 circuits have their real heights, from F1 timing data. Car setup: in a session, Esc › 🔧 Car setup.</div></div>
      <div class="card"><h3>Controls</h3><div class="keys-ref">
        <div><kbd>W</kbd><kbd>S</kbd> throttle / brake</div><div><kbd>A</kbd><kbd>D</kbd> steer</div><div><kbd>E</kbd> Straight Line Mode</div><div><kbd>Shift</kbd> Overtake</div><div><kbd>P</kbd> box this lap · <kbd>T</kbd> pit tyre</div><div><kbd>B</kbd> look back</div><div><kbd>Tab</kbd> car data pages</div><div><kbd>L</kbd> pit limiter</div><div><kbd>Esc</kbd> pause · restart · retire</div><div><kbd>C</kbd> camera · <kbd>R</kbd> reset · <kbd>M</kbd> mute</div><div><kbd>F</kbd> flashback</div><div><kbd>Q</kbd> radio: ask your engineer (then 1–8)</div><div>Hold <kbd>S</kbd> when stopped: reverse</div>
        <div class="dim">Controller: stick steers, triggers throttle/brake, A start, Y aero, LB Overtake, X box, RB camera, L3 look back, D-pad car data.</div></div></div>
    </div>`;
  };
  GP.on("f1:set", el => {
    const st = S(), s = el.dataset.s, k = el.dataset.k; let v = el.dataset.v;
    v = v === "true" ? true : v === "false" ? false : v !== "" && !isNaN(+v) ? +v : v;
    if (s === "g") { const set = GP.settings(); set.f1 = Object.assign({}, set.f1 || {}, { [k]: v }); GP.saveSettings(); }
    else if (s === "x") { GP.settings()[k] = v; GP.saveSettings(); }
    else { st.rules = Object.assign({}, st.rules || {}, { [k]: v }); const w = st.weekend; if (w && w.list && !w.grid && !w.sgrid && !w.i) delete w.list; save(); }
    render();
  });
  document.addEventListener("input", e => {
    const k = e.target.dataset && e.target.dataset.f1set; if (!k) return; const st = S(); if (!st) return;
    if (k === "ai") { st.ai = +e.target.value; const el = document.getElementById("aiLvl"); if (el) el.textContent = st.ai; save(); }
    if (k === "camDist" || k === "camH") { const set = GP.settings(); set.f1 = Object.assign({}, set.f1 || {}, { [k]: +e.target.value }); GP.saveSettings(); const el = document.getElementById(k + "V"); if (el) el.textContent = (+e.target.value > 0 ? "+" : "") + (+e.target.value).toFixed(1) + " m"; }
    if (k === "fov") { const set = GP.settings(); set.f1 = Object.assign({}, set.f1 || {}, { fov: +e.target.value }); GP.saveSettings(); const el = document.getElementById("fovV"); if (el) el.textContent = (+e.target.value > 0 ? "+" : "") + e.target.value + "°"; }
  });
  function showSprint(st, i) {
    const r = st.cal[i], sp = r.sprint; if (!sp) return;
    GP.modal(`<div class="row"><h2>⚡ ${esc(r.gp)} Sprint</h2><div class="grow"></div><button class="btn sm" data-a="gp:close">Close</button></div><div class="muted" style="margin:4px 0 10px">${Math.ceil(r.laps / 3)} laps · points for the top eight</div>
      <table>${sp.order.map(x => `<tr class="${isMine(st, x.d, x.t) ? "me" : ""}"><td class="pos">${x.dnf ? "—" : x.pos}</td><td>${chip(team(st, x.t))} <b>${esc(dname(st, x.d))}</b></td><td class="dim">${esc(tname(st, x.t))}</td><td class="r num muted">${x.dnf ? "DNF" : x.pos === 1 ? "Winner" : x.down ? `+${x.down} lap${x.down > 1 ? "s" : ""}` : "+" + x.gap.toFixed(1) + "s"}</td><td class="r num"><b>${x.pts ? "+" + x.pts : ""}</b></td></tr>`).join("")}</table>`, "wide");
  }
  // after any race or sprint is finished (quick sim, driven or watched)
  function afterRace(st, R, rnd) {
    GP.autosave(true);
    if (R.sprint) { page = "race"; render(); showSprint(st, rnd); }
    else { page = "home"; render(); showResult(st, rnd); }
  }
  const tyreDot = k => `<span class="tyre" style="--t:${TY[k].c};display:inline-grid;place-items:center;width:16px;height:16px;border-radius:50%;border:3px solid ${TY[k].c};font-size:8px;font-weight:900">${k}</span>`;
  const fmtLap = t => { const m = Math.floor(t / 60), s = t - m * 60; return m + ":" + (s < 10 ? "0" : "") + s.toFixed(3); };
  function myCars(st) { return st.mode === "team" ? team(st, st.me.team).d.slice() : [st.me.driver]; }
  GP.on("f1:setup", el => { const st = S(); st.weekend.setup[el.dataset.d] = el.dataset.k; render(); });
  GP.on("f1:tyre", el => { const st = S(); st.weekend.tyres[el.dataset.d] = el.dataset.k; render(); });
  GP.on("f1:drive", el => {
    const st = S(), w = st.weekend, id = el.dataset.d, r = st.cal[st.round], t = teamOf(st, id) || team(st, st.me.team);
    const R = makeRace(st, st.round, { setup: w.setup });
    GP.Track.drive({ circuit: r.c, lenKm: r.len, car: t.car, col: t.col, look: carLook(st, t), driverName: dname(st, id), title: `${r.gp} GP qualifying`, wet: rainingAt(R, 0), max: 3, diff: st.diff,
      onDone: res => {
        if (!res || !res.best) { if (res) GP.toast("No timed lap, so the sim will do your qualifying"); return; }
        (w.drove = w.drove || {})[id] = res.ratio; save(); render();
        const d = driveDelta(R, res.ratio);
        GP.toast(`Best lap ${(res.ratio * 100).toFixed(1)}% of perfect: ${d < 0 ? "about " + (-d).toFixed(2) + "s quicker" : d > 0 ? "about " + d.toFixed(2) + "s slower" : "your usual pace"}`);
      } });
  });
  GP.on("f1:quali", () => {
    const st = S(), w = st.weekend;
    const R = makeRace(st, st.round, { setup: w.setup });
    w.grid = qualify(st, R, w.drove).map(g => ({ d: g.d, t: g.t, pos: g.pos, time: g.time, gap: g.gap, drove: g.drove }));
    w.stage = "quali"; save(); render();
    const p = w.grid[0]; GP.toast(`Pole: ${dname(st, p.d)}`);
  });
  function prepRace(st, sprint) {
    const w = wk(st), R = makeRace(st, st.round, { setup: w.setup });
    if (sprint) { R.sprint = true; R.r = Object.assign({}, R.r, { laps: Math.ceil(R.r.laps / 3) }); }
    R.grid = sprint ? w.sgrid : w.grid;
    R.poleD = R.grid[0].d;
    R.cars.forEach(c => { if (w.tyres[c.d]) c.startTyre = w.tyres[c.d]; else if (c.mine) c.startTyre = "M"; if (w.setup[c.d] === "r") c.cons += 3; });
    return R;
  }
  GP.on("f1:quick", el => {
    const st = S(), R = prepRace(st, el && el.dataset.k === "sprint"), grid = R.grid;
    startRace(st, R, grid);
    // your car(s) still need stops in a quick sim: let the AI plan them
    R.cars.forEach(c => c.mine = false);
    while (!simLap(st, R));
    R.cars.forEach(c => c.mine = isMine(st, c.d, c.t));
    const rnd = st.round; finishRace(st, R); afterRace(st, R, rnd);
  });
  // ----- drive the race yourself -----
  let racePick = { laps: null, d: null, sprint: false };
  function openRacePick() {
    const st = S(), mine = myCars(st), r0 = st.cal[st.round], r = racePick.sprint ? Object.assign({}, r0, { laps: Math.ceil(r0.laps / 3) }) : r0, w = wk(st), grid = racePick.sprint ? w.sgrid : w.grid;
    if (!racePick.d || !mine.includes(racePick.d)) racePick.d = mine[0];
    if (racePick.laps == null) racePick.laps = rules(st).raceLen;
    const lapsOf = v => v < 1.5 ? Math.max(2, Math.round(r.laps * v)) : Math.min(v, r.laps);
    GP.modal(`<div class="row"><h2>🎮 Drive the ${esc(r.gp)} ${racePick.sprint ? "Sprint" : "GP"}</h2><div class="grow"></div><button class="btn sm" data-a="gp:close">Cancel</button></div>
      <div class="muted" style="margin-bottom:14px">You race the whole field wheel to wheel in 3D, with 2026 rules: Straight Line Mode in the blue zones, Overtake Mode when you're within a second at the line, a battery to manage, tyre wear and pit stops. The race is shortened so it's playable; gaps are scaled up for the full ${r.laps}-lap result.</div>
      ${mine.length > 1 ? `<h3>Who are you driving?</h3><div class="row wrap" style="margin-bottom:14px">${mine.map(id => `<button class="btn sm ${racePick.d === id ? "pri" : ""}" data-a="f1:racedrv" data-d="${id}">${esc(dname(st, id))} · P${grid.find(g => g.d === id).pos}</button>`).join("")}</div><div class="dim" style="font-size:12.5px;margin:-6px 0 14px">Your other car is driven by the sim.</div>` : ""}
      <h3>Race length</h3><div class="row wrap" style="margin-bottom:16px">${[[3, "3 laps"], [5, "5 laps"], [10, "10 laps"], [.25, "25%"], [.5, "50%"], [1, "Full distance"]].map(([n, l]) => `<button class="btn sm ${racePick.laps === n ? "pri" : ""}" data-a="f1:racelaps" data-k="${n}">${l} <span class="dim">${lapsOf(n)} laps</span></button>`).join("")}</div>
      <button class="btn pri" data-a="f1:racego">Start on the grid ›</button><button class="btn" data-a="f1:racetv" title="The game drives your car; you watch it like a TV broadcast, with commentary">📺 Watch on TV</button>`);
  }
  GP.on("f1:racepick", el => { racePick.sprint = !!(el && el.dataset.k === "sprint"); openRacePick(); });
  GP.on("f1:racedrv", el => { racePick.d = el.dataset.d; openRacePick(); });
  GP.on("f1:racelaps", el => { racePick.laps = +el.dataset.k; openRacePick(); });
  GP.on("f1:racetv", () => { racePick.tv = true; const b = document.querySelector('[data-a="f1:racego"]'); if (b) b.click(); });
  GP.on("f1:racego", () => {
    const tvOn = !!racePick.tv; racePick.tv = false;
    const st = S(), w = wk(st), R = prepRace(st, racePick.sprint), r = R.r, me = racePick.d;
    const lapsN = racePick.laps < 1.5 ? Math.max(2, Math.round(r.laps * racePick.laps)) : Math.min(racePick.laps, r.laps);
    const grid = R.grid.map(g => {
      const c = R.cars.find(x => x.d === g.d), t = team(st, g.t), d = st.drv[g.d] || {};
      c.mine = g.d === me; const lap = pace(R, c, rainingAt(R, 0), false) + (R.setup[c.d] === "r" ? -.05 : R.setup[c.d] === "q" ? .05 : 0) + U.gauss() * .12;
      const tyre = w.tyres[g.d] || (g.pos <= 10 ? "M" : U.pick(["M", "H", "S"]));
      return { d: g.d, ab: d.ab || dname(st, g.d).slice(0, 3).toUpperCase(), name: dname(st, g.d), col: t.col, car: t.car, pace: lap, tyre, ti: st.teams.indexOf(t), num: d.num, look: carLook(st, t), mine: g.d === me };
    });
    const t = teamOf(st, me) || team(st, st.me.team);
    GP.close();
    GP.Track.drive({ mode: "race", engine: t.eng, circuit: r.c, lenKm: r.len, car: t.car, col: t.col, num: (st.drv[me] || {}).num, pat: st.teams.indexOf(t), look: carLook(st, t), boxI: st.teams.indexOf(t), driverName: dname(st, me), title: `${r.gp} ${R.sprint ? "Sprint" : "Grand Prix"}`, wet: rainingAt(R, 0), weather: R.rain && R.rain.from > 0 ? "dyn" : undefined, formation: !R.sprint, diff: st.diff,
      laps: lapsN, fullLaps: r.laps, broadcast: tvOn, tyre: R.sprint ? (w.tyres[me] || "M") : (w.tyres[me] || "M"), grid, neutral: neutralOf(st),
      onDone: res => { if (res) applyDrivenRace(st, R, res); } });
  });
  function applyDrivenRace(st, R, res) {
    startRace(st, R, R.grid);
    // gaps from a short race are stretched a bit (not fully: you'd all be laps apart)
    const L = R.r.laps, scale = Math.min(4, L / res.laps), lead = res.order[0].fin;
    const fastest = res.order.reduce((a, x) => x.best && x.best < a.best ? x : a, { best: 1e9 });
    R.order = res.order.map(x => {
      const c = R.cars.find(q => q.d === x.d);
      c.stops = x.stops || 0;
      if (x.out) { c.out = x.out; c.outLap = Math.max(1, Math.round(L * (x.frac || 0))); c.laps = c.outLap; c.time = 1e7; return c; } // you retired
      c.laps = L; c.time = L * R.ref + (x.fin - lead) * scale; c.out = null; return c;
    });
    if (fastest.d) R.fl = { d: fastest.d, t: R.ref - .4 };
    const rnd = st.round; finishRace(st, R); afterRace(st, R, rnd);
    const mine = res.order.findIndex(x => x.mine) + 1;
    GP.toast(res.order.find(x => x.mine).out ? "You retired from the race" : mine === 1 ? "🏆 You won it yourself!" : mine <= 3 ? `🍾 P${mine}: a podium!` : `You finished P${mine}`);
  }
  // ----- live race -----
  let live = null;
  GP.on("f1:live", el => {
    const st = S(), R = prepRace(st, el && el.dataset.k === "sprint");
    startRace(st, R, R.grid);
    live = { R, speed: 1, paused: false, timer: null, done: false, t0: performance.now(), dur: 1, frac: 0 };
    R.order.forEach(c => { c.pt = c.time; });
    const m = GP.modal(`<div id="lv"></div>`, "wide"); m.dataset.lock = "1";
    drawLive(); tickLive(); animMap();
  });
  function tickLive() {
    clearTimeout(live.timer);
    if (live.done || live.paused) return;
    const dur = [1100, 450, 120, 25][live.speed];
    live.t0 = performance.now(); live.dur = dur;
    live.timer = setTimeout(() => {
      const st = S(); if (!st || !live) return;
      live.R.order.forEach(c => { c.pt = c.time; });
      live.t0 = performance.now();
      const fin = simLap(st, live.R);
      if (fin) { live.done = true; live.out = finishRace(st, live.R); GP.autosave(true); }
      drawLive(); tickLive();
    }, dur);
  }
  document.addEventListener("gp:redraw", () => { if (live && live.dirty) { live.dirty = 0; drawLive(); } });
  function drawLive() {
    if (live && GP.busy) { live.dirty = 1; return; }
    const st = S(), R = live.R, el = document.getElementById("lv"); if (!el) return;
    const lead = R.order.find(c => !c.out), wet = rainingAt(R, R.lap);
    const rows = R.order.map((c, i) => {
      const t = team(st, c.t), gap = c.out ? c.out : i === 0 ? `Lap ${R.lap}` : "+" + (c.time - lead.time).toFixed(1);
      return `<tr class="${c.mine ? "me" : ""}" style="${c.out ? "opacity:.45" : ""}"><td class="pos">${c.out ? "—" : i + 1}</td><td>${chip(t)} <b>${esc(dname(st, c.d))}</b></td><td class="num muted r">${gap}</td>
        <td class="c"><span class="tyre" style="--t:${TY[c.tyre].c}">${c.tyre}</span></td><td class="num dim r">${Math.round(c.wear)}%</td><td class="num dim r">${c.stops}</td><td class="num dim r">${c.last ? fmtLap(c.last) : ""}</td></tr>`;
    }).join("");
    const mine = R.order.filter(c => c.mine);
    const ctrl = live.done ? "" : mine.map(c => `<div class="card" style="padding:12px"><div class="row"><b>${esc(dname(st, c.d))}</b><span class="dim">P${R.order.indexOf(c) + 1}</span><div class="grow"></div>${c.out ? `<span class="bad">Out</span>` : `<span class="tyre" style="--t:${TY[c.tyre].c}">${c.tyre}</span> <span class="dim">${Math.round(c.wear)}% worn</span>`}</div>
      ${c.out ? "" : `<div class="row" style="margin-top:8px">${[["p", "Push"], ["n", "Normal"], ["s", "Save tyres"]].map(([k, n]) => `<button class="btn sm ${c.mode === k ? "pri" : ""}" data-a="f1:mode" data-d="${c.d}" data-k="${k}">${n}</button>`).join("")}</div>
      <div class="row" style="margin-top:8px"><span class="dim">Strategy:</span><button class="btn sm ${c.manual ? "" : "pri"}" data-a="f1:strat" data-d="${c.d}" data-k="auto">Team calls it</button><button class="btn sm ${c.manual ? "pri" : ""}" data-a="f1:strat" data-d="${c.d}" data-k="man">I'll call it</button></div>
      <div class="row" style="margin-top:8px"><span class="dim">Box now:</span>${["S", "M", "H", "I"].map(k => `<button class="btn sm ${c.boxReq === k ? "pri" : ""}" data-a="f1:box" data-d="${c.d}" data-k="${k}">${TY[k].n}</button>`).join("")}</div>`}</div>`).join("");
    el.innerHTML = `<div class="row"><h2>${esc(R.r.gp)} GP</h2><span class="tag">Lap ${Math.min(R.lap, R.r.laps)}/${R.r.laps}</span>${R.sc > 0 ? `<span class="badge">SAFETY CAR</span>` : ""}${wet ? `<span class="tag">🌧 Wet</span>` : ""}<div class="grow"></div>
      ${live.done ? `<button class="btn pri" data-a="f1:livedone">See results ›</button>` : `${["1×", "4×", "16×", "Max"].map((s, i) => `<button class="btn sm ${live.speed === i ? "pri" : ""}" data-a="f1:speed" data-s="${i}">${s}</button>`).join("")}
      <button class="btn sm" data-a="f1:pause">${live.paused ? "▶ Resume" : "❚❚ Pause"}</button>`}</div>
      <div class="grid2" style="grid-template-columns:1.35fr 1fr;margin-top:12px"><div class="col" style="gap:10px"><div class="card" style="padding:6px"><canvas id="lvmap" style="width:100%;height:250px;display:block"></canvas></div><div class="card" style="padding:8px"><table class="tower"><tr><th></th><th>Driver</th><th class="r">Gap</th><th class="c">Tyre</th><th class="r">Wear</th><th class="r">Pits</th><th class="r">Last</th></tr>${rows}</table></div></div>
      <div class="col">${ctrl}<div class="card"><h3>Race feed</h3><div class="feed">${R.log.slice().reverse().slice(0, 30).map(x => `<div style="${x.mine ? "border-left:3px solid var(--acc)" : x.big ? "border-left:3px solid var(--warn)" : ""}"><span class="dim">L${x.lap}</span> ${esc(x.txt)}</div>`).join("")}</div></div></div></div>`;
  }
  GP.on("f1:speed", el => { live.speed = +el.dataset.s; drawLive(); tickLive(); });
  GP.on("f1:pause", () => { live.paused = !live.paused; drawLive(); tickLive(); });
  GP.on("f1:mode", el => { const c = live.R.cars.find(x => x.d === el.dataset.d); c.mode = el.dataset.k; drawLive(); });
  GP.on("f1:strat", el => { const c = live.R.cars.find(x => x.d === el.dataset.d); c.manual = el.dataset.k === "man"; drawLive(); });
  GP.on("f1:box", el => { const c = live.R.cars.find(x => x.d === el.dataset.d); c.boxReq = c.boxReq === el.dataset.k ? null : el.dataset.k; drawLive(); });
  // the map: each car's place on track, moving smoothly between the lap-by-lap updates
  function animMap() {
    if (!live) return;
    const st = S(), R = live.R, cv = document.getElementById("lvmap");
    if (cv && st) {
      const tr = GP.Track.get(R.r.c, R.r.len), lead = R.order.find(c => !c.out);
      const k = live.paused ? live.frac : U.clamp((performance.now() - live.t0) / live.dur, 0, 1); live.frac = k;
      const tau = lead ? lead.pt + (lead.time - lead.pt) * k : 0;
      const cars = R.order.filter(c => !c.out).map((c, i) => {
        let f;
        if (R.lap === 0) f = -i * .0035;
        else { const lapT = c.time - c.pt || 1; f = U.clamp((tau - c.pt) / lapT, -.999, 1); }
        if (live.done) f = 1 - i * .002;
        const t = team(st, c.t);
        return { f, col: t ? t.col : "#888", mine: c.mine, lead: i === 0, label: (i === 0 ? "P1 " : "P" + (i + 1) + " ") + (st.drv[c.d] ? st.drv[c.d].ab || dname(st, c.d) : "") };
      });
      GP.Track.drawMap(cv, tr, cars, { wet: rainingAt(R, R.lap) });
    }
    live.raf = requestAnimationFrame(animMap);
  }
  GP.on("f1:livedone", () => { cancelAnimationFrame(live.raf); clearTimeout(live.timer); const st = S(), R = live.R, rnd = R.sprint ? st.round : st.round - 1; live = null; GP.close(); afterRace(st, R, rnd); });

  // ----- your team / your career -----
  PAGES.me = st => st.mode === "team" ? teamPage(st) : careerPage(st);
  function carBars(car) { return [["aero", "Aero"], ["power", "Power unit"], ["chassis", "Chassis"], ["rel", "Reliability"]].map(([k, n]) => `<div class="row" style="margin:6px 0"><span style="width:110px" class="muted">${n}</span><div class="grow">${U.bar(car[k] - 50, 50)}</div><b class="num" style="width:34px;text-align:right">${Math.round(car[k])}</b></div>`).join(""); }
  function teamPage(st) {
    const t = team(st, st.me.team), ranks = ["aero", "power", "chassis"].map(a => st.teams.slice().sort((x, y) => y.car[a] - x.car[a]).indexOf(t) + 1);
    return `<div class="page-h"><h1>${chip(t)} ${esc(t.n)}</h1><div class="grow"></div><div class="kpi" style="text-align:right"><b>${U.money(t.budget)}</b><span>Budget</span></div></div>
    <div class="grid2"><div class="card"><h3>Your car</h3>${carBars(t.car)}<div class="dim" style="font-size:12.5px;margin-top:8px">Rank on the grid: aero ${U.ord(ranks[0])}, power ${U.ord(ranks[1])}, chassis ${U.ord(ranks[2])}</div></div>
      <div class="card"><h3>Development</h3><div class="muted" style="margin-bottom:10px">Upgrades arrive a few races after you pay. Bigger packages cost more per point.</div>
        ${["aero", "power", "chassis", "rel"].map(a => `<div class="row" style="margin:6px 0"><span style="width:90px;text-transform:capitalize" class="muted">${a === "rel" ? "Reliability" : a}</span>${[["s", 5, "Small"], ["m", 12, "Medium"], ["l", 25, "Big"]].map(([k, c, n]) => `<button class="btn sm" data-a="f1:dev" data-area="${a}" data-k="${k}" ${t.budget < c ? "disabled" : ""}>${n} ${U.money(c)}</button>`).join("")}</div>`).join("")}
        ${t.dev.length ? `<div style="margin-top:10px">${t.dev.map(p => `<div class="tag" style="margin:3px 4px 0 0">🔧 ${p.area} +${p.gain.toFixed(1)} · ${p.eta} race${p.eta > 1 ? "s" : ""}</div>`).join("")}</div>` : ""}</div></div>
    <div class="grid2" style="margin-top:14px"><div class="card"><h3>Drivers</h3><table>${t.d.map(id => { const d = st.drv[id]; return `<tr><td>${dface(st, id, 30)} ${U.flag(d.nat)} <b>${esc(d.n)}</b> <span class="dim">${d.age}</span></td><td>${U.ovr(d.sk)}</td>${attrCells(d)}<td class="muted">${U.money(d.con.sal)}/yr · to ${d.con.until}</td><td class="r"><button class="btn sm ghost" data-a="f1:release" data-d="${id}">Release</button></td></tr>`; }).join("")}</table>
      ${t.d.length < 2 ? `<div class="warn" style="margin-top:8px">You need two drivers. Sign one in the Driver market.</div>` : ""}</div>
      <div class="card"><h3>Sponsor</h3>${st.sponsor ? `<b>${esc(st.sponsor.n)}</b><div class="muted">${U.money(st.sponsor.perRace)} per race${st.sponsor.target ? ` · ${U.money(st.sponsor.bonus)} bonus for finishing ${U.ord(st.sponsor.target)} or better` : ""}</div>` : `<button class="btn pri" data-a="f1:sponsor">Pick a sponsor</button>`}</div></div>`;
  }
  GP.on("f1:dev", el => {
    const st = S(), t = team(st, st.me.team), k = el.dataset.k, a = el.dataset.area;
    const cost = { s: 5, m: 12, l: 25 }[k], base = { s: 1, m: 2.2, l: 4.2 }[k];
    if (t.budget < cost) return;
    const headroom = (99 - t.car[a]) / 40;
    t.budget -= cost; t.spent += cost;
    t.dev.push({ area: a, gain: Math.max(.2, base * U.clamp(headroom, .25, 1.2) * U.rnd(.7, 1.25)), eta: { s: 1, m: 2, l: 3 }[k] });
    save(); render(); GP.toast(`Paid ${U.money(cost)} for a ${a === "rel" ? "reliability" : a} upgrade`);
  });
  GP.on("f1:release", el => {
    const st = S(), t = team(st, st.me.team), d = st.drv[el.dataset.d];
    if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = `Pay ${U.money(d.con.sal)} & release?`; el.classList.add("pri"); return; }
    t.budget -= d.con.sal; t.d = t.d.filter(x => x !== d.id); d.con = null; (st.freeAgents = st.freeAgents || []).push(d.id);
    news(st, `🚪 You released ${d.n}.`); save(); render();
  });
  GP.on("f1:sponsor", () => {
    const st = S(), t = team(st, st.me.team), pos = st.teams.slice().sort((a, b) => carScore(b.car, "x") - carScore(a.car, "x")).indexOf(t) + 1;
    const names = ["Apex Energy", "Nimbus Cloud", "Volt Cola", "Helix Bank", "Zephyr Air", "Orbit Telecom", "Kairo Watches", "Lumen Crypto", "Stride Sportswear", "Quantum Tyres"];
    st.sponsorOffers = st.sponsorOffers || U.shuffle(names.slice()).slice(0, 3).map((n, i) => {
      const tgt = i === 0 ? 0 : Math.max(1, pos - i); const per = Math.round((2.5 - i * .6 + (12 - pos) * .12) * 10) / 10;
      return { n, perRace: Math.max(.8, per), target: tgt, bonus: tgt ? Math.round((10 + i * 12 + (12 - tgt) * 1.5)) : 0 };
    });
    GP.modal(`<h2>Pick a sponsor for ${st.year}</h2><p class="muted">Safe money, or a smaller deal with a big bonus if you hit a target.</p><div class="grid3" style="margin-top:12px">${st.sponsorOffers.map((o, i) => `<button class="opt" data-a="f1:sponsorpick" data-i="${i}"><b>${esc(o.n)}</b><span>${U.money(o.perRace)} per race</span><span>${o.target ? `+ ${U.money(o.bonus)} if you finish ${U.ord(o.target)} or better` : "No targets"}</span></button>`).join("")}</div>`);
  });
  GP.on("f1:sponsorpick", el => { const st = S(); st.sponsor = st.sponsorOffers[+el.dataset.i]; st.sponsorOffers = null; st.needSponsor = false; news(st, `🤝 New sponsor: ${st.sponsor.n}.`); GP.close(); save(); render(); });
  function careerPage(st) {
    const d = st.drv[st.me.driver], t = teamOf(st, d.id), mate = t && t.d.find(x => x !== d.id);
    const h2h = mateH2H(st, d.id, mate);
    return `<div class="page-h">${dface(st, st.me.driver, 58)}<h1>${U.flag(d.nat)} ${esc(d.n)}</h1><span class="tag">#${esc(d.num || "—")}</span><div class="grow"></div><button class="btn sm ghost" data-a="f1:retire">Retire…</button></div>
    <div class="grid3" style="margin-bottom:14px"><div class="card"><h3>Your ratings</h3><div class="row" style="margin-bottom:10px">${U.ovr(d.sk)}<b style="font-size:13px">OVR</b><span class="dim" style="font-size:12px">· potential ${Math.round(d.pot)} · wet ${d.wet}</span></div>${attrCard(d)}</div>
      <div class="card"><h3>Team</h3>${t ? `${chip(t)} <b>${esc(t.n)}</b><div class="muted">Contract to ${d.con.until} · ${U.money(d.con.sal)}/yr</div>` : "—"}</div>
      <div class="card"><h3>Vs teammate (this year)</h3>${mate ? `<b>${h2h.q[0]}–${h2h.q[1]}</b> qualifying · <b>${h2h.r[0]}–${h2h.r[1]}</b> races<div class="muted">vs ${esc(dname(st, mate))}</div>` : "—"}</div></div>
    <div class="grid2"><div class="card"><h3>Career</h3><div class="row wrap" style="gap:22px">${[["Starts", d.st.st], ["Wins", d.st.w], ["Podiums", d.st.pod], ["Poles", d.st.pole], ["Points", d.st.pts], ["Titles", d.st.t]].map(([n, v]) => `<div class="kpi"><b>${v}</b><span>${n}</span></div>`).join("")}</div></div>
      <div class="card"><h3>Offers for next season</h3><button class="btn sm" data-a="f1:go" data-id="contract" style="float:right;margin-top:-30px">📝 Contracts ›</button>${st.moveTo ? `<b>Signed:</b> ${esc(tname(st, st.moveTo.team))} from ${st.year + 1}` : st.offers.length ? st.offers.map((o, i) => { const ot = team(st, o.team); return `<div class="row" style="margin:6px 0">${chip(ot)} <b class="grow">${esc(ot.n)}</b><span class="muted">${o.years} yr · ${U.money(o.sal)}/yr</span><button class="btn sm pri" data-a="f1:sign" data-i="${i}">Sign</button></div>`; }).join("") : `<div class="muted">Offers come in around two-thirds of the way through the season.</div>`}</div></div>`;
  }
  function mateH2H(st, me, mate) {
    const h = { q: [0, 0], r: [0, 0] }; if (!mate) return h;
    st.cal.forEach(r => { if (!r.res) return; const a = r.res.order.find(x => x.d === me), b = r.res.order.find(x => x.d === mate); if (!a || !b) return;
      if (a.grid < b.grid) h.q[0]++; else h.q[1]++; if (!a.dnf && (b.dnf || a.pos < b.pos)) h.r[0]++; else if (!b.dnf) h.r[1]++; });
    return h;
  }
  GP.on("f1:sign", el => { const st = S(), o = st.offers[+el.dataset.i]; if (!o) return; GP.close(); if (o.status) signOffer(st, o); else { st.moveTo = o; st.offers = []; news(st, `✍️ You've agreed to join ${tname(st, o.team)} next season.`); } save(); render(); });
  // ---------- team HQ and your house (walk around: hq.js) ----------
  function hqTeam(st) { return st.mode === "team" ? team(st, st.me.team) : teamOf(st, st.me.driver) || team(st, st.me.team); }
  function openHQ(place) {
    const st = S(); if (!st) return; const t = hqTeam(st); if (!t) { GP.toast("You need a team first"); return; }
    const L = carLook(st, t), me = st.drv[st.me.driver], won = st.cal.filter(r => r.res && r.res.order[0] && r.res.order[0].t === t.id).length;
    const titles = (st.history || []).filter(h => h.cons === t.id || h.consId === t.id || (h.cons && h.cons.t === t.id)).length;
    let prof = null; try { prof = GP.Profile && GP.Profile.get(); } catch (e) { }
    GP.HQ.open({ place, mode: st.mode, team: { name: tname(st, t.id), col: L.col || t.col, acc: L.accent || "#16181d" }, car: Object.assign({}, L, { num: me && me.num }),
      me: { shirt: L.col || t.col, helmet: prof && prof.helmet && prof.helmet.c1 }, trophies: me ? { wins: me.st.w, pods: me.st.pod, titles: me.st.t } : {}, teamTrophies: won + titles * 3,
      house: (st.me.house || []).slice(), wins: me ? st.cal.filter(r => r.res && r.res.order[0] && r.res.order[0].d === me.id).map(r => r.gp + " GP " + st.year) : [],
      onAct: hqAct, onClose: () => render() });
  }
  GP.on("f1:hq", () => openHQ("hq"));
  GP.on("f1:home3d", () => openHQ("home"));
  const hqBtn = (a, label, extra = "") => `<button class="btn ${extra}" data-a="${a}">${label}</button>`;
  function hqAct(id) {
    const st = S(); if (!st) return; const t = hqTeam(st), me = st.drv[st.me.driver], sd = standings(st), L = st.cal.length, r = st.cal[st.round];
    const D = (h) => GP.HQ.dialog(h + `<div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px">${hqBtn("hq:dclose", "Done", "pri")}</div>`);
    if (id === "exit") { GP.HQ.close(); return; }
    if (id === "home") { openHQ("home"); return; }
    if (id === "door" || id === "drive") { openHQ("hq"); return; }
    if (id === "car") { const rank = teamRank(st, t) + 1; D(`<h3>The ${esc(tname(st, t.id))} car</h3><p class="muted">${rank === 1 ? "The quickest car on the grid." : `The ${rank}${["st", "nd", "rd"][rank - 1] || "th"} quickest car on the grid.`}</p><div class="ct-terms"><span>Aero <b>${Math.round(t.car.aero)}</b></span><span>Power <b>${Math.round(t.car.power)}</b></span><span>Chassis <b>${Math.round(t.car.chassis)}</b></span></div>`); return; }
    if (id === "trophies") { const wins = st.cal.filter(x => x.res && x.res.order[0] && x.res.order[0].t === t.id).length, tp = sd.ts.findIndex(x => x.id === t.id) + 1; D(`<h3>Trophy cabinet</h3><p>${wins ? `${wins} win${wins > 1 ? "s" : ""} this season.` : "No wins yet this season."} ${tp ? `P${tp} in the constructors' championship.` : ""}</p>`); return; }
    if (id === "tv") { D(`<h3>The season so far</h3>${sd.ds.slice(0, 6).map((x, i) => `<div class="row" style="gap:8px"><b style="width:22px">${i + 1}</b><span class="grow">${esc(dname(st, x.id))}</span><span class="num">${x.pts} pts</span></div>`).join("")}${me ? `<p class="muted" style="margin-top:8px">You: P${sd.ds.findIndex(x => x.id === me.id) + 1}</p>` : ""}`); return; }
    if (id === "shelf") { D(me ? `<h3>Your trophies</h3><div class="ct-terms"><span><b>${me.st.st}</b> starts</span><span><b>${me.st.w}</b> wins</span><span><b>${me.st.pod}</b> podiums</span><span><b>${me.st.pole}</b> poles</span><span><b>${me.st.t}</b> titles</span></div>` : `<h3>Trophy shelf</h3><p class="muted">Your team's trophies live at the HQ.</p>`); return; }
    if (id === "bed") { st.me.rested = st.round; save(); D(`<h3>Early night</h3><p>You sleep well. Fresh for ${r ? esc(r.gp) + " GP" : "next season"}.</p>`); return; }
    if (id === "sim") {
      if (!r) { D(`<h3>Simulator</h3><p class="muted">The season's over. Come back when the new calendar's out.</p>`); return; }
      GP.HQ.dialog(`<h3>Simulator: ${esc(r.gp)} GP</h3><p>Do some laps of ${esc(r.gp)} on the sim. ${st.simPrep === st.round ? "You've already prepared for this one." : "You'll start the weekend knowing the track better."}</p><div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px">${hqBtn("hq:dclose", "Not now", "ghost")}${hqBtn("f1:hqsim", "🎮 Get in the sim", "pri")}</div>`); return; }
    if (id === "office") { GP.HQ.close(true); page = st.mode === "team" ? "drivers" : "contract"; GP.close(); render(); return; }
    if (id === "factory") {
      if (st.mode === "team") { GP.HQ.close(true); page = "me"; GP.close(); render(); return; }
      if (st.me.fb === st.round) { D(`<h3>Factory</h3><p class="muted">The engineers are working on what you told them. Come back after the next race.</p>`); return; }
      GP.HQ.dialog(`<h3>Talk to the engineers</h3><p>What does the car need most?</p><div class="row wrap" style="gap:8px;margin-top:10px">${[["aero", "More downforce in the corners"], ["power", "More speed on the straights"], ["chassis", "A better balance over the bumps"]].map(([k, n]) => hqBtn(`f1:hqfb" data-k="${k}`, n)).join("")}</div>`); return; }
    if (id === "meeting") { hqMeeting(st); return; }
    if (id === "engineer") { hqEngineer(st); return; }
    if (id === "upgrades") { hqShop(st); return; }
    if (id === "gym") { if (st.me.gym === st.round) { D(`<h3>Gym</h3><p class="muted">You've trained already this week. Rest is training too.</p>`); return; } st.me.gym = st.round; const d = st.drv[st.me.driver]; if (d && Math.random() < .25) { d.awa = Math.min(99, (d.awa || 70) + 1); } save(); D(`<h3>Gym</h3><p>A good session: neck, core and reactions. You'll feel it in the long races.</p>`); return; }
  }
  // your money: career earnings so far plus this season's pay to date (salary by the race, bonuses as they come), minus what you've spent
  function wallet(st) {
    const d = st.drv[st.me.driver]; if (!d) return 0; const c = d.con || {}, s0 = st.me.st0 || { w: 0, pod: 0 }, L = st.cal.length || 1;
    const now = (c.sal || 0) * Math.min(1, st.round / L) + (d.st.w - (s0.w || 0)) * ((c.bonus && c.bonus.win) || 0) + (d.st.pod - (s0.pod || 0)) * ((c.bonus && c.bonus.pod) || 0);
    return Math.max(0, (st.me.earn || 0) + now - (st.me.spent || 0));
  }
  const HOUSE = [["tv", "Cinema-size TV", .15, "A huge screen in the living room."], ["sim", "Sim rig at home", .4, "Practise the next track without going to the HQ."], ["gym", "Home gym", .3, "Train between races (keeps you sharp)."], ["art", "Wall of wins", .05, "Framed posters of your race wins."], ["supercar", "Supercar", 1.2, "Something faster in the garage."], ["pool", "Pool and deck", 2.5, "Outside the back window."]];
  function hqEngineer(st) {
    const r = st.cal[st.round]; if (!r) { GP.HQ.dialog(`<h3>Race engineer</h3><p>"Season's done. Enjoy the break, see you at testing."</p><div class="row" style="justify-content:flex-end;margin-top:12px">${hqBtn("hq:dclose", "Cheers", "pri")}</div>`); return; }
    const R = makeRace(st, st.round, {}), tr = GP.Track.get(r.c, r.len), z = tr ? GP.Track.zonesOf(tr) : [], zones = z.reduce((n, v, i) => n + (v && !z[(i - 1 + z.length) % z.length] ? 1 : 0), 0), env = GP.Env && GP.Env.get(r.c) || {};
    const id = String(r.c), hi = /monaco|hungaroring|marina|zandvoort|imola|mexico/.test(id), lo = /monza|las-vegas|spa|baku|jeddah/.test(id);
    const t = hqTeam(st), rank = teamRank(st, t), aim = rank <= 2 ? "the podium" : rank <= 5 ? "the top six" : rank <= 8 ? "points" : "Q2 and a good fight in the race";
    GP.HQ.dialog(`<h3>Briefing: ${esc(r.gp)} GP</h3>
      <p>${tr ? `${(tr.len / 1000).toFixed(3)} km, ${r.laps} laps` : `${r.laps} laps`}${env.street ? ", a street circuit: walls everywhere and qualifying matters a lot" : ""}${env.night ? ", and it's a night race" : ""}.</p>
      <p>${zones ? `${zones} Straight Mode zone${zones > 1 ? "s" : ""}, so ${zones >= 3 ? "overtaking should be possible" : "passing will be hard: track position is king"}.` : ""} Setup: <b>${hi ? "high downforce" : lo ? "low downforce" : "balanced"}</b>.</p>
      <p>${R.rain ? `<b>Rain is forecast${R.rain.from > 0 ? ` from around lap ${R.rain.from + 1}` : ""}.</b> Have the inters ready.` : "Dry all weekend by the look of it."}</p>
      <p>Target: <b>${aim}</b>.</p>
      <div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px">${hqBtn("hq:dclose", "Got it", "ghost")}${hqBtn("f1:hqsimgo", "🎮 Do some sim laps", "pri")}</div>`);
  }
  function hqShop(st) {
    const have = new Set(st.me.house || []), cash = wallet(st);
    GP.HQ.dialog(`<h3>Upgrade your house</h3><p class="muted">You have <b>${U.money(cash)}</b> to spend (your pay so far).</p>${st.mode !== "driver" ? `<p class="muted">Upgrades are for driver careers.</p>` : HOUSE.map(([k, n, c, d]) => `<div class="row" style="gap:8px;margin:7px 0"><div class="grow"><b>${n}</b><div class="muted" style="font-size:12px">${d}</div></div>${have.has(k) ? `<span class="tag">✓ yours</span>` : `<button class="btn sm ${cash >= c ? "pri" : ""}" data-a="f1:hqbuy" data-k="${k}" ${cash >= c ? "" : "disabled"}>${U.money(c)}</button>`}</div>`).join("")}
      <div class="row" style="justify-content:flex-end;margin-top:10px">${hqBtn("hq:dclose", "Done", "ghost")}</div>`);
  }
  GP.on("f1:hqbuy", el => { const st = S(), it = HOUSE.find(h => h[0] === el.dataset.k); if (!it || wallet(st) < it[2]) return; st.me.spent = (st.me.spent || 0) + it[2]; st.me.house = (st.me.house || []).concat([it[0]]); news(st, `🏡 You bought: ${it[1]}.`); save(); GP.toast(`${it[1]}: done!`); openHQ("home"); });
  GP.on("f1:hqsimgo", () => hqAct("sim"));
  function hqMeeting(st) {
    const t = hqTeam(st), sd = standings(st), rank = teamRank(st, t), L = st.cal.length;
    if (st.mode === "team") {
      const tp = sd.ts.findIndex(x => x.id === t.id) + 1, goal = Math.max(1, rank + 1);
      GP.HQ.dialog(`<h3>Board meeting</h3><p>Budget: <b>${U.money(t.budget || 0)}</b>. You're <b>P${tp || "–"}</b> in the constructors' championship, and the board expects about <b>P${goal}</b> with this car.</p><p class="muted">${tp && tp <= goal ? "They're happy. Keep it up." : "They want to see progress. Upgrades and better results."}</p>
        <div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px">${hqBtn("hq:dclose", "Done", "ghost")}${hqBtn("f1:hqpage\" data-p=\"me", "Open the team page", "pri")}</div>`); return;
    }
    const me = st.drv[st.me.driver], mate = t.d.find(x => x !== me.id), h = mateH2H(st, me.id, mate), pos = sd.ds.findIndex(x => x.id === me.id) + 1;
    const want = rank <= 2 ? "a podium" : rank <= 5 ? "points, top six if we can" : rank <= 8 ? "points" : "get out of Q1 and beat your teammate";
    const review = h.r[0] + h.r[1] ? `You're ${h.r[0] >= h.r[1] ? "ahead of" : "behind"} ${esc(dname(st, mate))} ${Math.max(h.r[0], h.r[1])}–${Math.min(h.r[0], h.r[1])} in races and ${h.q[0]}–${h.q[1]} in qualifying.` : "No races yet. Let's see what you've got.";
    const c = me.con || {}, ending = c.until <= st.year, open = (st.offers || []).find(o => o.renewal && o.status === "open");
    const deal = st.renew ? "And we're glad you're staying with us." : !ending ? `You're with us until the end of ${c.until}.` : open ? "There's a new contract on your desk. Have a look." : st.round < Math.round(L * .4) ? "Your contract's up at the end of the year. We'll talk after the summer." : "Your contract ends this year.";
    GP.HQ.dialog(`<h3>Meeting with the team principal</h3><p>${pos ? `You're P${pos} in the championship. ` : ""}${review}</p><p>For the next race we want <b>${want}</b>.</p><p class="muted">${deal}</p>
      <div class="row wrap" style="justify-content:flex-end;gap:8px;margin-top:12px">${hqBtn("hq:dclose", "Thanks", "ghost")}${ending && !st.renew && !open && !st.moveTo && st.round >= Math.round(L * .4) ? hqBtn("f1:hqask", "Ask for a new contract", "pri") : ""}${open ? hqBtn("f1:hqpage\" data-p=\"contract", "📝 See the offer", "pri") : ""}</div>`);
  }
  GP.on("f1:hqpage", el => { GP.HQ.close(true); page = el.dataset.p || "home"; GP.close(); render(); });
  GP.on("f1:hqask", () => {
    const st = S(), t = hqTeam(st), me = st.drv[st.me.driver], mate = t.d.map(id => st.drv[id]).find(d => d.id !== me.id), val = myValue(st), want = U.clamp(.55 + (val - (mate ? mate.sk : val)) * .06, 0, 1);
    if (want > .35 || Math.random() < want) { const o = makeOffer(st, t, true, want); st.offers = st.offers || []; st.offers.push(o); news(st, `📝 ${t.n} have offered you a new contract.`); save();
      GP.HQ.dialog(`<h3>"Let's do it."</h3><p>The team principal slides a contract across the table.</p>${offerTerms(st, o)}<div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px">${hqBtn("hq:dclose", "I'll think about it", "ghost")}${hqBtn("f1:hqpage\" data-p=\"contract", "📝 Open Contracts", "pri")}</div>`); }
    else { st.me.warned = true; save(); GP.HQ.dialog(`<h3>"Not yet."</h3><p>"We need to see more from you first. Beat your teammate and we'll talk."</p><div class="row" style="justify-content:flex-end;margin-top:12px">${hqBtn("hq:dclose", "OK", "pri")}</div>`); }
  });
  GP.on("f1:hqfb", el => {
    const st = S(), t = hqTeam(st), k = el.dataset.k; st.me.fb = st.round;
    const gain = Math.random() < .55 ? U.rnd(.2, .6) : 0; if (gain) t.car[k] = Math.min(99, t.car[k] + gain); save();
    GP.HQ.dialog(`<h3>Engineers</h3><p>${gain ? `They've found something. The car's ${k === "aero" ? "aero" : k === "power" ? "top speed" : "balance"} will be a little better from the next race.` : "They've taken notes. Nothing they can change this week, but it'll help later."}</p><div class="row" style="justify-content:flex-end;margin-top:12px">${hqBtn("hq:dclose", "Thanks", "pri")}</div>`);
  });
  GP.on("f1:hqsim", () => {
    const st = S(), r = st.cal[st.round], t = hqTeam(st), me = st.mode === "driver" ? st.me.driver : t.d[0]; GP.HQ.close(true);
    GP.Track.drive({ mode: "practice", circuit: r.c, lenKm: r.len, car: t.car, col: t.col, num: (st.drv[me] || {}).num, look: carLook(st, t), boxI: st.teams.indexOf(t), driverName: dname(st, me), title: `Simulator · ${r.gp} GP`, diff: st.diff,
      onDone: res => { const st2 = S(); if (res && res.laps && res.laps.length) { st2.simPrep = st2.round; news(st2, `🎮 Sim work done for ${r.gp}: you'll start the weekend knowing the track better.`); save(); } render(); } });
  });

  PAGES.boards = st => `<div class="page-h"><h1>🏆 Online leaderboards</h1><div class="grow"></div><span class="muted">Fastest laps by everyone playing on the website (signed in with Google). Your best qualifying, practice and free-roam laps go up automatically.</span></div>
    <div class="grid3">${[...new Map(st.cal.map(r => [r.c, r])).values()].map(r => `<button class="card lb-card" data-a="f1:board" data-c="${esc(r.c)}" data-n="${esc(r.gp)}"><b>${esc(r.gp)}</b><span class="muted">See the times ›</span></button>`).join("")}</div>`;
  GP.on("f1:board", el => GP.Board ? GP.Board.open(el.dataset.c, el.dataset.n + " GP") : GP.toast("Leaderboards need the website version"));
  // ---------- controller and wheel: live test and a setup guide ----------
  let padRaf = 0;
  GP.on("f1:padtest", () => {
    GP.modal(`<div class="padt"><h2>🎮 Controllers and wheels</h2>
      <div id="padLive" class="padlive"><p class="muted">Press any button on your controller or wheel…</p></div>
      <h3>Controllers (Xbox, PlayStation, Switch Pro)</h3><ol><li>Connect it by Bluetooth or USB, then press a button so the browser or app sees it.</li><li>Left stick steers, right trigger is throttle, left trigger is brake.</li><li>A: start · B: reset · X: box · Y: Straight Line Mode · LB: Overtake · RB: camera · Start: pause.</li></ol>
      <h3>Steering wheels (Logitech G29/G923, Thrustmaster, Moza, Fanatec)</h3><ol><li>Plug it in by USB and install the maker's software (G HUB, Thrustmaster Control Panel, Pit House…). Set the rotation to about <b>360–540°</b> for F1 cars.</li><li>In Settings below, set <b>Pedals</b> to <b>Wheel pedals (axes)</b>. Press each pedal and watch the bars above: if throttle and brake are swapped, change the axis numbers.</li><li>Use <b>Linear</b> steering linearity and <b>0–4% deadzone</b> on a wheel.</li><li>Force feedback isn't supported in browsers yet; the controller rumble still works on pads.</li></ol></div>`);
    cancelAnimationFrame(padRaf);
    const tick = () => { const el = document.getElementById("padLive"); if (!el) return; const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
      el.innerHTML = pads.length ? pads.map(p => `<div class="padn">${esc(p.id.slice(0, 60))}</div><div class="padax">${p.axes.map((v, i) => `<div><span>Axis ${i}</span><i style="--v:${((v + 1) / 2 * 100).toFixed(0)}%"></i></div>`).join("")}</div><div class="padbt">${p.buttons.map((b, i) => `<b class="${b.pressed ? "on" : ""}" style="--v:${(b.value * 100).toFixed(0)}%">${i}</b>`).join("")}</div>`).join("") : `<p class="muted">No controller found yet. Connect one and press a button.</p>`;
      padRaf = requestAnimationFrame(tick); };
    padRaf = requestAnimationFrame(tick);
  });
  // ---------- the Contracts page ----------
  const offerTerms = (st, o) => `<div class="ct-terms"><span><b>${o.years}</b> year${o.years > 1 ? "s" : ""}</span><span><b>${U.money(o.sal)}</b>/yr</span><span>${ROLE_N[o.role] || "Equal status"}</span>${o.bonus ? `<span>Win bonus <b>${U.money(o.bonus.win)}</b></span><span>Podium <b>${U.money(o.bonus.pod)}</b></span>` : ""}${o.clause ? `<span class="warn">Performance clause</span>` : ""}</div>`;
  PAGES.contract = st => {
    const d = st.drv[st.me.driver]; if (!d) return "";
    const t = teamOf(st, d.id), c = d.con || {}, val = myValue(st), L = st.cal.length, offers = (st.offers || []).filter(o => o.status);
    const open = offers.filter(o => o.status === "open"), past = offers.filter(o => o.status !== "open").slice(-6).reverse();
    const phase = st.round < Math.round(L * .33) ? `The market opens around round ${Math.round(L * .33) + 1}. Teams are watching how you do against your teammate.` : st.round >= L ? "The season's over: deals are done for next year." : "Silly season is on: teams are making offers.";
    const mgr = st.teams.filter(x => x !== t).map(x => { const ds = x.d.map(id => st.drv[id]), free = ds.find(q => q.con && q.con.until <= st.year), weak = ds.slice().sort((a, b) => a.sk - b.sk)[0], tgt = free || weak, ch = tgt ? U.clamp((val - tgt.sk + (free ? 4 : 0)) / 10, 0, 1) : 0;
      return { x, free, ch, asked: st.me.asked && st.me.asked[x.id], has: offers.some(o => o.team === x.id && o.status === "open") }; }).sort((a, b) => teamRank(st, a.x) - teamRank(st, b.x));
    return `<div class="page-h"><h1>📝 Contracts</h1><div class="grow"></div><span class="muted">${esc(phase)}</span></div>
    <div class="grid3" style="margin-bottom:14px">
      <div class="card"><h3>Your deal</h3>${t ? `<div class="row" style="gap:8px">${chip(t)} <b>${esc(t.n)}</b></div>${offerTerms(st, { years: Math.max(0, (c.until || st.year) - st.year + 1), sal: c.sal || 0, role: c.role || "=", bonus: c.bonus, clause: c.clause })}<div class="muted" style="margin-top:6px">Runs to the end of ${c.until}${st.renew ? " · renewed ✓" : c.until <= st.year ? " · <b>ends this season</b>" : ""}</div>` : "—"}${st.moveTo ? `<div class="ok" style="margin-top:8px">✍️ Signed for ${st.year + 1}: ${esc(tname(st, st.moveTo.team))}</div>` : ""}</div>
      <div class="card"><h3>Your market value</h3><div class="row" style="gap:10px">${U.ovr(Math.round(val))}<div><b>${U.money(salaryFor(val))}</b>/yr<div class="muted" style="font-size:12px">what a team would expect to pay you</div></div></div><div class="muted" style="margin-top:8px;font-size:12.5px">Goes up with results, beating your teammate and (while you're young) your potential.</div></div>
      <div class="card"><h3>Earnings</h3><div class="kpi"><b>${U.money(st.me.earn || 0)}</b><span>career so far</span></div>${(st.me.pay || []).slice(-3).reverse().map(p => `<div class="muted" style="font-size:12.5px">${p.y}: ${U.money(p.total)} (${U.money(p.sal)} salary${p.w ? ` · ${p.w} win${p.w > 1 ? "s" : ""}` : ""}${p.pd ? ` · ${p.pd} podium${p.pd > 1 ? "s" : ""}` : ""})</div>`).join("")}</div>
    </div>
    <div class="grid2"><div class="card"><h3>Offers on the table</h3>${open.length ? open.map(o => { const ot = team(st, o.team), i = st.offers.indexOf(o); return `<div class="ct-offer"><div class="row" style="gap:8px">${chip(ot)} <b class="grow">${esc(ot.n)}${o.renewal ? ` <span class="tag">your team</span>` : ""}</b><span class="muted" style="font-size:12px">reply by round ${o.until + 1}</span></div>${offerTerms(st, o)}
        <div class="row" style="gap:6px;margin-top:8px"><button class="btn sm pri" data-a="f1:sign" data-i="${i}">✍️ Sign</button><button class="btn sm" data-a="f1:neg" data-i="${i}">💬 Negotiate${o.rounds ? ` (${3 - o.rounds} left)` : ""}</button><button class="btn sm ghost" data-a="f1:decline" data-i="${i}">Decline</button><div class="grow"></div><span class="dim" style="font-size:11.5px">How keen: ${"●".repeat(Math.round(o.interest * 5))}${"○".repeat(5 - Math.round(o.interest * 5))}</span></div></div>`; }).join("") : `<div class="muted">No offers right now.</div>`}
      ${past.length ? `<details style="margin-top:10px"><summary class="muted">Earlier offers</summary>${past.map(o => `<div class="muted" style="font-size:12.5px;margin:3px 0">${esc(tname(st, o.team))}: ${o.status} · ${o.years} yr · ${U.money(o.sal)}/yr</div>`).join("")}</details>` : ""}</div>
      <div class="card"><h3>Your manager</h3><p class="muted" style="margin-top:-4px">Ask your manager to sound out a team (once each per season). The better your chances, the more likely they come back with an offer.</p>
        ${mgr.map(m => `<div class="row" style="gap:8px;margin:5px 0">${chip(m.x)} <span class="grow">${esc(m.x.n)} <span class="dim" style="font-size:11.5px">${m.free ? "· seat free next year" : ""}</span></span><span class="dim" style="font-size:11.5px">${m.ch > .6 ? "good chance" : m.ch > .3 ? "maybe" : "long shot"}</span>${m.has ? `<span class="tag">offer in</span>` : m.asked ? `<span class="dim" style="font-size:11.5px">asked</span>` : `<button class="btn sm" data-a="f1:approach" data-t="${m.x.id}" ${st.moveTo || st.round >= L ? "disabled" : ""}>Sound out</button>`}</div>`).join("")}</div></div>`;
  };
  GP.on("f1:decline", el => { const st = S(), o = st.offers[+el.dataset.i]; if (!o) return; o.status = "declined"; news(st, `🙅 You turned down ${tname(st, o.team)}.`); save(); render(); });
  GP.on("f1:approach", el => {
    const st = S(), t = team(st, el.dataset.t), val = myValue(st); if (!t) return; (st.me.asked = st.me.asked || {})[t.id] = 1;
    const ds = t.d.map(id => st.drv[id]), free = ds.find(q => q.con && q.con.until <= st.year), weak = ds.slice().sort((a, b) => a.sk - b.sk)[0], tgt = free || weak, ch = tgt ? U.clamp((val - tgt.sk + (free ? 4 : 0)) / 10, 0, 1) : 0;
    if (Math.random() < ch * .9 + .05) { const o = makeOffer(st, t, false, Math.max(.3, ch)); st.offers.push(o); GP.toast(`${t.n} are interested! Their offer is on the table.`); news(st, `📞 Your manager got ${t.n} talking: they've made an offer.`); }
    else { GP.toast(`${t.n} said thanks, but not right now.`); news(st, `📞 ${t.n} aren't interested at the moment.`); }
    save(); render();
  });
  GP.on("f1:neg", el => {
    const st = S(), i = +el.dataset.i, o = st.offers[i]; if (!o) return; const ot = team(st, o.team);
    GP.modal(`<div class="ct-neg"><h2>💬 Talks with ${esc(ot.n)}</h2><p class="muted">Their offer: ${o.years} yr · ${U.money(o.sal)}/yr · ${ROLE_N[o.role]}${o.clause ? " · performance clause" : ""}. Ask for what you want. Push too hard and they walk away. (${3 - o.rounds} round${3 - o.rounds === 1 ? "" : "s"} of talks left.)</p>
      <div class="set-row"><div class="grow"><b>Salary</b><span id="negSalV">${U.money(o.sal)}/yr</span></div><input type="range" id="negSal" min="${Math.round(o.sal * 70)}" max="${Math.round(o.sal * 180)}" value="${Math.round(o.sal * 100)}" style="width:220px" oninput="document.getElementById('negSalV').textContent=(this.value/100).toFixed(1).replace(/\.0$/,'')+'M/yr'"></div>
      <div class="set-row"><div class="grow"><b>Years</b></div><div class="seg" id="negYrs">${[1, 2, 3, 4].map(y => `<button class="${y === o.years ? "on" : ""}" data-a="f1:negpick" data-g="negYrs" data-v="${y}">${y}</button>`).join("")}</div></div>
      <div class="set-row"><div class="grow"><b>Your status</b></div><div class="seg" id="negRole">${["2", "=", "1"].map(r => `<button class="${r === o.role ? "on" : ""}" data-a="f1:negpick" data-g="negRole" data-v="${r}">${ROLE_N[r]}</button>`).join("")}</div></div>
      <div class="set-row"><div class="grow"><b>Win and podium bonuses</b><span>${U.money(o.bonus.win)} a win, ${U.money(o.bonus.pod)} a podium</span></div><div class="seg" id="negBon">${[[1, "As offered"], [1.5, "×1.5"], [2, "×2"]].map(([v, n]) => `<button class="${v === 1 ? "on" : ""}" data-a="f1:negpick" data-g="negBon" data-v="${v}">${n}</button>`).join("")}</div></div>
      ${o.clause ? `<div class="set-row"><div class="grow"><b>Performance clause</b><span>They can let you go mid-contract if you're well behind your teammate</span></div><div class="seg" id="negCl"><button class="on" data-a="f1:negpick" data-g="negCl" data-v="1">Keep it</button><button data-a="f1:negpick" data-g="negCl" data-v="0">Ask to remove</button></div></div>` : ""}
      <div class="row" style="justify-content:flex-end;gap:8px;margin-top:14px"><button class="btn ghost" data-a="gp:close">Cancel</button><button class="btn pri" data-a="f1:negsend" data-i="${i}">Send counter-offer</button></div></div>`);
  });
  GP.on("f1:negpick", el => { const g = document.getElementById(el.dataset.g); if (!g) return; [...g.children].forEach(b => b.classList.toggle("on", b === el)); });
  GP.on("f1:negsend", el => {
    const st = S(), o = st.offers[+el.dataset.i]; if (!o) return;
    const pick = id => { const g = document.getElementById(id), b = g && g.querySelector(".on"); return b ? b.dataset.v : null; };
    const ask = { sal: +document.getElementById("negSal").value / 100, years: +(pick("negYrs") || o.years), role: pick("negRole") || o.role, bonusX: +(pick("negBon") || 1), clause: pick("negCl") !== "0" };
    const r = negotiate(st, o, ask); GP.close();
    GP.modal(`<h2>${r.k === "yes" ? "✅ Deal" : r.k === "no" ? "❌ Talks over" : "↩️ Counter-offer"}</h2><p>${esc(r.msg)}</p>${r.k !== "no" ? offerTerms(st, o) : ""}<div class="row" style="justify-content:flex-end;gap:8px;margin-top:14px">${r.k === "yes" ? `<button class="btn pri" data-a="f1:sign" data-i="${st.offers.indexOf(o)}">✍️ Sign it</button>` : ""}<button class="btn ${r.k === "yes" ? "ghost" : "pri"}" data-a="gp:close">OK</button></div>`);
    news(st, r.k === "yes" ? `🤝 ${tname(st, o.team)} accepted your terms.` : r.k === "no" ? `❌ ${tname(st, o.team)} walked away from talks.` : `↩️ ${tname(st, o.team)} came back with a new offer.`);
    save(); render();
  });
  GP.on("f1:retire", el => {
    if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = "Really retire? Click again"; el.classList.add("pri"); return; }
    const st = S(), d = st.drv[st.me.driver];
    GP.modal(`<h2>👋 ${esc(d.n)} retires</h2><p class="muted">${d.st.st} starts · ${d.st.w} wins · ${d.st.pod} podiums · ${d.st.t} title${d.st.t === 1 ? "" : "s"}</p><p>Your save stays in the menu. Start a new career any time.</p><button class="btn pri" data-a="gp:home">Main menu</button>`);
  });

  // ----- drivers list / market -----
  PAGES.drivers = st => {
    const all = Object.values(st.drv).filter(d => !d.retired && !d.jr);
    const fa = new Set(st.freeAgents || []);
    const list = all.sort((a, b) => b.sk - a.sk);
    const myT = st.mode === "team" ? team(st, st.me.team) : null;
    return `<div class="page-h"><h1>${st.mode === "team" ? "Driver market" : "Drivers"}</h1><div class="grow"></div>${myT ? `<span class="muted">Seats filled: ${myT.d.length}/2 · Budget ${U.money(myT.budget)}</span>` : ""}</div>
      ${myT ? `<div class="card" style="margin-bottom:14px"><h3>How signing works</h3><div class="muted">Free agents join straight away. Drivers at other teams cost a buyout (2× their salary). Rookies are cheap and can grow fast. ${myT.d.length >= 2 ? "Release a driver in Your team first to free a seat." : ""}</div>
        <button class="btn sm" style="margin-top:10px" data-a="f1:rookies">Scout 3 rookies</button></div>` : ""}
      <div class="card"><table><tr><th>Driver</th><th>Age</th><th>OVR</th>${attrHead()}<th>Team</th><th class="r">Salary</th><th class="r">Wins</th>${myT ? "<th></th>" : ""}</tr>
      ${list.map(d => { const t = teamOf(st, d.id); const isFA = !t; const cost = isFA ? 0 : d.con ? d.con.sal * 2 : 0;
        return `<tr class="${t && myT && t.id === myT.id ? "me" : ""}"><td>${dface(st, d.id, 26)} ${U.flag(d.nat)} <b>${esc(d.n)}</b>${d.rookie ? ` <span class="tag">Rookie</span>` : ""}</td><td class="num">${d.age}</td><td>${U.ovr(d.sk)}</td>${attrCells(d)}<td>${t ? `${chip(t)} ${esc(t.n)}` : `<span class="good">Free agent</span>`}</td>
        <td class="r num muted">${U.money(salaryFor(d.sk))}</td><td class="r num">${d.st.w}</td>
        ${myT ? `<td class="r">${t && t.id === myT.id ? "" : `<button class="btn sm" data-a="f1:hire" data-d="${d.id}" ${myT.d.length >= 2 || myT.budget < cost + salaryFor(d.sk) ? "disabled" : ""}>${isFA ? "Sign" : "Buy " + U.money(cost)}</button>`}</td>` : ""}</tr>`; }).join("")}</table></div>`;
  };
  GP.on("f1:rookies", () => { const st = S(); for (let i = 0; i < 3; i++) { const r = rookie(st.year, U.ri(68, 79)); st.drv[r.id] = r; (st.freeAgents = st.freeAgents || []).push(r.id); } news(st, "🔭 Your scouts found three rookies. They're in the market now."); save(); render(); });
  GP.on("f1:hire", el => {
    const st = S(), me = team(st, st.me.team), d = st.drv[el.dataset.d], from = teamOf(st, d.id);
    if (me.d.length >= 2) return;
    const cost = (from ? d.con.sal * 2 : 0) + salaryFor(d.sk);
    me.budget -= cost;
    if (from) { from.d = from.d.filter(x => x !== d.id); const r = rookie(st.year); st.drv[r.id] = r; from.d.push(r.id); r.con = { team: from.id, until: st.year + 1, sal: salaryFor(r.sk) }; }
    me.d.push(d.id); d.con = { team: me.id, until: st.year + 2, sal: salaryFor(d.sk) }; st.freeAgents = (st.freeAgents || []).filter(x => x !== d.id);
    news(st, `✍️ ${d.n} signs for ${me.n}.`); save(); render(); GP.toast(`${d.n} signed`);
  });
  // ----- juniors (F2 / F3) -----
  PAGES.jr = st => {
    const myT = st.mode === "team" ? team(st, st.me.team) : null;
    const acad = myT ? juniors(st, "F2").concat(juniors(st, "F3")).filter(d => d.academy === myT.id) : [];
    const realNote = D.juniors && D.juniors.year === st.year && juniors(st, "F2").some(d => d.jreal) ? `${st.year} drivers and standings are real (${esc(D.juniors.note)}). Skill ratings are estimates from those results.` : "Standings are from the last simulated season.";
    const row = d => `<tr class="${myT && d.academy === myT.id ? "me" : ""}"><td class="pos">${d.jpos < 99 ? d.jpos : "–"}</td><td>${dface(st, d.id, 24)} ${U.flag(d.nat)} <b>${esc(d.n)}</b>${myT && d.academy === myT.id ? ` <span class="tag good">Your academy</span>` : ""}${d.jnote ? ` <span class="tag">${esc(d.jnote)}</span>` : ""}</td><td class="num">${d.age}</td>
      <td class="muted">${esc(d.jteam || "")}</td><td class="r num">${d.jpts}</td><td>${U.ovr(d.sk)}</td><td class="dim num">${Math.round(d.pot)}</td>
      ${myT ? `<td class="r" style="white-space:nowrap">${d.academy === myT.id ? `<button class="btn sm ghost" data-a="f1:jrdrop" data-d="${d.id}">Drop</button>` : `<button class="btn sm" data-a="f1:jrsign" data-d="${d.id}" ${acad.length >= ACADEMY_MAX ? "disabled" : ""}>+ Academy</button>`}<button class="btn sm pri" data-a="f1:promote" data-d="${d.id}">Promote to F1</button></td>` : ""}</tr>`;
    const table = s => `<table><tr><th>Pos</th><th>Driver</th><th>Age</th><th>Team</th><th class="r">Pts</th><th>Skill</th><th>Pot</th>${myT ? "<th></th>" : ""}</tr>${juniors(st, s).sort((a, b) => a.jpos - b.jpos || b.sk - a.sk).map(row).join("")}</table>`;
    return `<div class="page-h"><h1>Junior drivers</h1><div class="grow"></div>${myT ? `<span class="muted">Academy ${acad.length}/${ACADEMY_MAX} · ${U.money(ACADEMY_COST)} each per season · Budget ${U.money(myT.budget)}</span>` : ""}</div>
      <div class="card" style="margin-bottom:14px"><div class="muted">${realNote} ${myT ? "Put the best kids in your academy so nobody else gets them, then promote them when they're ready. You can promote any junior, but drivers outside your academy cost " + U.money(3) + " to sign. Each season the top F2 drivers graduate onto the F1 market and the best F3 drivers move up." : "The best F2 drivers graduate onto the F1 market each season, so watch out for them taking seats."}</div></div>
      <div class="col"><div class="card"><h3>Formula 2</h3>${table("F2")}</div><div class="card"><h3>Formula 3</h3>${table("F3")}</div></div>`;
  };
  GP.on("f1:jrsign", el => { const st = S(), d = st.drv[el.dataset.d], t = team(st, st.me.team); d.academy = t.id; t.budget -= ACADEMY_COST; news(st, `🌱 ${d.n} joins the ${t.n} academy.`); save(); render(); GP.toast(`${d.n} is in your academy`); });
  GP.on("f1:jrdrop", el => { const st = S(), d = st.drv[el.dataset.d]; d.academy = null; save(); render(); });
  GP.on("f1:promote", el => {
    const st = S(), d = st.drv[el.dataset.d], t = team(st, st.me.team);
    const fee = (d.academy === t.id ? 0 : 3) + salaryFor(d.sk);
    if (t.budget < fee) { GP.toast(`You need ${U.money(fee)} for that`); return; }
    if (t.d.length < 2) { promote(st, d, t, null, fee); return; }
    GP.modal(`<h2>Promote ${esc(d.n)}</h2><p class="muted">Who makes way? They'll go to the driver market. Cost: ${U.money(fee)}.</p><div class="grid2">${t.d.map(id => { const x = st.drv[id]; return `<button class="opt" data-a="f1:promoteswap" data-d="${d.id}" data-out="${id}"><b>${dface(st, id, 26)} ${esc(x.n)}</b><span>Skill ${Math.round(x.sk)} · age ${x.age}</span></button>`; }).join("")}</div>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-a="gp:close">Cancel</button></div>`);
  });
  GP.on("f1:promoteswap", el => { const st = S(), t = team(st, st.me.team), d = st.drv[el.dataset.d]; promote(st, d, t, el.dataset.out, (d.academy === t.id ? 0 : 3) + salaryFor(d.sk)); });
  function promote(st, d, t, outId, fee) {
    if (outId) { const o = st.drv[outId]; t.d = t.d.filter(x => x !== outId); o.con = null; (st.freeAgents = st.freeAgents || []).push(outId); news(st, `👋 ${o.n} is dropped by ${t.n}.`); }
    d.jr = null; d.academy = null; d.rookie = true; t.d.push(d.id); t.budget -= fee;
    d.con = { team: t.id, until: st.year + 2, sal: salaryFor(d.sk) }; st.weekend = null;
    news(st, `🚀 ${t.n} promote ${d.n} to F1!`); GP.close(); save(); page = "me"; render(); GP.toast(`${d.n} is in your F1 team`);
  }
  PAGES.teams = st => `<div class="page-h"><h1>Teams &amp; cars</h1></div><div class="grid2">${st.teams.slice().sort((a, b) => carScore(b.car, "x") - carScore(a.car, "x")).map(t => `<div class="card" style="${t.id === st.me.team ? "border-color:var(--acc)" : ""}"><div class="row">${chip(t)}<b class="grow">${esc(t.n)}</b><span class="dim">${esc(t.eng || "")}</span></div>
    <div style="margin-top:8px">${carBars(t.car)}</div><div class="muted" style="margin-top:6px">${t.d.map(id => `${U.flag(st.drv[id].nat)} ${esc(dname(st, id))} (${Math.round(st.drv[id].sk)})`).join(" · ")}</div></div>`).join("")}</div>`;
  PAGES.hist = st => `<div class="page-h"><h1>Save history</h1></div>${st.history.length ? `<div class="card"><table><tr><th>Season</th><th>Drivers' champion</th><th>Constructors' champion</th><th class="r">You</th></tr>${st.history.slice().reverse().map(h => `<tr><td><b>${h.y}</b></td><td>🏆 ${esc(h.dn)} <span class="dim">${h.dp} pts</span></td><td>${esc(h.tn)} <span class="dim">${h.tp} pts</span></td><td class="r">${U.ord(h.mine)}</td></tr>`).join("")}</table></div>` : `<div class="card muted">Finish a season and it'll show up here.</div>`}`;
  // ----- real F1 history -----
  PAGES.ency = st => {
    const y = sub.y || nowYear(), s = D.seasons[y];
    const team_ = id => (D.teams[id] || { n: id, col: "#666" });
    return `<div class="page-h"><h1>F1 history</h1><div class="grow"></div><select data-ency>${D.years.slice().reverse().map(x => `<option ${x === y ? "selected" : ""}>${x}</option>`).join("")}</select></div>
    <div class="grid2"><div class="card"><h3>${y} drivers' standings</h3><table>${s.ds.map((x, i) => { const d = D.drivers[x[0]] || { n: x[0] }; return `<tr><td class="pos">${i + 1}</td><td>${U.flag(d.nat)} <b>${esc(d.n)}</b>${i === 0 ? " 🏆" : ""}</td><td class="r num">${x[1]}</td></tr>`; }).join("") || `<tr><td class="dim">No standings</td></tr>`}</table>
      <h3 style="margin-top:16px">${y} constructors</h3><table>${s.cs.map((x, i) => `<tr><td class="pos">${i + 1}</td><td><span class="chip" style="--c:${team_(x[0]).col}"></span> <b>${esc(team_(x[0]).n)}</b>${i === 0 ? " 🏆" : ""}</td><td class="r num">${x[1]}</td></tr>`).join("") || `<tr><td class="dim">No constructors' title before 1958</td></tr>`}</table></div>
      <div class="card"><h3>${y} race winners</h3><table>${s.win.map(w => { const r = s.cal[w.r - 1] || {}; const d = D.drivers[w.d] || { n: w.d }; return `<tr><td class="pos">${w.r}</td><td>${esc(r.gp || "")}</td><td>${U.flag(d.nat)} ${esc(d.n)}</td><td class="muted"><span class="chip" style="--c:${team_(w.t).col}"></span> ${esc(team_(w.t).n)}</td></tr>`; }).join("") || `<tr><td class="dim">No results yet</td></tr>`}</table></div></div>`;
  };
  document.addEventListener("change", e => { if (e.target.matches("[data-ency]")) { sub.y = +e.target.value; render(); } });

  // ----- end of season -----
  GP.on("f1:endseason", () => {
    const st = S(); if (st.round < st.cal.length) return;
    const sd = standings(st), champ = sd.ds[0], cons = sd.ts[0];
    const mine = st.mode === "driver" ? sd.ds.findIndex(x => x.id === st.me.driver) + 1 : sd.ts.findIndex(x => x.id === st.me.team) + 1;
    const year = st.year;
    endSeason(st); GP.autosave(true);
    GP.modal(`<h2>🏆 ${year} season review</h2><div class="grid2" style="margin:12px 0"><div class="card"><h3>Drivers' champion</h3><b style="font-size:18px">${esc(st.history[st.history.length - 1].dn)}</b><div class="muted">${champ.pts} points</div></div>
      <div class="card"><h3>Constructors' champion</h3><b style="font-size:18px">${esc(st.history[st.history.length - 1].tn)}</b><div class="muted">${cons.pts} points</div></div></div>
      <p>You finished <b>${U.ord(mine)}</b> in the ${st.mode === "driver" ? "drivers'" : "constructors'"} championship.</p>
      ${st.mode === "team" && team(st, st.me.team).d.length < 2 ? `<p class="warn">You have ${team(st, st.me.team).d.length} driver${team(st, st.me.team).d.length === 1 ? "" : "s"} under contract. Sign drivers in the Driver market before the first race.</p>` : ""}
      <div class="row" style="justify-content:flex-end"><button class="btn pri" data-a="f1:newseason">On to ${st.year} ›</button></div>`);
  });
  GP.on("f1:newseason", () => { GP.close(); page = S().mode === "team" && team(S(), S().me.team).d.length < 2 ? "drivers" : "home"; render(); });

  // ---------- new game wizard ----------
  let wz = null;
  function wizard() {
    wz = { step: 0, mode: "driver", grid: "real", year: nowYear(), entries: [], teamPick: null, own: { n: "", col: "#7c3aed", eng: "" }, drv: { n: "", nat: "AU", num: 7 }, addYear: 2004, today: false }; // a new career starts at round 1 (jumping in at today's round is still offered)
    drawWizard();
  }
  const ERAS = [["all", "All"], [2020, "2020s"], [2010, "2010s"], [2000, "2000s"], [1990, "1990s"], [1980, "1980s"], [1970, "1970s"], [1960, "1960s"], [1950, "1950s"], ["jr", "F2 / F3 juniors"]];
  function archRows() {
    const A = wz.arch, e = wz.entries[A.i], q = plain(A.q || ""), used = {};
    wz.entries.forEach((x, j) => [0, 1].forEach(k => { if (j !== A.i || k !== A.k) used[slotInfo(x, k).key] = x.n || D.seasons[x.year].teams.find(t => t.id === x.teamId).n; }));
    if (A.era === "jr") {
      return jrList().filter(x => !q || plain(x.n).includes(q)).map(x => `<div class="a-row ${used[x.id] ? "taken" : ""}"><div>${U.flag(x.nat)} <b>${esc(x.n)}</b></div><span class="dim">${x.series}</span><span class="dim">${esc(x.team)}</span><span class="num">P${x.pos}</span>
        <button class="btn sm ${used[x.id] ? "" : "pri"}" data-a="f1w:pick" data-kind="jr" data-id="${x.id}">${used[x.id] ? "Swap" : "Pick"}</button></div>`).join("");
    }
    const list = archive().filter(a => (!q || plain(a.n).includes(q)) && (A.era === "all" || a.seasons.some(x => x.y >= A.era && x.y < A.era + 10))).slice(0, 150);
    return list.map(a => {
      const ss = A.era === "all" ? a.seasons : a.seasons.filter(x => x.y >= A.era && x.y < A.era + 10), best = ss.reduce((b, x) => x.r > b.r ? x : b);
      return `<div class="a-row ${used[a.id] ? "taken" : ""}"><div>${U.flag(a.nat)} <b>${esc(a.n)}</b>${used[a.id] ? ` <span class="tag">${esc(used[a.id])}</span>` : ""}</div><span class="dim num">${a.from}${a.to > a.from ? "–" + String(a.to).slice(2) : ""}</span>
        <select data-arsel="${a.id}">${ss.slice().reverse().map(x => `<option value="${x.y}" ${x === best ? "selected" : ""}>${x.y} · ${esc(x.tn)} · ${x.r}</option>`).join("")}</select><b class="num">${best.r}</b>
        <button class="btn sm ${used[a.id] ? "" : "pri"}" data-a="f1w:pick" data-kind="arch" data-id="${a.id}">${used[a.id] ? "Swap" : "Pick"}</button></div>`;
    }).join("") || `<div class="dim" style="padding:14px">Nobody found.</div>`;
  }
  function archView() {
    const A = wz.arch, e = wz.entries[A.i], t = D.seasons[e.year].teams.find(x => x.id === e.teamId), cur = slotInfo(e, A.k);
    return `<div class="row wrap"><button class="btn sm" data-a="f1w:archx">‹ Back to grid</button><h2 style="margin-left:6px">Driver archive</h2><div class="grow"></div><span class="muted">Seat ${A.k + 1} at <b style="color:${e.col || t.col}">${esc(e.n || t.n)}</b> · now ${esc(cur.n)}</span></div>
      <p class="dim" style="margin:6px 0 10px;font-size:12.5px">Every F1 driver since 1950. Each season is a different version of the driver: pick the year you want. The number is that season's rating. Picking someone already on your grid swaps the two seats.</p>
      <div class="row wrap" style="gap:8px;margin-bottom:10px"><div class="seg">${ERAS.map(([k, n]) => `<button class="${String(A.era) === String(k) ? "on" : ""}" data-a="f1w:era" data-k="${k}">${n}</button>`).join("")}</div>
        <input data-wz="aq" value="${esc(A.q || "")}" placeholder="Search drivers…" style="width:200px"><button class="btn sm" data-a="f1w:pick" data-kind="rookie">🎲 Random rookie</button>${e.dr && e.dr[A.k] ? `<button class="btn sm ghost" data-a="f1w:pick" data-kind="reset">↺ Real driver</button>` : ""}</div>
      <div class="arch-list" id="archList">${archRows()}</div>`;
  }
  GP.on("f1w:arch", el => { wz.arch = { i: +el.dataset.i, k: +el.dataset.k, era: "all", q: "" }; drawWizard(); });
  GP.on("f1w:archx", () => { wz.arch = null; drawWizard(); });
  GP.on("f1w:era", el => { wz.arch.era = el.dataset.k === "all" || el.dataset.k === "jr" ? el.dataset.k : +el.dataset.k; drawWizard(); });
  GP.on("f1w:equal", el => { wz.equal = el.dataset.v === "1"; drawWizard(); });
  GP.on("f1w:pick", el => {
    const A = wz.arch, e = wz.entries[A.i], kind = el.dataset.kind, id = el.dataset.id;
    let o = null;
    if (kind === "arch") { const sel = document.querySelector(`[data-arsel="${id}"]`); o = { kind, id, y: sel ? +sel.value : archive() && ARCHM[id].best.y }; }
    else if (kind === "jr") o = { kind, id }; else if (kind === "rookie") o = { kind };
    // already on the grid? swap the two seats
    const key = o ? (o.kind === "rookie" ? null : o.id) : slotInfo(Object.assign({}, e, { dr: null }), A.k).key;
    let other = null; wz.entries.forEach((x, j) => [0, 1].forEach(k => { if ((j !== A.i || k !== A.k) && key && slotInfo(x, k).key === key) other = [j, k]; }));
    const mine = e.dr && e.dr[A.k] ? e.dr[A.k] : (() => { const t = D.seasons[e.year].teams.find(x => x.id === e.teamId), did = t.drivers[A.k]; return did ? { kind: "arch", id: did, y: e.year } : { kind: "rookie" }; })();
    if (other) { const x = wz.entries[other[0]]; x.dr = (x.dr || [null, null]).slice(); x.dr[other[1]] = mine; GP.toast("Swapped seats"); }
    e.dr = (e.dr || [null, null]).slice(); e.dr[A.k] = o;
    wz.arch = null; drawWizard();
  });
  GP.on("f1w:autofix", () => {
    archive();
    const seen = new Set(), used = new Set(); wz.entries.forEach(x => [0, 1].forEach(k => used.add(slotInfo(x, k).key)));
    wz.entries.forEach(e => [0, 1].forEach(k => {
      const key = slotInfo(e, k).key; if (!seen.has(key)) { seen.add(key); return; }
      // a later copy: swap in the best free driver from around the same era as that car
      const pick = ARCH.filter(a => !used.has(a.id) && a.seasons.some(x => Math.abs(x.y - e.year) <= 4)).map(a => [a, a.seasons.filter(x => Math.abs(x.y - e.year) <= 4).reduce((b, x) => x.r > b.r ? x : b)]).sort((a, b) => b[1].r - a[1].r)[0];
      e.dr = (e.dr || [null, null]).slice(); e.dr[k] = pick ? { kind: "arch", id: pick[0].id, y: pick[1].y } : { kind: "rookie" };
      if (pick) { used.add(pick[0].id); seen.add(pick[0].id); }
    }));
    drawWizard(); GP.toast("Duplicates swapped for drivers from the same era");
  });
  function drawWizard() {
    const st = wz, years = D.years.slice().reverse();
    let h = `<div class="steps">${[0, 1, 2].map(i => `<i class="${i <= st.step ? "on" : ""}"></i>`).join("")}</div>`;
    if (st.step === 0) {
      h += `<h2>New F1 game</h2><p class="muted">Choose how you want to play.</p><div class="grid2" style="margin-top:12px">
        <button class="opt ${st.mode === "driver" ? "on" : ""}" data-a="f1w:mode" data-m="driver"><b>🪖 Driver career</b><span>Create your own driver, start as a rookie, race every weekend and chase a title. Teams make offers if you're fast.</span></button>
        <button class="opt ${st.mode === "team" ? "on" : ""}" data-a="f1w:mode" data-m="team"><b>🔧 Team principal</b><span>Run a real team or create your own. Budget, car upgrades, sponsors, signing drivers, race strategy.</span></button></div>
        <div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn" data-a="gp:close">Cancel</button><button class="btn pri" data-a="f1w:next">Next ›</button></div>`;
    } else if (st.step === 1) {
      h += `<h2>Pick your grid</h2><div class="grid2" style="margin:12px 0">
        <button class="opt ${st.grid === "real" ? "on" : ""}" data-a="f1w:grid" data-g="real"><b>📅 A real season</b><span>Any year from 1950 to ${nowYear()}: the real teams, drivers and calendar.</span></button>
        <button class="opt ${st.grid === "fantasy" ? "on" : ""}" data-a="f1w:grid" data-g="fantasy"><b>✨ Fantasy grid</b><span>Mix teams from any years. 2004 Ferrari vs 2023 Red Bull vs 1988 McLaren. Car speed is adjusted for each era.</span></button></div>`;
      if (st.grid === "real") {
        h += `<div class="row"><span class="lbl" style="margin:0">Season</span><select data-wz="year">${years.map(y => `<option ${y === st.year ? "selected" : ""}>${y}</option>`).join("")}</select></div>
          <div class="muted" style="margin-top:10px;font-size:12.5px">${D.seasons[st.year].teams.map(t => `<span class="chip" style="--c:${t.col}"></span> ${esc(t.n)}`).join(" · ")}</div>
          ${liveRounds(st.year) ? `<div class="row wrap" style="margin-top:12px;gap:8px"><span class="lbl" style="margin:0">Start</span><button class="btn sm ${st.today ? "pri" : ""}" data-a="f1w:today" data-v="1">📅 Today: Round ${liveRounds(st.year) + 1} with the real points</button><button class="btn sm ${st.today ? "" : "pri"}" data-a="f1w:today" data-v="0">🏁 Round 1</button></div>` : ""}`;
      } else if (st.arch) { GP.modal(h + archView(), "wide"); return; }
      else {
        const ys = D.seasons[st.addYear], dups = dupKeys(st.entries);
        h += `<div class="row wrap"><span class="lbl" style="margin:0">Calendar from</span><select data-wz="year">${years.map(y => `<option ${y === st.year ? "selected" : ""}>${y}</option>`).join("")}</select>
            <div class="seg" style="margin-left:8px"><button class="${st.equal ? "" : "on"}" data-a="f1w:equal" data-v="0">Real car speed</button><button class="${st.equal ? "on" : ""}" data-a="f1w:equal" data-v="1">Equal cars</button></div><div class="grow"></div><span class="dim">${st.entries.length}/14 teams</span></div>
          <div class="card" style="margin-top:12px"><div class="row wrap"><h3 style="margin:0">Add teams from</h3><select data-wz="addYear">${years.map(y => `<option ${y === st.addYear ? "selected" : ""}>${y}</option>`).join("")}</select><div class="grow"></div><button class="btn sm" data-a="f1w:addall">Add the whole ${st.addYear} grid</button></div>
            <div class="row wrap" style="gap:6px;margin-top:10px">${ys.teams.map(t => `<button class="drvchip" data-a="f1w:add" data-t="${t.id}" ${st.entries.length >= 14 || st.entries.some(e => e.year === st.addYear && e.teamId === t.id) ? "disabled style=\"opacity:.35\"" : ""}><span class="chip" style="--c:${t.col}"></span>${esc(t.n)} <small>+</small></button>`).join("")}</div></div>
          <div class="card" style="margin-top:12px"><div class="row" style="margin-bottom:10px"><h3 style="margin:0">Your grid</h3><div class="grow"></div><span class="dim" style="font-size:12px">Click a driver to swap them for anyone from 1950 to today, or an F2/F3 junior. Rename and recolour teams too.</span></div>
            ${dups.length ? `<div class="row wrap" style="margin:-2px 0 10px;padding:9px 12px;border-radius:9px;background:color-mix(in srgb,var(--warn) 12%,transparent);color:var(--warn);font-weight:650">⚠ ${dups.length === 1 ? "A driver is" : dups.length + " drivers are"} in two teams. Click a highlighted name to pick someone else.<div class="grow"></div><button class="btn sm" data-a="f1w:autofix">Auto-fix</button></div>` : ""}
            <div class="scroll" style="max-height:330px">${st.entries.map((e, i) => { const t = D.seasons[e.year].teams.find(x => x.id === e.teamId);
              return `<div class="fg-team" style="--c:${e.col || t.col}"><input type="color" data-wz="tcol" data-i="${i}" value="${e.col || t.col}" title="Team colour"><div><input type="text" data-wz="tname" data-i="${i}" value="${esc(e.n || t.n)}" maxlength="26"><div class="dim" style="font-size:11.5px;margin-top:2px">${e.year} car · pace ${Math.round(t.pace)}</div></div>
                <div class="row wrap" style="gap:6px">${[0, 1].map(k => { const x = slotInfo(e, k); return `<button class="drvchip ${dups.includes(x.key) ? "dup" : x.cus ? "cus" : ""}" data-a="f1w:arch" data-i="${i}" data-k="${k}">${esc(x.n)} <small>${esc(x.sub)}</small></button>`; }).join("")}</div>
                <button class="btn sm ghost" data-a="f1w:rm" data-i="${i}" title="Remove">✕</button></div>`; }).join("") || `<div class="dim">Add at least 5 teams.</div>`}</div></div>`;
      }
      const blocked = st.grid === "fantasy" && (st.entries.length < 5 || dupKeys(st.entries).length);
      h += `<div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn" data-a="f1w:back">‹ Back</button><button class="btn pri" data-a="f1w:next" ${blocked ? "disabled" : ""}>Next ›</button></div>`;
    } else {
      const entries = st.grid === "real" ? D.seasons[st.year].teams.map(t => ({ year: st.year, teamId: t.id })) : st.entries;
      const teams = entries.map(e => Object.assign({ year: e.year }, D.seasons[e.year].teams.find(x => x.id === e.teamId)));
      if (st.mode === "team") {
        h += `<h2>Pick your team</h2><div class="grid3" style="margin:12px 0">${teams.map((t, i) => `<button class="opt ${st.teamPick === i ? "on" : ""}" data-a="f1w:team" data-i="${i}"><b><span class="chip" style="--c:${(st.grid === "fantasy" && st.entries[i].col) || t.col}"></span> ${esc((st.grid === "fantasy" && st.entries[i].n) || t.n)}${st.grid === "fantasy" ? ` <span class="dim">${t.year}</span>` : ""}</b><span>Car ${Math.round(t.pace)} · ${st.grid === "fantasy" ? [0, 1].map(k => slotInfo(st.entries[i], k).n).join(", ") : t.drivers.map(d => (D.drivers[d] || {}).n).join(", ")}</span></button>`).join("")}
          <button class="opt ${st.teamPick === "own" ? "on" : ""}" data-a="f1w:team" data-i="own"><b>➕ Create your own team</b><span>Takes the slowest team's place. Starts mid-pack money, backmarker car.</span></button></div>
          ${st.teamPick === "own" ? `<div class="row wrap"><div><div class="lbl">Team name</div><input data-wz="ownN" value="${esc(st.own.n)}" placeholder="e.g. Apex Racing" maxlength="24"></div><div><div class="lbl">Colour</div><input type="color" data-wz="ownC" value="${st.own.col}" style="width:60px;height:38px;padding:2px"></div>
            <div><div class="lbl">Engine</div><select data-wz="ownE">${[...new Set(teams.map(t => t.eng).filter(Boolean))].map(e => `<option ${st.own.eng === e ? "selected" : ""}>${esc(e)}</option>`).join("")}</select></div></div>` : ""}`;
      } else {
        h += `<h2>Create your driver</h2><div class="row wrap" style="margin:12px 0"><div><div class="lbl">Name</div><input data-wz="dN" value="${esc(st.drv.n)}" placeholder="Your driver's name" maxlength="28"></div>
          <div><div class="lbl">Nationality</div><select data-wz="dNat">${NATS.map(([c, n]) => `<option value="${c}" ${st.drv.nat === c ? "selected" : ""}>${U.flag(c)} ${n}</option>`).join("")}</select></div>
          <div><div class="lbl">Number</div><input data-wz="dNum" type="number" min="2" max="99" value="${st.drv.num}" style="width:80px"></div></div>
          <h3 style="margin:16px 0 8px">Where do you start?</h3>
          <div class="team-pick"><button class="${st.drvTeam == null ? "on" : ""}" style="--c:#555" data-a="f1w:dteam" data-i=""><b>🎲 A backmarker</b><small>The classic route: one of the three slowest teams.</small></button>${teams.map((t, i) => `<button class="${st.drvTeam === i ? "on" : ""}" style="--c:${(st.grid === "fantasy" && st.entries[i].col) || t.col}" data-a="f1w:dteam" data-i="${i}"><b>${esc((st.grid === "fantasy" && st.entries[i].n) || t.n)}${st.grid === "fantasy" ? ` <span class="dim">${t.year}</span>` : ""}</b><small>Car ${Math.round(t.pace)} · ${(st.grid === "fantasy" ? [0, 1].map(k => slotInfo(st.entries[i], k).n) : t.drivers.map(d => (D.drivers[d] || {}).n)).map(n => esc(String(n).split(" ").pop())).join(" & ")}</small></button>`).join("")}</div>
          ${st.drvTeam != null ? (() => { const t = teams[st.drvTeam], names = st.grid === "fantasy" ? [0, 1].map(k => slotInfo(st.entries[st.drvTeam], k).n) : [0, 1].map(k => t.drivers[k] ? (D.drivers[t.drivers[k]] || {}).n : "Empty seat"); return `<div class="row wrap" style="margin-top:12px;gap:8px"><span class="lbl" style="margin:0">You replace</span>${names.map((n, k) => `<button class="btn sm ${st.seat === k ? "pri" : ""}" data-a="f1w:seat" data-k="${k}">${esc(n)}</button>`).join("")}</div>`; })() : ""}
          <div class="row wrap" style="margin-top:12px;gap:8px"><span class="lbl" style="margin:0">Starting level</span><div class="seg">${[[74, "Rookie · 74"], [80, "Experienced · 80"], [86, "Established star · 86"]].map(([v, n]) => `<button class="${(st.lvl || 74) === v ? "on" : ""}" data-a="f1w:lvl" data-v="${v}">${n}</button>`).join("")}</div></div>
          <div class="muted" style="margin-top:8px;font-size:12.5px">A rookie in a top car is a big ask: your teammate sets the bar, and the team's patience depends on how you do against them.</div>`;
      }
      h += `<div class="row" style="margin-top:16px;align-items:flex-start;gap:24px"><div><div class="lbl">Difficulty</div>${GP.diffPicker(st.diff, "f1w:diff", "f1")}</div></div>
        <div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn" data-a="f1w:back">‹ Back</button><button class="btn pri" data-a="f1w:start">Start ›</button></div>`;
    }
    GP.modal(h, "wide");
  }
  document.addEventListener("input", e => {
    if (!wz || !e.target.matches("[data-wz]")) return;
    const k = e.target.dataset.wz, v = e.target.value;
    if (k === "aq") { wz.arch.q = v; const L = document.getElementById("archList"); if (L) L.innerHTML = archRows(); return; }
    if (k === "tname") { wz.entries[+e.target.dataset.i].n = v; return; }
    if (k === "tcol") { const en = wz.entries[+e.target.dataset.i]; en.col = v; const row = e.target.closest(".fg-team"); if (row) row.style.setProperty("--c", v); return; }
    if (k === "ownN") wz.own.n = v; else if (k === "ownC") wz.own.col = v; else if (k === "dN") wz.drv.n = v; else if (k === "dNum") wz.drv.num = +v; else if (k === "save") wz.saveName = v;
  });
  document.addEventListener("change", e => {
    if (!wz || !e.target.matches("[data-wz]")) return;
    const k = e.target.dataset.wz, v = e.target.value;
    if (k === "year") { wz.year = +v; drawWizard(); } else if (k === "addYear") { wz.addYear = +v; drawWizard(); } else if (k === "ownE") wz.own.eng = v; else if (k === "dNat") wz.drv.nat = v;
  });
  // rounds already raced in a season that's still going (so you can jump in "today")
  const liveRounds = y => { const s = D.seasons[y]; if (!s || !s.win) return 0; const n = new Set(s.win.map(w => w.r)).size; return n > 0 && n < s.cal.length ? n : 0; };
  GP.on("f1w:diff", el => { wz.diff = el.dataset.k; drawWizard(); });
  GP.on("f1:diff", el => { const st = S(); st.diff = el.dataset.k; st.ai = null; save(); render(); GP.toast(`Difficulty: ${GP.DIFF[st.diff].n}`); });
  GP.on("f1w:today", el => { wz.today = el.dataset.v === "1"; drawWizard(); });
  function startToday(st, y) {
    const s = D.seasons[y], n = liveRounds(y); if (!n) return;
    const did = d => d + "@" + y, tid = t => t + "@" + y;
    st.round = n;
    s.ds.forEach(([d, p]) => { if (st.drv[did(d)]) st.pts.d[did(d)] = p; });
    s.cs.forEach(([t, p]) => { if (team(st, tid(t))) st.pts.t[tid(t)] = p; });
    s.win.forEach(w => { const r = st.cal[w.r - 1]; if (!r || r.res) return; r.res = { real: 1, order: [{ d: did(w.d), t: tid(w.t), pos: 1, pts: 25, grid: "–", gap: 0 }] }; const d = st.drv[did(w.d)]; if (d) d.st.w++; });
    news(st, `📅 Jumping in at round ${n + 1}, ${st.cal[n].gp}. Points and winners so far are real.`);
  }
  GP.on("f1w:mode", el => { wz.mode = el.dataset.m; drawWizard(); });
  GP.on("f1w:dteam", el => { wz.drvTeam = el.dataset.i === "" ? null : +el.dataset.i; wz.seat = 1; drawWizard(); });
  GP.on("f1w:seat", el => { wz.seat = +el.dataset.k; drawWizard(); });
  GP.on("f1w:lvl", el => { wz.lvl = +el.dataset.v; drawWizard(); });
  GP.on("f1w:grid", el => { wz.grid = el.dataset.g; drawWizard(); });
  GP.on("f1w:next", () => { wz.step++; drawWizard(); });
  GP.on("f1w:back", () => { wz.step--; drawWizard(); });
  GP.on("f1w:add", el => { wz.entries.push({ year: wz.addYear, teamId: el.dataset.t }); drawWizard(); });
  GP.on("f1w:addall", () => { D.seasons[wz.addYear].teams.forEach(t => { if (wz.entries.length < 14 && !wz.entries.some(e => e.year === wz.addYear && e.teamId === t.id)) wz.entries.push({ year: wz.addYear, teamId: t.id }); }); drawWizard(); });
  GP.on("f1w:rm", el => { wz.entries.splice(+el.dataset.i, 1); drawWizard(); });
  GP.on("f1w:team", el => { wz.teamPick = el.dataset.i === "own" ? "own" : +el.dataset.i; if (wz.teamPick === "own" && !wz.own.eng) { const es = D.seasons[wz.grid === "real" ? wz.year : wz.entries[0].year].teams.map(t => t.eng).filter(Boolean); wz.own.eng = es[0] || ""; } drawWizard(); });
  GP.on("f1w:start", () => {
    const w = wz;
    const entries = w.grid === "real" ? D.seasons[w.year].teams.map(t => ({ year: w.year, teamId: t.id })) : w.entries;
    if (w.mode === "team" && w.teamPick == null) { GP.toast("Pick a team first"); return; }
    if (w.mode === "driver" && !w.drv.n.trim()) { GP.toast("Give your driver a name"); return; }
    const st = newState({ mode: w.mode, entries, fantasy: w.grid === "fantasy", calYear: w.year, saveName: w.saveName || (w.mode === "team" ? "My team" : w.drv.n) });
    const slowest = () => st.teams.slice().sort((a, b) => carScore(a.car, "x") - carScore(b.car, "x"))[0];
    if (w.mode === "team") {
      if (w.teamPick === "own") {
        const t = slowest();
        t.n = w.own.n.trim() || "My Racing Team"; t.col = w.own.col; t.eng = w.own.eng; t.src = "own"; t.budget = 110; t.id = "own-" + U.uid();
        t.d.forEach(id => st.drv[id].con.team = t.id);
        st.me.team = t.id;
      } else st.me.team = st.teams[w.teamPick].id;
      st.needSponsor = true;
    } else {
      const lv = w.lvl || 74, me = rookie(st.year, lv); me.n = w.drv.n.trim(); me.ab = surname(me.n).slice(0, 3).toUpperCase(); me.nat = w.drv.nat; me.num = w.drv.num;
      me.age = lv >= 86 ? 27 : lv >= 80 ? 24 : 20; me.pot = lv >= 86 ? 96 : 95; me.cons = lv >= 86 ? 84 : lv >= 80 ? 77 : 70; me.wet = lv >= 86 ? 86 : 78; me.rookie = lv < 80; initAttrs(me, null, lv);
      if (lv >= 80) { me.at.exp = lv >= 86 ? 82 : 66; syncSk(me); }
      st.drv[me.id] = me; st.me.driver = me.id;
      // your chosen seat, or the slower driver at one of the three slowest teams
      const t = w.drvTeam != null && st.teams[w.drvTeam] ? st.teams[w.drvTeam] : U.pick(st.teams.slice().sort((a, b) => carScore(a.car, "x") - carScore(b.car, "x")).slice(0, 3));
      const out = w.drvTeam != null && st.drv[t.d[w.seat == null ? 1 : w.seat]] ? st.drv[t.d[w.seat == null ? 1 : w.seat]] : t.d.map(id => st.drv[id]).sort((a, b) => a.sk - b.sk)[0];
      t.d = t.d.map(id => id === out.id ? me.id : id); st.freeAgents = [out.id]; out.con = null;
      me.con = { team: t.id, until: st.year + (lv >= 80 ? 2 : 1), sal: lv >= 80 ? salaryFor(me.sk) : 1 };
      news(st, me.rookie ? `🪖 ${me.n} makes an F1 debut with ${t.n}!` : `🪖 ${me.n} joins ${t.n}, replacing ${out.n}.`);
    }
    st.diff = w.diff || "normal";
    if (w.grid === "fantasy" && w.equal) { const ks = ["aero", "power", "chassis", "rel"], avg = {}; ks.forEach(k => avg[k] = Math.round(st.teams.reduce((a, t) => a + (t.car[k] || 0), 0) / st.teams.length)); st.teams.forEach(t => Object.assign(t.car, avg)); }
    if (w.grid === "real" && w.today) startToday(st, w.year);
    st.name = w.saveName || st.name;
    wz = null; GP.close(); page = "home"; GP.start("f1", st);
  });

  GP.games.f1 = {
    wizard,
    open(st) { if (st) Object.values(st.drv).forEach(d => { if (!d.at) initAttrs(d, null); }); if (st && !Object.values(st.drv).some(d => d.jr)) addJuniors(st); page = "home"; sub = {}; render(); },
    meta(st) {
      const who = st.mode === "team" ? tname(st, st.me.team) : dname(st, st.me.driver);
      return { name: st.name, sub: `F1 · ${st.mode === "team" ? "Team principal" : "Driver"} · ${who} · ${st.year} R${Math.min(st.round + 1, st.cal.length)}` };
    }
  };
  // for testing in the browser console
  GP._f1 = { newState, makeRace, qualify, simWhole, standings, endSeason, carScore, startRace, simLap, finishRace };
})();
