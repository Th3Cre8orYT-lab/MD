// Drop-in custom assets. List your own files in assets/manifest.json (see assets/README.md).
// Anything missing or broken is skipped, so the built-in shapes and sounds keep working.
export async function createAssets(THREE, scene, onError) {
  let manifest = { models: {}, sounds: {} };
  try {
    const res = await fetch('assets/manifest.json', { cache: 'no-cache' });
    if (res.ok) manifest = Object.assign(manifest, await res.json());
  } catch (e) { onError('assets/manifest.json could not be read. Check for a missing comma or quote.'); }

  const loaded = {}, instances = new Set();

  // Rigs a one-piece model from measured joint positions (model units). Each limb is
  // [top, middle, end, radius, swing]; only vertices close to those lines move, so
  // coats and tails that pass nearby are not dragged along.
  function rigLimbs(scene, { legs, arms, tail, legWeighting }) {
    const meshes = [];
    scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) meshes.push(o); });
    const V = p => new THREE.Vector3(...p), smooth = v => THREE.MathUtils.smoothstep(v, 0, 1);
    const limbs = [...legs, ...arms].map(([top, mid, end, radius]) => ({ top: V(top), mid: V(mid), end: V(end), radius }));
    const line = new THREE.Line3(), near = new THREE.Vector3(), p = new THREE.Vector3();
    const measure = (a, b) => { line.set(a, b); const t = line.closestPointToPointParameter(p, true); return { t, d: line.at(t, near).distanceTo(p) }; };
    for (const mesh of meshes) {
      const pos = mesh.geometry.attributes.position, index = [], weight = [];
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i);
        let best = 0, limb = 0, segmentT = 0, lowerSegment = false;
        let sideLeg = null;
        if (legWeighting) {
          const leftDistance = Math.abs(p.x - legWeighting.leftX);
          const rightDistance = Math.abs(p.x - legWeighting.rightX);
          const leftSide = leftDistance <= rightDistance;
          const distance = Math.min(leftDistance, rightDistance);
          const leg = distance < legWeighting.width && p.z > legWeighting.back
            ? THREE.MathUtils.clamp((legWeighting.hip + .05 - p.y) / .1, 0, 1) : 0;
          if (leg > 0) {
            const shin = THREE.MathUtils.clamp((legWeighting.knee + .05 - p.y) / .1, 0, 1);
            sideLeg = { leftSide, leg, shin };
            best = leg;
            limb = leftSide ? 0 : 1;
          }
        }
        limbs.forEach((l, k) => {
          if (legWeighting && k < 2) return;
          const up = measure(l.top, l.mid), down = measure(l.mid, l.end);
          const useLower = down.d < up.d, chosen = useLower ? down : up;
          let w = smooth(1 - (chosen.d - l.radius) / .045);
          // Keep the shoulder/hip firmly attached, then blend smoothly through each joint.
          if (!useLower) w *= smooth(chosen.t / .5);
          if (w > best && !sideLeg) { best = w; limb = k; segmentT = chosen.t; lowerSegment = useLower; }
        });
        // Tail: everything behind the body below the given height, looser further out.
        const tailDistance = tail ? p.distanceTo(V(tail.root)) : 0;
        // Keep vertices at the tail base attached to the body; only weight the actual tail farther from its root.
        const loose = tail && best < .5 ? smooth((tail.behind + .12 - p.z) / .3) * smooth((tailDistance - .06) / .10) : 0;
        if (sideLeg) {
          const first = (sideLeg.leftSide ? 0 : 1) * 3 + 1;
          index.push(0, first, first + 1, 0);
          weight.push(1 - sideLeg.leg, sideLeg.leg * (1 - sideLeg.shin), sideLeg.leg * sideLeg.shin, 0);
        } else if (loose > 0) {
          const far = smooth((tailDistance - .22) / .35) * .65, first = limbs.length * 3 + 1;
          index.push(0, first, first + 1, 0);
          weight.push(1 - loose, loose * (1 - far), loose * far, 0);
        } else {
          const first = limb * 3 + 1;
          if (lowerSegment) {
            // Keep most of the shin attached to the knee bone; blend into the ankle
            // only close to the actual ankle pivot to prevent the back of the ankle stretching.
            // Keep the foot and ankle on the shin bone for now. The
            // generated ankle pivot was pulling the foot sideways and stretching
            // the ankle because this single-mesh model has no original joint data.
            index.push(0, first + 1, first + 1, 0);
            weight.push(1 - best, best, 0, 0);
          } else {
            const kneeBlend = THREE.MathUtils.smoothstep(segmentT, .68, 1);
            index.push(0, first, first + 1, 0);
            weight.push(1 - best, best * (1 - kneeBlend), best * kneeBlend, 0);
          }
        }
      }
      mesh.geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
      mesh.geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
      const base = new THREE.Bone(), bones = [base];
      limbs.forEach((l, k) => {
        const top = new THREE.Bone(), mid = new THREE.Bone(), end = new THREE.Bone();
        top.name = 'limb' + k; mid.name = 'limb' + k + 'b'; end.name = 'limb' + k + 'c';
        top.position.copy(l.top); mid.position.copy(l.mid).sub(l.top); end.position.copy(l.end).sub(l.mid);
        base.add(top); top.add(mid); mid.add(end); bones.push(top, mid, end);
      });
      if (tail) {
        const top = new THREE.Bone(), mid = new THREE.Bone();
        top.name = 'tail'; mid.name = 'tailTip';
        top.position.copy(V(tail.root)); mid.position.copy(V(tail.mid)).sub(top.position);
        base.add(top); top.add(mid); bones.push(top, mid);
      }
      const skinned = new THREE.SkinnedMesh(mesh.geometry, mesh.material);
      skinned.position.copy(mesh.position); skinned.quaternion.copy(mesh.quaternion); skinned.scale.copy(mesh.scale);
      skinned.add(base);
      mesh.parent.add(skinned); mesh.parent.remove(mesh);
      skinned.updateMatrixWorld(true);
      skinned.bind(new THREE.Skeleton(bones));
    }
  }

  // Gives a one-piece model with no skeleton a pair of legs that can step.
  // Settings are in the model's own units: hip height, knee height, how far out
  // the legs reach, and how far back (so a tail behind them is left alone).
  function rigLegs(scene, { hip, knee, width, back, center = 0, spread = .12, leftX, rightX }) {
    const meshes = [];
    scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) meshes.push(o); });
    const ramp = (y, at) => THREE.MathUtils.clamp((at + .05 - y) / .1, 0, 1);
    const separateHipCenters = Number.isFinite(leftX) && Number.isFinite(rightX);
    for (const mesh of meshes) {
      const pos = mesh.geometry.attributes.position, index = [], weight = [];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const leftDistance = separateHipCenters ? Math.abs(x - leftX) : Math.abs(x - center);
        const rightDistance = separateHipCenters ? Math.abs(x - rightX) : Math.abs(x - center);
        const leftSide = separateHipCenters ? leftDistance <= rightDistance : x < center;
        const thighBone = leftSide ? 1 : 3;
        const distance = separateHipCenters ? Math.min(leftDistance, rightDistance) : Math.abs(x - center);
        const leg = distance < width && z > back ? ramp(y, hip) : 0, shin = leg ? ramp(y, knee) : 0;
        index.push(0, thighBone, thighBone + 1, 0);
        weight.push(1 - leg, leg * (1 - shin), leg * shin, 0);
      }
      mesh.geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
      mesh.geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
      const bone = (name, px, py, parent) => { const b = new THREE.Bone(); b.name = name; b.position.set(px, py, 0); parent?.add(b); return b; };
      const base = bone('base', 0, 0);
      const hipL = bone('hipL', separateHipCenters ? leftX : center - spread, hip, base), kneeL = bone('kneeL', 0, knee - hip, hipL);
      const hipR = bone('hipR', separateHipCenters ? rightX : center + spread, hip, base), kneeR = bone('kneeR', 0, knee - hip, hipR);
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
          if (cfg.rig) rigLimbs(gltf.scene, cfg.rig);
          else if (cfg.legs) rigLegs(gltf.scene, cfg.legs);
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
    // A model may contain several meshes. rigLimbs creates a matching bone set
    // for each mesh, so animate every matching bone instead of only the first.
    const boneGroups = {}, tailBones = { top: [], tip: [] };
    root.traverse(o => {
      const match = /^limb(\d+)(b|c)?$/.exec(o.name);
      if (match) {
        const k = Number(match[1]);
        (boneGroups[k] ||= { top: [], mid: [], end: [] })[match[2] === 'b' ? 'mid' : match[2] === 'c' ? 'end' : 'top'].push(o);
      }
      if (o.name === 'tail') tailBones.top.push(o);
      if (o.name === 'tailTip') tailBones.tip.push(o);
    });
    const inst = { root, mixer, actions, current: null, hold: 0, hand: cfg.hand, lift: cfg.lift ?? 0, state: 'idle', time: 0, stride: 0,
      tail: cfg.rig?.tail ? [tailBones.top, tailBones.tip] : null,
      limbs: cfg.rig ? [...cfg.rig.legs, ...cfg.rig.arms].map((l, k) => ({ top: boneGroups[k]?.top || [], mid: boneGroups[k]?.mid || [], end: boneGroups[k]?.end || [], swing: l[4] })) : null,
      handBone: cfg.rig?.handLimb !== undefined ? (boneGroups[cfg.rig.handLimb]?.mid?.[0] || null) : null,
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
      if (Object.keys(inst.actions).length && !inst.limbs && !inst.tail && !inst.legs) continue;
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
      if (inst.tail) {
        // Slow swish when standing, quicker and wider when walking.
        const [tops, tips] = inst.tail, t = inst.time, w = inst.stride;
        inst.swish = (inst.swish || 0) + dt * (1.1 + .65 * w);
        tops.forEach(top => { top.rotation.y = Math.sin(inst.swish) * (.025 + .01 * w); });
        tips.forEach(tip => {
          tip.rotation.y = Math.sin(inst.swish - .65) * (.008 + .004 * w);
          tip.rotation.x = Math.sin(t * 1.1) * .004;
        });
      }
      if (inst.limbs) {
        const [legL, legR, armL, armR] = inst.limbs, s = Math.sin(step) * inst.stride;
        const rotate = (bones, axis, value) => bones.forEach(b => { b.rotation[axis] = value; });
        // The model faces along Z: swing the legs around X so they move
        // forward/back rather than sweeping sideways across the body.
        rotate(legL.top, 'x', s * .5);
        rotate(legR.top, 'x', -s * .5);
        const liftL = Math.max(0, Math.cos(step + Math.PI));
        const liftR = Math.max(0, Math.cos(step));
        rotate(legL.mid, 'x', liftL * .9 * inst.stride);
        rotate(legR.mid, 'x', liftR * .9 * inst.stride);
        // Keep the ankle rigid until the foot's actual pivot can be identified.
        rotate(legL.end, 'x', 0);
        rotate(legR.end, 'x', 0);
        // Arms counter-swing while walking, gently settle while idle, and move on attacks.
        const sway = Math.sin(inst.time * 2) * .045;
        const strike = inst.hold > 0 ? Math.sin(Math.PI * inst.hold / .45) : 0;
        rotate(armL.top, 'x', -s * armL.swing + sway);
        rotate(armR.top, 'x', s * armR.swing - sway - .38 * strike);
        rotate(armL.mid, 'x', .08 + Math.max(0, s) * .22);
        rotate(armR.mid, 'x', .08 + Math.max(0, -s) * .08);
      }
      // Keep the body level while walking; only a tiny idle sway remains.
      inst.root.position.y = inst.lift + Math.sin(inst.time * 2) * .004;
      inst.root.rotation.x = inst.hold > 0 ? .18 * inst.hold / .45 : 0;
    }
  }

  return { attach, detach, setState, update, sounds: manifest.sounds || {} };
}
