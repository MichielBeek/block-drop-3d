// How the cubes and the pit floor look in each theme.
// The pictures on them (textures) are painted here in code.

const BlockLooks = (() => {
  const S = 0.94; // cube size

  function paint(draw, size = 128) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const texture = new THREE.CanvasTexture(c);
    texture.anisotropy = 4;
    return texture;
  }

  // Random specks, for stone, soil and grass.
  function speckle(g, size, colors, count, radius) {
    for (let i = 0; i < count; i++) {
      g.fillStyle = colors[Math.floor(Math.random() * colors.length)];
      g.beginPath();
      g.arc(Math.random() * size, Math.random() * size, Math.random() * radius + 0.5, 0, 7);
      g.fill();
    }
  }

  // A jagged line from a point, for cracks.
  function crack(g, x, y, steps, width) {
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x, y);
    let angle = Math.random() * 7;
    for (let i = 0; i < steps; i++) {
      angle += (Math.random() - 0.5) * 1.6;
      x += Math.cos(angle) * 14;
      y += Math.sin(angle) * 14;
      g.lineTo(x, y);
    }
    g.stroke();
  }

  // A cube with rounded corners (cartoon candy and smooth wood).
  function roundedCube(radius) {
    const geometry = new THREE.BoxGeometry(S, S, S, 5, 5, 5);
    const h = S / 2, inner = h - radius;
    const grid = [-h, -h + radius * 0.35, -inner, inner, h - radius * 0.35, h];
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const uv = geometry.attributes.uv;
    const v = new THREE.Vector3(), core = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      // Move the picture along with the points, so it is not stretched.
      const flat = a => (grid[Math.round(a * 5)] + h) / S;
      uv.setXY(i, flat(uv.getX(i)), flat(uv.getY(i)));
      v.fromBufferAttribute(position, i);
      v.fromArray(v.toArray().map(a => grid[Math.round((a / h + 1) * 2.5)]));
      core.copy(v).clampScalar(-inner, inner);
      v.sub(core).normalize();
      normal.setXYZ(i, v.x, v.y, v.z);
      v.multiplyScalar(radius).add(core);
      position.setXYZ(i, v.x, v.y, v.z);
    }
    return geometry;
  }

  // A cube with an uneven surface, like hewn stone.
  function roughCube() {
    const geometry = new THREE.BoxGeometry(S, S, S, 3, 3, 3);
    const position = geometry.attributes.position;
    // The same point always gets the same nudge, so the faces stay joined.
    const nudge = (x, y, z, k) => {
      const n = Math.sin(x * 91.7 + y * 47.3 + z * 23.1 + k * 7.7) * 43758.5;
      return (n - Math.floor(n) - 0.5) * 0.07;
    };
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      position.setXYZ(i, x + nudge(x, y, z, 1), y + nudge(x, y, z, 2), z + nudge(x, y, z, 3));
    }
    geometry.computeVertexNormals();
    return geometry;
  }

  // A puffy cube: very round corners and faces that bulge out.
  function jellyCube() {
    const geometry = new THREE.BoxGeometry(S, S, S, 10, 10, 10);
    const h = S / 2, radius = 0.25, inner = h - radius;
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const v = new THREE.Vector3(), core = new THREE.Vector3(), out = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i);
      const bulge = [v.x, v.y, v.z]
        .map(a => Math.abs(a) > h - 0.001 ? 1 : Math.cos(a / h * Math.PI / 2))
        .reduce((all, part) => all * part, 1);
      core.copy(v).clampScalar(-inner, inner);
      out.copy(v).sub(core).normalize();
      v.copy(core).addScaledVector(out, radius + 0.055 * bulge);
      position.setXYZ(i, v.x, v.y, v.z);
      normal.setXYZ(i, out.x, out.y, out.z);
    }
    return geometry;
  }

  // Adds a light rim around the edges, which makes a surface look like jelly.
  function gummy(material) {
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <output_fragment>', `
        float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0);
        outgoingLight += (diffuseColor.rgb * 0.7 + 0.3) * rim * 0.75;
        // a white glint near one corner of every face
        float blob = length((vUv - vec2(0.31, 0.71)) * vec2(1.0, 1.35));
        float dot2 = length(vUv - vec2(0.52, 0.79));
        float glint = max(smoothstep(0.17, 0.10, blob), smoothstep(0.065, 0.035, dot2));
        outgoingLight = mix(outgoingLight, vec3(1.0), glint * 0.75);
        #include <output_fragment>`);
    };
    material.customProgramCacheKey = () => 'gummy';
    return material;
  }

  const LOOKS = {
    // Squishy jelly candy with a dark comic-book outline.
    cartoon: () => {
      const map = paint((g, s) => {
        g.fillStyle = '#d2d2d2';
        g.fillRect(0, 0, s, s);
        const shine = g.createRadialGradient(46, 44, 4, 56, 56, 84);
        shine.addColorStop(0, '#ffffff');
        shine.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = shine;
        g.fillRect(0, 0, s, s);
        g.fillStyle = 'rgba(255,255,255,0.95)';
        g.beginPath();
        g.ellipse(40, 38, 20, 13, -0.75, 0, 7);
        g.fill();
        g.beginPath();
        g.arc(62, 27, 5, 0, 7);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.7)'; // little bubbles inside the jelly
        for (const [x, y, r] of [[92, 90, 5], [80, 102, 3], [101, 74, 2.5]]) {
          g.beginPath();
          g.arc(x, y, r, 0, 7);
          g.fill();
        }
      });
      return {
        geometry: jellyCube(),
        outline: 0x23314d,
        jelly: true,
        material: color => gummy(new THREE.MeshPhongMaterial({
          color, map, shininess: 12, specular: 0x111111, emissive: color, emissiveIntensity: 0.14,
        })),
      };
    },

    // Dark glass with glowing frames and circuit lines.
    neon: () => {
      const map = paint((g, s) => {
        g.fillStyle = '#2a2a2a';
        g.fillRect(0, 0, s, s);
        g.strokeStyle = '#ffffff';
        g.lineWidth = 12;
        g.strokeRect(7, 7, s - 14, s - 14);
        g.lineWidth = 3;
        g.strokeStyle = '#8a8a8a';
        g.strokeRect(28, 28, s - 56, s - 56);
        g.beginPath();
        g.moveTo(28, 64); g.lineTo(52, 64); g.lineTo(64, 52); g.lineTo(64, 28);
        g.moveTo(100, 78); g.lineTo(82, 78); g.lineTo(70, 100);
        g.stroke();
      });
      return {
        geometry: new THREE.BoxGeometry(S, S, S),
        edges: 0xffffff,
        pulse: { base: 0.75, swing: 0.2, rate: 3.5 },
        material: color => new THREE.MeshLambertMaterial({
          color, map, emissive: color, emissiveMap: map, emissiveIntensity: 0.75,
        }),
      };
    },

    // Wooden crates with grain, nails and patches of moss.
    forest: () => {
      const map = paint((g, s) => {
        g.fillStyle = '#e8ddc8';
        g.fillRect(0, 0, s, s);
        for (let y = 4; y < s; y += 7) {
          g.strokeStyle = `rgba(110,70,30,${0.15 + Math.random() * 0.25})`;
          g.lineWidth = 1 + Math.random() * 2;
          g.beginPath();
          g.moveTo(0, y);
          g.bezierCurveTo(40, y + Math.random() * 10 - 5, 90, y + Math.random() * 10 - 5, s, y);
          g.stroke();
        }
        g.strokeStyle = 'rgba(60,35,15,0.75)';
        g.lineWidth = 9;
        g.strokeRect(4, 4, s - 8, s - 8);
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(0, 64); g.lineTo(s, 64);
        g.stroke();
        g.fillStyle = '#4a3a2a';
        for (const [x, y] of [[16, 16], [112, 16], [16, 112], [112, 112]]) {
          g.beginPath();
          g.arc(x, y, 4, 0, 7);
          g.fill();
        }
        for (let i = 0; i < 90; i++) { // moss creeping in from the top
          g.fillStyle = `rgba(${90 + Math.random() * 60},${170 + Math.random() * 60},60,0.55)`;
          g.beginPath();
          g.arc(Math.random() * s, Math.pow(Math.random(), 3) * 46, 2 + Math.random() * 5, 0, 7);
          g.fill();
        }
      });
      return {
        geometry: roundedCube(0.07),
        material: color => new THREE.MeshLambertMaterial({
          color, map, emissive: color, emissiveIntensity: 0.06,
        }),
      };
    },

    // Rough tombstone rock with cracks that glow from inside.
    nightmare: () => {
      const seed = Array.from({ length: 5 }, () => [Math.random() * 128, Math.random() * 128]);
      const map = paint((g, s) => {
        g.fillStyle = '#c9c4c2';
        g.fillRect(0, 0, s, s);
        speckle(g, s, ['#8d8785', '#e4dfdc', '#6f6967'], 500, 3);
        g.strokeStyle = '#1a0f0f';
        seed.forEach(([x, y]) => crack(g, x, y, 5, 4));
        g.lineWidth = 8;
        g.strokeRect(2, 2, s - 4, s - 4);
      });
      const glow = paint((g, s) => {
        g.fillStyle = '#1c1c1c';
        g.fillRect(0, 0, s, s);
        g.strokeStyle = '#ffffff';
        g.shadowColor = '#ffffff';
        g.shadowBlur = 8;
        seed.slice(0, 3).forEach(([x, y]) => crack(g, x, y, 4, 3));
      });
      return {
        geometry: roughCube(),
        pulse: { base: 0.55, swing: 0.3, rate: 2.2 },
        material: color => new THREE.MeshLambertMaterial({
          color, map, emissive: color, emissiveMap: glow, emissiveIntensity: 0.55,
        }),
      };
    },
  };

  // One floor tile; it repeats once per square of the grid.
  const FLOORS = {
    cartoon: (g, s) => {
      g.fillStyle = '#fff1c9'; g.fillRect(0, 0, s, s);
      g.fillStyle = '#ffe29a';
      g.beginPath(); g.arc(s / 2, s / 2, 30, 0, 7); g.fill();
    },
    neon: (g, s) => {
      g.fillStyle = '#0d0b2b'; g.fillRect(0, 0, s, s);
      g.strokeStyle = '#4a2c8f'; g.lineWidth = 6; g.strokeRect(10, 10, s - 20, s - 20);
      g.fillStyle = '#b026ff'; g.beginPath(); g.arc(s / 2, s / 2, 5, 0, 7); g.fill();
    },
    forest: (g, s) => {
      g.fillStyle = '#7a5a38'; g.fillRect(0, 0, s, s);
      speckle(g, s, ['#5c4128', '#92704a', '#6f8a3a', '#4f3a22'], 260, 4);
    },
    nightmare: (g, s) => {
      g.fillStyle = '#3a2528'; g.fillRect(0, 0, s, s);
      speckle(g, s, ['#241416', '#52363a', '#1a0d0f'], 240, 4);
      g.strokeStyle = '#a01218'; crack(g, 64, 64, 5, 3);
    },
  };

  return {
    create: key => LOOKS[key](),
    floorTexture(key, repeat) {
      const texture = paint(FLOORS[key]);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeat, repeat);
      return texture;
    },
    paint,
    speckle,
    crack,
  };
})();
