// Drop-in custom assets. List your own files in assets/manifest.json (see assets/README.md).
// Anything missing or broken is skipped, so the built-in shapes and sounds keep working.
export async function createAssets(THREE, scene, onError) {
  let manifest = { models: {}, sounds: {} };
  try {
    const res = await fetch('assets/manifest.json', { cache: 'no-cache' });
    if (res.ok) manifest = Object.assign(manifest, await res.json());
  } catch (e) { onError('assets/manifest.json could not be read. Check for a missing comma or quote.'); }

  const loaded = {}, instances = new Set();

  // Gives a one-piece model with no skeleton a pair of legs that can step.
  // Settings are in the model's own units: hip height, knee height, how far out
  // the legs reach, and how far back (so a tail behind them is left alone).
  function rigLegs(scene, { hip, knee, width, back, center = 0, spread = .12 }) {
    const meshes = [];
    scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) meshes.push(o); });
    const ramp = (y, at) => THREE.MathUtils.clamp((at + .05 - y) / .1, 0, 1);
    for (const mesh of meshes) {
      const pos = mesh.geometry.attributes.position, index = [], weight = [];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const thighBone = x < center ? 1 : 3;
        const leg = Math.abs(x - center) < width && z > back ? ramp(y, hip) : 0, shin = leg ? ramp(y, knee) : 0;
        index.push(0, thighBone, thighBone + 1, 0);
        weight.push(1 - leg, leg * (1 - shin), leg * shin, 0);
      }
      mesh.geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
      mesh.geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
      const bone = (name, px, py, parent) => { const b = new THREE.Bone(); b.name = name; b.position.set(px, py, 0); parent?.add(b); return b; };
      const base = bone('base', 0, 0);
      const hipL = bone('hipL', center - spread, hip, base), kneeL = bone('kneeL', 0, knee - hip, hipL);
      const hipR = bone('hipR', center + spread, hip, base), kneeR = bone('kneeR', 0, knee - hip, hipR);
      const skinned = new THREE.SkinnedMesh(mesh.geometry, mesh.material);
      skinned.position.copy(mesh.position); skinned.quaternion.copy(mesh.quaternion); skinned.scale.copy(mesh.scale);
      skinned.add(base);
      mesh.parent.add(skinned); mesh.parent.remove(mesh);
      skinned.updateMatrixWorld(true);
      skinned.bind(new THREE.Skeleton([base, hipL, kneeL, hipR, kneeR]));
    }
  }
  const entries = Object.entries(manifest.models || {});
  let cloneScene = s => s.clone();
  if (entries.length) {
    try {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      cloneScene = (await import('three/addons/utils/SkeletonUtils.js')).clone;
      const loader = new GLTFLoader();
      await Promise.all(entries.map(async ([id, cfg]) => {
        try {
          const gltf = await loader.loadAsync('assets/' + cfg.file);
          if (cfg.legs) rigLegs(gltf.scene, cfg.legs);
          loaded[id] = { gltf, cfg };
        }
        catch (e) { onError(`Model for "${id}" failed to load: assets/${cfg.file}`); }
      }));
    } catch (e) { onError('The model loader could not be downloaded. Using built-in shapes.'); }
  }

  function detach(group) {
    const inst = group.userData.custom;
    if (!inst) return;
    group.remove(inst.root);
    instances.delete(inst);
    group.userData.custom = null;
    inst.shown.forEach(([c, visible]) => c.visible = visible);
  }

  // Hides the built-in shape inside `group` and shows your model in its place.
  function attach(group, id) {
    detach(group);
    const entry = loaded[id];
    if (!entry) return false;
    const { gltf, cfg } = entry, root = cloneScene(gltf.scene);
    root.scale.setScalar(cfg.scale ?? 1);
    root.rotation.y = THREE.MathUtils.degToRad(cfg.turn ?? 0);
    root.position.y = cfg.lift ?? 0;
    root.position.x = cfg.shift ?? 0;
    root.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.frustumCulled = false;
      // J gets her own cloned V model materials, so recoloring J never changes V.
      if (cfg.palette && o.material) {
        const recolor = source => {
          const m = source.clone();
          if (m.color) {
            const c = m.color.clone(), bright = (c.r + c.g + c.b) / 3;
            const pink = c.r > c.g * 1.12 && c.r > c.b * 1.08;
            if (pink) m.color.setHex(cfg.palette.accent);
            else if (bright > .58) m.color.setHex(cfg.palette.light);
          }
          if (m.emissive && m.emissive.getHex() !== 0) {
            const e = m.emissive.clone();
            if (e.r > e.g * 1.12 && e.r > e.b * 1.08) m.emissive.setHex(cfg.palette.accent);
          }
          return m;
        };
        o.material = Array.isArray(o.material) ? o.material.map(recolor) : recolor(o.material);
      }
    });
    const shown = group.children.map(c => [c, c.visible]);
    group.children.forEach(c => c.visible = false);
    group.add(root);
    const mixer = new THREE.AnimationMixer(root), actions = {};
    for (const state of ['idle', 'walk', 'attack']) {
      const wanted = (cfg.animations?.[state] || state).toLowerCase();
      const clip = gltf.animations.find(c => c.name.toLowerCase() === wanted);
      if (clip) actions[state] = mixer.clipAction(clip);
    }
    const inst = { root, mixer, actions, current: null, hold: 0, hand: cfg.hand, lift: cfg.lift ?? 0, state: 'idle', time: 0, stride: 0,
      legs: cfg.legs ? ['hipL', 'kneeL', 'hipR', 'kneeR'].map(n => root.getObjectByName(n)) : null };
    inst.shown = shown;
    group.userData.custom = inst;
    instances.add(inst);
    play(inst, 'idle');
    return true;
  }

  function play(inst, state) {
    const next = inst.actions[state] || inst.actions.idle;
    if (!next || next === inst.current) return;
    inst.current?.fadeOut(.15);
    next.reset().fadeIn(.15).play();
    inst.current = next;
  }

  function setState(group, state) {
    const inst = group.userData.custom;
    if (!inst) return;
    inst.state = state === 'attack' ? inst.state : state;
    if (state === 'attack') { inst.hold = .45; inst.current = null; inst.mixer.stopAllAction(); }
    else if (inst.hold > 0) return;
    play(inst, state);
  }

  function update(dt) {
    for (const inst of instances) {
      inst.hold = Math.max(0, inst.hold - dt); inst.mixer.update(dt);
      // Models with no animations still get a walk bounce and an attack lean.
      if (Object.keys(inst.actions).length) continue;
      inst.time += dt;
      const walking = inst.state === 'walk';
      // Ease in and out of the walk so the legs don't snap.
      inst.stride += ((walking ? 1 : 0) - inst.stride) * Math.min(1, dt * 10);
      const step = inst.time * 9;
      if (inst.legs) {
        const [hipL, kneeL, hipR, kneeR] = inst.legs;
        hipL.rotation.x = Math.sin(step) * .5 * inst.stride;
        hipR.rotation.x = -Math.sin(step) * .5 * inst.stride;
        kneeL.rotation.x = Math.max(0, Math.cos(step + Math.PI)) * .9 * inst.stride;
        kneeR.rotation.x = Math.max(0, Math.cos(step)) * .9 * inst.stride;
      }
      inst.root.position.y = inst.lift + Math.abs(Math.cos(step)) * .04 * inst.stride + Math.sin(inst.time * 2) * .008;
      inst.root.rotation.x = inst.hold > 0 ? .18 * inst.hold / .45 : 0;
    }
  }

  return { attach, detach, setState, update, sounds: manifest.sounds || {} };
}
