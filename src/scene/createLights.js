import * as THREE from 'three';
import { SCENE_CONFIG } from '../config/sceneConfig.js';

/**
 * Creates atmospheric cinematic lighting (ambient, hemisphere, warm key sunlight, and cyan rim light).
 * @returns {{
 *   group: THREE.Group,
 *   ambientLight: THREE.AmbientLight,
 *   hemisphereLight: THREE.HemisphereLight,
 *   directionalLight: THREE.DirectionalLight,
 *   rimLight: THREE.DirectionalLight,
 *   setMood: (mood: { sunIntensity?: number, rimIntensity?: number }) => void
 * }}
 */
export function createLights() {
  const group = new THREE.Group();
  group.name = 'SceneLights';

  const { ambient, hemisphere, directional, rim } = SCENE_CONFIG.lights;

  const ambientLight = new THREE.AmbientLight(ambient.color, ambient.intensity);

  const hemisphereLight = new THREE.HemisphereLight(
    hemisphere.skyColor,
    hemisphere.groundColor,
    hemisphere.intensity
  );

  const directionalLight = new THREE.DirectionalLight(
    directional.color,
    directional.intensity
  );
  directionalLight.position.set(
    directional.position.x,
    directional.position.y,
    directional.position.z
  );
  directionalLight.castShadow = true;
  directionalLight.shadow.mapSize.width = directional.shadowMapSize;
  directionalLight.shadow.mapSize.height = directional.shadowMapSize;

  const bounds = directional.shadowBounds;
  directionalLight.shadow.camera.near = 1;
  directionalLight.shadow.camera.far = 220;
  directionalLight.shadow.camera.left = -bounds;
  directionalLight.shadow.camera.right = bounds;
  directionalLight.shadow.camera.top = bounds;
  directionalLight.shadow.camera.bottom = -bounds;
  directionalLight.shadow.bias = -0.0005;

  const rimLight = new THREE.DirectionalLight(rim.color, rim.intensity);
  rimLight.position.set(rim.position.x, rim.position.y, rim.position.z);

  group.add(ambientLight, hemisphereLight, directionalLight, rimLight);

  return {
    group,
    ambientLight,
    hemisphereLight,
    directionalLight,
    rimLight,
    setMood({ sunBoost = 1.0, rimBoost = 1.0 } = {}) {
      directionalLight.intensity = directional.intensity * sunBoost;
      rimLight.intensity = rim.intensity * rimBoost;
    },
  };
}
