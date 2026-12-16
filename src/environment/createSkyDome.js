import * as THREE from 'three';

/**
 * Creates a procedural atmospheric sky dome with dramatic clouds, sun glow,
 * and volumetric-style light shafts (god-rays) descending toward the sea.
 * @returns {{
 *   group: THREE.Group,
 *   update: (deltaTime: number, options?: { sunBreak?: number, storm?: number }) => void,
 *   dispose: () => void
 * }}
 */
export function createSkyDome() {
  const group = new THREE.Group();
  group.name = 'SkyAndVolumetricLight';

  const uniforms = {
    uTime: { value: 0 },
    uSunBreak: { value: 0.35 },
    uStorm: { value: 0.0 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.36, -0.82).normalize() },
  };

  // 1. Procedural atmospheric sky dome
  const skyGeometry = new THREE.SphereGeometry(420, 32, 24);
  const skyMaterial = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldDir;
      uniform float uTime;
      uniform float uSunBreak;
      uniform float uStorm;
      uniform vec3 uSunDir;

      float hash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float val = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          val += amp * noise2(p);
          p *= 2.04;
          amp *= 0.5;
        }
        return val;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float horizon = clamp(dir.y, 0.0, 1.0);

        vec3 zenithNavy = vec3(0.015, 0.045, 0.11);
        vec3 midSkyBlue = vec3(0.035, 0.11, 0.24);
        vec3 horizonBlue = vec3(0.08, 0.22, 0.38);

        vec3 skyCol = mix(horizonBlue, midSkyBlue, smoothstep(0.0, 0.35, horizon));
        skyCol = mix(skyCol, zenithNavy, smoothstep(0.28, 0.9, horizon));

        // Sun glow & warm golden break near the horizon
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float sunHalo = pow(sunDot, 10.0) * (0.35 + uSunBreak * 0.65);
        float sunCore = pow(sunDot, 160.0) * (0.4 + uSunBreak * 1.1);

        // Volumetric cloud layers
        vec2 cloudUv = dir.xz / max(dir.y + 0.18, 0.18) * 1.35 + vec2(uTime * 0.012, uTime * 0.006);
        float clouds = fbm(cloudUv);
        float cloudBand = smoothstep(0.38 - uStorm * 0.12, 0.78, clouds) * smoothstep(0.02, 0.32, horizon);

        vec3 darkCloud = mix(vec3(0.03, 0.08, 0.16), vec3(0.02, 0.05, 0.11), uStorm);
        vec3 litCloud = mix(vec3(0.22, 0.35, 0.48), vec3(0.95, 0.72, 0.42), pow(sunDot, 3.0) * (0.4 + uSunBreak * 0.6));
        vec3 cloudCol = mix(darkCloud, litCloud, 0.4 + sunHalo * 0.6);

        skyCol = mix(skyCol, cloudCol, cloudBand * (0.62 + uStorm * 0.22));
        skyCol += vec3(0.96, 0.74, 0.42) * sunHalo * (1.0 - cloudBand * 0.55);
        skyCol += vec3(1.0, 0.92, 0.76) * sunCore * (1.0 - cloudBand * 0.65);

        gl_FragColor = vec4(skyCol, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeometry, skyMaterial);
  skyMesh.name = 'AtmosphericSkyDome';
  group.add(skyMesh);

  // 2. Volumetric Sunbeam Shafts (soft additive cones descending from cloud break)
  const rayGeometry = new THREE.CylinderGeometry(3.2, 24.0, 120, 20, 1, true);
  const rayMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime,
      uSunBreak: uniforms.uSunBreak,
      uRayColor: { value: new THREE.Color(0xffe2a3) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      uniform float uTime;
      uniform float uSunBreak;
      uniform vec3 uRayColor;

      void main() {
        vec3 viewDir = normalize(vViewPos);
        float edgeFade = pow(abs(dot(vNormalView, viewDir)), 1.65);
        float verticalFade = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
        float shimmer = 0.8 + 0.2 * sin(vUv.x * 18.0 + uTime * 0.55);

        float alpha = edgeFade * verticalFade * shimmer * (0.04 + uSunBreak * 0.14);
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(uRayColor, alpha);
      }
    `,
  });

  const rayConfigs = [
    { pos: [14, 54, -22], rot: [0.32, 0.1, -0.34], scale: [1.0, 1.0, 1.0] },
    { pos: [4, 58, -6], rot: [0.28, -0.1, -0.32], scale: [0.85, 1.1, 0.85] },
    { pos: [-8, 56, -34], rot: [0.35, 0.08, -0.28], scale: [1.15, 1.05, 1.15] },
    { pos: [22, 52, 8], rot: [0.26, -0.05, -0.36], scale: [0.9, 0.95, 0.9] },
  ];

  const rayMeshes = rayConfigs.map((cfg, index) => {
    const mesh = new THREE.Mesh(rayGeometry, rayMaterial);
    mesh.name = `VolumetricSunbeam_${index}`;
    mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    mesh.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
    mesh.scale.set(cfg.scale[0], cfg.scale[1], cfg.scale[2]);
    group.add(mesh);
    return mesh;
  });

  let elapsed = 0;

  return {
    group,
    update(deltaTime, { sunBreak = 0.35, storm = 0.0 } = {}) {
      elapsed += deltaTime;
      uniforms.uTime.value = elapsed;
      uniforms.uSunBreak.value = sunBreak;
      uniforms.uStorm.value = storm;

      for (let i = 0; i < rayMeshes.length; i++) {
        rayMeshes[i].rotation.y = Math.sin(elapsed * 0.12 + i) * 0.06;
      }
    },
    dispose() {
      skyGeometry.dispose();
      skyMaterial.dispose();
      rayGeometry.dispose();
      rayMaterial.dispose();
    },
  };
}
