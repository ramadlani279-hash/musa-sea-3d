import * as THREE from 'three';
import { SCENE_CONFIG } from '../config/sceneConfig.js';
import { getCorridorFloorY, smoothstep } from './createTerrain.js';

/**
 * Creates the dry seabed sand path between the parted sea walls,
 * rising smoothly at both ends to connect with the Near Shore and Far Shore ramps.
 * @returns {{ mesh: THREE.Mesh, geometry: THREE.PlaneGeometry, material: THREE.MeshStandardMaterial }}
 */
export function createSandPath() {
  const {
    width,
    length,
    zCenter,
    widthSegments,
    lengthSegments,
    baseDepth,
    flatRatio,
    dryColor,
    wetColor,
  } = SCENE_CONFIG.sandPath;

  const geometry = new THREE.PlaneGeometry(
    width,
    length,
    widthSegments,
    lengthSegments
  );
  geometry.rotateX(-Math.PI / 2);

  const positions = geometry.attributes.position;
  const vertexCount = positions.count;
  const colors = new Float32Array(vertexCount * 3);

  const dry = new THREE.Color(dryColor);
  const wet = new THREE.Color(wetColor);
  const tempColor = new THREE.Color();
  const halfWidth = width / 2;

  for (let i = 0; i < vertexCount; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i) + zCenter;
    positions.setZ(i, z);

    const floorY = getCorridorFloorY(z);
    const normalizedX = Math.min(1, Math.abs(x) / halfWidth);
    const bankFactor = 1 - smoothstep(flatRatio, 1, normalizedX);
    const gentleRipple =
      (Math.sin(z * 0.22 + x * 0.4) * 0.025 + Math.cos(z * 0.09) * 0.015) *
      bankFactor;

    const y = THREE.MathUtils.lerp(baseDepth, floorY, bankFactor) + gentleRipple;
    positions.setY(i, y);

    const dryness = smoothstep(-0.04, 0.16, y - floorY + 0.18);
    tempColor.copy(wet).lerp(dry, dryness);
    colors[i * 3] = tempColor.r;
    colors[i * 3 + 1] = tempColor.g;
    colors[i * 3 + 2] = tempColor.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'SandPath';
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return { mesh, geometry, material };
}
