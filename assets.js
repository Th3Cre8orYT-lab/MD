// Drop-in custom assets. List your own files in assets/manifest.json (see assets/README.md).
// Anything missing or broken is skipped, so the built-in shapes and sounds keep working.
export async function createAssets(THREE, scene, onError) {
  let manifest = { models: {}, sounds: {} };
  try {
    const res = await fetch('assets/manifest.json', { cache: 'no-cache' });
    if (res.ok) manifest = Object.assign(manifest, await res.json());
  } catch (e) { onError('assets/manifest.json could not be read. Check for a missing comma or quote.'); }

  const loaded = {}, instances = new Set();
  const entries = Object.entries(manifest.models || {});
  let cloneScene = s => s.clone();
  if (entries.length) {
    try {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      cloneScene = (await import('three/addons/utils/SkeletonUtils.js')).clone;
      const loader = new GLTFLoader();
      await Promise.all(entries.map(async ([id, cfg]) => {
        try { loaded[id] = { gltf: await loader.loadAsync('assets/' + cfg.file), cfg }; }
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
    root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    const shown = group.children.map(c => [c, c.visible]);
    group.children.forEach(c => c.visible = false);
    group.add(root);
    const mixer = new THREE.AnimationMixer(root), actions = {};
    for (const state of ['idle', 'walk', 'attack']) {
      const wanted = (cfg.animations?.[state] || state).toLowerCase();
      const clip = gltf.animations.find(c => c.name.toLowerCase() === wanted);
      if (clip) actions[state] = mixer.clipAction(clip);
    }
    const inst = { root, mixer, actions, current: null, hold: 0, hand: cfg.hand, lift: cfg.lift ?? 0, state: 'idle', time: 0 };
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
      inst.root.position.y = inst.lift + (walking ? Math.abs(Math.sin(inst.time * 10)) * .07 : Math.sin(inst.time * 2) * .012);
      inst.root.rotation.z = walking ? Math.sin(inst.time * 10) * .035 : 0;
      inst.root.rotation.x = inst.hold > 0 ? .18 * inst.hold / .45 : 0;
    }
  }

  return { attach, detach, setState, update, sounds: manifest.sounds || {} };
}
