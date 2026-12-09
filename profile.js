// Formula Corsaro: your driver profile. Name, flag, number and title; a helmet and livery you design; stats, best
// laps and trophies; a rival who keeps score against you; and the podium celebration you pick.
GP.Profile = (() => {
  const { U, ic } = GP, esc = U.esc;
  const NATS = [["AU", "Australia"], ["AT", "Austria"], ["BE", "Belgium"], ["BR", "Brazil"], ["CA", "Canada"], ["CN", "China"], ["DK", "Denmark"], ["FI", "Finland"], ["FR", "France"], ["DE", "Germany"], ["GB", "Great Britain"], ["IN", "India"], ["ID", "Indonesia"], ["IE", "Ireland"], ["IT", "Italy"], ["JP", "Japan"], ["KR", "South Korea"], ["MY", "Malaysia"], ["MX", "Mexico"], ["MC", "Monaco"], ["NL", "Netherlands"], ["NZ", "New Zealand"], ["NO", "Norway"], ["PK", "Pakistan"], ["PH", "Philippines"], ["PL", "Poland"], ["PT", "Portugal"], ["SA", "Saudi Arabia"], ["SG", "Singapore"], ["ZA", "South Africa"], ["ES", "Spain"], ["LK", "Sri Lanka"], ["SE", "Sweden"], ["CH", "Switzerland"], ["TH", "Thailand"], ["AE", "UAE"], ["US", "United States"], ["AR", "Argentina"], ["CO", "Colombia"], ["NG", "Nigeria"], ["KE", "Kenya"], ["EG", "Egypt"], ["VN", "Vietnam"], ["FJ", "Fiji"], ["NP", "Nepal"], ["BD", "Bangladesh"]];
  const flag = c => c ? String.fromCodePoint(...[...c.toUpperCase()].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65)) : "";
  const HPAT = [["solid", "Solid"], ["stripe", "Centre stripe"], ["halo", "Halo ring"], ["chevron", "Chevrons"], ["split", "Split"], ["stars", "Stars"], ["flames", "Flames"]];
  const LPAT = [[0, "Classic"], [1, "Low sides"], [2, "Sidepods"], [3, "Speed stripes"], [4, "Fade"], [5, "Arrow"], [6, "Split"], [7, "Racing stripes"]];
  const CELEB = [["champagne", "Champagne spray"], ["confetti", "Confetti storm"], ["fireworks", "Fireworks"]];
  const DEF = { name: "", nat: "AU", num: 7, title: "Rookie", helmet: { c1: "#f8fafc", c2: "#e10600", pat: "stripe" }, livery: { c1: "#e10600", c2: "#111318", c3: "#f4f5f7", pat: 1, use: false }, asMe: true, celeb: "champagne", rival: null };
  const SDEF = { races: 0, wins: 0, pods: 0, poles: 0, fl: 0, dnf: 0, laps: 0, pts: 0, best: {}, rivW: 0, rivL: 0, badges: {}, bestStop: null, log: [] };
  const P = () => { const s = GP.settings(); s.profile = Object.assign({}, DEF, s.profile || {}); s.profile.helmet = Object.assign({}, DEF.helmet, s.profile.helmet); s.profile.livery = Object.assign({}, DEF.livery, s.profile.livery); return s.profile; };
  const S = () => { const s = GP.settings(); s.pstats = Object.assign({}, SDEF, s.pstats || {}); return s.pstats; };
  const save = () => GP.saveSettings();
  const PTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

  // ---------- trophies ----------
  const BADGES = [
    ["first", "Lights out", "Finish your first race", st => st.races >= 1],
    ["pod1", "On the box", "Finish on the podium", st => st.pods >= 1],
    ["win1", "Race winner", "Win a race", st => st.wins >= 1],
    ["pole", "Pole sitter", "Start a race from pole", st => st.poles >= 1],
    ["fl", "Purple lap", "Set the fastest lap of a race", st => st.fl >= 1],
    ["hat", "Hat-trick", "Pole, win and fastest lap in one race", (st, r) => r && r.grid === 1 && r.pos === 1 && r.fl],
    ["rain", "Rain master", "Win in the wet", (st, r) => r && r.pos === 1 && r.wet],
    ["comeback", "Comeback king", "Win from 8th or lower on the grid", (st, r) => r && r.pos === 1 && r.grid >= 8],
    ["clean", "Clean racer", "Score points with no penalties", (st, r) => r && r.pos <= 10 && !r.pen && !r.dnf],
    ["monaco", "Prince of Monaco", "Win at Monaco", (st, r) => r && r.pos === 1 && r.circuit === "monaco"],
    ["stop", "Perfect stop", "A pit stop under 2.3 seconds", st => st.bestStop != null && st.bestStop < 2.3],
    ["rival", "Rival slayer", "Beat your rival 5 times", st => st.rivW >= 5],
    ["tour", "World tour", "Set a lap time at 10 circuits", st => Object.keys(st.best).length >= 10],
    ["reg", "Regular", "Start 10 races", st => st.races >= 10],
    ["wins10", "Champion material", "Win 10 races", st => st.wins >= 10],
    ["iron", "Iron man", "Start 50 races", st => st.races >= 50]];
  function checkBadges(r) {
    const st = S(), got = [];
    BADGES.forEach(([id, n, , f]) => { if (!st.badges[id] && f(st, r)) { st.badges[id] = Date.now(); got.push(n); } });
    return got;
  }

  // ---------- what the races tell us ----------
  function lap(circuit, t, year) {
    if (!circuit || !(t > 0)) return; const st = S(), k = circuit, b = st.best[k];
    if (!b || t < b.t) { st.best[k] = { t, year: year || null, at: Date.now() }; save(); return true; }
    return false;
  }
  // r: { circuit, title, pos, field, grid, fl, wet, pen, dnf, rival: {name, pos} | null, stops: [secs] }
  function record(r) {
    const st = S(); st.races++; if (r.dnf) st.dnf++; else { if (r.pos === 1) st.wins++; if (r.pos <= 3) st.pods++; if (r.pos <= 10) st.pts += PTS[r.pos - 1] || 0; }
    if (r.grid === 1) st.poles++; if (r.fl) st.fl++;
    (r.stops || []).forEach(t => { if (t > 0 && (st.bestStop == null || t < st.bestStop)) st.bestStop = t; });
    let rv = null;
    if (r.rival && !r.dnf) { const beat = r.rival.dnf || r.pos < r.rival.pos; if (beat) st.rivW++; else st.rivL++; rv = { beat, name: r.rival.name, pos: r.rival.pos, h2h: [st.rivW, st.rivL] }; }
    st.log.unshift({ at: Date.now(), circuit: r.circuit, title: r.title, pos: r.dnf ? null : r.pos, field: r.field }); st.log.length = Math.min(st.log.length, 30);
    const got = checkBadges(r); save();
    return { badges: got, rival: rv };
  }
  // the line the rival says after the race
  function rivalLine(rv) {
    if (!rv) return ""; const n = rv.name.split(" ").pop();
    const win = ["Fair play. You had the pace today.", "Enjoy it. It won't happen again.", "Good race. I'll be back next time."], lose = ["Better luck next time, mate.", "Was that your best? Thought so.", "Same again next week then."];
    const L = rv.beat ? win : lose; return `${n}: "${L[(rv.h2h[0] + rv.h2h[1]) % L.length]}"`;
  }

  // ---------- helmet: painted on a canvas, used on the car and in the designer ----------
  function helmetCanvas(h, w = 256, hgt = 128) {
    const c = document.createElement("canvas"); c.width = w; c.height = hgt; const x = c.getContext("2d");
    x.fillStyle = h.c1; x.fillRect(0, 0, w, hgt); x.fillStyle = h.c2;
    if (h.pat === "stripe") { x.fillRect(0, hgt * .12, w, hgt * .16); x.fillRect(w * .23, 0, w * .06, hgt); x.fillRect(w * .73, 0, w * .06, hgt); }
    else if (h.pat === "halo") { x.fillRect(0, hgt * .45, w, hgt * .2); }
    else if (h.pat === "chevron") { for (let i = 0; i < 8; i++) { x.beginPath(); const cx = i * w / 8; x.moveTo(cx, hgt * .6); x.lineTo(cx + w / 16, hgt * .35); x.lineTo(cx + w / 8, hgt * .6); x.lineTo(cx + w / 8, hgt * .72); x.lineTo(cx + w / 16, hgt * .47); x.lineTo(cx, hgt * .72); x.fill(); } }
    else if (h.pat === "split") { x.fillRect(0, 0, w, hgt * .42); }
    else if (h.pat === "stars") { for (let i = 0; i < 14; i++) { const cx = (i * 53 % w), cy = hgt * (.15 + (i * 37 % 60) / 100), r = 7 + (i % 3) * 3; x.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, rr = k % 2 ? r * .45 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.fill(); } }
    else if (h.pat === "flames") { for (let i = 0; i < 10; i++) { const cx = i * w / 10; x.beginPath(); x.moveTo(cx, hgt); x.quadraticCurveTo(cx + 6, hgt * .55, cx + 12, hgt * .3); x.quadraticCurveTo(cx + 16, hgt * .6, cx + 24, hgt); x.fill(); } }
    return c;
  }
  // a side-on helmet for the designer
  function helmetSVG(h) {
    const id = "hp" + Math.random().toString(36).slice(2, 7), url = helmetCanvas(h, 256, 128).toDataURL();
    return `<svg viewBox="0 0 200 160" class="pf-helmet"><defs><clipPath id="${id}"><path d="M30 110 C 20 50, 80 18, 125 22 C 168 26, 186 62, 182 98 L 182 120 C 182 128, 176 132, 168 132 L 52 132 C 40 132, 32 124, 30 110 Z"/></clipPath>
      <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient></defs>
      <g clip-path="url(#${id})"><image href="${url}" x="10" y="10" width="190" height="130" preserveAspectRatio="none"/><rect x="0" y="0" width="200" height="160" fill="url(#${id}g)"/></g>
      <path d="M96 62 C 120 56, 160 58, 180 70 L 182 96 C 160 92, 124 92, 100 96 Z" fill="#0b0d12" opacity=".92"/><path d="M104 66 C 130 62, 160 63, 176 72" stroke="#fff" stroke-opacity=".35" stroke-width="3" fill="none"/>
      <path d="M30 110 C 20 50, 80 18, 125 22 C 168 26, 186 62, 182 98 L 182 120 C 182 128, 176 132, 168 132 L 52 132 C 40 132, 32 124, 30 110 Z" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="2"/></svg>`;
  }
  // used by the 3D car
  const helmetTex = () => { const p = P(); return p.name || p.helmet.pat !== "stripe" || p.helmet.c1 !== DEF.helmet.c1 ? helmetCanvas(p.helmet) : null; };

  // ---------- the profile page ----------
  let tab = "me";
  function open() {
    GP.Showroom && GP.Showroom.stop(); document.body.className = "pf-on";
    const p = P(), st = S(), app = document.getElementById("app"), D = window.F1DATA, C = (D && D.circuits) || {};
    const seg = (k, cur, opts, sub) => `<div class="seg">${opts.map(([v, n]) => `<button class="${String(cur) === String(v) ? "on" : ""}" data-a="pf:set" data-k="${k}" ${sub ? `data-s="${sub}"` : ""} data-v="${v}">${n}</button>`).join("")}</div>`;
    const titles = ["Rookie"].concat(BADGES.filter(b => st.badges[b[0]]).map(b => b[1]));
    const drv = (() => { const s = D && D.seasons && D.seasons[String(Math.min(2026, new Date().getFullYear()))]; if (!s) return []; const out = []; s.teams.forEach(t => t.drivers.forEach(id => { const d = D.drivers[id]; if (d) out.push([id, d.n, t.n]); })); return out; })();
    const rv = p.rival && drv.find(d => d[0] === p.rival);
    const stat = (n, l) => `<div class="pf-stat"><b>${n}</b><span>${l}</span></div>`;
    const bestRows = Object.entries(st.best).sort((a, b) => (C[a[0]] ? C[a[0]].n : a[0]).localeCompare(C[b[0]] ? C[b[0]].n : b[0]));
    const fmt = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(3).padStart(6, "0")}`; };
    const body = tab === "me" ? `
      <div class="pf-grid">
        <div class="card pf-card"><h3>Driver</h3>
          <label class="pf-f"><span>Name</span><input id="pfName" maxlength="24" value="${esc(p.name)}" placeholder="Your name"></label>
          <div class="pf-row2"><label class="pf-f"><span>Number</span><input id="pfNum" type="number" min="1" max="99" value="${p.num}"></label>
            <label class="pf-f"><span>Nationality</span><select id="pfNat">${NATS.map(([c, n]) => `<option value="${c}" ${c === p.nat ? "selected" : ""}>${flag(c)} ${n}</option>`).join("")}</select></label></div>
          <label class="pf-f"><span>Title under your name</span><select id="pfTitle">${titles.map(t => `<option ${t === p.title ? "selected" : ""}>${esc(t)}</option>`).join("")}</select><small>Win trophies to unlock more titles.</small></label>
          <div class="set-row"><div class="grow"><b>Race as me in Free roam</b><span>Your name, number and helmet on whichever car you pick</span></div>${seg("asMe", p.asMe, [[true, "On"], [false, "Off"]])}</div>
        </div>
        <div class="card pf-card"><h3>Helmet</h3><div class="pf-hwrap">${helmetSVG(p.helmet)}</div>
          <div class="pf-cols"><label>Main <input type="color" data-pf="helmet.c1" value="${p.helmet.c1}"></label><label>Design <input type="color" data-pf="helmet.c2" value="${p.helmet.c2}"></label></div>
          ${seg("pat", p.helmet.pat, HPAT, "helmet")}</div>
        <div class="card pf-card"><h3>Livery</h3><div class="pf-car" style="--c1:${p.livery.c1};--c2:${p.livery.c2}"><canvas id="pfCar" width="520" height="150"></canvas></div>
          <div class="pf-cols"><label>Main <input type="color" data-pf="livery.c1" value="${p.livery.c1}"></label><label>Accent <input type="color" data-pf="livery.c2" value="${p.livery.c2}"></label><label>Pinstripe <input type="color" data-pf="livery.c3" value="${p.livery.c3 || "#f4f5f7"}"></label></div>
          ${seg("pat", p.livery.pat, LPAT, "livery")}
          <div class="set-row"><div class="grow"><b>Use my livery in Free roam</b><span>Instead of the team's colours</span></div>${seg("use", p.livery.use, [[true, "On"], [false, "Off"]], "livery")}</div></div>
        <div class="card pf-card"><h3>Rival</h3><p class="dim" style="margin:0 0 10px;font-size:13px">Pick a driver. Whenever they're in your race, they keep score against you, and they'll have something to say about it.</p>
          <select id="pfRival"><option value="">No rival</option>${drv.map(([id, n, t]) => `<option value="${id}" ${id === p.rival ? "selected" : ""}>${esc(n)} · ${esc(t)}</option>`).join("")}</select>
          ${rv ? `<div class="pf-h2h"><div><b>${st.rivW}</b><span>You</span></div><i>vs</i><div><b>${st.rivL}</b><span>${esc(rv[1].split(" ").pop())}</span></div></div>` : ""}
          <h3 style="margin-top:18px">Podium celebration</h3>${seg("celeb", p.celeb, CELEB)}</div>
      </div>` : tab === "stats" ? `
      <div class="pf-stats">${stat(st.races, "Races")}${stat(st.wins, "Wins")}${stat(st.pods, "Podiums")}${stat(st.poles, "Poles")}${stat(st.fl, "Fastest laps")}${stat(st.pts, "Points")}${stat(st.dnf, "DNFs")}${stat(st.bestStop ? st.bestStop.toFixed(2) + "s" : "–", "Best pit stop")}</div>
      <div class="pf-grid two"><div class="card"><h3>Best laps</h3>${bestRows.length ? `<table class="tbl"><tbody>${bestRows.map(([k, b]) => `<tr><td>${esc((C[k] && C[k].n) || k)}</td><td class="num">${fmt(b.t)}</td><td class="dim">${b.year && b.year < 2026 ? b.year + " car" : ""}</td></tr>`).join("")}</tbody></table>` : `<p class="dim">Drive a lap anywhere and it shows up here.</p>`}</div>
        <div class="card"><h3>Recent races</h3>${st.log.length ? `<table class="tbl"><tbody>${st.log.slice(0, 12).map(l => `<tr><td>${esc(l.title || (C[l.circuit] && C[l.circuit].n) || l.circuit)}</td><td class="num">${l.pos ? "P" + l.pos : "DNF"}</td><td class="dim">${new Date(l.at).toLocaleDateString()}</td></tr>`).join("")}</tbody></table>` : `<p class="dim">No races yet.</p>`}</div></div>` : `
      <div class="pf-badges">${BADGES.map(([id, n, d]) => `<div class="pf-badge ${st.badges[id] ? "on" : ""}"><div class="bi">${ic(st.badges[id] ? "trophy" : "lock")}</div><b>${esc(n)}</b><span>${esc(d)}</span>${st.badges[id] ? `<em>${new Date(st.badges[id]).toLocaleDateString()}</em>` : ""}</div>`).join("")}</div>`;
    app.innerHTML = `<div class="pf">
      <div class="pf-top"><button class="btn ghost" data-a="pf:back">${ic("home")} Home</button>
        <div class="pf-id">${helmetSVG(p.helmet)}<div><div class="pf-nm">${esc(p.name || "Your name")}<span class="pf-num">${p.num}</span></div><div class="pf-sub">${flag(p.nat)} ${esc((NATS.find(n => n[0] === p.nat) || [, ""])[1])} · <b>${esc(p.title)}</b> · ${Object.keys(st.badges).length}/${BADGES.length} trophies</div></div></div>
        <div class="seg pf-tabs">${[["me", "Profile"], ["stats", "Stats"], ["trophies", "Trophies"]].map(([k, n]) => `<button class="${tab === k ? "on" : ""}" data-a="pf:tab" data-k="${k}">${n}</button>`).join("")}</div></div>
      ${body}</div>`;
    const cv = document.getElementById("pfCar"); if (cv) drawCar(cv, p.livery, p);
  }
  // the car from above, in your livery
  function drawCar(cv, L, p) {
    const x = cv.getContext("2d"), W = cv.width, H = cv.height; x.clearRect(0, 0, W, H); const cy = H / 2;
    const body = () => { x.beginPath(); x.moveTo(40, cy - 6); x.lineTo(150, cy - 10); x.lineTo(210, cy - 30); x.lineTo(330, cy - 34); x.lineTo(400, cy - 18); x.lineTo(470, cy - 12); x.lineTo(470, cy + 12); x.lineTo(400, cy + 18); x.lineTo(330, cy + 34); x.lineTo(210, cy + 30); x.lineTo(150, cy + 10); x.lineTo(40, cy + 6); x.closePath(); };
    x.fillStyle = "#16181d"; [[95, cy - 52], [95, cy + 30], [395, cy - 56], [395, cy + 32]].forEach(([wx, wy]) => { x.beginPath(); x.roundRect(wx, wy, 56, 22, 6); x.fill(); });
    x.fillStyle = "#1d2026"; x.fillRect(20, cy - 58, 26, 116); x.fillRect(470, cy - 50, 30, 100);
    x.save(); body(); x.clip(); x.fillStyle = L.c1; x.fillRect(0, 0, W, H); x.fillStyle = L.c2;
    const pt = +L.pat;
    // the same patterns the 3D car is painted with (seen from above)
    const c3 = L.c3 || "#f4f5f7";
    if (pt === 4) { const gr = x.createLinearGradient(330, 0, 150, 0); gr.addColorStop(0, L.c1); gr.addColorStop(1, L.c2); x.fillStyle = gr; x.fillRect(0, 0, 330, H); x.fillStyle = c3; x.save(); x.translate(240, cy); x.rotate(.25); x.fillRect(-3, -60, 6, 120); x.restore(); }
    else if (pt === 5) { [-1, 1].forEach(sd => { x.beginPath(); x.moveTo(330, cy + sd * 32); x.lineTo(150, cy + sd * 22); x.lineTo(150, cy + sd * 42); x.closePath(); x.fill(); x.strokeStyle = c3; x.lineWidth = 3; x.stroke(); }); x.fillStyle = c3; x.fillRect(440, 0, 60, H); }
    else if (pt === 6) { x.fillRect(0, cy - 60, 400, 26); x.fillRect(0, cy + 34, 400, 26); x.fillStyle = c3; x.fillRect(0, cy - 35, 400, 3); x.fillRect(0, cy + 32, 400, 3); x.fillStyle = L.c2; x.fillRect(445, 0, 60, H); }
    else if (pt === 7) { x.fillStyle = c3; x.fillRect(60, cy - 9, 420, 5); x.fillRect(60, cy + 4, 420, 5); x.fillStyle = L.c2; x.fillRect(450, 0, 60, H); }
    else if (pt === 1) { x.fillRect(0, cy - 40, 330, 14); x.fillRect(0, cy + 26, 330, 14); x.fillRect(0, 0, 70, H); }
    else if (pt === 2) { x.fillRect(200, cy - 40, 130, 18); x.fillRect(200, cy + 22, 130, 18); x.fillRect(330, cy - 6, 140, 12); }
    else if (pt === 3) { for (let i = 0; i < 9; i++) { x.beginPath(); const sx = 180 + i * 26; x.moveTo(sx, cy - 40); x.lineTo(sx + 10, cy - 40); x.lineTo(sx - 20, cy + 40); x.lineTo(sx - 30, cy + 40); x.fill(); } }
    else { x.fillRect(0, 0, 60, H); x.fillRect(150, cy - 3, 320, 6); }
    x.restore(); body(); x.strokeStyle = "rgba(0,0,0,.4)"; x.lineWidth = 2; x.stroke();
    x.fillStyle = "#0b0d12"; x.beginPath(); x.ellipse(300, cy, 26, 13, 0, 0, Math.PI * 2); x.fill();
    const hc = helmetCanvas(p.helmet, 64, 32); x.save(); x.beginPath(); x.arc(302, cy, 11, 0, Math.PI * 2); x.clip(); x.drawImage(hc, 291, cy - 11, 22, 22); x.restore();
    x.fillStyle = "#fff"; x.font = "800 22px 'Titillium Web', sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(p.num), 430, cy + 1);
  }
  const upd = fn => { const p = P(); fn(p); save(); open(); };
  GP.on("pf:open", () => { tab = "me"; open(); });
  GP.on("pf:back", () => { document.body.className = ""; GP.home(); });
  GP.on("pf:tab", el => { tab = el.dataset.k; open(); });
  GP.on("pf:set", el => upd(p => { let v = el.dataset.v; v = v === "true" ? true : v === "false" ? false : v !== "" && !isNaN(+v) ? +v : v; if (el.dataset.s) p[el.dataset.s][el.dataset.k] = v; else p[el.dataset.k] = v; }));
  document.addEventListener("change", e => {
    if (!document.querySelector(".pf")) return; const t = e.target, p = P();
    if (t.id === "pfName") p.name = t.value.trim().slice(0, 24); else if (t.id === "pfNum") p.num = U.clamp(Math.round(+t.value || 1), 1, 99); else if (t.id === "pfNat") p.nat = t.value; else if (t.id === "pfTitle") p.title = t.value; else if (t.id === "pfRival") p.rival = t.value || null;
    else if (t.dataset.pf) { const [a, b] = t.dataset.pf.split("."); p[a][b] = t.value; } else return;
    save(); open();
  });
  // live colour preview while dragging the picker
  document.addEventListener("input", e => { const t = e.target; if (!t.dataset || !t.dataset.pf || !document.querySelector(".pf")) return; const p = P(), [a, b] = t.dataset.pf.split("."); p[a][b] = t.value; document.querySelectorAll(".pf-hwrap").forEach(w => w.innerHTML = helmetSVG(p.helmet)); const cv = document.getElementById("pfCar"); if (cv) drawCar(cv, p.livery, p); });

  // what the rest of the game asks for
  const rivalName = () => { const p = P(), D = window.F1DATA; return p.rival && D && D.drivers[p.rival] ? D.drivers[p.rival].n : null; };
  return { get: P, stats: S, record, lap, rivalLine, rivalName, helmetTex, helmetCanvas, flag, open, BADGES, CELEB };
})();
