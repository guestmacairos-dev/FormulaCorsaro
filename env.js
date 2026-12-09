// Formula Corsaro: the world around each real circuit (Ultra graphics).
// The layouts come from surveyed coordinates; the surroundings are generated from a short profile of what each place
// is really like: street circuit or permanent track, city, sea or lake, desert, forest, mountains, night race,
// and a few famous landmarks built from simple shapes (no photos, logos or real-world models are used).
(function () {
  "use strict";
  // street: walls right at the track edge. city: buildings {h: [min, max] m, dens}. water: "in" (a lake or harbour inside
  // the circuit) or "side" (sea/river beside the longest straight). ground: grass | dry | desert | sand.
  // hills: none | low | mid | high | alps | steep | rio | dunes. trees and palms: how many. night: raced at night.
  const ENV = {
    "monaco": { street: 1, city: { h: [14, 48], dens: 1.5 }, water: "side", hills: "steep", trees: .25, palms: .3, yachts: 1 },
    "marina-bay": { street: 1, night: 1, city: { h: [30, 200], dens: 1.1 }, water: "side", trees: .3, palms: .8, flyer: 1, mbs: 1, hills: "none" },
    "baku": { street: 1, city: { h: [14, 55], dens: 1.3 }, water: "side", trees: .1, palms: .2, flames: 1, hills: "low", ground: "dry", yachts: 1 },
    "las-vegas": { street: 1, night: 1, city: { h: [40, 190], dens: .9 }, ground: "desert", hills: "high", trees: .05, palms: .5, sphere: 1 },
    "jeddah": { street: 1, night: 1, city: { h: [8, 40], dens: .5 }, water: "side", ground: "desert", palms: .7, trees: 0, hills: "none" },
    "madring": { street: 1, city: { h: [14, 45], dens: .9 }, trees: .35, ground: "dry", hills: "low" },
    "melbourne": { water: "in", skyline: 1, trees: 1.1, palms: .2, hills: "none" },
    "miami": { palms: 1.1, trees: .25, stadium: 1, hills: "none", ground: "grass" },
    "montreal": { water: "side", skyline: 1, trees: 1, hills: "low" },
    "yas-marina": { night: 1, ground: "desert", water: "side", palms: .7, trees: 0, yas: 1, hills: "dunes", yachts: 1 },
    "bahrain": { night: 1, ground: "desert", trees: 0, palms: .35, hills: "dunes" },
    "lusail": { night: 1, ground: "desert", trees: 0, palms: .3, hills: "dunes" },
    "sepang": { palms: 1.2, trees: 1, hills: "low", tropical: 1 },
    "spa-francorchamps": { trees: 1.8, hills: "high" },
    "nurburgring": { trees: 1.5, hills: "mid" },
    "hockenheimring": { trees: 1.9, hills: "none" },
    "monza": { trees: 1.7, hills: "none" },
    "imola": { trees: 1.2, hills: "mid" },
    "mugello": { trees: 1.1, hills: "high", ground: "dry" },
    "spielberg": { trees: .9, hills: "alps" },
    "suzuka": { trees: 1.3, hills: "mid", wheel: 1 },
    "silverstone": { trees: .55, hills: "none" },
    "zandvoort": { ground: "sand", hills: "dunes", water: "side", trees: .3 },
    "austin": { ground: "dry", trees: .45, cota: 1, hills: "low" },
    "mexico-city": { ground: "dry", trees: .5, stadium: 1, skyline: 1, hills: "high" },
    "interlagos": { city: { h: [6, 28], dens: .7, far: 1 }, hills: "mid", trees: .5 },
    "jacarepagua": { hills: "rio", palms: .8, trees: .5, water: "side" },
    "hungaroring": { hills: "mid", ground: "dry", trees: .7 },
    "catalunya": { hills: "mid", ground: "dry", trees: .55 },
    "shanghai": { skyline: 1, trees: .45, hills: "none" },
    "paul-ricard": { stripes: 1, ground: "dry", trees: .7, hills: "low" },
    "kyalami": { ground: "dry", trees: .45, hills: "low" },
    "indianapolis": { oval: 1, trees: .35, hills: "none" },
    "istanbul": { ground: "dry", hills: "mid", trees: .3 },
    "portimao": { ground: "dry", hills: "mid", trees: .4 },
    "estoril": { hills: "mid", ground: "dry", trees: .55 },
    "watkins-glen": { trees: 1.8, hills: "mid" },
    "magny-cours": { trees: .9, hills: "low" },
    "buenos-aires": { trees: .6, ground: "dry", skyline: 1, hills: "none" },
    "qiddiya": { ground: "desert", hills: "steep", trees: 0, palms: .4, coaster: 1, city: { h: [10, 60], dens: .25, far: 1 } },
    "bugesera": { ground: "dry", hills: "mid", trees: .8, water: "side", tropical: 1 },
    "sirius": { water: "side", hills: "alps", palms: .3, trees: .4, city: { h: [10, 40], dens: .4 } }
  };
  const get = id => Object.assign({ trees: .8, palms: 0, hills: "mid", ground: "grass" }, ENV[id] || {});
  // world helpers
  const near = (tr, x, z, r, step) => { for (let k = 0; k < tr.n; k += step || 3) { const p = tr.pts[k]; if (Math.abs(p[0] - x) < r && Math.abs(p[1] - z) < r && Math.hypot(p[0] - x, p[1] - z) < r) return true; } return false; };
  const dist = (tr, x, z) => { let b = 1e9; for (let k = 0; k < tr.n; k += 2) { const p = tr.pts[k]; b = Math.min(b, Math.hypot(p[0] - x, p[1] - z)); } return b; };
  const centroid = tr => { let x = 0, z = 0; tr.pts.forEach(p => { x += p[0]; z += p[1]; }); return [x / tr.n, z / tr.n]; };
  // a spot some way off the track for a landmark: dMin–dMax metres from the nearest bit of track
  function spot(tr, dMin, dMax, rnd, avoid) {
    const [x0, z0, x1, z1] = tr.box;
    for (let t = 0; t < 400; t++) {
      const x = x0 - dMax + rnd() * (x1 - x0 + 2 * dMax), z = z0 - dMax + rnd() * (z1 - z0 + 2 * dMax), d = dist(tr, x, z);
      if (d > dMin && d < dMax && !(avoid || []).some(a => Math.hypot(a[0] - x, a[1] - z) < a[2])) return [x, z];
    }
    return [x1 + dMin + 20, (z0 + z1) / 2];
  }
  function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
  const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };

  // buildings: boxes with windows drawn in the shader from their world position, lit at night
  function cityMat(night) {
    const m = new THREE.MeshStandardMaterial({ roughness: .55, metalness: .15 }), u = { uNight: { value: night ? 1 : 0 } };
    m.onBeforeCompile = sh => {
      sh.uniforms.uNight = u.uNight;
      sh.vertexShader = "varying vec3 vWp; varying vec3 vWn;\n" + sh.vertexShader.replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvec4 wp4 = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vWp = wp4.xyz; vWn = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);");
      sh.fragmentShader = "varying vec3 vWp; varying vec3 vWn; uniform float uNight;\nfloat hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n" + sh.fragmentShader
        .replace("vec4 diffuseColor = vec4( diffuse, opacity );", `vec4 diffuseColor = vec4( diffuse, opacity );
          float wl = 0.;
          if (abs(vWn.y) < .5 && vWp.y > 3.) { float u = abs(vWn.x) > abs(vWn.z) ? vWp.z : vWp.x; vec2 cell = vec2(floor(u / 2.8), floor(vWp.y / 3.4));
            float win = step(.22, fract(u / 2.8)) * step(.78, 1. - fract(u / 2.8) + .56) * step(.3, fract(vWp.y / 3.4)) * step(fract(vWp.y / 3.4), .85);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07, .1, .14), win * .85); wl = win * step(.5, hh(cell + floor(vWp.xz * .01))); }
          if (vWn.y > .5) diffuseColor.rgb *= .55;`)
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1., .78, .45) * wl * uNight * 1.6;");
    };
    m.customProgramCacheKey = () => "city" + (night ? 1 : 0);
    return m;
  }
  function buildings(S, list, night) {
    if (!list.length) return;
    const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0);
    const im = new THREE.InstancedMesh(g, cityMat(night), list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
    const pal = night ? [0x5b6370, 0x6b7582, 0x3e4a5c, 0x7c8796, 0x2d3a4f] : [0xd9d2c3, 0xc9c3b6, 0xe8e4da, 0xa8b4c2, 0x8fa3b8, 0xbfae95, 0xd6c6a8];
    list.forEach((b, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.r); M.compose(new THREE.Vector3(b.x, 0, b.z), q, new THREE.Vector3(b.w, b.h, b.d)); im.setMatrixAt(i, M); im.setColorAt(i, col.setHex(b.c || pal[i % pal.length])); });
    im.castShadow = true; im.receiveShadow = true; S.add(im);
  }

  // ---- landmarks (simple shapes standing in for the real thing) ----
  const std = o => new THREE.MeshStandardMaterial(o);
  function ferrisWheel(S, x, z, r, rot, night) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; S.add(g);
    const steel = std({ color: 0xe8ecf0, metalness: .6, roughness: .35 }), hub = r + 12;
    [-3, 3].forEach(o => { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .6, 8, 80), steel); ring.position.set(0, hub, o); g.add(ring); });
    for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, sp = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, r, 5), steel); sp.position.set(Math.cos(a) * r / 2, hub + Math.sin(a) * r / 2, 0); sp.rotation.z = a - Math.PI / 2; g.add(sp);
      const cab = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 2.4, 4, 8), std({ color: 0xbfe3ff, transparent: true, opacity: .8, emissive: night ? 0x4cc9ff : 0, emissiveIntensity: .8 })); cab.rotation.z = Math.PI / 2; cab.position.set(Math.cos(a) * r, hub + Math.sin(a) * r, 0); g.add(cab); }
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sz]) => { const leg = new THREE.Mesh(new THREE.CylinderGeometry(.8, 1.2, hub / Math.cos(.28), 8), steel); leg.position.set(sx * hub * Math.tan(.28) / 2, hub / 2, sz * 5); leg.rotation.z = -sx * .28; g.add(leg); });
    return g;
  }
  function sphereVenue(S, x, z, night) { // a giant LED sphere
    const c = document.createElement("canvas"); c.width = 512; c.height = 256; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.SphereGeometry(58, 48, 32), std({ color: 0x111111, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: night ? 1.6 : .7, roughness: .4 })); m.position.set(x, 50, z); S.add(m);
    return { m, t, c, draw(tm) { const x2 = c.getContext("2d"), g2 = x2.createLinearGradient(0, 0, 512, 256); const h = (tm * 20) % 360; g2.addColorStop(0, `hsl(${h},90%,55%)`); g2.addColorStop(.5, `hsl(${(h + 120) % 360},90%,50%)`); g2.addColorStop(1, `hsl(${(h + 240) % 360},90%,55%)`); x2.fillStyle = g2; x2.fillRect(0, 0, 512, 256); x2.fillStyle = "rgba(255,255,255,.9)"; x2.beginPath(); x2.arc(256 + Math.sin(tm) * 30, 128, 46, 0, 7); x2.fill(); x2.fillStyle = "#1a2a6c"; x2.beginPath(); x2.arc(256 + Math.sin(tm) * 30, 128, 20, 0, 7); x2.fill(); t.needsUpdate = true; } };
  }
  function towersMBS(S, x, z, rot) { // three towers joined by a long sky deck
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; S.add(g); const m = std({ color: 0xc9d6e3, metalness: .5, roughness: .25 });
    [-34, 0, 34].forEach(o => { const t = new THREE.Mesh(new THREE.BoxGeometry(22, 195, 14), m); t.position.set(o, 97, 0); t.castShadow = true; g.add(t); });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(130, 6, 22), std({ color: 0xe8eef3, metalness: .3, roughness: .4 })); deck.position.set(8, 200, 0); g.add(deck);
  }
  function cotaTower(S, x, z) { // a slim tower inside a veil of red cables
    const g = new THREE.Group(); g.position.set(x, 0, z); S.add(g);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2, 77, 12), std({ color: 0xdde2e6 })); core.position.y = 38; g.add(core);
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(7, 6, 3, 20), std({ color: 0xeef0f2 })); plat.position.y = 70; g.add(plat);
    const red = std({ color: 0xc8102e, roughness: .5 });
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, top = new THREE.Vector3(Math.cos(a) * 6, 76, Math.sin(a) * 6), bot = new THREE.Vector3(Math.cos(a + 1.1) * 14, 0, Math.sin(a + 1.1) * 14), L = top.distanceTo(bot);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, L, 4), red); c.position.copy(top).add(bot).multiplyScalar(.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(bot).normalize()); g.add(c); }
  }
  function flameTowers(S, x, z, night) { // three flame-shaped glass towers on a hill
    const g = new THREE.Group(); g.position.set(x, 0, z); S.add(g);
    const hill = new THREE.Mesh(new THREE.SphereGeometry(120, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x8c8a6a, roughness: 1 })); hill.scale.y = .35; g.add(hill);
    const m = std({ color: 0x5f86a6, metalness: .6, roughness: .2, emissive: night ? 0xff6a1a : 0, emissiveIntensity: .7 });
    [[0, 0, 190], [-48, 30, 165], [44, 34, 160]].forEach(([dx, dz, h]) => { const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(22 * Math.sin(Math.PI * Math.min(1, t * 1.05 + .2)) * (1 - t * .9) + .5, t * h)); }
      const f = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), m); f.scale.z = .7; f.position.set(dx, 38, dz); f.castShadow = true; g.add(f); });
  }
  function canopy(S, tr, f, night) { // a glowing grid-shell canopy over the track
    const at = GP.Track.at, p = at(tr, f), g = new THREE.Group(); g.position.set(p.x, 0, p.y); g.rotation.y = -p.ang; S.add(g);
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 140, 40, 12, true, -Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: 0xdfe8ef, metalness: .5, roughness: .3, wireframe: true, emissive: night ? 0x7a3cff : 0, emissiveIntensity: 1.4 }));
    shell.rotation.z = Math.PI / 2; shell.scale.set(1, 1, .7); shell.position.y = 8; g.add(shell); return shell;
  }
  function stadium(S, x, z, rot) { // a stadium bowl
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; S.add(g);
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(120, 95, 34, 48, 1, true), std({ color: 0xd8dce2, side: THREE.DoubleSide, roughness: .7 })); outer.scale.z = .75; outer.position.y = 17; g.add(outer);
    const roof = new THREE.Mesh(new THREE.TorusGeometry(110, 6, 6, 48), std({ color: 0xf2f4f6 })); roof.rotation.x = Math.PI / 2; roof.scale.y = .75; roof.position.y = 36; g.add(roof);
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(105, 68), std({ color: 0x2f8a3a })); pitch.rotation.x = -Math.PI / 2; pitch.position.y = .1; g.add(pitch);
  }
  function yachts(S, area, n, rnd) {
    const hullG = new THREE.CylinderGeometry(1, .6, 1, 8, 1); hullG.rotateZ(Math.PI / 2); hullG.scale(1, .6, .5);
    const im = new THREE.InstancedMesh(hullG, std({ color: 0xf6f7f8, roughness: .3 }), n), cab = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std({ color: 0x1f2937, roughness: .2, metalness: .5 }), n), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    let k = 0;
    for (let t = 0; t < n * 6 && k < n; t++) { const p = area(rnd); if (!p) continue; const L = 14 + rnd() * 40; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6);
      M.compose(new THREE.Vector3(p[0], .9, p[1]), q, new THREE.Vector3(L, L * .25, L * .3)); im.setMatrixAt(k, M); M.compose(new THREE.Vector3(p[0], 1.6 + L * .05, p[1]), q, new THREE.Vector3(L * .4, L * .1, L * .18)); cab.setMatrixAt(k, M); k++; }
    im.count = cab.count = k; S.add(im, cab);
  }

  // ---- water ----
  function waterMat(RR) {
    const n = RR.asphalt().normal.clone(); n.needsUpdate = true; n.repeat.set(60, 60);
    return new THREE.MeshPhysicalMaterial({ color: 0x1a4a66, roughness: .06, metalness: .05, normalMap: n, normalScale: new THREE.Vector2(.35, .35), envMapIntensity: 1.2, clearcoat: .6 });
  }
  // the circuit's infield, shrunk until it keeps 40 m clear of the track: a lake or a harbour
  function infieldWater(S, tr, RR) {
    const [cx, cz] = centroid(tr), pts = tr.pts.filter((_, i) => i % 4 === 0);
    for (let k = .85; k > .2; k -= .05) {
      const poly = pts.map(p => [cx + (p[0] - cx) * k, cz + (p[1] - cz) * k]);
      if (poly.every(p => dist(tr, p[0], p[1]) > 40)) {
        const sh = new THREE.Shape(poly.map(p => new THREE.Vector2(p[0], -p[1])));
        const m = new THREE.Mesh(new THREE.ShapeGeometry(sh, 4), waterMat(RR)); m.rotation.x = -Math.PI / 2; m.position.y = .05; m.receiveShadow = true; S.add(m);
        return { poly, m };
      }
    }
    return null;
  }
  // the sea or a river along the longest straight, on its outer side
  function sideWater(S, tr, RR, prof, vmax) {
    let best = [0, 0], run = 0, st = 0;
    for (let i = 0; i < tr.n * 2; i++) { const k = i % tr.n; if (prof.vl[k] >= vmax * .99) { if (!run) st = i; run++; if (run > best[1]) best = [st, run]; } else run = 0; }
    const mid = (best[0] + Math.floor(best[1] / 2)) % tr.n, a = tr.pts[(mid - 3 + tr.n) % tr.n], b = tr.pts[(mid + 3) % tr.n], [cx, cz] = centroid(tr);
    let nx = -(b[1] - a[1]), nz = b[0] - a[0]; const L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L;
    const p = tr.pts[mid]; if ((p[0] - cx) * nx + (p[1] - cz) * nz < 0) { nx = -nx; nz = -nz; }
    let edge = -1e9; tr.pts.forEach(q => { edge = Math.max(edge, (q[0] - p[0]) * nx + (q[1] - p[1]) * nz); });
    edge += 45; const W = 6000, m = new THREE.Mesh(new THREE.PlaneGeometry(W, W), waterMat(RR)); m.rotation.x = -Math.PI / 2;
    m.position.set(p[0] + nx * (edge + W / 2), .05, p[1] + nz * (edge + W / 2)); m.rotation.z = Math.atan2(-nz, nx); S.add(m);
    return { p, nx, nz, edge, m };
  }

  // ---- trees ----
  function palms(S, spots) {
    if (!spots.length) return;
    const trunk = new THREE.CylinderGeometry(.18, .32, 9, 6); trunk.translate(0, 4.5, 0);
    const fronds = []; for (let i = 0; i < 7; i++) { const f = new THREE.ConeGeometry(.6, 4.2, 4, 1); f.translate(0, 2.1, 0); f.rotateZ(-1.25); f.rotateY(i / 7 * Math.PI * 2); f.translate(0, 9, 0); fronds.push(f); }
    const crown = window.THREEX.mergeGeometries(fronds.map(g => g.toNonIndexed()));
    const t = new THREE.InstancedMesh(trunk, std({ color: 0x7a6248, roughness: 1 }), spots.length), c = new THREE.InstancedMesh(crown, std({ color: 0x3f6f2a, roughness: .9 }), spots.length), M = new THREE.Matrix4();
    spots.forEach(([x, z, s], i) => { M.makeRotationY(s * 9); M.scale(new THREE.Vector3(s, s, s)); M.setPosition(x, 0, z); t.setMatrixAt(i, M); c.setMatrixAt(i, M); });
    t.castShadow = c.castShadow = true; S.add(t, c);
  }

  // ---- night lighting: tall light towers along the track ----
  function lightTowers(S, tr, wallOff) {
    // a tower every 40 m, both sides in turn, each with a bank of lamps and a soft glow round it (like the floodlit
    // street races, where the track is lit almost as evenly as daytime)
    const n = Math.floor(tr.len / 40), pole = new THREE.CylinderGeometry(.25, .38, 24, 6); pole.translate(0, 12, 0);
    const head = new THREE.BoxGeometry(4.2, 1.6, .7); head.translate(0, 24, 0);
    const glow = new THREE.SphereGeometry(3.4, 12, 8); glow.translate(0, 24, .6);
    const P = new THREE.InstancedMesh(pole, std({ color: 0x6b7280, metalness: .6, roughness: .4 }), n), H = new THREE.InstancedMesh(head, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4dc, emissiveIntensity: 6 }), n);
    const Gl = new THREE.InstancedMesh(glow, new THREE.MeshBasicMaterial({ color: 0xffe6b8, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false }), n), M = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { const p = GP.Track.at(tr, i / n), sd = i % 2 ? 1 : -1, o = sd * (7.5 + wallOff + 2.5); M.makeRotationY(-p.ang + (sd > 0 ? Math.PI : 0)); M.setPosition(p.x - Math.sin(p.ang) * o, 0, p.y + Math.cos(p.ang) * o); P.setMatrixAt(i, M); H.setMatrixAt(i, M); Gl.setMatrixAt(i, M); }
    S.add(P, H, Gl);
  }

  // ---------- build ----------
  // ctx: { G, tr, scene, RR, HW, wallOff, night, grassM, gravelOn }
  function build(ctx) {
    const { G, tr, scene: S, RR, HW, wallOff, night } = ctx, E = get(tr.id), rnd = rng(hash(tr.id)), out = { tick: [] };
    const [x0, z0, x1, z1] = tr.box, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, RAD = Math.max(x1 - x0, z1 - z0) / 2 + 700;
    // ground colour
    // street circuits in a city sit on pavement and plazas, not fields
    if (E.street && E.city && ctx.grassM) { const cc = RR.concrete(); ctx.grassM.map = cc.map.clone(); ctx.grassM.map.needsUpdate = true; ctx.grassM.map.wrapS = ctx.grassM.map.wrapT = THREE.RepeatWrapping; ctx.grassM.map.repeat.set(400, 400); ctx.grassM.normalMap = null; ctx.grassM.color.setHex(night ? 0x8a8f98 : 0xb9b6ae); }
    const tint = { grass: 0xffffff, dry: 0xd9cf8e, desert: 0xe6c48e, sand: 0xe9d6a4 }[E.ground] || 0xffffff;
    if (ctx.grassM && tint !== 0xffffff && !(E.street && E.city)) { ctx.grassM.color.setHex(G.wet ? new THREE.Color(tint).multiplyScalar(.85).getHex() : tint); if (E.ground === "desert" || E.ground === "sand") { // sand, not tinted grass
        const cc = RR.concrete(); ctx.grassM.map = cc.map.clone(); ctx.grassM.map.needsUpdate = true; ctx.grassM.map.wrapS = ctx.grassM.map.wrapT = THREE.RepeatWrapping; ctx.grassM.map.repeat.set(260, 260); ctx.grassM.normalMap = null; ctx.grassM.color.setHex(G.wet ? 0xc49a68 : 0xffc78a); } }
    // water
    let lake = null, sea = null;
    if (E.water === "in") lake = infieldWater(S, tr, RR);
    if (E.water === "side") sea = sideWater(S, tr, RR, G.profV || G.prof, G.m.vmax);
    const wet = (x, z) => (sea && (x - sea.p[0]) * sea.nx + (z - sea.p[1]) * sea.nz > sea.edge - 5) || (lake && inPoly(lake.poly, x, z));
    if (E.yachts && (lake || sea)) yachts(S, r => { for (let t = 0; t < 20; t++) { let x, z; if (lake) { const p = lake.poly[Math.floor(r() * lake.poly.length)], [qx, qz] = centroid(tr); x = qx + (p[0] - qx) * (.2 + r() * .7); z = qz + (p[1] - qz) * (.2 + r() * .7); } else { const s = (r() - .5) * 900; x = sea.p[0] - sea.nz * s + sea.nx * (sea.edge + 20 + r() * 160); z = sea.p[1] + sea.nx * s + sea.nz * (sea.edge + 20 + r() * 160); } if (wet(x, z) && dist(tr, x, z) > 30) return [x, z]; } return null; }, 60, rnd);
    // the city: buildings close behind the barriers on street circuits, or a band further out
    const blds = [];
    if (E.city) {
      const C = E.city, nB = Math.round(tr.len / 7 * C.dens), band0 = C.far ? 120 : wallOff + 10, band1 = C.far ? 420 : wallOff + 140;
      for (let t = 0; t < nB * 4 && blds.length < nB; t++) {
        const i = Math.floor(rnd() * tr.n), p = GP.Track.at(tr, tr.cum[i] / tr.len), sd = rnd() < .5 ? -1 : 1, o = sd * (HW + band0 + Math.pow(rnd(), 1.6) * (band1 - band0));
        const x = p.x - Math.sin(p.ang) * o, z = p.y + Math.cos(p.ang) * o, w = 14 + rnd() * 26, d = 12 + rnd() * 22, r0 = Math.hypot(w, d) / 2;
        if (wet(x, z) || near(tr, x, z, HW + wallOff + r0 + 4, 2) || blds.some(b => Math.abs(b.x - x) < (b.R + r0) && Math.abs(b.z - z) < (b.R + r0) && Math.hypot(b.x - x, b.z - z) < (b.R + r0) * .9)) continue;
        if (Math.abs(((tr.cum[i] - (tr.len - 380)) % tr.len + tr.len) % tr.len) < 760 && sd < 0) continue; // keep the pit building clear
        const h = C.h[0] + Math.pow(rnd(), 2.2) * (C.h[1] - C.h[0]);
        blds.push({ x, z, w, d, h, r: -p.ang + (rnd() - .5) * .2, R: r0 });
      }
    }
    // a distant skyline in one direction
    if (E.skyline) { const a = rnd() * Math.PI * 2, R0 = RAD * .75; for (let i = 0; i < 70; i++) { const aa = a + (rnd() - .5) * .5, rr = R0 + rnd() * 400, x = cx + Math.cos(aa) * rr, z = cz + Math.sin(aa) * rr; if (!wet(x, z)) blds.push({ x, z, w: 20 + rnd() * 30, d: 20 + rnd() * 30, h: 40 + Math.pow(rnd(), 1.5) * 220, r: rnd() * 3, R: 30 }); } }
    buildings(S, blds, night);
    // hills, mountains or dunes on the horizon
    const H = { none: [0, 0, 0], low: [16, 40, 90], mid: [22, 70, 200], high: [22, 150, 330], alps: [26, 380, 900], steep: [14, 200, 480], rio: [18, 260, 650], dunes: [30, 12, 40] }[E.hills] || [22, 70, 200];
    const hillC = E.ground === "desert" || E.ground === "sand" || E.hills === "dunes" ? 0xd8b98a : E.ground === "dry" ? 0xb7b48a : 0xb5c2a6;
    const hillM = new THREE.MeshStandardMaterial({ color: G.wet ? new THREE.Color(hillC).multiplyScalar(.85) : hillC, map: E.hills === "dunes" || E.ground === "desert" ? null : RR.forest(), roughness: 1 });
    // mountains: ridged, eroded shapes coloured by height and steepness (forest, then grass and rock, snow on the alps)
    const desertH = E.hills === "dunes" || E.ground === "desert" || E.ground === "sand", dryH = E.ground === "dry";
    const hillMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: desertH ? null : RR.forest(), roughness: 1, color: G.wet ? 0xbfc4c8 : 0xffffff });
    const cF = new THREE.Color(desertH ? 0xc9a476 : dryH ? 0x8d8a5a : 0x4f6a3a), cR = new THREE.Color(desertH ? 0xb08a5e : 0x8a8478), cS = new THREE.Color(0xf2f4f6), cG = new THREE.Color(desertH ? 0xd9b98a : dryH ? 0xa59f6a : 0x6f8a4a);
    for (let k = 0; k < H[0]; k++) {
      const a = k / H[0] * Math.PI * 2 + rnd() * .25, hgt = H[1] + rnd() * (H[2] - H[1]), sharp = E.hills === "alps" || E.hills === "rio" || E.hills === "steep";
      const g = new THREE.PlaneGeometry(2, 2, 72, 72); g.rotateX(-Math.PI / 2); const pa = g.attributes.position, cols = new Float32Array(pa.count * 3);
      const dirs = [...Array(6)].map((_, j) => { const t = rnd() * 6.28, f = 2.2 * Math.pow(1.9, j); return [Math.cos(t) * f, Math.sin(t) * f, rnd() * 6.28, .5 / Math.pow(1.85, j)]; });
      for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i), r = Math.hypot(x, z * 1.15), base = Math.max(0, 1 - r) ** (sharp ? 1.25 : 1.8) * (3 - 2 * Math.max(0, 1 - r));
        let n = 0; dirs.forEach(([kx, kz, ph, w], j) => { const v = Math.sin(x * kx + z * kz + ph); n += (j < 2 ? v : 1 - Math.abs(v) * 2) * w; }); // ridges in the finer octaves
        const y = Math.max(0, base * (1 + n * (sharp ? .55 : .35)) / 2) * (r < 1 ? 1 : 0); pa.setY(i, y); }
      g.computeVertexNormals(); const nr = g.attributes.normal;
      for (let i = 0; i < pa.count; i++) { const y = pa.getY(i), steep = 1 - nr.getY(i), cc = cF.clone().lerp(cG, Math.min(1, y * 1.4) * .5).lerp(cR, Math.min(1, Math.max(0, steep * 2.2 - .3) + (sharp ? Math.max(0, y - .55) * 1.4 : 0)));
        if (E.hills === "alps" && y > .62 + nr.getY(i) * .1) cc.lerp(cS, .9); cols.set([cc.r, cc.g, cc.b], i * 3); }
      g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      const wdt = (E.hills === "dunes" ? 90 : 260) + rnd() * (sharp ? 520 : 260); g.scale(wdt, hgt, wdt * (.7 + rnd() * .6)); g.rotateY(rnd() * 6.28);
      const dd = RAD * (E.hills === "dunes" ? .55 + rnd() * .3 : 1) + (sharp ? 400 : 0), x = cx + Math.cos(a) * dd, z = cz + Math.sin(a) * dd; if (wet(x, z) && E.hills !== "alps") continue;
      if (near(tr, x, z, wdt * .62 + HW + 30, 2)) continue; // never a dune or hill over the circuit
      const h = new THREE.Mesh(g, hillMat); h.position.set(x, -4, z); h.receiveShadow = false; S.add(h);
    }
    // trees and palms on dry land, off the track
    const treeSpots = [], palmSpots = [];
    const NT = Math.min(2600, Math.round(1150 * E.trees)), NP = Math.round(260 * (E.palms || 0));
    for (let t = 0; t < (NT + NP) * 6 && treeSpots.length + palmSpots.length < NT + NP; t++) {
      const i = Math.floor(rnd() * tr.n), p = tr.pts[i], q = tr.pts[(i + 1) % tr.n], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1;
      const off = (rnd() < .5 ? -1 : 1) * (HW + wallOff + 16 + Math.pow(rnd(), 1.4) * 230), x = p[0] - dy / L * off, z = p[1] + dx / L * off;
      if (wet(x, z) || near(tr, x, z, HW + wallOff + 16, 5) || blds.some(b => Math.abs(b.x - x) < b.R + 3 && Math.abs(b.z - z) < b.R + 3)) continue;
      if (palmSpots.length < NP && (treeSpots.length >= NT || rnd() < NP / (NT + NP))) palmSpots.push([x, z, .8 + rnd() * .5]); else if (treeSpots.length < NT) treeSpots.push([x, z]);
    }
    palms(S, palmSpots);
    out.trees = treeSpots;
    // landmarks
    const avoid = blds.map(b => [b.x, b.z, b.R + 30]);
    if (E.wheel || E.flyer) { const [x, z] = spot(tr, 90, 260, rnd, avoid); ferrisWheel(S, x, z, E.flyer ? 70 : 36, rnd() * 3, night); avoid.push([x, z, 120]); }
    if (E.mbs) { const [x, z] = spot(tr, 180, 380, rnd, avoid); towersMBS(S, x, z, rnd() * 3); avoid.push([x, z, 150]); }
    if (E.sphere) { const [x, z] = spot(tr, 110, 260, rnd, avoid), sp = sphereVenue(S, x, z, night); sp.draw(0); out.tick.push(t => { if (Math.floor(t * 6) !== sp.k) { sp.k = Math.floor(t * 6); sp.draw(t); } }); avoid.push([x, z, 120]); }
    if (E.cota) { const [x, z] = spot(tr, 40, 120, rnd, avoid); cotaTower(S, x, z); }
    if (E.flames) { const [x, z] = spot(tr, 300, 600, rnd, avoid); flameTowers(S, x, z, night); }
    if (E.yas) { const sh = canopy(S, tr, .93, night); if (night) out.tick.push(t => sh.material.emissive.setHSL((t * .05) % 1, .8, .5)); }
    if (E.blade) { // the "Blade": a sweeping concrete ramp that climbs high above the ground, lit along its edge
      const [x, z] = spot(tr, 150, 320, rnd, avoid), g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rnd() * 6.28; S.add(g); avoid.push([x, z, 140]);
      const pts = []; for (let i = 0; i <= 20; i++) { const t = i / 20; pts.push(new THREE.Vector3(t * 200 - 100, 4 + Math.sin(t * Math.PI * .9) * 70, Math.sin(t * Math.PI) * 30)); }
      const curve = new THREE.CatmullRomCurve3(pts), deck = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 9, 4, false), new THREE.MeshStandardMaterial({ color: 0xd9d4c8, roughness: .8, flatShading: true })); g.add(deck);
      const edge = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 1, 6, false), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: night ? 0x38bdf8 : 0x000000, emissiveIntensity: 2 })); edge.position.y = 7; g.add(edge);
      const colM = new THREE.MeshStandardMaterial({ color: 0xbcb6a8 }); for (let i = 2; i < 19; i += 2) { const q = curve.getPoint(i / 20), col = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3, q.y, 8), colM); col.position.set(q.x, q.y / 2, q.z); g.add(col); }
    }
    if (E.coaster) { // a rollercoaster loop beside the circuit
      const [x, z] = spot(tr, 220, 420, rnd, avoid), g = new THREE.Group(); g.position.set(x, 0, z); S.add(g); avoid.push([x, z, 170]); const red = new THREE.MeshStandardMaterial({ color: 0xd31b2d, metalness: .5, roughness: .35 });
      const pts = []; for (let i = 0; i <= 80; i++) { const t = i / 80 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(t) * 120 + Math.sin(t * 3) * 20, 18 + Math.max(0, Math.sin(t * 2)) * 55 + Math.sin(t * 5) * 8, Math.sin(t) * 70)); }
      const curve = new THREE.CatmullRomCurve3(pts, true); g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 300, .9, 6, true), red));
      for (let i = 0; i < 40; i++) { const q = curve.getPoint(i / 40), col = new THREE.Mesh(new THREE.CylinderGeometry(.5, .6, q.y, 6), new THREE.MeshStandardMaterial({ color: 0x9ca3af })); col.position.set(q.x, q.y / 2, q.z); g.add(col); }
    }
    if (E.stadium) { const [x, z] = spot(tr, 140, 320, rnd, avoid); stadium(S, x, z, rnd() * 3); }
    // night: light towers along the whole lap, a darker sky, lit windows
    if (night) lightTowers(S, tr, wallOff);
    return Object.assign(out, { env: E, water: { lake, sea } });
  }
  function inPoly(poly, x, z) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  GP.Env = { get, build, list: ENV };
})();
