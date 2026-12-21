// 132x224m Cryo-Gas Freighter Map (v13.0 — 3x real scale)
// Sectors: A (Boat/Cryo Tanks), B (Quarters: 6 cabins + lounge + laundry + mess/kitchen),
//          C (Engine Hall), D (Cargo Hold), E (Bridge + Bow Boss Arena / Helipad)

import { WORLD_OBJECT_SPECS } from './puzzles.js?v=5';
import { createTexturePack } from './textures.js?v=5';

export const MAP_BOUNDS = { minX: -66, maxX: 66, minZ: -164, maxZ: 60 }; // 132 x 224 m

export const SECTORS = {
  A: { id: 'A', name: 'Setor A — Popa / Bote & Tanques Criogênicos' },
  B: { id: 'B', name: 'Setor B — Ala de Alojamentos' },
  C: { id: 'C', name: 'Setor C — Praça de Máquinas' },
  D: { id: 'D', name: 'Setor D — Porão de Carga' },
  E: { id: 'E', name: 'Setor E — Ponte & Proa (Arena Final)' },
};

export function getSectorAt(x, z) {
  if (z <= -96 && x >= -36 && x <= 36) return 'E';
  if (z < -36 && x > 24) return 'C';
  if (z < -36 && x < -24) return 'D';
  if (z < -36 && x >= -24 && x <= 24) return 'B';
  return 'A';
}

export function isIndoorsAt(x, z) {
  return (
    (z <= -36 && z >= -96 && x >= -24 && x <= 24) ||
    (z <= -36 && z >= -102 && x > 24 && x <= 66) ||
    (z <= -36 && z >= -104 && x < -24 && x >= -66) ||
    (z <= -96 && z >= -120 && x >= -24 && x <= 24)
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
    const c = { minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, enabled: true };
    colliders.push(c);
    return c;
  }

  function resolveHorizontalCollision(pos, radius) {
    pos.x = THREE.MathUtils.clamp(pos.x, -65.2 + radius, 65.2 - radius);
    pos.z = THREE.MathUtils.clamp(pos.z, -163.2 + radius, 59.2 - radius);
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.enabled) continue;
      const nx = THREE.MathUtils.clamp(pos.x, c.minX, c.maxX);
      const nz = THREE.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
      const dx = pos.x - nx;
      const dz = pos.z - nz;
      const dSq = dx * dx + dz * dz;
      if (dSq < radius * radius) {
        const d = Math.sqrt(dSq);
        if (d > 0.0001) {
          const push = radius - d;
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
        } else {
          const lp = Math.abs(pos.x - c.minX);
          const rp = Math.abs(c.maxX - pos.x);
          const fp = Math.abs(pos.z - c.minZ);
          const bp = Math.abs(c.maxZ - pos.z);
          const m = Math.min(lp, rp, fp, bp);
          if (m === lp) pos.x = c.minX - radius;
          else if (m === rp) pos.x = c.maxX + radius;
          else if (m === fp) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
      }
    }
  }

  const texPack = createTexturePack(THREE);

  // Shared cached materials
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0xaebbc9,
    map: texPack.cloneRepeat(texPack.deckFloor.map, 22, 18),
    bumpMap: texPack.cloneRepeat(texPack.deckFloor.bumpMap, 22, 18),
    bumpScale: 0.04,
    roughnessMap: texPack.cloneRepeat(texPack.deckFloor.roughnessMap, 22, 18),
    roughness: 0.84,
    metalness: 0.35,
  });
  const interiorFloorMat = new THREE.MeshStandardMaterial({
    color: 0xc2ccd6,
    map: texPack.cloneRepeat(texPack.interiorFloor.map, 10, 10),
    bumpMap: texPack.cloneRepeat(texPack.interiorFloor.bumpMap, 10, 10),
    bumpScale: 0.035,
    roughnessMap: texPack.cloneRepeat(texPack.interiorFloor.roughnessMap, 10, 10),
    roughness: 0.82,
    metalness: 0.38,
  });
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x141b23, roughness: 0.9, metalness: 0.25 });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xb5c2cf,
    map: texPack.cloneRepeat(texPack.metalWall.map, 6, 2),
    bumpMap: texPack.cloneRepeat(texPack.metalWall.bumpMap, 6, 2),
    bumpScale: 0.045,
    roughness: 0.85,
    metalness: 0.28,
  });
  const innerWallMat = new THREE.MeshStandardMaterial({
    color: 0xc7d0d8,
    map: texPack.cloneRepeat(texPack.metalWall.map, 4, 2),
    bumpMap: texPack.cloneRepeat(texPack.metalWall.bumpMap, 4, 2),
    bumpScale: 0.04,
    roughness: 0.84,
    metalness: 0.26,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x2a3440, roughness: 0.92, metalness: 0.15 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x677482, roughness: 0.45, metalness: 0.65 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x5c6b7a, roughness: 0.42, metalness: 0.72 });
  const rustPipeMat = new THREE.MeshStandardMaterial({ color: 0x764c36, roughness: 0.72, metalness: 0.42 });
  const ductMat = new THREE.MeshStandardMaterial({ color: 0x4b5764, map: texPack.duct.map, roughness: 0.58, metalness: 0.58 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xd0c2b0, map: texPack.crate.map, bumpMap: texPack.crate.bumpMap, bumpScale: 0.05, roughness: 0.86, metalness: 0.1 });
  const crateDarkMat = new THREE.MeshStandardMaterial({ color: 0x3b4855, map: texPack.metalWall.map, roughness: 0.68, metalness: 0.42 });
  const hazardMat = new THREE.MeshBasicMaterial({ map: texPack.cloneRepeat(texPack.hazard.map, 6, 1), transparent: true, opacity: 0.78 });
  const coolStripMat = new THREE.MeshBasicMaterial({ color: 0x9ec5e8 });
  const cryoTankMat = new THREE.MeshStandardMaterial({ color: 0xb7c9d8, map: texPack.metalWall.map, roughness: 0.38, metalness: 0.64 });
  const cryoRingMat = new THREE.MeshStandardMaterial({ color: 0x3b4d5f, roughness: 0.48, metalness: 0.72 });
  const cryoGlowMat = new THREE.MeshBasicMaterial({ color: 0x5cc8ff });
  const bunkMat = new THREE.MeshStandardMaterial({ color: 0x3f4c58, roughness: 0.85, metalness: 0.15 });
  const mattressMat = new THREE.MeshStandardMaterial({ color: 0x5e6974, roughness: 0.92, metalness: 0.02 });
  const screenCyanMat = new THREE.MeshBasicMaterial({ color: 0x2ea0c8 });
  const screenGreenMat = new THREE.MeshBasicMaterial({ color: 0x38b86a });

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

  function addPipe(x, y, z, len, radius = 0.24, axis = 'z', mat = pipeMat) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 10), mat);
    m.position.set(x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    else if (axis === 'z') m.rotation.x = Math.PI / 2;
    scene.add(m);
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
    m.position.set(x, 0.02, z);
    scene.add(m);
    return m;
  }

  function addCeilingStrip(x, y, z, w, d) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, d), coolStripMat);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  }

  function addFlickerBeacon(x, y, z, baseHex = 0xff9f1c, phase = 0, rate = 3.2) {
    const mat = new THREE.MeshBasicMaterial({ color: baseHex });
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.32), mat);
    bulb.position.set(x, y, z);
    scene.add(bulb);
    flickerBeacons.push({ mat, base: new THREE.Color(baseHex), dim: new THREE.Color(baseHex).multiplyScalar(0.18), phase, rate });
  }

  function addEmergencyLight(x, y, z, initialRed = true) {
    const bulbMat = new THREE.MeshBasicMaterial({ color: initialRed ? 0xff2a2a : 0xffd39b });
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.34), bulbMat);
    bulb.position.set(x, y, z);
    scene.add(bulb);
    const light = new THREE.PointLight(initialRed ? 0xff3b30 : 0xffb86b, initialRed ? 22 : 28, 38, 1.4);
    light.position.set(x, y - 0.5, z);
    scene.add(light);
    emergencyLights.push(light);
    emergencyBulbs.push(bulbMat);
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
    ctx.font = 'bold 24px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 34);
    const tex = new THREE.CanvasTexture(canvas);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshBasicMaterial({ map: tex }));
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    scene.add(mesh);
  }

  function buildRailSegment(x1, z1, x2, z2) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(x2 - x1, z2 - z1);
    const g = new THREE.Group();
    g.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    g.rotation.y = angle;
    for (const h of [1.2, 0.65]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, len), railMat);
      bar.position.y = h;
      g.add(bar);
    }
    const postCount = Math.max(2, Math.round(len / 8) + 1);
    for (let i = 0; i < postCount; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.25, 0.12), railMat);
      post.position.set(0, 0.625, (i / (postCount - 1) - 0.5) * len);
      g.add(post);
    }
    scene.add(g);
  }

  function addContainer(x, z, w, h, d, color, stacked = false) {
    const mat = new THREE.MeshStandardMaterial({
      color,
      map: texPack.cloneRepeat(texPack.container.map, Math.max(1, Math.round(Math.max(w, d) / 4)), 1),
      bumpMap: texPack.cloneRepeat(texPack.container.bumpMap, Math.max(1, Math.round(Math.max(w, d) / 4)), 1),
      bumpScale: 0.06,
      roughness: 0.78,
      metalness: 0.28,
    });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    shootables.push(m);
    cameraObstacles.push(m);
    scene.add(m);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.2, d + 0.14), crateDarkMat);
    trim.position.set(x, h - 0.1, z);
    scene.add(trim);
    if (stacked) {
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.9, d), mat);
      top.position.set(x, h + h * 0.45, z);
      scene.add(top);
    }
    addBoxCollider(x, z, w, d);
    containerSpecs.push({ x, z, w, d, color });
    return m;
  }

  function addInteractiveDoor({ id, x, z, orientation, width = 5.0, height = 4.2, initiallyLocked = true, initiallyOpen = false, label }) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    scene.add(group);
    const isEW = orientation === 'EW';
    const sx = isEW ? 0.45 : width;
    const sz = isEW ? width : 0.45;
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
    group.add(panel);
    shootables.push(panel);
    cameraObstacles.push(panel);
    const statusMat = new THREE.MeshBasicMaterial({ color: initiallyLocked ? 0xff2a2a : 0x38d964 });
    const indicator = new THREE.Mesh(new THREE.BoxGeometry(isEW ? 0.6 : 1.2, 0.26, isEW ? 1.2 : 0.6), statusMat);
    indicator.position.y = height + 0.25;
    group.add(indicator);
    const collider = addBoxCollider(x, z, sx, sz);
    const door = { id, x, z, width, orientation, label, locked: initiallyLocked, open: initiallyOpen, group, panel, panelMat, statusMat, collider, targetY: initiallyOpen ? height - 0.2 : 0 };
    doors[id] = door;
    return door;
  }

  // Ocean & Hull (132 x 224 m ship!)
  const oceanGeo = new THREE.PlaneGeometry(1100, 1100, 32, 32);
  const oceanPosAttr = oceanGeo.attributes.position;
  const oceanBaseX = new Float32Array(oceanPosAttr.count);
  const oceanBaseY = new Float32Array(oceanPosAttr.count);
  for (let i = 0; i < oceanPosAttr.count; i++) {
    oceanBaseX[i] = oceanPosAttr.getX(i);
    oceanBaseY[i] = oceanPosAttr.getY(i);
  }
  const ocean = new THREE.Mesh(oceanGeo, new THREE.MeshStandardMaterial({ color: 0x050e1c, roughness: 0.36, metalness: 0.65 }));
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -3.4;
  scene.add(ocean);

  const hull = new THREE.Mesh(new THREE.BoxGeometry(134, 4.2, 226), hullMat);
  hull.position.set(0, -2.12, -52);
  scene.add(hull);

  // Lighting (reused dynamically for indoor vs. outdoor contrast)
  const BASE_HEMI_OUT = 0.56;
  const BASE_HEMI_IN_OFF = 0.22;
  const BASE_HEMI_IN_ON = 0.38;
  const hemiLight = new THREE.HemisphereLight(0x4f739e, 0x0e141c, BASE_HEMI_OUT);
  scene.add(hemiLight);

  const BASE_MOON_INTENSITY = 0.72;
  const moonLight = new THREE.DirectionalLight(0x88b2e6, BASE_MOON_INTENSITY);
  moonLight.position.set(45, 78, 52);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  moonLight.shadow.camera.near = 10;
  moonLight.shadow.camera.far = 260;
  const sd = 85;
  moonLight.shadow.camera.left = -sd;
  moonLight.shadow.camera.right = sd;
  moonLight.shadow.camera.top = sd;
  moonLight.shadow.camera.bottom = -sd;
  moonLight.shadow.bias = -0.0005;
  scene.add(moonLight);

  const lightningLight = new THREE.DirectionalLight(0xcfe4ff, 0);
  lightningLight.position.set(-55, 85, 65);
  scene.add(lightningLight);

  const deckLight = new THREE.PointLight(0x9bc0e8, 28, 85, 1.3);
  deckLight.position.set(0, 18, 20);
  scene.add(deckLight);

  // =========================================================================
  // SECTOR A — POPA / BOTE & CONVÉS DOS TANQUES CRIOGÊNICOS (x: -66..66, z: -36..60)
  // =========================================================================
  addFloor(0, 12, 132, 96, deckMat);
  buildRailSegment(-66, -36, -66, 60);
  buildRailSegment(66, -36, 66, 60);
  buildRailSegment(-66, 60, 66, 60);
  addBoxCollider(-66.2, 12, 0.6, 96);
  addBoxCollider(66.2, 12, 0.6, 96);
  addBoxCollider(0, 60.2, 132, 0.6);

  // Guide strips from stern boat straight toward superstructure doorway
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x4b5c6e });
  for (const sx of [-6, 6]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 86), stripMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(sx, 0.02, 10);
    scene.add(strip);
  }
  addHazardStrip(0, -34, 9.0, 1.6);

  // Infiltration Boat docked at stern (0, -1.6, 62.5) + watch radio desk near spawn (0, 48)
  const boatGroup = new THREE.Group();
  boatGroup.position.set(0, -1.8, 62.5);
  boatGroup.add(new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.4, 11.0), crateDarkMat));
  const boatLamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 10), cryoGlowMat);
  boatLamp.position.set(0, 1.6, -4.4);
  boatGroup.add(boatLamp);
  scene.add(boatGroup);
  addFlickerBeacon(-4.2, 3.0, 50.0, 0x5cc8ff, 0.9, 1.6);
  addFlickerBeacon(4.2, 3.0, 50.0, 0x5cc8ff, 2.2, 1.6);

  // Extraction Raft at stern (0, 54)
  const raftGroup = new THREE.Group();
  raftGroup.position.set(WORLD_OBJECT_SPECS.raft.x, 0, WORLD_OBJECT_SPECS.raft.z);
  const raftBase = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.85, 3.2), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 }));
  raftBase.position.y = 0.42;
  raftGroup.add(raftBase);
  const raftBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const raftBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 12), raftBeaconMat);
  raftBeacon.position.set(0, 1.9, 0);
  raftGroup.add(raftBeacon);
  const raftLight = new THREE.PointLight(0xff2a2a, 16, 26, 1.4);
  raftLight.position.set(0, 2.1, 0);
  raftGroup.add(raftLight);
  scene.add(raftGroup);
  addBoxCollider(WORLD_OBJECT_SPECS.raft.x, WORLD_OBJECT_SPECS.raft.z, 4.8, 3.2);
  interactables.raft = { group: raftGroup, beaconMat: raftBeaconMat, light: raftLight };

  // 3 Giant Spherical Cryogenic Tanks (r = 8.5 m) interconnected by elevated steel pipelines
  for (const [tx, tz] of [[-38, 12], [-38, -14], [38, -14]]) {
    const tank = new THREE.Mesh(new THREE.SphereGeometry(8.5, 22, 16), cryoTankMat);
    tank.position.set(tx, 10.5, tz);
    tank.castShadow = true;
    scene.add(tank);
    const band = new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.42, 8, 28), cryoRingMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(tx, 10.5, tz);
    scene.add(band);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), cryoGlowMat);
    beacon.position.set(tx, 19.3, tz);
    scene.add(beacon);
    addBoxCollider(tx, tz, 11, 11);
  }
  addPipe(-38, 16.5, -1, 26, 0.75, 'z', cryoRingMat);
  addPipe(0, 16.8, -14, 76, 0.75, 'x', cryoRingMat);
  // Smokestack / exhaust funnel
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.4, 18, 14), rustPipeMat);
  stack.position.set(36, 16, -34);
  scene.add(stack);
  const stackBand = new THREE.Mesh(new THREE.CylinderGeometry(3.65, 3.85, 2.2, 14), hazardMat);
  stackBand.position.set(36, 21.5, -34);
  scene.add(stackBand);

  // Deck containers (sightlines & cover, leaving central corridor wide open)
  addContainer(-22, 26, 6, 4.2, 14, 0x7a3f2d, true);
  addContainer(22, 26, 6, 4.2, 14, 0x253c56, true);
  addContainer(48, 14, 6, 4.2, 16, 0x2f4a3c, true);
  addContainer(-54, 28, 6, 4.2, 14, 0x4c5661, false);
  addContainer(54, 34, 6, 4.2, 14, 0x7a3f2d, false);

  // Superstructure facade facing deck at z = -36 (open doorway at x: -3..3)
  const H = 8.4;
  addWall(-45, H / 2, -36, 42, H, 0.9, wallMat, true);
  addWall(45, H / 2, -36, 42, H, 0.9, wallMat, true);
  addWall(-13.5, H / 2, -36, 21, H, 0.9, wallMat, true);
  addWall(13.5, H / 2, -36, 21, H, 0.9, wallMat, true);
  addWall(0, 6.4, -36, 6, 4.0, 0.9, wallMat, false);
  addSign('SETOR B — ALOJAMENTOS', 0, 5.8, -35.4, 0, '#9fc4e8');
  addFlickerBeacon(-4.5, 4.8, -35.3, 0xff9f1c, 0.4, 2.8);
  addFlickerBeacon(4.5, 4.8, -35.3, 0xff9f1c, 1.9, 2.8);

  // =========================================================================
  // SECTOR B — ALA DE ALOJAMENTOS (x: -24..24, z: -96..-36, 48x60m)
  // 6 side crew cabins + Lounge/Meeting + Laundry/Bathrooms + Mess Hall/Kitchen
  // =========================================================================
  addFloor(0, -66, 48, 60, interiorFloorMat);
  addWall(0, H, -66, 49, 0.6, 61, roofMat, false);

  // West wall x = -24 (doorway to Cargo Hold D at z = -66, width 5)
  addWall(-24, H / 2, -49.75, 0.7, H, 27.5, innerWallMat, true);
  addWall(-24, H / 2, -82.25, 0.7, H, 27.5, innerWallMat, true);
  addWall(-24, 6.4, -66, 0.7, 4.0, 5.0, innerWallMat, false);
  addSign('D: PORÃO', -23.5, 5.2, -66, Math.PI / 2, '#9fc4e8');

  // East wall x = 24 (doorway to Engine Room C at z = -66, width 5)
  addWall(24, H / 2, -49.75, 0.7, H, 27.5, innerWallMat, true);
  addWall(24, H / 2, -82.25, 0.7, H, 27.5, innerWallMat, true);
  addWall(24, 6.4, -66, 0.7, 4.0, 5.0, innerWallMat, false);
  addSign('C: MÁQUINAS', 23.5, 5.2, -66, -Math.PI / 2, '#ff9f1c');

  // North wall z = -96 (doorway to Bridge E at x = 0, width 5)
  addWall(-13.25, H / 2, -96, 21.5, H, 0.7, innerWallMat, true);
  addWall(13.25, H / 2, -96, 21.5, H, 0.7, innerWallMat, true);
  addWall(0, 6.4, -96, 5.0, 4.0, 0.7, innerWallMat, false);
  addSign('E: PONTE / PROA', 0, 5.2, -95.5, 0, '#ff4d4f');

  addInteractiveDoor({ id: 'door_engine', x: 24, z: -66, orientation: 'EW', initiallyLocked: true, label: 'PRAÇA DE MÁQUINAS' });
  addInteractiveDoor({ id: 'door_bridge', x: 0, z: -96, orientation: 'NS', initiallyLocked: true, label: 'PONTE DE COMANDO' });

  // 6 crew cabins flanking central corridor (open doorways so nothing blocks player/AI)
  for (const side of [-1, 1]) {
    const cx = side * 16;
    for (const cz of [-46, -60, -76]) {
      // Partial cabin partition divider (non-sealing for smooth navigation)
      addWall(cx, 2.2, cz - 5.5, 11, 4.4, 0.45, innerWallMat, true);
      // Crew bunk bed + mattress + locker
      const bunk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.4, 4.2), bunkMat);
      bunk.position.set(side * 21.8, 0.8, cz);
      scene.add(bunk);
      const matt = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.25, 3.8), mattressMat);
      matt.position.set(side * 21.8, 1.15, cz);
      scene.add(matt);
      const topBunk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.3, 4.2), bunkMat);
      topBunk.position.set(side * 21.8, 2.5, cz);
      scene.add(topBunk);
      const locker = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.2, 1.6), crateDarkMat);
      locker.position.set(side * 22.0, 1.6, cz + 3.8);
      scene.add(locker);
    }
  }
  // Lounge round table (SW) & Mess/Kitchen tables (E) & Laundry washers (NW)
  const addProp = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); scene.add(m); return m; };
  addProp(new THREE.CylinderGeometry(2.0, 2.0, 0.14, 14), crateMat, -15, 1.0, -88);
  addProp(new THREE.BoxGeometry(2.2, 0.14, 7.5), crateMat, 16, 1.0, -88);
  addProp(new THREE.BoxGeometry(1.8, 1.8, 5.2), cryoTankMat, -21.5, 0.9, -91.5);
  addDuct(0, 7.6, -66, 2.4, 0.9, 58);
  addCeilingStrip(0, 7.9, -46, 4.2, 0.3);
  addCeilingStrip(0, 7.9, -66, 4.2, 0.3);
  addCeilingStrip(0, 7.9, -86, 4.2, 0.3);
  addEmergencyLight(0, 7.2, -52, false);
  addEmergencyLight(0, 7.2, -80, true);
  addFlickerBeacon(-14, 4.5, -54, 0xff9f1c, 0.6, 4.2);
  addFlickerBeacon(14, 4.5, -72, 0xff9f1c, 2.1, 3.5);

  // Safe in Setor B (-14, -84)
  const safeMesh = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.1, 1.2), new THREE.MeshStandardMaterial({ color: 0x3b4958, roughness: 0.5, metalness: 0.65 }));
  safeMesh.position.set(WORLD_OBJECT_SPECS.safe.x, 1.05, WORLD_OBJECT_SPECS.safe.z);
  scene.add(safeMesh);
  const safeLedMat = new THREE.MeshBasicMaterial({ color: 0xff9f1c });
  const safeLed = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.08), safeLedMat);
  safeLed.position.set(WORLD_OBJECT_SPECS.safe.x, 1.55, WORLD_OBJECT_SPECS.safe.z + 0.65);
  scene.add(safeLed);
  addBoxCollider(WORLD_OBJECT_SPECS.safe.x, WORLD_OBJECT_SPECS.safe.z, 1.8, 1.2);
  interactables.safe = { ledMat: safeLedMat, unlocked: false };

  // =========================================================================
  // SECTOR C — PRAÇA DE MÁQUINAS (x: 24..66, z: -102..-36, 42x66m)
  // =========================================================================
  addFloor(45, -69, 42, 66, interiorFloorMat);
  addWall(45, H, -69, 43, 0.6, 67, roofMat, false);
  addWall(66, H / 2, -69, 0.8, H, 66, innerWallMat, true);
  addWall(45, H / 2, -36, 42, H, 0.8, innerWallMat, true);
  addWall(45, H / 2, -102, 42, H, 0.8, innerWallMat, true);
  addWall(24, H / 2, -99, 0.8, H, 6, innerWallMat, true);

  // Main Engine / Generator Block + Twin Compressors + Gearbox
  const genBody = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.4, 11.0), new THREE.MeshStandardMaterial({ color: 0x3b4d41, roughness: 0.6, metalness: 0.5 }));
  genBody.position.set(WORLD_OBJECT_SPECS.generator.x, 2.2, WORLD_OBJECT_SPECS.generator.z);
  scene.add(genBody);
  const genBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const genBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), genBeaconMat);
  genBeacon.position.set(WORLD_OBJECT_SPECS.generator.x, 4.9, WORLD_OBJECT_SPECS.generator.z);
  scene.add(genBeacon);
  addBoxCollider(WORLD_OBJECT_SPECS.generator.x, WORLD_OBJECT_SPECS.generator.z, 6.2, 11.0);
  interactables.generator = { beaconMat: genBeaconMat };

  // Twin overhead compressor drums & thick pipes
  for (const cz of [-52, -82]) {
    addPipe(48, 5.2, cz, 12, 1.4, 'x', cryoRingMat);
  }
  addPipe(48, 6.8, -68, 60, 0.6, 'z', rustPipeMat);
  addEmergencyLight(42, 7.2, -52, true);
  addEmergencyLight(46, 7.2, -86, true);
  addHazardStrip(48, -60, 8.2, 1.2);
  addHazardStrip(48, -76, 8.2, 1.2);

  // Fuse Panel
  const fusePanelMesh = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 0.9), new THREE.MeshStandardMaterial({ color: 0x2f3b4a, roughness: 0.55, metalness: 0.6 }));
  fusePanelMesh.position.set(WORLD_OBJECT_SPECS.fusePanel.x, 1.4, WORLD_OBJECT_SPECS.fusePanel.z);
  scene.add(fusePanelMesh);
  const fuseLedMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const fuseLed = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.24, 0.1), fuseLedMat);
  fuseLed.position.set(WORLD_OBJECT_SPECS.fusePanel.x, 2.5, WORLD_OBJECT_SPECS.fusePanel.z + 0.5);
  scene.add(fuseLed);
  addBoxCollider(WORLD_OBJECT_SPECS.fusePanel.x, WORLD_OBJECT_SPECS.fusePanel.z, 2.6, 0.9);
  interactables.fusePanel = { ledMat: fuseLedMat };

  // =========================================================================
  // SECTOR D — PORÃO DE CARGA (x: -66..-24, z: -104..-36, 42x68m)
  // =========================================================================
  addFloor(-45, -70, 42, 68, interiorFloorMat);
  addWall(-45, H, -70, 43, 0.6, 69, roofMat, false);
  addWall(-66, H / 2, -70, 0.8, H, 68, innerWallMat, true);
  addWall(-45, H / 2, -36, 42, H, 0.8, innerWallMat, true);
  addWall(-45, H / 2, -104, 42, H, 0.8, innerWallMat, true);
  addWall(-24, H / 2, -100, 0.8, H, 8, innerWallMat, true);

  addContainer(-46, -50, 5.5, 4.2, 9.0, 0x7a3f2d, true);
  addContainer(-34, -70, 5.5, 4.2, 10.0, 0x253c56, true);
  addContainer(-50, -82, 9.0, 4.2, 5.2, 0x4c5661, false);
  addPipe(-45, 7.0, -56, 40, 0.45, 'x', pipeMat);
  addPipe(-45, 7.0, -84, 40, 0.45, 'x', rustPipeMat);
  addEmergencyLight(-42, 7.2, -52, true);
  addEmergencyLight(-50, 7.2, -88, true);

  // =========================================================================
  // SECTOR E — PONTE DE COMANDO & PROA / ARENA FINAL DO BOSS (x: -36..36, z: -164..-96)
  // =========================================================================
  // Bridge (x: -24..24, z: -120..-96)
  addFloor(0, -108, 48, 24, interiorFloorMat);
  addWall(0, H, -108, 49, 0.6, 25, roofMat, false);
  addWall(-24, H / 2, -108, 0.8, H, 24, innerWallMat, true);
  addWall(24, H / 2, -108, 0.8, H, 24, innerWallMat, true);
  addWall(-14, H / 2, -120, 20, H, 0.8, innerWallMat, true);
  addWall(14, H / 2, -120, 20, H, 0.8, innerWallMat, true);
  addWall(0, 6.4, -120, 8, 4.0, 0.8, innerWallMat, false);
  addSign('PROA — HELIPORTO', 0, 5.2, -119.4, 0, '#f0b429');

  const radioConsole = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.9, 1.8), new THREE.MeshStandardMaterial({ color: 0x2b3948, roughness: 0.45, metalness: 0.65 }));
  radioConsole.position.set(WORLD_OBJECT_SPECS.radio.x, 0.95, WORLD_OBJECT_SPECS.radio.z);
  scene.add(radioConsole);
  const radioLedMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const radioLed = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.35, 0.1), radioLedMat);
  radioLed.position.set(WORLD_OBJECT_SPECS.radio.x, 2.2, WORLD_OBJECT_SPECS.radio.z + 0.55);
  scene.add(radioLed);
  addBoxCollider(WORLD_OBJECT_SPECS.radio.x, WORLD_OBJECT_SPECS.radio.z, 5.6, 1.8);
  interactables.radio = { ledMat: radioLedMat };
  addProp(new THREE.BoxGeometry(1.8, 0.8, 0.1), screenCyanMat, -1.8, 2.1, WORLD_OBJECT_SPECS.radio.z - 0.3);
  addProp(new THREE.BoxGeometry(1.8, 0.8, 0.1), screenGreenMat, 1.8, 2.1, WORLD_OBJECT_SPECS.radio.z - 0.3);
  addEmergencyLight(0, 7.2, -108, true);

  // Huge Open Bow Boss Arena / Helipad (x: -36..36, z: -164..-120, 72x44m)
  addFloor(0, -142, 72, 44, deckMat);
  buildRailSegment(-36, -164, 36, -164);
  buildRailSegment(-36, -120, -36, -164);
  buildRailSegment(36, -120, 36, -164);
  addBoxCollider(-36.3, -142, 0.6, 44);
  addBoxCollider(36.3, -142, 0.6, 44);
  addBoxCollider(0, -164.3, 72, 0.6);
  const heliPadRing = new THREE.Mesh(new THREE.RingGeometry(9.2, 10.2, 32), new THREE.MeshBasicMaterial({ color: 0xf0b429, side: THREE.DoubleSide, transparent: true, opacity: 0.78 }));
  heliPadRing.rotation.x = -Math.PI / 2;
  heliPadRing.position.set(0, 0.04, -142);
  scene.add(heliPadRing);
  for (const [fx, fz] of [[-32, -160], [32, -160], [-32, -124], [32, -124]]) {
    addFlickerBeacon(fx, 3.8, fz, 0xff4d4f, Math.abs(fx + fz) * 0.1, 4.6);
  }

  // Lightweight Rescue Helicopter approaching the bow arena
  const heliGroup = new THREE.Group();
  heliGroup.visible = false;
  heliGroup.position.set(0, 22, -240);
  heliGroup.add(new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.4, 11.5), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.42, metalness: 0.35 })));
  const heliTail = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 8.8), crateDarkMat);
  heliTail.position.set(0, 0.6, -9.2);
  heliGroup.add(heliTail);
  const heliRotor = new THREE.Group();
  heliRotor.position.set(0, 2.2, 0.4);
  heliRotor.add(new THREE.Mesh(new THREE.BoxGeometry(18, 0.14, 0.75), crateDarkMat));
  heliRotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 18), crateDarkMat));
  heliGroup.add(heliRotor);
  const heliBeam = new THREE.Mesh(new THREE.ConeGeometry(10, 24, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false }));
  heliBeam.position.set(0, -12, 0);
  heliGroup.add(heliBeam);
  const heliStrobeMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const heliStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), heliStrobeMat);
  heliStrobe.position.set(0, 2.5, -12.8);
  heliGroup.add(heliStrobe);
  scene.add(heliGroup);

  function updateHelicopter(dt, active, progress, timeSec) {
    heliGroup.visible = active;
    if (!active) return;
    const p = Math.max(0, Math.min(1, progress));
    heliGroup.position.set(
      Math.sin(timeSec * 0.55) * (2.6 - p * 1.4),
      26 - p * 10 + Math.sin(timeSec * 2.1) * 0.5,
      THREE.MathUtils.lerp(-240, -142, p)
    );
    heliRotor.rotation.y += dt * 22;
    heliStrobeMat.color.setHex(Math.floor(timeSec * 4) % 2 === 0 ? 0xff2a2a : 0xf8fafc);
  }

  // Rain Particles (covering expanded deck)
  const MAX_RAIN = 900;
  let activeRainCount = 600;
  const rainPositions = new Float32Array(MAX_RAIN * 6);
  const rainDrops = [];
  for (let i = 0; i < MAX_RAIN; i++) {
    rainDrops.push({ x: (Math.random() - 0.5) * 120, y: Math.random() * 28, z: -164 + Math.random() * 224, speed: 18 + Math.random() * 8 });
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainLines = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9bb8d6, transparent: true, opacity: 0.34 }));
  rainLines.frustumCulled = false;
  scene.add(rainLines);

  let nextLightningTimer = 9 + Math.random() * 6;
  let lightningFlashTimer = 0;
  let generatorActive = false;

  function setGraphicsQuality(level) {
    activeRainCount = level === 'low' ? 280 : level === 'high' ? 900 : 600;
    moonLight.castShadow = level !== 'low';
    rainGeo.setDrawRange(0, activeRainCount * 2);
  }
  setGraphicsQuality('medium');

  function setGeneratorVisuals(active) {
    generatorActive = active;
    interactables.generator.beaconMat.color.setHex(active ? 0x38d964 : 0xff2a2a);
    interactables.fusePanel.ledMat.color.setHex(active ? 0x38d964 : 0xff2a2a);
    for (let i = 0; i < emergencyLights.length; i++) {
      emergencyLights[i].color.setHex(active ? 0x45e070 : 0xff3b30);
      emergencyLights[i].intensity = active ? 28 : 20;
      emergencyBulbs[i].color.setHex(active ? 0x86f09e : 0xff2a2a);
    }
  }

  function setExtractionBeacon(ready) {
    interactables.raft.beaconMat.color.setHex(ready ? 0x38d964 : 0xff2a2a);
    interactables.raft.light.color.setHex(ready ? 0x38d964 : 0xff2a2a);
    interactables.raft.light.intensity = ready ? 34 : 16;
    interactables.radio.ledMat.color.setHex(ready ? 0x38d964 : 0xff2a2a);
  }

  function unlockDoor(doorId) {
    const d = doors[doorId];
    if (!d) return;
    d.locked = false;
    d.open = true;
    d.targetY = 4.0;
    d.collider.enabled = false;
    d.panelMat.color.setHex(0x2c4b3c);
    d.statusMat.color.setHex(0x38d964);
  }

  function resetDoorsAndVisuals() {
    for (const d of Object.values(doors)) {
      d.locked = true;
      d.open = false;
      d.targetY = 0;
      d.panel.position.y = 2.1;
      d.collider.enabled = true;
      d.panelMat.color.setHex(0x9b4646);
      d.statusMat.color.setHex(0xff2a2a);
    }
    interactables.safe.unlocked = false;
    interactables.safe.ledMat.color.setHex(0xff9f1c);
    setGeneratorVisuals(false);
    setExtractionBeacon(false);
    updateHelicopter(0, false, 0, 0);
  }

  function update(dt, timeSec, isIndoors, graphicsQuality, onThunder) {
    for (const d of Object.values(doors)) {
      d.panel.position.y = THREE.MathUtils.lerp(d.panel.position.y, 2.1 + d.targetY, Math.min(1, dt * 6));
    }
    // Lighter fog scaled for 132x224m ship so massive spaces stay readable
    const baseOut = graphicsQuality === 'low' ? 0.0085 : graphicsQuality === 'high' ? 0.0115 : 0.01;
    const targetFog = isIndoors ? (generatorActive ? 0.0055 : 0.008) : baseOut;
    scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, targetFog, Math.min(1, dt * 4));
    hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, isIndoors ? (generatorActive ? BASE_HEMI_IN_ON : BASE_HEMI_IN_OFF) : BASE_HEMI_OUT, Math.min(1, dt * 4));
    deckLight.intensity = THREE.MathUtils.lerp(deckLight.intensity, isIndoors ? 5 : 28, Math.min(1, dt * 4));

    for (let i = 0; i < flickerBeacons.length; i++) {
      const b = flickerBeacons[i];
      const wave = 0.5 + 0.5 * Math.sin(timeSec * b.rate + b.phase);
      const jitter = Math.sin(timeSec * 19.3 + b.phase * 3.7) > 0.88 ? 0.25 : 1.0;
      b.mat.color.lerpColors(b.dim, b.base, wave * jitter);
    }

    rainLines.visible = !isIndoors;
    if (!isIndoors) {
      for (let i = 0; i < activeRainCount; i++) {
        const drop = rainDrops[i];
        drop.y -= drop.speed * dt;
        drop.x -= 4.2 * dt;
        if (drop.y < 0) {
          drop.y = 26 + Math.random() * 6;
          drop.x = (Math.random() - 0.5) * 120;
          drop.z = -164 + Math.random() * 224;
        }
        const idx = i * 6;
        rainPositions[idx] = drop.x;
        rainPositions[idx + 1] = drop.y;
        rainPositions[idx + 2] = drop.z;
        rainPositions[idx + 3] = drop.x - 0.35;
        rainPositions[idx + 4] = drop.y - 1.4;
        rainPositions[idx + 5] = drop.z + 0.16;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    for (let i = 0; i < oceanPosAttr.count; i++) {
      oceanPosAttr.setZ(i, Math.sin(oceanBaseX[i] * 0.04 + timeSec * 1.2) * 0.9 + Math.cos(oceanBaseY[i] * 0.035 + timeSec * 0.95) * 0.75);
    }
    oceanPosAttr.needsUpdate = true;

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
      moonLight.intensity = isIndoors ? BASE_MOON_INTENSITY * 0.45 : BASE_MOON_INTENSITY;
      scene.background.copy(isIndoors ? INDOOR_BG_COLOR : STORM_BG_COLOR);
    }
  }

  function makeProjection(w, h, pad) {
    const minX = -68;
    const maxX = 68;
    const minZ = -166;
    const maxZ = 64;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    return {
      toX: (wx) => pad + ((wx - minX) / spanX) * (w - pad * 2),
      toY: (wz) => pad + ((wz - minZ) / spanZ) * (h - pad * 2),
      scX: (w - pad * 2) / spanX,
      scZ: (h - pad * 2) / spanZ,
    };
  }

  const SECTOR_RECTS = [
    { id: 'A', name: 'A: BOTE/TANQUES', x: -66, z: -36, w: 132, d: 96 },
    { id: 'B', name: 'B: ALOJAM.', x: -24, z: -96, w: 48, d: 60 },
    { id: 'C', name: 'C: MÁQUINAS', x: 24, z: -102, w: 42, d: 66 },
    { id: 'D', name: 'D: PORÃO', x: -66, z: -104, w: 42, d: 68 },
    { id: 'E', name: 'E: PONTE/PROA', x: -36, z: -164, w: 72, d: 68 },
  ];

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
    ctx.fillStyle = 'rgba(5, 11, 18, 0.9)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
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
    if (Number.isFinite(nearInteractDist) && nearInteractDist <= 10.0) {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5);
      ctx.strokeStyle = `rgba(124, 196, 250, ${0.22 + (1 - pulse) * 0.45})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 8 + pulse * (r - 16), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(190, 218, 245, 0.85)';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', cx, cy - r + 8);
    ctx.fillText('S', cx, cy + r - 8);
    ctx.fillText('L', cx + r - 8, cy);
    ctx.fillText('O', cx - r + 8, cy);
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

  function drawMinimap() {}

  function drawFullMap(canvas, playerPos, yaw, pickups, currentSector, extractionReady, timeSec, visitedSectors, sectorStatus, objectiveTarget = null) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#060b12';
    ctx.fillRect(0, 0, w, h);
    const { toX, toY, scX, scZ } = makeProjection(w, h, 16);
    const isVisited = (id) => Boolean(visitedSectors && visitedSectors.has(id));

    for (const s of SECTOR_RECTS) {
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
        ctx.fillStyle = st === 'complete' ? (isCurr ? 'rgba(56, 217, 100, 0.28)' : 'rgba(56, 217, 100, 0.16)') : (isCurr ? 'rgba(255, 77, 79, 0.28)' : 'rgba(255, 77, 79, 0.16)');
        ctx.strokeStyle = st === 'complete' ? '#38d964' : (isCurr ? '#7cc4fa' : '#ff4d4f');
        ctx.fillRect(sx, sy, sw, sh);
        ctx.lineWidth = isCurr ? 2 : 1.3;
        ctx.strokeRect(sx, sy, sw, sh);
        ctx.fillStyle = 'rgba(226, 237, 248, 0.6)';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(s.name, sx + sw / 2, sy + 5);
      }
    }

    ctx.fillStyle = '#4c5c6e';
    for (const c of containerSpecs) {
      if (!isVisited(getSectorAt(c.x, c.z))) continue;
      ctx.fillRect(toX(c.x - c.w / 2), toY(c.z - c.d / 2), c.w * scX, c.d * scZ);
    }

    for (const d of Object.values(doors)) {
      const adjVisited = d.id === 'door_engine' ? isVisited('B') || isVisited('C') : d.id === 'door_bridge' ? isVisited('B') || isVisited('E') : true;
      if (!adjVisited) continue;
      ctx.fillStyle = d.locked ? '#ff2a2a' : '#38d964';
      ctx.fillRect(toX(d.x) - 4, toY(d.z) - 4, 8, 8);
    }

    for (const p of pickups) {
      if (p.collected || !isVisited(getSectorAt(p.x, p.z))) continue;
      const pxm = toX(p.x);
      const pym = toY(p.z);
      ctx.fillStyle = p.type === 'medkit' ? '#ff595e' : p.type === 'armor' ? '#38bdf8' : p.type === 'weapon' ? '#f0b429' : p.type === 'ammo' ? '#6ee060' : '#f4d35e';
      ctx.fillRect(pxm - 3, pym - 3, 6, 6);
    }

    if (objectiveTarget && Number.isFinite(objectiveTarget.x) && isVisited(getSectorAt(objectiveTarget.x, objectiveTarget.z))) {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4);
      ctx.strokeStyle = `rgba(124, 196, 250, ${0.5 + pulse * 0.5})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(toX(objectiveTarget.x), toY(objectiveTarget.z), 7 + pulse * 6, 0, Math.PI * 2);
      ctx.stroke();
    }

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
