// Formula Corsaro: track graphics. The live race map, and a top-down lap you drive yourself in qualifying.
// Real layouts come from data_tracks.js; circuits without one get a made-up track of the right length.
(() => {
  const U = GP.U;

  // ---------- track geometry ----------
  function seeded(seed) { let h = 2166136261; for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
  function madeUp(id, lenM) {
    const r = seeded(id), n = 600, k = [1, 2, 3, 4].map(() => [r() * .32 / 1, r() * 6.28]), pts = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      let rad = 1; k.forEach(([amp, ph], j) => rad += amp / (j + 1) * Math.sin((j + 2) * a + ph));
      pts.push([Math.cos(a) * rad * 1.35, Math.sin(a) * rad]);
    }
    let L = 0; for (let i = 0; i < n; i++) { const b = pts[(i + 1) % n]; L += Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]); }
    const s = lenM / L; return pts.map(([x, y]) => [x * s, y * s]);
  }
  const cache = {};
  function get(id, lenKm) {
    if (cache[id]) return cache[id];
    const T = (window.F1TRACKS || {})[id];
    let pts = T ? T.p.map(p => p.slice()) : madeUp(id, (lenKm || 5) * 1000);
    // drop the duplicated closing point
    if (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1) pts.pop();
    // smooth out little kinks in the surveyed centre line (they'd feel like bumps in the steering)
    for (let pass = 0; pass < 4; pass++) { const m = pts.length; pts = pts.map((p, i) => { let x = 0, y = 0; for (let k = -2; k <= 2; k++) { const q = pts[(i + k + m) % m]; x += q[0]; y += q[1]; } return [x / 5, y / 5]; }); }
    const n = pts.length, cum = [0];
    for (let i = 1; i <= n; i++) { const a = pts[i - 1], b = pts[i % n]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
    return (cache[id] = { id, real: !!T, name: T ? T.n : null, pts, n, cum, len: cum[n], box: [x0, y0, x1, y1] });
  }
  // point and direction at a fraction of the lap
  function at(tr, f) {
    f = ((f % 1) + 1) % 1; const d = f * tr.len;
    let lo = 0, hi = tr.n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr.cum[m] <= d) lo = m; else hi = m; }
    const a = tr.pts[lo], b = tr.pts[(lo + 1) % tr.n], seg = tr.cum[lo + 1] - tr.cum[lo] || 1, t = (d - tr.cum[lo]) / seg;
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }
  // like at(), but the direction turns smoothly through each point of the track instead of in steps (for the rivals,
  // so they steer through a corner rather than snapping from one heading to the next)
  function atSmooth(tr, f) {
    f = ((f % 1) + 1) % 1; const d = f * tr.len, n = tr.n;
    let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr.cum[m] <= d) lo = m; else hi = m; }
    const P = tr.pts, a = P[lo], b = P[(lo + 1) % n], seg = tr.cum[lo + 1] - tr.cum[lo] || 1, t = (d - tr.cum[lo]) / seg;
    const segA = i => { const p = P[(i + n) % n], q = P[(i + 1) % n]; return Math.atan2(q[1] - p[1], q[0] - p[0]); };
    const mid = (x, y) => { let dd = y - x; while (dd > Math.PI) dd -= 2 * Math.PI; while (dd < -Math.PI) dd += 2 * Math.PI; return x + dd / 2; };
    const A = mid(segA(lo - 1), segA(lo)), B = mid(segA(lo), segA(lo + 1)); let dd = B - A; while (dd > Math.PI) dd -= 2 * Math.PI; while (dd < -Math.PI) dd += 2 * Math.PI;
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, ang: A + dd * t };
  }
  function pathOn(ctx, tr, tx, ty, s) { ctx.beginPath(); tr.pts.forEach(([x, y], i) => i ? ctx.lineTo(tx + x * s, ty + y * s) : ctx.moveTo(tx + x * s, ty + y * s)); ctx.closePath(); }

  // ---------- race map ----------
  // cars: [{f: lap fraction, col, mine, label, lead}]
  function drawMap(cv, tr, cars, opts = {}) {
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const [x0, y0, x1, y1] = tr.box, pad = 22, s = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (y1 - y0));
    const tx = (W - (x1 - x0) * s) / 2 - x0 * s, ty = (H - (y1 - y0) * s) / 2 - y0 * s;
    ctx.lineJoin = ctx.lineCap = "round";
    pathOn(ctx, tr, tx, ty, s); ctx.strokeStyle = "#2a3140"; ctx.lineWidth = 9; ctx.stroke();
    pathOn(ctx, tr, tx, ty, s); ctx.strokeStyle = opts.wet ? "#3b4a5e" : "#4b5568"; ctx.lineWidth = 5; ctx.stroke();
    const st = at(tr, 0); ctx.save(); ctx.translate(tx + st.x * s, ty + st.y * s); ctx.rotate(st.ang + Math.PI / 2);
    ctx.fillStyle = "#fff"; ctx.fillRect(-7, -1.5, 14, 3); ctx.restore();
    // others first, then yours on top
    cars.slice().sort((a, b) => (a.mine ? 1 : 0) - (b.mine ? 1 : 0)).forEach(c => {
      const p = at(tr, c.f), x = tx + p.x * s, y = ty + p.y * s;
      ctx.beginPath(); ctx.arc(x, y, c.mine ? 6.5 : 5, 0, Math.PI * 2); ctx.fillStyle = c.col; ctx.fill();
      ctx.lineWidth = c.mine ? 2.5 : 1.2; ctx.strokeStyle = c.mine ? "#fff" : "rgba(0,0,0,.6)"; ctx.stroke();
      if (c.mine || c.lead) {
        ctx.font = "800 11px -apple-system,Helvetica,Arial"; const t = c.label, w = ctx.measureText(t).width + 8;
        ctx.fillStyle = c.mine ? "rgba(225,6,0,.92)" : "rgba(20,24,32,.9)"; ctx.fillRect(x + 8, y - 17, w, 15); ctx.fillStyle = "#fff"; ctx.fillText(t, x + 12, y - 6);
      }
    });
  }

  // ---------- drive it yourself ----------
  // A top-down qualifying lap on the real layout. Arrow keys or WASD. The car's speed, acceleration and grip come
  // from your car's ratings, so a faster car really is faster. Your lap is compared with the best possible lap in
  // that car, and that sets how much better or worse than normal your driver qualifies.
  const HW = 7.5; // track half-width (m)
  // how cars of each era compare with today's: mechanical grip, downforce, brakes, power, top speed
  // (1950s: skinny tyres, drum brakes, no wings; 70s: wings and ground effect; 80s: turbos; 90s–2010s: carbon brakes, lots of downforce)
  function eraOf(y) {
    if (!y || y >= 2017) return { l0: 20, l1: 19, br: 34, bk: .004, acc: 1, v: 1 };
    if (y >= 2009) return { l0: 19, l1: 17.5, br: 33, bk: .0038, acc: .98, v: .985 };
    if (y >= 1994) return { l0: 18, l1: 16, br: 31, bk: .0036, acc: .96, v: 1 };
    if (y >= 1983) return { l0: 17, l1: y < 1989 ? 13 : 14.5, br: 27, bk: .003, acc: y < 1989 ? 1.08 : .95, v: y < 1989 ? .99 : .97 };
    if (y >= 1967) return { l0: 14.5, l1: y >= 1977 ? 13 : 7, br: 21, bk: .0018, acc: .82, v: .88 };
    return { l0: 11.5, l1: 1, br: 12, bk: .0005, acc: .6, v: .8 };
  }
  function carModel(car, year) {
    const p = car.power || 85, ad = ((car.aero || 85) + (car.chassis || 85)) / 2, E = eraOf(year);
    return { vmax: (82 + (p - 60) * .24) * E.v, acc: (9 + (p - 60) * .08) * E.acc, brake: E.br, bk: E.bk, l0: E.l0, l1: E.l1, grip: .9 + (ad - 60) * .006, year };
  }
  const latMax = (m, v) => ((m.l0 || 20) + (m.l1 == null ? 19 : m.l1) * Math.min(1, v / m.vmax)) * m.grip;
  const SLM_V = 1.05; // Straight Line Mode: flat wings on the straights, about 5% more top speed
  // the straight-line zones: long runs where no corner limits the car, starting after the exit and closing before the braking
  function zonesOf(tr) {
    if (tr.zones) return tr.zones;
    const m = carModel({}), lim = bestLap(tr, m).vl, n = tr.n, z = new Array(n).fill(false);
    const free = q => lim[q % n] >= m.vmax * .995, d = q => tr.cum[q % n] + Math.floor(q / n) * tr.len;
    let s0 = 0; while (s0 < n && free(s0)) s0++;
    if (s0 === n) return (tr.zones = z);
    for (let k = s0; k < s0 + n; ) {
      if (!free(k)) { k++; continue; }
      let j = k; while (j < s0 + n && free(j)) j++;
      const L = d(j) - d(k);
      if (L > 380) for (let q = k; q < j; q++) { const x = d(q) - d(k); if (x > 70 && x < L - 110) z[q % n] = true; }
      k = j;
    }
    return (tr.zones = z);
  }
  function bestLap(tr, m, zone) {
    // fastest speed the car can carry through each part of the lap, then accelerate/brake between them
    const n = tr.n, P = tr.pts, vl = new Array(n), ds = i => tr.cum[i + 1] - tr.cum[i], EL = elevOf(tr), gr = i => EL ? EL.g[i] * 9.81 : 0;
    for (let i = 0; i < n; i++) {
      const a = P[(i - 4 + n) % n], b = P[i], c = P[(i + 4) % n];
      const ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(c[0] - b[0], c[1] - b[1]), ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
      const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
      const r = area < 1e-3 ? 1e6 : ab * bc * ca / (4 * area);
      // using the full width of the track lets you take a corner on a bigger radius
      const re = r + HW * .8;
      const vc = m.vmax * (zone && zone[i] ? SLM_V : 1);
      const ev = EL ? { k: EL.k[i] } : null;
      let v = vc; for (let k = 0; k < 6; k++) v = Math.min(vc, Math.sqrt(latMax(m, Math.min(v, m.vmax)) * loadF(ev, v, m) * re));
      vl[i] = v;
    }
    const v = vl.slice(), cap = i => m.vmax * (zone && zone[i] ? SLM_V : 1);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; v[j] = Math.min(v[j], Math.sqrt(Math.max(4, v[i] ** 2 + 2 * (m.acc * Math.max(0, 1 - (v[i] / cap(i)) ** 2) - gr(i)) * ds(i)))); }
      for (let i = n - 1; i >= 0; i--) { const j = (i + 1) % n; v[i] = Math.min(v[i], Math.sqrt(Math.max(4, v[j] ** 2 + 2 * (m.brake + (m.bk == null ? .004 : m.bk) * v[j] ** 2 + gr(i)) * ds(i)))); }
    }
    let T = 0; for (let i = 0; i < n; i++) T += ds(i) / ((v[i] + v[(i + 1) % n]) / 2);
    return { T, v, vl };
  }
  function nearest(tr, x, y, hint) {
    let best = hint || 0, bd = Infinity, bt = 0;
    const span = hint == null ? tr.n : 40;
    for (let k = -span; k <= span; k++) {
      const i = ((hint || 0) + k + tr.n * 4) % tr.n, a = tr.pts[i], b = tr.pts[(i + 1) % tr.n];
      const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
      const t = U.clamp(((x - a[0]) * dx + (y - a[1]) * dy) / L2, 0, 1), px = a[0] + dx * t, py = a[1] + dy * t, d = Math.hypot(x - px, y - py);
      if (d < bd) { bd = d; best = i; bt = t; }
    }
    return { i: best, d: bd, s: tr.cum[best] + (tr.cum[best + 1] - tr.cum[best]) * bt };
  }
  // ---------- elevation: real heights along each lap (data_elev.js, from F1 timing telemetry) ----------
  // Per layout point: height h (m), grade g (rise per metre) and vertical curvature k (1/m: + in a dip, - over a crest).
  function elevOf(tr) {
    if (tr.elev !== undefined) return tr.elev;
    const E = tr.real && (window.F1ELEV || {})[tr.id]; if (!E || !E.h || E.h.length < tr.n) return (tr.elev = null);
    const n = tr.n, h = new Float32Array(n), g = new Float32Array(n), k = new Float32Array(n), C = tr.cum;
    for (let i = 0; i < n; i++) h[i] = E.h[i];
    // where the circuit crosses itself (Suzuka's bridge), make sure the top road clears the bottom one like a real bridge
    const X = xingsOf(tr), C0 = tr.cum, ring = (a, b) => { const d = Math.abs(C0[a] - C0[b]); return Math.min(d, tr.len - d); };
    X.forEach(x => { const need = 8.5 - (h[x.a] - h[x.b]) * (h[x.a] >= h[x.b] ? 1 : -1); if (need <= 0) return; const up = h[x.a] >= h[x.b] ? x.a : x.b, lo = up === x.a ? x.b : x.a; x.up = up; x.lo = lo;
      for (let i = 0; i < n; i++) { const du = ring(i, up), dl = ring(i, lo), w = d => d < 45 ? 1 : d > 260 ? 0 : (t => 1 - t * t * (3 - 2 * t))((d - 45) / 215); h[i] += need * .65 * w(du) - need * .35 * w(dl); } });
    X.forEach(x => { if (x.up == null) { x.up = h[x.a] >= h[x.b] ? x.a : x.b; x.lo = x.up === x.a ? x.b : x.a; } });
    const sAt = i => i < 0 ? C[i + n] - tr.len : i >= n ? C[i - n] + tr.len : C[i];
    for (let i = 0; i < n; i++) g[i] = (h[(i + 2) % n] - h[(i - 2 + n) % n]) / Math.max(1, sAt(i + 2) - sAt(i - 2));
    for (let i = 0; i < n; i++) k[i] = (g[(i + 2) % n] - g[(i - 2 + n) % n]) / Math.max(1, sAt(i + 2) - sAt(i - 2));
    for (let pass = 0; pass < 3; pass++) { const t = k.slice(); for (let i = 0; i < n; i++) k[i] = (t[(i - 2 + n) % n] + t[(i - 1 + n) % n] + t[i] + t[(i + 1) % n] + t[(i + 2) % n]) / 5; }
    for (let i = 0; i < n; i++) k[i] = U.clamp(k[i], -.0022, .0022);
    let max = 0; for (let i = 0; i < n; i++) max = Math.max(max, h[i]);
    return (tr.elev = { h, g, k, max, src: E.src, X });
  }
  function roadHash(tr) {
    if (tr._rh) return tr._rh; const CS = 16, H = new Map(), P = tr.pts, E = elevOf(tr);
    P.forEach((q, i) => { const k = Math.floor(q[0] / CS) + "," + Math.floor(q[1] / CS); (H.get(k) || H.set(k, []).get(k)).push(i); });
    return (tr._rh = (x, z, R, y) => { const cx = Math.floor(x / CS), cz = Math.floor(z / CS), rr = Math.ceil(R / CS) + 1;
      for (let a = -rr; a <= rr; a++) for (let c = -rr; c <= rr; c++) { const L = H.get((cx + a) + "," + (cz + c)); if (!L) continue;
        for (const i of L) { const j = (i + 1) % tr.n, ax = P[i][0], az = P[i][1], ex = P[j][0] - ax, ez = P[j][1] - az, L2 = ex * ex + ez * ez || 1, t = U.clamp(((x - ax) * ex + (z - az) * ez) / L2, 0, 1);
          if (Math.hypot(ax + ex * t - x, az + ez * t - z) < R && (y == null || !E || Math.abs(E.h[i] - y) < 4)) return true; } }
      return false; });
  }
  // the places a circuit crosses over itself: indices of the two track points at the crossing
  function xingsOf(tr) {
    if (tr.xings) return tr.xings; const P = tr.pts, n = tr.n, out = [];
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n];
      for (let j = i + 20; j < n; j++) { if (n - j + i < 20) break; const c = P[j], d = P[(j + 1) % n], den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (Math.abs(den) < 1e-9) continue;
        const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) out.push({ a: t < .5 ? i : (i + 1) % n, b: u < .5 ? j : (j + 1) % n }); } }
    return (tr.xings = out);
  }
  function elevAt(tr, s) {
    const E = elevOf(tr); if (!E) return null;
    s = ((s % tr.len) + tr.len) % tr.len; let lo = 0, hi = tr.n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr.cum[m] <= s) lo = m; else hi = m; }
    const j = (lo + 1) % tr.n, t = (s - tr.cum[lo]) / ((tr.cum[lo + 1] - tr.cum[lo]) || 1);
    return { y: E.h[lo] + (E.h[j] - E.h[lo]) * t, g: E.g[lo] + (E.g[j] - E.g[lo]) * t, k: E.k[lo] + (E.k[j] - E.k[lo]) * t };
  }
  const hAt = (tr, s) => { const e = elevAt(tr, s); return e ? e.y : 0; };
  // how much a dip presses the car into the road (more grip) or a crest lifts it (less): 1 = flat
  // (only the car's weight changes, not its downforce, so at speed it matters less)
  const loadF = (e, v, m) => { if (!e) return 1; const w = U.clamp(1 + v * v * e.k / 9.81, .35, 1.6), l0 = (m && m.l0) || 20, l1 = m ? (m.l1 == null ? 19 : m.l1) * Math.min(1, v / m.vmax) : 0; return 1 + (w - 1) * l0 / (l0 + l1); };
  // The ground for the 3D world: a height map. Near the circuit it's the road's own height (so walls, kerbs, the pit lane
  // and the garages sit on it); further out it blends smoothly between the nearby parts of the lap. Where the circuit
  // crosses over itself (Suzuka), the ground stays under the lower road.
  function heightField(tr) {
    if (tr.hf !== undefined) return tr.hf;
    const E = elevOf(tr); if (!E) return (tr.hf = null);
    const n = tr.n, P = tr.pts, h = E.h, [bx0, bz0, bx1, bz1] = tr.box;
    const PX = new Float32Array(n), PZ = new Float32Array(n); for (let i = 0; i < n; i++) { PX[i] = P[i][0]; PZ[i] = P[i][1]; }
    // away from the circuit the land rolls on its own (more around the hilly circuits): a few long, gentle waves
    const amp = U.clamp(E.max * .3, 2, 26), rs = seeded(tr.id + "/land"), W = [...Array(7)].map((_, i) => { const a = rs() * Math.PI * 2, L = [900, 620, 430, 300, 210, 150, 110][i]; return [Math.cos(a) * 2 * Math.PI / L, Math.sin(a) * 2 * Math.PI / L, rs() * 6.28, [1, .8, .6, .45, .3, .2, .12][i]]; });
    const land = (x, z, d) => { const t = U.clamp((d - 60) / 260, 0, 1); if (!t) return 0; let y = 0; W.forEach(([kx, kz, ph, w]) => { y += Math.sin(x * kx + z * kz + ph) * w; }); return y / 2.2 * amp * t * t * (3 - 2 * t); };
    const grid = (pad, cs, fine) => {
      const gx0 = bx0 - pad, gz0 = bz0 - pad, nx = Math.ceil((bx1 - bx0 + 2 * pad) / cs) + 1, nz = Math.ceil((bz1 - bz0 + 2 * pad) / cs) + 1, A = new Float32Array(nx * nz);
      for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
        const x = gx0 + ix * cs, z = gz0 + iz * cs; let d1 = 1e18, i1 = 0, sw = 0, swh = 0;
        for (let k = 0; k < n; k++) { const dx = PX[k] - x, dz = PZ[k] - z, d2 = dx * dx + dz * dz; if (d2 < d1) { d1 = d2; i1 = k; } const w = 1 / (d2 * d2 + 1); sw += w; swh += w * h[k]; }
        const d = Math.sqrt(d1), idw = swh / sw + land(x, z, d); let y = idw;
        if (fine && d < 70) {
          // project onto the nearest bit of road for its exact height
          let hp = h[i1], bd = 1e18;
          for (const a of [(i1 - 1 + n) % n, i1]) { const b = (a + 1) % n, ex = PX[b] - PX[a], ez = PZ[b] - PZ[a], L2 = ex * ex + ez * ez || 1, t = U.clamp(((x - PX[a]) * ex + (z - PZ[a]) * ez) / L2, 0, 1), qx = PX[a] + ex * t - x, qz = PZ[a] + ez * t - z, dd = qx * qx + qz * qz; if (dd < bd) { bd = dd; hp = h[a] + (h[b] - h[a]) * t; } }
          if (d < 45) for (let k = 0; k < n; k++) { const ck = Math.abs(k - i1), cyc = Math.min(ck, n - ck); if (cyc < 25) continue; const dx = PX[k] - x, dz = PZ[k] - z; if (dx * dx + dz * dz < 900 && h[k] < hp - 3) {
            const k2 = (k + 1) % n, ex = PX[k2] - PX[k], ez = PZ[k2] - PZ[k], L2 = ex * ex + ez * ez || 1, tt = U.clamp(((x - PX[k]) * ex + (z - PZ[k]) * ez) / L2, 0, 1), qx = PX[k] + ex * tt - x, qz = PZ[k] + ez * tt - z;
            if (qx * qx + qz * qz < 22 * 22) hp = Math.min(hp, h[k] + (h[k2] - h[k]) * tt - .2); } }
          const t = U.clamp((d - 45) / 25, 0, 1), s = t * t * (3 - 2 * t); y = hp + (idw - hp) * s;
        }
        A[iz * nx + ix] = y;
      }
      return { gx0, gz0, nx, nz, cs, A };
    };
    const t0 = performance.now(), F = grid(260, 6, true), Cg = grid(2600, 48, false);
    const look = (g, x, z) => { let fx = (x - g.gx0) / g.cs, fz = (z - g.gz0) / g.cs; fx = U.clamp(fx, 0, g.nx - 1.001); fz = U.clamp(fz, 0, g.nz - 1.001); const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz, A = g.A, o = iz * g.nx + ix;
      return (A[o] * (1 - tx) + A[o + 1] * tx) * (1 - tz) + (A[o + g.nx] * (1 - tx) + A[o + g.nx + 1] * tx) * tz; };
    const inF = (x, z) => x >= F.gx0 && z >= F.gz0 && x <= F.gx0 + (F.nx - 1) * F.cs && z <= F.gz0 + (F.nz - 1) * F.cs;
    const Y = (x, z) => inF(x, z) ? look(F, x, z) : look(Cg, x, z);
    tr.hfMs = performance.now() - t0;
    return (tr.hf = { F, C: Cg, Y, look, inF });
  }
  // Sea and lakes sit low: the ground dips under the water, and the water sits at the level of the road beside it.
  function waterField(HF, tr, W) {
    if (!HF || !W || (!W.lake && !W.sea)) return HF;
    const E = elevOf(tr), F = { ...HF.F, A: HF.F.A.slice() }, Cg = { ...HF.C, A: HF.C.A.slice() };
    let lakeL = 0, seaL = 0;
    if (W.lake) { let m = 1e9; W.lake.poly.forEach(([x, z]) => { const q = nearest(tr, x, z); m = Math.min(m, E.h[q.i]); }); lakeL = Math.max(0, m - 1.5); W.lake.m.position.y = lakeL + .05; W.lake.m.userData.noElev = 1; }
    if (W.sea) { const q = nearest(tr, W.sea.p[0], W.sea.p[1]); seaL = Math.max(0, E.h[q.i] - 1.5); W.sea.m.position.y = seaL + .05; W.sea.m.userData.noElev = 1; }
    const inPoly = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    [F, Cg].forEach(g => { for (let iz = 0; iz < g.nz; iz++) for (let ix = 0; ix < g.nx; ix++) { const x = g.gx0 + ix * g.cs, z = g.gz0 + iz * g.cs, o = iz * g.nx + ix;
      if (W.lake && inPoly(W.lake.poly, x, z)) g.A[o] = Math.min(g.A[o], lakeL - 1.2);
      if (W.sea) { const S = W.sea, sd = (x - S.p[0]) * S.nx + (z - S.p[1]) * S.nz - S.edge, t = U.clamp((sd + 35) / 40, 0, 1); if (t > 0) g.A[o] = g.A[o] + (Math.min(g.A[o], seaL - 1.2) - g.A[o]) * t * t * (3 - 2 * t); } } });
    const inF = HF.inF, look = HF.look;
    return { F, C: Cg, look, inF, Y: (x, z) => inF(x, z) ? look(F, x, z) : look(Cg, x, z) };
  }
  // Put the finished scenery on the height map: big meshes follow it vertex by vertex (so a long grandstand on a slope
  // follows the slope), instanced things (trees, fans, posts, buildings) move up per instance, and objects marked rigid
  // (animated people, landmarks) move as a whole.
  // Safety net for the scenery: a building, stand, sign or tree whose footprint covers a road (another stretch of the
  // circuit running close by, a tight hairpin) is removed, and so is any instanced object standing on a road.
  // Things meant to be over the road (the start gantry, bridges, the start line and paint) are high up or flat.
  function clearRoads(scene, tr, skip) {
    const on = roadHash(tr), inv = new THREE.Matrix4(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), bb = new THREE.Box3(), tb = new THREE.Box3(); let gone = 0;
    scene.updateMatrixWorld(true);
    scene.children.slice().forEach(o => {
      if (skip.has(o) || o.isLight || o.isPoints || o.isLine || o.isLineSegments || o.userData.overRoad) return;
      if (o.isInstancedMesh) { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); if (g.boundingBox.max.y - g.boundingBox.min.y < .15) return;
        const rad = Math.max(.6, Math.hypot(g.boundingBox.max.x - g.boundingBox.min.x, g.boundingBox.max.z - g.boundingBox.min.z) / 2); let hit = 0;
        for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, m4); m4.premultiply(o.matrixWorld); v.setFromMatrixPosition(m4); if (v.y > 4 || m4.elements[0] === 0 && m4.elements[5] === 0) continue;
          const sc = Math.hypot(m4.elements[0], m4.elements[1], m4.elements[2]); if (on(v.x, v.z, HW - .2 + rad * sc * .5)) { m4.makeScale(0, 0, 0); o.setMatrixAt(k, m4); hit++; } }
        if (hit) { o.instanceMatrix.needsUpdate = true; gone += hit; } return; }
      // a group (a pit building, a grandstand…): test each of its pieces on its own, so one long building beside a
      // curving straight isn't thrown away because its overall box happens to reach the track
      const parts = []; o.traverse(c => { if (c.isMesh && c.geometry && c.visible !== false) parts.push(c); });
      if (parts.length > 1) { parts.forEach(c => { if (!c.userData.overRoad && covers(c)) { c.visible = false; c.userData.clearedRoad = true; gone++; } }); return; }
      if (covers(o)) { o.visible = false; o.userData.clearedRoad = true; gone++; }
    });
    // does this object's own (rotated) box stand on the road? tested against the road points it could cover
    function covers(o) {
      bb.makeEmpty(); o.updateMatrixWorld(true); inv.copy(o.matrixWorld).invert();
      o.traverse(c => { if (!c.isMesh || !c.geometry) return; const g = c.geometry; if (!g.boundingBox) g.computeBoundingBox(); tb.copy(g.boundingBox).applyMatrix4(m4.multiplyMatrices(inv, c.matrixWorld)); bb.union(tb); });
      if (bb.isEmpty()) return false; const sz = bb.getSize(v); if (sz.y < .25 || Math.max(sz.x, sz.z) > 500) return false;
      const wb = new THREE.Box3().setFromObject(o); if (wb.min.y > 3.5) return false;
      const P = tr.pts, n = tr.n, pp = new THREE.Vector3();
      for (let i = 0; i < n; i++) { const q = P[i]; if (q[0] < wb.min.x - HW || q[0] > wb.max.x + HW || q[1] < wb.min.z - HW || q[1] > wb.max.z + HW) continue;
        const a = P[(i - 1 + n) % n], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
        for (const off of [0, -HW + 1, HW - 1]) { pp.set(q[0] - dy / L * off, 1, q[1] + dx / L * off).applyMatrix4(inv);
          if (pp.x > bb.min.x && pp.x < bb.max.x && pp.z > bb.min.z && pp.z < bb.max.z && bb.min.y < 3) return true; } }
      return false;
    }
    return gone;
  }
  function elevateScene(scene, Y, skip) {
    scene.updateMatrixWorld(true);
    const used = new Set(), v = new THREE.Vector3(), inv = new THREE.Matrix4(), M = new THREE.Matrix4(), W = new THREE.Matrix4(), T = new THREE.Matrix4();
    const visit = o => {
      if (skip.has(o) || o.isCamera || o.isLight || o.isSprite || o.isPoints || (o.userData && o.userData.noElev)) return;
      if (o.userData && o.userData.rigid) { o.getWorldPosition(v); const dy = Y(v.x, v.z); v.y += dy; o.parent.worldToLocal(v); o.position.copy(v); return; }
      if (o.isInstancedMesh) {
        inv.copy(o.matrixWorld).invert();
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); W.multiplyMatrices(o.matrixWorld, M); v.setFromMatrixPosition(W); T.makeTranslation(0, Y(v.x, v.z), 0); W.premultiply(T); M.multiplyMatrices(inv, W); o.setMatrixAt(i, M); }
        o.instanceMatrix.needsUpdate = true; if (o.computeBoundingSphere) o.computeBoundingSphere();
      } else if ((o.isMesh || o.isLineSegments || o.isLine) && o.geometry && !(o.geometry.userData && o.geometry.userData.elev)) {
        if (used.has(o.geometry)) o.geometry = o.geometry.clone(); used.add(o.geometry);
        const pos = o.geometry.attributes.position; inv.copy(o.matrixWorld).invert();
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); v.y += Y(v.x, v.z); v.applyMatrix4(inv); pos.setXYZ(i, v.x, v.y, v.z); }
        pos.needsUpdate = true; o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox();
        const bb = o.geometry.boundingBox; if (bb && Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) > 40 && o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      }
      o.children.slice().forEach(visit);
    };
    scene.children.slice().forEach(visit);
  }
  function newCar(tr, m, startS) {
    const p = at(tr, startS / tr.len);
    return { x: p.x, y: p.y, h: p.ang, v: 62, steer: 0, idx: nearest(tr, p.x, p.y).i, s: startS, off: 0, dist: 0 };
  }
  // ---------- tyres ----------
  const TY = { S: { n: "Soft", c: "#ef4444", g: 1.035, r: 1.55 }, M: { n: "Medium", c: "#facc15", g: 1, r: 1 }, H: { n: "Hard", c: "#f1f5f9", g: .97, r: .62 }, I: { n: "Inter", c: "#22c55e", g: 1, r: .9 } };
  const WEAR_K = { off: 0, low: .5, normal: 1, high: 1.8 };
  // grip fades slowly with wear, then drops off a cliff past ~70%; tyres also want to sit in their 89–105 °C window
  const wearF = w => U.clamp(w < .7 ? 1 - w * .04 : 1 - .028 - (w - .7) * .22, .72, 1.05);
  const tempF = T => 1 - U.clamp((Math.abs(T - 97) - 8) / 60, 0, .1);
  const avgT = t => t.T ? (t.T[0] + t.T[1] + t.T[2] + t.T[3]) / 4 : 97;
  // Thermal tyres: each tyre has a surface (heats and cools in a second or two with sliding, load and airflow) and a
  // core (follows the surface over tens of seconds, plus brake heat through the rim). Grip comes from both, around each
  // compound's own window: softs like it cooler, hards hotter. A hot surface on a cold core grains (lost grip that
  // cleans up after a few corners); a core cooked well past its window blisters (lost grip that stays).
  const TWIN = { S: 93, M: 101, H: 108, I: 68, W: 55 };
  const tGrip = (t, i) => { const w = TWIN[t.c] || 100, x = .3 * t.S[i] + .7 * t.T[i], d = x - w; return 1 - U.clamp((Math.abs(d) - (d < 0 ? 15 : 14)) / (d < 0 ? 90 : 75), 0, .06); };
  const thermF = t => { if (!t.T) return 1; if (!t.S) return tempF(avgT(t)); let g = 0; for (let i = 0; i < 4; i++) g += tGrip(t, i); return g / 4 * (1 - Math.min(.045, (t.gr || 0) * .045)) * (1 - Math.min(.06, (t.bl || 0) * .06)) * (t.rub || 1); };
  const tyreGrip = t => TY[t.c].g * wearF(t.w) * thermF(t) * wxGrip(t.c) * (G && G.rubF ? G.rubF : 1);
  const nextTyre = c => c === "I" ? "I" : c === "H" ? "M" : "H";
  const newTyres = (c, T0) => ({ c, w: 0, wc: [0, 0, 0, 0], T: [T0, T0, T0, T0], S: [T0, T0, T0, T0], gr: 0, bl: 0 });
  // ---------- your best-lap ghost, kept per circuit (and car era) between sessions ----------
  const ghostKey = G => `gp-ghost-${G.tr.id}${G.opts.year && G.opts.year < 2026 ? "-" + G.opts.year : ""}`;
  function ghostSave(G, t) {
    try { const k = ghostKey(G), old = JSON.parse(localStorage.getItem(k) || "null"); if (old && old.t <= t) return;
      const s = []; let last = -1; G.rec.forEach(r => { if (r[0] - last >= .1) { s.push([+r[0].toFixed(2), +r[1].toFixed(2), +r[2].toFixed(2), +r[3].toFixed(3)]); last = r[0]; } });
      localStorage.setItem(k, JSON.stringify({ t, at: Date.now(), s })); } catch (e) { }
  }
  function ghostLoad(G) { try { const o = JSON.parse(localStorage.getItem(ghostKey(G)) || "null"); if (o && o.s && o.s.length > 20) { G.ghost = { s: o.s, i: 0, saved: true, t: o.t }; return o.t; } } catch (e) { } return null; }
  // ---------- changing weather ----------
  // A shower arrives part way through the race, builds, then eases off. Standing water builds and drains over laps,
  // a dry line forms once the rain stops, and each compound has its own grip curve against how wet the track is:
  // slicks win when it's dry, inters on a damp track, full wets when there's standing water.
  TY.W = { n: "Wet", c: "#3b82f6", g: 1, r: .8 };
  const wetTy = c => c === "I" || c === "W";
  const WX_X = [0, .15, .35, .6, .8, 1], WX_T = { dry: [1, .9, .75, .6, .52, .45], I: [.9, .93, .92, .86, .78, .7], W: [.83, .84, .85, .85, .83, .8] };
  function wxGrip(c) {
    if (!G || !G.wx) return 1; const w = G.wx.weff, T = WX_T[wetTy(c) ? c : "dry"];
    for (let i = 1; i < WX_X.length; i++) if (w <= WX_X[i]) return T[i - 1] + (T[i] - T[i - 1]) * (w - WX_X[i - 1]) / (WX_X[i] - WX_X[i - 1]);
    return T[T.length - 1];
  }
  function wxPlan(laps, lapT) {
    const T = Math.max(90, laps * lapT), r = Math.random, t0 = T * (.16 + r() * .2), peak = .42 + r() * .5, t1 = t0 + T * (.07 + r() * .08), t2 = t1 + T * (.14 + r() * .18), t3 = t2 + T * (.05 + r() * .06);
    return { T, t0, pts: [[0, 0], [t0, 0], [t0 + T * .02, .14], [t1, peak], [t2, peak * (.7 + r() * .3)], [t3, 0], [T * 4, 0]], rain: 0, water: 0, line: 0, weff: 0, said: {} };
  }
  function wxRainAt(W, t) { const p = W.pts; for (let i = 1; i < p.length; i++) if (t <= p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (t - p[i - 1][0]) / Math.max(1e-6, p[i][0] - p[i - 1][0]); return 0; }
  const TC = h => window.THREE ? new THREE.Color(h) : null, WET_C = TC(0x575c66), WHITE = TC(0xffffff), FOG_WET = TC(0x8d99a6), RUB = TC(0x050505), DRYL = TC(0x6e6e70);
  function wxVisual(V, G) {
    const W = G.wx, X = V.wxR; X && (X.rs += (W.rain - X.rs) * .02); const r = X ? X.rs : W.rain, w = W.water, L = U.clamp(W.line * Math.min(1, w * 3), 0, 1);
    if (V.rain) { V.rain.visible = r > .02; V.rain.material.opacity = .12 + .45 * r; V.rain.geometry.setDrawRange(0, Math.floor(V.rain.geometry.attributes.position.count * Math.min(1, r * 1.3) / 2) * 2); }
    if (!X) return;
    const k = w * (1 - .35 * L);
    X.road.roughness = 1 - .78 * k; X.road.envMapIntensity = .18 + .42 * k; X.road.color.copy(WHITE).lerp(WET_C, k); X.road.normalScale.setScalar(.42 + .2 * k);
    // the drying line: a lighter, matte strip on a dark wet track
    X.rubM.color.copy(RUB).lerp(DRYL, L); X.rubM.opacity = .28 - .18 * w + L * .3; X.rubM.roughness = .55 + .45 * L;
    V.scene.fog.color.copy(X.fogC).lerp(FOG_WET, r); V.scene.fog.near = X.fogN + (90 - X.fogN) * r; V.scene.fog.far = X.fogF + (700 - X.fogF) * r;
    if (V.sun) V.sun.intensity = X.sunI * (1 - .72 * r); X.hemi.intensity = X.hemiI + (.9 - X.hemiI) * r;
    if (X.storm) X.storm.material.opacity = r * .82; if (X.gain != null) V.skyObj.material.uniforms.uGain.value = X.gain * (1 - .4 * r);
    if (V.flare) V.flare.visible = r < .1;
  }
  function wxTick(G, dt) {
    const W = G.wx; if (!W || G.phase !== "run") return; const t = G.raceT || 0, lap = Math.max(40, G.opt || 90);
    W.rain = Math.max(0, wxRainAt(W, t) * (1 + Math.sin(G.clock * .23) * .12));
    const tgt = Math.min(1, W.rain * 1.3);
    W.water = U.clamp(W.water + (tgt - W.water) * dt / (tgt > W.water ? lap * .55 : lap * 1.5), 0, 1);
    W.line = U.clamp(W.line + (W.rain < .1 ? dt / (lap * 1.1) : -dt / (lap * .25)), 0, 1);
    W.weff = W.water * (1 - .5 * W.line); G.wet = W.weff > .3;
    // the pit wall keeps you informed
    const S = W.said, me = G.tyre.c, say = (k, txt, f) => { if (!S[k]) { S[k] = 1; radio(G, txt, 5); if (f) f(); } };
    if (t > W.t0 - lap * 1.3 && t < W.t0) { const m = Math.max(1, Math.round((W.t0 - t) / 60)); say("fc", `Weather update: rain is ${m === 1 ? "about a minute" : `about ${m} minutes`} away. We'll keep watching it.`); }
    if (W.rain > .08) say("start", "It's starting to rain. Track is getting damp in places, careful on the white lines.");
    if (W.weff > .2 && !wetTy(me) && !S.int) { S.int = 1; G.next = "I"; radioAsk(G, "Track's wet now, inters are the tyre. Box this lap?", [["Box for inters", () => { G.next = "I"; G.boxReq = true; }, "Copy, box box. Inters ready."], ["Stay out on slicks", () => { }, "Okay, your call. It's slippery out there."]]); }
    if (W.weff > .66 && me === "I") say("wets", "It's really coming down. Full wets are ready if you want them.", () => { G.next = "W"; });
    if (S.start && W.rain < .04 && W.water > .2) say("stop", "Rain has stopped. A dry line will start to come in.");
    if (S.stop && W.weff < .13 && wetTy(me) && !S.slk) { S.slk = 1; G.next = "M"; radioAsk(G, "Dry line's there now. Slicks are the tyre. Box for mediums?", [["Box for mediums", () => { G.next = "M"; G.boxReq = true; }, "Box, box. Mediums."], ["Softs, please", () => { G.next = "S"; G.boxReq = true; }, "Copy, softs it is. Box this lap."], ["Stay out", () => { }, "Okay, staying out."]]); }
  }
  // what an AI crew bolts on at a stop
  const aiTyre = E => { if (G && G.wx) { const w = G.wx.weff; if (w > .68) return "W"; if (w > .18) return "I"; if (wetTy(E.ty.c)) return "M"; } return nextTyre(E.ty.c); };
  const aiWrongTyre = a => { if (!G || !G.wx) return false; const w = G.wx.weff, j = ((a.ph || 0) * 997 % 1) * .08; return (!wetTy(a.ty.c) && w > .2 + j) || (wetTy(a.ty.c) && w < .12 - j * .5) || (a.ty.c === "I" && w > .72 + j); };
  // each corner wears and heats on its own: the outside tyres in a corner, the fronts under braking, the rears on the power
  function tyres(G, dt, thr, brk, yaw, grass) {
    const c = G.car, t = G.tyre, lat = U.clamp(Math.abs(yaw) * c.v / Math.max(1, latMax(G.m, c.v)), 0, 1.2), right = yaw > 0;
    const base = G.mode === "race" && !G.held ? c.v * dt * G.wearPerM * TY[t.c].r * WEAR_K[G.cfg.wear] * .62 * (1 + (c.scrub || 0) * 1.5 + (grass ? .5 : 0)) : 0;
    for (let i = 0; i < 4; i++) {
      const front = i < 2, left = i % 2 === 0, outer = right ? left : !left;
      const load = 1 + lat * (outer ? .7 : -.35) + (front ? brk * .45 : thr * .35);
      t.wc[i] += base * load * (c.lock && front ? 6 : 1) * (c.spinR && !front ? 5 : 1) * (G.wx && wetTy(t.c) && G.wx.weff < .15 ? 3.2 : 1);
      const target = 66 + c.v * .3 + lat * 30 * (outer ? 1.15 : .7) + (front ? brk * 20 : thr * 12) + (c.scrub || 0) * 45 + ((c.lock && front) || (c.spinR && !front) ? 70 : 0) - (G.wx ? G.wx.weff * (wetTy(t.c) ? 6 : 30) - (wetTy(t.c) ? (1 - G.wx.weff) * 16 : 0) : G.wet ? (wetTy(t.c) ? 4 : 25) : 0);
      if (!t.S) t.S = t.T.slice();
      // surface: fast, driven by sliding and load, cooled by the air at speed; core: slow, fed by the surface and the brakes
      const sT = target + lat * 6 * (outer ? 1 : .4) + (c.scrub || 0) * 22 - c.v * .05;
      t.S[i] += (sT - t.S[i]) * (sT > t.S[i] ? .7 : .45) * dt;
      const cT = t.S[i] * .82 + 14 + (front ? Math.max(0, (G.brT || 300) - 300) * .02 : 0);
      t.T[i] += (cT - t.T[i]) * .09 * dt;
      // graining and blistering
      const w = TWIN[t.c] || 100;
      if (t.S[i] - t.T[i] > 28 && lat > .7) t.gr = Math.min(1, (t.gr || 0) + dt * .05); else t.gr = Math.max(0, (t.gr || 0) - dt * .012);
      if (t.T[i] > w + 26) t.bl = Math.min(1, (t.bl || 0) + dt * .02);
    }
    t.w = (t.wc[0] + t.wc[1] + t.wc[2] + t.wc[3]) / 4 * .6 + Math.max(...t.wc) * .4;
  }
  // ---------- damage ----------
  // Parts take damage separately, like the F1 games: each front-wing half, the rear wing, the floor, each corner's
  // suspension, and punctures. Where the hit lands decides what breaks; how hard decides how much.
  const DMG0 = () => ({ fwL: 0, fwR: 0, rw: 0, floor: 0, susp: [0, 0, 0, 0], punct: -1, fw: 0, lost: { fwL: 0, fwR: 0, rw: 0 } });
  const dmgScale = G => !G.cfg || G.cfg.damage === "off" ? 0 : G.cfg.damage === "reduced" ? .4 : 1;
  function hurt(G, part, x) {
    const k = dmgScale(G); if (!k || x <= 0) return; const D = G.dmg, add = x * k;
    if (part === "punct") { if (D.punct < 0 && Math.random() < add * 2.2) { D.punct = x.i != null ? x.i : 0; } return; }
    if (part.startsWith("susp")) { const i = +part.slice(4); D.susp[i] = Math.min(1, D.susp[i] + add); }
    else D[part] = Math.min(1, D[part] + add);
    D.fw = Math.max(D.fwL, D.fwR);
  }
  function punct(G, i, chance) { const k = dmgScale(G); if (k && G.dmg.punct < 0 && Math.random() < chance * (k === 1 ? 1 : .5)) { G.dmg.punct = i; radio(G, `Puncture! ${["Front left", "Front right", "Rear left", "Rear right"][i]}. Box this lap, press P.`, 5); flash(G, "💥 Puncture!", "bad", 2.5); } }
  // a hit from a direction in the car's own frame (fwd: + is ahead of the car, lat: + is the car's left)
  function impact(G, fwd, lat, speed) {
    const e = Math.max(0, speed - 3) * .03; if (!dmgScale(G) || e <= 0) return;
    const before = Object.assign({}, G.dmg, { susp: G.dmg.susp.slice() }), L = lat >= 0;
    if (fwd > .55) { // nose first: the front wing takes it (the side the hit is on more)
      hurt(G, "fwL", e * (L || Math.abs(lat) < .3 ? 1 : .35)); hurt(G, "fwR", e * (!L || Math.abs(lat) < .3 ? 1 : .35));
      if (e > .5) { hurt(G, "floor", e * .3); hurt(G, L ? "susp0" : "susp1", (e - .5) * .8); }
    } else if (fwd < -.55) { hurt(G, "rw", e * .9); hurt(G, "floor", e * .25); if (e > .5) hurt(G, L ? "susp2" : "susp3", (e - .5) * .7); }
    else { // a side hit: wheels and suspension on that side, and the wing endplate
      const f = fwd >= 0; hurt(G, L ? (f ? "susp0" : "susp2") : (f ? "susp1" : "susp3"), e * .7); hurt(G, L ? (f ? "susp2" : "susp0") : (f ? "susp3" : "susp1"), e * .3);
      hurt(G, L ? "fwL" : "fwR", e * .35); punct(G, (L ? 0 : 1) + (f ? 0 : 2), e * .5);
    }
    const D = G.dmg;
    if (before.fw < .25 && D.fw >= .25) radio(G, `Front wing damage, ${Math.round(D.fw * 100)}%. Box for a new nose? Press P.`, 5);
    else if (before.rw < .3 && D.rw >= .3) radio(G, `Rear wing's damaged. You'll be loose on the rear. Box? Press P.`, 5);
    else if (Math.max(...before.susp) < .3 && Math.max(...D.susp) >= .3) radio(G, `Suspension damage. The car will pull; we can't fix that in the pits.`, 5);
  }
  // what the damage does to the car: grip at each end, pull to one side, top speed
  function dmgEffects(G) {
    const D = G.dmg, P = D.punct;
    const fF = (1 - D.fw * .12 - (D.fwL + D.fwR) * .08) * (1 - (D.susp[0] + D.susp[1]) * .16) * (P === 0 || P === 1 ? .5 : 1);
    const fR = (1 - D.rw * .32) * (1 - (D.susp[2] + D.susp[3]) * .16) * (P === 2 || P === 3 ? .45 : 1);
    const pull = (D.fwR - D.fwL) * .7 + (D.susp[1] + D.susp[3] - D.susp[0] - D.susp[2]) * .9 + (P === 0 || P === 2 ? -1.4 : P === 1 || P === 3 ? 1.4 : 0);
    return { fF, fR, all: 1 - D.floor * .14, pull, vmax: (P >= 0 ? .55 : 1) * (1 + D.rw * .015) * (Math.max(...D.susp) >= 1 ? .45 : 1) };
  }

  // ---------- physics (your car) ----------
  // A dynamic "bicycle" model, the approach most racing games build on: the car has a heading, a forward speed, a
  // sideways speed and a yaw rate. Each axle's tyres make a sideways force from their slip angle on a Pacejka-style
  // "magic formula" curve (grip builds, peaks around 7°, then falls away as the tyre slides), capped by the load on
  // that axle (weight moves forward under braking and back under power) and by the grip already used for braking or
  // traction (the friction circle). Understeer, oversteer, wheelspin, lock-ups and slides come out of that.
  const CAR = { a: 1.98, b: 1.62, L: 3.6, h: .32, I: 1.5 }; // CG→front axle, CG→rear axle, wheelbase, CG height (m), yaw inertia ÷ mass (m²)
  const ALPHA_PK = .12;
  // sideways force against slip angle: rises to a peak, then (unlike before) only falls away gently, to about three
  // quarters, like a real slick. Past the limit the car slides progressively instead of snapping round.
  const TC_PK = .147;
  const tyreCurve = al => { const a = Math.abs(al); if (a <= TC_PK) { const x = 9 * al; return Math.sin(1.9 * Math.atan(x - .55 * (x - Math.atan(x)))); } return Math.sign(al) * (1 - .26 * (1 - Math.exp(-(a - TC_PK) / .1))); };
  // full steering lock shrinks with speed (like the F1 games' steering linearity): about the angle that reaches peak grip
  const steerMax = (v, mu) => U.clamp(CAR.L * mu / Math.max(v * v, 1) + ALPHA_PK * 1.3, .075, .42);
  // keys: booleans from the keyboard, or analog {sx, thr, brk} from a controller
  function step(G, dt, keys) {
    const c = G.car, m = G.m, tr = G.tr, cfg = G.cfg;
    if (c.vy == null) { c.vy = 0; c.r = 0; } if (c.ax == null || isNaN(c.ax)) c.ax = 0; if (c.ay == null || isNaN(c.ay)) c.ay = 0;
    const steerIn = keys.sx != null ? keys.sx : (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
    const thr = G.held ? 0 : keys.thr != null ? keys.thr : keys.up ? 1 : 0, brk = G.held ? 1 : keys.brk != null ? keys.brk : keys.down ? 1 : 0;
    // keys: quick to turn in, quicker to let go, and a little calmer at high speed so a tap doesn't unsettle the car
    { const kr = keys.sx != null ? 9 : (Math.abs(steerIn) < Math.abs(c.steer) || steerIn * c.steer < 0 ? 7 : 5.4) * (1 - .25 * U.clamp((c.v - 40) / 50, 0, 1)); c.steer += U.clamp(steerIn - c.steer, -dt * kr, dt * kr); }
    const near = nearest(tr, c.x, c.y, c.idx); c.idx = near.i;
    // reverse gear: stop, keep holding the brake for half a second, and the brake drives you backwards (throttle: forwards again)
    if (!G.bot && G.phase === "run" && !c.pit && !G.held) {
      if (!c.rev && c.v < .4 && brk > .5 && thr < .1) { c.revT = (c.revT || 0) + dt; if (c.revT > .5) { c.rev = true; c.vr = 0; flash(G, "R · REVERSE", "", 1.2); } } else if (!c.rev) c.revT = 0;
    }
    if (c.rev) {
      if (thr > .15 && (c.vr || 0) > -.5) { c.rev = false; c.vr = 0; c.revT = 0; }
      else {
        c.vr = c.vr || 0; if (thr > .15) c.vr = Math.min(0, c.vr + 14 * dt); else c.vr += U.clamp(-brk * 7.5 - c.vr, -5 * dt, 9 * dt);
        const delta = c.steer * .4; c.delta = delta; c.r = c.vr * Math.tan(delta) / CAR.L; c.h += c.r * dt;
        c.x += Math.cos(c.h) * c.vr * dt; c.y += Math.sin(c.h) * c.vr * dt; c.v = 0; c.vy = 0; c.thr = 0; c.brk = brk; c.spin = (c.spin || 0) + c.vr * dt / .37; c.scrub = 0; c.lock = false; c.spinR = false;
        const n2 = nearest(tr, c.x, c.y, c.idx); c.idx = n2.i; const p0 = tr.pts[n2.i], p1 = tr.pts[(n2.i + 1) % tr.n]; c.lane = Math.sign((p1[0] - p0[0]) * (c.y - p0[1]) - (p1[1] - p0[1]) * (c.x - p0[0])) * n2.d;
        const [wLo, wHi] = pitRoad(G, n2.s, c.lane).bounds; if (c.lane > wHi || c.lane < wLo) { const p = at(tr, n2.s / tr.len), tl = U.clamp(c.lane, wLo, wHi); c.x = p.x - Math.sin(p.ang) * tl; c.y = p.y + Math.cos(p.ang) * tl; c.lane = tl; c.vr = 0; }
        let ds = n2.s - c.s; if (ds < -tr.len / 2) ds += tr.len; if (ds > tr.len / 2) ds -= tr.len; c.s = (c.s + ds + tr.len) % tr.len; c.dist += ds; return ds;
      }
    }
    // 2026 active aero: Straight Line Mode only in the zones; braking or turning hard flips it back to Corner Mode
    const zone = !G.noAero && !(G.sc && G.clock >= G.sc.t0) && tr.zones[near.i]; if (G.sc && G.boost) G.boost = false;
    if (G.slm && (!zone || brk > .2 || Math.abs(c.steer) > .45)) G.slm = false;
    if (G.autoAero && zone && !G.slm && thr > .8 && brk < .1 && Math.abs(c.steer) < .25) G.slm = true;
    { const p0 = tr.pts[near.i], p1 = tr.pts[(near.i + 1) % tr.n]; c.lane = Math.sign((p1[0] - p0[0]) * (c.y - p0[1]) - (p1[1] - p0[1]) * (c.x - p0[0])) * near.d; }
    const PR = pitRoad(G, near.s, c.lane), onGrass = near.d > HW + 1.2 && !PR.road, onKerb = near.d > HW - .5 && near.d <= HW + 1.6 && !PR.road, E = dmgEffects(G);
    // track limits: all four wheels past the white line
    if (G.phase === "run" && !PR.road && near.d > HW + 1.05 && c.v > 15 && !c.tlOut) { c.tlOut = true; trackLimit(G); } else if (near.d < HW - .3) c.tlOut = false;
    const EV = elevAt(tr, near.s); c.ev = EV;
    let mu = latMax(m, Math.max(0, c.v)) * loadF(EV, Math.max(0, c.v), m) * (onGrass ? (G.harsh ? .32 : .45) : 1) * tyreGrip(G.tyre) * (G.slm ? .72 : 1) * E.all * (onKerb ? (G.su && G.su.rh < 3 ? .88 : .94) : 1);
    const v = Math.max(0, c.v);
    // the air behind another car: a tow on the straights (less drag), dirty air in the corners (less downforce, so less grip)
    let tow = 0, dirty = 0;
    if (G.mode === "race" && !c.pit && G.phase === "run") { const myS = c.dist; for (const o of G.all) { if (o === c || o.pit || o.dnf || o.hide) continue; const g = o.dist - myS; if (g <= 2 || g > 60) continue;
      const ol = o === G.car ? o.lane : (o.lane || 0) + (o.rlk || 0) * rlAt(tr, o.dist); if (Math.abs(ol - c.lane) > 2.6) continue; tow = Math.max(tow, (1 - g / 60) ** 1.2); if (g < 30) dirty = Math.max(dirty, 1 - g / 30); } }
    c.tow = tow; c.dirty = dirty;
    mu *= 1 - .09 * dirty * U.clamp((v - 25) / 45, 0, 1);
    // a heavily loaded tyre gives a little less grip per kilo (load sensitivity): the limit is a touch lower than the sum of its parts
    mu *= 1 - .012 * Math.min(1.3, Math.abs(c.ay || 0) / Math.max(mu, 1)) ** 2;
    // marbles: later in a race, rubber collects off the racing line
    if (G.mode === "race" && G.raceT > 90 && !PR.road && Math.abs(c.lane - rlAt(tr, near.s)) > 3.4) mu *= 1 - .05 * Math.min(1, G.raceT / 1500);
    // steering angle at the front wheels
    const delta = c.steer * steerMax(v, mu); c.delta = delta;
    // what the driver asks for, along the car
    const vmax = m.vmax * (G.slm ? SLM_V : 1) * (G.boost ? 1.025 : 1) * E.vmax, accF = 1 - G.fuel * .05;
    let drive = thr * (m.acc * Math.max(0, 1 - (v / vmax) ** 2) + .0016 * v * v * (v < vmax ? 1 : 0)) * accF + (G.boost ? 2.2 * thr : 0);
    if (G.limiter && v >= PIT.lim - .4) drive = Math.min(drive, v > PIT.lim + .3 ? 0 : 1 + .0016 * v * v); // pit limiter: holds 80 km/h
    const brakeAsk = brk * (m.brake + (m.bk == null ? .004 : m.bk) * v * v) * (G.brT > 1050 ? .9 : 1), drag = 1 + .0016 * v * v * (1 - .28 * tow);
    // load on each axle: static split, plus weight transfer from last step's acceleration (relative to the total load,
    // so it matters less at speed when downforce is pushing the car down)
    const wf = U.clamp(CAR.b / CAR.L - CAR.h / CAR.L * c.ax / (9.81 * Math.max(1, mu / 21)) * .3, .36, .58), wr = 1 - wf;
    // each axle's grip (per unit of the car's mass); tyres grip harder along than across (friction ellipse, KL)
    // (set up with a little more grip at the rear, like a real race car, so at the limit it understeers rather than spins)
    const SU = G.su || SETUP_DEF, bal = (SU.fw - SU.rw) / 50, dN = SU.diff / 100;
    const CF = mu * wf * E.fF * (1 + .1 * bal), CR = mu * wr * 1.2 * E.fR * (1 - .07 * bal), KL = 1.9;
    const useF = U.clamp(Math.abs(c.fyF || 0) / Math.max(CF, .01), 0, 1), useR = U.clamp(Math.abs(c.fyR || 0) / Math.max(CR, .01), 0, 1);
    const longF = KL * CF * Math.sqrt(1 - useF * useF * .85), longR = KL * CR * Math.sqrt(1 - useR * useR * .85);
    // brakes: 57% front. Without ABS, asking the fronts for more than they have left (say, braking while turning) locks them
    let bF = brakeAsk * SU.bb / 100, bR = brakeAsk * (1 - SU.bb / 100), lockF = false;
    // (ABS holds each axle just under the limit, which leaves the tyre some grip for turning)
    if (bF > longF * .92) { if (cfg.abs || G.held) bF = longF * .92; else if (bF > longF) { lockF = v > 6; bF = longF * .8; } }
    if (bR > longR * .85) bR = longR * .85;
    // traction: the rears put the power down. Traction control trims it at the limit; without it they spin up
    let spin = false; const tLim = Math.max(0, longR - bR) * (.94 + .12 * dN);
    if (drive > tLim && v > 1) { if (cfg.tc === "full") drive = tLim * .97; else if (cfg.tc === "off" || drive > tLim * 1.2) { spin = true; drive = tLim * .8; } }
    c.lock = lockF; c.spinR = spin;
    const FxF = -bF, FxR = drive - bR;
    // what's left of each axle's grip for cornering
    const latF = CF * Math.sqrt(Math.max(0, 1 - (FxF / (KL * CF)) ** 2)) * (lockF ? .22 : 1);
    const latR = CR * Math.sqrt(Math.max(0, 1 - (FxR / (KL * CR)) ** 2)) * (spin ? .4 : 1);
    // slip angles and the tyres' sideways forces
    const vx = Math.max(v, 6), aF = Math.atan2(c.vy + CAR.a * c.r, vx) - delta, aR = Math.atan2(c.vy - CAR.b * c.r, vx);
    const FyF = -latF * tyreCurve(aF), FyR = -latR * tyreCurve(aR); c.fyF = FyF; c.fyR = FyR;
    // equations of motion (per unit mass)
    const cd = Math.cos(delta), sd = Math.sin(delta);
    let ax = FxF * cd + FxR - drag - FyF * sd, ay = FyF * cd + FyR;
    let rdot = (CAR.a * FyF * cd - CAR.b * FyR) / CAR.I + E.pull * Math.min(1, v / 30) * .9;
    // stability control (part of traction control): damps yaw that runs away from what the steering asks for
    // (like a real ESC it aims for the yaw rate the steering asks for, but no more than the grip can hold)
    const rKin = v * Math.tan(delta) / CAR.L, rCap = mu * .95 / Math.max(v, 1), rT = U.clamp(rKin, -rCap, rCap), esc = cfg.tc === "full" ? 6.5 : cfg.tc === "medium" ? 3.4 : 0;
    rdot -= (c.r - rT) * esc * (Math.abs(aR) > ALPHA_PK * .8 || Math.abs(c.r) > rCap ? 1 : .3);
    // the floor and wings keep a fast car pointing where it's going (a little yaw damping that grows with speed)
    rdot -= (c.r - rT) * .9 * U.clamp((v - 25) / 45, 0, 1);
    rdot -= c.r * thr * (dN - .55) * 1.2; // a locked diff resists turning on the power, an open one lets the car rotate
    // a tyre sliding past its peak scrubs off speed (that's what saves you when you run in too fast and it understeers)
    ax -= (U.clamp((Math.abs(aF) - ALPHA_PK * 1.05) / .18, 0, 1) * 16 + U.clamp((Math.abs(aR) - ALPHA_PK * 1.05) / .18, 0, 1) * 9) * Math.min(1, v / 15);
    if (onGrass && v > (G.harsh ? 22 : 28)) ax -= G.harsh ? 20 : 14;
    // gravity along the slope (uphill slows you, downhill pulls you along); not felt as weight transfer like braking is
    const grav = EV ? 9.81 * EV.g / Math.sqrt(1 + EV.g * EV.g) * Math.cos(c.h - at(tr, near.s / tr.len).ang) : 0;
    c.v = Math.max(0, v + (ax - grav + c.r * c.vy) * dt); c.vy += (ay - c.r * v) * dt; c.r += rdot * dt;
    if (G.street && v > 30) { c.vy += (Math.random() - .5) * .4 * dt * Math.min(1, v / 60); c.r += (Math.random() - .5) * .05 * dt; } // street bumps
    // at walking pace the tyres just roll where they point
    if (v < 8) { const k = Math.max(0, (v - 2) / 6); c.vy *= k; c.r = rKin + (c.r - rKin) * k; }
    c.ax += ((ax) - c.ax) * Math.min(1, dt * 8); c.ay += ((c.v * c.r) - c.ay) * Math.min(1, dt * 8);
    c.h += c.r * dt;
    c.x += (Math.cos(c.h) * c.v - Math.sin(c.h) * c.vy) * dt; c.y += (Math.sin(c.h) * c.v + Math.cos(c.h) * c.vy) * dt;
    c.slip = Math.atan2(c.vy, Math.max(c.v, 3)); c.aF = aF; c.aR = aR; c.kerb = onKerb && v > 10;
    // scrub: how far past the peak the tyres are (wear, heat, smoke, sound)
    c.scrub = U.clamp(Math.max(Math.abs(aF) - ALPHA_PK * 1.25, Math.abs(aR) - ALPHA_PK * 1.25, 0) / .25, 0, 1) * (c.v > 12 ? 1 : 0);
    c.off = onGrass ? c.off + dt : 0; c.thr = thr; c.brk = brk; c.spin = (c.spin || 0) + (lockF ? 0 : c.v * dt / .37 * (spin ? 1.6 : 1));
    // brakes heat up when used and cool in the air; fuel burns off over the race
    G.brT += (brk * c.v * 9 - (G.brT - 300) * (.25 + c.v * .004)) * dt;
    if (G.mode === "race" && !G.held) G.fuel = Math.max(0, G.fuel - c.v * dt * G.fuelPerM);
    // battery: Overtake drains it, braking and lifting fill it back up
    if (G.boost && thr > .5) { G.bat -= .12 * dt; if (G.bat <= 0) { G.bat = 0; G.boost = false; radio(G, "Battery's empty. Overtake off."); } }
    if (brk > .2 && c.v > 20) G.bat = Math.min(1, G.bat + .06 * dt * brk); else if (thr < .1 && c.v > 30) G.bat = Math.min(1, G.bat + .02 * dt);
    tyres(G, dt, thr, brk, c.r, onGrass); c.grass = !!onGrass;
    { const p0 = tr.pts[near.i], p1 = tr.pts[(near.i + 1) % tr.n]; c.lane = Math.sign((p1[0] - p0[0]) * (c.y - p0[1]) - (p1[1] - p0[1]) * (c.x - p0[0])) * near.d; }
    // the barriers are solid: the car glances off, losing the speed that went into the wall
    // (with manual pits, the pit road has its own walls: the pit wall on one side, the garages on the other)
    const [wLo, wHi] = pitRoad(G, near.s, c.lane).bounds;
    if (c.lane > wHi || c.lane < wLo) {
      const p = at(tr, near.s / tr.len), tl = U.clamp(c.lane, wLo, wHi), side = c.lane > wHi ? 1 : -1;
      c.x = p.x - Math.sin(p.ang) * tl; c.y = p.y + Math.cos(p.ang) * tl; c.lane = tl;
      // velocity in the world, then into the wall (normal) and along it
      const vxw = Math.cos(c.h) * c.v - Math.sin(c.h) * c.vy, vyw = Math.sin(c.h) * c.v + Math.cos(c.h) * c.vy;
      const nx = -Math.sin(p.ang) * side, ny = Math.cos(p.ang) * side, vn = vxw * nx + vyw * ny;
      { // facing the barrier at low speed: ease the car round to run along it
        const fwd0 = nx * Math.cos(c.h) + ny * Math.sin(c.h); let dh0 = p.ang - c.h; while (dh0 > Math.PI) dh0 -= 2 * Math.PI; while (dh0 < -Math.PI) dh0 += 2 * Math.PI; if (Math.abs(dh0) > Math.PI / 2) dh0 += dh0 > 0 ? -Math.PI : Math.PI;
        if (fwd0 > .2 && c.v < 8) c.h += dh0 * Math.min(1, dt * 2.5);
      }
      if (vn > 0) {
        const tx = vxw - vn * nx, ty = vyw - vn * ny, keep = .7, ox = tx * keep - vn * nx * .25, oy = ty * keep - vn * ny * .25;
        c.v = Math.max(0, ox * Math.cos(c.h) + oy * Math.sin(c.h)); c.vy = -ox * Math.sin(c.h) + oy * Math.cos(c.h); c.r = c.r * .3 + (Math.random() - .5) * vn * .06;
        // where on the car it hit: the wall direction in the car's frame
        const fwd = nx * Math.cos(c.h) + ny * Math.sin(c.h), lat = -nx * Math.sin(c.h) + ny * Math.cos(c.h);
        // nose into the wall: the car gets turned back along it (so you can't get stuck facing the barrier)
        let dh = p.ang - c.h; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI; if (Math.abs(dh) > Math.PI / 2) dh += dh > 0 ? -Math.PI : Math.PI;
        if (fwd > .25) c.h += dh * .35;
        if (dmgScale(G) && vn > (G.cfg.damage === "full" ? 30 : 42)) G.bigCrash = true;
        if (vn > 5) { flash(G, "💥 Into the barrier!"); G.shake = Math.min(.8, .2 + vn * .03); G.hit = { t: G.clock, k: Math.min(1, vn / 30) }; impact(G, fwd, lat, vn); }
      }
    }
    // distance along the track (laps, positions, lap timing)
    let ds = near.s - c.s; if (ds < -tr.len / 2) ds += tr.len; if (ds > tr.len / 2) ds -= tr.len;
    c.s = (c.s + ds + tr.len) % tr.len; c.dist += ds;
    return ds;
  }
  const fmt = t => { if (t == null || !isFinite(t)) return "–"; const m = Math.floor(t / 60), s = t - m * 60; return (m ? m + ":" : "") + (s < 10 && m ? "0" : "") + s.toFixed(3); };
  const fmtD = d => (d >= 0 ? "+" : "−") + Math.abs(d).toFixed(3);
  function flash(G, txt, cls, secs) { G.toast = { txt, cls: cls || "", until: G.clock + (secs || 2.2) }; }
  // the engineer asks, you answer: two or three quick replies (click, or press 1 / 2 / 3) for a few seconds
  function radioAsk(G, txt, choices, secs = 9) {
    if (G.bot || (G.tv && G.tv.on)) return; radio(G, txt, secs); G.reply = { choices, until: G.clock + secs };
    const w = document.getElementById("ptw"); if (!w) return; let el = document.getElementById("ptReply"); if (!el) { el = document.createElement("div"); el.id = "ptReply"; el.className = "f1-reply"; w.appendChild(el); }
    el.innerHTML = `<span>REPLY</span>` + choices.map(([l], i) => `<button data-a="trk:reply" data-i="${i}"><b>${i + 1}</b>${U.esc(l)}</button>`).join(""); el.classList.add("show");
  }
  function replyPick(G, i) { const R = G.reply; if (!R || !R.choices[i]) return; G.reply = null; const el = document.getElementById("ptReply"); if (el) el.classList.remove("show"); const [l, f, said] = R.choices[i]; if (f) f(); if (said) setTimeout(() => G && radio(G, said, 3), 900); flash(G, "📻 " + l, "", 1.6); }
  GP.on("trk:reply", el => { if (G) replyPick(G, +el.dataset.i); });
  function radio(G, txt, secs) { if (G.cfg && G.cfg.radio === false) return; G.radioMsg = { txt, until: G.clock + Math.max(secs || 4, String(txt).length / 14) }; speak(G, txt, "eng"); }

  // ---------- the pit lane ----------
  // It runs alongside the start straight, behind the pit wall: in 380 m before the line, out 300 m after it.
  // The game drives it for you (like the pit assist in the F1 games): 80 km/h limiter, stop in your team's box, out again.
  const PIT = { inLen: 380, outLen: 300, ramp: 130, lat: -(HW + 16.5), lim: 22.2 };
  let PIT_L = PIT.inLen + PIT.outLen;
  const pitS = (tr, sp) => ((tr.len - PIT.inLen + sp) % tr.len + tr.len) % tr.len;
  const ease = k => k * k * (3 - 2 * k);
  // the path from where you were on the track into the fast lane: a smooth curve that starts along your own direction
  const pitLat = (sp, from, to, slope0) => { if (sp < PIT.ramp) { const t = sp / PIT.ramp, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * from + (t3 - 2 * t2 + t) * PIT.ramp * (slope0 || 0) + (3 * t2 - 2 * t3) * PIT.lat; }
    return sp > PIT_L - PIT.ramp ? to + (PIT.lat - to) * ease((PIT_L - sp) / PIT.ramp) : PIT.lat; };
  let PIT_LINE = PIT.ramp * .85, PIT_OUT = PIT_L - PIT.ramp * .85, BOX0 = 250, BOX_GAP = 14;
  const PIT_EXIT_LAT = -(HW - 2.6);
  const boxSp = i => Math.min(PIT_L - PIT.ramp - 20, BOX0 + (i || 0) * BOX_GAP);
  // Every circuit gets its own pit road: as long as its pit straight allows, so the pit lane and the garages never
  // fold round the inside of a corner or sit on another part of the track (Monaco, Miami, Shanghai, Hockenheim…)
  function pitFit(tr) {
    if (tr._pitFit) return tr._pitFit;
    const step = 4, angAt = s => at(tr, (((s % tr.len) + tr.len) % tr.len) / tr.len).ang;
    const kap = s => { let d = angAt(s + 8) - angAt(s - 8); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d / 16; };
    const sub = []; for (let i = 0; i < tr.n; i += 2) sub.push(i);
    const clearAt = (s, lat) => { const q = at(tr, (((s % tr.len) + tr.len) % tr.len) / tr.len), x = q.x - Math.sin(q.ang) * lat, y = q.y + Math.cos(q.ang) * lat;
      for (const i of sub) { let ds = Math.abs(tr.cum[i] - ((s % tr.len) + tr.len) % tr.len); ds = Math.min(ds, tr.len - ds); if (ds < Math.abs(lat) * 2.2 + 30) continue; const P = tr.pts[i]; if (Math.hypot(P[0] - x, P[1] - y) < HW + 4) return false; } return true; };
    const cand = []; [380, 340, 300, 260, 230, 200, 170, 420, 460, 500].forEach(a => [300, 260, 220, 190, 160, 340, 380].forEach(b => cand.push([a, b])));
    let best = null;
    for (const [a, b] of cand) {
      const L = a + b, ramp = Math.min(130, Math.max(95, (L - 200) / 2.6)); let bad = 0;
      for (let sp = 0; sp <= L; sp += step) {
        const s = tr.len - a + sp, k = kap(s), par = sp > ramp && sp < L - ramp;
        const t = sp < ramp ? sp / ramp : sp > L - ramp ? (L - sp) / ramp : 1, lane = Math.abs(PIT.lat) * (t * t * (3 - 2 * t)) + 3.5, far = par ? lane + 24 : lane;
        if (1 - far * Math.max(0, k) < .25) bad += 2; // a corner turning towards the pits: the offset folds
        if (sp % 12 === 0 && (!clearAt(s, -lane) || (par && !clearAt(s, -far)))) bad += 3;
      }
      const sc = bad * 1000 + Math.abs(a - 380) * .6 + Math.abs(b - 300) * .6 + (L < 480 ? (480 - L) * 2 : 0);
      if (!best || sc < best.sc) best = { inLen: a, outLen: b, ramp, sc, bad };
    }
    return (tr._pitFit = best);
  }
  function pitSet(tr) {
    const f = pitFit(tr); PIT.inLen = f.inLen; PIT.outLen = f.outLen; PIT.ramp = f.ramp; PIT_L = f.inLen + f.outLen; PIT_LINE = PIT.ramp * .85; PIT_OUT = PIT_L - PIT.ramp * .85;
    // eleven boxes along the straight part, spaced to fit
    const room = PIT_L - 2 * PIT.ramp - 50; BOX_GAP = U.clamp(room / 10, 9, 14); BOX0 = PIT.ramp + 25 + Math.max(0, (room - 10 * BOX_GAP) / 2);
    if (PIT_L === 680 && PIT.ramp === 130) { BOX0 = 250; BOX_GAP = 14; } // the usual layout stays exactly as it was
  }
  // the fast lane runs at PIT.lat; each box sits in the working lane beside it, in front of its garage
  const BOX_LAT = -6.2, BOX_IN = 26, GAR_FRONT = -11.5;
  const boxK = (P, sp) => { const d = sp - P.box; if (P.ph === "stop") return 1; if (P.ph === "in") return d > -BOX_IN ? ease(U.clamp(1 + d / BOX_IN, 0, 1)) : 0; return d < BOX_IN ? ease(U.clamp(1 - d / BOX_IN, 0, 1)) : 0; };
  const laneOf = (P, sp) => pitLat(sp, P.lane0, PIT_EXIT_LAT, P.slope0) + BOX_LAT * boxK(P, sp);
  // is track distance s inside the pit-entry or pit-exit ramp? (no pit wall there)
  function inPitGap(tr, s) { const sp = ((s - (tr.len - PIT.inLen)) % tr.len + tr.len) % tr.len; return sp < PIT.ramp + 15 || (sp > PIT_L - PIT.ramp - 15 && sp < PIT_L + 5); }
  // ---------- the pit road for manual pit stops, track limits, penalties ----------
  // distance along the pit road (0 = pit entry) for a point on the track, or null outside the pit section
  const pitSpOf = (tr, s) => { const sp = ((s - (tr.len - PIT.inLen)) % tr.len + tr.len) % tr.len; return sp <= PIT_L ? sp : null; };
  // is this spot on the pit road, and where are the walls? (with automatic pits the game drives the pit road itself)
  // how far out the barrier is on each side here: street circuits have walls right at the edge (but the pit straight
  // keeps its pit wall on the pit side)
  const wallAt = (G, s, side) => !G.street || (side < 0 && pitSpOf(G.tr, s) != null) ? HW + 12.3 : HW + G.wallOff - .7;
  function pitRoad(G, s, lat) {
    const Wp = wallAt(G, s, 1), Wn = wallAt(G, s, -1), W = Wn, none = { road: false, bounds: [-Wn, Wp] };
    if (!G.pitManualOn) return none;
    const sp = pitSpOf(G.tr, s); if (sp == null) return none;
    const pc = pitLat(sp, 0, PIT_EXIT_LAT, 0), ramp = sp < PIT.ramp + 12 || sp > PIT_L - PIT.ramp - 12;
    if (ramp) return { road: Math.abs(lat - pc) < 3.8 && lat < -(HW - 1), sp, bounds: [Math.min(-W, pc - 4.6), Wp] };
    if (lat < -(HW + 13.2)) return { road: true, sp, lane: true, bounds: [PIT.lat + GAR_FRONT + .9, -(HW + 13.9)] };
    return none;
  }
  // ---------- race control: FIA messages, investigations and decisions ----------
  // corners are numbered from the start line: every stretch where the ideal speed drops well below top speed
  function turnsOf(G) {
    if (G.turns) return G.turns;
    const tr = G.tr, v = G.prof.v, T = []; let inC = false, minI = 0;
    for (let i = 0; i < tr.n; i++) { const c = v[i] < G.m.vmax * .86; if (c && !inC) { inC = true; minI = i; } if (c && v[i] < v[minI]) minI = i; if (!c && inC) { inC = false; T.push(tr.cum[minI]); } }
    if (inC) T.push(tr.cum[minI]);
    return (G.turns = T);
  }
  const turnAt = (G, s) => { const T = turnsOf(G); if (!T.length) return 1; let best = 0, bd = 1e9; T.forEach((x, i) => { let d = Math.abs(x - s); d = Math.min(d, G.tr.len - d); if (d < bd) { bd = d; best = i; } }); return best + 1; };
  const carTag = (G, a) => { if (!a || a === G.car) { const g = (G.opts.grid || []).find(q => q.mine) || {}; return `Car ${G.opts.num || g.num || 1} (${g.ab || "YOU"})`; } const g = (G.opts.grid || []).find(q => q.d === a.d) || {}; return `Car ${g.num || "?"} (${a.ab})`; };
  // a message from race control: shown in the FIA panel, with an optional decision a few seconds later
  function fia(G, title, lines, opts = {}) {
    G.fiaQ = (G.fiaQ || []).filter(m => m.until > G.clock).slice(-2);
    const m = { title, lines, cls: opts.cls || "", until: G.clock + (opts.secs || 5), id: (G.fiaN = (G.fiaN || 0) + 1) };
    G.fiaQ.push(m); if (opts.radio !== false && opts.radioTxt) radio(G, opts.radioTxt, 4);
    return m;
  }
  // after a collision: race control notes it, investigates, then decides who (if anyone) is to blame
  function incident(G, a, fwd, lat, hit) {
    if (!G.opts.grid || G.mode !== "race") { flash(G, "💥 Contact!"); return; }
    const turn = turnAt(G, G.car.s), me = carTag(G), them = carTag(G, a), lap = Math.floor(G.car.dist / G.tr.len) + 1;
    G.incT = G.incT || {}; if (G.clock - (G.incT[a.d] || -99) < 12) return; G.incT[a.d] = G.clock; // the same two cars touching again is the same incident
    if ((G.pendDec || []).length && hit < 8) { fia(G, "INCIDENT NOTED", [`${me}, ${them}`, `Turn ${turn} · Contact`], { secs: 3.5 }); return; }
    if (hit < 3 && Math.abs(fwd) < .6) { fia(G, "INCIDENT NOTED", [`${me}, ${them}`, `Turn ${turn} · Contact`], { secs: 3.5 }); return; }
    const inv = fia(G, "UNDER INVESTIGATION", [`${me}, ${them}`, `Turn ${turn} · Lap ${lap} · Collision`], { secs: 6, cls: "inv" });
    // blame: the car that ran into the back of the other, if it was clearly faster; side-by-side is usually a racing incident
    const myFault = fwd > .55 && G.car.v > a.v + 3, theirFault = fwd < -.55 && a.v > G.car.v + 3;
    const secs = hit > 15 ? 10 : 5;
    (G.pendDec = G.pendDec || []).push({ at: G.clock + 4 + Math.random() * 3, inv, decide: () => {
      if (myFault && G.cfg.penalties !== false) { addPen(G, secs, "Causing a collision", true); fia(G, "DECISION", [`${me}`, `${secs} second time penalty`, "Causing a collision"], { secs: 7, cls: "pen", radioTxt: `We've got a ${secs} second penalty for the collision. Keep pushing.` }); }
      else if (theirFault) { a.pen = (a.pen || 0) + secs; fia(G, "DECISION", [`${them}`, `${secs} second time penalty`, "Causing a collision"], { secs: 7, cls: "pen", radioTxt: `${a.ab} gets ${secs} seconds for hitting you.` }); }
      else fia(G, "DECISION", [`${me}, ${them}`, `Turn ${turn} · Collision`, "No further action: racing incident"], { secs: 6, cls: "nfa" });
    } });
  }
  function addPen(G, secs, why, quiet) {
    G.pen = (G.pen || 0) + secs; (G.penLog = G.penLog || []).push([Math.round(G.clock), secs, why]); if (quiet) return;
    if (G.mode === "race" && G.opts.grid) fia(G, "DECISION", [carTag(G), `${secs} second time penalty`, why], { secs: 7, cls: "pen", radioTxt: `That's a ${secs} second penalty. ${why}.` });
    else { flash(G, `+${secs} s penalty: ${why}`, "bad", 3.5); radio(G, `That's a ${secs} second penalty. ${why}.`, 4); }
  }
  function trackLimit(G) {
    if (G.cfg.trackLimits === false || G.mode === "practice") return;
    const turn = turnAt(G, G.car.s);
    if (G.mode === "quali") { if (G.lapOn && !G.lapBad) { G.lapBad = true; fia(G, "LAP TIME DELETED", [carTag(G), `Turn ${turn} · Track limits`], { secs: 4, cls: "pen" }); } return; }
    G.tl = (G.tl || 0) + 1;
    if (G.tl >= 4) { G.tl = 0; addPen(G, 5, `Track limits (turn ${turn})`); }
    else fia(G, G.tl === 3 ? "BLACK AND WHITE FLAG" : "TRACK LIMITS", [carTag(G), `Turn ${turn} · Warning ${G.tl} of 3`], { secs: 4, cls: G.tl === 3 ? "bw" : "", radioTxt: G.tl === 3 ? "Black-and-white flag. One more time over the line and it's a penalty." : null });
  }
  // put your car in its box: the game drives it out (automatic pits) or you do (manual, limiter on)
  function toGarage(G) {
    const c = G.car, tr = G.tr, sp0 = boxSp(c.boxI), p = at(tr, pitS(tr, sp0) / tr.len), lat = PIT.lat + BOX_LAT;
    c.x = p.x - Math.sin(p.ang) * lat; c.y = p.y + Math.cos(p.ang) * lat; c.h = p.ang; c.v = 0; c.vy = 0; c.r = 0; c.ax = 0; c.ay = 0; c.steer = 0; c.lane = lat; c.s = pitS(tr, sp0); c.idx = nearest(tr, c.x, c.y).i;
    G.limiter = false; G.inPL = false;
    if (G.qs) { c.pit = { sp: sp0, v: 0, v0: 0, ph: "stop", t: 1e9, stop: 1e9, hold: 0, box: sp0, lane0: 0, slope0: 0, garage: true, gOff: -3.3 }; G.garPanel = false; garPose(G, c, c.pit, true); return; }
    if (G.pitManualOn) { c.pit = null; G.limiter = true; G.inPL = true; G.plv = { pen: false, served: true, missed: false }; }
    else { c.pit = { sp: sp0, v: 0, v0: 0, ph: "gout", k: 0, box: sp0, lane0: 0, slope0: 0, stop: 0, fromGarage: true }; garPose(G, c, c.pit, true); } // out of the garage
  }
  // what a stop involves: tyres always; a new front or rear wing if they're damaged
  function pitPlan(G, mine) {
    const D = mine ? G.dmg : null, fixFw = mine && D.fw > .15, fixRw = mine && D.rw > .2;
    // a good stop is 2.0-2.6 s stationary; now and then a wheel nut sticks and costs a few seconds
    const nut = Math.random() < .06 ? { k: Math.floor(Math.random() * 4), add: 1.6 + Math.random() * 4.2 } : null;
    return { stop: 2.05 + Math.abs(U.gauss()) * .4 + (fixFw ? 6 : 0) + (fixRw ? 9 : 0) + (nut ? nut.add : 0), repair: fixFw || fixRw, fixFw, fixRw, nut, hold: 0 };
  }
  // manual pits: you drive in, press L for the limiter at the line, and stop in your box; the crew does the rest
  function manualPit(G, dt) {
    const c = G.car, sp = pitSpOf(G.tr, c.s), inRoad = sp != null && c.lane < -(HW + 1.5);
    if (sp != null && inRoad && sp >= PIT_LINE && sp < PIT_OUT && !G.inPL) {
      G.inPL = true; G.plv = { pen: false, served: false, missed: false };
      radio(G, G.limiter ? `Limiter's on. Your box is on the ${PIT.lat < 0 ? "left" : "right"}, ${TY[G.next].n}s ready.` : "Pit limiter! Press L.", 3);
    } else if (G.inPL && (sp == null || sp >= PIT_OUT || !inRoad)) {
      G.inPL = false; G.mpit = null; if (G.limiter) { G.limiter = false; flash(G, "Limiter off. Go!", "go", 1.5); }
    }
    if (sp != null && inRoad && sp < PIT_LINE && sp > PIT_LINE - 140 && !G.limiter && !G.plHint) { G.plHint = true; flash(G, "Speed-limit line ahead: press L for the limiter", "", 2.5); }
    if (sp == null) G.plHint = false;
    if (!G.inPL) { G.mpit = null; return; }
    if (c.v > PIT.lim + 1.4 && !G.plv.pen) { G.plv.pen = true; addPen(G, 5, "Speeding in the pit lane"); }
    const box = boxSp(c.boxI), bl = PIT.lat + BOX_LAT, d = sp - box;
    G.mpit = G.plv.served ? { ph: "out", sp, box } : { ph: "in", sp, box };
    if (!G.plv.served && d > -4.5 && d < 4 && Math.abs(c.lane - bl) < 2.4 && c.v < 4.5) {
      // close enough: the crew guides you onto the marks
      c.pit = Object.assign(pitPlan(G, true), { sp: box, box, ph: "park", manual: true, k: 0, x0: c.x, y0: c.y, h0: c.h, lane0: c.lane, slope0: 0, v: 0 });
      c.vy = 0; c.r = 0; c.kerb = false;
    } else if (!G.plv.served && d > 5 && !G.plv.missed) { G.plv.missed = true; flash(G, "You've gone past your box", "bad", 2.5); radio(G, "You missed the box! We'll have to come round again.", 3); }
  }
  function pitEnter(G, E, mine) {
    const plan = pitPlan(G, mine);
    let slope0 = 0;
    if (mine) { const p = at(G.tr, E.s / G.tr.len); let d = E.h + (E.slip || 0) - p.ang; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; slope0 = U.clamp(Math.tan(d), -.25, .25); E.vy = 0; E.r = 0; E.kerb = false; E.lock = E.spinR = false; }
    E.pit = Object.assign(plan, { sp: 0, v: E.v, v0: E.v, ph: "in", box: boxSp(E.boxI), lane0: E.lane || 0, slope0 });
    if (mine) { radio(G, "In the pit lane. Limiter on.", 3); G.boxReq = false; G.slm = false; G.boost = false; }
  }
  function pitMove(G, E, dt, mine) {
    const P = E.pit, tr = G.tr;
    if (P.ph === "park") { // manual pits: slide onto the marks over about a second
      P.k = Math.min(1, P.k + dt / .9); const k = ease(P.k), p = at(tr, pitS(tr, P.box) / tr.len), lat = PIT.lat + BOX_LAT;
      const tx = p.x - Math.sin(p.ang) * lat, ty = p.y + Math.cos(p.ang) * lat; let dh = p.ang - P.h0; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
      E.x = P.x0 + (tx - P.x0) * k; E.y = P.y0 + (ty - P.y0) * k; E.h = P.h0 + dh * k; E.v = 0; E.vy = 0; E.r = 0; E.delta = 0;
      if (P.k >= 1) { P.ph = "stop"; P.t = P.stop; flash(G, "PIT STOP", "go", 1.5); }
      return;
    }
    if (P.ph === "gout" || P.ph === "gin") {
      // out of the garage nose first, turning into the working lane; or rolled back into it by the crew
      P.k = Math.min(1, P.k + dt / (P.ph === "gout" ? 3.4 : 3)); E.v = P.ph === "gout" ? 3 : 1.5;
      if (P.k >= 1) { if (P.ph === "gout") { P.ph = "out"; P.sp = P.box + GOUT_END; P.v = 4; } else { P.ph = "stop"; P.t = P.stop; P.v = 0; E.v = 0; } }
      garPose(G, E, P, mine); return;
    }
    if (P.ph === "stop") {
      P.t -= dt; P.v = 0; E.v = 0;
      if (mine && P.garage && G.qs && !G.garPanel) qsGarage(G);
      if (mine && !P.nutSaid && P.nut && P.stop - P.t > .9) { P.nutSaid = true; const cn = ["front left", "front right", "rear left", "rear right"][P.nut.k]; radio(G, `Problem on the ${cn}! Stay on the brakes.`, 4); flash(G, `Slow stop: ${cn} wheel nut`, "bad", 2.5); }
      if (P.t <= 0 && !P.unsafe) {
        // traffic coming down the fast lane behind the box: hold the car (up to 2.5 s)
        const tf = G.all.find(o => o !== E && o.pit && o.pit.ph !== "stop" && o.pit.sp < P.box + 1 && o.pit.sp > P.box - 22 && o.pit.v > 4);
        if (tf && P.hold < 2.5) { if (Math.random() < (mine && !P.garage ? .004 : 0)) { P.unsafe = tf; } else { P.hold += dt; P.t = 0; P.holding = true; if (mine && !P.holdSaid) { P.holdSaid = true; radio(G, "Hold, hold, car coming!", 2); } return; } }
      }
      if (P.t <= 0) {
        P.holding = false;
        if (P.garage) { // a qualifying run: out of the garage on new softs
          P.garage = false; P.ph = "gout"; P.k = 0; E.hide = false;
          if (mine) { G.tyre = newTyres("S", 92); G.next = nextTyre("S"); G.garPanel = false; centerCard(""); radio(G, "Okay, go go go. New softs, push on the out lap to get heat in.", 3); }
          else E.ty = { c: "S", w: 0 };
          return;
        }
        if (mine && P.unsafe) { addPen(G, 5, "Unsafe release"); radio(G, "That was an unsafe release, sorry. Expect a penalty.", 4); }
        const st = P.stop + P.hold; (G.pitLog = G.pitLog || []).push({ who: mine ? "me" : E.ab, t: st });
        if (mine) G.lastStop = { t: st, from: G.tyre.c, to: G.next, best: G.pitLog.length >= 3 && st < 3.6 && G.pitLog.every(x => x.t >= st - 1e-6), until: G.clock + 5, nut: !!P.nut };
        P.ph = "out";
        if (mine) {
          const D = G.dmg; G.tyre = newTyres(G.next, 76); G.next = nextTyre(G.tyre.c); G.stops++; D.punct = -1;
          if (P.fixFw) { D.fwL = D.fwR = D.fw = 0; D.lost.fwL = D.lost.fwR = 0; } if (P.fixRw) { D.rw = 0; D.lost.rw = 0; }
          flash(G, `${(P.stop + P.hold).toFixed(1)} s stop · ${TY[G.tyre.c].n}s${P.fixFw ? " · new front wing" : ""}${P.fixRw ? " · new rear wing" : ""}`, "good", 3); radio(G, P.stop + P.hold > 3.6 ? "Sorry about that one. Release, release! Watch the limiter." : "Good stop. Release, release! Watch the limiter.", 3);
          // manual pits: you drive it out yourself
          if (P.manual) { const p = at(tr, pitS(tr, P.box) / tr.len); E.pit = null; G.plv.served = true; E.v = 0; E.vy = 0; E.r = 0; E.h = p.ang; E.steer = 0; E.lane = PIT.lat + BOX_LAT; return; }
        }
        else { E.ty = { c: aiTyre(E), w: 0 }; E.stops++; E.lastStopLap = Math.floor(E.dist / G.tr.len); }
      }
    } else {
      // in: keep your speed, brake (about 3 g) to arrive at the speed-limit line at 80 km/h; out: full throttle after the exit line
      let target = P.ph === "in" ? (P.sp < PIT_LINE ? Math.min(P.v0, Math.sqrt(PIT.lim * PIT.lim + 2 * 30 * (PIT_LINE - P.sp))) : PIT.lim) : (P.sp > PIT_OUT ? 99 : PIT.lim);
      let up = 9;
      if (P.ph === "in") { const to = P.box - P.sp; target = Math.min(target, Math.sqrt(2 * 9 * Math.max(0, to))); if (to <= .25) { P.v = 0; if (P.garage) { P.ph = "gin"; P.k = 0; } else { P.ph = "stop"; P.t = P.stop; if (mine) flash(G, "PIT STOP", "go", 1.5); } } }
      else if (P.sp > PIT_OUT) up = G.m.acc * Math.max(.15, 1 - (P.v / G.m.vmax) ** 2) + .0016 * P.v * P.v * .8;
      P.v += U.clamp(target - P.v, -34 * dt, up * dt);
      const ds = P.v * dt; P.sp += ds; E.dist += ds; E.v = P.v;
    }
    if (P.ph === "stop" && P.garage) { garPose(G, E, P, mine); return; }
    const s = pitS(tr, P.sp), p = at(tr, s / tr.len), lane = laneOf(P, P.sp);
    const x = p.x - Math.sin(p.ang) * lane, y = p.y + Math.cos(p.ang) * lane;
    // point the car along its path (into and out of the box, on and off the ramps)
    const yawAt = q => Math.atan2(laneOf(P, q + .8) - laneOf(P, Math.max(0, q - .8)), 1.6), yaw = P.ph === "stop" ? 0 : yawAt(P.sp);
    if (mine) { E.x = x; E.y = y; E.h = p.ang + yaw; E.s = s; E.idx = Math.floor(s / tr.len * tr.n) % tr.n; E.steer = 0; E.delta = P.ph === "stop" ? 0 : U.clamp((yawAt(P.sp + 1.5) - yaw) / 1.5 * CAR.L, -.4, .4); E.vy = 0; E.r = 0; E.slip = 0; }
    else { E.lane = lane; E.x = x; E.y = y; E.h = p.ang + yaw; }
    if (P.sp >= PIT_L) { E.pit = null; if (!mine) { E.lane = E.laneT = PIT_EXIT_LAT; } else { E.idx = nearest(tr, E.x, E.y).i; E.vy = 0; E.r = 0; E.ax = 0; E.steer = 0; E.lane = PIT_EXIT_LAT; } }
  }

  // the path between the garage and the box: a curve in (metres along the pit lane from the box, metres out from the fast lane)
  const GOUT_END = 9, GAR_IN = GAR_FRONT - 5.5;
  function garPath(k, ph) {
    const B = BOX_LAT * ease(U.clamp(1 - GOUT_END / BOX_IN, 0, 1));
    const C = ph === "gin" ? [[0, BOX_LAT], [-3.5, BOX_LAT], [0, GAR_FRONT + 1.5], [0, GAR_IN]] : ph === "stop" ? [[0, GAR_IN], [0, GAR_IN], [0, GAR_IN], [0, GAR_IN + .01]] : [[0, GAR_IN], [0, GAR_FRONT + 2], [3, B], [GOUT_END, B]];
    const m = 1 - k, b = [m * m * m, 3 * m * m * k, 3 * m * k * k, k * k * k], d = [-3 * m * m, 3 * m * m - 6 * m * k, 6 * m * k - 3 * k * k, 3 * k * k];
    const pt = [0, 1].map(j => C.reduce((a, c, i) => a + c[j] * b[i], 0)), tg = [0, 1].map(j => C.reduce((a, c, i) => a + c[j] * d[i], 0));
    let yaw = Math.atan2(tg[1], tg[0]); if (ph === "gin") yaw += Math.PI; if (ph === "stop") yaw = Math.PI / 2; // (rolled in backwards: the nose faces the pit lane)
    return { a: pt[0], l: pt[1], yaw };
  }
  function garPose(G, E, P, mine) {
    const tr = G.tr, q = garPath(ease(P.k == null ? 1 : P.k), P.ph), go = (P.gOff || 0) * (1 - (P.ph === "gout" ? ease(P.k) : P.ph === "gin" ? 1 - ease(P.k) : 0)), s = pitS(tr, P.box + q.a + go), p = at(tr, s / tr.len), lat = PIT.lat + q.l;
    E.x = p.x - Math.sin(p.ang) * lat; E.y = p.y + Math.cos(p.ang) * lat; E.h = p.ang + q.yaw;
    if (mine) { E.s = s; E.idx = Math.floor(s / tr.len * tr.n) % tr.n; E.steer = 0; E.delta = P.ph === "gout" ? U.clamp(.35 * (1 - P.k * 1.3), -.4, .4) : 0; E.vy = 0; E.r = 0; E.slip = 0; }
    else E.lane = lat;
  }
  // ---------- AI cars (race mode) ----------
  // Each rival follows the fastest line for their own car (Straight Line Mode included), scaled by how good the
  // driver is and the difficulty. They wear their tyres, use the pit lane once the tyres are gone, use Overtake when
  // they're within a second at the line, hold a lane, and move over to pass slower cars.
  function aiStep(G, a, dt) {
    const tr = G.tr, n = tr.n, before = a.dist;
    if (a.pit) { a.rlk = Math.max(0, (a.rlk || 0) - dt * .8); pitMove(G, a, dt, false); if (a.dist >= G.laps * tr.len && a.fin == null) a.fin = G.raceT; return; }
    if (G.held) { a.v = 0; placeAI(G, a); return; } // waiting on the grid for the lights
    if (a.dnf) { a.v = 0; return; } // stopped on track: stays where it stopped
    const idx = Math.floor(((a.dist % tr.len) + tr.len) % tr.len / tr.len * n) % n;
    const look = Math.round(Math.max(4, a.v * .9 / (tr.len / n)));
    let lim = a.prof.v[idx];
    // braking: a driver attacking (alongside or diving down the inside) brakes a little later
    const bkA = G.m.brake * (a.passT > 0 && G.phase === "run" ? 1.07 : 1);
    for (let k = 1; k < look + 18; k += 2) { const i = (idx + k) % n, d = k * tr.len / n; lim = Math.min(lim, Math.sqrt(a.prof.v[i] ** 2 + 2 * bkA * d)); }
    const lap = Math.floor(a.dist / tr.len);
    const form = G.phase === "form" && a.fslot != null;
    if (form && a.parked) { a.v = 0; placeAI(G, a); return; }
    if (form) { const rem = a.fslot - a.dist; lim = Math.min(lim, FORM_V * .95, Math.sqrt(2 * 5.5 * Math.max(0, rem - .2)) + .4); if (rem < 170) { a.laneT = a.fLane; a.passT = 1; }
      if (rem <= .35) { a.dist = a.fslot; a.lane = a.laneT = a.fLane; a.v = 0; a.parked = true; placeAI(G, a); return; } }
    let target = lim * (form ? 1 : a.k) * Math.sqrt(tyreGrip(a.ty)) * (1 + Math.sin(G.clock * .3 + a.ph) * .006) * (a.ot === lap && tr.zones[idx] ? 1.02 : 1);
    a.slm = tr.zones[idx] && !G.sc && !G.red; if (G.sc) target = Math.min(target, scCap(G, a)); if (G.red) target = Math.min(target, a.prof.v[idx] * .45);
    if (G.flags && G.phase === "run") { const yl = yellowAt(G, a.dist); if (yl) target *= yl === 2 ? .9 : .96; } // lift for yellows
    // blue flags: a lapped car moves off the racing line for the leaders coming through
    if (G.phase === "run" && !form && !a.pit) { const lp = G.all.find(o => o !== a && !o.pit && o.dist - a.dist > tr.len * .5 && (((a.dist - o.dist) % tr.len) + tr.len) % tr.len < 110);
      if (lp) { const rlB = rlAt(tr, a.dist), absT = (rlB > 0 ? -1 : 1) * (HW - 2.2); a.laneT = absT - (a.rlk || 0) * rlB; a.passT = 1.5; target *= .97; } }
    // traffic: the car ahead in the same lane
    // (everyone's sideways position measured from the middle of the track: the AI's lane is relative to the racing line)
    const LAT = o => o === G.car ? o.lane : o.lane + (o.rlk || 0) * rlAt(tr, o.dist), myLat = LAT(a);
    let block = null, bgap = 1e9;
    G.all.forEach(o => { if (o === a || o.pit) return; const g = o.dist - a.dist; if (g > 0 && g < 14 && Math.abs(LAT(o) - myLat) < 2.4 && g < bgap) { bgap = g; block = o; } });
    // mistakes: now and then a driver runs a corner a bit wide or locks up (more often the lower the AI level)
    if (!form && G.phase === "run") {
      const L = G.aiLevel != null ? G.aiLevel : 85, lapN = Math.floor(a.dist / tr.len);
      if (a.mLap !== lapN) { a.mLap = lapN; a.mAt = Math.random() < .025 + (110 - L) / 110 * .09 ? tr.len * Math.random() : -1; }
      const sNow = ((a.dist % tr.len) + tr.len) % tr.len;
      if (a.mAt >= 0 && sNow > a.mAt && sNow < a.mAt + 60 && a.v > 25) { target *= .82; a.laneT = U.clamp(a.lane + (a.lane >= 0 ? 2 : -2), -HW + 1.5, HW - 1.5); a.mistake = G.clock; }
      // defending: when a car closes in behind on a straight, cover the inside once (one move only)
      let chase = null, cg = 1e9; G.all.forEach(o => { if (o === a || o.pit) return; const g = a.dist - o.dist; if (g > 0 && g < 16 && o.v > a.v + 1 && g < cg) { cg = g; chase = o; } });
      if (chase && L > 40 && (a.defT || -9) < G.clock - 6 && tr.zones[idx] && Math.random() < .02 + L / 110 * .05) { a.defT = G.clock; a.laneT = U.clamp(LAT(chase), -2.6, 2.6) - (a.rlk || 0) * rlAt(tr, a.dist); a.passT = 2.5; }
    }
    // the tow: close behind another car on a straight you're a bit quicker (the slipstream), which sets up a pass
    if (!form && G.phase === "run" && !G.sc) { let tow = 1e9; G.all.forEach(o => { if (o === a || o.pit) return; const g = o.dist - a.dist; if (g > 4 && g < 40 && Math.abs(LAT(o) - myLat) < 3) tow = Math.min(tow, g); });
      if (tow < 40 && a.prof.v[idx] > G.m.vmax * .9) target *= 1 + .022 * (1 - tow / 40); }
    // don't drive into the back of anyone: whoever's ahead in your line, you can only close on them as fast as you could stop
    if (!form) { let fol = null, fg = 1e9; G.all.forEach(o => { if (o === a || o.pit) return; const g = o.dist - a.dist; if (g > 0 && g < 80 && Math.abs(LAT(o) - myLat) < 2.3 && g < fg) { fg = g; fol = o; } });
      if (fol && fg < 25 && a.prof.v[idx] < G.m.vmax * .8) target *= 1 - .012 * (1 - fg / 25); // dirty air in the corners
      if (fol) { const fv = Math.max(0, Math.min(fol.v, fol._tg != null && fol !== G.car ? fol._tg : fol.v)); target = Math.min(target, fv + Math.sqrt(2 * G.m.brake * .5 * Math.max(0, fg - 7))); } a._tg = target; } // (the car ahead may be about to brake for a corner: plan on the speed it's slowing to)
    if (block) {
      if (target > block.v + .3 && a.passT <= 0 && !form) {
        // pull out to whichever side of them has more room on the track right now
        const rl = rlAt(tr, a.dist), bl = LAT(block), side = bl > 0 ? -1 : 1, want = U.clamp(bl + side * 3.4, -HW + 1.4, HW - 1.4);
        a.laneT = want - (a.rlk || 0) * rl; a.passT = 3.5;
      }
      else if (bgap < 7) target = Math.min(target, block.v - .4);
    }
    a.passT -= dt; if (a.passT <= 0 && Math.abs(a.laneT) > .5 && !block) a.laneT *= .995;
    const rlN = rlAt(tr, a.dist);
    // don't move across into a car that's alongside or just behind: hold your line until there's room
    { const dir = Math.sign(a.laneT - a.lane); if (dir && G.phase !== "form") { const nb = G.all.some(o => { if (o === a || o.pit || o.dnf) return false; const g = o.dist - a.dist, dl = (LAT(o) - myLat) * dir; return g > -9 && g < 5 && dl > 0 && dl < 2.7; }); if (nb) a.laneT = a.lane; } }
    a.lane += U.clamp(a.laneT - a.lane, -dt * 1.6, dt * 1.6); a.lane = U.clamp(a.lane + (a.rlk || 0) * rlN, -HW + 1.4, HW - 1.4) - (a.rlk || 0) * rlN;
    // once the race is on, drive the racing line (their lane is then how far they're off it, to pass or defend).
    // Where the car actually is doesn't jump when that switches on: it keeps its line off the grid and drifts across
    // to the racing line over the next few hundred metres, each car in its own time.
    { const r0 = a.rlk || 0, abs = a.lane + r0 * rlN, absT = a.laneT + r0 * rlN;
      a.rlk = U.clamp(r0 + (G.phase === "run" && !a.pit && !a.dnf ? dt * .35 : -dt * .8), 0, 1);
      if (a.rlk !== r0) { a.lane = abs - a.rlk * rlN; a.laneT = absT - a.rlk * rlN; } }
    const acc = G.m.acc * (a.v < target ? 1 : 0), brk = a.v > target ? G.m.brake : 0, ev = elevOf(tr), grav = ev ? 9.81 * ev.g[idx] : 0;
    a.v = Math.max(0, a.v + (acc - brk - (a.v < target || !brk ? grav : 0)) * dt); if (a.v > target && brk) a.v = Math.max(a.v, target);
    a.dist += a.v * dt; a.spin = (a.spin || 0) + a.v * dt / .37;
    a.ty.w += a.v * dt * G.wearPerM * TY[a.ty.c].r * WEAR_K[G.cfg.wear];
    // the pit-entry line: box if the tyres are done and it isn't the last lap
    const sb = ((before % tr.len) + tr.len) % tr.len, sa = ((a.dist % tr.len) + tr.len) % tr.len, ent = tr.len - PIT.inLen;
    if (sb < ent && sa >= ent && ((a.ty.w > .72 && a.stops < 2) || aiWrongTyre(a) || a.fwOff != null) && G.laps - (Math.floor(a.dist / tr.len) + 1) >= 1) { pitEnter(G, a, false); placeAI(G, a); return; }
    // crossing the line: Overtake detection
    if (Math.floor(a.dist / tr.len) > Math.floor(before / tr.len)) {
      const ahead = G.all.filter(o => o !== a && o.dist > a.dist).sort((x, y) => x.dist - y.dist)[0];
      if (ahead && (ahead.dist - a.dist) / Math.max(a.v, 30) < 1) a.ot = Math.floor(a.dist / tr.len);
    }
    placeAI(G, a);
    if (a.dist >= G.laps * tr.len && a.fin == null) a.fin = G.raceT - (a.dist - G.laps * tr.len) / Math.max(1, a.v);
  }
  function placeAI(G, a) {
    const p = atSmooth(G.tr, a.dist / G.tr.len), lat = U.clamp(a.lane + (a.rlk || 0) * rlAt(G.tr, a.dist), -HW + 1.3, HW - 1.3);
    a.x = p.x - Math.sin(p.ang) * lat; a.y = p.y + Math.cos(p.ang) * lat;
    // the car points along its actual path: the track's direction plus however fast it's moving across the track
    if (a.pLat != null && a.pD != null) { const dd = a.dist - a.pD; if (dd > .03) a.yawL = (a.yawL || 0) * .8 + Math.atan2(lat - a.pLat, dd) * .2; else if (dd < -1) a.yawL = 0; }
    a.pLat = lat; a.pD = a.dist;
    // how much the car points across the track: small when slow (no 20° swerves off the grid), and it turns in smoothly
    const ym = Math.min(.35, .04 + Math.max(0, a.v || 0) / 70), yw = U.clamp(a.yawL || 0, -ym, ym), y0 = a.hY == null ? yw : a.hY;
    if (a.hYt !== G.clock) { a.hYt = G.clock; a.hYp = y0; } // placed again in the same frame (a nudge): no extra turn
    a.hY = a.hYp + U.clamp(yw - a.hYp, -.02, .02); a.h = p.ang + a.hY;
  }
  // you and the rivals bump instead of driving through each other
  // rivals against rivals: side by side they lean on each other and move apart; nose to tail the one behind
  // has to back off. They never pass through each other.
  // rivals never drive through each other: side by side they're pushed apart (never through the wall),
  // nose to tail the one behind is held back. A few passes, so a pack of cars settles in one frame.
  function aiContacts(G) {
    const A = G.ai.filter(a => !a.pit && !a.dnf && !a.parked && a.fin == null && !a.hide), tr = G.tr, lim = HW - 1.3, W = 2.2, L = 5.5;
    const lat = a => a.lane + (a.rlk || 0) * rlAt(tr, a.dist);
    for (let it = 0; it < 4; it++) {
      A.sort((a, b) => b.dist - a.dist); let moved = false;
      for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
        const a = A[i], b = A[j], dd = a.dist - b.dist; if (dd >= L) break;
        const la = lat(a), lb = lat(b), dl = la - lb; if (Math.abs(dl) >= W) continue;
        if (Math.abs(dl) / W > dd / L) {
          const s = Math.sign(dl) || ((i + j) % 2 ? 1 : -1), need = W - Math.abs(dl) + .02;
          let na = U.clamp(la + s * need / 2, -lim, lim), nb = U.clamp(lb - s * need / 2, -lim, lim);
          // one of them is against the edge: the other moves the rest of the way
          const short = W - Math.abs(na - nb); if (short > .01) { if (Math.abs(na) >= lim - .001) nb = U.clamp(nb - s * short, -lim, lim); else na = U.clamp(na + s * short, -lim, lim); }
          if (Math.abs(na - nb) < W - .05) { b.dist = a.dist - L; b.v = Math.min(b.v, a.v - .3); placeAI(G, b); moved = true; continue; }
          a.lane += na - la; a.laneT += na - la; b.lane += nb - lb; b.laneT += nb - lb; placeAI(G, a); placeAI(G, b);
          // rubbing wheels costs a little speed
          a.v *= .9985; b.v *= .9985;
        } else {
          const cl = b.v - a.v;
          if (G.phase === "run" && cl > 13 && !b.dnf && Math.random() < .3 && G.cfg.safetyCar !== false) aiCrashOut(G, b, a);
          if (G.phase === "run" && cl > 8 && b.fwOff == null) { b.fwD = (b.fwD || 0) + (cl - 8) * .12; if (b.fwD >= .6) b.fwOff = Math.random() < .5 ? 0 : 1; G.aiBang = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, h: b.h, v: a.v, k: Math.min(1, (cl - 5) / 10), t: G.clock }; }
          b.dist = a.dist - L; b.v = Math.min(b.v, a.v - .3); placeAI(G, b);
        }
        moved = true;
      }
      if (!moved) break;
    }
  }
  function contacts(G) {
    aiContacts(G);
    const c = G.car; if (c.pit) return;
    G.ai.forEach(a => {
      if (a.pit) return;
      const dx = c.x - a.x, dy = c.y - a.y, al = dx * Math.cos(a.h) + dy * Math.sin(a.h), lat = -dx * Math.sin(a.h) + dy * Math.cos(a.h);
      // cars are about 5.5 m long and 2 m wide
      if (Math.abs(al) < 5.2 && Math.abs(lat) < 1.95) {
        if (Math.abs(lat) / 1.95 > Math.abs(al) / 5.2) { const push = (1.95 - Math.abs(lat)) / 2 * Math.sign(lat || 1); c.x += -Math.sin(a.h) * push; c.y += Math.cos(a.h) * push; a.lane -= push; c.vy = (c.vy || 0) * .4 + push * 3; c.r = (c.r || 0) + push * .25; }
        else { const push = (5.2 - Math.abs(al)) / 2 * Math.sign(al || 1); c.x += Math.cos(a.h) * push; c.y += Math.sin(a.h) * push; }
        const hit = Math.abs(c.v - a.v);
        // the car behind loses its speed into the one in front
        if (c.dist < a.dist && c.v > a.v) c.v = a.v - .5; else if (a.dist < c.dist && a.v > c.v) a.v = c.v - .5;
        if ((hit > 5 || Math.abs(lat) > 1.2) && G.clock - (G.lastHit || 0) > .8) {
          // where the other car is, in your car's frame, decides what breaks
          const ox = a.x - c.x, oy = a.y - c.y, L = Math.hypot(ox, oy) || 1, fwd = (ox * Math.cos(c.h) + oy * Math.sin(c.h)) / L, la = (-ox * Math.sin(c.h) + oy * Math.cos(c.h)) / L;
          G.lastHit = G.clock; G.shake = .3; G.hit = { t: G.clock, k: Math.min(1, hit / 25) }; impact(G, fwd, la, hit * 1.15 + (Math.abs(fwd) < .55 ? 4 : 0));
          if (!G.lastInc || G.clock - G.lastInc > 6) { G.lastInc = G.clock; incident(G, a, fwd, la, hit); }
        }
      }
    });
  }

  // ---------- 3D world (bright, clean, low-poly) ----------
  const flat = c => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  // (in Ultra graphics the road and everything built along it follows the track's height: RIB_E)
  let RIB_E = null;
  const elevG = g => { if (RIB_E) g.userData.elev = 1; return g; };
  function ribbon(tr, offA, offB, y, vScale, keep) {
    const pos = [], uv = [], idx = [], n = tr.n, H = RIB_E ? RIB_E.h : null;
    const nrm = i => { const a = tr.pts[(i - 1 + n) % n], b = tr.pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [-dy / L, dx / L]; };
    for (let i = 0; i <= n; i++) {
      const k = i % n, p = tr.pts[k], q = nrm(k), v = tr.cum[i] / vScale, yy = y + (H ? H[k] : 0), oA = typeof offA === "function" ? offA(k) : offA, oB = typeof offB === "function" ? offB(k) : offB;
      pos.push(p[0] + q[0] * oA, yy, p[1] + q[1] * oA, p[0] + q[0] * oB, yy, p[1] + q[1] * oB); uv.push(0, v, 1, v);
      if (i < n && (!keep || keep(k))) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return elevG(g);
  }
  function wallGeo(tr, off, hgt, keep) {
    const pos = [], uv = [], idx = [], n = tr.n, H = RIB_E ? RIB_E.h : null;
    for (let i = 0; i <= n; i++) {
      const k = i % n, a = tr.pts[(k - 1 + n) % n], b = tr.pts[(k + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, p = tr.pts[k];
      const x = p[0] - dy / L * off, z = p[1] + dx / L * off, v = (off > 0 ? -1 : 1) * tr.cum[i] / 4; // right-hand walls run the other way, so their boards read left to right
      const y0 = H ? H[k] - .3 : 0; pos.push(x, y0, z, x, y0 + hgt + (H ? .3 : 0), z); uv.push(v, 0, v, 1);
      if (i < n && (!keep || keep(k))) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return elevG(g);
  }
  // the pit lane surface (and its lines): follows the pit path, from the entry ramp to the exit
  function pitLaneGeo(tr, a, b, y, sp0 = 0, sp1 = PIT_L) {
    const pos = [], uv = [], idx = []; let n = 0;
    for (let sp = sp0; sp <= sp1; sp += 3) {
      const s = pitS(tr, sp), p = at(tr, s / tr.len), lane = pitLat(sp, 0, PIT_EXIT_LAT), nx = -Math.sin(p.ang), nz = Math.cos(p.ang), yy = y + (RIB_E ? hAt(tr, s) : 0);
      // on the inside of a bend the offset edge can run backwards and fold over itself (a flickering mess): it waits instead
      let ax_ = p.x + nx * (lane + a), az_ = p.y + nz * (lane + a), bx_ = p.x + nx * (lane + b), bz_ = p.y + nz * (lane + b);
      if (n) { const tx = Math.cos(p.ang), tz = Math.sin(p.ang), L0 = pos.length - 6;
        if ((ax_ - pos[L0]) * tx + (az_ - pos[L0 + 2]) * tz < .05) { ax_ = pos[L0]; az_ = pos[L0 + 2]; }
        if ((bx_ - pos[L0 + 3]) * tx + (bz_ - pos[L0 + 5]) * tz < .05) { bx_ = pos[L0 + 3]; bz_ = pos[L0 + 5]; } }
      pos.push(ax_, yy, az_, bx_, yy, bz_); uv.push(0, sp / 6, 1, sp / 6);
      if (n) { const o = (n - 1) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } n++;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return elevG(g);
  }
  // a grandstand only goes where its whole footprint is clear of the track (no stands cutting into corners)
  function standFits(tr, f, sd, w, o, depth) {
    const p = at(tr, f), ax = Math.cos(p.ang), az = Math.sin(p.ang), nx = -Math.sin(p.ang), nz = Math.cos(p.ang);
    for (const u of [-.5, 0, .5]) for (const v of [0, 1]) {
      const x = p.x + ax * u * w + nx * sd * (o + v * depth), z = p.y + az * u * w + nz * sd * (o + v * depth);
      for (let k = 0; k < tr.n; k += 2) if (Math.hypot(tr.pts[k][0] - x, tr.pts[k][1] - z) < HW + 14.5) return false;
    }
    if (sd < 0) { const sp = ((f * tr.len - (tr.len - PIT.inLen)) % tr.len + tr.len) % tr.len; if (sp < PIT_L + 40) return false; }
    return true;
  }
  function standSpots(G, w, o, depth, max) {
    const tr = G.tr, out = [];
    for (let i = 0; i < tr.n && out.length < max; i += 3) {
      if (!(G.prof.v[(i + 6) % tr.n] < G.prof.v[i] - 12)) continue;
      const f = tr.cum[i] / tr.len; if (out.some(q => Math.abs(q.f - f) * tr.len < w * 1.5)) continue;
      const sd = [1, -1].find(sd_ => standFits(tr, f, sd_, w, o, depth)); if (sd) { out.push({ f, sd }); i += Math.round(tr.n / 9); }
    }
    return out;
  }
  function tex(w, h, paint) { const c = document.createElement("canvas"); c.width = w; c.height = h; paint(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; return t; }
  // a 2026-style car: narrow nose, layered front wing, sidepods, halo, engine cover with fin, rear wing with a moving flap
  function makeCar(col, ghost, wet) {
    const g = new THREE.Group();
    const M = c => ghost ? new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .3, depthWrite: false }) : flat(c);
    const body = M(col), dark = M("#16181d"), carbon = M("#2a2e36"), white = M("#f4f6fa"), tyreM = M("#111214");
    const box = (w, h, d, m, x, y, z, parent) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); (parent || g).add(o); return o; };
    box(4.9, .07, 1.5, carbon, -.1, .1, 0);                         // floor
    box(1.5, .26, .34, body, 2.55, .36, 0); box(.8, .2, .28, body, 3.3, .3, 0); // nose
    box(.55, .05, 1.95, body, 3.55, .14, 0); box(.32, .05, 1.85, carbon, 3.35, .25, 0); box(.2, .05, 1.7, white, 3.18, .33, 0); // front wing
    [-.98, .98].forEach(z => box(.65, .3, .04, carbon, 3.45, .25, z));
    box(1.9, .5, .72, body, .9, .5, 0);                               // tub
    box(.55, .08, .56, dark, .95, .78, 0);                            // cockpit opening
    [-.6, .6].forEach(z => { const sp = box(1.7, .44, .5, body, -.15, .45, z); sp.scale.set(1, 1, 1); box(.08, .34, .44, dark, .72, .45, z); });
    box(2.2, .55, .5, body, -.75, .78, 0); box(1.6, .32, .04, white, -1.1, 1.15, 0); // engine cover + fin
    box(.5, .32, .34, dark, .25, 1.1, 0);                             // airbox
    const helm = new THREE.Mesh(new THREE.IcosahedronGeometry(.21, 0), M("#facc15")); helm.position.set(.65, .92, 0); g.add(helm);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(.36, .035, 4, 12, Math.PI), carbon); halo.rotation.set(Math.PI / 2, 0, Math.PI / 2); halo.position.set(.7, 1.0, 0); g.add(halo);
    box(.05, .28, .05, carbon, 1.08, .88, 0);
    // rear wing: main plane, flap on a hinge, endplates
    box(.42, .06, 1.05, body, -2.35, .98, 0);
    const flap = new THREE.Group(); flap.position.set(-2.2, 1.05, 0); g.add(flap); box(.36, .05, 1.05, white, -.18, .04, 0, flap);
    [-.54, .54].forEach(z => box(.7, .62, .04, carbon, -2.3, .85, z));
    box(.12, .14, .12, M("#ef4444"), -2.62, .42, 0).userData.rain = true;
    // wheels (front ones steer)
    const wheelG = new THREE.CylinderGeometry(.37, .37, .4, 12), wheels = [];
    [[1.75, .9, 1], [1.75, -.9, 1], [-1.65, .92, 0], [-1.65, -.92, 0]].forEach(([x, z, f]) => {
      const hub = new THREE.Group(); hub.position.set(x, .37, z); g.add(hub);
      const w = new THREE.Mesh(wheelG, tyreM); w.rotation.x = Math.PI / 2; hub.add(w);
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(.3, .03, 3, 12), M("#facc15")); stripe.position.z = z > 0 ? .205 : -.205; hub.add(stripe);
      wheels.push({ hub, w, f, stripe });
    });
    if (!ghost) { const sh = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.4), new THREE.MeshBasicMaterial({ color: 0x0b2a12, transparent: true, opacity: .28, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = .03; g.add(sh); }
    let spray = null;
    if (wet && !ghost) { spray = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xdde6ef, transparent: true, opacity: .0, depthWrite: false })); spray.position.set(-4.2, .7, 0); g.add(spray); }
    g.userData = { flap, wheels, spray, rain: g.children.find(o => o.userData && o.userData.rain) };
    return g;
  }
  function poseCar(m, x, y, h, v, steer, slm, spin, tyreC, clock, wet) {
    m.position.set(x, 0, y); m.rotation.y = -h;
    const u = m.userData; u.flap.rotation.z = slm ? .55 : 0;
    u.wheels.forEach(w => { w.w.rotation.y = -(spin || 0); if (w.f) w.hub.rotation.y = -steer * .35; if (tyreC) w.stripe.material.color.set(TY[tyreC].c); });
    if (u.spray) { const k = U.clamp((v - 15) / 60, 0, 1); u.spray.material.opacity = k * .38; u.spray.scale.set(2 + k * 4, .6 + k * .9, 1 + k * .4); }
    if (u.rain) u.rain.visible = !wet || Math.floor(clock * 4) % 2 === 0;
  }
  function build3D(G, canvas) {
    if (!window.THREE) return null;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch (e) { return null; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const tr = G.tr, scene = new THREE.Scene(), sky = new THREE.Color(G.wet ? "#9aa8b8" : "#6ec3f4");
    scene.background = sky; scene.fog = new THREE.Fog(sky, G.wet ? 90 : 220, G.wet ? 520 : 1300);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x6aa84f, G.wet ? .9 : 1.05));
    const sun = new THREE.DirectionalLight(0xffffff, G.wet ? .35 : .95); sun.position.set(-160, 300, 120); scene.add(sun);
    const [x0, y0, x1, y1] = tr.box, cx = (x0 + x1) / 2, cz = (y0 + y1) / 2, size = Math.max(x1 - x0, y1 - y0) + 1800;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), flat(G.wet ? "#6f9c5e" : "#8fd068")); ground.rotation.x = -Math.PI / 2; ground.position.set(cx, -.06, cz); scene.add(ground);
    const corner = i => G.prof.v[i] < G.m.vmax * .8, near = (i, r) => { for (let k = -r; k <= r; k++) if (corner((i + k + tr.n) % tr.n)) return true; return false; };
    // run-off, track, lines, kerbs
    const sand = flat("#efe0b5"); sand.side = THREE.DoubleSide;
    scene.add(new THREE.Mesh(ribbon(tr, HW + 1.3, HW + 11.5, 0, 8, i => near(i, 7)), sand)); scene.add(new THREE.Mesh(ribbon(tr, -HW - 1.3, -HW - 11.5, 0, 8, i => near(i, 7)), sand));
    const road = G.wet ? new THREE.MeshPhongMaterial({ color: "#4d5460", shininess: 90, specular: 0x8899aa, side: THREE.DoubleSide }) : flat("#787f8c"); road.side = THREE.DoubleSide;
    scene.add(new THREE.Mesh(ribbon(tr, -HW, HW, .02, 12), road));
    const line = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    scene.add(new THREE.Mesh(ribbon(tr, HW - .5, HW - .15, .03, 10), line)); scene.add(new THREE.Mesh(ribbon(tr, -HW + .5, -HW + .15, .03, 10), line));
    const kerbT = tex(8, 32, (c, w, h) => { c.fillStyle = "#ef2b3b"; c.fillRect(0, 0, w, h); c.fillStyle = "#ffffff"; c.fillRect(0, h / 2, w, h / 2); });
    const kerbM = new THREE.MeshLambertMaterial({ map: kerbT, side: THREE.DoubleSide });
    scene.add(new THREE.Mesh(ribbon(tr, HW, HW + 1.5, .05, 3, i => near(i, 2)), kerbM)); scene.add(new THREE.Mesh(ribbon(tr, -HW, -HW - 1.5, .05, 3, i => near(i, 2)), kerbM));
    // the racing line assist: green = go, yellow = lift, red = brake. It reacts to how fast you're arriving.
    const { rl, cols } = makeLine(tr, .36, .85, true); scene.add(rl);
    // the Straight Line Mode zones: blue lines at the side of the track
    scene.add(new THREE.Mesh(ribbon(tr, HW + .2, HW + .7, .06, 10, i => tr.zones[i]), new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })));
    scene.add(new THREE.Mesh(ribbon(tr, -HW - .2, -HW - .7, .06, 10, i => tr.zones[i]), new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })));
    // barriers: blue and white blocks
    const wallT = tex(16, 8, (c, w, h) => { c.fillStyle = "#2f6fec"; c.fillRect(0, 0, w / 2, h); c.fillStyle = "#ffffff"; c.fillRect(w / 2, 0, w / 2, h); });
    const wM = new THREE.MeshLambertMaterial({ map: wallT, side: THREE.DoubleSide });
    scene.add(new THREE.Mesh(wallGeo(tr, HW + 13, 1.2), wM)); scene.add(new THREE.Mesh(wallGeo(tr, -HW - 13, 1.2, i => !inPitGap(tr, tr.cum[i])), wM));
    const pitRoad = flat("#6b7280"); pitRoad.side = THREE.DoubleSide; scene.add(new THREE.Mesh(pitLaneGeo(tr, -3.2, 3.2, .015), pitRoad));
    const pitLine = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }); scene.add(new THREE.Mesh(pitLaneGeo(tr, 3.0, 3.25, .02), pitLine), new THREE.Mesh(pitLaneGeo(tr, -3.25, -3.0, .02), pitLine));
    // start line, gantry, pit wall, grandstands
    const s0 = at(tr, 0), nx = -Math.sin(s0.ang), nz = Math.cos(s0.ang);
    const chk = tex(16, 4, (c, w, h) => { for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { c.fillStyle = (x + y) % 2 ? "#111" : "#fff"; c.fillRect(x, y, 1, 1); } });
    const sl = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, 1.8), new THREE.MeshBasicMaterial({ map: chk })); sl.rotation.x = -Math.PI / 2; sl.rotation.z = -s0.ang + Math.PI / 2; sl.position.set(s0.x, .06, s0.y); scene.add(sl);
    const gM = flat("#ffffff"), rM = flat("#e10600");
    [HW + 2, -HW - 2].forEach(o => { const p = new THREE.Mesh(new THREE.BoxGeometry(.8, 8, .8), gM); p.position.set(s0.x + nx * o, 4, s0.y + nz * o); scene.add(p); });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, HW * 2 + 6), rM); beam.position.set(s0.x, 8, s0.y); beam.rotation.y = -s0.ang; scene.add(beam);
    // pit garages along the start straight
    for (let k = -6; k <= 6; k++) { const p = at(tr, (k * 14 + tr.len) % tr.len / tr.len), gx = p.x - Math.sin(p.ang) * -(HW + 33), gz = p.y + Math.cos(p.ang) * -(HW + 33); const gb = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 10), flat(k % 2 ? "#e2e8f0" : "#cbd5e1")); gb.position.set(gx, 3, gz); gb.rotation.y = -p.ang; scene.add(gb); }
    const standCols = ["#f97316", "#facc15", "#22c55e", "#3b82f6", "#a855f7", "#ef4444"];
    const crowdT = tex(64, 16, (c, w, h) => { for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { c.fillStyle = ["#f8fafc", "#ef4444", "#facc15", "#3b82f6", "#22c55e", "#0f172a", "#f97316"][(Math.random() * 7) | 0]; c.fillRect(x, y, 1, 1); } });
    const addStand = (f, side, w) => {
      const p = at(tr, f), st = new THREE.Group();
      for (let r = 0; r < 6; r++) { const t = new THREE.Mesh(new THREE.BoxGeometry(w, 1.6, 2.6), [flat(standCols[r]), flat(standCols[r]), new THREE.MeshLambertMaterial({ map: crowdT }), flat(standCols[r]), flat(standCols[r]), flat(standCols[r])]); t.position.set(0, .8 + r * 1.6, r * 2.6); st.add(t); }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 2, .6, 18), gM); roof.position.set(0, 14, 7); st.add(roof);
      const o = side * (HW + 22); st.position.set(p.x - Math.sin(p.ang) * o, 0, p.y + Math.cos(p.ang) * o); st.rotation.y = -p.ang + (side > 0 ? 0 : Math.PI); scene.add(st);
    };
    addStand(0.01, 1, 90);
    // more grandstands at the big braking zones
    standSpots(G, 60, HW + 22, 16, 5).forEach(q => addStand(q.f, q.sd, 60));
    // low-poly trees, hills and blocky clouds
    const N = 360, canopy = new THREE.IcosahedronGeometry(3.2, 0), trunk = new THREE.CylinderGeometry(.4, .55, 3, 5);
    const leaves = new THREE.InstancedMesh(canopy, new THREE.MeshLambertMaterial({ flatShading: true }), N), stems = new THREE.InstancedMesh(trunk, flat("#8b5a2b"), N);
    const mtx = new THREE.Matrix4(), colr = new THREE.Color(); let placed = 0;
    for (let tries = 0; tries < N * 6 && placed < N; tries++) {
      const i = Math.floor(Math.random() * tr.n), p = tr.pts[i], q = tr.pts[(i + 1) % tr.n], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1;
      const off = (Math.random() < .5 ? -1 : 1) * (HW + 28 + Math.random() * 140), x = p[0] - dy / L * off, z = p[1] + dx / L * off;
      let ok = true; for (let k = 0; k < tr.n; k += 6) if (Math.hypot(tr.pts[k][0] - x, tr.pts[k][1] - z) < HW + 22) { ok = false; break; }
      if (!ok) continue;
      const sc = .8 + Math.random() * .8;
      mtx.makeScale(sc, sc * 1.15, sc); mtx.setPosition(x, 5.4 * sc, z); leaves.setMatrixAt(placed, mtx); leaves.setColorAt(placed, colr.setHSL(.26 + Math.random() * .1, .55, .35 + Math.random() * .15));
      mtx.makeScale(sc, sc, sc); mtx.setPosition(x, 1.5 * sc, z); stems.setMatrixAt(placed, mtx); placed++;
    }
    leaves.count = stems.count = placed; scene.add(leaves, stems);
    const hillM = flat(G.wet ? "#6a8f60" : "#7cc35a"), R = Math.max(x1 - x0, y1 - y0) / 2 + 500;
    for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2 + Math.random() * .2, hgt = 60 + Math.random() * 120, h = new THREE.Mesh(new THREE.ConeGeometry(140 + Math.random() * 120, hgt, 6), hillM); h.position.set(cx + Math.cos(a) * R, hgt / 2 - 4, cz + Math.sin(a) * R); scene.add(h); }
    const cloudM = new THREE.MeshBasicMaterial({ color: G.wet ? 0x8f9aa8 : 0xffffff, fog: false }), cloud = new THREE.BoxGeometry(1, 1, 1);
    for (let k = 0; k < (G.wet ? 60 : 26); k++) { const c = new THREE.Group(), bx = cx + (Math.random() - .5) * size * .7, bz_ = cz + (Math.random() - .5) * size * .7, by = (G.wet ? 110 : 150) + Math.random() * 80;
      for (let j = 0; j < 4; j++) { const b = new THREE.Mesh(cloud, cloudM); b.scale.set(30 + Math.random() * 40, 10 + Math.random() * 10, 20 + Math.random() * 25); b.position.set(j * 22 - 30, Math.random() * 6, Math.random() * 14); c.add(b); }
      c.position.set(bx, by, bz_); scene.add(c); }
    // rain
    let rain = null;
    if (G.wet || G.wx) {
      // rain: short falling streaks around the camera
      const RN = 1800, rp = new Float32Array(RN * 6);
      for (let i = 0; i < RN; i++) { const x = (Math.random() - .5) * 80, y = Math.random() * 30, z = (Math.random() - .5) * 80; rp.set([x, y, z, x + .05, y + .7, z], i * 6); }
      const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.BufferAttribute(rp, 3));
      rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xdbe7f3, transparent: true, opacity: .55 })); rain.frustumCulled = false; scene.add(rain);
    }
    const car = makeCar(G.col, false, G.wet); scene.add(car);
    const ghost = makeCar(G.col, true); ghost.visible = false; scene.add(ghost);
    const rivals = G.ai.map(a => { const m = makeCar(a.col, false, G.wet); scene.add(m); return m; });
    const camera = new THREE.PerspectiveCamera(66, 1, .1, 2600); scene.add(camera);
    // cockpit view: steering wheel and the halo's centre pillar in front of you
    const cockpit = new THREE.Group(); camera.add(cockpit); cockpit.position.set(0, -.34, -.62);
    const wheel = new THREE.Group(); cockpit.add(wheel);
    const wb = new THREE.Mesh(new THREE.BoxGeometry(.34, .16, .04), flat("#1f2937")); wheel.add(wb);
    [-.2, .2].forEach(x => { const gr = new THREE.Mesh(new THREE.BoxGeometry(.07, .2, .05), flat("#111827")); gr.position.x = x; wheel.add(gr); });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(.12, .06), new THREE.MeshBasicMaterial({ color: 0x22d3ee })); scr.position.set(0, .02, .025); wheel.add(scr);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(.035, .62, .035), flat("#1f2937")); pillar.position.set(0, .2, -.42); pillar.rotation.x = -.35; cockpit.add(pillar);
    const haloTop = new THREE.Mesh(new THREE.BoxGeometry(1.4, .05, .05), flat("#1f2937")); haloTop.position.set(0, .62, -.05); cockpit.add(haloTop);
    const noseV = new THREE.Mesh(new THREE.BoxGeometry(.3, .12, 1.6), flat(G.col)); noseV.position.set(0, -.05, -1.6); cockpit.add(noseV);
    return { renderer, scene, camera, car, ghost, rivals, rl, cols, rain, cockpit, wheel };
  }
  // ---- the racing line: the real line through each corner (wide on entry, clip the apex, wide on exit), worked out
  // as the smoothest path that fits inside the track: each point is pulled towards the middle of its neighbours,
  // from long stretches down to short ones, and kept off the kerbs. Worked out once per circuit.
  function raceLat(tr) {
    if (tr._rl) return tr._rl;
    const n = tr.n, P = tr.pts, lat = new Float32Array(n), nx = new Float32Array(n), ny = new Float32Array(n), W = HW - 1.25, sp = tr.len / n;
    for (let i = 0; i < n; i++) { const a = P[(i - 1 + n) % n], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; nx[i] = -dy / L; ny[i] = dx / L; }
    const X = i => P[i][0] + nx[i] * lat[i], Y = i => P[i][1] + ny[i] * lat[i];
    // minimum curvature: each point moves towards where a smooth curve through its neighbours (two each side) would
    // put it, coarse to fine. That gives the classic shape: outside on the way in, the apex, outside on the way out.
    [[40, 300], [20, 400], [10, 500], [5, 600]].forEach(([m, it]) => {
      const st = Math.max(1, Math.round(m / sp));
      for (let k = 0; k < it; k++) for (let i = 0; i < n; i++) {
        const a = (i - st + n) % n, b = (i + st) % n, a2 = (i - 2 * st + 2 * n) % n, b2 = (i + 2 * st) % n;
        const tx = (4 * (X(a) + X(b)) - (X(a2) + X(b2))) / 6 - P[i][0], ty = (4 * (Y(a) + Y(b)) - (Y(a2) + Y(b2))) / 6 - P[i][1];
        lat[i] = U.clamp(lat[i] + ((tx * nx[i] + ty * ny[i]) - lat[i]) * .5, -W, W);
      }
    });
    return (tr._rl = lat);
  }
  // where the racing line sits (metres left/right of the middle) at a distance round the lap
  function rlAt(tr, s) {
    const lat = raceLat(tr), C = tr.cum, L = tr.len; s = ((s % L) + L) % L;
    let lo = 0, hi = tr.n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (C[m] <= s) lo = m; else hi = m; }
    const f = (s - C[lo]) / Math.max(.01, C[lo + 1] - C[lo]); return lat[lo] + (lat[(lo + 1) % tr.n] - lat[lo]) * f;
  }
  // a chevron texture so the line reads as "this way", like the F1 games
  let CHEV = null;
  function chevTex() {
    if (CHEV) return CHEV; const c = document.createElement("canvas"); c.width = 32; c.height = 64; const x = c.getContext("2d");
    x.fillStyle = "rgba(255,255,255,.62)"; x.fillRect(0, 0, 32, 64);
    x.fillStyle = "#fff"; x.beginPath(); x.moveTo(3, 46); x.lineTo(16, 22); x.lineTo(29, 46); x.lineTo(23, 46); x.lineTo(16, 33); x.lineTo(9, 46); x.closePath(); x.fill();
    CHEV = new THREE.CanvasTexture(c); CHEV.wrapS = CHEV.wrapT = THREE.RepeatWrapping; CHEV.anisotropy = 8; return CHEV;
  }
  function makeLine(tr, half, op, toneMapped) {
    const lat = raceLat(tr), g = ribbon(tr, k => lat[k] - half, k => lat[k] + half, .05, 3.2), cols = new Float32Array((tr.n + 1) * 2 * 4);
    g.setAttribute("color", new THREE.BufferAttribute(cols, 4));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, map: chevTex(), transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, toneMapped: !!toneMapped, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.renderOrder = 2; return { rl: m, cols };
  }
  // colour for "how hard do I need to slow down from here": 0 = flat out (green) … 1 = lift (yellow) … 2 = brake hard (red)
  const LC = [[.16, .92, .38], [1, .82, .12], [1, .5, .08], [1, .12, .14]];
  function lineRGBA(cols, i, u, a) {
    u = U.clamp(u, 0, 3); const k = Math.min(2, Math.floor(u)), f = u - k, A = LC[k], B = LC[k + 1];
    const r = A[0] + (B[0] - A[0]) * f, g = A[1] + (B[1] - A[1]) * f, b = A[2] + (B[2] - A[2]) * f, o = i * 8;
    cols[o] = cols[o + 4] = r; cols[o + 1] = cols[o + 5] = g; cols[o + 2] = cols[o + 6] = b; cols[o + 3] = cols[o + 7] = a;
  }
  // the line, every frame, like the F1 games: it shows only what's ahead of you and fades out in the distance; each
  // part's colour comes from YOUR speed right now against the speed you need when you get there, so it turns yellow
  // then red earlier the faster you arrive, and goes back to green the moment you've slowed enough.
  // Corners only: just the stretches where you need to lift or brake, and the corner itself.
  function lineTick(G, V, c) {
    const tr = G.tr, n = tr.n, cols = V.cols, v = G.prof.v, corners = G.lineMode === "corners";
    if (!V.lineSeen) { cols.fill(0); V.lineSeen = 1; }
    const AH = Math.max(corners ? 260 : 220, 150 + c.v * 3.6), FADE = AH * .25, sp = tr.len / n, J = Math.min(n - 2, Math.ceil((AH + 30) / sp));
    // wipe what's now behind you
    for (let j = 1; j <= 12; j++) { const i = (c.idx - j + n) % n; lineRGBA(cols, i, 0, 0); if (i === 0) lineRGBA(cols, n, 0, 0); }
    let minNeed = 1e9;
    for (let j = 0; j < J; j++) {
      const i = (c.idx + j) % n; let d = tr.cum[i] - tr.cum[c.idx]; if (d < 0) d += tr.len;
      const need = v[i]; minNeed = Math.min(minNeed, need);
      // the speed you could still be doing here and make the slowest point between here and there
      const vm = (c.v + minNeed) / 2, bk = (G.m.brake + (G.m.bk == null ? .004 : G.m.bk) * vm * vm) * .8;
      const req = Math.sqrt(minNeed * minNeed + 2 * bk * Math.max(0, d)), over = c.v - Math.min(req, G.m.vmax * 1.05);
      // the corner itself stays orange-ish so you can see the apex coming
      let u = over > 0 ? 2 + Math.min(1, over / 6) : over > -6 ? 1 + (6 + over) / 6 : over > -18 ? (18 + over) / 12 : 0;
      const inCorner = need < G.m.vmax * .8 && need < (v[(i + Math.round(25 / sp)) % n] || 1e9) + 1.5 && need <= (v[(i - Math.round(25 / sp) + n) % n] || 1e9) + 1.5;
      // the braking zone itself (where the ideal lap is slowing down): red if you're arriving at racing speed, easing to
      // yellow then green the slower you're coming in
      if (v[(i + 2) % n] < need - .5) { const dv = c.v - need; u = Math.max(u, dv > -3 ? 2 + U.clamp(dv / 12, 0, 1) : dv > -14 ? (dv + 14) / 11 * 1.9 : 0); }
      if (inCorner) u = Math.max(u, 1.1);
      let a = d < 4 ? d / 4 : d > AH - FADE ? Math.max(0, (AH - d) / FADE) : 1;
      if (corners && u < .6 && !inCorner) a = 0;
      if (j >= J - 1) a = 0;
      lineRGBA(cols, i, u, a); if (i === 0) lineRGBA(cols, n, u, a);
    }
    V.rl.geometry.attributes.color.needsUpdate = true;
  }
  function setLineCol(cols, i, k) {
    const c = k === 3 ? [0, 0, 0] : k === 2 ? [1, .16, .16] : k === 1 ? [1, .84, .15] : [.2, .9, .35];
    cols.set(c, i * 6); cols.set(c, i * 6 + 3);
  }
  const CAMS = ["chase", "far", "tcam", "cockpit", "tv", "top"], CAM_N = { chase: "Chase cam", far: "Chase cam (far)", tcam: "T-cam", cockpit: "Cockpit", tv: "TV cameras", top: "Top-down" };
  // TV cameras: trackside positions on poles and towers; the view cuts to the next one as you pass, and zooms to keep the car framed
  function tvSpots(G) {
    if (G.tvSpots) return G.tvSpots;
    const tr = G.tr, out = [];
    for (let d = 60; d < tr.len; d += 170 + (out.length % 3) * 40) {
      // inside the catch fence, on a camera platform: low ones for drama, high ones to show the corner
      const p = at(tr, d / tr.len), sd = out.length % 2 ? 1 : -1, o = sd * (HW + (G.street ? (G.wallOff || 3.4) + 2.5 : 6.5) + (out.length % 3) * 1.8);
      out.push({ d, x: p.x - Math.sin(p.ang) * o, z: p.y + Math.cos(p.ang) * o, y: [2.2, 5.5, 3.4, 8][out.length % 4] + (G.street ? 6.5 : 0) });
    }
    return (G.tvSpots = out);
  }
  // ---------- the pit stop, F1-game style: a crew of 19 at every team's box ----------
  // Box frame: a = metres forward along the car, b = metres sideways (+ towards the fast lane, - towards the garage).
  const WHEELS = [[1.78, .78, 1], [1.78, -.78, 1], [-1.72, .76, 0], [-1.72, -.76, 0]];
  function boxFrame(tr, bi) {
    const p = at(tr, pitS(tr, boxSp(bi)) / tr.len), h = p.ang, ca = Math.cos(h), sa = Math.sin(h), lat = PIT.lat + BOX_LAT;
    const bx = p.x - sa * lat, bz = p.y + ca * lat;
    return { h, w: (a, b) => [bx + ca * a - sa * b, bz + sa * a + ca * b] };
  }
  const faceTo = (m, x, z, tx, tz) => { m.root.rotation.y = Math.atan2(tx - x, tz - z); };
  function crewRoles() {
    const R = [];
    WHEELS.forEach(([wa, wb, f], k) => { const o = Math.sign(wb);
      R.push({ role: "gun", k, spot: [wa, wb + o * 1.22], face: [wa, wb], ready: "kneel" });
      R.push({ role: "off", k, spot: [wa - .78, wb + o * 1.5], face: [wa, wb], ready: "squat" });
      R.push({ role: "on", k, spot: [wa + .8, wb + o * 1.55], face: [wa, wb], ready: "carry" }); });
    R.push({ role: "fjack", spot: [4.75, 0], face: [0, 0], ready: "jack" }, { role: "rjack", spot: [-3.6, 0], face: [0, 0], ready: "jack" });
    R.push({ role: "stab", spot: [.15, 1.5], face: [.15, 0], ready: "squat" }, { role: "stab", spot: [.15, -1.5], face: [.15, 0], ready: "squat" });
    R.push({ role: "wing", spot: [3.2, 1.3], face: [3.2, 0], ready: "squat" }, { role: "wing", spot: [3.2, -1.3], face: [3.2, 0], ready: "squat" });
    R.push({ role: "boss", spot: [5.4, 2.2], face: [0, 0], ready: "stand" });
    // waiting spots inside the garage (b is the garage side)
    R.forEach((r, i) => { r.home = [-4.6 + (i % 7) * 1.5, -6.6 - Math.floor(i / 7) * 1.4]; });
    return R;
  }
  function buildCrew(V, G, bi) {
    const RR = GP.Real, T = V.boxTeam[bi] || { col: "#888", acc: "#eee" }, F = boxFrame(G.tr, bi), scene = V.scene;
    const C = { bi, F, st: "home", members: [], props: [], lift: [0, 0], yb: V.Y ? hAt(G.tr, pitS(G.tr, boxSp(bi))) : 0 };
    crewRoles().forEach(r => { const m = RR.crewman(T.col, T.acc); Object.assign(m, r); const [x, z] = F.w(...r.home); m.x = x; m.z = z; m.root.position.set(x, C.yb, z); m.root.visible = false; scene.add(m.root); C.members.push(m); });
    const std = o => new THREE.MeshStandardMaterial(o), dark = std({ color: 0x1a1c20, roughness: .6, metalness: .4 }), accM = std({ color: T.acc, roughness: .5 });
    // jacks: a long lever with a cradle at the car end
    const jack = (a0, a1) => { const g = new THREE.Group(), dx = a1 - a0, dy = .66, L = Math.hypot(dx, dy), bar = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, L, 8), accM); bar.rotation.z = -Math.atan2(dx, dy); bar.position.set((a0 + a1) / 2, dy / 2, 0); g.add(bar);
      const cr = new THREE.Mesh(new THREE.BoxGeometry(.18, .14, .5), dark); cr.position.x = a0; g.add(cr); [-.2, .2].forEach(z => { const wh = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .05, 10), dark); wh.rotation.x = Math.PI / 2; wh.position.set(a0 + Math.sign(a1 - a0) * .3, -.05, z); g.add(wh); });
      const hd = new THREE.Mesh(new THREE.BoxGeometry(.08, .08, .5), dark); hd.position.set(a1, dy, 0); g.add(hd); scene.add(g); g.visible = false; return g; };
    C.fj = jack(3.5, 4.5); C.rj = jack(-2.62, -3.45);
    // wheel guns with their air hoses
    C.guns = WHEELS.map(() => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .34, 10), dark); b.rotation.x = Math.PI / 2; g.add(b); const hdl = new THREE.Mesh(new THREE.BoxGeometry(.05, .16, .06), accM); hdl.position.set(0, -.08, .08); g.add(hdl);
      const hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, .17), new THREE.Vector3(0, -.2, .7), new THREE.Vector3(0, -.34, 1.6), new THREE.Vector3(0, -.34, 3.2)]), 16, .018, 5), std({ color: 0x0f1012, roughness: .7 })); g.add(hose); scene.add(g); g.visible = false; return g; });
    // the release light on a boom over the box exit
    const bm = new THREE.Group(), [px, pz] = F.w(6.3, -3.1); bm.position.set(px, C.yb, pz); bm.rotation.y = -F.h; scene.add(bm);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2.9, 8), dark); pole.position.y = 1.45; bm.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.08, .08, 3), dark); arm.position.set(0, 2.85, 1.5); bm.add(arm);
    const box = new THREE.Mesh(new THREE.BoxGeometry(.14, .52, .26), dark); box.position.set(0, 2.55, 2.9); bm.add(box);
    C.lampR = new THREE.Mesh(new THREE.CircleGeometry(.08, 16), std({ color: 0x220404, emissive: 0xff2020, emissiveIntensity: 0 })); C.lampR.position.set(-.075, 2.68, 2.9); C.lampR.rotation.y = -Math.PI / 2; bm.add(C.lampR);
    C.lampG = new THREE.Mesh(new THREE.CircleGeometry(.08, 16), std({ color: 0x042204, emissive: 0x20ff50, emissiveIntensity: 0 })); C.lampG.position.set(-.075, 2.44, 2.9); C.lampG.rotation.y = -Math.PI / 2; bm.add(C.lampG);
    C.wheelsOld = WHEELS.map(w => { const g = RR.looseWheel(w[2], "#888"); g.visible = false; scene.add(g); return g; });
    C.wheelsNew = WHEELS.map(w => { const g = RR.looseWheel(w[2], "#888", T.col); g.visible = false; scene.add(g); return g; });
    V.crews[bi] = C; return C;
  }
  // put a loose wheel at box-frame (a, b, y) with its axle across the car
  function placeWheel(C, g, a, b, y) { const [x, z] = C.F.w(a, b); g.position.set(x, y + (C.yb || 0), z); g.rotation.set(0, -C.F.h, 0); }
  const mix = (A, B, k) => A + (B - A) * k, k01 = (t, a, b) => U.clamp((t - a) / (b - a), 0, 1);
  function updateCrews(V, G, dt) {
    const RR = GP.Real, cars = [G.car].concat(G.ai);
    cars.forEach((E, i) => {
      const mine = E === G.car, P = E.pit || (mine ? G.mpit : null), bi = mine ? G.car.boxI : E.boxI;
      let C = V.crews[bi];
      // out of the garage when the car's coming in
      if (P && !P.garage && ((P.ph === "in" && P.box - P.sp < 170) || P.ph === "stop" || P.ph === "park") && (!C || C.st === "home")) {
        C = C || buildCrew(V, G, bi); C.st = "out"; C.E = E; C.mine = mine;
        C.oldC = mine ? G.tyre.c : E.ty.c; C.newC = mine ? G.next : nextTyre(E.ty.c);
        C.wheelsOld.forEach(w => w.userData.stripeM.color.set(TY[C.oldC].c)); C.wheelsNew.forEach(w => { w.userData.stripeM.color.set(TY[C.newC].c); if (w.userData.blanket) w.userData.blanket.visible = true; w.visible = true; });
        C.members.forEach(m => { m.root.visible = true; m.done = false; }); [C.fj, C.rj, ...C.guns].forEach(g => g.visible = true); C.repair = !!P.repair;
      }
      if (!C || C.E !== E || C.st === "home") return;
      const mesh = mine ? V.car : V.rivals[G.ai.indexOf(E)], F = C.F;
      if (C.st === "out" && P && P.ph === "stop") { C.st = "stop"; C.t0 = G.clock; }
      if (C.st === "stop" && (!P || P.ph !== "stop")) { C.st = "after"; C.t1 = G.clock; if (mesh) mesh.userData.forceTy = C.newC; }
      if (C.st === "out" && (!P || P.ph === "out")) { C.st = "after"; C.t1 = G.clock - 1.8; C.skipped = true; } // you didn't stop: back to the garage
      const te = C.st === "stop" ? G.clock - C.t0 : 0, D = P && P.stop || 2.4, nut = P && P.nut, D0 = D - (C.repair ? 6 : 0) - (nut ? nut.add : 0);
      const tOff0 = .28, tOff1 = .62, tOn0 = .55, tOn1b = Math.max(.95, D0 * .6), tDrop = D - .3;
      const ta = C.st === "after" ? G.clock - C.t1 : 0;
      // jacks and the car going up and down
      const lf = C.st === "stop" ? k01(te, .04, .2) * (1 - k01(te, tDrop, tDrop + .14)) : 0, lr = C.st === "stop" ? k01(te, .09, .25) * (1 - k01(te, tDrop + .03, tDrop + .17)) : 0;
      if (mesh && C.st === "stop") { mesh.position.y += (lf + lr) * .045; mesh.rotation.z += (lf - lr) * .022; } else if (mesh && !V.Y) mesh.rotation.z = 0;
      const yb = C.yb || 0, jk = (g, k) => { const [x, z] = F.w(0, 0); g.position.set(x, .14 + k * .08 + yb, z); g.rotation.set(0, -F.h, 0); };
      jk(C.fj, lf); jk(C.rj, lr);
      // wheels: off, then on; the car's own wheel is hidden in between
      WHEELS.forEach(([wa, wb, f], k) => {
        const tOn1 = nut && nut.k === k ? Math.max(tOn1b, D - .45) : tOn1b; // the sticky nut: that corner's new wheel goes on late
        const o = Math.sign(wb), hub = mesh && mesh.userData.wheels[k].hub, off = C.st === "stop" && te >= tOff0, on = C.st === "after" || (C.st === "stop" && te >= tOn1);
        if (hub) hub.visible = !(off && !on);
        if (on && mesh && !C.skipped) mesh.userData.forceTy = C.newC;
        const old = C.wheelsOld[k], nw = C.wheelsNew[k];
        if (C.skipped) { old.visible = false; C.guns[k].visible = false; if (hub) hub.visible = true; const m = C.members.find(x => x.role === "on" && x.k === k); nw.visible = ta < 4; nw.position.set(m.x + Math.sin(m.root.rotation.y) * .45, .95 + yb, m.z + Math.cos(m.root.rotation.y) * .45); nw.rotation.set(0, m.root.rotation.y, 0); return; }
        if (C.st === "stop" && off) { const q = k01(te, tOff0, tOff1); old.visible = true; placeWheel(C, old, wa - q * .55, wb + o * q * 1.2, .36 + Math.sin(q * Math.PI) * .12); }
        else if (C.st === "after") { old.visible = true; const m = C.members.find(x => x.role === "off" && x.k === k); placeWheel(C, old, 0, 0, 0); old.position.set(m.x + Math.sin(m.root.rotation.y) * .42, .95 + yb, m.z + Math.cos(m.root.rotation.y) * .42); old.rotation.set(0, m.root.rotation.y, 0); if (ta > 3.5) old.visible = false; }
        else old.visible = false;
        if (C.st === "stop" && te >= tOn0 && te < tOn1) { const q = k01(te, tOn0, tOn1); if (nw.userData.blanket) nw.userData.blanket.visible = false; placeWheel(C, nw, mix(wa + .62, wa, q), wb + o * mix(1.05, 0, q), mix(.95, .36, Math.min(1, q * 1.6))); nw.visible = true; }
        else if (C.st === "out" || (C.st === "stop" && te < tOn0)) { const m = C.members.find(x => x.role === "on" && x.k === k); nw.visible = true; nw.position.set(m.x + Math.sin(m.root.rotation.y) * .45, .95 + yb, m.z + Math.cos(m.root.rotation.y) * .45); nw.rotation.set(0, m.root.rotation.y, 0); }
        else nw.visible = false;
        const gun = C.guns[k], [gx, gz] = F.w(wa, wb + o * .5); gun.position.set(gx, .36 + yb, gz); gun.rotation.set(0, -F.h + (o > 0 ? 0 : Math.PI), 0); gun.visible = C.st !== "after";
      });
      // release light
      const held = P && P.holding; C.lampR.material.emissiveIntensity = C.st === "stop" && (te < D - .05 || held) ? 6 : 0; C.lampG.material.emissiveIntensity = (C.st === "stop" && te >= D - .05 && !held) || (C.st === "after" && ta < 1.5) ? 6 : 0;
      // the crew
      let home = 0;
      C.members.forEach(m => {
        let tgt = m.spot, pose = m.ready, o = {};
        if (C.st === "stop") {
          if (m.role === "gun") { pose = "gun"; const t1 = nut && nut.k === m.k ? D - .45 : tOn1b; o.jitter = (te > .15 && te < .5) || (te > t1 - .1 && te < tDrop) || (nut && nut.k === m.k && te > .5 && te < t1); }
          if (m.role === "off") { const q = k01(te, tOff0, tOff1); pose = te >= tOff0 ? "pull" : "squat"; tgt = [m.spot[0] - q * .3, m.spot[1] + Math.sign(m.spot[1]) * q * .9]; }
          if (m.role === "on") { const q = k01(te, tOn0, nut && nut.k === m.k ? Math.max(tOn1b, D - .45) : tOn1b); pose = te >= tOn0 ? "squat" : "carry"; tgt = [mix(m.spot[0], m.spot[0] - .5, q), mix(m.spot[1], m.spot[1] - Math.sign(m.spot[1]) * .45, q)]; }
          if (m.role === "fjack" || m.role === "rjack") pose = (m.role === "fjack" ? lf : lr) > .5 ? "lift" : "jack";
          if (m.role === "stab") pose = "hold";
          if (m.role === "wing") { pose = C.repair && te > .3 && te < D - .5 ? "hold" : "squat"; o.jitter = pose === "hold"; }
          if (m.role === "boss") pose = te >= D - .3 && !held ? "point" : "stand";
        } else if (C.st === "after") {
          pose = ta < .5 ? "stand" : ta < 1.7 ? (m.role === "off" ? "carry" : "cheer") : "stand";
          if (ta > 1.7) { tgt = m.home; }
          if (m.role === "fjack" && ta < 1.6) tgt = [m.spot[0], m.spot[1] - 1.8]; // step aside as the car leaves
        }
        const [tx, tz] = F.w(...tgt), dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz);
        if (d > .08) {
          const v = C.st === "after" ? 2.2 : 4.6, step = Math.min(d, v * dt); m.x += dx / d * step; m.z += dz / d * step;
          if (d > .45) { m.root.rotation.y = Math.atan2(dx, dz); RR.crewPose(m, C.st === "after" ? "walk" : "run", dt, { carry: m.role === "on" && C.st === "out" || (m.role === "off" && C.st === "after") }); }
          else { const [fx, fz] = F.w(...m.face); if (C.st !== "after") faceTo(m, m.x, m.z, fx, fz); RR.crewPose(m, pose, dt, o); }
        } else { const [fx, fz] = F.w(...(C.st === "after" && ta > 1.7 ? [m.home[0], 0] : m.face)); faceTo(m, m.x, m.z, fx, fz); RR.crewPose(m, C.st === "after" && ta > 1.7 ? "stand" : pose, dt, o); if (C.st === "after" && ta > 1.7) home++; }
        m.root.position.set(m.x, yb, m.z);
      });
      if (C.st === "after" && (home === C.members.length || ta > 9)) {
        C.st = "home"; C.skipped = false; C.members.forEach(m => m.root.visible = false); [C.fj, C.rj, ...C.guns, ...C.wheelsOld, ...C.wheelsNew].forEach(g => g.visible = false);
        if (mesh) { mesh.userData.forceTy = null; mesh.userData.wheels.forEach(w => w.hub.visible = true); }
      }
    });
  }
  // the TV pit camera: low at the front of your box, watching you arrive, the stop, and the release
  function pitCam(V, G, camera) {
    const c = G.car, P = c.pit; if (!P || G.cfg.pitCam === false || G.lookBack) return false;
    if (P.manual && P.ph !== "stop" && P.ph !== "park") return false;
    const toBox = P.box - P.sp; if ((P.ph === "in" && toBox > 75) || (P.ph === "out" && P.sp - P.box > 34)) return false;
    const F = boxFrame(G.tr, c.boxI), C = V.crews[c.boxI], te = C && C.st === "stop" ? G.clock - C.t0 : 0;
    // high on the pit wall, ahead of the box, like the TV shot: slow push-in while the crew works
    const k = P.ph === "stop" ? U.clamp(te / Math.max(1, P.stop), 0, 1) : P.ph === "out" ? 1 : 0;
    const a = mix(10.5, 7.8, k), b = mix(6.8, 7.6, k), [x, z] = F.w(a, b);
    const yb = V.Y ? V.Y(x, z) : 0, yc = V.car.position.y;
    camera.position.set(x, mix(4.6, 3.9, k) + yb, z);
    const look = new THREE.Vector3(c.x, .55 + yc, c.y); if (P.ph !== "out") { const [bx, bz] = F.w(.3, 0); look.lerp(new THREE.Vector3(bx, .55 + yc, bz), P.ph === "stop" ? 1 : U.clamp(1 - toBox / 75, 0, 1) * .5); }
    V.pcLook = V.pcLook ? V.pcLook.lerp(look, .25) : look; camera.lookAt(V.pcLook); camera.fov = P.ph === "stop" ? 36 : 42; V.car.visible = true; V.cockpit.visible = false;
    return true;
  }
  function render3D(V, G, W, H) {
    const { renderer, scene, camera, car } = V, c = G.car, pose = V.pose || poseCar;
    if (!V.P) { renderer.setSize(W, H, false); camera.aspect = W / H; }
    const dtF = Math.max(1e-3, G.clock - (V.rClock == null ? G.clock - .016 : V.rClock)); V.rClock = G.clock;
    pose(car, c.x, c.y, c.h, c.v, V.P ? (c.delta || 0) : c.steer, G.slm, c.spin, G.tyre.c, G.clock, G.wet); if (!V.P) car.rotation.x = U.clamp(c.steer * c.v / 260, -.04, .04);
    // hills: each car sits at the road's height and pitches with the slope
    const Yf = V.Y, trk = G.tr, hS = s => Yf ? hAt(trk, s) : 0;
    const elevCar = (m, s, x, z, h, pit) => { if (!Yf) return; const e = elevAt(trk, s); if (!e) return; m.position.y = pit ? Yf(x, z) : e.y; m.rotation.z = Math.atan(e.g) * Math.cos(h - at(trk, s / trk.len).ang); };
    elevCar(car, c.s, c.x, c.y, c.h, !!c.pit); const cy = car.position.y;
    if (!V.skipAI) G.ai.forEach((a, i) => {
      const m = V.rivals[i]; let dh = a.h - (a.hPrev == null ? a.h : a.hPrev); while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI; a.hPrev = a.h;
      a.wAng = (a.wAng || 0) + (U.clamp(dh / dtF * CAR.L / Math.max(a.v, 4), -.4, .4) - (a.wAng || 0)) * .3;
      pose(m, a.x, a.y, a.h, a.v, V.P ? a.wAng : 0, a.slm, a.spin, a.ty.c, G.clock, G.wet); elevCar(m, a.dist, a.x, a.y, a.h, !!a.pit); m.visible = !a.hide && Math.hypot(a.x - c.x, a.y - c.y) < 700; if (m.visible && m.userData.lod) lodSet(m, camera); if (V.P) aiWing(V, G, a, m);
      if (V.P) { const ub = m.userData.body, acc = (a.v - (a.vPrev == null ? a.v : a.vPrev)) / dtF; a.vPrev = a.v; ub.rotation.z += (U.clamp(acc * .00085, -.04, .022) - ub.rotation.z) * .15; ub.rotation.x += (U.clamp(-a.v * a.wAng / CAR.L * a.v * .00055, -.03, .03) - ub.rotation.x) * .15; ub.position.y = -.014 * Math.min(1, (a.v / 85) ** 2); }
    });
    if (V.scCar) { const S = G.sc, on = !!(S && S.type === "SC" && !S.gone && G.clock >= S.t0); V.scCar.visible = on;
      if (on) { const p = at(trk, S.dist / trk.len), sx = p.x, sz = p.y, m = V.scCar; m.position.set(sx, hS(S.dist), sz); m.rotation.set(0, -p.ang, 0); const e = Yf && elevAt(trk, S.dist); if (e) m.rotation.z = Math.atan(e.g);
        m.userData.lamps.forEach((l, i) => l.material.emissiveIntensity = (Math.floor(G.clock * 4) + i) % 2 ? 6 : 0); m.userData.wheels.forEach(w => w.rotation.z = -(S.dist / .34)); } }
    const gh = G.ghostAt; V.ghost.visible = !!gh && G.mode !== "race" && G.cfg.ghost !== false; if (gh) { V.ghost.position.set(gh[0], Yf ? Yf(gh[0], gh[1]) : 0, gh[1]); V.ghost.rotation.y = -gh[2]; }
    // racing line colours ahead of you, from how fast you're arriving
    if (G.hints) lineTick(G, V, c);
    V.rl.visible = !!G.hints;
    if (V.hs == null) V.hs = c.h;
    let dh = c.h - V.hs; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI; V.hs += dh * .16;
    const sh = G.cfg.shake ? (G.shake > 0 ? (Math.random() - .5) * G.shake : 0) + (c.kerb ? (Math.random() - .5) * .05 : 0) : 0, cam = G.lookBack ? "back" : G.cam, fovAdd = G.cfg.fov || 0;
    V.cockpit.visible = !V.P && cam === "cockpit"; car.visible = !!V.P || cam !== "cockpit";
    const pcOn = V.P && pitCam(V, G, camera), wrap = document.getElementById("ptw"); if (wrap && wrap.classList.contains("pitcam") !== !!pcOn) wrap.classList.toggle("pitcam", !!pcOn);
    if (V.P && G.tv && G.tv.on && !pcOn) { tvCam(G, V, camera, Yf); car.visible = true; V.cockpit.visible = false; }
    else if (pcOn) {
      // TV pit camera (set above)
    } else if (V.P && G.phase === "ready") {
      // before the start: a slow orbit of your car, like the grid shots in the F1 games
      V.introA = (V.introA == null ? 2.4 : V.introA) + .0045; const r = 6.4 + Math.sin(V.introA * .7) * .8;
      camera.position.set(c.x + Math.cos(c.h + V.introA) * r, 1.15 + Math.sin(V.introA * .5) * .35 + cy, c.y + Math.sin(c.h + V.introA) * r);
      camera.fov = 42; camera.lookAt(c.x, .55 + cy, c.y); car.visible = true; V.cockpit.visible = false;
    } else if (V.P && cam === "tv") {
      // the camera whose spot is just ahead of you along the lap, or just behind once you're past it
      const S = tvSpots(G), d = ((c.dist % G.tr.len) + G.tr.len) % G.tr.len;
      let best = S[0], bd = 1e9; S.forEach(q => { let g = q.d - d; if (g < -G.tr.len / 2) g += G.tr.len; if (g > G.tr.len / 2) g -= G.tr.len; const sc = g > -25 ? g + 25 : 1e8; if (sc < bd) { bd = sc; best = q; } });
      if (V.tvCur !== best) { V.tvCur = best; V.tvLook = null; }
      camera.position.set(best.x, best.y + (Yf ? Yf(best.x, best.z) : 0), best.z);
      const tgt = new THREE.Vector3(c.x + Math.cos(c.h) * 2, .6 + cy, c.y + Math.sin(c.h) * 2); V.tvLook = V.tvLook ? V.tvLook.lerp(tgt, .35) : tgt; camera.lookAt(V.tvLook);
      const dist = camera.position.distanceTo(tgt); camera.fov = U.clamp(2 * Math.atan(9 / dist) * 180 / Math.PI, 6, 55);
    } else if (cam === "back") { // looking behind: from the front of the car, back down the track
      const hx = Math.cos(c.h), hz = Math.sin(c.h);
      camera.position.set(c.x + hx * 6.5, 2.1 + hS(c.s + 6.5), c.y + hz * 6.5); camera.fov = 62 + fovAdd;
      camera.lookAt(c.x - hx * 30, .8 + hS(c.s - 30), c.y - hz * 30);
    } else if (V.P && (cam === "cockpit" || cam === "tcam")) {
      // mounted on the car itself, so the view pitches, rolls and shakes with it: the cockpit from the driver's eyes
      // (halo, mirrors, wheel and the front tyres in view, head pushed around by the g-forces), the T-cam on the airbox
      const body = car.userData.body, st = car.userData.era || "modern", ck = cam === "cockpit"; body.updateWorldMatrix(true, false);
      const UD = car.userData, E = ck ? UD.eye || [.62, .86] : UD.tcam || [.36, 1.2];
      const hl = ck ? U.clamp(-(c.ay || 0) * .0025, -.05, .05) : 0, hf = ck ? U.clamp((c.ax || 0) * .0018, -.05, .03) : 0, buzz = (c.kerb ? (Math.random() - .5) * .02 : 0) + (Math.random() - .5) * .0015 * Math.min(1, c.v / 60);
      const eye = new THREE.Vector3(E[0] + hf, E[1] + buzz, hl).applyMatrix4(body.matrixWorld), tgt = new THREE.Vector3(E[0] + 30, E[1] - (ck ? 1.6 : 1.9), hl * 4).applyMatrix4(body.matrixWorld);
      camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(tgt); camera.fov = (ck ? 76 : 70) + fovAdd + (G.boost ? 3 : 0);
      if (V.swheel) V.swheel.spin.rotation.x = c.steer * 1.6; // steering right turns the wheel clockwise (its right grip goes down)
    } else if (cam === "cockpit") {
      const hx = Math.cos(c.h), hz = Math.sin(c.h);
      camera.position.set(c.x + hx * .55, .98 + sh * .3, c.y + hz * .55); camera.fov = 72 + fovAdd;
      camera.lookAt(c.x + hx * 30, .7, c.y + hz * 30); V.wheel.rotation.z = -c.steer * 1.4;
    } else if (cam === "tcam") {
      const hx = Math.cos(V.hs), hz = Math.sin(V.hs);
      camera.position.set(c.x - hx * .3, 1.55 + sh, c.y - hz * .3); camera.fov = 70 + fovAdd;
      camera.lookAt(c.x + hx * 25, .6, c.y + hz * 25);
    } else {
      // the camera rides with the car: it drops back a touch as you accelerate and closes in under braking, and sits
      // a little lower the faster you go, so the car feels planted
      V.lagA = (V.lagA || 0) + (U.clamp(c.ax || 0, -45, 20) - (V.lagA || 0)) * .07;
      const far = cam === "far", back = (far ? 9.4 : 6.1) + U.clamp(V.lagA * .03, -.75, .45) + (G.cfg.camDist || 0), hx = Math.cos(V.hs), hz = Math.sin(V.hs);
      // on hills the camera rides along the road behind you, and looks at the road just ahead
      const camX = c.x - hx * back, camZ = c.y - hz * back; let gy = c.pit ? cy : hS(c.s - back); if (Yf) gy = Math.max(gy, Yf(camX, camZ));
      V.camG = V.camG == null || Math.abs(V.camG - gy) > 8 ? gy : V.camG + (gy - V.camG) * .25;
      const buzz = G.cfg.shake === false ? 0 : Math.sin(G.clock * 61) * .006 * U.clamp(c.v / 90, 0, 1) ** 2;
      camera.position.set(camX + sh, (far ? 3.0 : 2.12) - c.v * .0025 + sh + buzz + V.camG + (G.cfg.camH || 0), camZ);
      camera.fov = 62 + c.v * .07 + (G.boost ? 4 : 0) + fovAdd;
      camera.lookAt(c.x + hx * 8, 1.0 + (c.pit ? cy : hS(c.s + 8)), c.y + hz * 8);
    }
    if (G.dbgCam) { const d = G.dbgCam; camera.position.set(...d.p); camera.lookAt(...d.t); if (d.roll) camera.rotateZ(d.roll * Math.PI / 180); camera.fov = d.fov || 50; car.visible = true; V.cockpit.visible = false; } // (tests and screenshots)
    camera.updateProjectionMatrix();
    if (G.wx) wxVisual(V, G);
    if (V.rain && V.rain.visible) {
      if (Yf) V.rain.position.y = Yf(camera.position.x, camera.position.z);
      const p = V.rain.geometry.attributes.position, a = p.array, ox = camera.position.x, oz = camera.position.z;
      for (let i = 0; i < a.length; i += 6) { a[i + 1] -= .9; a[i + 4] -= .9; if (a[i + 1] < 0 || Math.abs(a[i] - ox) > 40 || Math.abs(a[i + 2] - oz) > 40) { const x = ox + (Math.random() - .5) * 80, y = 20 + Math.random() * 12, z = oz + (Math.random() - .5) * 80; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = x + .05; a[i + 4] = y + .7; a[i + 5] = z; } }
      p.needsUpdate = true;
    }
    if (V.P) { V.extra(V, G); if (!V.noRender) V.P.render(scene, camera, W, H); } else renderer.render(scene, camera);
    // a picture of this exact frame, asked for by a bug report (the canvas is only readable straight after drawing)
    if (G.grabCb) { const cb = G.grabCb; G.grabCb = null; let u = ""; try { const cv = document.getElementById("drv3") || renderer.domElement, k = Math.min(1, 960 / cv.width), t = document.createElement("canvas"); t.width = cv.width * k | 0; t.height = cv.height * k | 0; t.getContext("2d").drawImage(cv, 0, 0, t.width, t.height); u = t.toDataURL("image/jpeg", .72); } catch (e) { } cb(u); }
  }

  // ---------- Ultra graphics: physically based track, sky, sun shadows, detailed cars, particles ----------
  function fenceGeo(tr, off, y0, y1, keep) {
    const g = wallGeo(tr, off, y1 - y0, keep); g.translate(0, y0, 0);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.6, uv.getY(i) * (y1 - y0) / 1.2);
    return g;
  }
  function build3DReal(G, canvas) {
    const RR = GP.Real, P = RR.renderer(canvas, { bloom: G.wet ? .12 : .2, threshold: .9, vignette: .3 });
    if (!P) return null;
    const tr = G.tr, scene = new THREE.Scene(), std = o => new THREE.MeshStandardMaterial(o);
    RIB_E = elevOf(tr);
    const night = G.tod === "night", dusk = G.tod === "sunset", ENVP = GP.Env ? GP.Env.get(tr.id) : {};
    const sky = RR.sky(scene, P.renderer, { wet: G.wet, night, elev: dusk ? 4 : G.wet ? 30 : 42, azim: dusk ? 250 : 140, radius: 2400 });
    scene.fog = new THREE.Fog(night ? 0x0a0f1c : dusk ? 0xd9a77e : G.wet ? 0x8d99a6 : 0x9dbbd8, G.wet ? 90 : night ? 600 : 1100, G.wet ? 700 : night ? 2600 : 3400);
    const hemi = new THREE.HemisphereLight(night ? 0xd6dcff : dusk ? 0xffd2a8 : 0xdfefff, night ? 0x4a4a52 : 0x4a6b3a, night ? 1.45 : G.wet ? .9 : .45); scene.add(hemi);
    // at night the "sun" is the floodlighting: high overhead, bright, warm white
    const sun = RR.sunLight(scene, night ? new THREE.Vector3(.25, 1, .2).normalize() : sky.sun, { intensity: night ? 3.3 : dusk ? 2.1 : G.wet ? .7 : 2.8, color: night ? 0xfff1dc : dusk ? 0xffb27a : undefined, size: 34, map: RR.mode() === "high" ? 1024 : 2048 });
    if (night) P.renderer.toneMappingExposure = 1.18; // floodlit: bright and even, like the real night races
    const [x0, y0, x1, y1] = tr.box, cx = (x0 + x1) / 2, cz = (y0 + y1) / 2, size = Math.max(x1 - x0, y1 - y0) + 2400;
    // grass everywhere, with fine texture
    const gr = RR.grass(), grassM = std({ map: gr.map.clone(), normalMap: gr.normal.clone(), roughness: 1, color: G.wet ? 0xa2b098 : 0xbccaa4 });
    grassM.map.needsUpdate = grassM.normalMap.needsUpdate = true; grassM.map.repeat.set(size / 9, size / 9); grassM.normalMap.repeat.set(size / 9, size / 9);
    grassM.color.setHex(G.wet ? 0x8a9482 : 0x9fa587);
    grassM.onBeforeCompile = sh => {
      sh.vertexShader = "varying vec3 vWP;\n" + sh.vertexShader.replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.)).xyz;");
      sh.fragmentShader = "varying vec3 vWP;\nfloat hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hsh(i), hsh(i + vec2(1., 0.)), f.x), mix(hsh(i + vec2(0., 1.)), hsh(i + vec2(1., 1.)), f.x), f.y); }\n" + sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
        float m1 = vn(vWP.xz / 23.), m2 = vn(vWP.xz / 140. + 7.), m3 = vn(vWP.xz / 5.5 + 3.);
        diffuseColor.rgb *= .78 + m1 * .22 + m2 * .18 + m3 * .07;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 1.08, .78), smoothstep(.62, .9, m2) * .55);`);
    }; grassM.customProgramCacheKey = () => "grass-macro";
    const gseg = RIB_E ? Math.min(460, Math.ceil(size / 11)) : 1, ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size, gseg, gseg), grassM); ground.rotation.x = -Math.PI / 2; ground.position.set(cx, -.06, cz); ground.receiveShadow = true; scene.add(ground);
    const corner = i => G.prof.v[i] < G.m.vmax * .8, near = (i, r) => { for (let k = -r; k <= r; k++) if (corner((i + k + tr.n) % tr.n)) return true; return false; };
    // gravel traps at the corners, asphalt run-off strip along the edges
    const gv = RR.gravel(), gravM = std({ map: gv.map, normalMap: gv.normal, roughness: 1, side: THREE.DoubleSide }); gravM.map.repeat.set(1.5, 1);
    if (ENVP.stripes) { // Paul Ricard's blue and red striped run-off
      const c = document.createElement("canvas"); c.width = 64; c.height = 64; const x = c.getContext("2d"); x.fillStyle = "#1d4ed8"; x.fillRect(0, 0, 64, 64); x.fillStyle = "#dc2626"; for (let k = -64; k < 128; k += 32) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + 16, 0); x.lineTo(k + 16 - 64, 64); x.lineTo(k - 64, 64); x.fill(); }
      const st = new THREE.CanvasTexture(c); st.wrapS = st.wrapT = THREE.RepeatWrapping; st.colorSpace = THREE.SRGBColorSpace; st.repeat.set(4, 1); gravM.map = st; gravM.normalMap = null; gravM.roughness = .7;
    }
    // bridges: the stretch of the top road that passes over the bottom one gets a concrete deck instead of grass and gravel
    const BR = new Set(), WOb = G.wallOff + HW;
    if (RIB_E && RIB_E.X) RIB_E.X.forEach(x => { const P = tr.pts, n = tr.n, lo = x.lo;
      for (let o = -90; o <= 90; o++) { const k = (x.up + o + n) % n; let md = 1e9;
        for (let q = -90; q <= 90; q++) { const j = (lo + q + n) % n, j2 = (j + 1) % n, a = P[j], b = P[j2], ex = b[0] - a[0], ez = b[1] - a[1], L2 = ex * ex + ez * ez || 1, t = U.clamp(((P[k][0] - a[0]) * ex + (P[k][1] - a[1]) * ez) / L2, 0, 1); md = Math.min(md, Math.hypot(a[0] + ex * t - P[k][0], a[1] + ez * t - P[k][1])); }
        if (md < WOb + 7) BR.add(k); } });
    const notBR = f => i => !BR.has(i) && (!f || f(i));
    if (BR.size) {
      const deckM = std({ map: RR.concrete().map, roughness: .85, color: 0xb9bcc0, side: THREE.DoubleSide }), keepB = i => BR.has(i);
      scene.add(new THREE.Mesh(ribbon(tr, -WOb - .4, WOb + .4, -.01, 8, keepB), deckM));                 // deck top, wall to wall
      scene.add(new THREE.Mesh(ribbon(tr, -WOb - .4, WOb + .4, -1.9, 8, keepB), deckM));                 // underside
      [WOb + .4, -WOb - .4].forEach(o => { const g = wallGeo(tr, o, 1.6, keepB); g.translate(0, -1.6, 0); const m = new THREE.Mesh(g, deckM); m.castShadow = m.receiveShadow = true; scene.add(m); });
    }
    if (!G.street) { scene.add(new THREE.Mesh(ribbon(tr, HW + 2.2, HW + 11.5, .005, 6, notBR(i => ENVP.stripes || near(i, 7))), gravM)); scene.add(new THREE.Mesh(ribbon(tr, -HW - 2.2, -HW - 11.5, .005, 6, notBR(i => (ENVP.stripes || near(i, 7)) && !inPitGap(tr, tr.cum[i]))), gravM)); }
    // mowing stripes on the grass inside the barriers
    if (!G.street && !(ENVP.ground === "desert" || ENVP.ground === "sand")) { const stT = tex(64, 8, (c, w, h) => { for (let k = 0; k < 4; k++) { c.fillStyle = k % 2 ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.08)"; c.fillRect(k * 16, 0, 16, h); } }); stT.magFilter = THREE.LinearFilter; stT.repeat.set(1, 1);
      const stM = new THREE.MeshBasicMaterial({ map: stT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
      [[HW + 2.2, G.wallOff + HW - .3], [-HW - 2.2, -(G.wallOff + HW - .3)]].forEach(([a, b], k) => scene.add(new THREE.Mesh(ribbon(tr, a, b, -.03, 60, notBR(i => !near(i, 7) && (k === 0 || !inPitGap(tr, tr.cum[i])))), stM))); }
    const as = RR.asphalt();
    const road = std({ map: as.map, normalMap: as.normal, roughnessMap: as.rough, roughness: G.wet ? .1 : 1, metalness: 0, envMapIntensity: G.wet ? 1.6 : .18, color: G.wet ? 0x8a8f99 : 0xffffff, side: THREE.DoubleSide });
    // under floodlights the asphalt reads as a lit grey with a faint sheen, not near-black
    if (night) { road.color.setRGB(G.wet ? 1 : 1.6, G.wet ? 1.04 : 1.6, G.wet ? 1.12 : 1.66); road.envMapIntensity = G.wet ? 1.8 : .5; }
    road.normalScale.setScalar(G.wet ? .6 : .42); // a fine, even surface: a strong normal map made the tarmac look like gravel in low sun
    road.normalScale.set(G.wet ? .6 : .3, G.wet ? .6 : .3); road.map.repeat.set(3, 1); road.normalMap.repeat.set(3, 1); road.roughnessMap.repeat.set(3, 1);
    const roadMesh = new THREE.Mesh(ribbon(tr, -HW - 2.2, HW + 2.2, .02, 5), road); roadMesh.receiveShadow = true; scene.add(roadMesh);
    // the racing line goes darker with rubber
    const rubM = new THREE.MeshStandardMaterial({ color: 0x050505, transparent: true, opacity: G.wet ? .1 : .28, roughness: .55, depthWrite: false, side: THREE.DoubleSide });
    scene.add(new THREE.Mesh(ribbon(tr, -1.4, 1.4, .023, 10), rubM));
    const lineM = std({ color: 0xf4f4f2, roughness: .55, side: THREE.DoubleSide });
    [[HW - .45, HW - .1], [-HW + .45, -HW + .1]].forEach(([a, b]) => { const m = new THREE.Mesh(ribbon(tr, a, b, .026, 10), lineM); m.receiveShadow = true; scene.add(m); });
    const kerbT = tex(8, 32, (c, w, h) => { c.fillStyle = "#d8222f"; c.fillRect(0, 0, w, h); c.fillStyle = "#f4f4f2"; c.fillRect(0, h / 2, w, h / 2); }); kerbT.colorSpace = THREE.SRGBColorSpace;
    const kerbM = std({ map: kerbT, roughness: .45, side: THREE.DoubleSide });
    [[HW, HW + 1.5], [-HW, -HW - 1.5]].forEach(([a, b]) => { const g = ribbon(tr, a, b, .06, 3, i => near(i, 2)); const pz = g.attributes.position; for (let i = 0; i < pz.count; i++) if (i % 2 === 1) pz.setY(i, pz.getY(i) - .045); g.computeVertexNormals(); const m = new THREE.Mesh(g, kerbM); m.receiveShadow = true; scene.add(m); });
    // racing line assist (same colours as Classic), Straight Line Mode zones
    const { rl, cols } = makeLine(tr, .3, .78, false); scene.add(rl);
    const zoneM = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, toneMapped: false });
    scene.add(new THREE.Mesh(ribbon(tr, HW + .1, HW + .35, .03, 10, i => tr.zones[i] && !near(i, 2)), zoneM), new THREE.Mesh(ribbon(tr, -HW - .1, -HW - .35, .03, 10, i => tr.zones[i] && !near(i, 2)), zoneM));
    // concrete walls with a catch fence on top; tyre walls at the big braking zones
    const cc = RR.concrete(), adT = (() => { const names = [["VELOCE", "#e10600", "#fff"], ["NOVA FUEL", "#111827", "#facc15"], ["ORBIT", "#f1f5f9", "#1d4ed8"], ["APEX TYRES", "#facc15", "#111"], ["ZEPHYR", "#0f766e", "#fff"], ["KINETIC", "#1e1b4b", "#a5b4fc"], ["CORSARO", "#f1f5f9", "#e10600"], ["HALCYON", "#7c2d12", "#fed7aa"]];
        const c = document.createElement("canvas"); c.width = 2048; c.height = 64; const x = c.getContext("2d"); names.forEach(([n, bg, fg], i) => { x.fillStyle = bg; x.fillRect(i * 256, 0, 256, 64); x.fillStyle = fg; x.font = "900 italic 34px -apple-system,Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(n, i * 256 + 128, 34); x.fillStyle = "rgba(0,0,0,.25)"; x.fillRect(i * 256 + 254, 0, 2, 64); });
        const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(1 / 12, 1); return t; })();
    const conM = std({ map: adT, roughness: .55, side: THREE.DoubleSide, envMapIntensity: .4 }); cc.map.repeat.set(1, 1);
    const fenceM = std({ map: RR.fence(), transparent: true, alphaTest: .35, side: THREE.DoubleSide, roughness: .5, metalness: .6, color: 0xc0c6cc });
    const WO = G.wallOff + HW, pitSec = i => pitSpOf(tr, tr.cum[i]) != null, onRoad = roadHash(tr);
    const clearOf = (o, keep) => i => { const q = tr.pts[i], a = tr.pts[(i - 1 + tr.n) % tr.n], b = tr.pts[(i + 1) % tr.n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, x = q[0] - dy / L * o, z = q[1] + dx / L * o;
      return onRoad(x, z, HW + .6, RIB_E ? RIB_E.h[i] : null) ? false : (!keep || keep(i)); };
    [[WO, null], [-WO, G.street ? i => !pitSec(i) : i => !inPitGap(tr, tr.cum[i])]].concat(G.street ? [[-HW - 13, i => pitSec(i) && !inPitGap(tr, tr.cum[i])]] : []).forEach(([o, keep0]) => { const keep = clearOf(o, keep0); const w = new THREE.Mesh(wallGeo(tr, o, 1.05, keep), conM); w.castShadow = w.receiveShadow = true; scene.add(w); scene.add(new THREE.Mesh(fenceGeo(tr, o, 1.05, 4.2, keep), fenceM)); });
    const pit0 = scene.children.length; // everything from here to the marshal posts is the pit lane and start area
    // the pit lane: fast lane, working lane with each team's painted box, pit-wall stands with the team names
    const pitM = std({ map: as.map, normalMap: as.normal, roughness: .8, color: 0xb8bcc4, side: THREE.DoubleSide }); const pl = new THREE.Mesh(pitLaneGeo(tr, -3.2, 3.2, .018), pitM); pl.receiveShadow = true; pl.name = "pitlane"; scene.add(pl);
    scene.add(new THREE.Mesh(pitLaneGeo(tr, 2.95, 3.2, .022), lineM));
    // ---- the way in and out of the pits, made obvious: yellow edge lines, hatched no-go area, bollards,
    // impact barriers on the pit-wall ends, PIT IN / PIT EXIT boards, the exit light, speed-limit lines ----
    {
      const pathLat = sp => pitLat(sp, 0, PIT_EXIT_LAT);
      const band = (latA, latB, y, sp0, sp1, step, m) => { const pos = [], uv = [], idx = []; let n = 0;
        for (let sp = sp0; sp <= sp1 + 1e-6; sp += step) { const p = at(tr, pitS(tr, sp) / tr.len), nx = -Math.sin(p.ang), nz = Math.cos(p.ang), A = latA(sp), B = latB(sp), yy = y + (RIB_E ? hAt(tr, pitS(tr, sp)) : 0);
          pos.push(p.x + nx * A, yy, p.y + nz * A, p.x + nx * B, yy, p.y + nz * B); uv.push(0, sp / 4, (B - A) / 4, sp / 4); if (n) { const o = (n - 1) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } n++; }
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); elevG(g); const me = new THREE.Mesh(g, m); me.receiveShadow = true; scene.add(me); return me; };
      const yel = std({ color: 0xffd400, roughness: .5, side: THREE.DoubleSide, emissive: 0x332a00 });
      const ends = [[0, PIT.ramp + 30], [PIT_L - PIT.ramp - 30, PIT_L]];
      ends.forEach(([a, b]) => { band(sp => pathLat(sp) + 3.05, sp => pathLat(sp) + 3.45, .032, a, b, 1.5, yel); band(sp => pathLat(sp) - 3.45, sp => pathLat(sp) - 3.05, .032, a, b, 1.5, yel); });
      // hatched white chevrons between the track and the pit road where they split and join
      const hc = document.createElement("canvas"); hc.width = hc.height = 64; const hx = hc.getContext("2d"); hx.strokeStyle = "#f4f4f2"; hx.lineWidth = 9; for (let k = -64; k < 128; k += 22) { hx.beginPath(); hx.moveTo(k, 0); hx.lineTo(k + 64, 64); hx.stroke(); }
      const ht = new THREE.CanvasTexture(hc); ht.wrapS = ht.wrapT = THREE.RepeatWrapping; ht.colorSpace = THREE.SRGBColorSpace;
      const hm = std({ map: ht, transparent: true, depthWrite: false, roughness: .6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
      const gore = (a, b) => band(sp => Math.min(-HW - .2, pathLat(sp) + 3.45), sp => -HW - .2, .03, a, b, 1.5, hm);
      gore(8, PIT.ramp + 12); gore(PIT_L - PIT.ramp - 12, PIT_L - 6);
      // bollards along the split, red and white
      const bol = new THREE.CylinderGeometry(.12, .14, 1, 8); bol.translate(0, .5, 0);
      const bc = document.createElement("canvas"); bc.width = 8; bc.height = 32; const bx = bc.getContext("2d"); for (let k = 0; k < 4; k++) { bx.fillStyle = k % 2 ? "#f4f4f2" : "#e11d2e"; bx.fillRect(0, k * 8, 8, 8); }
      const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace; const bm = std({ map: bt, roughness: .5, emissive: 0x220000 });
      const bp = []; ends.forEach(([a, b]) => { for (let sp = a + 10; sp < b - 6; sp += 6) { const L = pathLat(sp) + 3.75; if (L < -HW - .8) bp.push([sp, L]); } });
      const B = new THREE.InstancedMesh(bol, bm, bp.length), M = new THREE.Matrix4(); bp.forEach(([sp, L], i) => { const p = at(tr, pitS(tr, sp) / tr.len); M.makeTranslation(p.x - Math.sin(p.ang) * L, 0, p.y + Math.cos(p.ang) * L); B.setMatrixAt(i, M); }); B.castShadow = true; scene.add(B);
      // red-and-white impact barriers on the ends of the pit wall
      const sc = document.createElement("canvas"); sc.width = 64; sc.height = 16; const sx = sc.getContext("2d"); for (let k = 0; k < 8; k++) { sx.fillStyle = k % 2 ? "#f4f4f2" : "#e11d2e"; sx.fillRect(k * 8, 0, 8, 16); }
      const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace;
      [PIT.ramp + 15, PIT_L - PIT.ramp - 15].forEach(sp => { const p = at(tr, pitS(tr, sp) / tr.len), lat = -(HW + 13), blk = new THREE.Mesh(new THREE.BoxGeometry(4, 1.3, 1.6), std({ map: st, roughness: .5 })); blk.position.set(p.x - Math.sin(p.ang) * lat, .65, p.y + Math.cos(p.ang) * lat); blk.rotation.y = -p.ang; blk.castShadow = true; scene.add(blk); });
      // boards: PIT IN before the entry, PIT EXIT at the exit (with the exit light), speed-limit boards
      const board = (sp, lat, txt, bg, fg, h, w) => { const p = at(tr, pitS(tr, sp) / tr.len), g2 = new THREE.Group(); g2.position.set(p.x - Math.sin(p.ang) * lat, 0, p.y + Math.cos(p.ang) * lat); g2.rotation.y = -p.ang - Math.PI / 2; scene.add(g2);
        const c = document.createElement("canvas"); c.width = 512; c.height = 160; const x = c.getContext("2d"); x.fillStyle = bg; x.fillRect(0, 0, 512, 160); x.strokeStyle = fg; x.lineWidth = 10; x.strokeRect(8, 8, 496, 144); x.fillStyle = fg; x.font = "900 92px -apple-system,Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(txt, 256, 86);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const pl = new THREE.Mesh(new THREE.PlaneGeometry(w || 4, (w || 4) * .3125), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .35, side: THREE.DoubleSide })); pl.position.y = h || 3; g2.add(pl);
        [-1, 1].forEach(k => { const po = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, h || 3, 6), std({ color: 0x6b7280, metalness: .6 })); po.position.set(k * (w || 4) * .42, (h || 3) / 2 - .4, -.05); g2.add(po); }); return g2; };
      const side = PIT.lat < 0 ? "◀" : "▶";
      board(-180, -(HW + 3.5), `${side} PIT`, "#0b3fb8", "#ffffff", 3.2, 4.6); board(-90, -(HW + 3.5), `${side} PIT IN`, "#0b3fb8", "#ffffff", 3.2, 4.6);
      board(PIT_LINE - 25, pathLat(PIT_LINE - 25) - 4.6, "80 km/h", "#ffffff", "#c81e1e", 2.6, 3);
      const ex = board(PIT_L - PIT.ramp - 25, pathLat(PIT_L - PIT.ramp - 25) - 4.6, "PIT EXIT", "#111827", "#22c55e", 3, 4);
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(.22, 20), new THREE.MeshStandardMaterial({ color: 0x0a3, emissive: 0x22ff66, emissiveIntensity: 4, side: THREE.DoubleSide })); lamp.position.set(0, 4.15, .02); ex.add(lamp);
      // speed-limit lines across the pit road, with 80 painted before them
      [PIT_LINE, PIT_OUT].forEach(sp => band(sp2 => pathLat(sp2) - 3.2, sp2 => pathLat(sp2) + 3.2, .034, sp - .5, sp + .5, .5, std({ color: 0xf4f4f2, roughness: .5, side: THREE.DoubleSide })));
      { const c = document.createElement("canvas"); c.width = 256; c.height = 128; const x = c.getContext("2d"); x.fillStyle = "#f4f4f2"; x.font = "900 110px -apple-system,Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("80", 128, 68);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sp = PIT_LINE - 9, p = at(tr, pitS(tr, sp) / tr.len), L = pathLat(sp);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.25), std({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })); m.rotation.set(-Math.PI / 2, 0, -p.ang - Math.PI / 2); m.position.set(p.x - Math.sin(p.ang) * L, .035, p.y + Math.cos(p.ang) * L); scene.add(m); }
    }
    const look = G.opts.look || {}, autoAcc = c => GP.Real.lum(c) > .55 ? "#16181d" : "#f2f4f8";
    const boxTeam = {}; boxTeam[G.car.boxI] = { col: look.col || G.col, acc: look.accent || autoAcc(look.col || G.col), name: look.name || "" };
    (G.opts.grid || []).forEach(g => { if (g.mine || boxTeam[g.ti || 0]) return; const L = g.look || {}; boxTeam[g.ti || 0] = { col: L.col || g.col, acc: L.accent || autoAcc(L.col || g.col), name: L.name || "" }; });
    const postG = new THREE.CylinderGeometry(.06, .06, 4.2, 6); postG.translate(0, 2.1, 0);
    const posts = new THREE.InstancedMesh(postG, std({ color: 0x9aa3ad, metalness: .7, roughness: .4 }), Math.ceil(tr.len / 7) * 2), M4 = new THREE.Matrix4(); let pi = 0;
    const idxOf = d => { let lo = 0, hi = tr.n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr.cum[m] <= d) lo = m; else hi = m; } return lo; };
    for (let d = 0; d < tr.len && pi < posts.count - 1; d += 7) { if (BR.has(idxOf(d))) continue; const p = at(tr, d / tr.len); [WO, -(G.street && pitSpOf(tr, d) == null ? WO : HW + 13)].forEach(o => { if (o < 0 && inPitGap(tr, d)) return; M4.makeTranslation(p.x - Math.sin(p.ang) * o, 0, p.y + Math.cos(p.ang) * o); posts.setMatrixAt(pi++, M4); }); }
    posts.count = pi; scene.add(posts);
    const tyreG = new THREE.TorusGeometry(.33, .17, 6, 12); tyreG.rotateX(Math.PI / 2);
    const tyreWall = new THREE.InstancedMesh(tyreG, std({ color: 0x151515, roughness: .9 }), 1600); let ti = 0;
    const beltM = std({ color: 0x1d4ed8, roughness: .6 }), belts = [];
    for (let i = 0; i < tr.n && ti < 1500; i += 2) {
      if (!(G.prof.v[(i + 8) % tr.n] < G.prof.v[i] - 16)) continue;
      for (let k = 0; k < 14 && ti < 1500; k++) { const j = (i + k) % tr.n, p = tr.pts[j], q = tr.pts[(j + 1) % tr.n], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / L, nz = (q[0] - p[0]) / L;
        if (G.street) { i += 30; continue; } // (street circuits: no tyre walls behind the barriers)
        [1, -1].forEach(sd => { const o = (HW + 12.4) * sd; for (let r = 0; r < 4; r++) { M4.makeTranslation(p[0] + nx * o, .17 + r * .3, p[1] + nz * o); tyreWall.setMatrixAt(ti++, M4); } }); }
      i += 30;
    }
    tyreWall.count = ti; tyreWall.castShadow = true; scene.add(tyreWall);
    // start line, gantry with start lights, pit building, grandstands with fans
    const s0 = at(tr, 0), nx = -Math.sin(s0.ang), nz = Math.cos(s0.ang);
    const chk = tex(16, 4, (c, w, h) => { for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { c.fillStyle = (x + y) % 2 ? "#111" : "#f4f4f2"; c.fillRect(x, y, 1, 1); } }); chk.colorSpace = THREE.SRGBColorSpace;
    const sl = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, 1.4), std({ map: chk, roughness: .6 })); sl.rotation.x = -Math.PI / 2; sl.rotation.z = -s0.ang + Math.PI / 2; sl.position.set(s0.x, .03, s0.y); sl.receiveShadow = true; scene.add(sl);
    const steel = std({ color: 0x2f3540, metalness: .7, roughness: .35 }), white = std({ color: 0xf1f3f5, roughness: .5 });
    [HW + 2.5, -HW - 2.5].forEach(o => { const p = new THREE.Mesh(new THREE.BoxGeometry(.5, 8.5, .5), steel); p.position.set(s0.x + nx * o, 4.25, s0.y + nz * o); p.castShadow = true; scene.add(p); });
    const gantry = new THREE.Group(); gantry.position.set(s0.x, 8, s0.y); gantry.rotation.y = -s0.ang; scene.add(gantry);
    const gb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, HW * 2 + 6), steel); gb.castShadow = true; gantry.add(gb);
    // the start lights: five columns, each with two red lamps, a green and a blue, in black housings with hoods
    const lamps = [], housingM = std({ color: 0x0b0c0e, roughness: .55, metalness: .3 }), LC = { r: 0xff1a12, g: 0x18e05a, b: 0x2f6bff };
    const lampGeo = new THREE.CircleGeometry(.19, 20), visorGeo = new THREE.BoxGeometry(.24, .04, .46);
    for (let k = 0; k < 5; k++) {
      const col = new THREE.Group(); col.position.set(-.62, -.35, (k - 2) * .72); gantry.add(col);
      const hs = new THREE.Mesh(new THREE.BoxGeometry(.16, 2.15, .6), housingM); hs.position.set(.04, -.25, 0); col.add(hs);
      ["r", "r", "g", "b"].forEach((c, row) => { const y = .55 - row * .5, m = new THREE.MeshStandardMaterial({ color: 0x0d0d0f, emissive: LC[c], emissiveIntensity: 0, roughness: .3 });
        const l = new THREE.Mesh(lampGeo.clone(), m); l.position.set(-.05, y, 0); l.rotation.y = -Math.PI / 2; col.add(l);
        const vz = new THREE.Mesh(visorGeo.clone(), housingM); vz.position.set(-.16, y + .23, 0); col.add(vz);
        lamps.push({ k, c, m }); });
    }
    // repeater boards beside the grid, so the back of the field can see the lights too
    const nGrid = G.ai.length + 1 + (G.p2 ? 1 : 0), backS = -(nGrid * 8 + 12);
    [backS * .38, backS * .76].forEach(sR => { const p = at(tr, ((sR % tr.len) + tr.len) % tr.len / tr.len), o = -(HW + 1.6), px = p.x - Math.sin(p.ang) * o, pz = p.y + Math.cos(p.ang) * o;
      const pole = new THREE.Mesh(new THREE.BoxGeometry(.18, 3.2, .18), steel); pole.position.set(px, 1.6, pz); scene.add(pole);
      const bd = new THREE.Group(); bd.position.set(px, 3.4, pz); bd.rotation.y = -p.ang; scene.add(bd);
      const bx = new THREE.Mesh(new THREE.BoxGeometry(.2, .55, 2.3), housingM); bd.add(bx);
      for (let k = 0; k < 5; k++) { const m = new THREE.MeshStandardMaterial({ color: 0x0d0d0f, emissive: LC.r, emissiveIntensity: 0, roughness: .3 }); const l = new THREE.Mesh(new THREE.CircleGeometry(.16, 16), m); l.position.set(-.11, 0, (k - 2) * .42); l.rotation.y = -Math.PI / 2; bd.add(l); lamps.push({ k, c: "rep", m }); } });
    // painted grid boxes, and your own box picked out in your team colour for the formation lap
    const paint = std({ color: 0xe9e9e4, roughness: .8 }), slotG = new THREE.Group(); scene.add(slotG);
    const gridLine = (sG, lane, w, d, mat, grp) => { const p = at(tr, ((sG % tr.len) + tr.len) % tr.len / tr.len), m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.rotation.z = -p.ang + Math.PI / 2; m.position.set(p.x - Math.sin(p.ang) * lane, .028, p.y + Math.cos(p.ang) * lane); m.receiveShadow = true; grp.add(m); return m; };
    for (let i = 0; i < nGrid; i++) { const sG = -(i * 8 + 12), ln = i % 2 ? -2.4 : 2.4; gridLine(sG + 3.05, ln, 2.3, .16, paint, scene); gridLine(sG + 2.25, ln + 1.15, .12, 1.6, paint, scene); gridLine(sG + 2.25, ln - 1.15, .12, 1.6, paint, scene); }
    slotG.visible = false;
    // pit building: a garage behind every box. Team garages are lit, with the name on the fascia and the back wall,
    // tyre racks in blankets, and a few mechanics; the box in front is painted, and the team has a stand on the pit wall.
    const pitG = new THREE.Group(); scene.add(pitG);
    const glassM = new THREE.MeshPhysicalMaterial({ color: 0x1e3a5f, metalness: .6, roughness: .08, clearcoat: 1 }), partM = std({ color: 0x2a2e35, roughness: .6, metalness: .3 }), floorM = std({ color: 0x59606b, roughness: .28, metalness: .1 });
    const lightM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.2 }), deskM = std({ color: 0x15171b, roughness: .5 }), screenM = new THREE.MeshBasicMaterial({ color: 0x2b6cb0, toneMapped: false });
    const GW0 = 13.6, GD = 14, GO = PIT.lat + GAR_FRONT - GD / 2;
    // working lane, then concrete under the garages
    { const wk = new THREE.Mesh(pitLaneGeo(tr, GAR_FRONT, -3.2, .016, PIT.ramp + 4, PIT_L - PIT.ramp), std({ map: as.map, roughness: .85, color: 0x8e939b })); wk.receiveShadow = true; scene.add(wk);
      const ap = new THREE.Mesh(pitLaneGeo(tr, GAR_FRONT - GD - 1, GAR_FRONT, .017, PIT.ramp + 4, PIT_L - PIT.ramp), std({ map: RR.concrete().map, color: 0x9ca3af, roughness: .85 })); ap.receiveShadow = true; scene.add(ap);
      scene.add(new THREE.Mesh(pitLaneGeo(tr, -3.32, -3.12, .024), lineM)); }
    const txtTex = (w, h, paint) => { const c = document.createElement("canvas"); c.width = w; c.height = h; paint(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    const fitText = (c, t, w, fs, font) => { c.font = `${font || "900 italic"} ${fs}px -apple-system,"Helvetica Neue",Arial`; while (c.measureText(t).width > w && fs > 10) { fs -= 2; c.font = `${font || "900 italic"} ${fs}px -apple-system,"Helvetica Neue",Arial`; } };
    const tyreStack = X_merge([0, 1, 2, 3].map(k => { const g2 = new THREE.CylinderGeometry(.38, .38, .36, 16); g2.translate(0, .2 + k * .38, 0); return g2; }));
    const garCrew = [];
    for (let i = -8; i <= 20; i++) {
      const sp = BOX0 + i * BOX_GAP; if (sp < PIT.ramp + 10 || sp > PIT_L - PIT.ramp - 6) continue;
      // as wide as the box spacing, and narrower where the pit straight bends (so neighbours never overlap)
      const gEnd = d => { const q = at(tr, pitS(tr, sp + d) / tr.len); return [q.x - Math.sin(q.ang) * (GO - GD / 2), q.y + Math.cos(q.ang) * (GO - GD / 2)]; }, e0 = gEnd(-BOX_GAP / 2), e1 = gEnd(BOX_GAP / 2);
      const GW = Math.min(GW0 * BOX_GAP / 14, Math.hypot(e1[0] - e0[0], e1[1] - e0[1]) - .3); if (GW < 4) continue;
      const p = at(tr, pitS(tr, sp) / tr.len), nx = -Math.sin(p.ang), nz = Math.cos(p.ang), x = p.x + nx * GO, z = p.y + nz * GO, T = boxTeam[i];
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = -p.ang; pitG.add(g);
      // local frame: +x along the track, +z towards the pit lane (the garage is open on that side)
      const box = (w, h, d, px, py, pz, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(px, py, pz); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
      box(.4, 4.8, GD, -GW / 2 + .2, 2.4, 0, partM); box(.4, 4.8, GD, GW / 2 - .2, 2.4, 0, partM);
      box(GW, .06, GD, 0, .03, 0, floorM); box(GW, .3, GD, 0, 4.95, 0, partM);
      const tc = T ? T.col : "#cfd4da";
      box(.42, 4.8, .3, -GW / 2 + .2, 2.4, GD / 2 - .15, std({ color: tc, roughness: .45 })); box(.42, 4.8, .3, GW / 2 - .2, 2.4, GD / 2 - .15, std({ color: tc, roughness: .45 }));
      const strip = new THREE.Mesh(new THREE.BoxGeometry(GW - 1.4, .06, .3), lightM); strip.position.set(0, 4.78, 1); g.add(strip);
      // fascia above the opening, then the glass offices and the roof
      const fas = new THREE.Mesh(new THREE.BoxGeometry(GW, 1.2, .35), T ? std({ map: txtTex(1024, 96, (c, w, h) => { c.fillStyle = T.col; c.fillRect(0, 0, w, h); c.fillStyle = "rgba(0,0,0,.18)"; c.fillRect(0, h - 10, w, 10); fitText(c, T.name.toUpperCase(), w - 80, 64); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = GP.Real.lum(T.col) > .55 ? "#111" : "#fff"; c.fillText(T.name.toUpperCase(), w / 2, h / 2 + 2); }), roughness: .5 }) : std({ color: 0xe8eaed, roughness: .5 }));
      fas.position.set(0, 5.6, GD / 2 - .1); g.add(fas);
      box(GW, 2.4, GD - 1, 0, 7.4, -.5, glassM); box(GW + .2, .3, GD + .4, 0, 8.75, 0, std({ color: 0xeef0f2, roughness: .5 }));
      if (!T) { box(GW - .8, 4.4, .2, 0, 2.4, GD / 2 - .6, std({ color: 0x8a919b, roughness: .7, metalness: .3 })); continue; } // shutter down: an empty garage
      // back wall: the team name, big and lit
      const bw = new THREE.Mesh(new THREE.PlaneGeometry(GW - .8, 4.4), new THREE.MeshStandardMaterial({ map: txtTex(1024, 340, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, T.col); gr.addColorStop(1, "#0d0f13"); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = "rgba(255,255,255,.06)"; for (let k = 0; k < 14; k++) c.fillRect(k * 80 - 40, 0, 26, h); fitText(c, T.name.toUpperCase(), w - 120, 120); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#fff"; c.fillText(T.name.toUpperCase(), w / 2, h * .46); }), emissive: 0xffffff, emissiveIntensity: .18, roughness: .6 }));
      bw.material.emissiveMap = bw.material.map; bw.position.set(0, 2.3, -GD / 2 + .3); g.add(bw);
      // tyre racks in team-colour blankets, a toolbox, a spare nose on a trolley
      const blM = std({ color: T.col, roughness: .95 });
      [[-5.5, -4.5], [-5.5, -3.6], [-5.5, -2.7], [5.5, -4.5], [5.5, -3.6], [5.5, -2.7]].forEach(([px, pz]) => { const t2 = new THREE.Mesh(tyreStack, blM); t2.position.set(px, 0, pz); t2.castShadow = true; g.add(t2); });
      box(1.6, 1.1, .7, -4.8, .55, -6.2, std({ color: 0xb91c1c, roughness: .4, metalness: .4 })); box(1.6, .9, .7, 4.8, .45, -6.2, deskM);
      // a few of the team inside, at work
      if (RR.mode() === "ultra") [[-2.2, -3.2, "stand"], [2.6, -4.6, "squat"], [.4, -5.8, "stand"]].forEach(([px, pz, pose]) => { const m = RR.crewman(T.col, T.acc); m.idle = pose; m.root.position.set(px, 0, pz); m.root.rotation.y = Math.random() * 6; m.root.traverse(o => o.castShadow = false); m.root.userData.rigid = 1; g.add(m.root); garCrew.push(m); });
      // the box painted in the working lane, and the team name on the ground in front of the garage
      const bf = boxFrame(tr, i), bp = bf.w(0, 0), mk = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.2), new THREE.MeshStandardMaterial({ map: txtTex(512, 240, (c, w, h) => {
        c.strokeStyle = "#f4f4f2"; c.lineWidth = 6; c.strokeRect(20, 18, w - 40, h - 36); c.fillStyle = "#facc15";
        [[.69, .22], [.69, .78], [.31, .22], [.31, .78]].forEach(([u, v]) => c.fillRect(u * w - 14, v * h - 5, 28, 10)); c.fillStyle = T.col; c.fillRect(w - 46, 30, 12, h - 60);
      }), transparent: true, roughness: .7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
      mk.rotation.set(-Math.PI / 2, 0, -bf.h); mk.position.set(bp[0], .03, bp[1]); scene.add(mk);
      const np = bf.w(0, -4.3), nm = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.1), new THREE.MeshStandardMaterial({ map: txtTex(1024, 140, (c, w, h) => { fitText(c, T.name.toUpperCase(), w - 40, 110); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "rgba(255,255,255,.9)"; c.fillText(T.name.toUpperCase(), w / 2, h / 2); }), transparent: true, roughness: .7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
      nm.rotation.set(-Math.PI / 2, 0, -bf.h); nm.position.set(np[0], .03, np[1]); scene.add(nm);
      // pit-wall stand: desk, screens, a canopy in team colour with the name on it
      const pw = new THREE.Group(), wp = bf.w(0, -BOX_LAT + 5.5); pw.position.set(wp[0], 0, wp[1]); pw.rotation.y = -bf.h; scene.add(pw);
      const pb = (w, h, d, px, py, pz, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(px, py, pz); b.castShadow = true; pw.add(b); };
      pb(5.4, 1.05, 1.4, 0, .52, 0, deskM); pb(5.6, .12, 2.2, 0, 2.75, -.1, std({ color: T.col, roughness: .5 }));
      [-2.6, 2.6].forEach(px => pb(.1, 2.7, .1, px, 1.37, .55, deskM));
      for (let k = 0; k < 4; k++) { const sc = new THREE.Mesh(new THREE.PlaneGeometry(.9, .55), screenM); sc.position.set(-1.8 + k * 1.2, 1.45, -.2); sc.rotation.y = Math.PI; pw.add(sc); }
      const cn = new THREE.Mesh(new THREE.PlaneGeometry(5.6, .5), new THREE.MeshStandardMaterial({ map: txtTex(1024, 92, (c, w, h) => { c.fillStyle = T.col; c.fillRect(0, 0, w, h); fitText(c, T.name.toUpperCase(), w - 60, 62); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = GP.Real.lum(T.col) > .55 ? "#111" : "#fff"; c.fillText(T.name.toUpperCase(), w / 2, h / 2 + 2); }), roughness: .5 }));
      cn.position.set(0, 2.5, -1.22); cn.rotation.y = Math.PI; pw.add(cn);
    }
    // the pit lane's surfaces, lines and signs are laid out along the pit path on purpose: never cleared away as
    // "on the road" (its buildings are still checked piece by piece)
    scene.children.slice(pit0).forEach(o => { if (!o.isGroup) o.userData.overRoad = true; });
    // marshal light panels round the lap (yellow, red, green, flashing for double yellow), facing the cars coming
    { const FL = scene.userData.flagLights = [], poleM = std({ color: 0x4b5563, roughness: .6 }), boxM = std({ color: 0x111317, roughness: .5 });
      for (let d = 140; d < tr.len - 80; d += 290) { if (pitSpOf(tr, d) != null || inPitGap(tr, d)) continue;
        const p = at(tr, d / tr.len), o = -(WO + 1.2), x = p.x - Math.sin(p.ang) * o, z = p.y + Math.cos(p.ang) * o, g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(-Math.cos(p.ang), -Math.sin(p.ang)); scene.add(g);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, 3.4, 8), poleM); pole.position.y = 1.7; g.add(pole);
        const bx = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1, .18), boxM); bx.position.set(0, 3.5, 0); g.add(bx);
        const m = new THREE.MeshBasicMaterial({ color: 0x0b0c0e, toneMapped: false }), led = new THREE.Mesh(new THREE.PlaneGeometry(1.32, .82), m); led.position.set(0, 3.5, .095); g.add(led);
        FL.push({ d, m, k: "" }); } }
    // marshal posts around the lap: a small cabin behind the barrier, marshals in orange with flags
    if (RR.mode() === "ultra") { const cabM = std({ color: 0xe5e7eb, roughness: .6 }), roofM = std({ color: 0xf97316, roughness: .5 }), flagY = std({ color: 0xfacc15, roughness: .7, side: THREE.DoubleSide });
      for (let d = 220, k = 0; d < tr.len - 300 && k < 14; d += 420, k++) { if (pitSpOf(tr, d) != null || inPitGap(tr, d)) continue;
        const p = at(tr, d / tr.len), sd = k % 2 ? 1 : -1, o = sd * (WO + 2.2), x = p.x - Math.sin(p.ang) * o, z = p.y + Math.cos(p.ang) * o;
        const post = new THREE.Group(); post.position.set(x, 0, z); post.rotation.y = -p.ang; scene.add(post);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.3, 1.6), cabM); cab.position.set(0, 1.15, sd * 1.6); cab.castShadow = true; post.add(cab);
        const rf = new THREE.Mesh(new THREE.BoxGeometry(2.5, .15, 1.9), roofM); rf.position.set(0, 2.35, sd * 1.6); post.add(rf);
        const num = new THREE.Mesh(new THREE.PlaneGeometry(.9, .5), new THREE.MeshStandardMaterial({ map: (() => { const c = document.createElement("canvas"); c.width = 128; c.height = 72; const q = c.getContext("2d"); q.fillStyle = "#fff"; q.fillRect(0, 0, 128, 72); q.fillStyle = "#111"; q.font = "900 54px Arial"; q.textAlign = "center"; q.textBaseline = "middle"; q.fillText(String(k + 1), 64, 40); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })() }));
        num.position.set(0, 1.7, sd * .79); if (sd > 0) num.rotation.y = Math.PI; post.add(num);
        [[-.7, 0], [.6, 1]].forEach(([dx, fl]) => { const m = RR.crewman("#f97316", "#f8fafc"); m.idle = "stand"; m.root.position.set(dx, 0, sd * .35); m.root.rotation.y = sd > 0 ? Math.PI : 0; m.root.userData.rigid = 1; post.add(m.root); garCrew.push(m);
          if (fl) { const f = new THREE.Mesh(new THREE.PlaneGeometry(.55, .4), flagY); f.position.set(dx + .25, 1.35, sd * .55); f.visible = false; post.add(f); (scene.userData.mflags = scene.userData.mflags || []).push({ m: f, d }); } });
      } }
    // braking boards: 150, 100 and 50 m before every big stop, on the outside of the corner, like a real circuit, so
    // you can learn your braking points (they're also where the racing line turns red when you're on the limit)
    if (RR.mode() === "ultra") {
      const v = G.prof.v, n = tr.n, vm = G.m.vmax, lat = raceLat(tr), boardTex = {}, postM = std({ color: 0x9ca3af, roughness: .5 });
      const tx = t => boardTex[t] || (boardTex[t] = (() => { const c = document.createElement("canvas"); c.width = 128; c.height = 96; const q = c.getContext("2d"); q.fillStyle = "#fff"; q.fillRect(0, 0, 128, 96); q.strokeStyle = "#111"; q.lineWidth = 6; q.strokeRect(3, 3, 122, 90); q.fillStyle = "#111"; q.font = "900 58px Arial"; q.textAlign = "center"; q.textBaseline = "middle"; q.fillText(t, 64, 50); const T = new THREE.CanvasTexture(c); T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 8; return T; })());
      let lastEnd = -1e9, made = 0;
      for (let i = 0; i < n && made < 60; i++) {
        const pv = v[(i - 1 + n) % n], nv = v[(i + 1) % n]; if (!(v[i] <= pv && v[i] < nv)) continue; // a slowest point
        let top = 0; for (let k = 1; k < Math.ceil(450 / (tr.len / n)); k++) top = Math.max(top, v[(i - k + n) % n]);
        if (top - v[i] < 22) continue; // only real braking zones
        let ti = i; while (v[(ti - 1 + n) % n] < v[i] + 5 && ti > i - n / 4) ti--; // the turn-in
        const sT = tr.cum[(ti + n) % n], sd = lat[i] > 0 ? -1 : 1; // the outside: away from the apex
        if (sT - 160 < lastEnd) continue; lastEnd = sT;
        [150, 100, 50].forEach(D => { const d = ((sT - D) % tr.len + tr.len) % tr.len; if (pitSpOf(tr, d) != null || inPitGap(tr, d)) return;
          const p = at(tr, d / tr.len), o = sd * Math.min(WO - 1.1, HW + 3.4), x = p.x - Math.sin(p.ang) * o, z = p.y + Math.cos(p.ang) * o;
          const g = new THREE.Group(); g.name = "bboard"; g.position.set(x, 0, z); g.rotation.y = -p.ang; scene.add(g);
          const pole = new THREE.Mesh(new THREE.BoxGeometry(.14, 1.9, .14), postM); pole.position.y = .95; g.add(pole);
          const brd = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.5), new THREE.MeshStandardMaterial({ map: tx(String(D)), roughness: .55, emissive: 0xffffff, emissiveIntensity: .12, emissiveMap: tx(String(D)) }));
          brd.position.set(-.08, 2.2, 0); brd.rotation.y = -Math.PI / 2 + sd * .28; g.add(brd);
          const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.5), postM); back.position.set(-.06, 2.2, 0); back.rotation.y = Math.PI / 2 + sd * .28; g.add(back); made++; });
      }
    }
    // grandstands: tiers of seats with fans, roof on pillars
    const seatCols = ["#1d4ed8", "#dc2626", "#16a34a", "#e5e7eb"], rows = [], flagPts = [];
    const addStand = (f, sd, w, colI) => {
      const p = at(tr, f), st = new THREE.Group(), seatM = std({ color: seatCols[colI % 4], roughness: .6 });
      for (let r = 0; r < 12; r++) { const t = new THREE.Mesh(new THREE.BoxGeometry(w, .45, .9), r % 2 ? seatM : std({ color: 0x9ca3af, roughness: .8 })); t.position.set(0, .3 + r * .45, r * .9); t.castShadow = t.receiveShadow = true; st.add(t); }
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, 6.5, .4), std({ color: 0x6b7280, roughness: .8 })); back.position.set(0, 3.25, 11); st.add(back);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 2, .35, 14), white); roof.position.set(0, 9.5, 5.5); roof.rotation.x = -.06; roof.castShadow = true; st.add(roof);
      for (let x = -w / 2; x <= w / 2; x += w / 4) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, 9.5, 8), steel); c.position.set(x, 4.75, 11); st.add(c); }
      const o = sd * (HW + 20), ang = -p.ang + (sd > 0 ? 0 : Math.PI);
      st.position.set(p.x - Math.sin(p.ang) * o, 0, p.y + Math.cos(p.ang) * o); st.rotation.y = ang; scene.add(st);
      st.updateMatrixWorld();
      for (let r = 0; r < 12; r++) { const a = new THREE.Vector3(-w / 2 + .5, .55 + r * .45, r * .9 + .25).applyMatrix4(st.matrixWorld), b = new THREE.Vector3(w / 2 - .5, .55 + r * .45, r * .9 + .25).applyMatrix4(st.matrixWorld); rows.push({ x0: a.x, z0: a.z, x1: b.x, z1: b.z, y: a.y, face: ang + Math.PI }); }
      // flags waving in the crowd
      for (let k = 0; k < w / 6; k++) { const v = new THREE.Vector3(-w / 2 + 2 + Math.random() * (w - 4), 1.9 + Math.floor(Math.random() * 11) * .45, 0).applyMatrix4(st.matrixWorld); const r = Math.floor((v.y - 1.9) / .45); const vv = new THREE.Vector3(-w / 2 + 2 + Math.random() * (w - 4), 1.9 + r * .45, r * .9 + .1).applyMatrix4(st.matrixWorld); flagPts.push([vv.x, vv.y, vv.z, ang + Math.PI]); }
    };
    addStand(.012, 1, 110, 0);
    standSpots(G, 70, HW + 20, 13, 10).forEach((q, i) => addStand(q.f, q.sd, 70, i + 1));
    const crowd = RR.crowd(rows, { gap: .5, empty: .03 }); scene.add(crowd);
    if (flagPts.length) scene.add(RR.flags(flagPts));
    // the world around the circuit: city, water, desert or forest, mountains, landmarks (env.js)
    const ENVB = GP.Env ? GP.Env.build({ G, tr, scene, RR, HW, wallOff: G.wallOff, night, grassM }) : { trees: null, tick: [] };
    // trees: broadleaf and fir, built from leaf-cluster cards like a game's foliage; the mix depends on the region
    const TG = RR.trees(), tvS = tvSpots(G), spots = (ENVB.trees || []).filter(([x, z]) => !tvS.some(q => Math.hypot(q.x - x, q.z - z) < (G.street ? 40 : 18))), dryT = ENVP.ground === "dry" || ENVP.ground === "desert", firShare = G.street ? 0 : ENVP.hills === "alps" ? .7 : ENVP.hills === "steep" || ENVP.hills === "high" ? .45 : ENVP.hills === "mid" ? .3 : dryT ? 0 : .15;
    const windU = { value: 0 }, leafM = RR.foliageMat(RR.leafTex(), windU), firM = RR.foliageMat(RR.firTex(), windU), barkM = std({ map: RR.barkTex(), roughness: 1, color: 0x9a8a78 });
    const isFir = spots.map((_, i) => ((i * 2654435761) % 1000) / 1000 < firShare), nF = isFir.filter(Boolean).length, nB = spots.length - nF;
    const bCrown = new THREE.InstancedMesh(TG.broadCrown, leafM, Math.max(1, nB)), bTrunk = new THREE.InstancedMesh(TG.broadTrunk, barkM, Math.max(1, nB));
    const fCrown = new THREE.InstancedMesh(TG.firCrown, firM, Math.max(1, nF)), fTrunk = new THREE.InstancedMesh(TG.firTrunk, barkM, Math.max(1, nF));
    const colr = new THREE.Color(); let ib = 0, jf = 0;
    spots.forEach(([x, z], nt) => {
      const sc = .75 + Math.random() * .7; M4.makeRotationY(Math.random() * 6.28); M4.scale(new THREE.Vector3(sc, sc * (.85 + Math.random() * .35), sc)); M4.setPosition(x, 0, z);
      const tint = dryT ? colr.setHSL(.13 + Math.random() * .05, .45, .62 + Math.random() * .2) : colr.setHSL(.22 + Math.random() * .1, .25 + Math.random() * .2, .72 + Math.random() * .22);
      if (isFir[nt]) { fCrown.setMatrixAt(jf, M4); fTrunk.setMatrixAt(jf, M4); fCrown.setColorAt(jf++, tint); } else { bCrown.setMatrixAt(ib, M4); bTrunk.setMatrixAt(ib, M4); bCrown.setColorAt(ib++, tint); }
    });
    bCrown.count = bTrunk.count = ib; fCrown.count = fTrunk.count = jf; [bCrown, fCrown].forEach(m => { m.castShadow = true; m.receiveShadow = true; }); [bTrunk, fTrunk].forEach(m => m.castShadow = true);
    scene.add(bCrown, bTrunk, fCrown, fTrunk);
    // rain
    let rain = null, storm = null;
    if (G.wx) { storm = new THREE.Mesh(new THREE.SphereGeometry(2050, 32, 12), new THREE.MeshBasicMaterial({ color: 0x5d6672, transparent: true, opacity: 0, fog: false, depthWrite: false, side: THREE.BackSide })); storm.position.set(cx, 0, cz); storm.userData.rigid = true; storm.renderOrder = -1; scene.add(storm); }
    if (G.wet || G.wx) {
      const RN = 2600, rp = new Float32Array(RN * 6);
      for (let i = 0; i < RN; i++) { const x = (Math.random() - .5) * 80, y = Math.random() * 30, z = (Math.random() - .5) * 80; rp.set([x, y, z, x + .05, y + .7, z], i * 6); }
      const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.BufferAttribute(rp, 3));
      rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xdbe7f3, transparent: true, opacity: .45 })); rain.frustumCulled = false; scene.add(rain);
    }
    // cars
    const eraS = RR.eraStyle(G.opts.year), mk = (col, o) => eraS === "modern" ? RR.f1Car(col, o) : RR.f1CarEra(eraS, col, Object.assign({ year: G.opts.year }, o));
    const myHelmet = G.opts.myHelmet !== false && GP.Profile ? GP.Profile.helmetTex() : null;
    const car = mk(look.col || G.col, { num: G.opts.num, pat: look.pat != null ? look.pat : G.opts.pat, accent: look.accent, tri: look.tri, fin: look.fin, name: look.name, helmetTex: myHelmet }); scene.add(car);
    const ghost = makeCar(G.col, true); ghost.visible = false; scene.add(ghost);
    const rivals = G.ai.map(a => { const g = (G.opts.grid || []).find(q => q.d === a.d) || {}, L = g.look || {}; const m = mk(L.col || a.col, { num: g.num, pat: L.pat != null ? L.pat : g.ti, accent: L.accent, tri: L.tri, fin: L.fin, name: L.name }); scene.add(m); return m; });
    const p2mesh = G.p2 ? (() => { const g = G.p2.g, L = g.look || {}; const m = mk(L.col || g.col, { num: g.num, pat: L.pat != null ? L.pat : g.ti, accent: L.accent, tri: L.tri, fin: L.fin, name: L.name }); scene.add(m); return m; })() : null;
    const camera = new THREE.PerspectiveCamera(66, 1, .05, 3200); scene.add(camera);
    const flare = !night && !G.wet && RR.lensFlare ? RR.lensFlare() : null; if (flare) scene.add(flare);
    const scCar = G.mode === "race" ? RR.safetyCar() : null; if (scCar) { scCar.visible = false; scene.add(scCar); }
    // hills: put the scenery on the circuit's real heights
    let HF = RIB_E ? heightField(tr) : null;
    clearRoads(scene, tr, new Set([car, ghost, ...rivals, camera, sky.skyObj, sky.clouds, rain, scCar, flare, p2mesh, gantry, storm].filter(Boolean)));
    if (HF) { HF = waterField(HF, tr, ENVB.water); elevateScene(scene, HF.Y, new Set([car, ghost, ...rivals, camera, sky.skyObj, sky.clouds, rain, scCar, flare, p2mesh].filter(Boolean))); }
    RIB_E = null;
    let swheel = null;
    { const st = car.userData.era || "modern", pos = car.userData.swPos || [.99, .69, .42], wood = st === "front50" || st === "rear60" || st === "wing70";
      const grp = new THREE.Group(); grp.position.set(pos[0], pos[1], 0); grp.rotation.z = pos[2]; if (!car.userData.swPos) grp.scale.setScalar(.8); car.userData.body.add(grp); const spin = new THREE.Group(); grp.add(spin);
      const cm = std({ color: 0x15171b, roughness: .45, metalness: .3 });
      if (wood) { const r0 = st === "front50" ? .2 : .15, rim = new THREE.Mesh(new THREE.TorusGeometry(r0, .015, 8, 32), std({ color: st === "front50" ? 0x5b3b22 : 0x1b1b1b, roughness: .6 })); rim.rotation.y = Math.PI / 2; spin.add(rim); [0, 1, 2].forEach(k => { const sp = new THREE.Mesh(new THREE.BoxGeometry(.01, r0 * 2, .012), std({ color: 0xc0c6cc, metalness: .8, roughness: .3 })); sp.rotation.x = k * Math.PI / 3; spin.add(sp); }); }
      else { spin.add(new THREE.Mesh(new THREE.BoxGeometry(.04, .14, .28), cm)); [-1, 1].forEach(k => { const gr = new THREE.Mesh(new THREE.CapsuleGeometry(.03, .1, 4, 8), std({ color: 0x0b0b0b, roughness: .9 })); gr.position.set(0, -.01, k * .17); spin.add(gr); });
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(.09, .05), new THREE.MeshBasicMaterial({ color: 0x22d3ee, toneMapped: false })); scr.position.set(-.021, .01, 0); scr.rotation.y = -Math.PI / 2; spin.add(scr);
        for (let k = 0; k < 12; k++) { const led = new THREE.Mesh(new THREE.PlaneGeometry(.012, .012), new THREE.MeshBasicMaterial({ color: k < 4 ? 0x22c55e : k < 8 ? 0xef4444 : 0x3b82f6, toneMapped: false })); led.position.set(-.021, .058, -.077 + k * .014); led.rotation.y = -Math.PI / 2; spin.add(led); } }
      swheel = { grp, spin }; }
    const cockpit = new THREE.Group(); camera.add(cockpit); cockpit.position.set(0, -.34, -.62);
    const wheel = new THREE.Group(); cockpit.add(wheel);
    const carbonM = std({ color: 0x15171b, roughness: .4, metalness: .3, map: RR.carbon() });
    const wb = new THREE.Mesh(new THREE.BoxGeometry(.32, .15, .05), carbonM); wheel.add(wb);
    [-.19, .19].forEach(x => { const g2 = new THREE.Mesh(new THREE.CapsuleGeometry(.035, .12, 4, 8), std({ color: 0x0b0b0b, roughness: .9 })); g2.position.x = x; wheel.add(g2); });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(.12, .065), new THREE.MeshBasicMaterial({ color: 0x22d3ee, toneMapped: false })); scr.position.set(0, .015, .027); wheel.add(scr);
    const haloC = new THREE.CatmullRomCurve3([[-.55, .62, .25], [-.35, .66, -.2], [0, .67, -.32], [.35, .66, -.2], [.55, .62, .25]].map(p => new THREE.Vector3(...p)));
    cockpit.add(new THREE.Mesh(new THREE.TubeGeometry(haloC, 30, .03, 8), carbonM));
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(.022, .03, .8, 8), carbonM); pillar.position.set(0, .3, -.5); pillar.rotation.x = -.6; cockpit.add(pillar);
    const noseV = new THREE.Mesh(new THREE.CapsuleGeometry(.15, 1.4, 6, 12), new THREE.MeshPhysicalMaterial({ color: G.col, clearcoat: 1, roughness: .3 })); noseV.rotation.x = Math.PI / 2; noseV.scale.set(1, 1, .5); noseV.position.set(0, -.08, -1.6); cockpit.add(noseV);
    // particles: sparks off the plank, smoke from lock-ups
    const SP = 240, spPos = new Float32Array(SP * 3), spVel = new Float32Array(SP * 3), spLife = new Float32Array(SP);
    const spG = new THREE.BufferGeometry(); spG.setAttribute("position", new THREE.BufferAttribute(spPos, 3));
    const sparks = new THREE.Points(spG, new THREE.PointsMaterial({ color: 0xffb347, size: .09, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); sparks.frustumCulled = false; scene.add(sparks);
    const smokeT = tex(64, 64, (c) => { const g2 = c.createRadialGradient(32, 32, 2, 32, 32, 32); g2.addColorStop(0, "rgba(230,230,230,.8)"); g2.addColorStop(1, "rgba(230,230,230,0)"); c.fillStyle = g2; c.fillRect(0, 0, 64, 64); }); smokeT.magFilter = THREE.LinearFilter; smokeT.minFilter = THREE.LinearFilter;
    const smoke = [...Array(28)].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeT, transparent: true, opacity: 0, depthWrite: false, color: G.wet ? 0xdce4ec : 0xeeeeee })); s.visible = false; scene.add(s); return { s, life: 0, vx: 0, vz: 0 }; });
    return { real: true, P, renderer: P.renderer, scene, camera, skyObj: sky.skyObj, clouds: sky.clouds, envTick: ENVB.tick, swheel, car, ghost, rivals, rl, cols, rain, cockpit, wheel, sun, lamps, crowd, sparks, spPos, spVel, spLife, smoke, slotG, crews: {}, boxTeam, garCrew, pose: poseReal, extra: extraReal, wxR: G.wx ? { road, rubM, hemi, storm, sunI: sun.intensity, hemiI: hemi.intensity, fogC: scene.fog.color.clone(), fogN: scene.fog.near, fogF: scene.fog.far, gain: sky.skyObj && sky.skyObj.material.uniforms && sky.skyObj.material.uniforms.uGain ? sky.skyObj.material.uniforms.uGain.value : null, rs: 0 } : null, Y: HF ? HF.Y : null, scCar, flare, flareDir: sky.sun.clone().normalize(), windU, p2mesh };
  }
  const X_merge = list => window.THREEX.mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g));
  // ---------- the car moving on its suspension, and damage you can see ----------
  // The body is sprung: it dives under braking, squats on the power, rolls in corners, sits lower with downforce
  // and shakes over kerbs, while the wheels stay on the road.
  function suspend(V, G, dt) {
    const c = G.car, m = V.car, u = m.userData, S = V.susp || (V.susp = { p: 0, pv: 0, r: 0, rv: 0, h: 0, hv: 0, kb: [0, 0, 0, 0] });
    const pT = U.clamp((c.ax || 0) * .00085, -.04, .022), rT = U.clamp(-(c.ay || 0) * .00055, -.03, .03), hT = -.014 * Math.min(1, (c.v / 85) ** 2) - (G.dmg.floor > .3 ? .01 : 0);
    const spring = (x, xv, t, k, d) => { xv += ((t - x) * k - xv * d) * dt; return [x + xv * dt, xv]; };
    [S.p, S.pv] = spring(S.p, S.pv, pT, 160, 15); [S.r, S.rv] = spring(S.r, S.rv, rT, 190, 16); [S.h, S.hv] = spring(S.h, S.hv, hT, 220, 20);
    // kerbs: the wheels on that side ride up and down, the body gets shaken
    const kerbSide = c.kerb ? Math.sign(c.lane || 1) : 0;
    u.wheels.forEach((w, i) => { const left = i % 2 === 0, on = kerbSide && ((kerbSide > 0) === left);
      S.kb[i] += ((on ? (Math.random() * .045) : 0) - S.kb[i]) * Math.min(1, dt * 30);
      const sus = G.dmg.susp[i], flat = G.dmg.punct === i;
      w.hub.position.y = .36 + S.kb[i] - (flat ? .07 : 0) - sus * .04; w.hub.rotation.x = (left ? 1 : -1) * sus * .22 + (flat ? Math.sin(G.clock * 40) * .03 : 0);
      w.hub.scale.y = flat ? .84 : 1; });
    const kb = (S.kb[0] + S.kb[1] + S.kb[2] + S.kb[3]) / 4;
    u.body.position.y = S.h + kb * .6; u.body.rotation.z = S.p; u.body.rotation.x = S.r + (S.kb[0] + S.kb[2] - S.kb[1] - S.kb[3]) * .25;
  }
  // parts that break off become debris: they fly, bounce, slide and stay on the track
  function detach(V, G, obj) {
    const sc = V.scene, c = G.car; obj.updateWorldMatrix(true, false); sc.attach(obj);
    const vx = Math.cos(c.h) * c.v - Math.sin(c.h) * (c.vy || 0), vz = Math.sin(c.h) * c.v + Math.cos(c.h) * (c.vy || 0);
    V.debris.push({ o: obj, vx: vx * .6 + (Math.random() - .5) * 8, vy: 2 + Math.random() * 4, vz: vz * .6 + (Math.random() - .5) * 8, wx: (Math.random() - .5) * 14, wy: (Math.random() - .5) * 14, wz: (Math.random() - .5) * 14, rest: false, r: .08 });
  }
  function shards(V, G, k) {
    const c = G.car, g = V.shardG || (V.shardG = new THREE.BoxGeometry(.12, .02, .07)), mt = V.shardM || (V.shardM = new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: .4, metalness: .4 }));
    for (let i = 0; i < 6 + k * 14; i++) {
      const o = new THREE.Mesh(g, mt); o.position.set(c.x + Math.cos(c.h) * 2.6 + (Math.random() - .5) * 1.5, .3 + V.car.position.y, c.y + Math.sin(c.h) * 2.6 + (Math.random() - .5) * 1.5); o.castShadow = true; V.scene.add(o);
      V.debris.push({ o, vx: Math.cos(c.h) * c.v * .5 + (Math.random() - .5) * 10, vy: 1 + Math.random() * 4, vz: Math.sin(c.h) * c.v * .5 + (Math.random() - .5) * 10, wx: (Math.random() - .5) * 30, wy: (Math.random() - .5) * 30, wz: (Math.random() - .5) * 30, rest: false, r: .01 });
    }
    if (V.debris.length > 260) V.debris.splice(0, V.debris.length - 260).forEach(d => V.scene.remove(d.o));
  }
  function stepDebris(V, dt) {
    V.debris.forEach(d => {
      if (d.rest) return;
      d.vy -= 9.8 * dt; d.o.position.x += d.vx * dt; d.o.position.y += d.vy * dt; d.o.position.z += d.vz * dt;
      d.o.rotation.x += d.wx * dt; d.o.rotation.y += d.wy * dt; d.o.rotation.z += d.wz * dt;
      const gr = d.r + (V.Y ? V.Y(d.o.position.x, d.o.position.z) : 0);
      if (d.o.position.y < gr) { d.o.position.y = gr; d.vy = -d.vy * .3; d.vx *= .6; d.vz *= .6; d.wx *= .5; d.wy *= .5; d.wz *= .5;
        if (Math.abs(d.vy) < .6 && Math.hypot(d.vx, d.vz) < .5) { d.rest = true; d.o.rotation.x = Math.round(d.o.rotation.x / Math.PI) * Math.PI; d.o.rotation.z = Math.round(d.o.rotation.z / Math.PI) * Math.PI; } }
    });
  }
  // match the 3D car to the damage: wings sag, then the endplate and the wing itself come off; repairs put them back
  function syncDamage(V, G) {
    const D = G.dmg, u = V.car.userData, L = D.lost, keep = V.parts || (V.parts = new Map());
    const save = o => { if (!keep.has(o)) keep.set(o, { parent: o.parent, pos: o.position.clone(), rot: o.rotation.clone() }); };
    const restore = o => { const k = keep.get(o); if (!k) return o; const n = o.clone(); n.position.copy(k.pos); n.rotation.copy(k.rot); k.parent.add(n); keep.delete(o); keep.set(n, k); return n; };
    const full = G.cfg.damage === "full";
    u.fw.forEach(F => {
      const key = F.side > 0 ? "fwL" : "fwR", d = D[key];
      F.grp.rotation.x = F.side * Math.min(d, .7) * .09;
      if (d >= .45 && !(L[key] >= 1)) { save(F.end); detach(V, G, F.end); L[key] = 1; }
      if (full && d >= .85 && !(L[key] >= 2)) { save(F.main); detach(V, G, F.main); L[key] = 2; }
      if (d === 0 && F.end.parent !== F.grp) { F.end = restore(F.end); }
      if (d === 0 && F.main.parent !== F.grp) { F.main = restore(F.main); }
    });
    u.rw.rotation.z = Math.min(D.rw, .8) * .1;
    if (full && D.rw >= .9 && !L.rw) { save(u.rw); detach(V, G, u.rw); L.rw = 1; }
    if (D.rw === 0 && u.rw.parent !== u.body) { const n = restore(u.rw); u.rw = n; u.flap = n.children.find(x => x.isGroup) || u.flap; }
  }
  // a rival's front wing: knocked off in a hard hit (it flies off as debris), a new one fitted at its pit stop
  function aiWing(V, G, a, m) {
    const u = m.userData; if (!u.fw) return;
    if (a.pit && a.pit.ph === "stop") { a.fwOff = null; a.fwD = 0; }
    u.fw.forEach((F, k) => {
      const on = F.main.parent === F.grp;
      if (a.fwOff === k && on) {
        V.debris = V.debris || []; F.main.updateWorldMatrix(true, false); V.scene.attach(F.main);
        const vx = Math.cos(a.h) * a.v, vz = Math.sin(a.h) * a.v;
        V.debris.push({ o: F.main, vx: vx * .55 + (Math.random() - .5) * 6, vy: 2 + Math.random() * 3, vz: vz * .55 + (Math.random() - .5) * 6, wx: (Math.random() - .5) * 12, wy: (Math.random() - .5) * 12, wz: (Math.random() - .5) * 12, rest: false, r: .08 });
        F.main.visible = true;
      } else if (a.fwOff !== k && !on) { const n = F.main.clone(); n.position.set(0, 0, 0); n.rotation.set(0, 0, 0); n.visible = !(u.lod && u.lod.far); F.grp.add(n); F.main = n; }
    });
    if (G.aiBang && G.aiBang.t !== V.aiBangT) { V.aiBangT = G.aiBang.t; aiShards(V, G.aiBang); }
  }
  function aiShards(V, B) {
    const g = V.shardG || (V.shardG = new THREE.BoxGeometry(.12, .02, .07)), mt = V.shardM || (V.shardM = new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: .4, metalness: .4 }));
    V.debris = V.debris || [];
    // keep the track from filling up: the oldest bits that have come to rest are swept away
    while (V.debris.length > 260) { const k = V.debris.findIndex(d => d.rest && d.o.geometry === g); if (k < 0) break; V.scene.remove(V.debris[k].o); V.debris.splice(k, 1); }
    for (let i = 0; i < 4 + B.k * 12; i++) {
      const o = new THREE.Mesh(g, mt); const px = B.x + (Math.random() - .5) * 1.4, pz = B.y + (Math.random() - .5) * 1.4; o.position.set(px, .35 + (V.Y ? V.Y(px, pz) : 0), pz); V.scene.add(o);
      V.debris.push({ o, vx: Math.cos(B.h) * B.v * .5 + (Math.random() - .5) * 7, vy: 1.5 + Math.random() * 3, vz: Math.sin(B.h) * B.v * .5 + (Math.random() - .5) * 7, wx: (Math.random() - .5) * 20, wy: (Math.random() - .5) * 20, wz: (Math.random() - .5) * 20, rest: false, r: .01 });
    }
  }
  // swap a rival to its simple model when it's far from the camera (and back when it comes close)
  function lodSet(m, cam) {
    const u = m.userData, L = u.lod, d2 = m.position.distanceToSquared(cam.position), far = L.far ? d2 > 38 * 38 : d2 > 46 * 46;
    if (far === L.far) return; L.far = far; L.lo.visible = far; L.hi.visible = !far;
    u.fw.forEach(F => { if (F.main.parent === F.grp) F.main.visible = !far; }); if (u.rw) u.rw.visible = !far;
    u.wheels.forEach(w => w.spin.children.forEach(x => { if (x.castShadow !== undefined && x.geometry && x.geometry.type !== "CircleGeometry") x.castShadow = !far; }));
  }
  function poseReal(m, x, y, h, v, steer, slm, spin, tyreC, clock, wet) {
    m.position.set(x, 0, y); m.rotation.y = -h;
    const u = m.userData; u.flap.rotation.z = u.c26 ? (slm ? -.45 : 0) : slm ? -.05 : -.55; // the 2026 model's flap is drawn closed
    u.wheels.forEach(w => { w.spin.rotation.z = -(spin || 0); if (w.f) w.hub.rotation.y = -steer; }); // steer: the front wheels' angle (rad)
    const tc = u.forceTy || tyreC; if (tc && u.ty !== tc) { u.ty = tc; u.stripeM.color.set(TY[tc].c); }
    u.rainM.emissiveIntensity = wet && Math.floor(clock * 4) % 2 === 0 ? 6 : 0;
  }
  function extraReal(V, G) {
    const c = G.car, dt = Math.min(.05, G.clock - (V.lastClock || G.clock)); V.lastClock = G.clock;
    // sky and clouds are centred on the camera (the track can be kilometres across)
    if (V.flare) V.flare.position.copy(V.camera.position).addScaledVector(V.flareDir, 1800);
    if (V.windU) V.windU.value = G.clock;
    if (V.skyObj) V.skyObj.position.copy(V.camera.position); if (V.clouds) V.clouds.position.set(V.camera.position.x, 0, V.camera.position.z);
    // the sun's shadow box follows you
    const cy = V.car.position.y; V.sun.target.position.set(c.x, cy, c.y); V.sun.position.copy(V.sun.target.position).addScaledVector(V.sunDir || (V.sunDir = V.sun.position.clone().normalize()), 220);
    V.P.fx.uniforms.uBlur.value = GP.settings().blur === false || (G.replay && G.replay.photo) || G.show ? 0 : G.cam === "chase" || G.cam === "far" || G.cam === "tcam" ? U.clamp((c.v - 55) / 40, 0, 1) * .55 + (G.boost ? .25 : 0) : U.clamp((c.v - 60) / 50, 0, 1) * .3;
    const LS = lampState(G); V.lamps.forEach(L => { const on = L.c === "rep" ? LS.rep[L.k] : LS[L.c][L.k]; if (L.c === "rep") L.m.emissive.setHex(on === "b" ? 0x2f6bff : on === "g" ? 0x18e05a : 0xff1a12); L.m.emissiveIntensity = on ? 9 : 0; });
    updateCrews(V, G, dt); (V.envTick || []).forEach(f => f(G.clock));
    { const FL = V.scene.userData.flagLights, MF = V.scene.userData.mflags, blink = Math.floor(G.clock * 3) % 2, S = G.sc && G.clock >= G.sc.t0;
      if (FL && G.mode === "race") FL.forEach(L => { const y = yellowAt(G, L.d + 120); let k = G.red ? "r" : S ? "y" : y === 2 ? (blink ? "y" : "") : y ? "y" : "";
        if (!k && L.was && G.clock - L.was < 3) k = "g"; if (k === "y" || k === "r") L.was = G.clock;
        if (k !== L.k) { L.k = k; L.m.color.setHex(k === "r" ? 0xff1a12 : k === "y" ? 0xffd21a : k === "g" ? 0x18e05a : 0x0b0c0e); } });
      if (MF && G.mode === "race") MF.forEach(F => { const on = !!(G.red || S || yellowAt(G, F.d + 120)); F.m.visible = on; if (on) F.m.rotation.y = Math.sin(G.clock * 9 + F.d) * .5; }); }
    V.debris = V.debris || []; if (!c.pit) suspend(V, G, dt); syncDamage(V, G); stepDebris(V, dt);
    if (G.hit && G.hit.t !== V.hitT) { V.hitT = G.hit.t; shards(V, G, G.hit.k); }
    V.garCrew.forEach((m, i) => GP.Real.crewPose(m, m.idle, dt));
    V.crowd.userData.uni.uT.value = G.clock; V.crowd.userData.uni.uAmp.value = G.phase === "done" ? .25 : .03;
    if (GP.Real._flagU) GP.Real._flagU.uT.value = G.clock;
    // sparks under the floor at high speed
    const sp = V.spPos, sv = V.spVel, sl = V.spLife;
    if ((c.v > 70 && Math.random() < (c.v - 70) / 30 + G.dmg.floor) || (c.kerb && c.v > 40 && Math.random() < .5) || (G.dmg.punct >= 0 && c.v > 20)) if (G.cam !== "cockpit") for (let n = 0; n < 4; n++) {
      const i = (V.spI = ((V.spI || 0) + 1) % sl.length), hx = Math.cos(c.h), hz = Math.sin(c.h), lat = (Math.random() - .5) * .6;
      sp[i * 3] = c.x - hx * 1.2 - Math.sin(c.h) * lat; sp[i * 3 + 1] = .05 + cy; sp[i * 3 + 2] = c.y - hz * 1.2 + Math.cos(c.h) * lat;
      const s = c.v * (.35 + Math.random() * .3); sv[i * 3] = hx * s + (Math.random() - .5) * 4; sv[i * 3 + 1] = Math.random() * 2.5; sv[i * 3 + 2] = hz * s + (Math.random() - .5) * 4; sl[i] = .25 + Math.random() * .25;
    }
    for (let i = 0; i < sl.length; i++) { if (sl[i] <= 0) { sp[i * 3 + 1] = -50; continue; } sl[i] -= dt; sv[i * 3 + 1] -= 9.8 * dt; sp[i * 3] += sv[i * 3] * dt; sp[i * 3 + 1] = Math.max(.02 + cy, sp[i * 3 + 1] + sv[i * 3 + 1] * dt); sp[i * 3 + 2] += sv[i * 3 + 2] * dt; }
    V.sparks.geometry.attributes.position.needsUpdate = true;
    // tyre smoke when you lock up or light up the rears; spray in the wet
    const lock = !c.pit && (c.lock || c.spinR || (c.brk > .85 && c.v > 25 && c.scrub > .1) || (G.held === false && c.thr > .9 && c.v < 14 && c.v > 1));
    const emit = (x, z, k) => { const s = V.smoke[(V.smI = ((V.smI || 0) + 1) % V.smoke.length)]; s.life = 1.2 * k; s.s.visible = true; s.s.position.set(x, .5 + (V.Y ? V.Y(x, z) : 0), z); s.vx = (Math.random() - .5) * 2; s.vz = (Math.random() - .5) * 2; s.k = k; };
    if ((lock && Math.random() < .5) || (G.wet && c.v > 25 && Math.random() < .5)) emit(c.x - Math.cos(c.h) * 2, c.y - Math.sin(c.h) * 2, G.wet ? .8 : 1);
    if (G.wet) G.ai.forEach((a, i) => { if (a.v > 25 && Math.random() < .12 && Math.hypot(a.x - c.x, a.y - c.y) < 120) emit(a.x - Math.cos(a.h) * 2, a.y - Math.sin(a.h) * 2, .8); });
    V.smoke.forEach(s => { if (s.life <= 0) { s.s.visible = false; return; } s.life -= dt; const age = 1.2 * (s.k || 1) - s.life; s.s.position.x += s.vx * dt; s.s.position.z += s.vz * dt; s.s.position.y += dt * .6; const sc = 1.5 + age * 4; s.s.scale.set(sc, sc, 1); s.s.material.opacity = Math.max(0, s.life / 1.2) * .5; });
  }

  // ---------- top-down view (fallback, or if you prefer it) ----------
  function draw2D(cv, G) {
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const c = G.car, tr = G.tr, zoom = U.clamp(3.4 - c.v / 60, 1.7, 3.2);
    ctx.fillStyle = "#8fd068"; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, H * .62); ctx.rotate(-c.h - Math.PI / 2); ctx.scale(zoom, zoom); ctx.translate(-c.x, -c.y);
    ctx.lineJoin = ctx.lineCap = "round";
    pathOn(ctx, tr, 0, 0, 1); ctx.strokeStyle = "#efe0b5"; ctx.lineWidth = HW * 2 + 14; ctx.stroke();
    pathOn(ctx, tr, 0, 0, 1); ctx.setLineDash([4, 4]); ctx.strokeStyle = "#ef2b3b"; ctx.lineWidth = HW * 2 + 3; ctx.stroke();
    ctx.setLineDash([4, 4]); ctx.lineDashOffset = 4; ctx.strokeStyle = "#fff"; ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
    pathOn(ctx, tr, 0, 0, 1); ctx.strokeStyle = "#787f8c"; ctx.lineWidth = HW * 2; ctx.stroke();
    if (G.hints) for (let k = 2; k < 60; k += 2) { const i = (c.idx + k) % tr.n; if (G.prof.v[(i + 3) % tr.n] < G.prof.v[i] - 1.2) { const p = tr.pts[i]; ctx.fillStyle = "rgba(255,77,77,.6)"; ctx.beginPath(); ctx.arc(p[0], p[1], 1.6, 0, 7); ctx.fill(); } }
    const carAt = (x, y, h, col, alpha) => { ctx.save(); ctx.globalAlpha = alpha || 1; ctx.translate(x, y); ctx.rotate(h); ctx.fillStyle = col; ctx.fillRect(-2.5, -1, 5.2, 2); ctx.fillStyle = "#1c1f26"; [[-1.9, -1.25], [-1.9, .85], [1.6, -1.2], [1.6, .8]].forEach(([a, b]) => ctx.fillRect(a, b, 1, .4)); ctx.restore(); };
    G.ai.forEach(a => carAt(a.x, a.y, a.h, a.col));
    if (G.ghostAt && G.mode !== "race" && G.cfg.ghost !== false) carAt(G.ghostAt[0], G.ghostAt[1], G.ghostAt[2], G.col, .35);
    carAt(c.x, c.y, c.h, G.col);
    ctx.restore();
  }
  function miniMap(cv, G) {
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const tr = G.tr, [x0, y0, x1, y1] = tr.box, s = Math.min((W - 16) / (x1 - x0), (H - 16) / (y1 - y0)), ox = (W - (x1 - x0) * s) / 2 - x0 * s, oy = (H - (y1 - y0) * s) / 2 - y0 * s;
    ctx.lineJoin = "round"; pathOn(ctx, tr, ox, oy, s); ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 3.5; ctx.beginPath(); let on = false;
    tr.pts.forEach((p, i) => { if (tr.zones[i]) { if (!on) ctx.moveTo(ox + p[0] * s, oy + p[1] * s); else ctx.lineTo(ox + p[0] * s, oy + p[1] * s); on = true; } else on = false; }); ctx.stroke();
    G.ai.forEach(a => { ctx.beginPath(); ctx.arc(ox + a.x * s, oy + a.y * s, 2.6, 0, 7); ctx.fillStyle = a.col; ctx.fill(); });
    ctx.beginPath(); ctx.arc(ox + G.car.x * s, oy + G.car.y * s, 4.5, 0, 7); ctx.fillStyle = G.col; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "#fff"; ctx.stroke();
  }

  // ---------- sound ----------
  // Built live with Web Audio (no recordings). The engine is a firing-frequency tone with a rich but soft set of harmonics
  // (random phases, so it growls instead of buzzing), a half-order for body, filtered intake/exhaust noise, gentle
  // saturation and a low-pass that opens with the throttle; the shrill top end is shelved off so it doesn't hurt.
  // Each era has its own engine: firings per revolution and the rev range (a 2000s V10 screams, a 1950s six burbles).
  function engineOf(y) {
    if (!y || y >= 2014) return { per: 3, lo: 4200, hi: 12000, turbo: .6, n: "V6 turbo hybrid" };
    if (y >= 2006) return { per: 4, lo: 5000, hi: 18000, turbo: 0, n: "V8" };
    if (y >= 1995) return { per: 5, lo: 5500, hi: 18500, turbo: 0, n: "V10" };
    if (y >= 1989) return { per: 5, lo: 5000, hi: 14000, turbo: 0, n: "V10" };
    if (y >= 1977) return { per: 3, lo: 5000, hi: 11500, turbo: y >= 1983 ? 1 : 0, n: y >= 1983 ? "turbo V6" : "V8" };
    if (y >= 1959) return { per: 4, lo: 4000, hi: 10000, turbo: 0, n: "V8" };
    return { per: 3, lo: 2800, hi: 7500, turbo: 0, n: "straight six" };
  }
  function engineWave(ac) {
    const N = 28, re = new Float32Array(N + 1), im = new Float32Array(N + 1); let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let n = 1; n <= N; n++) { const a = Math.pow(n, -1.15) * (1 + .7 * Math.exp(-((n - 3) ** 2) / 3) + .35 * Math.exp(-((n - 7) ** 2) / 6)) * (n % 2 ? 1 : .8), ph = rnd() * Math.PI * 2; re[n] = a * Math.cos(ph); im[n] = a * Math.sin(ph); }
    return ac.createPeriodicWave(re, im);
  }
  function audioOn(G) {
    if (G.au || G.muted) return;
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)(), comp = ac.createDynamicsCompressor(), out = ac.createGain();
      comp.threshold.value = -18; comp.ratio.value = 3.5; comp.knee.value = 12; out.gain.value = .26;
      // the whole mix is tamed at the top: no piercing highs
      const tame = ac.createBiquadFilter(); tame.type = "highshelf"; tame.frequency.value = 4200; tame.gain.value = -10;
      out.connect(tame); tame.connect(comp); comp.connect(ac.destination);
      const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0); let b0 = 0; for (let i = 0; i < d.length; i++) { b0 = .98 * b0 + .02 * (Math.random() * 2 - 1); d[i] = (Math.random() * 2 - 1) * .5 + b0 * 4; }
      const noise = () => { const n = ac.createBufferSource(); n.buffer = buf; n.loop = true; n.start(); return n; };
      const filt = (type, f, q, gn) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q) x.Q.value = q; if (gn != null) x.gain.value = gn; return x; };
      const gain = v => { const g = ac.createGain(); g.gain.value = v; return g; };
      const wave = engineWave(ac), EN = engineOf(G.opts.year);
      // engine: main order, half order (body), 1.5 order (growl) -> soft saturation -> body boost -> low-pass that opens with load
      const shaper = ac.createWaveShaper(), curve = new Float32Array(2048); for (let i = 0; i < 2048; i++) { const x = i / 1024 - 1; curve[i] = Math.tanh(x * 1.5) / Math.tanh(1.5); } shaper.curve = curve; shaper.oversample = "2x";
      const pre = gain(.9), body = filt("peaking", 220, 1, 4), eLP = filt("lowpass", 2000, .6), eng = gain(0);
      const voices = [[1, .55], [.5, .28], [1.5, .12], [2, .1]].map(([mul, g]) => { const o = ac.createOscillator(); o.setPeriodicWave(wave); const gg = gain(g); o.connect(gg); gg.connect(pre); o.start(); return { o, mul, g: gg }; });
      pre.connect(shaper); shaper.connect(body); body.connect(eLP); eLP.connect(eng); eng.connect(out);
      // intake / exhaust breath: noise around the firing frequency
      const rasp = noise(), rBP = filt("bandpass", 600, 1.2), rG = gain(0); rasp.connect(rBP); rBP.connect(rG); rG.connect(out);
      // turbo (and MGU-H) whistle: quiet, only on turbo engines
      const tw = ac.createOscillator(); tw.type = "sine"; const twG = gain(0); tw.connect(twG); twG.connect(out); tw.start();
      // tyre squeal, kerb rumble, wind, rain
      const sq = noise(), sqBP = filt("bandpass", 1000, 6), sqG = gain(0); sq.connect(sqBP); sqBP.connect(sqG); sqG.connect(out);
      const kb = noise(), kbLP = filt("lowpass", 140), kbG = gain(0), kbLfo = ac.createOscillator(), kbAmt = gain(0); kbLfo.frequency.value = 26; kb.connect(kbLP); kbLP.connect(kbG); kbLfo.connect(kbAmt); kbAmt.connect(kbG.gain); kbG.connect(out); kbLfo.start();
      const wd = noise(), wdLP = filt("lowpass", 600), wdG = gain(0); wd.connect(wdLP); wdLP.connect(wdG); wdG.connect(out);
      const rn = noise(), rnHP = filt("bandpass", 2500, .5), rnG = gain(G.wet ? .05 : 0); rn.connect(rnHP); rnHP.connect(rnG); rnG.connect(out);
      // other cars: the same kind of engine, filtered by distance, with Doppler and panning
      const ovPre = gain(1), ov = [[1, .5], [.5, .3]].map(([mul, g]) => { const o = ac.createOscillator(); o.setPeriodicWave(wave); const gg = gain(g); o.connect(gg); gg.connect(ovPre); o.start(); return { o, mul }; });
      const ovLP = filt("lowpass", 1400, .5), ovG = gain(0), ovP = ac.createStereoPanner ? ac.createStereoPanner() : null; ovPre.connect(ovLP); ovLP.connect(ovG); if (ovP) { ovG.connect(ovP); ovP.connect(out); } else ovG.connect(out);
      // the radio: static under the engineer's voice
      const st = noise(), stBP = filt("bandpass", 1800, .8), stG = gain(0); st.connect(stBP); stBP.connect(stG); stG.connect(comp);
      // the crowd: a soft roar by the grandstands that swells on overtakes and at the finish
      const cr = noise(), crBP = filt("bandpass", 650, .45), crG = gain(0); cr.connect(crBP); crBP.connect(crG); crG.connect(out);
      // each engine maker sounds a little different (pitch and how much growl)
      let eh = 7; for (const ch of String(G.opts.engine || (G.opts.look && G.opts.look.name) || "")) eh = (eh * 31 + ch.charCodeAt(0)) >>> 0;
      const pm = 1 + ((eh % 9) - 4) * .008; voices.forEach((v, i) => { if (i === 2) v.g && v.g.gain && (v.g.gain.value *= .7 + (eh % 5) * .15); });
      G.au = { ac, out, voices, eLP, eng, rBP, rG, tw, twG, sqG, sqBP, kbG, kbAmt, wdG, ov, ovG, ovP, ovLP, gear: 0, cut: 0, buf, EN, stG, jit: 0, rnG, crG, pm };
    } catch (e) { G.au = null; }
  }
  // a one-off hit: a thump and a crunch
  function audioHit(G, k) {
    const A = G.au; if (!A) return; const ac = A.ac, t = ac.currentTime, n = ac.createBufferSource(); n.buffer = A.buf;
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 400 + 1800 * k; const g = ac.createGain(); g.gain.setValueAtTime(.8 * (.4 + k), t); g.gain.exponentialRampToValueAtTime(.001, t + .25 + k * .5);
    n.connect(lp); lp.connect(g); g.connect(A.out); n.start(t); n.stop(t + 1);
  }
  // a wheel gun: a sharp, buzzy rattle
  function audioGun(A) {
    const ac = A.ac, t = ac.currentTime, n = ac.createBufferSource(); n.buffer = A.buf; const hp = ac.createBiquadFilter(); hp.type = "bandpass"; hp.frequency.value = 2600 + Math.random() * 900; hp.Q.value = 2.5;
    const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.22, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + .05);
    n.connect(hp); hp.connect(g); g.connect(A.out); n.start(t, Math.random()); n.stop(t + .08);
  }
  // a pop on the overrun: a short, dull bang
  function audioPop(A, k) {
    const ac = A.ac, t = ac.currentTime, n = ac.createBufferSource(); n.buffer = A.buf; const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700 + Math.random() * 500;
    const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.35 * k, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + .06 + Math.random() * .05);
    n.connect(lp); lp.connect(g); g.connect(A.out); n.start(t, Math.random()); n.stop(t + .2);
  }
  function audioTick(G) {
    const A = G.au; if (!A) return;
    const c = G.car, g = gearOf(G), t = A.ac.currentTime, thr = G.paused ? 0 : (c.thr || 0), EN = A.EN;
    // gear changes: a seamless-shift cut on the way up, a blip on the way down
    if (g.gear !== A.gear) { const up = g.gear > A.gear; A.gear = g.gear; A.cut = t + (up ? .045 : .08); if (!up && c.v > 15) A.blip = t + .1; }
    const rpm = c.rev ? .2 + Math.min(.3, Math.abs(c.vr || 0) / 20) : c.pit || G.limiter ? .4 + Math.sin(t * 30) * .02 : G.held && (G.phase === "lights" || G.phase === "prestart") ? .5 + thr * .3 : g.rpm;
    A.jit += (Math.random() - .5) * .004; A.jit *= .9;
    const rev = EN.lo + (EN.hi - EN.lo) * U.clamp(rpm + (A.blip > t ? .08 : 0), 0, 1.02), f = rev / 60 * EN.per * (1 + A.jit) * (A.pm || 1);
    A.voices.forEach(v => v.o.frequency.setTargetAtTime(f * v.mul, t, A.cut > t ? .008 : .02));
    const load = A.cut > t ? .3 : .3 + .7 * thr, ins = G.cam === "cockpit" || G.cam === "tcam";
    A.eng.gain.setTargetAtTime(G.paused ? 0 : (.28 + .42 * load) * (G.radioOn ? .55 : 1), t, A.cut > t ? .01 : .03);
    // brighter when it's working, but capped well below the harsh range (and lower for the screaming engines)
    A.eLP.frequency.setTargetAtTime(Math.min(f * (3 + 4 * load), (EN.per >= 5 ? 3800 : 4600) * (ins ? .85 : 1)), t, .04);
    A.rBP.frequency.setTargetAtTime(f * 1.6, t, .03); A.rG.gain.setTargetAtTime(G.paused ? 0 : (.02 + .06 * thr * rpm) * (G.radioOn ? .5 : 1), t, .05);
    A.tw.frequency.setTargetAtTime(1800 + rpm * 1400 + (G.boost ? 400 : 0), t, .08); A.twG.gain.setTargetAtTime(G.paused ? 0 : EN.turbo * (.002 + .006 * thr) * Math.min(1, c.v / 40), t, .15);
    // pops and crackles when you lift at high revs
    if (!G.paused && thr < .1 && rpm > .5 && c.v > 25 && Math.random() < .12) audioPop(A, .6 + Math.random() * .4);
    const sl = Math.min(1, (c.scrub || 0) * 1.6 + (c.lock ? .7 : 0) + (c.spinR ? .6 : 0));
    A.sqG.gain.setTargetAtTime(G.paused ? 0 : sl * .12, t, .04); A.sqBP.frequency.setTargetAtTime(900 + sl * 300 + (c.lock ? 200 : 0), t, .05);
    A.kbAmt.gain.setTargetAtTime(c.kerb && !G.paused ? .45 : 0, t, .02); A.kbG.gain.setTargetAtTime(c.kerb && !G.paused ? .25 : 0, t, .02);
    if (A.rnG && G.wx) A.rnG.gain.setTargetAtTime(G.paused ? 0 : G.wx.rain * .09, t, .4);
    A.wdG.gain.setTargetAtTime(G.paused ? 0 : Math.min(.16, (c.v / 85) ** 2 * .16) + (c.off > .1 && c.v > 10 ? .08 : 0), t, .1);
    // the nearest rival: louder as they close, pitch bent by the Doppler effect
    let best = null, bd = 1e9; G.ai.forEach(a => { if (a.dnf) return; const dd = Math.hypot(a.x - c.x, a.y - c.y); if (dd < bd) { bd = dd; best = a; } });
    if (best && bd < 90 && !G.paused) {
      const dx = best.x - c.x, dy = best.y - c.y, ux = dx / (bd || 1), uy = dy / (bd || 1), vr = (Math.cos(best.h) * best.v - Math.cos(c.h) * c.v) * ux + (Math.sin(best.h) * best.v - Math.sin(c.h) * c.v) * uy;
      const fo = (EN.lo + (EN.hi - EN.lo) * U.clamp(.35 + best.v / 95 * .6, 0, 1)) / 60 * EN.per * 343 / (343 + vr);
      A.ov.forEach(v => v.o.frequency.setTargetAtTime(fo * v.mul, t, .04)); A.ovLP.frequency.setTargetAtTime(600 + 2200 * (1 - bd / 90), t, .05);
      A.ovG.gain.setTargetAtTime(.2 * (1 - bd / 90) ** 2, t, .06);
      if (A.ovP) A.ovP.pan.setTargetAtTime(U.clamp(-dx * Math.sin(c.h) + dy * Math.cos(c.h), -8, 8) / 8, t, .06);
    } else A.ovG.gain.setTargetAtTime(0, t, .1);
    A.stG.gain.setTargetAtTime(G.radioOn && !G.paused ? .018 : 0, t, .05);
    // crowd near the start/finish straight (and wherever the big stands are), louder for a moment after big moments
    if (A.crG) { const len = G.tr.len, s0 = ((c.s % len) + len) % len, near = Math.min(s0, len - s0) < 380 ? 1 - Math.min(s0, len - s0) / 380 : 0, cheer = G.cheerT && G.clock - G.cheerT < 3 ? 1 - (G.clock - G.cheerT) / 3 : 0;
      A.crG.gain.setTargetAtTime(G.paused || G.mode !== "race" ? 0 : .02 + near * .05 + cheer * .07, t, .4); }
    // wheel guns in your pit stop
    if (c.pit && c.pit.ph === "stop" && !c.pit.garage && !G.paused) { const el = (c.pit.stop || 0) - (c.pit.t || 0); if (el < 2.2 && el > .15 && Math.random() < .45) audioGun(A); }
    if (G.hit && G.hit.t !== A.hitT) { A.hitT = G.hit.t; audioHit(G, G.hit.k); }
    A.out.gain.setTargetAtTime(G.muted || G.paused ? 0 : .26, t, .05);
  }
  function audioOff(G) { if (G && G.au) { try { G.au.ac.close(); } catch (e) {} G.au = null; } }
  function gearOf(G) { const gears = 8, st = G.m.vmax * 1.05 / gears, v = G.car.v, gear = Math.min(gears - 1, Math.floor(v / st)); return { gear, rpm: U.clamp((v - gear * st) / st, 0, 1), shown: v < 1 ? "N" : gear + 1 }; }

  // ---------- settings for driving (shared with the settings screen) ----------
  const CFG_DEF = { abs: true, tc: "full", brakeAssist: "auto", line: "auto", autoAero: "auto", wear: "normal", damage: "reduced", arrows: true, mfd: true, minimap: true, radio: true, units: "kmh", fov: 0, shake: true, cam: "chase", pitCam: true, pitMode: "auto", trackLimits: true, safetyCar: true, flashback: true, sectors: true, camDist: 0, camH: 0, voice: true, teamRadio: true };
  const cfgNow = () => Object.assign({}, CFG_DEF, (GP.settings().f1 || {}));

  // ---------- the session: practice, qualifying laps or a race ----------
  // opts: {mode:"practice"|"quali"|"race", circuit, lenKm, car, col, driverName, title, wet, diff, max (quali laps), laps (race), fullLaps,
  //        tyre (your starting compound), boxI (your pit box), grid (race: [{d, ab, name, col, car, pace, tyre, ti, mine}]), neutral, onDone}
  let G = null, raf = 0;
  const keys = {}, keys2 = {}, pad = { prev: [] };
  const KEY = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };
  const MFD_PAGES = ["TYRES", "ENERGY", "CAR", "PIT"];
  function act(name) {
    if (!G) return;
    if (name === "start") { if (G.phase === "ready") { audioOn(G); begin(); } return; }
    if (name === "aero") { if (G.tr.zones[G.car.idx] && !G.slm) G.slm = true; else if (G.slm) G.slm = false; else flash(G, "Straight Line Mode only works in the blue zones"); }
    if (name === "ot") {
      const lap = Math.floor(G.car.dist / G.tr.len);
      if (G.noHyb) { flash(G, "No hybrid boost on this era of car"); return; }
      if (G.mode !== "race" || G.otLap !== lap) { flash(G, "Overtake unlocks when you're within 1 s of the car ahead at the line"); return; }
      if (G.bat < .05) { flash(G, "No battery left"); return; }
      G.boost = !G.boost; if (G.boost) radio(G, "Overtake on. Go, go.", 2);
    }
    if (name === "box" && G.mode === "race" && !G.car.pit) { G.boxReq = !G.boxReq; radio(G, G.boxReq ? `Box, box. ${TY[G.next].n}s${G.dmg.fw > .15 ? " and a new front wing" : ""}${G.dmg.rw > .2 ? " and a new rear wing" : ""} ready.` : "Okay, staying out.", 3); }
    if (name === "tyre" && G.mode === "race" && (G.wx || !G.wet)) { const o = G.wx ? ["S", "M", "H", "I", "W"] : ["S", "M", "H"]; G.next = o[(o.indexOf(G.next) + 1) % 3]; radio(G, `Copy, ${TY[G.next].n}s for the stop.`, 2); }
    if (name === "cam") { G.cam = CAMS[(CAMS.indexOf(G.cam) + 1) % CAMS.length]; if (!window.THREE && G.cam !== "top") G.cam = "top"; G.view = G.cam === "top" ? "2d" : "3d"; syncView(); flash(G, CAM_N[G.cam], "", 1); }
    if (name === "mfd") { G.mfdP = (G.mfdP + 1) % MFD_PAGES.length; G.cfg.mfd = true; }
    if (name === "reset" && G.phase === "run" && !G.car.pit) resetCar(G);
    if (name === "limiter" && G.mode === "race") { G.limiter = !G.limiter; flash(G, G.limiter ? "PIT LIMITER ON" : "Limiter off", G.limiter ? "go" : "", 1.2); }
    if (name === "pause") { if (G.paused) resume(); else if (["run", "lights", "count", "form", "preform", "prestart"].includes(G.phase)) pauseMenu(); }
  }
  // ---------- telemetry ----------
  // every 5 m of every lap: speed, throttle, brake, gear, steering, lateral and longitudinal g, time
  function telRecord(G) {
    const c = G.car, tr = G.tr, T = G.tel || (G.tel = { laps: [], cur: [], lap: Math.floor(c.dist / tr.len), t0: G.clock, lastD: -9, top: 0 });
    const lap = Math.floor(c.dist / tr.len), d = ((c.dist % tr.len) + tr.len) % tr.len;
    if (lap !== T.lap) {
      if (lap > T.lap && T.cur.length > tr.len / 5 * .8 && !T.dirty) T.laps.push({ n: T.lap + 1, t: G.clock - T.t0, s: T.cur, top: T.top });
      if (T.laps.length > 30) T.laps.shift();
      T.lap = lap; T.cur = []; T.t0 = G.clock; T.lastD = -9; T.dirty = !!c.pit; T.top = 0;
    }
    if (c.pit) T.dirty = true;
    if (d - T.lastD >= 5 || d < T.lastD) { T.lastD = d; const g = gearOf(G); T.cur.push([d, c.v * 3.6, c.thr || 0, c.brk || 0, g.gear + 1, c.steer || 0, (c.ay || 0) / 9.81, (c.ax || 0) / 9.81, G.clock - T.t0]); T.top = Math.max(T.top, c.v * 3.6); }
  }
  // value of channel k at distance d (samples are in distance order)
  const telAt = (s, d, k) => { let lo = 0, hi = s.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m][0] <= d) lo = m; else hi = m; } const a = s[lo], b = s[hi], f = b[0] > a[0] ? U.clamp((d - a[0]) / (b[0] - a[0]), 0, 1) : 0; return a[k] + (b[k] - a[k]) * f; };
  function telView(G) {
    const T = G.tel; if (!T || !T.laps.length) { flash(G, "Telemetry appears after your first full lap", "", 2.5); return; }
    const wasPaused = G.paused; if (!G.paused && G.phase === "run") { G.paused = true; if (G.au) G.au.out.gain.setTargetAtTime(0, G.au.ac.currentTime, .05); }
    const best = T.laps.reduce((a, b) => b.t < a.t ? b : a), sel = G.telSel || (G.telSel = { a: T.laps.length - 1, b: T.laps.indexOf(best) });
    const A = T.laps[Math.min(sel.a, T.laps.length - 1)], B = T.laps[Math.min(sel.b, T.laps.length - 1)], len = G.tr.len, col = (G.opts.look && G.opts.look.col) || G.col;
    const sect = L => [1, 2, 3].map(k => { const d = len * k / 3 - 1; return telAt(L.s, d, 8); }).map((t, i, a) => i ? t - a[i - 1] : t);
    const sa = sect(A), sb = sect(B), avg = (L, k) => L.s.reduce((x, r) => x + r[k], 0) / L.s.length;
    let el = document.getElementById("ptTel"); if (!el) { el = document.createElement("div"); el.id = "ptTel"; el.className = "f1-tel"; document.getElementById("ptw").appendChild(el); }
    const lapBtn = (key, i) => `<button class="${(key === "a" ? sel.a : sel.b) === i ? "on" : ""}" data-a="trk:telsel" data-k="${key}" data-i="${i}">L${T.laps[i].n}${T.laps[i] === best ? "★" : ""}</button>`;
    el.innerHTML = `<div class="tel-h"><b>📈 TELEMETRY</b><span>${U.esc(G.opts.title || "")}</span><div class="grow"></div><button class="pt-go ghost sm" data-a="trk:telx">Close</button></div>
      <div class="tel-pick"><span style="color:${col}">■ Lap A</span><div class="seg">${T.laps.map((_, i) => lapBtn("a", i)).join("")}</div><span style="color:#e5e7eb;margin-left:14px">■ Lap B</span><div class="seg">${T.laps.map((_, i) => lapBtn("b", i)).join("")}</div></div>
      <div class="tel-stats">${[["Lap", fmt(A.t), fmt(B.t)], ["Sector 1", sa[0].toFixed(3), sb[0].toFixed(3)], ["Sector 2", sa[1].toFixed(3), sb[1].toFixed(3)], ["Sector 3", sa[2].toFixed(3), sb[2].toFixed(3)], ["Top speed", Math.round(A.top) + " km/h", Math.round(B.top) + " km/h"], ["Full throttle", Math.round(A.s.filter(r => r[2] > .95).length / A.s.length * 100) + "%", Math.round(B.s.filter(r => r[2] > .95).length / B.s.length * 100) + "%"], ["Braking", Math.round(A.s.filter(r => r[3] > .1).length / A.s.length * 100) + "%", Math.round(B.s.filter(r => r[3] > .1).length / B.s.length * 100) + "%"]]
        .map(([k, a, b]) => `<div><span>${k}</span><b style="color:${col}">${a}</b><b>${b}</b></div>`).join("")}</div>
      <canvas id="telC" width="1800" height="1040"></canvas>`;
    const cv = document.getElementById("telC"), x = cv.getContext("2d"), W = cv.width, H = cv.height, L = 120, R = 40, pw = W - L - R;
    x.fillStyle = "#0b0e14"; x.fillRect(0, 0, W, H); x.font = "600 22px -apple-system,Arial"; x.lineJoin = "round";
    const panels = [["SPEED km/h", 1, 0, 360, 300], ["DELTA s (A − B)", -1, -1.5, 1.5, 150], ["THROTTLE / BRAKE %", 2, 0, 1, 150], ["GEAR", 4, 1, 8, 120], ["STEERING", 5, -1, 1, 120]];
    let y = 20;
    // turns along the bottom
    panels.forEach(([name, k, lo, hi, h]) => {
      x.fillStyle = "#11151d"; x.fillRect(L, y, pw, h); x.strokeStyle = "#232a36"; x.lineWidth = 1; for (let g = 1; g < 4; g++) { x.beginPath(); x.moveTo(L, y + h * g / 4); x.lineTo(L + pw, y + h * g / 4); x.stroke(); }
      [1, 2].forEach(q => { x.strokeStyle = "#3b4454"; x.setLineDash([8, 8]); x.beginPath(); x.moveTo(L + pw * q / 3, y); x.lineTo(L + pw * q / 3, y + h); x.stroke(); x.setLineDash([]); });
      x.fillStyle = "#94a3b8"; x.fillText(name, 8, y + 26);
      const Y = v => y + h - (U.clamp(v, lo, hi) - lo) / (hi - lo) * h, X = d => L + d / len * pw;
      const line = (S, kk, c, w) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); S.forEach((r, i) => { const px = X(r[0]), py = Y(r[kk]); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); };
      if (k === -1) { x.strokeStyle = "#475569"; x.beginPath(); x.moveTo(L, Y(0)); x.lineTo(L + pw, Y(0)); x.stroke(); x.strokeStyle = col; x.lineWidth = 3; x.beginPath(); A.s.forEach((r, i) => { const dv = r[8] - telAt(B.s, r[0], 8); const px = X(r[0]), py = Y(dv); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); x.fillStyle = "#64748b"; x.textAlign = "right"; x.fillText("A slower ↑", L + pw - 8, y + 24); x.fillText("A faster ↓", L + pw - 8, y + h - 8); x.textAlign = "left"; }
      else if (k === 2) { line(B.s, 2, "rgba(229,231,235,.55)", 2); line(A.s, 2, "#22c55e", 3); line(A.s, 3, "#ef4444", 3); }
      else { line(B.s, k, "rgba(229,231,235,.75)", 2.5); line(A.s, k, col, 3.5); }
      y += h + 26;
    });
    // G-G diagram for lap A
    const gx = L + pw - 250, gy = 20, gs = 240; x.fillStyle = "rgba(11,14,20,.85)"; x.fillRect(gx, gy, gs, gs); x.strokeStyle = "#334155"; [1, 2, 3, 4, 5].forEach(gg => { x.beginPath(); x.arc(gx + gs / 2, gy + gs / 2, gg / 6 * gs / 2, 0, 7); x.stroke(); });
    x.fillStyle = col; A.s.forEach(r => { x.fillRect(gx + gs / 2 + r[6] / 6 * gs / 2 - 2, gy + gs / 2 - r[7] / 6 * gs / 2 - 2, 4, 4); }); x.fillStyle = "#94a3b8"; x.fillText("G-G (6 g)", gx + 8, gy + 26);
    el.style.display = "flex"; el.dataset.paused = wasPaused ? "1" : "";
  }
  GP.on("trk:tel", () => G && telView(G));
  GP.on("trk:telx", () => { const el = document.getElementById("ptTel"); if (el) { el.style.display = "none"; if (!el.dataset.paused && G && G.phase === "run" && !document.querySelector("#ptCenter.pause")) G.paused = false; } });
  GP.on("trk:telsel", el => { if (!G || !G.telSel) return; G.telSel[el.dataset.k] = +el.dataset.i; telView(G); });
  // pause menu (Esc / Menu button): resume, restart, retire, quit
  const V3ok = () => !!(G && G.V && G.V.P);
  function pauseMenu(title, sub) {
    G.paused = true; hushRadio(); if (G.au) G.au.out.gain.setTargetAtTime(0, G.au.ac.currentTime, .05);
    const race = G.mode === "race";
    centerCard(`<div class="pt-title">${title || "Paused"}</div>${sub ? `<div class="pt-meta">${sub}</div>` : `<div class="pt-meta">${U.esc(G.opts.title || "")}${race ? ` · lap ${Math.min(G.laps, Math.floor(G.car.dist / G.tr.len) + 1)} of ${G.laps}` : ""}${G.pen ? ` · +${G.pen} s in penalties` : ""}</div>`}
      <div class="pt-menu"><button class="pt-go" data-a="trk:resume">${title ? "Carry on" : "Resume"}</button>${G.cfg.flashback !== false && G.fb && G.fb.length > 1 ? `<button class="pt-go ${title ? "" : "ghost"}" data-a="trk:fb">⏪ Flashback</button>` : ""}<button class="pt-go ghost" data-a="trk:replay">▶ Replay</button><button class="pt-go ghost" data-a="trk:tel">📈 Telemetry</button>${GP.Board && G.tr.real ? `<button class="pt-go ghost" data-a="trk:board">🏆 Leaderboard</button>` : ""}<button class="pt-go ghost" data-a="trk:setup">🔧 Car setup</button><button class="pt-go ghost" data-a="trk:retry">↺ Restart ${race ? "race" : "session"}</button>${race ? `<button class="pt-go ghost" data-a="trk:retire">🏳 Retire</button>` : `<button class="pt-go ghost" data-a="trk:garage">🔧 Back to the pits${G.terminal ? " (new car)" : ""}</button>`}${race && V3ok() ? `<button class="pt-go ghost" data-a="trk:tv">📺 ${G.tv && G.tv.on ? "Take back control" : "Watch as a TV broadcast"}</button>` : ""}<button class="pt-go ghost" data-a="trk:quit">Quit to menu</button><button class="pt-go ghost" data-a="bug:open">🐞 Report a bug</button></div>
      <div class="pt-meta" style="font-size:12px;opacity:.7">Esc to resume</div>`);
    document.getElementById("ptCenter").classList.add("pause");
  }
  function resume() { if (!G) return; G.paused = false; centerCard(""); const el = document.getElementById("ptCenter"); if (el) el.classList.remove("pause"); }
  // too much damage to go on: the F1 games' "terminal damage" choice
  const terminal = D => Math.max(...D.susp) >= .95 || D.floor >= .95 || (D.fw >= .9 && D.rw >= .9) || (D.punct >= 0 && Math.max(...D.susp) >= .7);
  function retire(why) {
    if (!G || G.mode !== "race") return; resume(); G.retired = why || "Retired"; G.retLap = Math.floor(G.car.dist / G.tr.len) + 1; endRace();
  }
  document.addEventListener("keydown", e => {
    if (!G) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; // typing in a box (e.g. a bug report) never drives the car
    if (G.p2 && e.code.startsWith("Arrow")) { keys2[KEY[e.code]] = true; e.preventDefault(); audioOn(G); return; }
    if (G.p2 && (e.code === "Slash" || e.code === "ShiftRight") && !e.repeat) { e.preventDefault(); p2Box(G); return; }
    if (KEY[e.code]) { keys[KEY[e.code]] = true; e.preventDefault(); audioOn(G); if (G.phase === "ready") begin(); }
    if (e.code === "KeyB") { keys.lookB = true; G.lookBack = true; e.preventDefault(); }
    if (e.repeat) return;
    if (G.replay) { if (e.code === "Space") { e.preventDefault(); if (!G.replay.play && G.replay.i >= G.rp.frames.length - 1) G.replay.i = 0; G.replay.play = !G.replay.play; replayUI(G); } if (e.code === "Escape") { e.preventDefault(); replayClose(G); } if (e.code === "KeyH") { const w = document.getElementById("ptw"); if (w) w.classList.toggle("noui"); } if (e.code === "ArrowLeft") G.replay.i = Math.max(0, G.replay.i - 40); if (e.code === "ArrowRight") G.replay.i = Math.min(G.rp.frames.length - 1, G.replay.i + 40); return; }
    if (e.code === "KeyQ" || e.code === "KeyV") { e.preventDefault(); askMenu(G); return; }
    if (!G.askOpen && G.reply && G.clock < G.reply.until && /^Digit[1-3]$/.test(e.code)) { e.preventDefault(); replyPick(G, +e.code.slice(5) - 1); return; }
    if (G.askOpen && /^Digit[1-8]$/.test(e.code)) { e.preventDefault(); answer(G, ASK[+e.code.slice(5) - 1][0]); return; }
    if (e.code === "KeyF" || e.code === "Backspace") { e.preventDefault(); if (G.phase === "run") flashback(G); return; }
    const map = { KeyR: "reset", KeyC: "cam", KeyE: "aero", ShiftLeft: "ot", ShiftRight: "ot", KeyO: "ot", KeyP: "box", KeyT: "tyre", Tab: "mfd", KeyL: "limiter", Escape: "pause" };
    if (map[e.code]) { e.preventDefault(); act(map[e.code]); }
    if (e.code === "KeyM") { G.muted = !G.muted; if (G.muted) audioOff(G); }
    if ((e.code === "Space" || e.code === "Enter") && G.phase === "ready") { e.preventDefault(); act("start"); }
    if (e.code === "Enter" && (G.phase === "form" || G.phase === "preform")) { e.preventDefault(); formEnd(G); return; }
    if ((e.code === "Enter" || e.code === "Escape") && G.show) { e.preventDefault(); showEnd(G); return; }
  });
  document.addEventListener("keyup", e => { if (!G) return; if (G && G.p2 && e.code.startsWith("Arrow")) { keys2[KEY[e.code]] = false; e.preventDefault(); return; } if (KEY[e.code]) { keys[KEY[e.code]] = false; e.preventDefault(); } if (e.code === "KeyB") { keys.lookB = false; G.lookBack = false; } });
  // controller: left stick steers, triggers are throttle and brake; A start, Y aero, LB overtake, X box, RB camera, B reset, L3 look back, D-pad MFD
  // ---------- touch controls (phones and tablets) ----------
  // Left thumb: drag left and right anywhere in the bottom-left to steer (it springs back when you let go).
  // Right thumb: brake and throttle pedals. Small buttons along the top for pause, camera, Straight Line Mode, Overtake and box.
  const isTouch = () => { try { return matchMedia("(pointer: coarse)").matches || (navigator.maxTouchPoints > 1 && !matchMedia("(pointer: fine)").matches); } catch (e) { return false; } };
  function touchControls(G) {
    const w = document.getElementById("ptw"); if (!w) return; w.classList.add("touch");
    const el = document.createElement("div"); el.id = "ptTouch"; el.className = "pt-touch";
    el.innerHTML = `<div class="tc-steer" id="tcSteer"><i id="tcKnob"></i><span>◀ steer ▶</span></div><div class="tc-btns"><button data-k="pause">II</button><button data-k="cam">📷</button><button data-k="aero">SLM</button>${G.mode === "race" ? `<button data-k="ot">⚡</button><button data-k="box">BOX</button>` : ""}</div>
      <div class="tc-ped"><button class="tc-brk" id="tcBrk">BRAKE</button><button class="tc-thr" id="tcThr">GAS</button></div>`;
    w.appendChild(el);
    const T = G.touchIn = { on: false, sx: 0, thr: 0, brk: 0 }, st = el.querySelector("#tcSteer"), knob = el.querySelector("#tcKnob"); let sid = null, x0 = 0;
    const upd = () => { T.on = !!(sid != null || T.thr || T.brk); knob.style.transform = `translateX(${T.sx * 70}px)`; };
    st.addEventListener("pointerdown", e => { e.preventDefault(); sid = e.pointerId; x0 = e.clientX; st.setPointerCapture(e.pointerId); audioOn(G); if (G.phase === "ready") act("start"); upd(); });
    st.addEventListener("pointermove", e => { if (e.pointerId !== sid) return; T.sx = U.clamp((e.clientX - x0) / 90, -1, 1); upd(); });
    const end = e => { if (e.pointerId !== sid) return; sid = null; T.sx = 0; upd(); }; st.addEventListener("pointerup", end); st.addEventListener("pointercancel", end);
    [["tcThr", "thr"], ["tcBrk", "brk"]].forEach(([id, k]) => { const b = el.querySelector("#" + id);
      b.addEventListener("pointerdown", e => { e.preventDefault(); b.setPointerCapture(e.pointerId); T[k] = 1; b.classList.add("on"); audioOn(G); if (G.phase === "ready") act("start"); upd(); });
      const off = () => { T[k] = 0; b.classList.remove("on"); upd(); }; b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off); });
    el.querySelectorAll(".tc-btns button").forEach(b => b.addEventListener("pointerdown", e => { e.preventDefault(); act(b.dataset.k); }));
  }
  function pollPad(G) {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    if (G.p2) { const p2p = pads.length >= 2 ? pads[1] : pads[0]; G.p2.pad = p2p ? padAxes(p2p) : null;
      if (p2p) { const b2 = !!(p2p.buttons[2] && p2p.buttons[2].pressed); if (b2 && !G.p2.padBox) p2Box(G); G.p2.padBox = b2; }
      if (pads.length < 2) { G.pad = null; return; } }
    const gp = pads[0] || null; if (!gp) { G.pad = G.touchIn && G.touchIn.on ? G.touchIn : null; return; }
    const { sx, thr, brk } = padRead(gp, G.cfg);
    rumble(G, gp);
    const btn = i => gp.buttons[i] && gp.buttons[i].pressed;
    [[0, "start"], [3, "aero"], [4, "ot"], [2, "box"], [5, "cam"], [1, "reset"], [15, "mfd"], [14, "tyre"], [8, "limiter"], [9, "pause"]].forEach(([i, a]) => { if (btn(i) && !pad.prev[i]) { audioOn(G); act(a); } pad.prev[i] = btn(i); });
    G.lookBack = !!keys.lookB || btn(10) || btn(11);
    G.pad = (sx || thr > .03 || brk > .03 || G.pad) ? { sx, thr, brk } : null;
  }
  // Controller and wheel tuning (Settings): steering deadzone, sensitivity and linearity; a wheel's pedals can be
  // read from its axes instead of the triggers.
  function padRead(gp, cfg) {
    cfg = cfg || {}; const dz = cfg.padDead != null ? cfg.padDead : .08, ex = cfg.padLin != null ? cfg.padLin : 1.4, sens = cfg.padSens != null ? cfg.padSens : 1;
    const ax = gp.axes[0] || 0, a = Math.abs(ax), sx = a < dz ? 0 : Math.sign(ax) * Math.min(1, Math.pow((a - dz) / (1 - dz), ex) * sens);
    let thr, brk;
    if (cfg.pedals === "axes") { const P = i => { const v = gp.axes[i]; return v == null ? 0 : U.clamp(cfg.pedInv === false ? (v + 1) / 2 : (1 - v) / 2, 0, 1); }; thr = P(cfg.thrAxis != null ? cfg.thrAxis : 2); brk = P(cfg.brkAxis != null ? cfg.brkAxis : 3); }
    else { thr = gp.buttons[7] ? gp.buttons[7].value : 0; brk = gp.buttons[6] ? gp.buttons[6].value : 0; }
    const pd = cfg.pedDead != null ? cfg.pedDead : .03; thr = thr < pd ? 0 : (thr - pd) / (1 - pd); brk = brk < pd ? 0 : (brk - pd) / (1 - pd);
    return { sx, thr, brk };
  }
  // controller rumble: kerbs, grass, lock-ups and wheelspin, and hits (where the controller and browser support it)
  function rumble(G, gp) {
    const va = gp.vibrationActuator; if (!va || !va.playEffect || G.cfg.rumble === false || G.paused || G.phase !== "run" && G.phase !== "form") return;
    const c = G.car, now = performance.now(); if (now - (G.rumT || 0) < 70) return; G.rumT = now;
    const hit = G.hit && G.clock - (G.lastHit || 0) < .25 ? 1 : 0, kerb = c.kerb ? .35 : 0, grass = c.grass ? .5 : 0, slip = (c.lock ? .45 : 0) + (c.spinR ? .35 : 0);
    const strong = Math.min(1, hit + grass * .6 + slip * .5), weak = Math.min(1, kerb + grass * .4 + slip * .4 + Math.min(.15, c.v / 600));
    if (strong < .05 && weak < .05) return;
    try { va.playEffect("dual-rumble", { duration: 90, strongMagnitude: strong * (G.cfg.rumbleK || 1), weakMagnitude: weak * (G.cfg.rumbleK || 1) }); } catch (e) { }
  }
  const padAxes = gp => { const { sx, thr, brk } = padRead(gp, G && G.cfg); return (sx || thr > .03 || brk > .03) ? { sx, thr, brk } : null; };
  // player 2's physics step, lap times and finish
  function p2Box(G) {
    const G2 = G.p2.G2; if (G.mode !== "race" || G2.car.pit || G.p2.fin != null) return;
    G2.boxReq = !G2.boxReq; flash(G2, G2.boxReq ? `Box this lap · ${TY[G2.next].n}s` : "Staying out", G2.boxReq ? "go" : "", 2);
  }
  function p2Step(G, h) {
    const P = G.p2, G2 = P.G2, c2 = G2.car, b2 = c2.dist; if (G.mode !== "race") return;
    let k2 = {}; if (G.phase === "run") { if (P.fin != null || P.botTest) { G2.bot = P.botTest || .55; k2 = botKeys(G2); } else if (0) { G2.bot = .55; k2 = botKeys(G2); } else k2 = (keys2.up || keys2.down || keys2.left || keys2.right || !P.pad) ? keys2 : P.pad; if (G2.assist && P.fin == null) k2 = assisted(G2, k2); }
    const sb2 = c2.s;
    if (c2.pit) { pitMove(G2, c2, h, true); G2.brT += (300 - G2.brT) * .2 * h; } else { step(G2, h, k2); contacts(G2); }
    if (G.phase !== "run" || P.fin != null) return;
    // player 2's pit stop (/ key or the X button): the game drives the pit lane, like player 1's automatic pits
    const ent = G.tr.len - PIT.inLen;
    if (!c2.pit && G2.boxReq && sb2 < ent && c2.s >= ent && c2.s - sb2 < 50) { if (G.laps - (Math.floor(c2.dist / G.tr.len) + 1) >= 1) pitEnter(G2, c2, true); else { G2.boxReq = false; flash(G2, "Last lap: staying out", "", 2); } }
    const l0 = Math.floor(b2 / G.tr.len), l1 = Math.floor(c2.dist / G.tr.len);
    if (l1 > l0 && l1 >= 1) { const t = G.raceT - P.lapStart; P.lapStart = G.raceT; P.laps.push(t); if (!P.best || t < P.best) P.best = t; flash(G2, `Lap ${fmt(t)}`, "", 2); }
    if (c2.dist >= G.laps * G.tr.len) { P.fin = G.raceT + (G2.pen || 0); flash(G2, "CHEQUERED FLAG", "go", 2); }
  }
  // split-screen drawing: player 1 on top, player 2 below; each view poses the scene for its own camera
  function renderSplit(V, G, W, H) {
    const P = G.p2, G2 = P.G2, R = V.P.renderer, cam = V.camera, hh = Math.floor(H / 2);
    if (V.spW !== W || V.spH !== H) { V.spW = W; V.spH = H; R.setSize(W, H, false); }
    V.noRender = true; render3D(V, G, W, hh); const s1 = { p: cam.position.clone(), q: cam.quaternion.clone(), f: cam.fov };
    const V2 = V.v2 || (V.v2 = Object.assign(Object.create(V), { car: V.p2mesh, hs: null, camG: null, tvCur: null, tvLook: null, rClock: null, skipAI: true, extra: () => {}, noRender: true }));
    render3D(V2, G2, W, hh); const s2 = { p: cam.position.clone(), q: cam.quaternion.clone(), f: cam.fov };
    R.setScissorTest(true);
    [[s1, H - hh, G.car, V.car], [s2, 0, G2.car, V.p2mesh]].forEach(([sn, y, c, mesh]) => {
      cam.position.copy(sn.p); cam.quaternion.copy(sn.q); cam.fov = sn.f; cam.aspect = W / hh; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      if (V.skyObj) V.skyObj.position.copy(cam.position); if (V.clouds) V.clouds.position.set(cam.position.x, 0, cam.position.z);
      if (V.sun) { V.sun.target.position.set(c.x, mesh.position.y, c.y); V.sun.position.copy(V.sun.target.position).addScaledVector(V.sunDir || (V.sunDir = V.sun.position.clone().normalize()), 220); V.sun.target.updateMatrixWorld(); }
      if (V.flare) V.flare.visible = false;
      R.setViewport(0, y, W, hh); R.setScissor(0, y, W, hh); R.render(V.scene, cam);
    });
    R.setScissorTest(false); R.setViewport(0, 0, W, H);
  }
  // the two players' own HUD strips
  function hudSplit(G) {
    const P = G.p2, G2 = P.G2, order = standingsNow(G).filter(x => !x.dnf), n = order.length, $ = id => document.getElementById(id);
    const one = (id, c, g, fin, laps, best, name, col, mine, msg) => {
      const el = $(id); if (!el) return; const pos = order.findIndex(x => mine ? x.mine : x.mine2) + 1, lap = Math.min(G.laps, Math.max(1, Math.floor(c.dist / G.tr.len) + 1)), gr = gearOf(g);
      const other = mine ? P.G2.car : G.car, gap = (other.dist - c.dist) / Math.max(25, c.v || 40);
      el.innerHTML = `<div class="sp-id"><i style="background:${col}"></i><b>${esc2(name)}</b></div><div class="sp-pos"><span>POS</span><b>P${pos}</b><em>/${n}</em></div><div class="sp-lap"><span>LAP</span><b>${lap}/${G.laps}</b></div>
        <div class="sp-gap"><span>${mine ? "P2" : "P1"}</span><b class="${gap > 0 ? "bad" : "ok"}">${gap > 0 ? "+" : "−"}${Math.abs(gap).toFixed(1)}s</b></div><div class="sp-best"><span>BEST</span><b>${best ? fmt(best) : "–"}</b></div><div class="sp-best"><span>TYRES</span><b style="color:${TY[g.tyre.c].c}">${g.tyre.c} ${Math.round(g.tyre.w * 100)}%${g.boxReq ? " · BOX" : ""}</b></div>
        <div class="grow"></div>${msg ? `<div class="sp-msg">${esc2(msg)}</div>` : ""}<div class="sp-gear">${c.rev ? "R" : gr.shown}</div><div class="sp-spd"><b>${Math.round(c.v * (G.cfg.units === "mph" ? 2.237 : 3.6))}</b><span>${G.cfg.units === "mph" ? "MPH" : "KM/H"}</span></div>${fin != null ? `<div class="sp-fin">FINISHED</div>` : ""}`;
    };
    const m1 = G.toast && G.toast.until > G.clock ? G.toast.txt : "", m2 = G2.hasOwnProperty("toast") && G2.toast && G2.toast.until > G.clock ? G2.toast.txt : "";
    one("sp1", G.car, G, G.myFin, G.lapsDone, G.best, G.opts.driverName || "Player 1", G.col, true, m1);
    one("sp2", G2.car, G2, P.fin, P.laps, P.best, P.g.name || "Player 2", P.g.col, false, m2);
  }
  const esc2 = s => U.esc(s);
  function resetCar(G) {
    const c = G.car, p = at(G.tr, c.s / G.tr.len); c.x = p.x; c.y = p.y; c.h = p.ang; c.v = 0; c.steer = 0; c.vy = 0; c.r = 0; c.ax = 0;
    flash(G, "↺ Reset"); if (G.mode !== "race" && G.lapOn) { G.lapOn = false; G.lapDirty = true; flash(G, "↺ Reset: this lap won't count"); }
  }
  function drive(opts) {
    if (GP.Showroom) GP.Showroom.stop();
    const tr = get(opts.circuit, opts.lenKm), m = carModel(opts.car || {}, opts.year), zones = zonesOf(tr), cfg = cfgNow();
    pitSet(tr);
    if (opts.wet) { m.grip *= .8; m.vmax *= .93; }
    const prof = bestLap(tr, m, zones), diff = opts.diff || "normal", mode = opts.mode || "quali";
    const laps = mode === "race" ? (opts.laps || 5) : 0;
    const easyish = diff === "easy" || diff === "normal";
    G = { tr, m, prof, opt: prof.T, col: opts.col || "#e10600", wet: opts.wet, mode, opts, diff, cfg, max: mode === "practice" ? Infinity : opts.max || 3, laps,
      lapsDone: [], best: null, lapOn: false, lapT: 0, cp: [0, 0, 0], splits: [], bestSplits: null, ghost: null, rec: [], clock: 0, raceT: 0,
      hints: cfg.line === "auto" ? easyish : cfg.line !== "off", lineMode: cfg.line === "corners" ? "corners" : "full",
      assist: cfg.brakeAssist === "auto" ? diff === "easy" : cfg.brakeAssist !== "off", assistLow: cfg.brakeAssist === "low",
      autoAero: cfg.autoAero === "auto" ? easyish : !!cfg.autoAero, harsh: diff === "legend",
      cam: window.THREE ? (cfg.cam === "top" ? "chase" : cfg.cam) : "top", view: window.THREE ? "3d" : "2d", phase: "ready", ai: [], held: true, shake: 0,
      bat: 1, slm: false, boost: false, otLap: -9, stops: 0, mfdP: 0, brT: 420, dmg: DMG0(), pen: 0, tl: 0, limiter: false, inPL: false, paused: false,
      pitManualOn: (opts.pitMode || cfg.pitMode) === "manual", aiLevel: opts.aiLevel != null ? opts.aiLevel : { easy: 60, normal: 80, hard: 95, legend: 105 }[diff] || 80,
      noAero: !!(opts.year && opts.year < 2011), noHyb: !!(opts.year && opts.year < 2009), drs: !!(opts.year && opts.year >= 2011 && opts.year < 2026),
      street: !!(opts.street || (GP.Env && GP.Env.get(tr.id).street)), tod: opts.tod || (GP.Env && GP.Env.get(tr.id).night ? "night" : "day"),
      fuel: mode === "race" ? 1 : mode === "quali" ? .12 : .5, fuelPerM: 1 / (tr.len * Math.max(1, laps)),
      tyre: newTyres(opts.wet ? "I" : (opts.tyre || (mode === "race" ? "M" : "S")), mode === "race" ? 82 : 90),
      // the tyres last about the same share of the race as in a full-length one (a stop is usually worth it from 5 laps up)
      wearPerM: 1 / (tr.len * Math.max(laps, 6) * .55) };
    if (opts.weather === "dyn" && !opts.wet) G.wx = wxPlan(mode === "race" ? laps : 8, prof.T);
    if (mode !== "race" && !opts.noGhost) { const gt = ghostLoad(G); if (gt) G.ghostMsg = gt; }
    G.next = nextTyre(G.tyre.c); G.wallOff = G.street ? 3.4 : 13;
    // your car
    const myGrid = mode === "race" ? opts.grid.findIndex(g => g.mine) : 0;
    const gridS = i => -(i * 8 + 12);
    if (mode === "race") {
      G.car = newCar(tr, m, ((gridS(myGrid) % tr.len) + tr.len) % tr.len); G.car.v = 0; G.car.dist = gridS(myGrid); G.myGrid = myGrid;
      const p = at(tr, G.car.dist / tr.len), sideOff = myGrid % 2 ? -2.4 : 2.4; G.car.x = p.x - Math.sin(p.ang) * sideOff; G.car.y = p.y + Math.cos(p.ang) * sideOff;
      const neutral = opts.neutral || 1.15, profCache = {}, meG = opts.grid[myGrid];
      G.car.boxI = meG.ti || 0;
      G.ai = opts.grid.map((g, i) => {
        if (g.mine || g.mine2) return null;
        const key = JSON.stringify(g.car || {}), mm = carModel(g.car || {}, opts.year); if (opts.wet) { mm.grip *= .8; mm.vmax *= .93; }
        const pr = profCache[key] || (profCache[key] = bestLap(tr, mm, zones));
        // lap time the sim expects from this car, relative to yours: you match your own sim pace by driving at the neutral ratio
        const target = G.opt * neutral * (g.pace && meG.pace ? g.pace / meG.pace : 1) * (1 + U.gauss() * .002);
        const k = pr.T / target;
        const lane = i % 2 ? -2.4 : 2.4, d = gridS(i), p = at(tr, d / tr.len);
        return { d: g.d, ab: g.ab, name: g.name, col: g.col, prof: pr, k, lane, laneT: lane, passT: 0, ph: Math.random() * 6, v: 0, dist: d, x: p.x - Math.sin(p.ang) * lane, y: p.y + Math.cos(p.ang) * lane, h: p.ang, fin: null,
          ty: { c: opts.wet ? "I" : (g.tyre || "M"), w: 0 }, stops: 0, ot: -9, boxI: g.ti || 0, team: (g.look && g.look.name) || g.team || "" };
      }).filter(Boolean);
    } else {
      // practice and qualifying start in your garage, like the F1 games: out of the box, down the pit lane, out lap
      const bi = opts.boxI || 0, sp0 = boxSp(bi), s0 = pitS(tr, sp0);
      G.car = newCar(tr, m, s0); G.car.v = 0; G.car.boxI = bi; G.car.dist = s0 > tr.len / 2 ? s0 - tr.len : s0; G.held = false; G.fromPits = true;
      if (opts.live && opts.grid) qsSetup(G, opts, zones);
    }
    G.all = G.ai.concat([G.car]); G.car.lane = myGrid % 2 ? -2.4 : 2.4;
    G.mBase = m; applySetup(G); planIncident(G);
    // split-screen: a second human car (arrow keys, or a controller). It runs on the same physics, with its own damage,
    // tyres and battery: a "view" of the game state that shares the track, the rivals and the clock.
    if (mode === "race" && opts.grid.some(g => g.mine2)) {
      const i2 = opts.grid.findIndex(g => g.mine2), g2 = opts.grid[i2], m2 = carModel(g2.car || {}, opts.year); if (opts.wet) { m2.grip *= .8; m2.vmax *= .93; }
      const car2 = newCar(tr, m2, ((gridS(i2) % tr.len) + tr.len) % tr.len); car2.v = 0; car2.dist = gridS(i2); const p = at(tr, car2.dist / tr.len), so = i2 % 2 ? -2.4 : 2.4;
      car2.x = p.x - Math.sin(p.ang) * so; car2.y = p.y + Math.cos(p.ang) * so; car2.lane = so; car2.boxI = g2.ti || 0;
      const G2 = Object.create(G); Object.assign(G2, { car: car2, m: m2, mBase: m2, prof: bestLap(tr, m2, zones), col: g2.col, dmg: DMG0(), tyre: newTyres(opts.wet ? "I" : "M", 82), bat: 1, slm: false, boost: false, brT: 420, pen: 0, tl: 0,
        limiter: false, inPL: false, cam: "chase", lookBack: false, shake: 0, isP2: true, terminal: false, bigCrash: false, su: SETUP_DEF, otLap: -9, hit: null, lastHit: 0, bot: 0, stuckT: 0, next: opts.wet ? "I" : "H", stops: 0, boxReq: false, pitManualOn: false });
      G2.ai = G.ai.concat([G.car]);
      G.p2 = { G2, g: g2, fin: null, laps: [], lapStart: 0, best: null, grid: i2 };
      G.all.push(car2); G.cfg.flashback = false;
    }
    if (G.fromPits) toGarage(G);
    const race = mode === "race", unit = cfg.units === "mph" ? "MPH" : "KM/H";
    const md = GP.modal(`<div class="pt-wrap" id="ptw">
        <canvas id="drv3" class="pt-layer"></canvas><canvas id="drv" class="pt-layer"></canvas>
        <div class="pt-top"><div class="pt-timer" id="ptTimer">0.000</div><div class="pt-sub" id="ptSub"></div><div class="pt-secs" id="ptSecs"></div><div class="pt-delta" id="ptDelta"></div></div><div class="f1-sc" id="ptSC"></div><div class="f1-wx" id="ptWx" hidden></div><div class="pt-stopbox" id="ptStop" hidden></div><div class="pt-gaps" id="ptGaps" hidden></div>
        <div class="pt-left" id="ptLeft"></div>
        <canvas id="ptMini" class="pt-mini" ${cfg.minimap ? "" : "hidden"}></canvas>
        <div class="f1-mfd" id="ptMfd" ${cfg.mfd ? "" : "hidden"}></div>
        <div class="f1-radio" id="ptRadio"></div><div class="f1-bc" id="ptBC"></div>
        <div class="f1-prox l" id="ptPxL"></div><div class="f1-prox r" id="ptPxR"></div><div class="f1-back" id="ptBack">◀ LOOKING BACK ▶</div>
        <div class="f1-dash">
          <div class="f1-revs" id="ptRevs">${"<i></i>".repeat(15)}</div>
          <div class="f1-main"><div class="f1-gear" id="ptGear">N</div><div class="f1-spd"><b id="ptSpd">0</b><span>${unit}</span></div></div>
          <div class="f1-row"><div class="f1-ers" ${G.noHyb ? 'style="visibility:hidden"' : ""}><span>ERS</span><div class="bar"><i id="ptBat"></i></div></div><span class="pill" id="ptAero">CORNER</span>${race && !G.noHyb ? `<span class="pill" id="ptOT">OVERTAKE</span>` : ""}</div>
        </div>
        ${race ? `<div class="f1-tyre" id="ptTyre"></div>` : ""}
        <div class="pt-toast" id="ptToast"></div><div class="f1-pit" id="ptPit"></div><div class="f1-fia" id="ptFia"></div>
        <div class="pt-lights" id="ptLights">${"<i></i>".repeat(5)}</div><div class="pt-form" id="ptForm" hidden></div>${G.p2 ? `<div class="sp-hud top" id="sp1"></div><div class="sp-hud bot" id="sp2"></div><div class="sp-line"></div>` : ""}
        <div class="pt-center" id="ptCenter"></div>
        <div class="pt-bar"><button data-a="trk:view">C · ${CAM_N[G.cam]}</button><label><input type="checkbox" id="drvhint" ${G.hints ? "checked" : ""}> Racing line</label><label><input type="checkbox" id="drvaero" ${G.autoAero ? "checked" : ""}> Auto aero</label><button data-a="trk:quit">${mode === "practice" ? "End session" : "Quit"}</button></div>
      </div>`, "game");
    md.dataset.lock = "1"; if (G.p2) document.getElementById("ptw").classList.add("split");
    if (isTouch() && !G.p2) touchControls(G);
    document.getElementById("drvhint").onchange = e => { G.hints = e.target.checked; };
    document.getElementById("drvaero").onchange = e => { G.autoAero = e.target.checked; };
    syncView();
    const what = race ? `${G.laps} laps from P${myGrid + 1} on ${TY[G.tyre.c].n}s` : mode === "practice" ? "Free practice: as many laps as you like" : G.qs ? `Live Q${G.qs.seg}: ${Math.round(G.qs.dur / 60)} minutes, the whole field on track${G.qs.cut ? `, top ${G.qs.cut} go through` : ""}` : G.max === 1 ? "One flying lap: make it count" : `${G.max} flying laps, best counts`;
    centerCard(`<div class="pt-title">${U.esc(opts.title || (race ? "Race" : mode === "practice" ? "Practice" : "Qualifying"))}</div>
      <div class="pt-meta">${U.esc(opts.driverName || "")} · ${tr.real ? "real layout" : "made-up layout"} · ${what} · ${GP.DIFF[diff].n}${opts.wet ? " · 🌧 Wet" : ""}</div>
      <div class="pt-keys"><span><kbd>W</kbd> throttle</span><span><kbd>S</kbd> brake</span><span><kbd>A</kbd><kbd>D</kbd> steer</span><span><kbd>E</kbd> Straight Line Mode</span>${race ? `<span><kbd>Shift</kbd> Overtake</span><span><kbd>P</kbd> box · <kbd>T</kbd> tyre</span><span><kbd>L</kbd> pit limiter</span>` : ""}<span><kbd>Esc</kbd> pause</span><span><kbd>Q</kbd> radio</span><span><kbd>F</kbd> flashback</span><span><kbd>B</kbd> look back</span><span><kbd>Tab</kbd> car data</span><span><kbd>C</kbd> camera</span><span><kbd>R</kbd> reset</span></div>
      <div class="pt-meta" style="opacity:.8;font-size:12.5px">🎮 Controller works too: stick to steer, triggers for throttle and brake. Assists: ${cfg.abs ? "ABS on" : "ABS off"} · traction control ${cfg.tc} · ${G.assist ? "braking assist on" : "no braking assist"}. Change them in ⚙ Settings.</div>
      <div class="row" style="gap:10px;justify-content:center"><button class="pt-go ghost" data-a="trk:setup">🔧 Car setup</button><button class="pt-go" data-a="trk:begin">Press Space to start</button></div>`);
    if (window.THREE && GP.Real && GP.Real.on()) document.getElementById("ptCenter").classList.add("intro");
    if (race) radio(G, "Radio check. Get a clean launch and look after the tyres.", 5);
    let last = performance.now();
    const loop = now => {
      if (!G) return;
      const cv = document.getElementById("drv"); if (!cv) { stop(); return; }
      let dt = Math.min(.05, (now - last) / 1000); last = now;
      pollPad(G); if (!G.paused) { tick(G, dt); if (G) rpRecord(G); for (let f = 1; G && f < (G.ff || 1) && G.phase !== "done"; f++) tick(G, dt); }
      if (G.view === "3d") {
        if (!G.V) { const c3 = document.getElementById("drv3"); G.V = (GP.Real && GP.Real.on() && build3DReal(G, c3)) || build3D(G, c3); if (!G.V) { G.view = "2d"; G.cam = "top"; syncView(); } }
        if (G.opts.broadcast && G.mode === "race" && G.V && G.V.P && !G.tv) setTimeout(() => { if (G && !G.tv) tvStart(G); }, 600);
        if (G.show && G.V) showFrame(G, dt);
        if (G.V) { if (G.replay && G.V.P) { replayFrame(G, dt, cv.clientWidth, cv.clientHeight); if (Math.floor(G.clock * 4 + now / 250) % 2 === 0 && !G.replay.photo) { const sc = document.getElementById("rpScrub"); if (sc && document.activeElement !== sc) { sc.value = Math.round(G.replay.i); const tt = document.querySelector(".rp-t"); if (tt) { const mm = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`; tt.textContent = `${mm(G.replay.i / 20)} / ${mm((G.rp.frames.length - 1) / 20)}`; } } } }
          else if (G.p2 && G.V.P && G.V.p2mesh) renderSplit(G.V, G, cv.clientWidth, cv.clientHeight); else render3D(G.V, G, cv.clientWidth, cv.clientHeight); }
        const ctx = cv.getContext("2d"); ctx.clearRect(0, 0, cv.width, cv.height);
      } else { if (G.replay) { const P = G.replay; if (P.play) { P.i = Math.min(G.rp.frames.length - 1, P.i + dt * RP_HZ * P.speed); if (P.i >= G.rp.frames.length - 1) P.play = false; } replayApply(G); } draw2D(cv, G); }
      hud(G); audioTick(G);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  function syncView() {
    const c3 = document.getElementById("drv3"); if (c3) c3.style.visibility = G && G.view === "3d" ? "visible" : "hidden";
    const b = document.querySelector('[data-a="trk:view"]'); if (b && G) b.textContent = `C · ${CAM_N[G.cam]}`;
  }
  function centerCard(html) { if (G && G.phase === "done" && html) G.endHtml = html; const el = document.getElementById("ptCenter"); if (el) { el.innerHTML = html; el.style.display = html ? "flex" : "none"; } const w = document.getElementById("ptw"); if (w) w.classList.toggle("ccard", !!html); }
  function begin() {
    if (!G || G.phase !== "ready") return;
    centerCard(""); const pc = document.getElementById("ptCenter"); if (pc) pc.classList.remove("intro");
    if (G.mode === "race" && G.opts.formation && !G.p2) formStart(G);
    else if (G.mode === "race") { G.phase = "lights"; G.lightT = 0; G.goAt = 5 + .2 + Math.random() * 1.2; }
    else if (G.qs) { G.phase = "run"; qsGarage(G); }
    else { G.phase = "count"; G.countT = 0; }
  }
  // ---------- formation lap, the modern way ----------
  // Reds on, then the green lights: the field sets off in grid order. Hold your position (no overtaking, don't drop
  // miles back), come back round and stop in your own grid box. When everyone's in place the lights flash blue for
  // five seconds (the 2026 pre-start warning), then five reds come on one by one, and out they go.
  const FORM_V = 44, modernStart = G => !G.opts.year || G.opts.year >= 2026;
  function lampState(G) {
    const off = () => [0, 0, 0, 0, 0], S = { r: off(), g: off(), b: off(), rep: off() }, ph = G.phase, t = G.preT || 0;
    if (ph === "preform") { const all = t < 2.4; for (let k = 0; k < 5; k++) { S.r[k] = all ? 1 : 0; S.g[k] = all ? 0 : 1; S.rep[k] = all ? "r" : "g"; } }
    else if (ph === "form" && G.form && G.form.t < 6) for (let k = 0; k < 5; k++) { S.g[k] = 1; S.rep[k] = "g"; }
    else if (ph === "prestart") { const on = Math.floor(t * 2.5) % 2 === 0; for (let k = 0; k < 5; k++) { S.b[k] = on ? 1 : 0; S.rep[k] = on ? "b" : 0; } }
    else if (ph === "lights") for (let k = 0; k < 5; k++) { const on = G.lightT >= k + 1 ? 1 : 0; S.r[k] = on; S.rep[k] = on ? "r" : 0; }
    return S;
  }
  function formStart(G) {
    const L = G.tr.len;
    G.form = { car: cloneCar(G.car), ai: G.ai.map(cloneCar), slot: { dist: G.car.dist + L, lane: G.car.lane || 0 }, t: 0, warn: 0, nag: 0, inPos: false,
      rank: [G.car, ...G.ai].sort((a, b) => b.dist - a.dist) };
    G.ai.forEach(a => { a.fslot = a.dist + L; a.fLane = a.lane; a.parked = false; });
    G.phase = "preform"; G.preT = 0; G.held = true;
    radio(G, "Okay, green lights coming. Hold your position, weave to warm the tyres, and bring it back to your grid box.", 6);
  }
  function formPlace(G) {
    const F = G.form; if (!F) return;
    Object.assign(G.car, cloneCar(F.car)); G.ai.forEach((a, i) => { Object.assign(a, cloneCar(F.ai[i])); a.parked = false; });
    G.car.v = 0; G.car.vy = 0; G.car.r = 0; G.form = null; G.held = true;
    if (G.V) { G.V.hs = G.car.h; G.V.camG = null; G.V.tvCur = null; }
    if (modernStart(G)) { G.phase = "prestart"; G.preT = 0; } else { G.phase = "lights"; G.lightT = 0; G.goAt = 5 + .2 + Math.random() * 1.2; }
  }
  function formEnd(G) { if (!G.form) return; flash(G, "Cars on the grid", "", 2); formPlace(G); }
  // every physics step of the formation lap
  function formStep(G, h) {
    const F = G.form, c = G.car; F.t += h;
    if (c.v > FORM_V) c.v = FORM_V;
    const rem = F.slot.dist - c.dist;
    if (F.inPos) { Object.assign(c, F.pose); c.v = 0; c.vy = 0; c.r = 0; }
    else if (Math.abs(rem) < 1.7 && Math.abs((c.lane || 0) - F.slot.lane) < 1.3 && c.v < 1.6) {
      F.inPos = true; F.pose = { x: c.x, y: c.y, h: c.h, s: c.s, dist: c.dist, lane: c.lane, idx: c.idx }; c.v = 0; flash(G, "In position", "good", 2); radio(G, "Good, you're in your box. Wait for the lights.", 3);
    } else if (rem < -7) { flash(G, "You went past your grid box: placed back in it", "bad", 3); F.inPos = true; F.pose = null; formPlace(G); return true; }
    // hold your position
    if (F.t > 4 && !F.inPos) {
      const myR = F.rank.indexOf(c), passed = F.rank.slice(0, myR).filter(o => o !== c && !o.parked && o.dist < c.dist - 6);
      if (passed.length) { F.warn += h; if (G.clock - F.nag > 2.5) { F.nag = G.clock; flash(G, `Formation lap: give the place back to ${passed[0].ab}`, "bad", 2.2); }
        if (F.warn > 8) { G.pen = (G.pen || 0) + 5; F.warn = 0; flash(G, "+5 s: overtaking on the formation lap", "bad", 3); radio(G, "That's a five-second penalty for overtaking on the formation lap.", 4); } }
      else { F.warn = 0; const ahead = F.rank[myR - 1]; if (ahead && !ahead.parked && ahead.dist - c.dist > 230 && G.clock - F.nag > 6) { F.nag = G.clock; flash(G, "Close the gap to the car ahead", "", 2.5); } }
    }
    const aiDone = G.ai.every(a => a.parked || a.dnf);
    if (aiDone && F.inPos) { formPlace(G); return true; }
    if ((aiDone && !F.inPos && (F.aiDoneT = (F.aiDoneT || 0) + h) > 45) || F.t > (G.opt || 90) * 2.2 + 40) { flash(G, "Cars on the grid", "", 2); formPlace(G); return true; }
    return false;
  }
  // ---------- podium: the top three on the start straight, champagne, confetti, then the classification ----------
  function podium(G, order) {
    const V = G.V; if (!V || !window.THREE) return false;
    const top = order.filter(x => x.fin != null).slice(0, 3); if (top.length < 1) return false;
    const tr = G.tr, s0 = tr.len * .985, p0 = at(tr, s0 / tr.len), ref = x => x.mine ? G.car : x.mine2 ? G.p2.G2.car : x;
    G.ai.forEach(a => { if (!top.includes(a)) a.hide = true; });
    if (!top.some(x => x.mine)) { const pb = at(tr, ((s0 - 260) % tr.len + tr.len) % tr.len / tr.len); Object.assign(G.car, { x: pb.x, y: pb.y, h: pb.ang, v: 0, s: (s0 - 260 + tr.len) % tr.len, dist: G.car.dist }); }
    top.forEach((x, i) => { const c = ref(x), lat = [0, -4.4, 4.4][i], back = [0, -2.2, -2.2][i], p = at(tr, ((s0 + back) % tr.len) / tr.len);
      const ss = (s0 + back) % tr.len; Object.assign(c, { x: p.x - Math.sin(p.ang) * lat, y: p.y + Math.cos(p.ang) * lat, h: p.ang, v: 0, vy: 0, r: 0, s: ss, dist: Math.floor(c.dist / tr.len) * tr.len + ss, lane: lat, delta: 0, wAng: 0, pit: null }); c.hPrev = c.h; });
    // spray and confetti
    const kind = top.some(x => x.mine) && GP.Profile ? GP.Profile.get().celeb || "champagne" : "champagne";
    const N = 900, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N), col = new Float32Array(N * 3), CN = kind === "confetti" ? 2400 : 700, cpos = new Float32Array(CN * 3), ccol = new Float32Array(CN * 3);
    const spray = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(pos, 3)).setAttribute("color", new THREE.BufferAttribute(col, 3)), new THREE.PointsMaterial({ size: .17, vertexColors: true, transparent: true, opacity: .92, depthWrite: false }));
    const pal = ["#e10600", "#ffffff", "#ffd23f", "#00a3ff", "#27f4d2", "#ff8000"].map(h => new THREE.Color(h)), y0 = V.car.position.y;
    for (let i = 0; i < CN; i++) { cpos.set([p0.x + (Math.random() - .5) * 40, y0 + Math.random() * 22, p0.y + (Math.random() - .5) * 40], i * 3); const cc = pal[i % pal.length]; ccol.set([cc.r, cc.g, cc.b], i * 3); }
    const conf = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(cpos, 3)).setAttribute("color", new THREE.BufferAttribute(ccol, 3)), new THREE.PointsMaterial({ size: .24, vertexColors: true, depthWrite: false }));
    spray.frustumCulled = conf.frustumCulled = false; V.scene.add(spray, conf);
    let fw = null;
    if (kind === "fireworks") { const FN = 1500; fw = { n: FN, p: new Float32Array(FN * 3).fill(-999), v: new Float32Array(FN * 3), l: new Float32Array(FN), c: new Float32Array(FN * 3), next: 0, k: 0 };
      fw.m = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(fw.p, 3)).setAttribute("color", new THREE.BufferAttribute(fw.c, 3)), new THREE.PointsMaterial({ size: .5, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      fw.m.frustumCulled = false; V.scene.add(fw.m); }
    G.show = { t: 0, top, refs: top.map(ref), p0, spray, conf, pos, vel, life, col, cpos, y0, N, CN, kind, fw, pal };
    const fl = order.reduce((m, x) => m, null);
    const card = (x, i) => { const nm = x.mine ? (G.opts.driverName || "You") : x.name || x.ab, team = x.mine ? (G.opts.look && G.opts.look.name) || "" : x.mine2 ? "" : x.team || "";
      return `<div class="pd-c p${i + 1}" style="--tc:${x.col}"><div class="pd-n">${i + 1}</div><div class="pd-who"><b>${U.esc(nm)}</b><span>${U.esc(team)}</span></div><div class="pd-t">${i ? "+" + (x.fin - top[0].fin).toFixed(3) + "s" : fmt(x.fin)}</div></div>`; };
    const el = document.createElement("div"); el.id = "ptShow"; el.className = "pd-wrap";
    el.innerHTML = `<div class="pd-h"><span>${U.esc(G.opts.title || "Grand Prix")}</span><b>PODIUM</b></div><div class="pd-row">${[1, 0, 2].filter(i => top[i]).map(i => card(top[i], i)).join("")}</div><button class="pd-go" data-a="trk:show">Continue <kbd>Enter</kbd></button>`;
    document.getElementById("ptw").appendChild(el); document.getElementById("ptw").classList.add("show");
    return true;
  }
  function showFrame(G, dt) {
    const S = G.show, V = G.V; S.t += dt; const a = S.t * .16 + 2.2, r = 15 - Math.min(4, S.t * .3), y = S.y0 + 2.4 + Math.sin(S.t * .3) * .6;
    G.dbgCam = { p: [S.p0.x + Math.cos(a) * r, y, S.p0.y + Math.sin(a) * r], t: [S.p0.x, S.y0 + .7, S.p0.y], fov: 42 };
    // champagne from the top three
    const P = S.pos, Vv = S.vel, L = S.life, C = S.col;
    for (let i = 0; i < S.N; i++) {
      if (L[i] <= 0 && S.t > 1.2 && Math.random() < .12) { const c = S.refs[i % S.refs.length], sp = 4 + Math.random() * 3.5, an = c.h + (Math.random() - .5) * 1.6 + (i % 2 ? Math.PI : 0) * .3;
        P[i * 3] = c.x; P[i * 3 + 1] = S.y0 + 1.6; P[i * 3 + 2] = c.y; Vv[i * 3] = Math.cos(an) * sp * .45; Vv[i * 3 + 1] = 3.5 + Math.random() * 3; Vv[i * 3 + 2] = Math.sin(an) * sp * .45; L[i] = 1.4 + Math.random() * .8;
        const w = .8 + Math.random() * .2; C[i * 3] = w; C[i * 3 + 1] = w * .93; C[i * 3 + 2] = w * .72; }
      if (L[i] > 0) { L[i] -= dt; Vv[i * 3 + 1] -= 9.8 * dt; P[i * 3] += Vv[i * 3] * dt; P[i * 3 + 1] += Vv[i * 3 + 1] * dt; P[i * 3 + 2] += Vv[i * 3 + 2] * dt; if (L[i] <= 0 || P[i * 3 + 1] < S.y0) { P[i * 3 + 1] = -999; L[i] = 0; } }
      else P[i * 3 + 1] = -999;
    }
    S.spray.geometry.attributes.position.needsUpdate = S.spray.geometry.attributes.color.needsUpdate = true;
    const Q = S.cpos; for (let i = 0; i < S.CN; i++) { Q[i * 3 + 1] -= dt * (1.1 + (i % 7) * .12); Q[i * 3] += Math.sin(S.t * 2 + i) * dt * .6; if (Q[i * 3 + 1] < S.y0) Q[i * 3 + 1] = S.y0 + 18 + Math.random() * 6; }
    S.conf.geometry.attributes.position.needsUpdate = true;
    // fireworks: a burst every half second or so over the straight
    const F = S.fw; if (F) {
      if (S.t > F.next) { F.next = S.t + .45 + Math.random() * .5; const cx = S.p0.x + (Math.random() - .5) * 50, cz = S.p0.y + (Math.random() - .5) * 50, cy = S.y0 + 22 + Math.random() * 12, cc = S.pal[Math.floor(Math.random() * S.pal.length)];
        for (let q = 0; q < 140; q++) { const i = (F.k++) % F.n, a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), sp = 9 + Math.random() * 4;
          F.p.set([cx, cy, cz], i * 3); F.v.set([Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp, Math.sin(b) * Math.sin(a) * sp], i * 3); F.l[i] = 1.3 + Math.random() * .6; F.c.set([cc.r * 1.6, cc.g * 1.6, cc.b * 1.6], i * 3); } }
      for (let i = 0; i < F.n; i++) { if (F.l[i] <= 0) continue; F.l[i] -= dt; if (F.l[i] <= 0) { F.p[i * 3 + 1] = -999; continue; } F.v[i * 3 + 1] -= 4 * dt; for (let a = 0; a < 3; a++) { F.v[i * 3 + a] *= 1 - 1.2 * dt; F.p[i * 3 + a] += F.v[i * 3 + a] * dt; } const f = Math.min(1, F.l[i]); for (let a = 0; a < 3; a++) F.c[i * 3 + a] *= f > .3 ? 1 : .96; }
      F.m.geometry.attributes.position.needsUpdate = F.m.geometry.attributes.color.needsUpdate = true;
    }
  }
  function showEnd(G) {
    const S = G.show; if (!S) return; G.show = null; G.dbgCam = null; if (G.V) { G.V.scene.remove(S.spray, S.conf); if (S.fw) G.V.scene.remove(S.fw.m); }
    const el = document.getElementById("ptShow"); if (el) el.remove(); const w = document.getElementById("ptw"); if (w) w.classList.remove("show");
    if (G.endHtml) centerCard(G.endHtml);
  }
  GP.on("trk:show", () => G && showEnd(G));
  function tick(G, dt) {
    G.clock += dt; if (G.shake > 0) G.shake -= dt;
    // start sequences
    if (G.phase === "count") { G.countT += dt; if (G.countT >= 3) { G.phase = "run"; flash(G, "GO!", "go", 1); } }
    if (G.phase === "preform") { G.preT += dt; if (G.preT >= 3.2) { G.phase = "form"; G.held = false; flash(G, "FORMATION LAP · hold your position · Enter skips", "go", 4); } }
    if (G.phase === "prestart") { G.preT += dt; if (G.preT >= 5) { G.phase = "lights"; G.lightT = 0; G.goAt = 5 + .2 + Math.random() * 1.2; } }
    if (G.phase === "lights") {
      G.lightT += dt;
      if (G.lightT >= G.goAt) { G.phase = "run"; G.held = false; G.goT = G.clock; flash(G, "LIGHTS OUT!", "go", 1.2); }
    }
    const keyNow = () => {
      const k = G.bot ? botKeys(G) : (keys.up || keys.down || keys.left || keys.right || !G.pad) ? keys : G.pad;
      return G.assist && !G.bot ? assisted(G, k) : k;
    }, frozen = G.phase === "ready" || G.phase === "count" || G.phase === "done" || G.phase === "preform" || G.phase === "prestart";
    if (frozen) return;
    if (G.wx) wxTick(G, dt);
    // the track rubbers in: a little green at the start, about 2.5% more grip once a session has gone on for a while
    G.rubF = .975 + .025 * Math.min(1, ((G.mode === "race" ? G.raceT : G.clock) || 0) / ((G.opt || 90) * 10));
    while (dt > 0) {
      const h = Math.min(dt, 1 / 120); dt -= h;
      const before = G.car.dist, sb = G.car.s;
      if (G.car.pit) { pitMove(G, G.car, h, true); G.brT += (300 - G.brT) * .2 * h; }
      else step(G, h, G.phase === "run" || G.phase === "form" ? keyNow() : {});
      if (G.phase === "form" && formStep(G, h)) break;
      if (G.phase === "run" && !G.rivSaid && G.raceT > 6 && GP.Profile && !G.p2) { G.rivSaid = true; const P = GP.Profile.get(), a = P.rival && G.ai.find(x => x.d === P.rival); if (a) radio(G, `Your rival ${a.name || a.ab} is in this race. Let's make sure we finish ahead.`, 4); }
      if (G.phase === "run" && G.goT != null && G.react == null) { const k = keyNow(); if (k.up || (k.thr || 0) > .5) { G.react = G.clock - G.goT; const r = G.react; flash(G, r < .02 ? "Clean launch" : `Reaction ${r.toFixed(3)} s · ${r < .22 ? "Rocket launch" : r < .4 ? "Good launch" : "Slow getaway"}`, r < .4 ? "good" : "bad", 2.5); } }
      if (G.phase === "run") { telRecord(G); sectors(G, before); fbRecord(G); }
      if (G.p2) p2Step(G, h);
      if (G.mode === "race" && G.phase === "run") { scStep(G, h); flagStep(G, h); broadcastRadio(G); }
      if (G.mode === "race" && G.red) { redStep(G, h); if (!G) return; }
      if (G.tv && G.tv.on) tvTick(G, h);
      if (G.mode === "race") {
        if (!G.held && G.phase !== "form") G.raceT += h;
        G.ai.forEach(a => aiStep(G, a, h)); contacts(G);
        if (!G.terminal && G.phase === "run" && (terminal(G.dmg) || G.bigCrash)) { G.terminal = true; pauseMenu("Terminal damage", "The car's too badly damaged to race on. Retire, restart the race, or limp on."); return; }
        // the pit-entry line (the game drives the pit lane for you)
        const ent = G.tr.len - PIT.inLen;
        if (G.pendDec && G.pendDec.length && G.clock >= G.pendDec[0].at) G.pendDec.shift().decide();
        if (G.pitManualOn && !G.car.pit) manualPit(G, h);
        if (!G.pitManualOn && !G.car.pit && G.boxReq && sb < ent && G.car.s >= ent && G.car.s - sb < 50) {
          if (G.laps - (Math.floor(G.car.dist / G.tr.len) + 1) >= 1) pitEnter(G, G.car, true); else { G.boxReq = false; radio(G, "Last lap, we stay out."); }
        }
        // the pit entry is always open: turn in across the line and the team is ready (P just tells them early and picks the tyres)
        if (!G.pitManualOn && !G.car.pit && !G.bot && G.phase === "run") { const sp = pitSpOf(G.tr, G.car.s);
          if (sp != null && sp > 6 && sp < 90 && G.car.lane < -(HW - .6) && G.laps - (Math.floor(G.car.dist / G.tr.len) + 1) >= 1) { if (!G.boxReq) radio(G, `Box, box. ${TY[G.next].n}s, we're ready for you.`, 3); pitEnter(G, G.car, true); } }
        if (G.p2) { if (G.myFin == null && G.car.dist >= G.laps * G.tr.len && G.phase === "run") { G.myFin = G.raceT; G.bot = .55; flash(G, "CHEQUERED FLAG", "go", 2); }
          const f1 = G.myFin, f2 = G.p2.fin; if (G.phase === "run" && ((f1 != null && f2 != null) || (f1 != null && G.raceT - f1 > 45) || (f2 != null && G.raceT - f2 > 45))) { endRace(); return; } }
        else if (G.car.dist >= G.laps * G.tr.len && G.phase === "run") { G.myFin = G.raceT; endRace(); return; }
        const lapNow = Math.floor(G.car.dist / G.tr.len), lapBefore = Math.floor(before / G.tr.len);
        if (lapNow > lapBefore && G.phase === "run") crossLine(G, lapNow);
      } else {
        if (G.pitManualOn && !G.car.pit) manualPit(G, h);
        if (!G.terminal && G.phase === "run" && (terminal(G.dmg) || G.bigCrash)) { G.terminal = true; pauseMenu("Terminal damage", "That's the end of this run. Go back to the pits for a new car, restart, or limp on."); return; }
        if (G.qs) { qsTick(G, h, before); if (!G || G.phase === "done") return; }
        quali(G, h, before);
      }
      // stopped against a barrier or out in the run-off: suggest a reset
      if (G.phase === "run" && !G.car.pit && G.car.v < 1.2 && (Math.abs(G.car.lane || 0) > HW + 1.5)) { G.stuckT = (G.stuckT || 0) + h; if (G.stuckT > 3) { G.stuckT = -2; flash(G, "Stuck? Hold the brake to reverse, or press R to reset", "", 3); } } else if (G.car.v > 3) G.stuckT = 0;
    }
  }
  // every time you cross the line in the race: lap time, Overtake detection, the engineer
  function crossLine(G, lapNow) {
    const c = G.car;
    if (lapNow >= 1) { const t = G.raceT - (G.lapStart || 0); G.lapStart = G.raceT; G.lapsDone.push(t); if (GP.Profile && !G.p2 && !G.bot && G.tr.real !== false) GP.Profile.lap(G.tr.id, t, G.opts.year); if (t < (G.best || 1e9)) { G.best = t; if (lapNow > 1) flash(G, `Fastest lap ${fmt(t)}`, "good"); } }
    G.boost = false;
    if (c.pit) return;
    const ahead = G.ai.filter(a => a.dist > c.dist && !a.pit).sort((a, b) => a.dist - b.dist)[0];
    const behind = G.ai.filter(a => a.dist < c.dist && !a.pit).sort((a, b) => b.dist - a.dist)[0];
    if (!G.noHyb && ahead && (ahead.dist - c.dist) / Math.max(c.v, 30) < 1 && lapNow >= 1) { G.otLap = lapNow; radio(G, `Overtake is available. ${U.esc(ahead.ab)} is within a second.`); if (G.assist) G.boost = G.bat > .1; }
    else if (behind && (c.dist - behind.dist) / Math.max(behind.v, 30) < 1 && lapNow >= 1) radio(G, `${behind.ab} is within a second. Defend.`);
    if (lapNow === G.laps - 1) radio(G, "Final lap. Bring it home.");
    else if (G.tyre.w > .7 && !G.boxReq && lapNow < G.laps - 1) radioAsk(G, `Tyres are ${Math.round(G.tyre.w * 100)}% worn. Box this lap?`, [[`Box for ${TY[G.next].n}s`, () => { G.boxReq = true; }, "Box, box. We're ready."], ["One more lap", () => { }, "Okay, one more. Push."], ["What do the others do?", () => { }, "Most of the cars around you have stopped already. We'd box."]]);
    else if (G.dmg.fw > .25 && !G.boxReq && lapNow < G.laps - 1) radioAsk(G, `Front wing is ${Math.round(G.dmg.fw * 100)}% damaged. Box for a new nose?`, [["Yes, box", () => { G.boxReq = true; }, "Copy. New nose and tyres, box this lap."], ["No, it's fine", () => { }, "Okay. Watch the balance in the fast corners."]]);
    const pos = standingsNow(G).findIndex(x => x.mine) + 1;
    if (G.lastPos && pos < G.lastPos && !G.radioMsg) radio(G, `P${pos}. Good job.`, 2.5);
    G.lastPos = pos;
  }
  // qualifying or practice: timed laps with sector splits against your best, and a ghost of your best lap
  function quali(G, h, before) {
    const tr = G.tr, c = G.car, sPrev = ((before % tr.len) + tr.len) % tr.len;
    if (G.lapOn) {
      G.lapT += h;
      if (G.clock - (G.lastRec || 0) > .05) { G.rec.push([G.lapT, c.x, c.y, c.h]); G.lastRec = G.clock; }
      [.33, .66].forEach((q, i) => { if (!G.cp[i] && c.s > q * tr.len && sPrev <= q * tr.len) { G.cp[i] = 1; G.splits[i] = G.lapT; if (G.bestSplits) { const d = G.lapT - G.bestSplits[i]; G.delta = { d, until: G.clock + 2.5 }; } } });
      if (G.ghost) { const gh = G.ghost; while (gh.i < gh.s.length - 1 && gh.s[gh.i + 1][0] <= G.lapT) gh.i++; const a = gh.s[gh.i]; G.ghostAt = [a[1], a[2], a[3]]; }
    }
    const crossed = Math.floor(c.dist / tr.len) > Math.floor(before / tr.len);
    if (!crossed) return;
    if (G.lapOn && G.cp[0] && G.cp[1]) {
      const t = G.lapT; G.lapsDone.push(t);
      const pb = t < (G.best || 1e9);
      if (G.best) G.delta = { d: t - G.best, until: G.clock + 3 };
      if (pb) { G.best = t; G.bestSplits = G.splits.slice(); G.ghost = { s: G.rec.slice(), i: 0 }; ghostSave(G, t);
        if (GP.Board && !G.bot && G.tr.real && !G.lapBad) { const cr = G.opts.car || {}; GP.Board.submit(G.tr.id, t, { car: ((cr.power || 80) + (cr.aero || 80) + (cr.chassis || 80)) / 3, mode: G.mode }); } }
      if (GP.Profile && !G.bot && GP.Profile.lap(G.tr.id, t, G.opts.year) && pb) flash(G, `Personal best at ${G.tr.name || "this track"}!`, "good", 2.5);
      flash(G, `${pb ? "New best! " : ""}${fmt(t)} · ${(t / G.opt * 100).toFixed(1)}% of perfect`, pb ? "good" : "", 3);
    } else if (G.lapOn) flash(G, "Lap not counted: you missed part of the track", "bad", 3);
    if (G.lapDirty) G.lapDirty = false;
    if (G.lapsDone.length >= G.max) { G.phase = "done"; endQuali(); return; }
    if (G.car.pit || G.inPL) { G.lapOn = false; return; }
    if (G.qs && G.qs.flag) { G.lapOn = false; G.qs.myDone = true; flash(G, "Chequered flag: bring it back to the pits", "", 3); return; } // crossing the line in the pit lane: the out lap starts when you're on track
    G.lapOn = true; G.lapT = 0; G.cp = [0, 0]; G.splits = []; G.rec = []; if (G.ghost) G.ghost.i = 0;
  }
  // ---------- live qualifying: Q1 / Q2 / Q3 with a session clock, the whole field on track ----------
  // Every car is in its garage when the clock starts. Each goes out for a couple of runs (out lap, one or two flying
  // laps, in lap, back to the garage), so the track is busy early on and again at the end, like the real thing. You
  // choose when to go out; the timing tower shows who's through and who's in the drop zone.
  function qsSetup(G, opts, zones) {
    const tr = G.tr, L = opts.live, meG = opts.grid.find(g => g.mine) || opts.grid[0], neutral = opts.neutral || 1.15, profCache = {};
    G.qs = { seg: L.seg || 1, dur: (L.mins || 6) * 60, el: 0, flag: false, cut: L.cut || 0, n: opts.grid.length, res: null };
    G.max = Infinity; G.laps = 99999;
    const dur = G.qs.dur, teamN = {}; teamN[meG.ti || 0] = 1;
    G.ai = opts.grid.map((g, i) => {
      if (g.mine) return null;
      const key = JSON.stringify(g.car || {}), mm = carModel(g.car || {}, opts.year); if (opts.wet) { mm.grip *= .8; mm.vmax *= .93; }
      const pr = profCache[key] || (profCache[key] = bestLap(tr, mm, zones));
      const target = G.opt * neutral * (g.pace && meG.pace ? g.pace / meG.pace : 1) * (1 + U.gauss() * .002), k = pr.T / target;
      const bi = g.ti || 0, sp0 = boxSp(bi), s0 = pitS(tr, sp0), mate = teamN[bi] = (teamN[bi] || 0) + 1;
      // the first run: most go out in the first third, teammates a little apart (they share a garage)
      const wait = 6 + Math.random() * dur * .3 + (mate > 1 ? 25 + Math.random() * 20 : 0);
      const a = { d: g.d, ab: g.ab, name: g.name, col: g.col, prof: pr, k, k0: k, lane: 0, laneT: 0, passT: 0, ph: Math.random() * 6, v: 0, dist: s0 > tr.len / 2 ? s0 - tr.len : s0, x: 0, y: 0, h: 0, fin: null,
        ty: { c: "S", w: 0 }, stops: 0, ot: -9, boxI: bi, team: (g.look && g.look.name) || g.team || "", mate,
        qBest: null, fly: false, runLeft: Math.random() < .3 ? 2 : 1, runs: 0, hide: true, lapIdx: null };
      a.pit = { sp: sp0, v: 0, v0: 0, ph: "stop", t: wait, stop: wait, hold: 0, box: sp0, lane0: 0, slope0: 0, garage: true, gOff: mate > 1 ? 3.3 : -3.3 }; a.hide = false;
      return a;
    }).filter(Boolean);
  }
  const qsFmt = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ":" + (s < 10 ? "0" : "") + s; };
  function qsTick(G, h, before) {
    const Q = G.qs, tr = G.tr, ent = tr.len - PIT.inLen; if (G.phase !== "run") return;
    Q.el += h; const left = Q.dur - Q.el;
    if (left <= 0 && !Q.flag) { Q.flag = true; flash(G, "🏁 CHEQUERED FLAG", "go", 3); radio(G, G.lapOn ? "Chequered flag's out. You're on it, finish this lap!" : "That's the flag. Session's over for us.", 4); if (!G.lapOn) Q.myDone = true; }
    const lapT = G.opt * 1.1;
    G.ai.forEach(a => {
      const before = a.dist;
      // pace: flat out on a flying lap, a cooler out lap and in lap
      a.k = a.k0 * (a.fly ? 1 : .87);
      // on a slow lap, move off the racing line for anyone behind on a flying lap
      if (!a.fly && !a.pit) {
        const flier = G.all.find(o => o !== a && !o.pit && (o === G.car ? G.lapOn : o.fly) && a.dist - o.dist > 0 && a.dist - o.dist < 220);
        if (flier) { const rlN = rlAt(tr, a.dist), absT = (rlN > 0 ? -1 : 1) * (HW - 2.2); a.laneT = absT - (a.rlk || 0) * rlN; a.passT = 1.2; }
      }
      aiStep(G, a, h);
      const sb = ((before % tr.len) + tr.len) % tr.len, sa = ((a.dist % tr.len) + tr.len) % tr.len;
      // into the pits after the run
      if (!a.pit && a.boxNow && sb < ent && sa >= ent) {
        a.boxNow = false; pitEnter(G, a, false); a.pit.garage = true; a.pit.gOff = a.mate > 1 ? 3.3 : -3.3; a.runs++;
        // the next run: timed to get a flying lap in before the flag
        const t2 = a.runLeft > 0 || Q.flag ? 1e9 : Math.max(20, Q.dur - Q.el - lapT * (2.4 + Math.random() * .5) - (a.mate > 1 ? 18 : 0));
        a.pit.stop = a.runs >= 2 || Q.flag ? 1e9 : t2; a.runLeft = Math.random() < .3 ? 2 : 1;
      }
      // the line: the out lap ends and the flying lap begins; a flying lap ends with a time
      const lap = Math.floor(a.dist / tr.len);
      if (a.lapIdx == null) a.lapIdx = lap;
      if (lap > a.lapIdx) {
        a.lapIdx = lap;
        if (a.fly) { const t = Q.el - a.flyT; a.fly = false; if (!a.qBest || t < a.qBest) a.qBest = t; a.runLeft--; if (a.runLeft <= 0 || Q.flag) a.boxNow = true; }
        if (!a.pit && !a.boxNow && !Q.flag) { a.fly = true; a.flyT = Q.el; }
      }
    });
    contacts(G);
    // you: into the garage from the pit entry (it's always open)
    if (!G.car.pit && !G.bot) { const sp = pitSpOf(tr, G.car.s); if (sp != null && sp > 6 && sp < 90 && G.car.lane < -(HW - .6)) { G.lapOn = false; pitEnter(G, G.car, true); Object.assign(G.car.pit, { garage: true, stop: 1e9, gOff: -3.3 }); radio(G, "Box, box. Bring it into the garage.", 2.5); } }
    // the end: when you're done (in the garage, or your last lap's over) and nobody else is on a flying lap
    if (Q.flag && (Q.myDone || (G.car.pit && G.car.pit.garage)) && !G.lapOn) {
      Q.waitT = (Q.waitT || 0) + h;
      // (the others finish the laps they started before the flag: fast-forwarded)
      if (!G.ai.some(a => a.fly) || Q.waitT > 160) { qsEnd(G); return; }
      if (!G.ff || G.ff < 10) { G.ff = 10; G.garCard = true; centerCard(`<div class="pt-meta">🏁 Waiting for the last flying laps…</div>`); }
    }
    // the timing tower (four times a second)
    if (G.clock - (Q.drawT || -1) > .25) { Q.drawT = G.clock; qsDraw(G); }
  }
  function qsOrder(G) {
    const me = (G.opts.grid || []).find(g => g.mine) || {};
    const rows = G.ai.map(a => ({ d: a.d, ab: a.ab, name: a.name, col: a.col, t: a.qBest, st: a.pit ? (a.pit.garage && a.pit.ph === "stop" ? "GAR" : "PIT") : a.fly ? "FLY" : a.boxNow ? "IN" : "OUT" }))
      .concat([{ d: me.d, ab: me.ab || "YOU", name: G.opts.driverName || "You", col: G.col, t: G.best, mine: true, st: G.car.pit ? (G.car.pit.garage && G.car.pit.ph === "stop" ? "GAR" : "PIT") : G.lapOn ? "FLY" : "OUT" }]);
    return rows.sort((x, y) => (x.t || 1e9) - (y.t || 1e9));
  }
  function qsDraw(G) {
    const Q = G.qs, w = document.getElementById("ptw"); if (!w) return;
    let el = document.getElementById("ptQs"); if (!el) { el = document.createElement("div"); el.id = "ptQs"; el.className = "pt-qs"; w.appendChild(el); w.classList.add("qsmode"); }
    const R = qsOrder(G), top = R[0] && R[0].t;
    const html = `<div class="qs-h"><b>Q${Q.seg}</b><span class="${Q.dur - Q.el < 60 ? "hot" : ""}">${Q.flag ? "🏁" : qsFmt(Q.dur - Q.el)}</span>${G.ff > 1 ? `<i>⏩ ${G.ff}×</i>` : ""}</div>` +
      R.map((r, i) => `${Q.cut && i === Q.cut ? `<div class="qs-cut">DROP ZONE</div>` : ""}<div class="qs-r ${r.mine ? "me" : ""} ${Q.cut && i >= Q.cut ? "out" : ""}"><em>${i + 1}</em><i style="background:${r.col}"></i><b>${U.esc(r.ab || "")}</b><u>${r.t ? (i === 0 ? fmt(r.t) : "+" + (r.t - top).toFixed(3)) : "—"}</u><s class="st-${r.st}">${r.st}</s></div>`).join("");
    if (el._h !== html) { el._h = html; el.innerHTML = html; }
  }
  function qsGarage(G) {
    const Q = G.qs; G.garPanel = true; G.garCard = true; G.ff = 1;
    const R = qsOrder(G), my = R.findIndex(r => r.mine), cutOk = !Q.cut || (my >= 0 && my < Q.cut && G.best);
    centerCard(`<div class="pt-title">Q${Q.seg} · ${Q.flag ? "Session over" : qsFmt(Q.dur - Q.el) + " left"}</div>
      <div class="pt-meta">${G.best ? `Your best ${fmt(G.best)} · P${my + 1}${Q.cut ? (cutOk ? " · through for now" : " · in the drop zone") : ""}` : "No time yet. Go out, do an out lap to warm the tyres, then push."}</div>
      <div class="row" style="gap:10px;justify-content:center;flex-wrap:wrap">${Q.flag ? "" : `<button class="pt-go" data-a="trk:qsgo">Go out on new softs</button><button class="pt-go ghost" data-a="trk:qsff">⏩ Wait (fast-forward)</button>`}<button class="pt-go ghost" data-a="trk:qsend">${Q.flag ? "See the results" : "Done for this session"}</button></div>`);
  }
  function qsEnd(G) {
    const Q = G.qs; if (G.phase === "done") return; G.phase = "done"; G.endShown = true; G.ff = 1; G.garCard = false;
    // anyone still on a flying lap: their lap at their usual pace
    G.ai.forEach(a => { if (a.fly) { const t = a.prof.T / a.k0 * (1 + Math.abs(U.gauss()) * .004); if (!a.qBest || t < a.qBest) a.qBest = t; a.fly = false; } });
    const R = qsOrder(G); Q.res = {}; R.forEach(r => { if (r.d) Q.res[r.d] = r.t || null; });
    const my = R.findIndex(r => r.mine), through = Q.cut ? my < Q.cut && G.best : true;
    radio(G, !G.best ? "No time set. We'll talk about that." : Q.cut ? (through ? `P${my + 1}, we're through to Q${Q.seg + 1}!` : `P${my + 1}. We're out, sorry mate.`) : my === 0 ? "POLE POSITION! Unbelievable!" : `P${my + 1} on the grid.`, 6);
    centerCard(`<div class="pt-title">Q${Q.seg} · ${G.best ? "P" + (my + 1) : "No time"}</div><div class="pt-meta">${Q.cut ? (through ? `Through to Q${Q.seg + 1}` : `Knocked out in Q${Q.seg}`) : G.best ? (my === 0 ? "Pole position!" : "Grid position set") : ""}</div>
      <div class="pt-res qs-res">${R.map((r, i) => `${Q.cut && i === Q.cut ? `<div class="qs-cut">KNOCKED OUT</div>` : ""}<div class="${r.mine ? "me" : ""}"><b>${i + 1}</b><i style="background:${r.col}"></i><span>${U.esc(r.mine ? "YOU" : r.name || r.ab)}</span><u>${r.t ? (i === 0 ? fmt(r.t) : "+" + (r.t - R[0].t).toFixed(3)) : "no time"}</u></div>`).join("")}</div>
      <div class="row" style="gap:10px;justify-content:center"><button class="pt-go" data-a="trk:done">Continue</button></div>`);
  }
  GP.on("trk:qsgo", () => { if (!G || !G.qs) return; const P = G.car.pit; if (P && P.garage) { P.t = 0; P.stop = 0; } G.ff = 1; G.garCard = false; centerCard(""); G.garPanel = true; if (G.paused) resume(); });
  GP.on("trk:qsff", () => { if (!G || !G.qs) return; G.ff = 8; G.garCard = true; centerCard(`<div class="pt-meta">⏩ Fast-forwarding… the others are out on track</div><div class="row" style="gap:10px;justify-content:center"><button class="pt-go" data-a="trk:qsgo">Go out now</button><button class="pt-go ghost" data-a="trk:qsstop">Stop waiting</button></div>`); });
  GP.on("trk:qsstop", () => { if (!G || !G.qs) return; G.ff = 1; qsGarage(G); });
  GP.on("trk:qsend", () => { if (!G || !G.qs) return; G.qs.myDone = true; G.lapOn = false; if (G.qs.flag) { qsEnd(G); return; } G.qs.dur = G.qs.el + .01; G.ff = 12; G.garCard = true; centerCard(`<div class="pt-meta">⏩ Running the rest of the session…</div>`); });
  // test driver: aims a little way up the track and drives to the ideal speed
  function botKeys(G) {
    const c = G.car, tr = G.tr, look = Math.max(12, c.v * .6); let tp = tr.pts[(c.idx + Math.max(3, Math.round(look / (tr.len / tr.n)))) % tr.n];
    // (test driver with manual pits: follows the pit road into the box and out again)
    let pitLim = null;
    if (G.botPit && G.pitManualOn) {
      const sp = pitSpOf(tr, c.s + look), sp0 = pitSpOf(tr, c.s);
      if (!G.botIn && sp != null && sp < 60 && (sp0 == null || sp0 > PIT_L - 5)) G.botIn = true;
      if (G.botIn && sp0 != null && sp0 >= PIT_L - 3) G.botIn = false;
      if (G.botIn && sp != null && sp > 2) { const box = boxSp(c.boxI), served = G.plv && G.plv.served, k = served ? U.clamp(1 - (sp - box) / BOX_IN, 0, 1) : U.clamp(1 + (sp - box) / BOX_IN, 0, 1), lat = pitLat(sp, 0, PIT_EXIT_LAT, 0) + BOX_LAT * ease(sp > box && !served ? 1 : k), p = at(tr, ((c.s + look) % tr.len) / tr.len); tp = [p.x - Math.sin(p.ang) * lat, p.y + Math.cos(p.ang) * lat]; }
      if (G.botIn && sp0 != null) { const box = boxSp(c.boxI); if (sp0 > PIT_LINE - 120 && sp0 < PIT_OUT) pitLim = (G.plv && G.plv.served) || sp0 > box + 2 ? PIT.lim - .5 : Math.min(PIT.lim - .5, Math.sqrt(Math.max(0, 2 * 7 * (box - sp0 - .5)))); if (sp0 > PIT_LINE - 4 && sp0 < PIT_OUT - 5 && !G.limiter) G.limiter = true; }
    }
    let dh = Math.atan2(tp[1] - c.y, tp[0] - c.x) - (c.h + (c.slip || 0)); while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
    const Ld = Math.hypot(tp[0] - c.x, tp[1] - c.y) || 1, mu = latMax(G.m, c.v) * tyreGrip(G.tyre);
    const sx = U.clamp((CAR.L * 2 * Math.sin(dh) / Ld) / steerMax(c.v, mu) - ((c.r || 0) - c.v * 2 * Math.sin(dh) / Ld) * .08, -1, 1);
    let lim = 1e9; for (let k = 0; k < 60; k++) { const i = (c.idx + k) % tr.n; let d = tr.cum[i] - tr.cum[c.idx]; if (d < 0) d += tr.len; lim = Math.min(lim, Math.sqrt((G.prof.v[i] * G.bot) ** 2 + 2 * G.m.brake * .9 * d)); }
    // like a driver: lift when the front is washing out or you're running out of road
    const wash = c.v > 12 && Math.abs(c.aF || 0) > ALPHA_PK * 1.15 || (Math.abs(c.lane || 0) > HW - 1.5 && Math.sign(c.lane || 0) !== Math.sign(sx) && Math.abs(sx) > .5);
    if (pitLim != null) { lim = Math.min(lim, pitLim); return { sx, thr: c.v < lim ? 1 : 0, brk: c.v > lim + .5 ? 1 : 0 }; }
    return { sx, thr: c.v < lim && !wash ? 1 : 0, brk: c.v > lim + 3 || (wash && Math.abs(c.aF || 0) > ALPHA_PK * 1.6) ? 1 : 0 };
  }
  // braking assist: the car brakes for you if you arrive at a corner too fast (the "low" setting only steps in when it's badly too fast)
  function assisted(G, k) {
    const c = G.car, tr = G.tr; let lim = Infinity;
    for (let j = 0; j < 50; j++) { const i = (c.idx + j) % tr.n; let d = tr.cum[i] - tr.cum[c.idx]; if (d < 0) d += tr.len; lim = Math.min(lim, Math.sqrt((G.prof.v[i] * .97) ** 2 + 2 * G.m.brake * .8 * d)); }
    return c.v > lim + (G.assistLow ? 6 : 0) ? { ...k, up: false, down: true, thr: 0, brk: 1 } : k;
  }
  function standingsNow(G) {
    const me = { d: "me", ab: "YOU", col: G.col, dist: G.car.dist, mine: true, fin: G.myFin, stops: G.stops, ty: G.tyre, pit: G.car.pit };
    const list = G.ai.concat([me]); if (G.p2) { const P = G.p2, c2 = P.G2.car; list.push({ d: "p2", ab: P.g.ab || "P2", name: P.g.name, col: P.g.col, dist: c2.dist, mine2: true, fin: P.fin, stops: P.G2.stops || 0, ty: P.G2.tyre, pit: c2.pit }); }
    return list.sort((a, b) => (a.dnf ? 1 : 0) - (b.dnf ? 1 : 0) || ((a.fin != null && b.fin != null) ? a.fin - b.fin : a.fin != null ? -1 : b.fin != null ? 1 : b.dist - a.dist));
  }
  const tCol = T => T < 80 ? "#38bdf8" : T < 89 ? "#7dd3fc" : T <= 105 ? "#22c55e" : T < 115 ? "#f59e0b" : "#ef4444";
  function tyreWidget(t) {
    const r = (x, y, i) => `<rect x="${x}" y="${y}" width="15" height="23" rx="4" fill="${tCol(t.T[i])}"/><text x="${x + 7.5}" y="${y + 15}" font-size="8" font-weight="800" text-anchor="middle" fill="#0b1220">${Math.round(Math.min(1, t.wc[i]) * 100)}</text>`;
    return `<svg viewBox="0 0 70 74" width="62" height="66"><rect x="22" y="6" width="26" height="62" rx="8" fill="rgba(255,255,255,.18)"/>${r(4, 6, 0)}${r(51, 6, 1)}${r(4, 46, 2)}${r(51, 46, 3)}</svg>
      <div><b style="color:${TY[t.c].c}">${t.c}</b><span>${TY[t.c].n}</span><em>${Math.round(Math.min(1, t.w) * 100)}% worn · ${Math.round(avgT(t))}°C</em></div>`;
  }
  function mfd(G) {
    const t = G.tyre, p = MFD_PAGES[G.mfdP], race = G.mode === "race";
    const row = (a, b, c) => `<div><span>${a}</span><b style="${c ? "color:" + c : ""}">${b}</b></div>`;
    let body = "";
    if (p === "TYRES") body = ["FL", "FR", "RL", "RR"].map((n, i) => row(n, `${Math.round(t.S ? t.S[i] : t.T[i])}/${Math.round(t.T[i])}°C · ${Math.round(Math.min(1, t.wc[i]) * 100)}%`, tCol(t.S ? .62 * t.S[i] + .38 * t.T[i] : t.T[i]))).join("") + ((t.gr || 0) > .2 ? row("Graining", Math.round(t.gr * 100) + "%", "#facc15") : "") + ((t.bl || 0) > .1 ? row("Blistering", Math.round(t.bl * 100) + "%", "#f87171") : "") + row("Compound", TY[t.c].n, TY[t.c].c) + row("Grip", Math.round(tyreGrip(t) / TY[t.c].g * 100) + "%");
    if (p === "ENERGY") body = row("Battery", Math.round(G.bat * 100) + "%", G.bat < .2 ? "#ef4444" : null) + row("Overtake", G.boost ? "ON" : G.otLap === Math.floor(G.car.dist / G.tr.len) ? "AVAILABLE" : "–", G.boost ? "#c084fc" : null) + row("Aero", G.slm ? "Straight Line" : "Corner") + row("Fuel", `${Math.round(G.fuel * 100 * (race ? 1 : 1))} kg${race ? ` · ${(G.fuel * G.laps).toFixed(1)} laps` : ""}`);
    if (p === "CAR") { const D = G.dmg, pc = x => x > .02 ? Math.round(x * 100) + "%" : "OK", cl = x => x > .4 ? "#ef4444" : x > .02 ? "#f59e0b" : "#22c55e", su = Math.max(...D.susp);
      body = row("Front wing L / R", `${pc(D.fwL)} / ${pc(D.fwR)}`, cl(D.fw)) + row("Rear wing", pc(D.rw), cl(D.rw)) + row("Floor", pc(D.floor), cl(D.floor)) + row("Suspension", su > .02 ? pc(su) + " " + ["FL", "FR", "RL", "RR"][D.susp.indexOf(su)] : "OK", cl(su))
        + (D.punct >= 0 ? row("Puncture", ["FL", "FR", "RL", "RR"][D.punct], "#ef4444") : "") + row("Brakes", Math.round(G.brT) + "°C", G.brT > 1000 ? "#ef4444" : G.brT < 350 ? "#38bdf8" : "#22c55e") + row("ABS · TC", `${G.cfg.abs ? "On" : "Off"} · ${G.cfg.tc}`); }
    if (p === "PIT") body = race ? row("Box", G.car.pit ? "In the pits" : G.boxReq ? "THIS LAP" : "No", G.boxReq ? "#facc15" : null) + row("Next tyre", TY[G.next].n, TY[G.next].c) + row("Repair", [G.dmg.fw > .15 ? "Front wing +6 s" : "", G.dmg.rw > .2 ? "Rear wing +9 s" : "", G.dmg.punct >= 0 ? "Puncture" : ""].filter(Boolean).join(" · ") || "None") + row("Stops", G.stops) + `<div class="dim">P box · T change tyre</div>` : `<div class="dim">Pit stops are in the race</div>`;
    return `<div class="hd"><b>${p}</b><span>${G.mfdP + 1}/${MFD_PAGES.length} · Tab</span></div>${body}`;
  }
  function hud(G) {
    const $ = id => document.getElementById(id); if (!$("ptTimer")) return;
    if (G.p2) hudSplit(G);
    const c = G.car, race = G.mode === "race";
    $("ptTimer").textContent = race ? fmt(G.raceT) : G.lapOn ? fmt(G.lapT) : G.phase === "run" ? "OUT LAP" : "0.000";
    $("ptSub").textContent = race ? `LAP ${Math.max(1, Math.min(G.laps, Math.floor(c.dist / G.tr.len) + 1))} / ${G.laps}${G.pen ? ` · +${G.pen}s PEN` : ""}${G.tl ? ` · TRACK LIMITS ${G.tl}/3` : ""}` : `BEST ${fmt(G.best)} · LAP ${G.mode === "practice" || G.qs ? G.lapsDone.length + (G.lapOn ? 1 : 0) : Math.min(G.lapsDone.length + (G.lapOn ? 1 : 0), G.max) + "/" + G.max}`;
    const se = $("ptSecs"); if (se && (!G.secHud || G.clock - G.secHud > .1)) { G.secHud = G.clock; se.innerHTML = secHtml(G); }
    const gpx = $("ptGaps"); if (gpx) { const S = G.splitGap; if (S && G.clock < S.until) { if (gpx.hidden || gpx.dataset.k !== S.until + "") { gpx.hidden = false; gpx.dataset.k = S.until + "";
        gpx.innerHTML = `<span class="sg-h">S${S.k + 1}</span>${S.ah ? `<div class="sg-a"><b>${U.esc(S.ah.ab)}</b><em>+${S.ah.t.toFixed(1)}</em></div>` : `<div class="sg-a lead"><b>LEADING</b></div>`}${S.bh ? `<div class="sg-b"><b>${U.esc(S.bh.ab)}</b><em>−${S.bh.t.toFixed(1)}</em></div>` : ""}`; } } else gpx.hidden = true; }
    const sbx = $("ptStop"); if (sbx) { const L = G.lastStop; if (L && G.clock < L.until && !G.p2) { if (sbx.hidden || sbx.dataset.t !== String(L.t)) { sbx.hidden = false; sbx.dataset.t = String(L.t);
        sbx.innerHTML = `<div class="sb-h">PIT STOP${L.best ? `<em>Fastest of the race</em>` : ""}</div><div class="sb-t ${L.best ? "best" : L.t > 3.4 ? "slow" : ""}">${L.t.toFixed(2)}<small>s</small></div><div class="sb-ty"><i style="background:${TY[L.from].c}"></i>${TY[L.from].n}<span>→</span><i style="background:${TY[L.to].c}"></i>${TY[L.to].n}${L.nut ? " · wheel nut" : ""}</div>`; } }
      else sbx.hidden = true; }
    const wxe = $("ptWx"); if (wxe && G.wx && !(G._wxT > G.clock - .5 && G._wxT <= G.clock)) { G._wxT = G.clock; const W = G.wx, t = G.raceT || 0, ic = W.rain > .55 ? "⛈" : W.rain > .05 ? "🌧" : t < W.t0 ? "⛅" : "☀", fc = t < W.t0 ? (W.t0 - t < (G.opt || 90) * 2 ? `Rain in ~${Math.max(1, Math.round((W.t0 - t) / 60))} min` : "Dry for now") : W.rain > .55 ? "Heavy rain" : W.rain > .05 ? "Light rain" : W.weff > .1 ? "Drying" : "Dry";
      wxe.hidden = false; wxe.innerHTML = `<span class="ic">${ic}</span><div><b>${fc}</b><i><u style="width:${Math.round(W.weff * 100)}%"></u></i><em>Track ${Math.round(W.weff * 100)}% wet</em></div>`; }
    const sc = $("ptSC"); if (sc) { const S = G.sc; if (S && G.clock >= S.t0) { sc.className = "f1-sc show " + S.type.toLowerCase(); sc.innerHTML = S.type === "VSC" ? `<b>VSC</b><span>${S.ending ? "ENDING" : "VIRTUAL SAFETY CAR"}</span><em class="${S.delta >= 0 ? "ok" : "bad"}">${S.delta >= 0 ? "+" : "−"}${Math.abs(S.delta).toFixed(1)}</em>` : `<b>SC</b><span>${S.inLap ? "SAFETY CAR IN THIS LAP" : "SAFETY CAR"}</span>${S.giveT ? `<em class="bad">GIVE THE PLACE BACK</em>` : ""}`; } else if (S && G.clock < S.t0) { sc.className = "f1-sc show yel"; sc.innerHTML = `<b>⚑</b><span>YELLOW FLAG</span>`; } else sc.className = "f1-sc"; }
    if (G.reply && G.clock > G.reply.until) { G.reply = null; const rp = $("ptReply"); if (rp) rp.classList.remove("show"); }
    { // flags: a chip under the timer (red, double yellow, yellow, blue, then green for a moment once the track's clear)
      const w = $("ptw"); let fe = $("ptFlag"); if (!fe && w) { fe = document.createElement("div"); fe.id = "ptFlag"; fe.className = "pt-flag"; w.appendChild(fe); }
      if (fe) { const F = G.flags || {}, lv = F.lv || 0; let k = "", t = "";
        if (G.red) { k = "red"; t = "RED FLAG"; } else if (lv === 2) { k = "y2"; t = "DOUBLE YELLOW"; } else if (lv === 1) { k = "y"; t = "YELLOW FLAG"; } else if (F.blue) { k = "blue"; t = "BLUE FLAG"; }
        if (k) F.lastK = k, F.clearT = G.clock; else if (F.lastK && F.lastK !== "blue" && G.clock - (F.clearT || 0) < 2.5) { k = "green"; t = "TRACK CLEAR"; }
        const html = k ? `<i></i><b>${t}</b>${F.give ? "<span>GIVE THE PLACE BACK</span>" : ""}` : "";
        if (fe._h !== html) { fe._h = html; fe.innerHTML = html; fe.className = "pt-flag" + (k ? " show " + k : ""); } } }
    const dl = $("ptDelta");
    if (G.delta && G.delta.until > G.clock) { dl.textContent = fmtD(G.delta.d); dl.className = "pt-delta " + (G.delta.d <= 0 ? "good" : "bad"); } else dl.textContent = "";
    // dashboard: rev lights, gear, speed, battery, aero mode, Overtake
    const g = gearOf(G), lit = Math.round(g.rpm * 15), shift = g.rpm > .93 && g.gear < 7;
    [...$("ptRevs").children].forEach((el, i) => el.className = shift ? "b" : i < lit ? (i < 5 ? "g" : i < 10 ? "r" : "b") : "");
    $("ptSpd").textContent = Math.round(c.v * (G.cfg.units === "mph" ? 2.237 : 3.6)); $("ptGear").textContent = c.pit ? "P" : c.rev ? "R" : g.shown;
    $("ptBat").style.width = Math.round(G.bat * 100) + "%"; $("ptBat").className = G.boost ? "on" : "";
    const ae = $("ptAero"), zone = G.tr.zones[c.idx] && !(G.sc && G.clock >= G.sc.t0); ae.textContent = c.pit || G.limiter ? "PIT LIMITER" : G.inPL ? "LIMITER: PRESS L" : G.noAero ? "" : G.slm ? (G.drs ? "DRS OPEN" : "STRAIGHT MODE") : zone ? (G.drs ? "DRS ZONE" : "SLM AVAILABLE") : (G.drs ? "DRS" : "CORNER MODE"); ae.style.display = ae.textContent ? "" : "none"; ae.className = "pill " + (c.pit || G.limiter ? "lim" : G.inPL ? "lim warn" : G.slm ? "on" : zone ? "av" : ""); if (!c.pit && !G.limiter && !G.inPL) { if ((c.tow || 0) > .35 && c.v > 50) { ae.textContent += " · TOW"; } else if ((c.dirty || 0) > .4 && c.v > 25 && c.v < G.m.vmax * .8) ae.textContent += " · DIRTY AIR"; }
    const ot = $("ptOT"); if (ot) { const avail = G.otLap === Math.floor(c.dist / G.tr.len); ot.className = "pill " + (G.boost ? "on" : avail ? "av" : ""); ot.textContent = G.boost ? "OVERTAKE ON" : "OVERTAKE"; }
    const ty = $("ptTyre"); if (ty && (!G.tyHud || G.clock - G.tyHud > .4)) { G.tyHud = G.clock; ty.innerHTML = tyreWidget(G.tyre) + (G.boxReq ? `<div class="box">BOX · ${TY[G.next].n.toUpperCase()}</div>` : c.pit ? `<div class="box">${c.pit.ph === "stop" ? "PIT STOP" : "PIT LANE · 80 KM/H"}</div>` : ""); }
    // the pit-stop clock: counts while you're stationary, then holds the time with a verdict
    const pt = $("ptPit"); if (pt) {
      if (c.pit && c.pit.ph === "stop" && !c.pit.garage) { G.pitShow = { t: c.pit.stop - Math.max(0, c.pit.t), until: G.clock + 3, done: c.pit.t <= 0, total: c.pit.stop, rep: c.pit.repair }; }
      else if (G.pitShow && !G.pitShow.done) { G.pitShow.done = true; G.pitShow.t = G.pitShow.total; G.pitShow.until = G.clock + 3; }
      const S = G.pitShow;
      if (S && S.until > G.clock) { const v = S.rep ? "WING CHANGE" : S.t < 2.3 ? "LIGHTNING STOP" : S.t < 2.7 ? "GOOD STOP" : "SLOW STOP"; pt.className = "f1-pit show" + (S.done ? " done" : ""); pt.innerHTML = `<span>${S.done ? v : "STATIONARY"}</span><b>${S.t.toFixed(2)}<small>s</small></b>`; }
      else pt.className = "f1-pit";
    }
    const mf = $("ptMfd"); if (mf && G.cfg.mfd && (!G.mfHud || G.clock - G.mfHud > .3)) { G.mfHud = G.clock; mf.hidden = false; mf.innerHTML = mfd(G); }
    const bc = $("ptBC"); if (bc) { if (G.bc && G.bc.until > G.clock) { if (bc.dataset.k !== G.bc.txt) { bc.dataset.k = G.bc.txt; bc.innerHTML = `<div class="bc-h"><b>TEAM RADIO</b></div><div class="bc-who"><i style="background:${G.bc.col}"></i>${U.esc(G.bc.ab)}</div><div class="bc-txt">“${U.esc(G.bc.txt)}”</div><div class="bc-wave">${"<s></s>".repeat(18)}</div>`; } bc.className = "f1-bc show"; } else bc.className = "f1-bc"; }
    const rd = $("ptRadio"); if (G.radioMsg && G.radioMsg.until > G.clock) { rd.innerHTML = `<b>📻 ENGINEER</b>${U.esc(G.radioMsg.txt)}`; rd.className = "f1-radio show"; } else { rd.className = "f1-radio"; if (G.radioMsg) G.radioMsg = null; }
    const fe = $("ptFia"); if (fe) { const live = (G.fiaQ || []).filter(m => m.until > G.clock), key = live.map(m => m.id).join(","); if (key !== fe.dataset.k) { fe.dataset.k = key; fe.innerHTML = live.map(m => `<div class="fia-msg ${m.cls}"><div class="fia-h"><b>FIA</b><span>${U.esc(m.title)}</span></div>${m.lines.map(l => `<div>${U.esc(l)}</div>`).join("")}</div>`).join(""); } }
    const t = $("ptToast"); if (G.toast && G.toast.until > G.clock) { t.textContent = G.toast.txt; t.className = "pt-toast show " + G.toast.cls; } else t.className = "pt-toast";
    // proximity arrows: red on the side where a car is alongside or right behind you
    let L = 0, Rr = 0;
    if (G.cfg.arrows && race && !c.pit) G.ai.forEach(a => {
      if (a.pit) return;
      const dx = a.x - c.x, dy = a.y - c.y, fw = dx * Math.cos(c.h) + dy * Math.sin(c.h), lat = -dx * Math.sin(c.h) + dy * Math.cos(c.h);
      if (fw > -16 && fw < 5 && Math.abs(lat) < 7) { const k = U.clamp(1 - (Math.hypot(fw, lat) - 3) / 14, .15, 1); if (lat > .6) Rr = Math.max(Rr, k); else if (lat < -.6) L = Math.max(L, k); else if (fw < 0) { L = Math.max(L, k * .8); Rr = Math.max(Rr, k * .8); } }
    });
    $("ptPxL").style.opacity = L; $("ptPxR").style.opacity = Rr; $("ptBack").style.display = G.lookBack ? "block" : "none";
    // countdown / lights
    const Lt = $("ptLights"), fmE = $("ptForm");
    if (fmE) { const F = G.form; if (F && (G.phase === "form" || G.phase === "preform")) { const rem = F.slot.dist - G.car.dist; fmE.hidden = false;
        fmE.innerHTML = `<b>FORMATION LAP</b><span>${G.phase === "preform" ? "Wait for the green lights" : F.inPos ? "In position · wait for the lights" : rem < 400 ? `Your grid box (P${(G.myGrid || 0) + 1}) · ${Math.max(0, Math.round(rem))} m` : "Hold your position"}</span>${!F.inPos && G.phase === "form" && rem < 400 ? `<i><u style="width:${Math.round(U.clamp(1 - rem / 400, 0, 1) * 100)}%"></u></i>` : ""}`; }
      else if (G.phase === "prestart") { fmE.hidden = false; fmE.innerHTML = `<b class="blue">PRE-START</b><span>Lights in ${Math.max(1, Math.ceil(5 - G.preT))}</span>`; }
      else if (G.mpit && G.mpit.ph === "in" && G.inPL) { const d = Math.max(0, Math.round(G.mpit.box - G.mpit.sp)); fmE.hidden = false; fmE.innerHTML = `<b>YOUR BOX</b><span>${G.limiter ? "" : "Limiter! Press L · "}${d} m · ${TY[G.next].n}s ready</span><i><u style="width:${Math.round(U.clamp(1 - d / 300, 0, 1) * 100)}%"></u></i>`; }
      else fmE.hidden = true; }
    if (G.phase === "count") { Lt.style.display = "none"; centerCard(`<div class="pt-count">${3 - Math.floor(G.countT)}</div>`); }
    else if (["lights", "preform", "prestart", "form"].includes(G.phase) && !(G.V && G.V.real)) { const LS = lampState(G), any = LS.rep.some(Boolean); Lt.style.display = any ? "flex" : "none"; [...Lt.children].forEach((el, i) => el.className = LS.rep[i] === "r" ? "on" : LS.rep[i] === "g" ? "on g" : LS.rep[i] === "b" ? "on b" : ""); }
    else if (G.V && G.V.real && ["lights", "preform", "prestart"].includes(G.phase)) Lt.style.display = "none";
    else { Lt.style.display = "none"; if (G.phase === "run" && $("ptCenter").style.display !== "none" && !G.endShown && !G.paused && !G.garCard) centerCard(""); }
    // race tower with each car's tyre
    if (race) {
      if (G.clock - (G.towerT || 0) > .25) {
        G.towerT = G.clock;
        const order = standingsNow(G), mi = order.findIndex(x => x.mine), from = U.clamp(mi - 3, 0, Math.max(0, order.length - 8));
        $("ptLeft").innerHTML = `<div class="pt-pos">P${mi + 1}<small>/${order.length}</small></div>` + order.slice(from, from + 8).map((x, i) => {
          const L0 = order[0], gs = x.fin != null && L0.fin != null ? x.fin - L0.fin : (L0.fin != null ? G.laps * G.tr.len : L0.dist) - x.dist;
          const gap = x.dnf ? "OUT" : i + from === 0 ? "Leader" : x.pit ? "PIT" : "+" + Math.max(0, x.fin != null && L0.fin != null ? gs : gs / Math.max(20, G.car.v || 60)).toFixed(1);
          return `<div class="pt-row ${x.mine ? "me" : ""}"><b>${i + from + 1}</b><i style="background:${x.col}"></i><span>${U.esc(x.ab)}</span><u style="border-color:${TY[x.ty.c].c}">${x.ty.c}</u><em>${gap}</em></div>`; }).join("");
      }
    } else $("ptLeft").innerHTML = G.opt ? `<div class="pt-row"><span>Perfect lap</span><em>${fmt(G.opt)}</em></div>` + G.lapsDone.slice(-8).map((l, i) => `<div class="pt-row ${l === G.best ? "me" : ""}"><b>${G.lapsDone.length > 8 ? G.lapsDone.length - 8 + i + 1 : i + 1}</b><span>${fmt(l)}</span><em>${(l / G.opt * 100).toFixed(1)}%</em></div>`).join("") : "";
    const mm = $("ptMini"); if (mm && G.cfg.minimap) miniMap(mm, G);
  }
  function endQuali() {
    G.endShown = true; const g = G;
    centerCard(`<div class="pt-title">${g.best ? fmt(g.best) : "No lap"}</div><div class="pt-meta">${g.best ? `${(g.best / g.opt * 100).toFixed(1)}% of the perfect lap` : "Finish a full lap without cutting the track"}</div>
      <div class="pt-res">${g.lapsDone.map((l, i) => `<div class="${l === g.best ? "me" : ""}"><b>Lap ${i + 1}</b><span>${fmt(l)}</span></div>`).join("")}</div>
      <div class="row" style="gap:10px;justify-content:center"><button class="pt-go ghost" data-a="trk:replay">▶ Replay</button><button class="pt-go ghost" data-a="trk:tel">📈 Telemetry</button><button class="pt-go ghost" data-a="trk:retry">Try again</button><button class="pt-go" data-a="trk:done">${g.best ? "Use this lap" : "Let the sim qualify"}</button></div>`);
  }
  function endRace() {
    G.phase = "done"; G.endShown = true; G.cheerT = G.clock;
    if (G.retired) G.myFin = null; else if (G.pen) G.myFin += G.pen;
    // rivals still running: work out when they'd have finished at their pace
    G.ai.forEach(a => { if (a.dnf) { a.fin = null; return; } if (a.fin == null) a.fin = G.raceT + (a.pit ? (a.pit.ph === "stop" ? a.pit.t : 0) + 12 : 0) + (G.laps * G.tr.len - a.dist) / (G.tr.len / (a.prof.T / a.k)); if (a.pen && !a.penDone) { a.fin += a.pen; a.penDone = true; } });
    if (G.p2 && G.p2.fin == null) { const c2 = G.p2.G2.car; G.p2.fin = G.raceT + Math.max(0, G.laps * G.tr.len - c2.dist) / Math.max(20, c2.v || 40); }
    if (G.myFin == null && !G.retired) G.myFin = G.raceT + Math.max(0, G.laps * G.tr.len - G.car.dist) / Math.max(20, G.car.v || 40);
    const order = standingsNow(G), my = order.findIndex(x => x.mine);
    let PR = null;
    if (GP.Profile && !G.p2 && !G.bot) try {
      const P = GP.Profile.get(), rv = P.rival ? order.findIndex(x => !x.mine && x.d === P.rival) : -1, aiBest = Math.min(...G.ai.map(a => a.prof.T / a.k));
      PR = GP.Profile.record({ circuit: G.tr.id, title: G.opts.title, pos: my + 1, field: order.length, grid: (G.myGrid || 0) + 1, fl: !!(G.best && G.best < aiBest), wet: !!(G.wet || (G.wx && G.wx.weff > .3)), pen: G.pen || 0, dnf: !!G.retired,
        rival: rv >= 0 ? { name: order[rv].name || order[rv].ab, pos: rv + 1, dnf: !!order[rv].dnf } : null, stops: (G.pitLog || []).filter(x => x.who === "me").map(x => x.t) });
    } catch (e) { console.warn(e); }
    G.profRes = PR;
    if (G.retired) radio(G, "Okay, box and retire the car. Sorry mate.", 6);
    else radio(G, my === 0 ? "YES! P1! What a drive!" : my < 3 ? `P${my + 1}. Podium! Great job.` : my < 10 ? `P${my + 1}. Good points today.` : `P${my + 1}. We'll go again next time.`, 8);
    centerCard(`<div class="pt-title">${G.retired ? "DNF" : "P" + (my + 1)}</div><div class="pt-meta">${G.retired ? (G.retired === "Retired" ? `You retired on lap ${G.retLap}` : `Out on lap ${G.retLap}: ${G.retired.toLowerCase()}`) : `Your time ${fmt(G.myFin)}${G.pen ? ` (includes +${G.pen} s penalties)` : ""}`} · fastest lap ${fmt(G.best)} · ${G.stops} stop${G.stops === 1 ? "" : "s"}</div>
      ${PR && (PR.rival || PR.badges.length) ? `<div class="pt-prof">${PR.rival ? `<div class="pp-rv ${PR.rival.beat ? "w" : "l"}"><b>RIVAL</b> ${PR.rival.beat ? "You beat" : "Beaten by"} ${U.esc(PR.rival.name)} · ${PR.rival.h2h[0]}–${PR.rival.h2h[1]}<i>${U.esc(GP.Profile.rivalLine(PR.rival))}</i></div>` : ""}${PR.badges.map(b => `<div class="pp-b">TROPHY UNLOCKED · <b>${U.esc(b)}</b></div>`).join("")}</div>` : ""}
      <div class="pt-res">${order.slice(0, 10).map((x, i) => `<div class="${x.mine ? "me" : ""}"><b>${i + 1}</b><i style="background:${x.col}"></i><span>${U.esc(x.mine ? "YOU" : x.name || x.ab)}<small>${U.esc(x.mine ? (G.opts.look && G.opts.look.name) || "" : x.team || "")}</small></span><u>${x.stops || 0} stop${x.stops === 1 ? "" : "s"}</u><em>${x.fin == null ? "DNF" : i ? "+" + (x.fin - order[0].fin).toFixed(1) + "s" : fmt(x.fin)}</em></div>`).join("")}${my >= 10 ? `<div class="me"><b>${G.retired ? "–" : my + 1}</b><i style="background:${G.col}"></i><span>YOU</span><em>${G.retired ? "DNF" : "+" + (G.myFin - order[0].fin).toFixed(1) + "s"}</em></div>` : ""}</div>
      <div class="row" style="gap:10px;justify-content:center"><button class="pt-go ghost" data-a="trk:replay">▶ Replay &amp; photos</button><button class="pt-go ghost" data-a="trk:tel">📈 Telemetry</button><button class="pt-go ghost" data-a="trk:retry">↺ Race again</button><button class="pt-go" data-a="trk:done">Save the result</button></div>`);
    if (!G.retired && !G.p2 && G.view === "3d" && G.V && G.cfg.podium !== false) { try { if (podium(G, order)) centerCard(""); } catch (e) { console.warn(e); } }
  }
  function stop() { hushRadio(); cancelAnimationFrame(raf); Object.keys(keys).forEach(k => keys[k] = false); if (G) { audioOff(G); if (G.V) { try { (G.V.P ? G.V.P.dispose() : G.V.renderer.dispose()); } catch (e) {} } } }
  function finish(save, silent) {
    if (!G) return; stop();
    const g = G; G = null; GP.close();
    if (g.mode === "practice") { g.opts.onDone && g.opts.onDone(save || g.lapsDone.length ? { best: g.best, opt: g.opt, ratio: g.best ? g.best / g.opt : null, laps: g.lapsDone } : null); return; }
    if (!save) { if (g.opts.onDone && !silent) g.opts.onDone(null); return; }
    if (g.qs) { g.opts.onDone && g.opts.onDone({ live: true, seg: g.qs.seg, times: g.qs.res || {}, best: g.best, opt: g.opt, ratio: g.best ? g.best / g.opt : null, laps: g.lapsDone }); return; }
    if (g.mode === "race") {
      const order = standingsNow(g).map(x => ({ d: x.mine ? g.opts.grid.find(q => q.mine).d : x.mine2 ? g.p2.g.d : x.d, fin: x.fin, best: x.mine ? g.best : x.mine2 ? g.p2.best : x.prof.T / x.k, mine2: !!x.mine2, mine: !!x.mine, stops: x.stops || 0,
        out: x.mine && g.retired ? (g.retired === "Damage" ? "Accident" : "Retired") : x.dnf || null, frac: x.mine ? U.clamp(g.car.dist / (g.laps * g.tr.len), 0, 1) : x.dnf ? U.clamp(x.dist / (g.laps * g.tr.len), 0, 1) : 1 }));
      g.opts.onDone && g.opts.onDone({ order, best: g.best, laps: g.laps });
    } else g.opts.onDone && g.opts.onDone({ best: g.best, opt: g.opt, ratio: g.best ? g.best / g.opt : null, laps: g.lapsDone });
  }
  GP.on("trk:begin", () => act("start"));
  GP.on("trk:board", () => { if (!G) return; const id = G.tr.id, nm = G.tr.name; finish(true); setTimeout(() => GP.Board && GP.Board.open(id, nm), 60); });
  GP.on("trk:done", () => finish(true));
  GP.on("trk:quit", () => finish(false));
  GP.on("trk:view", () => act("cam"));
  GP.on("trk:resume", () => resume());
  GP.on("trk:garage", () => { if (!G) return; G.dmg = DMG0(); G.terminal = false; G.bigCrash = false; G.lapOn = false; G.lapBad = false; toGarage(G); resume(); flash(G, "Back in the garage: car repaired", "good", 2.5); });
  GP.on("trk:retire", () => retire(G && G.terminal ? "Damage" : "Retired"));
  GP.on("trk:retry", () => { if (!G) return; const o = G.opts; finish(false, true); drive(o); });
  // ======================= F1-game features =======================
  // ---------- car setup: wings, differential, brake bias, ride height, tyre pressures (saved per circuit) ----------
  const SETUP_DEF = { fw: 25, rw: 25, diff: 55, bb: 57, rh: 5, tp: 50 };
  const SETUP_PRESETS = { low: { fw: 8, rw: 5, diff: 65, bb: 56, rh: 4, tp: 60, n: "Low downforce (Monza, Las Vegas)" }, bal: Object.assign({ n: "Balanced" }, SETUP_DEF), high: { fw: 45, rw: 48, diff: 45, bb: 58, rh: 6, tp: 40, n: "High downforce (Monaco, Hungary)" } };
  const setupOf = id => Object.assign({}, SETUP_DEF, ((GP.settings().f1setup || {})[id]) || {});
  function applySetup(G) {
    const S = G.su = setupOf(G.tr.id), m = Object.assign({}, G.mBase), aN = (S.fw + S.rw) / 100, tp = S.tp / 100;
    m.l1 = (m.l1 == null ? 19 : m.l1) * (.86 + .28 * aN) * (1 + .05 * (5 - S.rh) / 4); m.vmax *= (1.03 - .06 * aN) * (1 + .006 * (tp - .5)); m.grip *= 1 + .03 * (.5 - tp);
    G.m = m; G.prof = bestLap(G.tr, m, G.tr.zones); G.opt = G.prof.T;
  }
  const setupOk = G => G.mode !== "race" || G.phase === "ready" || G.held || G.car.pit;
  function setupView(G) {
    const S = setupOf(G.tr.id), ok = setupOk(G); let el = document.getElementById("ptSetup");
    if (!el) { el = document.createElement("div"); el.id = "ptSetup"; el.className = "f1-tel f1-setup"; document.getElementById("ptw").appendChild(el); }
    const sl = (k, name, lo, hi, show, left, right, hint) => `<div class="su-row"><div class="su-h"><b>${name}</b><span>${hint}</span></div><div class="su-ctl"><em>${left}</em><input type="range" min="${lo}" max="${hi}" value="${S[k]}" data-su="${k}" ${ok ? "" : "disabled"}><em>${right}</em><b class="num" id="su_${k}">${show(S[k])}</b></div></div>`;
    const vT = Math.round(G.m.vmax * 3.6 * (G.noAero ? 1 : SLM_V));
    el.innerHTML = `<div class="tel-h"><b>🔧 CAR SETUP</b><span>${U.esc(GP.Track.get(G.tr.id).name || G.tr.id)}${ok ? "" : " · parc fermé: changes only before the start or in the pits"}</span><div class="grow"></div><button class="pt-go ghost sm" data-a="trk:sux">Done</button></div>
      <div class="su-pre">${Object.entries(SETUP_PRESETS).map(([k, p]) => `<button class="pt-go ghost sm" data-a="trk:supre" data-k="${k}" ${ok ? "" : "disabled"}>${p.n}</button>`).join("")}</div>
      <div class="su-grid"><div class="su-col"><h4>Aerodynamics</h4>
        ${sl("fw", "Front wing", 1, 50, v => v, "less", "more", "More: sharper turn-in, the rear gets lighter")}
        ${sl("rw", "Rear wing", 1, 50, v => v, "less", "more", "More: a planted rear, but slower on the straights")}
        <h4>Transmission &amp; brakes</h4>
        ${sl("diff", "Differential (on throttle)", 10, 100, v => v + "%", "open", "locked", "Locked: better traction, more understeer on exit")}
        ${sl("bb", "Brake bias", 50, 70, v => v + "% F", "rear", "front", "Front: stable but locks the fronts sooner")}</div>
      <div class="su-col"><h4>Suspension &amp; tyres</h4>
        ${sl("rh", "Ride height", 1, 10, v => v, "low", "high", "Low: more downforce, harsher over kerbs")}
        ${sl("tp", "Tyre pressures", 0, 100, v => (21 + v / 100 * 4).toFixed(1) + " psi", "low", "high", "Low: more grip; high: a little more top speed")}
        <div class="su-sum" id="suSum"><div><span>Top speed</span><b>${vT} km/h</b></div><div><span>Perfect lap</span><b>${fmt(G.opt)}</b></div><div><span>Balance</span><b>${S.fw - S.rw > 4 ? "Oversteer" : S.rw - S.fw > 4 ? "Understeer" : "Neutral"}</b></div></div></div></div>`;
    el.style.display = "flex"; if (G.phase === "run" && !G.paused) { G.paused = true; el.dataset.paused = ""; } else el.dataset.paused = el.dataset.paused || "1";
  }
  function setSetup(G, patch) {
    const set = GP.settings(); set.f1setup = Object.assign({}, set.f1setup || {}); set.f1setup[G.tr.id] = Object.assign(setupOf(G.tr.id), patch); GP.saveSettings();
    applySetup(G); const S = G.su, $ = id => document.getElementById(id);
    Object.keys(patch).forEach(k => { const e = $("su_" + k); if (e) e.textContent = k === "diff" ? S[k] + "%" : k === "bb" ? S[k] + "% F" : k === "tp" ? (21 + S[k] / 100 * 4).toFixed(1) + " psi" : S[k]; });
    const sum = $("suSum"); if (sum) sum.innerHTML = `<div><span>Top speed</span><b>${Math.round(G.m.vmax * 3.6 * (G.noAero ? 1 : SLM_V))} km/h</b></div><div><span>Perfect lap</span><b>${fmt(G.opt)}</b></div><div><span>Balance</span><b>${S.fw - S.rw > 4 ? "Oversteer" : S.rw - S.fw > 4 ? "Understeer" : "Neutral"}</b></div>`;
  }
  GP.on("trk:setup", () => G && setupView(G));
  GP.on("trk:sux", () => { const el = document.getElementById("ptSetup"); if (el) { el.style.display = "none"; if (!el.dataset.paused && G && G.phase === "run" && !document.querySelector("#ptCenter.pause")) G.paused = false; } });
  GP.on("trk:supre", el => { if (!G || !setupOk(G)) return; const p = Object.assign({}, SETUP_PRESETS[el.dataset.k]); delete p.n; setSetup(G, p); setupView(G); });
  document.addEventListener("input", e => { const k = e.target.dataset && e.target.dataset.su; if (!k || !G || !setupOk(G)) return; setSetup(G, { [k]: +e.target.value }); });

  // ---------- sector times: purple (fastest of anyone), green (your best), yellow (slower) ----------
  function sectors(G, before) {
    const tr = G.tr, b3 = [tr.len / 3, tr.len * 2 / 3, tr.len], c = G.car, T = G.sec || (G.sec = { pb: [null, null, null], ob: [null, null, null], cur: [], st: null, k: 0, col: [] });
    const cross = (d0, d1, b) => { const L0 = Math.floor((d0 - b) / tr.len), L1 = Math.floor((d1 - b) / tr.len); return L1 > L0; };
    const best = (i, t) => { if (T.ob[i] == null || t < T.ob[i]) T.ob[i] = t; };
    // the rivals set sector times too
    if (G.mode === "race") G.ai.forEach(a => { if (a.dnf || a.pit) { a.secL = null; a.secD = a.dist; return; } const d = a.dist; if (a.secD != null) b3.forEach((b, i) => { if (cross(a.secD, d, b)) { if (a.secL && a.secL.k === (i + 2) % 3) best(i, G.raceT - a.secL.t); a.secL = { k: i, t: G.raceT }; } }); a.secD = d; });
    const now = G.mode === "race" ? G.raceT : G.clock;
    b3.forEach((b, i) => {
      if (!cross(before, c.dist, b)) return;
      const k = i;
      // finishing sector `k` (0-based: boundary 0 ends sector 1)
      if (T.st != null && T.k === k && !c.pit && !T.dirty) {
        const t = now - T.st, pb = T.pb[k] == null || t < T.pb[k], ob = T.ob[k] == null || t <= T.ob[k];
        T.cur[k] = t; T.col[k] = ob ? "p" : pb ? "g" : "y"; if (pb) T.pb[k] = t; best(k, t);
      }
      if (k === 2) { T.lastCur = T.cur.slice(); T.lastCol = T.col.slice(); T.cur = []; T.col = []; T.dirty = !!c.pit; }
      T.st = now; T.k = (k + 1) % 3;
      // split gaps: the car ahead and the car behind at every sector line (race only)
      if (G.mode === "race" && G.phase === "run" && !G.p2) {
        const by = G.all.filter(o => o !== c && !o.dnf).map(o => ({ o, d: o.dist - c.dist })), v = Math.max(25, c.v || 60);
        const ah = by.filter(x => x.d > 0).sort((a, b) => a.d - b.d)[0], bh = by.filter(x => x.d < 0).sort((a, b) => b.d - a.d)[0];
        G.splitGap = { until: G.clock + 4.5, ah: ah && { ab: ah.o.ab, t: ah.d / v }, bh: bh && { ab: bh.o.ab, t: -bh.d / v }, k };
      }
    });
    if (c.pit) T.dirty = true;
  }
  const secHtml = G => { const T = G.sec; if (!T || G.cfg.sectors === false) return ""; const now = G.mode === "race" ? G.raceT : G.clock;
    return [0, 1, 2].map(i => { const t = T.cur[i], cl = T.col[i]; const run = T.k === i && T.st != null && t == null; return `<div class="sec ${cl || (run ? "run" : "")}"><span>S${i + 1}</span><b>${t != null ? t.toFixed(3) : run ? (now - T.st).toFixed(1) : "–"}</b></div>`; }).join(""); };

  // ---------- Safety Car and Virtual Safety Car ----------
  // A rival can stop on track (a crash or a failure): a car stopped in a dangerous place brings out the Safety Car,
  // a failure the Virtual Safety Car. Under the VSC everyone keeps to a slower delta; under the Safety Car the field
  // queues up behind it, no overtaking, until "Safety car in this lap" and a restart at the line.
  function planIncident(G) {
    if (G.mode !== "race" || G.cfg.safetyCar === false || G.laps < 3 || !G.ai.length) return;
    if (Math.random() > (G.wet ? .8 : .6)) return;
    const a = G.ai[Math.floor(Math.random() * G.ai.length)], lap = 1 + Math.floor(Math.random() * Math.max(1, G.laps - 2));
    G.inc = { a, at: lap * G.tr.len + (.15 + Math.random() * .7) * G.tr.len, crash: Math.random() < .55 };
  }
  function scStep(G, h) {
    const tr = G.tr, I = G.inc;
    if (I && !I.done && I.a.dist >= I.at && !I.a.pit && I.a.fin == null) {
      I.done = true; const a = I.a; a.dnf = I.crash ? "Accident" : U.pick(["Engine", "Power unit", "Gearbox", "Hydraulics"]); a.v = 0; a.lane = (a.lane >= 0 ? 1 : -1) * (HW + (I.crash ? 6 : 3.5)); placeAI(G, a); a.h += I.crash ? (Math.random() - .5) * 1.2 : 0;
      const turn = turnAt(G, ((a.dist % tr.len) + tr.len) % tr.len);
      fia(G, I.crash ? "INCIDENT" : "CAR STOPPED", [`${carTag(G, a)}`, I.crash ? `Turn ${turn} · Crash` : `Turn ${turn} · ${a.dnf} failure`], { cls: "inv", secs: 6 });
      radio(G, I.crash ? `${a.ab} has crashed at turn ${turn}. Yellow flags.` : `${a.ab} has stopped. Yellow flags, careful.`, 4);
      const type = I.crash ? "SC" : "VSC";
      G.sc = { type, t0: G.clock, end: G.clock + (type === "SC" ? 45 + G.laps * 2 : 22 + Math.random() * 10), delta: 0, warn: 0, pos0: null, giveT: null };
      if (type === "SC") { const lead = standingsNow(G).find(x => !x.dnf && !x.pit && x.fin == null); G.sc.dist = (lead ? lead.dist : G.car.dist) + 220; G.sc.v = 0; }
      setTimeout(() => G && G.sc && fia(G, type === "SC" ? "SAFETY CAR DEPLOYED" : "VIRTUAL SAFETY CAR DEPLOYED", [type === "SC" ? "No overtaking. Queue up behind the Safety Car." : "Slow down: keep your delta positive. No overtaking."], { cls: "pen", secs: 7 }), 1800);
      G.sc.t0 += 1.8;
      if (!G.car.pit && G.laps - Math.floor(G.car.dist / G.tr.len) > 2) setTimeout(() => G && G.sc && radioAsk(G, `${type === "SC" ? "Safety car" : "VSC"}. Cheap pit stop if you want one. Box?`, [[`Box for ${TY[G.next].n}s`, () => { G.boxReq = true; }, "Box, box, box!"], ["Stay out", () => { }, "Okay, we stay out and keep track position."]], 10), 4200);
    }
    const S = G.sc; if (!S) return;
    const c = G.car;
    if (G.clock < S.t0) return;
    if (S.type === "SC") {
      // the Safety Car itself: about 60% of racing speed, slowing for the corners
      const i = Math.floor(((S.dist % tr.len) + tr.len) % tr.len / tr.len * tr.n) % tr.n, tv = Math.min(52, G.prof.v[i] * .62);
      S.v += U.clamp(tv - S.v, -9 * h, 6 * h); S.dist += S.v * h;
      if (!S.inLap && G.clock > S.end) { S.inLap = true; S.inDist = (Math.floor(S.dist / tr.len) + 1) * tr.len - PIT.inLen; fia(G, "SAFETY CAR IN THIS LAP", ["Get ready for the restart at the line."], { cls: "nfa", secs: 7 }); radio(G, "Safety car in this lap. Warm the tyres, be ready.", 4); }
      if (S.inLap && S.dist >= S.inDist && !S.gone) { S.gone = true; S.goneAt = S.dist; }
    } else {
      // VSC delta: plus is good (slower than the delta), minus means you're too fast
      const i = c.idx, ref = Math.max(14, G.prof.v[i] * .6);
      if (!c.pit && G.phase === "run") S.delta += h * (1 - c.v / ref);
      S.delta = Math.min(S.delta, 6);
      if (S.delta < -.6) { S.warn += h; if (S.warn > 3) { S.warn = -6; addPen(G, 5, "Exceeding the VSC delta"); } } else S.warn = Math.max(0, S.warn - h);
      if (!S.ending && G.clock > S.end) { S.ending = true; S.greenAt = G.clock + 5; fia(G, "VSC ENDING", ["Green flag in a few seconds."], { cls: "nfa", secs: 5 }); }
      if (S.ending && G.clock > S.greenAt) { fia(G, "TRACK CLEAR", ["Green flag. Racing resumes."], { cls: "nfa", secs: 4 }); flash(G, "GREEN FLAG", "go", 1.5); clearSC(G); return; }
    }
    // no overtaking under yellow: a place gained has to be given back
    if (G.phase === "run" && !c.pit) {
      const pos = standingsNow(G).filter(x => !x.dnf).findIndex(x => x.mine);
      if (S.pos0 == null) S.pos0 = pos;
      if (pos < S.pos0 && S.giveT == null) { S.giveT = G.clock + 8; radio(G, "You overtook under yellow. Give the place back.", 4); }
      if (S.giveT != null && pos >= S.pos0) S.giveT = null;
      if (S.giveT != null && G.clock > S.giveT) { addPen(G, 5, "Overtaking under the safety car"); S.pos0 = pos; S.giveT = null; }
      if (pos > S.pos0) S.pos0 = pos;
    }
  }
  // ---------- flags: local yellows, double yellows, blue flags, red flag ----------
  // Marshal sectors: a yellow covers the stretch from 200 m before the problem to just past it. A car stopped on track
  // is a double yellow; a spin or a trip through the gravel a single one. Overtaking in a yellow zone means giving the
  // place back (or a penalty). Two cars out in the same few seconds, or one very heavy crash, stops the race: red flag.
  const YZ = [200, 60];
  function addYellow(G, s, dbl, secs, key) {
    const F = G.flags || (G.flags = { y: [] }), len = G.tr.len; s = ((s % len) + len) % len;
    const old = key && F.y.find(y => y.key === key); if (old) { old.until = Math.max(old.until, G.clock + secs); old.dbl = old.dbl || dbl; return old; }
    const y = { s, dbl, until: G.clock + secs, key, t0: G.clock }; F.y.push(y); return y;
  }
  function yellowAt(G, s) {
    const F = G.flags; if (!F) return 0; const len = G.tr.len; let lv = 0;
    for (const y of F.y) { let d = ((s - y.s) % len + len) % len; if (d > len / 2) d -= len; if (d > -YZ[0] && d < YZ[1]) lv = Math.max(lv, y.dbl ? 2 : 1); }
    return lv;
  }
  function aiCrashOut(G, a, other) {
    a.dnf = "Accident"; a.v = 0; a.lane = (a.lane >= 0 ? 1 : -1) * (HW + 4.5); placeAI(G, a); a.h += (Math.random() - .5) * 1.4;
    const turn = turnAt(G, ((a.dist % G.tr.len) + G.tr.len) % G.tr.len);
    fia(G, "INCIDENT", [`${carTag(G, a)}${other ? ", " + carTag(G, other) : ""}`, `Turn ${turn} · Collision`], { cls: "inv", secs: 6 });
    radio(G, `${a.ab} is out at turn ${turn}! Yellow flags.`, 4);
    const F = G.flags || (G.flags = { y: [] }); (F.outs = F.outs || []).push(G.clock);
    // two cars out within a few seconds: red flag; otherwise the Safety Car (or the VSC if it's already in the gravel)
    if (F.outs.filter(t => G.clock - t < 8).length >= 2 && !G.red && G.cfg.redFlags !== false && G.laps - Math.floor(G.car.dist / G.tr.len) > 2) { redFlag(G, "Multiple cars out at turn " + turn); return; }
    if (!G.sc && !G.red) {
      const type = Math.random() < .65 ? "SC" : "VSC"; G.sc = { type, t0: G.clock + 1.8, end: G.clock + 1.8 + (type === "SC" ? 45 + G.laps * 2 : 22 + Math.random() * 10), delta: 0, warn: 0, pos0: null, giveT: null };
      if (type === "SC") { const lead = standingsNow(G).find(x => !x.dnf && !x.pit && x.fin == null); G.sc.dist = (lead ? lead.dist : G.car.dist) + 220; G.sc.v = 0; }
      G.inc = G.inc || { done: true }; G.inc.extra = (G.inc.extra || []).concat([a]);
      setTimeout(() => G && G.sc && fia(G, type === "SC" ? "SAFETY CAR DEPLOYED" : "VIRTUAL SAFETY CAR DEPLOYED", [type === "SC" ? "No overtaking. Queue up behind the Safety Car." : "Slow down: keep your delta positive. No overtaking."], { cls: "pen", secs: 7 }), 1800);
    }
  }
  function flagStep(G, h) {
    const F = G.flags || (G.flags = { y: [] }), c = G.car, len = G.tr.len;
    F.y = F.y.filter(y => y.until > G.clock);
    // sources: cars stopped on track (double yellow while they're there), spins and trips off the road (single)
    G.ai.forEach(a => {
      if (a.dnf && !a.hide && !a.pit) addYellow(G, a.dist, true, 1.5, "out" + a.d);
      else if (a.mistake && G.clock - a.mistake < .2) addYellow(G, a.dist, false, 7, "mis" + a.d);
    });
    if (!c.pit && (c.off > .5 || (Math.abs(c.slip || 0) > .7 && c.v < 25))) addYellow(G, c.dist, c.v < 3, 7, "me");
    if (G.terminal && !c.pit) addYellow(G, c.dist, true, 1.5, "meout");
    // you in a yellow zone: lift, no overtaking
    const lv = c.pit ? 0 : yellowAt(G, c.dist), pos = standingsNow(G).filter(x => !x.dnf).findIndex(x => x.mine);
    if (lv && !F.inY) { F.inY = { pos, t: G.clock }; radio(G, lv === 2 ? "Double yellow ahead, car on track. Big lift, be ready to stop." : "Yellow flag. Careful, no overtaking.", 3); }
    if (G.red) { F.give = null; F.inY = null; }
    if (F.inY && lv && !G.red && pos < F.inY.pos && F.give == null && !(G.sc && G.clock >= G.sc.t0)) { F.give = { until: G.clock + 8, pos: F.inY.pos }; radio(G, "You passed under yellow! Give that place back.", 4); fia(G, "UNDER INVESTIGATION", [carTag(G), "Overtaking under yellow flags"], { cls: "inv", secs: 5 }); }
    if (!lv && F.inY) F.inY = null;
    if (F.give) { if (pos >= F.give.pos) { F.give = null; flash(G, "Place given back", "good", 2); } else if (G.clock > F.give.until) { F.give = null; addPen(G, 5, "Overtaking under yellow flags"); } }
    if (lv === 2 && c.v > G.prof.v[c.idx] * .93 && !F.dyWarn) { F.dyWarn = G.clock; flash(G, "DOUBLE YELLOW: SLOW DOWN", "bad", 2); } else if (lv !== 2) F.dyWarn = 0;
    F.lv = lv; if (F.lastPos != null && pos < F.lastPos && !c.pit) G.cheerT = G.clock; F.lastPos = pos;
    // blue flag: a car a lap ahead right behind you on the road
    const blue = G.ai.find(a => !a.pit && !a.dnf && a.dist - c.dist > len * .5 && (((c.dist - a.dist) % len) + len) % len < 60);
    if (blue && !c.pit) { F.blueT = (F.blueT || 0) + h; if (F.blueT > .3 && !F.blueSaid) { F.blueSaid = true; radio(G, `Blue flags. ${blue.ab} is lapping you, let him by.`, 3); } if (F.blueT > 12) { F.blueT = 0; addPen(G, 5, "Ignoring blue flags"); } }
    else { F.blueT = Math.max(0, (F.blueT || 0) - h * 2); if (!F.blueT) F.blueSaid = false; }
    F.blue = !!blue;
    // the leader under a big crash of yours: red flag for a really heavy hit
    if (G.bigCrash && !F.bigSeen) { F.bigSeen = true; if (c.v < 3 && G.cfg.redFlags !== false && Math.random() < .5 && G.laps - Math.floor(c.dist / len) > 2 && !G.red) redFlag(G, "Heavy crash"); }
  }
  // ---------- red flag: everyone into the pit lane, then a standing restart from the grid ----------
  function redFlag(G, why) {
    G.red = { t0: G.clock, why, ph: "stop", order: standingsNow(G).filter(x => !x.dnf && x.fin == null && !x.mine2).map(x => x.mine ? "me" : x.d) }; G.sc = null; G.boost = false; G.slm = false;
    fia(G, "RED FLAG", [why, "Session suspended. All cars to the pit lane."], { cls: "pen", secs: 8 }); flash(G, "🟥 RED FLAG", "bad", 4);
    radio(G, "Red flag, red flag! Slow down and bring it into the pit lane.", 5);
    if (G.tv && G.tv.on) { tvBanner(G, "red" + G.clock, "RED FLAG", why, "#e10600"); tvSay(G, "And that's a red flag. The race is stopped."); }
  }
  function redStep(G, h) {
    const R = G.red, el = G.clock - R.t0;
    if (R.ph === "stop" && el > 5) { R.ph = "black"; R.blackT = G.clock; const w = document.getElementById("ptw"); if (w) { let b = document.getElementById("ptRed"); if (!b) { b = document.createElement("div"); b.id = "ptRed"; b.className = "pt-red"; w.appendChild(b); } b.innerHTML = `<div><b>RED FLAG</b><span>${U.esc(R.why)}</span><em>The cars line up in the pit lane. Repairs and new tyres are allowed. The race restarts from the grid.</em></div>`; b.classList.add("show"); } }
    if (R.ph === "black" && G.clock - R.blackT > 4.5) { R.ph = "go"; redRestart(G); const b = document.getElementById("ptRed"); if (b) b.classList.remove("show"); }
  }
  function redRestart(G) {
    const tr = G.tr, len = tr.len, now = standingsNow(G), order = G.red.order.map(k => now.find(x => (k === "me" ? x.mine : x.d === k) && !x.dnf)).filter(Boolean), lead = now.find(x => !x.dnf), base = Math.ceil((lead ? lead.dist : G.car.dist) / len + .001) * len;
    const gridS = i => -(i * 8 + 12);
    G.ai.forEach(a => { if (a.dnf) a.hide = true; });
    order.forEach((x, i) => {
      const d = base + gridS(i), p = at(tr, (((d % len) + len) % len) / len), side = i % 2 ? -2.4 : 2.4;
      if (x.mine) { const c = G.car; c.pit = null; c.dist = d; c.s = ((d % len) + len) % len; c.x = p.x - Math.sin(p.ang) * side; c.y = p.y + Math.cos(p.ang) * side; c.h = p.ang; c.v = 0; c.vy = 0; c.r = 0; c.ax = 0; c.ay = 0; c.steer = 0; c.lane = side; c.idx = nearest(tr, c.x, c.y).i;
        G.dmg = DMG0(); G.terminal = false; G.bigCrash = false; G.tyre = newTyres(G.next || "M", 80); G.next = nextTyre(G.tyre.c); G.boxReq = false; G.limiter = false; G.inPL = false; G.myGrid = i; return; }
      const a = G.ai.find(q => q.d === x.d); if (!a) return; a.pit = null; a.dist = d; a.v = 0; a.lane = a.laneT = side; a.rlk = 0; a.passT = 0; a.fwOff = null; a.fwD = 0; a.ty = { c: aiTyre(a), w: 0 }; placeAI(G, a);
    });
    G.red = null; G.flags = { y: [] }; G.held = true; G.phase = "lights"; G.lightT = 0; G.goAt = 5 + .2 + Math.random() * 1.2;
    fia(G, "RESTART", ["Standing start from the grid.", "Positions as they were before the red flag."], { cls: "nfa", secs: 6 }); radio(G, "Okay, we restart from the grid. New tyres on. Big launch, let's go!", 5);
  }
  function clearSC(G) { if (G.inc && G.inc.a) G.inc.a.hide = true; if (G.inc && G.inc.extra) G.inc.extra.forEach(a => a.hide = true); G.sc = null; }
  // how fast a rival may go under the Safety Car / VSC
  function scCap(G, a) {
    const S = G.sc; if (!S || G.clock < S.t0) return Infinity;
    const i = Math.floor(((a.dist % G.tr.len) + G.tr.len) % G.tr.len / G.tr.len * G.tr.n) % G.tr.n;
    if (S.type === "VSC") return a.prof.v[i] * .6;
    // queue behind the car ahead (or the Safety Car), 12 m apart
    let ahead = S.gone ? null : S.dist, best = 1e9;
    G.all.forEach(o => { if (o === a || o.dnf || o.pit || o.fin != null) return; const g = o.dist - a.dist; if (g > 0 && g < best) { best = g; ahead = o.dist; } });
    if (!S.gone && S.dist - a.dist > 0 && S.dist - a.dist < best) { best = S.dist - a.dist; }
    if (S.gone && best > 400) { // the leader controls the restart: green at the line
      if (Math.floor(a.dist / G.tr.len) > Math.floor(S.goneAt / G.tr.len)) { clearSC(G); fia(G, "GREEN FLAG", ["Racing resumes."], { cls: "nfa", secs: 4 }); flash(G, "GREEN FLAG", "go", 1.5); return Infinity; }
      return Math.min(46, a.prof.v[i] * .62);
    }
    const vAhead = S.gone ? 45 : S.v;
    return Math.max(8, Math.min(a.prof.v[i], vAhead + U.clamp((best - 14) * .35, -12, 30)));
  }

  // ---------- flashback: rewind the last few seconds (the F1 games' rewind) ----------
  const cloneCar = o => { const n = Object.assign({}, o); ["pit", "ty"].forEach(k => { if (o[k]) n[k] = Object.assign({}, o[k]); }); return n; };
  function fbRecord(G) {
    if (G.cfg.flashback === false || G.phase !== "run" || G.car.pit || G.terminal) return;
    if (G.clock - (G.fbT || -9) < .25) return; G.fbT = G.clock;
    const B = G.fb || (G.fb = []);
    B.push({ clock: G.clock, raceT: G.raceT, lapT: G.lapT, lapOn: G.lapOn, cp: (G.cp || []).slice(), splits: (G.splits || []).slice(), rec: (G.rec || []).length, laps: G.lapsDone.length, lapStart: G.lapStart,
      car: cloneCar(G.car), ai: G.ai.map(cloneCar), tyre: JSON.parse(JSON.stringify(G.tyre)), dmg: JSON.parse(JSON.stringify(G.dmg)), fuel: G.fuel, bat: G.bat, brT: G.brT, pen: G.pen, tl: G.tl, slm: G.slm, boost: G.boost,
      sc: G.sc ? Object.assign({}, G.sc) : null, sec: G.sec ? JSON.parse(JSON.stringify(G.sec)) : null });
    if (B.length > 64) B.shift();
  }
  function flashback(G) {
    const B = G.fb; if (G.cfg.flashback === false) { flash(G, "Flashbacks are off (Settings)", "", 2); return; }
    if (!B || B.length < 2) { flash(G, "Nothing to rewind yet", "", 1.5); return; }
    const back = Math.min(B.length - 1, 12); B.splice(B.length - back); const s = B[B.length - 1];
    G.clock = s.clock; G.raceT = s.raceT; G.lapT = s.lapT; G.lapOn = s.lapOn; G.cp = s.cp.slice(); G.splits = s.splits.slice(); if (G.rec) G.rec.length = Math.min(G.rec.length, s.rec); G.lapStart = s.lapStart;
    if (G.lapsDone.length > s.laps) { G.lapsDone.length = s.laps; G.best = G.lapsDone.length ? Math.min(...G.lapsDone) : null; }
    Object.assign(G.car, cloneCar(s.car)); G.ai.forEach((a, i) => Object.assign(a, cloneCar(s.ai[i])));
    G.tyre = JSON.parse(JSON.stringify(s.tyre)); G.dmg = JSON.parse(JSON.stringify(s.dmg)); G.fuel = s.fuel; G.bat = s.bat; G.brT = s.brT; G.pen = s.pen; G.tl = s.tl; G.slm = s.slm; G.boost = s.boost;
    G.sc = s.sc ? Object.assign({}, s.sc) : null; if (s.sec) G.sec = JSON.parse(JSON.stringify(s.sec));
    G.terminal = false; G.bigCrash = false; G.pendDec = []; G.shake = 0; G.hit = null; G.fbN = (G.fbN || 0) + 1; G.fbT = G.clock;
    if (G.tel) G.tel.dirty = true;
    if (G.V) { G.V.hs = G.car.h; G.V.camG = null; }
    G.paused = true; centerCard(`<div class="pt-title">⏪ FLASHBACK</div><div class="pt-meta">Rewound 3 seconds${G.fbN > 1 ? ` · ${G.fbN} used` : ""}. Press F to go back further.</div><div class="pt-menu"><button class="pt-go" data-a="trk:resume">Resume</button><button class="pt-go ghost" data-a="trk:fb">⏪ Further back</button></div>`);
    const pc = document.getElementById("ptCenter"); if (pc) pc.classList.add("pause");
  }
  GP.on("trk:fb", () => G && flashback(G));
  // ---------- team radio: your engineer speaks (the computer's own voice), with the radio click and static ----------
  // Voices: the best English voice this computer has. Apple's "Premium" and "Enhanced" voices (and Siri's) sound far
  // more human than the basic ones, so they win; you can also pick one by name in Settings.
  const VQ = v => (/premium/i.test(v.name) ? 40 : 0) + (/enhanced|neural|natural/i.test(v.name) ? 30 : 0) + (/siri/i.test(v.name) ? 25 : 0) + (v.localService ? 2 : 0) + (/compact|eloquence|novelty|bad news|good news|bells|boing|bubbles|cellos|whisper|zarvox|trinoids|organ|superstar|jester|wobble|albert|bahh|hysterical|deranged|junior|ralph|kathy|princess|agnes|bruce|\bfred\b|vicki|victoria|grandma|grandpa|rocko|shelley|\bflo\b|sandy|\breed\b|eddy/i.test(v.name) ? -100 : 0);
  function voices() { const vs = (window.speechSynthesis && speechSynthesis.getVoices()) || []; return vs.filter(v => /^en/i.test(v.lang) && VQ(v) > -50).sort((a, b) => VQ(b) - VQ(a)); }
  let engVoice = null;
  function pickVoice(who) {
    const en = voices(); if (!en.length) return null;
    if (who === "eng") {
      const want = (GP.settings().f1 || {}).voiceName; if (want) { const v = en.find(x => x.name === want); if (v) return v; }
      if (engVoice && en.includes(engVoice)) return engVoice;
      const top = en.filter(v => VQ(v) === VQ(en[0])), pref = top.find(v => /GB|AU/i.test(v.lang)) || top.find(v => /Daniel|Arthur|Oliver|Lee|Jamie/i.test(v.name)) || top[0];
      return (engVoice = pref);
    }
    const pool = en.filter(v => v !== engVoice && VQ(v) >= VQ(en[0]) - 30).slice(0, 6); return pool.length ? pool[Math.floor(Math.random() * pool.length)] : en[0];
  }
  // how an engineer actually says it: lap times and gaps read out like on the radio, no symbols, short phrases
  function spoken(txt, who) {
    let t = String(txt);
    // "BOR" or "BEA" is how the screen writes a driver; on the radio you'd say the name
    if (G && G.all) { const names = {}; G.ai.forEach(a => { if (a.ab && a.name) names[a.ab.toUpperCase()] = String(a.name).split(/\s+/).filter(w => !/^(jr\.?|sr\.?)$/i.test(w)).pop(); });
      t = t.replace(/\b([A-Z]{3})\b/g, (m, ab) => names[ab] || m); }
    t = t.replace(/(\d+):(\d\d)\.(\d)\d*/g, (m, mi, se, d) => `${mi} ${se} ${d}`)            // 1:23.456 -> "1 23 4"
      .replace(/([+-])(\d+)\.(\d)\d*\s?s\b/g, (m, sg, a, b) => `${sg === "+" ? "plus " : "minus "}${a} ${b}`)   // +1.234s
      .replace(/(\d+)\.(\d)\d*\s?s\b/g, "$1 point $2 seconds").replace(/\bP(\d+)\b/g, "P $1").replace(/\bDRS\b/g, "D R S").replace(/\bSC\b/g, "safety car").replace(/\bVSC\b/g, "virtual safety car")
      .replace(/\bkm\/h\b/g, "k p h").replace(/·|•|—|–/g, ",").replace(/[^\w\s.,'!?%:+-]/g, " ").replace(/\s+/g, " ").trim();
    if (who === "eng" && t.length > 22 && Math.random() < .35 && !/^(okay|ok|copy|right|yes|good|box|stay|hold|careful|yellow|red|safety)/i.test(t)) t = ["Okay, ", "Right, ", "Copy. ", "Alright, "][Math.floor(Math.random() * 4)] + t.charAt(0).toLowerCase() + t.slice(1);
    return t;
  }
  // a quiet hiss of radio static under the voice
  function radioHiss(G, on) {
    const A = G.au; if (!A) return; try { const ac = A.ac;
      if (!A.hiss) { const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const src = ac.createBufferSource(); src.buffer = b; src.loop = true; const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2400; bp.Q.value = .8; const g = ac.createGain(); g.gain.value = 0; src.connect(bp); bp.connect(g); g.connect(A.out); src.start(); A.hiss = g; }
      A.hiss.gain.setTargetAtTime(on ? .018 : 0, ac.currentTime, on ? .02 : .08); } catch (e) {}
  }
  function radioBeep(G, on) {
    const A = G.au; if (!A) return; const ac = A.ac, t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(on ? 1250 : 1050, t); o.frequency.setValueAtTime(on ? 1500 : 850, t + .05);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.06, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .11); o.connect(g); g.connect(A.out); o.start(t); o.stop(t + .15);
  }
  // the Mac app's radio voice (native speech through a radio filter)
  const NB = () => window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.gp;
  let NV = null; window.GP_nativeVoices = list => { NV = Array.isArray(list) && list.length ? list : null; };
  if (NB()) try { NB().postMessage({ type: "voices" }); } catch (e) { }
  window.GP_sayEvent = (kind, tag) => { if (!G) return; if (tag === "com") return; if (kind === "start") { G.radioOn = true; G.radioWho = tag; radioBeep(G, true); radioHiss(G, true); } else { G.radioOn = false; G.radioWho = null; radioHiss(G, false); radioBeep(G, false); } };
  let nEng = null;
  function nativeVoice(who) {
    const want = (GP.settings().f1 || {}).voiceName; if (who === "eng" && want) { const v = NV.find(x => x.name === want || x.id === want); if (v) return v.id; }
    if (who === "eng") { if (!nEng) { const top = NV.filter(v => v.q === NV[0].q); nEng = (top.find(v => /GB|AU/i.test(v.lang)) || top[0]).id; } return nEng; }
    const pool = NV.filter(v => v.id !== nEng && v.q >= NV[0].q - 1).slice(0, 6); return (pool[Math.floor(Math.random() * pool.length)] || NV[0]).id;
  }
  // Claude's own voice, on the claude.ai page
  let CT = null; if (window.claude && claude.use) claude.use("tts").then(t => { CT = t; }).catch(() => {});
  function speak(G, txt, who) {
    if (!G || G.cfg.voice === false || G.muted || G.bot) return;
    if (NV && NB()) { // native: the engineer always gets through; a driver only when the radio is quiet
      if (who !== "eng" && G.radioOn) return;
      try { NB().postMessage({ type: "say", text: spoken(txt, who), voice: nativeVoice(who), rate: who === "eng" ? 1.04 : 1.1, pitch: who === "eng" ? 1 : .95 + Math.random() * .1, vol: who === "eng" ? 1 : .55, radio: who === "eng" ? 1 : 1.4, tag: who }); } catch (e) { }
      return;
    }
    if (CT && who === "eng") { G.radioOn = true; radioBeep(G, true); radioHiss(G, true); CT.speak(spoken(txt, who), { voice: "rounded", rate: 1.08, language: "en" }).catch(() => {}).finally(() => { if (!G) return; G.radioOn = false; radioHiss(G, false); radioBeep(G, false); }); return; }
    if (!window.speechSynthesis) return;
    if (CT && who !== "eng" && G.radioOn) return;
    try {
      const u = new SpeechSynthesisUtterance(spoken(txt, who));
      const v = pickVoice(who); if (v) { u.voice = v; u.lang = v.lang; }
      // natural voices sound best near their own speed and pitch; a little variation so it doesn't sound read out
      const good = v && VQ(v) >= 25; u.rate = who === "eng" ? (good ? 1.02 : 1.06) + Math.random() * .05 : 1.08 + Math.random() * .1; u.pitch = who === "eng" ? (good ? 1 : .95) : .92 + Math.random() * .2; u.volume = who === "eng" ? 1 : .6;
      u.onstart = () => { if (!G) return; G.radioOn = true; radioBeep(G, true); radioHiss(G, true); };
      u.onend = u.onerror = () => { if (!G) return; G.radioOn = false; radioHiss(G, false); radioBeep(G, false); };
      if (who === "eng" && speechSynthesis.pending) speechSynthesis.cancel(); // never let messages pile up
      if (who !== "eng" && (speechSynthesis.speaking || speechSynthesis.pending)) return; // the engineer has priority
      speechSynthesis.speak(u);
    } catch (e) {}
  }
  const hushRadio = () => { try { window.speechSynthesis && speechSynthesis.cancel(); if (NV && NB()) NB().postMessage({ type: "hush" }); if (CT) CT.stop().catch(() => {}); } catch (e) {} };


  // ---------- TV broadcast: sit back and watch the race like it's on television ----------
  // The game drives your car for you while a director picks the shot: battles, the leader, overtakes, pit stops,
  // your car now and then, from the trackside cameras or the helicopter. On screen: the F1-TV style timing tower,
  // a name strap for whoever's in shot, banners for the big moments, and a commentator calling it (spoken + captions).
  // Turn it on from the pause menu ("Watch as a TV broadcast"), or start a race with opts.broadcast. Esc gives you
  // the car back.
  const TVN = o => o === G.car ? (G.opts.driverName || "You") : (o.name || o.ab || "");
  const TVS = o => { const n = String(TVN(o)).split(/\s+/).filter(w => !/^(jr\.?|sr\.?|ii|iii)$/i.test(w)); return n[n.length - 1] || n[0] || ""; };
  const TVAB = o => o === G.car ? (String(G.opts.ab || TVS(o)).slice(0, 3).toUpperCase() || "YOU") : (o.ab || TVS(o).slice(0, 3).toUpperCase());
  const TVC = o => o === G.car ? G.col : o.col;
  function tvStart(G) {
    G.tv = { on: true, focus: null, until: 0, shot: 0, heli: false, pos: null, laps: {}, fl: null, last: 0, said: {}, banner: null, cap: null, lowerT: 0 };
    G.tvBot0 = G.bot; G.bot = G.bot || .965; G.hints = false;
    const w = document.getElementById("ptw"); if (w) w.classList.add("tvmode");
    let el = document.getElementById("ptTv"); if (!el && w) { el = document.createElement("div"); el.id = "ptTv"; el.className = "pt-tv"; w.appendChild(el); }
    if (G.phase === "ready") setTimeout(() => { if (G && G.tv && G.tv.on && G.phase === "ready") act("start"); }, 2500);
    tvSay(G, G.phase === "run" ? `Welcome back. We're on lap ${Math.min(G.laps, Math.floor(G.car.dist / G.tr.len) + 1)} of ${G.laps} here at ${G.tr.name || "the circuit"}.` : `Hello and welcome to ${G.opts.title || G.tr.name || "the race"}. ${G.laps} laps ahead of us. The cars are on the grid.`, 9);
  }
  function tvStop(G) {
    if (!G.tv) return; G.tv.on = false; G.bot = G.tvBot0 || 0; G.hints = G.cfg.line !== "off";
    const w = document.getElementById("ptw"); if (w) w.classList.remove("tvmode"); const el = document.getElementById("ptTv"); if (el) el.remove();
    try { if (window.speechSynthesis) speechSynthesis.cancel(); if (NV && NB()) NB().postMessage({ type: "hush" }); } catch (e) { }
  }
  // the commentator: a clear voice (no radio effect), one line at a time, with a caption
  function tvSay(G, txt, secs, force) {
    const T = G.tv; if (!T) return; if (!force && G.clock < T.last + 3.2) return; T.last = G.clock;
    T.cap = { txt, until: G.clock + (secs || Math.max(4, txt.length / 13)) };
    if (G.cfg.voice === false || G.muted) return;
    const t = spoken(txt, "com");
    try {
      if (NV && NB()) { const pool = NV.filter(v => v.id !== nEng && v.q >= NV[0].q - 1), v = pool.find(x => /GB|AU/i.test(x.lang)) || pool[0] || NV[0]; NB().postMessage({ type: "say", text: t, voice: v.id, rate: 1.12, pitch: 1, vol: .95, radio: 0, tag: "com" }); return; }
      if (CT) { CT.speak(t, { rate: 1.1, language: "en" }).catch(() => {}); return; }
      if (!window.speechSynthesis) return;
      const u = new SpeechSynthesisUtterance(t), en = voices(), v = en.find(x => x !== engVoice && /GB/i.test(x.lang) && VQ(x) >= VQ(en[0]) - 10) || en.find(x => x !== engVoice) || en[0];
      if (v) { u.voice = v; u.lang = v.lang; } u.rate = 1.1; u.pitch = 1; u.volume = .95; speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { }
  }
  const pick = l => l[Math.floor(Math.random() * l.length)];
  function tvBanner(G, kind, title, sub, col) { G.tv.banner = { kind, title, sub, col, until: G.clock + 4.5 }; }
  // who the camera should be on
  function tvChoose(G, prefer) {
    const T = G.tv, ord = G.all.filter(o => !o.dnf && o.fin == null && !(o.pit && o !== prefer)).sort((a, b) => b.dist - a.dist);
    if (!ord.length) return;
    let f = prefer;
    if (!f) {
      // the closest fight on track (chaser within a second), else the leader, else your car now and then
      let best = null, bg = 1e9; for (let i = 1; i < ord.length; i++) { const gap = (ord[i - 1].dist - ord[i].dist) / Math.max(30, ord[i].v || 50); if (gap < .9 && gap < bg + i * .04) { bg = gap; best = ord[i]; } }
      T.shot++; f = T.shot % 5 === 0 ? G.car : best && Math.random() < .75 ? best : T.shot % 3 === 0 ? ord[0] : ord[Math.min(ord.length - 1, Math.floor(Math.random() * Math.min(10, ord.length)))];
      if (best && f === best && Math.random() < .5) { const i = ord.indexOf(best), a = ord[i - 1]; if (a) tvSay(G, pick([`Look at this fight for P${i}. ${TVS(best)} is all over the back of ${TVS(a)}.`, `${TVS(best)} closing right in on ${TVS(a)}. Less than a second between them.`, `Here's a good battle. ${TVS(a)} defending from ${TVS(best)}.`])); }
    }
    if (f !== T.focus) { T.focus = f; T.lowerT = G.clock; T.hs = null; }
    // the shot: trackside camera, the T-cam on top of the car, or the low chase camera behind it (for a car chasing
    // another, mostly onboard so you can see who it's attacking)
    const chasing = prefer == null && T.focus && ord.indexOf(T.focus) > 0 && (ord[ord.indexOf(T.focus) - 1].dist - T.focus.dist) / Math.max(30, T.focus.v || 50) < .9, r = Math.random();
    T.shotType = chasing ? (r < .45 ? "tcam" : r < .75 ? "chase" : "track") : r < .55 ? "track" : r < .8 ? "tcam" : "chase";
    T.until = G.clock + 7 + Math.random() * 5;
  }
  function tvTick(G, h) {
    const T = G.tv; if (!T || !T.on) return;
    if (!T.focus || G.clock > T.until || T.focus.dnf) tvChoose(G);
    const ord = standingsNow(G), now = ord.map(o => o.mine ? G.car : o), L = G.laps, len = G.tr.len;
    // the start
    if (G.phase === "run" && !T.said.start) { T.said.start = 1; tvSay(G, pick(["And they're away!", "Lights out, and they're away!", "Green light, and the race is on!"]), 4, true); tvChoose(G, now[0]); }
    if (G.phase === "run" && !T.said.t1 && G.raceT > 14) { T.said.t1 = 1; tvSay(G, `${TVS(now[0])} leads the field, from ${TVS(now[1])} and ${TVS(now[2])}.`, 6, true); }
    // overtakes in the top ten (positions that change and stay changed)
    if (T.pos && G.phase === "run" && G.raceT > 8) {
      for (let i = 0; i < Math.min(10, now.length); i++) {
        const o = now[i], was = T.pos.get(o); if (was == null || was <= i || o.pit || o.dnf) continue;
        const passed = now[i + 1]; if (!passed || passed.pit || passed.dnf || T.pos.get(passed) !== i) continue;
        if ((T.said["ot" + o.ab + passed.ab] || 0) > G.clock - 20) continue; T.said["ot" + o.ab + passed.ab] = G.clock;
        tvBanner(G, "ot", "OVERTAKE", `${TVAB(o)} › ${TVAB(passed)} · P${i + 1}`, TVC(o));
        tvSay(G, pick([`${TVS(o)} is through on ${TVS(passed)}! That's P${i + 1}.`, `Great move from ${TVS(o)}, past ${TVS(passed)} for P${i + 1}.`, `${TVS(o)} makes it stick on ${TVS(passed)}!`, `And ${TVS(o)} goes by ${TVS(passed)}. Up to P${i + 1}.`]), 5, true);
        tvChoose(G, o); break;
      }
    }
    T.pos = new Map(now.map((o, i) => [o, i]));
    // pit stops, retirements, laps, fastest laps
    now.forEach(o => {
      if (o.pit && !T.said["pit" + TVAB(o) + (o.stops || 0)]) { T.said["pit" + TVAB(o) + (o.stops || 0)] = 1; if (now.indexOf(o) < 12) { tvSay(G, pick([`${TVS(o)} dives into the pits.`, `In comes ${TVS(o)} for fresh tyres.`, `${TVS(o)} is pitting from P${now.indexOf(o) + 1}.`])); tvBanner(G, "pit", "PIT STOP", `${TVAB(o)} · P${now.indexOf(o) + 1}`, TVC(o)); } }
      if (o.dnf && !T.said["dnf" + TVAB(o)]) { T.said["dnf" + TVAB(o)] = 1; tvSay(G, pick([`Oh no, and ${TVS(o)} is out of the race!`, `That's the end of ${TVS(o)}'s race.`]), 5, true); tvBanner(G, "dnf", "RETIRED", `${TVAB(o)} · ${typeof o.dnf === "string" ? o.dnf : "Out"}`, "#ef4444"); }
      const lap = Math.floor(o.dist / len), k = TVAB(o), R = T.laps[k] || (T.laps[k] = { lap, t: G.raceT });
      if (lap > R.lap) { const lt = G.raceT - R.t; R.lap = lap; R.t = G.raceT; if (lap >= 2 && (!T.fl || lt < T.fl.t) && lt > 20) { const first = !T.fl; T.fl = { t: lt, o }; if (!first) { tvBanner(G, "fl", "FASTEST LAP", `${TVAB(o)} · ${fmt(lt)}`, "#a855f7"); tvSay(G, `Fastest lap of the race for ${TVS(o)}. A ${fmt(lt)}.`); } } }
    });
    const leadLap = Math.floor(now[0].dist / len) + 1;
    if (G.sc && !T.said["sc" + G.sc.t0]) { T.said["sc" + G.sc.t0] = 1; tvBanner(G, "sc", G.sc.type === "VSC" ? "VIRTUAL SAFETY CAR" : "SAFETY CAR", "Deployed", "#facc15"); tvSay(G, G.sc.type === "VSC" ? "Virtual safety car. Everyone has to slow down." : "And that's the safety car. The field will bunch up behind it.", 6, true); }
    if (L > 2 && leadLap === L && !T.said.last && G.phase === "run") { T.said.last = 1; tvSay(G, `Final lap! ${TVS(now[0])} leads, ${(now[0].dist - now[1].dist) / Math.max(30, now[1].v || 50) < 1.5 ? "but it's close!" : "and it looks like it's theirs to lose."}`, 6, true); tvChoose(G, now[0]); }
    else if (L > 6 && leadLap === Math.round(L / 2) && !T.said.half) { T.said.half = 1; tvSay(G, `Half distance. ${TVS(now[0])} leads from ${TVS(now[1])}.`); }
    const w = now.find(o => o.fin != null);
    if (w && !T.said.win) { T.said.win = 1; tvBanner(G, "win", "CHEQUERED FLAG", `${TVN(w)} wins`, TVC(w)); tvSay(G, pick([`And ${TVS(w)} wins it! What a race.`, `${TVS(w)} takes the chequered flag! Victory!`, `It's ${TVS(w)}! ${TVS(w)} wins the race!`]), 7, true); tvChoose(G, w); }
    tvDraw(G, now);
  }
  // the graphics
  function tvDraw(G, now) {
    const T = G.tv, el = document.getElementById("ptTv"); if (!el) return;
    if ((T.drawT || 0) > G.clock - .25) return; T.drawT = G.clock;
    const lead = now[0], L = G.laps, lap = U.clamp(Math.floor((lead ? lead.dist : 0) / G.tr.len) + 1, 1, L);
    const tower = now.slice(0, 22).map((o, i) => { const gap = i ? (now[i - 1].dist - o.dist) / Math.max(30, o.v || 50) : 0, f = o === T.focus;
      return `<div class="tv-row ${f ? "on" : ""} ${o === G.car ? "me" : ""}"><b>${i + 1}</b><i style="background:${TVC(o)}"></i><span>${U.esc(TVAB(o))}</span><em>${o.dnf ? "OUT" : o.pit ? "PIT" : i ? (o.fin != null ? "" : "+" + gap.toFixed(1)) : lap === L && G.phase === "run" ? "FINAL" : "LEADER"}</em></div>`; }).join("");
    const f = T.focus, fi = f ? now.indexOf(f) : -1, ahead = fi > 0 ? now[fi - 1] : null, gapA = ahead ? (ahead.dist - f.dist) / Math.max(30, f.v || 50) : null;
    const lower = f && G.clock - T.lowerT < 6 ? `<div class="tv-lower" style="--tc:${TVC(f)}"><b>${fi + 1}</b><div><strong>${U.esc(String(TVN(f)).toUpperCase())}</strong><span>${U.esc(String(f === G.car ? (G.opts.look && G.opts.look.name || "") : (f.team || (f.look && f.look.name) || "")).replace(/\b\w/g, m => m.toUpperCase()))}${gapA != null && gapA < 3 ? ` · ${gapA.toFixed(1)}s to ${U.esc(TVAB(ahead))}` : ""}</span></div></div>` : "";
    const B = T.banner && G.clock < T.banner.until ? `<div class="tv-ban ${T.banner.kind}" style="--tc:${T.banner.col || "#e10600"}"><b>${U.esc(T.banner.title)}</b><span>${U.esc(T.banner.sub || "")}</span></div>` : "";
    const C = T.cap && G.clock < T.cap.until ? `<div class="tv-cap">${U.esc(T.cap.txt)}</div>` : "";
    if (!el.dataset.built) { el.dataset.built = 1; el.innerHTML = `<div class="tv-bug"></div><div class="tv-tower"></div><div class="tv-slot lo"></div><div class="tv-slot bn"></div><div class="tv-slot cp"></div><div class="tv-hint">📺 TV broadcast · Esc for the menu</div>`; }
    // only touch what changed, and keep the same element while the same thing is on screen, so nothing flickers
    const put = (sel, html, key) => { const n = el.querySelector(sel); if (!n) return; const k = key == null ? html : key; if (n.dataset.k !== String(k)) { n.dataset.k = String(k); n.innerHTML = html; } else if (key != null && n.firstElementChild && html) { const t = document.createElement("div"); t.innerHTML = html; const a = n.firstElementChild, b = t.firstElementChild; if (a && b && a.innerHTML !== b.innerHTML) a.innerHTML = b.innerHTML; } };
    put(".tv-bug", `<span class="live">● LIVE</span><b>LAP ${lap}/${L}</b>${G.sc ? `<span class="sc">${G.sc.type}</span>` : ""}`);
    put(".tv-tower", tower);
    put(".tv-slot.lo", lower, lower ? "f:" + (f ? TVAB(f) : "") + ":" + T.lowerT : "");
    put(".tv-slot.bn", B, B ? "b:" + T.banner.title + T.banner.sub : "");
    put(".tv-slot.cp", C, C ? "c:" + T.cap.txt : "");
  }
  // the director's camera: the trackside camera nearest ahead of the car in shot, or the helicopter
  function tvCam(G, V, camera, Yf) {
    const T = G.tv, f = T.focus || G.car, len = G.tr.len, d = ((f.dist % len) + len) % len, fy = Yf ? Yf(f.x, f.y) : 0;
    // a smoothed heading, so onboard shots don't twitch
    if (T.hs == null) T.hs = f.h; let dh = f.h - T.hs; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI; T.hs += dh * .18;
    const hx = Math.cos(T.hs), hz = Math.sin(T.hs), st = T.shotType || "track";
    if (st === "tcam") { // the T-cam above the airbox, looking down the road
      camera.position.set(f.x - hx * .35, fy + 1.32, f.y - hz * .35); camera.fov = 66;
      camera.lookAt(f.x + hx * 24, fy + .55, f.y + hz * 24); return;
    }
    if (st === "chase") { // low and close behind, like the rear-facing broadcast shots but from behind
      camera.position.set(f.x - hx * 7.5, fy + 2.3, f.y - hz * 7.5); camera.fov = 52;
      camera.lookAt(f.x + hx * 4, fy + .6, f.y + hz * 4); return;
    }
    const S = tvSpots(G); let best = S[0], bd = 1e9;
    S.forEach(q => { let g = q.d - d; if (g < -len / 2) g += len; if (g > len / 2) g -= len; const sc = g > -25 ? g + 25 : 1e8; if (sc < bd) { bd = sc; best = q; } });
    if (bd > 190) { camera.position.set(f.x - hx * 7.5, fy + 2.3, f.y - hz * 7.5); camera.fov = 52; camera.lookAt(f.x + hx * 4, fy + .6, f.y + hz * 4); return; }
    if (V.tvCur !== best || V.tvF !== f) { V.tvCur = best; V.tvF = f; V.tvLook = null; }
    camera.position.set(best.x, best.y + (Yf ? Yf(best.x, best.z) : 0), best.z);
    const tgt = new THREE.Vector3(f.x + Math.cos(f.h) * 2, .6 + fy, f.y + Math.sin(f.h) * 2); V.tvLook = V.tvLook ? V.tvLook.lerp(tgt, .35) : tgt; camera.lookAt(V.tvLook);
    // a long lens, but not so long the picture goes flat: the car fills a good part of the frame with depth around it
    const dist = camera.position.distanceTo(tgt); camera.fov = U.clamp(2 * Math.atan(11 / dist) * 180 / Math.PI, 17, 52);
  }
  GP.on("trk:tv", () => { if (!G || G.mode !== "race") return; if (G.tv && G.tv.on) tvStop(G); else tvStart(G); resume(); });

  // ---------- the broadcast's team radio: other drivers talking to their engineers ----------
  function broadcastRadio(G) {
    if (G.mode !== "race" || G.cfg.teamRadio === false || G.phase !== "run") return;
    if (G.bcNext == null) G.bcNext = G.clock + 22 + Math.random() * 10;
    if (G.clock < G.bcNext) return; G.bcNext = G.clock + 26 + Math.random() * 28;
    const live = G.ai.filter(a => !a.dnf && !a.pit && a.fin == null); if (!live.length) return;
    const a = live[Math.floor(Math.random() * live.length)], pick = l => l[Math.floor(Math.random() * l.length)];
    const ahead = G.all.filter(o => o !== a && !o.dnf && o.dist > a.dist).sort((x, y) => x.dist - y.dist)[0], close = ahead && (ahead.dist - a.dist) / Math.max(a.v, 30) < 1.2;
    const tag = o => o === G.car ? "the car ahead" : o.ab;
    let lines;
    if (G.sc) lines = ["What happened? Is it a safety car?", "Copy, safety car. Keep the tyres warm.", "Is it a long one? Okay, copy."];
    else if (a.ty.w > .62) lines = ["My tyres are gone.", "The rears are finished. No grip.", "How many laps on these? They're dropping off.", "Box this lap? Okay. Box, box."];
    else if (a.stops && a.lastStopLap === Math.floor(a.dist / G.tr.len)) lines = ["Good stop, guys. Thank you.", "Okay, new tyres. Let's push."];
    else if (close) lines = [`I'm faster than ${tag(ahead)}. I can't get close in the dirty air.`, `${tag(ahead)} is braking really early into the hairpin.`, `I'm losing a lot of time behind ${tag(ahead)}.`];
    else lines = ["The balance is good. Really good.", "A bit of understeer in the slow corners.", "How far is the car behind?", "Is it going to rain? Copy, staying dry.", "What's the gap? Okay, pushing now.", "Brakes are getting hot, careful on entry."];
    const txt = pick(lines); G.bc = { ab: a.ab, col: a.col, txt, until: G.clock + 7 }; speak(G, txt, "drv");
  }

  // ---------- ask your engineer (Q): a radio menu like the F1 games' ----------
  const ASK = [["tyres", "How are my tyres?"], ["gaps", "What are the gaps?"], ["pos", "Where am I?"], ["pit", "Should I pit?"], ["car", "How's the car?"], ["energy", "Fuel and battery?"], ["weather", "What's the weather doing?"], ["pace", "How's my pace?"]];
  function askMenu(G, show) {
    let el = document.getElementById("ptAsk"); if (!el) { el = document.createElement("div"); el.id = "ptAsk"; el.className = "f1-ask"; document.getElementById("ptw").appendChild(el); }
    G.askOpen = show == null ? !G.askOpen : show;
    el.innerHTML = `<div class="ask-h">📻 RADIO <span>press a number · Q to close</span></div>` + ASK.map(([k, q], i) => `<button data-a="trk:ask" data-k="${k}"><b>${i + 1}</b>${q}</button>`).join("");
    el.style.display = G.askOpen ? "flex" : "none";
  }
  function answer(G, k) {
    const c = G.car, race = G.mode === "race", t = G.tyre, w = Math.min(1, t.w), lap = Math.floor(c.dist / G.tr.len) + 1, left = race ? Math.max(0, G.laps - lap) : 0;
    const perLap = Math.max(1e-6, G.wearPerM * G.tr.len * TY[t.c].r * (WEAR_K[G.cfg.wear] || 1)), lapsIn = Math.max(0, Math.floor((.72 - w) / perLap));
    const order = race ? standingsNow(G).filter(x => !x.dnf) : [], mi = order.findIndex(x => x.mine), ahead = mi > 0 ? order[mi - 1] : null, behind = mi >= 0 ? order[mi + 1] : null;
    const gapTo = o => Math.abs(o.dist - c.dist) / Math.max(25, c.v || 40);
    let r = "";
    if (k === "tyres") r = `Tyres are ${Math.round(w * 100)} percent worn, ${Math.round(avgT(t))} degrees. ${w > .7 ? "They're on the cliff. Box as soon as you can." : TY[t.c].n === "Inter" ? "Inters are fine for now." : `About ${lapsIn} more lap${lapsIn === 1 ? "" : "s"} before they drop off.`}`;
    if (k === "gaps") r = race ? [ahead ? `${ahead.ab} is ${gapTo(ahead).toFixed(1)} ahead.` : "You're leading the race.", behind ? `${behind.ab} is ${gapTo(behind).toFixed(1)} behind.` : "Nobody behind you."].join(" ") + (G.sc ? " Safety car, gaps will close." : "")
      : G.best ? `Your best is ${fmt(G.best)}. The perfect lap here is about ${fmt(G.opt)}.` : "No lap time yet. Get a clean lap in.";
    if (k === "pos") r = race ? `P${mi + 1}, lap ${Math.min(lap, G.laps)} of ${G.laps}.${G.pen ? ` You have ${G.pen} seconds of penalties.` : ""}` : `${G.lapsDone.length} lap${G.lapsDone.length === 1 ? "" : "s"} done${G.max !== Infinity ? ` of ${G.max}` : ""}.`;
    if (k === "pit") r = !race ? "This is a practice run, come in whenever you want." : left < 1 ? "No, last lap. Bring it home." : (w > .65 || G.dmg.fw > .3 || G.dmg.punct >= 0) ? "Yes. Box this lap, box this lap. Press P." : lapsIn >= left ? "Negative. Stay out, the tyres will make it to the end." : `Not yet. Plan is to stop in about ${Math.max(1, lapsIn - 1)} laps.`;
    if (k === "car") { const D = G.dmg, su = Math.max(...D.susp); r = D.fw < .05 && D.rw < .05 && D.floor < .05 && su < .05 && D.punct < 0 ? "Car looks good, no damage." : [D.fw > .05 ? `front wing ${Math.round(D.fw * 100)} percent damaged` : "", D.rw > .05 ? `rear wing damage` : "", D.floor > .05 ? "some floor damage" : "", su > .05 ? "suspension damage, it'll pull" : "", D.punct >= 0 ? "you have a puncture" : ""].filter(Boolean).join(", ") + "."; r = r.charAt(0).toUpperCase() + r.slice(1); r += ` Brakes at ${Math.round(G.brT)} degrees.`; }
    if (k === "energy") r = `Battery ${Math.round(G.bat * 100)} percent.${race ? ` Fuel is ${G.fuel * G.laps >= left ? "fine to the end" : "tight, lift and coast"}.` : ""}${G.noHyb ? "" : G.otLap === Math.floor(c.dist / G.tr.len) ? " Overtake is available." : ""}`;
    if (k === "weather") r = G.wet ? "It's wet and it'll stay wet. Inters are the right tyre." : G.tod === "night" ? "Dry, and track temperature is dropping a bit. No rain expected." : "Dry, and it's staying dry. No rain on the radar.";
    if (k === "pace") { const last = G.lapsDone[G.lapsDone.length - 1]; const lead = race ? order.find(x => !x.mine) : null; r = last ? `Last lap ${fmt(last)}${G.best ? `, your best is ${fmt(G.best)}` : ""}.` : "No lap time yet."; if (race && lead && lead.prof) r += ` The leaders are doing about ${fmt(lead.prof.T / lead.k)}.`; if (G.sec && G.sec.col && G.sec.col.includes("p")) r += " You set a purple sector, great job."; }
    G.askOpen = false; askMenu(G, false); radio(G, r, 6);
  }
  GP.on("trk:ask", el => { if (G) answer(G, el.dataset.k); });
  // ======================= replays and photo mode =======================
  // Every car is recorded 20 times a second (position, heading, speed, steering, distance). A replay plays that back
  // through the normal 3D scene with TV, chase, onboard and helicopter cameras; photo mode freezes it for a free camera.
  const RP_HZ = 20, RP_F = 7;
  function rpRecord(G) {
    if (G.phase !== "run" && G.phase !== "lights") return;
    const R = G.rp || (G.rp = { frames: [], t0: G.clock, cars: null, last: -1 });
    if (G.clock - R.last < 1 / RP_HZ) return; R.last = G.clock;
    const cars = R.cars || (R.cars = G.all.slice()), f = new Float32Array(cars.length * RP_F + 3);
    cars.forEach((c, i) => { const o = i * RP_F; f[o] = c.x; f[o + 1] = c.y; f[o + 2] = c.h; f[o + 3] = c.v; f[o + 4] = c === G.car || (G.p2 && c === G.p2.G2.car) ? (c.delta || 0) : (c.wAng || 0); f[o + 5] = c.dist; f[o + 6] = c.s != null ? c.s : ((c.dist % G.tr.len) + G.tr.len) % G.tr.len; });
    const n = cars.length * RP_F; f[n] = G.clock; f[n + 1] = G.raceT || 0; f[n + 2] = G.sc && G.sc.type === "SC" && !G.sc.gone ? G.sc.dist : -1;
    R.frames.push(f); if (R.frames.length > RP_HZ * 60 * 30) R.frames.shift(); // up to 30 minutes
  }
  const RCAMS = ["tv", "chase", "cockpit", "heli", "far"], RCAM_N = { tv: "TV cameras", chase: "Chase", cockpit: "Onboard", heli: "Helicopter", far: "Far chase" };
  function replayOpen(G) {
    const R = G.rp; if (!R || R.frames.length < RP_HZ * 2) { flash(G, "Nothing to replay yet", "", 2); return; }
    hushRadio(); if (G.au) G.au.out.gain.setTargetAtTime(0, G.au.ac.currentTime, .05);
    const live = R.cars.map(c => ({ c, x: c.x, y: c.y, h: c.h, v: c.v, d: c.delta, w: c.wAng, dist: c.dist, s: c.s, sp: c.spin }));
    G.replay = { i: Math.max(0, R.frames.length - RP_HZ * 15), play: true, speed: 1, cam: "tv", follow: Math.max(0, R.cars.indexOf(G.car)), live, wasPaused: G.paused, wasCam: G.cam, photo: null, scDist: G.sc ? G.sc.dist : null };
    G.paused = true; document.getElementById("ptw").classList.add("rp"); centerCard(""); replayUI(G);
  }
  function replayClose(G) {
    const P = G.replay; if (!P) return; P.live.forEach(L => { const c = L.c; c.x = L.x; c.y = L.y; c.h = L.h; c.v = L.v; c.delta = L.d; c.wAng = L.w; c.dist = L.dist; if (L.s != null) c.s = L.s; c.spin = L.sp; });
    if (G.sc && P.scDist != null) G.sc.dist = P.scDist;
    G.cam = P.wasCam; G.dbgCam = null; G.replay = null; document.getElementById("ptw").classList.remove("rp", "photo"); const el = document.getElementById("ptRp"); if (el) el.remove();
    if (G.V && G.V.P) { G.V.P.fx.uniforms.uTone.value = 0; G.V.P.fx.uniforms.uVig.value = .35; if (G.V.expo0 != null) G.V.P.renderer.toneMappingExposure = G.V.expo0; }
    if (G.phase === "done" && G.endHtml) { centerCard(G.endHtml); } else if (P.wasPaused) pauseMenu(); else resume();
  }
  // put every car where it was at replay time t (frame index, fractional)
  function replayApply(G) {
    const P = G.replay, R = G.rp, n = R.frames.length, i0 = Math.max(0, Math.min(n - 1, Math.floor(P.i))), i1 = Math.min(n - 1, i0 + 1), k = P.i - i0, A = R.frames[i0], B = R.frames[i1];
    R.cars.forEach((c, j) => { const o = j * RP_F; let dh = B[o + 2] - A[o + 2]; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
      c.x = A[o] + (B[o] - A[o]) * k; c.y = A[o + 1] + (B[o + 1] - A[o + 1]) * k; c.h = A[o + 2] + dh * k; c.v = A[o + 3] + (B[o + 3] - A[o + 3]) * k; c.dist = A[o + 5] + (B[o + 5] - A[o + 5]) * k;
      const s = A[o + 6] + (((B[o + 6] - A[o + 6]) % G.tr.len + G.tr.len * 1.5) % G.tr.len - G.tr.len / 2) * k; c.s = ((s % G.tr.len) + G.tr.len) % G.tr.len;
      if (c === G.car || (G.p2 && c === G.p2.G2.car)) c.delta = A[o + 4]; else { c.wAng = A[o + 4]; c.hPrev = c.h; }
      c.spin = (c.spin || 0) + c.v * .016 / .36; });
    const nn = R.cars.length * RP_F; if (G.sc) { if (A[nn + 2] >= 0) { G.sc.dist = A[nn + 2]; } }
    P.clock = A[nn]; P.raceT = A[nn + 1];
  }
  function replayFrame(G, dt, W, H) {
    const P = G.replay, R = G.rp, V = G.V; if (!V) return;
    if (P.play && !P.photo) { P.i += dt * RP_HZ * P.speed; if (P.i >= R.frames.length - 1) { P.i = R.frames.length - 1; P.play = false; } if (P.i < 0) P.i = 0; }
    replayApply(G);
    const tgt = R.cars[P.follow] || G.car, mine = tgt === G.car;
    // pose everything for the player's car, then (when following someone else) work out the camera for them
    G.cam = P.photo ? "chase" : P.cam === "heli" ? "chase" : P.cam; V.noRender = !mine || P.cam === "heli" || !!P.photo;
    if (P.photo) G.dbgCam = photoCam(G, tgt); else if (P.cam === "heli") { const hx = Math.cos(tgt.h), hz = Math.sin(tgt.h), y0 = (meshOf(G, tgt) || V.car).position.y; G.dbgCam = { p: [tgt.x - hx * 40 + hz * 30, y0 + 55, tgt.y - hz * 40 - hx * 30], t: [tgt.x + hx * 10, y0, tgt.y + hz * 10], fov: 38 }; } else G.dbgCam = null;
    if (!mine && !P.photo && P.cam !== "heli") G.dbgCam = null;
    render3D(V, G, W, H);
    if (V.noRender) {
      if (!mine && !P.photo && P.cam !== "heli") { const ai = G.ai.indexOf(tgt), mesh = ai >= 0 ? V.rivals[ai] : G.p2 && tgt === G.p2.G2.car ? V.p2mesh : V.car;
        const Gf = Object.create(G); Object.assign(Gf, { car: tgt, cam: P.cam, dbgCam: null, tyre: tgt.ty ? newTyres(tgt.ty.c, 90) : G.tyre, hints: false, boost: false, lookBack: false, shake: 0 });
        const Vf = P.vf && P.vf.car === mesh ? P.vf : (P.vf = Object.assign(Object.create(V), { car: mesh, hs: null, camG: null, tvCur: null, tvLook: null, rClock: null, skipAI: true, extra: () => {}, noRender: false }));
        if (!tgt.s && tgt.dist != null) tgt.s = ((tgt.dist % G.tr.len) + G.tr.len) % G.tr.len;
        render3D(Vf, Gf, W, H);
      } else { V.noRender = false; V.P.render(V.scene, V.camera, W, H); }
    }
    V.noRender = false;
  }
  // photo mode: orbit the car with the mouse, zoom with the wheel; FOV, roll, filters, vignette
  function meshOf(G, tgt) { const V = G.V, ai = G.ai.indexOf(tgt); return ai >= 0 ? V.rivals[ai] : G.p2 && tgt === G.p2.G2.car ? V.p2mesh : V.car; }
  function photoCam(G, tgt) {
    const P = G.replay, F = P.photo, mm = meshOf(G, tgt), y0 = mm ? mm.position.y : 0;
    const a = tgt.h + F.yaw, r = F.dist, px = tgt.x + Math.cos(a) * r * Math.cos(F.pitch), pz = tgt.y + Math.sin(a) * r * Math.cos(F.pitch), py = y0 + .5 + Math.sin(F.pitch) * r;
    return { p: [px, py, pz], t: [tgt.x, y0 + .45, tgt.y], fov: F.fov, roll: F.roll };
  }
  function replayUI(G) {
    const P = G.replay, R = G.rp; let el = document.getElementById("ptRp"); if (!el) { el = document.createElement("div"); el.id = "ptRp"; document.getElementById("ptw").appendChild(el); }
    const who = R.cars[P.follow], nm = who === G.car ? (G.opts.driverName || "You") : G.p2 && who === G.p2.G2.car ? G.p2.g.name : (who.name || who.ab || "Car");
    const col = who === G.car ? G.col : G.p2 && who === G.p2.G2.car ? G.p2.g.col : who.col;
    if (P.photo) {
      const F = P.photo, sl = (k, lo, hi, st, lab, fmtv) => `<label class="ph-sl"><span>${lab}</span><input type="range" min="${lo}" max="${hi}" step="${st}" value="${F[k]}" data-ph="${k}"><b>${fmtv(F[k])}</b></label>`;
      el.className = "rp-ui photo";
      el.innerHTML = `<div class="ph-panel"><div class="ph-h"><b>PHOTO MODE</b><span>Drag to move the camera · scroll to zoom</span></div>
        ${sl("fov", 15, 90, 1, "Field of view", v => v + "°")}${sl("roll", -30, 30, 1, "Roll", v => v + "°")}${sl("vig", 0, 1, .05, "Vignette", v => Math.round(v * 100) + "%")}${sl("exp", .5, 1.6, .05, "Exposure", v => (+v).toFixed(2))}
        <div class="ph-filters">${["Natural", "Black & white", "Vintage", "Broadcast"].map((n, i) => `<button class="${F.tone === i ? "on" : ""}" data-a="rp:tone" data-k="${i}">${n}</button>`).join("")}</div>
        <div class="ph-row"><button data-a="rp:car" data-k="-1">‹ Car</button><span class="rp-who"><i style="background:${col}"></i>${U.esc(nm)}</span><button data-a="rp:car" data-k="1">Car ›</button></div>
        <div class="ph-row"><button class="ph-snap" data-a="rp:snap">Take photo</button></div><div class="ph-row"><button data-a="rp:hideui">Hide UI (H)</button><button data-a="rp:photo">Back to replay</button></div></div>`;
      return;
    }
    const n = R.frames.length, t = P.i / RP_HZ, T = (n - 1) / RP_HZ, mm = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`;
    el.className = "rp-ui";
    el.innerHTML = `<div class="rp-badge"><i></i>REPLAY</div>
      <div class="rp-bar"><div class="rp-row"><button data-a="rp:skip" data-k="-10" title="Back 10 s">−10s</button><button data-a="rp:skip" data-k="-2">−2s</button><button class="big" data-a="rp:play">${P.play ? "❚❚" : "▶"}</button><button data-a="rp:skip" data-k="2">+2s</button><button data-a="rp:skip" data-k="10">+10s</button>
        <input type="range" id="rpScrub" min="0" max="${n - 1}" step="1" value="${Math.round(P.i)}"><span class="rp-t">${mm(t)} / ${mm(T)}</span>
        <div class="rp-seg">${[.25, .5, 1, 2].map(v => `<button class="${P.speed === v ? "on" : ""}" data-a="rp:speed" data-k="${v}">${v}×</button>`).join("")}</div></div>
      <div class="rp-row"><div class="rp-seg">${RCAMS.map(c => `<button class="${P.cam === c ? "on" : ""}" data-a="rp:cam" data-k="${c}">${RCAM_N[c]}</button>`).join("")}</div>
        <button data-a="rp:car" data-k="-1">‹</button><span class="rp-who"><i style="background:${col}"></i>${U.esc(nm)}</span><button data-a="rp:car" data-k="1">›</button>
        <div class="grow"></div><button data-a="rp:photo">Photo mode</button><button class="exit" data-a="rp:exit">Exit replay</button></div></div>`;
  }
  function snapPhoto(G) {
    const V = G.V; if (!V || !V.P) return; const cv = document.getElementById("drv3"); if (!cv) return;
    replayFrame(G, 0, cv.clientWidth, cv.clientHeight); // render now so the buffer holds the picture
    let url = ""; try { url = cv.toDataURL("image/png"); } catch (e) { flash(G, "Couldn't take the photo", "", 2); return; }
    const name = `Formula Corsaro ${G.tr.id} ${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}.png`;
    const fl = document.createElement("div"); fl.className = "ph-flash"; document.getElementById("ptw").appendChild(fl); setTimeout(() => fl.remove(), 500);
    const br = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.gp; if (br) { br.postMessage({ type: "photo", name, b64: url.split(",")[1] }); GP.toast("Photo saved to Pictures › Formula Corsaro"); }
    else { const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); GP.toast("Photo saved"); }
  }
  GP.on("trk:replay", () => G && replayOpen(G));
  GP.on("rp:exit", () => G && replayClose(G));
  GP.on("rp:play", () => { if (!G || !G.replay) return; const P = G.replay; if (!P.play && P.i >= G.rp.frames.length - 1) P.i = 0; P.play = !P.play; replayUI(G); });
  GP.on("rp:skip", el => { if (!G || !G.replay) return; G.replay.i = U.clamp(G.replay.i + (+el.dataset.k) * RP_HZ, 0, G.rp.frames.length - 1); replayUI(G); });
  GP.on("rp:speed", el => { if (!G || !G.replay) return; G.replay.speed = +el.dataset.k; replayUI(G); });
  GP.on("rp:cam", el => { if (!G || !G.replay) return; G.replay.cam = el.dataset.k; G.replay.vf = null; if (G.V) { G.V.tvCur = null; G.V.hs = null; } replayUI(G); });
  GP.on("rp:car", el => { if (!G || !G.replay) return; const n = G.rp.cars.length; G.replay.follow = (G.replay.follow + (+el.dataset.k) + n) % n; G.replay.vf = null; replayUI(G); });
  GP.on("rp:photo", () => { if (!G || !G.replay) return; const P = G.replay; P.photo = P.photo ? null : { yaw: Math.PI * .8, pitch: .18, dist: 7, fov: 40, roll: 0, vig: .45, exp: 1, tone: 0 }; P.play = false;
    document.getElementById("ptw").classList.toggle("photo", !!P.photo); if (!P.photo && G.V) { G.V.P.fx.uniforms.uTone.value = 0; G.V.P.fx.uniforms.uVig.value = .35; G.V.P.renderer.toneMappingExposure = G.V.expo0 || G.V.P.renderer.toneMappingExposure; } replayUI(G); });
  GP.on("rp:tone", el => { if (!G || !G.replay || !G.replay.photo) return; G.replay.photo.tone = +el.dataset.k; if (G.V) G.V.P.fx.uniforms.uTone.value = +el.dataset.k; replayUI(G); });
  GP.on("rp:snap", () => G && G.replay && snapPhoto(G));
  GP.on("rp:hideui", () => { const w = document.getElementById("ptw"); if (w) w.classList.toggle("noui"); });
  document.addEventListener("input", e => {
    if (!G || !G.replay) return;
    if (e.target.id === "rpScrub") { G.replay.i = +e.target.value; return; }
    const k = e.target.dataset && e.target.dataset.ph; if (!k || !G.replay.photo) return; const F = G.replay.photo; F[k] = +e.target.value;
    const b = e.target.parentNode.querySelector("b"); if (b) b.textContent = k === "fov" || k === "roll" ? F[k] + "°" : k === "vig" ? Math.round(F[k] * 100) + "%" : (+F[k]).toFixed(2);
    if (G.V) { G.V.P.fx.uniforms.uVig.value = F.vig; if (G.V.expo0 == null) G.V.expo0 = G.V.P.renderer.toneMappingExposure; G.V.P.renderer.toneMappingExposure = G.V.expo0 * F.exp; }
  });
  // drag to orbit, scroll to zoom (photo mode)
  let phDrag = null;
  document.addEventListener("mousedown", e => { if (G && G.replay && G.replay.photo && e.target.id === "drv") phDrag = { x: e.clientX, y: e.clientY }; });
  document.addEventListener("mousemove", e => { if (!phDrag || !G || !G.replay || !G.replay.photo) return; const F = G.replay.photo; F.yaw -= (e.clientX - phDrag.x) * .008; F.pitch = U.clamp(F.pitch + (e.clientY - phDrag.y) * .006, -.05, 1.45); phDrag = { x: e.clientX, y: e.clientY }; });
  document.addEventListener("mouseup", () => { phDrag = null; });
  document.addEventListener("wheel", e => { if (G && G.replay && G.replay.photo && e.target.id === "drv") { G.replay.photo.dist = U.clamp(G.replay.photo.dist * (1 + Math.sign(e.deltaY) * .08), 2.5, 60); e.preventDefault(); } }, { passive: false });
  GP.Track_voices = () => NV ? NV.map(v => ({ name: v.name, lang: v.lang, q: v.q >= 3 ? 40 : v.q >= 2 ? 30 : 0 })) : voices().map(v => ({ name: v.name, lang: v.lang, q: VQ(v) }));
  GP.Track_sayTest = name => { if (NV && NB()) { const v = NV.find(x => x.name === name) || NV[0]; NB().postMessage({ type: "say", text: spoken("Radio check. Gap to Verstappen is 1.4s, push now. Box, box, box.", "eng"), voice: v.id, rate: 1.04, pitch: 1, vol: 1, radio: 1, tag: "test" }); return; } try { speechSynthesis.cancel(); const v = voices().find(x => x.name === name) || voices()[0]; const u = new SpeechSynthesisUtterance(spoken("Radio check. Gap to the car ahead is 1.4s, push now. Box, box, box.", "eng")); if (v) { u.voice = v; u.lang = v.lang; } speechSynthesis.speak(u); } catch (e) {} };
  // a screenshot of the race as it is now (for bug reports); "" when there is no race on screen
  const grab = () => new Promise(res => { if (!G || !G.V) return res(""); G.grabCb = res; setTimeout(() => { if (G && G.grabCb === res) { G.grabCb = null; res(""); } }, 900); });
  GP.Track = { grab, get, at, drawMap, drive, bestLap, carModel, zonesOf, cfgDefaults: CFG_DEF, _test: { rc: { aiCrashOut, redFlag, addYellow, yellowAt }, pitK: () => ({ PIT, PIT_L, PIT_EXIT_LAT, BOX_LAT, GAR_FRONT, HW, pitS, pitLat, BOX0, BOX_GAP }), pitSet, pitFit, atSmooth, step, newCar, nearest, latMax, fia, incident, telView, state: () => G, tick: (dt) => { if (G) { tick(G, dt); if (G) rpRecord(G); } } } };
})();
