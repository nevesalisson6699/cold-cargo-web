// 5-Sector freighter map, interactive doors, storm visuals, and 2D minimap renderer

import { WORLD_OBJECT_SPECS } from './puzzles.js?v=4';
import { createTexturePack } from './textures.js?v=4';

export const SECTORS = {
  A: { id: 'A', name: 'Setor A — Bote & Tanques Criogênicos' },
  B: { id: 'B', name: 'Setor B — Ala de Alojamentos' },
  C: { id: 'C', name: 'Setor C — Praça de Máquinas' },
  D: { id: 'D', name: 'Setor D — Porão de Carga' },
  E: { id: 'E', name: 'Setor E — Ponte & Proa (Arena Final)' },
};

export function getSectorAt(x, z) {
  if (z <= -28 && x >= -14 && x <= 14) return 'E';
  if (z < -14 && x > 7) return 'C';
  if (z < -14 && x < -7) return 'D';
  if (z < -14 && x >= -7 && x <= 7) return 'B';
  return 'A';
}

export function isIndoorsAt(x, z) {
  return z < -14.2 && (
    (x >= -7 && x <= 7 && z >= -28) ||
    (x > 7 && x <= 22 && z >= -30) ||
    (x < -7 && x >= -24 && z >= -32) ||
    (x >= -8 && x <= 8 && z >= -40 && z < -28)
  );
}

export function createShipMap({ THREE, scene, shootables, cameraObstacles }) {
  const colliders = [];
  const doors = {};
  const emergencyLights = [];
  const emergencyBulbs = [];
  const flickerBeacons = [];
  const containerSpecs = [];
  const interactables = {};

  const STORM_BG_COLOR = new THREE.Color(0x050b14);
  const INDOOR_BG_COLOR = new THREE.Color(0x020408);
  const LIGHTNING_BG_COLOR = new THREE.Color(0x23354f);

  function addBoxCollider(cx, cz, sx, sz) {
    const c = {
      minX: cx - sx / 2,
      maxX: cx + sx / 2,
      minZ: cz - sz / 2,
      maxZ: cz + sz / 2,
      enabled: true,
    };
    colliders.push(c);
    return c;
  }

  function resolveHorizontalCollision(pos, radius) {
    // Broad outer hull clamp (expanded ship length: z -56..18, 47x76 m)
    pos.x = THREE.MathUtils.clamp(pos.x, -23.6 + radius, 21.6 - radius);
    pos.z = THREE.MathUtils.clamp(pos.z, -55.4 + radius, 17.6 - radius);

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.enabled) continue;
      const nearestX = THREE.MathUtils.clamp(pos.x, c.minX, c.maxX);
      const nearestZ = THREE.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
      const dx = pos.x - nearestX;
      const dz = pos.z - nearestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          const leftPen = Math.abs(pos.x - c.minX);
          const rightPen = Math.abs(c.maxX - pos.x);
          const frontPen = Math.abs(pos.z - c.minZ);
          const backPen = Math.abs(c.maxZ - pos.z);
          const m = Math.min(leftPen, rightPen, frontPen, backPen);
          if (m === leftPen) pos.x = c.minX - radius;
          else if (m === rightPen) pos.x = c.maxX + radius;
          else if (m === frontPen) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
      }
    }
  }

  // Procedural texture pack (cached 256x256 CanvasTextures)
  const texPack = createTexturePack(THREE);

  // Materials
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0xaebbc9,
    map: texPack.cloneRepeat(texPack.deckFloor.map, 8, 8),
    bumpMap: texPack.cloneRepeat(texPack.deckFloor.bumpMap, 8, 8),
    bumpScale: 0.04,
    roughnessMap: texPack.cloneRepeat(texPack.deckFloor.roughnessMap, 8, 8),
    roughness: 0.85,
    metalness: 0.35,
  });
  const interiorFloorMat = new THREE.MeshStandardMaterial({
    color: 0xc2ccd6,
    map: texPack.cloneRepeat(texPack.interiorFloor.map, 4, 4),
    bumpMap: texPack.cloneRepeat(texPack.interiorFloor.bumpMap, 4, 4),
    bumpScale: 0.035,
    roughnessMap: texPack.cloneRepeat(texPack.interiorFloor.roughnessMap, 4, 4),
    roughness: 0.82,
    metalness: 0.38,
  });
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x151b22, roughness: 0.9, metalness: 0.25 });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xb5c2cf,
    map: texPack.cloneRepeat(texPack.metalWall.map, 3, 2),
    bumpMap: texPack.cloneRepeat(texPack.metalWall.bumpMap, 3, 2),
    bumpScale: 0.045,
    roughnessMap: texPack.cloneRepeat(texPack.metalWall.roughnessMap, 3, 2),
    roughness: 0.86,
    metalness: 0.28,
  });
  const innerWallMat = new THREE.MeshStandardMaterial({
    color: 0xc7d0d8,
    map: texPack.cloneRepeat(texPack.metalWall.map, 2, 2),
    bumpMap: texPack.cloneRepeat(texPack.metalWall.bumpMap, 2, 2),
    bumpScale: 0.04,
    roughnessMap: texPack.cloneRepeat(texPack.metalWall.roughnessMap, 2, 2),
    roughness: 0.84,
    metalness: 0.26,
  });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x677482, roughness: 0.45, metalness: 0.65 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x6a7684,
    map: texPack.cloneRepeat(texPack.interiorFloor.map, 4, 4),
    roughness: 0.9,
    metalness: 0.2,
  });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x5c6b7a, roughness: 0.42, metalness: 0.72 });
  const rustPipeMat = new THREE.MeshStandardMaterial({ color: 0x764c36, roughness: 0.72, metalness: 0.42 });
  const ductMat = new THREE.MeshStandardMaterial({
    color: 0xbec8d2,
    map: texPack.cloneRepeat(texPack.duct.map, 4, 1),
    bumpMap: texPack.cloneRepeat(texPack.duct.bumpMap, 4, 1),
    bumpScale: 0.035,
    roughness: 0.58,
    metalness: 0.58,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    color: 0xd0c2b0,
    map: texPack.crate.map,
    bumpMap: texPack.crate.bumpMap,
    bumpScale: 0.05,
    roughness: 0.86,
    metalness: 0.1,
  });
  const crateDarkMat = new THREE.MeshStandardMaterial({
    color: 0x43505e,
    map: texPack.metalWall.map,
    roughness: 0.68,
    metalness: 0.42,
  });
  const hazardMat = new THREE.MeshBasicMaterial({
    map: texPack.cloneRepeat(texPack.hazard.map, 3, 1),
    transparent: true,
    opacity: 0.78,
  });
  const coolStripMat = new THREE.MeshBasicMaterial({ color: 0x9ec5e8 });
  const screenCyanMat = new THREE.MeshBasicMaterial({ color: 0x2ea0c8 });
  const screenGreenMat = new THREE.MeshBasicMaterial({ color: 0x38b86a });

  function addPipe(x, y, z, len, radius = 0.11, axis = 'z', mat = pipeMat) {
    const geo = new THREE.CylinderGeometry(radius, radius, len, 10);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    else if (axis === 'z') m.rotation.x = Math.PI / 2;
    scene.add(m);
    // Flange rings along longer pipes for industrial detail
    if (len >= 4) {
      const flangeGeo = new THREE.CylinderGeometry(radius * 1.38, radius * 1.38, 0.12, 10);
      const count = Math.min(4, Math.max(2, Math.floor(len / 5)));
      for (let i = 0; i < count; i++) {
        const offset = (i / (count - 1) - 0.5) * (len - 0.8);
        const f = new THREE.Mesh(flangeGeo, crateDarkMat);
        f.position.set(
          x + (axis === 'x' ? offset : 0),
          y + (axis === 'y' ? offset : 0),
          z + (axis === 'z' ? offset : 0)
        );
        if (axis === 'x') f.rotation.z = Math.PI / 2;
        else if (axis === 'z') f.rotation.x = Math.PI / 2;
        scene.add(f);
      }
    }
    return m;
  }

  function addDuct(x, y, z, w, h, d) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ductMat);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  }

  function addHazardStrip(x, z, w, d) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), hazardMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.015, z);
    scene.add(m);
    return m;
  }

  function addCeilingStrip(x, y, z, w, d) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d), coolStripMat);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  }

  function addFlickerBeacon(x, y, z, baseHex = 0xff9f1c, phase = 0, rate = 3.2) {
    const mat = new THREE.MeshBasicMaterial({ color: baseHex });
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.26), crateDarkMat);
    housing.position.set(x, y + 0.06, z);
    scene.add(housing);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), mat);
    bulb.position.set(x, y - 0.05, z);
    scene.add(bulb);
    flickerBeacons.push({ mat, base: new THREE.Color(baseHex), dim: new THREE.Color(baseHex).multiplyScalar(0.18), phase, rate });
    return bulb;
  }

  function addCrateStack(x, z, w, h, d, stacked = false, collide = true) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), crateMat);
    base.position.set(x, h / 2, z);
    base.castShadow = true;
    base.receiveShadow = true;
    scene.add(base);
    shootables.push(base);
    cameraObstacles.push(base);
    if (stacked) {
      const top = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, h * 0.75, d * 0.72), crateDarkMat);
      top.position.set(x + w * 0.08, h + (h * 0.75) / 2, z - d * 0.05);
      top.rotation.y = 0.22;
      scene.add(top);
    }
    if (collide) {
      addBoxCollider(x, z, w, d);
      containerSpecs.push({ x, z, w, d, color: 0x5e4a32 });
    }
    return base;
  }

  function addStackedTopContainer(x, baseH, z, w, h, d, color) {
    const mat = new THREE.MeshStandardMaterial({
      color,
      map: texPack.cloneRepeat(texPack.container.map, Math.max(1, Math.round(Math.max(w, d) / 2.6)), 1),
      bumpMap: texPack.cloneRepeat(texPack.container.bumpMap, Math.max(1, Math.round(Math.max(w, d) / 2.6)), 1),
      bumpScale: 0.055,
      roughness: 0.78,
      metalness: 0.28,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, baseH + h / 2, z);
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  }

  function addFloor(cx, cz, w, d, mat = deckMat, y = -0.1) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), mat);
    m.position.set(cx, y, cz);
    m.receiveShadow = true;
    shootables.push(m);
    cameraObstacles.push(m);
    scene.add(m);
    return m;
  }

  function addWall(cx, cy, cz, w, h, d, mat = wallMat, collide = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(cx, cy, cz);
    m.castShadow = true;
    m.receiveShadow = true;
    shootables.push(m);
    cameraObstacles.push(m);
    scene.add(m);
    if (collide) addBoxCollider(cx, cz, w, d);
    return m;
  }

  function addSign(text, x, y, z, rotY = 0, color = '#d8e8f8') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(10, 16, 24, 0.9)';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 60);
    ctx.fillStyle = color;
    ctx.font = 'bold 26px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 34);
    const tex = new THREE.CanvasTexture(canvas);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.48),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    scene.add(mesh);
  }

  function addEmergencyLight(x, y, z, initialRed = true) {
    const bulbMat = new THREE.MeshBasicMaterial({ color: initialRed ? 0xff2a2a : 0xffd39b });
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.24), bulbMat);
    bulb.position.set(x, y, z);
    scene.add(bulb);
    const light = new THREE.PointLight(initialRed ? 0xff3b30 : 0xffb86b, initialRed ? 12 : 16, 15, 1.5);
    light.position.set(x, y - 0.35, z);
    scene.add(light);
    emergencyLights.push(light);
    emergencyBulbs.push(bulbMat);
  }

  function addInteractiveDoor({ id, x, z, orientation, width = 3.2, height = 3.2, initiallyLocked = true, initiallyOpen = false, label }) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    scene.add(group);

    const isEW = orientation === 'EW'; // runs along X (wall on X axis, doorway along Z) -> wait: doorway between B and C is at x=7, so door slab spans Z
    const sx = isEW ? 0.28 : width;
    const sz = isEW ? width : 0.28;

    const panelMat = new THREE.MeshStandardMaterial({
      color: initiallyLocked ? 0x9b4646 : 0x457a5f,
      map: texPack.metalWall.map,
      bumpMap: texPack.metalWall.bumpMap,
      bumpScale: 0.045,
      roughness: 0.62,
      metalness: 0.52,
    });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(sx, height, sz), panelMat);
    panel.position.y = height / 2;
    panel.castShadow = true;
    panel.receiveShadow = true;
    group.add(panel);
    shootables.push(panel);
    cameraObstacles.push(panel);

    const statusMat = new THREE.MeshBasicMaterial({
      color: initiallyLocked ? 0xff2a2a : 0x38d964,
    });
    const indicator = new THREE.Mesh(
      new THREE.BoxGeometry(isEW ? 0.38 : 0.65, 0.18, isEW ? 0.65 : 0.38),
      statusMat
    );
    indicator.position.y = height + 0.18;
    group.add(indicator);

    const collider = addBoxCollider(x, z, sx, sz);

    const door = {
      id,
      x,
      z,
      width,
      orientation,
      label,
      locked: initiallyLocked,
      open: initiallyOpen,
      group,
      panel,
      panelMat,
      statusMat,
      collider,
      targetY: initiallyOpen ? height - 0.15 : 0,
    };
    if (initiallyOpen) {
      panel.position.y = height / 2 + height - 0.15;
      collider.enabled = false;
    }
    doors[id] = door;
    return door;
  }

  function buildRailSegment(x1, z1, x2, z2) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const g = new THREE.Group();
    g.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    g.rotation.y = angle;
    for (const h of [1.1, 0.58]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, len), railMat);
      bar.position.y = h;
      g.add(bar);
    }
    const postCount = Math.max(2, Math.round(len / 3.2) + 1);
    for (let i = 0; i < postCount; i++) {
      const t = i / (postCount - 1) - 0.5;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.15, 0.09), railMat);
      post.position.set(0, 0.575, t * len);
      g.add(post);
    }
    scene.add(g);
  }

  function addContainer(x, z, w, h, d, color) {
    const rep = Math.max(1, Math.round(Math.max(w, d) / 2.6));
    const mat = new THREE.MeshStandardMaterial({
      color,
      map: texPack.cloneRepeat(texPack.container.map, rep, 1),
      bumpMap: texPack.cloneRepeat(texPack.container.bumpMap, rep, 1),
      bumpScale: 0.06,
      roughness: 0.78,
      metalness: 0.28,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    shootables.push(mesh);
    cameraObstacles.push(mesh);
    scene.add(mesh);
    // Steel top rim & bottom base trim so containers read as fabricated cargo units
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08), crateDarkMat);
    trim.position.set(x, h - 0.07, z);
    scene.add(trim);
    const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.12, d + 0.08), crateDarkMat);
    baseTrim.position.set(x, 0.06, z);
    scene.add(baseTrim);
    addBoxCollider(x, z, w, d);
    containerSpecs.push({ x, z, w, d, color });
    return mesh;
  }

  // Ocean & Hull
  const oceanGeo = new THREE.PlaneGeometry(460, 460, 28, 28);
  const oceanPosAttr = oceanGeo.attributes.position;
  const oceanBaseX = new Float32Array(oceanPosAttr.count);
  const oceanBaseY = new Float32Array(oceanPosAttr.count);
  for (let i = 0; i < oceanPosAttr.count; i++) {
    oceanBaseX[i] = oceanPosAttr.getX(i);
    oceanBaseY[i] = oceanPosAttr.getY(i);
  }
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x050e1c,
    roughness: 0.36,
    metalness: 0.65,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -2.4;
  scene.add(ocean);

  const hull = new THREE.Mesh(new THREE.BoxGeometry(47, 2.8, 76), hullMat);
  hull.position.set(-1, -1.42, -19);
  scene.add(hull);

  // Lighting (reused dynamically for indoor vs. outdoor contrast)
  const BASE_HEMI_OUT = 0.46;
  const BASE_HEMI_IN_OFF = 0.17;
  const BASE_HEMI_IN_ON = 0.32;
  const hemiLight = new THREE.HemisphereLight(0x3f608a, 0x0b1118, BASE_HEMI_OUT);
  scene.add(hemiLight);

  const BASE_MOON_INTENSITY = 0.62;
  const moonLight = new THREE.DirectionalLight(0x7ca2d4, BASE_MOON_INTENSITY);
  moonLight.position.set(18, 32, 18);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  moonLight.shadow.camera.near = 2;
  moonLight.shadow.camera.far = 110;
  const sd = 34;
  moonLight.shadow.camera.left = -sd;
  moonLight.shadow.camera.right = sd;
  moonLight.shadow.camera.top = sd;
  moonLight.shadow.camera.bottom = -sd;
  moonLight.shadow.bias = -0.0005;
  scene.add(moonLight);

  const lightningLight = new THREE.DirectionalLight(0xcfe4ff, 0);
  lightningLight.position.set(-24, 38, 24);
  scene.add(lightningLight);

  const deckLight = new THREE.PointLight(0x9bc0e8, 15, 34, 1.4);
  deckLight.position.set(0, 8.5, 6);
  scene.add(deckLight);

  // =========================================================================
  // SECTOR A — MAIN DECK (x: -16..16, z: -14..18)
  // =========================================================================
  addFloor(0, 2, 32, 32, deckMat);
  buildRailSegment(-16, -14, -16, 18);
  buildRailSegment(16, -14, 16, 18);
  buildRailSegment(-16, 18, 16, 18);
  // Deck perimeter colliders
  addBoxCollider(-16.1, 2, 0.4, 32);
  addBoxCollider(16.1, 2, 0.4, 32);
  addBoxCollider(0, 18.1, 32, 0.4);

  // Deck painted guide strips
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x45515e });
  for (const x of [-2.4, 2.4]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 28), lineMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, 0.01, 1);
    scene.add(strip);
  }

  // Deck containers (sightlines & cover; west corner hides Fuse Green!)
  addContainer(-10.2, 8.5, 2.6, 2.7, 6.2, 0x7a3f2d);
  addContainer(-10.2, 0.5, 2.6, 2.7, 6.2, 0x253c56);
  addContainer(-7.4, -7.8, 2.6, 2.7, 5.4, 0x2f4a3c);
  addContainer(10.2, 7.5, 2.6, 2.7, 6.2, 0x2f4a3c);
  addContainer(10.2, -0.5, 2.6, 5.2, 6.2, 0x7a3f2d);
  addContainer(7.2, -8.2, 2.6, 2.7, 5.2, 0x253c56);
  addContainer(-6.2, 13.0, 5.2, 2.4, 2.4, 0x4c5661);
  addContainer(6.2, 13.0, 5.2, 2.4, 2.4, 0x253c56);

  // Exterior wall wings of superstructure facing deck at z = -14
  addWall(-11.5, 3.1, -14, 9.0, 6.2, 0.6, wallMat, true);
  addWall(11.5, 3.1, -14, 9.0, 6.2, 0.6, wallMat, true);
  addSign('SETOR A — CONVÉS', 0, 4.15, -13.62, 0, '#9fc4e8');

  // Phase 9: freighter deck density (stacked upper containers, masts, bollards, pipes, beacons)
  addStackedTopContainer(-10.2, 2.7, 8.5, 2.6, 2.5, 6.2, 0x2a4054);
  addStackedTopContainer(-10.2, 2.7, 0.5, 2.6, 2.5, 6.2, 0x5c3627);
  addStackedTopContainer(10.2, 2.7, 7.5, 2.6, 2.5, 6.2, 0x3b4958);
  addStackedTopContainer(7.2, 2.7, -8.2, 2.6, 2.4, 5.2, 0x6e4733);
  addPipe(0, 5.35, -13.55, 22, 0.14, 'x', rustPipeMat);
  addPipe(0, 4.95, -13.55, 22, 0.1, 'x', pipeMat);
  addDuct(-5.6, 5.7, -13.5, 3.8, 0.45, 0.5);
  addDuct(5.6, 5.7, -13.5, 3.8, 0.45, 0.5);
  addHazardStrip(0, -13.1, 3.8, 1.0);
  addFlickerBeacon(-2.2, 3.55, -13.55, 0xff9f1c, 0.4, 2.8);
  addFlickerBeacon(2.2, 3.55, -13.55, 0xff9f1c, 1.9, 2.8);
  // Deck bollards & stern floodlight masts
  for (const bx of [-14.7, 14.7]) {
    for (const bz of [-8, 2, 11]) {
      addPipe(bx, 0.42, bz, 0.84, 0.22, 'y', crateDarkMat);
    }
    addPipe(bx, 3.2, 15.2, 6.4, 0.13, 'y', pipeMat);
    addFlickerBeacon(bx, 6.35, 15.0, 0x9ec5e8, bx > 0 ? 0.5 : 2.1, 0.9);
  }
  addCrateStack(-13.6, 15.0, 1.4, 1.0, 1.2, true, true);
  addCrateStack(13.6, 15.0, 1.4, 0.95, 1.1, false, true);

  // Expanded Cryo-Gas Freighter landmarks: 3 spherical cryogenic tanks + interconnecting pipes + smokestack
  const cryoTankMat = new THREE.MeshStandardMaterial({
    color: 0xb7c9d8,
    map: texPack.metalWall.map,
    bumpMap: texPack.metalWall.bumpMap,
    bumpScale: 0.035,
    roughness: 0.42,
    metalness: 0.62,
  });
  const cryoRingMat = new THREE.MeshStandardMaterial({ color: 0x3b4d5f, roughness: 0.48, metalness: 0.72 });
  const cryoGlowMat = new THREE.MeshBasicMaterial({ color: 0x5cc8ff });
  for (const [tx, tz] of [[-12.8, 4.4], [-12.8, -4.4], [12.8, -4.4]]) {
    const tank = new THREE.Mesh(new THREE.SphereGeometry(2.35, 18, 14), cryoTankMat);
    tank.position.set(tx, 3.85, tz);
    tank.castShadow = true;
    scene.add(tank);
    const band = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.14, 8, 22), cryoRingMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(tx, 3.85, tz);
    scene.add(band);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), cryoGlowMat);
    beacon.position.set(tx, 6.28, tz);
    scene.add(beacon);
  }
  // Overhead cryogenic pipelines connecting the spherical tanks
  addPipe(-12.8, 5.2, 0.0, 9.2, 0.2, 'z', cryoRingMat);
  addPipe(0.0, 5.4, -4.4, 25.6, 0.2, 'x', cryoRingMat);
  // Cargo smokestack / exhaust funnel above superstructure
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.55, 5.6, 12), rustPipeMat);
  stack.position.set(13.8, 8.8, -16.5);
  scene.add(stack);
  const stackBand = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.32, 0.7, 12), hazardMat);
  stackBand.position.set(13.8, 10.6, -16.5);
  scene.add(stackBand);
  // Starting Watch/Radio Shelter corner at stern (open front along -Z for clear exit)
  const radioDesk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 0.7), crateDarkMat);
  radioDesk.position.set(-2.2, 0.5, 11.4);
  scene.add(radioDesk);
  const deskLed = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.06), cryoGlowMat);
  deskLed.position.set(-2.2, 1.12, 11.15);
  scene.add(deskLed);
  addFlickerBeacon(-2.2, 2.2, 11.4, 0x5cc8ff, 0.9, 1.6);

  // Extraction Raft at stern (0, 0, 15.5)
  const raftGroup = new THREE.Group();
  raftGroup.position.set(WORLD_OBJECT_SPECS.raft.x, 0, WORLD_OBJECT_SPECS.raft.z);
  const raftBase = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.55, 2.1),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 })
  );
  raftBase.position.y = 0.28;
  raftBase.castShadow = true;
  raftGroup.add(raftBase);
  const raftBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const raftBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), raftBeaconMat);
  raftBeacon.position.set(0, 1.35, 0);
  raftGroup.add(raftBeacon);
  const raftLight = new THREE.PointLight(0xff2a2a, 10, 12, 1.5);
  raftLight.position.set(0, 1.5, 0);
  raftGroup.add(raftLight);
  scene.add(raftGroup);
  addBoxCollider(WORLD_OBJECT_SPECS.raft.x, WORLD_OBJECT_SPECS.raft.z, 3.2, 2.1);
  interactables.raft = { group: raftGroup, beaconMat: raftBeaconMat, light: raftLight };

  // =========================================================================
  // SECTOR B — CENTRAL CORRIDOR (x: -7..7, z: -28..-14)
  // =========================================================================
  const H = 6.2;
  addFloor(0, -21, 14, 14, interiorFloorMat);
  addWall(0, H, -21, 14.4, 0.5, 14.4, roofMat, false);

  // Front facade at z = -14 split for open deck doorway (x: -1.6..1.6)
  addWall(-4.3, H / 2, -14, 5.4, H, 0.6, wallMat, true);
  addWall(4.3, H / 2, -14, 5.4, H, 0.6, wallMat, true);
  addWall(0, 4.7, -14, 3.2, 3.0, 0.6, wallMat, false);

  // West wall x = -7 (doorway to Sector D at z = -21, width 3.2 -> z: -22.6..-19.4)
  addWall(-7, H / 2, -16.7, 0.5, H, 5.4, innerWallMat, true);
  addWall(-7, H / 2, -25.3, 0.5, H, 5.4, innerWallMat, true);
  addWall(-7, 4.7, -21, 0.5, 3.0, 3.2, innerWallMat, false);
  addSign('D: PORÃO', -6.68, 3.7, -21, Math.PI / 2, '#9fc4e8');

  // East wall x = 7 (doorway to Sector C at z = -21, width 3.2)
  addWall(7, H / 2, -16.7, 0.5, H, 5.4, innerWallMat, true);
  addWall(7, H / 2, -25.3, 0.5, H, 5.4, innerWallMat, true);
  addWall(7, 4.7, -21, 0.5, 3.0, 3.2, innerWallMat, false);
  addSign('C: MÁQUINAS', 6.68, 3.7, -21, -Math.PI / 2, '#ff9f1c');

  // North wall z = -28 (doorway to Sector E at x = 0, width 3.2)
  addWall(-4.3, H / 2, -28, 5.4, H, 0.5, innerWallMat, true);
  addWall(4.3, H / 2, -28, 5.4, H, 0.5, innerWallMat, true);
  addWall(0, 4.7, -28, 3.2, 3.0, 0.5, innerWallMat, false);
  addSign('E: PONTE', 0, 3.7, -27.68, 0, '#ff4d4f');

  // Interactive doors for B→C and B→E
  addInteractiveDoor({
    id: 'door_engine',
    x: 7,
    z: -21,
    orientation: 'EW',
    initiallyLocked: true,
    initiallyOpen: false,
    label: 'SALA DE MÁQUINAS',
  });
  addInteractiveDoor({
    id: 'door_bridge',
    x: 0,
    z: -28,
    orientation: 'NS',
    initiallyLocked: true,
    initiallyOpen: false,
    label: 'PONTE DE COMANDO',
  });

  // Safe / Terminal in Sector B (-4.2, -26.0)
  const safeMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.35, 0.8),
    new THREE.MeshStandardMaterial({ color: 0x3b4958, roughness: 0.5, metalness: 0.65 })
  );
  safeMesh.position.set(WORLD_OBJECT_SPECS.safe.x, 0.675, WORLD_OBJECT_SPECS.safe.z);
  safeMesh.castShadow = true;
  scene.add(safeMesh);
  const safeLedMat = new THREE.MeshBasicMaterial({ color: 0xff9f1c });
  const safeLed = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.05), safeLedMat);
  safeLed.position.set(WORLD_OBJECT_SPECS.safe.x, 1.0, WORLD_OBJECT_SPECS.safe.z + 0.42);
  scene.add(safeLed);
  addBoxCollider(WORLD_OBJECT_SPECS.safe.x, WORLD_OBJECT_SPECS.safe.z, 1.1, 0.8);
  interactables.safe = { ledMat: safeLedMat, unlocked: false };

  addEmergencyLight(0, 5.5, -18.5, false);
  addEmergencyLight(0, 5.5, -24.5, true);

  // Phase 9: corridor ceiling duct, pipes, cool strips, hazard thresholds & maintenance crates
  addDuct(0, 5.45, -21, 1.25, 0.5, 13.0);
  addPipe(-6.45, 4.8, -21, 12.8, 0.11, 'z', rustPipeMat);
  addPipe(6.45, 4.8, -21, 12.8, 0.11, 'z', pipeMat);
  addPipe(-6.45, 4.4, -21, 12.8, 0.08, 'z', pipeMat);
  addCeilingStrip(0, 5.72, -16.2, 2.2, 0.18);
  addCeilingStrip(0, 5.72, -26.2, 2.2, 0.18);
  addHazardStrip(0, -14.8, 3.4, 0.8);
  addHazardStrip(6.2, -21, 0.8, 3.4);
  addHazardStrip(-6.2, -21, 0.8, 3.4);
  addHazardStrip(0, -27.2, 3.4, 0.8);
  addFlickerBeacon(6.45, 3.85, -19.2, 0xff9f1c, 0.3, 4.1);
  addFlickerBeacon(0, 3.85, -27.45, 0xff5a36, 1.7, 3.6);
  addFlickerBeacon(-4.2, 2.6, -25.4, 0xff9f1c, 2.4, 2.5);
  addCrateStack(5.6, -15.4, 1.2, 0.9, 1.2, true, true);

  // Expanded Ala de Alojamentos: crew bunks, lockers, lounge round table & mess table (non-blocking)
  const bunkMat = new THREE.MeshStandardMaterial({ color: 0x3f4c58, roughness: 0.85, metalness: 0.15 });
  const mattressMat = new THREE.MeshStandardMaterial({ color: 0x5a636c, roughness: 0.92, metalness: 0.02 });
  // Crew cabins along west/east flanks (tucked close to walls so central corridor stays clear)
  for (const bx of [-5.85, 5.85]) {
    const bunk = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.25, 2.0), bunkMat);
    bunk.position.set(bx, 0.45, -23.6);
    scene.add(bunk);
    const matt = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 1.86), mattressMat);
    matt.position.set(bx, 0.65, -23.6);
    scene.add(matt);
    const topBunk = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.2, 2.0), bunkMat);
    topBunk.position.set(bx, 1.55, -23.6);
    scene.add(topBunk);
    const locker = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.0, 0.85), crateDarkMat);
    locker.position.set(bx, 1.0, -17.8);
    scene.add(locker);
  }
  // Small lounge round table (west side of corridor) & mess/galley counter (east side)
  const loungeTable = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 12), crateMat);
  loungeTable.position.set(-5.35, 0.78, -26.2);
  scene.add(loungeTable);
  const loungeLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.76, 8), crateDarkMat);
  loungeLeg.position.set(-5.35, 0.38, -26.2);
  scene.add(loungeLeg);
  const messTable = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.09, 2.4), crateMat);
  messTable.position.set(5.4, 0.78, -25.4);
  scene.add(messTable);
  const messBase = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.74, 2.0), crateDarkMat);
  messBase.position.set(5.4, 0.37, -25.4);
  scene.add(messBase);

  // =========================================================================
  // SECTOR C — ENGINE ROOM (x: 7..22, z: -30..-14)
  // =========================================================================
  addFloor(14.5, -22, 15, 16, interiorFloorMat);
  addWall(14.5, H, -22, 15.6, 0.5, 16.6, roofMat, false);
  addWall(22, H / 2, -22, 0.5, H, 16, innerWallMat, true);
  addWall(14.5, H / 2, -14, 15, H, 0.5, innerWallMat, true);
  addWall(14.5, H / 2, -30, 15, H, 0.5, innerWallMat, true);
  // Short stub segments closing east wall of B vs west of C
  addWall(7, H / 2, -29, 0.5, H, 2.0, innerWallMat, true);

  // Pipes & Generator machine
  const genBody = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.2, 4.2),
    new THREE.MeshStandardMaterial({ color: 0x3b4d41, roughness: 0.6, metalness: 0.5 })
  );
  genBody.position.set(WORLD_OBJECT_SPECS.generator.x, 1.1, WORLD_OBJECT_SPECS.generator.z);
  genBody.castShadow = true;
  scene.add(genBody);
  const genBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const genBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), genBeaconMat);
  genBeacon.position.set(WORLD_OBJECT_SPECS.generator.x, 2.45, WORLD_OBJECT_SPECS.generator.z);
  scene.add(genBeacon);
  addBoxCollider(WORLD_OBJECT_SPECS.generator.x, WORLD_OBJECT_SPECS.generator.z, 2.6, 4.2);
  interactables.generator = { beaconMat: genBeaconMat };

  // Fuse Panel
  const fusePanelMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.8, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x2f3b4a, roughness: 0.55, metalness: 0.6 })
  );
  fusePanelMesh.position.set(WORLD_OBJECT_SPECS.fusePanel.x, 1.15, WORLD_OBJECT_SPECS.fusePanel.z);
  scene.add(fusePanelMesh);
  const fuseLedMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const fuseLed = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 0.06), fuseLedMat);
  fuseLed.position.set(WORLD_OBJECT_SPECS.fusePanel.x, 1.85, WORLD_OBJECT_SPECS.fusePanel.z + 0.3);
  scene.add(fuseLed);
  addBoxCollider(WORLD_OBJECT_SPECS.fusePanel.x, WORLD_OBJECT_SPECS.fusePanel.z, 1.5, 0.55);
  interactables.fusePanel = { ledMat: fuseLedMat };

  addEmergencyLight(14.5, 5.5, -18.5, true);
  addEmergencyLight(16.5, 5.5, -26.0, true);

  // Phase 9: engine room pipes, overhead exhaust duct, hazard perimeter & supply crates
  addDuct(18.2, 5.35, -21.2, 2.4, 0.65, 11.5);
  addPipe(18.2, 4.2, -21.2, 5.4, 0.24, 'y', rustPipeMat);
  addPipe(18.2, 4.6, -25.5, 8.6, 0.18, 'z', rustPipeMat);
  addPipe(21.35, 4.5, -22, 14.5, 0.14, 'z', pipeMat);
  addPipe(21.35, 3.9, -22, 14.5, 0.1, 'z', rustPipeMat);
  addPipe(14.5, 4.7, -14.55, 13.5, 0.12, 'x', pipeMat);
  addCeilingStrip(11.5, 5.72, -18.0, 2.4, 0.18);
  addHazardStrip(18.2, -18.5, 3.6, 0.65);
  addHazardStrip(18.2, -23.9, 3.6, 0.65);
  addHazardStrip(14.8, -27.4, 2.2, 0.65);
  addFlickerBeacon(16.7, 2.9, -19.0, 0xff9f1c, 0.6, 5.2);
  addFlickerBeacon(16.7, 2.9, -23.4, 0xff9f1c, 2.1, 4.4);
  addFlickerBeacon(14.8, 2.6, -27.8, 0xff9f1c, 1.1, 3.1);
  addCrateStack(20.4, -28.4, 1.3, 1.0, 1.3, true, true);
  addCrateStack(8.8, -15.4, 1.2, 0.85, 1.0, false, true);

  // Secondary compressor drum & valve wheel in Praça de Máquinas
  const compDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.6, 12), cryoRingMat);
  compDrum.rotation.z = Math.PI / 2;
  compDrum.position.set(14.5, 4.1, -24.5);
  scene.add(compDrum);
  const valveWheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 6, 12), hazardMat);
  valveWheel.position.set(21.45, 1.6, -21.2);
  valveWheel.rotation.y = Math.PI / 2;
  scene.add(valveWheel);

  // =========================================================================
  // SECTOR D — CARGO HOLD (x: -24..-7, z: -32..-14)
  // =========================================================================
  addFloor(-15.5, -23, 17, 18, interiorFloorMat);
  addWall(-15.5, H, -23, 17.6, 0.5, 18.6, roofMat, false);
  addWall(-24, H / 2, -23, 0.5, H, 18, innerWallMat, true);
  addWall(-15.5, H / 2, -14, 17, H, 0.5, innerWallMat, true);
  addWall(-15.5, H / 2, -32, 17, H, 0.5, innerWallMat, true);
  addWall(-7, H / 2, -30, 0.5, H, 4.0, innerWallMat, true);

  // Simple navigable cargo container maze
  addContainer(-13.0, -20.5, 2.2, 2.6, 4.2, 0x7a3f2d);
  addContainer(-18.5, -25.5, 2.2, 2.6, 4.2, 0x253c56);
  addContainer(-13.0, -26.8, 4.4, 2.6, 2.0, 0x4c5661);
  addEmergencyLight(-12.0, 5.5, -18.0, true);
  addEmergencyLight(-19.5, 5.5, -28.0, true);

  // Phase 9: cargo hold upper container tiers, gantry beams, ducting & wooden crates
  addStackedTopContainer(-13.0, 2.6, -20.5, 2.2, 2.2, 4.2, 0x39434f);
  addStackedTopContainer(-18.5, 2.6, -25.5, 2.2, 2.2, 4.2, 0x5c3627);
  addStackedTopContainer(-13.0, 2.6, -26.8, 4.4, 2.1, 2.0, 0x2f4a3c);
  addDuct(-23.25, 4.7, -23, 0.6, 0.6, 16.5);
  addPipe(-15.5, 5.4, -19.2, 15.6, 0.13, 'x', pipeMat);
  addPipe(-15.5, 5.4, -27.2, 15.6, 0.13, 'x', rustPipeMat);
  addCeilingStrip(-15.5, 5.72, -16.8, 2.4, 0.18);
  addFlickerBeacon(-23.35, 3.8, -21.0, 0xff9f1c, 0.8, 3.8);
  addFlickerBeacon(-23.35, 3.8, -28.0, 0xff9f1c, 2.5, 2.9);
  addFlickerBeacon(-8.1, 3.6, -21.0, 0xff9f1c, 1.3, 4.6);
  addCrateStack(-22.6, -30.5, 1.2, 0.9, 1.2, true, true);

  // =========================================================================
  // SECTOR E — BRIDGE (x: -8..8, z: -40..-28)
  // =========================================================================
  addFloor(0, -34, 16, 12, interiorFloorMat);
  addWall(0, H, -34, 16.6, 0.5, 12.6, roofMat, false);
  addWall(-8, H / 2, -34, 0.5, H, 12, innerWallMat, true);
  addWall(8, H / 2, -34, 0.5, H, 12, innerWallMat, true);
  // Expanded bow exit door from Bridge (E) into Proa / Final Boss Arena (z: -56..-40)
  addWall(-4.8, H / 2, -40, 6.4, H, 0.5, innerWallMat, true);
  addWall(4.8, H / 2, -40, 6.4, H, 0.5, innerWallMat, true);
  addWall(0, 4.7, -40, 3.2, 3.0, 0.5, innerWallMat, false);
  addFloor(0, -48, 22, 16, deckMat);
  buildRailSegment(-11, -56, 11, -56);
  buildRailSegment(-11, -40, -11, -56);
  buildRailSegment(11, -40, 11, -56);
  addBoxCollider(-11.1, -48, 0.4, 16);
  addBoxCollider(11.1, -48, 0.4, 16);
  addBoxCollider(0, -56.1, 22, 0.4);
  // Helipad 'H' ring & corner flare beacons on the bow arena
  const heliPadRing = new THREE.Mesh(
    new THREE.RingGeometry(3.2, 3.6, 24),
    new THREE.MeshBasicMaterial({ color: 0xf0b429, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
  );
  heliPadRing.rotation.x = -Math.PI / 2;
  heliPadRing.position.set(0, 0.03, -48.5);
  scene.add(heliPadRing);
  addFlickerBeacon(-9.5, 2.4, -54.5, 0xff4d4f, 0.2, 5.0);
  addFlickerBeacon(9.5, 2.4, -54.5, 0xff4d4f, 1.8, 5.0);

  // Infiltration Boat docked along stern starboard/center water edge (opening cutscene landmark)
  const boatGroup = new THREE.Group();
  boatGroup.position.set(-4.2, -1.5, 19.6);
  const boatHull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.75, 5.2), crateDarkMat);
  boatGroup.add(boatHull);
  const boatLamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), cryoGlowMat);
  boatLamp.position.set(0, 0.9, -2.0);
  boatGroup.add(boatLamp);
  scene.add(boatGroup);

  // Lightweight Rescue Helicopter (approaches bow arena during final boss fight)
  const heliGroup = new THREE.Group();
  heliGroup.visible = false;
  heliGroup.position.set(0, 14, -95);
  const heliBody = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 1.9, 6.2),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.42, metalness: 0.35 })
  );
  heliGroup.add(heliBody);
  const heliTail = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 4.8), crateDarkMat);
  heliTail.position.set(0, 0.3, -5.0);
  heliGroup.add(heliTail);
  const heliRotor = new THREE.Group();
  heliRotor.position.set(0, 1.2, 0.2);
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.08, 0.42), crateDarkMat);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 9.6), crateDarkMat);
  heliRotor.add(blade1, blade2);
  heliGroup.add(heliRotor);
  const heliBeam = new THREE.Mesh(
    new THREE.ConeGeometry(4.6, 12.5, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
  );
  heliBeam.position.set(0, -6.5, 0);
  heliGroup.add(heliBeam);
  const heliStrobeMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const heliStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), heliStrobeMat);
  heliStrobe.position.set(0, 1.35, -6.8);
  heliGroup.add(heliStrobe);
  scene.add(heliGroup);

  function updateHelicopter(dt, active, progress, timeSec) {
    heliGroup.visible = active;
    if (!active) return;
    const p = Math.max(0, Math.min(1, progress));
    heliGroup.position.set(
      Math.sin(timeSec * 0.65) * (1.2 - p * 0.7),
      13.5 - p * 5.2 + Math.sin(timeSec * 2.1) * 0.28,
      THREE.MathUtils.lerp(-96, -48.5, p)
    );
    heliRotor.rotation.y += dt * 22;
    heliStrobeMat.color.setHex(Math.floor(timeSec * 4) % 2 === 0 ? 0xff2a2a : 0xf8fafc);
  }
  addWall(-6.5, H / 2, -28, 3.0, H, 0.5, innerWallMat, true);
  addWall(6.5, H / 2, -28, 3.0, H, 0.5, innerWallMat, true);

  // Distress Radio console
  const radioConsole = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.3, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x2b3948, roughness: 0.45, metalness: 0.65 })
  );
  radioConsole.position.set(WORLD_OBJECT_SPECS.radio.x, 0.65, WORLD_OBJECT_SPECS.radio.z);
  scene.add(radioConsole);
  const radioLedMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const radioLed = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 0.08), radioLedMat);
  radioLed.position.set(WORLD_OBJECT_SPECS.radio.x, 1.48, WORLD_OBJECT_SPECS.radio.z + 0.35);
  scene.add(radioLed);
  addBoxCollider(WORLD_OBJECT_SPECS.radio.x, WORLD_OBJECT_SPECS.radio.z, 3.4, 1.2);
  interactables.radio = { ledMat: radioLedMat };
  addEmergencyLight(0, 5.5, -34.5, true);

  // Phase 9: bridge monitors, overhead cable duct, rear handrail & flickering beacon
  const monL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.08), screenCyanMat);
  monL.position.set(-1.05, 1.55, WORLD_OBJECT_SPECS.radio.z - 0.15);
  monL.rotation.y = 0.22;
  scene.add(monL);
  const monR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.08), screenGreenMat);
  monR.position.set(1.05, 1.55, WORLD_OBJECT_SPECS.radio.z - 0.15);
  monR.rotation.y = -0.22;
  scene.add(monR);
  addDuct(0, 5.45, -34, 1.2, 0.45, 10.6);
  addPipe(0, 4.9, -39.4, 14.4, 0.1, 'x', pipeMat);
  addCeilingStrip(-4.2, 5.72, -34.0, 2.2, 0.18);
  addCeilingStrip(4.2, 5.72, -34.0, 2.2, 0.18);
  buildRailSegment(-6.5, -39.1, 6.5, -39.1);
  addHazardStrip(0, -35.8, 3.8, 0.7);
  addFlickerBeacon(-5.5, 3.9, -39.35, 0xff9f1c, 0.2, 3.4);
  addFlickerBeacon(5.5, 3.9, -39.35, 0xff9f1c, 1.8, 3.4);

  // =========================================================================
  // Rain Particles (density controlled by graphics setting)
  // =========================================================================
  const MAX_RAIN = 900;
  let activeRainCount = 650;
  const rainPositions = new Float32Array(MAX_RAIN * 6);
  const rainDrops = [];
  for (let i = 0; i < MAX_RAIN; i++) {
    rainDrops.push({
      x: (Math.random() - 0.5) * 40,
      y: Math.random() * 19,
      z: -14.2 + Math.random() * 36,
      speed: 17 + Math.random() * 8,
    });
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0x9bb8d6, transparent: true, opacity: 0.38 });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  scene.add(rainLines);

  let nextLightningTimer = 9 + Math.random() * 6;
  let lightningFlashTimer = 0;
  let generatorActive = false;

  function setGraphicsQuality(level) {
    if (level === 'low') {
      activeRainCount = 280;
      moonLight.castShadow = false;
    } else if (level === 'high') {
      activeRainCount = 900;
      moonLight.castShadow = true;
    } else {
      activeRainCount = 600;
      moonLight.castShadow = true;
    }
    rainGeo.setDrawRange(0, activeRainCount * 2);
  }
  setGraphicsQuality('medium');

  function setGeneratorVisuals(active) {
    generatorActive = active;
    interactables.generator.beaconMat.color.setHex(active ? 0x38d964 : 0xff2a2a);
    interactables.fusePanel.ledMat.color.setHex(active ? 0x38d964 : 0xff2a2a);
    for (let i = 0; i < emergencyLights.length; i++) {
      emergencyLights[i].color.setHex(active ? 0x45e070 : 0xff3b30);
      emergencyLights[i].intensity = active ? 17 : 11;
      emergencyBulbs[i].color.setHex(active ? 0x86f09e : 0xff2a2a);
    }
  }

  function setExtractionBeacon(ready) {
    interactables.raft.beaconMat.color.setHex(ready ? 0x38d964 : 0xff2a2a);
    interactables.raft.light.color.setHex(ready ? 0x38d964 : 0xff2a2a);
    interactables.raft.light.intensity = ready ? 22 : 10;
    interactables.radio.ledMat.color.setHex(ready ? 0x38d964 : 0xff2a2a);
  }

  function unlockDoor(doorId) {
    const d = doors[doorId];
    if (!d) return;
    d.locked = false;
    d.open = true;
    d.targetY = 3.1;
    d.collider.enabled = false;
    d.panelMat.color.setHex(0x2c4b3c);
    d.statusMat.color.setHex(0x38d964);
  }

  function resetDoorsAndVisuals() {
    for (const d of Object.values(doors)) {
      d.locked = true;
      d.open = false;
      d.targetY = 0;
      d.panel.position.y = 1.6;
      d.collider.enabled = true;
      d.panelMat.color.setHex(0x5c2b2b);
      d.statusMat.color.setHex(0xff2a2a);
    }
    interactables.safe.unlocked = false;
    interactables.safe.ledMat.color.setHex(0xff9f1c);
    setGeneratorVisuals(false);
    setExtractionBeacon(false);
  }

  function update(dt, timeSec, isIndoors, graphicsQuality, onThunder) {
    // Animate doors smoothly
    for (const d of Object.values(doors)) {
      const target = 1.6 + d.targetY;
      d.panel.position.y = THREE.MathUtils.lerp(d.panel.position.y, target, Math.min(1, dt * 6));
    }

    // Fog density adapted to indoor/outdoor + graphics quality (cold dense fog outdoors)
    const baseOut = graphicsQuality === 'low' ? 0.022 : graphicsQuality === 'high' ? 0.028 : 0.025;
    const targetFog = isIndoors ? (generatorActive ? 0.010 : 0.015) : baseOut;
    scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, targetFog, Math.min(1, dt * 4));

    // Indoor vs. outdoor ambient/moonlight contrast (reusing existing lights)
    const targetHemi = isIndoors ? (generatorActive ? BASE_HEMI_IN_ON : BASE_HEMI_IN_OFF) : BASE_HEMI_OUT;
    hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, targetHemi, Math.min(1, dt * 4));
    const targetDeckLight = isIndoors ? 2.5 : 15;
    deckLight.intensity = THREE.MathUtils.lerp(deckLight.intensity, targetDeckLight, Math.min(1, dt * 4));

    // Blinking/flickering amber warning beacons (emissive only, zero extra PointLights)
    for (let i = 0; i < flickerBeacons.length; i++) {
      const b = flickerBeacons[i];
      const wave = 0.5 + 0.5 * Math.sin(timeSec * b.rate + b.phase);
      const jitter = Math.sin(timeSec * 19.3 + b.phase * 3.7) > 0.88 ? 0.25 : 1.0;
      b.mat.color.lerpColors(b.dim, b.base, wave * jitter);
    }
    if (!generatorActive) {
      for (let i = 0; i < emergencyLights.length; i++) {
        const pulse = 0.72 + 0.28 * Math.sin(timeSec * (2.3 + i * 0.4) + i * 1.37);
        const drop = Math.sin(timeSec * (11.7 + i * 2.1) + i * 4.1) > 0.88 ? 0.3 : 1.0;
        emergencyLights[i].intensity = 9.5 * pulse * drop;
      }
    }

    // Rain particles
    rainLines.visible = !isIndoors;
    if (!isIndoors) {
      for (let i = 0; i < activeRainCount; i++) {
        const drop = rainDrops[i];
        drop.y -= drop.speed * dt;
        drop.x -= 4.2 * dt;
        if (drop.y < 0) {
          drop.y = 17 + Math.random() * 4;
          drop.x = (Math.random() - 0.5) * 40;
          drop.z = -14.2 + Math.random() * 36;
        }
        if (drop.x < -20) drop.x += 40;
        const idx = i * 6;
        rainPositions[idx] = drop.x;
        rainPositions[idx + 1] = drop.y;
        rainPositions[idx + 2] = drop.z;
        rainPositions[idx + 3] = drop.x - 0.32;
        rainPositions[idx + 4] = drop.y - 1.05;
        rainPositions[idx + 5] = drop.z + 0.14;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    // Ocean waves
    for (let i = 0; i < oceanPosAttr.count; i++) {
      const ox = oceanBaseX[i];
      const oy = oceanBaseY[i];
      oceanPosAttr.setZ(
        i,
        Math.sin(ox * 0.075 + timeSec * 1.35) * 0.55 +
        Math.cos(oy * 0.07 + timeSec * 1.05) * 0.48
      );
    }
    oceanPosAttr.needsUpdate = true;

    // Lightning flashes
    nextLightningTimer -= dt;
    if (nextLightningTimer <= 0) {
      lightningFlashTimer = 0.18;
      nextLightningTimer = 8 + Math.random() * 8;
      onThunder?.();
    }
    if (lightningFlashTimer > 0) {
      lightningFlashTimer -= dt;
      const t = Math.max(0, lightningFlashTimer / 0.18);
      const flicker = t > 0.55 ? 1.0 : t > 0.35 ? 0.25 : t * 2.2;
      lightningLight.intensity = 3.2 * flicker;
      moonLight.intensity = BASE_MOON_INTENSITY + 1.4 * flicker;
      scene.background.lerpColors(STORM_BG_COLOR, LIGHTNING_BG_COLOR, 0.55 * flicker);
    } else {
      lightningLight.intensity = 0;
      moonLight.intensity = isIndoors ? BASE_MOON_INTENSITY * 0.42 : BASE_MOON_INTENSITY;
      scene.background.copy(isIndoors ? INDOOR_BG_COLOR : STORM_BG_COLOR);
    }
  }

  function drawMinimap(canvas, playerPos, yaw, enemies, pickups, currentSector, extractionReady, timeSec, objectiveTarget = null) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(5, 10, 16, 0.9)';
    ctx.fillRect(0, 0, w, h);

    // Map bounds covering x: -25..23 (48m), z: -41..19 (60m)
    const pad = 6;
    const minX = -25;
    const maxX = 23;
    const minZ = -41;
    const maxZ = 19;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    const toX = (wx) => pad + ((wx - minX) / spanX) * (w - pad * 2);
    const toY = (wz) => pad + ((wz - minZ) / spanZ) * (h - pad * 2);
    const scX = (w - pad * 2) / spanX;
    const scZ = (h - pad * 2) / spanZ;

    // Sector footprints
    const sectorRects = [
      { id: 'A', x: -16, z: -14, w: 32, d: 32 },
      { id: 'B', x: -7, z: -28, w: 14, d: 14 },
      { id: 'C', x: 7, z: -30, w: 15, d: 16 },
      { id: 'D', x: -24, z: -32, w: 17, d: 18 },
      { id: 'E', x: -8, z: -40, w: 16, d: 12 },
    ];
    for (const s of sectorRects) {
      ctx.fillStyle = s.id === currentSector ? 'rgba(58, 92, 128, 0.72)' : 'rgba(24, 34, 46, 0.85)';
      ctx.fillRect(toX(s.x), toY(s.z), s.w * scX, s.d * scZ);
      ctx.strokeStyle = s.id === currentSector ? 'rgba(140, 195, 240, 0.8)' : 'rgba(90, 118, 145, 0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(toX(s.x), toY(s.z), s.w * scX, s.d * scZ);
      ctx.fillStyle = 'rgba(200, 220, 240, 0.42)';
      ctx.font = 'bold 8px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(s.id, toX(s.x + s.w / 2), toY(s.z + s.d / 2) + 3);
    }

    // Containers
    ctx.fillStyle = '#4c5c6e';
    for (const c of containerSpecs) {
      ctx.fillRect(toX(c.x - c.w / 2), toY(c.z - c.d / 2), c.w * scX, c.d * scZ);
    }

    // Doors (red locked, green open)
    for (const d of Object.values(doors)) {
      ctx.fillStyle = d.locked ? '#ff2a2a' : '#38d964';
      const dw = d.orientation === 'EW' ? 3 : Math.max(4, d.width * scX);
      const dh = d.orientation === 'EW' ? Math.max(4, d.width * scZ) : 3;
      ctx.fillRect(toX(d.x) - dw / 2, toY(d.z) - dh / 2, dw, dh);
    }

    // Extraction raft
    ctx.fillStyle = extractionReady ? '#38d964' : '#d97706';
    ctx.fillRect(toX(WORLD_OBJECT_SPECS.raft.x) - 4, toY(WORLD_OBJECT_SPECS.raft.z) - 2.5, 8, 5);

    // Pulsing objective indicator ring
    if (objectiveTarget && Number.isFinite(objectiveTarget.x) && Number.isFinite(objectiveTarget.z)) {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4);
      const ox = toX(objectiveTarget.x);
      const oy = toY(objectiveTarget.z);
      ctx.save();
      ctx.strokeStyle = `rgba(124, 196, 250, ${0.45 + pulse * 0.5})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ox, oy, 5.2 + pulse * 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Uncollected pickups with distinct shapes/colors
    for (const p of pickups) {
      if (p.collected) continue;
      const pxm = toX(p.x);
      const pym = toY(p.z);
      if (p.type === 'medkit') {
        // Small red cross
        ctx.fillStyle = '#ff595e';
        ctx.fillRect(pxm - 3, pym - 1, 6, 2);
        ctx.fillRect(pxm - 1, pym - 3, 2, 6);
      } else if (p.type === 'weapon') {
        ctx.fillStyle = p.weaponId === 'shotgun' ? '#e5484d' : '#f0b429';
        ctx.fillRect(pxm - 6, pym - 2.6, 12, 5.2);
      } else if (p.type === 'ammo') {
        // Green square
        ctx.fillStyle = '#6ee060';
        ctx.fillRect(pxm - 2.1, pym - 2.1, 4.2, 4.2);
      } else if (p.itemId?.startsWith('note_')) {
        // Yellow square
        ctx.fillStyle = '#f4d35e';
        ctx.fillRect(pxm - 2.2, pym - 2.2, 4.4, 4.4);
      } else if (p.itemId === 'maint_card' || p.itemId === 'bridge_card') {
        // Cyan diamond
        ctx.fillStyle = '#4ea8de';
        ctx.beginPath();
        ctx.moveTo(pxm, pym - 3.4);
        ctx.lineTo(pxm + 3.4, pym);
        ctx.lineTo(pxm, pym + 3.4);
        ctx.lineTo(pxm - 3.4, pym);
        ctx.closePath();
        ctx.fill();
      } else if (p.itemId?.startsWith('fuse_')) {
        // Colored circle matching fuse color
        ctx.fillStyle =
          p.itemId === 'fuse_blue'
            ? '#3a86ff'
            : p.itemId === 'fuse_red'
            ? '#ff4d4f'
            : '#38d964';
        ctx.beginPath();
        ctx.arc(pxm, pym, 2.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#f4d35e';
        ctx.fillRect(pxm - 2, pym - 2, 4, 4);
      }
    }

    // Enemies
    const blink = Math.floor(timeSec * 6) % 2 === 0;
    for (const e of enemies) {
      if (e.state === 'MORTO') continue;
      ctx.fillStyle =
        e.state === 'DERRUBADO'
          ? blink ? '#ff7b00' : 'rgba(255,123,0,0.35)'
          : e.state === 'PATRULHA'
          ? '#f0b429'
          : e.type === 'parasite'
          ? '#ff4df0'
          : '#ff2a2a';
      ctx.beginPath();
      ctx.arc(toX(e.root.position.x), toY(e.root.position.z), e.type === 'parasite' ? 2.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player arrow
    const px = toX(playerPos.x);
    const py = toY(playerPos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-yaw);
    ctx.fillStyle = '#e8f5ff';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.5, 3.8);
    ctx.lineTo(0, 1.6);
    ctx.lineTo(-3.5, 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawRadar(canvas, playerPos, yaw, timeSec, nearInteractDist = Infinity) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) / 2 - 4;

    ctx.clearRect(0, 0, w, h);

    // Background disk
    ctx.fillStyle = 'rgba(5, 11, 18, 0.9)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle concentric rings & cross axes
    ctx.strokeStyle = 'rgba(120, 152, 184, 0.25)';
    ctx.lineWidth = 1;
    for (const frac of [0.38, 0.7, 1.0]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();

    // Subtle pulse if an interactive object/door is within 6m (NO enemies ever shown)
    if (Number.isFinite(nearInteractDist) && nearInteractDist <= 6.0) {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5);
      const pr = 8 + pulse * (r - 16);
      ctx.strokeStyle = `rgba(124, 196, 250, ${0.22 + (1 - pulse) * 0.45})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, pr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Compass labels (N / S / L / O)
    ctx.fillStyle = 'rgba(190, 218, 245, 0.85)';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', cx, cy - r + 8);
    ctx.fillText('S', cx, cy + r - 8);
    ctx.fillText('L', cx + r - 8, cy);
    ctx.fillText('O', cx - r + 8, cy);

    // Player direction arrow
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-yaw);
    ctx.fillStyle = '#e8f5ff';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(4.8, 5.5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.8, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawFullMap(
    canvas,
    playerPos,
    yaw,
    pickups,
    currentSector,
    extractionReady,
    timeSec,
    visitedSectors,
    sectorStatus,
    objectiveTarget = null
  ) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#060b12';
    ctx.fillRect(0, 0, w, h);

    const pad = 16;
    const minX = -25;
    const maxX = 23;
    const minZ = -57;
    const maxZ = 20;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    const toX = (wx) => pad + ((wx - minX) / spanX) * (w - pad * 2);
    const toY = (wz) => pad + ((wz - minZ) / spanZ) * (h - pad * 2);
    const scX = (w - pad * 2) / spanX;
    const scZ = (h - pad * 2) / spanZ;

    const sectorRects = [
      { id: 'A', name: 'A: BOTE/TANQUES', x: -16, z: -14, w: 32, d: 32 },
      { id: 'B', name: 'B: ALOJAM.', x: -7, z: -28, w: 14, d: 14 },
      { id: 'C', name: 'C: MÁQUINAS', x: 7, z: -30, w: 15, d: 16 },
      { id: 'D', name: 'D: PORÃO', x: -24, z: -32, w: 17, d: 18 },
      { id: 'E', name: 'E: PONTE/PROA', x: -11, z: -56, w: 22, d: 28 },
    ];

    const isVisited = (id) => Boolean(visitedSectors && visitedSectors.has(id));

    for (const s of sectorRects) {
      const visited = isVisited(s.id);
      const st = sectorStatus?.[s.id]?.state || (visited ? 'pending' : 'unexplored');
      const sx = toX(s.x);
      const sy = toY(s.z);
      const sw = s.w * scX;
      const sh = s.d * scZ;

      if (!visited) {
        ctx.fillStyle = '#111822';
        ctx.fillRect(sx, sy, sw, sh);
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(sx, sy, sw, sh);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.font = 'bold 20px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', sx + sw / 2, sy + sh / 2);
      } else {
        const isCurr = s.id === currentSector;
        if (st === 'complete') {
          ctx.fillStyle = isCurr ? 'rgba(56, 217, 100, 0.28)' : 'rgba(56, 217, 100, 0.16)';
          ctx.strokeStyle = '#38d964';
        } else {
          ctx.fillStyle = isCurr ? 'rgba(255, 77, 79, 0.28)' : 'rgba(255, 77, 79, 0.16)';
          ctx.strokeStyle = isCurr ? '#7cc4fa' : '#ff4d4f';
        }
        ctx.fillRect(sx, sy, sw, sh);
        ctx.lineWidth = isCurr ? 2 : 1.3;
        ctx.strokeRect(sx, sy, sw, sh);

        ctx.fillStyle = 'rgba(226, 237, 248, 0.5)';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(s.name, sx + sw / 2, sy + 6);
      }
    }

    // Containers (ONLY inside visited sectors)
    ctx.fillStyle = '#4c5c6e';
    for (const c of containerSpecs) {
      if (!isVisited(getSectorAt(c.x, c.z))) continue;
      ctx.fillRect(toX(c.x - c.w / 2), toY(c.z - c.d / 2), c.w * scX, c.d * scZ);
    }

    // Doors (ONLY if at least one adjacent sector is visited)
    for (const d of Object.values(doors)) {
      const adjVisited =
        d.id === 'door_engine'
          ? isVisited('B') || isVisited('C')
          : d.id === 'door_bridge'
          ? isVisited('B') || isVisited('E')
          : isVisited(getSectorAt(d.x, d.z));
      if (!adjVisited) continue;
      ctx.fillStyle = d.locked ? '#ff2a2a' : '#38d964';
      const dw = d.orientation === 'EW' ? 5 : Math.max(8, d.width * scX);
      const dh = d.orientation === 'EW' ? Math.max(8, d.width * scZ) : 5;
      ctx.fillRect(toX(d.x) - dw / 2, toY(d.z) - dh / 2, dw, dh);
    }

    // Extraction raft (Sector A)
    if (isVisited('A')) {
      ctx.fillStyle = extractionReady ? '#38d964' : '#d97706';
      ctx.fillRect(toX(WORLD_OBJECT_SPECS.raft.x) - 9, toY(WORLD_OBJECT_SPECS.raft.z) - 5, 18, 10);
    }

    // Uncollected pickups (ONLY inside visited sectors, NO enemies)
    for (const p of pickups) {
      if (p.collected) continue;
      if (!isVisited(getSectorAt(p.x, p.z))) continue;
      const pxm = toX(p.x);
      const pym = toY(p.z);
      if (p.type === 'medkit') {
        ctx.fillStyle = '#ff595e';
        ctx.fillRect(pxm - 5, pym - 1.8, 10, 3.6);
        ctx.fillRect(pxm - 1.8, pym - 5, 3.6, 10);
      } else if (p.type === 'armor') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(pxm, pym - 5.5);
        ctx.lineTo(pxm + 5, pym - 2);
        ctx.lineTo(pxm + 3.5, pym + 5);
        ctx.lineTo(pxm, pym + 6.5);
        ctx.lineTo(pxm - 3.5, pym + 5);
        ctx.lineTo(pxm - 5, pym - 2);
        ctx.closePath();
        ctx.fill();
      } else if (p.type === 'weapon') {
        ctx.fillStyle = p.weaponId === 'shotgun' ? '#e5484d' : '#f0b429';
        ctx.fillRect(pxm - 6, pym - 2.6, 12, 5.2);
      } else if (p.type === 'ammo') {
        ctx.fillStyle = '#6ee060';
        ctx.fillRect(pxm - 3.5, pym - 3.5, 7, 7);
      } else if (p.itemId?.startsWith('note_')) {
        ctx.fillStyle = '#f4d35e';
        ctx.fillRect(pxm - 4, pym - 4, 8, 8);
      } else if (p.itemId === 'maint_card' || p.itemId === 'bridge_card') {
        ctx.fillStyle = '#4ea8de';
        ctx.beginPath();
        ctx.moveTo(pxm, pym - 5.5);
        ctx.lineTo(pxm + 5.5, pym);
        ctx.lineTo(pxm, pym + 5.5);
        ctx.lineTo(pxm - 5.5, pym);
        ctx.closePath();
        ctx.fill();
      } else if (p.itemId?.startsWith('fuse_')) {
        ctx.fillStyle =
          p.itemId === 'fuse_blue'
            ? '#3a86ff'
            : p.itemId === 'fuse_red'
            ? '#ff4d4f'
            : '#38d964';
        ctx.beginPath();
        ctx.arc(pxm, pym, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pulsing objective target (ONLY if in a visited sector)
    if (
      objectiveTarget &&
      Number.isFinite(objectiveTarget.x) &&
      Number.isFinite(objectiveTarget.z) &&
      isVisited(getSectorAt(objectiveTarget.x, objectiveTarget.z))
    ) {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4);
      ctx.save();
      ctx.strokeStyle = `rgba(124, 196, 250, ${0.5 + pulse * 0.5})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(toX(objectiveTarget.x), toY(objectiveTarget.z), 8 + pulse * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Player arrow
    const px = toX(playerPos.x);
    const py = toY(playerPos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-yaw);
    ctx.fillStyle = '#e8f5ff';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 2.6);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  return {
    doors,
    interactables,
    resolveHorizontalCollision,
    setGraphicsQuality,
    setGeneratorVisuals,
    setExtractionBeacon,
    unlockDoor,
    resetDoorsAndVisuals,
    update,
    updateHelicopter,
    drawMinimap,
    drawRadar,
    drawFullMap,
  };
}
