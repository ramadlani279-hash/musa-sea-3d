import * as THREE from 'three';
import { SCENE_CONFIG } from '../config/sceneConfig.js';
import { getCorridorFloorY, smoothstep } from './createTerrain.js';

/**
 * Builds an indexed BufferGeometry for one side of the parted sea wall.
 * Stores both the parted wall geometry and the unified closed ocean geometry
 * so the GPU morphs seamlessly between closed and parted states.
 * @param {-1 | 1} side - -1 for left wall, +1 for right wall.
 * @returns {THREE.BufferGeometry}
 */
function createWaterWallGeometry(side) {
  const {
    length,
    zCenter,
    crossSegments,
    lengthSegments,
    corridorHalfWidth,
    crestOffset,
    outerWidth,
    wallHeight,
    outerSeaHeight,
    baseDepth,
    abyssColor,
    deepColor,
    midColor,
    crestColor,
  } = SCENE_CONFIG.sea;

  const cols = crossSegments + 1;
  const rows = lengthSegments + 1;
  const vertexCount = cols * rows;

  const positions = new Float32Array(vertexCount * 3);
  const closedPositions = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const closedColors = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const waveWeights = new Float32Array(vertexCount);
  const crestFactors = new Float32Array(vertexCount);
  const crossRatios = new Float32Array(vertexCount);

  const cAbyss = new THREE.Color(abyssColor);
  const cDeep = new THREE.Color(deepColor);
  const cMid = new THREE.Color(midColor);
  const cCrest = new THREE.Color(crestColor);
  const tempColor = new THREE.Color();

  const crestSplit = 0.36;
  const crestDist = corridorHalfWidth + crestOffset;

  for (let j = 0; j < rows; j++) {
    const v = j / lengthSegments;
    const z = (v - 0.5) * length + zCenter;

    const floorY = getCorridorFloorY(z);
    // Taper towering wall crest down smoothly as the crossing reaches the Near & Far beaches
    const endTaper = smoothstep(-52, -36, z) * (1 - smoothstep(26, 42, z));

    for (let i = 0; i < cols; i++) {
      const s = i / crossSegments;
      const idx = j * cols + i;

      let distOpen;
      let distClosed;
      if (s <= crestSplit) {
        const u = s / crestSplit;
        distOpen = corridorHalfWidth + crestOffset * Math.pow(u, 1.45);
        distClosed = crestDist * u;
      } else {
        const u = (s - crestSplit) / (1 - crestSplit);
        const reach = outerWidth - crestOffset;
        distOpen = crestDist + reach * (0.12 * u + 0.88 * Math.pow(u, 1.7));
        distClosed = distOpen;
      }

      const wallFactor = smoothstep(0.05, crestSplit, s);
      const crestPeak = Math.exp(-Math.pow((s - crestSplit) / 0.11, 2));
      const toeY = Math.min(floorY + baseDepth, outerSeaHeight - 0.15);
      const basePlateau = THREE.MathUtils.lerp(
        toeY,
        outerSeaHeight,
        smoothstep(0.0, 0.38, s)
      );

      const wallInwardWave =
        (Math.sin(z * 0.09 + side * 1.1) * 0.55 +
          Math.sin(z * 0.22 - side * 0.6) * 0.24) *
        wallFactor *
        (1 - smoothstep(0.45, 0.85, s)) *
        endTaper;

      const crestSurge =
        (wallHeight - outerSeaHeight) *
        crestPeak *
        endTaper *
        (1 + 0.15 * Math.sin(z * 0.08 + side * 0.9) + 0.08 * Math.cos(z * 0.19));

      const outerSwell =
        (Math.sin(z * 0.09 + distOpen * 0.07) * 0.3 +
          Math.cos(z * 0.15 - distOpen * 0.05) * 0.18) *
        smoothstep(0.25, 0.7, s);

      const xOpen = side * (distOpen + wallInwardWave);
      const yOpen = basePlateau + crestSurge + outerSwell;

      positions[idx * 3] = xOpen;
      positions[idx * 3 + 1] = yOpen;
      positions[idx * 3 + 2] = z;

      // Closed unified ocean state meeting seamlessly at x = 0
      const closedSwell =
        Math.sin(z * 0.09 + distClosed * 0.07) * 0.26 +
        Math.cos(z * 0.15 - distClosed * 0.05) * 0.14;
      closedPositions[idx * 3] = side * distClosed;
      closedPositions[idx * 3 + 1] = outerSeaHeight + closedSwell;
      closedPositions[idx * 3 + 2] = z;

      uvs[idx * 2] = s;
      uvs[idx * 2 + 1] = v * 10;

      waveWeights[idx] = smoothstep(0.02, 0.24, s) * (0.35 + 0.65 * endTaper);
      crossRatios[idx] = s;

      const crestBlend =
        smoothstep(outerSeaHeight + 0.3, wallHeight + 0.4, yOpen) * endTaper;
      crestFactors[idx] = crestBlend;

      // Depth color gradient from deep abyssal base to luminous aqua crests
      const deepMix = smoothstep(0.2, 4.2, yOpen);
      const midMix = smoothstep(3.5, outerSeaHeight * 0.95, yOpen);
      const outerDepthTint = smoothstep(0.42, 0.95, s) * 0.3;

      tempColor
        .copy(cAbyss)
        .lerp(cDeep, deepMix)
        .lerp(cMid, midMix)
        .lerp(cCrest, crestBlend * 0.9)
        .lerp(cDeep, outerDepthTint);

      colors[idx * 3] = tempColor.r;
      colors[idx * 3 + 1] = tempColor.g;
      colors[idx * 3 + 2] = tempColor.b;

      const swellHighlight = smoothstep(-0.28, 0.32, closedSwell) * 0.28;
      tempColor.copy(cDeep).lerp(cMid, 0.65 + swellHighlight);
      closedColors[idx * 3] = tempColor.r;
      closedColors[idx * 3 + 1] = tempColor.g;
      closedColors[idx * 3 + 2] = tempColor.b;
    }
  }

  const indices = new Uint32Array(crossSegments * lengthSegments * 6);
  let ptr = 0;

  for (let j = 0; j < lengthSegments; j++) {
    for (let i = 0; i < crossSegments; i++) {
      const a = j * cols + i;
      const b = j * cols + (i + 1);
      const c = (j + 1) * cols + (i + 1);
      const d = (j + 1) * cols + i;

      if (side === -1) {
        indices[ptr++] = a;
        indices[ptr++] = b;
        indices[ptr++] = d;

        indices[ptr++] = b;
        indices[ptr++] = c;
        indices[ptr++] = d;
      } else {
        indices[ptr++] = a;
        indices[ptr++] = d;
        indices[ptr++] = b;

        indices[ptr++] = b;
        indices[ptr++] = d;
        indices[ptr++] = c;
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute(
    'aClosedPosition',
    new THREE.BufferAttribute(closedPositions, 3)
  );
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aClosedColor', new THREE.BufferAttribute(closedColors, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('aWaveWeight', new THREE.BufferAttribute(waveWeights, 1));
  geometry.setAttribute('aCrestFactor', new THREE.BufferAttribute(crestFactors, 1));
  geometry.setAttribute('aCrossRatio', new THREE.BufferAttribute(crossRatios, 1));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  return geometry;
}

/**
 * Creates a translucent turquoise water material supporting GPU parting morph,
 * storm wave agitation, continuous surface waves, and Fresnel depth glow.
 * @param {{ uTime: { value: number }, uPartProgress: { value: number }, uStorm: { value: number } }} uniforms
 * @returns {THREE.MeshStandardMaterial}
 */
function createWaterMaterial(uniforms) {
  const { roughness, metalness } = SCENE_CONFIG.sea;
  const { closedOpacity } = SCENE_CONFIG.parting;

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: closedOpacity,
    roughness,
    metalness,
    side: THREE.FrontSide,
  });

  material.customProgramCacheKey = () => 'musa-parted-water-cinema-v4';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uPartProgress = uniforms.uPartProgress;
    shader.uniforms.uStorm = uniforms.uStorm;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uPartProgress;
        uniform float uStorm;
        attribute vec3 aClosedPosition;
        attribute vec3 aClosedColor;
        attribute float aWaveWeight;
        attribute float aCrestFactor;
        attribute float aCrossRatio;
        varying float vWaterCrest;
        varying float vWaveMotion;
        varying float vPartFactor;
        varying float vStormFactor;

        float calcWaterWave(vec3 p, float t, float storm) {
          float amp = 1.0 + storm * 1.45;
          float spd = 1.0 + storm * 0.45;
          float w1 = sin(p.z * 0.22 - t * 1.4 * spd + p.x * 0.14) * 0.24;
          float w2 = cos(p.z * 0.44 + t * 1.15 * spd - p.x * 0.24) * 0.12;
          float w3 = sin((p.x + p.z) * 0.32 + t * 1.8 * spd) * 0.08;
          float w4 = cos(p.z * 0.12 - t * 0.75 * spd + p.y * 0.25) * 0.1;
          float w5 = sin(p.y * 0.65 - t * 1.55 * spd + p.z * 0.16) * 0.08;
          return (w1 + w2 + w3 + w4 + w5) * amp;
        }

        vec3 calcMorphedPosition(vec3 closedPos, vec3 openPos, float crossRatio, float progress, float storm) {
          float splitProgress = smoothstep(0.0, 0.92, progress);
          float dropProgress = pow(smoothstep(0.0, 0.85, progress), 0.78);
          float crestSurgeLift =
            (sin(progress * 3.14159265) * 1.15 + storm * 0.85) *
            exp(-pow((crossRatio - 0.36) / 0.16, 2.0));

          float horizontalT = mix(splitProgress, progress, smoothstep(0.15, 0.5, crossRatio));
          float verticalT = mix(dropProgress, progress, smoothstep(0.05, 0.36, crossRatio));

          return vec3(
            mix(closedPos.x, openPos.x, horizontalT),
            mix(closedPos.y, openPos.y, verticalT) + crestSurgeLift,
            mix(closedPos.z, openPos.z, progress)
          );
        }`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec3 morphedPosForNormal = calcMorphedPosition(aClosedPosition, position, aCrossRatio, uPartProgress, uStorm);
        objectNormal = normalize(mix(vec3(0.0, 1.0, 0.0), objectNormal, uPartProgress));
        float effectiveWaveWeight = mix(0.75, aWaveWeight, uPartProgress);
        float waveEps = 0.25;
        float baseWave = calcWaterWave(morphedPosForNormal, uTime, uStorm);
        float waveDx = calcWaterWave(morphedPosForNormal + vec3(waveEps, 0.0, 0.0), uTime, uStorm) - baseWave;
        float waveDz = calcWaterWave(morphedPosForNormal + vec3(0.0, 0.0, waveEps), uTime, uStorm) - baseWave;
        vec3 wavePerturb = vec3(-waveDx / waveEps, 0.0, -waveDz / waveEps) * effectiveWaveWeight * 0.65;
        objectNormal = normalize(objectNormal + wavePerturb);`
      )
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        #ifdef USE_COLOR
          vColor.rgb = mix(aClosedColor, vColor.rgb, uPartProgress);
        #endif`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed = morphedPosForNormal;
        float waveDisp = calcWaterWave(transformed, uTime, uStorm) * effectiveWaveWeight;
        transformed += objectNormal * (waveDisp * 0.65);
        transformed.y += waveDisp * 0.55;
        vWaterCrest = aCrestFactor * uPartProgress;
        vWaveMotion = waveDisp;
        vPartFactor = uPartProgress;
        vStormFactor = uStorm;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vWaterCrest;
        varying float vWaveMotion;
        varying float vPartFactor;
        varying float vStormFactor;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 waterViewDir = normalize(vViewPosition);
        float fresnelRim = pow(1.0 - max(dot(normal, waterViewDir), 0.0), 3.0);
        totalEmissiveRadiance += vec3(0.06, 0.38, 0.44) * fresnelRim * mix(0.28, 0.5, vPartFactor);
        float foamGlow = vWaterCrest * (0.14 + max(vWaveMotion, 0.0) * 0.3) + vStormFactor * max(vWaveMotion, 0.0) * 0.45;
        totalEmissiveRadiance += vec3(0.22, 0.62, 0.64) * foamGlow;`
      );
  };

  return material;
}

/**
 * Creates the parted sea consisting of two giant wavy water walls flanking the central sand path.
 * @returns {{
 *   group: THREE.Group,
 *   leftWall: THREE.Mesh,
 *   rightWall: THREE.Mesh,
 *   geometries: THREE.BufferGeometry[],
 *   material: THREE.MeshStandardMaterial,
 *   setPartProgress: (progress: number) => void,
 *   setStormIntensity: (storm: number) => void,
 *   update: (deltaTime: number) => void,
 *   dispose: () => void
 * }}
 */
export function createSea() {
  const group = new THREE.Group();
  group.name = 'PartedSea';

  const { closedOpacity, openOpacity } = SCENE_CONFIG.parting;

  const uniforms = {
    uTime: { value: 0 },
    uPartProgress: { value: 0 },
    uStorm: { value: 0 },
  };
  let elapsedTime = 0;

  const material = createWaterMaterial(uniforms);
  const leftGeometry = createWaterWallGeometry(-1);
  const rightGeometry = createWaterWallGeometry(1);

  const leftWall = new THREE.Mesh(leftGeometry, material);
  leftWall.name = 'LeftWaterWall';
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;

  const rightWall = new THREE.Mesh(rightGeometry, material);
  rightWall.name = 'RightWaterWall';
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;

  group.add(leftWall, rightWall);

  return {
    group,
    leftWall,
    rightWall,
    geometries: [leftGeometry, rightGeometry],
    material,
    setPartProgress(progress) {
      const clamped = Math.max(0, Math.min(1, progress));
      uniforms.uPartProgress.value = clamped;
      const opacityT = smoothstep(0.05, 0.85, clamped);
      material.opacity = THREE.MathUtils.lerp(closedOpacity, openOpacity, opacityT);
    },
    setStormIntensity(storm) {
      uniforms.uStorm.value = Math.max(0, Math.min(1, storm));
    },
    update(deltaTime) {
      elapsedTime += deltaTime;
      uniforms.uTime.value = elapsedTime;
    },
    dispose() {
      leftGeometry.dispose();
      rightGeometry.dispose();
      material.dispose();
    },
  };
}
