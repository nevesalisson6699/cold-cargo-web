// 3-Floor Cold Fear-inspired Freighter Map (v14.0)
// Level 0 (Y=0.0): Stern Boat Dock + Enclosed Claustrophobic Interior (Infirmary, Galley/Mess, 4 Cabins, Cargo Hold, Engine Room)
// Level 1 (Y=4.2): Wet Stormy Upper Deck (Wire-mesh rails, 3 Cryo Tanks, Smokestack w/ smoke, Bow Boss Arena / Helipad)
// Level 2 (Y=8.4): Captain's Bridge / Passadiço (Panoramic windows, Helm, Console, Distress Radio)

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WORLD_OBJECT_SPECS } from './puzzles.js?v=30';
import { createTexturePack } from './textures.js?v=30';

export const MAP_BOUNDS = { minX: -22, maxX: 22, minZ: -64, maxZ: 34 };
export const LEVEL_HEIGHTS = [0.0, 4.2, 8.4];

export const SECTORS = {
  A: { id: 'A', name: 'Setor A — Bote & Convés dos Tanques' },
  B: { id: 'B', name: 'Setor B — Alojamentos, Enfermaria & Refeitório' },
  C: { id: 'C', name: 'Setor C — Praça de Máquinas' },
  D: { id: 'D', name: 'Setor D — Porão de Carga' },
  E: { id: 'E', name: 'Setor E — Sala do Capitão & Proa' },
};

export function getFloorLevel(y = 0) {
  if (y >= 6.5) return 2;
  if (y >= 2.2) return 1;
  return 0;
}

export function getSectorAt(x, z, y = 0) {
  if (y >= 6.5 || (y >= 2.2 && z <= -38)) return 'E';
  if (y >= 2.2) return 'A';
  if (z >= 16) return 'A';
  if (z < -12 && x > 2.2) return 'C';
  if (z < -12 && x < -2.2) return 'D';
  return 'B';
}

export function isIndoorsAt(x, z, y = 0) {
  if (y < 2.2) return z < 16;
  if (y >= 7.0 && x >= -10 && x <= 10 && z >= -18 && z <= -4) return true;
  return false;
}

export function getEnvironmentalZone(x, z, y = 0) {
  if (y < 2.2) {
    if (x >= -22 && x <= -4 && z >= -48 && z <= -32) return 'freezer';
    if ((x >= -22 && x <= -4 && z >= -64 && z <= -48) || (x >= -4 && x <= 2.2 && z >= -60 && z <= -56)) return 'flooded';
    if (x >= 2.2 && x <= 22 && z >= -64 && z <= -52) return 'pumps';
    if (x >= 2.2 && x <= 22 && z >= -52 && z <= -32) return 'machinery';
  }
  return null;
}

export function createShipMap({ THREE, scene, shootables, cameraObstacles, maxAnisotropy = 4 }) {
  const colliders = [];
  const floors = [];
  const ramps = [];
  const doors = {};
  const emergencyLights = [];
  const emergencyBulbs = [];
  const flickerBeacons = [];
  const smokePuffs = [];
  const coldMistPuffs = [];
  const steamVents = [];
  const interactables = {};

  const STORM_BG_COLOR = new THREE.Color(0x07101c);
  const INDOOR_BG_COLOR = new THREE.Color(0x03070b);
  const LIGHTNING_BG_COLOR = new THREE.Color(0x283e5c);

  function addBoxCollider(cx, cz, sx, sz, minY = -0.5, maxY = 3.8) {
    const c = {
      minX: cx - sx / 2,
      maxX: cx + sx / 2,
      minZ: cz - sz / 2,
      maxZ: cz + sz / 2,
      minY,
      maxY,
      enabled: true,
    };
    colliders.push(c);
    return c;
  }

  function addFloorZone(cx, cz, sx, sz, y) {
    floors.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, y });
  }

  function getFloorHeight(x, z, currentY = null) {
    const rampCandidates = [];
    const floorCandidates = [];

    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        const span = r.zEnd - r.zStart;
        const t = Math.abs(span) > 0.001 ? THREE.MathUtils.clamp((z - r.zStart) / span, 0, 1) : 0;
        const ry = THREE.MathUtils.lerp(r.yStart, r.yEnd, t);
        // Wide step-up tolerance keeps the player attached to the stair while climbing or descending
        if (currentY === null || Math.abs(ry - currentY) <= 2.6) {
          rampCandidates.push(ry);
        }
      }
    }

    for (let i = 0; i < floors.length; i++) {
      const f = floors[i];
      if (x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ) {
        if (currentY === null || f.y <= currentY + 1.35) {
          floorCandidates.push(f.y);
        }
      }
    }

    if (currentY === null) {
      const all = rampCandidates.concat(floorCandidates);
      if (all.length === 0) return 0;
      let min = all[0];
      for (let i = 1; i < all.length; i++) if (all[i] < min) min = all[i];
      return min;
    }

    if (rampCandidates.length > 0) {
      let best = rampCandidates[0];
      let bestD = Math.abs(best - currentY);
      for (let i = 1; i < rampCandidates.length; i++) {
        const d = Math.abs(rampCandidates[i] - currentY);
        if (d < bestD) { best = rampCandidates[i]; bestD = d; }
      }
      return best;
    }

    if (floorCandidates.length > 0) {
      let best = floorCandidates[0];
      let bestD = Math.abs(best - currentY);
      for (let i = 1; i < floorCandidates.length; i++) {
        const d = Math.abs(floorCandidates[i] - currentY);
        if (d < bestD) { best = floorCandidates[i]; bestD = d; }
      }
      return best;
    }

    return currentY;
  }

  function resolveHorizontalCollision(pos, radius) {
    pos.x = THREE.MathUtils.clamp(pos.x, -21.6 + radius, 21.6 - radius);
    pos.z = THREE.MathUtils.clamp(pos.z, -63.4 + radius, 33.4 - radius);

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.enabled) continue;
      // Ignore colliders on other floors
      if (pos.y + 1.8 <= c.minY || pos.y + 0.15 >= c.maxY) continue;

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

  function hasLineOfSight(ax, ay, az, bx, by, bz) {
    if (Math.abs(ay - by) > 1.8) return false;
    const y0 = ay + 1.15;
    const y1 = by + 1.15;
    const dx = bx - ax;
    const dy = y1 - y0;
    const dz = bz - az;
    if (dx * dx + dy * dy + dz * dz < 0.0001) return true;
    const minSegY = y0 < y1 ? y0 : y1;
    const maxSegY = y0 > y1 ? y0 : y1;

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.enabled) continue;
      if (maxSegY < c.minY + 0.05 || minSegY > c.maxY - 0.05) continue;

      let tMin = 0.02;
      let tMax = 0.98;

      if (Math.abs(dx) < 1e-6) {
        if (ax < c.minX || ax > c.maxX) continue;
      } else {
        const inv = 1 / dx;
        let t1 = (c.minX - ax) * inv;
        let t2 = (c.maxX - ax) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tMin) tMin = t1;
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) continue;
      }

      if (Math.abs(dz) < 1e-6) {
        if (az < c.minZ || az > c.maxZ) continue;
      } else {
        const inv = 1 / dz;
        let t1 = (c.minZ - az) * inv;
        let t2 = (c.maxZ - az) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tMin) tMin = t1;
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) continue;
      }

      if (Math.abs(dy) < 1e-6) {
        if (y0 < c.minY || y0 > c.maxY) continue;
      } else {
        const inv = 1 / dy;
        let t1 = (c.minY - y0) * inv;
        let t2 = (c.maxY - y0) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tMin) tMin = t1;
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) continue;
      }

      if (tMin <= tMax) return false;
    }
    return true;
  }

  const texPack = createTexturePack(THREE, maxAnisotropy);
  const aniso = Math.max(1, Math.min(4, maxAnisotropy || 4));
  const tiledMatCache = new Map();

  function getTiledMaterial(baseKey, rx, ry) {
    const crx = Math.max(1, Math.round(rx));
    const cry = Math.max(1, Math.round(ry));
    const key = `${baseKey}:${crx}:${cry}`;
    if (tiledMatCache.has(key)) return tiledMatCache.get(key);
    let mat;
    if (baseKey === 'deckFloor') {
      mat = new THREE.MeshStandardMaterial({
        color: 0x8f9aa6,
        map: texPack.cloneRepeat(texPack.deckFloor.map, crx, cry),
        bumpMap: texPack.cloneRepeat(texPack.deckFloor.bumpMap, crx, cry),
        bumpScale: 0.055,
        roughnessMap: texPack.cloneRepeat(texPack.deckFloor.roughnessMap, crx, cry),
        roughness: 0.84,
        metalness: 0.36,
      });
    } else if (baseKey === 'interiorFloor') {
      mat = new THREE.MeshStandardMaterial({
        color: 0x909aa2,
        map: texPack.cloneRepeat(texPack.interiorFloor.map, crx, cry),
        bumpMap: texPack.cloneRepeat(texPack.interiorFloor.bumpMap, crx, cry),
        bumpScale: 0.05,
        roughnessMap: texPack.cloneRepeat(texPack.interiorFloor.roughnessMap, crx, cry),
        roughness: 0.86,
        metalness: 0.34,
      });
    } else if (baseKey === 'rustWall') {
      mat = new THREE.MeshStandardMaterial({
        color: 0x8e969c,
        map: texPack.cloneRepeat(texPack.rustWall.map, crx, cry),
        bumpMap: texPack.cloneRepeat(texPack.rustWall.bumpMap, crx, cry),
        bumpScale: 0.06,
        roughnessMap: texPack.cloneRepeat(texPack.rustWall.roughnessMap, crx, cry),
        roughness: 0.9,
        metalness: 0.22,
      });
    } else {
      mat = new THREE.MeshStandardMaterial({
        color: 0x929da6,
        map: texPack.cloneRepeat(texPack.metalWall.map, crx, cry),
        bumpMap: texPack.cloneRepeat(texPack.metalWall.bumpMap, crx, cry),
        bumpScale: 0.05,
        roughnessMap: texPack.cloneRepeat(texPack.metalWall.roughnessMap, crx, cry),
        roughness: 0.88,
        metalness: 0.26,
      });
    }
    tiledMatCache.set(key, mat);
    return mat;
  }

  // Shared cached materials (matte & industrial — zero white glare under flashlight)
  const deckMat = getTiledMaterial('deckFloor', 10, 20);
  const interiorFloorMat = getTiledMaterial('interiorFloor', 8, 8);
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x182028, roughness: 0.9, metalness: 0.24 });
  const rustWallMat = getTiledMaterial('rustWall', 3, 1);
  const wallMat = getTiledMaterial('metalWall', 3, 1);
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0x2a333b, roughness: 0.92, metalness: 0.18 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x5c6b78, roughness: 0.6, metalness: 0.56 });
  const wireRailMat = new THREE.MeshStandardMaterial({
    map: texPack.cloneRepeat(texPack.wireMesh.map, 6, 1),
    transparent: true,
    side: THREE.DoubleSide,
    roughness: 0.58,
    metalness: 0.52,
    depthWrite: false,
  });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x52616e, roughness: 0.54, metalness: 0.64 });
  const rustPipeMat = new THREE.MeshStandardMaterial({ color: 0x69422e, roughness: 0.8, metalness: 0.34 });
  const ductMat = new THREE.MeshStandardMaterial({
    color: 0x4b5763,
    map: texPack.duct.map,
    bumpMap: texPack.duct.bumpMap,
    bumpScale: 0.04,
    roughness: 0.72,
    metalness: 0.45,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    color: 0xb0a08c,
    map: texPack.crate.map,
    bumpMap: texPack.crate.bumpMap,
    bumpScale: 0.055,
    roughness: 0.9,
    metalness: 0.06,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x35424e,
    map: texPack.metalWall.map,
    bumpMap: texPack.metalWall.bumpMap,
    bumpScale: 0.035,
    roughness: 0.84,
    metalness: 0.42,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x263038,
    map: texPack.metalWall.map,
    bumpMap: texPack.metalWall.bumpMap,
    bumpScale: 0.04,
    roughness: 0.88,
    metalness: 0.38,
  });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x6f7d89, roughness: 0.48, metalness: 0.7 });
  const cryoTankMat = new THREE.MeshStandardMaterial({
    color: 0x7a8d9c,
    map: texPack.metalWall.map,
    bumpMap: texPack.metalWall.bumpMap,
    bumpScale: 0.03,
    roughness: 0.62,
    metalness: 0.55,
  });
  const cryoRingMat = new THREE.MeshStandardMaterial({ color: 0x344352, roughness: 0.54, metalness: 0.68 });
  const hazardMat = new THREE.MeshBasicMaterial({ map: texPack.cloneRepeat(texPack.hazard.map, 4, 1), transparent: true, opacity: 0.8 });
  const fluorMat = new THREE.MeshBasicMaterial({ color: 0x7cdcc4 });
  const amberGlowMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  const redGlowMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const cryoGlowMat = new THREE.MeshBasicMaterial({ color: 0x5cc8ff });
  const bunkMat = new THREE.MeshStandardMaterial({
    color: 0x36424d,
    map: texPack.metalWall.map,
    roughness: 0.86,
    metalness: 0.25,
  });
  const mattressMat = new THREE.MeshStandardMaterial({
    color: 0x6a7378,
    map: texPack.mattressFabric.map,
    bumpMap: texPack.mattressFabric.bumpMap,
    bumpScale: 0.032,
    roughnessMap: texPack.mattressFabric.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
  });
  const pillowMat = new THREE.MeshStandardMaterial({
    color: 0x596266,
    map: texPack.mattressFabric.map,
    roughness: 0.95,
    metalness: 0.0,
  });
  const bloodStainMat = new THREE.MeshBasicMaterial({ color: 0x4d1012, transparent: true, opacity: 0.78, depthWrite: false });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x6ea8c9, transparent: true, opacity: 0.24, roughness: 0.1, metalness: 0.8, side: THREE.DoubleSide });
  const screenCyanMat = new THREE.MeshBasicMaterial({ color: 0x2ec4e8 });
  const screenGreenMat = new THREE.MeshBasicMaterial({ color: 0x38d964 });

  // Câmara Frigorífica cached frosty materials (reusing 512px textures with icy tint)
  const freezerFloorMat = new THREE.MeshStandardMaterial({
    color: 0x6fa6c7,
    map: texPack.cloneRepeat(texPack.interiorFloor.map, 5, 5),
    bumpMap: texPack.cloneRepeat(texPack.interiorFloor.bumpMap, 5, 5),
    bumpScale: 0.045,
    roughnessMap: texPack.cloneRepeat(texPack.interiorFloor.roughnessMap, 5, 5),
    roughness: 0.62,
    metalness: 0.42,
  });
  const freezerWallMat = new THREE.MeshStandardMaterial({
    color: 0x6b95b3,
    map: texPack.cloneRepeat(texPack.metalWall.map, 4, 1),
    bumpMap: texPack.cloneRepeat(texPack.metalWall.bumpMap, 4, 1),
    bumpScale: 0.05,
    roughnessMap: texPack.cloneRepeat(texPack.metalWall.roughnessMap, 4, 1),
    roughness: 0.86,
    metalness: 0.28,
  });
  const freezerCeilingMat = new THREE.MeshStandardMaterial({ color: 0x263846, roughness: 0.9, metalness: 0.2 });
  const freezerRackMat = new THREE.MeshStandardMaterial({ color: 0x5c768a, map: texPack.metalWall.map, roughness: 0.68, metalness: 0.55 });
  const freezerBoxMat = new THREE.MeshStandardMaterial({
    color: 0x7b96a8,
    map: texPack.crate.map,
    bumpMap: texPack.crate.bumpMap,
    bumpScale: 0.04,
    roughness: 0.82,
    metalness: 0.14,
  });

  // Soft radial mist texture for low cold fog & steam puffs
  const mistCanvas = document.createElement('canvas');
  mistCanvas.width = 128;
  mistCanvas.height = 128;
  const mistCtx = mistCanvas.getContext('2d');
  const mistGrad = mistCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  mistGrad.addColorStop(0, 'rgba(210,238,255,0.85)');
  mistGrad.addColorStop(0.5, 'rgba(170,218,250,0.38)');
  mistGrad.addColorStop(1, 'rgba(150,205,245,0)');
  mistCtx.fillStyle = mistGrad;
  mistCtx.fillRect(0, 0, 128, 128);
  const mistTex = new THREE.CanvasTexture(mistCanvas);

  // Helpers (with proportional UV repeats so long corridors & wide slabs stay crisp)
  function addFloor(cx, cz, w, d, y = 0, mat = interiorFloorMat, registerZone = true) {
    let resolvedMat = mat;
    if (mat === deckMat) {
      resolvedMat = getTiledMaterial('deckFloor', Math.max(1, w / 3.4), Math.max(1, d / 3.4));
    } else if (mat === interiorFloorMat) {
      resolvedMat = getTiledMaterial('interiorFloor', Math.max(1, w / 3.2), Math.max(1, d / 3.2));
    }
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), resolvedMat);
    m.position.set(cx, y - 0.12, cz);
    m.receiveShadow = true;
    shootables.push(m);
    cameraObstacles.push(m);
    scene.add(m);
    if (registerZone) addFloorZone(cx, cz, w, d, y);
    return m;
  }

  function addWall(cx, cz, w, h, d, yBase = 0, mat = rustWallMat, collide = true) {
    let resolvedMat = mat;
    const span = Math.max(w, d);
    if (mat === rustWallMat) {
      resolvedMat = getTiledMaterial('rustWall', Math.max(1, span / 3.2), Math.max(1, h / 3.2));
    } else if (mat === wallMat) {
      resolvedMat = getTiledMaterial('metalWall', Math.max(1, span / 3.2), Math.max(1, h / 3.2));
    }
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), resolvedMat);
    m.position.set(cx, yBase + h / 2, cz);
    m.castShadow = true;
    m.receiveShadow = true;
    shootables.push(m);
    cameraObstacles.push(m);
    scene.add(m);
    if (collide) addBoxCollider(cx, cz, w, d, yBase - 0.2, yBase + h + 0.15);
    return m;
  }

  function addIndustrialCabinet(x, y, z, w = 1.0, h = 1.85, d = 0.52, rotY = 0, medical = false) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), darkMetalMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    // Double recessed doors + vertical seam + metal handles + vent slats
    const doorW = w * 0.44;
    for (const sx of [-1, 1]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(doorW, h - 0.16, 0.04), steelMat);
      door.position.set(sx * (w * 0.24), h / 2, d / 2 + 0.01);
      g.add(door);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.04), handleMat);
      handle.position.set(sx * 0.07, h * 0.52, d / 2 + 0.04);
      g.add(handle);
      const vent = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.72, 0.14, 0.02), ductMat);
      vent.position.set(sx * (w * 0.24), h * 0.8, d / 2 + 0.03);
      g.add(vent);
    }
    if (medical) {
      const badgeBg = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.28, 0.025),
        new THREE.MeshStandardMaterial({ color: 0x2a3138, roughness: 0.9 })
      );
      badgeBg.position.set(0, h * 0.78, d / 2 + 0.03);
      g.add(badgeBg);
      const crossMat = new THREE.MeshStandardMaterial({ color: 0x9e2424, roughness: 0.85 });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.03), crossMat);
      c1.position.set(0, h * 0.78, d / 2 + 0.04);
      g.add(c1);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.18, 0.03), crossMat);
      c2.position.set(0, h * 0.78, d / 2 + 0.04);
      g.add(c2);
    }
    scene.add(g);
    const rotated90 = Math.abs(Math.sin(rotY)) > 0.7;
    addBoxCollider(x, z, rotated90 ? d : w, rotated90 ? w : d, y - 0.2, y + h + 0.15);
    return g;
  }

  function addProp(geo, mat, x, y, z, rotX = 0, rotY = 0, rotZ = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rotX) m.rotation.x = rotX;
    if (rotY) m.rotation.y = rotY;
    if (rotZ) m.rotation.z = rotZ;
    scene.add(m);
    return m;
  }

  function addPipe(x, y, z, len, radius = 0.12, axis = 'z', mat = pipeMat) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), mat);
    m.position.set(x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    else if (axis === 'z') m.rotation.x = Math.PI / 2;
    scene.add(m);
    return m;
  }

  function addDuct(x, y, z, w, h, d) {
    return addProp(new THREE.BoxGeometry(w, h, d), ductMat, x, y, z);
  }

  function addHazardStrip(x, y, z, w, d) {
    return addProp(new THREE.PlaneGeometry(w, d), hazardMat, x, y + 0.02, z, -Math.PI / 2);
  }

  function addFluorTube(x, y, z, len = 1.6, axis = 'z') {
    const w = axis === 'x' ? len : 0.14;
    const d = axis === 'z' ? len : 0.14;
    addProp(new THREE.BoxGeometry(w + 0.12, 0.06, d + 0.12), steelMat, x, y + 0.04, z);
    return addProp(new THREE.BoxGeometry(w, 0.07, d), fluorMat, x, y - 0.01, z);
  }

  function addFlickerBeacon(x, y, z, baseHex = 0xff9f1c, phase = 0, rate = 3.2, poleBaseY = null) {
    const mat = new THREE.MeshBasicMaterial({ color: baseHex });
    if (poleBaseY !== null) {
      const postH = Math.max(0.05, y - poleBaseY);
      addProp(new THREE.BoxGeometry(0.08, postH, 0.08), steelMat, x, poleBaseY + postH / 2, z);
    }
    addProp(new THREE.BoxGeometry(0.24, 0.18, 0.24), mat, x, y, z);
    flickerBeacons.push({ mat, base: new THREE.Color(baseHex), dim: new THREE.Color(baseHex).multiplyScalar(0.18), phase, rate });
  }

  function addEmergencyLight(x, y, z, initialRed = true, distance = 18) {
    const bulbMat = new THREE.MeshBasicMaterial({ color: initialRed ? 0xff453a : 0x86e8cf });
    addProp(new THREE.BoxGeometry(0.85, 0.12, 0.24), bulbMat, x, y, z);
    const light = new THREE.PointLight(initialRed ? 0xff453a : 0x90ecd6, initialRed ? 12 : 14, distance, 1.4);
    light.position.set(x, y - 0.28, z);
    scene.add(light);
    emergencyLights.push(light);
    emergencyBulbs.push(bulbMat);
  }

  function addSign(text, x, y, z, rotY = 0, fg = '#e2edf8', bg = 'rgba(10,16,24,0.92)', cross = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 60);
    if (cross) {
      ctx.fillStyle = '#ff2a2a';
      ctx.fillRect(16, 26, 28, 12);
      ctx.fillRect(24, 18, 12, 28);
      ctx.fillRect(212, 26, 28, 12);
      ctx.fillRect(220, 18, 12, 28);
    }
    ctx.fillStyle = fg;
    ctx.font = 'bold 24px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 34);
    const tex = new THREE.CanvasTexture(canvas);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.48), new THREE.MeshBasicMaterial({ map: tex }));
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    scene.add(mesh);
  }

  function buildWireRailing(x1, z1, x2, z2, yBase = 4.2, collide = false) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(x2 - x1, z2 - z1);
    const g = new THREE.Group();
    g.position.set((x1 + x2) / 2, yBase, (z1 + z2) / 2);
    g.rotation.y = angle;
    const meshPanel = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.05), wireRailMat);
    meshPanel.rotation.y = Math.PI / 2;
    meshPanel.position.y = 0.56;
    g.add(meshPanel);
    for (const h of [1.14, 0.08]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, len), railMat);
      bar.position.y = h;
      g.add(bar);
    }
    const postCount = Math.max(2, Math.round(len / 4.5) + 1);
    for (let i = 0; i < postCount; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.2, 0.09), railMat);
      post.position.set(0, 0.6, (i / (postCount - 1) - 0.5) * len);
      g.add(post);
    }
    scene.add(g);
    if (collide) {
      const isX = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
      addBoxCollider((x1 + x2) / 2, (z1 + z2) / 2, isX ? len : 0.35, isX ? 0.35 : len, yBase - 0.2, yBase + 2.6);
    }
  }

  function addStaircase({ x, width, zStart, yStart, zEnd, yEnd }) {
    const minZ = Math.min(zStart, zEnd);
    const maxZ = Math.max(zStart, zEnd);
    const minY = Math.min(yStart, yEnd);
    const maxY = Math.max(yStart, yEnd);
    // Invisible walk ramp: starts before the first step and ends after the last step,
    // with extra width so the player never snags on the stair edges.
    const rampPadZ = 0.75;
    const rampPadX = 0.25;
    ramps.push({
      minX: x - width / 2 - rampPadX,
      maxX: x + width / 2 + rampPadX,
      minZ: minZ - rampPadZ,
      maxZ: maxZ + rampPadZ,
      zStart,
      yStart,
      zEnd,
      yEnd,
    });

    const steps = 14;
    const dz = (zEnd - zStart) / steps;
    const dy = (yEnd - yStart) / steps;
    const stepD = Math.abs(dz) + 0.08;
    const stepGeo = new THREE.BoxGeometry(width - 0.16, 0.14, stepD);
    for (let i = 0; i < steps; i++) {
      const sy = yStart + dy * (i + 0.5);
      const sz = zStart + dz * (i + 0.5);
      const m = new THREE.Mesh(stepGeo, steelMat);
      m.position.set(x, sy - 0.06, sz);
      m.receiveShadow = true;
      scene.add(m);
    }
    // Side handrails & inclined stringers
    const runLen = Math.hypot(zEnd - zStart, yEnd - yStart);
    const slope = Math.atan2(yEnd - yStart, zStart - zEnd);
    const midZ = (zStart + zEnd) / 2;
    const midY = (yStart + yEnd) / 2;
    for (const side of [-1, 1]) {
      const sx = x + side * (width / 2);
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, runLen), railMat);
      stringer.position.set(sx, midY, midZ);
      stringer.rotation.x = slope;
      scene.add(stringer);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, runLen), railMat);
      rail.position.set(sx, midY + 1.0, midZ);
      rail.rotation.x = slope;
      scene.add(rail);
      const railLen = Math.max(0.2, Math.abs(zEnd - zStart) - 0.3);
      addBoxCollider(sx, midZ, 0.22, railLen, minY - 0.4, maxY + 1.2);
    }
  }

  function addInteractiveDoor({ id, x, y = 0, z, orientation = 'EW', width = 2.4, height = 2.9, initiallyLocked = false, initiallyOpen = false, label = 'PORTA' }) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    scene.add(group);
    const isEW = orientation === 'EW';
    const sx = isEW ? 0.24 : width;
    const sz = isEW ? width : 0.24;

    const panelMat = new THREE.MeshStandardMaterial({
      color: initiallyLocked ? 0x8f3a3a : 0x456072,
      map: texPack.metalWall.map,
      bumpMap: texPack.metalWall.bumpMap,
      bumpScale: 0.04,
      roughness: 0.58,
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
      color: initiallyLocked ? 0xff2a2a : initiallyOpen ? 0x38d964 : 0xf0b429,
    });
    const indicator = new THREE.Mesh(new THREE.BoxGeometry(isEW ? 0.3 : 0.55, 0.14, isEW ? 0.55 : 0.3), statusMat);
    indicator.position.y = height + 0.15;
    group.add(indicator);

    const collider = addBoxCollider(x, z, sx, sz, y - 0.2, y + height + 0.2);
    collider.enabled = !initiallyOpen;
    const slideDist = initiallyOpen ? width - 0.22 : 0;
    if (isEW) panel.position.z = slideDist;
    else panel.position.x = slideDist;

    const door = {
      id, x, y, z, width, height, orientation, label, isEW,
      locked: initiallyLocked,
      open: initiallyOpen,
      initiallyLocked,
      initiallyOpen,
      group, panel, panelMat, statusMat, collider,
      targetSlide: slideDist,
    };
    doors[id] = door;
    return door;
  }

  function toggleDoor(doorId) {
    const d = doors[doorId];
    if (!d || d.locked) return false;
    d.open = !d.open;
    d.targetSlide = d.open ? d.width - 0.22 : 0;
    d.collider.enabled = !d.open;
    d.statusMat.color.setHex(d.open ? 0x38d964 : 0xf0b429);
    return d.open;
  }

  function unlockDoor(doorId) {
    const d = doors[doorId];
    if (!d) return;
    d.locked = false;
    d.open = true;
    d.targetSlide = d.width - 0.22;
    d.collider.enabled = false;
    d.panelMat.color.setHex(0x3a6b54);
    d.statusMat.color.setHex(0x38d964);
  }

  function applyDoorStates(savedDoors) {
    if (!savedDoors || typeof savedDoors !== 'object') return;
    for (const [doorId, st] of Object.entries(savedDoors)) {
      const d = doors[doorId];
      if (!d || !st || typeof st !== 'object') continue;
      d.locked = Boolean(st.locked);
      d.open = !d.locked && Boolean(st.open);
      d.targetSlide = d.open ? d.width - 0.22 : 0;
      if (d.isEW) d.panel.position.z = d.targetSlide;
      else d.panel.position.x = d.targetSlide;
      d.collider.enabled = !d.open;
      d.panelMat.color.setHex(d.locked ? 0x8f3a3a : d.open ? 0x3a6b54 : 0x456072);
      d.statusMat.color.setHex(d.locked ? 0xff2a2a : d.open ? 0x38d964 : 0xf0b429);
    }
  }

  function addContainer(x, y, z, w, h, d, color) {
    const mat = new THREE.MeshStandardMaterial({
      color,
      map: texPack.cloneRepeat(texPack.container.map, Math.max(1, Math.round(Math.max(w, d) / 2.6)), 1),
      bumpMap: texPack.cloneRepeat(texPack.container.bumpMap, Math.max(1, Math.round(Math.max(w, d) / 2.6)), 1),
      bumpScale: 0.055,
      roughness: 0.78,
      metalness: 0.28,
    });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y + h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    shootables.push(m);
    cameraObstacles.push(m);
    scene.add(m);
    addProp(new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08), steelMat, x, y + h - 0.07, z);
    addBoxCollider(x, z, w, d, y - 0.2, y + h + 0.2);
  }

  function addCrate(x, y, z, w = 1.2, h = 1.0, d = 1.2, collide = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), crateMat);
    m.position.set(x, y + h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    if (collide) addBoxCollider(x, z, w, d, y - 0.2, y + h + 0.2);
  }

  // Ocean & Outer Hull
  const oceanGeo = new THREE.PlaneGeometry(520, 520, 28, 28);
  const oceanPosAttr = oceanGeo.attributes.position;
  const oceanBaseX = new Float32Array(oceanPosAttr.count);
  const oceanBaseY = new Float32Array(oceanPosAttr.count);
  for (let i = 0; i < oceanPosAttr.count; i++) {
    oceanBaseX[i] = oceanPosAttr.getX(i);
    oceanBaseY[i] = oceanPosAttr.getY(i);
  }
  const ocean = new THREE.Mesh(oceanGeo, new THREE.MeshStandardMaterial({ color: 0x051020, roughness: 0.34, metalness: 0.68 }));
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -2.1;
  scene.add(ocean);

  const hull = new THREE.Mesh(new THREE.BoxGeometry(45.5, 5.2, 98), hullMat);
  hull.position.set(0, -2.75, -15);
  scene.add(hull);

  // Lighting (Cold Fear: readable dark silhouettes + sharp cool-indoor / warm-deck contrast)
  const BASE_HEMI_OUT = 0.62;
  const BASE_HEMI_IN_OFF = 0.34;
  const BASE_HEMI_IN_ON = 0.48;
  const hemiLight = new THREE.HemisphereLight(0x5d82ad, 0x16202a, BASE_HEMI_OUT);
  scene.add(hemiLight);

  const BASE_MOON_INTENSITY = 0.72;
  const moonLight = new THREE.DirectionalLight(0x88b2e6, BASE_MOON_INTENSITY);
  moonLight.position.set(22, 46, 26);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  moonLight.shadow.camera.near = 4;
  moonLight.shadow.camera.far = 140;
  const sd = 48;
  moonLight.shadow.camera.left = -sd;
  moonLight.shadow.camera.right = sd;
  moonLight.shadow.camera.top = sd;
  moonLight.shadow.camera.bottom = -sd;
  moonLight.shadow.bias = -0.0005;
  scene.add(moonLight);

  const lightningLight = new THREE.DirectionalLight(0xcfe4ff, 0);
  lightningLight.position.set(-28, 44, 24);
  scene.add(lightningLight);

  const deckLight = new THREE.PointLight(0xffb463, 22, 44, 1.35);
  deckLight.position.set(0, 10.5, -14);
  scene.add(deckLight);

  const stackRedLight = new THREE.PointLight(0xff3b30, 18, 24, 1.4);
  stackRedLight.position.set(13.5, 13.5, -8);
  scene.add(stackRedLight);

  // =========================================================================
  // NÍVEL 0 — INTERIOR FECHADO (Y = 0.0, teto ~3.6m, corredores estreitos)
  // =========================================================================
  const H0 = 3.6;

  // Stern Boat Boarding Dock (x: -8..12, z: 16..34)
  addFloor(2, 25, 20, 18, 0, deckMat);
  buildWireRailing(-8, 16, -8, 34, 0, true);
  buildWireRailing(-8, 34, 12, 34, 0, true);
  buildWireRailing(12, 16, 12, 34, 0, true);
  // Docked Infiltration Boat behind spawn (0, 0, 26)
  const boat = new THREE.Group();
  boat.position.set(0, -1.2, 37.2);
  boat.add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 6.2), steelMat));
  const boatLamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), cryoGlowMat);
  boatLamp.position.set(0, 1.1, -2.6);
  boat.add(boatLamp);
  scene.add(boat);
  addFlickerBeacon(-2.5, 2.2, 28, 0x5cc8ff, 0.8, 1.4, 0);
  addFlickerBeacon(2.5, 2.2, 28, 0xffb347, 2.1, 1.8, 0);
  addSign('ENTRADA DO CASCO', 0, 3.0, 16.4, 0, '#9fc4e8');

  // Interior Floor Slabs & Ceiling (leaving north hatch clean under upper deck)
  addFloor(0, -2, 4.6, 36, 0, interiorFloorMat); // Central corridor x: -2.3..2.3, z: -20..16
  addFloor(0, -21, 4.6, 4, 0, interiorFloorMat); // Stair landing z: -23..-19
  addFloor(-7.1, 9, 9.8, 10, 0, interiorFloorMat); // Infirmary
  addFloor(7.1, 9, 9.8, 10, 0, interiorFloorMat); // Galley / Mess
  addFloor(-7.1, 0, 9.8, 8, 0, interiorFloorMat); // Cabin 01
  addFloor(7.1, 0, 9.8, 8, 0, interiorFloorMat); // Cabin 02
  addFloor(-7.1, -8, 9.8, 8, 0, interiorFloorMat); // Cabin 03
  addFloor(7.1, -8, 9.8, 8, 0, interiorFloorMat); // Cabin 04
  addFloor(-12.1, -22, 19.8, 20, 0, interiorFloorMat); // Cargo Hold (D)
  addFloor(12.1, -22, 19.8, 20, 0, interiorFloorMat); // Engine Room (C)

  // Low ceiling pipes, ducts & cool fluorescent tubes along narrow central corridor
  addDuct(0, 3.25, -2, 0.9, 0.35, 34);
  addPipe(-1.85, 2.9, -2, 34, 0.09, 'z', rustPipeMat);
  addPipe(1.85, 2.9, -2, 34, 0.09, 'z', pipeMat);
  addFluorTube(0, 3.42, 12, 1.8, 'z');
  addFluorTube(0, 3.42, 2, 1.8, 'z');
  addFluorTube(0, 3.42, -10, 1.8, 'z');
  addEmergencyLight(0, 3.35, 7, false, 16);
  addEmergencyLight(0, 3.35, -6, true, 16);
  addHazardStrip(0, 0, 15.2, 4.2, 0.9);

  // Exterior South Entry Bulkhead at z = 16 (open doorway x: -2.0..2.0)
  addWall(-7, 16, 10, H0, 0.5, 0, wallMat, true);
  addWall(7, 16, 10, H0, 0.5, 0, wallMat, true);
  addWall(0, 16, 4, 0.65, 0.5, 2.95, wallMat, false);

  // Outer Level 0 Hull Perimeter Walls
  addWall(-12, 14, 0.4, H0, 20, 0, rustWallMat, true); // S wall of Infirmary
  addWall(12, 14, 0.4, H0, 20, 0, rustWallMat, true); // S wall of Galley
  // Fixed north/south framing for outer rooms
  addWall(-7.1, 14, 9.8, H0, 0.4, 0, rustWallMat, true);
  addWall(7.1, 14, 9.8, H0, 0.4, 0, rustWallMat, true);
  addWall(-12, 1, 0.4, H0, 26, 0, rustWallMat, true);
  addWall(12, 1, 0.4, H0, 26, 0, rustWallMat, true);
  addWall(-17, -12, 10, H0, 0.4, 0, rustWallMat, true);
  addWall(17, -12, 10, H0, 0.4, 0, rustWallMat, true);
  addWall(-22, -22, 0.4, H0, 20, 0, rustWallMat, true);
  addWall(22, -22, 0.4, H0, 20, 0, rustWallMat, true);
  // North bulkhead z = -32 with doorways to Câmara Frigorífica (x=-12) and Casa de Máquinas (x=6.5)
  addWall(-17.6, -32, 8.8, H0, 0.4, 0, rustWallMat, true);
  addWall(-6.5, -32, 8.6, H0, 0.4, 0, rustWallMat, true);
  addWall(-12.0, -32, 2.4, 0.7, 0.4, 2.9, rustWallMat, false);
  addInteractiveDoor({ id: 'door_freezer', x: -12.0, y: 0, z: -32, orientation: 'NS', width: 2.4, height: 2.9, initiallyLocked: false, initiallyOpen: false, label: 'CÂMARA FRIGORÍFICA' });
  addSign('CÂMARA FRIGORÍFICA', -12.0, 3.22, -31.76, 0, '#9be3ff', 'rgba(8,26,42,0.95)');
  addSign('PORÃO DE CARGA', -12.0, 3.22, -32.24, Math.PI, '#9fc4e8');

  addWall(3.75, -32, 3.1, H0, 0.4, 0, rustWallMat, true);
  addWall(14.85, -32, 14.3, H0, 0.4, 0, rustWallMat, true);
  addWall(6.5, -32, 2.4, 0.7, 0.4, 2.9, rustWallMat, false);
  addInteractiveDoor({ id: 'door_machinery', x: 6.5, y: 0, z: -32, orientation: 'NS', width: 2.4, height: 2.9, initiallyLocked: false, initiallyOpen: false, label: 'CASA DE MÁQUINAS' });
  addSign('CASA DE MÁQUINAS', 6.5, 3.22, -31.76, 0, '#ffae66', 'rgba(38,14,8,0.95)');
  addSign('PRAÇA DE MÁQUINAS', 6.5, 3.22, -32.24, Math.PI, '#ff9f66');

  // Room Divider Walls along Z (separating Infirmary / Cabins / Hold / Engine)
  addWall(-7.1, 4, 9.8, H0, 0.3, 0, rustWallMat, true);
  addWall(7.1, 4, 9.8, H0, 0.3, 0, rustWallMat, true);
  addWall(-7.1, -4, 9.8, H0, 0.3, 0, rustWallMat, true);
  addWall(7.1, -4, 9.8, H0, 0.3, 0, rustWallMat, true);
  addWall(-7.1, -12, 9.8, H0, 0.3, 0, rustWallMat, true);
  addWall(7.1, -12, 9.8, H0, 0.3, 0, rustWallMat, true);

  // Central Corridor West Wall (x = -2.2) with doorways for Infirmary(z=9), Cab1(0), Cab3(-8), Cargo(-17)
  function buildCorridorWall(x, segments) {
    for (const [z1, z2] of segments) {
      addWall(x, (z1 + z2) / 2, 0.3, H0, Math.abs(z2 - z1), 0, rustWallMat, true);
    }
  }
  buildCorridorWall(-2.2, [[10.2, 16], [1.2, 7.8], [-6.8, -1.2], [-15.8, -9.2], [-22.5, -18.2]]);
  buildCorridorWall(2.2, [[10.2, 16], [1.2, 7.8], [-6.8, -1.2], [-15.8, -9.2], [-22.5, -18.2]]);
  // Solid stair enclosure side walls from z=-22 to -32 (opening north onto Level 1 deck!)
  addWall(-2.2, -27, 0.3, H0, 10, 0, rustWallMat, true);
  addWall(2.2, -27, 0.3, H0, 10, 0, rustWallMat, true);

  // Interactive Sliding Doors (slide horizontally along Z!)
  addInteractiveDoor({ id: 'door_infirmary', x: -2.2, y: 0, z: 9, orientation: 'EW', width: 2.4, height: 2.9, initiallyLocked: false, initiallyOpen: true, label: 'ENFERMARIA' });
  addInteractiveDoor({ id: 'door_galley', x: 2.2, y: 0, z: 9, orientation: 'EW', width: 2.4, height: 2.9, initiallyLocked: false, initiallyOpen: false, label: 'COZINHA / REFEITÓRIO' });
  addInteractiveDoor({ id: 'door_cabin_1', x: -2.2, y: 0, z: 0, orientation: 'EW', width: 2.4, height: 2.9, initiallyLocked: false, initiallyOpen: false, label: 'CABINE 01' });
  addInteractiveDoor({ id: 'door_cabin_2', x: 2.2, y: 0, z: 0, orientation: 'EW', width: 2.4, height: 2.9, initiallyLocked: false, initiallyOpen: false, label: 'CABINE 02 (COFRE)' });
  addInteractiveDoor({ id: 'door_cabin_3', x: -2.2, y: 0, z: -8, orientation: 'EW', width: 2.4, height: 2.9, initiallyLocked: false, initiallyOpen: true, label: 'CABINE 03' });
  addInteractiveDoor({ id: 'door_cabin_4', x: 2.2, y: 0, z: -8, orientation: 'EW', width: 2.4, height: 2.9, initiallyLocked: false, initiallyOpen: false, label: 'CABINE 04' });
  addInteractiveDoor({ id: 'door_cargo', x: -2.2, y: 0, z: -17, orientation: 'EW', width: 2.4, height: 2.9, initiallyLocked: false, initiallyOpen: true, label: 'PORÃO DE CARGA' });
  addInteractiveDoor({ id: 'door_engine', x: 2.2, y: 0, z: -17, orientation: 'EW', width: 2.4, height: 2.9, initiallyLocked: true, initiallyOpen: false, label: 'PRAÇA DE MÁQUINAS' });

  // Signs above interior doors
  addSign('ENFERMARIA', -1.98, 3.22, 9, Math.PI / 2, '#f8fafc', 'rgba(42,10,12,0.95)', true);
  addSign('REFEITÓRIO', 1.98, 3.22, 9, -Math.PI / 2, '#f0b429');
  addSign('CABINE 01', -1.98, 3.22, 0, Math.PI / 2, '#9fc4e8');
  addSign('CABINE 02', 1.98, 3.22, 0, -Math.PI / 2, '#9fc4e8');
  addSign('CABINE 03', -1.98, 3.22, -8, Math.PI / 2, '#9fc4e8');
  addSign('CABINE 04', 1.98, 3.22, -8, -Math.PI / 2, '#9fc4e8');
  addSign('D: PORÃO', -1.98, 3.22, -17, Math.PI / 2, '#9fc4e8');
  addSign('C: MÁQUINAS', 1.98, 3.22, -17, -Math.PI / 2, '#ff6b6b');
  addSign('▲ CONVÉS', 0, 3.15, -21.2, 0, '#38d964');

  // --- Enfermaria props (detailed stretchers, dark medical cabinets, blood stain) ---
  for (const sz of [6.4, 11.4]) {
    addProp(new THREE.BoxGeometry(2.0, 0.12, 0.8), darkMetalMat, -8.5, 0.72, sz);
    addProp(new THREE.BoxGeometry(1.9, 0.1, 0.72), mattressMat, -8.5, 0.82, sz);
    addProp(new THREE.BoxGeometry(0.32, 0.08, 0.56), pillowMat, -9.22, 0.9, sz);
    for (const dx of [-0.8, 0.8]) addProp(new THREE.BoxGeometry(0.08, 0.7, 0.08), railMat, -8.5 + dx, 0.35, sz);
    for (const rz of [-0.41, 0.41]) addProp(new THREE.BoxGeometry(1.92, 0.05, 0.04), handleMat, -8.5, 0.92, sz + rz);
    addBoxCollider(-8.5, sz, 2.0, 0.8, -0.2, 1.0);
  }
  addIndustrialCabinet(-10.8, 0, 9.0, 1.25, 1.88, 0.52, Math.PI / 2, true);
  addProp(new THREE.CircleGeometry(0.95, 10), bloodStainMat, -5.8, 0.02, 7.6, -Math.PI / 2);
  addFluorTube(-7.2, 3.42, 9.0, 2.2, 'x');

  // --- Cozinha / Refeitório props (detailed steel table, counters w/ doors, shelves, hanging pots) ---
  addProp(new THREE.BoxGeometry(4.2, 0.12, 1.4), darkMetalMat, 7.2, 0.78, 9.0);
  addProp(new THREE.BoxGeometry(4.1, 0.04, 1.32), steelMat, 7.2, 0.84, 9.0);
  addBoxCollider(7.2, 9.0, 4.2, 1.4, -0.2, 0.9);
  for (const dx of [-1.8, 1.8]) {
    addProp(new THREE.BoxGeometry(0.12, 0.78, 1.1), railMat, 7.2 + dx, 0.39, 9.0);
  }
  addProp(new THREE.BoxGeometry(3.6, 0.07, 0.12), railMat, 7.2, 0.28, 9.0);
  addIndustrialCabinet(11.0, 0, 9.0, 6.2, 0.92, 1.1, -Math.PI / 2, false);
  addProp(new THREE.BoxGeometry(0.55, 0.1, 4.8), darkMetalMat, 11.5, 1.95, 9.0);
  addProp(new THREE.CylinderGeometry(0.22, 0.18, 0.3, 8), pipeMat, 10.9, 1.08, 7.4);
  addProp(new THREE.CircleGeometry(0.75, 10), bloodStainMat, 5.4, 0.02, 11.2, -Math.PI / 2);
  addFluorTube(7.2, 3.42, 9.0, 2.2, 'x');

  // --- 4 Individual Crew Cabins (detailed bunks, industrial lockers, flickering bulbs) ---
  for (const [side, cz] of [[-1, 0], [1, 0], [-1, -8], [1, -8]]) {
    const bx = side * 10.2;
    addProp(new THREE.BoxGeometry(1.2, 0.18, 2.1), bunkMat, bx, 0.52, cz - 1.2);
    addProp(new THREE.BoxGeometry(1.05, 0.14, 1.95), mattressMat, bx, 0.66, cz - 1.2);
    addProp(new THREE.BoxGeometry(0.78, 0.08, 0.32), pillowMat, bx, 0.76, cz - 1.9);
    addProp(new THREE.BoxGeometry(1.2, 0.16, 2.1), bunkMat, bx, 1.65, cz - 1.2);
    addProp(new THREE.BoxGeometry(1.05, 0.12, 1.95), mattressMat, bx, 1.77, cz - 1.2);
    for (const px of [-0.56, 0.56]) {
      for (const pz of [-2.2, -0.2]) {
        addProp(new THREE.BoxGeometry(0.07, 1.88, 0.07), railMat, bx + px, 0.94, cz + pz);
      }
    }
    addIndustrialCabinet(bx, 0, cz + 2.2, 0.92, 1.92, 0.58, side === -1 ? Math.PI / 2 : -Math.PI / 2, false);
    addFlickerBeacon(side * 6.4, 3.25, cz, 0xff9f1c, Math.abs(cz) + side, 2.6 + Math.abs(side));
  }

  // Safe in Cabin 02 (7.8, 0, -2.2)
  addProp(new THREE.BoxGeometry(1.1, 1.35, 0.8), steelMat, WORLD_OBJECT_SPECS.safe.x, 0.675, WORLD_OBJECT_SPECS.safe.z);
  const safeLedMat = new THREE.MeshBasicMaterial({ color: 0xff9f1c });
  addProp(new THREE.BoxGeometry(0.24, 0.16, 0.06), safeLedMat, WORLD_OBJECT_SPECS.safe.x, 1.0, WORLD_OBJECT_SPECS.safe.z + 0.42);
  addBoxCollider(WORLD_OBJECT_SPECS.safe.x, WORLD_OBJECT_SPECS.safe.z, 1.1, 0.8, -0.2, 2.0);
  interactables.safe = { ledMat: safeLedMat, unlocked: false };

  // --- Porão de Carga (Setor D: x -22..-2.2, z -32..-12) ---
  addContainer(-12.5, 0, -26.5, 3.8, 2.4, 2.4, 0x7a3f2d);
  addContainer(-19.2, 0, -28.0, 3.2, 2.4, 3.2, 0x253c56);
  addCrate(-15.5, 0, -14.2, 1.6, 1.2, 1.6, true);
  addPipe(-12, 3.15, -18, 18, 0.14, 'x', rustPipeMat);
  addPipe(-12, 3.15, -26, 18, 0.14, 'x', pipeMat);
  addEmergencyLight(-12, 3.35, -20, true, 18);

  // --- Praça de Máquinas (Setor C: x 2.2..22, z -32..-12) ---
  addProp(new THREE.BoxGeometry(3.2, 2.3, 5.4), new THREE.MeshStandardMaterial({ color: 0x384d40, roughness: 0.56, metalness: 0.55 }), WORLD_OBJECT_SPECS.generator.x, 1.15, WORLD_OBJECT_SPECS.generator.z);
  const genBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  addProp(new THREE.BoxGeometry(0.45, 0.45, 0.45), genBeaconMat, WORLD_OBJECT_SPECS.generator.x, 2.6, WORLD_OBJECT_SPECS.generator.z);
  addBoxCollider(WORLD_OBJECT_SPECS.generator.x, WORLD_OBJECT_SPECS.generator.z, 3.2, 5.4, -0.2, 3.2);
  interactables.generator = { beaconMat: genBeaconMat };

  addProp(new THREE.BoxGeometry(1.5, 1.8, 0.6), steelMat, WORLD_OBJECT_SPECS.fusePanel.x, 0.9, WORLD_OBJECT_SPECS.fusePanel.z);
  const fuseLedMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  addProp(new THREE.BoxGeometry(1.0, 0.14, 0.08), fuseLedMat, WORLD_OBJECT_SPECS.fusePanel.x, 1.85, WORLD_OBJECT_SPECS.fusePanel.z + 0.34);
  addBoxCollider(WORLD_OBJECT_SPECS.fusePanel.x, WORLD_OBJECT_SPECS.fusePanel.z, 1.5, 0.6, -0.2, 2.4);
  interactables.fusePanel = { ledMat: fuseLedMat };

  addPipe(15.5, 2.8, -16, 10, 0.24, 'x', rustPipeMat);
  addPipe(15.5, 2.8, -28, 10, 0.24, 'x', cryoRingMat);
  addProp(new THREE.TorusGeometry(0.32, 0.05, 6, 12), hazardMat, 13.7, 1.5, -22, 0, Math.PI / 2);
  addEmergencyLight(10, 3.35, -18, true, 18);
  addEmergencyLight(15, 3.35, -28, true, 18);

  // --- Câmara Frigorífica (Nível 0: x -22..-4, z -48..-32, Y=0) ---
  addFloor(-13, -40, 18, 16, 0, freezerFloorMat, true);
  addWall(-13, -40, 18.4, 0.35, 16.4, H0 - 0.1, freezerCeilingMat, false);
  addWall(-22, -40, 0.4, H0, 16, 0, freezerWallMat, true);
  addWall(-15.85, -48, 12.3, H0, 0.4, 0, freezerWallMat, true);
  addWall(-5.65, -48, 3.3, H0, 0.4, 0, freezerWallMat, true);
  addWall(-8.5, -48, 2.4, 0.7, 0.4, 2.9, freezerWallMat, false);
  addInteractiveDoor({ id: 'door_flooded', x: -8.5, y: 0, z: -48, orientation: 'NS', width: 2.4, height: 2.9, initiallyLocked: false, initiallyOpen: false, label: 'ALOJAMENTO INUNDADO' });
  addSign('ALOJAMENTO INUNDADO', -8.5, 3.22, -47.76, 0, '#67e8f9', 'rgba(6,24,34,0.95)');
  addWall(-4, -33.9, 0.4, H0, 3.8, 0, freezerWallMat, true);
  addWall(-4, -43.1, 0.4, H0, 9.8, 0, freezerWallMat, true);
  addWall(-4, -37, 0.4, 0.7, 2.4, 2.9, freezerWallMat, false);

  const freezerLight = new THREE.PointLight(0x7cc8ff, 14, 22, 1.4);
  freezerLight.position.set(-13, 3.2, -40);
  scene.add(freezerLight);
  addProp(new THREE.BoxGeometry(2.0, 0.08, 0.2), cryoGlowMat, -16, 3.42, -40);
  addProp(new THREE.BoxGeometry(2.0, 0.08, 0.2), cryoGlowMat, -10, 3.42, -40);

  // Evaporator cooling unit on North wall w/ pipes grounded to floor
  addProp(new THREE.BoxGeometry(4.2, 1.1, 0.8), darkMetalMat, -13, 2.7, -47.45);
  addProp(new THREE.BoxGeometry(3.6, 0.65, 0.12), ductMat, -13, 2.7, -47.02);
  addPipe(-14.6, 1.35, -47.45, 2.7, 0.12, 'y', cryoRingMat);
  addPipe(-11.4, 1.35, -47.45, 2.7, 0.12, 'y', cryoRingMat);

  // Low floor cold mist planes (recycled & animated gently)
  const coldMistGeo = new THREE.PlaneGeometry(4.2, 4.2);
  for (let i = 0; i < 12; i++) {
    const mMat = new THREE.MeshBasicMaterial({
      color: 0x9ad6ff,
      map: mistTex,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const bx = -20.0 + (i % 4) * 4.6 + (Math.random() - 0.5) * 0.8;
    const bz = -45.5 + Math.floor(i / 4) * 5.2 + (Math.random() - 0.5) * 0.8;
    const by = 0.12 + (i % 3) * 0.09;
    const mist = new THREE.Mesh(coldMistGeo, mMat);
    mist.rotation.x = -Math.PI / 2;
    mist.position.set(bx, by, bz);
    scene.add(mist);
    coldMistPuffs.push({ mesh: mist, baseX: bx, baseZ: bz, baseY: by, phase: i * 0.9 });
  }

  // Metal freezer racks w/ cryogenic boxes & colliders
  function addFreezerRack(x, z, lenZ) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const rw = 1.04;
    for (const px of [-rw / 2 + 0.05, rw / 2 - 0.05]) {
      for (const pz of [-lenZ / 2 + 0.08, lenZ / 2 - 0.08]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.35, 0.08), freezerRackMat);
        post.position.set(px, 1.175, pz);
        g.add(post);
      }
    }
    for (const sy of [0.55, 1.30, 2.05]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.06, lenZ), freezerRackMat);
      shelf.position.y = sy;
      shelf.castShadow = true;
      shelf.receiveShadow = true;
      g.add(shelf);
    }
    const slots = Math.max(2, Math.floor(lenZ / 1.45));
    for (let i = 0; i < slots; i++) {
      const oz = (i / (slots - 1) - 0.5) * (lenZ - 1.15);
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.48, 0.82), freezerBoxMat);
      b1.position.set(0, 0.58 + 0.24, oz);
      b1.castShadow = true;
      g.add(b1);
      if (i % 2 === 0) {
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.72), freezerBoxMat);
        b2.position.set(0, 1.33 + 0.22, oz * 0.92);
        b2.castShadow = true;
        g.add(b2);
      }
    }
    scene.add(g);
    addBoxCollider(x, z, 1.1, lenZ, -0.2, 2.6);
  }
  addFreezerRack(-18.5, -40.5, 6.0);
  addFreezerRack(-13.0, -40.5, 6.0);
  addFreezerRack(-7.5, -41.5, 5.2);
  addCrate(-20.4, 0, -46.2, 1.4, 1.0, 1.4, true);
  addCrate(-5.6, 0, -46.2, 1.4, 1.1, 1.4, true);
  addCrate(-15.8, 0, -34.2, 1.2, 0.9, 1.2, true);
  addHazardStrip(-12.0, 0, -33.2, 2.6, 0.7);

  // --- Passagem de Atalho em Loop (x: -4..2.2, z: -39..-35, Y=0) ---
  addFloor(-0.9, -37, 6.2, 4.0, 0, interiorFloorMat, true);
  addWall(-0.9, -37, 6.4, 0.35, 4.4, H0 - 0.1, ceilingMat, false);
  addWall(-0.9, -35, 6.2, H0, 0.35, 0, rustWallMat, true);
  addWall(-0.9, -39, 6.2, H0, 0.35, 0, rustWallMat, true);
  addFluorTube(-0.9, 3.38, -37, 1.6, 'x');
  const shortcutDoor = addInteractiveDoor({
    id: 'door_machinery_shortcut',
    x: 2.2,
    y: 0,
    z: -37,
    orientation: 'EW',
    width: 2.4,
    height: 2.9,
    initiallyLocked: true,
    initiallyOpen: false,
    label: 'ATALHO (FRIGORÍFICA / CORREDOR)',
  });
  shortcutDoor.unlockFromSide = 'east';
  addSign('ATALHO: SAÍDA', 2.46, 3.22, -37, Math.PI / 2, '#38d964');
  addSign('TRANCADA POR DENTRO', 1.94, 3.22, -37, -Math.PI / 2, '#ff6b6b');

  // --- Casa de Máquinas (Nível 0: x 2.2..22, z -52..-32, Y=0) ---
  addFloor(12.1, -42, 19.8, 20, 0, interiorFloorMat, true);
  addWall(12.1, -42, 20.2, 0.35, 20.4, H0 - 0.1, ceilingMat, false);
  addWall(22, -42, 0.4, H0, 20, 0, rustWallMat, true);
  addWall(6.45, -52, 8.5, H0, 0.4, 0, rustWallMat, true);
  addWall(17.75, -52, 8.5, H0, 0.4, 0, rustWallMat, true);
  addWall(12.1, -52, 2.8, 0.7, 0.4, 2.9, rustWallMat, false);
  addInteractiveDoor({ id: 'door_pumps', x: 12.1, y: 0, z: -52, orientation: 'NS', width: 2.8, height: 2.9, initiallyLocked: false, initiallyOpen: false, label: 'SALA DE BOMBAS' });
  addSign('SALA DE BOMBAS', 12.1, 3.22, -51.76, 0, '#fbbf24', 'rgba(34,18,6,0.95)');
  addWall(2.2, -33.9, 0.4, H0, 3.8, 0, rustWallMat, true);
  addWall(2.2, -45.1, 0.4, H0, 13.8, 0, rustWallMat, true);
  addWall(2.2, -37, 0.4, 0.7, 2.4, 2.9, rustWallMat, false);

  // Central Turbine Block + Walkway Rails & Hazard Strips
  addProp(new THREE.BoxGeometry(6.2, 0.28, 7.0), darkMetalMat, 12.1, 0.14, -42.0);
  addBoxCollider(12.1, -42.0, 6.4, 7.2, -0.2, 3.3);
  for (const tx of [10.5, 13.7]) {
    addProp(new THREE.CylinderGeometry(1.1, 1.1, 5.4, 14), steelMat, tx, 1.45, -42.0, Math.PI / 2);
    for (const tz of [-43.8, -42.0, -40.2]) {
      addProp(new THREE.TorusGeometry(1.16, 0.12, 8, 18), cryoRingMat, tx, 1.45, tz);
      addProp(new THREE.BoxGeometry(1.4, 0.55, 0.36), darkMetalMat, tx, 0.55, tz);
    }
    addPipe(tx, 2.75, -44.2, 1.4, 0.22, 'y', rustPipeMat);
    addPipe(tx, 2.75, -39.8, 1.4, 0.22, 'y', rustPipeMat);
  }
  addPipe(12.1, 3.25, -42.0, 18.0, 0.22, 'x', rustPipeMat);
  addPipe(12.1, 3.25, -46.5, 16.0, 0.16, 'x', pipeMat);
  buildWireRailing(8.6, -45.9, 8.6, -38.1, 0, false);
  buildWireRailing(15.6, -45.9, 15.6, -38.1, 0, false);
  buildWireRailing(8.6, -38.1, 15.6, -38.1, 0, false);
  buildWireRailing(8.6, -45.9, 15.6, -45.9, 0, false);
  addHazardStrip(12.1, 0, -37.2, 8.0, 0.65);
  addHazardStrip(12.1, 0, -46.8, 8.0, 0.65);
  addHazardStrip(7.8, 0, -42.0, 0.65, 8.4);
  addHazardStrip(16.4, 0, -42.0, 0.65, 8.4);

  // Warm Amber / Red Emergency Lighting contrasting with Freezer
  const machLightA = new THREE.PointLight(0xff7a2f, 16, 22, 1.4);
  machLightA.position.set(7.5, 3.2, -39);
  scene.add(machLightA);
  const machLightB = new THREE.PointLight(0xd93a2b, 15, 22, 1.4);
  machLightB.position.set(16.5, 3.2, -46);
  scene.add(machLightB);
  addFlickerBeacon(6.5, 3.25, -34, 0xff7a2f, 0.4, 2.8);
  addFlickerBeacon(17.5, 3.25, -40, 0xd93a2b, 1.9, 3.6);
  addFlickerBeacon(12.1, 3.25, -49.5, 0xff7a2f, 3.1, 2.4);

  // 2 Periodic Steam Vents inside Casa de Máquinas
  const steamGeo = new THREE.SphereGeometry(0.32, 7, 7);
  function addSteamVent(x, y, z, dirX, dirZ, length, period, activeDur, phase) {
    addPipe(x - dirX * 0.28, y, z - dirZ * 0.28, 0.56, 0.14, Math.abs(dirX) > 0.5 ? 'x' : 'z', rustPipeMat);
    addProp(new THREE.TorusGeometry(0.18, 0.04, 6, 12), hazardMat, x, y, z, 0, Math.abs(dirX) > 0.5 ? Math.PI / 2 : 0);
    const puffs = [];
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe2eef7,
        map: mistTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const m = new THREE.Mesh(steamGeo, mat);
      m.visible = false;
      m.position.set(x, y, z);
      scene.add(m);
      puffs.push({ mesh: m, mat, frac: i / 8 });
    }
    steamVents.push({ x, y, z, dirX, dirZ, length, period, activeDur, phase, puffs });
  }
  addSteamVent(21.5, 1.25, -40.0, -1, 0, 3.6, 5.4, 2.2, 0);
  addSteamVent(8.8, 1.25, -44.0, -1, 0, 3.4, 5.4, 2.2, 2.7);

  // --- Alojamento Inundado (Nível 0: x -22..-4, z -64..-48, Y=0) ---
  addFloor(-13, -56, 18, 16, 0, interiorFloorMat, true);
  addWall(-13, -56, 18.4, 0.35, 16.4, H0 - 0.1, ceilingMat, false);
  addWall(-22, -56, 0.4, H0, 16, 0, rustWallMat, true);
  addWall(-13, -64, 18, H0, 0.4, 0, rustWallMat, true);
  addWall(-4, -52.4, 0.4, H0, 8.8, 0, rustWallMat, true);
  addWall(-4, -61.6, 0.4, H0, 4.8, 0, rustWallMat, true);
  addWall(-4, -58, 0.4, 0.7, 2.4, 2.9, rustWallMat, false);
  // Narrow flooded crew cabins along west side (doorways at z=-52 & z=-60)
  addWall(-17.6, -56, 8.8, H0, 0.3, 0, rustWallMat, true);
  addWall(-13.2, -49.2, 0.3, H0, 2.4, 0, rustWallMat, true);
  addWall(-13.2, -56, 0.3, H0, 5.2, 0, rustWallMat, true);
  addWall(-13.2, -62.8, 0.3, H0, 2.4, 0, rustWallMat, true);
  addCrate(-20.2, 0, -51.0, 1.8, 0.9, 1.0, true);
  addCrate(-20.2, 0, -59.5, 1.8, 0.9, 1.0, true);
  addPipe(-8.5, 3.2, -56, 15.0, 0.18, 'z', rustPipeMat);
  addPipe(-15.5, 3.2, -56, 15.0, 0.16, 'z', cryoRingMat);
  const floodWaterMat = new THREE.MeshStandardMaterial({
    color: 0x0c2430,
    roughness: 0.16,
    metalness: 0.65,
    transparent: true,
    opacity: 0.66,
    depthWrite: false,
  });
  const floodWater = new THREE.Mesh(new THREE.PlaneGeometry(17.6, 15.6), floodWaterMat);
  floodWater.rotation.x = -Math.PI / 2;
  floodWater.position.set(-13, 0.08, -56);
  scene.add(floodWater);
  const floodedLight = new THREE.PointLight(0x38bdf8, 12, 20, 1.5);
  floodedLight.position.set(-11.5, 3.15, -56);
  scene.add(floodedLight);
  addFlickerBeacon(-8.5, 3.25, -51, 0x38bdf8, 0.6, 2.6);
  addFlickerBeacon(-14.5, 3.25, -62, 0x38bdf8, 2.1, 3.1);

  // --- Atalho em Loop: Alojamento Inundado <-> Sala de Bombas (x -4..2.2, z -60..-56) ---
  addFloor(-0.9, -58, 6.2, 4.0, 0, interiorFloorMat, true);
  addWall(-0.9, -58, 6.4, 0.35, 4.4, H0 - 0.1, ceilingMat, false);
  addWall(-0.9, -56, 6.2, H0, 0.35, 0, rustWallMat, true);
  addWall(-0.9, -60, 6.2, H0, 0.35, 0, rustWallMat, true);
  const shortcutWater = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 3.6), floodWaterMat);
  shortcutWater.rotation.x = -Math.PI / 2;
  shortcutWater.position.set(-0.9, 0.08, -58);
  scene.add(shortcutWater);
  const floodedShortcutDoor = addInteractiveDoor({
    id: 'door_flooded_shortcut',
    x: 2.2,
    y: 0,
    z: -58,
    orientation: 'EW',
    width: 2.4,
    height: 2.9,
    initiallyLocked: true,
    initiallyOpen: false,
    label: 'ATALHO (INUNDADO / BOMBAS)',
  });
  floodedShortcutDoor.unlockFromSide = 'east';
  addSign('ATALHO: INUNDADO', 2.46, 3.22, -58, Math.PI / 2, '#38d964');
  addSign('TRANCADA POR DENTRO', 1.94, 3.22, -58, -Math.PI / 2, '#ff6b6b');

  // --- Sala de Bombas / Lastro (Nível 0: x 2.2..22, z -64..-52, Y=0) ---
  addFloor(12.1, -58, 19.8, 12, 0, interiorFloorMat, true);
  addWall(12.1, -58, 20.2, 0.35, 12.4, H0 - 0.1, ceilingMat, false);
  addWall(22, -58, 0.4, H0, 12, 0, rustWallMat, true);
  addWall(12.1, -64, 19.8, H0, 0.4, 0, rustWallMat, true);
  addWall(2.2, -54.4, 0.4, H0, 4.8, 0, rustWallMat, true);
  addWall(2.2, -61.6, 0.4, H0, 4.8, 0, rustWallMat, true);
  addWall(2.2, -58, 0.4, 0.7, 2.4, 2.9, rustWallMat, false);
  // Claustrophobic ballast pumps, overhead pipes & grating rails
  for (const px of [9.5, 14.5]) {
    addProp(new THREE.CylinderGeometry(0.95, 1.02, 2.8, 12), steelMat, px, 1.4, -58);
    addProp(new THREE.TorusGeometry(1.0, 0.1, 8, 16), cryoRingMat, px, 0.75, -58, Math.PI / 2);
    addProp(new THREE.TorusGeometry(1.0, 0.1, 8, 16), hazardMat, px, 2.1, -58, Math.PI / 2);
    addBoxCollider(px, -58, 2.1, 2.1, -0.2, 3.0);
  }
  addPipe(12.0, 2.95, -58, 18.0, 0.24, 'x', rustPipeMat);
  addPipe(12.0, 3.25, -55.2, 16.0, 0.16, 'x', pipeMat);
  buildWireRailing(6.2, -55.2, 9.2, -55.2, 0, false);
  buildWireRailing(15.0, -61.2, 18.2, -61.2, 0, false);
  addHazardStrip(12.1, 0, -53.2, 3.2, 0.65);
  addHazardStrip(12.1, 0, -62.0, 14.0, 0.55);
  addEmergencyLight(12.1, 3.3, -58, true, 13);
  addFlickerBeacon(6.5, 3.25, -55, 0xff7a2f, 1.1, 2.9);
  addFlickerBeacon(18.5, 3.25, -61.5, 0xd93a2b, 2.6, 3.4);

  // Staircases 0 -> 1
  addStaircase({ x: 0, width: 3.8, zStart: -22, yStart: 0, zEnd: -32, yEnd: 4.2 }); // North interior hatch stair
  addStaircase({ x: 9.8, width: 3.2, zStart: 24, yStart: 0, zEnd: 16, yEnd: 4.2 }); // Stern exterior stair (top meets deck edge)

  // =========================================================================
  // NÍVEL 1 — CONVÉS SUPERIOR EXTERNO (Y = 4.2)
  // =========================================================================
  const Y1 = 4.2;
  // Split slabs around North Stair Hatch (x: -2.1..2.1, z: -32..-21)
  addFloor(0, -2.5, 40, 37, Y1, deckMat); // z: -21..16
  addFloor(-11.05, -26.5, 17.9, 11, Y1, deckMat); // W of hatch z: -32..-21
  addFloor(11.05, -26.5, 17.9, 11, Y1, deckMat); // E of hatch z: -32..-21
  addFloor(0, -48, 40, 32, Y1, deckMat); // Bow Arena & front deck z: -64..-32

  // Wire-mesh perimeter guardrails + hatch guardrails
  buildWireRailing(-20, -64, -20, 16, Y1, true);
  buildWireRailing(20, -64, 20, 16, Y1, true);
  buildWireRailing(-20, 16, 8.2, 16, Y1, true);
  buildWireRailing(11.4, 16, 20, 16, Y1, true);
  buildWireRailing(-20, -64, 20, -64, Y1, true);
  buildWireRailing(-2.1, -32, -2.1, -21, Y1, true);
  buildWireRailing(2.1, -32, 2.1, -21, Y1, true);
  buildWireRailing(-2.1, -21, 2.1, -21, Y1, true);

  // 3 Spherical Cryogenic Tanks + elevated pipes
  for (const [tx, tz] of [[-13.5, -16], [-13.5, -30], [13.5, -24]]) {
    addProp(new THREE.SphereGeometry(4.2, 18, 14), cryoTankMat, tx, Y1 + 4.2, tz);
    addProp(new THREE.TorusGeometry(4.28, 0.22, 8, 24), cryoRingMat, tx, Y1 + 4.2, tz, Math.PI / 2);
    addProp(new THREE.SphereGeometry(0.28, 8, 8), cryoGlowMat, tx, Y1 + 8.5, tz);
    addBoxCollider(tx, tz, 5.4, 5.4, Y1 - 0.2, Y1 + 8.4);
  }
  addPipe(-13.5, Y1 + 7.2, -23, 14, 0.34, 'z', cryoRingMat);
  addPipe(0, Y1 + 7.4, -24, 27, 0.34, 'x', cryoRingMat);

  // Smokestack w/ rising animated dark-red smoke puffs
  addProp(new THREE.CylinderGeometry(1.7, 2.3, 9.2, 12), rustPipeMat, 13.5, Y1 + 4.6, -8);
  addProp(new THREE.CylinderGeometry(1.85, 1.98, 1.0, 12), hazardMat, 13.5, Y1 + 7.6, -8);
  addProp(new THREE.SphereGeometry(0.32, 8, 8), redGlowMat, 13.5, Y1 + 9.4, -8);
  addBoxCollider(13.5, -8, 3.8, 3.8, Y1 - 0.2, Y1 + 9.5);
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x3b1b1d, transparent: true, opacity: 0.42, depthWrite: false });
  for (let i = 0; i < 5; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(1.25 + i * 0.25, 8, 8), smokeMat);
    puff.position.set(13.5, Y1 + 9.8 + i * 1.4, -8);
    scene.add(puff);
    smokePuffs.push({ mesh: puff, phase: i * 0.2 });
  }

  // Deck containers & warm bulkhead beacons
  addContainer(-15, Y1, 10, 4.0, 2.4, 6.0, 0x7a3f2d);
  addContainer(-15, Y1, -2, 4.0, 2.4, 6.0, 0x253c56);
  addFlickerBeacon(4.5, Y1 + 2.8, 6, 0xffb347, 0.5, 2.0, Y1);
  addFlickerBeacon(-4.5, Y1 + 2.8, -32, 0xffb347, 1.8, 2.2, Y1);

  // Bow Boss Arena / Helipad (x: -20..20, z: -64..-38, Y = 4.2)
  addProp(
    new THREE.RingGeometry(5.6, 6.2, 28),
    new THREE.MeshBasicMaterial({ color: 0xf0b429, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    0, Y1 + 0.04, -50, -Math.PI / 2
  );
  // Glowing Helipad "H" markings
  const helipadHMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
  addProp(new THREE.PlaneGeometry(0.65, 4.8), helipadHMat, -1.75, Y1 + 0.045, -50, -Math.PI / 2);
  addProp(new THREE.PlaneGeometry(0.65, 4.8), helipadHMat, 1.75, Y1 + 0.045, -50, -Math.PI / 2);
  addProp(new THREE.PlaneGeometry(3.5, 0.65), helipadHMat, 0, Y1 + 0.045, -50, -Math.PI / 2);

  // 8 perimeter runway strobes (emissive only, zero dynamic light cost)
  const helipadLeds = [];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const lx = Math.cos(ang) * 6.65;
    const lz = -50 + Math.sin(ang) * 6.65;
    addProp(new THREE.CylinderGeometry(0.2, 0.24, 0.14, 8), darkMetalMat, lx, Y1 + 0.07, lz);
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    addProp(new THREE.SphereGeometry(0.14, 8, 8), ledMat, lx, Y1 + 0.2, lz);
    helipadLeds.push({ mat: ledMat, idx: i });
  }

  // 4 raised angled deck floodlight stanchions framing the arena
  const floodLensMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  for (const [fx, fz] of [[-11.5, -59], [11.5, -59], [-11.5, -41], [11.5, -41]]) {
    addProp(new THREE.BoxGeometry(0.22, 3.4, 0.22), steelMat, fx, Y1 + 1.7, fz);
    addProp(new THREE.BoxGeometry(0.5, 0.12, 0.5), darkMetalMat, fx, Y1 + 0.06, fz);
    const head = new THREE.Group();
    head.position.set(fx, Y1 + 3.4, fz);
    head.lookAt(0, Y1 + 0.5, -50);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.42, 0.36), darkMetalMat);
    head.add(housing);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.28), floodLensMat);
    lens.position.z = 0.19;
    head.add(lens);
    scene.add(head);
    addBoxCollider(fx, fz, 0.45, 0.45, Y1 - 0.2, Y1 + 3.6);
  }

  // Soft radial light pool disc under helicopter searchlights (zero shadow cost)
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = 128;
  poolCanvas.height = 128;
  const pCtx = poolCanvas.getContext('2d');
  const pGrad = pCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  pGrad.addColorStop(0, 'rgba(220, 244, 255, 0.95)');
  pGrad.addColorStop(0.55, 'rgba(180, 224, 255, 0.38)');
  pGrad.addColorStop(1, 'rgba(180, 224, 255, 0)');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 128, 128);
  const poolTex = new THREE.CanvasTexture(poolCanvas);
  const heliPoolMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const heliPoolMesh = new THREE.Mesh(new THREE.CircleGeometry(7.8, 28), heliPoolMat);
  heliPoolMesh.rotation.x = -Math.PI / 2;
  heliPoolMesh.position.set(0, Y1 + 0.055, -50);
  scene.add(heliPoolMesh);

  // Bow Cargo Breach Hatch (where the Final Boss emerges onto the helipad)
  const bossHatchGroup = new THREE.Group();
  bossHatchGroup.position.set(0, Y1, -60.6);
  scene.add(bossHatchGroup);
  const hatchInteriorMat = new THREE.MeshBasicMaterial({ color: 0x030508 });
  addPropTo(bossHatchGroup, new THREE.BoxGeometry(5.2, 4.1, 0.35), darkMetalMat, 0, 2.05, -1.4); // rear wall
  addPropTo(bossHatchGroup, new THREE.BoxGeometry(0.9, 4.1, 2.8), steelMat, -2.15, 2.05, 0); // left flank
  addPropTo(bossHatchGroup, new THREE.BoxGeometry(0.9, 4.1, 2.8), steelMat, 2.15, 2.05, 0); // right flank
  addPropTo(bossHatchGroup, new THREE.BoxGeometry(5.2, 0.6, 2.8), hazardMat, 0, 3.8, 0); // lintel
  addPropTo(bossHatchGroup, new THREE.PlaneGeometry(3.4, 3.5), hatchInteriorMat, 0, 1.75, -1.18); // dark void
  const hatchBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  addPropTo(bossHatchGroup, new THREE.SphereGeometry(0.22, 8, 8), hatchBeaconMat, 0, 4.25, 1.25);
  // Side & rear colliders leaving center opening (x: -1.7..1.7) free for Boss emergence
  addBoxCollider(-2.2, -60.6, 0.9, 2.8, Y1 - 0.2, Y1 + 4.1);
  addBoxCollider(2.2, -60.6, 0.9, 2.8, Y1 - 0.2, Y1 + 4.1);
  addBoxCollider(0, -62.05, 5.2, 0.35, Y1 - 0.2, Y1 + 4.1);

  const hatchDoorL = new THREE.Group();
  hatchDoorL.position.set(-1.72, 0, 1.35);
  const doorLMesh = new THREE.Mesh(new THREE.BoxGeometry(1.74, 3.5, 0.22), hazardMat);
  doorLMesh.position.set(0.87, 1.75, 0);
  hatchDoorL.add(doorLMesh);
  bossHatchGroup.add(hatchDoorL);

  const hatchDoorR = new THREE.Group();
  hatchDoorR.position.set(1.72, 0, 1.35);
  const doorRMesh = new THREE.Mesh(new THREE.BoxGeometry(1.74, 3.5, 0.22), hazardMat);
  doorRMesh.position.set(-0.87, 1.75, 0);
  hatchDoorR.add(doorRMesh);
  bossHatchGroup.add(hatchDoorR);

  let bossHatchOpen = false;
  let bossHatchTargetRot = 0;

  // Pooled breach debris & dust burst (zero allocations at trigger time)
  const breachDebris = [];
  const breachDebrisGeo = new THREE.BoxGeometry(0.26, 0.16, 0.2);
  const breachDebrisMat = new THREE.MeshStandardMaterial({ color: 0x3b424a, roughness: 0.78, metalness: 0.55 });
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(breachDebrisGeo, breachDebrisMat);
    m.visible = false;
    scene.add(m);
    breachDebris.push({ mesh: m, life: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0 });
  }
  const breachDust = [];
  const breachDustGeo = new THREE.SphereGeometry(0.75, 8, 8);
  const breachDustMat = new THREE.MeshBasicMaterial({ color: 0x9aa4ad, transparent: true, opacity: 0.35, depthWrite: false });
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(breachDustGeo, breachDustMat.clone());
    m.visible = false;
    scene.add(m);
    breachDust.push({ mesh: m, mat: m.material, life: 0, maxLife: 1.4, vx: 0, vy: 0, vz: 0 });
  }

  function triggerBossBreach(open = true) {
    const wasOpen = bossHatchOpen;
    bossHatchOpen = Boolean(open);
    bossHatchTargetRot = bossHatchOpen ? 2.15 : 0;
    if (!bossHatchOpen) {
      hatchDoorL.rotation.y = 0;
      hatchDoorR.rotation.y = 0;
      for (const d of breachDebris) { d.life = 0; d.mesh.visible = false; }
      for (const p of breachDust) { p.life = 0; p.mesh.visible = false; }
      return;
    }
    if (wasOpen) return;
    for (let i = 0; i < breachDebris.length; i++) {
      const d = breachDebris[i];
      d.life = 1.15 + Math.random() * 0.65;
      d.mesh.visible = true;
      d.mesh.position.set((Math.random() - 0.5) * 2.8, Y1 + 0.8 + Math.random() * 2.4, -59.1);
      d.vx = (Math.random() - 0.5) * 7.5;
      d.vy = 2.8 + Math.random() * 4.5;
      d.vz = 4.2 + Math.random() * 6.5;
      d.rx = (Math.random() - 0.5) * 9;
      d.ry = (Math.random() - 0.5) * 9;
    }
    for (let i = 0; i < breachDust.length; i++) {
      const p = breachDust[i];
      p.maxLife = 1.3 + Math.random() * 0.55;
      p.life = p.maxLife;
      p.mesh.visible = true;
      p.mesh.position.set((Math.random() - 0.5) * 3.0, Y1 + 0.9 + Math.random() * 2.1, -59.1);
      p.mesh.scale.setScalar(0.8);
      p.vx = (Math.random() - 0.5) * 3.2;
      p.vy = 0.8 + Math.random() * 1.4;
      p.vz = 2.2 + Math.random() * 3.6;
    }
  }

  for (const [fx, fz] of [[-17, -60], [17, -60], [-17, -40], [17, -40]]) {
    addFlickerBeacon(fx, Y1 + 1.8, fz, 0xff3b30, Math.abs(fx + fz) * 0.1, 4.2, Y1);
  }
  addCrate(-14, Y1, -48, 2.0, 1.4, 2.0, true);
  addCrate(14, Y1, -48, 2.0, 1.4, 2.0, true);

  // Curated Industrial GLB Props (async, zero blocking, silent fallback to procedural geometry)
  let loadedGlbPropsCount = 0;
  let industrialGlbRoot = null;
  function cloneIndustrialProp(nodeName = 'Generator', targetHeight = 1.75) {
    if (!industrialGlbRoot) return null;
    const src = industrialGlbRoot.getObjectByName(nodeName);
    if (!src) return null;
    const clone = src.clone(true);
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    clone.scale.set(1, 1, 1);
    const wrapper = new THREE.Group();
    wrapper.add(clone);
    clone.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.material) {
        const cloned = Array.isArray(child.material)
          ? child.material.map((m) => (m ? m.clone() : m))
          : child.material.clone();
        child.material = cloned;
      }
    });
    wrapper.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const h = Math.max(0.01, box.max.y - box.min.y);
    const sc = targetHeight / h;
    clone.scale.setScalar(sc);
    const center = box.getCenter(new THREE.Vector3());
    clone.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);
    return wrapper;
  }

  function loadIndustrialGlbProps() {
    try {
      const loader = new GLTFLoader();
      loader.load(
        './assets/models/industrial_props.glb',
        (gltf) => {
          const rootScene = gltf.scene;
          industrialGlbRoot = rootScene;
          const placeGlbProp = (nodeName, x, y, z, targetHeight, rotY = 0) => {
            const src = rootScene.getObjectByName(nodeName);
            if (!src) return;
            const clone = src.clone(true);
            clone.position.set(0, 0, 0);
            clone.rotation.set(0, 0, 0);
            clone.scale.set(1, 1, 1);

            const wrapper = new THREE.Group();
            wrapper.add(clone);
            clone.traverse((child) => {
              if (!child.isMesh) return;
              child.castShadow = true;
              child.receiveShadow = true;
              const mats = Array.isArray(child.material) ? child.material : [child.material];
              for (const mat of mats) {
                if (mat?.map) mat.map.anisotropy = aniso;
                if (mat?.normalMap) mat.normalMap.anisotropy = aniso;
                if (mat?.roughnessMap) mat.roughnessMap.anisotropy = aniso;
                if (mat && typeof mat.roughness === 'number') {
                  mat.roughness = Math.max(0.75, mat.roughness);
                }
              }
            });

            const box = new THREE.Box3().setFromObject(clone);
            const h = Math.max(0.01, box.max.y - box.min.y);
            const sc = targetHeight / h;
            clone.scale.setScalar(sc);
            const center = box.getCenter(new THREE.Vector3());
            clone.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);

            wrapper.position.set(x, y, z);
            wrapper.rotation.y = rotY;
            scene.add(wrapper);
            wrapper.updateMatrixWorld(true);
            const propBox = new THREE.Box3().setFromObject(wrapper);
            const propCenter = propBox.getCenter(new THREE.Vector3());
            addBoxCollider(
              propCenter.x,
              propCenter.z,
              Math.max(0.2, propBox.max.x - propBox.min.x),
              Math.max(0.2, propBox.max.z - propBox.min.z),
              propBox.min.y,
              propBox.max.y
            );
            loadedGlbPropsCount += 1;
          };

          // Praça de Máquinas (Level 0, Y=0)
          placeGlbProp('Generator', 15.5, 0, -22.0, 2.6, 0);
          placeGlbProp('Barrel_1', 19.5, 0, -14.5, 1.05, 0.3);
          placeGlbProp('Barrel_2', 20.2, 0, -15.6, 1.05, 1.1);
          placeGlbProp('Ventilation_2', 21.2, 1.8, -22.0, 1.4, -Math.PI / 2);
          placeGlbProp('Metal_cabinet_1', 19.8, 0, -30.2, 2.0, -Math.PI / 2);

          // Porão de Carga (Level 0, Y=0)
          placeGlbProp('Box_wood', -19.5, 0, -14.5, 1.1, 0.25);
          placeGlbProp('Box_wide_wood', -20.0, 0, -23.5, 1.0, 0);
          placeGlbProp('Palet_stack', -5.5, 0, -30.0, 0.9, 0.15);
          placeGlbProp('Barrel_3', -20.4, 0, -19.0, 1.05, 0.7);

          // Enfermaria & Cozinha (Level 0, Y=0)
          placeGlbProp('Metal_cabinet_2', -11.0, 0, 12.2, 1.9, Math.PI / 2);
          placeGlbProp('Metal_cabinet_1', 10.6, 0, 12.2, 1.9, -Math.PI / 2);
          placeGlbProp('Box_wood', 4.6, 0, 12.4, 0.9, 0.2);
          placeGlbProp('Barrel_2', 10.8, 0, 5.4, 1.0, 0.5);

          // Cabines (Level 0, Y=0)
          placeGlbProp('Metal_cabinet_2', -10.6, 0, -5.4, 1.85, Math.PI / 2);
          placeGlbProp('Metal_cabinet_1', 10.6, 0, -5.4, 1.85, -Math.PI / 2);

          // Câmara Frigorífica (Level 0, Y=0)
          placeGlbProp('Barrel_3', -20.5, 0, -34.0, 1.05, 0.4);
          placeGlbProp('Box_wide_wood', -12.6, 0, -46.8, 0.95, 0);

          // Alojamento Inundado (Level 0, Y=0)
          placeGlbProp('Barrel_1', -5.6, 0, -50.2, 1.05, 0.3);
          placeGlbProp('Box_wood', -5.8, 0, -62.2, 0.95, 0.1);
          placeGlbProp('Metal_cabinet_2', -20.8, 0, -54.5, 1.9, Math.PI / 2);

          // Casa de Máquinas (Level 0, Y=0 — grounded via Box3.min.y)
          placeGlbProp('Generator', 19.6, 0, -48.5, 2.3, -Math.PI / 2);
          placeGlbProp('Liquid_reservoir_1', 19.8, 0, -35.8, 2.6, 0);
          placeGlbProp('Metal_cabinet_1', 4.0, 0, -50.6, 2.0, 0);
          placeGlbProp('Barrel_1', 19.8, 0, -42.5, 1.05, 0.2);
          placeGlbProp('Barrel_2', 20.4, 0, -43.6, 1.05, 1.4);
          placeGlbProp('Ventilation_2', 19.6, 0, -45.2, 1.35, -Math.PI / 2);

          // Sala de Bombas (Level 0, Y=0 — grounded via Box3.min.y)
          placeGlbProp('Generator', 19.8, 0, -58.0, 2.2, -Math.PI / 2);
          placeGlbProp('Liquid_reservoir_1', 4.6, 0, -62.2, 2.5, 0);
          placeGlbProp('Barrel_2', 19.8, 0, -62.2, 1.05, 0.8);
          placeGlbProp('Metal_cabinet_1', 4.4, 0, -53.8, 1.9, Math.PI / 2);

          // Convés Superior & Proa (Level 1, Y=4.2)
          placeGlbProp('Liquid_reservoir_1', 15.5, Y1, 6.0, 3.2, 0);
          placeGlbProp('Barrel_1', -17.8, Y1, -40.5, 1.05, 0.4);
          placeGlbProp('Box_wood', 17.8, Y1, -40.5, 1.1, -0.3);
          placeGlbProp('Palet_stack', 16.5, Y1, -56.0, 0.85, 0.2);
        },
        undefined,
        () => {
          // Silent fallback to procedural ship props
        }
      );
    } catch {
      // Silent fallback to procedural ship props
    }
  }
  loadIndustrialGlbProps();

  // Extraction marker beacon on Bow Helipad (activates after radio call)
  const raftBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  addProp(new THREE.BoxGeometry(0.09, 0.9, 0.09), steelMat, WORLD_OBJECT_SPECS.raft.x, Y1 + 0.45, WORLD_OBJECT_SPECS.raft.z);
  addProp(new THREE.BoxGeometry(0.5, 0.08, 0.5), steelMat, WORLD_OBJECT_SPECS.raft.x, Y1 + 0.04, WORLD_OBJECT_SPECS.raft.z);
  const raftBeacon = addProp(new THREE.SphereGeometry(0.32, 10, 10), raftBeaconMat, WORLD_OBJECT_SPECS.raft.x, Y1 + 1.2, WORLD_OBJECT_SPECS.raft.z);
  const raftLight = new THREE.PointLight(0xff2a2a, 14, 20, 1.4);
  raftLight.position.set(WORLD_OBJECT_SPECS.raft.x, Y1 + 1.8, WORLD_OBJECT_SPECS.raft.z);
  scene.add(raftLight);
  interactables.raft = { group: raftBeacon, beaconMat: raftBeaconMat, light: raftLight };

  // Staircase 1 -> 2 (Deck up to Captain's Bridge)
  addStaircase({ x: 0, width: 3.4, zStart: 6, yStart: Y1, zEnd: -4, yEnd: 8.4 });
  addSign('▲ PASSADIÇO', 0, Y1 + 2.8, 5.2, 0, '#38bdf8');

  // =========================================================================
  // NÍVEL 2 — PASSADIÇO / SALA DO CAPITÃO (Y = 8.4, teto Y = 12.0)
  // =========================================================================
  const Y2 = 8.4;
  const H2 = 3.6;
  addFloor(0, -11, 20, 14, Y2, interiorFloorMat);
  addWall(0, -11, 20.6, 0.4, 14.6, Y2 + H2, ceilingMat, false);

  // South entry wall with locked Bridge door (door_bridge)
  addWall(-5.8, -4, 8.4, H2, 0.4, Y2, wallMat, true);
  addWall(5.8, -4, 8.4, H2, 0.4, Y2, wallMat, true);
  addWall(0, -4, 3.2, 0.7, 0.4, Y2 + 2.9, wallMat, false);
  addInteractiveDoor({ id: 'door_bridge', x: 0, y: Y2, z: -4, orientation: 'NS', width: 3.2, height: 2.9, initiallyLocked: true, initiallyOpen: false, label: 'SALA DO CAPITÃO' });

  // Lower solid knee walls + panoramic tinted glass windows looking over tanks & bow arena
  addWall(-10, -11, 0.4, 1.15, 14, Y2, wallMat, true);
  addWall(10, -11, 0.4, 1.15, 14, Y2, wallMat, true);
  addWall(0, -18, 20, 1.15, 0.4, Y2, wallMat, true);
  addWall(-10, -11, 0.14, 2.45, 14, Y2 + 1.15, glassMat, true);
  addWall(10, -11, 0.14, 2.45, 14, Y2 + 1.15, glassMat, true);
  addWall(0, -18, 20, 2.45, 0.14, Y2 + 1.15, glassMat, true);

  // Structural support pillars under the elevated Bridge (Passadiço)
  const bridgePillars = [
    [-9.55, -17.55], [9.55, -17.55], [-9.55, -4.45], [9.55, -4.45],
    [-5.0, -17.55], [5.0, -17.55],
  ];
  for (const [px, pz] of bridgePillars) {
    addProp(new THREE.BoxGeometry(0.42, Y2 - Y1, 0.42), steelMat, px, (Y1 + Y2) / 2, pz);
    addBoxCollider(px, pz, 0.42, 0.42, Y1 - 0.2, Y2);
  }

  // Command Console, Ship's Helm, Chart Table & Distress Radio
  addProp(new THREE.BoxGeometry(4.4, 1.25, 1.3), steelMat, WORLD_OBJECT_SPECS.radio.x, Y2 + 0.625, WORLD_OBJECT_SPECS.radio.z);
  const radioLedMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  addProp(new THREE.BoxGeometry(1.2, 0.22, 0.08), radioLedMat, WORLD_OBJECT_SPECS.radio.x, Y2 + 1.48, WORLD_OBJECT_SPECS.radio.z + 0.45);
  addProp(new THREE.BoxGeometry(1.1, 0.55, 0.08), screenCyanMat, -1.2, Y2 + 1.55, WORLD_OBJECT_SPECS.radio.z - 0.2);
  addProp(new THREE.BoxGeometry(1.1, 0.55, 0.08), screenGreenMat, 1.2, Y2 + 1.55, WORLD_OBJECT_SPECS.radio.z - 0.2);
  addBoxCollider(WORLD_OBJECT_SPECS.radio.x, WORLD_OBJECT_SPECS.radio.z, 4.4, 1.3, Y2 - 0.2, Y2 + 2.0);
  interactables.radio = { ledMat: radioLedMat };

  // Ship's Helm (wheel + spokes) on a floor-mounted pedestal
  addProp(new THREE.BoxGeometry(0.5, 0.08, 0.5), darkMetalMat, 0, Y2 + 0.04, -14.2);
  addProp(new THREE.BoxGeometry(0.2, 0.68, 0.2), steelMat, 0, Y2 + 0.34, -14.2);
  addBoxCollider(0, -14.2, 0.5, 0.5, Y2 - 0.2, Y2 + 0.8);
  addProp(new THREE.TorusGeometry(0.55, 0.05, 8, 16), crateMat, 0, Y2 + 1.25, -14.2);
  addProp(new THREE.BoxGeometry(1.1, 0.06, 0.06), crateMat, 0, Y2 + 1.25, -14.2);
  addProp(new THREE.BoxGeometry(0.06, 1.1, 0.06), crateMat, 0, Y2 + 1.25, -14.2);
  // Navigation chart table
  addProp(new THREE.BoxGeometry(2.6, 0.9, 1.5), crateMat, -5.8, Y2 + 0.45, -11.5);
  addBoxCollider(-5.8, -11.5, 2.6, 1.5, Y2 - 0.2, Y2 + 1.5);
  addFluorTube(0, Y2 + 3.4, -10.5, 2.4, 'x');
  addEmergencyLight(0, Y2 + 3.3, -15, true, 16);

  // Rescue Helicopter (approaches bow helipad during Boss battle)
  const heliGroup = new THREE.Group();
  heliGroup.visible = false;
  heliGroup.position.set(0, 24, -130);
  heliGroup.add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 7.6), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.42, metalness: 0.35 })));
  addPropTo(heliGroup, new THREE.BoxGeometry(0.85, 0.85, 5.6), steelMat, 0, 0.4, -6.0);
  const heliRotor = new THREE.Group();
  heliRotor.position.set(0, 1.45, 0.3);
  heliRotor.add(new THREE.Mesh(new THREE.BoxGeometry(12, 0.1, 0.5), steelMat));
  heliRotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 12), steelMat));
  heliGroup.add(heliRotor);
  const heliBeamMat = new THREE.MeshBasicMaterial({
    color: 0xd8f3ff,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const heliBeam = new THREE.Mesh(new THREE.ConeGeometry(6.2, 16, 14, 1, true), heliBeamMat);
  heliBeam.position.set(-1.1, -8.2, 0);
  heliBeam.rotation.z = -0.14;
  heliGroup.add(heliBeam);
  const heliBeam2 = new THREE.Mesh(new THREE.ConeGeometry(5.6, 16, 14, 1, true), heliBeamMat);
  heliBeam2.position.set(1.1, -8.2, 0);
  heliBeam2.rotation.z = 0.14;
  heliGroup.add(heliBeam2);
  const heliStrobeMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const heliStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), heliStrobeMat);
  heliStrobe.position.set(0, 1.65, -8.4);
  heliGroup.add(heliStrobe);
  scene.add(heliGroup);

  // Permanent scene-mounted helipad lights (toggle intensity only — zero shader recompiles!)
  const heliSpotTarget = new THREE.Object3D();
  heliSpotTarget.position.set(0, Y1, -50);
  scene.add(heliSpotTarget);
  const heliSpotLight = new THREE.SpotLight(0xdff4ff, 0, 62, Math.PI / 4.2, 0.45, 0.9);
  heliSpotLight.position.set(0, 18, -52);
  heliSpotLight.castShadow = false;
  heliSpotLight.target = heliSpotTarget;
  scene.add(heliSpotLight);
  const arenaFillLight = new THREE.PointLight(0x9bd6ff, 0, 34, 1.25);
  arenaFillLight.position.set(0, Y1 + 7.5, -50);
  scene.add(arenaFillLight);
  let heliLightsActive = false;

  function addPropTo(parent, geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
  }

  function updateHelicopter(dt, active, progress, timeSec) {
    heliLightsActive = Boolean(active);
    heliGroup.visible = heliLightsActive;
    const step = Math.min(1, Math.max(dt, 0.016) * 4.5);
    heliSpotLight.intensity = THREE.MathUtils.lerp(heliSpotLight.intensity, heliLightsActive ? 145 : 0, step);
    arenaFillLight.intensity = THREE.MathUtils.lerp(arenaFillLight.intensity, heliLightsActive ? 52 : 0, step);
    heliPoolMat.opacity = THREE.MathUtils.lerp(heliPoolMat.opacity, heliLightsActive ? 0.34 : 0, step);
    if (!heliLightsActive) return;
    const p = Math.max(0, Math.min(1, progress));
    heliGroup.position.set(
      Math.sin(timeSec * 0.6) * (1.8 - p * 1.0),
      24 - p * 9.5 + Math.sin(timeSec * 2.1) * 0.35,
      THREE.MathUtils.lerp(-130, -50, p)
    );
    heliSpotLight.position.copy(heliGroup.position);
    heliSpotTarget.position.set(
      Math.sin(timeSec * 0.9) * 1.6,
      Y1,
      -50 + Math.cos(timeSec * 0.7) * 1.4
    );
    heliRotor.rotation.y += dt * 22;
    heliStrobeMat.color.setHex(Math.floor(timeSec * 4) % 2 === 0 ? 0xff2a2a : 0xf8fafc);
  }

  function getArenaLightingState() {
    return {
      heliSpotIntensity: Number(heliSpotLight.intensity.toFixed(1)),
      arenaFillIntensity: Number(arenaFillLight.intensity.toFixed(1)),
      bossHatchOpen,
    };
  }

  // Slanted storm rain particles
  const MAX_RAIN = 800;
  let activeRainCount = 560;
  const rainPositions = new Float32Array(MAX_RAIN * 6);
  const rainDrops = [];
  for (let i = 0; i < MAX_RAIN; i++) {
    rainDrops.push({ x: (Math.random() - 0.5) * 48, y: Math.random() * 24, z: -64 + Math.random() * 100, speed: 18 + Math.random() * 7 });
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainLines = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xa4c2e0, transparent: true, opacity: 0.38 }));
  rainLines.frustumCulled = false;
  scene.add(rainLines);

  let nextLightningTimer = 9 + Math.random() * 6;
  let lightningFlashTimer = 0;
  let generatorActive = false;
  let nextTensionTimer = 26 + Math.random() * 22;
  let tensionFlickerTimer = 0;
  let tensionEventsCount = 0;

  function triggerTensionFlicker(onHullCreak = null) {
    tensionFlickerTimer = 1.4;
    tensionEventsCount += 1;
    onHullCreak?.();
    return tensionEventsCount;
  }

  function getMapOptimizationStats() {
    return {
      tensionEventsCount,
      emergencyLightCount: emergencyLights.length,
      emergencyLightsVisible: emergencyLights.every((l) => l.visible),
    };
  }

  function setGraphicsQuality(level) {
    activeRainCount = level === 'low' ? 240 : level === 'high' ? 800 : 560;
    moonLight.castShadow = level !== 'low';
    const targetShadowSize = level === 'high' ? 2048 : 1024;
    if (moonLight.shadow.mapSize.width !== targetShadowSize) {
      moonLight.shadow.mapSize.set(targetShadowSize, targetShadowSize);
      if (moonLight.shadow.map) {
        moonLight.shadow.map.dispose();
        moonLight.shadow.map = null;
      }
    }
    rainGeo.setDrawRange(0, activeRainCount * 2);
  }
  setGraphicsQuality('medium');

  function setGeneratorVisuals(active) {
    generatorActive = active;
    interactables.generator.beaconMat.color.setHex(active ? 0x38d964 : 0xff2a2a);
    interactables.fusePanel.ledMat.color.setHex(active ? 0x38d964 : 0xff2a2a);
    for (let i = 0; i < emergencyLights.length; i++) {
      emergencyLights[i].color.setHex(active ? 0x62e894 : 0xff453a);
      emergencyLights[i].intensity = active ? 16 : 12;
      emergencyBulbs[i].color.setHex(active ? 0x8ef0b2 : 0xff453a);
    }
  }

  function setExtractionBeacon(ready) {
    interactables.raft.beaconMat.color.setHex(ready ? 0x38d964 : 0xff2a2a);
    interactables.raft.light.color.setHex(ready ? 0x38d964 : 0xff2a2a);
    interactables.raft.light.intensity = ready ? 26 : 14;
    interactables.radio.ledMat.color.setHex(ready ? 0x38d964 : 0xff2a2a);
  }

  function resetDoorsAndVisuals() {
    for (const d of Object.values(doors)) {
      d.locked = d.initiallyLocked;
      d.open = d.initiallyOpen;
      d.targetSlide = d.initiallyOpen ? d.width - 0.22 : 0;
      if (d.isEW) d.panel.position.z = d.targetSlide;
      else d.panel.position.x = d.targetSlide;
      d.collider.enabled = !d.initiallyOpen;
      d.panelMat.color.setHex(d.initiallyLocked ? 0x8f3a3a : 0x456072);
      d.statusMat.color.setHex(d.initiallyLocked ? 0xff2a2a : d.initiallyOpen ? 0x38d964 : 0xf0b429);
    }
    interactables.safe.unlocked = false;
    interactables.safe.ledMat.color.setHex(0xff9f1c);
    setGeneratorVisuals(false);
    setExtractionBeacon(false);
    triggerBossBreach(false);
    heliSpotLight.intensity = 0;
    arenaFillLight.intensity = 0;
    heliPoolMat.opacity = 0;
    updateHelicopter(0, false, 0, 0);
  }

  const fogColorOut = new THREE.Color(0x04080f);
  const fogColorIn = new THREE.Color(0x05090e);
  const fogColorFreezer = new THREE.Color(0x061018);
  const fogColorFlooded = new THREE.Color(0x040b0e);
  const fogColorPumps = new THREE.Color(0x090605);

  function update(dt, timeSec, isIndoors, graphicsQuality, onThunder, playerY = 0, onHullCreak = null, envZone = null) {
    // Slide doors horizontally along wall axis
    for (const d of Object.values(doors)) {
      if (d.isEW) d.panel.position.z = THREE.MathUtils.lerp(d.panel.position.z, d.targetSlide, Math.min(1, dt * 7));
      else d.panel.position.x = THREE.MathUtils.lerp(d.panel.position.x, d.targetSlide, Math.min(1, dt * 7));
    }

    // Silent Hill-style atmospheric fog per sector/weather (lighter on spotlighted bow arena)
    const baseOut = graphicsQuality === 'low' ? 0.024 : graphicsQuality === 'high' ? 0.032 : 0.029;
    let targetFog = isIndoors ? (generatorActive ? 0.017 : 0.022) : baseOut;
    let targetFogColor = isIndoors ? fogColorIn : fogColorOut;
    if (isIndoors) {
      if (envZone === 'freezer') {
        targetFog += 0.009;
        targetFogColor = fogColorFreezer;
      } else if (envZone === 'flooded') {
        targetFog += 0.008;
        targetFogColor = fogColorFlooded;
      } else if (envZone === 'pumps') {
        targetFog += 0.006;
        targetFogColor = fogColorPumps;
      }
    } else if (heliLightsActive) {
      targetFog *= 0.78;
    }
    scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, targetFog, Math.min(1, dt * 4));
    scene.fog.color.lerp(targetFogColor, Math.min(1, dt * 3));
    hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, isIndoors ? (generatorActive ? BASE_HEMI_IN_ON : BASE_HEMI_IN_OFF) : BASE_HEMI_OUT, Math.min(1, dt * 4));
    deckLight.intensity = THREE.MathUtils.lerp(deckLight.intensity, isIndoors ? 6 : 22, Math.min(1, dt * 4));

    // Flickering beacons, helipad runway strobes & boss breach animation
    for (let i = 0; i < flickerBeacons.length; i++) {
      const b = flickerBeacons[i];
      const wave = 0.5 + 0.5 * Math.sin(timeSec * b.rate + b.phase);
      const jitter = Math.sin(timeSec * 19.3 + b.phase * 3.7) > 0.88 ? 0.25 : 1.0;
      b.mat.color.lerpColors(b.dim, b.base, wave * jitter);
    }
    for (let i = 0; i < helipadLeds.length; i++) {
      const led = helipadLeds[i];
      if (heliLightsActive) {
        const chase = Math.floor(timeSec * 8) % 8 === led.idx;
        led.mat.color.setHex(chase ? 0xffffff : 0xfbbf24);
      } else {
        const pulse = Math.sin(timeSec * 2.2 + led.idx * 0.8) > 0.2;
        led.mat.color.setHex(pulse ? 0xf59e0b : 0x5c3c0e);
      }
    }
    hatchDoorL.rotation.y = THREE.MathUtils.lerp(hatchDoorL.rotation.y, bossHatchTargetRot, Math.min(1, dt * 7.5));
    hatchDoorR.rotation.y = THREE.MathUtils.lerp(hatchDoorR.rotation.y, -bossHatchTargetRot, Math.min(1, dt * 7.5));
    for (let i = 0; i < breachDebris.length; i++) {
      const d = breachDebris[i];
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) { d.mesh.visible = false; continue; }
      d.vy -= 14.5 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y = Math.max(Y1 + 0.1, d.mesh.position.y + d.vy * dt);
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
    }
    for (let i = 0; i < breachDust.length; i++) {
      const p = breachDust[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.mesh.visible = false; continue; }
      const frac = 1 - p.life / p.maxLife;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(0.8 + frac * 2.8);
      p.mat.opacity = (1 - frac) * 0.36;
    }
    for (let i = 0; i < smokePuffs.length; i++) {
      const s = smokePuffs[i];
      const t = (timeSec * 0.28 + s.phase) % 1;
      s.mesh.position.set(13.5 - t * 3.2, Y1 + 9.4 + t * 8.5, -8 + t * 2.4);
      s.mesh.scale.setScalar(0.8 + t * 1.6);
    }

    // Level 0-only particles (cold mist & steam jets) skipped when on upper decks/bridge
    if (playerY < 2.2) {
      for (let i = 0; i < coldMistPuffs.length; i++) {
        const m = coldMistPuffs[i];
        m.mesh.position.set(
          m.baseX + Math.sin(timeSec * 0.35 + m.phase) * 0.45,
          m.baseY + Math.sin(timeSec * 0.55 + m.phase) * 0.04,
          m.baseZ + Math.cos(timeSec * 0.3 + m.phase) * 0.45
        );
        m.mesh.material.opacity = 0.13 + 0.05 * Math.sin(timeSec * 0.7 + m.phase);
      }

      for (let i = 0; i < steamVents.length; i++) {
        const v = steamVents[i];
        const cycle = (timeSec + v.phase) % v.period;
        const active = cycle < v.activeDur;
        const telegraph = !active && cycle > v.period - 0.45;
        for (let j = 0; j < v.puffs.length; j++) {
          const p = v.puffs[j];
          if (!active && !telegraph) {
            p.mesh.visible = false;
            continue;
          }
          p.mesh.visible = true;
          const t = (timeSec * (active ? 2.4 : 1.1) + p.frac) % 1;
          const reach = active ? v.length * t : 0.7 * t;
          p.mesh.position.set(
            v.x + v.dirX * reach,
            v.y + Math.sin(timeSec * 9 + j) * 0.09 + t * 0.35,
            v.z + v.dirZ * reach + Math.cos(timeSec * 7 + j) * 0.09
          );
          p.mesh.scale.setScalar(active ? 0.8 + t * 2.1 : 0.35 + t * 0.5);
          p.mat.opacity = active ? (1 - t * 0.72) * 0.52 : (1 - t) * 0.2;
        }
      }
    }

    // Dynamic tension micro-events: temporary emergency light intensity dip + distant hull creak (never toggles visible/castShadow)
    if (isIndoors) {
      nextTensionTimer -= dt;
      if (nextTensionTimer <= 0 && tensionFlickerTimer <= 0) {
        nextTensionTimer = 28 + Math.random() * 24;
        triggerTensionFlicker(onHullCreak);
      }
    }
    if (tensionFlickerTimer > 0) {
      tensionFlickerTimer = Math.max(0, tensionFlickerTimer - dt);
      const baseInt = generatorActive ? 16 : 12;
      const dip = tensionFlickerTimer > 0 ? (Math.sin(timeSec * 38) > 0.25 ? 0.22 : 0.85) : 1.0;
      const bulbHex = dip < 0.5 ? 0x2a1414 : generatorActive ? 0x8ef0b2 : 0xff453a;
      for (let i = 0; i < emergencyLights.length; i++) {
        emergencyLights[i].intensity = tensionFlickerTimer > 0 ? baseInt * dip : baseInt;
        emergencyBulbs[i].color.setHex(tensionFlickerTimer > 0 ? bulbHex : generatorActive ? 0x8ef0b2 : 0xff453a);
      }
    }

    rainLines.visible = !isIndoors;
    if (!isIndoors) {
      for (let i = 0; i < activeRainCount; i++) {
        const drop = rainDrops[i];
        drop.y -= drop.speed * dt;
        drop.x -= 4.8 * dt;
        if (drop.y < 0) {
          drop.y = 22 + Math.random() * 5;
          drop.x = (Math.random() - 0.5) * 48;
          drop.z = -64 + Math.random() * 100;
        }
        const idx = i * 6;
        rainPositions[idx] = drop.x;
        rainPositions[idx + 1] = drop.y;
        rainPositions[idx + 2] = drop.z;
        rainPositions[idx + 3] = drop.x - 0.42;
        rainPositions[idx + 4] = drop.y - 1.2;
        rainPositions[idx + 5] = drop.z + 0.16;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    if (!isIndoors) {
      for (let i = 0; i < oceanPosAttr.count; i++) {
        oceanPosAttr.setZ(i, Math.sin(oceanBaseX[i] * 0.06 + timeSec * 1.3) * 0.65 + Math.cos(oceanBaseY[i] * 0.055 + timeSec * 1.0) * 0.55);
      }
      oceanPosAttr.needsUpdate = true;
    }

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
    if (Number.isFinite(nearInteractDist) && nearInteractDist <= 6.5) {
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

  // Architectural blueprints per floor (real rooms, corridors, stairs)
  const FLOOR_BLUEPRINTS = {
    0: [
      { sector: 'A', name: 'BOTE / DOCA', x: -8, z: 16, w: 20, d: 18 },
      { sector: 'B', name: 'CORREDOR', x: -2.2, z: -22, w: 4.4, d: 38 },
      { sector: 'B', name: 'ENFERMARIA', x: -12, z: 4, w: 9.8, d: 10 },
      { sector: 'B', name: 'REFEITÓRIO', x: 2.2, z: 4, w: 9.8, d: 10 },
      { sector: 'B', name: 'CAB 01', x: -12, z: -4, w: 9.8, d: 8 },
      { sector: 'B', name: 'CAB 02', x: 2.2, z: -4, w: 9.8, d: 8 },
      { sector: 'B', name: 'CAB 03', x: -12, z: -12, w: 9.8, d: 8 },
      { sector: 'B', name: 'CAB 04', x: 2.2, z: -12, w: 9.8, d: 8 },
      { sector: 'D', name: 'PORÃO DE CARGA', x: -22, z: -32, w: 19.8, d: 20 },
      { sector: 'C', name: 'MÁQUINAS', x: 2.2, z: -32, w: 19.8, d: 20 },
      { sector: 'D', name: 'FRIGORÍFICA', x: -22, z: -48, w: 18, d: 16, zone: 'freezer' },
      { sector: 'D', name: 'INUNDADO', x: -22, z: -64, w: 18, d: 16, zone: 'flooded' },
      { sector: 'B', name: 'ATALHO', x: -4, z: -39, w: 6.2, d: 4 },
      { sector: 'B', name: 'ATALHO', x: -4, z: -60, w: 6.2, d: 4, zone: 'flooded' },
      { sector: 'C', name: 'CASA MÁQ.', x: 2.2, z: -52, w: 19.8, d: 20, zone: 'machinery' },
      { sector: 'C', name: 'BOMBAS', x: 2.2, z: -64, w: 19.8, d: 12, zone: 'pumps' },
    ],
    1: [
      { sector: 'A', name: 'CONVÉS SUPERIOR', x: -20, z: -38, w: 40, d: 54 },
      { sector: 'E', name: 'PROA / HELIPORTO', x: -20, z: -64, w: 40, d: 26 },
    ],
    2: [
      { sector: 'E', name: 'SALA DO CAPITÃO', x: -10, z: -18, w: 20, d: 14 },
    ],
  };

  function drawFullMap(canvas, playerPos, yaw, pickups, currentSector, extractionReady, timeSec, visitedSectors, sectorStatus, objectiveTarget = null, viewFloor = null) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const activeFloor = viewFloor === null || viewFloor === undefined ? getFloorLevel(playerPos.y) : viewFloor;
    const playerFloor = getFloorLevel(playerPos.y);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#060b12';
    ctx.fillRect(0, 0, w, h);

    const pad = 18;
    const minX = -24;
    const maxX = 24;
    const minZ = activeFloor === 2 ? -24 : -66;
    const maxZ = activeFloor === 2 ? 10 : activeFloor === 1 ? 26 : 36;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    const toX = (wx) => pad + ((wx - minX) / spanX) * (w - pad * 2);
    const toY = (wz) => pad + ((wz - minZ) / spanZ) * (h - pad * 2);
    const scX = (w - pad * 2) / spanX;
    const scZ = (h - pad * 2) / spanZ;
    const isVisited = (id) => Boolean(visitedSectors && visitedSectors.has(id));

    // Floor label
    const floorNames = ['NÍVEL 0 — INTERIOR', 'NÍVEL 1 — CONVÉS EXTERNO', 'NÍVEL 2 — SALA DO CAPITÃO'];
    ctx.fillStyle = 'rgba(180,210,240,0.7)';
    ctx.font = 'bold 10px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(floorNames[activeFloor] || '', 10, 6);

    // Draw real rooms for the selected floor
    for (const r of (FLOOR_BLUEPRINTS[activeFloor] || [])) {
      const visited = isVisited(r.sector);
      const st = sectorStatus?.[r.sector]?.state || (visited ? 'pending' : 'unexplored');
      const sx = toX(r.x);
      const sy = toY(r.z);
      const sw = r.w * scX;
      const sh = r.d * scZ;

      if (!visited) {
        ctx.fillStyle = '#111822';
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.55)';
      } else if (st === 'complete') {
        ctx.fillStyle = r.sector === currentSector ? 'rgba(56,217,100,0.28)' : 'rgba(56,217,100,0.16)';
        ctx.strokeStyle = '#38d964';
      } else {
        ctx.fillStyle = r.sector === currentSector ? 'rgba(255,77,79,0.28)' : 'rgba(255,77,79,0.15)';
        ctx.strokeStyle = r.sector === currentSector ? '#7cc4fa' : '#ff4d4f';
      }
      ctx.fillRect(sx, sy, sw, sh);
      if (visited && r.zone) {
        ctx.fillStyle =
          r.zone === 'freezer'
            ? 'rgba(124,200,255,0.16)'
            : r.zone === 'flooded'
            ? 'rgba(20,148,175,0.22)'
            : 'rgba(255,146,48,0.16)';
        ctx.fillRect(sx, sy, sw, sh);
      }
      ctx.lineWidth = r.sector === currentSector ? 1.8 : 1.1;
      ctx.strokeRect(sx, sy, sw, sh);
      ctx.fillStyle = visited ? 'rgba(226,237,248,0.68)' : 'rgba(148,163,184,0.45)';
      ctx.font = sw < 56 ? 'bold 8px Consolas, monospace' : 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(visited ? r.name : '?', sx + sw / 2, sy + sh / 2);
    }

    // Level 1 landmarks (cryo tanks & bow helipad)
    if (activeFloor === 1) {
      if (isVisited('A')) {
        ctx.fillStyle = 'rgba(140, 175, 205, 0.45)';
        for (const [tx, tz] of [[-13.5, -16], [-13.5, -30], [13.5, -24]]) {
          ctx.beginPath();
          ctx.arc(toX(tx), toY(tz), 4.2 * scX, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (isVisited('E')) {
        ctx.strokeStyle = '#f0b429';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(toX(0), toY(-50), 5.8 * scX, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Stair indicators
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 10px Consolas, monospace';
    ctx.textAlign = 'center';
    if (activeFloor === 0) {
      ctx.fillText('▲ ESC', toX(0), toY(-26));
      ctx.fillText('▲ ESC', toX(9.8), toY(20));
    } else if (activeFloor === 1) {
      ctx.fillText('▼ ESC', toX(0), toY(-26));
      ctx.fillText('▼ ESC', toX(9.8), toY(20));
      ctx.fillText('▲ CAP', toX(0), toY(1));
    } else if (activeFloor === 2) {
      ctx.fillText('▼ CONVÉS', toX(0), toY(-1));
    }

    // Doors on this floor
    for (const d of Object.values(doors)) {
      if (getFloorLevel(d.y) !== activeFloor) continue;
      ctx.fillStyle = d.locked ? '#ff2a2a' : d.open ? '#38d964' : '#f0b429';
      ctx.fillRect(toX(d.x) - 3.5, toY(d.z) - 3.5, 7, 7);
    }

    // Pickups on this floor (inside visited sectors)
    for (const p of pickups) {
      if (p.collected || getFloorLevel(p.y || 0) !== activeFloor) continue;
      if (!isVisited(getSectorAt(p.x, p.z, p.y || 0))) continue;
      ctx.fillStyle = p.type === 'medkit' ? '#ff595e' : p.type === 'armor' ? '#38bdf8' : p.type === 'weapon' ? '#f0b429' : p.type === 'ammo' ? '#6ee060' : '#f4d35e';
      ctx.fillRect(toX(p.x) - 3, toY(p.z) - 3, 6, 6);
    }

    // Objective target pulse if on this floor
    if (objectiveTarget && getFloorLevel(objectiveTarget.y || 0) === activeFloor) {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4);
      ctx.strokeStyle = `rgba(124, 196, 250, ${0.5 + pulse * 0.5})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(toX(objectiveTarget.x), toY(objectiveTarget.z), 7 + pulse * 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Player indicator (solid arrow if on viewed floor, dashed ring if on another floor)
    const px = toX(playerPos.x);
    const py = toY(playerPos.z);
    if (playerFloor === activeFloor) {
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
    } else {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(232,245,255,0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function checkSteamHazard(pos, timeSec) {
    if (!pos || pos.y >= 2.2) return null;
    for (let i = 0; i < steamVents.length; i++) {
      const v = steamVents[i];
      const cycle = (timeSec + v.phase) % v.period;
      if (cycle >= v.activeDur) continue;
      const dx = pos.x - v.x;
      const dz = pos.z - v.z;
      const along = dx * v.dirX + dz * v.dirZ;
      const perp = Math.abs(dx * -v.dirZ + dz * v.dirX);
      if (along >= 0.2 && along <= v.length && perp <= 0.95) {
        return { active: true, pushX: v.dirX, pushZ: v.dirZ };
      }
    }
    return null;
  }

  return {
    doors,
    interactables,
    getFloorHeight,
    getFloorLevel,
    getEnvironmentalZone,
    checkSteamHazard,
    resolveHorizontalCollision,
    hasLineOfSight,
    setGraphicsQuality,
    setGeneratorVisuals,
    setExtractionBeacon,
    toggleDoor,
    unlockDoor,
    applyDoorStates,
    cloneIndustrialProp,
    resetDoorsAndVisuals,
    update,
    updateHelicopter,
    triggerBossBreach,
    triggerTensionFlicker,
    getMapOptimizationStats,
    getArenaLightingState,
    getLoadedAssetsCount: () => loadedGlbPropsCount,
    drawMinimap,
    drawRadar,
    drawFullMap,
  };
}
