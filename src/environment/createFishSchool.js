import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SCENE_CONFIG } from '../config/sceneConfig.js';

/**
 * Deterministic hash helper in [0, 1).
 * @param {number} seed
 * @returns {number}
 */
function hash(seed) {
  const x = Math.sin(seed * 53.3 + 217.9) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Builds a single merged low-poly 3D fish geometry with a clear silhouette.
 * @returns {THREE.BufferGeometry}
 */
function createFishGeometry() {
  const body = new THREE.SphereGeometry(0.24, 10, 8);
  body.scale(0.48, 0.72, 1.85);

  const dorsal = new THREE.ConeGeometry(0.065, 0.24, 3);
  dorsal.scale(0.32, 1.0, 1.3);
  dorsal.rotateX(-0.35);
  dorsal.translate(0, 0.21, -0.03);

  const tailTop = new THREE.ConeGeometry(0.12, 0.36, 4);
  tailTop.scale(0.25, 1.0, 1.0);
  tailTop.rotateX(-Math.PI * 0.68);
  tailTop.translate(0, 0.09, -0.53);

  const tailBottom = new THREE.ConeGeometry(0.11, 0.32, 4);
  tailBottom.scale(0.25, 1.0, 1.0);
  tailBottom.rotateX(-Math.PI * 0.32);
  tailBottom.translate(0, -0.08, -0.52);

  const finLeft = new THREE.ConeGeometry(0.055, 0.19, 3);
  finLeft.scale(0.3, 1.0, 1.2);
  finLeft.rotateZ(Math.PI * 0.38);
  finLeft.rotateY(-0.35);
  finLeft.translate(-0.12, -0.04, 0.05);

  const finRight = new THREE.ConeGeometry(0.055, 0.19, 3);
  finRight.scale(0.3, 1.0, 1.2);
  finRight.rotateZ(-Math.PI * 0.38);
  finRight.rotateY(0.35);
  finRight.translate(0.12, -0.04, 0.05);

  const parts = [
    body.toNonIndexed(),
    dorsal.toNonIndexed(),
    tailTop.toNonIndexed(),
    tailBottom.toNonIndexed(),
    finLeft.toNonIndexed(),
    finRight.toNonIndexed(),
  ];

  const merged = mergeGeometries(parts, false);

  body.dispose();
  dorsal.dispose();
  tailTop.dispose();
  tailBottom.dispose();
  finLeft.dispose();
  finRight.dispose();
  for (let i = 0; i < parts.length; i++) {
    parts[i].dispose();
  }

  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Creates a fish material with GPU-animated tail swimming motion.
 * @param {{ uTime: { value: number } }} uniforms
 * @returns {THREE.MeshStandardMaterial}
 */
function createFishMaterial(uniforms) {
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x1e5663,
    emissiveIntensity: 0.28,
    roughness: 0.32,
    metalness: 0.18,
  });

  material.customProgramCacheKey = () => 'musa-instanced-fish-v2';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        attribute float aSwimPhase;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float tailMask = smoothstep(0.05, -0.6, position.z);
        float swimWave = sin(uTime * 7.8 + aSwimPhase + position.z * 3.8);
        transformed.x += swimWave * 0.15 * tailMask;`
      );
  };

  return material;
}

/**
 * Creates multiple schools of fish plus dispersed swimmers safely submerged inside
 * both towering parted water walls.
 * @returns {{
 *   mesh: THREE.InstancedMesh,
 *   update: (deltaTime: number) => void,
 *   dispose: () => void
 * }}
 */
export function createFishSchool() {
  const {
    schoolCount,
    fishPerSchool,
    stragglerCount,
    minDepthX,
    maxDepthX,
    minY,
    maxY,
    zMin,
    zMax,
  } = SCENE_CONFIG.fishSchool;

  const totalCount = schoolCount * fishPerSchool + stragglerCount;
  const zSpan = zMax - zMin;

  const geometry = createFishGeometry();
  const swimPhases = new Float32Array(totalCount);
  const swimPhaseAttr = new THREE.InstancedBufferAttribute(swimPhases, 1);

  const uniforms = {
    uTime: { value: 0 },
  };
  let elapsedTime = 0;

  const material = createFishMaterial(uniforms);
  const mesh = new THREE.InstancedMesh(geometry, material, totalCount);
  mesh.name = 'FishSchools';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;

  const palette = [
    new THREE.Color(0xd9fcff),
    new THREE.Color(0xffc68a),
    new THREE.Color(0xa6f2fa),
    new THREE.Color(0xffab73),
  ];

  const schools = [];
  for (let s = 0; s < schoolCount; s++) {
    const side = s % 2 === 0 ? -1 : 1;
    const progress = Math.floor(s / 2) / Math.max(Math.ceil(schoolCount / 2) - 1, 1);
    const zCenter = THREE.MathUtils.lerp(zMin + 6, zMax - 6, progress);
    const xBase = THREE.MathUtils.lerp(minDepthX + 0.5, maxDepthX - 0.8, hash(s * 3.1 + 1));
    const yBase = THREE.MathUtils.lerp(minY + 0.6, maxY - 0.6, hash(s * 5.7 + 2));
    const dirZ = s % 3 === 0 ? -1 : 1;
    const speedZ = (1.2 + hash(s * 7.3 + 3) * 0.9) * dirZ;

    schools.push({
      side,
      xBase,
      yBase,
      zPos: zCenter,
      speedZ,
      swayPhase: hash(s * 9.1 + 4) * Math.PI * 2,
      swaySpeed: 0.45 + hash(s * 11.3 + 5) * 0.35,
    });
  }

  const fishEntries = [];
  let instanceIdx = 0;

  for (let s = 0; s < schoolCount; s++) {
    const school = schools[s];
    for (let f = 0; f < fishPerSchool; f++) {
      const seed = s * 100 + f;
      swimPhases[instanceIdx] = hash(seed * 8.9 + 6) * Math.PI * 2;
      mesh.setColorAt(instanceIdx, palette[(s + f) % palette.length]);

      fishEntries.push({
        type: 'school',
        schoolIndex: s,
        offsetX: (hash(seed * 1.3 + 1) - 0.5) * 2.4,
        offsetY: (hash(seed * 2.7 + 2) - 0.5) * 1.6,
        offsetZ: (hash(seed * 4.1 + 3) - 0.5) * 5.0,
        scale: 0.95 + hash(seed * 5.9 + 4) * 0.65,
        wobblePhase: hash(seed * 7.3 + 5) * Math.PI * 2,
      });
      instanceIdx++;
    }
  }

  for (let k = 0; k < stragglerCount; k++) {
    const side = k % 2 === 0 ? -1 : 1;
    swimPhases[instanceIdx] = hash(k * 15.1 + 29) * Math.PI * 2;
    mesh.setColorAt(instanceIdx, palette[(k + 1) % palette.length]);

    fishEntries.push({
      type: 'straggler',
      side,
      centerX: THREE.MathUtils.lerp(minDepthX + 0.6, maxDepthX, hash(k * 3.7 + 20)),
      centerY: THREE.MathUtils.lerp(minY, maxY, hash(k * 4.9 + 21)),
      centerZ: THREE.MathUtils.lerp(zMin + 4, zMax - 4, hash(k * 6.1 + 22)),
      radiusX: 0.8 + hash(k * 7.3 + 23) * 1.3,
      radiusZ: 3.8 + hash(k * 8.9 + 24) * 5.5,
      speed: (0.35 + hash(k * 10.1 + 25) * 0.35) * (k % 2 === 0 ? 1 : -1),
      angle: hash(k * 11.7 + 26) * Math.PI * 2,
      bobAmp: 0.2 + hash(k * 12.3 + 27) * 0.28,
      scale: 0.9 + hash(k * 13.7 + 28) * 0.7,
    });
    instanceIdx++;
  }

  geometry.setAttribute('aSwimPhase', swimPhaseAttr);
  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }

  const dummyObj = new THREE.Object3D();

  return {
    mesh,
    update(deltaTime) {
      elapsedTime += deltaTime;
      uniforms.uTime.value = elapsedTime;

      for (let s = 0; s < schools.length; s++) {
        const school = schools[s];
        school.zPos += school.speedZ * deltaTime;
        if (school.zPos > zMax) {
          school.zPos -= zSpan;
        } else if (school.zPos < zMin) {
          school.zPos += zSpan;
        }
        school.swayPhase += school.swaySpeed * deltaTime;
      }

      for (let i = 0; i < fishEntries.length; i++) {
        const entry = fishEntries[i];
        let x;
        let y;
        let z;
        let vx;
        let vz;
        let pitch = 0;

        if (entry.type === 'school') {
          const school = schools[entry.schoolIndex];
          const localSwayX =
            Math.sin(elapsedTime * 1.15 + entry.wobblePhase) * 0.55 +
            Math.sin(school.swayPhase) * 0.65;
          const localBobY = Math.sin(elapsedTime * 1.45 + entry.wobblePhase) * 0.25;

          y = THREE.MathUtils.clamp(
            school.yBase + entry.offsetY + localBobY,
            minY,
            maxY
          );
          const minSafeDistX = 8.8 + y * 0.38;
          const distX = THREE.MathUtils.clamp(
            school.xBase + entry.offsetX + localSwayX,
            minSafeDistX,
            maxDepthX + 1.0
          );
          x = school.side * distX;

          z = school.zPos + entry.offsetZ;
          if (z > zMax) z -= zSpan;
          else if (z < zMin) z += zSpan;

          vx =
            school.side *
            (Math.cos(elapsedTime * 1.15 + entry.wobblePhase) * 0.55 * 1.15 +
              Math.cos(school.swayPhase) * 0.65 * school.swaySpeed);
          vz = school.speedZ;
          pitch = -Math.cos(elapsedTime * 1.45 + entry.wobblePhase) * 0.08;
        } else {
          entry.angle += entry.speed * deltaTime;
          const sinA = Math.sin(entry.angle);
          const cosA = Math.cos(entry.angle);

          y = THREE.MathUtils.clamp(
            entry.centerY + Math.sin(entry.angle * 2) * entry.bobAmp,
            minY,
            maxY
          );
          const minSafeDistX = 8.8 + y * 0.38;
          const distX = THREE.MathUtils.clamp(
            entry.centerX + sinA * entry.radiusX,
            minSafeDistX,
            maxDepthX + 1.2
          );
          x = entry.side * distX;
          z = entry.centerZ + cosA * entry.radiusZ;

          vx = entry.side * cosA * entry.radiusX * entry.speed;
          vz = -sinA * entry.radiusZ * entry.speed;
          pitch = -Math.cos(entry.angle * 2) * 0.09;
        }

        dummyObj.position.set(x, y, z);
        dummyObj.rotation.set(pitch, Math.atan2(vx, vz), 0);
        dummyObj.scale.setScalar(entry.scale);
        dummyObj.updateMatrix();
        mesh.setMatrixAt(i, dummyObj.matrix);
      }

      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
