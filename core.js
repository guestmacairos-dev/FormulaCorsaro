// Formula Corsaro: shared shell, saving, helpers, home screen, break timer.
const GP = (() => {
  const APP = () => document.getElementById("app");
  const bridge = () => (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.gp) || null;

  // ---------- helpers ----------
  const U = {
    esc: s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
    flag(a2) {
      if (!a2) return "";
      const sub = { "GB-ENG": "gbeng", "GB-SCT": "gbsct", "GB-WLS": "gbwls", "GB-NIR": "gbnir" }[a2];
      if (sub) return "\u{1F3F4}" + [...sub].map(c => String.fromCodePoint(0xE0000 + c.charCodeAt(0))).join("") + "\u{E007F}";
      if (!/^[A-Z]{2}$/.test(a2)) return "";
      return String.fromCodePoint(...[...a2].map(c => 0x1F1E6 + c.charCodeAt(0) - 65));
    },
    rnd: (a, b) => a + Math.random() * (b - a),
    ri: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
    pick: a => a[Math.floor(Math.random() * a.length)],
    clamp: (x, a, b) => Math.max(a, Math.min(b, x)),
    gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); },
    uid: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    money(m) { // m in millions
      const a = Math.abs(m), s = m < 0 ? "-" : "";
      if (a >= 1000) return s + "$" + (a / 1000).toFixed(2) + "b";
      if (a >= 1) return s + "$" + (a >= 100 ? a.toFixed(0) : a.toFixed(1)) + "m";
      return s + "$" + Math.round(a * 1000) + "k";
    },
    eur(v) { // euros
      if (v >= 1e6) return "€" + (v / 1e6).toFixed(v >= 1e8 ? 0 : 1) + "m";
      if (v >= 1e3) return "€" + Math.round(v / 1e3) + "k";
      return "€" + Math.round(v);
    },
    ovrCol(o) { return o >= 85 ? "#fbbf24" : o >= 78 ? "#a3e635" : o >= 70 ? "#4ade80" : o >= 62 ? "#93c5fd" : "#94a3b8"; },
    ovr(o) { return `<span class="ovr" style="background:${U.ovrCol(o)}">${Math.round(o)}</span>`; },
    ord(n) { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); },
    bar(v, max = 100, c) { return `<div class="bar" style="--c:${c || "var(--acc)"}"><i style="width:${U.clamp(v / max * 100, 0, 100)}%"></i></div>`; },
    initials(n) { return String(n).split(/\s+/).map(w => w[0]).join("").slice(0, 3).toUpperCase(); }
  };

  // ---------- icons: SVG in place of emoji everywhere (flags stay as flags) ----------
  const ICONS = window.GP_ICONS || {};
  const ic = (k, cls) => { const d = ICONS[k] || ICONS[{ car: "🏎", ball: "⚽", flag: "🏁", trophy: "🏆", gear: "⚙", wrench: "🔧", calendar: "📅", chart: "📊", users: "👥", home: "🏠", radio: "📻", rain: "🌧", sun: "☀", timer: "⏱", image: "🖼", play: "⏩", save: "✅", lock: "🔒", user: "👤" }[k]] || ""; return d ? `<svg class="ic ${cls || ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>` : ""; };
  const EMO = /(?:\u{1F3F4}[\u{E0060}-\u{E007F}]+)|(\u{1F7E5}|\u{1F7E8})|(\p{Extended_Pictographic})\uFE0F?/gu, KEEP = new Set([..."▶◀▲▼↗↘↙↖↔↕→←↑↓■●★✓✕⌂⚑▮❚▸◂▴▾↺↻©®™‼⁉"]);
  function swapEmoji(root) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => { const p = n.parentNode; if (!p || /^(SCRIPT|STYLE|TEXTAREA|INPUT|CANVAS|svg|path|title)$/i.test(p.nodeName) || p.closest && p.closest("svg,canvas,[data-noemoji]")) return NodeFilter.FILTER_REJECT; EMO.lastIndex = 0; return EMO.test(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP; } });
    const list = []; while (walk.nextNode()) list.push(walk.currentNode);
    list.forEach(n => {
      const txt = n.data, inSel = n.parentNode.nodeName === "OPTION"; let html = "", last = 0, changed = false; EMO.lastIndex = 0; let m;
      while ((m = EMO.exec(txt))) {
        const all = m[0]; if (!m[1] && !m[2]) continue; // a sub-national flag: leave it
        if (m[2] && KEEP.has(m[2])) continue;
        changed = true; html += U.esc(txt.slice(last, m.index)); last = m.index + all.length;
        if (inSel) continue;
        if (m[1]) html += `<span class="${m[1] === "\u{1F7E5}" ? "card-r" : "card-y"}"></span>`;
        else html += ic(m[2]);
      }
      if (!changed) return; html += U.esc(txt.slice(last));
      if (inSel) { n.data = html.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s{2,}/g, " ").trim(); return; }
      const sp = document.createElement("span"); sp.className = "emo"; sp.innerHTML = html.replace(/^\s+/, m => m); n.parentNode.replaceChild(sp, n);
    });
  }
  // podium colours for 1st, 2nd and 3rd in any ranking table
  const medals = root => root.querySelectorAll && root.querySelectorAll("td.pos").forEach(td => { const n = td.textContent.trim(); td.classList.toggle("p1", n === "1"); td.classList.toggle("p2", n === "2"); td.classList.toggle("p3", n === "3"); });
  let emoQ = false; const emoObs = new MutationObserver(() => { if (emoQ) return; emoQ = true; requestAnimationFrame(() => { emoQ = false; swapEmoji(document.body); medals(document.body); }); });
  document.addEventListener("DOMContentLoaded", () => { swapEmoji(document.body); emoObs.observe(document.body, { childList: true, subtree: true, characterData: true }); });
  // menu sounds: a soft tick on hover, a click on press (Web Audio, quiet)
  let uiAC = null; const uiSnd = (f, d, g) => { if (settings.uiSound === false) return; try { uiAC = uiAC || new (window.AudioContext || window.webkitAudioContext)(); const t = uiAC.currentTime, o = uiAC.createOscillator(), v = uiAC.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .6, t + d); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(v); v.connect(uiAC.destination); o.start(t); o.stop(t + d + .02); } catch (e) {} };
  let lastHover = null; document.addEventListener("mouseover", e => { const b = e.target.closest && e.target.closest(".btn,.nav button,.mi,.opt,.pk"); if (b && b !== lastHover && !document.getElementById("ptw")) { lastHover = b; uiSnd(1800, .035, .012); } });
  document.addEventListener("mousedown", e => { if (e.target.closest && e.target.closest(".btn,.nav button,.mi,.opt,.pk") && !document.getElementById("ptw")) uiSnd(900, .07, .03); }, true);

  // ---------- saving: files in ~/Library/Application Support/Formula Corsaro (Mac app) or browser storage (preview) ----------
  const Store = {
    list() {
      if (bridge()) return (window.GP_SAVES || []).slice().sort((a, b) => b.updated - a.updated);
      try { return JSON.parse(localStorage.getItem("gp-index") || "[]").sort((a, b) => b.updated - a.updated); } catch (e) { return []; }
    },
    _setIndex(arr) { if (bridge()) window.GP_SAVES = arr; else try { localStorage.setItem("gp-index", JSON.stringify(arr)); } catch (e) { } },
    save(state, meta) {
      meta = Object.assign({ id: state.id, kind: state.kind, updated: Date.now() }, meta);
      const idx = Store.list().filter(x => x.id !== state.id); idx.push(meta); Store._setIndex(idx);
      const json = JSON.stringify(state);
      if (bridge()) bridge().postMessage({ type: "save", id: state.id, meta: JSON.stringify(meta), json });
      else try { localStorage.setItem("gp-save-" + state.id, json); } catch (e) { GP.toast("Couldn't save (browser storage full)"); }
    },
    load(id, cb) {
      if (bridge()) { Store._cb = cb; bridge().postMessage({ type: "load", id }); return; }
      try { cb(JSON.parse(localStorage.getItem("gp-save-" + id))); } catch (e) { cb(null); }
    },
    del(id) {
      Store._setIndex(Store.list().filter(x => x.id !== id));
      if (bridge()) bridge().postMessage({ type: "delete", id }); else try { localStorage.removeItem("gp-save-" + id); } catch (e) { }
    }
  };
  // called by the Mac app with the save file's text
  function _loaded(id, text) { const cb = Store._cb; Store._cb = null; let s = null; try { s = JSON.parse(text); } catch (e) { } if (cb) cb(s); }

  // ---------- settings ----------
  let settings = Object.assign({ breakMin: 20 }, window.GP_SETTINGS || (() => { try { return JSON.parse(localStorage.getItem("gp-settings") || "{}"); } catch (e) { return {}; } })());
  function saveSettings() {
    if (bridge()) bridge().postMessage({ type: "settings", json: JSON.stringify(settings) });
    else try { localStorage.setItem("gp-settings", JSON.stringify(settings)); } catch (e) { }
  }

  // ---------- current game ----------
  const games = {};
  let cur = null, saveT = null;
  function autosave(now) {
    if (!cur) return;
    clearTimeout(saveT);
    const go = () => Store.save(cur.state, games[cur.kind].meta(cur.state));
    if (now) go(); else saveT = setTimeout(go, 600);
  }
  function flush() { if (cur) { clearTimeout(saveT); Store.save(cur.state, games[cur.kind].meta(cur.state)); } }
  window.addEventListener("beforeunload", flush);

  function start(kind, state) {
    leaveHome(); cur = { kind, state };
    document.body.className = kind;
    autosave(true);
    startBreakTimer();
    games[kind].open(state);
  }
  function home() { flush(); cur = null; document.body.className = ""; stopBreakTimer(); renderHome(); }
  function leaveHome() { if (GP.Showroom) GP.Showroom.stop(); }

  // ---------- shell for in-game screens ----------
  let NAVMORE = false, LASTSHELL = null;
  function shell({ title, sub, nav, on, right, body }) {
    LASTSHELL = { title, sub, nav, on, right, body };
    APP().innerHTML = `<div class="top"><button class="brand disp" data-a="gp:home" title="Back to the main menu">CORS<b>ARO</b></button>
      <div class="grow row" style="gap:12px"><div><div style="font-weight:800">${title}</div><div class="dim" style="font-size:12px">${sub || ""}</div></div></div>
      ${right || ""}<span class="tag" title="Saves by itself after every race, match and change">${ic("save")} Saved</span></div>
      <div class="main"><div class="nav">${(() => {
        // the main pages first; the deeper ones (archives, history…) tucked under "More" so the list stays short
        const btn = n => n === "-" ? `<div class="sep"></div>` : `<button data-a="${n.a}" data-id="${n.id}" class="${n.id === on ? "on" : ""}">${n.ic || ""} ${n.label}</button>`;
        const main = nav.filter(n => n === "-" || !n.more), more = nav.filter(n => n !== "-" && n.more), open = more.some(n => n.id === on) || NAVMORE;
        return main.map(btn).join("") + (more.length ? `<button class="nav-more ${open ? "open" : ""}" data-a="gp:navmore">More <span>${open ? "▴" : "▾"}</span></button>${open ? `<div class="nav-sub">${more.map(btn).join("")}</div>` : ""}` : "");
      })()}
      <div class="grow"></div><button data-a="gp:home">${ic("home")} Main menu</button></div><div class="page" id="page">${body}</div></div>`;
  }
  function modal(html, cls) {
    close();
    const m = document.createElement("div"); m.className = "modal"; m.id = "modal";
    m.innerHTML = `<div class="dlg ${cls || ""}">${html}</div>`;
    m.addEventListener("mousedown", e => { if (e.target === m && !m.dataset.lock) close(); });
    document.body.appendChild(m); return m;
  }
  document.addEventListener("keydown", e => { if (e.key === "Escape") { const m = document.getElementById("modal"); if (m && !m.dataset.lock) close(); } });
  function close() { const m = document.getElementById("modal"); if (m) m.remove(); }
  let toastT = null;
  function toast(msg) {
    let t = document.querySelector(".toast"); if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
    t.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 2600);
  }

  // ---------- actions: every clickable thing has data-a="module:action" ----------
  // live screens redraw many times a second; hold redraws while the mouse is pressed so clicks always land
  let mouseIsDown = false;
  document.addEventListener("mousedown", () => { mouseIsDown = true; }, true);
  document.addEventListener("mouseup", () => { mouseIsDown = false; setTimeout(() => document.dispatchEvent(new Event("gp:redraw")), 20); }, true);
  // difficulty levels, shared by both games (each save keeps its own)
  const DIFF = {
    easy: { n: "Easy", f1: "Rivals a bit slower. Braking assist when you drive.", fb: "Your team plays above itself. Cheaper transfers. Patient board." },
    normal: { n: "Normal", f1: "Even fight. Braking hints when you drive.", fb: "Even fight." },
    hard: { n: "Hard", f1: "Rivals quicker. No braking hints by default.", fb: "Rivals tougher. Pricier transfers." },
    legend: { n: "Legend", f1: "Rivals much quicker. No hints, harsh grass.", fb: "Rivals much tougher. Expensive transfers. Ruthless board." }
  };
  const diffPicker = (cur, act, game) => `<div class="row wrap" style="gap:6px">${Object.entries(DIFF).map(([k, d]) => `<button class="btn sm ${(cur || "normal") === k ? "pri" : ""}" data-a="${act}" data-k="${k}" title="${d[game]}">${d.n}</button>`).join("")}</div><div class="dim" style="font-size:12px;margin-top:6px">${DIFF[cur || "normal"][game]}</div>`;
  const actions = {};
  function on(name, fn) { actions[name] = fn; }
  on("gp:navmore", () => { NAVMORE = !NAVMORE; if (LASTSHELL) shell(LASTSHELL); });
  document.addEventListener("click", e => {
    const el = e.target.closest("[data-a]"); if (!el) return;
    const fn = actions[el.dataset.a]; if (fn) { e.preventDefault(); fn(el, e); }
  });

  // ---------- break timer ----------
  let breakT = null, breakEnds = 0;
  function startBreakTimer(min) {
    stopBreakTimer();
    const m = min || settings.breakMin; if (!m) return;
    breakEnds = Date.now() + m * 60000;
    // never in the middle of a race, a drive or a match: it waits until you're back in the menus
    const busy = () => { const w = document.querySelector("#modal .pt-wrap"); return !!(w && w.getClientRects().length); };
    breakT = setInterval(() => { if (Date.now() >= breakEnds && !busy()) { stopBreakTimer(); breakUp(); } }, 5000);
  }
  function stopBreakTimer() { clearInterval(breakT); breakT = null; }
  function breakUp() {
    flush();
    const m = modal(`<h2>⏱ Break's up</h2><p class="muted">You've had your ${settings.breakMin} minutes. Your game is saved, so you can jump straight back in next time.</p>
      <div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn" data-a="gp:snooze">5 more minutes</button><button class="btn pri" data-a="gp:quit">Save &amp; quit</button></div>`);
    m.dataset.lock = "1";
  }
  on("gp:snooze", () => { close(); startBreakTimer(5); toast("Okay, 5 more minutes"); });
  on("gp:quit", () => { flush(); if (bridge()) bridge().postMessage({ type: "quit" }); else home(); });
  on("gp:home", () => home());

  // ---------- home ----------
  const F1SVG = `<svg width="260" height="200" viewBox="0 0 260 200"><g fill="none" stroke="#e10600" stroke-width="10" stroke-linecap="round"><path d="M20 150 L120 40 L240 40"/><path d="M60 170 L150 70 L240 70"/><path d="M100 190 L180 100 L240 100"/></g></svg>`;
  const FBSVG = `<svg width="240" height="220" viewBox="0 0 240 220"><g fill="none" stroke="#22c55e" stroke-width="6"><rect x="30" y="20" width="190" height="180" rx="6"/><line x1="30" y1="110" x2="220" y2="110"/><circle cx="125" cy="110" r="30"/><rect x="80" y="20" width="90" height="36"/><rect x="80" y="164" width="90" height="36"/></g></svg>`;
  // hover animations for the home menu tiles (CSS in theme.css, "home tile animations")
  function FX(k) {
    const R = (n, t) => Array.from({ length: n }, () => t).join("");
    if (k === "f1") return `<i class="fx" aria-hidden="true"><i class="fl"></i><i class="st">${R(7, "<i></i>")}</i><i class="lm">${R(5, "<i></i>")}</i></i>`;
    if (k === "fr") { const d = "M18 64C16 44 34 30 56 34L104 44C124 48 136 32 148 20C160 8 186 12 186 34C186 52 172 58 160 66C148 74 128 80 100 78L42 80C28 80 19 74 18 64Z";
      return `<i class="fx" aria-hidden="true"><svg viewBox="0 0 204 92"><path class="b" pathLength="1000" d="${d}"/><path class="g" pathLength="1000" d="${d}"/><path class="t" pathLength="1000" d="${d}"/></svg></i>`; }
    if (k === "fb") return `<i class="fx" aria-hidden="true"><i class="pt"></i><svg class="net" viewBox="0 0 36 60"><path d="M2 2H34V58H2" fill="none" stroke="#fff" stroke-width="3"/><path d="M8 2V58M14 2V58M20 2V58M26 2V58M2 10H34M2 18H34M2 26H34M2 34H34M2 42H34M2 50H34" stroke="rgba(255,255,255,.35)" stroke-width="1"/></svg><i class="bx"><i class="by"><svg class="ball" viewBox="0 0 20 20"><circle cx="10" cy="10" r="9" fill="#fff" stroke="#0b0f14" stroke-width="1"/><path d="M10 6.2l3 2.2-1.1 3.5H8.1L7 8.4z" fill="#0b0f14"/><path d="M10 1.2V6.2M13 8.4l4.4-1.6M11.9 11.9l2.7 3.9M8.1 11.9l-2.7 3.9M7 8.4L2.6 6.8" stroke="#0b0f14" stroke-width="1"/></svg></i></i><i class="gl">GOAL!</i></i>`;
    if (k === "pf") return `<i class="fx" aria-hidden="true"><i class="sh"></i><i class="sp">${R(9, "<i></i>")}</i></i>`;
    return "";
  }
  function renderHome() {
    const saves = Store.list(), last = saves[0];
    const fxk = (a, k) => a === "gp:new" ? k : a === "fr:open" ? "fr" : a === "pf:open" ? "pf" : "";
    const mi = (a, k, ico, title, sub, mc, extra, key) => `<button class="mi ${extra || ""} ${fxk(a, k) ? "fx-" + fxk(a, k) : ""}" style="--mc:${mc}" data-a="${a}" ${k ? `data-k="${k}"` : ""}>${FX(fxk(a, k))}<div class="ico">${ic(ico)}</div><div><b>${title}</b><span>${sub}</span></div>${key ? `<kbd>${key}</kbd>` : ""}</button>`;
    APP().innerHTML = `<div class="home2"><canvas class="show" id="showC"></canvas><div class="speed"></div><div class="shade"></div>
      <div class="wrap2"><div class="logo2"><span class="lamps"><i></i><i></i><i></i><i></i><i></i></span><span class="sm">Formula</span><span class="g">Cors</span><span class="p">aro</span></div>
        <div class="tagl">Racing &nbsp;·&nbsp; Management &nbsp;·&nbsp; Your career</div>
        <div class="menu">
          ${last ? `<button class="mi big fx-${last.kind}" style="--mc:${last.kind === "f1" ? "#e10600" : "#10b981"}" data-a="gp:load" data-id="${last.id}" data-k="${last.kind}">${FX(last.kind)}<div class="ico">${ic(last.kind === "f1" ? "car" : "ball")}</div><div><b>Continue</b><span>${U.esc(last.name || "Save")} · ${U.esc(last.sub || "")}</span></div><kbd>ENTER</kbd></button>` : ""}
          ${mi("gp:new", "f1", "car", "Formula 1", "Driver career · Team principal · Fantasy grid, any team 1950–2026", "#e10600", last ? "" : "big", "1")}
          ${mi("fr:open", "", "flag", "Free roam", "41 circuits, every era of car · hot lap · quick race · split-screen", "#f8fafc", "", "2")}
          ${mi("gp:new", "fb", "ball", "Football", "Manage any club in 18 leagues", "#10b981", "", "3")}
          ${(() => { const P = GP.Profile && GP.Profile.get(), st = GP.Profile && GP.Profile.stats(); return P ? mi("pf:open", "", "user", P.name ? `${U.esc(P.name)} <span style="opacity:.5;font-weight:600">#${P.num}</span>` : "Your profile", P.name ? `${GP.Profile.flag(P.nat)} ${U.esc(P.title)} · ${st.wins} wins · ${Object.keys(st.badges).length} trophies` : "Name, helmet, livery, stats, trophies and your rival", "#a78bfa", "", "4") : ""; })()}
        </div>
        ${saves.length > (last ? 1 : 0) ? `<div class="conts"><h4>Your saves</h4>${saves.slice(last ? 1 : 0, 5).map(s2 => `<div class="sv2" style="--mc:${s2.kind === "f1" ? "#e10600" : "#10b981"}"><div class="ic2">${ic(s2.kind === "f1" ? "car" : "ball")}</div><div class="grow"><b>${U.esc(s2.name || "Save")}</b><div class="dim" style="font-size:12px">${U.esc(s2.sub || "")}</div></div>
          <button class="btn sm ghost" data-a="gp:del" data-id="${s2.id}">Delete</button><button class="btn sm pri" data-a="gp:load" data-id="${s2.id}" data-k="${s2.kind}">Play</button></div>`).join("")}${saves.length > 5 ? `<div class="dim" style="font-size:12px;margin-top:6px">+ ${saves.length - 5} more</div>` : ""}</div>` : ""}
        <div class="foot">
          ${GP.cloud && GP.cloud.google ? `<div class="pill gsign">${GP.cloud.user ? `${ic("user")} <b style="font-size:12px">${U.esc(GP.cloud.user.name)}</b><button class="btn sm ghost" data-a="gp:gout">Sign out</button>` : GP.cloud.signIn ? `<button class="btn sm pri" data-a="gp:gin"><svg width="14" height="14" viewBox="0 0 48 48" style="vertical-align:-2px;margin-right:4px"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Sign in with Google</button>` : ""}</div>` : ""}
          <div class="pill">${GP.Online && GP.Online.n != null ? `<button class="btn sm ghost onl-pill" data-a="onl:open" title="Only you can see this">🟢 ${GP.Online.n} online</button>` : ""}<button class="btn sm ghost" data-a="gp:hset">${ic("gear")} Settings</button><button class="btn sm ghost" data-a="img:open">${ic("image")} Logos &amp; photos${GP.IMG ? ` · ${GP.IMG.count()}` : ""}</button>${GP.cloud && !GP.cloud.google ? `<span class="dim" style="font-size:11px;margin-left:6px">${U.esc(GP.cloud.status)}</span>` : ""}</div></div></div></div>
      <div class="badge2"><b>${new Date().getFullYear()} season</b><em>GP${String(new Date().getFullYear()).slice(2)}</em></div></div>`;
    if (GP.Showroom) setTimeout(() => GP.Showroom.mount(document.getElementById("showC"), last), 30);
    if (GP.Stage) GP.Stage.mount(document.querySelector(".home2"));
    if (document.querySelector("#modal .hs-modal")) homeSettings();
  }
  // everything that used to crowd the bottom of the home screen now lives in one Settings window
  function homeSettings() {
    modal(`<div class="hs-modal"><h2>Settings</h2>
      <div class="hs-row"><span class="lbl">Graphics</span><div class="seg">${[["ultra", "Ultra"], ["high", "High"], ["classic", "Classic"]].map(([k, l]) => `<button class="${(settings.gfx || "ultra") === k ? "on" : ""}" data-a="gp:gfx" data-k="${k}">${l}</button>`).join("")}</div></div>
      <div class="hs-row"><span class="lbl">Break timer</span><div class="seg">${[0, 15, 20, 30, 45].map(m => `<button class="${settings.breakMin === m ? "on" : ""}" data-a="gp:break" data-m="${m}">${m ? m + "m" : "Off"}</button>`).join("")}</div></div>
      <div class="hs-row"><span class="lbl">Menu sounds</span><div class="seg"><button class="${settings.uiSound !== false ? "on" : ""}" data-a="gp:snd">On</button><button class="${settings.uiSound === false ? "on" : ""}" data-a="gp:snd">Off</button></div></div>
      ${bridge() ? `<div class="hs-row"><span class="lbl">Your saves</span><button class="btn sm" data-a="gp:folder">Open saves folder</button></div>` : `<div class="hs-row"><span class="lbl">Your saves</span><div class="row" style="gap:6px"><button class="btn sm" data-a="gp:backup">Download save</button><button class="btn sm" data-a="gp:restore">Load save</button></div></div>${GP.cloud ? `<div class="dim" style="font-size:12px;margin-top:-4px">${U.esc(GP.cloud.status)}</div>` : ""}`}
      ${GP.Online ? `${GP.Online.on ? `<div class="hs-row"><span class="lbl">Players</span><button class="btn sm" data-a="onl:open">🟢 Who's online${GP.Online.n != null ? ` (${GP.Online.n})` : ""}</button></div>` : ""}<div class="dim" style="font-size:11.5px;margin-top:-2px">While you play on the website, the game's owner can see that you're online (your Google name or "Guest", and which screen). Nobody else can.</div>` : ""}
      <div class="hs-row"><span class="lbl">Updates</span><div class="row" style="gap:6px"><button class="btn sm" data-a="wn:all">✨ What's new${GP.VERSION ? " · v" + GP.VERSION : ""}</button><button class="btn sm" data-a="in:open">👋 Welcome tour</button></div></div>
      <div class="hs-row"><span class="lbl">Bugs</span><div class="row" style="gap:6px"><button class="btn sm" data-a="bug:open">🐞 Report a bug</button><button class="btn sm ghost" data-a="bug:inbox">Bug inbox</button></div></div>
      <div class="credit" style="margin-top:16px">Modern F1 car: "F1 2026 Release Car" 3D model by Nimaxo (@Nimaxo3d), repainted. Football players: Xbot by Mixamo (via three.js). F1 data: F1DB (1950–2026). Track heights: F1 timing telemetry (FastF1 / TracingInsights). Football: Transfermarkt-based open datasets. Fonts: Titillium Web, Barlow Condensed (OFL). Icons: Lucide. Not affiliated with F1, FIFA or EA.</div>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn pri" data-a="gp:close">Done</button></div></div>`);
  }
  on("gp:hset", homeSettings);
  on("wn:all", () => GP.whatsNew && GP.whatsNew(true));
  on("gp:snd", () => { settings.uiSound = settings.uiSound === false; saveSettings(); renderHome(); });
  document.addEventListener("keydown", e => { if (!document.querySelector(".home2") || document.getElementById("modal")) return; const k = { Enter: '.mi.big[data-a="gp:load"]', Digit1: '[data-a="gp:new"][data-k="f1"]', Digit2: '[data-a="fr:open"]', Digit3: '[data-a="gp:new"][data-k="fb"]', Digit4: '[data-a="pf:open"]' }[e.code]; const el = k && document.querySelector(k); if (el) { e.preventDefault(); el.click(); } });
  on("gp:new", el => games[el.dataset.k].wizard());
  on("gp:load", el => Store.load(el.dataset.id, s => { if (!s) { toast("Couldn't open that save"); return; } games[el.dataset.k].migrate && games[el.dataset.k].migrate(s); start(el.dataset.k, s); }));
  on("gp:del", el => {
    if (el.dataset.sure) { Store.del(el.dataset.id); renderHome(); toast("Save deleted"); return; }
    el.dataset.sure = "1"; el.textContent = "Sure? Click again"; el.classList.add("pri");
    setTimeout(() => { if (el.isConnected) { delete el.dataset.sure; el.textContent = "Delete"; el.classList.remove("pri"); } }, 3000);
  });
  on("gp:break", el => { settings.breakMin = +el.dataset.m; saveSettings(); renderHome(); toast(settings.breakMin ? `Break timer: ${settings.breakMin} minutes` : "Break timer off"); });
  on("gp:gfx", el => { settings.gfx = el.dataset.k; saveSettings(); renderHome(); toast(`Graphics: ${el.textContent}`); });
  on("gp:folder", () => bridge() && bridge().postMessage({ type: "folder" }));
  // ---- save file: everything this browser keeps (careers, settings, profile) in one file you can take anywhere ----
  function backupData() { flush(); const out = { app: "corsaro", v: 1, at: Date.now(), data: {} }; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("gp-")) out.data[k] = localStorage.getItem(k); } } catch (e) { } return out; }
  function restoreData(o) { if (!o || (o.app !== "grid-pitch" && o.app !== "apexion" && o.app !== "corsaro") || !o.data) throw new Error("not an Formula Corsaro save"); Object.entries(o.data).forEach(([k, v]) => { if (k.startsWith("gp-")) localStorage.setItem(k, v); }); }
  on("gp:backup", async () => {
    const o = backupData(), json = JSON.stringify(o), name = `corsaro-save-${new Date().toISOString().slice(0, 10)}.json`;
    if (GP.cloud && GP.cloud.download && await GP.cloud.download(name, json)) return;
    try { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([json], { type: "application/json" })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); toast("Save downloaded"); } catch (e) { toast("Couldn't download the save"); }
  });
  on("gp:restore", () => { const i = document.createElement("input"); i.type = "file"; i.accept = ".json,application/json"; i.onchange = () => { const f = i.files[0]; if (!f) return; f.text().then(t => { try { restoreData(JSON.parse(t)); try { settings = Object.assign({ breakMin: 20 }, JSON.parse(localStorage.getItem("gp-settings") || "{}")); } catch (e) { } toast("Save loaded"); renderHome(); } catch (e) { toast("That file isn't an Formula Corsaro save"); } }); }; i.click(); });
  on("gp:close", () => close());

  function boot() { renderHome(); }
  return { backupData, restoreData, setSettings: o => { settings = Object.assign({ breakMin: 20 }, o || {}); }, ic, U, Store, _loaded, flush, autosave, start, home, shell, modal, close, toast, on, games, boot, get cur() { return cur; }, get busy() { return mouseIsDown; }, settings: () => settings, saveSettings, bridge, renderHome, DIFF, diffPicker };
})();
