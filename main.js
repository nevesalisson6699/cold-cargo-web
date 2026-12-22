import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { AudioEngine } from './audio.js?v=30';
import { SECTORS, getSectorAt, isIndoorsAt, getFloorLevel, getEnvironmentalZone, createShipMap } from './map.js?v=30';
import { createCharacterTexturePack } from './textures.js?v=30';
import {
  ITEM_DEFS,
  FUSE_SEQUENCE,
  createWorldItemSpecs,
  WORLD_OBJECT_SPECS,
  generateSafeCode,
  randomizePickupPositions,
} from './puzzles.js?v=30';
import { createEnemyManager } from './enemies.js?v=30';
import { createGamepadManager } from './gamepad.js?v=30';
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
  loadAllSaves,
  saveSlotData,
  deleteSlotData,
  getLatestSaveSlot,
} from './ui.js?v=30';

const APP_VERSION = '18.1';
const APP_BUILD = 30;
console.log('[COLD CARGO] v18.1 — Fix fusiveis/notas, randomizacao, novos inimigos, boss interativo e nevoa silent hill');

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const MAX_AMMO = 12;
const INITIAL_RESERVE_AMMO = 24;
const RELOAD_TIME = 1.1;

// Fase 8: arsenal. `mag` = tamanho do carregador; faca não usa munição.
const WEAPON_ORDER = ['knife', 'pistol', 'shotgun', 'smg', 'bat', 'rifle'];
const WEAPONS = {
  knife: { id: 'knife', slot: 1, name: 'FACA', melee: true, range: 2.2, cooldown: 0.5, dmgMult: 0.4, muzzleZ: -0.34 },
  bat: { id: 'bat', slot: 5, name: 'BASTÃO', melee: true, range: 2.4, cooldown: 0.65, dmgMult: 0.55, muzzleZ: -0.34 },
  pistol: {
    id: 'pistol', slot: 2, name: 'PISTOLA', mag: MAX_AMMO, reload: RELOAD_TIME, cooldown: 0.22, dmgMult: 1,
    pellets: 1, spread: 0, range: 70, recoil: 0.036, recoilMax: 0.14, auto: false, flash: 0.055, flashLight: 10,
    muzzleZ: -0.26, startReload: 0,
  },
  shotgun: {
    id: 'shotgun', slot: 3, name: 'SHOTGUN', mag: 6, reload: 1.8, cooldown: 0.95, dmgMult: 0.6,
    pellets: 8, spread: 0.075, range: 14, recoil: 0.1, recoilMax: 0.16, auto: false, flash: 0.09, flashLight: 16,
    muzzleZ: -0.82, startReserve: 12,
  },
  smg: {
    id: 'smg', slot: 4, name: 'SMG', mag: 30, reload: 1.6, cooldown: 0.075, dmgMult: 0.4,
    pellets: 1, spread: 0.014, range: 55, recoil: 0.045, recoilMax: 0.24, auto: true, flash: 0.04, flashLight: 8,
    muzzleZ: -0.46, startReserve: 60,
  },
  rifle: {
    id: 'rifle', slot: 6, name: 'METRALHADORA', mag: 30, reload: 1.9, cooldown: 0.095, dmgMult: 0.62,
    pellets: 1, spread: 0.011, range: 85, recoil: 0.05, recoilMax: 0.26, auto: true, flash: 0.05, flashLight: 11,
    muzzleZ: -0.8, startReserve: 30,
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
  A: { x: 0, y: 0, z: 26 },
  B: { x: 0, y: 0, z: 6 },
  C: { x: 9.5, y: 0, z: -22 },
  D: { x: -12, y: 0, z: -20 },
  E: { x: 0, y: 8.4, z: -10 },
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
  135
);
let lastCamFar = 135;
scene.add(camera);

// Flashlight kept always mounted & visible to prevent WebGL shader recompilation on toggle
const FLASHLIGHT_INTENSITY = 22;
const flashlight = new THREE.SpotLight(0xfff0d4, FLASHLIGHT_INTENSITY, 42, Math.PI / 5.0, 0.62, 1.65);
flashlight.position.set(0.28, -0.06, -0.58);
flashlight.target.position.set(0.08, -0.08, -14);
flashlight.castShadow = false;
flashlight.visible = true;
scene.add(flashlight);
scene.add(flashlight.target);

function setFlashlightEnabled(on) {
  flashlightOn = Boolean(on);
  flashlight.intensity = flashlightOn ? FLASHLIGHT_INTENSITY : 0;
}

function applyGraphicsSettings() {
  const q = graphicsSettings.quality;
  if (q === 'low') {
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = false;
    fog.density = 0.02;
  } else if (q === 'high') {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    fog.density = 0.024;
  } else {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    fog.density = 0.023;
  }
  flashlight.castShadow = false;
  renderer.toneMappingExposure = Number.isFinite(graphicsSettings.brightness) ? graphicsSettings.brightness : 1.12;
  document.body.classList.toggle('hud-hidden', Boolean(graphicsSettings.hudHidden));
  shipMap?.setGraphicsQuality(q);
}

// ---------------------------------------------------------------------------
// World Map, Shootables & Camera Obstacles
// ---------------------------------------------------------------------------
const shootables = [];
const cameraObstacles = [];
const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy?.() || 4);
const shipMap = createShipMap({ THREE, scene, shootables, cameraObstacles, maxAnisotropy: maxAniso });
applyGraphicsSettings();

// ---------------------------------------------------------------------------
// Third-Person Player (Humanoid Cold Fear Silhouette + Optional GLTFLoader)
// ---------------------------------------------------------------------------
const playerGroup = new THREE.Group();
playerGroup.position.set(0, 0, 26);
scene.add(playerGroup);

const playerBodyMeshes = [];
const proceduralBodyMeshes = [];
function addPlayerMesh(parent, geo, mat, x, y, z, isBodyPart = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  playerBodyMeshes.push(m);
  if (isBodyPart) proceduralBodyMeshes.push(m);
  return m;
}

const charTex = createCharacterTexturePack(THREE);
const jacketMat = new THREE.MeshStandardMaterial({
  color: 0x26394d,
  map: charTex.fabric.map,
  bumpMap: charTex.fabric.bumpMap,
  bumpScale: 0.025,
  roughnessMap: charTex.fabric.roughnessMap,
  roughness: 0.88,
  metalness: 0.06,
});
const pantsMat = new THREE.MeshStandardMaterial({
  color: 0x1e252e,
  map: charTex.fabric.map,
  bumpMap: charTex.fabric.bumpMap,
  bumpScale: 0.022,
  roughnessMap: charTex.fabric.roughnessMap,
  roughness: 0.9,
  metalness: 0.04,
});
const redVestMat = new THREE.MeshStandardMaterial({
  color: 0xd9383c,
  map: charTex.redVest.map,
  bumpMap: charTex.redVest.bumpMap,
  bumpScale: 0.032,
  roughnessMap: charTex.redVest.roughnessMap,
  roughness: 0.72,
  metalness: 0.14,
});
const hairMat = new THREE.MeshStandardMaterial({
  color: 0x806342,
  map: charTex.hair.map,
  bumpMap: charTex.hair.bumpMap,
  bumpScale: 0.028,
  roughness: 0.76,
  metalness: 0.05,
});
const skinMat = new THREE.MeshStandardMaterial({
  color: 0xe6c3a8,
  map: charTex.skin.map,
  roughness: 0.65,
  metalness: 0.02,
});
const bootMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: charTex.boots.map,
  bumpMap: charTex.boots.bumpMap,
  bumpScale: 0.028,
  roughnessMap: charTex.boots.roughnessMap,
  roughness: 0.76,
  metalness: 0.18,
});
const beltMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.7, metalness: 0.35 });
const gunMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.35, metalness: 0.75 });

// Tapered navy tactical jacket torso + open crimson Cold Fear flotation vest (zero Z-fighting!)
const torso = addPlayerMesh(playerGroup, new THREE.CylinderGeometry(0.22, 0.175, 0.68, 12), jacketMat, 0, 1.17, 0);
torso.scale.set(1.18, 1.0, 0.76);
// Pelvis / hips transition & waist belt
const hips = addPlayerMesh(playerGroup, new THREE.CylinderGeometry(0.18, 0.19, 0.18, 10), pantsMat, 0, 0.84, 0);
hips.scale.set(1.12, 1.0, 0.78);
const belt = addPlayerMesh(playerGroup, new THREE.CylinderGeometry(0.195, 0.195, 0.07, 12), beltMat, 0, 0.9, 0);
belt.scale.set(1.15, 1.0, 0.8);
// Open red vest panels (distinct offsets cleanly outside torso)
const vestBack = addPlayerMesh(playerGroup, new THREE.CylinderGeometry(0.238, 0.21, 0.46, 10, 1, false, Math.PI * 0.58, Math.PI * 0.84), redVestMat, 0, 1.24, 0.015);
vestBack.scale.set(1.22, 1.0, 0.84);
const vestFrontL = addPlayerMesh(playerGroup, new THREE.CapsuleGeometry(0.085, 0.32, 4, 8), redVestMat, -0.155, 1.23, -0.13);
vestFrontL.scale.set(1.0, 1.0, 0.7);
const vestFrontR = addPlayerMesh(playerGroup, new THREE.CapsuleGeometry(0.085, 0.32, 4, 8), redVestMat, 0.155, 1.23, -0.13);
vestFrontR.scale.set(1.0, 1.0, 0.7);
const vestCollar = addPlayerMesh(playerGroup, new THREE.TorusGeometry(0.16, 0.045, 6, 14, Math.PI * 1.25), redVestMat, 0, 1.49, 0.01);
vestCollar.rotation.set(Math.PI / 2, 0, -Math.PI * 0.125);
// Shoulder vest straps
for (const sx of [-0.15, 0.15]) {
  const strap = addPlayerMesh(playerGroup, new THREE.CapsuleGeometry(0.04, 0.12, 3, 6), redVestMat, sx, 1.49, -0.02);
  strap.rotation.x = Math.PI / 2;
}

// Rounded neck + anatomical head + sculpted layered hair (no square helmet or visor box!)
addPlayerMesh(playerGroup, new THREE.CylinderGeometry(0.068, 0.082, 0.14, 10), skinMat, 0, 1.56, 0);
const head = addPlayerMesh(playerGroup, new THREE.SphereGeometry(0.145, 16, 14), skinMat, 0, 1.72, -0.01);
head.scale.set(0.92, 1.06, 1.02);
// Hair crown cap + back volume + side tufts + swept bangs (spaced slightly outside skull to avoid Z-fighting)
const hairCrown = addPlayerMesh(playerGroup, new THREE.SphereGeometry(0.156, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat, 0, 1.745, 0.01);
hairCrown.scale.set(0.96, 1.04, 1.06);
const hairBack = addPlayerMesh(playerGroup, new THREE.CapsuleGeometry(0.1, 0.12, 4, 10), hairMat, 0, 1.7, 0.095);
hairBack.scale.set(1.18, 0.9, 0.68);
const hairBangs = addPlayerMesh(playerGroup, new THREE.CapsuleGeometry(0.048, 0.14, 4, 8), hairMat, 0.02, 1.815, -0.105);
hairBangs.rotation.z = Math.PI / 2 - 0.18;

// Articulated Capsule Legs + Kneepads + Contoured Boots
const leftLegPivot = new THREE.Group();
leftLegPivot.position.set(-0.135, 0.78, 0);
playerGroup.add(leftLegPivot);
addPlayerMesh(leftLegPivot, new THREE.CapsuleGeometry(0.082, 0.52, 4, 8), pantsMat, 0, -0.34, 0);
addPlayerMesh(leftLegPivot, new THREE.SphereGeometry(0.08, 8, 6), beltMat, 0, -0.36, -0.045);
addPlayerMesh(leftLegPivot, new THREE.CapsuleGeometry(0.072, 0.11, 4, 8), bootMat, 0, -0.68, -0.04).rotation.x = Math.PI / 2;

const rightLegPivot = new THREE.Group();
rightLegPivot.position.set(0.135, 0.78, 0);
playerGroup.add(rightLegPivot);
addPlayerMesh(rightLegPivot, new THREE.CapsuleGeometry(0.082, 0.52, 4, 8), pantsMat, 0, -0.34, 0);
addPlayerMesh(rightLegPivot, new THREE.SphereGeometry(0.08, 8, 6), beltMat, 0, -0.36, -0.045);
addPlayerMesh(rightLegPivot, new THREE.CapsuleGeometry(0.072, 0.11, 4, 8), bootMat, 0, -0.68, -0.04).rotation.x = Math.PI / 2;

// Articulated Capsule Arms + Shoulder Caps + Dark Leather Gloves
const leftArmPivot = new THREE.Group();
leftArmPivot.position.set(-0.31, 1.43, 0);
playerGroup.add(leftArmPivot);
addPlayerMesh(leftArmPivot, new THREE.SphereGeometry(0.09, 10, 8), jacketMat, 0, 0, 0);
addPlayerMesh(leftArmPivot, new THREE.CapsuleGeometry(0.068, 0.42, 4, 8), jacketMat, 0, -0.25, 0);
addPlayerMesh(leftArmPivot, new THREE.SphereGeometry(0.068, 8, 8), bootMat, 0, -0.52, 0);

const rightArmPivot = new THREE.Group();
rightArmPivot.position.set(0.31, 1.43, 0);
playerGroup.add(rightArmPivot);
addPlayerMesh(rightArmPivot, new THREE.SphereGeometry(0.09, 10, 8), jacketMat, 0, 0, 0);
addPlayerMesh(rightArmPivot, new THREE.CapsuleGeometry(0.068, 0.42, 4, 8), jacketMat, 0, -0.25, 0);
addPlayerMesh(rightArmPivot, new THREE.SphereGeometry(0.068, 8, 8), bootMat, 0, -0.52, 0);

// Rigged FBX Protagonist (Character_23_Firefighter.fbx from Rig/Male) + procedural fallback
let externalPlayerRoot = null;
let playerFbxTemplate = null;
let playerFbxRoot = null;
let playerRig = null;
let playerAnimSpeed = 0;

const TINY_PNG_DATA_URI = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const pQPitch = new THREE.Quaternion();
const pQYaw = new THREE.Quaternion();
const pQRoll = new THREE.Quaternion();
const pVA = new THREE.Vector3();
const pVB = new THREE.Vector3();

const PLAYER_BONE_PATTERNS = {
  hips: /hips/i,
  spine: /spine$/i,
  spine1: /spine1$/i,
  spine2: /spine2$/i,
  neck: /neck$/i,
  head: /head$/i,
  leftUpLeg: /leftupleg$/i,
  leftLeg: /leftleg$/i,
  leftFoot: /leftfoot$/i,
  rightUpLeg: /rightupleg$/i,
  rightLeg: /rightleg$/i,
  rightFoot: /rightfoot$/i,
  leftShoulder: /leftshoulder$/i,
  leftArm: /leftarm$/i,
  leftForeArm: /leftforearm$/i,
  leftHand: /lefthand$/i,
  rightShoulder: /rightshoulder$/i,
  rightArm: /rightarm$/i,
  rightForeArm: /rightforearm$/i,
  rightHand: /righthand$/i,
};

function buildPlayerRig(clone) {
  clone.updateMatrixWorld(true);
  const rootWorldQuatInv = clone.getWorldQuaternion(new THREE.Quaternion()).invert();
  const matched = {};
  let boneCount = 0;
  clone.traverse((node) => {
    if (!node.isBone) return;
    boneCount++;
    for (const [key, rx] of Object.entries(PLAYER_BONE_PATTERNS)) {
      if (!matched[key] && rx.test(node.name)) matched[key] = node;
    }
  });
  const rig = { hasBones: boneCount > 0 && Boolean(matched.hips), boneCount, entries: [], armDrop: 0.12 };
  const parentWorldQ = new THREE.Quaternion();
  const relInv = new THREE.Quaternion();
  for (const [key, bone] of Object.entries(matched)) {
    if (bone.parent) bone.parent.getWorldQuaternion(parentWorldQ);
    else parentWorldQ.identity();
    relInv.copy(rootWorldQuatInv).multiply(parentWorldQ).invert();
    const entry = {
      key,
      bone,
      restQuat: bone.quaternion.clone(),
      restPos: bone.position.clone(),
      pitchAxis: new THREE.Vector3(1, 0, 0).applyQuaternion(relInv).normalize(),
      yawAxis: new THREE.Vector3(0, 1, 0).applyQuaternion(relInv).normalize(),
      rollAxis: new THREE.Vector3(0, 0, 1).applyQuaternion(relInv).normalize(),
    };
    rig[key] = entry;
    rig.entries.push(entry);
  }
  if (rig.leftArm && rig.leftForeArm) {
    rig.leftArm.bone.getWorldPosition(pVA);
    rig.leftForeArm.bone.getWorldPosition(pVB);
    const spreadFromDown = Math.atan2(Math.hypot(pVB.x - pVA.x, pVB.z - pVA.z), Math.max(0.001, -(pVB.y - pVA.y)));
    rig.armDrop = Math.max(0.0, Math.min(0.85, spreadFromDown - 0.30));
  }
  return rig;
}

function setPlayerBoneOffsets(entry, pitchOff = 0, yawOff = 0, rollOff = 0) {
  if (!entry) return;
  entry.bone.quaternion.copy(entry.restQuat);
  if (rollOff !== 0 && Number.isFinite(rollOff)) {
    pQRoll.setFromAxisAngle(entry.rollAxis, rollOff);
    entry.bone.quaternion.premultiply(pQRoll);
  }
  if (yawOff !== 0 && Number.isFinite(yawOff)) {
    pQYaw.setFromAxisAngle(entry.yawAxis, yawOff);
    entry.bone.quaternion.premultiply(pQYaw);
  }
  if (pitchOff !== 0 && Number.isFinite(pitchOff)) {
    pQPitch.setFromAxisAngle(entry.pitchAxis, pitchOff);
    entry.bone.quaternion.premultiply(pQPitch);
  }
}

// Additive bone offsets applied on top of active mixer pose (breathing, waist twist, banking, hit spring)
function addPlayerBoneOffsets(entry, pitchOff = 0, yawOff = 0, rollOff = 0) {
  if (!entry) return;
  if (rollOff !== 0 && Number.isFinite(rollOff)) {
    pQRoll.setFromAxisAngle(entry.rollAxis, rollOff);
    entry.bone.quaternion.premultiply(pQRoll);
  }
  if (yawOff !== 0 && Number.isFinite(yawOff)) {
    pQYaw.setFromAxisAngle(entry.yawAxis, yawOff);
    entry.bone.quaternion.premultiply(pQYaw);
  }
  if (pitchOff !== 0 && Number.isFinite(pitchOff)) {
    pQPitch.setFromAxisAngle(entry.pitchAxis, pitchOff);
    entry.bone.quaternion.premultiply(pQPitch);
  }
}

function wrapAngleRad(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function stepSpringValue(obj, posKey, velKey, target, stiffness, damping, dt, clampAbs = 0.65) {
  const pos = Number.isFinite(obj[posKey]) ? obj[posKey] : 0;
  const vel = Number.isFinite(obj[velKey]) ? obj[velKey] : 0;
  const acc = (target - pos) * stiffness - vel * damping;
  const nextVel = THREE.MathUtils.clamp(vel + acc * dt, -14, 14);
  const nextPos = THREE.MathUtils.clamp(pos + nextVel * dt, -clampAbs, clampAbs);
  obj[velKey] = nextVel;
  obj[posKey] = nextPos;
}

function resetPlayerRigToRest(rig) {
  if (!rig || !rig.entries) return;
  for (let i = 0; i < rig.entries.length; i++) {
    const entry = rig.entries[i];
    entry.bone.quaternion.copy(entry.restQuat);
    entry.bone.position.copy(entry.restPos);
  }
}

function applyPlayerIdlePose(rig, timeSec = 0) {
  if (!rig || !rig.hasBones) return;
  const drop = rig.armDrop;
  const breath = Math.sin(timeSec * 1.8) * 0.025;
  setPlayerBoneOffsets(rig.spine, -0.02 + breath * 0.4, 0, 0);
  setPlayerBoneOffsets(rig.leftShoulder, 0.01 + breath * 0.25, 0, drop * 0.12);
  setPlayerBoneOffsets(rig.rightShoulder, 0.01 + breath * 0.25, 0, -drop * 0.12);
  setPlayerBoneOffsets(rig.leftArm, 0.02 + breath * 0.5, 0, drop - 0.025);
  setPlayerBoneOffsets(rig.rightArm, 0.02 - breath * 0.5, 0, -drop + 0.025);
  setPlayerBoneOffsets(rig.leftForeArm, 0.04, 0, 0);
  setPlayerBoneOffsets(rig.rightForeArm, 0.04, 0, 0);
  setPlayerBoneOffsets(rig.leftHand, 0, 0, 0);
  setPlayerBoneOffsets(rig.rightHand, 0, 0, 0);
}

// Pose family per equipped weapon: melee guard, pistol aim, long-gun support
function getWeaponPoseClass(id) {
  if (id === 'knife' || id === 'bat') return 'melee';
  if (id === 'pistol') return 'pistol';
  return 'long';
}

function applyWeaponArmPose(rig, poseClass, aiming, walkSwing, slash) {
  if (!rig || !rig.hasBones) return;
  const drop = rig.armDrop;
  if (poseClass === 'melee') {
    // Natural guard: arm low and bent at the side; fast forward slash on attack
    const attacking = slash > 0;
    setPlayerBoneOffsets(rig.leftShoulder, 0.01 - walkSwing * 0.04, 0, drop * 0.12);
    setPlayerBoneOffsets(rig.rightShoulder, 0.05 + (attacking ? slash * 0.16 : 0), 0, -drop * 0.12);
    setPlayerBoneOffsets(rig.rightArm, attacking ? 1.1 + slash * 0.95 : 0.28 + walkSwing * 0.32, 0, -drop + 0.02);
    setPlayerBoneOffsets(rig.rightForeArm, attacking ? 0.48 - slash * 0.18 : 0.42, 0, 0);
    setPlayerBoneOffsets(rig.rightHand, attacking ? -0.32 * slash : 0, 0, 0);
    setPlayerBoneOffsets(rig.leftArm, 0.06 - walkSwing * 0.28, 0, drop - 0.03);
    setPlayerBoneOffsets(rig.leftForeArm, 0.12, 0, 0);
    setPlayerBoneOffsets(rig.leftHand, 0, 0, 0);
    return;
  }
  if (poseClass === 'pistol') {
    // Pistol: one extended arm on aim with a short recoil kick (matches attachWeaponToRig)
    const recoil = Math.min(0.22, recoilPitch) * 1.2;
    if (aiming) {
      setPlayerBoneOffsets(rig.leftShoulder, 0.03, 0, drop * 0.12);
      setPlayerBoneOffsets(rig.rightShoulder, 0.06, 0, -drop * 0.16);
      setPlayerBoneOffsets(rig.rightArm, 1.48 - pitch * 0.7 - recoil, 0, -drop);
      setPlayerBoneOffsets(rig.rightForeArm, 0.18, 0, 0);
      setPlayerBoneOffsets(rig.rightHand, 0, 0, 0);
      setPlayerBoneOffsets(rig.leftArm, 0.28, 0, drop - 0.03);
      setPlayerBoneOffsets(rig.leftForeArm, 0.26, 0, 0);
      setPlayerBoneOffsets(rig.leftHand, 0, 0, 0);
    } else {
      setPlayerBoneOffsets(rig.leftShoulder, 0.01 - walkSwing * 0.03, 0, drop * 0.12);
      setPlayerBoneOffsets(rig.rightShoulder, 0.04, 0, -drop * 0.12);
      setPlayerBoneOffsets(rig.rightArm, 0.42 + walkSwing * 0.16, 0, -drop + 0.02);
      setPlayerBoneOffsets(rig.rightForeArm, 0.34, 0, 0);
      setPlayerBoneOffsets(rig.rightHand, 0, 0, 0);
      setPlayerBoneOffsets(rig.leftArm, 0.05 - walkSwing * 0.26, 0, drop - 0.03);
      setPlayerBoneOffsets(rig.leftForeArm, 0.10, 0, 0);
      setPlayerBoneOffsets(rig.leftHand, 0, 0, 0);
    }
    return;
  }
  // Long guns: both hands close to the chest, aligned with the barrel and sight
  const recoil = Math.min(0.3, recoilPitch) * 1.3;
  const rightArmPitch = aiming ? 1.34 - pitch * 0.6 - recoil : 1.06 + walkSwing * 0.1;
  setPlayerBoneOffsets(rig.leftShoulder, 0.06, 0, drop * 0.12);
  setPlayerBoneOffsets(rig.rightShoulder, 0.1, 0, -drop * 0.16);
  setPlayerBoneOffsets(rig.rightArm, rightArmPitch, 0, -drop);
  setPlayerBoneOffsets(rig.rightForeArm, aiming ? 0.62 : 0.58, 0, 0);
  setPlayerBoneOffsets(rig.rightHand, 0, 0, 0);
  setPlayerBoneOffsets(rig.leftArm, aiming ? 0.62 : 0.48, 0.08, drop - 0.04);
  setPlayerBoneOffsets(rig.leftForeArm, aiming ? 0.42 : 0.34, 0, 0);
  setPlayerBoneOffsets(rig.leftHand, 0, 0, 0);
}

let playerCoastGuardTex = null;
let playerSkinRecolored = false;

function isPlayerHeadUvPixel(x, y) {
  return (
    (x >= 292 && x <= 432 && y >= 80 && y <= 160) ||
    (x >= 280 && x <= 342 && y >= 0 && y <= 40) ||
    (x >= 134 && x <= 408 && y >= 386 && y <= 512) ||
    (x >= 480 && x <= 512 && y >= 412 && y <= 468)
  );
}

function createCoastGuardPlayerTexture(image, aniso) {
  try {
    const w = 512;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const a = d[idx + 3];
        if (a < 10) continue;
        const r = d[idx];
        const g = d[idx + 1];
        const b = d[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (isPlayerHeadUvPixel(x, y)) {
          // Keep face/hair/ears natural & legible with subtle clarity boost
          d[idx] = Math.min(255, Math.round(r * 1.06));
          d[idx + 1] = Math.min(255, Math.round(g * 1.05));
          d[idx + 2] = Math.min(255, Math.round(b * 1.04));
          continue;
        }

        const mx = Math.max(r, g, b);
        const mn = Math.min(r, g, b);
        if (g > 135 && r > 120 && b < 125 && r + g - 2 * b > 78) {
          // High-vis yellow-lime stripes -> crisp Coast Guard rescue amber-gold
          d[idx] = Math.min(255, Math.round(lum * 1.32));
          d[idx + 1] = Math.min(255, Math.round(lum * 1.08));
          d[idx + 2] = Math.min(255, Math.round(lum * 0.30));
        } else if (lum > 170 && mx - mn < 28) {
          // Cool crisp reflective silver strips
          d[idx] = Math.min(255, Math.round(lum * 0.95));
          d[idx + 1] = Math.min(255, Math.round(lum * 1.0));
          d[idx + 2] = Math.min(255, Math.round(lum * 1.06));
        } else if (r > b + 10 && lum > 48) {
          // Muddy beige uniform -> Maritime Coast Guard tactical navy-slate
          d[idx] = Math.min(255, Math.round(lum * 0.38));
          d[idx + 1] = Math.min(255, Math.round(lum * 0.56));
          d[idx + 2] = Math.min(255, Math.round(lum * 0.82));
        } else {
          // Boots, gloves & dark kneepads -> clean tactical dark slate
          d[idx] = Math.min(255, Math.round(r * 0.92));
          d[idx + 1] = Math.min(255, Math.round(g * 0.96));
          d[idx + 2] = Math.min(255, Math.round(b * 1.06));
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = true;
    tex.anisotropy = aniso;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

function applyCoastGuardMaterialToRoot(root, mapTex) {
  if (!root || !mapTex) return;
  root.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    child.material.map = mapTex;
    child.material.color.setHex(0xe6eef7);
    child.material.roughness = 0.76;
    child.material.metalness = 0.05;
    child.material.emissive.setHex(0x0d1b2a);
    child.material.emissiveIntensity = 0.28;
    child.material.needsUpdate = true;
  });
}

function loadPlayerRiggedFbx() {
  try {
    const fbxManager = new THREE.LoadingManager();
    fbxManager.setURLModifier((url) => (/\.(png|jpe?g|tga|bmp|webp)(\?.*)?$/i.test(url) ? TINY_PNG_DATA_URI : url));
    const fbxLoader = new FBXLoader(fbxManager);
    const texLoader = new THREE.TextureLoader();
    const tex = texLoader.load('./assets/textures/player/player.png?v=30', (loadedTex) => {
      const recolored = createCoastGuardPlayerTexture(loadedTex.image, maxAniso);
      if (recolored) {
        playerCoastGuardTex = recolored;
        playerSkinRecolored = true;
        applyCoastGuardMaterialToRoot(playerFbxTemplate, recolored);
        applyCoastGuardMaterialToRoot(playerFbxRoot, recolored);
        if (activeExtrasPreview?.isPlayer) applyCoastGuardMaterialToRoot(activeExtrasPreview.root, recolored);
      }
    });
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = true;
    tex.anisotropy = maxAniso;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;

    fetch('./assets/models/player/player.fbx?v=30')
      .then((res) => {
        if (!res.ok) throw new Error('Player FBX HTTP ' + res.status);
        return res.arrayBuffer();
      })
      .then((buf) => {
        const origWarn = console.warn;
        let obj;
        console.warn = (...args) => {
          if (typeof args[0] === 'string' && args[0].includes('Vertex has more than 4 skinning weights')) return;
          origWarn.apply(console, args);
        };
        try {
          obj = fbxLoader.parse(buf, './assets/models/player/');
        } finally {
          console.warn = origWarn;
        }

        const inner = obj;
        inner.position.set(0, 0, 0);
        inner.rotation.set(0, Math.PI, 0);
        inner.scale.set(1, 1, 1);

        const wrapper = new THREE.Group();
        wrapper.add(inner);
        inner.traverse((child) => {
          if (!child.isMesh) return;
          child.material = new THREE.MeshStandardMaterial({
            map: playerCoastGuardTex || tex,
            color: 0xe6eef7,
            roughness: 0.76,
            metalness: 0.05,
            emissive: new THREE.Color(0x0d1b2a),
            emissiveIntensity: 0.28,
          });
          child.castShadow = !child.isSkinnedMesh;
          child.receiveShadow = true;
          if (child.isSkinnedMesh) child.frustumCulled = false;
        });

        const updSkel = (r) => r.traverse((c) => { if (c.isSkinnedMesh && c.skeleton) c.skeleton.update(); });
        wrapper.updateMatrixWorld(true);
        updSkel(wrapper);
        const box = new THREE.Box3().setFromObject(inner);
        const h = Math.max(0.01, box.max.y - box.min.y);
        inner.scale.setScalar(1.82 / h);
        wrapper.updateMatrixWorld(true);
        updSkel(wrapper);
        const boxScaled = new THREE.Box3().setFromObject(inner);
        const center = boxScaled.getCenter(new THREE.Vector3());
        inner.position.set(-center.x, -boxScaled.min.y, -center.z);
        wrapper.updateMatrixWorld(true);
        updSkel(wrapper);

        playerFbxTemplate = wrapper;
        const clone = SkeletonUtils.clone(wrapper);
        clone.traverse((child) => {
          if (!child.isMesh) return;
          child.material = child.material.clone();
          child.castShadow = !child.isSkinnedMesh;
          child.receiveShadow = true;
          if (child.isSkinnedMesh) child.frustumCulled = false;
        });
        playerFbxRoot = clone;
        playerGroup.add(clone);
        playerRig = buildPlayerRig(clone);
        resetPlayerRigToRest(playerRig);
        initPlayerMixerAndClips();
        attachWeaponToRig(playerRig);
        applyPlayerIdlePose(playerRig);
        for (const m of proceduralBodyMeshes) m.visible = false;
      })
      .catch(() => {
        // Silent fallback to procedural Cold Fear model
      });
  } catch {
    // Silent fallback to procedural Cold Fear model
  }
}

// Motion-capture GLB animations (converted from Kevin Iglesias Basic Motions FREE, zero root motion)
const ANIM_CLIP_NAMES = ['idle', 'walk', 'walk_back', 'strafe_left', 'strafe_right', 'run', 'sprint', 'dodge'];
const KEVIN_TO_MIXAMO = {
  'B-hips': 'mixamorigHips',
  'B-spine': 'mixamorigSpine',
  'B-chest': 'mixamorigSpine2',
  'B-neck': 'mixamorigNeck',
  'B-head': 'mixamorigHead',
  'B-thigh.L': 'mixamorigLeftUpLeg',
  'B-shin.L': 'mixamorigLeftLeg',
  'B-foot.L': 'mixamorigLeftFoot',
  'B-toe.L': 'mixamorigLeftToeBase',
  'B-thigh.R': 'mixamorigRightUpLeg',
  'B-shin.R': 'mixamorigRightLeg',
  'B-foot.R': 'mixamorigRightFoot',
  'B-toe.R': 'mixamorigRightToeBase',
};
const loadedAnimGlbs = {};
let playerMixer = null;
const playerActions = {};
let playerAnimState = null;
let lastMoveF = 0;
let lastMoveR = 0;

function retargetClipToMixamo(srcScene, srcClip, targetRoot, clipName) {
  srcScene.updateMatrixWorld(true);
  targetRoot.updateMatrixWorld(true);

  // Index source bones by both raw and sanitized name (B-thigh.L -> B-thighL in Three.js tracks)
  const srcBoneMap = new Map();
  srcScene.traverse((node) => {
    if (!node.name) return;
    srcBoneMap.set(node.name, node);
    const san = THREE.PropertyBinding.sanitizeNodeName(node.name);
    if (san) srcBoneMap.set(san, node);
  });

  // Map sanitized or raw source key -> canonical Kevin bone name
  const keyToCanonical = new Map();
  for (const k of Object.keys(KEVIN_TO_MIXAMO)) {
    keyToCanonical.set(k, k);
    keyToCanonical.set(THREE.PropertyBinding.sanitizeNodeName(k), k);
  }

  const tgtBoneMap = new Map();
  targetRoot.traverse((node) => {
    if (node.isBone && node.name) tgtBoneMap.set(node.name, node);
  });

  const qAlign = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const tgtRootInv = targetRoot.getWorldQuaternion(new THREE.Quaternion()).invert();
  const srcParW = new THREE.Quaternion();
  const tgtParW = new THREE.Quaternion();
  const qSrcK = new THREE.Quaternion();
  const qOut = new THREE.Quaternion();
  const qPrev = new THREE.Quaternion();
  const tracks = [];

  for (const track of srcClip.tracks) {
    if (!track.name.endsWith('.quaternion')) continue;
    const rawNodeName = track.name.slice(0, track.name.lastIndexOf('.'));
    const canonical = keyToCanonical.get(rawNodeName);
    if (!canonical) continue;
    const tgtName = KEVIN_TO_MIXAMO[canonical];
    const srcBone = srcBoneMap.get(canonical) || srcBoneMap.get(rawNodeName);
    const tgtBone = tgtBoneMap.get(tgtName);
    if (!srcBone || !tgtBone) continue;

    if (srcBone.parent) srcBone.parent.getWorldQuaternion(srcParW);
    else srcParW.identity();
    const pSrc = qAlign.clone().multiply(srcParW);

    if (tgtBone.parent) tgtBone.parent.getWorldQuaternion(tgtParW);
    else tgtParW.identity();
    const pTgt = tgtRootInv.clone().multiply(tgtParW);

    // Exact rest-pose delta transfer: q_out = A * q_src(k) * B
    const matA = pTgt.clone().invert().multiply(pSrc);
    const matB = srcBone.quaternion.clone().invert().multiply(matA.clone().invert()).multiply(tgtBone.quaternion);

    const srcVals = track.values;
    const outVals = new Float32Array(srcVals.length);
    for (let i = 0; i < srcVals.length; i += 4) {
      qSrcK.set(srcVals[i], srcVals[i + 1], srcVals[i + 2], srcVals[i + 3]).normalize();
      qOut.copy(matA).multiply(qSrcK).multiply(matB).normalize();
      if (i > 0 && qPrev.dot(qOut) < 0) {
        qOut.set(-qOut.x, -qOut.y, -qOut.z, -qOut.w);
      }
      qPrev.copy(qOut);
      outVals[i] = qOut.x;
      outVals[i + 1] = qOut.y;
      outVals[i + 2] = qOut.z;
      outVals[i + 3] = qOut.w;
    }

    tracks.push(new THREE.QuaternionKeyframeTrack(`${tgtBone.name}.quaternion`, track.times, outVals));
  }

  return new THREE.AnimationClip(clipName, srcClip.duration, tracks);
}

function attachPlayerAnimClip(name) {
  if (!playerMixer || !playerFbxRoot || !loadedAnimGlbs[name]) return;
  if (playerActions[name]) return;
  const { scene: srcScene, clip: srcClip } = loadedAnimGlbs[name];
  if (playerRig) resetPlayerRigToRest(playerRig);
  const retargeted = retargetClipToMixamo(srcScene, srcClip, playerFbxRoot, name);
  if (!retargeted.tracks.length) return;
  const action = playerMixer.clipAction(retargeted);
  action.clampWhenFinished = false;
  action.setLoop(THREE.LoopRepeat, Infinity);
  playerActions[name] = action;
  if (!playerAnimState && name === 'idle') {
    setPlayerAnimState('idle');
  }
}

function initPlayerMixerAndClips() {
  if (!playerFbxRoot) return;
  if (!playerMixer) playerMixer = new THREE.AnimationMixer(playerFbxRoot);
  for (const name of ANIM_CLIP_NAMES) {
    attachPlayerAnimClip(name);
  }
  if (!playerAnimState && playerActions.idle) {
    setPlayerAnimState('idle');
  }
}

function setPlayerAnimState(desiredName) {
  if (!playerMixer) return;
  const chosen = playerActions[desiredName]
    ? desiredName
    : playerActions.walk && desiredName !== 'idle'
    ? 'walk'
    : playerActions.idle
    ? 'idle'
    : null;
  if (!chosen || chosen === playerAnimState) return;
  const next = playerActions[chosen];
  const prev = playerAnimState ? playerActions[playerAnimState] : null;
  next.enabled = true;
  next.reset();
  next.setEffectiveTimeScale(chosen === 'dodge' ? 1.4 : 1.0);
  next.setEffectiveWeight(1.0);
  next.play();
  if (prev && prev !== next) {
    prev.crossFadeTo(next, 0.2, false);
  }
  playerAnimState = chosen;
}

function loadPlayerAnimations() {
  try {
    const loader = new GLTFLoader();
    for (const name of ANIM_CLIP_NAMES) {
      loader.load(
        `./assets/animations/${name}.glb?v=12`,
        (gltf) => {
          const clip = gltf.animations?.[0];
          if (!clip) return;
          loadedAnimGlbs[name] = { scene: gltf.scene, clip };
          attachPlayerAnimClip(name);
        },
        undefined,
        () => {
          // Silent fallback to procedural rig animation
        }
      );
    }
  } catch {
    // Silent fallback
  }
}
loadPlayerRiggedFbx();
loadPlayerAnimations();

// Weapon aligned so that when rightArmPivot rotates +PI/2 forward, gun barrel points straight along -Z
const weaponGroup = new THREE.Group();
weaponGroup.position.set(0, -0.54, 0.02);
weaponGroup.rotation.x = -Math.PI / 2;
rightArmPivot.add(weaponGroup);
const bladeMat = new THREE.MeshStandardMaterial({ color: 0xdce3ea, roughness: 0.18, metalness: 0.95 });
const steelBrightMat = new THREE.MeshStandardMaterial({ color: 0x7a8796, roughness: 0.28, metalness: 0.88 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x5b3a21, roughness: 0.78 });
const gripMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.85, metalness: 0.15 });
const sightDotMat = new THREE.MeshBasicMaterial({ color: 0x38d964 });
// Per-weapon local calibration inside weaponGroup (grip at origin, barrel along -Z)
const WEAPON_MOUNTS = {
  knife: { pos: [0, 0, 0], rot: [0, 0, 0] },
  pistol: { pos: [0, 0.01, 0], rot: [0, 0, 0] },
  shotgun: { pos: [0, 0.0, 0.02], rot: [0, 0, 0] },
  smg: { pos: [0, 0.0, 0.02], rot: [0, 0, 0] },
  bat: { pos: [0, 0, -0.02], rot: [0, 0, 0] },
  rifle: { pos: [0, 0.0, 0.02], rot: [0, 0, 0] },
};
const WEAPON_GLB_PATHS = {
  pistol: './assets/models/weapons/pistol.glb',
  shotgun: './assets/models/weapons/shotgun.glb',
  smg: './assets/models/weapons/smg.glb',
  rifle: './assets/models/weapons/rifle.glb',
};
const WEAPON_GLB_LENGTH = { pistol: 0.27, shotgun: 0.88, smg: 0.5, rifle: 0.86 };
const weaponModels = {};
for (const id of WEAPON_ORDER) {
  weaponModels[id] = new THREE.Group();
  weaponModels[id].visible = id === 'pistol';
  weaponGroup.add(weaponModels[id]);
}
let weaponAttachedToHand = false;
// Pistola: slide polido, corpo fosco, cano, empunhadura, guarda-mato e mira
addPlayerMesh(weaponModels.pistol, new THREE.BoxGeometry(0.08, 0.07, 0.34), steelBrightMat, 0, 0.025, -0.14, false);
addPlayerMesh(weaponModels.pistol, new THREE.BoxGeometry(0.076, 0.05, 0.3), gunMat, 0, -0.02, -0.12, false);
addPlayerMesh(weaponModels.pistol, new THREE.CylinderGeometry(0.018, 0.018, 0.08, 8), gunMat, 0, 0.025, -0.33, false).rotation.x = Math.PI / 2;
addPlayerMesh(weaponModels.pistol, new THREE.BoxGeometry(0.068, 0.15, 0.085), gripMat, 0, -0.1, -0.01, false).rotation.x = -0.18;
addPlayerMesh(weaponModels.pistol, new THREE.BoxGeometry(0.022, 0.04, 0.09), gunMat, 0, -0.05, -0.09, false);
addPlayerMesh(weaponModels.pistol, new THREE.BoxGeometry(0.018, 0.018, 0.02), sightDotMat, 0, 0.068, -0.28, false);
// Faca: lâmina chanfrada de aço, guarda, cabo de madeira e pomo metálico
addPlayerMesh(weaponModels.knife, new THREE.BoxGeometry(0.02, 0.055, 0.24), bladeMat, 0, 0, -0.2, false);
addPlayerMesh(weaponModels.knife, new THREE.ConeGeometry(0.032, 0.1, 4), bladeMat, 0, 0, -0.36, false).rotation.x = -Math.PI / 2;
addPlayerMesh(weaponModels.knife, new THREE.BoxGeometry(0.055, 0.085, 0.022), steelBrightMat, 0, 0, -0.075, false);
addPlayerMesh(weaponModels.knife, new THREE.BoxGeometry(0.044, 0.058, 0.125), woodMat, 0, 0, 0.0, false);
addPlayerMesh(weaponModels.knife, new THREE.BoxGeometry(0.048, 0.062, 0.022), steelBrightMat, 0, 0, 0.072, false);
// Shotgun: receptor, cano + tubo de munição, guarda-mão e coronha de madeira, massa de mira
addPlayerMesh(weaponModels.shotgun, new THREE.CylinderGeometry(0.024, 0.024, 0.72, 8), steelBrightMat, 0, 0.025, -0.34, false).rotation.x = Math.PI / 2;
addPlayerMesh(weaponModels.shotgun, new THREE.CylinderGeometry(0.02, 0.02, 0.56, 8), gunMat, 0, -0.022, -0.27, false).rotation.x = Math.PI / 2;
addPlayerMesh(weaponModels.shotgun, new THREE.BoxGeometry(0.082, 0.075, 0.22), woodMat, 0, -0.036, -0.25, false);
addPlayerMesh(weaponModels.shotgun, new THREE.BoxGeometry(0.082, 0.115, 0.22), gunMat, 0, 0, -0.02, false);
addPlayerMesh(weaponModels.shotgun, new THREE.BoxGeometry(0.062, 0.11, 0.28), woodMat, 0, -0.035, 0.21, false).rotation.x = -0.08;
addPlayerMesh(weaponModels.shotgun, new THREE.SphereGeometry(0.015, 6, 6), sightDotMat, 0, 0.056, -0.66, false);
// SMG: receptor compacto, protetor de cano, carregador longo, coronha dobrável e trilho/mira
addPlayerMesh(weaponModels.smg, new THREE.BoxGeometry(0.082, 0.115, 0.42), gunMat, 0, 0, -0.14, false);
addPlayerMesh(weaponModels.smg, new THREE.BoxGeometry(0.055, 0.028, 0.26), steelBrightMat, 0, 0.068, -0.14, false);
addPlayerMesh(weaponModels.smg, new THREE.BoxGeometry(0.018, 0.02, 0.022), sightDotMat, 0, 0.09, -0.24, false);
addPlayerMesh(weaponModels.smg, new THREE.CylinderGeometry(0.026, 0.026, 0.18, 8), steelBrightMat, 0, 0.012, -0.43, false).rotation.x = Math.PI / 2;
addPlayerMesh(weaponModels.smg, new THREE.BoxGeometry(0.048, 0.25, 0.068), gripMat, 0, -0.16, -0.11, false).rotation.x = 0.08;
addPlayerMesh(weaponModels.smg, new THREE.BoxGeometry(0.058, 0.14, 0.072), gripMat, 0, -0.105, 0.045, false);
addPlayerMesh(weaponModels.smg, new THREE.BoxGeometry(0.03, 0.03, 0.2), steelBrightMat, 0, 0.025, 0.16, false);
// Bastão: madeira com ponteira e fita metálica (fallback procedural; não há melee no pacote)
addPlayerMesh(weaponModels.bat, new THREE.CylinderGeometry(0.032, 0.021, 0.6, 8), woodMat, 0, 0, -0.22, false).rotation.x = Math.PI / 2;
addPlayerMesh(weaponModels.bat, new THREE.SphereGeometry(0.036, 8, 8), woodMat, 0, 0, -0.52, false);
addPlayerMesh(weaponModels.bat, new THREE.CylinderGeometry(0.024, 0.024, 0.08, 8), steelBrightMat, 0, 0, -0.58, false).rotation.x = Math.PI / 2;
addPlayerMesh(weaponModels.bat, new THREE.CylinderGeometry(0.025, 0.025, 0.12, 8), gripMat, 0, 0, 0.02, false).rotation.x = Math.PI / 2;
// Rifle (metralhadora): receptor, cano, guarda-mão, coronha, carregador e mira (fallback procedural)
addPlayerMesh(weaponModels.rifle, new THREE.BoxGeometry(0.07, 0.1, 0.44), gunMat, 0, 0, -0.12, false);
addPlayerMesh(weaponModels.rifle, new THREE.CylinderGeometry(0.016, 0.016, 0.42, 8), steelBrightMat, 0, 0.02, -0.5, false).rotation.x = Math.PI / 2;
addPlayerMesh(weaponModels.rifle, new THREE.BoxGeometry(0.06, 0.075, 0.3), gripMat, 0, -0.005, -0.36, false);
addPlayerMesh(weaponModels.rifle, new THREE.BoxGeometry(0.055, 0.12, 0.22), gripMat, 0, -0.01, 0.2, false);
addPlayerMesh(weaponModels.rifle, new THREE.BoxGeometry(0.045, 0.2, 0.07), gripMat, 0, -0.14, -0.1, false).rotation.x = 0.12;
addPlayerMesh(weaponModels.rifle, new THREE.BoxGeometry(0.02, 0.025, 0.4), steelBrightMat, 0, 0.062, -0.2, false);
addPlayerMesh(weaponModels.rifle, new THREE.BoxGeometry(0.018, 0.02, 0.022), sightDotMat, 0, 0.085, -0.36, false);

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

// Attach the weapon group directly to the right-hand bone so it never leaves the hand
// during walk, run, aim, dodge or reload. Falls back to the procedural arm pivot.
function attachWeaponToRig(rig) {
  if (!rig || !rig.hasBones || !rig.rightHand) return;
  const hand = rig.rightHand.bone;
  // Calibrate in aim pose so the weapon points forward (-Z) in player space.
  // Must match the pistol aiming chain in applyWeaponArmPose (pitch=0, recoil=0).
  const drop = rig.armDrop;
  setPlayerBoneOffsets(rig.rightShoulder, 0.06, 0, -drop * 0.16);
  setPlayerBoneOffsets(rig.rightArm, 1.48, 0, -drop);
  setPlayerBoneOffsets(rig.rightForeArm, 0.18, 0, 0);
  setPlayerBoneOffsets(rig.rightHand, 0, 0, 0);
  playerGroup.updateMatrixWorld(true);
  const worldQ = hand.getWorldQuaternion(new THREE.Quaternion());
  const pgQInv = playerGroup.getWorldQuaternion(new THREE.Quaternion()).invert();
  const handQ = pgQInv.clone().multiply(worldQ);
  const handQInv = handQ.clone().invert();
  const desiredQ = new THREE.Quaternion();
  const localQ = handQInv.clone().multiply(desiredQ);
  const localPos = new THREE.Vector3(0, 0.02, -0.03).applyQuaternion(handQInv);
  if (weaponGroup.parent) weaponGroup.parent.remove(weaponGroup);
  weaponGroup.position.copy(localPos);
  weaponGroup.quaternion.copy(localQ);
  weaponGroup.scale.setScalar(1);
  hand.add(weaponGroup);
  weaponAttachedToHand = true;
  applyWeaponModel();
}

// Mount a loaded GLB gun: align grip socket to origin and muzzle socket to -Z, matte finish
function mountWeaponGlb(id, srcScene) {
  const target = weaponModels[id];
  if (!target) return;
  const holder = new THREE.Group();
  holder.add(srcScene);
  srcScene.updateMatrixWorld(true);
  let gripNode = null;
  let muzzleNode = null;
  srcScene.traverse((n) => {
    if (/socket_grip/i.test(n.name)) gripNode = n;
    else if (/socket_muzzle/i.test(n.name)) muzzleNode = n;
  });
  const pGrip = new THREE.Vector3();
  const pMuzzle = new THREE.Vector3();
  if (gripNode && muzzleNode) {
    gripNode.getWorldPosition(pGrip);
    muzzleNode.getWorldPosition(pMuzzle);
  } else {
    const box = new THREE.Box3().setFromObject(srcScene);
    const c = box.getCenter(new THREE.Vector3());
    pGrip.set(c.x, c.y, box.max.z);
    pMuzzle.set(c.x, c.y, box.min.z);
  }
  const dir = pMuzzle.clone().sub(pGrip);
  let dist = dir.length();
  if (dist < 1e-4) {
    dir.set(0, 0, -1);
    dist = 1;
  } else {
    dir.normalize();
  }
  const q = new THREE.Quaternion().setFromUnitVectors(dir, new THREE.Vector3(0, 0, -1));
  const s = (WEAPON_GLB_LENGTH[id] || 0.5) / dist;
  const inner = new THREE.Group();
  inner.add(srcScene);
  inner.quaternion.copy(q);
  inner.scale.setScalar(s);
  inner.position.copy(pGrip.clone().applyQuaternion(q).multiplyScalar(s).negate());
  holder.add(inner);
  srcScene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    o.receiveShadow = true;
    o.frustumCulled = false;
    const old = o.material;
    const map = old && old.map ? old.map : null;
    if (map && THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    o.material = new THREE.MeshStandardMaterial({
      map,
      color: map ? 0xffffff : old && old.color ? old.color.getHex() : 0x8a8f96,
      roughness: 0.82,
      metalness: 0.22,
      emissive: 0x000000,
    });
  });
  // Hide procedural fallback geometry once the GLB model is mounted
  for (const child of target.children) child.visible = false;
  target.add(holder);
}

function loadWeaponModels() {
  try {
    const loader = new GLTFLoader();
    const loadOne = (id, path) => {
      if (!path) return;
      loader.load(
        `${path}?v=30`,
        (gltf) => {
          try {
            mountWeaponGlb(id, gltf.scene);
          } catch {
            // Keep procedural fallback
          }
        },
        undefined,
        () => {
          // Keep procedural fallback
        }
      );
    };
    fetch('./assets/models/manifest.json?v=30')
      .then((res) => (res.ok ? res.json() : null))
      .then((manifest) => {
        const paths = manifest?.weapons || {};
        for (const id of Object.keys(WEAPON_GLB_PATHS)) loadOne(id, paths[id] || WEAPON_GLB_PATHS[id]);
      })
      .catch(() => {
        for (const id of Object.keys(WEAPON_GLB_PATHS)) loadOne(id, WEAPON_GLB_PATHS[id]);
      });
  } catch {
    // Keep procedural fallback
  }
}
loadWeaponModels();

// Pre-allocated pooled tracers & sparks (zero geometry/material creation or disposal during combat)
const TRACER_POOL_SIZE = 12;
const SPARK_POOL_SIZE = 24;
const tracers = [];
const sparks = [];
let tracerCursor = 0;
let sparkCursor = 0;
const tracerSharedMat = new THREE.LineBasicMaterial({ color: 0xffe082, transparent: true, opacity: 0.95 });
const sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });

for (let i = 0; i < TRACER_POOL_SIZE; i++) {
  const positions = new Float32Array(6);
  const geo = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(positions, 3);
  attr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr);
  const line = new THREE.Line(geo, tracerSharedMat);
  line.visible = false;
  line.frustumCulled = false;
  scene.add(line);
  tracers.push({ line, positions, attr, life: 0 });
}
for (let i = 0; i < SPARK_POOL_SIZE; i++) {
  const mesh = new THREE.Mesh(sparkGeo, sparkMat);
  mesh.visible = false;
  scene.add(mesh);
  sparks.push({ mesh, life: 0 });
}

function spawnTracer(start, end) {
  const t = tracers[tracerCursor];
  tracerCursor = (tracerCursor + 1) % TRACER_POOL_SIZE;
  t.positions[0] = start.x;
  t.positions[1] = start.y;
  t.positions[2] = start.z;
  t.positions[3] = end.x;
  t.positions[4] = end.y;
  t.positions[5] = end.z;
  t.attr.needsUpdate = true;
  t.line.visible = true;
  t.life = 0.07;
}

function spawnSpark(pos) {
  const s = sparks[sparkCursor];
  sparkCursor = (sparkCursor + 1) % SPARK_POOL_SIZE;
  s.mesh.position.copy(pos);
  s.mesh.visible = true;
  s.life = 0.14;
}

// ---------------------------------------------------------------------------
// World Pickups (Items, Notes, Medkits, Ammo) — reused across resets, zero PointLights
// ---------------------------------------------------------------------------
const pickups = [];
const pickupRingGeo = new THREE.RingGeometry(0.22, 0.33, 16);
const pickupRingMatCache = new Map();
function getPickupRingMat(hex) {
  let m = pickupRingMatCache.get(hex);
  if (!m) {
    m = new THREE.MeshBasicMaterial({
      color: hex,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    pickupRingMatCache.set(hex, m);
  }
  return m;
}
// Per-run randomization state (safeCode + non-critical pickup positions)
let runState = {
  safeCode: generateSafeCode(),
  pickupPositions: null,
};
const pickupProbePos = new THREE.Vector3();

function applyPickupPositions(positionsMap) {
  const code = typeof runState.safeCode === 'string' && /^\d{4}$/.test(runState.safeCode) ? runState.safeCode : '4827';
  const baseSpecs = createWorldItemSpecs();
  const baseById = new Map(baseSpecs.map((s) => [s.id, s]));
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    if (p.id === 'pickup_note_1') p.label = `NOTA 1 (${code.slice(0, 2)}__)`;
    if (p.id === 'pickup_note_2') p.label = `NOTA 2 (__${code.slice(2, 4)})`;
    if (p.type === 'weapon' || p.type === 'item') continue;
    const saved = positionsMap && positionsMap[p.id];
    const base = baseById.get(p.id);
    const tx = saved && Number.isFinite(saved.x) ? saved.x : base ? base.x : p.x;
    const ty = saved && Number.isFinite(saved.y) ? saved.y : base ? base.y || 0 : p.y || 0;
    const tz = saved && Number.isFinite(saved.z) ? saved.z : base ? base.z : p.z;
    pickupProbePos.set(tx, ty, tz);
    shipMap.resolveHorizontalCollision(pickupProbePos, 0.35);
    const floorY = shipMap.getFloorHeight(pickupProbePos.x, pickupProbePos.z, ty);
    p.x = pickupProbePos.x;
    p.y = Number.isFinite(floorY) ? floorY : ty;
    p.z = pickupProbePos.z;
    p.mesh.position.set(p.x, p.y, p.z);
  }
}

function buildPickups() {
  if (pickups.length > 0) {
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      p.collected = false;
      p.mesh.visible = true;
      p.mesh.rotation.y = 0;
    }
    if (!runState.pickupPositions) {
      const rand = randomizePickupPositions(createWorldItemSpecs(), null);
      runState.pickupPositions = rand.positionsMap;
    }
    applyPickupPositions(runState.pickupPositions);
    return;
  }

  const rand = randomizePickupPositions(createWorldItemSpecs(), runState.pickupPositions);
  runState.pickupPositions = rand.positionsMap;

  for (const spec of rand.specs) {
    const group = new THREE.Group();
    group.position.set(spec.x, spec.y || 0, spec.z);

    if (spec.type === 'medkit') {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.16, 0.34),
        new THREE.MeshStandardMaterial({ color: 0x9aa6b0, roughness: 0.82, metalness: 0.12 })
      );
      box.position.y = 0.09;
      group.add(box);
      const redMat = new THREE.MeshBasicMaterial({ color: 0xd92626 });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.055), redMat);
      c1.position.y = 0.18;
      group.add(c1);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.18), redMat);
      c2.position.y = 0.18;
      group.add(c2);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), steelBrightMat);
      handle.position.set(0, 0.11, 0.18);
      group.add(handle);
      for (const lx of [-0.14, 0.14]) {
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.03), steelBrightMat);
        clasp.position.set(lx, 0.13, 0.175);
        group.add(clasp);
      }
    } else if (spec.type === 'ammo') {
      const baseColor = spec.ammoFor === 'shotgun' ? 0xb53438 : spec.ammoFor === 'smg' ? 0xc28e1e : 0x3f7d3a;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.19, 0.24),
        new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.5, metalness: 0.52 })
      );
      box.position.y = 0.1;
      group.add(box);
      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(0.41, 0.045, 0.27),
        new THREE.MeshStandardMaterial({ color: 0x2c343d, roughness: 0.44, metalness: 0.68 })
      );
      lid.position.y = 0.21;
      group.add(lid);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.035, 0.25), new THREE.MeshBasicMaterial({ color: spec.color }));
      stripe.position.y = 0.11;
      group.add(stripe);
    } else if (spec.type === 'weapon') {
      const wMat = new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: 0.34,
        metalness: 0.72,
        emissive: spec.color,
        emissiveIntensity: 0.18,
      });
      const longGun = spec.weaponId === 'shotgun' || spec.weaponId === 'rifle';
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, longGun ? 0.42 : 0.44), gunMat);
      body.position.y = 0.24;
      group.add(body);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, longGun ? 0.6 : 0.26, 8), steelBrightMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.26, longGun ? -0.36 : -0.29);
      group.add(barrel);
      const accent = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.055, longGun ? 0.24 : 0.2), wMat);
      accent.position.set(0, 0.21, longGun ? -0.22 : -0.05);
      group.add(accent);
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.075), gripMat);
      mag.position.set(0, 0.11, longGun ? 0.06 : -0.06);
      group.add(mag);
      if (longGun) {
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.28), woodMat);
        stock.position.set(0, 0.2, 0.31);
        group.add(stock);
      }
    } else if (spec.type === 'armor') {
      const vestMat = new THREE.MeshStandardMaterial({
        color: 0x3b6e8c,
        map: charTex.kevlarArmor.map,
        bumpMap: charTex.kevlarArmor.bumpMap,
        bumpScale: 0.028,
        roughness: 0.55,
        metalness: 0.38,
      });
      const plateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.46, metalness: 0.62 });
      const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.44, 10), vestMat);
      vest.scale.set(1.15, 1.0, 0.58);
      vest.position.y = 0.31;
      group.add(vest);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.06), plateMat);
      plate.position.set(0, 0.33, -0.115);
      group.add(plate);
      const strapL = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.12, 3, 6), vestMat);
      strapL.position.set(-0.14, 0.57, 0);
      group.add(strapL);
      const strapR = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.12, 3, 6), vestMat);
      strapR.position.set(0.14, 0.57, 0);
      group.add(strapR);
    } else if (spec.itemId?.startsWith('fuse_')) {
      const copperMat = new THREE.MeshStandardMaterial({ color: 0xb87333, roughness: 0.28, metalness: 0.88 });
      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.072, 0.26, 12),
        new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.color, emissiveIntensity: 0.55, roughness: 0.22 })
      );
      core.position.y = 0.2;
      group.add(core);
      for (const dy of [-0.155, 0.155]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 12), copperMat);
        cap.position.y = 0.2 + dy;
        group.add(cap);
      }
    } else if (spec.itemId === 'maint_card' || spec.itemId === 'bridge_card') {
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.028, 0.23),
        new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.color, emissiveIntensity: 0.28, roughness: 0.28, metalness: 0.55 })
      );
      card.position.y = 0.02;
      group.add(card);
      const chip = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.036, 0.06),
        new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.25, metalness: 0.9 })
      );
      chip.position.set(-0.09, 0.02, 0.02);
      group.add(chip);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.034, 0.04), gripMat);
      stripe.position.set(0, 0.02, -0.07);
      group.add(stripe);
    } else {
      const geo = spec.itemId?.startsWith('note_')
        ? new THREE.BoxGeometry(0.34, 0.025, 0.44)
        : new THREE.BoxGeometry(0.34, 0.04, 0.24);
      const mat = new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 0.22,
        roughness: 0.42,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.y = 0.02;
      group.add(m);
    }

    // Emissive floor ring accent (zero PointLights so collecting never triggers shader recompile)
    if (spec.type === 'item' || spec.type === 'weapon' || spec.type === 'armor') {
      const ring = new THREE.Mesh(pickupRingGeo, getPickupRingMat(spec.color));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.025;
      group.add(ring);
    }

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
    fromPos: [0, 3.4, 41],
    toPos: [-8, 8.5, 32],
    fromLook: [0, 2.2, 12],
    toLook: [0, 6.2, -16],
  },
  {
    caption: 'Seu bote atracou na popa escura. Os tanques criogênicos rangem acima dos corredores alagados.',
    fromPos: [-12, 9.2, 24],
    toPos: [-4.5, 3.6, 29],
    fromLook: [0, 6.0, -20],
    toLook: [0, 1.6, 16],
  },
  {
    caption: 'Entre no casco. Religar a energia e chegar à Sala do Capitão é a única saída.',
    fromPos: [3.2, 2.8, 22],
    toPos: [0.8, 2.1, 29.5],
    fromLook: [0, 1.6, 10],
    toLook: [0, 1.6, 18],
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
let bossCutsceneActive = false;
let bossCutsceneElapsed = 0;
let bossCutscenePlayed = false;
let bossBreachTriggered = false;
let bossRoar2Triggered = false;
let bossCaptionSwitched = false;
const BOSS_CUTSCENE_DURATION = 5.4;
const _bossCamPos = new THREE.Vector3();
const _bossLookAt = new THREE.Vector3();
const _bossEndCamPos = new THREE.Vector3();
const _bossEndLook = new THREE.Vector3();
const reactedIds = new Set();

function reactOnce(id, text, ms = 3600) {
  if (reactedIds.has(id) || radioIntroActive) return;
  reactedIds.add(id);
  audio.playRadioDialogue?.(id, { radioEffect: false });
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
  audio.playRadioDialogue?.('intro_1');
  ui.showStorySubtitle(RADIO_INTRO_LINES[0], 3500);
}

function stopRadioIntro(withSquelch = false) {
  if (!radioIntroActive) return;
  radioIntroActive = false;
  radioIntroIndex = 0;
  radioIntroTimer = 0;
  audio.stopRadioDialogue?.();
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
const ownedWeapons = new Set(['knife', 'bat', 'pistol']);
const weaponAmmo = {
  pistol: { mag: MAX_AMMO, reserve: INITIAL_RESERVE_AMMO },
  shotgun: { mag: 0, reserve: 0 },
  smg: { mag: 0, reserve: 0 },
  rifle: { mag: 0, reserve: 0 },
};
let reloadTotal = RELOAD_TIME;
let leftHeld = false;
let gamepadFireHeld = false;
let knifeSwingTimer = 0;
let mouseAiming = false;
let gamepadAiming = false;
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
let currentEnvZone = null;
let coldOverlay = 0;
let steamHitCooldown = 0;
let isIndoors = false;
let rainActive = true;
let lastHitType = null;
let bodyHits = 0;
let headHits = 0;

let yaw = 0;
let pitch = 0.06;
let lowerBodyYaw = 0;
let prevCameraYaw = 0;
let torsoTwistYaw = 0;
let bodyBankRoll = 0;
const playerHitSpring = { pitch: 0, vPitch: 0, roll: 0, vRoll: 0, headPitch: 0, vHeadPitch: 0 };
let recoilPitch = 0;
let walkCycle = 0;
let playerActualSpeed = 0;
let footstepTimer = 0;
let shipTime = 0;
let shipRollDeg = 0;
let currentFov = 60;
let pointerLocked = false;
let intentionalPointerUnlock = false;
let intentionalUnlockResetTimer = null;
let lastEscapePauseMs = 0;
let tutorialPendingIntro = false;
let tutorialFromPause = false;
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

function applyPlayerDamage(dmg, { useArmor = true, playSound = true } = {}) {
  if (gameOver || missionComplete || paused || introActive || bossCutsceneActive || ui.isMapOpen() || !started || godMode || dodgeTimer > 0) return;
  let remaining = dmg;
  if (useArmor && armor > 0) {
    const armorAbsorb = Math.min(armor, Math.round(dmg * 0.6));
    armor = Math.max(0, armor - armorAbsorb);
    remaining = Math.max(0, dmg - armorAbsorb);
  }
  playerHP = Math.max(0, playerHP - remaining);
  damageFlashTimer = 0.35;
  const hitScale = Math.min(1, Math.max(0.25, dmg / 20));
  playerHitSpring.vPitch = Math.min(14, playerHitSpring.vPitch + 4.2 + hitScale * 3.8);
  playerHitSpring.vRoll = THREE.MathUtils.clamp(playerHitSpring.vRoll + (Math.random() < 0.5 ? -1 : 1) * (2.2 + hitScale * 2.4), -12, 12);
  playerHitSpring.vHeadPitch = Math.min(14, playerHitSpring.vHeadPitch + 5.0 + hitScale * 4.2);
  const absorbedRatio = dmg > 0 ? (dmg - remaining) / dmg : 0;
  const shakeScale = 1 - absorbedRatio * 0.45;
  triggerShake(Math.min(0.14, 0.045 + remaining * 0.004) * shakeScale, 0.22);
  if (playSound) audio.playPlayerDamage();
  if (playerHP <= 0) {
    gameOver = true;
    isAiming = false;
    exitPointerLockSafe();
    ui.showGameOver(true);
  }
}

// Enemies
const enemyManager = createEnemyManager({
  THREE,
  scene,
  shootables,
  resolveHorizontalCollision: shipMap.resolveHorizontalCollision,
  hasLineOfSight: shipMap.hasLineOfSight,
  getFloorHeight: shipMap.getFloorHeight,
  onPlayerDamage: (dmg) => applyPlayerDamage(dmg),
  onParasiteAlert: () => audio.playParasiteScreech(),
  onEnemySound: (kind, type, dist, pan) => audio.playEnemySound(kind, type, dist, pan),
});
enemyManager.setDifficulty(difficultyPreset);

// UI
const ui = createUI({
  controls: controlSettings,
  difficulty,
  qaMode,
  onStart: () => {
    audio.ensure();
    resetGame();
    enemyManager.setDifficulty(difficultyPreset);
    started = true;
    paused = false;
    ui.showStartMenu(false);
    ui.showPauseMenu(false);
    openTutorialOverlay({ preIntro: true, fromPause: false });
  },
  onContinue: () => {
    const latest = getLatestSaveSlot();
    if (latest) loadGameFromSlot(latest.slotId);
  },
  onSaveToSlot: (slotId) => saveGameToSlot(slotId, false),
  onLoadFromSlot: (slotId) => loadGameFromSlot(slotId),
  onDeleteSlot: (slotId) => {
    deleteSlotData(slotId);
    ui.refreshContinueButton?.();
  },
  onOpenExtras: () => openExtras(),
  onCloseExtras: () => closeExtras(),
  onExtrasStep: (dir) => stepExtras(dir),
  onDismissUpdate: () => {
    dismissedUpdateKey = pendingUpdateKey;
  },
  onSkipIntro: () => {
    if (bossCutsceneActive) finishBossCutscene();
    else finishIntro();
  },
  onOpenTutorial: () => openTutorialOverlay({ preIntro: false, fromPause: true }),
  onCloseTutorial: () => closeTutorialOverlay(),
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
  onMenuHover: () => audio.playMenuHover?.(),
  onMenuClick: () => audio.playMenuClick?.(),
  onGraphicsChange: (nextGfx) => {
    graphicsSettings.quality = nextGfx.quality;
    graphicsSettings.shipBob = nextGfx.shipBob;
    if (typeof nextGfx.hudHidden === 'boolean') {
      graphicsSettings.hudHidden = nextGfx.hudHidden;
    }
    if (Number.isFinite(nextGfx.brightness)) {
      graphicsSettings.brightness = Math.min(1.6, Math.max(0.7, nextGfx.brightness));
    }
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
    autoSaveMilestone();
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
    autoSaveMilestone();
  },
});

ui.syncSettingsUI(audio.getSettings(), graphicsSettings);
ui.setRunSafeCode?.(runState.safeCode);
applyPickupPositions(runState.pickupPositions);

// ---------------------------------------------------------------------------
// Save / Load System (Autosave + 3 Manual Slots, localStorage try/catch)
// ---------------------------------------------------------------------------
let lastAutoSaveMs = 0;

function serializeGameState() {
  saveActiveAmmo();
  const doorsState = {};
  for (const [doorId, d] of Object.entries(shipMap.doors)) {
    doorsState[doorId] = { locked: Boolean(d.locked), open: Boolean(d.open) };
  }
  const collectedPickups = pickups.filter((p) => p.collected).map((p) => p.id);
  return {
    version: 'v18.1',
    timestamp: Date.now(),
    difficulty,
    runState: {
      safeCode: runState.safeCode,
      pickupPositions: runState.pickupPositions ? { ...runState.pickupPositions } : null,
    },
    sector: currentSector,
    floor: getFloorLevel(playerGroup.position.y),
    player: {
      x: Number(playerGroup.position.x.toFixed(3)),
      y: Number(playerGroup.position.y.toFixed(3)),
      z: Number(playerGroup.position.z.toFixed(3)),
      yaw: Number(yaw.toFixed(4)),
      pitch: Number(pitch.toFixed(4)),
      hp: Math.max(1, Math.round(playerHP)),
      armor: Math.max(0, Math.round(armor)),
      stamina: Math.max(0, Math.round(stamina)),
    },
    weapons: {
      owned: WEAPON_ORDER.filter((id) => ownedWeapons.has(id)),
      active: weapon,
      ammo: Math.max(0, Math.round(ammo)),
      reserveAmmo: Math.max(0, Math.round(reserveAmmo)),
      weaponAmmo: JSON.parse(JSON.stringify(weaponAmmo)),
    },
    inventory: Array.from(inventory),
    visitedSectors: Array.from(visitedSectors),
    collectedPickups,
    doors: doorsState,
    flags: {
      safeUnlocked: Boolean(safeUnlocked),
      fusesInstalled: Boolean(fusesInstalled),
      generatorActive: Boolean(generatorActive),
      bridgeUnlocked: Boolean(bridgeUnlocked),
      extractionReady: Boolean(extractionReady),
      heliActive: Boolean(heliActive),
      heliProgress: Number(heliProgress.toFixed(3)),
      delayedSpawnCount,
      bossDefeated: Boolean(bossDefeatedNotified),
      bossCutscenePlayed: Boolean(bossCutscenePlayed),
    },
    stats: {
      timeSec: Number(stats.timeSec.toFixed(1)),
      shots: stats.shots,
      hits: stats.hits,
      headshots: stats.headshots,
      kills: stats.kills,
      itemsFound: stats.itemsFound,
    },
  };
}

function saveGameToSlot(slotId, isAuto = false) {
  if (!started || gameOver || missionComplete || introActive) return false;
  if (isAuto && qaMode) return false;
  if (isAuto) {
    const nowMs = Date.now();
    if (nowMs - lastAutoSaveMs < 8000) return false;
    lastAutoSaveMs = nowMs;
  }
  const payload = serializeGameState();
  saveSlotData(slotId, payload);
  ui.refreshContinueButton?.();
  if (isAuto) {
    ui.showFeedback('AUTO-SALVO', 'info', 900);
  }
  return true;
}

let pendingAutoSaveTimer = null;

function autoSaveMilestone() {
  if (pendingAutoSaveTimer) clearTimeout(pendingAutoSaveTimer);
  pendingAutoSaveTimer = setTimeout(() => {
    pendingAutoSaveTimer = null;
    saveGameToSlot('autosave', true);
  }, 40);
}

function loadGameFromSlot(slotId) {
  const all = loadAllSaves();
  const data = all[slotId];
  if (!data || !data.player) return false;

  if (data.difficulty && DIFFICULTY_PRESETS[data.difficulty]) {
    difficulty = data.difficulty;
    difficultyPreset = DIFFICULTY_PRESETS[difficulty];
    saveDifficulty(difficulty);
    ui.syncDifficultyUI?.(difficulty);
  }

  resetGame();

  // Restore per-run randomization state (safeCode + pickup positions)
  if (data.runState && typeof data.runState === 'object') {
    if (typeof data.runState.safeCode === 'string' && /^\d{4}$/.test(data.runState.safeCode)) {
      runState.safeCode = data.runState.safeCode;
    }
    if (data.runState.pickupPositions && typeof data.runState.pickupPositions === 'object') {
      runState.pickupPositions = { ...data.runState.pickupPositions };
    }
    ui.setRunSafeCode?.(runState.safeCode);
    applyPickupPositions(runState.pickupPositions);
  }

  // Player transform & vitals (validated against NaN)
  const px = Number.isFinite(data.player.x) ? data.player.x : 0;
  const py = Number.isFinite(data.player.y) ? data.player.y : 0;
  const pz = Number.isFinite(data.player.z) ? data.player.z : 26;
  playerGroup.position.set(px, py, pz);
  shipMap.resolveHorizontalCollision(playerGroup.position, PLAYER_RADIUS);
  const floorY = shipMap.getFloorHeight(playerGroup.position.x, playerGroup.position.z, playerGroup.position.y);
  playerGroup.position.y = Number.isFinite(floorY) ? floorY : 0;
  yaw = Number.isFinite(data.player.yaw) ? data.player.yaw : 0;
  pitch = Number.isFinite(data.player.pitch) ? THREE.MathUtils.clamp(data.player.pitch, -0.78, 0.72) : 0.06;
  playerGroup.rotation.y = yaw;

  playerHP = Number.isFinite(data.player.hp) ? THREE.MathUtils.clamp(data.player.hp, 1, PLAYER_MAX_HP) : PLAYER_MAX_HP;
  armor = Number.isFinite(data.player.armor) ? THREE.MathUtils.clamp(data.player.armor, 0, PLAYER_MAX_ARMOR) : 0;
  stamina = Number.isFinite(data.player.stamina) ? THREE.MathUtils.clamp(data.player.stamina, 0, PLAYER_MAX_STAMINA) : PLAYER_MAX_STAMINA;
  staminaExhausted = false;

  // Weapons & ammo
  ownedWeapons.clear();
  ownedWeapons.add('knife');
  ownedWeapons.add('bat');
  ownedWeapons.add('pistol');
  if (Array.isArray(data.weapons?.owned)) {
    for (const wid of data.weapons.owned) {
      if (WEAPONS[wid]) ownedWeapons.add(wid);
    }
  }
  for (const wid of ['pistol', 'shotgun', 'smg', 'rifle']) {
    const wa = data.weapons?.weaponAmmo?.[wid];
    if (wa && Number.isFinite(wa.mag) && Number.isFinite(wa.reserve)) {
      weaponAmmo[wid] = {
        mag: Math.max(0, Math.min(WEAPONS[wid].mag, Math.round(wa.mag))),
        reserve: Math.max(0, Math.round(wa.reserve)),
      };
    }
  }
  const activeW = data.weapons?.active && ownedWeapons.has(data.weapons.active) ? data.weapons.active : 'pistol';
  weapon = activeW;
  applyWeaponModel();
  if (WEAPONS[activeW]?.mag) {
    ammo = Number.isFinite(data.weapons?.ammo) ? Math.max(0, Math.round(data.weapons.ammo)) : weaponAmmo[activeW].mag;
    reserveAmmo = Number.isFinite(data.weapons?.reserveAmmo)
      ? Math.max(0, Math.round(data.weapons.reserveAmmo))
      : weaponAmmo[activeW].reserve;
    weaponAmmo[activeW] = { mag: ammo, reserve: reserveAmmo };
  } else {
    ammo = 0;
    reserveAmmo = 0;
  }

  // Inventory & visited sectors
  inventory.clear();
  if (Array.isArray(data.inventory)) {
    for (const id of data.inventory) inventory.add(String(id));
  }
  visitedSectors.clear();
  if (Array.isArray(data.visitedSectors) && data.visitedSectors.length > 0) {
    for (const s of data.visitedSectors) visitedSectors.add(String(s));
  } else {
    visitedSectors.add('A');
  }

  // Pickups
  const collectedSet = new Set(Array.isArray(data.collectedPickups) ? data.collectedPickups : []);
  for (const p of pickups) {
    if (collectedSet.has(p.id)) {
      p.collected = true;
      p.mesh.visible = false;
    }
  }

  // Doors
  shipMap.applyDoorStates?.(data.doors);

  // Progression flags & visuals
  const f = data.flags || {};
  safeUnlocked = Boolean(f.safeUnlocked);
  fusesInstalled = Boolean(f.fusesInstalled);
  generatorActive = Boolean(f.generatorActive);
  bridgeUnlocked = Boolean(f.bridgeUnlocked);
  extractionReady = Boolean(f.extractionReady);
  heliActive = Boolean(f.heliActive);
  heliProgress = Number.isFinite(f.heliProgress) ? THREE.MathUtils.clamp(f.heliProgress, 0, 1) : 0;
  delayedSpawnCount = Number.isFinite(f.delayedSpawnCount) ? f.delayedSpawnCount : 0;
  bossDefeatedNotified = Boolean(f.bossDefeated);
  bossCutscenePlayed = Boolean(f.bossCutscenePlayed);

  if (safeUnlocked) shipMap.interactables.safe.ledMat.color.setHex(0x38d964);
  if (fusesInstalled) shipMap.interactables.fusePanel.ledMat.color.setHex(0xf0b429);
  if (generatorActive) shipMap.setGeneratorVisuals(true);
  if (extractionReady) shipMap.setExtractionBeacon(true);
  if (heliActive) shipMap.updateHelicopter?.(0, true, heliProgress, shipTime);
  if (extractionReady && !bossDefeatedNotified) {
    enemyManager.spawnBoss?.(0, 4.2, -52);
  }

  // Stats
  if (data.stats && typeof data.stats === 'object') {
    stats.timeSec = Number.isFinite(data.stats.timeSec) ? Math.max(0, data.stats.timeSec) : 0;
    stats.shots = Number.isFinite(data.stats.shots) ? Math.max(0, Math.round(data.stats.shots)) : 0;
    stats.hits = Number.isFinite(data.stats.hits) ? Math.max(0, Math.round(data.stats.hits)) : 0;
    stats.headshots = Number.isFinite(data.stats.headshots) ? Math.max(0, Math.round(data.stats.headshots)) : 0;
    stats.kills = Number.isFinite(data.stats.kills) ? Math.max(0, Math.round(data.stats.kills)) : 0;
    stats.itemsFound = Number.isFinite(data.stats.itemsFound) ? Math.max(0, Math.round(data.stats.itemsFound)) : 0;
  }

  currentSector = getSectorAt(playerGroup.position.x, playerGroup.position.z, playerGroup.position.y);
  visitedSectors.add(currentSector);
  isIndoors = isIndoorsAt(playerGroup.position.x, playerGroup.position.z, playerGroup.position.y);
  rainActive = !isIndoors;

  audio.ensure();
  started = true;
  paused = false;
  introActive = false;
  gameOver = false;
  missionComplete = false;
  ui.showStartMenu(false);
  ui.showPauseMenu(false);
  ui.closeModals();
  renderHUD();
  requestPointerLockSafe();
  ui.showFeedback('JOGO CARREGADO', 'pickup', 1400);
  return true;
}

// ---------------------------------------------------------------------------
// Extras 3D Model Viewer (reuses single WebGLRenderer — zero CONTEXT_LOST)
// ---------------------------------------------------------------------------
const EXTRAS_CATALOG = [
  { id: 'player', name: 'PROTAGONISTA', category: 'SOBREVIVENTE • TRIPULAÇÃO', desc: 'Agente naval infiltrado no M/V Meridian-4. Equipado com jaqueta térmica, colete salva-vidas tático, lanterna e arsenal de contenção.' },
  { id: 'patroller', name: 'PATRULHEIRO', category: 'INFECTADO • COMUM', desc: 'Tripulante contaminado vagando pelos corredores metálicos. Lento em patrulha, mas agressivo ao detectar luz ou disparos.' },
  { id: 'runner', name: 'CORREDOR', category: 'INFECTADO • ÁGIL', desc: 'Variante esguia e rápida encontrada em cabines e porões. Fecha distância em segundos em zigue-zague.' },
  { id: 'brute', name: 'BRUTO', category: 'INFECTADO • PESADO', desc: 'Massa corporal reforçada e alta resistência a disparos leves. Exige Shotgun ou esquiva precisa.' },
  { id: 'stalker', name: 'ESPREITADOR', category: 'EMBOSCADA • RIGGED', desc: 'Predador silencioso com esqueleto articulado. Oculta-se nas sombras dos alojamentos e ataca à curta distância.' },
  { id: 'boss', name: 'ABERRAÇÃO DA CARGA', category: 'BOSS FINAL • RIGGED', desc: 'Mutação massiva liberada no convés superior durante o sinal de socorro. Domina a proa sob a chuva.' },
  { id: 'industrial', name: 'GERADOR INDUSTRIAL', category: 'EQUIPAMENTO DO NAVIO', desc: 'Unidade auxiliar de energia instalada na Praça de Máquinas. Essencial para restaurar o acesso à Sala do Capitão.' },
];

const extrasScene = new THREE.Scene();
extrasScene.background = new THREE.Color(0x050910);
extrasScene.fog = new THREE.FogExp2(0x050910, 0.08);
const extrasCamera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 30);

const extrasHemi = new THREE.HemisphereLight(0x9bc4e8, 0x1a1e26, 0.75);
extrasScene.add(extrasHemi);
const extrasKey = new THREE.DirectionalLight(0xffe6c0, 1.9);
extrasKey.position.set(2.8, 4.5, 3.8);
extrasScene.add(extrasKey);
const extrasRim = new THREE.DirectionalLight(0x52c7f5, 1.2);
extrasRim.position.set(-3.2, 2.6, -2.8);
extrasScene.add(extrasRim);

const extrasPedestal = new THREE.Mesh(
  new THREE.CylinderGeometry(1.15, 1.32, 0.18, 32),
  new THREE.MeshStandardMaterial({ color: 0x1a2430, roughness: 0.55, metalness: 0.65 })
);
extrasPedestal.position.y = -0.09;
extrasScene.add(extrasPedestal);
const extrasRimRing = new THREE.Mesh(
  new THREE.TorusGeometry(1.16, 0.022, 8, 48),
  new THREE.MeshBasicMaterial({ color: 0xf0b429 })
);
extrasRimRing.rotation.x = Math.PI / 2;
extrasRimRing.position.y = 0.005;
extrasScene.add(extrasRimRing);

const extrasTurntable = new THREE.Group();
extrasScene.add(extrasTurntable);

let extrasOpen = false;
let extrasIndex = 0;
let activeExtrasPreview = null;
let extrasDragging = false;
let extrasDragLastX = 0;

function clearExtrasModel() {
  if (activeExtrasPreview?.mixer && activeExtrasPreview?.root) {
    activeExtrasPreview.mixer.stopAllAction();
    activeExtrasPreview.mixer.uncacheRoot(activeExtrasPreview.root);
  }
  if (activeExtrasPreview?.root) {
    activeExtrasPreview.root.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && typeof m.dispose === 'function' && m !== muzzleFlashMesh.material) {
            m.dispose();
          }
        }
      }
    });
    extrasTurntable.remove(activeExtrasPreview.root);
  }
  activeExtrasPreview = null;
}

function clonePlayerPreview() {
  if (playerFbxTemplate) {
    const clone = SkeletonUtils.clone(playerFbxTemplate);
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, Math.PI, 0);
    clone.scale.set(1, 1, 1);
    clone.traverse((child) => {
      if (!child.isMesh) return;
      child.material = child.material.clone();
      child.castShadow = !child.isSkinnedMesh;
      child.receiveShadow = true;
      if (child.isSkinnedMesh) child.frustumCulled = false;
    });
    const rig = buildPlayerRig(clone);
    resetPlayerRigToRest(rig);
    let previewMixer = null;
    if (loadedAnimGlbs.idle) {
      const idleClip = retargetClipToMixamo(loadedAnimGlbs.idle.scene, loadedAnimGlbs.idle.clip, clone, 'idle');
      if (idleClip.tracks.length > 0) {
        previewMixer = new THREE.AnimationMixer(clone);
        previewMixer.clipAction(idleClip).play();
      }
    }
    applyPlayerIdlePose(rig);
    return { root: clone, rig, mixer: previewMixer, hasFbx: true, isPlayer: true };
  }

  const clone = playerGroup.clone(true);
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, Math.PI, 0);
  clone.scale.set(1, 1, 1);
  clone.traverse((obj) => {
    if (obj.isLight) obj.visible = false;
    if (obj.isMesh) {
      if (obj.material) {
        obj.material = Array.isArray(obj.material) ? obj.material.map((m) => m.clone()) : obj.material.clone();
      }
      obj.visible = true;
    }
  });
  return { root: clone, rig: null, hasFbx: false };
}

function buildIndustrialFallback() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 1.0, 0.85),
    new THREE.MeshStandardMaterial({ color: 0x3b4856, roughness: 0.55, metalness: 0.6 })
  );
  base.position.y = 0.5;
  g.add(base);
  const cyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.9, 14),
    new THREE.MeshStandardMaterial({ color: 0x627382, roughness: 0.42, metalness: 0.72 })
  );
  cyl.rotation.z = Math.PI / 2;
  cyl.position.y = 1.25;
  g.add(cyl);
  return { root: g, rig: null, hasFbx: false };
}

function loadExtrasModel(idx) {
  clearExtrasModel();
  extrasIndex = (idx + EXTRAS_CATALOG.length) % EXTRAS_CATALOG.length;
  const item = EXTRAS_CATALOG[extrasIndex];
  let preview = null;
  if (item.id === 'player') {
    preview = clonePlayerPreview();
  } else if (item.id === 'industrial') {
    const prop = shipMap.cloneIndustrialProp?.('Generator', 1.75);
    preview = prop ? { root: prop, rig: null, hasFbx: true } : buildIndustrialFallback();
  } else {
    preview = enemyManager.clonePreviewModel(item.id);
  }
  activeExtrasPreview = preview;
  const root = preview.root;
  extrasTurntable.add(root);
  extrasTurntable.rotation.y = 0.35;
  extrasTurntable.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  root.position.x -= center.x;
  root.position.y -= box.min.y;
  root.position.z -= center.z;
  const h = Math.max(0.8, size.y);
  const radius = Math.max(1.0, Math.max(size.x, size.z) * 0.65);
  extrasPedestal.scale.set(radius / 1.0, 1, radius / 1.0);
  extrasRimRing.scale.set(radius / 1.0, radius / 1.0, 1);

  const shiftX = -0.58 * Math.max(1.0, h / 1.85);
  extrasCamera.position.set(shiftX, h * 0.56 + 0.14, Math.max(2.7, h * 1.72));
  extrasCamera.lookAt(shiftX, h * 0.5, 0);

  ui.updateExtrasInfo?.({
    name: item.name,
    category: item.category,
    desc: item.desc,
    index: extrasIndex + 1,
    total: EXTRAS_CATALOG.length,
  });
}

function openExtras() {
  extrasOpen = true;
  exitPointerLockSafe();
  loadExtrasModel(extrasIndex);
}

function closeExtras() {
  extrasOpen = false;
  extrasDragging = false;
  clearExtrasModel();
}

function stepExtras(dir = 1) {
  if (!extrasOpen) return;
  loadExtrasModel(extrasIndex + dir);
}

if (ui.el.extrasStage) {
  ui.el.extrasStage.addEventListener('pointerdown', (e) => {
    if (!extrasOpen) return;
    extrasDragging = true;
    extrasDragLastX = e.clientX;
    ui.el.extrasStage.classList.add('dragging');
  });
  window.addEventListener('pointermove', (e) => {
    if (!extrasOpen || !extrasDragging) return;
    const dx = e.clientX - extrasDragLastX;
    extrasDragLastX = e.clientX;
    extrasTurntable.rotation.y += dx * 0.012;
  });
  const stopDrag = () => {
    extrasDragging = false;
    ui.el.extrasStage?.classList.remove('dragging');
  };
  window.addEventListener('pointerup', stopDrag);
  window.addEventListener('pointercancel', stopDrag);
}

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

function startBossCutscene() {
  bossCutsceneActive = true;
  bossCutsceneElapsed = 0;
  bossCutscenePlayed = true;
  bossBreachTriggered = false;
  bossRoar2Triggered = false;
  bossCaptionSwitched = false;
  extractionReady = true;
  heliActive = true;
  heliProgress = Math.max(heliProgress, 0.88);
  bossDefeatedNotified = false;
  mouseAiming = false;
  gamepadAiming = false;
  gamepadFireHeld = false;
  isAiming = false;
  leftHeld = false;
  exitPointerLockSafe();
  shipMap.setExtractionBeacon(true);
  shipMap.triggerBossBreach?.(false);
  enemyManager.spawnBoss?.(0, 4.2, -60.2, { inCutscene: true });
  ui.showIntro('ALERTA NA PROA: ALGO ESTÁ FORÇANDO A ESCOTILHA DE CARGA...');
  ui.setIntroFade(0.45);
  ui.showStorySubtitle('');
}

function finishBossCutscene() {
  if (!bossCutsceneActive) return;
  bossCutsceneActive = false;
  bossCutsceneElapsed = 0;
  shipMap.triggerBossBreach?.(true);
  enemyManager.endBossCutscene?.(0, 4.2, -50.2);
  ui.hideIntro();
  requestPointerLockSafe();
  audio.playRadioDialogue?.('distress_call');
  ui.showFeedback('ABERRAÇÃO NA PROA! DERROTE O BOSS SOB OS HOLOFOTES!', 'finish', 2800);
  ui.showStorySubtitle('HELICÓPTERO A CAMINHO DA PROA — Derrote a Aberração da Carga!', 5200);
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

function openTutorialOverlay({ preIntro = false, fromPause = false } = {}) {
  tutorialPendingIntro = Boolean(preIntro);
  tutorialFromPause = Boolean(fromPause);
  mouseAiming = false;
  gamepadAiming = false;
  gamepadFireHeld = false;
  isAiming = false;
  leftHeld = false;
  exitPointerLockSafe();
  if (fromPause) ui.showPauseMenu(false);
  ui.openTutorial({ preIntro });
}

function closeTutorialOverlay() {
  if (!ui.isTutorialOpen()) return;
  const startCutscene = tutorialPendingIntro;
  const returnToPause = tutorialFromPause;
  tutorialPendingIntro = false;
  tutorialFromPause = false;
  ui.closeTutorial();
  if (startCutscene) {
    startIntro();
  } else if (returnToPause) {
    ui.showPauseMenu(true, 'main', false);
  } else if (started && !paused && !gameOver && !missionComplete) {
    requestPointerLockSafe();
  }
}

function exitPointerLockSafe() {
  intentionalPointerUnlock = true;
  if (intentionalUnlockResetTimer) clearTimeout(intentionalUnlockResetTimer);
  intentionalUnlockResetTimer = setTimeout(() => {
    intentionalPointerUnlock = false;
    intentionalUnlockResetTimer = null;
  }, 250);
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

function getCompactProgress() {
  const floor = getFloorLevel(playerGroup.position.y);
  const sector = `SETOR ${currentSector} • NÍVEL ${floor}`;
  const fusesOwned = FUSE_SEQUENCE.filter((id) => inventory.has(id)).length;
  let badge = `FUSÍVEIS ${fusesOwned}/3`;
  let goal = 'Explorar o navio';
  if (extractionReady) {
    badge = 'EXTRAÇÃO';
    goal = 'Voltar à Balsa na Popa (Setor A)';
  } else if (bridgeUnlocked) {
    badge = 'PONTE ABERTA';
    goal = 'Acionar Rádio de Socorro (Setor E)';
  } else if (generatorActive && !inventory.has('bridge_card')) {
    badge = 'ENERGIA ON';
    goal = 'Abrir Cofre no Setor B (Cartão Ponte)';
  } else if (generatorActive) {
    badge = 'ENERGIA ON';
    goal = 'Destrancar Ponte (Setor B Norte)';
  } else if (fusesInstalled) {
    badge = 'FUSÍVEIS 3/3';
    goal = 'Ativar Gerador na Sala de Máquinas';
  } else if (!inventory.has('maint_card')) {
    badge = `FUSÍVEIS ${fusesOwned}/3`;
    goal = 'Pegar Cartão de Manutenção (Porão)';
  } else if (fusesOwned < 3) {
    badge = `FUSÍVEIS ${fusesOwned}/3`;
    goal = `Coletar Fusíveis (${fusesOwned}/3) → Setor C`;
  } else {
    badge = 'FUSÍVEIS 3/3';
    goal = 'Instalar Fusíveis no Painel (Setor C)';
  }
  return { sector, badge, goal };
}

function getObjectiveTarget() {
  if (extractionReady) return { x: WORLD_OBJECT_SPECS.raft.x, y: WORLD_OBJECT_SPECS.raft.y || 0, z: WORLD_OBJECT_SPECS.raft.z };
  if (bridgeUnlocked) return { x: WORLD_OBJECT_SPECS.radio.x, y: WORLD_OBJECT_SPECS.radio.y || 0, z: WORLD_OBJECT_SPECS.radio.z };
  if (generatorActive && !inventory.has('bridge_card')) {
    return { x: WORLD_OBJECT_SPECS.safe.x, y: WORLD_OBJECT_SPECS.safe.y || 0, z: WORLD_OBJECT_SPECS.safe.z };
  }
  if (generatorActive) return { x: shipMap.doors.door_bridge.x, y: shipMap.doors.door_bridge.y || 0, z: shipMap.doors.door_bridge.z };
  if (fusesInstalled) return { x: WORLD_OBJECT_SPECS.generator.x, y: WORLD_OBJECT_SPECS.generator.y || 0, z: WORLD_OBJECT_SPECS.generator.z };
  if (!inventory.has('maint_card')) {
    const mc = pickups.find((p) => !p.collected && p.itemId === 'maint_card');
    if (mc) return { x: mc.x, y: mc.y || 0, z: mc.z };
  }
  const missingFuse = pickups.find((p) => !p.collected && p.itemId?.startsWith('fuse_'));
  if (missingFuse) return { x: missingFuse.x, y: missingFuse.y || 0, z: missingFuse.z };
  return { x: WORLD_OBJECT_SPECS.fusePanel.x, y: WORLD_OBJECT_SPECS.fusePanel.y || 0, z: WORLD_OBJECT_SPECS.fusePanel.z };
}

function resetGame() {
  playerGroup.position.set(0, 0, 26);
  playerGroup.rotation.set(0, 0, 0);
  yaw = 0;
  pitch = 0.06;
  lowerBodyYaw = 0;
  prevCameraYaw = 0;
  torsoTwistYaw = 0;
  bodyBankRoll = 0;
  playerHitSpring.pitch = 0;
  playerHitSpring.vPitch = 0;
  playerHitSpring.roll = 0;
  playerHitSpring.vRoll = 0;
  playerHitSpring.headPitch = 0;
  playerHitSpring.vHeadPitch = 0;
  recoilPitch = 0;
  playerHP = PLAYER_MAX_HP;
  armor = PLAYER_INITIAL_ARMOR;
  stamina = PLAYER_MAX_STAMINA;
  staminaExhausted = false;
  ammo = MAX_AMMO;
  reserveAmmo = INITIAL_RESERVE_AMMO;
  resetWeapons();
  mouseAiming = false;
  gamepadAiming = false;
  gamepadFireHeld = false;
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
  for (let i = 0; i < tracers.length; i++) {
    tracers[i].life = 0;
    tracers[i].line.visible = false;
  }
  for (let i = 0; i < sparks.length; i++) {
    sparks[i].life = 0;
    sparks[i].mesh.visible = false;
  }
  if (pendingAutoSaveTimer) {
    clearTimeout(pendingAutoSaveTimer);
    pendingAutoSaveTimer = null;
  }
  introActive = false;
  introStep = 0;
  introElapsed = 0;
  tutorialPendingIntro = false;
  tutorialFromPause = false;
  ui.closeTutorial?.();
  gameOver = false;
  missionComplete = false;
  setFlashlightEnabled(true);
  bodyHits = 0;
  headHits = 0;
  lastHitType = null;
  lastLaserEnd = null;
  currentSector = 'A';
  currentEnvZone = null;
  coldOverlay = 0;
  steamHitCooldown = 0;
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
  runState.safeCode = generateSafeCode();
  const nextRand = randomizePickupPositions(createWorldItemSpecs(), null);
  runState.pickupPositions = nextRand.positionsMap;
  ui.setRunSafeCode?.(runState.safeCode);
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
  bossCutsceneActive = false;
  bossCutsceneElapsed = 0;
  bossCutscenePlayed = false;
  bossBreachTriggered = false;
  bossRoar2Triggered = false;
  bossCaptionSwitched = false;
  reactedIds.clear();
  ui.updateBossHUD?.(null);
  shipMap.updateHelicopter?.(0, false, 0, 0);
  ui.showStorySubtitle('');
  ui.showGameOver(false);
  ui.showMissionComplete(false);
  ui.setDamageVignette(0);
  ui.setColdVignette?.(0);
  audio.stopTension?.();
  if (playerMixer) {
    playerMixer.stopAllAction();
    playerAnimState = null;
    playerAnimSpeed = 0;
    playerActualSpeed = 0;
    walkCycle = 0;
    lastMoveF = 0;
    lastMoveR = 0;
    if (playerActions.idle) setPlayerAnimState('idle');
  }
  if (playerRig && playerRig.hasBones) {
    resetPlayerRigToRest(playerRig);
    applyPlayerIdlePose(playerRig);
  }
  ui.updateStartRecord?.(records);
}

buildPickups();
try {
  renderer.compile(scene, camera);
} catch {
  // Ignore shader pre-warm failures on restricted contexts
}

// ---------------------------------------------------------------------------
// Input Handling
// ---------------------------------------------------------------------------
const keys = {};

// Unlock Web Audio cleanly on first user gesture so start-menu ambience begins seamlessly
function unlockAudioOnGesture() {
  audio.ensure();
}
window.addEventListener('pointerdown', unlockAudioOnGesture, { once: true, passive: true });
window.addEventListener('keydown', unlockAudioOnGesture, { once: true, passive: true });

function pauseGameFromGameplay() {
  if (!started || paused || gameOver || missionComplete || introActive || bossCutsceneActive || ui.isTutorialOpen?.()) return;
  paused = true;
  mouseAiming = false;
  gamepadAiming = false;
  gamepadFireHeld = false;
  isAiming = false;
  leftHeld = false;
  exitPointerLockSafe();
  ui.showPauseMenu(true, 'main', false);
}

function togglePause() {
  if (!started || gameOver || missionComplete || introActive || bossCutsceneActive) return;
  if (ui.isTutorialOpen?.()) {
    closeTutorialOverlay();
    return;
  }
  if (ui.isNoteReaderOpen()) {
    ui.closeNoteReader();
    requestPointerLockSafe();
    return;
  }
  if (ui.isMapOpen()) {
    ui.closeMap();
    requestPointerLockSafe();
    return;
  }
  if (ui.isInventoryOpen() || ui.isKeypadOpen() || ui.isFuseOpen()) {
    ui.closeModals();
    requestPointerLockSafe();
    return;
  }
  if (!paused) {
    pauseGameFromGameplay();
  } else {
    paused = false;
    ui.clearGamepadFocus?.();
    ui.showPauseMenu(false);
    requestPointerLockSafe();
  }
}

window.addEventListener('keydown', (e) => {
  if (ui.isTutorialOpen?.()) {
    if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape' || e.code === 'KeyH' || e.code === 'F1') {
      e.preventDefault();
      closeTutorialOverlay();
    }
    return;
  }

  if (bossCutsceneActive) {
    if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
      e.preventDefault();
      finishBossCutscene();
    }
    return;
  }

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
    if (e.code === 'Escape' && performance.now() - lastEscapePauseMs < 200) {
      e.preventDefault();
      return;
    }
    if (extrasOpen) {
      e.preventDefault();
      ui.showExtras(false);
      ui.showStartMenu(true);
      closeExtras();
      return;
    }
    if (ui.isCreditsOpen?.()) {
      e.preventDefault();
      ui.showCredits(false);
      return;
    }
    if (ui.isSaveLoadOpen?.()) {
      e.preventDefault();
      ui.closeSaveLoadModal(true);
      return;
    }
    if (ui.isPauseOpen() && !started) {
      ui.showPauseMenu(false);
      return;
    }
    e.preventDefault();
    togglePause();
    return;
  }

  if (e.code === 'KeyH' || e.code === 'F1') {
    if (!started || gameOver || missionComplete || paused || introActive || ui.isModalOpen()) return;
    e.preventDefault();
    openTutorialOverlay({ preIntro: false, fromPause: false });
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
      const curFloor = getFloorLevel(playerGroup.position.y);
      ui.setMapViewFloor?.(curFloor);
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
        lastObjectiveTarget,
        ui.getMapViewFloor ? ui.getMapViewFloor() : curFloor
      );
    }
    return;
  }

  const weaponSlotKeys = { Digit1: 'knife', Digit2: 'pistol', Digit3: 'shotgun', Digit4: 'smg', Digit5: 'bat', Digit6: 'rifle' };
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
    setFlashlightEnabled(!flashlightOn);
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
  const wasLocked = pointerLocked;
  pointerLocked = document.pointerLockElement === renderer.domElement;
  if (wasLocked && !pointerLocked) {
    const wasIntentional = intentionalPointerUnlock;
    intentionalPointerUnlock = false;
    if (intentionalUnlockResetTimer) {
      clearTimeout(intentionalUnlockResetTimer);
      intentionalUnlockResetTimer = null;
    }
    if (
      !wasIntentional &&
      started &&
      !paused &&
      !gameOver &&
      !missionComplete &&
      !introActive &&
      !bossCutsceneActive &&
      !extrasOpen &&
      !ui.isModalOpen() &&
      !ui.isPauseOpen()
    ) {
      lastEscapePauseMs = performance.now();
      pauseGameFromGameplay();
    }
  }
});

window.addEventListener('contextmenu', (e) => {
  if (started && !paused && !ui.isModalOpen()) e.preventDefault();
});

renderer.domElement.addEventListener('mousedown', (e) => {
  if (!started || paused || gameOver || missionComplete || introActive || bossCutsceneActive || ui.isModalOpen()) return;
  audio.ensure();
  if (e.button === 0 && !pointerLocked && !isAiming) {
    requestPointerLockSafe();
  }
  if (e.button === 2) {
    mouseAiming = true;
    isAiming = true;
  } else if (e.button === 0) {
    leftHeld = true;
    if (isAiming || WEAPONS[weapon].melee) fireWeapon();
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 2) {
    mouseAiming = false;
    isAiming = mouseAiming || gamepadAiming;
  }
  if (e.button === 0) leftHeld = false;
});
window.addEventListener('blur', () => {
  leftHeld = false;
  mouseAiming = false;
  isAiming = gamepadAiming;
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
  extrasCamera.aspect = window.innerWidth / window.innerHeight;
  extrasCamera.updateProjectionMatrix();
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
const tmpFlashDir = new THREE.Vector3();
const tmpFlashOrigin = new THREE.Vector3();
const tmpSideOffset = new THREE.Vector3();
const tmpMoveDir = new THREE.Vector3();
const tmpCamOffset = new THREE.Vector3();
const tmpAimOut = { point: new THREE.Vector3(), hit: null };

function getAimTargetPoint(maxDist = 60) {
  raycaster.setFromCamera(centerNDC, camera);
  raycaster.far = maxDist;
  const hits = raycaster.intersectObjects(shootables, false);
  if (hits.length > 0) {
    tmpAimOut.point.copy(hits[0].point);
    tmpAimOut.hit = hits[0];
    return tmpAimOut;
  }
  tmpAimOut.point.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, maxDist);
  tmpAimOut.hit = null;
  return tmpAimOut;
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
  for (const [id, model] of Object.entries(weaponModels)) {
    model.visible = id === weapon;
    const m = WEAPON_MOUNTS[id];
    if (m) {
      model.position.set(m.pos[0], m.pos[1], m.pos[2]);
      model.rotation.set(m.rot[0], m.rot[1], m.rot[2]);
    }
  }
  muzzlePoint.position.set(0, 0.02, w.muzzleZ ?? -0.34);
  if (w.melee) {
    laserLine.visible = false;
    laserDot.visible = false;
    lastLaserEnd = null;
  }
}

function resetWeapons() {
  weapon = 'pistol';
  ownedWeapons.clear();
  ownedWeapons.add('knife');
  ownedWeapons.add('bat');
  ownedWeapons.add('pistol');
  weaponAmmo.pistol = { mag: MAX_AMMO, reserve: INITIAL_RESERVE_AMMO };
  weaponAmmo.shotgun = { mag: 0, reserve: 0 };
  weaponAmmo.smg = { mag: 0, reserve: 0 };
  weaponAmmo.rifle = { mag: 0, reserve: 0 };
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
        playerGroup.position.y + h,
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
    if (w.id === 'bat') audio.playBatSwing(true);
    else audio.playKnifeSlash(true);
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
    if (w.id === 'bat') audio.playBatSwing(false);
    else audio.playKnifeSlash(false);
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
  muzzleFlashMesh.scale.setScalar(weapon === 'shotgun' ? 1.65 : weapon === 'smg' ? 0.8 : weapon === 'rifle' ? 1.25 : 1.0);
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
  const py = playerGroup.position.y;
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
    if (Math.abs(py - (p.y || 0)) < 2.2 && Math.hypot(px - p.x, pz - p.z) <= 2.25) {
      return {
        kind: 'pickup',
        pickup: p,
        text: `[${ik}] ${p.label}`,
        cls: p.type === 'medkit' || p.type === 'ammo' || p.type === 'weapon' ? 'loot' : 'info',
      };
    }
  }

  // Locked doors
  const doorEngine = shipMap.doors.door_engine;
  if (doorEngine?.locked && Math.abs(py - (doorEngine.y || 0)) < 2.2 && Math.hypot(px - doorEngine.x, pz - doorEngine.z) <= 2.9) {
    return {
      kind: 'door_engine',
      text: inventory.has('maint_card') ? `[${ik}] DESTRANCAR PRAÇA DE MÁQUINAS` : 'REQUER: CARTÃO DE MANUTENÇÃO',
      cls: inventory.has('maint_card') ? 'info' : 'locked',
    };
  }

  const doorBridge = shipMap.doors.door_bridge;
  if (doorBridge?.locked && Math.abs(py - (doorBridge.y || 0)) < 2.2 && Math.hypot(px - doorBridge.x, pz - doorBridge.z) <= 2.9) {
    if (!generatorActive) {
      return { kind: 'door_bridge', text: 'ENERGIA DESLIGADA (SETOR C)', cls: 'locked' };
    }
    return {
      kind: 'door_bridge',
      text: inventory.has('bridge_card') ? `[${ik}] ABRIR SALA DO CAPITÃO` : 'REQUER: CARTÃO DA PONTE',
      cls: inventory.has('bridge_card') ? 'info' : 'locked',
    };
  }

  const doorShortcut = shipMap.doors.door_machinery_shortcut;
  if (doorShortcut?.locked && Math.abs(py - (doorShortcut.y || 0)) < 2.2 && Math.hypot(px - doorShortcut.x, pz - doorShortcut.z) <= 2.9) {
    const insideMachinery = px > doorShortcut.x;
    return {
      kind: 'door_machinery_shortcut',
      canUnlock: insideMachinery,
      text: insideMachinery ? `[${ik}] DESTRANCAR ATALHO (POR DENTRO)` : 'TRANCADA PELO OUTRO LADO (CASA DE MÁQUINAS)',
      cls: insideMachinery ? 'info' : 'locked',
    };
  }

  const doorFloodedShortcut = shipMap.doors.door_flooded_shortcut;
  if (doorFloodedShortcut?.locked && Math.abs(py - (doorFloodedShortcut.y || 0)) < 2.2 && Math.hypot(px - doorFloodedShortcut.x, pz - doorFloodedShortcut.z) <= 2.9) {
    const insidePumps = px > doorFloodedShortcut.x;
    return {
      kind: 'door_flooded_shortcut',
      canUnlock: insidePumps,
      text: insidePumps ? `[${ik}] DESTRANCAR ATALHO (POR DENTRO)` : 'TRANCADA PELO OUTRO LADO (SALA DE BOMBAS)',
      cls: insidePumps ? 'info' : 'locked',
    };
  }

  // Unlocked interactive room doors (open/close sliding door)
  for (const d of Object.values(shipMap.doors)) {
    if (d.locked) continue;
    if (Math.abs(py - (d.y || 0)) < 2.2 && Math.hypot(px - d.x, pz - d.z) <= 2.4) {
      return {
        kind: 'door_toggle',
        doorId: d.id,
        text: `[${ik}] ${d.open ? 'FECHAR' : 'ABRIR'} ${d.label}`,
        cls: 'info',
      };
    }
  }

  // Safe
  if (!safeUnlocked && Math.abs(py - (WORLD_OBJECT_SPECS.safe.y || 0)) < 2.2 && Math.hypot(px - WORLD_OBJECT_SPECS.safe.x, pz - WORLD_OBJECT_SPECS.safe.z) <= INTERACT_DIST) {
    return { kind: 'safe', text: `[${ik}] COFRE DA PONTE (SENHA)`, cls: 'info' };
  }

  // Fuse Panel
  if (!fusesInstalled && Math.abs(py - (WORLD_OBJECT_SPECS.fusePanel.y || 0)) < 2.2 && Math.hypot(px - WORLD_OBJECT_SPECS.fusePanel.x, pz - WORLD_OBJECT_SPECS.fusePanel.z) <= INTERACT_DIST) {
    const owned = FUSE_SEQUENCE.filter((id) => inventory.has(id)).length;
    return {
      kind: 'fuse_panel',
      text: owned < 3 ? `FALTAM ${3 - owned} FUSÍVEL(IS)` : `[${ik}] ABRIR PAINEL DE FUSÍVEIS`,
      cls: owned < 3 ? 'locked' : 'info',
    };
  }

  // Generator
  if (!generatorActive && Math.abs(py - (WORLD_OBJECT_SPECS.generator.y || 0)) < 2.2 && Math.hypot(px - WORLD_OBJECT_SPECS.generator.x, pz - WORLD_OBJECT_SPECS.generator.z) <= 3.3) {
    return {
      kind: 'generator',
      text: fusesInstalled ? `[${ik}] ATIVAR GERADOR PRINCIPAL` : 'ENCAIXE OS FUSÍVEIS PRIMEIRO',
      cls: fusesInstalled ? 'loot' : 'locked',
    };
  }

  // Bridge Radio
  if (!extractionReady && Math.abs(py - (WORLD_OBJECT_SPECS.radio.y || 0)) < 2.2 && Math.hypot(px - WORLD_OBJECT_SPECS.radio.x, pz - WORLD_OBJECT_SPECS.radio.z) <= 3.1) {
    if (!generatorActive) {
      return { kind: 'radio', text: 'ENERGIA DESLIGADA (SETOR C)', cls: 'locked' };
    }
    return { kind: 'radio', text: `[${ik}] ACIONAR RÁDIO DE SOCORRO`, cls: 'loot' };
  }

  // Extraction Helicopter on Bow Helipad
  if (Math.abs(py - (WORLD_OBJECT_SPECS.raft.y || 0)) < 2.2 && Math.hypot(px - WORLD_OBJECT_SPECS.raft.x, pz - WORLD_OBJECT_SPECS.raft.z) <= 4.0) {
    return {
      kind: 'raft',
      text: extractionReady ? `[${ik}] EXTRAIR (HELICÓPTERO)` : 'EXTRAÇÃO BLOQUEADA (ACIONE O RÁDIO)',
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
      autoSaveMilestone();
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
      autoSaveMilestone();
      return;
    }
  }

  if (it.kind === 'door_toggle') {
    const nowOpen = shipMap.toggleDoor(it.doorId);
    audio.playDoor(nowOpen);
    return;
  }

  if (it.kind === 'door_machinery_shortcut') {
    if (it.canUnlock) {
      shipMap.unlockDoor('door_machinery_shortcut');
      audio.playDoor(true);
      ui.showFeedback('ATALHO DESTRANCADO!', 'pickup', 1500);
    } else {
      audio.playDoor(false);
      ui.showFeedback('TRANCADA PELO OUTRO LADO', 'info');
    }
    return;
  }

  if (it.kind === 'door_flooded_shortcut') {
    if (it.canUnlock) {
      shipMap.unlockDoor('door_flooded_shortcut');
      audio.playDoor(true);
      ui.showFeedback('ATALHO DESTRANCADO!', 'pickup', 1500);
    } else {
      audio.playDoor(false);
      ui.showFeedback('TRANCADA PELO OUTRO LADO', 'info');
    }
    return;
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
      autoSaveMilestone();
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
    audio.playRadioDialogue?.('system_offline');
    ui.showStorySubtitle('SISTEMA: Contenção do Porão OFFLINE. Protocolo de limpeza pendente.', 5000);
    autoSaveMilestone();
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
    heliProgress = 0.88;
    bossDefeatedNotified = false;
    shipMap.setExtractionBeacon(true);
    enemyManager.spawnExtractionAmbush();
    audio.playAlarm();
    startBossCutscene();
    autoSaveMilestone();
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
      if (!p.collected && getSectorAt(p.x, p.z, p.y || 0) === id) {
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
  const prog = getCompactProgress();
  ui.updateHUD({
    sectorLabel: SECTORS[currentSector]?.name || currentSector,
    objectiveText: getObjectiveText(),
    progressSector: prog.sector,
    progressBadge: prog.badge,
    progressGoal: prog.goal,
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
// Gamepad Manager (Xbox, DualShock 4, 8BitDo/GameSir & Generic USB/PS2)
// ---------------------------------------------------------------------------
const gamepad = createGamepadManager({
  onConnect: (info) => {
    ui.updateGamepadStatus?.(info);
    ui.showGamepadToast?.(`Controle conectado: ${info.id}`, false);
  },
  onDisconnect: () => {
    gamepadAiming = false;
    gamepadFireHeld = false;
    isAiming = mouseAiming;
    ui.updateGamepadStatus?.({ connected: false, id: '', mapping: '' });
    ui.showGamepadToast?.('Controle desconectado', true);
  },
});
ui.updateGamepadStatus?.(gamepad.getInfo());

// ---------------------------------------------------------------------------
// Main Loop
// ---------------------------------------------------------------------------
let lastTime = performance.now();
const elFpsCounter = document.getElementById('fps-counter');
let fpsFrames = 0;
let fpsLastSample = performance.now();
let fpsSmoothed = 0;
let lastFpsText = '';
let radarTimer = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  fpsFrames += 1;
  const fpsElapsed = now - fpsLastSample;
  if (fpsElapsed >= 500) {
    const instFps = (fpsFrames * 1000) / fpsElapsed;
    fpsSmoothed = fpsSmoothed > 0 ? fpsSmoothed * 0.4 + instFps * 0.6 : instFps;
    fpsFrames = 0;
    fpsLastSample = now;
    if (elFpsCounter) {
      const text = `FPS ${Math.round(fpsSmoothed)}`;
      if (text !== lastFpsText) {
        lastFpsText = text;
        elFpsCounter.textContent = text;
      }
    }
  }

  const gp = gamepad.poll(dt);

  // Extras 3D Model Viewer stage (reuses single renderer)
  if (extrasOpen) {
    if (gp.connected) {
      if (Math.abs(gp.lookX) > 0.01) {
        extrasTurntable.rotation.y += gp.lookX * dt * 2.4;
      }
      if (gp.dpadLeft) stepExtras(-1);
      else if (gp.dpadRight) stepExtras(1);
      else if (gp.dodge) {
        ui.clearGamepadFocus?.();
        ui.showExtras(false);
        ui.showStartMenu(true);
        closeExtras();
        return;
      } else if (gp.menuNav || gp.interact || gp.pause) {
        ui.handleGamepadMenuNav?.(gp.menuNav, gp.interact || gp.pause, false);
      }
    }
    if (!extrasDragging) {
      extrasTurntable.rotation.y += dt * 0.48;
    }
    if (activeExtrasPreview?.isPlayer && activeExtrasPreview?.rig?.hasBones) {
      resetPlayerRigToRest(activeExtrasPreview.rig);
      if (activeExtrasPreview.mixer) activeExtrasPreview.mixer.update(Math.min(0.05, dt));
      applyPlayerIdlePose(activeExtrasPreview.rig, now * 0.001);
    } else if (activeExtrasPreview?.mixer) {
      activeExtrasPreview.mixer.update(Math.min(0.05, dt));
    } else {
      enemyManager.animatePreviewRig?.(activeExtrasPreview, now * 0.001);
    }
    audio.updateMenuAmbience?.(dt, true);
    audio.updateTensionMusic?.(dt, 0, false);
    renderer.render(extrasScene, extrasCamera);
    return;
  }

  // Tutorial overlay (freezes gameplay; keeps rain alive if waiting before intro cutscene)
  if (ui.isTutorialOpen?.()) {
    if (gp.connected && (gp.interact || gp.pause || gp.dodge)) {
      closeTutorialOverlay();
      return;
    }
    audio.stopTension?.();
    if (tutorialPendingIntro) {
      audio.updateMenuAmbience?.(dt, true);
      shipTime += dt;
      shipMap.update(dt, shipTime, false, graphicsSettings.quality, () => {}, 4.2);
    }
    renderer.render(scene, camera);
    return;
  }

  // When paused or full map is open, freeze world simulation, enemies, rain, and physics
  if (paused || ui.isMapOpen()) {
    if (gp.connected) {
      if (ui.isMapOpen() && (gp.map || gp.dodge)) {
        ui.clearGamepadFocus?.();
        ui.closeMap();
      } else if (paused && gp.pause && !ui.isSaveLoadOpen?.()) {
        togglePause();
      } else if (gp.menuNav || gp.interact || gp.dodge || gp.pause) {
        ui.handleGamepadMenuNav?.(gp.menuNav, gp.interact || gp.pause, gp.dodge);
      }
    }
    audio.stopTension?.();
    if (ui.isMapOpen()) {
      ui.syncMapFloorTabs?.(getFloorLevel(playerGroup.position.y));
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
        lastObjectiveTarget,
        ui.getMapViewFloor ? ui.getMapViewFloor() : null
      );
    }
    renderer.render(scene, camera);
    return;
  }

  // On start menu, slow atmospheric orbit across the stormy deck & cryogenic tanks
  if (!started) {
    if (gp.connected && (gp.menuNav || gp.interact || gp.pause || gp.dodge)) {
      ui.handleGamepadMenuNav?.(gp.menuNav, gp.interact || gp.pause, gp.dodge);
    }
    shipTime += dt;
    shipMap.update(dt, shipTime, false, graphicsSettings.quality, () => {}, 4.2);
    audio.updateMenuAmbience?.(dt, true);
    audio.updateTensionMusic?.(dt, 0, false);
    const orbit = shipTime * 0.14;
    camera.position.set(11.5 + Math.sin(orbit) * 6.5, 8.2 + Math.sin(orbit * 0.7) * 0.8, 12.0 + Math.cos(orbit) * 8.5);
    camera.lookAt(-2.5, 4.2, -16);
    renderer.render(scene, camera);
    return;
  }

  // Skippable 3-shot cinematic intro over live storm (rain/waves live; timer/enemies/damage frozen)
  if (introActive) {
    if (gp.connected && (gp.interact || gp.pause || gp.dodge)) {
      finishIntro();
      return;
    }
    shipTime += dt;
    introElapsed += dt;
    shipMap.update(dt, shipTime, false, graphicsSettings.quality, () => audio.playThunder(), 4.2);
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

  // Boss Entrance Cutscene on the spotlighted Bow Helipad (skippable via Space / Enter / ESC / Gamepad)
  if (bossCutsceneActive) {
    if (gp.connected && (gp.interact || gp.pause || gp.dodge)) {
      finishBossCutscene();
      return;
    }
    shipTime += dt;
    bossCutsceneElapsed += dt;
    const t = bossCutsceneElapsed;
    shipMap.update(dt, shipTime, false, graphicsSettings.quality, () => audio.playThunder(), 4.2);
    shipMap.updateHelicopter?.(dt, true, 0.94, shipTime);
    audio.updateHelicopterSound?.(dt, true, 0.94);
    audio.updateTensionMusic?.(dt, 1.0, true);

    if (t >= 0.85 && !bossBreachTriggered) {
      bossBreachTriggered = true;
      shipMap.triggerBossBreach?.(true);
      audio.playBossBreach?.();
      audio.playBossRoar?.();
      triggerShake(0.42, 0.85);
    }

    if (t < 1.3) {
      const u = Math.min(1, t / 1.3);
      const s = u * u * (3 - 2 * u);
      _bossCamPos.set(THREE.MathUtils.lerp(2.4, 1.5, s), THREE.MathUtils.lerp(6.2, 5.9, s), THREE.MathUtils.lerp(-52.4, -54.2, s));
      _bossLookAt.set(0, 5.6, -60.5);
      ui.setIntroFade(t < 0.25 ? (0.25 - t) / 0.25 * 0.45 : 0);
    } else if (t < 3.5) {
      if (!bossCaptionSwitched && t >= 1.4) {
        bossCaptionSwitched = true;
        ui.setIntroCaption('ABERRAÇÃO DA CARGA — DERROTE A CRIATURA SOB OS HOLOFOTES!');
      }
      const u = Math.min(1, (t - 1.3) / 2.2);
      const s = u * u * (3 - 2 * u);
      const zBoss = THREE.MathUtils.lerp(-60.2, -50.2, u);
      enemyManager.setBossCutscenePose?.(0, 4.2, zBoss, Math.PI, 'walk', dt, shipTime);
      _bossCamPos.set(THREE.MathUtils.lerp(1.5, 0.0, s), THREE.MathUtils.lerp(5.9, 6.4, s), THREE.MathUtils.lerp(-54.2, -41.5, s));
      _bossLookAt.set(0, 5.9, zBoss);
      ui.setIntroFade(0);
    } else if (t < 4.7) {
      enemyManager.setBossCutscenePose?.(0, 4.2, -50.2, Math.PI, 'roar', dt, shipTime);
      if (t >= 3.65 && !bossRoar2Triggered) {
        bossRoar2Triggered = true;
        audio.playBossRoar?.();
        triggerShake(0.22, 0.5);
      }
      _bossCamPos.set(Math.sin(t * 2.2) * 0.35, 6.1, -41.8);
      _bossLookAt.set(0, 6.3, -50.2);
      ui.setIntroFade(0);
    } else {
      enemyManager.setBossCutscenePose?.(0, 4.2, -50.2, Math.PI, 'roar', dt, shipTime);
      const u = Math.min(1, (t - 4.7) / 0.7);
      const s = u * u * (3 - 2 * u);
      const px = playerGroup.position.x;
      const py = playerGroup.position.y;
      const pz = playerGroup.position.z;
      _bossEndCamPos.set(px + Math.sin(yaw) * 3.8, py + 2.3, pz + Math.cos(yaw) * 3.8);
      _bossEndLook.set(px - Math.sin(yaw) * 4.0, py + 1.45, pz - Math.cos(yaw) * 4.0);
      _bossCamPos.set(
        THREE.MathUtils.lerp(0, _bossEndCamPos.x, s),
        THREE.MathUtils.lerp(6.1, _bossEndCamPos.y, s),
        THREE.MathUtils.lerp(-41.8, _bossEndCamPos.z, s)
      );
      _bossLookAt.set(
        THREE.MathUtils.lerp(0, _bossEndLook.x, s),
        THREE.MathUtils.lerp(6.3, _bossEndLook.y, s),
        THREE.MathUtils.lerp(-50.2, _bossEndLook.z, s)
      );
      ui.setIntroFade(0);
    }

    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - dt);
      const amp = shakeStrength * (shakeTimer / Math.max(0.01, shakeDuration));
      _bossCamPos.x += (Math.random() - 0.5) * amp;
      _bossCamPos.y += (Math.random() - 0.5) * amp;
    }

    camera.position.copy(_bossCamPos);
    camera.lookAt(_bossLookAt);
    if (t >= BOSS_CUTSCENE_DURATION) {
      finishBossCutscene();
    }
    renderer.render(scene, camera);
    return;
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

  // Gamepad menu navigation on modals / game over / mission complete
  if (gp.connected && (gameOver || missionComplete || ui.isModalOpen())) {
    if (gp.menuNav || gp.interact || gp.pause || gp.dodge) {
      ui.handleGamepadMenuNav?.(gp.menuNav, gp.interact || gp.pause, gp.dodge);
    }
  }

  // Gamepad active gameplay actions & camera (no PointerLock required)
  if (gp.connected && !gameOver && !missionComplete && !ui.isModalOpen()) {
    if (gp.pause) {
      togglePause();
      renderer.render(scene, camera);
      return;
    }
    if (gp.map) {
      ui.closeModals();
      mouseAiming = false;
      gamepadAiming = false;
      gamepadFireHeld = false;
      isAiming = false;
      exitPointerLockSafe();
      ui.openMap(getObjectiveText());
      const curFloor = getFloorLevel(playerGroup.position.y);
      ui.setMapViewFloor?.(curFloor);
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
        lastObjectiveTarget,
        ui.getMapViewFloor ? ui.getMapViewFloor() : curFloor
      );
      renderer.render(scene, camera);
      return;
    }
    if (gp.interact) triggerInteract();
    if (gp.dodge) triggerDodge();
    if (gp.reload) startReload();
    if (gp.nextWeapon) cycleWeapon(1);
    if (gp.flashlight) {
      setFlashlightEnabled(!flashlightOn);
      audio.playFlashlightClick(flashlightOn);
    }
    if (gp.dpadUp) setWeapon('knife');
    else if (gp.dpadRight) setWeapon('pistol');
    else if (gp.dpadDown) setWeapon('shotgun');
    else if (gp.dpadLeft) setWeapon('smg');

    gamepadAiming = gp.aim;
    isAiming = mouseAiming || gamepadAiming;
    gamepadFireHeld = gp.fireHeld;
    if (gp.fireJustPressed) {
      audio.ensure();
      fireWeapon();
    }

    if (gp.lookX !== 0 || gp.lookY !== 0) {
      const gpBaseSens = isAiming ? 1.55 : 2.35;
      const gpSens = gpBaseSens * controlSettings.sensitivity;
      const invX = controlSettings.invertX ? -1 : 1;
      const invY = controlSettings.invertY ? -1 : 1;
      yaw -= gp.lookX * gpSens * invX * dt;
      pitch = THREE.MathUtils.clamp(pitch - gp.lookY * gpSens * invY * dt, -0.55, 0.55);
    }
  } else {
    gamepadAiming = false;
    gamepadFireHeld = false;
    isAiming = mouseAiming;
  }

  // Keyboard fallback yaw turn
  if (!gameOver && !missionComplete && !ui.isModalOpen()) {
    if (keys.ArrowLeft) yaw += 1.9 * dt;
    if (keys.ArrowRight) yaw -= 1.9 * dt;
  }

  // Movement
  const animDt = Math.min(0.05, Math.max(0, dt));
  const prevPlayerX = playerGroup.position.x;
  const prevPlayerZ = playerGroup.position.z;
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
    if (gp.connected) {
      inF += gp.moveY;
      inR += gp.moveX;
    }
    const moveMag = Math.hypot(inF, inR);
    if (moveMag > 1) {
      inF /= moveMag;
      inR /= moveMag;
    }
    lastMoveF = inF;
    lastMoveR = inR;

    if (moveMag > 0.01) {
      moving = true;
      const sprintPressed = Boolean(
        keys[kb.sprint] || (kb.sprint === 'ShiftLeft' && keys.ShiftRight) || (gp.connected && gp.sprint)
      );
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
      const baseSpd = isAiming ? WALK_SPEED * 0.58 : sprinting ? SPRINT_SPEED : WALK_SPEED;
      const spd = baseSpd * (currentEnvZone === 'freezer' ? 0.9 : currentEnvZone === 'flooded' ? 0.92 : 1.0);
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);
      tmpMoveDir.set(-sinY * inF + cosY * inR, 0, -cosY * inF - sinY * inR).normalize();
      playerGroup.position.x += tmpMoveDir.x * spd * dt;
      playerGroup.position.z += tmpMoveDir.z * spd * dt;
      enemyManager.resolvePlayerEnemyCollision(playerGroup.position);
      shipMap.resolveHorizontalCollision(playerGroup.position, PLAYER_RADIUS);

      const desiredYaw = yaw;
      lowerBodyYaw += wrapAngleRad(desiredYaw - lowerBodyYaw) * Math.min(1, dt * (isAiming ? 13 : 7.5));
      playerGroup.rotation.y = lowerBodyYaw;
    } else {
      stamina = Math.min(PLAYER_MAX_STAMINA, stamina + STAMINA_REGEN_IDLE * dt);
      if (staminaExhausted && stamina >= STAMINA_EXHAUST_RECOVER) {
        staminaExhausted = false;
      }
      const idleDiff = wrapAngleRad(yaw - lowerBodyYaw);
      if (isAiming || Math.abs(idleDiff) > 0.42) {
        lowerBodyYaw += idleDiff * Math.min(1, dt * (isAiming ? 12 : 5.2));
      }
      playerGroup.rotation.y = lowerBodyYaw;
    }
  }

  // Compute real horizontal velocity AFTER collision resolution to prevent foot sliding
  const movedHoriz = Math.hypot(playerGroup.position.x - prevPlayerX, playerGroup.position.z - prevPlayerZ);
  const instPlayerSpeed = dt > 0.0005 ? Math.min(12, movedHoriz / dt) : 0;
  playerActualSpeed = THREE.MathUtils.lerp(playerActualSpeed, instPlayerSpeed, Math.min(1, dt * 14));
  if (playerActualSpeed > 0.12 && dodgeTimer <= 0) {
    walkCycle += animDt * playerActualSpeed * 2.15;
    footstepTimer -= dt * THREE.MathUtils.clamp(playerActualSpeed / WALK_SPEED, 0.35, 1.85);
    if (footstepTimer <= 0) {
      footstepTimer = sprinting ? 0.36 : 0.46;
      audio.playFootstep(isIndoors, sprinting, currentSector, currentEnvZone);
      if (currentEnvZone === 'flooded') {
        enemyManager.alertByNoise?.(playerGroup.position, sprinting ? 14.5 : 10.5);
      }
    }
  }

  // Player animation (fluid idle, torso/hip separation, banking, full leg chain & hit spring)
  const yawDelta = wrapAngleRad(yaw - prevCameraYaw);
  prevCameraYaw = yaw;
  const yawRate = animDt > 0.001 ? THREE.MathUtils.clamp(yawDelta / animDt, -8, 8) : 0;
  const targetTwist = THREE.MathUtils.clamp(wrapAngleRad(yaw - lowerBodyYaw), -0.62, 0.62);
  torsoTwistYaw = THREE.MathUtils.lerp(torsoTwistYaw, targetTwist, Math.min(1, animDt * 15));
  const targetBank = THREE.MathUtils.clamp(-lastMoveR * (sprinting ? 0.11 : 0.07) - yawRate * 0.025, -0.16, 0.16);
  bodyBankRoll = THREE.MathUtils.lerp(bodyBankRoll, targetBank, Math.min(1, animDt * 9));

  stepSpringValue(playerHitSpring, 'pitch', 'vPitch', 0, 115, 13.5, animDt, 0.18);
  stepSpringValue(playerHitSpring, 'roll', 'vRoll', 0, 105, 12.5, animDt, 0.16);
  stepSpringValue(playerHitSpring, 'headPitch', 'vHeadPitch', 0, 130, 14.0, animDt, 0.22);

  const targetAnimSpeed = dodgeTimer > 0 ? 1.8 : THREE.MathUtils.clamp(playerActualSpeed / WALK_SPEED, 0, 1.55);
  playerAnimSpeed = THREE.MathUtils.lerp(playerAnimSpeed, targetAnimSpeed, Math.min(1, animDt * 11));
  const legSwing = playerAnimSpeed > 0.04 ? Math.sin(walkCycle) * 0.52 * Math.min(1.25, playerAnimSpeed) : 0;
  leftLegPivot.rotation.x = legSwing;
  rightLegPivot.rotation.x = -legSwing;
  leftArmPivot.rotation.x = isAiming ? 0.35 : -legSwing * 0.4;
  const weaponPoseClass = getWeaponPoseClass(weapon);
  const swingPhase = knifeSwingTimer > 0 ? 1 - knifeSwingTimer / 0.25 : 0;
  const slashSin = knifeSwingTimer > 0 ? Math.sin(swingPhase * Math.PI) : 0;
  let armPivotTarget;
  if (weaponPoseClass === 'melee') {
    armPivotTarget = knifeSwingTimer > 0 ? Math.PI / 2 - swingPhase * 1.2 : 0.62 - legSwing * 0.22;
  } else if (weaponPoseClass === 'pistol') {
    armPivotTarget = isAiming
      ? Math.PI / 2 + pitch * 0.4 + recoilPitch * 0.9
      : 0.72 - legSwing * 0.18;
  } else {
    armPivotTarget = isAiming
      ? Math.PI / 2 + pitch * 0.4 + recoilPitch * 1.2
      : 1.02 - legSwing * 0.12;
  }
  rightArmPivot.rotation.x = THREE.MathUtils.lerp(
    rightArmPivot.rotation.x,
    armPivotTarget,
    Math.min(1, animDt * 18)
  );

  if (playerRig && playerRig.hasBones) {
    const idleFactor = THREE.MathUtils.clamp(1 - playerAnimSpeed * 1.4, 0, 1);
    const breathRate = 2.15 + (1 - stamina / PLAYER_MAX_STAMINA) * 1.35;
    const breath = Math.sin(shipTime * breathRate) * (0.032 + (1 - stamina / PLAYER_MAX_STAMINA) * 0.035);
    const weightShift = Math.sin(shipTime * 0.85) * 0.022 * idleFactor;
    const headIdleYaw = Math.sin(shipTime * 0.62) * 0.095 + Math.sin(shipTime * 1.37) * 0.038;
    const headIdlePitch = Math.sin(shipTime * 0.93 + 0.8) * 0.04;
    const idleArmPhase = Math.sin(shipTime * 1.85) * 0.045 * idleFactor;

    const actuallyMoving = playerActualSpeed > 0.22;
    const desiredClip = dodgeTimer > 0
      ? 'dodge'
      : actuallyMoving && sprinting
      ? 'run'
      : actuallyMoving && lastMoveF < 0
      ? 'walk_back'
      : actuallyMoving && lastMoveF === 0 && lastMoveR < 0
      ? 'strafe_left'
      : actuallyMoving && lastMoveF === 0 && lastMoveR > 0
      ? 'strafe_right'
      : actuallyMoving
      ? 'walk'
      : 'idle';

    if (playerMixer && Object.keys(playerActions).length > 0) {
      // Reset every bone to rest pose BEFORE mixer update so untracked bones (like spine1) NEVER accumulate rotations!
      resetPlayerRigToRest(playerRig);
      setPlayerAnimState(desiredClip);
      const activeAction = playerAnimState ? playerActions[playerAnimState] : null;
      if (activeAction) {
        if (playerAnimState === 'dodge') activeAction.setEffectiveTimeScale(1.35);
        else if (playerAnimState === 'run') {
          activeAction.setEffectiveTimeScale(THREE.MathUtils.clamp(playerActualSpeed / SPRINT_SPEED, 0.55, 1.35));
        } else if (
          playerAnimState === 'walk' ||
          playerAnimState === 'walk_back' ||
          playerAnimState === 'strafe_left' ||
          playerAnimState === 'strafe_right'
        ) {
          activeAction.setEffectiveTimeScale(THREE.MathUtils.clamp(playerActualSpeed / WALK_SPEED, 0.45, 1.35));
        } else {
          activeAction.setEffectiveTimeScale(1.0);
        }
      }
      playerMixer.update(animDt);
      // Lock horizontal hips position so root motion NEVER desyncs player collider
      if (playerRig.hips) {
        const baseHipsY = playerRig.hips.bone.position.y;
        playerRig.hips.bone.position.set(
          playerRig.hips.restPos.x + weightShift,
          baseHipsY + Math.sin(shipTime * breathRate) * 0.008 * idleFactor,
          playerRig.hips.restPos.z
        );
      }
      // Rigidly clamped additive organic layer (total spine pitch <= ±0.25 rad)
      const spPitch = THREE.MathUtils.clamp(breath * 0.45 + playerHitSpring.pitch * 0.45, -0.10, 0.10);
      const sp1Pitch = THREE.MathUtils.clamp(breath * 0.35 + playerHitSpring.pitch * 0.32, -0.08, 0.08);
      const sp2Pitch = THREE.MathUtils.clamp(breath * 0.25 + playerHitSpring.pitch * 0.20, -0.07, 0.07);
      const neckPitch = THREE.MathUtils.clamp(-pitch * 0.18 + headIdlePitch * 0.4 * idleFactor + playerHitSpring.headPitch * 0.4, -0.22, 0.22);
      const neckYaw = THREE.MathUtils.clamp(torsoTwistYaw * 0.22 + headIdleYaw * 0.45 * idleFactor, -0.35, 0.35);
      const headPitchOff = THREE.MathUtils.clamp(-pitch * 0.26 + headIdlePitch * 0.6 * idleFactor + playerHitSpring.headPitch * 0.65, -0.22, 0.22);
      const headYawOff = THREE.MathUtils.clamp(torsoTwistYaw * 0.3 + headIdleYaw * 0.65 * idleFactor, -0.35, 0.35);
      const shBreath = THREE.MathUtils.clamp(breath, -0.06, 0.06);

      addPlayerBoneOffsets(playerRig.hips, 0, -torsoTwistYaw * 0.15, THREE.MathUtils.clamp(bodyBankRoll * 0.5 + weightShift * 1.4, -0.16, 0.16));
      addPlayerBoneOffsets(playerRig.spine, spPitch, torsoTwistYaw * 0.35, THREE.MathUtils.clamp(bodyBankRoll * 0.45 + playerHitSpring.roll * 0.5, -0.14, 0.14));
      addPlayerBoneOffsets(playerRig.spine1, sp1Pitch, torsoTwistYaw * 0.32, THREE.MathUtils.clamp(bodyBankRoll * 0.35 + playerHitSpring.roll * 0.35, -0.12, 0.12));
      addPlayerBoneOffsets(playerRig.spine2, sp2Pitch, torsoTwistYaw * 0.25, THREE.MathUtils.clamp(playerHitSpring.roll * 0.2, -0.10, 0.10));
      addPlayerBoneOffsets(playerRig.neck, neckPitch, neckYaw, 0);
      addPlayerBoneOffsets(playerRig.head, headPitchOff, headYawOff, THREE.MathUtils.clamp(-bodyBankRoll * 0.25, -0.1, 0.1));
      // Weapon-class arm pose (preserves all 6 weapons & RightHand mount) + subtle idle breathing phase
      const armSwing = Math.sin(walkCycle) * (0.36 * playerAnimSpeed) + idleArmPhase;
      applyWeaponArmPose(playerRig, weaponPoseClass, isAiming, armSwing, slashSin);
      addPlayerBoneOffsets(playerRig.leftShoulder, shBreath * 0.45, 0, 0);
      addPlayerBoneOffsets(playerRig.rightShoulder, shBreath * 0.38, 0, 0);
    } else {
      // Automatic procedural fallback with full UpLeg -> Leg -> Foot chain
      if (playerRig.hips) {
        const bounce = Math.abs(Math.sin(walkCycle)) * 0.038 * playerAnimSpeed + Math.sin(shipTime * breathRate) * 0.009 * idleFactor;
        playerRig.hips.bone.position.set(
          playerRig.hips.restPos.x + weightShift,
          playerRig.hips.restPos.y + bounce,
          playerRig.hips.restPos.z
        );
        setPlayerBoneOffsets(playerRig.hips, 0, -torsoTwistYaw * 0.15, THREE.MathUtils.clamp(bodyBankRoll * 0.5 + weightShift * 1.4, -0.16, 0.16));
      }
      const strideL = Math.sin(walkCycle) * (0.56 * playerAnimSpeed);
      const strideR = Math.sin(walkCycle + Math.PI) * (0.56 * playerAnimSpeed);
      const kneeL = -Math.max(0, Math.sin(walkCycle - 0.55)) * (0.72 * playerAnimSpeed);
      const kneeR = -Math.max(0, Math.sin(walkCycle + Math.PI - 0.55)) * (0.72 * playerAnimSpeed);
      const footL = Math.cos(walkCycle - 0.35) * 0.26 * playerAnimSpeed;
      const footR = Math.cos(walkCycle + Math.PI - 0.35) * 0.26 * playerAnimSpeed;
      setPlayerBoneOffsets(playerRig.leftUpLeg, strideL, 0, 0);
      setPlayerBoneOffsets(playerRig.rightUpLeg, strideR, 0, 0);
      setPlayerBoneOffsets(playerRig.leftLeg, kneeL, 0, 0);
      setPlayerBoneOffsets(playerRig.rightLeg, kneeR, 0, 0);
      setPlayerBoneOffsets(playerRig.leftFoot, footL, 0, 0);
      setPlayerBoneOffsets(playerRig.rightFoot, footR, 0, 0);

      const lean = dodgeTimer > 0 ? -0.10 : sprinting ? -0.07 : isAiming ? -0.04 : -0.02;
      const walkTwist = Math.sin(walkCycle) * 0.08 * playerAnimSpeed;
      const spPitch = THREE.MathUtils.clamp(lean + breath * 0.45 + playerHitSpring.pitch * 0.45, -0.10, 0.10);
      const sp1Pitch = THREE.MathUtils.clamp(lean * 0.5 + breath * 0.35 + playerHitSpring.pitch * 0.32, -0.08, 0.08);
      const sp2Pitch = THREE.MathUtils.clamp(lean * 0.25 + breath * 0.25 + playerHitSpring.pitch * 0.20, -0.07, 0.07);
      const neckPitch = THREE.MathUtils.clamp(-lean * 0.15 - pitch * 0.18 + headIdlePitch * 0.4 * idleFactor + playerHitSpring.headPitch * 0.4, -0.22, 0.22);
      const neckYaw = THREE.MathUtils.clamp(torsoTwistYaw * 0.22 + headIdleYaw * 0.45 * idleFactor, -0.35, 0.35);
      const headPitchOff = THREE.MathUtils.clamp(-lean * 0.25 - pitch * 0.26 + headIdlePitch * 0.6 * idleFactor + playerHitSpring.headPitch * 0.65, -0.22, 0.22);
      const headYawOff = THREE.MathUtils.clamp(torsoTwistYaw * 0.3 + headIdleYaw * 0.65 * idleFactor, -0.35, 0.35);
      const shBreath = THREE.MathUtils.clamp(breath, -0.06, 0.06);

      setPlayerBoneOffsets(playerRig.spine, spPitch, walkTwist + torsoTwistYaw * 0.35, THREE.MathUtils.clamp(bodyBankRoll * 0.45 + playerHitSpring.roll * 0.5, -0.14, 0.14));
      setPlayerBoneOffsets(playerRig.spine1, sp1Pitch, walkTwist * 0.5 + torsoTwistYaw * 0.32, THREE.MathUtils.clamp(bodyBankRoll * 0.35 + playerHitSpring.roll * 0.35, -0.12, 0.12));
      setPlayerBoneOffsets(playerRig.spine2, sp2Pitch, torsoTwistYaw * 0.25, THREE.MathUtils.clamp(playerHitSpring.roll * 0.2, -0.10, 0.10));
      setPlayerBoneOffsets(playerRig.neck, neckPitch, neckYaw, 0);
      setPlayerBoneOffsets(playerRig.head, headPitchOff, headYawOff, THREE.MathUtils.clamp(-bodyBankRoll * 0.25, -0.1, 0.1));

      const armSwing = Math.sin(walkCycle) * (0.38 * playerAnimSpeed) + idleArmPhase;
      applyWeaponArmPose(playerRig, weaponPoseClass, isAiming, armSwing, slashSin);
      addPlayerBoneOffsets(playerRig.leftShoulder, shBreath * 0.45, 0, 0);
      addPlayerBoneOffsets(playerRig.rightShoulder, shBreath * 0.38, 0, 0);
    }
  }

  // Timers
  if (fireCooldown > 0) fireCooldown -= dt;
  if (knifeSwingTimer > 0) knifeSwingTimer -= dt;
  if (
    ((leftHeld && isAiming) || gamepadFireHeld) &&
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

  // Pooled tracers & sparks (zero scene add/remove or dispose per shot)
  for (let i = 0; i < tracers.length; i++) {
    const t = tracers[i];
    if (t.life <= 0) continue;
    t.life -= dt;
    if (t.life <= 0) {
      t.life = 0;
      t.line.visible = false;
    }
  }
  for (let i = 0; i < sparks.length; i++) {
    const s = sparks[i];
    if (s.life <= 0) continue;
    s.life -= dt;
    if (s.life <= 0) {
      s.life = 0;
      s.mesh.visible = false;
    }
  }

  // Sector, floor & indoor detection
  const targetFloorY = shipMap.getFloorHeight(playerGroup.position.x, playerGroup.position.z, playerGroup.position.y);
  // Faster vertical follow + small step-up snap so stair transitions never lag or drop the player
  const floorDeltaY = targetFloorY - playerGroup.position.y;
  playerGroup.position.y = THREE.MathUtils.lerp(playerGroup.position.y, targetFloorY, Math.min(1, dt * 26));
  if (Math.abs(targetFloorY - playerGroup.position.y) < 0.015 || Math.abs(floorDeltaY) > 1.6) {
    playerGroup.position.y = targetFloorY;
  }
  currentSector = getSectorAt(playerGroup.position.x, playerGroup.position.z, playerGroup.position.y);
  if (!visitedSectors.has(currentSector)) {
    visitedSectors.add(currentSector);
    autoSaveMilestone();
  }
  isIndoors = isIndoorsAt(playerGroup.position.x, playerGroup.position.z, playerGroup.position.y);
  currentEnvZone = getEnvironmentalZone(playerGroup.position.x, playerGroup.position.z, playerGroup.position.y);
  rainActive = !isIndoors;

  // Cold vignette overlay inside Câmara Frigorífica
  coldOverlay = THREE.MathUtils.lerp(coldOverlay, currentEnvZone === 'freezer' ? 0.65 : 0, Math.min(1, dt * 3.5));
  ui.setColdVignette?.(coldOverlay);

  // Steam jet hazard inside Casa de Máquinas
  steamHitCooldown = Math.max(0, steamHitCooldown - dt);
  if (!gameOver && !missionComplete && !ui.isModalOpen()) {
    const steamHit = shipMap.checkSteamHazard?.(playerGroup.position, shipTime);
    if (steamHit?.active && steamHitCooldown <= 0) {
      steamHitCooldown = 0.9;
      playerGroup.position.x += steamHit.pushX * 0.55;
      playerGroup.position.z += steamHit.pushZ * 0.55;
      shipMap.resolveHorizontalCollision(playerGroup.position, PLAYER_RADIUS);
      audio.playSteamHiss?.();
      triggerShake(0.055, 0.2);
      ui.showFeedback('VAPOR ESCALDANTE!', 'info', 800);
      applyPlayerDamage(6, { useArmor: true, playSound: false });
    }
  }

  // Ship roll/pitch
  shipTime += dt;
  const rollRad = graphicsSettings.shipBob
    ? THREE.MathUtils.degToRad(Math.sin(shipTime * 0.9) * SHIP_ROLL_DEG_MAX)
    : 0;
  const pitchWaveRad = graphicsSettings.shipBob
    ? THREE.MathUtils.degToRad(Math.sin(shipTime * 0.63) * SHIP_PITCH_DEG_MAX)
    : 0;
  shipRollDeg = Number(THREE.MathUtils.radToDeg(rollRad).toFixed(2));

  // Weather & audio environment (fog controlled solely by shipMap.update)
  shipMap.update(dt, shipTime, isIndoors, graphicsSettings.quality, () => audio.playThunder(), playerGroup.position.y, () => audio.playHullCreak?.(), currentEnvZone);
  audio.updateEnvironment(isIndoors, generatorActive, currentEnvZone);

  // Camera far plane coherent with Silent Hill FogExp2 (avoids pointless overdraw)
  const targetCamFar = isIndoors ? 80 : 135;
  camera.far = THREE.MathUtils.lerp(camera.far, targetCamFar, Math.min(1, dt * 3));
  const targetFov = isAiming ? 42 : 60;
  currentFov = THREE.MathUtils.lerp(currentFov, targetFov, Math.min(1, dt * 10));
  if (Math.abs(camera.fov - currentFov) > 0.02 || Math.abs(camera.far - lastCamFar) > 0.5) {
    camera.fov = currentFov;
    lastCamFar = camera.far;
    camera.updateProjectionMatrix();
  }

  const totalPitch = pitch + recoilPitch + pitchWaveRad;
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const shoulderRight = isAiming ? 0.52 : 0.72;
  const distBack = isAiming ? 2.15 : 4.25;
  const pivotH = isAiming ? 1.62 : 1.78;

  tmpCamPivot.set(playerGroup.position.x, playerGroup.position.y + pivotH, playerGroup.position.z);
  tmpCamRight.set(cosY, 0, -sinY);
  tmpCamOffset.set(sinY * distBack * Math.cos(totalPitch), Math.sin(totalPitch) * distBack + 0.12, cosY * distBack * Math.cos(totalPitch));
  tmpCamDesired.copy(tmpCamPivot)
    .addScaledVector(tmpCamRight, shoulderRight)
    .add(tmpCamOffset);
  tmpCamDesired.y = Math.max(playerGroup.position.y + 0.4, tmpCamDesired.y);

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

  tmpCamOffset.set(-sinY * 22, -Math.sin(totalPitch) * 22, -cosY * 22);
  tmpCamLook.copy(tmpCamPivot)
    .addScaledVector(tmpCamRight, shoulderRight)
    .add(tmpCamOffset);
  camera.lookAt(tmpCamLook);
  camera.rotateZ(rollRad);
  camera.updateMatrixWorld();

  // Flashlight: origin ahead of the player; target along the camera view direction
  camera.getWorldDirection(tmpFlashDir);
  if (tmpFlashDir.lengthSq() < 0.0001) tmpFlashDir.set(-sinY, 0, -cosY);
  tmpFlashDir.normalize();
  tmpFlashOrigin.set(
    playerGroup.position.x,
    playerGroup.position.y + 1.5,
    playerGroup.position.z
  )
    .addScaledVector(tmpFlashDir, 0.4)
    .addScaledVector(tmpCamRight, 0.22);
  flashlight.position.copy(tmpFlashOrigin);
  flashlight.target.position.copy(tmpFlashOrigin).addScaledVector(tmpFlashDir, 14);
  flashlight.target.updateMatrixWorld();

  // Hide player body meshes if camera pulls closer than 0.75m (keeps flashlight visible!)
  playerMeshHidden = camera.position.distanceTo(tmpCamPivot) < CAM_HIDE_PLAYER_DIST;
  const usingExternalBody = Boolean(externalPlayerRoot || playerFbxRoot);
  for (let i = 0; i < playerBodyMeshes.length; i++) {
    const m = playerBodyMeshes[i];
    if (usingExternalBody && proceduralBodyMeshes.includes(m)) {
      m.visible = false;
    } else {
      m.visible = !playerMeshHidden;
    }
  }
  if (externalPlayerRoot) externalPlayerRoot.visible = !playerMeshHidden;
  if (playerFbxRoot) playerFbxRoot.visible = !playerMeshHidden;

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
      Math.atan2(aim.point.y - (playerGroup.position.y + 1.42), Math.max(0.5, horizDist)),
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
    playerGroup.position.y = shipMap.getFloorHeight(playerGroup.position.x, playerGroup.position.z, playerGroup.position.y);
  }

  // Subtle low-HP heartbeat / breathing / distant echoes / tension music
  const activeSim = started && !paused && !gameOver && !missionComplete && !introActive && !ui.isMapOpen();
  const bossSnap = enemyManager.getBossSnapshot?.();
  ui.updateBossHUD?.(activeSim ? bossSnap : null);
  audio.updateMenuAmbience?.(dt, false);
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
      audio.playRadioDialogue?.('heli_clear');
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
    if (Math.hypot(playerGroup.position.x, playerGroup.position.z - 26) > 10.5) {
      stopRadioIntro(true);
    } else {
      radioIntroTimer -= dt;
      if (radioIntroTimer <= 0) {
        radioIntroIndex += 1;
        if (radioIntroIndex >= RADIO_INTRO_LINES.length) {
          stopRadioIntro(true);
        } else {
          radioIntroTimer = 3.5;
          audio.playRadioDialogue?.(`intro_${radioIntroIndex + 1}`);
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
  const enemyInteract = enemyManager.update(dt, playerGroup.position, camera, shipTime, gameOver || missionComplete, {
    flashlightOn,
    flashlightDir: tmpFlashDir,
    isIndoors,
    onBossSlam: (dist) => {
      audio.playBossSlam?.(dist, 0);
      if (dist < 35) {
        triggerShake(Math.min(0.11, 0.03 + (1 - dist / 35) * 0.08), 0.3);
      }
    },
  });
  activeInteract = computeBestInteraction(enemyInteract);
  ui.setInteractPrompt(gameOver || missionComplete ? null : activeInteract);

  // HUD & compact radar (throttled ~20Hz, NO enemies on radar)
  renderHUD();
  lastObjectiveTarget = getObjectiveTarget();
  radarTimer -= dt;
  if (radarTimer <= 0) {
    radarTimer = 0.05;
    const nearInteractDist = computeNearestInteractiveDist(playerGroup.position.x, playerGroup.position.z);
    shipMap.drawRadar(ui.el.radar, playerGroup.position, yaw, shipTime, nearInteractDist);
  }

  renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------
// Read-only Debug Hook for Automated QA (+ optional ?qa=1 helpers)
// ---------------------------------------------------------------------------
function qaTeleportTo(x, z, y = null) {
  const nx = Number(x);
  const nz = Number(z);
  const ty = y !== null && y !== undefined ? Number(y) : shipMap.getFloorHeight(nx, nz, null);
  playerGroup.position.set(nx, ty, nz);
  shipMap.resolveHorizontalCollision(playerGroup.position, PLAYER_RADIUS);
  currentSector = getSectorAt(playerGroup.position.x, playerGroup.position.z, playerGroup.position.y);
  visitedSectors.add(currentSector);
  activeInteract = computeBestInteraction(null);
  return {
    x: Number(playerGroup.position.x.toFixed(3)),
    y: Number(playerGroup.position.y.toFixed(3)),
    z: Number(playerGroup.position.z.toFixed(3)),
    sector: currentSector,
    floor: getFloorLevel(playerGroup.position.y),
  };
}

function qaTeleportToSector(letter) {
  const key = String(letter || '').toUpperCase();
  const coords = SECTOR_TELEPORT_COORDS[key];
  if (!coords) return null;
  return qaTeleportTo(coords.x, coords.z, coords.y ?? null);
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
      introActive: introActive || (ui.isTutorialOpen?.() && tutorialPendingIntro),
      cutsceneActive: introActive,
      tutorialOpen: ui.isTutorialOpen?.() || false,
      progress: getCompactProgress(),
      introStep,
      missionComplete,
      gameOver,
      qaMode,
      difficulty,
      difficultyPreset: { ...difficultyPreset },
      objectiveTarget: lastObjectiveTarget ? { x: lastObjectiveTarget.x, z: lastObjectiveTarget.z } : null,
      hitstopActive: hitstopTimer > 0,
      currentSector,
      currentFloor: getFloorLevel(playerGroup.position.y),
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
      playerActualSpeed: Number(playerActualSpeed.toFixed(3)),
      walkCycle: Number(walkCycle.toFixed(3)),
      heliProgress: Number(heliProgress.toFixed(2)),
      boss: enemyManager.getBossSnapshot?.() || null,
      bossCutsceneActive,
      arenaLighting: shipMap.getArenaLightingState?.() || null,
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
      assetsLoaded: {
        glbProps: shipMap.getLoadedAssetsCount?.() || 0,
        enemyFbx: enemyManager.getLoadedEnemyTemplates?.() || [],
        enemyTemplates: enemyManager.getTemplateInfo?.() || {},
      },
      appVersion: APP_VERSION,
      appBuild: APP_BUILD,
      fps: Math.round(fpsSmoothed),
      safeCode: runState.safeCode,
      cameraFar: Number(camera.far.toFixed(1)),
      fogDensity: Number(fog.density.toFixed(4)),
      enemyStats: enemyManager.getSummaryStats?.() || null,
      culledEnemies: enemyManager.getSummaryStats?.().culledCount || 0,
      hudHidden: Boolean(graphicsSettings.hudHidden),
      flashlightIntensity: flashlight.intensity,
      flashlightVisible: flashlight.visible,
      audioSamplesLoaded: audio.getLoadedSampleCount?.() || 0,
      radioVoicesCount: audio.getRadioVoiceCount?.() || 0,
      hasRadioDialogue: typeof audio.playRadioDialogue === 'function',
      audioState: audio.getDebugState?.() || null,
      updateToastVisible: ui.isUpdateToastVisible?.() || false,
      envZone: currentEnvZone,
      shortcutDoorLocked: Boolean(shipMap.doors.door_machinery_shortcut?.locked),
      floodedShortcutLocked: Boolean(shipMap.doors.door_flooded_shortcut?.locked),
      mapOpt: shipMap.getMapOptimizationStats?.() || null,
      gamepad: gamepad.getInfo(),
      playerRig: {
        loaded: Boolean(playerFbxRoot),
        hasRig: Boolean(playerRig?.hasBones),
        boneCount: playerRig?.boneCount || 0,
        source: 'Character_23_Firefighter.fbx',
        armDrop: playerRig ? Number(playerRig.armDrop.toFixed(3)) : 0,
        sampleArmRot: playerRig?.leftArm
          ? [playerRig.leftArm.bone.quaternion.x, playerRig.leftArm.bone.quaternion.y, playerRig.leftArm.bone.quaternion.z, playerRig.leftArm.bone.quaternion.w].map((n) => Number(n.toFixed(4)))
          : null,
        sampleLegRot: playerRig?.leftUpLeg
          ? [playerRig.leftUpLeg.bone.quaternion.x, playerRig.leftUpLeg.bone.quaternion.y, playerRig.leftUpLeg.bone.quaternion.z, playerRig.leftUpLeg.bone.quaternion.w].map((n) => Number(n.toFixed(4)))
          : null,
        sampleSpineRot: playerRig?.spine
          ? [playerRig.spine.bone.quaternion.x, playerRig.spine.bone.quaternion.y, playerRig.spine.bone.quaternion.z, playerRig.spine.bone.quaternion.w].map((n) => Number(n.toFixed(4)))
          : null,
        sampleHeadRot: playerRig?.head
          ? [playerRig.head.bone.quaternion.x, playerRig.head.bone.quaternion.y, playerRig.head.bone.quaternion.z, playerRig.head.bone.quaternion.w].map((n) => Number(n.toFixed(4)))
          : null,
        torsoTwist: Number(torsoTwistYaw.toFixed(4)),
        hitSpringPitch: Number(playerHitSpring.pitch.toFixed(4)),
        spineAngleRad: playerRig?.spine ? Number(playerRig.spine.bone.quaternion.angleTo(playerRig.spine.restQuat).toFixed(4)) : 0,
        spine1AngleRad: playerRig?.spine1 ? Number(playerRig.spine1.bone.quaternion.angleTo(playerRig.spine1.restQuat).toFixed(4)) : 0,
        spine2AngleRad: playerRig?.spine2 ? Number(playerRig.spine2.bone.quaternion.angleTo(playerRig.spine2.restQuat).toFixed(4)) : 0,
        skinRecolored: playerSkinRecolored,
        ...(() => {
          const out = { leftHandLocal: null, rightHandLocal: null, leftPalmAxis: null, rightPalmAxis: null, extrasLeftHandLocal: null, extrasRightHandLocal: null, extrasLeftPalmAxis: null };
          const measureHand = (root, entry) => {
            if (!root || !entry) return { pos: null, palm: null };
            root.updateMatrixWorld(true);
            const rInv = root.getWorldQuaternion(new THREE.Quaternion()).invert();
            const wp = entry.bone.getWorldPosition(new THREE.Vector3());
            root.worldToLocal(wp);
            const wq = entry.bone.getWorldQuaternion(new THREE.Quaternion());
            const palm = new THREE.Vector3(0, 0, 1).applyQuaternion(rInv.multiply(wq)).normalize();
            return {
              pos: { x: Number(wp.x.toFixed(3)), y: Number(wp.y.toFixed(3)), z: Number(wp.z.toFixed(3)) },
              palm: { x: Number(palm.x.toFixed(3)), y: Number(palm.y.toFixed(3)), z: Number(palm.z.toFixed(3)) },
            };
          };
          if (playerFbxRoot && playerRig) {
            const lh = measureHand(playerFbxRoot, playerRig.leftHand);
            const rh = measureHand(playerFbxRoot, playerRig.rightHand);
            out.leftHandLocal = lh.pos;
            out.leftPalmAxis = lh.palm;
            out.rightHandLocal = rh.pos;
            out.rightPalmAxis = rh.palm;
          }
          if (activeExtrasPreview?.isPlayer && activeExtrasPreview?.rig) {
            const elh = measureHand(activeExtrasPreview.root, activeExtrasPreview.rig.leftHand);
            const erh = measureHand(activeExtrasPreview.root, activeExtrasPreview.rig.rightHand);
            out.extrasLeftHandLocal = elh.pos;
            out.extrasLeftPalmAxis = elh.palm;
            out.extrasRightHandLocal = erh.pos;
          }
          return out;
        })(),
      },
      playerAnim: {
        activeState: playerAnimState || 'procedural',
        loadedClips: Object.keys(playerActions),
        usingMixer: Boolean(playerMixer && playerAnimState && playerActions[playerAnimState]),
        hipsLocalXZ: playerRig?.hips
          ? [
              Number((playerRig.hips.bone.position.x - playerRig.hips.restPos.x).toFixed(4)),
              Number((playerRig.hips.bone.position.z - playerRig.hips.restPos.z).toFixed(4)),
            ]
          : [0, 0],
      },
      extrasOpen,
      creditsOpen: ui.isCreditsOpen?.() || false,
      brightness: graphicsSettings.brightness,
      saveSlotsCount: Object.values(loadAllSaves()).filter(Boolean).length,
      enemies: enemyManager.getDebugSnapshot(),
    };
    if (qaMode) {
      snapshot.teleportToSector = qaTeleportToSector;
      snapshot.teleportTo = qaTeleportTo;
      snapshot.setGodMode = qaSetGodMode;
      snapshot.saveSlot = (id) => saveGameToSlot(id, false);
      snapshot.loadSlot = (id) => loadGameFromSlot(id);
      snapshot.deleteSlot = (id) => {
        deleteSlotData(id);
        ui.refreshContinueButton?.();
      };
      snapshot.openExtras = () => {
        ui.showStartMenu(false);
        ui.showExtras(true);
        openExtras();
      };
      snapshot.closeExtras = () => {
        ui.showExtras(false);
        ui.showStartMenu(true);
        closeExtras();
      };
      snapshot.nextExtras = () => stepExtras(1);
      snapshot.spawnBoss = () => enemyManager.spawnBoss?.(0, 4.2, -52);
      snapshot.triggerBossCutscene = () => startBossCutscene();
      snapshot.skipBossCutscene = () => finishBossCutscene();
      snapshot.triggerTensionFlicker = () => shipMap.triggerTensionFlicker?.(() => audio.playHullCreak?.());
      snapshot.checkForUpdate = () => checkForUpdate();
      snapshot.damagePlayer = (dmg = 10) => applyPlayerDamage(dmg, { useArmor: false, playSound: false });
      snapshot.hitEnemy = (idx = 0, zone = 'body', dmgMult = 1) => {
        const target = enemyManager.enemies[idx];
        return target ? enemyManager.applyHit(target, zone, playerGroup.position, dmgMult, { flinch: true, knockback: 0.25 }) : null;
      };
      snapshot.setHudHidden = (hidden) => {
        graphicsSettings.hudHidden = Boolean(hidden);
        saveGraphicsSettings(graphicsSettings);
        applyGraphicsSettings();
        ui.syncSettingsUI?.(audio.getSettings(), graphicsSettings);
      };
      snapshot.setAimState = (aiming, nextPitch = null) => {
        mouseAiming = Boolean(aiming);
        isAiming = mouseAiming || gamepadAiming;
        if (Number.isFinite(nextPitch)) pitch = THREE.MathUtils.clamp(nextPitch, -0.78, 0.72);
      };
      snapshot.fireOnce = () => fireWeapon();
      snapshot.playRadioDialogue = (id) => audio.playRadioDialogue?.(id);
      snapshot.hasLineOfSight = (ax, ay, az, bx, by, bz) => shipMap.hasLineOfSight(ax, ay, az, bx, by, bz);
      snapshot.canEnemyAttack = (idx = 0) => enemyManager.canAttackPlayer(enemyManager.enemies[idx], playerGroup.position);
      snapshot.setEnemyPos = (idx = 0, x = 0, y = 0, z = 0) => {
        const e = enemyManager.enemies[idx];
        if (e) {
          e.root.position.set(x, y, z);
          e.state = 'PERSEGUINDO';
          e.attackCooldown = 0;
        }
      };
      snapshot.simulateEscPointerUnlock = () => {
        pointerLocked = true;
        intentionalPointerUnlock = false;
        document.dispatchEvent(new Event('pointerlockchange'));
      };
      snapshot.openNoteReader = (noteId) => ui.openNoteReader(noteId);
      snapshot.openFusePanel = () => ui.openFusePanel(inventory);
      snapshot.startNewRun = () => resetGame();
      snapshot.getSafeCode = () => runState.safeCode;
      snapshot.openKeypad = () => ui.openKeypad();
      snapshot.submitKeypad = (code) => {
        ui.openKeypad();
        for (const ch of String(code)) ui.handleKeypadDigit(ch);
        ui.handleKeypadDigit('OK');
      };
    }
    return snapshot;
  },
});

// ---------------------------------------------------------------------------
// Live Version Checker (checks ./version.json on load, every 60s & tab focus)
// ---------------------------------------------------------------------------
let pendingUpdateKey = null;
let dismissedUpdateKey = null;

async function checkForUpdate() {
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return false;
    const data = await res.json();
    if (!data || typeof data !== 'object') return false;
    const remoteVersion = String(data.version || APP_VERSION);
    const remoteBuild = Number(data.build ?? APP_BUILD);
    const isNewer = remoteVersion !== APP_VERSION || (Number.isFinite(remoteBuild) && remoteBuild > APP_BUILD);
    if (!isNewer) return false;
    const key = `${remoteVersion}#${remoteBuild}`;
    pendingUpdateKey = key;
    if (dismissedUpdateKey === key) return false;
    ui.showUpdateToast?.(remoteVersion);
    return true;
  } catch {
    // Offline or network error — fail silently with zero console noise
    return false;
  }
}

checkForUpdate();
setInterval(checkForUpdate, 60000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkForUpdate();
});

requestAnimationFrame(animate);
