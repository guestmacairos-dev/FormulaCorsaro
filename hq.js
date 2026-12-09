// Formula Corsaro: walk around as yourself. Your team's headquarters (lobby with the car on show and the trophy cabinet,
// the meeting room, the simulator, the factory floor, your office) and your house (trophy shelf, sofa and TV, bed,
// garage). WASD or the arrow keys to walk (Shift to jog), drag the mouse to look round, E to use whatever you're
// next to, Esc to leave. The career code decides what each place does (GP.HQ.open's onAct).
(() => {
  const HQ = GP.HQ = {};
  let S = null;
  const U = GP.U, esc = U.esc;
  const keys = {};
  const KEYMAP = { KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", ArrowLeft: "l", KeyD: "r", ArrowRight: "r", ShiftLeft: "run", ShiftRight: "run" };

  // ---------- small building helpers ----------
  const std = (o) => new THREE.MeshStandardMaterial(o);
  function canvasTex(w, h, paint) { const c = document.createElement("canvas"); c.width = w; c.height = h; paint(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  function sign(text, col, ink, w, h) {
    const t = canvasTex(1024, Math.round(1024 * h / w), (c, W, H) => { c.fillStyle = col; c.fillRect(0, 0, W, H); c.fillStyle = ink; let fs = H * .62; c.font = `900 italic ${fs}px "Titillium Web",-apple-system,Arial`; while (c.measureText(text).width > W * .9 && fs > 12) { fs -= 4; c.font = `900 italic ${fs}px "Titillium Web",-apple-system,Arial`; } c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, W / 2, H * .54); });
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .35 }));
  }
  function world(scene) {
    const W = { scene, rects: [], spots: [], npcs: [], spin: [] };
    W.box = (w, h, d, x, y, z, mat, solid = true, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.rotation.y = ry; m.castShadow = h > .2; m.receiveShadow = true; scene.add(m);
      if (solid) { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2; W.rects.push([x - hw, x + hw, z - hd, z + hd]); }
      return m;
    };
    // a wall from (x1,z1) to (x2,z2) along one axis, with optional door gaps [from, to] measured along it
    W.wall = (x1, z1, x2, z2, mat, gaps = [], h = 4, th = .25) => {
      const alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1), a0 = alongX ? Math.min(x1, x2) : Math.min(z1, z2), a1 = alongX ? Math.max(x1, x2) : Math.max(z1, z2), cst = alongX ? z1 : x1;
      let cur = a0; const segs = []; gaps.slice().sort((p, q) => p[0] - q[0]).forEach(([g0, g1]) => { if (g0 > cur) segs.push([cur, g0]); cur = Math.max(cur, g1); }); if (cur < a1) segs.push([cur, a1]);
      segs.forEach(([p, q]) => { const L = q - p, mid = (p + q) / 2; if (alongX) W.box(L, h, th, mid, 0, cst, mat); else W.box(th, h, L, cst, 0, mid, mat); });
    };
    W.spot = (id, x, z, label, r = 2.2) => W.spots.push({ id, x, z, label, r });
    return W;
  }
  // ---------- a person ----------
  // A proper figure built for walking about: shaped torso, team polo with a collar and short sleeves, bare forearms,
  // hands, jeans, trainers, and a face (eyes, brows, nose, ears) under real-looking hair. Jointed at the hips, knees,
  // shoulders, elbows, neck, with a walk/jog cycle (arms against legs, hip sway, a little bounce) and breathing at rest.
  const GEO = {};
  function geos() {
    if (GEO.ok) return GEO;
    const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    const cap = (r, l, seg = 14) => { const g = new THREE.CapsuleGeometry(r, l, 6, seg); g.translate(0, -l / 2 - r * .2, 0); return g; };
    // torso from the waist up (flattened front to back)
    GEO.torso = lathe([[.001, -.02], [.135, -.02], [.14, .05], [.135, .16], [.15, .26], [.175, .36], [.185, .44], [.17, .5], [.12, .55], [.055, .57], [.001, .575]]); GEO.torso.scale(1, 1, .68);
    GEO.collar = new THREE.TorusGeometry(.058, .014, 8, 24); GEO.collar.rotateX(Math.PI / 2); GEO.collar.translate(0, .56, .004);
    GEO.pelvis = lathe([[.001, -.12], [.14, -.12], [.155, -.06], [.15, 0], [.135, .04], [.001, .04]]); GEO.pelvis.scale(1, 1, .72);
    GEO.belt = new THREE.CylinderGeometry(.139, .139, .035, 28, 1, true); GEO.belt.scale(1, 1, .7); GEO.belt.translate(0, .02, 0);
    GEO.sleeve = cap(.06, .1); GEO.upper = cap(.047, .21); GEO.fore = cap(.04, .21); GEO.hand = new THREE.SphereGeometry(.048, 12, 10); GEO.hand.scale(.75, 1.25, .5); GEO.hand.translate(0, -.29, 0);
    GEO.thigh = cap(.078, .34); GEO.shin = cap(.06, .36);
    GEO.shoe = new THREE.CapsuleGeometry(.055, .18, 4, 10); GEO.shoe.rotateX(Math.PI / 2); GEO.shoe.scale(1, .75, 1); GEO.shoe.translate(0, -.47, .05);
    GEO.sole = new THREE.BoxGeometry(.11, .025, .3); GEO.sole.translate(0, -.51, .05);
    GEO.neck = new THREE.CylinderGeometry(.045, .052, .1, 14); GEO.neck.translate(0, .05, 0);
    GEO.head = new THREE.SphereGeometry(.1, 28, 22); GEO.head.scale(.95, 1.17, 1.05); GEO.head.translate(0, .15, 0);
    GEO.jaw = new THREE.SphereGeometry(.075, 20, 14); GEO.jaw.scale(1, .8, 1); GEO.jaw.translate(0, .085, .022);
    GEO.nose = new THREE.ConeGeometry(.014, .04, 8); GEO.nose.rotateX(Math.PI / 2); GEO.nose.translate(0, .145, .108);
    GEO.ear = new THREE.SphereGeometry(.022, 10, 8); GEO.ear.scale(.45, 1, .7);
    GEO.eye = new THREE.SphereGeometry(.0125, 10, 8); GEO.iris = new THREE.SphereGeometry(.0075, 8, 6);
    GEO.brow = new THREE.BoxGeometry(.034, .007, .008);
    GEO.mouth = new THREE.BoxGeometry(.032, .005, .006);
    GEO.hair = new THREE.SphereGeometry(.106, 28, 16, 0, Math.PI * 2, 0, Math.PI * .56); GEO.hair.scale(.99, 1.2, 1.1); GEO.hair.translate(0, .16, -.008);
    GEO.hairBack = new THREE.SphereGeometry(.1, 20, 12, Math.PI * .15, Math.PI * .7, Math.PI * .3, Math.PI * .4); GEO.hairBack.scale(1, 1.15, 1.08); GEO.hairBack.rotateY(Math.PI); GEO.hairBack.translate(0, .15, -.012);
    GEO.ok = true; return GEO;
  }
  function person(shirt, trousers, skin, hair, opt = {}) {
    const G = geos(), M = (c, r = .7, x = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r }, x));
    const shirtM = M(shirt, .78), pantsM = M(trousers, .85), skinM = M(skin, .55), hairM = M(hair, .9), shoeM = M(opt.shoes || "#f4f5f7", .6), soleM = M("#2a2c30", .9), eyeM = M("#f7f7f5", .3), irisM = M(opt.eyes || "#3b2a1e", .2), darkM = M("#1a1b1e", .6), lipM = M("#9e5a4d", .6);
    const add = (g, m, p) => { const x = new THREE.Mesh(g, m); x.castShadow = true; x.receiveShadow = true; p.add(x); return x; };
    const root = new THREE.Group(), hips = new THREE.Group(); hips.position.y = .93; root.add(hips);
    add(G.pelvis, pantsM, hips); add(G.belt, darkM, hips);
    const spine = new THREE.Group(); spine.position.y = .04; hips.add(spine); const chest = add(G.torso, shirtM, spine); add(G.collar, shirtM, spine);
    // a little team badge on the chest
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(.05, .035), M(opt.badge || "#ffffff", .5)); badge.position.set(.07, .42, .125); spine.add(badge);
    const neck = new THREE.Group(); neck.position.y = .54; spine.add(neck); add(G.neck, skinM, neck);
    const head = new THREE.Group(); head.position.y = .06; neck.add(head); add(G.head, skinM, head); add(G.jaw, skinM, head); add(G.nose, skinM, head);
    [-1, 1].forEach(sd => { const e = add(G.ear, skinM, head); e.position.set(sd * .093, .145, -.005);
      const ey = add(G.eye, eyeM, head); ey.position.set(sd * .036, .168, .088); const ir = add(G.iris, irisM, head); ir.position.set(sd * .036, .168, .099);
      const br = add(G.brow, hairM, head); br.position.set(sd * .037, .192, .094); br.rotation.z = sd * -.12; });
    const mo = add(G.mouth, lipM, head); mo.position.set(0, .104, .094);
    add(G.hair, hairM, head); add(G.hairBack, hairM, head);
    const arm = sd => { const sh = new THREE.Group(); sh.position.set(sd * .2, .47, 0); spine.add(sh); add(G.sleeve, shirtM, sh); add(G.upper, skinM, sh);
      const el = new THREE.Group(); el.position.y = -.27; sh.add(el); add(G.fore, skinM, el); add(G.hand, skinM, el); return [sh, el]; };
    const leg = sd => { const hp = new THREE.Group(); hp.position.set(sd * .085, -.06, 0); hips.add(hp); add(G.thigh, pantsM, hp);
      const kn = new THREE.Group(); kn.position.y = -.42; hp.add(kn); add(G.shin, pantsM, kn); add(G.shoe, shoeM, kn); add(G.sole, soleM, kn); return [hp, kn]; };
    const [ls, le] = arm(1), [rs, re] = arm(-1), [lh, lk] = leg(1), [rh, rk] = leg(-1);
    const P = { root, hips, spine, neck, head, chest, ls, le, rs, re, lh, lk, rh, rk, ph: Math.random() * 6, t: Math.random() * 9, k: 0 };
    // move: 0 standing, about 1 walking, about 2 jogging
    P.pose = (gait, dt) => {
      P.k += (gait - P.k) * Math.min(1, dt * 6); const k = P.k, w = Math.min(1, k), run = Math.max(0, Math.min(1, k - 1));
      P.ph += dt * (k > .05 ? 6.2 + run * 4.2 : 0); P.t += dt; const s = Math.sin(P.ph), c = Math.cos(P.ph), br = Math.sin(P.t * 1.6) * (1 - w);
      const leg = (.45 + run * .3) * w, armA = (.38 + run * .45) * w;
      lh.rotation.x = -s * leg; rh.rotation.x = s * leg;
      lk.rotation.x = Math.max(0, s) * (.75 + run * .6) * w + .04; rk.rotation.x = Math.max(0, -s) * (.75 + run * .6) * w + .04;
      ls.rotation.x = s * armA; rs.rotation.x = -s * armA; le.rotation.x = -(.18 + run * .9) * w - .08; re.rotation.x = -(.18 + run * .9) * w - .08;
      ls.rotation.z = .1 - .02 * w; rs.rotation.z = -.1 + .02 * w;
      hips.position.y = .93 - Math.abs(c) * (.025 + run * .03) * w + br * .004; hips.rotation.y = s * .07 * w; spine.rotation.y = -s * .12 * w; spine.rotation.x = .04 * w + run * .12;
      hips.rotation.z = c * .03 * w; chest.scale.set(1 + br * .012, 1, 1 + br * .018); head.rotation.y = Math.sin(P.t * .4) * .25 * (1 - w); head.rotation.x = -spine.rotation.x * .6;
    };
    P.pose(0, 1);
    return P;
  }
  function trophy(gold, big) {
    const g = new THREE.Group(), M = std({ color: gold ? 0xd4af37 : 0xc0c4ca, metalness: .9, roughness: .22 }), s = big ? 1.6 : 1;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.07 * s, .09 * s, .08 * s, 16), std({ color: 0x1b1d21, roughness: .5 })); base.position.y = .04 * s; g.add(base);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.018 * s, .03 * s, .14 * s, 12), M); stem.position.y = .15 * s; g.add(stem);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(.09 * s, .04 * s, .16 * s, 20, 1, true), M); cup.position.y = .3 * s; g.add(cup);
    [-1, 1].forEach(sd => { const h = new THREE.Mesh(new THREE.TorusGeometry(.04 * s, .008 * s, 6, 16, Math.PI), M); h.position.set(sd * .09 * s, .31 * s, 0); h.rotation.z = sd > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(h); });
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  function chair(W, x, z, ry, mat) { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; W.scene.add(g); const seat = new THREE.Mesh(new THREE.BoxGeometry(.5, .08, .5), mat); seat.position.y = .46; g.add(seat); const back = new THREE.Mesh(new THREE.BoxGeometry(.5, .55, .06), mat); back.position.set(0, .74, -.22); g.add(back); const leg = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .44, 8), std({ color: 0x9aa0a6, metalness: .8, roughness: .3 })); leg.position.y = .22; g.add(leg); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); W.rects.push([x - .3, x + .3, z - .3, z + .3]); }

  // ---------- the team HQ ----------
  function buildHQ(W, o) {
    const T = o.team, col = new THREE.Color(T.col), acc = new THREE.Color(T.acc || "#16181d");
    const floorM = std({ color: 0xd9dce1, roughness: .18, metalness: .05 }), wallM = std({ color: 0xf2f3f5, roughness: .7 }), darkM = std({ color: 0x1c1f24, roughness: .55 });
    const teamM = std({ color: col, roughness: .45 }), accM = std({ color: acc, roughness: .45 }), glassM = new THREE.MeshPhysicalMaterial({ color: 0xbfd6ea, transparent: true, opacity: .22, roughness: .05, metalness: .1, depthWrite: false });
    const woodM = std({ color: 0x6b4a32, roughness: .6 }), steelM = std({ color: 0xaab0b8, metalness: .8, roughness: .3 }), epoxyM = std({ color: 0x5b6068, roughness: .35 });
    // floors: polished lobby, grey factory
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(56, 22), floorM); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, 9); fl.receiveShadow = true; W.scene.add(fl);
    const ff = new THREE.Mesh(new THREE.PlaneGeometry(56, 18), epoxyM); ff.rotation.x = -Math.PI / 2; ff.position.set(0, 0, -11); ff.receiveShadow = true; W.scene.add(ff);
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 22), teamM); stripe.rotation.x = -Math.PI / 2; stripe.position.set(0, .005, 9); W.scene.add(stripe);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(56, 40), std({ color: 0xe9ebee, roughness: .9, side: THREE.BackSide })); ceil.rotation.x = -Math.PI / 2; ceil.position.set(0, 4, 0); W.scene.add(ceil);
    // outer walls (front door in the middle of the front wall)
    W.wall(-28, 20, 28, 20, wallM, [[-2.2, 2.2]]); W.wall(-28, -20, 28, -20, wallM); W.wall(-28, -20, -28, 20, wallM); W.wall(28, -20, 28, 20, wallM);
    // the line between the offices and the factory, with two wide doors
    W.wall(-28, -2, 28, -2, wallM, [[-6, -2], [2, 6]]);
    // simulator room (west) and meeting room (east, glass), each with a door off the lobby
    W.wall(-12, -2, -12, 20, wallM, [[9, 11.5]]); W.wall(12, -2, 12, 9, wallM, [[3, 5.5]]); W.wall(12, 9, 12, 20, glassM, [[12, 14.5]], 3.2, .06);
    W.wall(12, 9, 28, 9, wallM, [[18, 20]]);
    // big team name over the lobby, the colour band behind it
    const nm = sign(String(T.name || "TEAM").toUpperCase(), "#" + col.getHexString(), (col.r * .3 + col.g * .59 + col.b * .11) > .55 ? "#111" : "#fff", 10, 1.4); nm.position.set(0, 2.9, -1.86); W.scene.add(nm);
    W.box(12, .25, .1, 0, 2.05, -1.86, accM, false);
    // the car on its plinth, turning slowly, with a ring of light
    const plinth = W.box(1, .3, 1, 0, 0, 6, darkM, false); plinth.geometry = new THREE.CylinderGeometry(3.4, 3.5, .3, 48); W.rects.push([-3.4, 3.4, 2.6, 9.4]);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.45, .04, 8, 64), new THREE.MeshBasicMaterial({ color: col, toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.position.set(0, .31, 6); W.scene.add(ring);
    try { if (GP.Real && GP.Real.f1Car && o.car) { const car = GP.Real.f1Car(o.car.col, o.car); car.position.set(0, .3, 6); car.traverse(x => { if (x.isMesh) { x.castShadow = true; } }); W.scene.add(car); W.spin.push(car); } } catch (e) { console.warn("[hq car]", e); }
    W.spot("car", 0, 10.2, "The car", 1.8);
    // reception and the trophy cabinet
    W.box(4, 1.05, 1, 7, 0, 15, teamM); W.box(4.2, .06, 1.2, 7, 1.05, 15, std({ color: 0xffffff, roughness: .2 }), false);
    const cab = W.box(5, 2.6, .7, -7.5, 0, 19.4, std({ color: 0x14161a, roughness: .4 })); const cabGlass = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.4), glassM); cabGlass.position.set(-7.5, 1.3, 19.04); cabGlass.rotation.y = Math.PI; W.scene.add(cabGlass);
    const tr = o.teamTrophies || 0; for (let i = 0; i < Math.min(18, tr); i++) { const t = trophy(i % 3 !== 2, false); t.position.set(-9.6 + (i % 6) * .85, .35 + Math.floor(i / 6) * .75, 19.3); W.scene.add(t); }
    [.3, 1.05, 1.8].forEach(y => W.box(4.8, .04, .55, -7.5, y, 19.35, std({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: .25 }), false));
    W.spot("trophies", -7.5, 18, "Team trophy cabinet", 2);
    // sofas in the lobby
    [[-8, 9.5, 0], [-8, 13, Math.PI]].forEach(([x, z, r]) => { W.box(3, .45, 1, x, 0, z, darkM, true, r); W.box(3, .5, .25, x, .45, z + (r ? .38 : -.38), darkM, false, r); });
    // simulator room: the rig, three screens, a desk of engineers' monitors
    { const sx = -20, sz = 11; W.box(2.6, .25, 1.4, sx, 0, sz, darkM); const seat = W.box(.7, .5, .9, sx, .25, sz + .25, teamM, false);
      const scrM = new THREE.MeshBasicMaterial({ map: canvasTex(512, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#7fb6ff"); g.addColorStop(.55, "#dfe9f5"); g.addColorStop(.56, "#3a3f46"); g.addColorStop(1, "#202327"); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = "#fff"; c.fillRect(w * .48, h * .56, w * .04, h * .44); }), toneMapped: false });
      [-1, 0, 1].forEach(k => { const s = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .95), scrM); s.position.set(sx + k * 1.55, 1.35, sz - 1.5); s.rotation.y = -k * .35; W.scene.add(s); });
      W.box(4.5, .8, .8, sx, 0, sz + 4, woodM); for (let i = 0; i < 3; i++) { const mo = new THREE.Mesh(new THREE.PlaneGeometry(.55, .35), new THREE.MeshBasicMaterial({ color: 0x1f6feb, toneMapped: false })); mo.position.set(sx - 1.4 + i * 1.4, 1.1, sz + 3.6); mo.rotation.y = Math.PI; W.scene.add(mo); }
      W.spot("sim", sx, sz + 1.8, "Simulator: practise the next track", 2.2);
      const s2 = sign("SIMULATOR", "#14161a", "#ffffff", 3, .5); s2.position.set(-12.14, 3, 10.25); s2.rotation.y = Math.PI / 2; W.scene.add(s2); }
    // meeting room: long table, chairs, a big screen
    { const mx = 20, mz = 14.5; W.box(5, .06, 1.8, mx, .76, mz, woodM, false); W.box(4.4, .76, .2, mx, 0, mz, darkM);
      for (let i = 0; i < 4; i++) { chair(W, mx - 1.8 + i * 1.2, mz - 1.4, 0, darkM); chair(W, mx - 1.8 + i * 1.2, mz + 1.4, Math.PI, darkM); }
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.8), new THREE.MeshBasicMaterial({ map: canvasTex(640, 360, (c, w, h) => { c.fillStyle = "#0e1116"; c.fillRect(0, 0, w, h); c.fillStyle = "#" + col.getHexString(); c.fillRect(0, 0, w, 40); c.fillStyle = "#fff"; c.font = "bold 24px Arial"; c.fillText("RACE DEBRIEF", 20, 28); c.strokeStyle = "#" + col.getHexString(); c.lineWidth = 4; c.beginPath(); for (let i = 0; i < 12; i++) c.lineTo(40 + i * 48, 300 - Math.sin(i * .9) * 60 - i * 12); c.stroke(); }), toneMapped: false }));
      scr.position.set(27.84, 1.8, mz); scr.rotation.y = -Math.PI / 2; W.scene.add(scr);
      W.spot("meeting", mx - 3, mz, "Meeting room: talk to the team principal", 2.4);
      const s3 = sign("MEETING ROOM", "#14161a", "#ffffff", 3, .5); s3.position.set(12.1, 3.45, 13.25); s3.rotation.y = -Math.PI / 2; W.scene.add(s3); }
    // your office: a desk, a laptop, a window to the factory
    { const ox = 20, oz = 3; W.box(2.4, .75, 1.1, ox, 0, oz, woodM); chair(W, ox, oz + 1.1, Math.PI, darkM);
      const lap = new THREE.Mesh(new THREE.PlaneGeometry(.5, .32), new THREE.MeshBasicMaterial({ color: 0xe8f0ff, toneMapped: false })); lap.position.set(ox, 1.0, oz - .1); lap.rotation.x = -.25; W.scene.add(lap);
      W.spot("office", ox, oz + 1.8, o.mode === "team" ? "Your office: the driver market" : "Your office: emails and contracts", 2.2);
      const s4 = sign("OFFICE", "#14161a", "#ffffff", 2, .45); s4.position.set(12.14, 3, 4.25); s4.rotation.y = -Math.PI / 2; W.scene.add(s4); }
    // the factory: chassis on stands, workbenches, a wind-tunnel model, tool chests
    { for (let i = 0; i < 3; i++) { const x = -14 + i * 14; W.box(4.6, .7, 1.6, x, 0, -11, steelM); const tub = W.box(3.8, .55, .9, x, .7, -11, std({ color: 0x15171b, roughness: .35, metalness: .2 }), false); }
      for (let i = 0; i < 6; i++) W.box(2.2, .95, .8, -22 + i * 9, 0, -18.8, teamM);
      W.box(6, 2.6, 4, 21, 0, -14, std({ color: 0x2b2f36, roughness: .5 })); const s5 = sign("WIND TUNNEL", "#" + col.getHexString(), "#fff", 4, .6); s5.position.set(21, 2.2, -11.98); W.scene.add(s5);
      W.spot("factory", 0, -8.5, o.mode === "team" ? "Factory: upgrades and the car" : "Factory: talk to the engineers", 2.6);
      const s6 = sign("FACTORY", "#14161a", "#ffffff", 3, .5); s6.position.set(0, 3.3, -1.86); s6.rotation.y = Math.PI; W.scene.add(s6); }
    // the way out
    W.spot("exit", 0, 18.6, "Leave the HQ", 1.6);
    W.spot("home", 3.4, 18.6, "Go home", 1.4);
    // people: the receptionist, the team principal, engineers
    const npc = (x, z, ry, shirt, pants, walk) => { const p = person(shirt, pants === "#22252a" ? "#2c3440" : pants, U.pick(["#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#ffdbac"]), U.pick(["#2b1d14", "#14110f", "#6b4e2e", "#b9975b", "#3a3a3a"])); p.root.position.set(x, 0, z); p.root.rotation.y = ry; W.scene.add(p.root); W.npcs.push({ m: p, walk }); if (!walk) W.rects.push([x - .3, x + .3, z - .3, z + .3]); };
    npc(7, 16.2, Math.PI, T.col, "#1c1f24"); npc(23, 14.5, -Math.PI / 2, "#1c1f24", "#1c1f24"); npc(-19.5, 14.8, Math.PI, T.col, "#22252a");
    npc(-10.2, 13.5, Math.PI / 2, T.col, "#22252a"); W.spot("engineer", -9, 13.5, "Your race engineer: briefing for the next race", 1.8);
    decor(W, [[-26.5, 18.5], [26.5, 18.5], [-13, 18.5], [13, 1], [-26.5, -0.5], [26.5, -0.5]], [[-20, 8, 6], [0, 12, 10], [20, 12, 6], [0, -11, 20], [-20, -11, 8], [20, -11, 8]]);
    [[-27.86, 10, Math.PI / 2], [27.86, 3, -Math.PI / 2]].forEach(([x, z, r]) => { const b = new THREE.Mesh(new THREE.PlaneGeometry(14, .35), teamM); b.position.set(x, 2.6, z); b.rotation.y = r; W.scene.add(b); const b2 = new THREE.Mesh(new THREE.PlaneGeometry(14, .12), accM); b2.position.set(x, 2.35, z); b2.rotation.y = r; W.scene.add(b2); });
    npc(-14, -9, 0, T.col, "#22252a", { a: [-20, -8.6], b: [18, -8.6] }); npc(14, -13.2, Math.PI, T.col, "#22252a", { a: [16, -13.2], b: [-16, -13.2] });
    return { spawn: [0, 17.4, Math.PI], lights: [[0, 3.6, 8], [-20, 3.6, 11], [20, 3.6, 14], [0, 3.6, -11]] };
  }
  // plants in pots, and light panels in the ceiling
  function decor(W, plants, panels) {
    const potM = std({ color: 0xe5e7eb, roughness: .5 }), leafM = std({ color: 0x2f7d3a, roughness: .8 }), leaf2 = std({ color: 0x3f9a4a, roughness: .8 }), panM = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    plants.forEach(([x, z]) => { const pot = new THREE.Mesh(new THREE.CylinderGeometry(.32, .24, .55, 16), potM); pot.position.set(x, .275, z); pot.castShadow = true; W.scene.add(pot); W.rects.push([x - .35, x + .35, z - .35, z + .35]);
      for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.22 + Math.random() * .12, 10, 8), i % 2 ? leafM : leaf2); l.position.set(x + (Math.random() - .5) * .4, .8 + i * .18, z + (Math.random() - .5) * .4); l.castShadow = true; W.scene.add(l); } });
    (panels || []).forEach(([x, z, w]) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, .5), panM); p.rotation.x = Math.PI / 2; p.position.set(x, 3.97, z); W.scene.add(p); });
  }
  // ---------- your house ----------
  function buildHome(W, o) {
    const T = o.team, col = new THREE.Color(T.col);
    const floorM = std({ color: 0x9a7b5f, roughness: .45 }), wallM = std({ color: 0xf4efe8, roughness: .85 }), darkM = std({ color: 0x2a2d33, roughness: .7 }), rugM = std({ color: col, roughness: .95 });
    const woodM = std({ color: 0x5a3e2b, roughness: .55 }), whiteM = std({ color: 0xffffff, roughness: .3 }), glassM = new THREE.MeshPhysicalMaterial({ color: 0x9fc4e6, transparent: true, opacity: .25, roughness: .05, depthWrite: false });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(30, 18), floorM); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; W.scene.add(fl);
    const gar = new THREE.Mesh(new THREE.PlaneGeometry(9, 18), std({ color: 0x6b6f76, roughness: .8 })); gar.rotation.x = -Math.PI / 2; gar.position.set(10.5, .002, 0); W.scene.add(gar);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(30, 18), std({ color: 0xfafafa, roughness: .9, side: THREE.BackSide })); ceil.rotation.x = -Math.PI / 2; ceil.position.y = 3.2; W.scene.add(ceil);
    W.wall(-15, 9, 15, 9, wallM, [[-1.2, 1.2]], 3.2); W.wall(-15, -9, 15, -9, glassM, [], 3.2, .08); W.wall(-15, -9, -15, 9, wallM, [], 3.2); W.wall(15, -9, 15, 9, wallM, [], 3.2);
    W.wall(6, -9, 6, 9, wallM, [[-1, 1.2]], 3.2); W.wall(-15, 1, -6, 1, wallM, [[-9, -7]], 3.2);
    // living room: rug, sofa facing a big TV
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.4), rugM); rug.rotation.x = -Math.PI / 2; rug.position.set(-1, .006, -3); W.scene.add(rug);
    W.box(3.4, .45, 1, -1, 0, -1.1, darkM); W.box(3.4, .55, .25, -1, .45, -.7, darkM, false);
    W.box(3.4, .5, .4, -1, 0, -7.8, woodM); const tv = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.6), new THREE.MeshBasicMaterial({ map: canvasTex(640, 360, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#0b1d3a"); g.addColorStop(1, "#c1121f"); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = "#fff"; c.font = "900 italic 60px Arial"; c.textAlign = "center"; c.fillText("RACE REPLAY", w / 2, h / 2 + 20); }), toneMapped: false }));
    tv.position.set(-1, 1.55, -7.95); W.scene.add(tv);
    W.spot("tv", -1, -2.4, "TV: the season so far", 1.8);
    // trophy shelf: your wins in gold, podiums in silver, titles big
    W.box(4.6, 2.4, .5, -9, 0, -8.6, woodM); [.25, .95, 1.65].forEach(y => W.box(4.4, .04, .45, -9, y, -8.5, whiteM, false));
    const tc = o.trophies || {}; let k = 0;
    for (let i = 0; i < Math.min(3, tc.titles || 0); i++, k++) { const t = trophy(true, true); t.position.set(-10.6 + k * 1.1, 1.69, -8.5); W.scene.add(t); }
    for (let i = 0; i < Math.min(10, tc.wins || 0); i++, k++) { const t = trophy(true, false); t.position.set(-10.9 + (k % 9) * .5, k < 9 ? .29 : .99, -8.5); W.scene.add(t); }
    for (let i = 0; i < Math.min(9, (tc.pods || 0) - (tc.wins || 0)); i++, k++) { const t = trophy(false, false); t.position.set(-10.9 + (k % 9) * .5, k < 9 ? .29 : k < 18 ? .99 : 1.69, -8.5); W.scene.add(t); }
    W.spot("shelf", -9, -6.6, "Your trophy shelf", 1.8);
    // your helmet on a stand
    { const st = W.box(.5, 1.1, .5, -4.5, 0, -8.2, darkM); const hm = new THREE.Mesh(new THREE.SphereGeometry(.18, 20, 16), std({ color: o.me.helmet || T.col, roughness: .2, metalness: .1 })); hm.scale.set(1, 1.05, 1.15); hm.position.set(-4.5, 1.3, -8.2); hm.castShadow = true; W.scene.add(hm); }
    // bedroom behind the wall
    W.box(2.2, .55, 2.2, -11.5, 0, 5.5, whiteM); W.box(2.2, .9, .2, -11.5, .2, 6.6, woodM, false); W.box(2.1, .12, 1.6, -11.5, .55, 5.2, rugM, false);
    W.spot("bed", -11.5, 3.6, "Bed: rest up before the next race", 1.8);
    // kitchen
    W.box(5, .95, .7, -1, 0, 8.4, whiteM); W.box(1.6, .95, 1.6, 1, 0, 5, std({ color: 0x3b3f46, roughness: .3 }));
    // the garage: your road car
    { const sup = (o.house || []).includes("supercar"), car = new THREE.Group(), body = std({ color: sup ? "#e10600" : T.col, roughness: .2, metalness: .5 }), blk = std({ color: 0x111214, roughness: .4 }), glass = std({ color: 0x11161d, roughness: .05, metalness: .6 });
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(sup ? 2 : 1.9, sup ? .45 : .55, sup ? 4.6 : 4.4), body); b1.position.y = sup ? .45 : .55; car.add(b1);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(sup ? 1.4 : 1.6, sup ? .32 : .45, sup ? 1.6 : 2.1), glass); cab.position.set(0, sup ? .83 : 1.03, sup ? -.1 : -.2); car.add(cab);
      if (sup) { const wing = new THREE.Mesh(new THREE.BoxGeometry(1.8, .05, .35), blk); wing.position.set(0, .95, -2.1); car.add(wing); }
      [[.85, 1.4], [-.85, 1.4], [.85, -1.4], [-.85, -1.4]].forEach(([x, z]) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .26, 20), blk); w.rotation.z = Math.PI / 2; w.position.set(x, .34, z); car.add(w); });
      car.position.set(10.5, 0, -2); car.traverse(x => { if (x.isMesh) x.castShadow = true; }); W.scene.add(car); W.rects.push([9.5, 11.5, -4.3, .3]);
      W.spot("drive", 8.6, -2, "Drive to the HQ", 1.6); }
    W.spot("door", 0, 8.2, "Front door: go to the HQ", 1.4);
    // the laptop on the kitchen counter: spend your earnings on the house
    { const lap = new THREE.Mesh(new THREE.PlaneGeometry(.45, .3), new THREE.MeshBasicMaterial({ color: 0xdbeafe, toneMapped: false })); lap.position.set(-2.2, 1.12, 8.2); lap.rotation.x = -.35; W.scene.add(lap); W.spot("upgrades", -2.2, 6.9, "Laptop: upgrade your house", 1.5); }
    const H = new Set(o.house || []);
    if (H.has("tv")) { const big = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.3), new THREE.MeshBasicMaterial({ color: 0x0b1d3a, toneMapped: false })); big.position.set(-1, 1.75, -7.97); W.scene.add(big); [[-3.6, 1], [1.6, 1]].forEach(([x]) => W.box(.35, 1.1, .35, x, 0, -7.7, darkM)); }
    if (H.has("sim")) { W.box(1.6, .25, 1.1, 3.6, 0, -6.6, darkM); W.box(.6, .45, .75, 3.6, .25, -6.4, rugM, false); const sc = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .8), new THREE.MeshBasicMaterial({ color: 0x7fb6ff, toneMapped: false })); sc.position.set(3.6, 1.2, -7.6); W.scene.add(sc); W.spot("sim", 3.6, -5.2, "Home sim rig: practise the next track", 1.5); }
    if (H.has("gym")) { W.box(1.8, .45, .55, -11.5, 0, -3, darkM); [-1, 1].forEach(sd => { const pl = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .06, 20), darkM); pl.rotation.z = Math.PI / 2; pl.position.set(-11.5 + sd * .8, .95, -3); W.scene.add(pl); }); const bar = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 1.8, 8), std({ color: 0xc0c4ca, metalness: .8, roughness: .3 })); bar.rotation.z = Math.PI / 2; bar.position.set(-11.5, .95, -3); W.scene.add(bar); W.spot("gym", -11.5, -1.6, "Home gym: train", 1.4); }
    if (H.has("pool")) { const pool = new THREE.Mesh(new THREE.PlaneGeometry(12, 5), new THREE.MeshPhysicalMaterial({ color: 0x2aa7d9, roughness: .05, metalness: .1, transmission: 0, clearcoat: 1 })); pool.rotation.x = -Math.PI / 2; pool.position.set(-3, .02, -12.5); W.scene.add(pool); const deck = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), std({ color: 0xd6cdbf, roughness: .8 })); deck.rotation.x = -Math.PI / 2; deck.position.set(-3, .01, -12.5); W.scene.add(deck); }
    if (H.has("art")) { (o.wins || []).slice(0, 4).forEach((w, i) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .75), new THREE.MeshStandardMaterial({ map: canvasTex(256, 176, (c, W2, H2) => { c.fillStyle = "#111"; c.fillRect(0, 0, W2, H2); c.fillStyle = "#d4af37"; c.fillRect(8, 8, W2 - 16, H2 - 16); c.fillStyle = "#111"; c.fillRect(16, 16, W2 - 32, H2 - 32); c.fillStyle = "#fff"; c.font = "bold 22px Arial"; c.textAlign = "center"; c.fillText("WINNER", W2 / 2, 70); c.font = "16px Arial"; c.fillText(String(w).slice(0, 22), W2 / 2, 105); }) })); f.position.set(-14.86, 1.7, -6 + i * 1.5); f.rotation.y = Math.PI / 2; W.scene.add(f); }); }
    decor(W, [[-14.3, -8.3], [5.3, -8.3], [5.3, 8.3]], []);
    return { spawn: [-1, 2, Math.PI], lights: [[-1, 3, -3], [-10, 3, 5], [10, 3, 0]] };
  }

  // ---------- open / run / close ----------
  HQ.open = (o) => {
    if (!window.THREE || !GP.Real) { GP.toast("The HQ needs 3D graphics"); return; }
    HQ.close(true);
    const md = GP.modal(`<div class="hq-wrap" id="hqw"><canvas id="hqC"></canvas>
      <div class="hq-top"><b>${esc(o.place === "home" ? "Home" : (o.team.name || "Team") + " HQ")}</b><span>${(() => { try { return matchMedia("(pointer: coarse)").matches; } catch (e) { return false; } })() ? "Thumb stick to walk · drag to look · tap the prompt to use" : "WASD walk · Shift jog · drag to look · E use · Esc leave"}</span></div>
      <div class="hq-prompt" id="hqP" hidden></div><div class="hq-dlg" id="hqD" hidden></div>
      <div class="hq-btns"><button class="hq-x" data-a="hq:look">👕 Your look</button><button class="hq-x" data-a="hq:leave">✕ Leave</button></div></div>`, "game");
    md.dataset.lock = "1";
    const cv = document.getElementById("hqC"), renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .78;
    renderer.shadowMap.enabled = GP.settings().shadows !== false; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(o.place === "home" ? 0xbfd8ee : 0xdfe4ea);
    // soft reflections: a bright room with a few light panels
    { const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.BoxGeometry(40, 12, 40), new THREE.MeshBasicMaterial({ color: 0x9aa3ad, side: THREE.BackSide })));
      [[0, 5.9, 0, 14, 4], [-12, 5.9, 8, 6, 3], [12, 5.9, -8, 6, 3]].forEach(([x, y, z, w, d]) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: 0xffffff })); p.position.set(x, y, z); p.rotation.x = Math.PI / 2; es.add(p); });
      scene.environment = pm.fromScene(es, .03).texture; pm.dispose(); }
    scene.add(new THREE.HemisphereLight(0xffffff, 0x6f747b, .7));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(14, 30, 18); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -32; sc.right = 32; sc.top = 24; sc.bottom = -24; sc.far = 80; sun.shadow.bias = -.0004; scene.add(sun);
    const W = world(scene), lay = o.place === "home" ? buildHome(W, o) : buildHQ(W, o);
    lay.lights.forEach(([x, y, z]) => { const l = new THREE.PointLight(0xfff4e6, 9, 20, 1.6); l.position.set(x, y, z); scene.add(l); });
    // you
    const LK = Object.assign({ skin: "#e0ac69", hair: "#2b1d14", jeans: "#27364f", eyes: "#3b2a1e" }, GP.settings().look || {});
    const me = person(o.me.shirt || o.team.col, LK.jeans, LK.skin, LK.hair, { badge: o.team.acc, eyes: LK.eyes }); scene.add(me.root);
    const camera = new THREE.PerspectiveCamera(58, 1, .05, 200);
    S = { o, renderer, scene, camera, W, me, x: lay.spawn[0], z: lay.spawn[1], yaw: lay.spawn[2], camYaw: lay.spawn[2], camPitch: .32, v: 0, last: performance.now(), raf: 0, near: null, dlg: false };
    const resize = () => { const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    S.resize = resize; addEventListener("resize", resize); resize();
    // look round: drag with the mouse (or a finger)
    let drag = null;
    cv.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
    // touch screens: a thumb stick bottom-left to walk (push it all the way to jog); drag anywhere else to look round
    try { if (matchMedia("(pointer: coarse)").matches) { const j = document.createElement("div"); j.className = "hq-joy"; j.innerHTML = "<i></i>"; document.getElementById("hqw").appendChild(j); const knob = j.firstChild; let id = null, c0 = null;
      j.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; j.setPointerCapture(id); const r = j.getBoundingClientRect(); c0 = [r.left + r.width / 2, r.top + r.height / 2]; });
      j.addEventListener("pointermove", e => { if (e.pointerId !== id || !S) return; let dx = (e.clientX - c0[0]) / 50, dy = (e.clientY - c0[1]) / 50; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } S.joy = { x: dx, y: dy, m: Math.min(1, m) }; knob.style.transform = `translate(${dx * 40}px,${dy * 40}px)`; });
      const up = e => { if (e.pointerId !== id) return; id = null; if (S) S.joy = null; knob.style.transform = ""; }; j.addEventListener("pointerup", up); j.addEventListener("pointercancel", up); } } catch (e) { }
    cv.addEventListener("pointermove", e => { if (!drag || !S) return; S.camYaw -= (e.clientX - drag.x) * .006; S.camPitch = U.clamp(S.camPitch + (e.clientY - drag.y) * .004, .05, .9); drag = { x: e.clientX, y: e.clientY }; });
    cv.addEventListener("pointerup", () => { drag = null; });
    S.kd = e => { if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return; if (e.code === "Escape") { e.preventDefault(); if (S.dlg) HQ.dialog(null); else HQ.close(); return; } if (e.code === "KeyE" || e.code === "Enter") { if (S.near && !S.dlg) { e.preventDefault(); act(S.near.id); } return; } const k = KEYMAP[e.code]; if (k) { keys[k] = true; if (!S.dlg) e.preventDefault(); } };
    S.ku = e => { const k = KEYMAP[e.code]; if (k) keys[k] = false; };
    addEventListener("keydown", S.kd); addEventListener("keyup", S.ku);
    const loop = now => { if (!S) return; const dt = Math.min(.05, (now - S.last) / 1000); S.last = now; step(dt, now); renderer.render(scene, camera); S.raf = requestAnimationFrame(loop); };
    S.raf = requestAnimationFrame(loop);
  };
  function act(id) { const o = S && S.o; if (!o) return; if (o.onAct) o.onAct(id); }
  HQ.act = act;
  function collide(x, z) {
    const r = .32;
    for (const [x0, x1, z0, z1] of S.W.rects) {
      const cx = U.clamp(x, x0, x1), cz = U.clamp(z, z0, z1), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d < r) { if (d > 1e-4) { x = cx + dx / d * r; z = cz + dz / d * r; } else { const p = [x - x0, x1 - x, z - z0, z1 - z], m = Math.min(...p); if (m === p[0]) x = x0 - r; else if (m === p[1]) x = x1 + r; else if (m === p[2]) z = z0 - r; else z = z1 + r; } }
    }
    return [x, z];
  }
  function step(dt, now) {
    const s = S, free = !s.dlg;
    // walk: relative to where the camera looks; the arrow keys left/right also turn the camera when nothing else is held
    const J = free && s.joy && s.joy.m > .15 ? s.joy : null;
    const fw = J ? -J.y : free ? (keys.f ? 1 : 0) - (keys.b ? 1 : 0) : 0, sd = J ? J.x : free ? (keys.r ? 1 : 0) - (keys.l ? 1 : 0) : 0;
    let mx = 0, mz = 0;
    if (fw || sd) { const fx = Math.sin(s.camYaw), fz = Math.cos(s.camYaw), rx = -fz, rz = fx; mx = fx * fw - rx * sd; mz = fz * fw - rz * sd; const L = Math.hypot(mx, mz); mx /= L; mz /= L; }
    const want = (fw || sd) ? (keys.run || (J && J.m > .92) ? 4.6 : J ? 2.1 * Math.max(.4, J.m) : 2.1) : 0; s.v += (want - s.v) * Math.min(1, dt * 8);
    if (fw || sd) { const ty = Math.atan2(mx, mz); let d = ty - s.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; s.yaw += d * Math.min(1, dt * 10); s.mdx = mx; s.mdz = mz; }
    if (s.v > .02) { const [nx, nz] = collide(s.x + (s.mdx || 0) * s.v * dt, s.z + (s.mdz || 0) * s.v * dt); s.x = nx; s.z = nz; }
    // the camera drifts round behind you as you walk forward
    if (fw > 0 && !sd) { let d = s.yaw - s.camYaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; s.camYaw += d * Math.min(1, dt * 1.2); }
    s.me.root.position.set(s.x, 0, s.z); s.me.root.rotation.y = s.yaw;
    s.me.pose(s.v / 2.1 > 1.3 ? 1 + (s.v - 2.1) / 2.5 : s.v / 2.1, dt);
    // camera: behind and above, pulled in if a wall's in the way
    const dist = 3.1, cy = 1.15 + Math.sin(s.camPitch) * dist * 1.05, back = Math.cos(s.camPitch) * dist, sh = .42; // (over the right shoulder)
    let px = s.x - Math.sin(s.camYaw) * back - Math.cos(s.camYaw) * sh, pz = s.z - Math.cos(s.camYaw) * back + Math.sin(s.camYaw) * sh;
    for (let k = 1; k <= 8; k++) { const t = k / 8, qx = s.x + (px - s.x) * t, qz = s.z + (pz - s.z) * t; if (s.W.rects.some(([x0, x1, z0, z1]) => qx > x0 - .15 && qx < x1 + .15 && qz > z0 - .15 && qz < z1 + .15)) { px = s.x + (px - s.x) * (t - .14); pz = s.z + (pz - s.z) * (t - .14); break; } }
    s.camera.position.set(px, Math.min(3.6, cy), pz); s.camera.lookAt(s.x - Math.cos(s.camYaw) * sh * .8, 1.45, s.z + Math.sin(s.camYaw) * sh * .8);
    s.W.spin.forEach(o => o.rotation.y += dt * .25);
    s.W.npcs.forEach(n => { if (n.walk) { const w = n.walk, tgt = n.to || (n.to = w.b), dx = tgt[0] - n.m.root.position.x, dz = tgt[1] - n.m.root.position.z, d = Math.hypot(dx, dz); if (d < .3) { n.to = tgt === w.a ? w.b : w.a; n.pause = 2 + Math.random() * 3; } if (n.pause > 0) { n.pause -= dt; n.m.pose(0, dt); } else { n.m.root.position.x += dx / d * 1.3 * dt; n.m.root.position.z += dz / d * 1.3 * dt; n.m.root.rotation.y = Math.atan2(dx, dz); n.m.pose(.62, dt); } } else n.m.pose(0, dt); });
    // the nearest thing you can use
    let near = null, nd = 1e9; s.W.spots.forEach(p => { const d = Math.hypot(p.x - s.x, p.z - s.z); if (d < p.r && d < nd) { nd = d; near = p; } });
    if (near !== s.near) { s.near = near; const el = document.getElementById("hqP"); if (el) { el.hidden = !near || s.dlg; if (near) el.innerHTML = `<button data-a="hq:use"><kbd>E</kbd> ${esc(near.label)}</button>`; } }
  }
  // a panel in the middle of the screen (meetings and so on); null closes it
  HQ.dialog = html => { if (!S) return; const el = document.getElementById("hqD"), p = document.getElementById("hqP"); S.dlg = !!html; if (el) { el.hidden = !html; el.innerHTML = html || ""; } if (p) p.hidden = !!html || !S.near; Object.keys(keys).forEach(k => keys[k] = false); };
  HQ.close = (quiet) => {
    if (!S) return; cancelAnimationFrame(S.raf); removeEventListener("keydown", S.kd); removeEventListener("keyup", S.ku); removeEventListener("resize", S.resize);
    try { S.renderer.dispose(); } catch (e) { } const o = S.o; S = null; Object.keys(keys).forEach(k => keys[k] = false);
    if (!quiet) { GP.close(); if (o.onClose) o.onClose(); }
  };
  HQ.isOpen = () => !!S; HQ._s = () => S;
  GP.on("hq:use", () => { if (S && S.near) act(S.near.id); });
  GP.on("hq:leave", () => HQ.close());
  GP.on("hq:dclose", () => HQ.dialog(null));
  // how you look: skin, hair, eyes, jeans (kept in your settings, used everywhere you walk about)
  const LOOKS = { skin: ["#ffdbac", "#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#5c3a21"], hair: ["#14110f", "#2b1d14", "#6b4e2e", "#b9975b", "#e6cf9a", "#a33b1d", "#8a8f96"], eyes: ["#3b2a1e", "#2f6b9a", "#4f7a3a", "#7a6a3b"], jeans: ["#27364f", "#1c1f24", "#4b5a73", "#c9b79c", "#f2f2f2"] };
  const lookHtml = () => { const L = Object.assign({ skin: "#e0ac69", hair: "#2b1d14", jeans: "#27364f", eyes: "#3b2a1e" }, GP.settings().look || {});
    return `<h3>Your look</h3>${Object.entries({ skin: "Skin", hair: "Hair", eyes: "Eyes", jeans: "Trousers" }).map(([k, n]) => `<div class="set-row" style="margin:8px 0"><div class="grow"><b>${n}</b></div><div class="row" style="gap:6px">${LOOKS[k].map(c => `<button data-a="hq:lookset" data-k="${k}" data-c="${c}" title="${c}" style="width:26px;height:26px;border-radius:50%;background:${c};border:2px solid ${L[k] === c ? "#fff" : "rgba(255,255,255,.15)"};cursor:pointer"></button>`).join("")}</div></div>`).join("")}
      <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn pri" data-a="hq:dclose">Done</button></div>`; };
  GP.on("hq:look", () => HQ.dialog(lookHtml()));
  GP.on("hq:lookset", el => { const st = GP.settings(); st.look = Object.assign({}, st.look || {}, { [el.dataset.k]: el.dataset.c }); try { GP.saveSettings(); } catch (e) { }
    if (!S) return; const o = S.o, pos = [S.x, S.z, S.yaw, S.camYaw]; const old = S.me; const L = Object.assign({ skin: "#e0ac69", hair: "#2b1d14", jeans: "#27364f", eyes: "#3b2a1e" }, st.look);
    const nm = person(o.me.shirt || o.team.col, L.jeans, L.skin, L.hair, { badge: o.team.acc, eyes: L.eyes }); S.scene.remove(old.root); S.scene.add(nm.root); S.me = nm; nm.root.position.set(pos[0], 0, pos[1]); nm.root.rotation.y = pos[2];
    HQ.dialog(lookHtml()); });
})();
