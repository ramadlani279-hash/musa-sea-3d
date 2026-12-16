import * as THREE from 'three';

/**
 * Generates a soft radial gradient sprite texture for lightweight water spray and mist particles.
 * @returns {THREE.CanvasTexture}
 */
export function createSoftParticleTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext('2d');
  const center = size / 2;
  const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);

  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.35, 'rgba(235, 252, 255, 0.72)');
  gradient.addColorStop(0.75, 'rgba(180, 240, 248, 0.2)');
  gradient.addColorStop(1, 'rgba(180, 240, 248, 0)');

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
