// Formula Corsaro · "Ultra" graphics: physically based materials, real sky and sun, shadows,
// film-style tone mapping, bloom, anti-aliasing, a detailed F1 car and motion-captured footballers.
(() => {
  const R = GP.Real = {};
  const X = () => window.THREEX;
  R.on = () => !!(window.THREE && window.THREEX) && (GP.settings().gfx || "ultra") !== "classic";
  R.mode = () => (GP.settings().gfx || "ultra");

  // ---------- renderer + post-processing ----------
  R.renderer = (canvas, o = {}) => {
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }); } catch (e) { return null; }
    if (!renderer.capabilities.isWebGL2) { renderer.dispose(); return null; }
    const GS = GP.settings(), mob = (() => { try { return matchMedia("(pointer: coarse)").matches; } catch (e) { return false; } })(), pr = Math.min(mob ? 1 : R.mode() === "high" ? 1.25 : 1.6, window.devicePixelRatio || 1) * (GS.gfxScale || 1); // (phones and tablets: native pixels only, for speed)
    renderer.setPixelRatio(pr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = o.exposure || .8;
    renderer.shadowMap.enabled = GS.shadows !== false; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const { EffectComposer, RenderPass, UnrealBloomPass, OutputPass, SMAAPass, ShaderPass } = X();
    const composer = new EffectComposer(renderer);
    const rp = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera()); composer.addPass(rp);
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), o.bloom == null ? .25 : o.bloom, .5, o.threshold == null ? .9 : o.threshold); bloom.enabled = GS.bloom !== false; composer.addPass(bloom);
    // speed blur (radial, from the centre) and a soft vignette
    const fx = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uBlur: { value: 0 }, uVig: { value: o.vignette == null ? .35 : o.vignette }, uSat: { value: o.sat == null ? 1.06 : o.sat }, uCon: { value: o.con == null ? 1.07 : o.con }, uT: { value: 0 }, uCA: { value: GS.blur === false ? 0 : 1 }, uTone: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uBlur, uVig, uSat, uCon, uT, uCA, uTone; varying vec2 vUv;
        void main(){ vec2 d = vUv - vec2(.5, .55); vec4 c = vec4(0.); float tot = 0.;
          for (int i = 0; i < 8; i++) { float k = float(i) / 7.; float w = 1. - k * .5; c += texture2D(tDiffuse, vUv - d * uBlur * k * .12) * w; tot += w; }
          c /= tot; vec2 ca = (vUv - .5) * .0016 * uCA; c.r = mix(c.r, texture2D(tDiffuse, vUv + ca).r, .8); c.b = mix(c.b, texture2D(tDiffuse, vUv - ca).b, .8);
          float v = smoothstep(.95, .35, length(vUv - .5)); c.rgb *= mix(1., v, uVig);
          // colour grade (scene-linear, before tone mapping): a touch more saturation and contrast, like a broadcast feed
          float l = dot(c.rgb, vec3(.2126, .7152, .0722)); c.rgb = max(mix(vec3(l), c.rgb, uSat), 0.);
          c.rgb = pow(c.rgb / .18, vec3(uCon)) * .18; float gr = fract(sin(dot(vUv * 1000. + uT, vec2(12.9898, 78.233))) * 43758.5453) - .5; c.rgb *= 1. + gr * .035; float L2 = dot(c.rgb, vec3(.2126, .7152, .0722)); if (uTone > .5 && uTone < 1.5) c.rgb = vec3(L2) * 1.05; else if (uTone > 1.5 && uTone < 2.5) c.rgb = vec3(L2) * vec3(1.12, .98, .78); else if (uTone > 2.5) c.rgb = mix(c.rgb, c.rgb * vec3(.92, 1.0, 1.1), .6); gl_FragColor = c; }`
    });
    composer.addPass(fx);
    // ambient occlusion (Ultra): soft contact shadows where things meet the ground and each other
    let gtao = null; const wantAO = R.mode() === "ultra" && GS.ao !== false && o.ao !== false && X().GTAOPass;
    composer.addPass(new OutputPass());
    const smaa = new SMAAPass(256, 256); composer.addPass(smaa);
    let W0 = 0, H0 = 0;
    return {
      renderer, composer, bloom, fx, get gtao() { return gtao; },
      render(scene, cam, W, H) {
        if (W !== W0 || H !== H0) { W0 = W; H0 = H; renderer.setSize(W, H, false); composer.setSize(W, H); cam.aspect = W / H; cam.updateProjectionMatrix(); }
        if (wantAO && !gtao) { try { gtao = new (X().GTAOPass)(scene, cam, W, H); gtao.blendIntensity = .85; gtao.updateGtaoMaterial({ radius: .7, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12, distanceFallOff: .9 }); gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 }); composer.insertPass(gtao, 1); } catch (e) { gtao = null; } }
        if (gtao && !gtao._ov) { gtao._ov = 1; const base = gtao.overrideVisibility.bind(gtao); gtao.overrideVisibility = function () { base(); this.scene.traverse(o => { const m = o.material; if (m && !Array.isArray(m) && (m.alphaTest > 0 || m.transparent || m.side === THREE.BackSide)) o.visible = false; }); }; }
        if (gtao) { gtao.scene = scene; gtao.camera = cam; }
        fx.uniforms.uT.value = (fx.uniforms.uT.value + 1.7) % 1000;
        rp.scene = scene; rp.camera = cam; composer.render();
      },
      dispose() { try { composer.dispose && composer.dispose(); renderer.dispose(); } catch (e) {} }
    };
  };

  // ---------- sky, sun and reflections ----------
  // the physical sky model also lights the scene: it's baked into an environment map for reflections
  R.sky = (scene, rnd, o = {}) => {
    const sun = new THREE.Vector3();
    const phi = THREE.MathUtils.degToRad(90 - (o.elev == null ? 38 : o.elev)), theta = THREE.MathUtils.degToRad(o.azim == null ? 150 : o.azim);
    sun.setFromSphericalCoords(1, phi, theta);
    let skyObj;
    if (o.night) {
      const g = new THREE.SphereGeometry(o.radius || 2000, 32, 16), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: `varying vec3 vP; float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
          void main(){ float y = max(vP.y, 0.); vec3 c = mix(vec3(.05,.07,.13), vec3(.006,.01,.03), pow(y, .5)); vec3 q = floor(vP * 420.); float s = step(.9975, h(q)) * y; gl_FragColor = vec4(c + s * .8, 1.); }` });
      skyObj = new THREE.Mesh(g, m);
    } else {
      skyObj = new (X().Sky)(); skyObj.scale.setScalar(o.radius || 2000);
      const u = skyObj.material.uniforms;
      u.turbidity.value = o.wet ? 12 : 1.4; u.rayleigh.value = o.wet ? 3.5 : 3.2; u.mieCoefficient.value = o.wet ? .02 : .003; u.mieDirectionalG.value = .8;
      u.sunPosition.value.copy(sun);
      // the stock sky is far brighter than our sun light: scale it down so it reads blue and doesn't flood the scene
      u.uGain = { value: o.wet ? .62 : .62 };
      skyObj.material.fragmentShader = "uniform float uGain;\n" + skyObj.material.fragmentShader.replace("gl_FragColor = vec4( retColor, 1.0 );", "gl_FragColor = vec4( retColor * uGain, 1.0 );");
    }
    scene.add(skyObj);
    // a layer of fair-weather clouds on a dome
    let clouds = null;
    if (!o.night) {
      const ct = tex(cv(2048, 512, (c, w, h) => {
        // cumulus: puffy noise, lit white on top and greyer underneath, thinning towards the horizon
        const NW = 512, NH = 128, n = noiseField(NW, NH, [[64, .45], [32, .25], [16, .16], [8, .09], [4, .05]], 7), img = c.createImageData(w, h), thr = o.wet ? .3 : .6;
        const at = (x, y) => n[Math.min(NH - 1, Math.max(0, y)) * NW + ((x % NW) + NW) % NW];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const nx = x >> 2, ny = y >> 2, v = at(nx, ny), k = Math.min(1, Math.max(0, (v - thr) * (o.wet ? 2.2 : 3.2)));
          const below = Math.max(0, at(nx, ny - 3) - v), lit = 1 - Math.min(1, below * 6) * .45 - (1 - Math.min(1, k * 1.6)) * .1, fade = Math.min(1, (h - y) / (h * .12)) * Math.min(1, y / (h * .15) + .35);
          const i = (y * w + x) * 4, g = (o.wet ? 175 : 248) * lit; img.data[i] = g; img.data[i + 1] = g * 1.0; img.data[i + 2] = Math.min(255, g * 1.03 + 4); img.data[i + 3] = k * 255 * fade * (o.wet ? .95 : .92); }
        c.putImageData(img, 0, 0); }), [2, 1]);
      clouds = new THREE.Mesh(new THREE.SphereGeometry((o.radius || 2000) * .9, 48, 16, 0, Math.PI * 2, 0, Math.PI * .47), new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide }));
      scene.add(clouds);
    }
    // reflections: render the sky (plus a grey overcast tint when wet) into a pre-filtered environment
    const pm = new THREE.PMREMGenerator(rnd), es = new THREE.Scene();
    const clone = skyObj.clone(); es.add(clone);
    if (o.night) { const lamp = new THREE.Mesh(new THREE.SphereGeometry(300, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff3d6 })); lamp.position.set(0, 2600, 0); es.add(lamp); }
    if (o.wet) { const cl = new THREE.Mesh(new THREE.SphereGeometry(40, 16, 8), new THREE.MeshBasicMaterial({ color: 0x8a96a3, side: THREE.BackSide, transparent: true, opacity: .55 })); es.add(cl); }
    // the ground half of the reflections is dark grass and tarmac, not more bright sky (this is what kept everything washed out)
    if (!o.night) { const gr = new THREE.Mesh(new THREE.SphereGeometry(45, 24, 8, 0, Math.PI * 2, Math.PI * .52, Math.PI * .48), new THREE.MeshBasicMaterial({ color: o.wet ? 0x1d2126 : 0x262c22, side: THREE.BackSide })); es.add(gr); }
    const env = pm.fromScene(es, .04).texture; pm.dispose();
    scene.environment = env;
    if (o.wet && !o.night) { scene.background = new THREE.Color("#8d99a6"); skyObj.visible = false; }
    return { sun, skyObj, env, clouds };
  };
  R.lensFlare = () => { const L = X().Lensflare; if (!L) return null; const f = new L(), E = X().LensflareElement;
    const glow = tex(cv(256, 256, c => { const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, "rgba(255,250,235,1)"); g.addColorStop(.15, "rgba(255,240,210,.55)"); g.addColorStop(1, "rgba(255,220,180,0)"); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }), null, false);
    const ring = tex(cv(128, 128, c => { const g = c.createRadialGradient(64, 64, 30, 64, 64, 64); g.addColorStop(0, "rgba(120,180,255,0)"); g.addColorStop(.8, "rgba(160,200,255,.35)"); g.addColorStop(1, "rgba(160,200,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }), null, false);
    const dot = tex(cv(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,.5)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }), null, false);
    f.addElement(new E(glow, 220, 0, new THREE.Color(.9, .86, .78))); f.addElement(new E(dot, 40, .5, new THREE.Color(.35, .45, .6))); f.addElement(new E(ring, 90, .7, new THREE.Color(.35, .45, .6))); f.addElement(new E(dot, 60, .9, new THREE.Color(.5, .42, .3)));
    f.frustumCulled = false; return f; };
  R.sunLight = (scene, sun, o = {}) => {
    const l = new THREE.DirectionalLight(o.color || 0xfff4e5, o.intensity == null ? 2.6 : o.intensity);
    l.position.copy(sun).multiplyScalar(200); l.castShadow = true;
    const s = o.size || 40; Object.assign(l.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 600 });
    l.shadow.mapSize.set(o.map || 2048, o.map || 2048); l.shadow.bias = -.0004; l.shadow.normalBias = .02;
    scene.add(l, l.target);
    return l;
  };

  // ---------- procedural textures (no image files needed) ----------
  const cache = {};
  const cv = (w, h, paint) => { const c = document.createElement("canvas"); c.width = w; c.height = h; paint(c.getContext("2d"), w, h); return c; };
  function tex(c, rep, srgb) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); t.anisotropy = 8; if (srgb !== false) t.colorSpace = THREE.SRGBColorSpace; return t; }
  // value noise, several octaves
  function noiseField(w, h, scales, seed) {
    const out = new Float32Array(w * h); let s = seed || 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    scales.forEach(([sc, amp]) => {
      const gw = Math.ceil(w / sc) + 1, gh = Math.ceil(h / sc) + 1, g = new Float32Array(gw * gh).map(() => rnd());
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const fx = x / sc, fy = y / sc, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = g[(y0 % (gh - 1)) * gw + x0 % (gw - 1)], b = g[(y0 % (gh - 1)) * gw + (x0 + 1) % (gw - 1)], c = g[((y0 + 1) % (gh - 1)) * gw + x0 % (gw - 1)], d = g[((y0 + 1) % (gh - 1)) * gw + (x0 + 1) % (gw - 1)];
        out[y * w + x] += ((a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy) * amp;
      }
    });
    return out;
  }
  function normalFrom(hf, w, h, k) {
    return cv(w, h, (c) => { const im = c.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = (hf[y * w + (x + 1) % w] - hf[y * w + (x - 1 + w) % w]) * k, dy = (hf[((y + 1) % h) * w + x] - hf[((y - 1 + h) % h) * w + x]) * k;
        const L = Math.hypot(dx, dy, 1), i = (y * w + x) * 4; im.data[i] = (-dx / L * .5 + .5) * 255; im.data[i + 1] = (-dy / L * .5 + .5) * 255; im.data[i + 2] = (1 / L * .5 + .5) * 255; im.data[i + 3] = 255; }
      c.putImageData(im, 0, 0); });
  }
  function colorFrom(hf, w, h, ramp) {
    return cv(w, h, (c) => { const im = c.createImageData(w, h);
      for (let i = 0; i < w * h; i++) { const [r, g, b] = ramp(hf[i], i); im.data[i * 4] = r; im.data[i * 4 + 1] = g; im.data[i * 4 + 2] = b; im.data[i * 4 + 3] = 255; }
      c.putImageData(im, 0, 0); });
  }
  R.asphalt = () => cache.asphalt || (cache.asphalt = (() => {
    const w = 256, hf = noiseField(w, w, [[2, .55], [5, .3], [24, .25]], 7);
    const col = colorFrom(hf, w, w, (v, i) => { const sp = (i * 2654435761 % 997) / 997 < .03 ? 28 : 0; const g = 40 + v * 34 + sp; return [g, g + 1, g + 4]; });
    const rough = colorFrom(hf, w, w, v => { const g = 200 + v * 40; return [g, g, g]; });
    return { map: tex(col), normal: tex(normalFrom(hf, w, w, 2.2), null, false), rough: tex(rough, null, false) };
  })());
  R.grass = () => cache.grass || (cache.grass = (() => {
    const w = 512, hf = noiseField(w, w, [[1.2, .5], [3, .3], [12, .25], [64, .35]], 3);
    const col = colorFrom(hf, w, w, (v, i) => { const st = ((i * 2654435761) % 1009) / 1009; const dry = st > .985 ? 1 : 0; return [62 + v * 34 + dry * 40, 86 + v * 40 + dry * 20, 40 + v * 16]; });
    // blades: short strokes of lighter and darker green
    const ctx = col.getContext("2d"); let sd = 17; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 9000; i++) { const x = rnd() * w, y = rnd() * w, L = 3 + rnd() * 6, a = -1.57 + (rnd() - .5) * .9; ctx.strokeStyle = `hsla(${82 + rnd() * 26},${32 + rnd() * 22}%,${18 + rnd() * 22}%,.55)`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); ctx.stroke(); }
    return { map: tex(col), normal: tex(normalFrom(hf, w, w, 1.8), null, false) };
  })());
  R.gravel = () => cache.gravel || (cache.gravel = (() => {
    const w = 256, hf = noiseField(w, w, [[1.2, .7], [3, .3]], 11);
    return { map: tex(colorFrom(hf, w, w, (v, i) => { const p = ((i * 2654435761) % 997) / 997, k = p > .9 ? 30 : p < .1 ? -26 : 0; return [138 + v * 52 + k, 126 + v * 48 + k, 104 + v * 40 + k]; })), normal: tex(normalFrom(hf, w, w, 4), null, false) };
  })());
  R.concrete = () => cache.concrete || (cache.concrete = (() => {
    const w = 128, hf = noiseField(w, w, [[2, .4], [10, .4]], 5);
    return { map: tex(colorFrom(hf, w, w, v => [170 + v * 40, 170 + v * 40, 168 + v * 40])) };
  })());
  R.carbon = () => cache.carbon || (cache.carbon = tex(cv(64, 64, (c) => { for (let y = 0; y < 64; y += 8) for (let x = 0; x < 64; x += 8) { const a = ((x + y) / 8) % 2; const g = c.createLinearGradient(x, y, x + 8, y + 8); g.addColorStop(0, a ? "#222" : "#141414"); g.addColorStop(1, a ? "#161616" : "#262626"); c.fillStyle = g; c.fillRect(x, y, 8, 8); } }), [6, 6]));
  R.fence = () => cache.fence || (cache.fence = (() => { const t = tex(cv(64, 64, (c) => { c.strokeStyle = "rgba(200,205,210,.85)"; c.lineWidth = 2; for (let i = -64; i < 128; i += 12) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 64); c.stroke(); c.beginPath(); c.moveTo(i + 64, 0); c.lineTo(i, 64); c.stroke(); } })); return t; })());
  // ---------- realistic vegetation: trees made of leaf-cluster cards (how games draw foliage) ----------
  // a 2x2 atlas of leafy clusters with soft, broken edges; the crowns are built from many crossed cards that use it
  R.leafTex = () => cache.leaf || (cache.leaf = (() => {
    let s = 9; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const c = cv(1024, 1024, (x) => {
      for (let q = 0; q < 4; q++) { const ox = (q % 2) * 512 + 256, oy = Math.floor(q / 2) * 512 + 256;
        for (let i = 0; i < 5200; i++) { const a = rnd() * Math.PI * 2, r = Math.pow(rnd(), .5) * 235, px = ox + Math.cos(a) * r, py = oy + Math.sin(a) * r * .9, dark = r / 225;
          const L = 16 + rnd() * 26 - dark * 10 + (py - oy) * -.03, hue = 78 + rnd() * 36 + q * 4, sat = 34 + rnd() * 24;
          x.fillStyle = `hsl(${hue},${sat}%,${Math.max(6, L)}%)`; x.save(); x.translate(px, py); x.rotate(rnd() * 6.28); x.beginPath(); x.ellipse(0, 0, 6 + rnd() * 8, 3 + rnd() * 4, 0, 0, 7); x.fill(); x.restore(); }
        // a few twigs
        x.strokeStyle = "rgba(60,45,30,.6)"; x.lineWidth = 2; for (let i = 0; i < 14; i++) { const a = rnd() * 6.28; x.beginPath(); x.moveTo(ox, oy + 40); x.lineTo(ox + Math.cos(a) * 120, oy + Math.sin(a) * 100); x.stroke(); } }
    });
    const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; return t;
  })());
  // a fir tree's silhouette, for conifers (crossed cards)
  R.firTex = () => cache.fir || (cache.fir = (() => {
    let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const c = cv(512, 1024, (x) => { x.strokeStyle = "#3b2a1c"; x.lineWidth = 7; x.beginPath(); x.moveTo(256, 1024); x.lineTo(256, 40); x.stroke();
      for (let i = 0; i < 2200; i++) { const t = rnd(), y = 30 + t * 960, half = 18 + t * 230 * (.75 + .25 * Math.sin(t * 60)), dx = (rnd() * 2 - 1) * half, droop = Math.abs(dx) * .28;
        const L = 12 + rnd() * 16 - t * 4, hue = 110 + rnd() * 30; x.strokeStyle = `hsl(${hue},${30 + rnd() * 20}%,${L}%)`; x.lineWidth = 2 + rnd() * 2.5; x.beginPath(); x.moveTo(256 + dx * .2, y - 6); x.lineTo(256 + dx, y + droop); x.stroke(); } });
    const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  })());
  R.barkTex = () => cache.bark || (cache.bark = (() => { const w = 64, h = 256, hf = noiseField(w, h, [[1, .5], [3, .3], [12, .3]], 13); const c = colorFrom(hf, w, h, (v, i) => { const st = ((i % w) * 7 % 11) / 11 * .15; const g = 52 + (v + st) * 36; return [g * 1.12, g * .95, g * .78]; }); return tex(c, [2, 3]); })());
  // tree geometries (unit trees, about 10–16 m tall; instance scales vary them)
  R.trees = () => cache.trees || (cache.trees = (() => {
    let s = 21; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const card = (w, h, cx, cy, cz, ry, rx, atl, center) => { const g = new THREE.PlaneGeometry(w, h); g.rotateX(rx || 0); g.rotateY(ry); g.translate(cx, cy, cz);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (atl % 2) * .5 + uv.getX(i) * .5, Math.floor(atl / 2) * .5 + uv.getY(i) * .5);
      if (center) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i) - center[0], (p.getY(i) - center[1]) * 1.3, p.getZ(i) - center[2]).normalize(); n.setXYZ(i, v.x, v.y * .9 + .25, v.z); } }
      return g; };
    const M = l => X().mergeGeometries(l.map(g => g.index ? g.toNonIndexed() : g));
    // broadleaf: a full, rounded crown of ~22 cards around a trunk with a few limbs
    const bl = []; const C0 = [0, 7.2, 0];
    for (let i = 0; i < 22; i++) { const a = rnd() * 6.28, r = Math.pow(rnd(), .5) * 3.1, y = C0[1] + (rnd() - .4) * 4.2 * (1 - r / 5); bl.push(card(3.6 + rnd() * 1.8, 3.4 + rnd() * 1.6, Math.cos(a) * r, y, Math.sin(a) * r, rnd() * 3.14, (rnd() - .5) * .9, Math.floor(rnd() * 4), C0)); }
    const broadTrunk = (() => { const g = [new THREE.CylinderGeometry(.22, .42, 6.2, 8).translate(0, 3.1, 0)]; for (let k = 0; k < 4; k++) { const a = k * 1.6 + .4, L = 2.4; const b = new THREE.CylinderGeometry(.08, .16, L, 5); b.translate(0, L / 2, 0); b.rotateZ(.9); b.rotateY(a); b.translate(0, 4.6 + k * .4, 0); g.push(b); } return M(g); })();
    // conifer: three crossed cards with the fir texture, plus a fourth slightly smaller and lower for fullness
    const cf = []; [[0, 6.4, 15], [Math.PI / 3, 6.0, 14.6], [Math.PI * 2 / 3, 6.2, 14.8], [Math.PI / 6, 5.2, 11.5]].forEach(([ry, w, h], k) => { const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2 + (k === 3 ? 1.5 : .8), 0); g.rotateY(ry);
      const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), .35, p.getZ(i)).normalize(); n.setXYZ(i, v.x || .01, .5, v.z || .01); } cf.push(g); });
    const pineTrunk = new THREE.CylinderGeometry(.16, .3, 4, 7).translate(0, 2, 0);
    return { broadCrown: M(bl), broadTrunk, firCrown: M(cf), firTrunk: pineTrunk };
  })());
  // foliage material: leaf cards with alpha cut-outs, lit softly, swaying a touch in the wind
  R.foliageMat = (map, uT) => { const m = new THREE.MeshStandardMaterial({ map, alphaTest: .42, side: THREE.DoubleSide, roughness: .82, metalness: 0, envMapIntensity: .35 });
    m.onBeforeCompile = sh => { sh.uniforms.uT = uT; sh.vertexShader = "uniform float uT;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\n float ph = instanceMatrix[3].x * .07 + instanceMatrix[3].z * .05;\n#else\n float ph = 0.;\n#endif\n transformed.x += sin(uT * 1.3 + ph + position.y * .3) * .06 * max(0., position.y - 3.);\n transformed.z += cos(uT * 1.1 + ph) * .05 * max(0., position.y - 3.);"); };
    m.customProgramCacheKey = () => "foliage"; return m; };
  // people for the stands: a strip of 16 different fans, drawn once
  R.fans = () => cache.fans || (cache.fans = tex(cv(1024, 100, (c) => {
    // 16 different fans: shaded shirts in team colours, arms down, up or holding a phone, caps and hair, faces with a little shading
    const skins = ["#f1c7a5", "#c68b59", "#8d5524", "#e0ac69", "#ffdbac", "#b07a50"], shirts = ["#e10600", "#1e3a8a", "#f1f5f9", "#111827", "#f59e0b", "#0f766e", "#7c3aed", "#ea580c", "#dc2626", "#2563eb", "#64748b", "#16a34a"];
    const sh = (col, k) => { const q = new THREE.Color(col).multiplyScalar(k); return "#" + q.getHexString(); };
    for (let i = 0; i < 16; i++) { const x = i * 64 + 32, shirt = shirts[(i * 5) % shirts.length], skin = skins[(i * 7) % skins.length], pose = i % 4;
      // torso
      const g = c.createLinearGradient(x - 18, 0, x + 18, 0); g.addColorStop(0, sh(shirt, .62)); g.addColorStop(.45, shirt); g.addColorStop(1, sh(shirt, .55)); c.fillStyle = g;
      c.beginPath(); c.moveTo(x - 17, 100); c.lineTo(x - 16, 58); c.quadraticCurveTo(x - 15, 46, x - 6, 44); c.lineTo(x + 6, 44); c.quadraticCurveTo(x + 15, 46, x + 16, 58); c.lineTo(x + 17, 100); c.fill();
      // arms
      c.strokeStyle = sh(shirt, .8); c.lineCap = "round"; c.lineWidth = 7;
      if (pose === 0) { c.beginPath(); c.moveTo(x - 14, 52); c.lineTo(x - 22, 22); c.stroke(); c.beginPath(); c.moveTo(x + 14, 52); c.lineTo(x + 22, 22); c.stroke(); c.fillStyle = skin; [[-22, 19], [22, 19]].forEach(([dx, dy]) => { c.beginPath(); c.arc(x + dx, dy, 4, 0, 7); c.fill(); }); }
      else if (pose === 1) { c.beginPath(); c.moveTo(x + 14, 52); c.lineTo(x + 18, 34); c.lineTo(x + 8, 30); c.stroke(); c.fillStyle = "#0b0b0b"; c.fillRect(x + 3, 22, 7, 11); }
      else if (pose === 2) { c.beginPath(); c.moveTo(x - 14, 52); c.lineTo(x - 20, 80); c.stroke(); c.beginPath(); c.moveTo(x + 14, 52); c.lineTo(x + 20, 80); c.stroke(); }
      else { c.beginPath(); c.moveTo(x - 14, 52); c.lineTo(x - 6, 66); c.lineTo(x + 6, 64); c.stroke(); }
      if (i % 5 === 2) { c.fillStyle = "#fff"; c.font = "700 9px Arial"; c.textAlign = "center"; c.fillText(String(1 + (i * 7) % 99), x, 72); }
      // neck and head with soft shading
      c.fillStyle = sh(skin, .85); c.fillRect(x - 4, 36, 8, 10);
      const hg = c.createRadialGradient(x - 3, 25, 2, x, 28, 13); hg.addColorStop(0, skin); hg.addColorStop(1, sh(skin, .7)); c.fillStyle = hg; c.beginPath(); c.ellipse(x, 28, 9.5, 11.5, 0, 0, 7); c.fill();
      const hair = ["#1f1308", "#3b2a1a", "#0b0b0b", "#a16207", "#6b4423", "#d1d5db"][(i * 3) % 6];
      if (i % 3 === 0) { c.fillStyle = shirts[(i * 3 + 2) % shirts.length]; c.beginPath(); c.ellipse(x, 21, 10.5, 7, 0, Math.PI, 0); c.fill(); c.fillRect(x - 2, 19, 15, 3.5); } // a cap
      else { c.fillStyle = hair; c.beginPath(); c.ellipse(x, 22, 10, 8, 0, Math.PI * 1.02, -0.02); c.fill(); if (i % 4 === 1) { c.fillRect(x - 10, 22, 4, 14); c.fillRect(x + 6, 22, 4, 14); } }
      if (i % 4 === 2) { c.fillStyle = "#111"; c.fillRect(x - 8, 26, 16, 4); } // sunglasses
      if (i % 6 === 5) { c.fillStyle = shirts[(i + 3) % shirts.length]; c.fillRect(x - 20, 50, 40, 5); } // a scarf
    }
  }), null));
  // ---------- a crowd: thousands of fans as one instanced mesh, bouncing on goals ----------
  // rows: [{x0,z0,x1,z1,y}] lines where fans stand; faces: direction (radians) they look
  R.crowd = (rows, o = {}) => {
    const pts = []; rows.forEach(r => { const L = Math.hypot(r.x1 - r.x0, r.z1 - r.z0), n = Math.floor(L / (o.gap || .62)); for (let i = 0; i < n; i++) { if (Math.random() < (o.empty || .06)) continue; const t = (i + Math.random() * .3) / n; pts.push([r.x0 + (r.x1 - r.x0) * t, r.y, r.z0 + (r.z1 - r.z0) * t, r.face]); } });
    const g = new THREE.PlaneGeometry(.58, .9); g.translate(0, .45, 0);
    const m = new THREE.MeshLambertMaterial({ map: R.fans(), transparent: true, alphaTest: .5, side: THREE.DoubleSide });
    const uni = { uT: { value: 0 }, uAmp: { value: .02 } };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = "uniform float uT, uAmp;\nattribute float aPick;\nvarying float vPick;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n float ph = float(gl_InstanceID) * 1.731; transformed.y += abs(sin(uT * (5. + mod(ph, 3.)) + ph)) * uAmp; vPick = aPick;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\n");
      sh.fragmentShader = "varying float vPick;\n" + sh.fragmentShader.replace("#include <map_fragment>", "vec4 sampledDiffuseColor = texture2D( map, vec2((floor(vPick) + vMapUv.x) / 16., vMapUv.y) ); diffuseColor *= sampledDiffuseColor;");
    };
    m.customProgramCacheKey = () => "crowd";
    const pick = new Float32Array(pts.length).map(() => Math.floor(Math.random() * 16));
    g.setAttribute("aPick", new THREE.InstancedBufferAttribute(pick, 1));
    const im = new THREE.InstancedMesh(g, m, pts.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    pts.forEach((a, i) => { e.set(0, a[3], 0); q.setFromEuler(e); const k = .9 + Math.random() * .2; sc.set(k, k, k); p.set(a[0], a[1], a[2]); M.compose(p, q, sc); im.setMatrixAt(i, M); });
    im.frustumCulled = false; im.userData.uni = uni;
    return im;
  };

  // flags in the crowd: little banners on poles that wave (team and national colours)
  R.flags = pts => {
    const c = cv(512, 64, x => { const F = [["#e10600", "#fff", "#e10600"], ["#002395", "#fff", "#ed2939"], ["#009246", "#fff", "#ce2b37"], ["#ff8000", "#000", "#ff8000"], ["#000", "#dd0000", "#ffce00"], ["#21468b", "#fff", "#ae1c28"], ["#00247d", "#fff", "#cf142b"], ["#27f4d2", "#111", "#27f4d2"]];
      F.forEach((f, i) => f.forEach((cc, k) => { x.fillStyle = cc; x.fillRect(i * 64, k * 64 / 3, 64, 64 / 3 + 1); })); });
    const t = tex(c, null), g = new THREE.PlaneGeometry(1.3, .8, 8, 1); g.translate(.65, .9, 0);
    const pole = new THREE.CylinderGeometry(.015, .015, 1.4, 4); pole.translate(0, .65, 0);
    const m = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }), u = { uT: { value: 0 } };
    m.onBeforeCompile = sh => { sh.uniforms.uT = u.uT; sh.vertexShader = "uniform float uT;\nattribute float aPick;\nvarying float vPick;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat ph = float(gl_InstanceID) * 2.3; transformed.z += sin(uT * 7. + position.x * 4. + ph) * .12 * (position.x + .0) ; vPick = aPick;");
      sh.fragmentShader = "varying float vPick;\n" + sh.fragmentShader.replace("#include <map_fragment>", "vec4 sampledDiffuseColor = texture2D( map, vec2((floor(vPick) + vMapUv.x) / 8., vMapUv.y) ); diffuseColor *= sampledDiffuseColor;"); };
    m.customProgramCacheKey = () => "flags";
    g.setAttribute("aPick", new THREE.InstancedBufferAttribute(new Float32Array(pts.length).map(() => Math.floor(Math.random() * 8)), 1));
    const im = new THREE.InstancedMesh(g, m, pts.length), pm = new THREE.InstancedMesh(pole, new THREE.MeshStandardMaterial({ color: 0x777777 }), pts.length), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    pts.forEach((p, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p[3] + Math.PI / 2 + (Math.random() - .5)); M.compose(new THREE.Vector3(p[0], p[1], p[2]), q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, M); pm.setMatrixAt(i, M); });
    const grp = new THREE.Group(); grp.add(im, pm); grp.userData.uni = u; im.frustumCulled = pm.frustumCulled = false; R._flagU = u; return grp;
  };
  // ---------- geometry helpers ----------
  const V2 = (x, y) => new THREE.Vector2(x, y);
  // a smooth, closed outline through control points
  const smooth = (pts, n) => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0)), true, "centripetal").getPoints(n || 90).map(v => V2(v.x, v.y));
  // half outline (front to back, positive side) mirrored into a symmetric top-view outline
  const sym = half => half.concat(half.slice().reverse().map(([x, w]) => [x, -w]));
  // extrude a top-view outline (x forward, z sideways) upwards by h, with rounded edges
  function slab(outline, h, bevel) {
    const b = Math.min(bevel || 0, h * .45), sh = new THREE.Shape(smooth(outline));
    const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(.001, h - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b * .9, bevelSegments: 4, curveSegments: 24 });
    g.rotateX(-Math.PI / 2); g.translate(0, b, 0); // shape y -> world -z (symmetric outlines so it doesn't matter)
    return g;
  }
  // reshape: f(x, y, z) -> [x, y, z]
  function warp(g, f) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const r = f(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, r[0], r[1], r[2]); } g.computeVertexNormals(); return g; }
  // an aerofoil section (x along the chord, y up), extruded across the car (z)
  function wing(chord, thick, span, camber) {
    const pts = []; const N = 14;
    for (let i = 0; i <= N; i++) { const t = i / N, x = (1 - Math.cos(t * Math.PI)) / 2; pts.push(V2(-x * chord, (camber || .3) * thick * Math.sin(x * Math.PI) + thick * .5 * 2.97 * (.2969 * Math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1015 * x ** 4))); }
    for (let i = N - 1; i > 0; i--) { const t = i / N, x = (1 - Math.cos(t * Math.PI)) / 2; pts.push(V2(-x * chord, (camber || .3) * thick * Math.sin(x * Math.PI) - thick * .5 * 2.97 * (.2969 * Math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1015 * x ** 4))); }
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: span, bevelEnabled: false, curveSegments: 4 }); g.translate(0, 0, -span / 2); return g;
  }
  function rod(a, b, r) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B); const g = new THREE.CylinderGeometry(r, r, L, 6); g.scale(1.6, 1, 1); const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); m.compose(A.clone().add(B).multiplyScalar(.5), q, new THREE.Vector3(1, 1, 1)); g.applyMatrix4(m); return g; }
  function side(profile, thick, z) { const g = new THREE.ExtrudeGeometry(new THREE.Shape(smooth(profile, 40)), { depth: thick, bevelEnabled: false }); g.translate(0, 0, z - thick / 2); return g; }
  const at = (g, x, y, z, rz) => { if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; };
  const merge = list => X().mergeGeometries(list.map(g => { g = g.index ? g.toNonIndexed() : g; Object.keys(g.attributes).forEach(k => { if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k); }); if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; }), false);

  // ---------- the F1 car (2026 shape), built once and shared by every car ----------
  // ---- the car's body as one smooth sculpted shell, the way a real 2026 car is shaped ----
  // Half cross-sections (from the middle of the floor, out round the side, up to the middle of the top) are given at
  // stations along the car; in between they're blended smoothly, each outline is rounded off, and the rings are
  // joined into one skin: slim nose, raised survival cell, sidepods with a deep undercut that taper in
  // ("coke bottle"), the engine cover rising to the airbox and falling away to the gearbox.
  // Each outline: floor-middle, floor edge, undercut, pod bottom, pod side, pod top, shoulder, upper side, top-middle.
  const BODY = [
    [3.36, [[0, .2], [.03, .2], [.05, .205], [.06, .21], [.065, .225], [.06, .24], [.05, .25], [.03, .255], [0, .258]]],
    [3.0, [[0, .175], [.07, .175], [.1, .18], [.115, .19], [.12, .22], [.115, .26], [.095, .285], [.06, .3], [0, .305]]],
    [2.4, [[0, .155], [.1, .155], [.14, .16], [.16, .175], [.17, .22], [.165, .29], [.14, .33], [.09, .355], [0, .36]]],
    [1.8, [[0, .13], [.15, .13], [.2, .14], [.225, .16], [.235, .24], [.23, .36], [.2, .42], [.13, .455], [0, .465]]],
    [1.3, [[0, .11], [.2, .11], [.26, .12], [.29, .15], [.3, .26], [.3, .44], [.28, .53], [.2, .58], [0, .59]]],
    [1.02, [[0, .1], [.24, .1], [.3, .12], [.34, .16], [.35, .27], [.35, .47], [.33, .56], [.24, .61], [0, .615]]],
    [.95, [[0, .1], [.3, .1], [.44, .19], [.7, .27], [.76, .38], [.72, .5], [.4, .6], [.27, .63], [0, .62]]],
    [.55, [[0, .1], [.34, .1], [.5, .16], [.74, .26], [.82, .38], [.78, .5], [.44, .61], [.26, .68], [0, .7]]],
    [.15, [[0, .1], [.34, .1], [.48, .15], [.7, .25], [.78, .36], [.74, .48], [.42, .62], [.22, .78], [0, .86]]],
    [-.35, [[0, .1], [.3, .1], [.4, .14], [.58, .22], [.64, .32], [.6, .44], [.36, .6], [.17, .8], [0, .93]]],
    [-.9, [[0, .1], [.26, .1], [.32, .13], [.44, .19], [.48, .27], [.44, .38], [.28, .52], [.13, .7], [0, .82]]],
    [-1.45, [[0, .1], [.2, .1], [.24, .12], [.3, .16], [.31, .22], [.28, .3], [.2, .4], [.1, .55], [0, .64]]],
    [-1.95, [[0, .12], [.14, .12], [.16, .13], [.18, .16], [.18, .2], [.16, .26], [.12, .33], [.07, .42], [0, .48]]],
    [-2.3, [[0, .2], [.06, .2], [.075, .21], [.085, .23], [.085, .26], [.08, .29], [.06, .32], [.03, .36], [0, .38]]]
  ];
  function bodyLoft() {
    const sm = t => t * t * (3 - 2 * t);
    const sec = x => { // the blended half outline at x
      let i = 0; while (i < BODY.length - 2 && x < BODY[i + 1][0]) i++;
      const [xa, A] = BODY[i], [xb, B] = BODY[i + 1], t = sm(THREE.MathUtils.clamp((xa - x) / (xa - xb), 0, 1));
      return A.map((p, k) => [p[0] + (B[k][0] - p[0]) * t, p[1] + (B[k][1] - p[1]) * t]);
    };
    const round = H => { // Catmull-Rom through the outline (mirrored so the middle stays smooth), 4 steps a segment
      const full = H.slice(1).reverse().map(([z, y]) => [-z, y]).concat(H), out = [], n = full.length;
      for (let i = 0; i < n - 1; i++) { const p0 = full[Math.max(0, i - 1)], p1 = full[i], p2 = full[i + 1], p3 = full[Math.min(n - 1, i + 2)];
        for (let k = 0; k < 4; k++) { const t = k / 4, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]); } }
      out.push(full[n - 1]); return out;
    };
    const xs = []; for (let x = BODY[0][0]; x > BODY[BODY.length - 1][0] - 1e-6; x -= .04) xs.push(x);
    const rings = xs.map(x => round(sec(x))), M = rings[0].length, pos = [], uv = [], idx = [];
    // close the outline under the floor too, so each ring is a loop
    rings.forEach((r, i) => { r.forEach(([z, y], k) => { pos.push(xs[i], y, z); uv.push(k / (M - 1), i / (xs.length - 1)); }); });
    for (let i = 0; i < xs.length - 1; i++) for (let k = 0; k < M - 1; k++) { const a = i * M + k, b = a + 1, c = a + M, d = c + 1; idx.push(a, c, b, b, c, d); }
    // the nose tip and the gearbox end: fan caps
    const cap = (i, flip) => { const c0 = pos.length / 3; let cy = 0; rings[i].forEach(p => cy += p[1]); pos.push(xs[i], cy / M, 0); uv.push(.5, i ? 1 : 0); for (let k = 0; k < M - 1; k++) { const a = i * M + k; flip ? idx.push(c0, a + 1, a) : idx.push(c0, a, a + 1); } };
    cap(0, false); cap(xs.length - 1, true);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  function carTemplate() {
    if (cache.car) return cache.car;
    const paint = [], accent = [], carbon = [], black = [], helmet = [], visor = [], rain = [], floor = [];
    // floor and plank (bare, satin carbon: it shouldn't shine like the paint)
    floor.push(at(slab(sym([[2.15, .38], [1.7, .5], [1.1, .78], [-.8, .82], [-1.6, .66], [-2.3, .5]]), .045, .02), 0, .05, 0));
    // the body: one sculpted shell from nose to gearbox (see BODY above)
    paint.push(bodyLoft());
    // sidepod inlets and mirrors
    [1, -1].forEach(s => {
      black.push(at(new THREE.BoxGeometry(.05, .22, .3), .96, .39, .58 * s)); // sidepod inlet
      // mirrors on stalks
      black.push(at(new THREE.BoxGeometry(.1, .07, .17), 1.0, .78, .56 * s)); carbon.push(rod([1.05, .6, .37 * s], [1.0, .76, .52 * s], .012));
    });
    black.push(at(new THREE.SphereGeometry(.1, 14, 10).scale(.45, 1, 1.15), .26, .9, 0)); // airbox intake above the driver
    accent.push(side([[.0, .98], [-1.6, .92], [-2.15, 1.06], [-1.95, .62], [-.3, .66]], .018, 0)); // shark fin
    // cockpit opening, driver's helmet, halo
    black.push(at(new THREE.TorusGeometry(.25, .045, 6, 24).scale(1.45, 1, 1).rotateX(Math.PI / 2), .66, .64, 0));
    helmet.push(at(new THREE.SphereGeometry(.15, 20, 14).scale(1.1, 1, .95), .63, .78, 0));
    visor.push(at(new THREE.SphereGeometry(.152, 20, 8, -.9, 1.8, 1.2, .5).scale(1.1, 1, .95), .63, .78, 0));
    const haloPath = new THREE.CatmullRomCurve3([[1.3, .62, 0], [1.12, .95, 0], [.85, 1.0, .2], [.45, .98, .36], [.18, .82, .4], [.12, .66, .4]].map(p => new THREE.Vector3(...p)));
    const haloL = new THREE.CatmullRomCurve3(haloPath.points.slice(1).map(v => new THREE.Vector3(v.x, v.y, -v.z)));
    carbon.push(new THREE.TubeGeometry(haloPath, 40, .035, 8), new THREE.TubeGeometry(haloL, 40, .035, 8));
    // front wing: three elements and endplates
    // (each half is its own part so it can be damaged and break off)
    const fw = {};
    [1, -1].forEach(s => {
      const C = [], A = [];
      [[3.42, .1, .44, .05, 0], [3.14, .17, .32, .04, -.22], [2.95, .24, .25, .035, -.42]].forEach(([x, y, c, t, a], i) => { const g = at(wing(c, t, .9, .4), x, y, 0, a); g.translate(0, 0, s * .51); (i ? A : C).push(g); });
      const sweep = g => warp(g, (x, y, z) => [x - Math.abs(z) * .07, y + Math.max(0, Math.abs(z) - .28) * .14, z]); // the elements sweep back and rise towards the tips
      fw[s > 0 ? "L" : "R"] = { carbon: sweep(merge(C)), accent: sweep(merge(A)), end: side([[3.48, .05], [2.8, .05], [2.8, .27], [3.15, .3], [3.48, .17]], .022, .96 * s) };
    });
    carbon.push(at(new THREE.BoxGeometry(.3, .05, .14), 3.3, .12, 0)); // the nose's pylon joining the two halves
    // rear wing: main plane, beam wing, endplates, swan neck; the flap is separate so it can open
    carbon.push(at(wing(.22, .035, .9, .3), -2.2, .5, 0, -.15));
    const rw = { carbon: merge([at(wing(.42, .06, 1.02, .5), -2.18, .92, 0, -.08), at(new THREE.BoxGeometry(.24, .4, .05), -2.15, .78, 0)]), paint: merge([1, -1].map(s => side([[-1.95, .5], [-2.7, .5], [-2.72, 1.12], [-2.2, 1.2], [-1.95, .9]], .025, .52 * s))) };
    // diffuser and rain light
    carbon.push(warp(at(new THREE.BoxGeometry(.5, .02, 1.0), -2.2, .08, 0), (x, y, z) => [x, y + Math.max(0, -2.0 - x) * .55, z]));
    rain.push(at(new THREE.BoxGeometry(.06, .08, .14), -2.5, .38, 0));
    // suspension
    [[1.78, .7], [-1.72, .68]].forEach(([x, w]) => [1, -1].forEach(s => {
      carbon.push(rod([x + .25, .42, .2 * s], [x, .48, w * s], .018), rod([x - .25, .4, .22 * s], [x, .48, w * s], .018), rod([x + .25, .22, .18 * s], [x, .24, w * s], .018), rod([x - .25, .2, .2 * s], [x, .24, w * s], .018), rod([x + .1, .5, .2 * s], [x, .26, (w - .05) * s], .015));
    }));
    // wheels: tyre (lathe profile), rim, wheel cover; front narrower than rear
    const tyre = wdt => { const R0 = .36, r0 = .235, h = wdt / 2, pts = [V2(r0, -h), V2(R0 - .04, -h), V2(R0 - .005, -h + .035), V2(R0, -h + .07), V2(R0, h - .07), V2(R0 - .005, h - .035), V2(R0 - .04, h), V2(r0, h)]; const g = new THREE.LatheGeometry(pts, 40); g.rotateX(Math.PI / 2); return g; };
    const rimG = new THREE.CylinderGeometry(.235, .235, .02, 32).rotateX(Math.PI / 2);
    const cover = cv(128, 128, c => { c.fillStyle = "#1b1d22"; c.beginPath(); c.arc(64, 64, 64, 0, 7); c.fill(); c.strokeStyle = "#3a3f49"; c.lineWidth = 6; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; c.beginPath(); c.moveTo(64 + Math.cos(a) * 18, 64 + Math.sin(a) * 18); c.lineTo(64 + Math.cos(a) * 60, 64 + Math.sin(a) * 60); c.stroke(); } c.fillStyle = "#c9ced8"; c.beginPath(); c.arc(64, 64, 12, 0, 7); c.fill(); });
    const coverT = tex(cover);
    cache.car = {
      geo: { paint: merge(paint), accent: merge(accent), carbon: merge(carbon), floor: merge(floor), black: merge(black), helmet: merge(helmet), visor: merge(visor), rain: merge(rain) },
      fw, rw, flap: at(wing(.27, .04, 1.02, .6), 0, 0, 0), tyreF: tyre(.31), tyreR: tyre(.4), rim: rimG, stripe: new THREE.TorusGeometry(.305, .012, 4, 40), coverT,
      mats: {
        carbon: new THREE.MeshPhysicalMaterial({ color: 0x1a1a1c, roughness: .35, metalness: .3, map: R.carbon(), clearcoat: .8, clearcoatRoughness: .1, envMapIntensity: .7 }),
        black: new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: .65 }),
        floor: new THREE.MeshStandardMaterial({ color: 0x0f1012, roughness: .7, metalness: .2, map: R.carbon(), envMapIntensity: .25 }),
        tyre: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: .88 }),
        rim: new THREE.MeshStandardMaterial({ color: 0x2b2e35, roughness: .35, metalness: .85 }),
        cover: new THREE.MeshStandardMaterial({ map: coverT, roughness: .5, metalness: .3 }),
        visor: new THREE.MeshPhysicalMaterial({ color: 0x0b0b10, roughness: .05, metalness: .8, clearcoat: 1 }),
        rain: new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1a1a, emissiveIntensity: 0 })
      }
    };
    return cache.car;
  }
  // the livery is painted by a shader using the car's own coordinates: base colour, a second colour in one of
  // several patterns, a darker underside, and the race number on the engine cover
  const LIV_FRAG = `
    vec3 col = uBase; float pat = uPat > 99.5 ? uPat - 100. : mod(uPat, 8.); float X = vL.x, Y = vL.y, Z = abs(vL.z);
    if (pat > 7.5) { // the real teams' colour blocking (no logos or sponsors): nose ~ x>1.6, sidepods |z|>.35 & -1.3<x<1, engine cover x<0 & |z|<.35, rear wing x<-2
      if (pat < 8.5) { // papaya with anthracite underneath, sweeping up to a dark rear end
        float yl = .40 - (X - .6) * .09; if (Y < yl || (X < -1.95 && Y > .7)) col = uAcc; if (X > 2.85) col = uAcc; }
      else if (pat < 9.5) { // red, a white flash on the engine cover and the nose, black wings
        if (X < -1.95 && Y > .7) col = uAcc; if (X > 2.4 && Y < .33 && Z > .25) col = uAcc;
        if (Z > .16 && Z < .34 && X > -1.6 && X < -.1 && abs(Y - (.78 - (X + .1) * .05)) < .04) col = uTri; if (X > 1.7 && X < 2.6 && Z < .05 && Y > .3) col = uTri; }
      else if (pat < 10.5) { // dark blue, a red and yellow streak down the side, red nose and wings
        float ax = X + .2; if (Z > .3 && ax < .9 && ax > -1.9 && abs(Y - (.5 + ax * .06)) < .07) col = uAcc; if (Z > .3 && ax < .7 && ax > -1.6 && abs(Y - (.5 + ax * .06) - .1) < .03) col = uTri;
        if (X > 2.5) col = uAcc; if (X < -2.0 && Y > 1.0) col = uAcc; }
      else if (pat < 11.5) { // black body, silver over the top, a teal pinstripe where they meet
        float yt = .55 - X * .05; if (Y > yt || X > 1.9) col = uAcc; if (abs(Y - yt) < .018 && X < 1.9 && Y > .2) col = uTri; if (X > 1.9 && X < 2.0 && Y > .25) col = uTri; }
      else if (pat < 12.5) { // racing green, darker underneath, lime pinstripes on the sidepods, nose and wing
        if (Y < .3 - X * .02) col = uAcc; if (Z > .3 && X > -1.4 && X < .95 && abs(Y - (.42 - X * .045)) < .015) col = uTri; if (X > 2.0 && Z < .04 && Y > .3) col = uTri; if (X < -1.95 && Y > 1.04) col = uTri; }
      else if (pat < 13.5) { // blue at the front fading into pink at the back
        float k = X + Y * .3; col = mix(uBase, uAcc, smoothstep(-.4, -1.2, k)); if (X < -1.95 && Y > .7) col = uAcc; if (X > 2.75) col = uAcc; }
      else if (pat < 14.5) { // dark navy with lighter blue swooshes along the sidepods and engine cover, white edges
        float sw = Y - .3 - (X + 1.3) * .13; if (Z > .3 && X > -1.6 && X < 1.0 && sw > 0. && sw < .12) col = uAcc; if (Z > .3 && X > -1.6 && X < 1.0 && abs(sw - .135) < .012) col = uTri;
        if (X > 2.6) col = uAcc; if (X < -1.95 && Y > .7) col = uAcc; }
      else if (pat < 15.5) { // white front, blue sweeping over the back half, a red pinstripe
        float k = X - Y * .6 + .1; if (k < -.2) col = uAcc; if (abs(k + .2) < .025 && Y > .2) col = uTri; if (X < -1.95 && Y > .7) col = uAcc; if (X > 2.8) col = uAcc; }
      else if (pat < 16.5) { // white over black, split by a red line
        float yl = .46 - X * .07; if (Y < yl || (X < -1.95 && Y > .7)) col = uAcc; if (abs(Y - yl) < .022 && Y > .18) col = uTri; if (X > 2.8) col = uTri; }
      else if (pat < 17.5) { // titanium silver, black from the cockpit back, red on the airbox and wing
        if (X < .15 - Y * .25 && (Z > .25 || Y < .6)) col = uAcc; if (X < .4 && X > -.6 && Z < .2 && Y > .85) col = uTri; if (X < -1.95 && Y > 1.0) col = uTri; if (Z > .3 && abs(X - .15 + Y * .25) < .02 && Y > .2) col = uTri; }
      else { // black and white, split along the car
        if (Y > .58 - X * .08 && X > -1.9) col = uAcc; if (X > 2.6) col = uAcc; if (abs(Y - (.58 - X * .08)) < .015 && X > -1.9 && Y > .2) col = uTri; }
    }
    else if (pat < .5) { if ((vL.y > .3 && vL.y < .38 && abs(vL.z) > .3) || vL.x > 3.0 || (abs(vL.z) < .06 && vL.y > .88)) col = uAcc; }
    else if (pat < 1.5) { if (abs(vL.z) > .3 && vL.y < .27 + vL.x * .03 && vL.x < 1.0) col = uAcc; if (vL.x > 3.05) col = uAcc; if (vL.y > .95) col = uAcc; }
    else if (pat < 2.5) { if (abs(vL.z) > .55 && vL.y < .45 && vL.x < .9) col = uAcc; if (vL.y > .9 && vL.x < -.2) col = uAcc; }
    else if (pat < 3.5) { float s = step(.72, fract((vL.x - vL.y * .8) * .9)); if (vL.x < .6 && vL.x > -1.6 && s > .5 && vL.y > .2) col = mix(col, uAcc, .85); }
    else if (pat < 4.5) { // fade: the base colour at the front, the accent sweeping in towards the back, a pinstripe where they meet
      float k = vL.x + vL.y * .45; col = mix(uBase, uAcc, smoothstep(.1, -1.4, k)); if (abs(k + .62) < .03 && vL.y > .18) col = uTri; }
    else if (pat < 5.5) { // arrow: an accent arrowhead along each sidepod pointing forwards, outlined, and a coloured nose tip
      float ax = vL.x - .95, wdt = (-ax) * .13 + .015, dy = abs(vL.y - .41);
      if (abs(vL.z) > .33 && ax < 0. && ax > -2.1 && vL.y > .16 && vL.y < .66) { if (dy < wdt) col = uAcc; if (abs(dy - wdt) < .017) col = uTri; }
      if (vL.x > 2.72) col = uTri; }
    else if (pat < 6.5) { // split: accent below a line that rises towards the back, with a pinstripe on the edge
      float yl = .34 + (-vL.x) * .075; if (vL.y < yl) col = uAcc; if (abs(vL.y - yl) < .017 && vL.y > .14) col = uTri; if (vL.x > 2.76) col = uAcc; }
    else { // racing stripes: twin stripes down the middle from nose to rear wing
      float z = abs(vL.z); if (z > .035 && z < .1 && vL.y > .28) col = uTri; if (vL.x > 2.8) col = uAcc; if (z > .5 && vL.y < .3) col = uAcc; }
    col = mix(col * .35, col, smoothstep(.12, .32, vL.y));
    if (abs(vL.z) > .2 && vL.x > -1.55 && vL.x < -.75 && vL.y > .62 && vL.y < .95) { vec2 uv = vec2((vL.x + 1.55) / .8, (vL.y - .62) / .33); if (vL.z < 0.) uv.x = 1. - uv.x; vec4 t = texture2D(uNum, uv); col = mix(col, uInk, t.a); }
    // the team name along each sidepod, and along the top of each rear-wing endplate
    float podTop = .33 + .24 * clamp((vL.x + 1.35) / 1.9, 0., 1.);
    vec2 nuv = vec2(-1.);
    bool outward = vLN.z * sign(vL.z) > .35;
    if (outward && abs(vL.z) > .5 && vL.x > -.5 && vL.x < .85 && vL.y > .25 && vL.y < .41 && vL.y < podTop - .03) nuv = vec2((vL.x + .5) / 1.35, (vL.y - .25) / .16);
    if (outward && abs(vL.z) > .49 && vL.x < -1.97 && vL.x > -2.7 && vL.y > .98 && vL.y < 1.1) nuv = vec2((vL.x + 2.7) / .73, (vL.y - .98) / .12);
    if (nuv.x >= 0.) { if (vL.z < 0.) nuv.x = 1. - nuv.x; float a = texture2D(uName, nuv).a; float L = dot(col, vec3(.3, .59, .11)); col = mix(col, L > .5 ? vec3(.05) : vec3(.97), a); }
    // made-up sponsors (2026 car): engine cover sides, the top of the nose, the rear wing, the front-wing endplates
    if (uC26 > .5) {
      vec2 su = vec2(-1.); float which = 0.;
      if (outward && vL.x > -1.28 && vL.x < -.42 && vL.y > .6 && vL.y < .86 && abs(vL.z) > .2) { su = vec2((vL.x + 1.28) / .86, (vL.y - .6) / .26); which = 1.; }
      if (vLN.y > .55 && vL.x > 1.85 && vL.x < 2.5 && abs(vL.z) < .12) { su = vec2((vL.x - 1.85) / .65, (.12 - vL.z) / .24); which = 2.; }
      if (vLN.y > .3 && vL.x < -1.98 && vL.y > .7 && abs(vL.z) < .46) { su = vec2((.46 - vL.z) / .92, (vL.x + 2.5) / .5); which = 3.; }
      if (outward && vL.x > 2.45 && abs(vL.z) > .78 && vL.y < .42) { su = vec2((vL.x - 2.45) / .45, (vL.y - .1) / .3); which = 2.; }
      if (su.x >= 0. && su.x <= 1. && su.y >= 0. && su.y <= 1.) { if (outward && vL.z < 0. && which != 3.) su.x = 1. - su.x;
        float a = which < 1.5 ? texture2D(uSp1, su).a : which < 2.5 ? texture2D(uSp2, su).a : texture2D(uSp3, su).a; float L = dot(col, vec3(.3, .59, .11)); col = mix(col, L > .5 ? vec3(.05) : vec3(.96), a * .95); }
    }
    // race number on top of the nose
    if (vL.x > 2.42 && vL.x < 2.66 && abs(vL.z) < .13 && vL.y > .3) { vec4 t = texture2D(uNum, vec2((.13 - vL.z) / .26, (2.66 - vL.x) / .24)); col = mix(col, uInk, t.a); }
    vec4 diffuseColor = vec4( col, opacity );`;
  // made-up sponsors (none of them real brands): each team always gets the same three, picked from its name
  const SPONSORS = ["VANTRIX", "KORVELL", "PULSARA", "TERRAVOLT", "NEXORA", "SOLVEX", "ARCLINE", "VOLTANO", "ZEPHYR", "KINETIC", "HALCYON", "VELOCE", "NOVA FUEL", "LUMIRA", "QUANTEK", "BRAVOX", "OSTRALIS", "FERRUM LABS", "AXELIO", "MIRAVEN"];
  const sponsorsOf = name => { let h = 7; for (const ch of String(name || "apexion")) h = (h * 31 + ch.charCodeAt(0)) >>> 0; const out = []; for (let k = 0; out.length < 3; k++) { const s = SPONSORS[(h + k * 7) % SPONSORS.length]; if (!out.includes(s)) out.push(s); } return out; };
  R.sponsorsOf = sponsorsOf;
  const spTex = name => cache["sp:" + name] || (cache["sp:" + name] = tex(cv(512, 128, c => { let fs = 92; c.font = `900 italic ${fs}px -apple-system,"Helvetica Neue",Arial`; while (c.measureText(name).width > 480 && fs > 30) { fs -= 4; c.font = `900 italic ${fs}px -apple-system,"Helvetica Neue",Arial`; } c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#fff"; c.fillText(name, 256, 68); }), null, false));
  // the team's name in bold italic capitals, white on transparent (8:1), used on the bodywork and the wings
  const nameTex = name => cache["nm:" + name] || (cache["nm:" + name] = tex(cv(512, 64, c => {
    const t = String(name || "").toUpperCase(); let fs = 50; c.font = `900 italic ${fs}px -apple-system,"Helvetica Neue",Arial`;
    while (c.measureText(t).width > 470 && fs > 18) { fs -= 2; c.font = `900 italic ${fs}px -apple-system,"Helvetica Neue",Arial`; }
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#fff"; c.fillText(t, 256, 34);
  }), null, false));
  R.nameTex = nameTex;
  function liveryMat(col, acc, pat, num, name, tri, fin, masked) {
    // gloss paint under a clear coat (or a satin/matte finish for teams that run one)
    const matte = fin === "matte", m = new THREE.MeshPhysicalMaterial({ roughness: matte ? .52 : .22, metalness: matte ? .05 : .2, clearcoat: matte ? .25 : 1, clearcoatRoughness: matte ? .4 : .04, envMapIntensity: matte ? .7 : 1.2 });
    const ink = lum(col) > .55 ? "#111827" : "#ffffff";
    const nt = tex(cv(128, 64, c => { c.font = "900 italic 50px -apple-system,Helvetica,Arial"; c.textAlign = "center"; c.fillStyle = "#fff"; c.fillText(num != null && num !== "" ? num : "", 64, 52); }), null, false);
    const u = { uBase: { value: new THREE.Color(col) }, uAcc: { value: new THREE.Color(acc) }, uInk: { value: new THREE.Color(ink) }, uPat: { value: pat || 0 }, uTri: { value: new THREE.Color(tri || acc) }, uNum: { value: nt }, uName: { value: nameTex(name || "") }, uC26: { value: masked ? 1 : 0 }, uSp1: { value: null }, uSp2: { value: null }, uSp3: { value: null } };
    if (masked) { const sp = sponsorsOf(name); u.uSp1.value = spTex(sp[0]); u.uSp2.value = spTex(sp[1]); u.uSp3.value = spTex(sp[2]); } else { u.uSp1.value = u.uSp2.value = u.uSp3.value = u.uName.value; }
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = "varying vec3 vL;\nvarying vec3 vLN;\n" + (masked ? "attribute float pm;\nvarying float vPm;\n" : "") + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvL = position; vLN = normal;" + (masked ? " vPm = pm;" : ""));
      // masked (the 2026 model): where the model is bare carbon, it stays carbon whatever the livery
      sh.fragmentShader = "varying vec3 vL;\nvarying vec3 vLN;\n" + (masked ? "varying float vPm;\n" : "") + "uniform vec3 uBase, uAcc, uInk, uTri;\nuniform float uPat, uC26;\nuniform sampler2D uNum, uName, uSp1, uSp2, uSp3;\n" + sh.fragmentShader.replace("vec4 diffuseColor = vec4( diffuse, opacity );", LIV_FRAG + (masked ? "\n    diffuseColor.rgb = mix(vec3(.026, .028, .032), diffuseColor.rgb, smoothstep(.35, .65, vPm) * step(.115, vL.y));" : ""));
    };
    m.customProgramCacheKey = () => masked ? "livery26" : "livery";
    return m;
  }
  const lum = hex => { const c = new THREE.Color(hex); return c.r * .3 + c.g * .59 + c.b * .11; };
  R.lum = lum;
  // ---- the 2026 car body: "F1 2026 Release Car" by Nimaxo, converted for Formula Corsaro (see data_car26.js) ----
  function car26() {
    if (cache.c26 !== undefined) return cache.c26;
    const D = window.CAR26; if (!D) return (cache.c26 = null);
    const bin = (b, T) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new T(u.buffer); };
    const pos = new THREE.BufferAttribute(bin(D.pos, Float32Array), 3), nrm = new THREE.BufferAttribute(bin(D.nrm, Int8Array), 3, true), pm = new THREE.BufferAttribute(bin(D.pm, Uint8Array), 1, true);
    const IA = D.i32 ? Uint32Array : Uint16Array, part = k => { const g = new THREE.BufferGeometry(); g.setAttribute("position", pos); g.setAttribute("normal", nrm); g.setAttribute("pm", pm); g.setIndex(new THREE.BufferAttribute(bin(D[k], IA), 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g; };
    return (cache.c26 = { body: part("body"), fwL: part("fwL"), fwR: part("fwR"), flap: part("flap"), lo: D.lo ? part("lo") : null });
  }
  R.f1Car = (col, o = {}) => {
    const C26 = o.classic ? null : car26();
    if (C26) return f1Car26(col, o, C26);
    const T = carTemplate(), g = new THREE.Group();
    const acc = o.accent || (lum(col) > .55 ? "#16181d" : "#f2f4f8");
    const paintM = liveryMat(col, acc, o.pat, o.num, o.name, o.tri, o.fin);
    const accM = new THREE.MeshPhysicalMaterial({ color: acc, roughness: .25, metalness: .15, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.1 });
    // wing flaps in the car's own colour (like the real cars), endplates in the accent
    const wingM = new THREE.MeshPhysicalMaterial({ color: col, roughness: o.fin === "matte" ? .5 : .24, metalness: .15, clearcoat: o.fin === "matte" ? .2 : 1, clearcoatRoughness: .05, envMapIntensity: 1.1 });
    const helM = new THREE.MeshPhysicalMaterial({ color: o.helmetTex ? 0xffffff : o.helmet || acc, roughness: .2, clearcoat: 1 });
    if (o.helmetTex) { const ht = new THREE.CanvasTexture(o.helmetTex); ht.colorSpace = THREE.SRGBColorSpace; helM.map = ht; }
    const rainM = T.mats.rain.clone();
    // the sprung body: everything but the wheels, so it can pitch, roll and bounce on its suspension
    const body = new THREE.Group(); g.add(body);
    const mesh = (geo, m, shadow, par) => { const x = new THREE.Mesh(geo, m); x.castShadow = shadow !== false; x.receiveShadow = true; (par || body).add(x); return x; };
    mesh(T.geo.paint, paintM); mesh(T.geo.accent, accM); mesh(T.geo.carbon, T.mats.carbon); mesh(T.geo.floor, T.mats.floor); mesh(T.geo.black, T.mats.black); mesh(T.geo.helmet, helM, false); mesh(T.geo.visor, T.mats.visor, false); mesh(T.geo.rain, rainM, false);
    // front-wing halves (main plane, flaps, endplate) and the rear wing are parts that can break
    const fw = ["L", "R"].map(k => { const grp = new THREE.Group(); body.add(grp); const main = new THREE.Group(); grp.add(main); mesh(T.fw[k].carbon, T.mats.carbon, true, main); mesh(T.fw[k].accent, wingM, true, main); const end = mesh(T.fw[k].end, accM, true, grp); return { grp, main, end, side: k === "L" ? 1 : -1 }; });
    const rw = new THREE.Group(); body.add(rw); mesh(T.rw.carbon, T.mats.carbon, true, rw); mesh(T.rw.paint, paintM, true, rw);
    const flap = new THREE.Group(); flap.position.set(-2.33, 1.05, 0); rw.add(flap); const fm = new THREE.Mesh(T.flap, wingM); fm.castShadow = true; flap.add(fm);
    if (o.name) {
      const ink = lum(col) > .55 ? 0x0d0f12 : 0xf6f7f9, dm = new THREE.MeshStandardMaterial({ map: nameTex(o.name), color: ink, transparent: true, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
      const decal = (w, h, pos, right, up, parent) => { const d = new THREE.Mesh(new THREE.PlaneGeometry(w, h), dm); const n = right.clone().cross(up); d.setRotationFromMatrix(new THREE.Matrix4().makeBasis(right, up, n)); d.position.copy(pos); parent.add(d); return d; };
      const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
      // the flap: seen from underneath from the chase camera when it's closed, from above when it's open
      decal(.96, .12, V3(-.14, -.012, 0), V3(0, 0, 1), V3(-1, 0, 0), flap); decal(.96, .12, V3(-.14, .036, 0), V3(0, 0, 1), V3(1, 0, 0), flap);
      const am = dm.clone(); am.color = new THREE.Color(lum(acc) > .55 ? 0x0d0f12 : 0xf6f7f9);
      [1, -1].forEach(sd => { const d = new THREE.Mesh(new THREE.PlaneGeometry(.66, .08), am); d.position.set(3.12, .25, sd * .99); if (sd < 0) d.rotation.y = Math.PI; fw[sd > 0 ? 0 : 1].end.add(d); });
    }
    const stripeM = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: .6 });
    const wheels = [[1.78, .78, 1, T.tyreF], [1.78, -.78, 1, T.tyreF], [-1.72, .76, 0, T.tyreR], [-1.72, -.76, 0, T.tyreR]].map(([x, z, f, tg]) => {
      const hub = new THREE.Group(); hub.position.set(x, .36, z); g.add(hub);
      const spin = new THREE.Group(); hub.add(spin);
      const ty = new THREE.Mesh(tg, T.mats.tyre); ty.castShadow = true; ty.receiveShadow = true; spin.add(ty);
      const out = Math.sign(z), w = f ? .155 : .2;
      const rim = new THREE.Mesh(T.rim, T.mats.rim); rim.position.z = out * (w - .03); spin.add(rim);
      const cov = new THREE.Mesh(new THREE.CircleGeometry(.232, 32), T.mats.cover); cov.position.z = out * (w - .015); cov.rotation.y = out > 0 ? 0 : Math.PI; spin.add(cov);
      [1, -1].forEach(sd => { const st = new THREE.Mesh(T.stripe, stripeM); st.position.z = sd * (w + .002); hub.add(st); });
      return { hub, spin, f };
    });
    // contact shadow, so the car sits on the road even when the sun is high
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 2.4), new THREE.MeshBasicMaterial({ map: R.blobTex(), transparent: true, depthWrite: false, opacity: .55 })); blob.rotation.x = -Math.PI / 2; blob.position.y = .02; g.add(blob);
    g.userData = { body, fw, rw, flap, wheels, stripeM, rainM, paintM };
    return g;
  };
  function f1Car26(col, o, C) {
    const T = carTemplate(), g = new THREE.Group();
    const acc = o.accent || (lum(col) > .55 ? "#16181d" : "#f2f4f8");
    const paintM = liveryMat(col, acc, o.pat, o.num, o.name, o.tri, o.fin, true);
    const helM = new THREE.MeshPhysicalMaterial({ color: o.helmetTex ? 0xffffff : o.helmet || acc, roughness: .2, clearcoat: 1 });
    if (o.helmetTex) { const ht = new THREE.CanvasTexture(o.helmetTex); ht.colorSpace = THREE.SRGBColorSpace; helM.map = ht; }
    const rainM = T.mats.rain.clone();
    const body = new THREE.Group(); g.add(body);
    const mesh = (geo, m, par) => { const x = new THREE.Mesh(geo, m); x.castShadow = true; x.receiveShadow = true; (par || body).add(x); return x; };
    mesh(C.body, paintM); mesh(T.geo.rain, rainM);
    // the driver's helmet in the cockpit
    const hm = new THREE.Mesh(T.geo.helmet, helM), vm = new THREE.Mesh(T.geo.visor, T.mats.visor); [hm, vm].forEach(m => { m.position.set(HELM26[0] - .63, HELM26[1] - .78, 0); body.add(m); });
    // front-wing halves and the DRS flap are their own parts (they can break / open)
    const fw = [["L", C.fwL], ["R", C.fwR]].map(([k, geo]) => { const grp = new THREE.Group(); body.add(grp); const main = new THREE.Group(); grp.add(main); mesh(geo, paintM, main); const end = new THREE.Group(); grp.add(end); return { grp, main, end, side: k === "L" ? 1 : -1 }; });
    const rw = new THREE.Group(); body.add(rw);
    const fb = C.flap.boundingBox, flap = new THREE.Group(); flap.position.set(fb.max.x, (fb.min.y + fb.max.y) / 2, 0); rw.add(flap);
    const fm = new THREE.Mesh(C.flap, paintM); fm.castShadow = true; fm.position.set(-flap.position.x, -flap.position.y, 0); flap.add(fm);
    const stripeM = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: .6 });
    const wheels = [[1.78, .79, 1, T.tyreF], [1.78, -.79, 1, T.tyreF], [-1.72, .79, 0, T.tyreR], [-1.72, -.79, 0, T.tyreR]].map(([x, z, f, tg]) => {
      const hub = new THREE.Group(); hub.position.set(x, .36, z); g.add(hub);
      const spin = new THREE.Group(); hub.add(spin);
      const ty = new THREE.Mesh(tg, T.mats.tyre); ty.castShadow = true; ty.receiveShadow = true; spin.add(ty);
      const out = Math.sign(z), w = f ? .155 : .2;
      const rim = new THREE.Mesh(T.rim, T.mats.rim); rim.position.z = out * (w - .03); spin.add(rim);
      const cov = new THREE.Mesh(new THREE.CircleGeometry(.232, 32), T.mats.cover); cov.position.z = out * (w - .015); cov.rotation.y = out > 0 ? 0 : Math.PI; spin.add(cov);
      [1, -1].forEach(sd => { const st = new THREE.Mesh(T.stripe, stripeM); st.position.z = sd * (w + .002); hub.add(st); });
      return { hub, spin, f };
    });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 2.4), new THREE.MeshBasicMaterial({ map: R.blobTex(), transparent: true, depthWrite: false, opacity: .55 })); blob.rotation.x = -Math.PI / 2; blob.position.y = .02; g.add(blob);
    // far away: one simplified mesh instead of the full model (a big saving with 21 rivals on screen), no shadow
    let lod = null; if (C.lo) { const lo = new THREE.Mesh(C.lo, paintM); lo.visible = false; lo.castShadow = false; body.add(lo); lod = { lo, hi: body.children[0], far: false }; }
    g.userData = { body, fw, rw, flap, wheels, stripeM, rainM, paintM, c26: true, lod };
    return g;
  }
  const HELM26 = [.42, .78]; // where the driver's head sits in the 2026 car (x, y)
  // ---------- older cars (free roam seasons) ----------
  // Six generations, each built to the real proportions of its era (wheelbase, track, tyre sizes, where the engine
  // and the driver sit) and with the same parts list as the modern car, so damage, suspension and the pit crew all work:
  //   front50  1950–58  front-engined roadsters (Maserati 250F type): long bonnet, oval grille, wire wheels, driver sitting up
  //   rear60   1959–67  rear-engined "cigars" (Lotus 25 type): slim tub, the engine and its exhausts out in the open
  //   wing70   1968–76  wings arrive: full-width front wing, tall airbox, side radiators, huge rear tyres (312T type)
  //   ground78 1977–82  ground effect: long sidepods with skirts to the ground, slim nose (Lotus 79 / FW07 type)
  //   turbo    1983–93  flat bottoms, long low sidepods, big rear wings; from 1989 an airbox over the driver's head
  //   v10      1994–2016 raised nose, hanging front wing, bargeboards, grooved tyres (1998–2008), wide front wing from 2009
  const tyreG = (R0, w, grooves) => { const k = "ty" + R0 + "_" + w + (grooves ? "g" : ""); if (cache[k]) return cache[k]; const r0 = R0 * .62, h = w / 2, e = Math.min(.06, w * .22);
    const pts = [V2(r0, -h), V2(R0 - e, -h), V2(R0 - e * .15, -h + e * .5), V2(R0, -h + e)];
    if (grooves) { const gz = [-.3, -.1, .1, .3]; gz.forEach(f => { const z = f * w; pts.push(V2(R0, z - .012), V2(R0 - .008, z - .008), V2(R0 - .008, z + .008), V2(R0, z + .012)); }); }
    pts.push(V2(R0, h - e), V2(R0 - e * .15, h - e * .5), V2(R0 - e, h), V2(r0, h)); const g = new THREE.LatheGeometry(pts, 40); g.rotateX(Math.PI / 2); return (cache[k] = g); };
  // a body lofted through cross-sections along the car: each {x, w: half width, y0: bottom, y1: top, p: squareness (2 = oval, 5 = boxy)}
  function loft(S, ring) {
    ring = ring || 28; const pos = [], idx = [];
    S.forEach(s => { const yc = (s.y0 + s.y1) / 2, hh = (s.y1 - s.y0) / 2, p = s.p || 2.6, top = s.top == null ? 1 : s.top;
      for (let i = 0; i < ring; i++) { const a = i / ring * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), z = s.w * Math.sign(c) * Math.abs(c) ** (2 / p), y = yc + hh * Math.sign(sn) * Math.abs(sn) ** (2 / p) * (sn > 0 ? top : 1); pos.push(s.x, y, z); } });
    for (let j = 0; j < S.length - 1; j++) for (let i = 0; i < ring; i++) { const a = j * ring + i, b = j * ring + (i + 1) % ring, c = a + ring, d = b + ring; idx.push(a, b, c, b, d, c); }
    [0, S.length - 1].forEach((j, e) => { const c = pos.length / 3, s = S[j]; pos.push(s.x, (s.y0 + s.y1) / 2, 0); for (let i = 0; i < ring; i++) { const a = j * ring + i, b = j * ring + (i + 1) % ring; e ? idx.push(c, a, b) : idx.push(c, b, a); } });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const mirrorZ = g => { const m = g.clone(); m.scale(1, 1, -1); const ix = m.index; if (ix) { for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); } } m.computeVertexNormals(); return m; };
  const both = g => [g, mirrorZ(g)];
  const ERA = {
    //        front wheel [x, half-track, radius, width]   rear wheel             eye (cockpit cam)  T-cam          steering wheel [x, y, tilt]
    front50: { wf: [1.14, .66, .36, .15], wr: [-1.14, .63, .385, .19], eye: [-.31, 1.03], tc: [-1.05, 1.32], sw: [-.1, .9, 1.15], helmetAt: [-.5, 1.06] },
    rear60: { wf: [1.2, .67, .3, .17], wr: [-1.12, .68, .32, .25], eye: [.13, .78], tc: [-.55, 1.05], sw: [.3, .62, .95], helmetAt: [-.05, .8] },
    wing70: { wf: [1.3, .74, .3, .26], wr: [-1.22, .77, .335, .46], eye: [.18, .86], tc: [-.55, 1.42], sw: [.45, .7, .7], helmetAt: [.1, .85] },
    ground78: { wf: [1.4, .74, .3, .27], wr: [-1.32, .77, .335, .46], eye: [.32, .84], tc: [-.35, 1.18], sw: [.6, .68, .65], helmetAt: [.25, .83] },
    turbo: { wf: [1.5, .76, .32, .3], wr: [-1.36, .74, .335, .42], eye: [.38, .8], tc: [-.15, 1.1], sw: [.68, .66, .55], helmetAt: [.3, .78] },
    v10: { wf: [1.62, .73, .33, .3], wr: [-1.5, .71, .335, .37], eye: [.36, .9], tc: [.0, 1.2], sw: [.7, .74, .45], helmetAt: [.3, .88] }
  };
  R.f1CarEra = (style, col, o = {}) => {
    const E = ERA[style] || ERA.v10, y = o.year || 0, g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const acc = o.accent || (lum(col) > .55 ? "#16181d" : "#f2f4f8"), Ph = (c, r) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r == null ? .3 : r, metalness: .15, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: .85 });
    const paintM = Ph(col), accM = Ph(acc), blk = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: .6 }), chrome = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, metalness: .95, roughness: .18 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x7c828c, metalness: .8, roughness: .35 }), carbonM = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: .42, metalness: .3, map: R.carbon() }), glass = new THREE.MeshPhysicalMaterial({ color: 0xcfe8ff, transparent: true, opacity: .3, roughness: .05, metalness: 0 });
    const mesh = (geo, m, par) => { const x = new THREE.Mesh(geo, m); x.castShadow = true; x.receiveShadow = true; (par || body).add(x); return x; };
    const P = [], A = [], B = [], M = [], C = [], K = []; // paint, accent, black, metal, chrome, carbon
    const old = style === "front50" || style === "rear60";
    // ----- bodywork -----
    if (style === "front50") {
      P.push(loft([{ x: 2.04, w: .15, y0: .36, y1: .56, p: 2.2 }, { x: 1.95, w: .24, y0: .29, y1: .64, p: 2.4 }, { x: 1.6, w: .31, y0: .25, y1: .71, p: 2.6 }, { x: 1.0, w: .35, y0: .23, y1: .76, p: 2.8 }, { x: .35, w: .37, y0: .22, y1: .8, p: 2.9 },
        { x: -.15, w: .38, y0: .22, y1: .78, p: 3 }, { x: -.8, w: .37, y0: .23, y1: .74, p: 3 }, { x: -1.25, w: .33, y0: .25, y1: .76, p: 2.8 }, { x: -1.65, w: .26, y0: .29, y1: .7, p: 2.5 }, { x: -1.95, w: .14, y0: .36, y1: .6, p: 2.2 }, { x: -2.08, w: .04, y0: .45, y1: .52, p: 2 }]));
      B.push(at(new THREE.CircleGeometry(.14, 24).scale(1, 1.35, 1).rotateY(Math.PI / 2), 2.045, .46, 0)); // the oval grille
      C.push(at(new THREE.TorusGeometry(.14, .012, 6, 30).scale(1, 1.35, 1).rotateY(Math.PI / 2), 2.04, .46, 0));
      for (let k = -5; k <= 5; k++) C.push(at(new THREE.BoxGeometry(.01, .32, .008), 2.043, .46, k * .022));
      B.push(at(loft([{ x: .05, w: .02, y0: .76, y1: .8 }, { x: -.25, w: .26, y0: .74, y1: .82 }, { x: -.85, w: .27, y0: .72, y1: .8 }, { x: -1.0, w: .02, y0: .73, y1: .78 }]), 0, .003, 0)); // the cockpit opening
      for (let k = 0; k < 6; k++) both(at(new THREE.BoxGeometry(.16, .012, .01), 1.2 - k * .12, .66, .34)).forEach(q => B.push(q)); // bonnet louvres
      // the wraparound aero screen, a leather headrest, the exhaust along the right side
      const scr = new THREE.CylinderGeometry(.3, .3, .14, 24, 1, true, -Math.PI * .45, Math.PI * .9); scr.rotateY(Math.PI / 2); mesh(at(scr, -.38, .86, 0), glass);
      A.push(at(new THREE.SphereGeometry(.14, 12, 8).scale(1.7, .7, .9), -1.05, .82, 0));
      const ex = new THREE.CatmullRomCurve3([[.7, .45, .33], [.55, .38, .44], [0, .36, .46], [-1.2, .38, .46], [-2.0, .42, .43]].map(p => new THREE.Vector3(...p))); M.push(new THREE.TubeGeometry(ex, 30, .045, 10));
      both(rod([.3, .78, .3], [.26, .86, .34], .008)).forEach(q => C.push(q)); both(at(new THREE.SphereGeometry(.035, 8, 6).scale(.6, 1, 1.4), .26, .87, .35)).forEach(q => C.push(q)); // mirrors
    } else if (style === "rear60") {
      P.push(loft([{ x: 1.86, w: .13, y0: .2, y1: .36, p: 2.2 }, { x: 1.7, w: .2, y0: .16, y1: .42, p: 2.4 }, { x: 1.2, w: .26, y0: .13, y1: .5, p: 2.6 }, { x: .55, w: .3, y0: .12, y1: .56, p: 2.8 }, { x: 0, w: .31, y0: .12, y1: .56, p: 3 },
        { x: -.45, w: .29, y0: .12, y1: .6, p: 3 }, { x: -.7, w: .24, y0: .13, y1: .52, p: 2.8 }, { x: -1.2, w: .19, y0: .14, y1: .3, p: 2.6 }, { x: -1.6, w: .12, y0: .17, y1: .28, p: 2.3 }]));
      B.push(at(new THREE.CircleGeometry(.12, 20).scale(1, .65, 1).rotateY(Math.PI / 2), 1.865, .28, 0));
      B.push(at(loft([{ x: .45, w: .02, y0: .54, y1: .58 }, { x: .25, w: .22, y0: .53, y1: .6 }, { x: -.3, w: .22, y0: .55, y1: .62 }, { x: -.4, w: .02, y0: .56, y1: .6 }]), 0, .003, 0));
      const scr = new THREE.CylinderGeometry(.24, .24, .11, 20, 1, true, -Math.PI * .42, Math.PI * .84); scr.rotateY(Math.PI / 2); mesh(at(scr, .2, .63, 0), glass);
      P.push(at(loft([{ x: -.42, w: .05, y0: .55, y1: .62 }, { x: -.6, w: .12, y0: .55, y1: .7 }, { x: -1.1, w: .06, y0: .4, y1: .5 }]), 0, 0, 0)); // the head fairing
      // the engine out in the open: block, cam covers, and four exhausts a side sweeping up and back
      M.push(at(new THREE.BoxGeometry(.7, .2, .32), -1.05, .38, 0)); [1, -1].forEach(s => A.push(at(new THREE.BoxGeometry(.66, .07, .09), -1.05, .52, s * .1)));
      [1, -1].forEach(s => { for (let k = 0; k < 4; k++) { const z = s * (.13 + k * .03), c = new THREE.CatmullRomCurve3([[-.75 - k * .08, .4, s * .16], [-.95 - k * .08, .3, z + s * .05], [-1.5, .34, z], [-1.85, .5 + k * .015, z]].map(p => new THREE.Vector3(...p))); C.push(new THREE.TubeGeometry(c, 20, .022, 8)); } });
      M.push(rod([-.55, .58, .14], [-.62, .82, 0], .02), rod([-.55, .58, -.14], [-.62, .82, 0], .02)); // roll hoop
    } else if (style === "wing70") {
      P.push(loft([{ x: 2.0, w: .16, y0: .14, y1: .24, p: 3 }, { x: 1.7, w: .2, y0: .13, y1: .34, p: 3.4 }, { x: 1.1, w: .25, y0: .12, y1: .48, p: 3.6 }, { x: .5, w: .3, y0: .11, y1: .58, p: 4 }, { x: -.1, w: .32, y0: .11, y1: .6, p: 4 }, { x: -.45, w: .31, y0: .11, y1: .62, p: 4 }, { x: -.6, w: .24, y0: .12, y1: .5, p: 3.5 }]));
      B.push(at(loft([{ x: .7, w: .02, y0: .56, y1: .6 }, { x: .5, w: .23, y0: .56, y1: .62 }, { x: -.2, w: .23, y0: .58, y1: .64 }, { x: -.3, w: .02, y0: .58, y1: .63 }]), 0, .003, 0));
      // side radiator pods ahead of the rear wheels, open at the front
      [1, -1].forEach(s => { P.push(at(loft([{ x: .25, w: .14, y0: .14, y1: .34, p: 5 }, { x: .0, w: .17, y0: .13, y1: .44, p: 5 }, { x: -.75, w: .16, y0: .13, y1: .42, p: 5 }, { x: -.9, w: .1, y0: .14, y1: .3, p: 4 }]), 0, 0, s * .5)); B.push(at(new THREE.PlaneGeometry(.26, .26).rotateY(Math.PI / 2), .255, .25, s * .5)); });
      // the tall airbox (the periscope above the driver's head), and the engine and gearbox behind it
      P.push(loft([{ x: -.3, w: .16, y0: .6, y1: 1.22, p: 4 }, { x: -.55, w: .2, y0: .6, y1: 1.2, p: 4 }, { x: -1.05, w: .12, y0: .55, y1: .7, p: 3 }]));
      B.push(at(new THREE.PlaneGeometry(.26, .3).rotateY(Math.PI / 2), -.295, 1.04, 0));
      M.push(at(new THREE.BoxGeometry(.75, .22, .55), -1.1, .36, 0)); M.push(at(new THREE.BoxGeometry(.5, .2, .3), -1.7, .34, 0));
      [1, -1].forEach(s => { for (let k = 0; k < 3; k++) { const c = new THREE.CatmullRomCurve3([[-.85 - k * .12, .32, s * .28], [-1.3, .26 + k * .02, s * (.28 - k * .03)], [-1.95, .32, s * (.16 + k * .03)]].map(p => new THREE.Vector3(...p))); C.push(new THREE.TubeGeometry(c, 16, .022, 8)); } });
      // the full-width "hammerhead" front wing with endplates
      P.push(at(wing(.38, .05, 1.62, .25), 2.15, .16, 0, -.08)); [1, -1].forEach(s => A.push(at(new THREE.BoxGeometry(.46, .2, .02), 1.96, .18, s * .82)));
    } else if (style === "ground78") {
      P.push(loft([{ x: 2.2, w: .1, y0: .14, y1: .22, p: 3 }, { x: 1.9, w: .15, y0: .12, y1: .32, p: 3.4 }, { x: 1.2, w: .22, y0: .1, y1: .46, p: 3.6 }, { x: .5, w: .27, y0: .1, y1: .56, p: 4 }, { x: -.1, w: .28, y0: .1, y1: .58, p: 4 }, { x: -.6, w: .27, y0: .1, y1: .62, p: 4 }, { x: -1.4, w: .18, y0: .14, y1: .5, p: 3.6 }, { x: -1.9, w: .11, y0: .18, y1: .36, p: 3 }]));
      B.push(at(loft([{ x: .78, w: .02, y0: .54, y1: .58 }, { x: .6, w: .22, y0: .54, y1: .6 }, { x: .0, w: .22, y0: .56, y1: .62 }, { x: -.1, w: .02, y0: .56, y1: .61 }]), 0, .003, 0));
      // long sidepods carrying the venturi tunnels, with sliding skirts down to the road
      [1, -1].forEach(s => { P.push(at(loft([{ x: 1.0, w: .2, y0: .1, y1: .3, p: 6 }, { x: .8, w: .23, y0: .09, y1: .42, p: 6 }, { x: -1.0, w: .23, y0: .09, y1: .42, p: 6 }, { x: -1.15, w: .2, y0: .1, y1: .34, p: 6 }]), 0, 0, s * .5)); B.push(at(new THREE.BoxGeometry(2.2, .1, .02), -.05, .06, s * .735)); B.push(at(new THREE.PlaneGeometry(.38, .26).rotateY(Math.PI / 2), 1.005, .26, s * .5)); });
      M.push(at(new THREE.BoxGeometry(.4, .18, .3), -1.85, .32, 0));
      // small front wings either side of the slim nose
      [1, -1].forEach(s => { P.push(at(wing(.3, .04, .42, .3), 2.12, .16, s * .36, -.1)); A.push(at(new THREE.BoxGeometry(.36, .16, .018), 2.0, .18, s * .58)); });
      M.push(rod([-.5, .62, .13], [-.55, .88, 0], .02), rod([-.5, .62, -.13], [-.55, .88, 0], .02));
    } else if (style === "turbo") {
      const na = y >= 1989;
      P.push(loft([{ x: 2.35, w: .08, y0: .12, y1: .2, p: 3 }, { x: 2.0, w: .15, y0: .1, y1: .3, p: 3.4 }, { x: 1.3, w: .23, y0: .08, y1: .44, p: 3.6 }, { x: .6, w: .27, y0: .08, y1: .54, p: 4 }, { x: .05, w: .28, y0: .08, y1: .56, p: 4 }, { x: -.4, w: .27, y0: .08, y1: na ? .66 : .58, p: 4 }, { x: -1.3, w: .2, y0: .1, y1: na ? .52 : .42, p: 3.6 }, { x: -1.95, w: .12, y0: .14, y1: .3, p: 3 }]));
      B.push(at(loft([{ x: .85, w: .02, y0: .52, y1: .56 }, { x: .65, w: .21, y0: .52, y1: .58 }, { x: .05, w: .21, y0: .54, y1: .6 }, { x: -.05, w: .02, y0: .54, y1: .59 }]), 0, .003, 0));
      // long, low sidepods narrowing towards the rear wheels (the coke bottle)
      [1, -1].forEach(s => { P.push(at(loft([{ x: .95, w: .16, y0: .08, y1: .3, p: 5 }, { x: .75, w: .24, y0: .08, y1: .42, p: 5 }, { x: -.4, w: .22, y0: .08, y1: .4, p: 5 }, { x: -1.15, w: .1, y0: .1, y1: .3, p: 4 }]), 0, 0, s * .47)); B.push(at(new THREE.PlaneGeometry(.3, .28).rotateY(Math.PI / 2), .955, .26, s * .5)); });
      if (na) { P.push(loft([{ x: -.25, w: .13, y0: .55, y1: .95, p: 3.4 }, { x: -.5, w: .17, y0: .55, y1: .93, p: 3.6 }, { x: -1.3, w: .1, y0: .45, y1: .55, p: 3 }])); B.push(at(new THREE.CircleGeometry(.11, 16).scale(1, .8, 1).rotateY(Math.PI / 2), -.245, .84, 0)); }
      K.push(at(slab(sym([[2.0, .3], [1.4, .55], [-1.3, .55], [-2.0, .3]]), .03, .01), 0, .04, 0)); // the flat bottom
      // two-element front wing on the nose, with endplates
      [1, -1].forEach(s => { K.push(at(wing(.32, .04, .5, .35), 2.28, .11, s * .36, -.06), at(wing(.18, .028, .46, .4), 2.06, .18, s * .38, -.35)); A.push(at(new THREE.BoxGeometry(.46, .22, .018), 2.12, .16, s * .62)); });
      C.push(at(new THREE.CylinderGeometry(.06, .07, .2, 12).rotateZ(Math.PI / 2), -2.0, .3, 0)); // the wastegate / exhaust
    } else { // v10
      const wide = y >= 2009, grooves = y >= 1998 && y <= 2008, fins = y >= 2004 && y <= 2008;
      P.push(loft([{ x: 2.55, w: .07, y0: .3, y1: .38, p: 3 }, { x: 2.2, w: .12, y0: .3, y1: .5, p: 3.2 }, { x: 1.4, w: .2, y0: .26, y1: .62, p: 3.6 }, { x: .7, w: .25, y0: .14, y1: .66, p: 4 }, { x: .1, w: .27, y0: .1, y1: .66, p: 4 }, { x: -.35, w: .26, y0: .1, y1: .68, p: 4 }, { x: -1.4, w: .16, y0: .14, y1: .5, p: 3.6 }, { x: -2.0, w: .1, y0: .2, y1: .34, p: 3 }]));
      B.push(at(loft([{ x: .82, w: .02, y0: .62, y1: .66 }, { x: .62, w: .21, y0: .62, y1: .7 }, { x: .02, w: .21, y0: .63, y1: .71 }, { x: -.08, w: .02, y0: .63, y1: .7 }]), 0, .003, 0));
      // airbox over the driver's head and the engine cover
      P.push(loft([{ x: -.22, w: .13, y0: .62, y1: 1.0, p: 3.2 }, { x: -.5, w: .17, y0: .6, y1: .98, p: 3.4 }, { x: -1.3, w: .12, y0: .45, y1: .66, p: 3.2 }, { x: -1.9, w: .06, y0: .3, y1: .4, p: 3 }]));
      B.push(at(new THREE.CircleGeometry(.1, 16).scale(1, .85, 1).rotateY(Math.PI / 2), -.215, .87, 0));
      // sidepods with an undercut, bargeboards behind the front wheels, chimneys and winglets in the mid-2000s
      [1, -1].forEach(s => { P.push(at(loft([{ x: .85, w: .14, y0: .16, y1: .44, p: 5 }, { x: .65, w: .23, y0: .14, y1: .52, p: 5 }, { x: -.3, w: .21, y0: .14, y1: .5, p: 5 }, { x: -1.25, w: .08, y0: .14, y1: .3, p: 4 }]), 0, 0, s * .45)); B.push(at(new THREE.PlaneGeometry(.28, .3).rotateY(Math.PI / 2), .855, .32, s * .47));
        K.push(side([[1.15, .08], [.75, .08], [.8, .42], [1.1, .36]], .012, s * .36));
        if (fins) { K.push(at(new THREE.BoxGeometry(.24, .2, .015), -.05, .62, s * .55), side([[.35, .68], [-.1, .68], [-.2, .9], [.25, .82]], .012, s * .38)); } });
      K.push(at(slab(sym([[2.0, .3], [1.3, .55], [-1.3, .55], [-2.0, .3]]), .03, .01), 0, .04, 0));
    }
    // floor plates for the wing-era cars, suspension for all
    const [fx, fz, fR, fW] = E.wf, [rx, rz, rR, rW] = E.wr;
    [[fx, fz, fR], [rx, rz, rR]].forEach(([x, w, R0]) => [1, -1].forEach(s => { const inb = old ? .26 : .24, hy = R0;
      (old ? M : K).push(rod([x + .22, hy + .08, inb * s], [x, hy + .06, (w - .06) * s], .016), rod([x - .22, hy + .06, inb * s], [x, hy + .06, (w - .06) * s], .016), rod([x + .22, hy - .12, inb * s], [x, hy - .1, (w - .06) * s], .016), rod([x - .22, hy - .14, inb * s], [x, hy - .1, (w - .06) * s], .016));
      if (old) M.push(at(new THREE.CylinderGeometry(R0 * .6, R0 * .6, .1, 18).rotateX(Math.PI / 2), x, hy, (w - .1) * s)); // drum brakes
    }));
    [[P, paintM], [A, accM], [B, blk], [M, metal], [C, chrome], [K, carbonM]].forEach(([L, m]) => { if (L.length) mesh(merge(L), m); });
    // ----- the driver: shoulders, arms to the wheel, helmet (open-face with goggles before 1970) -----
    const [hx, hy] = E.helmetAt, suit = new THREE.MeshStandardMaterial({ color: old ? 0xd7dce2 : o.suit || 0x1f2937, roughness: .9 }), helM = new THREE.MeshPhysicalMaterial({ color: o.helmetTex ? 0xffffff : o.helmet || acc, roughness: .25, clearcoat: 1 }); if (o.helmetTex) { const ht = new THREE.CanvasTexture(o.helmetTex); ht.colorSpace = THREE.SRGBColorSpace; helM.map = ht; }
    mesh(at(new THREE.CapsuleGeometry(.14, .18, 4, 10).rotateX(Math.PI / 2).scale(1, .8, 1.25), hx - .05, hy - .32, 0), suit);
    [1, -1].forEach(s => mesh(rod([hx - .02, hy - .3, s * .17], [E.sw[0] - .05, E.sw[1] - .02, s * .14], .04), suit));
    if (old || style === "wing70" && y < 1970) { mesh(at(new THREE.SphereGeometry(.14, 18, 12, 0, Math.PI * 2, 0, Math.PI * .55), hx, hy - .02, 0), helM); mesh(at(new THREE.SphereGeometry(.11, 14, 10).scale(1, 1.05, .95), hx + .01, hy - .06, 0), new THREE.MeshStandardMaterial({ color: 0xd9a77e, roughness: .7 }));
      [1, -1].forEach(s => mesh(at(new THREE.TorusGeometry(.035, .01, 6, 14).rotateY(Math.PI / 2), hx + .1, hy - .02, s * .045), chrome)); }
    else { mesh(at(new THREE.SphereGeometry(.15, 20, 14).scale(1.1, 1, .95), hx, hy, 0), helM); mesh(at(new THREE.SphereGeometry(.152, 20, 8, -.9, 1.8, 1.2, .5).scale(1.1, 1, .95), hx, hy, 0), new THREE.MeshPhysicalMaterial({ color: 0x0b0b10, roughness: .05, metalness: .8, clearcoat: 1 })); }
    // ----- wings: the parts that break off (front-wing halves, rear wing with its flap) -----
    const fw = [1, -1].map(s => { const grp = new THREE.Group(); body.add(grp); const main = new THREE.Group(); grp.add(main); let end = new THREE.Object3D(); grp.add(end);
      if (style === "v10") { const wide = y >= 2009, span = wide ? .86 : .66, y0 = .08, nx = 2.62; mesh(at(wing(.34, .04, span, .4), nx + .06, y0, s * (span / 2 + .04)), carbonM, main); mesh(at(wing(.2, .03, span * .9, .3), nx - .16, y0 + .08, s * (span / 2 + .06), -.32), paintM, main);
        mesh(rod([nx - .15, .1, s * .07], [nx - .2, .34, s * .05], .02), carbonM, main); end = mesh(at(new THREE.BoxGeometry(.6, .24, .02), nx - .16, .15, s * (span + .08)), accM, grp); }
      return { grp, main, end, side: s }; });
    const rw = new THREE.Group(); body.add(rw); const flap = new THREE.Group(); rw.add(flap);
    if (!old) {
      const R = { wing70: [-1.95, 1.08, 1.12, .48], ground78: [-2.05, .92, 1.0, .42], turbo: [-2.2, .95, .98, .42], v10: [-2.25, .96, y >= 2009 ? .75 : .9, .42] }[style], [X, H, span, ch] = R;
      const wm = style === "wing70" || style === "ground78" ? paintM : carbonM;
      mesh(at(wing(ch, .05, span, .5), X + .05, H - .12, 0, -.12), wm, rw);
      flap.position.set(X - ch * .62, H + .02, 0); mesh(at(wing(ch * .55, .035, span, .6), 0, 0, 0), accM, flap);
      [1, -1].forEach(s => mesh(at(new THREE.BoxGeometry(ch + .38, .5, .022), X - ch / 2 + .02, H - .12, s * (span / 2 + .02)), paintM, rw));
      if (style === "wing70") mesh(at(new THREE.BoxGeometry(.14, .6, .05), X, H - .42, 0), metal, rw); else mesh(at(new THREE.BoxGeometry(.24, .42, .05), X + .1, H - .36, 0), carbonM, rw);
      if (style === "turbo" || style === "v10") mesh(at(wing(.22, .03, span * .8, .3), X + .25, .48, 0, -.15), carbonM, rw); // beam wing
    }
    // ----- name and numbers -----
    if (o.name) { const nm = new THREE.MeshStandardMaterial({ map: R.nameTex(o.name), color: lum(col) > .55 ? 0x111111 : 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      const spot = { front50: [.3, .52, .375], rear60: [.65, .36, .292], wing70: [-.35, .3, .67], ground78: [-.1, .27, .735], turbo: [-.1, .25, .71], v10: [-.05, .34, .67] }[style];
      [1, -1].forEach(s => { const d = new THREE.Mesh(new THREE.PlaneGeometry(old ? .9 : 1.1, old ? .12 : .14), nm); d.position.set(spot[0], spot[1], s * spot[2]); if (s < 0) d.rotation.y = Math.PI; body.add(d); }); }
    if (o.num != null) { const rt = tex(cv(128, 128, c => { c.fillStyle = "#fff"; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.fillStyle = "#111"; c.font = "900 76px -apple-system,Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(o.num), 64, 68); }), null, false);
      const rm = new THREE.MeshStandardMaterial({ map: rt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      const spots = { front50: [[1.35, .55, .33], [-1.45, .55, .3]], rear60: [[.95, .36, .265]], wing70: [[.9, .36, .24]], ground78: [[1.0, .34, .215]], turbo: [[1.05, .34, .23]], v10: [[1.3, .48, .195]] }[style];
      spots.forEach(([x, yy, z]) => [1, -1].forEach(s => { const d = new THREE.Mesh(new THREE.CircleGeometry(old ? .15 : .1, 24), rm); d.position.set(x, yy, s * (z + .006)); if (s < 0) d.rotation.y = Math.PI; body.add(d); }));
      if (!old) { const d = new THREE.Mesh(new THREE.CircleGeometry(.11, 24), rm); d.rotation.x = -Math.PI / 2; d.rotation.z = Math.PI / 2; d.position.set(style === "v10" ? 2.0 : 1.6, (style === "v10" ? .56 : .4) + .01, 0); body.add(d); } }
    // ----- wheels: wire wheels with knock-offs in the fifties, alloys after, grooved slicks 1998–2008 -----
    const T = carTemplate(), stripeM = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: .6 }), grooved = style === "v10" && y >= 1998 && y <= 2008;
    const rimM = style === "front50" ? chrome : style === "rear60" ? new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: .8, roughness: .3 }) : T.mats.rim;
    const wheels = [[fx, fz, 1, fR, fW], [fx, -fz, 1, fR, fW], [rx, rz, 0, rR, rW], [rx, -rz, 0, rR, rW]].map(([x, z, f, R0, w]) => {
      const hub = new THREE.Group(); hub.position.set(x, R0, z); g.add(hub); const spin = new THREE.Group(); hub.add(spin); const out = Math.sign(z);
      const ty = new THREE.Mesh(tyreG(R0, w, grooved), T.mats.tyre); ty.castShadow = true; spin.add(ty);
      const rr = style === "front50" ? R0 * .66 : R0 * .62, rim = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, w * .8, 28, 1, true).rotateX(Math.PI / 2), rimM); spin.add(rim);
      if (style === "front50") { const sp = []; for (let k = 0; k < 36; k++) { const a = k / 36 * Math.PI * 2, zz = (k % 2 ? .5 : -.5) * w * .55; sp.push(rod([0, 0, out * w * .25], [Math.cos(a) * rr * .97, Math.sin(a) * rr * .97, zz], .004)); } spin.add(new THREE.Mesh(merge(sp), chrome));
        const ko = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, .06, 3).rotateX(Math.PI / 2), chrome); ko.position.z = out * (w * .45 + .02); spin.add(ko); }
      else { const face = new THREE.Mesh(new THREE.CircleGeometry(rr * .98, 28), new THREE.MeshStandardMaterial({ color: style === "rear60" ? 0xb8913d : 0x2b2e35, metalness: .7, roughness: .35 })); face.position.z = out * (w * .4 - .01); face.rotation.y = out > 0 ? 0 : Math.PI; spin.add(face);
        const nSlot = style === "rear60" ? 4 : 6; for (let k = 0; k < nSlot; k++) { const sl = new THREE.Mesh(new THREE.CircleGeometry(rr * .18, 12), blk); const a = k / nSlot * Math.PI * 2; sl.position.set(Math.cos(a) * rr * .55, Math.sin(a) * rr * .55, out * (w * .4 - .005)); sl.rotation.y = out > 0 ? 0 : Math.PI; spin.add(sl); }
        const nut = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .05, 6).rotateX(Math.PI / 2), chrome); nut.position.z = out * w * .42; spin.add(nut); }
      [1, -1].forEach(sd => { const st = new THREE.Mesh(new THREE.TorusGeometry(R0 * .86, .01, 4, 36), stripeM); st.position.z = sd * (w / 2 + .002); hub.add(st); });
      return { hub, spin, f };
    });
    const rainM = T.mats.rain.clone(); if (!old) mesh(at(new THREE.BoxGeometry(.06, .08, .14), style === "wing70" ? -1.95 : -2.1, .3, 0), rainM);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.3), new THREE.MeshBasicMaterial({ map: R.blobTex(), transparent: true, depthWrite: false, opacity: .55 })); blob.rotation.x = -Math.PI / 2; blob.position.y = .02; g.add(blob);
    g.userData = { body, fw, rw, flap, wheels, stripeM, rainM, paintM, era: style, eye: E.eye, tcam: E.tc, swPos: E.sw };
    return g;
  };
  // the Safety Car: a low grand tourer in silver with the light bar on the roof (no maker's badge)
  R.safetyCar = () => {
    const g = new THREE.Group(), Ph = (c, r, m) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m || .6, clearcoat: 1, clearcoatRoughness: .1 });
    const bodyM = Ph(0xb9bec6, .3), glassM = new THREE.MeshPhysicalMaterial({ color: 0x0c1016, roughness: .05, metalness: .5, clearcoat: 1 }), blk = new THREE.MeshStandardMaterial({ color: 0x0f1012, roughness: .6 });
    const add = (geo, m) => { const x = new THREE.Mesh(geo, m); x.castShadow = true; g.add(x); return x; };
    add(loft([{ x: 2.25, w: .55, y0: .3, y1: .55, p: 3 }, { x: 2.0, w: .9, y0: .22, y1: .72, p: 4 }, { x: 1.2, w: .97, y0: .2, y1: .8, p: 5 }, { x: 0, w: .98, y0: .2, y1: .82, p: 5 }, { x: -1.4, w: 1.0, y0: .22, y1: .88, p: 5 }, { x: -2.0, w: .92, y0: .26, y1: .86, p: 4 }, { x: -2.2, w: .7, y0: .34, y1: .78, p: 3 }]), bodyM);
    add(loft([{ x: .95, w: .7, y0: .78, y1: .8, p: 4 }, { x: .4, w: .72, y0: .78, y1: 1.2, p: 4 }, { x: -.4, w: .72, y0: .8, y1: 1.24, p: 4 }, { x: -1.5, w: .7, y0: .84, y1: .95, p: 4 }]), glassM);
    const bar = new THREE.Group(); bar.position.set(-.15, 1.27, 0); g.add(bar);
    const base = new THREE.Mesh(new THREE.BoxGeometry(.3, .07, 1.1), blk); bar.add(base);
    const lamps = [-.38, -.13, .13, .38].map((z, i) => { const l = new THREE.Mesh(new THREE.BoxGeometry(.26, .1, .22), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x664400 : 0x003311, emissive: i % 2 ? 0xffa500 : 0x20ff60, emissiveIntensity: 0 })); l.position.set(0, .07, z); bar.add(l); return l; });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .22), new THREE.MeshStandardMaterial({ map: tex(cv(512, 72, c => { c.fillStyle = "#e5e7eb"; c.fillRect(0, 0, 512, 72); c.fillStyle = "#111"; c.font = "900 italic 48px -apple-system,Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("SAFETY CAR", 256, 38); }), null, false), roughness: .5 }));
    [1, -1].forEach(s => { const d = sign.clone(); d.position.set(-.2, .52, s * 1.005); if (s < 0) d.rotation.y = Math.PI; g.add(d); });
    const wheels = [[1.45, .86], [1.45, -.86], [-1.35, .88], [-1.35, -.88]].map(([x, z]) => { const w = new THREE.Group(); w.position.set(x, .34, z); g.add(w); const t = new THREE.Mesh(tyreG(.34, .28), new THREE.MeshStandardMaterial({ color: 0x141414, roughness: .9 })); w.add(t); const r = new THREE.Mesh(new THREE.CircleGeometry(.23, 20), new THREE.MeshStandardMaterial({ color: 0x2b2e35, metalness: .8, roughness: .3 })); r.position.z = Math.sign(z) * .141; r.rotation.y = z > 0 ? 0 : Math.PI; w.add(r); return w; });
    [1, -1].forEach(s => { const hl = new THREE.Mesh(new THREE.BoxGeometry(.05, .08, .3), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.5 })); hl.position.set(2.18, .55, s * .55); g.add(hl); const tl = new THREE.Mesh(new THREE.BoxGeometry(.05, .06, .4), new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1010, emissiveIntensity: 2 })); tl.position.set(-2.2, .72, s * .55); g.add(tl); });
    g.userData = { lamps, wheels }; return g;
  };
  R.eraStyle = y => !y || y >= 2017 ? "modern" : y >= 1994 ? "v10" : y >= 1983 ? "turbo" : y >= 1977 ? "ground78" : y >= 1968 ? "wing70" : y >= 1959 ? "rear60" : "front50";
  // a wheel off the car (the pit crew carries these): tyre + rim + compound stripe, optionally in a tyre blanket
  R.looseWheel = (front, stripe, blanket) => {
    const T = carTemplate(), g = new THREE.Group(), w = front ? .155 : .2;
    const ty = new THREE.Mesh(front ? T.tyreF : T.tyreR, T.mats.tyre); ty.castShadow = true; g.add(ty);
    const rim = new THREE.Mesh(T.rim, T.mats.rim); g.add(rim);
    const sm = new THREE.MeshStandardMaterial({ color: stripe, roughness: .6 });
    [1, -1].forEach(sd => { const st = new THREE.Mesh(T.stripe, sm); st.position.z = sd * (w + .002); g.add(st); });
    let bl = null;
    if (blanket) { bl = new THREE.Mesh(new THREE.CylinderGeometry(.385, .385, w * 2 + .06, 24, 1, true), new THREE.MeshStandardMaterial({ color: blanket, roughness: .95, side: THREE.DoubleSide })); bl.rotation.x = Math.PI / 2; bl.castShadow = true; g.add(bl); }
    g.userData = { stripeM: sm, blanket: bl }; return g;
  };
  // ---------- pit crew: an articulated mechanic in team fireproofs and helmet ----------
  // Faces +z. Joints rotate about x (forward is negative for legs and arms, positive for leaning the spine forward).
  const POSES = {
    stand:  { y: 0, sp: 0, lh: 0, lk: 0, rh: 0, rk: 0, ls: .05, le: -.15, rs: .05, re: -.15, la: .1, ra: -.1 },
    squat:  { y: -.32, sp: .45, lh: -1.0, lk: 1.75, rh: -1.0, rk: 1.75, ls: -.9, le: -.5, rs: -.9, re: -.5, la: .15, ra: -.15 },
    kneel:  { y: -.38, sp: .3, lh: -1.45, lk: 1.45, rh: -.12, rk: 1.55, ls: -1.15, le: -.35, rs: -1.15, re: -.35, la: .2, ra: -.2 },
    gun:    { y: -.38, sp: .4, lh: -1.45, lk: 1.45, rh: -.12, rk: 1.55, ls: -1.35, le: -.15, rs: -1.35, re: -.15, la: .12, ra: -.12 },
    carry:  { y: -.06, sp: .1, lh: -.25, lk: .45, rh: -.25, rk: .45, ls: -.85, le: -.75, rs: -.85, re: -.75, la: .35, ra: -.35 },
    pull:   { y: -.2, sp: -.15, lh: -.7, lk: .9, rh: .2, rk: .5, ls: -1.1, le: -.2, rs: -1.1, re: -.2, la: .3, ra: -.3 },
    jack:   { y: 0, sp: -.12, lh: -.35, lk: .2, rh: .25, rk: .1, ls: -.75, le: -.25, rs: -.75, re: -.25, la: .1, ra: -.1 },
    lift:   { y: -.05, sp: -.32, lh: -.55, lk: .45, rh: .35, rk: .2, ls: -.45, le: -.1, rs: -.45, re: -.1, la: .1, ra: -.1 },
    hold:   { y: -.25, sp: .65, lh: -.8, lk: 1.3, rh: -.8, rk: 1.3, ls: -1.25, le: -.1, rs: -1.25, re: -.1, la: .25, ra: -.25 },
    cheer:  { y: 0, sp: -.08, lh: 0, lk: 0, rh: 0, rk: 0, ls: -2.85, le: -.25, rs: -2.85, re: -.25, la: .25, ra: -.25 },
    point:  { y: 0, sp: 0, lh: 0, lk: 0, rh: 0, rk: 0, ls: .05, le: -.15, rs: -1.6, re: -.05, la: .1, ra: -.1 }
  };
  R.crewman = (col, acc) => {
    if (!cache.crew) {
      const cap = (r, l) => { const g = new THREE.CapsuleGeometry(r, l, 3, 8); g.translate(0, -l / 2 - r * .3, 0); return g; };
      const torso = new THREE.CapsuleGeometry(.16, .3, 4, 10); torso.scale(1.08, 1, .7); torso.translate(0, .3, 0);
      const yoke = new THREE.CapsuleGeometry(.165, .05, 4, 10); yoke.scale(1.1, 1, .73); yoke.translate(0, .47, 0);
      const pelvis = new THREE.CapsuleGeometry(.14, .08, 3, 10); pelvis.scale(1.1, 1, .72);
      const helmet = new THREE.SphereGeometry(.135, 16, 12); helmet.scale(1, 1.08, 1.12); helmet.translate(0, .72, .01);
      const visor = new THREE.SphereGeometry(.139, 16, 6, Math.PI / 2 - 1.0, 2.0, 1.2, .55); visor.scale(1, 1.08, 1.12); visor.translate(0, .72, .015);
      const boot = new THREE.BoxGeometry(.11, .08, .26); boot.translate(0, -.48, .05);
      const hand = new THREE.SphereGeometry(.048, 8, 6); hand.translate(0, -.3, 0);
      cache.crew = { torso, yoke, pelvis, helmet, visor, upper: cap(.05, .21), fore: cap(.043, .2), thigh: cap(.07, .31), shin: cap(.058, .31), boot, hand,
        dark: new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: .85 }), visM: new THREE.MeshPhysicalMaterial({ color: 0x08090c, roughness: .05, metalness: .9 }), mats: {} };
    }
    const C = cache.crew, M = k => C.mats[k] || (C.mats[k] = new THREE.MeshStandardMaterial({ color: k, roughness: .72 }));
    const suit = M(col), accM = M(acc), root = new THREE.Group(), mesh = (geo, mat, par) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; par.add(m); return m; };
    const pelvis = new THREE.Group(); pelvis.position.y = .96; root.add(pelvis); mesh(C.pelvis, suit, pelvis);
    const spine = new THREE.Group(); spine.position.y = .05; pelvis.add(spine); mesh(C.torso, suit, spine); mesh(C.yoke, accM, spine); mesh(C.helmet, accM, spine); mesh(C.visor, C.visM, spine);
    const arm = sd => { const sh = new THREE.Group(); sh.position.set(.25 * sd, .5, 0); spine.add(sh); mesh(C.upper, suit, sh); const el = new THREE.Group(); el.position.y = -.3; sh.add(el); mesh(C.fore, suit, el); mesh(C.hand, C.dark, el); const h = new THREE.Object3D(); h.position.y = -.31; el.add(h); return [sh, el, h]; };
    const leg = sd => { const hp = new THREE.Group(); hp.position.set(.1 * sd, -.02, 0); pelvis.add(hp); mesh(C.thigh, suit, hp); const kn = new THREE.Group(); kn.position.y = -.43; hp.add(kn); mesh(C.shin, suit, kn); mesh(C.boot, C.dark, kn); return [hp, kn]; };
    const [ls, le, lhand] = arm(1), [rs, re, rhand] = arm(-1), [lh, lk] = leg(1), [rh, rk] = leg(-1);
    return { root, pelvis, spine, ls, le, rs, re, lh, lk, rh, rk, lhand, rhand, cur: Object.assign({}, POSES.stand), ph: Math.random() * 6 };
  };
  // ease a crewman towards a pose; "run"/"walk" are cycles; jitter shakes the arms (wheel gun)
  R.crewPose = (m, name, dt, o = {}) => {
    const k = 1 - Math.exp(-dt * (o.speed || 12)), c = m.cur;
    let P = POSES[name] || POSES.stand;
    if (name === "run" || name === "walk") {
      const f = name === "run" ? 11 : 6.5, a = name === "run" ? .75 : .42; m.ph += dt * f; const s = Math.sin(m.ph);
      P = { y: -Math.abs(Math.cos(m.ph)) * (name === "run" ? .05 : .02), sp: name === "run" ? .22 : .05, lh: -s * a, lk: Math.max(0, -Math.cos(m.ph)) * a * 1.4 + .1, rh: s * a, rk: Math.max(0, Math.cos(m.ph)) * a * 1.4 + .1,
        ls: s * a * .9, le: -.5 - (name === "run" ? .5 : 0), rs: -s * a * .9, re: -.5 - (name === "run" ? .5 : 0), la: .12, ra: -.12 };
      if (o.carry) Object.assign(P, { ls: -.85, le: -.75, rs: -.85, re: -.75, la: .35, ra: -.35 });
    }
    for (const key in P) c[key] += (P[key] - c[key]) * (name === "run" || name === "walk" ? Math.min(1, k * 2) : k);
    const j = o.jitter ? Math.sin(performance.now() * .06 + m.ph) * .05 : 0;
    m.pelvis.position.y = .96 + c.y; m.spine.rotation.x = c.sp; m.lh.rotation.x = c.lh; m.lk.rotation.x = c.lk; m.rh.rotation.x = c.rh; m.rk.rotation.x = c.rk;
    m.ls.rotation.x = c.ls + j; m.le.rotation.x = c.le; m.rs.rotation.x = c.rs - j; m.re.rotation.x = c.re; m.ls.rotation.z = c.la; m.rs.rotation.z = c.ra;
  };
  // wooded hillside: dark canopy blobs over fields, seen from far away
  R.forest = () => cache.forest || (cache.forest = (() => {
    const W = 512, n = noiseField(W, W, [[64, .45], [16, .3], [4, .25]], 21);
    const c = cv(W, W, (x) => { const im = x.createImageData(W, W);
      for (let i = 0; i < W * W; i++) { const v = n[i], tree = v > .5, k = tree ? .55 + (v - .5) * 1.4 : .85 + v * .3;
        im.data[i * 4] = (tree ? 46 : 96) * k; im.data[i * 4 + 1] = (tree ? 74 : 128) * k; im.data[i * 4 + 2] = (tree ? 40 : 62) * k; im.data[i * 4 + 3] = 255; }
      x.putImageData(im, 0, 0); });
    return tex(c, [6, 2]);
  })());
  // a pit mechanic in fireproofs and helmet (simple, so every team's box can have a crew)
  R.mechanic = col => {
    if (!cache.mech) {
      const at2 = (g, x, y, z) => { g.translate(x, y, z); return g; }, M = X().mergeGeometries;
      const suit = M([at2(new THREE.BoxGeometry(.42, .62, .26), 0, 1.22, 0), at2(new THREE.CapsuleGeometry(.07, .5, 3, 6), -.27, 1.15, .06), at2(new THREE.CapsuleGeometry(.07, .5, 3, 6), .27, 1.15, .06), at2(new THREE.BoxGeometry(.4, .18, .24), 0, .86, 0)]);
      const dark = M([at2(new THREE.CapsuleGeometry(.09, .62, 3, 6), -.11, .45, 0), at2(new THREE.CapsuleGeometry(.09, .62, 3, 6), .11, .45, 0), at2(new THREE.BoxGeometry(.13, .08, .26), -.11, .04, .05), at2(new THREE.BoxGeometry(.13, .08, .26), .11, .04, .05)]);
      const head = new THREE.SphereGeometry(.15, 14, 10); head.scale(1, 1.08, 1.05); head.translate(0, 1.7, 0);
      const visor = new THREE.SphereGeometry(.152, 14, 6, -.9, 1.8, 1.25, .5); visor.translate(0, 1.7, 0);
      cache.mech = { suit, dark, head, visor, darkM: new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: .8 }), visorM: new THREE.MeshPhysicalMaterial({ color: 0x0b0b10, roughness: .05, metalness: .8 }), mats: {} };
    }
    const C = cache.mech, g = new THREE.Group(), m = C.mats[col] || (C.mats[col] = new THREE.MeshStandardMaterial({ color: col, roughness: .7 }));
    [[C.suit, m], [C.dark, C.darkM], [C.head, m], [C.visor, C.visorM]].forEach(([geo, mat]) => { const x = new THREE.Mesh(geo, mat); x.castShadow = true; g.add(x); });
    return g;
  };
  R.blankTex = () => cache.blank || (cache.blank = tex(cv(4, 4, () => {}), null, false));
  R.blobTex = () => cache.blob || (cache.blob = tex(cv(64, 64, c => { const gr = c.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, "rgba(0,0,0,.9)"); gr.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); })));

  // ---------- footballers: a motion-captured rig, dressed in the kit by a shader ----------
  let playerGLTF = null, loading = null;
  R.playerReady = () => !!playerGLTF;
  R.loadPlayer = () => loading || (loading = new Promise((ok) => {
    if (!window.GP_PLAYER_GLB || !X()) return ok(null);
    try {
      const bin = atob(window.GP_PLAYER_GLB), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      new (X().GLTFLoader)().parse(buf.buffer, "", g => { playerGLTF = g; ok(g); }, () => ok(null));
    } catch (e) { ok(null); }
  }));
  const KIT_FRAG = `
    vec3 kc = uShirt; float ax = abs(vBind.x);
    if (vBind.y < .085) kc = uBoots;
    else if (vBind.y < .5) kc = uSocks;
    else if (vBind.y < .6) kc = uSkin;
    else if (vBind.y < .95) kc = uShorts;
    else if (vBind.y > 1.52 && ax < .17) { kc = uSkin; if (vBind.y > 1.71 && vBind.z < .1) kc = uHair; if (vBind.y > 1.63 && vBind.y < 1.67 && vBind.z > .085 && ax > .02 && ax < .06) kc = vec3(.03); }
    else if (vBind.y > 1.22 && ax > .42) kc = ax > .66 ? uHands : uSkin;
    if (vBind.z < -.05 && vBind.y > 1.02 && vBind.y < 1.44 && ax < .17 && vBind.y < 1.52) { vec4 t = texture2D(uNum, vec2((.17 - vBind.x) / .34, (vBind.y - 1.02) / .42)); kc = mix(kc, uInk, t.a); }
    if (vBind.z > .07 && vBind.y > 1.2 && vBind.y < 1.36 && vBind.x > .03 && vBind.x < .15) { vec4 t = texture2D(uNum, vec2((vBind.x - .03) / .12 * .5 + .25, (vBind.y - 1.2) / .16 * .7)); kc = mix(kc, uInk, t.a * step(.3, (vBind.y - 1.2) / .16)); }
    vec4 diffuseColor = vec4( kc, opacity );`;
  function kitMaterial(k) {
    const m = new THREE.MeshStandardMaterial({ roughness: .72, metalness: 0 });
    const u = {}; ["Shirt", "Shorts", "Socks", "Skin", "Hair", "Boots", "Hands", "Ink"].forEach(n => u["u" + n] = { value: new THREE.Color(k[n.toLowerCase()]) });
    u.uNum = { value: k.num };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = "varying vec3 vBind;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvBind = position;");
      sh.fragmentShader = "varying vec3 vBind;\nuniform vec3 uShirt, uShorts, uSocks, uSkin, uHair, uBoots, uHands, uInk;\nuniform sampler2D uNum;\n" + sh.fragmentShader.replace("vec4 diffuseColor = vec4( diffuse, opacity );", KIT_FRAG);
    };
    m.customProgramCacheKey = () => "kit2";
    m.userData.u = u;
    return m;
  }
  function numTex(name, num) {
    return tex(cv(128, 128, c => { c.fillStyle = "#fff"; c.textAlign = "center"; c.font = "800 15px -apple-system,Helvetica,Arial"; c.fillText(String(name).toUpperCase().slice(0, 12), 64, 18); c.font = "800 70px -apple-system,Helvetica,Arial"; c.fillText(num, 64, 104); }), null, false);
  }
  const SKIN = ["#f1c7a5", "#e0ac69", "#c68b59", "#8d5524", "#5c3a1e"], HAIR = ["#1f1308", "#3b2a1a", "#0b0b0b", "#a16207", "#6b4423", "#d6c3a0"];
  R.player = (p, kit) => {
    if (!playerGLTF) return null;
    const root = X().SkeletonUtils.clone(playerGLTF.scene), h = (p.id ? [...String(p.id)].reduce((a, c) => a + c.charCodeAt(0), 0) : Math.random() * 99) | 0;
    const ink = lum(kit.shirt) > .6 ? "#111827" : "#f8fafc";
    const kitDef = { shirt: kit.shirt, shorts: kit.shorts, socks: kit.socks || kit.shorts, skin: SKIN[h % 5], hair: HAIR[(h >> 2) % 6], boots: ["#111827", "#f8fafc", "#f97316", "#22d3ee", "#facc15"][(h >> 1) % 5], hands: kit.gk ? "#f8fafc" : SKIN[h % 5], ink };
    // the body gets the name and number; the joint pieces don't
    const mat = kitMaterial(Object.assign({}, kitDef, { num: numTex(p.short || "", p.num || "") })), jmat = kitMaterial(Object.assign({}, kitDef, { num: R.blankTex() }));
    root.traverse(o => { if (o.isMesh) { o.material = /Joints/.test(o.name) ? jmat : mat; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    const s = .96 + (h % 9) * .01; root.scale.setScalar(s);
    const mixer = new THREE.AnimationMixer(root), clip = n => playerGLTF.animations.find(a => a.name === n);
    const act = {}; ["idle", "walk", "run"].forEach(n => { const a = mixer.clipAction(clip(n)); a.play(); a.setEffectiveWeight(n === "idle" ? 1 : 0); act[n] = a; });
    const bone = n => root.getObjectByName("mixamorig" + n);
    const wrap = new THREE.Group(); wrap.add(root);
    return { root: wrap, body: root, mixer, act, mat, bones: { rLeg: bone("RightUpLeg"), lLeg: bone("LeftUpLeg"), rKnee: bone("RightLeg"), lArm: bone("LeftArm"), rArm: bone("RightArm"), spine: bone("Spine1"), hips: bone("Hips") } };
  };
  // blend idle / walk / run by speed (m/s)
  R.animate = (P, speed, dt) => {
    const w = { idle: THREE.MathUtils.clamp(1 - speed / 1.2, 0, 1), walk: THREE.MathUtils.clamp(speed < 2.8 ? speed / 1.2 : 1 - (speed - 2.8) / 1.4, 0, 1), run: THREE.MathUtils.clamp((speed - 2.8) / 1.4, 0, 1) };
    const sum = w.idle + w.walk + w.run || 1;
    P.act.idle.setEffectiveWeight(w.idle / sum); P.act.walk.setEffectiveWeight(w.walk / sum); P.act.run.setEffectiveWeight(w.run / sum);
    P.act.walk.timeScale = THREE.MathUtils.clamp(speed / 1.5, .5, 1.8); P.act.run.timeScale = THREE.MathUtils.clamp(speed / 5.6, .7, 1.5);
    P.mixer.update(dt);
  };
  // get the players ready in the background a moment after the app opens
  setTimeout(() => { try { if (R.on()) R.loadPlayer(); } catch (e) {} }, 1200);
  R.ballTex = () => cache.ball || (cache.ball = tex(cv(512, 256, c => {
    c.fillStyle = "#f6f7f9"; c.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 14; i++) { const x = (i % 7) * 73 + (i > 6 ? 36 : 0), y = i > 6 ? 180 : 76; c.fillStyle = i % 3 ? "#1f2937" : "#e11d48"; c.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 - Math.PI / 2; c.lineTo(x + Math.cos(a) * 22, y + Math.sin(a) * 26); } c.fill(); }
    c.strokeStyle = "rgba(0,0,0,.12)"; c.lineWidth = 2; for (let x = 0; x < 512; x += 37) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 20, 256); c.stroke(); }
  })));
})();
