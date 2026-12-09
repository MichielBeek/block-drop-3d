// Builds the world of the chosen theme.
//
// The world around the pit: one builder per theme.
// Everything is made from simple shapes and painted textures, so nothing is downloaded.

const Scenery = (() => {
  let root = new THREE.Group();

  let animations = [];  // functions run every frame
  let tall = [];        // things that hide when they would block your view of the pit
  let cleanups = [];    // extra things a world asks to throw away when it is replaced
  let time = 0;
  let flash = 0;        // lightning brightness
  let seed = 1;

  // "Random" numbers that repeat, so a theme looks the same every time.
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const between = (a, b) => a + random() * (b - a);
  const pick = list => list[Math.floor(random() * list.length)];
  const animate = fn => animations.push(fn);

  const lambert = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
  const basic = (color, extra) => new THREE.MeshBasicMaterial({ color, ...extra });

  function mesh(geometry, material, x = 0, y = 0, z = 0, parent = root) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  function group(x = 0, y = 0, z = 0, parent = root) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }

  // A random spot on a ring around the pit.
  function spot(from, to) {
    const angle = random() * Math.PI * 2;
    const radius = between(from, to);
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  }

  const sphere = new THREE.SphereGeometry(1, 14, 10);
  const rock = new THREE.DodecahedronGeometry(1);

  function ball(material, radius, x, y, z, parent) {
    const m = mesh(sphere, material, x, y, z, parent);
    m.scale.setScalar(radius);
    return m;
  }

  // ---------- Sky ----------

  function sky(top, middle, bottom) {
    const dome = mesh(new THREE.SphereGeometry(230, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(top) },
        middle: { value: new THREE.Color(middle) },
        bottom: { value: new THREE.Color(bottom) },
      },
      vertexShader: `
        varying float h;
        void main() {
          h = normalize(position).y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 top; uniform vec3 middle; uniform vec3 bottom;
        varying float h;
        void main() {
          vec3 c = h > 0.0 ? mix(middle, top, pow(h, 0.5)) : mix(middle, bottom, pow(-h, 0.5));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    dome.renderOrder = -1;
  }

  // A soft round glow that always faces the camera.
  let glowMap = null; // one soft-dot picture, shared by every glow

  function glowSprite(color, scale, x, y, z, opacity = 1, parent = root) {
    glowMap = glowMap || BlockLooks.paint((g, s) => {
      const fade = g.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
      fade.addColorStop(0, 'rgba(255,255,255,1)');
      fade.addColorStop(0.4, 'rgba(255,255,255,0.45)');
      fade.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = fade;
      g.fillRect(0, 0, s, s);
    }, 64);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowMap, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    sprite.position.set(x, y, z);
    sprite.scale.set(scale, scale, 1);
    parent.add(sprite);
    return sprite;
  }

  // Many tiny dots (stars).
  function stars(color, count, minHeight) {
    const points = [];
    for (let i = 0; i < count; i++) {
      const angle = random() * Math.PI * 2, h = between(minHeight, 1), r = 200;
      const flat = Math.sqrt(1 - h * h) * r;
      points.push(new THREE.Vector3(Math.cos(angle) * flat, h * r, Math.sin(angle) * flat));
    }
    const cloud = new THREE.Points(new THREE.BufferGeometry().setFromPoints(points),
      new THREE.PointsMaterial({ color, size: 1.4, fog: false }));
    root.add(cloud);
    return cloud;
  }

  function flatGround(radius, texture) {
    const ground = mesh(new THREE.CircleGeometry(radius, 64),
      lambert(0xffffff, { map: texture }), 0, -0.06, 0);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    return ground;
  }

  // ---------- The four worlds live in their own files ----------
  // cartoon.js, neon.js, forest.js and nightmare.js; worldkit.js has their shared tools.

  const base = () => ({
    root, random, between, pick, animate, tall, mesh, group, spot, glowSprite, stars,
    lightning: () => { flash = 1; },
    cleanup: fn => cleanups.push(fn),
  });
  const cartoon = half => buildCartoon(half, base());
  const neon = half => buildNeon(half, base());
  const forest = half => buildForest(half, base());
  const nightmare = half => buildNightmare(half, base());

  const BUILDERS = { cartoon, neon, forest, nightmare };

  function dispose() {
    root.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && !o.isSprite && o.geometry !== sphere && o.geometry !== rock) o.geometry.dispose();
      // a mesh can have one material or a list of them (one per side)
      for (const m of [].concat(o.material || [])) {
        if (m.map && m.map !== glowMap && !World.SHARED.has(m.map)) m.map.dispose();
        m.dispose();
      }
    });
    cleanups.forEach(fn => fn());
    cleanups = [];
    scene.remove(root);
  }

  return {
    build(key, pitSize) {
      dispose();
      root = new THREE.Group();
      scene.add(root);
      animations = [];
      tall = [];
      flash = 0;
      seed = 12345;
      BUILDERS[key](pitSize / 2);
    },

    // viewAngle: where the camera is; pitSize: width of the pit.
    // Returns how bright the lightning is (0 = none).
    update(dt, viewAngle, pitSize) {
      time += dt;
      animations.forEach(fn => fn(dt));
      const vx = Math.sin(viewAngle), vz = Math.cos(viewAngle);
      for (const object of tall) {
        const { x, z } = object.position;
        const distance = Math.hypot(x, z);
        const inFront = distance > 0 && (x * vx + z * vz) / distance > 0.72;
        object.visible = !(inFront && distance < pitSize / 2 + 16);
      }
      flash = Math.max(0, flash - dt * 2.2);
      return flash * (0.5 + 0.5 * Math.abs(Math.sin(flash * 25)));
    },
  };
})();
