import * as THREE from 'three';
import { SCENE_CONFIG } from '../config/sceneConfig.js';

/**
 * Creates a PerspectiveCamera with a cinematic angle overlooking the sea and central sand path.
 * @param {number} width - Viewport width in pixels.
 * @param {number} height - Viewport height in pixels.
 * @returns {THREE.PerspectiveCamera}
 */
export function createCamera(width, height) {
  const { fov, near, far, position, target } = SCENE_CONFIG.camera;
  const aspect = width / Math.max(height, 1);

  const camera = new THREE.PerspectiveCamera(fov, aspect, near, far);
  camera.position.set(position.x, position.y, position.z);
  camera.lookAt(target.x, target.y, target.z);

  return camera;
}
