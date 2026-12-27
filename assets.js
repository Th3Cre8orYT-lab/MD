// Drop-in custom assets. List your own files in assets/manifest.json (see assets/README.md).
// Anything missing or broken is skipped, so the built-in shapes and sounds keep working.
export async function createAssets(THREE, scene, onError) {
  let manifest = { models: {}, sounds: {} };
  try {
    const res = await fetch('assets/manifest.json', { cache: 'no-cache' });
    if (res.ok) manifest = Object.assign(manifest, await res.json());
  } catch (e) { onError('assets/manifest.json could not be read. Check for a missing comma or quote.'); }

  const loaded = {}, instances = new Set();

  // Rigs a one-piece model from measured joint positions (model units).
  // legs and arms: [hip or shoulder, knee or elbow, foot or hand, radius, swing, lean]
  // feet: everything near a leg below this height moves with that foot.
  // tail: { root, boxes: [[minX, maxX, minY, maxY, maxZ]] } marks the vertices that swish.
  function rigLimbs(scene, { legs, arms, feet = -.7, split, tear, tail }) {
    const meshes = [];
    scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) meshes.push(o); });
    const V = p => new THREE.Vector3(...p), smooth = v => THREE.MathUtils.smoothstep(v, 0, 1);
    const limbs = [...legs, ...arms].map(([top, mid, end, radius]) => ({ top: V(top), mid: V(mid), end: V(end), radius }));
    const line = new THREE.Line3(), near = new THREE.Vector3(), p = new THREE.Vector3();
    const root = tail && V(tail.root), tailBone = limbs.length * 2 + 1;
    const measure = (a, b) => { line.set(a, b); const t = line.closestPointToPointParameter(p, true); return { t, d: line.at(t, near).distanceTo(p) }; };
    for (const mesh of meshes) {
      const geometry = mesh.geometry, pos = geometry.attributes.position, index = [], weight = [], owner = [];
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i);
        let best = 0, limb = 0, lower = 0, closest = Infinity;
        limbs.forEach((l, k) => {
          const up = measure(l.top, l.mid), down = measure(l.mid, l.end), isLower = down.d < up.d;
          let w = smooth(1 - (Math.min(up.d, down.d) - l.radius) / .05);
          // Fade in below the hip or shoulder so coats and sleeves bend instead of tearing.
          if (!isLower) w *= smooth(up.t / .5);
          // Boots and feet are wider than the leg, and move as one solid piece.
          if (k < 2 && p.y < feet && down.d < l.radius + .12) w = 1;
          // Big boots: with `split` set, everything below the ankle belongs to the foot on that side.
          if (split !== undefined && p.y < feet) w = k === (p.x < split ? 0 : 1) ? 1.001 : 0;
          // Where two limbs both claim a point (a hand beside a thigh), the nearer one gets it.
          const gap = Math.min(up.d, down.d) - l.radius;
          if (w > best || (tear && w === best && w > 0 && gap < closest)) { closest = gap; best = w; limb = k; lower = isLower ? .5 + smooth(down.t / .2) * .5 : smooth((up.t - .8) / .2) * .5; }
        });
        const inTail = tail && best < .5 && tail.boxes.some(([x0, x1, y0, y1, z1]) => p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1 && p.z < z1);
        if (inTail) {
          const d = p.distanceTo(root), loose = smooth(d / .25), far = smooth((d - .3) / .45);
          index.push(0, tailBone, tailBone + 1, 0);
          weight.push(1 - loose, loose * (1 - far), loose * far, 0);
          owner.push(-1);
        } else {
          index.push(0, limb * 2 + 1, limb * 2 + 2, 0);
          const full = Math.min(best, 1);
          weight.push(1 - full, full * (1 - lower), full * lower, 0);
          owner.push(limb < 2 && best > 0 ? limb : -1);
        }
      }
      // Some models have a sheet of triangles joining the two feet. It would stretch
      // with every step, so drop triangles that connect one leg to the other.
      if (geometry.index) {
        const old = geometry.index.array, kept = [];
        for (let i = 0; i < old.length; i += 3) {
          const t = [old[i], old[i + 1], old[i + 2]];
          const low = t.every(v => pos.getY(v) < feet);
          const hasL = t.some(v => owner[v] === 0), hasR = t.some(v => owner[v] === 1), loose = t.some(v => owner[v] === -1);
          // With `tear` set, hands that were modelled touching the legs or skirt are cut free.
          const side = v => weight[v * 4] > .5 ? -1 : (index[v * 4 + 1] - 1) / 2;
          const torn = tear && t.every(v => pos.getY(v) < .1) && t.some(v => side(v) > 1) && t.some(v => side(v) !== side(t.find(u => side(u) > 1)));
          if (!(torn || (hasL && hasR && t.some(v => pos.getY(v) < -.4)) || (low && loose && (hasL || hasR)))) kept.push(...t);
        }
        geometry.setIndex(kept);
      }
      geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
      geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
      const base = new THREE.Bone(), bones = [base];
      limbs.forEach((l, k) => {
        const top = new THREE.Bone(), mid = new THREE.Bone();
        top.name = 'limb' + k; mid.name = 'limb' + k + 'b';
        top.position.copy(l.top); mid.position.copy(l.mid).sub(l.top);
        base.add(top); top.add(mid); bones.push(top, mid);
      });
      if (tail) {
        const top = new THREE.Bone(), tip = new THREE.Bone();
        top.name = 'tail'; tip.name = 'tailTip';
        top.position.copy(root); tip.position.copy(V(tail.mid)).sub(root);
        base.add(top); top.add(tip); bones.push(top, tip);
      }
      const skinned = new THREE.SkinnedMesh(geometry, mesh.material);
      skinned.position.copy(mesh.position); skinned.quaternion.copy(mesh.quaternion); skinned.scale.copy(mesh.scale);
      skinned.add(base);
      mesh.parent.add(skinned); mesh.parent.remove(mesh);
      skinned.updateMatrixWorld(true);
      skinned.bind(new THREE.Skeleton(bones));
    }
  }

  const entries = Object.entries(manifest.models || {});
  let cloneScene = s => s.clone();
  if (entries.length) {
    try {
      const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/loaders/DRACOLoader.js')]);
      const draco = new DRACOLoader();
      draco.setDecoderPath('https://www.gstatic.com/draco/v1/decoders/');
      cloneScene = (await import('three/addons/utils/SkeletonUtils.js')).clone;
      const loader = new GLTFLoader();
      loader.setDRACOLoader(draco);
      await Promise.all(entries.map(async ([id, cfg]) => {
        try {
          const gltf = await loader.loadAsync('assets/' + cfg.file);
          if (cfg.rig) rigLimbs(gltf.scene, cfg.rig);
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
    // A model may contain several meshes, each with its own matching set of bones.
    const named = name => { const found = []; root.traverse(o => { if (o.name === name) found.push(o); }); return found; };
    const inst = { root, mixer, actions, current: null, hold: 0, hand: cfg.hand, lift: cfg.lift ?? 0, state: 'idle', time: 0, stride: 0,
      tail: cfg.rig?.tail ? [named('tail'), named('tailTip')] : null,
      limbs: cfg.rig ? [...cfg.rig.legs, ...cfg.rig.arms].map((l, k) => ({ top: named('limb' + k), mid: named('limb' + k + 'b'), swing: l[4] ?? .3, lean: l[5] ?? 0 })) : null,
      weaponArm: cfg.rig?.handLimb, handBone: cfg.rig?.handLimb !== undefined ? (named('limb' + cfg.rig.handLimb + 'b')[0] || null) : null };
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
      if (!inst.limbs) continue;
      inst.time += dt;
      // Ease in and out of the walk so the legs don't snap.
      inst.stride += ((inst.state === 'walk' ? 1 : 0) - inst.stride) * Math.min(1, dt * 10);
      const w = inst.stride, step = inst.time * 8, swing = Math.sin(step);
      const turn = (bones, axis, value) => bones.forEach(b => { b.rotation[axis] = value; });
      const [legL, legR, armL, armR] = inst.limbs;
      // Each knee bends only while its own leg is travelling forward.
      turn(legL.top, 'x', swing * legL.swing * w);
      turn(legR.top, 'x', -swing * legR.swing * w);
      turn(legL.mid, 'x', Math.max(0, -Math.cos(step)) * .7 * w);
      turn(legR.mid, 'x', Math.max(0, Math.cos(step)) * .7 * w);
      // Wide standing poses draw their feet inward while walking.
      turn(legL.top, 'z', legL.lean * w);
      turn(legR.top, 'z', legR.lean * w);
      // Arms swing opposite to the legs; whichever arm holds the weapon lifts to attack.
      const sway = Math.sin(inst.time * 2) * .035, strike = inst.hold > 0 ? Math.sin(Math.PI * inst.hold / .45) : 0;
      turn(armL.top, 'x', -swing * armL.swing * w + sway - (inst.weaponArm === 2 ? strike : 0));
      turn(armR.top, 'x', swing * armR.swing * w - sway - (inst.weaponArm === 2 ? 0 : strike));
      // Arms with a lean are held that far out from the body.
      turn(armL.top, 'z', armL.lean);
      turn(armR.top, 'z', armR.lean);
      turn(armL.mid, 'x', -Math.max(0, swing) * .25 * w);
      turn(armR.mid, 'x', -Math.max(0, -swing) * .25 * w);
      if (inst.tail) {
        // A slow swish when standing, quicker and wider when walking.
        const [tops, tips] = inst.tail;
        inst.swish = (inst.swish || 0) + dt * (2 + 3 * w);
        turn(tops, 'y', Math.sin(inst.swish) * (.14 + .08 * w));
        turn(tips, 'y', Math.sin(inst.swish - 1.1) * (.16 + .08 * w));
        turn(tips, 'x', Math.sin(inst.time * 1.7) * .06);
      }
      // A small rise on each step, and a tiny idle sway.
      inst.root.position.y = inst.lift + Math.abs(Math.cos(step)) * .03 * w + Math.sin(inst.time * 2) * .004;
      inst.root.rotation.x = inst.hold > 0 ? .12 * inst.hold / .45 : 0;
    }
  }

  return { attach, detach, setState, update, has: id => !!loaded[id], sounds: manifest.sounds || {} };
}
