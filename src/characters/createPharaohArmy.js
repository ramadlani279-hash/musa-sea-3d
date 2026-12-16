import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getTerrainHeight, smoothstep } from '../environment/createTerrain.js';

/**
 * Deterministic hash helper in [0, 1).
 * @param {number} seed
 * @returns {number}
 */
function hash(seed) {
  const x = Math.sin(seed * 61.7 + 141.3) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Tags vertices with a limb/part ID for GPU vertex animation.
 * @param {THREE.BufferGeometry} geo
 * @param {number} partId
 * @returns {THREE.BufferGeometry}
 */
function tagPart(geo, partId) {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  const count = nonIndexed.attributes.position.count;
  const partAttr = new Float32Array(count);
  partAttr.fill(partId);
  nonIndexed.setAttribute('aPartId', new THREE.BufferAttribute(partAttr, 1));
  geo.dispose();
  return nonIndexed;
}

/**
 * Builds an articulated ancient soldier silhouette (armored torso, helmet, shield, spear, limbs).
 * @returns {THREE.BufferGeometry}
 */
function createSoldierGeometry() {
  const torso = new THREE.CylinderGeometry(0.2, 0.18, 0.72, 8);
  torso.translate(0, 1.1, 0);

  const head = new THREE.SphereGeometry(0.135, 8, 7);
  head.translate(0, 1.58, 0);

  const helmetCrest = new THREE.ConeGeometry(0.15, 0.24, 6);
  helmetCrest.translate(0, 1.72, 0);

  const leftLeg = new THREE.CylinderGeometry(0.065, 0.05, 0.76, 6);
  leftLeg.translate(-0.09, 0.38, 0);

  const rightLeg = new THREE.CylinderGeometry(0.065, 0.05, 0.76, 6);
  rightLeg.translate(0.09, 0.38, 0);

  const leftArm = new THREE.CylinderGeometry(0.052, 0.042, 0.52, 6);
  leftArm.translate(-0.24, 1.14, 0.04);

  const shield = new THREE.CylinderGeometry(0.24, 0.24, 0.05, 10);
  shield.rotateZ(Math.PI * 0.5);
  shield.translate(-0.3, 1.08, 0.14);

  const rightArm = new THREE.CylinderGeometry(0.052, 0.042, 0.52, 6);
  rightArm.translate(0.24, 1.16, 0.04);

  const spear = new THREE.CylinderGeometry(0.018, 0.018, 2.05, 6);
  spear.rotateX(0.28);
  spear.translate(0.26, 1.38, 0.18);

  const parts = [
    tagPart(torso, 0),
    tagPart(head, 0),
    tagPart(helmetCrest, 0),
    tagPart(leftLeg, 2),
    tagPart(rightLeg, 3),
    tagPart(leftArm, 4),
    tagPart(shield, 4),
    tagPart(rightArm, 5),
    tagPart(spear, 5),
  ];

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) {
    parts[i].dispose();
  }
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds an ancient two-wheeled war chariot with two stylized horses and driver silhouette.
 * @param {THREE.Material} bronzeMat
 * @param {THREE.Material} woodMat
 * @param {THREE.Material} horseMat
 * @returns {{ group: THREE.Group, wheels: THREE.Object3D[], horses: THREE.Object3D[] }}
 */
function createChariotUnit(bronzeMat, woodMat, horseMat) {
  const group = new THREE.Group();

  // Chariot cab
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.62, 0.85, 10, 1, false, 0, Math.PI), bronzeMat);
  cab.rotation.y = -Math.PI * 0.5;
  cab.position.set(0, 0.82, -0.35);
  cab.castShadow = true;

  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.95), woodMat);
  floor.position.set(0, 0.42, -0.35);
  floor.castShadow = true;

  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.65, 8), woodMat);
  axle.rotation.z = Math.PI * 0.5;
  axle.position.set(0, 0.42, -0.35);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.35, 6), woodMat);
  pole.rotation.x = Math.PI * 0.5;
  pole.position.set(0, 0.55, 0.85);

  // Driver silhouette inside cab
  const driverTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.85, 8), bronzeMat);
  driverTorso.position.set(0, 1.2, -0.45);
  const driverHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 7), bronzeMat);
  driverHead.position.set(0, 1.74, -0.45);

  // Spoked wheels
  const wheels = [];
  const wheelGeo = new THREE.TorusGeometry(0.42, 0.05, 6, 14);
  const spokeGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.8, 4);

  [-0.82, 0.82].forEach((wx) => {
    const wheel = new THREE.Group();
    wheel.position.set(wx, 0.42, -0.35);
    const rim = new THREE.Mesh(wheelGeo, bronzeMat);
    rim.rotation.y = Math.PI * 0.5;
    rim.castShadow = true;
    wheel.add(rim);

    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(spokeGeo, woodMat);
      spoke.rotation.x = (s * Math.PI) / 3;
      wheel.add(spoke);
    }
    wheels.push(wheel);
    group.add(wheel);
  });

  // Two stylized horses pulling the chariot (+Z is forward in unit local space)
  const horses = [];
  const horseBodyGeo = new THREE.SphereGeometry(0.32, 8, 7);
  horseBodyGeo.scale(0.85, 0.95, 1.9);
  const horseNeckGeo = new THREE.CylinderGeometry(0.12, 0.2, 0.65, 7);
  const horseHeadGeo = new THREE.ConeGeometry(0.14, 0.42, 6);
  const horseLegGeo = new THREE.CylinderGeometry(0.055, 0.04, 0.72, 6);

  [-0.45, 0.45].forEach((hx) => {
    const horse = new THREE.Group();
    horse.position.set(hx, 0, 1.35);

    const hBody = new THREE.Mesh(horseBodyGeo, horseMat);
    hBody.position.set(0, 0.92, 0);
    hBody.castShadow = true;

    const hNeck = new THREE.Mesh(horseNeckGeo, horseMat);
    hNeck.position.set(0, 1.28, 0.45);
    hNeck.rotation.x = 0.45;

    const hHead = new THREE.Mesh(horseHeadGeo, horseMat);
    hHead.position.set(0, 1.52, 0.66);
    hHead.rotation.x = Math.PI * 0.62;

    const legs = [
      [-0.14, 0.36, 0.32],
      [0.14, 0.36, 0.32],
      [-0.14, 0.36, -0.32],
      [0.14, 0.36, -0.32],
    ];
    for (let l = 0; l < legs.length; l++) {
      const leg = new THREE.Mesh(horseLegGeo, horseMat);
      leg.position.set(legs[l][0], legs[l][1], legs[l][2]);
      horse.add(leg);
    }

    horse.add(hBody, hNeck, hHead);
    horses.push(horse);
    group.add(horse);
  });

  group.add(cab, floor, axle, pole, driverTorso, driverHead);
  return { group, wheels, horses };
}

/**
 * Creates a soldier material supporting GPU march stride animation.
 * @returns {THREE.MeshStandardMaterial}
 */
function createSoldierMaterial() {
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.7,
    metalness: 0.25,
  });

  material.customProgramCacheKey = () => 'musa-pharaoh-soldiers-v1';

  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aPartId;
        attribute float aWalkPhase;
        attribute float aStrideAmp;

        vec3 rotateAroundX(vec3 p, vec3 pivot, float angle) {
          vec3 rel = p - pivot;
          float c = cos(angle);
          float s = sin(angle);
          return pivot + vec3(rel.x, rel.y * c - rel.z * s, rel.y * s + rel.z * c);
        }`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float swing = sin(aWalkPhase) * aStrideAmp;
        if (aPartId > 1.5 && aPartId < 2.5) {
          transformed = rotateAroundX(transformed, vec3(-0.09, 0.76, 0.0), swing * 0.65);
        } else if (aPartId > 2.5 && aPartId < 3.5) {
          transformed = rotateAroundX(transformed, vec3(0.09, 0.76, 0.0), -swing * 0.65);
        } else if (aPartId > 3.5 && aPartId < 4.5) {
          transformed = rotateAroundX(transformed, vec3(-0.24, 1.38, 0.0), -swing * 0.35);
        } else if (aPartId > 4.5) {
          transformed = rotateAroundX(transformed, vec3(0.24, 1.38, 0.0), swing * 0.42);
        }
        transformed.y += abs(cos(aWalkPhase)) * 0.05 * aStrideAmp;`
      );
  };

  return material;
}

/**
 * Creates Pharaoh's pursuing army (30 instanced soldiers + 4 ancient war chariots).
 * Advances in Scene 01, waits until Bani Israil cross, enters the open sea path in Scene 05,
 * and is symbolically submerged beneath the closing ocean in Scene 06.
 * @returns {{
 *   group: THREE.Group,
 *   updateAtTime: (storyTime: number, deltaTime: number) => void,
 *   dispose: () => void
 * }}
 */
export function createPharaohArmy() {
  const group = new THREE.Group();
  group.name = 'PharaohArmy';

  // 1. Instanced Soldiers
  const soldierCount = 30;
  const soldierGeo = createSoldierGeometry();
  const soldierMat = createSoldierMaterial();

  const walkPhases = new Float32Array(soldierCount);
  const strideAmps = new Float32Array(soldierCount);
  const walkPhaseAttr = new THREE.InstancedBufferAttribute(walkPhases, 1);
  walkPhaseAttr.setUsage(THREE.DynamicDrawUsage);
  const strideAmpAttr = new THREE.InstancedBufferAttribute(strideAmps, 1);
  strideAmpAttr.setUsage(THREE.DynamicDrawUsage);

  soldierGeo.setAttribute('aWalkPhase', walkPhaseAttr);
  soldierGeo.setAttribute('aStrideAmp', strideAmpAttr);

  const soldiersMesh = new THREE.InstancedMesh(soldierGeo, soldierMat, soldierCount);
  soldiersMesh.name = 'PharaohSoldiers';
  soldiersMesh.castShadow = true;
  soldiersMesh.receiveShadow = true;
  soldiersMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  soldiersMesh.frustumCulled = false;

  const armorPalette = [
    new THREE.Color(0x8e3a2d),
    new THREE.Color(0xb88f46),
    new THREE.Color(0x3a4352),
    new THREE.Color(0x7d3228),
  ];

  const soldierData = [];
  for (let i = 0; i < soldierCount; i++) {
    const row = Math.floor(i / 6);
    const col = i % 6;
    const laneX = (col - 2.5) * 1.45 + (hash(i * 2.1) - 0.5) * 0.5;

    soldiersMesh.setColorAt(i, armorPalette[i % armorPalette.length]);

    soldierData.push({
      laneX: THREE.MathUtils.clamp(laneX, -4.1, 4.1),
      desertStartZ: 96 + row * 2.1,
      ridgeWaitZ: 68 + row * 1.9,
      seabedTargetZ: 4.0 + row * 2.6,
      phaseOffset: hash(i * 4.3) * Math.PI * 2,
    });
  }
  if (soldiersMesh.instanceColor) {
    soldiersMesh.instanceColor.needsUpdate = true;
  }
  group.add(soldiersMesh);

  // 2. Ancient War Chariots (4 units)
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0xc99c4a,
    roughness: 0.42,
    metalness: 0.58,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3c22,
    roughness: 0.85,
    metalness: 0.08,
  });
  const horseMat = new THREE.MeshStandardMaterial({
    color: 0x3b281c,
    roughness: 0.78,
    metalness: 0.1,
  });

  const chariotConfigs = [
    { laneX: -2.4, desertStartZ: 88, ridgeWaitZ: 61.5, seabedTargetZ: -12.0 },
    { laneX: 2.4, desertStartZ: 89.5, ridgeWaitZ: 63.0, seabedTargetZ: -9.5 },
    { laneX: -1.6, desertStartZ: 92.5, ridgeWaitZ: 65.5, seabedTargetZ: -3.5 },
    { laneX: 1.8, desertStartZ: 94.0, ridgeWaitZ: 66.5, seabedTargetZ: -1.5 },
  ];

  const chariots = chariotConfigs.map((cfg, idx) => {
    const unit = createChariotUnit(bronzeMat, woodMat, horseMat);
    unit.group.name = `PharaohChariot_${idx}`;
    unit.group.rotation.order = 'YXZ';
    unit.group.rotation.y = Math.PI;
    group.add(unit.group);
    return { ...cfg, ...unit, gallopPhase: idx * 1.2 };
  });

  const dummy = new THREE.Object3D();

  return {
    group,
    updateAtTime(storyTime, deltaTime) {
      if (storyTime === 0 && deltaTime === 0) {
        strideAmps.fill(0);
      }

      // Scene 06: Once the sea completely closes over the corridor (~57.6s+), hide submerged army cleanly
      if (storyTime >= 57.8) {
        group.visible = false;
        return;
      }
      group.visible = true;

      const phase1T = smoothstep(0.0, 9.8, storyTime);
      const enterSeaT = smoothstep(44.6, 52.6, storyTime);
      const panicDriftT = smoothstep(52.6, 56.5, storyTime);

      const isAdvancingDesert = storyTime < 9.8;
      const isChargingSea = storyTime >= 44.6 && storyTime < 53.5;

      // Update soldiers
      for (let i = 0; i < soldierCount; i++) {
        const s = soldierData[i];
        let z;
        if (storyTime < 44.5) {
          z = THREE.MathUtils.lerp(s.desertStartZ, s.ridgeWaitZ, phase1T);
        } else {
          z =
            THREE.MathUtils.lerp(s.ridgeWaitZ, s.seabedTargetZ, enterSeaT) +
            panicDriftT * 1.8;
        }

        const x = s.laneX;
        const y = getTerrainHeight(x, z);

        const moving = isAdvancingDesert || isChargingSea;
        if (moving) {
          walkPhases[i] += deltaTime * (isChargingSea ? 8.2 : 6.2);
          strideAmps[i] = 1.0;
        } else {
          strideAmps[i] = Math.max(0, strideAmps[i] - deltaTime * 5.0);
        }

        dummy.position.set(x, y, z);
        dummy.rotation.set(0, Math.PI, 0);
        dummy.scale.setScalar(1.0);
        dummy.updateMatrix();
        soldiersMesh.setMatrixAt(i, dummy.matrix);
      }
      soldiersMesh.instanceMatrix.needsUpdate = true;
      walkPhaseAttr.needsUpdate = true;
      strideAmpAttr.needsUpdate = true;

      // Update chariots
      for (let c = 0; c < chariots.length; c++) {
        const ch = chariots[c];
        let z;
        if (storyTime < 44.5) {
          z = THREE.MathUtils.lerp(ch.desertStartZ, ch.ridgeWaitZ, phase1T);
        } else {
          z =
            THREE.MathUtils.lerp(ch.ridgeWaitZ, ch.seabedTargetZ, enterSeaT) +
            panicDriftT * 1.5;
        }

        const y = getTerrainHeight(ch.laneX, z);
        const moving = isAdvancingDesert || isChargingSea;

        if (moving) {
          ch.gallopPhase += deltaTime * (isChargingSea ? 10.5 : 7.5);
          for (let w = 0; w < ch.wheels.length; w++) {
            ch.wheels[w].rotation.x += deltaTime * (isChargingSea ? 10.0 : 6.5);
          }
        }

        const bounce = moving ? Math.abs(Math.sin(ch.gallopPhase)) * 0.08 : 0;
        ch.group.position.set(ch.laneX, y + bounce, z);

        // Tilt chariot smoothly nose-down while descending the Near Shore ramp (z = 42 -> 30)
        const onRamp =
          smoothstep(42, 39, z) * (1 - smoothstep(33, 30, z)) * 0.42;
        ch.group.rotation.set(onRamp, Math.PI, 0);

        for (let h = 0; h < ch.horses.length; h++) {
          ch.horses[h].rotation.x = moving
            ? Math.sin(ch.gallopPhase + h * 0.6) * 0.09
            : 0;
        }
      }
    },
    dispose() {
      soldierGeo.dispose();
      soldierMat.dispose();
      bronzeMat.dispose();
      woodMat.dispose();
      horseMat.dispose();
      group.traverse((child) => {
        if (child.isMesh && child.geometry !== soldierGeo) {
          child.geometry.dispose();
        }
      });
    },
  };
}
