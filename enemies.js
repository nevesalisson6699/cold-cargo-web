// Enemy system: Mutants (Cold Fear knockdown rule) & Fast Parasites (Exocel-inspired) + Rigged PSX FBX models
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { createCharacterTexturePack } from './textures.js?v=30';

const ENEMY_MAX_HP = 100;
const ENEMY_BODY_DAMAGE = 35;
const ENEMY_DOWNED_DURATION = 6.0;
const ENEMY_REVIVE_HP = 50;
const MUTANT_ATTACK_RANGE = 1.7;
const MUTANT_MIN_DIST = 1.15;
const MUTANT_ATTACK_COOLDOWN = 1.25;
const MUTANT_ATTACK_DAMAGE = 20;
const MUTANT_DETECT_DIST = 10.0;
const MUTANT_PATROL_SPEED = 1.3;
const MUTANT_CHASE_SPEED = 2.6;

const PARASITE_MAX_HP = 26;
const PARASITE_BODY_DAMAGE = 45; // Dies cleanly on 1-2 solid hits (fragile agile creature)
const PARASITE_MIN_DIST = 1.55;
const PARASITE_ATTACK_RANGE = 2.05;
const PARASITE_ATTACK_COOLDOWN = 1.15;
const PARASITE_ATTACK_DAMAGE = 12;
const PARASITE_DETECT_DIST = 12.0;
const PARASITE_PATROL_SPEED = 2.4;
const PARASITE_CHASE_SPEED = 4.2;

const ENEMY_HEAR_SHOT_DIST = 19;
const ENEMY_RADIUS = 0.45;
const PARASITE_RADIUS = 0.34;
const INTERACT_DIST = 2.35;

export function createEnemyManager({
  THREE,
  scene,
  shootables,
  resolveHorizontalCollision,
  hasLineOfSight,
  getFloorHeight,
  onPlayerDamage,
  onParasiteAlert,
  onEnemySound,
}) {
  const enemies = [];
  const crushParticles = [];
  let difficulty = {
    hpMult: 1.0,
    dmgMult: 1.0,
    downedDuration: ENEMY_DOWNED_DURATION,
  };

  function setDifficulty(preset) {
    if (!preset) return;
    difficulty = {
      hpMult: typeof preset.hpMult === 'number' ? preset.hpMult : 1.0,
      dmgMult: typeof preset.dmgMult === 'number' ? preset.dmgMult : 1.0,
      downedDuration:
        typeof preset.downedDuration === 'number' ? preset.downedDuration : ENEMY_DOWNED_DURATION,
    };
    for (const e of enemies) {
      if (e.state === 'MORTO') continue;
      const baseMax = e.type === 'parasite' ? PARASITE_MAX_HP : ENEMY_MAX_HP;
      const nextMax = Math.max(1, Math.round(baseMax * difficulty.hpMult));
      const ratio = e.maxHP > 0 ? e.hp / e.maxHP : 1;
      e.maxHP = nextMax;
      e.hp = e.state === 'DERRUBADO' ? 0 : Math.max(1, Math.round(nextMax * ratio));
    }
  }

  const BASE_BODY_COLOR = new THREE.Color(0x6e7d63);
  const BASE_HEAD_COLOR = new THREE.Color(0xb89c94);
  const DEAD_BODY_COLOR = new THREE.Color(0x3a3e3a);
  const FLASH_BODY_COLOR = new THREE.Color(0xff9f1c);
  const FLASH_HEAD_COLOR = new THREE.Color(0xff1e1e);
  const PARASITE_BASE_COLOR = new THREE.Color(0x1f2822);

  const charTex = createCharacterTexturePack(THREE);
  const mutantPantsMat = new THREE.MeshStandardMaterial({
    color: 0x2c323a,
    map: charTex.fabric.map,
    bumpMap: charTex.fabric.bumpMap,
    bumpScale: 0.025,
    roughnessMap: charTex.fabric.roughnessMap,
    roughness: 0.92,
    metalness: 0.05,
  });
  const crateArmorMat = new THREE.MeshStandardMaterial({
    color: 0x7c8a96,
    map: charTex.kevlarArmor.map,
    bumpMap: charTex.kevlarArmor.bumpMap,
    bumpScale: 0.035,
    roughnessMap: charTex.kevlarArmor.roughnessMap,
    roughness: 0.58,
    metalness: 0.48,
  });
  const mutantBootMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: charTex.boots.map,
    bumpMap: charTex.boots.bumpMap,
    bumpScale: 0.028,
    roughnessMap: charTex.boots.roughnessMap,
    roughness: 0.78,
    metalness: 0.18,
  });
  const mutantEyeMat = new THREE.MeshStandardMaterial({
    color: 0x18120c,
    roughness: 0.12,
    metalness: 0.85,
    emissive: 0xff8c2a,
    emissiveIntensity: 0.75,
  });
  const lootCrateMat = new THREE.MeshStandardMaterial({
    color: 0x56b847,
    roughness: 0.55,
    metalness: 0.2,
    emissive: 0x1d4d16,
    emissiveIntensity: 0.55,
  });
  const lootStripeMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  const invisibleHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  // Curated rigged PSX enemy FBX models + 512x512 PNG textures (ALL 5 have real Mixamo skeletons)
  // yawOffset = Math.PI aligns each model's authored +Z front to enemy -Z forward.
  const ENEMY_MODEL_SPECS = {
    patroller: { fbx: './assets/models/enemies/Character_Monster_06.fbx', tex: './assets/textures/enemies/Character_Monster_06.png', height: 1.85, yawOffset: Math.PI },
    runner: { fbx: './assets/models/enemies/Character_Killer_09.fbx', tex: './assets/textures/enemies/Character_Killer_09.png', height: 1.58, yawOffset: Math.PI },
    brute: { fbx: './assets/models/enemies/Character_Monster_07.fbx', tex: './assets/textures/enemies/Character_Monster_07.png', height: 2.25, yawOffset: Math.PI },
    stalker: { fbx: './assets/models/enemies/Character_Killer_01.fbx', tex: './assets/textures/enemies/Character_Killer_01.png', height: 1.85, yawOffset: Math.PI },
    spitter: { fbx: './assets/models/enemies/Character_Monster_06.fbx', tex: './assets/textures/enemies/Character_Monster_06.png', height: 1.78, yawOffset: Math.PI },
    berserker: { fbx: './assets/models/enemies/Character_Killer_01.fbx', tex: './assets/textures/enemies/Character_Killer_01.png', height: 1.9, yawOffset: Math.PI },
    boss: { fbx: './assets/models/enemies/Character_Monster_08.fbx', tex: './assets/textures/enemies/Character_Monster_08.png', height: 3.02, yawOffset: Math.PI },
  };
  const TINY_PNG_DATA_URI = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const enemyModelTemplates = {};

  // Reusable scratch quaternions/vectors for zero-GC bone animation
  const qScratchPitch = new THREE.Quaternion();
  const qScratchYaw = new THREE.Quaternion();
  const qScratchRoll = new THREE.Quaternion();
  const vScratchA = new THREE.Vector3();
  const vScratchB = new THREE.Vector3();

  const RIG_BONE_PATTERNS = {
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

  function stepSpring(obj, posKey, velKey, stiffness, damping, dt, clampAbs = 0.75) {
    const pos = Number.isFinite(obj[posKey]) ? obj[posKey] : 0;
    const vel = Number.isFinite(obj[velKey]) ? obj[velKey] : 0;
    const acc = -pos * stiffness - vel * damping;
    const nextVel = THREE.MathUtils.clamp(vel + acc * dt, -16, 16);
    const nextPos = THREE.MathUtils.clamp(pos + nextVel * dt, -clampAbs, clampAbs);
    obj[velKey] = nextVel;
    obj[posKey] = nextPos;
  }

  function createHitSpring() {
    return {
      pitch: 0, vPitch: 0,
      yaw: 0, vYaw: 0,
      roll: 0, vRoll: 0,
      headPitch: 0, vHeadPitch: 0,
      headYaw: 0, vHeadYaw: 0,
      shL: 0, vShL: 0,
      shR: 0, vShR: 0,
    };
  }

  function buildRigBinding(clone) {
    clone.updateMatrixWorld(true);
    const rootWorldQuatInv = clone.getWorldQuaternion(new THREE.Quaternion()).invert();
    const matched = {};
    let boneCount = 0;

    clone.traverse((node) => {
      if (!node.isBone) return;
      boneCount++;
      for (const [key, rx] of Object.entries(RIG_BONE_PATTERNS)) {
        if (!matched[key] && rx.test(node.name)) {
          matched[key] = node;
        }
      }
    });

    const rig = { hasBones: boneCount > 0 && Boolean(matched.hips), boneCount, entries: [], armDrop: 0.14 };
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
      rig.leftArm.bone.getWorldPosition(vScratchA);
      rig.leftForeArm.bone.getWorldPosition(vScratchB);
      const dx = vScratchB.x - vScratchA.x;
      const dy = vScratchB.y - vScratchA.y;
      const dz = vScratchB.z - vScratchA.z;
      const horiz = Math.hypot(dx, dz);
      const spreadFromDown = Math.atan2(horiz, Math.max(0.001, -dy));
      // Lower every model out of A-pose/T-pose to a natural ~11° beside torso
      rig.armDrop = Math.max(0.08, Math.min(0.95, spreadFromDown - 0.19));
    }

    return rig;
  }

  function applyIdleHorrorPose(rig) {
    if (!rig || !rig.hasBones) return;
    const drop = rig.armDrop;
    setBoneOffsets(rig.spine, -0.06, 0, 0);
    setBoneOffsets(rig.spine1, -0.04, 0, 0);
    setBoneOffsets(rig.leftShoulder, 0.04, 0, drop * 0.16);
    setBoneOffsets(rig.rightShoulder, 0.04, 0, -drop * 0.16);
    setBoneOffsets(rig.leftArm, 0.18, 0, drop);
    setBoneOffsets(rig.rightArm, 0.18, 0, -drop);
    setBoneOffsets(rig.leftForeArm, 0.44, 0, 0);
    setBoneOffsets(rig.rightForeArm, 0.44, 0, 0);
    setBoneOffsets(rig.leftHand, 0.08, 0, 0);
    setBoneOffsets(rig.rightHand, 0.08, 0, 0);
  }

  // Full arm chain (shoulder -> arm -> forearm -> hand) rebuilt from rest pose.
  // Positive pitch swings forward (-Z); armDrop keeps upper arms beside the torso.
  function applyEnemyArmChain(rig, { isChasing, speedNorm, walkCycle, atkSin, breath, flinchAmt }) {
    const drop = rig.armDrop;
    const armSwing = Math.sin(walkCycle) * (0.26 + 0.5 * speedNorm);
    const breathArm = breath * 0.6;
    const shoulderPitch = (isChasing ? 0.16 : 0.04) + atkSin * 0.2 + breathArm * 0.3 + flinchAmt * 0.12;
    setBoneOffsets(rig.leftShoulder, shoulderPitch, 0, drop * 0.16);
    setBoneOffsets(rig.rightShoulder, shoulderPitch, 0, -drop * 0.16);
    const baseArmPitch = (isChasing ? 0.72 : 0.18) + breathArm;
    setBoneOffsets(rig.leftArm, baseArmPitch - armSwing + atkSin * 1.02, 0, drop - atkSin * 0.2);
    setBoneOffsets(rig.rightArm, baseArmPitch + armSwing + atkSin * 0.96, 0, -drop + atkSin * 0.2);
    const elbowBend = (isChasing ? 0.82 : 0.44) + atkSin * 0.26 + Math.abs(armSwing) * 0.1;
    setBoneOffsets(rig.leftForeArm, elbowBend, 0, 0);
    setBoneOffsets(rig.rightForeArm, elbowBend, 0, 0);
    const wristPitch = (isChasing ? 0.16 : 0.08) + atkSin * 0.22;
    setBoneOffsets(rig.leftHand, wristPitch, 0, 0);
    setBoneOffsets(rig.rightHand, wristPitch, 0, 0);
  }

  function setBoneOffsets(entry, pitch = 0, yaw = 0, roll = 0) {
    if (!entry) return;
    entry.bone.quaternion.copy(entry.restQuat);
    if (roll !== 0 && Number.isFinite(roll)) {
      qScratchRoll.setFromAxisAngle(entry.rollAxis, roll);
      entry.bone.quaternion.premultiply(qScratchRoll);
    }
    if (yaw !== 0 && Number.isFinite(yaw)) {
      qScratchYaw.setFromAxisAngle(entry.yawAxis, yaw);
      entry.bone.quaternion.premultiply(qScratchYaw);
    }
    if (pitch !== 0 && Number.isFinite(pitch)) {
      qScratchPitch.setFromAxisAngle(entry.pitchAxis, pitch);
      entry.bone.quaternion.premultiply(qScratchPitch);
    }
  }

  function resetEnemyPose(enemy) {
    if (enemy.mixer) {
      enemy.mixer.stopAllAction();
    }
    if (enemy.rig && enemy.rig.entries) {
      for (const entry of enemy.rig.entries) {
        entry.bone.quaternion.copy(entry.restQuat);
        entry.bone.position.copy(entry.restPos);
      }
    }
    if (enemy.fbxRoot) {
      enemy.fbxRoot.position.y = 0;
      enemy.fbxRoot.rotation.set(0, 0, 0);
    }
  }

  function updateSkeletons(root) {
    root.traverse((c) => {
      if (c.isSkinnedMesh && c.skeleton) {
        c.skeleton.update();
      }
    });
  }

  function attachFbxVisual(enemy) {
    if (!enemy || enemy.fbxAttached) return;
    const tpl = enemyModelTemplates[enemy.archetype];
    if (!tpl) return;
    enemy.fbxAttached = true;

    // Hide procedural body visually WITHOUT mutating shared materials or breaking hitMesh raycasts
    const hitSet = new Set(enemy.hitMeshes || []);
    const hideProcedural = (obj) => {
      if (obj.isMesh) {
        if (hitSet.has(obj)) {
          obj.material = invisibleHitMat;
          obj.castShadow = false;
        } else {
          obj.visible = false;
        }
      }
      for (const ch of obj.children) hideProcedural(ch);
    };
    hideProcedural(enemy.bodyPivot);

    const clone = SkeletonUtils.clone(tpl.wrapper);
    const fbxMeshes = [];
    const fbxMats = [];
    const isBoss = enemy.archetype === 'boss';
    const isSpitter = enemy.archetype === 'spitter';
    const isBerserker = enemy.archetype === 'berserker';
    const archColor = isBoss
      ? 0x3b171b
      : isSpitter
      ? 0x5ca84f
      : isBerserker
      ? 0x7a3434
      : null;
    const archEmissive = isBoss
      ? 0x3a0909
      : isSpitter
      ? 0x1b4d18
      : isBerserker
      ? 0x5c1111
      : 0x000000;
    const archEmissiveInt = isBoss ? 0.42 : isSpitter ? 0.45 : isBerserker ? 0.55 : 0;

    clone.traverse((child) => {
      if (!child.isMesh) return;
      const clonedMat = child.material.clone();
      if (archColor !== null) clonedMat.color.setHex(archColor);
      if (isBoss) {
        clonedMat.roughness = 0.42;
        clonedMat.metalness = 0.12;
      }
      clonedMat.emissive = new THREE.Color(archEmissive);
      clonedMat.emissiveIntensity = archEmissiveInt;
      child.material = clonedMat;
      child.castShadow = !child.isSkinnedMesh;
      child.receiveShadow = true;
      if (child.isSkinnedMesh) child.frustumCulled = false;
      fbxMeshes.push(child);
      fbxMats.push({
        mat: clonedMat,
        baseColor: clonedMat.color.clone(),
        baseEmissive: clonedMat.emissive.clone(),
        baseEmissiveIntensity: archEmissiveInt,
      });
    });
    // Undo root.scale on boss/brute so FBX uses its exact authored height from manifest
    const s = enemy.root.scale.x || 1;
    if (s !== 1) clone.scale.setScalar(1 / s);
    enemy.bodyPivot.add(clone);
    enemy.fbxRoot = clone;
    enemy.fbxMeshes = fbxMeshes;
    enemy.fbxMats = fbxMats;
    enemy.rig = buildRigBinding(clone);
    enemy.clipCount = tpl.clips.length;
    enemy.mixer = null;
    enemy.actions = null;

    // Lightweight emissive silhouette details (zero extra dynamic lights)
    if ((isBerserker || isBoss) && enemy.rig?.head?.bone) {
      const eyeGeo = isBoss ? bossEyeGeo : berserkerEyeGeo;
      const eyeMat = isBoss ? bossEyeMat : berserkerEyeMat;
      for (const side of [-1, 1]) {
        const eyeM = new THREE.Mesh(eyeGeo, eyeMat);
        eyeM.position.set(side * (isBoss ? 0.09 : 0.055), isBoss ? 0.07 : 0.05, isBoss ? 0.15 : 0.1);
        enemy.rig.head.bone.add(eyeM);
      }
    }
    if (isBoss && enemy.rig?.spine1?.bone) {
      const coreMesh = new THREE.Mesh(bossCoreGeo, bossCoreMat);
      coreMesh.position.set(0, 0.06, 0.22);
      enemy.rig.spine1.bone.add(coreMesh);
      enemy.bossCoreMesh = coreMesh;
    }
    if (isBoss && !enemy.bossMistWisps) {
      const wisps = [];
      for (let i = 0; i < 6; i++) {
        const wm = new THREE.Mesh(bossMistGeo, bossMistMat);
        const angle = (i / 6) * Math.PI * 2;
        const rad = 0.55 + (i % 3) * 0.22;
        wm.position.set(Math.cos(angle) * rad, 0.35 + i * 0.38, Math.sin(angle) * rad);
        enemy.root.add(wm);
        wisps.push({ mesh: wm, angle, rad, phase: i * 1.17, speed: 0.48 + (i % 3) * 0.16 });
      }
      enemy.bossMistWisps = wisps;
    }

    const usableClips = tpl.clips.filter((c) => c && c.duration > 0.1);
    if (usableClips.length > 0) {
      enemy.mixer = new THREE.AnimationMixer(clone);
      enemy.actions = {};
      for (const clip of usableClips) {
        enemy.actions[clip.name.toLowerCase()] = enemy.mixer.clipAction(clip);
      }
    }

    if (enemy.state === 'MORTO') {
      resetEnemyPose(enemy);
      for (const fm of fbxMats) {
        fm.mat.color.copy(DEAD_BODY_COLOR);
        fm.mat.emissive.setHex(0x000000);
      }
    } else {
      applyIdleHorrorPose(enemy.rig);
    }
  }

  function loadEnemyFbxTemplates() {
    try {
      const fbxManager = new THREE.LoadingManager();
      fbxManager.setURLModifier((url) => {
        if (/\.(png|jpe?g|tga|bmp|webp)(\?.*)?$/i.test(url)) {
          return TINY_PNG_DATA_URI;
        }
        return url;
      });
      const fbxLoader = new FBXLoader(fbxManager);
      const texLoader = new THREE.TextureLoader();

      for (const [archetype, spec] of Object.entries(ENEMY_MODEL_SPECS)) {
        const tex = texLoader.load(spec.tex + '?v=12');
        if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
        tex.flipY = true;
        tex.anisotropy = 4;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;

        fetch(spec.fbx + '?v=12')
          .then((res) => {
            if (!res.ok) throw new Error('FBX HTTP ' + res.status);
            return res.arrayBuffer();
          })
          .then((buf) => {
            const origWarn = console.warn;
            let obj;
            console.warn = (...args) => {
              if (typeof args[0] === 'string' && args[0].includes('Vertex has more than 4 skinning weights')) {
                return;
              }
              origWarn.apply(console, args);
            };
            try {
              obj = fbxLoader.parse(buf, './assets/models/enemies/');
            } finally {
              console.warn = origWarn;
            }

            const inner = obj;
            inner.position.set(0, 0, 0);
            inner.rotation.set(0, spec.yawOffset, 0);
            inner.scale.set(1, 1, 1);

            const wrapper = new THREE.Group();
            wrapper.add(inner);
            let boneCount = 0;
            inner.traverse((child) => {
              if (child.isBone) boneCount++;
              if (!child.isMesh) return;
              child.material = new THREE.MeshStandardMaterial({
                map: tex,
                color: 0x9a9690,
                roughness: 0.94,
                metalness: 0.0,
                emissive: 0x000000,
              });
              child.castShadow = !child.isSkinnedMesh;
              child.receiveShadow = true;
              if (child.isSkinnedMesh) child.frustumCulled = false;
            });

            wrapper.updateMatrixWorld(true);
            updateSkeletons(wrapper);
            const box = new THREE.Box3().setFromObject(inner);
            const h = Math.max(0.01, box.max.y - box.min.y);
            const sc = spec.height / h;
            inner.scale.setScalar(sc);
            wrapper.updateMatrixWorld(true);
            updateSkeletons(wrapper);
            const boxScaled = new THREE.Box3().setFromObject(inner);
            const center = boxScaled.getCenter(new THREE.Vector3());
            inner.position.set(-center.x, -boxScaled.min.y, -center.z);
            wrapper.updateMatrixWorld(true);
            updateSkeletons(wrapper);

            enemyModelTemplates[archetype] = {
              wrapper,
              clips: obj.animations || [],
              hasRig: boneCount > 0,
              boneCount,
            };
            for (const e of enemies) {
              if (e.archetype === archetype) attachFbxVisual(e);
            }
          })
          .catch(() => {
            // Silent fallback to procedural enemy model
          });
      }
    } catch {
      // Silent fallback to procedural enemy model
    }
  }
  loadEnemyFbxTemplates();
  const particleGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
  const particleMat = new THREE.MeshBasicMaterial({ color: 0xd91e18 });
  const BLOOD_POOL_SIZE = 32;
  let bloodCursor = 0;
  for (let i = 0; i < BLOOD_POOL_SIZE; i++) {
    const p = new THREE.Mesh(particleGeo, particleMat);
    p.visible = false;
    scene.add(p);
    crushParticles.push({ mesh: p, vx: 0, vy: 0, vz: 0, life: 0 });
  }

  const tmpToPlayer = new THREE.Vector3();
  const tmpForward = new THREE.Vector3();
  const tmpHeadWorld = new THREE.Vector3();

  // Shared lightweight geometries/materials for v18.1 archetypes & Boss (zero GC)
  const berserkerEyeGeo = new THREE.SphereGeometry(0.022, 6, 6);
  const berserkerEyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const bossEyeGeo = new THREE.SphereGeometry(0.04, 6, 6);
  const bossEyeMat = new THREE.MeshBasicMaterial({ color: 0xff3b1f });
  const bossCoreGeo = new THREE.SphereGeometry(0.16, 8, 8);
  const bossCoreMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.78 });
  const bossMistGeo = new THREE.SphereGeometry(0.34, 6, 6);
  const bossMistMat = new THREE.MeshBasicMaterial({ color: 0x160a0d, transparent: true, opacity: 0.28, depthWrite: false });

  // Pre-allocated Spitter acid projectile pool (zero runtime allocations)
  const ACID_POOL_SIZE = 6;
  const acidGeo = new THREE.SphereGeometry(0.14, 8, 8);
  const acidMat = new THREE.MeshBasicMaterial({ color: 0x76ff33 });
  const acidProjectiles = [];
  for (let i = 0; i < ACID_POOL_SIZE; i++) {
    const mesh = new THREE.Mesh(acidGeo, acidMat);
    mesh.visible = false;
    scene.add(mesh);
    acidProjectiles.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, active: false });
  }
  let acidCursor = 0;
  let culledCount = 0;

  function spawnAcidProjectile(originX, originY, originZ, targetX, targetY, targetZ) {
    const slot = acidProjectiles[acidCursor];
    acidCursor = (acidCursor + 1) % ACID_POOL_SIZE;
    const dx = targetX - originX;
    const dy = (targetY + 1.15) - originY;
    const dz = targetZ - originZ;
    const len = Math.hypot(dx, dy, dz) || 1;
    const speed = 9.0;
    slot.mesh.position.set(originX, originY, originZ);
    slot.mesh.scale.setScalar(1);
    slot.mesh.visible = true;
    slot.vx = (dx / len) * speed;
    slot.vy = (dy / len) * speed;
    slot.vz = (dz / len) * speed;
    slot.life = 2.4;
    slot.active = true;
  }

  function isIlluminatedByFlashlight(enemyPos, playerPos, flashlightOn, flashlightDir, hasLoS) {
    if (!flashlightOn || !flashlightDir || !hasLoS) return false;
    const dx = enemyPos.x - playerPos.x;
    const dz = enemyPos.z - playerPos.z;
    const distSq = dx * dx + dz * dz;
    if (distSq > 16 * 16 || distSq < 0.16) return false;
    const dist = Math.sqrt(distSq);
    const fx = flashlightDir.x;
    const fz = flashlightDir.z;
    const fLen = Math.hypot(fx, fz);
    if (fLen < 0.001) return false;
    const dot = (dx * fx + dz * fz) / (dist * fLen);
    return dot > 0.88;
  }

  function spawnBloodBurst(worldPos, count = 10) {
    for (let i = 0; i < count; i++) {
      const slot = crushParticles[bloodCursor];
      bloodCursor = (bloodCursor + 1) % BLOOD_POOL_SIZE;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.4 + Math.random() * 2.8;
      slot.mesh.position.copy(worldPos);
      slot.mesh.scale.setScalar(1);
      slot.mesh.visible = true;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = 1.8 + Math.random() * 2.6;
      slot.vz = Math.sin(angle) * speed;
      slot.life = 0.45 + Math.random() * 0.25;
    }
  }

  function createLootMesh() {
    const g = new THREE.Group();
    g.visible = false;
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.34), lootCrateMat);
    crate.position.y = 0.12;
    crate.castShadow = true;
    g.add(crate);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.12), lootStripeMat);
    stripe.position.y = 0.16;
    g.add(stripe);
    scene.add(g);
    return g;
  }

  function createHPBar(yOffset) {
    const hpBarGroup = new THREE.Group();
    hpBarGroup.position.set(0, yOffset, 0);
    hpBarGroup.visible = false;
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.11),
      new THREE.MeshBasicMaterial({ color: 0x0b0f14, side: THREE.DoubleSide })
    );
    hpBarGroup.add(hpBg);
    const hpFillMat = new THREE.MeshBasicMaterial({ color: 0x45c445, side: THREE.DoubleSide });
    const hpFill = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.065), hpFillMat);
    hpFill.position.z = 0.005;
    hpBarGroup.add(hpFill);
    return { hpBarGroup, hpFill, hpFillMat };
  }

  function createMutant({ id, startX, startY = 0, startZ, waypoints, isReinforcement = false }) {
    const root = new THREE.Group();
    root.position.set(startX, startY, startZ);
    scene.add(root);

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const tint = 0.88 + (id % 5) * 0.06;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: BASE_BODY_COLOR.clone().multiplyScalar(tint),
      map: charTex.fabric.map,
      bumpMap: charTex.fabric.bumpMap,
      bumpScale: 0.03,
      roughnessMap: charTex.fabric.roughnessMap,
      roughness: 0.88,
      metalness: 0.08,
      emissive: 0x000000,
    });
    const headMat = new THREE.MeshStandardMaterial({
      color: BASE_HEAD_COLOR.clone().multiplyScalar(0.92 + (id % 4) * 0.05),
      map: charTex.helmet.map,
      bumpMap: charTex.helmet.bumpMap,
      bumpScale: 0.025,
      roughnessMap: charTex.helmet.roughnessMap,
      roughness: 0.56,
      metalness: 0.25,
      emissive: 0x000000,
    });

    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.16, 0.82, 0);
    const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.085, 0.78, 8), mutantPantsMat);
    leftLeg.position.y = -0.39;
    leftLeg.castShadow = true;
    leftLeg.userData = { hitZone: 'body', enemyId: id };
    leftLegPivot.add(leftLeg);
    const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.28), mutantBootMat);
    leftBoot.position.set(0, -0.75, -0.04);
    leftLegPivot.add(leftBoot);
    bodyPivot.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.16, 0.82, 0);
    const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.085, 0.78, 8), mutantPantsMat);
    rightLeg.position.y = -0.39;
    rightLeg.castShadow = true;
    rightLeg.userData = { hitZone: 'body', enemyId: id };
    rightLegPivot.add(rightLeg);
    const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.28), mutantBootMat);
    rightBoot.position.set(0, -0.75, -0.04);
    rightLegPivot.add(rightBoot);
    bodyPivot.add(rightLegPivot);

    // Tapered industrial torso with shoulder pads and collar ring
    const torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.26, 0.78, 8), bodyMat);
    torsoMesh.scale.set(1.08, 1, 0.68);
    torsoMesh.position.set(0, 1.2, -0.04);
    torsoMesh.rotation.x = 0.14;
    torsoMesh.castShadow = true;
    torsoMesh.userData = { hitZone: 'body', enemyId: id };
    bodyPivot.add(torsoMesh);

    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.26), crateArmorMat);
    chestPlate.position.set(0, 1.32, -0.14);
    chestPlate.rotation.x = 0.14;
    bodyPivot.add(chestPlate);

    for (const sx of [-0.36, 0.36]) {
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), crateArmorMat);
      pad.scale.set(1.1, 0.75, 1.0);
      pad.position.set(sx, 1.5, -0.06);
      bodyPivot.add(pad);
    }

    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.42, 1.46, -0.06);
    leftArmPivot.rotation.x = 1.28;
    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.64, 8), bodyMat);
    leftArm.position.y = -0.28;
    leftArm.castShadow = true;
    leftArm.userData = { hitZone: 'body', enemyId: id };
    leftArmPivot.add(leftArm);
    const leftFist = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.14), crateArmorMat);
    leftFist.position.y = -0.6;
    leftArmPivot.add(leftFist);
    bodyPivot.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.42, 1.46, -0.06);
    rightArmPivot.rotation.x = 1.22;
    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.64, 8), bodyMat);
    rightArm.position.y = -0.28;
    rightArm.castShadow = true;
    rightArm.userData = { hitZone: 'body', enemyId: id };
    rightArmPivot.add(rightArm);
    const rightFist = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.14), crateArmorMat);
    rightFist.position.y = -0.6;
    rightArmPivot.add(rightFist);
    bodyPivot.add(rightArmPivot);

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), headMat);
    headMesh.scale.set(0.95, 1.06, 1.02);
    headMesh.position.set(0, 1.82, -0.14);
    headMesh.castShadow = true;
    headMesh.userData = { hitZone: 'head', enemyId: id };
    bodyPivot.add(headMesh);
    // Glowing recessed eyes/visor for clearer horror silhouette in darkness
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.08), mutantEyeMat);
    visor.position.set(0, 0.03, -0.2);
    headMesh.add(visor);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.14), crateArmorMat);
    jaw.position.set(0, -0.14, -0.12);
    headMesh.add(jaw);

    const { hpBarGroup, hpFill, hpFillMat } = createHPBar(2.32);
    root.add(hpBarGroup);
    const lootGroup = createLootMesh();
    const hitMeshes = [torsoMesh, leftLeg, rightLeg, leftArm, rightArm, headMesh];
    shootables.push(...hitMeshes);

    const scaledMaxHP = Math.max(1, Math.round(ENEMY_MAX_HP * difficulty.hpMult));

    return {
      id,
      type: 'mutant',
      isReinforcement,
      maxHP: scaledMaxHP,
      startX,
      startY,
      startZ,
      waypoints,
      waypointIndex: 0,
      root,
      bodyPivot,
      leftLegPivot,
      rightLegPivot,
      leftArmPivot,
      rightArmPivot,
      headMesh,
      bodyMat,
      headMat,
      hpBarGroup,
      hpFill,
      hpFillMat,
      lootGroup,
      hitMeshes,
      state: 'PATRULHA',
      hp: scaledMaxHP,
      downedTimer: 0,
      attackCooldown: 0,
      attackAnimTimer: 0,
      flinchTimer: 0,
      moveSpeed: 0,
      walkCycle: Math.random() * Math.PI * 2,
      flashTimer: 0,
      flashZone: null,
      looted: false,
      damaged: false,
      hissed: false,
    };
  }

  function createParasite({ id, startX, startY = 0, startZ, waypoints, isReinforcement = false }) {
    const root = new THREE.Group();
    root.position.set(startX, startY, startZ);
    scene.add(root);

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const pTint = 0.86 + (id % 4) * 0.09;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: PARASITE_BASE_COLOR.clone().multiplyScalar(pTint),
      map: charTex.parasiteShell.map,
      bumpMap: charTex.parasiteShell.bumpMap,
      bumpScale: 0.035,
      roughness: 0.28,
      metalness: 0.42,
      emissive: 0x000000,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });

    // Segmented organic carapace body
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), bodyMat);
    shell.scale.set(0.95, 0.56, 1.25);
    shell.position.set(0, 0.34, 0);
    shell.castShadow = true;
    shell.userData = { hitZone: 'body', enemyId: id };
    bodyPivot.add(shell);

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.52), crateArmorMat);
    ridge.position.set(0, 0.48, 0.04);
    bodyPivot.add(ridge);

    // Glowing twin eyes + front mandibles
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), eyeMat);
    eye.position.set(0, 0.36, -0.35);
    eye.userData = { hitZone: 'head', enemyId: id };
    bodyPivot.add(eye);
    for (const mx of [-0.14, 0.14]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 6), crateArmorMat);
      fang.rotation.x = -Math.PI / 2;
      fang.position.set(mx, 0.28, -0.44);
      bodyPivot.add(fang);
    }

    // 4 splayed legs
    const legs = [];
    const legOffsets = [
      [-0.3, -0.22, 0.45],
      [0.3, -0.22, -0.45],
      [-0.3, 0.22, 0.45],
      [0.3, 0.22, -0.45],
    ];
    for (const [lx, lz, rz] of legOffsets) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.08), bodyMat);
      leg.position.set(lx, 0.18, lz);
      leg.rotation.z = rz;
      leg.userData = { hitZone: 'body', enemyId: id };
      bodyPivot.add(leg);
      legs.push(leg);
    }

    // Generous invisible hitbox so moving low parasites are easy to shoot cleanly
    const hitboxMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const hitbox = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.24, 1.08), hitboxMat);
    hitbox.position.set(0, 0.62, 0);
    hitbox.userData = { hitZone: 'body', enemyId: id };
    bodyPivot.add(hitbox);

    const { hpBarGroup, hpFill, hpFillMat } = createHPBar(1.48);
    root.add(hpBarGroup);
    const lootGroup = createLootMesh();
    const hitMeshes = [shell, eye, ...legs, hitbox];
    shootables.push(...hitMeshes);

    const scaledMaxHP = Math.max(1, Math.round(PARASITE_MAX_HP * difficulty.hpMult));

    return {
      id,
      type: 'parasite',
      isReinforcement,
      maxHP: scaledMaxHP,
      startX,
      startY,
      startZ,
      waypoints,
      waypointIndex: 0,
      root,
      bodyPivot,
      headMesh: eye,
      bodyMat,
      headMat: eyeMat,
      legs,
      hpBarGroup,
      hpFill,
      hpFillMat,
      lootGroup,
      hitMeshes,
      state: 'PATRULHA',
      hp: scaledMaxHP,
      downedTimer: 0,
      attackCooldown: 0,
      attackAnimTimer: 0,
      flinchTimer: 0,
      moveSpeed: 0,
      walkCycle: Math.random() * Math.PI * 2,
      flashTimer: 0,
      flashZone: null,
      looted: false,
      damaged: false,
      hissed: false,
    };
  }

  let nextId = 1;

  // Pool of valid spawn points across Level 0 (Y=0) & Level 1 (Y=4.2), all >14m from stern boat spawn (0,0,26)
  const SPAWN_POOL = [
    // Level 0 — Central Corridor, Infirmary, Galley & Cabins (Sector B)
    { sector: 'B', type: 'mutant', archetype: 'stalker', locomotionStyle: 'ambush', x: 0.0, y: 0, z: -2.0, wps: [{ x: 0.0, z: -2.0 }, { x: 0.0, z: 6.0 }] },
    { sector: 'B', type: 'mutant', archetype: 'berserker', locomotionStyle: 'erratic', x: -6.5, y: 0, z: 6.5, wps: [{ x: -6.5, z: 6.5 }, { x: -4.2, z: 8.0 }] },
    { sector: 'B', type: 'mutant', archetype: 'spitter', locomotionStyle: 'erratic', x: 5.5, y: 0, z: 6.0, wps: [{ x: 5.5, z: 6.0 }, { x: 4.0, z: 9.0 }] },
    { sector: 'B', type: 'parasite', archetype: 'runner', x: -6.0, y: 0, z: -8.0, wps: [{ x: -6.0, z: -8.0 }, { x: -4.2, z: -8.0 }] },
    { sector: 'B', type: 'mutant', archetype: 'patroller', x: 6.0, y: 0, z: -8.0, wps: [{ x: 6.0, z: -8.0 }, { x: 4.2, z: -8.0 }] },
    // Level 0 — Porão de Carga (Sector D)
    { sector: 'D', type: 'mutant', archetype: 'brute', x: -12.0, y: 0, z: -24.0, wps: [{ x: -10.0, z: -20.0 }, { x: -16.0, z: -22.0 }] },
    { sector: 'D', type: 'parasite', archetype: 'runner', x: -16.0, y: 0, z: -18.0, wps: [{ x: -16.0, z: -18.0 }, { x: -8.0, z: -18.0 }] },
    { sector: 'D', type: 'mutant', archetype: 'spitter', locomotionStyle: 'erratic', x: -9.5, y: 0, z: -26.5, wps: [{ x: -9.5, z: -26.5 }, { x: -14.0, z: -24.0 }] },
    // Level 0 — Câmara Frigorífica (Sector D)
    { sector: 'D', type: 'mutant', archetype: 'stalker', locomotionStyle: 'ambush', x: -15.5, y: 0, z: -45.0, wps: [{ x: -15.5, z: -45.0 }, { x: -15.5, z: -36.5 }] },
    // Level 0 — Alojamento Inundado (Sector D)
    { sector: 'D', type: 'parasite', archetype: 'runner', x: -10.2, y: 0, z: -56.0, wps: [{ x: -10.2, z: -56.0 }, { x: -8.5, z: -61.0 }] },
    { sector: 'D', type: 'mutant', archetype: 'berserker', locomotionStyle: 'erratic', x: -16.5, y: 0, z: -58.5, wps: [{ x: -16.5, z: -58.5 }, { x: -11.0, z: -56.0 }] },
    // Level 0 — Praça de Máquinas (Sector C)
    { sector: 'C', type: 'mutant', archetype: 'brute', x: 10.0, y: 0, z: -18.0, wps: [{ x: 8.0, z: -18.0 }, { x: 10.5, z: -26.0 }] },
    { sector: 'C', type: 'parasite', archetype: 'runner', x: 16.0, y: 0, z: -26.0, wps: [{ x: 16.0, z: -26.0 }, { x: 8.0, z: -26.0 }] },
    { sector: 'C', type: 'mutant', archetype: 'spitter', locomotionStyle: 'erratic', x: 13.5, y: 0, z: -22.5, wps: [{ x: 13.5, z: -22.5 }, { x: 8.5, z: -22.5 }] },
    // Level 0 — Casa de Máquinas (Sector C)
    { sector: 'C', type: 'mutant', archetype: 'patroller', x: 17.0, y: 0, z: -47.0, wps: [{ x: 17.0, z: -47.0 }, { x: 17.0, z: -35.5 }] },
    { sector: 'C', type: 'mutant', archetype: 'berserker', locomotionStyle: 'ambush', x: 7.5, y: 0, z: -45.5, wps: [{ x: 7.5, z: -45.5 }, { x: 12.5, z: -45.5 }] },
    // Level 0 — Sala de Bombas (Sector C)
    { sector: 'C', type: 'mutant', archetype: 'brute', x: 15.5, y: 0, z: -58.0, wps: [{ x: 15.5, z: -58.0 }, { x: 8.0, z: -58.0 }] },
    { sector: 'C', type: 'mutant', archetype: 'spitter', locomotionStyle: 'erratic', x: 10.0, y: 0, z: -56.0, wps: [{ x: 10.0, z: -56.0 }, { x: 16.0, z: -56.0 }] },
    // Level 1 — Convés Superior (Sector A)
    { sector: 'A', type: 'mutant', archetype: 'patroller', x: -6.0, y: 4.2, z: -10.0, wps: [{ x: -6.0, z: -10.0 }, { x: 6.0, z: -10.0 }] },
    { sector: 'A', type: 'parasite', archetype: 'runner', x: 6.0, y: 4.2, z: -26.0, wps: [{ x: 6.0, z: -26.0 }, { x: 6.0, z: -12.0 }] },
    { sector: 'A', type: 'mutant', archetype: 'berserker', locomotionStyle: 'erratic', x: -9.5, y: 4.2, z: -20.0, wps: [{ x: -9.5, z: -20.0 }, { x: -4.0, z: -14.0 }] },
    // Level 1 — Proa / Arena Final (Sector E)
    { sector: 'E', type: 'mutant', archetype: 'stalker', locomotionStyle: 'ambush', x: 0.0, y: 4.2, z: -44.0, wps: [{ x: -8.0, z: -44.0 }, { x: 8.0, z: -44.0 }] },
  ];

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function spawnFromSpec(spec, isReinforcement = false) {
    const factory = spec.type === 'parasite' ? createParasite : createMutant;
    const e = factory({
      id: nextId++,
      startX: spec.x,
      startY: spec.y ?? 0,
      startZ: spec.z,
      waypoints: spec.wps,
      isReinforcement,
    });
    e.archetype = spec.archetype || (spec.type === 'parasite' ? 'runner' : 'patroller');
    e.locomotionStyle = spec.locomotionStyle || (
      e.archetype === 'runner'
        ? 'crawler'
        : e.archetype === 'patroller'
        ? 'limp'
        : e.archetype === 'spitter' || e.archetype === 'berserker'
        ? 'erratic'
        : 'predator'
    );
    e.ambushWaiting = e.locomotionStyle === 'ambush';
    e.spitCooldown = 1.6 + Math.random() * 1.2;
    e.berserkerBoostTimer = 0;
    e.bossSlamTimer = 4.6 + Math.random() * 1.8;
    e.bossSlamAnim = 0;
    e.culled = false;
    e.headTrackYaw = 0;
    e.headTrackPitch = 0;
    e.hitSpring = createHitSpring();
    e.ragdoll = null;
    if (e.archetype === 'brute') {
      e.maxHP = Math.round(e.maxHP * 1.9);
      e.hp = e.maxHP;
      e.root.scale.setScalar(1.26);
      e.speedMult = 0.78;
      e.bodyMat.color.multiplyScalar(0.82);
    } else if (e.archetype === 'stalker') {
      e.speedMult = 1.18;
      e.bodyMat.color.multiplyScalar(0.58);
    } else if (e.archetype === 'spitter') {
      e.maxHP = Math.max(1, Math.round(e.maxHP * 0.85));
      e.hp = e.maxHP;
      e.speedMult = 0.92;
      e.bodyMat.color.setHex(0x5ca84f);
      e.bodyMat.emissive.setHex(0x1b4d18);
      e.bodyMat.emissiveIntensity = 0.45;
    } else if (e.archetype === 'berserker') {
      e.maxHP = Math.max(1, Math.round(55 * difficulty.hpMult));
      e.hp = e.maxHP;
      e.speedMult = 1.32;
      e.bodyMat.color.setHex(0x7a3434);
      e.bodyMat.emissive.setHex(0x5c1111);
      e.bodyMat.emissiveIntensity = 0.55;
    } else if (e.archetype === 'boss') {
      e.maxHP = Math.round(520 * difficulty.hpMult);
      e.hp = e.maxHP;
      e.root.scale.setScalar(1.78);
      e.speedMult = 0.96;
      e.state = 'PERSEGUINDO';
      e.bodyMat.color.setHex(0x3b171b);
      e.bodyMat.emissive.setHex(0x3a0909);
      e.bodyMat.emissiveIntensity = 0.42;
      e.headMat.color.setHex(0x3a1014);
    }
    enemies.push(e);
    attachFbxVisual(e);
    return e;
  }

  let activeBoss = null;
  function spawnBoss(x = 0, y = 4.2, z = -52, { inCutscene = false } = {}) {
    if (activeBoss && activeBoss.state !== 'MORTO') {
      if (inCutscene) {
        activeBoss.inCutscene = true;
        activeBoss.root.position.set(x, y, z);
        activeBoss.root.rotation.y = Math.PI;
      }
      return activeBoss;
    }
    activeBoss = spawnFromSpec({
      sector: 'E',
      type: 'mutant',
      archetype: 'boss',
      x,
      y,
      z,
      wps: [{ x: -8.0, z: -52 }, { x: 8.0, z: -52 }],
    }, true);
    activeBoss.inCutscene = Boolean(inCutscene);
    if (inCutscene) activeBoss.root.rotation.y = Math.PI;
    return activeBoss;
  }

  function setBossCutscenePose(x, y, z, rotY, mode = 'walk', dt = 0.016, timeSec = 0) {
    if (!activeBoss || activeBoss.state === 'MORTO') return;
    activeBoss.inCutscene = true;
    activeBoss.root.position.set(x, y, z);
    activeBoss.root.rotation.y = rotY;
    const animDt = Math.min(0.05, Math.max(0.001, dt));
    activeBoss.walkCycle = (activeBoss.walkCycle || 0) + animDt * (mode === 'walk' ? 6.2 : 1.4);
    if (activeBoss.rig?.hasBones) {
      const rig = activeBoss.rig;
      const drop = rig.armDrop;
      if (mode === 'roar') {
        const pulse = Math.sin(timeSec * 12) * 0.04;
        setBoneOffsets(rig.hips, 0.06, 0, 0);
        setBoneOffsets(rig.spine, 0.22 + pulse, 0, 0);
        setBoneOffsets(rig.spine1, 0.16, 0, 0);
        setBoneOffsets(rig.neck, 0.24, 0, 0);
        setBoneOffsets(rig.head, 0.3 + pulse, Math.sin(timeSec * 8) * 0.06, 0);
        setBoneOffsets(rig.leftUpLeg, 0.18, 0, 0.1);
        setBoneOffsets(rig.rightUpLeg, -0.14, 0, -0.1);
        setBoneOffsets(rig.leftLeg, -0.22, 0, 0);
        setBoneOffsets(rig.rightLeg, -0.12, 0, 0);
        setBoneOffsets(rig.leftArm, 1.35 + pulse, 0, drop - 0.55);
        setBoneOffsets(rig.rightArm, 1.35 + pulse, 0, -drop + 0.55);
        setBoneOffsets(rig.leftForeArm, 0.55, 0, 0);
        setBoneOffsets(rig.rightForeArm, 0.55, 0, 0);
      } else {
        const p = activeBoss.walkCycle;
        setBoneOffsets(rig.hips, 0.04, Math.sin(p) * 0.12, Math.sin(p) * 0.06);
        setBoneOffsets(rig.spine, -0.22, Math.sin(p - 0.2) * 0.14, 0);
        setBoneOffsets(rig.spine1, -0.14, Math.sin(p - 0.2) * 0.1, 0);
        setBoneOffsets(rig.neck, 0.12, 0, 0);
        setBoneOffsets(rig.head, 0.16, 0, 0);
        setBoneOffsets(rig.leftUpLeg, Math.sin(p) * 0.72, 0, 0);
        setBoneOffsets(rig.rightUpLeg, Math.sin(p + Math.PI) * 0.72, 0, 0);
        setBoneOffsets(rig.leftLeg, -Math.max(0, Math.sin(p - 0.5)) * 0.78, 0, 0);
        setBoneOffsets(rig.rightLeg, -Math.max(0, Math.sin(p + Math.PI - 0.5)) * 0.78, 0, 0);
        applyEnemyArmChain(rig, { isChasing: true, speedNorm: 1.0, walkCycle: p - 0.35, atkSin: 0, breath: 0, flinchAmt: 0 });
      }
    }
    if (activeBoss.fbxRoot) {
      activeBoss.fbxRoot.position.y = mode === 'walk' ? Math.abs(Math.sin(activeBoss.walkCycle)) * 0.05 : 0;
      activeBoss.fbxRoot.rotation.x = mode === 'roar' ? 0.14 : -0.06;
    }
  }

  function endBossCutscene(finalX = 0, finalY = 4.2, finalZ = -50.2) {
    if (!activeBoss) return;
    activeBoss.root.position.set(finalX, finalY, finalZ);
    activeBoss.root.rotation.y = Math.PI;
    activeBoss.inCutscene = false;
    if (activeBoss.state !== 'MORTO') activeBoss.state = 'PERSEGUINDO';
    if (activeBoss.fbxRoot) {
      activeBoss.fbxRoot.position.y = 0;
      activeBoss.fbxRoot.rotation.x = 0;
    }
  }

  function getBossSnapshot() {
    if (!activeBoss) return null;
    return {
      hp: Math.max(0, Math.round(activeBoss.hp)),
      maxHP: activeBoss.maxHP,
      state: activeBoss.state,
    };
  }

  function getThreatLevel() {
    let level = 0;
    for (const e of enemies) {
      if (e.state === 'MORTO') continue;
      if (e.archetype === 'boss') level = Math.max(level, 1.0);
      else if (e.state === 'ATACANDO') level = Math.max(level, 0.85);
      else if (e.state === 'PERSEGUINDO') level = Math.max(level, 0.62);
      else if (e.state === 'INVESTIGANDO') level = Math.max(level, 0.3);
    }
    return level;
  }

  function spawnInitialEnemies() {
    // Guarantee player starts alone (>14m from (0,0,26)) with varied sectors, archetypes & ambush styles
    const picked = new Set();
    const bySector = ['A', 'B', 'C', 'D', 'E'];
    for (const sec of bySector) {
      const candidates = shuffle(SPAWN_POOL.filter((s) => s.sector === sec));
      if (candidates.length > 0) {
        spawnFromSpec(candidates[0], false);
        picked.add(candidates[0]);
      }
    }
    // Guarantee at least 1 spitter, 1 berserker, and 1 ambush enemy on every run
    for (const pred of [
      (s) => s.archetype === 'spitter',
      (s) => s.archetype === 'berserker',
      (s) => s.locomotionStyle === 'ambush',
    ]) {
      if ([...picked].some(pred)) continue;
      const cand = shuffle(SPAWN_POOL.filter((s) => !picked.has(s) && pred(s)))[0];
      if (cand) {
        spawnFromSpec(cand, false);
        picked.add(cand);
      }
    }
    // Fill remaining variety up to 9-10 active enemies across ship wings
    const extras = shuffle(SPAWN_POOL.filter((s) => !picked.has(s) && (s.sector === 'B' || s.sector === 'C' || s.sector === 'D' || s.sector === 'A')));
    const targetCount = 10;
    for (let i = 0; i < extras.length && picked.size < targetCount; i++) {
      spawnFromSpec(extras[i], false);
      picked.add(extras[i]);
    }
  }

  function spawnDelayedReinforcement(playerPos, camera) {
    const fwdX = camera ? -Math.sin(camera.rotation.y || 0) : 0;
    const fwdZ = camera ? -Math.cos(camera.rotation.y || 0) : -1;
    const candidates = shuffle(SPAWN_POOL).filter((s) => {
      if (!playerPos) return true;
      const dx = s.x - playerPos.x;
      const dz = s.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 14) return false;
      const dot = (fwdX * dx + fwdZ * dz) / Math.max(0.01, dist);
      return dot < 0.35; // outside player's forward field of view
    });
    const pick = candidates[0] || shuffle(SPAWN_POOL)[0];
    if (pick) spawnFromSpec(pick, true);
  }

  spawnInitialEnemies();

  function spawnGeneratorAmbush() {
    spawnFromSpec({
      sector: 'B',
      type: 'parasite',
      archetype: 'runner',
      x: 0.0,
      y: 0,
      z: -12.0,
      wps: [{ x: 0.0, z: -12.0 }, { x: 0.0, z: -2.0 }],
    }, true);
    spawnFromSpec({
      sector: 'A',
      type: 'mutant',
      archetype: 'patroller',
      x: 8.0,
      y: 4.2,
      z: -18.0,
      wps: [{ x: 6.0, z: -12.0 }, { x: 8.0, z: -28.0 }],
    }, true);
  }

  function spawnExtractionAmbush() {
    spawnFromSpec({
      sector: 'E',
      type: 'parasite',
      archetype: 'runner',
      x: -8.0,
      y: 4.2,
      z: -44.0,
      wps: [{ x: -8.0, z: -44.0 }, { x: 0, z: -48.0 }],
    }, true);
    spawnFromSpec({
      sector: 'E',
      type: 'mutant',
      archetype: 'patroller',
      x: 8.0,
      y: 4.2,
      z: -44.0,
      wps: [{ x: 8.0, z: -44.0 }, { x: 0, z: -48.0 }],
    }, true);
  }

  function getById(id) {
    return enemies.find((e) => e.id === id) || null;
  }

  const MIN_CORPSE_SEPARATION = 1.15;

  function removeHitMeshesFromShootables(enemy) {
    for (const m of enemy.hitMeshes) {
      const idx = shootables.indexOf(m);
      if (idx !== -1) shootables.splice(idx, 1);
    }
  }

  function applyKnockbackAwayFrom(enemy, playerPos, minSep = MIN_CORPSE_SEPARATION) {
    if (!playerPos) return;
    const pos = enemy.root.position;
    let dx = pos.x - playerPos.x;
    let dz = pos.z - playerPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < minSep) {
      if (dist > 0.001) {
        dx /= dist;
        dz /= dist;
      } else {
        dx = -Math.sin(enemy.root.rotation.y);
        dz = -Math.cos(enemy.root.rotation.y);
        if (Math.hypot(dx, dz) < 0.001) {
          dx = 0;
          dz = 1;
        }
      }
      const push = minSep - dist + 0.08;
      pos.x += dx * push;
      pos.z += dz * push;
      const radius = enemy.type === 'parasite' ? PARASITE_RADIUS : ENEMY_RADIUS;
      resolveHorizontalCollision(pos, radius);
    }
    if (getFloorHeight) pos.y = getFloorHeight(pos.x, pos.z, pos.y);
  }

  function killEnemy(enemy, wasHeadCrush = false, playerPos = null) {
    enemy.state = 'MORTO';
    enemy.hp = 0;
    enemy.downedTimer = 0;
    enemy.moveSpeed = 0;
    enemy.hpBarGroup.visible = false;
    resetEnemyPose(enemy);
    removeHitMeshesFromShootables(enemy);
    applyKnockbackAwayFrom(enemy, playerPos, MIN_CORPSE_SEPARATION);
    const fy = getFloorHeight ? getFloorHeight(enemy.root.position.x, enemy.root.position.z, enemy.root.position.y) : enemy.root.position.y;
    enemy.root.position.y = fy;

    // Articulated ragdoll-style collapse state (driven smoothly in update loop)
    const isCrawler = enemy.locomotionStyle === 'crawler';
    let fallDir = -1;
    if (playerPos) {
      const fx = -Math.sin(enemy.root.rotation.y);
      const fz = -Math.cos(enemy.root.rotation.y);
      const dx = enemy.root.position.x - playerPos.x;
      const dz = enemy.root.position.z - playerPos.z;
      const dot = fx * dx + fz * dz;
      fallDir = dot >= 0 ? -1 : 1;
    }
    const sideDir = Math.random() < 0.5 ? -1 : 1;
    enemy.ragdoll = {
      active: true,
      settled: false,
      t: 0,
      isCrawler,
      fallDir,
      sideDir,
      pitch: 0,
      vPitch: (isCrawler ? 3.2 : 4.2) * fallDir,
      roll: 0,
      vRoll: sideDir * (1.8 + Math.random() * 1.4),
      spineCurl: 0,
      vSpine: fallDir * 4.8,
      headWhip: wasHeadCrush ? 0.55 : 0,
      vHead: fallDir * 7.2,
      kneeL: 0,
      kneeR: 0,
      armSpreadL: 0,
      armSpreadR: 0,
      armFlopL: 0,
      armFlopR: 0,
      targetKneeL: 0.45 + Math.random() * 0.55,
      targetKneeR: 0.35 + Math.random() * 0.65,
      targetArmSpreadL: 0.35 + Math.random() * 0.55,
      targetArmSpreadR: 0.4 + Math.random() * 0.55,
      targetArmFlopL: 0.2 + Math.random() * 0.6,
      targetArmFlopR: 0.2 + Math.random() * 0.6,
      floorY: fy,
    };

    if (enemy.type === 'mutant') {
      enemy.headMesh.scale.setScalar(wasHeadCrush ? 0.35 : 0.62);
      enemy.headMat.color.setHex(0x521212);
      enemy.headMat.emissive.setHex(0x000000);
    }
    enemy.bodyMat.color.copy(DEAD_BODY_COLOR);
    enemy.bodyMat.emissive.setHex(0x000000);
    if (enemy.fbxMats) {
      for (const fm of enemy.fbxMats) {
        fm.mat.color.copy(DEAD_BODY_COLOR);
        fm.mat.emissive.setHex(0x000000);
      }
    }

    enemy.headMesh.getWorldPosition(tmpHeadWorld);
    tmpHeadWorld.y = Math.max(fy + 0.25, tmpHeadWorld.y);
    spawnBloodBurst(tmpHeadWorld, wasHeadCrush ? 14 : enemy.type === 'parasite' ? 7 : 9);

    if (!enemy.looted) {
      enemy.lootGroup.position.set(enemy.root.position.x + 0.55, fy, enemy.root.position.z + 0.35);
      enemy.lootGroup.visible = true;
    }
    const deathDist = playerPos ? enemy.root.position.distanceTo(playerPos) : 6;
    onEnemySound?.('death', enemy.type, deathDist, 0);
  }

  function applyHit(enemy, zone, playerPos = null, dmgMult = 1, opts = {}) {
    if (!enemy || enemy.state === 'MORTO') return { valid: false, killed: false };
    enemy.flashZone = zone;
    enemy.flashTimer = 0.2;
    enemy.flinchTimer = opts.flinch ? 0.18 : 0.1;
    enemy.damaged = true;
    if (enemy.ambushWaiting) {
      enemy.ambushWaiting = false;
      enemy.state = 'PERSEGUINDO';
    }
    if (enemy.archetype === 'berserker') {
      enemy.berserkerBoostTimer = Math.max(enemy.berserkerBoostTimer || 0, 3.0);
    }

    // Localized spring-damper physical whip on hit (ragdoll micro-reaction)
    if (!enemy.hitSpring) enemy.hitSpring = createHitSpring();
    const hs = enemy.hitSpring;
    let side = Math.random() < 0.5 ? -1 : 1;
    if (playerPos) {
      const rx = Math.cos(enemy.root.rotation.y);
      const rz = -Math.sin(enemy.root.rotation.y);
      const toX = playerPos.x - enemy.root.position.x;
      const toZ = playerPos.z - enemy.root.position.z;
      side = rx * toX + rz * toZ >= 0 ? 1 : -1;
    }
    const power = Math.min(1.5, Math.max(0.55, dmgMult + 0.4));
    if (zone === 'head') {
      hs.vHeadPitch = THREE.MathUtils.clamp(hs.vHeadPitch + 11.0 * power, -16, 16);
      hs.vHeadYaw = THREE.MathUtils.clamp(hs.vHeadYaw + side * 8.5 * power, -16, 16);
      hs.vPitch = THREE.MathUtils.clamp(hs.vPitch + 5.5 * power, -16, 16);
    } else {
      hs.vPitch = THREE.MathUtils.clamp(hs.vPitch + 6.2 * power, -16, 16);
      hs.vRoll = THREE.MathUtils.clamp(hs.vRoll + side * 5.2 * power, -16, 16);
      hs.vYaw = THREE.MathUtils.clamp(hs.vYaw + side * 4.5 * power, -16, 16);
      hs.vHeadPitch = THREE.MathUtils.clamp(hs.vHeadPitch + 4.8 * power, -16, 16);
      if (side > 0) hs.vShR = THREE.MathUtils.clamp(hs.vShR + 7.0 * power, -16, 16);
      else hs.vShL = THREE.MathUtils.clamp(hs.vShL + 7.0 * power, -16, 16);
    }

    // Impact particle burst on hit
    enemy.root.getWorldPosition(tmpHeadWorld);
    tmpHeadWorld.y += enemy.type === 'parasite' ? 0.35 : zone === 'head' ? 1.65 : 1.05;
    spawnBloodBurst(tmpHeadWorld, zone === 'head' ? 7 : opts.flinch ? 6 : 3);

    // Light knockback for shotgun / knife feedback
    if (opts.knockback && playerPos && enemy.state !== 'DERRUBADO') {
      const dx = enemy.root.position.x - playerPos.x;
      const dz = enemy.root.position.z - playerPos.z;
      const dist = Math.hypot(dx, dz) || 1;
      enemy.root.position.x += (dx / dist) * opts.knockback;
      enemy.root.position.z += (dz / dist) * opts.knockback;
      const rad = enemy.type === 'parasite' ? PARASITE_RADIUS : ENEMY_RADIUS;
      resolveHorizontalCollision(enemy.root.position, rad);
    }

    if (enemy.type === 'parasite') {
      const zoneMult = zone === 'head' ? 1.5 : 1.0;
      enemy.hp = Math.max(0, enemy.hp - PARASITE_BODY_DAMAGE * dmgMult * zoneMult);
      if (enemy.hp <= 0) {
        killEnemy(enemy, false, playerPos);
        return { valid: true, killed: true, zone };
      }
      onEnemySound?.('hurt', enemy.type, playerPos ? enemy.root.position.distanceTo(playerPos) : 6, 0);
      enemy.state = 'PERSEGUINDO';
      return { valid: true, killed: false, zone };
    }

    // Mutant (Cold Fear rules)
    if (opts.finisher && enemy.state === 'DERRUBADO') {
      killEnemy(enemy, true, playerPos);
      return { valid: true, killed: true, zone: 'body' };
    }
    if (opts.noHeadKill) zone = 'body';
    if (zone === 'head') {
      killEnemy(enemy, false, playerPos);
      return { valid: true, killed: true, zone };
    }

    if (enemy.state !== 'DERRUBADO') {
      enemy.hp = Math.max(0, enemy.hp - ENEMY_BODY_DAMAGE * dmgMult);
      enemy.state = enemy.hp <= 0 ? 'DERRUBADO' : 'PERSEGUINDO';
      onEnemySound?.('hurt', enemy.type, playerPos ? enemy.root.position.distanceTo(playerPos) : 6, 0);
      if (enemy.state === 'DERRUBADO') {
        enemy.downedTimer = difficulty.downedDuration;
        enemy.moveSpeed = 0;
        enemy.hpBarGroup.visible = false;
        resetEnemyPose(enemy);
        applyKnockbackAwayFrom(enemy, playerPos, MIN_CORPSE_SEPARATION);
      }
    }
    return { valid: true, killed: false, zone };
  }

  function moveWithWallSlide(pos, dx, dz, radius) {
    const startX = pos.x;
    const startZ = pos.z;
    // Move and resolve X axis separately, then Z axis, so enemies slide smoothly on walls/doorframes
    pos.x += dx;
    resolveHorizontalCollision(pos, radius);
    pos.z += dz;
    resolveHorizontalCollision(pos, radius);
    if (getFloorHeight) pos.y = getFloorHeight(pos.x, pos.z, pos.y);
    return Math.hypot(pos.x - startX, pos.z - startZ);
  }

  const probePos = new THREE.Vector3();
  function isDirectionClear(pos, dirX, dirZ, probeDist, radius) {
    probePos.set(pos.x + dirX * probeDist, pos.y, pos.z + dirZ * probeDist);
    const tx = probePos.x;
    const tz = probePos.z;
    resolveHorizontalCollision(probePos, radius);
    return Math.hypot(probePos.x - tx, probePos.z - tz) < 0.08;
  }

  function steerAroundObstacle(pos, dirX, dirZ, radius) {
    const probeDist = radius + 0.6;
    if (isDirectionClear(pos, dirX, dirZ, probeDist, radius)) {
      return { x: dirX, z: dirZ };
    }
    const baseAngle = Math.atan2(dirX, dirZ);
    for (const offset of [0.78, -0.78, 1.4, -1.4]) {
      const a = baseAngle + offset;
      const sx = Math.sin(a);
      const sz = Math.cos(a);
      if (isDirectionClear(pos, sx, sz, probeDist, radius)) {
        return { x: sx, z: sz };
      }
    }
    return { x: dirX, z: dirZ };
  }

  function computeStereoPan(enemyPos, playerPos, camera) {
    if (!camera || !playerPos) return 0;
    const rightX = Math.cos(camera.rotation.y || 0);
    const rightZ = -Math.sin(camera.rotation.y || 0);
    const dx = enemyPos.x - playerPos.x;
    const dz = enemyPos.z - playerPos.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) return 0;
    // Also read camera world right column when available (camera uses lookAt)
    const me = camera.matrixWorld?.elements;
    const rx = me ? me[0] : rightX;
    const rz = me ? me[2] : rightZ;
    return THREE.MathUtils.clamp((rx * dx + rz * dz) / len, -1, 1);
  }

  function pickWanderPoint(enemy, radius) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 2.0 + Math.random() * 4.5;
    probePos.set(enemy.startX + Math.cos(angle) * dist, enemy.root.position.y, enemy.startZ + Math.sin(angle) * dist);
    resolveHorizontalCollision(probePos, radius + 0.25);
    return { x: probePos.x, z: probePos.z };
  }

  function alertByGunshot(playerPos) {
    for (const e of enemies) {
      if (e.state === 'PATRULHA' || e.state === 'INVESTIGANDO') {
        if (e.root.position.distanceTo(playerPos) <= ENEMY_HEAR_SHOT_DIST) {
          if (e.ambushWaiting) e.ambushWaiting = false;
          if (e.archetype === 'berserker') {
            e.state = 'PERSEGUINDO';
            e.berserkerBoostTimer = 4.0;
          } else {
            e.state = 'INVESTIGANDO';
            e.investigateTarget = { x: playerPos.x, z: playerPos.z };
            e.investigateTimer = 4.2;
          }
          e.stuckTimer = 0;
        }
      }
    }
  }

  function alertByNoise(playerPos, radius = 11.5) {
    for (const e of enemies) {
      if (e.state === 'PATRULHA' || e.state === 'INVESTIGANDO') {
        if (Math.abs(e.root.position.y - playerPos.y) <= 1.8 && e.root.position.distanceTo(playerPos) <= radius) {
          if (e.ambushWaiting) e.ambushWaiting = false;
          e.state = 'INVESTIGANDO';
          e.investigateTarget = { x: playerPos.x, z: playerPos.z };
          e.investigateTimer = 3.5;
          e.stuckTimer = 0;
        }
      }
    }
  }

  function update(dt, playerPos, camera, timeSec, gameOver, opts = {}) {
    const animDt = Math.min(0.05, Math.max(0, dt));
    const flashlightOn = Boolean(opts.flashlightOn);
    const flashlightDir = opts.flashlightDir || null;
    const isIndoors = opts.isIndoors !== undefined ? Boolean(opts.isIndoors) : true;
    const onBossSlam = typeof opts.onBossSlam === 'function' ? opts.onBossSlam : null;
    const cullDist = isIndoors ? 34 : 62;
    const cullDistSq = cullDist * cullDist;
    culledCount = 0;

    // Pooled blood particles (zero scene graph churn or allocations)
    for (let i = 0; i < crushParticles.length; i++) {
      const p = crushParticles[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.life = 0;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 9.8 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(Math.max(0.01, p.life / 0.6));
    }

    // Pooled Spitter acid projectiles
    for (let i = 0; i < acidProjectiles.length; i++) {
      const ap = acidProjectiles[i];
      if (!ap.active) continue;
      ap.life -= dt;
      const ox = ap.mesh.position.x;
      const oy = ap.mesh.position.y;
      const oz = ap.mesh.position.z;
      const nx = ox + ap.vx * dt;
      const ny = oy + ap.vy * dt;
      const nz = oz + ap.vz * dt;
      let hitWall = false;
      if (hasLineOfSight && !hasLineOfSight(ox, oy - 0.8, oz, nx, ny - 0.8, nz)) {
        hitWall = true;
      }
      const pDistXZ = Math.hypot(nx - playerPos.x, nz - playerPos.z);
      const hitPlayer = !gameOver && pDistXZ <= 0.78 && Math.abs(ny - (playerPos.y + 1.0)) <= 1.15;
      if (hitPlayer) {
        onPlayerDamage?.(Math.max(1, Math.round(9 * difficulty.dmgMult)));
        ap.active = false;
        ap.mesh.visible = false;
        spawnBloodBurst(ap.mesh.position, 5);
      } else if (hitWall || ap.life <= 0) {
        ap.active = false;
        ap.mesh.visible = false;
        if (hitWall) spawnBloodBurst(ap.mesh.position, 3);
      } else {
        ap.mesh.position.set(nx, ny, nz);
        ap.mesh.scale.setScalar(0.9 + Math.sin(timeSec * 14 + i) * 0.16);
      }
    }

    let bestInteract = null;
    let bestDist = INTERACT_DIST + 0.01;

    for (const e of enemies) {
      const pos = e.root.position;
      if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z)) {
        pos.set(e.startX || 0, e.startY || 0, e.startZ || 0);
      }
      if (!Number.isFinite(e.root.rotation.y)) e.root.rotation.y = 0;
      const prevX = pos.x;
      const prevZ = pos.z;

      tmpToPlayer.subVectors(playerPos, pos);
      tmpToPlayer.y = 0;
      const distSq = tmpToPlayer.x * tmpToPlayer.x + tmpToPlayer.z * tmpToPlayer.z;
      const dist = Math.sqrt(distSq);
      const dyFloor = Math.abs(playerPos.y - pos.y);

      // Distance culling behind Silent Hill fog (never culls Boss; keeps lightweight AI alive)
      const shouldCull = e.archetype !== 'boss' && (distSq > cullDistSq || (dyFloor > 4.5 && distSq > 20 * 20));
      e.culled = shouldCull;
      e.root.visible = !shouldCull;

      // Update Boss rising dark mist wisps & pulsing chest core
      if (e.archetype === 'boss' && e.state !== 'MORTO') {
        if (e.bossCoreMesh) {
          e.bossCoreMesh.scale.setScalar(0.9 + Math.sin(timeSec * 4.2) * 0.18);
        }
        if (e.bossMistWisps) {
          for (let wi = 0; wi < e.bossMistWisps.length; wi++) {
            const w = e.bossMistWisps[wi];
            const t = (timeSec * w.speed + w.phase) % 2.8;
            const norm = t / 2.8;
            const a = w.angle + norm * 0.85;
            w.mesh.position.set(
              Math.cos(a) * (w.rad + norm * 0.28),
              0.2 + norm * 2.15,
              Math.sin(a) * (w.rad + norm * 0.28)
            );
            w.mesh.scale.setScalar(0.6 + norm * 0.9);
          }
        }
      }

      const showHP =
        e.state !== 'MORTO' &&
        e.state !== 'DERRUBADO' &&
        (e.damaged || e.state === 'PERSEGUINDO' || e.state === 'ATACANDO');
      e.hpBarGroup.visible = showHP;
      if (showHP) {
        e.hpBarGroup.quaternion.copy(camera.quaternion);
        const ratio = THREE.MathUtils.clamp(e.hp / e.maxHP, 0.02, 1);
        e.hpFill.scale.x = e.state === 'DERRUBADO' ? 0.02 : ratio;
        e.hpFill.position.x = -((1 - e.hpFill.scale.x) * 0.86) / 2;
        e.hpFillMat.color.setHex(
          e.state === 'DERRUBADO' ? 0xff2a2a : ratio > 0.5 ? 0x45c445 : ratio > 0.25 ? 0xf0b429 : 0xff2a2a
        );
      }

      if (e.flashTimer > 0) {
        e.flashTimer -= dt;
        const intensity = Math.max(0, e.flashTimer / 0.2);
        if (e.state !== 'MORTO') {
          if (e.type === 'mutant' && e.flashZone === 'head') {
            e.headMat.color.lerpColors(BASE_HEAD_COLOR, FLASH_HEAD_COLOR, intensity);
            e.headMat.emissive.setHex(0xff1e1e).multiplyScalar(intensity * 0.9);
          } else {
            const base = e.type === 'parasite' ? PARASITE_BASE_COLOR : BASE_BODY_COLOR;
            e.bodyMat.color.lerpColors(base, FLASH_BODY_COLOR, intensity);
            e.bodyMat.emissive.setHex(0xff9f1c).multiplyScalar(intensity * 0.75);
          }
          if (e.fbxMats) {
            const flashHex = e.flashZone === 'head' ? 0xff1e1e : 0xff9f1c;
            for (const fm of e.fbxMats) {
              fm.mat.emissive.setHex(flashHex).multiplyScalar(intensity * 0.85);
            }
          }
        }
        if (e.flashTimer <= 0 && e.state !== 'MORTO') {
          e.bodyMat.color.copy(e.type === 'parasite' ? PARASITE_BASE_COLOR : BASE_BODY_COLOR);
          e.bodyMat.emissive.setHex(0x000000);
          if (e.type === 'mutant') {
            e.headMat.color.copy(BASE_HEAD_COLOR);
            e.headMat.emissive.setHex(0x000000);
          }
          if (e.fbxMats) {
            for (const fm of e.fbxMats) {
              fm.mat.color.copy(fm.baseColor);
              if (fm.baseEmissive) {
                fm.mat.emissive.copy(fm.baseEmissive);
                fm.mat.emissiveIntensity = fm.baseEmissiveIntensity ?? 0;
              } else {
                fm.mat.emissive.setHex(0x000000);
                fm.mat.emissiveIntensity = 0;
              }
            }
          }
          e.flashZone = null;
        }
      }

      const sameFloor = Math.abs(playerPos.y - pos.y) <= 1.8;
      if (e.inCutscene) {
        e.hpBarGroup.visible = false;
        continue;
      }
      if (e.state === 'MORTO') {
        e.hpBarGroup.visible = false;
        if (e.ragdoll && e.ragdoll.active && !e.ragdoll.settled) {
          const r = e.ragdoll;
          r.t += animDt;
          const targetPitch = r.fallDir * (Math.PI / 2);
          const gAccel = 14.5 * Math.sign(targetPitch || 1);
          r.vPitch += gAccel * animDt;
          r.vPitch *= Math.max(0, 1 - 2.6 * animDt);
          r.pitch += r.vPitch * animDt;
          if ((targetPitch >= 0 && r.pitch >= targetPitch) || (targetPitch < 0 && r.pitch <= targetPitch)) {
            r.pitch = targetPitch;
            r.vPitch = Math.abs(r.vPitch) > 0.35 ? -r.vPitch * 0.26 : 0;
          }

          r.vRoll *= Math.max(0, 1 - 3.8 * animDt);
          r.roll = THREE.MathUtils.clamp(r.roll + r.vRoll * animDt, -0.55, 0.55);
          r.vSpine = THREE.MathUtils.clamp(r.vSpine - r.spineCurl * 26 * animDt - r.vSpine * 5.2 * animDt, -12, 12);
          r.spineCurl = THREE.MathUtils.clamp(r.spineCurl + r.vSpine * animDt, -0.55, 0.55);
          r.vHead = THREE.MathUtils.clamp(r.vHead - r.headWhip * 34 * animDt - r.vHead * 6.0 * animDt, -14, 14);
          r.headWhip = THREE.MathUtils.clamp(r.headWhip + r.vHead * animDt, -0.75, 0.75);

          const relax = Math.min(1, animDt * 6.5);
          r.kneeL = THREE.MathUtils.lerp(r.kneeL, r.targetKneeL, relax);
          r.kneeR = THREE.MathUtils.lerp(r.kneeR, r.targetKneeR, relax);
          r.armSpreadL = THREE.MathUtils.lerp(r.armSpreadL, r.targetArmSpreadL, relax);
          r.armSpreadR = THREE.MathUtils.lerp(r.armSpreadR, r.targetArmSpreadR, relax);
          r.armFlopL = THREE.MathUtils.lerp(r.armFlopL, r.targetArmFlopL, relax);
          r.armFlopR = THREE.MathUtils.lerp(r.armFlopR, r.targetArmFlopR, relax);

          const fallFrac = THREE.MathUtils.clamp(Math.abs(r.pitch) / 1.5, 0, 1);
          e.root.position.y = r.floorY;
          e.bodyPivot.position.y = THREE.MathUtils.lerp(0, r.isCrawler ? 0.14 : 0.18, fallFrac);
          e.bodyPivot.rotation.x = r.pitch;
          e.bodyPivot.rotation.z = r.roll * 0.35;

          if (e.fbxRoot) {
            e.fbxRoot.position.y = 0;
            e.fbxRoot.rotation.set(0, 0, 0);
          }
          if (e.rig?.hasBones) {
            const rig = e.rig;
            const drop = rig.armDrop;
            setBoneOffsets(rig.hips, 0, r.roll * 0.4, r.roll * 0.25);
            setBoneOffsets(rig.spine, r.spineCurl * 0.5, r.roll * 0.25, r.roll * 0.18);
            setBoneOffsets(rig.spine1, r.spineCurl * 0.4, r.roll * 0.2, 0);
            setBoneOffsets(rig.spine2, r.spineCurl * 0.3, 0, 0);
            setBoneOffsets(rig.neck, r.headWhip * 0.4, r.sideDir * 0.18 * fallFrac, 0);
            setBoneOffsets(rig.head, r.headWhip * 0.65, r.sideDir * 0.32 * fallFrac, r.roll * 0.25);
            setBoneOffsets(rig.leftUpLeg, r.kneeL * 0.55, -0.18 * fallFrac, 0.15 * fallFrac);
            setBoneOffsets(rig.rightUpLeg, r.kneeR * 0.45, 0.18 * fallFrac, -0.15 * fallFrac);
            setBoneOffsets(rig.leftLeg, -r.kneeL, 0, 0);
            setBoneOffsets(rig.rightLeg, -r.kneeR, 0, 0);
            setBoneOffsets(rig.leftFoot, 0.22 * fallFrac, 0, 0);
            setBoneOffsets(rig.rightFoot, 0.18 * fallFrac, 0, 0);
            setBoneOffsets(rig.leftShoulder, r.armFlopL * 0.15, 0, drop * 0.14);
            setBoneOffsets(rig.rightShoulder, r.armFlopR * 0.15, 0, -drop * 0.14);
            setBoneOffsets(rig.leftArm, r.armFlopL * 0.9, 0, drop - r.armSpreadL);
            setBoneOffsets(rig.rightArm, r.armFlopR * 0.9, 0, -drop + r.armSpreadR);
            setBoneOffsets(rig.leftForeArm, 0.35 + r.armFlopL * 0.6, 0, 0);
            setBoneOffsets(rig.rightForeArm, 0.35 + r.armFlopR * 0.6, 0, 0);
            setBoneOffsets(rig.leftHand, 0.18 * fallFrac, 0, 0);
            setBoneOffsets(rig.rightHand, 0.18 * fallFrac, 0, 0);
          }

          if (r.t >= 1.35 && Math.abs(r.vPitch) < 0.08) {
            r.settled = true;
          }
        }
        if (!e.looted && sameFloor) {
          e.lootGroup.rotation.y += dt * 0.85;
          const lootDist = e.lootGroup.position.distanceTo(playerPos);
          const d = Math.min(dist, lootDist);
          if (d <= INTERACT_DIST && d < bestDist) {
            bestDist = d;
            bestInteract = { type: 'loot', enemy: e, label: '[E] PEGAR MUNIÇÃO', css: 'loot' };
          }
        }
        continue;
      }

      if (e.state === 'DERRUBADO') {
        e.bodyPivot.rotation.x = THREE.MathUtils.lerp(e.bodyPivot.rotation.x, -Math.PI / 2, dt * 10);
        e.bodyPivot.position.y = THREE.MathUtils.lerp(e.bodyPivot.position.y, 0.22, dt * 10);
        e.downedTimer -= dt;
        if (sameFloor && dist <= INTERACT_DIST && dist < bestDist) {
          bestDist = dist;
          bestInteract = { type: 'finish', enemy: e, label: '[E] FINALIZAR', css: 'finish' };
        }
        if (e.downedTimer <= 0) {
          e.hp = ENEMY_REVIVE_HP;
          e.state = 'PERSEGUINDO';
          e.downedTimer = 0;
          e.ragdoll = null;
          e.bodyPivot.rotation.x = 0;
          e.bodyPivot.position.y = 0;
        }
        continue;
      }

      e.bodyPivot.rotation.x = THREE.MathUtils.lerp(e.bodyPivot.rotation.x, 0, dt * 12);
      e.bodyPivot.position.y = THREE.MathUtils.lerp(e.bodyPivot.position.y, 0, dt * 12);

      if (e.attackCooldown > 0) e.attackCooldown -= dt;
      if (e.attackAnimTimer > 0) e.attackAnimTimer = Math.max(0, e.attackAnimTimer - animDt);
      if (e.flinchTimer > 0) e.flinchTimer = Math.max(0, e.flinchTimer - animDt);

      const isParasite = e.type === 'parasite';
      const speedMult = (e.speedMult ??= 0.9 + Math.random() * 0.22);
      const detectDist = isParasite ? PARASITE_DETECT_DIST : MUTANT_DETECT_DIST;
      const patrolSpd = (isParasite ? PARASITE_PATROL_SPEED : MUTANT_PATROL_SPEED) * speedMult;
      const chaseSpd = (isParasite ? PARASITE_CHASE_SPEED : MUTANT_CHASE_SPEED) * speedMult;
      const atkRange = isParasite ? PARASITE_ATTACK_RANGE : MUTANT_ATTACK_RANGE;
      const minDist = isParasite ? PARASITE_MIN_DIST : MUTANT_MIN_DIST;
      const atkCd = isParasite ? PARASITE_ATTACK_COOLDOWN : MUTANT_ATTACK_COOLDOWN;
      const atkDmg = Math.max(
        1,
        Math.round((isParasite ? PARASITE_ATTACK_DAMAGE : MUTANT_ATTACK_DAMAGE) * difficulty.dmgMult)
      );
      const radius = isParasite ? PARASITE_RADIUS : ENEMY_RADIUS;
      const pan = computeStereoPan(pos, playerPos, camera);
      const hasLoS =
        sameFloor &&
        dist <= detectDist * 2.2 &&
        (!hasLineOfSight || hasLineOfSight(pos.x, pos.y, pos.z, playerPos.x, playerPos.y, playerPos.z));

      const moveSmart = (dirX, dirZ, speed) => {
        if (e.detourTimer > 0) {
          e.detourTimer -= dt;
          dirX = e.detourX;
          dirZ = e.detourZ;
        } else {
          const steered = steerAroundObstacle(pos, dirX, dirZ, radius);
          dirX = steered.x;
          dirZ = steered.z;
        }
        const moved = moveWithWallSlide(pos, dirX * speed * dt, dirZ * speed * dt, radius);
        if (moved < speed * dt * 0.22) {
          e.stuckTimer = (e.stuckTimer || 0) + dt;
          if (e.stuckTimer >= 0.6) {
            e.stuckTimer = 0;
            const sign = Math.random() < 0.5 ? 1 : -1;
            const detourAngle = Math.atan2(dirX, dirZ) + sign * (1.05 + Math.random() * 1.05);
            e.detourX = Math.sin(detourAngle);
            e.detourZ = Math.cos(detourAngle);
            e.detourTimer = 0.85;
            if (e.state === 'PATRULHA') {
              e.wanderTarget = pickWanderPoint(e, radius);
            }
          }
        } else {
          e.stuckTimer = Math.max(0, (e.stuckTimer || 0) - dt * 0.5);
        }
        const targetYaw = Math.atan2(-dirX, -dirZ);
        let yDiff = targetYaw - e.root.rotation.y;
        while (yDiff > Math.PI) yDiff -= Math.PI * 2;
        while (yDiff < -Math.PI) yDiff += Math.PI * 2;
        e.root.rotation.y += yDiff * Math.min(1, dt * 6.5);
        return moved;
      };

      // Gentle enemy-to-enemy separation so enemies don't stack in a single spot
      for (let j = 0; j < enemies.length; j++) {
        const other = enemies[j];
        if (other === e) continue;
        if (other.state === 'MORTO' || other.state === 'DERRUBADO') continue;
        if (Math.abs(other.root.position.y - pos.y) > 2.2) continue;
        const sx = pos.x - other.root.position.x;
        const sz = pos.z - other.root.position.z;
        const sd = Math.hypot(sx, sz);
        if (sd > 0.001 && sd < 1.05) {
          const push = (1.05 - sd) * 1.8 * dt;
          moveWithWallSlide(pos, (sx / sd) * push, (sz / sd) * push, radius);
        }
      }

      const bossStandby = e.archetype === 'boss' && (!sameFloor || dist > 22);
      if (bossStandby) {
        // Interactive standby on Bow Helipad: breathing, scanning & periodic deck/hatch slams
        e.bossSlamTimer = (e.bossSlamTimer ?? 5.0) - dt;
        if (e.bossSlamAnim > 0) e.bossSlamAnim = Math.max(0, e.bossSlamAnim - animDt);
        if (e.bossSlamTimer <= 0) {
          e.bossSlamTimer = 4.6 + Math.random() * 2.0;
          e.bossSlamAnim = 0.85;
          spawnBloodBurst(pos, 5);
          onBossSlam?.(dist, pos);
        }
        e.root.rotation.y += Math.sin(timeSec * 0.72) * 0.42 * dt;
      }

      if (!bossStandby && (e.state === 'PATRULHA' || e.state === 'INVESTIGANDO')) {
        if (!e.ambushWaiting) {
          e.growlTimer = (e.growlTimer ?? 2 + Math.random() * 4) - dt;
          if (e.growlTimer <= 0) {
            e.growlTimer = 4 + Math.random() * 5;
            onEnemySound?.('growl', e.type, dist, pan);
          }
        }
        const litByFlash = isIlluminatedByFlashlight(pos, playerPos, flashlightOn, flashlightDir, hasLoS);
        tmpForward.set(-Math.sin(e.root.rotation.y), 0, -Math.cos(e.root.rotation.y));
        let detected = false;
        if (e.ambushWaiting) {
          detected = sameFloor && hasLoS && (dist <= 5.8 || (litByFlash && dist <= 12.0));
        } else {
          detected = sameFloor && hasLoS && dist <= 4.5;
          if (!detected && sameFloor && hasLoS && dist <= detectDist && dist > 0.01) {
            const dot = (tmpForward.x * tmpToPlayer.x + tmpForward.z * tmpToPlayer.z) / dist;
            if (dot > 0.25) detected = true;
          }
          if (!detected && e.archetype === 'berserker' && litByFlash) {
            detected = true;
          }
        }
        if (detected) {
          e.ambushWaiting = false;
          e.state = 'PERSEGUINDO';
          e.investigateTarget = null;
          e.pauseTimer = 0;
          if (e.archetype === 'berserker') e.berserkerBoostTimer = 4.0;
          if (!isParasite && !e.hissed) {
            e.hissed = true;
            onEnemySound?.('alert', e.type, dist, pan);
          }
          if (isParasite && !e.hissed) {
            e.hissed = true;
            onParasiteAlert?.();
          }
        } else if (e.ambushWaiting) {
          // Stay crouched & silent in the dark until triggered
        } else if (e.state === 'INVESTIGANDO' && e.investigateTarget) {
          const dx = e.investigateTarget.x - pos.x;
          const dz = e.investigateTarget.z - pos.z;
          const d = Math.hypot(dx, dz);
          if (d < 1.0) {
            e.investigateTimer = (e.investigateTimer ?? 3.5) - dt;
            e.root.rotation.y += Math.sin(timeSec * 1.8 + e.id) * 1.1 * dt;
            if (e.investigateTimer <= 0) {
              e.state = 'PATRULHA';
              e.investigateTarget = null;
              e.hissed = false;
            }
          } else {
            moveSmart(dx / d, dz / d, patrolSpd * 1.15);
            e.stepTimer = (e.stepTimer ?? 0.3) - dt;
            if (e.stepTimer <= 0) {
              e.stepTimer = isParasite ? 0.28 : 0.56;
              onEnemySound?.('step', e.type, dist, pan);
            }
          }
        } else if (e.pauseTimer > 0) {
          // Random brief pause looking gently left/right
          e.pauseTimer -= dt;
          e.root.rotation.y += Math.sin(timeSec * 1.3 + e.id * 2.1) * 0.55 * dt;
        } else {
          const wp = e.wanderTarget || e.waypoints[e.waypointIndex];
          const dx = wp.x - pos.x;
          const dz = wp.z - pos.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.55) {
            if (e.wanderTarget) {
              e.wanderTarget = null;
            } else {
              e.waypointIndex = (e.waypointIndex + 1) % e.waypoints.length;
              if (Math.random() < 0.45) e.wanderTarget = pickWanderPoint(e, radius);
            }
            e.pauseTimer = 1.0 + Math.random() * 2.0;
          } else {
            moveSmart(dx / d, dz / d, patrolSpd);
            e.stepTimer = (e.stepTimer ?? 0.3) - dt;
            if (e.stepTimer <= 0) {
              e.stepTimer = isParasite ? 0.32 : 0.68;
              onEnemySound?.('step', e.type, dist, pan);
            }
          }
        }
      }

      if (e.berserkerBoostTimer > 0) e.berserkerBoostTimer = Math.max(0, e.berserkerBoostTimer - dt);
      if (e.spitCooldown > 0) e.spitCooldown = Math.max(0, e.spitCooldown - dt);

      if (!bossStandby && (e.state === 'PERSEGUINDO' || e.state === 'ATACANDO')) {
        // Lose interest & investigate last known spot if player escapes far away or changes floor
        if ((!sameFloor || dist > detectDist * 2.1) && !e.damaged) {
          e.state = 'INVESTIGANDO';
          e.investigateTarget = { x: playerPos.x, z: playerPos.z };
          e.investigateTimer = 3.5;
          continue;
        }

        // Spitter ranged corrosive attack (4.0m – 13.5m with LoS)
        if (
          e.archetype === 'spitter' &&
          sameFloor &&
          hasLoS &&
          dist >= 4.0 &&
          dist <= 13.5 &&
          e.spitCooldown <= 0 &&
          !gameOver
        ) {
          e.spitCooldown = 3.2;
          e.attackAnimTimer = 0.34;
          spawnAcidProjectile(pos.x, pos.y + 1.35, pos.z, playerPos.x, playerPos.y, playerPos.z);
          onEnemySound?.('spit', e.type, dist, pan);
        }

        // Keep enemy at least minDist away only on same floor with clear LoS, using wall-slide
        if (sameFloor && hasLoS && dist < minDist) {
          let awayX = dist > 0.001 ? -tmpToPlayer.x / dist : -Math.sin(e.root.rotation.y);
          let awayZ = dist > 0.001 ? -tmpToPlayer.z / dist : -Math.cos(e.root.rotation.y);
          if (Math.hypot(awayX, awayZ) < 0.001) {
            awayX = 0;
            awayZ = 1;
          }
          const pushDist = minDist - dist;
          moveWithWallSlide(pos, awayX * pushDist, awayZ * pushDist, radius);
        }

        if (dist <= atkRange && sameFloor && hasLoS) {
          e.state = 'ATACANDO';
          if (e.attackCooldown <= 0 && !gameOver) {
            e.attackCooldown = atkCd;
            e.attackAnimTimer = 0.28;
            onEnemySound?.('attack', e.type, dist, pan);
            onPlayerDamage?.(atkDmg);
          }
        } else {
          e.state = 'PERSEGUINDO';
          if (dist > minDist || !hasLoS) {
            let mx = dist > 0.001 ? tmpToPlayer.x / dist : 0;
            let mz = dist > 0.001 ? tmpToPlayer.z / dist : -1;
            const isErratic = e.locomotionStyle === 'erratic';
            // Subtle angled approach (stronger zig-zag for erratic spitter/berserker)
            if (dist > 2.6 && dist < 12.0) {
              const weaveAmp = isErratic ? 0.56 : isParasite ? 0.32 : 0.2;
              const weaveFreq = isErratic ? 5.1 : isParasite ? 3.4 : 1.7;
              const weave = Math.sin(timeSec * weaveFreq + e.id * 1.9) * weaveAmp;
              const px = -mz;
              const pz = mx;
              mx += px * weave;
              mz += pz * weave;
              const ml = Math.hypot(mx, mz) || 1;
              mx /= ml;
              mz /= ml;
            }
            const effChaseSpd =
              e.archetype === 'berserker' && e.berserkerBoostTimer > 0
                ? chaseSpd * 1.45
                : chaseSpd;
            moveSmart(mx, mz, effChaseSpd);
            e.stepTimer = (e.stepTimer ?? 0.25) - dt;
            if (e.stepTimer <= 0) {
              e.stepTimer = isParasite ? 0.24 : 0.42;
              onEnemySound?.('step', e.type, dist, pan);
            }
          }
        }

        if (dist > 0.01) {
          const targetYaw = Math.atan2(-tmpToPlayer.x, -tmpToPlayer.z);
          let yDiff = targetYaw - e.root.rotation.y;
          while (yDiff > Math.PI) yDiff -= Math.PI * 2;
          while (yDiff < -Math.PI) yDiff += Math.PI * 2;
          e.root.rotation.y += yDiff * Math.min(1, dt * 10);
        }
      }

      // Guard against NaN after movement/steering
      if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z)) {
        pos.set(e.startX || 0, e.startY || 0, e.startZ || 0);
      }
      if (!Number.isFinite(e.root.rotation.y)) e.root.rotation.y = 0;

      // Skip expensive bone/FBX matrix animation while culled far behind fog
      if (shouldCull) {
        culledCount++;
        continue;
      }

      const frameMoved = Math.hypot(pos.x - prevX, pos.z - prevZ);
      const instantSpeed = animDt > 0.001 ? Math.min(8, frameMoved / animDt) : 0;
      e.moveSpeed = THREE.MathUtils.lerp(e.moveSpeed || 0, instantSpeed, Math.min(1, animDt * 10));

      const isChasing = e.state === 'PERSEGUINDO' || e.state === 'ATACANDO';
      const refSpd = isParasite ? 3.5 : 2.5;
      e.chaseBlend = THREE.MathUtils.lerp(e.chaseBlend ?? 0, isChasing ? 1 : 0, Math.min(1, animDt * 6.5));
      e.moveBlend = THREE.MathUtils.lerp(
        e.moveBlend ?? 0,
        THREE.MathUtils.clamp(e.moveSpeed / refSpd, 0, 1.35),
        Math.min(1, animDt * 9.0)
      );
      const moveBlend = e.moveBlend;
      const chaseBlend = e.chaseBlend;
      const atkSin = e.attackAnimTimer > 0 ? Math.sin((e.attackAnimTimer / 0.28) * Math.PI) : 0;
      const flinchAmt = e.flinchTimer > 0 ? e.flinchTimer / 0.18 : 0;

      const locoStyle = e.locomotionStyle || (isParasite ? 'crawler' : e.archetype === 'patroller' ? 'limp' : 'predator');

      // Synchronize stride frequency directly to actual horizontal velocity to eliminate foot sliding
      if (e.moveSpeed > 0.08) {
        e.walkCycle += animDt * e.moveSpeed * (locoStyle === 'crawler' ? 2.85 : 2.35);
      } else {
        e.walkCycle += animDt * 0.7;
      }

      // Advance localized hit spring-damper & smooth head tracking
      if (!e.hitSpring) e.hitSpring = createHitSpring();
      const hs = e.hitSpring;
      stepSpring(hs, 'pitch', 'vPitch', 95, 11.5, animDt, 0.75);
      stepSpring(hs, 'yaw', 'vYaw', 85, 10.5, animDt, 0.65);
      stepSpring(hs, 'roll', 'vRoll', 90, 11.0, animDt, 0.65);
      stepSpring(hs, 'headPitch', 'vHeadPitch', 115, 12.0, animDt, 0.85);
      stepSpring(hs, 'headYaw', 'vHeadYaw', 110, 11.5, animDt, 0.85);
      stepSpring(hs, 'shL', 'vShL', 115, 12.0, animDt, 0.65);
      stepSpring(hs, 'shR', 'vShR', 115, 12.0, animDt, 0.65);

      let targetHeadYaw = Math.sin(timeSec * 0.95 + e.id * 1.7) * 0.24;
      let targetHeadPitch = Math.sin(timeSec * 0.72 + e.id) * 0.06;
      if ((isChasing || dist < 14) && dist > 0.2) {
        const desired = Math.atan2(-tmpToPlayer.x, -tmpToPlayer.z);
        let rel = desired - e.root.rotation.y;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        targetHeadYaw = THREE.MathUtils.clamp(rel, -0.65, 0.65);
        targetHeadPitch = THREE.MathUtils.clamp((playerPos.y - pos.y) * 0.14, -0.35, 0.35);
      }
      e.headTrackYaw = THREE.MathUtils.lerp(e.headTrackYaw || 0, targetHeadYaw, Math.min(1, animDt * 6.5));
      e.headTrackPitch = THREE.MathUtils.lerp(e.headTrackPitch || 0, targetHeadPitch, Math.min(1, animDt * 6.5));

      // Animation: FBX (Mixamo bones / mixer + distinct locomotion styles) or procedural fallback
      if (e.fbxRoot) {
        const mixerRunning = Boolean(
          e.mixer && e.actions && Object.values(e.actions).some((a) => a && a.isRunning && a.isRunning())
        );
        if (mixerRunning) {
          e.mixer.update(animDt);
          if (e.rig?.hips) {
            e.rig.hips.bone.position.x = e.rig.hips.restPos.x;
            e.rig.hips.bone.position.z = e.rig.hips.restPos.z;
          }
        } else if (e.rig?.hasBones) {
          const rig = e.rig;
          const drop = rig.armDrop;
          const breath = Math.sin(timeSec * 2.4 + e.id) * 0.05;

          if (locoStyle === 'crawler') {
            // Clean crouched/hunched stalking humanoid with feet grounded on y = 0
            const crawl = e.walkCycle;
            const mBlend = moveBlend;
            const armSwing = Math.sin(crawl) * 0.52;
            if (rig.hips) {
              rig.hips.bone.position.set(
                rig.hips.restPos.x + Math.sin(crawl) * 0.03 * mBlend,
                rig.hips.restPos.y - 0.14 + Math.abs(Math.sin(crawl)) * 0.035 * mBlend,
                rig.hips.restPos.z
              );
              setBoneOffsets(rig.hips, 0.12, Math.sin(crawl) * 0.14 * mBlend, Math.sin(crawl) * 0.06 * mBlend);
            }
            setBoneOffsets(rig.spine, -0.22 - 0.1 * chaseBlend + breath + hs.pitch * 0.45, -Math.sin(crawl) * 0.1 * mBlend + hs.yaw * 0.4, hs.roll * 0.4);
            setBoneOffsets(rig.spine1, -0.16 - 0.08 * chaseBlend + hs.pitch * 0.35, -Math.sin(crawl) * 0.08 * mBlend + hs.yaw * 0.35, hs.roll * 0.35);
            setBoneOffsets(rig.spine2, -0.1 + hs.pitch * 0.2, hs.yaw * 0.2, 0);
            // Lift neck/head to track player naturally
            setBoneOffsets(rig.neck, 0.16 + e.headTrackPitch * 0.4 + hs.headPitch * 0.4, e.headTrackYaw * 0.45 + hs.headYaw * 0.4, 0);
            setBoneOffsets(rig.head, 0.22 + e.headTrackPitch * 0.6 + hs.headPitch * 0.65, e.headTrackYaw * 0.55 + hs.headYaw * 0.65, 0);
            // Low predatory arms swinging naturally with stride
            setBoneOffsets(rig.leftShoulder, 0.08 + chaseBlend * 0.08 + atkSin * 0.16 + hs.shL, 0, drop * 0.16);
            setBoneOffsets(rig.rightShoulder, 0.08 + chaseBlend * 0.08 + atkSin * 0.16 + hs.shR, 0, -drop * 0.16);
            setBoneOffsets(rig.leftArm, 0.42 + 0.26 * chaseBlend - armSwing * mBlend + atkSin * 0.72, 0, drop * 0.78);
            setBoneOffsets(rig.rightArm, 0.42 + 0.26 * chaseBlend + armSwing * mBlend + atkSin * 0.72, 0, -drop * 0.78);
            setBoneOffsets(rig.leftForeArm, 0.68 + atkSin * 0.32, 0, 0);
            setBoneOffsets(rig.rightForeArm, 0.68 + atkSin * 0.32, 0, 0);
            setBoneOffsets(rig.leftHand, 0.16 + atkSin * 0.16, 0, 0);
            setBoneOffsets(rig.rightHand, 0.16 + atkSin * 0.16, 0, 0);
            // Bent knees + agile grounded stride
            setBoneOffsets(rig.leftUpLeg, 0.42 + Math.sin(crawl) * 0.62 * mBlend, 0, 0.06);
            setBoneOffsets(rig.rightUpLeg, 0.42 + Math.sin(crawl + Math.PI) * 0.62 * mBlend, 0, -0.06);
            setBoneOffsets(rig.leftLeg, -0.68 - Math.max(0, Math.sin(crawl - 0.45)) * 0.55 * mBlend, 0, 0);
            setBoneOffsets(rig.rightLeg, -0.68 - Math.max(0, Math.sin(crawl + Math.PI - 0.45)) * 0.55 * mBlend, 0, 0);
            setBoneOffsets(rig.leftFoot, 0.24 + Math.cos(crawl - 0.3) * 0.22 * mBlend, 0, 0);
            setBoneOffsets(rig.rightFoot, 0.24 + Math.cos(crawl + Math.PI - 0.3) * 0.22 * mBlend, 0, 0);
          } else if (locoStyle === 'limp') {
            // Limping / hunched patroller with asymmetric stride & dropped right shoulder
            const limpPhase = e.walkCycle + 0.38 * Math.sin(e.walkCycle);
            const hipSway = Math.sin(limpPhase) * 0.09 * Math.min(1.2, moveBlend);
            if (rig.hips) {
              const stepBounce = Math.abs(Math.sin(limpPhase)) * 0.045 * Math.min(1.2, moveBlend);
              rig.hips.bone.position.set(
                rig.hips.restPos.x + hipSway * 0.35,
                rig.hips.restPos.y + stepBounce,
                rig.hips.restPos.z
              );
              setBoneOffsets(rig.hips, 0.03, Math.sin(limpPhase) * 0.1 * Math.min(1.2, moveBlend), 0.08 + hipSway * 0.4);
            }
            const legL = Math.sin(limpPhase) * (0.72 * moveBlend);
            const legR = Math.sin(limpPhase + Math.PI) * (0.44 * moveBlend);
            setBoneOffsets(rig.leftUpLeg, legL, 0, 0);
            setBoneOffsets(rig.rightUpLeg, legR, 0, 0);
            setBoneOffsets(rig.leftLeg, -Math.max(0, Math.sin(limpPhase - 0.5)) * (0.82 * moveBlend), 0, 0);
            setBoneOffsets(rig.rightLeg, -Math.max(0, Math.sin(limpPhase + Math.PI - 0.35)) * (0.44 * moveBlend), 0, 0);
            setBoneOffsets(rig.leftFoot, Math.cos(limpPhase - 0.3) * 0.24 * moveBlend, 0, 0);
            setBoneOffsets(rig.rightFoot, Math.cos(limpPhase + Math.PI - 0.25) * 0.14 * moveBlend, 0, 0);

            const hunch = THREE.MathUtils.lerp(-0.11, -0.26, chaseBlend);
            const torsoPitch = hunch + breath + flinchAmt * 0.45 - atkSin * 0.36 + hs.pitch;
            const torsoYaw = Math.sin(limpPhase - 0.25) * 0.16 * Math.min(1.2, moveBlend) + hs.yaw;
            const torsoRoll = 0.13 + hs.roll;
            setBoneOffsets(rig.spine, torsoPitch * 0.45, torsoYaw * 0.4, torsoRoll * 0.5);
            setBoneOffsets(rig.spine1, torsoPitch * 0.35, torsoYaw * 0.35, torsoRoll * 0.35);
            setBoneOffsets(rig.spine2, torsoPitch * 0.2, torsoYaw * 0.25, torsoRoll * 0.2);
            setBoneOffsets(rig.neck, THREE.MathUtils.lerp(0.02, 0.06, chaseBlend) + e.headTrackPitch * 0.4 + hs.headPitch * 0.4, e.headTrackYaw * 0.4 + hs.headYaw * 0.4, 0);
            setBoneOffsets(rig.head, THREE.MathUtils.lerp(0.02, 0.1, chaseBlend) + e.headTrackPitch * 0.6 + hs.headPitch * 0.65, e.headTrackYaw * 0.6 + hs.headYaw * 0.65, -torsoRoll * 0.35);

            // Delayed-phase arm chain with asymmetric right droop
            applyEnemyArmChain(rig, {
              isChasing: chaseBlend > 0.45,
              speedNorm: moveBlend,
              walkCycle: limpPhase - 0.42,
              atkSin,
              breath,
              flinchAmt,
            });
            setBoneOffsets(rig.leftShoulder, THREE.MathUtils.lerp(0.04, 0.14, chaseBlend) + atkSin * 0.18 + hs.shL, 0, drop * 0.16);
            setBoneOffsets(rig.rightShoulder, THREE.MathUtils.lerp(0.08, 0.18, chaseBlend) + atkSin * 0.18 + hs.shR, 0, -drop * 0.16 - 0.08);
          } else if (bossStandby && rig.hasBones) {
            // Imposing Boss interactive standby: heavy breath, scanning head, periodic deck slam
            const heavyBreath = Math.sin(timeSec * 1.95) * 0.11;
            const scanYaw = Math.sin(timeSec * 0.85) * 0.38;
            const slamPhase = e.bossSlamAnim > 0 ? Math.sin((e.bossSlamAnim / 0.85) * Math.PI) : 0;
            if (rig.hips) {
              rig.hips.bone.position.set(
                rig.hips.restPos.x,
                rig.hips.restPos.y - slamPhase * 0.14 + Math.abs(heavyBreath) * 0.04,
                rig.hips.restPos.z
              );
              setBoneOffsets(rig.hips, slamPhase * 0.22, scanYaw * 0.25, 0);
            }
            setBoneOffsets(rig.spine, -0.08 + heavyBreath - slamPhase * 0.38, scanYaw * 0.45, 0);
            setBoneOffsets(rig.spine1, -0.05 + heavyBreath * 0.9 - slamPhase * 0.28, scanYaw * 0.35, 0);
            setBoneOffsets(rig.spine2, heavyBreath * 0.6, scanYaw * 0.25, 0);
            setBoneOffsets(rig.neck, 0.08 + slamPhase * 0.16, scanYaw * 0.55, 0);
            setBoneOffsets(rig.head, 0.12 - heavyBreath * 0.4 + slamPhase * 0.12, scanYaw * 0.72, 0);
            setBoneOffsets(rig.leftUpLeg, 0.14, 0, 0.09);
            setBoneOffsets(rig.rightUpLeg, -0.08, 0, -0.09);
            setBoneOffsets(rig.leftLeg, -0.2, 0, 0);
            setBoneOffsets(rig.rightLeg, -0.14, 0, 0);
            setBoneOffsets(rig.leftShoulder, 0.12 + heavyBreath * 0.45 + slamPhase * 0.35, 0, drop * 0.18);
            setBoneOffsets(rig.rightShoulder, 0.12 + heavyBreath * 0.45 + slamPhase * 0.35, 0, -drop * 0.18);
            setBoneOffsets(rig.leftArm, 0.35 + slamPhase * 1.15, 0, drop - 0.18);
            setBoneOffsets(rig.rightArm, 0.35 + slamPhase * 1.15, 0, -drop + 0.18);
            setBoneOffsets(rig.leftForeArm, 0.48 + slamPhase * 0.5, 0, 0);
            setBoneOffsets(rig.rightForeArm, 0.48 + slamPhase * 0.5, 0, 0);
          } else if (e.ambushWaiting) {
            // Silent crouched ambush posture in the dark
            if (rig.hips) {
              rig.hips.bone.position.set(rig.hips.restPos.x, rig.hips.restPos.y - 0.42, rig.hips.restPos.z);
              setBoneOffsets(rig.hips, 0.16, 0, 0);
            }
            setBoneOffsets(rig.spine, -0.34 + breath * 0.5, 0, 0);
            setBoneOffsets(rig.spine1, -0.24, 0, 0);
            setBoneOffsets(rig.neck, 0.24, 0, 0);
            setBoneOffsets(rig.head, 0.26 + Math.sin(timeSec * 0.9 + e.id) * 0.06, Math.sin(timeSec * 0.5 + e.id) * 0.2, 0);
            setBoneOffsets(rig.leftUpLeg, 0.85, 0, 0.12);
            setBoneOffsets(rig.rightUpLeg, 0.85, 0, -0.12);
            setBoneOffsets(rig.leftLeg, -1.25, 0, 0);
            setBoneOffsets(rig.rightLeg, -1.25, 0, 0);
            setBoneOffsets(rig.leftArm, 0.72, 0, drop - 0.1);
            setBoneOffsets(rig.rightArm, 0.72, 0, -drop + 0.1);
            setBoneOffsets(rig.leftForeArm, 0.82, 0, 0);
            setBoneOffsets(rig.rightForeArm, 0.82, 0, 0);
          } else if (locoStyle === 'erratic') {
            // Jittery, twitching erratic gait (spitter / berserker)
            const erPhase = e.walkCycle * 1.12;
            const twitch = Math.sin(timeSec * 13.0 + e.id * 3.1) * 0.13;
            const asym = Math.sin(erPhase * 0.5 + e.id) * 0.1;
            const hipSway = Math.sin(erPhase) * 0.15 * Math.min(1.25, moveBlend);
            if (rig.hips) {
              const stepBounce = Math.abs(Math.sin(erPhase)) * 0.055 * Math.min(1.25, moveBlend);
              rig.hips.bone.position.set(
                rig.hips.restPos.x + hipSway * 0.4,
                rig.hips.restPos.y + stepBounce,
                rig.hips.restPos.z
              );
              setBoneOffsets(rig.hips, 0.06, Math.sin(erPhase) * 0.18 * moveBlend + asym, hipSway * 0.55);
            }
            const legAmp = 0.74 * moveBlend;
            setBoneOffsets(rig.leftUpLeg, Math.sin(erPhase) * legAmp, 0, 0);
            setBoneOffsets(rig.rightUpLeg, Math.sin(erPhase + Math.PI) * legAmp, 0, 0);
            setBoneOffsets(rig.leftLeg, -Math.max(0, Math.sin(erPhase - 0.45)) * (0.85 * moveBlend), 0, 0);
            setBoneOffsets(rig.rightLeg, -Math.max(0, Math.sin(erPhase + Math.PI - 0.45)) * (0.85 * moveBlend), 0, 0);
            setBoneOffsets(rig.leftFoot, Math.cos(erPhase - 0.3) * 0.25 * moveBlend, 0, 0);
            setBoneOffsets(rig.rightFoot, Math.cos(erPhase + Math.PI - 0.3) * 0.25 * moveBlend, 0, 0);

            const hunch = THREE.MathUtils.lerp(-0.18, -0.34, chaseBlend);
            const torsoPitch = hunch + breath + flinchAmt * 0.45 - atkSin * 0.45 + hs.pitch;
            const torsoRoll = twitch * 0.65 + asym + hs.roll;
            setBoneOffsets(rig.spine, torsoPitch * 0.45, hs.yaw * 0.4, torsoRoll * 0.5);
            setBoneOffsets(rig.spine1, torsoPitch * 0.35, hs.yaw * 0.35, torsoRoll * 0.35);
            setBoneOffsets(rig.spine2, torsoPitch * 0.2, twitch * 0.5, 0);
            setBoneOffsets(rig.neck, 0.08 + e.headTrackPitch * 0.4 + hs.headPitch * 0.4, e.headTrackYaw * 0.4 + twitch + hs.headYaw * 0.4, twitch * 0.5);
            setBoneOffsets(rig.head, 0.1 + e.headTrackPitch * 0.6 + hs.headPitch * 0.65, e.headTrackYaw * 0.6 - twitch * 0.85 + hs.headYaw * 0.65, -torsoRoll * 0.6);

            applyEnemyArmChain(rig, {
              isChasing: chaseBlend > 0.35,
              speedNorm: Math.max(0.25, moveBlend),
              walkCycle: erPhase - 0.28,
              atkSin,
              breath: breath + twitch * 0.4,
              flinchAmt,
            });
            setBoneOffsets(rig.leftShoulder, 0.14 + twitch * 0.5 + atkSin * 0.2 + hs.shL, 0, drop * 0.16);
            setBoneOffsets(rig.rightShoulder, 0.06 - twitch * 0.5 + atkSin * 0.2 + hs.shR, 0, -drop * 0.16);
          } else {
            // Aggressive predator (brute / stalker / boss): deep forward lean, wide strides, phase-lagged arms
            const pPhase = e.walkCycle;
            const hipSway = Math.sin(pPhase) * 0.12 * Math.min(1.25, moveBlend);
            if (rig.hips) {
              const stepBounce = Math.abs(Math.sin(pPhase)) * 0.052 * Math.min(1.25, moveBlend);
              rig.hips.bone.position.set(
                rig.hips.restPos.x + hipSway * 0.3,
                rig.hips.restPos.y + stepBounce,
                rig.hips.restPos.z
              );
              setBoneOffsets(rig.hips, 0.05, Math.sin(pPhase) * 0.14 * Math.min(1.25, moveBlend), hipSway * 0.45);
            }
            const legAmp = 0.78 * moveBlend;
            setBoneOffsets(rig.leftUpLeg, Math.sin(pPhase) * legAmp, 0, 0);
            setBoneOffsets(rig.rightUpLeg, Math.sin(pPhase + Math.PI) * legAmp, 0, 0);
            setBoneOffsets(rig.leftLeg, -Math.max(0, Math.sin(pPhase - 0.55)) * (0.86 * moveBlend), 0, 0);
            setBoneOffsets(rig.rightLeg, -Math.max(0, Math.sin(pPhase + Math.PI - 0.55)) * (0.86 * moveBlend), 0, 0);
            setBoneOffsets(rig.leftFoot, Math.cos(pPhase - 0.35) * 0.28 * moveBlend, 0, 0);
            setBoneOffsets(rig.rightFoot, Math.cos(pPhase + Math.PI - 0.35) * 0.28 * moveBlend, 0, 0);

            const hunch = THREE.MathUtils.lerp(-0.14, -0.36, chaseBlend);
            const torsoPitch = hunch + breath + flinchAmt * 0.45 - atkSin * 0.4 + hs.pitch;
            const torsoYaw = Math.sin(pPhase - 0.22) * 0.18 * Math.min(1.2, moveBlend) + hs.yaw;
            setBoneOffsets(rig.spine, torsoPitch * 0.45, torsoYaw * 0.4, hs.roll * 0.5);
            setBoneOffsets(rig.spine1, torsoPitch * 0.35, torsoYaw * 0.35, hs.roll * 0.35);
            setBoneOffsets(rig.spine2, torsoPitch * 0.2, torsoYaw * 0.25, hs.roll * 0.2);
            setBoneOffsets(rig.neck, THREE.MathUtils.lerp(0.03, 0.1, chaseBlend) + e.headTrackPitch * 0.4 + hs.headPitch * 0.4, e.headTrackYaw * 0.4 + hs.headYaw * 0.4, 0);
            setBoneOffsets(rig.head, THREE.MathUtils.lerp(0.04, 0.16, chaseBlend) + e.headTrackPitch * 0.6 + hs.headPitch * 0.65, e.headTrackYaw * 0.6 + hs.headYaw * 0.65, 0);

            applyEnemyArmChain(rig, {
              isChasing: chaseBlend > 0.45,
              speedNorm: moveBlend,
              walkCycle: pPhase - 0.36,
              atkSin,
              breath,
              flinchAmt,
            });
            setBoneOffsets(rig.leftShoulder, THREE.MathUtils.lerp(0.06, 0.18, chaseBlend) + atkSin * 0.2 + hs.shL, 0, drop * 0.16);
            setBoneOffsets(rig.rightShoulder, THREE.MathUtils.lerp(0.06, 0.18, chaseBlend) + atkSin * 0.2 + hs.shR, 0, -drop * 0.16);
          }
        }

        // Root-group motion reinforcement (drives both rigged and static FBX meshes)
        if (locoStyle === 'crawler') {
          e.fbxRoot.position.y = Math.abs(Math.sin(e.walkCycle)) * 0.025 * Math.min(1.1, moveBlend);
          e.fbxRoot.rotation.x = (-0.06 * chaseBlend) + flinchAmt * 0.22 - atkSin * 0.26;
          e.fbxRoot.rotation.z = Math.sin(e.walkCycle) * 0.045 * Math.min(1.1, moveBlend);
        } else {
          const bobAmp = (e.rig?.hasBones ? 0.035 : 0.085) * Math.min(1.2, moveBlend);
          e.fbxRoot.position.y = Math.abs(Math.sin(e.walkCycle)) * bobAmp;
          e.fbxRoot.rotation.z =
            Math.sin(e.walkCycle) * (e.rig?.hasBones ? 0.03 : 0.075) * Math.min(1.2, moveBlend);
          e.fbxRoot.rotation.x = THREE.MathUtils.lerp(-0.02, -0.14, chaseBlend) + flinchAmt * 0.26 - atkSin * 0.34;
        }
        e.bodyPivot.rotation.x = THREE.MathUtils.lerp(e.bodyPivot.rotation.x, 0, animDt * 12);
      } else if (isParasite) {
        const s = Math.sin(e.walkCycle) * 0.25;
        e.bodyPivot.position.y = Math.abs(Math.sin(e.walkCycle)) * 0.04;
        for (let i = 0; i < e.legs.length; i++) {
          e.legs[i].rotation.x = i % 2 === 0 ? s : -s;
        }
      } else {
        const swing = Math.sin(e.walkCycle) * 0.36;
        e.leftLegPivot.rotation.x = swing;
        e.rightLegPivot.rotation.x = -swing;
        const lunge = atkSin * 0.65;
        e.bodyPivot.rotation.x = -flinchAmt * 0.24;
        e.leftArmPivot.rotation.x = 1.28 + lunge;
        e.rightArmPivot.rotation.x = 1.22 + lunge;
      }
    }

    return bestInteract;
  }

  function reset() {
    for (const e of enemies) {
      if (e.mixer && e.fbxRoot) {
        e.mixer.stopAllAction();
        e.mixer.uncacheRoot(e.fbxRoot);
      }
      scene.remove(e.root);
      scene.remove(e.lootGroup);
      for (const m of e.hitMeshes) {
        const idx = shootables.indexOf(m);
        if (idx !== -1) shootables.splice(idx, 1);
      }
    }
    enemies.length = 0;
    for (let i = 0; i < crushParticles.length; i++) {
      crushParticles[i].life = 0;
      crushParticles[i].mesh.visible = false;
    }
    for (let i = 0; i < acidProjectiles.length; i++) {
      acidProjectiles[i].active = false;
      acidProjectiles[i].mesh.visible = false;
    }
    culledCount = 0;
    nextId = 1;
    activeBoss = null;
    spawnInitialEnemies();
  }

  function getDebugSnapshot() {
    return enemies.map((e) => ({
      id: e.id,
      type: e.type,
      archetype: e.archetype,
      locomotionStyle: e.locomotionStyle,
      ambushWaiting: Boolean(e.ambushWaiting),
      culled: Boolean(e.culled),
      ragdollActive: Boolean(e.ragdoll?.active),
      ragdollSettled: Boolean(e.ragdoll?.settled),
      state: e.state,
      hp: Math.max(0, Math.round(e.hp)),
      maxHP: e.maxHP,
      moveSpeed: Number((e.moveSpeed || 0).toFixed(3)),
      walkCycle: Number((e.walkCycle || 0).toFixed(3)),
      fbxRotX: e.fbxRoot ? Number(e.fbxRoot.rotation.x.toFixed(3)) : 0,
      x: Number(e.root.position.x.toFixed(3)),
      y: Number(e.root.position.y.toFixed(3)),
      z: Number(e.root.position.z.toFixed(3)),
      rotY: Number(e.root.rotation.y.toFixed(3)),
      fbxAttached: Boolean(e.fbxAttached),
      hasRig: Boolean(e.rig?.hasBones),
      boneCount: e.rig?.boneCount || 0,
      clipCount: e.clipCount || 0,
      animPhase: Number((e.walkCycle % (Math.PI * 2)).toFixed(3)),
      fbxBobY: e.fbxRoot ? Number(e.fbxRoot.position.y.toFixed(4)) : 0,
      sampleLegRot: e.rig?.leftUpLeg
        ? [
            e.rig.leftUpLeg.bone.quaternion.x,
            e.rig.leftUpLeg.bone.quaternion.y,
            e.rig.leftUpLeg.bone.quaternion.z,
            e.rig.leftUpLeg.bone.quaternion.w,
          ].map((n) => Number(n.toFixed(4)))
        : null,
      sampleArmRot: e.rig?.leftArm
        ? [
            e.rig.leftArm.bone.quaternion.x,
            e.rig.leftArm.bone.quaternion.y,
            e.rig.leftArm.bone.quaternion.z,
            e.rig.leftArm.bone.quaternion.w,
          ].map((n) => Number(n.toFixed(4)))
        : null,
      sampleRightArmRot: e.rig?.rightArm
        ? [
            e.rig.rightArm.bone.quaternion.x,
            e.rig.rightArm.bone.quaternion.y,
            e.rig.rightArm.bone.quaternion.z,
            e.rig.rightArm.bone.quaternion.w,
          ].map((n) => Number(n.toFixed(4)))
        : null,
      sampleSpineRot: e.rig?.spine
        ? [
            e.rig.spine.bone.quaternion.x,
            e.rig.spine.bone.quaternion.y,
            e.rig.spine.bone.quaternion.z,
            e.rig.spine.bone.quaternion.w,
          ].map((n) => Number(n.toFixed(4)))
        : null,
      sampleHeadRot: e.rig?.head
        ? [
            e.rig.head.bone.quaternion.x,
            e.rig.head.bone.quaternion.y,
            e.rig.head.bone.quaternion.z,
            e.rig.head.bone.quaternion.w,
          ].map((n) => Number(n.toFixed(4)))
        : null,
      armDrop: e.rig ? Number(e.rig.armDrop.toFixed(3)) : 0,
      sampleBoneRot: e.rig?.leftUpLeg
        ? [
            e.rig.leftUpLeg.bone.quaternion.x,
            e.rig.leftUpLeg.bone.quaternion.y,
            e.rig.leftUpLeg.bone.quaternion.z,
            e.rig.leftUpLeg.bone.quaternion.w,
          ].map((n) => Number(n.toFixed(4)))
        : null,
      downedTimer: Number(Math.max(0, e.downedTimer).toFixed(2)),
      looted: e.looted,
    }));
  }

  function canAttackPlayer(enemy, playerPos) {
    if (!enemy || !playerPos || enemy.state === 'MORTO' || enemy.state === 'DERRUBADO') {
      return false;
    }
    if (Math.abs(playerPos.y - enemy.root.position.y) > 1.8) return false;
    const dx = playerPos.x - enemy.root.position.x;
    const dz = playerPos.z - enemy.root.position.z;
    const atkRange = enemy.type === 'parasite' ? PARASITE_ATTACK_RANGE : MUTANT_ATTACK_RANGE;
    if (Math.hypot(dx, dz) > atkRange) return false;
    if (
      hasLineOfSight &&
      !hasLineOfSight(
        enemy.root.position.x,
        enemy.root.position.y,
        enemy.root.position.z,
        playerPos.x,
        playerPos.y,
        playerPos.z
      )
    ) {
      return false;
    }
    return true;
  }

  function resolvePlayerEnemyCollision(playerPos) {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.state !== 'PATRULHA' && e.state !== 'PERSEGUINDO' && e.state !== 'ATACANDO') {
        continue;
      }
      if (Math.abs(playerPos.y - e.root.position.y) > 1.8) continue;
      if (
        hasLineOfSight &&
        !hasLineOfSight(
          e.root.position.x,
          e.root.position.y,
          e.root.position.z,
          playerPos.x,
          playerPos.y,
          playerPos.z
        )
      ) {
        continue;
      }
      const minDist = e.type === 'parasite' ? 0.9 : 0.95;
      let dx = playerPos.x - e.root.position.x;
      let dz = playerPos.z - e.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < minDist) {
        if (dist > 0.0001) {
          dx /= dist;
          dz /= dist;
        } else {
          dx = 0;
          dz = 1;
        }
        const push = minDist - dist;
        playerPos.x += dx * push;
        playerPos.z += dz * push;
      }
    }
  }

  function clonePreviewModel(archetype) {
    const tpl = enemyModelTemplates[archetype];
    if (tpl && tpl.wrapper) {
      const clone = SkeletonUtils.clone(tpl.wrapper);
      clone.traverse((child) => {
        if (!child.isMesh) return;
        const clonedMat = child.material.clone();
        clonedMat.emissive = new THREE.Color(0x000000);
        child.material = clonedMat;
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.isSkinnedMesh) child.frustumCulled = false;
      });
      const rig = buildRigBinding(clone);
      applyIdleHorrorPose(rig);
      return { root: clone, rig, hasFbx: true };
    }

    // Lightweight procedural fallback if FBX template is still loading
    const fallback = new THREE.Group();
    const isRunner = archetype === 'runner';
    const isBoss = archetype === 'boss';
    const isBrute = archetype === 'brute';
    const bodyMat = new THREE.MeshStandardMaterial({
      color: isBoss ? 0x4a1f24 : isRunner ? 0x263228 : 0x626e58,
      roughness: 0.9,
      metalness: 0.05,
    });
    if (isRunner) {
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), bodyMat);
      shell.scale.set(0.95, 0.56, 1.25);
      shell.position.y = 0.42;
      fallback.add(shell);
    } else {
      const sc = isBoss ? 1.55 : isBrute ? 1.22 : 1.0;
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * sc, 0.24 * sc, 0.85 * sc, 10), bodyMat);
      torso.position.y = 1.15 * sc;
      fallback.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22 * sc, 12, 10), crateArmorMat.clone());
      head.position.y = 1.75 * sc;
      fallback.add(head);
    }
    return { root: fallback, rig: null, hasFbx: false };
  }

  function animatePreviewRig(preview, timeSec) {
    if (!preview || !preview.root) return;
    if (preview.rig && preview.rig.hasBones) {
      const rig = preview.rig;
      const breath = Math.sin(timeSec * 1.9) * 0.045;
      const sway = Math.sin(timeSec * 0.85) * 0.08;
      const drop = rig.armDrop;
      setBoneOffsets(rig.spine, -0.05 + breath, sway * 0.5, 0);
      setBoneOffsets(rig.spine1, -0.04 + breath * 0.7, sway * 0.35, 0);
      setBoneOffsets(rig.head, 0.03 + breath * 0.4, Math.sin(timeSec * 0.65) * 0.16, 0);
      setBoneOffsets(rig.leftShoulder, 0.04 + breath * 0.2, 0, drop * 0.16);
      setBoneOffsets(rig.rightShoulder, 0.04 + breath * 0.2, 0, -drop * 0.16);
      setBoneOffsets(rig.leftArm, 0.18 + breath * 0.5, 0, drop);
      setBoneOffsets(rig.rightArm, 0.18 + breath * 0.5, 0, -drop);
      setBoneOffsets(rig.leftForeArm, 0.44 + sway * 0.12, 0, 0);
      setBoneOffsets(rig.rightForeArm, 0.44 - sway * 0.12, 0, 0);
      setBoneOffsets(rig.leftHand, 0.08, 0, 0);
      setBoneOffsets(rig.rightHand, 0.08, 0, 0);
    } else {
      preview.root.position.y = Math.abs(Math.sin(timeSec * 1.5)) * 0.025;
    }
  }

  return {
    enemies,
    setDifficulty,
    resolvePlayerEnemyCollision,
    canAttackPlayer,
    getById,
    killEnemy,
    applyHit,
    alertByGunshot,
    alertByNoise,
    spawnGeneratorAmbush,
    spawnExtractionAmbush,
    spawnDelayedReinforcement,
    spawnBoss,
    setBossCutscenePose,
    endBossCutscene,
    getBossSnapshot,
    getThreatLevel,
    getSummaryStats: () => ({
      total: enemies.length,
      culledCount,
      spitterProjectilesActive: acidProjectiles.reduce((acc, a) => acc + (a.active ? 1 : 0), 0),
      archetypes: [...new Set(enemies.map((e) => e.archetype))],
      locomotionStyles: [...new Set(enemies.map((e) => e.locomotionStyle))],
      poolArchetypes: [...new Set(SPAWN_POOL.map((s) => s.archetype))],
      poolLocomotionStyles: [...new Set(SPAWN_POOL.map((s) => s.locomotionStyle).filter(Boolean))],
    }),
    getLoadedEnemyTemplates: () => Object.keys(enemyModelTemplates),
    getTemplateInfo: () => {
      const info = {};
      for (const [k, v] of Object.entries(enemyModelTemplates)) {
        info[k] = {
          hasRig: Boolean(v.hasRig),
          boneCount: v.boneCount || 0,
          clipCount: (v.clips || []).length,
          fbx: ENEMY_MODEL_SPECS[k]?.fbx || '',
        };
      }
      return info;
    },
    clonePreviewModel,
    animatePreviewRig,
    update,
    reset,
    getDebugSnapshot,
  };
}
