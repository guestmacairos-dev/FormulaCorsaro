// Formula Corsaro: your own logos and photos.
// You add the image files (drag them in, or pick a folder or zip). The app works out from each file name
// which club, F1 team, driver or player it belongs to. Anything without a picture gets a generated crest or initials.
(() => {
  const U = GP.U, esc = U.esc;
  const EXT = /\.(png|jpe?g|webp|svg|gif)$/i;
  let files = (window.GP_IMAGES || []).slice();
  const mem = {};                 // browser preview only: file name -> data URL
  let map = {}, unmatched = [], open = false, ui = { tab: "club", lg: null, all: false, q: "" };
  const manual = () => { const s = GP.settings(); return (s.imgMap = s.imgMap || {}); };

  // ---------- names ----------
  const norm = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/ß/g, "ss").replace(/[øö]/g, "o").replace(/æ/g, "ae").replace(/ı/g, "i").replace(/ł/g, "l").replace(/đ/g, "d").replace(/ğ/g, "g").replace(/ş/g, "s")
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
  const GEN = new Set("fc f c cf sc afc ac sv ssc cd club de del da do dos futbol football calcio the sk fk jk bk cp sl ud rcd sfc kv sa as us ca se ec cr fbc bv vfb vfl tsg rc ogc losc fsv ksc krc rsc kaa kas scr fk and team f1 formula one clube futebol sport sociedade esportiva regatas balompie associazione sportiva".split(" "));
  const ALIAS = { "Inter Milan": ["Internazionale Milano"], "Olympique Lyon": ["Olympique Lyonnais"], "Sporting CP": ["Sporting Clube de Portugal", "Sporting Lisbon"], "Bayern Munich": ["Bayern Munchen"], "Atlético de Madrid": ["Atletico Madrid"], "Manchester United": ["Man Utd", "Man United"], "Manchester City": ["Man City"], "Paris Saint-Germain": ["PSG"], "Tottenham Hotspur": ["Spurs"], "Wolverhampton Wanderers": ["Wolves"], "Borussia Mönchengladbach": ["Gladbach"], "Los Angeles FC": ["LAFC"], "Red Bull": ["Red Bull Racing", "Oracle Red Bull Racing"], "Ferrari": ["Scuderia Ferrari"], "Williams": ["Williams Racing", "Williams Grand Prix Engineering"], "Kick Sauber": ["Stake F1 Team"], "Racing Bulls": ["Visa Cash App RB"], "Mercedes": ["Mercedes AMG Petronas"] };
  const NOISE = new Set("file logo logos crest badge emblem svg png jpg jpeg webp gif official icon kit new old hd vector transparent wordmark wiki wikipedia current alt alternative primary secondary cropped crop portrait photo headshot".split(" "));
  const core = full => full.split(" ").filter(t => t && !GEN.has(t) && !NOISE.has(t) && !/^\d+$/.test(t) && !/^\d+px$/.test(t));

  let E = null;
  function entities() {
    if (E) return E;
    const list = [], FB = window.FBDATA, F1 = window.F1DATA;
    if (FB) {
      Object.entries(FB.clubs).forEach(([id, c]) => list.push({ key: "club:" + id, n: c.n, kind: "club", col: c.col, lg: c.lg }));
      Object.entries(FB.players).forEach(([id, p]) => list.push({ key: "pl:" + id, n: p.n, kind: "pl", club: p.c, pos: p.pos }));
    }
    if (F1) {
      Object.entries(F1.teams).forEach(([id, t]) => list.push({ key: "f1t:" + id, n: t.n, kind: "f1t", col: t.col }));
      Object.entries(F1.drivers).forEach(([id, d]) => list.push({ key: "drv:" + id, n: d.n, kind: "drv" }));
    }
    list.forEach(e => { e.full = norm(e.n); e.tok = core(e.full); e.words = e.full.split(" ").filter(Boolean); });
    // other common names, matched like extra clubs/teams pointing at the same key
    list.filter(e => (e.kind === "club" || e.kind === "f1t") && ALIAS[e.n]).forEach(e => ALIAS[e.n].forEach(a => { const full = norm(a); list.push({ key: e.key, n: e.n, kind: e.kind, col: e.col, lg: e.lg, alias: 1, full, tok: core(full), words: full.split(" ") }); }));
    const df = {}, ptok = {};
    list.forEach(e => {
      if (e.kind === "club" || e.kind === "f1t") new Set(e.tok).forEach(t => (df[t] = df[t] || new Set()).add(e.key));
      else e.words.forEach(t => (ptok[t] = ptok[t] || []).push(e));
    });
    Object.keys(df).forEach(t => df[t] = df[t].size);
    E = { list: list.filter(e => !e.alias), by: Object.fromEntries(list.filter(e => !e.alias).map(e => [e.key, e])), df, ptok, orgs: list.filter(e => e.kind === "club" || e.kind === "f1t") };
    return E;
  }

  function matchFile(f) {
    const m0 = manual()[f]; if (m0) return m0 === "none" ? [] : [m0];
    const base = f.replace(/\.[a-z0-9]+$/i, "");
    const k = base.match(/^(club|f1t|drv|pl)__(.+)$/); if (k) return [k[1] + ":" + k[2]];
    const X = entities(), full = norm(base), words = new Set(full.split(" ")), tok = core(full), T = new Set(tok);
    if (!tok.length) return [];
    // people: every word of their name appears in the file name ("Lewis_Hamilton_2016.jpg")
    let people = [], bl = 0;
    const cands = new Set(); words.forEach(t => (X.ptok[t] || []).forEach(e => cands.add(e)));
    cands.forEach(e => { if (e.words.every(t => words.has(t)) && e.words.length >= bl) { if (e.words.length > bl) { bl = e.words.length; people = []; } people.push(e); } });
    if (bl >= 2) return people.map(e => e.key);
    // clubs and F1 teams: shared distinctive words ("FC_Bayern_München_logo_(2017).svg" -> Bayern Munich)
    const sc = [];
    X.orgs.forEach(e => {
      let s = 0, dist = false;
      e.tok.forEach(t => { if (T.has(t)) { s += 1 / X.df[t]; if (X.df[t] <= 3) dist = true; } });
      if (s > 0 && dist) { s -= .35 * e.tok.filter(t => !T.has(t)).length + .1 * tok.filter(t => !e.tok.includes(t)).length; if (e.tok.join(" ") === tok.join(" ")) s += 2; sc.push([s, e]); }
    });
    sc.sort((a, b) => b[0] - a[0]);
    if (sc.length && sc[0][0] > 0) {
      const top = sc.filter(x => x[1].tok.join(" ") === sc[0][1].tok.join(" ") && x[0] >= sc[0][0] - 1e-9);
      const next = sc.find(x => x[1].key !== sc[0][1].key && !top.includes(x));
      if (top.length > 1 || !next || sc[0][0] - next[0] > .15) return [...new Set(top.map(x => x[1].key))];
    }
    if (bl === 1 && tok.length <= 2) return people.map(e => e.key);
    return [];
  }
  function compute() {
    map = {}; unmatched = [];
    const man = manual();
    files.slice().sort((a, b) => (man[b] ? 1 : 0) - (man[a] ? 1 : 0)).forEach(f => {
      const ks = matchFile(f);
      if (!ks.length) { if (man[f] !== "none") unmatched.push(f); return; }
      ks.forEach(k => { if (!map[k]) map[k] = f; });
    });
  }
  const url = f => GP.bridge() ? "gpimg://i/" + encodeURIComponent(f) : mem[f];

  // ---------- drawing ----------
  function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rgb(hex) { hex = String(hex || "#888").replace("#", ""); if (hex.length === 3) hex = [...hex].map(c => c + c).join(""); const n = parseInt(hex.slice(0, 6), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  const lum = hex => { const [r, g, b] = rgb(hex); return (r * .299 + g * .587 + b * .114) / 255; };
  const dist = (a, b) => { const x = rgb(a), y = rgb(b); return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]); };
  function initials(name, max) {
    const w = norm(name).split(" ").filter(t => t && !GEN.has(t) && !/^\d+$/.test(t));
    if (!w.length) return "?";
    if (w.length === 1) return w[0].slice(0, max).toUpperCase();
    return w.slice(0, max).map(x => x[0]).join("").toUpperCase();
  }
  const SHAPES = ["M8 6H92V52C92 84 72 100 50 112 28 100 8 84 8 52Z", "M50 10A48 48 0 1 1 49.9 10Z", "M10 8H90L86 68C80 94 64 104 50 112 36 104 20 94 14 68Z", "M50 4L94 22V58C94 86 72 104 50 112 28 104 6 86 6 58V22Z"];
  function crestSVG(seed, name, col, size) {
    const h = hash(seed), id = "cr" + h.toString(36);
    let c1 = (col && col[0]) || "#475569", c2 = (col && col[1]) || "#ffffff";
    if (dist(c1, c2) < 90) c2 = lum(c1) > .55 ? "#111827" : "#ffffff";
    const shape = SHAPES[h % SHAPES.length], pat = (h >> 3) % 6;
    const P = [
      "",
      [0, 1, 2, 3, 4, 5, 6].map(i => i % 2 ? `<rect x="${i * 14.3}" y="0" width="14.3" height="116" fill="${c2}"/>` : "").join(""),
      `<path d="M-10 30L30 -10L110 70L70 110Z" fill="${c2}"/>`,
      `<rect x="50" y="0" width="50" height="116" fill="${c2}"/>`,
      `<rect x="0" y="44" width="100" height="26" fill="${c2}"/>`,
      `<path d="M0 30L50 62L100 30V50L50 82L0 50Z" fill="${c2}"/>`
    ][pat];
    const ini = initials(name, 3), fs = ini.length >= 3 ? 30 : ini.length === 2 ? 38 : 46;
    const plate = pat ? `<circle cx="50" cy="58" r="${ini.length >= 3 ? 27 : 24}" fill="${c1}" stroke="${c2}" stroke-width="4"/>` : "";
    const txt = lum(c1) > .6 ? "#111827" : "#ffffff";
    return `<svg class="crest" width="${size}" height="${size}" viewBox="0 0 100 116" aria-hidden="true" style="flex:none;vertical-align:middle"><defs><clipPath id="${id}"><path d="${shape}"/></clipPath></defs>
      <g clip-path="url(#${id})"><rect width="100" height="116" fill="${c1}"/>${P}</g>${plate}<path d="${shape}" fill="none" stroke="${c2}" stroke-width="5"/>
      <text x="50" y="${58 + fs * .36}" text-anchor="middle" font-family="-apple-system,Helvetica,Arial,sans-serif" font-weight="900" font-size="${fs}" fill="${txt}">${esc(ini)}</text></svg>`;
  }
  const imgTag = (f, size, round) => `<img src="${esc(url(f))}" alt="" style="width:${size}px;height:${size}px;object-fit:${round ? "cover" : "contain"};${round ? "border-radius:50%;" : ""}flex:none;vertical-align:middle" draggable="false">`;
  const IMG = {
    has: key => !!map[key],
    count: () => files.length,
    // club/team badge: your image if you've added one, otherwise a generated crest in their colours
    crest(key, name, col, size = 20) { return map[key] ? imgTag(map[key], size) : crestSVG(key, name, col, size); },
    // F1 team: your logo if added, otherwise the little colour chip
    chip(key, col, size = 16) { return map[key] ? imgTag(map[key], size) : `<span class="chip" style="--c:${col || "#555"}"></span>`; },
    // person: your photo if added, otherwise initials in their team colour
    face(key, name, col, size = 28) {
      if (map[key]) return imgTag(map[key], size, true);
      const bg = (Array.isArray(col) ? col[0] : col) || "#334155";
      return `<span style="display:inline-grid;place-items:center;flex:none;vertical-align:middle;width:${size}px;height:${size}px;border-radius:50%;background:${bg};color:${lum(bg) > .6 ? "#111827" : "#fff"};font-weight:800;font-size:${Math.round(size * .38)}px;border:1px solid rgba(255,255,255,.18)">${esc(initials(name, 2))}</span>`;
    }
  };
  IMG.open = () => { GP.flush(); GP.close(); render(); };
  GP.IMG = IMG;

  // ---------- adding files ----------
  function readEntry(entry, out) {
    return new Promise(res => {
      if (entry.isFile) entry.file(f => { out.push(f); res(); }, () => res());
      else if (entry.isDirectory) {
        const r = entry.createReader(), all = [];
        const more = () => r.readEntries(es => { if (!es.length) Promise.all(all.map(e => readEntry(e, out))).then(res); else { all.push(...es); more(); } }, () => res());
        more();
      } else res();
    });
  }
  const asDataURL = f => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(f); });
  async function addFiles(list) {
    const ok = list.filter(f => EXT.test(f.name) || /\.zip$/i.test(f.name));
    if (!ok.length) { GP.toast("Those weren't images (PNG, JPG, SVG, WebP) or a zip"); return; }
    GP.toast(`Adding ${ok.length} file${ok.length > 1 ? "s" : ""}…`);
    for (const f of ok) {
      const d = await asDataURL(f); if (!d) continue;
      if (GP.bridge()) GP.bridge().postMessage({ type: "saveImage", name: f.name, b64: d.slice(d.indexOf(",") + 1) });
      else if (EXT.test(f.name)) { mem[f.name] = d; if (!files.includes(f.name)) files.push(f.name); }
    }
    if (GP.bridge()) GP.bridge().postMessage({ type: "listImages" });
    else GP._images(files);
  }
  document.addEventListener("dragover", e => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); document.body.classList.add("dropping"); } });
  document.addEventListener("dragleave", e => { if (!e.relatedTarget) document.body.classList.remove("dropping"); });
  document.addEventListener("drop", async e => {
    if (!e.dataTransfer || ![...e.dataTransfer.types].includes("Files")) return;
    e.preventDefault(); document.body.classList.remove("dropping");
    const out = [], items = [...(e.dataTransfer.items || [])];
    const entries = items.map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    if (entries.length) await Promise.all(entries.map(en => readEntry(en, out))); else out.push(...e.dataTransfer.files);
    addFiles(out);
  });
  // the Mac app calls this with the full list of image files after any change
  GP._images = list => {
    const before = Object.keys(map).length;
    files = (list || []).filter(f => EXT.test(f)); compute();
    const got = Object.keys(map).length;
    GP.toast(`${files.length} images · ${got} matched${unmatched.length ? ` · ${unmatched.length} need assigning` : ""}`);
    if (open) render(); else if (!GP.cur && document.querySelector(".home")) GP.renderHome();
    return got - before;
  };

  // ---------- the Logos & photos screen ----------
  const latestF1 = () => { const F = window.F1DATA; if (!F) return null; const y = Math.max(...F.years.filter(y => F.seasons[y])); return { y, s: F.seasons[y] }; };
  function rows(st) {
    const X = entities(), FB = window.FBDATA, F1 = window.F1DATA;
    if (ui.tab === "club") {
      const lg = ui.lg || FB.leagues[0].id, L = FB.leagues.find(l => l.id === lg);
      return L.clubs.map(id => X.by["club:" + id]).filter(Boolean).sort((a, b) => a.n.localeCompare(b.n));
    }
    if (ui.tab === "f1t") { if (ui.all) return X.list.filter(e => e.kind === "f1t").sort((a, b) => a.n.localeCompare(b.n)); const L = latestF1(); return L.s.teams.map(t => X.by["f1t:" + t.id]).filter(Boolean); }
    if (ui.tab === "drv") { if (ui.all) return X.list.filter(e => e.kind === "drv").sort((a, b) => a.n.localeCompare(b.n)); const L = latestF1(); return L.s.teams.flatMap(t => t.drivers).map(d => X.by["drv:" + d]).filter(Boolean); }
    if (ui.tab === "pl") { const q = norm(ui.q); if (!q) return X.list.filter(e => e.kind === "pl" && map[e.key]); return X.list.filter(e => e.kind === "pl" && e.full.includes(q)).slice(0, 80); }
    return [];
  }
  function wikiQuery(e) { return e.kind === "f1t" ? e.n + " Formula One team" : e.kind === "pl" ? e.n + " footballer" : e.n; }
  function render() {
    open = true; document.body.className = "";
    const X = entities(), FB = window.FBDATA;
    const cnt = kind => { const all = kind === "club" ? X.list.filter(e => e.kind === "club") : null; return all ? `${all.filter(e => map[e.key]).length}/${all.length}` : ""; };
    const L = latestF1();
    const curT = L ? L.s.teams.map(t => "f1t:" + t.id) : [], curD = L ? L.s.teams.flatMap(t => t.drivers).map(d => "drv:" + d) : [];
    const tabs = [["club", `⚽ Football clubs <span class="dim">${cnt("club")}</span>`], ["f1t", `🏎 F1 teams <span class="dim">${curT.filter(k => map[k]).length}/${curT.length}</span>`], ["drv", `🪖 F1 drivers <span class="dim">${curD.filter(k => map[k]).length}/${curD.length}</span>`], ["pl", "👟 Players"], ["un", `❓ Not matched <span class="${unmatched.length ? "warn" : "dim"}">${unmatched.length}</span>`]];
    const list = rows();
    let body = "";
    if (ui.tab === "un") {
      body = unmatched.length ? `<div class="muted" style="margin-bottom:10px">The app couldn't tell who these belong to from the file name. Click Assign and pick the right one.</div>
        <div class="grid3">${unmatched.map(f => `<div class="card row">${imgTag(f, 44)}<div class="grow" style="min-width:0"><div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(f)}">${esc(f)}</div><div class="row" style="margin-top:6px;gap:6px"><button class="btn sm pri" data-a="img:assign" data-f="${esc(f)}">Assign…</button><button class="btn sm ghost" data-a="img:ignore" data-f="${esc(f)}">Ignore</button></div></div></div>`).join("")}</div>`
        : `<div class="card muted">Everything you've added has been matched. 👌</div>`;
    } else {
      const head = ui.tab === "club" ? `<select data-imgsel="lg">${FB.leagues.map(l => `<option value="${l.id}" ${l.id === (ui.lg || FB.leagues[0].id) ? "selected" : ""}>${esc(l.n)} (${l.clubs.filter(id => map["club:" + id]).length}/${l.clubs.length})</option>`).join("")}</select>`
        : ui.tab === "pl" ? `<input data-imgq placeholder="Search a player…" value="${esc(ui.q)}" style="width:240px"><span class="dim">${ui.q ? "" : "Showing players you've added photos for."}</span>`
        : `<button class="btn sm ${ui.all ? "" : "pri"}" data-a="img:all" data-v="0">${L ? L.y : ""} grid</button><button class="btn sm ${ui.all ? "pri" : ""}" data-a="img:all" data-v="1">Every ${ui.tab === "f1t" ? "team" : "driver"} since 1950</button>`;
      body = `<div class="row wrap" style="margin-bottom:12px">${head}</div><div class="card"><table>${list.map(e => {
        const pic = e.kind === "club" || e.kind === "f1t" ? IMG.crest(e.key, e.n, e.kind === "f1t" ? [e.col, "#ffffff"] : e.col, 34) : IMG.face(e.key, e.n, null, 34);
        const sub = e.kind === "pl" && e.club && FB.clubs[e.club] ? FB.clubs[e.club].n : "";
        return `<tr><td style="width:46px">${pic}</td><td><b>${esc(e.n)}</b>${sub ? `<div class="dim" style="font-size:12px">${esc(sub)}</div>` : ""}</td>
          <td>${map[e.key] ? `<span class="good">✓ ${esc(map[e.key])}</span>` : `<span class="dim">Generated</span>`}</td>
          <td class="r" style="white-space:nowrap">${map[e.key] ? `<button class="btn sm ghost" data-a="img:unlink" data-f="${esc(map[e.key])}">Remove</button>` : ""}<button class="btn sm" data-a="img:wiki" data-q="${esc(wikiQuery(e))}">Wikipedia ↗</button></td></tr>`;
      }).join("") || `<tr><td class="dim">Nothing here yet.</td></tr>`}</table></div>`;
    }
    document.getElementById("app").innerHTML = `<div class="top"><button class="brand disp" data-a="gp:home">APEX<b>ION</b></button><div class="grow"><b>Logos &amp; photos</b><div class="dim" style="font-size:12px">${files.length} images added · ${Object.keys(map).length} matched</div></div><button class="btn" data-a="gp:home">‹ Main menu</button></div>
      <div class="page" style="max-width:1100px;margin:0 auto;width:100%">
        <div class="drop"><div style="font-size:28px">🖼</div><div class="grow"><b>Drag logos and photos anywhere onto this window</b><div class="muted" style="font-size:13px">Single files, a whole folder, or a zip. Name them after the club, team or person (Wikipedia's file names work as they are). They stay on your Mac.</div></div>
          <button class="btn pri" data-a="img:pick">Choose files…</button>${files.length ? `<button class="btn ghost" data-a="img:clear">Remove all</button>` : ""}</div>
        <div class="row wrap" style="margin:16px 0 14px;gap:6px">${tabs.map(([k, n]) => `<button class="btn sm ${ui.tab === k ? "pri" : ""}" data-a="img:tab" data-k="${k}">${n}</button>`).join("")}</div>
        ${body}</div>`;
  }
  GP.on("img:open", () => { GP.close(); render(); });
  GP.on("gp:home", () => { open = false; GP.home(); });
  GP.on("img:tab", el => { ui.tab = el.dataset.k; render(); });
  GP.on("img:all", el => { ui.all = el.dataset.v === "1"; render(); });
  GP.on("img:wiki", el => {
    const u = "https://en.wikipedia.org/w/index.php?search=" + encodeURIComponent(el.dataset.q) + "&go=Go";
    if (GP.bridge()) GP.bridge().postMessage({ type: "open", url: u }); else window.open(u, "_blank");
  });
  GP.on("img:pick", () => {
    if (GP.bridge()) { GP.bridge().postMessage({ type: "importImages" }); return; }
    const i = document.createElement("input"); i.type = "file"; i.multiple = true; i.accept = "image/*"; i.onchange = () => addFiles([...i.files]); i.click();
  });
  GP.on("img:clear", el => {
    if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = "Sure? Click again"; el.classList.add("pri"); return; }
    GP.settings().imgMap = {}; GP.saveSettings();
    if (GP.bridge()) GP.bridge().postMessage({ type: "clearImages" }); else GP._images([]);
  });
  const setManual = (f, key) => { manual()[f] = key; GP.saveSettings(); compute(); render(); };
  GP.on("img:ignore", el => setManual(el.dataset.f, "none"));
  GP.on("img:unlink", el => setManual(el.dataset.f, "none"));
  GP.on("img:assign", el => assignModal(el.dataset.f));
  function assignModal(f, q) {
    const X = entities(), nq = norm(q || f.replace(/\.[a-z0-9]+$/i, "")).split(" ").filter(t => t && !NOISE.has(t) && !/^\d+$/.test(t));
    const res = !nq.length ? [] : X.list.map(e => [nq.filter(t => e.full.includes(t)).length, e]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0] || (a[1].kind === "pl") - (b[1].kind === "pl") || a[1].n.length - b[1].n.length).slice(0, 30).map(x => x[1]);
    const kindName = { club: "Club", f1t: "F1 team", drv: "F1 driver", pl: "Player" };
    GP.modal(`<div class="row">${imgTag(f, 56)}<div class="grow" style="min-width:0"><h2>Who is this?</h2><div class="dim" style="overflow:hidden;text-overflow:ellipsis">${esc(f)}</div></div><button class="btn sm" data-a="gp:close">Cancel</button></div>
      <input data-imgassign="${esc(f)}" placeholder="Type a club, team, driver or player…" value="${esc(q || "")}" style="width:100%;margin:14px 0 10px">
      <div class="scroll"><table>${res.map(e => `<tr class="click" data-a="img:pickfor" data-f="${esc(f)}" data-k="${e.key}"><td><b>${esc(e.n)}</b></td><td class="dim">${kindName[e.kind]}${e.kind === "pl" && e.club && window.FBDATA.clubs[e.club] ? " · " + esc(window.FBDATA.clubs[e.club].n) : ""}</td></tr>`).join("") || `<tr><td class="dim">Type a name to search.</td></tr>`}</table></div>`);
    const i = document.querySelector("[data-imgassign]"); if (i && q != null) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  }
  GP.on("img:pickfor", el => { GP.close(); setManual(el.dataset.f, el.dataset.k); GP.toast("Matched"); });
  let tq = null;
  document.addEventListener("input", e => {
    if (e.target.matches("[data-imgassign]")) { const f = e.target.dataset.imgassign, v = e.target.value; clearTimeout(tq); tq = setTimeout(() => assignModal(f, v), 250); }
    if (e.target.matches("[data-imgq]")) { const v = e.target.value; clearTimeout(tq); tq = setTimeout(() => { ui.q = v; render(); const i = document.querySelector("[data-imgq]"); if (i) { i.focus(); i.setSelectionRange(v.length, v.length); } }, 250); }
  });
  document.addEventListener("change", e => { if (e.target.matches("[data-imgsel]")) { ui.lg = e.target.value; render(); } });

  compute();
  GP._imgTest = { matchFile: f => matchFile(f), norm, core };
})();
