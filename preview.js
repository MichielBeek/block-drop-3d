// The "Next block" card.
//
// The "Next" card: a small spinning 3D picture of the block that comes next.
// It has its own little renderer, but borrows the block look of the current theme.

const Preview = (() => {
  const card = document.getElementById('next-card');
  const canvas = document.getElementById('next-canvas');
  const painter = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  painter.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const room = new THREE.Scene();
  const eye = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  eye.position.set(0, 2.6, 6.4);
  eye.lookAt(0, 0, 0);
  const soft = new THREE.AmbientLight();
  const key = new THREE.DirectionalLight();
  key.position.set(3, 6, 5);
  const holder = new THREE.Group();
  room.add(soft, key, holder);

  let type = null;          // the block to show
  let builtFor = null;      // the theme look it was built with
  let builtType = null;
  let pop = 1;              // 0 to 1: the "pop in" animation of a new block
  let spin = 0;
  let last = performance.now();

  // Sky reflections live in the big renderer and can't be shared with this little one,
  // so the preview gets copies of the materials without them.
  const copies = new Map();
  function own(material) {
    if (!material.envMap) return material;
    if (!copies.has(material)) {
      const copy = material.clone();
      copy.envMap = null;
      copies.set(material, copy);
    }
    return copies.get(material);
  }

  function build() {
    holder.clear();
    if (builtFor !== materials) {
      copies.forEach(m => m.dispose());
      copies.clear();
    }
    builtFor = materials;
    builtType = type;
    if (type === null || !materials) return;
    const cells = PIECES[type].cells;
    const middle = [0, 1, 2].map(i => (extent(cells, i) - 1) / 2);
    for (const [x, y, z] of cells) {
      const cube = new THREE.Mesh(materials.look.geometry, own(materials.solid[type][0]));
      cube.position.set(x - middle[0], z - middle[2], -(y - middle[1])); // game z is up
      if (materials.edge) cube.add(new THREE.LineSegments(edgeGeometry, materials.edge));
      if (materials.outline) {
        const outline = new THREE.Mesh(materials.look.geometry, materials.outline);
        outline.scale.setScalar(materials.look.outlineScale || (materials.look.jelly ? 1.045 : 1.06));
        cube.add(outline);
      }
      holder.add(cube);
    }
    holder.userData.fit = 2.3 / Math.max(2, ...[0, 1, 2].map(i => extent(cells, i)));
    pop = 0;
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (builtFor !== materials || builtType !== type) build();
    if (type === null) return;

    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = painter.getPixelRatio();
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      painter.setSize(width, height, false);
      eye.aspect = width / height;
      eye.updateProjectionMatrix();
    }
    soft.color.set(theme.ambient.color);
    soft.intensity = theme.ambient.strength + 0.25;
    key.color.set(theme.sun.color);
    key.intensity = theme.sun.strength + 0.2;

    spin += dt * 0.9;
    pop = Math.min(1, pop + dt * 3);
    const bounce = 1 + Math.sin(pop * Math.PI) * 0.25 * (1 - pop) - (1 - pop) * 0.6;
    holder.rotation.set(0.25, spin, 0);
    holder.scale.setScalar(holder.userData.fit * bounce);
    holder.position.y = Math.sin(now / 500) * 0.08;
    painter.render(room, eye);
  }
  requestAnimationFrame(loop);

  return {
    // next: a block number, or null to show nothing.
    show(next) {
      type = next;
      card.classList.toggle('empty', next === null);
    },
  };
})();
