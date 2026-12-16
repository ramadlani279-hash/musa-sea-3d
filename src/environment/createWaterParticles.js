import * as THREE from 'three';
import { SCENE_CONFIG } from '../config/sceneConfig.js';
import { createSoftParticleTexture } from './createSoftParticleTexture.js';

/**
 * Deterministic hash helper in [0, 1).
 * @param {number} seed
 * @returns {number}
 */
function hash(seed) {
  const x = Math.sin(seed * 91.7 + 157.3) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Creates lightweight atmospheric water mist particles drifting naturally
 * along the parted sea canyon and water crests.
 * @returns {{
 *   points: THREE.Points,
 *   setPartProgress: (progress: number) => void,
 *   update: (deltaTime: number) => void,
 *   dispose: () => void
 * }}
 */
export function createWaterParticles() {
  const { count, size, color, opacity } = SCENE_CONFIG.waterParticles;

  const positions = new Float32Array(count * 3);
  const basePositions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);

  const zMin = -42;
  const zMax = 32;
  const zSpan = zMax - zMin;

  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const xOffset = 4.0 + hash(i * 1.7 + 1) * 9.5;
    const bx = side * xOffset;
    const by = 2.0 + hash(i * 2.9 + 2) * 12.0;
    const bz = zMin + hash(i * 4.1 + 3) * zSpan;

    const i3 = i * 3;
    basePositions[i3] = bx;
    basePositions[i3 + 1] = by;
    basePositions[i3 + 2] = bz;

    positions[i3] = bx;
    positions[i3 + 1] = by;
    positions[i3 + 2] = bz;

    speeds[i] = 0.6 + hash(i * 5.3 + 4) * 1.2;
    phases[i] = hash(i * 7.1 + 5) * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  const positionAttr = new THREE.BufferAttribute(positions, 3);
  positionAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positionAttr);

  const texture = createSoftParticleTexture();
  const material = new THREE.PointsMaterial({
    color,
    map: texture,
    size,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'WaterMistParticles';
  points.frustumCulled = false;

  let elapsedTime = 0;

  return {
    points,
    setPartProgress(progress) {
      const t = Math.max(0, Math.min(1, (progress - 0.25) / 0.65));
      const smooth = t * t * (3 - 2 * t);
      material.opacity = THREE.MathUtils.lerp(0.14, opacity, smooth);
    },
    update(deltaTime) {
      elapsedTime += deltaTime;

      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const speed = speeds[i];
        const phase = phases[i];

        const swayX = Math.sin(elapsedTime * 0.7 * speed + phase) * 0.65;
        const floatY =
          ((elapsedTime * 0.5 * speed + phase) % 3.2) * 0.4 +
          Math.cos(elapsedTime * 0.9 + phase) * 0.3;

        let z = basePositions[i3 + 2] + ((elapsedTime * speed * 1.2) % zSpan);
        if (z > zMax) {
          z -= zSpan;
        }

        positions[i3] = basePositions[i3] + swayX;
        positions[i3 + 1] = basePositions[i3 + 1] + floatY;
        positions[i3 + 2] = z;
      }

      positionAttr.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
