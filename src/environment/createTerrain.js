import * as THREE from 'three';
import { SCENE_CONFIG } from '../config/sceneConfig.js';

/**
 * Smooth hermite interpolation between 0 and 1.
 * @param {number} edge0
 * @param {number} edge1
 * @param {number} x
 * @returns {number}
 */
export function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic hash helper in [0, 1).
 * @param {number} seed
 * @returns {number}
 */
function hash(seed) {
  const x = Math.sin(seed * 78.233 + 19.19) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Computes the continuous floor elevation along the central crossing corridor (x near 0).
 * Connects the elevated Near Shore (z >= 42) and Far Shore (z <= -52) down to the dry seabed (y = 0.28).
 * @param {number} z
 * @returns {number}
 */
export function getCorridorFloorY(z) {
  const { topHeight } = SCENE_CONFIG.sandPath;
  const { shoreHeight, nearShoreZStart, nearRampStart, farShoreZStart, farRampStart } =
    SCENE_CONFIG.terrain;

  if (z >= nearShoreZStart) {
    return shoreHeight;
  }
  if (z > nearRampStart) {
    const t = smoothstep(nearRampStart, nearShoreZStart, z);
    return THREE.MathUtils.lerp(topHeight, shoreHeight, t);
  }
  if (z >= farRampStart) {
    return topHeight;
  }
  if (z > farShoreZStart) {
    const t = smoothstep(farRampStart, farShoreZStart, z);
    return THREE.MathUtils.lerp(topHeight, shoreHeight, t);
  }
  return shoreHeight;
}

/**
 * Computes exact terrain height at any (x, z) across the Near Shore and Far Shore deserts.
 * @param {number} x
 * @param {number} z
 * @returns {number}
 */
export function getTerrainHeight(x, z) {
  const baseY = getCorridorFloorY(z);
  const { nearShoreZStart, farShoreZStart } = SCENE_CONFIG.terrain;

  const isNearShore = z >= nearShoreZStart;
  const isFarShore = z <= farShoreZStart;

  if (!isNearShore && !isFarShore) {
    return baseY;
  }

  // Keep central marching corridor flat and smooth for characters and chariots
  const flankMask = smoothstep(8.5, 28.0, Math.abs(x));
  const depthFromWater = isNearShore
    ? smoothstep(nearShoreZStart, nearShoreZStart + 28, z)
    : smoothstep(farShoreZStart, farShoreZStart - 28, z);

  const duneWaves =
    Math.sin(x * 0.075 + z * 0.05) * 1.9 +
    Math.cos(x * 0.14 - z * 0.08) * 0.95 +
    Math.sin(z * 0.04) * 0.7;

  const distantRise = depthFromWater * (1.2 + flankMask * 4.2);
  const edgeCliffs = smoothstep(26.0, 95.0, Math.abs(x)) * 6.5;

  return baseY + Math.max(0, duneWaves * (0.25 + flankMask * 0.75) + distantRise + edgeCliffs);
}

/**
 * Builds one shore terrain mesh (either Near Shore desert or Far Shore desert)
 * including its coastal slope meeting the seabed path.
 * @param {number} zStart
 * @param {number} zEnd
 * @returns {THREE.BufferGeometry}
 */
function buildShoreGeometry(zStart, zEnd) {
  const width = 280;
  const length = Math.abs(zEnd - zStart);
  const zMid = (zStart + zEnd) * 0.5;

  const geometry = new THREE.PlaneGeometry(width, length, 84, 52);
  geometry.rotateX(-Math.PI / 2);

  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);

  const wetSand = new THREE.Color(0xb28f58);
  const goldenSand = new THREE.Color(0xdcb878);
  const ridgeRock = new THREE.Color(0xa67c4e);
  const temp = new THREE.Color();

  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i) + zMid;
    const y = getTerrainHeight(x, z);

    positions.setY(i, y);
    positions.setZ(i, z);

    const dryMix = smoothstep(6.0, 10.2, y);
    const cliffMix = smoothstep(12.5, 20.0, y);

    temp.copy(wetSand).lerp(goldenSand, dryMix).lerp(ridgeRock, cliffMix);
    colors[i * 3] = temp.r;
    colors[i * 3 + 1] = temp.g;
    colors[i * 3 + 2] = temp.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  return geometry;
}

/**
 * Creates the desert coastal environments on both sides of the sea, plus instanced
 * boulders and sparse coastal shrubs for scale and realism.
 * @returns {{
 *   group: THREE.Group,
 *   dispose: () => void
 * }}
 */
export function createTerrain() {
  const { nearRampStart, farRampStart, nearShoreZStart, farShoreZStart, rockCount, shrubCount } =
    SCENE_CONFIG.terrain;

  const group = new THREE.Group();
  group.name = 'CoastalDesertTerrain';

  const terrainMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });

  // Near shore spans z = +30..+155, Far shore spans z = -155..-40
  const nearGeometry = buildShoreGeometry(nearRampStart, 155);
  const farGeometry = buildShoreGeometry(-155, farRampStart);

  const nearMesh = new THREE.Mesh(nearGeometry, terrainMaterial);
  nearMesh.name = 'NearDesertShore';
  nearMesh.receiveShadow = true;
  nearMesh.castShadow = true;

  const farMesh = new THREE.Mesh(farGeometry, terrainMaterial);
  farMesh.name = 'FarDesertShore';
  farMesh.receiveShadow = true;
  farMesh.castShadow = true;

  group.add(nearMesh, farMesh);

  // Instanced coastal desert rocks
  const rockGeometry = new THREE.DodecahedronGeometry(0.9, 0);
  const rockMaterial = new THREE.MeshStandardMaterial({
    color: 0x8f6b47,
    roughness: 0.92,
    metalness: 0.04,
  });
  const rocksMesh = new THREE.InstancedMesh(rockGeometry, rockMaterial, rockCount);
  rocksMesh.name = 'DesertRocks';
  rocksMesh.castShadow = true;
  rocksMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < rockCount; i++) {
    const isNear = i % 2 === 0;
    const side = hash(i * 1.7 + 1) > 0.5 ? 1 : -1;
    const x = side * (11.5 + hash(i * 2.9 + 2) * 78.0);
    const z = isNear
      ? nearShoreZStart + 2 + hash(i * 4.3 + 3) * 95.0
      : farShoreZStart - 2 - hash(i * 4.3 + 3) * 95.0;
    const y = getTerrainHeight(x, z);

    const sx = 0.55 + hash(i * 5.7 + 4) * 2.2;
    const sy = 0.4 + hash(i * 7.1 + 5) * 1.4;
    const sz = 0.55 + hash(i * 8.3 + 6) * 2.1;

    dummy.position.set(x, y + sy * 0.28, z);
    dummy.rotation.set(
      hash(i * 9.7) * 0.5,
      hash(i * 11.3) * Math.PI * 2,
      hash(i * 12.9) * 0.5
    );
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocksMesh.setMatrixAt(i, dummy.matrix);
  }
  rocksMesh.instanceMatrix.needsUpdate = true;
  group.add(rocksMesh);

  // Instanced sparse desert shrubs
  const shrubGeometry = new THREE.IcosahedronGeometry(0.45, 0);
  const shrubMaterial = new THREE.MeshStandardMaterial({
    color: 0x5c6f3e,
    roughness: 0.9,
    metalness: 0.02,
  });
  const shrubsMesh = new THREE.InstancedMesh(shrubGeometry, shrubMaterial, shrubCount);
  shrubsMesh.name = 'DesertShrubs';
  shrubsMesh.castShadow = true;

  for (let i = 0; i < shrubCount; i++) {
    const isNear = i % 2 === 0;
    const side = hash(i * 3.3 + 10) > 0.5 ? 1 : -1;
    const x = side * (10.5 + hash(i * 5.1 + 11) * 58.0);
    const z = isNear
      ? nearShoreZStart + 3 + hash(i * 6.7 + 12) * 80.0
      : farShoreZStart - 3 - hash(i * 6.7 + 12) * 80.0;
    const y = getTerrainHeight(x, z);
    const s = 0.65 + hash(i * 8.9 + 13) * 1.1;

    dummy.position.set(x, y + 0.22 * s, z);
    dummy.rotation.set(0, hash(i * 10.7) * Math.PI * 2, 0);
    dummy.scale.set(s * 1.15, s * 0.78, s * 1.15);
    dummy.updateMatrix();
    shrubsMesh.setMatrixAt(i, dummy.matrix);
  }
  shrubsMesh.instanceMatrix.needsUpdate = true;
  group.add(shrubsMesh);

  return {
    group,
    dispose() {
      nearGeometry.dispose();
      farGeometry.dispose();
      terrainMaterial.dispose();
      rockGeometry.dispose();
      rockMaterial.dispose();
      shrubGeometry.dispose();
      shrubMaterial.dispose();
    },
  };
}
