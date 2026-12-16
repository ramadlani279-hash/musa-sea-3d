import * as THREE from 'three';
import { SCENE_CONFIG } from '../config/sceneConfig.js';
import { createSoftParticleTexture } from './createSoftParticleTexture.js';
import { getCorridorFloorY } from './createTerrain.js';

/**
 * Deterministic pseudo-random helper in [0, 1).
 * @param {number} seed
 * @returns {number}
 */
function hash(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Creates a shoreline foam & flowing ripple ribbon along one side of the parted water wall.
 * @param {-1 | 1} side
 * @param {THREE.ShaderMaterial} material
 * @returns {{ mesh: THREE.Mesh, geometry: THREE.PlaneGeometry }}
 */
function createShoreFoamRibbon(side, material) {
  const { corridorHalfWidth } = SCENE_CONFIG.sea;
  const { foamLength, foamZCenter } = SCENE_CONFIG.waterSplashes;

  const ribbonWidth = 1.8;
  const geometry = new THREE.PlaneGeometry(ribbonWidth, foamLength, 8, 84);
  geometry.rotateX(-Math.PI / 2);

  const positions = geometry.attributes.position;
  const uvs = geometry.attributes.uv;

  for (let i = 0; i < positions.count; i++) {
    const localX = positions.getX(i);
    const localZ = positions.getZ(i);
    const across = localX / ribbonWidth + 0.5;
    const zWorld = localZ + foamZCenter;
    const floorY = getCorridorFloorY(zWorld);

    const wallUndulation =
      Math.sin(zWorld * 0.09 + side * 1.1) * 0.16 +
      Math.sin(zWorld * 0.22 - side * 0.6) * 0.07;

    const dist = corridorHalfWidth - 0.35 + across * ribbonWidth + wallUndulation;
    const height = floorY + 0.05 + across * across * 0.55;

    positions.setX(i, side * dist);
    positions.setY(i, height);
    positions.setZ(i, zWorld);

    uvs.setXY(i, side === -1 ? across : 1 - across, localZ * 0.14);
  }

  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = side === -1 ? 'LeftShoreFoam' : 'RightShoreFoam';
  mesh.renderOrder = 2;

  return { mesh, geometry };
}

/**
 * Creates a GPU-animated shader material for moving white foam, water flow streaks, and ripples.
 * @param {{ uTime: { value: number }, uOpacityScale: { value: number } }} uniforms
 * @returns {THREE.ShaderMaterial}
 */
function createFoamShaderMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime,
      uOpacityScale: uniforms.uOpacityScale,
      uFoamColor: { value: new THREE.Color(0xf2ffff) },
      uRippleColor: { value: new THREE.Color(0x82ecee) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float ripple = sin(pos.z * 0.45 - uTime * 2.1 + pos.x * 1.2) * 0.03;
        pos.y += ripple;
        vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform float uOpacityScale;
      uniform vec3 uFoamColor;
      uniform vec3 uRippleColor;

      void main() {
        float across = vUv.x;
        float edgeMask = smoothstep(0.0, 0.28, across) * (1.0 - smoothstep(0.68, 1.0, across));

        float flow1 = sin(vWorldPos.z * 0.9 - uTime * 2.4 + sin(vWorldPos.z * 0.22) * 1.8);
        float flow2 = cos(vWorldPos.z * 1.7 + uTime * 1.6 + across * 7.0);
        float rippleWave = sin(across * 16.0 - uTime * 3.2 + sin(vWorldPos.z * 0.55) * 2.0);

        float foamPattern = smoothstep(0.05, 0.78, flow1 * 0.45 + flow2 * 0.35 + rippleWave * 0.25);
        float streak = smoothstep(0.2, 0.85, sin(vWorldPos.z * 0.35 - uTime * 1.2) * 0.5 + 0.5);

        float distFade = 1.0 - smoothstep(30.0, 44.0, abs(vWorldPos.z + 5.0));
        float alpha = edgeMask * (0.22 + foamPattern * 0.58 + streak * 0.14) * distFade * 0.78 * uOpacityScale;

        if (alpha < 0.01) discard;

        vec3 color = mix(uRippleColor, uFoamColor, foamPattern * 0.85 + 0.15);
        gl_FragColor = vec4(color, alpha);
      }
    `,
  });
}

/**
 * Creates shoreline foam, 3D splash droplets, occasional water jets, and spray particles
 * along both towering water walls.
 * @returns {{
 *   group: THREE.Group,
 *   setPartProgress: (progress: number) => void,
 *   setStormBoost: (storm: number) => void,
 *   update: (deltaTime: number) => void,
 *   dispose: () => void
 * }}
 */
export function createWaterSplashes() {
  const {
    dropletCount,
    jetHotspotCount,
    jetParticlesPerHotspot,
    sprayCount,
    zMin,
    zMax,
    gravity,
  } = SCENE_CONFIG.waterSplashes;
  const { corridorHalfWidth } = SCENE_CONFIG.sea;

  const group = new THREE.Group();
  group.name = 'WaterSplashes';

  const uniforms = {
    uTime: { value: 0 },
    uOpacityScale: { value: 0 },
  };
  let elapsedTime = 0;
  let stormBoost = 0;

  const foamMaterial = createFoamShaderMaterial(uniforms);
  const leftFoam = createShoreFoamRibbon(-1, foamMaterial);
  const rightFoam = createShoreFoamRibbon(1, foamMaterial);
  group.add(leftFoam.mesh, rightFoam.mesh);

  const dummyObj = new THREE.Object3D();

  // 3D Splash Droplets (InstancedMesh)
  const dropletGeometry = new THREE.IcosahedronGeometry(0.13, 1);
  const dropletMaterial = new THREE.MeshStandardMaterial({
    color: 0xeaffff,
    emissive: 0x3eb4c4,
    emissiveIntensity: 0.28,
    roughness: 0.15,
    metalness: 0.05,
    transparent: true,
    opacity: 0.86,
  });
  const dropletsMesh = new THREE.InstancedMesh(
    dropletGeometry,
    dropletMaterial,
    dropletCount
  );
  dropletsMesh.name = 'SplashDroplets';
  dropletsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const dropletData = [];
  const zSpan = zMax - zMin;

  for (let i = 0; i < dropletCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const t = hash(i * 1.9 + 0.5);
    const zBase = zMax - t * zSpan;
    const floorY = getCorridorFloorY(zBase);
    const xJitter = hash(i * 3.1 + 1.2) * 1.65;
    const xBase = side * (corridorHalfWidth + 0.15 + xJitter);
    const yBase = floorY + 0.08 + hash(i * 4.7 + 2.3) * 1.6;

    const life = 0.65 + hash(i * 6.3 + 3.4) * 0.85;
    const age = hash(i * 7.9 + 4.5) * life;

    dropletData.push({
      xBase,
      yBase,
      zBase,
      floorY,
      vx: -side * (0.4 + hash(i * 9.1 + 5.6) * 1.4),
      vy: 2.2 + hash(i * 10.7 + 6.7) * 3.6,
      vz: (hash(i * 12.3 + 7.8) - 0.5) * 1.6,
      life,
      age,
      baseScale: 0.5 + hash(i * 13.9 + 8.9) * 1.25,
    });
  }
  group.add(dropletsMesh);

  // Occasional Upward Water Jets (InstancedMesh)
  const totalJetCount = jetHotspotCount * jetParticlesPerHotspot;
  const jetGeometry = new THREE.ConeGeometry(0.16, 0.6, 5);
  const jetMaterial = new THREE.MeshStandardMaterial({
    color: 0xf5ffff,
    emissive: 0x5ed6e0,
    emissiveIntensity: 0.34,
    roughness: 0.18,
    metalness: 0.04,
    transparent: true,
    opacity: 0.8,
  });
  const jetsMesh = new THREE.InstancedMesh(jetGeometry, jetMaterial, totalJetCount);
  jetsMesh.name = 'WaterJets';
  jetsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const jetData = [];
  for (let h = 0; h < jetHotspotCount; h++) {
    const side = h % 2 === 0 ? -1 : 1;
    const progress = h / Math.max(jetHotspotCount - 1, 1);
    const hotspotZ =
      THREE.MathUtils.lerp(zMin + 6, zMax - 4, progress) +
      (hash(h * 5.7 + 1) - 0.5) * 4.0;
    const hotspotX = side * (corridorHalfWidth + 0.65 + hash(h * 8.3 + 2) * 0.95);
    const floorY = getCorridorFloorY(hotspotZ);

    const cyclePeriod = 3.0 + hash(h * 11.1 + 3) * 3.4;
    const activeDuration = 1.15 + hash(h * 13.7 + 4) * 0.55;
    const cycleOffset = hash(h * 17.3 + 5) * cyclePeriod;

    for (let p = 0; p < jetParticlesPerHotspot; p++) {
      const idx = h * jetParticlesPerHotspot + p;
      jetData.push({
        xBase: hotspotX + (hash(idx * 2.3 + 6) - 0.5) * 0.75,
        yBase: floorY + 0.15 + hash(idx * 4.1 + 8) * 0.45,
        zBase: hotspotZ + (hash(idx * 3.7 + 7) - 0.5) * 1.1,
        floorY,
        vx: -side * (0.28 + hash(idx * 5.3 + 9) * 0.85),
        vy: 4.5 + hash(idx * 6.9 + 10) * 3.2,
        vz: (hash(idx * 7.7 + 11) - 0.5) * 0.9,
        cyclePeriod,
        activeDuration,
        cycleTimer: cycleOffset + p * 0.06,
        scaleBase: 0.8 + hash(idx * 9.3 + 12) * 0.95,
      });
    }
  }
  group.add(jetsMesh);

  // Fine Mist & Spray Particles
  const sprayPositions = new Float32Array(sprayCount * 3);
  const sprayOrigins = new Float32Array(sprayCount * 3);
  const sprayVelocities = new Float32Array(sprayCount * 3);
  const sprayAges = new Float32Array(sprayCount);
  const sprayLifetimes = new Float32Array(sprayCount);
  const spraySizes = new Float32Array(sprayCount);
  const sprayAlphas = new Float32Array(sprayCount);

  for (let i = 0; i < sprayCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const t = hash(i * 2.1 + 1);
    const oz = zMax - t * zSpan;
    const floorY = getCorridorFloorY(oz);
    const ox = side * (corridorHalfWidth + 0.2 + hash(i * 3.9 + 2) * 2.6);
    const oy = floorY + 0.15 + hash(i * 5.1 + 3) * 4.8;

    const i3 = i * 3;
    sprayOrigins[i3] = ox;
    sprayOrigins[i3 + 1] = oy;
    sprayOrigins[i3 + 2] = oz;

    sprayVelocities[i3] = -side * (0.25 + hash(i * 6.7 + 4) * 1.1);
    sprayVelocities[i3 + 1] = 1.6 + hash(i * 7.3 + 5) * 2.8;
    sprayVelocities[i3 + 2] = (hash(i * 8.9 + 6) - 0.5) * 1.4;

    const life = 0.85 + hash(i * 10.3 + 7) * 0.95;
    sprayLifetimes[i] = life;
    sprayAges[i] = hash(i * 11.7 + 8) * life;

    spraySizes[i] = 18.0 + hash(i * 13.1 + 9) * 34.0;
    sprayAlphas[i] = 0.0;

    sprayPositions[i3] = ox;
    sprayPositions[i3 + 1] = oy;
    sprayPositions[i3 + 2] = oz;
  }

  const sprayGeometry = new THREE.BufferGeometry();
  const sprayPosAttr = new THREE.BufferAttribute(sprayPositions, 3);
  sprayPosAttr.setUsage(THREE.DynamicDrawUsage);
  const sprayAlphaAttr = new THREE.BufferAttribute(sprayAlphas, 1);
  sprayAlphaAttr.setUsage(THREE.DynamicDrawUsage);

  sprayGeometry.setAttribute('position', sprayPosAttr);
  sprayGeometry.setAttribute('aSize', new THREE.BufferAttribute(spraySizes, 1));
  sprayGeometry.setAttribute('aAlpha', sprayAlphaAttr);

  const sprayTexture = createSoftParticleTexture();
  const sprayMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: sprayTexture },
      uColor: { value: new THREE.Color(0xdcfcfc) },
      uOpacityScale: uniforms.uOpacityScale,
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSize;
      attribute float aAlpha;
      varying float vAlpha;

      void main() {
        vAlpha = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (22.0 / max(-mvPosition.z, 1.0));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform float uOpacityScale;
      varying float vAlpha;

      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float alpha = tex.a * vAlpha * uOpacityScale;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor * tex.rgb, alpha);
      }
    `,
  });

  const sprayPoints = new THREE.Points(sprayGeometry, sprayMaterial);
  sprayPoints.name = 'SplashSprayParticles';
  sprayPoints.frustumCulled = false;
  group.add(sprayPoints);

  const setPartProgress = (progress) => {
    const t = Math.max(0, Math.min(1, (progress - 0.35) / 0.55));
    const reveal = t * t * (3 - 2 * t);
    uniforms.uOpacityScale.value = Math.min(1.25, reveal * (1 + stormBoost * 0.5));

    const visible = reveal > 0.01;
    leftFoam.mesh.visible = visible;
    rightFoam.mesh.visible = visible;
    dropletsMesh.visible = visible;
    jetsMesh.visible = visible;
    sprayPoints.visible = visible;

    dropletMaterial.opacity = Math.min(0.95, 0.86 * reveal * (1 + stormBoost * 0.3));
    jetMaterial.opacity = Math.min(0.92, 0.8 * reveal * (1 + stormBoost * 0.35));
  };

  setPartProgress(0);

  return {
    group,
    setPartProgress,
    setStormBoost(storm) {
      stormBoost = Math.max(0, Math.min(1, storm));
    },
    update(deltaTime) {
      elapsedTime += deltaTime;
      uniforms.uTime.value = elapsedTime;

      if (!dropletsMesh.visible) return;

      const motionScale = 1.0 + stormBoost * 0.55;

      for (let i = 0; i < dropletCount; i++) {
        const d = dropletData[i];
        d.age += deltaTime * motionScale;
        if (d.age >= d.life) {
          d.age -= d.life;
        }

        const t = d.age;
        const normT = t / d.life;
        const vyNow = d.vy - gravity * t;

        const x = d.xBase + d.vx * t;
        const y = d.yBase + d.vy * t - 0.5 * gravity * t * t;
        const z = d.zBase + d.vz * t;

        const envelope = Math.sin(normT * Math.PI);
        const s = d.baseScale * (0.35 + envelope * 0.85) * (1 + stormBoost * 0.35);
        const stretchY = 1.0 + Math.min(Math.abs(vyNow) * 0.16, 0.95);

        dummyObj.position.set(x, Math.max(d.floorY + 0.04, y), z);
        dummyObj.rotation.set(0, 0, Math.atan2(d.vx, Math.max(vyNow, 0.1)) * -0.4);
        dummyObj.scale.set(s, s * stretchY, s);
        dummyObj.updateMatrix();
        dropletsMesh.setMatrixAt(i, dummyObj.matrix);
      }
      dropletsMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < totalJetCount; i++) {
        const j = jetData[i];
        j.cycleTimer += deltaTime * motionScale;
        if (j.cycleTimer >= j.cyclePeriod) {
          j.cycleTimer -= j.cyclePeriod;
        }

        if (j.cycleTimer <= j.activeDuration) {
          const t = j.cycleTimer;
          const normT = t / j.activeDuration;
          const vyNow = j.vy - gravity * t;
          const x = j.xBase + j.vx * t;
          const y = j.yBase + j.vy * t - 0.5 * gravity * t * t;
          const z = j.zBase + j.vz * t;

          const envelope = Math.sin(normT * Math.PI);
          const s = j.scaleBase * envelope * (1 + stormBoost * 0.45);

          dummyObj.position.set(x, Math.max(j.floorY + 0.05, y), z);
          dummyObj.rotation.set(vyNow < 0 ? Math.PI : 0, t * 2.0, 0);
          dummyObj.scale.set(s * 0.8, s * 1.5, s * 0.8);
        } else {
          dummyObj.position.set(j.xBase, -5.0, j.zBase);
          dummyObj.scale.set(0.001, 0.001, 0.001);
        }

        dummyObj.updateMatrix();
        jetsMesh.setMatrixAt(i, dummyObj.matrix);
      }
      jetsMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < sprayCount; i++) {
        let age = sprayAges[i] + deltaTime * motionScale;
        const life = sprayLifetimes[i];
        if (age >= life) {
          age -= life;
        }
        sprayAges[i] = age;

        const normT = age / life;
        const i3 = i * 3;
        const x = sprayOrigins[i3] + sprayVelocities[i3] * age;
        const y =
          sprayOrigins[i3 + 1] +
          sprayVelocities[i3 + 1] * age -
          0.5 * (gravity * 0.62) * age * age;
        const z = sprayOrigins[i3 + 2] + sprayVelocities[i3 + 2] * age;

        sprayPositions[i3] = x;
        sprayPositions[i3 + 1] = Math.max(0.1, y);
        sprayPositions[i3 + 2] = z;
        sprayAlphas[i] = Math.sin(normT * Math.PI) * 0.68;
      }
      sprayPosAttr.needsUpdate = true;
      sprayAlphaAttr.needsUpdate = true;
    },
    dispose() {
      leftFoam.geometry.dispose();
      rightFoam.geometry.dispose();
      foamMaterial.dispose();

      dropletGeometry.dispose();
      dropletMaterial.dispose();

      jetGeometry.dispose();
      jetMaterial.dispose();

      sprayGeometry.dispose();
      sprayMaterial.dispose();
      sprayTexture.dispose();
    },
  };
}
