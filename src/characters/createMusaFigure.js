import * as THREE from 'three';
import { getTerrainHeight, smoothstep } from '../environment/createTerrain.js';

/**
 * Creates a dignified, symbolic representation of Prophet Musa AS seen strictly
 * from behind / silhouette without any facial features, holding a wooden staff.
 * @returns {{
 *   group: THREE.Group,
 *   updateAtTime: (storyTime: number, deltaTime: number) => void,
 *   dispose: () => void
 * }}
 */
export function createMusaFigure() {
  const group = new THREE.Group();
  group.name = 'MusaFigure';

  const outerRobeMat = new THREE.MeshStandardMaterial({
    color: 0x1b2b44,
    roughness: 0.85,
    metalness: 0.05,
  });

  const innerTunicMat = new THREE.MeshStandardMaterial({
    color: 0xbda174,
    roughness: 0.88,
    metalness: 0.04,
  });

  const headWrapMat = new THREE.MeshStandardMaterial({
    color: 0xd9c5a0,
    roughness: 0.84,
    metalness: 0.03,
  });

  const staffMat = new THREE.MeshStandardMaterial({
    color: 0x6e4724,
    emissive: 0x8a5b1e,
    emissiveIntensity: 0.08,
    roughness: 0.72,
    metalness: 0.08,
  });

  // Lower flowing robe / legs
  const skirtGeo = new THREE.CylinderGeometry(0.18, 0.34, 0.88, 12);
  const skirtMesh = new THREE.Mesh(skirtGeo, outerRobeMat);
  skirtMesh.position.y = 0.44;
  skirtMesh.castShadow = true;
  skirtMesh.receiveShadow = true;

  // Torso
  const torsoGeo = new THREE.CylinderGeometry(0.22, 0.2, 0.64, 12);
  const torsoMesh = new THREE.Mesh(torsoGeo, innerTunicMat);
  torsoMesh.position.y = 1.16;
  torsoMesh.castShadow = true;

  // Flowing cloak draped over back (+Z) & shoulders
  const cloakGeo = new THREE.CylinderGeometry(
    0.25,
    0.4,
    1.32,
    12,
    1,
    true,
    -Math.PI * 0.38,
    Math.PI * 0.76
  );
  const cloakMesh = new THREE.Mesh(cloakGeo, outerRobeMat);
  cloakMesh.position.set(0, 0.82, 0.03);
  cloakMesh.castShadow = true;

  // Draped headwrap / hood (strictly faceless smooth silhouette)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.62, 0);

  const headGeo = new THREE.SphereGeometry(0.16, 12, 10);
  const headMesh = new THREE.Mesh(headGeo, headWrapMat);
  headMesh.castShadow = true;

  const shawlGeo = new THREE.ConeGeometry(0.22, 0.34, 10);
  const shawlMesh = new THREE.Mesh(shawlGeo, headWrapMat);
  shawlMesh.position.set(0, -0.06, 0.06);
  shawlMesh.rotation.x = 0.25;
  headGroup.add(headMesh, shawlMesh);

  // Left arm
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.26, 1.4, 0);
  const armGeo = new THREE.CylinderGeometry(0.055, 0.048, 0.56, 8);
  const leftArmMesh = new THREE.Mesh(armGeo, outerRobeMat);
  leftArmMesh.position.y = -0.26;
  leftArmMesh.castShadow = true;
  leftArmPivot.add(leftArmMesh);

  // Right arm holding the wooden staff
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.26, 1.4, 0);
  const rightArmMesh = new THREE.Mesh(armGeo, outerRobeMat);
  rightArmMesh.position.y = -0.26;
  rightArmMesh.castShadow = true;
  rightArmPivot.add(rightArmMesh);

  const staffPivot = new THREE.Group();
  staffPivot.position.set(0.04, -0.46, -0.08);
  const staffGeo = new THREE.CylinderGeometry(0.032, 0.024, 2.15, 8);
  const staffMesh = new THREE.Mesh(staffGeo, staffMat);
  staffMesh.position.y = 0.45;
  staffMesh.castShadow = true;

  const staffCrookGeo = new THREE.TorusGeometry(0.085, 0.026, 6, 12, Math.PI * 1.15);
  const staffCrook = new THREE.Mesh(staffCrookGeo, staffMat);
  staffCrook.position.set(0, 1.52, -0.06);
  staffCrook.rotation.y = Math.PI * 0.5;
  staffPivot.add(staffMesh, staffCrook);
  rightArmPivot.add(staffPivot);

  // Subtle warm atmospheric accent light on the staff during Scene 02
  const staffGlowLight = new THREE.PointLight(0xffdca0, 0, 14, 1.8);
  staffGlowLight.position.set(0.3, 2.2, -0.6);

  group.add(
    skirtMesh,
    torsoMesh,
    cloakMesh,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    staffGlowLight
  );

  let walkPhase = 0;

  return {
    group,
    updateAtTime(storyTime, deltaTime) {
      let z = 48.0;
      let x = 0.0;
      let isWalking = false;
      let armRaise = 0;
      let glow = 0;

      if (storyTime < 10.5) {
        // Scene 01: Moves forward toward the shoreline at z = 45.2
        const t = smoothstep(0.0, 9.5, storyTime);
        z = THREE.MathUtils.lerp(49.5, 45.2, t);
        isWalking = storyTime < 9.5;
      } else if (storyTime < 19.0) {
        // Scene 02: Stands at shoreline (z = 45.2), raises staff, then strikes downward
        z = 45.2;
        const raiseT = smoothstep(11.4, 13.8, storyTime);
        const strikeT = smoothstep(15.0, 15.85, storyTime);
        const settleT = smoothstep(16.4, 18.2, storyTime);

        armRaise = raiseT * (1 - strikeT * 0.85) * (1 - settleT * 0.35);
        glow = smoothstep(12.0, 15.5, storyTime) * (1 - smoothstep(16.8, 19.0, storyTime));
      } else if (storyTime < 28.8) {
        // Scene 03: Stands firmly as sea parts
        z = 45.2;
        armRaise = 0.18 * (1 - smoothstep(19.0, 22.0, storyTime));
      } else if (storyTime < 43.2) {
        // Scene 04: Leads Bani Israil across the dry seabed to the Far Shore
        const crossT = smoothstep(28.8, 42.8, storyTime);
        z = THREE.MathUtils.lerp(45.2, -62.5, crossT);
        isWalking = storyTime < 42.8;
      } else {
        // Scene 05–07: Safely on the Far Shore
        z = -62.5;
      }

      if (isWalking) {
        walkPhase += deltaTime * 5.2;
      }

      const stride = isWalking ? Math.sin(walkPhase) : 0;
      const bob = isWalking ? Math.abs(Math.cos(walkPhase)) * 0.045 : 0;
      const y = getTerrainHeight(x, z) + bob;

      group.position.set(x, y, z);
      // Faces -Z toward the sea and Far Shore (strictly rear-facing silhouette)
      group.rotation.y = 0;

      leftArmPivot.rotation.x = isWalking ? stride * 0.32 : 0;
      rightArmPivot.rotation.x = isWalking
        ? -stride * 0.25 + 0.12
        : armRaise * 1.45;
      staffPivot.rotation.x = isWalking ? 0.1 : armRaise * 0.42;

      cloakMesh.rotation.x = isWalking ? 0.08 + Math.sin(walkPhase * 2) * 0.04 : 0.03;
      staffMat.emissiveIntensity = 0.08 + glow * 0.65;
      staffGlowLight.intensity = glow * 2.4;
    },
    dispose() {
      skirtGeo.dispose();
      torsoGeo.dispose();
      cloakGeo.dispose();
      headGeo.dispose();
      shawlGeo.dispose();
      armGeo.dispose();
      staffGeo.dispose();
      staffCrookGeo.dispose();
      outerRobeMat.dispose();
      innerTunicMat.dispose();
      headWrapMat.dispose();
      staffMat.dispose();
    },
  };
}
