import * as THREE from 'three';
import { AudioEngine } from './audio.js?v=5';
import { SECTORS, getSectorAt, isIndoorsAt, createShipMap } from './map.js?v=5';
import { createCharacterTexturePack } from './textures.js?v=5';
import {
  ITEM_DEFS,
  FUSE_SEQUENCE,
  createWorldItemSpecs,
  WORLD_OBJECT_SPECS,
} from './puzzles.js?v=5';
import { createEnemyManager } from './enemies.js?v=5';
import {
  createUI,
  loadGraphicsSettings,
  saveGraphicsSettings,
  loadControlSettings,
  saveControlSettings,
  formatKeyCode,
  loadRecords,
  updateRecords,
  resetRecords,
  DIFFICULTY_PRESETS,
  loadDifficulty,
  saveDifficulty,
} from './ui.js?v=5';

console.log('[COLD CARGO] v13.0 — 132x224m');

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const MAX_AMMO = 12;
const INITIAL_RESERVE_AMMO = 24;
const RELOAD_TIME = 1.1;

// Fase 8: arsenal. `mag` = tamanho do carregador; faca não usa munição.
const WEAPON_ORDER = ['knife', 'pistol', 'shotgun', 'smg'];
const WEAPONS = {
  knife: { id: 'knife', slot: 1, name: 'FACA', melee: true, range: 2.2, cooldown: 0.5, dmgMult: 0.4, muzzleZ: -0.34 },
  pistol: {
    id: 'pistol', slot: 2, name: 'PISTOLA', mag: MAX_AMMO, reload: RELOAD_TIME, cooldown: 0.22, dmgMult: 1,
    pellets: 1, spread: 0, range: 70, recoil: 0.036, recoilMax: 0.14, auto: false, flash: 0.055, flashLight: 10,
    muzzleZ: -0.34, startReload: 0,
  },
  shotgun: {
    id: 'shotgun', slot: 3, name: 'SHOTGUN', mag: 6, reload: 1.8, cooldown: 0.95, dmgMult: 0.6,
    pellets: 8, spread: 0.075, range: 14, recoil: 0.1, recoilMax: 0.16, auto: false, flash: 0.09, flashLight: 16,
    muzzleZ: -0.68, startReserve: 12,
  },
  smg: {
    id: 'smg', slot: 4, name: 'SMG', mag: 30, reload: 1.6, cooldown: 0.075, dmgMult: 0.4,
    pellets: 1, spread: 0.014, range: 55, recoil: 0.045, recoilMax: 0.24, auto: true, flash: 0.04, flashLight: 8,
    muzzleZ: -0.52, startReserve: 60,
  },
};
const PLAYER_MAX_HP = 100;
const PLAYER_MAX_ARMOR = 100;
const PLAYER_INITIAL_ARMOR = 25;
const PLAYER_MAX_STAMINA = 100;
const STAMINA_DRAIN_PER_SEC = 28;
const STAMINA_REGEN_IDLE = 24;
const STAMINA_REGEN_WALK = 14;
const STAMINA_EXHAUST_RECOVER = 22;
const PLAYER_RADIUS = 0.42;
const WALK_SPEED = 4.6;
const SPRINT_SPEED = 7.4;
const CAM_COLLISION_MARGIN = 0.4;
const CAM_HIDE_PLAYER_DIST = 0.75;
const INTERACT_DIST = 2.55;
const SHIP_ROLL_DEG_MAX = 1.05;
const SHIP_PITCH_DEG_MAX = 0.52;

// ---------------------------------------------------------------------------
// Core Modules
// ---------------------------------------------------------------------------
const audio = new AudioEngine();
const graphicsSettings = loadGraphicsSettings();
const controlSettings = loadControlSettings();
let records = loadRecords();
let difficulty = loadDifficulty();
let difficultyPreset = DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.normal;
let hitstopTimer = 0;
let shakeTimer = 0;
let shakeDuration = 0.16;
let shakeStrength = 0;

function triggerShake(strength = 0.055, duration = 0.16) {
  if (duration > shakeTimer || strength >= shakeStrength) {
    shakeStrength = strength;
    shakeDuration = duration;
    shakeTimer = duration;
  }
}
let lastObjectiveTarget = null;
const qaMode = new URLSearchParams(window.location.search).get('qa') === '1';
let godMode = false;

const SECTOR_TELEPORT_COORDS = {
  A: { x: 0, z: 48 },
  B: { x: 0, z: -64 },
  C: { x: 38, z: -68 },
  D: { x: -42, z: -68 },
  E: { x: 0, z: -108 },
};

// ---------------------------------------------------------------------------
// Renderer, Scene, Camera
// ---------------------------------------------------------------------------
const container = document.getElementById('game-container');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x03060c);
const fog = new THREE.FogExp2(0x050b14, 0.01);
scene.fog = fog;

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  750
);
scene.add(camera);

// Flashlight offset ~0.55m forward from camera/shoulder so it NEVER blows out the player's nape
const flashlight = new THREE.SpotLight(0xfff1d6, 36, 48, Math.PI / 5.4, 0.48, 1.35);
flashlight.position.set(0.28, -0.06, -0.58);
flashlight.target.position.set(0.08, -0.08, -14);
camera.add(flashlight);
camera.add(flashlight.target);

function applyGraphicsSettings() {
  const q = graphicsSettings.quality;
  if (q === 'low') {
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = false;
    flashlight.castShadow = false;
    fog.density = 0.02;
  } else if (q === 'high') {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    flashlight.castShadow = true;
    fog.density = 0.024;
  } else {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    flashlight.castShadow = false;
    fog.density = 0.023;
  }
  shipMap?.setGraphicsQuality(q);
}

// ---------------------------------------------------------------------------
// World Map, Shootables & Camera Obstacles
// ---------------------------------------------------------------------------
const shootables = [];
const cameraObstacles = [];
const shipMap = createShipMap({ THREE, scene, shootables, cameraObstacles });
applyGraphicsSettings();

// ---------------------------------------------------------------------------
// Third-Person Player (Articulated Greybox)
// ---------------------------------------------------------------------------
const playerGroup = new THREE.Group();
playerGroup.position.set(0, 0, 48);
scene.add(playerGroup);

const playerBodyMeshes = [];
function addPlayerMesh(parent, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  playerBodyMeshes.push(m);
  return m;
}

const charTex = createCharacterTexturePack(THREE);
const jacketMat = new THREE.MeshStandardMaterial({
  color: 0x3b5369,
  map: charTex.fabric.map,
  bumpMap: charTex.fabric.bumpMap,
  bumpScale: 0.025,
  roughnessMap: charTex.fabric.roughnessMap,
  roughness: 0.9,
  metalness: 0.05,
});
const pantsMat = new THREE.MeshStandardMaterial({
  color: 0x26303b,
  map: charTex.fabric.map,
  bumpMap: charTex.fabric.bumpMap,
  bumpScale: 0.02,
  roughnessMap: charTex.fabric.roughnessMap,
  roughness: 0.92,
  metalness: 0.04,
});
const playerArmorMat = new THREE.MeshStandardMaterial({
  color: 0x8ea0b2,
  map: charTex.kevlarArmor.map,
  bumpMap: charTex.kevlarArmor.bumpMap,
  bumpScale: 0.03,
  roughnessMap: charTex.kevlarArmor.roughnessMap,
  roughness: 0.62,
  metalness: 0.45,
});
const helmetMat = new THREE.MeshStandardMaterial({
  color: 0x3b4856,
  map: charTex.helmet.map,
  bumpMap: charTex.helmet.bumpMap,
  bumpScale: 0.025,
  roughnessMap: charTex.helmet.roughnessMap,
  roughness: 0.52,
  metalness: 0.35,
});
const visorMat = new THREE.MeshStandardMaterial({
  color: 0x0c1622,
  roughness: 0.14,
  metalness: 0.85,
  emissive: 0x0a2538,
  emissiveIntensity: 0.35,
});
const bootMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: charTex.boots.map,
  bumpMap: charTex.boots.bumpMap,
  bumpScale: 0.025,
  roughnessMap: charTex.boots.roughnessMap,
  roughness: 0.78,
  metalness: 0.18,
});
const skinMat = new THREE.MeshStandardMaterial({ color: 0xd0a98d, roughness: 0.7 });
const gunMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.35, metalness: 0.75 });

addPlayerMesh(playerGroup, new THREE.BoxGeometry(0.54, 0.74, 0.32), jacketMat, 0, 1.15, 0);
addPlayerMesh(playerGroup, new THREE.BoxGeometry(0.48, 0.44, 0.36), playerArmorMat, 0, 1.24, 0);
addPlayerMesh(playerGroup, new THREE.BoxGeometry(0.32, 0.34, 0.32), skinMat, 0, 1.72, 0);
addPlayerMesh(playerGroup, new THREE.BoxGeometry(0.35, 0.14, 0.36), helmetMat, 0, 1.88, -0.02);
addPlayerMesh(playerGroup, new THREE.BoxGeometry(0.28, 0.09, 0.05), visorMat, 0, 1.76, -0.17);

const leftLegPivot = new THREE.Group();
leftLegPivot.position.set(-0.15, 0.78, 0);
playerGroup.add(leftLegPivot);
addPlayerMesh(leftLegPivot, new THREE.BoxGeometry(0.19, 0.78, 0.2), pantsMat, 0, -0.39, 0);
addPlayerMesh(leftLegPivot, new THREE.BoxGeometry(0.2, 0.16, 0.24), bootMat, 0, -0.7, -0.02);

const rightLegPivot = new THREE.Group();
rightLegPivot.position.set(0.15, 0.78, 0);
playerGroup.add(rightLegPivot);
addPlayerMesh(rightLegPivot, new THREE.BoxGeometry(0.19, 0.78, 0.2), pantsMat, 0, -0.39, 0);
addPlayerMesh(rightLegPivot, new THREE.BoxGeometry(0.2, 0.16, 0.24), bootMat, 0, -0.7, -0.02);

const leftArmPivot = new THREE.Group();
leftArmPivot.position.set(-0.37, 1.44, 0);
playerGroup.add(leftArmPivot);
addPlayerMesh(leftArmPivot, new THREE.BoxGeometry(0.16, 0.62, 0.16), jacketMat, 0, -0.26, 0);
addPlayerMesh(leftArmPivot, new THREE.BoxGeometry(0.15, 0.12, 0.16), bootMat, 0, -0.54, 0);

const rightArmPivot = new THREE.Group();
rightArmPivot.position.set(0.37, 1.44, 0);
playerGroup.add(rightArmPivot);
addPlayerMesh(rightArmPivot, new THREE.BoxGeometry(0.16, 0.62, 0.16), jacketMat, 0, -0.26, 0);
addPlayerMesh(rightArmPivot, new THREE.BoxGeometry(0.15, 0.12, 0.16), bootMat, 0, -0.54, 0);

// Weapon aligned so that when rightArmPivot rotates +PI/2 forward, gun barrel points straight along -Z
const weaponGroup = new THREE.Group();
weaponGroup.position.set(0, -0.56, 0.02);
weaponGroup.rotation.x = -Math.PI / 2;
rightArmPivot.add(weaponGroup);
const bladeMat = new THREE.MeshStandardMaterial({ color: 0xdce3ea, roughness: 0.18, metalness: 0.95 });
const steelBrightMat = new THREE.MeshStandardMaterial({ color: 0x7a8796, roughness: 0.28, metalness: 0.88 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x5b3a21, roughness: 0.78 });
const gripMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.85, metalness: 0.15 });
const sightDotMat = new THREE.MeshBasicMaterial({ color: 0x38d964 });
const weaponModels = {};
for (const id of ['knife', 'pistol', 'shotgun', 'smg']) {
  weaponModels[id] = new THREE.Group();
  weaponModels[id].visible = id === 'pistol';
  weaponGroup.add(weaponModels[id]);
}
// Pistola: slide polido, corpo fosco, cano, empunhadura, guarda-mato e mira
addPlayerMesh(weaponModels.pistol, new THREE.BoxGeometry(0.08, 0.07, 0.34), steelBrightMat, 0, 0.025, -0.14);
addPlayerMesh(weaponModels.pistol, new THREE.BoxGeometry(0.076, 0.05, 0.3), gunMat, 0, -0.02, -0.12);
addPlayerMesh(weaponModels.pistol, new THREE.CylinderGeometry(0.018, 0.018, 0.08, 8), gunMat, 0, 0.025, -0.33).rotation.x = Math.PI / 2;
addPlayerMesh(weaponModels.pistol, new THREE.BoxGeometry(0.068, 0.15, 0.085), gripMat, 0, -0.1, -0.01).rotation.x = -0.18;
addPlayerMesh(weaponModels.pistol, new THREE.BoxGeometry(0.022, 0.04, 0.09), gunMat, 0, -0.05, -0.09);
addPlayerMesh(weaponModels.pistol, new THREE.BoxGeometry(0.018, 0.018, 0.02), sightDotMat, 0, 0.068, -0.28);
// Faca: lâmina chanfrada de aço, guarda, cabo de madeira e pomo metálico
addPlayerMesh(weaponModels.knife, new THREE.BoxGeometry(0.02, 0.055, 0.24), bladeMat, 0, 0, -0.2);
addPlayerMesh(weaponModels.knife, new THREE.ConeGeometry(0.032, 0.1, 4), bladeMat, 0, 0, -0.36).rotation.x = -Math.PI / 2;
addPlayerMesh(weaponModels.knife, new THREE.BoxGeometry(0.055, 0.085, 0.022), steelBrightMat, 0, 0, -0.075);
addPlayerMesh(weaponModels.knife, new THREE.BoxGeometry(0.044, 0.058, 0.125), woodMat, 0, 0, 0.0);
addPlayerMesh(weaponModels.knife, new THREE.BoxGeometry(0.048, 0.062, 0.022), steelBrightMat, 0, 0, 0.072);
// Shotgun: receptor, cano + tubo de munição, guarda-mão e coronha de madeira, massa de mira
addPlayerMesh(weaponModels.shotgun, new THREE.CylinderGeometry(0.024, 0.024, 0.72, 8), steelBrightMat, 0, 0.025, -0.34).rotation.x = Math.PI / 2;
addPlayerMesh(weaponModels.shotgun, new THREE.CylinderGeometry(0.02, 0.02, 0.56, 8), gunMat, 0, -0.022, -0.27).rotation.x = Math.PI / 2;
addPlayerMesh(weaponModels.shotgun, new THREE.BoxGeometry(0.082, 0.075, 0.22), woodMat, 0, -0.036, -0.25);
addPlayerMesh(weaponModels.shotgun, new THREE.BoxGeometry(0.082, 0.115, 0.22), gunMat, 0, 0, -0.02);
addPlayerMesh(weaponModels.shotgun, new THREE.BoxGeometry(0.062, 0.11, 0.28), woodMat, 0, -0.035, 0.21).rotation.x = -0.08;
addPlayerMesh(weaponModels.shotgun, new THREE.SphereGeometry(0.015, 6, 6), sightDotMat, 0, 0.056, -0.66);
// SMG: receptor compacto, protetor de cano, carregador longo, coronha dobrável e trilho/mira
addPlayerMesh(weaponModels.smg, new THREE.BoxGeometry(0.082, 0.115, 0.42), gunMat, 0, 0, -0.14);
addPlayerMesh(weaponModels.smg, new THREE.BoxGeometry(0.055, 0.028, 0.26), steelBrightMat, 0, 0.068, -0.14);
addPlayerMesh(weaponModels.smg, new THREE.BoxGeometry(0.018, 0.02, 0.022), sightDotMat, 0, 0.09, -0.24);
addPlayerMesh(weaponModels.smg, new THREE.CylinderGeometry(0.026, 0.026, 0.18, 8), steelBrightMat, 0, 0.012, -0.43).rotation.x = Math.PI / 2;
addPlayerMesh(weaponModels.smg, new THREE.BoxGeometry(0.048, 0.25, 0.068), gripMat, 0, -0.16, -0.11).rotation.x = 0.08;
addPlayerMesh(weaponModels.smg, new THREE.BoxGeometry(0.058, 0.14, 0.072), gripMat, 0, -0.105, 0.045);
addPlayerMesh(weaponModels.smg, new THREE.BoxGeometry(0.03, 0.03, 0.2), steelBrightMat, 0, 0.025, 0.16);

const muzzlePoint = new THREE.Object3D();
muzzlePoint.position.set(0, 0.02, -0.34);
weaponGroup.add(muzzlePoint);

const muzzleFlashMesh = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.11, 0),
  new THREE.MeshBasicMaterial({ color: 0xffd27a })
);
muzzleFlashMesh.visible = false;
muzzlePoint.add(muzzleFlashMesh);

const muzzleFlashLight = new THREE.PointLight(0xffb84d, 0, 7, 2);
muzzlePoint.add(muzzleFlashLight);

// Laser sight & tracer
const laserPositions = new Float32Array(6);
const laserGeo = new THREE.BufferGeometry();
laserGeo.setAttribute('position', new THREE.BufferAttribute(laserPositions, 3));
const laserLine = new THREE.Line(
  laserGeo,
  new THREE.LineBasicMaterial({ color: 0xff2222, transparent: true, opacity: 0.9 })
);
laserLine.frustumCulled = false;
laserLine.visible = false;
scene.add(laserLine);

const laserDot = new THREE.Mesh(
  new THREE.SphereGeometry(0.045, 8, 8),
  new THREE.MeshBasicMaterial({ color: 0xff2a2a })
);
laserDot.visible = false;
scene.add(laserDot);

const tracers = [];
const sparks = [];
const sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });

function spawnTracer(start, end) {
  const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
  const line = new THREE.Line(
    geo,
    new THREE.LineBasicMaterial({ color: 0xffe082, transparent: true, opacity: 0.95 })
  );
  scene.add(line);
  tracers.push({ line, geo, life: 0.07 });
}

function spawnSpark(pos) {
  const m = new THREE.Mesh(sparkGeo, sparkMat);
  m.position.copy(pos);
  scene.add(m);
  sparks.push({ mesh: m, life: 0.14 });
}

// ---------------------------------------------------------------------------
// World Pickups (Items, Notes, Medkits, Ammo)
// ---------------------------------------------------------------------------
const pickups = [];
function buildPickups() {
  for (const p of pickups) {
    scene.remove(p.mesh);
  }
  pickups.length = 0;

  for (const spec of createWorldItemSpecs()) {
    const group = new THREE.Group();
    group.position.set(spec.x, 0, spec.z);

    if (spec.type === 'medkit') {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.24, 0.36),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.38, metalness: 0.15, emissive: 0x2b0b0e, emissiveIntensity: 0.32 })
      );
      box.position.y = 0.14;
      group.add(box);
      const redMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.065), redMat);
      c1.position.y = 0.27;
      group.add(c1);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.04, 0.22), redMat);
      c2.position.y = 0.27;
      group.add(c2);
      // Handle & metal latches
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.05), steelBrightMat);
      handle.position.set(0, 0.16, 0.2);
      group.add(handle);
      for (const lx of [-0.16, 0.16]) {
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), steelBrightMat);
        clasp.position.set(lx, 0.2, 0.185);
        group.add(clasp);
      }
    } else if (spec.type === 'ammo') {
      const baseColor = spec.ammoFor === 'shotgun' ? 0xc93b3f : spec.ammoFor === 'smg' ? 0xd99e1e : 0x45993b;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.2, 0.3),
        new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.48, metalness: 0.45, emissive: baseColor, emissiveIntensity: 0.18 })
      );
      box.position.y = 0.11;
      group.add(box);
      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.05, 0.33),
        new THREE.MeshStandardMaterial({ color: 0x2c343d, roughness: 0.45, metalness: 0.65 })
      );
      lid.position.y = 0.22;
      group.add(lid);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.04, 0.31), new THREE.MeshBasicMaterial({ color: spec.color }));
      stripe.position.y = 0.13;
      group.add(stripe);
    } else if (spec.type === 'weapon') {
      const wMat = new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: 0.32,
        metalness: 0.7,
        emissive: spec.color,
        emissiveIntensity: 0.28,
      });
      const longGun = spec.weaponId === 'shotgun';
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, longGun ? 0.42 : 0.46), gunMat);
      body.position.y = 0.52;
      group.add(body);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, longGun ? 0.62 : 0.28, 8), steelBrightMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.54, longGun ? -0.36 : -0.3);
      group.add(barrel);
      const accent = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.06, longGun ? 0.24 : 0.2), wMat);
      accent.position.set(0, 0.49, longGun ? -0.22 : -0.05);
      group.add(accent);
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.22, 0.08), gripMat);
      mag.position.set(0, 0.39, longGun ? 0.06 : -0.06);
      group.add(mag);
      if (longGun) {
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.3), woodMat);
        stock.position.set(0, 0.48, 0.32);
        group.add(stock);
      }
    } else if (spec.type === 'armor') {
      const vestMat = new THREE.MeshStandardMaterial({
        color: 0x2ca2db,
        roughness: 0.42,
        metalness: 0.4,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.45,
      });
      const plateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.55 });
      const vest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.2), vestMat);
      vest.position.y = 0.42;
      group.add(vest);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.23), plateMat);
      plate.position.y = 0.44;
      group.add(plate);
      const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.22), vestMat);
      strapL.position.set(-0.15, 0.72, 0);
      group.add(strapL);
      const strapR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.22), vestMat);
      strapR.position.set(0.15, 0.72, 0);
      group.add(strapR);
    } else if (spec.itemId?.startsWith('fuse_')) {
      const copperMat = new THREE.MeshStandardMaterial({ color: 0xb87333, roughness: 0.3, metalness: 0.85 });
      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, 0.28, 12),
        new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.color, emissiveIntensity: 0.85, roughness: 0.2 })
      );
      core.position.y = 0.55;
      group.add(core);
      for (const dy of [-0.17, 0.17]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.08, 12), copperMat);
        cap.position.y = 0.55 + dy;
        group.add(cap);
      }
    } else if (spec.itemId === 'maint_card' || spec.itemId === 'bridge_card') {
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.04, 0.26),
        new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.color, emissiveIntensity: 0.5, roughness: 0.28, metalness: 0.55 })
      );
      card.position.y = 0.55;
      group.add(card);
      const chip = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.05, 0.07),
        new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.25, metalness: 0.9 })
      );
      chip.position.set(-0.1, 0.55, 0.02);
      group.add(chip);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.048, 0.045), gripMat);
      stripe.position.set(0, 0.55, -0.08);
      group.add(stripe);
    } else {
      const geo = spec.itemId?.startsWith('note_')
        ? new THREE.BoxGeometry(0.38, 0.04, 0.48)
        : new THREE.BoxGeometry(0.38, 0.05, 0.26);
      const mat = new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 0.45,
        roughness: 0.35,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.y = 0.55;
      group.add(m);
    }

    const glow = new THREE.PointLight(spec.color, 3.2, 4.5, 2);
    glow.position.y = 0.75;
    group.add(glow);

    scene.add(group);
    pickups.push({ ...spec, collected: false, mesh: group });
  }
}

// ---------------------------------------------------------------------------
// Game State
// ---------------------------------------------------------------------------
let started = false;
let paused = false;
let missionComplete = false;
let gameOver = false;
let introActive = false;
let introStep = 0;
let introElapsed = 0;

const INTRO_SHOT_DURATION = 3.5;
const INTRO_SHOTS = [
  {
    caption: '02:14 — Atlântico Sul. O sinal de emergência do M/V Meridian-4 cessou no meio da tempestade.',
    fromPos: [14, 7.5, 22],
    toPos: [8, 5.2, 16],
    fromLook: [0, 2.0, -14],
    toLook: [0, 2.2, -10],
  },
  {
    caption: 'Uma onda arrebentou o bote da equipe de resgate. Você subiu ao convés — sozinho e sem sinal.',
    fromPos: [-10, 4.4, 17],
    toPos: [-4.5, 3.1, 13.5],
    fromLook: [0, 1.0, 15.0],
    toLook: [0, 1.4, 6.0],
  },
  {
    caption: 'Descubra o que aconteceu. Ligue a energia. Saia daqui antes do amanhecer.',
    fromPos: [2.2, 3.4, 8.5],
    toPos: [0.7, 2.1, 13.8],
    fromLook: [0, 2.4, -14],
    toLook: [0, 1.7, 6.0],
  },
];
const INTRO_TOTAL_DURATION = INTRO_SHOTS.length * INTRO_SHOT_DURATION;

// Solitary non-blocking radio intro sequence (stops cleanly if finished or player walks away)
const RADIO_INTRO_LINES = [
  'Rádio: ...alô? Alguém na escuta no M/V Meridian-4?...',
  'Rádio: ...não faça barulho... a energia caiu e a tempestade piorou...',
  'Rádio: ...algo acordou nos alojamentos perto dos tanques criogênicos...',
  'Rádio: ...se estiver vivo, pegue o cartão no porão e religue o gerador...',
  'Rádio: ...corra para a ponte... [chiado]...',
];
let radioIntroActive = false;
let radioIntroIndex = 0;
let radioIntroTimer = 0;
let delayedSpawnCount = 0;
let dodgeTimer = 0;
let dodgeCooldown = 0;
let dodgeDirX = 0;
let dodgeDirZ = -1;
let heliActive = false;
let heliProgress = 0;
let bossDefeatedNotified = false;
const reactedIds = new Set();

function reactOnce(id, text, ms = 3600) {
  if (reactedIds.has(id) || radioIntroActive) return;
  reactedIds.add(id);
  ui.showStorySubtitle(text, ms);
}

function triggerDodge() {
  if (dodgeTimer > 0 || dodgeCooldown > 0 || staminaExhausted || stamina < 24) return;
  stamina = Math.max(0, stamina - 26);
  if (stamina <= 0) staminaExhausted = true;
  dodgeTimer = 0.24;
  dodgeCooldown = 0.9;
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  let dx = 0;
  let dz = 0;
  if (keys[controlSettings.keybinds.forward]) { dx -= sinY; dz -= cosY; }
  if (keys[controlSettings.keybinds.backward]) { dx += sinY; dz += cosY; }
  if (keys[controlSettings.keybinds.right]) { dx += cosY; dz -= sinY; }
  if (keys[controlSettings.keybinds.left]) { dx -= cosY; dz += sinY; }
  const len = Math.hypot(dx, dz);
  if (len > 0.01) {
    dodgeDirX = dx / len;
    dodgeDirZ = dz / len;
  } else {
    dodgeDirX = -sinY;
    dodgeDirZ = -cosY;
  }
  audio.playDodge?.();
}

function startRadioIntro() {
  radioIntroActive = true;
  radioIntroIndex = 0;
  radioIntroTimer = 3.6;
  audio.playRadioSquelch?.(true);
  ui.showStorySubtitle(RADIO_INTRO_LINES[0], 3500);
}

function stopRadioIntro(withSquelch = false) {
  if (!radioIntroActive) return;
  radioIntroActive = false;
  radioIntroIndex = 0;
  radioIntroTimer = 0;
  if (withSquelch) audio.playRadioSquelch?.(false);
  ui.showStorySubtitle('');
}

let playerHP = PLAYER_MAX_HP;
let armor = PLAYER_INITIAL_ARMOR;
let stamina = PLAYER_MAX_STAMINA;
let staminaExhausted = false;
let ammo = MAX_AMMO;
let reserveAmmo = INITIAL_RESERVE_AMMO;
let weapon = 'pistol';
const ownedWeapons = new Set(['knife', 'pistol']);
const weaponAmmo = {
  pistol: { mag: MAX_AMMO, reserve: INITIAL_RESERVE_AMMO },
  shotgun: { mag: 0, reserve: 0 },
  smg: { mag: 0, reserve: 0 },
};
let reloadTotal = RELOAD_TIME;
let leftHeld = false;
let knifeSwingTimer = 0;
let isAiming = false;
let isReloading = false;
let reloadTimer = 0;
let reloadProgress = 0;
let fireCooldown = 0;
let muzzleFlashTimer = 0;
let damageFlashTimer = 0;
let flashlightOn = true;
let cameraColliding = false;
let playerMeshHidden = false;
let currentSector = 'A';
let isIndoors = false;
let rainActive = true;
let lastHitType = null;
let bodyHits = 0;
let headHits = 0;

let yaw = 0;
let pitch = 0.06;
let recoilPitch = 0;
let walkCycle = 0;
let footstepTimer = 0;
let shipTime = 0;
let shipRollDeg = 0;
let currentFov = 60;
let pointerLocked = false;
let lastMuzzleWorldDir = { x: 0, y: 0, z: -1 };
let lastLaserEnd = null;

// Progression & Puzzles
const inventory = new Set();
const visitedSectors = new Set(['A']);
let safeUnlocked = false;
let fusesInstalled = false;
let generatorActive = false;
let bridgeUnlocked = false;
let extractionReady = false;
let activeInteract = null;

// Stats
const stats = {
  timeSec: 0,
  shots: 0,
  hits: 0,
  headshots: 0,
  kills: 0,
  itemsFound: 0,
};

// Enemies
const enemyManager = createEnemyManager({
  THREE,
  scene,
  shootables,
  resolveHorizontalCollision: shipMap.resolveHorizontalCollision,
  onPlayerDamage: (dmg) => {
    if (gameOver || missionComplete || paused || introActive || ui.isMapOpen() || !started || godMode || dodgeTimer > 0) return;
    let remaining = dmg;
    if (armor > 0) {
      const armorAbsorb = Math.min(armor, Math.round(dmg * 0.6));
      armor = Math.max(0, armor - armorAbsorb);
      remaining = Math.max(0, dmg - armorAbsorb);
    }
    playerHP = Math.max(0, playerHP - remaining);
    damageFlashTimer = 0.35;
    // Screen shake proportional to impact (lighter when armor absorbs part of it)
    const absorbedRatio = dmg > 0 ? (dmg - remaining) / dmg : 0;
    const shakeScale = 1 - absorbedRatio * 0.45;
    triggerShake(Math.min(0.14, 0.045 + remaining * 0.004) * shakeScale, 0.22);
    audio.playPlayerDamage();
    if (playerHP <= 0) {
      gameOver = true;
      isAiming = false;
      exitPointerLockSafe();
      ui.showGameOver(true);
    }
  },
  onParasiteAlert: () => audio.playParasiteScreech(),
  onEnemySound: (kind, type, dist, pan) => audio.playEnemySound(kind, type, dist, pan),
});
enemyManager.setDifficulty(difficultyPreset);

// UI
const ui = createUI({
  controls: controlSettings,
  difficulty,
  onStart: () => {
    audio.ensure();
    enemyManager.setDifficulty(difficultyPreset);
    started = true;
    paused = false;
    ui.showStartMenu(false);
    ui.showPauseMenu(false);
    startIntro();
  },
  onSkipIntro: () => finishIntro(),
  onResume: () => {
    paused = false;
    ui.showPauseMenu(false);
    requestPointerLockSafe();
  },
  onRestart: () => {
    resetGame();
    started = true;
    paused = false;
    ui.showStartMenu(false);
    ui.showPauseMenu(false);
    requestPointerLockSafe();
  },
  onReturnToMenu: () => {
    resetGame();
    started = false;
    paused = false;
    exitPointerLockSafe();
    ui.showPauseMenu(false);
    ui.showStartMenu(true);
  },
  onAudioChange: (nextAudio) => {
    audio.setSettings(nextAudio);
    audio.ensure();
  },
  onGraphicsChange: (nextGfx) => {
    graphicsSettings.quality = nextGfx.quality;
    graphicsSettings.shipBob = nextGfx.shipBob;
    saveGraphicsSettings(graphicsSettings);
    applyGraphicsSettings();
  },
  onControlsChange: (nextControls) => {
    controlSettings.keybinds = { ...nextControls.keybinds };
    controlSettings.sensitivity = nextControls.sensitivity;
    controlSettings.invertX = Boolean(nextControls.invertX);
    controlSettings.invertY = Boolean(nextControls.invertY);
    saveControlSettings(controlSettings);
    if (started) renderHUD();
  },
  onDifficultyChange: (nextDiff) => {
    if (!DIFFICULTY_PRESETS[nextDiff]) return;
    difficulty = nextDiff;
    difficultyPreset = DIFFICULTY_PRESETS[nextDiff];
    saveDifficulty(nextDiff);
    enemyManager.setDifficulty(difficultyPreset);
  },
  onResetRecords: () => {
    records = resetRecords();
    ui.updateStartRecord?.(records);
  },
  onSafeUnlocked: () => {
    safeUnlocked = true;
    inventory.add('bridge_card');
    stats.itemsFound += 1;
    addReserve('pistol', 12);
    shipMap.interactables.safe.ledMat.color.setHex(0x38d964);
    audio.playDoor(true);
    ui.showFeedback('CARTÃO DA PONTE +12 MUNIÇÃO!', 'pickup', 1800);
  },
  onWrongCode: () => {
    audio.playDoor(false);
  },
  onFuseStep: () => {
    audio.playReloadClick(true);
  },
  onFuseComplete: () => {
    fusesInstalled = true;
    shipMap.interactables.fusePanel.ledMat.color.setHex(0xf0b429);
    audio.playDoor(true);
    ui.showFeedback('FUSÍVEIS ENCAIXADOS! ATIVE O GERADOR.', 'info', 2000);
  },
});

ui.syncSettingsUI(audio.getSettings(), graphicsSettings);

function startIntro() {
  introActive = true;
  introStep = 1;
  introElapsed = 0;
  isAiming = false;
  exitPointerLockSafe();
  ui.showIntro(INTRO_SHOTS[0].caption);
  ui.setIntroFade(0.85);
  ui.showStorySubtitle('');
  audio.playRadioStatic(0.75);
}

function finishIntro() {
  if (!introActive) return;
  introActive = false;
  introStep = 0;
  introElapsed = 0;
  ui.hideIntro();
  requestPointerLockSafe();
  startRadioIntro();
}

function exitPointerLockSafe() {
  try {
    if (document.pointerLockElement) document.exitPointerLock();
  } catch {
    // Ignore
  }
}

function requestPointerLockSafe() {
  try {
    if (document.visibilityState !== 'visible' || !document.hasFocus() || !renderer.domElement.isConnected) return;
    if (document.pointerLockElement === renderer.domElement) return;
    const result = renderer.domElement.requestPointerLock?.();
    if (result && typeof result.catch === 'function') result.catch(() => {});
  } catch {
    // Ignore
  }
}

function getObjectiveText() {
  const interactKey = formatKeyCode(controlSettings.keybinds.interact);
  if (extractionReady) return `Retorne à Balsa na Popa (Setor A) e pressione [${interactKey}] EXTRAIR.`;
  if (bridgeUnlocked) return 'Vá à Ponte de Comando (Setor E) e acione o Rádio de Socorro.';
  if (generatorActive && !inventory.has('bridge_card')) return 'Descubra o código (Notas 1 e 2) e abra o Cofre no Setor B.';
  if (generatorActive) return 'Energia ativa! Use o Cartão da Ponte no Setor B (Norte).';
  if (fusesInstalled) return 'Ative o Gerador Principal na Sala de Máquinas (Setor C).';
  if (!inventory.has('maint_card')) return 'Explore o Porão (Oeste) e pegue o Cartão de Manutenção.';
  const fusesOwned = FUSE_SEQUENCE.filter((id) => inventory.has(id)).length;
  if (fusesOwned < 3) return `Encontre os fusíveis (${fusesOwned}/3) e vá à Sala de Máquinas (Setor C).`;
  return 'Leve os 3 fusíveis ao Painel da Sala de Máquinas (Setor C).';
}

function getObjectiveTarget() {
  if (extractionReady) return { x: WORLD_OBJECT_SPECS.raft.x, z: WORLD_OBJECT_SPECS.raft.z };
  if (bridgeUnlocked) return { x: WORLD_OBJECT_SPECS.radio.x, z: WORLD_OBJECT_SPECS.radio.z };
  if (generatorActive && !inventory.has('bridge_card')) {
    return { x: WORLD_OBJECT_SPECS.safe.x, z: WORLD_OBJECT_SPECS.safe.z };
  }
  if (generatorActive) return { x: shipMap.doors.door_bridge.x, z: shipMap.doors.door_bridge.z };
  if (fusesInstalled) return { x: WORLD_OBJECT_SPECS.generator.x, z: WORLD_OBJECT_SPECS.generator.z };
  if (!inventory.has('maint_card')) {
    const mc = pickups.find((p) => !p.collected && p.itemId === 'maint_card');
    if (mc) return { x: mc.x, z: mc.z };
  }
  const missingFuse = pickups.find((p) => !p.collected && p.itemId?.startsWith('fuse_'));
  if (missingFuse) return { x: missingFuse.x, z: missingFuse.z };
  return { x: WORLD_OBJECT_SPECS.fusePanel.x, z: WORLD_OBJECT_SPECS.fusePanel.z };
}

function resetGame() {
  playerGroup.position.set(0, 0, 48);
  playerGroup.rotation.set(0, 0, 0);
  yaw = 0;
  pitch = 0.06;
  recoilPitch = 0;
  playerHP = PLAYER_MAX_HP;
  armor = PLAYER_INITIAL_ARMOR;
  stamina = PLAYER_MAX_STAMINA;
  staminaExhausted = false;
  ammo = MAX_AMMO;
  reserveAmmo = INITIAL_RESERVE_AMMO;
  resetWeapons();
  isAiming = false;
  isReloading = false;
  reloadTimer = 0;
  reloadProgress = 0;
  fireCooldown = 0;
  damageFlashTimer = 0;
  hitstopTimer = 0;
  shakeTimer = 0;
  shakeStrength = 0;
  shakeDuration = 0.16;
  muzzleFlashTimer = 0;
  muzzleFlashMesh.visible = false;
  muzzleFlashMesh.scale.setScalar(1);
  muzzleFlashLight.intensity = 0;
  for (let i = tracers.length - 1; i >= 0; i--) {
    scene.remove(tracers[i].line);
    tracers[i].geo.dispose();
  }
  tracers.length = 0;
  for (let i = sparks.length - 1; i >= 0; i--) {
    scene.remove(sparks[i].mesh);
  }
  sparks.length = 0;
  introActive = false;
  introStep = 0;
  introElapsed = 0;
  gameOver = false;
  missionComplete = false;
  flashlightOn = true;
  flashlight.visible = true;
  bodyHits = 0;
  headHits = 0;
  lastHitType = null;
  lastLaserEnd = null;
  currentSector = 'A';
  visitedSectors.clear();
  visitedSectors.add('A');

  inventory.clear();
  safeUnlocked = false;
  fusesInstalled = false;
  generatorActive = false;
  bridgeUnlocked = false;
  extractionReady = false;

  stats.timeSec = 0;
  stats.shots = 0;
  stats.hits = 0;
  stats.headshots = 0;
  stats.kills = 0;
  stats.itemsFound = 0;

  shipMap.resetDoorsAndVisuals();
  shipMap.interactables.safe.ledMat.color.setHex(0xff9f1c);
  buildPickups();
  enemyManager.setDifficulty(difficultyPreset);
  enemyManager.reset();
  ui.closeModals();
  ui.hideIntro();
  stopRadioIntro(false);
  delayedSpawnCount = 0;
  dodgeTimer = 0;
  dodgeCooldown = 0;
  heliActive = false;
  heliProgress = 0;
  bossDefeatedNotified = false;
  reactedIds.clear();
  ui.updateBossHUD?.(null);
  shipMap.updateHelicopter?.(0, false, 0, 0);
  ui.showStorySubtitle('');
  ui.showGameOver(false);
  ui.showMissionComplete(false);
  ui.setDamageVignette(0);
  audio.stopTension?.();
  ui.updateStartRecord?.(records);
}

buildPickups();

// ---------------------------------------------------------------------------
// Input Handling
// ---------------------------------------------------------------------------
const keys = {};

function togglePause() {
  if (!started || gameOver || missionComplete || introActive) return;
  if (ui.isNoteReaderOpen()) {
    ui.closeNoteReader();
    return;
  }
  if (ui.isMapOpen()) {
    ui.closeMap();
    requestPointerLockSafe();
    return;
  }
  if (ui.isInventoryOpen() || ui.isKeypadOpen() || ui.isFuseOpen()) {
    ui.closeModals();
    return;
  }
  paused = !paused;
  if (paused) {
    isAiming = false;
    exitPointerLockSafe();
    ui.showPauseMenu(true, 'main', false);
  } else {
    ui.showPauseMenu(false);
    requestPointerLockSafe();
  }
}

window.addEventListener('keydown', (e) => {
  if (introActive) {
    if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
      e.preventDefault();
      finishIntro();
    }
    return;
  }

  if (ui.isListeningForKey()) {
    e.preventDefault();
    ui.handleRebindKey(e.code);
    return;
  }

  keys[e.code] = true;
  const kb = controlSettings.keybinds;

  if (e.code === 'Escape' || e.code === kb.pause) {
    if (ui.isPauseOpen() && !started) {
      ui.showPauseMenu(false);
      return;
    }
    e.preventDefault();
    togglePause();
    return;
  }

  if (ui.isKeypadOpen()) {
    if (/^Digit[0-9]$/.test(e.code)) ui.handleKeypadDigit(e.code.slice(5));
    else if (e.code === 'Enter') ui.handleKeypadDigit('OK');
    else if (e.code === 'Backspace') ui.handleKeypadDigit('C');
    return;
  }

  if (e.code === kb.inventory || e.code === 'Tab') {
    if (!started || gameOver || missionComplete || paused) return;
    e.preventDefault();
    if (ui.isInventoryOpen()) {
      ui.closeInventory();
      requestPointerLockSafe();
    } else {
      ui.closeMap();
      isAiming = false;
      exitPointerLockSafe();
      ui.openInventory(inventory);
    }
    return;
  }

  if (e.code === kb.map) {
    if (!started || gameOver || missionComplete || paused) return;
    e.preventDefault();
    if (ui.isMapOpen()) {
      ui.closeMap();
      requestPointerLockSafe();
    } else {
      ui.closeModals();
      isAiming = false;
      exitPointerLockSafe();
      ui.openMap(getObjectiveText());
      shipMap.drawFullMap(
        ui.el.fullMap,
        playerGroup.position,
        yaw,
        pickups,
        currentSector,
        extractionReady,
        shipTime,
        visitedSectors,
        computeSectorStatus(),
        lastObjectiveTarget
      );
    }
    return;
  }

  const weaponSlotKeys = { Digit1: 'knife', Digit2: 'pistol', Digit3: 'shotgun', Digit4: 'smg' };
  if (weaponSlotKeys[e.code]) {
    if (started && !paused && !gameOver && !missionComplete && !ui.isModalOpen()) {
      setWeapon(weaponSlotKeys[e.code]);
    }
    return;
  }

  if (e.code === kb.reload) {
    if (gameOver || missionComplete) {
      resetGame();
      requestPointerLockSafe();
      return;
    }
    if (!paused && started && !ui.isModalOpen()) startReload();
    return;
  }

  if (e.code === kb.flashlight && started && !paused && !gameOver && !missionComplete && !ui.isModalOpen()) {
    flashlightOn = !flashlightOn;
    flashlight.visible = flashlightOn;
    audio.playFlashlightClick(flashlightOn);
    return;
  }

  if ((e.code === 'KeyQ' || e.code === 'KeyC') && started && !paused && !gameOver && !missionComplete && !ui.isModalOpen()) {
    triggerDodge();
    return;
  }

  if (e.code === kb.interact && started && !paused && !gameOver && !missionComplete && !ui.isModalOpen()) {
    triggerInteract();
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
});

window.addEventListener('contextmenu', (e) => {
  if (started && !paused && !ui.isModalOpen()) e.preventDefault();
});

renderer.domElement.addEventListener('mousedown', (e) => {
  if (!started || paused || gameOver || missionComplete || introActive || ui.isModalOpen()) return;
  audio.ensure();
  if (e.button === 0 && !pointerLocked && !isAiming) {
    requestPointerLockSafe();
  }
  if (e.button === 2) {
    isAiming = true;
  } else if (e.button === 0) {
    leftHeld = true;
    if (isAiming || WEAPONS[weapon].melee) fireWeapon();
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 2) isAiming = false;
  if (e.button === 0) leftHeld = false;
});
window.addEventListener('blur', () => {
  leftHeld = false;
});

let lastWheelSwitch = 0;
window.addEventListener(
  'wheel',
  (e) => {
    if (!started || paused || gameOver || missionComplete || introActive || ui.isModalOpen()) return;
    const now = performance.now();
    if (now - lastWheelSwitch < 140 || e.deltaY === 0) return;
    lastWheelSwitch = now;
    cycleWeapon(e.deltaY > 0 ? 1 : -1);
  },
  { passive: true }
);

window.addEventListener('mousemove', (e) => {
  if (!started || paused || gameOver || missionComplete || ui.isModalOpen()) return;
  if (pointerLocked || isAiming) {
    const baseSens = isAiming ? 0.0019 : 0.0028;
    const sens = baseSens * controlSettings.sensitivity;
    const invX = controlSettings.invertX ? -1 : 1;
    const invY = controlSettings.invertY ? -1 : 1;
    yaw -= e.movementX * sens * invX;
    pitch = THREE.MathUtils.clamp(pitch + e.movementY * sens * invY, -0.78, 0.72);
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------------------
// Combat & Reload
// ---------------------------------------------------------------------------
function startReload() {
  const w = WEAPONS[weapon];
  if (!w.mag || isReloading || ammo >= w.mag || reserveAmmo <= 0) return;
  isReloading = true;
  reloadTotal = w.reload;
  reloadTimer = w.reload;
  reloadProgress = 0;
  audio.playReloadClick(false);
}

const raycaster = new THREE.Raycaster();
const camRaycaster = new THREE.Raycaster();
const centerNDC = new THREE.Vector2(0, 0);
const tmpAimPoint = new THREE.Vector3();
const tmpMuzzlePos = new THREE.Vector3();
const tmpMuzzleDir = new THREE.Vector3();
const tmpCamPivot = new THREE.Vector3();
const tmpCamDesired = new THREE.Vector3();
const tmpCamRayDir = new THREE.Vector3();
const tmpCamLook = new THREE.Vector3();
const tmpCamRight = new THREE.Vector3();
const tmpSideOffset = new THREE.Vector3();
const tmpMoveDir = new THREE.Vector3();

function getAimTargetPoint(maxDist = 60) {
  raycaster.setFromCamera(centerNDC, camera);
  raycaster.far = maxDist;
  const hits = raycaster.intersectObjects(shootables, false);
  if (hits.length > 0) {
    return { point: hits[0].point.clone(), hit: hits[0] };
  }
  return {
    point: raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, maxDist),
    hit: null,
  };
}

// ---------------------------------------------------------------------------
// Fase 8: Arsenal (Faca / Pistola / Shotgun / SMG)
// ---------------------------------------------------------------------------
function saveActiveAmmo() {
  if (WEAPONS[weapon]?.mag) weaponAmmo[weapon] = { mag: ammo, reserve: reserveAmmo };
}

function loadActiveAmmo() {
  if (WEAPONS[weapon]?.mag) {
    ammo = weaponAmmo[weapon].mag;
    reserveAmmo = weaponAmmo[weapon].reserve;
  } else {
    ammo = 0;
    reserveAmmo = 0;
  }
}

function addReserve(type, n) {
  if (type === weapon && WEAPONS[type]?.mag) reserveAmmo += n;
  else if (weaponAmmo[type]) weaponAmmo[type].reserve += n;
}

function lootAmmoType() {
  return WEAPONS[weapon]?.mag ? weapon : 'pistol';
}

function applyWeaponModel() {
  const w = WEAPONS[weapon];
  for (const [id, model] of Object.entries(weaponModels)) model.visible = id === weapon;
  muzzlePoint.position.z = w.muzzleZ ?? -0.34;
}

function resetWeapons() {
  weapon = 'pistol';
  ownedWeapons.clear();
  ownedWeapons.add('knife');
  ownedWeapons.add('pistol');
  weaponAmmo.pistol = { mag: MAX_AMMO, reserve: INITIAL_RESERVE_AMMO };
  weaponAmmo.shotgun = { mag: 0, reserve: 0 };
  weaponAmmo.smg = { mag: 0, reserve: 0 };
  ammo = MAX_AMMO;
  reserveAmmo = INITIAL_RESERVE_AMMO;
  reloadTotal = RELOAD_TIME;
  leftHeld = false;
  knifeSwingTimer = 0;
  applyWeaponModel();
}

function setWeapon(id, announce = true) {
  if (!WEAPONS[id]) return false;
  if (!ownedWeapons.has(id)) {
    if (announce) ui.showFeedback('ARMA NÃO ENCONTRADA', 'info', 900);
    return false;
  }
  if (id === weapon) return true;
  saveActiveAmmo();
  weapon = id;
  loadActiveAmmo();
  isReloading = false;
  reloadTimer = 0;
  reloadProgress = 0;
  fireCooldown = Math.max(fireCooldown, 0.2);
  applyWeaponModel();
  audio.playReloadClick(true);
  if (announce) ui.showFeedback(WEAPONS[id].name, 'info', 700);
  return true;
}

function cycleWeapon(dir) {
  const order = WEAPON_ORDER.filter((id) => ownedWeapons.has(id));
  if (order.length < 2) return;
  const idx = Math.max(0, order.indexOf(weapon));
  setWeapon(order[(idx + dir + order.length) % order.length]);
}

const tmpMeleeDir = new THREE.Vector3();
const tmpMeleeRight = new THREE.Vector3();
const tmpMeleeOrigin = new THREE.Vector3();

function meleeAttack(w) {
  fireCooldown = w.cooldown;
  knifeSwingTimer = 0.25;

  camera.getWorldDirection(tmpMeleeDir);
  tmpMeleeDir.y = 0;
  if (tmpMeleeDir.lengthSq() < 0.0001) tmpMeleeDir.set(0, 0, -1);
  tmpMeleeDir.normalize();
  tmpMeleeRight.set(-tmpMeleeDir.z, 0, tmpMeleeDir.x);

  let best = null;
  for (const h of [0.3, 0.9, 1.5]) {
    for (const s of [-0.35, 0, 0.35]) {
      tmpMeleeOrigin.set(
        playerGroup.position.x + tmpMeleeRight.x * s,
        h,
        playerGroup.position.z + tmpMeleeRight.z * s
      );
      raycaster.set(tmpMeleeOrigin, tmpMeleeDir);
      raycaster.far = w.range;
      const hits = raycaster.intersectObjects(shootables, false);
      if (hits.length > 0 && hits[0].object?.userData?.enemyId != null) {
        if (!best || hits[0].distance < best.distance) best = hits[0];
      }
    }
  }

  const enemy = best ? enemyManager.getById(best.object.userData.enemyId) : null;
  const res = enemy
    ? enemyManager.applyHit(enemy, 'body', playerGroup.position, w.dmgMult, { finisher: true, noHeadKill: true, knockback: 0.34, flinch: true })
    : null;

  if (res?.valid) {
    stats.hits += 1;
    bodyHits += 1;
    lastHitType = 'body';
    ui.showHitmarker(res.killed ? 'kill' : 'body');
    audio.playKnifeSlash(true);
    if (res.killed) {
      stats.kills += 1;
      hitstopTimer = 0.07;
      triggerShake(0.085, 0.18);
      audio.playHeadCrush();
      ui.showFeedback('FINALIZADO!', 'finish');
    } else {
      ui.showFeedback('CORTE', 'body');
    }
  } else {
    audio.playKnifeSlash(false);
  }
}

function fireWeapon() {
  const w = WEAPONS[weapon];
  if (isReloading || fireCooldown > 0) return;
  if (w.melee) {
    meleeAttack(w);
    return;
  }
  if (ammo <= 0) {
    if (reserveAmmo > 0) {
      startReload();
    } else {
      fireCooldown = 0.3;
      audio.playDryFire();
      ui.showFeedback('SEM MUNIÇÃO', 'info', 600);
    }
    return;
  }

  ammo -= 1;
  stats.shots += 1;
  fireCooldown = w.cooldown;
  recoilPitch = Math.min(w.recoilMax, recoilPitch + w.recoil);
  muzzleFlashTimer = w.flash;
  muzzleFlashMesh.visible = true;
  muzzleFlashMesh.scale.setScalar(weapon === 'shotgun' ? 1.65 : weapon === 'smg' ? 0.8 : 1.0);
  muzzleFlashLight.intensity = w.flashLight;
  if (weapon === 'shotgun') triggerShake(0.055, 0.14);

  audio.playWeaponShot(weapon, isIndoors);
  enemyManager.alertByGunshot(playerGroup.position);

  camera.updateMatrixWorld();
  const aim = getAimTargetPoint(70);
  muzzlePoint.getWorldPosition(tmpMuzzlePos);
  const baseDir = aim.point.clone().sub(tmpMuzzlePos).normalize();
  const distToAim = tmpMuzzlePos.distanceTo(aim.point);
  const multi = w.pellets > 1;

  let anyHit = false;
  let headHit = false;
  let kills = 0;

  for (let i = 0; i < w.pellets; i++) {
    const dir = baseDir.clone();
    if (w.spread > 0) {
      dir.x += (Math.random() - 0.5) * 2 * w.spread;
      dir.y += (Math.random() - 0.5) * 2 * w.spread;
      dir.z += (Math.random() - 0.5) * 2 * w.spread;
      dir.normalize();
    }
    raycaster.set(tmpMuzzlePos, dir);
    raycaster.far = multi ? w.range : distToAim + 0.5;
    const hits = raycaster.intersectObjects(shootables, false);
    const firstHit = hits.length > 0 ? hits[0] : multi ? null : aim.hit;
    const endPoint = firstHit
      ? firstHit.point.clone()
      : tmpMuzzlePos.clone().addScaledVector(dir, multi ? w.range : distToAim);

    spawnTracer(tmpMuzzlePos.clone(), endPoint.clone());
    if (firstHit || !multi) spawnSpark(endPoint);

    if (firstHit?.object?.userData?.enemyId != null) {
      const enemy = enemyManager.getById(firstHit.object.userData.enemyId);
      const zone = firstHit.object.userData.hitZone || 'body';
      const res = enemyManager.applyHit(enemy, zone, playerGroup.position, w.dmgMult, {
        knockback: weapon === 'shotgun' ? 0.42 : 0.08,
        flinch: weapon === 'shotgun',
      });
      if (res.valid) {
        anyHit = true;
        stats.hits += 1;
        lastHitType = zone;
        if (zone === 'head') {
          headHit = true;
          headHits += 1;
          stats.headshots += 1;
        } else {
          bodyHits += 1;
        }
        if (res.killed) {
          stats.kills += 1;
          kills += 1;
        }
      }
    }
  }

  if (anyHit) {
    const zone = headHit ? 'head' : 'body';
    ui.showHitmarker(headHit ? 'head' : kills > 0 ? 'kill' : 'body');
    audio.playHit(zone);
    if (headHit) ui.showFeedback(kills > 0 ? 'HEADSHOT! ELIMINADO' : 'HEADSHOT!', 'head');
    else ui.showFeedback(kills > 0 ? 'ELIMINADO!' : 'BODY HIT', 'body');
  }

  if (ammo === 0 && reserveAmmo > 0) {
    setTimeout(() => {
      if (!gameOver && !paused && ammo === 0) startReload();
    }, 180);
  }
}

// ---------------------------------------------------------------------------
// Context Interactions
// ---------------------------------------------------------------------------
function computeBestInteraction(enemyInteract) {
  const px = playerGroup.position.x;
  const pz = playerGroup.position.z;
  const ik = formatKeyCode(controlSettings.keybinds.interact);

  if (enemyInteract) {
    return {
      kind: enemyInteract.type,
      enemy: enemyInteract.enemy,
      text: enemyInteract.type === 'finish' ? `[${ik}] FINALIZAR` : `[${ik}] PEGAR MUNIÇÃO`,
      cls: enemyInteract.type === 'finish' ? 'finish' : 'loot',
    };
  }

  for (const p of pickups) {
    if (p.collected) continue;
    if (Math.hypot(px - p.x, pz - p.z) <= 2.15) {
      return {
        kind: 'pickup',
        pickup: p,
        text: `[${ik}] ${p.label}`,
        cls: p.type === 'medkit' || p.type === 'ammo' || p.type === 'weapon' ? 'loot' : 'info',
      };
    }
  }

  // Doors
  const doorEngine = shipMap.doors.door_engine;
  if (doorEngine?.locked && Math.hypot(px - doorEngine.x, pz - doorEngine.z) <= 2.9) {
    return {
      kind: 'door_engine',
      text: inventory.has('maint_card') ? `[${ik}] DESTRANCAR SALA DE MÁQUINAS` : 'REQUER: CARTÃO DE MANUTENÇÃO',
      cls: inventory.has('maint_card') ? 'info' : 'locked',
    };
  }

  const doorBridge = shipMap.doors.door_bridge;
  if (doorBridge?.locked && Math.hypot(px - doorBridge.x, pz - doorBridge.z) <= 2.9) {
    if (!generatorActive) {
      return { kind: 'door_bridge', text: 'ENERGIA DESLIGADA (SETOR C)', cls: 'locked' };
    }
    return {
      kind: 'door_bridge',
      text: inventory.has('bridge_card') ? `[${ik}] ABRIR PONTE DE COMANDO` : 'REQUER: CARTÃO DA PONTE',
      cls: inventory.has('bridge_card') ? 'info' : 'locked',
    };
  }

  // Safe
  if (!safeUnlocked && Math.hypot(px - WORLD_OBJECT_SPECS.safe.x, pz - WORLD_OBJECT_SPECS.safe.z) <= INTERACT_DIST) {
    return { kind: 'safe', text: `[${ik}] COFRE DA PONTE (SENHA)`, cls: 'info' };
  }

  // Fuse Panel
  if (!fusesInstalled && Math.hypot(px - WORLD_OBJECT_SPECS.fusePanel.x, pz - WORLD_OBJECT_SPECS.fusePanel.z) <= INTERACT_DIST) {
    const owned = FUSE_SEQUENCE.filter((id) => inventory.has(id)).length;
    return {
      kind: 'fuse_panel',
      text: owned < 3 ? `FALTAM ${3 - owned} FUSÍVEL(IS)` : `[${ik}] ABRIR PAINEL DE FUSÍVEIS`,
      cls: owned < 3 ? 'locked' : 'info',
    };
  }

  // Generator
  if (!generatorActive && Math.hypot(px - WORLD_OBJECT_SPECS.generator.x, pz - WORLD_OBJECT_SPECS.generator.z) <= 3.1) {
    return {
      kind: 'generator',
      text: fusesInstalled ? `[${ik}] ATIVAR GERADOR PRINCIPAL` : 'ENCAIXE OS FUSÍVEIS PRIMEIRO',
      cls: fusesInstalled ? 'loot' : 'locked',
    };
  }

  // Bridge Radio
  if (!extractionReady && Math.hypot(px - WORLD_OBJECT_SPECS.radio.x, pz - WORLD_OBJECT_SPECS.radio.z) <= 2.9) {
    if (!generatorActive) {
      return { kind: 'radio', text: 'ENERGIA DESLIGADA (SETOR C)', cls: 'locked' };
    }
    return { kind: 'radio', text: `[${ik}] ACIONAR RÁDIO DE SOCORRO`, cls: 'loot' };
  }

  // Extraction Raft
  if (Math.hypot(px - WORLD_OBJECT_SPECS.raft.x, pz - WORLD_OBJECT_SPECS.raft.z) <= 3.2) {
    return {
      kind: 'raft',
      text: extractionReady ? `[${ik}] EXTRAIR (FINALIZAR MISSÃO)` : 'BALSA BLOQUEADA (ACIONE A PONTE)',
      cls: extractionReady ? 'loot' : 'locked',
    };
  }

  return null;
}

function triggerInteract() {
  if (!activeInteract) return;
  const it = activeInteract;

  if (it.kind === 'finish') {
    enemyManager.killEnemy(it.enemy, true, playerGroup.position);
    stats.kills += 1;
    hitstopTimer = 0.07;
    shakeTimer = 0.16;
    audio.playHeadCrush();
    ui.showFeedback('FINALIZADO!', 'finish');
    return;
  }

  if (it.kind === 'loot') {
    const gain = difficultyPreset.ammoPickup;
    it.enemy.looted = true;
    it.enemy.lootGroup.visible = false;
    addReserve(lootAmmoType(), gain);
    audio.playPickup();
    ui.showFeedback(`+${gain} MUNIÇÃO`, 'pickup');
    return;
  }

  if (it.kind === 'pickup') {
    const p = it.pickup;
    if (p.type === 'medkit') {
      if (playerHP >= PLAYER_MAX_HP) {
        ui.showFeedback('HP JÁ ESTÁ CHEIO', 'info');
        return;
      }
      playerHP = Math.min(PLAYER_MAX_HP, playerHP + 40);
      p.collected = true;
      p.mesh.visible = false;
      stats.itemsFound += 1;
      audio.playPickup();
      ui.showFeedback('+40 HP', 'pickup');
      return;
    }
    if (p.type === 'armor') {
      if (armor >= PLAYER_MAX_ARMOR) {
        ui.showFeedback('COLETE JÁ ESTÁ CHEIO', 'info');
        return;
      }
      const gain = p.amount || 50;
      armor = Math.min(PLAYER_MAX_ARMOR, armor + gain);
      p.collected = true;
      p.mesh.visible = false;
      stats.itemsFound += 1;
      audio.playPickup();
      ui.showFeedback(`+${gain} ARMOR`, 'info');
      return;
    }
    if (p.type === 'weapon') {
      const def = WEAPONS[p.weaponId];
      if (!def || ownedWeapons.has(p.weaponId)) return;
      ownedWeapons.add(p.weaponId);
      weaponAmmo[p.weaponId] = { mag: def.mag, reserve: def.startReserve || 0 };
      p.collected = true;
      p.mesh.visible = false;
      stats.itemsFound += 1;
      audio.playPickup();
      ui.showFeedback(`ARMA OBTIDA: ${def.name}`, 'pickup', 1500);
      setWeapon(p.weaponId, false);
      return;
    }
    if (p.type === 'ammo') {
      const gain = p.ammoFor ? p.amount : difficultyPreset.ammoPickup;
      addReserve(p.ammoFor || 'pistol', gain);
      p.collected = true;
      p.mesh.visible = false;
      stats.itemsFound += 1;
      audio.playPickup();
      ui.showFeedback(`+${gain} MUNIÇÃO`, 'pickup');
      return;
    }
    if (p.type === 'item') {
      inventory.add(p.itemId);
      p.collected = true;
      p.mesh.visible = false;
      stats.itemsFound += 1;
      audio.playPickup();
      const def = ITEM_DEFS[p.itemId];
      ui.showFeedback(`OBTIDO: ${def ? def.name.toUpperCase() : p.label}`, 'pickup', 1500);
      return;
    }
  }

  if (it.kind === 'door_engine') {
    if (inventory.has('maint_card')) {
      shipMap.unlockDoor('door_engine');
      audio.playDoor(true);
      ui.showFeedback('SALA DE MÁQUINAS DESTRANCADA', 'pickup', 1500);
    } else {
      audio.playDoor(false);
      ui.showFeedback('REQUER: CARTÃO DE MANUTENÇÃO', 'info');
    }
    return;
  }

  if (it.kind === 'door_bridge') {
    if (!generatorActive) {
      audio.playDoor(false);
      ui.showFeedback('ENERGIA DESLIGADA (SETOR C)', 'info');
    } else if (!inventory.has('bridge_card')) {
      audio.playDoor(false);
      ui.showFeedback('REQUER: CARTÃO DA PONTE', 'info');
    } else {
      shipMap.unlockDoor('door_bridge');
      bridgeUnlocked = true;
      audio.playDoor(true);
      ui.showFeedback('PONTE DE COMANDO ABERTA!', 'pickup', 1600);
    }
    return;
  }

  if (it.kind === 'safe') {
    isAiming = false;
    exitPointerLockSafe();
    ui.openKeypad();
    return;
  }

  if (it.kind === 'fuse_panel') {
    isAiming = false;
    exitPointerLockSafe();
    ui.openFusePanel(inventory);
    return;
  }

  if (it.kind === 'generator') {
    if (!fusesInstalled) {
      audio.playDoor(false);
      ui.showFeedback('ENCAIXE OS 3 FUSÍVEIS PRIMEIRO', 'info');
      return;
    }
    generatorActive = true;
    shipMap.setGeneratorVisuals(true);
    enemyManager.spawnGeneratorAmbush();
    audio.playGeneratorStart();
    audio.playSystemBeep();
    ui.showFeedback('ENERGIA RESTAURADA!', 'pickup', 2000);
    ui.showStorySubtitle('SISTEMA: Contenção do Porão OFFLINE. Protocolo de limpeza pendente.', 5000);
    return;
  }

  if (it.kind === 'radio') {
    if (!generatorActive) {
      audio.playDoor(false);
      ui.showFeedback('ENERGIA DESLIGADA (SETOR C)', 'info');
      return;
    }
    extractionReady = true;
    heliActive = true;
    heliProgress = 0.05;
    bossDefeatedNotified = false;
    shipMap.setExtractionBeacon(true);
    enemyManager.spawnExtractionAmbush();
    enemyManager.spawnBoss?.(0, -142);
    audio.playAlarm();
    audio.playRadioStatic(0.7);
    ui.showFeedback('SOCORRO ACIONADO! CORRA PARA A PROA!', 'finish', 2800);
    ui.showStorySubtitle('HELICÓPTERO A CAMINHO DA PROA — Derrote a Aberração da Carga!', 5200);
    return;
  }

  if (it.kind === 'raft') {
    if (!extractionReady) {
      audio.playDoor(false);
      ui.showFeedback('BALSA BLOQUEADA!', 'info');
      return;
    }
    missionComplete = true;
    isAiming = false;
    exitPointerLockSafe();
    audio.playPickup();
    const recordInfo = updateRecords(stats.timeSec, stats.headshots);
    records = recordInfo.records;
    ui.updateStartRecord?.(records);
    ui.showMissionComplete(
      true,
      {
        ...stats,
        sectorsVisited: visitedSectors.size,
        difficultyLabel: difficultyPreset.label,
      },
      recordInfo
    );
  }
}

function computeSectorStatus() {
  const status = {};
  for (const id of ['A', 'B', 'C', 'D', 'E']) {
    const visited = visitedSectors.has(id);
    let remainingCount = 0;
    for (const p of pickups) {
      if (!p.collected && getSectorAt(p.x, p.z) === id) {
        remainingCount += 1;
      }
    }
    if (id === 'B' && !safeUnlocked) remainingCount += 1;
    if (id === 'C' && !fusesInstalled) remainingCount += 1;
    if (id === 'C' && !generatorActive) remainingCount += 1;
    if (id === 'E' && !extractionReady) remainingCount += 1;
    if (id === 'A' && !extractionReady) remainingCount += 1;
    const state = !visited ? 'unexplored' : remainingCount > 0 ? 'pending' : 'complete';
    status[id] = { visited, state, remainingCount };
  }
  return status;
}

function computeNearestInteractiveDist(px, pz) {
  let minD = Infinity;
  for (const p of pickups) {
    if (p.collected) continue;
    minD = Math.min(minD, Math.hypot(px - p.x, pz - p.z));
  }
  for (const d of Object.values(shipMap.doors)) {
    if (d.locked) minD = Math.min(minD, Math.hypot(px - d.x, pz - d.z));
  }
  if (!safeUnlocked) minD = Math.min(minD, Math.hypot(px - WORLD_OBJECT_SPECS.safe.x, pz - WORLD_OBJECT_SPECS.safe.z));
  if (!fusesInstalled) minD = Math.min(minD, Math.hypot(px - WORLD_OBJECT_SPECS.fusePanel.x, pz - WORLD_OBJECT_SPECS.fusePanel.z));
  if (!generatorActive) minD = Math.min(minD, Math.hypot(px - WORLD_OBJECT_SPECS.generator.x, pz - WORLD_OBJECT_SPECS.generator.z));
  if (!extractionReady) minD = Math.min(minD, Math.hypot(px - WORLD_OBJECT_SPECS.radio.x, pz - WORLD_OBJECT_SPECS.radio.z));
  minD = Math.min(minD, Math.hypot(px - WORLD_OBJECT_SPECS.raft.x, pz - WORLD_OBJECT_SPECS.raft.z));
  return minD;
}

function renderHUD() {
  const stateLabel = isReloading ? 'RECARREGANDO' : isAiming ? 'MIRANDO' : 'NORMAL';
  ui.updateHUD({
    sectorLabel: SECTORS[currentSector]?.name || currentSector,
    objectiveText: getObjectiveText(),
    state: stateLabel,
    flashlightOn,
    playerHP,
    armor,
    stamina,
    staminaExhausted,
    ammo,
    reserveAmmo,
    isAiming,
    gameOver,
    missionComplete,
    reloadProgress,
    weapon,
    weaponLabel: WEAPONS[weapon].name,
    weaponSlot: WEAPONS[weapon].slot,
    ownedWeapons: WEAPON_ORDER.filter((id) => ownedWeapons.has(id)),
    infiniteAmmo: Boolean(WEAPONS[weapon].melee),
    pointerLocked,
  });
}

// ---------------------------------------------------------------------------
// Main Loop
// ---------------------------------------------------------------------------
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  // When paused or full map is open, freeze world simulation, enemies, rain, and physics
  if (paused || ui.isMapOpen()) {
    audio.stopTension?.();
    if (ui.isMapOpen()) {
      shipMap.drawFullMap(
        ui.el.fullMap,
        playerGroup.position,
        yaw,
        pickups,
        currentSector,
        extractionReady,
        shipTime,
        visitedSectors,
        computeSectorStatus(),
        lastObjectiveTarget
      );
    }
    renderer.render(scene, camera);
    return;
  }

  // On start menu, keep live stormy ship camera sweeping softly
  if (!started) {
    shipTime += dt;
    shipMap.update(dt, shipTime, false, graphicsSettings.quality, () => {});
    camera.position.set(Math.sin(shipTime * 0.22) * 8.5, 4.8, 16.5 + Math.cos(shipTime * 0.16) * 2.5);
    camera.lookAt(0, 1.5, -14);
    renderer.render(scene, camera);
    return;
  }

  // Skippable 3-shot cinematic intro over live storm (rain/waves live; timer/enemies/damage frozen)
  if (introActive) {
    shipTime += dt;
    introElapsed += dt;
    shipMap.update(dt, shipTime, false, graphicsSettings.quality, () => audio.playThunder());
    if (introElapsed >= INTRO_TOTAL_DURATION) {
      finishIntro();
    } else {
      const idx = Math.min(INTRO_SHOTS.length - 1, Math.floor(introElapsed / INTRO_SHOT_DURATION));
      const nextStep = idx + 1;
      if (nextStep !== introStep) {
        introStep = nextStep;
        ui.setIntroCaption(INTRO_SHOTS[idx].caption);
        audio.playRadioStatic(0.45);
      }
      const localT = (introElapsed - idx * INTRO_SHOT_DURATION) / INTRO_SHOT_DURATION;
      const smooth = localT * localT * (3 - 2 * localT);
      const shot = INTRO_SHOTS[idx];
      camera.position.set(
        THREE.MathUtils.lerp(shot.fromPos[0], shot.toPos[0], smooth),
        THREE.MathUtils.lerp(shot.fromPos[1], shot.toPos[1], smooth),
        THREE.MathUtils.lerp(shot.fromPos[2], shot.toPos[2], smooth)
      );
      camera.lookAt(
        THREE.MathUtils.lerp(shot.fromLook[0], shot.toLook[0], smooth),
        THREE.MathUtils.lerp(shot.fromLook[1], shot.toLook[1], smooth),
        THREE.MathUtils.lerp(shot.fromLook[2], shot.toLook[2], smooth)
      );
      const fadeIn = localT < 0.1 ? (0.1 - localT) / 0.1 : 0;
      const fadeOut = localT > 0.9 ? (localT - 0.9) / 0.1 : 0;
      ui.setIntroFade(Math.max(fadeIn, fadeOut) * 0.72);
      renderer.render(scene, camera);
      return;
    }
  }

  // Brief impact hitstop on Head Crush (freeze simulation while rendering micro shake)
  if (hitstopTimer > 0) {
    hitstopTimer = Math.max(0, hitstopTimer - dt);
    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - dt);
    }
    renderer.render(scene, camera);
    return;
  }

  if (!gameOver && !missionComplete) {
    stats.timeSec += dt;
  }

  // Keyboard fallback yaw turn
  if (!gameOver && !missionComplete && !ui.isModalOpen()) {
    if (keys.ArrowLeft) yaw += 1.9 * dt;
    if (keys.ArrowRight) yaw -= 1.9 * dt;
  }

  // Movement
  let moving = false;
  let sprinting = false;
  if (!gameOver && !missionComplete && !ui.isModalOpen()) {
    const kb = controlSettings.keybinds;
    let inF = 0;
    let inR = 0;
    if (keys[kb.forward]) inF += 1;
    if (keys[kb.backward]) inF -= 1;
    if (keys[kb.right]) inR += 1;
    if (keys[kb.left]) inR -= 1;

    if (inF !== 0 || inR !== 0) {
      moving = true;
      const sprintPressed = Boolean(keys[kb.sprint] || (kb.sprint === 'ShiftLeft' && keys.ShiftRight));
      const canSprint = !isAiming && !staminaExhausted && stamina > 0;
      sprinting = sprintPressed && canSprint;
      if (sprinting) {
        stamina = Math.max(0, stamina - STAMINA_DRAIN_PER_SEC * dt);
        if (stamina <= 0) {
          staminaExhausted = true;
          sprinting = false;
        }
      } else {
        stamina = Math.min(PLAYER_MAX_STAMINA, stamina + STAMINA_REGEN_WALK * dt);
        if (staminaExhausted && stamina >= STAMINA_EXHAUST_RECOVER) {
          staminaExhausted = false;
        }
      }
      const spd = isAiming ? WALK_SPEED * 0.58 : sprinting ? SPRINT_SPEED : WALK_SPEED;
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);
      tmpMoveDir.set(-sinY * inF + cosY * inR, 0, -cosY * inF - sinY * inR).normalize();
      playerGroup.position.x += tmpMoveDir.x * spd * dt;
      playerGroup.position.z += tmpMoveDir.z * spd * dt;
      enemyManager.resolvePlayerEnemyCollision(playerGroup.position);
      shipMap.resolveHorizontalCollision(playerGroup.position, PLAYER_RADIUS);

      const desiredYaw = isAiming ? yaw : Math.atan2(-tmpMoveDir.x, -tmpMoveDir.z);
      let diff = desiredYaw - playerGroup.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      playerGroup.rotation.y += diff * Math.min(1, dt * 12);

      walkCycle += dt * (sprinting ? 13 : 8.5);
      footstepTimer -= dt;
      if (footstepTimer <= 0) {
        footstepTimer = sprinting ? 0.31 : isAiming ? 0.56 : 0.44;
        audio.playFootstep(isIndoors, sprinting, currentSector);
      }
    } else {
      stamina = Math.min(PLAYER_MAX_STAMINA, stamina + STAMINA_REGEN_IDLE * dt);
      if (staminaExhausted && stamina >= STAMINA_EXHAUST_RECOVER) {
        staminaExhausted = false;
      }
      if (isAiming) {
        let diff = yaw - playerGroup.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerGroup.rotation.y += diff * Math.min(1, dt * 16);
      }
    }
  }

  // Player animation
  const legSwing = moving ? Math.sin(walkCycle) * 0.55 : 0;
  leftLegPivot.rotation.x = legSwing;
  rightLegPivot.rotation.x = -legSwing;
  leftArmPivot.rotation.x = isAiming ? 0.35 : -legSwing * 0.4;
  rightArmPivot.rotation.x = THREE.MathUtils.lerp(
    rightArmPivot.rotation.x,
    knifeSwingTimer > 0
      ? Math.PI / 2 - (knifeSwingTimer / 0.25) * 1.2
      : isAiming
      ? Math.PI / 2 + pitch * 0.4 + recoilPitch * 1.4
      : -legSwing * 0.3 + 0.15,
    Math.min(1, dt * 18)
  );

  // Timers
  if (fireCooldown > 0) fireCooldown -= dt;
  if (knifeSwingTimer > 0) knifeSwingTimer -= dt;
  if (
    leftHeld &&
    isAiming &&
    WEAPONS[weapon].auto &&
    fireCooldown <= 0 &&
    started &&
    !gameOver &&
    !missionComplete &&
    !introActive &&
    !ui.isModalOpen()
  ) {
    fireWeapon();
  }
  recoilPitch = Math.max(0, recoilPitch - dt * 0.25);

  if (muzzleFlashTimer > 0) {
    muzzleFlashTimer -= dt;
    if (muzzleFlashTimer <= 0) {
      muzzleFlashMesh.visible = false;
      muzzleFlashLight.intensity = 0;
    }
  }

  if (damageFlashTimer > 0) {
    damageFlashTimer -= dt;
    ui.setDamageVignette(Math.max(0, damageFlashTimer / 0.35) * 0.85);
  } else {
    ui.setDamageVignette(0);
  }

  if (isReloading) {
    reloadTimer -= dt;
    reloadProgress = Math.min(1, Math.max(0, 1 - reloadTimer / reloadTotal));
    if (reloadTimer <= 0) {
      const needed = (WEAPONS[weapon].mag || 0) - ammo;
      const take = Math.min(needed, reserveAmmo);
      ammo += take;
      reserveAmmo -= take;
      isReloading = false;
      reloadProgress = 0;
      audio.playReloadClick(true);
    }
  }

  // Tracers & sparks
  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].life -= dt;
    if (tracers[i].life <= 0) {
      scene.remove(tracers[i].line);
      tracers[i].geo.dispose();
      tracers.splice(i, 1);
    }
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    sparks[i].life -= dt;
    if (sparks[i].life <= 0) {
      scene.remove(sparks[i].mesh);
      sparks.splice(i, 1);
    }
  }

  // Sector & indoor detection
  currentSector = getSectorAt(playerGroup.position.x, playerGroup.position.z);
  visitedSectors.add(currentSector);
  isIndoors = isIndoorsAt(playerGroup.position.x, playerGroup.position.z);
  rainActive = !isIndoors;

  // Ship roll/pitch
  shipTime += dt;
  const rollRad = graphicsSettings.shipBob
    ? THREE.MathUtils.degToRad(Math.sin(shipTime * 0.9) * SHIP_ROLL_DEG_MAX)
    : 0;
  const pitchWaveRad = graphicsSettings.shipBob
    ? THREE.MathUtils.degToRad(Math.sin(shipTime * 0.63) * SHIP_PITCH_DEG_MAX)
    : 0;
  shipRollDeg = Number(THREE.MathUtils.radToDeg(rollRad).toFixed(2));

  // Weather & audio environment
  fog.density = THREE.MathUtils.lerp(
    fog.density,
    isIndoors ? 0.015 : graphicsSettings.quality === 'low' ? 0.02 : 0.024,
    Math.min(1, dt * 3)
  );
  shipMap.update(dt, shipTime, isIndoors, graphicsSettings.quality, () => audio.playThunder());
  audio.updateEnvironment(isIndoors, generatorActive);

  // Camera over-the-shoulder + 3-ray collision + snap
  const targetFov = isAiming ? 42 : 60;
  currentFov = THREE.MathUtils.lerp(currentFov, targetFov, Math.min(1, dt * 10));
  if (Math.abs(camera.fov - currentFov) > 0.02) {
    camera.fov = currentFov;
    camera.updateProjectionMatrix();
  }

  const totalPitch = pitch + recoilPitch + pitchWaveRad;
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const shoulderRight = isAiming ? 0.52 : 0.72;
  const distBack = isAiming ? 2.15 : 4.25;
  const pivotH = isAiming ? 1.62 : 1.78;

  tmpCamPivot.set(playerGroup.position.x, pivotH, playerGroup.position.z);
  tmpCamRight.set(cosY, 0, -sinY);
  tmpCamDesired.copy(tmpCamPivot)
    .addScaledVector(tmpCamRight, shoulderRight)
    .add(new THREE.Vector3(sinY * distBack * Math.cos(totalPitch), Math.sin(totalPitch) * distBack + 0.12, cosY * distBack * Math.cos(totalPitch)));
  tmpCamDesired.y = Math.max(0.45, tmpCamDesired.y);

  tmpCamRayDir.subVectors(tmpCamDesired, tmpCamPivot);
  const desiredDist = tmpCamRayDir.length();
  cameraColliding = false;
  let safeDist = desiredDist;

  if (desiredDist > 0.05) {
    tmpCamRayDir.divideScalar(desiredDist);
    camRaycaster.far = desiredDist + 0.15;
    const lateralOffsets = [0, -0.28, 0.28];
    for (const off of lateralOffsets) {
      tmpSideOffset.copy(tmpCamPivot).addScaledVector(tmpCamRight, off);
      camRaycaster.set(tmpSideOffset, tmpCamRayDir);
      const hits = camRaycaster.intersectObjects(cameraObstacles, false);
      if (hits.length > 0 && hits[0].distance < desiredDist) {
        cameraColliding = true;
        safeDist = Math.min(safeDist, Math.max(0.35, hits[0].distance - CAM_COLLISION_MARGIN));
      }
    }
  }

  tmpCamDesired.copy(tmpCamPivot).addScaledVector(tmpCamRayDir, safeDist);
  if (cameraColliding) {
    camera.position.copy(tmpCamDesired);
  } else {
    camera.position.lerp(tmpCamDesired, Math.min(1, dt * 14));
  }

  // Subtle micro screen shake (finisher, shotgun kick, player damage)
  if (shakeTimer > 0) {
    shakeTimer = Math.max(0, shakeTimer - dt);
    const amp = shakeStrength * (shakeTimer / Math.max(0.01, shakeDuration));
    camera.position.x += (Math.random() - 0.5) * amp;
    camera.position.y += (Math.random() - 0.5) * amp;
  }

  tmpCamLook.copy(tmpCamPivot)
    .addScaledVector(tmpCamRight, shoulderRight)
    .add(new THREE.Vector3(-sinY * 22, -Math.sin(totalPitch) * 22, -cosY * 22));
  camera.lookAt(tmpCamLook);
  camera.rotateZ(rollRad);
  camera.updateMatrixWorld();

  // Keep flashlight SpotLight ahead of the player so it never blows out the nape
  flashlight.position.z = -(safeDist + 0.35);

  // Hide player body meshes if camera pulls closer than 0.75m (keeps flashlight visible!)
  playerMeshHidden = camera.position.distanceTo(tmpCamPivot) < CAM_HIDE_PLAYER_DIST;
  for (let i = 0; i < playerBodyMeshes.length; i++) {
    playerBodyMeshes[i].visible = !playerMeshHidden;
  }

  // Weapon muzzle direction, crosshair alignment & convergent laser
  if (isAiming && !gameOver && !missionComplete) {
    const aim = getAimTargetPoint(60);
    const dx = aim.point.x - playerGroup.position.x;
    const dz = aim.point.z - playerGroup.position.z;
    const horizDist = Math.hypot(dx, dz);

    // Rotate player & arm toward the actual crosshair aim point
    if (horizDist > 0.35) {
      const targetAimYaw = Math.atan2(-dx, -dz);
      let diff = targetAimYaw - playerGroup.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      playerGroup.rotation.y += diff * Math.min(1, dt * 24);
    }
    const targetArmPitch = THREE.MathUtils.clamp(
      Math.atan2(aim.point.y - 1.44, Math.max(0.5, horizDist)),
      -0.88,
      0.75
    );
    rightArmPivot.rotation.x = THREE.MathUtils.lerp(
      rightArmPivot.rotation.x,
      Math.PI / 2 + targetArmPitch + recoilPitch * 1.4,
      Math.min(1, dt * 24)
    );
    playerGroup.updateMatrixWorld(true);

    muzzlePoint.getWorldPosition(tmpMuzzlePos);
    muzzlePoint.getWorldDirection(tmpMuzzleDir).negate();
    lastMuzzleWorldDir = {
      x: Number(tmpMuzzleDir.x.toFixed(3)),
      y: Number(tmpMuzzleDir.y.toFixed(3)),
      z: Number(tmpMuzzleDir.z.toFixed(3)),
    };

    const toAimX = aim.point.x - tmpMuzzlePos.x;
    const toAimY = aim.point.y - tmpMuzzlePos.y;
    const toAimZ = aim.point.z - tmpMuzzlePos.z;
    const distFromMuzzle = Math.hypot(toAimX, toAimY, toAimZ);
    const dot =
      distFromMuzzle > 0.001
        ? (toAimX * tmpMuzzleDir.x + toAimY * tmpMuzzleDir.y + toAimZ * tmpMuzzleDir.z) / distFromMuzzle
        : 0;

    if (WEAPONS[weapon].melee || distFromMuzzle < 0.8 || dot <= 0.2) {
      laserLine.visible = false;
      laserDot.visible = false;
      lastLaserEnd = null;
    } else {
      laserPositions[0] = tmpMuzzlePos.x;
      laserPositions[1] = tmpMuzzlePos.y;
      laserPositions[2] = tmpMuzzlePos.z;
      laserPositions[3] = aim.point.x;
      laserPositions[4] = aim.point.y;
      laserPositions[5] = aim.point.z;
      laserGeo.attributes.position.needsUpdate = true;
      laserLine.visible = true;
      laserDot.position.copy(aim.point);
      laserDot.visible = true;
      lastLaserEnd = {
        x: Number(aim.point.x.toFixed(3)),
        y: Number(aim.point.y.toFixed(3)),
        z: Number(aim.point.z.toFixed(3)),
      };
    }
  } else {
    muzzlePoint.getWorldDirection(tmpMuzzleDir).negate();
    lastMuzzleWorldDir = {
      x: Number(tmpMuzzleDir.x.toFixed(3)),
      y: Number(tmpMuzzleDir.y.toFixed(3)),
      z: Number(tmpMuzzleDir.z.toFixed(3)),
    };
    laserLine.visible = false;
    laserDot.visible = false;
    lastLaserEnd = null;
  }

  // Dodge dash burst (axis-separated wall-sliding collision)
  if (dodgeCooldown > 0) dodgeCooldown = Math.max(0, dodgeCooldown - dt);
  if (dodgeTimer > 0) {
    dodgeTimer = Math.max(0, dodgeTimer - dt);
    const dashSpeed = 13.5;
    playerGroup.position.x += dodgeDirX * dashSpeed * dt;
    shipMap.resolveHorizontalCollision(playerGroup.position, PLAYER_RADIUS);
    playerGroup.position.z += dodgeDirZ * dashSpeed * dt;
    shipMap.resolveHorizontalCollision(playerGroup.position, PLAYER_RADIUS);
  }

  // Subtle low-HP heartbeat / breathing / distant echoes / tension music
  const activeSim = started && !paused && !gameOver && !missionComplete && !introActive && !ui.isMapOpen();
  const bossSnap = enemyManager.getBossSnapshot?.();
  ui.updateBossHUD?.(activeSim ? bossSnap : null);
  audio.updateTension?.(dt, playerHP, activeSim);
  audio.updateBreathing?.(dt, stamina, playerHP, activeSim);
  audio.updateDistantEvents?.(dt, activeSim);
  audio.updateTensionMusic?.(dt, enemyManager.getThreatLevel?.() || 0, activeSim);

  // Helicopter approach during final Boss battle
  if (heliActive && activeSim) {
    heliProgress = Math.min(1, heliProgress + dt * 0.032);
    shipMap.updateHelicopter?.(dt, true, heliProgress, shipTime);
    audio.updateHelicopterSound?.(dt, true, heliProgress);
    if (bossSnap && bossSnap.state === 'MORTO' && !bossDefeatedNotified) {
      bossDefeatedNotified = true;
      ui.showStorySubtitle('Voz do piloto: Área limpa! Corra para a balsa/extração agora!', 5000);
    }
  }

  // Real-time internal monologue reactions (cooldown-gated, non-blocking)
  if (activeSim) {
    if (currentSector === 'B') reactOnce('enter_b', '“Alojamentos vazios... que silêncio pesado.”', 3600);
    if (currentSector === 'C') reactOnce('enter_c', '“O gerador está aqui. Preciso religar a energia.”', 3600);
    if (currentSector === 'D') reactOnce('enter_d', '“Porão congelando... algo se mexeu lá atrás.”', 3600);
    if (!WEAPONS[weapon]?.melee && ammo <= 3 && reserveAmmo === 0) {
      reactOnce('low_ammo', '“Droga... quase sem munição.”', 3000);
    }
  }

  // Solitary radio intro sequence (auto-advances or cuts with squelch when player leaves start zone)
  if (radioIntroActive && started && !paused && !introActive && !gameOver && !missionComplete) {
    if (Math.hypot(playerGroup.position.x, playerGroup.position.z - 48) > 26) {
      stopRadioIntro(true);
    } else {
      radioIntroTimer -= dt;
      if (radioIntroTimer <= 0) {
        radioIntroIndex += 1;
        if (radioIntroIndex >= RADIO_INTRO_LINES.length) {
          stopRadioIntro(true);
        } else {
          radioIntroTimer = 3.5;
          audio.playRadioStatic?.(0.28);
          ui.showStorySubtitle(RADIO_INTRO_LINES[radioIntroIndex], 3400);
        }
      }
    }
  }

  // Delayed stealth spawns when player pushes into interiors or grabs key progression
  if (
    delayedSpawnCount === 0 &&
    (currentSector === 'B' || currentSector === 'C' || currentSector === 'D')
  ) {
    delayedSpawnCount = 1;
    enemyManager.spawnDelayedReinforcement?.(playerGroup.position, camera);
  } else if (delayedSpawnCount === 1 && (inventory.has('maint_card') || fusesInstalled)) {
    delayedSpawnCount = 2;
    enemyManager.spawnDelayedReinforcement?.(playerGroup.position, camera);
  }

  // Rotate floating pickups subtly
  for (const p of pickups) {
    if (!p.collected && p.type === 'item') {
      p.mesh.rotation.y = shipTime * 1.4;
    }
  }

  // Enemies & interactions
  const enemyInteract = enemyManager.update(dt, playerGroup.position, camera, shipTime, gameOver || missionComplete);
  activeInteract = computeBestInteraction(enemyInteract);
  ui.setInteractPrompt(gameOver || missionComplete ? null : activeInteract);

  // HUD & compact radar (NO enemies on radar)
  renderHUD();
  lastObjectiveTarget = getObjectiveTarget();
  const nearInteractDist = computeNearestInteractiveDist(playerGroup.position.x, playerGroup.position.z);
  shipMap.drawRadar(ui.el.radar, playerGroup.position, yaw, shipTime, nearInteractDist);

  renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------
// Read-only Debug Hook for Automated QA (+ optional ?qa=1 helpers)
// ---------------------------------------------------------------------------
function qaTeleportTo(x, z) {
  playerGroup.position.set(Number(x), 0, Number(z));
  shipMap.resolveHorizontalCollision(playerGroup.position, PLAYER_RADIUS);
  currentSector = getSectorAt(playerGroup.position.x, playerGroup.position.z);
  visitedSectors.add(currentSector);
  return {
    x: Number(playerGroup.position.x.toFixed(3)),
    z: Number(playerGroup.position.z.toFixed(3)),
    sector: currentSector,
  };
}

function qaTeleportToSector(letter) {
  const key = String(letter || '').toUpperCase();
  const coords = SECTOR_TELEPORT_COORDS[key];
  if (!coords) return null;
  return qaTeleportTo(coords.x, coords.z);
}

function qaSetGodMode(enabled) {
  godMode = Boolean(enabled);
  return godMode;
}

Object.defineProperty(window, '__COLD_CARGO__', {
  configurable: true,
  get() {
    const snapshot = {
      started,
      paused,
      introActive,
      introStep,
      missionComplete,
      gameOver,
      qaMode,
      difficulty,
      difficultyPreset: { ...difficultyPreset },
      objectiveTarget: lastObjectiveTarget ? { x: lastObjectiveTarget.x, z: lastObjectiveTarget.z } : null,
      hitstopActive: hitstopTimer > 0,
      currentSector,
      inventory: Array.from(inventory),
      doorsUnlocked: Object.fromEntries(
        Object.entries(shipMap.doors).map(([k, d]) => [k, !d.locked])
      ),
      generatorActive,
      bridgeUnlocked,
      extractionReady,
      fusesInstalled,
      safeUnlocked,
      medkitsRemaining: pickups.filter((p) => p.type === 'medkit' && !p.collected).length,
      controls: {
        keybinds: { ...controlSettings.keybinds },
        sensitivity: controlSettings.sensitivity,
        invertX: controlSettings.invertX,
        invertY: controlSettings.invertY,
      },
      records: {
        bestTimeSec: records.bestTimeSec,
        bestHeadshots: records.bestHeadshots,
      },
      flashlightLocalZ: Number(flashlight.position.z.toFixed(3)),
      settings: {
        audio: audio.getSettings(),
        graphics: graphicsSettings.quality,
        shipBob: graphicsSettings.shipBob,
      },
      stats: {
        timeSec: Number(stats.timeSec.toFixed(1)),
        shots: stats.shots,
        hits: stats.hits,
        headshots: stats.headshots,
        kills: stats.kills,
        itemsFound: stats.itemsFound,
        sectorsVisited: visitedSectors.size,
      },
      playerPos: {
        x: Number(playerGroup.position.x.toFixed(3)),
        y: Number(playerGroup.position.y.toFixed(3)),
        z: Number(playerGroup.position.z.toFixed(3)),
      },
      playerHP,
      armor,
      stamina: Number(stamina.toFixed(1)),
      staminaExhausted,
      mapOpen: ui.isMapOpen(),
      sectorStatus: computeSectorStatus(),
      ammo,
      reserveAmmo,
      weapon,
      ownedWeapons: WEAPON_ORDER.filter((id) => ownedWeapons.has(id)),
      weaponAmmo: JSON.parse(JSON.stringify(weaponAmmo)),
      dodging: dodgeTimer > 0,
      dodgeCooldown: Number(dodgeCooldown.toFixed(2)),
      heliProgress: Number(heliProgress.toFixed(2)),
      boss: enemyManager.getBossSnapshot?.() || null,
      isAiming,
      state: isReloading ? 'RECARREGANDO' : isAiming ? 'MIRANDO' : 'NORMAL',
      reloadProgress: Number(reloadProgress.toFixed(3)),
      lastHitType,
      bodyHits,
      headHits,
      cameraColliding,
      playerMeshHidden,
      shipRollDeg,
      flashlightOn,
      isIndoors,
      rainActive,
      muzzleWorldDir: lastMuzzleWorldDir,
      laserEnd: lastLaserEnd,
      enemies: enemyManager.getDebugSnapshot(),
    };
    if (qaMode) {
      snapshot.teleportToSector = qaTeleportToSector;
      snapshot.teleportTo = qaTeleportTo;
      snapshot.setGodMode = qaSetGodMode;
    }
    return snapshot;
  },
});

requestAnimationFrame(animate);
