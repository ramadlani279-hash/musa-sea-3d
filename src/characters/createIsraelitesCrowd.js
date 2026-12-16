import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getTerrainHeight, smoothstep } from '../environment/createTerrain.js';

/**
 * Deterministic hash helper in [0, 1).
 * @param {number} seed
 * @returns {number}
 */
function hash(seed) {
  const x = Math.sin(seed * 41.7 + 93.1) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Tags all vertices of a geometry with a limb/part ID for GPU vertex animation.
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
 * Builds an articulated low-poly robed human geometry (headwrap, tunic, arms, legs).
 * @returns {THREE.BufferGeometry}
 */
function createPersonGeometry() {
  const torso = new THREE.CylinderGeometry(0.18, 0.24, 0.68, 8);
  torso.translate(0, 1.08, 0);

  const lowerRobe = new THREE.CylinderGeometry(0.22, 0.28, 0.36, 8);
  lowerRobe.translate(0, 0.64, 0);

  const head = new THREE.SphereGeometry(0.14, 8, 7);
  head.translate(0, 1.56, 0);

  const headWrap = new THREE.ConeGeometry(0.16, 0.24, 8);
  headWrap.rotateX(0.22);
  headWrap.translate(0, 1.54, -0.03);

  const leftLeg = new THREE.CylinderGeometry(0.065, 0.052, 0.72, 6);
  leftLeg.translate(-0.09, 0.36, 0);

  const rightLeg = new THREE.CylinderGeometry(0.065, 0.052, 0.72, 6);
  rightLeg.translate(0.09, 0.36, 0);

  const leftArm = new THREE.CylinderGeometry(0.05, 0.042, 0.54, 6);
  leftArm.translate(-0.23, 1.12, 0);

  const rightArm = new THREE.CylinderGeometry(0.05, 0.042, 0.54, 6);
  rightArm.translate(0.23, 1.12, 0);

  const parts = [
    tagPart(torso, 0),
    tagPart(lowerRobe, 0),
    tagPart(head, 1),
    tagPart(headWrap, 1),
    tagPart(leftLeg, 2),
    tagPart(rightLeg, 3),
    tagPart(leftArm, 4),
    tagPart(rightArm, 5),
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
 * Creates a material supporting GPU limb stride rotation and head-turning awe motion.
 * @returns {THREE.MeshStandardMaterial}
 */
function createCrowdMaterial() {
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.04,
  });

  material.customProgramCacheKey = () => 'musa-israelite-crowd-v1';

  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aPartId;
        attribute float aWalkPhase;
        attribute float aStrideAmp;
        attribute float aLookAngle;

        vec3 rotateAroundX(vec3 p, vec3 pivot, float angle) {
          vec3 rel = p - pivot;
          float c = cos(angle);
          float s = sin(angle);
          return pivot + vec3(rel.x, rel.y * c - rel.z * s, rel.y * s + rel.z * c);
        }

        vec3 rotateAroundY(vec3 p, vec3 pivot, float angle) {
          vec3 rel = p - pivot;
          float c = cos(angle);
          float s = sin(angle);
          return pivot + vec3(rel.x * c + rel.z * s, rel.y, -rel.x * s + rel.z * c);
        }`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float swing = sin(aWalkPhase) * aStrideAmp;
        if (aPartId > 0.5 && aPartId < 1.5) {
          transformed = rotateAroundY(transformed, vec3(0.0, 1.44, 0.0), aLookAngle);
        } else if (aPartId > 1.5 && aPartId < 2.5) {
          transformed = rotateAroundX(transformed, vec3(-0.09, 0.72, 0.0), swing * 0.55);
        } else if (aPartId > 2.5 && aPartId < 3.5) {
          transformed = rotateAroundX(transformed, vec3(0.09, 0.72, 0.0), -swing * 0.55);
        } else if (aPartId > 3.5 && aPartId < 4.5) {
          transformed = rotateAroundX(transformed, vec3(-0.23, 1.36, 0.0), -swing * 0.4);
        } else if (aPartId > 4.5) {
          transformed = rotateAroundX(transformed, vec3(0.23, 1.36, 0.0), swing * 0.4);
        }
        transformed.y += abs(cos(aWalkPhase)) * 0.04 * aStrideAmp;`
      );
  };

  return material;
}

/**
 * Creates an instanced crowd of 42 Bani Israil (adults, elders, and children)
 * who flee toward the shore, witness the parting, and cross to the Far Shore
 * completely before Pharaoh's army enters.
 * @returns {{
 *   mesh: THREE.InstancedMesh,
 *   updateAtTime: (storyTime: number, deltaTime: number) => void,
 *   dispose: () => void
 * }}
 */
export function createIsraelitesCrowd() {
  const count = 42;
  const geometry = createPersonGeometry();
  const material = createCrowdMaterial();

  const walkPhases = new Float32Array(count);
  const strideAmps = new Float32Array(count);
  const lookAngles = new Float32Array(count);

  const walkPhaseAttr = new THREE.InstancedBufferAttribute(walkPhases, 1);
  walkPhaseAttr.setUsage(THREE.DynamicDrawUsage);
  const strideAmpAttr = new THREE.InstancedBufferAttribute(strideAmps, 1);
  strideAmpAttr.setUsage(THREE.DynamicDrawUsage);
  const lookAngleAttr = new THREE.InstancedBufferAttribute(lookAngles, 1);
  lookAngleAttr.setUsage(THREE.DynamicDrawUsage);

  geometry.setAttribute('aWalkPhase', walkPhaseAttr);
  geometry.setAttribute('aStrideAmp', strideAmpAttr);
  geometry.setAttribute('aLookAngle', lookAngleAttr);

  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = 'IsraelitesCrowd';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;

  const palette = [
    new THREE.Color(0xe5d4b5),
    new THREE.Color(0xc29969),
    new THREE.Color(0x9b5d46),
    new THREE.Color(0x5c694a),
    new THREE.Color(0x3a526e),
    new THREE.Color(0xd1b389),
  ];

  const entries = [];
  for (let i = 0; i < count; i++) {
    const isChild = i % 5 === 0;
    const scaleY = isChild ? 0.64 + hash(i * 1.3) * 0.1 : 0.94 + hash(i * 1.7) * 0.16;
    const scaleXZ = isChild ? scaleY * 1.06 : 0.92 + hash(i * 2.3) * 0.16;

    const row = Math.floor(i / 6);
    const col = i % 6;
    const laneX = (col - 2.5) * 1.35 + (hash(i * 3.1) - 0.5) * 0.75;

    const startZ = 56.5 + row * 1.35 + (hash(i * 4.7) - 0.5) * 0.8;
    const shoreWaitZ = 47.6 + row * 1.15 + (hash(i * 5.9) - 0.5) * 0.7;
    const farSafeZ = -58.5 - row * 1.45 - hash(i * 7.1) * 1.2;

    const startCrossTime = 29.2 + row * 0.35 + hash(i * 8.3) * 0.4;
    const endCrossTime = Math.min(43.8, startCrossTime + 11.8 + hash(i * 9.7) * 1.4);

    mesh.setColorAt(i, palette[i % palette.length]);

    entries.push({
      laneX: THREE.MathUtils.clamp(laneX, -4.1, 4.1),
      startZ,
      shoreWaitZ,
      farSafeZ,
      startCrossTime,
      endCrossTime,
      scaleXZ,
      scaleY,
      phaseOffset: hash(i * 11.3) * Math.PI * 2,
      strideSpeed: isChild ? 7.2 : 5.4 + hash(i * 12.7) * 0.9,
      lookSide: i % 2 === 0 ? 1 : -1,
      doesLook: i % 2 === 0 || i % 3 === 0,
    });
  }

  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }

  const dummy = new THREE.Object3D();

  return {
    mesh,
    updateAtTime(storyTime, deltaTime) {
      const isResetFrame = storyTime === 0 && deltaTime === 0;
      if (isResetFrame) {
        strideAmps.fill(0);
        lookAngles.fill(0);
      }

      for (let i = 0; i < count; i++) {
        const e = entries[i];
        let z;
        let isMoving = false;
        let yaw = Math.PI; // Faces -Z (toward sea / Far Shore)

        if (storyTime < 10.5) {
          // Scene 01: Bani Israil hurry to the coastline
          const t = smoothstep(0.0, 9.2, storyTime);
          z = THREE.MathUtils.lerp(e.startZ, e.shoreWaitZ, t);
          isMoving = storyTime < 9.2;
        } else if (storyTime < e.startCrossTime) {
          // Scene 02–03: Waiting at shoreline behind Musa
          z = e.shoreWaitZ;
          isMoving = false;
        } else if (storyTime < e.endCrossTime) {
          // Scene 04: Crossing the parted sea corridor to Far Shore
          const crossT = smoothstep(e.startCrossTime, e.endCrossTime, storyTime);
          z = THREE.MathUtils.lerp(e.shoreWaitZ, e.farSafeZ, crossT);
          isMoving = true;
        } else {
          // Scene 05–07: Safely on Far Shore; turn partly toward the sea after arrival
          z = e.farSafeZ;
          isMoving = false;
          const turnBack = smoothstep(46.0, 50.0, storyTime);
          yaw = Math.PI * (1 - turnBack * 0.85);
        }

        const x =
          e.laneX +
          (isMoving ? Math.sin(storyTime * 1.1 + e.phaseOffset) * 0.16 : 0);
        const y = getTerrainHeight(x, z);

        if (isMoving) {
          walkPhases[i] += deltaTime * e.strideSpeed;
          strideAmps[i] = 1.0;
        } else {
          strideAmps[i] = Math.max(0, strideAmps[i] - deltaTime * 5.0);
        }

        // Glance in awe at the left/right towering water walls inside the canyon
        const inCanyon = z < 30 && z > -38;
        lookAngles[i] =
          inCanyon && e.doesLook
            ? e.lookSide * (0.45 + 0.25 * Math.sin(storyTime * 1.4 + e.phaseOffset))
            : 0;

        dummy.position.set(x, y, z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(e.scaleXZ, e.scaleY, e.scaleXZ);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }

      mesh.instanceMatrix.needsUpdate = true;
      walkPhaseAttr.needsUpdate = true;
      strideAmpAttr.needsUpdate = true;
      lookAngleAttr.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
