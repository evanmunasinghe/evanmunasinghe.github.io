// Space mode: each <section> in <main> is a planet; a rocket flies between them and the section
// opens in the glass panel. Only runs when the inline script in index.html set html.space
// (WebGL available, no reduced motion, no ?text). Anything that goes wrong falls back to the plain page.
import * as THREE from "three";

const root = document.documentElement;

function bail() {
  root.classList.remove("space", "ready");
  document.querySelectorAll(".space-only").forEach((el) => el.remove());
}

// Look of each planet, keyed by section id. cut = height thresholds for the three colours;
// sea = height below which the surface is flattened into an ocean (-9: no ocean).
const LOOKS = {
  home:         { name: "Home",         r: 3,   cols: ["#2F8F9D", "#7DB85A", "#EEF1F5"], cut: [0, .32],    sea: 0,   glow: "#7FD1C7", deco: "home" },
  about:        { name: "About",        r: 2.4, cols: ["#B3643A", "#E0A96D", "#F4DDB0"], cut: [-.12, .22], sea: -9,  glow: "#F0B27A", deco: "about" },
  skills:       { name: "Skills",       r: 2.8, cols: ["#40388A", "#7262C8", "#C9BBFF"], cut: [-.1, .25],  sea: -9,  glow: "#A893FF", deco: "skills" },
  experience:   { name: "Experience",   r: 3.3, cols: ["#1F5C78", "#5FA8C8", "#EEF6FA"], cut: [.05, .3],   sea: .05, glow: "#8CCBEA", deco: "experience" },
  certificates: { name: "Certificates", r: 2.3, cols: ["#8A6A2A", "#E3B04B", "#FFF1C9"], cut: [-.1, .25],  sea: -9,  glow: "#F4CF57", deco: "rocks" },
  projects:     { name: "Projects",     r: 3,   cols: ["#6E3227", "#D2563E", "#F5B638"], cut: [-.12, .22], sea: -9,  glow: "#F08A5D", deco: "projects" },
  contact:      { name: "Contact",      r: 2.6, cols: ["#245B57", "#4F8F3A", "#B9D97A"], cut: [-.02, .3],  sea: -.02, glow: "#9CD67A", deco: "contact" },
};

const Y = new THREE.Vector3(0, 1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function init() {
  const main = document.querySelector("main");
  const planets = [...main.querySelectorAll(":scope > section[id]")]
    .filter((s) => LOOKS[s.id])
    .map((el, i) => ({ el, id: el.id, i, ...LOOKS[el.id], center: V(i * 26, Math.sin(i * 1.9) * 5, -Math.abs(Math.sin(i * 1.3)) * 14 - (i % 2) * 6) }));
  const idOf = (hash) => planets.findIndex((p) => "#" + p.id === hash);

  // ---------- renderer, camera, scene ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.domElement.id = "space";
  renderer.domElement.className = "space-only";
  renderer.domElement.setAttribute("aria-hidden", "true");
  document.body.prepend(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(38, 1, .1, 3000);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0E0C1F");
  const mid = planets.reduce((s, p) => s.add(p.center), V()).multiplyScalar(1 / planets.length);

  const sunPos = mid.clone().add(V(-320, 160, -520));
  scene.add(new THREE.HemisphereLight("#9AA6E8", "#3A2A4A", 1.1));
  // Key light from the camera side (upper left) so we see the day side; the sun behind adds a warm rim.
  const key = new THREE.DirectionalLight("#FFF1DC", 2.6);
  key.position.copy(mid).add(V(-220, 260, 420));
  const rim = new THREE.DirectionalLight("#FFB070", 1.6);
  rim.position.copy(sunPos);
  key.target.position.copy(mid);
  rim.target = key.target;
  scene.add(key, rim, key.target);

  const glowTex = makeGlowTexture();
  const glow = (color, scale, opacity, pos) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    s.scale.setScalar(scale);
    if (pos) s.position.copy(pos);
    return s;
  };
  scene.add(glow("#FFB347", 320, .9, sunPos), glow("#FFF4E0", 70, 1, sunPos));
  scene.add(glow("#5B3FA8", 1100, .35, mid.clone().add(V(-100, -80, -900))));
  scene.add(glow("#EA7A12", 800, .16, mid.clone().add(V(600, 200, -700))));
  scene.add(glow("#2F8F9D", 700, .14, mid.clone().add(V(-700, -150, -200))));
  scene.add(makeStars(mid));

  const rand = mulberry32(7);

  // Faint dotted route through the planets.
  const route = new THREE.CatmullRomCurve3(planets.map((p) => p.center));
  const routeLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(route.getPoints(planets.length * 40)),
    new THREE.LineDashedMaterial({ color: "#F1E6D2", dashSize: .5, gapSize: .9, transparent: true, opacity: .18 }));
  routeLine.computeLineDistances();
  scene.add(routeLine);

  // ---------- planets ----------
  const updaters = [];
  const clickTargets = [];
  for (const p of planets) {
    p.group = new THREE.Group();
    p.group.position.copy(p.center);
    p.spin = new THREE.Group();
    p.spinSpeed = .05 + rand() * .05;
    const { mesh, surface, height } = buildPlanet(p, rand);
    mesh.userData.planet = p.i;
    clickTargets.push(mesh);
    p.spin.add(mesh);
    p.group.add(p.spin, glow(p.glow, p.r * 3.6, .55));
    p.top = surface(Y);                       // the north pole stays still while the planet spins: the rocket lands there
    decorate(p, surface, height, rand, updaters);
    scene.add(p.group);
  }

  // ---------- rocket + exhaust ----------
  const rocket = buildRocket();
  scene.add(rocket.group);
  const exhaust = makeExhaust();
  scene.add(exhaust.points);

  // ---------- DOM: dock, planet labels ----------
  const dock = document.createElement("nav");
  dock.className = "dock space-only";
  dock.setAttribute("aria-label", "Planets");
  dock.innerHTML = `
    <button type="button" class="dock-step" data-step="-1" aria-label="Previous planet">&lsaquo;</button>
    <ol>${planets.map((p) => `<li><a href="#${p.id}" style="--c:${p.glow}"><i></i><span>${p.name}</span></a></li>`).join("")}</ol>
    <button type="button" class="dock-step" data-step="1" aria-label="Next planet">&rsaquo;</button>
    <a class="dock-fast" href="?text" title="Skip the ride: the whole portfolio on one scrolling page">Fast track</a>
    <p class="sr-only" aria-live="polite"></p>`;
  document.querySelector(".nav").after(dock); // before <main> in tab order
  const dockLinks = [...dock.querySelectorAll("ol a")];
  const status = dock.querySelector("[aria-live]");
  const fast = dock.querySelector(".dock-fast");
  dock.querySelectorAll(".dock-step").forEach((b) => b.addEventListener("click", () => step(+b.dataset.step)));

  const labelBox = document.createElement("div");
  labelBox.className = "planet-labels space-only";
  labelBox.setAttribute("aria-hidden", "true");
  labelBox.innerHTML = planets.map((p) => `<a href="#${p.id}" tabindex="-1">${p.name}</a>`).join("");
  document.body.append(labelBox);
  const labels = [...labelBox.children];

  // Skill cards light up their crystal on the Skills planet.
  document.querySelectorAll("#skills .card").forEach((card, k) => {
    card.addEventListener("pointerenter", () => planets.forEach((p) => p.crystals?.[k] && (p.crystals[k].userData.hot = 1)));
    card.addEventListener("pointerleave", () => planets.forEach((p) => p.crystals?.[k] && (p.crystals[k].userData.hot = 0)));
  });

  // ---------- navigation ----------
  let cur = Math.max(0, idOf(location.hash));
  let flight = null, pending = null;
  const markDock = (i) => dockLinks.forEach((a, k) => (k === i ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));

  function showSection(i) {
    planets.forEach((p) => p.el.classList.toggle("current", p.i === i));
    markDock(i);
    fast.href = `?text#${planets[i].id}`;
    main.scrollTop = 0;
  }

  function go(i) {
    if (i < 0) return;
    if (flight) { pending = i; return; }
    if (i === cur) return;
    const a = planets[cur], b = planets[i];
    const A = a.center.clone().add(V(0, a.top, 0)), B = b.center.clone().add(V(0, b.top, 0));
    const lift = 8 + A.distanceTo(B) * .12;
    flight = {
      from: cur, to: i, t: 0, dur: 1.7 + A.distanceTo(B) * .018,
      curve: new THREE.CubicBezierCurve3(A, A.clone().add(V(0, lift, 0)), B.clone().add(V(0, lift, 0)), B),
    };
    main.classList.add("away");
    markDock(i);
    status.textContent = `Flying to ${b.name}`;
  }

  function land() {
    cur = flight.to;
    flight = null;
    showSection(cur);
    main.classList.remove("away");
    status.textContent = `Arrived at ${planets[cur].name}`;
    exhaust.burst(rocket.group.position);
    if (pending !== null) { const n = pending; pending = null; go(n); }
  }

  const step = (d) => { location.hash = planets[(Math.max(0, (pending ?? flight?.to ?? cur)) + d + planets.length) % planets.length].id; };

  addEventListener("hashchange", () => go(idOf(location.hash)));
  addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.("main, input, select, textarea")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
  });

  // Click a planet to fly there.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), mouse = new THREE.Vector2();
  const pick = (e) => {
    ndc.set(e.clientX / W * 2 - 1, -(e.clientY / H) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(clickTargets, false)[0]?.object.userData.planet;
  };
  let downAt = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const i = pick(e);
    if (i !== undefined) location.hash = planets[i].id;
  });
  addEventListener("pointermove", (e) => {
    mouse.set(e.clientX / W * 2 - 1, -(e.clientY / H) * 2 + 1);
    if (e.target === renderer.domElement) renderer.domElement.style.cursor = pick(e) !== undefined ? "pointer" : "";
  });

  // ---------- layout: keep the planet in the space the panel leaves free ----------
  let W = 0, H = 0, ox = 0, oy = 0, distK = 7;
  function layout() {
    W = innerWidth; H = innerHeight;
    renderer.setSize(W, H);
    camera.aspect = W / H;
    const m = main.getBoundingClientRect();
    const top = 64, bottom = H - dock.getBoundingClientRect().top + 8;
    const sheet = m.left < W * .2; // narrow screens: the panel is a bottom sheet
    const free = sheet ? { x: 0, w: W, y: top, h: Math.max(120, m.top - top) } : { x: 0, w: m.left, y: top, h: H - top - bottom };
    ox = W / 2 - (free.x + free.w / 2);
    oy = H / 2 - (free.y + free.h / 2);
    const size = Math.min(.44 * H, .6 * free.w, .62 * free.h); // planet diameter in px
    distK = H / (size * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }
  addEventListener("resize", layout);

  const VIEW = V(.12, .36, 1).normalize();
  const framing = (p) => ({ pos: p.center.clone().addScaledVector(VIEW, p.r * distK).add(V(0, p.r * .15, 0)), look: p.center.clone().add(V(0, p.r * .15, 0)) });

  // ---------- start ----------
  showSection(cur);
  layout();
  rocket.group.position.copy(planets[cur].center).add(V(0, planets[cur].top, 0));
  const start = framing(planets[cur]);
  camera.position.copy(start.pos);
  const look = start.look.clone();

  const clock = new THREE.Clock();
  const goalPos = V(), goalLook = V(), tan = V(), q = new THREE.Quaternion(), upright = new THREE.Quaternion();
  const ease = (u) => (u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const proj = V();

  function frame() {
    const dt = Math.min(clock.getDelta(), .1), t = clock.elapsedTime;
    for (const p of planets) p.spin.rotation.y += dt * p.spinSpeed;
    for (const u of updaters) u(t, dt);

    let center = 1; // 1 = planet framed beside the panel, 0 = centred (mid-flight)
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.dur);
      const e = ease(flight.t);
      flight.curve.getPoint(e, rocket.group.position);
      flight.curve.getTangent(Math.min(e, .999), tan);
      q.setFromUnitVectors(Y, tan).slerp(upright, smooth(.62, .93, e)); // turn upright to land tail-first
      rocket.group.quaternion.copy(q);
      const a = framing(planets[flight.from]), b = framing(planets[flight.to]);
      const arc = Math.sin(Math.PI * e);
      goalPos.lerpVectors(a.pos, b.pos, e).add(V(0, arc * 6, arc * 10));
      goalLook.lerpVectors(a.look, b.look, e).lerp(rocket.group.position, arc * .7);
      center = 1 - arc;
      rocket.flame.visible = true;
      rocket.flame.scale.set(1, .8 + Math.random() * .5, 1);
      for (let k = 0; k < 3; k++) exhaust.emit(rocket.group.localToWorld(proj.set(0, -.2, 0)), tan);
      if (flight.t >= 1) land();
    } else {
      rocket.flame.visible = false;
      rocket.group.quaternion.identity();
      const f = framing(planets[cur]);
      goalPos.copy(f.pos).add(V(Math.sin(t * .21) * .5 + mouse.x * .8, Math.sin(t * .27) * .3 + mouse.y * .5, 0));
      goalLook.copy(f.look);
    }
    const k = 1 - Math.exp(-dt * 4);
    camera.position.lerp(goalPos, k);
    look.lerp(goalLook, k);
    camera.lookAt(look);
    camera.setViewOffset(W, H, ox * center, oy * center, W, H);
    exhaust.update(dt);

    planets.forEach((p, i) => {
      proj.copy(p.center).y -= p.r * 1.3;
      proj.project(camera);
      const hide = proj.z > 1 || (!flight && i === cur) || (flight && i === flight.to);
      labels[i].style.opacity = hide ? 0 : 1;
      labels[i].style.pointerEvents = hide ? "none" : "";
      labels[i].style.transform = `translate(${(proj.x + 1) / 2 * W}px, ${(1 - proj.y) / 2 * H}px) translate(-50%, 0)`;
    });

    renderer.render(scene, camera);
  }

  renderer.setAnimationLoop(frame);
  document.addEventListener("visibilitychange", () => {
    renderer.setAnimationLoop(document.hidden ? null : frame);
    clock.getDelta(); // don't count the hidden time as one big frame
  });
  renderer.domElement.addEventListener("webglcontextlost", bail);
  requestAnimationFrame(() => root.classList.contains("space") && root.classList.add("ready"));
}

// ---------- builders ----------
function mulberry32(a) {
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth bumpy "continents": a sum of sine waves in random directions, roughly in [-1, 1].
function makeNoise(rand) {
  const waves = Array.from({ length: 8 }, (_, k) => ({ d: V(rand() - .5, rand() - .5, rand() - .5).normalize(), f: 1.6 + k * 1.1, p: rand() * 6.28, a: 1 / (1 + k * .7) }));
  const total = waves.reduce((s, w) => s + w.a, 0) * .55;
  return (v) => waves.reduce((s, w) => s + w.a * Math.sin(v.dot(w.d) * w.f + w.p), 0) / total;
}

function buildPlanet(p, rand) {
  const height = makeNoise(rand);
  const surface = (v) => p.r * (1 + .12 * Math.max(height(v), p.sea));
  const geo = new THREE.IcosahedronGeometry(1, 5);
  const pos = geo.attributes.position, v = V();
  for (let k = 0; k < pos.count; k++) {
    v.fromBufferAttribute(pos, k).normalize();
    v.multiplyScalar(surface(v));
    pos.setXYZ(k, v.x, v.y, v.z);
  }
  // One colour per triangle, from the height at its centre: that's what makes it read as low-poly.
  const cols = p.cols.map((c) => new THREE.Color(c));
  const colors = new Float32Array(pos.count * 3), a = V(), b = V(), c = V(), col = new THREE.Color();
  for (let k = 0; k < pos.count; k += 3) {
    a.fromBufferAttribute(pos, k); b.fromBufferAttribute(pos, k + 1); c.fromBufferAttribute(pos, k + 2);
    const h = height(a.add(b).add(c).normalize());
    col.copy(cols[h < p.cut[0] ? 0 : h < p.cut[1] ? 1 : 2]).offsetHSL(0, 0, (rand() - .5) * .05);
    for (let j = 0; j < 3; j++) col.toArray(colors, (k + j) * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .85 }));
  return { mesh, surface, height };
}

const mats = {};
const std = (color, extra = {}) => mats[color + JSON.stringify(extra)] ??= new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: .8, ...extra });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };

function decorate(p, surface, height, rand, updaters) {
  const s = p.r / 3;
  const place = (obj, dir, sink = .03) => {
    dir.normalize();
    obj.position.copy(dir).multiplyScalar(surface(dir) - sink * s);
    obj.quaternion.setFromUnitVectors(Y, dir);
    obj.scale.multiplyScalar(s);
    p.spin.add(obj);
    return obj;
  };
  const randDir = (land = false) => {
    for (;;) {
      const d = V(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
      if (d.lengthSq() > 1 || d.lengthSq() < .05) continue;
      d.normalize();
      if (d.y > .72) continue; // keep the pole clear for the rocket
      if (land && height(d) < p.sea + .03) continue;
      return d;
    }
  };
  const tree = (color = "#2E6B50") => {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(.04, .05, .18, 5), std("#8C5A3B"), 0, .09, 0));
    g.add(mesh(new THREE.ConeGeometry(.17, .5, 6), std(color), 0, .4, 0));
    g.scale.setScalar(.8 + rand() * .5);
    return g;
  };
  const rock = (color) => { const m = mesh(new THREE.DodecahedronGeometry(.16, 0), std(color)); m.scale.set(1 + rand(), .6 + rand() * .5, 1 + rand()); return m; };
  const orbiter = (body, radius, speed, tilt) => {
    const tiltG = new THREE.Group(), spinG = new THREE.Group();
    tiltG.rotation.set(tilt, rand() * 6.28, (rand() - .5) * .3);
    spinG.rotation.y = rand() * 6.28;
    body.position.x = radius;
    spinG.add(body); tiltG.add(spinG); p.group.add(tiltG);
    updaters.push((t, dt) => { spinG.rotation.y += dt * speed; body.rotation.y += dt * .6; });
  };

  if (p.deco === "home") {
    for (let k = 0; k < 22; k++) place(tree(rand() < .5 ? "#2E6B50" : "#4F8F3A"), randDir(true));
    const base = new THREE.Group();
    base.add(mesh(new THREE.SphereGeometry(.42, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), std("#EEF1F5")));
    base.add(mesh(new THREE.CylinderGeometry(.03, .03, .5, 4), std("#A99D92"), .3, .25, 0));
    base.add(mesh(new THREE.BoxGeometry(.25, .14, .02), std("#EA7A12"), .42, .44, 0));
    place(base, V(.5, .45, .74));
  }
  if (p.deco === "about") {
    const cabin = new THREE.Group();
    cabin.add(mesh(new THREE.BoxGeometry(.6, .4, .5), std("#F1DDB5"), 0, .2, 0));
    const roof = mesh(new THREE.ConeGeometry(.52, .35, 4), std("#D2563E"), 0, .57, 0);
    roof.rotation.y = Math.PI / 4;
    cabin.add(roof, mesh(new THREE.BoxGeometry(.09, .25, .09), std("#8C5A3B"), .16, .6, .05));
    cabin.add(mesh(new THREE.BoxGeometry(.14, .14, .02), std("#FFB347", { emissive: "#FFB347", emissiveIntensity: .9 }), -.12, .22, .26));
    place(cabin, V(.25, .55, .8));
    for (let k = 0; k < 10; k++) place(rock("#9C6A45"), randDir());
    for (let k = 0; k < 7; k++) place(tree("#C47B45"), randDir());
  }
  if (p.deco === "skills") {
    const n = document.querySelectorAll("#skills .card").length || 6;
    p.crystals = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const m = mesh(new THREE.OctahedronGeometry(.26, 0), new THREE.MeshStandardMaterial({ color: p.glow, emissive: p.glow, emissiveIntensity: .5, flatShading: true }));
      m.scale.set(1, 2.3, 1);
      m.position.y = .4;
      const g = new THREE.Group();
      g.add(m);
      place(g, V(Math.cos(a), .3, Math.sin(a)));
      p.crystals.push(m);
      m.userData.hot = 0;
      updaters.push((t, dt) => {
        const target = m.userData.hot ? 3.2 : .5 + Math.sin(t * 1.5 + k) * .2;
        m.material.emissiveIntensity += (target - m.material.emissiveIntensity) * Math.min(1, dt * 8);
      });
    }
    for (let k = 0; k < 14; k++) {
      const m = mesh(new THREE.OctahedronGeometry(.1, 0), std("#8E7BE0", { emissive: "#6C5BB0", emissiveIntensity: .4 }));
      m.scale.y = 2;
      m.position.y = .1;
      const g = new THREE.Group(); g.add(m);
      place(g, randDir());
    }
  }
  if (p.deco === "experience") {
    const ring = new THREE.Mesh(new THREE.RingGeometry(p.r * 1.35, p.r * 1.8, 64),
      new THREE.MeshBasicMaterial({ color: p.glow, transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.set(-Math.PI / 2 + .35, 0, .15);
    p.group.add(ring);
    const n = document.querySelectorAll("#experience .timeline > li").length || 5;
    const moonCols = ["#EEF1F5", "#A99D92", "#8CCBEA", "#F1DDB5", "#C3B2FF", "#EBCB8B"];
    for (let k = 0; k < n; k++) {
      const moon = mesh(new THREE.IcosahedronGeometry(.28 + rand() * .2, 0), std(moonCols[k % moonCols.length]));
      orbiter(moon, p.r * 2 + k * .4, .25 + rand() * .35, (rand() - .5) * .9);
    }
  }
  if (p.deco === "projects") {
    for (let k = 0; k < 12; k++) place(rock("#8A3E2E"), randDir());
    const n = document.querySelectorAll("#projects .project").length || 8;
    for (let k = 0; k < n; k++) {
      const sat = new THREE.Group();
      sat.add(mesh(new THREE.BoxGeometry(.16, .16, .22), std("#EEF1F5")));
      const panel = new THREE.BoxGeometry(.42, .02, .16), panelMat = std("#3B6FD8", { metalness: .4, roughness: .4 });
      sat.add(mesh(panel, panelMat, .3, 0, 0), mesh(panel, panelMat, -.3, 0, 0));
      sat.rotation.z = rand();
      orbiter(sat, p.r * 1.55 + (k % 4) * .35, .3 + rand() * .4, (rand() - .5) * 1.4);
    }
  }
  if (p.deco === "contact") {
    for (let k = 0; k < 14; k++) place(tree(), randDir(true));
    const dish = new THREE.Group();
    dish.add(mesh(new THREE.CylinderGeometry(.05, .08, .4, 6), std("#A99D92"), 0, .2, 0));
    const bowl = mesh(new THREE.SphereGeometry(.45, 14, 6, 0, Math.PI * 2, 0, Math.PI / 3.2), std("#EEF1F5", { side: THREE.DoubleSide }), 0, .85, 0);
    bowl.rotation.x = Math.PI; // open side up
    dish.add(bowl, mesh(new THREE.CylinderGeometry(.015, .015, .4, 4), std("#3F3D56"), 0, .62, 0));
    for (let k = 0; k < 3; k++) {
      const wave = mesh(new THREE.TorusGeometry(.3, .02, 4, 32), new THREE.MeshBasicMaterial({ color: p.glow, transparent: true, depthWrite: false, toneMapped: false }), 0, .9, 0);
      wave.rotation.x = Math.PI / 2;
      dish.add(wave);
      updaters.push((t) => {
        const ph = (t * .45 + k / 3) % 1;
        wave.position.y = .9 + ph * 1.4;
        wave.scale.setScalar(1 + ph * 2.2);
        wave.material.opacity = 1 - ph;
      });
    }
    dish.rotation.x = 0;
    place(dish, V(.3, .55, .78));
  }
  if (p.deco === "rocks") for (let k = 0; k < 14; k++) place(rock(p.cols[0]), randDir());
}

function buildRocket() {
  const group = new THREE.Group();
  const white = std("#EEF1F5"), orange = std("#EA7A12"), dark = std("#3F3D56");
  group.add(mesh(new THREE.CylinderGeometry(.24, .29, 1.05, 14), white, 0, .72, 0));
  group.add(mesh(new THREE.ConeGeometry(.24, .55, 14), orange, 0, 1.52, 0));
  group.add(mesh(new THREE.TorusGeometry(.1, .03, 6, 16), dark, 0, .98, .25));
  group.add(mesh(new THREE.CircleGeometry(.1, 16), std("#8CCBEA", { emissive: "#8CCBEA", emissiveIntensity: .6 }), 0, .98, .262));
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const fin = mesh(new THREE.BoxGeometry(.05, .42, .28), orange, Math.sin(a) * .33, .36, Math.cos(a) * .33);
    fin.rotation.y = a;
    group.add(fin);
  }
  group.add(mesh(new THREE.CylinderGeometry(.15, .21, .2, 12), dark, 0, .13, 0));
  const flame = new THREE.Group();
  const fire = (r, h, color) => { const m = mesh(new THREE.ConeGeometry(r, h, 10), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.rotation.x = Math.PI; m.position.y = -h / 2; return m; };
  flame.add(fire(.17, .9, "#FF7A1A"), fire(.1, .55, "#FFE08A"));
  flame.position.y = .04;
  flame.visible = false;
  group.add(flame);
  group.scale.setScalar(.9);
  return { group, flame };
}

// Exhaust particles. Additive blending, so fading a colour to black fades the particle out.
function makeExhaust() {
  const N = 260, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: .32, vertexColors: true, map: makeGlowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  points.frustumCulled = false;
  let next = 0;
  const spawn = (o, vx, vy, vz) => {
    const k = next++ % N;
    pos.set([o.x, o.y, o.z], k * 3);
    vel.set([vx, vy, vz], k * 3);
    life[k] = 1;
  };
  return {
    points,
    emit(o, dir) {
      const sp = 2.5 + Math.random() * 2;
      spawn(o, -dir.x * sp + (Math.random() - .5) * .8, -dir.y * sp + (Math.random() - .5) * .8, -dir.z * sp + (Math.random() - .5) * .8);
    },
    burst(o) {
      for (let k = 0; k < 40; k++) {
        const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 1.5;
        spawn(o, Math.cos(a) * sp, Math.random() * .4, Math.sin(a) * sp);
      }
    },
    update(dt) {
      for (let k = 0; k < N; k++) {
        if (life[k] <= 0) continue;
        life[k] = Math.max(0, life[k] - dt * 1.6);
        for (let j = 0; j < 3; j++) { pos[k * 3 + j] += vel[k * 3 + j] * dt; vel[k * 3 + j] *= 1 - dt * 1.5; }
        const l = life[k];
        col.set([l, l * (.35 + .5 * l), .15 * l * l], k * 3); // yellow → orange → gone
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
}

function makeGlowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d"), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(.25, "rgba(255,255,255,.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStars(center) {
  const N = 3000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rand = mulberry32(3), c = new THREE.Color();
  const tints = ["#FFFFFF", "#F1E6D2", "#C3D4FF", "#FFD8A8"];
  for (let k = 0; k < N; k++) {
    const v = V(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize().multiplyScalar(500 + rand() * 600).add(center);
    v.toArray(pos, k * 3);
    c.set(tints[k % tints.length]).multiplyScalar(.4 + rand() * .6).toArray(col, k * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.6, vertexColors: true, sizeAttenuation: true, depthWrite: false, toneMapped: false }));
}

// Start last, once every const above exists.
if (root.classList.contains("space")) {
  try { init(); } catch (err) { console.error(err); bail(); }
}
