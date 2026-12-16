import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SCENE_CONFIG } from '../config/sceneConfig.js';

/**
 * Creates OrbitControls allowing the user to orbit, zoom, and inspect the 3D scene smoothly.
 * @param {import('three').PerspectiveCamera} camera
 * @param {HTMLElement} domElement
 * @returns {OrbitControls}
 */
export function createControls(camera, domElement) {
  const controls = new OrbitControls(camera, domElement);
  const { target } = SCENE_CONFIG.camera;
  const {
    enableDamping,
    dampingFactor,
    minDistance,
    maxDistance,
    minPolarAngle,
    maxPolarAngle,
  } = SCENE_CONFIG.controls;

  controls.target.set(target.x, target.y, target.z);
  controls.enableDamping = enableDamping;
  controls.dampingFactor = dampingFactor;
  controls.minDistance = minDistance;
  controls.maxDistance = maxDistance;
  controls.minPolarAngle = minPolarAngle;
  controls.maxPolarAngle = maxPolarAngle;
  controls.update();

  return controls;
}
