import * as THREE from 'three';
import { SCENE_CONFIG } from '../config/sceneConfig.js';

/**
 * Creates the main Three.js scene with deep navy background and atmospheric depth fog.
 * @returns {THREE.Scene}
 */
export function createScene() {
  const scene = new THREE.Scene();
  const skyColor = new THREE.Color(SCENE_CONFIG.sky.color);

  scene.background = skyColor;
  scene.fog = new THREE.FogExp2(SCENE_CONFIG.sky.color, SCENE_CONFIG.sky.fogDensity);

  return scene;
}
