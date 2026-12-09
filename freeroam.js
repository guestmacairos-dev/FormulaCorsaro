// Formula Corsaro: Free roam. Drive any of the real circuits (today's calendar and the classics) in any of this year's
// cars, alone, on a hot lap, or in a quick race against the current grid. Nothing here touches your saves.
(function () {
  "use strict";
  const U = GP.U, esc = U.esc;
  const D = () => window.F1DATA, TR = () => window.F1TRACKS || {};
  const YEAR = () => Math.max(...D().years);
  const NEUTRAL = { easy: 1.25, normal: 1.15, hard: 1.10, legend: 1.06 };
  // AI level 0-110 to how close the rivals run to the perfect lap (your typical lap is about 1.15x it)
  const aiNeutral = L => L >= 100 ? 1.06 - (L - 100) * .004 : L >= 80 ? 1.12 - (L - 80) * .003 : L >= 50 ? 1.2 - (L - 50) * .00267 : 1.4 - L * .004;
  const aiN = L => `${L} · ${L >= 105 ? "Alien" : L >= 95 ? "Elite" : L >= 80 ? "Pro" : L >= 60 ? "Club" : L >= 30 ? "Amateur" : "Rookie"}`;
  const S = () => { const s = GP.settings(); s.fr = Object.assign({ track: "silverstone", team: 0, drv: 0, mode: "free", laps: 5, start: "mid", tod: "auto", wet: false, diff: "normal", filt: "cal", q: "", year: 0, players: 1, team2: 1, formation: true, pitMode: "auto", ai: null }, s.fr || {}); if (s.fr.ai == null) s.fr.ai = { easy: 60, normal: 80, hard: 95, legend: 105 }[s.fr.diff] || 80; return s.fr; };
  const save = () => GP.saveSettings();
  const yearOf = () => { const y = S().year; return y && D().seasons[y] ? y : YEAR(); };
  const teams = () => D().seasons[yearOf()].teams;
  const ERA_N = y => y >= 2026 ? "2026 rules: active aero, Overtake Mode" : y >= 2022 ? "ground-effect era" : y >= 2017 ? "wide, high-downforce era" : y >= 2014 ? "turbo-hybrid era" : y >= 2009 ? "V8, DRS from 2011" : y >= 1994 ? "V10s and raised noses" : y >= 1983 ? "turbo era: huge power, little grip" : y >= 1967 ? "wings and wedges, ground effect from 1977" : "front-engined, skinny tyres, drum brakes";
  const calIds = () => D().seasons[YEAR()].cal.map(r => r.c);
  const look = t => { const L = yearOf() >= 2022 && GP.LIVERY && GP.LIVERY[t.id]; return L ? { col: L.col, accent: L.acc, tri: L.tri, fin: L.fin, pat: L.pat, name: t.n } : { col: t.col, name: t.n }; };
  const cname = id => (D().circuits[id] || {}).n || (TR()[id] || {}).n || id;
  // a little outline of each circuit
  function outline(id) {
    const T = TR()[id]; if (!T) return "";
    const p = T.p.filter((_, i) => i % Math.max(1, Math.floor(T.p.length / 140)) === 0);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; p.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
    const s = Math.max(x1 - x0, y1 - y0) || 1, W = 100, H = 64, k = Math.min(W / (x1 - x0 || 1), H / (y1 - y0 || 1)) * .9, ox = (W - (x1 - x0) * k) / 2, oy = (H - (y1 - y0) * k) / 2;
    return `<svg viewBox="0 0 ${W} ${H}" class="fr-trk"><polyline points="${p.map(([x, y]) => `${(ox + (x - x0) * k).toFixed(1)},${(oy + (y1 - y) * k).toFixed(1)}`).join(" ")}" /></svg>`;
  }
  function draw() {
    const f = S(), ids = Object.keys(TR()), cal = calIds(), E = id => (GP.Env ? GP.Env.get(id) : {});
    const q = (f.q || "").toLowerCase();
    let list = f.filt === "cal" ? cal.filter(id => TR()[id]) : f.filt === "street" ? ids.filter(id => E(id).street) : f.filt === "night" ? ids.filter(id => E(id).night) : f.filt === "classic" ? ids.filter(id => !cal.includes(id) && !(D().circuits[id] || {}).concept) : f.filt === "future" ? ids.filter(id => (D().circuits[id] || {}).concept) : ids;
    list = [...new Set(list)].filter(id => !q || (cname(id) + " " + ((D().circuits[id] || {}).place || "")).toLowerCase().includes(q));
    const ts = teams(), t = ts[f.team] || ts[0], dr = t.drivers.map(d => D().drivers[d] || { n: d });
    const seg = (key, cur, opts) => `<div class="seg">${opts.map(([v, n]) => `<button class="${String(cur) === String(v) ? "on" : ""}" data-a="fr:set" data-k="${key}" data-v="${v}">${n}</button>`).join("")}</div>`;
    const tr = TR()[f.track], c = D().circuits[f.track] || {};
    const m = GP.modal(`<div class="fr">
      <div class="row"><h2>🏁 Free roam</h2><span class="muted" style="margin-left:8px">Any real circuit, any ${YEAR()} car. Nothing here affects your saves.</span><div class="grow"></div><button class="btn sm" data-a="gp:close">Close</button></div>
      <div class="row wrap" style="gap:8px;margin:12px 0 10px">${seg("filt", f.filt, [["cal", `${YEAR()} calendar`], ["all", `All ${ids.length}`], ["street", "Street"], ["night", "Night races"], ["classic", "Classics"], ["future", "Future (concept)"]])}
        <input data-fr="q" value="${esc(f.q || "")}" placeholder="Search circuits…" style="width:190px"></div>
      <div class="fr-grid">${list.map(id => { const C = D().circuits[id] || {}, en = E(id); return `<button class="fr-card ${id === f.track ? "on" : ""}" data-a="fr:track" data-k="${id}">${outline(id)}<b>${U.flag(C.nat)} ${esc(cname(id))}</b><small>${esc(C.place || "")} · ${(TR()[id].len / 1000).toFixed(2)} km${en.street ? " · street" : ""}${C.concept ? " · concept" : ""}${en.night ? " · 🌙" : ""}</small></button>`; }).join("") || `<div class="dim">No circuits match.</div>`}</div>
      <div class="grid2" style="margin-top:14px;gap:12px">
        <div class="card"><div class="row" style="margin-bottom:8px"><h3 style="margin:0">Car</h3><div class="grow"></div><span class="lbl" style="margin:0">Season</span><select data-fr="year">${D().years.slice().reverse().map(y => `<option value="${y}" ${y === yearOf() ? "selected" : ""}>${y}</option>`).join("")}</select></div>
          <div class="dim" style="font-size:12px;margin:-2px 0 8px">${yearOf()} cars: ${ERA_N(yearOf())}. They drive like it, too.</div><div class="row wrap" style="gap:6px">${ts.map((x, i) => `<button class="drvchip ${i === f.team ? "cus" : ""}" data-a="fr:team" data-i="${i}"><span class="chip" style="--c:${x.col}"></span>${esc(x.n)}</button>`).join("")}</div>
          <div class="row wrap" style="gap:6px;margin-top:10px"><span class="lbl" style="margin:0">Driver</span>${dr.map((d, i) => `<button class="btn sm ${i === f.drv ? "pri" : ""}" data-a="fr:set" data-k="drv" data-v="${i}">${U.flag(d.nat)} ${esc(d.n)}</button>`).join("")}</div></div>
        <div class="card"><h3>Session</h3>
          <div class="set-row"><div class="grow"><b>Mode</b><span>${f.mode === "free" ? "Drive as long as you like, laps are timed" : f.mode === "hot" ? "Three timed laps with a ghost of your best" : "A race against the whole grid"}</span></div>${seg("mode", f.mode, [["free", "Free drive"], ["hot", "Hot lap"], ["race", "Quick race"]])}</div>
          ${f.mode === "race" ? `<div class="set-row"><div class="grow"><b>Laps</b></div>${seg("laps", f.laps, [[3, "3"], [5, "5"], [10, "10"], [.25, "25%"], [1, "Full"]])}</div>
          <div class="set-row"><div class="grow"><b>Start from</b></div>${seg("start", f.start, [["pole", "Pole"], ["mid", "Midfield"], ["back", "Back"]])}</div>
          <div class="set-row"><div class="grow"><b>Assists and hints</b></div>${seg("diff", f.diff, [["easy", "Easy"], ["normal", "Normal"], ["hard", "Hard"], ["legend", "Legend"]])}</div>
          <div class="set-row"><div class="grow"><b>AI level <span id="frAiV" style="color:#a78bfa">${aiN(f.ai)}</span></b><span>0 Rookie · 50 Club · 80 Pro · 100 Elite · 110 Alien. Lower levels make more mistakes and defend less.</span></div><input type="range" min="0" max="110" step="1" value="${f.ai}" data-fr="ai" style="width:220px;accent-color:#a78bfa"></div>
          <div class="set-row"><div class="grow"><b>Players</b><span>${f.players === 2 ? "Split-screen: player 1 on W A S D (P to pit), player 2 on the arrow keys or a controller (/ or X to pit)" : "Just you"}</span></div>${seg("players", f.players, [[1, "1 player"], [2, "2 players"]])}</div>
          ${f.players === 2 ? `<div class="set-row"><div class="grow"><b>Player 2's car</b></div><div class="row wrap" style="gap:5px;justify-content:flex-end">${ts.map((x, i) => `<button class="drvchip ${i === f.team2 ? "cus" : ""}" data-a="fr:set" data-k="team2" data-v="${i}"><span class="chip" style="--c:${x.col}"></span>${esc(x.n)}</button>`).join("")}</div></div>` : ""}
          <div class="set-row"><div class="grow"><b>Pit stops</b><span>Drive in yourself: press L for the limiter at the line and stop in your box</span></div>${seg("pitMode", f.pitMode || "auto", [["auto", "Assisted"], ["manual", "Drive in yourself"]])}</div>
          <div class="set-row"><div class="grow"><b>Formation lap</b><span>One slow lap to warm the tyres before the lights (Enter skips it)</span></div>${seg("formation", f.formation, [[true, "On"], [false, "Off"]])}</div>` : ""}
          <div class="set-row"><div class="grow"><b>Time of day</b><span>Auto: as it's raced (Singapore, Las Vegas, Bahrain… at night)</span></div>${seg("tod", f.tod, [["auto", "Auto"], ["day", "Day"], ["sunset", "Sunset"], ["night", "Night"]])}</div>
          <div class="set-row"><div class="grow"><b>Weather</b><span>${f.wet === "dyn" ? "Rain can arrive, get heavier and dry out during the session" : ""}</span></div>${seg("wet", f.wet, [[false, "Dry"], [true, "Wet"], ["dyn", "Changing"]])}</div></div>
      </div>
      <div class="row" style="margin-top:14px"><div class="muted">${tr ? `${U.flag(c.nat)} <b>${esc(cname(f.track))}</b> · ${esc(c.place || "")} · ${(tr.len / 1000).toFixed(3)} km` : ""}</div><div class="grow"></div><button class="btn ghost" data-a="fr:opts">Driving settings</button><button class="btn pri" data-a="fr:go">Drive ›</button></div>
    </div>`, "wide");
    return m;
  }
  function go() {
    const f = S(), ts = teams(), t = ts[f.team] || ts[0], T = TR()[f.track]; if (!T) return;
    const did = t.drivers[f.drv] || t.drivers[0], me = D().drivers[did] || { n: "You", ab: "YOU", num: 1 }, L = look(t), lenKm = T.len / 1000;
    const tod = f.tod === "auto" ? undefined : f.tod, title = `${cname(f.track)} · ${f.mode === "race" ? "Quick race" : f.mode === "hot" ? "Hot lap" : "Free roam"}`;
    const yr = yearOf(), base = { circuit: f.track, lenKm, car: t.car, col: t.col, look: L, num: me.num, pat: f.team, boxI: Math.min(f.team, 11), driverName: me.n, title: title + (yr < YEAR() ? ` · ${yr} cars` : ""), wet: f.wet === true, weather: f.wet === "dyn" ? "dyn" : f.wet === true ? "wet" : "dry", formation: f.mode === "race" && f.formation !== false, pitMode: f.pitMode || undefined, diff: f.diff, tod, year: yr < YEAR() ? yr : undefined };
    // your profile: race as yourself (name, number, helmet), and in your own livery if you've switched that on
    const PF = GP.Profile && GP.Profile.get();
    if (PF && PF.asMe && PF.name) { base.driverName = PF.name; base.num = PF.num; } else base.myHelmet = false;
    if (PF && PF.livery.use) base.look = Object.assign({}, base.look, { col: PF.livery.c1, accent: PF.livery.c2, tri: PF.livery.c3, pat: PF.livery.pat }), base.col = PF.livery.c1;
    GP.close();
    if (f.mode !== "race") { GP.Track.drive(Object.assign(base, { mode: f.mode === "hot" ? "quali" : "practice", max: 3, onDone: r => { if (r && r.best) GP.toast(`Best lap ${fmtT(r.best)} · ${(r.best / r.opt * 100).toFixed(1)}% of perfect`); open(); } })); return; }
    // quick race: the whole grid, ordered by pace (car and driver), with you where you chose to start
    const full = Math.round(305 / lenKm), laps = f.laps < 1.5 ? Math.max(2, Math.round(full * f.laps)) : f.laps;
    const paceOf = (tm, r) => 90 + (100 - (tm.pace * .65 + r * .35)) * .12 + U.gauss() * .08;
    let grid = [];
    ts.forEach((tm, ti) => tm.drivers.forEach((d, k) => { const x = D().drivers[d] || { n: d }, mine = ti === f.team && d === did;
      grid.push({ d, ab: x.ab || x.n.slice(0, 3).toUpperCase(), name: x.n, col: tm.col, car: tm.car, pace: paceOf(tm, mine ? Math.max(tm.dr[k] || 80, 84) : tm.dr[k] || 80), tyre: "M", ti: Math.min(ti, 11), num: x.num, look: look(tm), mine }); }));
    if (grid.length > 26) { const me = grid.find(g => g.mine); grid = grid.filter(g => !g.mine).sort((a, b) => a.pace - b.pace).slice(0, 25).concat([me]); } // old seasons had huge entry lists
    grid.sort((a, b) => a.pace - b.pace);
    const mi = grid.findIndex(g => g.mine), [mg] = grid.splice(mi, 1), at0 = f.start === "pole" ? 0 : f.start === "back" ? grid.length : Math.floor(grid.length / 2); grid.splice(at0, 0, mg);
    // player 2 lines up right next to player 1, in a car from the team they picked
    if (f.players === 2) { const t2 = ts[f.team2] || ts[(f.team + 1) % ts.length], d2 = t2.drivers.find(d => d !== did) || t2.drivers[0], j = grid.findIndex(g => g.d === d2), x2 = D().drivers[d2] || { n: d2 };
      const g2 = j >= 0 ? grid.splice(j, 1)[0] : { d: d2, ab: x2.ab || "P2", name: x2.n, col: t2.col, car: t2.car, pace: 90, tyre: "M", ti: Math.min(ts.indexOf(t2), 11), num: x2.num, look: look(t2) };
      g2.mine2 = true; g2.car = t2.car; g2.col = t2.col; g2.look = look(t2); grid.splice(grid.findIndex(g => g.mine) + 1, 0, g2); }
    GP.Track.drive(Object.assign(base, { mode: "race", laps, fullLaps: full, tyre: "M", grid, neutral: f.ai != null ? aiNeutral(f.ai) : NEUTRAL[f.diff] || 1.15, aiLevel: f.ai,
      onDone: r => { if (r) { const pos = r.order.findIndex(x => x.mine) + 1, mine = r.order.find(x => x.mine); if (f.players === 2) { const p2 = r.order.findIndex(x => x.mine2) + 1; GP.toast(pos < p2 ? `Player 1 wins the battle: P${pos} vs P${p2}` : `Player 2 wins the battle: P${p2} vs P${pos}`); } else GP.toast(mine.out ? "You retired" : pos === 1 ? "🏆 You won!" : `You finished P${pos}`); } open(); } }));
  }
  const fmtT = t => { const m = Math.floor(t / 60), s = t - m * 60; return (m ? m + ":" : "") + (s < 10 && m ? "0" : "") + s.toFixed(3); };
  function open() { draw(); }
  GP.on("fr:open", () => open());
  GP.on("fr:track", el => { S().track = el.dataset.k; save(); draw(); });
  GP.on("fr:team", el => { const f = S(); f.team = +el.dataset.i; f.drv = 0; save(); draw(); });
  document.addEventListener("input", e => { const k = e.target.dataset && e.target.dataset.fr; if (!k) return; const f = S(); f[k] = +e.target.value; save(); const l = document.getElementById("frAiV"); if (l && k === "ai") l.textContent = aiN(f.ai); });
  // driving settings (the same ones as in a career): assists, controller and wheel, voice, ghost
  let optsOpen = false;
  function drawOpts() {
    const g = Object.assign({}, GP.Track.cfgDefaults, GP.settings().f1 || {}), sg = (k, cur, opts) => `<div class="seg">${opts.map(([v, n]) => `<button class="${String(cur) === String(v) ? "on" : ""}" data-a="fr:gset" data-k="${k}" data-v="${v}">${n}</button>`).join("")}</div>`;
    const row = (b, sub, c) => `<div class="set-row"><div class="grow"><b>${b}</b>${sub ? `<span>${sub}</span>` : ""}</div>${c}</div>`;
    const vs = GP.Track_voices ? GP.Track_voices() : [];
    GP.modal(`<div class="fr"><div class="row"><h2 style="margin:0">Driving settings</h2><div class="grow"></div><button class="btn ghost" data-a="fr:open">‹ Back</button></div>
      <div class="set-list" style="margin-top:12px">
      ${row("Braking assist", "", sg("brakeAssist", g.brakeAssist, [["auto", "Auto"], ["off", "Off"], ["low", "Low"], ["full", "Full"]]))}
      ${row("ABS", "", sg("abs", g.abs, [[true, "On"], [false, "Off"]]))}
      ${row("Traction control", "", sg("tc", g.tc, [["full", "Full"], ["medium", "Medium"], ["off", "Off"]]))}
      ${row("Racing line", "", sg("line", g.line, [["auto", "Auto"], ["full", "Full"], ["corners", "Corners"], ["off", "Off"]]))}
      ${row("Steering deadzone", "", sg("padDead", g.padDead != null ? g.padDead : .08, [[0, "0%"], [.04, "4%"], [.08, "8%"], [.14, "14%"], [.2, "20%"]]))}
      ${row("Steering sensitivity", "", sg("padSens", g.padSens != null ? g.padSens : 1, [[.7, "70%"], [.85, "85%"], [1, "100%"], [1.2, "120%"], [1.4, "140%"]]))}
      ${row("Steering linearity", "", sg("padLin", g.padLin != null ? g.padLin : 1.4, [[1, "Linear"], [1.4, "Soft"], [1.8, "Softer"], [2.2, "Very soft"]]))}
      ${row("Pedals", "A steering wheel's pedals usually come through as axes", sg("pedals", g.pedals || "triggers", [["triggers", "Triggers"], ["axes", "Wheel pedals"]]))}
      ${g.pedals === "axes" ? row("Throttle axis", "", sg("thrAxis", g.thrAxis != null ? g.thrAxis : 2, [0, 1, 2, 3, 4, 5].map(i => [i, i]))) + row("Brake axis", "", sg("brkAxis", g.brkAxis != null ? g.brkAxis : 3, [0, 1, 2, 3, 4, 5].map(i => [i, i]))) + row("Pedal direction", "", sg("pedInv", g.pedInv !== false, [[true, "Pressed = -1"], [false, "Pressed = +1"]])) : ""}
      ${row("Rumble", "", sg("rumble", g.rumble !== false, [[true, "On"], [false, "Off"]]))}
      ${row("Best-lap ghost", "Race your saved best lap in free practice and hot laps", sg("ghost", g.ghost !== false, [[true, "On"], [false, "Off"]]))}
      ${row("Engineer's voice", "", sg("voice", g.voice !== false, [[true, "On"], [false, "Text only"]]))}
      ${vs.length ? row("Voice", vs[0].q >= 25 ? "Premium and Enhanced voices sound the most natural" : "For a natural voice, download a Premium or Enhanced English voice on your Mac (System Settings › Accessibility › Spoken Content › System voice › Manage Voices)", `<select data-a2="f1:voice">${[["", "Best available"]].concat(vs.slice(0, 40).map(v => [v.name, v.name + " (" + v.lang + ")"])).map(([v, n]) => `<option value="${esc(v)}" ${(g.voiceName || "") === v ? "selected" : ""}>${esc(n)}</option>`).join("")}</select><button class="btn sm ghost" data-a="f1:voicetest">Test</button>`) : ""}
      ${row("Team radio from other drivers", "", sg("teamRadio", g.teamRadio !== false, [[true, "On"], [false, "Off"]]))}
      </div></div>`);
  }
  GP.on("fr:opts", () => drawOpts());
  GP.on("fr:gset", el => { let v = el.dataset.v; v = v === "true" ? true : v === "false" ? false : v !== "" && !isNaN(+v) ? +v : v; const set = GP.settings(); set.f1 = Object.assign({}, set.f1 || {}, { [el.dataset.k]: v }); GP.saveSettings(); drawOpts(); });
  GP.on("fr:set", el => { const f = S(), k = el.dataset.k; let v = el.dataset.v; v = v === "true" ? true : v === "false" ? false : v !== "" && !isNaN(+v) ? +v : v; f[k] = v; save(); draw(); });
  GP.on("fr:go", () => go());
  document.addEventListener("change", e => { if (e.target.dataset && e.target.dataset.fr === "year") { const f = S(); f.year = +e.target.value; f.team = 0; f.drv = 0; save(); draw(); } });
  document.addEventListener("input", e => { if (e.target.dataset && e.target.dataset.fr === "q") { S().q = e.target.value; save(); const pos = e.target.selectionStart; draw(); const i = document.querySelector('[data-fr="q"]'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } } });
  GP.FreeRoam = { open };
})();
