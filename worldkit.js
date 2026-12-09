// Shared tools for building the four worlds.
//
// Shared building blocks for the four worlds around the pit:
// toon materials with a rim light, rolling ground, soft contact shadows,
// animated water, a sky with a glowing sun, lumpy shapes and light rays.
// Each world file calls World.kit(base) with the helpers from scenery.js.

const World = (() => {
  // Steps of light for toon shading (a few clear bands instead of smooth shading).
  function steps(values) {
    const t = new THREE.DataTexture(new Uint8Array(values), values.length, 1, THREE.RedFormat);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    return t;
  }
  const STEPS = { soft: steps([95, 165, 220, 255]), hard: steps([70, 180, 255]) };

  // Pictures shared by every world (never thrown away).
  const canvasTexture = (size, draw) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    return new THREE.CanvasTexture(c);
  };
  const SHADOW = canvasTexture(64, (g, s) => {
    const fade = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(0.45, 'rgba(0,0,0,0.6)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, s, s);
  });
  const SOFT = canvasTexture(64, (g, s) => {
    const fade = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    fade.addColorStop(0, 'rgba(255,255,255,1)');
    fade.addColorStop(0.5, 'rgba(255,255,255,0.4)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, s, s);
  });
  const RAY = canvasTexture(64, (g, s) => {
    const across = g.createLinearGradient(0, 0, s, 0);
    across.addColorStop(0, 'rgba(255,255,255,0)');
    across.addColorStop(0.5, 'rgba(255,255,255,1)');
    across.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = across;
    g.fillRect(0, 0, s, s);
    g.globalCompositeOperation = 'destination-in';
    const down = g.createLinearGradient(0, 0, 0, s);
    down.addColorStop(0, 'rgba(0,0,0,0)');
    down.addColorStop(0.25, 'rgba(0,0,0,1)');
    down.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = down;
    g.fillRect(0, 0, s, s);
  });
  const SHARED = new Set([SHADOW, SOFT, RAY, STEPS.soft, STEPS.hard]);

  function kit(base) {
    const { root, random, between, animate, mesh, group } = base;
    const owned = []; // pictures and materials made for this world, thrown away with it
    if (base.cleanup) base.cleanup(() => owned.forEach(t => t.dispose()));
    let time = 0;
    animate(dt => { time += dt; });
    const now = () => time;

    // ---------- Materials ----------

    // Toon shading plus a bright rim where the surface turns away from you.
    function toon(color, { rim = 0xffffff, rimStrength = 0.3, hard = false, ...extra } = {}) {
      const m = new THREE.MeshToonMaterial({ color, gradientMap: hard ? STEPS.hard : STEPS.soft, ...extra });
      m.onBeforeCompile = shader => {
        shader.uniforms.rimColor = { value: new THREE.Color(rim) };
        shader.uniforms.rimStrength = { value: rimStrength };
        shader.fragmentShader = 'uniform vec3 rimColor;\nuniform float rimStrength;\n' +
          shader.fragmentShader.replace('#include <output_fragment>', `
            float rimEdge = 1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
            outgoingLight += rimColor * smoothstep(0.6, 0.8, rimEdge) * rimStrength;
            #include <output_fragment>`);
      };
      m.customProgramCacheKey = () => 'toon-rim';
      return m;
    }
    const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });
    const additive = (color, opacity = 1) => new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
    });

    // ---------- Noise: smooth random hills ----------

    const table = Array.from({ length: 256 }, () => random());
    const cell = (x, z) => table[((x * 73856093) ^ (z * 19349663)) & 255];
    function noise(x, z) {
      const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
      const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
      const a = cell(ix, iz), b = cell(ix + 1, iz), c = cell(ix, iz + 1), d = cell(ix + 1, iz + 1);
      return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
    }
    const fbm = (x, z, octaves = 3) => {
      let total = 0, amp = 1, freq = 1, sum = 0;
      for (let i = 0; i < octaves; i++) {
        total += noise(x * freq, z * freq) * amp;
        sum += amp;
        amp *= 0.5;
        freq *= 2.1;
      }
      return total / sum;
    };
    const smooth = (a, b, x) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };

    // Distance from a point to a line made of several points (for paths and streams).
    function distanceToLine(x, z, points) {
      let best = Infinity;
      for (let i = 0; i < points.length - 1; i++) {
        const [ax, az] = points[i], [bx, bz] = points[i + 1];
        const dx = bx - ax, dz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
        best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
      }
      return best;
    }

    // ---------- Ground ----------

    // A round piece of ground. height(x, z) shapes it, paint(x, z, h, slope) colors it.
    function ground({ radius, rings = 60, sectors = 160, height, paint, material, y = 0, uvScale = 0.25 }) {
      const positions = [], colors = [], index = [], uvs = [0, 0];
      positions.push(0, height(0, 0) + y, 0);
      const c0 = paint(0, 0, height(0, 0), 0);
      colors.push(c0.r, c0.g, c0.b);
      for (let r = 1; r <= rings; r++) {
        const dist = radius * Math.pow(r / rings, 1.15);
        for (let s = 0; s < sectors; s++) {
          const a = s / sectors * Math.PI * 2;
          const x = Math.cos(a) * dist, z = Math.sin(a) * dist, h = height(x, z);
          const slope = Math.hypot(height(x + 0.3, z) - h, height(x, z + 0.3) - h) / 0.3;
          positions.push(x, h + y, z);
          uvs.push(x * uvScale, z * uvScale);
          const c = paint(x, z, h, slope);
          colors.push(c.r, c.g, c.b);
        }
      }
      const at = (r, s) => r === 0 ? 0 : 1 + (r - 1) * sectors + (s % sectors);
      for (let s = 0; s < sectors; s++) index.push(0, at(1, s + 1), at(1, s));
      for (let r = 1; r < rings; r++) {
        for (let s = 0; s < sectors; s++) {
          const a = at(r, s), b = at(r, s + 1), c = at(r + 1, s), d = at(r + 1, s + 1);
          index.push(a, b, c, b, d, c);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      const land = mesh(geometry, material || toon(0xffffff, { vertexColors: true, rimStrength: 0.12 }));
      land.receiveShadow = true;
      return land;
    }

    // ---------- Soft contact shadows under objects ----------

    const shadows = [];
    const contact = (x, y, z, size, darkness = 0.32) => shadows.push([x, y, z, size, darkness]);
    function finishShadows() {
      if (!shadows.length) return;
      const plane = new THREE.PlaneGeometry(1, 1);
      plane.rotateX(-Math.PI / 2);
      // two strengths are enough: light and dark
      for (const dark of [false, true]) {
        const list = shadows.filter(s => (s[4] >= 0.4) === dark);
        if (!list.length) continue;
        const many = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({
          map: SHADOW, transparent: true, opacity: dark ? 0.5 : 0.3, depthWrite: false, color: 0x000000,
          polygonOffset: true, polygonOffsetFactor: -2,
        }), list.length);
        const d = new THREE.Object3D();
        list.forEach(([x, y, z, size], i) => {
          d.position.set(x, y + 0.02, z);
          d.scale.set(size, 1, size);
          d.updateMatrix();
          many.setMatrixAt(i, d.matrix);
        });
        many.renderOrder = 1;
        root.add(many);
      }
    }

    // ---------- Many copies of one shape ----------

    // place(dummy, i) sets the position, turn and size of copy i, and may return a color.
    function scatter(geometry, material, count, place, { shadow = false, parent = root } = {}) {
      const many = new THREE.InstancedMesh(geometry, material, count);
      const d = new THREE.Object3D();
      let colored = false;
      for (let i = 0; i < count; i++) {
        d.position.set(0, 0, 0);
        d.rotation.set(0, 0, 0);
        d.scale.setScalar(1);
        const color = place(d, i);
        d.updateMatrix();
        many.setMatrixAt(i, d.matrix);
        if (color !== undefined) {
          many.setColorAt(i, new THREE.Color(color));
          colored = true;
        }
      }
      if (colored) many.instanceColor.needsUpdate = true;
      many.castShadow = shadow;
      many.receiveShadow = true;
      many.frustumCulled = false; // copies spread far from the first one
      parent.add(many);
      return many;
    }

    // ---------- Shapes ----------

    // A ball with soft bumps, for tree crowns, bushes, rocks and clouds.
    function lumpy(radius = 1, bumps = 0.22, detail = 2, squash = 1) {
      const g = new THREE.IcosahedronGeometry(radius, detail);
      const p = g.attributes.position, v = new THREE.Vector3();
      const ox = random() * 50, oz = random() * 50;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const n = v.clone().normalize();
        const k = 1 + bumps * fbm(n.x * 2.2 + ox, n.z * 2.2 + n.y * 1.7 + oz, 2);
        v.multiplyScalar(k);
        v.y *= squash;
        p.setXYZ(i, v.x, v.y, v.z);
      }
      g.computeVertexNormals();
      return g;
    }

    // ---------- Sky ----------

    // A sky dome with smooth color bands, a glowing sun or moon, and optional drifting clouds.
    // flash (0..1, in dome.material.uniforms) lights the whole sky up, for lightning.
    function sky({ top, horizon, bottom, sun = null, sunColor = 0xffffff, sunSize = 0.03, haze = 0.25, band = 0.25,
                   clouds = 0, cloudColor = 0xffffff, cloudShade = 0xb8c8e0, cloudScale = 1.6, flashColor = 0xc8d0ff }) {
      const dir = new THREE.Vector3(...(sun || [0, -1, 0])).normalize();
      const material = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color(top) },
          horizon: { value: new THREE.Color(horizon) },
          bottom: { value: new THREE.Color(bottom) },
          sunDir: { value: dir },
          sunColor: { value: new THREE.Color(sunColor) },
          sunSize: { value: sun ? sunSize : 0 },
          haze: { value: sun ? haze : 0 },
          band: { value: band },
          clouds: { value: clouds },
          cloudColor: { value: new THREE.Color(cloudColor) },
          cloudShade: { value: new THREE.Color(cloudShade) },
          cloudScale: { value: cloudScale },
          flash: { value: 0 },
          flashColor: { value: new THREE.Color(flashColor) },
          time: { value: 0 },
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom;
          uniform vec3 sunDir; uniform vec3 sunColor; uniform float sunSize; uniform float haze; uniform float band;
          uniform float clouds; uniform vec3 cloudColor; uniform vec3 cloudShade; uniform float cloudScale;
          uniform float flash; uniform vec3 flashColor; uniform float time;
          varying vec3 vDir;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float vnoise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
          }
          float fbm(vec2 p) {
            float v = 0.0, a = 0.5;
            for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.03 + 17.0; a *= 0.5; }
            return v;
          }
          void main() {
            vec3 d = normalize(vDir);
            float h = d.y;
            vec3 c = h > 0.0 ? mix(horizon, top, smoothstep(0.0, band + 0.55, h)) : mix(horizon, bottom, smoothstep(0.0, band, -h));
            float s = max(dot(d, sunDir), 0.0);
            c += sunColor * (pow(s, 8.0) * haze * 0.6 + pow(s, 64.0) * haze + pow(s, 400.0) * haze * 2.0);
            c = mix(c, sunColor, smoothstep(1.0 - sunSize * 0.06, 1.0 - sunSize * 0.05, s));
            if (clouds > 0.0 && h > 0.0) {
              vec2 p = d.xz / (h + 0.12) * cloudScale + vec2(time * 0.012, time * 0.004);
              float n = fbm(p);
              float cover = smoothstep(0.62 - clouds * 0.25, 0.85 - clouds * 0.2, n);
              float light = clamp(fbm(p + sunDir.xz * 0.35) - n + 0.6, 0.0, 1.0);
              vec3 cc = mix(cloudShade, cloudColor, light) + sunColor * pow(s, 6.0) * 0.5;
              c = mix(c, cc, cover * smoothstep(0.0, 0.18, h) * 0.95);
            }
            c = mix(c, flashColor, flash * (0.35 + 0.4 * max(h, 0.0)));
            gl_FragColor = vec4(c, 1.0);
          }`,
      });
      const dome = mesh(new THREE.SphereGeometry(240, 48, 24), material);
      animate(() => { material.uniforms.time.value = time; });
      dome.renderOrder = -1;
      return dome;
    }

    // ---------- Water ----------

    // Moving water: two colors mixed by drifting waves, with bright sparkles.
    function water({ deep, shallow, sparkle = 0xffffff, opacity = 0.92, scale = 0.6, speed = 1, sky = null, mirror = 0 }) {
      const material = new THREE.ShaderMaterial({
        transparent: opacity < 1,
        fog: true,
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
          time: { value: 0 },
          deep: { value: new THREE.Color(deep) },
          shallow: { value: new THREE.Color(shallow) },
          sparkle: { value: new THREE.Color(sparkle) },
          opacity: { value: opacity },
          scale: { value: scale },
          skyColor: { value: new THREE.Color(sky === null ? shallow : sky) },
          mirror: { value: mirror },
        }]),
        vertexShader: `
          varying vec3 vWorld;
          #include <fog_pars_vertex>
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz;
            vec4 mvPosition = viewMatrix * world;
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `
          uniform float time; uniform vec3 deep; uniform vec3 shallow; uniform vec3 sparkle;
          uniform float opacity; uniform float scale; uniform vec3 skyColor; uniform float mirror;
          varying vec3 vWorld;
          #include <fog_pars_fragment>
          void main() {
            vec2 p = vWorld.xz * scale;
            float w = sin(p.x * 2.1 + time * 1.3) * cos(p.y * 1.7 - time * 1.1)
                    + sin((p.x + p.y) * 3.3 - time * 1.9) * 0.5
                    + cos((p.x - p.y) * 5.1 + time * 2.3) * 0.25;
            vec3 c = mix(deep, shallow, smoothstep(-0.6, 1.2, w));
            float s = smoothstep(1.25, 1.55, w);
            float facing = abs(normalize(cameraPosition - vWorld).y);
            c = mix(c, skyColor, mirror * pow(1.0 - facing, 2.0));
            c = mix(c, sparkle, s * 0.85);
            gl_FragColor = vec4(c, opacity);
            #include <fog_fragment>
          }`,
      });
      animate(() => { material.uniforms.time.value = time * speed; });
      return material;
    }

    // ---------- Light ----------

    // A soft dot that faces the camera.
    function dot(color, size, x, y, z, opacity = 1, parent = root, add = true) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: SOFT, color, opacity, transparent: true, depthWrite: false,
        blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      }));
      s.position.set(x, y, z);
      s.scale.set(size, size, 1);
      parent.add(s);
      return s;
    }

    // A slanted ray of light, like sun through leaves or a spotlight in fog.
    function ray(color, x, y, z, width, length, lean = 0.35, turn = 0, opacity = 0.25) {
      const holder = group(x, y, z);
      holder.rotation.y = turn;
      const plane = new THREE.PlaneGeometry(width, length);
      plane.translate(0, -length / 2, 0);
      const material = new THREE.MeshBasicMaterial({
        map: RAY, color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, fog: false,
      });
      for (const spin of [0, Math.PI / 2]) {
        const sheet = mesh(plane, material, 0, 0, 0, holder);
        sheet.rotation.set(0, spin, 0);
      }
      holder.rotation.z = lean;
      return holder;
    }

    // Many tiny glowing specks floating around.
    function specks(color, count, place, size = 0.2, opacity = 0.8) {
      const points = [];
      for (let i = 0; i < count; i++) points.push(place(i));
      const cloud = new THREE.Points(new THREE.BufferGeometry().setFromPoints(points), new THREE.PointsMaterial({
        map: SOFT, color, size, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      root.add(cloud);
      return cloud;
    }

    // ---------- Realistic surfaces ----------

    // Seamless noise picture (values 0..1). stretch makes it streaky, like bark or wood.
    function tileNoise(size, cells, octaves = 4, stretchX = 1, stretchY = 1) {
      const out = new Float32Array(size * size);
      let amp = 1, total = 0;
      for (let o = 0; o < octaves; o++) {
        const gx = Math.max(1, Math.round(cells * stretchX * (1 << o))), gy = Math.max(1, Math.round(cells * stretchY * (1 << o)));
        const grid = Array.from({ length: gx * gy }, () => random());
        for (let y = 0; y < size; y++) {
          const fy = y / size * gy, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
          for (let x = 0; x < size; x++) {
            const fx = x / size * gx, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx);
            const a = grid[iy % gy * gx + ix % gx], b = grid[iy % gy * gx + (ix + 1) % gx];
            const c = grid[(iy + 1) % gy * gx + ix % gx], d = grid[(iy + 1) % gy * gx + (ix + 1) % gx];
            out[y * size + x] += ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy) * amp;
          }
        }
        total += amp;
        amp *= 0.5;
      }
      for (let i = 0; i < out.length; i++) out[i] /= total;
      return out;
    }

    // Paints a color picture and a matching bump picture (for small surface detail).
    // shade(n, m, x, y) returns [r, g, b] (0..255) and the bump height 0..1.
    function surface({ size = 256, cells = 6, octaves = 4, stretchX = 1, stretchY = 1, shade, repeat = [1, 1] }) {
      const n = tileNoise(size, cells, octaves, stretchX, stretchY);
      const m = tileNoise(size, cells * 3, 3);
      const color = document.createElement('canvas'), bump = document.createElement('canvas');
      color.width = color.height = bump.width = bump.height = size;
      const cg = color.getContext('2d'), bg = bump.getContext('2d');
      const ci = cg.createImageData(size, size), bi = bg.createImageData(size, size);
      for (let i = 0; i < size * size; i++) {
        const [r, g, b, h] = shade(n[i], m[i], i % size, Math.floor(i / size));
        ci.data.set([r, g, b, 255], i * 4);
        const v = Math.max(0, Math.min(255, h * 255));
        bi.data.set([v, v, v, 255], i * 4);
      }
      cg.putImageData(ci, 0, 0);
      bg.putImageData(bi, 0, 0);
      const make = c => {
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(...repeat);
        t.anisotropy = 4;
        owned.push(t);
        return t;
      };
      return { map: make(color), bump: make(bump) };
    }

    // Soft reflections of this world's sky on every realistic surface.
    let envMap = null;
    function environment({ top, horizon, bottom, sun = [0, 1, 0], sunColor = 0xffffff, strength = 1 }) {
      const room = new THREE.Scene();
      const dir = new THREE.Vector3(...sun).normalize();
      room.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          top: { value: new THREE.Color(top) }, horizon: { value: new THREE.Color(horizon) },
          bottom: { value: new THREE.Color(bottom) }, sunDir: { value: dir }, sunColor: { value: new THREE.Color(sunColor).multiplyScalar(strength) },
        },
        vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunColor;
          varying vec3 vDir;
          void main() {
            float h = vDir.y;
            vec3 c = h > 0.0 ? mix(horizon, top, smoothstep(0.0, 0.7, h)) : mix(horizon, bottom, smoothstep(0.0, 0.3, -h));
            c += sunColor * pow(max(dot(normalize(vDir), sunDir), 0.0), 16.0);
            gl_FragColor = vec4(c, 1.0);
          }`,
      })));
      const maker = new THREE.PMREMGenerator(renderer);
      envMap = maker.fromScene(room, 0.02).texture;
      maker.dispose();
      room.children[0].geometry.dispose();
      room.children[0].material.dispose();
      owned.push(envMap);
      return envMap;
    }

    // A realistic material: rough or shiny, with the sky's reflections.
    function pbr(color, { roughness = 0.9, metalness = 0, env = 0.6, ...extra } = {}) {
      return new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap, envMapIntensity: env, ...extra });
    }

    // A picture with see-through parts (leaves, needles, fern leaflets), for flat "cards".
    function cardPicture(size, draw) {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      draw(c.getContext('2d'), size);
      const t = new THREE.CanvasTexture(c);
      t.anisotropy = 4;
      owned.push(t);
      return t;
    }
    // Material for cards: see-through where the picture is empty, also in shadows.
    function cardMaterial(map, extra = {}) {
      const m = pbr(0xffffff, { map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, env: 0.35, ...extra });
      m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.45 });
      owned.push(m.userData.depth);
      return m;
    }
    // Many cards as one instanced mesh. cards: [x, y, z, roll, turn, tilt, size, color]
    // A card is rolled around its own length first, then tilted up or down, then turned.
    function cards(geometry, material, list, shadow = true, parent = root) {
      const many = scatter(geometry, material, list.length, (d, i) => {
        const [x, y, z, rx, ry, rz, size, color] = list[i];
        d.position.set(x, y, z);
        d.rotation.order = 'YZX';
        d.rotation.set(rx, ry, rz);
        d.scale.setScalar(size);
        return color;
      }, { shadow, parent });
      if (material.userData.depth) many.customDepthMaterial = material.userData.depth;
      return many;
    }

    // Grass that waves in the wind: thousands of thin blades in one mesh.
    // spots: [x, y, z, size]; base and tip color the blade from bottom to top.
    function grass(spots, { base, tip, height = 0.55, width = 0.07, wind = 1 }) {
      const blade = new THREE.PlaneGeometry(width, height, 1, 3);
      blade.translate(0, height / 2, 0);
      const p = blade.attributes.position, colors = [], normals = blade.attributes.normal;
      const b = new THREE.Color(base), t = new THREE.Color(tip);
      for (let i = 0; i < p.count; i++) {
        const f = p.getY(i) / height;
        p.setX(i, p.getX(i) * (1 - f * 0.9));
        p.setZ(i, f * f * height * 0.35);                // a gentle bend
        normals.setXYZ(i, 0, 1, 0);                        // lit like the ground it grows from
        const c = b.clone().lerp(t, f);
        colors.push(c.r, c.g, c.b);
      }
      blade.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      const material = pbr(0xffffff, { vertexColors: true, side: THREE.DoubleSide, roughness: 0.95, env: 0.3 });
      const sway = { value: 0 };
      material.onBeforeCompile = shader => {
        shader.uniforms.sway = sway;
        shader.vertexShader = 'uniform float sway;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vec4 rootPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float bend = position.y * position.y;
          float gust = sin(sway * 1.6 + rootPos.x * 0.35 + rootPos.z * 0.22) * 0.5 + sin(sway * 3.1 + rootPos.x * 1.3) * 0.15;
          transformed.x += gust * bend * ${(0.5 * wind).toFixed(2)};
          transformed.z += gust * bend * ${(0.3 * wind).toFixed(2)};`);
      };
      material.customProgramCacheKey = () => 'grass';
      animate(() => { sway.value = time; });
      const many = scatter(blade, material, spots.length, (d, i) => {
        const [x, y, z, size] = spots[i];
        d.position.set(x, y, z);
        d.rotation.set(between(-0.25, 0.25), random() * Math.PI * 2, between(-0.25, 0.25));
        d.scale.set(1, size, 1);
      });
      many.receiveShadow = true;
      return many;
    }

    // A smooth, slightly bent and bumpy trunk or branch.
    function trunkShape(length, bottom, top, bend = 0.15, bumps = 0.08, sides = 10) {
      const g = new THREE.CylinderGeometry(top, bottom, length, sides, 8, false);
      g.translate(0, length / 2, 0);
      const p = g.attributes.position, ox = random() * 9;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) / length, a = Math.atan2(p.getZ(i), p.getX(i));
        const k = 1 + bumps * Math.sin(a * 3 + y * 9 + ox) + (y < 0.12 ? (0.12 - y) * 3 * Math.abs(Math.sin(a * 2.5 + ox)) : 0);
        p.setX(i, p.getX(i) * k + Math.sin(y * 2.5 + ox) * bend * y * length * 0.25);
        p.setZ(i, p.getZ(i) * k + Math.cos(y * 2 + ox) * bend * y * length * 0.15);
      }
      g.computeVertexNormals();
      return g;
    }

    return {
      tileNoise, surface, environment, pbr, cardPicture, cardMaterial, cards, grass, trunkShape,
      now, toon, glow, additive, noise, fbm, smooth, distanceToLine, ground, contact, finishShadows,
      scatter, lumpy, sky, water, dot, ray, specks,
    };
  }

  return { kit, SHARED, SOFT };
})();
