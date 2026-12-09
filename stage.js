// Formula Corsaro: the home screen's big right-hand "stage". Hover (or tab to) a menu tile and the space beside the menu
// plays that mode's scene, like a console game's front end:
//   Formula 1  — the showroom car under a full start-light gantry: five reds, lights out, then a burst of speed
//   Free roam  — real circuits from the game drawn and lapped, with a blue ghost car chasing, cycling every lap
//   Football   — a pitch in perspective, a curling shot into the top corner, the net bulges, GOAL
//   Profile    — your driver card: your helmet design, number, name, flag, title and stats, turning in the light
GP.Stage = (() => {
  const { U } = GP, esc = U.esc;
  const TRACKS = ["monaco", "suzuka", "spa-francorchamps", "silverstone", "interlagos", "monza", "marina-bay", "melbourne"];
  let home = null, trackI = 0;

  // ---------- Free roam: a real circuit outline as an SVG path ----------
  function trackPath(id) {
    const T = window.F1TRACKS && window.F1TRACKS[id]; if (!T) return null;
    const p = T.p; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const W = 900, H = 560, s = Math.min(W / (x1 - x0), H / (y1 - y0)), ox = 50 + (W - (x1 - x0) * s) / 2, oy = 70 + (H - (y1 - y0) * s) / 2;
    const step = Math.max(1, Math.floor(p.length / 300));
    let d = ""; for (let i = 0; i < p.length; i += step) d += (i ? "L" : "M") + (ox + (p[i][0] - x0) * s).toFixed(1) + " " + (oy + (y1 - p[i][1]) * s).toFixed(1);
    return { d: d + "Z", n: T.n, km: (T.len / 1000).toFixed(3) };
  }
  function showTrack() {
    if (!home) return; const sc = home.querySelector(".sc-fr"); if (!sc) return;
    const t = trackPath(TRACKS[trackI % TRACKS.length]); if (!t) return;
    sc.querySelectorAll("path").forEach(p => p.setAttribute("d", t.d));
    sc.querySelector(".tn").textContent = t.n; sc.querySelector(".tk").textContent = `${t.km} km · one of 41 circuits`;
    // restart the draw-in and the lap so each circuit starts fresh
    sc.classList.remove("go"); void sc.offsetWidth; sc.classList.add("go");
  }

  // ---------- Football: a pitch in perspective, built once ----------
  function pitchSVG() {
    const TOP = 190, BOT = 760, xl = y => 230 - (y - TOP) / (BOT - TOP) * 420, xr = y => 1000 - xl(y);
    const at = (f, y) => xl(y) + (xr(y) - xl(y)) * f; // f = 0..1 across the pitch at height y
    const ys = [TOP]; let y = TOP, h = 22; while (y < BOT) { y += h; h *= 1.22; ys.push(Math.min(y, BOT)); }
    let bands = ""; for (let i = 0; i < ys.length - 1; i++) bands += `<polygon points="${xl(ys[i])},${ys[i]} ${xr(ys[i])},${ys[i]} ${xr(ys[i + 1])},${ys[i + 1]} ${xl(ys[i + 1])},${ys[i + 1]}" fill="${i % 2 ? "#14532d" : "#166534"}"/>`;
    const box = (f, d) => { const y2 = TOP + d; return `${at(.5 - f, TOP)},${TOP} ${at(.5 - f, y2)},${y2} ${at(.5 + f, y2)},${y2} ${at(.5 + f, TOP)},${TOP}`; };
    const gx0 = at(.44, TOP), gx1 = at(.56, TOP), gh = 74;
    let net = ""; for (let i = 0; i <= 10; i++) { const x = gx0 + (gx1 - gx0) * i / 10; net += `M${x} ${TOP - gh}L${x + (x - 500) * .08} ${TOP - 6}`; }
    for (let j = 0; j <= 6; j++) { const yy = TOP - gh + j * (gh - 6) / 6; net += `M${gx0} ${yy}L${gx1} ${yy}`; }
    return `<svg viewBox="0 0 1000 760" preserveAspectRatio="xMidYMax meet">
      <defs><radialGradient id="stLight" cx="50%" cy="0%" r="80%"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      ${bands}<polygon points="${xl(TOP)},${TOP} ${xr(TOP)},${TOP} ${xr(BOT)},${BOT} ${xl(BOT)},${BOT}" fill="url(#stLight)"/>
      <g fill="none" stroke="rgba(255,255,255,.75)" stroke-width="3"><polyline points="${xl(BOT)},${BOT} ${xl(TOP)},${TOP} ${xr(TOP)},${TOP} ${xr(BOT)},${BOT}"/><polyline points="${box(.3, 170)}"/><polyline points="${box(.14, 62)}"/>
        <path d="M${at(.4, TOP + 170)} ${TOP + 170} Q500 ${TOP + 225} ${at(.6, TOP + 170)} ${TOP + 170}"/></g>
      <circle cx="500" cy="${TOP + 120}" r="4" fill="#fff"/>
      <g class="net"><path d="${net}" stroke="rgba(255,255,255,.45)" stroke-width="1.4" fill="none"/>
        <animateTransform attributeName="transform" type="translate" dur="2.8s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.5;.56;.66;.76;1" values="0 0;0 0;0 -10;0 3;0 0;0 0" keySplines=".4 0 .6 1;.2 .8 .4 1;.4 0 .6 1;.4 0 .6 1;0 0 1 1"/></g>
      <path d="M${gx0} ${TOP}V${TOP - gh}H${gx1}V${TOP}" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>
      <ellipse class="shd" cx="0" cy="0" rx="18" ry="6" fill="rgba(0,0,0,.4)">
        <animateMotion dur="2.8s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.5;1" keyPoints="0;1;1" keySplines=".3 .1 .5 1;0 0 1 1" path="M450 700 Q 560 420 ${gx1 - 22} ${TOP + 2}"/>
      </ellipse>
      <g class="ball"><g><circle r="17" fill="#fff" stroke="#0b0f14" stroke-width="1.6"/><path d="M0 -6l5.7 4.1-2.2 6.7h-7l-2.2-6.7z" fill="#0b0f14"/><path d="M0 -17v11M5.7 -1.9l10.4-3.4M3.5 4.8l6.4 8.8M-3.5 4.8l-6.4 8.8M-5.7 -1.9l-10.4-3.4" stroke="#0b0f14" stroke-width="1.6"/>
          <animateTransform attributeName="transform" type="rotate" dur="2.8s" repeatCount="indefinite" keyTimes="0;.5;1" values="0;900;900"/></g>
        <animateMotion dur="2.8s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.5;.6;1" keyPoints="0;.92;1;1" keySplines=".3 .1 .5 1;.2 .6 .4 1;0 0 1 1" path="M450 700 Q 380 300 ${gx1 - 24} ${TOP - gh + 22} L ${gx1 - 20} ${TOP - gh + 34}"/>
        <animateTransform attributeName="transform" type="scale" additive="sum" dur="2.8s" repeatCount="indefinite" keyTimes="0;.5;1" values="1.4;.62;.62"/>
        <animate attributeName="opacity" dur="2.8s" repeatCount="indefinite" keyTimes="0;.05;.86;.96;1" values="0;1;1;0;0"/></g>
      <text x="500" y="110" text-anchor="middle" class="goal" opacity="0">GOAL!<animate attributeName="opacity" dur="2.8s" repeatCount="indefinite" keyTimes="0;.5;.56;.86;.95;1" values="0;0;1;1;0;0"/>
        <animateTransform attributeName="transform" type="scale" additive="sum" dur="2.8s" repeatCount="indefinite" keyTimes="0;.5;.56;.62;1" values="1;1;1.12;1;1"/></text>
    </svg>`;
  }

  // ---------- Profile: your driver card ----------
  const HELMET = "M24 118C12 66 52 16 114 14C166 12 198 54 196 102L196 124C196 136 186 144 174 144H64C44 144 30 136 24 118Z";
  function fillCard() {
    if (!home || !GP.Profile) return; const sc = home.querySelector(".sc-pf"); if (!sc) return;
    const P = GP.Profile.get(), S = GP.Profile.stats(), h = P.helmet || { c1: "#f8fafc", c2: "#e10600", pat: "stripe" };
    let tex = ""; try { tex = GP.Profile.helmetCanvas(h, 512, 360).toDataURL(); } catch (e) { }
    const nB = Object.keys(S.badges || {}).length;
    sc.querySelector(".card").innerHTML = `<i class="holo"></i>
      <div class="num">${esc(String(P.num ?? 7))}</div>
      <svg class="helm" viewBox="0 0 210 160"><defs><clipPath id="hcp"><path d="${HELMET}"/></clipPath><linearGradient id="hgl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
        <g clip-path="url(#hcp)">${tex ? `<image href="${tex}" x="0" y="0" width="210" height="160" preserveAspectRatio="none"/>` : `<rect width="210" height="160" fill="${esc(h.c1)}"/>`}<path d="${HELMET}" fill="url(#hgl)"/></g>
        <path d="M100 56H190C195 70 196 86 192 98H108C100 98 95 92 95 84V62C95 58 97 56 100 56Z" fill="#0b0d14"/><path d="M110 60H186C188 66 189 72 189 76H112Z" fill="rgba(140,180,255,.35)"/>
        <path d="${HELMET}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="2"/></svg>
      <div class="who"><b>${P.name ? esc(P.name) : "Your driver"}</b><span>${GP.Profile.flag(P.nat)} ${esc(P.title || "Rookie")}</span></div>
      <div class="sts"><div><b>${S.races || 0}</b><span>Races</span></div><div><b>${S.wins || 0}</b><span>Wins</span></div><div><b>${S.pods || 0}</b><span>Podiums</span></div><div><b>${nB}</b><span>Trophies</span></div></div>
      ${P.name ? "" : `<div class="hint">Open your profile to make this card yours</div>`}`;
  }

  function set(k) {
    if (!home) return; if ((home.dataset.hov || "") === (k || "")) return;
    home.dataset.hov = k || "";
    if (k === "fr") showTrack();
    if (k === "pf") fillCard();
    if (k === "fb") { const s = home.querySelector(".sc-fb svg"); try { s && s.setCurrentTime(0); } catch (e) { } }
  }

  function mount(el) {
    home = el; if (!home || home.querySelector(".stage")) return;
    const st = document.createElement("div"); st.className = "stage"; st.setAttribute("aria-hidden", "true");
    st.innerHTML = `
      <div class="sc sc-f1"><div class="gantry">${Array.from({ length: 5 }, () => `<div class="col"><i></i><i></i></div>`).join("")}</div>
        <div class="streaks">${Array.from({ length: 14 }, () => "<i></i>").join("")}</div><div class="flash"></div><div class="lo">LIGHTS OUT</div></div>
      <div class="sc sc-fr"><svg viewBox="0 0 1000 700"><path class="b" pathLength="1000"/><path class="g" pathLength="1000"/><path class="t" pathLength="1000"/></svg>
        <div class="lbl"><span class="tn"></span><span class="tk"></span></div><div class="lg"><i class="me"></i>You<i class="gh"></i>Your ghost</div></div>
      <div class="sc sc-fb">${pitchSVG()}</div>
      <div class="sc sc-pf"><div class="card"></div><div class="spk">${Array.from({ length: 16 }, () => "<i></i>").join("")}</div></div>`;
    const shade = home.querySelector(".shade"); shade ? shade.after(st) : home.prepend(st);
    // every lap of the free-roam scene moves on to the next circuit
    const t = st.querySelector(".sc-fr .t"); t.addEventListener("animationiteration", () => { if (home.dataset.hov === "fr") { trackI++; showTrack(); } });
    const kind = b => { const c = [...b.classList].find(c => c.startsWith("fx-")); return c ? c.slice(3) : ""; };
    home.querySelectorAll(".menu .mi").forEach(b => { b.addEventListener("mouseenter", () => set(kind(b))); b.addEventListener("focus", () => set(kind(b))); });
    const menu = home.querySelector(".menu"); if (menu) { menu.addEventListener("mouseleave", () => set("")); menu.addEventListener("focusout", e => { if (!menu.contains(e.relatedTarget)) set(""); }); }
  }
  return { mount, set };
})();
